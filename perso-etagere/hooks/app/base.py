"""Base de données, réglages et petits outils partagés."""
import hashlib, hmac, os, re, secrets, sqlite3, threading, time, unicodedata
from contextlib import contextmanager
from pathlib import Path

DATA = Path(os.environ.get("DATA_DIR", "data"))

SCHEMA = """
CREATE TABLE IF NOT EXISTS reglages(cle TEXT PRIMARY KEY, valeur TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS comptes(
  id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, nom TEXT NOT NULL,
  mdp TEXT NOT NULL, admin INTEGER NOT NULL DEFAULT 0, cree_le REAL NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(
  hash TEXT PRIMARY KEY, compte INTEGER NOT NULL REFERENCES comptes ON DELETE CASCADE, expire REAL NOT NULL);
CREATE TABLE IF NOT EXISTS inscriptions(
  hash TEXT PRIMARY KEY, email TEXT NOT NULL, nom TEXT NOT NULL, mdp TEXT NOT NULL,
  invitation TEXT NOT NULL DEFAULT '', expire REAL NOT NULL);
CREATE TABLE IF NOT EXISTS oublis(
  hash TEXT PRIMARY KEY, compte INTEGER NOT NULL REFERENCES comptes ON DELETE CASCADE, expire REAL NOT NULL);
CREATE TABLE IF NOT EXISTS oeuvres(
  id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL CHECK(type IN('film','serie','livre')),
  source TEXT NOT NULL, source_id TEXT NOT NULL, titre TEXT NOT NULL, annee INTEGER,
  createur TEXT NOT NULL DEFAULT '', resume TEXT NOT NULL DEFAULT '', image TEXT NOT NULL DEFAULT '',
  infos TEXT NOT NULL DEFAULT '{}', cree_par INTEGER REFERENCES comptes ON DELETE SET NULL,
  maj REAL NOT NULL, UNIQUE(type, source, source_id));
CREATE TABLE IF NOT EXISTS suivis(
  compte INTEGER NOT NULL REFERENCES comptes ON DELETE CASCADE, oeuvre INTEGER NOT NULL REFERENCES oeuvres ON DELETE CASCADE,
  statut TEXT NOT NULL CHECK(statut IN('envie','encours','fini')), note REAL, avis TEXT NOT NULL DEFAULT '',
  favori INTEGER NOT NULL DEFAULT 0, progres INTEGER NOT NULL DEFAULT 0, ajoute REAL NOT NULL, maj REAL NOT NULL,
  PRIMARY KEY(compte, oeuvre));
CREATE TABLE IF NOT EXISTS vues(
  id INTEGER PRIMARY KEY AUTOINCREMENT, compte INTEGER NOT NULL REFERENCES comptes ON DELETE CASCADE,
  oeuvre INTEGER NOT NULL REFERENCES oeuvres ON DELETE CASCADE, jour TEXT NOT NULL, lieu TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS vues_compte ON vues(compte, oeuvre);
CREATE TABLE IF NOT EXISTS episodes(
  compte INTEGER NOT NULL REFERENCES comptes ON DELETE CASCADE, oeuvre INTEGER NOT NULL REFERENCES oeuvres ON DELETE CASCADE,
  saison INTEGER NOT NULL, episode INTEGER NOT NULL, PRIMARY KEY(compte, oeuvre, saison, episode));
-- Derniers épisodes sortis d'une série suivie, une ligne par compte et par série. L'id grandit : le téléphone retient le dernier annoncé.
CREATE TABLE IF NOT EXISTS nouveautes(
  id INTEGER PRIMARY KEY AUTOINCREMENT, compte INTEGER NOT NULL REFERENCES comptes ON DELETE CASCADE,
  oeuvre INTEGER NOT NULL REFERENCES oeuvres ON DELETE CASCADE, saison INTEGER NOT NULL, episode INTEGER NOT NULL,
  nombre INTEGER NOT NULL, quand REAL NOT NULL, UNIQUE(compte, oeuvre));
-- Un téléphone ou navigateur à prévenir. Il disparaît avec la session : déconnexion, expiration, changement de mot de passe.
CREATE TABLE IF NOT EXISTS abonnements(
  session TEXT PRIMARY KEY REFERENCES sessions ON DELETE CASCADE, compte INTEGER NOT NULL REFERENCES comptes ON DELETE CASCADE,
  adresse TEXT NOT NULL UNIQUE, decalage INTEGER NOT NULL, envoye INTEGER NOT NULL, lu INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS envois(
  id INTEGER PRIMARY KEY AUTOINCREMENT, quand REAL NOT NULL, a TEXT NOT NULL, sujet TEXT NOT NULL, erreur TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS listes(
  id INTEGER PRIMARY KEY AUTOINCREMENT, nom TEXT NOT NULL, couleur TEXT NOT NULL,
  proprio INTEGER NOT NULL REFERENCES comptes ON DELETE CASCADE, maj REAL NOT NULL);
CREATE TABLE IF NOT EXISTS membres(
  liste INTEGER NOT NULL REFERENCES listes ON DELETE CASCADE, compte INTEGER NOT NULL REFERENCES comptes ON DELETE CASCADE,
  PRIMARY KEY(liste, compte));
CREATE TABLE IF NOT EXISTS elements(
  liste INTEGER NOT NULL REFERENCES listes ON DELETE CASCADE, oeuvre INTEGER NOT NULL REFERENCES oeuvres ON DELETE CASCADE,
  par INTEGER REFERENCES comptes ON DELETE SET NULL, ajoute REAL NOT NULL, fait INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(liste, oeuvre));
CREATE TABLE IF NOT EXISTS votes(
  liste INTEGER NOT NULL, oeuvre INTEGER NOT NULL, compte INTEGER NOT NULL REFERENCES comptes ON DELETE CASCADE,
  PRIMARY KEY(liste, oeuvre, compte), FOREIGN KEY(liste, oeuvre) REFERENCES elements ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS amis(
  compte INTEGER NOT NULL REFERENCES comptes ON DELETE CASCADE, ami INTEGER NOT NULL REFERENCES comptes ON DELETE CASCADE,
  PRIMARY KEY(compte, ami));
CREATE TABLE IF NOT EXISTS demandes(
  de INTEGER NOT NULL REFERENCES comptes ON DELETE CASCADE, a INTEGER NOT NULL REFERENCES comptes ON DELETE CASCADE,
  PRIMARY KEY(de, a));
CREATE TABLE IF NOT EXISTS liens_amis(
  hash TEXT PRIMARY KEY, de INTEGER NOT NULL REFERENCES comptes ON DELETE CASCADE, expire REAL NOT NULL);
-- Un titre en commun entre deux amis, une seule ligne par paire : a < b.
CREATE TABLE IF NOT EXISTS partages(
  a INTEGER NOT NULL REFERENCES comptes ON DELETE CASCADE, b INTEGER NOT NULL REFERENCES comptes ON DELETE CASCADE,
  oeuvre INTEGER NOT NULL REFERENCES oeuvres ON DELETE CASCADE, par INTEGER NOT NULL, vu INTEGER NOT NULL DEFAULT 0,
  jour TEXT, cree REAL NOT NULL, suivi_cree INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(a, b, oeuvre), CHECK(a < b));
-- Titres en commun de deux personnes qui ne sont plus amies : invisibles, rendus si elles le redeviennent.
CREATE TABLE IF NOT EXISTS anciens_partages(
  a INTEGER NOT NULL REFERENCES comptes ON DELETE CASCADE, b INTEGER NOT NULL REFERENCES comptes ON DELETE CASCADE,
  oeuvre INTEGER NOT NULL REFERENCES oeuvres ON DELETE CASCADE, par INTEGER NOT NULL, vu INTEGER NOT NULL,
  jour TEXT, cree REAL NOT NULL, suivi_cree INTEGER NOT NULL, PRIMARY KEY(a, b, oeuvre));
CREATE TABLE IF NOT EXISTS liens(
  hash TEXT PRIMARY KEY, liste INTEGER NOT NULL REFERENCES listes ON DELETE CASCADE,
  par INTEGER NOT NULL REFERENCES comptes ON DELETE CASCADE, expire REAL NOT NULL);
"""


