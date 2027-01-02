'use strict';
// --- Petits outils ---
const $ = s => document.querySelector(s), vue = $('#vue'), feuille = $('#feuille');
const e = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const svg = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const I = {
  jour: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.400 1.400M17.600 17.600 19 19M5 19l1.400-1.400M17.600 6.400 19 5"/>'),
  agenda: svg('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  examens: svg('<path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M14 6l4 4"/>'),
  reglages: svg('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.500"/><circle cx="8" cy="17" r="2.500"/>'),
  avant: svg('<path d="M15 5l-7 7 7 7"/>'), apres: svg('<path d="M9 5l7 7-7 7"/>'),
};
const PALETTE = [['#f4532d', '#2a0a04'], ['#20366f', '#fff'], ['#f3b33d', '#3a2400'], ['#0f6e56', '#fff'], ['#eb8ba5', '#40091d'],
  ['#8cc7ea', '#0b2b40'], ['#6b2458', '#fff'], ['#dbe5cd', '#173a2a'], ['#b9a7f0', '#22124f'], ['#d9b48f', '#3a2210']];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const maj1 = t => t[0].toUpperCase() + t.slice(1);

// --- Temps : tout est en heure de Paris, un jour est « 2027-01-12 » et une heure un nombre de minutes ---
const horloge = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
const aParis = d => { const [j, h] = horloge.format(d).split(' '); return { jour: j, min: +h.slice(0, 2) * 60 + +h.slice(3, 5) }; };
const moment = t => t.endsWith('Z') ? aParis(new Date(t)) : { jour: t.slice(0, 10), min: +t.slice(11, 13) * 60 + +t.slice(14, 16) };
const utc = j => Date.UTC(+j.slice(0, 4), j.slice(5, 7) - 1, +j.slice(8));
const plus = (j, n) => new Date(utc(j) + n * 864e5).toISOString().slice(0, 10);
const ecart = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
const jsem = j => new Date(utc(j)).getUTCDay();
const lundi = j => plus(j, -((jsem(j) + 6) % 7));
const num = j => +j.slice(8) === 1 ? '1er' : +j.slice(8);
const mois = j => MOIS[j.slice(5, 7) - 1];
const date = j => `${JOURS[jsem(j)]} ${num(j)} ${mois(j)}`;
const deux = n => String(n).padStart(2, '0');
const h = m => `${Math.floor(m / 60)} h${m % 60 ? ' ' + deux(m % 60) : ''}`;
const hc = m => `${deux(Math.floor(m / 60))}:${deux(m % 60)}`;
const duree = m => m < 60 ? `${m} min` : h(m);
const quand = (j, auj) => ({ '-1': 'hier', 0: 'aujourd’hui', 1: 'demain' })[ecart(auj, j)] || date(j);

// --- Serveur ---
let etat = null, cours = [], version = '', ancre = null; // jour regardé dans l’agenda, ou null pour maintenant
let vueAgenda = 'semaine';
try { if (localStorage.getItem('agenda') === 'mois') vueAgenda = 'mois'; } catch {}
const adopter = d => {
  etat = d;
  cours = (d.cours || []).map(c => {
    const a = moment(c.debut), b = moment(c.fin);
    return { ...c, jour: a.jour, de: a.min, a: b.jour > a.jour ? 1440 : b.min, teinte: PALETTE[(d.couleurs[c.titre] || 0) % PALETTE.length] };
  });
};
async function api(chemin, corps) {
  let r;
  try {
    r = await fetch('/api/' + chemin, corps ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) } : {});
  } catch { throw new Error('Le serveur ne répond pas. Vérifie ta connexion.'); }
  let d;
  try { d = await r.json(); } catch { throw new Error('Le serveur ne répond pas correctement.'); }
  if (r.status === 401) { await oublier(); adopter({ connecte: false, installe: true }); dessiner(); }
  if (!r.ok) throw new Error(d.erreur || 'Une erreur est survenue.');
  $('#horsligne').hidden = !r.headers.get('X-Hors-Ligne');
  if (!r.headers.get('X-Hors-Ligne')) version = r.headers.get('X-Version') || version;
  return d;
}
const oublier = () => 'caches' in window ? caches.delete('ade-data') : null;
async function charger() {
  const avant = version, d = await api('etat');
  if (avant && version !== avant && !feuille.open) return location.reload(); // nouvelle version installée
  adopter(d);
  // Ne pas effacer un formulaire en cours de saisie.
  if (!document.activeElement?.matches('input')) dessiner();
}

