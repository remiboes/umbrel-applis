'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const vue = $('#vue'), feuille = $('#feuille'), toast = $('#toast');
const E = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ICONES = {
  film: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8 5v14M16 5v14M4 12h16"/>', livre: '<path d="M12 7c-2-1.5-4.5-2-8-2v13c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2V5c-3.5 0-6 .5-8 2zM12 7v13"/>',
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c1-4 4-6 7.5-6s6.5 2 7.5 6"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  scan: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 8.5v7M12 8.5v7M16 8.5v7"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 9h.01M15 15h.01M15 9h.01M9 15h.01M12 12h.01"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0112 7.5 4.2 4.2 0 0119.5 10c0 5.4-7.5 10-7.5 10z"/>',
  share: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 19.5c.7-3.5 3.2-5.5 6.5-5.5s5.8 2 6.5 5.5M18 7v6M15 10h6"/>', more: '<path d="M5 12h.01M12 12h.01M19 12h.01"/>',
};
ICONES.tele = '<rect x="3.5" y="7" width="17" height="12" rx="2"/><path d="M8 3l4 4 4-4"/>';
ICONES.cal = '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8.500 3v4M15.500 3v4"/>'; ICONES.filtre = '<path d="M4 7h16M7 12h10M10 17h4"/>'; ICONES.biblio = '<path d="M5 4v16M9.5 4v16M14 4.6l4.8 15"/><path d="M3 20h18"/>';
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONES[n]}</svg>`;
const COULEURS = ['#c93a12', '#2743c9', '#0f6e56', '#8a2a6b', '#8a5a00', '#3d4250'];
const jourIso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dateFr = j => new Date(j + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const net = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/œ/g, 'oe').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

let arreterCamera, niveau = history.state?.p || 0, moi = null, biblio = null, dernierEtat = null, retourArriere = true;
const ecran = { q: '', type: 'tout', resultats: null, tri: 'ajout', cible: null, avec: 0, ami: 0, avecAmi: 0, amiVue: 'avoir' }, positions = {};

/** Le serveur a été mis à jour pendant que la page restait ouverte : on la recharge, une fois par version, sans couper une saisie. */
const VERSION = document.currentScript?.src.split('?v=')[1] || ''; let neuve = '';
function recharger() {
  if (!neuve || neuve === VERSION || feuille.open || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName) || sessionStorage.version === neuve) return false;
  sessionStorage.version = neuve; location.reload(); return true;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && moi?.id) api('moi').then(recharger, () => {}); });
async function api(chemin, methode = 'GET', corps) {
  let r, d; if (methode !== 'GET') { trouvailles.clear(); biblioPerimee = true; }
  try {
    r = await fetch('/api/' + chemin, { method: methode, headers: corps === undefined ? {} : { 'Content-Type': 'application/json' }, body: corps === undefined ? undefined : JSON.stringify(corps) });
    d = await r.json();
  } catch {
    horsLigne(true);
    throw new Error(methode === 'GET' ? "Le serveur est injoignable pour l'instant." : "Hors connexion : ce changement n'a pas été enregistré.");
  }
  horsLigne(!!r.headers.get('X-Hors-Ligne'));
  if (!r.headers.get('X-Hors-Ligne')) neuve = r.headers.get('X-Version') || '';
  if (r.ok) return d;
  if (r.status === 401 && moi?.id && chemin !== 'connexion') { await oublierLocal(); moi = await api('moi'); aller('/'); afficher(); }
  throw new Error(d.erreur || 'Une erreur est survenue.');
}
const horsLigne = oui => { $('#horsligne').hidden = !oui; };
const aller = (chemin, remplace) => { if (remplace) { history.replaceState({ p: niveau }, '', '#' + chemin); afficher(); } else { retourArriere = false; location.hash = chemin; } };
async function oublierLocal() {
  biblio = null; dossier = null; copieDue = false; ecran.q = ''; ecran.resultats = null; localStorage.removeItem('recents');
  if ('caches' in window) await Promise.all(['etagere-data', 'etagere-img'].map(c => caches.delete(c)));
}
let minuterie;
function dire(texte, annuler) {
  clearTimeout(minuterie);
  // un toast placé sous une feuille ouverte serait invisible
  (feuille.open ? feuille : document.body).append(toast);
  $('span', toast).textContent = texte;
  const b = $('button', toast);
  b.hidden = !annuler; b.onclick = async () => { toast.hidden = true; await tenter(annuler); };
  toast.hidden = false; minuterie = setTimeout(() => { toast.hidden = true; }, annuler ? 6000 : 3500);
}
async function tenter(f) { try { return await f(); } catch (err) { dire(err.message); } }

/** Met un morceau d'écran à jour sans recréer ce qui n'a pas changé : rien ne clignote. */
function poser(el, html) { const t = el.cloneNode(false); t.innerHTML = html; enfants(el, t); }
function enfants(a, b) {
  const x = [...a.childNodes], y = [...b.childNodes];
  y.forEach((n, i) => x[i] ? fondre(x[i], n) : a.append(n)); x.slice(y.length).forEach(n => n.remove());
}
function fondre(a, b) {
  if (a.isEqualNode(b)) return;
  if (a.nodeName !== b.nodeName || a.id !== b.id || a.nodeName === 'svg' || a.classList?.contains('couv')) return a.replaceWith(b);
  if (a.nodeType !== 1) { a.data = b.data; return; }
  if ('garde' in a.dataset) return; // rempli par un autre code
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) { a.setAttribute(name, value); if (name === 'value') a.value = value; }
  enfants(a, b);
}
const vues = new Set(); // images déjà affichées : on les redessine tout de suite
document.addEventListener('load', e => { if (e.target.matches?.('.couv img')) vues.add(e.target.getAttribute('src')); }, true);

// --- Morceaux d'écran -------------------------------------------------------
function couv(o, classe = '') {
  const a = Affiches.dessiner(o.titre);
  return `<span class="couv ${classe} ${o.type === 'livre' ? 'livre-c' : ''}" style="color:${a.encre}" aria-hidden="true">${a.svg}<b>${E(o.titre)}</b>${o.image ? `<img src="/img/${E(o.image)}" alt="" ${vues.has('/img/' + o.image) ? 'decoding="sync"' : 'loading="lazy" decoding="async"'}>` : ''}</span>`;
}
document.addEventListener('error', e => { if (e.target.matches?.('.couv img')) e.target.remove(); }, true);
const avatar = (m, classe = '') => `<span class="av ${classe}" style="background:${m.id === moi?.id ? '#3d4250' : COULEURS[m.id % 4]}" title="${E(m.nom)}" aria-hidden="true">${E([...m.nom][0].toUpperCase())}</span>`;
const avatars = ms => `<span class="avs">${ms.slice(0, 4).map(m => avatar(m)).join('')}</span>`;
const pts = n => `<span class="pts" style="--n:${n}" role="img" aria-label="${String(n).replace('.', ',')} sur 5"></span>`;
/** Rayon d'un titre : les animés, films ou séries, ont le leur. */
const sorte = o => o.anime ? 'anime' : o.type;
const nature = o => `<span class="${sorte(o)}"><b>${TYPES[sorte(o)].nom}${o.annee ? ', ' + o.annee : ''}</b></span>`;
const noms = xs => xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' et ' + xs.at(-1);
/** Adresse de la plus belle image d'un titre : image de fond du film, sinon grande affiche. */
const grande = o => o.fond ? '/img/' + o.fond : o.image?.startsWith('tmdb/') ? '/img/tmdbg/' + o.image.slice(5) : o.image ? '/img/' + o.image : '';
const collage = (os, couleur = '#3d4250') => `<div class="collage" style="--c:${E(couleur)}" aria-hidden="true">${os.length ? Array.from({ length: 10 }, (_, i) => couv(os[i % os.length], 'muet')).join('') : ''}</div>`;
const rangAmis = (amis, actif, action, avant = '') => `<div class="gens">${avant}${amis.map(a => action ? `<button data-a="${action}" data-id="${a.id}" aria-pressed="${actif === a.id}">${avatar(a)}${E(a.nom)}</button>` : `<a href="#/ami/${a.id}">${avatar(a)}${E(a.nom)}</a>`).join('')}${action ? '' : `<button data-a="ajouter-ami"><span class="av vide-av">${ic('plus')}</span>Ajouter</button>`}</div>`;
const demandes = ds => ds.map(d => `<div class="tuile">${avatar(d)}<span class="plein"><strong>${E(d.nom)} veut être ton ami</strong><br><span class="sub" style="overflow-wrap:anywhere">${E(d.email)}</span></span><button class="rond" data-a="refuser-ami" data-id="${d.id}" aria-label="Refuser">${ic('x')}</button><button class="rond actif" data-a="accepter-ami" data-id="${d.id}" aria-label="Accepter">${ic('check')}</button></div>`).join('');
const boutonsNoms = ns => `<div class="puces libre">${ns.map(n => `<button class="bt petit bord" data-a="nom">${E(n)}</button>`).join('')}</div>`;
const lienFiche = o => `#/fiche/${o.id}`;
const cartes = (os, types, auteurs) => os.map(o => `<a class="carte" href="${lienFiche(o)}">${couv(o)}<strong>${E(o.titre)}</strong>${auteurs ? `<span class="sub">${E(o.createur.split(',')[0] || 'Auteur inconnu')}</span>` : o.note ? pts(o.note) : o.type === 'serie' && o.statut === 'encours' && o.suivi?.total ? `<span class="sub">${ouEnEst(o)}</span>` : types ? `<span class="sub">${TYPES[sorte(o)].nom}</span>` : ''}</a>`).join('');
const titre = (t, droite = '') => `<div class="entre"><h1>${t}</h1>${droite}</div>`;
const lienTitre = (t, h) => `<div class="entre"><h2>${t}</h2><a class="lien" href="#/${h}">Tout voir</a></div>`;
const vide = (t, p, action = '') => `<div class="vide"><h2>${t}</h2><p>${p}</p>${action}</div>`;
const ouvrir = (html, meme) => { arreterCamera?.(); if (meme && feuille.open && $('.choix', feuille)) poser(feuille, html); else feuille.innerHTML = html; if (!feuille.open) feuille.showModal(); };
const fermer = () => feuille.close();
const tete = t => `<div class="entre" style="margin-bottom:16px"><h2>${t}</h2><button class="rond" data-a="fermer" aria-label="Fermer">${ic('x')}</button></div>`;
const champ = (nom, label, attrs = '', valeur = '') => `<label>${label}<input name="${nom}" value="${E(valeur)}" ${attrs}></label>`;
const mdpChamp = (label, auto, nom = 'mdp') => champ(nom, label, `type="password" autocomplete="${auto}" required ${auto === 'new-password' ? 'minlength="8" placeholder="8 caractères minimum"' : ''} maxlength="200"`);
const formulaire = (action, champs, bouton) => `<form data-f="${action}">${champs}<p class="err" role="alert" hidden></p><button class="bt fort">${bouton}</button></form>`;
const mail = (v = '') => champ('email', 'Adresse e-mail', 'type="email" autocomplete="email" inputmode="email" required maxlength="254"', v);

let biblioPerimee = false;
async function maBiblio(frais) { if (!biblio || frais || biblioPerimee) { biblioPerimee = false; biblio = await api('bibliotheque'); } return biblio; }
const TYPES = {
  film: { nom: 'Film', des: 'films' },
  serie: { nom: 'Série', des: 'séries' },
  anime: { nom: 'Animé', des: 'animés' },
  livre: { nom: 'Livre', des: 'livres' },
};
const STATUTS = {
  film: [['envie', 'À voir'], ['encours', 'En cours'], ['fini', 'Déjà vu']],
  serie: [['envie', 'À voir'], ['encours', 'En cours'], ['fini', 'Déjà vue']],
  livre: [['envie', 'À lire'], ['encours', 'En cours'], ['fini', 'Lu']],
};
const nomStatut = (type, st) => STATUTS[type].find(x => x[0] === st)?.[1];
const range = (type, st) => o => sorte(o) === type && o.statut === st;
/** Avec qui : ceux qui l'ont vu avec toi si c'est vu, sinon ceux avec qui c'est prévu. */
const avecQui = o => o.statut === 'fini' ? o.ensemble : o.avec;
const episode = ([s, e]) => `Saison ${s}, épisode ${e}`;
const barre = n => `<span class="barre" role="img" aria-label="${n} %"><i style="width:${n}%"></i></span>`;
/** Où on en est, en quelques mots. */
const heures = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
/** Avancement d'un film ou d'un livre : en minutes ou en pages quand on connaît le total, sinon en pourcentage. */
const total = o => (o.type === 'livre' ? o.pages : o.duree) || 100;
const posTexte = (o, v) => o.type === 'livre' ? o.pages ? `page ${v} sur ${o.pages}` : `${v} %` : o.duree ? `${heures(v)} sur ${heures(o.duree)}` : `${v} %`;
function champPos(o, progres, id) {
  const max = total(o), v = Math.round(max * progres / 100);
  return o.type === 'livre' && o.pages ? `<label class="page">Page <input type="number" inputmode="numeric" id="${id}" data-max="${max}" min="0" max="${max}" value="${v || ''}" placeholder="0"> sur ${max}</label>`
    : `<label class="champ"><span id="${id}-t">${posTexte(o, v)}</span><input type="range" id="${id}" data-max="${max}" min="0" max="${max}" step="1" value="${v}" style="accent-color:var(--${o.type});height:36px"></label>`;
}
const ouEnEst = o => o.type === 'serie' && o.suivi?.total ? o.suivi.suite ? episode(o.suivi.suite) : 'À jour' : o.type === 'livre' ? o.pages && o.progres ? `Encore ${Math.round(o.pages * (100 - o.progres) / 100)} pages environ` : E(o.createur) : o.duree && o.progres ? `Encore ${heures(Math.round(o.duree * (100 - o.progres) / 100))}` : 'À finir';
const reprise = o => `<div class="tuile"><a class="ligne plein" href="${lienFiche(o)}">${couv(o, 'c52')}<span class="plein pile" style="gap:8px"><span><strong>${E(o.titre)}</strong><br><span class="sub">${o.nouveau ? '<b class="neuf">Nouvel épisode</b> ' : ''}${ouEnEst(o)}</span></span>${o.type === 'livre' || o.progres ? barre(Math.round(o.progres)) : o.suivi?.total ? barre(Math.round(100 * o.suivi.vus / o.suivi.total)) : ''}</span></a>${o.type === 'livre' ? '' : `<button class="bt petit clair2" data-a="${o.suivi?.suite ? 'episode-suivant' : 'terminer'}" data-id="${o.id}" aria-label="${o.suivi?.suite ? episode(o.suivi.suite) + ' vu' : 'Terminé'} : ${E(o.titre)}">${ic('check')}Vu</button>`}</div>`;
/** Une série dont tous les épisodes sortis sont vus : rien à reprendre pour l'instant. */
const aJour = o => o.type === 'serie' && !!o.suivi?.total && !o.suivi.suite;
const tuileAJour = o => `<div class="tuile"><a class="ligne plein" href="${lienFiche(o)}">${couv(o, 'c52')}<span class="plein"><strong>${E(o.titre)}</strong><br><span class="sub">${o.prochain >= jourIso() ? `Prochain épisode le ${dateFr(o.prochain)}` : 'Pas de nouvel épisode annoncé'}</span></span></a></div>`;
/** Les titres en cours se lisent en liste : où on en est, et le bouton pour avancer. */
function listeEnCours(rs) {
  const suite = rs.filter(o => !aJour(o)), finis = rs.filter(aJour);
  return (suite.length ? `<section class="pile"><h2>À reprendre</h2>${suite.map(reprise).join('')}</section>` : '') + (finis.length ? `<section class="pile"><h2>À jour</h2>${finis.map(tuileAJour).join('')}</section>` : '');
}
const VERBES = { tout: ['Envies', 'En cours', 'Terminés'], film: ['À voir', 'En cours', 'Vus'], serie: ['À voir', 'En cours', 'Vues'], anime: ['À voir', 'En cours', 'Vus'], livre: ['À lire', 'En cours', 'Lus'] };
const TRIS = { ajout: 'Récents', titre: 'Titre', auteur: 'Auteur', note: 'Note', annee: 'Année' };
/** Nom de famille du premier auteur ou réalisateur. */
const famille = o => { const n = net(o.createur.split(',')[0]).split(' '); return `${n.at(-1)} ${n.join(' ')}`.trim(); };
const SOLO = -1, aVoir = o => o.type === 'film' && o.statut === 'envie'; // films proposés sur l'accueil, animés compris
async function collection(arg = '') {
  const [b, am] = await Promise.all([maBiblio(true), api('amis')]), [t, s] = arg.split('-'), type = TYPES[t] ? t : 'tout', st = ['envie', 'encours', 'fini'].includes(s) ? s : '';
  if (ecran.rayon !== 'collection') Object.assign(ecran, { rayon: 'collection', ...SANS_FILTRE, filtre: '' });
  ecran.genres ||= [];
  if (ecran.ami !== SOLO && !am.amis.some(a => a.id === ecran.ami)) ecran.ami = 0;
  const duType = b.filter(o => type === 'tout' || sorte(o) === type), lien = (ty, x) => `/collection/${ty}${x ? '-' + x : ''}`;
  if (type === 'anime' || type === 'livre') ecran.anim = '';
  ecran.genres = ecran.genres.filter(g => duType.some(o => o.genres.includes(g)));
  ecran.col = { b, duType, type, st, amis: am.amis, lien };
  apres(remplirRayon);
  if (!b.length) return titre('Collection') + vide('Ta collection est vide', 'Cherche un film, une série ou un livre, puis choisis où le ranger.', `<a class="bt fort" href="#/rechercher">${ic('plus')}Ajouter un titre</a>`);
  return `${titre('Collection')}<div class="cherche"><label>${ic('search')}<input id="filtre" type="search" enterkeyhint="search" autocomplete="off" spellcheck="false" aria-label="Chercher dans ta collection" placeholder="Titre, auteur, genre" value="${E(ecran.filtre)}"></label><button class="rond filtrer" id="filtrer" data-garde data-a="filtrer" aria-label="Filtrer et trier"></button></div>
  <div class="pile" id="filtres" style="gap:16px"><div class="segment cinq">${[['tout', 'Tout'], ['film', 'Films'], ['serie', 'Séries'], ['anime', 'Animés'], ['livre', 'Livres']].map(([k, l]) => `<button data-a="onglet" data-v="${lien(k, st)}" aria-pressed="${k === type}">${l}</button>`).join('')}</div>
    <div class="etats" id="etats" data-garde></div><div class="puces" id="actifs" data-garde hidden></div></div>
  <div id="grille" data-garde aria-live="polite"></div>`;
}
const SANS_FILTRE = { anim: '', genres: [], ami: 0, favoris: false };
/** Le titre passe-t-il les filtres choisis ? « sauf » en ignore un, pour savoir ce qu'il proposerait. */
const passe = (o, sauf) => (!ecran.favoris || o.favori) && (!ecran.anim || (ecran.anim === 'oui') === (!!o.anime || o.genres.includes('Animation')))
  && (!ecran.ami || (ecran.ami === SOLO ? !avecQui(o).length : avecQui(o).includes(ecran.ami))) && (sauf === 'genres' || ecran.genres.every(g => o.genres.includes(g)));
