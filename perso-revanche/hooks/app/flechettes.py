"""Fléchettes : 301 ou 501, trois fléchettes par volée. Le téléphone dit où la fléchette arrive, le serveur compte."""
import math

from commun import NUL, Erreur, noter

SECTEURS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]
CENTRE, BULLE, TRIPLE, DOUBLE = 6.35 / 170, 15.9 / 170, (99 / 170, 107 / 170), (162 / 170, 1)  # rayons d'une vraie cible, le bord du double (170 mm) valant 1 ; les mêmes dans flechettes.js


TOURS = 20  # avec la fin sur un double, qui peut durer : au bout de 20 tours chacun, le plus petit reste gagne


def options(d):
    return {"long": d.get("long") is True, "double": d.get("double") is True}


def nouvelle(opt, premier):
    n = 501 if opt["long"] else 301
    return {"restes": [n, n], "debut": n, "volee": {"j": premier, "f": []}, "tour": premier, "tours": [0, 0], "n": 0, "evts": [], "fini": None}


def valeur(x, y):
    """(secteur, multiplicateur) du point, y vers le bas."""
    r = math.hypot(x, y)
    if r <= BULLE:
        return 25, 2 if r <= CENTRE else 1
    if r > DOUBLE[1]:
        return 0, 0
    n = SECTEURS[round(math.degrees(math.atan2(x, -y)) / 18) % 20]
    return n, 3 if TRIPLE[0] <= r <= TRIPLE[1] else 2 if r >= DOUBLE[0] else 1


def jouer(s, j, coup, opt):
    x, y = coup.get("x"), coup.get("y")
    if s["fini"] is not None:
        raise Erreur("La manche est finie.", 409)
    if s["tour"] != j:
        raise Erreur("Ce n'est pas ton tour.", 409)
    if any(type(v) not in (int, float) or not -3 < v < 3 for v in (x, y)):  # écarte aussi les valeurs non numériques
        raise Erreur("Lancer illisible.")
    if s["volee"]["j"] != j or not s["volee"]["f"] or len(s["volee"]["f"]) == 3 or s["volee"].get("finie"):
        s["volee"], s["debut"] = {"j": j, "f": []}, s["restes"][j]
    n, m = valeur(x, y)
    reste = s["restes"][j] - n * m
    s["volee"]["f"].append({"x": x, "y": y, "s": n, "m": m})
    gagne = reste == 0 and (m == 2 or not opt["double"])
    creve = not gagne and (reste <= 0 or (opt["double"] and reste == 1))
    s["restes"][j] = s["debut"] if creve else reste
    limite = False
    if gagne:
        s["fini"] = j
    elif creve or len(s["volee"]["f"]) == 3:
        s["volee"].update(finie=True, creve=creve)
        s["tour"] = 1 - j
        t = s.setdefault("tours", [0, 0])  # une partie commencée avant la version 0.7.0 n'en a pas
        t[j] += 1
        if opt["double"] and min(t) >= TOURS:
            limite, (a, b) = True, s["restes"]
            s["fini"] = NUL if a == b else int(b < a)
    noter(s, j, "lance", x=x, y=y, s=n, m=m, creve=creve, reste=s["restes"][j], k=len(s["volee"]["f"]), total=s["debut"] - reste if not creve else 0, **({"limite": True} if limite else {}))


def vue(s, j, opt):
    return {"restes": [s["restes"][j], s["restes"][1 - j]], "volee": {**s["volee"], "j": s["volee"]["j"] == j}, "tour": s["tour"] == j and s["fini"] is None,
            **({"tours": min(TOURS, min(s.get("tours", [0, 0])) + 1), "max": TOURS} if opt["double"] else {}),
            "evts": [{**e, "j": e["j"] == j} for e in s["evts"]]}
