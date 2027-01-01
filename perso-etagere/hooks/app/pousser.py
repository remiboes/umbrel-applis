"""Notifications Web Push (RFC 8030 et 8292), sans contenu : le téléphone vient lire le texte ici. Rien sur les séries ne passe par Google ou Apple."""
import base64, hashlib, http.client, json, os, re, secrets, ssl, time
from urllib.parse import urlsplit

from base import Erreur, reglage, regler

# Les seuls services contactés : l'adresse vient du navigateur, elle ne doit pas permettre de viser autre chose.
SERVICES = re.compile(r"https://(fcm\.googleapis\.com|([\w-]+\.)+push\.services\.mozilla\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)+notify\.windows\.com)/[\x21-\x7e]+", re.A)
TEST = os.environ.get("PUSH_TEST", "")  # tests seulement : « hôte:port » local qui remplace les vrais services

# --- Signature ES256 (courbe P-256) : la bibliothèque standard de Python n'en a pas.
P = 0xFFFFFFFF00000001000000000000000000000000FFFFFFFFFFFFFFFFFFFFFFFF
N = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551
G = (0x6B17D1F2E12C4247F8BCE6E563A440F277037D812DEB33A0F4A13945D898C296, 0x4FE342E2FE1A7F9B8EE7EB4A7C0F9E162BCE33576B315ECECBB6406837BF51F5)


def _plus(a, b):
    if a is None or b is None:
        return a or b
    if a[0] == b[0]:
        if (a[1] + b[1]) % P == 0:
            return None
        m = (3 * a[0] * a[0] - 3) * pow(2 * a[1], -1, P)
    else:
        m = (b[1] - a[1]) * pow(b[0] - a[0], -1, P)
    x = (m * m - a[0] - b[0]) % P
    return x, (m * (a[0] - x) - a[1]) % P


def _fois(k, point=G):
    r = None
    while k:
        if k & 1:
            r = _plus(r, point)
        point, k = _plus(point, point), k >> 1
    return r


def _b64(octets):
    return base64.urlsafe_b64encode(octets).rstrip(b"=").decode()


def signer(cle, message):
    z = int.from_bytes(hashlib.sha256(message).digest())
    while True:
        k = secrets.randbelow(N - 1) + 1
        r = _fois(k)[0] % N
        s = pow(k, -1, N) * (z + r * cle) % N
        if r and s:
            return r.to_bytes(32) + s.to_bytes(32)


def cle_privee(con):
    """Créée une fois, elle prouve aux services de notification que c'est toujours le même serveur."""
    if not (v := reglage(con, "vapid")):
        v = f"{secrets.randbelow(N - 1) + 1:064x}"
        regler(con, "vapid", v)
    return int(v, 16)


def cle_publique(cle):
    x, y = _fois(cle)
    return _b64(b"\x04" + x.to_bytes(32) + y.to_bytes(32))


def verifier_adresse(url):
    if not isinstance(url, str) or len(url) > 1000 or not SERVICES.fullmatch(url):
        raise Erreur("Ce navigateur ne permet pas les notifications.")
    return url


def envoyer(cle, url, contact):
    """Renvoie le code du service : 2xx accepté, 404 ou 410 si le téléphone ne veut plus de notifications, 0 s'il est injoignable."""
    u = urlsplit(url)
    jeton = ".".join(_b64(json.dumps(x, separators=(",", ":")).encode()) for x in (
        {"typ": "JWT", "alg": "ES256"}, {"aud": f"https://{u.netloc}", "exp": int(time.time()) + 12 * 3600, "sub": contact}))
    jeton += "." + _b64(signer(cle, jeton.encode()))
    lien = http.client.HTTPConnection(TEST, timeout=10) if TEST else http.client.HTTPSConnection(u.hostname, timeout=10, context=ssl.create_default_context())
    try:
        lien.request("POST", u.path + ("?" + u.query if u.query else ""), b"", {
            "Authorization": f"vapid t={jeton}, k={cle_publique(cle)}", "TTL": "86400", "Urgency": "normal", "Content-Length": "0"})
        return lien.getresponse().status
    except (OSError, http.client.HTTPException):
        return 0
    finally:
        lien.close()
