"""Murs : amener son pion de l'autre côté d'un plateau de t × t cases, en posant des murs pour rallonger le chemin de l'autre.

Une case vaut y * t + x. Le joueur 0 part du milieu de la rangée 0 et vise la dernière, le joueur 1 fait l'inverse.
Un mur, long de deux cases, est centré sur un croisement (x, y) de rainures et vaut 2 * (y * (t - 1) + x), plus 1 s'il est debout (le long des y).
Un demi-tour du plateau, pour montrer la partie au joueur 1, s'écrit donc en une soustraction."""
from commun import NUL, Erreur, noter

MURS = {7: 6, 9: 10}  # murs par joueur, selon la taille du plateau
LIMITE = 200  # seule garde contre une partie sans fin : après LIMITE coups, le chemin le plus court gagne, et l'égalité est nulle


def options(d):
    return {"plateau": 7 if d.get("plateau") == 7 and type(d["plateau"]) is int else 9, "distances": d.get("distances") is not False}


def nouvelle(opt, premier):
    t = opt["plateau"]
    return {"t": t, "p": [t // 2, t * t - 1 - t // 2], "m": [[], []], "tour": premier, "coups": 0, "n": 0, "evts": [], "fini": None}


def coupes(t, murs):
    """Les passages fermés, en paires de cases voisines, la plus petite d'abord."""
    f = set()
    for m in murs:
        y, x = divmod(m // 2, t - 1)
        c = y * t + x
        f |= {(c, c + 1), (c + t, c + t + 1)} if m & 1 else {(c, c + t), (c + 1, c + 1 + t)}
    return f


def voisine(t, f, c, d):
    """La case voisine de c dans la direction d = (dx, dy), ou None s'il y a un mur ou le bord."""
    x, y = c % t + d[0], c // t + d[1]
    v = y * t + x
    return v if 0 <= x < t and 0 <= y < t and (min(c, v), max(c, v)) not in f else None


DIRS = ((1, 0), (-1, 0), (0, 1), (0, -1))


def chemin(t, f, c, j):
    """Le nombre de cases jusqu'au but de j par le plus court chemin, sans compter les pions ; None s'il est fermé."""
    but, vues, file = t - 1 if j == 0 else 0, {c: 0}, [c]
    for c in file:
        if c // t == but:
            return vues[c]
        for d in DIRS:
            v = voisine(t, f, c, d)
            if v is not None and v not in vues:
                vues[v] = vues[c] + 1
                file.append(v)
    return None


def pas(s, j):
    """Les cases où le pion de j peut aller. Un pion voisin se saute tout droit ou, si un mur ou le bord l'empêche, en diagonale."""
    t, c, a, f, l = s["t"], s["p"][j], s["p"][1 - j], coupes(s["t"], s["m"][0] + s["m"][1]), []
    for d in DIRS:
        v = voisine(t, f, c, d)
        if v == a:
            v = voisine(t, f, a, d)
            if v is None:
                l += [w for e in ((d[1], d[0]), (-d[1], -d[0])) if (w := voisine(t, f, a, e)) is not None]
        if v is not None:
            l.append(v)
    return l


def refus(s, m):
    """Pourquoi le mur m ne peut pas être posé, ou None."""
    t, l = s["t"], s["m"][0] + s["m"][1]
    if m in l:
        return "Il y a déjà un mur ici."
    if m ^ 1 in l:
        return "Il croise un autre mur."
    y, x = divmod(m // 2, t - 1)
    if m & 1 and (y and m - 2 * (t - 1) in l or m + 2 * (t - 1) in l) or not m & 1 and (x and m - 2 in l or x < t - 2 and m + 2 in l):
        return "Il y a déjà un mur ici."
    f = coupes(t, l + [m])
    if any(chemin(t, f, s["p"][j], j) is None for j in (0, 1)):
        return "Il faut laisser un passage."


def jouer(s, j, coup, opt):
    q, v, t = coup.get("t"), coup.get("v"), s["t"]
    if s["fini"] is not None:
        raise Erreur("La manche est finie.", 409)
    if s["tour"] != j:
        raise Erreur("Ce n'est pas ton tour.", 409)
    if q not in ("pas", "mur") or type(v) is not int or not 0 <= v < (t * t if q == "pas" else 2 * (t - 1) ** 2):
        raise Erreur("Ce coup n'est pas possible.")
    if j:  # le joueur 1 voit le plateau retourné
        v = tourner(t, q, v)
    if q == "pas":
        if v not in pas(s, j):
            raise Erreur("Ton pion ne peut pas aller là.", 409)
        detail = {"de": s["p"][j], "a": v}
        s["p"][j] = v
    else:
        if len(s["m"][j]) >= MURS[t]:
            raise Erreur("Tu n'as plus de murs.", 409)
        if r := refus(s, v):
            raise Erreur(r, 409)
        detail = {"a": v}
        s["m"][j].append(v)
    s["coups"] += 1
    if q == "pas" and v // t == (0 if j else t - 1):
        s["fini"] = j
    elif s["coups"] >= LIMITE:
        f = coupes(t, s["m"][0] + s["m"][1])
        a, b = (chemin(t, f, s["p"][k], k) for k in (0, 1))
        s["fini"] = NUL if a == b else 0 if a < b else 1
    else:
        s["tour"] = 1 - j
    noter(s, j, q, **detail, **({} if s["fini"] is None else {"g": s["fini"]}))


def tourner(t, q, v):
    return t * t - 1 - v if q == "pas" else 2 * (t - 1) ** 2 - 2 - v + 2 * (v & 1)


def vue(s, j, opt):
    """Chacun se voit en bas, qui monte, et vient en premier dans les listes."""
    t, fini = s["t"], s["fini"]

    def v(q, x):
        return tourner(t, q, x) if j else x

    def evt(e):
        d = {**e, "j": e["j"] == j, **{k: v(e["t"], e[k]) for k in ("de", "a") if k in e}}
        if "g" in e:
            d["g"] = "nul" if e["g"] == NUL else "moi" if e["g"] == j else "autre"
        return d
    return {"t": t, "nb": MURS[t], "p": [v("pas", s["p"][k]) for k in (j, 1 - j)], "m": [[v("mur", m) for m in s["m"][k]] for k in (j, 1 - j)],
            "tour": s["tour"] == j and fini is None, "reste": LIMITE - s["coups"], "evts": [evt(e) for e in s["evts"]]}
