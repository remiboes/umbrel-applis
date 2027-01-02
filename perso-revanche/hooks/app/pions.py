"""Pions cachés : deux armées de la forêt face à face. Chacun ne voit que le dos des pièces de l'autre, et il faut prendre son drapeau.

Jeu de rangs cachés, de la famille du domaine public née en France en 1909. Le plateau a t × t cases, une case vaut y * t + x ;
le joueur 0 occupe les premières rangées, le joueur 1 les dernières. Une pièce est une liste [identifiant, rang, case, vue, a bougé].
Le rang d'une pièce encore cachée ne sort jamais d'ici : « vue » ne donne à l'autre que sa case et un identifiant tiré au sort au début du jeu,
donc sans rapport avec le rang ni avec l'ordre du placement."""
import secrets

from commun import NUL, Erreur, noter

DRAPEAU, CHOUETTE, LIEVRE, TAUPE, BOMBE = 0, 1, 2, 3, 20  # les rangs 1 à 3 ont un pouvoir ; le plus haut rang est l'ours
# Armées réglées en faisant jouer des milliers de parties entre programmes : la moitié finit en 55 coups sur 8 × 8 et en 105 sur 10 × 10, neuf sur dix avant 80 et 155,
# et celui qui commence gagne une fois sur deux. « eau » : les cases des mares, les mêmes pour les deux joueurs.
PLATEAUX = {
    8: {"rangs": 2, "armee": {DRAPEAU: 1, BOMBE: 2, 1: 1, 2: 2, 3: 2, 4: 1, 5: 1, 6: 1, 7: 1}, "eau": (26, 34, 29, 37)},
    10: {"rangs": 3, "armee": {DRAPEAU: 1, BOMBE: 3, 1: 1, 2: 4, 3: 3, 4: 2, 5: 2, 6: 2, 7: 1, 8: 1, 9: 1}, "eau": (41, 42, 51, 52, 47, 48, 57, 58)},
}
NAVETTE = 3  # une pièce ne fait pas plus de trois trajets d'affilée entre les deux mêmes cases
CALME = 50  # après autant de coups sans un seul combat, la partie s'arrête : le plus de pièces debout gagne, et l'égalité est nulle
DIRS = ((1, 0), (-1, 0), (0, 1), (0, -1))


def options(d):
    return {"terrain": 10 if d.get("terrain") == 10 and type(d["terrain"]) is int else 8, "souvenir": d.get("souvenir") is not False}


def nouvelle(opt, premier):
    return {"t": opt["terrain"], "pieces": [[], []], "pris": [[], []], "prets": [False, False], "tour": premier, "calme": 0, "va": [None, None], "n": 0, "evts": [], "fini": None}


def tourner(s, c, j):
    """Chacun se voit en bas : le joueur 1 compte les cases dans l'autre sens."""
    return s["t"] ** 2 - 1 - c if j else c


def placer(s, j, rangs):
    """rangs : ce qu'il y a sur chacune des cases de mes rangées, ou None."""
    t, r = s["t"], PLATEAUX[s["t"]]
    if s["prets"][j]:
        raise Erreur("Tu es déjà prêt.", 409)
    if not isinstance(rangs, list) or len(rangs) != t * r["rangs"] or any(x is not None and (type(x) is not int or x not in r["armee"]) for x in rangs) \
            or any(rangs.count(x) != n for x, n in r["armee"].items()):
        raise Erreur("Ce placement n'est pas possible.")
    s["pieces"][j] = [[0, x, tourner(s, c, j), 0, 0] for c, x in enumerate(rangs) if x is not None]
    s["prets"][j] = True
    if all(s["prets"]):  # les identifiants sont distribués au hasard, et chaque armée est rangée dans leur ordre
        ids = list(range(10, 10 + sum(map(len, s["pieces"]))))
        secrets.SystemRandom().shuffle(ids)
        for l in s["pieces"]:
            for p in l:
                p[0] = ids.pop()
            l.sort()
        noter(s, s["tour"], "debut")


def cases(s, j, p):
    """Où la pièce p de j peut aller, sans compter la règle de la navette."""
    if p[1] in (DRAPEAU, BOMBE):
        return []
    t, eau, l = s["t"], PLATEAUX[s["t"]]["eau"], []
    miennes, siennes = ({q[2] for q in s["pieces"][k]} for k in (j, 1 - j))
    for dx, dy in DIRS:
        x, y = p[2] % t + dx, p[2] // t + dy
        while 0 <= x < t and 0 <= y < t and (c := y * t + x) not in miennes and c not in eau:
            l.append(c)
            if p[1] != LIEVRE or c in siennes:
                break
            x, y = x + dx, y + dy
    return l


