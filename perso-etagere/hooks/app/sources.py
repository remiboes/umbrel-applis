"""Infos et images : TMDB pour les films, Google Books et Open Library pour les livres."""
import html, json, math, os, re, threading, time
import urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from urllib.parse import quote, urlencode

from base import DATA, Erreur, simple

TMDB = os.environ.get("TMDB_URL", "https://api.themoviedb.org/3")
TMDB_IMG = os.environ.get("TMDB_IMG_URL", "https://image.tmdb.org/t/p")
OL = os.environ.get("OL_URL", "https://openlibrary.org")
OL_IMG = os.environ.get("OL_IMG_URL", "https://covers.openlibrary.org")
GB = os.environ.get("GB_URL", "https://www.googleapis.com/books/v1")
GB_IMG = os.environ.get("GB_IMG_URL", "https://books.google.com/books")
AGENT = "Etagere/1.0 (application personnelle)"
OL_CHAMPS = "key,title,author_name,first_publish_year,cover_i,number_of_pages_median,edition_count,editions,editions.title,editions.cover_i"

pool = ThreadPoolExecutor(24)
_memoire, _verrou = {}, threading.Lock()


class Indisponible(Exception):
    pass


def ouvrir(url, entetes=None, limite=3_000_000):
    demande = urllib.request.Request(url, headers={"User-Agent": AGENT, **(entetes or {})})
    try:
        with urllib.request.urlopen(demande, timeout=8) as r:
            corps = r.read(limite + 1)
            if len(corps) > limite:
                raise Indisponible("réponse trop grosse")
            return corps, r.headers.get_content_type()
    except (OSError, ValueError) as err:  # URLError et délais compris ; l'URL peut contenir une clé, on ne la garde pas
        raise Indisponible(getattr(err, "code", type(err).__name__)) from None


def lire(url, entetes=None, duree=3600):
    with _verrou:
        garde = _memoire.get(url)
    if garde and garde[0] > time.time():
        return garde[1]
    try:
        data = json.loads(ouvrir(url, entetes)[0])
    except ValueError:
        raise Indisponible("réponse illisible") from None
    with _verrou:
        if len(_memoire) > 500:
            _memoire.clear()
        _memoire[url] = (time.time() + duree, data)
    return data


def _annee(x):
    m = re.match(r"\d{4}", str(x or ""))
    return int(m[0]) if m else None


# --- Films ---------------------------------------------------------------
def tmdb(cle, chemin, **params):
    if not cle:
        raise Erreur("La recherche de films n'est pas encore configurée.", 503)
    params["language"] = "fr-FR"
    entetes = {}
    if cle.startswith("eyJ"):
        entetes["Authorization"] = "Bearer " + cle
    else:
        params["api_key"] = cle
    return lire(f"{TMDB}{chemin}?{urlencode(params)}", entetes)


def _anime(f):
    """Animation japonaise, film ou série."""
    return f.get("original_language") == "ja" and 16 in (f.get("genre_ids") or [g["id"] for g in f.get("genres") or []])


def _film(f):
    titre, vo = f.get("title") or "", f.get("original_title") or ""
    return {"type": "film", "source": "tmdb", "source_id": str(f["id"]), "titre": titre or vo, "annee": _annee(f.get("release_date")),
            "anime": _anime(f), "createur": vo if simple(vo) != simple(titre) else "", "image": "tmdb" + f["poster_path"] if f.get("poster_path") else ""}


def films(cle, q):
    return [{**_film(f), "votes": f.get("vote_count") or 0, "vo": f.get("original_title") or ""} for f in tmdb(cle, "/search/movie", query=q, include_adult="false").get("results", [])[:20]]


def tendances(cle):
    return [_film(f) for f in tmdb(cle, "/trending/movie/week").get("results", [])[:12]]


def tendances_series(cle):
    return [_serie(f) for f in tmdb(cle, "/trending/tv/week").get("results", [])[:12]]


