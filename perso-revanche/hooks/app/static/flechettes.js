'use strict';
JEUX.flechettes = (() => {
  // Une vraie cible : les rayons sont ceux d'un modèle de compétition, le bord du double (170 mm) valant 1. Les mêmes dans flechettes.py
  const SECTEURS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  const mm = v => v / 170, GROS = 1.2, CENTRE = mm(6.35), BULLE = mm(15.9), TRIPLE = [mm(99), mm(107)], DOUBLE = [mm(162), 1], BORD = mm(225.5);
  const MUR = -.24, COTES = 2.06, LOIN = 15.3; // le mur et l'œil, sur l'axe qui va de la cible au joueur
  let el, zone, p, manche, vu, suite, passage = 0, enVol = 0, aVoir = 0, tenue = null, T3 = null, sc = null, W = 0, H = 0, R = 1, cx = 0, cy = 0, MAIN = 7, pre = null, cible = [0, 0];
  const pause = ms => new Promise(f => setTimeout(f, ms)), borne = (v, a, b) => Math.max(a, Math.min(b, v)), doux = k => k * k * (3 - 2 * k);
  const sait = () => { try { return localStorage.getItem('revanche-flechettes') === '1'; } catch { return true; } };
  let charge = null;
  const charger = () => charge ??= import('/lib/three-0.188.0.js').then(m => { T3 = m; }).catch(e => { charge = null; throw e; });
  const precharger = () => { charger().catch(() => {}); Sons.preparer(Object.values(BRUITS).flat()); };

  // --- Les vrais bruits, enregistrés (static/sons/CREDITS-flechettes.txt) ---
  const BRUITS = {
    vol: ['flechettes-vol1-bd5a14a5.mp3', 'flechettes-vol2-62e9dd30.mp3', 'flechettes-vol3-a2bbf951.mp3'],
    cible: ['flechettes-cible1-01ea5729.mp3', 'flechettes-cible2-937d17de.mp3', 'flechettes-cible3-ca5ac346.mp3', 'flechettes-cible4-7f107900.mp3', 'flechettes-cible5-b47a32b0.mp3'],
    mur: ['flechettes-mur1-89b146d6.mp3', 'flechettes-mur2-10868869.mp3'], bois: ['flechettes-bois1-478f8856.mp3', 'flechettes-bois2-762b84ab.mp3'],
    sol: ['flechettes-sol1-95d20fba.mp3', 'flechettes-sol2-dc2c9c50.mp3', 'flechettes-sol3-48ab3036.mp3'],
  }, dernierBruit = {};
  function bruit(nom, vol, o = {}) { // jamais deux fois de suite la même prise
    const l = BRUITS[nom]; let i = Math.random() * l.length | 0; if (i === dernierBruit[nom]) i = (i + 1) % l.length; dernierBruit[nom] = i;
    return Sons.echantillon(l[i], { vol: vol * (.9 + Math.random() * .2), vitesse: .96 + Math.random() * .08, ...o });
  }

  // --- Le geste : la pointe de la fléchette tenue montre où l'on vise, le lancer y ajoute son écart ---
  const COTE = 2.5, HAUT = .8, HAUT_MAX = .42; // effet de la direction, effet de la vitesse, et son plus grand écart
  function place(pts, t) { // un écran n'envoie rien tant que le doigt est immobile : après un long silence, il n'a bougé qu'à la fin
    if (t <= pts[0].t) return pts[0];
    for (let i = 1; i < pts.length; i++) if (pts[i].t >= t) { const a = pts[i - 1], b = pts[i], d = b.t - a.t > 36 ? 16 : b.t - a.t || 1, k = Math.max(0, 1 - (b.t - t) / d); return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }; }
    return pts.at(-1);
  }
  /** Lit un lancer : sa vitesse, sa direction, et le point que l'on visait juste avant. Rend null si le doigt n'a pas lancé.
   *  On mesure sur des durées fixes : 60 ou 120 points par seconde, c'est pareil. */
  function mesurer(pts, leve) {
    const f = pts.at(-1).t, monte = (t, d) => (place(pts, t - d).y - place(pts, t).y) / d; let v = 0, fin = 0;
    if (leve - f > 90 || place(pts, f).y - place(pts, f - 40).y > 3) return null; // arrêté, ou revenu en arrière : on garde la fléchette
    for (let e = f; e >= f - 90; e -= 4) { const y = monte(e, 24); if (y > v) { v = y; fin = e; } }
    if (v < .45) return null;
    let t0 = fin - 16; while (t0 > pts[0].t && t0 > fin - 400 && monte(t0, 16) > Math.max(.12, .08 * v)) t0 -= 4; // le début de l'élan
    const a = place(pts, t0), b = place(pts, fin), pente = (b.x - a.x) / (a.y - b.y || 1e-6); let vise = a, haut = t0;
    if (a.y - b.y < 18 || Math.abs(pente) > 1.2) return null;
    for (let t = t0; t >= t0 - 420 && t >= pts[0].t; t -= 4) if (place(pts, t).y < place(pts, haut).y - .5) haut = t;
    const recul = a.y - place(pts, haut).y; // un petit recul pour prendre de l'élan ne change pas ce qu'on visait
    if (recul > 5 && recul <= 45) { let t = t0; while (t > haut && place(pts, t).y > a.y - 4) t -= 4; if (t0 - t < 90) vise = place(pts, haut); }
    return { v: v * Math.hypot(1, pente), pente, x: vise.x, y: vise.y };
  }
  // Chaque main a sa pente et sa vitesse naturelles. Le jeu les apprend peu à peu : seul l'écart avec ton geste habituel compte.
  const NEUVE = { n: 0, pente: 0, v: Math.log(2.1) };
  let main = garder.lire('revanche-flechettes-main', NEUVE);
  if (!['n', 'pente', 'v'].every(c => Number.isFinite(main[c]))) main = { ...NEUVE };
  function apprendre(m, g) { const q = Math.max(.05, 1 / (m.n + 3)); return { n: Math.min(m.n + 1, 99), pente: borne(m.pente + (borne(g.pente, -.35, .35) - m.pente) * q, -.25, .25), v: m.v + (borne(Math.log(g.v), 0, 1.45) - m.v) * q }; }
  /** L'écart que le geste ajoute au point visé, en rayons de cible. */
  const ecart = (g, m) => [COTE * (g.pente - m.pente), -HAUT_MAX * Math.tanh(HAUT * (Math.log(g.v) - m.v) / HAUT_MAX)];
  const net = v => Math.round(borne(v, -2.9, 2.9) * 1e4) / 1e4;
  function valeur(x, y) { // comme le serveur, qui a le dernier mot
    const r = Math.hypot(x, y);
    if (r <= BULLE) return [25, r <= CENTRE ? 2 : 1];
    if (r > 1) return [0, 0];
    return [SECTEURS[(Math.round(Math.atan2(x, -y) * 10 / Math.PI) + 20) % 20], r >= TRIPLE[0] && r <= TRIPLE[1] ? 3 : r >= DOUBLE[0] ? 2 : 1];
  }

  /** La pointe ne se plante jamais dans un fil : elle glisse juste à côté, dans la même case. Ce qu'on voit est ce qui compte. */
  function ecarter(x, y) {
    let r = Math.hypot(x, y), a = Math.atan2(x, -y); const e = mm(1.7), q = Math.PI / 10;
    for (const b of [CENTRE, BULLE, ...TRIPLE, ...DOUBLE]) if (Math.abs(r - b) < e) { r = r <= b ? b - e : b + e; break; }
    if (r > BULLE && r < 1) { const k = Math.round(a / q) * q, m = q / 2 - e / r; a = k + borne(a - k, -m, m); }
    return [Math.sin(a) * r, -Math.cos(a) * r].map(v => Math.round(v * 1e4) / 1e4);
  }

  // --- La page ---
  function monter(e, partie) {
    el = e; el.classList.add('plat'); manche = null; p = null; tenue = null; suite = Promise.resolve(); enVol = aVoir = 0; pre = null; cible = [0, 0];
    const jeton = ++passage;
    vu = partie.evts.at(-1)?.n ?? 0; Sons.preparer(Object.values(BRUITS).flat());
    el.innerHTML = `<div class="zone"><p class="attend">On allume les lumières…</p></div>${entete()}<div class="tableau"><div class="restes"><div class="moi"><span>Toi</span><b></b></div><div class="autre"><span>${esc(S.autre)}</span><b></b></div></div><div class="etat"><div aria-live="polite"><b></b><small></small></div><div class="volee" aria-label="Volée"><i></i><i></i><i></i><b class="somme" aria-label="Total de la volée"></b></div></div></div><div class="geste" hidden><svg viewBox="0 0 60 120" aria-hidden="true"><path d="M14 42L30 24L46 42M14 66L30 48L46 66M14 90L30 72L46 90"/></svg><p></p></div><p class="bulle autre"></p><p class="bulle moi"></p><p class="banniere"></p>${reactions()}${fin()}`;
    zone = el.querySelector('.zone');
    zone.onpointerdown = appui; zone.onpointermove = bouge; zone.onpointerup = lache; zone.onpointercancel = e => { if (pre?.id === e.pointerId) pre = null; repose(e); };
    addEventListener('resize', redim);
    charger().then(() => document.fonts.load('800 40px SG', '0123456789').catch(() => {})).then(() => {
      if (jeton !== passage) return;
      batir(); zone.querySelector('.attend').remove();
      if (p) { planter(p); tendre(); }
    }).catch(() => { if (jeton === passage) zone.querySelector('.attend').textContent = navigator.onLine ? 'Ce téléphone n’arrive pas à afficher la salle.' : 'Pas de connexion. Reviens dans un instant.'; });
  }
  const redim = () => { if (sc) { mesures(); tendre(); if (sc.main.visible) suivre(); reveiller(); } };
  function demonter() {
    passage++; removeEventListener('resize', redim); p = null; tenue = null;
    if (!sc) return;
    cancelAnimationFrame(sc.rid); sc.anims.clear();
    sc.scene.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) { for (const t of ['map', 'bumpMap']) m[t]?.dispose(); m.dispose(); } });
    sc.scene.environment?.dispose(); sc.lampe.shadow.map?.dispose(); sc.rendu.dispose(); sc.rendu.forceContextLoss(); sc.rendu.domElement.remove(); sc = null;
  }

  // --- La salle ---
  const toile = (l, h, f) => { const c = document.createElement('canvas'); c.width = l; c.height = h; f(c.getContext('2d'), l, h); return c; };
  function texture(c, couleur = true) { const t = new T3.CanvasTexture(c); if (couleur) t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 8; return t; }
  const sisal = () => toile(256, 256, (g, n) => { // des bouts de fibre vus par la tranche
    g.fillStyle = '#808080'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 9000; i++) { const v = Math.random() * 255 | 0; g.fillStyle = `rgba(${v},${v},${v},.3)`; g.fillRect(Math.random() * n, Math.random() * n, 1 + Math.random() * 1.6, 1 + Math.random() * 1.6); }
  });
  function faceCible(grain) {
    return toile(1536, 1536, (g, n) => {
      const u = n / 2 / BORD, q = Math.PI / 20;
      g.fillStyle = '#1d0410'; g.fillRect(0, 0, n, n); g.translate(n / 2, n / 2); g.scale(u, u);
      const part = (k, a, b, f) => { const m = k * 2 * q - Math.PI / 2; g.beginPath(); g.arc(0, 0, b, m - q, m + q); g.arc(0, 0, a, m + q, m - q, true); g.fillStyle = f; g.fill(); };
      for (let k = 0; k < 20; k++) { const c = k % 2; part(k, BULLE, 1, c ? '#fbe8d6' : '#430a20'); for (const [a, b] of [TRIPLE, DOUBLE]) part(k, a, b, c ? '#2343d0' : '#ee4522'); }
      for (const [r, f] of [[BULLE, '#2343d0'], [CENTRE, '#ee4522']]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = f; g.fill(); }
      g.globalCompositeOperation = 'overlay'; g.globalAlpha = .5; const m = g.createPattern(grain, 'repeat'); m.setTransform(new DOMMatrix().scale(1 / u)); g.fillStyle = m; g.fillRect(-BORD, -BORD, 2 * BORD, 2 * BORD);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = '#fff3ee'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 40px SG, sans-serif';
      SECTEURS.forEach((v, k) => { g.save(); g.translate(Math.sin(k * 2 * q) * 1.165, -Math.cos(k * 2 * q) * 1.165); g.scale(.0044, .0044); g.fillText(v, 0, 3); g.restore(); });
    });
  }
  const papier = () => toile(512, 512, (g, n) => { // papier peint à rayures
    g.fillStyle = '#f7c3cf'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 8; i += 2) { g.fillStyle = '#efaebd'; g.fillRect(i * 64, 0, 64, n); g.fillStyle = '#fbd9df'; g.fillRect(i * 64 - 2, 0, 3, n); g.fillRect(i * 64 + 63, 0, 3, n); }
    for (let i = 0; i < 2600; i++) { g.fillStyle = Math.random() < .5 ? '#ffffff12' : '#8c143810'; g.fillRect(Math.random() * n, Math.random() * n, 2, 2 + Math.random() * 7); }
  });
  function fondre(...g) { const r = T3.BufferGeometryUtils.mergeGeometries(g); g.forEach(x => x.dispose()); return r; }
  function modele() { // une fléchette : la pointe à l'origine, le corps le long de +z
    const tour = pts => new T3.LatheGeometry(pts.map(([z, r]) => new T3.Vector2(mm(r), mm(z))), 18).rotateX(Math.PI / 2);
    const grip = []; for (let i = 0; i < 9; i++) grip.push([44 + i * 3.4, 3.7], [45.9 + i * 3.4, 3.7], [46.1 + i * 3.4, 3.1], [47.2 + i * 3.4, 3.1]);
    const aile = new T3.Shape(); [[0, 2], [7, 17], [14, 20.5], [31, 20.5], [36, 15], [36, 2]].forEach(([z, r], i) => aile[i ? 'lineTo' : 'moveTo'](mm(z), mm(r)));
    const ailes = [0, 1, 2, 3].map(i => new T3.ExtrudeGeometry(aile, { depth: mm(.5), bevelEnabled: false }).translate(0, 0, -mm(.25)).rotateY(-Math.PI / 2).translate(0, 0, mm(107)).rotateZ(i * Math.PI / 2));
    return {
      metal: fondre(tour([[0, .05], [6, .8], [32, 1.15], [33, 1.15]]), tour([[32, 1.2], [33, 2.6], [37, 3.5], [43, 3.7], ...grip, [75, 3.7], [79, 3.3], [82, 2.2]])),
      tige: tour([[81, 2.1], [84, 2.9], [88, 2.9], [90, 2.1], [104, 1.9], [107, 2.4], [141, 2.2], [143, 0]]), ailes: fondre(...ailes),
    };
  }
  function fils() {
    const l = [CENTRE, BULLE, ...TRIPLE, ...DOUBLE].map(r => new T3.TorusGeometry(r, .0042, 5, r < .2 ? 32 : 96));
    for (let k = 0; k < 20; k++) { const a = (k + .5) * Math.PI / 10; l.push(new T3.CylinderGeometry(.004, .004, 1.03 - BULLE, 5).translate(0, (1.03 + BULLE) / 2, 0).rotateZ(a)); }
    l.push(new T3.TorusGeometry(1.305, .012, 6, 96));
    return fondre(...l).translate(0, 0, .004);
  }

  function batir() {
    const T = T3, rendu = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    rendu.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); rendu.toneMapping = T.NeutralToneMapping; rendu.toneMappingExposure = 1;
    rendu.shadowMap.enabled = true; rendu.shadowMap.type = T.PCFShadowMap; rendu.shadowMap.autoUpdate = false;
    zone.prepend(rendu.domElement); rendu.domElement.addEventListener('webglcontextrestored', () => { ombres(); });
    const scene = new T.Scene(), oeil = new T.PerspectiveCamera(20, 1, .3, 60), pm = new T.PMREMGenerator(rendu), piece = new T.RoomEnvironment();
    scene.environment = pm.fromScene(piece, .04).texture; scene.environmentIntensity = .28; pm.dispose(); piece.dispose();
    scene.background = new T.Color('#2a0413');
    const mat = (c, r = .8, m = 0, x = {}) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...(x.envMapIntensity ? { envMap: scene.environment } : 0), ...x });
    const pose = (g, m, x = 0, y = 0, z = 0, projette = true) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = projette; o.receiveShadow = true; scene.add(o); return o; };
    // la lampe au-dessus, et un peu de jour
    const lampe = new T.SpotLight('#fff0dc', 6.4, 0, .31, 1, 0); lampe.position.set(-2.4, 7.2, 10.5); lampe.target.position.set(0, -.35, 0);
    lampe.castShadow = true; lampe.shadow.mapSize.set(1024, 1024); lampe.shadow.camera.near = 4; lampe.shadow.camera.far = 20; lampe.shadow.radius = 3; lampe.shadow.bias = -.0006; lampe.shadow.normalBias = .01;
    const jour = new T.DirectionalLight('#ffe3e6', .5); jour.position.set(3, 4, 12);
    scene.add(lampe, lampe.target, jour, new T.HemisphereLight('#ffe9ec', '#4a0a22', .42));
    // le mur : papier peint, moulure et lambris
    const pp = texture(papier()); pp.wrapS = pp.wrapT = T.RepeatWrapping; pp.repeat.set(5, 5);
    pose(new T.PlaneGeometry(16, 16), mat('#fff', .95, 0, { map: pp }), 0, 4, MUR, false);
    const laque = mat('#7d1233', .42), fonce = mat('#5f0c27', .5);
    pose(new T.PlaneGeometry(16, 9), fonce, 0, -6.75, MUR + .03, false);
    pose(new T.RoundedBoxGeometry(16, .13, .3, 3, .05), laque, 0, -2.2, MUR + .1); pose(new T.RoundedBoxGeometry(16, .3, .12, 2, .03), laque, 0, -2.42, MUR + .06);
    const pan = new T.RoundedBoxGeometry(1.22, 5, .14, 3, .06), cadre = new T.BoxGeometry(.13, 5.4, .1);
    for (let i = -3; i < 4; i++) { pose(pan, laque, i * 1.62, -5.3, MUR + .05); pose(cadre, laque, (i + .5) * 1.62, -5.2, MUR + .05); }
    // on est dans une alcôve : les côtés fuient vers le fond
    const cote = pp.clone(); cote.repeat.set(6, 5);
    for (const s of [-1, 1]) {
      const m = pose(new T.PlaneGeometry(20, 16), mat('#fff', .95, 0, { map: cote }), s * COTES, 4, MUR + 10, false); m.rotation.y = -s * Math.PI / 2;
      const b = pose(new T.PlaneGeometry(20, 9), fonce, s * (COTES - .02), -6.75, MUR + 10, false); b.rotation.y = -s * Math.PI / 2;
      pose(new T.RoundedBoxGeometry(.3, .13, 9, 3, .05), laque, s * (COTES - .05), -2.2, MUR + 4.5, false); pose(new T.RoundedBoxGeometry(.12, .3, 9, 2, .03), laque, s * (COTES - .04), -2.42, MUR + 4.5, false);
      for (let i = 0; i < 4; i++) pose(new T.RoundedBoxGeometry(.14, 5, 1.22, 3, .06), laque, s * (COTES - .03), -5.3, MUR + 1 + i * 1.62, false);
    }
    // la cible
    const boite = new T.Group(), surCible = (...a) => boite.add(pose(...a)); scene.add(boite);
    const grain = sisal(), face = texture(faceCible(grain)), relief = texture(grain, false); relief.wrapS = relief.wrapT = T.RepeatWrapping; relief.repeat.set(5, 5);
    surCible(new T.CylinderGeometry(BORD, BORD, .22, 96, 1, true).rotateX(Math.PI / 2), mat('#17040c', .7), 0, 0, -.11);
    surCible(new T.CircleGeometry(BORD, 96), mat('#fff', .88, 0, { map: face, bumpMap: relief, bumpScale: 1.2 }));
    surCible(new T.TorusGeometry(BORD, .018, 8, 128), mat('#c9ccd6', .3, 1, { envMapIntensity: .6 }));
    surCible(fils(), mat('#dfe2ea', .28, 1, { envMapIntensity: .8 }));
    // le comptoir, où attendent les fléchettes
    const comptoir = pose(new T.RoundedBoxGeometry(14, .5, 5, 4, .09), mat('#6a0f2c', .5, 0, { envMapIntensity: .18 }), 0, -2, 11.6, false);
    const eclat = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0, depthWrite: false })); eclat.visible = false; boite.add(eclat);
    const craie = (c = '#fff3ee') => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false }), trace = new T.Group(); trace.visible = false; boite.add(trace);
    trace.add(new T.Mesh(new T.RingGeometry(.052, .068, 32), craie()), new T.Mesh(new T.PlaneGeometry(1, .02), craie()), new T.Mesh(new T.RingGeometry(.042, .078, 32), craie('#2a0413')), new T.Mesh(new T.PlaneGeometry(1, .042), craie('#2a0413')));
    trace.children.forEach((m, i) => { m.renderOrder = i < 2 ? 2 : 1; }); // un liseré sombre : on la voit sur toutes les cases
    const mo = modele(), metal = mat('#b9bcc8', .27, 1, { envMapIntensity: .7 });
    const jeu = (a, t) => ({ tige: mat(t, .35), ailes: mat(a, .5, 0, { side: T.DoubleSide, emissive: a, emissiveIntensity: .3 }) });
    sc = { rendu, scene, oeil, lampe, comptoir, eclat, mo, metal, moi: jeu('#f5512b', '#8c1438'), autre: jeu('#2b49d1', '#fff3ee'), anims: new Set(), rid: 0, dernier: 0, plantees: [], repos: [], reste: 0, cible: boite, trace };
    sc.main = dard(true); sc.main.visible = false; sc.prise = { x: cx, y: H, l: 0, t: 0, z: 0 }; sc.repos = [dard(true), dard(true)];
    mesures(); rendu.compile(scene, oeil); ombres();
  }
  function dard(moi) {
    const g = new T3.Group(), m = sc[moi ? 'moi' : 'autre'];
    for (const [geo, mat] of [[sc.mo.metal, sc.metal], [sc.mo.tige, m.tige], [sc.mo.ailes, m.ailes]]) { const o = new T3.Mesh(geo, mat); o.castShadow = o.receiveShadow = true; g.add(o); }
    g.scale.setScalar(GROS); g.visible = false; sc.scene.add(g); return g;
  }
  /** Où tombent la cible et la main sur cet écran. */
  function mesures() {
    W = zone.clientWidth; H = zone.clientHeight; if (!W || !H) return;
    const haut = el.querySelector('.tableau').getBoundingClientRect().bottom - zone.getBoundingClientRect().top, place = H - 64 - haut;
    R = Math.min(W * .356, (place - 10) / 2 / BORD); cx = W / 2; cy = Math.round(haut + BORD * R + 9 + borne((place - 2 * BORD * R - 20) * .3, 0, 70)); MAIN = LOIN - LOIN * R / 245; // la cible la plus grande possible, et la fléchette tenue toujours de la même taille
    el.querySelector('.geste').style.setProperty('--y', cy + R * .1 + 'px');
    const plein = 2 * Math.max(cy, H - cy), o = sc.oeil; // l'axe de l'œil passe par la cible, même si elle n'est pas au milieu de l'écran
    o.fov = 2 * Math.atan(plein / 2 / (R * LOIN)) * 180 / Math.PI; o.aspect = W / plein; o.position.set(0, 0, LOIN); o.setViewOffset(W, plein, 0, cy > H - cy ? 0 : plein - H, W, H);
    sc.rendu.setSize(W, H);
    const bord = borne(H - 112, cy + BORD * R + 8, H - 62); sc.comptoir.position.y = -(bord - cy) / (R * LOIN / (LOIN - 9.1)) - .25;
    sc.repos.forEach((d, i) => { d.scale.setScalar(GROS * 74 / R * 1.1); d.position.set((.3 + i * .16) * 74 / R * 1.3, sc.comptoir.position.y + .262, 9.3 + i * .08); orienter(d, [-.5 - i * .12, 0, -1], i * .5); });
    ombres();
  }
  /** La place de la pointe, à l'écran, quand on vise « cible ». */
  const pointe = () => [cx + cible[0] * R, cy + cible[1] * R];
  const monde = (x, y, z = MAIN) => { const e = R * LOIN / (LOIN - z); return [(x - cx) / e, -(y - cy) / e, z]; };
  const ecran = (x, y) => [cx + x * R, cy + y * R]; // y vers le bas, comme le serveur
  function orienter(d, dir, tour = 0) { const v = new T3.Vector3(...dir).normalize().negate(); d.quaternion.setFromUnitVectors(new T3.Vector3(0, 0, 1), v).multiply(new T3.Quaternion().setFromAxisAngle(new T3.Vector3(0, 0, 1), Math.PI / 4 + tour)); }

  // --- Le temps : on ne redessine que si quelque chose bouge ---
  function boucle(t) {
    if (!sc) return; sc.rid = 0;
    const dt = borne(t - sc.dernier, 1, 50); sc.dernier = t;
    for (const a of sc.anims) a(t, dt);
    if (sc.ombres) { sc.rendu.shadowMap.needsUpdate = true; sc.ombres = false; }
    sc.rendu.render(sc.scene, sc.oeil);
    if (sc.anims.size) sc.rid = requestAnimationFrame(boucle);
  }
  function reveiller() { if (sc && !sc.rid) { sc.dernier = performance.now(); sc.rid = requestAnimationFrame(boucle); } }
  const ombres = () => { sc.ombres = true; reveiller(); };
  /** Joue f(k, dt) de 0 à 1, et rend une promesse. */
  const anime = (ms, f) => new Promise(ok => { const s = sc; let d = 0; const a = (t, dt) => { d ||= t - dt; const k = ms ? borne((t - d) / ms, 0, 1) : 1; f(k, dt); if (k === 1) { s.anims.delete(a); ok(); } }; s.anims.add(a); reveiller(); });

  // --- La fléchette en main ---
  const peut = () => sc && p?.tour && !enVol && !aVoir && manche === p.id;
  function tendre() { // montre la prochaine fléchette, et celles qui restent sur le comptoir
    if (!sc) return;
    const oui = !!peut(), faites = p && !p.volee.finie && p.volee.j ? p.volee.f.length : 0;
    if (oui && !faites && !tenue && !sc.main.visible) cible = [0, 0]; // en début de volée, elle attend devant le centre ; ensuite, là où l'on visait
    if (oui && !tenue && !sc.main.visible) { const [x, y] = pointe(); sc.main.visible = true; sc.prise = { x, y: y + 130, l: 0, t: 0, z: 0 }; suivre(); }
    if (!oui) sc.main.visible = false;
    sc.reste = oui ? 2 - faites : enVol ? sc.reste : 0; // sur le comptoir
    sc.repos.forEach((d, i) => { d.visible = i < sc.reste; });
    if (oui && pre && !tenue) { const a = pre; pre = null; saisir(a); }
    el.querySelector('.geste').hidden = !oui || !!tenue || sait();
    ombres();
  }
  function suivre() {
    const s = sc; if (s.suit) return;
    s.suit = (t, dt) => {
      const r = s.prise; let [x, y] = pointe(), l = (x - cx) / W * .3, h = 0, z = 0, k = 1 - Math.exp(-dt / 55);
      if (tenue) {
        const f = tenue.pts.at(-1), a = place(tenue.pts, t - 30), b = place(tenue.pts, t), vx = (b.x - a.x) / 30, vy = (b.y - a.y) / 30;
        if (vy > -.25) { tenue.base = f.y; tenue.elan += -tenue.elan * (1 - Math.exp(-dt / 70)); } else tenue.elan = tenue.base - f.y;
        // on vise : elle suit le doigt au pixel près. On lance : le geste la pousse vers la cible au lieu de l'emporter au-dessus
        const pousse = Math.max(0, tenue.elan), monte = 46 * Math.tanh(pousse / 60);
        x = tenue.x + f.x + vx * 8; y = tenue.y + f.y + pousse - monte + borne(vy * 8, -12, 12); z = Math.min(1.1, pousse / 130);
        cible = [(tenue.x + f.x - cx) / R, (tenue.y + f.y + pousse - cy) / R];
        l += borne(vx * .4, -.45, .45); h = borne(-vy * .06, -.16, .16); k = 1 - Math.exp(-dt / 7);
      }
      const q = 1 - Math.exp(-dt / 45);
      r.x += (x - r.x) * k; r.y += (y - r.y) * k; r.l += (l - r.l) * q; r.t += (h - r.t) * q; r.z += (z - r.z) * q;
      poserMain(); s.ombres = true;
      if (!s.main.visible || !tenue && Math.abs(r.x - x) + Math.abs(r.y - y) + Math.abs(r.l - l) * 50 + Math.abs(r.t) * 50 + Math.abs(r.z) * 50 < .3) { s.anims.delete(s.suit); s.suit = null; }
    };
    s.anims.add(s.suit); reveiller();
  }
  function poserMain() { const r = sc.prise; sc.main.position.set(...monde(r.x, r.y, MAIN - r.z)); orienter(sc.main, [r.l, .52 + r.t, -.85]); } // c'est la pointe qui montre où l'on vise
  const ou = e => { const r = zone.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp }; };
  function appui(e) {
    if (!sc || tenue || pre || e.button) return;
    const a = { ...ou(e), id: e.pointerId }; if (a.y < el.querySelector('.tableau').offsetTop + el.querySelector('.tableau').offsetHeight) return;
    try { zone.setPointerCapture(e.pointerId); } catch {}
    if (peut()) saisir(a); else if (enVol || aVoir) pre = a; // la précédente vole encore : la suivante viendra sous le doigt
  }
  function saisir(a) { // le doigt peut se poser n'importe où : la fléchette suit ses mouvements, sans sauter
    if (p.volee.finie || !p.volee.j) vider();
    const [x, y] = pointe();
    tenue = { id: a.id, pts: [{ x: a.x, y: a.y, t: a.t }], x: x - a.x, y: y - a.y, base: a.y, elan: 0 };
    el.querySelector('.geste').hidden = true; vibrer(8); suivre();
  }
  function bouge(e) {
    if (e.pointerId === pre?.id) Object.assign(pre, ou(e));
    if (e.pointerId !== tenue?.id) return;
    const l = e.getCoalescedEvents?.() ?? [];
    for (const x of l.length ? l : [e]) { const a = ou(x); if (a.t > tenue.pts.at(-1).t) tenue.pts.push(a); }
    if (tenue.pts.length > 240) tenue.pts.splice(0, 80);
  }
  function repose(e) { if (e && e.pointerId !== tenue?.id) return; if (tenue) cible = [borne(cible[0], -1.2, 1.2), borne(cible[1], -1.2, 1.2)]; tenue = null; if (sc) { suivre(); tendre(); } }
  function lache(e) {
    if (e.pointerId === pre?.id) pre = null;
    if (e.pointerId !== tenue?.id) return;
    const a = ou(e), d = tenue.pts.at(-1); if (a.t > d.t && (a.x !== d.x || a.y !== d.y)) tenue.pts.push(a);
    const g = mesurer(tenue.pts, a.t);
    if (!g || !peut()) return repose();
    const vise = [(tenue.x + g.x - cx) / R, (tenue.y + g.y - cy) / R], [dx, dy] = ecart(g, main);
    main = apprendre(main, g); garder.ecrire('revanche-flechettes-main', main);
    cible = [borne(vise[0], -1.2, 1.2), borne(vise[1], -1.2, 1.2)];
    lancer(...ecarter(net(vise[0] + dx), net(vise[1] + dy)), { ...g, vise, dx, dy });
  }
  function lancer(x, y, g) {
    const jeton = passage, num = ++vu, d = dard(true); d.position.copy(sc.main.position); d.quaternion.copy(sc.main.quaternion);
    d.visible = true; tenue = null; sc.main.visible = false; enVol++; tendre();
    if (!sait()) try { localStorage.setItem('revanche-flechettes', '1'); } catch {}
    vibrer(10);
    suite = suite.then(() => voler(x, y, true, jeton, d, g)).then(async () => {
      for (let i = 0; i < 2000 && jeton === passage && !p.evts.some(e => e.n === num) && attente; i++) await pause(16);
      if (jeton !== passage) return;
      enVol = 0; const e = p.evts.find(e => e.n === num);
      if (e) verdict(e); else { vu = p.evts.at(-1)?.n ?? 0; planter(p); }
      if (p.tour && p.volee.j) tendre(); else pre = null; // la suivante arrive aussitôt
    });
    jouer('flechettes', { x, y });
  }

  // --- Le vol ---
  const melange = (x, y, k) => { const s = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; }; // même angle sur les deux téléphones
  const plantee = (x, y) => [x * .05 + melange(x, y, 1) * .13, -.3 + melange(x, y, 2) * .07, -1];
  const tiens = (x, y) => Math.hypot(x, y) < BORD - .02;
  /** Plante d : le point (x, y) est celui où la pointe entre dans la cible, à sa surface. Le reste de la pointe est derrière, dans le sisal. */
  function enfoncer(d, x, y, dir, tour) { const n = mm(9) / Math.hypot(...dir); d.position.set(x + dir[0] * n, -y + dir[1] * n, dir[2] * n); orienter(d, dir, tour); }
  function vider() { sc.plantees.forEach(d => d.removeFromParent()); sc.plantees = []; ombres(); }
  function planter(q) { if (!sc) return; vider(); for (const f of q.volee.f) if (tiens(f.x, f.y)) { const d = dard(q.volee.j), [x, y] = ecarter(f.x, f.y); enfoncer(d, x, y, plantee(x, y), melange(x, y, 3)); d.visible = true; sc.cible.add(d); sc.plantees.push(d); } }
  async function voler(x, y, moi, jeton, d, g = { v: 2.1, pente: 0 }) {
    [x, y] = ecarter(x, y); const v = g.v, f = borne(v / 2.4, .5, 1.6);
    if (jeton !== passage) return;
    if (!sc) await charger().catch(() => {});
    if (jeton !== passage || !sc) return;
    if (sc.premiere) vider();
    sc.premiere = false;
    if (!d) { d = dard(false); d.visible = true; const a = melange(x, y, 4); d.position.set(...monde(cx + a * W * .25, Math.min(H - 90, cy + BORD * R + 40))); orienter(d, [-a * .1, .6, -.8]); }
    if (!bruit('vol', .32 * f, { vitesse: .82 + .2 * f })) Sons.jouer('lance', f);
    const A = d.position.clone(), ok = tiens(x, y), large = Math.abs(x) > COTES - .1, ms = calme.matches ? 0 : borne(215 + 190 / v, 250, 350);
    const cibleD = plantee(x, y), c = Math.hypot(...cibleD), fond = mm(9) / c, tour = melange(x, y, 3), dir0 = new T3.Vector3(0, 0, -1).applyQuaternion(d.quaternion).toArray();
    const B = ok ? new T3.Vector3(x + cibleD[0] * fond, -y + cibleD[1] * fond, cibleD[2] * fond) : new T3.Vector3(large ? Math.sign(x) * (COTES - .05) : x, -y, large ? MUR + .4 + (Math.abs(x) - COTES) * 2 : MUR + .02);
    // elle part à la vitesse du doigt et dans sa direction, cet élan s'éteint vite, puis la pesanteur la fait piquer vers le point d'arrivée
    const e = R * LOIN / (LOIN - A.z), fuite = (A.z - B.z) / (LOIN - A.z), ny = .4 * v / Math.hypot(1, g.pente), hx = B.x - A.x, hy = B.y - A.y, arc = .5 + 2 * (ms / 1000) ** 2;
    const ex = borne(ny * g.pente * ms / e + A.x * fuite - hx, -2, 2), ey = borne(ny * ms / e + A.y * fuite - hy - arc, -.4, 4.5), P = k => [A.x + hx * k + ex * k * (1 - k) ** 3, A.y + hy * k + arc * k * (1 - k) + ey * k * (1 - k) ** 3, A.z + (B.z - A.z) * k];
    await anime(ms, k => {
      const l = P(k), t = P(k + .01).map((w, i) => w - l[i]), n = Math.hypot(...t), a = doux(borne(k / .35, 0, 1)), m = doux(borne((k - .3) / .5, 0, 1)); d.position.set(...l);
      orienter(d, t.map((w, i) => (dir0[i] * (1 - a) + w / n * a) * (1 - m) + cibleD[i] / c * m), (tour + 2 * Math.PI) * k);
      sc.ombres = true;
    });
    if (jeton !== passage) return;
    if (ok) {
      const [s, m] = valeur(x, y);
      sc.cible.add(d); sc.plantees.push(d); if (moi) vibrer(m > 1 ? [18, 40, 18] : 20);
      if (bruit('cible', borne(.55 + .35 * f, .7, 1), { vitesse: .96 + Math.random() * .08 + (m > 1 ? .04 : 0) })) { if (m > 1) bruit('sol', .07, { vitesse: 1.5 }); } else Sons.jouer('plante', m); // près du fil, il tinte un peu
      if (!calme.matches) { trembler(f);  anime(380, k => { const a = Math.sin(k * 46) * .022 * (1 - k) ** 2; enfoncer(d, x, y, [cibleD[0] + a * .35, cibleD[1] + a, -1], tour); sc.ombres = true; }); }
      if (m) eclairer(s, m, x, y);
      points(x, y, !m ? 'À côté' : s === 25 ? (m === 2 ? 'Centre : 50 points' : 'Bulle : 25 points') : m > 1 ? `${m === 3 ? 'Triple' : 'Double'} ${s} : ${s * m} points` : `+${s}`, m > 1 || s === 25 ? 'grand' : '', moi && g.vise && pourquoi(g));
      if (moi && g.vise) tracer(x, y, g.vise);
    } else {
      const bois = y > 1.95; if (bruit(bois ? 'bois' : 'mur', .8)) { bruit('sol', .3, { quand: .47 }); bruit('sol', .16, { quand: .56, vitesse: 1.12 }); } else Sons.jouer('mur', bois); if (moi) vibrer([8, 60, 8]);
      points(x, y, 'À côté', 'rate', moi && g.vise && pourquoi(g));
      const C = d.position.clone(), q1 = new T3.Quaternion(), vx = large ? -Math.sign(x) * 1.6 : x * .25 + melange(x, y, 5) * .6, w = melange(x, y, 6), base = d.quaternion.clone(), axe = new T3.Vector3(1, w * .6, w).normalize();
      if (calme.matches) sc.scene.remove(d);
      else anime(900, k => { const t = k * .9; d.position.set(C.x + vx * t, C.y + 1.2 * t - 29 * t * t, C.z + .3 + 3 * t); d.quaternion.copy(base).premultiply(q1.setFromAxisAngle(axe, -t * 13)); sc.ombres = true; if (k === 1) sc.scene.remove(d); });
    }
  }
  function trembler(f) { const c = sc.cible; anime(200, k => { const a = Math.sin(k * 24) * (1 - k) ** 2 * .011 * f; c.position.set(a * .5, a, -Math.abs(a)); c.rotation.x = -a * .6; sc.ombres = true; }); } // la cible encaisse
  /** Ce qui a fait dévier la fléchette, si elle est partie loin du point visé. */
  const pourquoi = ({ dx, dy }) => Math.hypot(dx, dy) < .13 ? '' : Math.abs(dx) > Math.abs(dy) ? `lancée vers la ${dx < 0 ? 'gauche' : 'droite'}` : dy < 0 ? 'un peu trop fort' : 'un peu trop doux';
  function tracer(x, y, [a, b]) { // à la craie, un instant : le point visé, relié à l'impact
    const t = sc.trace, n = t.tour = {}, l = Math.hypot(x - a, y - b); if (l < .1 || Math.hypot(a, b) > BORD) return;
    for (const [o, f, z] of [[t.children[0], t.children[1], .012], [t.children[2], t.children[3], .009]]) { o.position.set(a, -b, z); f.scale.x = l - .07; f.position.set((a + x) / 2 + (x - a) / l * .034, -(b + y) / 2 - (y - b) / l * .034, z); f.rotation.z = Math.atan2(b - y, x - a); }
    t.visible = true; anime(1300, k => { if (t.tour !== n) return; for (const c of t.children) c.material.opacity = .9 * (1 - borne(k * 2 - 1, 0, 1)); t.visible = k < 1; });
  }
  function eclairer(s, m, x, y) { // la case touchée s'allume un instant
    const r = Math.hypot(x, y), [a, b] = s === 25 ? (m === 2 ? [0, CENTRE] : [CENTRE, BULLE]) : m === 3 ? TRIPLE : m === 2 ? DOUBLE : r < TRIPLE[0] ? [BULLE, TRIPLE[0]] : [TRIPLE[1], DOUBLE[0]], q = Math.PI / 20;
    const e = sc.eclat, n = e.tour = {}; e.geometry.dispose(); e.geometry = new T3.RingGeometry(a, b, 24, 1, s === 25 ? 0 : Math.PI / 2 - SECTEURS.indexOf(s) * 2 * q - q, s === 25 ? 2 * Math.PI : 2 * q);
    e.position.z = .006; e.visible = true; anime(700, k => { if (e.tour !== n) return; e.material.opacity = .7 * (1 - k); e.visible = k < 1; });
  }
  function points(x, y, texte, genre, sous) {
    const t = document.createElement('b'); t.className = 'pts ' + genre; t.textContent = texte; if (sous) { const q = document.createElement('small'); q.textContent = sous; t.append(q); } zone.append(t); const bord = t.offsetWidth / 2 + 10;
    const [a, b] = ecran(x, y), bas = el.querySelector('.tableau').offsetTop + el.querySelector('.tableau').offsetHeight, cote = genre !== 'rate' && b - 104 < bas, s = a > cx ? -1 : 1; // tout en haut, elle se met à côté
    if (cote) t.classList.add('cote'); t.style.left = borne(cote ? a + s * (bord + 26) : a, bord, W - bord) + 'px'; t.style.top = borne(b, bas + 34, H - 130) + 'px';
    pause(genre === 'grand' ? 1400 : 1150).then(() => t.remove());
  }

  // --- Le compte ---
  const libelle = f => !f.m ? '0' : f.s === 25 ? (f.m === 2 ? '50' : '25') : (f.m === 3 ? 'T' : f.m === 2 ? 'D' : '') + f.s;
  function verdict(e) {
    if (e.creve) { banniere(e.j ? 'Dépassé !' : `${S.autre} dépasse`); Sons.jouer('contre'); }
    else if (e.limite) banniere('20 tours : le plus petit reste gagne');
    else if (e.m === 3 || e.m === 2 && e.s === 25) Sons.jouer('rejoue');
    else if (e.k === 3 && e.total >= 60) banniere(`Volée de ${e.total}`);
    const r = el.querySelector(e.j ? '.restes .moi b' : '.restes .autre b'); poserTexte(r, String(e.reste)); if (!calme.matches) r.animate([{ scale: 1.18 }, { scale: 1 }], 240);
    puces(p, e);
  }
  function puces(q, e) {
    const f = q.volee.f.slice(0, e ? e.k : 3), creve = e ? e.creve : q.volee.creve;
    el.querySelectorAll('.volee i').forEach((i, k) => { poserTexte(i, f[k] ? libelle(f[k]) : ''); i.className = f[k] ? 'mis' + (f[k].m > 1 ? ' fort' : '') : ''; });
    const t = el.querySelector('.somme'); poserTexte(t, f.length ? String(f.reduce((a, x) => a + x.s * x.m, 0)) : ''); t.classList.toggle('creve', !!creve);
  }

  function maj(q) {
    if (!q || !el) return;
    const neuve = manche !== q.id, tourne = p && !p.tour && q.tour, n = q.evts.at(-1)?.n ?? 0;
    p = q;
    if (neuve) {
      if (manche) { passage++; if (sc) { [...sc.scene.children].filter(o => o.isGroup && o !== sc.main && o !== sc.cible && !sc.repos.includes(o)).forEach(o => sc.scene.remove(o)); } }
      manche = q.id; suite = Promise.resolve(); enVol = aVoir = 0; tenue = null; pre = null; cible = [0, 0]; vu = n; planter(q); return finir(q);
    }
    const jeton = passage, neufs = q.evts.filter(e => e.n > vu);
    if (n > vu) vu = n;
    aVoir += neufs.length; // les coups de l'autre, encore à montrer
    for (const e of neufs) suite = suite.then(async () => {
      if (jeton !== passage) return;
      const retard = vu - e.n > 3; // trop de retard (appli en arrière-plan) : on ne rejoue que la fin
      if (sc && (e.k === 1 || retard)) sc.premiere = true;
      if (retard) { aVoir--; return; }
      await voler(e.x, e.y, e.j, jeton, e.j && sc ? sortie() : null); if (jeton === passage) { verdict(e); await pause(420); }
      if (jeton === passage) aVoir--;
    });
    suite = suite.then(() => { if (jeton === passage && p === q) finir(q, tourne); });
    majEntete(el, q, tourN(q));
  }
  const sortie = () => { const d = dard(true); d.position.set(...monde(cx, cy)); orienter(d, [0, .52, -.85]); d.visible = true; return d; }; // mon coup, joué depuis un autre écran
  const tourN = q => q.max ? `Tour ${q.tours} sur ${q.max}` : 'En ligne';
  function finir(q, son) {
    majEntete(el, q, tourN(q));
    const t = el.querySelector('.etat'), [a, b] = q.restes, f = 3 - (q.volee.finie || !q.volee.j ? 0 : q.volee.f.length);
    if (sc && sc.plantees.length !== q.volee.f.filter(f => tiens(f.x, f.y)).length) planter(q);
    poserTexte(el.querySelector('.restes .moi b'), String(a)); poserTexte(el.querySelector('.restes .autre b'), String(b));
    el.querySelector('.restes .moi').classList.toggle('actif', q.tour); el.querySelector('.restes .autre').classList.toggle('actif', !q.tour && !q.fini);
    puces(q);
    poserTexte(t.querySelector('b'), q.fini ? 'Manche finie' : q.tour ? 'À toi' : S.autre);
    poserTexte(t.querySelector('small'), q.fini ? '' : q.tour ? `${f} fléchette${f > 1 ? 's' : ''}` : S.present ? 'va lancer' : 'Hors ligne');
    poserTexte(el.querySelector('.geste p'), 'Vise avec la pointe, puis lance !');
    tendre();
    if (son && !document.hidden) { vibrer(20); Sons.jouer('tour'); }
    majFin(el, q);
  }
  return { monter, maj, demonter, precharger, couleur: () => '#f7c3cf', mesurer, ecart, valeur, ecarter, scene: () => sc };
})();
