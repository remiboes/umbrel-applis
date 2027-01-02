"""Aligne 4 : une grille debout de sept colonnes et six rangées. Chaque colonne est une chaîne, du bas vers le haut, où « 0 » et « 1 » sont les jetons des joueurs."""
from commun import NUL, Erreur, noter

COLS, HAUT, LIMITE = 7, 6, 150  # au-delà de LIMITE coups (possible seulement quand on éjecte), égalité


def options(d):
    m = d.get("manches")
    return {"manches": m if type(m) is int and 1 <= m <= 3 else 1, "ejecter": d.get("ejecter") is True}


def _grille(premier):
    return {"g": [""] * COLS, "tour": premier, "debut": premier, "coups": 0, "der": None, "ligne": None, "pause": None}


def nouvelle(opt, premier):
    """Une manche : le premier qui gagne opt["manches"] petites manches."""
    return {**_grille(premier), "pts": [0, 0], "mini": 1, "n": 0, "evts": [], "fini": None}


def alignes(g, j):
    """Les cases (colonne * 6 + rangée) des alignements de quatre ou plus de j, dans l'ordre de la ligne."""
    def a(c, r):
        return 0 <= c < COLS and 0 <= r < len(g[c]) and g[c][r] == str(j)
    cases = []
    for dc, dr in ((1, 0), (0, 1), (1, 1), (1, -1)):
        for c in range(COLS):
            for r in range(HAUT):
                if a(c, r) and not a(c - dc, r - dr):
                    l = []
                    while a(c + dc * len(l), r + dr * len(l)):
                        l.append((c + dc * len(l)) * HAUT + r + dr * len(l))
                    if len(l) >= 4:
                        cases += [x for x in l if x not in cases]
    return cases


def bloque(g, j, opt):
    """j ne peut ni poser, ni éjecter."""
    return all(len(c) == HAUT for c in g) and not (opt["ejecter"] and any(c[0] == str(j) for c in g))


def jouer(s, j, coup, opt):
    t, c, g = coup.get("t"), coup.get("c"), s["g"]
    if s["fini"] is not None:
        raise Erreur("La manche est finie.", 409)
    if t == "suite":  # la petite manche suivante s'enchaîne toute seule sur les deux téléphones : le second arrive après
        if s["pause"] is None or coup.get("k") != s["mini"]:
            return
        q = s["pause"]
        s.update(_grille(1 - s["debut"] if q == NUL else 1 - q), mini=s["mini"] + 1)  # le perdant commence
        return noter(s, j, "suite")
    if s["pause"] is not None:
        raise Erreur("La suite arrive.", 409)
    if s["tour"] != j:
        raise Erreur("Ce n'est pas ton tour.", 409)
    if t not in ("pose", "sort") or type(c) is not int or not 0 <= c < COLS or (t == "sort" and not opt["ejecter"]):
        raise Erreur("Ce coup n'est pas possible.")
    if t == "pose":
        if len(g[c]) >= HAUT:
            raise Erreur("Cette colonne est pleine.", 409)
        g[c] += str(j)
        s["der"] = [c, len(g[c]) - 1]
    else:
        if g[c][:1] != str(j):
            raise Erreur("Tu ne peux éjecter que ton jeton.", 409)
        g[c] = g[c][1:]
        s["der"] = None
    s["coups"] += 1
    # quand une éjection aligne les deux couleurs d'un coup, celui qui a joué gagne
    gagnant, ligne = next(((x, l) for x in (j, 1 - j) if (l := alignes(g, x))), (None, None))
    if gagnant is None and (bloque(g, 1 - j, opt) or s["coups"] >= LIMITE):
        gagnant = NUL
    if gagnant is None:
        s["tour"] = 1 - j
        return noter(s, j, t, c=c)
    s["ligne"] = ligne
    if gagnant != NUL:
        s["pts"][gagnant] += 1
    if opt["manches"] == 1 or (gagnant != NUL and s["pts"][gagnant] >= opt["manches"]):
        s["fini"] = gagnant
    else:
        s["pause"] = gagnant
    noter(s, j, t, c=c, g=gagnant, l=ligne)


def vue(s, j, opt):
    """Chacun voit ses jetons en « 0 » et ceux de l'autre en « 1 »."""
    a = 1 - j

    def qui(x):
        return "nul" if x == NUL else "moi" if x == j else "autre"
    return {"g": [c if j == 0 else c.translate({48: 49, 49: 48}) for c in s["g"]], "tour": s["tour"] == j and s["fini"] is None and s["pause"] is None,
            "der": s["der"], "ligne": s["ligne"], "pause": None if s["pause"] is None else qui(s["pause"]), "pts": [s["pts"][j], s["pts"][a]], "mini": s["mini"],
            "evts": [{**e, "j": e["j"] == j, **({"g": qui(e["g"])} if "g" in e else {})} for e in s["evts"]]}