def _sorties(f):
    """Dates d'un film : cinéma et VOD en France, sinon la première date mondiale."""
    fr = next((p.get("release_dates") or [] for p in (f.get("release_dates") or {}).get("results") or [] if p.get("iso_3166_1") == "FR"), [])
    par = {t: min((d["release_date"][:10] for d in fr if d.get("type") == t and d.get("release_date")), default="") for t in (2, 3, 4)}
    r = {"cinema": par[3] or par[2], "vod": par[4]}
    return r if any(r.values()) else {**r, "monde": f.get("release_date") or ""}


def film(cle, ident):
    f = tmdb(cle, f"/movie/{ident}", append_to_response="credits,recommendations,watch/providers,release_dates")
    o, gens = _film(f), f.get("credits") or {}
    ou = (((f.get("watch/providers") or {}).get("results") or {}).get("FR") or {})
    o["createur"] = ", ".join(c["name"] for c in gens.get("crew", []) if c.get("job") == "Director")[:200]
    o["resume"] = (f.get("overview") or "")[:5000]
    o["infos"] = {"anime": o["anime"], "fond": "tmdbf" + f["backdrop_path"] if f.get("backdrop_path") else "", "vo": f.get("original_title") or "", "duree": f.get("runtime") or 0, "sorties": _sorties(f),
                  "genres": [g["name"] for g in f.get("genres", [])],
                  "acteurs": [c["name"] for c in gens.get("cast", [])[:6]],
                  "ou": [p["provider_name"] for p in ou.get("flatrate", [])[:6]],
                  "proches": [_film(x) for x in (f.get("recommendations") or {}).get("results", [])[:10]]}
    return o


# --- Séries ---------------------------------------------------------------
def _serie(f):
    return {**_film({**f, "title": f.get("name"), "original_title": f.get("original_name"), "release_date": f.get("first_air_date")}), "type": "serie"}


def series(cle, q):
    return [{**_serie(f), "votes": f.get("vote_count") or 0, "vo": f.get("original_name") or ""} for f in tmdb(cle, "/search/tv", query=q, include_adult="false").get("results", [])[:20]]


def tendances_animes(cle):
    f = tmdb(cle, "/discover/tv", with_genres=16, with_original_language="ja", sort_by="popularity.desc", include_adult="false")
    return [_serie(x) for x in f.get("results", [])[:20]]


def _episodes_dates(cle, ident, dernier, suivant):
    """[date, saison, épisode] de la saison en cours de diffusion, du mois passé jusqu'au dernier épisode annoncé."""
    depuis, dates = str(date.today() - timedelta(days=35)), {}
    for e in (dernier, suivant):
        if e.get("season_number") and (e.get("air_date") or "") >= depuis:
            dates[e["season_number"], e["episode_number"]] = e["air_date"]
    for s in sorted({s for s, _ in dates}):
        try:
            for e in tmdb(cle, f"/tv/{ident}/season/{s}").get("episodes") or []:
                if (e.get("air_date") or "") >= depuis and e.get("episode_number"):
                    dates[s, e["episode_number"]] = e["air_date"]
        except Indisponible:
            pass  # il reste au moins le prochain épisode
    return sorted([d, s, n] for (s, n), d in dates.items())[:400]


def serie(cle, ident):
    f = tmdb(cle, f"/tv/{ident}", append_to_response="credits,recommendations,watch/providers")
    o, gens = _serie(f), f.get("credits") or {}
    ou = (((f.get("watch/providers") or {}).get("results") or {}).get("FR") or {})
    dernier = f.get("last_episode_to_air") or {}
    suivant = f.get("next_episode_to_air") or {}
    o["createur"] = ", ".join(c["name"] for c in f.get("created_by") or [])[:200]
    o["resume"] = (f.get("overview") or "")[:5000]
    o["infos"] = {"anime": o["anime"], "fond": "tmdbf" + f["backdrop_path"] if f.get("backdrop_path") else "", "vo": f.get("original_name") or "",
                  "genres": [g["name"] for g in f.get("genres", [])],
                  "acteurs": [c["name"] for c in gens.get("cast", [])[:6]],
                  "ou": [p["provider_name"] for p in ou.get("flatrate", [])[:6]],
                  "saisons": [[s["season_number"], min(s.get("episode_count") or 0, 2000)] for s in f.get("seasons") or []
                              if s.get("season_number") and s.get("episode_count")],  # sans la saison 0, les bonus
                  "dernier": [dernier["season_number"], dernier["episode_number"]] if dernier.get("season_number") else None,
                  "prochain": suivant.get("air_date") or "", "avenir": _episodes_dates(cle, ident, dernier, suivant), "terminee": f.get("status") in ("Ended", "Canceled"),
                  "proches": [_serie(x) for x in (f.get("recommendations") or {}).get("results", [])[:10]]}
    return o


