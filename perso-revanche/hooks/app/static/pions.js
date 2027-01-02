'use strict';
// Pions cachés : deux armées de la forêt sur un pré, en 3D. Une unité du monde vaut une largeur de case ; x vers la droite, z vers le bas de l'écran, y vers l'œil, l'herbe est à y = 0.
// Une case vaut y * t + x, comme dans pions.py, et je suis toujours en bas. Le serveur ne dit jamais le rang d'une pièce cachée : ici, elle n'a qu'un dos.
JEUX.pions = (() => {
  const PENTE = .6, LOIN = 46, INCL = .5, LARG = .78, BORD = .07, VIBRE = 4; // inclinaison et recul de l'œil, pièces penchées en arrière, largeur d'une pièce, marge de l'herbe tondue
  const MOI = '#f5512b', LUI = '#2b78dd', FOND = '#ccd593', DRAPEAU = 0, CHOUETTE = 1, LIEVRE = 2, TAUPE = 3, BOMBE = 20;
  const TERRAINS = { 8: { rangs: 2, armee: { 0: 1, 1: 1, 2: 2, 3: 2, 4: 1, 5: 1, 6: 1, 7: 1, 20: 2 }, eau: [26, 34, 29, 37], mares: [[2, 3, 1, 2], [5, 3, 1, 2]] }, 10: { rangs: 3, armee: { 0: 1, 1: 1, 2: 4, 3: 3, 4: 2, 5: 2, 6: 2, 7: 1, 8: 1, 9: 1, 20: 3 }, eau: [41, 42, 51, 52, 47, 48, 57, 58], mares: [[1, 4, 2, 2], [7, 4, 2, 2]] } }; // les mêmes que sur le serveur ; mares : x, y, largeur, hauteur
  const HERBE = ['pions-herbe-1-29b6853a.mp3', 'pions-herbe-2-622c12a1.mp3', 'pions-herbe-3-d2b2b753.mp3', 'pions-herbe-4-7bafc8a8.mp3'], CHOC = ['pions-choc-1-fd8d796b.mp3', 'pions-choc-2-22ae9de4.mp3', 'pions-choc-3-6167c7b6.mp3'], CHUTE = ['pions-chute-1-69942221.mp3', 'pions-chute-2-b96ede68.mp3'], BOIS = ['flechettes-bois1-478f8856.mp3', 'flechettes-bois2-762b84ab.mp3'], CLAC = ['dom-clac-1-f755e976.mp3', 'dom-clac-2-d1f2b1c2.mp3', 'dom-clac-3-bb4b70fd.mp3'], MELE = ['dom-melange-da4d3d90.mp3'], BOUM = ['mer-explosion-1-bbd1359f.m4a', 'mer-explosion-2-de686f08.m4a', 'mer-explosion-3-1ef22cc1.m4a'];
  const NOMS = { 1: ['la', 'Chouette'], 2: ['le', 'Lièvre'], 3: ['la', 'Taupe'], 4: ['le', 'Renard'], 5: ['le', 'Blaireau'], 6: ['le', 'Sanglier'], 7: ['le', 'Loup'], 8: ['le', 'Cerf'], 9: ['l’', 'Ours'], 20: ['la', 'bombe'], 0: ['le', 'drapeau'] };
  const { borne, doux } = Plateau, hasard = (a, b) => a + Math.random() * (b - a), calage = k => 1 - (1 - k) ** 3, elan = k => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; // « elan » dépasse un peu puis revient
  let el, zone, p, pret, manche, vu, mienne, suite, passage = 0, sc = null, montage = 0, sonnera = false, T;
  let t = 8, haut = 7, PZ = 1.22, H = 1.02, jetons = [], plan = null, touche = false, doigt = null, choix = null, permis = [], duelEnCours = null, info = '', tInfo; // plan : mon placement, case par case ; duelEnCours : mes deux pièces en scène, en attendant la réponse
  const terrain = () => TERRAINS[t], nom = r => NOMS[perso(r)], le = r => (([a, n]) => a === 'l’' ? a + n : `${a} ${n}`)(nom(r));
  const ton = r => `${nom(r)[0] === 'la' ? 'Ta' : 'Ton'} ${nom(r)[1]}`, son = r => `${nom(r)[0] === 'la' ? 'sa' : 'son'} ${nom(r)[1]}`, maj1 = s => s[0].toUpperCase() + s.slice(1);
  const precharger = () => { Plateau.charger().then(x => { T = x; setTimeout(() => { atelier ??= photographier(); }, 60); }).catch(() => {}); Sons.preparer([...HERBE, ...CHOC, ...CHUTE, ...BOIS, ...CLAC, ...MELE, ...BOUM]); };

  // --- Les règles, pour montrer les cases permises ---
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const en = c => jetons.find(d => d.c === c && !d.mort);
  function coups(d) {
    if (!d || d.k || d.r === DRAPEAU || d.r === BOMBE || !p) return []; const l = [];
    for (const [dx, dy] of DIRS) for (let x = d.c % t + dx, y = Math.floor(d.c / t) + dy; x >= 0 && y >= 0 && x < t && y < t; x += dx, y += dy) { const c = y * t + x, o = en(c); if (terrain().eau.includes(c) || o && !o.k) break; if (!(p.non && p.non[0] === d.i && p.non[1] === c)) l.push(c); if (o || d.r !== LIEVRE) break; }
    return l;
  }
  /** Un placement au hasard, mais sensé : le drapeau au fond, gardé par une bombe et jamais à découvert, les lièvres devant. */
  function placement() {
    const { rangs, armee } = terrain(), n = rangs * t, base = Object.entries(armee).flatMap(([r, k]) => Array(k).fill(+r)); let best = null, m = -1e9;
    while (base.length < n) base.push(null);
    for (let e = 0; e < 60; e++) {
      const l = [...base]; for (let i = n - 1; i > 0; i--) { const k = Math.random() * (i + 1) | 0; [l[i], l[k]] = [l[k], l[i]]; }
      const f = l.indexOf(DRAPEAU), fx = f % t, fy = Math.floor(f / t); let s = Math.random() * 7 - (fy ? 60 : 0); if (!l.some((r, c) => r !== null && c > f && c % t === fx)) s -= 40;
      l.forEach((r, c) => { const y = Math.floor(c / t), d = Math.abs(c % t - fx) + Math.abs(y - fy), av = y === rangs - 1; if (r === BOMBE) s += d === 1 ? 6 : av ? -3 : 2; else if (r === LIEVRE && av) s += 2; else if ((r === CHOUETTE || r === TAUPE) && av) s -= 2.5; else if (r === null && av) s += .5; else if (r > 3 && av) s += 1; });
      if (s > m) { m = s; best = l; }
    }
    return best;
  }
  const mi = () => (t - 1) / 2, cx = c => c % t - mi(), cz = c => (mi() - Math.floor(c / t)) * PZ;

  function monter(e, partie) {
    el = e; el.classList.add('plat'); manche = null; p = pret = doigt = choix = duelEnCours = plan = null; permis = []; jetons = []; info = ''; suite = Promise.resolve(); mienne = 0; sonnera = false; passage++; regler(partie);
    const jeton = ++montage; vu = partie.evts.at(-1)?.n ?? 0;
    el.innerHTML = `${entete()}<div class="pi-rangs lui" aria-label="Ce qu’il reste en face"></div><div class="zone"><p class="attend">Les armées arrivent…</p></div><div class="pi-rangs moi" aria-label="Ce qu’il te reste"></div><section class="pi-panneau" hidden></section><p class="pi-mot" aria-live="polite"></p><div class="etat"><div class="pi-texte" aria-live="polite"><b></b><small></small></div><div class="pi-barre" hidden><button data-melanger>${ic('melanger')}Mélanger</button><button data-pret>Prêt</button></div></div><p class="bulle autre"></p><p class="bulle moi"></p><p class="banniere"></p>${reactions()}${fin()}`;
    zone = el.querySelector('.zone');
    el.addEventListener('pointerdown', appui); el.addEventListener('pointermove', bouge); el.addEventListener('pointerup', leve); el.addEventListener('pointercancel', lache); el.addEventListener('lostpointercapture', lache);
    el.querySelector('[data-melanger]').onclick = melanger; el.querySelector('[data-pret]').onclick = direPret;
    addEventListener('resize', cadrer); document.addEventListener('visibilitychange', retour); precharger();
    Plateau.charger().then(async x => {
      T = x; if (jeton !== montage) return; await ouvrir(); if (jeton !== montage || !sc || !p) return;
      zone.querySelector('.attend')?.remove(); passage++; suite = Promise.resolve(); poserTout(p); finir(p);
    }).catch(err => { if (jeton !== montage) return; fermer(); console.error(err); const a = zone.querySelector('.attend'); if (a) a.textContent = navigator.onLine ? 'Ce téléphone n’arrive pas à afficher le plateau.' : 'Pas de connexion. Reviens dans un instant.'; });
  }
  function demonter() {
    passage++; montage++; clearTimeout(tInfo); removeEventListener('resize', cadrer); document.removeEventListener('visibilitychange', retour);
    el.removeEventListener('pointerdown', appui); el.removeEventListener('pointermove', bouge); el.removeEventListener('pointerup', leve); el.removeEventListener('pointercancel', lache); el.removeEventListener('lostpointercapture', lache);
    p = pret = doigt = choix = duelEnCours = null; jetons = []; fermer();
  }
  function regler(q) { t = q.t; haut = Math.max(...Object.keys(TERRAINS[t].armee).filter(r => r < 20)); }
  const retour = () => { if (!document.hidden) reveiller(); };

  // --- Les personnages : des têtes sculptées en 3D, photographiées une seule fois puis peintes sur les pièces ---
  // Une forme : [type, x, y, z, largeur, hauteur, épaisseur, couleur, [rx, ry, rz]]. « b » est une boule, « c » un cône, « m » la même chose des deux côtés.
  const B = (x, y, z, a, b, c, f, r) => ['b', x, y, z, a, b, c, f, r], C = (x, y, z, a, b, c, f, r) => ['c', x, y, z, a, b, c, f, r], M = (...l) => l.flatMap(d => [d, [d[0], -d[1], d[2], d[3], d[4], d[5], d[6], typeof d[7] === 'function' ? (x, y, z) => d[7](-x, y, z) : d[7], d[8] && [d[8][0], -d[8][1], -d[8][2]]]]);
  const yeux = (x, y, z, r = .1, c = '#1b0f0a') => M(B(x, y, z, r, r * 1.16, r * .7, c), B(x - r * .28, y + r * .42, z + r * .6, r * .36, r * .36, r * .25, '#ffffff')), truffe = (y, z, r, c = '#2a1712') => [B(0, y, z, r, r * .74, r * .7, c), B(-r * .3, y + r * .34, z + r * .5, r * .28, r * .16, r * .14, '#ffffff')];
  const TETES = {
    1: () => { const P = '#b98a58', K = '#7a5230', V = '#f6ead2'; return [B(0, 0, 0, .86, .84, .7, P), ...M(B(.34, .06, .42, .44, .5, .34, V, [0, .2, -.2]), B(.33, .1, .62, .27, .3, .2, '#2d2b45'), B(.33, .1, .74, .17, .18, .12, '#ffd23e'), B(.33, .1, .84, .1, .11, .06, '#15101f'), B(.29, .16, .89, .038, .038, .03, '#ffffff'), C(.52, .74, .1, .2, .5, .14, K, [0, 0, -.42]), B(.34, .5, .46, .4, .1, .16, K, [0, 0, .5])), C(0, -.2, .78, .13, .34, .14, '#f4a02c', [Math.PI, 0, 0]), B(0, -.72, .25, .56, .22, .45, '#8d6237')]; },
    2: () => { const G = '#c9a67e', V = '#fff6e8'; return [B(0, -.18, 0, .7, .66, .62, G), ...M(B(.3, .78, -.1, .19, .62, .12, G, [0, 0, -.16]), B(.3, .76, .0, .1, .48, .06, '#f2a9a0', [0, 0, -.16]), B(.36, 1.24, -.1, .1, .14, .11, '#4a3526', [0, 0, -.16]), B(.2, -.44, .5, .25, .2, .2, V), B(.52, -.3, .28, .2, .2, .2, '#eec3a4')), ...yeux(.33, -.04, .53, .12), B(0, -.27, .68, .09, .065, .06, '#e0796f'), B(0, -.63, .57, .1, .12, .05, '#ffffff')]; },
    3: () => { const N = '#4c4a5e', R = '#f49a90'; return [B(0, -.16, 0, .8, .74, .68, N), B(0, -.28, .5, .36, .3, .4, '#605d74'), B(0, -.2, .9, .18, .15, .14, R), B(-.05, -.15, 1.0, .05, .04, .03, '#ffe0da'), ...yeux(.36, .0, .56, .075), ...M(B(.56, -.74, .5, .26, .2, .2, R), B(.42, -.78, .64, .06, .11, .06, '#ffd9d0'), B(.56, -.8, .67, .06, .11, .06, '#ffd9d0'), B(.7, -.78, .62, .06, .11, .06, '#ffd9d0')), B(0, .42, .02, .8, .5, .72, (x, y) => y < -.16 ? '#c98510' : '#ffbf2e'), B(0, .3, .28, .92, .1, .66, '#e09b17'), B(0, .58, .62, .24, .24, .12, '#6b6257'), B(0, .58, .69, .18, .18, .1, '#fffbe0')]; },
    4: () => { const O = '#f0692c', V = '#fff3e0', N = '#3a1d12'; return [B(0, -.05, 0, .86, .7, .62, (x, y, z) => y < -.02 - .0 && Math.abs(x) > .3 - y * .2 || y < -.5 ? V : O), B(0, -.3, .5, .28, .22, .42, (x, y) => y < .2 ? V : O), ...truffe(-.25, .9, .13), ...yeux(.34, .05, .54, .1), ...M(C(.56, .74, -.05, .3, .72, .18, (x, y) => y > .28 ? N : O, [0, 0, -.3]), C(.53, .64, .07, .17, .44, .1, '#ffd2b0', [0, 0, -.3]), C(.82, -.24, .02, .2, .4, .2, V, [0, 0, -1.9]))]; },
    5: () => { const V = '#fbf5ea', N = '#2b2a30', G = '#8f8d94'; return [B(0, 0, -.1, .84, .74, .6, G), B(0, -.06, .1, .7, .72, .6, (x, y) => Math.abs(x) > .3 && Math.abs(x) < .8 - y * .06 ? N : V), B(0, -.4, .55, .28, .24, .34, V), ...truffe(-.34, .86, .15), ...yeux(.33, .07, .66, .095, '#0c0b0d'), ...M(B(.33, .07, .6, .135, .145, .1, '#55525c'), B(.66, .58, -.05, .2, .2, .13, N), B(.66, .57, .06, .11, .11, .07, '#f3ddd0'))]; },
    6: () => { const S = '#8a5a3c', D = '#5d3a27', R = '#e0958a'; return [B(0, -.06, 0, .86, .76, .64, S), C(0, .76, -.02, .3, .5, .3, D), ...M(C(.22, .7, .06, .2, .42, .2, D, [0, 0, -.35]), C(.68, .54, .05, .26, .5, .16, D, [0, 0, -.85]), C(.64, .5, .13, .15, .32, .1, R, [0, 0, -.85])), B(0, -.3, .5, .42, .34, .42, '#a06c49'), B(0, -.28, .88, .33, .25, .13, R), ...M(B(.12, -.28, .99, .06, .09, .05, '#6d2f2a'), C(.4, -.34, .74, .085, .42, .085, '#fffbee', [0, 0, -.3])), ...yeux(.38, .14, .56, .095), ...M(B(.38, .32, .55, .2, .06, .1, D, [0, 0, .35]))]; },
    7: () => { const L = '#8796a8', D = '#56647a', V = '#eef2f6'; return [B(0, -.02, 0, .8, .74, .62, (x, y) => y > .34 && Math.abs(x) < .42 ? D : L), ...M(C(.72, -.22, -.06, .34, .62, .24, V, [0, 0, -2.2]), C(.78, -.02, -.1, .28, .5, .2, L, [0, 0, -1.9]), B(.3, -.2, .36, .34, .3, .26, V), C(.48, .78, -.05, .27, .68, .18, D, [0, 0, -.2]), C(.46, .68, .06, .15, .42, .1, '#f0c8bf', [0, 0, -.2])), B(0, -.28, .55, .27, .23, .44, (x, y) => y < .0 ? V : L), ...truffe(-.2, .97, .135, '#1c2029'), ...yeux(.33, .09, .55, .1), ...M(B(.34, .25, .53, .2, .05, .08, D, [0, 0, .4]))]; },
    8: () => { const P = '#b2703f', V = '#f6e3c6', A = '#7c5433'; const bois = M(B(.42, .8, -.15, .075, .36, .075, A, [0, 0, -.5]), B(.72, 1.12, -.15, .065, .28, .065, A, [0, 0, -.25]), B(.66, .86, -.1, .055, .24, .055, A, [0, 0, -1.3]), B(.92, 1.18, -.12, .05, .2, .05, A, [0, 0, -1.0]), B(.45, 1.14, -.12, .05, .24, .05, A, [0, 0, .25])); return [...bois, B(0, .05, 0, .6, .6, .55, P), B(0, -.4, .34, .36, .42, .44, '#c5814c'), B(0, -.62, .5, .3, .22, .33, V), ...truffe(-.5, .84, .15), ...yeux(.38, .08, .45, .115), ...M(B(.8, .28, -.08, .32, .14, .1, P, [0, 0, .25]), B(.79, .27, .0, .22, .08, .06, '#f5c9ad', [0, 0, .25])), ...[[0, .46], [-.16, .36], [.16, .36]].map(([x, y]) => B(x, y, .47, .05, .05, .04, V))]; },
    9: () => { const P = '#8a5530', V = '#e3b987', O = '#ffc62e'; const cour = Array.from({ length: 7 }, (_, i) => (i - 3) * .42).flatMap(a => [C(Math.sin(a) * .47, .98 - Math.cos(a) * .05, Math.cos(a) * .42 - .05, .13, .4, .1, O, [0, a, 0]), B(Math.sin(a) * .47, 1.17 - Math.cos(a) * .05, Math.cos(a) * .42 - .05, .065, .065, .065, a ? '#fff0a8' : '#e8412a')]); return [B(0, -.1, 0, .92, .8, .68, P), ...M(B(.7, .5, -.1, .27, .27, .17, P), B(.69, .49, .03, .16, .16, .09, V)), B(0, -.36, .5, .42, .33, .36, V), ...truffe(-.22, .84, .17), B(0, -.5, .82, .03, .1, .03, '#7a4a2c'), ...yeux(.36, .08, .59, .105), B(0, .76, -.04, .5, .13, .46, '#e79f12'), ...cour]; },
    20: () => [B(0, -.14, 0, .86, .86, .86, '#2b3040'), B(-.34, .2, .68, .2, .15, .08, '#8d99b5', [0, 0, .6]), B(-.12, .38, .7, .06, .05, .04, '#8d99b5'), ['t', .36, .64, .1, .24, .24, .24, '#4a5066', [0, 0, -.5]], ...[[.5, .86], [.58, .97], [.68, 1.04], [.79, 1.05]].map(([x, y]) => B(x, y, .1, .07, .08, .07, '#e8cf9e')), B(.95, 1.02, .12, .2, .2, .14, '#ff7a1a'), B(.95, 1.02, .2, .12, .12, .12, '#ffe169'), ...[0, 1, 2, 3, 4, 5, 6].map(i => C(.95 + Math.cos(i * .9) * .23, 1.02 + Math.sin(i * .9) * .23, .12, .05, .22, .05, '#ffb21a', [0, 0, i * .9 - Math.PI / 2]))],
    0: () => [['t', -.52, -.02, 0, .075, 2.1, .075, '#a8713f'], B(-.52, 1.08, 0, .14, .14, .14, '#ffc62e'), ['d'], B(-.52, -.98, .05, .5, .16, .36, '#7fae45'), B(-.2, -1.0, .2, .26, .13, .24, '#93bb55')],
  };
  const DE_FACE = { 7: { 7: 9, 6: 7 } }, perso = r => DE_FACE[haut]?.[r] ?? r; // sur le petit plateau, le 6 est le loup et le 7 est l'ours
  let atelier = null;
  /** Les têtes, chacune dans un carré de COTE_T points : [canevas des rangs 0 à 9 puis bombe ; le drapeau existe dans les deux couleurs]. */
  function photographier() {
    const n = 256, l = [1, 2, 3, 4, 5, 6, 7, 8, 9, 20, 0, 'D'], r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), toile = document.createElement('canvas'), x = toile.getContext('2d'), sc = new T.Scene(), o = new T.PerspectiveCamera(20, 1, 1, 20), jeter = [];
    toile.width = n * l.length; toile.height = n; r.setSize(n, n, false); r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 1.05; r.setClearColor(0, 0); o.position.set(0, 1.5, 7.6); o.lookAt(0, .12, 0);
    sc.add(new T.HemisphereLight('#fff6e6', '#c98d62', 2)); const s = new T.DirectionalLight('#fff0d6', 2.7), c = new T.DirectionalLight('#bfe0ff', 1.3); s.position.set(-3, 5, 5); c.position.set(4, 2, -3); sc.add(s, c);
    const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .62 }); jeter.push(mat);
    l.forEach((k, i) => {
      const g = new T.Group(); sc.add(g);
      for (const [t, X, Y, Z, a, b, e, f, rot] of TETES[k === 'D' ? 0 : k]()) {
        let q; if (t === 'd') { q = new T.PlaneGeometry(1.25, .84, 24, 8); const p = q.attributes.position; for (let j = 0; j < p.count; j++) { const u = p.getX(j) / 1.25 + .5; p.setXYZ(j, p.getX(j) + .15, p.getY(j) * (1 - u * .12) + .56 - u * .1 + Math.sin(u * 5) * .05, Math.sin(u * 6.5) * .13 * u); } q.computeVertexNormals(); q = peindre(q, x => k === 'D' ? LUI : MOI); }
        else { q = t === 'b' ? new T.SphereGeometry(1, ...(typeof f === 'function' ? [120, 80] : [40, 28])) : t === 't' ? new T.CylinderGeometry(1, 1, 1, 24) : new T.SphereGeometry(1, 32, 24); if (t === 'c') { const p = q.attributes.position; for (let j = 0; j < p.count; j++) { const h = (p.getY(j) + 1) / 2, w = Math.sqrt(Math.max(0, Math.min(1, (1 - h) * 1.12 + .004))) * .98, m = Math.hypot(p.getX(j), p.getZ(j)) || 1; p.setXYZ(j, p.getX(j) / m * w * Math.min(1, h * 9), p.getY(j) * .5, p.getZ(j) / m * w * Math.min(1, h * 9)); } q.computeVertexNormals(); } q = peindre(q, f); q.scale(a, b, e); if (t === 'c') q.scale(1, 1, 1); q.rotateX(rot?.[0] || 0).rotateY(rot?.[1] || 0).rotateZ(rot?.[2] || 0).translate(X, Y, Z); }
        if (t === 'd') { const m2 = new T.MeshStandardMaterial({ vertexColors: true, roughness: .7, side: T.DoubleSide }); jeter.push(m2); g.add(new T.Mesh(q, m2)); } else g.add(new T.Mesh(q, mat)); jeter.push(q);
      }
      g.updateMatrixWorld(true); const bt = new T.Box3().setFromObject(g), h = bt.max.y - bt.min.y, w = bt.max.x - bt.min.x, e = 2.3 / Math.max(h, w * .98); g.scale.setScalar(e); g.position.set(0, .06 - (bt.max.y + bt.min.y) / 2 * e, 0); if (k === 20 || k === 0 || k === 'D') g.position.x = -(bt.max.x + bt.min.x) / 2 * e;
      r.render(sc, o); x.drawImage(r.domElement, i * n, 0); sc.remove(g);
    });
    jeter.forEach(j => j.dispose()); r.dispose(); r.forceContextLoss();
    const mini = {}, p = document.createElement('canvas'), y = p.getContext('2d'); p.width = p.height = 84; l.forEach((k, i) => { y.clearRect(0, 0, 84, 84); y.drawImage(toile, i * n, 0, n, n, 0, 0, 84, 84); mini[k] = p.toDataURL(); });
    return { toile, n, place: Object.fromEntries(l.map((k, i) => [k, i * n])), mini };
  }

  // --- La scène : un pré tondu en damier, deux mares, un camp à chaque bout ---
  const OUTILS = `
#define C(r,g,b) vec3(r,g,b)
vec3 voro(vec2 x){vec2 n=floor(x),f=fract(x);float a=9.,b=9.,k=0.;for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 g=vec2(i,j),o=vec2(h1(vec3(n+g,1.)),h1(vec3(n+g,2.)))*.8+.1;float d=length(g+o-f);if(d<a){b=a;a=d;k=h1(vec3(n+g,5.));}else if(d<b)b=d;}return vec3(a,b,k);}
float brins(vec2 q){vec2 w=q+vec2(br(vec3(q*6.,1.)),0.)*.12;return br(vec3(w*vec2(58.,15.),3.))*.45+br(vec3(w*vec2(31.,11.)+w.yx*vec2(7.,0.),6.))*.3+br(vec3(w*vec2(90.,34.),9.))*.25;}
float boite(vec2 q,vec2 c,vec2 d,float r){vec2 a=abs(q-c)-d+r;return length(max(a,0.))+min(max(a.x,a.y),0.)-r;}`;
  /** Une matière peinte une fois par la carte graphique ; « p » va de 0 à 1, y vers le bas de l'écran. */
  function cuire(s, l, h, code) {
    const rt = new T.WebGLRenderTarget(l, h, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, depthBuffer: false, colorSpace: T.SRGBColorSpace, anisotropy: 8 });
    const m = new T.ShaderMaterial({ vertexShader: 'varying vec2 p;void main(){p=vec2(uv.x,1.-uv.y);gl_Position=vec4(position.xy,0.,1.);}', depthTest: false, depthWrite: false, toneMapped: false, fragmentShader: `varying vec2 p;${Plateau.BOIS}${OUTILS}\nvoid main(){vec3 c=vec3(0.);${code}\ngl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(2.2)),1.);}` });
    const sc1 = new T.Scene(), g = new T.PlaneGeometry(2, 2), o = new T.Mesh(g, m); o.frustumCulled = false; sc1.add(o); s.rendu.setRenderTarget(rt); s.rendu.render(sc1, new T.Camera()); s.rendu.setRenderTarget(null); m.dispose(); g.dispose(); s.cuits.push(rt); return rt.texture;
  }
  const f1 = v => { const s = String(+v.toFixed(4)); return /[.e]/.test(s) ? s : s + '.'; };
  const pre = () => { // le terrain : q est en largeurs de case, depuis le coin en haut à gauche
    const L = t + 2 * BORD, P = t * PZ + 2 * BORD, mares = terrain().mares.map(([x, y, l, h]) => `boite(w,vec2(${f1(x + l / 2)},${f1((t - y - h / 2) * PZ)}),vec2(${f1(l / 2 - .1)},${f1(h * PZ / 2 - .12)}),.4)`);
    return `vec2 q=p*vec2(${f1(L)},${f1(P)})-${f1(BORD)};vec2 k=vec2(q.x,q.y/${f1(PZ)}),n=floor(k),f=fract(k);float pair=mod(n.x+n.y,2.),b=brins(q),u=fb(vec3(q*.55,2.));
      c=mix(C(.655,.745,.425),C(.535,.645,.325),pair);c=mix(c,c*mix(C(1.12,1.02,.80),C(.88,.99,1.02),u),.9);c*=.84+.32*b;float fl=voro(q*5.3).x,ff=h1(vec3(floor(q*5.3),4.));c=mix(c,C(.97,.95,.80),(1.-smoothstep(.05,.09,fl))*step(.90,voro(q*5.3).z)*.8);
      float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y)*${f1(PZ)})+(br(vec3(q*26.,1.))-.5)*.035;c*=mix(.86,1.,smoothstep(.0,.05,e));c=mix(c,c*1.07+.015,(1.-smoothstep(.05,.11,abs(e-.07)+.05)));
      vec2 w=q+(vec2(br(vec3(q*3.1,5.)),br(vec3(q*3.1,8.)))-.5)*.16;float d=min(${mares.join(',')});
      float sable=1.-smoothstep(.03,.085,d+(br(vec3(q*30.,2.))-.5)*.03);c=mix(c,mix(C(.93,.83,.61),C(.80,.67,.45),br(vec3(q*42.,4.)))*(.9+.14*u),sable);
      float eau=1.-smoothstep(-.035,-.015,d);vec3 v=voro(q*2.6+vec2(br(vec3(q*1.5,1.)),br(vec3(q*1.5,3.)))*1.1);float rid=1.-smoothstep(.0,.13,v.y-v.x);
      vec3 a=mix(C(.52,.83,.80),C(.16,.55,.66),smoothstep(.0,.36,-d));a=mix(a,C(.10,.45,.60),smoothstep(.2,.9,br(vec3(q*1.3,7.)))*.35);a+=rid*C(.20,.23,.20)*smoothstep(.03,.2,-d)*.55;a=mix(a,C(.93,.99,.96),(1.-smoothstep(.0,.035,abs(d+.05)))*.5);
      c=mix(c,a*(.97+.06*br(vec3(q*9.,1.))),eau);c*=1.-.30*(1.-smoothstep(.0,.07,abs(d+.02)))*eau*step(q.y,1e3);
      vec2 m=min(p*vec2(${f1(L)},${f1(P)}),(1.-p)*vec2(${f1(L)},${f1(P)}));c*=mix(.82,1.,smoothstep(.0,.08,min(m.x,m.y)));`;
  };
  const champ1 = (l, h) => `vec2 q=(p-.5)*vec2(${f1(l)},${f1(h)});float u=fb(vec3(q*.5,4.)),b=brins(q*.8),y=q.y,x=q.x;
      c=mix(C(.80,.83,.56),C(.70,.765,.45),u);c*=.89+.2*b;float s=sin(y*.42+1.1)*1.7+sin(y*.9)*.35+.5,d=abs(x-s)-.5+(br(vec3(q*4.,2.))-.5)*.24;
      vec3 a=mix(C(.93,.85,.66),C(.86,.75,.54),fb(vec3(q*2.,8.)));vec3 v=voro(q*7.);a*=1.-.10*step(.72,v.z)*(1.-smoothstep(.22,.4,v.x));c=mix(c,a*(.95+.09*br(vec3(q*40.,1.))),1.-smoothstep(-.03,.07,d));c=mix(c,c*.9,(1.-smoothstep(.0,.13,abs(d-.06)))*.6);`;
  async function ouvrir() {
    fermer(); PZ = borne((el.clientHeight - 290) / el.clientWidth * 1.2, 1.12, 1.4); H = PZ * .82; atelier ??= photographier(); try { await document.fonts.load('900 40px SG', '123456789'); } catch {}
    const rendu = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }), toile = rendu.domElement, n = 2 * Object.values(terrain().armee).reduce((a, b) => a + b), s = { rendu, toile, n, anims: new Set(), rid: 0, dernier: 0, dpr: Math.min(devicePixelRatio || 1, 2), som: 0, nb: 0, mou: 0, grains: [], cuits: [], lie: 0 };
    sc = s; rendu.setPixelRatio(s.dpr); rendu.toneMapping = T.NeutralToneMapping; rendu.shadowMap.enabled = true; rendu.shadowMap.type = T.PCFShadowMap; rendu.shadowMap.autoUpdate = false;
    toile.className = 'toile'; toile.setAttribute('aria-hidden', 'true');
    toile.addEventListener('webglcontextlost', e => e.preventDefault()); toile.addEventListener('webglcontextrestored', () => { if (sc === s) ouvrir().then(() => { if (sc && p) { poserTout(p); finir(p); } }); });
    const scene = s.scene = new T.Scene(); s.oeil = new T.PerspectiveCamera(30, 1, 24, 80); scene.background = new T.Color(FOND);
    scene.add(new T.HemisphereLight('#eaf1ff', '#dcc98e', 1.6));
    const soleil = new T.DirectionalLight('#ffe2b4', 2.75), o = soleil.shadow, e = t / 2 + 3; soleil.position.set(-9, 15, 7); soleil.castShadow = true;
    o.mapSize.set(1536, 1536); o.radius = 3; o.bias = -.0005; o.normalBias = .02; Object.assign(o.camera, { left: -e, right: e, top: e + 2, bottom: -e - 2, near: 3, far: 38 }); scene.add(soleil);
    const lam = x => new T.MeshLambertMaterial(x), pose = (g, m, ombre = true) => { const q = new T.Mesh(g, m); q.castShadow = ombre; q.receiveShadow = true; scene.add(q); return q; }, plat = (color, opacity = 1) => new T.MeshBasicMaterial({ color, toneMapped: false, transparent: true, opacity, depthWrite: false });
    const groupe = (g, m, n, ombre, recoit = ombre) => { const q = new T.InstancedMesh(g, m, n); q.castShadow = ombre; q.receiveShadow = recoit; q.frustumCulled = false; q.instanceMatrix.setUsage(T.DynamicDrawUsage); q.setColorAt(0, new T.Color(1, 1, 1)); scene.add(q); return q; };
    const tapis = (l, h) => new T.PlaneGeometry(l, h).rotateX(-Math.PI / 2); s.demi = t / 2 + BORD; s.demiz = t * PZ / 2 + BORD;
    const lc = t + 3, hc = lc * 3.1, sol = pose(tapis(lc, hc), lam({ map: cuire(s, 1024, 2048, champ1(lc, hc)) }), false); sol.position.set(0, -.06, -lc * .12);
    pose(tapis(2 * s.demi, 2 * s.demiz), lam({ map: cuire(s, 1280, 1536, pre()) }), false);
    s.gf = feuille(); s.mf = lam({ side: T.DoubleSide }); s.gp = petales(); s.mp = lam({ side: T.DoubleSide, vertexColors: true }); s.md = lam({ vertexColors: true }); jardin(s);
    // les pièces : une planche arrondie penchée en arrière, sur un pied ; la face est peinte
    const arche = (l, h, r = l / 2) => { const a = new T.Shape(), b = .07; a.moveTo(-l / 2 + b, 0); a.lineTo(l / 2 - b, 0); a.quadraticCurveTo(l / 2, 0, l / 2, b); a.lineTo(l / 2, h - r * .86); a.bezierCurveTo(l / 2, h - r * .25, l * .3, h, 0, h); a.bezierCurveTo(-l * .3, h, -l / 2, h - r * .25, -l / 2, h - r * .86); a.lineTo(-l / 2, b); a.quadraticCurveTo(-l / 2, 0, -l / 2 + b, 0); return a; }; s.arche = arche;
    const planche = new T.ExtrudeGeometry(arche(LARG - .05, H - .05), { depth: .1, bevelThickness: .025, bevelSize: .025, bevelSegments: 2, curveSegments: 10 }).translate(0, .025, -.125);
    s.corps = groupe(planche, lam({}), n, true); s.pieds = groupe(new T.RoundedBoxGeometry(LARG * .86, .1, .36, 2, .045).translate(0, .05, -.06), lam({}), n, true);
    const at = atlas(s), face = new T.PlaneGeometry(at.L, at.H).translate(0, at.H / 2 - at.bas, .004); face.setAttribute('ou', s.ou = new T.InstancedBufferAttribute(new Float32Array(n * 2), 2)); s.ou.setUsage(T.DynamicDrawUsage);
    const mface = lam({ map: at.map, alphaTest: .5, alphaToCoverage: true }); mface.onBeforeCompile = f => { f.vertexShader = f.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 ou;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv=(uv+ou)*vec2(${f1(1 / 6)},.25);`); }; s.faces = groupe(face, mface, n, false, true);
    s.yeux = groupe(new T.PlaneGeometry(.27, .27).translate(LARG / 2 - .06, H - .1, .03), lam({ map: oeilVu(s), alphaTest: .5, alphaToCoverage: true }), n / 2, false);
    // ce qui guide l'œil
    const carre = (l, h, r) => { const a = new T.Shape(), x = l / 2, y = h / 2; a.moveTo(-x + r, -y); a.lineTo(x - r, -y); a.quadraticCurveTo(x, -y, x, -y + r); a.lineTo(x, y - r); a.quadraticCurveTo(x, y, x - r, y); a.lineTo(-x + r, y); a.quadraticCurveTo(-x, y, -x, y - r); a.lineTo(-x, -y + r); a.quadraticCurveTo(-x, -y, -x + r, -y); return a; }, cadre = (l, h, r, e) => { const a = carre(l, h, r); a.holes.push(carre(l - 2 * e, h - 2 * e, Math.max(.02, r - e))); return new T.ShapeGeometry(a, 6).rotateX(-Math.PI / 2); }, plein = new T.ShapeGeometry(carre(.9, PZ - .1, .14), 6).rotateX(-Math.PI / 2), anneau = cadre(.94, PZ - .06, .16, .075);
    s.permis = Array.from({ length: 2 * t }, () => { const g = new T.Group(); g.add(new T.Mesh(plein, plat('#fff7c9', .5)), new T.Mesh(anneau, plat('#fffbe0', 1)), new T.Mesh(new T.CircleGeometry(.13, 24).rotateX(-Math.PI / 2), plat('#fffbe0', 1))); g.children.forEach((c, i) => { c.position.y = .012 + i * .003; c.renderOrder = 2; }); scene.add(g); return g; });
    s.libres = groupe(cadre(.97, PZ - .03, .17, .07), plat('#fff6b8', .6), n / 2, false); s.libres.position.y = .006; s.libres.renderOrder = 1;
    s.depuis = new T.Mesh(cadre(.9, PZ - .1, .14, .06), plat('#1f62c4', .95)); s.vers = new T.Mesh(plein.clone(), plat('#3f8be8', .62)); s.fil = new T.Mesh(tapis(1, 1), plat('#1f62c4', .5)); [s.depuis, s.vers, s.fil].forEach((m, i) => { m.position.y = .008 + i * .001; m.renderOrder = 1; scene.add(m); });
    s.voile = new T.Mesh(new T.PlaneGeometry(60, 60), plat('#14220a', .5)); s.voile.position.set(0, 4.6 * Math.cos(PENTE), 4.6 * Math.sin(PENTE)); s.voile.rotation.x = PENTE - Math.PI / 2; s.voile.renderOrder = 6; scene.add(s.voile);
    const bouffee = doux1(s), ecranne = new T.PlaneGeometry(2.6, 2.6).rotateX(PENTE - Math.PI / 2); s.poudre = groupe(ecranne, new T.MeshBasicMaterial({ map: bouffee, transparent: true, depthWrite: false, toneMapped: false }), 46, false); s.poudre.renderOrder = 8; s.etincelles = groupe(new T.OctahedronGeometry(1, 0), new T.MeshBasicMaterial({ toneMapped: false }), 46, false); s.eclair = new T.Mesh(ecranne.clone(), new T.MeshBasicMaterial({ map: lueur(s), transparent: true, depthWrite: false, depthTest: false, toneMapped: false, blending: T.AdditiveBlending })); s.eclair.renderOrder = 9; scene.add(s.eclair);
    s.papiers = groupe(new T.PlaneGeometry(.18, .11), new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }), 70, false);
    s.m = new T.Matrix4(); s.v = new T.Vector3(); s.u = new T.Vector3(); s.q = new T.Quaternion(); s.q2 = new T.Quaternion(); s.q3 = new T.Quaternion(); s.c = new T.Color(); s.X = new T.Vector3(1, 0, 0); s.Y = new T.Vector3(0, 1, 0); s.Z = new T.Vector3(0, 0, 1); s.rayon = new T.Raycaster();
    el.prepend(toile); cadrer(); // tout est visible une fois : rien à préparer pendant le jeu
    try { await rendu.compileAsync(scene, s.oeil); } catch {}
    if (sc !== s) return;
    rendu.shadowMap.needsUpdate = true; rendu.render(scene, s.oeil); for (const x of [...s.permis, s.depuis, s.vers, s.fil, s.voile, s.eclair]) x.visible = false; s.poudre.count = s.etincelles.count = s.papiers.count = s.libres.count = 0;
  }
  function fermer() {
    const s = sc; if (!s) return; sc = null; cancelAnimationFrame(s.rid); s.anims.forEach(a => a.ok?.()); s.anims.clear();
    s.scene.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); if (o.isInstancedMesh) o.dispose(); o.shadow?.map?.dispose(); });
    s.gf?.dispose(); s.gp?.dispose(); s.cuits.forEach(x => x.dispose()); s.rendu.dispose(); s.rendu.forceContextLoss(); s.toile.remove();
  }

  // --- Les faces peintes : six par rang, mon armée d'abord, puis l'autre ---
  const faceDe = d => d.k ? d.f === null ? 23 : 12 + sorte(d.f) : sorte(d.r), sorte = r => r === BOMBE ? 10 : r;
  function atlas(s) {
    const L = LARG * 1.2, HF = H * 1.16, bas = .02, U = 300, w = Math.round(L * U), h = Math.round(HF * U), c = document.createElement('canvas'), x = c.getContext('2d'), m = (w - LARG * U) / 2; c.width = w * 6; c.height = h * 4; s.cw = w; s.ch = h;
    const forme = (e, y0 = 0) => { const l = (LARG - .01) * U - 2 * e, hh = (H - .01) * U - 2 * e - y0, r = l / 2, X = w / 2, Y = h - bas * U - .02 * U - e, b = Math.max(4, .07 * U - e * .6); x.beginPath(); x.moveTo(X - l / 2 + b, Y); x.lineTo(X + l / 2 - b, Y); x.quadraticCurveTo(X + l / 2, Y, X + l / 2, Y - b); x.lineTo(X + l / 2, Y - hh + r * .86); x.bezierCurveTo(X + l / 2, Y - hh + r * .25, X + l * .3, Y - hh, X, Y - hh); x.bezierCurveTo(X - l * .3, Y - hh, X - l / 2, Y - hh + r * .25, X - l / 2, Y - hh + r * .86); x.lineTo(X - l / 2, Y - b); x.quadraticCurveTo(X - l / 2, Y, X - l / 2 + b, Y); x.closePath(); };
    const veine = (a, n) => { x.save(); x.clip(); x.strokeStyle = a; const al = graine(n); for (let i = 0; i < 15; i++) { const X = al() * w, d = (al() - .5) * 26; x.lineWidth = 1 + al() * 3; x.beginPath(); x.moveTo(X, 0); x.bezierCurveTo(X + d, h * .3, X - d, h * .6, X + d * .5, h); x.stroke(); } x.restore(); };
    for (let k = 0; k < 2; k++) for (let i = 0; i < 12; i++) {
      const r = i === 10 ? BOMBE : i, dos = i === 11; if (dos && !k || i < 10 && !(r in terrain().armee)) continue;
      x.save(); x.translate((k * 12 + i) % 6 * w, Math.floor((k * 12 + i) / 6) * h); x.beginPath(); x.rect(0, 0, w, h); x.clip();
      const vif = k ? '#2f7fe0' : '#f4602f', clair = k ? '#6fb1f5' : '#ff9a63', fonce = k ? '#1b57ad' : '#c23a12';
      forme(0); const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, clair); g.addColorStop(.35, vif); g.addColorStop(1, fonce); x.fillStyle = g; x.fill(); veine('#ffffff1c', i + 3);
      if (dos) { // le dos : une feuille de chêne sculptée, la même pour toutes
        forme(.06 * U); x.fillStyle = '#1f62c4'; x.fill(); forme(.068 * U); const d = x.createLinearGradient(0, 0, 0, h); d.addColorStop(0, '#4a97ee'); d.addColorStop(1, '#2668cb'); x.fillStyle = d; x.fill(); veine('#ffffff14', 9);
        const X = w / 2, Y = h * .56, e = U * .0052; const f = () => { x.beginPath(); x.moveTo(0, 46); x.lineTo(0, 62); x.moveTo(0, 44); for (const q of [1, -1]) { x.moveTo(0, 46); x.bezierCurveTo(q * 10, 40, q * 30, 42, q * 27, 27); x.bezierCurveTo(q * 25, 18, q * 15, 20, q * 17, 14); x.bezierCurveTo(q * 24, 14, q * 40, 10, q * 35, -5); x.bezierCurveTo(q * 31, -14, q * 18, -7, q * 18, -14); x.bezierCurveTo(q * 24, -18, q * 30, -27, q * 23, -36); x.bezierCurveTo(q * 15, -43, q * 9, -33, q * 8, -38); x.bezierCurveTo(q * 10, -48, q * 6, -56, 0, -56); x.closePath(); } };
        x.translate(X, Y); x.scale(e, e); x.translate(0, 2.6); f(); x.fillStyle = '#123f86'; x.fill(); x.strokeStyle = '#123f86'; x.lineWidth = 8; x.lineCap = 'round'; x.beginPath(); x.moveTo(0, 40); x.lineTo(0, 64); x.stroke(); x.translate(0, -5); f(); x.fillStyle = '#d6eaff'; x.fill(); x.strokeStyle = '#d6eaff'; x.lineWidth = 7; x.beginPath(); x.moveTo(0, 40); x.lineTo(0, 62); x.stroke(); x.strokeStyle = '#5b9fe8'; x.lineWidth = 3.4; x.beginPath(); x.moveTo(0, 48); x.lineTo(0, -40); for (const [y, l] of [[30, 17], [6, 23], [-20, 14]]) { x.moveTo(-l, y - l * .55); x.lineTo(0, y); x.lineTo(l, y - l * .55); } x.stroke(); x.restore(); continue;
      }
      forme(.058 * U); x.fillStyle = fonce; x.fill(); forme(.068 * U); const d = x.createRadialGradient(w / 2, h * .42, 10, w / 2, h * .5, h * .6); d.addColorStop(0, '#fffaec'); d.addColorStop(1, k ? '#dbe6f2' : '#f8dfb9'); x.fillStyle = d; x.fill(); veine('#9a6a2a18', i + 20);
      const a = atelier.place[r === DRAPEAU && k ? 'D' : perso(r)], seul = r === BOMBE || r === DRAPEAU, e = (seul ? .9 : .97) * w; x.drawImage(atelier.toile, a, 0, atelier.n, atelier.n, (w - e) / 2, seul ? h * .56 - e / 2 : h * .385 - e / 2, e, e);
      if (!seul) { const X = w / 2, Y = h - bas * U - .1 * U; x.font = `900 ${.47 * U * Math.min(1, H / 1.02)}px SG, system-ui, sans-serif`; x.textAlign = 'center'; x.lineJoin = 'round'; x.strokeStyle = k ? '#eef4fb' : '#fff3dc'; x.lineWidth = .085 * U; x.strokeText(r, X, Y); x.fillStyle = k ? '#153f86' : '#a52c08'; x.fillText(r, X, Y); }
      x.restore();
    }
    const im = x.getImageData(0, 0, c.width, c.height), px = new Uint32Array(im.data.buffer), moitie = c.width * h * 2; for (let i = 0; i < px.length; i++) if (!(px[i] >>> 24)) px[i] = i < moitie ? 0x2f60f4 : 0xe07f2f; // autour, la couleur du cadre : sinon le bord s'assombrit
    const map = new T.Texture(im); map.needsUpdate = true; map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; s.cuits.push(map); return { map, L, H: HF, bas };
  }
  /** Une bouffée de fumée douce, et la lueur d'une explosion. */
  function doux1(s) { const c = document.createElement('canvas'), x = c.getContext('2d'), al = graine(4); c.width = c.height = 128; for (const [X, Y, r] of [[64, 66, 46], ...Array.from({ length: 9 }, (_, i) => [64 + Math.cos(i * .7) * 27, 64 + Math.sin(i * .7) * 25, 20 + al() * 12])]) { const g = x.createRadialGradient(X - r * .3, Y - r * .4, 0, X, Y, r); g.addColorStop(0, '#ffffffd0'); g.addColorStop(.6, '#e6e0d890'); g.addColorStop(1, '#cfc6b800'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); } const m = new T.CanvasTexture(c); m.colorSpace = T.SRGBColorSpace; s.cuits.push(m); return m; }
  function lueur(s) { const c = document.createElement('canvas'), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); c.width = c.height = 128; for (const [a, b] of [[0, '#fff8dc'], [.3, '#ffdf8acc'], [.55, '#ff8a2e88'], [1, '#ff5a1000']]) g.addColorStop(a, b); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const m = new T.CanvasTexture(c); m.colorSpace = T.SRGBColorSpace; s.cuits.push(m); return m; }
  /** Le petit œil : l'autre a déjà vu cette pièce. */
  function oeilVu(s) { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 96; x.fillStyle = '#3a2209'; x.beginPath(); x.arc(48, 48, 46, 0, 7); x.fill(); x.fillStyle = '#fff6e2'; x.beginPath(); x.moveTo(12, 48); x.quadraticCurveTo(48, 10, 84, 48); x.quadraticCurveTo(48, 86, 12, 48); x.fill(); x.fillStyle = '#2b78dd'; x.beginPath(); x.arc(48, 48, 17, 0, 7); x.fill(); x.fillStyle = '#10203c'; x.beginPath(); x.arc(48, 48, 8, 0, 7); x.fill(); const m = new T.CanvasTexture(c); m.colorSpace = T.SRGBColorSpace; s.cuits.push(m); return m; }

  // --- Les formes du décor ---
  /** f donne la couleur d'un point : une couleur, ou [couleur, clarté]. */
  function peindre(g, f) {
    if (g.index) { const h = g.toNonIndexed(); g.dispose(); g = h; } const q = g.attributes.position, c = new Float32Array(q.count * 3), memo = {}, k = new T.Color();
    for (let i = 0; i < q.count; i++) { const r = typeof f === 'function' ? f(q.getX(i), q.getY(i), q.getZ(i)) : f, [a, n] = Array.isArray(r) ? r : [r, 1]; k.copy(memo[a] ??= new T.Color(a)).multiplyScalar(n).toArray(c, i * 3); }
    g.setAttribute('color', new T.BufferAttribute(c, 3)); return g;
  }
  const nu = g => { g.deleteAttribute('uv'); return g; }, fondre = l => { const g = T.BufferGeometryUtils.mergeGeometries(l); l.forEach(x => x.dispose()); return g; };
  const graine = n => () => (n = Math.imul(n ^ n >>> 15, n | 1) + 0x6D2B79F5 | 0, ((n ^ n >>> 14) >>> 0) / 4294967296);
  const boule = (x, y, z, a, b, c, f, [rx, ry, rz] = [0, 0, 0], n = 14) => nu(peindre(new T.SphereGeometry(1, n, Math.ceil(n * .7)), f).scale(a, b, c).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z));
  const tige = (x, y, z, r, h, f, r2 = r, n = 10) => nu(peindre(new T.CylinderGeometry(r2, r, h, n), f).translate(x, y + h / 2, z));
  function feuille() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, 0, -.5, 0, 0, .5, .3, .08, -.05, 0, 0, -.5, -.3, .08, -.05, 0, 0, .5], 3)); g.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, .4, .9, 0, 0, 1, 0, -.4, .9, 0, 0, 1, 0], 3)); return g; }
  function petales() {
    const l = []; for (let i = 0; i < 5; i++) { const g = new T.CircleGeometry(.27, 6).rotateX(-Math.PI / 2).scale(1, 1, 1.25).translate(0, 0, .3); g.rotateX(-.22).rotateY(i * Math.PI * .4); l.push(peindre(nu(g), (x, y, z) => ['#ffffff', .72 + .4 * Math.hypot(x, z)])); }
    l.push(peindre(nu(new T.SphereGeometry(.17, 8, 5).scale(1, .6, 1).translate(0, .05, 0)), ['#ffe08a', 1.5])); return fondre(l);
  }
  /** Ce qui pousse : des feuilles ou des fleurs [x, y, z, sens, taille, couleur, clarté], semées d'un coup. */
  function semer(s, liste, g, m) {
    const q = new T.InstancedMesh(g, m, liste.length), M = new T.Matrix4(), a = new T.Quaternion(), b = new T.Quaternion(), v = new T.Vector3(), n = new T.Vector3(), u = new T.Vector3(), Y = new T.Vector3(0, 1, 0), c = new T.Color(), al = graine(3);
    liste.forEach(([x, y, z, nx, ny, nz, t, coul, k = 1], i) => { a.setFromUnitVectors(Y, n.set(nx, ny, nz).normalize()).multiply(b.setFromAxisAngle(Y, al() * 7)); q.setMatrixAt(i, M.compose(v.set(x, y, z), a, u.setScalar(t))); q.setColorAt(i, c.set(coul).multiplyScalar(k)); });
    q.receiveShadow = true; q.frustumCulled = false; s.scene.add(q); return q;
  }
  const VERTS = ['#5d8638', '#6f9a45', '#87ac55', '#4d7533', '#9dbb66'];
  function touffe(l, al, x, y, z, r, h, n, verts = VERTS, t = .15) { for (let i = 0; i < n; i++) { const a = al() * 6.283, b = Math.acos(1 - al() * 1.15), nx = Math.sin(b) * Math.cos(a), ny = Math.cos(b), nz = Math.sin(b) * Math.sin(a), k = .9 + .16 * al(); l.push([x + nx * r * k, y + ny * h * k, z + nz * r * k, nx + (al() - .5) * .9, ny + .25 + (al() - .5) * .5, nz + (al() - .5) * .9, t * (.75 + al() * .5), verts[al() * verts.length | 0], .62 + .42 * borne(ny + .25, 0, 1)]); } }
  /** Ce qui tient au plateau : roseaux, nénuphars et galets des mares, touffes au bord de l'herbe tondue. */
  function jardin(s) {
    const al = graine(5), d = [], f = [], fl = [];
    for (const [x, y, l, h] of terrain().mares) {
      const X = x + l / 2 - t / 2, Z = (t / 2 - y - h / 2) * PZ, a = l / 2, b = h * PZ / 2;
      for (const [u, v, r] of l > 1 ? [[-.45, .3, .2], [-.2, .52, .15], [.5, -.4, .18], [.2, -.05, .13]] : [[-.22, .42, .17], [.2, .2, .12], [.12, -.5, .16]]) { // nénuphars
        const g = new T.CircleGeometry(r, 20, .3, 5.7).rotateX(-Math.PI / 2).rotateY(al() * 6); d.push(nu(peindre(g, (x, _, z) => ['#6fae48', .8 + 1.6 * Math.hypot(x, z)])).translate(X + u * a * 1.5, .022, Z + v * b * 1.3)); if (r > .16) fl.push([X + u * a * 1.5 + .03, .05, Z + v * b * 1.3, 0, 1, .25, .17, '#ffd9df'], [X + u * a * 1.5 + .03, .075, Z + v * b * 1.3, .1, 1, .2, .11, '#ffffff']);
      }
      for (const [u, v] of [[-.95, -.82], [.9, .86]]) for (let i = 0; i < 6; i++) { const q = X + u * (a - .09) + (al() - .5) * .16, w = Z + v * (b - .12) + (al() - .5) * .22, e = .26 + al() * .2; d.push(tige(q, 0, w, .012, e, '#6a8f3a', .009, 5), boule(q, e + .04, w, .026, .075, .026, '#7a4a26', undefined, 8)); f.push([q + .03, .13, w, .9, .35, .5, .26, '#7fa747'], [q - .03, .11, w + .02, -.9, .35, .5, .23, '#5f8c36']); }
      for (let i = 0; i < 9; i++) { const c = al() * 6.283, q = Math.cos(c), w = Math.sin(c), m = 1 / Math.max(Math.abs(q), Math.abs(w)) ** .82, r = .035 + al() * .045; d.push(boule(X + q * m * (a - .07), .01, Z + w * m * (b - .09), r * 1.25, r * .75, r, ['#d8cdb8', .82 + al() * .25], [0, al() * 3, 0], 9)); }
    }
    for (let i = 0; i < 210; i++) { const c = al(), cote = i & 1 ? 1 : -1, long = i % 5 < 3, X = long ? cote * (s.demi + (al() - .6) * .05) : (c - .5) * 2 * s.demi, Z = long ? (c - .5) * 2 * s.demiz : cote * (s.demiz + (al() - .4) * .08); f.push([X, .03, Z, al() - .5, .7, al() - .5, .1 + al() * .09, VERTS[al() * 5 | 0], .98]); }
    for (let i = 0; i < 46; i++) { const k = i & 1, X = (al() - .5) * 2 * s.demi; fl.push([X, .05 + al() * .03, (k ? 1 : -1) * (s.demiz + .05 + al() * .09), al() - .5, 1, .5, .11 + al() * .05, (k ? ['#ff7a3c', '#ffb054', '#fffaf0'] : ['#3f8be8', '#8cc8f7', '#fffaf0'])[al() * 3 | 0]]); }
    const o = new T.Mesh(fondre(d), s.md); o.castShadow = o.receiveShadow = true; s.scene.add(o); semer(s, f, s.gf, s.mf); semer(s, fl, s.gp, s.mp);
  }
  /** Les deux camps, s'il reste de la place : tentes, sapins, buissons, champignons. haut et bas : les bandes libres, en pixels. */
  function camps(haut, bas) {
    const s = sc, W = el.clientWidth, u = s.px, al = graine(8), f = [], fl = [], d = []; s.alentours?.forEach(o => { s.scene.remove(o); if (o.isInstancedMesh) o.dispose(); else o.geometry.dispose(); }); s.alentours = [];
    const sol = (x, y) => { const q = s.rayon; q.setFromCamera({ x: x / W * 2 - 1, y: 1 - y / el.clientHeight * 2 }, s.oeil); const { origin: o, direction: v } = q.ray, k = (-.06 - o.y) / v.y; return [o.x + v.x * k, o.z + v.z * k]; }, Y = -.06;
    const buisson = (x, y, r, tons) => { const [X, Z] = sol(x, y); d.push(boule(X, Y, Z, r * .9, r * .76, r * .9, '#55803a', undefined, 12)); touffe(f, al, X, Y, Z, r, r * .85, 190 * r + 50 | 0, VERTS, .17); if (tons) for (let i = 0; i < 24 * r; i++) { const a = al() * 6.283, b = al() * 1.15, n = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]; fl.push([X + n[0] * r * 1.06, Y + n[1] * r * .92, Z + n[2] * r * 1.06, ...n, .15 + al() * .05, tons[al() * tons.length | 0]]); } };
    const sapin = (x, y, h) => { const [X, Z] = sol(x, y); d.push(tige(X, Y, Z, .07 * h, .3 * h, '#7c5230')); for (let i = 0; i < 5; i++) { const r = (.46 - i * .083) * h, e = (.42 - i * .03) * h, q = (.16 + i * .19) * h, g = new T.ConeGeometry(r, e, 44, 5), a = g.attributes.position; for (let j = 0; j < a.count; j++) { const t = Math.atan2(a.getZ(j), a.getX(j)), v = .5 - a.getY(j) / e, m = 1 + .13 * v * Math.cos(t * 9 + i * 1.7); a.setXYZ(j, a.getX(j) * m, a.getY(j) - .1 * r * v * v * (1 - Math.cos(t * 9 + i * 1.7)), a.getZ(j) * m); } g.computeVertexNormals(); d.push(nu(peindre(g, (_, y) => { const v = .5 - y / e; return [v > .9 ? '#8fbb62' : v > .65 ? '#5f9650' : '#3f7740', .9 + .1 * v]; })).translate(X, Y + q + e / 2, Z)); } };
    const tente = (x, y, r, k, cote = 1) => { // toile rayée, entrée ouverte, fanion au sommet
      const [X, Z] = sol(x, y), A = k ? '#3f8be8' : '#f5602b', B1 = '#fff3dc', h = r * 1.55, g = new T.ConeGeometry(r, h, 48, 6, true), a = g.attributes.position; for (let j = 0; j < a.count; j++) { const v = .5 - a.getY(j) / h, w = 1 - .22 * Math.sin(Math.PI * v); a.setX(j, a.getX(j) * w); a.setZ(j, a.getZ(j) * w); } g.computeVertexNormals();
      const e = nu(peindre(g, '#fff')), c = e.attributes.color, q = e.attributes.position, tc = new T.Color(); for (let j = 0; j < q.count; j += 3) { const X1 = (q.getX(j) + q.getX(j + 1) + q.getX(j + 2)) / 3, Z1 = (q.getZ(j) + q.getZ(j + 1) + q.getZ(j + 2)) / 3, t = (Math.floor(Math.atan2(X1, Z1) / (Math.PI / 24)) + .5 - cote * 2) * Math.PI / 24, y1 = Math.max(q.getY(j), q.getY(j + 1), q.getY(j + 2)) / h + .5; tc.set(Math.abs(t) < .36 && y1 < .7 ? '#5a3216' : Math.floor((t + 20) / (Math.PI / 6)) & 1 ? A : B1); for (let m = 0; m < 3; m++) tc.toArray(c.array, (j + m) * 3); } d.push(e.translate(X, Y + h / 2, Z));
      d.push(boule(X, Y + .01, Z, r * 1.03, .035, r * 1.03, ['#8a5a30', 1], undefined, 24), tige(X, Y + h * .9, Z, .022, r * .85, '#8a5a30', .018, 6), boule(X, Y + h * .9 + r * .86, Z, .04, .04, .04, '#ffc62e', undefined, 8));
      const fa = new T.PlaneGeometry(r * .62, r * .36, 6, 1), b = fa.attributes.position; for (let j = 0; j < b.count; j++) { const v = b.getX(j) / (r * .62) + .5; b.setXYZ(j, b.getX(j) + r * .31, b.getY(j) * (1 - v * .9), Math.sin(v * 5) * .04); } fa.computeVertexNormals(); const re = fa.clone(); re.index.array.reverse(); re.computeVertexNormals(); for (const g2 of [fa, re]) d.push(nu(peindre(g2, A)).rotateX(-.5).translate(X, Y + h * .9 + r * .66, Z));
    };
    const champi = (x, y, r) => { const [X, Z] = sol(x, y); d.push(tige(X, Y, Z, r * .4, r * .9, '#fff1dc', r * .32)); d.push(boule(X, Y + r * .85, Z, r, r * .68, r, (a, b) => b < -.1 ? '#f6dcc0' : '#e8452a', undefined, 16)); for (const [a, b] of [[0, .9], [.7, .5], [2.6, .55], [-1.4, .7], [-2.6, .45]]) { const q = Math.sin(1.1 - b); d.push(boule(X + Math.cos(a) * q * r * .9, Y + r * .85 + Math.cos(1.1 - b) * r * .66, Z + Math.sin(a) * q * r * .9, r * .17, r * .1, r * .17, '#fff6e6', undefined, 7)); } };
    const herbes = (x, y, n = 3, tons = ['#fffaf0']) => { const [X, Z] = sol(x, y); touffe(f, al, X, Y, Z, .17, .1, 34, VERTS, .1); touffe(f, al, X + .17, Y, Z + .06, .1, .07, 16, VERTS, .09); for (let i = 0; i < n; i++) { const a = al() * 6.283, e = .05 + al() * .15; fl.push([X + Math.cos(a) * e, Y + .13, Z + Math.sin(a) * e, al() - .5, 1, .4, .12, tons[i % tons.length]]); } };
    const galet = (x, y, r) => { const [X, Z] = sol(x, y); d.push(boule(X, Y, Z, r, r * .55, r * .8, ['#dcd2bd', .9 + al() * .15], [0, al() * 3, 0], 12)); };
    const blanc = ['#fffaf0', '#fff1c9'], rouge = ['#ff6b2c', '#ffb054', '#f5512b'], bleu = ['#3f8be8', '#8cc8f7', '#fffaf0'];
    for (const [k, [a, b]] of [[1, haut], [0, bas]]) { const h = b - a, y = k ? b : a, v = k ? -1 : 1, pas = x => y + v * x * u; if (h < .55 * u) continue; const g = h > 1.25 * u, r = Math.min(.95, h / u * .5);
      const q = k ? 0 : .95 * r; // en bas, ce qui est haut dépasse vers le plateau : on l'éloigne
      tente(W * (k ? .74 : .25), pas(.34 + q), r * .8, k, k ? -1 : 1); if (g) tente(W * (k ? .9 : .08), pas(.62 + q), r * .62, k, k ? -1 : 1);
      sapin(W * (k ? .05 : .95), pas(.3 + q), r * 1.5); sapin(W * (k ? .15 : .86), pas((g ? .7 : .4) + q), r * 1.15); if (g) { sapin(W * (k ? -.02 : 1.02), pas(1.1 + q), r * 1.4); buisson(W * (k ? .25 : .74), pas(.3 + q * .6), .3 * r, k ? bleu : rouge); }
      champi(W * (k ? .34 : .66), pas(.22 + q * .6), .13); champi(W * (k ? .37 : .63), pas(.38 + q * .6), .09); herbes(W * .5, pas(.3 + q * .5), 3, k ? bleu : rouge); herbes(W * (k ? .6 : .42), pas(.55 + q * .6), 2, blanc); galet(W * (k ? .56 : .46), pas(.2 + q * .5), .09); if (g && h > 2 * u) { buisson(W * (k ? .98 : .0), pas(1.5 + q), .6, k ? bleu : rouge); herbes(W * .33, pas(1.3 + q), 3, blanc); herbes(W * .66, pas(1.5 + q), 3, k ? bleu : rouge); }
    }
    if (d.length) { const o = new T.Mesh(fondre(d), s.md); o.castShadow = o.receiveShadow = true; s.scene.add(o); s.alentours.push(o); } if (f.length) s.alentours.push(semer(s, f, s.gf, s.mf)); if (fl.length) s.alentours.push(semer(s, fl, s.gp, s.mp));
  }
  /** Le cadre : le pré tient toujours entier entre les deux bandeaux. L'œil ne bouge jamais ensuite. */
  function cadrer() {
    if (!sc) return; const W = el.clientWidth, HT = el.clientHeight; if (!W || !HT) return;
    const z = el.querySelector('.pi-rangs.lui').getBoundingClientRect().bottom - el.getBoundingClientRect().top + 2, h = el.querySelector('.pi-rangs.moi').offsetTop - z - 2, { demi, demiz } = sc, c = Math.cos(PENTE), o = sc.oeil; let u = Math.min((W - 10) / (2 * demi) * (1 - demiz * Math.sin(PENTE) / LOIN), h / c / (2 * demiz + .3) * 1.04);
    sc.rendu.setPixelRatio(sc.dpr); sc.rendu.setSize(W, HT); o.position.set(0, c * LOIN, Math.sin(PENTE) * LOIN); o.lookAt(0, 0, 0); o.aspect = W / HT;
    for (let i = 0, d = 0; i < 4; i++) { // la perspective grossit le bas : on mesure, puis on centre et on ajuste
      sc.px = u; o.fov = 2 * Math.atan(HT / 2 / u / LOIN) * 180 / Math.PI; o.setViewOffset(W, HT, 0, d, W, HT); o.updateMatrixWorld();
      const a = ecran(0, .3, -demiz)[1], b = ecran(0, 0, demiz + .06)[1]; if (b - a > h) u *= h / (b - a) * .998; else if (i) { if (Math.abs((a + b) / 2 - z - h / 2) < .5) break; } d += (a + b) / 2 - z - h / 2;
    }
    const a = ecran(0, 0, -demiz)[1], b = ecran(0, 0, demiz)[1]; camps([z, a], [b, z + h]);
    const pa = el.querySelector('.pi-panneau'), bas = ecran(0, .6, demiz - terrain().rangs * PZ)[1] - 12, hp = Math.min(bas - z + 30, Math.max(244, bas - a + 4)); pa.style.top = `${bas - hp}px`; pa.style.height = `${hp}px`; el.style.setProperty('--pi-ban', `${z + h / 2}px`); marquer(pret?.evts.at(-1)); ombrer();
  }
  function ecran(x, y, z) { const v = sc.v.set(x, y, z).project(sc.oeil); return [(v.x + 1) / 2 * el.clientWidth, (1 - v.y) / 2 * el.clientHeight]; }
  function monde(x, y) { const r = el.getBoundingClientRect(), k = sc.rayon; k.setFromCamera({ x: (x - r.left) / r.width * 2 - 1, y: 1 - (y - r.top) / r.height * 2 }, sc.oeil); const o = k.ray.origin, d = k.ray.direction, f = -o.y / d.y; return [o.x + d.x * f, o.z + d.z * f]; }
  /** La case sous un point du pré, ou -1. */
  function caseEn(x, z) { const X = Math.floor(x + t / 2), Y = Math.floor(t / 2 - z / PZ); return X < 0 || Y < 0 || X >= t || Y >= t ? -1 : Y * t + X; }

  // --- Le temps : on ne redessine que si quelque chose bouge ---
  function boucle(h) {
    const s = sc; if (!s) return; s.rid = -1; const dt = borne(h - s.dernier, 1, 50), vrai = h - s.dernier; s.dernier = h;
    for (const a of s.anims) { a.d ??= h; const k = h - a.d; a.f(k, dt); if (a.ms !== undefined && k >= a.ms) { s.anims.delete(a); a.ok?.(); } }
    if (sc !== s) return;
    placer(); if (s.ombre) { s.rendu.shadowMap.needsUpdate = true; s.ombre = false; }
    s.rendu.render(s.scene, s.oeil);
    if (s.anims.size && vrai > 4 && vrai < 120) { s.som += vrai; if (++s.nb >= 40) { const m = s.som / s.nb; s.som = s.nb = 0; s.mou = m > 20 ? s.mou + 1 : 0; if (s.mou > 1 && s.dpr > 1) { s.dpr = Math.max(1, s.dpr - .25); s.mou = 0; s.rendu.setPixelRatio(s.dpr); } } } // téléphone à la peine : moins de points
    s.rid = s.anims.size || s.ombre ? requestAnimationFrame(boucle) : 0;
  }
  function reveiller() { if (sc && !sc.rid) { sc.dernier = performance.now() - 16; sc.rid = requestAnimationFrame(boucle); } }
  const ombrer = () => { if (sc) { sc.ombre = true; reveiller(); } };
  /** f reçoit le temps écoulé, en millisecondes ; elle est toujours appelée une dernière fois à la fin. */
  const anime = (ms, f) => new Promise(ok => { if (!sc) { f(Infinity, 16); return ok(); } if (calme.matches) ms = Math.min(ms, 60); sc.anims.add({ ms, f: (k, dt) => { f(k >= ms ? Infinity : k, dt); sc.ombre = true; }, ok }); reveiller(); });
  const attendre = ms => calme.matches ? pause(ms) : anime(ms, () => {});

  const REPOS = { y: 0, lean: INCL, yaw: 0, flip: 0, roll: 0, s: 1, pied: 1 };
  const neuf = (i, k, r, c, f = r) => ({ i, k, r, c, f, vu: 0, x: cx(c), z: cz(c) + PZ * .34, ...REPOS });
  const auRepos = d => Object.assign(d, { x: cx(d.c), z: cz(d.c) + PZ * .34, ...REPOS });
  function placer() {
    const { m, v, u, q, q2, q3, c } = sc, n = Math.min(jetons.length, sc.n); let e = 0;
    for (let i = 0; i < n; i++) {
      const d = jetons[i]; q.setFromAxisAngle(sc.Y, d.yaw).multiply(q2.setFromAxisAngle(sc.X, -d.lean)).multiply(q3.setFromAxisAngle(sc.Y, d.flip)).multiply(q3.setFromAxisAngle(sc.Z, d.roll)); m.compose(v.set(d.x, d.y + .03, d.z), q, u.setScalar(Math.max(d.s, .001))); sc.corps.setMatrixAt(i, m); sc.faces.setMatrixAt(i, m);
      if (d.vu && !d.k && p?.options.souvenir) sc.yeux.setMatrixAt(e++, m);
      sc.corps.setColorAt(i, c.set(d.k ? '#1d5cb8' : '#cf4415')); sc.pieds.setColorAt(i, c.set('#d39a5c')); const f = faceDe(d); sc.ou.setXY(i, f % 6, 3 - Math.floor(f / 6));
      q.setFromAxisAngle(sc.Y, d.yaw); sc.pieds.setMatrixAt(i, m.compose(v.set(d.x, d.y, d.z), q, u.setScalar(Math.max(d.pied * d.s, .001))));
    }
    for (const g of [sc.corps, sc.pieds, sc.faces]) { g.count = n; g.instanceMatrix.needsUpdate = true; if (g.instanceColor) g.instanceColor.needsUpdate = true; } sc.ou.needsUpdate = true; sc.yeux.count = e; sc.yeux.instanceMatrix.needsUpdate = true;
  }

  // --- Ce qui est posé sur le pré ---
  function poserTout(q) {
    duelEnCours = null; doigt = null; choisir(null); if (sc) { sc.voile.visible = sc.eclair.visible = false; } el.querySelector('.pi-mot').classList.remove('la');
    if (q.place && !q.prets[0]) {
      if (plan?.id !== q.id || plan.l.length !== terrain().rangs * t) {
        const g = garder.lire('revanche-pions', {}), b = g.brouillon, bon = l => Array.isArray(l) && l.length === terrain().rangs * t && Object.entries(terrain().armee).every(([r, n]) => l.filter(x => x === +r).length === n); // le placement en cours survit à un rechargement ; sinon, le dernier que j'ai fait à la main
        touche = !!(b?.id === q.id ? b.touche : bon(g[t])); plan = { id: q.id, l: b?.id === q.id && bon(b.l) ? b.l : bon(g[t]) ? g[t] : placement() }; retenir();
      }
      jetons = plan.l.flatMap((r, c) => r === null ? [] : [neuf(-1 - c, 0, r, c)]);
    } else jetons = [...q.moi.map(a => Object.assign(neuf(a.i, 0, a.r, a.c), { vu: a.vu || 0 })), ...q.lui.map(a => neuf(a.i, 1, a.r ?? null, a.c))];
    ombrer();
  }
  const retenir = () => garder.ecrire('revanche-pions', { ...garder.lire('revanche-pions', {}), brouillon: { ...plan, touche } });
  /** L'écran montre-t-il déjà cet état ? */
  function pareil(q) {
    if (q.place && !q.prets[0]) return plan?.id === q.id && jetons.length === plan.l.filter(r => r !== null).length;
    const a = [...q.moi.map(x => [x.i, x.c, x.r, 0]), ...q.lui.map(x => [x.i, x.c, x.r ?? null, 1])]; return a.length === jetons.length && a.every(([i, c, r, k]) => { const d = jetons.find(d => d.i === i && d.k === k); return d && d.c === c && (q.place || d.f === r); });
  }
  /** Le dernier déplacement de l'autre : d'où, et jusqu'où. */
  function marquer(e) {
    if (!sc) return; const s = sc, oui = !!e && !e.j && e.de !== undefined && !p?.fini; s.depuis.visible = s.vers.visible = s.fil.visible = oui; if (!oui) return ombrer();
    const x0 = cx(e.de), z0 = cz(e.de), x1 = cx(e.a), z1 = cz(e.a), vx = Math.sign(x1 - x0), vz = Math.sign(z1 - z0), a = [x0 + vx * .44, z0 + vz * (PZ / 2 - .06)], b = [x1 - vx * .44, z1 - vz * (PZ / 2 - .06)], l = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
    s.depuis.position.x = x0; s.depuis.position.z = z0; s.vers.position.x = x1; s.vers.position.z = z1; s.fil.position.x = (a[0] + b[0]) / 2; s.fil.position.z = (a[1] + b[1]) / 2; s.fil.scale.set(vx ? Math.max(l, .1) : .16, 1, vx ? .16 : Math.max(l, .1)); ombrer();
  }

  // --- Ce qui vole : fumée, étincelles, confettis ---
  const sonne = (liste, v, x = 0, vitesse = 1) => Plateau.bruit(liste, v, vitesse, x / 9);
  function souffler(x, y, z, n, { sorte = 'fumee', force = 1, tons = ['#f4ecd2', '#e6dcb8'], taille = 1 } = {}) {
    if (!sc || calme.matches) return; const s = sc;
    for (let i = 0; i < n && s.grains.length < 90; i++) { const a = hasard(0, 6.283), v = hasard(.5, 1.5) * force, e = sorte === 'etincelle'; s.grains.push({ e, x, y, z, vx: Math.cos(a) * v * (e ? 3.4 : 1.5), vz: Math.sin(a) * v * (e ? 3.4 : 1.2), vy: e ? hasard(1, 5) * force : hasard(.4, 1.5) * force, r: (e ? hasard(.035, .09) : hasard(.1, .24)) * taille, a: 0, v: e ? hasard(.3, .6) : hasard(.35, .75), c: tons[Math.random() * tons.length | 0] }); }
    if (s.poussent) return; const an = s.poussent = { f: (_, dt) => {
      dt /= 1000; s.grains = s.grains.filter(g => (g.a += dt) < g.v); const nb = [0, 0]; s.q.identity();
      for (const g of s.grains) { const k = Math.exp(-dt * (g.e ? 1.6 : 4)); g.vx *= k; g.vz *= k; g.vy = g.vy * k - (g.e ? 9 * dt : 0); g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; const u = g.a / g.v, i = nb[+g.e]; if (i > 45) continue; nb[+g.e]++; const l = g.e ? s.etincelles : s.poudre; l.setMatrixAt(i, s.m.compose(s.v.set(g.x, g.y, g.z), s.q, s.u.setScalar(Math.max(.001, g.r * (g.e ? 1 - u : (.5 + 1.1 * calage(u)) * (1 - u) ** .6))))); l.setColorAt(i, s.c.set(g.c)); }
      s.poudre.count = nb[0]; s.etincelles.count = nb[1]; for (const l of [s.poudre, s.etincelles]) { l.instanceMatrix.needsUpdate = true; l.instanceColor.needsUpdate = true; }
      if (!s.grains.length) { s.anims.delete(an); s.poussent = null; }
    } }; s.anims.add(an); reveiller();
  }
  function confettis(x, z, k) {
    if (!sc || calme.matches) return; const s = sc, coul = [k ? LUI : MOI, '#ffd23e', '#fff6ec', k ? '#8cc8f7' : '#ffb054'], l = Array.from({ length: 70 }, (_, i) => { const a = hasard(0, 7), v = hasard(1, 4.8); s.papiers.setColorAt(i, s.c.set(coul[i % 4])); return { x, y: 1, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: hasard(5, 11), a: hasard(0, 6), b: hasard(0, 6), w: hasard(4, 11), d: hasard(0, 90) }; }); s.papiers.instanceColor.needsUpdate = true; s.papiers.count = 70;
    const e = new T.Euler(), an = { ms: 2300, ok: () => { s.papiers.count = 0; }, f: (h, dt) => { dt /= 1000; l.forEach((c, i) => { if (h > c.d) { const f = Math.exp(-dt * 1.7); c.vx *= f; c.vz *= f; c.vy = Math.max(-2.6, c.vy - 15 * dt); c.x += c.vx * dt; c.z += c.vz * dt; c.y = Math.max(.07, c.y + c.vy * dt); if (c.y > .08) { c.a += c.w * dt; c.b += c.w * .7 * dt; } } s.papiers.setMatrixAt(i, s.m.compose(s.v.set(c.x, c.y, c.z), s.q.setFromEuler(e.set(c.a, c.b, 0)), s.u.setScalar(h < c.d ? .001 : 1 - borne((h - 1900) / 400, 0, 1)))); }); s.papiers.instanceMatrix.needsUpdate = true; } }; s.anims.add(an); reveiller();
  }

  // --- Les coups ---
  /** Une pièce va vers une case : petits bonds dans l'herbe, un seul élan si je la tenais déjà. */
  async function avancer(d, c, jeton) {
    if (jeton !== passage || !d) return; const de = d.c, tenue = d.y > .1, x0 = d.x, z0 = d.z, y0 = d.y, l0 = d.lean; d.c = c; if (!sc) return; eteindre(); marquer(null);
    const x1 = cx(c), z1 = cz(c) + PZ * .34, loin = Math.abs(c % t - de % t) + Math.abs(Math.floor(c / t) - Math.floor(de / t)), court = Math.hypot(x1 - x0, z1 - z0), bonds = tenue ? 1 : Math.min(loin, 4), ms = tenue ? 130 + Math.min(court, 4) * 55 : 130 + bonds * 120, tape = new Set();
    if (!tenue) sonne(HERBE, .5, x0, 1.1);
    await anime(ms, h => { const u = Math.min(1, h / ms), w = tenue ? calage(u) : doux(u), b = u * bonds; d.x = x0 + (x1 - x0) * w; d.z = z0 + (z1 - z0) * w; d.y = tenue ? y0 * (1 - u * u) + court * .12 * Math.sin(Math.PI * u) : Math.abs(Math.sin(Math.PI * b)) * .42; d.roll = tenue ? 0 : .1 * Math.sin(Math.PI * b * 2) * (1 - u); d.lean = l0 + (INCL - l0) * u; d.s = 1; const i = Math.floor(b); if (i && i < bonds && !tape.has(i)) { tape.add(i); sonne(HERBE, .5, d.x, 1.1); souffler(d.x, .05, d.z, 2, { force: .5, taille: .5, tons: ['#c9dd8a', '#e9e7bd'] }); } });
    if (jeton !== passage) return; auRepos(d); sonne(HERBE, .9, x1, .95); sonne(BOIS, .22, x1, .8); vibrer(d.k ? 7 : 11); souffler(x1, .05, z1, 4, { force: .7, taille: .6, tons: ['#c9dd8a', '#e9e7bd', '#a9c865'] });
    await anime(170, h => { const a = Math.min(h, 170) / 1000; d.s = 1; d.lean = h === Infinity ? INCL : INCL + .22 * Math.exp(-a * 16) * Math.sin(a * 40); });
  }

  /** La place d'un combattant : bien en face, au-dessus du pré, à gauche pour moi, à droite pour l'autre. */
  const GRAND = () => Math.min(3.1, (t - .5) / 2 / (LARG * 1.12));
  function scene(d, c) {
    const s = GRAND(), e = LARG * s * .56, cote = d.k ? 1 : -1, X = borne(cx(c), -t / 2 + 2 * e + .1, t / 2 - 2 * e - .1), Z = borne(cz(c), -t * PZ / 2 + H * s * .5 / Math.cos(0) + .3, t * PZ / 2 - H * s * .5 - .2), k = 5.5 - Z * Math.sin(PENTE); // toujours à la même distance de l'œil, devant le voile
    return { x: X + cote * e, y: k * Math.cos(PENTE) - Math.sin(PENTE) * H * s / 2, z: Z + k * Math.sin(PENTE) + Math.cos(PENTE) * H * s / 2, s, lean: Math.PI / 2 - PENTE, flip: -cote * .2, roll: 0, yaw: 0, pied: 0 };
  }
  const CLES = ['x', 'y', 'z', 's', 'lean', 'flip', 'roll', 'yaw', 'pied'], photo = d => Object.fromEntries(CLES.map(c => [c, d[c]])), entre = (d, a, b, u) => { for (const c of CLES) d[c] = a[c] + (b[c] - a[c]) * u; };
  const duo = d => d.k ? 1 : 0;
  /** Les deux pièces quittent le pré et se font face en grand. */
  async function affronter(A, D, c, jeton) {
    if (jeton !== passage || !A || !D || !sc) return; eteindre(); marquer(null); el.querySelector('.pi-mot').classList.remove('la'); const a = photo(A), b = photo(D), a1 = scene(A, c), b1 = scene(D, c); sc.voile.visible = true; sonne(HERBE, .6, a.x, 1.2); vibrer(8);
    await anime(230, h => { const u = Math.min(1, h / 230), w = elan(u) * .35 + calage(u) * .65; entre(A, a, a1, w); entre(D, b, b1, doux(u)); if (sc) sc.voile.material.opacity = .46 * u; });
  }
  /** Retourne une pièce face à nous, comme une carte. */
  const retourner = (d, r, ms = 190) => { const f0 = d.flip; sonne(CLAC, .55, d.x, 1.15); return anime(ms, h => { const u = Math.min(1, h / ms); if (u >= .5) d.f = r; d.flip = f0 + (u < .5 ? Math.PI * u : Math.PI * (u - 1)); if (d.s > 1.5) d.roll = .06 * Math.sin(Math.PI * u); }); };
  function phrase(e) {
    const moi = e.j, a = e.ra, b = e.rd, ma = moi ? a : b, sa = moi ? b : a;
    if (b === DRAPEAU) return moi ? 'Tu prends son drapeau !' : 'Ton drapeau est pris !';
    if (b === BOMBE) return a === TAUPE ? (moi ? 'Ta Taupe désamorce la bombe' : 'Sa Taupe désamorce ta bombe') : moi ? 'Boum ! Une bombe' : 'Boum ! Ta bombe l’arrête';
    if (a === CHOUETTE && b === haut) return moi ? 'Ta Chouette surprend son Ours !' : 'Sa Chouette surprend ton Ours !';
    if (a === b) return `${a} contre ${a} : les deux tombent`;
    return ma > sa ? `Ton ${ma} bat son ${sa}` : `Son ${sa} bat ton ${ma}`;
  }
  function parler(texte, c, gagne) {
    const m = el.querySelector('.pi-mot'); if (!sc) return; m.textContent = texte; m.dataset.g = gagne; const s = GRAND(), A = scene({ k: 0 }, c), y = ecran(0, A.y + Math.sin(PENTE) * H * s, A.z - Math.cos(PENTE) * H * s)[1] - 14, l = m.offsetWidth / 2 + 8; // au-dessus des deux pièces
    m.style.transform = `translate(${borne(ecran((A.x + scene({ k: 1 }, c).x) / 2, A.y, A.z)[0], l, el.clientWidth - l)}px,${Math.max(y, el.querySelector('.pi-rangs.lui').offsetTop + 44)}px) translate(-50%,-100%)`; m.classList.remove('la'); void m.offsetWidth; m.classList.add('la'); clearTimeout(m.t); m.t = setTimeout(() => m.classList.remove('la'), 2300);
  }
  /** Le combat : on découvre la pièce cachée, les deux se cognent, celle qui perd est projetée, l'autre se pose. */
  async function trancher(e, jeton) {
    if (jeton !== passage) return; const A = jetons.find(d => d.i === e.i), D = jetons.find(d => d.i === e.k); duelEnCours = null; if (!A || !D || !sc) return;
    const s = sc, cache = [A, D].filter(d => d.k && d.f === null), bombe = e.rd === BOMBE, prise = e.rd === DRAPEAU, x0 = (A.x + D.x) / 2, cote = A.k ? 1 : -1; A.r = e.ra; D.r = e.rd; for (const d of [A, D]) if (!d.k) d.vu = 1;
    await Promise.all(cache.map(d => retourner(d, d.r))); if (jeton !== passage) return; const gagne = e.v === '' ? '' : (e.v === 'a') === e.j ? 'moi' : 'autre'; parler(phrase(e), e.a, gagne);
    await attendre(cache.length ? 110 : 60); if (jeton !== passage) return;
    const a = photo(A), b = photo(D), fixe = bombe || prise;
    await anime(130, h => { const u = Math.min(1, h / 130), w = u < .45 ? -.3 * Math.sin(Math.PI * u / .9) : -.3 + 1.3 * ((u - .45) / .55) ** 2; A.x = a.x - cote * w * .42; A.roll = a.roll + cote * .22 * w; if (!fixe) { D.x = b.x + cote * w * .42; D.roll = b.roll - cote * .22 * w; } });
    if (jeton !== passage) return; const yc = A.y + 1.5, zc = A.z - .9, perdants = [e.v !== 'a' && A, e.v !== 'd' && e.v !== 'b' && D].filter(Boolean), reste = [A, D].filter(d => !perdants.includes(d)), coupBombe = bombe && e.ra !== TAUPE;
    if (coupBombe) { sonne(BOUM, 1, x0, 1.15); vibrer([50, 30, 70]); souffler(D.x, yc, zc, 26, { force: 2.3, taille: 3.4, tons: ['#5b5049', '#857463', '#ffb547', '#ff8436', '#f2dcae', '#6d6056'] }); souffler(D.x, yc, zc, 26, { sorte: 'etincelle', force: 1.7, taille: 1.6, tons: ['#ffd23e', '#ff7a2b', '#fff6d8'] }); s.eclair.visible = true; const ex = D.x; anime(230, h => { const u = Math.min(1, h / 230); s.eclair.position.set(ex, yc, zc); s.eclair.scale.setScalar(1 + 2.6 * calage(u)); s.eclair.material.opacity = .95 * (1 - u); s.eclair.visible = u < 1; }); secouer(e.a); }
    else if (prise) { sonne(CLAC, 1, x0, .9); vibrer([30, 40, 30]); souffler(x0, yc, zc, 20, { sorte: 'etincelle', force: 1.3, taille: 1.4, tons: ['#ffd23e', '#fff6d8'] }); }
    else if (bombe) { sonne(CLAC, 1, x0, 1.5); sonne(CHUTE, .5, x0, 1.4); vibrer([10, 30, 10]); souffler(D.x, yc, zc, 12, { force: 1.2, taille: 1.5 }); }
    else { sonne(CHOC, 1, x0, 1); sonne(BOIS, .9, x0, .85); vibrer(gagne === 'moi' ? 28 : [18, 30, 30]); souffler(x0, yc, zc, 18, { sorte: 'etincelle', force: 1.2, taille: 1.3, tons: ['#ffd23e', '#fff6d8', '#ffb054'] }); souffler(x0, yc - .4, zc, 7, { force: 1.4, taille: 1.3 }); }
    for (const d of perdants) d.mort = true; compter(e); // la pièce tombée s'efface aussi des bandeaux
    const av = perdants.map(photo), vent = coupBombe ? 1.5 : 1, tombe = anime(340, h => { const u = Math.min(1, h / 340); perdants.forEach((d, i) => { const o = av[i], q = d.k ? 1 : -1; d.x = o.x + q * 1.9 * vent * calage(u); d.y = o.y + 1.5 * vent * u - 4.2 * u * u; d.roll = o.roll - q * 2.1 * vent * u; d.lean = o.lean - .5 * u; d.s = o.s * (1 - .55 * u) * (u > .8 ? Math.max(0, (1 - u) / .2) : 1); }); });
    const pose = Promise.all(reste.map(async d => { const o = photo(d); await anime(150, h => { const u = Math.min(1, h / 150); d.s = o.s * (1 + .09 * Math.sin(Math.PI * u)); d.roll = o.roll * (1 - u); }); if (jeton !== passage) return; if (d === A) d.c = e.a; const a1 = photo(d), b1 = { x: cx(d.c), z: cz(d.c) + PZ * .34, ...REPOS }; await anime(230, h => { const u = Math.min(1, h / 230); entre(d, a1, b1, doux(u)); d.pied = u; if (u > .6 && d.k && !p?.options.souvenir && !prise) d.f = null; if (sc) sc.voile.material.opacity = Math.min(sc.voile.material.opacity, .46 * (1 - u)); }); if (jeton !== passage) return; auRepos(d); sonne(CHUTE, .4, d.x, 1.3); souffler(d.x, .05, d.z, 5, { force: .8, taille: .7, tons: ['#c9dd8a', '#e9e7bd'] }); }));
    setTimeout(() => sonne(CHUTE, .7, x0, .95), 230); if (!reste.length) anime(340, h => { if (sc) sc.voile.material.opacity = .46 * (1 - Math.min(1, h / 340)); });
    await Promise.all([tombe, pose]); if (jeton !== passage) return; s.voile.visible = false; jetons = jetons.filter(d => !d.mort); ombrer();
  }
  /** Le souffle d'une bombe fait sursauter les pièces voisines. */
  function secouer(c) { const X = cx(c), Z = cz(c), l = jetons.filter(d => d.s === 1 && Math.hypot(d.x - X, d.z - Z) < 3.4).map(d => ({ d, r: Math.hypot(d.x - X, d.z - Z) })); anime(420, h => { for (const { d, r } of l) { const u = borne((h - r * 40) / 240, 0, 1); d.y = Math.sin(Math.PI * u) * .34 * (1 - r / 4); d.roll = .14 * Math.sin(Math.PI * 2 * u) * (1 - r / 4); } }); }
  /** La fin : toutes les pièces d'en face se retournent, en vague, et le gagnant fête ça. */
  async function finale(e, jeton) {
    if (jeton !== passage || !sc) return; const q = p, k = e.g === 'autre' ? 1 : 0, [x, z] = e.a === undefined ? [0, 0] : [cx(e.a), cz(e.a)]; eteindre(); marquer(null); direTexte(q);
    if (e.g !== 'nul') { Sons.jouer(e.g === 'moi' ? 'strike' : 'passe'); vibrer(e.g === 'moi' ? [20, 60, 20, 60, 40] : 20); confettis(x, z, k); }
    await attendre(350); if (jeton !== passage) return; const l = jetons.filter(d => d.k && d.f === null).map(d => ({ d, r: Math.hypot(d.x - x, d.z - z), o: q.lui.find(a => a.i === d.i) })).filter(a => a.o).sort((a, b) => a.r - b.r);
    await Promise.all(l.map(async ({ d, o }, i) => { await attendre(i * 65); if (jeton === passage) await retourner(d, o.r, 260); if (jeton === passage) auRepos(d); })); if (jeton !== passage) return;
    await anime(520, h => { jetons.forEach((d, i) => { if (d.k === k && e.g !== 'nul') { const u = borne((h - i * 16) / 260, 0, 1); d.y = Math.sin(Math.PI * u) * .4; } }); }); if (jeton === passage) await attendre(1500); // le temps de regarder
  }
  async function joue(e, jeton) {
    if (e.t === 'debut') return arrivee(jeton);
    const d = jetons.find(d => d.i === e.i); if (e.t === 'pas') { await avancer(d, e.a, jeton); if (d?.k && d.f === null && Math.abs(e.a % t - e.de % t) + Math.abs(Math.floor(e.a / t) - Math.floor(e.de / t)) > 1 && p?.options.souvenir && jeton === passage) { await retourner(d, LIEVRE, 220); if (jeton === passage) auRepos(d); } }
    else { await affronter(d, jetons.find(d => d.i === e.k), e.a, jeton); await trancher(e, jeton); }
    if (e.g) await finale(e, jeton);
  }
  /** Les deux armées sont prêtes : celle d'en face arrive, de dos. */
  async function arrivee(jeton) {
    if (jeton !== passage || !p) return; const q = p, l = q.lui.map(a => neuf(a.i, 1, null, a.c)); jetons = [...q.moi.map(a => neuf(a.i, 0, a.r, a.c)), ...l]; for (const d of l) d.s = 0; if (!sc) return; sonne(MELE, .5, 0, 1); el.querySelector('.pi-panneau').hidden = true;
    await anime(760, h => l.forEach((d, i) => { const u = borne((h - 30 * i) / 300, 0, 1); d.s = u ? .4 + .6 * elan(u) : 0; d.y = (1 - calage(u)) * 1.6; })); if (jeton !== passage) return; l.forEach(auRepos); sonne(CHUTE, .5, 0, 1.2); vibrer(15); banniere(q.evts.find(e => e.t === 'debut')?.j ? 'Tu commences' : `${S.autre} commence`);
  }

  /** Les coups s'enchaînent dans l'ordre ; les textes changent quand le coup est joué. */
  function maj(q) {
    if (!q || !el) return;
    const neuve = manche !== q.id, n = q.evts.at(-1)?.n ?? 0; sonnera = !!q.tour && !q.place && (sonnera || !!p && !p.tour); p = q;
    if (neuve) {
      const avant = manche; manche = q.id; passage++; suite = Promise.resolve(); doigt = null; mienne = 0; duelEnCours = null; clearTimeout(tInfo); info = ''; const autre = q.t !== t; regler(q);
      if (!avant || !sc) { vu = n; poserTout(q); return finir(q); }
      vu = 0; majFin(el, q); const jeton = passage; el.querySelector('.pi-mot').classList.remove('la');
      if (autre) { jetons = []; sc.toile.style.visibility = 'hidden'; pret = null; suite = ouvrir().then(() => { if (jeton === passage) poserTout(q); }); } else suite = suite.then(() => rassembler(q, jeton));
    }
    const jeton = passage; let neufs = q.evts.filter(e => e.n > vu); const mien = !attente && mienne && q.evts.find(e => e.n === mienne);
    if (!attente && mienne) { mienne = 0; if (!mien) suite = suite.then(() => { if (jeton === passage) poserTout(p); }); else { if (mien.t === 'duel') suite = suite.then(() => trancher(mien, jeton)); if (mien.g) suite = suite.then(() => finale(mien, jeton)); } }
    if (!attente) vu = n;
    if (neufs.length > 3) neufs = []; // de retour après une absence : on montre le pré tel qu'il est
    for (const e of neufs) suite = suite.then(() => joue(e, jeton));
    suite = suite.then(() => { if (jeton === passage && p === q) finir(q, true); }).catch(err => { console.error(err); if (jeton === passage && p) { poserTout(p); finir(p); } });
    const montre = pret && !neuve ? pret : q; majEntete(el, montre, sousTitre(montre)); // ni le score ni le compte des pièces ne trahissent un combat avant qu'il soit joué
  }
  const sousTitre = q => q.place ? q.prets[1] ? 'Armée en place' : 'Place son armée' : `${q.lui.length} pièces debout`;
  /** La revanche : le pré se vide et mes pièces reviennent dans mes rangées. */
  async function rassembler(q, jeton) { if (jeton !== passage) return; const l = jetons, a = l.map(photo); eteindre(); marquer(null); if (l.length && sc) await anime(260, h => { const u = Math.min(1, h / 260); l.forEach((d, i) => { d.s = a[i].s * (1 - u); d.y = a[i].y + u * .6; }); }); if (jeton !== passage) return; poserTout(q); await entrer(jeton); }
  async function entrer(jeton) { if (!sc) return; const l = [...jetons]; sonne(MELE, .5); l.forEach(d => { d.s = 0; }); await anime(560, h => l.forEach((d, i) => { const u = borne((h - 22 * i) / 260, 0, 1); d.s = u ? .4 + .6 * elan(u) : 0; })); if (jeton === passage) l.forEach(auRepos); }

  // --- Les textes ---
  function conseil(q) {
    const e = q.evts.at(-1);
    if (q.fini) return e?.fin === 'drapeau' ? q.fini === 'moi' ? 'Tu as pris son drapeau' : 'Ton drapeau est pris' : e?.fin === 'bloque' ? q.fini === 'nul' ? 'Plus personne ne peut bouger' : q.fini === 'moi' ? `${S.autre} n’a plus de pièce à bouger` : 'Tu n’as plus de pièce à bouger' : q.fini === 'nul' ? '50 coups sans combat, autant de pièces' : `50 coups sans combat : ${q.fini === 'moi' ? 'tu as' : `${S.autre} a`} le plus de pièces`;
    if (duelEnCours) return 'Qui se cache là ?';
    if (info) return info;
    if (q.place) return `On attend que ${S.autre} place son armée`;
    if (q.calme <= 14) return `Encore ${q.calme} coup${q.calme > 1 ? 's' : ''} sans combat, puis on compte les pièces`;
    return q.tour ? 'Touche une de tes pièces' : S.present ? 'Réfléchit à son coup' : 'Hors ligne, la partie attend';
  }
  function direTexte(q) {
    const moi = q.place && !q.prets[0]; el.querySelector('.pi-barre').hidden = !moi; el.querySelector('.pi-texte').hidden = moi; poserTexte(el.querySelector('.etat b'), duelEnCours ? 'Combat !' : q.fini ? 'Manche finie' : q.place ? 'C’est prêt' : q.tour ? 'À toi' : S.autre); poserTexte(el.querySelector('.etat small'), conseil(q));
    const e = el.querySelector('.etat'); e.classList.toggle('tien', !!q.tour && !q.place); e.classList.toggle('sien', !q.tour && !q.fini && !q.place);
  }
  function informer(texte, ms = 3200) { clearTimeout(tInfo); info = texte; if (pret) direTexte(pret); if (ms && texte) tInfo = setTimeout(() => { info = ''; if (pret && el) direTexte(pret); }, ms); }
  const POUVOIRS = { 1: 'bat l’Ours si c’est elle qui attaque', 2: 'court tout droit, aussi loin que tu veux', 3: 'la seule à désamorcer les bombes', 20: 'fait tomber qui la touche, sauf la Taupe', 0: 'à protéger : s’il est pris, c’est perdu' };
  const fiche = (d, r = d.r) => r === null ? 'Pièce cachée : seul un combat la dévoile' : `${maj1(le(r))}${r > 0 && r < 20 ? `, ${r}` : ''} : ${POUVOIRS[r] || (r === haut ? 'le plus fort, gare à la Chouette' : `bat tout jusqu’au ${r - 1}`)}`;
  /** Le panneau du placement : qui sait faire quoi. */
  function panneau(q) {
    const e = el.querySelector('.pi-panneau'), oui = !!q.place && !q.prets[0]; e.hidden = !oui; if (!oui || !atelier || e.dataset.t === `${t}`) return; e.dataset.t = t; const im = r => `<img alt="" src="${atelier.mini[perso(r)]}">`;
    e.innerHTML = `<h2>Place ton armée</h2><p>Glisse une pièce sur une autre pour échanger.</p><ul><li>${im(haut)}<b>${haut}</b><span>Le plus grand numéro gagne</span></li>${[[1, `bat l’Ours en l’attaquant`], [2, 'court tout droit, sans limite'], [3, 'désamorce les bombes']].map(([r, x]) => `<li>${im(r)}<b>${r}</b><span>${maj1(nom(r)[1])} : ${x}</span></li>`).join('')}<li>${im(20)}${im(0)}<span>Bombe et drapeau : immobiles</span></li></ul>`;
  }
  /** Les deux bandeaux : ce qu'il reste à chacun, rang par rang. « e » est un combat qui vient d'avoir lieu. */
  let pris = [[], []];
  function compter(e) { if (!e) return; const [a, b] = e.j ? [0, 1] : [1, 0]; if (e.v !== 'a') pris[a].push(e.ra); if (e.v !== 'b') pris[b].push(e.rd); rangs(true); }
  function rangs(vif) {
    const cles = Object.keys(terrain().armee).map(Number).filter(r => r).sort((a, b) => a === 20 ? 1 : b === 20 ? -1 : b - a);
    for (const k of [0, 1]) {
      const e = el.querySelector(`.pi-rangs.${k ? 'lui' : 'moi'}`), montre = !!p && !p.place && !!atelier; e.classList.toggle('la', montre); if (!montre) continue;
      if (e.dataset.t !== `${t}`) { e.dataset.t = t; e.classList.toggle('dix', cles.length > 9); e.innerHTML = cles.map(r => `<span data-r="${r}"><img alt="${esc(nom(r)[1])}" src="${atelier.mini[perso(r)]}"><b>${r < 20 ? r : ''}</b><i></i></span>`).join(''); }
      for (const s of e.children) { const r = +s.dataset.r, n = terrain().armee[r] - pris[k].filter(x => x === r).length; if (vif && s.dataset.n !== `${n}`) { s.classList.remove('bat'); void s.offsetWidth; s.classList.add('bat'); } s.dataset.n = n; poserTexte(s.children[2], n > 1 ? `×${n}` : ''); s.classList.toggle('epuise', !n); }
    }
  }
  function finir(q, son) {
    if (!pareil(q)) poserTout(q); // le serveur a toujours raison
    pret = q; pris = q.pris.map(l => [...l]); for (const d of jetons) if (!d.k) d.vu = q.moi.find(a => a.i === d.i)?.vu || 0;
    majEntete(el, q, sousTitre(q)); if (q.fini) info = ''; direTexte(q); panneau(q); rangs(); marquer(q.place ? null : q.evts.at(-1)); eclairer();
    if (sonnera && son) { sonnera = false; if (!document.hidden) { vibrer(20); Sons.jouer('tour'); } }
    majFin(el, q);
  }

  // --- Mon tour ---
  const jouable = () => sc && p && p === pret && !p.place && p.tour && !attente && !p.fini;
  const placable = () => sc && p && p === pret && p.place && !p.prets[0] && !attente;
  function eteindre() { permis = []; choix = null; if (sc) { sc.permis.forEach(g => { g.visible = false; }); sc.libres.count = 0; } }
  /** Une lueur discrète sous chaque pièce qui peut bouger. */
  function eclairer() {
    if (!sc) return; const l = jouable() ? jetons.filter(d => !d.k && coups(d).length) : [], neuves = sc.libres.count === 0 && l.length; sc.libres.count = l.length; sc.q.identity();
    const poser = u => { if (!sc) return; sc.q.identity(); l.forEach((d, i) => sc.libres.setMatrixAt(i, sc.m.compose(sc.v.set(cx(d.c), 0, cz(d.c)), sc.q, sc.u.set(u, 1, u)))); sc.libres.instanceMatrix.needsUpdate = true; }; if (neuves) anime(240, h => poser(.5 + .5 * calage(Math.min(1, h / 240)))); else { poser(1); ombrer(); }
  }
  function choisir(d) {
    if (choix && choix !== d && choix.y < .5 && !doigt?.glisse) { const o = choix, y = o.y; if (!o.mort && o !== duelEnCours?.A) anime(120, h => { if (choix !== o) o.y = y * (1 - Math.min(1, h / 120)); }); }
    choix = d; permis = d && jouable() ? coups(d) : []; if (!sc) return;
    sc.permis.forEach((g, i) => { g.visible = i < permis.length; if (!g.visible) return; const c = permis[i], ennemi = !!en(c); g.position.set(cx(c), 0, cz(c)); g.children[0].material.color.set(ennemi ? '#ff5a30' : '#fff7c9'); g.children[0].material.opacity = ennemi ? .62 : .5; g.children[1].material.color.set(ennemi ? '#d92e08' : '#fffbe0'); g.children[2].visible = !ennemi; });
    if (d) { const y = d.y; anime(150, h => { if (choix === d && !doigt?.glisse) d.y = y + (.36 - y) * calage(Math.min(1, h / 150)); const u = .6 + .4 * calage(Math.min(1, h / 150)); sc?.permis.forEach(g => g.scale.set(u, 1, u)); }); } else ombrer();
  }
  function viser(c) { if (!sc) return; sc.permis.forEach((g, i) => { if (!g.visible) return; const oui = permis[i] === c, ennemi = !!en(permis[i]); g.children[0].material.opacity = oui ? .95 : ennemi ? .62 : .5; g.scale.setScalar(oui ? 1.07 : 1); }); ombrer(); }

  // --- Le doigt : toucher une pièce puis une case, ou glisser la pièce jusqu'à la case ---
  function appui(e) {
    if (!sc || doigt || e.button || !p || p !== pret || e.target.closest('button,a,.reactions,.fin,.entete,.pi-panneau')) return;
    const [x, z] = monde(e.clientX, e.clientY), c = caseEn(x, z), d = c >= 0 ? en(c) : null; doigt = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x, z, c, d, avant: choix }; try { el.setPointerCapture(e.pointerId); } catch {}
    if (jouable() && choix && permis.includes(c)) { doigt.but = c; viser(c); vibrer(VIBRE); return; }
    if (d && !d.k && (jouable() && coups(d).length || placable())) { if (placable() && choix && choix !== d) { doigt.but = c; cible(c); vibrer(VIBRE); return; } doigt.prise = true; if (choix !== d) { choisir(d); sonne(HERBE, .35, d.x, 1.3); vibrer(8); } if (!placable()) informer(fiche(d), 0); else cible(-1); }
    else if (placable() && choix && c >= 0 && c < terrain().rangs * t) { doigt.but = c; cible(c); vibrer(VIBRE); }
  }
  function cible(c) { if (!sc) return; sc.permis.forEach((g, i) => { g.visible = !i && c >= 0; }); if (c >= 0) { const g = sc.permis[0]; g.position.set(cx(c), 0, cz(c)); g.scale.setScalar(1.04); g.children[0].material.color.set('#fff7c9'); g.children[0].material.opacity = .8; g.children[1].material.color.set('#fffbe0'); g.children[2].visible = false; } ombrer(); }
  function bouge(e) {
    const d = doigt; if (e.pointerId !== d?.id || !sc || !p) return; const l = Math.hypot(e.clientX - d.x0, e.clientY - d.y0);
    if (d.prise && !d.glisse && l > 9) { if (!jouable() && !placable()) return lache(e); d.glisse = true; porter(); }
    if (!d.glisse) { if (d.but !== undefined && l > sc.px * .7) { if (placable()) cible(-1); else viser(-1); d.but = undefined; } return; }
    const [x1, z1] = monde(e.clientX, e.clientY), x = cx(d.d.c) + x1 - d.x, z = cz(d.d.c) + z1 - d.z; d.bx = borne(x, -t / 2, t / 2); d.bz = borne(z + PZ * .34, -t * PZ / 2, t * PZ / 2 + .5); // la pièce fait le même chemin que le doigt
    let c = -1; if (placable()) { c = caseEn(x, z); if (c >= terrain().rangs * t || c === d.d.c) c = -1; if (c !== d.vise) { d.vise = c; cible(c); vibrer(VIBRE); } return; }
    let m = .8; for (const q of permis) { const k = Math.max(Math.abs(x - cx(q)), Math.abs(z - cz(q)) / PZ); if (k < m) { m = k; c = q; } } if (caseEn(x, z) === d.d.c) c = -1; if (c !== d.vise) { d.vise = c; viser(c); vibrer(VIBRE); }
  }
  function porter() { // la pièce, soulevée, suit le doigt
    if (!sc || sc.porte) return; const a = sc.porte = { f: (_, dt) => { const o = doigt, d = o?.d; if (!o?.glisse) { sc.anims.delete(a); sc.porte = null; return; } const v = 1 - Math.exp(-dt / 26), x = d.x; d.x += ((o.bx ?? d.x) - d.x) * v; d.z += ((o.bz ?? d.z) - d.z) * v; d.y += (.8 - d.y) * v; d.s += (1.16 - d.s) * v; d.roll += (borne((d.x - x) * -1.2, -.22, .22) - d.roll) * v; sc.ombre = true; } }; sc.anims.add(a); reveiller();
  }
  function reposer(d, son = true) { const a = photo(d), b = { x: cx(d.c), z: cz(d.c) + PZ * .34, ...REPOS, y: choix === d ? .36 : 0 }; return anime(190, h => { if (d.mort || doigt?.glisse && doigt.d === d) return; entre(d, a, b, doux(Math.min(1, h / 190))); if (h === Infinity && son) sonne(HERBE, .5, d.x); }); }
  function leve(e) { // « bouge » d'abord : un geste très vif peut arriver ici d'un seul coup
    const o = doigt; if (e.pointerId !== o?.id) return; bouge(e); if (doigt !== o) return; doigt = null; if (!sc || !p) return; const l = Math.hypot(e.clientX - o.x0, e.clientY - o.y0);
    if (placable()) {
      if (o.glisse) { const d = o.d; choisir(null); cible(-1); if (o.vise >= 0) return echanger(d, o.vise); return void reposer(d); }
      if (o.but !== undefined && choix) { const d = choix; choisir(null); cible(-1); return echanger(d, o.but); }
      if (o.prise && o.avant === o.d || !o.prise && choix) { choisir(null); cible(-1); } return;
    }
    if (o.glisse) { if (o.vise >= 0 && jouable() && permis.includes(o.vise)) return envoyer(o.d, o.vise); viser(-1); return void reposer(o.d); }
    if (o.but !== undefined) { if (jouable() && choix && permis.includes(o.but)) envoyer(choix, o.but); return; }
    if (o.prise) { if (o.avant === o.d) { choisir(null); informer('', 0); } return; }
    if (l > 14) return; if (choix) { choisir(null); informer('', 0); }
    if (o.d && !p.place) { informer(fiche(o.d, o.d.k ? o.d.f : o.d.r)); if (jouable() && !o.d.k) { const d = o.d; vibrer([8, 30, 8]); anime(260, h => { d.roll = h === Infinity ? 0 : .12 * Math.sin(h / 24) * (1 - h / 260); }); } }
  }
  function lache(e) { const o = doigt; if (!o || e.pointerId !== o.id) return; doigt = null; if (!sc || !p) return; if (o.glisse) reposer(o.d); if (placable()) { choisir(null); cible(-1); } else viser(-1); }

  /** Deux pièces changent de place, ou une seule si la case est vide. */
  function echanger(d, c) {
    const a = d.c, o = jetons.find(x => x.c === c && x !== d); if (a === c) return void reposer(d); d.c = c; if (o) o.c = a; touche = true; plan.l = Array.from({ length: plan.l.length }, (_, i) => jetons.find(x => x.c === i)?.r ?? null); retenir(); vibrer(11); sonne(HERBE, .8, cx(c)); vers([d, ...o ? [o] : []], .5);
  }
  function vers(l, h0) { const a = l.map(photo), jeton = passage; anime(260, h => { if (jeton !== passage) return; const u = Math.min(1, h / 260), w = doux(u); l.forEach((d, i) => { if (doigt?.glisse && doigt.d === d) return; entre(d, a[i], { x: cx(d.c), z: cz(d.c) + PZ * .34, ...REPOS }, w); d.y += Math.sin(Math.PI * u) * h0 * (i ? 1.3 : .5); }); if (h === Infinity) sonne(HERBE, .6, 0); }); }
  function melanger() {
    if (!placable()) return; doigt = null; choisir(null); cible(-1); const l = placement(), libres = [...jetons]; touche = false; plan.l = l; retenir(); // chaque pièce rejoint une place de son rang
    l.forEach((r, c) => { if (r === null) return; const i = libres.findIndex(d => d.r === r); libres[i].c = c; libres.splice(i, 1); }); sonne(MELE, .8); vibrer([6, 30, 6, 30, 6]); vers(jetons, .9);
  }
  function direPret() {
    if (!placable()) return; choisir(null); cible(-1); const l = plan.l; if (touche) garder.ecrire('revanche-pions', { ...garder.lire('revanche-pions', {}), [t]: l }); sonne(CHUTE, .6, 0, 1.2); vibrer(18);
    jouer('pions', { t: 'pret', v: l }, q => { q.prets[0] = true; q.tour = false; q.moi = l.flatMap((r, c) => r === null ? [] : [{ i: 0, c, r }]); });
  }
  /** Mon coup part à l'écran sans attendre le serveur ; pour un combat, les deux pièces sont déjà face à face quand la réponse arrive. */
  function envoyer(d, c) {
    const jeton = passage, o = en(c); informer('', 0); eteindre(); mienne = ++vu; if (o) { duelEnCours = { A: d, D: o }; suite = suite.then(() => affronter(d, o, c, jeton)); } else suite = suite.then(() => avancer(d, c, jeton));
    jouer('pions', { t: 'pas', i: d.i, v: c }, q => { q.tour = false; if (!o) { q.moi.find(a => a.i === d.i).c = c; q.evts.push({ n: vu, j: true, t: 'pas', i: d.i, de: d.c, a: c }); } });
  }
  return { monter, maj, demonter, precharger, couleur: () => FOND, get essai() { return { ecran, sc, jetons, choix, permis, coups, cx, cz, pret, plan, GRAND, PZ }; } };
})();
