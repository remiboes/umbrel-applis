"""Dominos à deux : sept chacun, le reste à la pioche. La chaîne va de gauche à droite, chaque domino tourné comme il est posé."""
import random

from commun import NUL, Erreur, noter

hasard = random.SystemRandom()
BUTS = (0, 20, 50, 100)


def options(d):
    p = d.get("points")
    return {"jusqua": d.get("jusqua") is not False, "points": p if type(p) is int and p in BUTS else 20}


def nouvelle(opt, premier):
    """Une partie : autant de donnes qu'il faut pour que quelqu'un atteigne le but. Avec un but de 0, une seule donne."""
    return {**_donne(premier), "points": [0, 0], "donne": 1, "pause": None, "n": 0, "evts": [], "fini": None}


def _donne(premier):
    jeu = [[a, b] for a in range(7) for b in range(a, 7)]
    hasard.shuffle(jeu)
    return {"mains": [jeu[:7], jeu[7:14]], "pioche": jeu[14:], "chaine": [], "debut": 0, "tour": premier}


def cotes(s, d):
    """Les bouts de la chaîne où ce domino va : g, d, ou les deux."""
    if not s["chaine"]:
        return "d"
    return ("g" if s["chaine"][0][0] in d else "") + ("d" if s["chaine"][-1][1] in d else "")


def _gagner(s, j, opt):
    """Fin d'une donne : le gagnant marque les points restés dans la main de l'autre. j vaut NUL si personne ne gagne."""
    pts = 0 if j == NUL else sum(map(sum, s["mains"][1 - j]))
    but = opt.get("points", 0)
    if j != NUL:
        s["points"][j] += pts
    if not but or (j != NUL and s["points"][j] >= but):
        s["fini"] = j
    else:
        s["pause"] = {"g": j, "pts": pts}


def _suite(s, j, opt):
    """Après un coup de j : au suivant, à moins qu'il soit bloqué sans rien à piocher."""
    if not s["mains"][j]:
        return _gagner(s, j, opt)
    libre = [bool(s["pioche"]) or any(cotes(s, d) for d in m) for m in s["mains"]]
    if libre[1 - j]:
        s["tour"] = 1 - j
    elif libre[j]:
        s["tour"] = j
        noter(s, 1 - j, "passe")
    else:
        a, b = (sum(map(sum, m)) for m in s["mains"])
        noter(s, j, "bloque")
        _gagner(s, NUL if a == b else 0 if a < b else 1, opt)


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
        g = s["pause"]["g"]  # le perdant commence la donne suivante
        s.update(_donne(hasard.randrange(2) if g == NUL else 1 - g), pause=None, donne=s["donne"] + 1)
        return noter(s, j, "donne")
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
        noter(s, j, "pose", d=d)
        _suite(s, j, opt)
    elif t == "pioche" and s["pioche"]:
        if any(cotes(s, d) for d in main):
            raise Erreur("Tu peux poser un de tes dominos.", 409)
        nb = 0
        while s["pioche"]:
            main.append(s["pioche"].pop())
            nb += 1
            if cotes(s, main[-1]) or not opt["jusqua"]:
                break
        noter(s, j, "pioche", nb=nb)
        if not cotes(s, main[-1]):
            _suite(s, j, opt)
    else:
        raise Erreur("Ce coup n'est pas possible.", 409)


def _ancienne(s, opt):
    """Partie commencée avant la 0.6, quand une manche valait une seule donne."""
    if "pause" not in s:
        s.update(points=[0, 0], donne=1, pause=None)
        opt.setdefault("points", 0)


def vue(s, j, opt):
    _ancienne(s, opt)
    a, ouvert = 1 - j, s["fini"] is not None or bool(s["pause"])
    moi, p = s["tour"] == j and not ouvert, s["pause"]
    return {"main": [{"d": d, "c": cotes(s, d) if moi else ""} for d in s["mains"][j]], "autre": s["mains"][a] if ouvert else len(s["mains"][a]),
            "chaine": s["chaine"], "debut": s["debut"], "pioche": len(s["pioche"]), "tour": moi, "donne": s["donne"],
            "points": [s["points"][j], s["points"][a]], "pause": p and {"g": "nul" if p["g"] == NUL else "moi" if p["g"] == j else "autre", "pts": p["pts"]},
            "restes": [sum(map(sum, s["mains"][x])) for x in (j, a)] if ouvert else None, "evts": [{**e, "j": e["j"] == j} for e in s["evts"]]}
