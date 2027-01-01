"""Copies de toute la base sur le serveur, et retour à l'une d'elles."""
import os, re, sqlite3, sys, threading, time
from contextlib import closing

from base import DATA, SCHEMA, Erreur

DOSSIER = DATA / "sauvegardes"
NOM = re.compile(r"etagere-(\d{4}-\d{2}-\d{2})(?:-\d{6})?(-maj|-retour|-main)?\.db", re.A)
JOURS, MOIS, AUTRES = 14, 12, 3
_verrou = threading.RLock()


def _valide(con):
    return con.execute("PRAGMA quick_check").fetchone()[0] == "ok"


def copier(genre=""):
    """Copie cohérente même pendant l'utilisation, vérifiée avant de remplacer celle du même nom."""
    with _verrou:
        DOSSIER.mkdir(mode=0o700, exist_ok=True)
        fichier = DOSSIER / f"etagere-{time.strftime('%Y-%m-%d-%H%M%S' if genre else '%Y-%m-%d')}{genre}.db"
        temp = DOSSIER / "en-cours.tmp"
        temp.unlink(missing_ok=True)
        os.close(os.open(temp, os.O_CREAT | os.O_WRONLY, 0o600))
        try:
            with closing(sqlite3.connect(DATA / "etagere.db", timeout=15)) as src, closing(sqlite3.connect(temp)) as dst:
                src.backup(dst)
                dst.execute("PRAGMA journal_mode=DELETE")
                if not _valide(dst):
                    raise RuntimeError("copie abîmée")
            temp.replace(fichier)
        finally:
            temp.unlink(missing_ok=True)
        ranger()
        return fichier


def copies():
    """Les plus récentes d'abord."""
    fs = [(f, NOM.fullmatch(f.name)) for f in DOSSIER.glob("*.db")] if DOSSIER.is_dir() else []
    return sorted(((f, m[1], m[2] or "") for f, m in fs if m), key=lambda x: x[0].stat().st_mtime, reverse=True)


def ranger():
    """Garde les 14 derniers jours, puis la première copie de chaque mois pendant un an, et les 3 dernières faites à la main, avant une mise à jour ou avant un retour."""
    jours = sorted((j, f) for f, j, g in copies() if not g)
    mois = {}
    for j, f in jours:
        mois.setdefault(j[:7], f)
    garde = {f for _, f in jours[-JOURS:]} | {mois[m] for m in sorted(mois)[-MOIS:]}
    for genre in ("-maj", "-retour", "-main"):
        garde |= {f for f, _, g in [c for c in copies() if c[2] == genre][:AUTRES]}
    for f, _, _ in copies():
        if f not in garde:
            f.unlink(missing_ok=True)


def avant_mise_a_jour(version):
    """Au démarrage, avant de toucher à la base : si le code a changé, on la copie telle qu'elle était."""
    if not (DATA / "etagere.db").is_file():
        return
    try:
        with closing(sqlite3.connect(DATA / "etagere.db", timeout=15)) as con:
            vue = con.execute("SELECT valeur FROM reglages WHERE cle='version'").fetchone()
        if not vue or vue[0] != version:
            copier("-maj")
    except (sqlite3.Error, OSError, RuntimeError) as err:
        print(f"Sauvegarde : {type(err).__name__}", file=sys.stderr, flush=True)


def chaque_nuit():
    """Vers 3 h ; si le serveur était éteint, dès que possible."""
    while True:
        try:
            jours = [j for _, j, g in copies() if not g]
            auj = time.strftime("%Y-%m-%d")
            hier = time.strftime("%Y-%m-%d", time.localtime(time.time() - 86400))
            if auj not in jours and (time.localtime().tm_hour >= 3 or hier not in jours):
                copier()
        except Exception as err:  # noqa: BLE001 : ce fil ne doit jamais s'arrêter
            print(f"Sauvegarde : {type(err).__name__}", file=sys.stderr, flush=True)
        time.sleep(1800)


def revenir(nom):
    """Remet toute l'appli dans l'état d'une copie. L'état actuel est copié avant."""
    with _verrou:
        choisie = next((f for f, _, _ in copies() if f.name == nom), None)
        if not choisie:
            raise Erreur("Cette copie n'existe plus.", 404)
        temp = DOSSIER / "retour.tmp"
        temp.unlink(missing_ok=True)
        os.close(os.open(temp, os.O_CREAT | os.O_WRONLY, 0o600))
        try:
            with closing(sqlite3.connect(temp)) as t:
                with closing(sqlite3.connect(choisie)) as src:
                    src.backup(t)
                if not _valide(t):
                    raise Erreur("Cette copie est abîmée. Choisis-en une autre.")
                copier("-retour")
                t.executescript(SCHEMA)
                t.execute("ATTACH ? AS vif", (str(DATA / "etagere.db"),))
                # Connexions et mots de passe restent ceux d'aujourd'hui ; les vieux liens secrets ne revivent pas.
                for table in ("abonnements", "sessions", "inscriptions", "oublis", "liens", "liens_amis"):
                    t.execute(f"DELETE FROM main.{table}")
                memes = "SELECT v.id FROM vif.comptes v JOIN main.comptes c ON c.id=v.id AND c.email=v.email"
                t.execute("UPDATE main.comptes AS c SET mdp=(SELECT mdp FROM vif.comptes WHERE id=c.id) WHERE id IN (" + memes + ")")
                for table in ("sessions", "abonnements"):
                    t.execute(f"INSERT INTO main.{table} SELECT * FROM vif.{table} WHERE compte IN ({memes})")
                t.execute("INSERT OR REPLACE INTO main.reglages SELECT * FROM vif.reglages WHERE cle IN ('vapid','version')")
                t.commit()
                t.execute("DETACH vif")
                if t.execute("PRAGMA foreign_key_check").fetchone():
                    raise Erreur("Cette copie est incomplète. Choisis-en une autre.")
                with closing(sqlite3.connect(DATA / "etagere.db", timeout=15)) as vif:
                    t.backup(vif)
        except sqlite3.DatabaseError as err:
            raise Erreur("Le retour à cette copie n'a pas marché. Rien n'a changé.") from err
        finally:
            temp.unlink(missing_ok=True)
