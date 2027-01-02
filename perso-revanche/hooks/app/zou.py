"""Zou : les règles. L'état est un simple dictionnaire ; les joueurs sont 0 et 1."""
import random
import time

from commun import Erreur, noter

COULEURS = "hsml"  # cœur, soleil, lune, feuille
ZINZIN = "EVTKBC"  # échange, coup d'œil, tornade, bisou, bouclier, cadeau
REGLES = {"cumul": True, "oubli": True}
hasard = random.SystemRandom()
SURSIS = 4.5  # secondes laissées pour dire « Zou ! » ou « Contre ! » avant une pioche automatique
DEBUT = 3.5  # le temps de distribuer


def options(d):
    """Ne garde que des réglages connus."""
    zinzin = d.get("mode") == "zinzin"
    cartes = d.get("cartes") if isinstance(d.get("cartes"), str) else ZINZIN
    cartes = "".join(c for c in ZINZIN if c in cartes) if zinzin else ""
    return {"mode": "zinzin" if cartes else "classique", "cartes": cartes,
            **{k: d[k] if isinstance(d.get(k), bool) else v for k, v in REGLES.items()}}


def _numeroter(s, cartes):
    """Nouveaux numéros, dans un ordre quelconque : un numéro ne dit rien de la carte."""
    for c in cartes:
        s["suite"] += 1
        c["i"] = s["suite"]
    return cartes


def nouvelle(opt, premier):
    jeu = [(k, v) for k in COULEURS for v in ["0", *"123456789" * 2, *"RRRR", "+2", "+2"]]
    jeu += [("j", "J")] * 4 + [("j", "+4")] * 4 + [("f", v) for v in opt["cartes"]] * 4
    hasard.shuffle(jeu)
    s = {"mains": [], "pioche": [], "pile": [], "col": "", "tour": premier, "due": 0, "tiree": None, "dit": [False, False],
         "vues": [[], []], "suite": 0, "n": 0, "evts": [], "fini": None}
    d = _numeroter(s, [{"k": k, "v": v} for k, v in jeu])
    i = next(i for i, c in enumerate(d) if c["v"].isdigit())
    s["pile"] = [d.pop(i)]
    s["col"] = s["pile"][0]["k"]
    s["mains"], s["pioche"] = [d[:7], d[7:14]], d[14:]
    s["sursis"] = time.time() + DEBUT
    return s


def jouable(s, c):
    if s["tiree"] is not None and c["i"] != s["tiree"]:
        return False
    if s["due"]:
        return c["v"] == "B" or (s["opt_cumul"] and c["v"] == "+2")
    return c["k"] in "jf" or c["k"] == s["col"] or c["v"] == s["pile"][-1]["v"]


def _donner(s, j, n):
    """Fait piocher n cartes ; la pile est remélangée quand la pioche est vide."""
    prises = []
    while len(prises) < n:
        if not s["pioche"]:
            s["pioche"], s["pile"] = s["pile"][:-1], s["pile"][-1:]
            if not s["pioche"]:
                break
            hasard.shuffle(s["pioche"])
            _numeroter(s, s["pioche"])
        prises.append(s["pioche"].pop())
    s["mains"][j] += prises
    if prises:
        s["dit"][j] = False
    return prises


def _prendre(s, j, i):
    c = next((c for c in s["mains"][j] if c["i"] == i), None)
    if c:
        s["mains"][j].remove(c)
        s["vues"][j] = [x for x in s["vues"][j] if x != i]
    return c


def _passer(s, j):
    s["tour"], s["tiree"] = 1 - j, None


def _bloque(s):
    """Celui dont c'est le tour n'a rien à poser : il ne peut que piocher."""
    return s["fini"] is None and s["tiree"] is None and not any(jouable(s, c) for c in s["mains"][s["tour"]])


def _piocher(s, j, auto=False):
    """Pioche une carte, ou toute l'addition. Rend le nombre de cartes prises."""
    n, avant = s["due"] or 1, [len(s["pioche"]), len(s["pile"])]
    force, s["due"] = bool(s["due"]), 0
    prises = _donner(s, j, n)
    if not force and prises and jouable(s, prises[0]):
        s["tiree"] = prises[0]["i"]  # il peut la poser tout de suite, ou la garder
    else:
        _passer(s, j)
    # « ids » et « avant » permettent aux téléphones de montrer plusieurs pioches l'une après l'autre ; un numéro ne dit rien de la carte
    noter(s, j, "pioche", nb=n if force else len(prises), ids=[c["i"] for c in prises], avant=avant, **({"force": True} if force else {}), **({"auto": True} if auto else {}))
    return len(prises)


def _enchainer(s, opt):
    """Quand il n'y a rien à poser, la pioche se fait ici, dans le coup de l'autre : pas besoin que le téléphone soit ouvert.

    Une seule exception : si quelqu'un a une dernière carte sans avoir dit « Zou ! », piocher tout de suite volerait un « Contre ! »
    (le tour reviendrait aussitôt à celui qui a oublié, ou la main du bloqué repasserait à deux). On attend alors SURSIS secondes.
    Un « Zou ! » ou un « Contre ! » met fin à l'attente ; sinon le premier téléphone qui voit le délai passé envoie « auto ».
    C'est l'heure du serveur qui compte, et un « auto » en avance ou en double ne fait rien."""
    vides = 0
    while _bloque(s) and vides < 2:  # deux pioches vides de suite : toutes les cartes sont en main, on n'insiste pas
        if not s["n"] or contrable(s, 0, opt) or contrable(s, 1, opt):
            s["sursis"] = s.get("sursis") or time.time() + SURSIS
            if time.time() < s["sursis"]:
                return
        s["sursis"] = None
        vides = 0 if _piocher(s, s["tour"], auto=True) else vides + 1
    s["sursis"] = None


