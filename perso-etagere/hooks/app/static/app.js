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
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONES[n]}</svg>`;
const COULEURS = ['#c93a12', '#2743c9', '#0f6e56', '#8a2a6b', '#8a5a00', '#3d4250'];
const jourIso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dateFr = j => new Date(j + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const plat = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

let arreterCamera, niveau = history.state?.p || 0, moi = null, biblio = null, dernierEtat = null, retourArriere = true;
const ecran = { q: '', type: 'tout', resultats: null, tri: 'ajout', cible: null, avec: 0, ami: 0, avecAmi: 0, amiVue: 'avoir' }, positions = {};

async function api(chemin, methode = 'GET', corps) {
  let r, d;
  try {
    r = await fetch('/api/' + chemin, { method: methode, headers: corps === undefined ? {} : { 'Content-Type': 'application/json' }, body: corps === undefined ? undefined : JSON.stringify(corps) });
    d = await r.json();
  } catch {
    horsLigne(true);
    throw new Error(methode === 'GET' ? "Le serveur est injoignable pour l'instant." : "Hors connexion : ce changement n'a pas été enregistré.");
  }
  horsLigne(!!r.headers.get('X-Hors-Ligne'));
  if (r.ok) return d;
  if (r.status === 401 && moi?.id && chemin !== 'connexion') { await oublierLocal(); moi = await api('moi'); aller('/'); afficher(); }
  throw new Error(d.erreur || 'Une erreur est survenue.');
}
const horsLigne = oui => { $('#horsligne').hidden = !oui; };
const aller = (chemin, remplace) => { if (remplace) { history.replaceState({ p: niveau }, '', '#' + chemin); afficher(); } else { retourArriere = false; location.hash = chemin; } };
async function oublierLocal() {
  biblio = null; ecran.q = ''; ecran.resultats = null; localStorage.removeItem('recents');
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

// --- Morceaux d'écran -------------------------------------------------------
function couv(o, classe = '') {
  const a = Affiches.dessiner(o.titre);
  return `<span class="couv ${classe} ${o.type === 'livre' ? 'livre-c' : ''}" style="color:${a.encre}" aria-hidden="true">${a.svg}<b>${E(o.titre)}</b>${o.image ? `<img src="/img/${E(o.image)}" alt="" loading="lazy" decoding="async">` : ''}</span>`;
}
document.addEventListener('error', e => { if (e.target.matches?.('.couv img')) e.target.remove(); }, true);
const avatar = (m, classe = '') => `<span class="av ${classe}" style="background:${m.id === moi?.id ? '#3d4250' : COULEURS[m.id % 4]}" title="${E(m.nom)}" aria-hidden="true">${E([...m.nom][0].toUpperCase())}</span>`;
const avatars = ms => `<span class="avs">${ms.slice(0, 4).map(m => avatar(m)).join('')}</span>`;
const pts = n => `<span class="pts" style="--n:${n}" role="img" aria-label="${String(n).replace('.', ',')} sur 5"></span>`;
const nature = o => `<span class="${o.type}"><b>${o.type === 'film' ? 'Film' : 'Livre'}${o.annee ? ', ' + o.annee : ''}</b></span>`;
const noms = xs => xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' et ' + xs.at(-1);
/** Adresse de la plus belle image d'un titre : image de fond du film, sinon grande affiche. */
const grande = o => o.fond ? '/img/' + o.fond : o.image?.startsWith('tmdb/') ? '/img/tmdbg/' + o.image.slice(5) : o.image ? '/img/' + o.image : '';
const collage = (os, couleur = '#3d4250') => `<div class="collage" style="--c:${E(couleur)}" aria-hidden="true">${os.length ? Array.from({ length: 10 }, (_, i) => couv(os[i % os.length], 'muet')).join('') : ''}</div>`;
const rangAmis = (amis, actif, action, avant = '') => `<div class="gens">${avant}${amis.map(a => action ? `<button data-a="${action}" data-id="${a.id}" aria-pressed="${actif === a.id}">${avatar(a)}${E(a.nom)}</button>` : `<a href="#/ami/${a.id}">${avatar(a)}${E(a.nom)}</a>`).join('')}<button data-a="ajouter-ami"><span class="av vide-av">${ic('plus')}</span>Ajouter</button></div>`;
const demandes = ds => ds.map(d => `<div class="tuile">${avatar(d)}<span class="plein"><strong>${E(d.nom)} veut être ton ami</strong><br><span class="sub" style="overflow-wrap:anywhere">${E(d.email)}</span></span><button class="rond" data-a="refuser-ami" data-id="${d.id}" aria-label="Refuser">${ic('x')}</button><button class="rond actif" data-a="accepter-ami" data-id="${d.id}" aria-label="Accepter">${ic('check')}</button></div>`).join('');
const lienFiche = o => `#/fiche/${o.id}`;
const cartes = os => os.map(o => `<a class="carte" href="${lienFiche(o)}">${couv(o)}<strong>${E(o.titre)}</strong>${o.note ? pts(o.note) : ''}</a>`).join('');
const titre = (t, droite = '') => `<div class="entre"><h1>${t}</h1>${droite}</div>`;
const lienTitre = (t, h) => `<div class="entre"><h2>${t}</h2><a class="lien" href="#/${h}">Tout voir</a></div>`;
const vide = (t, p, action = '') => `<div class="vide"><h2>${t}</h2><p>${p}</p>${action}</div>`;
const ouvrir = html => { arreterCamera?.(); feuille.innerHTML = html; if (!feuille.open) feuille.showModal(); };
const fermer = () => feuille.close();
const tete = t => `<div class="entre" style="margin-bottom:16px"><h2>${t}</h2><button class="rond" data-a="fermer" aria-label="Fermer">${ic('x')}</button></div>`;
const champ = (nom, label, attrs = '', valeur = '') => `<label>${label}<input name="${nom}" value="${E(valeur)}" ${attrs}></label>`;
const mdpChamp = (label, auto, nom = 'mdp') => champ(nom, label, `type="password" autocomplete="${auto}" required ${auto === 'new-password' ? 'minlength="8" placeholder="8 caractères minimum"' : ''} maxlength="200"`);
const formulaire = (action, champs, bouton) => `<form data-f="${action}">${champs}<p class="err" role="alert" hidden></p><button class="bt fort">${bouton}</button></form>`;
const mail = (v = '') => champ('email', 'Adresse e-mail', 'type="email" autocomplete="email" inputmode="email" required maxlength="254"', v);

async function maBiblio(frais) { if (!biblio || frais) biblio = await api('bibliotheque'); return biblio; }
const STATUTS = {
  film: [['envie', 'À voir', 'Je veux le voir', 'plus'], ['fini', 'Déjà vu', 'Je peux donner ma note et la date', 'check']],
  livre: [['envie', 'À lire', 'Je veux le lire', 'plus'], ['encours', 'En cours', 'Je suis en train de le lire', 'livre'], ['fini', 'Lu', 'Je peux donner ma note et la date', 'check']],
};
const statutDe = o => o.type === 'film' && o.statut === 'encours' ? 'envie' : o.statut;
const nomStatut = (type, st) => STATUTS[type].find(x => x[0] === st)?.[1];
const range = (type, st) => o => o.type === type && statutDe(o) === st;
const profilLien = () => `<a href="#/profil" aria-label="Ton profil">${avatar(moi)}</a>`;
function onglet(type) {
  const noms = { envie: type === 'film' ? 'À voir' : 'À lire', encours: 'En cours', fini: type === 'film' ? 'Vus' : 'Lus' }, route = type === 'film' ? 'films' : 'livres';
  return async arg => {
    const [b, am] = await Promise.all([maBiblio(true), api('amis')]), st = noms[arg] && (type === 'livre' || arg !== 'encours') ? arg : 'envie', tous = b.filter(range(type, st));
    if (ecran.rayon !== route) { ecran.ami = 0; if (ecran.tri === 'favori') ecran.tri = 'ajout'; }
    ecran.rayon = route;
    if (!am.amis.some(a => a.id === ecran.ami)) ecran.ami = 0;
    setTimeout(() => remplirRayon(tous));
    return `${titre(type === 'film' ? 'Films' : 'Livres', profilLien())}
    <div class="segment">${STATUTS[type].map(([k]) => `<button data-a="onglet" data-v="/${route}/${k}" aria-pressed="${k === st}">${noms[k]} <span>${b.filter(range(type, k)).length}</span></button>`).join('')}</div>
    ${tous.length ? `<div class="pile"><div class="cherche"><label style="border-width:1px;border-color:var(--trait)">${ic('search')}<input id="filtre" type="search" aria-label="Filtrer" placeholder="Retrouver un titre"></label></div><div class="puces">${[['ajout', 'Récents'], ['favori', 'Favoris'], ...(st === 'fini' ? [['note', 'Mieux notés']] : []), ['titre', 'A à Z'], ['annee', 'Année']].map(([v, l]) => `<button class="bt petit" data-a="tri" data-v="${v}" aria-pressed="${ecran.tri === v}">${l}</button>`).join('')}</div>${am.amis.length ? `<div class="puces">${[{ id: 0, nom: 'Tous' }, ...am.amis].map(a => `<button class="bt petit bord" data-a="filtre-ami" data-id="${a.id}" aria-pressed="${ecran.ami === a.id}">${a.id ? avatar(a, 'p') + 'Avec ' : ''}${E(a.nom)}</button>`).join('')}</div>` : ''}</div><div class="grille" id="grille"></div>`
      : vide({ envie: type === 'film' ? 'Aucun film à voir' : 'Aucun livre à lire', encours: 'Aucune lecture en cours', fini: type === 'film' ? 'Aucun film vu' : 'Aucun livre lu' }[st], 'Cherche un titre, puis choisis où le ranger.', `<a class="bt fort" href="#/rechercher">${ic('plus')}Ajouter un ${type}</a>`)}`;
  };
}

