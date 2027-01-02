"""Mancala (kalah) : six trous et un grenier chacun. Trous 0 à 5 et grenier 6 au joueur 0, 7 à 12 et 13 au joueur 1."""
from commun import NUL, Erreur, noter


def options(d):
    return {"prise": d.get("prise") is not False}


def nouvelle(opt, premier):
    return {"trous": ([4] * 6 + [0]) * 2, "tour": premier, "n": 0, "evts": [], "fini": None}


def jouer(s, j, coup, opt):
    k, t = coup.get("trou"), s["trous"]
    if s["fini"] is not None:
        raise Erreur("La manche est finie.", 409)
    if s["tour"] != j:
        raise Erreur("Ce n'est pas ton tour.", 409)
    if type(k) is not int or not 0 <= k < 6 or not t[j * 7 + k]:
        raise Erreur("Ce trou est vide.", 409)
    c, mien, sien = j * 7 + k, j * 7 + 6, (1 - j) * 7 + 6
    main, t[c] = t[c], 0
    while main:
        c = (c + 1) % 14
        if c != sien:
            t[c] += 1
            main -= 1
    if opt["prise"] and j * 7 <= c < mien and t[c] == 1 and t[12 - c]:
        t[mien] += 1 + t[12 - c]
        t[c] = t[12 - c] = 0
    s["tour"] = j if c == mien else 1 - j
    if not any(t[:6]) or not any(t[7:13]):  # chacun rentre ce qui reste de son côté
        for a in (0, 7):
            t[a + 6] += sum(t[a:a + 6])
            t[a:a + 6] = [0] * 6
        s["fini"] = NUL if t[6] == t[13] else 0 if t[6] > t[13] else 1
    noter(s, j, "seme", trou=k)


def vue(s, j, opt):
    """Chacun voit ses trous de 0 à 5, son grenier en 6, et l'autre ensuite."""
    return {"trous": s["trous"][j * 7:] + s["trous"][:j * 7], "tour": s["tour"] == j and s["fini"] is None, "evts": [{**e, "j": e["j"] == j} for e in s["evts"]]}
