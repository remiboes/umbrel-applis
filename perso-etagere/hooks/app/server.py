"""Étagère : films et livres, seul ou à plusieurs. Serveur Python sans dépendance."""
import hashlib, hmac, json, os, re, sqlite3, sys, threading, time
from contextlib import closing
from datetime import date
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import courriel, pousser, sauvegarde, sources
from base import (DATA, Erreur, Limite, base, empreinte, hacher, jeton, preparer, reglage, regler, simple, verifier)

STATIC = Path(__file__).resolve().parent / "static"
PORT = int(os.environ.get("PORT", "8080"))
CODE = os.environ.get("APP_PASSWORD", "")
COOKIE, SESSION, JOUR = "etagere", 180 * 86400, 86400
COULEURS = ("#c93a12", "#2743c9", "#0f6e56", "#8a2a6b", "#8a5a00", "#3d4250")
STATUTS = ("envie", "encours", "fini")
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
         ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".wasm": "application/wasm",
         ".webmanifest": "application/manifest+json", ".json": "application/json", ".apk": "application/vnd.android.package-archive"}

# Cloudflare fait garder les .css et .js plusieurs heures : leur adresse change donc avec leur contenu.
VERSION = hashlib.sha256(b"".join(f.read_bytes() for f in sorted(STATIC.glob("*.*")))).hexdigest()[:12]

CODE_VERSION = hashlib.sha256(VERSION.encode() + b"".join(f.read_bytes() for f in sorted(Path(__file__).resolve().parent.glob("*.py")))).hexdigest()[:12]

essais_ip, essais_compte = Limite(30, 900), Limite(8, 900)
mails_adresse, mails_ip, mails_total = Limite(3, 3600), Limite(10, 3600), Limite(90, JOUR)  # sous la limite des offres gratuites
essais_code, recherches = Limite(10, 900), Limite(400, 60)
PAUSE_PUSH = int(os.environ.get("PAUSE_PUSH", "600"))
ROUTES = []


def route(methode, chemin, acces="compte"):
    def ajouter(f):
        ROUTES.append((methode, re.compile(chemin, re.A), acces, f))
        return f
    return ajouter


# --- Lecture des données reçues -------------------------------------------
def texte(d, cle, maximum, requis=None, lignes=False):
    v = d.get(cle)
    v = "" if v is None else v
    if not isinstance(v, str):
        raise Erreur("Données illisibles.")
    v = v.strip() if lignes else " ".join(v.split())
    if requis and not v:
        raise Erreur(requis)
    if len(v) > maximum:
        raise Erreur(f"Ce texte est trop long ({maximum} caractères maximum).")
    return v


def entier(d, cle, mini, maxi, defaut=None):
    v = d.get(cle)
    if v is None or v == "":
        return defaut
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not mini <= v <= maxi or v != int(v):
        raise Erreur("Un nombre n'est pas valable.")
    return int(v)


def adresse_mail(d):
    v = texte(d, "email", 254, "Indique ton adresse e-mail.").lower()
    if not re.fullmatch(r"[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+", v, re.A):
        raise Erreur("Cette adresse e-mail n'est pas valable.")
    return v


def nouveau_mdp(d, cle="mdp"):
    v = d.get(cle)
    if not isinstance(v, str) or len(v) < 8:
        raise Erreur("Choisis un mot de passe d'au moins 8 caractères.")
    if len(v) > 200:
        raise Erreur("Ce mot de passe est trop long.")
    return v


def mdp_recu(d, cle="mdp"):
    v = d.get(cle)
    return v[:200] if isinstance(v, str) else ""


def jour(d):
    v = d.get("jour")
    try:
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", v or "", re.A):
            raise ValueError
        date.fromisoformat(v)
    except (ValueError, TypeError):
        raise Erreur("La date n'est pas valable.") from None
    return v


def jeton_recu(d, cle="jeton"):
    v = d.get(cle)
    return empreinte(v) if isinstance(v, str) and 20 < len(v) < 100 else ""


# --- Comptes --------------------------------------------------------------
def profil(con, c):
    r = {"id": c["id"], "nom": c["nom"], "email": c["email"], "admin": bool(c["admin"])}
    if c["admin"]:
        r["reglages"] = {"tmdb": bool(reglage(con, "tmdb")), "google": bool(reglage(con, "google")), "mail": courriel.pret(con),
                         "inscriptions": reglage(con, "inscriptions", "1") == "1", "adresse": reglage(con, "adresse"),
                         **{k: reglage(con, k) for k in courriel.CLES if k != "smtp_mdp"}}
    return r


def ouvrir_session(req, con, compte):
    con.execute("DELETE FROM sessions WHERE expire<?", (time.time(),))
    secret, h = jeton()
    con.execute("INSERT INTO sessions VALUES(?,?,?)", (h, compte, time.time() + SESSION))
    req.cookie(secret, SESSION)
    return profil(con, con.execute("SELECT * FROM comptes WHERE id=?", (compte,)).fetchone())


@route("GET", "/api/moi", "public")
def moi(req, con):
    if req.compte:
        return profil(con, req.compte)
    vide = not con.execute("SELECT 1 FROM comptes LIMIT 1").fetchone()
    return {"id": None, "installer": vide, "inscriptions": courriel.pret(con) and reglage(con, "inscriptions", "1") == "1",
            "mail": courriel.pret(con)}


@route("POST", "/api/installer", "public")
def installer(req, con):
    essais_code.compter(req.ip)
    con.execute("BEGIN IMMEDIATE")
    if con.execute("SELECT 1 FROM comptes LIMIT 1").fetchone():
        raise Erreur("L'appli est déjà installée.", 403)
    if len(CODE) < 16 or not hmac.compare_digest(mdp_recu(req.data, "code").strip().encode(), CODE.encode()):
        raise Erreur("Le code d'installation est incorrect.", 403)
    nom, email, mdp = texte(req.data, "nom", 40, "Indique ton prénom."), adresse_mail(req.data), nouveau_mdp(req.data)
    c = con.execute("INSERT INTO comptes(email,nom,mdp,admin,cree_le) VALUES(?,?,?,1,?)", (email, nom, hacher(mdp), time.time())).lastrowid
    return ouvrir_session(req, con, c)


@route("POST", "/api/connexion", "public")
def connexion(req, con):
    email = adresse_mail(req.data)
    essais_ip.compter(req.ip)
    essais_compte.compter((email, req.ip))
    c = con.execute("SELECT * FROM comptes WHERE email=?", (email,)).fetchone()
    if not verifier(mdp_recu(req.data), c["mdp"] if c else ""):
        raise Erreur("E-mail ou mot de passe incorrect.", 401)
    essais_compte.oublier((email, req.ip))
    return ouvrir_session(req, con, c["id"])


@route("POST", "/api/deconnexion", "public")
def deconnexion(req, con):
    con.execute("DELETE FROM sessions WHERE hash=?", (req.session,))
    req.cookie("", 0)
    return {}


def limiter_mail(req, email):
    mails_ip.compter(req.ip)
    mails_adresse.compter(email)
    mails_total.compter("")


@route("POST", "/api/inscription", "public")
def inscription(req, con):
    nom, email, mdp = texte(req.data, "nom", 40, "Indique ton prénom."), adresse_mail(req.data), nouveau_mdp(req.data)
    if not courriel.pret(con) or reglage(con, "inscriptions", "1") != "1":
        raise Erreur("Les inscriptions sont fermées pour le moment.", 403)
    limiter_mail(req, email)
    t, h = time.time(), hacher(mdp)
    con.execute("DELETE FROM inscriptions WHERE expire<?", (t,))
    racine = reglage(con, "adresse")
    if con.execute("SELECT 1 FROM comptes WHERE email=?", (email,)).fetchone():
        message = ("Tu as déjà un compte Étagère",
                                   "Quelqu'un a essayé de créer un compte avec cette adresse, qui en a déjà un.\n\nSi c'était toi, connecte-toi. "
                                   "Tu peux aussi choisir un nouveau mot de passe depuis l'écran de connexion.", "Ouvrir Étagère", racine + "/")
    else:
        secret, e = jeton()
        con.execute("INSERT INTO inscriptions VALUES(?,?,?,?,?,?)", (e, email, nom, h, jeton_recu(req.data, "invitation"), t + JOUR))
        message = ("Confirme ton adresse e-mail",
                                   "Bienvenue sur Étagère ! Confirme ton adresse pour activer ton compte.\n\nCe lien est valable 24 heures. "
                                   "Si tu n'as rien demandé, ignore cet e-mail.", "Confirmer mon adresse", f"{racine}/#/verifier/{secret}")
    # Un e-mail part dans les deux cas : dire qu'il a échoué ne révèle pas si l'adresse est connue.
    conf = courriel.configuration(con)
    con.commit()
    if not courriel.envoyer_et_noter(conf, email, *message):
        raise Erreur("L'e-mail n'a pas pu partir vers cette adresse. Vérifie-la, ou préviens la personne qui gère l'appli.", 502)
    return {}


@route("POST", "/api/verifier", "public")
def verifier_mail(req, con):
    essais_ip.compter(req.ip)
    i = con.execute("SELECT * FROM inscriptions WHERE hash=? AND expire>?", (jeton_recu(req.data), time.time())).fetchone()
    if not i:
        raise Erreur("Ce lien a expiré ou a déjà servi. Connecte-toi, ou recommence l'inscription.", 410)
    con.execute("DELETE FROM inscriptions WHERE email=?", (i["email"],))
    if con.execute("SELECT 1 FROM comptes WHERE email=?", (i["email"],)).fetchone():
        raise Erreur("Ce compte est déjà activé. Connecte-toi.", 410)
    c = con.execute("INSERT INTO comptes(email,nom,mdp,cree_le) VALUES(?,?,?,?)", (i["email"], i["nom"], i["mdp"], time.time())).lastrowid
    suite = entrer(con, i["invitation"], c)
    return {**ouvrir_session(req, con, c), "suite": suite}