# --- Acteurs et réalisateurs -----------------------------------------------
def personnes(cle, q):
    mots, trouves = simple(q).split(), []
    for p in tmdb(cle, "/search/person", query=q, include_adult="false").get("results", []):
        nom = simple(p.get("name") or "").split()
        votes = max([f.get("vote_count") or 0 for f in p.get("known_for") or []], default=0)
        # Un seul mot : seulement les gens connus, sinon « Dune » ramènerait des inconnus.
        if not mots or not all(any(n.startswith(m) for n in nom) for m in mots) or not p.get("known_for") or len(mots) == 1 and (votes < 500 or mots[0] not in nom):
            continue
        trouves.append({"id": p["id"], "nom": p["name"], "exact": nom == mots, "image": "tmdb" + p["profile_path"] if p.get("profile_path") else "",
                        "metier": {"Directing": "Réalisation", "Acting": "Interprétation", "Writing": "Scénario"}.get(p.get("known_for_department"), "")})
    return trouves[:4]


def filmographie(cle, ident):
    """Films et séries réalisés, créés ou joués : le métier principal d'abord, puis les plus connus."""
    p = tmdb(cle, f"/person/{ident}", append_to_response="combined_credits")
    credits, trouves = p.get("combined_credits") or {}, {}
    def garder(c, role, principal):
        type_ = {"movie": "film", "tv": "serie"}.get(c.get("media_type"))
        if not type_ or type_ == "serie" and {10763, 10767} & set(c.get("genre_ids") or []):  # journaux et talk-shows
            return
        r = trouves.setdefault((type_, c["id"]), {**(_film(c) if type_ == "film" else _serie(c)), "roles": [], "n": (False, 0)})
        r["n"] = max(r["n"], (principal, c.get("vote_count") or 0))
        if role and role not in r["roles"]:
            r["roles"].append(role)
    metier = p.get("known_for_department")
    for c in credits.get("crew") or []:
        if c.get("job") in ("Director", "Creator"):
            garder(c, "Réalisation" if c["job"] == "Director" else "Création", metier != "Acting")
    for c in credits.get("cast") or []:
        role = (c.get("character") or "")[:80]
        if not re.match(r"(self|himself|herself|lui-même|elle-même)\b", role, re.I):
            garder(c, role, metier == "Acting")
    liste = sorted(trouves.values(), key=lambda r: r["n"], reverse=True)[:60]
    return [{**{k: v for k, v in r.items() if k not in ("n", "roles")}, "role": ", ".join(r["roles"][:2])} for r in liste]


# --- Livres --------------------------------------------------------------
def _google(v):
    i = v.get("volumeInfo") or {}
    titre = i.get("title") or ""
    if i.get("subtitle") and len(titre) + len(i["subtitle"]) < 80:
        titre += " : " + i["subtitle"]
    return {"type": "livre", "source": "google", "source_id": v["id"], "titre": titre, "annee": _annee(i.get("publishedDate")),
            "createur": ", ".join(i.get("authors") or [])[:200], "image": f"gb/{v['id']}" if i.get("imageLinks") else ""}