const filtresActifs = () => [ecran.anim && ['anim', '', ecran.anim === 'oui' ? 'Animation' : 'Sans animation'], ...ecran.genres.map(g => ['genre', g, g]),
  ecran.ami && ['qui', 0, ecran.ami === SOLO ? 'En solo' : 'Avec ' + ecran.col.amis.find(a => a.id === ecran.ami)?.nom], ecran.favoris && ['favoris', '', 'Favoris']].filter(Boolean);
function feuilleFiltres() {
  const { duType, st, type, amis } = ecran.col, duRayon = duType.filter(o => !st || o.statut === st), n = duRayon.filter(o => passe(o)).length, compte = {};
  duRayon.filter(o => passe(o, 'genres') && ecran.genres.every(g => o.genres.includes(g))).forEach(o => o.genres.forEach(g => { if (g !== 'Animation') compte[g] = (compte[g] || 0) + 1; }));
  const gs = [...new Set([...ecran.genres, ...Object.keys(compte).sort((x, y) => compte[y] - compte[x] || x.localeCompare(y, 'fr'))])], vus = ecran.tousGenres ? gs : gs.slice(0, Math.max(6, ecran.genres.length));
  const puce = (a, v, l, oui) => `<button class="bt petit bord" data-a="${a}" data-v="${E(v)}" aria-pressed="${!!oui}">${l}</button>`, bloc = (t, h) => `<div class="pile" style="gap:10px"><b>${t}</b>${h}</div>`;
  ouvrir(`<div class="pile choix" style="gap:20px"><div class="entre"><h2>Filtrer et trier</h2>${filtresActifs().length ? '<button class="lien" data-a="sans-filtre">Tout effacer</button>' : `<button class="rond" data-a="fermer" aria-label="Fermer">${ic('x')}</button>`}</div>
    ${type === 'anime' || type === 'livre' ? '' : bloc('Animation', `<div class="segment">${[['', 'Tous'], ['oui', 'Seulement'], ['non', 'Sans']].map(([k, l]) => `<button data-a="anim" data-v="${k}" aria-pressed="${ecran.anim === k}">${l}</button>`).join('')}</div>`)}
    ${gs.length ? bloc('Genre', `<div class="puces libre">${vus.map(g => puce('genre', g, E(g), ecran.genres.includes(g))).join('')}${gs.length > vus.length ? puce('tous-genres', '', 'Tous les genres') : ''}</div>`) : ''}
    ${amis.length ? bloc(st === 'fini' ? 'Vu avec' : 'Avec', `<div class="puces libre">${[{ id: 0, nom: 'Tous' }, { id: SOLO, nom: 'En solo' }, ...amis].map(a => puce('qui', a.id, E(a.nom), ecran.ami === a.id)).join('')}</div>`) : ''}
    ${bloc('Trier par', `<div class="puces libre">${Object.entries(TRIS).map(([k, l]) => puce('tri', k, l, ecran.tri === k)).join('')}</div>`)}
    <div class="ligne" style="gap:10px"><button class="bt bord" data-a="favoris" aria-pressed="${!!ecran.favoris}">${ic('heart')}Favoris</button><button class="bt fort plein" data-a="fermer">${n ? `Voir ${pluriel(n, 'titre')}` : 'Aucun titre'}</button></div></div>`, true);
}
/** Après un changement de filtre : la page derrière suit, et la feuille si elle est ouverte. */
const refiltrer = () => { ecran.dessiner(); if (feuille.open) feuilleFiltres(); };

function champRecherche() {
  apres(chercher);
  return `<div class="pile" style="gap:16px"><div class="cherche"><label>${ic('search')}<input id="q" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="200" aria-label="Titre, auteur, acteur ou réalisateur" placeholder="Titre, auteur, acteur" value="${E(ecran.q)}"></label><button class="rond" data-a="scanner" aria-label="Scanner le code-barres d'un livre">${ic('scan')}</button></div>
    <div class="puces">${[['tout', 'Tout'], ['film', 'Films'], ['serie', 'Séries'], ['anime', 'Animés'], ['livre', 'Livres']].map(([k, l]) => `<button class="bt petit" data-a="type" data-v="${k}" aria-pressed="${ecran.type === k}">${l}</button>`).join('')}</div></div><div id="res" data-garde aria-live="polite"></div>`;
}
const boutonAjout = (r, n) => {
  const la = ecran.cible ? r.id && ecran.cible.ids.has(r.id) : r.statut, texte = ecran.cible ? 'Ajouté' : nomStatut(r.type, r.statut);
  return `<button class="bt petit ajout ${la ? 'la' : ''}" data-a="ajout" data-n="${n}" aria-label="${la ? (ecran.cible ? 'Enlever de la liste' : texte + ', modifier') : 'Ajouter'} : ${E(r.titre)}">${la ? ic('check') + texte : 'Ajouter'}</button>`;
};

// --- Sorties -----------------------------------------------------------------
const cap = s => s[0].toUpperCase() + s.slice(1), jourPlus = n => { const d = new Date(); d.setDate(d.getDate() + n); return jourIso(d); };
const enDate = (j, f) => new Date(j + 'T12:00').toLocaleDateString('fr-FR', f);
/** « Aujourd'hui », « Demain », « Vendredi », puis la date. */
const nomJour = j => j === jourIso() ? "Aujourd'hui" : j === jourPlus(1) ? 'Demain' : cap(enDate(j, { weekday: 'long' }));
const jourEntier = j => enDate(j, { ...(j <= jourPlus(1) && j >= jourIso() && { weekday: 'long' }), day: 'numeric', month: 'long', ...(j.slice(0, 4) !== jourIso().slice(0, 4) && { year: 'numeric' }) });
const jourCourt = j => j <= jourPlus(1) ? nomJour(j) : j < jourPlus(7) ? `${nomJour(j)} ${+j.slice(8)}` : jourEntier(j);
const quoi = o => o.quoi === 'episode' ? o.nombre > 1 ? `Saison ${o.saison}, ${o.nombre} épisodes` : episode([o.saison, o.episode]) : { cinema: 'Au cinéma', vod: 'En VOD', monde: 'Date mondiale, pas encore de date en France' }[o.quoi];
const sortieTuile = o => `<div class="tuile"><a class="ligne plein" href="${lienFiche(o)}">${couv(o, 'c52')}<span class="plein"><strong>${E(o.titre)}</strong><br><span class="sub">${quoi(o)}</span><br><span style="font-size:14px" class="${sorte(o)}"><b>${TYPES[sorte(o)].nom}</b></span></span></a></div>`;
const journeeSorties = (j, os) => `<section class="pile"><h2 class="jour">${nomJour(j)} <span class="sub">${jourEntier(j)}</span></h2>${os.length ? os.map(sortieTuile).join('') : '<p class="sub">Rien de prévu ce jour-là.</p>'}</section>`;
function agenda(os) {
  const jours = [...new Set(os.map(o => o.date))].filter(j => j >= jourIso());
  return jours.length ? jours.map(j => journeeSorties(j, os.filter(o => o.date === j))).join('') : vide('Aucune date annoncée', 'Les prochains épisodes de tes séries et les films que tu veux voir s’afficheront ici dès que leur date est connue.');
}
function calendrier(os) {
  const m = ecran.mois ||= jourIso().slice(0, 7), [a, mo] = m.split('-').map(Number), debut = new Date(a, mo - 1, 1), vides = (debut.getDay() + 6) % 7, nb = new Date(a, mo, 0).getDate();
  const par = {}; os.forEach(o => (par[o.date] ||= []).push(o));
  const jours = Array.from({ length: nb }, (_, k) => `${m}-${String(k + 1).padStart(2, '0')}`);
  const choisi = ecran.jour?.startsWith(m) ? ecran.jour : ecran.jour = m === jourIso().slice(0, 7) ? jourIso() : jours.find(j => par[j]) || jours[0];
  return `<div class="entre"><button class="rond" data-a="mois" data-v="-1" aria-label="Mois précédent">${ic('back')}</button><h2>${cap(debut.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }))}</h2><button class="rond suivant" data-a="mois" data-v="1" aria-label="Mois suivant">${ic('back')}</button></div>
    <div class="cal">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => `<small aria-hidden="true">${x}</small>`).join('')}${'<i></i>'.repeat(vides)}${jours.map(j => { const t = [...new Map((par[j] || []).map(o => [o.id, o])).values()]; return `<button data-a="jour-cal" data-v="${j}" aria-pressed="${j === choisi}" ${j === jourIso() ? 'class="auj"' : ''} aria-label="${enDate(j, { weekday: 'long', day: 'numeric', month: 'long' })}${t.length ? ', ' + pluriel(t.length, 'sortie') : ''}">${+j.slice(8)}<span class="mini-c">${t.length > 2 ? couv(t[0], 'muet') + `<b>+${t.length - 1}</b>` : t.map(o => couv(o, 'muet')).join('')}</span></button>`; }).join('')}</div>
    ${journeeSorties(choisi, par[choisi] || [])}`;
}

