'use strict';
// Murs : une petite cour dallée, vue presque du dessus, en 3D. Une unité du monde vaut une case ; x vers la droite, z vers le bas de l'écran, y vers l'œil, le dessus des cases est à y = 0.
// Une case vaut y * t + x, un mur 2 * (y * (t - 1) + x), plus 1 s'il est debout : comme dans murs.py, et je suis toujours en bas. Seul le serveur compte ; l'écran joue les coups un par un dans « suite ».
JEUX.murs = (() => {
  const COTE = .86, LONG = 1.84, EP = .2, FOND_R = -.16, SOL = -.26, PENTE = .5, LOIN = 44, BORD = .46, G = 46, LARGEUR = 2.05; // dalle, muret, fond des joints, sol autour de la cour, inclinaison et recul de l'œil, bordure plantée, pesanteur, place des chiffres à côté des murs
  const MOI = '#f5512b', LUI = '#2b86dd', FOND = '#ecd6a8', VIBRE = 4;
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
    el.innerHTML = `${entete()}<div class="zone"><p class="attend">On balaie la cour…</p></div>${info('autre')}${info('moi')}<p class="mu-mot" aria-live="polite"></p><div class="etat"><div class="mu-texte" aria-live="polite"><b></b><small></small></div><div class="mu-barre" hidden><button data-annuler aria-label="Reprendre le mur"><svg class="ic" aria-hidden="true" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button><button data-tourner><svg class="ic" aria-hidden="true" viewBox="0 0 24 24"><path d="M19 12a7 7 0 1 1-2.200-5.100M19 4v4.500h-4.500"/></svg>Tourner</button><button data-poser>Poser</button></div></div><p class="bulle autre"></p><p class="bulle moi"></p><p class="banniere"></p>${reactions()}${fin()}`;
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

  // --- La scène : une petite cour de pierre au soleil, entre deux haies ---
  const SABLE = `
#define C(r,g,b) vec3(r,g,b)
vec3 voro(vec2 x){vec2 n=floor(x),f=fract(x);float a=9.,b=9.,k=0.;for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 g=vec2(i,j),o=vec2(h1(vec3(n+g,1.)),h1(vec3(n+g,2.)))*.8+.1;float d=length(g+o-f);if(d<a){b=a;a=d;k=h1(vec3(n+g,5.));}else if(d<b)b=d;}return vec3(a,b,k);}`;
  const CUISSONS = { // chaque matière est peinte une fois par la carte graphique ; « c » est la couleur, « p » va de 0 à 1, y vers le bas
    dalles: [1024, 1024, `vec2 g=p*4.,n=floor(g),q=fract(g);float s=n.x+n.y*4.,a=h1(vec3(n,3.)),b=h1(vec3(n,8.));
      #define H(v) (fb(vec3((v)*vec2(1.7,2.3)+s*7.3,s))*.75+fb(vec3((v)*19.+s*3.,s))*.1-smoothstep(.74,.9,br(vec3((v)*17.+s*5.,s+3.)))*.06)
      float h=H(q),L=(H(q+vec2(.014,0.))-h)-(H(q+vec2(0.,.014))-h);
      c=mix(mix(C(.93,.87,.75),C(.95,.85,.68),a),mix(C(.88,.85,.77),C(.94,.83,.72),b),step(.5,h1(vec3(n,1.))));
      c*=.93+.16*h;c*=1.+clamp(L*2.2,-.09,.08);
      vec2 e2=min(q,1.-q);float e=min(e2.x,e2.y)+(br(vec3(q*9.,s))-.5)*.05;
      c*=mix(.8,1.,smoothstep(.0,.1,e));c=mix(c,vec3(1.,.96,.87),.28*smoothstep(.05,.09,e)*(1.-smoothstep(.09,.17,e)));
      float r=abs(fb(vec3(q*2.2+s,s*2.))-.5);if(h1(vec3(n,6.))>.6)c*=1.-.28*(1.-smoothstep(.0,.008,r))*smoothstep(.35,.6,br(vec3(q*2.,s+9.)));
      float m=smoothstep(.56,.8,br(vec3(g*1.9,4.)))*(1.-smoothstep(.02,.2,e+br(vec3(q*24.,s))*.08));c=mix(c,C(.52,.6,.27),m*.62);`],
    gravier: [1024, 1024, `vec2 q=p*84.;vec3 v=voro(q),w=voro(q*2.1+7.);float u=fb(vec3(p*6.,2.));c=mix(C(.945,.885,.765),C(.915,.835,.69),u);
      float b=1.-smoothstep(.22,.42,v.x),g=step(.8,v.z);c*=.97+.045*w.z;c*=1.-.06*(1.-smoothstep(.0,.3,w.y-w.x));c=mix(c,mix(C(.99,.96,.89),C(.83,.74,.61),step(.93,v.z)),.6*g*b);c*=1.-.10*g*smoothstep(.3,.42,v.x)*(1.-smoothstep(.42,.56,v.x));`],
    herbe: [512, 512, `float a=fb(vec3(p*9.,1.)),b=br(vec3(p*vec2(120.,60.),3.)),d=br(vec3(p*vec2(50.,130.),6.));c=mix(C(.34,.42,.20),C(.56,.62,.32),a*.5+b*.25+d*.25);c*=.74+.5*b*d+.22*a;`],
    muret: [1024, 256, `if(p.y>.5){vec2 q=vec2(p.x*7.,(p.y-.5)*6.);float r=floor(q.y);q.x+=mod(r,2.)*.5;vec2 n=floor(q),f=fract(q);float k=h1(vec3(n,2.)),e=min(min(f.x,1.-f.x)*2.2,min(f.y,1.-f.y));
        c=mix(C(.66,.31,.24),C(.54,.22,.18),k);c*=.86+.3*fb(vec3(p*vec2(40.,14.),3.));c=mix(c,C(.90,.80,.68),1.-smoothstep(.06,.14,e));}
      else if(p.y<.09)c=vec3(1.);
      else{vec2 q=p*vec2(16.,4.);float h=fb(vec3(q*1.4,1.));c=C(.66,.31,.25)*(.84+.3*h);c*=1.-.16*smoothstep(.6,.9,br(vec3(q*7.,4.)));}`],
    planche: [512, 256, `c=bois(vec3(p.y*3.+3.,.7,p.x*4.),C(.82,.72,.56),C(.66,.53,.38),1.5);c=pow(max(c,0.),vec3(.95));`],
  };
  function cuire(s, nom) {
    const [l, h, code] = CUISSONS[nom], rt = new T.WebGLRenderTarget(l, h, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, depthBuffer: false, colorSpace: T.SRGBColorSpace, anisotropy: 8, wrapS: T.MirroredRepeatWrapping, wrapT: T.MirroredRepeatWrapping });
    const m = new T.ShaderMaterial({ vertexShader: 'varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}', depthTest: false, depthWrite: false, toneMapped: false, fragmentShader: `varying vec2 p;${Plateau.BOIS}${SABLE}\nvoid main(){vec3 c=vec3(0.);${code}\ngl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(2.2)),1.);}` });
    const sc = new T.Scene(), g = new T.PlaneGeometry(2, 2), o = new T.Mesh(g, m); o.frustumCulled = false; sc.add(o); s.rendu.setRenderTarget(rt); s.rendu.render(sc, new T.Camera()); s.rendu.setRenderTarget(null); m.dispose(); g.dispose(); s.cuits.push(rt); return rt.texture;
  }
  /** L'ombre d'un arbre qu'on ne voit pas : des feuilles dessinées en tout petit, donc douces une fois agrandies. */
  function feuillage(s) {
    const c = document.createElement('canvas'), L = c.width = 320, H = c.height = 640, x = c.getContext('2d'), al = graine(11); x.fillStyle = '#fff'; x.fillRect(0, 0, L, H); x.fillStyle = '#000';
    const feuille = (X, Y, a, l) => { x.save(); x.translate(X, Y); x.rotate(a); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * .5, -l * .34, l, 0); x.quadraticCurveTo(l * .5, l * .34, 0, 0); x.fill(); x.restore(); };
    const branche = (X, Y, a, l, n) => { for (let i = 0; i < n; i++) { const e = a + .25 * Math.sin(i * .4), c = i & 1 ? 1 : -1; X += Math.cos(e) * l / n; Y += Math.sin(e) * l / n; x.fillRect(X - .7, Y - .7, 1.6, 1.6); feuille(X, Y, e + c * (.55 + al() * .5), 11 + al() * 6); if (i % 5 === 3 && n > 9) branche(X, Y, e + c * .8, l * .42, n >> 1); } };
    for (const [X, Y, a, l, n] of [[-12, 60, .35, 150, 22], [-12, 120, .1, 100, 15], [50, -10, 1.2, 130, 19], [332, 400, 2.9, 120, 18], [332, 470, 3.3, 130, 19], [332, 530, 3.5, 90, 13], [-12, 590, -.35, 90, 13]]) branche(X, Y, a, l, n);
    const t = new T.CanvasTexture(c); s.cuits.push(t); return t;
  }
  const graine = n => () => (n = Math.imul(n ^ n >>> 15, n | 1) + 0x6D2B79F5 | 0, ((n ^ n >>> 14) >>> 0) / 4294967296);
  /** Branche l'ombre du feuillage sur la lumière du soleil, et donne à chaque case son dessin de dalle. */
  function auSoleil(s, m, dalle) {
    m.onBeforeCompile = f => {
      f.uniforms.feuilles = { value: s.feuilles };
      f.vertexShader = f.vertexShader.replace('#include <common>', `#include <common>\nvarying vec2 vSol;${dalle ? 'attribute vec2 dalle;' : ''}`).replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wSol=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwSol=instanceMatrix*wSol;\n#endif\nvSol=(modelMatrix*wSol).xz;');
      if (dalle) f.vertexShader = f.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=uv*.25+dalle;');
      f.fragmentShader = f.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSol;uniform sampler2D feuilles;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse*=mix(.66,1.,texture2D(feuilles,vec2(vSol.x/12.+.5,.5-vSol.y/24.)).r);');
    }; m.customProgramCacheKey = () => dalle ? 'dalle' : 'cour'; return m;
  }
  async function ouvrir() {
    fermer();
    const rendu = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }), toile = rendu.domElement, s = { rendu, toile, anims: new Set(), rid: 0, dernier: 0, dpr: Math.min(devicePixelRatio || 1, 2), som: 0, nb: 0, mou: 0, grains: [], fetes: [], secousses: [], cuits: [] };
    sc = s; rendu.setPixelRatio(s.dpr); rendu.toneMapping = T.NeutralToneMapping; rendu.shadowMap.enabled = true; rendu.shadowMap.type = T.PCFShadowMap; rendu.shadowMap.autoUpdate = false;
    toile.className = 'toile'; toile.setAttribute('aria-hidden', 'true');
    toile.addEventListener('webglcontextlost', e => e.preventDefault()); toile.addEventListener('webglcontextrestored', () => { if (sc === s) ouvrir().then(() => { if (sc && p) { poserTout(p); finir(p); } }); });
    const scene = s.scene = new T.Scene(); s.oeil = new T.PerspectiveCamera(30, 1, 26, 70); scene.background = new T.Color(FOND);
    scene.add(new T.HemisphereLight('#e3edff', '#e9cf9c', 1.55));
    const soleil = new T.DirectionalLight('#ffecc9', 3.1), o = soleil.shadow, e = t / 2 + 3.2; soleil.position.set(-10, 13.5, 7); soleil.castShadow = true;
    o.mapSize.set(1536, 1536); o.radius = 3.5; o.bias = -.0004; o.normalBias = .02; Object.assign(o.camera, { left: -e, right: e, top: e, bottom: -e, near: 4, far: 36 }); scene.add(soleil);
    s.feuilles = feuillage(s);
    const lam = (x = {}, dalle) => auSoleil(s, new T.MeshLambertMaterial(x), dalle), pose = (g, m, ombre = true) => { const q = new T.Mesh(g, m); q.castShadow = ombre; q.receiveShadow = true; scene.add(q); return q; };
    const plat = (color, opacity = 1) => new T.MeshBasicMaterial({ color, toneMapped: false, transparent: true, opacity, depthWrite: false });
    const groupe = (g, m, n, ombre, recoit = ombre) => { const q = new T.InstancedMesh(g, m, n); q.castShadow = ombre; q.receiveShadow = recoit; q.frustumCulled = false; q.instanceMatrix.setUsage(T.DynamicDrawUsage); q.setColorAt(0, new T.Color(1, 1, 1)); scene.add(q); return q; };
    const tapis = (l, h, tuile) => { const g = new T.PlaneGeometry(l, h).rotateX(-Math.PI / 2), u = g.attributes.uv, q = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, q.getX(i) / tuile, q.getZ(i) / tuile); return g; };
    s.demi = t / 2 + BORD;
    pose(tapis(60, 60, 7), lam({ map: cuire(s, 'gravier') }), false).position.y = SOL;
    const herbe = cuire(s, 'herbe'), tige = pose(tapis(t + .5, t + .5, 3), lam({ map: herbe }), false); tige.position.y = -.075;
    // les dalles : seize dessins, un peu usées, chacune de travers d'un cheveu
    const carre = (l, r) => { const a = new T.Shape(), h = l / 2; a.moveTo(-h + r, -h); a.lineTo(h - r, -h); a.quadraticCurveTo(h, -h, h, -h + r); a.lineTo(h, h - r); a.quadraticCurveTo(h, h, h - r, h); a.lineTo(-h + r, h); a.quadraticCurveTo(-h, h, -h, h - r); a.lineTo(-h, -h + r); a.quadraticCurveTo(-h, -h, -h + r, -h); return a; };
    const pierre = new T.ExtrudeGeometry(carre(COTE - .05, .09), { depth: .1, bevelThickness: .03, bevelSize: .025, bevelSegments: 2, curveSegments: 4 }).rotateX(-Math.PI / 2).translate(0, -.13, 0); { const u = pierre.attributes.uv, q = pierre.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, q.getX(i) / COTE * .97 + .5, q.getZ(i) / COTE * .97 + .5); }
    pierre.setAttribute('dalle', new T.InstancedBufferAttribute(Float32Array.from({ length: t * t * 2 }, (_, i) => { const k = ((i >> 1) * 7 + Math.floor((i >> 1) / t) * 5) % 16; return (i & 1 ? k >> 2 : k & 3) / 4; }), 2));
    s.cases = groupe(pierre, lam({ map: cuire(s, 'dalles') }, true), t * t, false, true);
    // les murets, avec du lierre à un bout ou à l'autre, et les palettes où ils attendent
    const brique = lam({ map: cuire(s, 'muret'), vertexColors: true }); s.murs = [0, 1].map(k => groupe(muret(k), brique, nb, true));
    const bois = lam({ map: cuire(s, 'planche') }); s.casiers = [1, -1].map(() => pose(new T.BufferGeometry(), bois));
    s.fentes = groupe(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#4a2f16', transparent: true, opacity: .34, depthWrite: false }), 2 * nb, false);
    const email = new T.MeshStandardMaterial({ color: '#fff', roughness: .5, vertexColors: true });
    pions = [renard(), oiseau()].map(({ corps, bouge, cils }) => { const m = pose(corps, email), l = bouge.map(([g, x, y, z]) => { const o = new T.Mesh(g, email); o.position.set(x, y, z); o.castShadow = true; m.add(o); return o; }), c = new T.Mesh(cils, email); m.rotation.order = 'YXZ'; m.add(c); return { m, l, c, x: 0, y: 0, z: 0, ry: 0, e: 0 }; });
    jardin(s, pose, lam);
    // ce qui guide l'œil : cases permises, dernier coup, joint visé
    const plein = new T.ShapeGeometry(carre(COTE - .06, .1)).rotateX(-Math.PI / 2), creux = carre(COTE - .03, .11); creux.holes.push(carre(COTE - .17, .06)); const anneau = new T.ShapeGeometry(creux).rotateX(-Math.PI / 2), point = new T.CircleGeometry(.12, 24).rotateX(-Math.PI / 2);
    s.permis = Array.from({ length: 5 }, () => { const g = new T.Group(); g.add(new T.Mesh(plein, plat('#ffae7d', .62)), new T.Mesh(anneau, plat('#ee4a17', 1)), new T.Mesh(point, plat('#ee4a17', 1))); g.children.forEach((c, i) => { c.position.y = .006 + i * .002; c.renderOrder = 1; }); scene.add(g); return g; });
    s.cible = new T.Mesh(new T.RingGeometry(.86, .97, 48).rotateX(-Math.PI / 2), plat('#d93a0c', .95)); s.cible.position.y = .6; s.cible.renderOrder = 5; s.cible.material.depthTest = false; scene.add(s.cible);
    s.trace = new T.Mesh(new T.RingGeometry(.15, .225, 32).rotateX(-Math.PI / 2), plat(MOI, .95)); s.trace.position.y = .007; scene.add(s.trace);
    const halo = (l, h) => new T.ShapeGeometry((() => { const a = new T.Shape(), r = h / 2, L = l / 2 - r; a.moveTo(-L, -r); a.lineTo(L, -r); a.absarc(L, 0, r, -Math.PI / 2, Math.PI / 2); a.lineTo(-L, r); a.absarc(-L, 0, r, Math.PI / 2, Math.PI * 1.5); return a; })(), 10).rotateX(-Math.PI / 2);
    s.marque = new T.Mesh(halo(LONG + .2, .42), plat('#fff', .95)); s.marque.position.y = .005; scene.add(s.marque);
    s.visee = new T.Mesh(halo(LONG + .34, .54), plat('#ffd77a', .8)); s.visee.position.y = .012; s.visee.renderOrder = 3; scene.add(s.visee); { const b = new T.Mesh(halo(LONG + .5, .7), plat('#fffdf4', .95)); b.position.y = -.004; b.renderOrder = 2; s.visee.add(b); }
    s.poudre = groupe(new T.SphereGeometry(1, 8, 6), new T.MeshBasicMaterial({ color: '#f6e7c6', transparent: true, opacity: .6, depthWrite: false }), 24, false);
    s.papiers = groupe(new T.PlaneGeometry(.17, .1), new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }), 70, false);
    s.m = new T.Matrix4(); s.v = new T.Vector3(); s.u = new T.Vector3(); s.q = new T.Quaternion(); s.q2 = new T.Quaternion(); s.c = new T.Color(); s.X = new T.Vector3(1, 0, 0); s.Y = new T.Vector3(0, 1, 0); s.rayon = new T.Raycaster();
    el.prepend(toile); if (p) { la ??= { p: [...p.p], m: p.m.map(l => [...l]) }; } planches = [0, 1].map(k => Array.from({ length: nb }, (_, i) => ({ k, i, x: 0, y: 0, z: 0, r: 0, s: 1, inc: 0, c: [1, 1, 1] }))); cadrer(); // tout est visible une fois : rien à préparer pendant le jeu
    try { await rendu.compileAsync(scene, s.oeil); } catch {}
    if (sc !== s) return;
    placer(); rendu.shadowMap.needsUpdate = true; rendu.render(scene, s.oeil); for (const x of [...s.permis, s.cible, s.trace, s.marque, s.visee, ...pions.map(d => d.c)]) x.visible = false; s.poudre.count = s.papiers.count = 0; cligner(s);
  }
  function fermer() {
    const s = sc; if (!s) return; sc = null; cancelAnimationFrame(s.rid); clearTimeout(s.cil); s.anims.forEach(a => a.ok?.()); s.anims.clear();
    s.scene.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); if (o.isInstancedMesh) o.dispose(); o.shadow?.map?.dispose(); });
    s.cuits.forEach(x => x.dispose()); s.rendu.dispose(); s.rendu.forceContextLoss(); s.toile.remove();
  }
  /** De temps en temps, l'un des deux cligne des yeux : deux images dessinées, rien de plus. */
  function cligner(s) {
    s.cil = setTimeout(() => { if (sc !== s) return; const d = pions[Math.random() * 2 | 0]; if (!document.hidden && !s.rid && !calme.matches) { d.c.visible = true; reveiller(); setTimeout(() => { if (sc === s) { d.c.visible = false; reveiller(); } }, 130); } cligner(s); }, hasard(3000, 7500));
  }

  // --- Les formes : tout est taillé ici, et la couleur est portée par les sommets ---
  /** f donne la couleur d'un point : une couleur, ou [couleur, clarté]. */
  function peindre(g, f) {
    if (g.index) { const h = g.toNonIndexed(); g.dispose(); g = h; } const q = g.attributes.position, c = new Float32Array(q.count * 3), memo = {}, k = new T.Color();
    for (let i = 0; i < q.count; i++) { const r = typeof f === 'function' ? f(q.getX(i), q.getY(i), q.getZ(i)) : f, [a, n] = Array.isArray(r) ? r : [r, 1]; k.copy(memo[a] ??= new T.Color(a)).multiplyScalar(n).toArray(c, i * 3); }
    g.setAttribute('color', new T.BufferAttribute(c, 3)); return g;
  }
  const nu = g => { g.deleteAttribute('uv'); return g; }, fondre = l => { const g = T.BufferGeometryUtils.mergeGeometries(l); l.forEach(x => x.dispose()); return g; };
  const boule = (x, y, z, a, b, c, f, [rx, ry, rz] = [0, 0, 0], n = 18) => nu(peindre(new T.SphereGeometry(1, n, Math.ceil(n * .7)), f).scale(a, b, c).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z));
  const pave = (l, h, p, x, y, z, f, r = .02, ry = 0) => nu(peindre(new T.RoundedBoxGeometry(l, h, p, 1, r), f).rotateY(ry).translate(x, y, z));
  /** Un muret : deux faces de briques, des pierres de couronnement inégales, du lierre qui retombe. */
  function muret(k) {
    const al = graine(k + 5), l = [], uv = (g, f) => { const u = g.attributes.uv, q = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < u.count; i++) u.setXY(i, ...f(q.getX(i), q.getY(i), q.getZ(i), n.getX(i))); return g; };
    l.push(peindre(uv(new T.RoundedBoxGeometry(LONG - .05, .5, EP - .05, 1, .015).translate(0, .25, 0), (x, y, z, n) => [(Math.abs(n) > .7 ? z : x) / LONG + .5, 1 - borne(y - .1, 0, .4) / .4 * .5]), (x, y) => ['#ffffff', borne(.45 + (y - .12) * 2.6, .45, 1)]));
    const n = 6, pas = LONG / n; for (let i = 0; i < n; i++) { const x = (i + .5 - n / 2) * pas, h = .1 + al() * .025, a = al(); l.push(peindre(uv(new T.RoundedBoxGeometry(pas - .018, h, EP + .02 + al() * .02, 1, .03).rotateY((al() - .5) * .05).translate(x, .47 + h / 2, 0), (X, Y, Z) => [X / LONG + .5, .25 + Z * .9]), (X, Y) => ['#ffffff', (.84 + .3 * a) * (Y > .5 ? 1 : .7)])); }
    const verts = ['#5f8f35', '#7fae45', '#477a2c', '#93bb55'], f = feuille(); for (let i = 0; i < 26; i++) { const c = al() < .72, x = (k ? -1 : 1) * (c ? .62 + (al() - .5) * .5 : .2 + al() * .5), cote = al() < .5 ? 1 : -1, haut = al() < .62, g = f.clone(), s = .1 + al() * .05; g.scale(s, s, s).rotateY(al() * 7); if (!haut) g.rotateX(cote * 1.25); g.translate(x, haut ? .6 + al() * .02 : .5 - al() * .3, haut ? (al() - .5) * EP : cote * (EP / 2 + .03)); const h = peindre(g, verts[al() * 4 | 0]); h.setAttribute('uv', new T.BufferAttribute(new Float32Array(h.attributes.position.count * 2).fill(.03), 2)); l.push(h); } f.dispose();
    return fondre(l);
  }
  /** Une feuille pliée en deux : une moitié claire, une moitié à l'ombre. */
  function feuille() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, 0, -.5, 0, 0, .5, .3, .08, -.05, 0, 0, -.5, -.3, .08, -.05, 0, 0, .5], 3)); g.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, .4, .9, 0, 0, 1, 0, -.4, .9, 0, 0, 1, 0], 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Array(12).fill(0), 2)); return g; }
  function renard() {
    const O = '#ff6a33', B = '#fff1dc', N = '#3a1d12', F = '#d9430f', corps = [], t0 = -.62;
    corps.push(boule(0, .2, 0, .2, .23, .18, (x, y, z) => z > .55 && Math.abs(x) < .5 - y * .25 ? B : [O, .72 + .28 * borne(y + .9, 0, 1)]));
    for (const c of [-1, 1]) corps.push(boule(c * .1, .05, .13, .07, .05, .09, N, undefined, 12), boule(c * .13, .12, .03, .1, .12, .14, [O, .9], undefined, 14));
    const tete = [boule(0, 0, 0, .27, .215, .22, (x, y, z) => y < -.02 - .0 && z > -.1 && Math.abs(x) > .14 || y < -.3 ? B : O), boule(0, -.045, .2, .085, .07, .11, (x, y) => y < .25 ? B : O, undefined, 14), boule(0, -.015, .305, .036, .03, .03, N, undefined, 10)];
    for (const c of [-1, 1]) { const cone = (r, h, f, z) => nu(peindre(new T.ConeGeometry(r, h, 14, 4), f)).scale(1, 1, .55).rotateZ(-c * .38).rotateX(-.1).translate(c * .165, .225, z); tete.push(cone(.115, .25, (x, y) => y > .055 ? N : F, -.03), cone(.07, .16, '#ffd9bd', .025), boule(c * .115, .035, .185, .034, .04, .025, '#20100a', undefined, 12), boule(c * .115 - .012, .052, .207, .012, .012, .008, '#ffffff', undefined, 8)); }
    const cils = [-1, 1].map(c => boule(c * .115, .037, .187, .042, .047, .03, F, undefined, 12)), T1 = g => g.rotateX(t0).translate(0, .5, .03);
    const queue = []; for (let i = 0; i < 9; i++) { const u = i / 8, a = u * 1.5; queue.push(boule(.08 + Math.sin(a) * .27, .03 + u * .1, -.02 - (1 - Math.cos(a)) * .22 - u * .05, .065 + .075 * Math.sin(Math.PI * Math.min(1, u * 1.12 + .08)), .06 + .06 * Math.sin(Math.PI * Math.min(1, u * 1.1 + .08)), .09, u > .7 ? B : [O, .9], [0, a, 0], 12)); }
    return { corps: fondre([...corps, ...tete.map(T1)]), bouge: [[fondre(queue), .02, .1, -.1]], cils: fondre(cils.map(T1)) };
  }
  function oiseau() {
    const A = '#2f8fe0', N = '#14396b', B = '#f8fbff', J = '#ffd95e', D = '#1d62b4', t0 = -.62, corps = [boule(0, .23, 0, .25, .235, .25, (x, y, z) => z > .25 && y < .62 ? [J, .8 + .2 * borne(y + .8, 0, 1)] : [A, .72 + .28 * borne(y + .9, 0, 1)], undefined, 22)];
    for (const c of [-1, 1]) corps.push(boule(c * .09, .02, .17, .055, .025, .09, '#e8912d', undefined, 10));
    for (const c of [-1, 0, 1]) corps.push(boule(c * .075, .2, -.31, .055, .03, .17, c ? D : N, [.25, c * -.3, 0], 10));
    const tete = [boule(0, 0, 0, .225, .205, .21, (x, y, z) => y > .38 - .25 * Math.max(0, -z) || z < -.25 ? A : Math.abs(y - .1) < .13 && Math.abs(x) > .3 ? N : B, undefined, 26), nu(peindre(new T.ConeGeometry(.06, .15, 12), '#ffa51f')).scale(1, 1, .75).rotateX(Math.PI / 2).translate(0, -.02, .255)];
    for (const c of [-1, 0, 1]) tete.push(boule(c * .05, .225, -.075 - Math.abs(c) * .01, .035, .11, .04, c ? A : D, [-.55, 0, c * -.4], 10));
    for (const c of [-1, 1]) tete.push(boule(c * .1, .03, .178, .032, .036, .022, '#0b1626', undefined, 12), boule(c * .1 - .011, .046, .197, .011, .011, .008, '#ffffff', undefined, 8));
    const cils = [-1, 1].map(c => boule(c * .1, .031, .18, .04, .043, .027, D, undefined, 12)), T1 = g => g.rotateX(t0).translate(0, .47, .03);
    const aile = c => fondre([boule(c * .05, -.08, -.02, .055, .13, .17, (x, y, z) => z < -.35 ? N : D, [.2, 0, c * .25], 14), boule(c * .065, -.13, -.13, .03, .06, .13, N, [.4, 0, c * .2], 10)]);
    return { corps: fondre([...corps, ...tete.map(T1)]), bouge: [[aile(1), .215, .32, 0], [aile(-1), -.215, .32, 0]], cils: fondre(cils.map(T1)) };
  }
  /** Ce qui pousse : des feuilles [x, y, z, sens, taille, couleur] et des fleurs, semées d'un coup. */
  function semer(s, liste, g, m) {
    const q = new T.InstancedMesh(g, m, liste.length), M = new T.Matrix4(), a = new T.Quaternion(), b = new T.Quaternion(), v = new T.Vector3(), n = new T.Vector3(), u = new T.Vector3(), Y = new T.Vector3(0, 1, 0), c = new T.Color(), al = graine(3);
    liste.forEach(([x, y, z, nx, ny, nz, t, coul, k = 1], i) => { a.setFromUnitVectors(Y, n.set(nx, ny, nz).normalize()).multiply(b.setFromAxisAngle(Y, al() * 7)); q.setMatrixAt(i, M.compose(v.set(x, y, z), a, u.setScalar(t))); q.setColorAt(i, c.set(coul).multiplyScalar(k)); });
    q.receiveShadow = true; q.frustumCulled = false; s.scene.add(q); return q;
  }
  const VERTS = ['#5d8638', '#6f9a45', '#87ac55', '#4d7533', '#9dbb66'];
  function touffe(l, al, x, y, z, r, h, n, verts = VERTS, t = .15) { for (let i = 0; i < n; i++) { const a = al() * 6.283, b = Math.acos(1 - al() * 1.15), nx = Math.sin(b) * Math.cos(a), ny = Math.cos(b), nz = Math.sin(b) * Math.sin(a), k = .9 + .16 * al(); l.push([x + nx * r * k, y + ny * h * k, z + nz * r * k, nx + (al() - .5) * .9, ny + .25 + (al() - .5) * .5, nz + (al() - .5) * .9, t * (.75 + al() * .5), verts[al() * verts.length | 0], .62 + .42 * borne(ny + .25, 0, 1)]); } }
  function jardin(s, pose, lam) {
    const al = graine(21), d = [], f = [], fl = [], b = t / 2, mi1 = b + .27, V1 = '#3d6a28';
    // les deux haies de côté, taillées en boudins
    for (const c of [-1, 1]) for (let z = -b + .1, i = 0; z < b; z += .5, i++) { const h = .24 + .05 * Math.sin(i * 2.3 + c), r = .15; d.push(boule(c * mi1, -.02, z + .15, r, h, .36, V1, undefined, 10)); for (let k = 0; k < 62; k++) { const a = (al() - .5) * 3.3, n = [Math.sin(a), Math.cos(a), (al() - .5) * .9], e = .95 + .2 * al(); f.push([c * mi1 + n[0] * (r + .02) * e, -.02 + n[1] * h * e, z + al() * .52 - .05, n[0], n[1] + .2, n[2], .1 + al() * .06, VERTS[al() * 5 | 0], .55 + .5 * borne(n[1] + .15, 0, 1)]); } }
    // les deux buts : un filet de carreaux vernis, un massif de la couleur de celui qui doit y arriver, un portillon
    for (const [c, fleurs, tons, bois] of [[-1, ['#ff6b2c', '#ff8a3c', '#f5512b', '#ffb054'], ['#ef5426', '#ff7b41', '#f9e7cb', '#e04515'], '#f0602e'], [1, ['#2f8fe8', '#5cabf0', '#2377cf', '#8cc8f7'], ['#2b7fd0', '#4c9fe6', '#f9f1e0', '#1f68b6'], '#3b93e0']]) {
      const z0 = c * mi1; for (let i = 0, n = t * 4; i < n; i++) d.push(pave(t / n - .02, .07, .1, (i + .5) / n * t - b, -.025, c * (b + .05), [tons[(i * 3 + (i >> 2)) % 4], .95 + al() * .1], .012));
      for (let x = -b + .22; x < b - .1; x += .05) { if (Math.abs(x) < .56) continue; for (let k = 0; k < 5; k++) f.push([x + al() * .05, -.04 + al() * .1, z0 + .03 * c + (al() - .5) * .3, (al() - .5), 1, (al() - .5), .11 + al() * .05, VERTS[al() * 5 | 0], .6 + .35 * al()]); if (al() < .62) fl.push([x, .13 + al() * .07, z0 + .03 * c + (al() - .5) * .25, (al() - .5) * .5, 1, .35 + (al() - .5) * .5, .12 + al() * .05, al() < .1 ? '#fff6e4' : fleurs[al() * 4 | 0], 1]); }
      for (const a of [-1, 1]) d.push(pave(.15, .5, .15, a * .5, .05, z0 + .02 * c, '#e6d3ac', .02), pave(.2, .06, .2, a * .5, .32, z0 + .02 * c, '#f3e5c4', .02), boule(a * .5, .41, z0 + .02 * c, .075, .075, .075, bois, undefined, 12));
      for (let i = -2; i <= 2; i++) d.push(pave(.1, .36 - Math.abs(i) * .03, .035, i * .16, .05 - Math.abs(i) * .015, z0 + .02 * c, [bois, i & 1 ? .93 : 1.04], .015)); d.push(pave(.86, .05, .03, 0, .1, z0 + .05, '#fff3dc', .012));
    }
    // un citronnier en pot à chaque coin
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      const X = x * (b + .25), Z = z * (b + .25); d.push(nu(peindre(new T.LatheGeometry([[.0001, 0], [.13, 0], [.19, .24], [.215, .24], [.215, .31], [.17, .31], [.16, .27], [.0001, .27]].map(([a, h]) => new T.Vector2(a, h)), 20), (X, Y) => Y > .265 && X * X < .02 ? '#4a3018' : ['#cf7146', .75 + Y * .9])).translate(X, -.25, Z), boule(X, .28, Z, .2, .19, .2, V1, undefined, 12));
      touffe(f, al, X, .28, Z, .24, .23, 95, VERTS, .12); for (let i = 0; i < 7; i++) { const a = i * 2.4, e = .25 + al() * .9; d.push(boule(X + Math.cos(a) * Math.sin(e) * .26, .28 + Math.cos(e) * .25, Z + Math.sin(a) * Math.sin(e) * .26, .045, .04, .05, '#ffd23e', undefined, 8)); }
    }
    pose(fondre(d), lam({ vertexColors: true }));
    // quelques brins dans les joints
    for (let i = 0; i < t * t * 2; i++) { const x = Math.floor(al() * (t + 1)) - b, z = Math.floor(al() * (t + 1)) - b, h = al() < .5, u = (al() - .5) * .5; f.push([x + (h ? u : (al() - .5) * .1), -.045, z + (h ? (al() - .5) * .1 : u), al() - .5, .8, al() - .5, .07 + al() * .05, VERTS[al() * 5 | 0], .95]); }
    s.gf = feuille(); s.mf = lam({ side: T.DoubleSide }); s.gp = petales(); s.mp = lam({ side: T.DoubleSide, vertexColors: true }); semer(s, f, s.gf, s.mf); semer(s, fl, s.gp, s.mp); s.md = lam({ vertexColors: true });
  }
  /** Autour de la cour, s'il reste de la place : des massifs qui débordent du bord de l'écran, loin des textes et des murets. haut et bas sont les bandes libres, en pixels. */
  function massifs(haut, bas) {
    const s = sc, W = el.clientWidth, u = s.px, al = graine(8), f = [], fl = [], d = []; s.alentours?.forEach(o => { s.scene.remove(o); if (o.isInstancedMesh) o.dispose(); else o.geometry.dispose(); }); s.alentours = [];
    const sol = (x, y) => { const q = s.rayon; q.setFromCamera({ x: x / W * 2 - 1, y: 1 - y / el.clientHeight * 2 }, s.oeil); const { origin: o, direction: v } = q.ray, k = (SOL - o.y) / v.y; return [o.x + v.x * k, o.z + v.z * k]; };
    const buisson = (x, y, r, tons) => { const [X, Z] = sol(x, y); d.push(boule(X, SOL, Z, r * .9, r * .76, r * .9, '#55803a', undefined, 12)); touffe(f, al, X, SOL, Z, r, r * .85, 210 * r + 60 | 0, VERTS, .17); if (tons) for (let i = 0; i < 26 * r; i++) { const a = al() * 6.283, b = al() * 1.15, n = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]; fl.push([X + n[0] * r * 1.06, SOL + n[1] * r * .92, Z + n[2] * r * 1.06, ...n, .15 + al() * .05, tons[al() * tons.length | 0]]); } };
    const herbes = (x, y, n = 3) => { const [X, Z] = sol(x, y); touffe(f, al, X, SOL, Z, .17, .1, 34, VERTS, .1); touffe(f, al, X + .17, SOL, Z + .06, .1, .07, 16, VERTS, .09); for (let i = 0; i < n; i++) { const a = al() * 6.283, e = .05 + al() * .15; fl.push([X + Math.cos(a) * e, SOL + .13, Z + Math.sin(a) * e, al() - .5, 1, .4, .12, '#fffaf0']); } };
    const galet = (x, y, r) => { const [X, Z] = sol(x, y); d.push(boule(X, SOL, Z, r, r * .5, r * .8, ['#e4d6ba', .9 + al() * .15], [0, al() * 3, 0], 12)); };
    const pot = (x, y, r, tons) => { const [X, Z] = sol(x, y); d.push(nu(peindre(new T.LatheGeometry([[.0001, 0], [.2, 0], [.3, .4], [.34, .4], [.34, .52], [.27, .52], [.26, .46], [.0001, .46]].map(([a, h]) => new T.Vector2(a * r, h * r)), 24), (X, Y) => ['#cf7146', .7 + Y / r * .6])).translate(X, SOL, Z)); touffe(f, al, X, SOL + .5 * r, Z, .33 * r, .34 * r, 70, VERTS, .15); for (let i = 0; i < 12; i++) { const a = i * 2.4, b = .2 + al() * .8; fl.push([X + Math.sin(b) * Math.cos(a) * .36 * r, SOL + (.5 + Math.cos(b) * .38) * r, Z + Math.sin(b) * Math.sin(a) * .36 * r, Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a), .15, tons[i % tons.length]]); } };
    const blanc = ['#fffaf0', '#fff1c9'], rouge = ['#ff6b2c', '#ffb054', '#f5512b'], bleu = ['#2f8fe8', '#8cc8f7', '#fffaf0'];
    if (haut[1] - haut[0] > 1.1 * u) { const y = haut[1]; buisson(-.1 * u, y - .55 * u, .75, blanc); buisson(.75 * u, y - .2 * u, .42); buisson(W + .12 * u, y - .35 * u, .8, rouge); pot(W - 1.15 * u, y - .25 * u, .95, rouge); galet(1.5 * u, y - .15 * u, .14); galet(1.72 * u, y - .3 * u, .09); herbes(W - 1.9 * u, y - .2 * u); if (haut[1] - haut[0] > 1.5 * u) { herbes(W * .44, y - .75 * u); herbes(W * .62, y - .4 * u, 1); } }
    if (bas[1] - bas[0] > 1.7 * u) { const y = bas[0]; buisson(W + .1 * u, y + 1.05 * u, .85, bleu); buisson(W - .72 * u, y + 1.5 * u, .45); pot(W - 1.1 * u, y + .7 * u, .9, bleu); buisson(-.22 * u, y + .75 * u, .62, blanc); galet(.72 * u, y + .95 * u, .13); herbes(W * .36, y + .7 * u); herbes(W * .55, y + 1.05 * u, 1); }
    for (let i = 0; i < 5; i++) { const y = haut[1] + (bas[0] - haut[1]) * (.28 + i * .11); herbes(i & 1 ? 1 : W - 1, y, 2); }
    if (d.length) { const o = new T.Mesh(fondre(d), s.md); o.castShadow = o.receiveShadow = true; s.scene.add(o); s.alentours.push(o); } s.alentours.push(semer(s, f, s.gf, s.mf)); if (fl.length) s.alentours.push(semer(s, fl, s.gp, s.mp));
  }
  function petales() {
    const l = []; for (let i = 0; i < 5; i++) { const g = new T.CircleGeometry(.27, 6).rotateX(-Math.PI / 2).scale(1, 1, 1.25).translate(0, 0, .3); g.rotateX(-.22).rotateY(i * Math.PI * .4); l.push(peindre(nu(g), (x, y, z) => ['#ffffff', .72 + .4 * Math.hypot(x, z)])); }
    l.push(peindre(nu(new T.SphereGeometry(.17, 8, 5).scale(1, .6, 1).translate(0, .05, 0)), ['#ffe08a', 1.5])); return fondre(l);
  }

  /** La palette de bois où les murets attendent. */
  function palette(l, f, debout) {
    const n = debout ? 5 : 2, h = f / n, g = Array.from({ length: n }, (_, i) => { const q = new T.RoundedBoxGeometry(l, .07, h - .05, 2, .02).translate(0, -.035, (i + .5) * h - f / 2), u = q.attributes.uv, a = q.attributes.position; for (let j = 0; j < u.count; j++) u.setXY(j, a.getX(j) / 7 + i * .31, a.getZ(j) / 3.5 + a.getY(j) * .2 + i * .17); return q; });
    return fondre(g);
  }
  /** Le cadre : le plateau et les deux casiers tiennent toujours entiers entre l'en-tête et le texte du bas. L'œil ne bouge jamais ensuite. */
  function cadrer() {
    if (!sc) return; const W = el.clientWidth, H = el.clientHeight; if (!W || !H) return;
    const z = zone.offsetTop - 4, h = el.querySelector('.etat').offsetTop - z - 2, demi = sc.demi, c = Math.cos(PENTE), large = (W - 10) / (2 * demi) * (1 - (demi + 1) * Math.sin(PENTE) / LOIN), haute = f => h / c / (2 * (demi + .2 + f) + .4), debout = haute(2.1) >= large * .97, f = debout ? 2.1 : 1.04, o = sc.oeil, r = demi + .2 + f; let u = Math.min(large, haute(f) * 1.04, 74);
    sc.rendu.setPixelRatio(sc.dpr); sc.rendu.setSize(W, H); o.position.set(0, c * LOIN, Math.sin(PENTE) * LOIN); o.lookAt(0, 0, 0); o.aspect = W / H;
    for (let i = 0, d = 0; i < 4; i++) { // la perspective grossit le bas : on mesure, puis on centre et on ajuste
      sc.px = u; o.fov = 2 * Math.atan(H / 2 / u / LOIN) * 180 / Math.PI; o.setViewOffset(W, H, 0, d, W, H); o.updateMatrixWorld();
      const a = ecran(0, .42, -r)[1], b = ecran(0, -.2, r)[1]; if (b - a > h) u *= h / (b - a) * .998; else if (i) { if (Math.abs((a + b) / 2 - z - h / 2) < .5) break; } d += (a + b) / 2 - z - h / 2;
    }
    // les casiers : assez de place, et les murs sont rangés debout ; sinon, en deux rangs
    const l = 2 * demi - LARGEUR, x0 = -demi, par = debout ? nb : nb / 2, large1 = (l - .16) / par, ech = debout ? 1 : Math.min(.95, (large1 - .09) / LONG); casiers = []; sc.zCasier = demi + .1;
    for (const k of [0, 1]) {
      const zc = (k ? -1 : 1) * (demi + .2 + f / 2), b = sc.casiers[k]; b.geometry.dispose(); b.geometry = palette(l, f, debout); b.position.set(x0 + l / 2, -.17, zc);
      for (let i = 0; i < nb; i++) { const a = i % par, r = Math.floor(i / par); casiers.push({ x: x0 + .08 + large1 * (a + .5), y: -.17 - .12 * ech, z: debout ? zc : zc + (r - .5) * .46, r: debout ? Math.PI / 2 : 0, s: ech }); }
      const i = el.querySelectorAll('.mu-info')[1 - k], a = ecran(x0 + l, -.17, zc), d = ecran(demi, -.17, zc); i.style.cssText = `left:${a[0]}px;width:${d[0] - a[0] + 4}px;top:${a[1] - (k && !debout ? 6 : 0)}px`;
    }
    const q = new T.Quaternion(); casiers.forEach((a, i) => sc.fentes.setMatrixAt(i, sc.m.compose(sc.v.set(a.x, -.165, a.z), q.setFromAxisAngle(sc.Y, a.r), sc.u.set(LONG * a.s + .05, 1, EP * a.s + .05)))); sc.fentes.instanceMatrix.needsUpdate = true;
    { massifs([zone.offsetTop, ecran(0, .3, -r)[1]], [ecran(0, -.17, r)[1], el.querySelector('.etat').offsetTop]); }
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
    for (const l of planches) for (const d of l) { q.setFromAxisAngle(sc.Y, d.r); if (d.inc) q.multiply(q2.setFromAxisAngle(sc.X, d.inc)); const g = sc.murs[i & 1]; g.setMatrixAt(i >> 1, m.compose(v.set(d.x, d.y, d.z), q, u.setScalar(d.s))); g.setColorAt(i++ >> 1, c.setRGB(...d.c)); }
    for (const g of sc.murs) g.instanceMatrix.needsUpdate = g.instanceColor.needsUpdate = true;
    for (const d of pions) { d.m.position.set(d.x, d.y, d.z); d.m.rotation.y = d.ry; d.m.scale.set(1 - d.e * .5, 1 + d.e, 1 - d.e * .5).multiplyScalar(1.16); const a = Math.min(1, d.y * 1.5); if (d.l[1]) { d.l[0].rotation.z = a * 1.5; d.l[1].rotation.z = -a * 1.5; } else d.l[0].rotation.set(a * .7, a * .5, 0); } // en l'air, l'oiseau ouvre ses ailes et la queue du renard se lève
    if (sc.secousses.length || !sc.calees) { // les cases voisines d'un choc s'enfoncent un instant
      q.identity(); u.setScalar(1); const t0 = performance.now(); sc.secousses = sc.secousses.filter(s => t0 - s.d < 420); sc.calees = !sc.secousses.length;
      for (let k = 0; k < t * t; k++) { let y = 0; for (const s of sc.secousses) { const r = Math.hypot(cx(k) - s.x, cz(k) - s.z), a = (t0 - s.d - r * 32) / 1000; if (a > 0 && r < s.r) y -= s.f * (1 - r / s.r) * Math.exp(-a * 15) * Math.sin(a * 34); } sc.cases.setMatrixAt(k, m.compose(v.set(cx(k), y, cz(k)), q, u)); }
      sc.cases.instanceMatrix.needsUpdate = true;
    }
  }
  function teinter(f) { const a = new T.Color('#ffffff'), b = new T.Color(); for (let c = 0; c < t * t; c++) { const y = Math.floor(c / t); b.copy(a).multiplyScalar(.93 + .025 * ((c * 7 + y * 3) % 5)); if (y === t - 1) b.lerp(sc.c.set('#ffa173'), .5); if (!y) b.lerp(sc.c.setRGB(.3, .72, 1.4), .7); const g = f?.(c); if (g) b.lerp(sc.c.set(g[0]), g[1]); sc.cases.setColorAt(c, b); } sc.cases.instanceColor.needsUpdate = true; }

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
    if (!sc || calme.matches) return; const s = sc, coul = [k ? LUI : MOI, '#ffd23e', '#fff6ec', k ? '#8cc8f7' : '#7fb445'], l = Array.from({ length: 70 }, (_, i) => { const a = hasard(0, 7), v = hasard(1, 4.6); s.papiers.setColorAt(i, s.c.set(coul[i % 4])); return { x, y: .9, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: hasard(5, 10), a: hasard(0, 6), b: hasard(0, 6), w: hasard(4, 11), d: hasard(0, 90) }; }); s.papiers.instanceColor.needsUpdate = true; s.papiers.count = 70;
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
    majEntete(el, q, 'Oiseau bleu');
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
    pret = q; majEntete(el, q, 'Oiseau bleu'); if (q.fini && main) ranger();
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
  function choisir1(c) { if (!sc) return; sc.permis.forEach((g, i) => { const oui = g.visible && permis[i] === c; g.children[0].material.opacity = oui ? .95 : .62; g.children[2].visible = !oui; }); sc.cible.visible = c >= 0 && !!doigt?.pion; if (c >= 0) sc.cible.position.set(cx(c), .05, cz(c)); ombrer(); }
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
    dire1(); if (!sc) return; const k = main?.k ?? null, r = k !== null && refus(k); sc.visee.visible = k !== null; if (k !== null) { sc.visee.position.set(mx(k), .009, mz(k)); sc.visee.rotation.y = k & 1 ? Math.PI / 2 : 0; sc.visee.material.color.set(r ? '#e0162f' : '#17b457'); sc.visee.material.opacity = r ? .85 : .9; } ombrer();
  }
  function tourner() { const a = main; if (!a) return; a.o ^= 1; if (a.k !== null) a.k ^= 1; vibrer(8); sonne(PAS, .3, a.gx, 1.5); montrer(); suivi(); }
  function suivre(_, dt) { // il rejoint sa place en douceur, à peine au-dessus de la rainure ; un mur refusé reste plus haut, de travers
    const a = main; if (!a) { sc.anims.delete(this); sc.suit = null; return; }
    const d = a.d, r = a.k !== null && !!refus(a.k), vif = 1 - Math.exp(-dt / (a.k === null ? 26 : 38)), X = a.k === null ? a.gx : mx(a.k), Z = a.k === null ? a.gz : mz(a.k), Y = a.k === null ? .9 : r ? .42 : .2, R = a.o ? Math.PI / 2 : 0, C = r ? [1.5, .22, .22] : [1, 1, 1], inc = r ? .2 : 0;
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
