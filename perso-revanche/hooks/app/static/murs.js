'use strict';
// Murs : un plateau à rainures, vu presque du dessus, en 3D. Une unité du monde vaut une case ; x vers la droite, z vers le bas de l'écran, y vers l'œil, le dessus des cases est à y = 0.
// Une case vaut y * t + x, un mur 2 * (y * (t - 1) + x), plus 1 s'il est debout : comme dans murs.py, et je suis toujours en bas. Seul le serveur compte ; l'écran joue les coups un par un dans « suite ».
JEUX.murs = (() => {
  const COTE = .83, LONG = 1.82, EP = .145, FOND_R = -.16, PENTE = .3, LOIN = 44, BORD = .29, G = 46, LARGEUR = 1.9; // case, mur, fond des rainures, inclinaison et recul de l'œil, cadre, pesanteur, place des chiffres à côté des murs
  const MOI = '#f5512b', LUI = '#a9dcf5', FOND = '#e9d3f5', VIBRE = 4;
  const PAS = ['bille-bois-1-d0c8c2e8.mp3', 'bille-bois-2-b1a58c7b.mp3', 'bille-bois-3-47726889.mp3'], CORPS = ['aligne-table-1-e311693d.mp3', 'aligne-table-2-56c9cf01.mp3', 'aligne-table-3-f787146b.mp3'], CHOC = ['flechettes-bois1-478f8856.mp3', 'flechettes-bois2-762b84ab.mp3'], CLAC = ['dom-clac-1-f755e976.mp3', 'dom-clac-2-d1f2b1c2.mp3', 'dom-clac-3-bb4b70fd.mp3'];
  const { borne, doux } = Plateau, hasard = (a, b) => a + Math.random() * (b - a), calage = k => 1 - (1 - k) ** 3;
  let el, zone, p, manche, vu, mienne, suite, passage = 0, sc = null, montage = 0, sonnera = false, pret = null, T;
  let t = 9, nb = 10, la = null, doigt = null, main = null, planches = [[], []], pions = [], memoire = new Map(), casiers = []; // la : ce qui est montré { p, m } ; main : le mur que je tiens
  const precharger = () => { Plateau.charger().catch(() => {}); Sons.preparer([...PAS, ...CORPS, ...CHOC, ...CLAC]); };

  // --- Les règles, les mêmes que sur le serveur ---
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  function coupes(murs) { const f = new Set(), n = t * t; for (const m of murs) { const k = m >> 1, c = Math.floor(k / (t - 1)) * t + k % (t - 1); for (const [a, b] of m & 1 ? [[c, c + 1], [c + t, c + t + 1]] : [[c, c + t], [c + 1, c + 1 + t]]) f.add(a * n + b); } return f; }
  function voisine(f, c, [dx, dy]) { const x = c % t + dx, y = Math.floor(c / t) + dy, v = y * t + x; return x < 0 || y < 0 || x >= t || y >= t || f.has(Math.min(c, v) * t * t + Math.max(c, v)) ? -1 : v; }
  function chemin(f, c, but) { // le nombre de cases par le plus court chemin, ou -1
    const d = new Int16Array(t * t).fill(-1), file = [c]; d[c] = 0;
    for (const a of file) { if (Math.floor(a / t) === but) return d[a]; for (const e of DIRS) { const v = voisine(f, a, e); if (v >= 0 && d[v] < 0) { d[v] = d[a] + 1; file.push(v); } } } return -1;
  }
  const restes = (q, m) => { const f = coupes(m === undefined ? q.m.flat() : [...q.m.flat(), m]); return [chemin(f, q.p[0], t - 1), chemin(f, q.p[1], 0)]; };
  function pas(q) {
    const f = coupes(q.m.flat()), [c, a] = q.p, l = [];
    for (const d of DIRS) { let v = voisine(f, c, d); if (v === a) { v = voisine(f, a, d); if (v < 0) for (const e of [[d[1], d[0]], [-d[1], -d[0]]]) { const w = voisine(f, a, e); if (w >= 0) l.push(w); } } if (v >= 0) l.push(v); }
    return l;
  }
  function refus(m) {
    if (memoire.has(m)) return memoire.get(m);
    const l = p.m.flat(), x = (m >> 1) % (t - 1), y = Math.floor((m >> 1) / (t - 1)), n = 2 * (t - 1);
    const r = l.includes(m) ? 'Il y a déjà un mur ici' : l.includes(m ^ 1) ? 'Il croise un autre mur' : (m & 1 ? y && l.includes(m - n) || l.includes(m + n) : x && l.includes(m - 2) || x < t - 2 && l.includes(m + 2)) ? 'Il y a déjà un mur ici' : restes(p, m).includes(-1) ? 'Il faut laisser un passage' : '';
    memoire.set(m, r); return r;
  }
  const mi = () => (t - 1) / 2, cx = c => c % t - mi(), cz = c => mi() - Math.floor(c / t), mx = m => (m >> 1) % (t - 1) + .5 - mi(), mz = m => mi() - .5 - Math.floor((m >> 1) / (t - 1));

  function monter(e, partie) {
    el = e; el.classList.add('plat'); manche = null; p = pret = la = doigt = main = null; suite = Promise.resolve(); mienne = 0; sonnera = false; passage++; t = partie.t; nb = partie.nb;
    const jeton = ++montage; vu = partie.evts.at(-1)?.n ?? 0;
    const info = k => `<p class="mu-info ${k}" hidden><span><b></b> <em></em></span><span><b></b> <em></em><i></i></span></p>`;
    el.innerHTML = `${entete()}<div class="zone"><p class="attend">On installe le plateau…</p></div>${info('autre')}${info('moi')}<p class="mu-mot" aria-live="polite"></p><div class="etat"><div class="mu-texte" aria-live="polite"><b></b><small></small></div><div class="mu-barre" hidden><button data-annuler aria-label="Reprendre le mur"><svg class="ic" aria-hidden="true" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button><button data-tourner><svg class="ic" aria-hidden="true" viewBox="0 0 24 24"><path d="M19 12a7 7 0 1 1-2.200-5.100M19 4v4.500h-4.500"/></svg>Tourner</button><button data-poser>Poser</button></div></div><p class="bulle autre"></p><p class="bulle moi"></p><p class="banniere"></p>${reactions()}${fin()}`;
    zone = el.querySelector('.zone');
    el.addEventListener('pointerdown', appui); el.addEventListener('pointermove', bouge); el.addEventListener('pointerup', leve); el.addEventListener('pointercancel', lache); el.addEventListener('lostpointercapture', lache);
    el.querySelector('[data-annuler]').onclick = () => { vibrer(VIBRE); ranger(); }; el.querySelector('[data-tourner]').onclick = () => { if (main) { main.choisi = true; tourner(); } }; el.querySelector('[data-poser]').onclick = poserMien;
    addEventListener('resize', cadrer); document.addEventListener('visibilitychange', retour); precharger();
    Plateau.charger().then(async x => {
      T = x; if (jeton !== montage) return; await ouvrir(); if (jeton !== montage || !sc || !p) return;
      zone.querySelector('.attend')?.remove(); passage++; suite = Promise.resolve(); poserTout(p); finir(p);
    }).catch(err => { if (jeton !== montage) return; fermer(); console.error(err); const a = zone.querySelector('.attend'); if (a) a.textContent = navigator.onLine ? 'Ce téléphone n’arrive pas à afficher le plateau.' : 'Pas de connexion. Reviens dans un instant.'; });
  }
  function demonter() {
    passage++; montage++; removeEventListener('resize', cadrer); document.removeEventListener('visibilitychange', retour);
    el.removeEventListener('pointerdown', appui); el.removeEventListener('pointermove', bouge); el.removeEventListener('pointerup', leve); el.removeEventListener('pointercancel', lache); el.removeEventListener('lostpointercapture', lache);
    p = pret = la = doigt = main = null; fermer();
  }
  const retour = () => { if (!document.hidden) reveiller(); };

  // --- La scène ---
  async function ouvrir() {
    fermer();
    const rendu = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }), toile = rendu.domElement, s = { rendu, toile, anims: new Set(), rid: 0, dernier: 0, dpr: Math.min(devicePixelRatio || 1, 2), som: 0, nb: 0, mou: 0, grains: [], fetes: [], secousses: [] };
    sc = s; rendu.setPixelRatio(s.dpr); rendu.toneMapping = T.NeutralToneMapping; rendu.shadowMap.enabled = true; rendu.shadowMap.type = T.PCFShadowMap; rendu.shadowMap.autoUpdate = false;
    toile.className = 'toile'; toile.setAttribute('aria-hidden', 'true');
    toile.addEventListener('webglcontextlost', e => e.preventDefault()); toile.addEventListener('webglcontextrestored', () => { if (sc === s) ouvrir().then(() => { if (sc && p) { poserTout(p); finir(p); } }); });
    const scene = s.scene = new T.Scene(); s.oeil = new T.PerspectiveCamera(30, 1, 26, 70); scene.background = new T.Color(FOND);
    const pm = new T.PMREMGenerator(rendu), piece = new T.RoomEnvironment(); scene.environment = pm.fromScene(piece, .03).texture; scene.environmentIntensity = .55; pm.dispose(); piece.dispose();
    const soleil = new T.DirectionalLight('#fff0dc', 2.7), o = soleil.shadow, e = t / 2 + 3; soleil.position.set(-8, 17, 5.5); soleil.castShadow = true;
    o.mapSize.set(1536, 1536); o.radius = 5; o.bias = -.0004; o.normalBias = .02; Object.assign(o.camera, { left: -e, right: e, top: e, bottom: -e, near: 6, far: 34 }); scene.add(soleil);
    const mat = (color, roughness, x = {}) => new T.MeshStandardMaterial({ color, roughness, ...x }), pose = (g, m, ombre = true) => { const q = new T.Mesh(g, m); q.castShadow = ombre; q.receiveShadow = true; scene.add(q); return q; };
    const plat = (color, opacity = 1) => new T.MeshBasicMaterial({ color, toneMapped: false, transparent: true, opacity, depthWrite: false });
    const groupe = (g, m, n, ombre) => { const q = new T.InstancedMesh(g, m, n); q.castShadow = ombre; q.receiveShadow = ombre; q.frustumCulled = false; q.instanceMatrix.setUsage(T.DynamicDrawUsage); q.setColorAt(0, new T.Color(1, 1, 1)); scene.add(q); return q; };
    pose(new T.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new T.ShadowMaterial({ color: '#3a1160', opacity: .3 }), false).position.y = -.62; // la table n'est que son ombre, sur le fond de la page
    // le plateau : un socle, le cadre, et des cases qui laissent de vraies rainures entre elles
    const prune = mat('#3a165c', .42), demi = s.demi = t / 2 + BORD;
    pose(new T.RoundedBoxGeometry(2 * demi - .06, .42, 2 * demi - .06, 3, .1), mat('#1f0835', .7)).position.y = FOND_R - .21;
    pose(Plateau.ruban(Plateau.arrondi(t + .02, t + .02, .1, 6), [[0, FOND_R], [0, -.01], [.012, .03], [.045, .055], [.045, .055], [BORD - .1, .055], [BORD - .1, .055], [BORD - .03, .025], [BORD, -.05], [BORD, -.05], [BORD, -.5], [BORD - .06, -.6]]), prune);
    for (const [c, z] of [[MOI, -1], [LUI, 1]]) pose(new T.RoundedBoxGeometry(t - .5, .05, .085, 2, .024), mat(c, .35, { emissive: c, emissiveIntensity: .25 }), false).position.set(0, .05, z * (t / 2 + .125)); // l'arrivée de chacun
    s.cases = groupe(new T.RoundedBoxGeometry(COTE, .3, COTE, 3, .055).translate(0, -.15, 0), mat('#fff', .44), t * t, true);
    // les murs, et les casiers où ils attendent
    const bois = s.bois = cuireBois(rendu), pl = new T.RoundedBoxGeometry(LONG, .58, EP, 3, .035).translate(0, .29, 0), uv = pl.attributes.uv, q = pl.attributes.position, nor = pl.attributes.normal;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, q.getX(i) / LONG * .96 + .5, Math.abs(nor.getY(i)) > .7 ? .86 + q.getZ(i) * .8 : .05 + q.getY(i));
    s.murs = groupe(pl, mat('#fff', .5, { map: bois.texture }), 2 * nb, true); s.casiers = [1, -1].map(() => { const g = pose(new T.BufferGeometry(), prune); return g; });
    s.fentes = groupe(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#14041f' }), 2 * nb, false);
    pions = [pion(MOI, 0), pion(LUI, 1)].map(g => ({ m: pose(g, mat('#fff', .34, { vertexColors: true })), x: 0, y: 0, z: 0, ry: 0, e: 0 }));
    // ce qui guide l'œil : cases permises, dernier coup, rainure visée
    const carre = (l, r) => { const a = new T.Shape(), h = l / 2; a.moveTo(-h + r, -h); a.lineTo(h - r, -h); a.quadraticCurveTo(h, -h, h, -h + r); a.lineTo(h, h - r); a.quadraticCurveTo(h, h, h - r, h); a.lineTo(-h + r, h); a.quadraticCurveTo(-h, h, -h, h - r); a.lineTo(-h, -h + r); a.quadraticCurveTo(-h, -h, -h + r, -h); return a; };
    const plein = new T.ShapeGeometry(carre(COTE - .06, .1)).rotateX(-Math.PI / 2), creux = carre(COTE - .06, .1); creux.holes.push(carre(COTE - .17, .06)); const anneau = new T.ShapeGeometry(creux).rotateX(-Math.PI / 2), point = new T.CircleGeometry(.13, 24).rotateX(-Math.PI / 2);
    s.permis = Array.from({ length: 5 }, () => { const g = new T.Group(); g.add(new T.Mesh(plein, plat('#ffb08f', .3)), new T.Mesh(anneau, plat('#ffc2a6', .95)), new T.Mesh(point, plat('#ffe9df', .95))); g.children.forEach((c, i) => { c.position.y = .006 + i * .002; c.renderOrder = 1; }); scene.add(g); return g; });
    s.cible = new T.Mesh(new T.RingGeometry(.86, .97, 48).rotateX(-Math.PI / 2), plat('#fff2e8', .95)); s.cible.position.y = .6; s.cible.renderOrder = 5; s.cible.material.depthTest = false; scene.add(s.cible);
    s.trace = new T.Mesh(new T.RingGeometry(.15, .215, 32).rotateX(-Math.PI / 2), plat(MOI, .9)); s.trace.position.y = .007; scene.add(s.trace);
    const halo = (l, h) => new T.ShapeGeometry((() => { const a = new T.Shape(), r = h / 2, L = l / 2 - r; a.moveTo(-L, -r); a.lineTo(L, -r); a.absarc(L, 0, r, -Math.PI / 2, Math.PI / 2); a.lineTo(-L, r); a.absarc(-L, 0, r, Math.PI / 2, Math.PI * 1.5); return a; })(), 10).rotateX(-Math.PI / 2);
    s.marque = new T.Mesh(halo(LONG + .16, .3), plat('#fff', .95)); s.marque.position.y = .005; scene.add(s.marque);
    s.visee = new T.Mesh(halo(LONG + .3, .46), plat('#ffd77a', .8)); s.visee.position.y = .009; scene.add(s.visee);
    s.poudre = groupe(new T.SphereGeometry(1, 8, 6), new T.MeshBasicMaterial({ color: '#d9bfe8', transparent: true, opacity: .55, depthWrite: false }), 24, false);
    s.papiers = groupe(new T.PlaneGeometry(.17, .1), new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }), 70, false);
    s.m = new T.Matrix4(); s.v = new T.Vector3(); s.u = new T.Vector3(); s.q = new T.Quaternion(); s.q2 = new T.Quaternion(); s.c = new T.Color(); s.X = new T.Vector3(1, 0, 0); s.Y = new T.Vector3(0, 1, 0); s.rayon = new T.Raycaster();
    el.prepend(toile); if (p) { la ??= { p: [...p.p], m: p.m.map(l => [...l]) }; } planches = [0, 1].map(k => Array.from({ length: nb }, (_, i) => ({ k, i, x: 0, y: 0, z: 0, r: 0, s: 1, inc: 0, c: [1, 1, 1] }))); cadrer(); // tout est visible une fois : rien à préparer pendant le jeu
    try { await rendu.compileAsync(scene, s.oeil); } catch {}
    if (sc !== s) return;
    placer(); rendu.shadowMap.needsUpdate = true; rendu.render(scene, s.oeil); for (const x of [...s.permis, s.cible, s.trace, s.marque, s.visee]) x.visible = false; s.poudre.count = s.papiers.count = 0;
  }
  function fermer() {
    const s = sc; if (!s) return; sc = null; cancelAnimationFrame(s.rid); s.anims.forEach(a => a.ok?.()); s.anims.clear();
    s.scene.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); if (o.isInstancedMesh) o.dispose(); o.shadow?.map?.dispose(); });
    s.scene.environment?.dispose(); s.bois.dispose(); s.rendu.dispose(); s.rendu.forceContextLoss(); s.toile.remove();
  }
  function cuireBois(rendu) {
    const rt = new T.WebGLRenderTarget(512, 256, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, depthBuffer: false, colorSpace: T.SRGBColorSpace, anisotropy: 8 });
    const m = new T.ShaderMaterial({ vertexShader: 'varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}', depthTest: false, depthWrite: false, toneMapped: false,
      fragmentShader: `varying vec2 p;${Plateau.BOIS}void main(){vec3 c=bois(vec3(p.y*1.5+3.,.7,p.x*3.2),vec3(.95,.58,.13),vec3(.72,.34,.05),1.9);gl_FragColor=vec4(mix(c,vec3(.93,.55,.11),.4),1.);}` });
    const s = new T.Scene(), g = new T.PlaneGeometry(2, 2), o = new T.Mesh(g, m); o.frustumCulled = false; s.add(o); rendu.setRenderTarget(rt); rendu.render(s, new T.Camera()); rendu.setRenderTarget(null); m.dispose(); g.dispose(); return rt;
  }
  /** Un pion tourné : le mien est rond et porte une étoile, l'autre est carré et porte un anneau. On les reconnaît donc aussi sans la couleur. */
  function pion(couleur, carre) {
    const teinte = new T.Color(couleur), creme = new T.Color('#fff3e2'), sombre = new T.Color(carre ? '#1d4a78' : '#8c1f06'), v = (...l) => l.map(([x, y]) => new T.Vector2(x, y));
    const profil = v([.0001, 0], [.31, 0], [.345, .03], [.35, .08], [.33, .125], [.25, .17], [.185, .25], [.155, .36], [.15, .44], [.15, .44], [.2, .455], [.215, .485], [.2, .515], [.16, .53], [.16, .53], [.235, .57], [.28, .64], [.285, .72], [.255, .79], [.215, .82], [.215, .82], [.2, .8], [.0001, .8]);
    const peindre = (g, f) => { g = g.index ? g.toNonIndexed() : g; const q = g.attributes.position, c = new Float32Array(q.count * 3); for (let i = 0; i < q.count; i++) { const [a, k] = f(Math.hypot(q.getX(i), q.getZ(i)), q.getY(i)); c.set([a.r * k, a.g * k, a.b * k], i * 3); } g.setAttribute('color', new T.BufferAttribute(c, 3)); g.deleteAttribute('uv'); return g; };
    const morceau = (a, b, f) => {
      const g = new T.LatheGeometry(profil.slice(a, b), 56); if (!carre) return peindre(g, f);
      const q = g.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i), a = Math.atan2(z, x), y = q.getY(i), n = y > .44 && y < .53 ? 2 : 4.5, r = .94 / (Math.abs(Math.cos(a)) ** n + Math.abs(Math.sin(a)) ** n) ** (1 / n); q.setX(i, x * r); q.setZ(i, z * r); }
      g.deleteAttribute('uv'); g.deleteAttribute('normal'); const h = T.BufferGeometryUtils.mergeVertices(g, 1e-4); h.computeVertexNormals(); g.dispose(); return peindre(h, f);
    };
    const l = [morceau(0, 9, (r, y) => [teinte, .5 + .5 * Math.min(1, y / .1 + r * .6)]), morceau(9, 14, () => [creme, 1]), morceau(14, 20, (r, y) => [teinte, .62 + .38 * borne((y - .55) * 6, 0, 1)]), morceau(20, 23, () => [creme, .97])];
    if (carre) l.push(peindre(new T.LatheGeometry(v([.125, 0], [.118, .022], [.108, .026], [.072, .026], [.062, .022], [.055, 0]), 36).translate(0, .8, 0), () => [sombre, 1]));
    else { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .065 : .145; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } l.push(peindre(new T.ExtrudeGeometry(s, { depth: .015, bevelEnabled: true, bevelThickness: .01, bevelSize: .01, bevelOffset: -.004, bevelSegments: 2 }).rotateX(-Math.PI / 2).translate(0, .8, 0), () => [teinte, .92])); }
    return T.BufferGeometryUtils.mergeGeometries(l);
  }

  /** Le cadre : le plateau et les deux casiers tiennent toujours entiers entre l'en-tête et le texte du bas. L'œil ne bouge jamais ensuite. */
  function cadrer() {
    if (!sc) return; const W = el.clientWidth, H = el.clientHeight; if (!W || !H) return;
    const z = zone.offsetTop - 8, h = el.querySelector('.etat').offsetTop - z, demi = sc.demi, c = Math.cos(PENTE), large = (W - 10) / (2 * demi) * (1 - (demi + 1) * Math.sin(PENTE) / LOIN), haute = f => h / c / (2 * (demi + .2 + f) + .4), debout = haute(2.1) >= large * .97, f = debout ? 2.1 : 1.04, u = Math.min(large, haute(f), 74), o = sc.oeil;
    sc.px = u; sc.rendu.setPixelRatio(sc.dpr); sc.rendu.setSize(W, H);
    o.position.set(0, c * LOIN, Math.sin(PENTE) * LOIN); o.lookAt(0, 0, 0); o.fov = 2 * Math.atan(H / 2 / u / LOIN) * 180 / Math.PI; o.aspect = W / H; o.setViewOffset(W, H, 0, H / 2 - (z + h / 2 + 2), W, H); o.updateMatrixWorld();
    // les casiers : assez de place, et les murs sont rangés debout ; sinon, en deux rangs
    const l = 2 * demi - LARGEUR, x0 = -demi, par = debout ? nb : nb / 2, large1 = (l - .16) / par, ech = debout ? 1 : Math.min(.95, (large1 - .09) / LONG); casiers = []; sc.zCasier = demi + .1;
    for (const k of [0, 1]) {
      const zc = (k ? -1 : 1) * (demi + .2 + f / 2), b = sc.casiers[k]; b.geometry.dispose(); b.geometry = new T.RoundedBoxGeometry(l, .42, f, 3, .12); b.position.set(x0 + l / 2, -.38, zc);
      for (let i = 0; i < nb; i++) { const a = i % par, r = Math.floor(i / par); casiers.push({ x: x0 + .08 + large1 * (a + .5), y: -.17 - .12 * ech, z: debout ? zc : zc + (r - .5) * .46, r: debout ? Math.PI / 2 : 0, s: ech }); }
      const i = el.querySelectorAll('.mu-info')[1 - k], a = ecran(x0 + l, -.17, zc), d = ecran(demi, -.17, zc); i.style.cssText = `left:${a[0]}px;width:${d[0] - a[0] + 4}px;top:${a[1]}px`;
    }
    const q = new T.Quaternion(); casiers.forEach((a, i) => sc.fentes.setMatrixAt(i, sc.m.compose(sc.v.set(a.x, -.165, a.z), q.setFromAxisAngle(sc.Y, a.r), sc.u.set(LONG * a.s + .05, 1, EP * a.s + .05)))); sc.fentes.instanceMatrix.needsUpdate = true;
    if (la) ranges(); el.style.setProperty('--mu-ban', `${z + h / 2}px`); dire1(); ombrer();
  }
  function ecran(x, y, z) { const v = sc.v.set(x, y, z).project(sc.oeil); return [(v.x + 1) / 2 * el.clientWidth, (1 - v.y) / 2 * el.clientHeight]; }
  function monde(x, y) { const r = el.getBoundingClientRect(), k = sc.rayon; k.setFromCamera({ x: (x - r.left) / r.width * 2 - 1, y: 1 - (y - r.top) / r.height * 2 }, sc.oeil); const o = k.ray.origin, d = k.ray.direction, f = -o.y / d.y; return [o.x + d.x * f, o.z + d.z * f]; }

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
  const attendre = ms => anime(ms, () => {});

  function placer() {
    const { m, v, u, q, q2, c } = sc; let i = 0;
    for (const l of planches) for (const d of l) { q.setFromAxisAngle(sc.Y, d.r); if (d.inc) q.multiply(q2.setFromAxisAngle(sc.X, d.inc)); sc.murs.setMatrixAt(i, m.compose(v.set(d.x, d.y, d.z), q, u.setScalar(d.s))); sc.murs.setColorAt(i++, c.setRGB(...d.c)); }
    sc.murs.instanceMatrix.needsUpdate = sc.murs.instanceColor.needsUpdate = true;
    for (const d of pions) { d.m.position.set(d.x, d.y, d.z); d.m.rotation.y = d.ry; d.m.scale.set(1 - d.e * .5, 1 + d.e, 1 - d.e * .5); }
    if (sc.secousses.length || !sc.calees) { // les cases voisines d'un choc s'enfoncent un instant
      q.identity(); u.setScalar(1); const t0 = performance.now(); sc.secousses = sc.secousses.filter(s => t0 - s.d < 420); sc.calees = !sc.secousses.length;
      for (let k = 0; k < t * t; k++) { let y = 0; for (const s of sc.secousses) { const r = Math.hypot(cx(k) - s.x, cz(k) - s.z), a = (t0 - s.d - r * 32) / 1000; if (a > 0 && r < s.r) y -= s.f * (1 - r / s.r) * Math.exp(-a * 15) * Math.sin(a * 34); } sc.cases.setMatrixAt(k, m.compose(v.set(cx(k), y, cz(k)), q, u)); }
      sc.cases.instanceMatrix.needsUpdate = true;
    }
  }
  function teinter(f) { const a = new T.Color('#4a2278'), b = new T.Color(); for (let c = 0; c < t * t; c++) { const y = Math.floor(c / t); b.copy(a).multiplyScalar(.9 + .05 * ((c * 7 + y * 3) % 5)); if (y === t - 1) b.lerp(sc.c.set(MOI), .07); if (!y) b.lerp(sc.c.set(LUI), .07); const g = f?.(c); if (g) b.lerp(sc.c.set(g[0]), g[1]); sc.cases.setColorAt(c, b); } sc.cases.instanceColor.needsUpdate = true; }

  const auRepos = (d, m) => m === undefined ? Object.assign(d, casiers[d.k * nb + nb - 1 - d.i], { inc: 0, c: [1, 1, 1] }) : Object.assign(d, { x: mx(m), y: FOND_R, z: mz(m), r: m & 1 ? Math.PI / 2 : 0, s: 1, inc: 0, c: [1, 1, 1] });
  /** Chaque mur à sa place : dans sa rainure, ou dans le casier. Celui que je tiens reste en l'air. */
  function ranges() { planches.forEach((l, k) => l.forEach((d, i) => { if (d !== main?.d && !d.vole) auRepos(d, la.m[k][i]); })); }
  function poserTout(q) {
    la = { p: [...q.p], m: q.m.map(l => [...l]) }; if (!sc) return; if (main && main.d.i !== q.m[0].length) main = null; planches.flat().forEach(d => { d.vole = false; }); ranges();
    pions.forEach((d, k) => Object.assign(d, { x: cx(q.p[k]), y: 0, z: cz(q.p[k]), ry: 0, e: 0 })); teinter(); sc.calees = false; ombrer();
  }
  const pareil = q => !!la && la.p.every((c, k) => c === q.p[k]) && la.m.every((l, k) => l.length === q.m[k].length && l.every((m, i) => m === q.m[k][i]));
  function dernier(e) {
    if (!sc) return; const s = sc; s.trace.visible = e?.t === 'pas'; s.marque.visible = e?.t === 'mur'; if (!e) return;
    const c = e.j ? MOI : LUI; if (e.t === 'pas') { s.trace.position.set(cx(e.de), .007, cz(e.de)); s.trace.material.color.set(c); } else { s.marque.position.set(mx(e.a), .005, mz(e.a)); s.marque.rotation.y = e.a & 1 ? Math.PI / 2 : 0; s.marque.material.color.set(c); } ombrer();
  }

  // --- Les coups ---
  const sonne = (liste, v, x = 0, vitesse = 1) => Plateau.bruit(liste, v, vitesse, x / 9);
  const cogne = (x, z, r, f) => { if (sc && !calme.matches) { sc.secousses.push({ x, z, r, f, d: performance.now() }); sc.calees = false; anime(430, () => {}); } };
  function poussiere(x, z, long, debout, n = 12, f = 1) {
    if (!sc || calme.matches) return; const s = sc;
    for (let i = 0; i < n && s.grains.length < 24; i++) { const c = i & 1 ? 1 : -1, a = hasard(-.5, .5) * long, v = hasard(.9, 2) * f * c, w = hasard(-.5, .5); s.grains.push(debout ? { x: x + c * .1, z: z + a, vx: v, vz: w } : { x: x + a, z: z + c * .1, vx: w, vz: v }); const g = s.grains.at(-1); g.y = .04; g.vy = hasard(.3, .9); g.r = hasard(.04, .085) * (.6 + .4 * f); g.a = 0; g.v = hasard(.28, .46); }
    if (s.poussent) return; const an = s.poussent = { f: (_, dt) => {
      dt /= 1000; s.grains = s.grains.filter(g => (g.a += dt) < g.v); s.poudre.count = s.grains.length; s.q.identity();
      s.grains.forEach((g, i) => { const k = Math.exp(-dt * 5); g.vx *= k; g.vz *= k; g.x += g.vx * dt; g.z += g.vz * dt; g.y += g.vy * dt; const u = g.a / g.v; s.poudre.setMatrixAt(i, s.m.compose(s.v.set(g.x, g.y, g.z), s.q, s.u.setScalar(g.r * (.6 + u) * (1 - u) ** .5))); }); s.poudre.instanceMatrix.needsUpdate = true;
      if (!s.grains.length) { s.anims.delete(an); s.poussent = null; }
    } }; s.anims.add(an); reveiller();
  }
  /** Le pion prend son élan, saute et se pose. Par-dessus l'autre pion, il monte plus haut ; en diagonale, il contourne par sa case. */
  async function avancer(k, c, jeton) {
    if (jeton !== passage || !la) return; const d = pions[k], de = la.p[k], autre = la.p[1 - k]; la.p[k] = c; if (!sc) return; eteindre(); dernier(null);
    const x0 = d.x, z0 = d.z, y0 = d.y, x1 = cx(c), z1 = cz(c), long = Math.hypot(cx(c) - cx(de), cz(c) - cz(de)), saute = long > 1.2, loin = Math.hypot(x1 - x0, z1 - z0), leve = y0 > .1; // « leve » : je le tenais déjà en l'air
    const ms = leve ? 120 + loin * 90 : saute ? 480 : 300, haut = leve ? loin * .25 : saute ? 1.55 : .62, mx1 = saute ? cx(autre) : (x0 + x1) / 2, mz1 = saute ? cz(autre) : (z0 + z1) / 2;
    if (!leve) { await anime(70, h => { d.e = -.13 * Math.min(1, h / 70); }); if (jeton !== passage) return; sonne(PAS, .18, x0, 1.25); }
    await anime(ms, h => { const u = Math.min(1, h / ms), a = (1 - u) ** 2, b = 2 * u * (1 - u), e = u * u, w = leve ? calage(u) : u; if (leve) { d.x = x0 + (x1 - x0) * w; d.z = z0 + (z1 - z0) * w; d.y = y0 * (1 - u * u) + haut * 4 * u * (1 - u); } else { d.x = a * x0 + b * mx1 + e * x1; d.z = a * z0 + b * mz1 + e * z1; d.y = haut * 4 * u * (1 - u); } d.e = .14 * Math.sin(Math.PI * u); if (saute && !leve) d.ry = Math.PI * 2 * doux(u); });
    if (jeton !== passage) return; d.ry = 0; d.y = 0; d.x = x1; d.z = z1;
    sonne(PAS, saute ? 1 : .8, x1, saute ? .8 : .92); sonne(CORPS, saute ? .6 : .36, x1, .95); vibrer(k ? 8 : saute ? 18 : 11); cogne(x1, z1, 1.3, saute ? .07 : .04); poussiere(x1, z1, .5, false, saute ? 8 : 5, .7);
    await anime(230, h => { const a = Math.min(h, 230) / 1000; d.e = h === Infinity ? 0 : -(saute ? .3 : .2) * Math.exp(-a * 15) * Math.cos(a * 30); });
  }
  /** Le mur s'élève un peu, tombe dans sa rainure de tout son poids, et cale. Celui de l'autre vient d'abord de son casier. */
  async function murer(k, m, jeton) {
    if (jeton !== passage || !la) return; const i = la.m[k].length, d = planches[k]?.[i]; la.m[k].push(m); if (!sc || !d) return; dernier(null); eteindre(); d.vole = true;
    const x1 = mx(m), z1 = mz(m), r1 = m & 1 ? Math.PI / 2 : 0;
    if (k || Math.hypot(d.x - x1, d.z - z1) > .6) {
      const { x, y, z, r, s } = d, ms = 380 + 26 * Math.hypot(x1 - x, z1 - z); sonne(PAS, .3, x, 1.4);
      await anime(ms, h => { const u = Math.min(1, h / ms), a = doux(borne(u * 1.15 - .12, 0, 1)); d.x = x + (x1 - x) * a; d.z = z + (z1 - z) * a; d.y = y + (.55 - y) * Math.min(1, u * 2.4) + Math.sin(Math.PI * u) * 1.1; d.r = r + (r1 - r) * doux(borne(u * 1.5 - .2, 0, 1)); d.s = s + (1 - s) * a; d.c = [1, 1, 1]; });
    } else { const { x, y, z, r, inc, c } = d; await anime(90, h => { const u = doux(Math.min(1, h / 90)); d.x = x + (x1 - x) * u; d.z = z + (z1 - z) * u; d.r = r + (r1 - r) * u; d.y = y + (.5 - y) * u; d.inc = inc * (1 - u); d.s = 1; d.c = c.map(a => a + (1 - a) * u); }); }
    if (jeton !== passage) return; const h0 = d.y - FOND_R, t1 = Math.sqrt(2 * h0 / G), v = G * t1 * .17, t2 = t1 + 2 * v / G; let fait = false;
    await anime(t2 * 1000 + 16, h => {
      const a = h / 1000; if (a >= t1 && !fait) { fait = true; d.x = x1; d.z = z1; d.r = r1; sonne(CHOC, 1, x1, .88); sonne(CLAC, .7, x1, .72); vibrer(k ? 16 : 26); cogne(x1, z1, 2.3, .085); poussiere(x1, z1, 1.7, m & 1); }
      d.y = a >= t2 ? FOND_R : a < t1 ? FOND_R + h0 - G * a * a / 2 : FOND_R + v * (a - t1) - G * (a - t1) ** 2 / 2;
    });
    d.vole = false; auRepos(d, m); ombrer();
  }
  /** Arrivé ! La rangée s'allume depuis le pion, qui saute de joie sous les confettis. */
  async function gagner(e, jeton) {
    if (jeton !== passage || !sc || e.t !== 'pas') return; const k = e.j ? 0 : 1, d = pions[k], c = la.p[k], y = Math.floor(c / t), coul = k ? LUI : MOI; if (y !== (k ? 0 : t - 1)) return; // la limite des coups : rien à fêter
    Sons.jouer(e.g === 'moi' ? 'strike' : 'passe'); vibrer(e.g === 'moi' ? [20, 60, 20, 60, 40] : 20); confettis(d.x, d.z, k);
    const vague = anime(900, h => teinter(q => { h = Math.min(h, 1e4); const r = Math.abs(q % t - c % t) + Math.abs(Math.floor(q / t) - y) * 1.6, a = borne((h - r * 62) / 160, 0, 1), loin = Math.floor(q / t) === y ? .8 : .8 * (1 - borne((h - r * 62 - 130) / 260, 0, 1)) * (1 - r / (t * 1.8)); return [coul, a * Math.max(0, loin)]; }));
    for (const [haut, ms] of [[1.15, 380], [.7, 300]]) { await anime(ms, h => { const u = Math.min(1, h / ms); d.y = haut * 4 * u * (1 - u); d.ry = haut > 1 ? Math.PI * 2 * doux(u) : 0; d.e = .16 * Math.sin(Math.PI * u) - .1 * Math.max(0, 1 - u * 7); }); if (jeton !== passage || !sc) return; d.y = d.ry = 0; sonne(PAS, .6, d.x, .95); cogne(d.x, d.z, 1.6, .05); }
    await anime(160, h => { const a = Math.min(h, 160) / 1000; d.e = h === Infinity ? 0 : -.16 * Math.exp(-a * 15) * Math.cos(a * 30); }); await vague;
  }
  function confettis(x, z, k) {
    if (!sc || calme.matches) return; const s = sc, coul = [k ? LUI : MOI, '#f5b53d', '#fff6ec', k ? '#5aa9d6' : '#ff8a5c'], l = Array.from({ length: 70 }, (_, i) => { const a = hasard(0, 7), v = hasard(1, 4.6); s.papiers.setColorAt(i, s.c.set(coul[i % 4])); return { x, y: .9, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: hasard(5, 10), a: hasard(0, 6), b: hasard(0, 6), w: hasard(4, 11), d: hasard(0, 90) }; }); s.papiers.instanceColor.needsUpdate = true; s.papiers.count = 70;
    const e = new T.Euler(), an = { ms: 2100, ok: () => { s.papiers.count = 0; }, f: (h, dt) => { dt /= 1000; l.forEach((c, i) => { if (h > c.d) { const f = Math.exp(-dt * 1.7); c.vx *= f; c.vz *= f; c.vy = Math.max(-2.6, c.vy - 15 * dt); c.x += c.vx * dt; c.z += c.vz * dt; c.y = Math.max(.07, c.y + c.vy * dt); if (c.y > .08) { c.a += c.w * dt; c.b += c.w * .7 * dt; } } s.papiers.setMatrixAt(i, s.m.compose(s.v.set(c.x, c.y, c.z), s.q.setFromEuler(e.set(c.a, c.b, 0)), s.u.setScalar(h < c.d ? .001 : 1 - borne((h - 1700) / 400, 0, 1)))); }); s.papiers.instanceMatrix.needsUpdate = true; } }; s.anims.add(an); reveiller();
  }
  async function joue(e, jeton) { await (e.t === 'pas' ? avancer(e.j ? 0 : 1, e.a, jeton) : murer(e.j ? 0 : 1, e.a, jeton)); if (e.g) await gagner(e, jeton); }

  /** Les coups s'enchaînent dans l'ordre ; les textes changent quand le coup est joué. */
  function maj(q) {
    if (!q || !el) return;
    const neuve = manche !== q.id, n = q.evts.at(-1)?.n ?? 0; sonnera = !!q.tour && (sonnera || !!p && !p.tour); p = q; memoire.clear();
    if (neuve) {
      const avant = manche; manche = q.id; passage++; suite = Promise.resolve(); doigt = null; mienne = 0; const autre = q.t !== t; t = q.t; nb = q.nb;
      if (!avant || !sc) { vu = n; poserTout(q); return finir(q); }
      vu = 0; majFin(el, q); if (main) main = null; const jeton = passage; // la revanche : les murs retournent dans leurs casiers
      if (autre) { la = null; sc.toile.style.visibility = 'hidden'; pret = null; suite = ouvrir().then(() => { if (jeton === passage) poserTout(q); }); } else suite = suite.then(() => vider(q, jeton));
    }
    const jeton = passage; let neufs = q.evts.filter(e => e.n > vu); const mien = !attente && mienne && q.evts.find(e => e.n === mienne);
    if (mien) { mienne = 0; if (mien.g) suite = suite.then(() => gagner(mien, jeton)); }
    if (!attente) { vu = n; mienne = 0; }
    if (neufs.length > 3) neufs = []; // de retour après une absence : on montre le plateau tel qu'il est
    for (const e of neufs) suite = suite.then(() => joue(e, jeton));
    suite = suite.then(() => { if (jeton === passage && p === q) finir(q, true); }).catch(err => { console.error(err); if (jeton === passage && p) { poserTout(p); finir(p); } });
    majEntete(el, q, 'Pion bleu clair');
  }
  async function vider(q, jeton) {
    if (!sc || !la) return; dernier(null); eteindre(); teinter(); const vus = planches.flat().filter(d => d.i < la.m[d.k].length || d.vole), avant = vus.map(d => ({ ...d })), pa = pions.map(d => ({ ...d })); la = { p: [...q.p], m: q.m.map(l => [...l]) };
    const but = vus.map(d => casiers[d.k * nb + nb - 1 - d.i]); if (vus.length) { sonne(CLAC, .5, 0, 1.2); vus.forEach((d, i) => { if (i < 4) setTimeout(() => sonne(PAS, .45, d.x), 330 + i * 70); }); }
    await anime(620, h => { vus.forEach((d, i) => { const a = avant[i], b = but[i], u = doux(borne((h - i * 9) / 430, 0, 1)); d.x = a.x + (b.x - a.x) * u; d.z = a.z + (b.z - a.z) * u; d.y = a.y + (b.y - a.y) * u + Math.sin(Math.PI * u) * 1.3; d.r = a.r + (b.r - a.r) * u; d.s = a.s + (b.s - a.s) * u; d.inc = 0; d.c = [1, 1, 1]; });
      pions.forEach((d, k) => { const a = pa[k], u = doux(borne(h / 520, 0, 1)); d.x = a.x + (cx(q.p[k]) - a.x) * u; d.z = a.z + (cz(q.p[k]) - a.z) * u; d.y = Math.sin(Math.PI * u) * 1.1; d.e = d.ry = 0; }); });
    if (jeton === passage) { pions.forEach(d => { d.y = 0; }); planches.flat().forEach(d => { d.vole = false; }); ranges(); }
  }
  function conseil(q) {
    if (q.fini) { const limite = q.reste <= 0 && !q.p.some((c, k) => Math.floor(c / t) === (k ? 0 : t - 1)); return limite ? (q.fini === 'nul' ? '200 coups, et deux chemins égaux' : '200 coups : le plus court chemin gagne') : q.fini === 'moi' ? 'De l’autre côté, bravo' : 'Son pion est passé'; }
    if (q.reste <= 20) return q.reste === 1 ? 'Dernier coup, puis on compare' : `Plus que ${q.reste} coups, puis on compare`;
    if (!q.tour) return main ? 'Ton mur attend ton tour' : S.present ? 'Réfléchit à son coup' : 'Hors ligne, la partie attend';
    return q.m[0].length < nb ? 'Avance ton pion, ou tire un mur' : 'Plus de murs : avance ton pion';
  }
  function finir(q, son) {
    if (!pareil(q)) poserTout(q); // le serveur a toujours raison
    pret = q; majEntete(el, q, 'Pion bleu clair'); if (q.fini && main) ranger();
    const e = el.querySelector('.etat'); e.classList.toggle('tien', !!q.tour); e.classList.toggle('sien', !q.tour && !q.fini);
    dire1(); dernier(q.evts.at(-1)); if (q.fini) sc && (sc.trace.visible = sc.marque.visible = false); eclairer();
    if (sonnera && son) { sonnera = false; if (!document.hidden) { vibrer(20); Sons.jouer('tour'); } }
    majFin(el, q);
  }
  /** Les textes : l'état en bas, les murs et les cases qu'il reste à chacun, et l'effet du mur que je tiens. */
  function dire1() {
    const q = pret; if (!q || !el) return;
    poserTexte(el.querySelector('.etat b'), q.fini ? 'Manche finie' : q.tour ? 'À toi' : S.autre); poserTexte(el.querySelector('.etat small'), conseil(q));
    const barre = !!main && main.k !== null && !doigt?.porte; el.querySelector('.mu-barre').hidden = !barre || !q.tour; el.querySelector('.mu-texte').hidden = barre && q.tour;
    const r = main && main.k !== null ? refus(main.k) : ''; el.querySelector('[data-poser]').disabled = !!r; const d = restes(q), a = main && main.k !== null && !r ? restes(q, main.k) : d, cache = !q.options.distances;
    [...el.querySelectorAll('.mu-info')].forEach((i, n) => { const k = 1 - n, [m, c] = i.children, reste = nb - q.m[k].length; i.hidden = !sc; poserTexte(m.children[0], String(reste)); poserTexte(m.children[1], reste > 1 ? 'murs' : 'mur'); c.hidden = cache; poserTexte(c.children[0], String(d[k])); poserTexte(c.children[1], d[k] > 1 ? 'cases' : 'case'); poserTexte(c.children[2], a[k] > d[k] ? `+${a[k] - d[k]}` : ''); });
    const mot = el.querySelector('.mu-mot'); if (r && sc) { poserTexte(mot, r); const [x, y] = ecran(mx(main.k), .5, mz(main.k) - (main.k & 1 ? 1 : .3)); const l = mot.offsetWidth / 2 + 8; mot.style.transform = `translate(${borne(x, l, el.clientWidth - l)}px,${Math.max(y, zone.offsetTop + 30)}px) translate(-50%,-100%)`; } mot.classList.toggle('la', !!r && !!sc);
  }

  // --- Mon tour : les cases permises s'éclairent ---
  let permis = [];
  const jouable = () => sc && p && p === pret && p.tour && !attente && !p.fini;
  function eteindre() { permis = []; if (sc) { sc.permis.forEach(g => { g.visible = false; }); sc.cible.visible = false; } }
  function eclairer() {
    if (!sc) return; if (!jouable() || main) return eteindre(); const l = pas(p); if (l.join() === permis.join()) return; permis = l;
    sc.permis.forEach((g, i) => { g.visible = i < l.length; if (g.visible) g.position.set(cx(l[i]), 0, cz(l[i])); }); choisir1(-1); sc.permis.forEach(g => g.scale.set(.5, 1, .5)); anime(200, h => { const u = calage(Math.min(1, h / 200)); sc?.permis.forEach(g => g.scale.set(.5 + .5 * u, 1, .5 + .5 * u)); });
  }
  function choisir1(c) { if (!sc) return; sc.permis.forEach((g, i) => { const oui = g.visible && permis[i] === c; g.children[0].material.opacity = oui ? .85 : .3; g.children[2].visible = !oui; }); sc.cible.visible = c >= 0 && !!doigt?.pion; if (c >= 0) sc.cible.position.set(cx(c), .05, cz(c)); ombrer(); }
  /** La case permise la plus proche, si elle est assez près et que le doigt n'est pas resté sur le pion. */
  function caseSous(x, z, marge = .74) { const [px, pz] = [cx(p.p[0]), cz(p.p[0])]; if (Math.max(Math.abs(x - px), Math.abs(z - pz)) < .42) return -1; let b = -1, m = 9; for (const c of permis) { const d = Math.max(Math.abs(x - cx(c)), Math.abs(z - cz(c))); if (d < m) { m = d; b = c; } } return m < marge ? b : -1; }

  // --- Le mur que je tiens : il suit une consigne (gx, gz), s'accroche à la rainure la plus proche, et attend « Poser » ---
  const dedans = (x, z) => Math.abs(x) < t / 2 + .6 && z > -t / 2 - .9 && z < t / 2 + .12;
  function prendre(o) { const d = planches[0][p.m[0].length]; if (!d || p.m[0].length >= nb) { dire('Tu n’as plus de murs.'); vibrer([12, 40, 12]); return null; } eteindre(); main = { d, o, k: null, gx: d.x, gz: d.z, choisi: false }; sonne(PAS, .35, d.x, 1.35); vibrer(8); suivi(); return main; }
  function viserMur(x, z) {
    const a = main; a.gx = x; a.gz = z; let k = null;
    if (dedans(x, z)) {
      const X = borne(Math.round(x + mi() - .5), 0, t - 2), Y = borne(Math.round(mi() - .5 - z), 0, t - 2); let m = 99;
      for (let i = Math.max(0, X - 1); i <= Math.min(t - 2, X + 1); i++) for (let j = Math.max(0, Y - 1); j <= Math.min(t - 2, Y + 1); j++) { const w = 2 * (j * (t - 1) + i) + a.o, c = Math.hypot(x - mx(w), z - mz(w)) + (refus(w) ? .34 : 0) - (w === a.k ? .13 : 0); if (c < m) { m = c; k = w; } }
    }
    if (k !== a.k) { if (k !== null) { vibrer(VIBRE); sonne(PAS, .13, x, 1.7); } a.k = k; montrer(); } suivi();
  }
  function montrer() {
    dire1(); if (!sc) return; const k = main?.k ?? null, r = k !== null && refus(k); sc.visee.visible = k !== null; if (k !== null) { sc.visee.position.set(mx(k), .009, mz(k)); sc.visee.rotation.y = k & 1 ? Math.PI / 2 : 0; sc.visee.material.color.set(r ? '#ff3b5c' : '#8ff0b4'); sc.visee.material.opacity = r ? .9 : .8; } ombrer();
  }
  function tourner() { const a = main; if (!a) return; a.o ^= 1; if (a.k !== null) a.k ^= 1; vibrer(8); sonne(PAS, .3, a.gx, 1.5); montrer(); suivi(); }
  function suivre(_, dt) { // il rejoint sa place en douceur, à peine au-dessus de la rainure ; un mur refusé reste plus haut, de travers
    const a = main; if (!a) { sc.anims.delete(this); sc.suit = null; return; }
    const d = a.d, r = a.k !== null && !!refus(a.k), vif = 1 - Math.exp(-dt / (a.k === null ? 26 : 38)), X = a.k === null ? a.gx : mx(a.k), Z = a.k === null ? a.gz : mz(a.k), Y = a.k === null ? .9 : r ? .42 : .2, R = a.o ? Math.PI / 2 : 0, C = r ? [.98, .2, .3] : [1, 1, 1], inc = r ? .2 : 0;
    d.x += (X - d.x) * vif; d.z += (Z - d.z) * vif; d.y += (Y - d.y) * vif; d.r += (R - d.r) * vif; d.s += (1 - d.s) * vif; d.inc += (inc - d.inc) * vif; d.c = d.c.map((v, i) => v + (C[i] - v) * Math.min(1, vif * 1.4)); sc.ombre = true;
    if (doigt?.porte && a.k !== null && !a.choisi) { // le doigt s'arrête au milieu d'une rainure dans l'autre sens : le mur s'y couche de lui-même
      const fx = Math.abs(((a.gx + mi()) % 1 + 1) % 1 - .5), fz = Math.abs(((a.gz + mi()) % 1 + 1) % 1 - .5), dx = a.o ? fz : fx, dz = a.o ? fx : fz; doigt.pose = dz > .37 && dx < .2 && performance.now() - doigt.bouge > 60 ? (doigt.pose || 0) + dt : 0;
      if (doigt.pose > 190) { doigt.pose = 0; tourner(); viserMur(a.gx, a.gz); }
    }
    if (!doigt?.porte && Math.abs(X - d.x) + Math.abs(Z - d.z) + Math.abs(Y - d.y) + Math.abs(R - d.r) + Math.abs(inc - d.inc) < .004) { Object.assign(d, { x: X, y: Y, z: Z, r: R, inc, s: 1, c: C }); sc.anims.delete(this); sc.suit = null; }
  }
  function suivi() { if (sc && !sc.suit && main) { sc.suit = { f: suivre }; sc.anims.add(sc.suit); } reveiller(); }
  /** Il retourne dans mon casier. */
  function ranger() {
    const a = main; if (!a) return; main = null; montrer(); const d = a.d, b = casiers[nb - 1 - d.i], o = { ...d }, ms = 200 + 14 * Math.hypot(d.x - b.x, d.z - b.z), jeton = passage; d.vole = true; eclairer();
    anime(ms, h => { if (!d.vole || main?.d === d || jeton !== passage) return; const u = doux(Math.min(1, h / ms)); for (const c of ['x', 'z', 'r', 's']) d[c] = o[c] + (b[c] - o[c]) * u; d.y = o.y + (b.y - o.y) * u + Math.sin(Math.PI * u) * .6; d.inc = o.inc * (1 - u); d.c = o.c.map(c => c + (1 - c) * u); if (h === Infinity) { d.vole = false; sonne(PAS, .4, d.x, 1.1); } });
  }
  function poserMien() {
    const a = main; if (!a || a.k === null || !jouable()) return; if (refus(a.k)) { vibrer([12, 40, 12]); Sons.jouer('refus'); return; }
    main = null; doigt = null; sc.visee.visible = false; envoyer({ t: 'mur', v: a.k });
  }

  // --- Le doigt ---
  // Sur mon pion : je le déplace. Sur une case claire : j'y vais. En partant de mon casier, ou en glissant ailleurs sur le plateau : je tiens un mur, montré au-dessus du doigt.
  function appui(e) {
    if (!sc || e.button || !p || p.fini || p !== pret || e.target.closest('button,a,.reactions,.fin,.entete')) return;
    if (doigt) { if (doigt.porte && main) { main.choisi = true; tourner(); viserMur(main.gx, main.gz); } return; } // un second doigt fait tourner le mur
    const [x, z] = monde(e.clientX, e.clientY); if (z < -sc.demi - 1.5) return;
    doigt = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x, z, ecart: 0, bouge: performance.now() }; try { el.setPointerCapture(e.pointerId); } catch {}
    if (main) { doigt.quoi = 'mur'; doigt.gx = main.k === null ? main.gx : mx(main.k); doigt.gz = main.k === null ? main.gz : mz(main.k); return; }
    if (z > sc.zCasier) { doigt.quoi = 'casier'; return; }
    if (jouable()) { if (Math.hypot(x - cx(p.p[0]), z - cz(p.p[0]) + .12) < .64) { doigt.quoi = 'pion'; eclat(); return; } const c = caseSous(x, z); if (c >= 0) { doigt.quoi = 'case'; doigt.c = c; choisir1(c); vibrer(VIBRE); return; } }
    doigt.quoi = 'plateau';
  }
  const eclat = () => anime(260, h => { const u = h === Infinity ? 0 : Math.sin(Math.PI * h / 260); sc?.permis.forEach(g => g.scale.set(1 + .09 * u, 1, 1 + .09 * u)); });
  function bouge(e) {
    const d = doigt; if (e.pointerId !== d?.id || !sc || !p) return; const dx = e.clientX - d.x0, dy = e.clientY - d.y0, l = Math.hypot(dx, dy); d.ecart = Math.max(d.ecart, l); if (Math.hypot(e.clientX - (d.ax ?? d.x0), e.clientY - (d.ay ?? d.y0)) > 3) { d.bouge = performance.now(); d.ax = e.clientX; d.ay = e.clientY; }
    if (d.quoi === 'pion') {
      if (!d.pion && l < 7) return; if (!jouable()) return lache(e); d.pion = true; const [x, z] = monde(e.clientX, e.clientY), o = pions[0], c = caseSous(cx(p.p[0]) + x - d.x, cz(p.p[0]) + z - d.z, .72); o.bx = cx(p.p[0]) + x - d.x; o.bz = cz(p.p[0]) + z - d.z; if (c !== d.c) { d.c = c; choisir1(c); vibrer(VIBRE); } porter(); return;
    }
    if (d.quoi === 'case') { if (l < sc.px * .85) return; choisir1(-1); d.quoi = 'plateau'; }
    if (!main) {
      if (l < (d.quoi === 'casier' ? 8 : 14)) return;
      if (d.quoi === 'casier' && dy > Math.abs(dx)) return; // vers le bas : rien à prendre
      if (!prendre(d.quoi === 'casier' ? 0 : Math.abs(dy) > Math.abs(dx) ? 1 : 0)) { doigt = null; eclairer(); return; }
      d.decal = d.quoi === 'casier' ? 64 : 52; d.porte = true; dire1();
    }
    if (d.quoi === 'mur') { if (!d.porte && l < 7) return; if (!d.porte) { d.porte = true; dire1(); } const [x, z] = monde(e.clientX, e.clientY); viserMur(d.gx + x - d.x, d.gz + z - d.z); return; } // déjà posé en attente : il suit le doigt, d'où qu'il parte
    const [x, z] = monde(e.clientX, e.clientY - Math.min(d.decal, d.ecart * 1.1)); viserMur(x, z);
  }
  function porter() { // mon pion, soulevé, suit le doigt
    if (!sc || sc.porte) return; const a = sc.porte = { f: (_, dt) => { const d = pions[0], v = 1 - Math.exp(-dt / 30); if (!doigt?.pion) { sc.anims.delete(a); sc.porte = null; return; } d.x += (d.bx - d.x) * v; d.z += (d.bz - d.z) * v; d.y += (.55 - d.y) * v; d.e += (.06 - d.e) * v; sc.ombre = true; } }; sc.anims.add(a); reveiller();
  }
  function reposer() { const d = pions[0], o = { ...d }, c = p.p[0]; anime(200, h => { if (doigt?.pion || la?.p[0] !== c) return; const u = doux(Math.min(1, h / 200)); d.x = o.x + (cx(c) - o.x) * u; d.z = o.z + (cz(c) - o.z) * u; d.y = o.y * (1 - u); d.e = o.e * (1 - u); if (h === Infinity) sonne(PAS, .35, d.x, 1.1); }); }
  function leve(e) {
    const d = doigt; if (e.pointerId !== d?.id) return; doigt = null; if (!sc || !p) return;
    if (d.quoi === 'pion') { choisir1(-1); if (!d.pion) return; if (d.c >= 0 && jouable()) return envoyer({ t: 'pas', v: d.c }); return reposer(); }
    if (d.quoi === 'case') { choisir1(-1); if (jouable() && permis.includes(d.c)) envoyer({ t: 'pas', v: d.c }); return; }
    if (d.porte) { if (!main) return; if (main.k === null) { vibrer(VIBRE); return ranger(); } main.gx = mx(main.k); main.gz = mz(main.k); dire1(); suivi(); return; }
    const [x, z] = [d.x, d.z];
    if (d.quoi === 'mur' && main?.k != null) { // toucher le mur le tourne ; toucher ailleurs l'y envoie
      const k = main.k, a = Math.abs(x - mx(k)), b = Math.abs(z - mz(k)); main.choisi = true; if ((k & 1 ? a : b) < .6 && (k & 1 ? b : a) < 1.2) tourner(); else if (dedans(x, z)) viserMur(x, z); return;
    }
    if (d.quoi === 'casier' && d.ecart < 8) return proposer(); // toucher mes murs : un mur se présente devant l'autre pion
    if (d.quoi === 'plateau' && d.ecart < 14 && jouable()) eclat();
  }
  function proposer() {
    if (!prendre(0)) return; const x = cx(p.p[1]), z = cz(p.p[1]) + .5; let b = null, m = 99;
    for (let k = 0; k < 2 * (t - 1) ** 2; k += 2) if (!refus(k)) { const c = Math.abs(mx(k) - x) + Math.abs(mz(k) - z) * 1.5; if (c < m) { m = c; b = k; } }
    if (b === null) return ranger(); viserMur(mx(b), mz(b));
  }
  function lache(e) { const d = doigt; if (!d || e.pointerId !== d.id) return; doigt = null; if (!sc || !p) return; choisir1(-1); if (d.pion) reposer(); if (d.porte && main) { if (main.k === null) ranger(); else { dire1(); suivi(); } } }
  /** Mon coup part à l'écran sans attendre le serveur. */
  function envoyer(coup) {
    const jeton = passage, { t: quoi, v } = coup; mienne = ++vu; const de = p.p[0]; suite = suite.then(() => quoi === 'pas' ? avancer(0, v, jeton) : murer(0, v, jeton));
    jouer('murs', coup, q => { if (quoi === 'pas') q.p[0] = v; else q.m[0].push(v); q.tour = false; q.reste--; q.evts.push({ n: vu, j: true, t: quoi, a: v, de }); });
  }
  return { monter, maj, demonter, precharger, couleur: () => FOND, get essai() { return { ecran, sc, main, la, pions, planches, casiers, permis, refus, mx, mz, cx, cz, pret }; } };
})();
