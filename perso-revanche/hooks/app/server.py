"""Revanche : des mini-jeux à deux, en direct, entre amis. Serveur Python sans dépendance."""
import gzip, hashlib, hmac, json, os, re, secrets, shutil, signal, smtplib, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

import aligne, bataille, billard, bowling, courriel, des, domino, flechettes, mancala, mots, murs, pions, pousser, reflexes, zou
from commun import NUL, Erreur

STATIC = Path(__file__).resolve().parent / "static"
FICHIER = Path(os.environ.get("DATA_DIR", "data")) / "revanche.json"
PORT = int(os.environ.get("PORT", "8080"))
CODE = os.environ.get("APP_PASSWORD", "")
JOUR = 86400
COOKIE, SESSION, INVITATION = "revanche", 400 * JOUR, 14 * JOUR
JEUX = {"zou": zou, "bataille": bataille, "domino": domino, "mancala": mancala, "flechettes": flechettes, "bowling": bowling, "billard": billard, "aligne": aligne, "mots": mots, "murs": murs, "pions": pions, "des": des, "reflexes": reflexes}
REACTIONS = ("Bien joué", "Aïe !", "Même pas mal", "Dépêche !", "Pardon…", "Mouahaha")
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
         ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json",
         ".m4a": "audio/mp4", ".mp3": "audio/mpeg", ".webp": "image/webp", ".jpg": "image/jpeg"}
FIXES = ("lib", "musique", "sons", "images")  # dossiers dont les fichiers changent de nom quand ils changent de contenu
# Cloudflare fait garder les .css et .js plusieurs heures : leur adresse change donc avec leur contenu.
VERSION = hashlib.sha256(b"".join(f.read_bytes() for f in sorted(STATIC.glob("*.*")))).hexdigest()[:12]


# --- Données : un seul fichier, réécrit d'un bloc par un fil à part, pour ne jamais faire attendre un coup ---
verrou = threading.RLock()
nouveau, a_ecrire = threading.Condition(verrou), threading.Event()
etat = {"comptes": {}, "suite": 1, "sessions": {}, "paires": {}, "demandes": [], "liens": {}, "inscriptions": {}, "oublis": {}, "vapid": "", "envois": [],
        "mail": {"adresse": "", "smtp_hote": "", "smtp_port": 587, "smtp_compte": "", "smtp_mdp": "", "smtp_de": ""}}
v_depart = int(time.time() * 1000)
direct = {"v": v_depart, "pour": {}, "ici": {}, "dit": {}}  # jamais écrit : numéros d'état, présence et réactions


def charger():
    FICHIER.parent.mkdir(parents=True, exist_ok=True)
    if FICHIER.exists():
        d = json.loads(FICHIER.read_text("utf-8"))
        if "joueurs" in d:
            shutil.copy2(FICHIER, FICHIER.with_name("revanche-avant-0.3.json"))
            d = depuis_deux(d)
        etat.update(d)


def depuis_deux(d):
    """Avant la 0.3, l'appli ne connaissait que deux joueurs, 0 et 1 : ils deviennent les comptes 1 et 2, et sont amis."""
    n, t, inv = {k: d[k] for k in ("vapid", "envois", "mail") if k in d}, time.time(), d.get("invitation")
    n["comptes"] = {str(j + 1): {"email": "", "mdp": "", **x, "gere": j == 0} for j, x in enumerate(d["joueurs"])}
    n["suite"] = len(n["comptes"]) + 1
    n["sessions"] = {h: {**x, "j": x["j"] + 1} for h, x in d["sessions"].items()}
    n["oublis"] = {h: {**x, "j": x["j"] + 1} for h, x in d.get("oublis", {}).items()}
    if len(d["joueurs"]) == 2:
        n["paires"] = {"1-2": {"a": 1, "b": 2, "ami": True, **{k: d[k] for k in ("parties", "defi", "victoires", "duels")}}}
    elif inv and inv["fin"] > t:
        n["liens"] = {inv["h"]: {"de": inv["de"] + 1, "email": inv.get("email", ""), "fin": inv["fin"]}}
        n["inscriptions"] = {h: {**i, "lien": inv["h"]} for h, i in d.get("inscriptions", {}).items()}
    return n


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


# Ne jamais appeler ecrire() avec le verrou en main : l'écrivain pourrait attendre l'un pendant qu'on attend l'autre.
def ecrivain():
    while True:
        a_ecrire.wait()
        try:
            ecrire()
        except Exception as err:  # noqa: BLE001 : on réessaie, le disque peut être plein un moment
            print("Écriture impossible :", type(err).__name__, file=sys.stderr, flush=True)
            a_ecrire.set()
            time.sleep(5)


def prevenir(*comptes, garder=True):
    """À appeler avec le verrou : réveille les téléphones de ces comptes, et fait écrire le fichier."""
    direct["v"] += 1
    for c in comptes:
        direct["pour"][c] = direct["v"]
    nouveau.notify_all()
    if garder:
        a_ecrire.set()