def _ol(d):
    ed = ((d.get("editions") or {}).get("docs") or [{}])[0]
    couv = ed.get("cover_i") or d.get("cover_i")
    return {"type": "livre", "source": "ol", "source_id": d["key"].rpartition("/")[2], "titre": ed.get("title") or d.get("title") or "",
            "annee": d.get("first_publish_year"), "createur": ", ".join(d.get("author_name") or [])[:200],
            "image": f"ol/{couv}" if isinstance(couv, int) and couv > 0 else ""}


def _livres_google(cle, q, **plus):
    if not cle:
        return []
    return [{**_google(v), "avis": (v.get("volumeInfo") or {}).get("ratingsCount") or 0} for v in lire(f"{GB}/volumes?{urlencode({'q': q, 'maxResults': 20, 'printType': 'books', 'country': 'FR', 'key': cle, **plus})}").get("items", [])]


def _livres_ol(q):
    docs = lire(f"{OL}/search.json?{urlencode({'q': q, 'lang': 'fr', 'limit': 15, 'fields': OL_CHAMPS})}").get("docs", [])
    return [{**_ol(d), "editions": d.get("edition_count") or 0, "vo": d.get("title") or ""} for d in docs if d.get("key")]


def livres(cle, q):
    """Google Books suffit quand il répond. Open Library, plus lent, ne sert que de secours : pas de clé, quota dépassé, panne ou aucun résultat."""
    trouves = []
    try:
        trouves = _livres_google(cle, q, langRestrict="fr")
        if cle and len(trouves) < 3:  # livre pas traduit
            trouves += _livres_google(cle, q)
    except Indisponible:
        pass
    if not trouves:
        trouves = _livres_ol(q)
    vus, garde = set(), []
    for l in trouves:
        k = (simple(l["titre"].partition(" : ")[0]), simple(l["createur"].partition(",")[0]))
        if l["titre"] and k not in vus:
            vus.add(k)
            garde.append(l)
    return garde[:20]


def sans_article(t):
    return re.sub(r"^(le|la|les|l|un|une|the|a|an) (?=.)", "", simple(t))


def classer(groupes, q):
    """Classe les résultats : ressemblance du titre, notoriété, puis ordre donné par chaque catalogue."""
    s, mots = sans_article(q), simple(q).split()

    def note(r, rang):
        noms = [sans_article(r["titre"]), sans_article(r.get("vo") or "")]
        tout = f"{simple(r['titre'])} {simple(r.get('vo') or '')} {simple(r['createur'])} {r['annee'] or ''}".split()
        if s in noms:
            texte = 4
        elif any(n.startswith(s + " ") for n in noms):
            texte = 3.2
        elif all(any(t.startswith(m) for t in tout) for m in mots):
            texte = 2.5
        else:
            texte = 0
        connu = math.log10(1 + r.get("votes", 0)) * .7 if r["type"] != "livre" else \
            max(1.5 if r["source"] == "google" else 0, math.log10(1 + max(r.get("editions", 0), r.get("avis", 0))) * 1.2)
        return texte + min(connu, 3) + 1 - rang / 20
    notes = [(note(r, i), -i, r) for g in groupes for i, r in enumerate(g)]
    notes.sort(key=lambda x: x[:2], reverse=True)
    return [{**{k: v for k, v in r.items() if k not in ("votes", "editions", "avis", "vo")}, "score": round(n, 2)} for n, _, r in notes]


def isbn(cle, code):
    for essai in (lambda: _livres_google(cle, "isbn:" + code), lambda: _livres_ol("isbn:" + code)):
        try:
            if r := essai():
                return r[0]
        except Indisponible:
            pass
    return None