@route("POST", "/api/oubli", "public")
def oubli(req, con):
    email = adresse_mail(req.data)
    if not courriel.pret(con):
        raise Erreur("L'envoi d'e-mails n'est pas encore configuré.", 503)
    limiter_mail(req, email)
    c = con.execute("SELECT id FROM comptes WHERE email=?", (email,)).fetchone()
    if c:
        secret, e = jeton()
        con.execute("DELETE FROM oublis WHERE compte=? OR expire<?", (c["id"], time.time()))
        con.execute("INSERT INTO oublis VALUES(?,?,?)", (e, c["id"], time.time() + 3600))
        courriel.envoyer_plus_tard(con, email, "Choisis un nouveau mot de passe",
                                   "Tu as demandé à changer ton mot de passe Étagère.\n\nCe lien est valable une heure. Si tu n'as rien demandé, "
                                   "ignore cet e-mail : ton mot de passe reste le même.", "Choisir un mot de passe",
                                   f"{reglage(con, 'adresse')}/#/nouveau-mdp/{secret}")
    return {}


def changer_mdp(con, compte, mdp):
    con.execute("UPDATE comptes SET mdp=? WHERE id=?", (hacher(mdp), compte))
    con.execute("DELETE FROM sessions WHERE compte=?", (compte,))
    con.execute("DELETE FROM oublis WHERE compte=?", (compte,))


@route("POST", "/api/nouveau-mdp", "public")
def nouveau(req, con):
    essais_ip.compter(req.ip)
    mdp = nouveau_mdp(req.data)
    o = con.execute("SELECT compte FROM oublis WHERE hash=? AND expire>?", (jeton_recu(req.data), time.time())).fetchone()
    if not o:
        raise Erreur("Ce lien a expiré ou a déjà servi. Demande-en un nouveau.", 410)
    changer_mdp(con, o["compte"], mdp)
    return ouvrir_session(req, con, o["compte"])


@route("PUT", "/api/moi")
def modifier_moi(req, con):
    con.execute("UPDATE comptes SET nom=? WHERE id=?", (texte(req.data, "nom", 40, "Indique ton prénom."), req.moi))
    if req.data.get("mdp"):
        mdp = nouveau_mdp(req.data)
        essais_compte.compter(("mdp", req.moi))
        if not verifier(mdp_recu(req.data, "ancien"), req.compte["mdp"]):
            raise Erreur("Ton mot de passe actuel est incorrect.", 403)
        changer_mdp(con, req.moi, mdp)
        return ouvrir_session(req, con, req.moi)
    return profil(con, con.execute("SELECT * FROM comptes WHERE id=?", (req.moi,)).fetchone())


@route("POST", "/api/moi/supprimer")
def supprimer_moi(req, con):
    essais_compte.compter(("mdp", req.moi))
    if not verifier(mdp_recu(req.data), req.compte["mdp"]):
        raise Erreur("Ton mot de passe est incorrect.", 403)
    if req.compte["admin"]:
        raise Erreur("Le compte qui gère l'appli ne peut pas être supprimé.", 403)
    con.execute("DELETE FROM comptes WHERE id=?", (req.moi,))
    req.cookie("", 0)
    return {}


# --- Réglages -------------------------------------------------------------
@route("PUT", "/api/reglages", "admin")
def reglages(req, con):
    d = req.data
    for cle in ("tmdb", "google", "smtp_mdp"):  # jamais renvoyés ; vide = inchangé
        if v := texte(d, cle, 600):
            regler(con, cle, "".join(v.split()) if cle != "smtp_mdp" else v)
    for cle in ("smtp_hote", "smtp_compte", "smtp_de"):
        if cle in d:
            regler(con, cle, texte(d, cle, 254))
    if "smtp_port" in d:
        regler(con, "smtp_port", str(entier(d, "smtp_port", 1, 65535, 587)))
    if "adresse" in d:
        a = texte(d, "adresse", 200).rstrip("/")
        if a and not re.fullmatch(r"https?://[\w.-]+(:\d+)?", a, re.A):
            raise Erreur("L'adresse publique doit ressembler à https://etagere.exemple.com.")
        regler(con, "adresse", a)
    if "inscriptions" in d:
        regler(con, "inscriptions", "1" if d["inscriptions"] is True else "0")
    if d.get("tmdb"):
        try:
            sources.tendances(reglage(con, "tmdb"))
        except sources.Indisponible as err:
            raise Erreur("TMDB refuse cette clé." if err.args[0] in (401, 403) else "TMDB ne répond pas, réessaie.") from None
        threading.Timer(1, completer).start()
    return profil(con, req.compte)


@route("POST", "/api/reglages/test-mail", "admin")
def test_mail(req, con):
    if not courriel.pret(con):
        raise Erreur("Remplis d'abord le serveur, l'adresse d'expédition et l'adresse publique.")
    a = req.compte["email"]
    con.commit()
    courriel.tester(a)
    return {"a": a}


@route("GET", "/api/envois", "admin")
def envois(req, con):
    return [dict(e) for e in con.execute("SELECT quand,a,sujet,erreur FROM envois ORDER BY id DESC LIMIT 10")]


@route("GET", "/api/comptes", "admin")
def comptes(req, con):
    return [dict(c) for c in con.execute("SELECT id,nom,email,admin FROM comptes ORDER BY id")]


@route("DELETE", r"/api/comptes/(\d{1,15})", "admin")
def supprimer_compte(req, con, ident):
    if int(ident) == req.moi:
        raise Erreur("Tu ne peux pas supprimer ton propre compte.", 403)
    con.execute("DELETE FROM comptes WHERE id=?", (int(ident),))
    return {}


# --- Recherche et œuvres --------------------------------------------------
def cles(con):
    return {"tmdb": reglage(con, "tmdb"), "google": reglage(con, "google")}


def marquer(con, compte, resultats):
    """Ajoute l'identifiant et le statut des œuvres déjà connues."""
    for r in resultats:
        o = con.execute("""SELECT o.id, s.statut FROM oeuvres o LEFT JOIN suivis s ON s.oeuvre=o.id AND s.compte=?
                           WHERE o.type=? AND o.source=? AND o.source_id=?""", (compte, r["type"], r["source"], r["source_id"])).fetchone()
        r["id"], r["statut"] = (o["id"], o["statut"]) if o else (None, None)
    return resultats


def panne(err):
    return Erreur("La clé du service de recherche est refusée." if err.args[0] in (401, 403)
                  else "Le service de recherche ne répond pas. Réessaie dans un instant.", 502)


@route("GET", "/api/recherche")
def recherche(req, con):
    recherches.compter(req.moi)
    q, type_, c = texte(req.query, "q", 200), req.query.get("type", "tout"), cles(con)
    con.commit()
    if not q:
        try:
            if type_ == "livre" or not c["tmdb"]:
                return []
            if type_ == "anime":
                return marquer(con, req.moi, [dict(x) for x in sources.tendances_animes(c["tmdb"])])
            groupes = [f(c["tmdb"]) for t, f in (("film", sources.tendances), ("serie", sources.tendances_series)) if type_ in (t, "video", "tout")]
            return marquer(con, req.moi, [dict(x) for i in range(12) for g in groupes for x in g[i:i + 1]])
        except sources.Indisponible:
            return []
    code = re.sub(r"[\s-]", "", q)
    if re.fullmatch(r"97[89]\d{10}|\d{9}[\dXx]", code, re.A) and type_ in ("livre", "tout"):
        r = sources.isbn(c["google"], code)
        return marquer(con, req.moi, [dict(r)] if r else [])
    groupes, erreurs = [], []
    futurs = [sources.pool.submit(f, c["tmdb"], q) for t, f in (("film", sources.films), ("serie", sources.series)) if type_ in (t, "video", "anime", "tout")]
    for obtenir in [f.result for f in futurs] + ([lambda: sources.livres(c["google"], q)] if type_ in ("livre", "tout") else []):
        try:
            groupes.append([r for r in obtenir() if type_ != "anime" or r.get("anime")])
        except (Erreur, sources.Indisponible) as err:
            erreurs.append(err)
    if erreurs and not any(groupes):
        err = erreurs[0]
        raise err if isinstance(err, Erreur) else panne(err)
    return marquer(con, req.moi, sources.classer(groupes, q))


@route("GET", "/api/personnes")
def personnes(req, con):
    recherches.compter(req.moi)
    q, cle = texte(req.query, "q", 200), cles(con)["tmdb"]
    con.commit()
    try:
        return sources.personnes(cle, q) if q and cle else []
    except sources.Indisponible as err:
        raise panne(err)


@route("GET", r"/api/personnes/(\d{1,10})")
def filmographie(req, con, ident):
    recherches.compter(req.moi)
    cle = cles(con)["tmdb"]
    con.commit()
    try:
        return marquer(con, req.moi, sources.filmographie(cle, int(ident)))
    except sources.Indisponible as err:
        raise panne(err)


def brut(o):
    return {**{k: o[k] for k in ("id", "type", "titre", "annee", "createur", "image", "source")}, "anime": '"anime": true' in o["infos"].partition('"proches"')[0]}


def enregistrer(con, o, compte=None):
    avant = con.execute("SELECT id,infos FROM oeuvres WHERE type='serie' AND source=? AND source_id=?", (o["source"], o["source_id"])).fetchone() if o["type"] == "serie" else None
    con.execute("""INSERT INTO oeuvres(type,source,source_id,titre,annee,createur,resume,image,infos,cree_par,maj) VALUES(?,?,?,?,?,?,?,?,?,?,?)
                   ON CONFLICT(type,source,source_id) DO UPDATE SET titre=excluded.titre, annee=excluded.annee, createur=excluded.createur,
                   resume=excluded.resume, image=excluded.image, infos=excluded.infos, maj=excluded.maj""",
                (o["type"], o["source"], o["source_id"], o["titre"][:300], o["annee"], o["createur"], o.get("resume", ""), o["image"],
                 json.dumps(o.get("infos", {}), ensure_ascii=False), compte, time.time()))
    if avant:
        annoncer(con, avant["id"], json.loads(avant["infos"]), o.get("infos", {}))
    return con.execute("SELECT id FROM oeuvres WHERE type=? AND source=? AND source_id=?", (o["type"], o["source"], o["source_id"])).fetchone()[0]