// --- Morceaux d'écran ---
const teinte = c => `style="--c:${c.teinte[0]};--t:${c.teinte[1]}"`;
const salle = c => c.salle ? (/^salle|^amphi/i.test(c.salle) ? c.salle : 'Salle ' + c.salle) : 'Salle non indiquée';
const signe = `<span class="signe">${I.examens}</span>`;
const genre = c => c.examen ? 'Examen' : c.genre;
const utiles = c => c.notes.filter(n => !/^(formation|atelier)$/i.test(n)).join(', ');
const carte = (c, classe = '') => `<button class="carte ${classe}" data-c="${c.id}" ${teinte(c)}><span class="h"><b>${hc(c.de)}</b><span>${hc(c.a)}</span>${c.examen ? signe : ''}</span><i class="tr"></i><span><b>${e(c.titre)}</b>${c.detail ? `<span>${e(c.detail)}</span>` : ''}<span>${e(salle(c))}${genre(c) ? `, <span class="${c.examen ? 'ex-m' : ''}" style="display:inline">${genre(c)}</span>` : ''}</span>${c.profs.length ? `<span>${e(c.profs.join(', '))}</span>` : ''}${utiles(c) ? `<span>${e(utiles(c))}</span>` : ''}</span></button>`;
const alerte = () => etat.erreur ? `<div class="avis"><b>L’emploi du temps n’a pas pu être mis à jour.</b><p class="sub">${e(etat.erreur)} Tu vois la dernière version reçue.</p></div>` : '';
const resume = l => `${l.length} cours, dès ${h(l[0].de)}`;

function pageJour() {
  const t = aParis(new Date()), duJour = cours.filter(c => c.jour === t.jour);
  const actuels = duJour.filter(c => c.de <= t.min && t.min < c.a), c = actuels[0] || duJour.find(c => c.de > t.min);
  const suite = duJour.filter(x => x !== c && x.a > t.min), finis = duJour.filter(x => x.a <= t.min);
  const prochain = cours.find(x => x.jour > t.jour), demain = prochain ? cours.filter(x => x.jour === prochain.jour) : [];
  const examen = cours.find(x => x.examen && x.jour > t.jour && x.jour !== prochain?.jour);
  let haut;
  if (c) {
    const la = c.de <= t.min, reste = c.a - t.min, avant = c.de - t.min;
    haut = `<button class="hero" data-c="${c.id}" ${teinte(c)}><span>${maj1(date(t.jour))}</span><span><span>${la ? `En ce moment, jusqu’à ${h(c.a)}` : `Prochain cours, à ${h(c.de)}`}</span><strong class="nom" role="heading" aria-level="1">${e(c.titre)}</strong><span class="lieu">${e(salle(c))}</span><span>${e([genre(c), c.detail, ...c.profs].filter(Boolean).join(', '))}</span>${la ? `<span class="barre"><i style="width:${Math.round(100 * (t.min - c.de) / (c.a - c.de))}%"></i></span><span>Encore ${duree(reste)}</span>` : `<span style="margin-top:14px">Dans ${duree(avant)}</span>`}</span></button>`;
  } else {
    const n = prochain && ecart(t.jour, prochain.jour), dernier = cours.findLast(x => x.jour < t.jour), we = [0, 6].includes(jsem(t.jour));
    const vacances = prochain && dernier && ecart(dernier.jour, prochain.jour) >= 9;
    const titre = duJour.length ? 'Journée terminée' : vacances ? 'C’est les vacances !' : we ? 'C’est le week-end !' : 'Journée libre !';
    const jours = ['mer', 'montagne', 'parc', 'ballon'], [sol, encre, dessin] = SCENES[duJour.length || t.min >= 1260 || t.min < 360 ? 'nuit' : jours[ecart('2027-01-01', t.jour) & 3]];
    haut = `<div class="hero libre" style="--c:${sol};--t:${encre}"><svg viewBox="0 0 390 420" preserveAspectRatio="xMidYMin slice" aria-hidden="true">${dessin}</svg><span class="date">${maj1(date(t.jour))}</span><span><strong class="nom" role="heading" aria-level="1">${titre}</strong>${duJour.length || we || vacances ? '' : '<span>Pas de cours aujourd’hui.</span>'}<span>${prochain ? `${n === 1 ? 'Reprise demain' : `Reprise dans ${n} jours`}, à ${h(prochain.de)}` : 'Aucun cours à venir dans ton emploi du temps'}</span></span></div>`;
  }
  return haut + alerte()
    + (suite.length ? `<h2>Ensuite</h2><div class="pile">${suite.map(x => carte(x)).join('')}</div>` : '')
    + (prochain ? `<div class="entre"><h2>${maj1(quand(prochain.jour, t.jour))}</h2><span class="sub">${resume(demain)}</span></div><div class="pile">${demain.map(x => carte(x)).join('')}</div>` : '')
    + (!c && examen ? `<h2>Prochain examen</h2>${carteExamen(examen, t.jour)}` : '')
    + (finis.length ? `<h2>Plus tôt aujourd’hui</h2><div class="pile">${finis.map(x => carte(x, 'fini')).join('')}</div>` : '');
}