def empreinte(secret):
    return hashlib.sha256(secret.encode()).hexdigest()


_calculs = threading.BoundedSemaphore(2)  # scrypt demande 32 Mo par calcul


def _scrypt(mdp, sel):
    with _calculs:
        return hashlib.scrypt(mdp.encode(), salt=sel, n=2**15, r=8, p=1, maxmem=2**26, dklen=32)


def hacher(mdp):
    """Lent exprès : à appeler sans le verrou, pour ne pas ralentir une partie en cours."""
    sel = secrets.token_bytes(16)
    return f"{sel.hex()}:{_scrypt(mdp, sel).hex()}"


def verifier(mdp, stocke):
    """Même durée que le compte existe ou non (stocke vide)."""
    sel, attendu = (stocke or f"{'00' * 16}:{'00' * 32}").split(":")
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


essais_ip, essais_total, rythme = Limite(20, 900), Limite(150, 900), Limite(60, 10)
essais_compte, mails_adresse, mails_ip, mails_total = Limite(8, 900), Limite(3, 3600), Limite(10, 3600), Limite(90, JOUR)


# --- Amis : tout ce qui se joue entre deux comptes est rangé dans leur paire, où ils portent les numéros 0 et 1 ---
def qui(c):
    return etat["comptes"][str(c)]


def paires(c):
    return [p for p in etat["paires"].values() if p["ami"] and c in (p["a"], p["b"])]


def autre_de(p, c):
    return p["b"] if p["a"] == c else p["a"]


def lier(x, y):
    """Devenir amis, avec le verrou. D'anciens amis retrouvent leurs parties et leurs scores."""
    a, b = sorted((x, y))
    p = etat["paires"].setdefault(f"{a}-{b}", {"a": a, "b": b, "ami": True, "parties": {}, "defi": None, "victoires": {}, "duels": []})
    p["ami"] = True
    etat["demandes"] = [d for d in etat["demandes"] if {d["de"], d["a"]} != {a, b}]
    prevenir(a, b)


def entre(req):
    """La paire formée avec l'ami choisi, et mon numéro dedans."""
    x = req.data.get("ami")
    p = next((p for p in paires(req.j) if autre_de(p, req.j) == x), None) if type(x) is int else None
    if not p:
        raise Erreur("Cette personne n'est pas dans tes amis.", 404)
    return p, 0 if p["a"] == req.j else 1


# --- Présence : un téléphone est là si son flux est ouvert et s'il donne des nouvelles ---
def ici_de(c):
    return direct["ici"].setdefault(c, {"flux": 0, "vu": 0, "ferme": 0, "la": False, "recu": "", "cache": False, "essai": 0})


def presences():
    while True:
        time.sleep(1)
        with verrou:
            t = time.time()
            for c, i in direct["ici"].items():
                la = (i["flux"] > 0 and t - i["vu"] < 45) or t - i["ferme"] < 4
                if la != i["la"]:
                    i["la"] = la
                    prevenir(*(autre_de(p, c) for p in paires(c)), garder=False)


# --- Parties ----------------------------------------------------------------
def commencer(partie, premier):
    partie["num"] += 1
    partie["id"], partie["pret"] = secrets.token_hex(6), [False, False]
    avant, jeu = partie.get("etat"), JEUX[partie["jeu"]]
    partie["etat"] = jeu.nouvelle(partie["options"], premier)
    if avant and hasattr(jeu, "heriter"):
        jeu.heriter(partie["etat"], avant)


def finir(paire, partie):
    partie.pop("arret", None)
    g = partie["etat"]["fini"]
    if g == NUL:
        return
    partie["score"][g] += 1
    paire["victoires"].setdefault(partie["jeu"], [0, 0])[g] += 1
    paire["duels"] = (paire["duels"] + [{"jeu": partie["jeu"], "g": g, "t": int(time.time()), "mode": partie["options"].get("mode", "")}])[-2000:]


def vue_partie(p, j):
    a, f = 1 - j, p["etat"]["fini"]
    return {"id": p["id"], "jeu": p["jeu"], "options": p["options"], "score": [p["score"][j], p["score"][a]], "fini": None if f is None else "nul" if f == NUL else "moi" if f == j else "autre",
            "pret": [p["pret"][j], p["pret"][a]], "arret": {"id": p["arret"]["id"], "de": p["arret"]["de"] == j} if p.get("arret") else None, **JEUX[p["jeu"]].vue(p["etat"], j, p["options"])}


def serie(duels, j):
    """Nombre de manches gagnées d'affilée : positif pour j, négatif pour l'autre."""
    n = 0
    while n < len(duels) and duels[-1 - n]["g"] == duels[-1]["g"]:
        n += 1
    return n if duels and duels[-1]["g"] == j else -n


