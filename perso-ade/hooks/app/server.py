"""ADE : l'emploi du temps de la fac, en clair. Serveur Python sans dépendance."""
import hashlib, hmac, json, os, secrets, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

import agenda

STATIC = Path(__file__).resolve().parent / "static"
FICHIER = Path(os.environ.get("DATA_DIR", "data")) / "ade.json"
PORT = int(os.environ.get("PORT", "8080"))
CODE = os.environ.get("APP_PASSWORD", "")
COOKIE, SESSION, PAUSE, NB_COULEURS = "ade", 180 * 86400, 3600, 10
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
         ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json"}
# Cloudflare fait garder les .css et .js plusieurs heures : leur adresse change donc avec leur contenu.
VERSION = hashlib.sha256(b"".join(f.read_bytes() for f in sorted(STATIC.glob("*.*")))).hexdigest()[:12]


class Erreur(Exception):
    """Refus expliqué à l'utilisateur."""
    def __init__(self, message, code=400):
        super().__init__(message)
        self.code = code


# --- Données : un seul fichier, réécrit d'un bloc ---------------------------
verrou, releve = threading.RLock(), threading.Lock()
VIDE = {"mdp": "", "sessions": {}, "lien": "", "cours": [], "couleurs": {}, "maj": 0, "essai": 0, "erreur": ""}
etat = dict(VIDE)


def charger():
    FICHIER.parent.mkdir(parents=True, exist_ok=True)
    if FICHIER.exists():
        etat.update(json.loads(FICHIER.read_text("utf-8")))


def changer(**valeurs):
    with verrou:
        nouveau = {**etat, **valeurs}
        tmp = FICHIER.with_suffix(".tmp")
        with open(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
            json.dump(nouveau, f, ensure_ascii=False)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, FICHIER)
        etat.update(valeurs)


def empreinte(secret):
    return hashlib.sha256(secret.encode()).hexdigest()


_calculs = threading.BoundedSemaphore(2)  # scrypt demande 32 Mo par calcul


def hacher(mdp, sel=None):
    sel = sel or secrets.token_bytes(16)
    with _calculs:
        return f"{sel.hex()}:{hashlib.scrypt(mdp.encode(), salt=sel, n=2**15, r=8, p=1, maxmem=2**26, dklen=32).hex()}"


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


essais_ip, essais_total, relectures = Limite(10, 900), Limite(100, 900), Limite(12, 600)


# --- Emploi du temps --------------------------------------------------------
def ranger(cours):
    """Chaque matière garde sa couleur d'une lecture à l'autre ; une nouvelle prend la moins utilisée."""
    titres = list(dict.fromkeys(c["titre"] for c in cours))
    couleurs = {t: etat["couleurs"][t] for t in titres if t in etat["couleurs"]}
    for t in titres:
        if t not in couleurs:
            prises = list(couleurs.values())
            couleurs[t] = min(range(NB_COULEURS), key=prises.count)
    return couleurs


def relever(lien=None):
    """Relit le lien. En cas d'échec, l'emploi du temps déjà connu reste en place."""
    with releve:
        nouveau, lien = lien is not None, lien or etat["lien"]
        if not lien:
            return
        try:
            cours = agenda.lire(agenda.telecharger(lien))
            if not cours and (nouveau or etat["cours"]):
                raise agenda.Illisible("L'emploi du temps reçu est vide. Vérifie les dates choisies sur le site ADE.")
        except agenda.Illisible as err:
            if nouveau:
                raise Erreur(str(err)) from None
            changer(erreur=str(err), essai=time.time())
            return
        with verrou:
            changer(lien=lien, cours=cours, couleurs=ranger(cours), maj=time.time(), essai=time.time(), erreur="")


def chaque_heure():
    while True:
        try:
            if etat["lien"] and time.time() - etat["essai"] >= PAUSE:
                relever()
        except Exception as err:  # noqa: BLE001 : la boucle doit survivre, sans écrire le lien dans le journal
            print("Relève impossible :", type(err).__name__, file=sys.stderr, flush=True)
            etat["essai"] = time.time()
        time.sleep(30)


# --- Requêtes ---------------------------------------------------------------
def texte(d, cle, maximum):
    v = d.get(cle, "")
    if not isinstance(v, str) or len(v) > maximum:
        raise Erreur("Données illisibles.")
    return v


def vue():
    with verrou:
        return {"connecte": True, "lien": bool(etat["lien"]), "cours": etat["cours"], "couleurs": etat["couleurs"],
                "maj": etat["maj"], "essai": etat["essai"], "erreur": etat["erreur"]}


def etat_public(req):
    return vue() if req.connecte else {"connecte": False, "installe": bool(etat["mdp"])}


def ouvrir(req, garder=True):
    secret = secrets.token_urlsafe(32)
    with verrou:
        anciennes = {h: e for h, e in etat["sessions"].items() if e > time.time()} if garder else {}
        changer(sessions={**dict(list(anciennes.items())[-19:]), empreinte(secret): time.time() + SESSION})
    req.cookie(secret, SESSION)


def essayer(req):
    essais_ip.compter(req.ip)
    essais_total.compter("")


def installer(req):
    """Premier mot de passe, ou nouveau si l'ancien est oublié : le code affiché par Umbrel fait foi."""
    essayer(req)
    code, mdp = texte(req.data, "code", 200).strip(), texte(req.data, "mdp", 200)
    if not CODE or not hmac.compare_digest(code.encode(), CODE.encode()):
        raise Erreur("Ce code ne correspond pas à celui affiché par Umbrel.", 403)
    if len(mdp) < 8:
        raise Erreur("Choisis un mot de passe d'au moins 8 caractères.")
    changer(mdp=hacher(mdp))
    ouvrir(req, garder=False)
    return vue()


