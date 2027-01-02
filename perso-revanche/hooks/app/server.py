"""Revanche : vos mini-jeux à deux, en direct. Serveur Python sans dépendance."""
import hashlib, hmac, json, os, secrets, signal, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

import bataille, pousser, zou
from commun import Erreur

STATIC = Path(__file__).resolve().parent / "static"
FICHIER = Path(os.environ.get("DATA_DIR", "data")) / "revanche.json"
PORT = int(os.environ.get("PORT", "8080"))
CODE = os.environ.get("APP_PASSWORD", "")
COOKIE, SESSION, INVITATION = "revanche", 400 * 86400, 7 * 86400
JEUX = {"zou": zou, "bataille": bataille}
REACTIONS = ("Bien joué", "Aïe !", "Même pas mal", "Dépêche !", "Pardon…", "Mouahaha")
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
         ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json"}
# Cloudflare fait garder les .css et .js plusieurs heures : leur adresse change donc avec leur contenu.
VERSION = hashlib.sha256(b"".join(f.read_bytes() for f in sorted(STATIC.glob("*.*")))).hexdigest()[:12]


# --- Données : un seul fichier, réécrit d'un bloc par un fil à part, pour ne jamais faire attendre un coup ---
verrou = threading.RLock()
nouveau, a_ecrire = threading.Condition(verrou), threading.Event()
etat = {"joueurs": [], "sessions": {}, "invitation": None, "vapid": "", "parties": {}, "defi": None, "victoires": {}, "duels": []}
direct = {"v": int(time.time() * 1000), "flux": [0, 0], "vu": [0, 0], "ferme": [0, 0], "present": [False, False], "recu": ["", ""], "dit": None}


def charger():
    FICHIER.parent.mkdir(parents=True, exist_ok=True)
    if FICHIER.exists():
        etat.update(json.loads(FICHIER.read_text("utf-8")))


_ecriture = threading.Lock()


def ecrire():
    with _ecriture:
        a_ecrire.clear()
        with verrou:
            corps = json.dumps(etat, ensure_ascii=False)
        tmp = FICHIER.with_suffix(".tmp")
        with open(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
            f.write(corps)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, FICHIER)


def ecrivain():
    while True:
        a_ecrire.wait()
        try:
            ecrire()
        except Exception as err:  # noqa: BLE001 : on réessaie, le disque peut être plein un moment
            print("Écriture impossible :", type(err).__name__, file=sys.stderr, flush=True)
            a_ecrire.set()
            time.sleep(5)


def prevenir(garder=True):
    """À appeler avec le verrou : réveille les deux téléphones, et fait écrire le fichier."""
    direct["v"] += 1
    nouveau.notify_all()
    if garder:
        a_ecrire.set()


def empreinte(secret):
    return hashlib.sha256(secret.encode()).hexdigest()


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


essais_ip, essais_total, rythme = Limite(10, 900), Limite(100, 900), Limite(60, 10)


# --- Présence : un téléphone est là si son flux est ouvert et s'il donne des nouvelles ---
def presences():
    while True:
        time.sleep(1)
        with verrou:
            t = time.time()
            p = [(direct["flux"][j] > 0 and t - direct["vu"][j] < 45) or t - direct["ferme"][j] < 4 for j in (0, 1)]
            if p != direct["present"]:
                direct["present"] = p
                prevenir(False)


# --- Parties ----------------------------------------------------------------
def commencer(partie, premier):
    partie["num"] += 1
    partie["id"], partie["pret"] = secrets.token_hex(6), [False, False]
    partie["etat"] = JEUX[partie["jeu"]].nouvelle(partie["options"], premier)


def finir(partie):
    g = partie["etat"]["fini"]
    partie["score"][g] += 1
    etat["victoires"].setdefault(partie["jeu"], [0, 0])[g] += 1
    etat["duels"] = (etat["duels"] + [{"jeu": partie["jeu"], "g": g, "t": int(time.time()), "mode": partie["options"].get("mode", "")}])[-2000:]


def vue_partie(p, j):
    a, f = 1 - j, p["etat"]["fini"]
    return {"id": p["id"], "jeu": p["jeu"], "options": p["options"], "score": [p["score"][j], p["score"][a]], "fini": None if f is None else "moi" if f == j else "autre",
            "pret": [p["pret"][j], p["pret"][a]], **JEUX[p["jeu"]].vue(p["etat"], j, p["options"])}


