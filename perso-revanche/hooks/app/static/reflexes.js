'use strict';
// Réflexes : un petit théâtre de jouets en bois. Une affiche, trois coups, le rideau s'ouvre sur une épreuve de quelques secondes, et il se referme sur le résultat.
// Une unité du monde vaut un dixième de la largeur de l'écran. x vers la droite, y vers le haut, z vers l'œil ; on joue sur le plan z = 0.
// Chaque téléphone chronomètre lui-même : t0 est l'heure de l'image qui suit celle du signal, et un toucher porte l'heure où le doigt s'est posé, pas celle où la page l'apprend.
JEUX.reflexes = (() => {
  const ANNONCE = 2000, DUREE = 10000, MARGE = 3000, RIDEAU = 300, VOLET = 260; // les mêmes que dans reflexes.py
  const MENTHE = '#8fe0d2', SAPIN = '#0e3a3a', CREME = '#fff6ec', CORAIL = '#f5512b', SOLEIL = '#f5b53d', BLEU = '#2b86dd', VERT = '#3fa66b', ENCRE = '#0b2e2e';
  const EPREUVES = {
    feu: { but: 1, mini: 100, titre: 'Tape au vert', sous: 'Et pas avant !' }, taupes: { but: 6, titre: 'Tape les taupes', sous: 'Pas les hérissons' }, intrus: { but: 2, titre: 'Trouve l’intrus' },
    ordre: { but: 9, titre: 'De 1 à 9', sous: 'Dans l’ordre' }, forme: { but: 5, titre: 'Quelle forme ?', sous: 'Ne lis pas l’étiquette' }, coupe: { but: 1, ecart: 2500, titre: 'Coupe au milieu' },
    moutons: { but: 3, titre: 'Le plus de moutons', sous: 'À gauche ou à droite ?' }, fleches: { but: 8, titre: 'Suis les flèches', sous: 'Glisse ton doigt' }, ballon: { but: 25, titre: 'Gonfle à fond', sous: 'Tape vite, à deux pouces' },
    memoire: { but: 3, avant: 1800, titre: 'Retiens les trois' }, paire: { but: 1, titre: 'Trouve la paire' }, calcul: { but: 3, titre: 'Calcul express' }, ombre: { but: 3, titre: 'À qui est l’ombre ?' },
    vitre: { but: 100, titre: 'Frotte la vitre' }, aveugle: { but: 1, ecart: 3000, titre: 'Stoppe à 3 secondes' },
  };
  const S_ = { 'tambour-1': '31ef80dd', 'tambour-2': '565d8be3', 'tambour-3': 'cdde090c', 'rideau-1': '62b7968e', 'rideau-2': '96612ce5', 'pop-1': 'bfe17d14', 'pop-2': '9741f7a2', 'pop-3': 'd67ecd9c', eclate: 'fc24d659', pouet: 'fe648736', 'maillet-1': '84846060', 'maillet-2': '7fe262a9', 'couic-1': '33bd160e', 'couic-2': '34007371', ressort: '04c5c83a', 'mouton-1': 'd1675e25', 'mouton-2': '3ba82f34', canard: '1c12c78b', chat: '32e92658', lame: '62759bc4', tranche: 'f48f6e6a', 'pompe-1': '76b3e7f0', 'pompe-2': 'ba1eb913', 'tic-1': '93c72b06', 'tic-2': 'c0c0798e', ding: '2b32b6f8', sonnette: 'c631406b', klaxon: '22846f8c', bravo: '1fa1a634', 'frotte-1': '6e4c532a', 'frotte-2': '02e42588' };
  const BOIS = ['bille-bois-1-d0c8c2e8.mp3', 'bille-bois-2-b1a58c7b.mp3', 'bille-bois-3-47726889.mp3'], sons = n => Object.keys(S_).filter(k => k === n || k.startsWith(n + '-')).map(k => `refl-${k}-${S_[k]}.mp3`);
  const son = (n, vol = .6, vitesse = 1, quand = 0) => { const l = n === 'bois' ? BOIS : sons(n); return Sons.echantillon(l[Math.random() * l.length | 0], { vol: vol * (.9 + Math.random() * .2), vitesse: vitesse * (.97 + Math.random() * .06), quand }); };
  const borne = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, doux = k => k * k * (3 - 2 * k), sort = k => 1 - (1 - k) ** 3, rebond = k => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
  const graine = n => () => { n = n + 0x6d2b79f5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const melange = (l, al) => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = al() * (i + 1) | 0; [l[i], l[j]] = [l[j], l[i]]; } return l; };

  let T, el, zone, q = null, cle = '', sc = null, montage = 0, horloge = 0;
  let etape = 'attente', jeu = null, t0 = 0, signal = false, fait = 0, fautes = 0, prepare = '', vuBilan = 0, finMoi = 0, finiVu = false, depuis = 0; // jeu : l'épreuve en cours ; t0 : le départ du chrono ; signal : il part à l'image suivante
  let arret = false; // pour les essais : la scène est tenue immobile
  let ecarts = [], decal = null, lu = 0, aRes = null, aProg = null, dernierProg = 0, dernier = {}, essais = 0, absent = 0, vuProg = 0, points = [0, 0];
  const $$ = s => el.querySelector(s), maintenant = () => Date.now() + (decal ?? 0), ep = () => EPREUVES[jeu.nom];

  function precharger() { Plateau.charger().catch(() => {}); Sons.preparer([...Object.keys(S_).map(k => `refl-${k}-${S_[k]}.mp3`), ...BOIS]); }

  // ------------------------------------------------------------------ L'écran
  function monter(e, partie) {
    el = e; cle = ''; q = null; etape = 'attente'; jeu = null; prepare = ''; vuBilan = 0; finiVu = false; ecarts = []; decal = null; lu = 0; aRes = aProg = null; dernier = {}; absent = 0; points = [...partie.points]; depuis = performance.now();
    const jeton = ++montage, camp = (k, nom) => `<div class="${k}"><b>${nom}</b><i></i></div>`;
    el.innerHTML = `${entete()}<div class="rx-score">${camp('moi', 'Toi')}${camp('autre', esc(S.autre))}</div>
<div class="rx-zone"><div class="rx-piste" hidden><i class="autre"></i><i class="moi"></i><svg aria-hidden="true" viewBox="0 0 20 24"><path d="M3 23V2" stroke="#0e3a3a" stroke-width="2.500" stroke-linecap="round"/><path d="M4 3h13l-3.500 4.500L17 12H4z" fill="#f5512b"/></svg></div>
<b class="rx-temps"></b><div class="rx-plus"></div><div class="rx-bilan" hidden><p></p>${['moi', 'autre'].map(k => `<div class="rx-ligne ${k}"><span></span><div><i></i></div><b></b></div>`).join('')}<small></small></div><p class="rx-info" role="status"></p><p class="rx-dit" aria-live="assertive"></p></div>
<p class="bulle autre"></p><p class="bulle moi"></p>${reactions()}${fin()}`;
    zone = $$('.rx-zone'); zone.addEventListener('pointerdown', bas, { passive: false }); zone.addEventListener('pointermove', bouge, { passive: false }); zone.addEventListener('pointerup', leve); zone.addEventListener('pointercancel', leve);
    zone.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); // ni zoom, ni loupe, ni défilement
    addEventListener('resize', cadrer); document.addEventListener('visibilitychange', cache); precharger(); horloge = setInterval(() => tic(performance.now()), 150); relire();
    Plateau.charger().then(async x => { T = x; if (jeton !== montage) return; await ouvrir(jeton); if (jeton === montage && sc) { depuis = performance.now(); tic(performance.now()); } })
      .catch(err => { if (jeton !== montage) return; fermer(); console.error(err); info(navigator.onLine ? 'Ce téléphone n’arrive pas à afficher le théâtre.' : 'Pas de connexion. Reviens dans un instant.'); });
  }
  function demonter() { montage++; clearInterval(horloge); removeEventListener('resize', cadrer); document.removeEventListener('visibilitychange', cache); q = null; jeu = null; fermer(); }
  const info = t => { const i = $$('.rx-info'); poserTexte(i, t || i.textContent); i.classList.toggle('la', !!t); };

  // ------------------------------------------------------------------ La scène
  const GRAIN = 'c=bois(vec3(p.y*3.+3.,.7,p.x*3.),vec3(1.04),vec3(.70),1.3);', TOILE = 'float a=br(vec3(p*vec2(420.,90.),1.)),b=br(vec3(p*vec2(90.,420.),4.));c=vec3(.93+.05*a+.05*b-.10*fb(vec3(p*5.,2.)));';
  function cuire(s, l, h, code) {
    const rt = new T.WebGLRenderTarget(l, h, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, depthBuffer: false, colorSpace: T.SRGBColorSpace, anisotropy: 4, wrapS: T.MirroredRepeatWrapping, wrapT: T.MirroredRepeatWrapping });
    const m = new T.ShaderMaterial({ vertexShader: 'varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}', depthTest: false, depthWrite: false, toneMapped: false, fragmentShader: `varying vec2 p;${Plateau.BOIS}\nvoid main(){vec3 c=vec3(0.);${code}\ngl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(2.2)),1.);}` });
    const x = new T.Scene(), g = new T.PlaneGeometry(2, 2), o = new T.Mesh(g, m); o.frustumCulled = false; x.add(o); s.rendu.setRenderTarget(rt); s.rendu.render(x, new T.Camera()); s.rendu.setRenderTarget(null); m.dispose(); g.dispose(); s.jeter.push(rt); return rt.texture;
  }

  // --- Des formes peintes : chaque jouet est un seul bloc de sommets colorés ---
  const DEG = Math.PI / 180;
  /** Une forme, sa couleur, sa place, ses angles en degrés, son échelle. */
  function P(g, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    if (g.index) { const n = g.toNonIndexed(); g.dispose(); g = n; }
    g.scale(sx, sy, sz); if (rx) g.rotateX(rx * DEG); if (ry) g.rotateY(ry * DEG); if (rz) g.rotateZ(rz * DEG); g.translate(x, y, z);
    const k = new T.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.toArray(a, i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); return g;
  }
  /** Assemble, et assombrit un peu le bas pour asseoir l'objet. fil : garder les coordonnées du fil du bois. */
  function moule(l, { fil = false, ombre = .2 } = {}) {
    l = l.flat(9); if (!fil) l.forEach(g => g.deleteAttribute('uv')); const g = T.BufferGeometryUtils.mergeGeometries(l); l.forEach(x => x.dispose());
    if (ombre) { g.computeBoundingBox(); const { min, max } = g.boundingBox, q = g.attributes.position, c = g.attributes.color, h = max.y - min.y; for (let i = 0; i < q.count; i++) { const k = 1 - ombre + 1.25 * ombre * (q.getY(i) - min.y) / h; c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); } } return g;
  }
  const boule = (r, n = 16) => new T.SphereGeometry(r, n, Math.ceil(n * .72)), cyl = (a, b, h, n = 20) => new T.CylinderGeometry(a, b, h, n), cone = (r, h, n = 18) => new T.ConeGeometry(r, h, n), capsule = (r, h, n = 14) => new T.CapsuleGeometry(r, h, 6, n), tore = (r, e, a = 360, n = 24) => new T.TorusGeometry(r, e, 8, n, a * DEG);
  const boite = (l, h, p, r = .08) => new T.RoundedBoxGeometry(l, h, p, 2, Math.min(r, l / 2.01, h / 2.01, p / 2.01)), tourne = (pts, n = 24) => new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), n);
  const extr = (forme, e, b = .05) => new T.ExtrudeGeometry(forme, { depth: Math.max(.01, e - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 10 }).translate(0, 0, -e / 2 + b);
  const trace = f => { const s = new T.Shape(); f(s); return s; };
  const fEtoile = (r, k = .5) => trace(s => { for (let i = 0; i < 10; i++) { const a = (90 + i * 36) * DEG, d = i & 1 ? r * k : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d); } s.closePath(); });
  const fCoeur = r => trace(s => { s.moveTo(0, -r); s.bezierCurveTo(-r * .35, -r * .68, -r * 1.12, -r * .15, -r * 1.12, r * .38); s.bezierCurveTo(-r * 1.12, r * 1.02, -r * .22, r * 1.12, 0, r * .52); s.bezierCurveTo(r * .22, r * 1.12, r * 1.12, r * 1.02, r * 1.12, r * .38); s.bezierCurveTo(r * 1.12, -r * .15, r * .35, -r * .68, 0, -r); });
  const fRond = r => trace(s => { for (let i = 0; i < 48; i++) s[i ? 'lineTo' : 'moveTo'](Math.cos(i * 7.5 * DEG) * r, Math.sin(i * 7.5 * DEG) * r); s.closePath(); }), fRect = (l, h, r) => trace(s => { const x = l / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); });
  const fFleche = r => trace(s => { const p = [[-1, -.34], [.08, -.34], [.08, -.86], [1, 0], [.08, .86], [.08, .34], [-1, .34]]; p.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x * r, y * r)); s.closePath(); });
  const yeux = (x, y, z, e, r, n = 2) => Array.from({ length: n }, (_, i) => { const X = x + (n > 1 ? (i ? e : -e) : 0); return [P(boule(r, 10), '#1c1512', X, y, z), P(boule(r * .36, 8), '#ffffff', X + r * .32, y + r * .38, z + r * .78)]; });
  const sourire = (x, y, z, r, c = '#1c1512') => P(tore(r, r * .17, 150, 10), c, x, y, z, 0, 0, 195);

  // Douze jouets, hauts d'environ 1,7. Ceux qui ont un sens regardent vers la droite.
  const JOUETS = {
    canard: () => { const l = [P(boule(.6, 18), '#ffc93c', -.08, -.32, 0, 0, 0, 8, 1.15, .82, .9), P(cone(.3, .5, 12), '#ffc93c', -.72, -.08, 0, 0, 0, 58, 1, 1, .7), P(boule(.43, 18), '#ffd24f', .3, .38, 0), P(boule(.2, 12), '#f5762b', .76, .3, 0, 0, 0, 0, 1.25, .5, .95), P(boule(.36, 12), '#f2ad1f', -.15, -.28, .4, 0, 0, 14, 1.1, .68, .5), ...[-1, 1].map(s => P(boule(.07, 8), '#1c1512', .5, .48, .3 * s))]; l.forEach(g => g.rotateY(-32 * DEG)); return l; },
    champignon: () => [P(tourne([[0, -.85], [.34, -.82], [.42, -.55], [.27, -.1], [.25, .1]]), '#fbe9cf'), P(tourne([[.24, .02], [.82, .02], [.9, .16], [.72, .56], [.36, .8], [0, .86]]), '#e2402a'), ...[[0, .8, .1, .17], [.46, .5, .52, .17], [-.5, .5, .45, .2], [0, .36, .86, .16], [-.8, .2, .2, .13], [.82, .24, .15, .13]].map(([x, y, z, r]) => P(boule(r, 10), '#fff6ec', x * .93, y, z * .9, 0, 0, 0, 1, .8, 1)), ...yeux(0, -.3, .33, .13, .055), sourire(0, -.4, .38, .08)],
    voiture: () => { const l = [P(boite(1.75, .5, .95, .2), '#e2402a', 0, -.25, 0), P(boite(1, .5, .82, .2), '#fff1dc', -.1, .18, 0), P(boite(.4, .3, .86, .08), '#3d7fa8', .14, .18, 0), P(boite(.34, .3, .86, .08), '#3d7fa8', -.34, .18, 0), P(boule(.1, 10), '#ffe08a', .85, -.2, .28), P(boule(.1, 10), '#ffe08a', .85, -.2, -.28), P(boite(.1, .12, 1, .04), '#f4efe4', .87, -.42, 0)]; for (const x of [-.52, .52]) for (const z of [-.45, .45]) l.push(P(cyl(.27, .27, .18), '#2b2a2c', x, -.5, z, 90), P(cyl(.13, .13, .21, 12), '#f5b53d', x, -.5, z, 90)); l.forEach(g => g.rotateY(-28 * DEG)); return l; },
    chat: () => [P(tourne([[0, -.85], [.5, -.84], [.56, -.5], [.36, .05], [.2, .2]]), '#e88a3a'), P(boule(.3, 12), '#fff1dc', 0, -.4, .32, 0, 0, 0, .95, 1.25, .7), P(boule(.5, 18), '#ee9444', 0, .36, .04, 0, 0, 0, 1.12, .92, .92), ...[-1, 1].flatMap(s => [P(cone(.2, .36, 4), '#ee9444', .34 * s, .82, .04, 0, 45, -14 * s), P(cone(.11, .22, 4), '#f7b8a0', .33 * s, .79, .13, 0, 45, -14 * s), P(boule(.16, 10), '#fff1dc', .11 * s, .22, .44, 0, 0, 0, 1, .75, .7), P(boule(.16, 10), '#fff1dc', .24 * s, -.8, .4, 0, 0, 0, 1, .6, 1.3), ...[0, 1].map(i => P(cyl(.01, .01, .36, 4), '#5b3318', .4 * s, .2 - i * .08, .42, 0, 0, 90 + (i ? 12 : -8) * s))]), P(boule(.065, 8), '#c2452b', 0, .31, .53), ...yeux(0, .45, .44, .2, .075), P(new T.TubeGeometry(new T.CatmullRomCurve3([[.35, -.7, -.15], [.8, -.68, .05], [.86, -.3, .05], [.72, -.08, .02]].map(p => new T.Vector3(...p))), 14, .1, 8), '#e88a3a'), ...[-.14, 0, .14].map(x => P(boite(.07, .22, .06, .03), '#b85a1c', x, .76, .3, -35))],
    bateau: () => [P(extr(trace(s => { s.moveTo(-.9, .12); s.lineTo(.95, .12); s.quadraticCurveTo(.75, -.5, .45, -.52); s.lineTo(-.5, -.52); s.quadraticCurveTo(-.85, -.4, -.9, .12); }), .62, .1), '#2b86dd', 0, -.3, 0), P(boite(1.9, .1, .66, .04), '#fff1dc', .02, -.17, 0), P(cyl(.045, .05, 1.35, 8), '#a8713c', .02, .4, 0), P(extr(trace(s => { s.moveTo(.1, 1.02); s.quadraticCurveTo(.55, .5, .84, -.04); s.lineTo(.1, -.04); s.closePath(); }), .1, .03), '#fff6ec'), P(extr(trace(s => { s.moveTo(-.06, .9); s.quadraticCurveTo(-.4, .5, -.62, -.04); s.lineTo(-.06, -.04); s.closePath(); }), .1, .03), '#f5512b'), P(boite(.28, .16, .03, .02), '#f5b53d', .17, 1.06, 0)],
    fusee: () => [P(tourne([[0, .9], [.14, .74], [.33, .34], [.38, -.05], [.33, -.46], [.24, -.6], [0, -.6]]), '#fff1dc'), P(tourne([[0, .92], [.145, .75], [.27, .48], [.28, .44]]), '#e2402a'), P(tore(.16, .045), '#e2402a', 0, .12, .36), P(boule(.15, 12), '#3d7fa8', 0, .12, .3, 0, 0, 0, 1, 1, .5), ...[0, 120, 240].map(a => { const g = P(extr(trace(s => { s.moveTo(.26, -.1); s.quadraticCurveTo(.72, -.3, .7, -.82); s.lineTo(.26, -.5); s.closePath(); }), .12, .04), '#e2402a'); g.rotateY((a - 30) * DEG); return g; }), P(cone(.2, .36, 12), '#f5b53d', 0, -.76, 0, 180), P(cone(.11, .24, 10), '#fff3b0', 0, -.72, .08, 180)],
    poisson: () => { const l = [P(boule(.62, 18), '#2b86dd', .08, 0, 0, 0, 0, 0, 1.15, .86, .6), P(extr(trace(s => { s.moveTo(-.5, 0); s.quadraticCurveTo(-.8, .2, -1, .5); s.quadraticCurveTo(-.86, 0, -1, -.5); s.quadraticCurveTo(-.8, -.2, -.5, 0); }), .16, .05), '#f5b53d'), P(extr(trace(s => { s.moveTo(-.3, .4); s.quadraticCurveTo(-.05, .86, .4, .66); s.lineTo(.4, .36); s.closePath(); }), .14, .05), '#f5b53d'), P(extr(trace(s => { s.moveTo(0, 0); s.quadraticCurveTo(-.45, -.05, -.42, -.34); s.quadraticCurveTo(-.1, -.3, 0, 0); }), .1, .04), '#f5b53d', .1, -.05, .38)]; for (const x of [-.18, .1]) l.push(P(tore(.48, .05, 360, 18), '#fff6ec', x, 0, 0, 0, 90, 0, .65, 1, 1)); l.push(P(boule(.15, 12), '#ffffff', .48, .14, .27), P(boule(.08, 10), '#1c1512', .53, .14, .38), P(tore(.1, .03, 150, 8), '#14406b', .66, -.16, .2, 0, 40, 200)); l.forEach(g => g.rotateY(-14 * DEG)); return l; },
    sapin: () => [P(cyl(.14, .17, .4, 10), '#8a5a33', 0, -.68, 0), ...[[.74, .7, -.28, '#2f7d4e'], [.58, .62, .12, '#38905a'], [.4, .56, .5, '#43a468']].map(([r, h, y, c]) => P(cone(r, h, 16), c, 0, y, 0)), P(extr(fEtoile(.2), .1, .03), '#ffc93c', 0, .86, 0), ...[[.4, -.44, .44, CORAIL], [-.42, -.42, .42, SOLEIL], [.02, -.1, .5, CREME], [.3, .02, .33, SOLEIL], [-.24, .32, .26, CORAIL]].map(([x, y, z, c]) => P(boule(.085, 8), c, x, y, z))],
    maison: () => { const l = [P(boite(1.15, .95, .9, .06), '#fff1dc', 0, -.37, 0), P(extr(trace(s => { s.moveTo(-.8, 0); s.lineTo(0, .78); s.lineTo(.8, 0); s.closePath(); }), 1.1, .06), '#c8442c', 0, .1, 0), P(boite(.22, .5, .22, .04), '#a8713c', .38, .62, -.1), P(boite(.3, .52, .08, .03), '#2f7d6e', -.22, -.58, .46), P(boule(.035, 6), '#ffc93c', -.13, -.6, .52), P(boite(.34, .32, .08, .03), '#3d7fa8', .26, -.3, .45), P(boite(.38, .05, .1, .02), '#fff', .26, -.3, .46), P(boite(.05, .36, .1, .02), '#fff', .26, -.3, .46)]; l.forEach(g => g.rotateY(-22 * DEG)); return l; },
    cactus: () => [P(tourne([[0, -.86], [.34, -.86], [.46, -.42], [.52, -.42], [.52, -.28], [0, -.28]]), '#d9683a'), P(capsule(.28, .72), '#4a9a5c', 0, .2, 0), ...[-1, 1].flatMap(s => [P(capsule(.13, .22, 10), '#4a9a5c', .36 * s, .1 + .12 * s, 0, 0, 0, 90), P(capsule(.13, .26, 10), '#56ab69', .52 * s, .28 + .12 * s, 0)]), P(boule(.15, 10), '#f58aa0', 0, .86, 0, 0, 0, 0, 1.2, .7, 1.2), P(boule(.07, 8), '#ffd24f', 0, .95, .03), ...yeux(0, .32, .26, .1, .05), sourire(0, .2, .28, .07), ...[[-.17, .58], [.16, .6], [0, 0], [-.2, .02], [.2, -.02]].map(([x, y]) => P(cone(.02, .1, 4), '#fff6ec', x, y, .27, 70))],
    glace: () => [P(cone(.42, 1, 16), '#d99a55', 0, -.42, 0, 180), ...[0, 1, 2].map(i => P(tore(.36 - i * .1, .022, 360, 18), '#b97a38', 0, -.1 - i * .24, 0, 90)), P(boule(.47, 18), '#f7c3cf', 0, .2, 0, 0, 0, 0, 1, .85, 1), P(boule(.37, 16), '#fff1dc', 0, .62, 0, 0, 0, 0, 1, .85, 1), P(boule(.12, 10), '#e2402a', .03, .98, 0), ...[[.2, .7, .28, CORAIL], [-.18, .76, .28, BLEU], [0, .58, .36, VERT], [-.28, .5, .2, SOLEIL]].map(([x, y, z, c], i) => P(capsule(.025, .09, 6), c, x, y, z, 0, 0, i * 50))],
    etoile: () => [P(extr(fEtoile(.95, .56), .42, .14), '#ffc93c', 0, 0, 0), ...yeux(0, .1, .22, .2, .085), sourire(0, -.06, .24, .13), ...[-1, 1].map(s => P(boule(.09, 8), '#ff9a6a', .36 * s, -.06, .2, 0, 0, 0, 1, .7, .4))],
  };
  const CHAPEAU = (x, y, z = 0, rz = 0) => [P(cone(.32, .7, 16), BLEU, x, y + .28, z, 0, 0, rz), P(boule(.13, 8), SOLEIL, x - Math.sin(rz * DEG) * .36, y + .64, z), P(tore(.31, .055, 360, 16), SOLEIL, x, y - .05, z, 90)];
  const taupe = () => [P(capsule(.62, .9, 20), '#7a5440', 0, -.1, 0), P(boule(.42, 16), '#a87a5e', 0, -.35, .36, 0, 0, 0, 1, 1.3, .7), P(boule(.34, 16), '#f3cdb0', 0, .22, .48, 0, 0, 0, 1.15, .75, .8), P(boule(.15, 12), '#f06a72', 0, .36, .78, 0, 0, 0, 1.2, .85, .8), ...[-.07, .07].map(x => P(boite(.12, .18, .05, .02), '#ffffff', x, .02, .7)), ...yeux(0, .5, .56, .25, .1), ...[-1, 1].flatMap(s => [P(boule(.2, 10), '#f3a58c', .6 * s, -.2, .42, 0, 0, 0, .9, 1, .6), ...[-1, 0, 1].map(i => P(capsule(.045, .1, 6), '#fbe3d2', .6 * s + i * .1, -.03, .5))]), P(new T.SphereGeometry(.66, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#f5b53d', 0, .86, -.16, -20, 0, 0, 1, .82, 1), P(cyl(.72, .74, .09, 22), '#e29a1c', 0, .9, -.12, -20), P(cyl(.17, .17, .14, 14), '#5b5046', 0, 1.26, .36, 62), P(boule(.14, 10), '#fff6c8', 0, 1.29, .41)];
  const herisson = () => { const l = [], al = graine(5); for (let i = 0; i < 64; i++) { const a = i * 137.5 * DEG, v = i / 64, h = 1 - 1.5 * v, r = Math.sqrt(Math.max(0, 1 - h * h)), x = Math.cos(a) * r, z = Math.sin(a) * r; if (z > .62 && h < .55) continue; const g = P(cone(.085, .42, 5), i % 3 ? '#5a3b2a' : '#c9a98a', 0, .21, 0), m = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(x, h, z).normalize()); g.applyQuaternion(m); g.translate(x * .66, .1 + h * .66, z * .56); l.push(g); } return [P(boule(.72, 18), '#6b4733', 0, .1, 0), P(boule(.54, 18), '#f6d9b4', 0, -.05, .34, 0, 0, 0, 1.05, .95, .8), P(boule(.24, 12), '#f6d9b4', 0, -.1, .74), P(boule(.11, 10), '#1c1512', 0, -.04, .97), ...yeux(0, .14, .71, .22, .085), ...[-1, 1].map(s => P(boule(.15, 10), '#e0ae84', .44 * s, .4, .42, 0, 0, 0, 1, 1, .5)), sourire(0, -.22, .88, .1), P(cyl(.5, .56, 1, 16), '#6b4733', 0, -.7, 0), ...l]; };
  const mouton = () => { const l = [], al = graine(3); for (const [x, y, z, r] of [[0, 0, 0, .52], [.4, .04, .05, .38], [-.42, .05, .05, .38], [.2, .32, .06, .34], [-.22, .32, .04, .34], [0, -.1, .3, .38], [.34, -.16, .24, .3], [-.34, -.16, .24, .3]]) l.push(P(boule(r, 10), al() > .5 ? '#fffaf0' : '#f6ecd9', x, y, z)); l.push(P(boule(.27, 12), '#4a3a34', .66, .18, .22, 0, 0, -18, 1.05, 1.15, .9), P(boule(.2, 8), '#fffaf0', .6, .42, .18), ...[-1, 1].map(s => P(boule(.11, 8), '#4a3a34', .62, .22, .22 + .28 * s, 0, 0, -30, 1.5, .6, .8)), P(boule(.05, 6), '#fff', .84, .25, .36), P(boule(.026, 6), '#111', .87, .25, .39), ...[[-.3, .2], [.3, .2], [-.25, -.1], [.28, -.1]].map(([x, z]) => P(cyl(.07, .07, .42, 6), '#4a3a34', x, -.5, z))); return l; };
  const baguette = (a, b) => { // le pain, du bout a au bout b, entre -2.5 et 2.5 ; un bout coupé montre la mie
    const R = .62, c = [], n = 26; for (let i = 0; i <= n; i++) { const x = mix(a, b, i / n), e = Math.max(0, Math.abs(x) - 1.7) / .8, r = R * Math.sqrt(Math.max(.0004, 1 - e * e)); c.push([r, x]); }
    const l = [P(tourne(c, 22), '#d8903f', 0, 0, 0, 0, 0, -90, 1)]; for (const s of [-2, -1.2, -.4, .4, 1.2, 2]) if (s > a + .25 && s < b - .25) l.push(P(capsule(.1, .62, 8), '#f4cf8f', s, .3, .42, -32, 0, -58, 1, 1, .5)); for (const [x, d] of [[a, -1], [b, 1]]) if (Math.abs(x) < 2.4) l.push(P(new T.CircleGeometry(c[x === a ? 0 : n][0] * .99, 22), '#fdeecb', x + d * .004, 0, 0, 0, 90 * d)); const g = moule(l, { ombre: .3 }); return g;
  };
  const POIDS = {}; // les jouets déjà moulés

  // --- Les étiquettes : plusieurs textes ou dessins dans une seule image ---
  function planche(s, n, cols, l, h, dessin) {
    const lignes = Math.ceil(n / cols), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = cols * l; c.height = lignes * h;
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; s.jeter.push(t);
    const p = { t, c, n, peindre(f = dessin) { x.clearRect(0, 0, c.width, c.height); for (let i = 0; i < n; i++) { x.save(); x.translate((i % cols) * l + l / 2, Math.floor(i / cols) * h + h / 2); x.beginPath(); x.rect(-l / 2, -h / 2, l, h); x.clip(); f(x, i, l, h); x.restore(); } t.needsUpdate = true; },
      /** Un rectangle qui montre la case i, de L sur H. */
      vue(i, L, H, g = new T.PlaneGeometry(L, H)) { const u = g.attributes.uv, a = i % cols, b = Math.floor(i / cols); for (let k = 0; k < u.count; k++) u.setXY(k, (a + u.getX(k)) / cols, 1 - (b + 1 - u.getY(k)) / lignes); return g; } };
    if (dessin) p.peindre(); return p;
  }
  function texte(x, t, taille, c = ENCRE, y = 0, large = 1e9) { x.font = `900 ${taille}px SG, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = c; const w = x.measureText(t).width; if (w > large) x.font = `900 ${taille * large / w}px SG, sans-serif`; x.fillText(t, 0, y + taille * .35); }

  async function ouvrir(jeton) {
    fermer(); await document.fonts.load('900 40px SG').catch(() => {}); if (jeton !== montage) return;
    const rendu = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }), toile = rendu.domElement;
    const s = { rendu, toile, dpr: Math.min(devicePixelRatio || 1, 2), jeter: [], tours: [], rid: 0, jusqua: 0, dernier: 0, lent: 0, ouvert: 0, H: 13, yb: -5, yt: 5, pret: false };
    rendu.setPixelRatio(s.dpr); rendu.toneMapping = T.NeutralToneMapping; rendu.toneMappingExposure = 1.02; rendu.shadowMap.enabled = true; rendu.shadowMap.type = T.PCFShadowMap; rendu.shadowMap.autoUpdate = false;
    toile.className = 'toile'; toile.setAttribute('aria-hidden', 'true'); toile.addEventListener('webglcontextlost', e => { e.preventDefault(); if (sc === s && etape === 'jeu') perdre(); }); toile.addEventListener('webglcontextrestored', () => { if (sc === s) ouvrir(montage).then(() => tic(performance.now())); });
    const scene = s.scene = new T.Scene(), oeil = s.oeil = new T.PerspectiveCamera(30, 1, 15, 44), pm = new T.PMREMGenerator(rendu), piece = new T.RoomEnvironment(); scene.environment = pm.fromScene(piece, .04).texture; scene.environmentIntensity = .42; s.jeter.push(scene.environment); pm.dispose(); piece.dispose();
    scene.add(new T.HemisphereLight('#fff6e6', '#d9a77a', 1.15)); const soleil = s.soleil = new T.DirectionalLight('#ffe9c8', 2.9); soleil.castShadow = true; soleil.position.set(-4, 6.5, 19); const o = soleil.shadow; o.mapSize.set(1024, 1536); o.radius = 4; o.bias = -.0006; o.normalBias = .03; o.intensity = .72; scene.add(soleil);
    s.grain = cuire(s, 512, 512, GRAIN); s.toileT = cuire(s, 512, 512, TOILE);
    const std = (x = {}) => new T.MeshStandardMaterial({ roughness: .5, vertexColors: true, ...x }); s.email = std(); s.bois = std({ map: s.grain, roughness: .62 }); s.velours = std({ roughness: .95, envMapIntensity: .35, side: T.DoubleSide }); s.noir = new T.MeshBasicMaterial({ color: '#24404a', toneMapped: false });
    s.image = (t, x = {}) => new T.MeshStandardMaterial({ map: t, roughness: .75, transparent: true, alphaTest: .02, ...x });
    s.plat = (color, x = {}) => new T.MeshBasicMaterial({ color, toneMapped: false, transparent: true, ...x });
    s.pose = (g, m, parent = scene, ombre = true) => { const a = new T.Mesh(g, m); a.castShadow = ombre; a.receiveShadow = true; parent.add(a); return a; };
    s.jouet = (nom, parent, e = 1) => { const a = s.pose(s.formes[nom], s.email, parent); a.scale.setScalar(e); return a; };
    s.formes = {}; for (const k in JOUETS) s.formes[k] = moule(JOUETS[k]()); const coiffe = (k, ...c) => { s.formes[k + '+'] = moule([...JOUETS[k](), ...CHAPEAU(...c)]); }; coiffe('canard', .24, .84, -.12, 6); coiffe('chat', 0, .88, 0, -8); coiffe('champignon', 0, .86, 0, 10); coiffe('cactus', 0, .9, 0, -8);
    s.formes.taupe = moule(taupe()); s.formes.herisson = moule(herisson()); s.formes.mouton = moule(mouton()); s.formes.baguette = baguette(-2.5, 2.5);
    theatre(s); await pause(0); if (jeton !== montage) { s.rendu.dispose(); return; }
    s.epreuves = {}; for (const k in EPREUVES) { const g = new T.Group(); scene.add(g); const x = { nom: k, g, ...CREER[k](s, g) }; s.epreuves[k] = x; const e = new T.Group(); x.embleme(e); x.emb = e; s.medaillon.add(e); await pause(0); if (jeton !== montage) { s.rendu.dispose(); return; } }
    sc = s; zone.prepend(toile); cadrer();
    try { await rendu.compileAsync(scene, oeil); } catch {} if (sc !== s) return;
    scene.traverse(x => { if (x.isMesh) { x.froid = x.frustumCulled; x.frustumCulled = false; } }); rendu.shadowMap.needsUpdate = true; rendu.render(scene, oeil); scene.traverse(x => { if (x.isMesh) x.frustumCulled = x.froid; }); // tout passe une fois par la carte graphique : rien à préparer pendant une épreuve
    for (const k in s.epreuves) { s.epreuves[k].g.visible = false; s.epreuves[k].emb.visible = false; } s.pancarte.visible = false; s.pret = true; rideau(0); rendre();
  }
  function fermer() {
    const s = sc; sc = null; if (!s) return; s.ferme = true; cancelAnimationFrame(s.rid);
    s.scene.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) m?.dispose(); if (o.isInstancedMesh) o.dispose(); }); for (const g of Object.values(s.formes)) g.dispose(); for (const x of s.jeter) x.dispose(); s.soleil.shadow.map?.dispose(); s.rendu.dispose(); s.rendu.forceContextLoss(); s.toile.remove();
  }

  /** Ce qui ne change pas d'une épreuve à l'autre : le plancher, le fond, le cadre, les ampoules, le rideau, la pancarte, les confettis. */
  function theatre(s) {
    const { scene } = s; s.cadre = new T.Group(); scene.add(s.cadre);
    const c = document.createElement('canvas'); c.width = 512; c.height = 896; s.fondC = c; s.fondT = new T.CanvasTexture(c); s.fondT.colorSpace = T.SRGBColorSpace; s.jeter.push(s.fondT);
    s.fond = s.pose(new T.PlaneGeometry(14, 24), new T.MeshStandardMaterial({ map: s.fondT, roughness: 1, envMapIntensity: 0, color: '#ecebe6' }), scene, false); s.fond.position.z = -4.4;
    s.sol = s.pose(moule([...Array(11)].map((_, i) => P(boite(1.06, .5, 7, .04), i % 2 ? '#c98d55' : '#d59c63', (i - 5) * 1.07, 0, -1.4)), { fil: true, ombre: 0 }), s.bois);
    s.ampoules = new T.InstancedMesh(new T.SphereGeometry(.115, 12, 9), new T.MeshBasicMaterial({ toneMapped: false }), 90); s.ampoules.frustumCulled = false; scene.add(s.ampoules); s.ampoules.setColorAt(0, new T.Color('#fff'));
    const plis = 9, L = 4.75, geo = new T.PlaneGeometry(L, 1, 126, 6), u = geo.attributes.position, k = new Float32Array(u.count * 3), a = new T.Color('#f2502e'), b = new T.Color('#9c2410'), or = new T.Color('#f0b04a'), v = new T.Color();
    const rangs = [1, .8, .55, .3, .0605, .06, 0]; for (let i = 0; i < u.count; i++) { const x = u.getX(i) / L + .5, y = rangs[Math.floor(i / 127)], f = Math.sin(x * plis * Math.PI * 2 + .6 * Math.sin(y * 3 + x * 9)) * .5 + .5; u.setXYZ(i, x * L, y, f * .32 + .05 * Math.sin(x * 50)); v.copy(b).lerp(a, .12 + .88 * f ** .8); if (y <= .06) v.copy(or).multiplyScalar(.55 + .5 * f); v.toArray(k, i * 3); } geo.setAttribute('color', new T.BufferAttribute(k, 3)); geo.computeVertexNormals();
    s.pans = [1, -1].map(d => { const m = s.pose(d > 0 ? geo : geo.clone(), s.velours, scene); m.position.z = .9; if (d < 0) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, L - p.getX(i)); m.geometry.computeVertexNormals(); } return m; }); // celui de gauche s'ouvre vers la gauche, l'autre vers la droite
    s.L = L;
    // la pancarte : une planche pendue à deux cordes, et un médaillon dessous
    s.pancarte = new T.Group(); scene.add(s.pancarte); s.pancarte.position.z = 1.75; s.titre = planche(s, 1, 1, 1024, 400); const corde = x => P(cyl(.05, .05, 9, 8), '#d9b679', x, 5.4, -.05);
    s.pose(moule([P(boite(7.9, 2.9, .36, .3), '#c98a4e', 0, 0, 0), P(boite(7.45, 2.45, .2, .2), '#fff3dd', 0, 0, .16), ...[-3.5, 3.5].map(x => P(boule(.13, 10), '#f5b53d', x, 1.02, .26)), ...[-3.5, 3.5].map(x => P(boule(.13, 10), '#f5b53d', x, -1.02, .26))], { fil: true, ombre: .08 }), s.bois, s.pancarte); s.pose(moule([corde(-2.9), corde(2.9)], { ombre: 0 }), s.email, s.pancarte);
    const t = new T.Mesh(new T.PlaneGeometry(6.9, 2.7), new T.MeshBasicMaterial({ map: s.titre.t, transparent: true, toneMapped: false })); t.position.z = .28; s.pancarte.add(t);
    s.medaillon = new T.Group(); s.pancarte.add(s.medaillon); s.medaillon.position.y = -4.9; s.pose(moule([P(cyl(.05, .05, 1.2, 8), '#d9b679', -1, 3.1, -.1), P(cyl(.05, .05, 1.2, 8), '#d9b679', 1, 3.1, -.1)], { ombre: 0 }), s.email, s.medaillon);
    s.pose(moule([P(cyl(2.95, 2.95, .34, 48), '#c98a4e', 0, 0, -.1, 90), P(cyl(2.66, 2.66, .2, 48), '#49b5a4', 0, 0, .04, 90), P(tore(2.8, .13, 360, 48), '#fff3dd', 0, 0, .1)], { ombre: .1 }), s.email, s.medaillon);
    s.papiers = new T.InstancedMesh(new T.PlaneGeometry(.26, .17), new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }), 90); s.papiers.frustumCulled = false; scene.add(s.papiers); s.confettis = []; s.papiers.setColorAt(0, new T.Color('#fff')); s.papiers.count = 90;
    s.m4 = new T.Matrix4(); s.v3 = new T.Vector3(); s.q4 = new T.Quaternion(); s.eu = new T.Euler(); s.co = new T.Color(); s.un = new T.Vector3(1, 1, 1); for (let i = 0; i < 90; i++) { s.papiers.setMatrixAt(i, s.m4.makeScale(0, 0, 0)); s.ampoules.setMatrixAt(i, s.m4); s.ampoules.setColorAt(i, s.co); }
  }
  /** Le cadre suit la forme de l'écran. */
  function cadrer() {
    const s = sc; if (!s || !zone) return; const W = zone.clientWidth, Hp = zone.clientHeight; if (!W || !Hp) return; s.W = W; s.Hp = Hp; const H = s.H = 10 * Hp / W, D = 26; s.yb = -H / 2 + 1.3; s.yt = H / 2 - 1.75;
    s.rendu.setSize(W, Hp); s.oeil.aspect = W / Hp; s.oeil.position.set(0, 1.1, D); s.oeil.lookAt(0, 0, 0); s.oeil.fov = 2 * Math.atan(H / 2 / Math.hypot(D, 1.1)) / DEG; s.oeil.updateProjectionMatrix(); s.oeil.updateMatrixWorld();
    const c = s.soleil.shadow.camera, m = H / 2 + 5; Object.assign(c, { left: -6.5, right: 6.5, top: m, bottom: -m, near: 5, far: 36 }); c.updateProjectionMatrix(); s.soleil.shadow.needsUpdate = true;
    for (const x of [...s.cadre.children]) { x.geometry.dispose(); s.cadre.remove(x); }
    const X = 4.12, b = -H / 2 + .78, h = H / 2 - .72, r = 1.5, ouverture = e => { const a = X + e, B = b - e, t = h + e, R = r + e * .6, p = new T.Path(); p.moveTo(-a, B); p.lineTo(a, B); p.lineTo(a, t - R); p.quadraticCurveTo(a, t, a - R, t); p.lineTo(-a + R, t); p.quadraticCurveTo(-a, t, -a, t - R); p.closePath(); return p; };
    const bord = fRect(13, H + 9, .1); bord.holes.push(ouverture(0)); const filet = new T.Shape(ouverture(.13).getPoints(8)); filet.holes.push(ouverture(.02)); const g1 = new T.ExtrudeGeometry(bord, { depth: .5, bevelThickness: .08, bevelSize: .08, bevelSegments: 2, curveSegments: 10 }), u = g1.attributes.uv, p = g1.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getY(i) * .12, p.getX(i) * .12);
    s.pose(moule([P(g1, '#a5f0e2', 0, 0, 1.3)], { fil: true, ombre: 0 }), s.bois, s.cadre); s.pose(moule([P(new T.ExtrudeGeometry(filet, { depth: .16, bevelThickness: .05, bevelSize: .05, bevelSegments: 2, curveSegments: 10 }), '#f0b04a', 0, 0, 1.84)], { ombre: 0 }), s.email, s.cadre);
    // le lambrequin : des festons de velours bordés d'or
    const lob = 6, l = 2 * X / lob, fest = []; for (let i = 0; i < lob; i++) { const x = -X + l * (i + .5); fest.push(P(boule(1, 20), i % 2 ? '#e2472a' : '#ee5230', x, h - .28, 1.1, 0, 0, 0, l * .53, .8, .3), P(tore(1, .075, 180, 18), '#f0b04a', x, h - .28, 1.2, 0, 0, 180, l * .52, .8, 1)); } s.pose(moule([P(boite(2 * X + .6, .9, .3, .1), '#d9431f', 0, h + .1, 1.05), ...fest], { ombre: .15 }), s.velours, s.cadre);
    const pts = ouverture(.27).getSpacedPoints(Math.round((2 * (2 * X + h - b)) / .78)), arc = pts.filter(a => a.y > b + .2).sort((a, c2) => Math.atan2(a.x, a.y - b) - Math.atan2(c2.x, c2.y - b)); s.nb = Math.min(90, arc.length);
    arc.slice(0, 90).forEach((a, i) => s.ampoules.setMatrixAt(i, s.m4.makeTranslation(a.x, a.y, 2))); s.ampoules.count = s.nb; s.ampoules.instanceMatrix.needsUpdate = true; eclairer(0);
    s.sol.position.y = s.yb - .25; s.fond.position.y = 0; for (const x of s.pans) { x.scale.y = H - 1.2; x.position.y = -H / 2 + .55; } rideau(s.ouvert); s.pancarte.position.y = s.repos = Math.min(H / 2 - 3.4, 4.1); rendre();
  }
  /** Les ampoules : n de 0 à 3, ce qui est allumé pendant les trois coups ; ou une ronde quand n vaut -1. */
  function eclairer(n, t = 0) { const s = sc; for (let i = 0; i < s.nb; i++) { const k = (i + .5) / s.nb, d = Math.abs(k - .5) * 2, on = n < 0 ? (i + Math.floor(t / 110)) % 3 === 0 : n >= 3 || 1 - d < n / 3; s.ampoules.setColorAt(i, s.co.set(on ? '#fff0b8' : '#b98a4a')); } s.ampoules.instanceColor.needsUpdate = true; }
  function rideau(k) { const s = sc; s.ouvert = k; const e = mix(1, .1, k), X = 4.68; s.pans.forEach((m, i) => { m.scale.x = e; m.position.x = i ? X - s.L * e : -X; }); if (jeu) jeu.g.position.z = -3 * (1 - k); } // fermé, le décor recule pour ne pas traverser le velours

  // ------------------------------------------------------------------ L'image
  const veiller = ms => { if (sc) { sc.jusqua = Math.max(sc.jusqua, performance.now() + ms); rendre(); } };
  function rendre() { const s = sc; if (s && !s.rid && !s.ferme && !document.hidden) s.rid = requestAnimationFrame(image); }
  /** Une petite animation de d millisecondes : f reçoit l'avancée, de 0 à 1. */
  function anime(d, f, { retard = 0, ease = sort, fin } = {}) { const s = sc; if (!s) return; const a = { t: performance.now() + retard, d, f, ease, fin }; s.tours.push(a); rendre(); return a; }
  const finir1 = () => { const s = sc; for (const a of s.tours.splice(0)) { a.f(1); a.fin?.(); } };
  function image(n) {
    const s = sc; if (!s || s.ferme) return; s.rid = 0; const dt = borne(n - s.dernier, 1, 50); if (etape === 'jeu' && n - s.dernier < 200) s.lent = s.lent * .95 + (n - s.dernier) * .05; s.dernier = n;
    if (signal) { signal = false; t0 = n; }
    for (let i = 0; i < s.tours.length; i++) { const a = s.tours[i], k = (n - a.t) / a.d; if (k < 0) continue; a.f(a.ease(Math.min(1, k)), k); if (k >= 1) { s.tours.splice(i--, 1); a.fin?.(); } }
    tic(n);
    if (sc !== s) return;
    if (jeu && (etape === 'jeu' || etape === 'fini')) { jeu.image?.(t0 ? n - t0 : 0, dt, n); if (etape === 'jeu' && t0 && !signal) surveiller(n - t0); }
    if (etape === 'annonce') s.pancarte.rotation.z = Math.sin(n / 260) * .02 * borne(1 - (n - s.tombe) / 1600, .15, 1);
    if (s.confettis.length) confettis(dt); if (s.ronde > n) eclairer(-1, n); else if (s.ronde) { s.ronde = 0; eclairer(0); }
    s.rendu.shadowMap.needsUpdate = s.lent < 24 || (s.tourO = !s.tourO); s.rendu.render(s.scene, s.oeil);
    if (etape === 'annonce' || etape === 'jeu' || etape === 'fini' && n - finMoi < 1500 || s.tours.length || s.confettis.length || s.ronde || n < s.jusqua) s.rid = requestAnimationFrame(image);
  }
  function fete(x, y, n = 40, force = 1) { const s = sc, C = [CORAIL, SOLEIL, BLEU, CREME, VERT]; if (!s) return; for (let i = 0; i < n && s.confettis.length < 90; i++) { const a = Math.random() * Math.PI * 2, v = (3 + Math.random() * 7) * force; s.confettis.push({ x, y, z: .8 + Math.random(), vx: Math.cos(a) * v, vy: Math.sin(a) * v + 4 * force, a: Math.random() * 6, b: Math.random() * 6, w: 4 + Math.random() * 8, t: 1.1 + Math.random() * .7, c: C[i % 5] }); } rendre(); }
  function confettis(dt) { const s = sc, d = dt / 1000; s.confettis = s.confettis.filter(c => (c.t -= d) > 0); for (let i = 0; i < 90; i++) { const c = s.confettis[i]; if (!c) { s.papiers.setMatrixAt(i, s.m4.makeScale(0, 0, 0)); continue; } c.vy -= 13 * d; c.vx *= 1 - 1.6 * d; c.vy *= 1 - .9 * d; c.x += c.vx * d; c.y += c.vy * d; c.a += c.w * d; s.papiers.setMatrixAt(i, s.m4.compose(s.v3.set(c.x, c.y, c.z), s.q4.setFromEuler(s.eu.set(c.a, c.b, c.a * .7)), s.un).scale(s.v3.setScalar(Math.min(1, c.t * 4)))); s.papiers.setColorAt(i, s.co.set(c.c)); } s.papiers.instanceMatrix.needsUpdate = true; if (s.papiers.instanceColor) s.papiers.instanceColor.needsUpdate = true; }

  // ------------------------------------------------------------------ Les doigts
  function plan(e) { const s = sc, r = s.toile.getBoundingClientRect(), v = s.v3.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2, .5).unproject(s.oeil), o = s.oeil.position, k = -o.z / (v.z - o.z); return [o.x + (v.x - o.x) * k, o.y + (v.y - o.y) * k]; }
  /** Où un point de la scène se voit sur le plan du jeu, z = 0, et à l'écran. */
  const visible = (x, y, z) => { const o = sc.oeil.position, k = o.z / (o.z - z); return [o.x + (x - o.x) * k, o.y + (y - o.y) * k]; };
  const ecran = (x, y, z = 0) => { const s = sc, v = s.v3.set(x, y, z).project(s.oeil), r = s.toile.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; };
  function bas(e) { if (e.cancelable) e.preventDefault(); if (etape !== 'jeu' || !t0 && !signal || !jeu.bas) return; const [x, y] = plan(e); jeu.bas(x, y, signal ? 0 : e.timeStamp - t0, e.pointerId); rendre(); }
  function bouge(e) { if (etape !== 'jeu' || !t0 || !jeu.bouge) return; const [x, y] = plan(e); jeu.bouge(x, y, e.timeStamp - t0, e.pointerId); }
  function leve(e) { if (etape === 'jeu') jeu?.leve?.(e.pointerId); }
  /** La cible touchée, avec de la marge autour : la plus proche l'emporte. */
  const touchee = (l, x, y, m = 0) => { let r = null, d = 1e9; for (const c of l) { if (!c.la) continue; const k = c.w ? Math.max(Math.abs(x - c.x) - c.w, Math.abs(y - c.y) - c.h, 0) : Math.max(0, Math.hypot(x - c.x, y - c.y) - c.r); if (k <= m && k < d) { d = k; r = c; } } return r; };

  function avancer(n, t, muet) { if (n <= fait) return; fait = Math.min(n, ep().but); if (!muet) vibrer(12); piste(0, fait / ep().but); aProg = { t: 'prog', k: q.k, n: fait, f: fautes }; if (fait >= ep().but) reussir(t); else vider(); }
  function fauter(x, y) { fautes++; son('pouet', .75, 1.05); vibrer([35, 40, 35]); const p = ecran(x, y), r = zone.getBoundingClientRect(), b = document.createElement('b'); b.textContent = '+1 s'; b.style.left = borne(p[0] - r.left, 50, r.width - 50) + 'px'; b.style.top = Math.max(70, p[1] - r.top - 20) + 'px'; $$('.rx-plus').append(b); b.animate([{ opacity: 0, transform: 'translate(-50%,-30%) scale(.5)' }, { opacity: 1, transform: 'translate(-50%,-60%) scale(1.15)', offset: .18 }, { opacity: 1, transform: 'translate(-50%,-80%) scale(1)', offset: .7 }, { opacity: 0, transform: 'translate(-50%,-140%) scale(1)' }], { duration: 900, easing: 'ease-out' }).onfinish = () => b.remove(); aProg = { t: 'prog', k: q.k, n: fait, f: fautes }; vider(); }
  const secouer = o => { const x = o.position.x; anime(260, (_, k) => { o.position.x = x + Math.sin(k * 22) * .16 * (1 - Math.min(1, k)); }, { fin: () => { o.position.x = x; } }); };
  const temps = ms => (ms / 1000).toFixed(3).replace('.', ',') + ' s', ecartDit = (nom, v) => nom === 'coupe' ? `${(v / 10).toFixed(1).replace('.', ',')} mm` : temps(v);

  function reussir(t, v) { const e = ep(); v = Math.round(v ?? t); if (!e.ecart && v < (e.mini || 0)) return rater('tot'); clore({ v: Math.max(0, v), f: e.ecart ? 0 : fautes, n: e.but }); const tot = v + 1000 * (e.ecart ? 0 : fautes); grand(e.ecart ? 'Écart ' + ecartDit(jeu.nom, v) : temps(tot), fautes && !e.ecart ? `dont ${fautes} s de faute${fautes > 1 ? 's' : ''}` : ''); son('ding', .5, 1.1); vibrer([20, 30, 45]); }
  function rater(x) { clore({ v: 0, f: fautes, n: fait, x }); grand(x === 'tot' ? 'Trop tôt !' : x === 'temps' ? 'Temps écoulé' : `${S.autre} a fini`); if (x === 'tot') { son('pouet', .9, .85); vibrer([60, 50, 60]); } }
  function clore(r) { etape = 'fini'; finMoi = performance.now(); aRes = { t: 'res', k: q.k, ...r }; aProg = null; essais = 0; vider(); }
  function grand(t, sous = '') { const g = $$('.rx-temps'); g.innerHTML = `${esc(t)}${sous ? `<small>${esc(sous)}</small>` : ''}`; g.classList.add('la'); if (!calme.matches) g.animate([{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.1)', opacity: 1, offset: .6 }, { transform: 'translate(-50%,-50%) scale(1)' }], { duration: 260, easing: 'ease-out' }); }
  /** L'autre a fini depuis un moment, ou le temps est passé : inutile de s'acharner. */
  function surveiller(t) {
    const e = ep(), base = jeu.nom === 'feu' && !jeu.vert ? -1e9 : t; if (base > (e.ecart && jeu.nom === 'aveugle' ? 6500 : DUREE)) return rater('temps');
    if (!e.ecart && q.lui?.total && base + 1000 * fautes > q.lui.total + 1200) rater('battu');
  }
  function piste(k, v) { const i = $$(k ? '.rx-piste .autre' : '.rx-piste .moi'); i.style.transform = `translateX(${v * (zone.clientWidth - 92)}px)`; }

  // ------------------------------------------------------------------ Le serveur
  function vider() {
    if (attente || !q || q.fini) return; const n = performance.now();
    if (aRes) { if (aRes.k !== q.k || q.moi || essais > 2) { aRes = null; return; } essais++; jouer('reflexes', aRes); return; }
    if (aProg && ep().but > 1) { if (aProg.k !== q.k || etape !== 'jeu') { aProg = null; return; } if (n - dernierProg < 280) return; dernierProg = n; const p = aProg; aProg = null; jouer('reflexes', p); }
  }
  const dire1 = (t, toutes) => { const n = performance.now(); if (attente || n - (dernier[t + cle] ?? -1e9) < toutes) return; dernier = { ...dernier, [t + cle]: n }; jouer('reflexes', { t, k: q.k }); };
  const perdre = () => { if (!q?.moi) dire1('gel', 1200); };
  function cache() {
    if (document.hidden) { if (q?.debut && !q.moi && !q.fini && !aRes && (etape === 'jeu' || etape === 'annonce')) { etape = 'perdu'; perdre(); } }
    else { ecarts = []; dernier = {}; rendre(); tic(performance.now()); }
  }

  function maj(v) {
    if (!v || !el || arret) return; if (v.h !== lu) { if (lu || q) { ecarts = [...ecarts.slice(-7), v.h - Date.now()]; decal = Math.max(...ecarts); } lu = v.h; }
    const c = `${v.id}/${v.k}`, premier = !q, rematch = q && q.id !== v.id, neuf = c !== cle; q = v; cle = c;
    if (premier) { vuBilan = v.avant?.k || 0; finiVu = !!v.fini; points = [...v.points]; }
    if (rematch) { vuBilan = 0; finiVu = false; points = [0, 0]; aRes = aProg = null; ranger(); }
    if (v.avant && v.avant.k !== vuBilan) { vuBilan = v.avant.k; bilan(v.avant); }
    else if (neuf && !premier && !rematch) { aRes = aProg = null; ranger(); son('rideau', .4); }
    majEntete(el, v, `Premier à ${v.options.buts}`); etoiles(); if (etape === 'jeu' || etape === 'fini') piste(1, v.lui?.total ? 1 : v.prog[0] / EPREUVES[v.nom].but);
    if (v.prog[1] > vuProg && etape === 'jeu') { const i = $$('.rx-piste .autre'); if (!calme.matches) i.animate([{ rotate: '0deg' }, { rotate: '-14deg' }, { rotate: '12deg' }, { rotate: '0deg' }], 320); } vuProg = v.prog[1];
    if (!v.fini || finiVu) majFin(el, v); tic(performance.now()); if (!attente) vider(); else setTimeout(vider, 0);
  }
  function etoiles() { [['.moi i', 0], ['.autre i', 1]].forEach(([s, k]) => { const o = $$('.rx-score ' + s), h = Array.from({ length: q.options.buts }, (_, i) => `<u class="${i < points[k] ? 'la' : ''}"></u>`).join(''); if (o.innerHTML !== h) { o.innerHTML = h; o.setAttribute('aria-label', `${points[k]} sur ${q.options.buts}`); } }); }

  /** Le rideau retombe, et tout est prêt pour la suite. */
  function ranger() {
    etape = 'attente'; depuis = performance.now(); $$('.rx-temps').classList.remove('la'); $$('.rx-piste').hidden = true; $$('.rx-bilan').hidden = true; if (!sc?.pret) return;
    const s = sc; finir1(); const de = s.ouvert; if (s.pancarte.visible) anime(200, k => { s.pancarte.position.y = s.repos + k * 14; }, { fin: () => { s.pancarte.visible = false; } }); if (de > 0) anime(RIDEAU, k => rideau(de * (1 - k)), { ease: doux, fin: () => { cacher(); } }); else cacher(); prepare = '';
  }
  const cacher = () => { if (jeu) jeu.g.visible = false; jeu = null; };

  function tic(n) {
    if (arret) return;
    if (!q || !el || !sc?.pret) { if (q && !sc && performance.now() - depuis > 600 && !$$('.rx-info').classList.contains('la')) info('On monte le théâtre…'); return; }
    if (q.fini) { if (!$$('.rx-bilan').hidden || etape === 'bilan') return; return info(''); }
    const t = q.debut && decal !== null ? maintenant() - q.debut : null, e = EPREUVES[q.nom];
    if (!S.present) absent ||= n; else absent = 0;
    if (!q.debut) { // on attend quelqu'un
      if (etape !== 'attente' && etape !== 'bilan') ranger(); if (!document.hidden && S.present) dire1('pret', 5000);
      return info(!S.present ? `${S.autre} est hors ligne. On reprend à son retour.` : n - depuis > 900 ? `On attend ${S.autre}…` : '');
    }
    if (t === null) return;
    const aMoi = !q.moi && !aRes;
    if (absent && n - absent > (q.moi || aRes ? 4000 : 900) && !document.hidden) { info(`${S.autre} est hors ligne…`); return dire1('gel', 1200); }
    if (aMoi && !document.hidden) {
      if (t > -600 && prepare !== cle && (etape === 'attente' || etape === 'bilan' || etape === 'perdu') && sc.ouvert < .01) preparer();
      if (etape !== 'annonce' && etape !== 'jeu' && etape !== 'fini') { if (t >= ANNONCE + 250 || etape === 'perdu') return perdre(); if (t >= 0 && prepare === cle) annoncer(t); }
      else if (etape === 'annonce') { while (sc.coups < 3 && t >= 380 + sc.coups * 440) { sc.coups++; frapper(sc.coups); } if (t >= ANNONCE - RIDEAU - 130 && !sc.leve) lever(); if (t >= ANNONCE) commencer(); }
      if (etape !== 'fini') info('');
    }
    if (q.moi || aRes) { if (etape === 'attente' || etape === 'fini' && n - finMoi > 900) info(q.lui ? '' : `On attend ${S.autre}…`); }
    if (t > ANNONCE + q.delai + (e.avant || 0) + DUREE + MARGE + 400) dire1('temps', 1500);
    vider();
  }

  // ------------------------------------------------------------------ Le déroulé d'une épreuve
  function preparer() {
    const s = sc; finir1(); cacher(); prepare = cle; jeu = s.epreuves[q.nom]; jeu.g.visible = true; for (const k in s.epreuves) s.epreuves[k].emb.visible = k === q.nom; fait = fautes = 0; t0 = 0; signal = false; vuProg = 0;
    if (s.lent > 23 && s.dpr > 1.25) { s.dpr = Math.max(1.25, s.dpr - .25); s.rendu.setPixelRatio(s.dpr); cadrer(); } s.lent = 16;
    const al = graine(q.graine); peindreFond(s, jeu.fond || {}); s.sol.visible = jeu.sol !== false; jeu.pret(al);
    const e = EPREUVES[q.nom]; s.titre.peindre((x, _, l) => { texte(x, e.titre, 136, SAPIN, e.sous ? -42 : 0, l - 30); if (e.sous) texte(x, e.sous, 74, '#c23a17', 112, l - 60); }); veiller(60);
  }
  function annoncer(t) {
    const s = sc; etape = 'annonce'; s.coups = t > 1400 ? 3 : 0; s.leve = false; s.tombe = performance.now(); rideau(0); $$('.rx-bilan').hidden = true; $$('.rx-temps').classList.remove('la'); info(''); eclairer(0); s.ronde = 0;
    poserTexte($$('.rx-dit'), `${EPREUVES[q.nom].titre}. ${EPREUVES[q.nom].sous || ''}`); s.pancarte.visible = true; s.medaillon.scale.setScalar(1); son('ressort', .35, .8);
    anime(360, k => { s.pancarte.position.y = s.repos + (1 - k) * 15; }, { ease: rebond });
  }
  function frapper(n) { const s = sc; eclairer(n); son(`tambour-${n}`, .95); vibrer(10 + n * 4); anime(260, (_, k) => { s.medaillon.scale.setScalar(1 + .09 * Math.sin(Math.min(1, k) * Math.PI)); }); }
  function lever() { const s = sc; s.leve = true; son('rideau', .55); anime(RIDEAU * .8, k => { s.pancarte.position.y = s.repos + k * 15; }, { ease: k => k * k, fin: () => { s.pancarte.visible = false; } }); anime(RIDEAU, k => rideau(k), { ease: doux, retard: RIDEAU * .25 }); }
  function commencer() {
    etape = 'jeu'; depart(); const p = $$('.rx-piste'), suivi = EPREUVES[jeu.nom].but > 1; p.hidden = !suivi; if (suivi) { p.querySelectorAll('i').forEach(i => { i.style.transition = 'none'; }); piste(0, 0); piste(1, 0); void p.offsetWidth; p.querySelectorAll('i').forEach(i => { i.style.transition = ''; }); }
    jeu.go?.();
  }
  /** Le signal est dessiné sur cette image : le chrono part à la suivante, quand elle est à l'écran. */
  const depart = () => { t0 = 0; signal = true; };

  // ------------------------------------------------------------------ Le résultat
  function bilan(a) {
    const j = montage, c = cle, attend = Math.max(0, finMoi + 750 - performance.now()), s = sc; etape = 'bilan'; aRes = aProg = null; info('');
    if (jeu && performance.now() - finMoi < 4000) { jeu.fin?.(a.g === 'moi'); }
    setTimeout(() => {
      if (j !== montage || !q || (cle !== c && etape !== 'bilan')) return; $$('.rx-temps').classList.remove('la'); $$('.rx-piste').hidden = true;
      if (sc?.pret) { const de = s === sc ? s.ouvert : 0; finir1(); son('rideau', .45, .9); if (de > 0) anime(VOLET, k => rideau(de * (1 - k)), { ease: doux, fin: cacher }); }
      const b = $$('.rx-bilan'), e = EPREUVES[a.nom], tot = r => r.ok ? r.v + 1000 * r.f : 0, [m, l] = [tot(a.moi), tot(a.lui)], mini = Math.min(...[a.moi, a.lui].filter(r => r.ok).map(tot)), gagne = a.g === 'moi';
      poserTexte(b.children[0], ''); b.className = 'rx-bilan ' + a.g; b.hidden = false;
      const rang = (k, r, v, nom) => { const o = b.children[k], f = o.children[1].firstChild, part = r.ok ? Math.max(.14, (mini + (e.ecart ? 15 : 0)) / (v + (e.ecart ? 15 : 0))) : e.but > 1 ? .1 + .6 * r.n / e.but : .1; poserTexte(o.children[0], nom); o.classList.toggle('devant', r.ok && v === mini); o.classList.toggle('rate', !r.ok);
        const txt = r.ok ? (e.ecart ? ecartDit(a.nom, v) : temps(v)) + (r.f ? `<small>dont ${r.f} s de faute${r.f > 1 ? 's' : ''}</small>` : e.ecart ? '<small>d’écart</small>' : '') : r.x === 'tot' ? 'Trop tôt' : e.but > 1 && e.but < 100 ? `${r.n} sur ${e.but}` : e.but === 100 ? `${r.n} %` : r.x === 'battu' ? 'Trop tard' : 'Rien'; const z = o.children[2]; z.innerHTML = txt;
        f.style.transform = `scaleX(${part})`; z.style.opacity = 1; if (!calme.matches) { f.animate([{ transform: 'scaleX(0)' }, { transform: `scaleX(${part})` }], { duration: 620, easing: 'linear', delay: 180, fill: 'backwards' }); z.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], { duration: 180, delay: 760, fill: 'backwards', easing: 'cubic-bezier(.3,1.6,.5,1)' }); } };
      rang(1, a.moi, m, 'Toi'); rang(2, a.lui, l, S.autre); poserTexte(b.children[3], '');
      if (!calme.matches) b.animate([{ transform: 'translate(-50%,-50%) translateY(-40px) scale(.9)', opacity: 0 }, { transform: 'translate(-50%,-50%)', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.2,1.4,.4,1)' }); son('bois', .5);
      setTimeout(() => {
        if (j !== montage || !q) return; const egal = a.g === 'nul'; points = [...q.points]; etoiles(); poserTexte(b.children[0], egal ? (a.moi.ok ? 'Égalité parfaite !' : 'Personne !') : gagne ? 'Point pour toi !' : `Point pour ${S.autre}`); poserTexte(b.children[3], egal && !q.fini ? 'On en joue une autre.' : ''); if (!calme.matches) b.children[0].animate([{ transform: 'scale(.5)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.3,1.8,.5,1)' });
        if (!egal) { const u = el.querySelectorAll(`.rx-score ${gagne ? '.moi' : '.autre'} .la`), d = u[u.length - 1]; if (d && !calme.matches) d.animate([{ transform: 'scale(3) rotate(-90deg)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.3,1.5,.5,1)' }); }
        if (gagne) { son('bravo', .55); vibrer([20, 40, 30]); if (sc) { sc.ronde = performance.now() + 1100; fete(0, 1.5, 44); } } else if (!egal) Sons.jouer('passe');
      }, 820);
      if (q.fini) setTimeout(() => { if (j === montage && q?.fini) { finiVu = true; majFin(el, q); } }, 1700);
      if (etape === 'bilan') depuis = performance.now();
    }, attend);
  }

  // ------------------------------------------------------------------ Les décors peints
  function peindreFond(s, { ciel = ['#bfeee4', '#f6f3d9'], collines = ['#8fcf9f', '#6dbb86'], nuages = 3, peindre } = {}) {
    const c = s.fondC, x = c.getContext('2d'), W = c.width, H = c.height, al = graine(7), g = x.createLinearGradient(0, H * .1, 0, H * .85); g.addColorStop(0, ciel[0]); g.addColorStop(1, ciel[1]); x.globalAlpha = 1; x.fillStyle = g; x.fillRect(0, 0, W, H);
    for (let i = 0; i < nuages; i++) { const X = W * (.22 + .28 * i), Y = H * (.27 + .09 * ((i * 2) % 3)), r = 20 + al() * 10; for (const [d, k, f] of [[5, 0, '#a9d8cf'], [0, 0, '#ffffff']]) { x.fillStyle = f; x.globalAlpha = d ? .35 : .92; x.beginPath(); for (const [a, b, e] of [[-1.5, .2, .8], [-.6, -.25, 1.1], [.5, -.1, 1], [1.4, .25, .75]]) { x.moveTo(X + a * r + e * r, Y + b * r + d); x.arc(X + a * r, Y + b * r + d, e * r, 0, 7); } x.fill(); } } x.globalAlpha = 1;
    collines.forEach((k, i) => { const y = H * (.6 + .08 * i); x.fillStyle = k; x.beginPath(); x.moveTo(0, H); x.lineTo(0, y); for (let a = 0; a <= W; a += 8) x.lineTo(a, y + Math.sin(a / 70 + i * 2.2) * 26 + Math.sin(a / 31 + i) * 7); x.lineTo(W, H); x.fill(); x.strokeStyle = '#ffffff55'; x.lineWidth = 5; x.stroke(); });
    peindre?.(x, W, H, al); x.globalAlpha = .05; for (let i = 0; i < 900; i++) { x.fillStyle = al() > .5 ? '#fff' : '#37584f'; x.fillRect(al() * W, al() * H, 20 + al() * 46, 1.4); } x.globalAlpha = 1; s.fondT.needsUpdate = true; // le grain du papier peint
  }
  const mur = (a, b) => ({ ciel: [a, b], collines: [], nuages: 0, peindre(x, W, H) { x.globalAlpha = .16; x.fillStyle = '#fff'; for (let j = 0; j < 20; j++) for (let i = 0; i < 9; i++) { x.beginPath(); x.arc((i + (j & 1) / 2) * 62, j * 48, 7, 0, 7); x.fill(); } x.globalAlpha = 1; } });
  const etageres = (s, g) => { const m = s.pose(moule([P(boite(9.4, .24, 1.5, .06), '#c98d55', 0, 0, 0), P(boite(9.4, .1, .1, .03), '#e9b27a', 0, .08, .76)], { fil: true, ombre: 0 }), s.bois, g); return m; };
  const surgir = (o, e, retard = 0) => { o.scale.setScalar(.001); anime(130, k => o.scale.setScalar(Math.max(.001, e * k)), { ease: rebond, retard }); };

  // ------------------------------------------------------------------ Les quinze épreuves
  // pret(al) : installer, rideau fermé ; go() : le signal ; bas(x, y, t) : un doigt se pose ; solution() : pour les essais automatiques
  const CREER = {
    feu(s, g) {
      const lampe = (c, parent) => { const m = new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0, roughness: .25 }), b = new T.Mesh(new T.SphereGeometry(1.25, 28, 20, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, .5), m); parent.add(b); return b; };
      const batir = p => { s.pose(moule([P(boite(3.9, 7.4, 1.1, .7), '#1f4a4a', 0, 0, 0), P(boite(4.3, 7.8, .5, .8), '#f5b53d', 0, 0, -.35), ...[1.75, -1.75].flatMap(y => [P(cyl(1.5, 1.5, .3, 32), '#0e2b2b', 0, y, .5, 90), P(new T.CylinderGeometry(1.52, 1.52, .9, 28, 1, true, Math.PI * .5, Math.PI), '#16393a', 0, y + .05, .95, 90)])], { ombre: .12 }), s.email, p); const r = lampe('#ff3b22', p), v = lampe('#2fd06f', p); r.position.set(0, 1.75, .6); v.position.set(0, -1.75, .6);
        const croix = s.pose(moule([45, -45].map(a => P(boite(1.5, .32, .12, .05), '#ffffff', 0, 1.75, 1.3, 0, 0, a)), { ombre: 0 }), s.email, p, false), fleche = s.pose(moule([P(extr(fFleche(.8), .12, .03), '#ffffff', 0, -1.75, 1.3, 0, 0, 90)], { ombre: 0 }), s.email, p, false); return { r, v, croix, fleche }; };
      const boitier = new T.Group(); g.add(boitier); const L = batir(boitier); s.pose(moule([P(cyl(.34, .4, 6, 16), '#35605f', 0, -6.4, -.3)]), s.email, boitier); const auto = s.jouet('voiture', g, 1.7), route = s.pose(moule([P(boite(11, .12, 2.6, .04), '#5f6b70'), ...[-4, -2, 0, 2, 4].map(x => P(boite(1, .14, .18, .02), '#fff3dd', x, .01, .1))], { ombre: 0 }), s.email, g); let mode = '';
      const o = {
        fond: { ciel: ['#9fe0ee', '#fdf1cf'], collines: ['#9ad4a6', '#73bd8a'], peindre(x, W, H) { [['#f7c9a0', 40, 130], ['#fff1dc', 130, 190], ['#f2a07c', 300, 170], ['#ffe2a8', 400, 120]].forEach(([c, X, h], i) => { x.fillStyle = c; x.fillRect(X, H * .74 - h, 82, h + 60); x.fillStyle = '#c8553a'; x.beginPath(); x.moveTo(X - 8, H * .74 - h); x.lineTo(X + 41, H * .74 - h - 46); x.lineTo(X + 90, H * .74 - h); x.fill(); x.fillStyle = '#6fa9bd'; for (let a = 0; a < 2; a++) for (let b = 0; b < 3; b++) x.fillRect(X + 16 + a * 32, H * .74 - h + 16 + b * 38, 18, 22); }); } },
        vert: false, allumer(c) { mode = c; o.vert = c === 'vert'; L.r.material.emissiveIntensity = c === 'rouge' ? 1.5 : 0; L.v.material.emissiveIntensity = c === 'vert' ? 1.7 : 0; L.r.material.color.set(c === 'rouge' ? '#ff3b22' : '#5a1f18'); L.v.material.color.set(c === 'vert' ? '#2fd06f' : '#17482f'); L.croix.visible = c === 'rouge'; L.fleche.visible = c === 'vert'; },
        pret() { o.allumer('rouge'); boitier.position.set(0, (s.yt + s.yb) / 2 + 1.1, -.6); boitier.scale.setScalar(.92); route.position.set(0, s.yb + .1, .2); auto.position.set(-2.4, s.yb + 1.15, .7); auto.scale.setScalar(1.35); },
        go() { o.debut = performance.now(); o.parti = false; },
        image(t, dt, n) { if (etape === 'jeu' && !o.vert && n - o.debut >= q.delai) { o.allumer('vert'); depart(); } if (!o.parti) auto.position.y = s.yb + 1.15 + Math.abs(Math.sin(n / 45)) * .035; },
        bas(x, y, t) { if (!o.vert || t < ep().mini) { secouer(boitier); return rater('tot'); } avancer(1, t); o.parti = true; son('klaxon', .5); anime(650, k => { auto.position.x = -2.4 + k * 9; auto.rotation.z = .12 * (1 - k); }, { ease: k => k * k, fin: () => { auto.rotation.z = 0; } }); fete(0, boitier.position.y - 1.6, 26); },
        solution: () => o.vert && t0 && performance.now() - t0 > 140 ? [{ t: 'tap', x: 0, y: 0 }] : [],
        embleme(p) { const b = new T.Group(); p.add(b); b.scale.setScalar(.58); b.position.z = .5; const K = batir(b); K.r.material.color.set('#5a1f18'); K.v.material.emissiveIntensity = 1.4; K.croix.visible = false; },
      }; return o;
    },

    taupes(s, g) {
      const bandes = [], N = 4; // quatre rangs partout : les deux téléphones ont exactement le même jardin
       for (let i = 0; i < N; i++) { const b = trace(c => { c.moveTo(-5.4, -4.4); c.lineTo(-5.4, 0); for (let x = -5.4; x < 5.4; x += .45) { const h = .16 + .14 * Math.sin(x * 2.3 + i * 2); c.quadraticCurveTo(x + .1, h + .24, x + .2, h); c.quadraticCurveTo(x + .33, h + .3, x + .45, h * .7); } c.lineTo(5.4, -4.4); c.closePath(); }), f = [P(extr(b, .3, .04), ['#7cc06a', '#6cb35f', '#5da555', '#4f974d', '#438a46'][i])]; const al = graine(20 + i); for (let k = 0; k < 7; k++) { const x = -4 + k * 1.35 + al() * .5, c = [CORAIL, SOLEIL, CREME][k % 3], y = -.5 - al() * .9; for (let a = 0; a < 5; a++) f.push(P(boule(.1, 6), c, x + Math.cos(a * 72 * DEG) * .12, y + Math.sin(a * 72 * DEG) * .12, .18, 0, 0, 0, 1, 1, .5)); f.push(P(boule(.07, 6), c === SOLEIL ? CREME : SOLEIL, x, y, .22)); } for (const x of [-2.9, 0, 2.9]) f.push(P(boule(1, 16), '#8a5b3a', x, -.12, .1, 0, 0, 0, 1.3, .34, .5), ...[-.9, -.3, .4, 1].map((d, j) => P(boule(.17, 7), '#75492c', x + d, .08 + .07 * (j % 2), .42))); bandes.push(s.pose(moule(f, { ombre: .3 }), s.email, g)); }
      const trous = Array.from({ length: 2 }, () => ({ t: s.jouet('taupe', g), h: s.jouet('herisson', g) })), maillet = new T.Group(); g.add(maillet); s.pose(moule([P(cyl(.62, .62, 1.5, 22), CORAIL, 0, 0, 0, 0, 0, 90), P(cyl(.66, .66, .16, 22), SOLEIL, .62, 0, 0, 0, 0, 90), P(cyl(.66, .66, .16, 22), SOLEIL, -.62, 0, 0, 0, 0, 90), P(cyl(.13, .15, 2.6, 10), '#d9a86a', 0, -1.6, 0)]), s.email, maillet);
      let places = [], files = [], up = [];
      const o = {
        fond: { ciel: ['#a7e4ee', '#fbf4d2'], collines: ['#a6dba0', '#8ccb86'] },
        pret(al) {
          const nb = N, pas = (s.yt - s.yb - 1.1) / nb; places = []; bandes.forEach((b, i) => { b.position.set(0, s.yt - 1.1 - pas * (i + .68), -3.2 + i * 1.2); for (const x of [-2.9, 0, 2.9]) places.push([x, b.position.y, b.position.z]); });
          files = [0, 1].map(k => { const l = []; let d = -1; for (let i = 0; i < 40; i++) { let p; do p = (al() * places.length | 0); while (p % 2 !== k || p === d); d = p; l.push([p, al() < (k ? .5 : .16) ? 'h' : 't']); } return l; }); up = [0, 1].map(k => ({ k, i: -1, de: 0, y: 0, etat: 'bas' })); trous.forEach(x => { x.t.scale.setScalar(.001); x.h.scale.setScalar(.001); }); maillet.scale.setScalar(.001);
        },
        sortir(u, t) { u.i++; u.de = t; u.etat = 'la'; const [p, type] = files[u.k][u.i], [x, y, z] = places[p], m = trous[u.k]; u.type = type; u.m = m[type]; (type === 't' ? m.h : m.t).scale.setScalar(.001); u.m.scale.set(1.08, 1.08, .62); u.m.rotation.z = 0; u.x = x; u.sol = y; u.m.position.set(x, y - 1.6, z - .8); [u.px, u.py] = visible(x, y + .55, z - .5); son('pop', .28, u.type === 't' ? 1 : .8); },
        go() { up.forEach(u => o.sortir(u, 0)); },
        image(t) { for (const u of up) { if (!u.m) continue; const d = t - u.de; if (u.etat === 'la') { const reste = u.type === 't' ? 1150 : 850, h = d < 110 ? rebond(d / 110) : d > reste ? 1 - (d - reste) / 120 : 1; u.m.position.y = u.sol - 1.6 + 2.15 * Math.max(0, h); u.m.rotation.z = Math.sin(t / 130 + u.k * 2) * .05; if (d > reste + 120 && etape === 'jeu') o.sortir(u, t); } else if (u.etat === 'plat') { const k = Math.min(1, d / 170); u.m.scale.set(1.08 + .3 * (1 - k), 1.08 * (.5 - .3 * k), .5); u.m.position.y = u.sol + .1 - k * 1.8; if (k === 1 && etape === 'jeu') o.sortir(u, t); } } },
        bas(x, y, t) {
          const u = up.find(u => u.etat === 'la' && t - u.de > 25 && Math.abs(x - u.px) < 1.5 && Math.abs(y - u.py) < 1.5); maillet.scale.setScalar(1); maillet.position.set(x + .5, y + .5, 2.2); anime(190, (_, k) => { maillet.rotation.z = k < .35 ? -.9 + k / .35 * 1.15 : .25 - (k - .35) * .6; if (k >= 1) maillet.scale.setScalar(.001); });
          if (!u) return son('maillet', .35, .8); son('maillet', .8); if (u.type === 'h') { fauter(u.px, u.py); u.etat = 'plat'; u.de = t; return; } son('couic', .55, 1.1); u.etat = 'plat'; u.de = t; fete(u.px, u.py + .4, 9, .6); avancer(fait + 1, t);
        },
        solution: () => up.filter(u => u.etat === 'la' && u.type === 't' && performance.now() - t0 - u.de > 120).slice(0, 1).map(u => ({ t: 'tap', x: u.px, y: u.py })),
        embleme(p) { const m = s.jouet('taupe', p, 1.75); m.position.set(0, -.3, .7); },
      }; return o;
    },

    intrus(s, g) {
      const rayons = Array.from({ length: 5 }, () => etageres(s, g)), pieces = Array.from({ length: 20 }, () => s.jouet('canard', g)), SORTES = [['canard', 'miroir'], ['canard', 'chapeau'], ['chat', 'chapeau'], ['poisson', 'miroir'], ['voiture', 'miroir'], ['champignon', 'chapeau'], ['cactus', 'chapeau'], ['fusee', 'penche'], ['bateau', 'miroir'], ['glace', 'penche']]; let tours = [], cibles = [];
      const o = {
        fond: mur('#9fe3d6', '#c9f0e2'),
        pret(al) { const pas = (s.yt - s.yb) / 5; o.pas = pas; rayons.forEach((r, i) => r.position.set(0, s.yt - pas * (i + 1) + .12, -1)); tours = melange(SORTES, al).slice(0, 2).map(x => ({ x, bon: al() * 20 | 0 })); cibles = pieces.map((m, i) => { const x = (i % 4 - 1.5) * 2.12, y = s.yt - pas * (Math.floor(i / 4) + 1) + .24; m.position.set(x, y, -.7); m.scale.setScalar(.001); const [X, Y] = visible(x, y + .8, -.7); return { m, i, x: X, y: Y, w: 1.02, h: pas / 2, la: true }; }); },
        poser(n) { const { x: [k, type], bon } = tours[n]; o.bon = bon; pieces.forEach((m, i) => { const lui = i === bon; m.geometry = s.formes[lui && type === 'chapeau' ? k + '+' : k]; const e = Math.min(1, o.pas / (type === 'chapeau' ? 2.9 : 2.5)); m.rotation.set(0, 0, lui && type === 'penche' ? .5 : 0); m.position.y = cibles[i].y0 ??= m.position.y; m.scale.setScalar(.001); anime(130, v => { m.scale.set(e * v * (lui && type === 'miroir' ? -1 : 1), e * v, e * v); }, { ease: rebond }); m.position.y = s.yt - o.pas * (Math.floor(i / 4) + 1) + .24 + .87 * e; cibles[i].la = true; }); son('pop', .5); },
        go() { o.poser(0); },
        bas(x, y, t) { const c = touchee(cibles, x, y); if (!c) return; if (c.i !== o.bon) { secouer(c.m); return fauter(x, y); } son('canard', .6, 1.1); fete(c.x, c.y, 16, .7); const n = fait; avancer(fait + 1, t); if (n === 0) o.poser(1); else anime(420, (_, k) => { c.m.position.y += Math.sin(Math.min(1, k) * Math.PI * 2) * .12; }); },
        solution: () => [{ t: 'tap', x: cibles[o.bon].x, y: cibles[o.bon].y }],
        embleme(p) { [-1.35, 0, 1.35].forEach((x, i) => { const m = s.jouet('canard', p, 1.05); m.position.set(x * 1.1, i === 1 ? -.1 : 0, .6); if (i === 1) m.scale.x *= -1; }); },
      }; return o;
    },

    ordre(s, g) {
      const pl = planche(s, 9, 3, 200, 200, (x, i) => { texte(x, String(i + 1), 168, i % 2 ? '#1d5e8f' : '#b5330f', i === 5 || i === 8 ? -14 : 0); if (i === 5 || i === 8) { x.fillRect(-46, 66, 92, 13); } }), mat = s.image(pl.t), C = ['#ffe2a8', '#fff1dc', '#bfeadf'], cubes = Array.from({ length: 9 }, (_, i) => { const a = new T.Group(); g.add(a); s.pose(moule([P(boite(1.75, 1.75, 1.2, .22), C[i % 3]), P(boite(1.5, 1.5, .1, .16), '#fffaf0', 0, 0, .6)], { fil: true, ombre: .12 }), s.bois, a); const f = new T.Mesh(pl.vue(i, 1.35, 1.35), mat); f.position.z = .67; f.receiveShadow = true; a.add(f); return a; }); let cibles = [];
      const o = {
        fond: mur('#ffd9a0', '#ffeecb'),
        pret(al) { const haut = s.yt - s.yb, lig = 4, cases = melange([...Array(lig * 3).keys()], al).slice(0, 9), h = haut / lig; cibles = cubes.map((m, i) => { const c = cases[i], x = (c % 3 - 1) * 2.85 + (al() - .5) * .85, y = s.yt - h * (Math.floor(c / 3) + .5) + (al() - .5) * Math.max(0, h - 1.95); m.position.set(x, y, -.6); m.rotation.set(0, 0, (al() - .5) * .5); m.scale.setScalar(.001); const [X, Y] = visible(x, y, 0); return { m, i, x: X, y: Y, r: 1.05, la: true }; }); },
        go() { cubes.forEach(m => surgir(m, 1)); son('pop', .5); },
        bas(x, y, t) { const c = touchee(cibles, x, y, .25); if (!c) return; if (c.i !== fait) { secouer(c.m); return fauter(x, y); } c.la = false; son('bois', .8, .9 + fait * .07); const z = c.m.rotation.z, Y = c.m.position.y; anime(330, k => { c.m.position.y = Y + Math.sin(k * 2.2) * 1.1; c.m.rotation.set(0, k * 4, z); c.m.scale.setScalar(Math.max(.001, 1 - k)); }, { ease: k => k }); avancer(fait + 1, t); },
        solution: () => [{ t: 'tap', x: cibles[fait].x, y: cibles[fait].y }],
        embleme(p) { [0, 1, 2].forEach(i => { const a = new T.Group(); p.add(a); a.position.set((i - 1) * 1.55, (i - 1) * .55, .6); a.rotation.z = (1 - i) * .14; a.scale.setScalar(.82); s.pose(moule([P(boite(1.75, 1.75, 1.2, .22), C[i % 3]), P(boite(1.5, 1.5, .1, .16), '#fffaf0', 0, 0, .6)], { fil: true, ombre: .12 }), s.bois, a); const f = new T.Mesh(pl.vue(i, 1.35, 1.35), mat); f.position.z = .67; a.add(f); }); },
      }; return o;
    },

    forme(s, g) {
      const MOTS = ['CŒUR', 'ÉTOILE', 'ROND', 'CARRÉ'], geo = [() => moule([P(extr(fCoeur(2.2), 1, .22), '#f0553a')]), () => moule([P(extr(fEtoile(2.6, .58), 1, .2), '#ffc93c')]), () => moule([P(extr(fRond(2.1), 1, .22), '#3b93e0')]), () => moule([P(extr(fRect(3.9, 3.9, .25), 1, .22), '#4db578')])].map(f => f()); s.formes.fcoeur = geo[0]; s.formes.fetoile = geo[1]; s.formes.frond = geo[2]; s.formes.fcarre = geo[3];
      const pl = planche(s, 4, 2, 420, 150, (x, i) => texte(x, MOTS[i], 118, SAPIN, 4, 390)), mat = s.image(pl.t), plaque = (l, h, c) => moule([P(boite(l, h, .4, .2), c)], { fil: true, ombre: .18 });
      const bloc = new T.Group(); g.add(bloc); const gros = geo.map(x => s.pose(x, s.email, bloc)), et = new T.Group(); bloc.add(et); et.position.set(0, -.1, .75); et.rotation.z = -.08; s.pose(plaque(3.5, 1.1, '#fff3dd'), s.bois, et); const mots = MOTS.map((_, i) => { const m = new T.Mesh(pl.vue(i, 2.8, 1), mat); m.position.z = .22; et.add(m); return m; });
      const boutons = MOTS.map((_, i) => { const a = new T.Group(); g.add(a); s.pose(plaque(4, 1.7, '#a9e6da'), s.bois, a); const m = new T.Mesh(pl.vue(i, 3.4, 1.21), mat); m.position.z = .22; a.add(m); return a; }); let suite = [], cibles = [];
      const o = {
        fond: mur('#ffcfae', '#ffe9cd'),
        pret(al) { suite = []; let d = -1; for (let i = 0; i < 5; i++) { let f, m; do f = al() * 4 | 0; while (f === d); do m = al() * 4 | 0; while (m === f); d = f; suite.push([f, m]); } cibles = boutons.map((b, i) => { const x = (i % 2 - .5) * 4.3, y = s.yb + .95 + (i < 2 ? 2 : 0); b.position.set(x, y, 0); b.scale.setScalar(1); const [X, Y] = visible(x, y, .2); return { b, i, x: X, y: Y, w: 2.05, h: .97, la: true }; }); bloc.position.set(0, (s.yt + s.yb + 4) / 2, -.6); o.ech = Math.min(1.2, (s.yt - s.yb - 4.2) / 5.2); bloc.scale.setScalar(.001); },
        poser(n) { gros.forEach((m, i) => { m.visible = i === suite[n][0]; }); mots.forEach((m, i) => { m.visible = i === suite[n][1]; }); surgir(bloc, o.ech); },
        go() { o.poser(0); son('pop', .5); },
        bas(x, y, t) { const c = touchee(cibles, x, y, .1); if (!c) return; anime(160, (_, k) => { c.b.position.z = -.3 * Math.sin(Math.min(1, k) * Math.PI); }); if (c.i !== suite[fait][0]) { secouer(c.b); return fauter(x, y); } son('bois', .8, 1 + fait * .08); son('pop', .4, 1.1); avancer(fait + 1, t); if (fait < 5) o.poser(fait); else fete(bloc.position.x, bloc.position.y, 30); },
        solution: () => [{ t: 'tap', x: cibles[suite[fait][0]].x, y: cibles[suite[fait][0]].y }],
        embleme(p) { const a = new T.Group(); p.add(a); a.position.z = .6; a.scale.setScalar(.92); s.pose(geo[0], s.email, a); s.pose(plaque(3.5, 1.1, '#fff3dd'), s.bois, a).position.z = .75; const m = new T.Mesh(pl.vue(2, 2.8, 1), mat); m.position.z = .98; a.add(m); },
      }; return o;
    },

    coupe(s, g) {
      const table = s.pose(moule([P(boite(11, .5, 3, .1), '#e2b27a', 0, 0, 0), P(boite(11, .2, .2, .06), '#fff3dd', 0, .2, 1.5), ...[-4, -2, 0, 2, 4].map(x => P(boite(1.9, 6.4, .2, .1), '#8fe0d2', x, -3.5, 1.1))], { fil: true, ombre: .1 }), s.bois, g), pain = s.pose(s.formes.baguette, s.email, g), bouts = [0, 1].map(() => s.pose(s.formes.baguette, s.email, g));
      const lameG = () => moule([P(extr(trace(c => { c.moveTo(-1.5, 2.3); c.lineTo(1.5, 2.3); c.lineTo(1.5, .7); c.lineTo(-1.5, 0); c.closePath(); }), .12, .03), '#e9f1f2', 0, 0, 0, 0, 62), P(boite(3.3, .62, .5, .2), CORAIL, 0, 2.5, 0, 0, 62), P(cyl(.2, .2, 1.1, 14), '#b5330f', 0, 3.2, 0), P(boule(.42, 16), SOLEIL, 0, 3.95, 0)], { ombre: .1 }), lame = s.pose(lameG(), new T.MeshStandardMaterial({ vertexColors: true, roughness: .28, metalness: .25 }), g);
      const guides = s.pose(moule([P(cyl(.16, .2, 12, 12), '#a8713c', 0, 6, -1.7), P(boite(.1, .06, 3, .02), '#7c4a22', 0, .1, .3), P(boite(.1, .5, .06, .02), '#7c4a22', 0, -.2, 1.84)]), s.email, g); let v = 6, sens = 1, coupe = 0;
      const o = {
        fond: mur('#ffdba8', '#fff0d2'),
        pret(al) { o.y = mix(s.yb, s.yt, .4); table.position.set(0, o.y - .9, -.2); v = 4.6 + al() * 2; sens = al() < .5 ? -1 : 1; o.attend = 300 + al() * 700; pain.position.set(-8, o.y, 0); pain.visible = true; bouts.forEach(b => { b.visible = false; }); lame.position.set(0, o.y + 1.5, 0); guides.position.set(0, o.y - .67, 0); coupe = 0; },
        x(t) { const long = 13.5, d = Math.max(0, t - o.attend) / 1000 * v, n = Math.floor(d / long), k = d - n * long; return (k - long / 2) * (n & 1 ? -sens : sens); },
        image(t) { if (!o.fini && t) pain.position.x = o.x(t); pain.position.y = o.y + Math.abs(Math.sin(t / 90)) * .03; },
        go() { o.fini = false; },
        bas(_, __, t) { if (o.fini || t < coupe) return; const x = o.x(t), bon = Math.abs(x) < 2.5; son('lame', .9); vibrer(20); anime(70, k => { lame.position.y = o.y + 1.5 - 2.1 * k; }); anime(260, k => { lame.position.y = o.y - .6 + 2.1 * k; }, { retard: 330, ease: doux }); if (!bon) { coupe = t + 650; return son('bois', .5, .7); }
          o.fini = true; son('tranche', .7); pain.visible = false; bouts.forEach((b, i) => { b.visible = true; b.geometry = i ? baguette(-x, 2.5) : baguette(-2.5, -x); b.position.set(x, o.y, 0); anime(380, k => { b.position.x = x + (i ? 1 : -1) * .55 * k; b.rotation.z = (i ? -1 : 1) * .05 * k; }); }); fete(0, o.y + .3, 14, .5); fait = 1; reussir(t, Math.min(2500, Math.abs(x) * 1000)); },
        solution: () => { const x = o.x(performance.now() - t0); return !o.fini && Math.abs(x) < .35 ? [{ t: 'tap', x: 0, y: 2 }] : []; },
        embleme(p) { const a = s.pose(s.formes.baguette, s.email, p); a.scale.setScalar(.85); a.position.set(0, -.75, .6); const l = s.pose(lameG(), lame.material, p); l.scale.setScalar(.8); l.position.set(0, -.3, .8); l.rotation.y = -.35; },
      }; return o;
    },

    moutons(s, g) {
      const N = 11, troupe = [0, 1].map(() => Array.from({ length: N }, () => s.jouet('mouton', g, .76))), pre = [0, 1].map(k => s.pose(new T.PlaneGeometry(4.9, 1), new T.MeshStandardMaterial({ color: k ? '#9bd078' : '#8ac46c', roughness: 1, map: s.toileT }), g, false)), barriere = s.pose(moule([...Array(34)].map((_, i) => P(boule(.34 + .07 * (i % 3), 8), ['#3f8f4c', '#4da05a', '#357d42'][i % 3], .1 * Math.sin(i * 2.1), i * .5 - 8.25, 0, 0, 0, 0, 1, .9, .9)).concat([...Array(9)].map((_, i) => P(boule(.11, 7), i & 1 ? CREME : CORAIL, .2 * Math.sin(i * 5), i * 1.9 - 7.6, .36))), { ombre: 0 }), s.email, g); let tours = [], cibles = [];
      const o = {
        fond: {}, pret(al) { const h = s.yt - s.yb + 1.4, m = (s.yt + s.yb) / 2; o.e = h > 14 ? .86 : .76; pre.forEach((p, k) => { p.scale.y = h + 2; p.position.set(k ? 2.45 : -2.45, m, -1.6); }); barriere.position.set(0, m, -.9); barriere.scale.y = h / 17;
          tours = Array.from({ length: 3 }, (_, i) => { const d = 3 - (al() * 2 | 0), a = 4 + i + (al() * 2.5 | 0), bon = al() < .5 ? 0 : 1, n = bon ? [a, Math.min(N, a + d)] : [Math.min(N, a + d), a]; return { bon, places: n.map(c => melange([...Array(15).keys()], al).slice(0, c).map(p => [(p % 3 - 1) * 1.26 + (al() - .5) * .2, (Math.floor(p / 3) - 2) * (h - 1.9) / 5 + (al() - .5) * .5, al() < .5 ? 1 : -1])) }; }); troupe.flat().forEach(x => x.scale.setScalar(.001)); cibles = [0, 1]; },
        poser(n) { const m = (s.yt + s.yb) / 2; troupe.forEach((l, k) => l.forEach((x, i) => { const p = tours[n].places[k][i]; x.scale.setScalar(.001); if (!p) return; x.position.set((k ? 2.28 : -2.28) + p[0], m + p[1], -.9 - p[1] * .05); x.rotation.z = 0; anime(130, v => x.scale.set(o.e * v * p[2], o.e * v, o.e * v), { ease: rebond }); })); },
        go() { o.poser(0); son('pop', .5); },
        bas(x, y, t) { const k = x < 0 ? 0 : 1, l = troupe[k]; if (k !== tours[fait].bon) { l.forEach((a, i) => tours[fait].places[k][i] && secouer(a)); return fauter(x, y); } son('mouton', .6, 1 + fait * .08); const n = fait; avancer(fait + 1, t); if (n < 2) o.poser(n + 1); else l.forEach((a, i) => { const Y = a.position.y; anime(420, (_, k) => { a.position.y = Y + Math.abs(Math.sin(Math.min(1, k) * Math.PI * 2)) * .5; }, { retard: i * 18 }); }); },
        solution: () => [{ t: 'tap', x: tours[fait].bon ? 2.4 : -2.4, y: 0 }],
        embleme(p) { [[-1.25, -.5, 1.05], [.95, .75, .85], [1.1, -.85, .95]].forEach(([x, y, e]) => { const m = s.jouet('mouton', p, e * 1.15); m.position.set(x, y, .6); }); },
      }; return o;
    },

    fleches(s, g) {
      const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]], pl = planche(s, 1, 1, 620, 130, x => texte(x, 'À L’ENVERS', 104, '#ffffff', 4, 600)), mat = s.image(pl.t);
      const tuile = parent => { const a = new T.Group(); parent.add(a); const n = new T.Group(), r = new T.Group(); a.add(n, r); s.pose(moule([P(boite(5.4, 5.4, .7, .5), '#fff3dd'), P(boite(4.8, 4.8, .2, .4), '#a9e6da', 0, 0, .3)], { fil: true, ombre: .1 }), s.bois, n); const f = s.pose(moule([P(extr(fFleche(1.9), .5, .1), '#12716a', 0, 0, .6)], { ombre: 0 }), s.email, n);
        s.pose(moule([P(boite(5.4, 5.4, .7, .5), '#7c1f0c'), P(boite(4.8, 4.8, .2, .4), '#f0553a', 0, 0, .3)], { fil: true, ombre: .1 }), s.bois, r); const h = s.pose(moule([P(extr(fFleche(1.5), .5, .1), '#fff3dd', 0, 0, .6)], { ombre: 0 }), s.email, r), e = new T.Mesh(pl.vue(0, 4.3, .9), mat); e.position.set(0, -1.9, .42); r.add(e); return { a, n, r, f, h }; };
      const T3 = [0, 1, 2].map(() => tuile(g)); let suite = [], doigts = new Map(), tete = 0;
      const mettre = (x, [d, inv]) => { x.n.visible = !inv; x.r.visible = inv; x.f.rotation.z = x.h.rotation.z = d * Math.PI / 2; x.h.position.y = inv ? .45 : 0; };
      const o = {
        fond: { ciel: ['#86d4ee', '#fdf3d0'], collines: ['#9ad8a2', '#74c088'] }, pret(al) { suite = []; let d = -1; const inv = new Set(melange([2, 3, 4, 5, 6, 7], al).slice(0, 3)); for (let i = 0; i < 8; i++) { let a; do a = al() * 4 | 0; while (a === d); d = a; suite.push([a, inv.has(i)]); } o.y = (s.yt + s.yb) / 2; T3.forEach((x, i) => { x.a.position.set(0, o.y - i * .28, -.4 - i * .9); x.a.scale.setScalar(i ? 1 : .001); x.a.rotation.z = 0; mettre(x, [0, false]); x.f.visible = false; }); tete = 0; doigts.clear(); },
        go() { T3.forEach((x, i) => { x.f.visible = true; mettre(x, suite[i]); }); T3[1].f.visible = T3[2].f.visible = false; T3[1].n.visible = T3[2].n.visible = true; T3[1].r.visible = T3[2].r.visible = false; surgir(T3[0].a, 1); son('pop', .5); },
        sens: i => (suite[i][0] + (suite[i][1] ? 2 : 0)) % 4,
        glisser(dx, dy, t) { const d = Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 0 : 2 : dy > 0 ? 1 : 3, x = T3[tete]; if (d !== o.sens(fait)) { secouer(x.a); return fauter(0, o.y + 2); } const [u, v] = DIR[d]; son('rideau-1', .4, 1.5); son('bois', .5, 1 + fait * .06); const Y = x.a.position.y, n = fait + 1; x.a.position.z = .6; anime(200, k => { x.a.position.x = u * 11 * k; x.a.position.y = Y + v * 14 * k; x.a.rotation.z = -u * .5 * k; }, { ease: k => k * (.4 + .6 * k), fin: () => { x.a.position.set(0, o.y - .56, -2.2); x.a.rotation.z = 0; x.a.scale.setScalar(n + 2 < 9 ? 1 : .001); x.f.visible = false; x.n.visible = true; x.r.visible = false; } });
          tete = (tete + 1) % 3; avancer(n, t); if (n < 8) { const y = T3[tete]; y.f.visible = true; mettre(y, suite[n]); y.a.scale.setScalar(1); y.a.position.set(0, o.y, -.4); const z = T3[(tete + 1) % 3]; z.a.position.set(0, o.y - .28, -1.3); } },
        bas(x, y, t, id) { doigts.set(id, [x, y]); }, bouge(x, y, t, id) { const p = doigts.get(id); if (!p) return; const dx = x - p[0], dy = y - p[1]; if (Math.hypot(dx, dy) > .85) { doigts.delete(id); o.glisser(dx, dy, t); } }, leve(id) { doigts.delete(id); },
        solution: () => [{ t: 'glisse', x: 0, y: o.y, dx: DIR[o.sens(fait)][0] * 2.5, dy: DIR[o.sens(fait)][1] * 2.5 }],
        embleme(p) { const x = tuile(p); x.a.scale.setScalar(.68); x.a.position.z = .5; mettre(x, [0, false]); },
      }; return o;
    },

    ballon(s, g) {
      const geoB = moule([P(tourne(new T.SplineCurve([[0, -1.28], [.12, -1.22], [.34, -1.02], [.74, -.56], [.97, 0], [.92, .46], [.62, .86], [.3, 1.02], [0, 1.06]].map(a => new T.Vector2(...a))).getPoints(40).map(a => [Math.max(0, a.x), a.y]), 36), '#f4583a'), P(cone(.2, .24, 12), '#d23f20', 0, -1.32, 0), P(boule(.2, 10), '#ffc9b4', -.42, .52, .72, 0, 0, 30, 1, 1.5, .4), ...yeux(0, .12, .93, .27, .11), P(boule(.1, 8), '#1c1512', 0, -.22, .93, 0, 0, 0, 1, 1.1, .4), ...[-1, 1].map(x => P(boule(.14, 8), '#ff9a7c', .52 * x, -.12, .78, 0, 0, 0, 1, .7, .3))], { ombre: .25 }), ballon = s.pose(geoB, new T.MeshStandardMaterial({ vertexColors: true, roughness: .22 }), g);
      const pompe = new T.Group(); g.add(pompe); s.pose(moule([P(boite(3, .35, 1.6, .12), '#1f4a4a', 0, -.1, 0), P(cyl(.62, .62, 2.2, 22), MENTHE, 0, 1.1, 0), P(tore(.62, .09, 360, 22), SOLEIL, 0, 2.15, 0, 90), P(tore(.62, .09, 360, 22), SOLEIL, 0, .2, 0, 90)]), s.email, pompe); const tige = s.pose(moule([P(cyl(.13, .13, 2, 10), '#dfe8ea', 0, .6, 0), P(capsule(.24, 1.7, 12), CORAIL, 0, 1.6, 0, 0, 0, 90)]), s.email, pompe); let c = 1, v = 0, cible = 1;
      const tuyau = s.pose(new T.TubeGeometry(new T.CatmullRomCurve3([[.5, .3, .2], [1.3, .1, .6], [2.3, .5, .5], [2.9, 1.5, .1], [2.5, 2.7, -.4], [2.45, 3.75, -.6]].map(p => new T.Vector3(...p))), 30, .14, 8), new T.MeshStandardMaterial({ color: '#2b2a2c', roughness: .6 }), pompe);
      const o = {
        fond: { ciel: ['#8fd6ee', '#fdf3d0'] }, pret() { c = cible = 1; v = 0; ballon.visible = true; ballon.scale.setScalar(.95); pompe.position.set(-2.1, s.yb + .25, .4); pompe.scale.setScalar(.85); tige.position.y = 1.6; o.max = Math.min(4.1, (s.yt - s.yb - 3.4) / 2.35); o.y = s.yb + 3.35; },
        taille: () => mix(.95, o.max, cible), go() { cible = 0; c = .95; },
        image(t, dt) { const d = dt / 1000, but = mix(.95, o.max, (fait / 25) ** .8); v += ((but - c) * 260 - v * 15) * d; c += v * d; ballon.scale.set(c * (1 + v * .012), c * (1 - v * .012), c); ballon.position.set(Math.sin(t / 240) * .08, o.y + 1.3 * c, -.5); ballon.rotation.z = Math.sin(t / 310) * .05 + (fait > 18 ? Math.sin(t / 22) * .018 : 0); },
        bas(x, y, t) { const n = fait + 1; son('pompe', .5, .85 + n * .035); anime(95, (_, k) => { tige.position.y = 1.6 - 1.15 * Math.sin(Math.min(1, k) * Math.PI); }); avancer(n, t, true); vibrer(6); if (n >= 25) { ballon.visible = false; son('eclate', 1); son('pop', .9, .6); vibrer([70]); for (let i = 0; i < 3; i++) fete(0, ballon.position.y, 30, 1.3); } },
        solution: () => [{ t: 'tap', x: (fait & 1 ? 2 : -2), y: -1 }],
        embleme(p) { const m = s.pose(geoB, ballon.material, p); m.scale.setScalar(1.75); m.position.set(0, .15, .3); },
      }; return o;
    },

    memoire(s, g) {
      const NOMS_J = Object.keys(JOUETS), rayons = [0, 1, 2].map(() => etageres(s, g)), pieces = Array.from({ length: 9 }, () => s.jouet('chat', g)), vus = [0, 1, 2].map(() => s.jouet('chat', g)), socles = [0, 1, 2].map(i => s.pose(moule([P(cyl(1.25, 1.4, .8, 30), '#fff3dd'), P(tore(1.27, .09, 360, 30), SOLEIL, 0, .36, 0, 90)]), s.email, g)), halos = [0, 1, 2].map(() => { const m = new T.Mesh(new T.RingGeometry(1.1, 1.3, 36), s.plat('#f5512b')); g.add(m); return m; }); let cibles = [], a = [];
      const o = {
        fond: mur('#ffd7a3', '#fff0cf'), pret(al) { const l = melange(NOMS_J, al), h = (s.yt - s.yb) / 3; a = l.slice(0, 3); const tous = melange(l.slice(0, 9), al), m = (s.yt + s.yb) / 2; o.phase = 0; vus.forEach((x, i) => { x.geometry = s.formes[a[i]]; const y = m - .6 + (i === 1 ? -1.9 : 1.2); x.position.set((i - 1) * 2.75, y + 1.6, -.4); x.scale.setScalar(.001); socles[i].position.set((i - 1) * 2.75, y - .1, -.4); socles[i].scale.setScalar(1); });
          rayons.forEach((r, i) => { r.position.set(0, s.yt - h * (i + 1) + .25, -1); r.scale.setScalar(.001); }); halos.forEach(x => x.scale.setScalar(.001)); cibles = pieces.map((p, i) => { const x = (i % 3 - 1) * 2.85, y = s.yt - h * (Math.floor(i / 3) + 1) + .37; p.geometry = s.formes[tous[i]]; p.position.set(x, y + 1.15, -.6); p.scale.setScalar(.001); const [X, Y] = visible(x, y + 1.15, -.5); return { p, nom: tous[i], x: X, y: Y, w: 1.4, h: h / 2, la: true }; }); },
        go() { o.debut = performance.now(); vus.forEach((x, i) => surgir(x, 1.45, i * 90)); son('pop', .5); son('pop', .5, 1.1, .09); son('pop', .5, 1.2, .18); },
        image(t, dt, n) { vus.forEach((x, i) => { x.rotation.y = Math.sin(n / 400 + i) * .25; }); if (etape === 'jeu' && !o.phase && n - o.debut >= 1800) { o.phase = 1; vus.forEach(x => x.scale.setScalar(.001)); socles.forEach(x => x.scale.setScalar(.001)); rayons.forEach(r => r.scale.setScalar(1)); pieces.forEach(p => surgir(p, 1.25)); son('rideau', .4, 1.3); depart(); } },
        bas(x, y, t) { if (!o.phase) return; const c = touchee(cibles, x, y); if (!c) return; if (!a.includes(c.nom)) { secouer(c.p); return fauter(x, y); } c.la = false; son('bois', .8, 1 + fait * .15); const m = halos[fait]; m.position.set(c.p.position.x, c.p.position.y, .6); surgir(m, 1); const Y = c.p.position.y; anime(330, (_, k) => { c.p.position.y = Y + Math.sin(Math.min(1, k) * Math.PI) * .4; c.p.rotation.y = Math.min(1, k) * Math.PI * 2; }); avancer(fait + 1, t); },
        solution: () => o.phase ? cibles.filter(c => c.la && a.includes(c.nom)).slice(0, 1).map(c => ({ t: 'tap', x: c.x, y: c.y })) : [],
        embleme(p) { [['etoile', -1.35, -.5], ['cactus', 0, .55], ['fusee', 1.35, -.5]].forEach(([n, x, y]) => { s.jouet(n, p, 1.15).position.set(x, y, .7); }); },
      }; return o;
    },

    paire(s, g) {
      const forme = trace(c => { c.moveTo(-.55, 1.2); c.lineTo(.4, 1.2); c.lineTo(.42, .05); c.quadraticCurveTo(.5, -.25, 1, -.42); c.quadraticCurveTo(1.45, -.6, 1.3, -.95); c.quadraticCurveTo(1.15, -1.25, .6, -1.2); c.lineTo(-.1, -1.05); c.quadraticCurveTo(-.66, -.9, -.6, -.2); c.closePath(); });
      const FONDS = ['#f0553a', '#2b86dd', '#f5b53d', '#3fa66b', '#f0553a', '#2b86dd', '#f5b53d', '#3fa66b', '#f0553a', '#2b86dd', '#f5b53d'], DESSUS = ['#fff3dd', '#fff3dd', '#b5330f', '#fff3dd', '#ffd24f', '#ffd24f', '#14406b', '#ffe08a', '#14406b', '#f9b9a4', '#fff3dd'];
      const motif = (x, i, l, h) => { x.fillStyle = FONDS[i]; x.fillRect(-l / 2, -h / 2, l, h); x.fillStyle = x.strokeStyle = DESSUS[i]; x.lineWidth = 20; const grille = f => { for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { x.save(); x.translate(a * 62 + (b & 1) * 31, b * 62); f(); x.restore(); } }, poly = p => { x.beginPath(); p.forEach(([a, b], k) => x[k ? 'lineTo' : 'moveTo'](a, b)); x.closePath(); x.fill(); };
        [() => { for (let y = -130; y < 130; y += 46) x.fillRect(-l, y, 2 * l, 22); }, () => grille(() => { x.beginPath(); x.arc(0, 0, 15, 0, 7); x.fill(); }), () => grille(() => poly([...Array(10)].map((_, k) => { const r = k & 1 ? 10 : 24, a = (k * 36 - 90) * DEG; return [Math.cos(a) * r, Math.sin(a) * r]; }))), () => grille(() => { x.beginPath(); x.moveTo(0, 20); x.bezierCurveTo(-36, -4, -18, -30, 0, -10); x.bezierCurveTo(18, -30, 36, -4, 0, 20); x.fill(); }), () => { x.lineWidth = 16; for (let y = -140; y < 150; y += 52) { x.beginPath(); for (let a = -6; a <= 6; a++) x[a === -6 ? 'moveTo' : 'lineTo'](a * 26, y + (a & 1 ? 22 : 0)); x.stroke(); } }, () => { x.globalAlpha = .9; for (let b = -4; b < 4; b++) for (let a = -4; a < 4; a++) if ((a + b) & 1) x.fillRect(a * 34, b * 34, 34, 34); x.globalAlpha = 1; }, () => grille(() => poly([[0, -24], [15, 0], [0, 24], [-15, 0]])), () => grille(() => { x.fillRect(-6, -18, 12, 36); x.fillRect(-18, -6, 36, 12); }), () => { for (let a = -130; a < 130; a += 46) x.fillRect(a, -h, 20, 2 * h); }, () => grille(() => { x.lineWidth = 7; x.beginPath(); x.arc(0, 0, 16, 0, 7); x.stroke(); }), () => { x.fillRect(-l, -28, 2 * l, 62); }][i]();
        x.fillStyle = '#fff3dd'; x.fillRect(-l / 2, -h / 2, l, 34); x.fillStyle = '#00000018'; x.fillRect(-l / 2, -h / 2 + 34, l, 5); };
      const pl = planche(s, 11, 4, 256, 256, motif), mat = new T.MeshStandardMaterial({ map: pl.t, roughness: .9 }), geos = FONDS.map((_, i) => { const e = new T.ExtrudeGeometry(forme, { depth: .16, bevelThickness: .09, bevelSize: .07, bevelSegments: 3, curveSegments: 8 }), u = e.attributes.uv, p = e.attributes.position; for (let k = 0; k < u.count; k++) u.setXY(k, borne((p.getX(k) + .75) / 2.25, .01, .99), borne((p.getY(k) + 1.3) / 2.6, .01, .99)); return pl.vue(i, 0, 0, e); });
      const fils = [0, 1, 2, 3].map(() => s.pose(moule([P(new T.TubeGeometry(new T.QuadraticBezierCurve3(new T.Vector3(-5, .25, 0), new T.Vector3(0, -.3, 0), new T.Vector3(5, .25, 0)), 24, .045, 6), '#fff3dd')], { ombre: 0 }), s.email, g)), chaussettes = Array.from({ length: 12 }, (_, i) => { const a = new T.Group(); g.add(a); const m = s.pose(geos[Math.min(i, 10)], mat, a); m.position.set(-.3, -1.3, 0); s.pose(moule([P(boite(.16, .55, .26, .05), '#d9a86a', -.1, .02, .06), P(boite(.16, .55, .26, .05), '#c48f50', .0, .02, .06)]), s.email, a); return { a, m }; }); let cibles = [], choisie = null;
      const o = {
        fond: { ciel: ['#9fe0ee', '#fdf3d0'] }, pret(al) { const lig = 4, h = (s.yt - s.yb) / lig, motifs = melange([...Array(11).keys()], al), l = melange([...motifs, motifs[0]], al); o.double = motifs[0]; choisie = null; fils.forEach((f, i) => f.position.set(0, s.yt - h * i - .1, -.5)); cibles = chaussettes.map((c, i) => { const x = (i % 3 - 1) * 2.85, y = s.yt - h * Math.floor(i / 3) - .12 - (i % 3 === 1 ? .12 : 0); c.m.geometry = geos[l[i]]; c.a.position.set(x, y, -.4); c.a.scale.setScalar(.001); const [X, Y] = visible(x + .1, y - 1.25 * o.e(h), -.3); return { ...c, i, n: l[i], x: X, y: Y, w: 1.4, h: h / 2, la: true }; }); o.ech = o.e(h); },
        e: h => Math.min(1.12, h / 2.95), go() { chaussettes.forEach(c => surgir(c.a, o.ech)); son('pop', .5); },
        image(t, dt, n) { chaussettes.forEach((c, i) => { c.a.rotation.z = Math.sin(n / 420 + i * 1.3) * .05; }); },
        bas(x, y, t) { const c = touchee(cibles, x, y); if (!c || c === choisie) return; son('bois', .5, 1.2); if (!choisie) { choisie = c; anime(150, k => { c.a.position.z = -.4 + 1.6 * k; c.a.scale.setScalar(o.ech * (1 + .12 * k)); }); return; } const p = choisie; if (p.n === c.n) { p.la = c.la = false; for (const z of [p, c]) { anime(150, k => { z.a.position.z = 1.2; z.a.scale.setScalar(o.ech * (1 + .2 * k)); }, { ease: rebond }); fete(z.x, z.y, 14, .7); } son('canard', .4, 1.4); return avancer(1, t); } choisie = null; anime(150, k => { p.a.position.z = 1.2 - 1.6 * k; p.a.scale.setScalar(o.ech * (1.12 - .12 * k)); }); secouer(c.a); fauter(x, y); },
        solution: () => cibles.filter(c => c.n === o.double && c !== choisie).slice(0, 1).map(c => ({ t: 'tap', x: c.x, y: c.y })),
        embleme(p) { [-1.25, 1.05].forEach((x, i) => { const m = s.pose(geos[2], mat, p); m.scale.setScalar(1.25); m.position.set(x, i ? -.2 : .3, .5); m.rotation.z = i ? -.1 : .12; }); },
      }; return o;
    },

    calcul(s, g) {
      const pl = planche(s, 12, 3, 340, 180), craie = s.image(pl.t, { roughness: 1 }), tableau = new T.Group(); g.add(tableau); s.pose(moule([P(boite(8.3, 4.2, .4, .2), '#c98a4e', 0, 0, 0), P(boite(7.7, 3.6, .2, .1), '#1d5148', 0, 0, .16), P(boite(5, .2, .5, .06), '#e2b27a', 0, -2.15, .3), P(boite(.7, .16, .16, .06), '#ffffff', -1.2, -2, .4), P(boite(.5, .16, .16, .06), '#ffe08a', .3, -2, .45)], { fil: true, ombre: .08 }), s.bois, tableau);
      const qs = [0, 1, 2].map(i => { const m = new T.Mesh(pl.vue(i, 6.8, 3.6), craie); m.position.z = .29; tableau.add(m); return m; }), C = ['#ffd58a', '#a9e6da', '#ffc0a6'], blocs = [0, 1, 2].map(k => { const a = new T.Group(); g.add(a); s.pose(moule([P(boite(2.5, 2.4, 1, .35), C[k])], { fil: true, ombre: .18 }), s.bois, a); const r = [0, 1, 2].map(i => { const m = new T.Mesh(pl.vue(3 + i * 3 + k, 2.7, 1.43), craie); m.position.z = .52; a.add(m); return m; }); return { a, r }; }); let tours = [], cibles = [];
      const o = {
        fond: mur('#ffe0a8', '#fff2d4'), pret(al) { const r = (a, b) => a + (al() * (b - a + 1) | 0); tours = [0, 1, 2].map(i => { let t, v; if (i === 0) { const a = r(3, 9), b = r(3, 9); t = `${a} + ${b}`; v = a + b; } else if (i === 1) { const a = r(11, 18), b = r(3, 9); t = `${a} − ${b}`; v = a - b; } else { const a = r(3, 7), b = r(3, 6); t = `${a} × ${b}`; v = a * b; } const f = melange([-10, -3, -2, -1, 1, 2, 3, 10].filter(d => v + d > 0), al), rep = melange([v, v + f[0], v + f[1]], al); return { t, v, rep }; });
          pl.peindre((x, i) => i < 3 ? texte(x, tours[i].t, 124, '#f6fbf2', 0, 320) : texte(x, String(tours[Math.floor(i / 3) - 1].rep[i % 3]), 150, SAPIN, 0, 300)); const m = (s.yt + s.yb) / 2; tableau.position.set(0, m + 1.9, -.9); qs.forEach(x => { x.visible = false; }); cibles = blocs.map((b, i) => { const x = (i - 1) * 2.72, y = m - 2.9; b.a.position.set(x, y, 0); b.a.scale.setScalar(.001); const [X, Y] = visible(x, y, .4); return { b, i, x: X, y: Y, w: 1.36, h: 1.5, la: true }; }); },
        poser(n) { qs.forEach((x, i) => { x.visible = i === n; }); blocs.forEach(b => { b.r.forEach((x, i) => { x.visible = i === n; }); surgir(b.a, 1); }); },
        go() { o.poser(0); son('pop', .5); },
        bas(x, y, t) { const c = touchee(cibles, x, y, .2); if (!c) return; const T_ = tours[fait]; if (T_.rep[c.i] !== T_.v) { secouer(c.b.a); return fauter(x, y); } son('bois', .9, 1 + fait * .15); avancer(fait + 1, t); if (fait < 3) o.poser(fait); else fete(c.x, c.y, 24, .8); },
        solution: () => { const i = tours[fait].rep.indexOf(tours[fait].v); return [{ t: 'tap', x: cibles[i].x, y: cibles[i].y }]; },
        embleme(p) { const a = new T.Group(); p.add(a); a.position.z = .5; s.pose(moule([P(boite(4.5, 3.1, .3, .2), '#c98a4e'), P(boite(4, 2.6, .2, .1), '#1d5148', 0, 0, .1)], { fil: true, ombre: .08 }), s.bois, a); const e = planche(s, 1, 1, 380, 200, x => texte(x, '7 + 5', 138, '#f6fbf2')), m = new T.Mesh(new T.PlaneGeometry(3.7, 1.95), s.image(e.t, { roughness: 1 })); m.position.z = .22; a.add(m); },
      }; return o;
    },

    ombre(s, g) {
      const NOMS_J = ['canard', 'champignon', 'voiture', 'chat', 'bateau', 'fusee', 'poisson', 'sapin', 'maison', 'cactus', 'glace', 'etoile'], FAUX = { canard: 'canard+', chat: 'chat+', champignon: 'champignon+', cactus: 'cactus+' }, drap = new T.Group(); g.add(drap); s.pose(moule([P(boite(7.9, 5.2, .3, .3), '#c98a4e'), P(cyl(.16, .16, 9, 12), '#a8713c', 0, 2.6, .1, 0, 0, 90)], { fil: true, ombre: .05 }), s.bois, drap); const lum = new T.Mesh(new T.PlaneGeometry(7.2, 4.6), new T.MeshBasicMaterial({ color: '#fff0c4', toneMapped: false })); lum.position.z = .17; drap.add(lum); const halo = new T.Mesh(new T.CircleGeometry(2.1, 40), s.plat('#fffbe6', { opacity: .8 })); halo.position.z = .175; drap.add(halo); const sil = new T.Mesh(s.formes.chat, s.noir); sil.position.z = .2; drap.add(sil);
      const pieces = [0, 1, 2, 3].map(() => s.jouet('chat', g)), socles = [0, 1, 2, 3].map(() => s.pose(moule([P(cyl(1.5, 1.62, .4, 30), '#fff3dd'), P(tore(1.5, .07, 360, 30), '#4bb3a2', 0, .16, 0, 90)]), s.email, g)); let tours = [], cibles = [];
      const o = {
        fond: mur('#8fd3c6', '#cdeedd'), pret(al) { const l = melange(NOMS_J, al); tours = [0, 1, 2].map(i => { const bon = l[i], lst = melange(NOMS_J.filter(x => x !== bon), al).slice(0, 3); if (FAUX[bon]) lst[0] = al() < .5 ? FAUX[bon] : lst[0]; const lot = melange([bon, ...lst], al); return { bon: lot.indexOf(bon), lot, a: (al() - .5) * .9, m: al() < .5 ? -1 : 1 }; }); const bas1 = s.yb + .35, h = Math.min(3.1, (s.yt - s.yb - 5) / 2); drap.position.set(0, s.yt - 2.5, -1.2); o.e = Math.min(1.25, h / 2.3); cibles = pieces.map((p, i) => { const x = (i % 2 - .5) * 4.2, y = bas1 + (i < 2 ? h : 0); socles[i].position.set(x, y, -.3); p.position.set(x, y + .2 + .87 * o.e, -.3); p.scale.setScalar(.001); const [X, Y] = visible(x, y + .9, -.3); return { p, i, x: X, y: Y, w: 2, h: h / 2, la: true }; }); sil.scale.setScalar(.001); },
        poser(n) { const t = tours[n]; pieces.forEach((p, i) => { p.geometry = s.formes[t.lot[i]]; surgir(p, o.e); }); sil.geometry = s.formes[t.lot[t.bon]]; sil.rotation.z = t.a; sil.scale.set(2.15 * t.m, 2.15, .02); },
        go() { o.poser(0); son('pop', .5); }, image(t, dt, n) { sil.position.x = Math.sin(n / 700) * .06; },
        bas(x, y, t) { const c = touchee(cibles, x, y); if (!c) return; if (c.i !== tours[fait].bon) { secouer(c.p); return fauter(x, y); } son('bois', .9, 1 + fait * .15); avancer(fait + 1, t); if (fait < 3) o.poser(fait); else fete(c.x, c.y + .5, 24, .8); },
        solution: () => { const c = cibles[tours[fait].bon]; return [{ t: 'tap', x: c.x, y: c.y }]; },
        embleme(p) { s.jouet('chat', p, 1.5).position.set(-1.05, 0, .7); const m = new T.Mesh(s.formes.chat, s.noir); m.scale.set(1.5, 1.5, .02); m.position.set(1.05, 0, .35); p.add(m); },
      }; return o;
    },

    vitre(s, g) {
      const cadre = new T.Group(), dehors = new T.Group(); g.add(cadre, dehors); const c = document.createElement('canvas'); c.width = 200; c.height = 256; const x2 = c.getContext('2d'), tb = new T.CanvasTexture(c); tb.colorSpace = T.SRGBColorSpace; tb.generateMipmaps = false; tb.minFilter = T.LinearFilter; s.jeter.push(tb); const buee = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: tb, transparent: true, toneMapped: false, depthWrite: false })); g.add(buee); buee.renderOrder = 4;
      const chat = s.jouet('chat', dehors, 2.1), fleurs = s.pose(moule([...Array(7)].flatMap((_, i) => { const x = (i - 3) * 1.15, k = [CORAIL, SOLEIL, CREME][i % 3]; return [P(cyl(.05, .05, .9, 6), '#3f8a4a', x, .4, 0), P(boule(.2, 10), k === SOLEIL ? CORAIL : SOLEIL, x, .95, .1), ...[0, 1, 2, 3, 4, 5].map(a => P(boule(.19, 8), k, x + Math.cos(a * 60 * DEG) * .28, .95 + Math.sin(a * 60 * DEG) * .28, 0, 0, 0, 0, 1, 1, .5)), P(boule(.3, 8), '#56ab69', x + .3, .15, 0)]; })), s.email, dehors), bois = s.pose(new T.BufferGeometry(), s.bois, g); let LX = 8, LY = 9, R = 1.3, faits = new Uint8Array(0), nx = 12, ny = 14, mis = 0, doigts = new Map(), traits = [], bruitT = 0;
      const voile = (x, W, H) => { x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, W, H); const d = x.createLinearGradient(0, 0, 0, H); d.addColorStop(0, '#dcebec'); d.addColorStop(1, '#eef5f2'); x.globalAlpha = .93; x.fillStyle = d; x.fillRect(0, 0, W, H); const al = graine(9); for (let i = 0; i < 260; i++) { x.globalAlpha = .1 + al() * .25; x.fillStyle = al() > .5 ? '#ffffff' : '#bcd2d4'; x.beginPath(); x.arc(al() * W, al() * H, .8 + al() * 2.6, 0, 7); x.fill(); } x.globalAlpha = .55; x.strokeStyle = '#a9c6ca'; x.lineCap = 'round'; for (let i = 0; i < 9; i++) { const X = al() * W, Y = al() * H * .7, l = 20 + al() * 60; x.lineWidth = 2; x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + 3, Y + l / 2, X, Y + l); x.stroke(); x.fillStyle = '#ffffff'; x.beginPath(); x.arc(X, Y + l, 3.2, 0, 7); x.fill(); } x.globalAlpha = 1; };
      const o = {
        fond: { ciel: ['#7fd0f0', '#fff3cc'], collines: ['#8fd08a', '#6cbf74'], peindre(x, W, H) { x.fillStyle = '#ffd24f'; x.beginPath(); x.arc(W * .68, H * .3, 40, 0, 7); x.fill(); } },
        pret() { LX = 8; LY = s.yt - s.yb - .9; o.y = (s.yt + s.yb) / 2; R = 1.3 * Math.sqrt(LY / 9.3); { const h = Math.round(25 * LY); if (c.height !== h) { c.height = h; tb.dispose(); } } nx = 12; ny = Math.round(LY / LX * 12); faits = new Uint8Array(nx * ny); mis = 0; traits = []; doigts.clear(); bois.geometry.dispose(); bois.geometry = moule([...[-1, 1].map(k => P(boite(.6, LY + 1.2, .6, .12), '#fff3dd', k * (LX / 2 + .2), 0, 0)), ...[-1, 1].map(k => P(boite(LX + 1, .6, .6, .12), '#fff3dd', 0, k * (LY / 2 + .2), 0)), P(boite(LX + 1.6, .4, 1.3, .1), '#f0d9b5', 0, -LY / 2 - .45, .3), P(boite(.3, LY, .24, .08), '#fff3dd', 0, 0, .1), P(boite(LX, .3, .24, .08), '#fff3dd', 0, LY * .12, .1)], { fil: true, ombre: .05 }); bois.position.set(0, o.y, .1); buee.scale.set(LX, LY, 1); buee.position.set(0, o.y, 0); dehors.position.set(0, o.y - LY / 2, -2); chat.position.set(1.4, 2.1, 0); fleurs.position.set(0, -.2, .9); voile(x2, c.width, c.height); tb.needsUpdate = true; buee.material.opacity = 1; },
        passer(x, y) { const u = (x + LX / 2) / LX, v = (y - o.y + LY / 2) / LY, a0 = Math.max(0, Math.floor((x + LX / 2 - R) / LX * nx)), a1 = Math.min(nx - 1, Math.floor((x + LX / 2 + R) / LX * nx)), b0 = Math.max(0, Math.floor((v - R / LY) * ny)), b1 = Math.min(ny - 1, Math.floor((v + R / LY) * ny)); for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) if (!faits[b * nx + a] && Math.hypot((a + .5) / nx * LX - LX / 2 - x, (b + .5) / ny * LY - LY / 2 - (y - o.y)) < R) { faits[b * nx + a] = 1; mis++; } return [u * c.width, (1 - v) * c.height]; },
        compter(t) { const n = Math.min(100, Math.floor(mis / faits.length / .95 * 100)); if (n > fait) avancer(n, t, true); },
        bas(x, y, t, id) { const p = o.passer(x, y); doigts.set(id, [x, y]); traits.push([p, p]); o.compter(t); },
        bouge(x, y, t, id) { const d = doigts.get(id); if (!d) return; const n = Math.ceil(Math.hypot(x - d[0], y - d[1]) / .7), de = [(d[0] + LX / 2) / LX * c.width, (1 - (d[1] - o.y + LY / 2) / LY) * c.height]; let p; for (let i = 1; i <= n; i++) p = o.passer(mix(d[0], x, i / n), mix(d[1], y, i / n)); if (p) traits.push([de, p]); doigts.set(id, [x, y]); if (t - bruitT > 95 || t < bruitT) { bruitT = t; son('frotte', .22, .8 + Math.random() * .5); vibrer(3); } o.compter(t); },
        leve(id) { doigts.delete(id); },
        image(t, dt, n) { chat.rotation.z = Math.sin(n / 260) * .05; if (!traits.length) return; x2.globalCompositeOperation = 'destination-out'; x2.lineCap = 'round'; for (const [l, a] of [[60, .35], [51, .6], [42, 1]]) { x2.globalAlpha = a; x2.lineWidth = l * R; x2.beginPath(); for (const [p, r] of traits) { x2.moveTo(...p); x2.lineTo(r[0] + .01, r[1]); } x2.stroke(); } x2.globalAlpha = 1; traits = []; tb.needsUpdate = true; },
        solution: () => { const l = []; for (let y = LY / 2 - .8, k = 1; y > -LY / 2; y -= 1.5, k = -k) l.push([-3.5 * k, o.y + y], [3.5 * k, o.y + y]); return [{ t: 'trace', l }]; },
        fin() { const m = buee.material; anime(200, k => { m.opacity = 1 - k; }); },
        embleme(p) { const e = document.createElement('canvas'); e.width = 200; e.height = 200; const x = e.getContext('2d'); voile(x, 200, 200); x.globalCompositeOperation = 'destination-out'; x.lineCap = 'round'; x.lineWidth = 50; x.beginPath(); x.moveTo(45, 140); x.quadraticCurveTo(100, 20, 120, 110); x.quadraticCurveTo(130, 160, 165, 70); x.stroke(); const t = new T.CanvasTexture(e); t.colorSpace = T.SRGBColorSpace; s.jeter.push(t); const a = new T.Group(); p.add(a); a.position.z = .4; const ciel = new T.Mesh(new T.PlaneGeometry(3.4, 3.4), new T.MeshBasicMaterial({ color: '#8fd6ee', toneMapped: false })); a.add(ciel); s.jouet('chat', a, 1.5).position.set(0, -.2, .1); const v = new T.Mesh(new T.PlaneGeometry(3.4, 3.4), new T.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false })); v.position.z = 1.1; a.add(v); s.pose(moule([-1, 1].flatMap(k => [P(boite(.32, 3.9, .4, .08), '#c98a4e', k * 1.8, 0, 1.1), P(boite(3.9, .32, .4, .08), '#c98a4e', 0, k * 1.8, 1.1)]), { fil: true, ombre: .05 }), s.bois, a); },
      }; return o;
    },

    aveugle(s, g) {
      const pl = planche(s, 1, 1, 640, 640, x => { x.fillStyle = '#fffaf0'; x.beginPath(); x.arc(0, 0, 318, 0, 7); x.fill(); x.fillStyle = '#8fe0d2'; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 300, (3 * 72 - 90 - 5) * DEG, (3 * 72 - 90 + 5) * DEG); x.fill(); for (let i = 0; i < 50; i++) { x.save(); x.rotate(i * 7.2 * DEG); x.fillStyle = ENCRE; const g = i % 10 === 0; x.fillRect(g ? -6 : -2.500, -302, g ? 12 : 5, g ? 40 : i % 5 ? 16 : 26); x.restore(); } for (let i = 0; i < 5; i++) { const a = (i * 72 - 90) * DEG, n = i || 5; x.save(); x.translate(Math.cos(a) * 212, Math.sin(a) * 212); if (n === 3) { x.fillStyle = CORAIL; x.beginPath(); x.arc(0, 0, 62, 0, 7); x.fill(); } texte(x, String(i), n === 3 ? 104 : 84, n === 3 ? '#fff' : ENCRE, -2); x.restore(); } });
      const montre = p => { const a = new T.Group(); p.add(a); s.pose(moule([P(cyl(3.9, 3.9, 1, 56), '#f5b53d', 0, 0, -.2, 90), P(tore(3.65, .32, 360, 56), '#ffd06a', 0, 0, .35), P(cyl(.55, .6, .9, 20), '#e29a1c', 0, 4.2, -.1), P(cyl(.85, .85, .6, 24), CORAIL, 0, 4.9, -.1), P(tore(.8, .16, 360, 24), '#ffd06a', 0, 5.3, -.5)], { ombre: .15 }), s.email, a); const c = new T.Mesh(new T.CircleGeometry(3.45, 56), new T.MeshStandardMaterial({ map: pl.t, roughness: .7 })); c.position.z = .32; c.receiveShadow = true; a.add(c); const aig = s.pose(moule([P(boite(.2, 3.1, .12, .05), CORAIL, 0, 1.15, 0), P(cone(.22, .5, 10), CORAIL, 0, 2.8, 0), P(cyl(.3, .3, .24, 20), SAPIN, 0, 0, 0, 90)], { ombre: 0 }), s.email, a); aig.position.z = .48; return { a, aig }; };
      const M = montre(g), volets = [-1, 1].map(k => { const a = new T.Group(); M.a.add(a); const f = trace(c => { c.moveTo(0, -3.5); c.absarc(0, 0, 3.5, -Math.PI / 2, k > 0 ? Math.PI / 2 : -Math.PI * 1.5, k < 0); c.closePath(); }); s.pose(moule([P(extr(f, .2, .04), '#4bb3a2', 0, 0, .85), ...[-2, -1, 0, 1, 2].map(y => P(boite(1.9, .12, .1, .04), '#8fe0d2', k * 1.35, y, .97))], { ombre: .1 }), s.email, a); return a; }); const marque = planche(s, 1, 1, 300, 300, x => texte(x, '?', 270, CREME)), qm = new T.Mesh(new T.PlaneGeometry(2.6, 2.6), s.image(marque.t)); qm.position.z = 1.05; M.a.add(qm);
      const volet = k => { volets.forEach((v, i) => { v.scale.x = Math.max(.001, k); v.position.x = (i ? 1 : -1) * 3.5 * (1 - k); v.visible = k > .01; }); qm.visible = k > .97; };
      const o = {
        fond: mur('#ffd7a3', '#fff0cf'), pret() { const e = Math.min(1.12, (s.yt - s.yb) / 10); M.a.scale.setScalar(e); M.a.position.set(0, (s.yt + s.yb) / 2 - .7, -.8); M.aig.rotation.z = 0; volet(0); o.fini = false; o.sec = 0; },
        image(t) { if (!o.fini) { M.aig.rotation.z = -t / 5000 * Math.PI * 2; volet(doux(borne((t - 1150) / 300, 0, 1))); const n = Math.floor(t / 500); if (n !== o.sec && t < 1300) { o.sec = n; son('tic', .5, n & 1 ? .9 : 1.1); } } },
        bas(x, y, t) { if (o.fini || t < 300) return; o.fini = true; son('tic', .9, .8); M.aig.rotation.z = -t / 5000 * Math.PI * 2; anime(260, k => volet(1 - k), { ease: doux }); fait = 1; o.t = t; reussir(t, Math.min(3000, Math.abs(Math.round(t) - 3000))); grand(temps(t), `écart ${temps(Math.abs(Math.round(t) - 3000))}`); },
        solution: () => t0 && performance.now() - t0 > 2950 ? [{ t: 'tap', x: 0, y: 0 }] : [],
        embleme(p) { const m = montre(p); m.a.scale.setScalar(.56); m.a.position.set(0, -.25, .5); m.aig.rotation.z = -3 / 5 * Math.PI * 2; },
      }; return o;
    },
  };

  /** Pour les essais : une épreuve figée, t millisecondes après le signal, ou son affiche. */
  function photo(nom, g = 5, t = 600, affiche = false) {
    arret = true; const s = sc; cle = nom + g + t; q = { ...q, nom, graine: g, delai: nom === 'feu' ? 1e9 : 0 }; finir1(); etape = 'attente'; rideau(0); $$('.rx-bilan').hidden = true; preparer(); finir1(); $$('.rx-info').style.display = 'none'; s.pancarte.visible = affiche; s.pancarte.position.y = s.repos; eclairer(affiche ? 2 : 0);
    if (!affiche) { rideau(1); etape = 'jeu'; signal = false; t0 = performance.now() - t; jeu.go?.(); finir1(); t0 = performance.now() - t; signal = false; jeu.image?.(t, 16, performance.now()); finir1(); etape = 'attente'; } s.rendu.shadowMap.needsUpdate = true; s.rendu.render(s.scene, s.oeil); cancelAnimationFrame(s.rid); s.rid = 1;
  }

  return { monter, maj, demonter, precharger, couleur: () => MENTHE, get essai() { return { photo, etape, nom: jeu?.nom, q, sc, t0, fait, fautes, ecran, actions: () => etape === 'jeu' && t0 && !signal ? (jeu.solution() || []).map(a => { const p = ecran(a.x ?? 0, a.y ?? 0), d = a.dx !== undefined && ecran(a.x + a.dx, a.y + a.dy); return { t: a.t, p, d, l: a.l?.map(z => ecran(...z)) }; }) : [] }; } };
})();
