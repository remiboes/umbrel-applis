"""Bataille navale : les règles, sur une grille de 10 par 10 (case = ligne * 10 + colonne)."""
from commun import Erreur, noter

TAILLES = [5, 4, 3, 3, 2]


def options(d):
    return {"rejoue": d.get("rejoue") is True}


def nouvelle(opt, premier):
    return {"flottes": [None, None], "tirs": [[], []], "tour": premier, "n": 0, "evts": [], "fini": None}


def cases(b):
    return [b["p"] + i * (10 if b["v"] else 1) for i in range(b["n"])]


def _flotte(d):
    if not isinstance(d, list) or len(d) != len(TAILLES):
        raise Erreur("Flotte illisible.")
    flotte, prises = [], set()
    for b, n in zip(d, TAILLES):
        p, v = (b.get("p"), b.get("v")) if isinstance(b, dict) else (None, None)
        if type(p) is not int or type(v) is not bool or not 0 <= p < 100 or (p // 10 if v else p % 10) + n > 10:
            raise Erreur("Un bateau dépasse de la grille.")
        flotte.append({"n": n, "p": p, "v": v})
        if prises & set(cases(flotte[-1])):
            raise Erreur("Deux bateaux se chevauchent.")
        prises |= set(cases(flotte[-1]))
    return flotte


def coule(b, tirs):
    return all(c in tirs for c in cases(b))


def jouer(s, j, coup, opt):
    t, autre = coup.get("t"), 1 - j
    if s["fini"] is not None:
        raise Erreur("La manche est finie.", 409)
    if t == "flotte":
        if s["flottes"][j]:
            raise Erreur("Ta flotte est déjà en mer.", 409)
        s["flottes"][j] = _flotte(coup.get("flotte"))
        return noter(s, j, "pret")
    if t != "tir" or not all(s["flottes"]) or s["tour"] != j:
        raise Erreur("Ce n'est pas ton tour.", 409)
    c, tirs = coup.get("c"), s["tirs"][j]
    if type(c) is not int or not 0 <= c < 100 or c in tirs:
        raise Erreur("Cette case est déjà prise.", 409)
    tirs.append(c)
    k = next((k for k, b in enumerate(s["flottes"][autre]) if c in cases(b)), None)
    fond = k is not None and coule(s["flottes"][autre][k], tirs)
    if k is None or not opt["rejoue"]:
        s["tour"] = autre
    if fond and all(coule(b, tirs) for b in s["flottes"][autre]):
        s["fini"] = j
    noter(s, j, "tir", c=c, touche=k is not None, coule=k if fond else None)


def vue(s, j, opt):
    a, fini = 1 - j, s["fini"] is not None
    mienne, sienne = s["flottes"][j], s["flottes"][a]
    occupees = {c for b in sienne or [] for c in cases(b)}
    return {"flotte": mienne, "pret": bool(mienne), "autrePret": bool(sienne), "tour": bool(mienne and sienne) and s["tour"] == j,
            "tirs": [{"c": c, "ok": c in occupees} for c in s["tirs"][j]], "recus": s["tirs"][a],
            "sienne": [{**b, "coule": coule(b, s["tirs"][j])} if fini or coule(b, s["tirs"][j]) else None for b in sienne] if sienne else [None] * 5,
            "evts": [{**e, "j": e["j"] == j} for e in s["evts"]]}