def livre(cle, source, ident):
    if source == "google":
        # Sans clé, Google accepte peu de demandes, mais un livre déjà choisi doit rester lisible.
        v = lire(f"{GB}/volumes/{quote(ident, safe='')}" + (f"?key={quote(cle)}" if cle else ""))
        o, i = _google(v), v.get("volumeInfo") or {}
        texte = re.sub(r"<[^>]+>", "", re.sub(r"<(br|/p)[^>]*>", "\n", i.get("description") or ""))
        o["resume"] = html.unescape(texte).strip()[:5000]
        o["infos"] = {"pages": i.get("pageCount") or 0, "editeur": i.get("publisher") or "", "genres": []}
        return o
    docs = lire(f"{OL}/search.json?{urlencode({'q': f'key:/works/{ident}', 'lang': 'fr', 'limit': 1, 'fields': OL_CHAMPS})}").get("docs")
    if not docs:
        raise Indisponible("introuvable")
    o = _ol(docs[0])
    try:
        texte = lire(f"{OL}/works/{ident}.json").get("description") or ""
    except Indisponible:
        texte = ""
    o["resume"] = (texte.get("value", "") if isinstance(texte, dict) else str(texte))[:5000]
    o["infos"] = {"pages": docs[0].get("number_of_pages_median") or 0, "genres": []}
    return o


FORMES = {"tmdb": r"\d{1,10}", "google": r"[\w-]{5,30}", "ol": r"OL\d{1,12}W"}


def reconnaitre(type_, source, ident):
    attendu = {"film": ("tmdb",), "serie": ("tmdb",), "livre": ("google", "ol")}.get(type_, ())
    if source not in attendu or not isinstance(ident, str) or not re.fullmatch(FORMES[source], ident, re.A):
        raise Erreur("Cette œuvre n'est pas reconnue.")


def details(cles, type_, source, ident):
    reconnaitre(type_, source, ident)
    if type_ == "serie":
        return serie(cles["tmdb"], ident)
    return film(cles["tmdb"], ident) if type_ == "film" else livre(cles["google"], source, ident)


# --- Images --------------------------------------------------------------
def _adresses(ref):
    if re.fullmatch(r"tmdb/[\w-]{5,60}\.(jpg|png)", ref, re.A):
        return [f"{TMDB_IMG}/w342/{ref[5:]}"]
    if re.fullmatch(r"tmdb[gf]/[\w-]{5,60}\.(jpg|png)", ref, re.A):  # grande affiche, image de fond
        return [f"{TMDB_IMG}/{'w780' if ref[4] == 'g' else 'w1280'}/{ref[6:]}"]
    if re.fullmatch(r"ol/\d{1,12}", ref, re.A):
        return [f"{OL_IMG}/b/id/{ref[3:]}-L.jpg?default=false"]
    if re.fullmatch(r"gb/[\w-]{5,30}", ref, re.A):
        i = ref[3:]
        return [f"{GB_IMG}/publisher/content/images/frontcover/{i}?fife=w400-h600&source=gbs_api",
                f"{GB_IMG}/content?id={i}&printsec=frontcover&img=1&zoom=1&source=gbs_api"]
    return []


def image(ref):
    """Image et son type, gardés sur le disque : les téléphones ne contactent que ce serveur."""
    adresses = _adresses(ref)
    if not adresses:
        return None
    fichier = DATA / "images" / ref.replace("/", "_")
    corps = fichier.read_bytes() if fichier.is_file() else None
    if corps is None:
        for a in adresses:
            try:
                corps = ouvrir(a)[0]
            except Indisponible:
                continue
            if nature(corps):
                break
            corps = None
        if corps is None:
            return None
        temp = fichier.with_name(f"{fichier.name}.{threading.get_ident()}.tmp")
        temp.write_bytes(corps)
        temp.replace(fichier)
    return corps, nature(corps)


def nature(corps):
    return ("image/jpeg" if corps[:3] == b"\xff\xd8\xff" else "image/png" if corps[:8] == b"\x89PNG\r\n\x1a\n"
            else "image/webp" if corps[:4] == b"RIFF" and corps[8:12] == b"WEBP" else None)


def menage(maximum=4000):
    fichiers = sorted((DATA / "images").iterdir(), key=lambda f: f.stat().st_mtime)
    for f in fichiers[:max(0, len(fichiers) - maximum)]:
        f.unlink(missing_ok=True)