def annoncer(con, oeuvre_id, avant, infos):
    """De nouveaux épisodes sont sortis : on prévient ceux qui suivent la série, et elle repasse en cours."""
    if not avant.get("dernier") or not infos.get("dernier"):
        return
    neufs, t = [x for x in diffuses(infos) if x > tuple(avant["dernier"])], time.time()
    for s in con.execute("SELECT compte FROM suivis WHERE oeuvre=? AND statut IN('encours','fini')", (oeuvre_id,)).fetchall() if neufs else []:
        vus = {tuple(e) for e in con.execute("SELECT saison,episode FROM episodes WHERE compte=? AND oeuvre=?", (s["compte"], oeuvre_id))}
        restants = [x for x in neufs if x not in vus]
        if restants and not con.execute("SELECT 1 FROM nouveautes WHERE compte=? AND oeuvre=? AND saison=? AND episode=? AND nombre>=?",
                                        (s["compte"], oeuvre_id, *restants[0], len(restants))).fetchone():  # TMDB se corrige parfois : pas deux annonces
            con.execute("DELETE FROM nouveautes WHERE compte=? AND oeuvre=?", (s["compte"], oeuvre_id))
            con.execute("INSERT INTO nouveautes(compte,oeuvre,saison,episode,nombre,quand) VALUES(?,?,?,?,?,?)", (s["compte"], oeuvre_id, *restants[0], len(restants), t))
            con.execute("UPDATE suivis SET statut='encours', maj=? WHERE compte=? AND oeuvre=?", (t, s["compte"], oeuvre_id))


# Saison 0 : la sortie d'un film à voir, « épisode » 1 au cinéma et 2 en VOD.
NEUVES = """FROM nouveautes n WHERE n.compte=? AND n.quand>? AND EXISTS(SELECT 1 FROM suivis s WHERE s.compte=n.compte AND s.oeuvre=n.oeuvre AND s.statut=CASE n.saison WHEN 0 THEN 'envie' ELSE 'encours' END)
            AND NOT EXISTS(SELECT 1 FROM episodes e WHERE e.compte=n.compte AND e.oeuvre=n.oeuvre AND e.saison=n.saison AND e.episode=n.episode)"""


@route("GET", "/api/nouveautes")
def nouveautes(req, con):
    """Lu régulièrement par l'appli Android, qui en fait des notifications."""
    return [dict(n) for n in con.execute("SELECT n.id,n.oeuvre,n.saison,n.episode,n.nombre,(SELECT titre FROM oeuvres WHERE id=n.oeuvre) titre " + NEUVES + " AND n.saison>0 ORDER BY n.id",
                                         (req.moi, time.time() - 7 * JOUR))]


# --- Notifications --------------------------------------------------------
@route("GET", "/api/abonnement")
def abonnement(req, con):
    return {"cle": pousser.cle_publique(pousser.cle_privee(con)),
            "actif": bool(con.execute("SELECT 1 FROM abonnements WHERE session=?", (req.session,)).fetchone())}


@route("PUT", "/api/abonnement")
def abonner(req, con):
    """Premier abonnement : une notification d'essai part tout de suite. Ensuite, l'appli le renouvelle à chaque ouverture."""
    url, decalage = pousser.verifier_adresse(req.data.get("adresse")), entier(req.data, "decalage", -14 * 60, 14 * 60, 0)
    if req.data.get("essai") is True:
        essais_compte.compter(("push", req.moi))
    if con.execute("UPDATE abonnements SET decalage=? WHERE session=? AND adresse=?", (decalage, req.session, url)).rowcount:
        return {}
    dernier = con.execute("SELECT coalesce(max(id),0) FROM nouveautes").fetchone()[0]
    con.execute("DELETE FROM abonnements WHERE session=? OR adresse=?", (req.session, url))
    con.execute("INSERT INTO abonnements VALUES(?,?,?,?,?,?)", (req.session, req.moi, url, decalage, dernier, dernier))
    if req.data.get("essai") is not True:
        return {}
    cle, contact = pousser.cle_privee(con), contact_push(con)
    con.commit()
    code = pousser.envoyer(cle, url, contact)
    if not 200 <= code < 300:
        con.execute("DELETE FROM abonnements WHERE adresse=?", (url,))
        con.commit()
        raise Erreur(f"Le service de notifications a refusé l'essai (code {code}). Réessaie plus tard." if code else "Ton serveur n'arrive pas à joindre le service de notifications.", 502)
    return {}


@route("DELETE", "/api/abonnement")
def desabonner(req, con):
    con.execute("DELETE FROM abonnements WHERE session=?", (req.session,))
    return {}


@route("POST", "/api/abonnement/lire")
def lire_notifications(req, con):
    """Appelé par le téléphone réveillé : ce qu'il doit afficher."""
    a = con.execute("SELECT lu FROM abonnements WHERE session=?", (req.session,)).fetchone()
    neuves = con.execute("SELECT n.*,(SELECT titre FROM oeuvres WHERE id=n.oeuvre) titre " + NEUVES + " AND n.id>? ORDER BY n.id",
                         (req.moi, time.time() - 7 * JOUR, a["lu"])).fetchall() if a else []
    if not neuves:
        return [{"titre": "Étagère", "texte": "Tu seras prévenu ici quand un épisode ou un film que tu attends sort.", "lien": "/", "sujet": "essai"}] if a else []
    con.execute("UPDATE abonnements SET lu=? WHERE session=?", (neuves[-1]["id"], req.session))
    if len(neuves) > 3:
        return [{"titre": f"{len(neuves)} nouveautés pour toi" if any(not n["saison"] for n in neuves) else f"Nouveaux épisodes pour {len(neuves)} séries", "texte": ", ".join(n["titre"] for n in neuves)[:300], "lien": "/", "sujet": "groupe"}]
    return [{"titre": n["titre"], "lien": f"/#/fiche/{n['oeuvre']}", "sujet": f"serie-{n['oeuvre']}", "texte":
             ("Ton film à voir est sorti au cinéma" if n["episode"] == 1 else "Ton film à voir est disponible en VOD") if not n["saison"] else f"{n['nombre']} nouveaux épisodes, à partir de la saison {n['saison']}, épisode {n['episode']}" if n["nombre"] > 1
             else f"Saison {n['saison']}, épisode {n['episode']} est sorti"} for n in neuves]


def contact_push(con):
    a = reglage(con, "adresse")  # demandé par les services, qui refusent une adresse vide
    return a if a.startswith("https://") else "https://github.com/remiboes/umbrel-applis"


def prevenir():
    """Réveille les téléphones qui ont du nouveau, entre 9 h et 22 h chez eux."""
    with base() as con:
        cle, contact = pousser.cle_privee(con), contact_push(con)
        cibles = []
        for a in con.execute("SELECT * FROM abonnements").fetchall():
            n = con.execute("SELECT max(n.id) " + NEUVES + " AND n.id>?", (a["compte"], time.time() - 7 * JOUR, a["envoye"])).fetchone()[0]
            if n and 9 <= time.gmtime(time.time() + a["decalage"] * 60).tm_hour < 22:
                cibles.append((a["adresse"], n))
    for url, n in cibles:
        code = pousser.envoyer(cle, url, contact)
        with base() as con:
            if code in (404, 410):
                con.execute("DELETE FROM abonnements WHERE adresse=?", (url,))
            elif 200 <= code < 300:  # sinon, nouvel essai au prochain passage
                con.execute("UPDATE abonnements SET envoye=? WHERE adresse=?", (n, url))
            else:
                print(f"Notification refusée par {urlsplit(url).hostname} : code {code}", file=sys.stderr, flush=True)


def annoncer_films():
    """Un film « à voir » sort aujourd'hui, ou est sorti ces 3 derniers jours : une annonce au cinéma, puis une en VOD."""
    auj, avant = str(date.today()), str(date.fromtimestamp(time.time() - 3 * JOUR))
    with base() as con:
        for f in con.execute("""SELECT s.compte,s.oeuvre,s.ajoute,o.infos,(SELECT episode FROM nouveautes n WHERE n.compte=s.compte AND n.oeuvre=s.oeuvre AND n.saison=0) deja
                                FROM suivis s JOIN oeuvres o ON o.id=s.oeuvre WHERE s.statut='envie' AND o.type='film' AND o.infos LIKE '%"sorties"%'""").fetchall():
            sorties, ajoute = json.loads(f["infos"]).get("sorties", {}), str(date.fromtimestamp(f["ajoute"]))
            for quoi, cle in ((2, "vod"), (1, "cinema")):
                d = sorties.get(cle) or ""
                if avant <= d <= auj and d > ajoute and quoi > (f["deja"] or 0):
                    con.execute("DELETE FROM nouveautes WHERE compte=? AND oeuvre=?", (f["compte"], f["oeuvre"]))
                    con.execute("INSERT INTO nouveautes(compte,oeuvre,saison,episode,nombre,quand) VALUES(?,?,0,?,1,?)", (f["compte"], f["oeuvre"], quoi, time.time()))
                    break


def guetter():
    while True:
        time.sleep(PAUSE_PUSH)
        try:
            annoncer_films()
            prevenir()
        except Exception as err:  # noqa: BLE001 : ce fil ne doit jamais s'arrêter
            print(f"Notifications : {type(err).__name__}", file=sys.stderr, flush=True)


@route("POST", "/api/oeuvres")
def ajouter_oeuvre(req, con):
    d = req.data
    if d.get("source") == "manuel":
        if d.get("type") not in ("film", "serie", "livre"):
            raise Erreur("Choisis film, série ou livre.")
        o = {"type": d["type"], "source": "manuel", "source_id": jeton()[0], "titre": texte(d, "titre", 300, "Il manque le titre."),
             "annee": entier(d, "annee", -3000, 2200), "createur": texte(d, "createur", 200), "image": "",
             "infos": {"anime": True} if d.get("anime") is True and d["type"] != "livre" else {}}
        return {"id": enregistrer(con, o, req.moi)}
    recherches.compter(req.moi)
    connu = con.execute("SELECT id FROM oeuvres WHERE type=? AND source=? AND source_id=?",
                        tuple(str(d.get(k)) for k in ("type", "source", "source_id"))).fetchone()
    if connu:
        return {"id": connu["id"]}
    c = cles(con)
    con.commit()  # ne pas garder la base pendant l'appel réseau
    try:
        o = sources.details(c, d.get("type"), d.get("source"), d.get("source_id"))
    except sources.Indisponible as err:
        raise panne(err) from None
    return {"id": enregistrer(con, o)}


def oeuvre(req, con, ident):
    """L'œuvre, si elle est publique ou visible par ce compte."""
    o = con.execute("""SELECT * FROM oeuvres o WHERE id=? AND (source<>'manuel' OR cree_par=?
        OR EXISTS(SELECT 1 FROM suivis WHERE oeuvre=o.id AND compte=?)
        OR EXISTS(SELECT 1 FROM partages WHERE oeuvre=o.id AND (a=? OR b=?))
        OR EXISTS(SELECT 1 FROM elements e JOIN membres m ON m.liste=e.liste WHERE e.oeuvre=o.id AND m.compte=?))""",
                    (int(ident), req.moi, req.moi, req.moi, req.moi, req.moi)).fetchone()
    if not o:
        raise Erreur("Cette fiche n'existe pas.", 404)
    return o


