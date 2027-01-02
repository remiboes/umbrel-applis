'use strict';
JEUX.bataille = (() => {
  const LETTRES = 'ABCDEFGHIJ', NOMS_B = ['Porte-avions', 'Croiseur', 'Sous-marin', 'Frégate', 'Vedette'], TAILLES = [5, 4, 3, 3, 2];
  const cases = b => Array.from({ length: b.n }, (_, i) => b.p + i * (b.v ? 10 : 1));
  const nomCase = c => LETTRES[c % 10] + (Math.floor(c / 10) + 1);
  let el, p, vise = null, flotte = null, manche = null, vu = 0, u = 32, mini = 15, taille = '', glisse = null, ecran = '';

  /** Un bateau vu du ciel, proue à droite (ou en haut), une tourelle par case. */
  function bateau(b, t, clair) {
    const L = b.n * 32, f = clair ? '#f4f7f8' : '#10264e', o = clair ? '#c9d8e0' : '#2d4d86', d = clair ? '#8aa4b6' : '#7f9bd0';
    const hauts = Array.from({ length: b.n }, (_, i) => { const x = i * 32 + 16; return i === 1 ? `<rect x="${x - 9}" y="9" width="18" height="14" rx="3" fill="${d}"/><circle cx="${x}" cy="16" r="3" fill="${f}"/>` : `<circle cx="${x}" cy="16" r="5" fill="${d}"/>${i < b.n - 1 ? `<path d="M${x} 16h10" stroke="${d}" stroke-width="2.500"/>` : ''}`; }).join('');
    const svg = `<svg aria-hidden="true" viewBox="0 0 ${L} 32" width="${b.n * t}" height="${t}"><path d="M5 5h${L - 26}q14 2 18 11-4 9-18 11H5q-3-11 0-22z" fill="${f}"/><path d="M9 9h${L - 32}q10 1 14 7-4 6-14 7H9q-2-7 0-14z" fill="${o}"/>${hauts}</svg>`;
    const x = b.p % 10 * t, y = Math.floor(b.p / 10) * t;
    return b.v ? `<div class="bateau" style="transform:translate(${x}px,${y + b.n * t}px) rotate(-90deg)">${svg}</div>` : `<div class="bateau" style="transform:translate(${x}px,${y}px)">${svg}</div>`;
  }
  function hasard() {
    const prises = new Set();
    return TAILLES.map(n => { for (;;) { const v = Math.random() < .5, a = Math.floor(Math.random() * 10), z = Math.floor(Math.random() * (11 - n)), b = { n, v, p: v ? z * 10 + a : a * 10 + z }, cs = cases(b); if (cs.some(c => prises.has(c))) continue; cs.forEach(c => prises.add(c)); return b; } });
  }
  const libre = (b, k) => { const x = b.p % 10, y = Math.floor(b.p / 10), autres = new Set(flotte.flatMap((o, i) => i === k ? [] : cases(o))); return (b.v ? y : x) + b.n <= 10 && cases(b).every(c => !autres.has(c)); };

  const quadrillage = '<svg class="eau" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 18q12-7 25 0t25 0 25 0 25 0V100H0z" fill="#2876a0"/><path d="M0 48q12-7 25 0t25 0 25 0 25 0V100H0z" fill="#236b95"/><path d="M0 79q12-7 25 0t25 0 25 0 25 0V100H0z" fill="#1e6089"/><path vector-effect="non-scaling-stroke" stroke="#7db9d3" stroke-opacity=".7" d="M10 0V100M20 0V100M30 0V100M40 0V100M50 0V100M60 0V100M70 0V100M80 0V100M90 0V100M0 10H100M0 20H100M0 30H100M0 40H100M0 50H100M0 60H100M0 70H100M0 80H100M0 90H100"/></svg>';
  function monter(e, partie) {
    el = e; manche = null; taille = ecran = ''; vise = null; glisse = null; p = null;
    vu = partie.evts.at(-1)?.n ?? 0;
    addEventListener('resize', redim);
  }
  const redim = () => { if (p) { taille = ''; maj(p); } };
  const demonter = () => { removeEventListener('resize', redim); el.onclick = el.onpointerdown = el.onpointermove = el.onpointerup = el.onpointercancel = null; p = null; };

  function construire(q) {
    const W = el.clientWidth, h = el.clientHeight;
    const pose = !q.pret;
    mini = h < 740 ? 11 : 15;
    u = Math.floor(Math.min((W - 38) / 10, (h - 76 - 60 - 20 - 74 - (pose ? 96 : mini * 10 + 16) - 64) / 10));
    el.style.setProperty('--c', u + 'px'); el.style.setProperty('--m', mini + 'px');
    el.innerHTML = `${entete()}<div class="etat"><div aria-live="polite"><b></b><small></small></div></div><p class="bulle autre"></p>
<div class="plateau"><div class="cols">${[...LETTRES].map(l => `<i>${l}</i>`).join('')}</div><div class="rangs">${TAILLES.concat(TAILLES).map((_, i) => `<i>${i + 1}</i>`).join('')}</div><div class="mer" tabindex="0" role="application" aria-label="${pose ? 'Ta flotte' : 'La mer adverse'}">${quadrillage}<div class="navires"></div><div class="tirs"></div><div class="viseur" hidden><svg viewBox="0 0 63 63" aria-hidden="true"><circle cx="31.500" cy="31.500" r="19"/><path d="M31.500 3v14M31.500 46v14M3 31.500h14M46 31.500h14"/></svg></div></div></div>
<button class="feu"></button>${pose ? `<button class="melanger">${ic('melanger')}Mélanger</button>` : `<div class="bas"><div class="mer petite">${quadrillage}<div class="navires"></div><div class="tirs"></div></div><div class="flotte"></div></div>`}
<p class="bulle moi"></p><p class="banniere"></p>${reactions()}${fin()}`;
    el.onclick = clic;
    el.onpointerdown = appui; el.onpointermove = bouge; el.onpointerup = lache; el.onpointercancel = () => { glisse = null; if (!p.pret) dessinerPose(); };
  }

  // --- Placement : on glisse un bateau, on le touche pour le tourner ---
  const ou = (e, mer) => { const r = mer.getBoundingClientRect(); return [(e.clientX - r.left) / u, (e.clientY - r.top) / u]; };
  function dessinerPose() {
    el.querySelector('.navires').innerHTML = flotte.map(b => bateau(b, u, true)).join('');
  }
  function appui(e) {
    const mer = e.target.closest('.mer:not(.petite)'); if (!mer || p.fini) return;
    const [x, y] = ou(e, mer), c = Math.floor(y) * 10 + Math.floor(x);
    if (!p.pret) {
      const k = flotte.findIndex(b => cases(b).includes(c)); if (k < 0) return;
      const b = flotte[k]; glisse = { k, dx: x - b.p % 10, dy: y - Math.floor(b.p / 10), x: e.clientX, y: e.clientY, bouge: false };
      mer.setPointerCapture(e.pointerId);
    } else if (p.tour && !attente) { glisse = { vise: true }; mer.setPointerCapture(e.pointerId); bouge(e); }
  }
  function bouge(e) {
    if (!glisse) return;
    const mer = el.querySelector('.mer'), [x, y] = ou(e, mer);
    if (glisse.vise) { const c = Math.min(9, Math.max(0, Math.floor(y))) * 10 + Math.min(9, Math.max(0, Math.floor(x))); if (c !== vise && !p.tirs.some(t => t.c === c)) { vise = c; vibrer(4); dessinerVise(); } return; }
    if (!glisse.bouge && Math.hypot(e.clientX - glisse.x, e.clientY - glisse.y) < 7) return;
    glisse.bouge = true;
    const b = flotte[glisse.k], d = el.querySelector('.navires').children[glisse.k];
    const px = Math.min((b.v ? 9 : 10 - b.n), Math.max(0, x - glisse.dx)), py = Math.min((b.v ? 10 - b.n : 9), Math.max(0, y - glisse.dy));
    glisse.cible = { ...b, p: Math.round(py) * 10 + Math.round(px) };
    d.style.transform = `translate(${px * u}px,${(py + (b.v ? b.n : 0)) * u}px)${b.v ? ' rotate(-90deg)' : ''}`;
    d.classList.add('leve'); d.classList.toggle('non', !libre(glisse.cible, glisse.k));
  }
  function lache() {
    const g = glisse; glisse = null; if (!g || g.vise) return;
    const b = flotte[g.k];
    if (g.bouge) { if (libre(g.cible, g.k)) { flotte[g.k] = g.cible; vibrer(8); Sons.jouer('mer'); } }
    else { // tourner : sur place, ou à la position libre la plus proche
      const x0 = b.p % 10, y0 = Math.floor(b.p / 10), v = !b.v; let m = null, dm = 99;
      for (let c = 0; c < 100; c++) { const t = { ...b, v, p: c }, d = Math.hypot(c % 10 - x0, Math.floor(c / 10) - y0); if (d < dm && libre(t, g.k)) { m = t; dm = d; } }
      if (m) { flotte[g.k] = m; vibrer(8); Sons.jouer('mer'); }
    }
    memoriser(); dessinerPose();
  }
  const memoriser = () => { try { sessionStorage.flotte = JSON.stringify({ id: manche, flotte }); } catch {} };

  // --- Tirs ---
  const pion = (c, t, cl) => `<i class="${cl}" style="transform:translate(${c % 10 * t}px,${Math.floor(c / 10) * t}px)"><b></b></i>`;
  function dessinerVise() {
    const v = el.querySelector('.viseur'), oui = vise !== null && p.tour && !p.fini, b = el.querySelector('.feu');
    v.hidden = !oui;
    if (oui) v.style.transform = `translate(${vise % 10 * u}px,${Math.floor(vise / 10) * u}px)`;
    b.disabled = !oui;
    poserTexte(b, p.fini ? '' : !p.autrePret ? 'En attente…' : p.tour ? (oui ? `Tirer en ${nomCase(vise)}` : 'Choisis une case') : attente ? 'Feu !' : `${S.autre} vise…`);
  }
  function remplir(e, h) { if (e.h !== h) { e.innerHTML = e.h = h; } }

  function maj(q) {
    if (!q || !el) return;
    const neuve = manche !== q.id, tourne = p && !p.tour && q.tour;
    if (neuve) {
      if (manche) vu = 0;
      manche = q.id; vise = null; glisse = null; flotte = null;
      try { const s = JSON.parse(sessionStorage.flotte); if (s.id === q.id) flotte = s.flotte; } catch {}
      flotte ??= hasard(); memoriser();
    }
    p = q;
    const t = `${el.clientWidth}x${el.clientHeight}`, e = q.pret ? 'tir' : 'pose';
    if (neuve || t !== taille || e !== ecran) { taille = t; ecran = e; construire(q); if (!q.pret) dessinerPose(); }
    const etat = el.querySelector('.etat'), titre = etat.querySelector('b'), sous = etat.querySelector('small');
    if (!q.pret) {
      majEntete(el, q, q.autrePret ? 'Flotte en mer' : 'Place sa flotte');
      poserTexte(titre, 'Place ta flotte'); poserTexte(sous, 'Glisse un bateau, touche-le pour le tourner');
      const b = el.querySelector('.feu'); b.disabled = false; poserTexte(b, 'Prêt');
      return;
    }
    const reste = q.sienne.filter(b => !b?.coule).length, d = q.evts.at(-1);
    majEntete(el, q, !q.autrePret ? 'Place sa flotte' : `${reste} navire${reste > 1 ? 's' : ''} à flot`);
    if (q.tirs.some(x => x.c === vise)) vise = null;
    poserTexte(titre, q.fini ? 'Manche finie' : !q.autrePret ? 'Flotte en mer !' : q.tour ? 'À toi de tirer' : S.autre);
    poserTexte(sous, !q.autrePret ? `${S.autre} place encore ses bateaux` : recit(q, d));
    const [grande, petite] = el.querySelectorAll('.mer');
    remplir(grande.querySelector('.navires'), q.sienne.map(b => b ? bateau(b, u, !b.coule) : '').join(''));
    remplir(grande.querySelector('.tirs'), q.tirs.map((x, i) => pion(x.c, u, (x.attend ? 'attend' : x.ok ? 'touche' : 'eau-') + (i === q.tirs.length - 1 ? ' neuf' : ''))).join(''));
    const miennes = new Set(q.flotte.flatMap(cases));
    remplir(petite.querySelector('.navires'), q.flotte.map(b => bateau(b, mini, true)).join(''));
    remplir(petite.querySelector('.tirs'), q.recus.map((c, i) => pion(c, mini, (miennes.has(c) ? 'touche' : 'eau-') + (i === q.recus.length - 1 ? ' neuf' : ''))).join(''));
    remplir(el.querySelector('.flotte'), `<b>À couler</b>${NOMS_B.map((n, i) => `<span class="${q.sienne[i]?.coule ? 'coule' : ''}"><i style="width:${TAILLES[i] * 11}px"></i>${n}</span>`).join('')}`);
    dessinerVise();
    for (const x of q.evts) if (x.n > vu) evenement(x);
    vu = Math.max(vu, d?.n ?? 0);
    if (tourne && !q.fini && !document.hidden) { vibrer(20); Sons.jouer('tour'); }
    majFin(el, q);
  }
  function recit(q, d) {
    if (q.fini) return '';
    if (!q.tour && !S.present) return 'Hors ligne, la partie attend';
    if (d?.t !== 'tir') return q.tour ? 'Choisis une case, puis tire' : 'Choisit sa première cible';
    const r = d.coule !== null ? `${NOMS_B[d.coule]} coulé` : d.touche ? 'touché' : 'dans l’eau';
    return d.j ? `${nomCase(d.c)} : ${r}` : `${S.autre} en ${nomCase(d.c)} : ${r}`;
  }
  function evenement(x) {
    if (x.t !== 'tir') return;
    if (!x.j) Sons.jouer('tir');
    Sons.jouer(x.coule !== null ? 'coule' : x.touche ? 'touchee' : 'eau');
    if (x.coule !== null) { banniere(x.j ? 'Coulé !' : `${NOMS_B[x.coule]} perdu`); vibrer(x.j ? [20, 30, 60] : [90, 50, 90]); }
    else if (x.touche) { if (x.j) banniere('Touché !'); vibrer(x.j ? 30 : 70); }
  }
  function clic(e) {
    const b = e.target.closest('button'); if (!b || !p) return;
    if (b.classList.contains('melanger')) { flotte = hasard(); memoriser(); dessinerPose(); vibrer(8); Sons.jouer('mer'); }
    else if (b.classList.contains('feu')) {
      if (!p.pret) { const f = flotte; Sons.jouer('depart'); return jouer('bataille', { t: 'flotte', flotte: f.map(({ p, v }) => ({ p, v })) }, q => { q.pret = true; q.flotte = f; }); }
      if (!p.tour || vise === null || attente) return;
      const c = vise; vise = null; vibrer(12); Sons.jouer('tir');
      jouer('bataille', { t: 'tir', c }, q => { q.tirs.push({ c, attend: true }); q.tour = false; });
    }
  }
  return { monter, maj, demonter, couleur: () => '#cfe8ef' };
})();
