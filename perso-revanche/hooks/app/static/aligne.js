'use strict';
// Aligne 4 : une grille debout, en 3D. Une unité du monde vaut une case ; x vers la droite, y vers le haut, z vers le joueur, la table est à y = 0.
// Seul le serveur compte. L'écran joue les coups un par un dans « suite », puis se range sur ce que dit le serveur.
JEUX.aligne = (() => {
  const BAS = 1.5, HAUT = BAS + 6, SURVOL = HAUT + .78, R = .488, G = 62, PENTE = .27, LOIN = 29; // pied de la grille, sommet, hauteur du jeton tenu, rayon, pesanteur, inclinaison et recul de l'œil
  const CLACS = ['aligne-clac-1-102090d1.mp3', 'aligne-clac-2-510f56d2.mp3', 'aligne-clac-3-3cf186d1.mp3', 'aligne-clac-4-589c4be4.mp3'], TABLE = ['aligne-table-1-e311693d.mp3', 'aligne-table-2-56c9cf01.mp3', 'aligne-table-3-f787146b.mp3'], LOQUET = 'aligne-loquet-bfe6c5dc.mp3';
  const { borne, doux } = Plateau, cx = c => c - 3, cy = r => BAS + r + .5, hasard = (a, b) => a + Math.random() * (b - a);
  let el, zone, p, manche, vu, mienne, suite, passage = 0, sc = null, cols = vides(), perdus = [], main = null, tenu = null, repos = 3, relance = 0, prevue = 0, montage = 0, sonnera = false, T;
  function vides() { return Array.from({ length: 7 }, () => []); }
  const precharger = () => { Plateau.charger().catch(() => {}); Sons.preparer([...CLACS, ...TABLE, LOQUET]); };

  function monter(e, partie) {
    el = e; el.classList.add('plat'); manche = null; p = null; suite = Promise.resolve(); cols = vides(); perdus = []; main = tenu = null; repos = 3; mienne = prevue = 0; sonnera = false; passage++;
    const jeton = ++montage; vu = partie.evts.at(-1)?.n ?? 0;
    const but = partie.options.manches || 1, pts = k => `<span class="${k}" role="img">${'<i></i>'.repeat(but)}</span>`;
    el.innerHTML = `${entete()}<div class="zone"><p class="attend">On installe la grille…</p><div class="al-sorties" hidden>${Array.from({ length: 7 }, (_, c) => `<button data-sort="${c}" aria-label="Éjecter ton jeton du bas, colonne ${c + 1}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 5v13M6 12.500l6 6 6-6"/></svg></button>`).join('')}</div></div><div class="etat"><div aria-live="polite"><b></b><small></small></div>${but > 1 ? `<div class="al-pts">${pts('moi')}${pts('autre')}</div>` : ''}</div><p class="bulle autre"></p><p class="bulle moi"></p><p class="banniere"></p>${reactions()}${fin()}`;
    zone = el.querySelector('.zone');
    zone.addEventListener('pointerdown', appui); zone.addEventListener('pointermove', bouge); zone.addEventListener('pointerup', leve); zone.addEventListener('pointercancel', lacheTout); zone.addEventListener('lostpointercapture', lacheTout);
    addEventListener('resize', cadrer); document.addEventListener('visibilitychange', retour); precharger();
    Plateau.charger().then(async t => {
      T = t; if (jeton !== montage) return; await ouvrir(); if (jeton !== montage || !sc || !p) return;
      zone.querySelector('.attend')?.remove(); passage++; suite = Promise.resolve(); poserTout(p); finir(p);
    }).catch(err => { if (jeton !== montage) return; fermer(); console.error(err); const t = zone.querySelector('.attend'); if (t) t.textContent = navigator.onLine ? 'Ce téléphone n’arrive pas à afficher la grille.' : 'Pas de connexion. Reviens dans un instant.'; });
  }
  function demonter() {
    passage++; montage++; clearTimeout(relance); removeEventListener('resize', cadrer); document.removeEventListener('visibilitychange', retour); p = null; main = tenu = null; perdus = []; fermer();
  }
  const retour = () => { if (!document.hidden) reveiller(); };

  // --- La scène ---
  async function ouvrir() {
    fermer();
    const rendu = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }), toile = rendu.domElement, s = { rendu, toile, anims: new Set(), rid: 0, dernier: 0, dpr: Math.min(devicePixelRatio || 1, 2), som: 0, nb: 0, mou: 0 };
    sc = s; rendu.setPixelRatio(s.dpr); rendu.toneMapping = T.NeutralToneMapping; rendu.shadowMap.enabled = true; rendu.shadowMap.type = T.PCFShadowMap; rendu.shadowMap.autoUpdate = false;
    toile.className = 'toile'; toile.setAttribute('aria-hidden', 'true');
    toile.addEventListener('webglcontextlost', e => e.preventDefault()); toile.addEventListener('webglcontextrestored', () => { if (sc === s) ouvrir().then(() => { if (sc && p) { placer(); dessinerMarques(p); } }); });
    const scene = s.scene = new T.Scene(); s.oeil = new T.PerspectiveCamera(30, 1, 12, 100); scene.background = new T.Color(FOND); scene.fog = new T.Fog(FOND, LOIN + 2, LOIN + 17);
    const pm = new T.PMREMGenerator(rendu), piece = new T.RoomEnvironment(); scene.environment = pm.fromScene(piece, .03).texture; scene.environmentIntensity = .5; pm.dispose(); piece.dispose();
    // le soleil vient de derrière, en haut à gauche : la grille découpe ses ronds de lumière sur la table, devant nous
    const soleil = new T.DirectionalLight('#ffe2ba', 3.6), o = soleil.shadow; soleil.position.set(-5.5, 15, -11.5); soleil.target.position.set(.5, 2, 2); soleil.castShadow = true;
    o.mapSize.set(1536, 1536); o.radius = 6; o.bias = -.0006; o.normalBias = .03; Object.assign(o.camera, { left: -7.5, right: 7.5, top: 7.5, bottom: -7.5, near: 4, far: 36 });
    const face = new T.DirectionalLight('#fff3e2', 1.5); face.position.set(-3.5, 9, 14); const lampe = new T.PointLight('#fff4e0', 24, 0, 1.6); lampe.position.set(-2.6, 9.6, 5.2); scene.add(soleil, soleil.target, face, lampe);
    const mat = (color, roughness, x = {}) => new T.MeshStandardMaterial({ color, roughness, ...x }), pose = (g, m, ombre = true) => { const q = new T.Mesh(g, m); q.castShadow = ombre; q.receiveShadow = true; scene.add(q); return q; };
    // la table
    const bois = s.bois = cuireBois(rendu); pose(new T.PlaneGeometry(44, 44).rotateX(-Math.PI / 2), mat('#fff', .5, { map: bois.texture, envMapIntensity: .5 }), false);
    // la grille : deux plaques percées, et les jetons tombent entre les deux
    const bleu = mat('#3e59cc', .3, { envMapIntensity: .8, vertexColors: true }), nuit = mat('#1a2e92', .24), plaque = plaquePercee();
    for (const z of [.21, -.21]) pose(plaque, bleu).position.z = z;
    for (const x of [-3.74, 3.74]) {
      pose(new T.RoundedBoxGeometry(.3, HAUT + .36, .74, 4, .1), nuit).position.set(x, (HAUT + .36) / 2, 0);
      pose(new T.RoundedBoxGeometry(.42, .34, 3.3, 4, .15), nuit).position.set(x, .17, 0);
    }
    pose(new T.BoxGeometry(7.2, .1, .3), nuit).position.y = BAS - .07; // le fond
    // les jetons, tous dans deux dessins groupés
    s.jetons = [jeton3D('#f5512b', true), jeton3D('#f5b53d', false)].map(g => { const m = new T.InstancedMesh(g, mat('#fff', .3, { vertexColors: true, envMapIntensity: .95 }), 100); m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.setColorAt(0, new T.Color(1, 1, 1)); scene.add(m); return m; });
    const disque = new T.CylinderGeometry(R, R, .2, 24).rotateX(Math.PI / 2); s.ombres = new T.InstancedMesh(disque, new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), 200); s.ombres.castShadow = true; s.ombres.frustumCulled = false; s.ombres.count = 1; scene.add(s.ombres); // leurs ombres viennent de disques tout simples, plus légers
    s.fantome = new T.Mesh(s.jetons[0].geometry, mat('#fff', .5, { vertexColors: true, transparent: true, opacity: .42, depthWrite: false })); scene.add(s.fantome);
    const cercle = (r, e, c) => { const m = new T.Mesh(new T.TorusGeometry(r, e, 10, 48), new T.MeshBasicMaterial({ color: c, toneMapped: false })); m.scale.z = .5; scene.add(m); return m; };
    s.der = cercle(.445, .022, '#ffffff'); s.der.position.z = .3;
    const rond = cercle(.452, .05, '#fff3c9'); s.ronds = [rond]; while (s.ronds.length < 21) { const r = rond.clone(); scene.add(r); s.ronds.push(r); } s.ronds.forEach(r => { r.position.z = .3; });
    s.m = new T.Matrix4(); s.v = new T.Vector3(); s.u = new T.Vector3(); s.q = new T.Quaternion(); s.q2 = new T.Quaternion(); s.c = new T.Color(); s.X = new T.Vector3(1, 0, 0); s.Y = new T.Vector3(0, 1, 0); s.Z = new T.Vector3(0, 0, 1); s.rayon = new T.Raycaster();
    el.prepend(toile); cadrer(); s.jetons.forEach(m => { m.count = 1; }); // tout est visible une fois : rien à préparer pendant le jeu
    try { await rendu.compileAsync(scene, s.oeil); } catch {}
    if (sc !== s) return;
    rendu.shadowMap.needsUpdate = true; rendu.render(scene, s.oeil); s.fantome.visible = s.der.visible = false; s.ronds.forEach(r => { r.visible = false; });
  }
  function fermer() {
    const s = sc; if (!s) return; sc = null; cancelAnimationFrame(s.rid); s.anims.forEach(a => a.ok?.()); s.anims.clear();
    s.scene.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); if (o.isInstancedMesh) o.dispose(); o.shadow?.map?.dispose(); });
    s.scene.environment?.dispose(); s.bois.dispose(); s.rendu.dispose(); s.rendu.forceContextLoss(); s.toile.remove();
  }
  const FOND = '#bfd3f7';
  function cuireBois(rendu) {
    const rt = new T.WebGLRenderTarget(2048, 2048, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, depthBuffer: false, colorSpace: T.SRGBColorSpace, anisotropy: 8 });
    const m = new T.ShaderMaterial({ vertexShader: 'varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}', depthTest: false, depthWrite: false, toneMapped: false,
      fragmentShader: `varying vec2 p;${Plateau.BOIS}void main(){vec2 w=(p-.5)*44.;float l=5.2,n=floor(w.x/l+.5),b=abs(fract(w.x/l+.5)-.5)*l;vec3 c=bois(vec3(w.x*.5+n*7.3,n*3.1,w.y*.3+n*11.),vec3(.78,.56,.36),vec3(.52,.32,.17),1.5);c=mix(c,vec3(.72,.49,.29),.42);c*=.94+.12*h1(vec3(n,3.,1.));c*=1.-.45*smoothstep(l*.5-.035,l*.5-.01,b);gl_FragColor=vec4(c,1.);}` });
    const s = new T.Scene(), g = new T.PlaneGeometry(2, 2), o = new T.Mesh(g, m); o.frustumCulled = false; s.add(o); rendu.setRenderTarget(rt); rendu.render(s, new T.Camera()); rendu.setRenderTarget(null); m.dispose(); g.dispose(); return rt;
  }
  /** Une plaque percée de 42 trous ronds, aux bords adoucis. Son dos ne se voit jamais : il n'existe pas. */
  function plaquePercee() {
    const pos = [], nor = [], idx = [], n = 40, e = .07, r = .42, b = .045, l = 3.62, y0 = BAS - .13, y1 = HAUT + .17, pt = (x, y, z, a, c, d) => pos.push(x, y, z) && nor.push(a, c, d) / 3 - 1;
    for (let c = 0; c < 7; c++) for (let k = 0; k < 6; k++) {
      const X = cx(c), Y = cy(k); let avant;
      for (let i = 0; i <= n; i++) {
        const a = i / n * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), m = .5 / Math.max(Math.abs(x), Math.abs(y)), q = [pt(X + x * m, Y + y * m, e, 0, 0, 1)];
        for (let u = 0; u <= 3; u++) { const w = u / 3 * Math.PI / 2, s = Math.sin(w), t = Math.cos(w); q.push(pt(X + x * (r + b - s * b), Y + y * (r + b - s * b), e - b + t * b, -x * s, -y * s, t)); }
        q.push(pt(X + x * r, Y + y * r, -e, -x, -y, 0));
        if (avant) for (let u = 0; u < q.length - 1; u++) idx.push(q[u], avant[u + 1], avant[u], q[u], q[u + 1], avant[u + 1]);
        avant = q;
      }
    }
    const tour = Plateau.arrondi(2 * l, y1 - y0, .3, 10), M = (y0 + y1) / 2; let avant; // le pourtour
    for (let i = 0; i <= tour.length; i++) {
      const [x, y, a, c] = tour[i % tour.length], q = [pt(borne(x, -3.5, 3.5), borne(M - y, BAS, HAUT), e, 0, 0, 1)];
      for (let u = 0; u <= 3; u++) { const w = u / 3 * Math.PI / 2, s = Math.sin(w), t = Math.cos(w); q.push(pt(x - a * (b - s * b), M - y + c * (b - s * b), e - b + t * b, a * s, -c * s, t)); }
      q.push(pt(x, M - y, -e, a, -c, 0)); if (avant) for (let u = 0; u < q.length - 1; u++) idx.push(q[u], avant[u + 1], avant[u], q[u], q[u + 1], avant[u + 1]); avant = q;
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    const ton = new Float32Array(pos.length); for (let i = 0; i < pos.length; i += 3) ton.fill(.74 + .3 * (pos[i + 1] - y0) / (y1 - y0) - .018 * pos[i], i, i + 3); g.setAttribute('color', new T.BufferAttribute(ton, 3)); return g; // un peu plus clair en haut, du côté de la fenêtre
  }
  /** Un jeton et son motif en relief : une étoile pour moi, un anneau pour l'autre. On les reconnaît donc aussi sans la couleur. */
  function jeton3D(couleur, etoile) {
    const e = .105, f = .07, v = (...l) => l.map(([x, y]) => new T.Vector2(x, y)), teinte = new T.Color(couleur);
    const corps = new T.LatheGeometry(v([.0001, -f], [.345, -f], [.365, -e + .006], [.385, -e], [.445, -e], [.472, -e + .012], [R, -e + .035], [R, e - .035], [.472, e - .012], [.445, e], [.385, e], [.365, e - .006], [.345, f], [.0001, f]), 44).rotateX(Math.PI / 2);
    const dessus = [];
    if (etoile) { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .125 : .275; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } const g = new T.ExtrudeGeometry(s, { depth: .02, bevelEnabled: true, bevelThickness: .02, bevelSize: .02, bevelOffset: -.008, bevelSegments: 2 }); g.translate(0, 0, f - .005); dessus.push(g); }
    else dessus.push(new T.LatheGeometry(v([.27, 0], [.255, .03], [.235, .038], [.165, .038], [.145, .03], [.13, 0]), 40).rotateX(Math.PI / 2).translate(0, 0, f - .002));
    dessus.push(dessus[0].clone().rotateY(Math.PI));
    const peindre = (g, fonce) => { g = g.index ? g.toNonIndexed() : g; const q = g.attributes.position, c = new Float32Array(q.count * 3); for (let i = 0; i < q.count; i++) { const k = fonce(Math.hypot(q.getX(i), q.getY(i))); c.set([teinte.r * k, teinte.g * k, teinte.b * k], i * 3); } g.setAttribute('color', new T.BufferAttribute(c, 3)); g.deleteAttribute('uv'); return g; };
    return T.BufferGeometryUtils.mergeGeometries([peindre(corps, r => r < .35 ? .62 : 1), ...dessus.map(g => peindre(g, () => 1.08))]);
  }

  /** Le cadre : la grille tient toujours entière entre l'en-tête et le texte du bas. L'œil ne bouge jamais ensuite. */
  function cadrer() {
    if (!sc) return; const W = el.clientWidth, H = el.clientHeight; if (!W || !H) return;
    const z = zone.offsetTop, h = zone.clientHeight, u = Math.min((W - 14) / 8.06, h / 9.35, 66), y = z + h / 2 + (1.15 - .95) / 2 * u, mil = BAS + 3, o = sc.oeil;
    sc.rendu.setPixelRatio(sc.dpr); sc.rendu.setSize(W, H);
    o.position.set(0, mil + Math.sin(PENTE) * LOIN, Math.cos(PENTE) * LOIN); o.lookAt(0, mil, 0); o.fov = 2 * Math.atan(H / 2 / u / LOIN) * 180 / Math.PI; o.aspect = W / H; o.setViewOffset(W, H, 0, H / 2 - y, W, H); o.updateMatrixWorld();
    const s = zone.querySelector('.al-sorties'), a = ecran(-3, BAS - .1, .3), b = ecran(3, BAS - .1, .3); el.style.setProperty('--al-ban', `${Math.max(z + 24, ecran(0, SURVOL, 0)[1])}px`); s.style.cssText = `left:${a[0] - (b[0] - a[0]) / 12}px;width:${(b[0] - a[0]) / 6 * 7}px;top:${a[1] - z}px`;
    ombrer();
  }
  function ecran(x, y, z) { const v = sc.v.set(x, y, z).project(sc.oeil); return [(v.x + 1) / 2 * el.clientWidth, (1 - v.y) / 2 * el.clientHeight]; }
  function monde(e) { const r = el.getBoundingClientRect(), k = sc.rayon; k.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2 }, sc.oeil); const o = k.ray.origin, d = k.ray.direction, t = -o.z / d.z; return [o.x + d.x * t, o.y + d.y * t]; }

  // --- Le temps : on ne redessine que si quelque chose bouge ---
  function boucle(t) {
    const s = sc; if (!s) return; s.rid = -1; const dt = borne(t - s.dernier, 1, 50), vrai = t - s.dernier; s.dernier = t;
    for (const a of s.anims) { a.d ??= t; const k = t - a.d; a.f(k, dt); if (a.ms !== undefined && k >= a.ms) { s.anims.delete(a); a.ok?.(); } }
    if (sc !== s) return;
    placer(); if (s.ombre) { s.rendu.shadowMap.needsUpdate = true; s.ombre = false; }
    s.rendu.render(s.scene, s.oeil);
    if (s.anims.size && vrai > 4 && vrai < 120) { s.som += vrai; if (++s.nb >= 40) { const m = s.som / s.nb; s.som = s.nb = 0; s.mou = m > 20 ? s.mou + 1 : 0; if (s.mou > 1 && s.dpr > 1) { s.dpr = Math.max(1, s.dpr - .25); s.mou = 0; cadrer(); } } } // téléphone à la peine : moins de points
    s.rid = s.anims.size || s.ombre ? requestAnimationFrame(boucle) : 0;
  }
  function reveiller() { if (sc && !sc.rid) { sc.dernier = performance.now() - 16; sc.rid = requestAnimationFrame(boucle); } }
  const ombrer = () => { if (sc) { sc.ombre = true; reveiller(); } };
  /** f reçoit le temps écoulé, en millisecondes ; elle est toujours appelée une dernière fois à la fin. */
  const anime = (ms, f) => new Promise(ok => { if (!sc) { f(ms, 16); return ok(); } if (calme.matches) ms = Math.min(ms, 60); sc.anims.add({ ms, f: (k, dt) => { f(k >= ms ? Infinity : k, dt); sc.ombre = true; }, ok }); reveiller(); });
  const attendre = ms => anime(ms, () => {});

  function placer() {
    const nb = [0, 0]; let tous = 0;
    const un = d => { if (d.cache) return; const k = d.m ? 0 : 1, i = nb[k]++, { m, v, u, q, q2 } = sc; if (i >= 100) return;
      if (d.cap !== undefined) q.setFromAxisAngle(sc.Y, d.cap).multiply(q2.setFromAxisAngle(sc.X, d.penche || 0)).multiply(q2.setFromAxisAngle(sc.Z, d.rz)); else q.setFromAxisAngle(sc.Z, d.rz);
      sc.jetons[k].setMatrixAt(i, m.compose(v.set(d.x, d.y, d.z || 0), q, u.setScalar(d.s ?? 1))); sc.ombres.setMatrixAt(tous++, m); const l = d.lum ?? 1; sc.jetons[k].setColorAt(i, sc.c.setRGB(l, l, l)); };
    for (const c of cols) c.forEach(un); perdus.forEach(un); if (main) un(main); sc.ombres.count = tous; sc.ombres.instanceMatrix.needsUpdate = true;
    sc.jetons.forEach((m, k) => { m.count = Math.min(nb[k], 100); m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; });
  }
  const neuf = (m, c, r) => ({ m, x: cx(c), y: cy(r), rz: ((c * 7 + r * 5) % 9 - 4) * .07 });

  /** Range la grille d'un coup, telle que le serveur la voit. */
  function poserTout(q) { perdus = perdus.filter(d => d.cap !== undefined); cols = q.g.map((s, c) => [...s].map((x, r) => neuf(x === '0', c, r))); dessinerMarques(q); ombrer(); }
  function dessinerMarques(q) {
    if (!sc) return; const l = q?.ligne, der = !l && q?.der;
    sc.der.visible = !!der; if (der) sc.der.position.set(cx(der[0]), cy(der[1]), .3);
    sc.ronds.forEach((r, i) => { r.visible = !!l && i < l.length; if (r.visible) { r.position.set(cx(l[i] / 6 | 0), cy(l[i] % 6), .3); r.scale.set(1, 1, .5); } });
    cols.forEach((c, x) => c.forEach((d, r) => { d.lum = l ? l.includes(x * 6 + r) ? 1.12 : .42 : 1; })); ombrer();
  }

  // --- Les coups ---
  const sonne = (liste, v, x = 0, vitesse = 1) => Plateau.bruit(liste, v, vitesse, x / 7);
  /** Un jeton tombe de y0 à y1, tape, rebondit un peu, et se pose. */
  async function choir(d, y1, x, moi) {
    const y0 = d.y, t1 = Math.sqrt(2 * Math.max(0, y0 - y1) / G), v1 = G * t1, e = .3, bonds = [v1 * e, v1 * e * e * 1.1].filter(v => v > 1.2), rz0 = d.rz, tour = hasard(-1, 1) * .9;
    const debuts = [t1]; bonds.forEach(v => debuts.push(debuts.at(-1) + 2 * v / G)); const total = debuts.at(-1); let fait = 0; const dessous = cols[x].filter(q => q !== d && q.y < y1);
    await anime(total * 1000 + 30, k => {
      const t = k / 1000; d.x = cx(x);
      while (fait < debuts.length && t >= debuts[fait]) { const f = (fait ? bonds[fait - 1] : v1) / 28; sonne(CLACS, borne(f * .95, .06, .95), d.x, .94 + y1 * .018 + fait * .03); if (!fait) { vibrer(moi ? 14 : 9); d.choc = t1; } fait++; }
      if (t >= total) d.y = y1; else if (t < t1) d.y = y0 - G * t * t / 2; else { const i = debuts.findLastIndex(a => t >= a), s = t - debuts[i]; d.y = y1 + bonds[i] * s - G * s * s / 2; }
      d.rz = rz0 + tour * Math.min(t, t1) + (t > t1 ? tour * .25 * (1 - Math.exp(-(Math.min(t, total) - t1) * 14)) : 0);
      const s = (t - t1) * 1000; dessous.forEach((q, r) => { q.y = cy(r) + (s > 0 && s < 130 ? Math.sin(s / 130 * Math.PI) * .012 * v1 / 20 * (r + 1) : 0); }); // la pile encaisse
    });
  }
  async function poser(c, moi, jeton) {
    if (jeton !== passage) return; const r = cols[c].length; if (r > 5) return;
    let d = main?.m === moi ? main : null; main = null; if (sc) { sc.fantome.visible = false; sc.der.visible = false; }
    if (!d) { d = { m: moi, x: 0, y: SURVOL, rz: 0 }; if (moi) d.x = cx(c); }
    perdus.push(d); const x0 = d.x, y0 = d.y, rz = d.rz, loin = Math.abs(cx(c) - x0), ms = loin < .02 && Math.abs(y0 - SURVOL) < .05 ? 0 : moi ? 40 + loin * 26 : 130 + loin * 75;
    if (ms) await anime(ms, k => { const u = doux(Math.min(1, k / ms)); d.x = x0 + (cx(c) - x0) * u; d.y = y0 + (SURVOL - y0) * u; d.rz = rz * (1 - u); d.s = 1; });
    if (jeton !== passage) return; d.s = 1; if (moi) repos = c; perdus = perdus.filter(q => q !== d); cols[c].push(d);
    await choir(d, cy(r), c, moi); if (jeton !== passage) return;
    if (sc) { sc.der.visible = true; sc.der.position.set(cx(c), cy(r), .3); ombrer(); }
  }
  /** Un jeton sort par le bas et s'en va en roulant sur la table. */
  function roulerDehors(d, retard = 0) {
    const s = Math.abs(d.x) < .4 ? (Math.random() < .5 ? -1 : 1) : Math.sign(d.x), angle = hasard(.55, 1.15), fuite = hasard(7.5, 11.5), phase = hasard(0, 6); let vy = 0, v = 0, touche = 0, age = 0; perdus.push(d); d.cap = 0; d.z = 0;
    if (!sc || calme.matches) { perdus = perdus.filter(q => q !== d); return; }
    const a = { f: (k, dt) => {
      dt /= 1000; if (k < retard) return; sc.ombre = true;
      vy -= G * dt; d.y += vy * dt; const sol = R + .002;
      if (d.y < sol) { d.y = sol; if (vy < -4) sonne(TABLE, borne(-vy / 30, .1, .7), d.x); vy = vy < -4 ? -vy * .3 : 0; touche ||= 1; }
      if (touche) { age += dt; const u = Math.min(1, age / .28); v += (fuite * u - v) * Math.min(1, dt * 9); d.cap = -s * angle * doux(u); d.penche = Math.sin(age * 9 + phase) * .1 * u; d.x += s * v * Math.cos(angle * u) * dt; d.z += v * Math.sin(angle * Math.max(u, .5)) * dt; d.rz -= s * v * dt / R; }
      if (age > 2.5 || Math.abs(d.x) > 8 || d.z > 11.5) { perdus = perdus.filter(q => q !== d); sc.anims.delete(a); }
    } };
    sc.anims.add(a); reveiller();
  }
  async function sortir(c, moi, jeton) {
    if (jeton !== passage || !cols[c].length) return; main = null; if (sc) { sc.fantome.visible = false; sc.der.visible = false; }
    sonne([LOQUET], .6, cx(c)); if (moi) vibrer(12); await attendre(moi ? 40 : 160); if (jeton !== passage) return;
    const [d, ...reste] = cols[c]; cols[c] = reste; roulerDehors(d); await attendre(130); if (jeton !== passage) return;
    const y0 = reste.map(q => q.y), t1 = Math.sqrt(2 / G), v = G * t1 * .22, t2 = t1 + 2 * v / G; let fait = false; // la colonne descend d'un cran, d'un bloc
    if (reste.length) await anime(t2 * 1000 + 20, k => { const t = k / 1000; if (t >= t1 && !fait) { fait = true; sonne(CLACS, .75, cx(c), .9); vibrer(moi ? 12 : 8); } reste.forEach((q, r) => { q.y = t >= t2 ? cy(r) : t < t1 ? y0[r] - G * t * t / 2 : cy(r) + v * (t - t1) - G * (t - t1) ** 2 / 2; }); });
    if (jeton === passage) await attendre(120);
  }
  /** La grille s'ouvre par le bas, et tout tombe. On peut déjà jouer pendant que les derniers jetons roulent. */
  async function vider(jeton) {
    if (jeton !== passage) return; main = null; perdus = perdus.filter(d => d.cap !== undefined); dessinerMarques(null); if (sc) sc.fantome.visible = false; if (!cols.some(c => c.length)) return;
    sonne([LOQUET], .9); vibrer(15); const l = cols; cols = vides(); l.forEach((c, x) => c.forEach((d, r) => { d.lum = 1; roulerDehors(d, Math.abs(x - 3) * 55 + r * 12); }));
    await attendre(780);
  }
  /** Les quatre jetons s'allument l'un après l'autre, et les autres s'effacent. */
  async function gagner(e, jeton) {
    if (jeton !== passage || !e.l) return; if (sc) sc.der.visible = false; main = null;
    await attendre(160);
    for (const [i, k] of e.l.entries()) {
      if (jeton !== passage || !sc) return; const r = sc.ronds[i], d = cols[k / 6 | 0][k % 6]; if (!r || !d) break;
      r.visible = true; r.position.set(cx(k / 6 | 0), cy(k % 6), .3); sonneLigne(i, e.g === 'moi'); vibrer(12);
      anime(260, t => { const u = Math.min(1, t / 260), f = 1 - (1 - u) ** 3; r.scale.set(1.35 - .35 * f, 1.35 - .35 * f, .5); d.lum = 1 + .55 * Math.sin(Math.PI * Math.min(1, u)) + .12 * u; }); await attendre(150);
    }
    const pales = cols.flatMap((c, x) => c.filter((_, r) => !e.l.includes(x * 6 + r))); await anime(320, t => { const u = Math.min(1, t / 320); pales.forEach(d => { d.lum = 1 - .58 * u; }); });
  }
  const sonneLigne = (i, moi) => { const c = Sons.contexte(); if (!c || Sons.muet || c.state !== 'running' || document.hidden) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.type = 'sine'; o.frequency.value = (moi ? [523, 659, 784, 1047] : [392, 370, 330, 294])[Math.min(i, 3)]; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.22, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + .42); o.connect(g); g.connect(Sons.sortie()); o.start(t); o.stop(t + .45); };

  async function joue(e, jeton) {
    if (e.t === 'suite') return vider(jeton);
    await (e.t === 'pose' ? poser(e.c, e.j, jeton) : sortir(e.c, e.j, jeton)); if (e.g) await gagner(e, jeton);
  }
  /** Les coups s'enchaînent dans l'ordre ; les textes changent quand le jeton est posé. */
  function maj(q) {
    if (!q || !el) return;
    const neuve = manche !== q.id, n = q.evts.at(-1)?.n ?? 0; sonnera = !!q.tour && (sonnera || !!p && !p.tour); p = q;
    if (neuve) {
      const avant = manche; manche = q.id; passage++; suite = Promise.resolve(); tenu = null; mienne = 0; clearTimeout(relance); prevue = 0;
      if (!avant || !sc) { vu = n; poserTout(q); return finir(q); }
      vu = 0; majFin(el, q); const jeton = passage; suite = suite.then(() => vider(jeton)); // la revanche : on vide la grille
    }
    const jeton = passage; let neufs = q.evts.filter(e => e.n > vu); const mien = mienne && q.evts.find(e => e.n === mienne);
    if (mien) { mienne = 0; if (mien.g) suite = suite.then(() => gagner(mien, jeton)); }
    if (!attente) { vu = n; mienne = 0; }
    if (neufs.length > 3) neufs = []; // de retour après une absence : on montre la grille telle qu'elle est
    for (const e of neufs) suite = suite.then(() => joue(e, jeton));
    suite = suite.then(() => { if (jeton === passage && p === q) finir(q, true); }).catch(err => { console.error(err); if (jeton === passage && p) { poserTout(p); finir(p); } });
    majEntete(el, q, sous(q));
  }
  const sous = q => (q.options.manches || 1) > 1 ? `Petite manche ${q.mini}` : 'Jetons jaunes';
  const pareil = q => cols.every((c, x) => c.length === q.g[x].length && c.every((d, r) => d.m === (q.g[x][r] === '0')));
  function conseil(q) {
    if (q.fini) return q.fini === 'nul' ? 'Personne n’en aligne quatre' : q.fini === 'moi' ? 'Quatre à la suite, bravo' : 'Quatre jaunes à la suite';
    if (q.pause) return 'La suite arrive…';
    if (!q.tour) return S.present ? 'Choisit une colonne' : 'Hors ligne, la partie attend';
    if (!q.options.ejecter || !q.g.some(c => c[0] === '0')) return 'Glisse sur la grille, puis lâche';
    return q.g.every(c => c.length > 5) ? 'Grille pleine : éjecte un jeton' : 'Lâche un jeton, ou éjectes-en un';
  }
  function finir(q, son) {
    if (!pareil(q)) poserTout(q); else dessinerMarques(q); // le serveur a toujours raison
    majEntete(el, q, sous(q));
    const t = el.querySelector('.etat'); t.classList.toggle('tien', !!q.tour); t.classList.toggle('sien', !q.tour && !q.fini && !q.pause);
    poserTexte(t.querySelector('b'), q.fini ? 'Manche finie' : q.pause ? (q.pause === 'moi' ? 'Gagné !' : q.pause === 'nul' ? 'Égalité' : 'Perdu…') : q.tour ? 'À toi' : S.autre); poserTexte(t.querySelector('small'), conseil(q));
    t.querySelectorAll('.al-pts span').forEach((s, k) => { s.setAttribute('aria-label', `${k ? S.autre : 'Toi'} : ${q.pts[k]}`); [...s.children].forEach((i, n) => { const oui = n < q.pts[k]; if (oui && !i.classList.contains('la') && son && !calme.matches) i.animate([{ scale: 2 }, { scale: 1 }], 450); i.classList.toggle('la', oui); }); });
    const s = zone.querySelector('.al-sorties'); s.hidden = !q.options.ejecter; [...s.children].forEach((b, c) => { const oui = !!q.tour && q.g[c][0] === '0'; b.disabled = !oui; });
    if (q.fini || q.pause) { main = null; tenu = null; } else if (main?.m !== q.tour) prendre(q.tour);
    if (q.tour && tenu?.des === Infinity) tenu.des = performance.now() + 250; // le doigt attendait déjà : pas de lâcher par surprise
    viser(); suivi();
    if (sonnera && son) { sonnera = false; if (!document.hidden) { vibrer(20); Sons.jouer('tour'); } }
    if (q.pause && prevue !== q.mini) { prevue = q.mini; enchainer(q); if (son) banniere(q.pause === 'nul' ? 'Égalité, on recommence' : q.pause === 'moi' ? 'Un point pour toi !' : `Un point pour ${S.autre}`); if (son) Sons.jouer(q.pause === 'moi' ? 'rejoue' : 'passe'); }
    if (!q.pause) { prevue = 0; clearTimeout(relance); }
    majFin(el, q);
  }
  /** La petite manche suivante part toute seule, le temps de regarder la ligne. Le premier téléphone qui la demande suffit. */
  function enchainer(q, ms = 3000) {
    clearTimeout(relance);
    relance = setTimeout(() => { if (!p?.pause || p.id !== q.id || p.mini !== q.mini) return; if (attente) return enchainer(q, 400); jouer('aligne', { t: 'suite', k: q.mini }); enchainer(q, 3000); }, ms);
  }

  // --- Le jeton au-dessus de la grille : le mien suit mon doigt, celui de l'autre attend ---
  function prendre(moi) {
    const d = main = { m: !!moi, x: moi ? cx(repos) : 0, y: SURVOL + .9, rz: 0, s: .3, vx: 0 }; if (moi && tenu?.c >= 0) d.x = tenu.x;
    anime(240, t => { if (main !== d) return; const u = Math.min(1, t / 240), f = 1 - (1 - u) ** 3; d.y = SURVOL + .9 * (1 - f); d.s = .3 + .7 * f; });
  }
  const tenable = () => sc && p?.tour && !attente && !p.fini;
  function suivre(k, dt) { // un ressort : le jeton glisse vers sa colonne et penche dans l'élan
    const d = main, s = dt / 1000; if (!d?.m || !p) { sc.anims.delete(this); sc.suit = null; return; }
    const but = tenu?.c >= 0 ? cx(tenu.c) + borne(tenu.x - cx(tenu.c), -.5, .5) * .22 : cx(repos); d.vx ||= 0;
    for (let i = 0; i < 4; i++) { d.vx += ((but - d.x) * 620 - d.vx * 44) * s / 4; d.x += d.vx * s / 4; }
    const inc = borne(-d.vx * .022, -.4, .4); d.rz += (inc - d.rz) * Math.min(1, s * 18); sc.ombre = true;
    if (!tenu && Math.abs(but - d.x) < .003 && Math.abs(d.vx) < .02 && Math.abs(d.rz) < .003) { d.x = but; d.rz = d.vx = 0; sc.anims.delete(this); sc.suit = null; }
  }
  function suivi() { if (sc && !sc.suit && main?.m) { sc.suit = { f: suivre }; sc.anims.add(sc.suit); } reveiller(); }
  /** L'ombre du jeton, là où il va se poser. */
  function viser() {
    if (!sc) return; const c = tenu?.c ?? -1, r = c >= 0 && tenable() ? p.g[c].length : 6, f = sc.fantome; f.visible = r < 6; if (f.visible) f.position.set(cx(c), cy(r), 0); ombrer();
  }
  function colonne(e) { const [x, y] = monde(e); return [Math.abs(x) > 4.35 || y > HAUT + 2.6 || y < BAS - .75 ? -1 : borne(Math.round(x), -3, 3) + 3, x]; }
  function appui(e) {
    if (!sc || tenu || e.button) return; const b = e.target.closest('[data-sort]');
    if (b) { const c = +b.dataset.sort; if (b.disabled || !tenable()) return; tenu = { id: e.pointerId, sort: c, b, c: -1, oui: true }; b.classList.add('pris'); vibrer(5); entrouvrir(c, true); }
    else { if (!p || p.fini || p.pause) return; const [c, x] = colonne(e); if (c < 0) return; tenu = { id: e.pointerId, c, x, des: p.tour ? 0 : Infinity }; vibrer(4); viser(); suivi(); }
    try { zone.setPointerCapture(e.pointerId); } catch {}
  }
  function bouge(e) {
    if (e.pointerId !== tenu?.id || !sc) return;
    if (tenu.b) { const r = tenu.b.getBoundingClientRect(), oui = e.clientX > r.left - 16 && e.clientX < r.right + 16 && e.clientY > r.top - 24 && e.clientY < r.bottom + 30; if (oui !== tenu.oui) { tenu.oui = oui; tenu.b.classList.toggle('pris', oui); entrouvrir(tenu.sort, oui); } return; }
    const [c, x] = colonne(e); tenu.x = x; if (c !== tenu.c) { tenu.c = c; vibrer(c < 0 ? 2 : 5); viser(); } suivi();
  }
  /** Le jeton du bas descend un peu sous le doigt, pour montrer lequel va sortir. */
  function entrouvrir(c, oui) { const d = cols[c][0]; if (!d) return; const y0 = d.y, y1 = cy(0) - (oui ? .2 : 0); d.vise = y1; anime(110, t => { if (d.vise === y1 && cols[c][0] === d) d.y = y0 + (y1 - y0) * doux(Math.min(1, t / 110)); }); }
  function leve(e) {
    const t = tenu; if (e.pointerId !== t?.id) return;
    if (t.b) { tenu = null; t.b.classList.remove('pris'); if (!t.oui) return; if (!tenable()) return entrouvrir(t.sort, false); return envoyer({ t: 'sort', c: t.sort }); }
    const [c] = colonne(e); tenu = null; viser(); suivi(); if (c < 0 || !tenable() || performance.now() < t.des) return;
    if (p.g[c].length > 5) { Sons.jouer('refus'); vibrer([12, 40, 12]); dire('Cette colonne est pleine.'); return; }
    envoyer({ t: 'pose', c });
  }
  function lacheTout(e) { const t = tenu; if (!t || e.pointerId !== t.id) return; tenu = null; if (t.b) { t.b.classList.remove('pris'); entrouvrir(t.sort, false); } viser(); suivi(); }
  /** Mon coup part à l'écran sans attendre le serveur, qui dira s'il gagne. */
  function envoyer(coup) {
    const jeton = passage, { t, c } = coup; if (t === 'pose') repos = c; mienne = ++vu;
    suite = suite.then(() => t === 'pose' ? poser(c, true, jeton) : sortir(c, true, jeton));
    jouer('aligne', coup, q => { q.g[c] = t === 'pose' ? q.g[c] + '0' : q.g[c].slice(1); q.der = t === 'pose' ? [c, q.g[c].length - 1] : null; q.tour = false; });
  }
  return { monter, maj, demonter, precharger, couleur: () => FOND, get essai() { return { cols, ecran, sc, main, perdus }; } };
})();