function champRecherche() {
  setTimeout(chercher);
  return `<div class="pile" style="gap:16px"><div class="cherche"><label>${ic('search')}<input id="q" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="200" aria-label="Titre ou auteur" placeholder="Titre, auteur" value="${E(ecran.q)}"></label><button class="rond" data-a="scanner" aria-label="Scanner le code-barres d'un livre">${ic('scan')}</button></div>
    <div class="puces">${[['tout', 'Tout'], ['film', 'Films'], ['livre', 'Livres']].map(([k, l]) => `<button class="bt petit" data-a="type" data-v="${k}" aria-pressed="${ecran.type === k}">${l}</button>`).join('')}</div></div><div id="res" aria-live="polite"></div>`;
}
const boutonAjout = (r, n) => {
  const la = ecran.cible ? r.id && ecran.cible.ids.has(r.id) : r.statut, texte = ecran.cible ? 'Ajouté' : nomStatut(r.type, statutDe(r));
  return `<button class="bt petit ajout ${la ? 'la' : ''}" data-a="ajout" data-n="${n}" aria-label="${la ? (ecran.cible ? 'Enlever de la liste' : texte + ', modifier') : 'Ajouter'} : ${E(r.titre)}">${la ? ic('check') + texte : 'Ajouter'}</button>`;
};