// Cours qui se chevauchent : on les met côte à côte.
function places(l) {
  const r = []; let groupe = [], fin = -1;
  const fermer = () => { const n = Math.max(0, ...groupe.map(g => g.k + 1)); groupe.forEach(g => { g.n = n; }); r.push(...groupe); groupe = []; };
  for (const c of l) {
    if (c.de >= fin) { fermer(); fin = -1; }
    let k = 0;
    while (groupe.some(g => g.k === k && g.c.a > c.de)) k++;
    groupe.push({ c, k }); fin = Math.max(fin, c.a);
  }
  fermer();
  return r;
}
function semaineParDefaut(jour) { // le week-end, on regarde déjà la semaine suivante
  const l = lundi(jour);
  return [0, 6].includes(jsem(jour)) && !cours.some(c => c.jour >= jour && c.jour < plus(l, 7)) ? plus(l, 7) : l;
}
const court = j => mois(j).replace(/^(.{4}).{2,}$/, '$1.');
const entete = (titre, ici, quoi) => `<div class="entre"><h1>Agenda</h1><div class="segment" role="group" aria-label="Affichage">${[['semaine', 'Semaine'], ['mois', 'Mois']].map(([k, t]) => `<button data-vue="${k}" aria-pressed="${vueAgenda === k}">${t}</button>`).join('')}</div></div>
<div class="entre"><button class="rond" data-pas="-1" aria-label="${quoi} précédent${quoi === 'Semaine' ? 'e' : ''}">${I.avant}</button><div class="periode"><h2 aria-live="polite">${titre}</h2><button class="lien" data-pas="0" ${ici ? 'style="visibility:hidden"' : ''}>Aujourd’hui</button></div><button class="rond" data-pas="1" aria-label="${quoi} suivant${quoi === 'Semaine' ? 'e' : ''}">${I.apres}</button></div>${alerte()}`;
const pageAgenda = () => vueAgenda === 'mois' ? pageMois() : pageSemaine();