@route("GET", r"/api/oeuvres/(\d{1,15})")
def fiche(req, con, ident):
    o = oeuvre(req, con, ident)
    if o["source"] != "manuel" and (o["maj"] < time.time() - (1 if o["type"] == "serie" else 14) * JOUR or o["source"] == "tmdb" and '"anime"' not in o["infos"]):
        c = cles(con)
        try:
            frais = sources.details(c, o["type"], o["source"], o["source_id"])
            enregistrer(con, frais)
            o = oeuvre(req, con, ident)
        except (Erreur, sources.Indisponible):
            pass
    s = con.execute("SELECT statut,note,avis,favori,progres FROM suivis WHERE compte=? AND oeuvre=?", (req.moi, o["id"])).fetchone()
    infos = json.loads(o["infos"])
    if o["type"] == "serie":
        infos["suivi"] = avancement(con, req.moi, o, True)
    if infos.get("proches"):
        infos["proches"] = marquer(con, req.moi, infos["proches"])
    return {**brut(o), "resume": o["resume"], "infos": infos, "modifiable": o["source"] == "manuel" and o["cree_par"] == req.moi,
            "suivi": dict(s) if s else None,
            "vues": [dict(v) for v in con.execute("SELECT id,jour,lieu FROM vues WHERE compte=? AND oeuvre=? ORDER BY jour DESC,id DESC", (req.moi, o["id"]))],
            "listes": [dict(l) for l in con.execute("""SELECT l.id,l.nom,l.couleur, EXISTS(SELECT 1 FROM elements e WHERE e.liste=l.id AND e.oeuvre=?) dedans
                FROM listes l JOIN membres m ON m.liste=l.id WHERE m.compte=? ORDER BY l.maj DESC""", (o["id"], req.moi))],
            "amis": [dict(a) for a in con.execute("""SELECT c.id,c.nom,p.vu,p.jour FROM amis x JOIN comptes c ON c.id=x.ami LEFT JOIN partages p
                ON p.oeuvre=? AND p.a=min(x.compte,x.ami) AND p.b=max(x.compte,x.ami) WHERE x.compte=? ORDER BY c.nom""", (o["id"], req.moi))],
            "autres": [dict(a) for a in con.execute("""SELECT DISTINCT c.id,c.nom,s.statut,s.note,s.avis FROM suivis s JOIN comptes c ON c.id=s.compte
                WHERE s.oeuvre=? AND s.compte<>? AND (s.note IS NOT NULL OR s.avis<>'') AND (EXISTS(SELECT 1 FROM partages p WHERE p.oeuvre=s.oeuvre AND p.a=min(s.compte,?) AND p.b=max(s.compte,?)) OR EXISTS(SELECT 1 FROM elements e JOIN membres x ON x.liste=e.liste
                JOIN membres y ON y.liste=e.liste WHERE e.oeuvre=s.oeuvre AND x.compte=s.compte AND y.compte=?))""", (o["id"], req.moi, req.moi, req.moi, req.moi))]}


@route("PUT", r"/api/oeuvres/(\d{1,15})")
def modifier_oeuvre(req, con, ident):
    o = oeuvre(req, con, ident)
    if o["source"] != "manuel" or o["cree_par"] != req.moi:
        raise Erreur("Cette fiche ne peut pas être modifiée.", 403)
    con.execute("UPDATE oeuvres SET titre=?,annee=?,createur=? WHERE id=?",
                (texte(req.data, "titre", 300, "Il manque le titre."), entier(req.data, "annee", -3000, 2200), texte(req.data, "createur", 200), o["id"]))
    return {}


@route("PUT", r"/api/oeuvres/(\d{1,15})/suivi")
def suivre(req, con, ident):
    """Ne change que les champs envoyés."""
    o, d, t = oeuvre(req, con, ident), req.data, time.time()
    avant = con.execute("SELECT * FROM suivis WHERE compte=? AND oeuvre=?", (req.moi, o["id"])).fetchone()
    s = dict(avant) if avant else {"statut": "envie", "note": None, "avis": "", "favori": 0, "progres": 0, "ajoute": t}
    if "note" in d:
        n = d["note"]
        if n is not None and (isinstance(n, bool) or not isinstance(n, (int, float)) or not 0.5 <= n <= 5 or n * 2 != int(n * 2)):
            raise Erreur("La note va de 0,5 à 5.")
        s["note"] = n
    if "avis" in d:
        s["avis"] = texte(d, "avis", 5000, lignes=True)
    if "favori" in d:
        s["favori"] = int(d["favori"] is True)
    if "progres" in d:
        p = d["progres"]
        if isinstance(p, bool) or not isinstance(p, (int, float)) or not 0 <= p <= 100:
            raise Erreur("L'avancement va de 0 à 100.")
        s["progres"] = round(p, 2)  # assez fin pour retrouver la page exacte
    if "statut" in d:
        if d["statut"] not in STATUTS:
            raise Erreur("Ce statut n'existe pas.")
        s["statut"] = d["statut"]
    con.execute("""INSERT INTO suivis VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(compte,oeuvre) DO UPDATE SET statut=excluded.statut, note=excluded.note,
                   avis=excluded.avis, favori=excluded.favori, progres=excluded.progres, maj=excluded.maj""",
                (req.moi, o["id"], s["statut"], s["note"], s["avis"], s["favori"], s["progres"], s["ajoute"], t))
    if o["type"] == "serie" and s["statut"] == "fini" and not (avant and avant["statut"] == "fini"):
        cocher(con, req.moi, o["id"], diffuses(json.loads(o["infos"])))
    if s["statut"] == "fini" and "jour" in d and not (avant and avant["statut"] == "fini"):
        con.execute("INSERT INTO vues(compte,oeuvre,jour,lieu) VALUES(?,?,?,'')", (req.moi, o["id"], jour(d)))
    return {}


@route("DELETE", r"/api/oeuvres/(\d{1,15})/suivi")
def ne_plus_suivre(req, con, ident):
    con.execute("DELETE FROM suivis WHERE compte=? AND oeuvre=?", (req.moi, int(ident)))
    con.execute("DELETE FROM vues WHERE compte=? AND oeuvre=?", (req.moi, int(ident)))
    con.execute("DELETE FROM episodes WHERE compte=? AND oeuvre=?", (req.moi, int(ident)))
    con.execute("DELETE FROM partages WHERE oeuvre=? AND (a=? OR b=?)", (int(ident), req.moi, req.moi))
    return {}


# --- Épisodes -------------------------------------------------------------
def diffuses(infos):
    """Épisodes déjà diffusés, dans l'ordre."""
    fin = infos.get("dernier")
    return [(s, e) for s, n in infos.get("saisons", []) for e in range(1, n + 1) if not fin or [s, e] <= fin]


def avancement(con, compte, o, detail=False):
    """Prochain épisode : celui qui suit le dernier épisode vu, sinon le premier oublié."""
    vus = {(e["saison"], e["episode"]) for e in con.execute("SELECT saison,episode FROM episodes WHERE compte=? AND oeuvre=?", (compte, o["id"]))}
    tous = diffuses(json.loads(o["infos"]))
    restants = [x for x in tous if x not in vus]
    suite = next((x for x in restants if vus and x > max(vus)), restants[0] if restants else None)
    r = {"suite": suite, "vus": len([x for x in tous if x in vus]), "total": len(tous)}
    return {**r, "episodes": sorted(vus)} if detail else r


def cocher(con, compte, oeuvre_id, episodes):
    con.executemany("INSERT OR IGNORE INTO episodes VALUES(?,?,?,?)", [(compte, oeuvre_id, s, e) for s, e in episodes])


@route("PUT", r"/api/oeuvres/(\d{1,15})/episodes")
def noter_episodes(req, con, ident):
    """Coche ou décoche des épisodes, pour soi et pour les amis avec qui la série est en commun."""
    o, d, t = oeuvre(req, con, ident), req.data, time.time()
    infos = json.loads(o["infos"])
    existe = {(s, e) for s, n in infos.get("saisons", []) for e in range(1, n + 1)}
    liste = d.get("episodes")
    if not isinstance(liste, list) or not 0 < len(liste) <= 2000 or not all(
            isinstance(x, list) and len(x) == 2 and all(type(y) is int for y in x) and tuple(x) in existe for x in liste):
        raise Erreur("Cet épisode n'existe pas.")
    avec = d.get("avec") or []
    if not isinstance(avec, list) or len(avec) > 100 or not all(type(a) is int for a in avec):
        raise Erreur("Données illisibles.")
    communs = [a for a in avec if con.execute("""SELECT 1 FROM amis x JOIN partages p ON p.a=min(x.compte,x.ami) AND p.b=max(x.compte,x.ami)
                                                 WHERE x.compte=? AND x.ami=? AND p.oeuvre=?""", (req.moi, a, o["id"])).fetchone()]
    fini = False
    for compte in [req.moi, *communs]:
        if d.get("vu") is False:
            con.executemany("DELETE FROM episodes WHERE compte=? AND oeuvre=? AND saison=? AND episode=?", [(compte, o["id"], *x) for x in liste])
        else:
            cocher(con, compte, o["id"], liste)
        a = avancement(con, compte, o)
        statut = "fini" if a["total"] and a["vus"] == a["total"] and infos.get("terminee") else "encours" if a["vus"] else None
        if statut:  # décocher tout ne change pas le rangement
            con.execute("""INSERT INTO suivis(compte,oeuvre,statut,ajoute,maj) VALUES(?,?,?,?,?)
                           ON CONFLICT(compte,oeuvre) DO UPDATE SET statut=excluded.statut, maj=excluded.maj""", (compte, o["id"], statut, t, t))
            con.execute("UPDATE partages SET vu=? WHERE oeuvre=? AND ((a=? AND b=?) OR (a=? AND b=?)) AND ?", (
                int(statut == "fini"), o["id"], req.moi, compte, compte, req.moi, compte != req.moi))
            fini = fini or compte == req.moi and statut == "fini"
    return {**avancement(con, req.moi, o), "fini": fini}


