"""Billard à huit boules, table de 1 sur 2. Le téléphone qui tire calcule le trajet des boules, l'autre rejoue le même calcul.
Le serveur applique les règles : groupes, fautes, noire. Boule 0 : la blanche, 1 à 7 : pleines, 8 : la noire, 9 à 15 : rayées."""
import math
import random

from commun import Erreur, noter

R = .036  # rayon d'une boule et plus forte vitesse, les mêmes dans billard.js
VMAX = 10
BLANCHE, TRIANGLE = [.5, 1.5], [.5, .52]
hasard = random.SystemRandom()


def options(d):
    return {}


def groupe(k):
    return "p" if 0 < k < 8 else "r" if k > 8 else ""


def nouvelle(opt, premier):
    pleines, rayees = hasard.sample(range(1, 8), 7), hasard.sample(range(9, 16), 7)
    coins = [pleines.pop(), rayees.pop()]
    hasard.shuffle(coins)
    reste = hasard.sample(pleines + rayees, 12)
    ordre = reste[:4] + [8] + reste[4:9] + [coins[0]] + reste[9:] + [coins[1]]
    billes, n = [list(BLANCHE)] + [None] * 15, 0
    for i in range(5):
        for k in range(i + 1):  # un soupçon de jeu entre les boules : deux casses ne se ressemblent pas
            billes[ordre[n]] = [round(TRIANGLE[0] + (k - i / 2) * R * 2.014 + hasard.uniform(-.0002, .0002), 6), round(TRIANGLE[1] - i * R * 1.746, 6)]
            n += 1
    return {"billes": billes, "groupes": ["", ""], "main": False, "casse": True, "tour": premier, "n": 0, "evts": [], "fini": None}


def _nombres(v, n):
    return isinstance(v, list) and len(v) == n and all(type(x) in (int, float) and math.isfinite(x) for x in v)


def _jet(v):
    """Direction (x, y), vitesse, puis l'endroit où la queue touche la blanche : côté et hauteur, en rayons."""
    return _nombres(v, 5) and abs(v[0] ** 2 + v[1] ** 2 - 1) < .001 and 0 < v[2] <= VMAX and v[3] ** 2 + v[4] ** 2 < .2525


def _libre(billes, x, y, sauf):
    return R <= x <= 1 - R and R <= y <= 2 - R and all(b is None or k == sauf or math.hypot(b[0] - x, b[1] - y) >= 2 * R - 1e-6 for k, b in enumerate(billes))


def _replacer(billes, k, x, y):
    """Remet une boule sur la table, au plus près de sa mouche."""
    for i in range(200):
        for s in (1, -1):
            if _libre(billes, x, y + s * i * .01, k):
                billes[k] = [x, round(y + s * i * .01, 6)]
                return


def jouer(s, j, coup, opt):
    if s["fini"] is not None:
        raise Erreur("La manche est finie.", 409)
    if s["tour"] != j:
        raise Erreur("Ce n'est pas ton tour.", 409)
    jet, fin, entrees, premiere, place = (coup.get(k) for k in ("jet", "fin", "entrees", "premiere", "place"))
    avant = [b and list(b) for b in s["billes"]]
    if place is not None:
        if not s["main"] or not _nombres(place, 2) or not _libre(avant, *place, 0):
            raise Erreur("La blanche ne peut pas aller là.", 409)
        avant[0] = place
    sur = {k for k, b in enumerate(avant) if b}
    if (not _jet(jet) or not isinstance(entrees, list) or any(type(k) is not int for k in entrees) or len(set(entrees)) != len(entrees) or not set(entrees) <= sur
            or not (premiere is None or type(premiere) is int and premiere in sur - {0}) or not isinstance(fin, list) or len(fin) != 16
            or any((b is None) != (k not in sur or k in entrees) for k, b in enumerate(fin))
            or any(b is not None and not (_nombres(b, 2) and -.05 <= b[0] <= 1.05 and -.05 <= b[1] <= 2.05) for b in fin)):
        raise Erreur("Coup illisible.")
    g, a, casse = s["groupes"][j], 1 - j, s["casse"]
    reste = [k for k in sur if groupe(k) == g] if g else []
    if 0 in entrees:
        faute = "blanche"
    elif premiere is None:
        faute = "rien"
    elif casse:
        faute = ""
    else:
        bonne = (groupe(premiere) == g if reste else premiere == 8) if g else premiere != 8
        faute = "" if bonne else "mauvaise"
    billes, tombees = [b and list(b) for b in fin], [k for k in entrees if k not in (0, 8)]
    s["casse"], pris = False, ""
    if 8 in entrees:
        if casse:
            _replacer(billes, 8, *TRIANGLE)
        else:
            s["fini"] = j if g and not reste and not faute else a
    if not g and not casse and not faute and tombees and s["fini"] is None:
        pris = g = groupe(tombees[0])
        s["groupes"][j], s["groupes"][a] = g, "r" if g == "p" else "p"
    encore = not faute and any(not g or groupe(k) == g for k in tombees)
    if billes[0] is None and s["fini"] is None:
        _replacer(billes, 0, *BLANCHE)
    s["billes"], s["main"] = billes, bool(faute)
    if not encore:
        s["tour"] = a
    for e in s["evts"]:
        e.pop("avant", None)  # seul le dernier coup se rejoue
    noter(s, j, "tire", jet=jet, avant=avant, entrees=entrees, faute=faute, pris=pris, encore=encore)


def vue(s, j, opt):
    moi = s["tour"] == j and s["fini"] is None
    return {"billes": s["billes"], "groupes": [s["groupes"][j], s["groupes"][1 - j]], "main": s["main"], "casse": s["casse"], "tour": moi,
            "evts": [{**e, "j": e["j"] == j} for e in s["evts"]]}
