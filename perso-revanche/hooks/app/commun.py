NUL = 2  # « fini » vaut le numéro du gagnant, ou NUL pour une égalité


class Erreur(Exception):
    """Refus expliqué à l'utilisateur."""
    def __init__(self, message, code=400):
        super().__init__(message)
        self.code = code


def noter(s, j, quoi, /, **details):
    """Journal des derniers évènements : les téléphones s'en servent pour animer ce qui vient de se passer."""
    s["n"] += 1
    s["evts"] = s["evts"][-9:] + [{"n": s["n"], "j": j, "t": quoi, **details}]