def serie(j):
    """Nombre de manches gagnées d'affilée : positif pour j, négatif pour l'autre."""
    n, d = 0, etat["duels"]
    while n < len(d) and d[-1 - n]["g"] == d[-1]["g"]:
        n += 1
    return n if d and d[-1]["g"] == j else -n


def vue(j):
    with verrou:
        a, js, d = 1 - j, etat["joueurs"], etat["defi"]
        return {"connecte": True, "v": direct["v"], "version": VERSION, "recu": direct["recu"][j], "moi": js[j]["nom"], "autre": js[a]["nom"] if len(js) == 2 else None,
                "present": direct["present"][a], "defi": {**d, "de": d["de"] == j} if d else None,
                "parties": {k: vue_partie(p, j) for k, p in etat["parties"].items()},
                "victoires": {k: [v[j], v[a]] for k, v in etat["victoires"].items()}, "serie": serie(j),
                "duels": [{**x, "g": x["g"] == j} for x in etat["duels"][:-31:-1]],
                "dit": {**direct["dit"], "j": direct["dit"]["j"] == j} if direct["dit"] else None, "notif": bool(js[j]["abos"]), "autreNotif": len(js) == 2 and bool(js[a]["abos"])}


def choix(d, cle, valeurs):
    v = d.get(cle)
    if not isinstance(v, str) or v not in valeurs:
        raise Erreur("Données illisibles.")
    return v


def autre_joueur(req):
    if len(etat["joueurs"]) < 2:
        raise Erreur("Invite d'abord la personne avec qui tu joues.")
    return 1 - req.j


def defier(req):
    jeu, opt = choix(req.data, "jeu", JEUX), req.data.get("options")
    opt = JEUX[jeu].options(opt if isinstance(opt, dict) else {})
    with verrou:
        a = autre_joueur(req)
        if etat["defi"] and etat["defi"]["de"] == a:
            raise Erreur(f"{etat['joueurs'][a]['nom']} vient de te lancer un défi.", 409)
        etat["defi"] = {"id": secrets.token_hex(6), "de": req.j, "jeu": jeu, "options": opt, "t": int(time.time())}
        prevenir()
        if not direct["present"][a]:
            threading.Thread(target=notifier, args=(a,), daemon=True).start()
    return vue(req.j)


def repondre_defi(req):
    """Accepter ou refuser le défi de l'autre, ou retirer le sien."""
    with verrou:
        d = etat["defi"]
        if not d or d["id"] != req.data.get("id"):
            raise Erreur("Ce défi n'est plus d'actualité.", 409)
        if req.data.get("oui") is True:
            if d["de"] == req.j:
                raise Erreur("C'est à l'autre d'accepter.", 409)
            etat["parties"][d["jeu"]] = p = {"jeu": d["jeu"], "options": d["options"], "score": [0, 0], "num": 0}
            commencer(p, secrets.randbelow(2))
        etat["defi"] = None
        prevenir()
    return vue(req.j)


def coup(req):
    jeu, c, n = choix(req.data, "jeu", JEUX), req.data.get("coup"), req.data.get("n")
    if not isinstance(c, dict) or not isinstance(n, str) or not 0 < len(n) <= 40:
        raise Erreur("Données illisibles.")
    with verrou:
        if n == direct["recu"][req.j]:
            return vue(req.j)  # déjà joué : le téléphone renvoie son coup quand le réseau a coupé avant la réponse
        p = etat["parties"].get(jeu)
        if not p or p["id"] != req.data.get("id"):
            raise Erreur("Cette manche est finie.", 409)
        JEUX[jeu].jouer(p["etat"], req.j, c, p["options"])
        direct["recu"][req.j] = n
        if p["etat"]["fini"] is not None:
            finir(p)
        prevenir()
        return vue(req.j)


def revanche(req):
    jeu = choix(req.data, "jeu", JEUX)
    with verrou:
        p = etat["parties"].get(jeu)
        if p and p["id"] == req.data.get("id") and p["etat"]["fini"] is not None:
            p["pret"][req.j] = True
            if all(p["pret"]):
                commencer(p, 1 - p["etat"]["fini"])  # le perdant commence
            prevenir()
    return vue(req.j)


