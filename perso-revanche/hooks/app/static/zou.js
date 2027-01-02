'use strict';
// Zou : chaque carte est un objet 3D qui dure toute la manche. On ne fait que changer sa place, elle y vole toute seule.
const COULEURS = { h: { n: 'Cœur', f: '#f08fab', e: '#4a0a22', o: '#dd6188', c: '#f08fab' }, s: { n: 'Soleil', f: '#f5b53d', e: '#3d2600', o: '#dd9222', c: '#f5b53d' }, m: { n: 'Lune', f: '#2b49d1', e: '#fff', o: '#1d33a0', c: '#8fa3ff' }, l: { n: 'Feuille', f: '#12795c', e: '#fff', o: '#0b5a44', c: '#4cc79f' } };
const FLECHES = 'M3.200 12a8.800 8.800 0 0 1 15-6.200L20.500 3.500V11H13l2.800-2.800A5.400 5.400 0 0 0 6.600 12zM20.800 12a8.800 8.800 0 0 1-15 6.200L3.500 20.500V13H11l-2.800 2.800A5.400 5.400 0 0 0 17.400 12z';
function face(c) {
  const svg = (fond, d) => `<svg aria-hidden="true" viewBox="0 0 84 124"><path fill="${fond}" d="M0 0h84v124H0z"/>${d}</svg>`, t = (x, y, s, d, f) => `<path fill-rule="evenodd" transform="translate(${x} ${y}) scale(${s})" d="${d}" fill="${f}"/>`;
  if (c.k === 'f') { const z = ZINZIN[c.v]; return svg(z.bg, t(8, 8, .85, z.d, z.ink) + t(16, 34, 2.2, z.d, z.ink) + `<text x="42" y="113" text-anchor="middle" font-size="${z.n.length > 8 ? 12.5 : 15}" font-weight="800" fill="${z.ink}">${z.n}</text>`); }
  if (c.k === 'j') { const g = c.v === '+4'; return svg('#fff6ec', ['h', 's', 'm', 'l'].map((k, i) => t((g ? 10 : 8) + i % 2 * 35, (g ? 50 : 26) + (i >> 1) * 35, 1.25, SYMBOLES[k], k === 'm' || k === 'l' ? COULEURS[k].f : COULEURS[k].o)).join('') + (g ? '<text x="9" y="36" font-size="31" font-weight="900" fill="#17181c">+4</text>' : '')); }
  const o = COULEURS[c.k];
  return svg(o.f, t(20, 52, 3.4, SYMBOLES[c.k], o.o) + (c.v === 'R' ? t(7, 10, 1.15, FLECHES, o.e) : `<text x="9" y="36" font-size="31" font-weight="900" fill="${o.e}">${c.v}</text>`) + t(9, 46, .75, SYMBOLES[c.k], o.e));
}
const DOS = '<svg aria-hidden="true" viewBox="0 0 84 124"><path fill="#f5512b" d="M0 0h84v124H0z"/><circle cx="33" cy="62" r="22" fill="#2e0800"/><circle cx="53" cy="62" r="22" fill="#fff6ec"/><path d="M43 42.400a22 22 0 0 1 0 39.200 22 22 0 0 1 0-39.200z" fill="#f5512b"/></svg>';
const nomCarte = c => c.k === 'f' ? ZINZIN[c.v].n : c.k === 'j' ? (c.v === 'J' ? 'Joker' : 'Joker +4') : `${c.v === 'R' ? 'Rejoue' : c.v} ${COULEURS[c.k].n}`;

