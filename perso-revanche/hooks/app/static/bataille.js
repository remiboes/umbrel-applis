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
      batir(); disposer(p); cuire(); chauffer(); sc.rendu.render(sc.scene, sc.oeil); zone.querySelector('.attend').remove(); finir(p); dessinerVise();
    }).catch(e => { if (jeton !== passage) return; console.warn(e); const a = zone.querySelector('.attend'); if (a) a.textContent = navigator.onLine ? 'Ce téléphone n’arrive pas à afficher la mer.' : 'Pas de connexion. Reviens dans un instant.'; });
  }
  const redim = () => { taille = ''; if (p) mesures(); };
  function demonter() {
    passage++; removeEventListener('resize', redim); document.removeEventListener('visibilitychange', reveiller);
    el.onclick = null; p = null; tenu = null;
    if (!sc) return;
    cancelAnimationFrame(sc.rid); clearTimeout(sc.nuit); const s = sc; sc = null;
    s.scene.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material) { o.material.map?.dispose(); o.material.uniforms?.uAtlas?.value.dispose(); o.material.dispose(); } });
    for (const l of [s.geos.moi, s.geos.sien]) for (const g of l) if (g) { g.corps.dispose(); g.ecume.dispose(); }
    s.images.forEach(i => i.dispose()); s.u.uHoule.value.dispose(); s.epave.dispose(); s.rouge.dispose(); s.soleil.shadow.map?.dispose(); s.rendu.dispose(); s.rendu.forceContextLoss(); s.rendu.domElement.remove();
  }

  // --- Les bateaux : une seule pièce chacun, les couleurs sont dans les sommets ---
  const PEINTURE = {
    moi: { coque: '#eef2f4', liston: '#f5512b', fond: '#a5321b', pont: '#cf9f6a', sup: '#ffffff', gris: '#a9b7c4', sombre: '#3a495e', vitre: '#1d3a5c', accent: '#f5512b', piste: '#56657a', marque: '#f7f4ea', sub: '#6d7f93' },
    sien: { coque: '#24498a', liston: '#f5b53d', fond: '#0d2148', pont: '#6f8fc4', sup: '#c6d6ef', gris: '#7f9bd0', sombre: '#10264e', vitre: '#0b1a38', accent: '#f5b53d', piste: '#1c3766', marque: '#dbe7fb', sub: '#2f4f8c' },
  };
  function peindre3(g, c) { // même forme pour toutes : points, normales, couleurs
    const n = g.index ? g.toNonIndexed() : g; if (n !== g) g.dispose(); n.deleteAttribute('uv');
    const q = new T3.Color(c), a = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = q.r; a[i + 1] = q.g; a[i + 2] = q.b; }
    n.setAttribute('color', new T3.BufferAttribute(a, 3)); return n;
  }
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
      for (const [x, z, a] of [[1.62, -.06, .5], [1.25, -.12, .5], [.88, -.24, .7], [-1.72, .22, 1.1], [-1.05, .28, 1.1], [-.6, .29, 1.1]]) g.push(...avion(c, x, m + .002, z, a));
      return { g, ecume: h.ecume };
    },
    c => { // le croiseur : trois tourelles, deux cheminées
      const h = coque(3.78, .56, .22, { nez: .46, elance: .26 }, c), y = .18, g = [...h.g];
      g.push(...tourelle(c, 1.12, y, 1.05), pave(c.sup, .3, .09, .3, .78, y), ...tourelle(c, .76, y + .09, 1.05), ...tourelle(c, -1.28, y, 1.05, -1));
      g.push(pave(c.sup, 1.5, .1, .36, -.25, y), pave(c.sup, .5, .14, .3, .3, y + .1), pave(c.vitre, .1, .045, .285, .515, y + .165, 0, .01), pave(c.sup, .3, .12, .22, .24, y + .24), pave(c.vitre, .06, .04, .2, .37, y + .28, 0, .01), ...mat(c, .16, y + .34, .34));
      for (const x of [-.2, -.62]) g.push(tube(c.gris, .085, .1, .2, x, y + .1, 0, 18), tube(c.accent, .088, .088, .05, x, y + .26, 0, 18), tube(c.sombre, .08, .086, .05, x, y + .31, 0, 18));
      g.push(...canot(c, -.2, y + .15, .2), ...canot(c, -.2, y + .15, -.2), ...canot(c, -.6, y + .15, .2), ...canot(c, -.6, y + .15, -.2), pave(c.gris, .16, .07, .2, -.95, y + .1), barre(c.sombre, .012, .2, -1.05, y + .17, .04), barre(c.sombre, .012, .2, -1.05, y + .17, -.04), pave(c.gris, .12, .03, .06, 1.5, y), pave(c.gris, .1, .03, .18, -1.68, y));
      return { g, ecume: h.ecume };
    },
    c => { // le sous-marin : un fuseau presque noyé, un kiosque
      const N = 28, pts = []; for (let i = 0; i <= N; i++) { const u = i / N, r = u < .3 ? Math.sin(u / .3 * Math.PI / 2) ** .7 : u > .78 ? Math.cos((u - .78) / .22 * Math.PI / 2) ** .55 : 1; pts.push(new T3.Vector2(Math.max(.004, .235 * r), (u - .5) * 2.74)); }
      const cc = { ...c, coque: c.sub, liston: c.sub, fond: c.sub, pont: c.sub }, h = coque(2.74, .44, .05, { nez: .3, poupe: .1, tonture: 0, elance: 0 }, cc), y = .13, g = [peindre3(new T3.LatheGeometry(pts, 24).rotateZ(-Math.PI / 2).scale(1, .85, 1).translate(0, -.03, 0), c.sub)];
      g.push(pave(c.sombre, 1.9, .035, .16, .02, y, 0, .015), pave(c.sub, .52, .2, .15, .28, y + .02, 0, .07), pave(c.sombre, .4, .02, .09, .28, y + .215, 0, .008), pave(c.accent, .05, .06, .152, .5, y + .12, 0, .01), barre(c.sub, .016, .44, .34, y + .15, 0, 'z'), pave(c.sub, .14, .018, .46, .34, y + .14, 0, .008));
      g.push(tube(c.sombre, .012, .012, .2, .36, y + .22, 0, 8), pave(c.vitre, .05, .03, .03, .375, y + .41, 0, .008), tube(c.gris, .01, .01, .13, .24, y + .22, 0, 8), tube(c.accent, .055, .055, .02, .85, y + .03), tube(c.accent, .055, .055, .02, -.42, y + .03), tube(c.gris, .045, .045, .02, -.8, y + .03));
      g.push(pave(c.sub, .2, .22, .03, -1.22, .02, 0, .012), pave(c.sub, .2, .025, .52, -1.2, .02, 0, .01), barre(c.gris, .012, .18, .95, y + .06));
      return { g, ecume: h.ecume };
    },
    c => { // la frégate : un canon, un radar, une plateforme pour l'hélicoptère
      const h = coque(2.8, .5, .21, { nez: .5, pointe: 1.7, elance: .24 }, c), y = .17, g = [...h.g];
      g.push(...tourelle(c, .74, y, .95, 1, 1), pave(c.sup, .78, .13, .34, .02, y, 0, .04), pave(c.sup, .34, .12, .28, .2, y + .12, 0, .04), pave(c.vitre, .05, .04, .26, .36, y + .165, 0, .01), boule(c.sup, .085, .12, y + .3), tube(c.gris, .06, .07, .05, .12, y + .22), pave(c.accent, .14, .15, .15, -.2, y + .1, 0, .03), pave(c.sombre, .1, .03, .11, -.2, y + .245, 0, .01), ...mat(c, 0, y + .2, .3));
      const q = y + .035; g.push(pave(c.piste, .72, .03, .4, -.88, y, 0, .008), peindre3(new T3.RingGeometry(.14, .17, 28).rotateX(-Math.PI / 2).scale(1, 1, 1 / LARGE).translate(-.88, q, 0), c.accent));
      for (const z of [-.045, .045]) g.push(pave(c.marque, .13, .006, .024, -.88, q - .003, z, .001)); g.push(pave(c.marque, .024, .006, .08, -.88, q - .003, 0, .001));
      g.push(...canot(c, -.02, y + .16, .17), ...canot(c, -.02, y + .16, -.17));
      return { g, ecume: h.ecume };
    },
    c => { // la vedette : basse, rapide, un pare-brise
      const cc = { ...c, pont: c.sup }, h = coque(1.78, .5, .17, { nez: .62, pointe: 2.3, poupe: .9, tonture: .05, elance: .2 }, cc), y = .13, g = [...h.g];
      g.push(pave(c.pont, .5, .02, .34, -.58, y), pave(c.sup, .56, .1, .3, -.05, y, 0, .045), pave(c.vitre, .3, .06, .285, .05, y + .065, 0, .03), pave(c.accent, .24, .04, .27, -.1, y + .11, 0, .018), ...tourelle(c, .46, y, .62, 1, 1), ...mat(c, -.2, y + .12, .2), pave(c.sombre, .1, .09, .09, -.84, y, .09), pave(c.sombre, .1, .09, .09, -.84, y, -.09), pave(c.accent, .08, .05, .1, -.45, y + .02, .1, .02), pave(c.accent, .08, .05, .1, -.45, y + .02, -.1, .02));
      return { g, ecume: h.ecume };
    },
  ];
  function geo(cote, k) { return sc.geos[cote][k] ??= (() => { const m = MODELES[k](PEINTURE[cote]), corps = T3.BufferGeometryUtils.mergeGeometries(m.g).scale(1, 1.1, LARGE); m.ecume.scale(1, 1, LARGE); m.g.forEach(x => x.dispose()); return { corps, ecume: m.ecume }; })(); }
  function bateau(cote, k, essai) {
    const g = new T3.Group(), q = geo(cote, k), corps = new T3.Mesh(q.corps, sc.bois), ecume = new T3.Mesh(q.ecume, sc.ecume), ombre = new T3.Mesh(sc.plat, sc.ombre);
    corps.castShadow = corps.receiveShadow = true; corps.rotation.order = 'YZX'; ecume.renderOrder = 2; ombre.renderOrder = 1; ombre.scale.set(TAILLES[k] * 1.12, 1, 1.05); g.add(ombre, corps, ecume); Object.assign(g, { corps, ecume, ombre, k, coule: 0 }); vivant(g, false); sc.mers[cote].add(g); if (!essai) sc.navires[cote][k] = g; return g;
  }
  const ou = b => [b.p % 10 - 4.5 + (b.v ? 0 : (b.n - 1) / 2), Math.floor(b.p / 10) - 4.5 + (b.v ? (b.n - 1) / 2 : 0)];
  function placer(g, b) { const [x, z] = ou(b); g.b = b; g.position.set(x, 0, z); g.rotation.y = b.v ? Math.PI / 2 : 0; g.scale.setScalar(1); }
  /** La gîte d'un bateau touché à mort : k de 0 (à flot) à 1 (à demi englouti). */
  function couler(g, k) {
    const s = g.k % 2 ? 1 : -1, n = TAILLES[g.k], a = doux(k); g.coule = k; g.corps.material = k ? sc.epave : sc.bois; g.ecume.visible = !k;
    g.corps.rotation.set(s * (.5 * a + .15 * Math.sin(k * Math.PI)), 0, .3 / n * a); g.corps.position.y = -[.13, .1, .02, .1, .07][g.k] * a;
  }

  // --- La scène. L'œil ne bouge jamais : les deux mers, les navires et leurs ombres sont dessinés une fois dans une image
  // (« cuire »), et chaque image à l'écran n'est plus qu'un rectangle d'eau, cette image, et un seul paquet de petites vignettes. ---
  const toile = (l, h, f) => { const c = document.createElement('canvas'); c.width = l; c.height = h; f(c.getContext('2d', { willReadFrequently: true }), l, h); return c; };
  /** La houle, calculée une fois : r le relief, v les crêtes, qui se répètent sans couture. */
  function houle() {
    const n = 256, m = 7, d = new Uint8Array(n * n * 4), al = (() => { let s = 7; return () => (s = s * 16807 % 2147483647) / 2147483647; })();
    const grille = m => { const g = Float32Array.from({ length: m * m }, al); return (x, y) => { const u = x * m, v = y * m, i = Math.floor(u), j = Math.floor(v), a = doux(u - i), b = doux(v - j), i1 = (i + 1) % m, j1 = (j + 1) % m; return mel(mel(g[j % m * m + i % m], g[j % m * m + i1], a), mel(g[j1 * m + i % m], g[j1 * m + i1], a), b); }; };
    const A = [4, 9, 18].map(grille), B = [5, 10].map(grille), P = Float32Array.from({ length: m * m * 2 }, () => .15 + al() * .7);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i / n, y = j / n, a = A[0](x, y) * .55 + A[1](x, y) * .3 + A[2](x, y) * .15, b = B[0](x, y) * .6 + B[1](x, y) * .4, X = (x + (a - .5) * .16 + 1) * m, Y = (y + (b - .5) * .16 + 1) * m, I = Math.floor(X), J = Math.floor(Y); let d1 = 9, d2 = 9;
      for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const k = ((J + v + m) % m * m + (I + u + m) % m) * 2, q = Math.hypot(I + u + P[k] - X, J + v + P[k + 1] - Y); if (q < d1) { d2 = d1; d1 = q; } else if (q < d2) d2 = q; }
      const o = (j * n + i) * 4; d[o] = a * 255; d[o + 1] = borne(1 - (d2 - d1) * 2.6, 0, 1) ** 1.6 * 255; d[o + 2] = b * 255; d[o + 3] = 255;
    }
    const t = new T3.DataTexture(d, n, n); t.wrapS = t.wrapT = T3.RepeatWrapping; t.magFilter = T3.LinearFilter; t.minFilter = T3.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  }
  /** Le rectangle d'eau : deux lectures de houle, et les mers cuites posées dessus. Tout est déjà en couleurs d'écran. */
  const eau = () => new T3.ShaderMaterial({
    uniforms: sc.u, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vU; varying highp vec4 vH; uniform highp float uT; uniform vec2 uL; void main() { vU = uv; vec2 m = (uv - .5) * uL; vH = vec4(m * vec2(.052, .1) + vec2(.011, .006) * uT, m.yx * vec2(.085, .047) + vec2(.008, -.0095) * uT); gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `precision mediump float; varying vec2 vU; varying highp vec4 vH; uniform sampler2D uHoule, uFixe, uAvant; uniform float uMix; uniform highp vec4 uZoom;
void main() { vec3 a = texture2D(uHoule, vH.xy).rgb, b = texture2D(uHoule, vH.zw + (a.rb - .5) * .1).rgb; float h = a.r * .55 + b.b * .45;
  vec3 c = mix(vec3(.045, .33, .485), vec3(.125, .525, .655), smoothstep(.3, .68, h)); c += vec3(.36, .44, .44) * a.g * b.g * .9 + vec3(.10, .17, .18) * a.g * smoothstep(.4, .7, h);
  vec4 f = texture2D(uFixe, vU); if (uMix < 1.) { highp vec2 z = (vU - uZoom.xy) * uZoom.z + uZoom.xy + vec2(0., uZoom.w); vec4 v = texture2D(uAvant, z) * step(abs(z.x - .5), .5) * step(abs(z.y - .5), .5); f = mix(v, f, uMix); }
  gl_FragColor = vec4(c * (1. - f.a) + f.rgb, 1.); }` });
  /** Mêmes couleurs dans l'image cuite et à l'écran ; sous l'eau, la coque se fond dans le bleu. */
  function finition(m, noye) {
    m.onBeforeCompile = s => {
      if (noye) { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvY = (modelMatrix * vec4(position, 1.)).y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vY;'); }
      s.fragmentShader = s.fragmentShader.replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', `vec3 q = gl_FragColor.rgb; q = mix(q, .82 + .18 * (1. - exp(-(q - .82) * 2.5)), step(.82, q)); gl_FragColor.rgb = pow(max(q, 0.), vec3(1. / 2.2));${noye ? ' if (vY < -.24) discard; gl_FragColor.rgb = mix(vec3(.07, .39, .54), gl_FragColor.rgb, smoothstep(-.2, .015, vY));' : ''}`);
    };
    m.customProgramCacheKey = () => noye ? 'mer-noye' : 'mer'; return m;
  }
  const reperes = lettres => toile(1024, 1024, (g, n) => { // la grille, et les lettres en haut, les chiffres à gauche ; une image de 12 cases
    const u = n / 12;
    if (!lettres) { g.fillStyle = '#9fe4f51c'; g.fillRect(u, u, 10 * u, 10 * u); g.fillStyle = '#a5dcea96'; for (let i = 0; i < 11; i++) { const e = i % 10 ? 3 : 5; g.fillRect((1 + i) * u - e / 2, u, e, 10 * u); g.fillRect(u, (1 + i) * u - e / 2, 10 * u, e); } return; }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${u * .48}px SG, sans-serif`; g.fillStyle = '#eafaff'; g.shadowColor = '#0a2c49'; g.shadowBlur = 8; g.shadowOffsetY = 2;
    for (let i = 0; i < 10; i++) { g.fillText(LETTRES[i], (i + 1.5) * u, u * .63); g.fillText(i + 1, u * .62, (i + 1.53) * u); }
  });
  function batir() {
    const T = T3, rendu = new T.WebGLRenderer({ antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' }), dpr = Math.min(devicePixelRatio || 1, 1.75);
    rendu.setPixelRatio(dpr); rendu.toneMapping = T.NoToneMapping; rendu.outputColorSpace = T.LinearSRGBColorSpace; rendu.shadowMap.enabled = true; rendu.shadowMap.type = T.PCFShadowMap; rendu.shadowMap.autoUpdate = false;
    zone.prepend(rendu.domElement); rendu.domElement.addEventListener('webglcontextrestored', () => { if (sc) { sc.acuire = true; reveiller(); } });
    const scene = new T.Scene(), v2 = () => new T.Vector2(), image = () => new T.WebGLRenderTarget(4, 4, { samples: 4, stencilBuffer: false, generateMipmaps: false });
    sc = { rendu, scene, dpr, u: { uHoule: { value: houle() }, uT: { value: 0 }, uL: { value: v2() }, uFixe: { value: null }, uAvant: { value: null }, uMix: { value: 1 }, uZoom: { value: new T.Vector4(.5, .5, 1, 0) } }, images: [image(), image()],
      oeil: new T.PerspectiveCamera(CHAMP * 180 / Math.PI, 1, 2, 160), anims: [], rid: 0, dernier: 0, poses: [], finis: new Set(), pas: null, attend: null, nm: 0, nf: MARQUES, nb: 0, som: 0, mou: 0, cache: false, mers: {}, geos: { moi: [], sien: [] }, navires: { moi: [], sien: [] }, tremble: 0 };
    sc.bois = finition(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), true); sc.epave = finition(new T.MeshLambertMaterial({ vertexColors: true, color: '#9a9eab', side: T.DoubleSide }), true); sc.rouge = finition(new T.MeshLambertMaterial({ vertexColors: true, color: '#ffb3a0', emissive: '#c42a08', emissiveIntensity: .45, side: T.DoubleSide }), true);
    sc.ecume = finition(new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, opacity: .8 }));
    const soleil = sc.soleil = new T.DirectionalLight('#fff3df', 2.5), ciel = new T.HemisphereLight('#dff3ff', '#3f7ea0', 1.5); soleil.castShadow = true; soleil.shadow.mapSize.set(1536, 1536); soleil.shadow.radius = 2; soleil.shadow.bias = -.0008; soleil.shadow.normalBias = .015; soleil.position.set(-7, 15, -7.5);
    scene.add(soleil, soleil.target, ciel); soleil.layers.enableAll(); ciel.layers.enableAll();
    // ce qui est cuit : grilles, lettres, flotteurs, ombres sur l'eau
    const cuit = (g, m, ordre = 0) => { const o = new T.Mesh(g, m); o.layers.set(1); o.renderOrder = ordre; return o; }, pl = new T.PlaneGeometry(12, 12).rotateX(-Math.PI / 2);
    const voile = c => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return finition(new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); };
    const mg = voile(reperes(false)), ml = voile(reperes(true)), mo = finition(new T.ShadowMaterial({ color: '#04263f', opacity: .42, depthWrite: false })), mp = finition(new T.MeshLambertMaterial()), gp = new T.SphereGeometry(.085, 12, 8).scale(1, .8, 1), M = new T.Matrix4(), rg = new T.Color('#f5512b'), bl = new T.Color('#f6fbfc');
    for (const c of ['moi', 'sien']) {
      const g = sc.mers[c] = new T.Group(), ombre = cuit(pl, mo, 1), perles = new T.InstancedMesh(gp, mp, 84); scene.add(g); g.lettres = cuit(pl, ml, 2); ombre.receiveShadow = true; ombre.position.y = .004; g.lettres.position.y = .01; g.add(cuit(pl, mg), ombre, g.lettres, perles);
      let n = 0; for (let i = 0; i < 20; i++) for (const [x, z] of [[-5.03 + i * .503, -5.03], [5.03, -5.03 + i * .503], [5.03 - i * .503, 5.03], [-5.03, 5.03 - i * .503]]) { const s = !i ? 1.9 : i % 2 ? .7 : 1; perles.setMatrixAt(n, M.makeScale(s, s, s).setPosition(x, .02, z)); perles.setColorAt(n++, i % 4 === 0 ? rg : bl); } perles.count = n; perles.layers.set(1); perles.castShadow = true;
    }
    // ce qui vit : l'eau, puis les bateaux en mouvement, puis les vignettes
    const nappe = new T.Mesh(new T.PlaneGeometry(2, 2), eau()); nappe.frustumCulled = false; nappe.renderOrder = -1; scene.add(nappe);
    sc.ombre = new T.MeshBasicMaterial({ map: new T.CanvasTexture(toile(64, 64, (g, n) => { const r = g.createRadialGradient(n / 2, n / 2, 4, n / 2, n / 2, n / 2); r.addColorStop(0, '#04263fb0'); r.addColorStop(.55, '#04263f80'); r.addColorStop(1, '#04263f00'); g.fillStyle = r; g.fillRect(0, 0, n, n); })), transparent: true, depthWrite: false }); sc.plat = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    for (let k = 0; k < 5; k++) { bateau('moi', k); geo('sien', k); }
    vignettes(); taille = ''; mesures();
  }
  /** Tout ce qui servira en pleine action passe une fois par la carte graphique, sous l'écran d'attente : pas d'à-coup au premier tir. */
  function chauffer() {
    const s = sc, essais = [0, 1, 2, 3, 4].map(k => { const g = bateau('sien', k, true); vivant(g, true); g.position.set(0, 0, 0); return g; }), m = [s.bois, s.epave, s.rouge];
    explosion(0, 0, 0, .01, 1); gerbe(0, 0, 0, .01); s.u.uMix.value = .5; s.u.uT.value += .2;
    for (let i = 0; i < 3; i++) { essais.forEach(g => { g.corps.material = m[i]; }); s.rendu.render(s.scene, s.oeil); }
    essais.forEach(g => s.mers.sien.remove(g)); for (let i = LIBRES; i < TOUT; i++) s.tab[i * 20 + 7] = .001; envoyer3(LIBRES, TOUT); s.u.uMix.value = 1; s.libre = LIBRES;
  }
  /** Redessine ce qui ne bouge pas. fondu : durée du passage de l'ancienne image à la nouvelle ; zoom : le coin de mer vers lequel l'ancienne se resserre. */
  function cuire(fondu = 0, zoom = null) {
    if (!sc || !W) return; const { rendu, u, images } = sc; images.reverse(); const o = sc.oeil;
    sc.acuire = false; u.uAvant.value = images[1].texture; u.uFixe.value = images[0].texture; u.uMix.value = 1;
    o.layers.set(1); rendu.shadowMap.needsUpdate = true; rendu.setRenderTarget(images[0]); rendu.setClearColor(0, 0); rendu.clear(); rendu.render(sc.scene, o); rendu.setRenderTarget(null); o.layers.set(0);
    if (fondu && !calme.matches) { const n = sc.fond = {}; u.uMix.value = 0; anime(fondu, k => { if (sc.fond !== n) return; const a = doux(k); u.uMix.value = zoom ? borne((k - .55) / .45, 0, 1) : a; if (zoom) u.uZoom.value.set(zoom[0], zoom[1], mel(1, zoom[2], a), mel(0, zoom[3], a)); else u.uZoom.value.set(.5, .5, 1, 0); }); }
    reveiller();
  }

  // --- Les vignettes : bouées, viseur, feu, fumée, écume, obus. Une réserve fixe, un seul dessin, et la carte graphique les fait vivre seule. ---
  const MARQUES = 210, LIBRES = 330, TOUT = 600, V = { fumee: 0, fumee2: 1, feu: 2, feu2: 3, eau: 4, eau2: 5, point: 6, lueur: 7, anneau: 8, rate: 9, but: 10, noye: 11, obus: 12, viseur: 13, ombre: 14, carre: 15 }, PLAT = 1, OBUS = 2;
  function atlas() { // seize vignettes de 128 points ; l'opacité des volutes est un relief, qu'on ronge avec l'âge
    const n = 128, D = new Uint8Array(n * n * 16 * 4), al = (() => { let s = 99; return () => (s = s * 16807 % 2147483647) / 2147483647; })();
    const mettre = (k, f) => { const ox = k % 4 * n, oy = (k >> 2) * n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = f((i + .5) / n * 2 - 1, (j + .5) / n * 2 - 1, i, j), o = ((oy + j) * n * 4 + ox + i) * 4; for (let c = 0; c < 4; c++) D[o + c] = borne(q[c], 0, 1) * 255; } };
    const volute = (k, teinte, creux) => { // un amas de boules, éclairé d'en haut à gauche
      const B = Array.from({ length: 9 }, (_, i) => { const a = i * .75 + al(), r = i ? .25 + al() * .3 : 0; return [Math.cos(a) * r, Math.sin(a) * r, i ? .26 + al() * .18 : .5]; });
      mettre(k, (x, y) => { let h = 0, nx = 0, ny = 0; for (const [a, b, r] of B) { const d = ((x - a) ** 2 + (y - b) ** 2) / (r * r); if (d < 1) { const z = Math.sqrt(1 - d) * r; if (z > h) { h = z; nx = (x - a) / r; ny = (y - b) / r; } } } const l = borne(.62 - nx * .3 - ny * .42, 0, 1), t = teinte(l, h); return [...t, borne(h * 2.1, 0, 1) * borne((1 - Math.hypot(x, y)) * 5, 0, 1)]; });
    };
    const fum = l => [.5 + .5 * l, .5 + .5 * l, .52 + .48 * l], flam = (l, h) => { const q = borne(h * 1.9 + l * .25 - .1, 0, 1); return [1, .2 + .72 * q, .03 + .6 * q * q * q]; }, mousse = l => [.62 + .42 * l, .78 + .26 * l, .86 + .16 * l];
    volute(0, fum); volute(1, fum); volute(2, flam); volute(3, flam); volute(4, mousse); volute(5, mousse);
    const r = (x, y) => Math.hypot(x, y), bord = (d, e = .05) => borne(.5 - d / e, 0, 1);
    mettre(6, (x, y) => [1, 1, 1, bord(r(x, y) - .7, .3)]); mettre(7, (x, y) => [1, 1, 1, Math.max(0, 1 - r(x, y)) ** 2]); mettre(8, (x, y) => { const d = r(x, y); return [1, 1, 1, Math.exp(-(((d - .8) / .07) ** 2)) + .3 * Math.exp(-(((d - .5) / .06) ** 2))]; }); mettre(14, (x, y) => [1, 1, 1, Math.max(0, 1 - r(x, y)) ** .8]);
    const peint = (k, f) => { const g = toile(n, n, c => { c.translate(n / 2, n / 2); c.scale(n / 2, n / 2); f(c); }).getContext('2d').getImageData(0, 0, n, n).data; let m = [0, 0, 0, 0]; for (let i = 0; i < g.length; i += 4) if (g[i + 3] > 90) { m[0] += g[i]; m[1] += g[i + 1]; m[2] += g[i + 2]; m[3]++; } mettre(k, (x, y, i, j) => { const o = (j * n + i) * 4, a = g[o + 3]; return a > 8 ? [g[o] / 255, g[o + 1] / 255, g[o + 2] / 255, a / 255] : [m[0] / m[3] / 255, m[1] / m[3] / 255, m[2] / m[3] / 255, 0]; }); };
    const disque = (c, x, y, r, f) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = f; c.fill(); }, degrade = (c, a, b, d) => { const g = c.createRadialGradient(-.2, -.25, .02, 0, 0, .8); g.addColorStop(0, a); g.addColorStop(.55, b); g.addColorStop(1, d); return g; };
    const ombre = c => { const g = c.createRadialGradient(.1, .14, .3, .1, .14, .86); g.addColorStop(0, '#04263f'); g.addColorStop(.5, '#04263f99'); g.addColorStop(1, '#04263f00'); disque(c, .1, .14, .86, g); };
    peint(9, c => { ombre(c); disque(c, 0, 0, .66, '#9fd2e4'); disque(c, 0, 0, .56, degrade(c, '#ffffff', '#eef8fb', '#b9d6e2')); disque(c, -.02, -.04, .2, '#d6eaf1'); disque(c, -.03, -.06, .15, '#ffffff'); });
    const croix = (c, l, e) => { c.strokeStyle = '#fff6f0'; c.lineWidth = e; c.lineCap = 'round'; c.beginPath(); c.moveTo(-l, -l); c.lineTo(l, l); c.moveTo(l, -l); c.lineTo(-l, l); c.stroke(); };
    peint(10, c => { ombre(c); disque(c, 0, 0, .78, '#ffe0d3'); disque(c, 0, 0, .64, degrade(c, '#ff8a5e', '#f5512b', '#c33411')); croix(c, .25, .15); }); peint(11, c => { ombre(c); disque(c, 0, 0, .72, '#ffd0bf'); disque(c, 0, 0, .6, degrade(c, '#d8442a', '#b52c14', '#8a1d0a')); croix(c, .24, .14); });
    peint(12, c => { const g = c.createLinearGradient(0, -.3, 0, .3); g.addColorStop(0, '#8d9ab2'); g.addColorStop(.45, '#46536b'); g.addColorStop(1, '#1b2434'); c.fillStyle = g; c.beginPath(); c.moveTo(-.8, -.26); c.lineTo(.1, -.26); c.quadraticCurveTo(.62, -.22, .85, 0); c.quadraticCurveTo(.62, .22, .1, .26); c.lineTo(-.8, .26); c.closePath(); c.fill(); c.fillStyle = '#f5512b'; c.fillRect(-.5, -.26, .2, .52); });
    peint(13, c => { c.lineCap = 'round'; for (const [s, e] of [['#0a2c49aa', .15], ['#ffd23f', .09]]) { c.strokeStyle = s; c.lineWidth = e; c.beginPath(); c.arc(0, 0, .5, 0, 7); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, x = Math.cos(a), y = Math.sin(a); c.moveTo(x * .36, y * .36); c.lineTo(x * .84, y * .84); } c.stroke(); } });
    peint(15, c => { c.fillStyle = '#fff'; c.beginPath(); c.roundRect(-.9, -.9, 1.8, 1.8, .2); c.fill(); });
    const t = new T3.DataTexture(D, n * 4, n * 4); t.magFilter = T3.LinearFilter; t.minFilter = T3.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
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
  gl_Position = projectionMatrix * v; float k = aG.x; vU = (vec2(mod(k, 4.), floor(k * .25)) + vec2(position.x, -position.y) * .475 + .5) * .25;
  float volute = step(k, 5.5); vS = vec2(volute * a * .72, mix(1., 3.2, volute)); float al = aC.a * mix(min(1., a * 14.) * (1. - a * a), 1., fixe); if (aG.y > 1.5) al = aC.a; vC = vec4(aC.rgb, al); }`,
      fragmentShader: `precision mediump float; uniform sampler2D uAtlas; varying vec2 vU; varying vec4 vC; varying vec2 vS;
void main() { vec4 t = texture2D(uAtlas, vU); float a = clamp((t.a - vS.x) * vS.y, 0., 1.) * abs(vC.a); gl_FragColor = vec4(t.rgb * vC.rgb * a, vC.r > 1.5 ? 0. : a); }` });
    const o = sc.vignettes = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 8; sc.scene.add(o);
  }
  const SB = [1, 1, 1]; // teintes prêtes, en couleurs d'écran
  const BLANC = SB, SOMBRE = [.2, .21, .25], CENDRE = [.34, .36, .41], CLAIRE = [.9, .94, .97], BRAISE = [1, .78, .3], SUIE = [.1, .11, .14], ECLAT = [2, 1.15, .42], ROUGE = [1, .28, .12], NUIT = [.02, .12, .2];
  function grain(i, k, x, y, z, vx, vy, vz, retard, vie, t0, t1, c, a = 1, poids = 0, frein = 0, pose = 0, angle = 0, tour = 0) {
    const q = sc.tab, o = i * 20; q[o] = x; q[o + 1] = y; q[o + 2] = z; q[o + 3] = sc.u.uT.value + retard; q[o + 4] = vx; q[o + 5] = vy; q[o + 6] = vz; q[o + 7] = vie; q[o + 8] = t0; q[o + 9] = t1; q[o + 10] = angle; q[o + 11] = tour; q[o + 12] = k; q[o + 13] = pose; q[o + 14] = poids; q[o + 15] = frein; q[o + 16] = c[0]; q[o + 17] = c[1]; q[o + 18] = c[2]; q[o + 19] = a;
  }
  function jet(...a) { grain(sc.libre, ...a); if (sc.libre < sc.de) sc.de = sc.libre; if (sc.libre >= sc.a) sc.a = sc.libre + 1; if (++sc.libre >= TOUT) sc.libre = LIBRES; }
  const debut = () => { sc.de = TOUT; sc.a = 0; }, envoyer3 = (de, a) => { if (a > de) { sc.tampon.addUpdateRange(de * 20, (a - de) * 20); sc.tampon.needsUpdate = true; } reveiller(); }, envoi = () => envoyer3(sc.de, sc.a);
  const hz = hasard2, TAU = Math.PI * 2;
  function gerbe(x, y, z, s) { // une colonne d'eau, sa couronne, et les gouttes qui retombent ; s : la taille d'une case
    if (calme.matches) return; debut();
    jet(V.anneau, x, .02, z, 0, 0, 0, 0, 1, .2 * s, 1.5 * s, CLAIRE, .9, 0, 0, PLAT); jet(V.anneau, x, .02, z, 0, 0, 0, .16, 1.1, .1 * s, 1 * s, CLAIRE, .7, 0, 0, PLAT);
    for (let i = 0; i < 13; i++) { const k = i / 13, a = Math.random() * TAU, l = (1 - k) * .3 * s; jet(i % 2 ? V.eau : V.eau2, x, .05, z, Math.cos(a) * l, (3 + 7.4 * k) * s, Math.sin(a) * l, k * .05, hz(.7, .95), .2 * s, (.66 - .3 * k) * s, BLANC, 1, 14 * s, 0, 0, a, hz(-1, 1)); }
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + Math.random() * .4, v = hz(1, 1.7) * s; jet(i % 2 ? V.eau : V.eau2, x, .04, z, Math.cos(a) * v, hz(1.6, 2.8) * s, Math.sin(a) * v, 0, hz(.45, .65), .14 * s, .36 * s, BLANC, .95, 10 * s, 0, 0, a, 1); }
    for (let i = 0; i < 9; i++) { const a = Math.random() * TAU, v = hz(.5, 2.2) * s; jet(V.point, x, .1, z, Math.cos(a) * v, hz(4, 9) * s, Math.sin(a) * v, hz(0, .08), hz(.7, 1.1), .06 * s, .04 * s, CLAIRE, 1, 14 * s); }
    envoi();
  }
  function explosion(x, y, z, s, f = 1) {
    if (calme.matches) return; debut();
    if (f >= 1) { jet(V.anneau, x, .02, z, 0, 0, 0, 0, .8, .2 * s, 1.7 * s, CLAIRE, .9, 0, 0, PLAT); }
    jet(V.lueur, x, y, z, 0, 0, 0, 0, .32, 1.3 * s * f, 2.1 * s * f, ECLAT, .8);
    for (let i = 0, n = f < 1 ? 2 : 6; i < n; i++) { const a = Math.random() * TAU, v = hz(.2, 1.1) * s; jet(i % 2 ? V.fumee : V.fumee2, x, y + .1 * s, z, Math.cos(a) * v, hz(1.2, 3) * s, Math.sin(a) * v - .4 * s, hz(.05, .2), hz(.8, 1.4), .35 * s * f, hz(.75, 1.1) * s * f, i % 3 ? SOMBRE : CENDRE, .85, 0, 1.6, 0, a, hz(-.8, .8)); }
    for (let i = 0, n = f < 1 ? 4 : 9; i < n; i++) { const a = Math.random() * TAU, v = hz(.3, 1.9) * s; jet(i % 2 ? V.feu : V.feu2, x, y, z, Math.cos(a) * v, hz(.6, 3.6) * s, Math.sin(a) * v, hz(0, .07), hz(.35, .7), .32 * s * f, hz(.6, .95) * s * f, BLANC, 1, 0, 2.6, 0, a, hz(-1, 1)); }
    for (let i = 0, n = f < 1 ? 2 : 8; i < n; i++) { const a = Math.random() * TAU, v = hz(1, 3.4) * s; jet(V.point, x, y, z, Math.cos(a) * v, hz(2.5, 7) * s, Math.sin(a) * v, 0, hz(.5, .85), .07 * s, .03 * s, i % 3 ? BRAISE : SUIE, 1, 12 * s); }
    envoi();
  }
  /** Le coup part, et tout le trajet est confié d'un coup à la carte graphique : obus, ombre, traînée. Rend la durée en secondes. */
  function obus(A, B, s0, s1) {
    const d = Math.hypot(B.x - A.x, B.z - A.z), t = calme.matches ? 0 : .42 + d * .012, g = 22, vx = (B.x - A.x) / t, vz = (B.z - A.z) / t, vy = .5 * g * t; if (!t) return 0;
    debut(); jet(V.ombre, A.x + .3, .02, A.z + .3, vx, 0, vz, 0, t, .3, .24, NUIT, .5, 0, 0, PLAT);
    for (let i = 1; i < 15; i++) { const u = i / 15 * t; jet(i % 2 ? V.fumee : V.fumee2, A.x + vx * u, vy * u - .5 * g * u * u, A.z + vz * u, 0, .2, 0, u, .42, .11, .26, CLAIRE, .55, 0, 0, 0, i * 2, 1); }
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
      const [x, z, s] = lieu(cote, c), noye = ok && sc.finis.has(cote + c), petit = cote === 'moi'; grain(n++, !ok ? V.rate : noye ? V.noye : V.but, x, ok && petit ? .2 * s : .03, z, 0, 0, 0, 0, 0, (!ok ? petit ? .34 : .3 : petit ? .47 : .46) * s, 0, BLANC, 1, 0, 0, PLAT);
      if (!ok || noye) continue; for (let k = 0; k < 2; k++) grain(f++, k ? V.fumee : V.fumee2, x + (H0(c, k) - .5) * .16 * s, .12 * s, z - .1 * s, (.3 + H0(c, k + 9) * .2) * s, .95 * s, -.35 * s, -H0(c, k) - k, -2.1, .1 * s, .42 * s, CENDRE, .6, 0, 0, 0, H0(c, k + 3) * 6, 1);
      grain(f++, V.feu, x, .08 * s, z + .04 * s, .06 * s, .7 * s, -.1 * s, -H0(c, 4), -.62, .3 * s, .12 * s, BLANC, .95, 0, 0, 0, H0(c, 5) * 6, 1);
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
  function dimensions() { const { rendu, dpr, images, u } = sc; rendu.setPixelRatio(dpr); rendu.setSize(W, H); const l = rendu.domElement.width, h = rendu.domElement.height; images.forEach(i => i.setSize(l, h)); u.uL.value.set(W / sc.cam.e * 1.05, H / sc.cam.e * 1.05); sc.acuire = true; }

  // --- Le temps : chaque image de l'écran est dessinée, et tout se règle sur l'heure, jamais sur le nombre d'images ---
  function boucle(t) {
    if (!sc) return; sc.rid = 0; const dt = t - sc.dernier, A = sc.anims; sc.dernier = t;
    if (!calme.matches) sc.u.uT.value += Math.min(dt, 250) / 1000;
    for (let i = A.length - 1; i >= 0; i--) { const a = A[i]; if (a.d < 0) a.d = t; const k = a.ms ? Math.min(1, (t - a.d) / a.ms) : 1; if (a.fini) { A.splice(i, 1); continue; } a.f(k, Math.min(dt, 60)); if (k === 1) { A.splice(i, 1); a.ok(); } }
    if (!sc) return;
    if (sc.acuire) { const z = sc.zoom; sc.zoom = null; cuire(z ? 520 : 0, z); }
    if (sc.tremble) { const q = sc.tremble *= Math.exp(-dt / 90); if (q < .004) sc.tremble = 0; const o = sc.oeil; zone.firstChild.style.transform = sc.tremble ? `translate(${(Math.random() - .5) * q * 60}px,${(Math.random() - .5) * q * 60}px)` : ''; }
    sc.rendu.render(sc.scene, sc.oeil);
    // téléphone à la peine : moins de points, une marche à la fois
    if (dt > 4 && dt < 120 && !A.length) { sc.som += dt; if (++sc.nb >= 40) { const m = sc.som / sc.nb; sc.nb = sc.som = 0; sc.mou = m > 20 ? sc.mou + 1 : 0; if (sc.mou > 1 && sc.dpr > 1) { sc.dpr = Math.max(1, sc.dpr - .25); sc.mou = 0; dimensions(); } } }
    if (A.length || sc.acuire || !calme.matches && !sc.cache) sc.rid = requestAnimationFrame(boucle);
  }
  function reveiller() { if (sc && !sc.rid && !document.hidden) { sc.dernier = performance.now() - 16; sc.rid = requestAnimationFrame(boucle); } }
  const anime = (ms, f) => new Promise(ok => { if (!sc) return ok(); sc.anims.push({ ms, f, ok, d: -1, fini: false }); reveiller(); });
  const attendre = ms => calme.matches ? pause(Math.min(ms, 120)) : anime(ms, () => {}); // au rythme des images

  // --- Ce qui est posé sur l'eau ---
  /** Un bateau vivant est dessiné à chaque image ; les autres sont cuits dans le décor. */
  function vivant(g, oui) { g.vivant = oui; g.corps.layers.set(oui ? 0 : 1); g.ecume.layers.set(oui ? 0 : 1); g.ombre.visible = oui; }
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
    const g = sc.navires.moi[t.k]; g.occupe = t; vivant(g, true); g.ecume.visible = false; sc.acuire = true; t.vx = g.position.x; t.vz = g.position.z; let v = 0;
    const a = { ms: 1e9, d: -1, fini: false, ok() {}, f: (_, dt) => { if (tenu !== t) { a.fini = true; return; } const k = 1 - Math.exp(-dt / 30), dx = (t.vx - g.position.x) * k; g.position.x += dx; g.position.z += (t.vz - g.position.z) * k; g.position.y += (.6 - g.position.y) * k; v = mel(v, borne(dx * 1.6, -.35, .35), .25); g.rotation.z = -v * .6; porter(g); } }; sc.anims.push(a); reveiller();
  }
  /** L'ombre reste sur l'eau, et s'écarte quand le bateau monte. */
  function porter(g) { const y = g.position.y; g.ombre.position.set(.32 * y + .07, .02 - y, .34 * y + .08).applyAxisAngle(AXE ??= new T3.Vector3(0, 1, 0), -g.rotation.y); g.ombre.position.y = .02 - y; }
  let AXE = null;
  function empreinte(b, k) { if (!b) sc.pas = null; else { const autres = occupees(k); sc.pas = cases(b).map(c => [c, autres.has(c)]); } poserMarques(); }
  function rejoindre(k, b, ms = 200, saut = 0) { // un bateau glisse jusqu'à sa place et se repose
    const g = sc.navires.moi[k], n = g.occupe = {}, [x, z] = ou(b), X = g.position.x, Y = g.position.y, Z = g.position.z, a0 = g.rotation.y, a1 = b.v ? Math.PI / 2 : 0; if (!g.vivant) { vivant(g, true); sc.acuire = true; } g.ecume.visible = false; g.corps.material = sc.bois; g.corps.rotation.set(0, 0, 0);
    return anime(calme.matches ? 0 : ms, q => { if (g.occupe !== n) return; const t = doux(q); g.position.set(mel(X, x, t), mel(Y, 0, t) + saut * Math.sin(Math.PI * q), mel(Z, z, t)); g.rotation.set(0, mel(a0, a1, t), 0); porter(g); if (q < 1) return; g.occupe = null; g.ecume.visible = true; g.b = b; vivant(g, false); sc.acuire = true; const m = sc.mers.moi, s = m.scale.x; if (!calme.matches) { debut(); jet(V.anneau, m.position.x + x * s, .02, m.position.z + z * s, 0, 0, 0, 0, .7, .3 * s, .6 * b.n * s, CLAIRE, .6, 0, 0, PLAT); envoi(); } });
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
    if (e && !moi && e.coule !== null) { const b = sc.navires.moi[e.coule]; b.occupe = b; vivant(b, true); porter(b); sc.acuire = true; } // celui qui va couler sort du décor avant l'impact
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
    const mien = g.occupe = {}, suis = () => ok() && g.occupe === mien, cs = cases(b), fin = () => { g.occupe = null; couler(g, 1); vivant(g, false); finis(); poserMarques(); sc.acuire = true; reveiller(); };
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
    if (!q.pret) { titre('Place ta flotte', 'Glisse, ou touche pour tourner'); b.disabled = false; poserTexte(b, 'Prêt'); return majFin(el, q); }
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