// --- Écrans -----------------------------------------------------------------
const PAGES = {
  '': async () => {
    const [b, ls, am] = await Promise.all([maBiblio(true), api('listes'), api('amis')]);
    const avec = am.amis.find(a => a.id === ecran.avec), pour = o => !avec || o.avec.includes(avec.id);
    const voir = b.filter(range('film', 'envie')).filter(pour), cours = b.filter(range('livre', 'encours')), lire = b.filter(range('livre', 'envie'));
    const o = voir.find(x => x.id === ecran.hero) || voir[Math.floor(Math.random() * voir.length)];
    ecran.hero = o?.id; ecran.heros = o;
    const soir = new Date().getHours() < 5 || new Date().getHours() >= 17 ? 'Ce soir' : "Aujourd'hui", fond = o && grande(o);
    const duree = o?.duree ? `${Math.floor(o.duree / 60)} h ${String(o.duree % 60).padStart(2, '0')}` : '';
    return `<section class="hero">${o ? (fond ? `<img class="hfond" src="${E(fond)}" alt="">` : `<div class="hfond">${Affiches.dessiner(o.titre).svg}</div>`) : collage(b.slice(0, 10))}<a class="profil" href="#/profil" aria-label="Ton profil">${avatar(moi)}</a>
      <div class="htexte">${o ? `<a href="${lienFiche(o)}"><span>${soir}${avec ? ' avec ' + E(avec.nom) : ''}</span><h1>${E(o.titre)}</h1><span>${[o.annee, duree, E(o.createur)].filter(Boolean).join(', ')}</span></a><div class="ligne"><button class="bt plein clair" data-a="regarder">${avec ? 'On le regarde' : 'Je le regarde'}</button>${voir.length > 1 ? `<button class="bt verre" data-a="autre">${ic('dice')}Un autre</button>` : ''}</div>`
        : `<div><span>${soir}${avec ? ' avec ' + E(avec.nom) : ''}</span><h1>${avec ? "Rien à voir ensemble pour l'instant" : 'On regarde quoi ?'}</h1></div><a class="bt clair" href="#/rechercher${avec ? '/' + avec.id : ''}">${ic('plus')}Ajouter un film</a>`}</div></section>
    ${rangAmis(am.amis, avec?.id || 0, 'avec', `<button data-a="avec" data-id="0" aria-pressed="${!avec}">${avatar(moi)}Moi</button>`)}
    ${demandes(am.demandes)}
    ${moi.admin && (!moi.reglages.tmdb || !moi.reglages.mail) ? `<a class="avis-conf" href="#/reglages"><span class="plein"><b>Termine l'installation</b><br>Il reste ${[!moi.reglages.tmdb && 'la recherche de films', !moi.reglages.mail && "l'envoi d'e-mails"].filter(Boolean).join(' et ')} à activer.</span><b>Ouvrir</b></a>` : ''}
    ${cours.length ? `<section class="pile">${lienTitre('Ta lecture', 'livres/encours')}${cours.slice(0, 2).map(o => `<a class="tuile" href="${lienFiche(o)}">${couv(o, 'c52')}<span class="plein pile" style="gap:8px"><span><strong>${E(o.titre)}</strong><br><span class="sub">${o.pages && o.progres ? `Encore ${Math.round(o.pages * (100 - o.progres) / 100)} pages environ` : E(o.createur)}</span></span><span class="barre" role="img" aria-label="${o.progres} %"><i style="width:${o.progres}%"></i></span></span></a>`).join('')}</section>` : ''}
    ${am.nouveau.length ? `<section class="pile"><h2>Ajouté par tes amis</h2><div class="defile">${am.nouveau.map(o => `<a class="carte" href="${lienFiche(o)}"><span class="pose">${couv(o)}<span class="par">${avatar({ id: o.par, nom: o.nom })}</span></span><strong>${E(o.titre)}</strong></a>`).join('')}</div></section>` : ''}
    ${voir.length > 1 ? `<section class="pile">${avec ? `<h2>À voir avec ${E(avec.nom)}</h2>` : lienTitre('À voir', 'films/envie')}<div class="defile">${cartes(voir.filter(x => x !== o).slice(0, 15))}</div></section>` : ''}
    ${lire.length ? `<section class="pile">${lienTitre('À lire', 'livres/envie')}<div class="defile">${cartes(lire.slice(0, 15))}</div></section>` : ''}`;
  },

  films: onglet('film'), livres: onglet('livre'),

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
    return titre('Ajouter', profilLien()) + champRecherche();
  },

  async listes() {
    const [ls, am] = await Promise.all([api('listes'), api('amis')]);
    return `${titre('Listes', profilLien())}
    <section class="pile"><h2>Tes amis</h2>${demandes(am.demandes)}${rangAmis(am.amis)}${am.amis.length ? '' : '<p class="sub">Ajoute un ami pour garder en commun les films à voir ensemble et ceux que vous avez vus.</p>'}</section>
    <section class="pile"><div class="entre"><h2>Tes listes</h2><button class="bt petit" data-a="nouvelle-liste">${ic('plus')}Nouvelle</button></div>${ls.length ? `<div class="murs">${ls.map(l => `<a class="mur" href="#/liste/${l.id}">${collage(l.apercu, l.couleur)}<span class="mtexte"><strong>${E(l.nom)}</strong><span>${pluriel(l.nombre, 'titre')}</span></span>${l.membres.length > 1 ? avatars(l.membres) : ''}</a>`).join('')}</div>` : vide('Pas encore de liste', 'Soirées ciné, lectures de vacances... Une liste peut être pour toi, ou partagée avec plusieurs personnes.')}</section>`;
  },

  async ami(id) {
    const a = await api('amis/' + id), v = ecran.amiVue;
    const groupes = { avoir: a.elements.filter(e => e.type === 'film' && !e.vu), vus: a.elements.filter(e => e.type === 'film' && e.vu), livres: a.elements.filter(e => e.type === 'livre') }, os = groupes[v];
    dernierEtat = { ...a, ami: true, elements: groupes.avoir.map(e => ({ ...e, votes: 0 })) };
    return `<div class="entre"><button class="rond" data-a="retour" aria-label="Retour">${ic('back')}</button><button class="rond" data-a="menu-ami" aria-label="Options">${ic('more')}</button></div>
    <div class="ligne" style="gap:16px"><span class="avs grands">${avatar(moi)}${avatar(a)}</span><div class="plein"><h1 style="font-size:28px">${E(a.nom)} et toi</h1><p class="sub">${groupes.vus.length ? pluriel(groupes.vus.length, 'film') + ` vu${groupes.vus.length > 1 ? 's' : ''} ensemble` : 'Vos films et livres en commun'}</p></div></div>
    <div class="segment">${[['avoir', 'À voir'], ['vus', 'Vus'], ['livres', 'Livres']].map(([k, l]) => `<button data-a="ami-vue" data-v="${k}" aria-pressed="${k === v}">${l} <span>${groupes[k].length}</span></button>`).join('')}</div>
    <div class="ligne" style="gap:10px">${v === 'avoir' && os.length > 1 ? `<button class="bt fort plein" data-a="choisir">${ic('dice')}Choisir pour nous</button><a class="rond gros" href="#/rechercher/${a.id}" aria-label="Ajouter avec ${E(a.nom)}">${ic('plus')}</a>` : `<a class="bt fort plein" href="#/rechercher/${a.id}">${ic('plus')}Ajouter avec ${E(a.nom)}</a>`}</div>
    ${os.length ? `<div class="grille g2">${os.map(e => `<a class="carte" href="${lienFiche(e)}">${couv(e)}<strong>${E(e.titre)}</strong><span class="sub">${v === 'vus' ? (e.note || e.sa_note ? [e.note && `Toi ${String(e.note).replace('.', ',')}`, e.sa_note && `${E(a.nom)} ${String(e.sa_note).replace('.', ',')}`].filter(Boolean).join(', ') : e.jour ? dateFr(e.jour) : 'Pas encore noté') : `Ajouté par ${e.par === moi.id ? 'toi' : E(a.nom)}`}</span></a>`).join('')}</div>`
      : vide({ avoir: 'Aucun film à voir ensemble', vus: 'Aucun film vu ensemble', livres: 'Aucun livre en commun' }[v], `Quand tu ajoutes un titre, choisis ${E(a.nom)} dans « Avec qui ? ».`)}`;
  },

  async liste(id) {
    const l = await api('listes/' + id); dernierEtat = l;
    const autres = l.membres.filter(m => m.id !== moi.id).map(m => E(m.nom)), noms = Object.fromEntries(l.membres.map(m => [m.id, m]));
    const films = l.elements.every(e => e.type === 'film'), mot = films ? 'film' : l.elements.every(e => e.type === 'livre') ? 'livre' : 'titre';
    const reste = l.elements.filter(e => !e.fait), faits = l.elements.filter(e => e.fait);
    const carte = e => `<div class="carte ${e.fait ? 'fait' : ''}"><span class="pose"><a href="${lienFiche(e)}" aria-label="${E(e.titre)}">${couv(e)}</a>${autres.length && noms[e.par] ? `<span class="par">${avatar(noms[e.par])}</span>` : ''}<button class="pt-menu" data-a="menu-element" data-id="${e.id}" aria-label="Options pour ${E(e.titre)}">${ic('more')}</button>
      ${autres.length && !e.fait ? `<button class="envie ${e.vote ? 'oui' : ''}" data-a="vote" data-id="${e.id}" aria-label="${e.vote ? 'Retirer ton envie' : 'Ça te tente aussi'} : ${E(e.titre)}">${ic('heart')}${e.votes}</button>` : ''}</span><strong>${E(e.titre)}</strong></div>`;
    return `<header class="liste-haut">${collage(l.elements.slice(0, 10), l.couleur)}<div class="entre"><button class="rond verre" data-a="retour" aria-label="Retour">${ic('back')}</button><button class="rond verre" data-a="menu-liste" aria-label="Options de la liste">${ic('more')}</button></div>
      <div><h1>${E(l.nom)}</h1><div class="ligne" style="margin-top:12px;gap:10px">${autres.length ? avatars(l.membres) : ''}<span>${pluriel(l.elements.length, mot)}${autres.length ? ' avec ' + (autres.length < 3 ? autres.join(' et ') : autres.length + ' personnes') : ''}</span></div></div></header>
    <div class="ligne" style="gap:10px">${reste.length > 1 ? `<button class="bt fort plein" data-a="choisir">${ic('dice')}Choisir pour ${autres.length ? 'nous' : 'moi'}</button><a class="rond gros" href="#/ajouter/${l.id}" aria-label="Ajouter dans cette liste">${ic('plus')}</a>` : `<a class="bt fort plein" href="#/ajouter/${l.id}">${ic('plus')}Ajouter dans cette liste</a>`}<button class="rond gros" data-a="inviter" aria-label="Inviter quelqu'un">${ic('share')}</button></div>
    ${l.elements.length ? `<div class="grille g2">${reste.map(carte).join('')}</div>` : vide('La liste est vide', 'Ajoute des films ou des livres, seul ou avec les personnes que tu invites.')}
    ${faits.length ? `<section class="pile"><h2>${mot === 'film' ? 'Déjà vus' : mot === 'livre' ? 'Déjà lus' : 'Terminés'}</h2><div class="grille">${faits.map(carte).join('')}</div></section>` : ''}`;
  },

  async fiche(id) {
    const o = await api('oeuvres/' + id); dernierEtat = o;
    const i = o.infos, film = o.type === 'film', s = o.suivi, st = s?.statut;
    const duree = i.duree ? `${i.duree >= 60 ? Math.floor(i.duree / 60) + ' h ' : ''}${i.duree % 60 ? String(i.duree % 60).padStart(i.duree >= 60 ? 2 : 1, '0') + (i.duree < 60 ? ' min' : '') : ''}`.trim() : '';
    const dedans = o.listes.filter(l => l.dedans);
    const communs = o.amis.filter(a => a.vu !== null);
    return `<div class="fiche-haut ${i.fond ? 'net' : ''}">${i.fond || o.image ? `<div class="flou" style="background-image:url('/img/${E(i.fond || o.image)}')"></div>` : ''}<button class="rond g" data-a="retour" aria-label="Retour">${ic('back')}</button>${s ? `<button class="rond d ${s.favori ? 'coeur film' : ''}" data-a="favori" aria-label="${s.favori ? 'Retirer des favoris' : 'Ajouter aux favoris'}">${ic('heart')}</button>` : ''}${couv(o)}</div>
    <div><h1>${E(o.titre)}</h1><p class="sub" style="font-size:16px;margin-top:6px">${[o.annee, E(o.createur), duree, i.pages ? i.pages + ' pages' : ''].filter(Boolean).join(', ')}</p>${i.genres?.length ? `<p class="sub">${E(i.genres.join(', '))}</p>` : ''}</div>
    ${st ? `<button class="tuile" style="text-align:left" data-a="classer">${ic('check')}<span class="plein"><span class="sub">Rangé dans</span><br><strong>${nomStatut(o.type, statutDe({ type: o.type, statut: st }))}${communs.length ? ', avec ' + E(noms(communs.map(a => a.nom))) : ''}</strong></span>${communs.length ? avatars(communs) : ''}<span class="lien">Modifier</span></button>` : `<button class="bt fort" data-a="classer">${ic('plus')}Ajouter</button>`}
    ${st === 'encours' && !film ? `<label class="champ">Où en es-tu ? <span class="livre" id="pc">${s.progres} %</span><input type="range" id="progres" min="0" max="100" step="1" value="${s.progres}" style="accent-color:var(--livre);height:36px"></label>` : ''}
    ${st === 'fini' ? `<section class="pile"><h2>Ta note</h2><div class="ligne"><div class="etoiles">${pts(s.note || 0)}<input type="range" id="note" min="0" max="5" step="0.5" value="${s.note || 0}" aria-label="Ta note sur 5"></div><b id="ntxt">${s.note ? String(s.note).replace('.', ',') : ''}</b></div>
      ${s.avis ? `<p class="resume">${E(s.avis)}</p>` : ''}<div class="puces libre"><button class="bt petit bord" data-a="avis">${s.avis ? 'Modifier ton avis' : 'Écrire un avis'}</button><button class="bt petit bord" data-a="date">${o.vues.length ? (film ? 'Je l’ai revu' : 'Je l’ai relu') : 'Ajouter une date'}</button></div>
      ${o.vues.map(v => `<div class="entre"><span>${film ? 'Vu' : 'Lu'} le ${dateFr(v.jour)}${v.lieu ? `<span class="sub"> ${{ cinema: 'au cinéma', maison: 'à la maison', ailleurs: 'ailleurs' }[v.lieu] || E(v.lieu)}</span>` : ''}</span><button class="rond nu" data-a="oter-date" data-id="${v.id}" aria-label="Supprimer cette date">${ic('x')}</button></div>`).join('')}</section>` : ''}
    ${o.resume ? `<div><p class="resume ${o.resume.length > 320 ? 'court' : ''}">${E(o.resume)}</p>${o.resume.length > 320 ? '<button class="lien" data-a="suite">Lire la suite</button>' : ''}</div>` : ''}
    ${dedans.length ? `<section class="pile"><h2>Dans tes listes</h2><div class="puces libre">${dedans.map(l => `<a class="bt petit" href="#/liste/${l.id}"><i style="width:14px;height:14px;border-radius:50%;background:${E(l.couleur)}"></i>${E(l.nom)}</a>`).join('')}</div></section>` : ''}
    ${o.autres.length ? `<section class="pile"><h2>Leurs avis</h2>${o.autres.map(a => `<div class="ligne" style="align-items:flex-start">${avatar(a)}<div class="plein"><strong>${E(a.nom)}</strong> ${a.note ? pts(a.note) : ''}<p class="resume">${E(a.avis)}</p></div></div>`).join('')}</section>` : ''}
    ${i.ou?.length ? `<section class="pile serre"><h2>Où le voir</h2><p>${E(i.ou.join(', '))}</p><p class="sub">En France, d'après JustWatch.</p></section>` : ''}
    ${i.acteurs?.length ? `<section class="pile serre"><h2>Avec</h2><p>${E(i.acteurs.join(', '))}</p></section>` : ''}
    ${i.editeur ? `<p class="sub">Éditeur : ${E(i.editeur)}</p>` : ''}
    ${i.proches?.length ? `<section class="pile"><h2>Dans le même esprit</h2><div class="defile">${i.proches.map((p, n) => `<button class="carte" data-a="proche" data-n="${n}">${couv(p)}<strong>${E(p.titre)}</strong></button>`).join('')}</div></section>` : ''}
    ${s || o.modifiable ? `<div class="puces libre">${o.modifiable ? '<button class="bt petit bord" data-a="modifier-oeuvre">Modifier la fiche</button>' : ''}${s ? `<button class="bt petit bord danger" data-a="oublier">Retirer de mes ${film ? 'films' : 'livres'}</button>` : ''}</div>` : ''}`;
  },

  async profil() {
    const b = await maBiblio(true), an = String(new Date().getFullYear()), notes = b.filter(o => o.type === 'film' && o.note);
    const cette = t => b.filter(o => o.type === t && o.statut === 'fini' && o.jour?.startsWith(an)).length;
    return `<div class="ligne">${avatar(moi)}<div class="plein"><h1>${E(moi.nom)}</h1><p class="sub" style="overflow-wrap:anywhere">${E(moi.email)}</p></div></div>
    <div class="deux">${[['Films vus', b.filter(range('film', 'fini')).length], ['Livres lus', b.filter(range('livre', 'fini')).length], [`Films en ${an}`, cette('film')], [`Livres en ${an}`, cette('livre')]].map(([l, n]) => `<div class="compteur"><strong>${n}</strong>${l}</div>`).join('')}</div>
    ${notes.length ? `<p class="sub">Ta note moyenne pour les films : <b>${(notes.reduce((t, o) => t + o.note, 0) / notes.length).toFixed(1).replace('.', ',')} sur 5</b></p>` : ''}
    <div class="rangs">${/Android/.test(navigator.userAgent) && !window.EtagereAndroid ? '<a href="/etagere.apk?v=2" download><strong class="plein">Installer l’appli Android</strong></a>' : ''}${moi.admin ? '<a href="#/reglages"><strong class="plein">Réglages de l’appli</strong></a>' : ''}<button data-a="compte"><strong class="plein">Prénom et mot de passe</strong></button><button data-a="importer"><strong class="plein">Importer depuis Films vus</strong></button><a href="/api/exporter" download><strong class="plein">Télécharger mes données</strong></a><button data-a="credits"><strong class="plein">À propos</strong></button>${moi.admin ? '' : '<button data-a="supprimer-compte" class="danger"><strong class="plein" style="color:var(--err)">Supprimer mon compte</strong></button>'}</div>
    <button class="bt" data-a="sortir">Me déconnecter</button><input type="file" id="fichier" accept=".json,application/json" hidden>`;
  },

  async reglages() {
    if (!moi.admin) return PAGES.profil();
    moi = await api('moi'); const r = moi.reglages, cs = await api('comptes'), etat = ok => ok ? '<span class="ok">Activé</span>' : '<span class="sub">À faire</span>';
    return `<div class="ligne"><button class="rond" data-a="retour" aria-label="Retour">${ic('back')}</button><h1>Réglages</h1></div><div>
    <details ${r.adresse ? '' : 'open'}><summary>Adresse publique ${etat(r.adresse)}</summary>${formulaire('reglages', `<p class="sub">L'adresse que tout le monde utilise. Elle sert dans les e-mails et les invitations.</p>${champ('adresse', 'Adresse', 'type="url" required maxlength="200" placeholder="https://etagere.exemple.com"', r.adresse || location.origin)}`, 'Enregistrer')}</details>
    <details><summary>Recherche de films ${etat(r.tmdb)}</summary>${formulaire('reglages', `<p class="sub">Crée un compte gratuit sur themoviedb.org, puis ouvre Paramètres, API, et copie la clé d'API ou le jeton d'accès.</p>${champ('tmdb', 'Clé TMDB', `required autocomplete="off" maxlength="600" ${r.tmdb ? 'placeholder="Clé enregistrée"' : ''}`)}`, 'Vérifier et enregistrer')}</details>
    <details><summary>Recherche de livres ${r.google ? etat(1) : '<span class="ok">Activé (base)</span>'}</summary>${formulaire('reglages', `<p class="sub">Les livres marchent déjà avec Open Library. Une clé Google Books ajoute plus de résumés et d'éditions françaises.</p>${champ('google', 'Clé Google Books', `required autocomplete="off" maxlength="600" ${r.google ? 'placeholder="Clé enregistrée"' : ''}`)}`, 'Enregistrer')}</details>
    <details><summary>Envoi d'e-mails ${etat(r.mail)}</summary>${formulaire('reglages', `<p class="sub">Nécessaire pour les inscriptions et les mots de passe oubliés. Ces informations viennent de ton service d'e-mail.</p>${champ('smtp_hote', 'Serveur SMTP', 'required maxlength="254" autocapitalize="off" autocomplete="off"', r.smtp_hote)}${champ('smtp_port', 'Port', 'type="number" required min="1" max="65535"', r.smtp_port || 587)}${champ('smtp_compte', 'Identifiant', 'maxlength="254" autocapitalize="off" autocomplete="off"', r.smtp_compte)}${champ('smtp_mdp', 'Mot de passe ou clé SMTP', 'type="password" autocomplete="new-password" maxlength="600" placeholder="Inchangé si vide"')}${champ('smtp_de', "Adresse d'expédition", 'type="email" required maxlength="254" autocomplete="off"', r.smtp_de)}`, 'Enregistrer')}${r.mail ? '<button class="bt" style="margin-top:12px;width:100%" data-a="test-mail">M’envoyer un e-mail de test</button>' : ''}</details>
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
    if (i.ami) return `<h1>${E(i.par)} veut être ton ami</h1><p>Vous pourrez garder en commun les films et les livres de votre choix. Le reste de ton étagère reste privé.</p><button class="bt fort" data-a="rejoindre">Accepter</button><a class="bt" href="#/">Plus tard</a>`;
    return `<h1>${E(i.liste)}</h1><p>${E(i.par)} t'invite à partager cette liste. Vous pourrez tous les deux ajouter des titres et voter.</p><button class="bt fort" data-a="rejoindre">Rejoindre la liste</button><a class="bt" href="#/">Plus tard</a>`;
  },
};
async function invitationEnAttente() {
  const j = localStorage.getItem('invitation'); if (!j) return '';
  try { const i = await api('invitation', 'POST', { jeton: j }); if (i.ami) return `<div class="tuile"><span class="plein"><strong>${E(i.par)} veut être ton ami</strong><br>Connecte-toi ou crée un compte pour accepter.</span></div>`; return `<div class="tuile"><i class="vide-c" style="background:${E(i.couleur)}"></i><span class="plein"><strong>${E(i.par)} t'invite</strong><br>dans la liste « ${E(i.liste)} »</span></div>`; }
  catch { localStorage.removeItem('invitation'); return ''; }
}
async function entrer(compte) {
  await oublierLocal(); moi = compte;
  const j = localStorage.getItem('invitation'); localStorage.removeItem('invitation');
  if (j && !compte.suite) { const r = await api('rejoindre', 'POST', { jeton: j }).catch(() => null); if (r) return aller(r.suite, true); }
  return aller('/', true);
}

