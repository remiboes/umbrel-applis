'use strict';
// --- Petits outils ----------------------------------------------------------
const $ = s => document.querySelector(s);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const calme = matchMedia('(prefers-reduced-motion: reduce)');
const vibrer = m => { try { navigator.vibrate?.(m); } catch {} };
const ICONES = {
  jouer: '<path d="M7 4.500v15l12-7.500z"/>', duels: '<path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4c0 4 2 5 4 5M16 6h4c0 4-2 5-4 5M12 14v5M8 20h8"/>',
  reglages: '<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>', retour: '<path d="M15 5l-7 7 7 7"/>', melanger: '<path d="M4 7h4l8 10h4M4 17h4l2.500-3M13.500 10L16 7h4M18 4.500L20.500 7 18 9.500M18 14.500l2.500 2.500-2.500 2.500"/>',
};
const ic = n => `<svg class="ic" aria-hidden="true" viewBox="0 0 24 24">${ICONES[n]}</svg>`;
const rond = (nom, qui, la) => `<span class="rond ${qui}" aria-hidden="true">${esc([...(nom || '?')][0].toUpperCase())}${la === undefined ? '' : `<i class="${la ? 'la' : ''}"></i>`}</span>`;
const garder = { lire(c, d) { try { return { ...d, ...JSON.parse(localStorage.getItem(c)) }; } catch { return d; } }, ecrire(c, v) { try { localStorage.setItem(c, JSON.stringify(v)); } catch {} } };

// --- Réseau -----------------------------------------------------------------
let S = null;          // dernier état reçu du serveur
let attente = null;    // mon coup affiché, mais pas encore confirmé
const MOI = Math.random().toString(36).slice(2, 10);
let compteur = 0;

async function api(route, corps) {
  let r;
  try {
    r = await fetch('/api/' + route, corps === undefined ? { signal: AbortSignal.timeout(8000) }
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps), signal: AbortSignal.timeout(8000) });
  } catch { throw Object.assign(new Error('Pas de connexion. Réessaie dans un instant.'), { reseau: true }); }
  const d = await r.json().catch(() => null);
  if (r.ok && d) return d;
  if (r.status === 401 && S?.connecte) { S = null; attente = null; demarrer(); }
  throw Object.assign(new Error(d?.erreur || 'Le serveur ne répond pas.'), { reseau: r.status >= 502 || !d, code: r.status });
}
const pause = ms => new Promise(f => setTimeout(f, ms));

/** Affiche un coup tout de suite, puis l'envoie jusqu'à ce que le serveur l'ait reçu. Il ne peut pas compter deux fois. */
async function jouer(jeu, coup, apercu) {
  const p = S.parties[jeu];
  if (attente || !p) return;
  const a = attente = { n: `${MOI}-${++compteur}` };
  if (apercu) { const q = structuredClone(p); apercu(q); a.vue = q; JEUX[jeu].maj(q); }
  for (let essai = 0; attente === a; essai++) {
    try {
      recevoir(await api('coup', { jeu, id: p.id, n: a.n, coup }));
      break;
    } catch (err) {
      if (attente !== a) return;
      if (err.reseau) { coupure(true); await pause(Math.min(400 * 2 ** essai, 4000)); continue; }
      attente = null;
      if (err.code !== 401) { dire(err.message); await relire(); }
    }
  }
}

function recevoir(v) {
  if (!v.connecte) { S = v; return peindre(); }
  coupure(false);
  if (S?.connecte && v.v < S.v) return;
  if (attente && v.recu !== attente.n) return; // un état d'avant mon coup : le suivant arrive
  attente = null;
  const avant = S;
  S = v;
  if (avant?.connecte) nouveautes(avant, v);
  peindre();
}
const relire = async () => { try { const v = await api('etat'); if (S) S.v = 0; recevoir(v); } catch {} };