def vue_ami(p, c):
    j, x, d = 0 if p["a"] == c else 1, autre_de(p, c), p["defi"]
    dit = direct["dit"].get((p["a"], p["b"]))
    return {"id": x, "nom": qui(x)["nom"], "present": ici_de(x)["la"], "notif": bool(qui(x)["abos"]), "defi": {**d, "de": d["de"] == j} if d else None,
            "parties": {k: vue_partie(q, j) for k, q in p["parties"].items()}, "victoires": {k: [v[j], v[1 - j]] for k, v in p["victoires"].items()},
            "serie": serie(p["duels"], j), "duels": [{**y, "g": y["g"] == j} for y in p["duels"][:-31:-1]], "dit": {**dit, "j": dit["j"] == j} if dit else None}


def vue(c):
    with verrou:
        return {"connecte": True, "v": direct["v"], "version": VERSION, "recu": ici_de(c)["recu"], "moi": qui(c)["nom"], "compte": compte(c),
                "amis": [vue_ami(p, c) for p in paires(c)], "demandes": [{"id": d["de"], "nom": qui(d["de"])["nom"]} for d in etat["demandes"] if d["a"] == c]}


def choix(d, cle, valeurs):
    v = d.get(cle)
    if not isinstance(v, str) or v not in valeurs:
        raise Erreur("Données illisibles.")
    return v


def defier(req):
    jeu, opt = choix(req.data, "jeu", JEUX), req.data.get("options")
    opt = JEUX[jeu].options(opt if isinstance(opt, dict) else {})
    with verrou:
        p, j = entre(req)
        a = autre_de(p, req.j)
        if p["defi"] and p["defi"]["de"] != j:
            raise Erreur(f"{qui(a)['nom']} vient de te lancer un défi.", 409)
        p["defi"] = {"id": secrets.token_hex(6), "de": j, "jeu": jeu, "options": opt, "t": int(time.time())}
        prevenir(p["a"], p["b"])
        inviter_absent(a, lambda d=p["defi"]: p["defi"] is d)
    return vue(req.j)


def repondre_defi(req):
    """Accepter ou refuser le défi de l'autre, ou retirer le sien."""
    with verrou:
        p, j = entre(req)
        d = p["defi"]
        if not d or d["id"] != req.data.get("id"):
            raise Erreur("Ce défi n'est plus d'actualité.", 409)
        if req.data.get("oui") is True:
            if d["de"] == j:
                raise Erreur("C'est à l'autre d'accepter.", 409)
            p["parties"][d["jeu"]] = q = {"jeu": d["jeu"], "options": d["options"], "score": [0, 0], "num": 0, "etat": p["parties"].get(d["jeu"], {}).get("etat")}
            commencer(q, secrets.randbelow(2))
        p["defi"] = None
        prevenir(p["a"], p["b"])
    return vue(req.j)


def coup(req):
    jeu, c, n = choix(req.data, "jeu", JEUX), req.data.get("coup"), req.data.get("n")
    if not isinstance(c, dict) or not isinstance(n, str) or not 0 < len(n) <= 40:
        raise Erreur("Données illisibles.")
    with verrou:
        if n == ici_de(req.j)["recu"]:
            return vue(req.j)  # déjà joué : le téléphone renvoie son coup quand le réseau a coupé avant la réponse
        p, j = entre(req)
        q = p["parties"].get(jeu)
        if not q or q["id"] != req.data.get("id"):
            raise Erreur("Cette manche est finie.", 409)
        JEUX[jeu].jouer(q["etat"], j, c, q["options"])
        ici_de(req.j)["recu"] = n
        if q["etat"]["fini"] is not None:
            finir(p, q)
        prevenir(p["a"], p["b"])
        return vue(req.j)


def revanche(req):
    jeu = choix(req.data, "jeu", JEUX)
    with verrou:
        p, j = entre(req)
        q = p["parties"].get(jeu)
        if q and q["id"] == req.data.get("id") and q["etat"]["fini"] is not None:
            deja, q["pret"][j] = q["pret"][j], True
            if not all(q["pret"]) and not deja:
                inviter_absent(autre_de(p, req.j), lambda n=q["id"]: q["id"] == n and p["parties"].get(jeu) is q)
            if all(q["pret"]):
                f = q["etat"]["fini"]
                commencer(q, secrets.randbelow(2) if f == NUL else 1 - f)  # le perdant commence
            prevenir(p["a"], p["b"])
    return vue(req.j)


def annuler(req):
    """Demander d'arrêter la partie en cours, retirer sa demande, ou répondre à celle de l'autre. Une partie annulée ne compte pas."""
    jeu, quoi = choix(req.data, "jeu", JEUX), choix(req.data, "quoi", ("demander", "non", "oui"))
    if quoi == "demander":
        rythme.compter(req.j)
    with verrou:
        p, j = entre(req)
        q = p["parties"].get(jeu)
        if not q or q["id"] != req.data.get("id") or q["etat"]["fini"] is not None:
            raise Erreur("Cette partie est déjà finie.", 409)
        d = q.get("arret")
        if quoi == "demander" and not d:
            q["arret"] = d = {"id": secrets.token_hex(6), "de": j, "t": int(time.time())}
            inviter_absent(autre_de(p, req.j), lambda: q.get("arret") is d and p["parties"].get(jeu) is q)
        elif d and d["de"] != j and quoi != "non":  # il accepte, ou il le demandait aussi
            del p["parties"][jeu]
        elif quoi == "non":
            q.pop("arret", None)
        elif quoi == "oui":
            raise Erreur("Cette demande a été retirée.", 409)
        prevenir(p["a"], p["b"])
    return vue(req.j)