// --- Navigation -------------------------------------------------------------
let tour = 0;
async function afficher(garder) {
  const n = ++tour, [page = '', arg] = location.hash.replace(/^#\/?/, '').split('/');
  if (!['films', 'livres', 'fiche'].includes(page)) ecran.rayon = ''; // les filtres ne survivent qu'à un aller-retour sur une fiche
  const arriere = retourArriere; retourArriere = true;
  const connecte = !!moi.id, libre = Object.hasOwn(LIBRES, page) && arg;
  const f = libre ? LIBRES[page] : connecte ? (Object.hasOwn(PAGES, page) ? PAGES[page] : PAGES['']) : (Object.hasOwn(PUBLIQUES, page) ? PUBLIQUES[page] : PUBLIQUES['']);
  const attente = setTimeout(() => { if (n === tour && !garder) vue.innerHTML = '<div class="squelette"></div><div class="squelette"></div><div class="squelette"></div>'; }, 250);
  let html;
  try { html = await f(arg); } catch (err) { html = vide('Impossible d’afficher cette page', E(err.message), '<button class="bt fort" data-a="recharger">Réessayer</button>') + (page ? '<a class="lien" style="align-self:center" href="#/">Accueil</a>' : ''); }
  clearTimeout(attente);
  if (n !== tour || html === null) return;
  vue.className = !connecte || libre ? 'seul' : ''; vue.innerHTML = html; vue.classList.toggle('entre-page', !garder);
  const actif = { '': 0, films: 1, rechercher: 2, livres: 3, listes: 4, liste: 4, ajouter: 4, ami: 4, fiche: { film: 1, livre: 3 }[dernierEtat?.type] }[page];
  const nav = $('#nav'); nav.hidden = !connecte || !!libre;
  nav.innerHTML = [['home', 'Accueil', ''], ['film', 'Films', 'films'], ['plus', 'Ajouter', 'rechercher'], ['livre', 'Livres', 'livres'], ['list', 'Listes', 'listes']].map(([i, l, h], k) => `<a href="#/${h}" ${k === actif ? 'aria-current="page"' : ''} ${k === 2 ? 'class="central"' : ''}><i>${ic(i)}</i>${l}</a>`).join('');
  if (!garder) { scrollTo(0, arriere ? positions[location.hash] || 0 : 0); if (!arriere) vue.focus({ preventScroll: true }); }
  const h = $('h1', vue); document.title = (h && page ? h.textContent + ' · ' : '') + 'Étagère';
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
async function chercher() {
  const n = ++tourRecherche, zone = $('#res'), q = ecran.q.trim(); if (!zone) return;
  const montrer = (rs, entete = '') => { ecran.resultats = rs; zone.innerHTML = entete + `<div class="rangs">${rs.map((r, i) => `<div><button class="ligne plein" style="text-align:left" data-a="resultat" data-n="${i}">${couv(r, 'c52')}<span class="plein"><strong>${E(r.titre)}</strong>${r.createur ? `<span class="sub">${E(r.createur)}</span><br>` : ""}<span style="font-size:14px">${nature(r)}</span></span></button>${boutonAjout(r, i)}</div>`).join('')}</div>`; };
  const manuel = '<div class="vide" style="padding:16px"><span>Tu ne trouves pas ?</span><button class="bt petit" data-a="manuel">Créer la fiche à la main</button></div>';
  if (q.length === 1) return;
  if (ecran.memoire?.cle === q + ecran.type) { montrer(ecran.memoire.rs, q ? '' : '<h2>Films du moment</h2>'); if (q) zone.insertAdjacentHTML('beforeend', manuel); scrollTo(0, positions[location.hash] || 0); return; }
  zone.style.opacity = .5;
  try {
    const rs = await api(`recherche?q=${encodeURIComponent(q)}&type=${ecran.type}`);
    if (n !== tourRecherche) return;
    ecran.memoire = { cle: q + ecran.type, rs };
    if (rs.length) montrer(rs, q ? '' : '<h2>Films du moment</h2>'); else zone.innerHTML = q ? vide('Aucun résultat', 'Essaie avec moins de mots ou un autre titre.') : '';
  } catch (err) { if (n !== tourRecherche) return; zone.innerHTML = `<p class="vide">${E(err.message)}</p>`; }
  zone.style.opacity = 1;
  if (q) zone.insertAdjacentHTML('beforeend', manuel);
}
async function identifiant(r) { if (!r.id) r.id = (await api('oeuvres', 'POST', { type: r.type, source: r.source, source_id: r.source_id, ...(r.source === 'manuel' && { titre: r.titre, annee: r.annee, createur: r.createur }) })).id; return r.id; }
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
  aj = { r, avant, listes, dedans, choisies: new Set(dedans), note: avant?.note || 0, jour: null, statut: avant ? statutDe({ type: r.type, statut: avant.statut }) : dedans.size ? null : 'envie', amis };
  cocherAmis(); if (amis.some(a => a.id === ecran.avecAmi) && location.hash.startsWith('#/rechercher/')) { aj.avec.add(ecran.avecAmi); aj.statut ||= 'envie'; }
  feuilleClasser();
}
/** Amis cochés au départ : ceux avec qui le titre est déjà en commun dans ce statut. */
const cocherAmis = () => { aj.avec = new Set(aj.amis.filter(a => aj.statut === 'fini' ? a.vu === 1 : a.vu !== null).map(a => a.id)); };
function feuilleClasser() {
  const avec = aj.amis.filter(a => aj.avec.has(a.id)).map(a => E(a.nom)), chez = { film: { envie: 'films à voir', fini: 'films vus' }, livre: { envie: 'livres à lire', encours: 'livres à lire', fini: 'livres lus' } }[aj.r.type][aj.statut];
  const { r, avant } = aj, dejaFini = avant?.statut === 'fini', jourLibre = aj.jour && aj.jour !== jourIso();
  ouvrir(`<div class="pile" style="gap:16px"><div class="ligne">${couv(r, 'c52')}<span class="plein"><h2>${E(r.titre)}</h2><span class="sub">${nature(r)}</span></span><button class="rond" data-a="fermer" aria-label="Fermer">${ic('x')}</button></div>
  <div class="segment">${STATUTS[r.type].map(([k, l]) => `<button data-a="aj-statut" data-v="${k}" aria-pressed="${aj.statut === k}">${l}</button>`).join('')}</div>
  ${aj.statut === 'fini' ? `<div class="pile" style="gap:6px"><b>Ta note</b><div class="ligne"><div class="etoiles">${pts(aj.note)}<input type="range" id="aj-note" min="0" max="5" step="0.5" value="${aj.note}" aria-label="Ta note sur 5"></div><b id="aj-ntxt">${aj.note ? String(aj.note).replace('.', ',') : ''}</b></div></div>
    ${dejaFini ? '' : `<div class="pile" style="gap:8px"><b>Quand ?</b><div class="puces libre"><button class="bt petit" data-a="aj-jour" data-v="${jourIso()}" aria-pressed="${aj.jour === jourIso()}">Aujourd'hui</button><label class="bt petit datech ${jourLibre ? 'choisi' : ''}">${jourLibre ? dateFr(aj.jour) : 'Autre date'}<input type="date" id="aj-date" max="${jourIso()}" value="${aj.jour || ''}" aria-label="Autre date"></label><button class="bt petit" data-a="aj-jour" data-v="" aria-pressed="${!aj.jour}">Je ne sais plus</button></div></div>`}` : ''}
  ${aj.amis.length ? `<div class="pile" style="gap:12px"><b>Avec qui ?</b><div class="gens">${aj.amis.map(a => `<button data-a="aj-ami" data-id="${a.id}" aria-pressed="${aj.avec.has(a.id)}">${avatar(a)}${E(a.nom)}</button>`).join('')}</div>${avec.length ? `<p class="sub">Rangé aussi dans les ${chez} de ${noms(avec)}.</p>` : ''}</div>` : ''}
  <div class="pile" style="gap:8px"><b>Dans une liste</b><div class="puces libre">${aj.listes.map(l => `<button class="bt petit bord" data-a="aj-liste" data-id="${l.id}" aria-pressed="${aj.choisies.has(l.id)}">${aj.choisies.has(l.id) ? ic('check') : ''}${E(l.nom)}</button>`).join('')}<button class="bt petit bord" data-a="nouvelle-liste">${ic('plus')}Nouvelle liste</button></div></div>
  <button class="bt fort" data-a="aj-valider" ${aj.statut || aj.choisies.size || aj.dedans.size ? '' : 'disabled'}>${avant ? 'Enregistrer' : avec.length > 1 ? `Ajouter pour nous ${avec.length + 1}` : avec.length ? `Ajouter pour ${avec[0]} et moi` : 'Ajouter'}</button></div>`);
}
async function validerClassement() {
  const { r, avant, statut, note, jour, listes, dedans, choisies, amis, avec } = aj, id = await identifiant(r);
  const plus = [...choisies].filter(l => !dedans.has(l)), moins = [...dedans].filter(l => !choisies.has(l));
  if (statut) await suivre(id, { statut, ...(statut === 'fini' && { note: note || null, ...(jour && { jour }) }) });
  for (const l of plus) await api(`listes/${l}/oeuvres/${id}`, 'PUT', {});
  for (const l of moins) await api(`listes/${l}/oeuvres/${id}`, 'DELETE');
  const vu = statut === 'fini', avecMoi = amis.filter(a => avec.has(a.id));
  for (const a of amis) {
    if (avec.has(a.id)) { if (statut && (a.vu === null || !!a.vu !== vu)) await api(`amis/${a.id}/oeuvres/${id}`, 'PUT', { vu, ...(vu && jour && { jour }) }); }
    else if (a.vu !== null && (!vu || a.vu === 1)) await api(`amis/${a.id}/oeuvres/${id}`, 'DELETE');
  }
  const maj = async st => { r.statut = st; majBoutons(); if (location.hash === '#/fiche/' + id) await rafraichir(); };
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

function remplirRayon(tous) {
  const g = $('#grille'); if (!g) return;
  const tris = { ajout: (a, b) => (b.jour || '').localeCompare(a.jour || '') || b.ajoute - a.ajoute, note: (a, b) => (b.note || 0) - (a.note || 0), titre: (a, b) => a.titre.localeCompare(b.titre, 'fr'), annee: (a, b) => (b.annee || 0) - (a.annee || 0) };
  tris.favori = tris.ajout; if (ecran.tri === 'note' && !$('[data-v=note]')) { ecran.tri = 'ajout'; $('[data-v=ajout]').setAttribute('aria-pressed', true); }
  const dessiner = () => { const q = plat($('#filtre').value.trim()); g.innerHTML = cartes(tous.filter(o => plat(o.titre + ' ' + o.createur).includes(q) && (ecran.tri !== 'favori' || o.favori) && (!ecran.ami || o.avec.includes(ecran.ami))).sort(tris[ecran.tri])) || `<p class="sub" style="grid-column:1/-1">${ecran.tri === 'favori' && !q ? 'Aucun favori ici. Touche le cœur sur une fiche pour en ajouter.' : 'Aucun titre ne correspond.'}</p>`; };
  $('#filtre').oninput = dessiner; ecran.dessiner = dessiner; dessiner(); scrollTo(0, positions[location.hash] || 0);
}
const choixCouleur = c => `<fieldset style="border:0;padding:0;margin:0"><legend style="font-weight:600;margin-bottom:10px;font-size:15px">Couleur</legend><div class="couleurs">${COULEURS.map((k, i) => `<label><input type="radio" name="couleur" value="${k}" aria-label="${['Rouge', 'Bleu', 'Vert', 'Prune', 'Ocre', 'Gris'][i]}" ${k === c ? 'checked' : ''}><i style="background:${k}"></i></label>`).join('')}</div></fieldset>`;
const formListe = (f, l = {}) => formulaire(f, champ('nom', 'Nom', 'required maxlength="60" placeholder="Soirées ciné"', l.nom) + choixCouleur(l.couleur || COULEURS[0]), l.id ? 'Enregistrer' : 'Créer la liste');
const feuilleDate = () => ouvrir(`${tete(dernierEtat.type === 'film' ? "Quand l'as-tu vu ?" : "Quand l'as-tu fini ?")}<div class="pile"><button class="bt fort" data-a="jour" data-v="${jourIso()}">Aujourd'hui</button><button class="bt" data-a="jour" data-v="${jourIso(new Date(Date.now() - 864e5))}">Hier</button><label class="bt datech">Autre date<input type="date" id="autre-jour" max="${jourIso()}" aria-label="Autre date"></label></div>`);
async function noterJour(j) { await api(`oeuvres/${dernierEtat.id}/vues`, 'POST', { jour: j }); fermer(); await rafraichir(); }
const feuilleLien = (t, p, lien, texte) => { ecran.partage = texte; ouvrir(`${tete(t)}<div class="pile"><p>${p}</p><input readonly aria-label="Lien d'invitation" value="${E(lien)}" class="lien-champ"><button class="bt fort" data-a="partager">${navigator.share || window.EtagereAndroid ? 'Partager le lien' : 'Copier le lien'}</button></div>`); };
const confirmer = (t, p, a, bouton, d = '') => ouvrir(`${tete(t)}<div class="pile"><p>${p}</p><button class="bt fort" style="background:var(--err);color:var(--fond)" data-a="${a}" ${d}>${bouton}</button></div>`);

// --- Actions ----------------------------------------------------------------
const ACTIONS = {
  fermer, recharger: () => location.reload(),
  retour: () => niveau > 0 ? history.back() : aller('/', true),
  type: b => { ecran.type = b.dataset.v; $$('[data-a=type]').forEach(x => x.setAttribute('aria-pressed', x === b)); chercher(); },
  tri: b => { ecran.tri = b.dataset.v; $$('[data-a=tri]').forEach(x => x.setAttribute('aria-pressed', x === b)); ecran.dessiner(); },
  scanner,
  resultat: async b => aller('/fiche/' + await identifiant(ecran.resultats[b.dataset.n])),
  async ajout(b) {
    const r = ecran.resultats[b.dataset.n], c = ecran.cible;
    if (!c) return classer(r);
    const oui = !(r.id && c.ids.has(r.id)); await dansCible(r, oui);
    dire(oui ? `${r.titre} est dans ${c.nom}` : `${r.titre} est enlevé de ${c.nom}`, () => dansCible(r, !oui));
  },
  onglet: b => aller(b.dataset.v, true),
  'retour-liste': b => niveau > 0 ? history.back() : aller(b.dataset.v, true),
  classer: () => classer(dernierEtat),
  'aj-statut': b => { aj.statut = aj.statut === b.dataset.v && !aj.avant ? null : b.dataset.v; if (!aj.touche) cocherAmis(); feuilleClasser(); },
  'aj-ami': b => { const a = +b.dataset.id; aj.touche = true; aj.avec.has(a) ? aj.avec.delete(a) : aj.avec.add(a); aj.statut ||= 'envie'; feuilleClasser(); },
  'aj-jour': b => { aj.jour = b.dataset.v || null; feuilleClasser(); },
  'aj-liste': b => { const l = +b.dataset.id; aj.choisies.has(l) ? aj.choisies.delete(l) : aj.choisies.add(l); feuilleClasser(); },
  'aj-valider': validerClassement,
  manuel: () => ouvrir(tete('Créer une fiche') + formulaire('manuel', `<label>Type<select name="type"><option value="film">Film</option><option value="livre" ${ecran.type === 'livre' ? 'selected' : ''}>Livre</option></select></label>` + champ('titre', 'Titre', 'required maxlength="300"', ecran.q) + champ('createur', 'Réalisateur ou auteur', 'maxlength="200"') + champ('annee', 'Année', 'type="number" min="-3000" max="2200"'), 'Créer')),
  'modifier-oeuvre': () => ouvrir(tete('Modifier la fiche') + formulaire('modifier-oeuvre', champ('titre', 'Titre', 'required maxlength="300"', dernierEtat.titre) + champ('createur', 'Réalisateur ou auteur', 'maxlength="200"', dernierEtat.createur) + champ('annee', 'Année', 'type="number" min="-3000" max="2200"', dernierEtat.annee), 'Enregistrer')),
  proche: async b => aller('/fiche/' + await identifiant(dernierEtat.infos.proches[b.dataset.n])),
  date: () => feuilleDate(), jour: b => noterJour(b.dataset.v),
  'oter-date': async b => { await api('vues/' + b.dataset.id, 'DELETE'); await rafraichir(); },
  favori: async () => { await suivre(dernierEtat.id, { favori: !dernierEtat.suivi.favori }); await rafraichir(); },
  avis: () => ouvrir(tete('Ton avis') + formulaire('avis', `<label><span class="sub">Visible par les personnes avec qui ce titre est en commun.</span><textarea name="avis" maxlength="5000" aria-label="Ton avis">${E(dernierEtat.suivi.avis)}</textarea></label>`, 'Enregistrer')),
  suite: b => { b.previousElementSibling.classList.remove('court'); b.remove(); },
  oublier: () => confirmer('Retirer ce titre ?', 'Ta note, ton avis et tes dates pour ce titre seront supprimés. Il reste dans tes listes et chez tes amis.', 'oublier-oui', 'Retirer'),
  'oublier-oui': async () => { await api(`oeuvres/${dernierEtat.id}/suivi`, 'DELETE'); fermer(); await rafraichir(); },
  'nouvelle-liste': b => ouvrir(tete('Nouvelle liste') + formListe(b.closest('dialog') ? 'liste-ici' : 'nouvelle-liste')),
  'menu-liste': () => { const l = dernierEtat, mien = l.proprio === moi.id; ouvrir(`${tete(E(l.nom))}${formListe('modifier-liste', l)}${mien && l.membres.length > 1 ? `<h2 style="margin:24px 0 4px">Membres</h2><div class="rangs">${l.membres.filter(m => m.id !== moi.id).map(m => `<div>${avatar(m)}<strong class="plein">${E(m.nom)}</strong><button class="bt petit bord" data-a="oter-membre" data-id="${m.id}">Retirer</button></div>`).join('')}</div>` : ''}<button class="bt bord danger" style="width:100%;margin-top:16px" data-a="fin-liste">${mien ? 'Supprimer la liste' : 'Quitter la liste'}</button>`); },
  avec: b => { ecran.avec = +b.dataset.id; ecran.hero = 0; return rafraichir(); },
  autre: async () => { const b = await maBiblio(), c = b.filter(o => range('film', 'envie')(o) && o.id !== ecran.hero && (!ecran.avec || o.avec.includes(ecran.avec))); ecran.hero = c[Math.floor(Math.random() * c.length)]?.id; await rafraichir(); },
  async regarder() { const o = ecran.heros; await classer(o); aj.statut = 'fini'; aj.jour = jourIso(); cocherAmis(); if (ecran.avec) { aj.avec.add(ecran.avec); aj.touche = true; } feuilleClasser(); },
  'filtre-ami': b => { ecran.ami = +b.dataset.id; $$('[data-a=filtre-ami]').forEach(x => x.setAttribute('aria-pressed', x === b)); ecran.dessiner(); },
  'ami-vue': b => { ecran.amiVue = b.dataset.v; return rafraichir(); },
  'ajouter-ami': () => ouvrir(`${tete('Ajouter un ami')}<p style="margin-bottom:16px">Vous verrez seulement les films et les livres que vous mettez en commun.</p>${formulaire('ami', mail(), "Envoyer l'invitation")}<button class="bt" style="width:100%;margin-top:12px" data-a="lien-ami">Partager un lien</button>`),
  async 'lien-ami'() {
    const r = await api('amis/lien', 'POST', {});
    feuilleLien('Inviter un ami', "Envoie ce lien à ton ami. Il marche pour une seule personne, pendant 14 jours.", `${r.adresse || location.origin}/#/rejoindre/${r.jeton}`, 'Deviens mon ami sur Étagère');
  },
  'accepter-ami': async b => { await api(`amis/${b.dataset.id}/accepter`, 'POST', {}); await rafraichir(); dire('Vous êtes amis'); },
  'refuser-ami': async b => { await api('amis/' + b.dataset.id, 'DELETE'); await rafraichir(); },
  'menu-ami': () => confirmer(`Retirer ${E(dernierEtat.nom)} de tes amis ?`, "Vos titres ne seront plus en commun. Chacun garde ses films, ses livres et ses notes.", 'fin-ami', 'Retirer'),
  'fin-ami': async () => { await api('amis/' + dernierEtat.id, 'DELETE'); fermer(); aller('/listes', true); },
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
  'menu-element': b => { const e = dernierEtat.elements.find(x => x.id == b.dataset.id); ouvrir(`${tete(E(e.titre))}<div class="pile"><button class="bt" data-a="fait" data-id="${e.id}">${e.fait ? 'Remettre dans la liste' : e.type === 'film' ? 'Marquer comme vu ensemble' : 'Marquer comme lu'}</button><button class="bt bord danger" data-a="enlever" data-id="${e.id}">Enlever de la liste</button></div>`); },
  fait: async b => { const e = dernierEtat.elements.find(x => x.id == b.dataset.id); await api(`listes/${dernierEtat.id}/oeuvres/${e.id}`, 'PUT', { fait: !e.fait }); fermer(); await rafraichir(); },
  enlever: async b => { const l = dernierEtat.id, o = b.dataset.id; await api(`listes/${l}/oeuvres/${o}`, 'DELETE'); fermer(); await rafraichir(); dire('Enlevé de la liste', async () => { await api(`listes/${l}/oeuvres/${o}`, 'PUT', {}); await rafraichir(); }); },
  choisir() { // un titre qui a plus de cœurs a plus de chances de sortir
    const es = dernierEtat.elements.filter(e => !e.fait && (e.id !== ecran.tire || dernierEtat.elements.filter(x => !x.fait).length < 2)), total = es.reduce((t, e) => t + 1 + e.votes, 0);
    let x = Math.random() * total; const e = es.find(y => (x -= 1 + y.votes) < 0) || es[0]; ecran.tire = e.id;
    ouvrir(`${tete(e.type === 'film' ? 'Ce sera...' : 'À lire :')}<div class="pile" style="align-items:center;text-align:center">${couv(e, 'tire')}<h1>${E(e.titre)}</h1><p class="sub">${E([e.annee, e.createur].filter(Boolean).join(', '))}</p><a class="bt fort" style="width:100%" href="${lienFiche(e)}">Voir la fiche</a><button class="bt" style="width:100%" data-a="choisir">${ic('dice')}Un autre</button></div>`);
    $('.tire', feuille).style.width = '180px';
  },
  rejoindre: async () => { const j = localStorage.getItem('invitation'); const r = await api('rejoindre', 'POST', { jeton: j }); localStorage.removeItem('invitation'); aller(r.suite, true); },
  compte: () => ouvrir(tete('Ton compte') + formulaire('compte', champ('nom', 'Prénom', 'required maxlength="40" autocomplete="given-name"', moi.nom) + `<p class="sub">Laisse les deux cases vides pour garder ton mot de passe. Le changer déconnecte tes autres appareils.</p>` + mdpChamp('Mot de passe actuel', 'current-password', 'ancien').replace(' required', '') + mdpChamp('Nouveau mot de passe', 'new-password').replace(' required', ''), 'Enregistrer')),
  importer: () => $('#fichier').click(),
  credits: () => ouvrir(`${tete('À propos')}<div class="pile"><p>Étagère garde tes films et tes livres sur ton propre serveur.</p><img src="/tmdb.svg" alt="TMDB" width="56" height="56"><p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p><p class="sub">Les films viennent de TMDB, les plateformes de JustWatch, les livres de Google Books et d'Open Library.</p></div>`),
  sortir: async () => { await api('deconnexion', 'POST', {}); await oublierLocal(); moi = await api('moi'); aller('/', true); },
  'supprimer-compte': () => ouvrir(tete('Supprimer ton compte ?') + '<p style="margin-bottom:16px">Tes films, livres, avis et les listes que tu as créées seront effacés pour toujours.</p>' + formulaire('supprimer-compte', mdpChamp('Ton mot de passe', 'current-password'), 'Tout supprimer')),
  'test-mail': async () => { dire('Envoi en cours'); const r = await api('reglages/test-mail', 'POST', {}); dire('E-mail envoyé à ' + r.a); },
  'oter-compte': b => confirmer(`Supprimer le compte de ${E(b.dataset.nom)} ?`, 'Ses avis et les listes créées par cette personne seront effacés pour toujours.', 'oter-compte-oui', 'Supprimer', `data-id="${b.dataset.id}"`),
  'oter-compte-oui': async b => { await api('comptes/' + b.dataset.id, 'DELETE'); fermer(); await rafraichir(); },
};
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]');
  if (e.target === feuille) return fermer();
  if (!b || b.disabled) return;
  const attendre = setTimeout(() => { b.disabled = true; }, 0);
  try { await ACTIONS[b.dataset.a](b); } catch (err) { dire(err.message); }
  clearTimeout(attendre); b.disabled = false;
});