function pageMois() {
  const t = aParis(new Date()), choisi = ancre || t.jour, m = choisi.slice(0, 7), debut = lundi(m + '-01');
  const jours = Array.from({ length: 42 }, (_, i) => plus(debut, i)).filter((j, i) => i < 28 || lundi(j).slice(0, 7) <= m);
  const parJour = Map.groupBy ? Map.groupBy(cours, c => c.jour) : cours.reduce((a, c) => a.set(c.jour, [...a.get(c.jour) || [], c]), new Map());
  const cases = jours.map(j => {
    const l = parJour.get(j) || [], ex = l.some(c => c.examen), dehors = j.slice(0, 7) !== m;
    return `<button class="case ${dehors ? 'dehors' : ''} ${j === t.jour ? 'auj' : ''}" data-jour="${j}" aria-pressed="${j === choisi}" ${j === t.jour ? 'aria-current="date"' : ''} aria-label="${date(j)}, ${l.length ? `${l.length} cours` : 'pas de cours'}${ex ? ', examen' : ''}"><b>${+j.slice(8)}</b><span class="traits">${l.slice(0, 4).map(c => `<i style="--c:${c.teinte[0]}"></i>`).join('')}</span>${ex ? signe : ''}</button>`;
  }).join('');
  const l = parJour.get(choisi) || [];
  return `${entete(`${maj1(mois(choisi))} ${m.slice(0, 4)}`, m === t.jour.slice(0, 7) && choisi === t.jour, 'Mois')}
<div class="mois"><div class="lettres" aria-hidden="true">${[...'LMMJVSD'].map(x => `<span>${x}</span>`).join('')}</div><div class="cases">${cases}</div></div>
<div class="entre"><h2>${maj1(choisi === t.jour ? 'aujourd’hui' : date(choisi))}</h2><span class="sub">${l.length ? resume(l) : ''}</span></div>${l.length ? `<div class="pile">${l.map(c => carte(c)).join('')}</div>` : '<p class="sub">Pas de cours ce jour-là.</p>'}`;
}
function pageSemaine() {
  const t = aParis(new Date()), defaut = semaineParDefaut(t.jour), l = ancre ? lundi(ancre) : defaut;
  const tous = [0, 1, 2, 3, 4, 5, 6].map(i => plus(l, i)), dans = cours.filter(c => c.jour >= l && c.jour <= tous[6]);
  const nb = dans.some(c => c.jour === tous[6]) ? 7 : dans.some(c => c.jour === tous[5]) ? 6 : 5, jours = tous.slice(0, nb), fin = jours[nb - 1];
  const h0 = Math.min(8, ...dans.map(c => Math.floor(c.de / 60))), h1 = Math.max(18, ...dans.map(c => Math.ceil(c.a / 60)));
  const p = Math.max(44, Math.floor((innerHeight - 330) / (h1 - h0))), y = m => (m / 60 - h0) * p;
  const lg = innerWidth >= 900 ? 17 : 14;
  const titre = l.slice(5, 7) === fin.slice(5, 7) ? `${num(l)} au ${num(fin)} ${mois(fin)}` : `${num(l)} ${court(l)} au ${num(fin)} ${court(fin)}`;
  const col = j => {
    const c = places(dans.filter(x => x.jour === j)).map(({ c, k, n }) => {
      const haut = y(c.de), ht = y(c.a) - haut - 4, lignes = Math.max(1, Math.floor((ht - 14 - lg * (c.examen ? 3 : 1)) / lg));
      return `<button class="bl" data-c="${c.id}" aria-label="${e(`${c.titre}, ${h(c.de)} à ${h(c.a)}, ${salle(c)}${c.examen ? ', examen' : ''}`)}" style="--c:${c.teinte[0]};--t:${c.teinte[1]};--l:${lignes};top:${haut}px;height:${ht}px;left:${100 * k / n}%;width:calc(${100 / n}% - ${n > 1 ? 2 : 0}px)">${c.examen ? signe : ''}<b>${e(c.titre)}</b><span>${e(c.salle)}</span></button>`;
    }).join('');
    const now = j === t.jour && t.min >= h0 * 60 && t.min <= h1 * 60 ? `<div class="now" style="top:${y(t.min)}px"></div>` : '';
    return `<div class="col"><div class="jr ${j === t.jour ? 'auj' : ''}" ${j === t.jour ? 'aria-current="date"' : ''}><span aria-hidden="true">${JOURS[jsem(j)][0].toUpperCase()}</span><b aria-label="${date(j)}">${+j.slice(8)}</b></div><div class="gr" style="--p:${p}px;height:${(h1 - h0) * p + 1}px">${now}${c}</div></div>`;
  };
  const hrs = Array.from({ length: h1 - h0 + 1 }, (_, i) => `<span style="top:${i * p}px">${h0 + i} h</span>`).join('');
  return `${entete(titre, l === defaut, 'Semaine')}${dans.length ? '' : '<p class="sub" style="text-align:center">Pas de cours cette semaine.</p>'}<div class="sem"><div class="hrs" aria-hidden="true">${hrs}</div>${jours.map(col).join('')}</div>`;
}