JEUX.zou = (() => {
  const L = 96, H = 142, RAP = H / L, ordre = { h: 0, s: 1, m: 2, l: 3, f: 4, j: 5 }, ANGLE = Math.PI / 3, LOIN = 13, EP = .0075; // l'œil regarde la table à 60°, à 13 largeurs de carte
  const BRUITS = { pose: ['zou-pose-1-14b5f0c4.m4a', 'zou-pose-2-d626786b.m4a', 'zou-pose-3-32268f3b.m4a', 'zou-pose-4-92de6b41.m4a'], glisse: ['zou-glisse-1-3db42e60.m4a', 'zou-glisse-2-f80532aa.m4a', 'zou-glisse-3-720a2fb4.m4a'], melange: ['zou-melange-ac9d20ce.m4a'] };
  let el, zone, table, manche, vu, p, choix = null, don = null, T3 = null, sc = null, g = null, passage = 0;
  let lieux = [], defil = 0, large = 0, doigt = null, survol = 0; // ma main à l'écran, son défilement, le geste en cours, la carte soulevée
  let reel = null, tEtape = 0, tAuto = 0; // le dernier état reçu, et les pioches automatiques à montrer l'une après l'autre
  const borne = (v, a, b) => Math.max(a, Math.min(b, v)), doux = k => k * k * (3 - 2 * k), sort = k => 1 - (1 - k) ** 3, alea = n => { const s = Math.sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
  const trier = m => [...m].sort((a, b) => ordre[a.k] - ordre[b.k] || (a.v < b.v ? -1 : a.v > b.v ? 1 : a.i - b.i));
  let charge = null;
  const charger = () => charge ??= import('/lib/three-0.188.0.js').then(m => { T3 = m; }).catch(e => { charge = null; throw e; });
  const precharger = () => { charger().catch(() => {}); Sons.preparer(Object.values(BRUITS).flat()); };

  // --- Les bruits : de vraies cartes, jamais deux fois pareil ---
  function bruit(quoi, quand = 0, vol = .6) { const l = BRUITS[quoi]; return Sons.echantillon(l[Math.random() * l.length | 0], { quand, vol: vol * (.85 + Math.random() * .3), vitesse: .93 + Math.random() * .14 }); }
  const sonCarte = (vole = .5) => { if (bruit('pose', vole, .85)) bruit('glisse', 0, .3); else Sons.jouer('carte'); };
  const sonPioche = n => { if (!bruit('glisse', 0, .5)) return Sons.jouer('pioche', n); for (let i = 1; i < Math.min(n, 8); i++) bruit('glisse', i * .11, .45); bruit('pose', .5 + Math.min(n - 1, 7) * .11, .35); };
  const sonDistribue = () => { if (!bruit('melange', 0, .55)) return Sons.jouer('distribue'); for (let i = 0; i < 8; i++) bruit('glisse', .5 + i * .11, .28); bruit('pose', 1.5, .5); };

  // --- La page ---
  function monter(e, partie) {
    el = e; manche = null; choix = don = null; doigt = null; survol = defil = 0; lieux = []; g = null;
    const jeton = ++passage;
    el.innerHTML = `<div class="zone"><p class="attend">On prépare la table…</p></div>${entete()}<div class="table"></div><button class="pioche" aria-label="Piocher"></button><span class="etiq p"></span><span class="etiq coul"></span><i class="suite g" hidden></i><i class="suite d" hidden></i>
<div class="etat"><div aria-live="polite"><b></b><small></small></div><div class="actions"><button class="passer" hidden>Garder</button><button class="contre" hidden>Contre !</button><button class="zou-b">Zou !</button></div></div>
<p class="bulle autre"></p><p class="bulle moi"></p><p class="banniere"></p>${reactions()}
<div class="couleurs" hidden><p>Quelle couleur ?</p><div>${Object.entries(COULEURS).map(([k, c]) => `<button data-col="${k}" style="background:${c.f};color:${c.e}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="${SYMBOLES[k]}"/></svg>${c.n}</button>`).join('')}</div><button class="texte" data-col="">Annuler</button></div>
<div class="bisou" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${ZINZIN.K.d}"/></svg></div>${fin()}`;
    zone = el.querySelector('.zone'); table = el.querySelector('.table');
    el.onclick = clic;
    zone.onpointerdown = appui; zone.onpointermove = bouge; zone.onpointerup = lache; zone.onpointercancel = () => lacher();
    zone.addEventListener('touchend', ev => { if (ev.cancelable) ev.preventDefault(); }, { passive: false }); // sinon le « clic » qui suit le doigt tombe sur le choix des couleurs, à peine ouvert
    table.addEventListener('focusin', ev => { if (ev.target.matches(':focus-visible')) { survol = +ev.target.dataset.i; montrer(survol); ranger(p); } });
    table.addEventListener('focusout', () => { if (survol && !doigt) { survol = 0; if (p) ranger(p); } });
    addEventListener('resize', redim);
    vu = partie.evts.at(-1)?.n ?? 0;
    Sons.preparer(Object.values(BRUITS).flat());
    Promise.all([charger(), document.fonts.load('900 31px SG', '0123456789+').catch(() => {}), document.fonts.load('800 15px SG', 'Échangeœil’').catch(() => {})]).then(() => {
      if (jeton !== passage) return;
      batir(partie.options.mode === 'zinzin'); zone.querySelector('.attend').remove();
      if (p) { mesurer(); ranger(p); }
    }).catch(() => { if (jeton === passage) zone.querySelector('.attend').textContent = navigator.onLine ? 'Ce téléphone n’arrive pas à afficher la table.' : 'Pas de connexion. Reviens dans un instant.'; });
  }
  const redim = () => { if (p) { g = null; if (sc) mesurer(); ranger(p, true); } };
  function demonter() {
    passage++; removeEventListener('resize', redim); el.onclick = null; p = reel = null; clearTimeout(tEtape); clearTimeout(tAuto); tEtape = 0; doigt = null;
    if (!sc) return;
    cancelAnimationFrame(sc.rid);
    sc.scene.traverse(o => { o.geometry?.dispose(); o.dispose?.(); for (const m of [o.material].flat()) if (m) { for (const t of ['map', 'bumpMap']) m[t]?.dispose(); m.dispose(); } o.customDepthMaterial?.dispose(); });
    sc.scene.environment?.dispose(); sc.scene.background?.dispose?.(); sc.soleil.shadow.map?.dispose(); sc.rendu.dispose(); sc.rendu.forceContextLoss(); sc.rendu.domElement.remove(); sc = null;
  }

  // --- Les images : les mêmes dessins qu'ailleurs, peints une fois dans une grande planche ---
  const toile = (l, h, f) => { const c = document.createElement('canvas'); c.width = l; c.height = h; f(c.getContext('2d'), l, h); return c; };
  const texture = (c, couleur = true) => { const t = new T3.CanvasTexture(c); if (couleur) t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 8; return t; };
  /** Peint un de nos petits dessins SVG : tracés, ronds et textes, avec la police du jeu. */
  function peindreSvg(c, svg) {
    for (const e of new DOMParser().parseFromString(svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'), 'image/svg+xml').documentElement.children) {
      const a = (n, d = 0) => e.getAttribute(n) ?? d; c.save(); c.fillStyle = a('fill', '#000');
      const t = a('transform', '').match(/translate\(([-\d.]+) ([-\d.]+)\) scale\(([-\d.]+)\)/); if (t) { c.translate(+t[1], +t[2]); c.scale(+t[3], +t[3]); }
      if (e.tagName === 'path') c.fill(new Path2D(a('d')), a('fill-rule', 'nonzero'));
      else if (e.tagName === 'circle') { c.beginPath(); c.arc(+a('cx'), +a('cy'), +a('r'), 0, 7); c.fill(); }
      else if (e.tagName === 'text') { c.font = `${a('font-weight', 400)} ${a('font-size')}px SG, sans-serif`; c.textAlign = a('text-anchor') === 'middle' ? 'center' : 'left'; c.fillText(e.textContent, +a('x'), +a('y')); }
      c.restore();
    }
  }
  const CASES = {}, COLS = 8, CL = 276, CH = 400, MARGE = 8; { let n = 2; for (const k of 'hsml') for (const v of [...'0123456789', 'R', '+2']) CASES[k + v] = n++; for (const c of ['jJ', 'j+4', ...[...'EVTKBC'].map(v => 'f' + v)]) CASES[c] = n++; }
  const planche = () => toile(COLS * CL, 8 * CH, c => {
    c.fillStyle = '#fff6ec'; c.fillRect(0, 0, c.canvas.width, c.canvas.height); // case 0 : la tranche
    const carte = (n, svg) => {
      c.save(); c.translate(n % COLS * CL + MARGE, (n / COLS | 0) * CH + MARGE); const l = CL - 2 * MARGE, h = CH - 2 * MARGE, b = l * .028;
      c.beginPath(); c.roundRect(0, 0, l, h, l * .15); c.lineWidth = l * .018; c.strokeStyle = '#cdbba8'; c.stroke(); c.beginPath(); c.roundRect(b, b, l - 2 * b, h - 2 * b, l * .125); c.clip(); c.scale(l / 84, h / 124); peindreSvg(c, svg); c.restore();
    };
    carte(1, DOS); for (const [n, i] of Object.entries(CASES)) carte(i, face({ k: n[0], v: n.slice(1) }));
  });
  const feutre = ([t, t2, t3, om]) => toile(1536, 1536, (c, n) => { // 9,6 largeurs de carte de côté, les piles au milieu
    const u = n / 9.6; c.fillStyle = t; c.fillRect(0, 0, n, n); c.translate(n / 2, n / 2); c.scale(u, u);
    const rond = (r, f) => { c.beginPath(); c.arc(0, 0, r, 0, 7); c.fillStyle = f; c.fill(); }, fil = (r, l, f) => { c.beginPath(); c.arc(0, 0, r, 0, 7); c.lineWidth = l; c.strokeStyle = f; c.stroke(); };
    rond(2.36, om); rond(2.33, t2); fil(2.25, .012, '#f5b53d66'); rond(1.5, om); rond(1.47, t3); fil(1.4, .01, '#f5b53d55');
    for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; c.save(); c.translate(Math.sin(a) * 1.87, -Math.cos(a) * 1.87); c.rotate(a); c.scale(.0145, .0145); c.translate(-12, -12); c.fillStyle = t3; c.fill(new Path2D(SYMBOLES['hsml'[i % 4]])); c.restore(); }
    const l = c.createRadialGradient(0, 0, .6, 0, 0, 4.6); l.addColorStop(0, '#ffe9c826'); l.addColorStop(.45, '#ffe9c80a'); l.addColorStop(.6, '#0000'); l.addColorStop(1, '#00000080'); c.fillStyle = l; c.fillRect(-5, -5, 10, 10);
  });
  const poil = () => toile(256, 256, (c, n) => { c.fillStyle = '#808080'; c.fillRect(0, 0, n, n); c.lineWidth = 1; for (let i = 0; i < 5200; i++) { const v = Math.random() * 255 | 0, x = Math.random() * n, y = Math.random() * n, a = Math.random() * 7; c.strokeStyle = `rgba(${v},${v},${v},.34)`; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 4, y + Math.sin(a) * 4); c.stroke(); } });
  const lueur = () => toile(512, 512, (c, n) => { const r = n / 2, l = c.createRadialGradient(r, r, r * .74, r, r, r); [[0, '#fff0'], [.44, '#ffffff22'], [.53, '#fff'], [.58, '#fff'], [.67, '#ffffff22'], [1, '#fff0']].forEach(([k, f]) => l.addColorStop(k, f)); c.fillStyle = l; c.fillRect(0, 0, n, n); });

  // --- La table ---
  /** Une carte : deux faces arrondies en bandes, pour pouvoir plier, et la tranche. « partie » : 0 tranche, 1 recto, 2 dos. */
  function carteGeo() {
    const r = .15, b = RAP / 2, bord = [], po = [], no = [], uv = [], pa = [], ix = [];
    for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI / 2; bord.push([.5 - r + Math.sin(a) * r, b - r + Math.cos(a) * r]); }
    for (let i = 1; i < 5; i++) bord.push([.5, (b - r) * (1 - i / 2.5)]);
    for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI / 2; bord.push([.5 - r + Math.cos(a) * r, -(b - r) - Math.sin(a) * r]); }
    const pt = (x, y, z, n, q) => { po.push(x, y, z); no.push(...n); uv.push(x + .5, y / RAP + .5); pa.push(q); return pa.length - 1; };
    for (const s of [1, -1]) bord.forEach(([x, y], i) => { const a = pt(-x, y, s / 2, [0, 0, s], s > 0 ? 1 : 2), d = pt(x, y, s / 2, [0, 0, s], s > 0 ? 1 : 2); if (i) s > 0 ? ix.push(a - 2, a, d - 2, d - 2, a, d) : ix.push(a - 2, d - 2, a, d - 2, d, a); });
    const tour = [...bord.map(([x, y]) => [x, y]), ...bord.map(([x, y]) => [-x, y]).reverse()];
    tour.forEach(([x, y], i) => {
      const [u, v] = tour[(i + 1) % tour.length], l = Math.hypot(u - x, v - y); if (l < 1e-6) return;
      const n = [-(v - y) / l, (u - x) / l, 0], a = pt(x, y, .5, n, 0); pt(x, y, -.5, n, 0); pt(u, v, .5, n, 0); pt(u, v, -.5, n, 0); ix.push(a, a + 2, a + 1, a + 2, a + 3, a + 1);
    });
    const geo = new T3.BufferGeometry(); for (const [k, t, n] of [['position', po, 3], ['normal', no, 3], ['uv', uv, 2], ['partie', pa, 1]]) geo.setAttribute(k, new T3.Float32BufferAttribute(t, n)); geo.setIndex(ix); return geo;
  }
  const MAX = 380;
  function batir(zinzin) {
    const T = T3, tons = zinzin ? ['#0e4a52', '#14606a', '#1b7380', '#08323a'] : ['#3b1638', '#4c2048', '#5c2a57', '#2a0e28'], rendu = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    rendu.toneMapping = T.NoToneMapping; rendu.shadowMap.enabled = true; rendu.shadowMap.type = T.PCFShadowMap;
    zone.prepend(rendu.domElement); rendu.domElement.addEventListener('webglcontextrestored', () => reveiller());
    const scene = new T.Scene(), oeil = new T.PerspectiveCamera(30, 1, 3, 40), pm = new T.PMREMGenerator(rendu), piece = new T.RoomEnvironment();
    scene.environment = pm.fromScene(piece, .04).texture; scene.environmentIntensity = .3; pm.dispose(); piece.dispose();
    scene.background = texture(toile(4, 256, (c, l, h) => { const d = c.createLinearGradient(0, 0, 0, h); d.addColorStop(0, tons[3]); d.addColorStop(.16, tons[0]); d.addColorStop(.3, tons[3]); d.addColorStop(1, tons[3]); c.fillStyle = d; c.fillRect(0, 0, l, h); }));
    oeil.position.set(0, Math.sin(ANGLE) * LOIN, Math.cos(ANGLE) * LOIN); oeil.lookAt(0, 0, 0); oeil.updateMatrixWorld();
    const soleil = new T.DirectionalLight('#ffeedd', 1.95); soleil.position.set(-3, 11, -.5); soleil.target.position.set(0, 0, .4); soleil.castShadow = true;
    soleil.shadow.mapSize.set(2048, 2048); Object.assign(soleil.shadow.camera, { left: -3.6, right: 3.6, top: 4.2, bottom: -5, near: 2, far: 18 }); soleil.shadow.radius = 5; soleil.shadow.bias = -.0006; soleil.shadow.normalBias = .004;
    scene.add(soleil, soleil.target, new T.HemisphereLight('#fff4ea', tons[1], .82));
    const pose = (geo, m, y = 0) => { const o = new T.Mesh(geo, m); o.position.y = y; o.receiveShadow = true; scene.add(o); return o; };
    // le plateau rond, sa bordure laquée et son filet de laiton : on n'en voit que le fond, l'autre joueur est juste derrière
    const R = 4.3, zc = 1.55, grain = texture(poil(), false); grain.wrapS = grain.wrapT = T.RepeatWrapping; grain.repeat.set(9, 9);
    const drap = new T.CircleGeometry(R, 96).rotateX(-Math.PI / 2).translate(0, 0, zc), q = drap.attributes.position, w = drap.attributes.uv; for (let i = 0; i < q.count; i++) w.setXY(i, q.getX(i) / 9.6 + .5, .5 - q.getZ(i) / 9.6);
    pose(drap, new T.MeshLambertMaterial({ map: texture(feutre(tons)), bumpMap: grain, bumpScale: 1.6 }));
    const profil = [[0, -.02], [.02, .05], [.07, .09], [.16, .11], [.27, .08], [.33, 0], [.34, -.14], [.3, -.5]].map(([x, y]) => new T.Vector2(R + x, y));
    pose(new T.LatheGeometry(new T.SplineCurve(profil).getPoints(28), 128).translate(0, 0, zc), new T.MeshStandardMaterial({ color: zinzin ? '#0a3c45' : '#54203c', roughness: .28, side: T.DoubleSide })).castShadow = true;
    pose(new T.TorusGeometry(R + .012, .018, 8, 160).rotateX(Math.PI / 2).translate(0, .03, zc), new T.MeshStandardMaterial({ color: '#e0a94a', roughness: .3, metalness: 1, envMapIntensity: 2.4 }));
    // l'anneau de lumière, à la couleur demandée
    const halo = new T.Mesh(new T.PlaneGeometry(3.9, 3.9).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: texture(lueur()), transparent: true, opacity: .6, depthWrite: false })); halo.position.y = .006; scene.add(halo);
    // toutes les cartes en un seul dessin
    const geo = carteGeo(), cases = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3), img = texture(planche()), mat = new T.MeshLambertMaterial({ map: img }); geo.setAttribute('iCarte', cases);
    const val = { uCase: { value: new T.Vector4(CL / (COLS * CL), 1 / 8, MARGE / CL, MARGE / CH) } };
    mat.onBeforeCompile = s => {
      s.uniforms.uCase = val.uCase;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float partie; attribute vec3 iCarte; uniform vec4 uCase;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          { float n = partie < .5 ? 0. : partie < 1.5 ? iCarte.x : 1.; vec2 q = partie < .5 ? vec2(.5) : uCase.zw + uv * (1. - 2. * uCase.zw); if (partie > 1.5) q.x = 1. - q.x;
            vMapUv = vec2((mod(n, 8.) + q.x) * uCase.x, 1. - (floor(n / 8. + .001) + 1. - q.y) * uCase.y); }`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal.y -= sign(position.z) * 2. * iCarte.y * position.y * abs(normal.z);')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.z += iCarte.y * (position.y * position.y - .18) / max(iCarte.z, .001);'); // la carte plie en vol
    };
    const ombre = new T.MeshDepthMaterial(); ombre.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 iCarte;').replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.z += iCarte.y * (position.y * position.y - .18) / max(iCarte.z, .001);'); };
    const jeu = new T.InstancedMesh(geo, mat, MAX); jeu.instanceColor = new T.InstancedBufferAttribute(new Float32Array(MAX * 3).fill(1), 3); jeu.castShadow = jeu.receiveShadow = true; jeu.customDepthMaterial = ombre; jeu.frustumCulled = false; jeu.count = 0; for (const a of [jeu.instanceMatrix, jeu.instanceColor, cases]) a.setUsage(T.DynamicDrawUsage); scene.add(jeu);
    // l'œil sur mes cartes que l'autre connaît
    const yeux = new T.InstancedMesh(new T.CircleGeometry(.155, 28), new T.MeshLambertMaterial({ map: texture(toile(128, 128, c => { c.fillStyle = ZINZIN.V.bg; c.fillRect(0, 0, 128, 128); c.fillStyle = ZINZIN.V.ink; c.translate(20, 20); c.scale(88 / 24, 88 / 24); c.fill(new Path2D(ZINZIN.V.d), 'evenodd'); })) }), 64); yeux.count = 0; yeux.frustumCulled = false; yeux.receiveShadow = true; scene.add(yeux);
    sc = { rendu, scene, oeil, soleil, jeu, cases, yeux, halo, rid: 0, dernier: 0, anims: new Set(), cartes: new Map(), tas: [], talon: 0, lent: 0, dpr: Math.min(devicePixelRatio || 1, 2.5), col: '' };
    sc.du = jeton3D(); sc.fete = jeton3D();
    const X = new T.Vector3(1, 0, 0); sc.Q = { face: new T.Quaternion().setFromAxisAngle(X, -Math.PI / 2), dos: new T.Quaternion().setFromAxisAngle(X, Math.PI / 2), oeil: oeil.quaternion.clone() };
    mesurer(); rendu.compile(scene, oeil); // tout est prêt avant le premier effet
  }
  /** Un gros jeton émaillé, cerclé de laiton : il porte une addition (+4) ou un symbole. */
  function jeton3D() {
    const T = T3, r = .43, e = .085, c = toile(256, 256, () => {}), img = texture(c), or = new T.MeshStandardMaterial({ color: '#f0b955', roughness: .3, metalness: .85, envMapIntensity: 2.2 }), o = new T.Group(), rec = new T.CircleGeometry(r, 48);
    const f = new T.Mesh(T.BufferGeometryUtils.mergeGeometries([rec.clone().translate(0, 0, e / 2), rec.clone().rotateY(Math.PI).translate(0, 0, -e / 2)]), new T.MeshLambertMaterial({ map: img })), b = new T.Mesh(T.BufferGeometryUtils.mergeGeometries([new T.CylinderGeometry(r, r, e, 48, 1, true).rotateX(Math.PI / 2), new T.TorusGeometry(r, .032, 8, 48).translate(0, 0, e / 2), new T.TorusGeometry(r, .032, 8, 48).translate(0, 0, -e / 2)]), or);
    f.castShadow = b.castShadow = true; rec.dispose(); o.add(f, b); o.visible = false; sc.scene.add(o); return { o, c, img, quoi: '' };
  }
  function graver(j, quoi) { // « +4 », ou la lettre d'une carte spéciale
    if (j.quoi === quoi) return; j.quoi = quoi; const c = j.c.getContext('2d'), z = ZINZIN[quoi]; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = z ? z.bg : quoi === 'R' ? COULEURS[p.col].f : '#f5512b'; c.fillRect(0, 0, 256, 256);
    c.fillStyle = c.strokeStyle = z ? z.ink : quoi === 'R' ? COULEURS[p.col].e : '#2e0800'; c.globalAlpha = .35; c.lineWidth = 5; c.beginPath(); c.arc(128, 128, 110, 0, 7); c.stroke(); c.globalAlpha = 1;
    if (quoi[0] === '+') { c.font = `900 ${quoi.length > 2 ? 104 : 124}px SG, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(quoi, 124, 136); } else { c.translate(57, 57); c.scale(142 / 24, 142 / 24); c.fill(new Path2D(z ? z.d : FLECHES), 'evenodd'); }
    j.img.needsUpdate = true;
  }

  // --- La mise en page, en points d'écran ; la 3D s'y accroche ---
  function plan() {
    const W = el.clientWidth, h = el.clientHeight; if (g?.W === W && g.h === h) return g;
    const u = Math.min(1.12, Math.max(.7, Math.min(h / 844, W / 372))), t = 1.1 * u, yMain = h - 72 - 14 - H * t, yEtat = yMain - 100 * u, haut = 78, yAutre = haut + 8 + 46 * u;
    const milieu = (yAutre + 50 * u + yEtat) / 2 + 2 * u, e0 = Math.min(118 * u, W / 3.2);
    g = { W, h, u, t, yMain, yEtat, yAutre, milieu, e0, F: e0 * LOIN };
    el.style.setProperty('--u', u);
    const px = (q, x, y) => { const e = el.querySelector(q); e.style.left = x + 'px'; e.style.top = y + 'px'; };
    px('.etiq.p', W / 2 - .66 * e0, milieu + .78 * e0); px('.etiq.coul', W / 2 + .66 * e0, milieu + .78 * e0);
    px('.etat', 0, yEtat); px('.bulle.autre', 72, haut - 8); px('.banniere', W / 2, yEtat - 24 * u); for (const c of ['g', 'd']) el.querySelector('.suite.' + c).style.top = h - 72 - 30 * u + 'px';
    el.querySelector('.bulle.moi').style.bottom = h - yMain + 18 * u + 'px';
    const b = el.querySelector('.pioche').style; b.left = W / 2 - 1.24 * e0 + 'px'; b.top = milieu - 1.1 * e0 + 'px'; b.width = 1.14 * e0 + 'px'; b.height = 1.84 * e0 + 'px';
    return g;
  }
  function mesurer() {
    const { W, h, milieu, e0 } = plan(); if (!W || !h) return;
    const plein = 2 * Math.max(milieu, h - milieu), o = sc.oeil; // l'axe de l'œil passe entre les deux piles, où qu'elles soient à l'écran
    o.fov = 2 * Math.atan(plein / 2 / (e0 * LOIN)) * 180 / Math.PI; o.aspect = W / plein; o.setViewOffset(W, plein, 0, milieu > h - milieu ? 0 : plein - h, W, h);
    sc.rendu.setPixelRatio(sc.dpr); sc.rendu.setSize(W, h); reveiller();
  }
  /** Le point de l'espace qui se voit en (x, y) à l'écran, à cette profondeur. */
  const espace = (x, y, prof) => new T3.Vector3((x - g.W / 2) / g.F * prof, -(y - g.milieu) / g.F * prof, -prof).applyQuaternion(sc.Q.oeil).add(sc.oeil.position);
  const tourne = (x = 0, y = 0, z = 0) => new T3.Quaternion().setFromEuler(new T3.Euler(x, y, z));
  /** Une place tenue devant l'œil : taille s en points, angle r en degrés. */
  const devant = (x, y, r, s, prof, penche = -.1, dos = false) => ({ p: espace(x, y, prof), q: sc.Q.oeil.clone().multiply(tourne(penche)).multiply(tourne(0, 0, -r * Math.PI / 180)).multiply(tourne(0, dos ? Math.PI + .05 : .05)), s: s * L * prof / g.F, e: .013 });
  const surTalon = n => ({ p: new T3.Vector3(-.66 + (alea(n) - .5) * .018, (n + .5) * EP, (alea(n + 50) - .5) * .018), q: sc.Q.dos.clone().premultiply(tourne(0, (alea(n + 9) - .5) * .03)), s: 1, e: EP });
  const surPile = (b, n) => { const a = n ? (alea(b.i) - .5) * .5 : .03; return { p: new T3.Vector3(.66 + (n ? alea(b.i + 7) - .5 : 0) * .1, (n + .5) * EP + .002, (n ? alea(b.i + 13) - .5 : 0) * .1), q: sc.Q.face.clone().premultiply(tourne(0, a)), s: 1, e: EP }; };

  /** Ma main : une rangée, puis deux ; quand les cartes seraient trop serrées pour le doigt, la main défile. */
  function placerMain(q) {
    const { W, h, u } = plan(), main = trier(q.main), k = main.length, rangs = k > 8 ? 2 : 1, s = rangs === 2 ? .87 * u : g.t, par = Math.ceil(k / rangs), libre = W - 22 - L * s;
    const pas = par > 1 ? Math.max(Math.min(66 * u, libre / (par - 1)), rangs === 2 ? 35 : 0) : 0;
    large = Math.max(0, pas * (par - 1) - libre); if (doigt?.mode !== 'defile' && !sc?.elan) defil = borne(defil, -large / 2, large / 2);
    lieux = main.map((c, n) => {
      const rang = Math.floor(n / par), nb = rang ? k - par : par, i = n - rang * par, t = i - (nb - 1) / 2, leve = don ? c.i !== don.i : !!c.ok && q.tour && !q.fini, a = large ? 0 : Math.min(3.4, 20 / nb);
      const bas = h - 72 - (rangs === 2 ? 4 : 12) * u - H * s / 2, y = bas - (rangs === 2 && !rang ? 60 * u : 0) + (large ? 0 : t * t * a * pas * .0088);
      return { c, x: W / 2 + t * pas - defil, y: y - (leve ? (rangs === 2 ? 15 : 24) * u : 0), r: t * a, s, n, rang, leve, lift: leve ? 24 * u : 0 };
    });
    return lieux;
  }
  function placeMain(l) {
    const haut = l.c.i === survol || choix?.i === l.c.i, d = doigt?.mode === 'tire' && doigt.i === l.c.i;
    if (d) return devant(doigt.x, doigt.y - 46 * g.u, doigt.penche || 0, g.t * 1.06, LOIN * .68, -.25);
    return devant(l.x, l.y - (haut ? 16 * g.u : 0), haut ? l.r * .5 : l.r, l.s * (haut ? 1.07 : 1), LOIN * .745 - l.n * .045 - l.rang * .3 - (haut ? .5 : 0));
  }
  const pasAutre = m => m > 1 ? Math.min(36 * g.u, (g.W - 110 * g.u) / (m - 1)) : 0;
  function placeAutre(c, n, m) {
    const { W, u, yAutre } = g, s = .64 * u, t = n - (m - 1) / 2, pa = pasAutre(m), a = Math.min(4, 26 / m), vue = !!c.v;
    return devant(W / 2 + t * pa, yAutre + t * t * a * pa * .006 + (vue ? 15 * u : 0), t * a, s * (vue ? 1.08 : 1), LOIN * .985 - n * .03 - (vue ? .2 : 0), .16, !vue);
  }

  // --- Le mouvement : chaque carte a un vol, du point où elle est vers sa place ---
  const maintenant = () => performance.now();
  function voler(b, a, { ms = 560, delai = 0, arc = 0, pli = 0, cote = 0, tours = 0, fin } = {}) {
    if (calme.matches) ms = delai = 0;
    if (!ms && !delai) { b.p.copy(a.p); b.q.copy(a.q); b.s = a.s; b.e = a.e; b.pli = 0; b.vol = null; fin?.(); return reveiller(); }
    b.vol = { t: maintenant() + delai, ms, B: a, arc, pli, cote, tours, fin }; reveiller();
  }
  function avancer(b, t) {
    const v = b.vol; if (t < v.t) return;
    if (!v.A) v.A = { p: b.p.clone(), q: b.q.clone(), s: b.s, e: b.e };
    const k = Math.min(1, (t - v.t) / v.ms), A = v.A, B = v.B;
    if (v.genre === 'tornade') { // la spirale qui avale tout
      const m = doux(k), r0 = Math.hypot(A.p.x, A.p.z + .2), a = Math.atan2(A.p.z + .2, A.p.x) + m * 9.5 + v.cote * .5, r = Math.min(r0, 2.4) * (1 - sort(k)) + Math.max(0, r0 - 2.4) * (1 - k) ** 6 + (.25 + .5 * alea(b.i)) * m * (1 - k * .5);
      b.p.set(Math.cos(a) * r, A.p.y + (.9 + alea(b.i + 3) * 1.3 - A.p.y) * m, .1 * m + Math.sin(a) * r - .2 * (1 - m)); b.q.copy(A.q).premultiply(tourne(m * 7 * (alea(b.i) - .3), -m * 9.5, m * 3)); b.s = A.s + (B.s - A.s) * m;
    } else {
      const m = v.arc > .3 ? 1 - (1 - k) ** 1.9 : sort(k); // un jet : vite, puis la carte retombe de son poids
      b.p.lerpVectors(A.p, B.p, m); b.p.y += v.arc * 4 * k * (1 - k); b.p.x += v.cote * 4 * k * (1 - k);
      b.q.slerpQuaternions(A.q, B.q, v.arc > .3 ? doux(borne(k / .82, 0, 1)) : m); if (v.tours) b.q.premultiply(tourne(0, v.tours * 2 * Math.PI * (1 - sort(k)), 0));
      b.s = A.s + (B.s - A.s) * m; b.e = A.e + (B.e - A.e) * (k > .9 ? (k - .9) * 10 : 0); b.pli = v.pli * Math.sin(Math.PI * k) * (1 - k * .3);
    }
    if (k === 1) { if (v.genre !== 'tornade') { b.p.copy(B.p); b.q.copy(B.q); } b.s = B.s; b.e = B.e; b.pli = 0; b.vol = null; v.fin?.(); }
  }
  function boucle(t) {
    if (!sc) return; sc.rid = 0;
    const brut = t - sc.dernier, dt = borne(brut, 1, 50); sc.dernier = t; let encore = false;
    if (sc.suit && brut > 26) { if (++sc.lent > 14 && sc.dpr > 1.5) { sc.lent = 0; sc.dpr = Math.max(1.5, sc.dpr - .5); mesurer(); } } else if (sc.lent > 0) sc.lent -= .25; // un téléphone un peu lent : moins de points
    for (const a of sc.anims) a(t, dt);
    for (const b of sc.cartes.values()) {
      if (b.vol) { avancer(b, t); encore = true; }
      if (b.colle) { const a = b.colle, f = 1 - Math.exp(-dt / 28); b.p.lerp(a.p, f); b.q.slerp(a.q, f); b.s += (a.s - b.s) * f; b.pli = 0; if (b.p.distanceToSquared(a.p) > 1e-6) encore = true; }
      const d = b.clair - b.teinte; if (Math.abs(d) > .01) { b.teinte += d * (1 - Math.exp(-dt / 90)); encore = true; } else b.teinte = b.clair;
    }
    dessiner(); sc.rendu.render(sc.scene, sc.oeil);
    sc.suit = encore || sc.anims.size > 0; if (sc.suit && !sc.rid) sc.rid = requestAnimationFrame(boucle);
  }
  function reveiller() { if (sc && !sc.rid) { sc.suit = false; sc.dernier = performance.now(); sc.rid = requestAnimationFrame(boucle); } }
  const anime = (ms, f, delai = 0) => new Promise(ok => { const s = sc; if (calme.matches) { f(1, 16); reveiller(); return ok(); } const d = maintenant() + delai, a = (t, dt) => { if (t < d) return; const k = borne((t - d) / ms, 0, 1); f(k, dt); if (k === 1) { s.anims.delete(a); ok(); } }; s.anims.add(a); reveiller(); });
  let M, V, Qz;
  function dessiner() { // recopie les cartes dans les instances
    const { jeu, cases } = sc; M ??= new T3.Matrix4(); V ??= new T3.Vector3(); Qz ??= new T3.Quaternion(); let n = 0, y = 0;
    const met = (p, q, s, e, f, pli, t) => { if (n >= MAX) return; M.compose(p, q, V.set(s, s, e)); M.toArray(jeu.instanceMatrix.array, n * 16); cases.array.set([f, pli, e], n * 3); jeu.instanceColor.array.fill(t, n * 3, n * 3 + 3); n++; };
    for (const b of sc.cartes.values()) {
      met(b.p, b.q, b.s, b.e, b.f, b.pli, b.teinte);
      if (b.vu && y < 64) { const o = new T3.Vector3(-.28 * b.s, .79 * b.s, .03).applyQuaternion(b.q).add(b.p); M.compose(o, b.q, V.set(b.s, b.s, 1)); sc.yeux.setMatrixAt(y++, M); }
    }
    sc.talonV ??= []; for (let i = sc.talonV.length; i < sc.talon; i++) sc.talonV.push(surTalon(i));
    for (let i = 0; i < sc.talon; i++) { const a = sc.talonV[i]; met(a.p, a.q, 1, EP, 1, 0, 1); }
    jeu.count = n; jeu.instanceMatrix.needsUpdate = jeu.instanceColor.needsUpdate = cases.needsUpdate = true; sc.yeux.count = y; sc.yeux.instanceMatrix.needsUpdate = true;
  }

  // --- Du jeu reçu à la table ---
  const num = c => c.v ? CASES[c.k + c.v] : 0;
  function creer(i, a) { const b = { i, p: a.p.clone(), q: a.q.clone(), s: a.s, e: a.e, f: 0, pli: 0, teinte: 1, clair: 1, vol: null, ou: '' }; sc.cartes.set(i, b); return b; }
  const ids = ['h', 's', 'm', 'l'];
  /** Met chaque carte à sa place. direct : sans trajet. */
  function ranger(q, direct = false) {
    plan(); const d = q.evts.at(-1), neuf = manche !== q.id;
    if (neuf) { manche = q.id; choix = don = null; survol = defil = 0; doigt = null; sc?.cartes.clear(); if (sc) { sc.tas = []; sc.pret = false; sc.du.o.visible = sc.fete.o.visible = false; sc.anims.clear(); sc.elan = false; } }
    placerMain(q); boutons(q);
    if (!sc) return;
    const debut = !sc.pret; sc.pret = true;
    const donne = debut && !d && q.main.length === 7 && q.autre.length === 7 && !calme.matches; // on ne distribue que pour une manche neuve
    if (debut && !donne) direct = true;
    const evt = !debut && d?.n > vu ? d : null, tornade = evt?.t === 'pose' && evt.c.v === 'T', echange = evt?.t === 'pose' && evt.c.v === 'E', apres = evt?.t === 'pose' ? 430 : 0; // la carte se pose, puis on pioche
    const mains = new Set([...q.main, ...q.autre].map(c => c.i));
    sc.tas = sc.tas.filter(b => !mains.has(b.i));
    // la pile : ce qui arrive se pose dessus, le reste est déjà là
    const pose = [];
    for (const c of q.pile) { let b = sc.cartes.get(c.i); if (b && sc.tas.includes(b)) continue; const neuve = !b; b ??= creer(c.i, donne ? surTalon(95) : surPile({ i: c.i }, sc.tas.length)); b.f = num(c); b.ou = 'pile'; b.vu = false; b.clair = 1; b.colle = null; sc.tas.push(b); pose.push([b, neuve && !donne]); }
    const tas = q.tas ?? q.pile.length;
    while (sc.tas.length < tas) { const i = -(tas - sc.tas.length), b = creer(i, surPile({ i }, 0)), r = alea(i); b.f = CASES['hsml'[r * 4 | 0] + (alea(i + 5) * 10 | 0)]; b.ou = 'pile'; sc.tas.unshift(b); b.bas = true; }
    const trop = sc.tas.splice(0, sc.tas.length - tas); // la pile repart dans la pioche
    trop.forEach((b, n) => voler(b, surTalon(n), { ms: 480, delai: direct ? 0 : Math.min(n * 9, 420), arc: .8 + n * .004, fin: () => sc?.cartes.delete(b.i) })); if (trop.length && !direct) bruit('melange', 0, .5);
    sc.tas.forEach((b, n) => {
      const a = surPile(b, n), x = pose.find(l => l[0] === b);
      if (x && !x[1] && !direct) { voler(b, a, donne ? { ms: 560, delai: 450 + 14 * 62 + 160, arc: 1, pli: .2 } : { ms: 540, arc: .75, pli: .24 }); }
      else if (!b.vol || direct) { b.vol = null; b.p.copy(a.p); b.q.copy(a.q); b.s = a.s; b.e = a.e; b.pli = 0; } else b.vol.B = a;
    });
    // les cartes qui n'existent plus
    for (const [i, b] of sc.cartes) if (b.ou !== 'pile' && !mains.has(i)) {
      if (direct || b.part) { if (direct) sc.cartes.delete(i); continue; }
      b.part = true; b.colle = null; b.clair = 1; b.vu = false;
      if (tornade) { voler(b, { p: new T3.Vector3(), q: b.q, s: .45, e: .013 }, { ms: 900, delai: 300 + alea(i) * 220, cote: alea(i + 1), fin: () => sc?.cartes.delete(i) }); if (b.vol) b.vol.genre = 'tornade'; }
      else voler(b, { p: new T3.Vector3(0, 1.4, 0), q: b.q, s: .01, e: .013 }, { ms: 420, fin: () => sc?.cartes.delete(i) });
    }
    // les deux mains
    let n = 0; const talon = q.talon ?? 30, arrive = (donne ? 15 : 0) + [...q.main, ...q.autre].filter(c => !sc.cartes.has(c.i)).length;
    const vient = { main: q.main.some(c => !sc.cartes.has(c.i)), autre: q.autre.some(c => !sc.cartes.has(c.i)) }; // la main s'ouvre quand les cartes arrivent
    const poser1 = (c, a, ou, rang, l) => {
      let b = sc.cartes.get(c.i); const neuve = !b, f = num(c), avant = b?.ou, revele = !neuve && f && !b.f && ou === 'autre' && avant === ou;
      if (neuve) { b = creer(c.i, tornade ? { p: new T3.Vector3(Math.cos(rang * 2.1) * .5, 1.3 + alea(c.i) * .6, .1 + Math.sin(rang * 2.1) * .5), q: tourne(rang, rang * 2, 0), s: .001, e: .013 } : surTalon(Math.max(0, talon - 1 + (donne ? 15 : 0) + arrive - n))); b.cree = true; }
      if (f) b.f = f; b.ou = ou; b.vu = ou === 'main' && !!c.vue;
      b.clair = ou === 'main' && q.tour && !l.leve && !q.fini && !don && !attente ? .6 : 1;
      const tire = doigt?.mode === 'tire' && doigt.i === c.i; b.colle = tire ? a : null; if (tire) { b.vol = null; return reveiller(); }
      if (direct) { b.vol = null; b.p.copy(a.p); b.q.copy(a.q); b.s = a.s; b.e = a.e; b.pli = 0; return; }
      if (neuve) {
        const delai = donne ? 450 + (rang * 2 + (ou === 'autre' ? 1 : 0)) * 62 : tornade ? 1180 + rang * 55 : apres + n * 110; n++;
        return voler(b, a, { ms: tornade ? 620 : donne ? 520 : 640, delai, arc: tornade ? .2 : ou === 'main' ? .95 : .6, pli: -.14, tours: tornade ? .6 : 0 });
      }
      if (avant !== ou) return voler(b, a, { ms: avant === 'pile' ? 380 : 760, delai: echange ? 380 + rang * 45 : 300, arc: echange ? .8 : 1, cote: echange ? (ou === 'main' ? -.5 : .5) : 0, pli: -.1 });
      if (revele) { const vue = evt?.c?.v === 'V'; if (vue) sc.vise = [g.W / 2 + (rang - (q.autre.length - 1) / 2) * pasAutre(q.autre.length), g.yAutre]; return voler(b, a, { ms: 560, delai: vue ? 1560 : apres + 120 + rang * 55, arc: .32 }); } // elle se retourne vers moi
      if (b.vol) { if (b.cree || b.vol.arc > .3 || b.vol.t > maintenant()) { b.vol.B = a; return; } } // déjà en route : on corrige l'arrivée
      if (b.p.distanceToSquared(a.p) + (b.q.angleTo(a.q) + Math.abs(b.s - a.s)) * .1 > 1e-5) voler(b, a, { ms: doigt ? 130 : 300, delai: !doigt && evt && vient[ou] ? apres + 120 : 0 }); else if (b.vol) b.vol.B = a;
    };
    lieux.forEach((l, k) => poser1(l.c, placeMain(l), 'main', k, l));
    q.autre.forEach((c, k) => poser1(c, placeAutre(c, k, q.autre.length), 'autre', k));
    for (const b of sc.cartes.values()) if (!b.vol) b.cree = false;
    if (donne) { sc.talon = talon; sonDistribue(); } else sc.talon = talon;
    // l'addition à payer, posée sur la pioche
    const du = sc.du; if (!q.due || q.fini) { if (du.o.visible && !du.part) { du.part = true; const s = du.o.scale.x; anime(300, k => { du.o.scale.setScalar(Math.max(.001, s * (1 - k))); if (k === 1) { du.o.visible = du.part = false; } }); } }
    else if (!du.o.visible || du.part || du.quoi !== '+' + q.due) annoncer(q.due, direct);
    teinter(q.col, direct); reveiller();
  }
  function annoncer(n, direct) {
    const { o } = sc.du, tour = sc.du.tour = {}, deja = o.visible; sc.du.part = false;
    const fin = espace(g.W / 2 - .66 * g.e0, g.milieu - .16 * g.e0, LOIN - 1.1);
    const f = k => { if (sc?.du.tour !== tour) return; if (!o.visible || k > .4 && sc.du.quoi !== '+' + n) { graver(sc.du, '+' + n); o.visible = true; } const s = sort(k); o.position.copy(fin); o.position.y += .9 * 4 * k * (1 - k); o.quaternion.copy(sc.Q.oeil).multiply(tourne(-.12, (1 - s) * Math.PI * 4, 0)); o.scale.setScalar(Math.max(.001, (deja ? 1 : Math.min(1, k * 3)) * (1 + .5 * Math.sin(Math.PI * k)) * .98)); };
    if (direct) f(1); else anime(760, f, 430);
  }
  function teinter(col, direct) {
    if (sc.col === col) return; sc.col = col; const m = sc.halo.material, A = m.color.clone(), B = new T3.Color(COULEURS[col].c), tour = sc.teint = {};
    if (direct) { m.color.copy(B); return; }
    anime(620, k => { if (sc.teint !== tour) return; const s = sort(k); m.color.lerpColors(A, B, Math.min(1, k * 3)); sc.halo.scale.setScalar(k < .15 ? 1 : .55 + .45 * sort((k - .15) / .85)); m.opacity = .6 + .4 * Math.sin(Math.PI * s); }, 330);
  }
  /** Le jeton d'une carte spéciale jaillit de la pile, tourne, se montre, puis va là où il agit. */
  function feter(quoi, vers) {
    if (!sc || calme.matches) return; const f = sc.fete, tour = f.tour = {}, o = f.o, A = new T3.Vector3(.66, .9, 0), B = espace(g.W / 2, g.milieu - .3 * g.e0, LOIN * .76), C = vers ? espace(vers[0], vers[1], LOIN * .8) : B; graver(f, quoi); o.visible = false;
    anime(1350, k => {
      if (f.tour !== tour) return; const a = sort(borne(k / .3, 0, 1)), z = doux(borne((k - .74) / .26, 0, 1)); o.visible = k > 0 && k < 1;
      o.position.lerpVectors(A, B, a).lerp(C, z); o.scale.setScalar(Math.max(.001, (.2 + .9 * a) * (1 - z * (vers ? .75 : 1)))); o.quaternion.copy(sc.Q.oeil).multiply(tourne(-.1, (1 - sort(borne(k / .45, 0, 1))) * Math.PI * 4 + (quoi === 'E' || quoi === 'R' ? 0 : z * Math.PI), quoi === 'E' || quoi === 'R' || quoi === 'T' ? -doux(borne((k - .3) / .45, 0, 1)) * Math.PI * 2 : 0));
    }, 400);
  }
  function secouer(f) { if (!sc || calme.matches) return; const o = sc.oeil, P = o.position.clone(); anime(260, k => { const a = f * (1 - k); o.position.set(P.x + Math.sin(k * 40) * a, P.y + Math.cos(k * 33) * a * .6, P.z); if (k === 1) o.position.set(0, Math.sin(ANGLE) * LOIN, Math.cos(ANGLE) * LOIN); }, 520); }

  // --- Des boutons invisibles doublent ma main : clavier et lecteurs d'écran ---
  function boutons(q) {
    const l = new Map([...table.children].map(e => [+e.dataset.i, e])); let av = null;
    for (const { c } of lieux) { let e = l.get(c.i); l.delete(c.i); if (!e) { e = document.createElement('button'); e.className = 'c'; e.dataset.i = c.i; } const t = nomCarte(c) + (c.ok && q.tour ? ', jouable' : '') + (c.vue ? `, vue par ${S.autre}` : ''); if (e.ariaLabel !== t) e.ariaLabel = t; if (av ? av.nextSibling !== e : table.firstChild !== e) av ? av.after(e) : table.prepend(e); av = e; }
    for (const e of l.values()) e.remove();
    const bord = L * .5 * (lieux[0]?.s || 1); let a = 0, b = 0; for (const l of lieux) { if (l.x < -bord * .2) a++; if (l.x > g.W + bord * .8) b++; }
    for (const [c, n] of [['g', large && defil > -large / 2 + 4], ['d', large && defil < large / 2 - 4]]) { const e = el.querySelector('.suite.' + c); e.hidden = !n; poserTexte(e, c === 'g' ? '‹' : '›'); e.classList.toggle('bon', lieux.some(l => l.leve && p?.tour && (c === 'g' ? l.x < 8 : l.x - bord > g.W - 24))); }
  }

  // --- Le doigt ---
  function sous(x, y) {
    let pres = null, d0 = 16;
    for (let n = lieux.length - 1; n >= 0; n--) {
      const l = lieux[n], a = -l.r * Math.PI / 180, dx = x - l.x, dy = y - l.y, u = Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) - L * l.s / 2, v = dx * Math.sin(a) + dy * Math.cos(a), w = Math.max(-v - H * l.s / 2, v - H * l.s / 2 - l.lift - 8);
      const d = Math.max(u, w); if (d <= 0) return l; if (d < d0) { d0 = d; pres = l; }
    }
    return pres;
  }
  const ou = e => { const r = zone.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp }; };
  function appui(e) {
    if (!p || doigt || e.button) return; const a = ou(e), l = sous(a.x, a.y); if (!l) return;
    try { zone.setPointerCapture(e.pointerId); } catch {}
    if (sc) sc.elan = false; doigt = { id: e.pointerId, i: l.c.i, x0: a.x, y0: a.y, x: a.x, y: a.y, d0: defil, mode: '', pts: [a] }; survol = l.c.i; ranger(p);
  }
  function bouge(e) {
    if (e.pointerId !== doigt?.id) return; const d = doigt, a = ou(e), dx = a.x - d.x0, dy = a.y - d.y0; d.x = a.x; d.y = a.y; d.pts.push(a); if (d.pts.length > 12) d.pts.shift();
    if (!d.mode) { if (dy < -16 && -dy > Math.abs(dx) * .8) { d.mode = 'tire'; vibrer(6); } else if (Math.abs(dx) > 12) { d.mode = large ? 'defile' : 'cherche'; if (large) { survol = 0; d.x0 = a.x; } } else return; }
    if (d.mode === 'tire') { const v = d.pts[0], vx = (a.x - v.x) / Math.max(16, a.t - v.t); d.penche = borne(vx * 14, -16, 16); }
    else if (d.mode === 'defile') { defil = d.d0 - (a.x - d.x0); const t = borne(defil, -large / 2, large / 2); defil = t + (defil - t) * .35; return glisser(); }
    else if (dy < -70 && !large) { d.mode = 'tire'; }
    else { const l = sous(a.x, Math.max(a.y, d.y0 - 30)); if (!l || l.c.i === d.i) return; d.i = survol = l.c.i; vibrer(4); }
    ranger(p);
  }
  /** La main suit le doigt sans retard. */
  function glisser() {
    placerMain(p); boutons(p); if (!sc) return;
    for (const l of lieux) { const b = sc.cartes.get(l.c.i), a = placeMain(l); if (!b) continue; if (b.vol) b.vol.B = a; else { b.p.copy(a.p); b.q.copy(a.q); b.s = a.s; } } reveiller();
  }
  function lacher() { const d = doigt; doigt = null; survol = 0; if (p) ranger(p); return d; }
  function lache(e) {
    if (e.pointerId !== doigt?.id) return; const a = ou(e), d = doigt, v0 = d.pts.find(x => a.t - x.t < 90) ?? a, dt = Math.max(8, a.t - v0.t), vy = (a.y - v0.y) / dt, vx = (a.x - v0.x) / dt;
    if (d.mode === 'defile') { doigt = null; return lancerMain(-vx); }
    const c = p.main.find(x => x.i === d.i), joue = d.mode === 'tire' ? a.y < g.yMain - 14 * g.u || vy < -.55 : d.mode !== 'cherche' || Math.abs(a.x - d.x0) < 22;
    doigt = null; survol = 0;
    if (!joue || !c || !toucher(c)) ranger(p);
  }
  function lancerMain(v) { // l'élan de la main, freiné au bout
    if (!sc) return; if (calme.matches) { defil = borne(defil, -large / 2, large / 2); return ranger(p, true); }
    const moi = sc.elan = {}; const f = (t, dt) => { if (sc.elan !== moi || !p) { sc.anims.delete(f); return; } const b = borne(defil, -large / 2, large / 2); v *= Math.exp(-dt / (b === defil ? 260 : 40)); defil += v * dt; if (b !== defil) defil += (b - defil) * (1 - Math.exp(-dt / 70)); glisser(); if (Math.abs(v) < .012 && Math.abs(borne(defil, -large / 2, large / 2) - defil) < .5) { sc.anims.delete(f); sc.elan = false; defil = borne(defil, -large / 2, large / 2); glisser(); } }; sc.anims.add(f); reveiller();
  }
  function montrer(i) { // amène une carte dans l'écran quand la main déborde
    placerMain(p); const l = lieux.find(l => l.c.i === i); if (!l || !large) return; const m = L * l.s * .5 + 14, d = l.x < m ? l.x - m : l.x > g.W - m ? l.x - g.W + m : 0; if (d) defil = borne(defil + d, -large / 2, large / 2);
  }

  function conseil(q) {
    const d = q.evts.at(-1), ok = q.main.some(c => c.ok), nom = S.autre;
    if (q.fini) return '';
    if (q.danger) return 'Vite, dis Zou !';
    if (don) return 'Touche la carte à offrir';
    if (!q.tour) return q.seul ? (q.due ? `Encaisse ${q.due} cartes` : 'Rien à poser, et pioche') : !S.present ? 'Hors ligne, la partie attend' : attente ? '' : q.due ? `+${q.due} à encaisser ou à renvoyer` : d?.t === 'pioche' && d.j ? (d.nb > 1 ? `Tu as pioché ${d.nb} cartes` : 'Tu as pioché') : 'Joue en ce moment';
    if (q.contre && !ok) return 'Dis Contre ! avant de piocher';
    if (q.seul) return q.due ? `Rien à répondre : ${q.due} cartes pour toi` : 'Rien ne va, tu pioches';
    if (q.due) return ok ? `Réponds, ou pioche ${q.due} cartes` : `Rien à répondre : ${q.due} cartes pour toi`;
    if (q.tiree) return 'Pose ta carte, ou garde-la';
    if (q.main.length === 2 && !q.dit && ok && q.options.oubli) return 'Dis Zou avant de jouer';
    if (d && !d.j && d.t === 'pioche') return d.nb > 1 ? `${nom} a pioché ${d.nb} cartes` : `${nom} a pioché`;
    return ok ? 'Joue une carte levée' : 'Rien ne va, tu pioches';
  }

  // --- La pioche automatique : le serveur a déjà tout joué, on le montre dans l'ordre ---
  /** La table telle qu'elle était juste avant la pioche e. */
  function avant(q, e) {
    const pris = new Set(q.evts.filter(x => x.n >= e.n).flatMap(x => x.ids ?? []));
    return { ...q, main: q.main.filter(c => !pris.has(c.i)).map(c => ({ ...c, ok: false })), autre: q.autre.filter(c => !pris.has(c.i)), talon: e.avant[0], tas: e.avant[1], due: e.force ? e.nb : 0, tour: e.j, tiree: null, dit: true, contre: false, danger: false, seul: true, evts: q.evts.filter(x => x.n < e.n) };
  }
  /** Le temps de voir ce qui vient de se passer, avant la pioche suivante. */
  function lecture(l) {
    const e = l.at(-1); if (!e) return 450;
    if (e.t === 'pioche') return 900 + (e.nb - 1) * 110 - Math.min(l.rang, 5) * 70;
    return e.t === 'pose' ? { T: 2500, E: 1750, '+4': 1700, '+2': 1500, B: 1500 }[e.c.v] ?? 1050 : e.t === 'contre' ? 1250 : 500;
  }
  function etape(n, rang = 0) {
    const neufs = reel.evts.filter(e => e.n > vu), e = neufs.find(e => e.auto && e.n > n); tEtape = 0;
    if (!e) return affiche(reel);
    affiche(avant(reel, e)); tEtape = setTimeout(etape, lecture(Object.assign(neufs.filter(x => x.n < e.n), { rang })), e.n, rang + 1);
  }
  function maj(q) {
    if (!q || !el) return;
    reel = q; armer(q);
    const neufs = q.evts.filter(e => e.n > vu), k = neufs.findIndex(e => e.auto);
    // trop de retard, ou l'autre a déjà rejoué : on va droit au résultat
    if (p?.id === q.id && k >= 0 && neufs[0].n === vu + 1 && neufs.slice(k).every(e => e.auto) && !document.hidden) { if (!tEtape) etape(0); return; }
    clearTimeout(tEtape); tEtape = 0; affiche(q);
  }
  /** Le serveur a laissé un délai pour « Zou ! » ou « Contre ! » : à la fin, on le prévient. Le téléphone de l'autre ne s'en mêle que plus tard. */
  function armer(q) {
    clearTimeout(tAuto); if (q.auto == null || q.fini) return;
    q.quand ??= Date.now() + Math.max(1200, q.auto * 1000 + 80) + (q.tour ? 0 : 900);
    const va = () => { if (reel?.id !== q.id) return; if (attente) tAuto = setTimeout(va, 300); else jouer('zou', { t: 'auto' }); };
    tAuto = setTimeout(va, q.quand - Date.now());
  }
  function affiche(q) {
    const change = p?.id !== q.id || (p && (!p.tour || p.seul) && q.tour && !q.seul);
    if (p?.id !== q.id) { don = choix = null; el.querySelector('.couleurs').hidden = true; if (p) vu = 0; }
    if (!q.tour) { don = null; }
    p = q;
    el.classList.toggle('zinzin', q.options.mode === 'zinzin');
    if (!doigt && manche === q.id && q.tour && !q.fini && (change || q.tiree)) { placerMain(q); if (large && !lieux.some(l => l.leve && l.x > 20 && l.x < g.W - 20)) { const l = lieux.find(l => l.leve); if (l) montrer(l.c.i); } }
    ranger(q);
    for (const e of q.evts) if (e.n > vu) evenement(e, q);
    vu = Math.max(vu, q.evts.at(-1)?.n ?? 0);
    majEntete(el, q, `${q.autre.length} carte${q.autre.length > 1 ? 's' : ''}`);
    const t = el.querySelector('.etat');
    poserTexte(t.querySelector('b'), q.fini ? '' : q.tour ? 'À toi' : S.autre);
    poserTexte(t.querySelector('small'), conseil(q));
    t.classList.toggle('tour', q.tour);
    t.querySelector('.passer').hidden = !q.tiree || !!don;
    t.querySelector('.contre').hidden = !q.contre;
    const z = t.querySelector('.zou-b'), k = q.main.length;
    const pret = !q.fini && !q.dit && (k === 1 || k === 2 && q.tour);
    z.hidden = !pret && (q.contre || !!q.tiree);
    z.classList.toggle('pret', pret);
    poserTexte(el.querySelector('.etiq.p'), q.due && q.tour && !q.seul && q.main.some(c => c.ok) ? `Piocher ${q.due}` : 'Pioche');
    const c = COULEURS[q.col], e = el.querySelector('.etiq.coul');
    if (e.dataset.c !== q.col) { e.dataset.c = q.col; e.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${SYMBOLES[q.col]}" fill="${c.c}"/></svg>${c.n}`; }
    if (change && q.tour && !q.fini && !attente && !document.hidden) { vibrer(25); Sons.jouer('tour'); }
    majFin(el, q);
  }

  function evenement(e, q) {
    const nom = S.autre;
    if (e.t === 'zou') { Sons.jouer('zou'); return bulle(e.j, 'Zou !'); }
    if (e.t === 'pioche' && (!e.j || e.auto)) sonPioche(e.nb);
    if (e.t === 'contre') { Sons.jouer('contre'); vibrer(e.j ? 20 : [60, 40, 60]); return banniere(e.j ? 'Contré ! +2 cartes' : 'Contré… +2 pour toi'); }
    if (e.t !== 'pose') return;
    const v = e.c.v;
    if (!e.j) sonCarte(); // la mienne a déjà fait son bruit
    if (v === '+4') sonPioche(4);
    if (v === 'R' || ZINZIN[v]) { const a = lieux.find(l => l.c.vue), haut = [g.W / 2, g.yAutre], bas = [g.W / 2, g.yMain]; feter(v, v === 'V' ? (e.j ? sc?.vise || haut : a ? [a.x, a.y] : bas) : v === 'K' || v === 'C' ? (e.j ? haut : bas) : null); }
    if (v[0] === '+' || v === 'B' && e.due) secouer(.02 + Math.min(e.due || 4, 10) * .006);
    if (v === 'J') Sons.jouer('joker'); else if (v === 'R') Sons.jouer('rejoue'); else if (v[0] === '+') Sons.jouer('plus', e.due || 4); else Sons.jouer(v);
    if (v === 'E') banniere('Échange !');
    else if (v === 'T') banniere('Tornade !');
    else if (v === 'K') { if (e.j) banniere('Bisou envoyé'); else { const b = el.querySelector('.bisou'); b.hidden = false; vibrer([40, 60, 120]); clearTimeout(b.t); b.t = setTimeout(() => { b.hidden = true; }, 1700); } }
    else if (v === 'V') banniere(e.j ? 'Une carte dévoilée' : `${nom} voit une de tes cartes`);
    else if (v === 'C') banniere(e.j ? 'Cadeau offert' : 'Un cadeau pour toi');
    else if (v === 'B' && e.due) { banniere(`Renvoyé ! +${e.due}`); if (!e.j) vibrer([50, 40, 50]); }
    else if (v === '+2') { banniere(`+${e.due}`); if (!e.j) vibrer([50, 40, 50]); }
    else if (v === '+4') { banniere('+4'); if (!e.j) vibrer([50, 40, 50, 40, 50]); }
  }

  /** Un « non » de la tête : la carte ou la pioche se secoue. */
  const refuser = i => { vibrer(10); Sons.jouer('refus'); const b = sc?.cartes.get(i); if (b && !calme.matches) { const x = tourne(0, 0, 0); anime(260, k => { if (b.vol || b.colle) return; const l = lieux.find(l => l.c.i === i); if (!l) return; const a = placeMain(l); b.p.copy(a.p); b.p.x += Math.sin(k * Math.PI * 4) * .07 * (1 - k); b.q.copy(a.q).multiply(x.setFromAxisAngle(new T3.Vector3(0, 0, 1), Math.sin(k * Math.PI * 4) * .05 * (1 - k))); b.s = a.s; }, 90); } };
  /** Montre la carte posée sans attendre ; le serveur confirme juste après. */
  function poser(c, col, offerte) {
    vibrer(8); sonCarte();
    const coup = { t: 'pose', i: c.i, ...(col && { col }), ...(offerte && { don: offerte.i }) };
    don = null;
    jouer('zou', coup, q => {
      q.main = q.main.filter(x => x.i !== c.i && x.i !== offerte?.i).map(x => ({ ...x, ok: false }));
      if (offerte) q.autre.push(offerte);
      q.pile = [...q.pile, c].slice(-3); if (q.tas) q.tas++; q.col = col || (c.k === 'f' ? q.col : c.k);
      q.tour = false; q.tiree = null; q.contre = false;
    });
  }

  function clic(ev) {
    const b = ev.target.closest('button'); if (!b || !p) return;
    if (b.dataset.col !== undefined) { el.querySelector('.couleurs').hidden = true; const c = choix; choix = null; if (c && b.dataset.col) poser(c, b.dataset.col); else ranger(p); return; }
    if (b.classList.contains('zou-b')) { if (!b.classList.contains('pret')) return dire('Zou se dit quand il te reste deux cartes, avant de jouer.'); return jouer('zou', { t: 'zou' }, q => { q.dit = true; q.danger = false; }); }
    if (b.classList.contains('contre')) return jouer('zou', { t: 'contre' }, q => { q.contre = false; });
    if (attente) return;
    if (b.classList.contains('passer')) return jouer('zou', { t: 'passe' }, q => { q.tour = false; q.tiree = null; q.main.forEach(c => { c.ok = false; }); });
    if (b.classList.contains('pioche')) {
      if (p.seul) return; // elle est déjà en route
      if (!p.tour || p.tiree || p.fini || don) return refuser();
      if (!p.due && p.main.some(c => c.ok)) { dire('Tu peux poser une carte levée.'); return refuser(); }
      vibrer(8); sonPioche(p.due || 1);
      return jouer('zou', { t: 'pioche' }, q => { q.main.forEach(c => { c.ok = false; }); q.tour = false; });
    }
    const c = p.main.find(x => x.i === +b.dataset.i); if (c && !toucher(c)) ranger(p);
  }
  /** Je choisis cette carte. Rend vrai si l'écran a déjà été mis à jour. */
  function toucher(c) {
    if (attente) return false;
    if (don) { if (c.i === don.i) { don = null; maj(p); } else poser(don, null, c); return true; }
    if (!p.tour || !c.ok) { ranger(p); refuser(c.i); return true; }
    if (c.k === 'j') { if (p.main.length === 1) { poser(c, 'h'); return true; } choix = c; el.querySelector('.couleurs').hidden = false; return false; }
    if (c.v === 'C' && p.main.length > 1) { don = c; maj(p); return true; }
    poser(c); return true;
  }
  return { monter, maj, demonter, precharger, couleur: q => q.options.mode === 'zinzin' ? '#0e4a52' : '#3b1638' };
})();