def dire(req):
    t = choix(req.data, "texte", REACTIONS)
    rythme.compter(req.j)
    with verrou:
        direct["dit"] = {"n": secrets.token_hex(4), "j": req.j, "texte": t, "t": time.time()}
        prevenir(False)
    return {}


# --- Notifications ----------------------------------------------------------
def notifier(j):
    with verrou:
        abos, cle = list(etat["joueurs"][j]["abos"]), int(etat["vapid"], 16)
    for url in abos:
        if pousser.envoyer(cle, url, "https://github.com/remiboes/umbrel-applis") in (404, 410):
            with verrou:
                etat["joueurs"][j]["abos"] = [x for x in etat["joueurs"][j]["abos"] if x != url]
                prevenir()


def cle_notif(req):
    return {"cle": pousser.cle_publique(int(etat["vapid"], 16))}


def abonner(req):
    url = pousser.verifier_adresse(req.data.get("url"))
    with verrou:
        for x in etat["joueurs"]:
            x["abos"] = [u for u in x["abos"] if u != url]
        if req.data.get("oui") is True:
            etat["joueurs"][req.j]["abos"] = (etat["joueurs"][req.j]["abos"] + [url])[-5:]
        prevenir()
    return vue(req.j)


NOMS = {"zou": "à Zou", "bataille": "à la bataille navale"}


def lire_notif(req):
    d = etat["defi"]
    if d and d["de"] != req.j:
        return {"titre": f"{etat['joueurs'][d['de']]['nom']} te défie !", "texte": f"Une partie, {NOMS[d['jeu']]} ?"}
    return {"titre": "Revanche", "texte": "Un défi t'attendait, il a été retiré."}


# --- Profils ----------------------------------------------------------------
def nom_valide(v):
    v = " ".join(v.split()) if isinstance(v, str) else ""
    if not 0 < len(v) <= 14 or not v.isprintable():
        raise Erreur("Écris un prénom de 14 lettres au plus.")
    return v


def etat_public(req):
    return vue(req.j) if req.j is not None else {"connecte": False, "installe": bool(etat["joueurs"])}


def ouvrir(req, j):
    secret, t = secrets.token_urlsafe(32), time.time()
    with verrou:
        gardees = [(h, x) for h, x in etat["sessions"].items() if x["fin"] > t][-19:]
        etat["sessions"] = {**dict(gardees), empreinte(secret): {"j": j, "fin": t + SESSION}}
        prevenir()
    ecrire()
    req.cookie(secret, SESSION)
    return vue(j)


def essayer(req):
    essais_ip.compter(req.ip)
    essais_total.compter("")


def installer(req):
    """Première ouverture, ou accès perdu : le code affiché par Umbrel fait foi."""
    essayer(req)
    code = req.data.get("code")
    if not CODE or not isinstance(code, str) or not hmac.compare_digest(code.strip().encode(), CODE.encode()):
        raise Erreur("Ce code ne correspond pas à celui affiché par Umbrel.", 403)
    with verrou:
        if not etat["joueurs"]:
            etat["joueurs"].append({"nom": nom_valide(req.data.get("nom")), "abos": []})
            return ouvrir(req, 0)
        j = req.data.get("j")
        if type(j) is not int or not 0 <= j < len(etat["joueurs"]):
            return {"profils": [x["nom"] for x in etat["joueurs"]]}
        return ouvrir(req, j)


def inviter(req):
    """Lien à usage unique : pour l'autre joueur, ou pour un autre téléphone à soi."""
    jeton = secrets.token_urlsafe(18)
    with verrou:
        etat["invitation"] = {"h": empreinte(jeton), "j": req.j if req.data.get("moi") is True else 1 - req.j, "de": req.j, "fin": time.time() + INVITATION}
        prevenir()
    return {"jeton": jeton}


def rejoindre(req):
    essayer(req)
    jeton = req.data.get("jeton")
    with verrou:
        inv = etat["invitation"]
        if not inv or inv["fin"] < time.time() or not isinstance(jeton, str) or not hmac.compare_digest(empreinte(jeton[:200]), inv["h"]):
            raise Erreur("Ce lien a déjà servi ou n'est plus valable. Demande un nouveau lien.", 403)
        j, js = inv["j"], etat["joueurs"]
        if req.data.get("oui") is not True:
            return {"de": js[inv["de"]]["nom"], "nom": js[j]["nom"] if j < len(js) else None}
        if j == len(js):
            js.append({"nom": nom_valide(req.data.get("nom")), "abos": []})
        etat["invitation"] = None
        return ouvrir(req, j)


