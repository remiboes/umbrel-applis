"""Lecture d'un lien d'agenda ICS et mise au propre des cours."""
import hashlib, http.client, ipaddress, re, socket, ssl, urllib.error, urllib.request
from urllib.parse import urlsplit

TAILLE, MAX_COURS = 5_000_000, 5000


class Illisible(Exception):
    """Message à montrer tel quel. Ne contient jamais le lien."""


def verifier_lien(lien):
    """Adresse publique en http(s) seulement : l'appli ne doit pas servir à lire le réseau de la maison."""
    try:
        u = urlsplit(lien)
        port = u.port or (443 if u.scheme == "https" else 80)
    except ValueError:
        raise Illisible("Ce lien n'est pas valide.") from None
    if u.scheme not in ("http", "https") or not u.hostname or u.username or u.password:
        raise Illisible("Ce lien n'est pas valide. Il doit commencer par https://.")
    try:
        adresses = {a[4][0] for a in socket.getaddrinfo(u.hostname, port, type=socket.SOCK_STREAM)}
    except (OSError, UnicodeError):
        raise Illisible("Le site de ce lien est introuvable pour le moment.") from None
    if not all(ipaddress.ip_address(a.split("%")[0]).is_global for a in adresses):
        raise Illisible("Ce lien mène à une adresse privée.")


class Redirections(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, url):
        verifier_lien(url)
        return super().redirect_request(req, fp, code, msg, headers, url)


def normaliser(lien):
    lien = lien.strip()
    return "https://" + lien[9:] if lien.lower().startswith("webcal://") else lien


def telecharger(lien):
    verifier_lien(lien)
    req = urllib.request.Request(lien, headers={"User-Agent": "Mozilla/5.0 (compatible; agenda ICS)", "Accept": "text/calendar, */*"})
    try:
        with urllib.request.build_opener(Redirections).open(req, timeout=40) as r:
            brut = r.read(TAILLE + 1)
    except urllib.error.HTTPError as err:
        if err.code in (401, 403):
            raise Illisible("Ce lien demande une connexion. Il faut celui donné par « Générer URL ».") from None
        raise Illisible(f"Le site de l'emploi du temps a répondu par une erreur ({err.code}).") from None
    except urllib.error.URLError as err:
        if isinstance(err.reason, ssl.SSLError):
            raise Illisible("La connexion sécurisée au site de l'emploi du temps a échoué.") from None
        raise Illisible("Le site de l'emploi du temps ne répond pas.") from None
    except (OSError, ValueError, http.client.HTTPException):
        raise Illisible("Le site de l'emploi du temps ne répond pas.") from None
    if len(brut) > TAILLE:
        raise Illisible("Ce fichier est trop gros pour un emploi du temps.")
    try:
        return brut.decode("utf-8-sig")
    except UnicodeDecodeError:
        return brut.decode("cp1252", "replace")


def _clair(v):
    return re.sub(r"\\(.)", lambda m: "\n" if m[1] in "nN" else m[1], v)


def _nom(ligne):
    """DUPONT JEANNE devient Dupont Jeanne."""
    return re.sub(r"[^\W\d_]+", lambda m: m[0].capitalize(), ligne)


GENRES = {"CM": "Cours magistral", "TD": "TD", "TP": "TP"}
CODE = re.compile(r"\s*-?\s*\b([A-Z]{2})\d{3}$")
SIGLE = re.compile(r"[A-Z0-9/&]{2,}")


def nettoyer(titre):
    """« DEPT - M2 XYZ - Projets - Veille TD001 » donne (« Projets », « Veille », « TD »)."""
    titre = " ".join(titre.split())
    m = CODE.search(titre)
    genre = GENRES.get(m[1], "") if m else ""
    court = titre[:m.start()] if m and m.start() else titre
    parts = [p for p in re.split(r"\s+-\s+", court) if p]
    if len(parts) > 1 and not m and SIGLE.fullmatch(parts[0]):
        parts = parts[1:]
        # Après le sigle du département vient souvent celui de la promo, collé ou non au titre.
        promo = re.match(r"(?:[MLB]\d(?:/[MLB]\d)*)(?:\s+[A-Z0-9]{2,})?(?:\s+|$)", parts[0])
        if promo:
            reste = parts[0][promo.end():]
            if reste or len(parts) > 1:
                parts = ([reste] if reste else []) + parts[1:]
        else:
            m2 = re.match(r"(.+?)\s+(?:[MLB]\d(?:/[MLB]\d)*)(?:\s+[A-Z0-9]{2,})?$", parts[0])
            if m2:
                parts[0] = m2[1]
    return (parts[0] if parts else titre or "Sans titre"), " - ".join(parts[1:]), genre


def _date(v):
    """20270115T130000Z → 2027-01-15T13:00Z. Sans Z, l'heure est déjà celle de la fac."""
    m = re.fullmatch(r"(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d\d(Z?))?", v)
    if not m:
        return None, False
    if not m[4]:
        return f"{m[1]}-{m[2]}-{m[3]}T00:00", True
    return f"{m[1]}-{m[2]}-{m[3]}T{m[4]}:{m[5]}{m[6]}", False


def lire(texte):
    if "BEGIN:VCALENDAR" not in texte[:2000]:
        raise Illisible("Ce lien ne donne pas un emploi du temps. Il demande peut-être une connexion : essaie-le en navigation privée.")
    lignes = re.sub(r"\r?\n[ \t]", "", texte).splitlines()
    cours, ev = {}, None
    for ligne in lignes:
        if ligne == "BEGIN:VEVENT":
            ev = {}
        elif ligne == "END:VEVENT" and ev is not None:
            c = _cours(ev)
            if c:
                cours[c["id"]] = c
            ev = None
            if len(cours) >= MAX_COURS:
                break
        elif ev is not None and ":" in ligne:
            cle, _, v = ligne.partition(":")
            ev.setdefault(cle.partition(";")[0].upper(), v)
    return sorted(cours.values(), key=lambda c: (c["debut"], c["fin"], c["titre"]))


def _cours(ev):
    debut, journee = _date(ev.get("DTSTART", ""))
    fin, _ = _date(ev.get("DTEND", ""))
    if not debut or journee or not fin or fin <= debut or ev.get("STATUS", "").upper() == "CANCELLED":
        return None
    entier = _clair(ev.get("SUMMARY", "")).strip()[:300]
    titre, detail, genre = nettoyer(entier)
    profs, notes, examen = [], [], bool(re.search(r"\b(examen|partiel)s?\b", entier, re.I))
    for brut in _clair(ev.get("DESCRIPTION", "")).split("\n"):
        l = " ".join(brut.split())[:200]
        if not l or l.startswith("(Export") or CODE.search(l) or l == entier:
            continue
        if re.fullmatch(r"(examen|partiel)s?", l, re.I):
            examen = True
        elif " " in l and l == l.upper() and not re.search(r"\d", l):
            profs.append(_nom(l))
        elif l not in notes:
            notes.append(l)
    return {"id": hashlib.sha256((ev.get("UID", "") + debut).encode()).hexdigest()[:16], "debut": debut, "fin": fin, "titre": titre,
            "detail": detail, "genre": genre, "salle": _clair(ev.get("LOCATION", "")).strip()[:200], "profs": profs[:10],
            "notes": notes[:10], "examen": examen}