def coups(s, j):
    """Tous les coups permis, {pièce: cases}, et le retour interdit par la navette, (pièce, case) ou None. Si c'était mon seul coup, il est permis."""
    l, v, non = {p[0]: cases(s, j, p) for p in s["pieces"][j]}, s["va"][j], None
    if v and v["n"] >= NAVETTE and v["de"] in l.get(v["i"], []) and sum(map(len, l.values())) > 1:
        non = [v["i"], v["de"]]
        l[v["i"]].remove(v["de"])
    return l, non


def duel(s, a, b):
    """Qui reste debout quand le rang a attaque le rang b : "a", "b" ou "" si les deux tombent."""
    if b == DRAPEAU:
        return "a"
    if b == BOMBE:
        return "a" if a == TAUPE else "b"
    if a == CHOUETTE and b == max(x for x in PLATEAUX[s["t"]]["armee"] if x != BOMBE):
        return "a"
    return "a" if a > b else "b" if b > a else ""


def jouer(s, j, coup, opt):
    if s["fini"] is not None:
        raise Erreur("La manche est finie.", 409)
    if coup.get("t") == "pret":
        return placer(s, j, coup.get("v"))
    i, v, t = coup.get("i"), coup.get("v"), s["t"]
    if coup.get("t") != "pas" or type(i) is not int or type(v) is not int or not 0 <= v < t * t:
        raise Erreur("Ce coup n'est pas possible.")
    if not all(s["prets"]):
        raise Erreur("La partie n'a pas commencé.", 409)
    if s["tour"] != j:
        raise Erreur("Ce n'est pas ton tour.", 409)
    p, v = next((p for p in s["pieces"][j] if p[0] == i), None), tourner(s, v, j)
    if not p or v not in cases(s, j, p):
        raise Erreur("Cette pièce ne peut pas aller là.", 409)
    if v not in coups(s, j)[0][i]:
        raise Erreur("Trois allers-retours, ça suffit : change de case.", 409)
    de, d = p[2], next((q for q in s["pieces"][1 - j] if q[2] == v), None)
    va = s["va"][j]
    s["va"][j] = {"i": i, "de": de, "a": v, "n": va["n"] + 1 if va and va["i"] == i and {va["de"], va["a"]} == {de, v} else 1}
    if abs(v % t - de % t) + abs(v // t - de // t) > 1:
        p[3] = 1  # seul un lièvre court aussi loin : il vient de se trahir
    p[4], detail = 1, {"i": i, "de": de, "a": v}
    if d:
        reste = duel(s, p[1], d[1])
        detail |= {"k": d[0], "ra": p[1], "rd": d[1], "v": reste}
        p[3] = d[3] = 1
        for k, x, perd in ((j, p, reste != "a"), (1 - j, d, reste != "b")):
            if perd:
                s["pieces"][k].remove(x)
                s["pris"][k].append(x[1])
        if reste == "a":
            p[2] = v
        s["calme"] = 0
    else:
        p[2] = v
        s["calme"] += 1
    s["tour"] = 1 - j
    if d and d[1] == DRAPEAU:
        g, fin = j, "drapeau"
    else:
        bloques, fin, g = [not any(coups(s, k)[0].values()) for k in (0, 1)], "bloque", None
        if bloques[1 - j]:
            g = NUL if bloques[j] else j
        elif s["calme"] >= CALME:
            a, b = (len(l) for l in s["pieces"])
            g, fin = NUL if a == b else 0 if a > b else 1, "calme"
    if g is not None:
        s["fini"] = g
        detail |= {"g": g, "fin": fin}
    noter(s, j, "duel" if d else "pas", **detail)


def vue(s, j, opt):
    """Les pièces de l'autre sont rangées par case, et leur rang n'y est que si un combat l'a montré (et si l'on garde la mémoire), ou à la fin."""
    fini, commence = s["fini"] is not None, all(s["prets"])

    def evt(e):
        d = {**e, "j": e["j"] == j, **{k: tourner(s, e[k], j) for k in ("de", "a") if k in e}}
        if "g" in e:
            d["g"] = "nul" if e["g"] == NUL else "moi" if e["g"] == j else "autre"
        return d
    non = coups(s, j)[1] if commence else None
    return {"t": s["t"], "place": not commence, "prets": [s["prets"][j], s["prets"][1 - j]], "tour": not fini and (s["tour"] == j if commence else not s["prets"][j]), "calme": CALME - s["calme"],
            "moi": [{"i": p[0], "c": tourner(s, p[2], j), "r": p[1], **({"vu": 1} if p[3] else {})} for p in sorted(s["pieces"][j], key=lambda p: p[2])],
            "lui": [{"i": p[0], "c": tourner(s, p[2], j), **({"r": p[1]} if fini or p[3] and opt["souvenir"] else {})} for p in sorted(s["pieces"][1 - j], key=lambda p: p[2])] if commence else [],
            "pris": [s["pris"][j], s["pris"][1 - j]], "non": non and [non[0], tourner(s, non[1], j)],
            "evts": [evt(e) for e in s["evts"]]}
