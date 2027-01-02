"""Dominos à deux : sept chacun, le reste à la pioche. La chaîne va de gauche à droite, chaque domino tourné comme il est posé."""
import random

from commun import NUL, Erreur

hasard = random.SystemRandom()
BUTS = (0, 20, 50, 100)


def options(d):
    p = d.get("points")
    return {"jusqua": d.get("jusqua") is not False, "points": p if type(p) is int and p in BUTS else 20}


def nouvelle(opt, premier):
    """Une partie : autant de donnes qu'il faut pour que quelqu'un atteigne le but. Avec un but de 0, une seule donne."""
    return {**_donne(premier), "points": [0, 0], "donne": 1, "pause": None, "n": 0, "evts": [], "fini": None}


def noter(s, j, quoi, /, **details):
    """Le journal des téléphones. Plus long qu'ailleurs : quand les deux piochent un par un, un seul coup peut en écrire une quinzaine."""
    s["n"] += 1
    s["evts"] = s["evts"][-23:] + [{"n": s["n"], "j": j, "t": quoi, **details}]


def _donne(premier):
    jeu = [[a, b] for a in range(7) for b in range(a, 7)]
    hasard.shuffle(jeu)
    return {"mains": [jeu[:7], jeu[7:14]], "pioche": jeu[14:], "chaine": [], "debut": 0, "tour": premier}


def cotes(s, d):
    """Les bouts de la chaîne où ce domino va : g, d, ou les deux."""
    if not s["chaine"]:
        return "d"
    return ("g" if s["chaine"][0][0] in d else "") + ("d" if s["chaine"][-1][1] in d else "")


def _gagner(s, j, opt, suspendre=False):
    """Fin d'une donne : le gagnant marque les points restés dans la main de l'autre. j vaut NUL si personne ne gagne."""
    pts = 0 if j == NUL else sum(map(sum, s["mains"][1 - j]))
    if j != NUL:
        s["points"][j] += pts
    if _au_but(s, j, opt) and not suspendre:
        s["fini"] = j
    else:
        s["pause"] = {"g": j, "pts": pts}


def _au_but(s, j, opt):
    but = opt.get("points", 0)
    return not but or (j != NUL and s["points"][j] >= but)


def _peut(s, j):
    return any(cotes(s, d) for d in s["mains"][j])


def _avancer(s, opt, suspendre=False):
    """Personne ne pioche à la main : tant que celui qui a le tour n'a rien à poser, il pioche, puis passe. On s'arrête quand quelqu'un peut jouer."""
    while not _peut(s, s["tour"]):
        j = s["tour"]
        if s["pioche"]:
            pris = []
            while s["pioche"]:
                pris.append(s["pioche"].pop())
                if cotes(s, pris[-1]) or not opt.get("jusqua", True):
                    break
            s["mains"][j] += pris
            va = bool(cotes(s, pris[-1]))
            noter(s, j, "pioche", nb=len(pris), ds=pris, va=va)
            if not va:
                s["tour"] = 1 - j
        elif _peut(s, 1 - j):
            noter(s, j, "passe")
            s["tour"] = 1 - j
        else:
            a, b = (sum(map(sum, m)) for m in s["mains"])
            noter(s, j, "bloque")
            return _gagner(s, NUL if a == b else 0 if a < b else 1, opt, suspendre)


def jouer(s, j, coup, opt):
    _ancienne(s, opt)
    t, main = coup.get("t"), s["mains"][j]
    if s["fini"] is not None:
        raise Erreur("La manche est finie.", 409)
    if t == "donne" and not s["pause"]:
        return  # la donne suivante s'enchaîne toute seule sur les deux téléphones : le second arrive après
    if s["pause"]:
        if t != "donne" or coup.get("k") != s["donne"]:
            raise Erreur("La donne est finie.", 409)
        g = s["pause"]["g"]
        if _au_but(s, g, opt):  # une partie reprise d'une vieille version, et finie en la reprenant
            s.update(pause=None, fini=g)
            return
        # le perdant commence la donne suivante
        s.update(_donne(hasard.randrange(2) if g == NUL else 1 - g), pause=None, donne=s["donne"] + 1)
        return noter(s, j, "donne")
    if t == "pioche":
        return  # un téléphone resté sur l'ancienne version : la pioche se fait toute seule
    if s["tour"] != j:
        raise Erreur("Ce n'est pas ton tour.", 409)
    if t == "pose":
        d, c = coup.get("d"), coup.get("c")
        if d not in main or c not in ("g", "d") or c not in cotes(s, d):
            raise Erreur("Ce domino ne va pas ici.", 409)
        main.remove(d)
        a, b = d
        if not s["chaine"]:
            s["chaine"] = [[a, b]]
        elif c == "g":
            s["chaine"].insert(0, [a, b] if b == s["chaine"][0][0] else [b, a])
            s["debut"] += 1
        else:
            s["chaine"].append([a, b] if a == s["chaine"][-1][1] else [b, a])
        noter(s, j, "pose", d=d, c=c)
        if not main:
            return _gagner(s, j, opt)
        s["tour"] = 1 - j
        _avancer(s, opt)
    else:
        raise Erreur("Ce coup n'est pas possible.", 409)


def _ancienne(s, opt):
    """Partie commencée avant la 0.6, quand une manche valait une seule donne ; ou avant la 0.11, quand on piochait à la main et que quelqu'un attendait de le faire."""
    if "pause" not in s:
        s.update(points=[0, 0], donne=1, pause=None)
        opt.setdefault("points", 0)
    if s["fini"] is None and not s["pause"]:
        _avancer(s, opt, suspendre=True)  # ici, on ne peut que suspendre : la fin d'une partie se compte après un coup


def vue(s, j, opt):
    _ancienne(s, opt)
    a, ouvert = 1 - j, s["fini"] is not None or bool(s["pause"])
    moi, p = s["tour"] == j and not ouvert, s["pause"]
    return {"main": [{"d": d, "c": cotes(s, d) if moi else ""} for d in s["mains"][j]], "autre": s["mains"][a] if ouvert else len(s["mains"][a]),
            "chaine": s["chaine"], "debut": s["debut"], "pioche": len(s["pioche"]), "tour": moi, "donne": s["donne"],
            "points": [s["points"][j], s["points"][a]], "pause": p and {"g": "nul" if p["g"] == NUL else "moi" if p["g"] == j else "autre", "pts": p["pts"]},
            "restes": [sum(map(sum, s["mains"][x])) for x in (j, a)] if ouvert else None, "evts": [{k: v for k, v in e.items() if k != "ds" or e["j"] == j} | {"j": e["j"] == j} for e in s["evts"]]}
