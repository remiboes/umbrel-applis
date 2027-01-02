'use strict';
// Billard. La physique est à part, tout en haut ; ensuite la table en 3D, puis les gestes et le déroulement.
JEUX.billard = (() => {
  // --- Physique ---
  // Unités : largeur du tapis = 1, secondes. Axes : x à droite, y vers le bas de l'écran, z vers le sol.
  // Le calcul n'utilise que + - * / et la racine carrée : deux téléphones trouvent exactement le même résultat.
  const R = .036, G = 12.35, GLISSE = .2 * G, ROULE = .14, PIVOT = 11, VMAX = 10, TIC = 1 / 240, PAR_IMAGE = 2;
  const COIN = .108, FLANC = .083, FOND = .05;      // où s'arrêtent les bandes près des poches, et leur épaisseur
  const POCHES = [[-.022, -.022, .078], [1.022, -.022, .078], [-.047, 1, .06], [1.047, 1, .06], [-.022, 2.022, .078], [1.022, 2.022, .078]];
  // Chaque bande : une entrée de poche, le nez, une entrée de poche. Mâchoires à 142° aux coins et 104° au milieu.
  const BANDES = (() => {
    const c = COIN - FOND * 1.28, f = 1 - FLANC + FOND * .2493, h = [[c, -FOND], [COIN, 0], [1 - COIN, 0], [1 - c, -FOND]], g = [[-FOND, c], [0, COIN], [0, 1 - FLANC], [-FOND, f]];
    const bas = l => l.map(([x, y]) => [x, 2 - y]), droite = l => l.map(([x, y]) => [1 - x, y]);
    return [h, bas(h), g, bas(g), droite(g), droite(bas(g))];
  })();
  const MURS = BANDES.flatMap(b => [[b[1], b[2]], [b[0], b[1]], [b[2], b[3]]].map(([a, z]) => { const ex = z[0] - a[0], ey = z[1] - a[1]; return [a[0], a[1], ex, ey, 1 / (ex * ex + ey * ey)]; }));

  /** jet : [dx, dy, vitesse, côté, hauteur]. Les deux derniers disent où la queue touche la blanche, en rayons, du point de vue du tireur. */
  function simuler(billes, [dx, dy, v, cote = 0, haut = 0]) {
    const n = Math.sqrt(dx * dx + dy * dy) || 1, K = 5 / (2 * R); dx /= n; dy /= n;
    const b = []; billes.forEach((p, k) => { if (p) b.push({ k, x: p[0], y: p[1], vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, va: false, out: false }); });
    const bl = b.find(p => p.k === 0), N = b.length;
    bl.vx = dx * v; bl.vy = dy * v; bl.wx = K * haut * v * dy; bl.wy = -K * haut * v * dx; bl.wz = -K * cote * v; bl.va = true;
    const images = [], chocs = [], chutes = []; let premiere = null, tic = 0;
    const photo = () => { const f = new Float32Array(N * 5); for (let i = 0; i < N; i++) { const p = b[i], j = i * 5; f[j] = p.out ? NaN : p.x; f[j + 1] = p.y; f[j + 2] = p.wx; f[j + 3] = p.wy; f[j + 4] = p.wz; } images.push(f); };
    photo();
    for (let bouge = true; bouge && tic < 240 * 30; tic++) {
      let m = 0; for (const p of b) if (p.va) m = Math.max(m, p.vx * p.vx + p.vy * p.vy);
      const sous = Math.min(24, Math.max(1, Math.ceil(Math.sqrt(m) * TIC / .0016))), d = TIC / sous; // jamais plus de 5 % d'un rayon à la fois
      for (let s = 0; s < sous; s++) {
        for (const p of b) if (p.va) avancer(p, d);
        for (let tour = 0, encore = true; encore && tour < 6; tour++) {
          encore = false;
          for (let g = 1; g < N; g++) { const p = b[g]; if (p.out) continue; for (let h = 0; h < g; h++) { const o = b[h]; if (!o.out && (p.va || o.va) && heurter(o, p, d)) encore = true; } }
        }
        for (const p of b) if (p.va) rebondir(p);
      }
      bouge = b.some(p => p.va);
      if (tic % PAR_IMAGE === PAR_IMAGE - 1 || !bouge) photo();
    }

    function avancer(p, d) {
      const x = p.vx, y = p.vy, ux = x + p.wy * R, uy = y - p.wx * R, u = Math.sqrt(ux * ux + uy * uy), a = GLISSE * d;
      if (u > 3.5 * a) { // la boule glisse : le tapis freine le point de contact
        const ax = -ux / u * a, ay = -uy / u * a; p.vx += ax; p.vy += ay; p.wx -= K * ay; p.wy += K * ax;
      } else { // elle roule
        if (u) { p.vx -= ux * 2 / 7; p.vy -= uy * 2 / 7; }
        const w = Math.sqrt(p.vx * p.vx + p.vy * p.vy), f = w > ROULE * d ? 1 - ROULE * d / w : 0;
        p.vx *= f; p.vy *= f; p.wx = p.vy / R; p.wy = -p.vx / R;
        if (!f && !(p.wz > 2 || p.wz < -2)) { p.va = false; p.wz = 0; return; }
      }
      const z = PIVOT * (p.vx || p.vy ? 1 : 4) * d; p.wz = p.wz > z ? p.wz - z : p.wz < -z ? p.wz + z : 0;
      p.x += (x + p.vx) / 2 * d; p.y += (y + p.vy) / 2 * d;
    }

    function heurter(o, p, d) {
      let ex = p.x - o.x, ey = p.y - o.y; const d2 = ex * ex + ey * ey;
      if (d2 >= 4 * R * R || !d2) return false;
      const rx = p.vx - o.vx, ry = p.vy - o.vy, er = ex * rx + ey * ry;
      let t = 0;
      if (er < 0) { const rr = rx * rx + ry * ry; t = (er + Math.sqrt(er * er - rr * (d2 - 4 * R * R))) / rr; if (t > 2 * d) t = 0; } // on remonte à l'instant exact du contact
      if (t) { o.x -= o.vx * t; o.y -= o.vy * t; p.x -= p.vx * t; p.y -= p.vy * t; ex = p.x - o.x; ey = p.y - o.y; }
      const q = Math.sqrt(ex * ex + ey * ey), nx = ex / q, ny = ey / q;
      if (!t) { const c = (2 * R - q) / 2 + 1e-9; o.x -= nx * c; o.y -= ny * c; p.x += nx * c; p.y += ny * c; }
      const w = -(rx * nx + ry * ny); if (w <= 1e-9) return false;
      if (premiere === null) premiere = p.k || o.k;
      if (w > .02) chocs.push([tic, 'bille', w]);
      if (serres(o, p)) return true;
      const jn = .98 * w; // restitution de 0,96
      // Le frottement entre les deux boules : il dévie un peu la boule visée et lui passe un peu d'effet.
      const sx = o.wx + p.wx, sy = o.wy + p.wy, sz = o.wz + p.wz, l = -rx * -ny + -ry * nx - sz * -R;
      const uz = R * (sx * ny - sy * nx), u = Math.sqrt(l * l + uz * uz);
      let jl = 0, jz = 0;
      if (u > 1e-9) { const j = Math.min((.006 + .05 / (1 + 1.1 * u)) * jn, u / 7) / u; jl = j * l; jz = j * uz; }
      const tx = -ny, ty = nx;
      o.vx -= jn * nx + jl * tx; o.vy -= jn * ny + jl * ty; p.vx += jn * nx + jl * tx; p.vy += jn * ny + jl * ty;
      // n × (jl t + jz z) = (ny jz, -nx jz, jl)
      for (const c of [o, p]) { c.wx -= K * ny * jz; c.wy += K * nx * jz; c.wz -= K * jl; }
      if (t) { o.x += o.vx * t; o.y += o.vy * t; p.x += p.vx * t; p.y += p.vy * t; }
      o.va = p.va = true;
      return true;
    }

    /** Un choc dans un paquet de boules qui se touchent : elles s'écrasent toutes un peu en même temps (loi de Hertz), et l'élan se partage comme en vrai. */
    function serres(o, p) {
      const pres = (c, e) => { const x = c.x - e.x, y = c.y - e.y; return x * x + y * y < (2 * R + .0012) * (2 * R + .0012); };
      if (!b.some(c => c !== o && c !== p && !c.out && (pres(c, o) || pres(c, p)))) return false;
      const l = [o, p]; for (let i = 0; i < l.length; i++) for (const c of b) if (!c.out && !l.includes(c) && pres(c, l[i])) l.push(c);
      const couples = []; for (let i = 1; i < l.length; i++) for (let j = 0; j < i; j++) { const x = l[i].x - l[j].x, y = l[i].y - l[j].y; if (x * x + y * y < 9 * R * R) couples.push([l[i], l[j]]); }
      const elan = () => l.reduce((t, c) => t + c.vx * c.vx + c.vy * c.vy, 0), avant = elan(), h = .000015;
      for (let i = 0, vide = 0; i < 900 && vide < 25; i++) {
        let n = 0;
        for (const [c, e] of couples) {
          if (c.out || e.out) continue;
          const x = c.x - e.x, y = c.y - e.y, q2 = x * x + y * y; if (q2 >= 4 * R * R) continue;
          const q = Math.sqrt(q2), m = 2 * R - q, nx = x / q, ny = y / q, f = 2.8e8 * m * Math.sqrt(m) * ((c.vx - e.vx) * nx + (c.vy - e.vy) * ny < 0 ? 1 : .92) * h;
          c.vx += f * nx; c.vy += f * ny; e.vx -= f * nx; e.vy -= f * ny; n++;
        }
        for (const c of l) if (!c.out) { c.x += c.vx * h; c.y += c.vy * h; if (i % 20 === 19) rebondir(c); }
        vide = n ? 0 : vide + 1;
      }
      const t = elan(), f = t > avant ? Math.sqrt(avant / t) * (1 - 1e-12) : 1;
      for (const c of l) { c.vx *= f; c.vy *= f; if (!c.out && (c.vx || c.vy)) c.va = true; }
      return true;
    }

    function rebondir(p) {
      if (p.x > R && p.x < 1 - R && p.y > R && p.y < 2 - R) return;
      for (let i = 0; i < 6; i++) {
        const [px, py, pr] = POCHES[i], ex = p.x - px, ey = p.y - py;
        if (ex * ex + ey * ey < pr * pr || i === 5 && (p.x < -FOND || p.x > 1 + FOND || p.y < -FOND || p.y > 2 + FOND)) {
          p.out = true; p.va = false; chutes.push({ k: p.k, tic, x: p.x, y: p.y, vx: p.vx, vy: p.vy, w: [p.wx, p.wy, p.wz], poche: i }); chocs.push([tic, 'poche', Math.sqrt(p.vx * p.vx + p.vy * p.vy)]); return;
        }
      }
      for (const [ax, ay, ex, ey, inv] of MURS) {
        const t = Math.min(1, Math.max(0, ((p.x - ax) * ex + (p.y - ay) * ey) * inv)), qx = p.x - ax - ex * t, qy = p.y - ay - ey * t, q2 = qx * qx + qy * qy;
        if (q2 >= R * R || !q2) continue;
        const q = Math.sqrt(q2), nx = qx / q, ny = qy / q, vn = p.vx * nx + p.vy * ny;
        p.x += nx * (R - q); p.y += ny * (R - q);
        if (vn >= 0) continue;
        // Le nez de la bande touche la boule au-dessus de son centre (S) : il mange une partie du roulement et prend l'effet de côté.
        const w = -vn, C = .963, S = .27, jn = (1 + Math.max(.65, .9 - .022 * w)) * w, tx = -ny, ty = nx;
        const wt = p.wx * tx + p.wy * ty, wn = p.wx * nx + p.wy * ny, l = p.vx * tx + p.vy * ty - R * (C * p.wz - S * wn), h = R * wt, u = Math.sqrt(l * l + h * h);
        p.vx += jn * nx; p.vy += jn * ny;
        if (u > 1e-9) {
          const j = Math.min(.17 * jn, u * 2 / 7) / u, jl = j * l, jh = j * h;
          p.vx -= jl * tx; p.vy -= jl * ty;
          p.wz += K * C * jl; p.wx -= K * (S * jl * nx + jh * tx); p.wy -= K * (S * jl * ny + jh * ty);
        }
        if (w > .04) chocs.push([tic, 'bande', w]);
      }
    }
    const net = z => Math.round(z * 1e6) / 1e6, fin = Array(16).fill(null);
    for (const p of b) if (!p.out) fin[p.k] = [net(p.x), net(p.y)];
    return { images, chocs, chutes, entrees: chutes.map(c => c.k), premiere, fin, ids: b.map(p => p.k), duree: tic * TIC };
  }
  // --- Fin de la physique ---

  // --- La table en 3D. La caméra est à la verticale : ce qu'on vise à l'écran est exactement ce que calcule la physique. ---
  const TEINTE = ['#fff6e6', '#f7b92c', '#2447d8', '#d8231c', '#6b32c4', '#ff7f1f', '#0c6b3c', '#861a3a', '#17181c'];
  const BOIS = .12, HAUT = .052, OEIL = 3.3; // largeur des bandes en bois comprises, hauteur du bois, hauteur de la caméra
  const teinte = k => TEINTE[k > 8 ? k - 8 : k];
  const LIB = '/lib/three-0.188.0.js';
  let T = null, charge = null;
  const charger = () => charge ??= Promise.all([import(LIB), document.fonts?.load('800 60px SG').catch(() => {})]).then(([m]) => { T = m; }, e => { charge = null; throw e; });
  const toileDe = (l, h, f) => { const c = document.createElement('canvas'); c.width = l; c.height = h; f(c.getContext('2d'), l, h); return c; };
  let graine = 1; const alea = () => (graine = (graine * 16807) % 2147483647) / 2147483647; // toujours le même bois et le même tapis

  function texte(c, repete) { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; if (repete) t.wrapS = t.wrapT = T.RepeatWrapping; return t; }

  /** La peau d'une boule, calculée point par point pour que le numéro et la rayure ne soient pas déformés. */
  function peau(k) {
    const L = 512, H = 256, D = 128, rvb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), fond = rvb(k > 8 ? TEINTE[0] : teinte(k)), bande = rvb(teinte(k)), point = rvb('#f5512b');
    const num = k && toileDe(D, D, x => { x.fillStyle = '#fff'; x.fillRect(0, 0, D, D); x.fillStyle = '#161616'; x.font = `800 ${k > 9 ? 84 : 100}px SG,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(k, D / 2, D / 2 + 6); if (k === 6 || k === 9) x.fillRect(D / 2 - 20, 104, 40, 7); }).getContext('2d').getImageData(0, 0, D, D).data;
    return toileDe(L, H, x => {
      const im = x.createImageData(L, H), d = im.data, RN = .57;
      for (let j = 0, i = 0; j < H; j++) { const t = (j + .5) / H * Math.PI, y = Math.cos(t), s = Math.sin(t); for (let l = 0; l < L; l++, i += 4) {
        const f = (l + .5) / L * 2 * Math.PI, X = -Math.cos(f) * s, Z = Math.sin(f) * s; let c = fond;
        if (!k) { if (Math.max(Math.abs(X), Math.abs(y), Math.abs(Z)) > .972) c = point; } // six points : on voit tourner la blanche
        else {
          if (k > 8 && Math.abs(y) < .6) c = bande;
          const r = Math.sqrt(X * X + y * y);
          if (r < RN) { const u = ((Z > 0 ? X : -X) / RN / 2 + .5) * D - .5, v = (.5 - y / RN / 2) * D - .5, a = Math.max(0, Math.floor(u)), b = Math.max(0, Math.floor(v)), e = u - a, h = v - b, n = (i, j) => num[(Math.min(D - 1, j) * D + Math.min(D - 1, i)) * 4], g = (n(a, b) * (1 - e) + n(a + 1, b) * e) * (1 - h) + (n(a, b + 1) * (1 - e) + n(a + 1, b + 1) * e) * h; c = [g, g * .985, g * .945]; }
        }
        d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
      } }
      x.putImageData(im, 0, 0);
    });
  }
  const tapis = () => toileDe(1024, 2048, (x, L, H) => {
    graine = 7; const l = 1 + 2 * BOIS, h = 2 + 2 * BOIS, X = v => (v + BOIS) / l * L, Y = v => (v + BOIS) / h * H;
    const g = x.createRadialGradient(X(.5), Y(1), 60, X(.5), Y(1), H * .62); g.addColorStop(0, '#22a67f'); g.addColorStop(.5, '#1a9270'); g.addColorStop(1, '#0c6a4e'); x.fillStyle = g; x.fillRect(0, 0, L, H);
    x.lineWidth = 1; for (let i = 0; i < 26000; i++) { const a = alea() * L, b = alea() * H; x.strokeStyle = alea() < .5 ? '#0a4a3814' : '#8ff0cf12'; x.beginPath(); x.moveTo(a, b); x.lineTo(a + alea() * 10 - 5, b + 4 + alea() * 9); x.stroke(); }
    x.strokeStyle = '#e8fff42e'; x.lineWidth = 3; x.beginPath(); x.moveTo(X(0), Y(1.5)); x.lineTo(X(1), Y(1.5)); x.stroke();
    x.fillStyle = '#e8fff44d'; for (const y of [.52, 1.5]) { x.beginPath(); x.arc(X(.5), Y(y), 7, 0, 7); x.fill(); }
    for (const [a, b, c, d] of [[0, 0, 1, 0], [0, 2, 0, -1], [0, 0, 0, 1], [1, 0, -1, 0]]) { // l'ombre au pied des bandes
      const vert = a === 0 && c === 0, e = .05; let q;
      if (c) { q = x.createLinearGradient(X(a), 0, X(a + c * e), 0); } else { q = x.createLinearGradient(0, Y(b), 0, Y(b + d * e)); }
      q.addColorStop(0, '#04322499'); q.addColorStop(1, '#04322400'); x.fillStyle = q;
      if (c) x.fillRect(X(a === 0 ? -BOIS : 1 - e), 0, X(e) - X(-BOIS), H); else x.fillRect(0, Y(b === 0 ? -BOIS : 2 - e), L, Y(e) - Y(-BOIS));
    }
  });
  const bois = () => toileDe(256, 1024, (x, L, H) => {
    graine = 11; x.fillStyle = '#8a3d1c'; x.fillRect(0, 0, L, H);
    for (let i = 0; i < 420; i++) {
      const a = alea() * L, w = .5 + alea() * 3.5, s = alea() * 6.28, o = 2 + alea() * 5; x.strokeStyle = `rgba(${alea() < .6 ? '52,16,6' : '214,120,62'},${.05 + alea() * .17})`; x.lineWidth = w; x.beginPath();
      for (let y = 0; y <= H; y += 64) x.lineTo(a + Math.sin(y / H * 6.2832 + s) * o, y); x.stroke();
    }
    for (let i = 0; i < 500; i++) { x.fillStyle = '#2b0c0433'; x.fillRect(alea() * L, alea() * H, 1, 8 + alea() * 22); }
  });

  function batir(toile) {
    const r = new T.WebGLRenderer({ canvas: toile, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = T.NoToneMapping;
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .5, 8); cam.up.set(0, 0, -1);
    scene.background = new T.Color('#0c5341');
    const mat = (c, rug, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: rug, metalness: 0, ...o });
    const brillant = (...a) => { const m = mat(...a); m.envMap = cible.texture; brillants.push(m); return m; };
    const poser = (g, m, y = 0, ombre = 3) => { const o = new T.Mesh(g, m); o.position.y = y; o.castShadow = !!(ombre & 1); o.receiveShadow = !!(ombre & 2); scene.add(o); return o; };
    const forme = pts => { const s = new T.Shape(); pts.forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); s.closePath(); return s; };
    // Une forme dessinée à plat devient une pièce dont le dessus arrive à la hauteur h.
    const piece = (s, h, ep, b, m, debord = 0) => { const g = new T.ExtrudeGeometry(s, { depth: ep, bevelThickness: b, bevelSize: b, bevelOffset: debord - b, bevelSegments: 3, curveSegments: 40 }); g.rotateX(Math.PI / 2); return poser(g, m, h - b); };

    // Le reflet dans les boules : une pièce sombre, trois lampes au-dessus de la table, et le vert du tapis dessous.
    const env = new T.Scene(), lum = (c, f) => new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(f), side: T.DoubleSide });
    const salle = new T.Mesh(new T.SphereGeometry(10, 24, 16), new T.MeshBasicMaterial({ side: T.BackSide, map: texte(toileDe(4, 64, (x, l, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#5a6a66'); g.addColorStop(.48, '#31443f'); g.addColorStop(.53, '#157055'); g.addColorStop(1, '#1b9a76'); x.fillStyle = g; x.fillRect(0, 0, l, h); })) })); env.add(salle);
    for (const z of [-5.2, -2.2, .8]) { const l = new T.Mesh(new T.PlaneGeometry(2.6, 2.4), lum('#fff3dc', 24)); l.position.set(-6, 2.9, z * 1.1); l.lookAt(0, 0, 0); env.add(l); }
    const gros = new T.Mesh(new T.PlaneGeometry(9, 9), lum('#dff3ff', .9)); gros.position.set(3, 7, 3); gros.lookAt(0, 0, 0); env.add(gros);
    let cible; const reflets = () => { const g = new T.PMREMGenerator(r); cible?.dispose(); cible = g.fromScene(env, .015); scene.environment = cible.texture; brillants.forEach(m => { m.envMap = cible.texture; }); g.dispose(); };
    const brillants = []; reflets(); scene.environmentIntensity = .48;

    scene.add(new T.HemisphereLight('#fff6e8', '#2a6b55', .5));
    const sol = new T.DirectionalLight('#fff1d8', 1.35); sol.position.set(-.35, 4, .1); sol.target.position.set(.5, 0, 1); scene.add(sol, sol.target); sol.castShadow = true;
    Object.assign(sol.shadow.camera, { left: -1.25, right: 1.25, top: .85, bottom: -.85, near: 2, far: 6 }); sol.shadow.camera.up.set(1, 0, 0); sol.shadow.mapSize.set(2048, 1280); sol.shadow.radius = 2.5; sol.shadow.bias = -.0004; sol.shadow.normalBias = .003;

    // Le sol, sous la table
    const gs = new T.PlaneGeometry(8, 8); gs.rotateX(-Math.PI / 2);
    poser(gs, new T.MeshLambertMaterial({ map: texte(toileDe(256, 256, (x, l) => { const g = x.createRadialGradient(l / 2, l / 2, 20, l / 2, l / 2, 70); g.addColorStop(0, '#157058'); g.addColorStop(1, '#0f5644'); x.fillStyle = g; x.fillRect(0, 0, l, l); })) }), -.16, 2).position.set(.5, -.16, 1);

    // Le tapis, percé aux poches
    const s = forme([[-BOIS + .002, -BOIS + .002], [1 + BOIS - .002, -BOIS + .002], [1 + BOIS - .002, 2 + BOIS - .002], [-BOIS + .002, 2 + BOIS - .002]]);
    for (const [x, y, q] of POCHES) { const t = new T.Path(); t.absarc(x, y, q, 0, Math.PI * 2, true); s.holes.push(t); }
    const gt = new T.ShapeGeometry(s, 48); gt.rotateX(Math.PI / 2); { const i = gt.index.array; for (let n = 0; n < i.length; n += 3) { const a = i[n]; i[n] = i[n + 1]; i[n + 1] = a; } const P = gt.attributes.position, U = gt.attributes.uv, N = gt.attributes.normal; for (let n = 0; n < P.count; n++) { U.setXY(n, (P.getX(n) + BOIS) / (1 + 2 * BOIS), 1 - (P.getZ(n) + BOIS) / (2 + 2 * BOIS)); N.setXYZ(n, 0, 1, 0); } }
    poser(gt, new T.MeshLambertMaterial({ color: '#eef4f1', map: texte(tapis()) }), 0, 2);

    // Les bandes de caoutchouc, le bois, les coins en cuir
    const mb = mat('#1a9572', .95, { envMapIntensity: .15 }), tb = texte(bois(), true); tb.repeat.set(1 / .16, 1 / 1.1);
    const mw = mat('#ffffff', .48, { map: tb, envMapIntensity: .55 }), mc = mat('#1d1512', .55, { envMapIntensity: .4 }), mo = brillant('#e9b04a', .28, { metalness: .85, envMapIntensity: 1.6 });
    for (const b of BANDES) piece(forme(b[0][1] < b[1][1] || b[0][0] < b[1][0] ? b : b), .047, .02, .005, mb);
    const F = FOND, B = BOIS, a = .062, planche = (x0, y0, x1, y1, couche) => { const o = piece(forme([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]), HAUT, .1, .007, mw); if (couche) { const U = o.geometry.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getY(i), U.getX(i)); } };
    planche(a, -B, 1 - a, -F, true); planche(a, 2 + F, 1 - a, 2 + B, true);
    for (const [x0, x1] of [[-B, -F], [1 + F, 1 + B]]) { planche(x0, a, x1, 1 - .098); planche(x0, 1.098, x1, 2 - a); }
    const miroir = (g, x, y) => { if (x) g.scale(-1, 1, 1).translate(1, 0, 0); if (y) g.scale(1, 1, -1).translate(0, 0, 2); if (x !== y) { const p = g.toNonIndexed ? (g.index ? g.toNonIndexed() : g) : g; for (const n of ['position', 'normal', 'uv']) { const A = p.attributes[n], k = A.itemSize, v = A.array; for (let i = 0; i < v.length; i += 3 * k) for (let j = 0; j < k; j++) { const t = v[i + j]; v[i + j] = v[i + k + j]; v[i + k + j] = t; } } return p; } return g; };
    const coin = () => { const [cx, cy, q0] = POCHES[0], q = q0 + .001, e = Math.sqrt(q * q - (cx + F) ** 2), A = Math.atan2(-F - cy, e), c = new T.Shape(), rc = .07; c.moveTo(a, -B); c.lineTo(a, -F); c.lineTo(cx + e, -F); c.absarc(cx, cy, q, A, Math.PI / 2 - A, true); c.lineTo(-F, a); c.lineTo(-B, a); c.lineTo(-B, -B + rc); c.absarc(-B + rc, -B + rc, rc, Math.PI, Math.PI * 1.5, false); c.closePath(); return c; };
    const milieu = () => { const [cx, cy, q0] = POCHES[2], q = q0 + .001, e = Math.sqrt(q * q - (cx + F) ** 2), A = Math.atan2(e, -F - cx), c = new T.Shape(); c.moveTo(-F, 1 - .098); c.lineTo(-F, cy - e); c.absarc(cx, cy, q, -A, A, true); c.lineTo(-F, 1.098); c.lineTo(-B - .006, 1.098); c.lineTo(-B - .006, 1 - .098); c.closePath(); return c; };
    for (const [f, lx, ly] of [[coin, 1, 1], [milieu, 1, 0]]) for (let x = 0; x <= lx; x++) for (let y = 0; y <= ly; y++) { const o = piece(f(), HAUT + .004, .1, .007, mc); o.geometry = miroir(o.geometry, x, y); }

    // Les poches : un puits de cuir, et un anneau doré au bord
    const puits = new T.MeshBasicMaterial({ side: T.BackSide, map: texte(toileDe(4, 64, (x, l, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#5b3a28'); g.addColorStop(.3, '#2e1b12'); g.addColorStop(1, '#0a0504'); x.fillStyle = g; x.fillRect(0, 0, l, h); })) }), nuit = new T.MeshBasicMaterial({ color: '#070403' });
    for (const [x, y, q] of POCHES) {
      poser(new T.CylinderGeometry(q, q * .92, .15, 40, 1, true), puits, 0, 0).position.set(x, -.075, y);
      const f = new T.CircleGeometry(q, 32); f.rotateX(-Math.PI / 2); poser(f, nuit, 0, 0).position.set(x, -.149, y);
      const e = new T.TorusGeometry(q, .0035, 8, 48); e.rotateX(Math.PI / 2); poser(e, mat('#0e5c45', .9, { envMapIntensity: .2 }), 0, 0).position.set(x, -.003, y);
    }
    // Les mouches de nacre, pour viser les bandes
    const gm = new T.CircleGeometry(.0085, 4); gm.rotateX(-Math.PI / 2); const gl = gm.clone(), nacre = mat('#fff3d6', .25, { emissive: '#4a4234' }), m = (B + F) / 2; gm.scale(.8, 1, 1.5); gl.scale(1.5, 1, .8);
    for (const k of [.25, .5, .75]) { for (const y of [-m, 2 + m]) poser(gm, nacre, 0, 0).position.set(k, HAUT + .0008, y); for (const x of [-m, 1 + m]) for (const y of [k, 1 + k]) if (y !== 1) poser(gl, nacre, 0, 0).position.set(x, HAUT + .0008, y); }

    // Les boules et leur ombre de contact
    const go = new T.SphereGeometry(R, 40, 28), gc = new T.PlaneGeometry(3.1 * R, 3.1 * R); gc.rotateX(-Math.PI / 2);
    const mt = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: texte(toileDe(128, 128, (x, l) => { const g = x.createRadialGradient(64, 64, 10, 64, 64, 63); g.addColorStop(0, '#02231aee'); g.addColorStop(.45, '#02231ab0'); g.addColorStop(.72, '#02231a40'); g.addColorStop(1, '#02231a00'); x.fillStyle = g; x.fillRect(0, 0, l, l); })) });
    const boules = Array.from({ length: 16 }, (_, k) => { const o = poser(go, brillant('#ffffff', .07, { map: texte(peau(k)), envMapIntensity: 1 }), R, 3), t = poser(gc, mt, 0, 0); t.renderOrder = 1; o.tache = t; orienter(o, k); return o; });

    // La queue : le procédé est à l'origine, le manche part vers le haut
    const queue = new T.Group(); let h = 0;
    for (const [l, r0, r1, m] of [[.012, .0068, .0078, mat('#4f86e8', .9)], [.026, .0078, .0082, mat('#fff6e6', .35)], [.86, .0082, .0135, brillant('#e2ae68', .3, { envMapIntensity: .7 })], [.012, .0145, .0145, mo], [.3, .0138, .0162, mat('#2e0f08', .22)], [.01, .0168, .0168, mo], [.06, .0165, .0168, mat('#f5512b', .35)], [.01, .0172, .0172, mo], [.3, .0168, .0178, mat('#1b1513', .6)], [.14, .0178, .0185, mat('#2e0f08', .22)], [.02, .0182, .0165, mat('#111111', .8)]]) { const c = new T.Mesh(new T.CylinderGeometry(r1, r0, l, 20), m); c.position.y = h + l / 2; c.castShadow = true; queue.add(c); h += l; }
    queue.visible = false; scene.add(queue);
    const Y1 = new T.Vector3(0, 1, 0), dv = new T.Vector3();

    toile.addEventListener('webglcontextlost', e => e.preventDefault());
    toile.addEventListener('webglcontextrestored', () => { if (monde) { reflets(); rendre(); } });
    const rendre = () => r.render(scene, cam);
    let finesse = 1, place = [1, 1];
    return {
      boules, queue, rendre,
      alleger() { if (finesse > .6) { finesse *= .8; r.setPixelRatio(r.getPixelRatio() * .8); r.setSize(...place); } },
      taille(L, H, u, ox, oy) {
        place = [L, H]; r.setPixelRatio(Math.min(L * H > 260000 ? 2 : 2.5, Math.max(1, devicePixelRatio || 1)) * finesse); r.setSize(L, H);
        const cx = (L / 2 - ox) / u, cy = (H / 2 - oy) / u; cam.aspect = L / H; cam.fov = Math.atan(H / 2 / u / (OEIL - R)) * 360 / Math.PI; cam.position.set(cx, OEIL, cy); cam.lookAt(cx, 0, cy); cam.updateProjectionMatrix();
      },
      placer(k, b) { const o = boules[k]; o.visible = o.tache.visible = !!b; if (b) { o.position.set(b[0], R, b[1]); o.tache.position.set(b[0], .0012, b[1]); o.material.color.setScalar(1); } },
      tourner(o, x, y, z, dt) { const w = Math.sqrt(x * x + y * y + z * z); if (w > .01) { const s = Math.sin(w * dt / 2) / w; QT.set(x * s, -z * s, y * s, Math.cos(w * dt / 2)); o.quaternion.premultiply(QT).normalize(); } },
      poserQueue(x, y, [dx, dy], recul, cote, haut, leve = 0) {
        const a = R * Math.sqrt(1 - cote * cote - haut * haut) + .004 + recul; queue.visible = true;
        queue.position.set(x - dx * a - dy * cote * R, R + haut * R + leve, y - dy * a + dx * cote * R); queue.quaternion.setFromUnitVectors(Y1, dv.set(-dx, .065 + leve * .2, -dy).normalize());
      },
      liberer() { scene.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.dispose(); } }); env.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); cible?.dispose(); sol.shadow.map?.dispose(); r.dispose(); r.forceContextLoss(); },
    };
  }
  let QT = null;
  /** Au départ, les numéros regardent le plafond, un peu de travers. */
  function orienter(o, k) { QT ??= new T.Quaternion(); o.quaternion.setFromEuler(new T.Euler(-Math.PI / 2 + ((k * 7) % 5 - 2) * .09, ((k * 3) % 7 - 3) * .07, ((k * 5) % 9 - 4) * .13)); }

  // --- Le jeu ---
  let el, zone, vueT, calque, cx, W, H, u = 1, ox = 0, oy = 0, monde = null, pret = null, montage = 0;
  let p, manche, vu, suite, passage = 0, anime = false, vise = null, blanche = null, geste = null, force = 0, effet = [0, 0], demande = 0, pivote = 0, tirage = '';
  const DT = TIC * PAR_IMAGE, pause = ms => new Promise(f => setTimeout(f, ms));
  const X = x => ox + x * u, Y = y => oy + y * u, unit = (x, y) => { const n = Math.hypot(x, y) || 1; return [x / n, y / n]; };
  const net = v => Math.round(v * 1e6) / 1e6, genre = k => k < 8 ? 'p' : 'r';
  const legale = (q, k) => { const g = q.groupes[0]; if (q.casse) return true; if (!g) return k !== 8; return q.billes.some((b, i) => b && i && i !== 8 && genre(i) === g) ? k !== 8 && genre(k) === g : k === 8; };
  const libre = (x, y) => x >= R && x <= 1 - R && y >= R && y <= 2 - R && p.billes.every((b, k) => !k || !b || Math.hypot(b[0] - x, b[1] - y) >= 2 * R + 1e-5);

  function taille() {
    if (!el) return;
    const E = el.getBoundingClientRect(), z = zone.getBoundingClientRect(), l = z.width, h = z.height, C = 54, M = 46, t = 2 * BOIS;
    W = E.width; H = E.height;
    const large = Math.min((l - C - 4) / (1 + t), (h - M - 4) / (2 + t)), haut = Math.min((l - C - M - 2) / (1 + t), (h - 4) / (2 + t)), couchee = large >= haut * .98;
    u = Math.max(40, couchee ? large : haut);
    const gauche = couchee ? 2 : M, libreX = l - C - gauche - u * (1 + t), libreY = h - (couchee ? M : 0) - u * (2 + t);
    const x0 = gauche + libreX / 2, y0 = Math.max(0, libreY / 2), x1 = x0 + u * (1 + t), y1 = y0 + u * (2 + t);
    ox = z.left - E.left + x0 + BOIS * u; oy = z.top - E.top + y0 + BOIS * u;
    const m = el.querySelector('.molette'), j = el.querySelector('.puissance'), b = el.querySelector('.effet-b'), pos = (o, x, y, w, k) => Object.assign(o.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: k + 'px' });
    m.classList.toggle('debout', !couchee);
    if (couchee) pos(m, x0 + 8, y1 + 5, x1 - x0 - 16, M - 8); else pos(m, Math.max(2, x0 - M + 2), y0 + (y1 - y0) * .2, M - 8, (y1 - y0) * .6);
    const xc = Math.min(l - C, x1 + 5); pos(b, xc, y1 - 52, 48, 52); const hj = Math.min(360, y1 - y0 - 74); pos(j, xc + 2, y1 - 66 - hj, 44, hj);
    const d = Math.min(3, devicePixelRatio || 1); calque.width = W * d; calque.height = H * d; calque.style.width = W + 'px'; calque.style.height = H + 'px'; cx = calque.getContext('2d'); cx.setTransform(d, 0, 0, d, 0, 0);
    monde?.taille(W, H, u, ox, oy);
  }

  // --- La visée, dessinée par-dessus la table ---
  const mur = (x, y) => { let d = 9; for (const [ax, ay, ex, ey, inv] of MURS) { const t = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) * inv)); d = Math.min(d, Math.hypot(x - ax - ex * t, y - ay - ey * t)); } return d; };
  const poche = (x, y) => POCHES.some(([a, b, r]) => Math.hypot(x - a, y - b) < r);
  /** Ce que touche une boule lancée en ligne droite : une boule (k), une bande ou une poche. */
  function premierChoc([bx, by], [dx, dy], billes, sauf = 0) {
    let t = 9, k = null;
    billes.forEach((b, i) => { if (i === sauf || !i || !b) return; const ex = b[0] - bx, ey = b[1] - by, l = ex * dx + ey * dy, h2 = ex * ex + ey * ey - l * l; if (l > 0 && h2 < 4 * R * R) { const q = Math.max(0, l - Math.sqrt(4 * R * R - h2)); if (q < t) { t = q; k = i; } } });
    let s = 0; for (let i = 0; i < 200 && s < t; i++) { const x = bx + dx * s, y = by + dy * s; if (poche(x, y)) return { t: s, k: null, trou: true, x, y }; const d = mur(x, y) - R; if (d < 2e-4 && (i || d < -1e-3 || mur(x + dx * .002, y + dy * .002) - R < d)) return { t: s, k: null, x, y }; s += Math.max(d, 3e-4); }
    return { t, k, x: bx + dx * t, y: by + dy * t };
  }
  function trait(x0, y0, x1, y1, l, c, tirets) { cx.lineCap = 'round'; cx.setLineDash(tirets || []); cx.strokeStyle = '#04291f66'; cx.lineWidth = l + 2; cx.beginPath(); cx.moveTo(X(x0), Y(y0)); cx.lineTo(X(x1), Y(y1)); cx.stroke(); cx.strokeStyle = c; cx.lineWidth = l; cx.stroke(); cx.setLineDash([]); }
  function fleche(x0, y0, dx, dy, l, c, e) { const x1 = x0 + dx * l, y1 = y0 + dy * l, f = 5 / u; trait(x0, y0, x1, y1, e, c); cx.beginPath(); cx.moveTo(X(x1 + dx * f * 1.6), Y(y1 + dy * f * 1.6)); cx.lineTo(X(x1 - dy * f), Y(y1 + dx * f)); cx.lineTo(X(x1 + dy * f), Y(y1 - dx * f)); cx.closePath(); cx.fillStyle = c; cx.fill(); }
  const rondD = (x, y, r, c, l) => { cx.strokeStyle = '#04291f66'; cx.lineWidth = l + 2; cx.beginPath(); cx.arc(X(x), Y(y), r, 0, 7); cx.stroke(); cx.strokeStyle = c; cx.lineWidth = l; cx.stroke(); };
  function dessinerVisee(q, bl, d, discret) {
    const c = premierChoc(bl, d, q.billes), [dx, dy] = d, faux = !discret && c.k !== null && !legale(q, c.k), coul = faux ? '#ff9a8a' : '#fff';
    cx.globalAlpha = discret ? .5 : 1;
    if (c.t > R) trait(bl[0] + dx * R * 1.25, bl[1] + dy * R * 1.25, c.x - dx * (c.k === null && c.trou ? 0 : R), c.y - dy * (c.k === null && c.trou ? 0 : R), 2, coul);
    if (!c.trou) { cx.fillStyle = '#ffffff2e'; cx.beginPath(); cx.arc(X(c.x), Y(c.y), R * u, 0, 7); cx.fill(); rondD(c.x, c.y, R * u - 1, coul, 2); }
    if (faux) { const r = R * u * .45, e = 2.5; cx.strokeStyle = coul; cx.lineWidth = e; cx.beginPath(); for (const s of [1, -1]) { cx.moveTo(X(c.x) - r, Y(c.y) - r * s); cx.lineTo(X(c.x) + r, Y(c.y) + r * s); } cx.stroke(); }
    else if (c.k !== null && !discret) {
      const o = q.billes[c.k], [nx, ny] = unit(o[0] - c.x, o[1] - c.y), w = dx * nx + dy * ny, tx = dx - nx * w, ty = dy - ny * w, l = Math.hypot(tx, ty), s = premierChoc(o, [nx, ny], q.billes, c.k);
      if (s.t > 2.5 * R) fleche(o[0] + nx * R * 1.2, o[1] + ny * R * 1.2, nx, ny, Math.max(.01, Math.min(s.t - R, .07 + .4 * w)), '#ffd257', 2.5);
      if (l > .08) fleche(c.x + tx / l * R * 1.2, c.y + ty / l * R * 1.2, tx / l, ty / l, .02 + .2 * l, '#ffffffcc', 1.5);
    } else if (c.k === null && !c.trou && !discret) { // le rebond sur la bande, seulement amorcé
      const e = 1e-3, gx = mur(c.x + e, c.y) - mur(c.x - e, c.y), gy = mur(c.x, c.y + e) - mur(c.x, c.y - e), [nx, ny] = unit(gx, gy), w = dx * nx + dy * ny, rx = dx - 2 * w * nx, ry = dy - 2 * w * ny;
      trait(c.x + rx * R * 1.3, c.y + ry * R * 1.3, c.x + rx * .2, c.y + ry * .2, 1.5, '#ffffffaa', [4, 5]);
    }
    cx.globalAlpha = 1;
  }
  const effacer = () => cx.clearRect(0, 0, W, H);

  /** La table au repos, avec ma visée si c'est à moi. */
  function repos() {
    demande = 0; if (!p || anime || !cx) return;
    effacer(); const bl = blanche || p.billes[0], actif = p.tour && !p.fini && !attente && bl;
    if (monde) { p.billes.forEach((b, k) => monde.placer(k, k ? b : bl)); monde.queue.visible = false; }
    if (actif && vise) {
      if (geste?.quoi === 'main') {
        cx.fillStyle = '#d8231c66'; p.billes.forEach((b, k) => { if (k && b) { cx.beginPath(); cx.arc(X(b[0]), Y(b[1]), 2 * R * u, 0, 7); cx.arc(X(b[0]), Y(b[1]), R * u, 7, 0, true); cx.fill('evenodd'); } }); // là, elle toucherait une autre boule
        cx.strokeStyle = '#ffffffa0'; cx.lineWidth = 2; cx.setLineDash([6, 6]); cx.strokeRect(X(R), Y(R), (1 - 2 * R) * u, (2 - 2 * R) * u); cx.setLineDash([]);
        cx.strokeStyle = '#ffffff55'; cx.lineWidth = 1; cx.beginPath(); for (const [a, b, c, d] of [[bl[0], R, bl[0], bl[1] - 2.2 * R], [bl[0], bl[1] + 2.2 * R, bl[0], 2 - R], [R, bl[1], bl[0] - 2.2 * R, bl[1]], [bl[0] + 2.2 * R, bl[1], 1 - R, bl[1]]]) if (c >= a && d >= b) { cx.moveTo(X(a), Y(b)); cx.lineTo(X(c), Y(d)); } cx.stroke();
        rondD(bl[0], bl[1], R * u + 6, '#ffd257', 3);
      } else {
        dessinerVisee(p, bl, vise);
        if (p.main && !force) { rondD(bl[0], bl[1], R * u + 7, '#ffd257', 2.5); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), x = X(bl[0]) + c * (R * u + 16), y = Y(bl[1]) + s * (R * u + 16); cx.fillStyle = '#ffd257'; cx.beginPath(); cx.moveTo(x + c * 5, y + s * 5); cx.lineTo(x - s * 5, y + c * 5); cx.lineTo(x + s * 5, y - c * 5); cx.fill(); } }
        monde?.poserQueue(bl[0], bl[1], vise, .018 + force * .3, ...effet);
      }
    }
    monde?.rendre();
  }
  const redessiner = () => { demande ||= requestAnimationFrame(repos); };

  // --- Un coup ---
  /** Une boule passée au-dessus du vide : elle tombe en restant dans le puits. */
  function chuter(c) { const [px, py, pr] = POCHES[c.poche], o = { x: c.x, y: c.y, z: 0, vx: c.vx * .55, vy: c.vy * .55, vz: 0, t: 0 }; return t => {
    for (; o.t < t && o.z < .2; o.t += .004) {
      o.vz += G * .004; o.z += o.vz * .004; o.x += o.vx * .004; o.y += o.vy * .004;
      const m = pr - R * Math.min(1, .15 + o.z / R), ex = o.x - px, ey = o.y - py, d = Math.hypot(ex, ey);
      if (d > m) { const nx = ex / d, ny = ey / d, w = o.vx * nx + o.vy * ny; o.x = px + nx * m; o.y = py + ny * m; if (w > 0) { o.vx -= 1.35 * w * nx; o.vy -= 1.35 * w * ny; } else { o.vx -= nx * .05; o.vy -= ny * .05; } }
    }
    return o; }; }
  async function rouler(avant, jet, jeton, recul) {
    const r = simuler(avant, jet), moi = recul !== undefined, n = Math.hypot(jet[0], jet[1]), dir = [jet[0] / n, jet[1] / n], cote = jet.length > 4 ? jet[3] : 0, haut = jet.length > 4 ? jet[4] : 0, tombees = new Set(), chutes = new Map(r.chutes.map(c => [c.k, { ...c, ou: chuter(c) }]));
    anime = true; if (!monde) return;
    const elan = .1, attend = moi ? 0 : .45, arme = moi ? 0 : .4, debut = attend + arme + elan, amp = moi ? .018 + recul * .3 : .05 + Math.min(1, jet[2] / VMAX) * .28, [bx, by] = avant[0];
    avant.forEach((b, k) => monde.placer(k, b)); let c = 0, li = 0, parti = false; const F = r.images, N = r.ids.length, q0 = new T.Quaternion();
    await new Promise(fini => {
      const t0 = performance.now(); let images = 0, td = 0;
      const pas = maintenant => {
        if (jeton !== passage || !monde) return fini();
        if (++images === 20) td = maintenant; else if (images === 80 && maintenant - td > 60 * 23) monde.alleger(); // téléphone à la peine : un peu moins de détails
        const e = (maintenant - t0) / 1000, s = e - debut;
        if (s < 0) { // l'autre vise, arme, puis frappe ; moi, je frappe tout de suite
          effacer(); if (!moi) dessinerVisee({ billes: avant, groupes: ['', ''] }, [bx, by], dir, true);
          const a = e < attend ? .018 : e < attend + arme ? .018 + (amp - .018) * (1 - (1 - (e - attend) / arme) ** 2) : amp + (0 - amp) * ((e - attend - arme) / elan) ** 2;
          monde.poserQueue(bx, by, dir, a, cote, haut); monde.rendre(); return requestAnimationFrame(pas);
        }
        if (!parti) { parti = true; effacer(); Sons.jouer('queue', jet[2] / VMAX); vibrer(8 + Math.round(14 * jet[2] / VMAX)); }
        const k = Math.min(F.length - 1, s / DT), i = Math.floor(k), v = k - i, A = F[i], Z = F[Math.min(i + 1, F.length - 1)];
        let sb = 0, sd = 0, sp = 0; while (c < r.chocs.length && r.chocs[c][0] <= k * PAR_IMAGE) { const [, t, w] = r.chocs[c++]; if (t === 'bille') sb = Math.max(sb, w); else if (t === 'bande') sd = Math.max(sd, w); else sp = Math.max(sp, .2 + w); }
        if (sb > .03) Sons.jouer('bille', Math.min(1, sb / 5)); if (sd > .08) Sons.jouer('bande', Math.min(1, sd / 5)); if (sp) { Sons.jouer('poche', Math.min(1, sp / 3)); vibrer(18); }
        for (let m = 0; m < N; m++) {
          const id = r.ids[m], o = monde.boules[id], j = m * 5; if (tombees.has(id)) continue;
          for (let g = li + 1; g <= i; g++) { const a = F[g]; if (a[j] === a[j]) monde.tourner(o, a[j + 2], a[j + 3], a[j + 4], DT); }
          if (A[j] === A[j]) { const fini = Z[j] !== Z[j], x = fini ? A[j] : A[j] + (Z[j] - A[j]) * v, y = fini ? A[j + 1] : A[j + 1] + (Z[j + 1] - A[j + 1]) * v; o.position.set(x, R, y); o.tache.position.set(x, .0012, y); }
          else {
            const h = chutes.get(id), q = h.ou(s - h.tic * TIC); o.tache.visible = false; o.position.set(q.x, R - q.z, q.y); monde.tourner(o, ...h.w, 1 / 60); o.material.color.setScalar(Math.max(.15, 1 - q.z * 6));
            if (q.z >= .2) { o.visible = false; tombees.add(id); if (id) groupes(p, tombees); }
          }
        }
        li = i;
        const a = s / .3; if (a < 1) monde.poserQueue(bx, by, dir, -.03 * Math.min(1, a * 5) + Math.max(0, a - .2) ** 2 * .5, cote, haut, a * a * .35); else monde.queue.visible = false;
        monde.rendre();
        if (i >= F.length - 1 && r.ids.every(id => !chutes.has(id) || tombees.has(id))) return fini();
        requestAnimationFrame(pas);
      };
      requestAnimationFrame(pas);
    });
  }

  function monter(e, partie) {
    const moi = ++montage; el = e; el.classList.add('plat'); manche = null; p = null; geste = null; blanche = null; force = 0; effet = [0, 0]; anime = false; cx = null; tirage = '';
    vu = partie.evts.at(-1)?.n ?? 0;
    el.innerHTML = `<canvas class="scene"></canvas><canvas class="calque"></canvas>${entete()}<div class="groupes"><div class="camp"><b></b><canvas role="img"></canvas></div><div class="camp"><b></b><canvas role="img"></canvas></div></div>
<div class="zone"><div class="molette" aria-label="Réglage fin de la visée"><i></i></div><div class="puissance" role="slider" aria-label="Force du coup" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i><b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l6 6 6-6M6 12l6 6 6-6"/></svg></b></div><button class="effet-b" aria-label="Effet"><span><i></i></span><small>Effet</small></button><p class="jauge-t" hidden></p><p class="charge-t">On installe la table…</p></div>
<div class="indice" aria-live="polite"></div><div class="effet-p" hidden><div><h2>Où frapper la blanche</h2><div class="grosse"><small>Coulé</small><small>Rétro</small><small>Gauche</small><small>Droite</small><div class="blanche"><i></i></div></div><p></p><button>C’est bon</button></div></div><p class="bulle autre"></p><p class="bulle moi"></p><p class="banniere"></p>${reactions()}${fin()}`;
    zone = el.querySelector('.zone'); vueT = el.querySelector('.scene'); calque = el.querySelector('.calque');
    zone.oncontextmenu = zone.ondragstart = e => e.preventDefault(); zone.onpointerdown = appui; zone.onpointermove = bouge; zone.onpointerup = lache; zone.onpointercancel = e => { if (geste?.id === e.pointerId) { geste = null; regler(0); redessiner(); } };
    el.querySelector('.effet-b').onclick = () => { if (!libreDeJouer()) return; panneau.hidden = false; vibrer(6); };
    const panneau = el.querySelector('.effet-p'), grosse = panneau.querySelector('.blanche'), pointer = ev => { const q = grosse.getBoundingClientRect(), m = q.width / 2; let a = (ev.clientX - q.left - m) / m / .78, b = -(ev.clientY - q.top - m) / m / .78; const d = Math.hypot(a, b); if (d > 1) { a /= d; b /= d; } if (d < .1) a = b = 0; else { if (Math.abs(a) < .06) a = 0; if (Math.abs(b) < .06) b = 0; } effet = [a / 2, b / 2]; montrerEffet(); redessiner(); };
    panneau.querySelector('.grosse').onpointerdown = ev => { ev.currentTarget.setPointerCapture(ev.pointerId); pointer(ev); }; panneau.querySelector('.grosse').onpointermove = ev => { if (ev.currentTarget.hasPointerCapture(ev.pointerId)) pointer(ev); };
    panneau.onclick = ev => { if (ev.target === panneau || ev.target.closest('button')) panneau.hidden = true; };
    addEventListener('resize', redim); montrerEffet();
    pret = (async () => {
      for (let n = 0; moi === montage; n++) { try { await charger(); break; } catch { if (n === 2) dire('La table met du temps à arriver.'); await pause(Math.min(500 * 2 ** n, 5000)); } }
      if (moi !== montage) return;
      try { monde = batir(vueT); } catch { const t = el.querySelector('.charge-t'); t.textContent = 'Ce navigateur n’arrive pas à afficher la table en 3D.'; return; }
      el.querySelector('.charge-t').remove(); taille(); vueT.classList.add('la'); if (!anime) repos();
    })();
    suite = pret;
  }
  const redim = () => { if (p) { taille(); groupes(p); if (!anime) repos(); } };
  const demonter = () => { passage++; montage++; removeEventListener('resize', redim); cancelAnimationFrame(demande); cancelAnimationFrame(pivote); demande = 0; monde?.liberer(); monde = null; p = null; el = null; };
  const MOTS = (a, b) => [b > .08 ? 'la blanche suit' : b < -.08 ? 'la blanche revient' : '', a < -.04 ? 'effet à gauche' : a > .04 ? 'effet à droite' : ''].filter(Boolean).join(', ');
  function montrerEffet() {
    const [a, b] = effet; for (const [o, m] of [['.effet-b i', 17], ['.effet-p .blanche i', 66]]) el.querySelector(o).style.transform = `translate(${a * 2 * m}px,${-b * 2 * m}px)`;
    const t = MOTS(a, b); poserTexte(el.querySelector('.effet-p p'), t ? t[0].toUpperCase() + t.slice(1) : 'Au centre : pas d’effet');
  }

  // --- Gestes ---
  // Sur la table, le doigt fait tourner la visée lentement, d'autant plus finement qu'il va doucement. La molette sert aux derniers millimètres.
  // La force est un geste à part : lâcher la jauge ne touche jamais à la visée.
  const libreDeJouer = () => p?.tour && !p.fini && !anime && !attente && monde;
  const ou = e => { const r = el.getBoundingClientRect(); return [(e.clientX - r.left - ox) / u, (e.clientY - r.top - oy) / u]; };
  const pivoter = a => { const c = Math.cos(a), s = Math.sin(a); vise = unit(vise[0] * c - vise[1] * s, vise[0] * s + vise[1] * c); };
  function regler(f) {
    force = f; const j = el.querySelector('.puissance'), t = el.querySelector('.jauge-t'); j.style.setProperty('--f', f); j.setAttribute('aria-valuenow', Math.round(f * 100)); j.classList.toggle('tire', f > 0);
    t.hidden = geste?.quoi !== 'force'; if (!t.hidden) { poserTexte(t, f ? `${Math.round(f * 100)} %` : 'Lâche pour annuler'); const q = j.getBoundingClientRect(), z = zone.getBoundingClientRect(); t.style.right = z.right - q.left + 10 + 'px'; t.style.top = q.top - z.top + 20 + f * (q.height - 48) + 'px'; }
  }
  function appui(e) {
    if (!libreDeJouer() || geste || e.target.closest('.effet-b')) return;
    zone.setPointerCapture(e.pointerId); cancelAnimationFrame(pivote); el.querySelector('.indice').classList.remove('la');
    const q = ou(e), bl = blanche || p.billes[0], g = geste = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, t0: e.timeStamp, v: 0, bouge: false, passe: [] };
    if (e.target.closest('.puissance')) { g.quoi = 'force'; g.h = el.querySelector('.puissance').clientHeight - 48; regler(0); }
    else if (e.target.closest('.molette')) { g.quoi = 'fin'; g.debout = el.querySelector('.molette').classList.contains('debout'); g.sens = g.debout ? (Math.abs(vise[0]) > .25 ? Math.sign(vise[0]) : vise[1] < 0 ? -1 : 1) : Math.abs(vise[1]) > .15 ? -Math.sign(vise[1]) : 1; g.cran = 0; }
    else if (p.main && Math.hypot(q[0] - bl[0], q[1] - bl[1]) * u < 34) { g.quoi = 'main'; g.d = [bl[0] - q[0], bl[1] - q[1]]; vibrer(8); redessiner(); }
    else { const r = unit(q[0] - bl[0], q[1] - bl[1]); g.quoi = 'vise'; g.q = q; g.sens = r[0] * vise[0] + r[1] * vise[1] < -.5 ? -1 : 1; } // derrière la blanche, on tient la queue ; ailleurs, on pousse la cible
  }
  /** La place permise la plus proche : la blanche glisse autour des autres boules au lieu de se bloquer. */
  function placer(x, y) {
    for (let i = 0; i < 30; i++) {
      x = Math.max(R, Math.min(1 - R, x)); y = Math.max(R, Math.min(2 - R, y)); let pire = 0, m = null;
      p.billes.forEach((b, k) => { if (k && b) { const d = 2 * R + 2e-5 - Math.hypot(b[0] - x, b[1] - y); if (d > pire) { pire = d; m = b; } } });
      if (!m) break; const [nx, ny] = x === m[0] && y === m[1] ? [0, 1] : unit(x - m[0], y - m[1]); x = m[0] + nx * (2 * R + 3e-5); y = m[1] + ny * (2 * R + 3e-5);
    }
    x = net(x); y = net(y); if (libre(x, y)) blanche = [x, y];
  }
  function bouge(e) {
    const g = geste; if (!g || g.id !== e.pointerId || !p || !vise) return;
    let dx = e.clientX - g.x, dy = e.clientY - g.y; const dt = Math.max(1, e.timeStamp - g.t), px = g.x, py = g.y; g.x = e.clientX; g.y = e.clientY; g.t = e.timeStamp;
    if (g.quoi === 'force') { const f = Math.max(0, Math.min(1, (e.clientY - g.y0 - 6) / g.h)), a = f < .03 ? 0 : f; if (Math.floor(a * 14) !== Math.floor(force * 14)) vibrer(3); regler(a); }
    else if (g.quoi === 'main') { const q = ou(e); placer(q[0] + g.d[0], q[1] + g.d[1]); }
    else if (g.quoi === 'fin') {
      const d = g.debout ? dy : dx; if (!d) return; const m = el.querySelector('.molette'); m.pos = (m.pos || 0) + d; m.style.setProperty('--p', m.pos + 'px');
      pivoter(d * g.sens * .018 * Math.PI / 180); const c = Math.round(m.pos / 11); if (c !== g.cran) { g.cran = c; vibrer(2); }
    } else {
      if (!g.bouge) { dx = e.clientX - g.x0; dy = e.clientY - g.y0; const d = Math.hypot(dx, dy); if (d < 7) return; g.bouge = true; dx *= 1 - 7 / d; dy *= 1 - 7 / d; } // les premiers pixels ne comptent pas : pas de saut
      g.v += (Math.hypot(dx, dy) / dt - g.v) * Math.min(1, dt / 50);
      const l = Math.max(0, Math.min(1, (g.v - .06) / .9)), deg = .035 + .2 * l * l * (3 - 2 * l), cote = -dx * vise[1] + dy * vise[0]; // la part du geste qui va en travers de la visée
      g.passe.push([e.timeStamp, vise, px, py]); if (g.passe.length > 12) g.passe.shift();
      pivoter(cote * g.sens * deg * Math.PI / 180);
    }
    redessiner();
  }
  function lache(e) {
    const g = geste; if (!g || g.id !== e.pointerId) return; geste = null; if (!p) return;
    if (g.quoi === 'vise' && !g.bouge && e.timeStamp - g.t0 < 450) { // une touche sur une boule la vise
      const bl = blanche || p.billes[0]; let m = null, d = Math.max(1.5 * R, 20 / u); p.billes.forEach((b, k) => { if (k && b) { const h = Math.hypot(b[0] - g.q[0], b[1] - g.q[1]); if (h < d) { d = h; m = b; } } });
      if (m) { vibrer(5); viserVers(unit(m[0] - bl[0], m[1] - bl[1])); }
    } else if (g.quoi === 'vise') { const a = g.passe.find(q => e.timeStamp - q[0] < 70); if (a && Math.hypot(a[2] - e.clientX, a[3] - e.clientY) < 5) vise = a[1]; } // le doigt qui se soulève bouge toujours un peu : on l'ignore
    else if (g.quoi === 'force') { const f = force; regler(0); if (f) return tirer([...vise.map(net), Math.round((.3 + f ** 1.7 * (VMAX - .3)) * 1e4) / 1e4, ...effet.map(v => Math.round(v * 1e3) / 1e3)], f); }
    redessiner();
  }
  function viserVers(d) {
    const a = vise, s = Math.atan2(a[0] * d[1] - a[1] * d[0], a[0] * d[0] + a[1] * d[1]), t0 = performance.now();
    const pas = t => { const k = Math.min(1, Math.max(0, t - t0) / 200), q = s * (1 - (1 - k) ** 3); vise = a; pivoter(q); if (k === 1) vise = d; else pivote = requestAnimationFrame(pas); if (!anime) repos(); };
    pivote = requestAnimationFrame(pas);
  }
  function tirer(jet, f = .3) {
    cancelAnimationFrame(pivote); if (jet.length < 5) jet = [...jet, 0, 0].slice(0, 5);
    const avant = p.billes.map(b => b && [...b]), place = p.main && blanche && [...blanche], jeton = passage;
    if (place) avant[0] = place;
    const { fin, entrees, premiere } = simuler(avant, jet);
    vu++; anime = true; blanche = null; effet = [0, 0]; montrerEffet(); controles(false); indice('');
    suite = suite.then(() => rouler(avant, jet, jeton, f)).then(async () => { for (let i = 0; i < 400 && attente && jeton === passage; i++) await pause(20); if (jeton === passage && p) verdict(p.evts.find(e => e.n === vu)); });
    jouer('billard', { jet, fin, entrees, premiere, ...(place && { place }) });
  }
  const NOMG = { p: 'pleines', r: 'rayées' };
  function verdict(e) {
    if (!e || p.fini) return;
    if (e.faute) { banniere({ blanche: 'Blanche dans le trou', rien: 'Rien touché', mauvaise: 'Mauvaise boule' }[e.faute]); Sons.jouer('passe'); }
    else if (e.pris) { banniere(`${e.j ? 'Tu as' : `${S.autre} a`} les ${NOMG[e.pris]}`); Sons.jouer('rejoue'); }
    else if (e.encore) banniere(e.j ? 'Tu rejoues !' : `${S.autre} rejoue`);
  }

  // --- Les boules qui restent à chacun ---
  function pastille(c, k, x, y, r) {
    const d = (a, b, q, f) => { c.fillStyle = f; c.beginPath(); c.arc(a, b, q, 0, 6.2832); c.fill(); };
    d(x, y, r, k > 8 ? '#fff6e6' : teinte(k));
    if (k > 8) { c.save(); c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.clip(); c.fillStyle = teinte(k); c.fillRect(x - r, y - r * .62, 2 * r, r * 1.24); c.restore(); }
    d(x, y, r * .58, '#fffaf0'); c.fillStyle = '#17181c'; c.font = `800 ${r * (k > 9 ? .84 : .98)}px SG,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(k, x, y + r * .07);
    const g = c.createRadialGradient(x - r * .45, y - r * .55, 0, x - r * .45, y - r * .55, r * .5); g.addColorStop(0, '#ffffffcc'); g.addColorStop(1, '#ffffff00'); d(x, y, r, g);
  }
  function groupes(q, tombees) {
    el.querySelectorAll('.camp').forEach((o, j) => {
      const c = o.lastChild, w = o.clientWidth - 20, h = 21, d = Math.min(3, devicePixelRatio || 1), x = c.getContext('2d'), g = q.groupes[j], pas = Math.min(23, w / 8), r = Math.min(10, pas * .47);
      o.classList.toggle('actif', !q.fini && (j ? !q.tour : !!q.tour)); poserTexte(o.firstChild, (j ? S.autre : 'Toi') + (g ? ` : ${NOMG[g]}` : ''));
      c.width = w * d; c.height = h * d; c.style.width = w + 'px'; c.style.height = h + 'px'; x.setTransform(d, 0, 0, d, 0, 0);
      const la = k => q.billes[k] && !tombees?.has(k), ids = g ? [1, 2, 3, 4, 5, 6, 7].map(k => k + (g === 'p' ? 0 : 8)) : [], reste = ids.filter(la);
      c.setAttribute('aria-label', g ? reste.length ? `Il reste les boules ${reste.join(', ')}, puis la noire` : 'Il reste la noire' : 'Pas encore de groupe');
      for (let n = 0; n < 8; n++) { const k = n === 7 ? 8 : ids[n], X0 = pas * (n + .5); if (k && la(k)) { x.globalAlpha = k === 8 && reste.length + !g ? .45 : 1; pastille(x, k, X0, h / 2, r); x.globalAlpha = 1; } else { x.strokeStyle = '#ffffff40'; x.lineWidth = 1.5; x.beginPath(); x.arc(X0, h / 2, r - 2, 0, 7); x.stroke(); } }
    });
  }
  const indice = t => { const o = el.querySelector('.indice'); if (t) poserTexte(o, t); o.classList.toggle('la', !!t); };
  const controles = oui => { el.classList.toggle('repos', !oui); if (!oui) el.querySelector('.effet-p').hidden = true; };

  function maj(q) {
    if (!q || !el) return;
    const neuve = manche !== q.id, tourne = p && !p.tour && q.tour, n = q.evts.at(-1)?.n ?? 0, sous = q.groupes[1] ? `A les ${NOMG[q.groupes[1]]}` : 'En ligne';
    p = q;
    if (neuve) { if (manche) { passage++; monde?.boules.forEach(orienter); } manche = q.id; suite = pret; anime = false; blanche = null; geste = null; vise = null; vu = n; regler(0); taille(); return finir(q); }
    const jeton = passage, neufs = q.evts.filter(e => e.n > vu);
    if (neufs.length) { anime = true; geste = null; indice(''); }
    vu = n;
    for (const e of neufs) suite = suite.then(async () => { if (jeton !== passage) return; if (e.avant) await rouler(e.avant, e.jet, jeton); if (jeton === passage) { verdict(e); await pause(300); } });
    suite = suite.then(() => { if (jeton === passage && p === q) finir(q, tourne); });
    majEntete(el, q, sous);
  }
  function finir(q, son) {
    anime = false; majEntete(el, q, q.groupes[1] ? `A les ${NOMG[q.groupes[1]]}` : 'En ligne'); groupes(q);
    const cle = `${q.id}-${q.evts.at(-1)?.n ?? 0}`, neuf = tirage !== cle, moi = q.tour && !q.fini;
    if (!vise || neuf) { // vise d'office la boule permise la plus proche
      tirage = cle; blanche = null; const bl = q.billes[0]; let m = 9;
      vise = [0, -1]; if (bl && !q.casse) q.billes.forEach((b, k) => { if (b && k && legale(q, k)) { const d = Math.hypot(b[0] - bl[0], b[1] - bl[1]); if (d < m) { m = d; vise = unit(b[0] - bl[0], b[1] - bl[1]); } } });
      if (q.main && moi && bl) placer(...bl);
    }
    controles(moi); repos();
    if (neuf || q.fini) {
      const g = q.groupes[0], noire = g && !q.billes.some((b, i) => b && i && i !== 8 && genre(i) === g);
      indice(q.fini ? '' : !moi ? `${S.autre} ${S.present ? (q.main ? 'place la blanche' : 'prépare son coup') : 'n’est pas en ligne, la partie attend'}`
        : q.main ? 'Glisse la blanche où tu veux, puis vise' : q.casse ? 'Casse ! Tire la jauge vers le bas, puis lâche' : noire ? 'Il ne te reste que la noire' : g ? `À toi, rentre les ${NOMG[g]}` : 'Rentre une pleine ou une rayée');
    }
    if (son && !document.hidden) { vibrer(20); Sons.jouer('tour'); }
    majFin(el, q);
  }
  return { monter, maj, demonter, precharger: () => { charger().catch(() => {}); }, couleur: () => '#0c5341', simuler, tirer, legale: k => legale(p, k), POCHES, R, VMAX, etat: () => ({ vise, blanche, force, effet, anime, u, ox, oy, monde, suite }) };
})();