def connexion(req):
    essayer(req)
    mdp, attendu = texte(req.data, "mdp", 200), etat["mdp"]
    if not attendu or not hmac.compare_digest(hacher(mdp, bytes.fromhex(attendu.split(":")[0])), attendu):
        raise Erreur("Mot de passe incorrect.", 403)
    ouvrir(req)
    return vue()


def deconnexion(req):
    with verrou:
        changer(sessions={h: e for h, e in etat["sessions"].items() if h != req.session})
    req.cookie("", 0)
    return {"connecte": False, "installe": True}


def enregistrer_lien(req):
    relectures.compter("")
    lien = agenda.normaliser(texte(req.data, "lien", 4000))
    if not lien:
        raise Erreur("Colle le lien de ton emploi du temps.")
    relever(lien)
    return vue()


def actualiser(req):
    relectures.compter("")
    relever()
    return vue()


ROUTES = {("GET", "/api/etat"): (etat_public, False), ("POST", "/api/installer"): (installer, False),
          ("POST", "/api/connexion"): (connexion, False), ("POST", "/api/deconnexion"): (deconnexion, True),
          ("POST", "/api/lien"): (enregistrer_lien, True), ("POST", "/api/actualiser"): (actualiser, True)}


class Requete(BaseHTTPRequestHandler):
    server_version, sys_version, protocol_version, timeout = "ADE", "", "HTTP/1.1", 30

    def cookie(self, valeur, duree):
        securise = "; Secure" if self.headers.get("X-Forwarded-Proto") == "https" else ""
        self.entetes["Set-Cookie"] = f"{COOKIE}={valeur}; Path=/; Max-Age={duree}; HttpOnly; SameSite=Lax{securise}"

    def repondre(self, code, corps=b"", nature="application/json; charset=utf-8", cache="no-store"):
        if not isinstance(corps, bytes):
            corps = json.dumps(corps, ensure_ascii=False).encode()
        self.send_response(code)
        for k, v in {"Content-Type": nature, "Content-Length": str(len(corps)), "Cache-Control": cache, "Connection": "close",
                     "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
                     "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; "
                     "form-action 'self'; frame-ancestors 'none'", **self.entetes}.items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(corps)

    def lire_corps(self):
        if self.headers.get_content_type() != "application/json" or self.headers.get("Sec-Fetch-Site") == "cross-site":
            raise Erreur("Requête refusée.", 403)
        try:
            taille = int(self.headers.get("Content-Length", ""))
            if not 0 <= taille <= 20_000:
                raise Erreur("Envoi trop gros.", 413)
            d = json.loads(self.rfile.read(taille) or b"{}")
        except (ValueError, RecursionError):
            raise Erreur("Données illisibles.") from None
        if not isinstance(d, dict):
            raise Erreur("Données illisibles.")
        return d

    def traiter(self):
        self.entetes, self.chemin = {}, urlsplit(self.path).path
        self.ip = (self.headers.get("CF-Connecting-IP") or self.client_address[0])[:64]
        try:
            if self.chemin.startswith("/api/"):
                self.api()
            elif self.command in ("GET", "HEAD"):
                self.fichier()
            else:
                raise Erreur("Méthode non autorisée.", 405)
        except Erreur as err:
            self.entetes = {}
            self.repondre(err.code, {"erreur": str(err)})
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            self.close_connection = True
        except Exception as err:  # noqa: BLE001 : toujours répondre, sans détail ni lien dans le journal
            print("Erreur :", type(err).__name__, self.chemin, file=sys.stderr, flush=True)
            self.entetes = {}
            self.repondre(500, {"erreur": "Le serveur a rencontré un problème."})

    do_GET = do_HEAD = do_POST = traiter

    def api(self):
        f, prive = ROUTES.get(("GET" if self.command == "HEAD" else self.command, self.chemin), (None, False))
        if not f:
            raise Erreur("Adresse inconnue.", 404)
        secret = next((p.strip().partition("=")[2] for p in self.headers.get("Cookie", "").split(";") if p.strip().startswith(COOKIE + "=")), "")
        self.session = empreinte(secret) if secret else ""
        self.connecte = etat["sessions"].get(self.session, 0) > time.time()
        if prive and not self.connecte:
            raise Erreur("Connecte-toi pour continuer.", 401)
        self.data = self.lire_corps() if self.command == "POST" else {}
        r = f(self)
        self.entetes["X-Version"] = VERSION
        self.repondre(200, r)

    def fichier(self):
        f = (STATIC / (self.chemin.lstrip("/") or "index.html")).resolve() if "\0" not in self.chemin else STATIC
        if not f.is_relative_to(STATIC) or not f.is_file() or f.suffix not in TYPES:
            return self.repondre(404, b"Introuvable", "text/plain; charset=utf-8")
        corps, cache = f.read_bytes(), "no-cache"
        if f.name in ("index.html", "sw.js"):
            corps, cache = corps.replace(b"__V__", VERSION.encode()), "no-store"
        self.repondre(200, corps, TYPES[f.suffix], cache)

    def log_message(self, *args):
        pass


class Serveur(ThreadingHTTPServer):
    daemon_threads, request_queue_size = True, 64


if __name__ == "__main__":
    charger()
    threading.Thread(target=chaque_heure, daemon=True).start()
    print(f"ADE écoute sur le port {PORT}", file=sys.stderr, flush=True)
    Serveur(("", PORT), Requete).serve_forever()