// --- Écrans -----------------------------------------------------------------
const PAGES = {
  async sorties(mode) {
    const mois = mode === 'mois', t = ecran.sorties ||= 'tout', os = (await api('sorties')).filter(o => t === 'tout' || sorte(o) === t);
    return `<div class="ligne"><button class="rond" data-a="retour" aria-label="Retour">${ic('back')}</button><h1 class="plein">Sorties</h1><button class="rond" data-a="onglet" data-v="/sorties${mois ? '' : '/mois'}" aria-label="${mois ? 'Voir en liste' : 'Voir le mois'}">${ic(mois ? 'list' : 'cal')}</button></div>
      <div class="segment">${[['tout', 'Tout'], ['serie', 'Séries'], ['anime', 'Animés'], ['film', 'Films']].map(([k, l]) => `<button data-a="sorties-type" data-v="${k}" aria-pressed="${k === t}">${l}</button>`).join('')}</div>${mois ? calendrier(os) : agenda(os)}`;
  },
  '': async () => {
    const [b, ls, am, so] = await Promise.all([maBiblio(true), api('listes'), api('amis'), api('sorties').catch(() => [])]);
    const avec = am.amis.find(a => a.id === ecran.avec), pour = o => !avec || o.avec.includes(avec.id);
    const voir = b.filter(aVoir).filter(pour), animes = b.filter(range('anime', 'envie')).filter(pour), films = b.filter(range('film', 'envie')).filter(pour), cours = b.filter(o => o.statut === 'encours' && !aJour(o)).filter(pour).sort((x, y) => y.maj - x.maj), series = b.filter(range('serie', 'envie')).filter(pour), lire = b.filter(range('livre', 'envie'));
    const o = voir.find(x => x.id === ecran.hero) || voir[Math.floor(Math.random() * voir.length)];
    ecran.hero = o?.id; ecran.heros = o;
    const bientot = so.filter((x, k) => x.date >= jourIso() && so.findIndex(y => y.id === x.id && y.date >= jourIso()) === k && (!avec || b.some(y => y.id === x.id && pour(y)))).slice(0, 12);
    if (b.some(x => x.type === 'serie' && x.statut !== 'envie')) window.EtagereAndroid?.notifications?.(); // demandé une seule fois par l'appli
    const soir = new Date().getHours() < 5 || new Date().getHours() >= 17 ? 'Ce soir' : "Aujourd'hui", fond = o && grande(o);
    const duree = o?.duree ? `${Math.floor(o.duree / 60)} h ${String(o.duree % 60).padStart(2, '0')}` : '';
    return `<section class="hero">${o ? (fond ? `<img class="hfond" src="${E(fond)}" alt="">` : `<div class="hfond">${Affiches.dessiner(o.titre).svg}</div>`) : collage(b.slice(0, 10))}
      <div class="htexte">${o ? `<a href="${lienFiche(o)}"><span>${soir}${avec ? ' avec ' + E(avec.nom) : ''}</span><h1>${E(o.titre)}</h1><span>${[o.annee, duree, E(o.createur)].filter(Boolean).join(', ')}</span></a><div class="ligne"><button class="bt plein clair" data-a="regarder">${avec ? 'On le regarde' : 'Je le regarde'}</button>${voir.length > 1 ? `<button class="bt verre" data-a="autre">${ic('dice')}Un autre</button>` : ''}</div>`
        : `<div><span>${soir}${avec ? ' avec ' + E(avec.nom) : ''}</span><h1>${avec ? "Rien à voir ensemble pour l'instant" : 'On regarde quoi ?'}</h1></div><a class="bt clair" href="#/rechercher${avec ? '/' + avec.id : ''}">${ic('plus')}Ajouter un film</a>`}</div></section>
    ${am.amis.length ? rangAmis(am.amis, avec?.id || 0, 'avec', `<button data-a="avec" data-id="0" aria-pressed="${!avec}">${avatar(moi)}Moi</button>`) : ''}
    ${demandes(am.demandes)}
    ${!window.EtagereAndroid || EtagereAndroid.reglerNotifications ? '' : `<a class="avis-conf" href="/etagere.apk?v=4"><span class="plein"><b>Nouvelle version de l’appli</b><br>Pour être prévenu quand un épisode sort. Ouvre ensuite le fichier téléchargé.</span><b>Installer</b></a>`}
    ${moi.admin && (!moi.reglages.tmdb || !moi.reglages.mail) ? `<a class="avis-conf" href="#/reglages"><span class="plein"><b>Termine l'installation</b><br>Il reste ${[!moi.reglages.tmdb && 'la recherche de films et de séries', !moi.reglages.mail && "l'envoi d'e-mails"].filter(Boolean).join(' et ')} à activer.</span><b>Ouvrir</b></a>` : ''}
    ${carteCopie()}
    ${cours.length ? `<section class="pile">${avec ? '<h2>Reprendre</h2>' : lienTitre('Reprendre', 'collection/tout-encours')}${cours.slice(0, avec ? 50 : 4).map(reprise).join('')}</section>` : ''}
    ${bientot.length ? `<section class="pile">${lienTitre('Bientôt', 'sorties')}<div class="defile">${bientot.map(o => `<a class="carte" href="${lienFiche(o)}">${couv(o)}<strong>${E(o.titre)}</strong><span class="sub">${jourCourt(o.date)}</span></a>`).join('')}</div></section>` : ''}
    ${am.nouveau.length ? `<section class="pile"><h2>Ajouté par tes amis</h2><div class="defile">${am.nouveau.map(o => `<a class="carte" href="${lienFiche(o)}"><span class="pose">${couv(o)}<span class="par">${avatar({ id: o.par, nom: o.nom })}</span></span><strong>${E(o.titre)}</strong></a>`).join('')}</div></section>` : ''}
    ${series.length ? `<section class="pile">${avec ? `<h2>Séries à voir avec ${E(avec.nom)}</h2>` : lienTitre('Séries à voir', 'collection/serie-envie')}<div class="defile">${cartes(series.slice(0, 15))}</div></section>` : ''}
    ${animes.length ? `<section class="pile">${avec ? `<h2>Animés à voir avec ${E(avec.nom)}</h2>` : lienTitre('Animés à voir', 'collection/anime-envie')}<div class="defile">${cartes(animes.slice(0, 15))}</div></section>` : ''}
    ${films.some(x => x !== o) ? `<section class="pile">${avec ? `<div class="entre"><h2>Films à voir avec ${E(avec.nom)}</h2><a class="lien" href="#/ami/${avec.id}">Tout voir</a></div>` : lienTitre('Films à voir', 'collection/film-envie')}<div class="defile">${cartes(films.filter(x => x !== o).slice(0, 15))}</div></section>` : ''}
    ${lire.length ? `<section class="pile">${lienTitre('À lire', 'collection/livre-envie')}<div class="defile">${cartes(lire.slice(0, 15))}</div></section>` : ''}`;
  },

  collection,

  async ajouter(id) {
    const l = await api('listes/' + id);
    if (ecran.cible?.id !== l.id) { ecran.q = ''; ecran.memoire = null; }
    ecran.cible = { id: l.id, nom: l.nom, ids: new Set(l.elements.map(e => e.id)) };
    return `<div class="avis-conf" style="background:${E(l.couleur)};color:#fff"><span class="plein">Tu ajoutes dans<br><b>${E(l.nom)}</b></span><button class="bt petit" style="background:#fff;color:#17181c" data-a="retour-liste" data-v="/liste/${l.id}">Terminé</button></div>${champRecherche()}`;
  },
  async rechercher(ami) {
    if (ecran.cible) { ecran.cible = null; ecran.q = ''; ecran.memoire = null; }
    const avec = ami && (await api('amis')).amis.find(a => a.id === +ami); ecran.avecAmi = avec ? avec.id : 0;
    if (avec) return `<div class="ligne"><button class="rond" data-a="retour" aria-label="Retour">${ic('back')}</button><h1 class="plein" style="font-size:26px">Ajouter avec ${E(avec.nom)}</h1></div>${champRecherche()}`;
    return titre('Ajouter') + champRecherche();
  },

  async listes() {
    const ls = await api('listes');
    return `${titre('Listes')}
    <section class="pile"><div class="entre"><span class="sub">${ls.length ? pluriel(ls.length, 'liste') : ''}</span><button class="bt petit" data-a="nouvelle-liste">${ic('plus')}Nouvelle</button></div>${ls.length ? `<div class="murs">${ls.map(l => `<a class="mur" href="#/liste/${l.id}">${collage(l.apercu, l.couleur)}<span class="mtexte"><strong>${E(l.nom)}</strong><span>${pluriel(l.nombre, 'titre')}</span></span>${l.membres.length > 1 ? avatars(l.membres) : ''}</a>`).join('')}</div>` : vide('Pas encore de liste', 'Soirées ciné, lectures de vacances... Une liste peut être pour toi, ou partagée avec plusieurs personnes.')}</section>`;
  },

  async ami(id) {
    const a = await api('amis/' + id), v = ecran.amiVue;
    const groupes = { avoir: a.elements.filter(e => e.type !== 'livre' && !e.vu), vus: a.elements.filter(e => e.type !== 'livre' && e.vu), livres: a.elements.filter(e => e.type === 'livre') }, os = groupes[v];
    dernierEtat = { ...a, ami: true, elements: groupes.avoir.map(e => ({ ...e, votes: 0 })) };
    return `<div class="entre"><button class="rond" data-a="retour" aria-label="Retour">${ic('back')}</button><button class="rond" data-a="menu-ami" aria-label="Options">${ic('more')}</button></div>
    <div class="ligne" style="gap:16px"><span class="avs grands">${avatar(moi)}${avatar(a)}</span><div class="plein"><h1 style="font-size:28px">${E(a.nom)} et toi</h1><p class="sub">${groupes.vus.length ? pluriel(groupes.vus.length, groupes.vus.every(e => e.type === 'film') ? 'film' : 'titre') + ` vu${groupes.vus.length > 1 ? 's' : ''} ensemble` : 'Vos titres en commun'}</p></div></div>
    <div class="segment">${[['avoir', 'À voir'], ['vus', 'Vus'], ['livres', 'Livres']].map(([k, l]) => `<button data-a="ami-vue" data-v="${k}" aria-pressed="${k === v}">${l} <span>${groupes[k].length}</span></button>`).join('')}</div>
    <div class="ligne" style="gap:10px">${v === 'avoir' && os.length > 1 ? `<button class="bt fort plein" data-a="choisir">${ic('dice')}Choisir pour nous</button><a class="rond gros" href="#/rechercher/${a.id}" aria-label="Ajouter avec ${E(a.nom)}">${ic('plus')}</a>` : `<a class="bt fort plein" href="#/rechercher/${a.id}">${ic('plus')}Ajouter avec ${E(a.nom)}</a>`}</div>
    ${os.length ? `<div class="grille g2">${os.map(e => `<a class="carte" href="${lienFiche(e)}">${couv(e)}<strong>${E(e.titre)}</strong><span class="sub">${v === 'vus' ? (e.note || e.sa_note ? [e.note && `Toi ${String(e.note).replace('.', ',')}`, e.sa_note && `${E(a.nom)} ${String(e.sa_note).replace('.', ',')}`].filter(Boolean).join(', ') : e.jour ? dateFr(e.jour) : 'Pas encore noté') : `${e.statut === 'encours' ? 'En cours' : e.type === 'serie' ? 'Série' : 'À voir'}, ajouté par ${e.par === moi.id ? 'toi' : E(a.nom)}`}</span></a>`).join('')}</div>`
      : vide({ avoir: 'Rien à voir ensemble', vus: 'Rien de vu ensemble', livres: 'Aucun livre en commun' }[v], `Quand tu ajoutes un titre, choisis ${E(a.nom)} dans « Avec qui ? ».`)}`;
  },

  async liste(id) {
    const l = await api('listes/' + id); dernierEtat = l;
    const autres = l.membres.filter(m => m.id !== moi.id).map(m => E(m.nom)), noms = Object.fromEntries(l.membres.map(m => [m.id, m]));
    const mot = { film: 'film', serie: 'série', livre: 'livre' }[l.elements.every(e => e.type === l.elements[0].type) && l.elements[0]?.type] || (l.elements.length ? 'titre' : 'film');
    const reste = l.elements.filter(e => !e.fait), faits = l.elements.filter(e => e.fait);
    const carte = e => `<div class="carte ${e.fait ? 'fait' : ''}"><span class="pose"><a href="${lienFiche(e)}" aria-label="${E(e.titre)}">${couv(e)}</a>${autres.length && noms[e.par] ? `<span class="par">${avatar(noms[e.par])}</span>` : ''}<button class="pt-menu" data-a="menu-element" data-id="${e.id}" aria-label="Options pour ${E(e.titre)}">${ic('more')}</button>
      ${autres.length && !e.fait ? `<button class="envie ${e.vote ? 'oui' : ''}" data-a="vote" data-id="${e.id}" aria-label="${e.vote ? 'Retirer ton envie' : 'Ça te tente aussi'} : ${E(e.titre)}">${ic('heart')}${e.votes}</button>` : ''}</span><strong>${E(e.titre)}</strong></div>`;
    return `<header class="liste-haut">${collage(l.elements.slice(0, 10), l.couleur)}<div class="entre"><button class="rond verre" data-a="retour" aria-label="Retour">${ic('back')}</button><button class="rond verre" data-a="menu-liste" aria-label="Options de la liste">${ic('more')}</button></div>
      <div><h1>${E(l.nom)}</h1><div class="ligne" style="margin-top:12px;gap:10px">${autres.length ? avatars(l.membres) : ''}<span>${pluriel(l.elements.length, mot)}${autres.length ? ' avec ' + (autres.length < 3 ? autres.join(' et ') : autres.length + ' personnes') : ''}</span></div></div></header>
    <div class="ligne" style="gap:10px">${reste.length > 1 ? `<button class="bt fort plein" data-a="choisir">${ic('dice')}Choisir pour ${autres.length ? 'nous' : 'moi'}</button><a class="rond gros" href="#/ajouter/${l.id}" aria-label="Ajouter dans cette liste">${ic('plus')}</a>` : `<a class="bt fort plein" href="#/ajouter/${l.id}">${ic('plus')}Ajouter dans cette liste</a>`}<button class="rond gros" data-a="inviter" aria-label="Inviter quelqu'un">${ic('share')}</button></div>
    ${l.elements.length ? `<div class="grille g2">${reste.map(carte).join('')}</div>` : vide('La liste est vide', 'Ajoute des films, des séries ou des livres, seul ou avec les personnes que tu invites.')}
    ${faits.length ? `<section class="pile"><h2>${mot === 'film' ? 'Déjà vus' : mot === 'série' ? 'Déjà vues' : mot === 'livre' ? 'Déjà lus' : 'Terminés'}</h2><div class="grille">${faits.map(carte).join('')}</div></section>` : ''}`;
  },

  async fiche(id) {
    const o = await api('oeuvres/' + id); dernierEtat = o;
    const i = o.infos, film = o.type !== 'livre', serie = o.type === 'serie', s = o.suivi, st = s?.statut;
    const duree = i.duree ? `${i.duree >= 60 ? Math.floor(i.duree / 60) + ' h ' : ''}${i.duree % 60 ? String(i.duree % 60).padStart(i.duree >= 60 ? 2 : 1, '0') + (i.duree < 60 ? ' min' : '') : ''}`.trim() : '';
    const dedans = o.listes.filter(l => l.dedans);
    const communs = o.amis.filter(a => a.vu !== null);
    return `<div class="fiche-haut ${i.fond ? 'net' : ''}">${i.fond || o.image ? `<div class="flou" style="background-image:url('/img/${E(i.fond || o.image)}')"></div>` : ''}<button class="rond g" data-a="retour" aria-label="Retour">${ic('back')}</button>${s ? `<button class="rond d ${s.favori ? 'coeur film' : ''}" data-a="favori" aria-label="${s.favori ? 'Retirer des favoris' : 'Ajouter aux favoris'}">${ic('heart')}</button>` : ''}${couv(o)}</div>
    <div><h1>${E(o.titre)}</h1><p class="sub" style="font-size:16px;margin-top:6px">${[o.annee, E(o.createur), duree, i.saisons?.length ? pluriel(i.saisons.length, 'saison') + (i.terminee ? ', terminée' : '') : '', i.pages ? i.pages + ' pages' : ''].filter(Boolean).join(', ')}</p>${i.genres?.length ? `<p class="sub">${E(i.genres.join(', '))}</p>` : ''}</div>
    ${st ? `<button class="tuile" style="text-align:left" data-a="classer">${ic('check')}<span class="plein"><span class="sub">Rangé dans</span><br><strong>${nomStatut(o.type, st)}${communs.length ? ', avec ' + E(noms(communs.map(a => a.nom))) : ''}</strong></span>${communs.length ? avatars(communs) : ''}<span class="lien">Modifier</span></button>` : `<button class="bt fort" data-a="classer">${ic('plus')}Ajouter</button>`}
    ${serie && i.saisons?.length ? blocEpisodes(o, communs) : ''}
    ${st === 'encours' && !(serie && i.saisons?.length) && film ? `<button class="bt" data-a="terminer" data-id="${o.id}">${ic('check')}J'ai fini</button>` : ''}
    ${st === 'encours' && !serie ? `<section class="pile" style="gap:10px"><h2>Où en es-tu ?</h2>${champPos({ type: o.type, pages: i.pages, duree: i.duree }, s.progres, 'progres')}</section>` : ''}
    ${st === 'fini' ? `<section class="pile"><h2>Ta note</h2><div class="ligne"><div class="etoiles">${pts(s.note || 0)}<input type="range" id="note" min="0" max="5" step="0.5" value="${s.note || 0}" aria-label="Ta note sur 5"></div><b id="ntxt">${s.note ? String(s.note).replace('.', ',') : ''}</b></div>
      ${s.avis ? `<p class="resume">${E(s.avis)}</p>` : ''}<div class="puces libre"><button class="bt petit bord" data-a="avis">${s.avis ? 'Modifier ton avis' : 'Écrire un avis'}</button><button class="bt petit bord" data-a="date">${o.vues.length ? (film ? `Je l’ai revu${serie ? 'e' : ''}` : 'Je l’ai relu') : 'Ajouter une date'}</button></div>
      ${o.vues.map(v => `<div class="entre"><span>${film ? serie ? 'Vue' : 'Vu' : 'Lu'} le ${dateFr(v.jour)}${v.lieu ? `<span class="sub"> ${{ cinema: 'au cinéma', maison: 'à la maison', ailleurs: 'ailleurs' }[v.lieu] || E(v.lieu)}</span>` : ''}</span><button class="rond nu" data-a="oter-date" data-id="${v.id}" aria-label="Supprimer cette date">${ic('x')}</button></div>`).join('')}</section>` : ''}
    ${o.resume ? `<div><p class="resume ${o.resume.length > 320 ? 'court' : ''}">${E(o.resume)}</p>${o.resume.length > 320 ? '<button class="lien" data-a="suite">Lire la suite</button>' : ''}</div>` : ''}
    ${dedans.length ? `<section class="pile"><h2>Dans tes listes</h2><div class="puces libre">${dedans.map(l => `<a class="bt petit" href="#/liste/${l.id}"><i style="width:14px;height:14px;border-radius:50%;background:${E(l.couleur)}"></i>${E(l.nom)}</a>`).join('')}</div></section>` : ''}
    ${o.autres.length ? `<section class="pile"><h2>Leurs avis</h2>${o.autres.map(a => `<div class="ligne" style="align-items:flex-start">${avatar(a)}<div class="plein"><strong>${E(a.nom)}</strong> ${a.note ? pts(a.note) : ''}<p class="resume">${E(a.avis)}</p></div></div>`).join('')}</section>` : ''}
    ${i.ou?.length ? `<section class="pile serre"><h2>Où le voir</h2><p>${E(i.ou.join(', '))}</p><p class="sub">En France, d'après JustWatch.</p></section>` : ''}
    ${film && o.createur && o.source === 'tmdb' ? `<section class="pile serre"><h2>${serie ? 'Création' : 'Réalisation'}</h2>${boutonsNoms(o.createur.split(', '))}</section>` : ''}
    ${i.acteurs?.length ? `<section class="pile serre"><h2>Avec</h2>${boutonsNoms(i.acteurs)}</section>` : ''}
    ${i.editeur ? `<p class="sub">Éditeur : ${E(i.editeur)}</p>` : ''}
    ${i.proches?.length ? `<section class="pile"><h2>Dans le même esprit</h2><div class="defile">${i.proches.map((p, n) => `<button class="carte" data-a="proche" data-n="${n}">${couv(p)}<strong>${E(p.titre)}</strong></button>`).join('')}</div></section>` : ''}
    ${s || o.modifiable ? `<div class="puces libre">${o.modifiable ? '<button class="bt petit bord" data-a="modifier-oeuvre">Modifier la fiche</button>' : ''}${s ? `<button class="bt petit bord danger" data-a="oublier">Retirer de mes ${TYPES[sorte(o)].des}</button>` : ''}</div>` : ''}`;
  },

  async profil() {
    const [am, abonne] = await Promise.all([api('amis'), monAbonnement().then(s => !!s && localStorage.notifs === '1')]);
    return `<div class="ligne">${avatar(moi)}<div class="plein"><h1>${E(moi.nom)}</h1><p class="sub" style="overflow-wrap:anywhere">${E(moi.email)}</p></div></div>
    <section class="pile"><h2>Mes amis</h2>${demandes(am.demandes)}${rangAmis(am.amis)}${am.amis.length ? '<p class="sub">Touche un ami pour voir vos titres en commun ou le retirer.</p>' : '<p class="sub">Ajoute un ami pour garder en commun les titres à voir ensemble et ceux que vous avez vus.</p>'}</section>
    <div class="rangs">${moi.admin ? '<a href="#/reglages"><strong class="plein">Réglages de l’appli</strong></a>' : ''}${!window.EtagereAndroid ? `<button data-a="push"><strong class="plein">Notifications</strong><span class="${abonne ? 'ok' : 'sub'}">${abonne ? 'Activées' : 'Désactivées'}</span></button>` : EtagereAndroid.reglerNotifications ? '<button data-a="notifs"><strong class="plein">Notifications</strong></button>' : '<a href="/etagere.apk?v=4"><span class="plein"><strong>Mettre à jour l’appli Android</strong><span class="sub">Pour être prévenu des nouveaux épisodes</span></span></a>'}<button data-a="compte"><strong class="plein">Prénom et mot de passe</strong></button><button data-a="sauvegarde"><strong class="plein">Sauvegarde</strong>${copieAuto() ? '<span class="ok">Activée</span>' : ""}</button><button data-a="credits"><strong class="plein">À propos</strong></button>${moi.admin ? '' : '<button data-a="supprimer-compte" class="danger"><strong class="plein" style="color:var(--err)">Supprimer mon compte</strong></button>'}</div>
    <button class="bt" data-a="sortir">Me déconnecter</button>`;
  },

  async reglages() {
    if (!moi.admin) return PAGES.profil();
    moi = await api('moi'); const mails = await api('envois'), r = moi.reglages, cs = await api('comptes'), svs = await api('sauvegardes'), etat = ok => ok ? '<span class="ok">Activé</span>' : '<span class="sub">À faire</span>';
    return `<div class="ligne"><button class="rond" data-a="retour" aria-label="Retour">${ic('back')}</button><h1>Réglages</h1></div><div>
    <details ${r.adresse ? '' : 'open'}><summary>Adresse publique ${etat(r.adresse)}</summary>${formulaire('reglages', `<p class="sub">L'adresse que tout le monde utilise. Elle sert dans les e-mails et les invitations.</p>${champ('adresse', 'Adresse', 'type="url" required maxlength="200" placeholder="https://etagere.exemple.com"', r.adresse || location.origin)}`, 'Enregistrer')}</details>
    <details><summary>Recherche de films et séries ${etat(r.tmdb)}</summary>${formulaire('reglages', `<p class="sub">Crée un compte gratuit sur themoviedb.org, puis ouvre Paramètres, API, et copie la clé d'API ou le jeton d'accès.</p>${champ('tmdb', 'Clé TMDB', `required autocomplete="off" maxlength="600" ${r.tmdb ? 'placeholder="Clé enregistrée"' : ''}`)}`, 'Vérifier et enregistrer')}</details>
    <details><summary>Recherche de livres ${r.google ? etat(1) : '<span class="ok">Activé (base)</span>'}</summary>${formulaire('reglages', `<p class="sub">Avec une clé Google Books, la recherche est plus rapide et trouve plus d'éditions françaises. Sans clé, ou si Google ne répond pas, l'appli utilise Open Library.</p>${champ('google', 'Clé Google Books', `required autocomplete="off" maxlength="600" ${r.google ? 'placeholder="Clé enregistrée"' : ''}`)}`, 'Enregistrer')}</details>
    <details><summary>Envoi d'e-mails ${mails[0]?.erreur ? '<span style="color:var(--err)">Problème</span>' : etat(r.mail)}</summary>${mails.length ? `<b>Derniers envois</b><div class="rangs envois" style="margin-bottom:16px">${mails.slice(0, 5).map(m => `<div><span class="plein"><strong>${E(m.a)}</strong><span class="sub">${E(m.sujet)}, ${new Date(m.quand * 1000).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</span>${m.erreur ? `<br><span style="color:var(--err);font-size:14px">Refusé : ${E(m.erreur)}</span>` : ''}</span>${m.erreur ? '' : '<span class="ok">Accepté</span>'}</div>`).join('')}</div>` : ''}${formulaire('reglages', `<p class="sub">Nécessaire pour les inscriptions et les mots de passe oubliés. Ces informations viennent de ton service d'e-mail.</p>${champ('smtp_hote', 'Serveur SMTP', 'required maxlength="254" autocapitalize="off" autocomplete="off"', r.smtp_hote)}${champ('smtp_port', 'Port', 'type="number" required min="1" max="65535"', r.smtp_port || 587)}${champ('smtp_compte', 'Identifiant', 'maxlength="254" autocapitalize="off" autocomplete="off"', r.smtp_compte)}${champ('smtp_mdp', 'Mot de passe ou clé SMTP', 'type="password" autocomplete="new-password" maxlength="600" placeholder="Inchangé si vide"')}${champ('smtp_de', "Adresse d'expédition", 'type="email" required maxlength="254" autocomplete="off"', r.smtp_de)}`, 'Enregistrer')}${r.mail ? '<button class="bt" style="margin-top:12px;width:100%" data-a="test-mail">M’envoyer un e-mail de test</button>' : ''}</details>
    <details><summary>Sauvegardes ${svs.length ? `<span class="sub">${ilYa(svs[0].quand)}</span>` : etat(0)}</summary><p class="sub" style="margin-bottom:12px">Chaque nuit, le serveur copie toute l'appli : comptes, amis, listes et titres. Il garde les 14 derniers jours et une copie par mois pendant un an. Ces copies sont sur le même disque que l'appli : active aussi les sauvegardes d'Umbrel vers un autre disque.</p><div class="rangs">${svs.map(s => `<div><span class="plein"><strong>${new Date(s.quand * 1000).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</strong>${s.genre ? `<span class="sub">${{ maj: 'Avant une mise à jour', retour: 'Avant un retour en arrière', main: 'Faite à la main' }[s.genre]}</span>` : ''}</span><button class="bt petit bord" data-a="retour-copie" data-v="${E(s.nom)}" data-quand="${s.quand}">Revenir</button></div>`).join('')}</div><button class="bt" style="margin-top:12px;width:100%" data-a="sauver">Faire une copie maintenant</button></details>
    <details><summary>Comptes <span class="sub">${cs.length}</span></summary><label class="coche ligne" style="margin-bottom:10px"><input type="checkbox" id="ouvert" ${r.inscriptions ? 'checked' : ''}><span>Tout le monde peut créer un compte</span></label><div class="rangs">${cs.map(c => `<div>${avatar(c)}<span class="plein"><strong>${E(c.nom)}</strong><span class="sub" style="overflow-wrap:anywhere">${E(c.email)}</span></span>${c.id === moi.id ? '' : `<button class="rond nu" data-a="oter-compte" data-id="${c.id}" data-nom="${E(c.nom)}" aria-label="Supprimer le compte de ${E(c.nom)}">${ic('x')}</button>`}</div>`).join('')}</div></details></div>`;
  },
};

// Écrans sans compte
const PUBLIQUES = {
  '': async () => {
    if (moi.installer) return `<h1>Bienvenue</h1><p>Crée le premier compte, celui qui gère l'appli. Le code d'installation se trouve sur ton Umbrel : ouvre le menu de l'appli Étagère, puis « Identifiants par défaut ».</p>${formulaire('installer', champ('code', "Code d'installation", 'required autocomplete="off" autocapitalize="off"') + champ('nom', 'Prénom', 'required maxlength="40" autocomplete="given-name"') + mail() + mdpChamp('Mot de passe', 'new-password'), 'Commencer')}`;
    const inv = await invitationEnAttente();
    return `<img src="/icon.svg" alt="" width="72" height="72" style="border-radius:18px;box-shadow:0 4px 18px #0002"><h1>Étagère</h1>${inv}<p>Tes films et tes livres, seul ou à plusieurs.</p>${formulaire('connexion', mail() + mdpChamp('Mot de passe', 'current-password'), 'Me connecter')}<div class="pile serre" style="align-items:center">${moi.inscriptions ? '<a class="bt bord" style="width:100%" href="#/inscription">Créer un compte</a>' : ''}${moi.mail ? '<a class="lien" href="#/oubli">Mot de passe oublié</a>' : ''}</div>`;
  },
  async inscription() {
    const inv = await invitationEnAttente();
    return `<h1>Créer un compte</h1>${inv}${formulaire('inscription', champ('nom', 'Prénom', 'required maxlength="40" autocomplete="given-name"') + mail() + mdpChamp('Mot de passe', 'new-password'), 'Créer mon compte')}<a class="lien" href="#/">J'ai déjà un compte</a>`;
  },
  async oubli() { return `<h1>Mot de passe oublié</h1><p>Indique ton adresse, tu recevras un lien pour en choisir un nouveau.</p>${formulaire('oubli', mail(), 'Recevoir le lien')}<a class="lien" href="#/">Retour à la connexion</a>`; },
};
const LIBRES = {
  async verifier(j) {
    history.replaceState(null, '', '#/');
    try { const r = await api('verifier', 'POST', { jeton: j }); await entrer(r); dire(`Bienvenue ${r.nom} !`); if (r.suite) setTimeout(() => aller(r.suite)); return null; }
    catch (err) { return `<h1>Lien non valable</h1><p>${E(err.message)}</p><a class="bt fort" href="#/" data-a="recharger">Continuer</a>`; }
  },
  async 'nouveau-mdp'(j) { history.replaceState(null, '', '#/'); ecran.jeton = j; return `<h1>Nouveau mot de passe</h1>${formulaire('nouveau-mdp', mdpChamp('Nouveau mot de passe', 'new-password'), 'Enregistrer')}`; },
  async rejoindre(j) {
    localStorage.setItem('invitation', j);
    if (!moi.id) { history.replaceState(null, '', '#/'); return PUBLIQUES[''](); }
    const i = await api('invitation', 'POST', { jeton: j }).catch(err => ({ erreur: err.message }));
    if (i.erreur) { localStorage.removeItem('invitation'); return `<h1>Invitation expirée</h1><p>${E(i.erreur)}</p><a class="bt fort" href="#/">Accueil</a>`; }
    if (i.ami) return `<h1>${E(i.par)} veut être ton ami</h1><p>Vous pourrez garder en commun les films, les séries et les livres de votre choix. Le reste de ton étagère reste privé.</p><button class="bt fort" data-a="rejoindre">Accepter</button><a class="bt" href="#/">Plus tard</a>`;
    return `<h1>${E(i.liste)}</h1><p>${E(i.par)} t'invite à partager cette liste. Vous pourrez tous les deux ajouter des titres et voter.</p><button class="bt fort" data-a="rejoindre">Rejoindre la liste</button><a class="bt" href="#/">Plus tard</a>`;
  },
};
async function invitationEnAttente() {
  const j = localStorage.getItem('invitation'); if (!j) return '';
  try { const i = await api('invitation', 'POST', { jeton: j }); if (i.ami) return `<div class="tuile"><span class="plein"><strong>${E(i.par)} veut être ton ami</strong><br>Connecte-toi ou crée un compte pour accepter.</span></div>`; return `<div class="tuile"><i class="vide-c" style="background:${E(i.couleur)}"></i><span class="plein"><strong>${E(i.par)} t'invite</strong><br>dans la liste « ${E(i.liste)} »</span></div>`; }
  catch { localStorage.removeItem('invitation'); return ''; }
}
async function entrer(compte) {
  await oublierLocal(); moi = compte; entretenirPush(); setTimeout(copieAutomatique, 1500);
  const j = localStorage.getItem('invitation'); localStorage.removeItem('invitation');
  if (j && !compte.suite) { const r = await api('rejoindre', 'POST', { jeton: j }).catch(() => null); if (r) return aller(r.suite, true); }
  return aller('/', true);
}

// --- Navigation -------------------------------------------------------------
let tour = 0, aFaire = [], dernierOnglet = 0;
/** À lancer dès que la page préparée est en place. */
const apres = f => aFaire.push(f);
async function afficher(garder) {
  aFaire = []; const n = ++tour, [page = '', arg] = location.hash.replace(/^#\/?/, '').split('/');
  if (!['collection', 'fiche'].includes(page)) ecran.rayon = ''; // les filtres ne survivent qu'à un aller-retour sur une fiche
  const arriere = retourArriere; retourArriere = true;
  const connecte = !!moi.id, libre = Object.hasOwn(LIBRES, page) && arg;
  const f = libre ? LIBRES[page] : connecte ? (Object.hasOwn(PAGES, page) ? PAGES[page] : PAGES['']) : (Object.hasOwn(PUBLIQUES, page) ? PUBLIQUES[page] : PUBLIQUES['']);
  const attente = setTimeout(() => { if (n === tour && !garder) vue.innerHTML = '<div class="squelette"></div><div class="squelette"></div><div class="squelette"></div>'; }, 700);
  let html;
  try { html = await f(arg); } catch (err) { html = vide('Impossible d’afficher cette page', E(err.message), '<button class="bt fort" data-a="recharger">Réessayer</button>') + (page ? '<a class="lien" style="align-self:center" href="#/">Accueil</a>' : ''); }
  clearTimeout(attente);
  if (n !== tour || html === null || !garder && recharger()) return;
  const suite = aFaire, placer = () => {
  if (n !== tour) return;
  vue.className = !connecte || libre ? 'seul' : ''; if (garder) poser(vue, html); else vue.innerHTML = html;
  const actif = { '': 0, sorties: 0, collection: 1, fiche: 1, rechercher: 2, listes: 3, liste: 3, ajouter: 3, ami: 4, profil: 4, reglages: 4 }[page];
  const nav = $('#nav'); nav.hidden = !connecte || !!libre;
  poser(nav, [['home', 'Accueil', ''], ['biblio', 'Collection', 'collection'], ['plus', 'Ajouter', 'rechercher'], ['list', 'Listes', 'listes'], ['user', 'Profil', 'profil']].map(([i, l, h], k) => `<a href="#/${h}" aria-label="${l}" title="${l}" ${k === actif ? 'aria-current="page"' : ''} ${k === 2 ? 'class="central"' : ''}><i>${ic(i)}</i></a>`).join(''));
  suite.forEach(f => f());
  if (!garder) { scrollTo(0, arriere ? positions[location.hash] || 0 : 0); if (!arriere) vue.focus({ preventScroll: true }); }
  const h = $('h1', vue); document.title = (h && page ? h.textContent + ' · ' : '') + 'Étagère';
  dernierOnglet = actif ?? dernierOnglet;
  };
  // Un seul mouvement entre deux pages : vers la droite si on avance, vers la gauche si on revient.
  const but = { '': 0, collection: 1, rechercher: 2, listes: 3, profil: 4 }[page];
  if (garder || !document.startViewTransition || !vue.childNodes.length || !connecte) return placer();
  document.documentElement.dataset.sens = (but !== undefined && but !== dernierOnglet ? but > dernierOnglet : !arriere) ? 'avant' : 'retour';
  const t = document.startViewTransition(placer);
  t.ready.catch(() => {}); t.finished.catch(() => {});
  await t.updateCallbackDone;
}
const rafraichir = () => afficher(true);
addEventListener('scroll', () => { positions[location.hash] = scrollY; }, { passive: true });
addEventListener('hashchange', () => { if (feuille.open) fermer(); toast.hidden = true; if (retourArriere) niveau = history.state?.p || 0; else history.replaceState({ p: ++niveau }, ''); afficher(); });
history.scrollRestoration = 'manual';
document.addEventListener('click', e => { if (e.target.closest('a[href^="#"]')) retourArriere = false; }, true);
// Bouton retour d'Android : ferme d'abord la feuille ouverte. Utilisé par l'appli Android.
window.retourAppli = () => { if (feuille.open) { fermer(); return true; } return false; };

// --- Recherche --------------------------------------------------------------
let attenteRecherche, tourRecherche = 0;
const trouvailles = new Map(); // recherches récentes, oubliées dès qu'on range quelque chose
async function chercher() {
  const n = ++tourRecherche, zone = $('#res'), q = ecran.q.trim(); if (!zone) return;
  const montrer = (rs, entete = '') => { ecran.resultats = rs; poser(zone, entete + `<div class="rangs">${rs.map((r, i) => `<div><button class="ligne plein" style="text-align:left" data-a="resultat" data-n="${i}">${couv(r, 'c52')}<span class="plein"><strong>${E(r.titre)}</strong>${r.role || r.createur ? `<span class="sub">${E(r.role || r.createur)}</span><br>` : ''}<span style="font-size:14px">${nature(r)}</span></span></button>${boutonAjout(r, i)}</div>`).join('')}</div>`); };
  const tout = m => { montrer(m.pers ? m.films.filter(f => ecran.type === 'tout' || f.type === ecran.type || sorte(f) === ecran.type) : m.rs, q ? rangGens(m) : '<h2>En ce moment</h2>'); if (q) zone.insertAdjacentHTML('beforeend', ecran.resultats.length ? manuel : vide('Aucun résultat', 'Essaie avec moins de mots ou un autre titre.') + manuel); };
  ecran.montrerTout = () => tout(ecran.memoire);
  const manuel = '<div class="vide" style="padding:16px"><span>Tu ne trouves pas ?</span><button class="bt petit" data-a="manuel">Créer la fiche à la main</button></div>';
  const attente = oui => $('.cherche', vue)?.classList.toggle('charge', oui);
  attente(false);
  if (q.length === 1) return;
  const type = ecran.type, cle = q + type;
  if (ecran.memoire?.cle !== cle && trouvailles.has(cle)) ecran.memoire = trouvailles.get(cle);
  if (ecran.memoire?.cle === cle) { tout(ecran.memoire); scrollTo(0, positions[location.hash] || 0); return; }
  const e = encodeURIComponent(q), actuel = () => n === tourRecherche, m = { cle, rs: [], gens: [], pers: 0 }, erreurs = [], parts = [];
  // Les livres arrivent plus tard : ils ne passent pas devant les bons résultats déjà sous les yeux.
  const joindre = rs => { const fixes = m.rs.slice(0, 3).filter(r => r.score >= 3.2); m.rs = [...fixes, ...[...m.rs.slice(fixes.length), ...rs].sort((x, y) => (y.score || 0) - (x.score || 0))]; };
  const montrerPart = () => { if (actuel() && (m.rs.length || m.pers || m.gens.length)) { ecran.memoire = m; tout(m); } };
  attente(true);
  if (type !== 'livre') parts.push((async () => {
    const [rs, gens] = await Promise.all([api(`recherche?q=${e}&type=${type === 'tout' ? 'video' : type}`), q ? api('personnes?q=' + e).catch(() => []) : []]);
    joindre(rs); m.gens = gens;
    // le nom complet d'une personne, sans titre qui lui ressemble : ses films d'abord
    if (gens[0]?.exact && !rs.some(r => net(r.titre).startsWith(net(q)))) { m.films = await api('personnes/' + gens[0].id).catch(() => null); if (m.films) m.pers = gens[0].id; }
    montrerPart();
  })());
  if (q && (type === 'tout' || type === 'livre')) parts.push((async () => {
    await new Promise(r => setTimeout(r, 250)); // attend la fin de la frappe : le nombre de recherches de livres par jour est limité
    if (!actuel()) return;
    joindre(await api(`recherche?q=${e}&type=livre`)); montrerPart();
  })());
  await Promise.all(parts.map(p => p.catch(err => erreurs.push(err))));
  if (!actuel()) return;
  attente(false);
  if (erreurs.length && !m.rs.length && !m.pers) { zone.innerHTML = `<p class="vide">${E(erreurs[0].message)}</p>`; return; }
  ecran.memoire = m; tout(m);
  if (!erreurs.length) { if (trouvailles.size > 40) trouvailles.clear(); trouvailles.set(cle, m); }
}
const rangGens = m => m.gens?.length ? `<div class="puces" style="margin-bottom:8px"><button class="bt petit bord" data-a="personne" data-id="0" aria-pressed="${!m.pers}">Titres</button>${m.gens.map(p => `<button class="bt petit bord" data-a="personne" data-id="${p.id}" aria-pressed="${m.pers === p.id}">${p.image ? `<img class="av p" src="/img/${E(p.image)}" alt="">` : ''}${E(p.nom)}</button>`).join('')}</div>` : '';
async function identifiant(r) { if (!r.id) r.id = (await api('oeuvres', 'POST', { type: r.type, source: r.source, source_id: r.source_id, ...(r.source === 'manuel' && { titre: r.titre, annee: r.annee, createur: r.createur, anime: r.anime }) })).id; return r.id; }
const suivre = (id, d) => api(`oeuvres/${id}/suivi`, 'PUT', d);

// --- Ranger un titre : la même feuille partout --------------------------------
let aj = null;
/** Un titre scanné ou créé à la main : dans la liste en cours, sinon on demande où. */
async function destination(r) { if (!ecran.cible) return classer(r); await dansCible(r, true); fermer(); dire(`${r.titre} est dans ${ecran.cible.nom}`); }
async function dansCible(r, oui) {
  const c = ecran.cible, id = await identifiant(r);
  await api(`listes/${c.id}/oeuvres/${id}`, oui ? 'PUT' : 'DELETE', oui ? {} : undefined);
  c.ids[oui ? 'add' : 'delete'](id); majBoutons();
}
const majBoutons = () => $$('[data-a=ajout]', vue).forEach(b => { const t = document.createElement('template'); t.innerHTML = boutonAjout(ecran.resultats[b.dataset.n], b.dataset.n); b.replaceWith(t.content); });
async function classer(r) {
  const o = r.id ? await api('oeuvres/' + r.id) : null, listes = o ? o.listes : await api('listes'), avant = o?.suivi || null, amis = o ? o.amis : (await api('amis')).amis.map(a => ({ id: a.id, nom: a.nom, vu: null }));
  const dedans = new Set(listes.filter(l => l.dedans).map(l => l.id));
  aj = { r, avant, listes, dedans, choisies: new Set(dedans), note: avant?.note || 0, jour: null, statut: avant ? avant.statut : dedans.size ? null : 'envie', amis,
    infos: o?.infos, progres: avant?.progres || 0, vu: o?.infos.suivi?.episodes?.at(-1) || null };
  cocherAmis(); if (amis.some(a => a.id === ecran.avecAmi) && location.hash.startsWith('#/rechercher/')) { aj.avec.add(ecran.avecAmi); aj.statut ||= 'envie'; }
  feuilleClasser();
}
/** Amis cochés au départ : ceux avec qui le titre est déjà en commun dans ce statut. */
const cocherAmis = () => { aj.avec = new Set(aj.amis.filter(a => aj.statut === 'fini' ? a.vu === 1 : a.vu !== null).map(a => a.id)); };
/** « En cours » : où on en est. Les épisodes et le nombre de pages demandent la fiche complète. */
async function chargerAvancee() {
  const ici = aj; if (ici.infos || ici.r.source === 'manuel') return;
  ici.infos = (await api('oeuvres/' + await identifiant(ici.r))).infos;
  if (aj === ici && feuille.open && $('.choix', feuille)) feuilleClasser();
}
function avancee() {
  const i = aj.infos, { r, vu } = aj;
  if (!i && r.source !== 'manuel') return '<p class="sub">Un instant...</p>';
  if (r.type !== 'serie') return champPos({ type: r.type, pages: i?.pages, duree: i?.duree }, aj.progres, 'aj-pos');
  const dispo = (i?.saisons || []).filter(([s]) => sortis(i, s).length); if (!dispo.length) return '';
  const aussi = aj.amis.filter(a => aj.avec.has(a.id)).map(a => a.nom), pour = aussi.length ? `, pour toi et ${E(noms(aussi))}` : '';
  return `<div class="roues" id="roues" data-garde></div><p class="sub">${!vu ? 'Tu commenceras au premier épisode.' : vu[1] > 1 || vu[0] !== dispo[0][0] ? `Tout ce qui précède sera coché${pour}.` : `Cet épisode sera coché${pour}.`}</p>`;
}
/** La roulette : deux colonnes qui défilent, le choix est la ligne du milieu. */
const CRAN = 54;
function roue(nom, choix, k, change) {
  const r = document.createElement('div'); r.className = 'roue'; r.tabIndex = 0; r.setAttribute('role', 'group'); r.setAttribute('aria-label', nom);
  r.innerHTML = choix.map((l, n) => `<button type="button" tabindex="-1" ${n === k ? 'aria-current="true"' : ''}>${l}</button>`).join('');
  let ici = k;
  r.addEventListener('scroll', () => {
    const n = Math.max(0, Math.min(choix.length - 1, Math.round(r.scrollTop / CRAN))); if (n === ici || !r.isConnected) return;
    r.children[ici].removeAttribute('aria-current'); r.children[ici = n].setAttribute('aria-current', 'true'); change(n);
  }, { passive: true });
  r.onclick = e => { const n = [...r.children].indexOf(e.target); if (n >= 0) r.scrollTo({ top: n * CRAN, behavior: 'smooth' }); };
  r.onkeydown = e => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); r.scrollTo({ top: (ici + d) * CRAN }); } };
  r.placer = () => { r.scrollTop = k * CRAN; };
  return r;
}
let attenteRoue;
function remplirRoues() {
  const z = $('#roues', feuille); if (!z || z.childNodes.length) return;
  const i = aj.infos, ss = i.saisons.map(x => x[0]).filter(s => sortis(i, s).length);
  const note = vu => { aj.vu = vu; aj.vuTouche = true; clearTimeout(attenteRoue); attenteRoue = setTimeout(() => { if (feuille.open && $('#roues', feuille) === z) feuilleClasser(); }, 150); };
  const episodes = () => { const r = aj.vu ? roue('Épisode', sortis(i, aj.vu[0]).map(([, e]) => `Épisode ${e}`), aj.vu[1] - 1, n => note([aj.vu[0], n + 1])) : document.createElement('div'); z.children[1]?.remove(); z.append(r); r.placer?.(); };
  const r = roue('Saison', ['Pas commencé', ...ss.map(s => `Saison ${s}`)], aj.vu ? ss.indexOf(aj.vu[0]) + 1 : 0, n => { note(n ? [ss[n - 1], 1] : null); episodes(); });
  z.append(r); r.placer(); episodes();
}
/** Coche tout jusqu'au dernier épisode vu, et décoche ce qui vient après. */
async function enregistrerEpisodes(id) {
  if (!aj.vuTouche) return null;
  const { infos: i, vu } = aj, deja = i.suivi?.episodes || [], cles = new Set(deja.map(x => x.join('-'))), avant = ([s, e]) => vu && (s < vu[0] || (s === vu[0] && e <= vu[1]));
  const plus = i.saisons.flatMap(([s]) => sortis(i, s)).filter(x => avant(x) && !cles.has(x.join('-'))), moins = deja.filter(x => !avant(x));
  if (moins.length) await api(`oeuvres/${id}/episodes`, 'PUT', { episodes: moins, vu: false });
  return plus.length ? api(`oeuvres/${id}/episodes`, 'PUT', { episodes: plus }) : null;
}
function feuilleClasser() {
  const avec = aj.amis.filter(a => aj.avec.has(a.id)).map(a => E(a.nom)), chez = { film: { envie: 'films à voir', encours: 'films en cours', fini: 'films vus' }, serie: { envie: 'séries à voir', encours: 'séries en cours', fini: 'séries vues' }, livre: { envie: 'livres à lire', encours: 'livres en cours', fini: 'livres lus' } }[aj.r.type][aj.statut];
  const { r, avant } = aj, dejaFini = avant?.statut === 'fini', jourLibre = aj.jour && aj.jour !== jourIso();
  ouvrir(`<div class="pile choix" style="gap:16px"><div class="ligne">${couv(r, 'c52')}<span class="plein"><h2>${E(r.titre)}</h2><span class="sub">${nature(r)}</span></span><button class="rond" data-a="fermer" aria-label="Fermer">${ic('x')}</button></div>
  <div class="segment">${STATUTS[r.type].map(([k, l]) => `<button data-a="aj-statut" data-v="${k}" aria-pressed="${aj.statut === k}">${l}</button>`).join('')}</div>
  ${aj.statut === 'encours' ? (h => h && `<div class="pile" style="gap:10px"><b>${r.type === 'serie' ? 'Dernier épisode vu' : 'Où en es-tu ?'}</b>${h}</div>`)(avancee()) : ''}
  ${aj.statut === 'fini' ? `<div class="pile" style="gap:6px"><b>Ta note</b><div class="ligne"><div class="etoiles">${pts(aj.note)}<input type="range" id="aj-note" min="0" max="5" step="0.5" value="${aj.note}" aria-label="Ta note sur 5"></div><b id="aj-ntxt">${aj.note ? String(aj.note).replace('.', ',') : ''}</b></div></div>
    ${dejaFini ? '' : `<div class="pile" style="gap:8px"><b>Quand ?</b><div class="puces libre"><button class="bt petit" data-a="aj-jour" data-v="${jourIso()}" aria-pressed="${aj.jour === jourIso()}">Aujourd'hui</button><label class="bt petit datech ${jourLibre ? 'choisi' : ''}">${jourLibre ? dateFr(aj.jour) : 'Autre date'}<input type="date" id="aj-date" max="${jourIso()}" value="${aj.jour || ''}" aria-label="Autre date"></label><button class="bt petit" data-a="aj-jour" data-v="" aria-pressed="${!aj.jour}">Je ne sais plus</button></div></div>`}` : ''}
  ${aj.amis.length ? `<div class="pile" style="gap:12px"><b>Avec qui ?</b><div class="gens">${aj.amis.map(a => `<button data-a="aj-ami" data-id="${a.id}" aria-pressed="${aj.avec.has(a.id)}">${avatar(a)}${E(a.nom)}</button>`).join('')}</div>${avec.length ? `<p class="sub">Rangé aussi dans les ${chez} de ${noms(avec)}.</p>` : ''}</div>` : ''}
  <div class="pile" style="gap:8px"><b>Dans une liste</b><div class="puces libre">${aj.listes.map(l => `<button class="bt petit bord" data-a="aj-liste" data-id="${l.id}" aria-pressed="${aj.choisies.has(l.id)}">${aj.choisies.has(l.id) ? ic('check') : ''}${E(l.nom)}</button>`).join('')}<button class="bt petit bord" data-a="nouvelle-liste">${ic('plus')}Nouvelle liste</button></div></div>
  <button class="bt fort" data-a="aj-valider" ${aj.statut || aj.choisies.size || aj.dedans.size ? '' : 'disabled'}>${avant ? 'Enregistrer' : avec.length > 1 ? `Ajouter pour nous ${avec.length + 1}` : avec.length ? `Ajouter pour ${avec[0]} et moi` : 'Ajouter'}</button></div>`, true);
  remplirRoues();
}
async function validerClassement() {
  let { statut } = aj; const { r, avant, note, jour, listes, dedans, choisies, amis, avec } = aj, id = await identifiant(r);
  const plus = [...choisies].filter(l => !dedans.has(l)), moins = [...dedans].filter(l => !choisies.has(l));
  if (statut) await suivre(id, { statut, ...(statut === 'fini' && { note: note || null, ...(jour && { jour }) }), ...(statut === 'encours' && r.type !== 'serie' && { progres: aj.progres }) });
  for (const l of plus) await api(`listes/${l}/oeuvres/${id}`, 'PUT', {});
  for (const l of moins) await api(`listes/${l}/oeuvres/${id}`, 'DELETE');
  if (statut === 'encours' && r.type === 'serie' && (await enregistrerEpisodes(id))?.fini) statut = 'fini';
  const vu = statut === 'fini', avecMoi = amis.filter(a => avec.has(a.id));
  for (const a of amis) {
    if (avec.has(a.id)) { if (statut && (a.vu === null || !!a.vu !== vu || (statut === 'encours' && (r.type === 'serie' || avant?.statut !== statut)))) await api(`amis/${a.id}/oeuvres/${id}`, 'PUT', { vu, encours: statut === 'encours', ...(vu && jour && { jour }) }); }
    else if (a.vu !== null && (!vu || a.vu === 1)) await api(`amis/${a.id}/oeuvres/${id}`, 'DELETE');
  }
  const maj = async st => { r.statut = st; majBoutons(); if (!/^#\/(rechercher|ajouter)/.test(location.hash)) await rafraichir(); };
  fermer(); await maj(statut || r.statut || null);
  const ou = [statut && statut !== avant?.statut && nomStatut(r.type, statut), ...listes.filter(l => plus.includes(l.id)).map(l => l.nom)].filter(Boolean);
  if (!ou.length) return dire('Enregistré');
  dire(`${r.titre} est dans ${ou.join(' et ')}${avecMoi.length ? ', avec ' + noms(avecMoi.map(a => a.nom)) : ''}`, avant || moins.length ? null : async () => {
    for (const a of avecMoi) await api(`amis/${a.id}/oeuvres/${id}`, 'DELETE');
    if (statut) await api(`oeuvres/${id}/suivi`, 'DELETE');
    for (const l of plus) await api(`listes/${l}/oeuvres/${id}`, 'DELETE');
    await maj(null);
  });
}

// --- Épisodes ---------------------------------------------------------------
const sorti = (i, s, e) => !i.dernier || s < i.dernier[0] || (s === i.dernier[0] && e <= i.dernier[1]);
const sortis = (i, s) => Array.from({ length: i.saisons.find(x => x[0] === s)[1] }, (_, k) => [s, k + 1]).filter(([, e]) => sorti(i, s, e));
const amisEpisodes = () => ecran.sansAmis === dernierEtat.id ? [] : dernierEtat.amis.filter(a => a.vu !== null).map(a => a.id);
function blocEpisodes(o, communs) {
  const i = o.infos, v = i.suivi, vus = new Set(v.episodes.map(x => x.join('-'))), courante = v.suite?.[0];
  return `<section class="pile"><div class="entre"><h2>Épisodes</h2><span class="sub">${v.vus} sur ${v.total}</span></div>${v.total ? barre(Math.round(100 * v.vus / v.total)) : ''}
    ${v.suite ? `<button class="bt ${o.suivi ? 'fort' : ''}" data-a="episode" data-v="${v.suite.join('-')}" aria-pressed="false">${ic('check')}J'ai vu : ${episode(v.suite).toLowerCase()}</button>` : v.total ? `<p class="sub">Tu as tout vu.${i.prochain ? ` Prochain épisode le ${dateFr(i.prochain)}.` : ''}</p>` : `<p class="sub">Aucun épisode n'est encore sorti.</p>`}
    ${communs.length ? `<div class="puces libre"><button class="bt petit bord" data-a="ep-avec" aria-pressed="${ecran.sansAmis !== o.id}">Cocher aussi pour ${E(noms(communs.map(a => a.nom)))}</button></div>` : ''}
    <div class="saisons">${i.saisons.map(([s, n]) => { const dispo = sortis(i, s), faits = dispo.filter(x => vus.has(x.join('-'))).length, tout = dispo.length && faits === dispo.length; return `<details data-s="${s}" ${s === courante ? 'open' : ''}><summary>Saison ${s} <span class="${tout ? 'ok' : 'sub'}">${tout ? 'Vue' : `${faits} sur ${n}`}</span></summary><div class="eps">${Array.from({ length: n }, (_, k) => { const la = vus.has(`${s}-${k + 1}`); return `<button data-a="episode" data-v="${s}-${k + 1}" aria-pressed="${la}" aria-label="Épisode ${k + 1}" ${sorti(i, s, k + 1) || la ? '' : 'disabled'}>${k + 1}</button>`; }).join('')}</div>${dispo.length ? `<button class="bt petit bord" data-a="saison" data-v="${s}" data-oui="${tout ? 0 : 1}">${tout ? 'Tout décocher' : 'Toute la saison est vue'}</button>` : ''}</details>`; }).join('')}</div></section>`;
}
async function cocher(o, episodes, vu, avec) {
  const ouvertes = $$('.saisons details[open]').map(d => d.dataset.s), r = await api(`oeuvres/${o.id}/episodes`, 'PUT', { episodes, vu, avec });
  await rafraichir(); ouvertes.forEach(s => { const d = $(`.saisons details[data-s="${s}"]`); if (d) d.open = true; });
  if (vu && r.fini) { await classer(o); aj.jour = jourIso(); return feuilleClasser(); }
  dire(`${episodes.length > 1 ? pluriel(episodes.length, 'épisode') : episode(episodes[0])} ${vu ? 'vu' : 'décoché'}${episodes.length > 1 ? 's' : ''}`, async () => { await api(`oeuvres/${o.id}/episodes`, 'PUT', { episodes, vu: !vu, avec }); await rafraichir(); });
}

// --- Code-barres ------------------------------------------------------------
async function scanner() {
  ouvrir(`${tete('Scanner un livre')}<video playsinline muted></video><p class="sub" style="margin:12px 0">Vise le code-barres au dos du livre.</p>${formulaire('isbn', champ('code', 'Ou tape le numéro ISBN', 'inputmode="numeric" autocomplete="off" maxlength="20" required'), 'Chercher')}`);
  const video = $('video', feuille); let flux, fini = false;
  const arreter = () => { fini = true; flux?.getTracks().forEach(t => t.stop()); };
  arreterCamera = arreter; feuille.addEventListener('close', arreter, { once: true });
  try {
    if (!navigator.mediaDevices) throw 0;
    flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } });
    if (fini) return arreter();
    video.srcObject = flux; await video.play();
    let lire;
    if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('ean_13')) {
      const d = new BarcodeDetector({ formats: ['ean_13'] }); lire = async () => (await d.detect(video)).map(c => c.rawValue);
    } else {
      if (!window.ZXingWASM) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = '/lecteur/zxing.js'; s.onload = ok; s.onerror = ko; document.head.append(s); });
      ZXingWASM.prepareZXingModule({ overrides: { locateFile: () => '/lecteur/zxing_reader.wasm' } });
      const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
      lire = async () => { c.width = video.videoWidth; c.height = video.videoHeight; if (!c.width) return []; x.drawImage(video, 0, 0); return (await ZXingWASM.readBarcodes(x.getImageData(0, 0, c.width, c.height), { formats: ['EAN13'], tryHarder: true })).map(r => r.text); };
    }
    while (!fini) {
      const code = (await lire()).find(t => /^97[89]\d{10}$/.test(t));
      if (code && !fini) { navigator.vibrate?.(60); arreter(); return tenter(() => parIsbn(code)); }
      await new Promise(r => setTimeout(r, 180));
    }
  } catch { arreter(); if (feuille.open && video.isConnected) { video.remove(); $('.sub', feuille).textContent = "L'appareil photo n'est pas disponible. Autorise-le, ou tape le numéro imprimé sous le code-barres."; } }
}
async function parIsbn(code) {
  const [r] = await api(`recherche?type=livre&q=${encodeURIComponent(code)}`);
  if (!r) throw new Error('Ce livre est introuvable. Cherche-le par son titre.');
  await destination(r);
}