const carteExamen = (c, auj) => {
  const n = ecart(auj, c.jour);
  return `<button class="ex-c" data-c="${c.id}" ${teinte(c)}><span class="nbj">${n > 1 ? `<b>${n}</b><span>jours</span>` : `<b class="mot">${n ? 'Demain' : 'Auj.'}</b>`}</span><span><b class="nom">${e(c.titre)}</b><span>${maj1(JOURS[jsem(c.jour)])} ${num(c.jour)}, ${h(c.de)} à ${h(c.a)}</span><span>${e(salle(c))}</span></span></button>`;
};

function pageExamens() {
  const t = aParis(new Date()), ex = cours.filter(c => c.examen), aVenir = ex.filter(c => c.jour > t.jour || (c.jour === t.jour && c.a > t.min)), passes = ex.filter(c => !aVenir.includes(c)).reverse();
  const parMois = [...new Set(aVenir.map(c => c.jour.slice(0, 7)))].map(m => `<h2>${maj1(mois(m + '-01'))}</h2><div class="pile">${aVenir.filter(c => c.jour.startsWith(m)).map(c => carteExamen(c, t.jour)).join('')}</div>`).join('');
  return `<h1>Examens</h1>${alerte()}${parMois || '<div class="vide"><h2>Aucun examen à venir</h2></div>'}
<p class="sub">Seules les épreuves indiquées comme examen dans ton emploi du temps apparaissent ici.</p>
${passes.length ? `<details><summary>Passés (${passes.length})</summary><div class="pile">${passes.map(c => `<div><p class="sub" style="margin-bottom:4px">${maj1(date(c.jour))}</p>${carte(c)}</div>`).join('')}</div></details>` : ''}`;
}

const AIDE = `<ol class="sub"><li>Sur le site ADE de ta fac, touche l’icône d’export (le calendrier avec une flèche).</li><li>Choisis la fin de l’année comme date de fin.</li><li>Touche « Générer URL » et copie le lien.</li></ol>`;
const formLien = bouton => `<form data-form="lien"><label>Lien de l’emploi du temps<input name="lien" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://…" required></label>${AIDE}<p class="err" role="alert" hidden></p><button class="bt">${bouton}</button></form>`;

function pageReglages() {
  const auj = aParis(new Date()).jour, le = s => { const m = aParis(new Date(s * 1000)); return `${quand(m.jour, auj)} à ${hc(m.min)}`; };
  return `<h1>Réglages</h1>
<h2>Synchronisation</h2><div class="avis"><p class="sub">Dernière synchronisation réussie</p><p style="font-size:20px;font-weight:700">${maj1(le(etat.maj))}</p><p class="sub">${cours.length} cours reçus</p>${etat.erreur ? `<p class="err" style="margin-top:10px">Échec ${le(etat.essai)} : ${e(etat.erreur)}</p>` : ''}</div><p class="sub">Ton serveur synchronise tout seul, toutes les heures.</p>
<form data-form="actualiser"><p class="err" role="alert" hidden></p><button class="bt">Synchroniser maintenant</button></form>
<details><summary>Changer le lien</summary><p class="sub" style="margin-bottom:14px">À faire à chaque rentrée. Le lien actuel reste sur ton serveur et n’est jamais affiché.</p>${formLien('Enregistrer')}</details>
<hr><form data-form="deconnexion"><p class="err" role="alert" hidden></p><button class="bt doux">Se déconnecter</button></form>`;
}