let flux = null, dernier = 0, parle = false;
function ecouter() {
  flux?.close();
  parle = false; dernier = Date.now();
  flux = new EventSource('/api/flux');
  flux.onmessage = e => { dernier = Date.now(); parle = true; coupure(false); const d = JSON.parse(e.data); if (!d.ping) recevoir(d); };
}
setInterval(() => {
  if (!S?.connecte || document.hidden) return;
  const silence = Date.now() - dernier;
  if (silence > 21000 || flux?.readyState === 2) ecouter();
  else if (!parle && silence > 4000 || flux?.readyState === 0 && silence > 2500) api('etat').then(recevoir, () => coupure(true)); // le flux ne passe pas : on demande
}, 1500);
setInterval(() => { if (S?.connecte && !document.hidden) api('ici', {}).catch(() => {}); }, 20000);
let sommeil;
document.addEventListener('visibilitychange', () => {
  clearTimeout(sommeil);
  if (!S?.connecte) return;
  if (document.hidden) sommeil = setTimeout(() => { flux?.close(); flux = null; }, 8000);
  else { if (!flux || Date.now() - dernier > 16000) ecouter(); else relire(); veiller(); }
});
addEventListener('online', () => S?.connecte && ecouter());
addEventListener('offline', () => coupure(true));
let minuterie;
function coupure(oui) {
  if (oui) minuterie ??= setTimeout(() => { $('#coupure').hidden = false; }, 1200);
  else { clearTimeout(minuterie); minuterie = undefined; $('#coupure').hidden = true; }
}

// L'écran reste allumé pendant une partie.
let verrouEcran = null;
async function veiller() {
  const oui = route().startsWith('jeu/') && !document.hidden;
  try {
    if (oui && (!verrouEcran || verrouEcran.released)) verrouEcran = await navigator.wakeLock?.request('screen');
    else if (!oui && verrouEcran) { await verrouEcran.release(); verrouEcran = null; }
  } catch {}
}

// --- Messages et bulles -----------------------------------------------------
let tMot;
function dire(t) { const m = $('#mot'); m.textContent = t; m.classList.add('la'); clearTimeout(tMot); tMot = setTimeout(() => m.classList.remove('la'), 2800); }
function bulle(moi, texte) {
  const b = $(moi ? '#jeu .bulle.moi' : '#jeu .bulle.autre');
  if (!b) { if (!moi) dire(`${S.autre} : ${texte}`); return; }
  b.textContent = texte; b.classList.remove('la'); void b.offsetWidth; b.classList.add('la');
  clearTimeout(b.t); b.t = setTimeout(() => b.classList.remove('la'), 2400);
}
function banniere(t) {
  const b = $('#jeu .banniere'); if (!b) return;
  b.textContent = t; b.classList.remove('la'); void b.offsetWidth; b.classList.add('la');
}
const REACTIONS = ['Bien joué', 'Aïe !', 'Même pas mal', 'Dépêche !', 'Pardon…', 'Mouahaha'];
const reactions = () => `<div class="reactions">${REACTIONS.map(t => `<button data-dire="${esc(t)}">${esc(t)}</button>`).join('')}</div>`;
const entete = () => `<header class="entete"><a class="bouton-rond" href="#" aria-label="Retour à l’accueil">${ic('retour')}</a>${rond(S.autre, 'autre', S.present)}<div class="qui"><b>${esc(S.autre)}</b><span class="sous"></span></div><div class="score" aria-label="Score"></div></header>`;
function majEntete(el, p, sous) {
  poserTexte(el.querySelector('.sous'), S.present ? sous : 'Hors ligne');
  el.querySelector('.rond i').className = S.present ? 'la' : '';
  poserTexte(el.querySelector('.score'), `${p.score[0]} à ${p.score[1]}`);
}
const poserTexte = (e, t) => { if (e.textContent !== t) e.textContent = t; };
const fin = () => '<div class="fin" hidden><p class="f1"></p><p class="f2"></p><p class="f3"></p><button data-revanche></button><a href="#">Retour à l’accueil</a></div>';
function majFin(el, p) {
  const f = el.querySelector('.fin');
  if (!p.fini) { f.hidden = true; clearTimeout(f.t); f.t = 0; return; }
  f.classList.toggle('gagne', p.fini === 'moi');
  f.children[0].textContent = p.fini === 'moi' ? 'Bien joué !' : 'Aïe…';
  f.children[1].textContent = p.fini === 'moi' ? 'Tu gagnes la manche' : `${S.autre} gagne la manche`;
  f.children[2].textContent = `${p.score[0]} à ${p.score[1]}`;
  const b = f.children[3];
  b.dataset.revanche = p.jeu;
  b.disabled = p.pret[0];
  b.textContent = p.pret[0] ? `On attend ${S.autre}…` : p.pret[1] ? 'Accepter la revanche' : 'Revanche';
  if (f.hidden && !f.t) f.t = setTimeout(() => { f.hidden = false; }, 1300);
}