def dire(req):
    t = choix(req.data, "texte", REACTIONS)
    rythme.compter(req.j)
    with verrou:
        p, j = entre(req)
        direct["dit"][p["a"], p["b"]] = {"n": secrets.token_hex(4), "j": j, "texte": t}
        prevenir(p["a"], p["b"], garder=False)
    return {}


# --- Notifications ----------------------------------------------------------
def inviter_absent(c, valable):
    """Prévient c s'il n'a pas l'appli sous les yeux, ou s'il la quitte dans la minute sans avoir répondu."""
    def suivre():
        for _ in range(60):
            with verrou:
                if not valable():
                    return
                absent = not ici_de(c)["la"] or ici_de(c)["cache"]
            if absent:
                return notifier(c)
            time.sleep(1)
    threading.Thread(target=suivre, daemon=True).start()


def notifier(c):
    with verrou:
        abos, cle = list(qui(c)["abos"]), int(etat["vapid"], 16)
    for url in abos:
        if pousser.envoyer(cle, url, "https://github.com/remiboes/umbrel-applis") in (404, 410):
            with verrou:
                qui(c)["abos"] = [x for x in qui(c)["abos"] if x != url]
                prevenir(c)


def cle_notif(req):
    return {"cle": pousser.cle_publique(int(etat["vapid"], 16))}


def abonner(req):
    url = pousser.verifier_adresse(req.data.get("url"))
    with verrou:
        for x in etat["comptes"].values():
            x["abos"] = [u for u in x["abos"] if u != url]
        if req.data.get("oui") is True:
            qui(req.j)["abos"] = (qui(req.j)["abos"] + [url])[-5:]
            if req.data.get("essai") is True:
                ici_de(req.j)["essai"] = time.time()
                threading.Thread(target=notifier, args=(req.j,), daemon=True).start()
        prevenir(req.j, *(autre_de(p, req.j) for p in paires(req.j)))
    return vue(req.j)


NOMS = {"zou": "à Zou", "bataille": "à la bataille navale", "domino": "aux dominos", "mancala": "au mancala", "flechettes": "aux fléchettes", "bowling": "au bowling", "billard": "au billard", "aligne": "à Aligne 4", "mots": "au duel de mots", "murs": "à Murs", "pions": "aux pions cachés", "des": "aux dés menteurs", "reflexes": "au duel de réflexes"}


def lire_notif(req):
    with verrou:
        if time.time() - ici_de(req.j)["essai"] < 60:
            ici_de(req.j)["essai"] = 0
            return {"titre": "C'est prêt !", "texte": "Les invitations à jouer arriveront ici."}
        recus = [(p["defi"]["t"], autre_de(p, req.j), p["defi"]["jeu"]) for p in paires(req.j) if p["defi"] and p["defi"]["de"] != (0 if p["a"] == req.j else 1)]
        if recus:
            _, x, jeu = max(recus)
            return {"titre": f"{qui(x)['nom']} te défie !", "texte": f"Une partie, {NOMS[jeu]} ?"}
        for p in paires(req.j):
            j = 0 if p["a"] == req.j else 1
            for jeu, q in p["parties"].items():
                if q["pret"][1 - j] and not q["pret"][j] and q["etat"]["fini"] is not None:
                    return {"titre": f"{qui(autre_de(p, req.j))['nom']} veut rejouer", "texte": f"Une revanche, {NOMS[jeu]} ?", "lien": f"/#jeu/{jeu}"}
                if q.get("arret") and q["arret"]["de"] != j:
                    return {"titre": f"{qui(autre_de(p, req.j))['nom']} voudrait annuler la partie", "texte": f"Vous jouez {NOMS[jeu]}. Tu es d'accord ?", "lien": f"/#jeu/{jeu}"}
        d = next((d for d in reversed(etat["demandes"]) if d["a"] == req.j), None)
        if d:
            return {"titre": "Demande d'ami", "texte": f"{qui(d['de'])['nom']} veut jouer avec toi."}
    return {"titre": "Revanche", "texte": "Une demande t'attendait, elle a été retirée."}


# --- Comptes ----------------------------------------------------------------
# On entre sur invitation d'un ami. Le compte qui a installé l'appli (« gere ») règle l'envoi d'e-mails.
def nom_valide(v):
    v = " ".join(v.split()) if isinstance(v, str) else ""
    if not 0 < len(v) <= 14 or not v.isprintable():
        raise Erreur("Écris un prénom de 14 lettres au plus.")
    return v


