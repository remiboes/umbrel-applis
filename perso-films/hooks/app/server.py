"""Films vus : petit serveur web sans dépendance (Python + SQLite)."""
import csv, hashlib, hmac, io, json, os, re, secrets, sqlite3, threading, time
from contextlib import closing
from datetime import date, datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

STATIC = Path(__file__).resolve().parent / "static"
DATA = Path(os.environ.get("DATA_DIR", "data"))
PORT = int(os.environ.get("PORT", "8080"))
# Second port, pour l'accès depuis Internet : il exige toujours APP_PASSWORD.
PUBLIC_PORT = int(os.environ.get("PUBLIC_PORT", "0"))
PASSWORD = os.environ.get("APP_PASSWORD", "")
COOKIE = "__Secure-films"
SESSION = 180 * 24 * 3600
MAX_BODY = 10 * 1024 * 1024
FIELDS = ("titre", "annee", "realisateur", "vu_le", "note", "lieu", "avis")
LIEUX = ("cinema", "maison", "ailleurs")
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
         ".js": "text/javascript; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml",
         ".woff2": "font/woff2", ".webmanifest": "application/manifest+json"}


class Invalid(Exception):
    """Données refusées ; le message est montré à l'utilisateur."""


def db():
    con = sqlite3.connect(DATA / "films.db", timeout=10)
    con.row_factory = sqlite3.Row
    return con


def init():
    DATA.mkdir(parents=True, exist_ok=True)
    with closing(db()) as con, con:
        con.execute("PRAGMA journal_mode=WAL")
        con.execute("""CREATE TABLE IF NOT EXISTS films(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            titre TEXT NOT NULL, annee INTEGER, realisateur TEXT NOT NULL DEFAULT '',
            vu_le TEXT NOT NULL, note REAL, lieu TEXT NOT NULL DEFAULT '',
            avis TEXT NOT NULL DEFAULT '', cree_le TEXT NOT NULL)""")


def clean(raw):
    if not isinstance(raw, dict):
        raise Invalid("Film illisible.")

    def text(key, limit):
        value = raw.get(key)
        if value is None:
            return ""
        if not isinstance(value, str):
            raise Invalid(f"Le champ « {key} » doit être du texte.")
        if len(value.strip()) > limit:
            raise Invalid(f"Le champ « {key} » est trop long ({limit} caractères maximum).")
        return value.strip()

    def number(key):
        value = raw.get(key)
        if value is None or value == "":
            return None
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise Invalid(f"Le champ « {key} » doit être un nombre.")
        return value

    titre = text("titre", 300)
    if not titre:
        raise Invalid("Il manque le titre du film.")
    annee = number("annee")
    if annee is not None and (not 1870 <= annee <= 2200 or annee != int(annee)):
        raise Invalid("L'année de sortie n'est pas valable.")
    note = number("note")
    if note is not None and (not 0.5 <= note <= 5 or note * 2 != int(note * 2)):
        raise Invalid("La note va de 0,5 à 5, par demi-étoile.")
    vu_le = text("vu_le", 10)
    try:
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", vu_le):
            raise ValueError
        date.fromisoformat(vu_le)
    except ValueError:
        raise Invalid("La date de visionnage n'est pas valable.") from None
    lieu = text("lieu", 20)
    if lieu and lieu not in LIEUX:
        raise Invalid("Le lieu n'est pas reconnu.")
    return {"titre": titre, "annee": None if annee is None else int(annee),
            "realisateur": text("realisateur", 300), "vu_le": vu_le, "note": note,
            "lieu": lieu, "avis": text("avis", 5000)}


def all_films(con):
    return [dict(r) for r in con.execute("SELECT * FROM films ORDER BY vu_le DESC, id DESC")]


def insert(con, film):
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    return con.execute(
        f"INSERT INTO films({','.join(FIELDS)},cree_le) VALUES({','.join('?' * len(FIELDS))},?)",
        [film[f] for f in FIELDS] + [now]).lastrowid


