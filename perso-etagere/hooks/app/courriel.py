"""Envoi d'e-mails par le serveur SMTP choisi dans les réglages."""
import os, smtplib, ssl, sys, threading, time
from email.message import EmailMessage
from email.utils import formataddr, formatdate, make_msgid
from html import escape

from base import Erreur, base, reglage

CLES = ("smtp_hote", "smtp_port", "smtp_compte", "smtp_mdp", "smtp_de")


def pret(con):
    return bool(reglage(con, "smtp_hote") and reglage(con, "smtp_de") and reglage(con, "adresse"))


def envoyer(conf, a, sujet, texte, bouton=None, lien=None):
    m = EmailMessage()
    m["From"] = formataddr(("Étagère", conf["smtp_de"]))
    m["To"], m["Subject"], m["Date"] = a, sujet, formatdate()
    m["Message-ID"] = make_msgid(domain=conf["smtp_de"].rpartition("@")[2])
    m.set_content(texte + (f"\n\n{lien}\n" if lien else "\n"))
    corps = "".join(f'<p style="margin:0 0 16px">{escape(p)}</p>' for p in texte.split("\n\n"))
    if lien:
        corps += (f'<p style="margin:24px 0"><a href="{escape(lien)}" style="background:#17181c;color:#fff;text-decoration:none;'
                  f'font-weight:bold;padding:14px 24px;border-radius:26px;display:inline-block">{escape(bouton)}</a></p>'
                  f'<p style="font-size:13px;color:#5b5f6b">Si le bouton ne marche pas, copie cette adresse :<br>{escape(lien)}</p>')
    m.add_alternative(f'<div style="font:16px/1.5 sans-serif;color:#17181c;max-width:480px;margin:auto;padding:24px">'
                      f'<p style="font-size:24px;font-weight:bold;margin:0 0 20px">Étagère</p>{corps}</div>', subtype="html")
    port = int(conf["smtp_port"] or 587)
    ctx = ssl.create_default_context()
    with (smtplib.SMTP_SSL(conf["smtp_hote"], port, timeout=20, context=ctx) if port == 465
          else smtplib.SMTP(conf["smtp_hote"], port, timeout=20)) as s:
        if port != 465 and not os.environ.get("SMTP_SANS_TLS"):  # uniquement pour les tests
            s.starttls(context=ctx)
        if conf["smtp_compte"]:
            s.login(conf["smtp_compte"], conf["smtp_mdp"])
        s.send_message(m)


def expliquer(err):
    """Raison du refus, telle que donnée par le service d'e-mail."""
    if isinstance(err, smtplib.SMTPRecipientsRefused):
        err = next(iter(err.recipients.values()), (0, ""))
        return f"{err[0]} {err[1].decode(errors='replace') if isinstance(err[1], bytes) else err[1]}"[:300]
    if isinstance(err, smtplib.SMTPResponseException):
        t = err.smtp_error
        return f"{err.smtp_code} {t.decode(errors='replace') if isinstance(t, bytes) else t}"[:300]
    return f"Connexion impossible ({type(err).__name__})"


def noter(a, sujet, erreur=""):
    """Journal des derniers envois, pour la personne qui gère l'appli. Jamais le contenu ni les liens."""
    with base() as con:
        con.execute("INSERT INTO envois(quand,a,sujet,erreur) VALUES(?,?,?,?)", (time.time(), a, sujet, erreur))
        con.execute("DELETE FROM envois WHERE id<=(SELECT max(id) FROM envois)-30")


def envoyer_et_noter(conf, a, sujet, *reste):
    """Envoie, note le résultat, et dit si le service a accepté."""
    try:
        envoyer(conf, a, sujet, *reste)
    except (OSError, smtplib.SMTPException, ValueError) as err:
        raison = expliquer(err)
        print("E-mail non envoyé :", raison.partition(" ")[0], file=sys.stderr, flush=True)
        noter(a, sujet, raison)
        return False
    noter(a, sujet)
    return True


def configuration(con):
    return {c: reglage(con, c) for c in CLES}


def envoyer_plus_tard(con, *args):
    """En arrière-plan : la réponse ne révèle pas si l'adresse est connue."""
    threading.Thread(target=envoyer_et_noter, args=(configuration(con), *args), daemon=True).start()


def tester(a):
    with base() as con:
        conf = configuration(con)
    try:
        envoyer(conf, a, "Étagère : l'envoi d'e-mails fonctionne", "Tout est bon, tes inscriptions et mots de passe oubliés peuvent partir par e-mail.")
    except smtplib.SMTPAuthenticationError:
        raise Erreur("Le service d'e-mail refuse l'identifiant ou le mot de passe.") from None
    except (smtplib.SMTPRecipientsRefused, smtplib.SMTPSenderRefused, smtplib.SMTPDataError):
        raise Erreur("Le service d'e-mail refuse l'adresse d'expédition ou de réception.") from None
    except (OSError, smtplib.SMTPException, ValueError):
        raise Erreur("Connexion au service d'e-mail impossible. Vérifie le serveur et le port.") from None