def adresse_mail(v):
    v = v.strip().lower() if isinstance(v, str) else ""
    if len(v) > 254 or not re.fullmatch(r"[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+", v, re.A):
        raise Erreur("Cette adresse e-mail n'est pas valable.")
    return v


def nouveau_mdp(d):
    v = d.get("mdp")
    if not isinstance(v, str) or not 8 <= len(v) <= 200:
        raise Erreur("Choisis un mot de passe d'au moins 8 caractères.")
    return v


def mdp_recu(d, cle="mdp"):
    v = d.get(cle)
    return v[:200] if isinstance(v, str) else ""


def jeton_recu(d, cle="jeton"):
    v = d.get(cle)
    return empreinte(v[:200]) if isinstance(v, str) and v else ""


def mail_pret():
    return bool(etat["mail"]["smtp_hote"] and etat["mail"]["smtp_de"] and etat["mail"]["adresse"])


def compte(c):
    x = qui(c)
    r = {"email": x["email"], "complet": bool(x["mdp"]), "mail": mail_pret(), "gere": x["gere"]}
    if x["gere"]:
        r["reglages"] = {k: v for k, v in etat["mail"].items() if k != "smtp_mdp"}
        r["envois"] = etat["envois"][:-6:-1]
    return r


def par_mail(email):
    return next((int(c) for c, x in etat["comptes"].items() if x["email"] == email), None)


def creer(x, gere=False):
    """Avec le verrou."""
    if len(etat["comptes"]) >= 200:
        raise Erreur("Il n'y a plus de place pour un nouveau compte.")
    c, etat["suite"] = etat["suite"], etat["suite"] + 1
    etat["comptes"][str(c)] = {**x, "abos": [], "gere": gere}
    return c


def etat_public(req):
    return vue(req.j) if req.j is not None else {"connecte": False, "installe": bool(etat["comptes"]), "mail": mail_pret()}


def ouvrir(req, j, seule=False):
    """Nouvelle session. À appeler sans le verrou."""
    secret, t = secrets.token_urlsafe(32), time.time()
    with verrou:
        gardees = [(h, x) for h, x in etat["sessions"].items() if x["fin"] > t and not (seule and x["j"] == j)][-999:]
        etat["sessions"] = {**dict(gardees), empreinte(secret): {"j": j, "fin": t + SESSION}}
        prevenir(j)
    ecrire()
    req.cookie(secret, SESSION)
    return vue(j)


def essayer(req):
    essais_ip.compter(req.ip)
    essais_total.compter("")


def changer_mdp(c, h):
    qui(c)["mdp"] = h
    etat["oublis"] = {k: o for k, o in etat["oublis"].items() if o["j"] != c}


def installer(req):
    """Première ouverture, ou accès perdu : le code affiché par Umbrel fait foi."""
    essayer(req)
    code, d = req.data.get("code"), req.data
    if not CODE or not isinstance(code, str) or not hmac.compare_digest(code.strip().encode(), CODE.encode()):
        raise Erreur("Ce code ne correspond pas à celui affiché par Umbrel.", 403)
    if not etat["comptes"]:
        x = {"nom": nom_valide(d.get("nom")), "email": adresse_mail(d.get("email")), "mdp": hacher(nouveau_mdp(d))}
        with verrou:
            if etat["comptes"]:
                raise Erreur("L'appli est déjà installée.", 409)
            c = creer(x, gere=True)
        return ouvrir(req, c)
    c = d.get("j")
    if type(c) is not int or str(c) not in etat["comptes"]:
        return {"profils": [{"id": int(k), "nom": x["nom"], "email": x["email"]} for k, x in etat["comptes"].items()]}
    if not qui(c)["mdp"]:
        return ouvrir(req, c)
    h = hacher(nouveau_mdp(d))
    with verrou:
        changer_mdp(c, h)
    return ouvrir(req, c, seule=True)


def connexion(req):
    essayer(req)
    email = adresse_mail(req.data.get("email"))
    essais_compte.compter(email)
    c = par_mail(email)
    if not verifier(mdp_recu(req.data), qui(c)["mdp"] if c else ""):
        raise Erreur("E-mail ou mot de passe incorrect.", 403)
    return ouvrir(req, c)


def completer(req):
    """Profil créé avant la 0.2, quand il n'y avait ni e-mail ni mot de passe."""
    email, h = adresse_mail(req.data.get("email")), hacher(nouveau_mdp(req.data))
    with verrou:
        x = qui(req.j)
        if x["mdp"]:
            raise Erreur("Ton compte est déjà prêt.", 409)
        if par_mail(email) not in (None, req.j):
            raise Erreur("Cette adresse sert déjà à un autre compte.")
        x["email"], x["mdp"] = email, h
        prevenir(req.j)
    ecrire()
    return vue(req.j)


# --- E-mails ---
def limiter_mail(req, email):
    mails_ip.compter(req.ip)
    mails_adresse.compter(email)
    mails_total.compter("")