def session_key():
    """Clé de signature des sessions. Supprimer session.key déconnecte tout le monde."""
    path = DATA / "session.key"
    try:
        with open(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as file:
            file.write(secrets.token_hex(32))
    except FileExistsError:
        pass
    key = path.read_text().strip()
    if len(key) < 64:
        raise SystemExit("session.key est abîmé : supprime ce fichier puis relance l'appli.")
    return key.encode() + PASSWORD.encode()


def sign(expires):
    return hmac.new(KEY, str(expires).encode(), hashlib.sha256).hexdigest()


class Handler(BaseHTTPRequestHandler):
    public = False
    server_version = "FilmsVus"
    sys_version = ""
    protocol_version = "HTTP/1.1"
    timeout = 30

    def reply(self, status, body=b"", ctype="application/json; charset=utf-8", **headers):
        if not isinstance(body, bytes):
            body = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        # Une requête par connexion : un corps non lu ne peut pas passer pour la suivante.
        self.send_header("Connection", "close")
        self.send_header("Content-Security-Policy",
                         "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
                         "base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
        for key, value in headers.items():
            self.send_header(key.replace("_", "-"), value)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def body(self, limit=MAX_BODY):
        # Exiger du JSON empêche un autre site d'écrire ici depuis le navigateur.
        if self.headers.get_content_type() != "application/json":
            raise Invalid("Le serveur attend du JSON.")
        try:
            size = int(self.headers.get("Content-Length", ""))
        except ValueError:
            raise Invalid("Requête incomplète.") from None
        if not 0 <= size <= limit:
            raise Invalid("Envoi trop gros (10 Mo maximum).")
        raw = self.rfile.read(size)
        try:
            return json.loads(raw)
        except ValueError:
            raise Invalid("JSON illisible.") from None

    def handle_request(self):
        path = urlsplit(self.path).path
        try:
            if self.public and path in ("/login", "/logout"):
                self.session(path)
            elif self.public and not self.logged_in() and path.startswith("/api/"):
                self.reply(401, {"erreur": "Connexion nécessaire."})
            elif self.public and not self.logged_in() and path in ("", "/", "/index.html"):
                self.reply(401, (STATIC / "login.html").read_bytes(), TYPES[".html"])
            elif path.startswith("/api/"):
                self.api(path)
            elif self.command in ("GET", "HEAD"):
                self.static(path)
            else:
                self.reply(405, {"erreur": "Méthode non autorisée."})
        except Invalid as err:
            self.reply(400, {"erreur": str(err)})
        except sqlite3.Error as err:
            self.log_error("Base de données : %s", err)
            self.reply(500, {"erreur": "La base de données n'a pas répondu."})

    do_GET = do_HEAD = do_POST = do_PUT = do_DELETE = handle_request

    def logged_in(self):
        for part in self.headers.get("Cookie", "").split(";"):
            name, _, value = part.strip().partition("=")
            expires, _, signature = value.partition(".")
            if (name == COOKIE and re.fullmatch(r"[0-9]{1,12}", expires) and re.fullmatch(r"[0-9a-f]{64}", signature)
                    and hmac.compare_digest(signature, sign(expires)) and int(expires) > time.time()):
                return True
        return False

    def session(self, path):
        if self.command != "POST":
            return self.reply(405, {"erreur": "Méthode non autorisée."})
        data = self.body(4096)
        # Pas de Path : le cookie reste limité au chemin de l'appli (par exemple /films).
        flags = "Secure; HttpOnly; SameSite=Lax"
        if path == "/logout":
            return self.reply(200, {"ok": True}, Set_Cookie=f"{COOKIE}=; Max-Age=0; {flags}")
        given = data.get("motdepasse") if isinstance(data, dict) else None
        if not isinstance(given, str) or not hmac.compare_digest(
                given.strip().encode(errors="replace"), PASSWORD.encode()):
            time.sleep(1)
            return self.reply(401, {"erreur": "Mot de passe incorrect."})
        expires = int(time.time()) + SESSION
        self.reply(200, {"ok": True}, Set_Cookie=f"{COOKIE}={expires}.{sign(expires)}; Max-Age={SESSION}; {flags}")

    def api(self, path):
        get = self.command in ("GET", "HEAD")
        item = re.fullmatch(r"/api/films/(\d{1,15})", path)
        with closing(db()) as con, con:
            if path == "/api/health" and get:
                con.execute("SELECT 1 FROM films LIMIT 1")
                return self.reply(200, {"ok": True})
            if path == "/api/films" and get:
                return self.reply(200, all_films(con), X_Acces="public" if self.public else "local")
            if path == "/api/films" and self.command == "POST":
                new_id = insert(con, clean(self.body()))
                row = dict(con.execute("SELECT * FROM films WHERE id=?", (new_id,)).fetchone())
                con.commit()
                return self.reply(201, row)
            if item and self.command == "PUT":
                film = clean(self.body())
                done = con.execute(f"UPDATE films SET {','.join(f + '=?' for f in FIELDS)} WHERE id=?",
                                   [film[f] for f in FIELDS] + [int(item[1])]).rowcount
                if not done:
                    return self.reply(404, {"erreur": "Ce film n'existe plus."})
                row = dict(con.execute("SELECT * FROM films WHERE id=?", (int(item[1]),)).fetchone())
                con.commit()
                return self.reply(200, row)
            if item and self.command == "DELETE":
                con.execute("DELETE FROM films WHERE id=?", (int(item[1]),))
                con.commit()
                return self.reply(200, {"ok": True})
            if path == "/api/import" and self.command == "POST":
                return self.restore(con)
            if path == "/api/export.json" and get:
                body = json.dumps(all_films(con), ensure_ascii=False, indent=1).encode()
                return self.reply(200, body, Content_Disposition=self.filename("json"))
            if path == "/api/export.csv" and get:
                out = io.StringIO()
                writer = csv.writer(out, delimiter=";")
                writer.writerow(FIELDS)
                writer.writerows([f[k] for k in FIELDS] for f in all_films(con))
                return self.reply(200, out.getvalue().encode("utf-8-sig"), "text/csv; charset=utf-8",
                                  Content_Disposition=self.filename("csv"))
        self.reply(404, {"erreur": "Adresse inconnue."})

    def restore(self, con):
        """Ajoute les films d'une sauvegarde, sans recréer ceux déjà présents."""
        rows = self.body()
        if not isinstance(rows, list):
            raise Invalid("Ce fichier n'est pas une sauvegarde de Films vus.")
        films = []
        for i, row in enumerate(rows, 1):
            try:
                films.append(clean(row))
            except Invalid as err:
                raise Invalid(f"Film n° {i} : {err}") from None
        seen = {tuple(f[k] for k in FIELDS) for f in all_films(con)}
        added = 0
        for film in films:
            key = tuple(film[k] for k in FIELDS)
            if key not in seen:
                seen.add(key)
                insert(con, film)
                added += 1
        con.commit()
        self.reply(200, {"ajoutes": added, "ignores": len(films) - added})

    @staticmethod
    def filename(ext):
        return f'attachment; filename="films-vus-{date.today()}.{ext}"'

    def static(self, path):
        file = (STATIC / (path.lstrip("/") or "index.html")).resolve() if "\0" not in path else STATIC
        if not file.is_relative_to(STATIC) or not file.is_file() or file.suffix not in TYPES:
            return self.reply(404, b"Introuvable", "text/plain; charset=utf-8")
        self.reply(200, file.read_bytes(), TYPES[file.suffix])

    def log_request(self, *args):
        pass


class PublicHandler(Handler):
    public = True


if __name__ == "__main__":
    init()
    if PUBLIC_PORT:
        if len(PASSWORD) < 16:
            raise SystemExit("PUBLIC_PORT demande un APP_PASSWORD d'au moins 16 caractères.")
        KEY = session_key()
        threading.Thread(target=ThreadingHTTPServer(("", PUBLIC_PORT), PublicHandler).serve_forever, daemon=True).start()
    print(f"Films vus écoute sur le port {PORT}" + (f", accès public sur {PUBLIC_PORT}" if PUBLIC_PORT else ""), flush=True)
    ThreadingHTTPServer(("", PORT), Handler).serve_forever()
