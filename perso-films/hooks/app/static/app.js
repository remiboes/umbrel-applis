{
const $ = id => document.getElementById(id);
const DEMO = Boolean(document.querySelector('meta[name=demo]'));
const LIEUX = { cinema: 'Cinéma', maison: 'Maison', ailleurs: 'Ailleurs' };
const CHAMPS = ['titre', 'annee', 'realisateur', 'vu_le', 'note', 'lieu', 'avis'];
const pareil = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const aujourdhui = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const lireDate = s => new Date(s + 'T12:00:00');
const nombre = n => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

// --- Données -------------------------------------------------------------
async function appel(chemin, methode = 'GET', corps) {
  let r;
  try {
    r = await fetch('api/' + chemin, { method: methode, redirect: 'manual', ...(corps !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) }) });
  } catch { throw new Error('Serveur injoignable. Vérifie ta connexion.'); }
  if (r.type === 'opaqueredirect' || r.status === 401) throw new Error('Ta session a expiré. Recharge la page pour te reconnecter.');
  const d = await r.json().catch(() => null);
  if (!r.ok || d === null) throw new Error(d?.erreur || 'Le serveur a répondu par une erreur.');
  return { d, horsLigne: r.headers.has('X-Hors-Ligne'), publique: r.headers.get('X-Acces') === 'public' };
}
const serveur = {
  lister: () => appel('films'),
  ajouter: async f => (await appel('films', 'POST', f)).d,
  modifier: async (id, f) => (await appel('films/' + id, 'PUT', f)).d,
  supprimer: id => appel('films/' + id, 'DELETE'),
};
// La démo garde tout dans le navigateur.
const demo = (() => {
  const CLE = 'films-vus-demo';
  let liste;
  try { liste = JSON.parse(localStorage.getItem(CLE)); } catch { /* stockage indisponible */ }
  if (!Array.isArray(liste)) liste = window.EXEMPLES || [];
  const garder = () => { try { localStorage.setItem(CLE, JSON.stringify(liste)); } catch { /* idem */ } };
  return {
    lister: async () => ({ d: [...liste] }),
    ajouter: async f => { const n = { ...f, id: Math.max(0, ...liste.map(x => x.id)) + 1 }; liste.push(n); garder(); return n; },
    modifier: async (id, f) => { const n = { ...f, id }; liste = liste.map(x => x.id === id ? n : x); garder(); return n; },
    supprimer: async id => { liste = liste.filter(x => x.id !== id); garder(); },
  };
})();
const api = DEMO ? demo : serveur;

// --- Affichage -----------------------------------------------------------
let films = [], ouvert = null, minuteur, auto = {};

function etat(msg) { $('etat').hidden = !msg; $('etat').textContent = msg || ''; }

async function charger() {
  try {
    const { d, horsLigne, publique } = await api.lister();
    films = d;
    $('deconnexion').hidden = !publique || horsLigne;
    etat(horsLigne ? 'Hors connexion : tu peux consulter ta liste, pas la modifier.' : '');
    afficher();
  } catch (e) { etat(e.message); }
}

function carte(f) {
  const b = el('button', 'film'), a = el('span', 'affiche' + (f.titre.length > 22 || /\S{11}/.test(f.titre) ? ' long' : ''));
  const { svg, encre } = Affiches.dessiner(f.titre);
  b.type = 'button'; b.dataset.id = f.id;
  a.innerHTML = svg; a.style.color = encre;
  a.append(el('b', '', f.titre), el('i', '', [f.realisateur, f.annee].filter(Boolean).join(', ')));
  const l = el('span', 'legende');
  l.append(el('span', '', lireDate(f.vu_le).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...($('tri').value !== 'date' && { year: 'numeric' }) })));
  if (f.note) { const p = el('span', 'pts'); p.style.setProperty('--n', f.note); p.role = 'img'; p.ariaLabel = `${nombre(f.note)} sur 5`; l.append(p); }
  b.append(a, l);
  return b;
}

function rang(titre, liste) {
  const s = el('section'), r = el('div', 'rang');
  if (titre) { const h = el('h2', '', titre); h.append(el('small', '', liste.length > 1 ? `${liste.length} films` : '1 film')); s.append(h); }
  r.append(...liste.map(carte)); s.append(r);
  return s;
}

