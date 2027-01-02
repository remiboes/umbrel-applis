"""Duel de mots : le même mot caché pour les deux, cherché en même temps. Le premier qui le trouve gagne le mot.

Classique : six essais chacun, et si personne ne trouve, le mot va à celui qui a le plus de points (voir score).
Essais illimités : on cherche jusqu'à trouver, et si le temps s'écoule, le mot ne va à personne.

Le mot caché et les lettres de l'autre ne quittent jamais le serveur avant la fin du mot : l'autre ne voit que des couleurs.
Les temps sont en millisecondes, à l'heure du serveur. « debut » vaut None tant que les deux téléphones ne sont pas prêts."""
import random
import re
import time
from pathlib import Path

from commun import NUL, Erreur

ICI, hasard = Path(__file__).resolve().parent, random.SystemRandom()
LONGUEURS, ESSAIS, BEAUCOUP = (5, 6, 7), 6, 100  # « illimité » s'arrête à 100 essais, pour garder des parties légères
DUREE, LONGUE, DERNIERS = 180_000, 300_000, 60_000  # le temps pour un mot, en classique et en illimité, puis celui qui reste quand l'un des deux n'a plus d'essai
REVOIR, DEPART, FRAIS = 4_000, 3_200, 15_000  # regarder le mot dévoilé, compte à rebours, et durée de validité d'un « prêt »
ABSENCE = 12_000  # un départ se voit au bout d'une douzaine de secondes : elles sont rendues
SOLUTIONS = {len(x.split()[0]): x.split() for x in (ICI / "mots-solutions.txt").read_text("utf-8").splitlines() if x and x[0] != "#"}


def _valides(n):
    """Les mots acceptés sont à la suite dans un fichier que les téléphones lisent aussi, pour refuser un mot sans attendre."""
    suite = re.search(r"'([a-z]+)'", next((ICI / "static" / "lib").glob(f"mots-{n}-*.js")).read_text("utf-8"))[1]
    return frozenset(suite[i:i + n] for i in range(0, len(suite), n))


VALIDES = {n: _valides(n) for n in LONGUEURS}


def heure():
    return int(time.time() * 1000)


def options(d):
    n, p = d.get("lettres"), d.get("mots")
    return {"lettres": n if type(n) is int and n in LONGUEURS else 5, "mots": p if type(p) is int and p in (2, 3) else 2, "premiere": d.get("premiere") is not False,
            "limite": 2 if type(d.get("limite")) is int and d["limite"] == 2 else 1}


def illimite(opt):
    return opt.get("limite") == 2  # absent des parties d'avant la 0.11, toutes classiques


def nouvelle(opt, premier):
    return {**_mot(opt["lettres"], [], LONGUE if illimite(opt) else DUREE), "k": 1, "points": [0, 0], "fini": None}


def heriter(s, avant):
    """Les mots déjà vus par ces deux joueurs passent d'une partie à la suivante."""
    s.update(_mot(len(s["mot"]), avant.get("vus", []), s["reste"]))


def _mot(n, vus, duree):
    """Un mot tiré au sort, jamais un des 250 derniers."""
    mot = hasard.choice([m for m in SOLUTIONS[n] if m not in vus])
    return {"mot": mot, "vus": (vus + [mot])[-250:], "essais": [[], []], "debut": None, "reste": duree, "atteint": [0, 0], "prets": [0, 0], "pause": None}


def couleurs(essai, mot):
    """Une couleur par lettre : 2 bien placée, 1 ailleurs, 0 absente. Une lettre n'est colorée qu'autant de fois qu'elle est dans le mot."""
    c, libres = [0] * len(mot), []
    for i, (a, b) in enumerate(zip(essai, mot)):
        if a == b:
            c[i] = 2
        else:
            libres.append(b)
    for i, a in enumerate(essai):
        if not c[i] and a in libres:
            c[i] = 1
            libres.remove(a)
    return "".join(map(str, c))


def score(essais, mot, premiere):
    """Les points d'un joueur sur un mot : 2 par place trouvée, 1 par lettre découverte mais pas encore placée, sur tous ses essais.
    Une même lettre compte autant de fois qu'un essai l'a montrée. La première lettre, si elle est donnée, ne vaut rien."""
    places, vues = {0} if premiere else set(), {}
    for e in essais:
        ici = {}
        for i, (a, c) in enumerate(zip(e, couleurs(e, mot))):
            if c != "0":
                ici[a] = ici.get(a, 0) + 1
            if c == "2":
                places.add(i)
        for a, n in ici.items():
            vues[a] = max(vues.get(a, 0), n)
    placees = [mot[i] for i in places]
    return 2 * len(places - ({0} if premiere else set())) + sum(max(0, n - placees.count(a)) for a, n in vues.items())


def _scores(s, opt):
    return [score(x, s["mot"], opt["premiere"]) for x in s["essais"]]


