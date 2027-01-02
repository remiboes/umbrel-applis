"""Bowling : le téléphone qui lance calcule la chute des quilles, l'autre rejoue le même calcul. Le serveur tient la feuille de score."""
from commun import NUL, Erreur, noter


def options(d):
    obstacles = d.get("piste") == 2
    return {"courte": d.get("courte") is True, "piste": 2 if obstacles else 1, "mode": "obstacles" if obstacles else ""}


def carreaux(opt):
    return 5 if opt["courte"] else 10


def nouvelle(opt, premier):
    return {"feuilles": [[], []], "debout": list(range(10)), "places": [], "tour": premier, "n": 0, "evts": [], "fini": None}


def fini(c, dernier):
    """Ce carreau est-il terminé ? Le dernier donne droit à un lancer de plus après un strike ou un spare."""
    return len(c) == 3 or (len(c) == 2 and sum(c) < 10) if dernier else len(c) == 2 or sum(c) == 10


def cumuls(f, nb):
    """Le score après chaque carreau, tant qu'il est connu."""
    tous, r, i, t = [q for c in f for q in c], [], 0, 0
    for k, c in enumerate(f):
        if k == nb - 1:
            if not fini(c, True):
                break
            t += sum(c)
        else:
            besoin = 3 if c[0] == 10 or sum(c) == 10 else 2
            if len(tous) < i + besoin:
                break
            t += sum(tous[i:i + besoin])
        r.append(t)
        i += len(c)
    return r


def decalages(l, reste):
    """Les quilles bousculées mais restées debout : numéro, puis décalage de côté et vers le fond, en millimètres."""
    if not isinstance(l, list) or any(not isinstance(q, list) or len(q) != 3 or any(type(v) is not int for v in q) or q[0] not in reste or max(abs(q[1]), abs(q[2])) > 1300 for q in l) or len({q[0] for q in l}) != len(l):
        raise Erreur("Lancer illisible.")
    return l


def jouer(s, j, coup, opt):
    nb, t = carreaux(opt), coup.get("tombees")
    if s["fini"] is not None:
        raise Erreur("La manche est finie.", 409)
    if s["tour"] != j:
        raise Erreur("Ce n'est pas ton tour.", 409)
    jet = [coup.get(k) for k in "xavc"]  # place, angle, vitesse, effet
    if any(type(v) not in (int, float) or not abs(v) < 100 for v in jet) or not isinstance(t, list) or any(type(q) is not int for q in t) or len(set(t)) != len(t) or not set(t) <= set(s["debout"]):
        raise Erreur("Lancer illisible.")
    plus = {}
    if opt.get("piste") == 2:  # où en était l'obstacle mobile quand la boule est partie, en pas de calcul
        phase = coup.get("phase", 0)
        if type(phase) is not int or not 0 <= phase < 10000:
            raise Erreur("Lancer illisible.")
        plus["phase"] = phase
    f, avant, places = s["feuilles"][j], s["debout"], s.get("places", [])
    decales = decalages(coup.get("places", []), set(avant) - set(t))
    if not f or fini(f[-1], len(f) == nb):
        f.append([])
    c, dernier = f[-1], len(f) == nb
    c.append(len(t))
    reste = [q for q in avant if q not in t]
    quoi = "strike" if len(t) == 10 and len(avant) == 10 and (len(c) == 1 or dernier) else "spare" if not reste else "rien" if not t else ""
    s["debout"], s["places"] = reste or list(range(10)), decales
    if fini(c, dernier):
        s["debout"], s["places"] = list(range(10)), []
        s["tour"] = 1 - j
        if all(len(g) == nb and fini(g[-1], True) for g in s["feuilles"]):
            a, b = (cumuls(g, nb)[-1] for g in s["feuilles"])
            s["fini"] = NUL if a == b else 0 if a > b else 1
    if plus:
        plus["rang"] = len(f) - 1  # le tour, donc le parcours
    noter(s, j, "lance", **plus, **dict(zip("xavc", jet)), avant=avant, places=places, tombees=t, quoi=quoi)


def vue(s, j, opt):
    nb = carreaux(opt)
    return {"nb": nb, "obstacles": opt.get("piste") == 2, "feuilles": [s["feuilles"][x] for x in (j, 1 - j)], "cumuls": [cumuls(s["feuilles"][x], nb) for x in (j, 1 - j)], "debout": s["debout"], "places": s.get("places", []),
            "tour": s["tour"] == j and s["fini"] is None, "evts": [{**e, "j": e["j"] == j} for e in s["evts"]]}
