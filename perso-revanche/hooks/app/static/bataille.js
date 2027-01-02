'use strict';
JEUX.bataille = (() => {
  const LETTRES = 'ABCDEFGHIJ', NOMS_B = ['Porte-avions', 'Croiseur', 'Sous-marin', 'Frégate', 'Vedette'], TAILLES = [5, 4, 3, 3, 2];
  const cases = b => Array.from({ length: b.n }, (_, i) => b.p + i * (b.v ? 10 : 1));
  const nomCase = c => LETTRES[c % 10] + (Math.floor(c / 10) + 1);
  const SON = { canon: ['canon-1-917304e5', 'canon-2-7cecf5e9'], explosion: ['explosion-1-bbd1359f', 'explosion-2-de686f08', 'explosion-3-1ef22cc1'], gerbe: ['gerbe-1-ef30c99c', 'gerbe-2-10819f0a', 'gerbe-3-fcfaab03'], bulles: ['bulles-ab6ad767'], clapot: ['clapot-221783c8'] };
  const fichier = f => `mer-${f}.m4a`;
  // Deux mers dans le même monde : la mienne au sud, l'autre au nord. Une case mesure 1.
  const MER = { moi: 17, sien: -17 }, PHI = 1.3, CHAMP = 26 * Math.PI / 180;
  let el, zone, mer, p = null, manche = null, vu = 0, suite = Promise.resolve(), file = 0, passage = 0, flotte = null, vise = null, tenu = null, enVol = null, regard = null, feu = false, T3 = null, sc = null, W = 0, H = 0, taille = '', neuf = '';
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
    el = e; manche = null; p = null; vise = tenu = enVol = regard = null; file = 0; taille = neuf = ''; suite = Promise.resolve();
    const jeton = ++passage;
    vu = partie.evts.at(-1)?.n ?? 0;
    el.innerHTML = `<div class="zone"><p class="attend">La mer se lève…</p></div><div class="tete">${entete()}<div class="etat"><div aria-live="polite"><b></b><small></small></div></div><div class="coques" aria-label="À couler">${NOMS_B.map((n, i) => `<span>${silhouette(TAILLES[i])}<i>${n}</i></span>`).join('')}</div></div>
<div class="cadre"></div><div class="bas"><button class="petite" hidden><canvas></canvas><span></span></button><button class="melanger">${ic('melanger')}Mélanger</button><button class="feu"></button></div>
<div class="mer" tabindex="0" role="application"></div><p class="bulle autre"></p><p class="bulle moi"></p><p class="banniere"></p>${reactions()}${fin()}`;
    zone = el.querySelector('.zone'); mer = el.querySelector('.mer');
    el.onclick = clic; mer.onpointerdown = appui; mer.onpointermove = bouge; mer.onpointerup = lache; mer.onpointercancel = lacheTout; mer.onkeydown = clavier;
    addEventListener('resize', redim); document.addEventListener('visibilitychange', reveiller);
    Sons.preparer(Object.values(SON).flat().map(fichier));
    charger().then(() => document.fonts.load('800 40px SG', 'ABJ0123456789').catch(() => {})).then(() => {
      if (jeton !== passage) return;
      batir(); zone.querySelector('.attend').remove();
      if (p) { mesures(); disposer(p); regarder(mieux(p)); finir(p); }
    }).catch(e => { if (jeton !== passage) return; console.warn(e); zone.querySelector('.attend').textContent = navigator.onLine ? 'Ce téléphone n’arrive pas à afficher la mer.' : 'Pas de connexion. Reviens dans un instant.'; });
  }
  const redim = () => { taille = ''; if (p) { mesures(); miniature(); } };
  function demonter() {
    passage++; removeEventListener('resize', redim); document.removeEventListener('visibilitychange', reveiller);
    el.onclick = null; p = null; tenu = null;
    if (!sc) return;
    cancelAnimationFrame(sc.rid); const s = sc; sc = null;
    s.scene.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
    for (const l of [s.geos.moi, s.geos.sien]) for (const g of l) if (g) { g.corps.dispose(); g.ecume.dispose(); }
    s.bruit.dispose(); s.epave.dispose(); s.rouge.dispose(); s.soleil.shadow.map?.dispose(); s.rendu.dispose(); s.rendu.forceContextLoss(); s.rendu.domElement.remove();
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
  function bateau(cote, k) {
    const g = new T3.Group(), q = geo(cote, k), corps = new T3.Mesh(q.corps, sc.bois), ecume = new T3.Mesh(q.ecume, sc.ecume);
    corps.castShadow = corps.receiveShadow = true; corps.rotation.order = 'YZX'; ecume.renderOrder = 2; g.add(corps, ecume); g.corps = corps; g.ecume = ecume; g.phase = k * 1.7; g.k = k; sc.mers[cote].add(g); return g;
  }
  const ou = b => [b.p % 10 - 4.5 + (b.v ? 0 : (b.n - 1) / 2), Math.floor(b.p / 10) - 4.5 + (b.v ? (b.n - 1) / 2 : 0)];
  function placer(g, b) { const [x, z] = ou(b); g.position.set(x, 0, z); g.rotation.y = b.v ? Math.PI / 2 : 0; g.scale.setScalar(1); }
  /** La gîte d'un bateau touché à mort : k de 0 (à flot) à 1 (à demi englouti). */
  function couler(g, k) {
    const s = g.k % 2 ? 1 : -1, n = TAILLES[g.k], a = doux(k); g.coule = k; g.corps.material = k ? sc.epave : sc.bois; g.ecume.visible = !k;
    g.corps.rotation.set(s * (.5 * a + .15 * Math.sin(k * Math.PI)), 0, .3 / n * a); g.corps.position.y = -[.13, .1, .02, .1, .07][g.k] * a;
  }

  // --- La scène ---
  function bruitTexture() { // deux nuages et un maillage de reflets, qui se répètent sans couture
    const n = 256, d = new Uint8Array(n * n * 4), al = (() => { let s = 7; return () => (s = s * 16807 % 2147483647) / 2147483647; })();
    const grille = m => { const g = Float32Array.from({ length: m * m }, al); return (x, y) => { const u = x * m, v = y * m, i = Math.floor(u), j = Math.floor(v), a = doux(u - i), b = doux(v - j), q = (p, r) => g[(r % m) * m + p % m]; return mel(mel(q(i, j), q(i + 1, j), a), mel(q(i, j + 1), q(i + 1, j + 1), a), b); }; };
    const A = [4, 8, 16, 32].map(grille), B = [5, 10, 20, 40].map(grille), pts = Array.from({ length: 49 }, (_, i) => [(i % 7 + .15 + al() * .7) / 7, (Math.floor(i / 7) + .15 + al() * .7) / 7]);
    const som = (l, x, y) => l.reduce((s, f, i) => s + f(x, y) / 2 ** (i + 1), 0) / .9375;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i / n, y = j / n, a = som(A, x, y), b = som(B, x, y), X = x + (a - .5) * .09, Y = y + (b - .5) * .09; let d1 = 9, d2 = 9;
      for (const [u, v] of pts) { let dx = Math.abs(X - u), dy = Math.abs(Y - v); dx = Math.min(dx, Math.abs(1 - dx)); dy = Math.min(dy, Math.abs(1 - dy)); const q = Math.hypot(dx, dy); if (q < d1) { d2 = d1; d1 = q; } else if (q < d2) d2 = q; }
      const o = (j * n + i) * 4; d[o] = a * 255; d[o + 1] = b * 255; d[o + 2] = borne(1 - (d2 - d1) * 14, 0, 1) * 255; d[o + 3] = 255;
    }
    const t = new T3.DataTexture(d, n, n); t.wrapS = t.wrapT = T3.RepeatWrapping; t.magFilter = T3.LinearFilter; t.minFilter = T3.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  }
  function eau() {
    const m = new T3.MeshLambertMaterial({ transparent: true, depthWrite: false });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, sc.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMer;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMer = (modelMatrix * vec4(position, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vMer; uniform sampler2D uBruit; uniform float uT; uniform vec3 uChoc[6]; uniform vec4 uLueur; uniform vec4 uVise;`).replace('#include <color_fragment>', `
  vec2 m = vMer.xz;
  vec3 b1 = texture2D(uBruit, m * .034 + vec2(uT * .006, uT * .0045)).rgb, b2 = texture2D(uBruit, m.yx * .061 - vec2(uT * .0065, -uT * .005)).rgb;
  vec2 tord = (vec2(b1.r, b2.g) - .5);
  float houle = b1.r * .6 + b2.g * .4;
  vec3 teinte = mix(vec3(.022, .125, .255), vec3(.052, .262, .42), smoothstep(.3, .7, houle));
  float maille = texture2D(uBruit, m * vec2(.062, .135) + tord * .34 + vec2(uT * .007, -uT * .009)).b, risee = texture2D(uBruit, m * vec2(.045, .17) + tord * .5 + vec2(-uT * .006, uT * .012) + .37).b;
  float reflet = smoothstep(.5, 1., maille) * smoothstep(.42, .74, b2.r + b1.g * .25);
  // le quadrillage, posé sur l'eau
  vec2 c = vec2(m.x, abs(m.y) - ${MER.moi.toFixed(1)}); c.y *= sign(m.y);
  float dedans = step(max(abs(c.x), abs(c.y)), 5.);
  teinte = mix(teinte * .93, teinte * 1.1 + vec3(.0, .012, .016), dedans);
  teinte += vec3(.07, .17, .20) * reflet * mix(.8, .5, dedans);
  teinte += vec3(.42, .55, .58) * smoothstep(.72, 1., risee) * smoothstep(.56, .72, b1.g * .6 + b2.r * .5) * mix(1., .4, dedans); // moutons
  vec2 cc = c + tord * .05, l = abs(fract(cc + .5) - .5), f = max(fwidth(c), vec2(.001));
  vec2 trait = 1. - smoothstep(vec2(.012), vec2(.012) + f * 1.4, l);
  teinte = mix(teinte, vec3(.36, .66, .78), max(trait.x, trait.y) * dedans * .62);
  // la colonne et la rangée visées
  vec2 v = abs(c - uVise.xy); float bande = max(step(v.x, .5), step(v.y, .5)) * dedans * uVise.z;
  teinte = mix(teinte, teinte * 1.35 + vec3(.05, .06, .04), bande * .5);
  // les ronds des impacts
  float ecume = 0.;
  for (int i = 0; i < 6; i++) { float age = uT - uChoc[i].z; if (age < 0. || age > 2.6) continue; float d = length(m - uChoc[i].xy), r = .25 + 1.9 * (1. - exp(-age * 1.5)), k = 1. - age / 2.6;
    ecume += k * k * (smoothstep(.16, .0, abs(d - r)) * .9 + smoothstep(.1, .0, abs(d - r * .62)) * .5 * k + smoothstep(r, r * .3, d) * smoothstep(.35, .8, maille + k * .35) * .75); }
  teinte = mix(teinte, vec3(.78, .9, .94), min(1., ecume));
  teinte += vec3(1., .42, .12) * uLueur.z * exp(-dot(m - uLueur.xy, m - uLueur.xy) * .28);
  diffuseColor.rgb = teinte; diffuseColor.a = mix(.9, 1., min(1., ecume));`);
    };
    return m;
  }
  const toile = (l, h, f) => { const c = document.createElement('canvas'); c.width = l; c.height = h; f(c.getContext('2d'), l, h); return c; };
  const reperes = () => toile(1024, 1024, (g, n) => { // lettres en haut, chiffres à gauche
    const u = n / 12; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${u * .5}px SG, sans-serif`; g.fillStyle = '#eafaff'; g.shadowColor = '#0a2c49'; g.shadowBlur = 8; g.shadowOffsetY = 2;
    for (let i = 0; i < 10; i++) { g.fillText(LETTRES[i], (i + 1.5) * u, u * .58); g.fillText(i + 1, u * .6, (i + 1.53) * u); }
  });
  function batir() {
    const T = T3, rendu = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }), dpr = Math.min(devicePixelRatio || 1, 2);
    rendu.setPixelRatio(dpr); rendu.toneMapping = T.NeutralToneMapping; rendu.shadowMap.enabled = true; rendu.shadowMap.type = T.PCFShadowMap; rendu.shadowMap.autoUpdate = false;
    zone.prepend(rendu.domElement); rendu.domElement.addEventListener('webglcontextrestored', () => { ombres(); });
    const scene = new T.Scene(); scene.background = new T.Color('#0e3f66');
    const bruit = bruitTexture(), u = { uBruit: { value: bruit }, uT: { value: 40 }, uChoc: { value: Array.from({ length: 6 }, () => new T.Vector3(0, 0, -99)) }, uLueur: { value: new T.Vector4() }, uVise: { value: new T.Vector4(0, 0, 0, 0) } };
    sc = { rendu, scene, u, bruit, dpr, oeil: new T.PerspectiveCamera(CHAMP * 180 / Math.PI, 1, 2, 160), anims: new Set(), rid: 0, dernier: 0, lent: 0, mers: {}, geos: { moi: [], sien: [] }, navires: { moi: [], sien: [] }, cam: null, cote: null, choc: 0, secousse: 0 };
    sc.bois = new T.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .05, side: T.DoubleSide }); sc.epave = new T.MeshStandardMaterial({ vertexColors: true, color: '#8b8f9c', roughness: .85, side: T.DoubleSide }); sc.rouge = new T.MeshStandardMaterial({ vertexColors: true, color: '#ffb3a0', emissive: '#c42a08', emissiveIntensity: .45, roughness: .7, side: T.DoubleSide });
    sc.ecume = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, opacity: .85 });
    const soleil = sc.soleil = new T.DirectionalLight('#fff3df', 2.7); soleil.castShadow = true; soleil.shadow.mapSize.set(1024, 1024); soleil.shadow.radius = 2.5; soleil.shadow.bias = -.0008; soleil.shadow.normalBias = .02;
    Object.assign(soleil.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 40 }); scene.add(soleil, soleil.target, new T.HemisphereLight('#dff3ff', '#3f7ea0', 1.5));
    const nappe = new T.Mesh(new T.PlaneGeometry(260, 260).rotateX(-Math.PI / 2), eau()); nappe.receiveShadow = true; nappe.renderOrder = 1; scene.add(nappe);
    const lettres = new T.CanvasTexture(reperes()); lettres.colorSpace = T.SRGBColorSpace; lettres.anisotropy = 4; const ml = new T.MeshBasicMaterial({ map: lettres, transparent: true, depthWrite: false }), pl = new T.PlaneGeometry(12, 12).rotateX(-Math.PI / 2);
    for (const c of ['moi', 'sien']) { const g = sc.mers[c] = new T.Group(); g.position.z = MER[c]; scene.add(g); const o = new T.Mesh(pl, ml); o.position.y = .015; o.renderOrder = 2; g.add(o); }
    // la ligne de flotteurs autour des grilles
    const perles = new T.InstancedMesh(new T.SphereGeometry(.075, 10, 8).scale(1, .8, 1), new T.MeshStandardMaterial({ roughness: .5 }), 164), M = new T.Matrix4(), rg = new T.Color('#f5512b'), bl = new T.Color('#f6fbfc'); let n = 0;
    for (const c of ['moi', 'sien']) { for (let i = 0; i < 20; i++) for (const [x, z] of [[-5.03 + i * .503, -5.03], [5.03, -5.03 + i * .503], [5.03 - i * .503, 5.03], [-5.03, 5.03 - i * .503]]) { const gros = !i, s = gros ? 2 : i % 2 ? .75 : 1; perles.setMatrixAt(n, M.makeScale(s, s, s).setPosition(x, .02, z + MER[c])); perles.setColorAt(n++, gros || i % 4 === 0 ? rg : bl); } }
    perles.count = n; perles.castShadow = true; scene.add(perles);
    // bouées : blanche pour un coup à l'eau, rouge barrée d'une croix pour un coup au but
    const pions = (l, nb, ombre = true) => { const g = T.BufferGeometryUtils.mergeGeometries(l); l.forEach(x => x.dispose()); const o = new T.InstancedMesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: .5 }), nb); o.count = 0; o.castShadow = ombre; o.receiveShadow = true; o.frustumCulled = false; scene.add(o); return o; };
    const tour = (c, pts) => peindre3(new T.LatheGeometry(pts.map(a => new T.Vector2(...a)), 24), c);
    sc.rates = pions([tour('#f4fbfd', [[.19, -.06], [.2, 0], [.17, .07], [.11, .12], [.0, .135]]), tour('#8fc6dd', [[.2, -.02], [.235, .01], [.235, .035], [.19, .05]])], 200);
    const croix = a => peindre3(new T.BoxGeometry(.34, .03, .085).rotateY(a).translate(0, .15, 0), '#fff1ea');
    sc.buts = pions([tour('#f5512b', [[.3, -.08], [.32, .03], [.29, .1], [.2, .14], [0, .15]]), tour('#ffd9cc', [[.3, -.06], [.37, -.02], [.385, .03], [.36, .07], [.3, .08]]), croix(Math.PI / 4), croix(-Math.PI / 4)], 40);
    sc.debris = pions([pave('#5b4331', .34, .03, .07, .36, .0, -.26, .01), pave('#7a5a40', .24, .03, .06, -.38, .0, .22, .01), pave('#2f3b4e', .15, .04, .1, -.3, .0, -.32, .01)].map((g, i) => g.rotateY(i * .5)), 40);
    // le viseur
    const jaune = new T.MeshBasicMaterial({ color: '#ffd23f', transparent: true, depthWrite: false, depthTest: false }), traits = [new T.RingGeometry(.33, .41, 40).rotateX(-Math.PI / 2)]; for (let i = 0; i < 4; i++) traits.push(new T.PlaneGeometry(.34, .085).translate(.53, 0, 0).rotateX(-Math.PI / 2).rotateY(i * Math.PI / 2));
    sc.viseur = new T.Mesh(T.BufferGeometryUtils.mergeGeometries(traits), jaune); sc.viseur.renderOrder = 5; sc.viseur.visible = false; sc.mers.sien.add(sc.viseur); sc.cible = new T.Mesh(new T.RingGeometry(.28, .39, 36).rotateX(-Math.PI / 2), jaune); sc.cible.renderOrder = 5; sc.cible.visible = false; scene.add(sc.cible);
    // l'empreinte d'un bateau qu'on déplace
    sc.pas = new T.InstancedMesh(new T.PlaneGeometry(.94, .94).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ transparent: true, opacity: .5, depthWrite: false }), 5); sc.pas.count = 0; sc.pas.renderOrder = 3; sc.pas.frustumCulled = false; sc.pas.setColorAt(0, bl); sc.mers.moi.add(sc.pas);
    // l'obus
    sc.obus = new T.Mesh(T.BufferGeometryUtils.mergeGeometries([peindre3(new T.CapsuleGeometry(.1, .22, 6, 14), '#39445a'), peindre3(new T.CylinderGeometry(.104, .104, .06, 14).translate(0, -.06, 0), '#f5512b')]), new T.MeshStandardMaterial({ vertexColors: true, roughness: .35, metalness: .4 })); sc.obus.scale.setScalar(1.45); sc.obus.castShadow = true; sc.obus.visible = false; scene.add(sc.obus);
    particules(); taille = ''; sc.cote = 'moi'; mesures();
  }

  // --- Feu, fumée, écume : des particules que la carte graphique fait vivre seule ---
  const BOUCLES = 280, TOUT = 1000, GENRE = { fumee: 0, feu: 1, eau: 2, eclat: 3, lueur: 4 };
  function particules() {
    const T = T3, g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    sc.pa = {}; for (const [n, k] of [['aP', 3], ['aV', 3], ['aT', 4], ['aF', 4], ['aC', 4], ['aD', 2]]) { const a = sc.pa[n] = new T.InstancedBufferAttribute(new Float32Array(TOUT * k), k); a.setUsage(T.DynamicDrawUsage); g.setAttribute(n, a); }
    for (let i = 0; i < TOUT; i++) sc.pa.aT.setXYZW(i, -99, 1, 0, 0);
    g.instanceCount = TOUT; sc.libre = BOUCLES;
    const m = new T.ShaderMaterial({ uniforms: { uT: sc.u.uT, uBruit: sc.u.uBruit }, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      vertexShader: `precision highp float; attribute vec3 aP, aV; attribute vec4 aT, aF, aC; attribute vec2 aD; uniform float uT; varying vec2 vU; varying vec4 vC; varying vec3 vA;
void main() { float a = (uT - aT.x) / aT.y; a = aT.z > .5 ? fract(a) : a; float t = a * aT.y, vif = step(0., a) * step(a, 1.);
  float d = aD.x > .01 ? (1. - exp(-aD.x * t)) / aD.x : t; vec3 q = aP + aV * d; q.y -= .5 * aT.w * t * t; if (q.y < -.1) vif = 0.;
  float s = mix(aF.x, aF.y, 1. - (1. - a) * (1. - a)) * vif, r = aF.z + a * (aD.y - .5) * 2.; vec2 c = position.xy;
  vec4 v = viewMatrix * vec4(q, 1.); v.xy += vec2(c.x * cos(r) - c.y * sin(r), c.x * sin(r) + c.y * cos(r)) * s; v.z += .3;
  vU = c; vC = aC; vA = vec3(a, aF.w, aD.y); gl_Position = vif > 0. ? projectionMatrix * v : vec4(2., 2., 2., 1.); }`,
      fragmentShader: `precision highp float; uniform sampler2D uBruit; varying vec2 vU; varying vec4 vC; varying vec3 vA;
void main() { float a = vA.x, r = length(vU); if (r > 1.) discard; vec2 uv = vU * .19 + vA.z * vec2(3.7, 7.1); float n = texture2D(uBruit, uv + vec2(0., -a * .12)).r, n2 = texture2D(uBruit, uv * 1.9).g; vec4 o;
  float bord = 1. - r - (n * .7 + n2 * .5 - .5) * 1.1;
  if (vA.y < .5) { float q = smoothstep(.02, .42, bord) * smoothstep(0., .12, a) * (1. - a) * (1. - a * .4) * vC.a; vec3 t = vC.rgb * (.75 + .7 * clamp(.5 + (vU.y * .8 - vU.x * .5) * .6 + (n - .5), 0., 1.)); o = vec4(t * q, q); }
  else if (vA.y < 1.5) { float ch = bord * 1.25 + .28 - a * .95, q = smoothstep(.0, .22, ch); vec3 t = mix(vec3(.72, .07, .015), vec3(1., .42, .05), smoothstep(.05, .35, ch)); t = mix(t, vec3(1., .88, .45), smoothstep(.35, .75, ch)); o = vec4(t * q, q * .72) * vC.a; }
  else if (vA.y < 2.5) { float q = smoothstep(a * .5, a * .5 + .34, bord + .16) * (1. - a * a) * vC.a; vec3 t = mix(vec3(.42, .68, .8), vec3(1.), clamp(.62 + (vU.y * .8 - vU.x * .5) * .55 + (n - .5) * .9, 0., 1.)); o = vec4(t * q, q); }
  else if (vA.y < 3.5) { float q = smoothstep(1., .65, r) * smoothstep(1., .8, a) * vC.a; o = vec4(vC.rgb * q, q); }
  else { float q = (1. - r) * (1. - r) * (1. - a) * vC.a; o = vec4(vC.rgb * q, 0.); }
  gl_FragColor = linearToOutputTexel(vec4(o.a > 0. ? o.rgb / max(o.a, .0001) : o.rgb, 1.)); gl_FragColor = o.a > 0. ? vec4(gl_FragColor.rgb * o.a, o.a) : vec4(gl_FragColor.rgb, 0.); }` });
    const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 8; sc.scene.add(o);
  }
  const TEINTES = new Map(), teinteDe = c => { let t = TEINTES.get(c); if (!t) TEINTES.set(c, t = new T3.Color(c)); return t; };
  function grain(i, genre, { p, v = [0, 0, 0], retard = 0, vie = 1, boucle = 0, poids = 0, t0 = .2, t1 = .2, tour, couleur = '#fff', a = 1, frein = 0, sel }) {
    const q = sc.pa, c = teinteDe(couleur), s = sel ?? Math.random(); q.aP.setXYZ(i, ...p); q.aV.setXYZ(i, ...v); q.aT.setXYZW(i, sc.u.uT.value + retard, vie, boucle, poids); q.aF.setXYZW(i, t0, t1, tour ?? s * 6.28, GENRE[genre]); q.aC.setXYZW(i, c.r, c.g, c.b, a); q.aD.setXY(i, frein, s);
  }
  const marquer = () => { for (const a of Object.values(sc.pa)) a.needsUpdate = true; reveiller(); };
  function jet(genre, n, f) { if (!sc || calme.matches) return; for (let i = 0; i < n; i++) { grain(sc.libre, genre, f(i)); if (++sc.libre >= TOUT) sc.libre = BOUCLES; } marquer(); }
  const rond2 = (r, y = 0) => { const a = Math.random() * 6.283, d = r * Math.sqrt(Math.random()); return [Math.cos(a) * d, y, Math.sin(a) * d]; };
  function ronds(x, z) { const c = sc.u.uChoc.value[sc.choc++ % 6]; c.set(x, z, calme.matches ? -99 : sc.u.uT.value); reveiller(); }
  function gerbe(x, z, f = 1) { // une colonne d'eau, sa couronne, et les gouttes qui retombent
    ronds(x, z);
    jet('eau', 36 * f, i => { const k = i / 36, a = Math.random() * 6.28, l = (1 - k) * .34 + .05; return { p: [x + Math.cos(a) * .08, .05, z + Math.sin(a) * .08], v: [Math.cos(a) * l, (3.2 + 7.2 * k) * (.75 + .25 * f), Math.sin(a) * l], retard: k * .07, vie: hasard2(.85, 1.25), poids: 11.5, t0: .15, t1: .62 - .3 * k, a: .96 }; });
    jet('eau', 20 * f, i => { const a = i / 20 * 6.28 + Math.random() * .2; return { p: [x + Math.cos(a) * .22, .04, z + Math.sin(a) * .22], v: [Math.cos(a) * hasard2(.9, 1.6), hasard2(1.6, 2.8), Math.sin(a) * hasard2(.9, 1.6)], vie: hasard2(.5, .8), poids: 9, t0: .12, t1: .34, a: .95 }; });
    jet('eclat', 30 * f, () => { const [a, , b] = rond2(1.7); return { p: [x, .1, z], v: [a, hasard2(3.5, 9), b], retard: hasard2(0, .12), vie: 1.5, poids: 12, t0: .05, t1: .03, couleur: '#f2fbff' }; });
    jet('eau', 7, () => { const [a, , b] = rond2(.45); return { p: [x + a, .06, z + b], v: [a * .6, .12, b * .6], retard: hasard2(.45, .9), vie: hasard2(1.2, 2), t0: .25, t1: .75, a: .6, frein: 2 }; });
  }
  function explosion(x, z, y = .25, f = 1) {
    if (f >= 1) ronds(x, z); const L = sc.u.uLueur.value; L.set(x, z, 0.75 * f, 0); anime(520, k => { L.z = 0.75 * f * (1 - k) ** 2; });
    jet('fumee', 15 * f, () => { const [a, , b] = rond2(1.1); return { p: [x + a * .2, y + .1, z + b * .2], v: [a, hasard2(1.2, 3.4), b], retard: hasard2(.04, .25), vie: hasard2(1.2, 2.3), t0: .3, t1: hasard2(.7, 1.15) * f ** .4, couleur: Math.random() < .5 ? '#3a3b46' : '#1f2029', a: .9, frein: 1.6 }; });
    jet('feu', 20 * f, () => { const [a, , b] = rond2(1.9); return { p: [x, y, z], v: [a, hasard2(.6, 4), b], retard: hasard2(0, .1), vie: hasard2(.38, .8), t0: .28, t1: hasard2(.55, .95) * f ** .4, frein: 2.6 }; });
    jet('eclat', 20 * f, () => { const [a, , b] = rond2(3.6); return { p: [x, y, z], v: [a, hasard2(2.5, 7.5), b], vie: hasard2(.5, 1), poids: 11, t0: .05, t1: .015, couleur: '#ffc247' }; });
    jet('eclat', 9 * f, () => { const [a, , b] = rond2(2.4); return { p: [x, y, z], v: [a, hasard2(3, 7), b], vie: 1.3, poids: 11, t0: hasard2(.05, .1), t1: .05, couleur: '#20242f' }; });
    jet('lueur', 2, i => ({ p: [x, y + .2, z], vie: i ? .16 : .55, t0: i ? .7 : .6, t1: i ? 2 : 2.4, couleur: i ? '#ffe2a0' : '#ff6a18', a: i ? .8 : .5 }));
    if (!calme.matches) { sc.secousse = .16 * f; }
  }
  /** Les foyers qui durent : feu et fumée sur chaque case touchée, fumée seule sur les épaves. */
  function foyers(l) {
    let i = 0; const h = (c, k) => { const s = Math.sin(c * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
    for (const { c, x, y, z, feu } of l) {
      for (let k = 0; k < (feu ? 4 : 2) && i < BOUCLES; k++) grain(i++, 'fumee', { p: [x + (h(c, k) - .5) * .16, y + .1, z - .08], v: [.34 + h(c, k + 9) * .2, .95, -.3], retard: -h(c, k) - k * .7, vie: 2.8, boucle: 1, t0: .08, t1: feu ? .4 : .32, couleur: feu ? '#3d404c' : '#5c6270', a: feu ? .62 : .4, sel: h(c, k + 20) });
      if (feu) for (let k = 0; k < 4 && i < BOUCLES; k++) grain(i++, 'feu', { p: [x + (h(c, k + 5) - .5) * .2, y + .04, z + (h(c, k + 7) - .5) * .14], v: [.1, .75, -.06], retard: -k * .2 - h(c, 3), vie: .8, boucle: 1, t0: .25, t1: .1, tour: 0, a: .95, sel: h(c, k + 30) });
    }
    for (; i < BOUCLES; i++) sc.pa.aT.setXYZW(i, -99, 1, 0, 0); marquer();
  }

  // --- L'œil : un point de l'eau, une inclinaison, une échelle, et l'endroit de l'écran où ce point tombe ---
  function mesures() {
    if (!el || !p && !sc) return;
    const cle = `${el.clientWidth}x${el.clientHeight}x${el.className}${p?.pret}`; if (cle === taille) return; taille = cle;
    const pt = el.querySelector('.petite'), cv = pt.firstChild; pt.hidden = !p?.pret || !sc; sc && (sc.mini = el.clientHeight > 760 ? 84 : 60); cv.style.width = cv.style.height = (sc?.mini ?? 60) + 'px';
    const r = el.getBoundingClientRect(), tete = el.querySelector('.tete').getBoundingClientRect().bottom - r.top, haut = tete - 30;
    zone.style.top = haut + 'px'; el.style.setProperty('--tete', tete + 'px'); W = el.clientWidth; H = el.clientHeight - haut;
    if (!sc || !W || H < 50) return;
    sc.rendu.setSize(W, H); sc.oeil.aspect = W / H;
    const v = el.querySelector('.cadre').getBoundingClientRect(), R = { x0: 3, x1: W - 7, y0: v.top - r.top - haut + 2, y1: v.bottom - r.top - haut - 4 };
    const c = { x: 0, z: 0, phi: PHI, e: (W - 10) / 11, ax: W / 2, ay: (R.y0 + R.y1) / 2 };
    for (let i = 0; i < 12; i++) { // on cadre la grille et ses repères dans la place libre
      const P = [[-5.85, -5.8], [5.12, -5.8], [-5.85, 5.12], [5.12, 5.12]].map(q => projeter(q[0], q[1], c)), x0 = Math.min(P[0][0], P[2][0]), x1 = Math.max(P[1][0], P[3][0]), y0 = P[0][1], y1 = P[2][1], k = Math.min((R.x1 - R.x0) / (x1 - x0), (R.y1 - R.y0) / (y1 - y0));
      c.e *= k; c.ax += (R.x0 + R.x1) / 2 - (x0 + x1) / 2; c.ay += (R.y0 + R.y1) / 2 - (y0 + y1) / 2;
    }
    sc.base = c; regarder(sc.cote);
    const a = projeter(-5, -5, c), b = projeter(5, -5, c), d = projeter(-5, 5, c), f = projeter(5, 5, c), m = (a[0] + d[0]) / 2, n = (b[0] + f[0]) / 2; // la zone à toucher recouvre la grille
    Object.assign(mer.style, { left: m + 'px', width: n - m + 'px', top: a[1] + haut + 'px', height: d[1] - a[1] + 'px' });
  }
  const loin = c => H / c.e / 2 / Math.tan(CHAMP / 2);
  const projeter = (x, z, c, y = 0) => { const D = loin(c), dx = x - c.x, dz = z - c.z, s = Math.sin(c.phi), k = Math.cos(c.phi), f = c.e * D / (D - y * s - dz * k); return [c.ax + dx * f, c.ay + (dz * s - y * k) * f]; };
  function toucher(sx, sy) { const c = sc.cam, D = loin(c), k = (sy - c.ay) / (c.e * D), dz = k * D / (Math.sin(c.phi) + k * Math.cos(c.phi)); return [c.x + (sx - c.ax) * (D - dz * Math.cos(c.phi)) / (c.e * D), c.z + dz]; }
  function poserOeil(c) {
    sc.cam = c; const D = loin(c), o = sc.oeil, q = sc.secousse, sx = q ? hasard2(-q, q) : 0, sz = q ? hasard2(-q, q) : 0;
    o.position.set(c.x + sx, D * Math.sin(c.phi), c.z + sz + D * Math.cos(c.phi)); o.near = Math.max(1, D - 22); o.far = D + 40; o.up.set(0, 1, 0); o.lookAt(c.x + sx, 0, c.z + sz);
    o.setViewOffset(W, H, W / 2 - c.ax, H / 2 - c.ay, W, H);
  }
  const vueDe = cote => ({ ...sc.base, z: MER[cote] });
  function eclairer(cote) { const s = sc.soleil; s.position.set(-7, 15, MER[cote] - 7.5); s.target.position.set(0, 0, MER[cote]); ombres(); }
  function regarder(cote) { if (!sc?.base) return; sc.cote = cote; sc.trajet = null; poserOeil(vueDe(cote)); eclairer(cote); }
  function voler(vers, ms, recul = 0) {
    const de = { ...sc.cam }, n = sc.trajet = {}; if (calme.matches) ms = 0;
    return anime(ms, k => { if (sc.trajet !== n) return; const a = doux(k), c = {}; for (const i in vers) c[i] = mel(de[i], vers[i], a); c.e *= 1 - recul * Math.sin(Math.PI * k); poserOeil(c); });
  }
  async function aller(cote, ms = 820) {
    if (!sc || sc.cote === cote && !sc.plan) return;
    const change = sc.cote !== cote; sc.cote = cote; sc.plan = false; cadrer();
    if (change) setTimeout(() => sc && eclairer(sc.cote), calme.matches ? 0 : ms * .45);
    await voler(vueDe(cote), change ? ms : 420, change ? .22 : 0); cadrer();
  }
  function gros(cote, c) { // le plan rapproché, plus bas sur l'eau, pour voir l'obus tomber
    const b = sc.base, x = c % 10 - 4.5, z = Math.floor(c / 10) - 4.5, r = borne((b.ay - 120) / 200, .2, 1); sc.plan = true;
    return { x: x * .5, z: MER[cote] + z * .5, phi: .88, e: b.e * 1.2, ax: b.ax + 6, ay: b.ay + 34 * r };
  }

  // --- Le temps ---
  function boucle(t) {
    if (!sc) return; sc.rid = 0;
    const vif = sc.anims.size > 0 || tenu, dt = t - sc.dernier;
    if (!vif && dt < 31) { sc.rid = requestAnimationFrame(boucle); return; } // au repos, 30 images par seconde suffisent à la mer
    sc.dernier = t; const pas = borne(dt, 0, 60);
    if (!calme.matches) sc.u.uT.value += pas / 1000;
    for (const a of sc.anims) a(t, pas);
    if (sc.secousse) { sc.secousse = sc.secousse < .006 ? 0 : sc.secousse * Math.exp(-pas / 110); poserOeil(sc.cam); }
    bercer(); if (sc.ombres) { sc.rendu.shadowMap.needsUpdate = true; sc.ombres = false; }
    sc.rendu.render(sc.scene, sc.oeil);
    if (vif && dt < 200) { sc.lent = mel(sc.lent, dt, .03); if (sc.lent > 27 && sc.dpr > 1.25) { sc.dpr = Math.max(1.25, sc.dpr - .25); sc.lent = 16; sc.rendu.setPixelRatio(sc.dpr); } } // téléphone à la peine : moins de points
    if (sc.anims.size || tenu || !calme.matches && el.querySelector('.fin').hidden) sc.rid = requestAnimationFrame(boucle);
  }
  function reveiller() { if (sc && !sc.rid && !document.hidden) { sc.dernier = Math.max(sc.dernier, performance.now() - 40); sc.rid = requestAnimationFrame(boucle); } }
  const ombres = () => { if (sc) { sc.ombres = true; reveiller(); } };
  const anime = (ms, f) => new Promise(ok => { const s = sc; if (!s) return ok(); let d = 0; const a = (t, dt) => { d ||= t - dt; const k = ms ? borne((t - d) / ms, 0, 1) : 1; f(k, dt); if (k === 1) { s.anims.delete(a); ok(); } }; s.anims.add(a); reveiller(); });
  function bercer() {
    const t = sc.u.uT.value; for (const g of sc.navires[sc.cote]) if (g && !g.coule && !g.leve) { g.corps.position.y = Math.sin(t * 1.1 + g.phase) * .012; g.corps.rotation.x = Math.sin(t * .9 + g.phase * 2) * .03; g.corps.rotation.z = Math.sin(t * .7 + g.phase) * .008; }
    if (sc.viseur.visible) sc.viseur.scale.setScalar(1 + .05 * Math.sin(t * 5)); if (sc.cible.visible) sc.cible.scale.setScalar(1 + .25 * Math.sin(t * 9));
  }

  // --- Ce qui est posé sur l'eau ---
  /** Dessine tout d'un coup, sans animation : flottes, bouées, foyers. */
  function disposer(q) {
    if (!sc) return;
    const f = q.pret ? q.flotte : flotte;
    f.forEach((b, k) => { const g = sc.navires.moi[k] ??= bateau('moi', k); if (!g.leve) { placer(g, b); couler(g, q.pret && cases(b).every(c => q.recus.includes(c)) ? 1 : 0); } });
    for (let k = 0; k < 5; k++) { const b = q.sienne[k]; let g = sc.navires.sien[k]; if (!b) { if (g) { sc.mers.sien.remove(g); sc.navires.sien[k] = null; } continue; } g ??= sc.navires.sien[k] = bateau('sien', k); g.visible = true; placer(g, b); couler(g, b.coule ? 1 : 0); }
    const miennes = new Map(q.pret ? q.flotte.flatMap((b, k) => cases(b).map(c => [c, k])) : []);
    marques(q.tirs.filter(t => !t.attend).map(t => ({ cote: 'sien', c: t.c, ok: t.ok })), q.recus.map(c => ({ cote: 'moi', c, ok: miennes.has(c) })), q); ombres();
  }
  const Mx = () => sc.mx ??= new T3.Matrix4();
  function marques(tirs, recus, q) {
    sc.poses = { tirs, recus }; const M = Mx(), fo = [], finis = new Set(); let a = 0, b = 0, d = 0;
    for (const [n, l] of [['sien', q.sienne], ['moi', q.pret ? q.flotte : []]]) l.forEach((x, k) => { if (x && sc.navires[n][k]?.coule) cases(x).forEach(c => finis.add(n + c)); });
    for (const { cote, c, ok } of [...tirs, ...recus]) {
      const x = c % 10 - 4.5, z = Math.floor(c / 10) - 4.5 + MER[cote], tourne = (c * 2.4) % 6.28;
      if (!ok) { sc.rates.setMatrixAt(a++, M.makeRotationY(tourne).setPosition(x, 0, z)); continue; }
      const noye = finis.has(cote + c), y = noye ? .4 : cote === 'moi' ? .42 : .02, s = noye ? .62 : cote === 'moi' ? .72 : 1;
      sc.buts.setMatrixAt(b++, M.makeScale(s, s, s).setPosition(x, y, z)); if (cote === 'sien' && !noye) sc.debris.setMatrixAt(d++, M.makeRotationY(tourne).setPosition(x, 0, z));
      fo.push({ c, x, y: y + .05, z, feu: !noye });
    }
    sc.rates.count = a; sc.buts.count = b; sc.debris.count = d; for (const o of [sc.rates, sc.buts, sc.debris]) o.instanceMatrix.needsUpdate = true;
    foyers(fo); ombres();
  }

  // --- Placement : on glisse un bateau, on le touche pour le tourner ---
  const enMer = e => { const r = zone.getBoundingClientRect(), [x, z] = toucher(e.clientX - r.left, e.clientY - r.top); return [x + 5, z - MER[sc.cote] + 5]; };
  const peutViser = () => sc && p?.pret && p.tour && !p.fini && !attente && !file && sc.cote === 'sien' && !sc.plan;
  function appui(e) {
    if (!sc || !p || p.fini || tenu || e.button) return;
    const [x, y] = enMer(e);
    if (!p.pret && !attente) {
      let k = -1, m = .95; flotte.forEach((b, i) => { for (const c of cases(b)) { const d = Math.max(Math.abs(c % 10 + .5 - x), Math.abs(Math.floor(c / 10) + .5 - y)); if (d < m) { m = d; k = i; } } }); if (k < 0) return;
      const b = flotte[k], [cx, cz] = ou(b); tenu = { id: e.pointerId, k, dx: x - 5 - cx, dz: y - 5 - cz, x: e.clientX, y: e.clientY, bouge: false };
    } else if (peutViser()) { tenu = { id: e.pointerId, vise: true }; viserEn(x, y); }
    if (tenu) { try { mer.setPointerCapture(e.pointerId); } catch {} reveiller(); }
  }
  function viserEn(x, y) { const c = borne(Math.floor(y), 0, 9) * 10 + borne(Math.floor(x), 0, 9); if (c !== vise && !p.tirs.some(t => t.c === c)) { vise = c; vibrer(4); dessinerVise(); } }
  function bouge(e) {
    if (e.pointerId !== tenu?.id || !sc) return;
    const [x, y] = enMer(e);
    if (tenu.vise) { if (peutViser()) viserEn(x, y); return; }
    if (!tenu.bouge) { if (Math.hypot(e.clientX - tenu.x, e.clientY - tenu.y) < 8) return; tenu.bouge = true; lever(tenu); }
    const b = flotte[tenu.k], m = (b.n - 1) / 2, px = borne(x - 5 - tenu.dx - (b.v ? 0 : m), -4.5, b.v ? 4.5 : 5.5 - b.n) + 4.5, py = borne(y - 5 - tenu.dz - (b.v ? m : 0), -4.5, b.v ? 5.5 - b.n : 4.5) + 4.5;
    tenu.vers = [px - 4.5 + (b.v ? 0 : m), py - 4.5 + (b.v ? m : 0)];
    const c = { ...b, p: Math.round(py) * 10 + Math.round(px) }; if (c.p !== tenu.cible?.p) { tenu.cible = c; tenu.ok = libre(c, tenu.k); vibrer(3); empreinte(c, tenu.k); sc.navires.moi[tenu.k].corps.material = tenu.ok ? sc.bois : sc.rouge; }
  }
  function lever(t) { // le bateau monte sous le doigt et suit en douceur
    const g = sc.navires.moi[t.k]; g.leve = true; g.ecume.visible = false; t.vers = [g.position.x, g.position.z]; let v = 0;
    const suit = (_, dt) => { if (tenu !== t) { sc.anims.delete(suit); return; } const k = 1 - Math.exp(-dt / 38), dx = (t.vers[0] - g.position.x) * k; g.position.x += dx; g.position.z += (t.vers[1] - g.position.z) * k; g.position.y += (.6 - g.position.y) * k; v = mel(v, borne(dx * 1.6, -.35, .35), .25); g.corps.rotation.set(0, 0, 0); g.rotation.z = -v * .6; g.scale.setScalar(1 + .05 * g.position.y / .6); sc.ombres = true; };
    sc.anims.add(suit); reveiller();
  }
  function empreinte(b, k) {
    const M = Mx(), o = sc.pas; if (!b) { o.count = 0; return ombres(); }
    const autres = occupees(k), rouge = teinteDe('#ff4a22'), clair = teinteDe('#d9f7ff'); cases(b).forEach((c, i) => { o.setMatrixAt(i, M.makeTranslation(c % 10 - 4.5, .025, Math.floor(c / 10) - 4.5)); o.setColorAt(i, autres.has(c) ? rouge : clair); });
    o.count = b.n; o.instanceMatrix.needsUpdate = o.instanceColor.needsUpdate = true; reveiller();
  }
  function rejoindre(k, b, ms = 260, saut = 0) { // un bateau glisse jusqu'à sa place et se repose
    const g = sc.navires.moi[k], n = g.va = {}, [x, z] = ou(b), A = g.position.clone(), a0 = g.rotation.y, a1 = b.v ? Math.PI / 2 : 0, s0 = g.scale.x; g.leve = true; g.corps.material = sc.bois;
    return anime(calme.matches ? 0 : ms, q => { if (g.va !== n) return; const t = doux(q); g.position.set(mel(A.x, x, t), mel(A.y, 0, t) + saut * Math.sin(Math.PI * q), mel(A.z, z, t)); g.rotation.set(0, mel(a0, a1, t), 0); g.scale.setScalar(mel(s0, 1, t)); sc.ombres = true; if (q === 1) { g.leve = false; g.ecume.visible = true; ronds(x, z + MER.moi); } });
  }
  function lache(e) {
    if (e.pointerId !== tenu?.id) return; const g = tenu; tenu = null; if (g.vise || !sc) return;
    const b = flotte[g.k]; empreinte(null);
    if (g.bouge) { const ok = g.cible && g.ok; if (ok) flotte[g.k] = g.cible; rejoindre(g.k, flotte[g.k], ok ? 200 : 320); if (ok) { vibrer(8); son('clapot', { vol: .7 }, 'mer'); } else { vibrer([12, 40, 12]); Sons.jouer('refus'); } }
    else { // tourner : sur place, ou à la position libre la plus proche
      const [x0, y0] = ou(b), v = !b.v; let m = null, dm = 99;
      for (let c = 0; c < 100; c++) { const t = { ...b, v, p: c }; if (!libre(t, g.k)) continue; const [x, y] = ou(t), d = Math.hypot(x - x0, y - y0) + (x + y) * 1e-4; if (d < dm) { m = t; dm = d; } }
      if (m) { flotte[g.k] = m; rejoindre(g.k, m, 260, .35); vibrer(8); son('clapot', { vol: .6 }, 'mer'); }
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
  function dessinerVise() {
    if (!p?.pret) return;
    const oui = vise !== null && peutViser(), b = el.querySelector('.feu');
    if (sc) { sc.viseur.visible = oui; const v = sc.u.uVise.value; v.set(0, 0, 0, 0); if (oui) { const x = vise % 10 - 4.5, z = Math.floor(vise / 10) - 4.5; sc.viseur.position.set(x, .06, z); v.set(x, z, 1, 0); } reveiller(); }
    const retour = sc && p.tour && !p.fini && !attente && !file && sc.cote === 'moi'; b.disabled = !oui && !retour;
    poserTexte(b, retour ? 'Retour au tir' : p.fini ? '' : !p.autrePret ? 'En attente…' : enVol || feu ? 'Feu !' : p.tour && !file ? (oui ? `Tirer en ${nomCase(vise)}` : 'Choisis une case') : `${S.autre} vise…`);
  }
  function tirer() {
    if (vise === null || !peutViser()) return;
    const c = vise, jeton = passage, mien = enVol = { c, e: null }; vise = null; regard = null; vibrer([14, 30, 8]); file++;
    suite = suite.then(() => tir(c, true, jeton, mien)).catch(rate).then(() => { if (jeton === passage) { file--; enVol = null; finir(p, true); } });
    jouer('bataille', { t: 'tir', c }, q => { q.tirs.push({ c, attend: true }); q.tour = false; }); dessinerVise();
  }
  const rate = e => { console.warn(e); };
  /** Un obus part, retombe sur la case ; l'effet attend la réponse du serveur. */
  async function tir(c, moi, jeton, mien, e) {
    const cote = moi ? 'sien' : 'moi', x = c % 10 - 4.5, z = Math.floor(c / 10) - 4.5 + MER[cote], ok = () => jeton === passage && sc;
    feu = moi; dessinerVise();
    titre(moi ? 'Feu !' : S.autre, `${moi ? '' : 'tire en '}${nomCase(c)}`);
    if (!ok()) { while (mien && !mien.e && attente && jeton === passage) await pause(40); if (jeton === passage && (e ??= mien?.e)) verdict(e); return; }
    if (sc.cote !== cote) await aller(cote, 620); if (!ok()) return;
    son('canon', moi ? {} : { vol: .6, vitesse: .82 }, 'tir');
    if (!calme.matches) {
      const ms = 900, A = new T3.Vector3(x * .35, .4, MER[cote] + (moi ? 12.5 : -13)), B = new T3.Vector3(x, .1, z), o = sc.obus, q = new T3.Vector3(), d = new T3.Vector3(), haut = new T3.Vector3(0, 1, 0); let trace = 0;
      voler(gros(cote, c), ms * .92); o.visible = true;
      jet('feu', 12, () => { const [a, , b] = rond2(.9); return { p: [A.x, .5, A.z], v: [a, hasard2(1, 3), (moi ? -2.5 : 2.5) + b], vie: hasard2(.25, .5), t0: .3, t1: .8, frein: 2 }; }); jet('fumee', 10, () => { const [a, , b] = rond2(1); return { p: [A.x, .5, A.z], v: [a, hasard2(.6, 2), (moi ? -2 : 2) + b], vie: hasard2(1, 1.8), t0: .3, t1: 1, couleur: '#d5dde4', a: .7, frein: 1.5 }; });
      await anime(ms, k => {
        o.position.lerpVectors(A, B, k); o.position.y += 6.2 * 4 * k * (1 - k); d.copy(B).sub(A); d.y += 6.2 * 4 * (1 - 2 * k); o.quaternion.setFromUnitVectors(haut, d.normalize()); sc.ombres = true;
        if (k - trace > .014 && k < .97) { trace = k; q.copy(o.position); jet('fumee', 1, () => ({ p: [q.x, q.y, q.z], v: [0, .15, 0], vie: .8, t0: .2, t1: .36, couleur: '#eef4f7', a: .5 })); }
      });
      if (!ok()) return; o.visible = false;
    }
    if (mien && !mien.e && attente) { sc.cible.position.set(x, .06, z); sc.cible.visible = true; reveiller(); while (!mien.e && attente && jeton === passage) await pause(30); if (!ok()) return; sc.cible.visible = false; }
    e ??= mien?.e; if (!e) { await aller(cote); return; } // le serveur n'a pas pris ce coup
    await impact(e, cote, x, z, ok); // l'œil repart ensuite, directement vers la mer suivante
  }
  async function impact(e, cote, x, z, ok) {
    const q = p, moi = cote === 'sien', l = sc.poses[moi ? 'tirs' : 'recus'];
    const ajouter = () => { if (!l.some(t => t.c === e.c)) l.push({ cote, c: e.c, ok: e.touche }); marques(sc.poses.tirs, sc.poses.recus, { ...q, sienne: q.sienne.map((b, k) => sc.navires.sien[k] ? b : null) }); miniature(); };
    verdict(e);
    if (!e.touche) { son('gerbe', { vol: .95 }, 'eau'); gerbe(x, z); await pause(calme.matches ? 250 : 360); if (!ok()) return; ajouter(); await pause(calme.matches ? 500 : 380); return; }
    son('explosion', {}, e.coule === null ? 'touchee' : 'coule'); explosion(x, z, moi ? .15 : .4);
    await pause(calme.matches ? 0 : 260); if (!ok()) return; ajouter();
    if (e.coule === null) { await pause(600); return; }
    // coulé : il se montre, les explosions courent le long du bord, il se couche et s'enfonce
    const k = e.coule, b = moi ? q.sienne[k] : q.flotte[k]; if (!b) { await pause(800); return; }
    let g = sc.navires[cote][k]; if (!g) { g = sc.navires[cote][k] = bateau(cote, k); placer(g, b); g.corps.position.y = -.9; }
    g.leve = true; g.ecume.visible = false; const de = g.corps.position.y;
    if (calme.matches) { couler(g, 1); g.leve = false; ajouter(); await pause(500); return; }
    const cs = cases(b); cs.forEach((c, i) => setTimeout(() => { if (!ok()) return; const X = c % 10 - 4.5, Z = Math.floor(c / 10) - 4.5 + MER[cote]; explosion(X, Z, .35, .55); if (i % 2) son('explosion', { vol: .5, vitesse: 1.15 }); }, 180 + i * 130));
    await anime(300, t => { g.corps.position.y = mel(de, 0, doux(t)); sc.ombres = true; }); if (!ok()) return;
    son('bulles', { vol: .9, quand: .5 });
    setTimeout(() => ok() && jet('eau', 34, i => { const c = cs[i % cs.length], [a, , d] = rond2(.5); return { p: [c % 10 - 4.5 + a, .05, Math.floor(c / 10) - 4.5 + MER[cote] + d], v: [a * .3, .5, d * .3], retard: hasard2(0, 1.3), vie: hasard2(.5, 1), t0: .05, t1: .3, a: .8 }; }), 500);
    await anime(1900, t => { couler(g, Math.max(.001, t)); sc.ombres = true; }); if (!ok()) return;
    g.leve = false; ajouter(); await pause(350);
  }
  function verdict(e) {
    el.style.setProperty('--ban', e.c < 40 ? 'calc(100% - 200px - var(--bas))' : 'calc(var(--tete) + 48px)'); // le bandeau ne cache pas l'impact
    if (e.coule !== null) { banniere(e.j ? 'Coulé !' : `${NOMS_B[e.coule]} perdu`); vibrer(e.j ? [20, 30, 60] : [90, 50, 90]); }
    else if (e.touche) { if (e.j) banniere('Touché !'); vibrer(e.j ? 30 : 70); }
    titre(null, recit(p, e, true)); if (!sc) Sons.jouer(e.coule !== null ? 'coule' : e.touche ? 'touchee' : 'eau');
    if (e.j && e.coule !== null) el.querySelectorAll('.coques span')[e.coule].classList.add('coule');
  }

  // --- L'affichage suit les animations ---
  function titre(t, s) { const e = el.querySelector('.etat'); if (t !== null) poserTexte(e.querySelector('b'), t); if (s !== null) poserTexte(e.querySelector('small'), s); }
  const mieux = q => q.pret && (regard ?? (q.fini ? 'sien' : q.autrePret && q.tour ? 'sien' : 'moi')) || 'moi'; // la mer à regarder
  function cadrer() { // ce qui dépend de la mer qu'on regarde
    if (!p?.pret) return; miniature(); dessinerVise();
  }
  function miniature() { // l'autre mer, en petit : on la touche pour y aller
    const b = el.querySelector('.petite'); if (!p?.pret || !sc) { b.hidden = true; return; } b.hidden = false;
    const autre = sc.cote === 'moi' ? 'sien' : 'moi', c = b.firstChild, r = Math.min(devicePixelRatio || 1, 3), n = sc.mini, q = n * r / 10, g = c.getContext('2d');
    c.width = c.height = n * r; poserTexte(b.lastChild, autre === 'moi' ? 'Ta flotte' : 'En face'); b.setAttribute('aria-label', autre === 'moi' ? 'Voir ta flotte' : 'Voir la mer d’en face');
    g.fillStyle = '#1f6690'; g.fillRect(0, 0, c.width, c.width); g.fillStyle = '#ffffff1f'; for (let i = 1; i < 10; i++) { g.fillRect(i * q, 0, 1, c.width); g.fillRect(0, i * q, c.width, 1); }
    const poses = sc.poses ?? { tirs: [], recus: [] }, l = autre === 'moi' ? poses.recus : poses.tirs;
    (autre === 'moi' ? p.flotte : p.sienne).forEach((s, k) => { if (!s || !sc.navires[autre][k]) return; const noye = sc.navires[autre][k].coule; g.fillStyle = noye ? '#0c2545' : autre === 'moi' ? '#f4f8fa' : '#8fb0e6'; g.beginPath(); g.roundRect((s.p % 10 + .14) * q, (Math.floor(s.p / 10) + .14) * q, ((s.v ? 1 : s.n) - .28) * q, ((s.v ? s.n : 1) - .28) * q, q * .36); g.fill(); });
    for (const { c: k, ok } of l) { g.fillStyle = ok ? '#ff5a2e' : '#cfe8ef'; g.beginPath(); g.arc((k % 10 + .5) * q, (Math.floor(k / 10) + .5) * q, q * (ok ? .36 : .2), 0, 7); g.fill(); }
  }
  function recit(q, d, vif) {
    if (q.fini && !vif) return '';
    if (!vif && !q.tour && !S.present) return 'Hors ligne, la partie attend';
    if (d?.t !== 'tir') return q.tour ? 'Choisis une case, puis tire' : 'Choisit sa première cible';
    const r = d.coule !== null ? `${NOMS_B[d.coule]} coulé` : d.touche ? 'touché' : 'dans l’eau';
    return d.j ? `${nomCase(d.c)} : ${r}` : `${S.autre} en ${nomCase(d.c)} : ${r}`;
  }
  function maj(q) {
    if (!q || !el) return;
    const neuve = manche !== q.id, tourne = p && !neuve && !p.tour && q.tour, n = q.evts.at(-1)?.n ?? 0;
    p = q;
    if (neuve) {
      if (manche) { passage++; suite = Promise.resolve(); file = 0; if (sc) { sc.anims.clear(); sc.obus.visible = sc.cible.visible = false; sc.plan = false; sc.navires.sien.forEach((g, k) => { if (g) sc.mers.sien.remove(g); sc.navires.sien[k] = null; }); empreinte(null); } neuf = ''; }
      manche = q.id; vise = tenu = enVol = regard = null; flotte = null; vu = n;
      try { const s = JSON.parse(sessionStorage.flotte); if (s.id === q.id && s.flotte.length === 5) flotte = s.flotte; } catch {}
      flotte ??= auHasard(); if (q.pret) flotte = q.flotte; else memoriser();
      phase(q); disposer(q); regarder(mieux(q)); return finir(q);
    }
    phase(q);
    const jeton = passage;
    for (const e of q.evts) if (e.n > vu) {
      if (e.t !== 'tir') continue;
      if (e.j && enVol && !enVol.e && enVol.c === e.c) { enVol.e = e; continue; } // la réponse à l'obus qui vole
      file++; regard = null; const num = e.n;
      suite = suite.then(() => { if (jeton !== passage) return; if (vu - num > 3) { if (sc) disposer(p); return; } return tir(e.c, e.j, jeton, null, e); }).catch(rate).then(() => { if (jeton === passage) file--; }); // trop de retard : on ne montre que la fin
    }
    vu = Math.max(vu, n); majEntete(el, q, neuf || (S.present ? 'En ligne' : '')); dessinerVise();
    suite = suite.then(() => { if (jeton === passage && p === q && !file) return finir(q, tourne); });
  }
  function phase(q) { // placement ou bataille : la page change de forme
    el.classList.toggle('pose', !q.pret); mer.setAttribute('aria-label', q.pret ? 'La mer' : 'Ta flotte');
    mesures();
  }
  async function finir(q, sonne) {
    if (!q || p !== q || file) return;
    feu = false; const jeton = passage, reste = q.sienne.filter(b => !b?.coule).length, d = q.evts.at(-1), b = el.querySelector('.feu');
    neuf = !q.pret ? (q.autrePret ? 'Flotte en mer' : 'Place sa flotte') : !q.autrePret ? 'Place sa flotte' : `${reste} navire${reste > 1 ? 's' : ''} à flot`; majEntete(el, q, neuf);
    if (!q.pret) { titre('Place ta flotte', 'Glisse un bateau, touche-le pour le tourner'); b.disabled = false; poserTexte(b, 'Prêt'); miniature(); if (sc && !sc.navires.moi.length) disposer(q); return majFin(el, q); }
    el.querySelectorAll('.coques span').forEach((s, i) => s.classList.toggle('coule', !!q.sienne[i]?.coule));
    if (q.tirs.some(x => x.c === vise)) vise = null;
    if (sc && !attente) { const a = sc.poses; if (!a || a.tirs.length !== q.tirs.length || a.recus.length !== q.recus.length || q.sienne.some((s, k) => !!s !== !!sc.navires.sien[k])) disposer(q); }
    titre(q.fini ? 'Manche finie' : !q.autrePret ? 'Flotte en mer !' : q.tour ? 'À toi de tirer' : S.autre, !q.autrePret ? `${S.autre} place encore ses bateaux` : recit(q, d));
    if (sonne && q.tour && !q.fini && !document.hidden) { vibrer(20); Sons.jouer('tour'); }
    dessinerVise(); miniature();
    if (sc && !attente && (sc.cote !== mieux(q) || sc.plan)) { await aller(mieux(q)); if (jeton !== passage) return; }
    dessinerVise(); if (p === q) majFin(el, q); reveiller();
  }
  function clic(e) {
    const b = e.target.closest('button'); if (!b || !p) return;
    if (b.classList.contains('melanger')) { if (p.pret || tenu) return; flotte = auHasard(); memoriser(); vibrer(8); son('clapot', {}, 'mer'); if (sc) flotte.forEach((f, k) => rejoindre(k, f, 420 + k * 40, .8)); }
    else if (b.classList.contains('petite')) { if (!sc || file || tenu || sc.plan) return; regard = sc.cote === 'moi' ? 'sien' : 'moi'; aller(regard, 600).then(() => dessinerVise()); }
    else if (b.classList.contains('feu')) {
      if (p.pret) { if (sc?.cote === 'moi' && p.tour && !file && !attente) { regard = null; aller('sien', 600).then(() => dessinerVise()); return; } return tirer(); }
      if (attente || tenu) return; const f = flotte; Sons.jouer('depart'); vibrer(15); jouer('bataille', { t: 'flotte', flotte: f.map(({ p, v }) => ({ p, v })) }, q => { q.pret = true; q.flotte = f; });
    }
  }
  return { monter, maj, demonter, precharger, couleur: () => '#cfe8ef' };
})();
