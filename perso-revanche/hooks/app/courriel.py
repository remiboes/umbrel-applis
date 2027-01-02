"""Envoi d'e-mails par le serveur SMTP choisi dans les réglages."""
import os, smtplib, ssl
from email.message import EmailMessage
from email.utils import formataddr, formatdate, make_msgid
from html import escape

def envoyer(conf, a, sujet, texte, bouton=None, lien=None):
    m = EmailMessage()
    m["From"] = formataddr(("Revanche", conf["smtp_de"]))
    m["To"], m["Subject"], m["Date"] = a, sujet, formatdate()
    m["Message-ID"] = make_msgid(domain=conf["smtp_de"].rpartition("@")[2])
    m.set_content(texte + (f"\n\n{lien}\n" if lien else "\n"))
    corps = "".join(f'<p style="margin:0 0 16px">{escape(p)}</p>' for p in texte.split("\n\n"))
    if lien:
        corps += (f'<p style="margin:24px 0"><a href="{escape(lien)}" style="background:#f5512b;color:#2e0800;text-decoration:none;'
                  f'font-weight:bold;padding:14px 24px;border-radius:26px;display:inline-block">{escape(bouton)}</a></p>'
                  f'<p style="font-size:13px;color:#5b5f6b">Si le bouton ne marche pas, copie cette adresse :<br>{escape(lien)}</p>')
    m.add_alternative(f'<div style="font:16px/1.5 sans-serif;color:#17181c;max-width:480px;margin:auto;padding:24px">'
                      f'<p style="font-size:24px;font-weight:bold;margin:0 0 20px">Revanche</p>{corps}</div>', subtype="html")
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