@route("POST", r"/api/oeuvres/(\d{1,15})/vues")
def ajouter_vue(req, con, ident):
    o = oeuvre(req, con, ident)
    con.execute("INSERT INTO vues(compte,oeuvre,jour,lieu) VALUES(?,?,?,?)", (req.moi, o["id"], jour(req.data), texte(req.data, "lieu", 40)))
    return {}


@route("DELETE", r"/api/vues/(\d{1,15})")
def supprimer_vue(req, con, ident):
    con.execute("DELETE FROM vues WHERE id=? AND compte=?", (int(ident), req.moi))
    return {}


_GENRES = {"Adventure": "Aventure", "War": "Guerre", "Politics": "Politique", "Kids": "Enfants", "Reality": "Téléréalité", "News": "Actualités"}


def genres(liste):
    """TMDB nomme autrement les genres des séries (« Action & Adventure ») : on les ramène à ceux des films."""
    return list(dict.fromkeys(_GENRES.get(g, g) for x in liste for g in x.split(" & ")))


def apercu(o):
    i = json.loads(o["infos"])
    return {"fond": i.get("fond", ""), "duree": i.get("duree", 0), "prochain": i.get("prochain", ""), "pages": i.get("pages", 0), "genres": genres(i.get("genres", [])),
            "mots": " ".join([i.get("vo") or "", *i.get("acteurs", []), *i.get("genres", [])])}  # pour chercher dans sa collection


@route("GET", "/api/bibliotheque")
def bibliotheque(req, con):
    avec, ensemble = {}, {}
    neuves = {n[0] for n in con.execute("SELECT n.oeuvre " + NEUVES, (req.moi, time.time() - 14 * JOUR))}
    for p in con.execute("SELECT oeuvre,a+b-? ami,vu FROM partages WHERE a=? OR b=?", (req.moi,) * 3):
        avec.setdefault(p["oeuvre"], []).append(p["ami"])
        if p["vu"]:
            ensemble.setdefault(p["oeuvre"], []).append(p["ami"])
    return [{**brut(o), **apercu(o), **({"suivi": avancement(con, req.moi, o)} if o["type"] == "serie" else {}), "nouveau": o["id"] in neuves, "avec": avec.get(o["id"], []), "ensemble": ensemble.get(o["id"], []), "statut": o["statut"], "note": o["note"], "favori": bool(o["favori"]), "progres": o["progres"], "ajoute": o["ajoute"], "maj": o["smaj"],
             "jour": o["jour"]} for o in con.execute("""SELECT o.*, s.statut,s.note,s.favori,s.progres,s.ajoute,s.maj smaj,
                (SELECT max(jour) FROM vues v WHERE v.compte=s.compte AND v.oeuvre=s.oeuvre) jour
                FROM suivis s JOIN oeuvres o ON o.id=s.oeuvre WHERE s.compte=? ORDER BY s.maj DESC""", (req.moi,))]


@route("GET", "/api/sorties")
def sorties(req, con):
    """Calendrier : épisodes des séries suivies, films à voir, et début de saison des séries à voir."""
    r, depuis = [], str(date.fromtimestamp(time.time() - 35 * JOUR))
    for o in con.execute("""SELECT o.*,s.statut FROM suivis s JOIN oeuvres o ON o.id=s.oeuvre WHERE s.compte=? AND (o.type='serie' OR o.type='film' AND s.statut='envie')
                            AND (o.infos LIKE '%"avenir"%' OR o.infos LIKE '%"sorties"%')""", (req.moi,)):
        i, jours = json.loads(o["infos"]), {}
        for d, s, e in i.get("avenir", []):
            if d >= depuis:
                jours.setdefault((d, s), []).append(e)
        for (d, s), es in jours.items():
            if o["statut"] != "envie" or es[0] == 1:
                r.append({**brut(o), "date": d, "quoi": "episode", "saison": s, "episode": es[0], "nombre": len(es)})
        r += [{**brut(o), "date": d, "quoi": q} for q, d in i.get("sorties", {}).items() if d and d >= depuis]
    return sorted(r, key=lambda x: (x["date"], x["titre"]))


# --- Listes ---------------------------------------------------------------
def ma_liste(req, con, ident):
    l = con.execute("SELECT l.* FROM listes l JOIN membres m ON m.liste=l.id WHERE l.id=? AND m.compte=?", (int(ident), req.moi)).fetchone()
    if not l:
        raise Erreur("Cette liste n'existe pas ou n'est plus partagée avec toi.", 404)
    return l


def toucher(con, liste):
    con.execute("UPDATE listes SET maj=? WHERE id=?", (time.time(), liste))


def membres(con, liste):
    return [dict(m) for m in con.execute("SELECT c.id,c.nom FROM membres m JOIN comptes c ON c.id=m.compte WHERE m.liste=? ORDER BY m.rowid", (liste,))]


@route("GET", "/api/listes")
def listes(req, con):
    r = []
    for l in con.execute("SELECT l.* FROM listes l JOIN membres m ON m.liste=l.id WHERE m.compte=? ORDER BY l.maj DESC", (req.moi,)).fetchall():
        el = con.execute("""SELECT o.titre,o.image,o.type,c.nom,c.id FROM elements e JOIN oeuvres o ON o.id=e.oeuvre LEFT JOIN comptes c ON c.id=e.par
                            WHERE e.liste=? ORDER BY e.ajoute DESC""", (l["id"],)).fetchall()
        r.append({"id": l["id"], "nom": l["nom"], "couleur": l["couleur"], "nombre": len(el), "membres": membres(con, l["id"]),
                  "apercu": [{"titre": e["titre"], "image": e["image"], "type": e["type"]} for e in el[:5]],
                  "dernier": {"titre": el[0]["titre"], "par": el[0]["nom"], "moi": el[0]["id"] == req.moi} if el else None})
    return r


def lire_liste(d):
    if d.get("couleur") not in COULEURS:
        raise Erreur("Choisis une couleur.")
    return texte(d, "nom", 60, "Donne un nom à ta liste."), d["couleur"]


@route("POST", "/api/listes")
def creer_liste(req, con):
    nom, couleur = lire_liste(req.data)
    l = con.execute("INSERT INTO listes(nom,couleur,proprio,maj) VALUES(?,?,?,?)", (nom, couleur, req.moi, time.time())).lastrowid
    con.execute("INSERT INTO membres VALUES(?,?)", (l, req.moi))
    return {"id": l}


@route("GET", r"/api/listes/(\d{1,15})")
def voir_liste(req, con, ident):
    l = ma_liste(req, con, ident)
    return {"id": l["id"], "nom": l["nom"], "couleur": l["couleur"], "proprio": l["proprio"], "membres": membres(con, l["id"]),
            "elements": [{**brut(e), "fait": bool(e["fait"]), "par": e["par"], "votes": e["votes"], "vote": bool(e["vote"]), "statut": e["statut"]}
                         for e in con.execute("""SELECT o.*, e.fait,e.par,s.statut,
                (SELECT count(*) FROM votes v WHERE v.liste=e.liste AND v.oeuvre=e.oeuvre) votes,
                EXISTS(SELECT 1 FROM votes v WHERE v.liste=e.liste AND v.oeuvre=e.oeuvre AND v.compte=?) vote
                FROM elements e JOIN oeuvres o ON o.id=e.oeuvre LEFT JOIN suivis s ON s.oeuvre=o.id AND s.compte=?
                WHERE e.liste=? ORDER BY e.fait, votes DESC, e.ajoute DESC""", (req.moi, req.moi, l["id"]))]}


@route("PUT", r"/api/listes/(\d{1,15})")
def modifier_liste(req, con, ident):
    l = ma_liste(req, con, ident)
    con.execute("UPDATE listes SET nom=?,couleur=? WHERE id=?", (*lire_liste(req.data), l["id"]))
    return {}


@route("DELETE", r"/api/listes/(\d{1,15})")
def supprimer_liste(req, con, ident):
    """Le créateur supprime la liste pour tous ; les autres la quittent."""
    l = ma_liste(req, con, ident)
    if l["proprio"] == req.moi:
        con.execute("DELETE FROM listes WHERE id=?", (l["id"],))
    else:
        con.execute("DELETE FROM membres WHERE liste=? AND compte=?", (l["id"], req.moi))
        con.execute("DELETE FROM votes WHERE liste=? AND compte=?", (l["id"], req.moi))
        con.execute("DELETE FROM liens WHERE liste=? AND par=?", (l["id"], req.moi))
    return {}


@route("DELETE", r"/api/listes/(\d{1,15})/membres/(\d{1,15})")
def retirer_membre(req, con, ident, qui):
    l = ma_liste(req, con, ident)
    if l["proprio"] != req.moi or int(qui) == req.moi:
        raise Erreur("Seule la personne qui a créé la liste peut faire ça.", 403)
    con.execute("DELETE FROM membres WHERE liste=? AND compte=?", (l["id"], int(qui)))
    con.execute("DELETE FROM votes WHERE liste=? AND compte=?", (l["id"], int(qui)))
    con.execute("DELETE FROM liens WHERE liste=?", (l["id"],))  # les anciens liens ne permettent pas de revenir
    return {}


@route("PUT", r"/api/listes/(\d{1,15})/oeuvres/(\d{1,15})")
def mettre(req, con, ident, quoi):
    l, o = ma_liste(req, con, ident), oeuvre(req, con, quoi)
    con.execute("INSERT OR IGNORE INTO elements VALUES(?,?,?,?,0)", (l["id"], o["id"], req.moi, time.time()))
    if "fait" in req.data:
        con.execute("UPDATE elements SET fait=? WHERE liste=? AND oeuvre=?", (int(req.data["fait"] is True), l["id"], o["id"]))
    if "vote" in req.data:
        if req.data["vote"] is True:
            con.execute("INSERT OR IGNORE INTO votes VALUES(?,?,?)", (l["id"], o["id"], req.moi))
        else:
            con.execute("DELETE FROM votes WHERE liste=? AND oeuvre=? AND compte=?", (l["id"], o["id"], req.moi))
    toucher(con, l["id"])
    return {}


@route("DELETE", r"/api/listes/(\d{1,15})/oeuvres/(\d{1,15})")
def enlever(req, con, ident, quoi):
    l = ma_liste(req, con, ident)
    con.execute("DELETE FROM elements WHERE liste=? AND oeuvre=?", (l["id"], int(quoi)))
    toucher(con, l["id"])
    return {}