def _poser(s, j, coup):
    autre, main = 1 - j, s["mains"][j]
    c = next((c for c in main if c["i"] == coup.get("i")), None)
    if not c or not jouable(s, c):
        raise Erreur("Cette carte ne va pas.", 409)
    if c["k"] == "j" and coup.get("col") not in tuple(COULEURS):
        raise Erreur("Choisis une couleur.")
    don = next((x for x in main if x["i"] == coup.get("don") and x is not c), None)
    if c["v"] == "C" and len(main) > 1 and not don:
        raise Erreur("Choisis la carte à offrir.")
    _prendre(s, j, c["i"])
    s["pile"].append(c)
    s["tiree"], s["tour"] = None, autre
    s["col"] = coup["col"] if c["k"] == "j" else s["col"] if c["k"] == "f" else c["k"]
    v, plus = c["v"], {}
    if not s["mains"][j]:
        s["fini"] = j
    elif v == "+2":
        s["due"] += 2
        plus = {"due": s["due"]}
    elif v == "+4":
        _donner(s, autre, 4)
        s["tour"] = j
    elif v in "RK":
        s["tour"] = j
    elif v == "B" and s["due"]:
        plus = {"due": s["due"]}
    elif v == "V":
        s["tour"] = j
        cachees = [x["i"] for x in s["mains"][autre] if x["i"] not in s["vues"][autre]]
        if cachees:
            s["vues"][autre].append(hasard.choice(cachees))
    elif v == "C":
        _prendre(s, j, don["i"])
        s["mains"][autre].append(don)
        s["vues"][autre].append(don["i"])  # celui qui l'a offerte la connaît
        s["dit"][autre] = False
        if not s["mains"][j]:
            s["fini"] = j
    elif v == "E":
        s["mains"].reverse()
        s["vues"], s["dit"] = [[], []], [len(m) == 1 for m in s["mains"]]
    elif v == "T":
        tout = _numeroter(s, hasard.sample(s["mains"][0] + s["mains"][1], len(s["mains"][0] + s["mains"][1])))
        moitie = len(tout) // 2
        s["mains"][autre], s["mains"][j] = tout[:moitie], tout[moitie:]  # s'il y en a une de trop, elle est pour celui qui joue
        s["vues"], s["dit"] = [[], []], [len(m) == 1 for m in s["mains"]]
    noter(s, j, "pose", c=c, **plus)


def jouer(s, j, coup, opt):
    s["opt_cumul"] = opt["cumul"]
    if s["fini"] is not None:
        raise Erreur("La manche est finie.", 409)
    if coup.get("t") != "auto":  # « auto » : le délai est passé, ou une partie d'avant la pioche automatique attendait
        _coup(s, j, coup, opt)
    _enchainer(s, opt)


def _coup(s, j, coup, opt):
    t, autre = coup.get("t"), 1 - j
    if t == "zou":
        if len(s["mains"][j]) > 2 or s["dit"][j] or (len(s["mains"][j]) == 2 and s["tour"] != j):
            raise Erreur("Zou se dit quand il te reste une ou deux cartes.", 409)
        s["dit"][j] = True
        return noter(s, j, "zou")
    if t == "contre":
        if not contrable(s, autre, opt):
            raise Erreur("Trop tard !", 409)
        return noter(s, j, "contre", ids=[c["i"] for c in _donner(s, autre, 2)])
    if s["tour"] != j:
        raise Erreur("Ce n'est pas ton tour.", 409)
    if t == "pose":
        _poser(s, j, coup)
        s["sursis"] = None
    elif t == "pioche" and s["tiree"] is None:  # sans attendre la fin du délai, ou pour encaisser une addition qu'on pourrait renvoyer
        if not s["due"] and not _bloque(s):
            raise Erreur("Tu peux jouer une de tes cartes.", 409)
        _piocher(s, j)
        s["sursis"] = None
    elif t == "passe" and s["tiree"] is not None:
        _passer(s, j)
        noter(s, j, "passe")
    else:
        raise Erreur("Ce coup n'est pas possible.", 409)


def contrable(s, j, opt):
    """Le joueur j a oublié de dire Zou, et l'autre peut encore le contrer."""
    return opt["oubli"] and len(s["mains"][j]) == 1 and not s["dit"][j]


def vue(s, j, opt):
    """Ce que le joueur j a le droit de voir."""
    a, fini = 1 - j, s["fini"] is not None
    s["opt_cumul"] = opt["cumul"]
    auto = max(0, round((s.get("sursis") or 0) - time.time(), 2)) if _bloque(s) else None  # secondes avant la pioche automatique
    return {"auto": auto, "main": [{**c, "ok": s["tour"] == j and not fini and jouable(s, c), "vue": c["i"] in s["vues"][j]} for c in s["mains"][j]],
            "autre": [c if fini or c["i"] in s["vues"][a] else {"i": c["i"]} for c in s["mains"][a]],
            "pile": s["pile"][-3:], "tas": len(s["pile"]), "talon": len(s["pioche"]), "col": s["col"], "tour": s["tour"] == j, "due": s["due"], "tiree": s["tiree"] if s["tour"] == j else None,
            "dit": s["dit"][j], "contre": not fini and contrable(s, a, opt), "danger": not fini and contrable(s, j, opt),
            "evts": [{**e, "j": e["j"] == j} for e in s["evts"]]}