function vide(titre, texte) {
  const v = el('div', 'vide');
  v.innerHTML = '<svg viewBox="0 0 170 120" aria-hidden="true"><rect x="5" y="5" width="160" height="82" rx="3" fill="#fff1ea"/><path d="M85 120L5 87h160z" fill="#fff1ea" opacity=".18"/><path d="M22 120v-16q0-9 10-9t10 9v16zM62 120v-16q0-9 10-9t10 9v16zM128 120v-16q0-9 10-9t10 9v16z" fill="#8a2a40"/></svg>';
  v.append(el('h2', '', titre), el('p', '', texte));
  return v;
}

function afficher() {
  const an = String(new Date().getFullYear()), cette = films.filter(f => f.vu_le.startsWith(an)), notes = films.filter(f => f.note);
  const pl = n => `${n} film${n > 1 ? 's' : ''}`;
  $('bilan').textContent = films.length ? [pl(films.length) + ' au total', `${cette.length} en ${an}`, notes.length && `moyenne ${nombre(notes.reduce((s, f) => s + f.note, 0) / notes.length)}/5`].filter(Boolean).join(', ') : '';
  const sel = $('filtre-annee'), garde = sel.value, ans = [...new Set(films.map(f => f.vu_le.slice(0, 4)))].sort().reverse();
  sel.replaceChildren(new Option('Années', ''), ...ans.map(a => new Option(a, a)));
  sel.value = ans.includes(garde) ? garde : '';
  $('titres').replaceChildren(...[...new Set(films.map(f => f.titre))].map(t => new Option(t)));

  const q = pareil($('recherche').value), lieu = $('filtre-lieu').value, tri = $('tri').value;
  const choix = films.filter(f => (!q || pareil(`${f.titre} ${f.realisateur} ${f.avis} ${f.annee ?? ''}`).includes(q)) && (!sel.value || f.vu_le.startsWith(sel.value)) && (!lieu || f.lieu === lieu));
  const recents = (a, b) => b.vu_le.localeCompare(a.vu_le) || b.id - a.id;
  choix.sort(tri === 'note' ? (a, b) => (b.note || 0) - (a.note || 0) || recents(a, b) : tri === 'titre' ? (a, b) => a.titre.localeCompare(b.titre, 'fr') || recents(a, b) : recents);
  const mur = $('mur');
  if (!films.length) return mur.replaceChildren(vide('La séance peut commencer', 'Ajoute le dernier film que tu as vu. Seul le titre est obligatoire.'));
  if (!choix.length) return mur.replaceChildren(vide('Aucun film trouvé', 'Essaie un autre mot ou retire un filtre.'));
  if (tri !== 'date') return mur.replaceChildren(rang('', choix));
  const mois = Map.groupBy ? Map.groupBy(choix, f => f.vu_le.slice(0, 7)) : choix.reduce((m, f) => { const k = f.vu_le.slice(0, 7); m.set(k, [...(m.get(k) || []), f]); return m; }, new Map());
  mur.replaceChildren(...[...mois].map(([m, l]) => { const t = lireDate(m + '-01').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }); return rang(t[0].toUpperCase() + t.slice(1), l); }));
}

// --- Fiche ---------------------------------------------------------------
const jauge = $('jauge'); jauge.className = 'pts';
function montrerNote() {
  const n = +$('note').value; jauge.style.setProperty('--n', n);
  $('note-texte').textContent = n ? `${nombre(n)} sur 5` : 'aucune';
  $('note').setAttribute('aria-valuetext', $('note-texte').textContent);
}
function montrerDeja() {
  const t = pareil($('titre').value), vus = t ? films.filter(f => f.id !== ouvert?.id && pareil(f.titre) === t).map(f => f.vu_le).sort() : [];
  $('deja').hidden = !vus.length;
  if (vus.length) $('deja').textContent = `Déjà dans ta liste, vu le ${lireDate(vus.at(-1)).toLocaleDateString('fr-FR', { dateStyle: 'long' })}.`;
  return vus.length;
}
function ouvrir(f, modele) {
  ouvert = f || null;
  const v = f || modele || {};
  $('fiche-titre').textContent = f ? 'Modifier le film' : 'Ajouter un film';
  for (const c of ['titre', 'annee', 'realisateur', 'avis']) $(c).value = v[c] ?? '';
  $('vu_le').value = v.vu_le || aujourdhui();
  $('note').value = v.note || 0;
  for (const r of document.getElementsByName('lieu')) r.checked = r.value === v.lieu;
  $('supprimer').hidden = $('revu').hidden = !f;
  $('erreur').hidden = true; auto = {};
  montrerNote(); montrerDeja();
  if (!$('fiche').open) $('fiche').showModal();
  $('formulaire').scrollTop = 0;
  if (!f) $('titre').focus();
}
function erreur(msg, champ) { $('erreur').textContent = msg; $('erreur').hidden = false; if (champ) $(champ).focus(); }
function toast(msg, annuler) {
  clearTimeout(minuteur);
  const t = $('toast'), b = t.querySelector('button');
  t.querySelector('span').textContent = msg; b.hidden = !annuler; b.onclick = () => { t.hidden = true; annuler(); };
  t.hidden = false; minuteur = setTimeout(() => { t.hidden = true; }, annuler ? 8000 : 4000);
}
async function occupe(action) {
  const bs = document.querySelectorAll('.actions button');
  bs.forEach(b => { b.disabled = true; });
  try { await action(); } catch (e) { erreur(e.message); } finally { bs.forEach(b => { b.disabled = false; }); }
}