/** Recherche dans toute la collection : chaque mot doit s'y trouver, dans n'importe quel ordre. Les titres passent avant le reste. */
function trouver(b, q) {
  const mots = net(q).split(' ');
  const rang = o => { const t = net(o.titre), c = net(o.createur), tout = `${t} ${c} ${o.annee || ''} ${net(o.mots)} ${net(TYPES[sorte(o)].nom)}`; return !mots.every(m => (' ' + tout).includes(' ' + m)) ? 0 : t.startsWith(net(q)) ? 4 : mots.every(m => (' ' + t).includes(' ' + m)) ? 3 : mots.every(m => (' ' + c).includes(' ' + m)) ? 2 : 1; };
  return b.map(o => [rang(o), o]).filter(x => x[0]).sort((x, y) => y[0] - x[0] || x[1].titre.localeCompare(y[1].titre, 'fr')).map(x => x[1]);
}
function remplirRayon() {
  const { b, duType, type, st, lien } = ecran.col;
  const g = $('#grille'); if (!g) return; const neuf = !g.childNodes.length;
  const tris = { ajout: (x, y) => (y.jour || '').localeCompare(x.jour || '') || y.ajoute - x.ajoute, note: (x, y) => (y.note || 0) - (x.note || 0), titre: (x, y) => x.titre.localeCompare(y.titre, 'fr'), annee: (x, y) => (y.annee || 0) - (x.annee || 0),
    auteur: (x, y) => !x.createur - !y.createur || famille(x).localeCompare(famille(y), 'fr') || (x.annee || 0) - (y.annee || 0) };
  const dessiner = () => {
    const q = ecran.filtre.trim(); $('#filtres').hidden = !!net(q);
    if (net(q)) {
      const rs = trouver(b, q);
      g.className = 'pile'; poser(g, `<p class="sub">${rs.length ? pluriel(rs.length, 'titre') + ' dans ta collection' : `Rien dans ta collection pour « ${E(q)} ».`}</p>${rs.length ? `<div class="rangs">${rs.slice(0, 100).map(o => `<a href="${lienFiche(o)}">${couv(o, 'c52')}<span class="plein"><strong>${E(o.titre)}</strong>${o.createur ? `<span class="sub">${E(o.createur)}</span><br>` : ''}<span style="font-size:14px">${nature(o)}</span></span><span class="sub">${nomStatut(o.type, o.statut)}</span></a>`).join('')}</div>` : ''}<button class="bt" data-a="chercher-ailleurs">${ic('plus')}Chercher un nouveau titre</button>`);
      return;
    }
    const ok = duType.filter(o => passe(o)), rs = ok.filter(o => !st || o.statut === st).sort(st === 'encours' && ecran.tri === 'ajout' ? (x, y) => y.maj - x.maj : tris[ecran.tri]), actifs = filtresActifs();
    poser($('#etats'), [['', 'Tout'], ...['envie', 'encours', 'fini'].map((k, i) => [k, VERBES[type][i]])].map(([k, l]) => `<button data-a="onglet" data-v="${lien(type, k)}" aria-pressed="${k === st}">${l}${k ? ` <span>${ok.filter(o => o.statut === k).length}</span>` : ''}</button>`).join(''));
    poser($('#filtrer'), ic('filtre') + (actifs.length ? `<b>${actifs.length}</b>` : ''));
    $('#actifs').hidden = !actifs.length;
    poser($('#actifs'), actifs.map(([a, v, l]) => `<button class="bt petit actif" data-a="${a}" data-v="${E(v)}" aria-label="Enlever le filtre ${E(l)}">${E(l)}${ic('x')}</button>`).join('') + (actifs.length > 1 ? '<button class="bt petit bord" data-a="sans-filtre">Tout effacer</button>' : ''));
    g.className = !rs.length ? '' : st === 'encours' ? 'pile aere' : 'grille'; poser(g, rs.length ? st === 'encours' ? listeEnCours(rs) : cartes(rs, type === 'tout', ecran.tri === 'auteur') : vide('Aucun titre ici', actifs.length ? 'Aucun ne correspond à tous tes filtres.' : 'Ajoute un titre pour commencer.', actifs.length ? '<button class="bt" data-a="sans-filtre">Enlever les filtres</button>' : `<a class="bt" href="#/rechercher">${ic('plus')}Ajouter un titre</a>`));
  };
  $('#filtre').oninput = e => { ecran.filtre = e.target.value; dessiner(); }; ecran.dessiner = dessiner; dessiner(); if (neuf) scrollTo(0, positions[location.hash] || 0);
}
const choixCouleur = c => `<fieldset style="border:0;padding:0;margin:0"><legend style="font-weight:600;margin-bottom:10px;font-size:15px">Couleur</legend><div class="couleurs">${COULEURS.map((k, i) => `<label><input type="radio" name="couleur" value="${k}" aria-label="${['Rouge', 'Bleu', 'Vert', 'Prune', 'Ocre', 'Gris'][i]}" ${k === c ? 'checked' : ''}><i style="background:${k}"></i></label>`).join('')}</div></fieldset>`;
const formListe = (f, l = {}) => formulaire(f, champ('nom', 'Nom', 'required maxlength="60" placeholder="Soirées ciné"', l.nom) + choixCouleur(l.couleur || COULEURS[0]), l.id ? 'Enregistrer' : 'Créer la liste');
const feuilleDate = () => ouvrir(`${tete(dernierEtat.type !== 'livre' ? `Quand l'as-tu vu${dernierEtat.type === 'serie' ? 'e' : ''} ?` : "Quand l'as-tu fini ?")}<div class="pile"><button class="bt fort" data-a="jour" data-v="${jourIso()}">Aujourd'hui</button><button class="bt" data-a="jour" data-v="${jourIso(new Date(Date.now() - 864e5))}">Hier</button><label class="bt datech">Autre date<input type="date" id="autre-jour" max="${jourIso()}" aria-label="Autre date"></label></div>`);
async function noterJour(j) { await api(`oeuvres/${dernierEtat.id}/vues`, 'POST', { jour: j }); fermer(); await rafraichir(); }
const feuilleLien = (t, p, lien, texte) => { ecran.partage = texte; ouvrir(`${tete(t)}<div class="pile"><p>${p}</p><input readonly aria-label="Lien d'invitation" value="${E(lien)}" class="lien-champ"><button class="bt fort" data-a="partager">${navigator.share || window.EtagereAndroid ? 'Partager le lien' : 'Copier le lien'}</button></div>`); };
const confirmer = (t, p, a, bouton, d = '') => ouvrir(`${tete(t)}<div class="pile"><p>${p}</p><button class="bt fort" style="background:var(--err);color:var(--fond)" data-a="${a}" ${d}>${bouton}</button></div>`);

// --- Sauvegarde ------------------------------------------------------------
/** La copie automatique concerne ce téléphone et ce compte. */
const cleCopie = () => 'copie-' + moi.id, copieAuto = () => Number(localStorage.getItem(cleCopie())) || 0;
const ilYa = s => { const j = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(s * 1000).setHours(0, 0, 0, 0)) / 864e5); return j < 1 ? 'Aujourd’hui' : j < 2 ? 'Hier' : `Il y a ${j} jours`; };
async function telechargerCopie() {
  const d = await api('exporter'); if (!d.exporte_le) throw new Error('La sauvegarde n’a pas pu être préparée.');
  const u = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: 'application/json' })), a = document.createElement('a');
  a.href = u; a.download = `etagere-${jourIso()}.json`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4);
}
/** Dossier choisi sur l'appareil, retenu pour ce compte. Chrome sur Android redemande son accord après chaque fermeture du site. */
const dossierPossible = 'showDirectoryPicker' in window && !window.EtagereAndroid;
let dossier = null, copieDue = false;
const coffre = (mode, f) => new Promise((ok, non) => {
  const q = indexedDB.open('etagere', 1); q.onupgradeneeded = () => q.result.createObjectStore('dossiers'); q.onerror = () => non(q.error);
  q.onsuccess = () => { const tx = q.result.transaction('dossiers', mode), r = f(tx.objectStore('dossiers')); tx.oncomplete = () => { q.result.close(); ok(r.result); }; tx.onerror = tx.onabort = () => { q.result.close(); non(tx.error); }; };
});
async function rangerCopie() {
  const d = await api('exporter'); if (!d.exporte_le) throw new Error('La sauvegarde n’a pas pu être préparée.');
  const corps = new Blob([JSON.stringify(d)], { type: 'application/json' }), nom = `etagere-${jourIso()}.json`;
  try {
    const f = await dossier.getFileHandle(nom, { create: true }), w = await f.createWritable(); await w.write(corps); await w.close();
    if ((await f.getFile()).size !== corps.size) throw 0;
  } catch { throw new Error('La sauvegarde n’a pas pu être écrite. Choisis de nouveau le dossier.'); }
  localStorage.setItem(cleCopie(), Date.now()); copieDue = false;
  try { // on garde les 12 dernières, sans toucher aux autres fichiers du dossier
    const noms = []; for await (const n of dossier.keys()) if (/^etagere-\d{4}-\d\d-\d\d\.json$/.test(n)) noms.push(n);
    for (const n of noms.sort().slice(0, -12)) await dossier.removeEntry(n);
  } catch {}
}
/** À l'ouverture. Accord encore valable : une copie par jour, sans rien demander. Sinon, une fois par semaine, une carte sur l'accueil. */
async function copieAutomatique() {
  if (!moi?.id || window.EtagereAndroid) return;
  dossier = dossierPossible ? await coffre('readonly', s => s.get(moi.id)).catch(() => null) || null : null; copieDue = false;
  const age = Date.now() - copieAuto(); if (!copieAuto()) return;
  try {
    if (!dossierPossible) { if (age > 7 * 864e5) { await telechargerCopie(); localStorage.setItem(cleCopie(), Date.now()); dire('Sauvegarde téléchargée'); } return; }
    if (dossier && await dossier.queryPermission({ mode: 'readwrite' }) === 'granted') { if (age > 864e5) await rangerCopie(); return; }
  } catch {} // dossier supprimé ou serveur absent : la carte prend le relais
  if (dossierPossible && (!dossier || age > 7 * 864e5)) { copieDue = true; if (!location.hash || location.hash === '#/') await rafraichir(); }
}
const carteCopie = () => copieDue ? `<button class="tuile" data-a="${dossier ? 'copie' : 'dossier'}"><span class="plein"><strong>${dossier ? 'Sauvegarde de la semaine' : 'Choisis ton dossier de sauvegarde'}</strong><br><span class="sub">${dossier ? `Touche pour la ranger dans « ${E(dossier.name)} »` : 'Tes sauvegardes n’iront plus dans les téléchargements'}</span></span></button>` : '';
const etatCopie = () => copieAuto() ? `Dernière copie : ${ilYa(copieAuto() / 1000).toLowerCase()}` : '';
const feuilleSauvegarde = () => ouvrir(`${tete('Sauvegarde')}<div class="pile">
  <p>Une sauvegarde contient tes titres, notes, avis, dates, épisodes vus et listes.</p>
  ${window.EtagereAndroid ? '<a class="bt fort" href="/api/exporter" download>Télécharger maintenant</a>'
    : !dossierPossible ? `<label class="coche ligne"><input type="checkbox" id="copie-auto" ${copieAuto() ? 'checked' : ''}><span class="plein">Télécharger chaque semaine<br><span class="sub">${etatCopie() || 'Quand tu ouvres Étagère'}</span></span></label><button class="bt fort" data-a="copie">Télécharger maintenant</button>`
    : dossier && copieAuto() ? `<p><strong>Dossier « ${E(dossier.name)} »</strong><br><span class="sub">${etatCopie()}</span></p><button class="bt fort" data-a="copie">Sauvegarder maintenant</button><div class="puces libre"><button class="bt petit bord" data-a="dossier">Changer de dossier</button><button class="bt petit bord" data-a="arreter-copie">Arrêter</button></div>`
    : `<p class="sub">Crée par exemple un dossier « Étagère » dans Documents. Les 12 dernières sauvegardes y sont gardées.</p><button class="bt fort" data-a="dossier">Choisir un dossier</button>`}
  <h2>Restaurer</h2><button class="bt" data-a="historique">Choisir une date</button>
  <label class="bt">Choisir un fichier<input type="file" id="fichier-copie" accept=".json,application/json" class="invisible"></label></div>`);