@route("POST", r"/api/listes/(\d{1,15})/lien")
def lien(req, con, ident):
    l = ma_liste(req, con, ident)
    secret, h = jeton()
    con.execute("DELETE FROM liens WHERE expire<?", (time.time(),))
    con.execute("INSERT INTO liens VALUES(?,?,?,?)", (h, l["id"], req.moi, time.time() + 14 * JOUR))
    return {"jeton": secret, "adresse": reglage(con, "adresse")}


@route("POST", "/api/invitation", "public")
def invitation(req, con):
    """Ce que montre un lien d'invitation avant de l'accepter."""
    essais_ip.compter(req.ip)
    a = con.execute("SELECT c.nom par FROM liens_amis i JOIN comptes c ON c.id=i.de WHERE i.hash=? AND i.expire>?",
                    (jeton_recu(req.data), time.time())).fetchone()
    if a:
        return {"ami": True, "par": a["par"]}
    i = con.execute("""SELECT l.nom liste, l.couleur, c.nom par FROM liens i JOIN listes l ON l.id=i.liste JOIN comptes c ON c.id=i.par
                       WHERE i.hash=? AND i.expire>?""", (jeton_recu(req.data), time.time())).fetchone()
    if not i:
        raise Erreur("Cette invitation a expiré. Demande un nouveau lien.", 410)
    return dict(i)


def entrer(con, h, compte):
    """Accepte une invitation de liste ou d'ami, et renvoie la page à ouvrir."""
    a = con.execute("SELECT de FROM liens_amis WHERE hash=? AND expire>? AND de<>?", (h, time.time(), compte)).fetchone()
    if a:
        con.execute("DELETE FROM liens_amis WHERE hash=?", (h,))  # un lien d'ami ne sert qu'une fois
        lier(con, a["de"], compte)
        return f"/ami/{a['de']}"
    i = con.execute("SELECT liste FROM liens WHERE hash=? AND expire>?", (h, time.time())).fetchone()
    if i:
        con.execute("INSERT OR IGNORE INTO membres VALUES(?,?)", (i["liste"], compte))
        return f"/liste/{i['liste']}"


@route("POST", "/api/rejoindre")
def rejoindre(req, con):
    essais_ip.compter(req.ip)
    suite = entrer(con, jeton_recu(req.data), req.moi)
    if not suite:
        raise Erreur("Cette invitation a expiré. Demande un nouveau lien.", 410)
    return {"suite": suite}


# --- Amis -----------------------------------------------------------------
def lier(con, x, y):
    con.executemany("INSERT OR IGNORE INTO amis VALUES(?,?)", ((x, y), (y, x)))
    con.execute("DELETE FROM demandes WHERE (de=? AND a=?) OR (de=? AND a=?)", (x, y, y, x))
    # Ils l'ont déjà été : on rend les titres en commun que chacun a encore chez soi.
    paire = (min(x, y), max(x, y))
    con.execute("""INSERT OR IGNORE INTO partages SELECT * FROM anciens_partages p WHERE a=? AND b=?
                   AND EXISTS(SELECT 1 FROM suivis WHERE compte=p.a AND oeuvre=p.oeuvre) AND EXISTS(SELECT 1 FROM suivis WHERE compte=p.b AND oeuvre=p.oeuvre)""", paire)
    con.execute("DELETE FROM anciens_partages WHERE a=? AND b=?", paire)


def ami(req, con, ident):
    c = con.execute("SELECT c.id,c.nom FROM amis x JOIN comptes c ON c.id=x.ami WHERE x.compte=? AND x.ami=?", (req.moi, int(ident))).fetchone()
    if not c:
        raise Erreur("Cette personne n'est pas dans tes amis.", 404)
    return c


@route("GET", "/api/amis")
def amis(req, con):
    return {"amis": [dict(c) for c in con.execute("""SELECT c.id,c.nom,
                (SELECT count(*) FROM partages p WHERE p.a=min(x.compte,x.ami) AND p.b=max(x.compte,x.ami) AND p.vu=0) avoir,
                (SELECT count(*) FROM partages p WHERE p.a=min(x.compte,x.ami) AND p.b=max(x.compte,x.ami) AND p.vu=1) vus
                FROM amis x JOIN comptes c ON c.id=x.ami WHERE x.compte=? ORDER BY avoir+vus DESC, c.nom""", (req.moi,))],
            "demandes": [dict(c) for c in con.execute("SELECT c.id,c.nom,c.email FROM demandes d JOIN comptes c ON c.id=d.de WHERE d.a=?", (req.moi,))],
            "nouveau": [{**brut(o), "par": o["par"], "nom": o["nom"], "vu": bool(o["vu"])} for o in con.execute("""SELECT o.*,p.par,p.vu,c.nom
                FROM partages p JOIN oeuvres o ON o.id=p.oeuvre JOIN comptes c ON c.id=p.par WHERE (p.a=? OR p.b=?) AND p.par<>?
                ORDER BY p.cree DESC LIMIT 6""", (req.moi,) * 3)]}


def lien_ami(con, compte):
    secret, h = jeton()
    con.execute("DELETE FROM liens_amis WHERE expire<?", (time.time(),))
    con.execute("INSERT INTO liens_amis VALUES(?,?,?)", (h, compte, time.time() + 14 * JOUR))
    return secret


@route("POST", "/api/amis/lien")
def creer_lien_ami(req, con):
    return {"jeton": lien_ami(con, req.moi), "adresse": reglage(con, "adresse")}


@route("POST", "/api/amis")
def demander(req, con):
    """Même réponse que l'adresse ait un compte ou non."""
    email = adresse_mail(req.data)
    if email == req.compte["email"]:
        raise Erreur("C'est ta propre adresse.")
    if not courriel.pret(con):
        raise Erreur("L'envoi d'e-mails n'est pas configuré. Partage plutôt un lien.", 503)
    mails_ip.compter(("ami", req.moi))
    limiter_mail(req, email)
    c = con.execute("SELECT id FROM comptes WHERE email=?", (email,)).fetchone()
    if c and not con.execute("SELECT 1 FROM amis WHERE compte=? AND ami=?", (req.moi, c["id"])).fetchone():
        if con.execute("SELECT 1 FROM demandes WHERE de=? AND a=?", (c["id"], req.moi)).fetchone():
            lier(con, c["id"], req.moi)  # les deux se sont demandés
        else:
            con.execute("INSERT OR IGNORE INTO demandes VALUES(?,?)", (req.moi, c["id"]))
    nom = req.compte["nom"]
    message = (f"{nom} t'invite sur Étagère",
               f"Bonjour,\n\n{nom} t'ajoute comme ami sur Étagère, l'appli où vous notez vos films, vos séries et vos livres.\n\n"
               "Ouvre l'invitation pour répondre. Elle est valable 14 jours. Si tu ne connais pas cette personne, ignore cet e-mail.", "Voir l'invitation",
               f"{reglage(con, 'adresse')}/#/rejoindre/{lien_ami(con, req.moi)}")
    # Un e-mail part dans tous les cas : dire qu'il a échoué ne révèle pas si l'adresse a un compte.
    conf = courriel.configuration(con)
    con.commit()
    if not courriel.envoyer_et_noter(conf, email, *message):
        raise Erreur("L'e-mail n'a pas pu partir vers cette adresse. Vérifie-la, ou partage plutôt un lien.", 502)
    return {}


@route("POST", r"/api/amis/(\d{1,15})/accepter")
def accepter(req, con, ident):
    if not con.execute("SELECT 1 FROM demandes WHERE de=? AND a=?", (int(ident), req.moi)).fetchone():
        raise Erreur("Cette demande n'existe plus.", 404)
    lier(con, int(ident), req.moi)
    return {}


@route("DELETE", r"/api/amis/(\d{1,15})")
def retirer_ami(req, con, ident):
    """Refuse une demande ou retire un ami. Chacun garde ses titres ; ce qui était en commun est mis de côté."""
    x, y = req.moi, int(ident)
    con.execute("DELETE FROM demandes WHERE (de=? AND a=?) OR (de=? AND a=?)", (x, y, y, x))
    con.execute("DELETE FROM amis WHERE (compte=? AND ami=?) OR (compte=? AND ami=?)", (x, y, y, x))
    paire = (min(x, y), max(x, y))
    con.execute("INSERT OR REPLACE INTO anciens_partages SELECT a,b,oeuvre,par,vu,jour,cree,suivi_cree FROM partages WHERE a=? AND b=?", paire)
    con.execute("DELETE FROM partages WHERE a=? AND b=?", paire)
    return {}


@route("GET", r"/api/amis/(\d{1,15})")
def voir_ami(req, con, ident):
    c = ami(req, con, ident)
    return {**dict(c), "elements": [{**brut(o), **apercu(o), "vu": bool(o["vu"]), "jour": o["jour"], "par": o["par"], "statut": o["statut"], "note": o["note"],
                                     "sa_note": o["sa_note"]} for o in con.execute("""SELECT o.*,p.vu,p.jour,p.par,s.statut,s.note,t.note sa_note
                FROM partages p JOIN oeuvres o ON o.id=p.oeuvre LEFT JOIN suivis s ON s.oeuvre=o.id AND s.compte=? LEFT JOIN suivis t ON t.oeuvre=o.id AND t.compte=?
                WHERE p.a=? AND p.b=? ORDER BY coalesce(p.jour,'') DESC, p.cree DESC""", (req.moi, c["id"], min(req.moi, c["id"]), max(req.moi, c["id"])))]}


