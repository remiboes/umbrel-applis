'use strict';
// Dés menteurs : une table de taverne, un tapis de cuir rouge, un gobelet chacun. Le monde est mesuré en pixels, comme dans plateau.js ; un gobelet et un dé sont taillés pour un dé d'arête 1, puis agrandis.
// Mes dés roulent vraiment dans mon gobelet (Rapier) ; le serveur les a déjà tirés, et la face du dessus est choisie pendant qu'ils sont cachés. Ceux de l'autre n'arrivent qu'avec l'évènement « menteur ».
JEUX.des = (() => {
  const FOND = '#4a2212', MOI = '#f5512b', LUI = '#2f7fd6', VIBRE = 5, NB = 5;
  const RG = 1.62, RB = 1.43, HG = 2.7, EP = .13; // le gobelet : rayon de l'ouverture, du fond, hauteur, épaisseur du cuir
  const CHOC = ['des-choc-1-7dcc1867.mp3', 'des-choc-2-59bc45a4.mp3', 'des-choc-3-837a607d.mp3', 'des-choc-4-b229c838.mp3', 'des-choc-5-44385abf.mp3'], REMUE = ['des-remue-1-25313125.mp3', 'des-remue-2-5fc028a4.mp3'];
  const POSE = ['des-pose-1-9238430f.mp3', 'des-pose-2-310caf4b.mp3', 'des-pose-3-b5d75bf5.mp3', 'des-pose-4-cde55e23.mp3'], JETTE = ['des-jette-1-6c77da88.mp3', 'des-jette-2-1b0afe4b.mp3'];
  const CORPS = ['aligne-table-1-e311693d.mp3', 'aligne-table-2-56c9cf01.mp3', 'aligne-table-3-f787146b.mp3'], PAS = ['bille-bois-1-d0c8c2e8.mp3', 'bille-bois-2-b1a58c7b.mp3', 'bille-bois-3-47726889.mp3'], PIECE = ['bille-verre-1-bba9cf02.mp3', 'bille-verre-2-65b7b483.mp3', 'bille-verre-4-2df54a38.mp3'];
  const { borne, doux } = Plateau, hasard = (a, b) => a + Math.random() * (b - a), cale = u => 1 - (1 - u) ** 3, mel = (a, b, u) => a + (b - a) * u, PI = Math.PI;
  let T, R = null, physique = null, el, p, sc = null, montage = 0, passage = 0, suite, manche, vu, mienne, crie, sonnera;
  let la = null, des = [], gob = [], pieces = [], L = null, choix = null, prise = null, remue = null, presse = 1, revele = false, comptes = 0; // la : ce qui est montré ; L : les mesures ; remue : mon gobelet ouvert, qu'on peut secouer

  const charger = () => Promise.all([Plateau.charger(), physique ??= import('/lib/rapier-0.21.0.js').then(async r => { const m = r.World ? r : r.default; await m.init(); R = m; }).catch(() => { physique = null; })]).then(([t]) => { T = t; });
  const precharger = () => { charger().catch(() => {}); Sons.preparer([...CHOC, ...REMUE, ...POSE, ...JETTE, ...CORPS, ...PAS, ...PIECE]); };
  const sonne = (l, vol, x = null, vitesse = 1) => Plateau.bruit(l, vol, vitesse, sc && x !== null ? (x - sc.W / 2) / sc.W : 0);

  // --- Un dé dessiné à plat, pour les boutons et les annonces ---
  const ETOILE = '<path d="M12 3.800l2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z" fill="currentColor"/>';
  const POINTS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]] };
  const face = v => `<svg class="de-f" viewBox="0 0 24 24" aria-hidden="true"><rect x=".7" y="1.300" width="22.600" height="22.300" rx="5.600" fill="#c9ad84"/><rect x=".7" y=".4" width="22.600" height="21.800" rx="5.600" fill="#fff9ec"/>${v === 1 && p?.options.jokers ? ETOILE : POINTS[v].map(([x, y]) => `<circle cx="${12 + x * 5.6}" cy="${11.3 + y * 5.6}" r="2.300" fill="currentColor"/>`).join('')}</svg>`;
  const NOM = { 1: 'un', 2: 'deux', 3: 'trois', 4: 'quatre', 5: 'cinq', 6: 'six' };

  function monter(e, partie) {
    el = e; manche = null; p = partie; la = choix = prise = remue = L = null; suite = Promise.resolve(); mienne = 0; crie = revele = sonnera = false; presse = 1; passage++;
    const jeton = ++montage; vu = partie.evts.at(-1)?.n ?? 0;
    el.innerHTML = `${entete()}<div class="de-milieu"><div class="de-bulle" aria-live="polite"><small></small><b></b></div><button class="de-menteur" hidden>Menteur&nbsp;!</button><div class="de-compte" hidden></div></div><div class="de-dits"></div><p class="de-appel" aria-live="polite" hidden><b>Secoue ton gobelet !</b><small></small></p><p class="de-cri" hidden></p><p class="de-verdict" aria-live="polite" hidden><b></b><small></small></p><p class="attend">On allume la bougie…</p>
<div class="de-bas"><div class="de-etat" aria-live="polite"><b></b><small></small></div><div class="de-choix" hidden><div class="de-faces" role="group" aria-label="La face"></div><div class="de-ligne"><div class="de-nb" role="group" aria-label="Le nombre de dés"><button data-pas="-1" aria-label="Un dé de moins">−</button><b></b><button data-pas="1" aria-label="Un dé de plus">+</button></div><button class="de-dire"></button></div></div></div><p class="de-mes" aria-live="polite"></p><p class="bulle autre"></p><p class="bulle moi"></p>${reactions()}${fin()}`;
    el.addEventListener('pointerdown', appui); el.addEventListener('pointermove', bouge); el.addEventListener('pointerup', leve); el.addEventListener('pointercancel', leve); el.addEventListener('click', clic); addEventListener('resize', cadrer); precharger();
    charger().then(async () => {
      if (jeton !== montage) return; await ouvrir(); if (jeton !== montage || !sc) return;
      el.querySelector('.attend')?.remove(); el.classList.add('pret'); const j = ++passage, q = p; suite = Promise.resolve(); poserTout(q); let vue1 = true; try { vue1 = sessionStorage['des-vue'] === q.id; sessionStorage['des-vue'] = q.id; } catch {}
      if (vue1 || q.fini || q.donne > 1 || q.dits.length) return finir(q);
      la.donne = 0; suite = brasser(q, j).then(() => { if (j === passage && p === q) finir(q, true); }); // la toute première donne
    }).catch(err => { if (jeton !== montage) return; console.error(err); if (sc) { sc.fermer(); sc = null; } const a = el.querySelector('.attend'); if (a) a.textContent = navigator.onLine ? 'Ce téléphone n’arrive pas à afficher la table.' : 'Pas de connexion. Reviens dans un instant.'; });
  }
  function demonter() {
    passage++; montage++; removeEventListener('resize', cadrer); for (const [t, f] of [['pointerdown', appui], ['pointermove', bouge], ['pointerup', leve], ['pointercancel', leve], ['click', clic]]) el.removeEventListener(t, f);
    el.classList.remove('pret'); lacherMonde(); p = la = remue = prise = L = null; if (sc) { const s = sc; sc = null; s.textures.forEach(t => t.dispose()); s.fermer(); }
  }

  // --- La scène ---
  const DE_V = 'attribute vec4 aDe;varying vec4 vDe;varying vec3 vPl,vNl;varying vec3 b0,b1,b2;';
  // Un dé d'os aux arêtes douces. Les points sont de petites cuvettes peintes ; le 1, quand il sert de joker, est une étoile.
  const DE_F = `varying vec4 vDe;varying vec3 vPl,vNl;varying vec3 b0,b1,b2;vec2 dG;float dRu;
float gr(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
float flou(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(gr(i),gr(i+vec3(1,0,0)),f.x),mix(gr(i+vec3(0,1,0)),gr(i+vec3(1,1,0)),f.x),f.y),mix(mix(gr(i+vec3(0,0,1)),gr(i+vec3(1,0,1)),f.x),mix(gr(i+vec3(0,1,1)),gr(i+vec3(1,1,1)),f.x),f.y),f.z);}
void creuser(vec2 c,float R,vec3 encre,inout vec3 col,float px){float d=length(c);if(d>R*1.4)return;float t=d/R,m=smoothstep(R+px,R-px,d);vec2 u=c/max(d,1e-4);
  dG=u*(t<1.?1.05*t:-.55*(1.-smoothstep(1.,1.35,t)));col=mix(col,encre*(.72+.5*t),m);col*=1.-.28*smoothstep(1.4,1.,t)*(1.-m);dRu=mix(dRu,.28,m);}
float astre(vec2 q,float r){float a=atan(q.x,q.y),s=6.28318/5.;a=mod(a+s*.5,s)-s*.5;vec2 w=length(q)*vec2(cos(a),abs(sin(a)));vec2 A=vec2(r,0.),B=.47*r*vec2(cos(s*.5),sin(s*.5)),e=B-A,n=normalize(vec2(-e.y,e.x));return dot(w-A,n)*sign(dot(A,n));}
void facer(inout vec3 col){
  dG=vec2(0.);dRu=.34;vec3 a=abs(vNl);col=vec3(.90,.79,.60)*(.9+.14*flou(vPl*vec3(5.,11.,4.)+vDe.w*9.));
  float bord=max(max(min(abs(vPl.x),abs(vPl.y)),min(abs(vPl.y),abs(vPl.z))),min(abs(vPl.x),abs(vPl.z)));col*=1.+.10*smoothstep(.40,.46,bord);
  vec3 encre=mix(vec3(.66,.075,.008),vec3(.014,.085,.44),vDe.x);float n=0.;vec2 q=vec2(0.);
  if(a.y>.94){n=vNl.y>0.?1.:6.;q=vPl.xz;}else if(a.x>.94){n=vNl.x>0.?3.:4.;q=vPl.yz;}else if(a.z>.94){n=vNl.z>0.?2.:5.;q=vPl.xy;}
  if(n>0.){float px=max(fwidth(q.x)+fwidth(q.y),1e-4)*.5,e=.255,R=.098;
    if(n<1.5&&vDe.y>.5){float d=astre(q,.34),m=smoothstep(px,-px,d);vec2 g=vec2(dFdx(d),dFdy(d));col=mix(col,encre,m);col*=1.-.3*smoothstep(.05,0.,abs(d))*(1.-m);dRu=mix(dRu,.28,m);}
    else if(n<1.5)creuser(q,.15,encre,col,px);
    else{if(mod(n,2.)>.5)creuser(q,R,encre,col,px);creuser(q+e,R,encre,col,px);creuser(q-e,R,encre,col,px);if(n>3.5){creuser(q+vec2(e,-e),R,encre,col,px);creuser(q+vec2(-e,e),R,encre,col,px);}if(n>5.5){creuser(q+vec2(e,0.),R,encre,col,px);creuser(q-vec2(e,0.),R,encre,col,px);}}}
  col*=mix(vec3(1.),vec3(.34,.27,.25),vDe.z);}`;
  function osseux() {
    const m = sc.mat('#fff', .34, 0, { envMapIntensity: .8 });
    m.onBeforeCompile = s => {
      s.vertexShader = DE_V + '\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDe=aDe;vPl=position;vNl=normal;mat3 dB=normalMatrix*mat3(instanceMatrix);b0=normalize(dB[0]);b1=normalize(dB[1]);b2=normalize(dB[2]);');
      s.fragmentShader = DE_F + '\n' + s.fragmentShader.replace('#include <color_fragment>', 'facer(diffuseColor.rgb);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=dRu;')
        .replace('#include <normal_fragment_maps>', 'if(dot(dG,dG)>0.){vec3 a=abs(vNl),u=a.y>.94?b0:a.x>.94?b1:b0,v=a.z>.94?b1:b2;normal=normalize(normal-u*dG.x*.9-v*dG.y*.9);}');
    }; m.customProgramCacheKey = () => 'de'; return m;
  }
  const TETES = [[['#f0b552', 'M-9-3L-8.500-11.500L-2.500-7.500H2.500L8.500-11.500L9-3C10 3 5 9 0 10C-5 9-10 3-9-3Z'], ['#ffe2a4', 'M-9.100 1C-6 .5-3 2 0 5.500C3 2 6 .5 9.100 1C8 6 4 9.300 0 10C-4 9.300-8 6-9.100 1Z'], ['#4a1f0c', 'M-5.800-.5a1.600 1.600 0 1 0 3.200 0a1.600 1.600 0 1 0-3.200 0M2.600-.5a1.600 1.600 0 1 0 3.200 0a1.600 1.600 0 1 0-3.200 0M-2 7.500a2 2 0 1 0 4 0a2 2 0 1 0-4 0']],
    [['#f0b552', 'M-2-8C-5-13-6-12-5-8ZM2-8C5-13 6-12 5-8ZM-2-8L0-14L2-8ZM-9.500 0a9.500 9.500 0 1 0 19 0a9.500 9.500 0 1 0-19 0'], ['#ffe2a4', 'M-9 1C-9-4-4-4 0-2C4-4 9-4 9 1C9 6 5 9.300 0 9.500C-5 9.300-9 6-9 1Z'], ['#1a2233', 'M-6 .5a1.700 1.700 0 1 0 3.400 0a1.700 1.700 0 1 0-3.400 0M2.600 .5a1.700 1.700 0 1 0 3.400 0a1.700 1.700 0 1 0-3.400 0M-2.400 3H2.400L0 7Z']]];
  const toile = (l, h, f, couleur = true) => { const c = document.createElement('canvas'); c.width = l; c.height = h; f(c.getContext('2d'), l, h); const t = new T.CanvasTexture(c); if (couleur) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; sc.textures.push(t); return t; };
  const graine = n => () => (n = (n * 16807) % 2147483647) / 2147483647;
  /** Le cuir d'un gobelet : une teinte, du grain, des bandes cousues, une couture, et une tête dorée. relief : la même chose en hauteurs, pour la lumière. */
  function cuir(k, relief) {
    const [base, bande, fil] = k ? ['#57392a', '#1f4f8c', '#a8d0ff'] : ['#b0602a', '#8c2c12', '#ffd9a8'];
    const fond = (g, l, h, al) => {
      g.fillStyle = relief ? '#808080' : base; g.fillRect(0, 0, l, h);
      for (let i = 0; i < l * h / 90; i++) { const x = al() * l, y = al() * h, r = 1 + al() * 3.2; g.fillStyle = al() < .5 ? `rgba(0,0,0,${relief ? .16 : .05})` : `rgba(255,${relief ? 255 : 205},${relief ? 255 : 150},${relief ? .16 : .05})`; g.beginPath(); g.ellipse(x, y, r, r * .6, al() * 3, 0, 7); g.fill(); }
      if (!relief) for (let i = 0; i < 46; i++) { const x = al() * l, y = al() * h, r = 20 + al() * 70, d = g.createRadialGradient(x, y, 0, x, y, r), c = al() < .55 ? '30,8,0' : '255,190,120'; d.addColorStop(0, `rgba(${c},.13)`); d.addColorStop(1, `rgba(${c},0)`); g.fillStyle = d; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    };
    const points = (g, x0, y0, x1, y1, pas, e) => { const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / pas), a = Math.atan2(y1 - y0, x1 - x0); for (let i = 0; i < n; i++) { g.save(); g.translate(x0 + (x1 - x0) * (i + .5) / n, y0 + (y1 - y0) * (i + .5) / n); g.rotate(a); if (!relief) { g.fillStyle = 'rgba(20,4,0,.5)'; g.beginPath(); g.roundRect(-pas * .36, -e / 2 + e * .35, pas * .72, e, e / 2); g.fill(); } g.fillStyle = relief ? '#fff' : fil; g.beginPath(); g.roundRect(-pas * .33, -e / 2, pas * .66, e, e / 2); g.fill(); g.restore(); } };
    const tete = (g, x, y, t, a) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(t, t); if (!relief) { g.strokeStyle = 'rgba(25,6,0,.55)'; g.lineWidth = 1.6; g.stroke(new Path2D(TETES[k][0][1])); } TETES[k].forEach(([c, d], i) => { g.fillStyle = relief ? ['#d8d8d8', '#fff', '#606060'][i] : c; g.fill(new Path2D(d)); }); g.restore(); };
    const flanc = toile(1024, 384, (g, l, h) => {
      const al = graine(5 + k); fond(g, l, h, al);
      for (const [y, e] of [[0, 62], [h - 74, 74]]) { g.fillStyle = relief ? '#a8a8a8' : bande; g.fillRect(0, y, l, e); if (!relief) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y ? y - 7 : e, l, 7); g.fillStyle = 'rgba(255,220,180,.2)'; g.fillRect(0, y ? y : e - 4, l, 4); } else { g.fillStyle = '#404040'; g.fillRect(0, y ? y - 5 : e, l, 5); } points(g, 0, y ? y + 15 : e - 15, l, y ? y + 15 : e - 15, 25, 6.5); }
      g.fillStyle = relief ? '#303030' : 'rgba(25,6,0,.6)'; g.fillRect(l * .25 - 2, 62, 4, h - 136); for (let y = 76; y < h - 84; y += 17) { points(g, l * .25 - 13, y, l * .25 + 13, y + 11, 29, 6); }
      for (let i = 0; i < 9; i++) { const x = (i + .5) / 9 * l + (i === 2 ? 40 : 0), y = h * .48; g.fillStyle = relief ? '#fff' : 'rgba(25,6,0,.5)'; g.beginPath(); g.arc(x, y + 2, 15, 0, 7); g.fill(); g.fillStyle = relief ? '#fff' : '#d9a04a'; g.beginPath(); g.arc(x, y, 12, 0, 7); g.fill(); if (!relief) { g.fillStyle = '#ffe6ac'; g.beginPath(); g.arc(x - 3, y + 4, 4.5, 0, 7); g.fill(); } } // des clous de laiton
    }, !relief);
    const dessous = toile(384, 384, (g, l) => { const c = l / 2; fond(g, l, l, graine(9 + k)); g.lineWidth = 34; g.strokeStyle = relief ? '#a8a8a8' : bande; g.beginPath(); g.arc(c, c, c - 15, 0, 7); g.stroke(); for (let i = 0; i < 40; i++) { const a = i / 40 * 2 * PI, r = c - 24; points(g, c + Math.cos(a - .06) * r, c + Math.sin(a - .06) * r, c + Math.cos(a + .06) * r, c + Math.sin(a + .06) * r, 20, 6); } tete(g, c, c + 8, 9.8, 0); }, !relief); // vu une fois le gobelet retourné
    return [flanc, dessous];
  }
  function gobelet(k) {
    const g = new T.Group(), [a, b] = cuir(k), [ra, rb] = cuir(k, true), mat = (map, bumpMap) => sc.mat('#fff', .5, 0, { map, bumpMap, bumpScale: 2.2, envMapIntensity: .6 }), m = (geo, ma) => { const o = new T.Mesh(geo, ma); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    const corps = mat(a, ra), pts = (l) => l.map(([r, y]) => new T.Vector2(r, y)); // le profil se bombe à peine
    m(new T.LatheGeometry(Array.from({ length: 13 }, (_, i) => { const u = i / 12; return new T.Vector2(mel(RB, RG, u) + .05 * Math.sin(PI * u) + (i ? 0 : -.05), (u - .5) * HG); }), 56), corps);
    const fond = m(new T.CircleGeometry(RB - .05, 48).rotateX(PI / 2), mat(b, rb)); fond.position.y = -HG / 2;
    const feutre = sc.mat(k ? '#1c3c68' : '#8a1f12', .95, 0, { side: T.DoubleSide, envMapIntensity: .25 }); m(new T.LatheGeometry(pts([[.0001, -HG / 2 + EP], [RB - EP - .1, -HG / 2 + EP], [RB - EP, -HG / 2 + EP + .1], [RG - EP, HG / 2 - .02]]), 48), feutre);
    m(new T.TorusGeometry(RG - EP / 2 + .01, EP * .72, 10, 56).rotateX(PI / 2), sc.mat(k ? '#1d4a84' : '#7a2710', .45)).position.y = HG / 2;
    sc.scene.add(g); return { m: g, x: 0, y: 0, z: 0, a: PI, b: 0, s: 1 };
  }
  async function ouvrir() {
    sc = Plateau.ouvrir(el, { pente: .42, loin: 1.8, jour: 2.35, ciel: .3 }); sc.textures = []; const s = sc;
    sc.soleil.color.set('#ffdcae'); sc.scene.background = new T.Color(FOND);
    const deGeo = () => { const g = new T.RoundedBoxGeometry(1, 1, 1, 4, .13); g.setAttribute('aDe', new T.InstancedBufferAttribute(new Float32Array(NB * 4), 4)); return g; }, os = osseux();
    sc.jeux = [0, 1].map(() => { const o = new T.InstancedMesh(deGeo(), os, NB); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.instanceMatrix.setUsage(T.DynamicDrawUsage); sc.scene.add(o); return o; });
    const lueur = toile(128, 128, g => { g.filter = 'blur(9px)'; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(24, 24, 80, 80, 20); g.fill(); g.fill(); });
    sc.halos = new T.InstancedMesh(new T.PlaneGeometry(1.75, 1.75).rotateX(-PI / 2), new T.MeshBasicMaterial({ map: lueur, color: '#ffc23d', transparent: true, depthWrite: false, toneMapped: false }), 2 * NB); sc.halos.frustumCulled = false; sc.halos.renderOrder = 1; sc.scene.add(sc.halos);
    const or = sc.mat('#e0a040', .3, .85, { envMapIntensity: 1.5 }), tranche = new T.LatheGeometry([[.0001, .1], [.34, .1], [.37, .15], [.46, .15], [.5, .11], [.5, 0], [.0001, 0]].reverse().map(([r, y]) => new T.Vector2(r, y)), 36); sc.or = new T.InstancedMesh(tranche, or, NB); sc.or.castShadow = sc.or.receiveShadow = true; sc.or.frustumCulled = false; sc.scene.add(sc.or);
    gob = [gobelet(0), gobelet(1)]; decor();
    des = [0, 1].map(() => Array.from({ length: NB }, () => ({ x: 0, y: 0, z: 0, q: new T.Quaternion(), s: 1, v: 1, la: true, gris: 0, or: 0 }))); pieces = Array.from({ length: NB }, () => ({ x: 0, y: 0, z: 0, a: 0, la: true }));
    sc.m4 = new T.Matrix4(); sc.v1 = new T.Vector3(); sc.v2 = new T.Vector3(); sc.q0 = new T.Quaternion(); sc.e0 = new T.Euler();
    if (p) la ??= copier(p); cadrer(); poserTout(p); placer(); try { await sc.rendu.compileAsync(sc.scene, sc.oeil); } catch {} if (sc !== s) return; ombrer();
  }
  /** La bougie et la chope, au bord de la table. */
  function decor() {
    const g = new T.Group(), tour = (l, m, n = 28) => { const o = new T.Mesh(new T.LatheGeometry(l.map(([r, y]) => new T.Vector2(r, y)), n), m); o.castShadow = o.receiveShadow = true; g.add(o); return o; }, laiton = sc.mat('#b98032', .32, .9, { envMapIntensity: 1.4 });
    tour([[.0001, .12], [.5, .1], [1.1, .16], [1.42, .42], [1.5, .46], [1.5, .38], [1.12, .05], [.9, 0], [.0001, 0]].reverse(), laiton); tour([[.0001, .5], [.56, .5], [.62, .56], [.62, .1]].reverse(), laiton); // un bougeoir de laiton
    const anse = new T.Mesh(new T.TorusGeometry(.36, .1, 10, 26), laiton); anse.position.set(1.2, .42, 1.15); anse.rotation.set(PI / 2.4, 0, .6); anse.castShadow = true; g.add(anse);
    const mc = sc.mat('#fff0cf', .55, 0, { emissive: '#ff8a2a', emissiveIntensity: .35 }), cire = tour([[.0001, 1.72], [.3, 1.74], [.42, 1.84], [.47, 1.78], [.48, .3], [.0001, .3]].reverse(), mc); for (const [a, h] of [[.4, .7], [1.7, 1], [2.6, .5]]) { const o = new T.Mesh(new T.CapsuleGeometry(.1, h, 4, 10), mc); o.position.set(Math.sin(a) * .47, 1.72 - h / 2, Math.cos(a) * .47); g.add(o); } cire.castShadow = true;
    const goutte = (r, h, c) => new T.Mesh(new T.LatheGeometry(Array.from({ length: 15 }, (_, i) => { const u = i / 14; return new T.Vector2(Math.max(.0001, r * Math.sin(PI * u ** .62)), u * h); }), 20), new T.MeshBasicMaterial({ color: c, toneMapped: false })); const f1 = goutte(.24, 1.25, '#ffab2e'), f2 = goutte(.15, .8, '#fff6c9'); f1.position.y = 1.86; f2.position.set(0, 1.9, .14); g.add(f1, f2); // la flamme
    const halo = new T.Mesh(new T.PlaneGeometry(6.4, 6.4), new T.MeshBasicMaterial({ map: toile(128, 128, c => { const d = c.createRadialGradient(64, 64, 0, 64, 64, 64); d.addColorStop(0, 'rgba(255,214,120,.85)'); d.addColorStop(.25, 'rgba(255,160,60,.34)'); d.addColorStop(1, 'rgba(255,120,30,0)'); c.fillStyle = d; c.fillRect(0, 0, 128, 128); }), transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); halo.rotation.x = -PI / 2.6; halo.position.y = 2.4; halo.renderOrder = 4; g.add(halo);
    sc.scene.add(g); sc.bougie = g;
    const c = sc.chope = new T.Group(), bois = sc.cuire(512, 256, 'c=bois(vec3(p.x*9.,p.y*.4,p.y*4.),vec3(.50,.24,.09),vec3(.20,.08,.03),2.);c*=mix(.3,1.,smoothstep(.5,.455,abs(fract(p.x*9.)-.5)));'), m = (geo, ma) => { const o = new T.Mesh(geo, ma); o.castShadow = o.receiveShadow = true; c.add(o); return o; }, fer = sc.mat('#6e6259', .4, .85), mb = sc.mat('#fff', .6, 0, { map: bois, envMapIntensity: .5 });
    m(new T.CylinderGeometry(.92, 1.04, 2.3, 36, 1, true), mb).position.y = 1.15; for (const y of [.4, 1.85]) m(new T.CylinderGeometry(1.0 - y * .04 + .05, 1.03 - y * .04 + .05, .24, 36, 1, true), fer).position.y = y;
    m(new T.TorusGeometry(.9, .08, 8, 36).rotateX(PI / 2), mb).position.y = 2.3; const mousse = sc.mat('#fff3d6', .85); m(new T.CircleGeometry(.88, 30).rotateX(-PI / 2), mousse).position.y = 2.2; const al = graine(4); for (let i = 0; i < 16; i++) { const a = al() * 7, r = al() * .7, t = .17 + al() * .16; m(new T.SphereGeometry(t, 12, 9), mousse).position.set(Math.cos(a) * r, 2.24, Math.sin(a) * r); }
    const a = m(new T.TorusGeometry(.62, .14, 10, 24, PI).rotateZ(PI / 2), mb); a.rotation.y = 2.5; a.position.set(.78, 1.15, .6); sc.scene.add(c);
  }
  // Le dessus de table, peint d'un coup à la taille de l'écran : de grosses planches usées, et le tapis de cuir rouge cousu.
  const TABLE = `vec2 X=p*taille,C=(tapis.xy+tapis.zw)*.5,B=(tapis.zw-tapis.xy)*.5;float lp=taille.x/3.6,k=floor(X.x/lp+.3),bx=abs(fract(X.x/lp+.3)-.5);
    c=bois(vec3(X.x/lp*1.7+k*5.7,.4+k*.63,X.y/lp*1.3+k*3.1),vec3(.34,.135,.05),vec3(.10,.034,.012),1.5);c*=.82+.3*h1(vec3(k,3.,1.));
    float bord=.5-bx;c*=mix(.16,1.,smoothstep(.0,.022,bord+(br(vec3(X*.09,k))-.5)*.012));c*=1.+.35*smoothstep(.02,.03,bord)*(1.-smoothstep(.03,.055,bord));
    for(int i=0;i<7;i++){float f=float(i);vec2 o=vec2(h1(vec3(f,1.,4.)),h1(vec3(f,2.,4.)))*taille,d=X-o;float a=h1(vec3(f,3.,4.))*3.1;vec2 u=vec2(cos(a),sin(a));float l=dot(d,u),e=abs(dot(d,vec2(-u.y,u.x))+sin(l*.05)*1.5);c*=1.-.45*smoothstep(1.1,.2,e)*smoothstep(30.,10.,abs(l));}
    float rr=length(X-vec2(taille.x*.80,taille.y*.90));c*=1.-.4*smoothstep(4.,1.,abs(rr-27.+sin(X.x*.2)))*smoothstep(.2,.55,br(vec3(X*.045,2.)));
    vec2 m=vec2(taille.x*.5,(tapis.w+taille.y-66.)*.5+12.);float r1=length(X-m+vec2(17.,0.)),r2=length(X-m-vec2(17.,0.)),an=min(abs(r1-27.),abs(r2-27.));float br1=smoothstep(2.6,1.2,an);c*=1.-.62*br1;c*=1.+.5*smoothstep(1.,0.,abs(an-3.2));if(r1<26.&&r2<26.)c*=.62;
    vec2 q=abs(X-C)-B+20.;float d=length(max(q,0.))+min(max(q.x,q.y),0.)-20.;
    vec2 qo=abs(X-C-vec2(4.,7.))-B+20.;float o=length(max(qo,0.))+min(max(qo.x,qo.y),0.)-20.;c*=mix(.38,1.,smoothstep(-6.,12.,o));
    float g=br(vec3(X*.42,1.))*.5+br(vec3(X*.9,5.))*.5,pl=fb(vec3(X*.012,3.));vec3 r=mix(vec3(.34,.024,.015),vec3(.49,.050,.026),pl);r*=.66+.62*g;r*=1.-.3*smoothstep(.60,.8,fb(vec3(X*.03+9.,8.)));float pli=abs(fb(vec3(X*.02,11.))-.5);r*=1.-.22*smoothstep(.012,.0,pli);
    float w=smoothstep(-1.,-4.,d);r=mix(r*1.5+.02,r,w);r*=1.-.45*smoothstep(3.,0.,abs(d+15.));
    float s=abs(d+10.),t=q.x>q.y?X.y:X.x;if(max(q.x,q.y)>0.&&min(q.x,q.y)>0.)t=atan(q.y,q.x)*12.;float pt=abs(fract(t/9.)-.5);r*=1.-.5*smoothstep(3.2,1.2,abs(d+9.))*smoothstep(.44,.3,pt);r=mix(r,vec3(.90,.60,.30),smoothstep(1.5,.7,s)*smoothstep(.37,.28,pt));
    c=mix(c,r,smoothstep(.7,-.7,d));
    float lu=length((X-feu)/vec2(1.,1.25))/taille.x;c*=mix(1.8,.36,smoothstep(.0,1.45,lu));c*=vec3(1.,mix(1.05,.93,smoothstep(0.,1.2,lu)),mix(1.05,.82,smoothstep(0.,1.2,lu)));`;
  function cadrer() {
    if (!sc) return; const W = el.clientWidth, H = el.clientHeight; if (!W || !H) return; sc.taille();
    const haut = el.querySelector('.entete').offsetHeight, bas = el.querySelector('.de-bas').offsetTop, F = bas - haut, s = borne(F * .092, 28, W * .115), m = Math.min((W - 50) / 6.9, 1.4 * s), hb = F < 400 ? 76 : 84, besoin = 4.66 * s + hb + 38 + m * 1.52, e = Math.max(0, F - besoin);
    const zl = haut + 2.95 * s + e * .22, zb = zl + 1.72 * s + e * .18, zd = zb + hb + 12 + e * .1, zm = bas - m * .74 - e * .14;
    L = { W, H, s, m, zl, zb, zm, bas, xl: W * .54, gm: m * .93, gl: s, repos: { x: W - .42 * RG * m * .93, z: zm - m * .1 }, lui: { x: W - .25 * RG * s, z: zl - .35 * s }, secoue: { x: W / 2, z: Math.min(bas + 62, H - 120) } };
    const pose = (q, y, h) => { const o = el.querySelector(q); o.style.top = `${y}px`; if (h) o.style.height = `${h}px`; }; pose('.de-milieu', zb, hb); pose('.de-dits', Math.min(zd, zm - m * .95 - 23)); pose('.de-verdict', zb - 2); pose('.de-cri', zb + 42); pose('.de-appel', zb + 8); pose('.de-mes', zm); el.style.setProperty('--de-ban', `${zb + 42}px`);
    const petit = 9, u = { decl: { value: 'uniform vec2 taille,feu;uniform vec4 tapis;' }, taille: { value: new T.Vector2(W, H) }, feu: { value: new T.Vector2(W * .06, zl) }, tapis: { value: new T.Vector4(petit, haut + 2, W - petit, bas - 2) } }, d = sc.rendu.getPixelRatio(); // un pixel peint par pixel vu
    sc.jeter(sc.peinte); sc.peinte = sc.cuire(Math.round(W * d), Math.round(H * d), TABLE, u);
    if (!sc.table) { sc.table = sc.pose(new T.PlaneGeometry(1, 1).rotateX(-PI / 2), sc.mat('#fff', .62, 0, { envMapIntensity: .35 }), false); } sc.table.material.map = sc.peinte; sc.table.material.needsUpdate = true; sc.table.scale.set(W, 1, H); sc.table.position.set(W / 2, 0, H / 2);
    const k = s * .62; sc.bougie.scale.setScalar(k); sc.bougie.position.set(k * 1.15, 0, zl - .1 * s); sc.chope.scale.setScalar(s * .8); sc.chope.position.set(s * .12, 0, zm - m * 1.75); sc.chope.visible = e > 80;
    if (la && !remue && !revele) poserTout(la); ombrer();
  }
  const ombrer = () => sc?.ombrer();
  /** Recopie les dés, les gobelets et les pièces dans la scène. */
  function placer() {
    const { m4, v1, v2, q0, e0 } = sc;
    des.forEach((l, k) => { const o = sc.jeux[k], a = o.geometry.attributes.aDe, jo = p?.options.jokers ? 1 : 0; l.forEach((d, i) => { const s = d.la ? d.s : 0; o.setMatrixAt(i, m4.compose(v1.set(d.x, d.y, d.z), d.q, v2.setScalar(Math.max(s, 1e-4)))); a.setXYZW(i, k, jo, d.gris, i * .37 + k); const g = d.la ? d.or : 0; sc.halos.setMatrixAt(k * NB + i, m4.compose(v1.set(d.x, .6, d.z), q0.identity(), v2.setScalar(Math.max(1e-4, d.s * g)))); }); o.instanceMatrix.needsUpdate = a.needsUpdate = true; });
    sc.halos.instanceMatrix.needsUpdate = true;
    for (const g of gob) { g.m.position.set(g.x, g.y, g.z); g.m.rotation.set(g.a, 0, g.b); g.m.scale.setScalar(g.s); }
    pieces.forEach((d, i) => sc.or.setMatrixAt(i, m4.compose(v1.set(d.x, d.y, d.z), q0.setFromEuler(e0.set(d.a, i, 0)), v2.setScalar(d.la ? L.s * .66 : 1e-4)))); sc.or.instanceMatrix.needsUpdate = true;
  }
  let mesure = 0, images = 0;
  /** f reçoit le temps écoulé (Infinity à la fin) ; « presse » accélère tout quand on touche l'écran pendant la révélation. */
  const anime = (ms, f) => new Promise(ok => {
    const pause = !f; f ??= () => {}; if (!sc) { f(Infinity, 16); return ok(); } if (calme.matches && !pause) ms = Math.min(ms, 60); let h = 0;
    const a = (_, dt) => { h += dt * presse; const der = h >= ms; f(der ? Infinity : h, dt); placer(); sc.ombres = true; if (++images > 50) { if (mesure / images > 21 && sc.rendu.getPixelRatio() > 1) sc.rendu.setPixelRatio(Math.max(1, sc.rendu.getPixelRatio() - .25)); images = mesure = 0; } mesure += dt < 50 ? dt : 0; if (der) { sc.anims.delete(a); ok(); } };
    sc.anims.add(a); sc.reveiller();
  });
  const frac = (h, ms) => h === Infinity ? 1 : borne(h / ms, 0, 1);

  // --- Les dés ---
  const VERS = { 1: [0, 0], 6: [PI, 0], 2: [-PI / 2, 0], 5: [PI / 2, 0], 3: [0, PI / 2], 4: [0, -PI / 2] }; // comment tourner un dé pour mettre cette face dessus
  const debout = (v, lacet = 0) => new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), lacet).multiply(new T.Quaternion().setFromEuler(new T.Euler(VERS[v][0], 0, VERS[v][1])));
  const compte1 = (v, f) => v === f || v === 1 && p.options.jokers;
  const maPlace = (i, n) => { const pas = L.m * 1.11; return { x: 19 + L.m / 2 + i * pas, y: L.m / 2, z: L.zm, s: L.m }; };
  const saPlace = (i, n) => { const a = 1.5 * L.s, b = L.W - 1.95 * L.s, s = Math.min(L.s * 1.18, (b - a) / 5 / 1.13), pas = s * 1.13; return { x: (a + b) / 2 + (i - (n - 1) / 2) * pas, y: s / 2, z: L.zl + .1 * L.s, s }; };
  const copier = q => ({ id: q.id, donne: q.donne, mes: [...q.mes], nb: [...q.nb], dits: q.dits.map(d => [...d]), fini: q.fini, der: q.fini ? q.evts.at(-1) : null });
  /** Tout à sa place, sans mouvement. */
  function poserTout(q) {
    la = q.evts ? copier(q) : q; if (!sc || !L) return; lacherMonde(); remue = null; const vus = la.der?.des, n0 = vus ? vus[0] : la.mes;
    des[0].forEach((d, i) => { d.la = i < n0.length; Object.assign(d, { or: 0, gris: 0 }); if (d.la) { d.v = n0[i]; Object.assign(d, maPlace(i, n0.length)); d.q.copy(debout(d.v)); } });
    des[1].forEach((d, i) => { d.la = !!vus && i < vus[1].length; Object.assign(d, { or: 0, gris: 0 }); if (d.la) { d.v = vus[1][i]; Object.assign(d, saPlace(i, vus[1].length)); d.q.copy(debout(d.v)); } });
    Object.assign(gob[0], { ...L.repos, y: HG / 2 * L.gm, a: PI, b: 0, s: L.gm }); Object.assign(gob[1], { x: L.xl, z: L.zl, ...(vus ? L.lui : {}), y: HG / 2 * L.gl, a: PI, b: 0, s: L.gl });
    pieces.forEach((d, i) => Object.assign(d, { x: 24 + L.s * .4 + i * L.s * .52, y: i * .8, z: L.zl + 1.35 * L.s, a: 0, la: i < la.nb[1] })); surligner(); placer(); ombrer();
  }
  /** Mes dés qui comptent pour l'annonce en cours, ou pour celle que je prépare, se dorent un peu. */
  function surligner(anim) {
    if (!sc || !la || la.fini) return; const f = choix?.touche ? choix.f : la.dits.at(-1)?.[2], buts = des[0].map(d => d.la && f && compte1(d.v, f) ? 1 : 0); if (!anim) { des[0].forEach((d, i) => { d.or = buts[i] * .95; d.y = L.m / 2 + buts[i] * L.m * .1; }); return; }
    const av = des[0].map(d => d.or), jeton = passage, vise = comptes = comptes + 1; if (buts.every((b, i) => Math.abs(b * .95 - av[i]) < .01)) return; anime(190, h => { if (jeton !== passage || vise !== comptes || remue || revele) return; const u = doux(frac(h, 190)); des[0].forEach((d, i) => { d.or = mel(av[i], buts[i] * .95, u); d.y = L.m / 2 + d.or * L.m * .1; }); });
  }
  /** Une brassée de dés file vers de nouvelles places, en petites cloches décalées. */
  function voler(l, buts, ms, { haut = .6, decale = 34, son = POSE, vol = .3 } = {}) {
    const de = l.map(d => ({ ...d, q: d.q.clone() })), faits = l.map(() => false), tout = ms + decale * Math.max(0, l.length - 1);
    return anime(tout, h => l.forEach((d, i) => { const b = buts[i], u = h === Infinity ? 1 : borne((h - i * decale) / ms, 0, 1), w = doux(u), a = de[i]; d.x = mel(a.x, b.x, w); d.z = mel(a.z, b.z, w); d.s = mel(a.s, b.s ?? a.s, w); d.y = mel(a.y, b.y, w) + haut * d.s * 4 * u * (1 - u); if (b.q) d.q.slerpQuaternions(a.q, b.q, cale(u)); if (b.or !== undefined) d.or = mel(a.or, b.or, w); d.gris = mel(a.gris, 0, w); if (u >= 1 && !faits[i]) { faits[i] = true; if (son) sonne(son, vol, d.x, 1.15); } }));
  }

  // --- Mon gobelet et sa physique ---
  function lacherMonde() { if (remue?.monde) { remue.monde.free(); remue.monde = null; } }
  function creerMonde(r, n) { // tout est mesuré en dés ; l'origine est sous le point où l'on secoue
    if (!R || calme.matches) return; const w = r.monde = new R.World({ x: 0, y: -130, z: 0 }); w.timestep = 1 / 240; const g = gob[0], V = (x, y, z) => ({ x, y, z });
    r.corps = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(...enDes(g))); const n1 = 16, moy = RB - EP + .03;
    const q = new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ'); for (let i = 0; i < n1; i++) { const a = i / n1 * 2 * PI; q.setFromEuler(e.set(0, a, 0)); // parois droites : rien ne grimpe
      w.createCollider(R.ColliderDesc.cuboid(.42, HG / 2 + .2, .3).setTranslation(Math.sin(a) * (moy + .3), 0, Math.cos(a) * (moy + .3)).setRotation(q).setFriction(.2).setRestitution(.35), r.corps); }
    w.createCollider(R.ColliderDesc.cuboid(2, .3, 2).setTranslation(0, -HG / 2 + EP - .3, 0).setRestitution(.3), r.corps); r.couvercle = w.createCollider(R.ColliderDesc.cuboid(2, .3, 2).setTranslation(0, HG / 2 + .3, 0), r.corps);
    w.createCollider(R.ColliderDesc.cuboid(30, .5, 30).setTranslation(0, -.5, 0).setFriction(.6).setRestitution(.25));
    r.dedans = des[0].slice(0, n).map(d => { const b = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation((d.x - L.secoue.x) / g.s, d.y / g.s, (d.z - L.secoue.z) / g.s).setRotation(d.q).setCcdEnabled(true).setAngvel(V(hasard(-9, 9), hasard(-9, 9), hasard(-9, 9)))); w.createCollider(R.ColliderDesc.roundCuboid(.34, .34, .34, .13).setFriction(.25).setRestitution(.4), b); return b; });
    r.reste = 0; r.av = enDes(g); r.avq = new T.Quaternion().setFromEuler(new T.Euler(g.a, 0, g.b)); r.vit = r.dedans.map(() => V(0, 0, 0));
  }
  const enDes = g => [(g.x - L.secoue.x) / g.s, g.y / g.s, (g.z - L.secoue.z) / g.s];
  /** Avance la physique de dt millisecondes : le gobelet va en ligne droite de son ancienne place à la nouvelle. */
  function pas(r, dt) {
    const g = gob[0], n = des[0]; if (!r.monde) { r.dedansFaux?.(dt); return; }
    const P = enDes(g), Q = new T.Quaternion().setFromEuler(new T.Euler(g.a, 0, g.b)); r.reste += Math.min(dt, 40) / 1000; const k = Math.floor(r.reste * 240); r.reste -= k / 240; let fort = 0;
    for (let i = 1; i <= k; i++) { const u = i / k, a = r.av.map((v, j) => mel(v, P[j], u)); r.corps.setNextKinematicTranslation({ x: a[0], y: a[1], z: a[2] }); r.corps.setNextKinematicRotation(new T.Quaternion().slerpQuaternions(r.avq, Q, u)); r.monde.step(); r.dedans.forEach((b, j) => { const v = b.linvel(), o = r.vit[j]; fort = Math.max(fort, Math.hypot(v.x - o.x, v.y - o.y, v.z - o.z)); r.vit[j] = { x: v.x, y: v.y, z: v.z }; }); }
    if (!k) return; if (r.libre) r.dedans.forEach((b, j) => { if (Math.abs(b.linvel().y) > 9 && Math.random() < .3) b.setAngvel({ x: hasard(-16, 16), y: hasard(-9, 9), z: hasard(-16, 16) }, true); }); r.av = P; r.avq = Q; const inv = Q.clone().invert(), v = sc.v2;
    r.dedans.forEach((b, i) => { // un dé qui traverserait le cuir est remis au fond
      const t = b.translation(); v.set(t.x - P[0], t.y - P[1], t.z - P[2]).applyQuaternion(inv); const loin = Math.hypot(v.x, v.z), max = RG - .55, h = HG / 2 - .35; if (loin > max + .35 || Math.abs(v.y) > h + .5) { const f = Math.min(1, max / Math.max(loin, .01)); v.set(v.x * f, borne(v.y, -h, h), v.z * f).applyQuaternion(Q); b.setTranslation({ x: v.x + P[0], y: v.y + P[1], z: v.z + P[2] }, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); r.vit[i] = { x: 0, y: 0, z: 0 }; }
      const q = b.translation(), o = b.rotation(), d = n[i]; v.set(q.x - P[0], q.y - P[1], q.z - P[2]).applyQuaternion(inv); { const y = borne(v.y, -HG / 2 + EP + .62, 9), l = Math.hypot(v.x, v.z), m = mel(RB, RG, y / HG + .5) - EP - .47, f = l > m ? m / l : 1; v.set(v.x * f, y, v.z * f).applyQuaternion(Q); } d.x = g.x + v.x * g.s; d.y = Math.max(g.s * .5, g.y + v.y * g.s); d.z = g.z + v.z * g.s; // ce qu'on voit ne dépasse jamais du cuir
      d.q.set(o.x, o.y, o.z, o.w);
    });
    if (fort > 7) { const t = performance.now(); if (t - (r.bruit || 0) > 34) { r.bruit = t; sonne(CHOC, borne(fort / 42, .08, .85), g.x, hasard(.85, 1.1)); if (fort > 22 && prise) vibrer(6); } }
  }
  /** Une donne : mes dés sautent dans mon gobelet, il se secoue tout seul, ou au bout de mon doigt, se retourne, et je découvre mes dés. */
  async function brasserMoi(q, jeton) {
    const n = q.nb[0], g = gob[0], r = remue = { }, c = L.secoue, k = g.s, l = des[0].slice(0, n); des[0].forEach((d, i) => { d.la = i < n; d.or = 0; }); const x0 = g.x, z0 = g.z, y0 = g.y, yh = HG / 2 * k + k * .35;
    const ou = l.map((_, i) => { const a = i / Math.max(1, n - 1) * 2 * PI; return i && n > 2 || n === 2 ? { x: c.x + Math.cos(a) * k * .62, z: c.z + Math.sin(a) * k * .62 } : { x: c.x, z: c.z }; }); const de = l.map(d => ({ ...d, q: d.q.clone() })), tours = l.map(() => new T.Quaternion().setFromEuler(new T.Euler(hasard(-3, 3), hasard(-3, 3), hasard(-3, 3))));
    sonne(CORPS, .25, x0, 1.3);
    await anime(430, h => { // le gobelet se redresse, les dés sautent dedans
      const u = frac(h, 300), w = doux(u); g.x = mel(x0, c.x, w); g.z = mel(z0, c.z, w); g.y = mel(y0, yh, w) + k * 1.1 * 4 * u * (1 - u); g.a = PI * (1 - w);
      l.forEach((d, i) => { const t = frac(h === Infinity ? h : Math.max(0, h - 60 - i * 26), 250), a = de[i]; d.x = mel(a.x, ou[i].x, t); d.z = mel(a.z, ou[i].z, t); d.s = mel(a.s, k, t); const fond = yh - HG / 2 * k + k * (.75 + (i > 3 ? 1 : 0)); d.y = mel(a.y, fond, t * t) + k * 3.1 * 4 * t * (1 - t); d.q.slerpQuaternions(a.q, tours[i], t); d.gris = a.gris * (1 - t); });
    });
    if (jeton !== passage || !sc) return; creerMonde(r, n); r.libre = true; r.t = 0; r.tx = c.x; r.tz = c.z; let vx = 0, vz = 0;
    if (!r.monde) r.dedansFaux = dt => l.forEach((d, i) => { d.x = g.x + ou[i].x - c.x; d.z = g.z + ou[i].z - c.z; d.q.multiply(sc.q0.setFromAxisAngle(sc.v1.set(1, i % 2, .5).normalize(), dt * .012)); });
    await new Promise(ok => { // secouer
      let fini = false; const a = (_, dt) => {
        if (jeton !== passage || !sc || remue !== r) { sc?.anims.delete(a); return ok(); }
        r.t += dt; if (!prise && !r.tenu) { const u = r.t / 760, e = Math.sin(PI * Math.min(1, u)); r.tx = c.x + Math.sin(r.t * .0235) * k * 1.05 * e; r.tz = c.z + Math.sin(r.t * .0235 * .5 + .6) * k * .55 * e; }
        const f = 1 - Math.exp(-dt / 28), nx = mel(g.x, r.tx, f), nz = mel(g.z, r.tz, f); vx = mel(vx, (nx - g.x) / dt, .35); vz = mel(vz, (nz - g.z) / dt, .35); g.x = nx; g.z = nz; g.b = borne(-vx * .22, -.42, .42); g.a = borne(vz * .2, -.35, .35); { const el1 = Math.min(1, Math.hypot(vx, vz) * 2.2); r.ph = (r.ph || 0) + dt * .027; g.y = mel(g.y, yh + k * (.35 + .42 * Math.sin(r.ph)) * el1, f); } // le poignet ne va jamais tout droit : les dés sont aussi jetés en l'air
       
        pas(r, dt); placer(); sc.ombres = true;
        fini = calme.matches || (prise ? r.t > 6000 : r.tenu ? r.t > r.tenu : r.t > 760); if (fini) { sc.anims.delete(a); ok(); }
      }; sc.anims.add(a); sc.reveiller();
    });
    if (jeton !== passage || !sc) return; r.libre = false; prise = null;
    const x1 = g.x, z1 = g.z, y1 = g.y, a1 = g.a, b1 = g.b, xf = mel(x1, c.x, .6), zf = c.z + k * .1, yf = HG / 2 * k;
    await anime(330, h => { const u = frac(h, 330), w = u * u * (3 - 2 * u); g.x = mel(x1, xf, w); g.z = mel(z1, zf, w); g.y = mel(y1, yf, u * u) + k * 1.5 * 4 * u * (1 - u); g.a = mel(a1, -PI, cale(u)); g.b = b1 * (1 - u); pas(r, h === Infinity ? 8 : 16); });
    if (jeton !== passage || !sc) return; sonne(JETTE, .8, g.x, .95); sonne(CORPS, .85, g.x, .8); vibrer(28); r.monde?.removeCollider(r.couvercle, true); r.couvercle = null;
    await anime(130, (h, dt) => { const t = h === Infinity ? 1 : h / 130; g.y = yf + Math.sin(PI * t) * k * .05; pas(r, dt); }); if (jeton !== passage || !sc) return; g.y = yf; if (r.monde) for (let i = 0; i < 12; i++) pas(r, 20);
    // personne ne voit sous le cuir : chaque dé se pose à plat, sur la face que le serveur a tirée
    lacherMonde(); const ordre = [...l].sort((a, b) => a.x - b.x); ordre.forEach((d, i) => { const e = Math.hypot(d.x - g.x, d.z - g.z), m = k * (RG - .62), f = e > m ? m / e : 1; d.x = g.x + (d.x - g.x) * f; d.z = g.z + (d.z - g.z) * f; d.y = k * (d.y > k ? 1.5 : .5); d.v = q.mes[i]; d.q.copy(debout(d.v, hasard(-.6, .6))); d.s = k; }); des[0].splice(0, n, ...ordre); g.a = PI;
    la.mes = [...q.mes]; const leve = anime(430, h => { const u = frac(h, 430), w = doux(u); g.x = mel(xf, L.repos.x, doux(borne(u * 1.35 - .35, 0, 1))); g.z = mel(zf, L.repos.z, doux(borne(u * 1.35 - .35, 0, 1))); g.y = yf + k * 1.9 * Math.sin(PI * Math.min(1, u)) ** .8; g.b = -.35 * Math.sin(PI * u); if (u >= 1) { g.y = yf; g.b = 0; } });
    await anime(150); if (jeton !== passage || !sc) return; await voler(ordre, ordre.map((d, i) => ({ ...maPlace(i, n), q: debout(d.v) })), 300, { haut: .5 }); await leve; sonne(CORPS, .3, L.repos.x, 1.2); if (remue === r) remue = null;
  }
  /** L'autre secoue le sien, bouche contre la table : on entend ses dés, on ne les voit jamais. */
  async function brasserLui(q, jeton) {
    const g = gob[1], n = q.nb[1], k = g.s, l = des[1].filter(d => d.la), y = HG / 2 * k;
    if (l.length) {
      const { x, z } = g; const tas = voler(l, l.map((d, i) => ({ x: L.xl + [0, 1, -1, 0, .1][i] * k * .78, z: L.zl + [0, .1, 0, .85, -.85][i] * k * .78, y: k / 2, s: k, or: 0 })), 240, { haut: .15, decale: 12, son: null });
      await tas; if (jeton !== passage || !sc) return; await anime(300, h => { const u = frac(h, 300), w = doux(u); g.x = mel(x, L.xl, w); g.z = mel(z, L.zl, w); g.y = y + k * 1.7 * Math.sin(PI * u); }); if (jeton !== passage || !sc) return; des[1].forEach(d => { d.la = false; d.or = d.gris = 0; }); sonne(CORPS, .5, g.x, .9);
    }
    sonne(REMUE, .5, g.x); const ms = 820; await anime(ms, h => { const u = frac(h, ms), e = Math.sin(PI * u) ** .6, t = (h === Infinity ? 0 : h) * .026; g.x = L.xl + Math.sin(t) * k * .5 * e; g.z = L.zl + Math.cos(t * .7) * k * .18 * e; g.b = Math.sin(t + .7) * .13 * e; g.y = y + Math.abs(Math.sin(t * .5)) * k * .28 * e + Math.abs(g.b) * RG * k; if (u >= 1) { g.x = L.xl; g.z = L.zl; g.b = 0; g.y = y; } });
    if (jeton !== passage || !sc) return; sonne(CORPS, .6, g.x, .85); sonne(JETTE, .3, g.x, .9);
  }
  async function brasser(q, jeton) {
    if (jeton !== passage) return; const avant = la; la = { ...copier(q), dits: [] }; choix = null; ecrireDits(); for (const c of ['.de-compte', '.de-choix', '.de-menteur']) el.querySelector(c).hidden = true; if (!sc) return;
    if (!avant || avant.donne === 0 || q.nb[1] > avant.nb[1]) pieces.forEach((d, i) => { d.la = i < q.nb[1]; d.y = i * .8; d.x = 24 + L.s * .4 + i * L.s * .52; d.z = L.zl + 1.35 * L.s; d.a = 0; });
    etat('', ''); const a = el.querySelector('.de-appel'); poserTexte(a.children[1], q.tour ? 'Tu commences' : `${S.autre} commence`); a.hidden = false;
    des[0].forEach((d, i) => { if (i < q.nb[0] && (!d.la || !avant || avant.donne === 0)) { Object.assign(d, maPlace(i), { la: true, gris: 0, or: 0 }); d.q.copy(debout(1 + Math.floor(Math.random() * 6))); } });
    await Promise.all([brasserMoi(q, jeton), brasserLui(q, jeton)]); if (jeton === passage) { a.hidden = true; surligner(); }
  }

  // --- Les annonces ---
  const ecrireBulle = (e, j, q, f) => { e.className = `de-bulle ${j ? 'moi' : 'autre'} la`; e.children[0].textContent = j ? 'Tu annonces' : `${S.autre} annonce`; e.children[1].innerHTML = `<i>${q}</i><u>×</u>${face(f)}`; e.children[1].setAttribute('aria-label', `${q} fois ${NOM[f]}`); };
  function ecrireDits(neuf) {
    const e = el.querySelector('.de-bulle'), d = la.dits.at(-1); if (d) { ecrireBulle(e, ...d); if (neuf && !calme.matches) { e.classList.remove('saute'); void e.offsetWidth; e.classList.add('saute'); } } else { e.className = 'de-bulle vide'; e.children[0].textContent = ''; e.children[1].textContent = ''; }
    el.querySelector('.de-dits').innerHTML = la.dits.slice(0, -1).slice(el.clientHeight < 700 ? -4 : -5).map(([j, q, f]) => `<span class="${j ? 'moi' : 'autre'}">${q}<u>×</u>${face(f)}</span>`).join('');
  }
  async function annoncer(j, q, f, jeton) {
    if (jeton !== passage || !la) return; la.dits.push([j, q, f]); choix = null; ecrireDits(true); surligner(true); sonne(PAS, .55, null, j ? 1.1 : .9); if (!j) vibrer(12);
    if (sc && !j) { const g = gob[1], y = HG / 2 * g.s; await anime(260, h => { const u = frac(h, 260); g.y = y + Math.sin(PI * u) * g.s * .28; g.b = Math.sin(2 * PI * u) * .07; if (u >= 1) { g.y = y; g.b = 0; } }); } // son gobelet tressaute : c'est lui qui parle
    else await anime(120);
  }
  function crier(j, auto) {
    const c = el.querySelector('.de-cri'); c.textContent = auto ? 'On vérifie !' : 'Menteur !'; c.className = `de-cri ${j ? 'moi' : 'autre'}`; c.hidden = false; el.querySelector('.de-menteur').hidden = true; el.querySelector('.de-choix').hidden = true;
    sonne(CORPS, 1, null, .7); sonne(JETTE, .5, null, .7); Sons.jouer('contre'); vibrer([30, 30, 50]); etat('', '');
  }
  const phrase = e => `${e.compte ? `Il ${e.compte >= e.q ? 'y en avait' : 'n’y en avait que'} ${e.compte}` : 'Il n’y en avait aucun'} : ${e.compte >= e.q ? 'c’était vrai !' : e.j ? 'bien vu !' : 'c’était du bluff !'}`;
  /** Le moment de vérité : le cri, le gobelet se lève, on compte, et un dé s'en va. */
  async function reveler(e, jeton, deja) {
    if (jeton !== passage || !la) return; revele = true; presse = 1; choix = null; const ok = () => jeton === passage; if (!deja) crier(e.j, e.auto);
    const cri = el.querySelector('.de-cri'), cpt = el.querySelector('.de-compte'), ver = el.querySelector('.de-verdict'), g = gob[1], n = e.des[1].length;
    if (!la.dits.length) { la.dits = [[!e.j, e.q, e.f]]; ecrireDits(); } await anime(deja ? 360 : 620); if (!ok()) return;
    if (sc) {
      const k = g.s, y = HG / 2 * k; des[0].forEach((d, i) => { d.la = i < e.des[0].length; if (d.la) { const v = e.des[0][i]; if (d.v !== v) { d.v = v; d.q.copy(debout(v)); } Object.assign(d, maPlace(i)); } });
      des[1].forEach((d, i) => { d.la = i < n; if (!d.la) return; d.v = e.des[1][i]; Object.assign(d, { x: L.xl + [-1, -.35, .3, .95, .1][i] * k * .8, z: L.zl + [.1, -.75, .7, 0, 0][i] * k * .8, y: k / 2, s: k, gris: 0, or: 0 }); d.q.copy(debout(d.v, hasard(-.7, .7))); });
      cri.hidden = true; sonne(CORPS, .4, g.x, 1.2); const { x, z } = g; const leve = anime(460, h => { const u = frac(h, 460), w = doux(borne(u * 1.3 - .3, 0, 1)); g.x = mel(x, L.lui.x, w); g.z = mel(z, L.lui.z, w); g.y = y + k * 2 * Math.sin(PI * u) ** .8; g.b = -.4 * Math.sin(PI * u); if (u >= 1) { g.y = y; g.b = 0; } });
      await anime(190); if (!ok()) return; const l = des[1].slice(0, n); await voler(l, l.map((d, i) => ({ ...saPlace(i, n), q: debout(d.v) })), 260, { haut: .3, decale: 24 }); if (!ok()) return; await leve; if (!ok()) return;
      // on compte un par un : mes dés d'abord, puis les siens
      const tous = [...des[0].filter(d => d.la), ...l], bons = tous.filter(d => compte1(d.v, e.f)), autres = tous.filter(d => !bons.includes(d)), or0 = tous.map(d => d.or); const ms = borne(1500 / Math.max(1, bons.length), 170, 270); cpt.textContent = '0'; cpt.className = 'de-compte'; cpt.hidden = false;
      await anime(200, h => { const u = frac(h, 200); autres.forEach(d => { d.gris = u; }); tous.forEach((d, i) => { d.or = or0[i] * (1 - u); d.y = d.s / 2 + d.or * d.s * .1; }); }); if (!ok()) return;
      for (let i = 0; i < bons.length; i++) { const d = bons[i]; cpt.textContent = i + 1; cpt.classList.remove('saute'); void cpt.offsetWidth; cpt.classList.add('saute'); cpt.classList.toggle('assez', i + 1 >= e.q); sonne(PIECE, .7, d.x, .8 + .07 * i); vibrer(9); anime(300, h => { const u = frac(h, 300); d.y = d.s / 2 + d.s * .95 * 4 * u * (1 - u) + d.s * .1 * u; d.or = Math.min(1, u * 2); if (u >= 1) sonne(POSE, .28, d.x, 1.2); }); await anime(ms); if (!ok()) return; }
      await anime(170); if (!ok()) return;
    }
    cri.hidden = true; const perd = e.perd; ver.children[0].textContent = phrase(e); ver.children[1].textContent = perd ? 'Tu perds un dé' : `${S.autre} perd un dé`; ver.className = `de-verdict ${perd ? 'perd' : 'gagne'}`; ver.hidden = false; el.querySelector('.de-milieu').hidden = true; Sons.jouer(perd ? 'passe' : 'rejoue'); vibrer(perd ? 40 : [12, 40, 12]);
    await anime(520); if (!ok()) return;
    if (sc) { // le dé perdu saute hors de la table, et la pièce avec lui
      const k = perd ? 0 : 1, l = des[k].filter(d => d.la), d = l.filter(d => d.gris > .5).at(-1) ?? l.at(-1), c = k ? pieces[l.length - 1] : null, o = { ...d }, oc = { ...c }, sens = d.x > L.W / 2 ? 1 : -1, but = sens > 0 ? L.W + 50 : -50, ax = new T.Vector3(0, 0, -sens), q0 = d.q.clone(); sonne(POSE, .5, d.x, .9);
      await anime(560, h => { const u = frac(h, 560), b = Math.abs(Math.sin(PI * Math.min(1, u * 1.9))) * (u < .53 ? 1 : .45); d.x = mel(o.x, but, u * u * .35 + u * .65); d.z = o.z + 26 * u; d.y = o.y + b * d.s * 1.2; d.q.copy(q0).premultiply(sc.q0.setFromAxisAngle(ax, u * 9)); d.or = 0; if (c) { c.x = mel(oc.x, -40, u * u); c.y = oc.y + Math.sin(PI * u) * 22; c.a = u * 7; } if (u >= 1) { d.la = false; if (c) c.la = false; } }); if (!ok()) return; const i = des[k].indexOf(d); des[k].push(des[k].splice(i, 1)[0]);
    }
    await anime(e.g ? 300 : 560); if (!ok()) return;
    if (e.g && sc) { Sons.jouer(e.g === 'moi' ? 'strike' : 'passe'); const l = des[e.g === 'moi' ? 0 : 1].filter(d => d.la); await anime(700, h => l.forEach((d, i) => { const u = h === Infinity ? 1 : borne((h - i * 70) / 380, 0, 1); d.gris = 0; d.or = u; d.y = d.s / 2 + d.s * 1.3 * 4 * u * (1 - u); })); if (!ok()) return; }
    ver.hidden = !e.g; el.querySelector('.de-milieu').hidden = !!e.g; revele = false; presse = 1; cpt.hidden = true;
  }

  // --- L'état, le choix d'une annonce ---
  function etat(a, b) { const e = el.querySelector('.de-etat'); poserTexte(e.children[0], a); poserTexte(e.children[1], b); }
  const total = () => la.nb[0] + la.nb[1], mini = () => p.options.jokers ? 2 : 1;
  /** Le plus petit nombre permis pour cette face, ou 0 si elle ne peut plus être annoncée. */
  function plancher(f) { const d = la.dits.at(-1), q = !d ? 1 : f > d[2] ? d[1] : d[1] + 1; return q > total() ? 0 : q; }
  const peutJouer = () => !!p && !!la && !!choix && !remue && p.tour && !p.fini && !attente && !revele && la.donne === p.donne && !el.querySelector('.de-choix').hidden;
  function proposer() { let b = null; for (let f = mini(); f <= 6; f++) { const q = plancher(f); if (q && (!b || q < b.q)) b = { q, f }; } return b; }
  function ecrireChoix() {
    const c = choix; if (!c) return; el.querySelector('.de-faces').innerHTML = Array.from({ length: 7 - mini() }, (_, i) => i + mini()).map(f => `<button data-face="${f}" aria-pressed="${f === c.f}" aria-label="${NOM[f]}"${plancher(f) ? '' : ' disabled'}>${face(f)}</button>`).join('');
    const nb = el.querySelector('.de-nb'); nb.children[0].disabled = c.q <= plancher(c.f); nb.children[2].disabled = c.q >= total(); poserTexte(nb.children[1], `${c.q}`); el.querySelector('.de-dire').innerHTML = `Annoncer <span><i>${c.q}</i> × ${face(c.f)}</span>`;
  }
  function changer(q, f) { if (!choix || !peutJouer()) return; const b = plancher(f); if (!b) return; q = borne(q, b, total()); const autre = f !== choix.f; if (q === choix.q && !autre && choix.touche) return; choix = { q, f, touche: true }; ecrireChoix(); surligner(true); vibrer(VIBRE); sonne(CHOC, .16, null, 1.2); }
  function finir(q, son) {
    if (sc && (!la || la.id !== q.id || la.donne !== q.donne || la.mes.join() !== q.mes.join() || !!la.fini !== !!q.fini && !q.fini)) poserTout(q);
    la = copier(q); const moi = q.tour && !q.fini && !attente; if (!moi) choix = null; else if (!choix || choix.q < plancher(choix.f) || !plancher(choix.f)) choix = proposer();
    ecrireDits(); el.querySelector('.de-milieu').hidden = false; el.querySelector('.de-appel').hidden = true; el.querySelector('.de-choix').hidden = !moi; const m = el.querySelector('.de-menteur'), cache = !moi || !q.dits.length; if (m.hidden && !cache) m.pretA = performance.now() + 350; m.hidden = cache; el.querySelector('.de-milieu').classList.toggle('deux', !cache); if (moi) ecrireChoix();
    const n = total(), dl = `${n} dés en tout`, der = q.evts.at(-1); el.classList.toggle('tien', moi); if (!q.fini) el.querySelector('.de-verdict').hidden = true;
    etat(q.fini ? '' : moi ? 'À toi' : `${S.autre} réfléchit…`, q.fini ? '' : moi ? q.dits.length ? 'Monte, ou dis « Menteur ! »' : `Fais la première annonce` : dl);
    poserTexte(el.querySelector('.de-mes'), `Tes dés : ${q.mes.join(', ')}`); surligner(true); majFin(el, q); if (son && moi && sonnera) { Sons.jouer('tour'); vibrer(20); } sonnera = false; void der;
  }
  function maj(q) {
    if (!q || !el) return; const neuve = manche !== q.id, n = q.evts.at(-1)?.n ?? 0; sonnera = !!q.tour && (sonnera || !!p && !p.tour); p = q; majEntete(el, q, `${q.nb[1]} dé${q.nb[1] > 1 ? 's' : ''}`);
    if (neuve) {
      const avant = manche; manche = q.id; passage++; suite = Promise.resolve(); mienne = 0; crie = revele = false; presse = 1; prise = null; lacherMonde(); remue = null; for (const c of ['.de-cri', '.de-verdict', '.de-compte', '.de-appel']) el.querySelector(c).hidden = true;
      if (!avant || !sc) { vu = n; poserTout(q); ecrireDits(); return finir(q); }
      vu = n; majFin(el, q); el.querySelector('.de-choix').hidden = el.querySelector('.de-menteur').hidden = true; const jeton = passage; la.donne = 0; suite = suite.then(() => brasser(q, jeton)); // la revanche : on reprend tous ses dés
    }
    const jeton = passage; if (attente) { el.querySelector('.de-choix').hidden = el.querySelector('.de-menteur').hidden = true; el.querySelector('.de-milieu').classList.remove('deux'); return; }
    let neufs = q.evts.filter(e => e.n > vu && !(e.t === 'annonce' && e.n === mienne)); vu = n; mienne = 0; const der = neufs.findLastIndex(e => e.t === 'menteur'); if (der > 0 && neufs.slice(0, der).some(e => e.t === 'menteur')) neufs = neufs.slice(der); const deja = crie; crie = false;
    if (!neufs.some(e => e.t === 'menteur') && neufs.length > 3) neufs = []; // de retour après une absence : on montre la table telle qu'elle est
    for (const e of neufs) suite = suite.then(async () => { if (jeton !== passage) return; if (e.t === 'annonce') return annoncer(e.j, e.q, e.f, jeton); await reveler(e, jeton, deja && e.j); if (!e.g) await brasser(q, jeton); else la && (la.donne = q.donne, la.mes = [...q.mes], la.fini = q.fini); });
    suite = suite.then(() => { if (jeton === passage && p === q) finir(q, true); }).catch(err => { console.error(err); if (jeton === passage && p) { revele = false; poserTout(p); finir(p); } });
  }

  // --- Les gestes ---
  function envoyer(coup) {
    const jeton = passage, { t, q, f } = coup; choix = null; if (t === 'annonce') { mienne = vu + 1; suite = suite.then(() => annoncer(true, q, f, jeton)); } else { crie = true; crier(true); }
    jouer('des', coup, x => { x.tour = false; if (t === 'annonce') x.dits.push([true, q, f]); }); if (t === 'annonce') etat(`${S.autre} réfléchit…`, `${total()} dés en tout`);
  }
  function clic(e) {
    const b = e.target.closest('button'); if (!b || b.disabled || !peutJouer()) return;
    if (b.dataset.face) changer(choix.q, +b.dataset.face); else if (b.dataset.pas) changer(choix.q + +b.dataset.pas, choix.f); else if (b.classList.contains('de-dire')) envoyer({ t: 'annonce', q: choix.q, f: choix.f }); else if (b.classList.contains('de-menteur') && performance.now() > (b.pretA || 0)) envoyer({ t: 'menteur' });
  }
  function appui(e) {
    if (!sc || !p || e.target.closest('a, .reactions, .fin')) return; if (revele) { presse = 5; return; } const nb = e.target.closest('.de-nb');
    if (nb && choix && peutJouer()) { prise = { id: e.pointerId, nb: true, x: e.clientX, q: choix.q }; return; }
    if (remue && (remue.libre || !remue.t) && !prise) { prise = { id: e.pointerId, r: remue }; try { el.setPointerCapture(e.pointerId); } catch {} }
  }
  function bouge(e) {
    if (!prise && remue && e.buttons) appui(e); // le doigt était déjà posé quand le gobelet est arrivé
    const d = prise; if (!d || d.id !== e.pointerId) return;
    if (d.nb) { const k = Math.round((e.clientX - d.x) / 26); if (Math.abs(e.clientX - d.x) > 12) { d.tire = true; changer(d.q + k, choix?.f); } return; }
    const r = remue; if (!r || r !== d.r) return; const o = el.getBoundingClientRect(); r.tx = borne(e.clientX - o.left, L.gm * 1.2, L.W - L.gm * 1.2); r.tz = borne(e.clientY - o.top - L.gm * .7, L.zm - L.m, L.H - 70); // le gobelet vient sous le doigt, un peu plus haut
  }
  function leve(e) { const d = prise; if (!d || d.id !== e.pointerId) return; prise = null; if (!d.nb && remue === d.r && remue) remue.tenu = (remue.t || 0) + 60; }
  return { monter, maj, demonter, precharger, couleur: () => FOND, get essai() { return { sc, la, des, gob, L, choix, remue, revele, pieces, suite }; } };
})();
