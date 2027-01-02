'use strict';
// --- Petits outils ----------------------------------------------------------
const $ = s => document.querySelector(s);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const calme = matchMedia('(prefers-reduced-motion: reduce)');
const vibrer = m => { try { navigator.vibrate?.(m); } catch {} };
const ICONES = {
  jouer: '<path d="M7 4.500v15l12-7.500z"/>', duels: '<path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4c0 4 2 5 4 5M16 6h4c0 4-2 5-4 5M12 14v5M8 20h8"/>',
  note: '<path d="M9 18V5.500l11-2.500v12.500"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="17.500" cy="15.500" r="2.500"/>', silence: '<path d="M9 18V5.500l11-2.500v12.500M3 4l18 17"/><circle cx="6.500" cy="18" r="2.500"/>',
  son: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>', muet: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/>', plus: '<path d="M12 5v14M5 12h14"/>', bas: '<path d="M6 9l6 6 6-6"/>',
  reglages: '<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>', croix: '<circle cx="12" cy="12" r="8.500"/><path d="M9 9l6 6M15 9l-6 6"/>', retour: '<path d="M15 5l-7 7 7 7"/>', melanger: '<path d="M4 7h4l8 10h4M4 17h4l2.500-3M13.500 10L16 7h4M18 4.500L20.500 7 18 9.500M18 14.500l2.500 2.500-2.500 2.500"/>',
};
const ic = n => `<svg class="ic" aria-hidden="true" viewBox="0 0 24 24">${ICONES[n]}</svg>`;
const rond = (nom, qui, la) => `<span class="rond ${qui}" aria-hidden="true">${esc([...(nom || '?')][0].toUpperCase())}${la === undefined ? '' : `<i class="${la ? 'la' : ''}"></i>`}</span>`;
const garder = { lire(c, d) { try { return { ...d, ...JSON.parse(localStorage.getItem(c)) }; } catch { return d; } }, ecrire(c, v) { try { localStorage.setItem(c, JSON.stringify(v)); } catch {} } };

// --- Réseau -----------------------------------------------------------------
let S = null;          // dernier état reçu du serveur
let attente = null;    // mon coup affiché, mais pas encore confirmé
// L'ami choisi : S.autre, S.parties, S.defi… parlent toujours de lui. Le choix est gardé sur ce téléphone.
let AMI = garder.lire('revanche-ami', { id: 0 }).id;
function viser(v) {
  const a = v.amis.find(x => x.id === AMI) || v.amis.find(x => x.defi) || v.amis[0];
  AMI = a?.id || 0;
  return Object.assign(v, { autre: a?.nom, present: a?.present, autreNotif: a?.notif, parties: a?.parties || {}, defi: a?.defi, victoires: a?.victoires || {}, serie: a?.serie || 0, duels: a?.duels || [] });
}
function choisir(id) { AMI = id; garder.ecrire('revanche-ami', { id }); viser(S); }
const MOI = Math.random().toString(36).slice(2, 10);
let compteur = 0;