$('formulaire').addEventListener('submit', ev => {
  ev.preventDefault();
  const annee = $('annee').value.trim();
  const f = { titre: $('titre').value.trim(), annee: annee ? +annee : null, realisateur: $('realisateur').value.trim(), vu_le: $('vu_le').value, note: +$('note').value || null, lieu: document.querySelector('[name=lieu]:checked')?.value || '', avis: $('avis').value.trim() };
  if (!f.titre) return erreur('Il manque le titre du film.', 'titre');
  if (!f.vu_le) return erreur('Indique la date où tu as vu le film.', 'vu_le');
  if (annee && !/^(18[7-9]|19\d|20\d|21\d)\d$/.test(annee)) return erreur("L'année de sortie s'écrit en quatre chiffres, par exemple 1994.", 'annee');
  occupe(async () => {
    const n = ouvert ? await api.modifier(ouvert.id, f) : await api.ajouter(f);
    films = [...films.filter(x => x.id !== n.id), n];
    toast(ouvert ? 'Film modifié' : `« ${n.titre} » ajouté`);
    $('fiche').close(); afficher();
  });
});
$('supprimer').addEventListener('click', () => occupe(async () => {
  const f = ouvert;
  await api.supprimer(f.id);
  films = films.filter(x => x.id !== f.id);
  $('fiche').close(); afficher();
  toast(`« ${f.titre} » supprimé`, async () => {
    try { films = [...films, await api.ajouter(Object.fromEntries(CHAMPS.map(c => [c, f[c]])))]; afficher(); } catch (e) { toast(e.message); }
  });
}));
$('revu').addEventListener('click', () => { const { titre, annee, realisateur } = ouvert; ouvrir(null, { titre, annee, realisateur }); });
$('annuler').addEventListener('click', () => $('fiche').close());
$('formulaire').addEventListener('input', () => { $('erreur').hidden = true; });
$('ajouter').addEventListener('click', () => ouvrir());
$('note').addEventListener('input', montrerNote);
$('titre').addEventListener('input', () => {
  // Un titre déjà connu remplit l'année et la réalisation ; on les retire si le titre change.
  const connu = montrerDeja();
  if (ouvert) return;
  const c = connu ? films.find(f => pareil(f.titre) === pareil($('titre').value)) : {};
  for (const k of ['annee', 'realisateur']) {
    if ($(k).value && $(k).value !== auto[k]) continue;
    auto[k] = $(k).value = String(c[k] ?? '');
  }
});
$('mur').addEventListener('click', ev => { const b = ev.target.closest('.film'); if (b) ouvrir(films.find(f => f.id === +b.dataset.id)); });
for (const id of ['recherche', 'filtre-annee', 'filtre-lieu', 'tri']) $(id).addEventListener('input', afficher);
$('restaurer').addEventListener('change', async ev => {
  const fichier = ev.target.files[0]; ev.target.value = '';
  if (!fichier) return;
  try {
    let d; try { d = JSON.parse(await fichier.text()); } catch { throw new Error("Ce fichier n'est pas une sauvegarde de Films vus."); }
    const r = (await appel('import', 'POST', d)).d;
    await charger();
    toast(`${r.ajoutes} ajouté(s), ${r.ignores} déjà présent(s)`);
  } catch (e) { toast(e.message); }
});
$('deconnexion').addEventListener('click', async () => {
  try {
    const r = await fetch('logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (!r.ok) throw 0;
    // Efface aussi la copie hors connexion de ta liste.
    if (window.caches) for (const k of await caches.keys()) if (k.startsWith('films-vus-')) await caches.delete(k);
    location.reload();
  } catch { toast('Déconnexion impossible. Vérifie ta connexion.'); }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('fiche').open && !DEMO) charger(); });

if (DEMO) { $('sauvegarde').hidden = true; $('pied').textContent = "Démo avec des films d'exemple. Tes essais restent dans ce navigateur."; }
else if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
charger();
}
