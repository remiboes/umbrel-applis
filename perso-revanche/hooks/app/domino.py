"""Dominos à deux : sept chacun, le reste à la pioche. La chaîne va de gauche à droite, chaque domino tourné comme il est posé."""
import random

from commun import NUL, Erreur, noter

hasard = random.SystemRandom()


def options(d):
    return {"jusqua": d.get("jusqua") is not False}


def nouvelle(opt, premier):
    jeu = [[a, b] for a in range(7) for b in range(a, 7)]
    hasard.shuffle(jeu)
    return {"mains": [jeu[:7], jeu[7:14]], "pioche": jeu[14:], "chaine": [], "debut": 0, "tour": premier, "n": 0, "evts": [], "fini": None}


def cotes(s, d):
    """Les bouts de la chaîne où ce domino va : g, d, ou les deux."""
    if not s["chaine"]:
        return "d"
    return ("g" if s["chaine"][0][0] in d else "") + ("d" if s["chaine"][-1][1] in d else "")


def _suite(s, j):
    """Après un coup de j : au suivant, à moins qu'il soit bloqué sans rien à piocher."""
    if not s["mains"][j]:
        s["fini"] = j
        return
    libre = [bool(s["pioche"]) or any(cotes(s, d) for d in m) for m in s["mains"]]
    if libre[1 - j]:
        s["tour"] = 1 - j
    elif libre[j]:
        s["tour"] = j
        noter(s, 1 - j, "passe")
    else:
        a, b = (sum(map(sum, m)) for m in s["mains"])
        s["fini"] = NUL if a == b else 0 if a < b else 1
        noter(s, j, "bloque")


def jouer(s, j, coup, opt):
    t, main = coup.get("t"), s["mains"][j]
    if s["fini"] is not None:
        raise Erreur("La manche est finie.", 409)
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
        _suite(s, j)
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
            _suite(s, j)
    else:
        raise Erreur("Ce coup n'est pas possible.", 409)


def vue(s, j, opt):
    a, fini = 1 - j, s["fini"] is not None
    moi = s["tour"] == j and not fini
    return {"main": [{"d": d, "c": cotes(s, d) if moi else ""} for d in s["mains"][j]], "autre": s["mains"][a] if fini else len(s["mains"][a]),
            "chaine": s["chaine"], "debut": s["debut"], "pioche": len(s["pioche"]), "tour": moi,
            "points": [sum(map(sum, s["mains"][x])) for x in (j, a)] if fini else None, "evts": [{**e, "j": e["j"] == j} for e in s["evts"]]}