def poster(email, sujet, *reste):
    """Envoie, note le résultat pour la personne qui gère l'appli, et dit si le service a accepté. Sans le verrou."""
    raison = ""
    try:
        courriel.envoyer(dict(etat["mail"]), email, sujet, *reste)
    except (OSError, smtplib.SMTPException, ValueError) as err:
        raison = courriel.expliquer(err)
        print("E-mail non envoyé :", raison.partition(" ")[0], file=sys.stderr, flush=True)
    with verrou:
        etat["envois"] = (etat["envois"] + [{"t": int(time.time()), "a": email, "sujet": sujet, "erreur": raison}])[-10:]
        prevenir(*(int(c) for c, x in etat["comptes"].items() if x["gere"]))
    return not raison


def inviter(req):
    """Lien d'ami à usage unique, à partager ou envoyé par e-mail. Si l'adresse a déjà un compte, la demande s'affiche aussi dans l'appli."""
    email = adresse_mail(req.data["email"]) if req.data.get("email") else ""
    rythme.compter(("lien", req.j))
    if email:
        if not mail_pret():
            raise Erreur("L'envoi d'e-mails n'est pas encore réglé. Partage plutôt un lien.")
        if email == qui(req.j)["email"]:
            raise Erreur("C'est ta propre adresse.")
        limiter_mail(req, email)
    jeton, t = secrets.token_urlsafe(18), time.time()
    with verrou:
        etat["liens"] = {h: i for h, i in etat["liens"].items() if i["fin"] > t and not (email and i["email"] == email and i["de"] == req.j)}
        miens = [h for h, i in etat["liens"].items() if i["de"] == req.j]
        for h in miens[:-29]:
            del etat["liens"][h]
        etat["liens"][empreinte(jeton)] = {"de": req.j, "email": email, "fin": t + INVITATION}
        c = par_mail(email) if email else None
        if c and all(autre_de(p, req.j) != c for p in paires(req.j)) and {"de": req.j, "a": c} not in etat["demandes"]:
            etat["demandes"].append({"de": req.j, "a": c})
            prevenir(c)
            threading.Thread(target=notifier, args=(c,), daemon=True).start()
        prevenir(req.j)
        nom = qui(req.j)["nom"]
    if not email:
        return {"jeton": jeton}
    # Même e-mail et même réponse que l'adresse ait un compte ou non.
    if not poster(email, f"{nom} te défie sur Revanche", f"{nom} t'invite à jouer à deux, chacun sur son téléphone.\n\nOuvre ce lien, valable 14 jours, pour répondre. "
                  "Si tu ne connais pas cette personne, ignore cet e-mail.", "Jouer", f"{etat['mail']['adresse']}/#i={jeton}"):
        raise Erreur("L'e-mail n'a pas pu partir vers cette adresse. Vérifie-la, ou partage plutôt un lien.", 502)
    return {"a": email}


def lien_recu(req):
    h = jeton_recu(req.data)
    i = etat["liens"].get(h)
    if not i or i["fin"] < time.time():
        raise Erreur("Cette invitation a déjà servi ou n'est plus valable. Demande un nouveau lien.", 410)
    return h, i


def rejoindre(req):
    """Ce que montre une invitation, puis la création du compte. L'adresse est confirmée par e-mail, sauf si le lien y a déjà été envoyé."""
    essayer(req)
    (h, inv), d = lien_recu(req), req.data
    if d.get("oui") is not True:
        return {"de": qui(inv["de"])["nom"], "id": inv["de"], "email": inv["email"]}
    nom, email, mdp = nom_valide(d.get("nom")), adresse_mail(d.get("email")), nouveau_mdp(d)
    confirmer = mail_pret() and email != inv["email"]
    deja = par_mail(email) is not None
    if deja and not confirmer:
        raise Erreur("Cette adresse a déjà un compte. Connecte-toi pour accepter l'invitation.")
    if confirmer:
        limiter_mail(req, email)
    x = {"nom": nom, "email": email, "mdp": hacher(mdp)}
    if not confirmer:
        return inscrire(req, x, h)
    if deja:
        message = ("Tu as déjà un compte Revanche", "Quelqu'un a essayé de créer un compte avec cette adresse, qui en a déjà un.\n\n"
                   "Si c'était toi, connecte-toi, puis rouvre l'invitation.", "Ouvrir Revanche", etat["mail"]["adresse"] + "/")
    else:
        secret, t = secrets.token_urlsafe(24), time.time()
        with verrou:
            attente = [(k, i) for k, i in etat["inscriptions"].items() if i["fin"] > t and i["x"]["email"] != email][-49:]
            etat["inscriptions"] = {**dict(attente), empreinte(secret): {"x": x, "lien": h, "fin": t + JOUR}}
            prevenir()
        message = ("Confirme ton adresse e-mail", "Bienvenue sur Revanche ! Confirme ton adresse pour activer ton compte.\n\nCe lien est valable 24 heures. "
                   "Si tu n'as rien demandé, ignore cet e-mail.", "Confirmer mon adresse", f"{etat['mail']['adresse']}/#v={secret}")
    if not poster(email, *message):
        raise Erreur("L'e-mail n'a pas pu partir vers cette adresse. Vérifie-la, ou préviens la personne qui t'invite.", 502)
    return {"confirmer": email}


