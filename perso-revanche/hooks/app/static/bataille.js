'use strict';
JEUX.bataille = (() => {
  const LETTRES = 'ABCDEFGHIJ', NOMS_B = ['Porte-avions', 'Croiseur', 'Sous-marin', 'Frégate', 'Vedette'], TAILLES = [5, 4, 3, 3, 2];
  const cases = b => Array.from({ length: b.n }, (_, i) => b.p + i * (b.v ? 10 : 1));
  const nomCase = c => LETTRES[c % 10] + (Math.floor(c / 10) + 1);
  const SON = { canon: ['canon-1-917304e5', 'canon-2-7cecf5e9'], explosion: ['explosion-1-bbd1359f', 'explosion-2-de686f08', 'explosion-3-1ef22cc1'], gerbe: ['gerbe-1-ef30c99c', 'gerbe-2-10819f0a', 'gerbe-3-fcfaab03'], bulles: ['bulles-ab6ad767'], clapot: ['clapot-221783c8'] };
  const fichier = f => `mer-${f}.m4a`;
  // Les deux mers sont toujours à l'écran : celle d'en face en grand, la mienne en petit dessous. L'œil, presque à la verticale, ne bouge pas.
  const PHI = 1.22, CHAMP = 20 * Math.PI / 180;
  let el, zone, mer, p = null, manche = null, vu = 0, suite = Promise.resolve(), file = 0, passage = 0, flotte = null, vise = null, tenu = null, enVol = null, T3 = null, sc = null, W = 0, H = 0, taille = '', neuf = '';
  const borne = (v, a, b) => Math.max(a, Math.min(b, v)), doux = k => k * k * (3 - 2 * k), mel = (a, b, k) => a + (b - a) * k, hasard2 = (a, b) => a + Math.random() * (b - a);
  let charge = null;
  const charger = () => charge ??= import('/lib/three-0.188.0.js').then(m => { T3 = m; }).catch(e => { charge = null; throw e; });
  const precharger = () => { charger().catch(() => {}); Sons.preparer(Object.values(SON).flat().map(fichier)); };
  let dernierSon = '';
  function son(quoi, o = {}, secours) {
    const l = SON[quoi], f = l.length > 1 ? l.filter(x => x !== dernierSon)[Math.floor(Math.random() * (l.length - (l.includes(dernierSon) ? 1 : 0)))] : l[0]; dernierSon = f;
    if (!Sons.echantillon(fichier(f), { ...o, vol: (o.vol ?? 1) * hasard2(.9, 1.05), vitesse: (o.vitesse ?? 1) * hasard2(.95, 1.05) }) && secours) Sons.jouer(secours);
  }

  function auHasard() {
    const prises = new Set();
    return TAILLES.map(n => { for (;;) { const v = Math.random() < .5, a = Math.floor(Math.random() * 10), z = Math.floor(Math.random() * (11 - n)), b = { n, v, p: v ? z * 10 + a : a * 10 + z }, cs = cases(b); if (cs.some(c => prises.has(c))) continue; cs.forEach(c => prises.add(c)); return b; } });
  }
  const occupees = k => new Set(flotte.flatMap((o, i) => i === k ? [] : cases(o)));
  const libre = (b, k) => { const x = b.p % 10, y = Math.floor(b.p / 10), autres = occupees(k); return (b.v ? y : x) + b.n <= 10 && cases(b).every(c => !autres.has(c)); };
  const memoriser = () => { try { sessionStorage.flotte = JSON.stringify({ id: manche, flotte }); } catch {} };

  // --- La page ---
  /** La silhouette d'un bateau vu du ciel, pour la liste à couler. */
  const silhouette = n => { const L = n * 12; return `<svg aria-hidden="true" viewBox="0 0 ${L} 12" width="${L * .92}" height="11"><path d="M1.500 2h${L - 11}q6 .5 8 4-2 3.500-8 4H1.500Q.3 6 1.500 2z"/>${Array.from({ length: n }, (_, i) => `<circle cx="${i * 12 + 6}" cy="6" r="1.700"/>`).join('')}</svg>`; };
  function monter(e, partie) {
    el = e; manche = null; p = null; vise = tenu = enVol = null; file = 0; taille = neuf = ''; suite = Promise.resolve();
    const jeton = ++passage;
    vu = partie.evts.at(-1)?.n ?? 0;
    el.innerHTML = `<div class="zone"><p class="attend">La mer se lève…</p></div><div class="tete">${entete()}<div class="etat" aria-live="polite"><b></b><small></small></div></div>
<div class="cadre"></div><div class="bas"><div class="mini" role="img" aria-label="Ta flotte"></div><div class="coques"><b>À couler</b>${NOMS_B.map((n, i) => `<span>${silhouette(TAILLES[i])}<i>${n}</i></span>`).join('')}</div><button class="melanger">${ic('melanger')}Mélanger</button><button class="feu"></button></div>
<div class="mer" tabindex="0" role="application"></div><p class="bulle autre"></p><p class="bulle moi"></p><p class="banniere"></p>${reactions()}${fin()}`;
    zone = el.querySelector('.zone'); mer = el.querySelector('.mer');
    el.onclick = clic; mer.onpointerdown = appui; mer.onpointermove = bouge; mer.onpointerup = lache; mer.onpointercancel = lacheTout; mer.onkeydown = clavier;
    addEventListener('resize', redim); document.addEventListener('visibilitychange', reveiller);
    Sons.preparer(Object.values(SON).flat().map(fichier));
    charger().then(() => document.fonts.load('800 40px SG', 'ABJ0123456789').catch(() => {})).then(() => pause(30)).then(() => {
      if (jeton !== passage) return;
      batir(); disposer(p); cuire(); chauffer(); dessiner(); zone.querySelector('.attend').remove(); finir(p); dessinerVise();
    }).catch(e => { if (jeton !== passage) return; console.warn(e); const a = zone.querySelector('.attend'); if (a) a.textContent = navigator.onLine ? 'Ce téléphone n’arrive pas à afficher la mer.' : 'Pas de connexion. Reviens dans un instant.'; });
  }
  const redim = () => { taille = ''; if (p) mesures(); };
  function demonter() {
    passage++; removeEventListener('resize', redim); document.removeEventListener('visibilitychange', reveiller);
    el.onclick = null; p = null; tenu = null;
    if (!sc) return;
    cancelAnimationFrame(sc.rid); clearTimeout(sc.nuit); const s = sc; sc = null;
    s.scene.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
    for (const l of [s.geos.moi, s.geos.sien]) for (const g of l) if (g) { g.corps.dispose(); g.ecume.dispose(); g.halo.dispose(); }
    [...s.images, s.cuve, s.flot, s.masque, s.plan, s.planche, s.ciel].forEach(i => i.dispose()); for (const q of [s.large, s.copie]) q.children[0].material.dispose(); s.halo.dispose(); s.u.uHoule.value.dispose(); s.epave.dispose(); s.rouge.dispose(); s.soleil.shadow.map?.dispose(); s.rendu.dispose(); s.rendu.forceContextLoss(); s.rendu.domElement.remove();
  }

  // --- Les bateaux : une seule pièce chacun, les couleurs sont dans les sommets ---
  const PEINTURE = {
    moi: { coque: '#eef2f4', liston: '#f5512b', fond: '#a5321b', pont: '#cf9f6a', sup: '#ffffff', gris: '#a9b7c4', sombre: '#3a495e', vitre: '#1d3a5c', accent: '#f5512b', piste: '#56657a', marque: '#f7f4ea', sub: '#6d7f93' },
    sien: { coque: '#24498a', liston: '#f5b53d', fond: '#0d2148', pont: '#6f8fc4', sup: '#c6d6ef', gris: '#7f9bd0', sombre: '#10264e', vitre: '#0b1a38', accent: '#f5b53d', piste: '#1c3766', marque: '#dbe7fb', sub: '#2f4f8c' },
  };
  function peindre3(g, c) { // même forme pour toutes : points, normales, couleurs
    const n = g.index ? g.toNonIndexed() : g; if (n !== g) g.dispose(); n.deleteAttribute('uv');
    const q = new T3.Color(c), a = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = q.r; a[i + 1] = q.g; a[i + 2] = q.b; }
    n.setAttribute('color', new T3.BufferAttribute(a, 3)); n.setAttribute('aGenre', new T3.BufferAttribute(new Float32Array(a.length / 3).fill(genres[c] ?? 0), 1)); return n;
  }
  let genres = {}; // la matière de chaque teinte : 1 bois, 2 piste, 3 tôle
  const pave = (c, L, h, l, x, y, z = 0, r = .03) => peindre3(new T3.RoundedBoxGeometry(L, h, l, 2, Math.min(r, h * .45, L * .45, l * .45)).translate(x, y + h / 2, z), c);
  const tube = (c, r1, r2, h, x, y, z = 0, n = 14) => peindre3(new T3.CylinderGeometry(r1, r2, h, n).translate(x, y + h / 2, z), c);
  const barre = (c, r, L, x, y, z = 0, axe = 'x', n = 8) => { const g = new T3.CylinderGeometry(r, r, L, n); if (axe === 'x') g.rotateZ(Math.PI / 2); else if (axe === 'z') g.rotateX(Math.PI / 2); return peindre3(g.translate(x, y, z), c); };
  const boule = (c, r, x, y, z = 0, e = 1) => peindre3(new T3.SphereGeometry(r, 16, 10).scale(1, e, 1).translate(x, y, z), c);
  const plaque = (c, pts, y, h = .012) => { const s = new T3.Shape(); pts.forEach(([x, z], i) => s[i ? 'lineTo' : 'moveTo'](x, -z)); return peindre3(new T3.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y, 0), c); };
  /** Une coque : des couples de l'arrière à l'avant, la même coupe partout. */
  function coque(L, l, h, { nez = .42, pointe = 1.9, poupe = .78, tonture = .07, elance = .2, creux = .045 }, c) {
    const N = 26, W2 = [], Y = [], X = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N, t = Math.max(0, (u - 1 + nez) / nez), a = Math.min(1, u / .14);
      W2.push(Math.max(.006, l / 2 * (1 - t ** pointe) * (poupe + (1 - poupe) * Math.sin(a * Math.PI / 2)))); Y.push(h + tonture * t * t); X.push(u);
    }
    const coupe = i => { const w = W2[i], y = Y[i]; return [[-.3, w * .42], [-.02, w * .84], [.045, w * .88], [.046, w * .88], [.085, w * .9], [y * .99, w], [y, w * .99], [y, w * .9], [y - creux, w * .88], [y - creux, 0]]; };
    const teintes = [c.fond, c.fond, null, c.liston, c.coque, c.coque, c.coque, c.coque, c.pont], g = [];
    const x = (i, y) => -L / 2 + L * X[i] - elance * (1 - borne((y + .3) / (h + .3), 0, 1)) * X[i] ** 5;
    teintes.forEach((t, j) => {
      if (!t) return;
      for (const s of [1, -1]) {
        const pos = [], idx = [];
        for (let i = 0; i <= N; i++) for (const k of [j, j + 1]) { const [y, w] = coupe(i)[k]; pos.push(x(i, y), y, w * s); }
        for (let i = 0; i < N; i++) { const a = i * 2, q = [a, a + 2, a + 1, a + 1, a + 2, a + 3]; idx.push(...(s > 0 ? q : q.reverse())); }
        const b = new T3.BufferGeometry(); b.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); b.setIndex(idx); b.computeVertexNormals(); g.push(peindre3(b, t));
      }
    });
    const bord = coupe(0).slice(0, 7), pts = [...bord.map(([y, w]) => [w, y]), ...bord.reverse().map(([y, w]) => [-w, y])], s = new T3.Shape(); pts.forEach(([a, b], i) => s[i ? 'lineTo' : 'moveTo'](a, b)); // le tableau arrière
    g.push(peindre3(new T3.ShapeGeometry(s).rotateY(-Math.PI / 2).translate(-L / 2 + .001, 0, 0), c.coque));
    // l'écume autour, du bord vers le large
    const e = [], ec = [], ei = [], tour = [];
    for (let i = 0; i <= N; i++) tour.push([x(i, 0), W2[i] * .9, i / N]); for (let i = N; i >= 0; i--) tour.push([x(i, 0), -W2[i] * .9, i / N]); tour.push(tour[0]);
    tour.forEach(([a, b, u], i) => { const r = .1 + .1 * (1 - u), d = Math.sign(b) || 1, ox = u === 1 ? .1 : u === 0 ? -.16 : 0; e.push(a, .012, b * .8, a + ox, .012, b + r * d); ec.push(1, 1, 1, .8, 1, 1, 1, 0); if (i) ei.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); });
    const ecume = new T3.BufferGeometry(); ecume.setAttribute('position', new T3.Float32BufferAttribute(e, 3)); ecume.setAttribute('color', new T3.Float32BufferAttribute(ec, 4)); ecume.setIndex(ei);
    return { g, ecume };
  }
  const tourelle = (c, x, y, s, sens = 1, n = 2) => [tube(c.sombre, .1 * s, .11 * s, .05, x, y), pave(c.gris, .2 * s, .1 * s, .19 * s, x - .015 * s * sens, y + .035, 0, .04), ...Array.from({ length: n }, (_, i) => barre(c.sombre, .016 * s, .24 * s, x + .17 * s * sens, y + .035 + .06 * s, (i - (n - 1) / 2) * .07 * s)), pave(c.sup, .07 * s, .02, .1 * s, x - .05 * s * sens, y + .035 + .095 * s, 0, .008)];
  const canot = (c, x, y, z) => [peindre3(new T3.SphereGeometry(.05, 10, 6).scale(2, .7, .8).translate(x, y, z), c.accent)];
  const mat = (c, x, y, h) => [tube(c.sombre, .012, .02, h, x, y, 0, 8), barre(c.sombre, .01, .22, x, y + h * .72, 0, 'z', 6), barre(c.sombre, .008, .14, x, y + h * .9, 0, 'z', 6)];
  function avion(c, x, y, z, a) {
    const s = new T3.Shape(); [[.15, 0], [.03, .025], [-.05, .13], [-.085, .13], [-.06, .03], [-.11, .065], [-.14, .065], [-.12, 0]].forEach(([u, v], i) => s[i ? 'lineTo' : 'moveTo'](u, v)); [[-.14, -.065], [-.11, -.065], [-.06, -.03], [-.085, -.13], [-.05, -.13], [.03, -.025]].forEach(([u, v]) => s.lineTo(u, v));
    const g = new T3.ExtrudeGeometry(s, { depth: .022, bevelEnabled: false }).rotateX(-Math.PI / 2), v = new T3.BoxGeometry(.07, .02, .025).translate(.05, .032, 0);
    return [[g, c.sup], [v, c.vitre]].map(([o, t]) => peindre3(o.rotateY(a).translate(x, y, z), t));
  }
  function helico(c, x, y, z, a) {
    const g = [pave(c.accent, .26, .09, .1, 0, .02, 0, .045), pave(c.vitre, .09, .06, .09, .09, .045, 0, .03), pave(c.accent, .24, .028, .03, -.22, .06, 0, .01), pave(c.accent, .05, .09, .012, -.33, .06, 0, .004), barre(c.sombre, .008, .22, .01, .01, .055), barre(c.sombre, .008, .22, .01, .01, -.055), tube(c.sombre, .018, .022, .05, 0, .1, 0, 8)];
    for (const b of [.5, .5 + Math.PI / 2]) g.push(peindre3(new T3.BoxGeometry(.5, .006, .024).rotateY(b).translate(0, .15, 0), c.sombre));
    return g.map(o => o.rotateY(a).translate(x, y, z));
  }
  const parabole = (c, x, y, z, s = 1) => [tube(c.sombre, .012 * s, .016 * s, .05 * s, x, y, z, 8), peindre3(new T3.SphereGeometry(.06 * s, 14, 6, 0, 7, 0, 1.2).rotateX(Math.PI).rotateZ(.7).translate(x + .02 * s, y + .1 * s, z), c.sup)];
  const LARGE = 1.24; // des bateaux un peu trapus : ils remplissent mieux leurs cases
  const MODELES = [
    c => { // le porte-avions : une grande piste, un îlot sur le côté, des avions rangés
      const h = coque(4.72, .66, .2, { nez: .3, poupe: .9, elance: .3 }, c), y = .27, g = [...h.g];
      const pont = [[-2.34, -.33], [-2.34, .36], [-1.1, .41], [1.25, .41], [1.9, .25], [2.36, .17], [2.36, -.17], [1.5, -.3], [.9, -.43], [-.9, -.43], [-1.5, -.33]];
      g.push(plaque(c.coque, pont.map(([a, b]) => [a * 1.006, b * 1.03]), y - .07, .066), plaque(c.piste, pont, y, .012));
      const m = y + .012, bande = (x, z, L, l, a) => peindre3(new T3.BoxGeometry(L, .006, l).rotateY(a).translate(x, m, z), c.marque);
      for (let i = 0; i < 9; i++) g.push(bande(-2 + i * .48, -.02 - (i - 4) * .018, .26, .026, .04)); // l'axe de la piste
      g.push(bande(-.1, -.3, 4.1, .014, .035), bande(-.25, .24, 3.7, .014, .035), bande(2.1, 0, .02, .28, 0), bande(-2.2, 0, .05, .44, 0));
      for (const [x, z] of [[1.28, .2], [-1.35, .28]]) { g.push(pave(c.sombre, .44, .01, .24, x, m - .004, z, .002), pave(c.gris, .4, .012, .2, x, m - .004, z, .002)); }
      g.push(pave(c.sup, .62, .17, .16, .2, m, .32), pave(c.sup, .38, .13, .15, .24, m + .16, .32), pave(c.vitre, .34, .04, .165, .29, m + .21, .32, .01), pave(c.accent, .16, .1, .1, -.02, m + .16, .32), tube(c.sombre, .035, .05, .1, -.02, m + .25, .32), ...mat(c, .22, m + .28, .26).map(o => o.translate(0, 0, .32)), boule(c.gris, .05, .4, m + .33, .32));
      for (const x of [-1.5, -1.34, -1.18]) g.push(pave(c.sombre, .012, .008, .56, x, m, -.03, .002)); // les brins d'arrêt
      for (const z of [-.1, .07]) g.push(pave(c.sombre, 1.15, .004, .03, 1.45, m, z, .001), pave(c.gris, 1.15, .005, .008, 1.45, m, z, .001)); // les catapultes
      for (const [u, v, L, l] of [[0, .06, .15, .026], [.062, 0, .026, .14], [0, -.06, .15, .026], [-.062, -.03, .026, .08], [0, 0, .15, .026]]) g.push(pave(c.marque, L, .005, l, .72 + u, m, v - .02, .001)); // le numéro
      for (const [x, z] of [[.95, .3], [.72, .33], [-.34, .34]]) g.push(pave(c.liston, .09, .035, .055, x, m, z, .01), pave(c.sombre, .03, .025, .045, x + .02, m + .03, z, .006));
      for (const x of [-1.9, -1.2, -.5, .5, 1.1]) for (const s of [-1, 1]) g.push(pave(c.gris, .2, .03, .05, x, y - .05, s * (s < 0 ? .44 : .42) * (Math.abs(x) > 1.6 ? .8 : 1), .008));
      g.push(...parabole(c, .1, m + .29, .32, .9), ...helico(c, -.72, m, -.02, .2));
      for (const [x, z, a] of [[1.62, -.06, .5], [1.25, -.12, .5], [.88, -.24, .7], [-1.72, .22, 1.1], [-1.05, .28, 1.1], [-.6, .29, 1.1]]) g.push(...avion(c, x, m + .002, z, a));
      return { g, ecume: h.ecume };
    },
    c => { // le croiseur : trois tourelles, deux cheminées
      const h = coque(3.78, .56, .22, { nez: .46, elance: .26 }, c), y = .18, g = [...h.g];
      g.push(...tourelle(c, 1.12, y, 1.05), pave(c.sup, .3, .09, .3, .78, y), ...tourelle(c, .76, y + .09, 1.05), ...tourelle(c, -1.28, y, 1.05, -1));
      g.push(pave(c.sup, 1.5, .1, .36, -.25, y), pave(c.sup, .5, .14, .3, .3, y + .1), pave(c.vitre, .1, .045, .285, .515, y + .165, 0, .01), pave(c.sup, .3, .12, .22, .24, y + .24), pave(c.vitre, .06, .04, .2, .37, y + .28, 0, .01), ...mat(c, .16, y + .34, .34));
      for (const x of [-.2, -.62]) g.push(tube(c.gris, .085, .1, .2, x, y + .1, 0, 18), tube(c.accent, .088, .088, .05, x, y + .26, 0, 18), tube(c.sombre, .08, .086, .05, x, y + .31, 0, 18));
      for (const x of [.42, -.42, -.82]) for (const s of [-1, 1]) g.push(tube(c.gris, .035, .04, .035, x, y + .02, s * .215, 10), barre(c.sombre, .008, .09, x + .05, y + .05, s * .215, 'x', 6));
      for (let i = 0; i < 4; i++) g.push(pave(c.sup, .09, .035, .07, -.9 + i * .3, y + .1, i % 2 ? .09 : -.1, .01));
      g.push(...parabole(c, .34, y + .36, 0, 1.1), pave(c.vitre, .3, .035, .305, .31, y + .17, 0, .008), pave(c.sombre, .12, .012, .12, 1.36, y, 0, .004), pave(c.sombre, .1, .012, .1, -1.5, y, 0, .004), barre(c.gris, .008, .5, 1.5, y + .012, .035, 'x', 5), barre(c.gris, .008, .5, 1.5, y + .012, -.035, 'x', 5));
      g.push(...canot(c, -.2, y + .15, .2), ...canot(c, -.2, y + .15, -.2), ...canot(c, -.6, y + .15, .2), ...canot(c, -.6, y + .15, -.2), pave(c.gris, .16, .07, .2, -.95, y + .1), barre(c.sombre, .012, .2, -1.05, y + .17, .04), barre(c.sombre, .012, .2, -1.05, y + .17, -.04), pave(c.gris, .12, .03, .06, 1.5, y), pave(c.gris, .1, .03, .18, -1.68, y));
      return { g, ecume: h.ecume };
    },
    c => { // le sous-marin : un fuseau presque noyé, un kiosque
      const N = 28, pts = []; for (let i = 0; i <= N; i++) { const u = i / N, r = u < .3 ? Math.sin(u / .3 * Math.PI / 2) ** .7 : u > .78 ? Math.cos((u - .78) / .22 * Math.PI / 2) ** .55 : 1; pts.push(new T3.Vector2(Math.max(.004, .235 * r), (u - .5) * 2.74)); }
      const cc = { ...c, coque: c.sub, liston: c.sub, fond: c.sub, pont: c.sub }, h = coque(2.74, .44, .05, { nez: .3, poupe: .1, tonture: 0, elance: 0 }, cc), y = .13, g = [peindre3(new T3.LatheGeometry(pts, 24).rotateZ(-Math.PI / 2).scale(1, .85, 1).translate(0, -.03, 0), c.sub)];
      g.push(pave(c.sombre, 1.9, .035, .16, .02, y, 0, .015), pave(c.sub, .52, .2, .15, .28, y + .02, 0, .07), pave(c.sombre, .4, .02, .09, .28, y + .215, 0, .008), pave(c.accent, .05, .06, .152, .5, y + .12, 0, .01), barre(c.sub, .016, .44, .34, y + .15, 0, 'z'), pave(c.sub, .14, .018, .46, .34, y + .14, 0, .008));
      for (const x of [-.95, -.62, -.1, .68, 1.05]) g.push(barre(c.sombre, .1, .006, x, y - .07, 0, 'x', 20));
      g.push(tube(c.sombre, .012, .012, .2, .36, y + .22, 0, 8), pave(c.vitre, .05, .03, .03, .375, y + .41, 0, .008), tube(c.gris, .01, .01, .13, .24, y + .22, 0, 8), tube(c.accent, .055, .055, .02, .85, y + .03), tube(c.accent, .055, .055, .02, -.42, y + .03), tube(c.gris, .045, .045, .02, -.8, y + .03));
      g.push(pave(c.sub, .2, .22, .03, -1.22, .02, 0, .012), pave(c.sub, .2, .025, .52, -1.2, .02, 0, .01), barre(c.gris, .012, .18, .95, y + .06));
      return { g, ecume: h.ecume };
    },
    c => { // la frégate : un canon, un radar, une plateforme pour l'hélicoptère
      const h = coque(2.8, .5, .21, { nez: .5, pointe: 1.7, elance: .24 }, c), y = .17, g = [...h.g];
      g.push(...tourelle(c, .74, y, .95, 1, 1), pave(c.sup, .78, .13, .34, .02, y, 0, .04), pave(c.sup, .34, .12, .28, .2, y + .12, 0, .04), pave(c.vitre, .05, .04, .26, .36, y + .165, 0, .01), boule(c.sup, .085, .12, y + .3), tube(c.gris, .06, .07, .05, .12, y + .22), pave(c.accent, .14, .15, .15, -.2, y + .1, 0, .03), pave(c.sombre, .1, .03, .11, -.2, y + .245, 0, .01), ...mat(c, 0, y + .2, .3));
      const q = y + .035; g.push(pave(c.piste, .72, .03, .4, -.88, y, 0, .008), peindre3(new T3.RingGeometry(.14, .17, 28).rotateX(-Math.PI / 2).scale(1, 1, 1 / LARGE).translate(-.88, q, 0), c.accent));
      for (const z of [-.045, .045]) g.push(pave(c.marque, .13, .006, .024, -.88, q - .003, z, .001)); g.push(pave(c.marque, .024, .006, .08, -.88, q - .003, 0, .001));
      for (let i = 0; i < 4; i++) for (const z of [-.055, .055]) g.push(pave(c.gris, .055, .012, .085, .39 + i * .07, y + .02, z, .004)); // les silos
      g.push(...helico(c, -.9, q, 0, .12), ...parabole(c, -.06, y + .2, .08, .8), pave(c.sombre, .1, .012, .1, 1.06, y, 0, .004), barre(c.gris, .007, .3, 1.12, y + .012, .03, 'x', 5), barre(c.gris, .007, .3, 1.12, y + .012, -.03, 'x', 5), pave(c.vitre, .3, .03, .345, .05, y + .06, 0, .006));
      g.push(...canot(c, -.02, y + .16, .17), ...canot(c, -.02, y + .16, -.17));
      return { g, ecume: h.ecume };
    },
    c => { // la vedette : basse, rapide, un pare-brise
      const cc = { ...c, pont: c.sup }, h = coque(1.78, .5, .17, { nez: .62, pointe: 2.3, poupe: .9, tonture: .05, elance: .2 }, cc), y = .13, g = [...h.g];
      g.push(pave(c.pont, .5, .02, .34, -.58, y), pave(c.sup, .56, .1, .3, -.05, y, 0, .045), pave(c.vitre, .3, .06, .285, .05, y + .065, 0, .03), pave(c.accent, .24, .04, .27, -.1, y + .11, 0, .018), ...tourelle(c, .46, y, .62, 1, 1), ...mat(c, -.2, y + .12, .2), pave(c.sombre, .1, .09, .09, -.84, y, .09), pave(c.sombre, .1, .09, .09, -.84, y, -.09), pave(c.accent, .08, .05, .1, -.45, y + .02, .1, .02), pave(c.accent, .08, .05, .1, -.45, y + .02, -.1, .02));
      return { g, ecume: h.ecume };
    },
  ];
  function geo(cote, k) {
    return sc.geos[cote][k] ??= (() => {
      const c = PEINTURE[cote]; genres = { [c.pont]: 1, [c.piste]: 2, [c.coque]: 3, [c.sup]: 3, [c.gris]: 3, [c.sub]: 3 };
      const m = MODELES[k](c), corps = T3.BufferGeometryUtils.mergeGeometries(m.g).scale(1, 1.1, LARGE), q = corps.attributes.position, a = new Float32Array(q.count * 2); for (let i = 0; i < q.count; i++) { a[i * 2] = q.getX(i) / 5.2 + .5; a[i * 2 + 1] = (k + borne(q.getZ(i) / 1.3 + .5, .01, .99)) / 5; }
      corps.setAttribute('aPlan', new T3.BufferAttribute(a, 2)); m.g.forEach(x => x.dispose()); m.ecume.scale(1, 1, LARGE);
      const halo = m.ecume.clone(), h = halo.attributes.position; for (let i = 1; i < h.count; i += 2) { const dx = h.getX(i) - h.getX(i - 1), dz = h.getZ(i) - h.getZ(i - 1); h.setXYZ(i, h.getX(i) + dx * 1.6, 0, h.getZ(i) + dz * 1.6); }
      return { corps, ecume: m.ecume, halo };
    })();
  }
  function bateau(cote, k, essai) {
    const g = new T3.Group(), q = geo(cote, k), corps = new T3.Mesh(q.corps, sc.bois), ecume = new T3.Mesh(q.ecume, sc.ecume), halo = new T3.Mesh(q.halo, sc.halo), ombre = new T3.Mesh(sc.plat, sc.ombre);
    corps.castShadow = corps.receiveShadow = true; corps.rotation.order = 'YZX'; ecume.renderOrder = 2; ombre.renderOrder = 1; halo.layers.set(2); ombre.scale.set(TAILLES[k] * 1.12, 1, 1.05); g.add(ombre, corps, ecume, halo); Object.assign(g, { corps, ecume, halo, ombre, k, coule: 0 }); vivant(g, false); sc.mers[cote].add(g); if (!essai) sc.navires[cote][k] = g; return g;
  }
  const ou = b => [b.p % 10 - 4.5 + (b.v ? 0 : (b.n - 1) / 2), Math.floor(b.p / 10) - 4.5 + (b.v ? (b.n - 1) / 2 : 0)];
  function placer(g, b) { const [x, z] = ou(b); g.b = b; g.position.set(x, 0, z); g.rotation.y = b.v ? Math.PI / 2 : 0; g.scale.setScalar(1); }
  /** La gîte d'un bateau touché à mort : k de 0 (à flot) à 1 (à demi englouti). */
  function couler(g, k) {
    const s = g.k % 2 ? 1 : -1, n = TAILLES[g.k], a = doux(k); g.coule = k; g.corps.material = k ? sc.epave : sc.bois; g.ecume.visible = !k; g.halo.visible = !k && !g.vivant;
    g.corps.rotation.set(s * (.5 * a + .15 * Math.sin(k * Math.PI)), 0, .3 / n * a); g.corps.position.y = -[.13, .1, .02, .1, .07][g.k] * a;
  }

  // --- La scène. L'œil ne bouge jamais : les deux mers, les navires et leurs ombres sont dessinés une fois dans une image
  // (« cuire »), et chaque image à l'écran n'est plus qu'un rectangle d'eau, cette image, et un seul paquet de petites vignettes. ---
  const toile = (l, h, f) => { const c = document.createElement('canvas'); c.width = l; c.height = h; f(c.getContext('2d', { willReadFrequently: true }), l, h); return c; };
  /** La houle, calculée une fois et qui se répète sans couture : rv la pente, b les filets d'écume, a le relief. */
  function houle() {
    const n = 256, d = new Uint8Array(n * n * 4), R = new Float32Array(n * n), al = (() => { let s = 7; return () => (s = s * 16807 % 2147483647) / 2147483647; })();
    for (let o = 0; o < 34; o++) { // des vagues de toutes tailles, plutôt dans le même sens
      const k = 1.5 + 13 * (o / 34) ** 1.5, a = -.9 + (al() - .5) * 2.3, kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k); if (!kx && !ky) continue; const A = 1 / Math.hypot(kx, ky) ** 1.15, f = al() * TAU, q = TAU / n, X = new Float32Array(n), x = new Float32Array(n);
      for (let i = 0; i < n; i++) { X[i] = Math.cos(kx * i * q + f) * A; x[i] = Math.sin(kx * i * q + f) * A; } for (let v = 0; v < n; v++) { const c = Math.cos(ky * v * q), s = Math.sin(ky * v * q); for (let i = 0; i < n; i++) R[v * n + i] += X[i] * c - x[i] * s; }
    }
    let lo = 9, hi = -9; for (const v of R) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < R.length; i++) R[i] = ((R[i] - lo) / (hi - lo)) ** 1.15;
    const m = 8, P = Float32Array.from({ length: m * m * 2 }, () => .12 + al() * .76), at = (i, v) => R[(v & 255) * n + (i & 255)];
    for (let v = 0; v < n; v++) for (let i = 0; i < n; i++) {
      const gx = at(i + 1, v) - at(i - 1, v), gy = at(i, v + 1) - at(i, v - 1), X = (i / n + (at(i, v) - .5) * .17 + 1) * m, Y = (v / n + (at(i + 77, v + 31) - .5) * .17 + 1) * m, I = Math.floor(X), J = Math.floor(Y); let d1 = 9, d2 = 9;
      for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const k = ((J + b) % m * m + (I + a) % m) * 2, q = Math.hypot(I + a + P[k] - X, J + b + P[k + 1] - Y); if (q < d1) { d2 = d1; d1 = q; } else if (q < d2) d2 = q; }
      const o = (v * n + i) * 4; d[o] = borne(.5 + gx * 7, 0, 1) * 255; d[o + 1] = borne(.5 + gy * 7, 0, 1) * 255; d[o + 2] = borne(1 - (d2 - d1) * 2.2, 0, 1) ** 2 * 255; d[o + 3] = at(i, v) * 255;
    }
    const t = new T3.DataTexture(d, n, n); t.wrapS = t.wrapT = T3.RepeatWrapping; t.magFilter = T3.LinearFilter; t.minFilter = T3.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  }
  const PLEIN = 'varying vec2 vU; void main() { vU = uv; gl_Position = vec4(position.xy, 0., 1.); }', ecran = (uniforms, fragmentShader, vertexShader = PLEIN) => { const o = new T3.Mesh(sc.carre ??= new T3.PlaneGeometry(2, 2), new T3.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false })); o.frustumCulled = false; return o; };
  /** L'eau seule, calculée en petit : elle est douce, et l'image finale n'a plus qu'à l'agrandir. Le masque dit où sont les coques (r) et les deux plans de jeu (v). */
  const eau = () => ecran(sc.u, `precision mediump float; varying vec2 vU; varying highp vec4 vA; varying highp vec2 vB; uniform sampler2D uHoule, uMasque;
void main() { vec4 a = texture2D(uHoule, vA.xy), b = texture2D(uHoule, vA.zw + (a.rg - .5) * .05), c = texture2D(uHoule, vB + (b.rg - .5) * .07); vec2 m = texture2D(uMasque, vU).rg;
  float calme = 1. - .45 * m.g; vec2 n = ((a.rg - .5) * 1. + (b.gr - .5) * .7 + (c.rg - .5) * .42) * calme; float h = a.a * .5 + b.a * .32 + c.a * .18, l = dot(n, vec2(.62, -.78));
  vec3 e = mix(vec3(.014, .235, .395), vec3(.040, .425, .565), smoothstep(.2, .8, h)); e = mix(e, mix(e, vec3(.045, .445, .590), .5) + vec3(.012, .050, .055), m.g);
  e += vec3(.10, .27, .29) * max(l, 0.) * (1.2 + h); e *= 1. - .42 * max(-l, 0.);
  float s = max(0., 1. - length(n - vec2(.20, -.27)) * 2.6); s *= s; s *= s; e += vec3(1., .96, .86) * s * s * .85;
  float f = smoothstep(.45, 1., a.b * .55 + c.b * .6) * smoothstep(.42, .7, h); e = mix(e, vec3(.74, .91, .95), f * mix(.62, .30, m.g));
  float q = m.r * 1.2 + c.b * .32 + (b.a - .5) * .6; e = mix(e, vec3(.90, .975, .985), smoothstep(.62, 1.05, q) * step(.02, m.r) * .92 + m.r * .12);
  vec2 v = vU - .5; e *= 1.04 - .42 * dot(v, v); gl_FragColor = vec4(e, 1.); }`,
    'varying vec2 vU; varying highp vec4 vA; varying highp vec2 vB; uniform highp float uT; uniform vec2 uL; void main() { vU = uv; vec2 m = (uv - .5) * uL; vA = vec4(m * .062 + vec2(.0075, .0045) * uT, m.yx * .117 + vec2(.010, -.0085) * uT); vB = m * .255 + vec2(-.017, .012) * uT; gl_Position = vec4(position.xy, 0., 1.); }');
  /** L'image finale : l'eau agrandie, et les mers cuites posées dessus, à la finesse de l'écran. */
  const final = () => ecran(sc.u, `precision mediump float; varying vec2 vU; uniform sampler2D uFlot, uFixe, uAvant; uniform float uMix; uniform highp vec4 uZoom;
void main() { vec4 f = texture2D(uFixe, vU); if (uMix < 1.) { highp vec2 z = (vU - uZoom.xy) * uZoom.z + uZoom.xy + vec2(0., uZoom.w); vec4 v = texture2D(uAvant, z) * step(abs(z.x - .5), .5) * step(abs(z.y - .5), .5); f = mix(v, f, uMix); }
  gl_FragColor = vec4(texture2D(uFlot, vU).rgb * (1. - f.a) + f.rgb, 1.); }`);
  /** Mêmes couleurs dans l'image cuite et à l'écran ; sous l'eau, la coque se fond dans le bleu. */
  function finition(m, noye) {
    m.onBeforeCompile = s => {
      if (noye) {
        s.uniforms.uCreux = sc.creux; const V = 'varying vec3 vL, vNl; varying vec2 vPlan; varying float vGenre, vY;';
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float aGenre; attribute vec2 aPlan; ${V}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position; vNl = normal; vPlan = aPlan; vGenre = aGenre; vY = (modelMatrix * vec4(position, 1.)).y;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${V} uniform sampler2D uCreux; float hz(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } float raie(float v, float l) { float w = fwidth(v), d = abs(fract(v) - .5); return (1. - smoothstep(l, l + w * 1.2, .5 - d)) * (1. - smoothstep(.25, .6, w)); }`)
          .replace('#include <color_fragment>', `#include <color_fragment>
  { float dessus = smoothstep(.55, .9, vNl.y), t = 1.; vec2 P = vL.xz;
    if (vGenre > .5 && vGenre < 1.5) { float k = P.y * 15.; t = (.86 + .24 * hz(vec2(floor(k), 1.))) * (1. - .55 * raie(k, .05)) * (1. - .4 * raie(P.x * 1.7 + hz(vec2(floor(k), 3.)), .012)); } // des lattes
    else if (vGenre > 1.5 && vGenre < 2.5) { t = .93 + .14 * hz(floor(P * 46.)) - .1 * hz(floor(P * vec2(2.2, 24.))); t *= 1. - .3 * raie(P.x * 2.1, .012) - .3 * raie(P.y * 3.1, .018); } // la piste, ses dalles, ses traces
    else if (vGenre > 2.5) t = 1. - .26 * max(raie(P.x * 5.3, .03), raie(P.y * 5.9, .035)); // des tôles
    diffuseColor.rgb *= mix(1., t, dessus); diffuseColor.rgb *= mix(vec3(.72, .66, .58), vec3(1.), max(dessus, smoothstep(.03, .15, vL.y)));
    vec3 creux = mix(vec3(.16, .21, .33), vec3(1.), texture2D(uCreux, vPlan).r); diffuseColor.rgb *= mix(vec3(1.), creux, .35 + .65 * dessus); }`);
      }
      s.fragmentShader = s.fragmentShader.replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', `vec3 q = gl_FragColor.rgb; q = mix(q, .8 + .2 * (1. - exp(-(q - .8) * 2.2)), step(.8, q)); gl_FragColor.rgb = pow(max(q, 0.), vec3(1. / 2.2));${noye ? ' if (vY < -.24) discard; gl_FragColor.rgb = mix(vec3(.05, .33, .47), gl_FragColor.rgb, smoothstep(-.2, .015, vY));' : ''}`);
    };
    m.customProgramCacheKey = () => noye ? 'mer-noye' : 'mer'; return m;
  }
  /** Les creux des ponts, cherchés une fois : les cinq bateaux vus d'en haut, leur relief, puis l'ombre douce au pied de ce qui dépasse. */
  function creuser() {
    const T = T3, s = new T.Scene(), o = new T.OrthographicCamera(-2.6, 2.6, .65, -5.85, .1, 20), m = new T.ShaderMaterial({ side: T.DoubleSide, vertexShader: 'varying float vY; void main() { vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float vY; void main() { gl_FragColor = vec4(vec3(clamp(vY * .9 + .1, 0., 1.)), 1.); }' });
    for (let k = 0; k < 5; k++) { const b = new T.Mesh(geo('moi', k).corps, m); b.position.z = k * 1.3; s.add(b); }
    o.position.set(0, 10, 0); o.up.set(0, 0, -1); o.lookAt(0, 0, 0); const a = new T.WebGLRenderTarget(1024, 1280, { stencilBuffer: false }), d = sc.plan; sc.rendu.setRenderTarget(a); sc.rendu.setClearColor(0, 1); sc.rendu.clear(); sc.rendu.render(s, o);
    const q = ecran({ uR: { value: a.texture } }, `precision highp float; varying vec2 vU; uniform sampler2D uR; void main() { vec2 u = vec2(vU.x, 1. - vU.y), pas = vec2(1. / 5.2, -1. / 6.5); float h = texture2D(uR, u).r, s = 0.;
  for (int i = 0; i < 40; i++) { float f = (float(i) + .5) / 40., r = .012 + .2 * f * f, a = float(i) * 2.39996; float v = texture2D(uR, u + vec2(cos(a), sin(a)) * r * pas).r; s += clamp((v - h - .012) * 1.15 / (r + .02), 0., 1.) * (1. - f * .5); }
  gl_FragColor = vec4(vec3(1. - min(1., s / 40. * 2.1)), 1.); }`), e = new T.Scene(); e.add(q); sc.rendu.setRenderTarget(d); sc.rendu.render(e, o); sc.rendu.setRenderTarget(null); a.dispose(); m.dispose(); q.material.dispose();
  }
  const reperes = () => toile(1536, 1536, (g, n) => { // les lettres en haut, les chiffres à gauche ; une image de 12 cases
    const u = n / 12; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${u * .48}px SG, sans-serif`; g.fillStyle = '#f2fcff'; g.shadowColor = '#06233c'; g.shadowBlur = 10; g.shadowOffsetY = 4;
    for (let i = 0; i < 10; i++) { g.fillText(LETTRES[i], (i + 1.5) * u, u * .6); g.fillText(i + 1, u * .6, (i + 1.53) * u); }
  });
  let qualite = 2.2; // la finesse la plus haute tenue par ce téléphone ; elle ne remonte jamais en cours de route
  function batir() {
    const T = T3, rendu = new T.WebGLRenderer({ antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' }), dpr = Math.min(devicePixelRatio || 1, qualite);
    rendu.setPixelRatio(dpr); rendu.toneMapping = T.NoToneMapping; rendu.outputColorSpace = T.LinearSRGBColorSpace; rendu.shadowMap.enabled = true; rendu.shadowMap.type = T.PCFShadowMap; rendu.shadowMap.autoUpdate = false;
    zone.prepend(rendu.domElement); rendu.domElement.addEventListener('webglcontextrestored', () => { if (sc) { sc.ciel.dispose(); eclairer(); creuser(); atlas(); sc.acuire = true; reveiller(); } });
    const scene = new T.Scene(), v2 = () => new T.Vector2(), image = (o = {}) => new T.WebGLRenderTarget(4, 4, { stencilBuffer: false, depthBuffer: false, generateMipmaps: false, ...o });
    sc = { rendu, scene, dpr, u: { uHoule: { value: houle() }, uFlot: { value: null }, uMasque: { value: null }, uT: { value: 0 }, uL: { value: v2() }, uFixe: { value: null }, uAvant: { value: null }, uMix: { value: 1 }, uZoom: { value: new T.Vector4(.5, .5, 1, 0) } }, images: [image(), image()], cuve: image({ samples: 4, depthBuffer: true }), flot: image(), masque: image(), plan: new T.WebGLRenderTarget(1024, 1280, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), planche: new T.WebGLRenderTarget(1024, 1280, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), large: new T.Scene(), copie: new T.Scene(),
      oeil: new T.PerspectiveCamera(CHAMP * 180 / Math.PI, 1, 2, 160), anims: [], rid: 0, dernier: 0, poses: [], finis: new Set(), pas: null, attend: null, nm: 0, nf: MARQUES, nb: 0, som: 0, mou: 0, cache: false, mers: {}, geos: { moi: [], sien: [] }, navires: { moi: [], sien: [] }, tremble: 0 };
    sc.creux = { value: sc.plan.texture }; sc.u.uFlot.value = sc.flot.texture; sc.u.uMasque.value = sc.masque.texture;
    eclairer();
    const peint = o => finition(new T.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .08, side: T.DoubleSide, ...o }), true); sc.bois = peint({}); sc.epave = peint({ color: '#8b90a0', roughness: .9 }); sc.rouge = peint({ color: '#ffb3a0', emissive: '#c42a08', emissiveIntensity: .45 });
    sc.halo = new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendEquation: T.MaxEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, vertexShader: 'attribute vec4 color; varying float vA; void main() { vA = color.a; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(vA, 0., 0., 1.); }' });
    sc.ecume = finition(new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, opacity: .55 }));
    const soleil = sc.soleil = new T.DirectionalLight('#fff0d6', 2.9), ciel = new T.HemisphereLight('#dff3ff', '#3f7ea0', .85); soleil.castShadow = true; soleil.shadow.mapSize.set(2048, 2048); soleil.shadow.radius = 1.6; soleil.shadow.bias = -.0008; soleil.shadow.normalBias = .015; soleil.position.set(-7, 15, -7.5);
    scene.add(soleil, soleil.target, ciel); soleil.layers.enableAll(); ciel.layers.enableAll();
    // ce qui est cuit : grilles, lettres, flotteurs, ombres sur l'eau
    const cuit = (g, m, ordre = 0) => { const o = new T.Mesh(g, m); o.layers.set(1); o.renderOrder = ordre; return o; }, pl = new T.PlaneGeometry(12, 12).rotateX(-Math.PI / 2);
    const voile = c => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return finition(new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); };
    const ml = voile(reperes()), mo = finition(new T.ShadowMaterial({ color: '#021c33', opacity: .5, depthWrite: false })), mp = finition(new T.MeshStandardMaterial({ roughness: .38 })), gp = new T.CapsuleGeometry(.056, .1, 4, 12).rotateZ(Math.PI / 2), gc = new T.SphereGeometry(.16, 24, 14).scale(1, .85, 1), ga = new T.CylinderGeometry(.166, .166, .06, 24), M = new T.Matrix4(), rg = new T.Color('#e23a12'), bl = new T.Color('#eef6f8');
    // le plan de jeu : un voile d'eau claire, un damier à peine visible et un trait fin, quelle que soit la taille
    const grille = new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 vC; void main() { vC = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 vC; void main() { vec2 a = abs(vC), w = fwidth(vC), d = abs(fract(vC + .5) - .5); float e = .011, dedans = step(max(a.x, a.y), 5.);
  vec2 t = 1. - smoothstep(vec2(e), vec2(e) + w * 1.1, d); float trait = max(t.x, t.y), damier = mod(floor(vC.x) + floor(vC.y), 2.), creux = smoothstep(.34, .5, max(d.x, d.y)) * .0;
  vec4 c = vec4(.62, .90, .96, .045 + .05 * damier); c = mix(c, vec4(.80, .96, 1., .58), trait); gl_FragColor = vec4(c.rgb, c.a * dedans); }` });
    const fond = new T.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: grille.vertexShader, blending: T.CustomBlending, blendEquation: T.MaxEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, fragmentShader: 'varying vec2 vC; void main() { vec2 a = 1. - smoothstep(vec2(4.7), vec2(5.35), abs(vC)); gl_FragColor = vec4(0., a.x * a.y, 0., 1.); }' });
    for (const c of ['moi', 'sien']) {
      const g = sc.mers[c] = new T.Group(), ombre = cuit(pl, mo, 1), perles = new T.InstancedMesh(gp, mp, 160), coins = new T.InstancedMesh(gc, mp, 4), bagues = new T.InstancedMesh(ga, mp, 4), bas = cuit(pl, fond); scene.add(g); bas.layers.set(2); g.lettres = cuit(pl, ml, 2); ombre.receiveShadow = true; ombre.position.y = .004; g.lettres.position.y = .01; g.add(bas, cuit(pl, grille), ombre, g.lettres, perles, coins, bagues);
      let n = 0; for (let i = 0; i < 40; i++) { const u = -4.875 + i * .25, t = (i >> 2) % 2 ? bl : rg; for (const [x, z, v] of [[u, -5.04, 0], [u, 5.04, 0], [-5.04, u, 1], [5.04, u, 1]]) { M.makeRotationY(v * Math.PI / 2).setPosition(x, .035, z); perles.setMatrixAt(n, M); perles.setColorAt(n++, t); } } // une ligne de flotteurs, une couleur par case
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, z], i) => { coins.setMatrixAt(i, M.makeTranslation(x * 5.04, .05, z * 5.04)); coins.setColorAt(i, rg); bagues.setMatrixAt(i, M.makeTranslation(x * 5.04, .06, z * 5.04)); bagues.setColorAt(i, bl); });
      for (const o of [perles, coins, bagues]) { o.layers.set(1); o.castShadow = o.receiveShadow = true; }
    }
    // ce qui vit : l'eau, puis les bateaux en mouvement, puis les vignettes
    sc.large.add(eau()); const nappe = final(); nappe.renderOrder = -1; scene.add(nappe); sc.source = { uQ: { value: sc.cuve.texture } }; sc.copie.add(ecran(sc.source, 'precision mediump float; varying vec2 vU; uniform sampler2D uQ; void main() { gl_FragColor = texture2D(uQ, vU); }'));
    sc.ombre = new T.MeshBasicMaterial({ map: new T.CanvasTexture(toile(64, 64, (g, n) => { const r = g.createRadialGradient(n / 2, n / 2, 4, n / 2, n / 2, n / 2); r.addColorStop(0, '#04263fb0'); r.addColorStop(.55, '#04263f80'); r.addColorStop(1, '#04263f00'); g.fillStyle = r; g.fillRect(0, 0, n, n); })), transparent: true, depthWrite: false }); sc.plat = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    for (let k = 0; k < 5; k++) { bateau('moi', k); geo('sien', k); }
    creuser(); vignettes(); taille = ''; mesures();
  }
  /** Le ciel que reflètent les coques. */
  function eclairer() { const pm = new T3.PMREMGenerator(sc.rendu), salle = new T3.RoomEnvironment(); sc.ciel = pm.fromScene(salle, .05); sc.scene.environment = sc.ciel.texture; sc.scene.environmentIntensity = .42; salle.dispose(); pm.dispose(); }
  /** Tout ce qui servira en pleine action passe une fois par la carte graphique, sous l'écran d'attente : pas d'à-coup au premier tir. */
  function chauffer() {
    const s = sc, essais = [0, 1, 2, 3, 4].map(k => { const g = bateau('sien', k, true); vivant(g, true); g.position.set(0, 0, 0); return g; }), m = [s.bois, s.epave, s.rouge];
    explosion(0, 0, 0, .01, 1); gerbe(0, 0, 0, .01); s.u.uMix.value = .5; s.u.uT.value += .2;
    for (let i = 0; i < 3; i++) { essais.forEach(g => { g.corps.material = m[i]; }); dessiner(); }
    essais.forEach(g => s.mers.sien.remove(g)); for (let i = LIBRES; i < TOUT; i++) s.tab[i * 20 + 7] = .001; envoyer3(LIBRES, TOUT); s.u.uMix.value = 1; s.libre = LIBRES;
  }
  /** Un seul bateau a bougé : on ne refait que le coin de mer autour de lui. */
  function salir(g) {
    if (!sc || sc.acuire === true) return; const m = sc.mers.moi.children.includes(g) ? sc.mers.moi : sc.mers.sien, s = m.scale.x, [x, z] = ou(g.b), [X, Y] = projeter(m.position.x + x * s, m.position.z + z * s, sc.cam), r = s * sc.cam.e, a = ((g.b.v ? 1 : g.b.n) / 2 + 1) * r, b = ((g.b.v ? g.b.n : 1) / 2 + 1) * r, q = sc.acuire || [W, H, 0, 0];
    sc.acuire = [Math.max(0, Math.min(q[0], X - a)), Math.max(0, Math.min(q[1], Y - b)), Math.min(W, Math.max(q[2], X + a)), Math.min(H, Math.max(q[3], Y + b))]; reveiller();
  }
  function dessiner() { const { rendu, flot, large, scene, oeil } = sc; rendu.setRenderTarget(flot); rendu.render(large, oeil); rendu.setRenderTarget(null); rendu.render(scene, oeil); }
  /** Redessine ce qui ne bouge pas. fondu : durée du passage de l'ancienne image à la nouvelle ; zoom : le coin de mer vers lequel l'ancienne se resserre. */
  function cuire(fondu = 0, zoom = null, coin = null) {
    if (!sc || !W) return; const { rendu, u, images } = sc, o = sc.oeil; if (!coin) images.reverse();
    for (const i of [sc.cuve, images[0]]) { i.scissorTest = !!coin; if (coin) { const d = sc.dpr, [x0, y0, x1, y1] = coin; i.scissor.set(Math.floor(x0 * d), Math.floor((H - y1) * d), Math.ceil((x1 - x0) * d), Math.ceil((y1 - y0) * d)); } }
    sc.acuire = false; if (!coin) { u.uAvant.value = images[1].texture; u.uFixe.value = images[0].texture; u.uMix.value = 1; }
    o.layers.set(1); rendu.shadowMap.needsUpdate = true; rendu.setRenderTarget(sc.cuve); rendu.setClearColor(0, 0); rendu.clear(); rendu.render(sc.scene, o);
    o.layers.set(2); rendu.setRenderTarget(sc.masque); rendu.clear(); rendu.render(sc.scene, o); o.layers.set(0); rendu.setRenderTarget(images[0]); rendu.render(sc.copie, o); rendu.setRenderTarget(null);
    if (fondu && !calme.matches) { const n = sc.fond = {}; u.uMix.value = 0; anime(fondu, k => { if (sc.fond !== n) return; const a = doux(k); u.uMix.value = zoom ? borne((k - .55) / .45, 0, 1) : a; if (zoom) u.uZoom.value.set(zoom[0], zoom[1], mel(1, zoom[2], a), mel(0, zoom[3], a)); else u.uZoom.value.set(.5, .5, 1, 0); }); }
    reveiller();
  }

  // --- Les vignettes : bouées, viseur, feu, fumée, écume, obus. Une réserve fixe, un seul dessin, et la carte graphique les fait vivre seule. ---
  const MARQUES = 210, LIBRES = 420, TOUT = 740, V = { fumee: 0, fumee2: 1, feu: 2, feu2: 3, eau: 4, eau2: 5, point: 6, lueur: 7, anneau: 8, rate: 9, but: 10, noye: 11, obus: 12, viseur: 13, ombre: 14, carre: 15, flamme: 16, nappe: 17, eclat: 18, debris: 19 }, PLAT = 1, OBUS = 2;
  function atlas() { // vingt vignettes de 256 points, dessinées une fois par la carte graphique ; l'opacité des volutes est un relief, qu'on ronge avec l'âge
    const o = ecran({}, `precision highp float; varying vec2 vU;
float hz(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float bruit(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hz(i), hz(i + vec2(1., 0.)), f.x), mix(hz(i + vec2(0., 1.)), hz(i + 1.), f.x), f.y); }
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * bruit(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }
float amas(vec2 p, float g, float fin) { float h = 0.; for (int i = 0; i < 11; i++) { float k = float(i), a = k * 2.4 + g, r = i == 0 ? 0. : .18 + .4 * hz(vec2(k, g)), t = i == 0 ? .55 : .24 + .2 * hz(vec2(g, k)); vec2 c = vec2(cos(a), sin(a)) * r; float d = 1. - dot(p - c, p - c) / (t * t); if (d > 0.) h = max(h, sqrt(d) * t); } return h + (fbm(p * fin + g * 7.) - .5) * (.28 + h * .5) * step(.001, h + .1); }
vec4 volute(vec2 p, float g, float fin, out float l) { float e = .03, h = amas(p, g, fin); vec2 n = vec2(amas(p + vec2(e, 0.), g, fin) - h, amas(p + vec2(0., e), g, fin) - h) / e; l = clamp(.58 - (n.x * -.30 + n.y * -.42) * -.62, 0., 1.); return vec4(vec3(l), clamp(h * 2., 0., 1.) * clamp((1. - length(p)) * 4., 0., 1.)); }
float bord(float d, float e) { return clamp(.5 - d / e, 0., 1.); }
vec4 sur(vec4 a, vec4 b) { float q = b.a + a.a * (1. - b.a); return vec4((b.rgb * b.a + a.rgb * a.a * (1. - b.a)) / max(q, .001), q); }
float croix(vec2 p, float l, float e) { p = abs(vec2(p.x + p.y, p.x - p.y)) * .7071; p = p.x > p.y ? p : p.yx; return length(p - vec2(min(p.x, l), 0.)) - e; }
// une bouée : son ombre, son collier d'écume, son dôme peint et brillant
vec4 bouee(vec2 p, float r, vec3 t, float pied, out vec3 n, out float d) { d = length(p); vec4 c = vec4(.008, .11, .19, .62 * (1. - smoothstep(r * .7, r + .30, length(p - vec2(.13, .17))))); float a = atan(p.y, p.x), m = fbm(vec2(a * 2.2, d * 6.) + r); c = sur(c, vec4(.86, .96, .98, pied * smoothstep(r + .30, r + .02, d + (m - .5) * .2)));
  float q = clamp(d / r, 0., 1.); n = vec3(p / r, sqrt(max(0., 1. - q * q))); float l = max(0., dot(n, normalize(vec3(-.5, -.62, .75)))), s = pow(max(0., dot(n, normalize(vec3(-.34, -.44, .9)))), 42.); vec3 k = t * (.46 + .74 * l) + vec3(.02, .09, .13) * (1. - n.z) + s * .75; return sur(c, vec4(k, bord(d - r, .025))); }