class Erreur(Exception):
    """Refus expliqué à l'utilisateur."""
    def __init__(self, message, code=400):
        super().__init__(message)
        self.code = code


@contextmanager
def base():
    con = sqlite3.connect(DATA / "etagere.db", timeout=15)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys=ON")
    try:
        with con:
            yield con
    finally:
        con.close()


def preparer():
    DATA.mkdir(parents=True, exist_ok=True)
    (DATA / "images").mkdir(exist_ok=True)
    with base() as con:
        con.execute("PRAGMA journal_mode=WAL")
        con.executescript(SCHEMA)
    accepter_series()
    os.chmod(DATA / "etagere.db", 0o600)


def accepter_series():
    """Avant la 0.4, la table n'acceptait que films et livres : on la recopie avec la nouvelle règle, ids conservés."""
    con = sqlite3.connect(DATA / "etagere.db", isolation_level=None)
    try:
        ancien = con.execute("SELECT sql FROM sqlite_master WHERE name='oeuvres'").fetchone()[0]
        if "'serie'" in ancien:
            return
        with sqlite3.connect(DATA / "avant-0.4.db") as copie:
            con.backup(copie)
        os.chmod(DATA / "avant-0.4.db", 0o600)
        nouveau = re.search(r"CREATE TABLE IF NOT EXISTS oeuvres(\(.*?\));\n", SCHEMA, re.S)[1]
        con.execute("PRAGMA foreign_keys=OFF")
        con.execute("BEGIN IMMEDIATE")
        con.execute("CREATE TABLE oeuvres_nouv" + nouveau)
        con.execute("INSERT INTO oeuvres_nouv SELECT * FROM oeuvres")
        con.execute("DROP TABLE oeuvres")
        con.execute("ALTER TABLE oeuvres_nouv RENAME TO oeuvres")
        if con.execute("PRAGMA foreign_key_check").fetchone():
            con.execute("ROLLBACK")
            raise RuntimeError("Mise à jour de la base annulée, données inchangées")
        con.execute("COMMIT")
    finally:
        con.close()


