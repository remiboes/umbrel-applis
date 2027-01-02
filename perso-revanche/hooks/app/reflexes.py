"""Réflexes : une série de petites épreuves, jouées en même temps sur les deux téléphones avec le même contenu. Le plus rapide, ou le plus précis, marque.

Le réseau ne décide de rien. Chaque téléphone chronomètre lui-même, à partir du moment où son écran montre le signal, et envoie son résultat.
Le serveur tire au sort l'épreuve et sa graine, vérifie que le résultat est possible, attend les deux, puis compare.
Une épreuve où l'un des deux n'a rien pu envoyer (parti, sans réseau, appli cachée) est annulée : personne ne marque, et une autre commence quand les deux sont là.
Les heures sont en millisecondes, à l'heure du serveur. « debut » vaut None tant qu'on attend quelqu'un."""
import random
import time

from commun import NUL, Erreur

hasard = random.SystemRandom()
BUTS = (3, 5, 7)
ANNONCE, DUREE, BILAN = 2_000, 10_000, 3_000  # la carte du titre, le temps d'une épreuve au plus, puis le résultat
MARGE, FRAIS, FAUTE = 3_000, 15_000, 1_000    # marge du réseau, validité d'un « prêt », et prix d'une erreur

# Le but à atteindre, le temps le plus court qu'un humain puisse faire (un « départ » plus rapide est un départ volé), et ce qui précède le chrono.
# « ecart » : pas de course, c'est la distance à la cible qui compte (v est un écart, pas un temps), jusqu'à cette valeur.
EPREUVES = {
    "feu": {"but": 1, "mini": 100}, "taupes": {"but": 6, "mini": 600}, "intrus": {"but": 2, "mini": 350}, "ordre": {"but": 9, "mini": 800}, "forme": {"but": 5, "mini": 600},
    "coupe": {"but": 1, "ecart": 2_500}, "moutons": {"but": 3, "mini": 350}, "fleches": {"but": 8, "mini": 600}, "ballon": {"but": 25, "mini": 800}, "memoire": {"but": 3, "mini": 250, "avant": 1_800},
    "paire": {"but": 1, "mini": 200}, "calcul": {"but": 3, "mini": 400}, "ombre": {"but": 3, "mini": 350}, "vitre": {"but": 100, "mini": 500}, "aveugle": {"but": 1, "ecart": 3_000},
}


def heure():
    return int(time.time() * 1000)


def options(d):
    return {"buts": d["buts"] if type(d.get("buts")) is int and d["buts"] in BUTS else 5}


def nouvelle(opt, premier):
    s = {"k": 0, "sac": [], "points": [0, 0], "fini": None, "avant": None}
    _tirer(s)
    return s


def heriter(s, avant):
    """À la revanche, on continue le même tirage : toutes les épreuves passent avant qu'une seule revienne."""
    if isinstance(avant.get("sac"), list):
        s["sac"] = [x for x in avant["sac"] if x in EPREUVES]
        s["k"] = 0
        _tirer(s)


def _tirer(s, debut=None):
    """L'épreuve suivante : elles sortent d'un sac, qu'on ne remplit qu'une fois vide, et jamais la même deux fois de suite."""
    if not s["sac"]:
        s["sac"] = hasard.sample(list(EPREUVES), len(EPREUVES))
        if s["sac"][-1] == s.get("nom"):
            s["sac"].reverse()
    nom = s["sac"].pop()
    s.update(k=s["k"] + 1, nom=nom, graine=hasard.randrange(1 << 30), delai=hasard.randint(1_300, 4_300) if nom == "feu" else 0,
             debut=debut, prets=[0, 0], res=[None, None], prog=[[0, 0], [0, 0]])


def _depart(s):
    """Le moment où le chrono part, à l'heure du serveur."""
    return s["debut"] + ANNONCE + s["delai"] + EPREUVES[s["nom"]].get("avant", 0)


def _limite(s):
    return _depart(s) + DUREE + MARGE