@route("PUT", r"/api/amis/(\d{1,15})/oeuvres/(\d{1,15})")
def partager(req, con, ident, quoi):
    """Met un titre en commun, et le range aussi chez l'ami sans toucher à sa note ni à son avis."""
    c, o, t = ami(req, con, ident), oeuvre(req, con, quoi), time.time()
    vu, le = req.data.get("vu") is True, jour(req.data) if req.data.get("jour") else None
    statut = "fini" if vu else "encours" if req.data.get("encours") is True else "envie"
    s = con.execute("SELECT statut FROM suivis WHERE compte=? AND oeuvre=?", (c["id"], o["id"])).fetchone()
    if not s:
        con.execute("INSERT INTO suivis(compte,oeuvre,statut,ajoute,maj) VALUES(?,?,?,?,?)", (c["id"], o["id"], statut, t, t))
    elif STATUTS.index(statut) > STATUTS.index(s["statut"]):  # on avance, on ne recule jamais chez l'ami
        con.execute("UPDATE suivis SET statut=?,maj=? WHERE compte=? AND oeuvre=?", (statut, t, c["id"], o["id"]))
    if vu and o["type"] == "serie" and not (s and s["statut"] == "fini"):
        cocher(con, c["id"], o["id"], diffuses(json.loads(o["infos"])))
    elif statut == "encours" and o["type"] == "serie":  # commencée ensemble : l'ami en est au même point, sans perdre ce qu'il a déjà coché
        con.execute("INSERT OR IGNORE INTO episodes SELECT ?,oeuvre,saison,episode FROM episodes WHERE compte=? AND oeuvre=?", (c["id"], req.moi, o["id"]))
    if vu and le and not con.execute("SELECT 1 FROM vues WHERE compte=? AND oeuvre=? AND jour=?", (c["id"], o["id"], le)).fetchone():
        con.execute("INSERT INTO vues(compte,oeuvre,jour) VALUES(?,?,?)", (c["id"], o["id"], le))
    con.execute("""INSERT INTO partages VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(a,b,oeuvre) DO UPDATE SET vu=excluded.vu, jour=coalesce(excluded.jour,jour)""",
                (min(req.moi, c["id"]), max(req.moi, c["id"]), o["id"], req.moi, int(vu), le, t, int(not s)))
    return {}


@route("DELETE", r"/api/amis/(\d{1,15})/oeuvres/(\d{1,15})")
def ne_plus_partager(req, con, ident, quoi):
    c, o = ami(req, con, ident), int(quoi)
    cle = (min(req.moi, c["id"]), max(req.moi, c["id"]), o)
    p = con.execute("SELECT * FROM partages WHERE a=? AND b=? AND oeuvre=?", cle).fetchone()
    con.execute("DELETE FROM partages WHERE a=? AND b=? AND oeuvre=?", cle)
    # « Annuler » juste après l'ajout : on l'enlève aussi chez l'ami, s'il n'y a pas touché.
    if p and p["par"] == req.moi and p["suivi_cree"] and p["cree"] > time.time() - 120:
        if con.execute("DELETE FROM suivis WHERE compte=? AND oeuvre=? AND maj=?", (c["id"], o, p["cree"])).rowcount:
            con.execute("DELETE FROM vues WHERE compte=? AND oeuvre=?", (c["id"], o))
            con.execute("DELETE FROM episodes WHERE compte=? AND oeuvre=?", (c["id"], o))
    return {}


# --- Fiches à compléter et export -----------------------------------------
_completion = threading.Lock()


def completer():
    """Retrouve sur TMDB les films importés, quand le titre et l'année correspondent exactement."""
    if not _completion.acquire(blocking=False):
        return
    try:
        with base() as con:
            cle = reglage(con, "tmdb")
            a_faire = con.execute("SELECT * FROM oeuvres WHERE source='manuel' AND source_id LIKE 'import:%'").fetchall() if cle else []
        for o in a_faire:
            try:
                memes = [f for f in sources.films(cle, o["titre"]) if simple(o["titre"]) in (simple(f["titre"]), simple(f["createur"]))]
                if o["annee"]:
                    memes = [f for f in memes if f["annee"] and abs(f["annee"] - o["annee"]) <= 1]
                elif len(memes) > 1:
                    continue  # plusieurs films du même titre : ne pas deviner
                if not memes:
                    continue
                complet = sources.film(cle, min(memes, key=lambda f: abs((f["annee"] or 0) - (o["annee"] or 0)))["source_id"])
            except (Erreur, sources.Indisponible):
                continue
            with base() as con:
                con.execute("BEGIN IMMEDIATE")
                remplacer(con, o["id"], enregistrer(con, complet))
        with base() as con:  # titres ajoutés avant que l'appli reconnaisse les animés
            c = cles(con)
            sans_fond = con.execute("""SELECT type,source,source_id FROM oeuvres WHERE source='tmdb' AND infos NOT LIKE '%"anime"%' AND ?
                                       OR source IN('google','ol') AND infos='{}' LIMIT 2000""", (bool(cle),)).fetchall()  # et titres restaurés
        for o in sans_fond:
            try:
                complet = sources.details(c, o["type"], o["source"], o["source_id"])
            except (Erreur, sources.Indisponible):
                continue
            with base() as con:
                enregistrer(con, complet)
    finally:
        _completion.release()


def veiller():
    """Toutes les 3 heures, cherche les nouveaux épisodes et les dates de sortie.
    Une série en cours ou vue : toutes les 5 heures au moins, ou une fois par semaine si elle est terminée. Une série ou un film récent à voir : chaque jour."""
    while True:
        with base() as con:
            cle = reglage(con, "tmdb")
            ids = con.execute("""SELECT type,source_id FROM oeuvres o WHERE source='tmdb' AND (
                type='serie' AND (maj<CASE WHEN infos LIKE '%"terminee": true%' THEN :semaine WHEN EXISTS(SELECT 1 FROM suivis WHERE oeuvre=o.id AND statut<>'envie') THEN :heures ELSE :jour END
                    OR infos NOT LIKE '%"avenir"%') AND EXISTS(SELECT 1 FROM suivis WHERE oeuvre=o.id)
                OR type='film' AND (annee IS NULL OR annee>=:annee) AND (maj<:jour OR infos NOT LIKE '%"sorties"%') AND EXISTS(SELECT 1 FROM suivis WHERE oeuvre=o.id AND statut='envie'))""",
                {"semaine": time.time() - 7 * JOUR, "heures": time.time() - 5 * 3600, "jour": time.time() - 22 * 3600, "annee": date.today().year - 1}).fetchall() if cle else []
        for i in ids:
            try:
                complet = sources.details({"tmdb": cle}, i["type"], "tmdb", i["source_id"])
            except (Erreur, sources.Indisponible):
                continue
            with base() as con:
                enregistrer(con, complet)
        time.sleep(3 * 3600)


def remplacer(con, ancien, nouveau):
    con.execute("UPDATE OR IGNORE suivis SET oeuvre=? WHERE oeuvre=?", (nouveau, ancien))
    con.execute("UPDATE vues SET oeuvre=? WHERE oeuvre=?", (nouveau, ancien))
    con.execute("INSERT OR IGNORE INTO elements SELECT liste,?,par,ajoute,fait FROM elements WHERE oeuvre=?", (nouveau, ancien))
    con.execute("INSERT OR IGNORE INTO votes SELECT liste,?,compte FROM votes WHERE oeuvre=?", (nouveau, ancien))
    con.execute("UPDATE OR IGNORE partages SET oeuvre=? WHERE oeuvre=?", (nouveau, ancien))
    con.execute("UPDATE OR IGNORE anciens_partages SET oeuvre=? WHERE oeuvre=?", (nouveau, ancien))
    con.execute("DELETE FROM oeuvres WHERE id=?", (ancien,))


@route("GET", "/api/exporter")
def exporter(req, con):
    req.entetes["Content-Disposition"] = f'attachment; filename="etagere-{date.today()}.json"'
    return contenu(con, req.moi)


def contenu(con, compte):
    """Tout ce qu'un compte a rangé, dans le format du fichier de sauvegarde."""
    return {"exporte_le": str(date.today()),
            "oeuvres": [dict(o) for o in con.execute("""SELECT o.type,o.titre,o.annee,o.createur,o.source,o.source_id,s.statut,s.note,s.avis,s.favori,s.progres,
                s.ajoute,s.maj,o.infos LIKE '%"anime": true%' anime,
                (SELECT group_concat(jour) FROM vues v WHERE v.compte=s.compte AND v.oeuvre=s.oeuvre) dates,
                (SELECT group_concat(lieu) FROM vues v WHERE v.compte=s.compte AND v.oeuvre=s.oeuvre) lieux,
                (SELECT group_concat('S'||saison||'E'||episode) FROM episodes v WHERE v.compte=s.compte AND v.oeuvre=s.oeuvre) episodes
                FROM suivis s JOIN oeuvres o ON o.id=s.oeuvre WHERE s.compte=?""", (compte,))],
            "listes": [{"nom": l["nom"], "couleur": l["couleur"], "oeuvres": [dict(o) for o in con.execute("""SELECT o.type,o.titre,o.annee,o.createur,o.source,o.source_id,e.fait
                FROM elements e JOIN oeuvres o ON o.id=e.oeuvre WHERE e.liste=?""", (l["id"],))]}
                       for l in con.execute("SELECT l.* FROM listes l JOIN membres m ON m.liste=l.id WHERE m.compte=?", (compte,)).fetchall()]}


def oeuvre_du_fichier(con, compte, d):
    """Retrouve le titre, ou le crée. Le catalogue est partagé : rien de ce qui existe n'est modifié, et TMDB complète ensuite les nouveaux."""
    if not isinstance(d, dict) or d.get("type") not in ("film", "serie", "livre"):
        raise Erreur("Ce fichier n'est pas une sauvegarde d'Étagère.")
    source, ident = d.get("source"), d.get("source_id")
    if source == "manuel":
        connu = con.execute("SELECT id FROM oeuvres WHERE type=? AND source='manuel' AND source_id=? AND cree_par=?", (d["type"], str(ident), compte)).fetchone()
        ident = ident if isinstance(ident, str) and re.fullmatch(r"[\w:-]{20,100}", ident, re.A) and not con.execute(
            "SELECT 1 FROM oeuvres WHERE source='manuel' AND source_id=?", (ident,)).fetchone() else jeton()[0]
    else:
        sources.reconnaitre(d["type"], source, ident)
        connu = con.execute("SELECT id FROM oeuvres WHERE type=? AND source=? AND source_id=?", (d["type"], source, ident)).fetchone()
    if connu:
        return connu["id"]
    infos = {"anime": True} if source == "manuel" and d.get("anime") == 1 and d["type"] != "livre" else {}
    return con.execute("INSERT INTO oeuvres(type,source,source_id,titre,annee,createur,infos,cree_par,maj) VALUES(?,?,?,?,?,?,?,?,0)", (
        d["type"], source, ident, texte(d, "titre", 300, "Un titre du fichier n'a pas de nom."), entier(d, "annee", -3000, 2200),
        texte(d, "createur", 500), json.dumps(infos), compte if source == "manuel" else None)).lastrowid


def moment(v):
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) and 0 < v <= time.time() else time.time()