// --- Ce qui change entre deux états -----------------------------------------
function nouveautes(a, v) {
  if (v.dit && v.dit.n !== a.dit?.n && !v.dit.j) { bulle(false, v.dit.texte); vibrer(15); }
  if (a.defi?.de && a.defi.id !== v.defi?.id) {
    if (v.parties[a.defi.jeu] && v.parties[a.defi.jeu].id !== a.parties[a.defi.jeu]?.id) { vibrer([30, 40, 30]); location.replace('#jeu/' + a.defi.jeu); }
    else if (!v.defi && !retire) dire(`${v.autre} ne peut pas jouer maintenant.`);
    retire = false;
  }
  if (v.defi && !v.defi.de && v.defi.id !== a.defi?.id) vibrer([60, 60, 60]);
}
let retire = false;

// --- Écrans -----------------------------------------------------------------
const JEUX = {};
const NOMS = { zou: 'Zou', bataille: 'Bataille navale' };
const route = () => decodeURIComponent(location.hash.slice(1));
const nomMode = o => o.mode === 'zinzin' ? 'Zou zinzin' : o.mode ? 'Zou' : 'Bataille navale';
let peint = '', monte = '';

function afficher(html) { if (html !== peint) { const y = scrollY; $('#vue').innerHTML = peint = html; scrollTo(0, y); } }

function peindre() {
  if (!S) return;
  const r = S.connecte ? route() : '', [quoi, lequel] = r.split('/');
  const p = quoi === 'jeu' && S.parties?.[lequel];
  if (quoi === 'jeu' && !p) { location.replace('#'); return; }
  const cle = p ? lequel : '';
  document.body.classList.toggle('enjeu', !!p);
  $('#jeu').hidden = !p; $('#vue').hidden = !!p;
  const onglet = S.connecte && ['', 'duels', 'reglages'].includes(r);
  $('#nav').hidden = !onglet;
  if (monte !== cle) {
    if (monte) JEUX[monte].demonter?.();
    $('#jeu').innerHTML = ''; monte = cle;
    if (cle) { $('#jeu').className = cle; JEUX[cle].monter($('#jeu'), p); }
    veiller();
  }
  $('meta[name=theme-color]').content = p ? JEUX[cle].couleur(p) : S.connecte && !r ? '#f5512b' : matchMedia('(prefers-color-scheme: dark)').matches ? '#121317' : '#ffffff';
  if (p) JEUX[cle].maj(p);
  else if (!S.connecte) porte();
  else {
    if (S.version !== document.documentElement.dataset.v && sessionStorage.v !== S.version) { sessionStorage.v = S.version; location.reload(); return; }
    afficher(quoi === 'duels' ? duels() : quoi === 'reglages' ? reglages() : quoi === 'pre' && JEUX[lequel] && S.autre ? avant(lequel) : accueil());
    if (onglet) {
      const h = [['', 'jouer', 'Jouer'], ['duels', 'duels', 'Duels'], ['reglages', 'reglages', 'Réglages']].map(([h, i, t]) => `<a href="#${h}"${h === r ? ' aria-current="page"' : ''}><span>${ic(i)}</span>${t}</a>`).join('');
      if ($('#nav').innerHTML !== h) $('#nav').innerHTML = h;
    }
  }
  feuilleDefi();
}
addEventListener('hashchange', () => { scrollTo(0, 0); peindre(); });

