"""Dés menteurs : chacun cache ses dés, et annonce combien de dés d'une face il y a en tout sous les deux gobelets.

Une annonce (q, f) veut dire « au moins q dés de la face f ». La suivante doit monter : plus de dés, ou autant d'une face plus forte.
Avec les jokers, un 1 compte pour la face annoncée, quelle qu'elle soit ; on n'annonce donc jamais de 1.
Les dés de l'autre ne quittent le serveur qu'une fois révélés, dans l'évènement « menteur »."""
import secrets

from commun import Erreur, noter


def options(d):
    return {"des": 3 if d.get("des") == 3 and type(d["des"]) is int else 5, "jokers": d.get("jokers") is not False}


def lancer(s):
    s["des"] = [[secrets.randbelow(6) + 1 for _ in range(len(l))] for l in s["des"]]
    s["dits"], s["donne"] = [], s["donne"] + 1


def nouvelle(opt, premier):
    s = {"des": [[1] * opt["des"] for _ in (0, 1)], "tour": premier, "dits": [], "donne": 0, "n": 0, "evts": [], "fini": None}
    lancer(s)
    return s


def verifier(s, j, opt, auto=False):
    """j crie « Menteur ! » : on compte, quelqu'un perd un dé, et c'est lui qui commence la donne suivante."""
    _, q, f = s["dits"][-1]
    des = [sorted(l) for l in s["des"]]
    compte = sum(d == f or opt["jokers"] and d == 1 for l in des for d in l)
    perd = j if compte >= q else 1 - j
    s["des"][perd].pop()
    s["tour"] = perd
    if not s["des"][perd]:
        s["fini"] = 1 - perd
    noter(s, j, "menteur", q=q, f=f, des=des, compte=compte, perd=perd, **({"auto": True} if auto else {}), **({} if s["fini"] is None else {"g": s["fini"]}))
    if s["fini"] is None:
        lancer(s)


def jouer(s, j, coup, opt):
    t = coup.get("t")
    if s["fini"] is not None:
        raise Erreur("La manche est finie.", 409)
    if s["tour"] != j:
        raise Erreur("Ce n'est pas ton tour.", 409)
    if t == "menteur":
        if not s["dits"]:
            raise Erreur("Il n'y a encore rien à vérifier.", 409)
        return verifier(s, j, opt)
    q, f, total = coup.get("q"), coup.get("f"), sum(map(len, s["des"]))
    if t != "annonce" or type(q) is not int or type(f) is not int or not 1 <= q <= total or not (2 if opt["jokers"] else 1) <= f <= 6:
        raise Erreur("Cette annonce n'est pas possible.")
    if s["dits"] and (q, f) <= tuple(s["dits"][-1][1:]):
        raise Erreur("Il faut annoncer plus haut.", 409)
    s["dits"].append([j, q, f])
    s["tour"] = 1 - j
    noter(s, j, "annonce", q=q, f=f)
    if (q, f) == (total, 6):  # rien au-dessus : il ne reste qu'à vérifier
        verifier(s, 1 - j, opt, True)


def vue(s, j, opt):
    """Chacun se voit en premier. De l'autre, on ne dit que le nombre de dés."""
    def evt(e):
        d = {**e, "j": e["j"] == j}
        if e["t"] == "menteur":
            d |= {"des": [e["des"][j], e["des"][1 - j]], "perd": e["perd"] == j}
            if "g" in e:
                d["g"] = "moi" if e["g"] == j else "autre"
        return d
    return {"nb": [len(s["des"][j]), len(s["des"][1 - j])], "mes": sorted(s["des"][j]), "dits": [[k == j, q, f] for k, q, f in s["dits"]],
            "donne": s["donne"], "tour": s["tour"] == j and s["fini"] is None, "evts": [evt(e) for e in s["evts"]]}