async function api(route, corps, keepalive = false) {
  let r;
  try {
    r = await fetch('/api/' + route, corps === undefined ? { signal: AbortSignal.timeout(8000) }
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps), keepalive, signal: AbortSignal.timeout(8000) });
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
  const ami = AMI, a = attente = { n: `${MOI}-${++compteur}` };
  if (apercu) { const q = structuredClone(p); apercu(q); a.vue = q; JEUX[jeu].maj(q); }
  for (let essai = 0; attente === a; essai++) {
    try {
      recevoir(await api('coup', { ami, jeu, id: p.id, n: a.n, coup }));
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
  S = viser(v);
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
  api('ici', { cache: document.hidden }, true).catch(() => {}); // appli cachée : une invitation passe tout de suite par une notification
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
const boutonSon = () => `<button class="son" data-son aria-pressed="${!Sons.muet}" aria-label="Sons">${ic(Sons.muet ? 'muet' : 'son')}</button>`;
const boutonMusique = () => `<button class="son" data-musique aria-pressed="${Musique.allumee}" aria-label="Musique">${ic(Musique.allumee ? 'note' : 'silence')}</button>`;
const reactions = () => `<div class="reactions">${boutonSon()}${boutonMusique()}<button class="son" data-stop aria-label="Annuler la partie">${ic('croix')}</button>${REACTIONS.map(t => `<button data-dire="${esc(t)}">${esc(t)}</button>`).join('')}</div>`;
const entete = () => `<header class="entete"><a class="bouton-rond" href="#" aria-label="Retour à l’accueil">${ic('retour')}</a>${rond(S.autre, 'autre', S.present)}<div class="qui"><b>${esc(S.autre)}</b><span class="sous"></span></div><div class="score" aria-label="Score"></div></header>`;
function majEntete(el, p, sous) {
  poserTexte(el.querySelector('.sous'), S.present ? sous : 'Hors ligne');
  el.querySelector('.rond i').className = S.present ? 'la' : '';
  poserTexte(el.querySelector('.score'), `${p.score[0]} à ${p.score[1]}`);
}
const poserTexte = (e, t) => { if (e.textContent !== t) e.textContent = t; };
// --- La fin : une carte monte du bas, le plateau reste visible au-dessus ---
const fin = () => `<div class="fin" hidden><section aria-live="polite"><h2></h2><p class="detail"></p><div class="volets">${['moi', 'autre'].map(q => `<div class="${q}"><span class="volet"><i></i><i></i><i></i><i></i></span><span class="nom">${q === 'moi' ? rond(S.moi, 'moi') : rond(S.autre, 'autre')}<span>${q === 'moi' ? 'Toi' : esc(S.autre)}</span></span></div>`).join('')}</div>
<div class="histoire"><b></b><span></span></div><div class="suite-fin"><a href="#">Les jeux</a><button data-revanche></button></div></section></div>`;
/** Ce qui a fait la différence, en une ligne. */
function detailFin(p) {
  const moi = p.fini === 'moi', nul = p.fini === 'nul', lui = S.autre, g = moi ? 0 : 1, pl = (n, m) => `${n} ${m}${n > 1 ? 's' : ''}`, face = (l, m) => `${pl(l[0], m)} à ${l[1]}`, e = p.evts?.at(-1);
  switch (p.jeu) {
    case 'zou': { const n = (moi ? p.autre : p.main).length; return n ? moi ? `Il restait ${pl(n, 'carte')} à ${lui}` : `Il te restait ${pl(n, 'carte')}` : ''; }
    case 'bataille': return `${moi ? 'Toute sa flotte est coulée' : 'Toute ta flotte est coulée'}, en ${pl((moi ? p.tirs : p.recus).length, 'tir')}`;
    case 'domino': return p.points.some(Boolean) ? face(p.points, 'point') : p.restes ? `${pl(p.restes[0], 'point')} en main contre ${p.restes[1]}` : '';
    case 'mancala': return face([p.trous[6], p.trous[13]], 'bille');
    case 'flechettes': return nul || p.restes[g] ? `Il te reste ${p.restes[0]}, et ${p.restes[1]} à ${lui}` : moi ? `Pile à zéro, il restait ${p.restes[1]} à ${lui}` : `Il te restait ${p.restes[0]}`;
    case 'bowling': return face(p.cumuls.map(c => c.at(-1) || 0), 'point');
    case 'billard': return 'Tout s’est joué sur la noire';
    case 'aligne': return p.pts[0] + p.pts[1] > 1 ? face(p.pts, 'victoire') : nul ? 'Personne n’en aligne quatre' : 'Quatre jetons à la suite';
    case 'mots': return face(p.points, 'mot');
    case 'murs': return p.reste > 0 ? moi ? 'Tu as traversé la cour' : `${lui} a traversé la cour` : nul ? '200 coups, et deux chemins égaux' : '200 coups, le plus court chemin gagne';
    case 'pions': return e?.fin === 'drapeau' ? moi ? 'Tu as pris son drapeau' : 'Ton drapeau est pris' : e?.fin === 'bloque' ? nul ? 'Plus personne ne peut bouger' : moi ? `${lui} ne peut plus bouger` : 'Tu ne peux plus bouger' : nul ? '50 coups sans combat, autant de pièces' : '50 coups sans combat, on compte les pièces';
    case 'des': return moi ? `Il te restait ${pl(p.nb[0], 'dé')}` : `Il restait ${pl(p.nb[1], 'dé')} à ${lui}`;
    case 'reflexes': return face(p.points, 'point');
  }
  return '';
}
function ecrireFin(f, p) {
  f.classList.toggle('gagne', p.fini === 'moi'); f.classList.toggle('nul', p.fini === 'nul');
  poserTexte(f.querySelector('h2'), p.fini === 'nul' ? 'Égalité !' : p.fini === 'moi' ? 'Bien joué !' : `${S.autre} gagne`);
  poserTexte(f.querySelector('.detail'), detailFin(p));
  f.querySelectorAll('.volet').forEach((v, k) => { // en haut et en bas le nouveau score, et par-dessus l'ancien qui bascule
    const n = p.score[k], tourne = p.fini === (k ? 'autre' : 'moi'), vieux = tourne ? n - 1 : n;
    v.classList.toggle('tourne', tourne); v.classList.toggle('long', n > 9); v.setAttribute('role', 'img'); v.setAttribute('aria-label', n);
    [n, vieux, vieux, n].forEach((x, i) => { v.children[i].dataset.n = x; });
  });
  const v = S.victoires[p.jeu], l = S.duels.filter(d => d.jeu === p.jeu).slice(0, 7).reverse();
  poserTexte(f.querySelector('.histoire b'), v ? `${NOMS[p.jeu]}, ${v.join(' à ')}` : '');
  f.querySelector('.histoire span').innerHTML = l.map(d => `<i class="${d.g ? 'moi' : 'autre'}"></i>`).join('');
}
function majFin(el, p) {
  const f = el.querySelector('.fin'), x = el.querySelector('[data-stop]');
  if (x) x.hidden = !!p.fini;
  if (!p.fini) { f.hidden = true; el.classList.remove('termine'); clearTimeout(f.t); f.t = 0; return; }
  ecrireFin(f, p);
  const b = f.querySelector('[data-revanche]');
  b.dataset.revanche = p.jeu;
  b.disabled = p.pret[0];
  b.textContent = p.pret[0] ? `On attend ${S.autre}…` : p.pret[1] ? 'Accepter la revanche' : 'Revanche';
  if (f.hidden && !f.t) f.t = setTimeout(() => { f.hidden = false; el.classList.add('termine'); Sons.jouer(p.fini === 'nul' ? 'depart' : p.fini === 'moi' ? 'victoire' : 'defaite'); }, 1300);
}

// --- Ce qui change entre deux états -----------------------------------------
/** Je suis au milieu d'une manche avec quelqu'un d'autre : on ne me dérange pas. */
const occupe = id => { const [q, k] = route().split('/'); return q === 'jeu' && id !== AMI && !!S.parties[k] && !S.parties[k].fini; };
function nouveautes(a, v) {
  for (const x of v.amis) {
    const y = a.amis.find(z => z.id === x.id);
    if (!y) { dire(`${x.nom} et toi pouvez jouer ensemble.`); Sons.jouer('depart'); continue; }
    if (x.dit && x.dit.n !== y.dit?.n && !x.dit.j && !occupe(x.id)) { if (x.id === AMI) bulle(false, x.dit.texte); else dire(`${x.nom} : ${x.dit.texte}`); vibrer(15); Sons.jouer('bulle'); }
    const d = y.defi;
    if (d?.de && d.id !== x.defi?.id) {
      if (x.parties[d.jeu] && x.parties[d.jeu].id !== y.parties[d.jeu]?.id) {
        if (occupe(x.id)) dire(`${x.nom} accepte ton défi. Votre partie t’attend.`);
        else { choisir(x.id); vibrer([30, 40, 30]); Sons.jouer('depart'); location.replace('#jeu/' + d.jeu); }
      } else if (!x.defi && retire !== d.id) dire(`${x.nom} ne peut pas jouer maintenant.`);
    }
    for (const [k, p] of Object.entries(y.parties)) {
      const q = x.parties[k];
      if (!q && !p.fini) { dire('Partie annulée, elle ne compte pas.'); Sons.jouer('depart'); }
      else if (p.arret?.de && q?.id === p.id && !q.arret && !q.fini && retire !== p.arret.id) { dire(`${x.nom} préfère continuer la partie.`); vibrer(30); }
      else if (q?.arret && !q.arret.de && q.arret.id !== p.arret?.id) { vibrer([40, 60, 40]); Sons.jouer('defi'); }
    }
    if (x.defi && !x.defi.de && x.defi.id !== d?.id) { vibrer([60, 60, 60]); Sons.jouer('defi'); if (occupe(x.id)) dire(`${x.nom} te défie ! Tu pourras répondre après.`); }
  }
  for (const d of v.demandes) if (!a.demandes.some(x => x.id === d.id)) { dire(`${d.nom} veut jouer avec toi.`); Sons.jouer('defi'); }
}
let retire = '';

// --- Écrans -----------------------------------------------------------------
const JEUX = {};
const NOMS = { zou: 'Zou', bataille: 'Bataille navale', domino: 'Dominos', mancala: 'Mancala', flechettes: 'Fléchettes', bowling: 'Bowling', billard: 'Billard', aligne: 'Aligne 4', mots: 'Duel de mots', murs: 'Murs', pions: 'Pions cachés', des: 'Dés menteurs', reflexes: 'Réflexes' };
const LES = { zou: 'Zou', bataille: 'la bataille navale', domino: 'les dominos', mancala: 'le mancala', flechettes: 'les fléchettes', bowling: 'le bowling', billard: 'le billard', aligne: 'Aligne 4', mots: 'le duel de mots', murs: 'Murs', pions: 'les pions cachés', des: 'les dés menteurs', reflexes: 'le duel de réflexes' };
const route = () => decodeURIComponent(location.hash.slice(1));
const nomMode = (jeu, o) => o.mode === 'zinzin' ? 'Zou zinzin' : o.mode === 'obstacles' ? 'Bowling à obstacles' : NOMS[jeu];
let peint = '', monte = '';

function afficher(html) { if (html !== peint) { const y = scrollY, z = $('.jouer')?.scrollTop; $('#vue').innerHTML = peint = html; scrollTo(0, y); if (z && $('.jouer')) $('.jouer').scrollTop = z; } }

function peindre() {
  if (!S) return;
  const pret = S.connecte && S.compte.complet, r = pret ? route() : '', [quoi, lequel] = r.split('/');
  const p = quoi === 'jeu' && S.parties?.[lequel];
  if (quoi === 'jeu' && !p) { location.replace('#'); return; }
  const cle = p ? `${AMI}/${lequel}` : '';
  document.body.classList.toggle('enjeu', !!p);
  $('#jeu').hidden = !p; $('#vue').hidden = !!p;
  const onglet = pret && ['', 'duels', 'reglages'].includes(r);
  $('#nav').hidden = !onglet;
  if (monte !== cle) {
    Musique.pour(!p ? '' : p.options.mode === 'zinzin' ? 'zinzin' : lequel);
    if (monte) JEUX[monte.split('/')[1]].demonter?.();
    $('#jeu').innerHTML = ''; monte = cle;
    if (p) { $('#jeu').className = lequel; JEUX[lequel].monter($('#jeu'), p); }
    veiller();
  }
  const fond = !pret || p || quoi === 'reglages' ? '' : SCENES[quoi === 'duels' ? jeuDuels() : quoi === 'pre' && JEUX[lequel] && S.autre ? lequel : jeuScene()].fond;
  document.body.classList.toggle('sombre', !!fond);
  document.body.style.setProperty('--scene', fond);
  $('meta[name=theme-color]').content = p ? JEUX[lequel].couleur(p) : fond ? fond : !pret ? '#f5512b' : matchMedia('(prefers-color-scheme: dark)').matches ? '#121317' : '#ffffff';
  if (quoi === 'pre' && JEUX[lequel]) { mettreEnScene(lequel); JEUX[lequel].precharger?.(); }
  if (p) { JEUX[lequel].maj(p); $('#jeu [data-stop]')?.setAttribute('aria-pressed', !!p.arret?.de); }
  else if (!S.connecte || !S.compte.complet) porte();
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
addEventListener('hashchange', () => { if (/^#[ivm]=/.test(location.hash)) return location.reload(); scrollTo(0, 0); peindre(); });

function total() { return Object.values(S.victoires).reduce((t, v) => [t[0] + v[0], t[1] + v[1]], [0, 0]); }

/** L'ami choisi, en haut des deux pages. Le point signale un défi reçu ou un tour à jouer avec quelqu'un d'autre. */
const appel = x => x.defi && !x.defi.de ? 'Défi !' : Object.values(x.parties).some(p => !p.fini && p.tour) ? 'À toi' : '';
const pastille = () => S.autre
  ? `<button class="pastille" data-amis aria-label="${esc(S.autre)}, ${S.present ? 'en ligne' : 'hors ligne'}. Changer d’ami">${rond(S.autre, 'autre', S.present)}<b>${esc(S.autre)}</b>${ic('bas')}${S.amis.some(x => x.id !== AMI && appel(x)) ? '<i class="point"></i>' : ''}</button>`
  : `<button class="pastille" data-inviter><span class="rond ajout">${ic('plus')}</span><b>Inviter</b></button>`;
function feuilleAmis() {
  feuille('Jouer avec', '', `<div class="amis">${S.amis.map(x => `<button data-ami="${x.id}" aria-pressed="${x.id === AMI}">${rond(x.nom, 'autre', x.present)}<span><b>${esc(x.nom)}</b><small>${x.present ? 'En ligne' : 'Hors ligne'}</small></span>${appel(x) ? `<em>${appel(x)}</em>` : ''}</button>`).join('')}<button data-inviter><span class="rond ajout">${ic('plus')}</span><b>Ajouter quelqu’un</b></button></div><button class="texte" data-fermer>Fermer</button>`);
}
const demandes = () => S.demandes.map(d => `<div class="bloc demande"><p><b>${esc(d.nom)}</b> veut jouer avec toi.</p><div class="ligne"><button class="plein" data-demande="${d.id}" data-oui>Accepter</button><button class="texte" data-demande="${d.id}">Refuser</button></div></div>`).join('');

const proposerNotifs = () => aboVu && !abonne && S.autre && pushPossible() && !garder.lire('revanche-notifs', {}).tard
  ? '<div class="bloc demande"><p><b>Une notification quand on t’invite</b><br>Même si l’appli n’est pas ouverte.</p><div class="ligne"><button class="plein" data-notif>Activer</button><button class="texte" data-notif-tard>Plus tard</button></div></div>' : '';

// --- La scène : un jeu en grand, tous les autres dessous ---
let scene = '', sceneDe = 0, filtre = '';
const enCours = k => S.parties[k] && !S.parties[k].fini ? S.parties[k] : null;
/** Le jeu en scène : celui qu'on a touché, sinon celui qui attend quelque chose, sinon le dernier joué. */
function jeuScene() {
  if (scene && sceneDe === AMI) return scene;
  const l = Object.keys(NOMS);
  return (S.defi?.de && S.defi.jeu) || l.find(k => enCours(k)?.tour) || l.find(enCours) || S.duels[0]?.jeu || 'zou';
}
const mettreEnScene = k => { scene = k; sceneDe = AMI; };
const jeuDuels = () => filtre && S.victoires[filtre] ? filtre : S.duels[0]?.jeu || jeuScene();
const grande = k => `<img src="${SCENES[k].haute}" alt="" decoding="sync">`;
const vignette = k => `<img src="${SCENES[k].large}" alt="" decoding="sync"${SCENES[k].vers ? ` style="object-position:${SCENES[k].vers}"` : ''}>`;
const numero = n => n > 99 ? ' class="long"' : '';
/** Un fondu quand on change de jeu, jamais quand l'état du serveur change. */
function changerScene() { peindre(); if (!calme.matches) $('#vue .plan img')?.animate([{ opacity: .25 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' }); }
let images = null;
/** Toutes les images d'avance, pour que chaque jeu s'affiche dès qu'on le touche. */
function chargerImages() { images ??= Object.keys(NOMS).flatMap(k => [SCENES[k].large, SCENES[k].haute]).map(u => Object.assign(new Image(), { src: u })); }

function accueil() {
  setTimeout(chargerImages, 600);
  const [a, b] = total(), k = jeuScene(), p = enCours(k), v = S.victoires[k], envoye = S.defi?.de && S.defi.jeu === k, n = Object.keys(NOMS).length % 4;
  const action = !S.autre ? '<button class="gros" data-inviter>Inviter un ami</button>' : envoye ? '<button class="gros" data-retirer>Annuler</button>' : p ? `<a class="gros" href="#jeu/${k}">Reprendre</a>` : `<a class="gros" href="#pre/${k}">Jouer</a>`;
  const ligne = !S.autre ? 'Il te faut un adversaire' : envoye ? `On attend ${esc(S.autre)}…` : p ? `${p.tour ? 'À toi de jouer' : `Au tour de ${esc(S.autre)}`}${v ? `, ${v.join(' à ')}` : ''}` : v ? v.join(' à ') : 'Nouveau';
  const blocs = demandes() + proposerNotifs();
  return `<section class="scene jouer${blocs ? ' avec' : ''}" style="--rangs:${Math.floor(Object.keys(NOMS).length / 4) + 1}"><div class="plan">${S.autre ? `<a href="#pre/${k}" aria-label="${NOMS[k]}, règles et défi">${grande(k)}</a>` : grande(k)}
<div class="tete">${pastille()}${S.autre ? `<a class="points" href="#duels" aria-label="Duels : ${a} à ${b}"><span>${a}</span><span>${b}</span></a>` : ''}</div>
<div class="legende"><div><h1>${NOMS[k]}</h1><p>${ligne}</p></div>${action}</div></div>
${blocs}<div class="grille">${Object.keys(NOMS).map(j => {
    const moi = S.autre && enCours(j)?.tour;
    return `<button data-scene="${j}" aria-pressed="${j === k}" aria-label="${NOMS[j]}${moi ? ', à toi de jouer' : ''}">${vignette(j)}<b>${SCENES[j].court}</b>${moi ? '<i class="point"></i>' : ''}</button>`;
  }).join('')}<button class="hasard" data-hasard style="grid-column:span ${4 - n}">${n === 3 ? 'Au hasard' : 'Un jeu au hasard'}</button></div></section>`;
}

function duels() {
  const quand = t => { const d = new Date(t * 1000), j = new Date(); return d.toDateString() === j.toDateString() ? d.toLocaleTimeString('fr', { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString('fr', { day: 'numeric', month: 'short' }); };
  const k = filtre && S.victoires[filtre] ? filtre : '', [a, b] = k ? S.victoires[k] : total(), n = S.serie, qui = n > 0 ? 'toi' : esc(S.autre);
  const note = k ? (a === b ? 'Égalité' : a > b ? `Tu mènes de ${a - b}` : `${esc(S.autre)} mène de ${b - a}`) : !n ? '' : Math.abs(n) > 1 ? `${Math.abs(n)} manches d’affilée pour ${qui}` : `Dernière manche pour ${qui}`;
  const liste = S.duels.filter(d => !k || d.jeu === k);
  return `<section class="scene duels"><div class="plan">${grande(jeuDuels())}<div class="tete"><h1>Duels</h1>${pastille()}</div>
${S.autre ? `<div class="face"><p>Toi<b${numero(a)}>${a}</b></p><p>${esc(S.autre)}<b${numero(b)}>${b}</b></p></div>` : ''}</div>
${!S.autre ? '<p class="vide">Invite quelqu’un pour commencer à compter les points.</p><button class="gros" data-inviter>Inviter un ami</button>' : !S.duels.length ? '<p class="vide">Vos manches apparaîtront ici dès la première partie.</p>'
  : `<p class="resume"><b>${k ? NOMS[k] : 'Tous les jeux'}</b><span>${note}</span></p>
<div class="grille"><button class="hasard" data-filtre="" aria-pressed="${!k}">Tous les jeux</button>${Object.keys(NOMS).filter(j => S.victoires[j]).map(j => {
    const [x, y] = S.victoires[j];
    return `<button data-filtre="${j}" aria-pressed="${j === k}" aria-label="${NOMS[j]}, ${x} à ${y}"><span class="marques">${vignette(j)}<span><i style="width:${Math.round(28 + 44 * x / (x + y || 1))}%">${x}</i><i>${y}</i></span></span><b>${SCENES[j].court}</b></button>`;
  }).join('')}</div>
${liste.length ? `<ul class="liste" aria-label="Dernières manches">${liste.map(d => `<li><b>${nomMode(d.jeu, d)}</b><span class="pion ${d.g ? 'moi' : 'autre'}"></span><span>${d.g ? 'Toi' : esc(S.autre)}</span><time>${quand(d.t)}</time></li>`).join('')}</ul>` : ''}`}</section>`;
}

const champ = (nom, titre, attrs, v = '') => `<label for="c-${nom}">${titre}</label><input id="c-${nom}" name="${nom}" ${attrs} value="${esc(v)}">`;
const champNom = v => champ('nom', 'Prénom', 'maxlength="14" autocomplete="given-name" required', v);
const champMail = v => champ('email', 'Adresse e-mail', 'type="email" inputmode="email" autocomplete="email" maxlength="254" required', v);
const champMdp = (neuf, nom = 'mdp', t = 'Mot de passe') => champ(nom, t, `type="password" maxlength="200" required ${neuf ? 'minlength="8" autocomplete="new-password" placeholder="8 caractères au moins"' : 'autocomplete="current-password"'}`);

function reglages() {
  const c = S.compte, push = pushPossible();
  return `<section class="contenu page"><h1>Réglages</h1>
<form id="nom" class="bloc">${champNom(S.moi)}<button class="plein">Enregistrer</button></form>
<div class="bloc"><b>Ton compte</b><p class="mail">${esc(c.email)}</p><details><summary>Changer de mot de passe</summary><form id="mdp">${champMdp(false, 'ancien', 'Mot de passe actuel')}${champMdp(true, 'mdp', 'Nouveau mot de passe')}<button class="plein">Changer</button></form></details></div>
<div class="bloc"><b>Notifications</b><p>${push ? `Reçois un message quand un ami t’invite à jouer et que l’appli n’est pas ouverte.` : 'Ce téléphone les bloque. Autorise-les dans les réglages du site, dans Chrome.'}</p>${push ? `<button class="plein" data-notif>${abonne ? 'Désactiver sur ce téléphone' : 'Activer sur ce téléphone'}</button>` : ''}</div>
<div class="bloc"><b>Tes amis</b>${S.amis.map(x => `<div class="ligne ami"><span>${esc(x.nom)}</span><button class="texte" data-oter="${x.id}">Retirer</button></div>`).join('') || '<p>Invite quelqu’un pour commencer à jouer.</p>'}<button class="plein" data-inviter>Inviter un ami</button></div>
<button class="regle bloc" role="switch" aria-checked="${!Sons.muet}" data-son><span><b>Sons</b><small>Cartes, tirs, victoires. Le volume est celui des médias.</small></span><i></i></button>
<button class="regle bloc" role="switch" aria-checked="${Musique.allumee}" data-musique><span><b>Musique</b><small>Un air différent pour chaque jeu.</small></span><i></i></button>
${c.gere ? reglageMail(c) : ''}
<button class="texte" data-sortir>Se déconnecter</button></section>`;
}
function reglageMail({ mail, reglages: m, envois }) {
  const d = envois[0];
  return `<div class="bloc"><b>Envoi d’e-mails</b><p>${d?.erreur ? `Dernier envoi refusé : ${esc(d.erreur)}` : mail ? 'Activé, pour les invitations et les mots de passe oubliés.' : 'Pour confirmer les adresses, inviter par e-mail et retrouver un mot de passe. Recopie ce que tu as mis dans Étagère.'}</p>
<details><summary>${mail ? 'Modifier' : 'Régler'}</summary><form id="mail">${champ('adresse', 'Adresse de l’appli', 'type="url" maxlength="200" required', m.adresse || location.origin)}${champ('smtp_hote', 'Serveur SMTP', 'maxlength="254" autocapitalize="off" autocomplete="off" required', m.smtp_hote)}${champ('smtp_port', 'Port', 'type="number" min="1" max="65535" required', m.smtp_port)}${champ('smtp_compte', 'Identifiant', 'maxlength="254" autocapitalize="off" autocomplete="off"', m.smtp_compte)}${champ('smtp_mdp', 'Mot de passe ou clé SMTP', `type="password" maxlength="600" autocomplete="new-password"${mail ? ' placeholder="Inchangé si vide"' : ''}`)}${champ('smtp_de', 'Adresse d’expédition', 'type="email" maxlength="254" autocomplete="off" required', m.smtp_de)}<button class="plein">Enregistrer</button></form></details>${mail ? '<button class="plein" data-test>M’envoyer un e-mail de test</button>' : ''}</div>`;
}

// Choix avant un défi : gardés sur ce téléphone.
const opts = garder.lire('revanche-options', { mode: 'classique', cartes: 'EVTKBC', cumul: true, oubli: true, rejoue: false, prise: true, jusqua: true, long: false, double: false, courte: false, piste: 1, points: 20, manches: 1, ejecter: false, limite: 1, lettres: 5, mots: 2, premiere: true, plateau: 9, distances: true, terrain: 8, souvenir: true, des: 5, jokers: true, buts: 5 });
let carteVue = 'E';
// Règles au choix : [réglage, titre, explication, résumé si activé, résumé si coupé]
const REGLES = {
  bataille: [['rejoue', 'Touché, on rejoue', 'Tu tires encore tant que tu touches.', 'touché, on rejoue', 'un tir chacun']],
  mancala: [['prise', 'Prendre en face', 'Ta dernière bille dans un de tes trous vides prend celles d’en face.', 'avec prises', 'sans prise']],
  domino: [['points', 'Partie en', { 20: '20 points', 50: '50 points', 100: '100 points', 0: 'Une donne' }], ['jusqua', 'Piocher jusqu’à pouvoir jouer', 'La pioche se fait toute seule. Si tu coupes, un seul domino, puis c’est à l’autre.', 'on pioche jusqu’à pouvoir jouer', 'on pioche un seul domino']],
  flechettes: [['long', 'Partie longue', 'On part de 501 au lieu de 301.', 'en 501', 'en 301'], ['double', 'Finir par un double', 'La dernière fléchette doit tomber dans l’anneau extérieur ou en plein centre. Après 20 tours chacun, le plus petit reste gagne.', 'on finit par un double', 'on finit comme on veut']],
  aligne: [['manches', 'Manche en', { 1: '1 victoire', 2: '2 victoires', 3: '3 victoires' }], ['ejecter', 'Éjecter un jeton', 'À ton tour, tu peux aussi faire sortir un de tes jetons par le bas : la colonne descend d’un cran. Si les deux couleurs s’alignent d’un coup, c’est celui qui a joué qui gagne.', 'on peut éjecter un jeton', 'sans éjection']],
  bowling: [['piste', 'Piste', { 1: 'Classique', 2: 'Obstacles' }, 'Obstacles : un parcours différent à chaque tour, à contourner en courbant ton geste.'], ['courte', 'Partie courte', '5 tours chacun au lieu de 10.', '5 tours', '10 tours']],
  murs: [['plateau', 'Plateau', { 7: 'Rapide', 9: 'Classique' }, 'Rapide : 7 cases sur 7 et 6 murs chacun. Classique : 9 sur 9 et 10 murs.', { 7: 'plateau rapide, 6 murs chacun', 9: 'plateau classique, 10 murs chacun' }], ['distances', 'Montrer les distances', 'Le nombre de cases qu’il reste à chacun par le plus court chemin.', 'distances affichées', 'distances cachées']],
  pions: [['terrain', 'Plateau', { 8: 'Rapide', 10: 'Classique' }, 'Rapide : 12 pièces chacun sur 8 cases de côté. Classique : 21 pièces sur 10.', { 8: 'plateau rapide, 12 pièces chacun', 10: 'plateau classique, 21 pièces chacun' }], ['souvenir', 'Se souvenir pour moi', 'Une pièce adverse dévoilée dans un combat garde son numéro.', 'les pièces dévoilées restent visibles', 'à toi de retenir les pièces dévoilées']],
  des: [['des', 'Dés chacun', { 3: '3 dés', 5: '5 dés' }, '', { 3: '3 dés chacun', 5: '5 dés chacun' }], ['jokers', 'Les 1 sont des jokers', 'Un 1 compte pour n’importe quelle face : on n’annonce donc jamais de 1.', 'les 1 sont des jokers', 'sans joker']],
  mots: [['limite', 'Mode', { 1: 'Classique', 2: 'Essais illimités' }, 'Classique : six essais, et si personne ne trouve, le mot va à celui qui a le plus de points (2 par lettre bien placée, 1 par lettre découverte). Essais illimités : on cherche jusqu’à trouver, en cinq minutes au plus.', { 1: 'classique, six essais', 2: 'essais illimités' }], ['lettres', 'Longueur des mots', { 5: '5 lettres', 6: '6 lettres', 7: '7 lettres' }], ['mots', 'Premier à', { 2: '2 mots', 3: '3 mots' }], ['premiere', 'Première lettre donnée', 'Elle est déjà posée au début de chaque essai.', 'avec la première lettre', 'sans la première lettre']],
  reflexes: [['buts', 'Premier à', { 3: '3 points', 5: '5 points', 7: '7 points' }]],
};
const BUTS = {
  bataille: 'Cache tes cinq bateaux, puis tirez chacun votre tour. Touche une case pour la viser, et confirme avec le bouton. Le premier qui coule toute la flotte d’en face gagne.',
  flechettes: 'Trois fléchettes par tour, et il faut arriver pile à zéro. Si tu dépasses, ton tour ne compte pas. Fais glisser la fléchette : sa pointe montre où tu vises. Puis lance-la d’un geste vif vers l’avant, bien droit et toujours à la même vitesse. Pour ne pas lancer, lève simplement le doigt.',
  bowling: 'Deux lancers par tour pour faire tomber dix quilles. Lance la boule du doigt : elle part d’où tu la pousses, dans la direction et à la vitesse de ton geste. Courbe le geste pour lui donner de l’effet.',
  billard: 'Rentre tes sept boules, pleines ou rayées, puis la noire. Attention : la noire rentrée trop tôt fait perdre. Après une faute, l’autre place la blanche à son gré. Glisse le doigt sur la table pour viser, puis tire la jauge et lâche.',
  mancala: 'Tes trous sont à droite, ton grenier en haut. Sème tes billes une par une, en montant. La dernière tombe dedans ? Tu rejoues. Le grenier le plus rempli gagne.',
  aligne: 'Chacun son tour, glisse le doigt sur la grille pour choisir une colonne, puis lâche ton jeton. Le premier qui en aligne quatre gagne, en ligne, en colonne ou en diagonale.',
  mots: 'Un mot est caché, le même pour vous deux, et vous le cherchez en même temps. Le premier qui le trouve le gagne. Vert : la lettre est à sa place. Jaune : elle est ailleurs dans le mot. Les accents ne comptent pas : É s’écrit E.',
  murs: 'Amène ton pion de l’autre côté du plateau avant l’autre. À ton tour, avance d’une case ou pose un mur pour rallonger son chemin. Il doit toujours rester un passage.',
  pions: 'Tu ne vois que le dos des pièces d’en face. Avance d’une case, attaque pour les découvrir : le plus grand numéro gagne, et à égalité les deux tombent. Le premier qui prend le drapeau de l’autre gagne. Sans pièce à bouger, c’est perdu.',
  des: 'Chacun cache ses dés et annonce un total. À toi de sentir quand l’autre bluffe.',
  pions: 'Avance tes pièces sans que l’autre sache lesquelles sont fortes, et prends son drapeau.',
  des: 'Tu vois tes dés, pas ceux de l’autre. Chacun son tour, annonce combien de dés d’une face il y a en tout, toujours plus haut. Si tu n’y crois plus, crie « Menteur ! » et on compte : celui qui se trompe perd un dé. Plus de dés, c’est perdu.',
  reflexes: 'Une série de petites épreuves de quelques secondes. Le plus rapide marque le point.',
  reflexes: 'Le rideau se lève sur une petite épreuve, la même pour vous deux au même moment. Le plus rapide, ou le plus précis, marque le point. Une erreur coûte une seconde. Et l’épreuve suivante arrive toute seule.',
  domino: 'Le premier qui a posé tous ses dominos marque les points restés dans la main de l’autre. Rien à poser ? La pioche se fait toute seule. Si tout est bloqué, c’est celui qui en a le moins en main. On redonne jusqu’au but.',
};
const EFFETS = {
  E: 'Vous échangez toutes vos cartes. Parfait quand l’autre crie Zou.', V: 'Dévoile une carte de l’autre jusqu’à ce qu’elle soit jouée, puis tu rejoues.', T: 'Vos deux mains sont mélangées, puis repartagées à égalité.',
  K: 'Ton bisou s’affiche en grand chez l’autre, qui passe son tour.', B: 'Renvoie un +2, ou tout le cumul, à l’envoyeur.', C: 'Tu choisis une de tes cartes et tu l’offres à l’autre.',
};
const segments = (cle, t, choix, note) => `<h3 class="seg-t">${t}</h3><div class="choix seg">${Object.entries(choix).sort((a, b) => (+a[0] || 999) - (+b[0] || 999)).map(([v, n]) => `<button data-option="${cle}" data-val="${v}" aria-pressed="${opts[cle] === +v}">${n}</button>`).join('')}</div>${note ? `<p class="seg-n">${note}</p>` : ''}`;
const interrupteur = (cle, t, d) => `<button class="regle" role="switch" aria-checked="${opts[cle]}" data-regle="${cle}"><span><b>${t}</b><small>${d}</small></span><i></i></button>`;
function avant(jeu) {
  const z = opts.mode === 'zinzin', p = enCours(jeu), v = S.victoires[jeu], la = opts.cartes.includes(carteVue), attend = S.defi?.de && S.defi.jeu === jeu;
  const defier = c => attend ? `<div class="gros envoye"><span>On attend ${esc(S.autre)}…</span><button data-retirer>Annuler</button></div>${S.present ? '' : `<p class="note">${S.autreNotif ? `${esc(S.autre)} va recevoir une notification.` : `${esc(S.autre)} verra ton défi en ouvrant l’appli.`}</p>`}`
    : `<button class="${c}" data-defier="${jeu}">${p ? 'Relancer un défi' : `Défier ${esc(S.autre)}`}</button>${p ? '<p class="note">Votre partie en cours sera remplacée.</p>' : ''}`;
  const reprendre = p && !attend, mode = jeu === 'zou' ? `<div class="choix"><button data-mode="classique" aria-pressed="${!z}">Classique</button><button data-mode="zinzin" aria-pressed="${z}">Zinzin</button></div>` : '';
  const regles = jeu === 'zou' ? `${z ? `<h2>Vos cartes en plus</h2><div class="paquet">${Object.keys(ZINZIN).map(k => `<button data-carte="${k}" aria-pressed="${k === carteVue}" aria-label="${esc(ZINZIN[k].n)}" class="${opts.cartes.includes(k) ? '' : 'retiree'}">${face({ k: 'f', v: k })}</button>`).join('')}</div>
<div class="bloc effet"><div class="ligne"><b>${esc(ZINZIN[carteVue].n)}</b><button data-paquet aria-pressed="${la}">${la ? 'Dans le paquet' : 'Retirée'}</button></div><p>${EFFETS[carteVue]}</p></div>` : ''}
<h2>Vos règles maison</h2>${interrupteur('cumul', 'Cumuler les +2', 'Un +2 répond à un +2, et l’addition grimpe.')}${interrupteur('oubli', 'Oublier Zou coûte 2 cartes', 'Si l’autre dit « Contre ! » avant toi.')}`
    : `${BUTS[jeu] ? `<h2>Le but</h2><p class="but">${BUTS[jeu]}</p>` : ''}${REGLES[jeu] ? `<h2>Vos règles</h2>${REGLES[jeu].map(r => typeof r[2] === 'object' ? segments(...r) : interrupteur(...r)).join('')}` : ''}`;
  return `<section class="ouvert"><div class="plan">${grande(jeu)}<a class="bouton-rond" href="#" aria-label="Retour aux jeux">${ic('retour')}</a>
<div class="titre"><h1>${NOMS[jeu]}</h1><p><span>${SCENES[jeu].sous}</span><b>${v ? v.join(' à ') : 'Nouveau'}</b></p>
${reprendre ? '' : mode}
${reprendre ? `<a class="gros" href="#jeu/${jeu}">Reprendre la partie</a>` : defier('gros')}<button class="texte" data-regles>${jeu === 'zou' || REGLES[jeu] ? 'Voir et choisir les règles' : 'Voir les règles'}</button></div></div>
<div class="regles">${reprendre ? mode : ''}${regles}<div class="pied">${defier('gros')}</div></div></section>`;
}

// --- Entrée dans l'appli ----------------------------------------------------
let ecran = 'connexion', jeton = '', invit = null, profils = null, code = '', envoye = '', saisie = {};
const LOGO = '<svg aria-hidden="true" viewBox="0 0 120 70"><circle cx="46" cy="35" r="30" fill="#2e0800"/><circle cx="74" cy="35" r="30" fill="#fff6ec"/><path d="M60 8.500a30 30 0 0 1 0 53 30 30 0 0 1 0-53z" fill="#f5b53d"/></svg>';
function porte(erreur = '') {
  const v = saisie, aller = (e, t) => `<button type="button" class="texte" data-ecran="${e}">${t}</button>`;
  const page = (id, titre, texte, champs, bouton, bas = '') => `<section class="porte">${LOGO}<h1>${titre}</h1><p>${texte}</p><form id="${id}">${champs}${erreur ? `<p class="erreur" role="alert">${esc(erreur)}</p>` : ''}${bouton ? `<button class="gros sombre">${bouton}</button>` : ''}</form>${bas}</section>`;
  const champCode = champ('code', 'Code d’installation', 'autocomplete="off" autocapitalize="off" required', code);
  afficher({
    completer: () => page('completer', `Encore une étape, ${esc(S.moi)}`, 'Ajoute ton adresse et un mot de passe. Tes parties et tes scores restent là.', champMail(v.email) + champMdp(true), 'Continuer'),
    installer: () => page('installer', 'Bienvenue', 'Colle le code affiché par Umbrel (appui long sur l’icône, puis « Identifiants par défaut »), et crée ton compte.', champCode + champNom(v.nom) + champMail(v.email) + champMdp(true), 'Créer mon compte'),
    connexion: () => page('connexion', 'Revanche', 'Vos mini-jeux à deux, en direct.', champMail(v.email) + champMdp(false), 'Me connecter', aller(S.mail ? 'oubli' : 'secours', 'Mot de passe oublié ?')),
    invitation: () => page('rejoindre', `${esc(invit?.de)} veut sa revanche`, 'Crée ton compte et vous pourrez jouer ensemble.', champNom(v.nom) + champMail(v.email ?? invit?.email) + champMdp(true), 'Créer mon compte', aller('connexion', 'J’ai déjà un compte')),
    attente: () => page('renvoyer', 'Va voir ta boîte mail', `Un lien de confirmation est parti vers <b>${esc(envoye)}</b>. Il est valable 24 heures. Pense aux indésirables.`, '', 'Je n’ai rien reçu, renvoyer', aller('invitation', 'Changer d’adresse')),
    oubli: () => page('oubli', 'Mot de passe oublié', 'Tu recevras un lien pour en choisir un nouveau.', champMail(v.email), 'Recevoir le lien', aller('connexion', 'Retour') + aller('secours', 'Utiliser le code d’Umbrel')),
    parti: () => page('rien', 'Va voir ta boîte mail', `Si un compte existe pour <b>${esc(envoye)}</b>, un lien vient de partir. Il est valable une heure.`, '', '', aller('connexion', 'Retour à la connexion')),
    choisir: () => page('choisir', 'Nouveau mot de passe', 'Tes autres téléphones seront déconnectés.', champMdp(true), 'Enregistrer'),
    secours: () => page('secours', 'Accès perdu', 'Entre le code affiché par Umbrel (appui long sur l’icône, puis « Identifiants par défaut »).', champCode, 'Continuer', aller('connexion', 'Retour')),
    profils: () => page('profil', 'Qui es-tu ?', 'Choisis ton profil et un nouveau mot de passe.', `<div class="profils">${(profils || []).map(p => `<label><input type="radio" name="j" value="${p.id}" required>${esc(p.nom)}</label>`).join('')}</div>${champ('mdp', 'Nouveau mot de passe', 'type="password" maxlength="200" minlength="8" autocomplete="new-password" placeholder="8 caractères au moins"')}`, 'Ouvrir', aller('connexion', 'Retour')),
  }[S.connecte ? 'completer' : !S.installe ? 'installer' : ecran]());
}
function entrer(v) { jeton = code = ''; invit = profils = null; saisie = {}; ecran = 'connexion'; history.replaceState(null, '', '/'); S = null; recevoir(v); ecouter(); verifierAbo(); }
const FORMULAIRES = {
  installer: async d => entrer(await api('installer', d)),
  connexion: async d => {
    const r = await api('connexion', d), j = invit && jeton, de = invit?.id;
    entrer(r);
    if (j) await accepterLien(j, de);
  },
  completer: async d => { recevoir(await api('completer', d)); dire('Ton compte est prêt.'); },
  rejoindre: async d => {
    const r = await api('rejoindre', { jeton, oui: true, ...d });
    if (r.connecte) entrer(r); else { invit.envoi = d; envoye = r.confirmer; ecran = 'attente'; porte(); }
  },
  renvoyer: async () => { await api('rejoindre', { jeton, oui: true, ...invit.envoi }); dire('E-mail renvoyé.'); },
  oubli: async d => { await api('oubli', d); envoye = d.email; ecran = 'parti'; porte(); },
  choisir: async d => entrer(await api('choisir-mdp', { jeton, ...d })),
  secours: async d => { code = d.code; profils = (await api('installer', d)).profils; ecran = 'profils'; porte(); },
  profil: async d => entrer(await api('installer', { code, j: +d.j, mdp: d.mdp })),
  nom: async d => { recevoir(await api('renommer', d)); dire('C’est enregistré.'); },
  mdp: async (d, f) => { recevoir(await api('mdp', d)); f.reset(); f.parentNode.open = false; dire('Mot de passe changé.'); ecouter(); },
  mail: async d => { recevoir(await api('mail', d)); dire('C’est enregistré. Envoie-toi un e-mail de test.'); },
  'inviter-mail': async d => { const r = await api('inviter', d); $('#feuille').close(); dire(`Invitation envoyée à ${r.a}.`); },
};

async function accepterLien(j, de) {
  try { recevoir(await api('accepter', { jeton: j })); choisir(de); peindre(); } catch (err) { dire(err.message); }
}
function feuille(titre, texte, boutons) {
  const f = $('#feuille');
  f.innerHTML = `<h2 id="feuille-titre">${titre}</h2><p>${texte}</p>${boutons}`;
  f.dataset.quoi = 'lien'; if (!f.open) f.showModal();
}
function feuilleInviter() {
  const f = $('#feuille');
  f.innerHTML = `<h2 id="feuille-titre">Inviter un ami</h2>${S.compte.mail ? `<p>L’invitation part par e-mail, avec un lien pour te rejoindre.</p><form id="inviter-mail">${champMail()}<p class="erreur" role="alert" hidden></p><button class="gros sombre">Envoyer l’invitation</button></form><button class="texte" data-lien>Partager plutôt un lien</button>` : '<p>Envoie-lui un lien pour te rejoindre. Il est valable 14 jours.</p><button class="gros sombre" data-lien>Créer le lien</button>'}<button class="texte" data-fermer>Fermer</button>`;
  f.dataset.quoi = 'lien'; if (!f.open) f.showModal();
}
async function lienInvitation() {
  try {
    const { jeton } = await api('inviter', {}), url = `${location.origin}/#i=${jeton}`, f = $('#feuille');
    f.innerHTML = `<h2 id="feuille-titre">Lien d’invitation</h2><p>Envoie-le à la personne avec qui tu joues. Il sert une seule fois, pendant 14 jours. Crée un lien par ami.</p><input readonly aria-label="Lien" value="${esc(url)}"><button class="gros sombre" data-partager>${navigator.share ? 'Envoyer le lien' : 'Copier le lien'}</button><button class="texte" data-fermer>Fermer</button>`;
    f.dataset.quoi = 'lien'; f.dataset.url = url; if (!f.open) f.showModal();
  } catch (err) { dire(err.message); }
}

/** L'autre veut annuler une partie. On attend que le doigt soit levé pour ne pas couper un geste. */
let doigts = 0;
for (const [t, n] of [['pointerdown', 1], ['pointerup', -1], ['pointercancel', -1]]) addEventListener(t, e => { if (e.isPrimary) { doigts = n > 0 ? 1 : 0; if (n < 0 && S?.connecte && S.compte.complet) setTimeout(feuilleDefi, 250); } }, true);
function feuilleArret(f) {
  let x, p;
  if (S.connecte && S.compte.complet) for (const y of S.amis) for (const q of Object.values(y.parties)) if (!p && q.arret && !q.arret.de && !q.fini && !occupe(y.id)) { x = y; p = q; }
  if (!p) return false;
  if (f.open && f.dataset.id === p.arret.id || doigts) return true;
  f.innerHTML = `<h2 id="feuille-titre">${esc(x.nom)} voudrait annuler la partie</h2><p><b>${nomMode(p.jeu, p.options)}</b> : si tu es d’accord, elle s’arrête et ne compte pas dans vos scores.</p><button class="gros sombre" data-arret="oui" data-id="${p.id}" data-de="${x.id}" data-jeu="${p.jeu}">D’accord, on annule</button><button class="texte" data-arret="non" data-id="${p.id}" data-de="${x.id}" data-jeu="${p.jeu}">Non, on continue</button>`;
  f.dataset.quoi = 'defi'; f.dataset.id = p.arret.id; if (!f.open) f.showModal();
  for (const b of f.querySelectorAll('button')) { b.disabled = true; setTimeout(() => { b.disabled = false; }, 450); } // pas de réponse par un doigt déjà en route
  return true;
}
function demanderArret() {
  const k = route().split('/')[1], p = S.parties[k]; if (!p || p.fini) return;
  const b = (quoi, t, c) => `<button class="${c}" data-arret="${quoi}" data-id="${p.id}" data-de="${AMI}" data-jeu="${k}">${t}</button>`;
  if (p.arret?.de) feuille('Ta demande est partie', `On attend la réponse de ${esc(S.autre)}. En attendant, la partie continue.`, b('non', 'Retirer ma demande', 'gros sombre') + '<button class="texte" data-fermer>Fermer</button>');
  else feuille('Annuler la partie ?', `${esc(S.autre)} reçoit ta demande. Si sa réponse est oui, la partie s’arrête et ne compte pas dans vos scores.`, b('demander', 'Envoyer la demande', 'gros sombre') + '<button class="texte" data-fermer>Continuer à jouer</button>');
  $('#feuille').dataset.quoi = 'arret'; $('#feuille').dataset.partie = p.id;
}

function feuilleDefi() {
  const f = $('#feuille'), x = S.connecte && S.compte.complet && S.amis.find(x => x.defi && !x.defi.de && !occupe(x.id)), d = x?.defi;
  if (f.open && f.dataset.quoi === 'arret' && !Object.values(S.parties || {}).some(p => p.id === f.dataset.partie && !p.fini)) f.close();
  if (!d) { if (!feuilleArret(f) && f.open && f.dataset.quoi === 'defi') f.close(); return; }
  if (f.open && f.dataset.id === d.id) return;
  const o = d.options, r = d.jeu === 'zou' ? [o.cumul && 'les +2 se cumulent', !o.oubli && 'oublier Zou ne coûte rien'].filter(Boolean).join(', ') : (REGLES[d.jeu] || []).filter(g => g[0] !== 'piste').map(g => g[4]?.[o[g[0]]] && typeof g[4] === 'object' ? g[4][o[g[0]]] : typeof g[2] === 'object' ? (o[g[0]] ? 'en ' : '') + g[2][o[g[0]]].toLowerCase() : o[g[0]] ? g[3] : g[4]).join(', ');
  f.innerHTML = `<div class="affiche" style="background:${SCENES[d.jeu].fond}">${vignette(d.jeu)}</div><h2 id="feuille-titre">${esc(x.nom)} te défie !</h2><p><b>${nomMode(d.jeu, o)}</b>${r ? ` : ${r}.` : '.'}</p><button class="gros sombre" data-accepter="${d.id}" data-de="${x.id}" data-jeu="${d.jeu}">Jouer</button><button class="texte" data-refuser="${d.id}" data-de="${x.id}">Pas maintenant</button>`;
  f.dataset.quoi = 'defi'; f.dataset.id = d.id; if (!f.open) f.showModal();
}
$('#feuille').addEventListener('close', () => { delete $('#feuille').dataset.id; });
$('#feuille').addEventListener('cancel', e => { if ($('#feuille').dataset.quoi === 'defi') e.preventDefault(); });

// --- Notifications ----------------------------------------------------------
let abonne = false, aboVu = false;
const enregistrement = 'serviceWorker' in navigator ? navigator.serviceWorker.register('/sw.js').catch(() => null) : Promise.resolve(null);
const pushPossible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && Notification.permission !== 'denied';
async function inscrire(essai) {
  const r = await navigator.serviceWorker.ready, { cle } = await api('cle', {});
  const a = await r.pushManager.getSubscription() || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cle });
  recevoir(await api('abonner', { url: a.endpoint, oui: true, essai })); abonne = true; garder.ecrire('revanche-notifs', { oui: true });
}
/** Au démarrage : Chrome change parfois l'adresse du téléphone, on la redonne donc au serveur à chaque ouverture. */
async function verifierAbo() {
  try {
    abonne = !!(await (await enregistrement)?.pushManager?.getSubscription());
    if (pushPossible() && Notification.permission === 'granted' && (abonne || garder.lire('revanche-notifs', {}).oui)) await inscrire(false);
  } catch {}
  aboVu = true; peindre();
}
async function notifications() {
  try {
    const r = await navigator.serviceWorker.ready;
    const a = await r.pushManager.getSubscription();
    if (abonne) { recevoir(await api('abonner', { url: a.endpoint, oui: false })); await a.unsubscribe(); abonne = false; garder.ecrire('revanche-notifs', { tard: true }); }
    else {
      if (await Notification.requestPermission() !== 'granted') return dire('Les notifications sont refusées sur ce téléphone.');
      await inscrire(true); dire('Notifications activées, un essai arrive.');
    }
    peindre();
  } catch (err) { dire(err.code ? err.message : 'Ce navigateur n’a pas pu activer les notifications.'); }
}

// --- Appui long : ni menu du navigateur, ni infos du site, ni image ou lien à glisser ---
const texteLibre = c => c.closest?.('input, textarea');
document.addEventListener('contextmenu', e => { if (matchMedia('(pointer: coarse)').matches && !texteLibre(e.target)) e.preventDefault(); });
document.addEventListener('dragstart', e => e.preventDefault());

// --- Gestes -----------------------------------------------------------------
const envoyer = async (route, corps) => { try { recevoir(await api(route, corps)); return true; } catch (err) { dire(err.message); if (err.code === 409) relire(); return false; } };
document.addEventListener('click', async e => {
  const b = e.target.closest('button, a'); if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.dire) { bulle(true, d.dire); Sons.jouer('bulle'); api('dire', { ami: AMI, texte: d.dire }).catch(() => {}); }
  else if (d.revanche) { b.disabled = true; b.textContent = `On attend ${S.autre}…`; if (!await envoyer('revanche', { ami: AMI, jeu: d.revanche, id: S.parties[d.revanche].id })) b.disabled = false; }
  else if ('stop' in d) demanderArret();
  else if (d.arret) {
    b.disabled = true;
    if (d.arret === 'non') retire = S.parties[d.jeu]?.arret?.id;
    if (await envoyer('annuler', { ami: +d.de, jeu: d.jeu, id: d.id, quoi: d.arret }) && d.arret === 'demander' && S.parties[d.jeu]?.arret) dire('Demande envoyée.');
    b.disabled = false; if (b.isConnected) $('#feuille').close();
    feuilleDefi();
  }
  else if ('inviter' in d) feuilleInviter();
  else if ('lien' in d) lienInvitation();
  else if (d.ecran) { const f = document.querySelector('.porte form'); if (f?.elements.email) saisie.email = f.elements.email.value; ecran = d.ecran; porte(); scrollTo(0, 0); }
  else if ('test' in d) { b.disabled = true; dire('Envoi en cours…'); try { dire(`E-mail envoyé à ${(await api('test-mail', {})).a}.`); } catch (err) { dire(err.message); } b.disabled = false; }
  else if ('retirer' in d) { retire = S.defi?.id; if (S.defi) await envoyer('defi', { ami: AMI, id: S.defi.id, oui: false }); }
  else if (d.defier) { b.disabled = true; if (!await envoyer('defier', { ami: AMI, jeu: d.defier, options: opts })) b.disabled = false; }
  else if (d.accepter) { b.disabled = true; if (await envoyer('defi', { ami: +d.de, id: d.accepter, oui: true })) { choisir(+d.de); Sons.jouer('depart'); $('#feuille').close(); if (location.hash) location.replace('#jeu/' + d.jeu); else location.hash = 'jeu/' + d.jeu; peindre(); } }
  else if (d.refuser) { await envoyer('defi', { ami: +d.de, id: d.refuser, oui: false }); }
  else if ('amis' in d) feuilleAmis();
  else if (d.ami) { $('#feuille').close(); choisir(+d.ami); peindre(); }
  else if (d.scene) { const change = d.scene !== jeuScene(); mettreEnScene(d.scene); if (change) changerScene(); } // le jeu s'ouvre par son image ou son bouton, jamais par sa vignette
  else if ('hasard' in d) { const l = Object.keys(NOMS).filter(k => k !== jeuScene()); mettreEnScene(l[Math.floor(Math.random() * l.length)]); $('.jouer').scrollTop = 0; changerScene(); }
  else if ('filtre' in d) { filtre = d.filtre; changerScene(); }
  else if ('regles' in d) $('.regles').scrollIntoView({ behavior: calme.matches ? 'auto' : 'smooth' });
  else if (d.demande) { b.disabled = true; if (await envoyer('demande', { ami: +d.demande, oui: 'oui' in d }) && 'oui' in d) { choisir(+d.demande); peindre(); } }
  else if (d.oter) feuille(`Retirer ${esc(S.amis.find(x => x.id === +d.oter)?.nom)} ?`, 'Vous ne pourrez plus jouer ensemble. Si vous redevenez amis, vous retrouverez vos scores.', `<button class="gros sombre" data-oterai="${d.oter}">Retirer</button><button class="texte" data-fermer>Annuler</button>`);
  else if (d.oterai) { b.disabled = true; await envoyer('retirer', { ami: +d.oterai }); $('#feuille').close(); }
  else if (d.rejoindre) { $('#feuille').close(); await accepterLien(d.rejoindre, +d.de); }
  else if ('son' in d) { Sons.regler(!Sons.muet); if (b.classList.contains('son')) b.outerHTML = boutonSon(); else peindre(); }
  else if ('musique' in d) { Musique.regler(!Musique.allumee); if (b.classList.contains('son')) b.outerHTML = boutonMusique(); else peindre(); }
  else if ('fermer' in d) $('#feuille').close();
  else if ('partager' in d) {
    const url = $('#feuille').dataset.url;
    try { if (navigator.share) await navigator.share({ title: 'Revanche', text: 'On joue ?', url }); else { await navigator.clipboard.writeText(url); dire('Lien copié.'); } } catch {}
  }
  else if (d.mode) { opts.mode = d.mode; garder.ecrire('revanche-options', opts); peindre(); }
  else if (d.carte) { carteVue = d.carte; peindre(); }
  else if ('paquet' in d) { opts.cartes = opts.cartes.includes(carteVue) ? opts.cartes.replace(carteVue, '') : opts.cartes + carteVue; garder.ecrire('revanche-options', opts); peindre(); }
  else if (d.option) { opts[d.option] = +d.val; garder.ecrire('revanche-options', opts); peindre(); }
  else if (d.regle) { opts[d.regle] = !opts[d.regle]; garder.ecrire('revanche-options', opts); peindre(); }
  else if ('notif' in d) notifications();
  else if ('notifTard' in d) { garder.ecrire('revanche-notifs', { tard: true }); peindre(); }
  else if ('sortir' in d) { if (abonne) await notifications(); localStorage.removeItem('revanche-notifs'); flux?.close(); flux = null; await envoyer('deconnexion', {}); }
});
document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, d = Object.fromEntries(new FormData(f)), b = f.querySelector('.gros, .plein');
  if (!FORMULAIRES[f.id] || b?.disabled) return;
  if (b) b.disabled = true;
  try { await FORMULAIRES[f.id](d, f); }
  catch (err) {
    const p = f.querySelector('.erreur');
    if (f.closest('.porte') && !(S?.connecte && S.compte.complet)) { const { mdp, ...reste } = d; saisie = reste; if (d.code) code = d.code; porte(err.message); const m = $('#c-mdp'); if (m && mdp) m.value = mdp; }
    else if (p) { p.textContent = err.message; p.hidden = false; }
    else dire(err.message);
  }
  if (b) b.disabled = false;
});

async function demarrer() {
  const [, quoi, cle] = location.hash.match(/^#([ivm])=([\w-]+)$/) || [];
  for (let n = 0; ; n++) {
    try {
      const v = await api('etat');
      coupure(false);
      if (quoi) history.replaceState(null, '', '/');
      if (v.connecte && quoi !== 'm') { recevoir(v); ecouter(); verifierAbo(); 
        if (quoi === 'v') dire('Ton adresse est déjà confirmée.');
        else if (quoi) try {
          const { de, id } = await api('rejoindre', { jeton: cle });
          if (S.amis.some(x => x.id === id)) { choisir(id); peindre(); dire(`${de} est déjà dans tes amis.`); }
          else feuille(`${esc(de)} t’invite`, 'Accepte pour jouer ensemble.', `<button class="gros sombre" data-rejoindre="${cle}" data-de="${id}">Accepter</button><button class="texte" data-fermer>Plus tard</button>`);
        } catch (err) { dire(err.message); }
        return;
      }
      S = v.connecte ? { connecte: false, installe: true, mail: true } : v;
      jeton = cle || '';
      try {
        if (quoi === 'i') { invit = await api('rejoindre', { jeton }); ecran = 'invitation'; }
        else if (quoi === 'v') return entrer(await api('confirmer', { jeton }));
        else if (quoi === 'm') ecran = 'choisir';
      } catch (err) { if (err.reseau) throw err; peindre(); return porte(err.message); }
      return peindre();
    } catch (err) { coupure(true); await pause(Math.min(1000 * 2 ** n, 8000)); }
  }
}
addEventListener('DOMContentLoaded', demarrer); // une fois tous les jeux chargés : sinon une partie reprise très vite restait vide