// --- Formulaires ------------------------------------------------------------
const nombre = v => v === '' ? null : Number(v);
const FORMS = {
  installer: async d => entrer(await api('installer', 'POST', d)), connexion: async d => entrer(await api('connexion', 'POST', d)),
  async inscription(d) { await api('inscription', 'POST', { ...d, invitation: localStorage.getItem('invitation') || '' }); courrier('Regarde tes e-mails', `On a envoyé un lien de confirmation à <b>${E(d.email)}</b>. Il est valable 24 heures. Pense à regarder dans les indésirables.`); },
  async oubli(d) { await api('oubli', 'POST', d); courrier('Regarde tes e-mails', `Si un compte existe pour <b>${E(d.email)}</b>, un lien vient de partir. Il est valable une heure.`); },
  'nouveau-mdp': async d => { await entrer(await api('nouveau-mdp', 'POST', { ...d, jeton: ecran.jeton })); dire('Mot de passe changé'); },
  isbn: d => { const c = d.code.replace(/[\s-]/g, ''); if (!/^(97[89]\d{10}|\d{9}[\dXx])$/.test(c)) throw new Error("Ce numéro n'est pas un ISBN."); return parIsbn(c); },
  manuel: d => destination({ ...d, source: 'manuel', annee: nombre(d.annee), image: '' }),
  'modifier-oeuvre': async d => { await api('oeuvres/' + dernierEtat.id, 'PUT', { ...d, annee: nombre(d.annee) }); fermer(); await rafraichir(); },
  ami: async d => { await api('amis', 'POST', d); fermer(); dire(`Invitation envoyée à ${d.email}`); await rafraichir(); },
  avis: async d => { await suivre(dernierEtat.id, d); fermer(); await rafraichir(); },
  async 'nouvelle-liste'(d) { const r = await api('listes', 'POST', d); fermer(); aller('/liste/' + r.id); },
  async 'liste-ici'(d) { const { id } = await api('listes', 'POST', d); aj.listes.unshift({ id, ...d }); aj.choisies.add(id); feuilleClasser(); },
  'modifier-liste': async d => { await api('listes/' + dernierEtat.id, 'PUT', d); fermer(); await rafraichir(); },
  compte: async d => { if (d.ancien && !d.mdp) throw new Error('Indique ton nouveau mot de passe.'); moi = await api('moi', 'PUT', d); fermer(); dire('Enregistré'); await rafraichir(); },
  reglages: async d => { if (d.smtp_port) d.smtp_port = Number(d.smtp_port); moi = await api('reglages', 'PUT', d); ecran.memoire = null; await rafraichir(); dire('Enregistré'); },
  'supprimer-compte': async d => { await api('moi/supprimer', 'POST', d); fermer(); await oublierLocal(); moi = await api('moi'); aller('/', true); },
};
const courrier = (t, p) => { vue.innerHTML = `<h1>${t}</h1><p>${p}</p><a class="lien" href="#/">Retour à la connexion</a>`; if (location.hash === '#/' || !location.hash) $('.lien', vue).onclick = () => afficher(); };
document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, b = $('button.fort', f), err = $('.err', f);
  b.disabled = true; err.hidden = true;
  try { await FORMS[f.dataset.f](Object.fromEntries(new FormData(f))); } catch (x) { err.textContent = x.message; err.hidden = false; }
  b.disabled = false;
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { ecran.q = t.value; clearTimeout(attenteRecherche); attenteRecherche = setTimeout(() => { positions[location.hash] = 0; chercher(); }, 350); }
  if (t.id === 'note') { $('.etoiles .pts').style.setProperty('--n', t.value); $('#ntxt').textContent = +t.value ? t.value.replace('.', ',') : ''; }
  if (t.id === 'aj-note') { aj.note = +t.value; $('.etoiles .pts', feuille).style.setProperty('--n', t.value); $('#aj-ntxt').textContent = aj.note ? t.value.replace('.', ',') : ''; }
  if (t.id === 'progres') $('#pc').textContent = t.value + ' %';
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'note') tenter(async () => { await suivre(dernierEtat.id, { note: +t.value || null }); });
  if (t.id === 'progres') tenter(async () => { await suivre(dernierEtat.id, { progres: +t.value }); if (+t.value === 100) { await classer(dernierEtat); aj.statut = 'fini'; feuilleClasser(); } });
  if (t.id === 'aj-date' && t.value && t.checkValidity()) { aj.jour = t.value; feuilleClasser(); }
  if (t.id === 'autre-jour' && t.value && t.checkValidity()) tenter(() => noterJour(t.value));
  if (t.id === 'ouvert') tenter(async () => { moi = await api('reglages', 'PUT', { inscriptions: t.checked }); });
  if (t.id === 'fichier' && t.files[0]) {
    await tenter(async () => {
      let d; try { d = JSON.parse(await t.files[0].text()); } catch { throw new Error("Ce fichier n'est pas une sauvegarde de Films vus."); }
      const r = await api('importer', 'POST', Array.isArray(d) ? d : d.films ?? d);
      await rafraichir(); dire(r.ajoutes ? `${pluriel(r.ajoutes, 'film')} importé${r.ajoutes > 1 ? 's' : ''}` : 'Tout était déjà importé');
    });
    t.value = '';
  }
});
feuille.addEventListener('close', () => { document.body.append(toast); feuille.innerHTML = ''; });

(async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  try { moi = await api('moi'); } catch (err) { vue.innerHTML = vide('Serveur injoignable', E(err.message), '<button class="bt fort" data-a="recharger">Réessayer</button>'); return; }
  afficher();
})();