def inscrire(req, x, h):
    with verrou:
        inv = etat["liens"].get(h)
        if not inv:
            raise Erreur("Cette invitation a déjà servi. Demande un nouveau lien.", 410)
        if par_mail(x["email"]) is not None:
            raise Erreur("Ce compte est déjà activé. Connecte-toi.", 410)
        c = creer(x)
        del etat["liens"][h]
        etat["inscriptions"] = {k: i for k, i in etat["inscriptions"].items() if i["x"]["email"] != x["email"]}
        lier(c, inv["de"])
    return ouvrir(req, c)


def confirmer(req):
    essayer(req)
    i = etat["inscriptions"].get(jeton_recu(req.data))
    if not i or i["fin"] < time.time():
        raise Erreur("Ce lien a expiré ou a déjà servi. Connecte-toi, ou rouvre l'invitation.", 410)
    return inscrire(req, i["x"], i["lien"])


def accepter_lien(req):
    """Une invitation ouverte avec un compte déjà existant."""
    with verrou:
        h, inv = lien_recu(req)
        if inv["de"] == req.j:
            raise Erreur("C'est ta propre invitation. Envoie-la à quelqu'un d'autre.")
        del etat["liens"][h]
        lier(req.j, inv["de"])
    return vue(req.j)


def repondre_demande(req):
    with verrou:
        d = {"de": req.data.get("ami"), "a": req.j}
        if d not in etat["demandes"]:
            raise Erreur("Cette demande n'est plus d'actualité.", 409)
        etat["demandes"].remove(d)
        if req.data.get("oui") is True:
            lier(req.j, d["de"])
        prevenir(req.j)
    return vue(req.j)


def retirer_ami(req):
    """Les parties et les scores sont gardés, et reviennent si on redevient amis."""
    with verrou:
        p, _ = entre(req)
        p["ami"], p["defi"] = False, None
        prevenir(p["a"], p["b"])
    return vue(req.j)


def oubli(req):
    email = adresse_mail(req.data.get("email"))
    if not mail_pret():
        raise Erreur("L'envoi d'e-mails n'est pas encore réglé. Utilise le code affiché par Umbrel.", 503)
    limiter_mail(req, email)
    j, t = par_mail(email), time.time()
    if j is not None:
        secret = secrets.token_urlsafe(24)
        with verrou:
            etat["oublis"] = {**{h: o for h, o in etat["oublis"].items() if o["j"] != j and o["fin"] > t}, empreinte(secret): {"j": j, "fin": t + 3600}}
            prevenir()
        # En arrière-plan : la réponse ne révèle pas si l'adresse est connue.
        threading.Thread(target=poster, daemon=True, args=(
            email, "Choisis un nouveau mot de passe", "Tu as demandé à changer ton mot de passe Revanche.\n\nCe lien est valable une heure. Si tu n'as rien demandé, "
            "ignore cet e-mail : ton mot de passe reste le même.", "Choisir un mot de passe", f"{etat['mail']['adresse']}/#m={secret}")).start()
    return {}


def choisir_mdp(req):
    """Depuis le lien reçu par e-mail."""
    essayer(req)
    h, cle = hacher(nouveau_mdp(req.data)), jeton_recu(req.data)
    with verrou:
        o = etat["oublis"].get(cle)
        if not o or o["fin"] < time.time():
            raise Erreur("Ce lien a expiré ou a déjà servi. Demande-en un nouveau.", 410)
        changer_mdp(o["j"], h)
    return ouvrir(req, o["j"], seule=True)


def nouveau_mot(req):
    """Depuis les réglages : les autres téléphones de ce compte sont déconnectés."""
    mdp = nouveau_mdp(req.data)
    essais_compte.compter(("mdp", req.j))
    if not verifier(mdp_recu(req.data, "ancien"), qui(req.j)["mdp"]):
        raise Erreur("Ton mot de passe actuel est incorrect.", 403)
    h = hacher(mdp)
    with verrou:
        changer_mdp(req.j, h)
    return ouvrir(req, req.j, seule=True)


def gerant(req):
    if not qui(req.j)["gere"]:
        raise Erreur("Seule la personne qui a installé l'appli peut régler ça.", 403)