async function lireCopie(f) {
  let d; try { if (f.size > 19e6) throw 0; d = JSON.parse(await f.text()); } catch { throw new Error('Ce fichier n’est pas une sauvegarde d’Étagère.'); }
  await apercuCopie({ fichier: d });
}
async function apercuCopie(d) {
  const r = await api('restaurer', 'POST', { ...d, essai: true }); ecran.copie = d;
  const quoi = [r.titres && pluriel(r.titres, 'titre'), r.listes && pluriel(r.listes, 'liste')].filter(Boolean).join(' et ');
  ouvrir(`${tete('Restaurer')}<div class="pile"><p>${/^\d{4}-\d\d-\d\d$/.test(r.date) ? `Sauvegarde du ${dateFr(r.date)}. ` : ''}${quoi ? `<b>${quoi}</b> à remettre.` : 'Tu as déjà tous les titres et toutes les listes de cette sauvegarde.'}</p>${quoi && (r.deja || r.listes_deja) ? '<p class="sub">Ce que tu as déjà ne changera pas.</p>' : ''}${quoi ? '<button class="bt fort" data-a="restaurer">Restaurer</button>' : '<button class="bt" data-a="fermer">Fermer</button>'}</div>`);
}

// --- Actions ----------------------------------------------------------------
// --- Notifications du site et du raccourci -----------------------------------
const surIphone = /iPhone|iPad/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
const pushPossible = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const monAbonnement = async () => pushPossible ? (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() : null;
async function couperPush() { const s = await monAbonnement(); localStorage.removeItem('notifs'); await s?.unsubscribe().catch(() => {}); if (moi?.id) await api('abonnement', 'DELETE'); }
async function abonnerPush(essai) {
  const { cle } = await api('abonnement'), r = await navigator.serviceWorker.ready, octets = Uint8Array.from(atob(cle.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  let s = await r.pushManager.getSubscription();
  if (s && essai) { await s.unsubscribe(); s = null; } // on repart de zéro : l'ancien a pu être fait avec une autre clé
  try { s ||= await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: octets }); } catch { throw new Error('Ton navigateur n’a pas pu activer les notifications. Vérifie ta connexion, puis réessaie.'); }
  await api('abonnement', 'PUT', { adresse: s.endpoint, decalage: -new Date().getTimezoneOffset(), essai }); localStorage.notifs = '1';
}
/** À chaque ouverture : l'abonnement suit la session et l'heure locale. */
const entretenirPush = () => { if (moi?.id && pushPossible && localStorage.notifs === '1' && Notification.permission === 'granted') abonnerPush(false).catch(() => {}); };

// --- Appui long ou clic droit : les actions d'un titre, d'une liste ou d'un ami -------------
async function vuAujourdhui(o) { await classer(o); aj.statut = 'fini'; aj.jour = jourIso(); aj.avec = new Set(aj.amis.filter(a => a.vu !== null).map(a => a.id)); feuilleClasser(); }
async function apresMenu(o, statut) {
  if (!/^#\/(rechercher|ajouter)/.test(location.hash)) return rafraichir();
  ecran.resultats?.forEach(r => { if (r.id === o.id) r.statut = statut; }); majBoutons();
}
const rang = (a, i, l, d = '', danger) => `<button data-a="${a}" ${d} ${danger ? 'class="danger"' : ''}>${ic(i)}<strong class="plein">${l}</strong></button>`;
const rangLien = (h, i, l) => `<a href="#/${h}" data-ferme>${ic(i)}<strong class="plein">${l}</strong></a>`;
const feuilleMenu = (entete, rangs) => { navigator.vibrate?.(10); ouvrir(`<div class="ligne" style="margin-bottom:8px">${entete}<button class="rond" data-a="fermer" aria-label="Fermer">${ic('x')}</button></div><div class="rangs menu">${rangs}</div>`); };
/** Un titre : r vient d'un résultat de recherche ou d'une suggestion ; element est sa place dans la liste affichée. */
async function menuTitre(id, r, element) {
  const b = id && (await maBiblio()).find(x => x.id === id);
  if (!b && !element) return classer(r || await api('oeuvres/' + id));
  const o = ecran.menu = b || element, suite = b?.type === 'serie' && b.statut === 'encours' && b.suivi?.suite, partage = element && dernierEtat.membres.length > 1;
  feuilleMenu(`${couv(o, 'c52')}<span class="plein"><h2>${E(o.titre)}</h2><span class="sub">${nature(o)}${b ? ', ' + nomStatut(o.type, b.statut).toLowerCase() : ''}</span></span>`, [
    suite && rang('m-episode', 'check', `J'ai vu : ${episode(suite).toLowerCase()}`),
    b?.statut !== 'fini' && rang('m-vu', 'check', o.type === 'livre' ? 'Je l’ai fini' : o.type === 'serie' ? 'Je l’ai vue en entier' : 'Je l’ai vu'),
    rang('m-classer', b ? 'list' : 'plus', b ? 'Statut, amis et listes' : 'Ajouter à ma collection'),
    b && rang('m-favori', 'heart', b.favori ? 'Enlever des favoris' : 'Mettre en favori'),
    partage && rang('fait', 'check', element.fait ? 'Remettre dans la liste' : o.type === 'livre' ? 'Marquer comme lu dans la liste' : 'Vu ensemble dans la liste', `data-id="${element.id}"`),
    element && rang('enlever', 'x', 'Enlever de cette liste', `data-id="${element.id}"`),
    b && rang('m-retirer', 'x', `Retirer de mes ${TYPES[sorte(o)].des}`, '', true)].filter(Boolean).join(''));
}
/** Les actions d'une liste ou d'un ami lisent dernierEtat : on le prête le temps du menu, puis on le rend à la page. */
function preter(etat) { ecran.derriere ||= { etat: dernierEtat }; dernierEtat = etat; }
async function menuListe(id) {
  const l = await api('listes/' + id), mien = l.proprio === moi.id; preter(l);
  feuilleMenu(`<h2 class="plein">${E(l.nom)}</h2>`, rangLien('ajouter/' + id, 'plus', 'Ajouter des titres') + rang('inviter', 'share', 'Inviter quelqu’un') + rang('modifier-l', 'more', 'Nom, couleur et membres') + rang('fin-liste', 'x', mien ? 'Supprimer la liste' : 'Quitter la liste', '', true));
}
async function menuAmi(id) {
  const a = (await api('amis')).amis.find(x => x.id === id); if (!a) return; preter(a);
  feuilleMenu(`${avatar(a)}<h2 class="plein">${E(a.nom)}</h2>`, rangLien('ami/' + id, 'heart', 'Vos titres en commun') + rangLien('rechercher/' + id, 'plus', `Ajouter un titre avec ${E(a.nom)}`) + rang('menu-ami', 'x', 'Retirer de mes amis', '', true));
}
/** Renvoie ce qu'il faut ouvrir pour l'élément touché, ou rien. */
function menuDe(cible) {
  if (!moi?.id || feuille.open) return null;
  const x = cible.closest('.pose, a[href^="#/fiche/"], .tuile, a[href^="#/liste/"], a[href^="#/ami/"], [data-a=avec], [data-a=resultat], [data-a=proche], .rangs > div'); if (!x) return null;
  const s = '[data-a=resultat], [data-a=proche], [data-a=avec], a[href^="#/fiche/"], a[href^="#/liste/"], a[href^="#/ami/"]', y = x.matches(s) ? x : $(s, x); if (!y || !vue.contains(y)) return null;
  const { a, n, id } = y.dataset, [, page, num] = (y.getAttribute('href') || '').split('/');
  if (a === 'avec') return +id ? () => menuAmi(+id) : null;
  if (a) { const r = a === 'resultat' ? ecran.resultats[n] : dernierEtat.infos.proches[n]; return ecran.cible ? null : () => menuTitre(r.id, r); }
  if (page === 'liste') return () => menuListe(+num);
  if (page === 'ami') return () => menuAmi(+num);
  return () => menuTitre(+num, null, location.hash.startsWith('#/liste/') && dernierEtat?.elements?.find(e => e.id === +num));
}
const tactile = matchMedia('(pointer: coarse)'), texteLibre = c => c.closest('input, textarea, select, .texte, .resume');
// Au doigt, on mesure l'appui nous-mêmes : iPhone n'envoie pas « contextmenu », Android l'envoie à peu près en même temps.
let appui = null;
const appuyer = () => { clearTimeout(appui?.minuteur); if (appui?.menu && !appui.long) { appui.long = true; tenter(appui.menu); } };
document.addEventListener('contextmenu', e => {
  if (texteLibre(e.target)) return;
  if (appui) { e.preventDefault(); return appuyer(); }
  const f = menuDe(e.target);
  if (f || tactile.matches) e.preventDefault(); // à la souris, le menu du navigateur reste là où l'appli n'a rien à proposer
  if (f) tenter(f);
});
document.addEventListener('dragstart', e => e.preventDefault());
document.addEventListener('touchstart', e => {
  clearTimeout(appui?.minuteur); appui = null; if (e.touches.length > 1 || texteLibre(e.target)) return;
  const { clientX: x, clientY: y } = e.touches[0]; appui = { x, y, menu: menuDe(e.target), long: false, minuteur: setTimeout(appuyer, 500) };
}, { passive: true });
const lacher = () => { clearTimeout(appui?.minuteur); appui = null; };
document.addEventListener('touchmove', e => { const t = e.touches[0]; if (appui && !appui.long && Math.hypot(t.clientX - appui.x, t.clientY - appui.y) > 10) lacher(); }, { passive: true });
document.addEventListener('touchcancel', lacher);
document.addEventListener('touchend', e => { if (appui?.long && e.cancelable) e.preventDefault(); lacher(); }, { passive: false }); // l'appui long ne compte pas aussi comme un clic
document.addEventListener('click', e => { if (e.target.closest('[data-ferme]')) fermer(); });

const ACTIONS = {
  sauvegarde: () => feuilleSauvegarde(),
  async historique() {
    const hs = await api('historique');
    ouvrir(`${tete('Choisir une date')}<p class="sub" style="margin-bottom:12px">Chaque nuit, ton serveur garde une copie : les 14 derniers jours, puis une par mois pendant un an. Tu verras ce qui revient avant de valider.</p>${hs.length ? `<div class="rangs">${hs.map(h => `<button data-a="copie-du" data-v="${E(h.nom)}"><strong class="plein">${new Date(h.quand * 1000).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, c => c.toUpperCase())}</strong><span class="sub">${new Date(h.quand * 1000).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span></button>`).join('')}</div>` : '<p>La première copie sera faite cette nuit.</p>'}`);
  },
  'copie-du': b => apercuCopie({ copie: b.dataset.v }),
  async copie() {
    if (!dossier) { await telechargerCopie(); if (copieAuto()) localStorage.setItem(cleCopie(), Date.now()); return dire('Sauvegarde téléchargée'); }
    if (await dossier.requestPermission({ mode: 'readwrite' }) !== 'granted') return dire('Sans ton accord, la sauvegarde ne peut pas se faire');
    await rangerCopie(); if (feuille.open) feuilleSauvegarde(); await rafraichir(); dire(`Sauvegarde rangée dans « ${dossier.name} »`);
  },
  async dossier() {
    let d; try { d = await showDirectoryPicker({ id: 'etagere', mode: 'readwrite', startIn: 'documents' }); } catch (err) { if (err.name === 'AbortError') return; throw new Error('Ce dossier ne peut pas être utilisé. Choisis-en un autre.'); }
    if (await d.requestPermission({ mode: 'readwrite' }) !== 'granted') return dire('Sans ton accord, la sauvegarde ne peut pas se faire');
    const avant = dossier; dossier = d;
    try { await rangerCopie(); await coffre('readwrite', s => s.put(d, moi.id)); } catch (err) { dossier = avant; throw err; }
    if (feuille.open) feuilleSauvegarde(); await rafraichir(); dire(`Sauvegarde rangée dans « ${d.name} »`);
  },
  async 'arreter-copie'() { localStorage.removeItem(cleCopie()); await coffre('readwrite', s => s.delete(moi.id)); dossier = null; copieDue = false; feuilleSauvegarde(); await rafraichir(); dire('Sauvegarde automatique arrêtée'); },
  async restaurer() { const r = await api('restaurer', 'POST', { ...ecran.copie, essai: false }); ecran.copie = null; fermer(); await rafraichir(); dire([r.titres && pluriel(r.titres, 'titre'), r.listes && pluriel(r.listes, 'liste')].filter(Boolean).join(' et ') + ' de retour'); },
  async sauver() { await api('sauvegardes', 'POST', {}); await rafraichir(); dire('Copie faite'); },
  'retour-copie': b => confirmer('Revenir à cette copie ?', `Toute l’appli reprendra son état du ${new Date(b.dataset.quand * 1000).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}, <b>pour tout le monde</b>. Une copie de l’état actuel est faite juste avant, pour pouvoir annuler. Les mots de passe ne changent pas.`, 'retour-copie-oui', 'Revenir à cette copie', `data-v="${E(b.dataset.v)}"`),
  async 'retour-copie-oui'(b) { await api('sauvegardes/retour', 'POST', { nom: b.dataset.v }); await oublierLocal(); location.reload(); },
  async push() {
    if (!pushPossible) return ouvrir(`${tete('Notifications')}<p>${surIphone ? 'Sur iPhone, ajoute d’abord Étagère à ton écran d’accueil : dans Safari, touche Partager, puis « Sur l’écran d’accueil ». Ouvre ensuite Étagère depuis cette icône et reviens ici.' : 'Ce navigateur ne permet pas les notifications. Essaie avec Chrome, Firefox ou Edge.'}</p>`);
    if (localStorage.notifs === '1' && await monAbonnement()) { await couperPush(); await rafraichir(); return dire('Notifications désactivées'); }
    if (await Notification.requestPermission() !== 'granted') return ouvrir(`${tete('Notifications bloquées')}<p>Autorise les notifications d’Étagère dans les réglages de ton téléphone ou de ton navigateur, puis touche de nouveau cette ligne.</p>`);
    dire('Activation en cours'); await abonnerPush(true); await rafraichir(); dire('Notifications activées, un essai arrive');
  },
  'm-vu': () => vuAujourdhui(ecran.menu),
  'm-classer': () => classer(ecran.menu),
  'm-episode': async () => { const o = ecran.menu; fermer(); await cocher(o, [o.suivi.suite], true, o.avec); },
  'm-favori': async () => { const o = ecran.menu; await suivre(o.id, { favori: !o.favori }); fermer(); await apresMenu(o, o.statut); dire(o.favori ? 'Enlevé des favoris' : 'Ajouté aux favoris'); },
  'm-retirer': () => confirmer('Retirer ce titre ?', 'Ta note, ton avis, tes dates et tes épisodes pour ce titre seront supprimés. Il reste dans tes listes et chez tes amis.', 'm-retirer-oui', 'Retirer'),
  'm-retirer-oui': async () => { const o = ecran.menu; await api(`oeuvres/${o.id}/suivi`, 'DELETE'); fermer(); await apresMenu(o, null); dire(`${o.titre} est retiré`); },
  'modifier-l': () => ACTIONS['menu-liste'](),
  notifs() { EtagereAndroid.reglerNotifications(); },
  fermer, recharger: () => location.reload(),
  retour: () => niveau > 0 ? history.back() : aller('/', true),
  type: b => { ecran.type = b.dataset.v; $$('[data-a=type]').forEach(x => x.setAttribute('aria-pressed', x === b)); chercher(); },
  filtrer: () => { ecran.tousGenres = false; feuilleFiltres(); },
  'tous-genres': () => { ecran.tousGenres = true; feuilleFiltres(); },
  'sans-filtre': () => { Object.assign(ecran, SANS_FILTRE); refiltrer(); },
  anim: b => { ecran.anim = b.dataset.v; refiltrer(); },
  genre: b => { const g = b.dataset.v; ecran.genres = ecran.genres.includes(g) ? ecran.genres.filter(x => x !== g) : [...ecran.genres, g]; refiltrer(); },
  qui: b => { ecran.ami = +b.dataset.v; refiltrer(); },
  tri: b => { ecran.tri = b.dataset.v; refiltrer(); },
  favoris: () => { ecran.favoris = !ecran.favoris; refiltrer(); },
  'chercher-ailleurs': () => { ecran.q = ecran.filtre.trim(); ecran.type = 'tout'; aller('/rechercher'); },
  scanner,
  resultat: async b => aller('/fiche/' + await identifiant(ecran.resultats[b.dataset.n])),
  async ajout(b) {
    const r = ecran.resultats[b.dataset.n], c = ecran.cible;
    if (!c) return classer(r);
    const oui = !(r.id && c.ids.has(r.id)); await dansCible(r, oui);
    dire(oui ? `${r.titre} est dans ${c.nom}` : `${r.titre} est enlevé de ${c.nom}`, () => dansCible(r, !oui));
  },
  async personne(b) { const m = ecran.memoire, id = +b.dataset.id; if (id) m.films = await api('personnes/' + id); m.pers = id; if (ecran.memoire === m) ecran.montrerTout(); },
  nom: b => { ecran.q = b.textContent; ecran.type = 'tout'; aller('/rechercher'); },
  onglet: b => { history.replaceState({ p: niveau }, '', '#' + b.dataset.v); return rafraichir(); },
  'retour-liste': b => niveau > 0 ? history.back() : aller(b.dataset.v, true),
  classer: () => classer(dernierEtat),
  'aj-statut': b => { aj.statut = aj.statut === b.dataset.v && !aj.avant ? null : b.dataset.v; if (!aj.touche) cocherAmis(); feuilleClasser(); if (aj.statut === 'encours') return chargerAvancee(); },
  'sorties-type': b => { ecran.sorties = b.dataset.v; return rafraichir(); },
  mois: b => { const [a, m] = ecran.mois.split('-').map(Number), d = new Date(a, m - 1 + +b.dataset.v, 1); ecran.mois = jourIso(d).slice(0, 7); return rafraichir(); },
  'jour-cal': b => { ecran.jour = b.dataset.v; return rafraichir(); },
  'aj-ami': b => { const a = +b.dataset.id; aj.touche = true; aj.avec.has(a) ? aj.avec.delete(a) : aj.avec.add(a); aj.statut ||= 'envie'; feuilleClasser(); },
  'aj-jour': b => { aj.jour = b.dataset.v || null; feuilleClasser(); },
  'aj-liste': b => { const l = +b.dataset.id; aj.choisies.has(l) ? aj.choisies.delete(l) : aj.choisies.add(l); feuilleClasser(); },
  'aj-valider': validerClassement,
  manuel: () => ouvrir(tete('Créer une fiche') + formulaire('manuel', `<label>Type<select name="type"><option value="film">Film</option><option value="serie" ${ecran.type === 'serie' ? 'selected' : ''}>Série</option><option value="anime" ${ecran.type === 'anime' ? 'selected' : ''}>Animé</option><option value="livre" ${ecran.type === 'livre' ? 'selected' : ''}>Livre</option></select></label>` + champ('titre', 'Titre', 'required maxlength="300"', ecran.q) + champ('createur', 'Réalisateur ou auteur', 'maxlength="200"') + champ('annee', 'Année', 'type="number" min="-3000" max="2200"'), 'Créer')),
  'modifier-oeuvre': () => ouvrir(tete('Modifier la fiche') + formulaire('modifier-oeuvre', champ('titre', 'Titre', 'required maxlength="300"', dernierEtat.titre) + champ('createur', 'Réalisateur ou auteur', 'maxlength="200"', dernierEtat.createur) + champ('annee', 'Année', 'type="number" min="-3000" max="2200"', dernierEtat.annee), 'Enregistrer')),
  proche: async b => aller('/fiche/' + await identifiant(dernierEtat.infos.proches[b.dataset.n])),
  date: () => feuilleDate(), jour: b => noterJour(b.dataset.v),
  'oter-date': async b => { await api('vues/' + b.dataset.id, 'DELETE'); await rafraichir(); },
  favori: async () => { await suivre(dernierEtat.id, { favori: !dernierEtat.suivi.favori }); await rafraichir(); },
  avis: () => ouvrir(tete('Ton avis') + formulaire('avis', `<label><span class="sub">Visible par les personnes avec qui ce titre est en commun.</span><textarea name="avis" maxlength="5000" aria-label="Ton avis">${E(dernierEtat.suivi.avis)}</textarea></label>`, 'Enregistrer')),
  suite: b => { b.previousElementSibling.classList.remove('court'); b.remove(); },
  oublier: () => confirmer('Retirer ce titre ?', 'Ta note, ton avis, tes dates et tes épisodes pour ce titre seront supprimés. Il reste dans tes listes et chez tes amis.', 'oublier-oui', 'Retirer'),
  'oublier-oui': async () => { await api(`oeuvres/${dernierEtat.id}/suivi`, 'DELETE'); fermer(); await rafraichir(); },
  'nouvelle-liste': b => ouvrir(tete('Nouvelle liste') + formListe(b.closest('dialog') ? 'liste-ici' : 'nouvelle-liste')),
  'menu-liste': () => { const l = dernierEtat, mien = l.proprio === moi.id; ouvrir(`${tete(E(l.nom))}${formListe('modifier-liste', l)}${mien && l.membres.length > 1 ? `<h2 style="margin:24px 0 4px">Membres</h2><div class="rangs">${l.membres.filter(m => m.id !== moi.id).map(m => `<div>${avatar(m)}<strong class="plein">${E(m.nom)}</strong><button class="bt petit bord" data-a="oter-membre" data-id="${m.id}">Retirer</button></div>`).join('')}</div>` : ''}<button class="bt bord danger" style="width:100%;margin-top:16px" data-a="fin-liste">${mien ? 'Supprimer la liste' : 'Quitter la liste'}</button>`); },
  avec: b => { ecran.avec = +b.dataset.id; ecran.hero = 0; return rafraichir(); },
  autre: async () => { const b = await maBiblio(), c = b.filter(o => aVoir(o) && o.id !== ecran.hero && (!ecran.avec || o.avec.includes(ecran.avec))); ecran.hero = c[Math.floor(Math.random() * c.length)]?.id; await rafraichir(); },
  async regarder() { const o = ecran.heros; await classer(o); aj.statut = 'fini'; aj.jour = jourIso(); cocherAmis(); if (ecran.avec) { aj.avec.add(ecran.avec); aj.touche = true; } feuilleClasser(); },
  'episode-suivant': async b => { const o = biblio.find(x => x.id == b.dataset.id); await cocher(o, [o.suivi.suite], true, o.avec); },
  terminer: b => vuAujourdhui(dernierEtat?.id == b.dataset.id ? dernierEtat : biblio.find(x => x.id == b.dataset.id)),
  episode: async b => { const [s, e] = b.dataset.v.split('-').map(Number); await cocher(dernierEtat, [[s, e]], b.getAttribute('aria-pressed') !== 'true', amisEpisodes()); },
  saison: async b => { const s = +b.dataset.v, oui = b.dataset.oui === '1', vus = new Set(dernierEtat.infos.suivi.episodes.map(x => x.join('-'))); await cocher(dernierEtat, sortis(dernierEtat.infos, s).filter(x => vus.has(x.join('-')) !== oui), oui, amisEpisodes()); },
  'ep-avec': b => { ecran.sansAmis = b.getAttribute('aria-pressed') === 'true' ? dernierEtat.id : 0; b.setAttribute('aria-pressed', !ecran.sansAmis); },
  renvoyer: async () => { await api('inscription', 'POST', ecran.inscription); dire('E-mail renvoyé'); },
  'ami-vue': b => { ecran.amiVue = b.dataset.v; return rafraichir(); },
  'ajouter-ami': () => ouvrir(`${tete('Ajouter un ami')}<p style="margin-bottom:16px">Vous verrez seulement les titres que vous mettez en commun.</p>${formulaire('ami', mail(), "Envoyer l'invitation")}<button class="bt" style="width:100%;margin-top:12px" data-a="lien-ami">Partager un lien</button>`),
  async 'lien-ami'() {
    const r = await api('amis/lien', 'POST', {});
    feuilleLien('Inviter un ami', "Envoie ce lien à ton ami. Il marche pour une seule personne, pendant 14 jours.", `${r.adresse || location.origin}/#/rejoindre/${r.jeton}`, 'Deviens mon ami sur Étagère');
  },
  'accepter-ami': async b => { await api(`amis/${b.dataset.id}/accepter`, 'POST', {}); await rafraichir(); dire('Vous êtes amis'); },
  'refuser-ami': async b => { await api('amis/' + b.dataset.id, 'DELETE'); await rafraichir(); },
  'menu-ami': () => confirmer(`Retirer ${E(dernierEtat.nom)} de tes amis ?`, "Vos titres ne seront plus en commun, et chacun garde les siens avec ses notes. Si vous redevenez amis, tout ce que vous aviez en commun reviendra.", 'fin-ami', 'Retirer'),
  'fin-ami': async () => { await api('amis/' + dernierEtat.id, 'DELETE'); fermer(); aller('/profil', true); },
  'oter-membre': async b => { await api(`listes/${dernierEtat.id}/membres/${b.dataset.id}`, 'DELETE'); fermer(); await rafraichir(); },
  'fin-liste': () => { const mien = dernierEtat.proprio === moi.id; confirmer(mien ? 'Supprimer la liste ?' : 'Quitter la liste ?', mien ? 'Elle disparaîtra aussi chez les personnes avec qui tu la partages. Tes notes et avis restent.' : 'Il te faudra une nouvelle invitation pour revenir.', 'fin-liste-oui', mien ? 'Supprimer' : 'Quitter'); },
  'fin-liste-oui': async () => { await api('listes/' + dernierEtat.id, 'DELETE'); fermer(); aller('/listes', true); },
  async inviter() {
    const r = await api(`listes/${dernierEtat.id}/lien`, 'POST', {}), lien = `${r.adresse || location.origin}/#/rejoindre/${r.jeton}`;
    feuilleLien('Inviter', 'Envoie ce lien à la personne de ton choix. Toute personne qui a le lien peut rejoindre la liste pendant 14 jours.', lien, `Rejoins ma liste « ${dernierEtat.nom} » sur Étagère`);
  },
  async partager() {
    const i = $('input', feuille);
    if (window.EtagereAndroid) return EtagereAndroid.partager(`${ecran.partage} : ${i.value}`);
    if (navigator.share) return navigator.share({ text: ecran.partage, url: i.value }).catch(() => {});
    i.select(); try { await navigator.clipboard.writeText(i.value); } catch { document.execCommand('copy'); } dire('Lien copié');
  },
  vote: async b => { const e = dernierEtat.elements.find(x => x.id == b.dataset.id); await api(`listes/${dernierEtat.id}/oeuvres/${e.id}`, 'PUT', { vote: !e.vote }); await rafraichir(); },
  'menu-element': b => { const e = dernierEtat.elements.find(x => x.id == b.dataset.id); ouvrir(`${tete(E(e.titre))}<div class="pile"><button class="bt" data-a="fait" data-id="${e.id}">${e.fait ? 'Remettre dans la liste' : e.type !== 'livre' ? `Marquer comme vu${e.type === 'serie' ? 'e' : ''} ensemble` : 'Marquer comme lu'}</button><button class="bt bord danger" data-a="enlever" data-id="${e.id}">Enlever de la liste</button></div>`); },
  fait: async b => { const e = dernierEtat.elements.find(x => x.id == b.dataset.id); await api(`listes/${dernierEtat.id}/oeuvres/${e.id}`, 'PUT', { fait: !e.fait }); fermer(); await rafraichir(); },
  enlever: async b => { const l = dernierEtat.id, o = b.dataset.id; await api(`listes/${l}/oeuvres/${o}`, 'DELETE'); fermer(); await rafraichir(); dire('Enlevé de la liste', async () => { await api(`listes/${l}/oeuvres/${o}`, 'PUT', {}); await rafraichir(); }); },
  choisir() { // un titre qui a plus de cœurs a plus de chances de sortir
    const es = dernierEtat.elements.filter(e => !e.fait && (e.id !== ecran.tire || dernierEtat.elements.filter(x => !x.fait).length < 2)), total = es.reduce((t, e) => t + 1 + e.votes, 0);
    let x = Math.random() * total; const e = es.find(y => (x -= 1 + y.votes) < 0) || es[0]; ecran.tire = e.id;
    ouvrir(`${tete(e.type !== 'livre' ? 'Ce sera...' : 'À lire :')}<div class="pile" style="align-items:center;text-align:center">${couv(e, 'tire')}<h1>${E(e.titre)}</h1><p class="sub">${E([e.annee, e.createur].filter(Boolean).join(', '))}</p><a class="bt fort" style="width:100%" href="${lienFiche(e)}">Voir la fiche</a><button class="bt" style="width:100%" data-a="choisir">${ic('dice')}Un autre</button></div>`);
    $('.tire', feuille).style.width = '180px';
  },
  rejoindre: async () => { const j = localStorage.getItem('invitation'); const r = await api('rejoindre', 'POST', { jeton: j }); localStorage.removeItem('invitation'); aller(r.suite, true); },
  compte: () => ouvrir(tete('Ton compte') + formulaire('compte', champ('nom', 'Prénom', 'required maxlength="40" autocomplete="given-name"', moi.nom) + `<p class="sub">Laisse les deux cases vides pour garder ton mot de passe. Le changer déconnecte tes autres appareils.</p>` + mdpChamp('Mot de passe actuel', 'current-password', 'ancien').replace(' required', '') + mdpChamp('Nouveau mot de passe', 'new-password').replace(' required', ''), 'Enregistrer')),
  credits: () => ouvrir(`${tete('À propos')}<div class="pile"><p>Étagère garde tes films, tes séries et tes livres sur ton propre serveur.</p><img src="/tmdb.svg" alt="TMDB" width="56" height="56"><p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p><p class="sub">Les films et les séries viennent de TMDB, les plateformes de JustWatch, les livres de Google Books et d'Open Library.</p></div>`),
  sortir: async () => { await couperPush().catch(() => {}); await api('deconnexion', 'POST', {}); await oublierLocal(); moi = await api('moi'); aller('/', true); },
  'supprimer-compte': () => ouvrir(tete('Supprimer ton compte ?') + '<p style="margin-bottom:16px">Tes films, séries, livres, avis et les listes que tu as créées seront effacés. Les copies de secours du serveur les gardent encore un an au plus.</p>' + formulaire('supprimer-compte', mdpChamp('Ton mot de passe', 'current-password'), 'Tout supprimer')),
  'test-mail': async () => { dire('Envoi en cours'); const r = await api('reglages/test-mail', 'POST', {}); dire('E-mail envoyé à ' + r.a); },
  'oter-compte': b => confirmer(`Supprimer le compte de ${E(b.dataset.nom)} ?`, 'Ses avis et les listes créées par cette personne seront effacés pour toujours.', 'oter-compte-oui', 'Supprimer', `data-id="${b.dataset.id}"`),
  'oter-compte-oui': async b => { await api('comptes/' + b.dataset.id, 'DELETE'); fermer(); await rafraichir(); },
};
const occupes = new WeakSet(); // évite le double appui
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]');
  if (e.target === feuille) return fermer();
  if (!b || b.disabled) return;
  if (occupes.has(b)) return; occupes.add(b);
  try { await ACTIONS[b.dataset.a](b); } catch (err) { dire(err.message); }
  occupes.delete(b);
});