const pageLien = () => `<div class="pile"><h1>Ton emploi du temps</h1><p class="sub">Colle ici le lien de ton emploi du temps. Il reste sur ton serveur.</p></div>${formLien('Afficher mes cours')}`;
const pageConnexion = () => `<h1>ADE</h1><form data-form="connexion"><label>Mot de passe<input name="mdp" type="password" autocomplete="current-password" required></label><p class="err" role="alert" hidden></p><button class="bt">Se connecter</button></form><button class="lien" data-oubli>Mot de passe oublié</button>`;
const pageInstaller = oubli => `<div class="pile"><h1>${oubli ? 'Nouveau mot de passe' : 'Bienvenue dans ADE'}</h1><p class="sub">Le code d’installation est le mot de passe affiché par Umbrel : appui long sur l’icône d’ADE, puis « Identifiants par défaut ».</p></div><form data-form="installer"><label>Code d’installation<input name="code" autocomplete="off" autocapitalize="off" spellcheck="false" required></label><label>Choisis ton mot de passe<input name="mdp" type="password" autocomplete="new-password" minlength="8" required><span class="sub">8 caractères au minimum</span></label><p class="err" role="alert" hidden></p><button class="bt">Continuer</button></form>${oubli ? '<button class="lien" data-retour>Retour</button>' : ''}`;

// --- Navigation ---
const PAGES = { jour: ['Aujourd’hui', pageJour], agenda: ['Agenda', pageAgenda], examens: ['Examens', pageExamens], reglages: ['Réglages', pageReglages] };
const page = () => PAGES[location.hash.slice(1)] ? location.hash.slice(1) : 'jour';
let oubli = false;
function dessiner() {
  const pret = etat.connecte && etat.lien, p = page();
  vue.className = pret ? '' : 'seul';
  $('#nav').hidden = !pret;
  $('#nav').innerHTML = Object.entries(PAGES).map(([k, [t]]) => `<a href="#${k}" ${k === p ? 'aria-current="page"' : ''}><i>${I[k]}</i>${t}</a>`).join('');
  const ouverts = [...vue.querySelectorAll('details')].map(d => d.open), meme = vue.dataset.page === p;
  vue.innerHTML = pret ? PAGES[p][1]() : etat.connecte ? pageLien() : !etat.installe || oubli ? pageInstaller(oubli) : pageConnexion();
  if (meme) vue.querySelectorAll('details').forEach((d, i) => { d.open = ouverts[i]; });
  vue.dataset.page = p;
}
addEventListener('hashchange', () => { feuille.close(); ancre = null; dessiner(); scrollTo(0, 0); vue.focus({ preventScroll: true }); });