def regler_mail(req):
    gerant(req)
    d, m = req.data, dict(etat["mail"])
    for cle in ("adresse", "smtp_hote", "smtp_compte", "smtp_de", "smtp_mdp"):
        v = d.get(cle, "")
        if not isinstance(v, str) or len(v) > 600:
            raise Erreur("Données illisibles.")
        if v.strip() or cle != "smtp_mdp":  # jamais renvoyé ; vide = inchangé
            m[cle] = v.strip()
    m["adresse"] = m["adresse"].rstrip("/")
    if not re.fullmatch(r"https?://[\w.-]+(:\d+)?", m["adresse"], re.A):
        raise Erreur("L'adresse de l'appli doit ressembler à https://revanche.exemple.com.")
    if not re.fullmatch(r"[\w.-]+", m["smtp_hote"], re.A):
        raise Erreur("Le serveur SMTP doit ressembler à smtp.exemple.com.")
    m["smtp_de"] = adresse_mail(m["smtp_de"])
    try:
        m["smtp_port"] = int(d.get("smtp_port") or 587)
    except (TypeError, ValueError):
        m["smtp_port"] = 0
    if not 0 < m["smtp_port"] < 65536:
        raise Erreur("Le port n'est pas valable.")
    with verrou:
        etat["mail"] = m
        prevenir(*map(int, etat["comptes"]))
    ecrire()
    return vue(req.j)


def tester_mail(req):
    gerant(req)
    email = qui(req.j)["email"]
    if not mail_pret() or not email:
        raise Erreur("Enregistre d'abord ces informations.")
    limiter_mail(req, email)
    if not poster(email, "L'envoi d'e-mails fonctionne", "Tout est bon : les invitations et les mots de passe oubliés peuvent partir par e-mail."):
        raise Erreur("Refusé : " + etat["envois"][-1]["erreur"], 502)
    return {"a": email}


def renommer(req):
    with verrou:
        qui(req.j)["nom"] = nom_valide(req.data.get("nom"))
        prevenir(req.j, *(autre_de(p, req.j) for p in paires(req.j)))
    return vue(req.j)


def deconnexion(req):
    with verrou:
        etat["sessions"].pop(req.session, None)
        prevenir(req.j)
    req.cookie("", 0)
    return etat_public(type("", (), {"j": None}))


def ici(req):
    with verrou:
        ici_de(req.j)["cache"] = req.data.get("cache") is True
    return {}


ROUTES = {("GET", "/api/etat"): (etat_public, False),
          **{("POST", "/api/" + n): (f, False) for n, f in {"installer": installer, "connexion": connexion, "rejoindre": rejoindre, "confirmer": confirmer, "oubli": oubli, "choisir-mdp": choisir_mdp}.items()},
          **{("POST", "/api/" + n): (f, True) for n, f in {
              "completer": completer, "inviter": inviter, "accepter": accepter_lien, "demande": repondre_demande, "retirer": retirer_ami, "renommer": renommer, "mdp": nouveau_mot, "mail": regler_mail, "test-mail": tester_mail, "deconnexion": deconnexion, "ici": ici,
              "defier": defier, "defi": repondre_defi, "coup": coup, "revanche": revanche, "annuler": annuler, "dire": dire, "cle": cle_notif, "abonner": abonner, "notif": lire_notif}.items()}}


_compresses = {}


def compresse(f, corps):
    """Les fichiers de l'appli ne changent pas tant qu'elle tourne : on les compresse une seule fois."""
    cle = (f, hash(corps))
    if cle not in _compresses:
        _compresses[cle] = gzip.compress(corps, 6)
    return _compresses[cle]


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
                     "Content-Security-Policy": "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; base-uri 'none'; "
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
            ici_de(self.j)["vu"] = time.time()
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
            ici_de(j)["flux"] += 1
            ici_de(j)["cache"] = False
        try:
            self.send_response(200)
            for k, x in {"Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no", "Connection": "close"}.items():
                self.send_header(k, x)
            self.end_headers()
            while True:
                with nouveau:
                    change = nouveau.wait_for(lambda: direct["pour"].get(j, v_depart) != v, 5)
                    if self.session not in etat["sessions"]:
                        return
                    corps = vue(j) if change else {"ping": 1}
                    v = direct["pour"].get(j, v_depart)
                self.wfile.write(f"data: {json.dumps(corps, ensure_ascii=False)}\n\n".encode())
        finally:
            with verrou:
                i = ici_de(j)
                i["flux"] -= 1
                if not i["flux"]:
                    i["ferme"] = time.time()

    def fichier(self):
        f = (STATIC / (self.chemin.lstrip("/") or "index.html")).resolve() if "\0" not in self.chemin else STATIC
        if not f.is_relative_to(STATIC) or not f.is_file() or f.suffix not in TYPES:
            return self.repondre(404, b"Introuvable", "text/plain; charset=utf-8")
        corps, cache = f.read_bytes(), "no-cache"
        if f.name in ("index.html", "sw.js"):
            corps, cache = corps.replace(b"__V__", VERSION.encode()), "no-store"
        if f.parent.name in FIXES:
            cache = "public, max-age=31536000, immutable"
        if f.suffix in (".js", ".css", ".html", ".svg") and "gzip" in self.headers.get("Accept-Encoding", ""):
            corps = compresse(f, corps)
            self.entetes.update({"Content-Encoding": "gzip", "Vary": "Accept-Encoding"})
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