function total() { return Object.values(S.victoires).reduce((t, v) => [t[0] + v[0], t[1] + v[1]], [0, 0]); }

function accueil() {
  const [a, b] = total(), encours = Object.values(S.parties).filter(p => !p.fini)[0];
  let action;
  if (!S.autre) action = '<button class="gros" data-inviter>Inviter quelqu’un à jouer</button>';
  else if (S.defi?.de) action = `<div class="gros envoye"><span>Défi envoyé à ${esc(S.autre)}</span><button data-retirer>Annuler</button></div>`;
  else if (encours) action = `<a class="gros" href="#jeu/${encours.jeu}">Reprendre ${encours.jeu === 'zou' ? 'Zou' : 'la bataille navale'}, ${encours.score.join(' à ')}</a>`;
  else action = `<a class="gros" href="#pre/zou">Lancer un Zou</a>`;
  return `<section class="face"><h1>Revanche</h1><div class="duo"><div>${rond(S.moi, 'moi')}Toi</div>${S.autre ? `<div>${esc(S.autre)}${rond(S.autre, 'autre', S.present)}</div>` : ''}</div>
<div class="total" aria-label="${a} victoires à ${b}"><span>${a}</span><span>${b}</span></div>${action}</section>
<section class="contenu"><div class="titre"><h2>${S.autre ? `Défier ${esc(S.autre)}` : 'Vos jeux'}</h2>${S.autre ? `<span>${S.present ? 'En ligne' : 'Hors ligne'}</span>` : ''}</div>
<div class="tuiles">${Object.entries(TUILES).map(([k, t]) => {
    const pret = !!NOMS[k], v = S.victoires[k], p = S.parties[k];
    return `<${pret ? `a href="#${p && !p.fini ? 'jeu' : 'pre'}/${k}"` : 'div'} class="tuile${pret ? '' : ' bientot'}" style="grid-column:span ${t.large};--f:${t.fond};--e:${t.encre}"><svg aria-hidden="true" viewBox="0 0 ${t.large === 3 ? 174 : 112} 128" preserveAspectRatio="xMidYMid slice">${t.art}</svg><b>${t.nom}</b><span>${pret ? (v ? v.join(' à ') : 'Nouveau') : 'Bientôt'}</span></${pret ? 'a' : 'div'}>`;
  }).join('')}</div></section>`;
}