void main() { vec2 g = vec2(vU.x * 4., vU.y * 5.), i = floor(g), p = fract(g) * 2. - 1.; int k = int(i.y * 4. + i.x + .5); float d = length(p), l, a = atan(p.y, p.x); vec4 c = vec4(1., 1., 1., 0.); vec3 n;
  if (k < 2) { c = volute(p, 1.3 + float(k) * 3.1, 2.6, l); c.rgb = mix(vec3(.34, .35, .38), vec3(1.), l); }
  else if (k < 4) { c = volute(p, 7.7 + float(k) * 2.3, 3.2, l); float q = clamp(c.a * .95 + (l - .5) * .55 - .12, 0., 1.); c.rgb = mix(vec3(.72, .09, .02), vec3(1., .44, .05), smoothstep(.1, .5, q)); c.rgb = mix(c.rgb, vec3(1., .80, .26), smoothstep(.42, .74, q)); c.rgb = mix(c.rgb, vec3(1., .97, .80), smoothstep(.72, 1., q)); }
  else if (k < 6) { c = volute(p, 13.1 + float(k) * 1.7, 5.5, l); c.rgb = mix(vec3(.50, .74, .84), vec3(1.), smoothstep(.12, .75, l)); c.a *= .55 + .9 * fbm(p * 9. + 3.); }
  else if (k == 6) c = vec4(vec3(1.), bord(d - .7, .25)); else if (k == 7) { float q = max(0., 1. - d); c.a = q * q * (.6 + .4 * q); }
  else if (k == 8) { float m = fbm(vec2(a * 3.5, d * 5.)); c.a = (exp(-pow((d - .8) / .075, 2.)) * (.45 + 1.1 * m) + .55 * exp(-pow((d - .56) / .09, 2.)) * smoothstep(.35, .75, m)) * bord(d - .96, .06); }
  else if (k == 9) { c = bouee(p, .60, vec3(.98, 1., 1.) , .55, n, d); c.rgb = mix(c.rgb, max(c.rgb, vec3(.90, .96, .98) * (.72 + .3 * n.z)), bord(d - .58, .03)); c.rgb *= 1. - .16 * bord(abs(d - .27) - .03, .03); }
  else if (k == 10 || k == 11) { bool f = k == 11; c = bouee(p, .70, f ? vec3(.62, .10, .05) : vec3(.97, .27, .12), f ? .25 : .75, n, d); c.rgb = mix(c.rgb, vec3(1., .90, .84) * (.62 + .45 * n.z), bord(abs(d - .64) - .035, .025)); float x = croix(p, .30, .085); c.rgb = mix(c.rgb, c.rgb * .5, bord(croix(p - vec2(.03, .045), .30, .085), .05)); c.rgb = mix(c.rgb, vec3(1., .975, .95) * (f ? .88 : 1.), bord(x, .025)); }
  else if (k == 12) { float e = .27 * sqrt(max(0., 1. - pow(max(0., (p.x + .05) / .9), 2.))); float q = p.y / max(e, .01), L = sqrt(max(0., 1. - q * q)); c = vec4(vec3(.20, .25, .34) * (.35 + L * .8) + pow(max(0., 1. - abs(q + .42) * 2.4), 2.) * .5, bord(abs(p.y) - e, .04) * step(-.85, p.x) * step(p.x, .85)); if (abs(p.x + .38) < .09) c.rgb = vec3(.96, .32, .17) * (.4 + .75 * L); if (p.x < -.72) c.rgb *= .5; }
  else if (k == 13) { float r1 = abs(d - .54) - .045, q = min(abs(p.x), abs(p.y)), u = max(abs(p.x), abs(p.y)), t = max(q - .045, abs(u - .66) - .2), v = min(min(r1, t), d - .06); c = vec4(.02, .14, .26, .6 * bord(v - .035, .09)); c = sur(c, vec4(1., .86, .30, bord(v, .03))); }
  else if (k == 14) c.a = pow(max(0., 1. - d), .8);
  else if (k == 15) { vec2 q = abs(p) - .70; float v = length(max(q, 0.)) - .2; c.a = bord(v, .03) * (.62 + .38 * smoothstep(-.14, -.02, v)); }
  else if (k == 16) { float y = (1. - p.y) * .5, w = .58 * pow(max(0., 1. - y), .8) * smoothstep(-.12, .3, y), o = (fbm(vec2(p.x * 1.3, p.y * 1.5) + 4.) - .5) * 1.1 * y, m = fbm(vec2(p.x * 3.4, p.y * 1.7) + 11.); float v = clamp(1. - abs(p.x + o) / max(w, .02) + (m - .5) * .55, 0., 1.) * smoothstep(0., .16, y); c = vec4(mix(mix(vec3(.93, .20, .03), vec3(1., .56, .08), smoothstep(.1, .45, v)), vec3(1., .95, .68), smoothstep(.4, .95, v) * (1.1 - y)), smoothstep(0., .6, v)); }
  else if (k == 17) { float m = fbm(p * 4.2), f = abs(fbm(p * 3.1 + 9.) - .5) * 2.; c = vec4(.90, .97, .98, clamp((1.05 - d) * 1.5, 0., 1.) * clamp(m * 1.5 - f * 1.3 + .25, 0., 1.)); }
  else if (k == 18) { vec2 q = abs(p); c.a = clamp(.035 / (q.x * q.y * 6. + .02) - .18, 0., 1.) * pow(max(0., 1. - d), 1.5); }
  else if (k == 19) { float q = d + .35 * sin(a * 3. + 1.) * .5 + .12 * sin(a * 7.); c = vec4(vec3(.55 + .45 * fbm(p * 4.)), bord(q - .62, .05)); }
  gl_FragColor = clamp(c, 0., 1.); }`), s = new T3.Scene(); s.add(o); const q = sc.rendu; q.setRenderTarget(sc.planche); q.setClearColor(0, 0); q.clear(); q.render(s, sc.oeil); q.setRenderTarget(null); o.material.dispose(); return sc.planche.texture;
  }
  function vignettes() {
    const T = T3, g = new T.InstancedBufferGeometry(), b = sc.tampon = new T.InstancedInterleavedBuffer(sc.tab = new Float32Array(TOUT * 20), 20); b.setUsage(T.DynamicDrawUsage);
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); ['aP', 'aV', 'aT', 'aG', 'aC'].forEach((n, i) => g.setAttribute(n, new T.InterleavedBufferAttribute(b, 4, i * 4))); g.instanceCount = TOUT; sc.libre = LIBRES;
    for (let i = 0; i < TOUT; i++) sc.tab[i * 20 + 7] = .001;
    const m = new T.ShaderMaterial({ uniforms: { uT: sc.u.uT, uAtlas: { value: atlas() } }, transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      // aP : lieu, naissance ; aV : élan, vie (0 : toujours là, négative : en boucle) ; aT : taille de départ, d'arrivée, angle, tour ; aG : vignette, pose, poids, frein
      vertexShader: `precision highp float; attribute vec4 aP, aV, aT, aG, aC; uniform float uT; varying vec2 vU; varying vec4 vC; varying vec2 vS;
