'use strict';
// Duel de mots : le même mot caché pour les deux, cherché en même temps. Des blocs de bois qui basculent pour montrer leur couleur.
// Le serveur seul connaît le mot : il rend des couleurs (2 bien placée, 1 ailleurs, 0 absente), et de l'autre on ne voit que ça.
JEUX.mots = (() => {
  const LISTES = { 5: 'mots-5-46158b3e.js', 6: 'mots-6-9dfa468a.js', 7: 'mots-7-a40f5308.js' }, BEAUCOUP = 100;
  const TOUCHES = ['mots-touche-1-4b97a321.mp3', 'mots-touche-2-d127b4ca.mp3', 'mots-touche-3-3dd26e85.mp3', 'mots-touche-4-1fd37914.mp3'], BLOCS = ['mots-bloc-1-e172ed59.mp3', 'mots-bloc-2-f6a07a1c.mp3', 'mots-bloc-3-84d4fdcc.mp3'];
  const RANGS = ['azertyuiop', 'qsdfghjklm', '<wxcvbn>'], ord = n => n + (n === 1 ? 'er' : 'e');
  const EFFACER = '<svg class="ic" aria-hidden="true" viewBox="0 0 24 24"><path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7zM12 9.500l5 5M17 9.500l-5 5"/></svg>';
  const ROULE = 360, PAS = 75, REGARDER = 4000, listes = {};
  let el, q = null, N = 5, M = 6, libre = false, vus = 6, vusLui = 6, // M : essais au plus ; libre : essais illimités ; vus : lignes visibles de chaque grille
     jeton = 0, horloge = 0, cle = '', taille = '';
  let tape = '', file = false, envoye = '', miens = 0, siens = 0, prets = 0, devoile = false, finVue = false, ignoree = false, presque = false; // prets : lignes dont les couleurs sont montrées
  let ecarts = [], decal = null, lu = 0, dernierPret = 0, dernierTemps = 0, absent = 0, depuis = 0, compte = '', appuis = new Map(), geom = [], efface = 0;
  const $$ = s => el.querySelector(s), au = (l, v) => l[Math.floor(Math.random() * l.length)];
  const son = (l, vol, vitesse = 1, quand = 0) => Sons.echantillon(au(l), { vol: vol * (.85 + Math.random() * .3), vitesse: vitesse * (.96 + Math.random() * .08), quand });

  // --- Les mots acceptés : la même liste que le serveur, pour refuser un mot tout de suite ---
  const charger = n => listes[n] ??= import('/lib/' + LISTES[n]).then(m => { const s = new Set(); for (let i = 0; i < m.default.length; i += n) s.add(m.default.slice(i, i + n)); return listes[n].set = s; }).catch(() => { delete listes[n]; });
  function precharger() { charger(opts.lettres in LISTES ? opts.lettres : 5); Sons.preparer([...TOUCHES, ...BLOCS]); }

  function monter(e, partie) {
    el = e; jeton++; cle = ''; q = null; taille = ''; decal = null; ecarts = []; lu = 0; dernierPret = dernierTemps = absent = 0;
    regler(partie); charger(N); Sons.preparer([...TOUCHES, ...BLOCS]);
    el.innerHTML = `${entete()}<div class="mt-score"><div class="moi"><span>Toi</span><i></i></div><time></time><div class="autre"><i></i><span>${esc(S.autre)}</span></div></div>
<div class="mt-jeu"><div class="mt-moi"><div class="mt-roule"><div class="mt-grille"></div></div><b class="mt-compte" aria-live="assertive"></b><small>Toi</small></div><div class="mt-lui"><div class="mt-pts"><span class="moi"></span><span class="autre"></span></div><div class="mt-roule"><div class="mt-grille mt-mini" role="img"></div></div><small></small></div></div>
<div class="mt-bas"><div class="mt-clavier" role="group" aria-label="Clavier">${RANGS.map(r => `<div>${[...r].map(c => c === '<' ? '<button data-t="&lt;" class="mt-large mt-ok" aria-label="Valider le mot">OK</button>' : c === '>' ? `<button data-t="&gt;" class="mt-large" aria-label="Effacer">${EFFACER}</button>` : `<button data-t="${c}">${c}</button>`).join('')}</div>`).join('')}</div><p class="mt-info" role="status"></p><div class="mt-bilan" aria-live="polite" hidden><b></b><div class="mt-mot"></div><p></p><small></small></div></div>
<p class="bulle autre"></p><p class="bulle moi"></p>${reactions()}${fin()}`;
    const c = $$('.mt-bas'); c.onpointerdown = appui; c.onpointerup = c.onpointercancel = leve; c.onclick = e => { const b = e.target.closest('[data-t]'); if (b && !e.detail) touche(b.dataset.t); }; // clic sans doigt : lecteur d'écran
    addEventListener('keydown', physique); addEventListener('resize', redim);
    horloge = setInterval(tic, 100); relire(); // l'état gardé peut dater : on remet la pendule à l'heure
  }
  const regler = v => { N = v.options.lettres; libre = v.options.limite === 2; M = libre ? BEAUCOUP : 6; };
  function demonter() { jeton++; clearInterval(horloge); clearTimeout(efface); removeEventListener('keydown', physique); removeEventListener('resize', redim); appuis.clear(); q = null; }

  // --- Mesures : ma grille aussi grande que possible, celle de l'autre à côté ; les deux à égalité quand le mot est dévoilé ---
  function mesurer() {
    const z = $$('.mt-jeu'), W = z.clientWidth, H = z.clientHeight, g = 4; taille = `${innerWidth}x${innerHeight}`;
    let w, h, mw, mh, mg = 2;
    if (libre) { // autant de lignes que l'écran en montre, les autres glissent vers le haut
      if (devoile) { mg = 3; w = mw = Math.min(44, ((W - 18) / 2 - (N - 1) * 3) / N); h = mh = w * 1.1; vus = vusLui = Math.max(4, Math.floor((H - 26 - 10) / (h + 4))); h = mh = Math.min(h * 1.1, (H - 36) / vus - 4); }
      else {
        mw = (N === 5 ? 13 : N === 6 ? 11 : 9.5) + (W > 380 ? 2 : 0); mh = mw * 1.16; w = Math.min(64, (W - N * mw - (N - 1) * 2 - 14 - (N - 1) * g) / N);
        vus = Math.max(6, Math.round((H - 6) / (w * 1.06 + g + 1))); h = Math.min(w * 1.24, (H - 6) / vus - g - 1); w = Math.min(w, h * 1.1); vusLui = Math.min(12, Math.floor((H - 40) / (mh + 3)));
      }
    } else if (devoile) { mg = 3; vus = vusLui = 6; w = mw = Math.min(44, ((W - 18) / 2 - (N - 1) * 3) / N); h = mh = Math.min(w * 1.18, (H - 26) / 6 - 4.5); }
    else {
      vus = vusLui = 6;
      mw = (N === 5 ? 13 : N === 6 ? 11 : 9.5) + (W > 380 ? 2 : 0); mh = mw * 1.16;
      w = Math.min(64, (W - N * mw - (N - 1) * 2 - 14 - (N - 1) * g) / N); h = Math.min(w * 1.24, (H - 5 * (g + 1) - 4) / 6); w = Math.min(w, h * 1.1);
    }
    const s = z.style; s.setProperty('--w', w + 'px'); s.setProperty('--h', h + 'px'); s.setProperty('--g', (devoile ? 3 : g) + 'px'); s.setProperty('--mw', mw + 'px'); s.setProperty('--mh', mh + 'px'); s.setProperty('--mg', mg + 'px'); s.setProperty('--n', vus); s.setProperty('--mn', vusLui); remplir();
    geom = [...el.querySelectorAll('.mt-clavier button')].map(b => { const r = b.getBoundingClientRect(); return { b, x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.width / 2, h: r.height / 2 }; });
  }
  const redim = () => { if (q && el) mesurer(); };
  /** Assez de lignes pour remplir la grille et pour l'essai suivant ; la dernière reste en vue. */
  function remplir(doux) {
    [[1, vus, q.essais.length], [0, vusLui, q.autre.length]].forEach(([moi, v, n]) => {
      const g = grille(moi), voulu = Math.max(v, Math.min(M, n + (devoile ? 0 : 1)));
      while (g.children.length < voulu) g.insertAdjacentHTML('beforeend', `<div>${'<i></i>'.repeat(N)}</div>`);
      while (g.children.length > voulu) g.lastChild.remove();
      if (libre) enBas(moi, doux);
    });
  }
  const grille = moi => $$(moi ? '.mt-moi .mt-grille' : '.mt-mini');
  const enBas = (moi, doux) => { const r = grille(moi).parentNode, y = r.scrollHeight - r.clientHeight; if (y - r.scrollTop > 1) r.scrollTo({ top: y, behavior: doux && !calme.matches ? 'smooth' : 'instant' }); };
  /** Les points de ces essais, avec la même règle que le serveur : 2 par place trouvée, 1 par lettre découverte. Lettre par lettre. */
  function points(l) {
    const places = new Map(base() ? [[0, base()]] : []), vues = {}, p = {};
    for (const e of l) { const ici = {}; [...e.m].forEach((a, k) => { if (e.c[k] !== '0') ici[a] = (ici[a] || 0) + 1; if (e.c[k] === '2') places.set(k, a); }); for (const a in ici) vues[a] = Math.max(vues[a] || 0, ici[a]); }
    for (const [k, a] of places) { p[a] ??= 0; if (k || !base()) p[a] += 2; }
    for (const a in vues) p[a] = (p[a] || 0) + Math.max(0, vues[a] - [...places.values()].filter(x => x === a).length);
    return p;
  }
  const total = p => Object.values(p).reduce((a, b) => a + b, 0);
  /** Ce que chaque bloc de l'essai i rapporte. */
  function gains(i) {
    const a = points(q.essais.slice(0, i)), b = points(q.essais.slice(0, i + 1)), e = q.essais[i], r = Array(N).fill(0), deja = k => q.essais.slice(0, i).some(x => x.c[k] === '2') || !k && base();
    for (const l in b) { let n = b[l] - (a[l] || 0); [...e.m].forEach((x, k) => { if (n && x === l && e.c[k] === '2' && !deja(k)) { r[k] = Math.min(2, n); n -= r[k]; } }); [...e.m].forEach((x, k) => { if (n && x === l && e.c[k] === '1') { r[k] = 1; n--; } }); }
    return r;
  }
  const cellule = (g, i, k) => grille(g).children[i].children[k], ligne = i => grille(1).children[i];
  function peindreCase(c, l, couleur) { c.className = couleur === undefined || couleur === null ? (l ? 'mis' : '') : 'c' + couleur; c.textContent = l; }

  /** Nouveau mot, ou arrivée en cours de partie : tout est dessiné d'un coup, sans rien rejouer. */
  function dresser() {
    el.querySelectorAll('.mt-grille').forEach(g => { g.innerHTML = ''; });
    jeton++; tape = ''; file = false; envoye = ''; devoile = false; finVue = false; ignoree = false; el.classList.remove('mt-fini'); $$('.mt-bilan').hidden = true; el.querySelectorAll('.mt-gain').forEach(g => g.remove()); el.classList.toggle('mt-libre', libre); mesurer();
    const l = q.essais.filter(e => e.c); miens = prets = l.length; siens = q.autre.length;
    l.forEach((e, i) => [...e.c].forEach((c, k) => peindreCase(cellule(1, i, k), e.m[k], c))); q.autre.forEach((e, i) => [...e].forEach((c, k) => peindreCase(cellule(0, i, k), '', c)));
    colorer(); marquer();
  }

  // --- Ce que je tape : toujours possible, même pendant que le mot d'avant part au serveur ---
  const maintenant = () => Date.now() + (decal ?? 0), parti = () => q?.debut && decal !== null && maintenant() >= q.debut, base = () => q?.premiere || '';
  const jouable = () => parti() && !q.pause && !q.fini && q.essais.length < M && S.present !== false;
  function ecrire(pop = false) {
    const i = q.essais.length; if (i >= M || q.pause) return; if (pop && libre) enBas(1); const ok = parti();
    if (ok && base() && !tape) tape = base();
    for (let k = 0; k < N; k++) { const c = cellule(1, i, k); peindreCase(c, ok ? tape[k] || '' : ''); if (ok && k === tape.length) c.classList.add('ici'); if (ok && k === 0 && base()) c.classList.add('donnee'); }
    if (pop && tape) cellule(1, i, tape.length - 1).animate([{ transform: 'scale(.82)' }, { transform: 'scale(1)' }], { duration: 110, easing: 'cubic-bezier(.3,1.6,.5,1)' });
    $$('.mt-ok').classList.toggle('pret', ok && tape.length === N);
  }
  function touche(t) {
    if (!q || q.pause || q.fini) return; son(TOUCHES, t === '<' ? .34 : .24, t === '<' || t === '>' ? .82 : 1); vibrer(t === '<' ? 12 : 5);
    if (!jouable() || file) return;
    if (t === '<') return valider();
    if (t === '>') { if (tape.length > base().length) tape = tape.slice(0, -1); if (tape.length === base().length) ignoree = false; return ecrire(); }
    if (!tape) tape = base();
    if (base() && !ignoree && tape.length === 1 && t === base()) { ignoree = true; return; } // la première lettre est déjà là : la retaper ne la double pas
    if (tape.length < N) { tape += t; ecrire(true); }
  }
  function refuser(texte) { dire(texte); Sons.jouer('refus'); vibrer([25, 40, 25]); ligne(q.essais.length).animate([0, -7, 7, -5, 5, 0].map(x => ({ transform: `translateX(${x}px)` })), 300); }
  function valider() {
    const m = tape, l = listes[N]?.set; file = false;
    if (m.length < N) return refuser(`Il faut ${N} lettres.`);
    if (q.essais.some(e => e.m === m)) return refuser('Tu as déjà essayé ce mot.');
    if (l && !l.has(m)) return refuser('Ce mot n’est pas dans la liste.');
    if (attente) { file = true; return; } // un envoi n'est pas fini : celui-ci partira juste après
    envoye = m; tape = ''; ignoree = false;
    jouer('mots', { t: 'essai', k: q.k, m }, v => v.essais.push({ m, c: null }));
  }
  const envoyer = (t) => jouer('mots', { t, k: q.k });

  // --- Le clavier : la touche part dès l'appui, plusieurs doigts à la fois, et il n'y a pas de trou entre les touches ---
  function appui(e) {
    if (e.button || devoile || !e.target.closest('.mt-clavier')) return; e.preventDefault();
    let b = null, d = 1e9; for (const g of geom) { const x = Math.hypot(Math.max(0, Math.abs(e.clientX - g.x) - g.l), Math.max(0, Math.abs(e.clientY - g.y) - g.h)); if (x < d) { d = x; b = g.b; } }
    if (!b || d > 14) return; b.classList.add('bas'); appuis.set(e.pointerId, b); touche(b.dataset.t);
    if (b.dataset.t === '>') { clearTimeout(efface); efface = setTimeout(() => { if (q && !q.pause && !file && tape.length > base().length) { tape = base(); ignoree = false; vibrer(12); ecrire(); } }, 420); } // appui long : toute la ligne
  }
  function leve(e) { const b = appuis.get(e.pointerId); if (!b) return; appuis.delete(e.pointerId); if (b.dataset.t === '>') clearTimeout(efface); if (![...appuis.values()].includes(b)) b.classList.remove('bas'); }
  function physique(e) {
    if (!q || devoile || e.ctrlKey || e.metaKey || e.altKey || $('#feuille').open || texteLibre(e.target)) return;
    const t = e.key === 'Enter' ? '<' : e.key === 'Backspace' ? '>' : e.key.length === 1 ? e.key.normalize('NFD')[0].toLowerCase() : '';
    if (!/^[a-z<>]$/.test(t) || e.key === '<' || e.key === '>') return; if (e.repeat && t !== '>') return; e.preventDefault(); touche(t);
    const b = $$(`[data-t="${t}"]`); b.classList.add('bas'); setTimeout(() => b.classList.remove('bas'), 110);
  }
  /** Chaque touche garde la meilleure couleur vue dans mes essais déjà dévoilés. */
  function colorer() {
    const m = {}; q.essais.slice(0, prets).forEach(e => e.c && [...e.m].forEach((l, k) => { m[l] = Math.max(m[l] ?? 0, +e.c[k]); }));
    el.querySelectorAll('.mt-clavier [data-t]').forEach(b => { const c = m[b.dataset.t]; for (const k of [0, 1, 2]) b.classList.toggle('c' + k, c === k); });
  }

  // --- Un bloc bascule vers l'avant et montre sa face colorée ---
  function rouler(c, l, couleur, retard, force) {
    return new Promise(f => {
      const fini = () => { peindreCase(c, l, couleur); f(); }; if (calme.matches || document.hidden) return fini();
      const h = c.offsetHeight, j = jeton, cube = document.createElement('div'); cube.className = 'mt-cube'; cube.style.setProperty('--z', h / 2 + 'px'); cube.innerHTML = `<b class="mis">${l}</b><b class="c${couleur}">${l}</b>`;
      c.className = 'mt-tourne'; c.textContent = ''; c.append(cube);
      const p = `perspective(${h * 9}px) translateZ(${-h / 2}px)`, a = cube.animate([{ transform: `${p} rotateX(0deg)` }, { transform: `${p} translateY(${-h * .16}px) rotateX(-52deg)`, offset: .5, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: `${p} rotateX(-90deg)` }], { duration: ROULE, delay: retard, fill: 'both', easing: 'cubic-bezier(.3,0,.6,1)' });
      a.onfinish = () => { if (j !== jeton) return f(); fini(); son(BLOCS, force * (couleur === '2' ? 1.15 : .9), couleur === '2' ? 1.18 : couleur === '1' ? 1.05 : .92); }; a.oncancel = f;
    });
  }
  async function devoilerLigne(i, e) {
    const j = jeton, g = libre ? [] : gains(i); let n = 0; await Promise.all([...e.c].map((c, k) => { const o = cellule(1, i, k), rang = g[k] ? n++ : 0; return rouler(o, e.m[k], c, k * PAS, .5).then(() => { if (j === jeton && g[k] && !devoile) gagner(o, g[k], rang); }); })); if (j !== jeton) return;
    prets = Math.max(prets, i + 1); colorer(); marquer(); vibrer(8);
  }
  /** « +2 » s'envole du bloc qui vient de se colorer. */
  function gagner(o, n, rang) {
    son(TOUCHES, .3, 1.35 + rang * .12); if (calme.matches) return;
    const a = o.getBoundingClientRect(), b = $$('.mt-jeu').getBoundingClientRect(), e = document.createElement('b'); e.className = 'mt-gain'; e.textContent = '+' + n; e.style.cssText = `left:${a.left - b.left + a.width / 2}px;top:${a.top - b.top}px`; $$('.mt-jeu').append(e);
    e.animate([{ transform: 'translate(-50%,-20%) scale(.4)', opacity: 0 }, { transform: 'translate(-50%,-62%) scale(1.15)', opacity: 1, offset: .2 }, { transform: 'translate(-50%,-68%) scale(1)', opacity: 1, offset: .65 }, { transform: 'translate(-50%,-120%) scale(.9)', opacity: 0 }], { duration: 850, easing: 'ease-out', fill: 'both' }).onfinish = () => e.remove();
  }
  /** Les deux totaux du mot : le mien suit mes blocs, une fois retournés. */
  function marquer() {
    if (libre || !q.pts) return; [['.moi', devoile || prets >= miens ? devoile ? q.pts[0] : total(points(q.essais.slice(0, prets))) : null], ['.autre', q.pts[1]]].forEach(([s, n]) => {
      const o = $$('.mt-pts ' + s); if (n === null || o.textContent === String(n)) return; const monte = +o.textContent < n && o.textContent; o.textContent = n; o.setAttribute('aria-label', `${s === '.moi' ? 'Toi' : S.autre} : ${pts(n)}`);
      if (monte && !calme.matches) o.animate([{ transform: 'scale(1.35)' }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.3,1.6,.5,1)' });
    });
  }
  const pts = n => `${n} point${n > 1 ? 's' : ''}`;
  function ligneAutre(i, c, j = jeton) {
    [...c].forEach((x, k) => { const m = cellule(0, i, k); peindreCase(m, '', x); if (!calme.matches) m.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.35)', offset: .6 }, { transform: 'scale(1)' }], { duration: 260, delay: k * 45, fill: 'backwards' }); });
    son(BLOCS, .16, 1.3); vibrer(10);
  }

  // --- L'état du serveur ---
  function maj(v) {
    if (!v || !el) return;
    if (attente?.vue?.jeu === 'mots' && attente.vue.id === v.id && v !== attente.vue) v = attente.vue;
    if (v.h !== lu) { if (lu || q) { ecarts = [...ecarts.slice(-7), v.h - Date.now()]; decal = Math.max(...ecarts); } lu = v.h; } // le premier état peut dater
    const c = `${v.id}/${v.k}`, neuf = cle !== c, premier = !cle; q = v; cle = c; regler(v);
    if (libre && !neuf) remplir(true);
    if (neuf) { dresser(); depuis = Date.now(); compte = ''; if (premier) finVue = true; }
    const j = jeton, attend = [];
    if (envoye && !attente) { // mon mot est-il arrivé ? Sinon je le retrouve tel que je l'avais tapé
      if (!q.essais.some(e => e.m === envoye) && !q.pause && !q.fini && tape.length <= base().length) tape = envoye; envoye = '';
    }
    q.essais.forEach((e, i) => { if (i < miens) return; if (e.c) { miens = i + 1; attend.push(devoilerLigne(i, e)); } else [...e.m].forEach((l, k) => peindreCase(cellule(1, i, k), l)); });
    while (siens < q.autre.length) ligneAutre(siens, q.autre[siens++]);
    marquer(); const mini = $$('.mt-mini'); mini.setAttribute('aria-label', `${S.autre} : ${siens} essai${siens > 1 ? 's' : ''}`);
    majEntete(el, q, `Premier à ${q.options.mots} mots`);
    [['.moi i', 0], ['.autre i', 1]].forEach(([s, k]) => { const o = $$('.mt-score ' + s), n = q.points[k] - (q.pause && !devoile && !neuf && q.pause.g === (k ? 'autre' : 'moi') ? 1 : 0); const h = Array.from({ length: q.options.mots }, (_, i) => `<u class="${i < n ? 'la' : ''}"></u>`).join(''); if (o.innerHTML !== h) { o.innerHTML = h; o.setAttribute('aria-label', `${n} sur ${q.options.mots}`); } });
    if (q.pause && !devoile) { if (neuf) devoiler(true); else Promise.all(attend).then(() => pause(attend.length ? 260 : 120)).then(() => { if (j === jeton && q?.pause && !devoile) devoiler(false); }); }
    else if (q.pause) bilan();
    else ecrire();
    if (!q.fini || finVue) majFin(el, q);
    if (file && !attente) setTimeout(() => { if (file && !attente && j === jeton && jouable()) valider(); }, 0);
    tic();
  }

  // --- La fin d'un mot : les deux grilles côte à côte, avec toutes les lettres, puis le mot suivant tout seul ---
  function devoiler(direct) {
    const j = jeton, grilles = [...el.querySelectorAll('.mt-roule')], avant = grilles.map(g => g.getBoundingClientRect()); devoile = true; depuis = Date.now(); file = false; presque = !direct && q.pause.trouve && tape === q.pause.mot; tape = ''; clearTimeout(efface); appuis.forEach(b => b.classList.remove('bas')); appuis.clear();
    q.essais.forEach((e, i) => e.c && [...e.c].forEach((c, k) => peindreCase(cellule(1, i, k), e.m[k], c))); for (let i = q.essais.length; i < grille(1).children.length; i++) for (let k = 0; k < N; k++) peindreCase(cellule(1, i, k), '');
    el.classList.add('mt-fini'); $$('.mt-bilan').hidden = false; mesurer(); marquer(); q.pause.mots.forEach((m, i) => [...m].forEach((l, k) => { cellule(0, i, k).textContent = l; }));
    bilan();
    const mot = $$('.mt-mot'), anime = !direct && !calme.matches; mot.innerHTML = [...q.pause.mot].map(l => `<i class="${anime ? 'mis' : 'c2'}">${anime ? '' : l}</i>`).join('');
    if (anime) {
      grilles.forEach((g, i) => { const a = avant[i], b = g.getBoundingClientRect(); g.animate([{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${a.width / b.width},${a.height / b.height})` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.3,.8,.3,1)' }); });
      $$('.mt-bilan').animate([{ opacity: 0, transform: 'translateY(30px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.3,1)' });
      [...mot.children].forEach((c, k) => rouler(c, q.pause.mot[k], '2', 260 + k * 80, .45));
      Sons.jouer(q.pause.g === 'moi' ? 'spare' : 'passe'); vibrer(q.pause.g === 'moi' ? [20, 40, 40] : 25);
    }
    maj(q); if (q.fini) setTimeout(() => { if (j === jeton && q) { finVue = true; majFin(el, q); } }, direct ? 0 : 2900);
  }
  function bilan() {
    const { g, aussi, trouve = g !== 'nul' } = q.pause, [a, z] = q.pts || [0, 0], n = g === 'moi' ? q.essais.length : q.autre.length, b = $$('.mt-bilan'), au = ` au ${ord(n)} essai`, s = (aussi / 1000).toFixed(1).replace('.', ',');
    poserTexte(b.children[0], !trouve ? 'Personne n’a trouvé' : g === 'moi' ? 'Tu l’as trouvé !' : `${S.autre} l’a trouvé`);
    poserTexte(b.children[2], g === 'nul' ? (libre ? 'Temps écoulé, le mot n’est à personne.' : 'Aucun point, le mot n’est à personne.') : !trouve ? (a === z ? `${a} partout, mais ${g === 'moi' ? 'tu y étais' : `${S.autre} y était`} en premier.` : g === 'moi' ? `Tu gagnes aux points, ${a} à ${z}.` : `${S.autre} gagne aux points, ${z} à ${a}.`) : aussi && aussi < 5000 ? (g === 'moi' ? `${S.autre} l’avait aussi, ${s} s après toi.` : `Tu l’avais aussi, ${s} s après.`) : g === 'autre' && presque ? 'Tu l’avais aussi, prêt à partir !' : g === 'moi' ? `Trouvé${au}.`.replace('Trouvé au', 'Au') : `Trouvé${au}.`.replace('Trouvé au', 'Au'));
    poserTexte(b.children[3], q.fini ? '' : !S.present ? `${S.autre} est hors ligne, le mot suivant attend.` : Date.now() - depuis > REGARDER + 2500 ? `On attend ${S.autre}…` : 'Le mot suivant arrive…');
  }

  // --- Le temps : compte à rebours, chrono, et les messages qui partent tout seuls ---
  function tic() {
    if (!q || !el) return; const d = Date.now(), t = maintenant(), chrono = $$('time'), gros = $$('.mt-compte'), info = $$('.mt-info'); let texte = '', temps = '', grand = '';
    const pret = () => { if (!attente && !document.hidden && d - dernierPret > 7000) { dernierPret = d; envoyer('pret'); } };
    if (q.fini) { if (devoile) bilan(); }
    else if (q.pause) { if (devoile) { bilan(); if (d - depuis > REGARDER) pret(); } }
    else if (!q.debut) { texte = S.present ? `On attend ${S.autre}…` : `${S.autre} est hors ligne. Le mot et le temps attendent.`; pret(); if (d - depuis < 1500 && S.present) texte = ''; }
    else if (decal !== null) {
      if (d - dernierPret > 7000) dernierPret = 0;
      const r = q.debut + q.reste - t;
      if (t < q.debut) grand = String(Math.min(3, Math.ceil((q.debut - t) / 1000)));
      else {
        const s = Math.max(0, Math.ceil(r / 1000)); temps = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; chrono.classList.toggle('bientot2', s <= 30);
        if (r < -650 && !attente && d - dernierTemps > 1500) { dernierTemps = d; envoyer('temps'); }
        if (!S.present) { absent ||= d; if (d - absent > 1500 && !attente && !document.hidden && d - dernierTemps > 1500) { dernierTemps = d; envoyer('gel'); } texte = `${S.autre} est hors ligne…`; } else absent = 0;
        if (q.essais.length >= M && q.essais.at(-1).c) texte ||= prets >= M ? `Plus d’essai. ${S.autre} cherche encore…` : '';
      }
    }
    if (compte !== grand) {
      gros.textContent = grand; const part = compte && !grand && parti(); compte = grand;
      if (grand) { son(TOUCHES, .5, .8); vibrer(8); if (!calme.matches) gros.animate([{ transform: 'translate(-50%,-50%) scale(1.5)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .25 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .75 }, { transform: 'translate(-50%,-50%) scale(.8)', opacity: 0 }], { duration: 1000, fill: 'forwards' }); }
      if (part) { Sons.jouer('touche'); vibrer(25); ecrire(); }
    } else if (parti() && !q.pause && !tape && base() && q.essais.length < M) ecrire();
    poserTexte(chrono, temps); poserTexte(info, texte); info.classList.toggle('la', !!texte);
    $$('.mt-clavier').classList.toggle('repos', !q.pause && !jouable());
    if (devoile) poserTexte($$('.mt-moi small'), 'Toi' + (libre ? '' : ` : ${q.pts?.[0] ?? 0}`));
    poserTexte($$('.mt-lui small'), devoile ? S.autre + (libre ? '' : ` : ${q.pts?.[1] ?? 0}`) : q.autre.length >= M ? 'Plus d’essai' : q.debut && t >= q.debut ? `${ord(q.autre.length + 1)} essai` : '');
  }
  return { monter, maj, demonter, precharger, couleur: () => '#cdbdf7' };
})();