// --- Formulaires ------------------------------------------------------------
const nombre = v => v === '' ? null : Number(v);
const FORMS = {
  installer: async d => entrer(await api('installer', 'POST', d)), connexion: async d => entrer(await api('connexion', 'POST', d)),
  async inscription(d) { ecran.inscription = { ...d, invitation: localStorage.getItem('invitation') || '' }; await api('inscription', 'POST', ecran.inscription); courrier('Regarde tes e-mails', `On a envoyé un lien de confirmation à <b>${E(d.email)}</b>. Il est valable 24 heures. Pense à regarder dans les indésirables.`, '<button class="bt" data-a="renvoyer">Je n’ai rien reçu, renvoyer</button>'); },
  async oubli(d) { await api('oubli', 'POST', d); courrier('Regarde tes e-mails', `Si un compte existe pour <b>${E(d.email)}</b>, un lien vient de partir. Il est valable une heure.`); },
  'nouveau-mdp': async d => { await entrer(await api('nouveau-mdp', 'POST', { ...d, jeton: ecran.jeton })); dire('Mot de passe changé'); },
  isbn: d => { const c = d.code.replace(/[\s-]/g, ''); if (!/^(97[89]\d{10}|\d{9}[\dXx])$/.test(c)) throw new Error("Ce numéro n'est pas un ISBN."); return parIsbn(c); },
  manuel: d => destination({ ...d, ...(d.type === 'anime' && { type: 'serie', anime: true }), source: 'manuel', annee: nombre(d.annee), image: '' }),
  'modifier-oeuvre': async d => { await api('oeuvres/' + dernierEtat.id, 'PUT', { ...d, annee: nombre(d.annee) }); fermer(); await rafraichir(); },
  ami: async d => { await api('amis', 'POST', d); await rafraichir(); ouvrir(`${tete('Invitation envoyée')}<div class="pile"><p>L'e-mail est parti vers <b>${E(d.email)}</b>. S'il n'arrive pas, il est peut-être dans les indésirables.</p><p class="sub">Avec un compte à cette adresse, ta demande s'affiche aussi sur l'accueil de l'appli.</p><button class="bt fort" data-a="fermer">D'accord</button><button class="bt" data-a="lien-ami">Partager aussi un lien</button></div>`); },
  avis: async d => { await suivre(dernierEtat.id, d); fermer(); await rafraichir(); },
  async 'nouvelle-liste'(d) { const r = await api('listes', 'POST', d); fermer(); aller('/liste/' + r.id); },
  async 'liste-ici'(d) { const { id } = await api('listes', 'POST', d); aj.listes.unshift({ id, ...d }); aj.choisies.add(id); feuilleClasser(); },
  'modifier-liste': async d => { await api('listes/' + dernierEtat.id, 'PUT', d); fermer(); await rafraichir(); },
  compte: async d => { if (d.ancien && !d.mdp) throw new Error('Indique ton nouveau mot de passe.'); moi = await api('moi', 'PUT', d); fermer(); dire('Enregistré'); await rafraichir(); },
  reglages: async d => { if (d.smtp_port) d.smtp_port = Number(d.smtp_port); moi = await api('reglages', 'PUT', d); ecran.memoire = null; await rafraichir(); dire('Enregistré'); },
  'supprimer-compte': async d => { await api('moi/supprimer', 'POST', d); fermer(); await oublierLocal(); moi = await api('moi'); aller('/', true); },
};
const courrier = (t, p, b = '') => { vue.innerHTML = `<h1>${t}</h1><p>${p}</p>${b}<a class="lien" href="#/">Retour à la connexion</a>`; if (location.hash === '#/' || !location.hash) $('.lien', vue).onclick = () => afficher(); };
document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, b = $('button.fort', f), err = $('.err', f);
  b.disabled = true; err.hidden = true;
  try { await FORMS[f.dataset.f](Object.fromEntries(new FormData(f))); } catch (x) { err.textContent = x.message; err.hidden = false; }
  b.disabled = false;
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { ecran.q = t.value; clearTimeout(attenteRecherche); attenteRecherche = setTimeout(() => { positions[location.hash] = 0; chercher(); }, 220); }
  if (t.id === 'note') { $('.etoiles .pts').style.setProperty('--n', t.value); $('#ntxt').textContent = +t.value ? t.value.replace('.', ',') : ''; }
  if (t.id === 'aj-note') { aj.note = +t.value; $('.etoiles .pts', feuille).style.setProperty('--n', t.value); $('#aj-ntxt').textContent = aj.note ? t.value.replace('.', ',') : ''; }
  if ((t.id === 'progres' || t.id === 'aj-pos') && t.type === 'range') { const r = t.id === 'progres' ? dernierEtat : aj.r, i = (t.id === 'progres' ? dernierEtat : aj).infos || {}; $(`#${t.id}-t`).textContent = posTexte({ type: r.type, pages: i.pages, duree: i.duree }, +t.value); }
  if (t.id === 'aj-pos' && t.validity.valid) aj.progres = 100 * t.value / t.dataset.max;
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'note') tenter(async () => { await suivre(dernierEtat.id, { note: +t.value || null }); });
  if (t.id === 'progres' && t.validity.valid) tenter(async () => { const p = 100 * t.value / t.dataset.max; await suivre(dernierEtat.id, { progres: p }); if (p === 100) { await classer(dernierEtat); aj.statut = 'fini'; feuilleClasser(); } });
  if (t.id === 'aj-date' && t.value && t.checkValidity()) { aj.jour = t.value; feuilleClasser(); }
  if (t.id === 'autre-jour' && t.value && t.checkValidity()) tenter(() => noterJour(t.value));
  if (t.id === 'fichier-copie' && t.files[0]) { const f = t.files[0]; t.value = ''; tenter(() => lireCopie(f)); }
  if (t.id === 'copie-auto') tenter(async () => { if (t.checked) { await telechargerCopie(); localStorage.setItem(cleCopie(), Date.now()); } else localStorage.removeItem(cleCopie()); await rafraichir(); dire(t.checked ? 'Première sauvegarde téléchargée' : 'Sauvegarde automatique arrêtée'); });
  if (t.id === 'ouvert') tenter(async () => { moi = await api('reglages', 'PUT', { inscriptions: t.checked }); });
});
feuille.addEventListener('close', () => { if (ecran.derriere) { dernierEtat = ecran.derriere.etat; ecran.derriere = null; } document.body.append(toast); feuille.innerHTML = ''; });

(async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  try { moi = await api('moi'); } catch (err) { vue.innerHTML = vide('Serveur injoignable', E(err.message), '<button class="bt fort" data-a="recharger">Réessayer</button>'); return; }
  afficher(); entretenirPush(); setTimeout(copieAutomatique, 1500);
})();