void main() { float vie = abs(aV.w), a = vie > 0. ? (uT - aP.w) / vie : 0.; if (aV.w < 0.) a = fract(a); if (a < 0. || a > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float t = a * vie, d = aG.w > .01 ? (1. - exp(-aG.w * t)) / aG.w : t; vec3 q = aP.xyz + aV.xyz * d; q.y -= .5 * aG.z * t * t;
  float fixe = step(vie, 0.), s = mix(aT.x, aT.y, 1. - (1. - a) * (1. - a)) * (1. + fixe * aT.w * sin(uT * 6.)), r = aT.z + (1. - fixe) * aT.w * a; vec4 v;
  if (aG.y > 1.5) { vec4 p0 = viewMatrix * vec4(q, 1.), p1 = viewMatrix * vec4(q + .05 * vec3(aV.x, aV.y - aG.z * t, aV.z), 1.); vec2 e = normalize(p1.xy - p0.xy + 1e-5); v = p0; v.xy += (e * position.x + vec2(-e.y, e.x) * position.y) * s; }
  else { vec2 c = vec2(position.x * cos(r) - position.y * sin(r), position.x * sin(r) + position.y * cos(r)) * s; if (aG.y > .5) v = viewMatrix * vec4(q + vec3(c.x, 0., -c.y), 1.); else { v = viewMatrix * vec4(q, 1.); v.xy += c; } }
  gl_Position = projectionMatrix * v; float k = aG.x; vU = (vec2(mod(k, 4.), floor(k * .25)) + vec2(position.x, -position.y) * .485 + .5) * vec2(.25, .2);
  float volute = max(step(k, 5.5), step(15.5, k) * step(k, 17.5)); vS = vec2(volute * a * .72, k < 1.5 || k > 15.5 ? mix(1., 1.7, volute) : mix(1., 3.2, volute)); float al = aC.a * mix(min(1., a * 14.) * (1. - a * a), 1., fixe); if (aG.y > 1.5) al = aC.a; vC = vec4(aC.rgb, al); }`,
      fragmentShader: `precision mediump float; uniform sampler2D uAtlas; varying vec2 vU; varying vec4 vC; varying vec2 vS;
void main() { vec4 t = texture2D(uAtlas, vU); float a = clamp((t.a - vS.x) * vS.y, 0., 1.) * abs(vC.a); gl_FragColor = vec4(t.rgb * vC.rgb * a, vC.r > 1.5 ? 0. : a); }` });
    const o = sc.vignettes = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 8; sc.scene.add(o);
  }
  const SB = [1, 1, 1]; // teintes prêtes, en couleurs d'écran
  const BLANC = SB, SOMBRE = [.2, .21, .25], CENDRE = [.34, .36, .41], CLAIRE = [.9, .94, .97], BRAISE = [1, .78, .3], SUIE = [.1, .11, .14], ECLAT = [2, 1.15, .42], FUMEE = [.22, .23, .28], LUEUR = [2, .72, .18], VIF = [2, 1.85, 1.5], ROUGE = [1, .28, .12], NUIT = [.02, .12, .2];
  function grain(i, k, x, y, z, vx, vy, vz, retard, vie, t0, t1, c, a = 1, poids = 0, frein = 0, pose = 0, angle = 0, tour = 0) {
    const q = sc.tab, o = i * 20; q[o] = x; q[o + 1] = y; q[o + 2] = z; q[o + 3] = sc.u.uT.value + retard; q[o + 4] = vx; q[o + 5] = vy; q[o + 6] = vz; q[o + 7] = vie; q[o + 8] = t0; q[o + 9] = t1; q[o + 10] = angle; q[o + 11] = tour; q[o + 12] = k; q[o + 13] = pose; q[o + 14] = poids; q[o + 15] = frein; q[o + 16] = c[0]; q[o + 17] = c[1]; q[o + 18] = c[2]; q[o + 19] = a;
  }
  function jet(...a) { grain(sc.libre, ...a); if (sc.libre < sc.de) sc.de = sc.libre; if (sc.libre >= sc.a) sc.a = sc.libre + 1; if (++sc.libre >= TOUT) sc.libre = LIBRES; }
  const debut = () => { sc.de = TOUT; sc.a = 0; }, envoyer3 = (de, a) => { if (a > de) { sc.tampon.addUpdateRange(de * 20, (a - de) * 20); sc.tampon.needsUpdate = true; } reveiller(); }, envoi = () => envoyer3(sc.de, sc.a);
  const hz = hasard2, TAU = Math.PI * 2;
  function gerbe(x, y, z, s) { // une colonne d'eau, sa couronne, les gouttes qui retombent, et une nappe d'écume qui se défait ; s : la taille d'une case
    if (calme.matches) return; debut();
    jet(V.nappe, x, .015, z, 0, 0, 0, .1, 2.6, .5 * s, 1.15 * s, BLANC, .9, 0, 0, PLAT, Math.random() * TAU, .25);
    jet(V.anneau, x, .02, z, 0, 0, 0, 0, 1.15, .2 * s, 1.6 * s, CLAIRE, .95, 0, 0, PLAT, Math.random() * TAU); jet(V.anneau, x, .02, z, 0, 0, 0, .18, 1.2, .1 * s, 1.05 * s, CLAIRE, .7, 0, 0, PLAT, Math.random() * TAU);
    for (let i = 0; i < 14; i++) { const k = i / 14, a = Math.random() * TAU, l = (1 - k) * .26 * s; jet(i % 2 ? V.eau : V.eau2, x, .05, z, Math.cos(a) * l, (3 + 7.6 * k) * s, Math.sin(a) * l, k * .05, hz(.7, .98), .2 * s, (.7 - .34 * k) * s, BLANC, 1, 14 * s, 0, 0, a, hz(-1, 1)); }
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + Math.random() * .4, v = hz(1, 1.8) * s; jet(i % 2 ? V.eau : V.eau2, x, .04, z, Math.cos(a) * v, hz(1.6, 3) * s, Math.sin(a) * v, 0, hz(.45, .7), .13 * s, .38 * s, BLANC, .95, 10 * s, 0, 0, a, 1); }
    for (let i = 0; i < 14; i++) { const a = Math.random() * TAU, v = hz(.5, 2.4) * s; jet(V.point, x, .1, z, Math.cos(a) * v, hz(4, 9.5) * s, Math.sin(a) * v, hz(0, .08), hz(.7, 1.15), hz(.03, .065) * s, .025 * s, CLAIRE, 1, 14 * s); }
    envoi();
  }
  function explosion(x, y, z, s, f = 1) { // éclair, boule de feu, fumée noire, éclats et braises
    if (calme.matches) return; debut(); const g = f >= 1;
    if (g) { jet(V.nappe, x, .015, z, 0, 0, 0, .05, 2, .5 * s, 1.1 * s, BLANC, .6, 0, 0, PLAT, Math.random() * TAU, .2); jet(V.anneau, x, .02, z, 0, 0, 0, 0, .75, .25 * s, 1.9 * s, CLAIRE, .95, 0, 0, PLAT, Math.random() * TAU); }
    for (let i = 0, n = g ? 8 : 2; i < n; i++) { const a = Math.random() * TAU, v = hz(.2, 1.15) * s; jet(i % 2 ? V.fumee : V.fumee2, x, y + .1 * s, z, Math.cos(a) * v, hz(1.2, 3.2) * s, Math.sin(a) * v - .4 * s, hz(.06, .24), hz(1, 1.8), .32 * s * f, hz(.75, 1.2) * s * f, i % 3 ? SOMBRE : CENDRE, .88, 0, 1.6, 0, a, hz(-.7, .7)); }
    for (let i = 0, n = g ? 10 : 4; i < n; i++) { const a = Math.random() * TAU, v = hz(.3, 2) * s; jet(i % 2 ? V.feu : V.feu2, x, y, z, Math.cos(a) * v, hz(.6, 3.6) * s, Math.sin(a) * v, hz(0, .08), hz(.38, .78), .3 * s * f, hz(.6, 1) * s * f, BLANC, 1, 0, 2.6, 0, a, hz(-1, 1)); }
    jet(V.lueur, x, y, z, 0, 0, 0, 0, .55, 1.5 * s * f, 2.6 * s * f, LUEUR, .75); jet(V.lueur, x, y, z, 0, 0, 0, 0, .16, 1 * s * f, 1.6 * s * f, VIF, 1); if (g) jet(V.eclat, x, y, z, 0, 0, 0, 0, .2, 1.1 * s, 2 * s, VIF, .9, 0, 0, 0, .3, .2);
    for (let i = 0, n = g ? 7 : 2; i < n; i++) { const a = Math.random() * TAU, v = hz(1, 3) * s; jet(V.debris, x, y, z, Math.cos(a) * v, hz(3, 7.5) * s, Math.sin(a) * v, 0, hz(.6, 1), .085 * s, .06 * s, SUIE, 1, 12 * s, 0, 0, a, hz(-9, 9)); }
    for (let i = 0, n = g ? 12 : 3; i < n; i++) { const a = Math.random() * TAU, v = hz(1, 4) * s; jet(V.point, x, y, z, Math.cos(a) * v, hz(2, 6.5) * s, Math.sin(a) * v, 0, hz(.45, 1), .05 * s, .015 * s, BRAISE, 1, 9 * s, .6); }
    envoi();
  }
  /** Le coup part, et tout le trajet est confié d'un coup à la carte graphique : obus, ombre, traînée. Rend la durée en secondes. */
  function obus(A, B, s0, s1) {
    const d = Math.hypot(B.x - A.x, B.z - A.z), t = calme.matches ? 0 : .42 + d * .012, g = 22, vx = (B.x - A.x) / t, vz = (B.z - A.z) / t, vy = .5 * g * t; if (!t) return 0;
    debut(); jet(V.ombre, A.x + .3, .02, A.z + .3, vx, 0, vz, 0, t, .3, .24, NUIT, .5, 0, 0, PLAT);
    for (let i = 1; i < 27; i++) { const u = i / 27 * t; jet(i % 2 ? V.fumee : V.fumee2, A.x + vx * u, vy * u - .5 * g * u * u, A.z + vz * u, 0, .2, 0, u, .55, .13, .34, CLAIRE, .5, 0, 0, 0, i * 2, 1); }
    jet(V.obus, A.x, 0, A.z, vx, vy, vz, 0, t, .34, .34, BLANC, 1, g, 0, OBUS);
    jet(V.lueur, A.x, .2, A.z, 0, 0, 0, 0, .2, .7 * s0 + .2, 1.1 * s0 + .3, ECLAT, .7); for (let i = 0; i < 5; i++) { const a = Math.random() * TAU; jet(i < 2 ? V.feu : V.fumee, A.x, .2, A.z, vx * .12 + Math.cos(a) * .7 * s0, 1, vz * .12 + Math.sin(a) * .7 * s0, 0, i < 2 ? .22 : hz(.5, .8), .2 * s0 + .06, .7 * s0 + .1, i < 2 ? BLANC : CLAIRE, .8, 0, 2, 0, a, 1); }
    envoi(); return t;
  }
  /** Bouées, viseur, empreinte, foyers : tout ce qui reste posé. */
  function poserMarques() {
    if (!sc) return; const H0 = (i, k) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); }, q = sc.tab; let n = 0, f = MARQUES;
    if (p?.pret && vise !== null && !p.fini) { const [x, z, s] = lieu('sien', vise); grain(n++, V.viseur, x, .05, z, 0, 0, 0, 0, 0, .78 * s, 0, BLANC, p.tour ? 1 : .7, 0, 0, PLAT, 0, .05); }
    if (sc.attend !== null) { const [x, z, s] = lieu('sien', sc.attend); grain(n++, V.anneau, x, .05, z, 0, 0, 0, 0, 0, .5 * s, 0, [1, .82, .25], 1, 0, 0, PLAT, 0, .25); }
    if (sc.pas) for (const [c, non] of sc.pas) { const [x, z, s] = lieu('moi', c); grain(n++, V.carre, x, .02, z, 0, 0, 0, 0, 0, .5 * s, 0, non ? ROUGE : CLAIRE, non ? .75 : .42, 0, 0, PLAT); }
    if (p?.pret) for (const { cote, c, ok } of sc.poses) {
      const [x, z, s] = lieu(cote, c), noye = ok && sc.finis.has(cote + c), petit = cote === 'moi'; grain(n++, !ok ? V.rate : noye ? V.noye : V.but, x, ok && petit ? .2 * s : .03, z, 0, 0, 0, 0, 0, (!ok ? .36 : noye ? .35 : petit ? .44 : .47) * s, 0, BLANC, 1, 0, 0, PLAT);
      if (!ok || noye) continue; const y = .1 * s, Z = z - .16 * s, q = s * (petit ? 1.12 : 1); // un foyer derrière la bouée : lueur, flammes, braises, fumée qui file dans le vent
      grain(f++, V.lueur, x, y, Z, 0, 0, 0, 0, 0, .62 * q, 0, LUEUR, .55, 0, 0, 0, 0, .09);
      for (let k = 0; k < 2; k++) grain(f++, k ? V.fumee : V.fumee2, x + (H0(c, k) - .5) * .14 * s, y, Z - .16 * s, (.26 + H0(c, k + 9) * .16) * s, .8 * s, -.42 * s, -H0(c, k) - k * 1.4, -2.8, .13 * q, .52 * q, FUMEE, .72, 0, 0, 0, H0(c, k + 3) * 6, .9);
      for (let k = 0; k < 3; k++) grain(f++, V.flamme, x + (k - 1) * .12 * s + (H0(c, k + 5) - .5) * .05 * s, y, Z - (k === 1 ? .12 : .03) * s, .03 * s, .16 * s, -.09 * s, -H0(c, k + 4), -.5 - .2 * H0(c, k + 6), .26 * q, (k === 1 ? .42 : .32) * q, BLANC, .95, 0, 0, 0, (H0(c, k + 7) - .5) * .5, 0);
    }
    for (let i = n; i < sc.nm; i++) q[i * 20 + 7] = .001; for (let i = f; i < sc.nf; i++) q[i * 20 + 7] = .001;
    const a = Math.max(n, sc.nm), b = Math.max(f, sc.nf); sc.nm = n; sc.nf = f; envoyer3(0, a); if (b > MARQUES) envoyer3(MARQUES, b);
  }

  // --- L'œil, fixe, et la place de chaque mer à l'écran ---
  const loin = c => H / c.e / 2 / Math.tan(CHAMP / 2);
  const projeter = (x, z, c, y = 0) => { const D = loin(c), s = Math.sin(PHI), k = Math.cos(PHI), f = c.e * D / (D - y * s - z * k); return [c.ax + x * f, c.ay + (z * s - y * k) * f]; };
  function toucher(sx, sy) { const c = sc.cam, D = loin(c), k = (sy - c.ay) / (c.e * D), z = k * D / (Math.sin(PHI) + k * Math.cos(PHI)); return [(sx - c.ax) * (D - z * Math.cos(PHI)) / (c.e * D), z]; }
  const lieu = (cote, c) => { const g = sc.mers[cote], s = g.scale.x; return [g.position.x + (c % 10 - 4.5) * s, g.position.z + (Math.floor(c / 10) - 4.5) * s, s]; };
  function caler(g, R, gauche, haut) { // place une mer, avec la marge de ses repères, au milieu du rectangle
    let s = 1, x = 0, z = 0; const c = sc.cam;
    for (let i = 0; i < 14; i++) { const a = projeter(x - gauche * s, z - haut * s, c), b = projeter(x + 5.13 * s, z - haut * s, c), d = projeter(x - gauche * s, z + 5.13 * s, c), f = projeter(x + 5.13 * s, z + 5.13 * s, c), x0 = Math.min(a[0], d[0]), x1 = Math.max(b[0], f[0]), k = Math.min(R.w / (x1 - x0), R.h / (d[1] - a[1])); s *= k; x += (R.x + R.w / 2 - (x0 + x1) / 2) / c.e; z += (R.y + R.h / 2 - (a[1] + d[1]) / 2) / (c.e * Math.sin(PHI)); }
    g.position.set(x, 0, z); g.scale.setScalar(s);
  }
  function mesures() {
    if (!el || !p) return;
    const cle = `${el.clientWidth}x${el.clientHeight}x${!!p.pret}`; if (cle === taille) return; taille = cle;
    const r = el.getBoundingClientRect(), tete = el.querySelector('.tete').getBoundingClientRect().bottom - r.top, haut = Math.round(tete - 30);
    zone.style.top = haut + 'px'; W = el.clientWidth; H = el.clientHeight - haut;
    if (!sc || !W || H < 50) return;
    const rect = q => { const b = el.querySelector(q).getBoundingClientRect(); return { x: b.left - r.left + 3, y: b.top - r.top - haut + 2, w: b.width - 7, h: b.height - 4 }; }, o = sc.oeil, g = sc.mers, e = W / 11;
    sc.cam = { e, ax: W / 2, ay: H / 2 }; const D = loin(sc.cam); o.aspect = W / H; o.near = Math.max(1, D - 16); o.far = D + 22; o.position.set(0, D * Math.sin(PHI), D * Math.cos(PHI)); o.lookAt(0, 0, 0); o.updateProjectionMatrix(); o.updateMatrixWorld();
    const avant = sc.cadre, R = rect('.cadre'); g.sien.visible = !!p.pret; g.moi.lettres.visible = !p.pret;
    if (p.pret) { caler(g.sien, R, 5.72, 5.66); caler(g.moi, rect('.mini'), 5.13, 5.13); } else caler(g.moi, R, 5.72, 5.66);
    const s = sc.soleil.shadow.camera, h = H / W * 5.9; Object.assign(s, { left: -h, right: h, top: h, bottom: -h, near: 1, far: 45 }); s.updateProjectionMatrix(); // tout l'écran tient dans l'ombre
    dimensions();
    const t = p.pret ? 'sien' : 'moi', G = g[t], S = G.scale.x, P = (x, z) => projeter(G.position.x + x * S, G.position.z + z * S, sc.cam), a = P(-5, -5), b = P(5, -5), d = P(-5, 5), f = P(5, 5), m = (a[0] + d[0]) / 2, n = (b[0] + f[0]) / 2;
    Object.assign(mer.style, { left: m + 'px', width: n - m + 'px', top: a[1] + haut + 'px', height: d[1] - a[1] + 'px' });
    sc.ban = ['.cadre', '.mini'].map(q => { const b = el.querySelector(q).getBoundingClientRect(); return Math.round(b.top - r.top + b.height / 2); });
    sc.cadre = { pret: !!p.pret, H, haut, moi: (() => { const q = projeter(g.moi.position.x, g.moi.position.z, sc.cam); return [q[0] / W, 1 - q[1] / H, g.moi.scale.x]; })() };
    // du placement à la bataille : la grande mer se resserre vers sa place
    let zoom = null; if (avant && !avant.pret && p.pret && avant.H === H) { const [x1, y1, s1] = sc.cadre.moi, [x0, y0, s0] = avant.moi; zoom = [x1, y1, s0 / s1, y0 - y1]; }
    sc.acuire = true; sc.zoom = zoom; poserMarques(); reveiller();
  }
  /** L'eau est douce : elle se calcule en plus petit, et s'allège avec le reste quand le téléphone peine. */
  function dimensions() { const { rendu, dpr, images, u } = sc, fin = Math.min(1, dpr * .42); rendu.setPixelRatio(dpr); rendu.setSize(W, H); const l = rendu.domElement.width, h = rendu.domElement.height; [...images, sc.cuve].forEach(i => i.setSize(l, h)); [sc.flot, sc.masque].forEach(i => i.setSize(Math.round(W * fin), Math.round(H * fin))); u.uL.value.set(W / sc.cam.e * 1.05, H / sc.cam.e * 1.05); sc.acuire = true; }

  // --- Le temps : chaque image de l'écran est dessinée, et tout se règle sur l'heure, jamais sur le nombre d'images ---
  function boucle(t) {
    if (!sc) return; sc.rid = 0; const dt = t - sc.dernier, A = sc.anims; sc.dernier = t;
    if (!calme.matches) sc.u.uT.value += Math.min(dt, 250) / 1000;
    for (let i = A.length - 1; i >= 0; i--) { const a = A[i]; if (a.d < 0) a.d = t; const k = a.ms ? Math.min(1, (t - a.d) / a.ms) : 1; if (a.fini) { A.splice(i, 1); continue; } a.f(k, Math.min(dt, 60)); if (k === 1) { A.splice(i, 1); a.ok(); } }
    if (!sc) return;
    if (sc.acuire) { const z = sc.zoom, c = sc.acuire; sc.zoom = null; if (c === true) cuire(z ? 520 : 0, z); else cuire(0, null, c); }
    if (sc.tremble) { const q = sc.tremble *= Math.exp(-dt / 90); if (q < .004) sc.tremble = 0; const o = sc.oeil; zone.firstChild.style.transform = sc.tremble ? `translate(${(Math.random() - .5) * q * 60}px,${(Math.random() - .5) * q * 60}px)` : ''; }
    dessiner();
    // téléphone à la peine : moins de points, une marche à la fois
    if (dt > 4 && dt < 120 && !A.length) { sc.som += dt; if (++sc.nb >= 40) { const m = sc.som / sc.nb; sc.nb = sc.som = 0; sc.mou = m > 20 ? sc.mou + 1 : 0; if (sc.mou > 2 && sc.dpr > 1.25) { qualite = sc.dpr = Math.max(1.25, sc.dpr - .5); sc.mou = -1; dimensions(); } } }
    if (A.length || sc.acuire || !calme.matches && !sc.cache) sc.rid = requestAnimationFrame(boucle);
  }
  function reveiller() { if (sc && !sc.rid && !document.hidden) { sc.dernier = performance.now() - 16; sc.rid = requestAnimationFrame(boucle); } }
  const anime = (ms, f) => new Promise(ok => { if (!sc) return ok(); sc.anims.push({ ms, f, ok, d: -1, fini: false }); reveiller(); });
  const attendre = ms => calme.matches ? pause(Math.min(ms, 120)) : anime(ms, () => {}); // au rythme des images

  // --- Ce qui est posé sur l'eau ---
  /** Un bateau vivant est dessiné à chaque image ; les autres sont cuits dans le décor. */
  function vivant(g, oui) { g.vivant = oui; g.corps.layers.set(oui ? 0 : 1); g.ecume.layers.set(oui ? 0 : 1); g.ombre.visible = oui; g.halo.visible = !oui && !g.coule; }
  function disposer(q, fondu = 0) {
    if (!sc) return; const f = q.pret ? q.flotte : flotte;
    f.forEach((b, k) => { const g = sc.navires.moi[k]; if (g.occupe) return; placer(g, b); couler(g, q.pret && cases(b).every(c => q.recus.includes(c)) ? 1 : 0); vivant(g, false); });
    for (let k = 0; k < 5; k++) { const b = q.sienne[k]; let g = sc.navires.sien[k]; if (!b) { if (g) { sc.mers.sien.remove(g); sc.navires.sien[k] = null; } continue; } if (g?.occupe) continue; g ??= sc.navires.sien[k] = bateau('sien', k); placer(g, b); couler(g, b.coule ? 1 : 0); vivant(g, false); }
    const miennes = new Set(q.pret ? q.flotte.flatMap(cases) : []); sc.poses = [...q.tirs.filter(t => !t.attend).map(t => ({ cote: 'sien', c: t.c, ok: t.ok })), ...q.recus.map(c => ({ cote: 'moi', c, ok: miennes.has(c) }))]; finis(); poserMarques();
    if (fondu) { cuire(fondu); } else sc.acuire = true; reveiller();
  }
  function finis() { sc.finis = new Set(); for (const n of ['moi', 'sien']) sc.navires[n].forEach(g => { if (g?.coule && g.b) cases(g.b).forEach(c => sc.finis.add(n + c)); }); }

  // --- Placement : on glisse un bateau, on le touche pour le tourner ---
  const enMer = e => { const r = zone.getBoundingClientRect(), g = sc.mers[p.pret ? 'sien' : 'moi'], [x, z] = toucher(e.clientX - r.left, e.clientY - r.top), s = g.scale.x; return [(x - g.position.x) / s + 5, (z - g.position.z) / s + 5]; };
  const peutViser = () => sc && p?.pret && p.autrePret && !p.fini, peutTirer = () => peutViser() && p.tour && !attente && !file;
  function appui(e) {
    if (!sc || !p || p.fini || tenu || e.button) return;
    const [x, y] = enMer(e);
    if (!p.pret && !attente) {
      let k = -1, m = .95; flotte.forEach((b, i) => { for (const c of cases(b)) { const d = Math.max(Math.abs(c % 10 + .5 - x), Math.abs(Math.floor(c / 10) + .5 - y)); if (d < m) { m = d; k = i; } } }); if (k < 0) return;
      const b = flotte[k], [cx, cz] = ou(b); tenu = { id: e.pointerId, k, dx: x - 5 - cx, dz: y - 5 - cz, x: e.clientX, y: e.clientY, bouge: false };
    } else if (peutViser()) { tenu = { id: e.pointerId, vise: true }; viserEn(x, y); }
    if (tenu) try { mer.setPointerCapture(e.pointerId); } catch {}
  }
  function viserEn(x, y) { const c = borne(Math.floor(y), 0, 9) * 10 + borne(Math.floor(x), 0, 9); if (c !== vise && !p.tirs.some(t => t.c === c)) { vise = c; vibrer(4); dessinerVise(); } }
  function bouge(e) {
    if (e.pointerId !== tenu?.id || !sc) return;
    const [x, y] = enMer(e);
    if (tenu.vise) { if (peutViser()) viserEn(x, y); return; }
    if (!tenu.bouge) { if (Math.hypot(e.clientX - tenu.x, e.clientY - tenu.y) < 8) return; tenu.bouge = true; lever(tenu); }
    const b = flotte[tenu.k], m = (b.n - 1) / 2, px = borne(x - 5 - tenu.dx - (b.v ? 0 : m), -4.5, b.v ? 4.5 : 5.5 - b.n) + 4.5, py = borne(y - 5 - tenu.dz - (b.v ? m : 0), -4.5, b.v ? 5.5 - b.n : 4.5) + 4.5;
    tenu.vx = px - 4.5 + (b.v ? 0 : m); tenu.vz = py - 4.5 + (b.v ? m : 0);
    const c = { ...b, p: Math.round(py) * 10 + Math.round(px) }; if (c.p !== tenu.cible?.p) { tenu.cible = c; tenu.ok = libre(c, tenu.k); vibrer(3); empreinte(c, tenu.k); sc.navires.moi[tenu.k].corps.material = tenu.ok ? sc.bois : sc.rouge; }
  }
  function lever(t) { // le bateau monte sous le doigt et suit en douceur
    const g = sc.navires.moi[t.k]; g.occupe = t; vivant(g, true); g.ecume.visible = false; salir(g); t.vx = g.position.x; t.vz = g.position.z; let v = 0;
    const a = { ms: 1e9, d: -1, fini: false, ok() {}, f: (_, dt) => { if (tenu !== t) { a.fini = true; return; } const k = 1 - Math.exp(-dt / 30), dx = (t.vx - g.position.x) * k; g.position.x += dx; g.position.z += (t.vz - g.position.z) * k; g.position.y += (.6 - g.position.y) * k; v = mel(v, borne(dx * 1.6, -.35, .35), .25); g.rotation.z = -v * .6; porter(g); } }; sc.anims.push(a); reveiller();
  }
  /** L'ombre reste sur l'eau, et s'écarte quand le bateau monte. */
  function porter(g) { const y = g.position.y; g.ombre.position.set(.32 * y + .07, .02 - y, .34 * y + .08).applyAxisAngle(AXE ??= new T3.Vector3(0, 1, 0), -g.rotation.y); g.ombre.position.y = .02 - y; }
  let AXE = null;
  function empreinte(b, k) { if (!b) sc.pas = null; else { const autres = occupees(k); sc.pas = cases(b).map(c => [c, autres.has(c)]); } poserMarques(); }
  function rejoindre(k, b, ms = 200, saut = 0) { // un bateau glisse jusqu'à sa place et se repose
    const g = sc.navires.moi[k], n = g.occupe = {}, [x, z] = ou(b), X = g.position.x, Y = g.position.y, Z = g.position.z, a0 = g.rotation.y, a1 = b.v ? Math.PI / 2 : 0; if (!g.vivant) { vivant(g, true); salir(g); } g.ecume.visible = false; g.corps.material = sc.bois; g.corps.rotation.set(0, 0, 0);
    return anime(calme.matches ? 0 : ms, q => { if (g.occupe !== n) return; const t = doux(q); g.position.set(mel(X, x, t), mel(Y, 0, t) + saut * Math.sin(Math.PI * q), mel(Z, z, t)); g.rotation.set(0, mel(a0, a1, t), 0); porter(g); if (q < 1) return; g.occupe = null; g.ecume.visible = true; g.b = b; vivant(g, false); salir(g); const m = sc.mers.moi, s = m.scale.x; if (!calme.matches) { debut(); jet(V.anneau, m.position.x + x * s, .02, m.position.z + z * s, 0, 0, 0, 0, .7, .3 * s, .6 * b.n * s, CLAIRE, .6, 0, 0, PLAT); envoi(); } });
  }
  function lache(e) {
    if (e.pointerId !== tenu?.id) return; const g = tenu; tenu = null; if (g.vise || !sc) return;
    const b = flotte[g.k]; empreinte(null);
    if (g.bouge) { const ok = g.cible && g.ok; if (ok) flotte[g.k] = g.cible; rejoindre(g.k, flotte[g.k], ok ? 150 : 240); if (ok) { vibrer(8); son('clapot', { vol: .7 }, 'mer'); } else { vibrer([12, 40, 12]); Sons.jouer('refus'); } }
    else { // tourner : sur place, ou à la position libre la plus proche
      const [x0, y0] = ou(b), v = !b.v; let m = null, dm = 99;
      for (let c = 0; c < 100; c++) { const t = { ...b, v, p: c }; if (!libre(t, g.k)) continue; const [x, y] = ou(t), d = Math.hypot(x - x0, y - y0) + (x + y) * 1e-4; if (d < dm) { m = t; dm = d; } }
      if (m) { flotte[g.k] = m; rejoindre(g.k, m, 220, .35); vibrer(8); son('clapot', { vol: .6 }, 'mer'); }
    }
    memoriser();
  }
  function lacheTout() { const g = tenu; tenu = null; if (!g || g.vise || !sc) return; empreinte(null); if (g.bouge) rejoindre(g.k, flotte[g.k]); }
  function clavier(e) {
    const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -10, ArrowDown: 10 }[e.key];
    if (d && peutViser()) { e.preventDefault(); let c = vise ?? 44; do { const x = c % 10 + (d % 10), y = Math.floor(c / 10) + Math.trunc(d / 10); if (x < 0 || x > 9 || y < 0 || y > 9) return; c = y * 10 + x; } while (p.tirs.some(t => t.c === c)); vise = c; dessinerVise(); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tirer(); }
  }

  // --- Tirs ---
  function dessinerVise() { // on peut viser d'avance, pendant que l'autre joue
    if (!p?.pret) return; const oui = vise !== null && peutTirer(), b = el.querySelector('.feu');
    poserMarques(); if (b.disabled === oui) b.disabled = !oui;
    poserTexte(b, p.fini ? '' : !p.autrePret ? 'En attente…' : enVol ? 'Feu !' : p.tour && !file ? (oui ? `Tirer en ${nomCase(vise)}` : 'Choisis une case') : `${S.autre} vise…`);
  }
  function tirer() {
    if (vise === null || !peutTirer()) return;
    const c = vise, jeton = passage, mien = enVol = { c, e: null }; vise = null; vibrer([14, 30, 8]); file++;
    suite = suite.then(() => tir(c, true, jeton, mien)).catch(rate).then(() => { if (jeton === passage) { file--; enVol = null; finir(p, true); } });
    jouer('bataille', { t: 'tir', c }, q => { q.tirs.push({ c, attend: true }); q.tour = false; });
  }
  const rate = e => { console.warn(e); };
  /** Un obus part et retombe sur la case ; l'effet attend la réponse du serveur. La main passe dès l'impact : le spectacle finit tout seul. */
  async function tir(c, moi, jeton, mien, e) {
    const ok = () => jeton === passage && sc;
    if (!ok()) { while (mien && !mien.e && attente && jeton === passage) await pause(40); if (jeton === passage && (e ??= mien?.e)) verdict(e); return; }
    son('canon', moi ? {} : { vol: .6, vitesse: .82 }, 'tir');
    const [x, z, s] = lieu(moi ? 'sien' : 'moi', c), g = moi ? sc.navires.moi.find(n => !n.coule) ?? sc.navires.moi[0] : null, m = sc.mers.moi, n = sc.mers.sien; // le mien part d'un de mes bateaux ; l'autre vient du large, sans rien trahir
    const A = moi ? { x: m.position.x + g.position.x * m.scale.x, z: m.position.z + g.position.z * m.scale.x } : { x: n.position.x, z: n.position.z - 6.4 };
    if (e && !moi && e.coule !== null) { const b = sc.navires.moi[e.coule]; b.occupe = b; vivant(b, true); porter(b); salir(b); } // celui qui va couler sort du décor avant l'impact
    await attendre(1000 * obus(A, { x, z }, moi ? m.scale.x : 1, s)); if (!ok()) return;
    if (mien && !mien.e && attente) { sc.attend = c; poserMarques(); while (!mien.e && attente && jeton === passage) await pause(20); if (!ok()) return; sc.attend = null; poserMarques(); }
    e ??= mien?.e; if (!e) return; // le serveur n'a pas pris ce coup
    impact(e, x, z, s, moi ? 'sien' : 'moi', ok); await attendre(e.touche ? 200 : 140);
  }
  function impact(e, x, z, s, cote, ok) {
    const q = p, moi = cote === 'sien', f = moi ? 1 : s ** .45, poser = () => { if (!sc.poses.some(t => t.cote === cote && t.c === e.c)) sc.poses.push({ cote, c: e.c, ok: e.touche }); };
    verdict(e); poser(); 
    if (!e.touche) { son('gerbe', { vol: .95 }, 'eau'); gerbe(x, 0, z, f); poserMarques(); return; }
    son('explosion', {}, e.coule === null ? 'touchee' : 'coule'); explosion(x, .2 * s, z, f); poserMarques(); if (!calme.matches) sc.tremble = moi ? .1 : .14;
    if (e.coule !== null) naufrage(e.coule, cote, moi ? q.sienne[e.coule] : q.flotte[e.coule], f, ok);
  }
  /** Coulé : il se montre, les explosions courent le long du bord, il se couche et s'enfonce. */
  async function naufrage(k, cote, b, f, ok) {
    if (!b) return; let g = sc.navires[cote][k]; const neuf = !g; if (neuf) { g = sc.navires[cote][k] = bateau(cote, k); placer(g, b); }
    const mien = g.occupe = {}, suis = () => ok() && g.occupe === mien, cs = cases(b), fin = () => { g.occupe = null; couler(g, 1); vivant(g, false); finis(); poserMarques(); salir(g); };
    if (calme.matches) return fin();
    vivant(g, true); couler(g, .001); porter(g); let i = 0; son('bulles', { vol: .8, quand: .35 });
    await anime(1250, t => { if (!suis()) return; if (i < cs.length && t > .05 + i * .07) { const [X, Z, s] = lieu(cote, cs[i]); explosion(X, .3 * s, Z, f, .6); if (i === 2) son('explosion', { vol: .5, vitesse: 1.15 }); i++; } if (neuf && t < .12) g.corps.position.y = -.5 * (1 - t / .12); else couler(g, Math.max(.001, (t - .12) / .88)); });
    if (suis()) fin();
  }
  function verdict(e) {
    if (sc) el.style.setProperty('--ban', (e.j ? sc.ban[1] : sc.ban[0]) + 'px'); // le mot s’affiche sur l’autre mer, jamais sur la case touchée
    if (e.coule !== null) { banniere(e.j ? 'Coulé !' : `${NOMS_B[e.coule]} perdu`); vibrer(e.j ? [20, 30, 60] : [90, 50, 90]); }
    else if (e.touche) { if (e.j) banniere('Touché !'); vibrer(e.j ? 30 : 70); }
    titre(null, recit(p, e, true)); if (!sc) Sons.jouer(e.coule !== null ? 'coule' : e.touche ? 'touchee' : 'eau');
    if (e.j && e.coule !== null) el.querySelectorAll('.coques span')[e.coule].classList.add('coule');
  }

  // --- L'affichage suit les animations ---
  function titre(t, s) { const e = el.querySelector('.etat'); if (t !== null) poserTexte(e.querySelector('b'), t); if (s !== null) poserTexte(e.querySelector('small'), s); }
  function recit(q, d, vif) {
    if (q.fini && !vif) return '';
    if (!vif && !q.tour && !S.present) return 'Hors ligne, la partie attend';
    if (d?.t !== 'tir') return q.tour ? 'Choisis une case, puis tire' : 'Choisit sa première cible';
    const r = d.coule !== null ? `${NOMS_B[d.coule]} coulé` : d.touche ? 'touché' : 'dans l’eau';
    return d.j ? `${nomCase(d.c)} : ${r}` : `${S.autre} en ${nomCase(d.c)} : ${r}`;
  }
  function maj(q) {
    if (!q || !el) return;
    const neuve = manche !== q.id, tourne = p && !neuve && !p.tour && q.tour, n = q.evts.at(-1)?.n ?? 0, pose = p && !neuve && !p.pret && q.pret;
    p = q;
    if (neuve) {
      if (manche) { passage++; suite = Promise.resolve(); file = 0; if (sc) { sc.anims.length = 0; sc.attend = sc.pas = null; sc.navires.moi.forEach(g => { g.occupe = null; }); sc.navires.sien.forEach((g, k) => { if (g) sc.mers.sien.remove(g); sc.navires.sien[k] = null; }); sc.u.uMix.value = 1; } neuf = ''; }
      manche = q.id; vise = tenu = enVol = null; flotte = null; vu = n;
      try { const s = JSON.parse(sessionStorage.flotte); if (s.id === q.id && s.flotte.length === 5) flotte = s.flotte; } catch {}
      flotte ??= auHasard(); if (q.pret) flotte = q.flotte; else memoriser();
      phase(q); disposer(q); return finir(q);
    }
    phase(q); if (pose) disposer(q);
    const jeton = passage;
    for (const e of q.evts) if (e.n > vu) {
      if (e.t !== 'tir') continue;
      if (e.j && enVol && !enVol.e && enVol.c === e.c) { enVol.e = e; continue; } // la réponse à l'obus qui vole
      file++; const num = e.n;
      suite = suite.then(() => { if (jeton !== passage) return; if (vu - num > 3) { if (sc) disposer(p); return; } return tir(e.c, e.j, jeton, null, e); }).catch(rate).then(() => { if (jeton === passage) file--; }); // trop de retard : on ne montre que la fin
    }
    vu = Math.max(vu, n); majEntete(el, q, neuf || (S.present ? 'En ligne' : '')); dessinerVise();
    suite = suite.then(() => { if (jeton === passage && p === q && !file) return finir(q, tourne); });
  }
  function phase(q) { el.classList.toggle('pose', !q.pret); mer.setAttribute('aria-label', q.pret ? 'La mer d’en face' : 'Ta flotte'); mesures(); } // placement ou bataille : la page change de forme
  function finir(q, sonne) {
    if (!q || p !== q || file) return;
    const reste = q.sienne.filter(b => !b?.coule).length, d = q.evts.at(-1), b = el.querySelector('.feu');
    neuf = !q.pret ? (q.autrePret ? 'Flotte en mer' : 'Place sa flotte') : !q.autrePret ? 'Place sa flotte' : `${reste} navire${reste > 1 ? 's' : ''} à flot`; majEntete(el, q, neuf);
    if (!q.pret) { titre('Ta flotte', 'Glisse, ou touche pour tourner'); b.disabled = false; poserTexte(b, 'Prêt'); return majFin(el, q); }
    el.querySelectorAll('.coques span').forEach((s, i) => s.classList.toggle('coule', !!q.sienne[i]?.coule));
    if (q.tirs.some(x => x.c === vise)) vise = null;
    if (sc && !attente && (sc.poses.length !== q.tirs.length + q.recus.length || q.sienne.some((s, k) => !!s !== !!sc.navires.sien[k]))) disposer(q, 400);
    titre(q.fini ? 'Manche finie' : !q.autrePret ? 'Flotte en mer !' : q.tour ? 'À toi de tirer' : `Au tour de ${S.autre}`, !q.autrePret ? `${S.autre} place encore ses bateaux` : recit(q, d));
    if (sonne && q.tour && !q.fini && !document.hidden) { vibrer(20); Sons.jouer('tour'); }
    dessinerVise(); majFin(el, q); dormir(q);
  }
  function dormir(q) { if (!sc) return; clearTimeout(sc.nuit); sc.cache = false; if (q.fini) { const s = sc; s.nuit = setTimeout(() => { s.cache = true; }, 2600); } reveiller(); } // sous l'écran de fin, la mer s'arrête
  function clic(e) {
    const b = e.target.closest('button'); if (!b || !p) return;
    if (b.classList.contains('melanger')) { if (p.pret || tenu) return; flotte = auHasard(); memoriser(); vibrer(8); son('clapot', {}, 'mer'); if (sc) flotte.forEach((f, k) => rejoindre(k, f, 340 + k * 35, .8)); }
    else if (b.classList.contains('feu')) {
      if (p.pret) return tirer();
      if (attente || tenu) return; const f = flotte; Sons.jouer('depart'); vibrer(15); jouer('bataille', { t: 'flotte', flotte: f.map(({ p, v }) => ({ p, v })) }, q => { q.pret = true; q.flotte = f; });
    }
  }
  return { monter, maj, demonter, precharger, couleur: () => '#cfe8ef' };
})();