function duels() {
  const n = S.serie, quand = t => { const d = new Date(t * 1000), j = new Date(); return d.toDateString() === j.toDateString() ? d.toLocaleTimeString('fr', { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString('fr', { day: 'numeric', month: 'short' }); };
  if (!S.duels.length) return `<section class="contenu page"><h1>Duels</h1><p class="vide">Vos manches apparaîtront ici dès la première partie.</p></section>`;
  return `<section class="contenu page"><h1>Duels</h1><p class="serie ${n > 0 ? 'moi' : 'autre'}"><b>${Math.abs(n)}</b><span>${Math.abs(n) > 1 ? 'victoires d’affilée' : 'dernière victoire'}<br>pour ${n > 0 ? 'toi' : esc(S.autre)}</span></p>
${Object.entries(S.victoires).map(([k, [a, b]]) => `<div class="barre"><div><b>${NOMS[k]}</b><span>${a} à ${b}</span></div><div class="jauge"><i style="width:${100 * a / (a + b)}%"></i></div></div>`).join('')}
<h2>Dernières manches</h2><ul class="liste">${S.duels.map(d => `<li><span class="pion ${d.g ? 'moi' : 'autre'}"></span><span>${d.g ? 'Toi' : esc(S.autre)}</span><span>${d.jeu === 'zou' ? nomMode(d) : NOMS[d.jeu]}</span><time>${quand(d.t)}</time></li>`).join('')}</ul></section>`;
}

function reglages() {
  const push = 'serviceWorker' in navigator && 'PushManager' in window && Notification.permission !== 'denied';
  return `<section class="contenu page"><h1>Réglages</h1>
<form id="nom" class="bloc"><label for="champ-nom">Ton prénom</label><div class="ligne"><input id="champ-nom" name="nom" maxlength="14" autocomplete="given-name" value="${esc(S.moi)}" required><button class="plein">Enregistrer</button></div></form>
<div class="bloc"><b>Notifications</b><p>${push ? `Reçois un message quand ${esc(S.autre || 'l’autre')} te défie et que l’appli est fermée.` : 'Ce téléphone les bloque. Autorise-les dans les réglages du site, dans Chrome.'}</p>${push ? `<button class="plein" data-notif>${abonne ? 'Désactiver sur ce téléphone' : 'Activer sur ce téléphone'}</button>` : ''}</div>
<div class="bloc"><b>${S.autre ? `Accès pour ${esc(S.autre)}` : 'Inviter quelqu’un'}</b><p>Crée un lien à envoyer. Il ne sert qu’une fois, pendant 7 jours.</p><button class="plein" data-inviter>Créer le lien</button></div>
<div class="bloc"><b>Un autre téléphone à toi</b><p>Ouvre ce lien sur l’autre appareil pour y retrouver ton profil.</p><button class="plein" data-inviter="moi">Créer le lien</button></div>
<button class="texte" data-sortir>Se déconnecter de ce téléphone</button></section>`;
}

// Choix avant un défi : gardés sur ce téléphone.
const opts = garder.lire('revanche-options', { mode: 'classique', cartes: 'EVTKBC', cumul: true, jusqua: false, oubli: true, rejoue: false });
let carteVue = 'E';
const EFFETS = {
  E: 'Vous échangez toutes vos cartes. Parfait quand l’autre crie Zou.', V: 'Dévoile une carte de l’autre jusqu’à ce qu’elle soit jouée, puis tu rejoues.', T: 'Vos deux mains sont mélangées, puis repartagées à égalité.',
  K: 'Ton bisou s’affiche en grand chez l’autre, qui passe son tour.', B: 'Renvoie un +2, ou tout le cumul, à l’envoyeur.', C: 'Tu choisis une de tes cartes et tu l’offres à l’autre.',
};
const interrupteur = (cle, t, d) => `<button class="regle" role="switch" aria-checked="${opts[cle]}" data-regle="${cle}"><span><b>${t}</b><small>${d}</small></span><i></i></button>`;
function avant(jeu) {
  const z = opts.mode === 'zinzin', p = S.parties[jeu], la = opts.cartes.includes(carteVue);
  const bas = S.defi?.de && S.defi.jeu === jeu ? `<div class="gros sombre envoye"><span>On attend ${esc(S.autre)}…</span><button data-retirer>Annuler</button></div>${S.present ? '' : `<p class="note">${S.autreNotif ? `${esc(S.autre)} va recevoir une notification.` : `${esc(S.autre)} verra ton défi en ouvrant l’appli.`}</p>`}`
    : `<button class="gros sombre" data-defier="${jeu}">Défier ${esc(S.autre)}</button>${p && !p.fini ? '<p class="note">Votre partie en cours sera remplacée.</p>' : ''}`;
  const tete = `<div class="haut"><a class="bouton-rond" href="#" aria-label="Retour">${ic('retour')}</a><h1>${NOMS[jeu]}</h1></div>`;
  if (jeu === 'bataille') return `<section class="contenu page pre">${tete}<div class="affiche" style="background:${TUILES.bataille.fond}"><svg aria-hidden="true" viewBox="0 20 174 108" preserveAspectRatio="xMidYMid slice">${TUILES.bataille.art}</svg></div><h2>Vos règles</h2>${interrupteur('rejoue', 'Touché, on rejoue', 'Tu tires encore tant que tu touches.')}<div class="pied">${bas}</div></section>`;
  return `<section class="contenu page pre">${tete}<div class="choix"><button data-mode="classique" aria-pressed="${!z}">Classique</button><button data-mode="zinzin" aria-pressed="${z}">Zinzin</button></div>
${z ? `<h2>Vos cartes en plus</h2><div class="paquet">${Object.keys(ZINZIN).map(k => `<button data-carte="${k}" aria-pressed="${k === carteVue}" aria-label="${esc(ZINZIN[k].n)}" class="${opts.cartes.includes(k) ? '' : 'retiree'}">${face({ k: 'f', v: k })}</button>`).join('')}</div>
<div class="bloc effet"><div class="ligne"><b>${esc(ZINZIN[carteVue].n)}</b><button data-paquet aria-pressed="${la}">${la ? 'Dans le paquet' : 'Retirée'}</button></div><p>${EFFETS[carteVue]}</p></div>` : ''}
<h2>Vos règles maison</h2>${interrupteur('cumul', 'Cumuler les +2', 'Un +2 répond à un +2, et l’addition grimpe.')}${interrupteur('jusqua', 'Piocher jusqu’à pouvoir jouer', 'Sinon, une seule carte par tour.')}${interrupteur('oubli', 'Oublier Zou coûte 2 cartes', 'Si l’autre dit « Contre ! » avant toi.')}
<div class="pied">${bas}</div></section>`;
}

// --- Entrée dans l'appli ----------------------------------------------------
let jeton = '', invit = null, profils = null, code = '';
function porte(erreur = '') {
  const e = erreur ? `<p class="erreur" role="alert">${esc(erreur)}</p>` : '';
  const cadre = (t, d, f) => `<section class="porte"><svg aria-hidden="true" viewBox="0 0 120 70"><circle cx="46" cy="35" r="30" fill="#2e0800"/><circle cx="74" cy="35" r="30" fill="#fff6ec"/><path d="M60 8.500a30 30 0 0 1 0 53 30 30 0 0 1 0-53z" fill="#f5b53d"/></svg><h1>${t}</h1><p>${d}</p>${f}</section>`;
  const prenom = '<label for="p-nom">Ton prénom</label><input id="p-nom" name="nom" maxlength="14" autocomplete="given-name" required>';
  let h;
  if (invit) h = invit.nom ? cadre(`Te revoilà, ${esc(invit.nom)}`, 'Ce lien ouvre ton profil sur ce téléphone.', `<form id="rejoindre">${e}<button class="gros sombre">Ouvrir mon profil</button></form>`)
    : cadre(`${esc(invit.de)} veut sa revanche`, 'Choisis ton prénom et vous pourrez jouer ensemble.', `<form id="rejoindre">${prenom}${e}<button class="gros sombre">Jouer</button></form>`);
  else if (profils) h = cadre('Qui es-tu ?', 'Choisis ton profil pour l’ouvrir sur ce téléphone.', `${e}${profils.map((n, j) => `<button class="gros sombre" data-profil="${j}">${esc(n)}</button>`).join('')}`);
  else h = cadre(S.installe ? 'Revanche' : 'Bienvenue', S.installe ? 'Ouvre le lien d’invitation reçu. Accès perdu ? Entre le code affiché par Umbrel.' : 'Colle le code affiché par Umbrel (appui long sur l’icône, puis « Identifiants par défaut »).',
    `<form id="installer"><label for="p-code">Code d’installation</label><input id="p-code" name="code" autocomplete="off" required value="${esc(code)}">${S.installe ? '' : prenom}${e}<button class="gros sombre">Continuer</button></form>`);
  afficher(h);
}
function entrer(v) { jeton = ''; invit = profils = null; history.replaceState(null, '', '/'); S = null; recevoir(v); ecouter(); verifierAbo(); }

async function inviter(moi) {
  try {
    const { jeton } = await api('inviter', { moi }), url = `${location.origin}/#i=${jeton}`;
    const f = $('#feuille');
    f.innerHTML = `<h2 id="feuille-titre">${moi ? 'Ton lien' : 'Lien d’invitation'}</h2><p>${moi ? 'Ouvre-le dans Chrome sur ton autre téléphone.' : 'Envoie-le à la personne avec qui tu joues. Il ne sert qu’une fois.'}</p><input readonly aria-label="Lien" value="${esc(url)}"><button class="gros sombre" data-partager>${navigator.share ? 'Envoyer le lien' : 'Copier le lien'}</button><button class="texte" data-fermer>Fermer</button>`;
    f.dataset.quoi = 'lien'; f.dataset.url = url; if (!f.open) f.showModal();
  } catch (err) { dire(err.message); }
}

function feuilleDefi() {
  const f = $('#feuille'), d = S.connecte && S.defi && !S.defi.de ? S.defi : null;
  if (!d) { if (f.open && f.dataset.quoi === 'defi') f.close(); return; }
  if (f.open && f.dataset.id === d.id) return;
  const o = d.options, t = TUILES[d.jeu], r = d.jeu === 'zou' ? [o.cumul && 'les +2 se cumulent', o.jusqua && 'on pioche jusqu’à pouvoir jouer', !o.oubli && 'oublier Zou ne coûte rien'].filter(Boolean).join(', ') : o.rejoue ? 'touché, on rejoue' : 'un tir chacun';
  f.innerHTML = `<div class="affiche" style="background:${t.fond}"><svg aria-hidden="true" viewBox="0 20 174 108" preserveAspectRatio="xMidYMid slice">${t.art}</svg></div><h2 id="feuille-titre">${esc(S.autre)} te défie !</h2><p><b>${nomMode(o)}</b>${r ? ` : ${r}.` : '.'}</p><button class="gros sombre" data-accepter="${d.id}" data-jeu="${d.jeu}">Jouer</button><button class="texte" data-refuser="${d.id}">Pas maintenant</button>`;
  f.dataset.quoi = 'defi'; f.dataset.id = d.id; if (!f.open) f.showModal();
}
$('#feuille').addEventListener('close', () => { delete $('#feuille').dataset.id; });
$('#feuille').addEventListener('cancel', e => { if ($('#feuille').dataset.quoi === 'defi') e.preventDefault(); });

// --- Notifications ----------------------------------------------------------
let abonne = false;
const enregistrement = 'serviceWorker' in navigator ? navigator.serviceWorker.register('/sw.js').catch(() => null) : Promise.resolve(null);
async function verifierAbo() { try { abonne = !!(await (await enregistrement)?.pushManager?.getSubscription()) && S.notif; peindre(); } catch {} }
async function notifications() {
  try {
    const r = await navigator.serviceWorker.ready;
    let a = await r.pushManager.getSubscription();
    if (abonne) { recevoir(await api('abonner', { url: a.endpoint, oui: false })); await a.unsubscribe(); abonne = false; }
    else {
      if (await Notification.requestPermission() !== 'granted') return dire('Les notifications sont refusées sur ce téléphone.');
      const { cle } = await api('cle', {});
      a ??= await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cle });
      recevoir(await api('abonner', { url: a.endpoint, oui: true })); abonne = true; dire('Notifications activées.');
    }
    peindre();
  } catch (err) { dire(err.code ? err.message : 'Ce navigateur n’a pas pu activer les notifications.'); }
}

