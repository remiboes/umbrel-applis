"""Ébauche."""


def options(d):
    return {}


def nouvelle(opt, premier):
    return {"tour": premier, "fini": None, "n": 0, "evts": []}


def jouer(s, j, coup, opt):
    pass


def vue(s, j, opt):
    return {"tour": s["tour"] == j, "evts": []}