@route("POST", "/api/restaurer")
def restaurer(req, con):
    """Remet les titres et les listes qui manquent. Ceux qui sont déjà là ne changent pas. Avec « essai », compte sans rien écrire."""
    f = du_passe(req, texte(req.data, "copie", 60)) if "copie" in req.data else req.data.get("fichier")
    if not isinstance(f, dict) or not isinstance(f.get("oeuvres"), list) or not isinstance(f.get("listes"), list):
        raise Erreur("Ce fichier n'est pas une sauvegarde d'Étagère.")
    if len(f["oeuvres"]) > 20000 or len(f["listes"]) > 500:
        raise Erreur("Ce fichier est trop gros.", 413)
    r = {"date": str(f.get("exporte_le") or "")[:10], "titres": 0, "deja": 0, "listes": 0, "listes_deja": 0}
    con.execute("BEGIN IMMEDIATE")
    for d in f["oeuvres"]:
        o = oeuvre_du_fichier(con, req.moi, d)
        if con.execute("SELECT 1 FROM suivis WHERE compte=? AND oeuvre=?", (req.moi, o)).fetchone():
            r["deja"] += 1
            continue
        note, progres = d.get("note"), d.get("progres") or 0
        if d.get("statut") not in STATUTS or note is not None and note not in [n / 2 for n in range(1, 11)] or not isinstance(progres, (int, float)) or not 0 <= progres <= 100:
            raise Erreur("Ce fichier est abîmé.")
        con.execute("INSERT INTO suivis VALUES(?,?,?,?,?,?,?,?,?)", (req.moi, o, d["statut"], note, texte(d, "avis", 5000, lignes=True),
                    int(d.get("favori") == 1), progres, moment(d.get("ajoute")), moment(d.get("maj"))))
        dates, lieux = [x for x in texte(d, "dates", 100000).split(",") if x], texte(d, "lieux", 100000).split(",")
        con.executemany("INSERT INTO vues(compte,oeuvre,jour,lieu) VALUES(?,?,?,?)", [
            (req.moi, o, jour({"jour": j}), lieux[n].strip()[:40] if len(lieux) == len(dates) else "") for n, j in enumerate(dates)])
        cocher(con, req.moi, o, [(int(s), int(e)) for s, e in re.findall(r"S(\d{1,4})E(\d{1,5})", texte(d, "episodes", 400000), re.A)])
        r["titres"] += 1
    miennes = {l["nom"] for l in con.execute("SELECT l.nom FROM listes l JOIN membres m ON m.liste=l.id WHERE m.compte=?", (req.moi,))}
    for d in f["listes"]:
        if not isinstance(d, dict) or not isinstance(d.get("oeuvres"), list) or len(d["oeuvres"]) > 20000:
            raise Erreur("Ce fichier est abîmé.")
        nom = texte(d, "nom", 60, "Une liste du fichier n'a pas de nom.")
        if nom in miennes:
            r["listes_deja"] += 1
            continue
        l = con.execute("INSERT INTO listes(nom,couleur,proprio,maj) VALUES(?,?,?,?)", (
            nom, d.get("couleur") if d.get("couleur") in COULEURS else COULEURS[0], req.moi, time.time())).lastrowid
        con.execute("INSERT INTO membres VALUES(?,?)", (l, req.moi))
        for n, x in enumerate(d["oeuvres"]):
            con.execute("INSERT OR IGNORE INTO elements VALUES(?,?,?,?,?)", (l, oeuvre_du_fichier(con, req.moi, x), req.moi, time.time() + n / 1000, int(x.get("fait") == 1)))
        r["listes"] += 1
    if req.data.get("essai") is not False:
        con.rollback()
    else:
        con.commit()
        threading.Thread(target=completer, daemon=True).start()
    return r


def du_passe(req, nom):
    """Ce que ce compte, et lui seul, avait rangé au moment d'une copie du serveur."""
    f = next((f for f, _, _ in sauvegarde.copies() if f.name == nom), None)
    if not f:
        raise Erreur("Cette copie n'existe plus.", 404)
    try:
        with closing(sqlite3.connect(f"{f.as_uri()}?mode=ro", uri=True)) as con:
            con.row_factory = sqlite3.Row
            if not con.execute("SELECT 1 FROM comptes WHERE id=? AND cree_le=?", (req.moi, req.compte["cree_le"])).fetchone():
                raise Erreur("Ton compte n'existait pas encore à cette date.")
            return {**contenu(con, req.moi), "exporte_le": str(date.fromtimestamp(f.stat().st_mtime))}
    except sqlite3.DatabaseError:
        raise Erreur("Cette copie est abîmée. Choisis-en une autre.") from None


@route("GET", "/api/historique")
def historique(req, con):
    return [{"nom": f.name, "quand": f.stat().st_mtime} for f, _, _ in sauvegarde.copies() if f.stat().st_mtime > req.compte["cree_le"]]


@route("GET", "/api/sauvegardes", "admin")
def sauvegardes(req, con):
    return [{"nom": f.name, "quand": f.stat().st_mtime, "genre": g[1:], "taille": f.stat().st_size} for f, _, g in sauvegarde.copies()]


@route("POST", "/api/sauvegardes", "admin")
def sauver(req, con):
    sauvegarde.copier("-main")
    return {}


@route("POST", "/api/sauvegardes/retour", "admin")
def retour_sauvegarde(req, con):
    con.commit()
    sauvegarde.revenir(texte(req.data, "nom", 60))
    return {}


# --- HTTP -----------------------------------------------------------------
class Requete(BaseHTTPRequestHandler):
    server_version, sys_version, protocol_version, timeout = "Etagere", "", "HTTP/1.1", 30

    def cookie(self, valeur, duree):
        securise = "; Secure" if self.headers.get("X-Forwarded-Proto") == "https" else ""
        self.entetes["Set-Cookie"] = f"{COOKIE}={valeur}; Path=/; Max-Age={duree}; HttpOnly; SameSite=Lax{securise}"

    def repondre(self, code, corps=b"", nature="application/json; charset=utf-8", cache="no-store"):
        if not isinstance(corps, bytes):
            corps = json.dumps(corps, ensure_ascii=False).encode()
        self.send_response(code)
        for k, v in {"Content-Type": nature, "Content-Length": str(len(corps)), "Cache-Control": cache, "Connection": "close",
                     "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
                     "Content-Security-Policy": "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; "
                     "script-src 'self' 'wasm-unsafe-eval'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'", **self.entetes}.items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(corps)

    def lire_corps(self):
        if self.headers.get_content_type() != "application/json" or self.headers.get("Sec-Fetch-Site") == "cross-site":
            raise Erreur("Requête refusée.", 403)
        try:
            taille = int(self.headers.get("Content-Length", ""))
        except ValueError:
            raise Erreur("Requête incomplète.") from None
        if not 0 <= taille <= (20_000_000 if self.chemin == "/api/restaurer" else 50_000):
            raise Erreur("Envoi trop gros.", 413)
        try:
            return json.loads(self.rfile.read(taille) or b"{}")
        except (ValueError, RecursionError):
            raise Erreur("Données illisibles.") from None

    def traiter(self):
        self.entetes = {}
        u = urlsplit(self.path)
        self.chemin = u.path
        self.ip = (self.headers.get("CF-Connecting-IP") or self.client_address[0])[:64]
        try:
            if self.chemin.startswith("/api/") or self.chemin.startswith("/img/"):
                self.api(u)
            elif self.command in ("GET", "HEAD"):
                self.fichier()
            else:
                self.repondre(405, {"erreur": "Méthode non autorisée."})
        except Erreur as err:
            self.entetes = {}
            self.repondre(err.code, {"erreur": str(err)})
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            self.close_connection = True
        except Exception as err:  # noqa: BLE001 : toujours répondre, sans détail au client
            import traceback
            traceback.print_exc()
            self.entetes = {}
            self.repondre(500, {"erreur": "Le serveur a rencontré un problème."})

    do_GET = do_HEAD = do_POST = do_PUT = do_DELETE = traiter

    def identifier(self, con):
        secret = next((p.strip().partition("=")[2] for p in self.headers.get("Cookie", "").split(";") if p.strip().startswith(COOKIE + "=")), "")
        self.session = empreinte(secret) if secret else ""
        self.compte = con.execute("SELECT c.* FROM sessions s JOIN comptes c ON c.id=s.compte WHERE s.hash=? AND s.expire>?",
                                  (self.session, time.time())).fetchone() if secret else None
        self.moi = self.compte["id"] if self.compte else None

    def api(self, u):
        methode = "GET" if self.command == "HEAD" else self.command
        if self.chemin.startswith("/img/"):
            with base() as con:
                self.identifier(con)
            if not self.compte:
                raise Erreur("Connecte-toi.", 401)
            trouve = sources.image(self.chemin[5:]) if methode == "GET" else None
            if not trouve:
                raise Erreur("Image introuvable.", 404)
            return self.repondre(200, *trouve, cache="private, max-age=2592000")
        for m, motif, acces, f in ROUTES:
            trouve = motif.fullmatch(self.chemin) if m == methode else None
            if trouve:
                break
        else:
            raise Erreur("Adresse inconnue.", 404)
        if methode == "DELETE" and self.headers.get("Sec-Fetch-Site") == "cross-site":
            raise Erreur("Requête refusée.", 403)
        self.query = {k: v[0] for k, v in parse_qs(u.query).items()}
        if self.chemin == "/api/restaurer":  # gros envoi : seulement pour quelqu'un de connecté
            with base() as con:
                self.identifier(con)
            if not self.compte:
                raise Erreur("Connecte-toi pour continuer.", 401)
        self.data = self.lire_corps() if methode in ("POST", "PUT") else {}
        if methode in ("POST", "PUT") and not isinstance(self.data, dict):
            raise Erreur("Données illisibles.")
        with base() as con:
            self.identifier(con)
            if acces != "public" and not self.compte:
                raise Erreur("Connecte-toi pour continuer.", 401)
            if acces == "admin" and not self.compte["admin"]:
                raise Erreur("Réservé à la personne qui gère l'appli.", 403)
            r = f(self, con, *trouve.groups())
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
    sauvegarde.avant_mise_a_jour(CODE_VERSION)
    preparer()
    with base() as con:
        regler(con, "version", CODE_VERSION)
    sources.menage()
    threading.Timer(5, completer).start()
    threading.Thread(target=veiller, daemon=True).start()
    threading.Thread(target=guetter, daemon=True).start()
    threading.Thread(target=sauvegarde.chaque_nuit, daemon=True).start()
    print(f"Étagère écoute sur le port {PORT}", file=sys.stderr, flush=True)
    Serveur(("", PORT), Requete).serve_forever()