function detail(c) {
  const t = aParis(new Date()), lignes = [['Quand', `${maj1(date(c.jour))}, ${h(c.de)} à ${h(c.a)}`], ['Durée', duree(c.a - c.de)], ['Salle', c.salle || 'Non indiquée'], ['Type', genre(c)], [c.profs.length > 1 ? 'Profs' : 'Prof', c.profs.join(', ')], ['Infos', c.notes.join(', ')]];
  const suivants = cours.filter(x => x.titre === c.titre && x.jour > c.jour && x.jour > t.jour);
  feuille.innerHTML = `<div class="f-haut" ${teinte(c)}><h2 id="feuille-titre">${e(c.titre)}</h2>${c.detail ? `<span>${e(c.detail)}</span>` : ''}</div><div class="f-corps"><dl>${lignes.filter(l => l[1]).map(([a, b]) => `<dt>${a}</dt><dd>${e(b)}</dd>`).join('')}</dl>${suivants.length ? `<p class="sub">Séance suivante : ${date(suivants[0].jour)}, ${h(suivants[0].de)}. Il en reste ${suivants.length} après celle-ci.</p>` : ''}<button class="bt doux" data-fermer>Fermer</button></div>`;
  feuille.showModal();
}
function avancer(n) {
  const jour = aParis(new Date()).jour;
  if (!n) ancre = null;
  else if (vueAgenda === 'semaine') { ancre = plus(ancre ? lundi(ancre) : semaineParDefaut(jour), 7 * n); if (ancre === semaineParDefaut(jour)) ancre = null; }
  else { // on arrive sur aujourd’hui, ou sur le premier jour de cours du mois
    const b = ancre || jour, m = new Date(Date.UTC(+b.slice(0, 4), b.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
    ancre = m === jour.slice(0, 7) ? null : cours.find(c => c.jour.startsWith(m))?.jour || m + '-01';
  }
  dessiner();
}
function changerVue(v) {
  vueAgenda = v;
  try { localStorage.setItem('agenda', v); } catch {}
  dessiner(); scrollTo(0, 0);
}

document.addEventListener('click', ev => {
  if (ev.target === feuille || ev.target.closest('[data-fermer]')) return feuille.close();
  const b = ev.target.closest('[data-c],[data-pas],[data-vue],[data-jour],[data-oubli],[data-retour]');
  if (!b) return;
  if (b.dataset.c) { const c = cours.find(x => x.id === b.dataset.c); if (c) detail(c); }
  else if (b.dataset.pas) { const n = b.dataset.pas; avancer(+n); vue.querySelector(`[data-pas="${n}"]`)?.focus({ preventScroll: true }); }
  else if (b.dataset.vue) { const v = b.dataset.vue; changerVue(v); vue.querySelector(`[data-vue="${v}"]`)?.focus({ preventScroll: true }); }
  else if (b.dataset.jour) { const j = b.dataset.jour; ancre = j === aParis(new Date()).jour ? null : j; dessiner(); vue.querySelector(`[data-jour="${j}"]`)?.focus({ preventScroll: true }); }
  else { oubli = 'oubli' in b.dataset; dessiner(); }
});
// Pas de menu du navigateur à l'appui long ni de lien qu'on fait glisser. Les champs le gardent, pour coller.
document.addEventListener('contextmenu', ev => { if (!ev.target.closest('input')) ev.preventDefault(); });
document.addEventListener('dragstart', ev => ev.preventDefault());
let depart = null;
vue.addEventListener('touchstart', ev => { const s = ev.target.closest('.sem,.mois'); depart = s && ev.touches.length === 1 ? [ev.touches[0].clientX, ev.touches[0].clientY] : null; }, { passive: true });
vue.addEventListener('touchend', ev => {
  if (!depart) return;
  const x = ev.changedTouches[0].clientX - depart[0], y = ev.changedTouches[0].clientY - depart[1]; depart = null;
  if (Math.abs(x) > 60 && Math.abs(x) > 2 * Math.abs(y)) avancer(x < 0 ? 1 : -1);
});
document.addEventListener('submit', async ev => {
  ev.preventDefault();
  const f = ev.target, b = f.querySelector('button'), err = f.querySelector('.err'), texte = b.textContent, nom = f.dataset.form;
  b.disabled = true; b.textContent = 'Un instant…'; err.hidden = true;
  try {
    const d = await api(nom, Object.fromEntries(new FormData(f)));
    await oublier(); oubli = false; adopter(d);
    if (nom === 'lien') location.hash = '';
    vue.dataset.page = ''; dessiner(); scrollTo(0, 0);
    if (nom !== 'deconnexion') api('etat').catch(() => {}); // garde une copie pour le mode hors connexion
  } catch (x) { err.textContent = x.message; err.hidden = false; b.disabled = false; b.textContent = texte; }
});

// --- Démarrage ---
const recharger = () => charger().catch(x => { if (!etat) { vue.className = 'seul'; vue.innerHTML = `<div class="vide"><h2>ADE est injoignable</h2><p>${e(x.message)}</p></div>`; } });
recharger();
document.addEventListener('visibilitychange', () => { if (!document.hidden) recharger(); });
setInterval(() => { if (!document.hidden && etat?.lien && page() !== 'reglages' && !feuille.open) dessiner(); }, 30000);
setInterval(() => { if (!document.hidden) recharger(); }, 15 * 60000);
addEventListener('resize', () => { if (etat?.lien && page() === 'agenda') dessiner(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