def jouer(s, j, coup, opt):
    t, k, h = coup.get("t"), coup.get("k"), heure()
    if t not in ("pret", "gel", "temps", "prog", "res") or type(k) is not int:
        raise Erreur("Ce coup n'est pas possible.")
    if s["fini"] is not None or k != s["k"]:
        return  # arrivé après la fin de l'épreuve : il ne change rien
    if t == "pret":
        return _pret(s, j, h)
    if s["debut"] is None:
        return
    if t == "gel" or t == "temps" and h > _limite(s):
        _tirer(s)  # l'un des deux n'est plus là : épreuve annulée, la suivante attend qu'ils soient prêts
    elif t == "prog":
        n, f = coup.get("n"), coup.get("f")
        if type(n) is int and type(f) is int and 0 <= n <= EPREUVES[s["nom"]]["but"] and 0 <= f <= 99 and not s["res"][j] and h > s["debut"] + ANNONCE - MARGE:
            s["prog"][j] = [n, f]
    elif t == "res" and not s["res"][j]:
        s["res"][j] = _valider(s, coup, h)
        if all(s["res"]):
            _comparer(s, h, opt)


def _pret(s, j, h):
    if s["debut"] is not None:
        return
    s["prets"][j] = h
    if h - s["prets"][1 - j] <= FRAIS:
        s["debut"] = h + 700


def _valider(s, coup, h):
    """Un résultat : v, le temps (ou l'écart) mesuré par le téléphone ; f, les erreurs ; n, ce qui est fait ; x, pourquoi c'est raté."""
    e, v, f, n, x = EPREUVES[s["nom"]], coup.get("v"), coup.get("f"), coup.get("n"), coup.get("x")
    if any(type(y) is not int for y in (v, f, n)) or not 0 <= f <= 99 or not 0 <= n <= e["but"] or x not in (None, "tot", "temps", "battu"):
        raise Erreur("Ce résultat n'est pas lisible.")
    passe = h - _depart(s) + 1_200  # le temps écoulé depuis le signal, avec la marge de deux horloges pas tout à fait réglées
    if x == "tot" and s["nom"] == "feu":
        return {"ok": False, "x": "tot", "v": 0, "f": 0, "n": 0}
    if x == "battu" and not (s["res"][0] or s["res"][1]):
        raise Erreur("Ce résultat n'est pas possible.")
    if x:
        return {"ok": False, "x": x if x != "tot" else "temps", "v": 0, "f": f, "n": min(n, e["but"] - 1)}
    if n != e["but"] or passe < 0:
        raise Erreur("Ce résultat n'est pas possible.")
    if "ecart" in e:
        if not 0 <= v <= e["ecart"] or f:
            raise Erreur("Ce résultat n'est pas possible.")
    elif not 0 <= v <= DUREE + 5_000 or v < e["mini"] and s["nom"] == "feu":
        raise Erreur("Ce temps n'est pas possible.")
    else:
        v = max(v, e["mini"])  # un coup de chance trop rapide compte quand même, au temps le plus court possible : le téléphone ne reste jamais bloqué
    return {"ok": True, "x": None, "v": v, "f": f, "n": n}


def total(r):
    return r["v"] + FAUTE * r["f"]


def _comparer(s, h, opt):
    a, b = s["res"]
    if a["ok"] != b["ok"]:
        g = 0 if a["ok"] else 1
    elif not a["ok"] or total(a) == total(b):
        g = NUL  # personne n'a réussi, ou égalité au millième : on en rejoue une autre
    else:
        g = 0 if total(a) < total(b) else 1
    s["avant"] = {"k": s["k"], "nom": s["nom"], "g": g, "res": s["res"], "fin": h}
    if g != NUL:
        s["points"][g] += 1
        if s["points"][g] >= opt["buts"]:
            s["fini"] = g
            return
    _tirer(s, h + BILAN)


def vue(s, j, opt):
    a, p, e = 1 - j, s["avant"], EPREUVES[s["nom"]]
    r, sien = s["res"], s["res"][1 - j]
    # Pendant l'épreuve, on sait seulement où en est l'autre. Son temps sert à une course (on voit qu'il a fini), jamais son écart.
    sien = sien and ({"fini": True} if "ecart" in e or not sien["ok"] else {"fini": True, "total": total(sien)})
    return {"k": s["k"], "nom": s["nom"], "graine": s["graine"] if s["debut"] else None, "delai": s["delai"] if s["debut"] else 0, "debut": s["debut"], "h": heure(),
            "points": [s["points"][j], s["points"][a]], "prets": [bool(s["prets"][j]), bool(s["prets"][a])], "moi": r[j], "lui": sien, "prog": s["prog"][a],
            "avant": p and {"k": p["k"], "nom": p["nom"], "g": "nul" if p["g"] == NUL else "moi" if p["g"] == j else "autre", "moi": p["res"][j], "lui": p["res"][a], "fin": p["fin"]},
            "tour": s["fini"] is None, "evts": []}