def renommer(req):
    with verrou:
        etat["joueurs"][req.j]["nom"] = nom_valide(req.data.get("nom"))
        prevenir()
    return vue(req.j)


def deconnexion(req):
    with verrou:
        etat["sessions"].pop(req.session, None)
        prevenir()
    req.cookie("", 0)
    return {"connecte": False, "installe": True}


def ici(req):
    return {}


ROUTES = {("GET", "/api/etat"): (etat_public, False), ("POST", "/api/installer"): (installer, False), ("POST", "/api/rejoindre"): (rejoindre, False),
          **{("POST", "/api/" + n): (f, True) for n, f in {"inviter": inviter, "renommer": renommer, "deconnexion": deconnexion, "ici": ici, "defier": defier, "defi": repondre_defi,
                                                         "coup": coup, "revanche": revanche, "dire": dire, "cle": cle_notif, "abonner": abonner, "notif": lire_notif}.items()}}


class Requete(BaseHTTPRequestHandler):
    server_version, sys_version, protocol_version, timeout = "Revanche", "", "HTTP/1.1", 30

    def cookie(self, valeur, duree):
        securise = "; Secure" if self.headers.get("X-Forwarded-Proto") == "https" else ""
        self.entetes["Set-Cookie"] = f"{COOKIE}={valeur}; Path=/; Max-Age={duree}; HttpOnly; SameSite=Lax{securise}"

    def repondre(self, code, corps=b"", nature="application/json; charset=utf-8", cache="no-store"):
        if not isinstance(corps, bytes):
            corps = json.dumps(corps, ensure_ascii=False).encode()
        self.send_response(code)
        for k, v in {"Content-Type": nature, "Content-Length": str(len(corps)), "Cache-Control": cache, "Connection": "close",
                     "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
                     "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; base-uri 'none'; "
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
        secret = next((p.strip().partition("=")[2] for p in self.headers.get("Cookie", "").split(";") if p.strip().startswith(COOKIE + "=")), "")
        self.session = empreinte(secret) if secret else ""
        s = etat["sessions"].get(self.session)
        self.j = s["j"] if s and s["fin"] > time.time() else None
        if self.j is not None:
            direct["vu"][self.j] = time.time()
        if self.chemin == "/api/flux" and self.command == "GET" and self.j is not None:
            return self.flux()
        f, prive = ROUTES.get(("GET" if self.command == "HEAD" else self.command, self.chemin), (None, self.chemin == "/api/flux"))
        if prive and self.j is None:
            raise Erreur("Connecte-toi pour continuer.", 401)
        if not f:
            raise Erreur("Adresse inconnue.", 404)
        self.data = self.lire_corps() if self.command == "POST" else {}
        self.repondre(200, f(self))

    def flux(self):
        """Envoie l'état complet à chaque changement : un message perdu n'a aucune importance, le suivant le remplace."""
        j, v = self.j, 0
        self.close_connection = True
        with verrou:
            direct["flux"][j] += 1
        try:
            self.send_response(200)
            for k, x in {"Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no", "Connection": "close"}.items():
                self.send_header(k, x)
            self.end_headers()
            while True:
                with nouveau:
                    change = nouveau.wait_for(lambda: direct["v"] != v, 5)
                    if self.session not in etat["sessions"]:
                        return
                    corps = vue(j) if change else {"ping": 1}
                    v = direct["v"]
                self.wfile.write(f"data: {json.dumps(corps, ensure_ascii=False)}\n\n".encode())
        finally:
            with verrou:
                direct["flux"][j] -= 1
                if not direct["flux"][j]:
                    direct["ferme"][j] = time.time()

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
    if not etat["vapid"]:
        etat["vapid"] = pousser.nouvelle_cle()
    for f in (ecrivain, presences):
        threading.Thread(target=f, daemon=True).start()
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    print(f"Revanche écoute sur le port {PORT}", file=sys.stderr, flush=True)
    try:
        Serveur(("", PORT), Requete).serve_forever()
    finally:
        ecrire()