// --- Gestes -----------------------------------------------------------------
const envoyer = async (route, corps) => { try { recevoir(await api(route, corps)); return true; } catch (err) { dire(err.message); if (err.code === 409) relire(); return false; } };
document.addEventListener('click', async e => {
  const b = e.target.closest('button, a'); if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.dire) { bulle(true, d.dire); api('dire', { texte: d.dire }).catch(() => {}); }
  else if (d.revanche) { b.disabled = true; b.textContent = `On attend ${S.autre}…`; if (!await envoyer('revanche', { jeu: d.revanche, id: S.parties[d.revanche].id })) b.disabled = false; }
  else if ('inviter' in d) inviter(d.inviter === 'moi');
  else if ('retirer' in d) { retire = true; if (S.defi) await envoyer('defi', { id: S.defi.id, oui: false }); }
  else if (d.defier) { b.disabled = true; if (!await envoyer('defier', { jeu: d.defier, options: opts })) b.disabled = false; }
  else if (d.accepter) { b.disabled = true; if (await envoyer('defi', { id: d.accepter, oui: true })) { $('#feuille').close(); if (location.hash) location.replace('#jeu/' + d.jeu); else location.hash = 'jeu/' + d.jeu; } }
  else if (d.refuser) { await envoyer('defi', { id: d.refuser, oui: false }); }
  else if ('fermer' in d) $('#feuille').close();
  else if ('partager' in d) {
    const url = $('#feuille').dataset.url;
    try { if (navigator.share) await navigator.share({ title: 'Revanche', text: 'On joue ?', url }); else { await navigator.clipboard.writeText(url); dire('Lien copié.'); } } catch {}
  }
  else if (d.mode) { opts.mode = d.mode; garder.ecrire('revanche-options', opts); peindre(); }
  else if (d.carte) { carteVue = d.carte; peindre(); }
  else if ('paquet' in d) { opts.cartes = opts.cartes.includes(carteVue) ? opts.cartes.replace(carteVue, '') : opts.cartes + carteVue; garder.ecrire('revanche-options', opts); peindre(); }
  else if (d.regle) { opts[d.regle] = !opts[d.regle]; garder.ecrire('revanche-options', opts); peindre(); }
  else if ('notif' in d) notifications();
  else if ('sortir' in d) { if (abonne) await notifications(); flux?.close(); flux = null; await envoyer('deconnexion', {}); }
  else if (d.profil) { try { entrer(await api('installer', { code, j: +d.profil })); } catch (err) { porte(err.message); } }
});
document.addEventListener('submit', async e => {
  e.preventDefault();
  const v = Object.fromEntries(new FormData(e.target)), b = e.target.querySelector('button');
  b.disabled = true;
  try {
    if (e.target.id === 'nom') { recevoir(await api('renommer', v)); dire('C’est enregistré.'); }
    else if (e.target.id === 'rejoindre') entrer(await api('rejoindre', { jeton, oui: true, ...v }));
    else { code = v.code; const r = await api('installer', v); if (r.profils) { profils = r.profils; porte(); } else entrer(r); }
  } catch (err) { if (e.target.id === 'nom') dire(err.message); else porte(err.message); }
  b.disabled = false;
});

async function demarrer() {
  const m = location.hash.match(/^#i=([\w-]+)$/);
  for (let n = 0; ; n++) {
    try {
      const v = await api('etat');
      if (m) history.replaceState(null, '', '/');
      if (v.connecte) { recevoir(v); ecouter(); verifierAbo(); if (m) dire('Ce lien est à ouvrir sur l’autre téléphone.'); return; }
      S = v;
      if (m) { jeton = m[1]; try { invit = await api('rejoindre', { jeton }); } catch (err) { return porte(err.message); } }
      return peindre();
    } catch (err) { coupure(true); await pause(Math.min(1000 * 2 ** n, 8000)); }
  }
}
demarrer();
