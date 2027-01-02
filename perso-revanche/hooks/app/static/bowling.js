'use strict';
// Bowling. La boule et les quilles obéissent à de vraies lois physiques, calculées sur chaque téléphone à partir du même lancer ; three.js dessine la salle.
JEUX.bowling = (() => {
  // --- Physique : tout le calcul part des mêmes nombres arrondis et n'emploie que + - * / et racine, puis Rapier « déterministe » : deux téléphones trouvent la même chute ---
  // Repère en mètres : x vers la droite, y vers le haut, z négatif vers les quilles ; l'origine est au milieu de la ligne de faute.
  const borner = (v, a, b) => Math.max(a, Math.min(b, v));
  const PISTE = .525, LOIN = 18.29, RB = .108, MB = 6.8, MQ = 1.53, RIGOLE = .235, FOND = .09, QUAI = LOIN + .87, BOUT = QUAI + .85, MUR = PISTE + RIGOLE, PAS = 1 / 240, SAUT = 3, IPS = 240 / SAUT, CG = .147;
  const QUILLES = [[0, 0], [-1, 1], [1, 1], [-2, 2], [0, 2], [2, 2], [-3, 3], [-1, 3], [1, 3], [3, 3]].map(([a, b]) => [a * .1524, -LOIN - b * .264]);
  // Profil officiel d'une quille : hauteur et rayon, en mètres.
  const PROFIL = [[0, .0258], [.004, .0285], [.019, .0359], [.0572, .0496], [.0857, .0573], [.1143, .0605], [.1492, .058], [.1842, .047], [.2191, .0314], [.2381, .025], [.254, .0228], [.2762, .0237], [.2985, .0266], [.3207, .0306], [.3429, .0323]];
  const TETE = [.3486, .0323]; // le haut de la tête est une boule
  const grip = d => d < 11.5 ? .04 : d < 13 ? .04 + (d - 11.5) * .12 : .22; // huilée, puis sèche : c'est là que l'effet mord

  // Mode « Obstacles ». Un parcours par tour : des boudins aux bouts ronds, de [x1, z1] à [x2, z2], de rayon r ; « va » : de combien il glisse de chaque côté, « en » : durée d'un aller-retour en pas de calcul.
  const mur = (x1, z1, x2, z2, r = .06, va = 0, en = 0) => ({ x1, z1, x2, z2, r, va, en }), plot = (x, z, r = .085) => mur(x, z, x, z, r);
  const PARCOURS = [
    ['le plot', [plot(0, -9, .1)]],
    ['les deux piliers', [plot(-.31, -8.5, .1), plot(.31, -8.5, .1)]],
    ['le mur', [mur(-.46, -9, .23, -9)]],
    ['la porte', [mur(-.46, -9, -.15, -9), mur(.38, -9, .46, -9)]],
    ['la chicane', [mur(-.46, -5, -.25, -5), mur(.25, -13, .46, -13)]],
    ['le slalom', [plot(0, -6), plot(.27, -9.5), plot(-.27, -9.5), plot(0, -13)]],
    ['le portillon', [mur(-.24, -9, .24, -9, .06, .22, 600)]],
    ['l’entonnoir', [mur(-.46, -6, -.25, -10), mur(.46, -6, .25, -10)]],
    ['le grand virage', [mur(0, -5, 0, -13, .17), mur(.25, -9, .46, -9)]],
    ['la double porte', [mur(-.13, -6.5, .13, -6.5, .06, .28, 600), mur(-.13, -12, .13, -12, .06, -.28, 600)]],
  ], COURT = [0, 2, 4, 6, 9];
  const parcours = (tour, nb) => PARCOURS[nb === 5 ? COURT[tour] ?? 9 : Math.min(tour, 9)];
  /** Décalage d'un obstacle mobile après n pas : il ralentit au bout de sa course. */
  const glisse = (o, n) => { if (!o.va) return 0; const u = ((n % o.en) + o.en) % o.en / o.en, t = u < .5 ? 2 * u : 2 - 2 * u; return o.va * (2 * t * t * (3 - 2 * t) - 1); };
  const REBOND = .35, COURBE = .0125; // courbure de la trajectoire avec tout l'effet, en mode « Obstacles » : la même à toutes les vitesses

  /** La boule seule sur la piste : elle glisse, accroche, puis roule. S'arrête juste avant les quilles, ou au fond si elle part en rigole. « murs » : les obstacles ; « phase » : leur avance au départ, en pas. */
  function trajet({ x, a, v, c, phase = 0 }, murs = null) {
    const n = Math.sqrt(1 + a * a), b = { x, y: RB, z: 0, vx: v * a / n, vy: 0, vz: -v / n, wx: -v * .5 / RB, wz: murs ? 0 : -c * 1.3 / RB }, images = [], heurts = [], dt = PAS;
    let rigole = 0, i = 0, morte = 0, fin = 1e9, dernier = -99;
    for (; i < 240 * 6; i++) {
      if (i % SAUT === 0) { images.push([b.x, b.y, b.z, b.wx, 0, murs && !rigole ? b.wz - c * 9 : b.wz]); if (i >= fin || (rigole ? b.z < -BOUT + .2 : b.z < -LOIN + .75)) break; }
      if (!rigole) {
        if (murs) { // l'effet courbe, les obstacles repoussent
          if (morte) { b.vx += (morte * .9 - b.vx) * 2.5 * dt; b.vz += (.8 - b.vz) * 2.5 * dt; } else b.vx += c * COURBE * b.vz * b.vz * dt;
          b.wz = -b.vx / RB;
          for (let m = 0; m < murs.length; m++) {
            const o = murs[m], d = glisse(o, phase + i), ex = o.x2 - o.x1, ez = o.z2 - o.z1, px = b.x - o.x1 - d, pz = b.z - o.z1, l = ex * ex + ez * ez, u = l ? borner((px * ex + pz * ez) / l, 0, 1) : 0, dx = px - ex * u, dz = pz - ez * u, q = Math.sqrt(dx * dx + dz * dz), e = o.r + RB - q;
            if (e <= 0 || q < 1e-6) continue;
            const nx = dx / q, nz = dz / q, vm = o.va ? (glisse(o, phase + i + 1) - d) / dt : 0, vn = (b.vx - vm) * nx + b.vz * nz;
            b.x += nx * e; b.z += nz * e;
            if (vn < 0) { const k = 1 + REBOND; b.vx -= k * vn * nx; b.vz -= k * vn * nz; if (i - dernier > 12 && vn < -.15) { heurts.push([images.length - 1, -vn, m]); c *= .5; } dernier = i; }
          }
          if (!morte && heurts.length && b.vz > -3.4) morte = b.x < 0 ? -1 : 1; // arrêtée par un obstacle : elle finit doucement dans la rigole
        }
        const ux = b.vx + b.wz * RB, uz = b.vz - b.wx * RB, u = Math.sqrt(ux * ux + uz * uz), g = Math.min(grip(-b.z) * 9.81, u / dt / 3.5), fx = u > 1e-9 ? -g * ux / u : 0, fz = u > 1e-9 ? -g * uz / u : 0;
        b.vx += fx * dt; b.vz += fz * dt; b.wx -= 2.5 * fz / RB * dt; b.wz += 2.5 * fx / RB * dt;
        if (b.x > PISTE || b.x < -PISTE) { rigole = b.x > 0 ? 1 : -1; rigole *= i / 240 + 1e-6; if (morte) fin = i + 200; }
      } else { // elle tombe, puis se cale au creux
        const m = (rigole > 0 ? 1 : -1) * (PISTE + RIGOLE / 2), bas = b.z < -QUAI ? RB - .25 : RB - FOND;
        b.vx += ((m - b.x) * 260 - b.vx * 14) * dt; b.vy = b.y > bas ? b.vy - 9.81 * dt : 0; b.y = Math.max(bas, b.y + b.vy * dt); b.wz *= .98; b.wx = b.vz / RB;
      }
      b.x += b.vx * dt; b.z += b.vz * dt;
    }
    if (murs && !rigole && b.z > -LOIN + .8) rigole = i / 240; // jamais arrivée
    return { b, images, heurts, morte: morte !== 0, rigole: Math.abs(rigole), duree: i / 240 };
  }

  const COS = (() => { const r3 = Math.sqrt(3) / 2, q = [[1, 0], [r3, .5], [.5, r3]]; return [0, 1, 2, 3].flatMap(t => q.map(([x, z]) => { for (let k = 0; k < t; k++) [x, z] = [-z, x]; return [x, z]; })); })();
  const coque = (...l) => { const p = []; for (const [h, r] of l) for (const [x, z] of COS) p.push(r * x, h - CG, r * z); return new Float32Array(p); };

  /** La chute des quilles, pas à pas pour ne pas figer l'image. « places » : décalages en millimètres des quilles déjà bousculées. */
  function chute(R, b, debout, places) {
    const w = new R.World({ x: 0, y: -9.81, z: 0 }); w.timestep = PAS; w.numSolverIterations = 6;
    const bloc = (x, y, z, hx, hy, hz, f, e) => w.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(f).setRestitution(e));
    const z0 = -14, zm = (z0 - QUAI) / 2, hz = (z0 + QUAI) / 2, hp = (BOUT - QUAI) / 2 + .1;
    bloc(0, -.1, zm, PISTE, .1, hz, .3, .15).setRestitutionCombineRule(R.CoefficientCombineRule.Min);
    for (const s of [-1, 1]) { bloc(s * (PISTE + RIGOLE / 2), -FOND - .1, zm, RIGOLE / 2, .1, hz, .3, .2); bloc(s * (MUR + .1), .6, zm - .5, .1, 1, hz + .5, .25, .5); }
    bloc(0, -.35, -QUAI - hp, MUR, .1, hp, .9, 0); bloc(0, .6, -BOUT - .1, MUR + .2, 1, .1, .8, .08);
    const corps = R.ColliderDesc.convexHull(coque(PROFIL[0], PROFIL[2], PROFIL[3], PROFIL[5], PROFIL[6], PROFIL[8])), cou = R.ColliderDesc.convexHull(coque(PROFIL[7], PROFIL[10], PROFIL[13])), tete = R.ColliderDesc.ball(TETE[1]).setTranslation(0, TETE[0] - CG, 0);
    const q = debout.map(k => {
      const p = places.find(o => o[0] === k) || [k, 0, 0];
      const r = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(QUILLES[k][0] + p[1] / 1000, CG, QUILLES[k][1] + p[2] / 1000).setAngularDamping(.15).setLinearDamping(.02).setAdditionalMassProperties(MQ, { x: 0, y: 0, z: 0 }, { x: .0139, y: .0021, z: .0139 }, { x: 0, y: 0, z: 0, w: 1 }));
      for (const c of [corps, cou, tete]) w.createCollider(c.setDensity(0).setFriction(.25).setRestitution(.6), r);
      return r;
    });
    for (let k = 0; k < 4; k++) w.step(); // le contact avec le sol s'établit, puis les quilles dorment jusqu'au premier choc
    for (const r of q) { r.setLinvel({ x: 0, y: 0, z: 0 }, false); r.setAngvel({ x: 0, y: 0, z: 0 }, false); r.sleep(); }
    const i = .4 * MB * RB * RB, boule = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(b.x, b.y, b.z).setLinvel(b.vx, 0, b.vz).setAngvel({ x: b.wx, y: 0, z: b.wz }).setAdditionalMassProperties(MB, { x: 0, y: 0, z: 0 }, { x: i, y: i, z: i }, { x: 0, y: 0, z: 0, w: 1 }));
    w.createCollider(R.ColliderDesc.ball(RB).setDensity(0).setFriction(.12).setRestitution(.55), boule);
    const images = [], chocs = [], vit = debout.map(() => [0, 0, 0]); let calme = 0, n = 0, fini = false, pris = false;
    const image = () => {
      const t = boule.translation(), o = boule.angvel(), im = [t.x, t.y, t.z, o.x, o.y, o.z]; let bouge = t.z > -QUAI, fort = 0, combien = 0;
      q.forEach((r, k) => {
        const p = r.translation(), e = r.rotation(), v = r.linvel(), u = vit[k], dx = v.x - u[0], dy = v.y - u[1], dz = v.z - u[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d > .35) { combien++; if (d > fort) fort = d; }
        vit[k] = [v.x, v.y, v.z]; im.push(p.x, p.y, p.z, e.x, e.y, e.z, e.w);
        // Une quille qui tremble à peine ne tombera plus, et une quille couchée qui roule un peu n'attend pas le râteau.
        const a = r.angvel(), droit = 1 - 2 * (e.x * e.x + e.z * e.z), agite = v.x * v.x + v.y * v.y + v.z * v.z + .02 * (a.x * a.x + a.y * a.y + a.z * a.z);
        if (n > 240) r.setAngularDamping(droit > .985 && agite < .06 ? 5 : .15);
        if (p.z > -QUAI && !(n > 300 && p.y < .03) && agite > (n > 300 && (droit < .7 || droit > .997) ? .06 : .0008)) bouge = true;
      });
      if (combien) chocs.push([images.length, fort, combien]);
      if (!pris && t.z < -QUAI - .45) { pris = true; chocs.push([images.length, 0, 0]); } // la boule tape au fond
      images.push(im); calme = bouge ? 0 : calme + 1;
    };
    image();
    const droite = r => { const e = r.rotation(), p = r.translation(); return 1 - 2 * (e.x * e.x + e.z * e.z) > .97 && p.y > CG - .02 && p.z > -QUAI && p.z < -LOIN + .6; };
    return {
      images, chocs, get fini() { return fini; },
      avancer() {
        if (fini) return;
        w.step(); if (++n % SAUT) return;
        image();
        if (calme < 20 && n < 240 * 6) return;
        fini = true; this.tombees = []; this.places = [];
        q.forEach((r, k) => { const p = r.translation(), [x, z] = QUILLES[debout[k]]; if (!droite(r)) this.tombees.push(debout[k]); else { const dx = Math.round((p.x - x) * 1000), dz = Math.round((p.z - z) * 1000); if (dx || dz) this.places.push([debout[k], dx, dz]); } });
        w.free();
      },
      jeter() { if (!fini) { fini = true; w.free(); } },
    };
  }

  // --- Bruitages enregistrés (voir sons/CREDITS-bowling.txt) ---
  const SON = { strike1: 'bowling-strike1-1cbaf372.m4a', strike2: 'bowling-strike2-f1576a7c.m4a', choc1: 'bowling-choc1-de2a916a.m4a', choc2: 'bowling-choc2-2273efb1.m4a', quille1: 'bowling-quille1-a841adcd.m4a', quille2: 'bowling-quille2-49ec2100.m4a', quille3: 'bowling-quille3-d9383267.m4a', quille4: 'bowling-quille4-e21dfe69.m4a', tic1: 'bowling-tic1-87f7c26f.m4a', tic2: 'bowling-tic2-318fa3d7.m4a', tic3: 'bowling-tic3-4044d1e6.m4a', tic4: 'bowling-tic4-9a24d59a.m4a', pose: 'bowling-pose-1fcc21dd.m4a', machine: 'bowling-machine-36444a30.m4a', roule: 'bowling-roule-741a5087.m4a' }, BRUITS = Object.values(SON);
  const un = (...l) => SON[l[Math.floor(Math.random() * l.length)]], autour = (v, e) => v * (1 - e + Math.random() * 2 * e), son = (f, vol, vitesse = 1, quand = 0) => Sons.echantillon(f, { vol, vitesse: autour(vitesse, .05), quand });
  /** La boule arrive dans les quilles : n tombent. Un strike a son propre fracas, une quille seule son propre « toc ». */
  function fracas(n, force) {
    const f = .7 + .3 * force;
    if (n === 10) { son(SON.strike1, 1.1 * f); son(SON.strike2, .45 * f, 1, .05); }
    else if (n >= 8) { son(SON.strike2, f); son(un('quille1', 'quille2'), .5 * f, 1, .22); }
    else if (n >= 4) { son(un('choc1', 'choc2'), f); son(un('quille1', 'quille3'), .55 * f, 1.03, .16); }
    else if (n > 1) { son(SON.choc2, .5 * f, 1.06); for (let i = 0; i < n; i++) son(un('quille1', 'quille2', 'quille3', 'quille4'), .75 * f, 1, i * .12 + Math.random() * .05); }
    else if (n) { son(un('tic1', 'tic2'), .8 * f); son(un('quille1', 'quille2', 'quille3', 'quille4'), 1.1 * f, 1, .012); }
    else son(un('tic1', 'tic3'), .6 * f);
  }
  let dernierTic = 0;
  const tic = f => { const t = performance.now(); if (t - dernierTic < 55) return; dernierTic = t; son(un('tic1', 'tic2', 'tic3', 'tic4'), .12 + .6 * f, 1 + (Math.random() - .5) * .16); };

  // --- Salle en 3D ---
  let T, R, biblio, sc = null;
  const charger = () => biblio ??= Promise.all([import('/lib/three-0.188.0.js'), import('/lib/rapier-0.21.0.js')]).then(async ([t, r]) => { R = r.World ? r : r.default; await R.init(); T = t; }).catch(e => { biblio = null; throw e; });
  const ORANGE = '#f5512b', JAUNE = '#f5b53d', CREME = '#fff6ec', BLEU = '#2b49d1', BRUN = '#2e0800', VOIE = 1.8, FACE = -LOIN + .62, BAS = 1.06; // FACE et BAS : où pend le panneau au-dessus des quilles
  const hasard = (() => { let g = 7; return () => (g = (g * 16807) % 2147483647) / 2147483647; })();
  const melange = (a, b, u) => a + (b - a) * u, doux = u => u * u * (3 - 2 * u);

  function peindreToile(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }
  const bois = (w, h, lames, teintes, long) => peindreToile(w, h, g => {
    const l = w / lames;
    for (let i = 0; i < lames; i++) {
      let y = -hasard() * long;
      while (y < h) {
        const e = long * (.7 + hasard() * .6);
        g.fillStyle = teintes[Math.floor(hasard() * teintes.length)]; g.fillRect(i * l, y, l + 1, e);
        for (let k = 0; k < 9; k++) { g.fillStyle = hasard() < .6 ? `rgba(120,60,10,${.03 + hasard() * .06})` : `rgba(255,240,205,${.04 + hasard() * .08})`; g.fillRect(i * l + hasard() * l, y + hasard() * e * .5, .6 + hasard() * 1.6, e * (.3 + hasard() * .6)); }
        g.fillStyle = 'rgba(90,40,5,.28)'; g.fillRect(i * l, y, l, 1.2); y += e;
      }
      g.fillStyle = 'rgba(90,40,5,.3)'; g.fillRect(i * l, 0, 1.2, h);
    }
  });
  const marbre = (fond, clair, sombre) => peindreToile(1024, 512, (g, w, h) => {
    g.fillStyle = fond; g.fillRect(0, 0, w, h); g.lineCap = 'round';
    for (let i = 0; i < 90; i++) {
      const x = hasard() * w, y = hasard() * h, a = hasard() * 6.3, l = 60 + hasard() * 160;
      g.strokeStyle = hasard() < .5 ? clair : sombre; g.globalAlpha = .1 + hasard() * .22; g.lineWidth = 3 + hasard() * 26;
      for (const d of [-w, 0, w]) { g.beginPath(); g.moveTo(x + d, y); g.bezierCurveTo(x + d + Math.cos(a) * l, y + Math.sin(a) * l * .6, x + d + Math.cos(a + 1.2) * l, y + Math.sin(a + 1.2) * l * .6, x + d + Math.cos(a + .5) * l * 1.6, y + Math.sin(a + .5) * l); g.stroke(); }
    }
    g.globalAlpha = 1;
    for (const [x, y, r] of [[232, 222, 15], [280, 222, 15], [256, 292, 18]]) { const t = g.createRadialGradient(x, y + r * .3, r * .2, x, y, r); t.addColorStop(0, '#0a0206'); t.addColorStop(.8, '#1c080c'); t.addColorStop(1, '#3a1a20'); g.fillStyle = clair; g.beginPath(); g.arc(x, y, r + 2.5, 0, 7); g.fill(); g.fillStyle = t; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  });
  const silhouette = (g, x, y, k, a, f, bande) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(k, k); g.fillStyle = f; g.fill(new Path2D('M-5-30C-9-22-4-16-7-8-12 2-11 16-7 26H7C11 16 12 2 7-8 4-16 9-22 5-30-1-35-3-35-5-30z')); g.fillStyle = bande; g.fillRect(-5.7, -17, 11.4, 3); g.fillRect(-6.3, -12.500, 12.600, 3); g.restore(); };
  /** Le panneau au-dessus des quilles : de grands aplats, comme le reste de l'appli. */
  const fresque = () => peindreToile(2048, 1024, (g, w, h) => {
    const m = w / 7.2, X = x => w / 2 + x * m, Y = y => h - (y - BAS) * m, rond = (x, y, r, f, a = 0, b = 7) => { g.fillStyle = f; g.beginPath(); g.arc(X(x), Y(y), r * m, a, b); g.fill(); };
    g.fillStyle = ORANGE; g.fillRect(0, 0, w, h);
    for (const s of [-1, 1]) {
      rond(s * .98, BAS, .46, JAUNE, Math.PI, 0); rond(s * .98, BAS, .3, ORANGE, Math.PI, 0); rond(s * .98, BAS, .16, CREME, Math.PI, 0);
      rond(s * 1.95, BAS + .02, .62, BLEU, Math.PI, 0); silhouette(g, X(s * 1.95), Y(BAS + .27), 2.2, s * .3, CREME, ORANGE); silhouette(g, X(s * 1.72), Y(BAS + .23), 1.9, -s * .35, CREME, ORANGE);
      rond(s * 2.95, BAS, .46, JAUNE, Math.PI, 0); rond(s * 2.95, BAS, .3, ORANGE, Math.PI, 0); rond(s * 2.95, BAS, .16, CREME, Math.PI, 0);
    }
    g.fillStyle = BRUN; g.beginPath(); g.roundRect(X(-.29), Y(BAS + .36), .58 * m, .32 * m, .08 * m); g.fill();
  });

  function batir(toile) {
    const rendu = new T.WebGLRenderer({ canvas: toile, antialias: true, powerPreference: 'high-performance' });
    rendu.shadowMap.enabled = true; rendu.shadowMap.type = T.PCFShadowMap;
    const scene = new T.Scene(), jetables = [rendu], g = o => (jetables.push(o), o), camera = new T.PerspectiveCamera(30, 1, .3, 60);
    scene.background = new T.Color('#1c0703');
    const pm = new T.PMREMGenerator(rendu), piece = new T.RoomEnvironment(); scene.environment = g(pm.fromScene(piece, .03).texture); scene.environmentIntensity = .36; piece.dispose?.(); pm.dispose();
    scene.add(new T.HemisphereLight('#fff3e2', '#a8552a', 1.15));
    const lampe = new T.DirectionalLight('#fff0dc', 2.3); lampe.position.set(-1.3, 4.2, -LOIN + 3.4); lampe.target.position.set(0, 0, -LOIN - .3); lampe.castShadow = true; lampe.shadow.mapSize.set(1024, 1024); lampe.shadow.radius = 5; lampe.shadow.bias = -.0006; lampe.shadow.normalBias = .01;
    Object.assign(lampe.shadow.camera, { left: -1.1, right: 1.1, top: 1.5, bottom: -1.3, near: 1, far: 8 }); scene.add(lampe, lampe.target);
    const mat = o => g(new T.MeshStandardMaterial(o)), plat = o => g(new T.MeshBasicMaterial(o)), poser = (geo, m, x, y, z, parent = scene) => { const o = new T.Mesh(g(geo), m); o.position.set(x, y, z); parent.add(o); return o; }, sol = (l, h) => new T.PlaneGeometry(l, h).rotateX(-Math.PI / 2);

    // La piste : du bois verni, à demi transparent pour laisser voir le reflet des quilles posé dessous.
    const planches = g(bois(1024, 1024, 39, ['#eec382', '#e9ba76', '#f2cb8f', '#e5b069', '#edbf7b'], 520)); planches.wrapS = planches.wrapT = T.RepeatWrapping; planches.repeat.set(1, 4);
    const verni = mat({ map: planches, roughness: .28, metalness: 0, transparent: true });
    verni.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float rase = 1. - abs(dot(normalize(vViewPosition), normal)); diffuseColor.a = mix(.96, .6, rase * rase * rase);\n#include <opaque_fragment>'); };
    const mate = mat({ map: planches, roughness: .35 }), long = QUAI;
    const voie = poser(sol(2 * PISTE, long), verni, 0, 0, -long / 2); voie.receiveShadow = true;
    const parquet = g(bois(1024, 1024, 24, ['#d99a55', '#d3924c', '#dea260', '#cf8b45'], 400)); parquet.wrapS = parquet.wrapT = T.RepeatWrapping; parquet.repeat.set(4.5, 5);
    poser(sol(9, 10), mat({ map: parquet, roughness: .4 }), 0, 0, 5);
    const trait = plat({ color: BRUN }), marques = plat({ color: '#8a2f10' });
    poser(sol(9, .05), trait, 0, .002, 0);
    const fleches = []; for (let k = -3; k <= 3; k++) { const x = k * .1345, z = -(4.75 - Math.abs(k) * .3); fleches.push(x - .026, 0, z, x + .026, 0, z, x, 0, z - .2); }
    const gf = new T.BufferGeometry(); gf.setAttribute('position', new T.Float32BufferAttribute(fleches, 3)); poser(gf, marques, 0, .002, 0);
    for (const [z, l] of [[-2.05, [-.375, -.295, -.215, -.135, .135, .215, .295, .375]], [.62, [-.4, -.27, -.135, 0, .135, .27, .4]]]) for (const x of l) poser(new T.CircleGeometry(.013, 12).rotateX(-Math.PI / 2), marques, x, .002, z);

    // Rigoles, séparations, et les pistes voisines
    const creux = mat({ map: g(peindreToile(64, 4, (c, w, h) => { const d = c.createLinearGradient(0, 0, w, 0); [[0, '#6b2a16'], [.25, '#43170b'], [.5, '#2c0d05'], [.75, '#43170b'], [1, '#6b2a16']].forEach(o => d.addColorStop(...o)); c.fillStyle = d; c.fillRect(0, 0, w, h); })), roughness: .55, envMapIntensity: .35, side: T.DoubleSide }), bleu = mat({ color: '#1f38b8', roughness: .5, envMapIntensity: .5 }), sombre = mat({ color: '#1a0804', roughness: 1, envMapIntensity: .15 });
    const gg = g(new T.CylinderGeometry(RIGOLE / 2, RIGOLE / 2, QUAI, 14, 1, true, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).scale(1, FOND / (RIGOLE / 2), 1));
    for (const c of [-VOIE, 0, VOIE]) {
      for (const s of [-1, 1]) poser(gg, creux, c + s * (PISTE + RIGOLE / 2), 0, -QUAI / 2).rotation.z = 0;
      if (c) poser(sol(2 * PISTE, long), mate, c, 0, -long / 2);
      poser(new T.BoxGeometry(2 * MUR, .05, .9), sombre, c, -.275, -QUAI - .45); poser(new T.PlaneGeometry(2 * MUR, 1.3), sombre, c, .4, -BOUT);
    }
    for (const c of [-1.5, -.5, .5, 1.5]) {
      poser(new T.BoxGeometry(VOIE - 2 * MUR, .05, QUAI), bleu, c * VOIE, -.005, -QUAI / 2);
      poser(new T.BoxGeometry(VOIE - 2 * MUR, 1.08, BOUT + FACE - .02), bleu, c * VOIE, .52, (FACE - .02 - BOUT) / 2);
    }
    // Le panneau, sa lumière, et son reflet sous la piste
    const art = g(fresque()), pan = poser(new T.PlaneGeometry(7.2, 3.6), plat({ map: art }), 0, BAS + 1.8, FACE), flou = g(peindreToile(256, 512, (c, w, h) => { const d = c.createLinearGradient(0, 0, 0, h); [[0, '#5a2a14'], [.05, '#a8501f'], [.09, '#f08a4a'], [.2, '#ef7a48'], [1, '#e8824c']].forEach(o => d.addColorStop(...o)); c.fillStyle = d; c.fillRect(0, 0, w, h); for (const s of [-1, 1]) { const e = c.createRadialGradient(w / 2 + s * 70, h * .1, 2, w / 2 + s * 70, h * .1, 40); e.addColorStop(0, '#ffd27acc'); e.addColorStop(1, '#ffd27a00'); c.fillStyle = e; c.fillRect(0, 0, w, h); } }));
    poser(new T.PlaneGeometry(4, 12), plat({ map: flou }), 0, -BAS + .25 - 6, FACE);
    poser(new T.PlaneGeometry(7.2, 6), plat({ color: ORANGE }), 0, BAS + 6.59, FACE);
    poser(new T.BoxGeometry(7.2, .035, .05), plat({ color: '#fff3d8' }), 0, BAS, FACE + .01); poser(new T.PlaneGeometry(4, BAS), plat({ color: '#5a2a14' }), 0, -BAS / 2, -QUAI - .02);
    const lampes = QUILLES.map(([x, z]) => { const o = poser(new T.CircleGeometry(.027, 20), plat({ color: JAUNE }), x * .48, BAS + .09 + (-LOIN - z) * .27, FACE + .012); return o; });

    // Quilles : profil officiel tourné, deux anneaux rouges au cou
    const courbe = new T.SplineCurve([...PROFIL.slice(1).map(([h, r]) => new T.Vector2(r, h)), new T.Vector2(.0318, .356), new T.Vector2(.0262, .3672), new T.Vector2(.0155, .3772), new T.Vector2(0, .381)]), pts = courbe.getSpacedPoints(46); pts.unshift(new T.Vector2(0, 0), new T.Vector2(.0258, 0));
    const gq = g(new T.LatheGeometry(pts, 28)), pos = gq.attributes.position, uv = gq.attributes.uv; for (let i = 0; i < pos.count; i++) uv.setY(i, pos.getY(i) / .381); gq.translate(0, -CG, 0);
    const habit = g(peindreToile(16, 512, (c, w, h) => { const y = m => h - m / .381 * h; c.fillStyle = '#fffaf2'; c.fillRect(0, 0, w, h); c.fillStyle = '#e02b20'; c.fillRect(0, y(.2775), w, y(.2635) - y(.2775)); c.fillRect(0, y(.2565), w, y(.2425) - y(.2565)); c.fillStyle = '#d8c6b2'; c.fillRect(0, y(.01), w, h); }));
    const laque = mat({ map: habit, roughness: .24 }), quilles = new T.InstancedMesh(gq, laque, 10), reflets = new T.InstancedMesh(gq, mat({ map: habit, roughness: .6, color: '#d9c4b4' }), 10), voisines = new T.InstancedMesh(gq, laque, 20);
    quilles.castShadow = true; quilles.receiveShadow = true; quilles.frustumCulled = reflets.frustumCulled = voisines.frustumCulled = false; quilles.instanceMatrix.setUsage(T.DynamicDrawUsage); jetables.push(quilles, reflets, voisines); scene.add(quilles, reflets, voisines);
    const M = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), UN = new T.Vector3(1, 1, 1);
    [-VOIE, VOIE].forEach((c, n) => QUILLES.forEach(([x, z], k) => voisines.setMatrixAt(n * 10 + k, M.makeTranslation(c + x, CG, z))));

    // Boule et ombre douce
    const gb = g(new T.SphereGeometry(RB, 48, 32)), peaux = [mat({ map: g(marbre('#d93a17', '#ff9a5c', '#7c1604')), roughness: .12 }), mat({ map: g(marbre('#2440bd', '#6f8cff', '#0d1b6b')), roughness: .12 })];
    const boule = poser(gb, peaux[0], 0, RB, .25), image = poser(gb, peaux[0], 0, -RB, .25); boule.castShadow = true;
    const halo = (f, a) => g(peindreToile(128, 128, c => { const d = c.createRadialGradient(64, 64, 4, 64, 64, 62); d.addColorStop(0, `rgba(${f},${a})`); d.addColorStop(.45, `rgba(${f},${a * .6})`); d.addColorStop(1, `rgba(${f},0)`); c.fillStyle = d; c.fillRect(0, 0, 128, 128); }));
    const mo = plat({ map: halo('30,8,0', .75), transparent: true, depthWrite: false }), ombre = poser(sol(.42, .42), mo, 0, .003, 0); ombre.renderOrder = 2;
    // Les obstacles : un seul objet coloré par boudin, plus son reflet et son ombre
    const peint = mat({ vertexColors: true, roughness: .38 }), rail = plat({ color: '#8a4a1e' }), mf = plat({ map: mo.map, transparent: true, depthWrite: false, opacity: .8 }), carre = g(sol(1, 1)); let obstacles = [];
    const boudin = o => {
      const ex = o.x2 - o.x1, ez = o.z2 - o.z1, l = Math.hypot(ex, ez), ux = l ? ex / l : 1, uz = l ? ez / l : 0, bord = [], P = [], N = [], C = [], I = [], n = 15;
      for (const s of [1, -1]) for (let i = 0; i <= n; i++) { const a = Math.PI * (i / n - .5), c = Math.cos(a) * s, d = Math.sin(a) * s; bord.push([s * l / 2, c * ux - d * uz, c * uz + d * ux]); }
      const rang = (y, rentre, t, v) => { const c = new T.Color(t); for (const [m, nx, nz] of bord) { P.push(m * ux + nx * (o.r - rentre), y, m * uz + nz * (o.r - rentre)); N.push(nx * (1 - v), v, nz * (1 - v)); C.push(c.r, c.g, c.b); } };
      const corps = o.va ? JAUNE : BLEU, haut = o.va ? BRUN : CREME, b = bord.length;
      for (const a of [[0, 0, BRUN, 0], [.022, 0, BRUN, 0], [.022, 0, corps, 0], [.14, 0, corps, 0], [.14, 0, CREME, 0], [.172, 0, CREME, 0], [.186, .005, CREME, .5], [.19, .018, CREME, 1], [.19, .018, haut, 1]]) rang(...a);
      for (let r = 0; r < 8; r++) for (let i = 0; i < b; i++) { const a = r * b + i, c = r * b + (i + 1) % b; I.push(a, a + b, c, c, a + b, c + b); }
      for (let i = 1; i < b - 1; i++) I.push(8 * b, 8 * b + i + 1, 8 * b + i);
      const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(P, 3)); q.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); q.setAttribute('color', new T.Float32BufferAttribute(C, 3)); q.setIndex(I); return q;
    };
    // Le râteau qui ramasse les quilles
    const rateau = new T.Group(); scene.add(rateau); rateau.visible = false;
    poser(new T.BoxGeometry(2 * MUR - .04, .2, .05), mat({ color: CREME, roughness: .4 }), 0, .12, 0, rateau).castShadow = true; poser(new T.BoxGeometry(2 * MUR - .04, .05, .056), plat({ color: ORANGE }), 0, .12, 0, rateau); for (const s of [-1, 1]) poser(new T.BoxGeometry(.05, 1.2, .05), bleu, s * .66, .8, -.01, rateau);
    // Confettis
    const conf = new T.InstancedMesh(g(new T.PlaneGeometry(.045, .028)), plat({ side: T.DoubleSide }), 90); conf.visible = false; conf.frustumCulled = false; scene.add(conf); jetables.push(conf);
    for (let i = 0; i < 90; i++) conf.setColorAt(i, new T.Color([JAUNE, CREME, BLEU, '#ff7a50', '#ffffff'][i % 5]));

    const s = {
      rendu, scene, camera, boule, rateau, conf, M, Q, V,
      /** Place une quille, debout ou non ; « taille » 0 la fait disparaître. Son reflet suit sous la piste. */
      quille(k, x, y, z, a = 0, b = 0, c = 0, d = 1, taille = 1) {
        M.compose(V.set(x, y, z), Q.set(a, b, c, d), UN.setScalar(taille)); quilles.setMatrixAt(k, M); UN.setScalar(1);
        const e = M.elements; for (const i of [1, 5, 9, 13]) e[i] = -e[i]; for (const i of [0, 1, 2]) e[i] = -e[i]; if (z < -QUAI) M.makeScale(0, 0, 0);
        reflets.setMatrixAt(k, M); quilles.instanceMatrix.needsUpdate = reflets.instanceMatrix.needsUpdate = true;
      },
      poserBoule(x, y, z, qui) {
        boule.position.set(x, y, z); if (qui !== undefined) boule.material = image.material = peaux[qui];
        const m = Math.abs(x) < PISTE + .02 && z > -QUAI; image.visible = m && z < 0; image.position.set(x, -y, z); image.quaternion.copy(boule.quaternion);
        ombre.visible = m; ombre.position.set(x, .003, z); mo.opacity = borner((z + LOIN - .6) / .8, 0, 1);
      },
      montrerBoule(v) { boule.visible = v; if (!v) ombre.visible = image.visible = false; },
      /** Monte le parcours d'un tour ; liste vide : la piste nue. */
      dresser(murs) {
        for (const o of obstacles) { scene.remove(o.groupe, o.rail); o.geo.dispose(); }
        obstacles = murs.map(o => {
          const geo = boudin(o), groupe = new T.Group(), x = (o.x1 + o.x2) / 2, l = Math.hypot(o.x2 - o.x1, o.z2 - o.z1), corps = new T.Mesh(geo, peint), reflet = new T.Mesh(geo, peint), tache = new T.Mesh(carre, mf), fil = new T.Mesh(carre, rail);
          reflet.scale.y = -1; tache.position.y = .003; tache.renderOrder = 1; tache.scale.set(l + 2 * o.r + .2, 1, 2 * o.r + .2); tache.rotation.y = -Math.atan2(o.z2 - o.z1, o.x2 - o.x1); groupe.add(corps, reflet, tache);
          groupe.position.set(x, 0, (o.z1 + o.z2) / 2); fil.visible = !!o.va; fil.position.set(x, .002, o.z1); fil.scale.set(2 * Math.abs(o.va) + l + .06, 1, .035); scene.add(groupe, fil);
          return { o, x, geo, groupe, corps, reflet, rail: fil, ecart: 0 };
        });
      },
      /** Hauteur des obstacles, de 0 à 1, pendant qu'ils sortent de la piste ou quand un choc les tasse. */
      lever(h, k) { obstacles.forEach((q, i) => { if (k !== undefined && i !== k) return; q.groupe.visible = h > .01; q.corps.scale.y = h; q.reflet.scale.y = -h; q.rail.visible = !!q.o.va && h > .01; }); },
      /** Place les obstacles mobiles après n pas ; « reste » : part de l'écart noté par « noter » qu'il faut encore rattraper. */
      glisser(n, reste = 0) { for (const q of obstacles) if (q.o.va) q.groupe.position.x = q.x + glisse(q.o, n) + q.ecart * reste; },
      noter(n) { for (const q of obstacles) q.ecart = q.groupe.position.x - q.x - glisse(q.o, n); },
      tourner(wx, wy, wz, dt) { const w = Math.hypot(wx, wy, wz); if (w > 1e-4) boule.quaternion.premultiply(Q.setFromAxisAngle(V.set(wx / w, wy / w, wz / w), w * dt)); },
      allumer(l) { lampes.forEach((o, k) => o.material.color.set(l.includes(k) ? '#ffd75e' : '#5c2413')); },
      dessiner() { rendu.render(scene, camera); },
      jeter() { for (const o of obstacles) o.geo.dispose(); for (const o of jetables) if (o !== rendu) o.dispose?.(); rendu.dispose(); rendu.forceContextLoss(); },
    };
    return s;
  }

  // --- Cadrage : la boule en bas, les quilles sous la feuille de score, puis la caméra suit ---
  let el, zone, W, H, dpr, cam = null, poseA, poseB, cadre;
  function cadrer(c) { cam = c; const k = sc.camera; k.position.set(c[0], c[1], c[2]); k.lookAt(c[3], c[4], c[5]); if (k.fov !== c[6]) { k.fov = c[6]; k.updateProjectionMatrix(); } }
  const entre = (a, b, u) => a.map((v, i) => melange(v, b[i], u));
  function mesurer() {
    W = zone.clientWidth; H = zone.clientHeight; if (!W || !H || !sc) return;
    sc.rendu.setPixelRatio(dpr); sc.rendu.setSize(W, H, false); sc.camera.aspect = W / H; sc.camera.updateProjectionMatrix();
    const haut = el.querySelector('.feuilles').offsetTop + el.querySelector('.feuilles').offsetHeight, yb = H - el.querySelector('.etat').offsetHeight - 66 - 46, yq = Math.min(yb - 120, haut + Math.max(58, (H - 560) * .2 + 42));
    const D = 7, zb = .25, large = W * .74; let bas = .3, h = 1, F, p, sens; const loin = D + LOIN;
    let haute = 7; for (let i = 0; i < 40; i++) { h = (bas + haute) / 2; sens = Math.atan(h / (D - zb)); F = large / (2 * PISTE) * Math.hypot(D - zb, h); for (let n = 0; n < 4; n++) { p = sens - Math.atan((yb - H / 2) / F); F = large / (2 * PISTE) * Math.hypot(D - zb, h) * Math.cos(sens - p); } if (H / 2 + F * Math.tan(Math.atan(h / loin) - p) > yq) bas = h; else haute = h; }
    poseA = [0, h, D, 0, h - Math.tan(p) * 10, D - 10, 2 * Math.atan(H / 2 / F) * 180 / Math.PI];
    cadre = { centre: zone.getBoundingClientRect().left + W / 2, metre: large / (2 * PISTE), fuite: H / 2 - F * Math.tan(p) };
    const l = 1.44, d = 3.3; poseB = [0, 1.72, -LOIN + 2.75, 0, .3, -LOIN - .42, borner(2 * Math.atan(l / 2 / d * H / W) * 180 / Math.PI, 30, 64)];
  }

  // --- Petites animations, toutes dans la même boucle ; rien ne tourne quand rien ne bouge ---
  const taches = new Set(); let boucle = 0, avantT = 0, hate = 1, lents = 0, vues = 0;
  function battre(t) {
    boucle = 0; if (!sc) { taches.clear(); return; }
    const dt = Math.min(.05, avantT ? (t - avantT) / 1000 : 1 / 60); if (avantT && t - avantT < 400) { vues++; lents += t - avantT; }
    avantT = t; for (const f of [...taches]) if (f(dt)) taches.delete(f);
    sc.dessiner(); if (taches.size) boucle = requestAnimationFrame(battre); else avantT = 0;
  }
  const redessiner = () => { if (sc && !boucle) boucle = requestAnimationFrame(battre); };
  /** f reçoit l'avancement de 0 à 1. La promesse se tient quand c'est fini, ou abandonné. */
  const animer = (ms, f, jeton = passage) => new Promise(ok => { let t = 0; taches.add(dt => { if (jeton !== passage) { ok(); return true; } t += dt * 1000 * hate; const u = Math.min(1, t / ms); f(u, dt); if (u === 1) { ok(); return true; } }); redessiner(); });

  // --- Partie ---
  let p, manche, vu, suite, passage = 0, place = 0, prise = null, anime = false, encours = null;
  let monte = null, dit = '', horloge = 0, filme = false, manege = false; // mode « Obstacles » : parcours en place, titre déjà montré, avance des obstacles mobiles
  const ATTENTE = .25; // où la boule attend, juste derrière la ligne
  const pause = ms => new Promise(f => setTimeout(f, ms));

  /** Le tour en cours, à partir de 0. */
  const rang = q => { const f = q.feuilles[q.tour ? 0 : 1]; return Math.min(q.nb - 1, f.length - (f.length && !finiC(f.at(-1), f.length === q.nb) ? 1 : 0)); };
  const murs = (q, r) => q.obstacles ? parcours(r, q.nb)[1] : null, titre = q => `Tour ${rang(q) + 1}\u00a0: ${parcours(rang(q), q.nb)[0]}`, mobile = l => l?.find(o => o.va);
  /** Entre deux lancers : le parcours du tour sort de la piste, avec son titre, et les obstacles mobiles vont et viennent. */
  function annoncer(q) {
    if (!q.obstacles) { if (monte !== null) { sc.dresser([]); monte = null; } return; }
    const r = rang(q), neuf = r !== monte, jeton = passage;
    if (neuf) {
      monte = r; horloge = 0; sc.dresser(murs(q, r)); sc.glisser(0); sc.lever(0); son(SON.machine, .35, 1.25);
      animer(620, u => { if (monte === r) sc.lever(doux(Math.min(1, u * 1.4)) * (1 + .16 * Math.sin(Math.PI * borner(u * 1.9 - .9, 0, 1)))); });
    }
    if (!q.fini && (neuf || q.tour) && dit !== r + '/' + q.tour) { dit = r + '/' + q.tour; banniere(titre(q)); }
    if (mobile(murs(q, r)) && q.tour && !manege) {
      manege = true;
      taches.add(dt => { if (jeton !== passage || !mobile(murs(p, monte)) || !filme && !p.tour) { if (jeton === passage) manege = false; return true; } if (!filme) { horloge += dt * 240; sc.glisser(horloge); } });
    }
  }

  function ranger(debout, places) { for (let k = 0; k < 10; k++) { const d = places.find(o => o[0] === k) || [k, 0, 0]; sc.quille(k, QUILLES[k][0] + d[1] / 1000, CG, QUILLES[k][1] + d[2] / 1000, 0, 0, 0, 1, debout.includes(k) ? 1 : 0); } sc.allumer(debout); }
  /** La boule du prochain lancer, derrière la ligne. */
  function presenter(q) { sc.montrerBoule(!q.fini); if (q.fini) return; sc.boule.quaternion.set(-.4, .12, .05, .9).normalize(); sc.poserBoule(q.tour ? place : 0, RB, ATTENTE, q.tour ? 0 : 1); }
  function repos(q) {
    if (!sc) return;
    sc.rateau.visible = false; ranger(q.debout, q.places || []); cadrer(poseA); if (!prise) presenter(q); annoncer(q);
    redessiner();
  }

  /** Joue un lancer du début à la fin. « envoi » reçoit le résultat dès que le calcul est fini, bien avant la fin du film. */
  async function rouler(jet, avant, places, jeton, qui, depart, envoi) { // depart : où est la boule quand le doigt la quitte
    const ou = jet.rang ?? rang(p), l = murs(p, ou), va = mobile(l); let r = trajet(jet, l);
    if (l && ou !== monte) { monte = ou; sc.dresser(l); }
    if (va && envoi) { const k = depart ? Math.max(0, r.images.findIndex(i => i[2] <= depart[1])) : 0; jet.phase = ((Math.round(horloge) - k * SAUT) % va.en + va.en) % va.en; r = trajet(jet, l); } // l'obstacle mobile continue depuis l'endroit où on le voit
    const c = r.rigole ? null : chute(R, r.b, avant, places), n0 = r.images.length - 1, film = i => i < n0 ? r.images[i] : c ? c.images[i - n0] : r.images[n0];
    const finir = () => { while (c && !c.fini) c.avancer(); rendre(); };
    let donne = false; const rendre = () => { if (donne) return; donne = true; encours = null; envoi?.(c ? c.tombees : [], c ? c.places : places); };
    encours = { hater: finir, jeter: () => c?.jeter() };
    if (!c) rendre();
    sc.montrerBoule(true); el.classList.add('file'); ranger(avant, places);
    const d0 = depart ? Math.max(0, r.images.findIndex(i => i[2] <= depart[1])) : 0, depuis = d0 / IPS, A0 = r.images[d0], ecart = depart ? [depart[0] - A0[0], depart[1] - A0[2]] : [0, ATTENTE], duree = r.duree, Z0 = poseA;
    const loinMax = r.morte ? Math.min(...r.images.map(i => i[2])) : 0, bosses = [...(r.heurts || [])];
    if (va) { filme = true; sc.noter(jet.phase + depuis * 240); }
    let T0 = depuis, choc = 0, tombe = false, coup = Infinity; const vite = jet.v / 8;
    son(SON.pose, .75, .95 + vite * .05); Sons.jouer('roule', [SON.roule, (r.morte ? r.heurts[0][0] / IPS + .2 : r.rigole || duree) - depuis, .72 + vite * .28, .8]);
    await new Promise(ok => {
      taches.add(dt => {
        if (jeton !== passage) { filme = false; c?.jeter(); ok(); return true; }
        if (c && !c.fini) { // un peu de calcul à chaque image, pour garder de l'avance sur le film
          const t = performance.now(), but = (T0 + .12) * IPS - n0; do { for (let i = 0; i < 6 && !c.fini; i++) c.avancer(); } while (!c.fini && (performance.now() - t < 5 || c.images.length < but)); if (c.fini) rendre();
        }
        if (coup === Infinity && c?.chocs.length) coup = (n0 + c.chocs[0][0]) / IPS; // un court ralenti au moment du choc
        const lent = T0 > coup - .03 ? melange(.38, 1, doux(borner((T0 - coup - .12) / .5, 0, 1))) * (T0 > coup + .7 ? hate : 1) : 1;
        T0 += dt * lent;
        const max = n0 + (c ? c.images.length - 1 : 0), k = Math.min(max, T0 * IPS), i = Math.floor(k), u = k - i, A = film(i), B = film(Math.min(max, i + 1)), e = Math.exp(-(T0 - depuis) * 9);
        sc.tourner(A[3], A[4], A[5], dt * lent); sc.poserBoule(melange(A[0], B[0], u) + ecart[0] * e, melange(A[1], B[1], u), melange(A[2], B[2], u) + ecart[1] * e, qui);
        if (A.length > 6 && B.length > 6) avant.forEach((q, n) => { const o = 6 + n * 7, s = A[o + 3] * B[o + 3] + A[o + 4] * B[o + 4] + A[o + 5] * B[o + 5] + A[o + 6] * B[o + 6] < 0 ? -1 : 1, v = m => melange(A[o + m], (m > 2 ? s : 1) * B[o + m], u); let [a, b, d, w] = [v(3), v(4), v(5), v(6)]; const l = Math.hypot(a, b, d, w) || 1; sc.quille(q, v(0), v(1), v(2), a / l, b / l, d / l, w / l); });
        if (va) { horloge = jet.phase + T0 * 240; sc.glisser(horloge, envoi ? 0 : Math.max(0, 1 - (T0 - depuis) / .45)); }
        while (bosses.length && bosses[0][0] <= k) { // la boule cogne un obstacle : un coup sourd, et il se tasse un instant
          const [, f, m] = bosses.shift(), g = Math.min(1, f / 6); son(SON.pose, .45 + .65 * g, .78 - .16 * g); son(un('tic1', 'tic3'), .15 + .35 * g, .55); vibrer(8 + Math.round(g * 30));
          animer(260, u => { if (monte === ou) sc.lever(1 - .22 * g * Math.sin(Math.PI * Math.min(1, u * 1.15)) * (1 - u), m); });
        }
        if (r.rigole && !tombe && T0 > r.rigole) { tombe = true; son(SON.pose, .8, 1.3); Sons.jouer('roule', [SON.roule, duree - r.rigole - .15, .82, .75]); vibrer(15); }
        while (c && choc < c.chocs.length && n0 + c.chocs[choc][0] <= k) {
          const [o, f, m] = c.chocs[choc]; if (!m) son(SON.pose, .55, .72);
          else if (!choc++) { fracas(c.fini ? c.tombees.length : Math.min(avant.length, 6), Math.min(1, f / 9)); vibrer(f > 4 ? 25 : 12); continue; } // le calcul a de l'avance : on sait déjà combien tombent
          else if (o - c.chocs[0][0] > 30) tic(Math.min(1, f / 7)); // ensuite, les quilles qui s'entrechoquent encore
          choc++;
        }
        const w = borner((T0 - depuis) / (duree * (r.rigole ? .95 : .97) - depuis), 0, 1), v = r.morte ? doux(w) * borner((3 - loinMax) / 22.5, .1, .7) : w * .78 + doux(w) * .22, m = entre(Z0, poseB, v), bosse = Math.sin(Math.PI * v); m[1] -= bosse * Math.max(0, m[1] - 1.05) * .3; m[2] += bosse * 1.7; m[0] += A[0] * .35 * bosse; m[3] += A[0] * .5 * bosse; cadrer(m);
        if (k >= max && (!c || c.fini)) { filme = false; ok(); return true; }
      });
      redessiner();
    });
    return { morte: r.morte, tombees: c ? c.tombees : [], images: c ? c.images.at(-1) : null };
  }

  /** Le râteau : les quilles debout montent, les autres partent au fond, et le jeu suivant descend. */
  async function ramasser(fin, avant, tombees, apres, jeton) {
    const pos = avant.map((q, n) => fin ? fin.slice(6 + n * 7, 13 + n * 7) : null), la = avant.filter(q => !tombees.includes(q));
    if (!tombees.length && !apres.neuf) return; // tout est resté en place
    sc.montrerBoule(false); sc.rateau.visible = true; son(SON.machine, .8);
    const dessiner = (leve, z) => avant.forEach((q, n) => { const f = pos[n]; if (!f) return; if (la.includes(q)) sc.quille(q, f[0], f[1] + leve, f[2], f[3], f[4], f[5], f[6], leve > 1.03 ? 0 : 1); else { const zz = Math.min(f[2], z - .09), t = borner((-QUAI - zz) / .2, 0, 1); sc.quille(q, f[0], melange(f[1], Math.min(f[1], -.19), t), zz, f[3], f[4], f[5], f[6], zz < -BOUT + .1 && z < -BOUT + .3 ? 0 : 1); } });
    const Z1 = -LOIN + .45, Z2 = -QUAI - .12;
    if (!fin) avant.forEach((q, n) => { pos[n] = null; });
    await animer(420, u => { sc.rateau.position.set(0, (1 - doux(u)) * 1.15, Z1); dessiner(doux(u) * 1.06, Z1); }, jeton);
    await animer(560, u => { const z = melange(Z1, Z2, doux(u)); sc.rateau.position.z = z; dessiner(1.06, z); }, jeton);
    if (jeton !== passage) return;
    avant.forEach((q, n) => { if (!la.includes(q)) sc.quille(q, 0, -2, -BOUT, 0, 0, 0, 1, 0); }); sc.allumer(apres.debout);
    await animer(620, u => {
      sc.rateau.position.set(0, doux(borner(u * 1.6, 0, 1)) * 1.15, melange(Z2, Z1, doux(borner(u * 1.6, 0, 1)))); const y = (1 - doux(borner(u * 1.3 - .3, 0, 1))) * 1.06;
      for (let k = 0; k < 10; k++) { const d = apres.places.find(o => o[0] === k) || [k, 0, 0]; sc.quille(k, QUILLES[k][0] + d[1] / 1000, CG + y, QUILLES[k][1] + d[2] / 1000, 0, 0, 0, 1, apres.debout.includes(k) && y < 1.03 ? 1 : 0); }
    }, jeton);
    if (jeton === passage) { sc.rateau.visible = false; for (let i = 0; i < Math.min(4, apres.debout.length); i++) son(un('tic1', 'tic2', 'tic3', 'tic4'), .22, .85, i * .025); }
  }
  async function revenir(jeton) { const a = cam; await animer(820, u => cadrer(entre(a, poseA, doux(u))), jeton); }

  function feter(n) {
    if (calme.matches) return;
    const l = Array.from({ length: n }, () => [(Math.random() - .5) * 1.1, .5 + Math.random() * .3, -LOIN - .1 + Math.random() * .5, (Math.random() - .5) * 2.4, 1.6 + Math.random() * 2.2, .4 + Math.random() * 1.6, Math.random() * 6, 4 + Math.random() * 9]); let t = 0; const jeton = passage, E = new T.Euler();
    sc.conf.visible = true; sc.conf.count = n;
    taches.add(dt => {
      t += dt; if (jeton !== passage || t > 2.6) { sc.conf.visible = false; return true; }
      l.forEach((c, i) => { const f = 1 - 1.5 * dt; c[3] *= f; c[4] = (c[4] - 4.2 * dt) * f; c[5] *= f; for (let k = 0; k < 3; k++) c[k] += c[3 + k] * dt; sc.Q.setFromEuler(E.set(c[6] + t * c[7], c[6] * 2 + t * 3, t * c[7] * .6)); sc.M.compose(sc.V.set(c[0], c[1], c[2]), sc.Q, new T.Vector3().setScalar(borner((2.6 - t) * 2, 0, 1))); sc.conf.setMatrixAt(i, sc.M); });
      sc.conf.instanceMatrix.needsUpdate = true;
    });
    redessiner();
  }

  function monter(e, partie) {
    el = e; el.classList.add('plat'); manche = null; p = null; prise = null; anime = false; place = 0; hate = 1; Sons.preparer(BRUITS);
    monte = null; dit = ''; filme = manege = false; vu = partie.evts.at(-1)?.n ?? 0; dpr = Math.min(2, devicePixelRatio || 1);
    el.innerHTML = `<div class="zone"><canvas></canvas><p class="charge">On prépare la piste…</p></div>${entete()}<div class="feuilles"></div><div class="espace"></div><div class="etat"><div aria-live="polite"><b></b><small></small></div></div><p class="bulle autre"></p><p class="bulle moi"></p><p class="banniere"></p>${reactions()}${fin()}`;
    zone = el.querySelector('.zone');
    zone.onpointerdown = appui; zone.onpointermove = bouge; zone.onpointerup = lache; zone.onpointercancel = reprendre;
    addEventListener('resize', redim); document.addEventListener('visibilitychange', cache);
    const jeton = passage;
    suite = ouvrir(jeton);
  }
  async function ouvrir(jeton) {
    const mot = zone.querySelector('.charge');
    for (;;) {
      try {
        await charger(); if (jeton !== passage) return;
        await new Promise(f => setTimeout(f, 0)); sc = batir(zone.querySelector('canvas')); mesurer(); cadrer(poseA); sc.dessiner();
        const essai = chute(R, trajet({ x: 0, a: 0, v: 8, c: 0 }).b, [0, 1, 2], []); for (let i = 0; i < 90; i++) essai.avancer(); essai.jeter(); // un tour à blanc : le premier vrai lancer ne fige pas l'image
        mot.hidden = true; if (p) repos(p); return;
      } catch (e) {
        console.warn(e); if (jeton !== passage) return;
        mot.innerHTML = 'La piste ne s’affiche pas.<button>Réessayer</button>'; await new Promise(f => { mot.querySelector('button').onclick = f; }); mot.textContent = 'On prépare la piste…';
        if (jeton !== passage) return;
        const c = zone.querySelector('canvas'), n = document.createElement('canvas'); c.replaceWith(n);
      }
    }
  }
  const redim = () => { if (p && sc) { const a = poseA; mesurer(); if (!anime || cam === a) { cadrer(poseA); } redessiner(); } };
  const cache = () => { if (document.hidden) encours?.hater(); };
  function demonter() {
    if (encours) S.parties?.bowling?.id === manche ? encours.hater() : encours.jeter();
    passage++; encours = null; removeEventListener('resize', redim); document.removeEventListener('visibilitychange', cache); cancelAnimationFrame(boucle); boucle = 0; avantT = 0; taches.clear(); sc?.jeter(); sc = null; p = null;
  }

  // --- Geste : tout vient du doigt. L'endroit d'où part l'élan place la boule, sa direction et sa vitesse la lancent, sa courbure lui donne de l'effet ---
  /** Lit l'élan à la fin du tracé [x, y, t]. « k » : centre de la piste et pixels par mètre à la ligne, hauteur du point de fuite. Rend null si le doigt n'avance pas. */
  function lireGeste(l, k) {
    let n = l.length - 1; const fin = l[n][2]; for (let i = n; i > 0 && fin - l[i - 1][2] < 130; i--) if (l[i - 1][1] < l[n][1]) n = i - 1; // un geste qui retombe à la fin s'arrête à son sommet
    const d = l[n]; let i = n; while (i > 0 && d[2] - l[i - 1][2] < 320 && l[i - 1][1] >= l[i][1] - .5 && l[i][2] - l[i - 1][2] < 90) i--;
    while (i < n && l[i + 1][1] > l[i][1] - 1 && Math.abs(l[i + 1][0] - l[i][0]) > 1) i++; // un déplacement de côté juste avant ne compte pas dans l'élan
    const o = l[i], dy = o[1] - d[1], dx = d[0] - o[0]; if (dy < 12 || Math.abs(dx) > dy * 1.6) return null;
    let j = n; while (j > i && d[2] - l[j - 1][2] < 90) j--;
    const vite = Math.max((l[j][1] - d[1]) / Math.max(8, d[2] - l[j][2]), dy / Math.max(16, d[2] - o[2])); // pixels par milliseconde
    // Direction : tout droit, c'est aussi bien « vers le haut de l'écran » que « le long des lattes » ; un petit écart du pouce compte peu.
    const t = dx / dy, lattes = -(o[0] - k.centre) / Math.max(60, o[1] - k.fuite), e = t > Math.max(0, lattes) ? t - Math.max(0, lattes) : t < Math.min(0, lattes) ? t - Math.min(0, lattes) : 0;
    // Courbure : l'aire entre le tracé et la ligne droite. L'arc naturel du pouce reste sous le seuil.
    let aire = 0; for (let q = i + 1; q <= n; q++) { const ax = l[q - 1][0] - o[0], ay = l[q - 1][1] - o[1], bx = l[q][0] - o[0], by = l[q][1] - o[1]; aire += (ax * by - ay * bx) / 2; }
    const s = dy < 45 ? 0 : aire / (dx * dx + dy * dy), c = borner((Math.abs(s) - .045) / .075, 0, 1) * (s < 0 ? -1 : 1);
    return { x: borner((o[0] - k.centre) / k.metre, -.42, .42), a: borner(.095 * e * Math.abs(e) / (Math.abs(e) + .045), -.06, .06), v: 5.8 + 5 * (1 - Math.exp(-Math.max(0, vite - .15) / 1.7)), c, s, dy, vite };
  }
  /** Le lancer envoyé : la boule finit là où pointe le geste, par un chemin courbe s'il y a de l'effet. */
  function preparerJet(g, fort = false) {
    if (fort) { // mode « Obstacles » : l'effet courbe toute la trajectoire, qui finit quand même où pointe le geste
      const net = v => Math.round(v * 1e4) / 1e4, v = net(g.v), x = net(g.x), dose = borner((Math.abs(g.s) - .045) / .105, 0, 1) * (g.s < 0 ? -1 : 1); let jet;
      for (const u of [1, .85, .7, .55, .4, .2, 0]) { const c = net(dose * u); jet = { x, a: net(borner(g.a - c * COURBE * 17.5 / 2, -.17, .17)), v, c }; if (!trajet(jet, []).rigole) break; }
      return jet;
    }
    const net = v => Math.round(v * 1e4) / 1e4, v = net(g.v), c = net(g.c * Math.min(1, g.v * g.v / 56)), x = net(g.x), derive = c ? trajet({ x: 0, a: 0, v, c: c * .5 }).b.x * 2 / 17.5 : 0; let jet;
    for (const u of [1, .75, .5, .25, 0]) { jet = { x, a: net(borner(g.a - derive * u, -.055, .055)), v, c }; if (!c || !trajet(jet).rigole) break; }
    return jet;
  }
  const direEffet = c => Math.abs(c) < .12 ? '' : `, ${Math.abs(c) < .5 ? 'un peu d’effet' : 'bel effet'} à ${c < 0 ? 'gauche' : 'droite'}`;

  function appui(e) {
    if (anime && sc) { hate = 2.6; return; } // un toucher pendant le rangement l'accélère
    if (!p?.tour || !sc || attente || prise) return;
    zone.setPointerCapture(e.pointerId); const g = prise = { id: e.pointerId, pts: [[e.clientX, e.clientY, e.timeStamp]], y: e.clientY, part: null };
    taches.add(dt => tenir(g, dt)); redessiner();
  }
  function bouge(e) {
    if (!prise || e.pointerId !== prise.id) return;
    const l = e.getCoalescedEvents?.() || [], pts = prise.pts; for (const c of l.length ? l : [e]) pts.push([c.clientX, c.clientY, c.timeStamp]); if (pts.length > 400) pts.splice(0, 200);
  }
  /** À chaque image : la boule suit le doigt, puis lui échappe dès que l'élan est net. */
  function tenir(g, dt) {
    if (prise !== g || !sc) return true;
    const t = performance.now(), d = g.pts.at(-1), lu = t - d[2] < 90 ? lireGeste(g.pts, cadre) : null, b = sc.boule.position, vers = (x, z, r) => { const u = 1 - Math.exp(-dt * r), nx = melange(b.x, x, u), nz = z === null ? b.z - g.part.v * dt : melange(b.z, z, u); sc.tourner((nz - b.z) / RB, 0, -(nx - b.x) / RB, 1); sc.poserBoule(nx, RB, nz, 0); };
    if (g.part) {
      if (lu && lu.dy > g.part.dy) g.part = { ...lu, t: g.part.t };
      vers(g.part.x - g.part.a * b.z, null, 18);
      if (t - d[2] > 70 || t - g.part.t > 300 || !lu) { lancer(g.part); return true; }
      return;
    }
    const recul = (d[1] - g.y) / cadre.metre, elan = lu && lu.dy > 14 && lu.vite > .2;
    vers(elan ? lu.x : borner((d[0] - cadre.centre) / cadre.metre, -.42, .42), ATTENTE + borner(recul * 1.5, -.75, .2), 30);
    if (elan && lu.dy > 45 && lu.vite > .4) g.part = { ...lu, t };
  }
  function lache(e) {
    const g = prise; if (!g || e.pointerId !== g.id) return;
    const d = g.pts.at(-1); if (e.clientX !== d[0] || e.clientY !== d[1] || e.timeStamp - d[2] > 90) g.pts.push([e.clientX, e.clientY, e.timeStamp]);
    const lu = lireGeste(g.pts, cadre);
    if (lu && lu.dy > 25 && lu.vite > .15) return lancer(lu);
    if (g.part) return lancer(g.part);
    if (g.y - e.clientY > 45) dire('Un geste plus vif, et elle part\u00a0!');
    reprendre();
  }
  /** La boule revient sagement derrière la ligne. */
  function reprendre() {
    const g = prise; if (!g) return; if (g.part) return lancer(g.part);
    prise = null; if (!sc) return;
    const z = sc.boule.position.z; place = sc.boule.position.x; animer(220, u => { if (!prise && !anime) { const b = sc.boule.position, n = melange(z, ATTENTE, doux(u)); sc.tourner((n - b.z) / RB, 0, 0, 1); sc.poserBoule(place, RB, n, 0); } });
  }
  function lancer(g) { const b = sc.boule.position; prise = null; place = g.x; envoyerJet(preparerJet(g, p.obstacles), [b.x, b.z]); }
  function envoyerJet(jet, depart) {
    const avant = p.debout, places = p.places || [], jeton = passage, n = vu + 1;
    vibrer(12); anime = true; hate = 1; etat('C’est parti !', `${Math.round(jet.v * 3.6)} km/h${direEffet(jet.c)}`);
    const envoi = (tombees, l) => { vu = n; jouer('bowling', { ...jet, tombees, places: l }); };
    suite = suite.then(() => jeton === passage ? rouler(jet, avant, places, jeton, 0, depart, envoi) : null).then(async r => {
      if (!r || jeton !== passage) return;
      for (let i = 0; i < 400 && (attente || !p?.evts.some(e => e.n === n)) && jeton === passage; i++) await pause(20);
      const e = p?.evts.find(e => e.n === n); if (jeton === passage) await conclure(r, avant, e, jeton);
    });
  }
  async function conclure(r, avant, e, jeton) {
    if (!e || !sc) return;
    if (r.tombees.join() !== e.tombees.join()) console.warn('bowling : les deux téléphones ne trouvent pas la même chute', r.tombees, e.tombees); // le serveur a raison
    verdict(e, r.morte); sc.allumer(avant.filter(k => !e.tombees.includes(k))); await animer(e.quoi === 'strike' ? 900 : 480, () => {}, jeton); if (jeton !== passage) return;
    const s = p.evts.find(x => x.n === e.n + 1), debout = s ? s.avant : p.debout, places = (s ? s.places : p.places) || [];
    await ramasser(r.images, avant, e.tombees, { debout, places, neuf: debout.length > avant.length - e.tombees.length }, jeton); if (jeton !== passage) return;
    if (e === p.evts.at(-1)) feuille(p); el.classList.remove('file'); presenter(p); await revenir(jeton); hate = 1;
  }
  const compter = n => !n ? 'Aucune quille' : n === 1 ? 'Une quille' : `${n} quilles`;
  function verdict(e, morte) {
    const n = e.tombees.length;
    if (e.quoi === 'strike') {
      let suiteX = 0; if (e === p.evts.at(-1)) for (const v of p.feuilles[e.j ? 0 : 1].flat().reverse()) { if (v !== 10) break; suiteX++; }
      banniere(['Strike !', 'Strike !', 'Double strike !', 'Triple strike !'][suiteX] || `${suiteX} strikes de suite !`); Sons.jouer('strike'); vibrer([30, 40, 80]); feter(90);
    } else if (e.quoi === 'spare') { banniere('Spare !'); Sons.jouer('spare'); vibrer([20, 30, 30]); feter(40); }
    else banniere(morte ? 'Bloquée !' : compter(n));
    poserTexte(el.querySelector('.etat b'), e.quoi === 'strike' ? 'Strike !' : e.quoi === 'spare' ? 'Spare !' : compter(n));
  }

  // --- Feuille de score ---
  const finiC = (c, der) => der ? c.length === 3 || c.length === 2 && c[0] + c[1] < 10 : c.length === 2 || c[0] === 10;
  const marque = (c, k) => {
    const v = c[k]; if (v === undefined) return '';
    const reste = k === 1 ? c[0] < 10 : k === 2 && c[0] === 10 && c[1] < 10; // ce lancer visait-il les quilles laissées par le précédent ?
    return reste && c[k - 1] + v === 10 ? '/' : !reste && v === 10 ? 'X' : v || '–';
  };
  function feuille(q) {
    const h = [0, 1].map(j => {
      const f = q.feuilles[j], actif = !q.fini && (j ? !q.tour : q.tour), ici = actif ? f.length - (f.length && !finiC(f.at(-1), f.length === q.nb) ? 1 : 0) : -1, total = f.flat().reduce((a, b) => a + b, 0), su = q.cumuls[j].at(-1) || 0;
      return `<div class="carte-f${actif ? ' actif' : ''}"><div class="nom-f"><b>${esc(j ? S.autre : 'Toi')}</b>${actif && ici < q.nb ? `<span>Tour ${ici + 1} sur ${q.nb}</span>` : ''}<strong aria-label="Total">${Math.max(su, provisoire(q, j))}</strong></div><ol>${Array.from({ length: q.nb }, (_, k) => { const c = f[k] || [], der = k === q.nb - 1, t = q.cumuls[j][k], l = der ? [0, 1, 2] : c[0] === 10 ? [1, 0] : [0, 1]; return `<li class="${k === ici ? 'ici' : ''}${der ? ' der' : ''}"><span>${l.map(n => { const m = marque(c, n); return `<i class="${m === 'X' ? 'x' : m === '/' ? 's' : ''}">${m}</i>`; }).join('')}</span><em>${t ?? ''}</em></li>`; }).join('')}</ol></div>`;
    }).join('');
    const f = el.querySelector('.feuilles'); if (f.h !== h) { f.h = h; f.innerHTML = h; }
  }
  /** Le total montré : les quilles déjà comptées, sans attendre les primes à venir. */
  const provisoire = (q, j) => { const n = q.cumuls[j].length; return (q.cumuls[j].at(-1) || 0) + q.feuilles[j].slice(n).flat().reduce((a, b) => a + b, 0); };
  const etat = (a, b) => { const t = el.querySelector('.etat'); poserTexte(t.querySelector('b'), a); poserTexte(t.querySelector('small'), b); };

  function maj(q) {
    if (!q || !el) return;
    const neuve = manche !== q.id, n = q.evts.at(-1)?.n ?? 0, tourne = p && !p.tour && q.tour;
    p = q;
    if (neuve) { if (manche) { encours?.jeter(); encours = null; passage++; suite = sc ? Promise.resolve() : ouvrir(passage); } manche = q.id; anime = false; monte = null; dit = ''; filme = manege = false; prise = null; hate = 1; vu = n; place = 0; el.classList.remove('file'); finir(q); if (sc) { mesurer(); repos(q); } return; }
    const jeton = passage, neufs = q.evts.filter(e => e.n > vu);
    vu = Math.max(vu, n);
    for (const e of neufs) suite = suite.then(async () => {
      if (jeton !== passage || !sc) return;
      anime = true; hate = 1; etat(S.autre, `Lance à ${Math.round(e.v * 3.6)} km/h${direEffet(e.c)}`); const r = await rouler(e, e.avant, e.places || [], jeton, e.j ? 0 : 1, null, null); if (jeton === passage) await conclure(r, e.avant, e, jeton);
    });
    suite = suite.then(() => { if (jeton === passage && p === q && !encours) finir(q, tourne); });
    majEntete(el, q, 'En ligne');
  }
  function finir(q, son) {
    anime = false; hate = 1; majEntete(el, q, 'En ligne'); feuille(q); el.classList.remove('file'); 
    if (sc && vues > 60) { if (lents / vues > 26 && dpr > 1.1) { dpr = Math.max(1, dpr - .35); mesurer(); } vues = lents = 0; } // un téléphone qui peine dessine un peu moins fin
    if (!prise) { if (!q.tour) place = 0; repos(q); }
    const [a, b] = [0, 1].map(j => provisoire(q, j)), n = q.debout.length;
    etat(q.fini ? 'Manche finie' : q.tour ? 'À toi' : S.autre, q.fini ? `${a} à ${b}` : q.tour ? (q.obstacles && n === 10 ? titre(q) : n === 10 ? 'Lance la boule du doigt, courbe ton geste pour l’effet' : n === 1 ? 'Encore une quille' : `Encore ${n} quilles`) : S.present ? 'Prépare son lancer' : 'Hors ligne, la partie attend');
    if (son && !document.hidden) { vibrer(20); Sons.jouer('tour'); }
    majFin(el, q);
  }
  return { monter, maj, demonter, precharger: () => { charger().catch(() => {}); Sons.preparer(BRUITS); }, couleur: () => ORANGE, trajet, chute, parcours, PARCOURS, glisse, lireGeste, preparerJet, moteur: () => R };
})();
