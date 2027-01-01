{
const form = document.getElementById('connexion'), erreur = document.getElementById('erreur'), bouton = form.querySelector('button');
form.addEventListener('submit', async ev => {
  ev.preventDefault();
  erreur.hidden = true; bouton.disabled = true;
  try {
    const r = await fetch('login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ motdepasse: document.getElementById('motdepasse').value }) });
    if (r.ok) return location.reload();
    erreur.textContent = (await r.json()).erreur;
  } catch { erreur.textContent = 'Serveur injoignable. Vérifie ta connexion.'; }
  erreur.hidden = false; bouton.disabled = false;
});
}