def _sans_trouver(s, t, opt):
    """Plus de temps, ou plus d'essais. À égalité de points, le mot va à celui qui les avait en premier."""
    a, b = _scores(s, opt)
    if illimite(opt) or not a and not b:
        return _finir(s, NUL, t, opt)
    quand = s.get("atteint", [0, 0])
    _finir(s, 0 if a > b or a == b and quand[0] <= quand[1] else 1, t, opt)


def _finir(s, g, t, opt):
    s["pause"], s["debut"] = {"g": g, "t": t, "aussi": 0}, None
    if g != NUL:
        s["points"][g] += 1
        if s["points"][g] >= opt["mots"]:
            s["fini"] = g


def _trop_tard(s, j, m, t):
    """L'autre vient de trouver, et j aussi, un instant après : on garde l'écart pour le dire."""
    p = s["pause"]
    if p and p["g"] == 1 - j and m == s["mot"] and t - p["t"] < 5000:
        p["aussi"] = p["aussi"] or max(1, t - p["t"])


def jouer(s, j, coup, opt):
    t, k, m, h = coup.get("t"), coup.get("k"), coup.get("m"), heure()
    if t not in ("essai", "pret", "gel", "temps") or type(k) is not int:
        raise Erreur("Ce coup n'est pas possible.")
    if t == "essai" and k == s["k"]:
        _trop_tard(s, j, m, h)
    if s["fini"] is not None:
        raise Erreur("Le mot vient d'être trouvé.", 409)
    if k != s["k"]:
        return  # parti juste avant la fin du mot
    if t == "pret":
        return _pret(s, j, h, opt)
    if s["debut"] is None:
        return
    if h >= s["debut"] + s["reste"] + 500:  # le temps est écoulé, avec un peu de marge pour le réseau
        if h > s["debut"] + s["reste"] + 20_000:  # personne n'était là pour le voir : on reprendra à deux
            s.update(debut=None, reste=DERNIERS, prets=[0, 0])
            return
        return _sans_trouver(s, h, opt)
    if t == "gel":  # l'autre est parti : le mot et le temps attendent son retour
        s.update(debut=None, reste=min(s["reste"], max(10_000, s["reste"] - max(0, h - s["debut"]) + ABSENCE)), prets=[0, 0])
    elif t == "essai":
        _essai(s, j, m, h, opt)


def _pret(s, j, h, opt):
    """Le mot commence, ou reprend, quand les deux téléphones sont là. Chacun le redit tant qu'il attend."""
    if s["debut"] is not None:
        return
    s["prets"][j] = h
    if h - s["prets"][1 - j] > FRAIS:
        return
    if s["pause"]:
        h = max(h, s["pause"]["t"] + REVOIR)
        s.update(_mot(len(s["mot"]), s["vus"], LONGUE if illimite(opt) else DUREE), k=s["k"] + 1)
    s.update(debut=h + DEPART, prets=[0, 0])


def _essai(s, j, m, h, opt):
    n, miens, maxi = len(s["mot"]), s["essais"][j], BEAUCOUP if illimite(opt) else ESSAIS
    if h < s["debut"] - 300 or len(miens) >= maxi:
        raise Erreur("Attends un instant.", 409)
    if not isinstance(m, str) or len(m) != n or m not in VALIDES[n]:
        raise Erreur("Ce mot n'est pas dans la liste.", 409)
    if m in miens:
        raise Erreur("Tu as déjà essayé ce mot.", 409)
    avant = score(miens, s["mot"], opt["premiere"])
    miens.append(m)
    if score(miens, s["mot"], opt["premiere"]) > avant:
        quand = s.setdefault("atteint", [0, 0])
        quand[j] = max(h, quand[1 - j] + 1)
    if m == s["mot"]:
        _finir(s, j, h, opt)
    elif len(miens) == maxi:
        if len(s["essais"][1 - j]) == maxi:
            _sans_trouver(s, h, opt)
        else:
            s["reste"] = min(s["reste"], max(0, h - s["debut"]) + DERNIERS)


def vue(s, j, opt):
    a, p, mot, pts = 1 - j, s["pause"], s["mot"], None if illimite(opt) else _scores(s, opt)
    return {"k": s["k"], "essais": [{"m": m, "c": couleurs(m, mot)} for m in s["essais"][j]], "autre": [couleurs(m, mot) for m in s["essais"][a]],
            "premiere": mot[0] if opt["premiere"] and (s["debut"] or p) else "", "points": [s["points"][j], s["points"][a]], "pts": pts and [pts[j], pts[a]],
            "debut": s["debut"], "reste": s["reste"], "h": heure(), "prets": [bool(s["prets"][j]), bool(s["prets"][a])],
            "pause": p and {"g": "nul" if p["g"] == NUL else "moi" if p["g"] == j else "autre", "mot": mot, "mots": s["essais"][a], "trouve": p["g"] != NUL and mot in s["essais"][p["g"]], "aussi": p["aussi"]},
            "tour": s["fini"] is None and (bool(p) or len(s["essais"][j]) < (BEAUCOUP if illimite(opt) else ESSAIS)), "evts": []}