def reglage(con, cle, defaut=""):
    ligne = con.execute("SELECT valeur FROM reglages WHERE cle=?", (cle,)).fetchone()
    return ligne[0] if ligne else defaut


def regler(con, cle, valeur):
    con.execute("INSERT INTO reglages VALUES(?,?) ON CONFLICT(cle) DO UPDATE SET valeur=excluded.valeur", (cle, valeur))


def jeton():
    """Renvoie un secret à transmettre et son empreinte, seule conservée."""
    secret = secrets.token_urlsafe(32)
    return secret, empreinte(secret)


def empreinte(secret):
    return hashlib.sha256(secret.encode()).hexdigest()


# scrypt demande 32 Mo par calcul : on en limite le nombre simultané.
_calculs = threading.BoundedSemaphore(2)


def _scrypt(mdp, sel):
    with _calculs:
        return hashlib.scrypt(mdp.encode(), salt=sel, n=2**15, r=8, p=1, maxmem=2**26, dklen=32)


def hacher(mdp):
    sel = secrets.token_bytes(16)
    return f"{sel.hex()}:{_scrypt(mdp, sel).hex()}"


_FAUX = f"{'00' * 16}:{'00' * 32}"


def verifier(mdp, stocke):
    """Même durée que le compte existe ou non (stocke vide)."""
    sel, attendu = (stocke or _FAUX).split(":")
    return hmac.compare_digest(_scrypt(mdp, bytes.fromhex(sel)).hex(), attendu) and bool(stocke)


class Limite:
    """Nombre maximal d'essais par clé sur une durée glissante."""
    def __init__(self, maximum, duree):
        self.maximum, self.duree, self.essais, self.verrou = maximum, duree, {}, threading.Lock()

    def compter(self, cle):
        t = time.time()
        with self.verrou:
            if len(self.essais) > 5000:
                self.essais = {k: v for k, v in self.essais.items() if v[-1] > t - self.duree}
            recents = [x for x in self.essais.get(cle, ()) if x > t - self.duree]
            if len(recents) >= self.maximum:
                raise Erreur("Trop d'essais. Réessaie un peu plus tard.", 429)
            self.essais[cle] = recents + [t]

    def oublier(self, cle):
        with self.verrou:
            self.essais.pop(cle, None)


def simple(texte):
    """Sans accents, ponctuation ni majuscules, pour comparer des titres."""
    t = unicodedata.normalize("NFD", texte.replace("œ", "oe").replace("Œ", "oe"))
    return " ".join("".join(c if c.isalnum() else " " for c in t if not unicodedata.combining(c)).lower().split())
