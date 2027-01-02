'use strict';
// Dominos : 28 pièces d'ivoire sur une table. Chacune existe toute la donne et voyage de la pioche à une main, puis à la chaîne. La chaîne serpente, et la vue recule pour la garder entière à l'écran.
JEUX.domino = (() => {
  const H = 96, L = 48, E = .42, N = 28; // épaisseur, nombre de pièces
  const CLACS = ['dom-clac-1-f755e976.mp3', 'dom-clac-2-d1f2b1c2.mp3', 'dom-clac-3-bb4b70fd.mp3', 'dom-clac-4-64f1f0b4.mp3'], MELANGE = 'dom-melange-da4d3d90.mp3';
  const { borne, doux } = Plateau, rad = d => d * Math.PI / 180;
  let RANG = 5.5; // demi-largeur d'un rang, en largeurs de domino : plus l'écran est court, plus les rangs sont longs
  let el, zone, p, manche, vu, pieces = [], choix = null, sc = null, taille = '', jeton = 0, tire = null, glisse = false, dispo = null, derniere = 0, suite = Promise.resolve(), passage = 0, cadence = 130;
  const nomDom = d => `${d[0]} et ${d[1]}`, cle = d => d.join('-'), tri = d => d[0] > d[1] ? [d[1], d[0]] : d;
  const precharger = () => { Plateau.charger().catch(() => {}); Sons.preparer([...CLACS, MELANGE]); };
  const clac = (vol, vitesse = 1, x = 0) => Plateau.bruit(CLACS, vol, vitesse, sc ? (x - sc.W / 2) / sc.W : 0);

  function monter(e, partie) {
    el = e; el.classList.add('plat'); manche = null; p = null; choix = null; tire = null; taille = ''; pieces = []; suite = Promise.resolve(); passage++;
    const j = ++jeton;
    vu = partie.evts.at(-1)?.n ?? 0;
    el.innerHTML = `${entete()}<div class="marque"><div class="moi"><span>Toi</span><b></b></div><small></small><div class="autre"><b></b><span>${esc(S.autre)}</span></div></div><div class="zone"><p class="attend">On sort les dominos…</p><span class="tas" role="img" hidden></span></div><div class="etat"><div aria-live="polite"><b></b><small></small></div></div><p class="bulle autre"></p><p class="bulle moi"></p><p class="banniere"></p>${reactions()}${fin()}`;
    zone = el.querySelector('.zone');
    el.onclick = clic; zone.onpointerdown = appui; zone.onpointermove = bouge; zone.onpointerup = lache; zone.onpointercancel = () => reposer(); addEventListener('resize', redim); precharger();
    Plateau.charger().then(() => {
      if (j !== jeton) return;
      sc = Plateau.ouvrir(el, { pente: .36, jour: 2.6, ciel: .5 }); decor(); zone.querySelector('.attend').remove(); if (p) { manche = null; ranger(p); }
    }).catch(err => { if (j !== jeton) return; console.error(err); const t = zone.querySelector('.attend'); if (t) t.textContent = navigator.onLine ? 'Ce téléphone n’arrive pas à afficher la table.' : 'Pas de connexion. Reviens dans un instant.'; });
  }
  const redim = () => { if (p) ranger(p); };
  function demonter() { jeton++; passage++; clearTimeout(relance); pause = 0; removeEventListener('resize', redim); el.onclick = null; p = null; tire = null; if (sc) { sc.fermer(); sc = null; } }

  // --- Les pièces : une face d'ivoire aux points creusés, un rivet de laiton, un dos d'ébène ---
  const DOMINO_V = 'attribute vec4 aDom;varying vec4 vDom;varying vec3 vPl,vNl;varying vec3 b0,b1,b2;';
  const DOMINO_F = `varying vec4 vDom;varying vec3 vPl,vNl;varying vec3 b0,b1,b2;vec3 dNl;float dRu,dMe;
float gr(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float flou(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gr(i),gr(i+vec2(1,0)),f.x),mix(gr(i+vec2(0,1)),gr(i+vec2(1,1)),f.x),f.y);}
void creuser(vec2 c,inout vec3 col,float px){ // un point : une petite cuvette peinte
  float R=.108,d=length(c),m=smoothstep(R+px,R-px,d);if(d>R*1.35)return;
  float t=d/R;vec2 u=c/max(d,1e-4);float s=t<1.?.95*t:-.5*(1.-smoothstep(1.,1.3,t));dNl=normalize(vec3(u.x*-s,1.,u.y*-s));
  vec3 fond=vec3(.028,.014,.008)*(1.+1.2*t);col=mix(col,fond,m);col*=1.-.25*smoothstep(1.35,1.,t)*(1.-m);dRu=mix(dRu,.3,m);}
void demi(vec2 q,float n,inout vec3 col,float px){float e=.285;n=floor(n+.5);
  if(mod(n,2.)>.5)creuser(q,col,px);if(n>1.5){creuser(q+e,col,px);creuser(q-e,col,px);}
  if(n>3.5){creuser(q+vec2(e,-e),col,px);creuser(q+vec2(-e,e),col,px);}if(n>5.5){creuser(q+vec2(e,0.),col,px);creuser(q-vec2(e,0.),col,px);}}
void facer(inout vec3 col){
  dNl=vec3(0.);dRu=.3;dMe=0.;vec2 q=vPl.xz;float px=max(fwidth(q.x)+fwidth(q.y),1e-4)*.6;
  float veine=flou(vec2(q.x*9.+flou(q*3.)*2.,q.y*1.6)+vDom.xy*7.);col=vec3(.93,.84,.66)*(.94+.1*veine);
  float h=vPl.y/${E.toFixed(2)};
  if(h<-.1){col=mix(vec3(.05,.021,.01),vec3(.085,.036,.016),veine);dRu=.34;}
  float joint=smoothstep(.035,.0,abs(h+.1));if(vNl.y<.8)col*=1.-.75*joint;
  if(vNl.y>.9){
    float g=abs(q.y);if(abs(q.x)<.4&&g<.05){float t=g/.03;dNl=normalize(vec3(0.,1.,q.y>0.?-.8*smoothstep(1.5,.6,t)*smoothstep(0.,.25,t):.8*smoothstep(1.5,.6,t)*smoothstep(0.,.25,t)));col*=mix(.28,1.,smoothstep(.4,1.,t));}
    float r=length(q);if(r<.1){float m=smoothstep(.085+px,.085-px,r);dNl=normalize(mix(vec3(0.,1.,0.),vec3(q.x*9.,1.,q.y*9.),m));col=mix(col*.5,vec3(.83,.55,.16),m);dMe=m;dRu=mix(dRu,.25,m);}
    demi(q+vec2(0.,.5),vDom.x,col,px);demi(q-vec2(0.,.5),vDom.y,col,px);
  }else if(vNl.y<-.9){ // le dos : les deux ronds de Revanche, incrustés
    vec2 a=q-vec2(0.,-.17),b=q-vec2(0.,.17);float R=.27,da=length(a),db=length(b),ma=smoothstep(R+px,R-px,da),mb=smoothstep(R+px,R-px,db);
    vec3 o=vec3(.9,.082,.02),u=vec3(.035,.085,.62);col=mix(col,o,ma);col=mix(col,u,mb);col=mix(col,vec3(.9,.46,.04),ma*mb);
    float t=max(smoothstep(.02,0.,abs(da-R)),smoothstep(.02,0.,abs(db-R)));col*=1.-.55*t;vec2 cadre=abs(q)-vec2(.36,.85);float f=abs(max(cadre.x,cadre.y));col=mix(col,vec3(.55,.33,.1),smoothstep(.014+px,.014-px,f));dRu=.28;
  }
  col*=mix(vec3(1.),vec3(.56,.5,.42),vDom.z);}`;
  function matiere(x = {}) {
    const m = sc.mat('#fff', .3, 0, { envMapIntensity: .8, ...x });
    m.onBeforeCompile = s => {
      s.vertexShader = DOMINO_V + '\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDom=aDom;vPl=position;vNl=normal;mat3 dB=normalMatrix*mat3(instanceMatrix);b0=normalize(dB[0]);b1=normalize(dB[1]);b2=normalize(dB[2]);');
      s.fragmentShader = DOMINO_F + '\n' + s.fragmentShader.replace('#include <color_fragment>', 'facer(diffuseColor.rgb);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=dRu;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=dMe;')
        .replace('#include <normal_fragment_maps>', 'if(dNl.y>0.)normal=normalize(b0*dNl.x+b1*dNl.y+b2*dNl.z);');
    };
    m.customProgramCacheKey = () => 'domino'; return m;
  }
  function decor() {
    const T = sc.T, serie = (n, m) => { const g = new T.RoundedBoxGeometry(.965, E, 1.965, 4, .085), a = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('aDom', a); const o = new T.InstancedMesh(g, m, n); o.frustumCulled = false; o.instanceMatrix.setUsage(T.DynamicDrawUsage); o.dom = a; sc.scene.add(o); return o; };
    sc.jeu = serie(N, matiere()); sc.jeu.castShadow = sc.jeu.receiveShadow = true;
    sc.reves = serie(2, matiere({ transparent: true, opacity: .62, depthWrite: false })); sc.reves.count = 0; sc.reves.renderOrder = 2; // où le domino peut aller
    sc.m4 = new T.Matrix4(); sc.v1 = new T.Vector3(); sc.v2 = new T.Vector3(); sc.q0 = new T.Quaternion(); sc.e0 = new T.Euler();
    // la table : un placage couleur miel, d'un seul dessin, que la vue éloigne avec la chaîne
    sc.bois = sc.cuire(1024, 1024, `vec2 w=p*vec2(5.,7.);float k=floor(p.x*4.)+2.,b=abs(fract(p.x*4.)-.5);c=bois(vec3(w.x*.9+k*5.7,.4+k*.63,w.y*1.15+k*3.1),vec3(.90,.455,.072),vec3(.55,.20,.022),1.5);c*=.93+.13*h1(vec3(k,3.,1.));c*=mix(.45,1.,smoothstep(.5,.492,b));`, {}, { repete: true });
    sc.table = sc.pose(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), sc.mat('#fff', .42, 0, { map: sc.bois, envMapIntensity: .55 }), false);
    sc.noyer = sc.cuire(512, 128, 'c=bois(vec3(p.y*2.2,.3,p.x*9.),vec3(.155,.062,.022),vec3(.045,.016,.006),2.);');
    sc.chevalet = []; sc.vue = null;
    pieces = Array.from({ length: N }, (_, i) => ({ i, d: null, lieu: 'pioche', x: 0, y: 0, z: 0, q: new T.Quaternion(), s: 30, sombre: 0, but: null, va: null }));
  }

  /** Place la chaîne sur un quadrillage dont l'unité est la largeur d'un domino. r : angle, pour que la première moitié soit du bon côté. */
  function serpent(chaine, debut) {
    const r = Array(chaine.length), libres = {};
    const bras = (sens, ids) => {
      const a = chaine[debut], da = a[0] === a[1];
      let dir = sens, x = sens * (da ? .5 : 1), y = 0, h = da ? 1 : .5;
      for (const k of [...ids, null]) {
        const d = k === null ? null : chaine[k], dbl = d && d[0] === d[1], avant = sens > 0 ? 0 : 180; // on suit la chaîne, ou on la remonte
        if (dir * x + (dbl ? 1 : 2) > RANG + (dbl ? 1 : 0)) { // plus de place : le domino descend (ou monte), puis le rang repart dans l'autre sens
          const cx = x - dir * .5, lo = dbl ? 1 : 2, cy = y + sens * (h + lo / 2), c = { x: cx, y: cy, r: dbl ? 90 : 0 };
          if (k === null) { libres[sens > 0 ? 'd' : 'g'] = { ...c, v: true }; break; }
          r[k] = c;
          y += sens * (h + (dbl ? .5 : 1.5)); x = cx - dir * (dbl ? 1 : .5); dir = -dir; h = .5;
          continue;
        }
        const c = { x: x + dir * (dbl ? .5 : 1), y, r: dbl ? 0 : -90 + (dir > 0 ? 0 : 180) + avant };
        if (k === null) { libres[sens > 0 ? 'd' : 'g'] = { ...c, v: false }; break; }
        r[k] = c; x += dir * (dbl ? 1 : 2); h = dbl ? 1 : .5;
      }
    };
    if (!chaine.length) return { r, libres };
    r[debut] = { x: 0, y: 0, r: chaine[debut][0] === chaine[debut][1] ? 0 : -90 };
    bras(1, chaine.map((_, k) => k).slice(debut + 1)); bras(-1, chaine.map((_, k) => k).slice(0, debut).reverse());
    return { r, libres };
  }

  // --- Le rangement : où va chaque pièce ---
  const tourner = (r, pente = 0, dos = false) => { const T = sc.T; return new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), pente).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -rad(r))).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), dos ? Math.PI : 0)); };
  /** Toutes les mesures de l'écran pour cet état : la chaîne aussi grande que possible, ma main, celle de l'autre, la pioche. */
  function mesurer(q) {
    RANG = el.clientHeight < 700 ? 6.5 : el.clientHeight < 860 ? 5.5 : 4.5;
    const W = zone.clientWidth, Hz = zone.clientHeight, oy = zone.offsetTop, nb = q.main.length, rangs = nb > 7 ? 2 : 1, par = Math.ceil(nb / rangs), sm = rangs === 2 ? Math.min(.78, (W - 20) / par / 52) : Math.min(1, (W - 20) / Math.max(par, 7) / 51), hm = H * sm;
    const hautMain = Hz - rangs * (hm + 8) - 8, hautAutre = 56, { r, libres } = serpent(q.chaine, q.debut), tous = [...r, ...Object.values(libres)];
    const x0 = Math.min(0, ...tous.map(c => c.x)) - 1.1, x1 = Math.max(0, ...tous.map(c => c.x)) + 1.1, y0 = Math.min(0, ...tous.map(c => c.y)) - 1.1, y1 = Math.max(0, ...tous.map(c => c.y)) + 1.1;
    const u = Math.min((W - 12) / Math.max(9, x1 - x0), (hautMain - hautAutre - 24) / (y1 - y0), 42), cx = W / 2 - (x0 + x1) / 2 * u, cy = oy + (hautAutre + hautMain - 14) / 2 - (y0 + y1) / 2 * u;
    return { W, Hz, oy, nb, rangs, par, sm, hm, hautMain, r, libres, u, cx, cy };
  }
  const surTable = (m, c, d) => ({ x: m.cx + c.x * m.u, y: m.u * E / 2, z: m.cy + c.y * m.u, q: tourner(c.r + (d[0] > d[1] ? 180 : 0)), s: m.u });
  /** Pose d'un domino dont le centre doit être vu en (x, y) à l'écran. */
  const vise = (x, y, h, s, q) => { const [a, b, c] = sc.monde(x, y, h); return { x: a, y: b, z: c, s, q }; };
  const PENTE = .3;

  function ranger(q) {
    if (!sc) return;
    const t = `${el.clientWidth}x${el.clientHeight}`, neuf = manche !== `${q.id}-${q.donne}`, premier = manche === null, redim = t !== taille;
    if (redim) { taille = t; sc.taille(); }
    const m = dispo = mesurer(q), T = sc.T;
    if (neuf) {
      manche = `${q.id}-${q.donne}`; choix = null; tire = null;
      const distribue = !q.chaine.length && !q.fini && !q.pause && !calme.matches;
      pieces.forEach((e, i) => { const a = i * 2.4, d = Math.sqrt((i + .5) / N) * m.W * .36; Object.assign(e, { d: null, lieu: 'pioche', va: null, but: null, sombre: 0, neuf: !distribue }); Object.assign(e, { x: m.W / 2 + Math.cos(a) * d, y: 8 + i % 3 * 8, z: m.oy + (m.hautMain + 40) / 2 + Math.sin(a) * d * 1.15, s: 30, q: tourner(i * 77 % 360, 0, true) }); });
      if (distribue) { derniere = performance.now() + 420; if (!Sons.echantillon(MELANGE, { vol: .55 })) Sons.jouer('distribue'); } else derniere = 0;
    }
    const direct = premier && !(neuf && derniere > performance.now()) || redim && !neuf || calme.matches, libre = new Set(pieces), par = new Map(pieces.filter(e => e.d).map(e => [cle(e.d), e])), places = [];
    const prendre = (d, lieux) => { // la pièce qui porte ce domino, ou une pièce encore cachée au bon endroit
      let e = d && par.get(cle(d)); if (!e || !libre.has(e)) { const c = [...libre].filter(x => !x.d); e = null; for (const l of lieux) if (e = c.filter(x => x.lieu === l).at(l === 'autre' ? c.filter(x => x.lieu === l).length >> 1 : -1)) break; e ||= c[0] || [...libre][0]; }
      libre.delete(e); e.d = d; return e;
    };
    // la chaîne
    q.chaine.forEach((d, n) => { const e = prendre(tri(d), ['autre', 'pioche']), a = surTable(m, m.r[n], d), v = m.r[n ? n - 1 : 1]; places.push([e, 'chaine', a, 0, v && (n === 0 || n === q.chaine.length - 1) ? [m.r[n].x - v.x, m.r[n].y - v.y] : null]); });
    // ma main, sur son chevalet
    [...q.main].sort((a, b) => a.d[0] + a.d[1] - b.d[0] - b.d[1] || a.d[0] - b.d[0]).forEach((c, n) => {
      const rang = Math.floor(n / m.par), k = rang ? m.nb - m.par : m.par, i = n - rang * m.par - (k - 1) / 2, pas = Math.min(L * m.sm + 6, (m.W - 20) / m.par), leve = c.c && q.tour, x = m.W / 2 + i * pas, y = m.oy + m.hautMain + m.hm / 2 + rang * (m.hm + 8) - (leve ? 9 : 0) - (choix === cle(c.d) ? 9 : 0);
      const e = prendre(c.d, ['pioche']); e.c = c; e.ou = [x, y, L * m.sm, m.hm]; places.push([e, 'main', vise(x, y, 26 + (leve ? 9 : 0) + (choix === cle(c.d) ? 8 : 0), L * m.sm * .955, tourner(0, PENTE)), leve || !q.tour ? 0 : 1]);
    });
    // la main de l'autre : des dos, puis ses dominos à la fin de la donne
    const sien = Array.isArray(q.autre) ? q.autre : Array(q.autre).fill(null), tas = q.pioche ? Math.ceil(q.pioche / 4) : 0, large = m.W - 24 - (tas ? 38 + tas * 24 : 0), pa = Math.min(31, large / Math.max(1, sien.length));
    for (const [n, d] of sien.entries()) { const e = prendre(d, ['autre', 'pioche']); places.push([e, 'autre', vise(12 + large / 2 + (n - (sien.length - 1) / 2) * pa, m.oy + 24, 16, 21.5, tourner(0, d ? .2 : .42, !d)), 0]); }
    // la pioche, en petits tas
    [...libre].forEach((e, n) => { e.d = null; const k = Math.floor(n / 4); places.push([e, 'pioche', { ...vise(m.W - 22 - k * 24, m.oy + 31, 0, 21.5, tourner((n * 37 % 7) - 3, 0, true)), y: (n % 4 + .5) * 21.5 * E }, 0]); });

    compter(q.pioche, m.W - 14 - tas * 24);

    const avant = sc.vue, vue = { u: m.u, x: m.cx, y: m.cy }, now = performance.now(), bascule = avant && !direct && (Math.abs(avant.u - vue.u) > .1 || Math.abs(avant.x - vue.x) > .5 || Math.abs(avant.y - vue.y) > .5);
    if (neuf || direct || !avant) cadrer(vue); else if (bascule) sc.va = { de: { ...avant }, a: vue, t0: now, ms: 420 };
    let don = 0;
    for (const [e, lieu, a, sombre, bord] of places) {
      const de = e.lieu, pareil = e.but && de === lieu && Math.hypot(e.but.x - a.x, e.but.y - a.y, e.but.z - a.z) < .3 && Math.abs(e.but.s - a.s) < .05 && Math.abs(e.but.q.dot(a.q)) > .99999;
      e.lieu = lieu; e.noir = sombre;
      if (e === tire?.e && lieu === 'main') { e.but = a; continue; }
      if (pareil) continue;
      e.but = a;
      if (direct || e.neuf) { Object.assign(e, a, { q: a.q.clone(), va: null, sombre }); e.neuf = false; continue; }
      const v = { t0: now, ms: 400, de: { x: e.x, y: e.y, z: e.z, s: e.s, q: e.q.clone() }, arc: 0 };
      if (neuf) { v.t0 = derniere + (lieu === 'pioche' ? 0 : 60 + don++ * 62); v.ms = 380; v.arc = lieu === 'pioche' ? 10 : 60; v.son = lieu === 'pioche' ? 0 : .22; }
      else if (lieu === 'chaine' && de !== 'chaine') { v.ms = de === 'main' ? 430 : 620; v.arc = de === 'main' ? 34 : 80; v.bord = bord; v.pose = true; }
      else if (lieu === 'main' && de === 'pioche' || lieu === 'autre' && de === 'pioche') { v.t0 += don++ * cadence; v.ms = 460; v.arc = 70; v.son = .3; }
      else if (de !== lieu) v.arc = 40;
      e.va = v;
    }
    sc.anims.add(vivre); sc.reveiller();
    boutons(q, m); dessus(m); rever(q);
  }
  const cadrer = v => { // la table glisse et recule avec la chaîne
    sc.vue = { ...v }; const t = sc.bois, l = v.u * 15; t.repeat.set(sc.table.scale.x / l, sc.table.scale.z / l); t.offset.set((sc.table.position.x - sc.table.scale.x / 2 - v.x) / l + .37, -(sc.table.position.z + sc.table.scale.z / 2 - v.y) / l + .2);
  };
  /** Le chevalet de noyer, un par rang, et la table à la taille de l'écran. */
  function dessus(m) {
    const k = `${taille}/${m.rangs}/${m.hm.toFixed(1)}/${m.hautMain.toFixed(0)}`; if (k === sc.dessus) return; sc.dessus = k; const T = sc.T;
    sc.table.scale.set(sc.W * 1.3, 1, sc.H * 1.3); sc.table.position.set(sc.W / 2, 0, sc.H / 2); if (sc.vue) cadrer(sc.vue);
    sc.chevalet.forEach(o => { sc.scene.remove(o); o.geometry.dispose(); o.material.dispose(); }); sc.chevalet = [];
    for (let i = 0; i < m.rangs; i++) {
      const y = m.oy + m.hautMain + m.hm / 2 + i * (m.hm + 8), mt = { map: sc.noyer, envMapIntensity: .7 }, [x, , z] = sc.monde(m.W / 2, y + 3, 10);
      const dos = sc.pose(new T.RoundedBoxGeometry(m.W - 10, 12, m.hm * .98, 3, 4), sc.mat('#fff', .4, 0, mt)); dos.position.set(x, 11, z); dos.rotation.x = PENTE;
      const bas = sc.pose(new T.RoundedBoxGeometry(m.W - 10, 17, 9, 4, 4), sc.mat('#fff', .32, 0, mt)); bas.position.set(x, 8, z + m.hm * .5 + 2); sc.chevalet.push(dos, bas);
    }
  }
  /** Le nombre de dominos qui restent, à côté de la pioche. */
  function compter(n, x) { const t = zone.querySelector('.tas'); t.hidden = !n; poserTexte(t, String(n)); t.setAttribute('aria-label', `${n} à piocher`); t.style.right = `${zone.clientWidth - x}px`; }
  /** Des boutons transparents, posés exactement sur les dominos de ma main. */
  function boutons(q, m) {
    const vus = new Set(), d = q.evts.at(-1), neuve = q.tour && d?.t === 'pioche' && d.j && d.va ? cle(d.ds.at(-1)) : '';
    for (const e of pieces) if (e.lieu === 'main') {
      const k = cle(e.d); vus.add(k); let b = zone.querySelector(`.dom[data-d="${k}"]`);
      if (!b) { b = document.createElement('button'); b.dataset.d = k; b.setAttribute('aria-label', nomDom(e.d)); zone.append(b); }
      const [x, y, l, h] = e.ou, leve = e.c.c && q.tour; b.className = `dom main${leve ? ' jouable' : ''}${leve && k === neuve ? ' neuve' : ''}`; b.style.cssText = `left:${x - l / 2 - 3}px;top:${y - m.oy - h / 2 - 4}px;width:${l + 6}px;height:${h + 8}px`;
    }
    zone.querySelectorAll('.dom').forEach(b => { if (!vus.has(b.dataset.d)) b.remove(); });
  }

  // --- Le mouvement ---
  const passe = (a, b, k) => a + (b - a) * k;
  function vivre(t, dt) {
    let bouge = false;
    if (sc.va) { const v = sc.va, k = doux(borne((t - v.t0) / v.ms, 0, 1)); cadrer({ u: passe(v.de.u, v.a.u, k), x: passe(v.de.x, v.a.x, k), y: passe(v.de.y, v.a.y, k) }); if (k === 1) sc.va = null; else bouge = true; }
    for (const e of pieces) {
      const g = 1 - Math.exp(-dt / 70); if (Math.abs(e.sombre - e.noir) > .01) { e.sombre += (e.noir - e.sombre) * g; bouge = true; } else e.sombre = e.noir;
      if (e === tire?.e) { // tenu au bout du doigt : il suit avec un peu de poids
        const s = 1 - Math.exp(-dt / 34), c = vise(tire.x, tire.y - 26, 64, Math.max(40, L * dispo.sm), null), vx = (c.x - e.x) * s; e.x += vx; e.y += (c.y - e.y) * s; e.z += (c.z - e.z) * s; e.s += (c.s - e.s) * s;
        sc.e0.set(.12, 0, borne(-vx * .03, -.35, .35)); e.q.slerp(sc.q0.setFromEuler(sc.e0), s); bouge = true; continue;
      }
      const v = e.va; if (!v) continue; bouge = true; const a = e.but, k = borne((t - v.t0) / v.ms, 0, 1); if (!k) continue;
      if (v.pose) { // il arrive en volant, se pose tout près, puis glisse contre le bout de la chaîne
        const C = .74, l = v.bord ? Math.hypot(...v.bord) : 1, ex = v.bord ? v.bord[0] / l * a.s * .62 : 0, ez = v.bord ? v.bord[1] / l * a.s * .62 : 0, u = doux(Math.min(1, k / C)), w = Math.max(0, (k - C) / (1 - C)), r = 1 - w * w;
        e.x = passe(v.de.x, a.x + ex, u) - ex * (1 - r); e.z = passe(v.de.z, a.z + ez, u) - ez * (1 - r); e.y = passe(v.de.y, a.y, u) + v.arc * 4 * u * (1 - u); e.s = passe(v.de.s, a.s, u); e.q.slerpQuaternions(v.de.q, a.q, doux(Math.min(1, k / C * 1.15)));
        if (u === 1 && !v.touche) { v.touche = 1; clac(.3, 1.1, e.x); }
      } else { const u = doux(k); e.x = passe(v.de.x, a.x, u); e.z = passe(v.de.z, a.z, u); e.y = passe(v.de.y, a.y, u) + v.arc * 4 * u * (1 - u); e.s = passe(v.de.s, a.s, u); e.q.slerpQuaternions(v.de.q, a.q, u); }
      if (k === 1) { e.va = null; e.x = a.x; e.y = a.y; e.z = a.z; e.s = a.s; e.q.copy(a.q); if (v.son) clac(v.son, 1.12, e.x); if (v.pose) heurter(e, v.bord, t); }
    }
    for (const c of sc.chocs ?? []) { const k = (t - c.t0) / 190; if (k >= 1) { sc.chocs.delete(c); } else bouge = true; }
    placer(t); if (!bouge) sc.anims.delete(vivre);
  }
  /** Le choc se sent : la chaîne recule d'un rien, puis revient. */
  function heurter(e, bord, t) {
    clac(.95, .96, e.x); vibrer(14); if (!bord || calme.matches) return; const l = Math.hypot(...bord);
    (sc.chocs ??= new Set()).add({ e, x: -bord[0] / l, z: -bord[1] / l, t0: t });
  }
  function placer(t) {
    for (const e of pieces) {
      let x = e.x, z = e.z; if (e.lieu === 'chaine') for (const c of sc.chocs ?? []) { const k = borne((t - c.t0) / 190, 0, 1), d = Math.hypot(e.x - c.e.x, e.z - c.e.z) / e.s, f = Math.sin(k * 9) * (1 - k) ** 2 * 2.6 * Math.exp(-d / 3); x += c.x * f; z += c.z * f; }
      sc.jeu.setMatrixAt(e.i, sc.m4.compose(sc.v1.set(x, e.y, z), e.q, sc.v2.setScalar(e.s))); sc.jeu.dom.setXYZW(e.i, e.d ? e.d[0] : 0, e.d ? e.d[1] : 0, e.sombre, 0);
    }
    sc.jeu.instanceMatrix.needsUpdate = sc.jeu.dom.needsUpdate = true; sc.ombrer();
  }

  /** Montre où le domino choisi peut aller : une pièce en transparence, et un cadre à toucher. */
  function rever(q) {
    zone.querySelectorAll('.bout').forEach(b => b.remove()); sc.reves.count = 0; const c = choix && q.main.find(x => cle(x.d) === choix), m = dispo; if (!c || !q.tour) return;
    sc.bouts = [...c.c].map((cote, n) => {
      const [a, b] = c.d, ch = q.chaine, d = !ch.length ? [a, b] : cote === 'g' ? (b === ch[0][0] ? [a, b] : [b, a]) : a === ch.at(-1)[1] ? [a, b] : [b, a];
      const s = serpent(cote === 'g' ? [d, ...ch] : [...ch, d], q.debut + (cote === 'g' && ch.length ? 1 : 0)).r[cote === 'g' ? 0 : ch.length], o = surTable(m, s, d), debout = Math.abs(Math.round(s.r / 90)) % 2 === 0, [w, h] = debout ? [m.u, 2 * m.u] : [2 * m.u, m.u];
      sc.reves.setMatrixAt(n, sc.m4.compose(sc.v1.set(o.x, o.y, o.z), o.q, sc.v2.setScalar(o.s))); sc.reves.dom.setXYZW(n, Math.min(a, b), Math.max(a, b), 0, 0);
      const e = document.createElement('button'), [x, y] = sc.ecran(o.x, m.u * E, o.z); e.className = 'bout'; e.dataset.cote = cote; e.setAttribute('aria-label', cote === 'g' ? 'Poser à ce bout-ci' : 'Poser à l’autre bout');
      e.style.cssText = `width:${w + 8}px;height:${h + 8}px;left:${x - w / 2 - 4}px;top:${y - m.oy - h / 2 - 4}px`; zone.append(e); return { cote, x, y, e };
    });
    sc.reves.count = sc.bouts.length; sc.reves.instanceMatrix.needsUpdate = sc.reves.dom.needsUpdate = true; sc.reveiller();
  }

  // --- Prendre un domino et le glisser jusqu'à la chaîne ---
  const ici = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function appui(ev) {
    glisse = false; if (tire && tire.id !== ev.pointerId) reposer(); // un doigt levé hors de l'écran
    const b = ev.target.closest('.dom.jouable'); if (!b || !p?.tour || attente || tire || ev.button || !sc) return;
    const e = pieces.find(x => x.lieu === 'main' && cle(x.d) === b.dataset.d); if (!e?.c?.c) return;
    const [x, y] = ici(ev); tire = { id: ev.pointerId, prise: e, x0: x, y0: y, x, y, b };
  }
  function bouge(ev) {
    if (ev.pointerId !== tire?.id) return; [tire.x, tire.y] = ici(ev);
    if (!tire.e && Math.hypot(tire.x - tire.x0, tire.y - tire.y0) > 9) { try { tire.b.setPointerCapture(ev.pointerId); } catch {} tire.e = tire.prise; tire.e.va = null; glisse = true; vibrer(8); choix = cle(tire.e.d); rever(p); sc.anims.add(vivre); sc.reveiller(); conseiller(); }
    if (tire.e) { const c = proche(); sc.bouts.forEach(b => b.e.classList.toggle('vise', b === c)); }
  }
  const proche = () => { const y = tire.y - 26, l = sc.bouts.map(b => [Math.hypot(b.x - tire.x, b.y - y), b]).sort((a, b) => a[0] - b[0]); return l[0] && (l[0][0] < 75 || l.length === 1 && y < dispo.oy + dispo.hautMain - 30) ? l[0][1] : null; };
  function lache(ev) {
    if (ev.pointerId !== tire?.id) return; const { e } = tire; if (!e) { tire = null; return; }
    setTimeout(() => { glisse = false; }, 50);
    const c = p?.tour && !attente && proche(); if (!c) return reposer(); tire = null; e.but = null; poser(e.c, c.cote);
  }
  function reposer() { const e = tire?.e; tire = null; if (!e) return; choix = null; e.but = null; if (p) { ranger(p); conseiller(); } }

  const pts = n => `${n} point${n > 1 ? 's' : ''}`;
  function conseil(q) {
    const d = q.evts.at(-1), nom = S.autre;
    if (q.fini) return q.restes ? `${pts(q.restes[0])} en main contre ${q.restes[1]}` : '';
    if (q.pause) return q.pause.g === 'nul' ? `Égalité, ${pts(q.restes[0])} partout. La suite arrive…` : `${q.pause.g === 'moi' ? 'Tu marques' : `${nom} marque`} ${pts(q.pause.pts)}. La suite arrive…`;
    if (!q.tour) return !S.present ? 'Hors ligne, la partie attend' : d?.t === 'pioche' && !d.j && d.va ? `A pioché ${nb(d.nb)}` : 'Joue en ce moment';
    if (choix) return q.main.find(m => cle(m.d) === choix)?.c.length > 1 ? 'Choisis un des deux bouts' : q.chaine.length ? 'Pose-le au bout de la chaîne' : 'Pose-le sur la table';
    if (d?.t === 'pioche' && d.j && d.va) return 'Pose ton nouveau domino';
    if (d?.t === 'passe' && !d.j || d?.t === 'pioche' && !d.j) return `${nom} passe, à toi`;
    return q.chaine.length ? 'Pose un domino levé' : 'Pose le premier domino';
  }

  const nb = n => `${n} domino${n > 1 ? 's' : ''}`;
  const conseiller = () => poserTexte(el.querySelector('.etat small'), conseil(p));
  /** Les coups s'enchaînent dans l'ordre : le domino posé, puis ce que chacun pioche tout seul, et seulement alors la main à celui qui peut jouer. */
  function maj(q) {
    if (!q || !el) return;
    const n = q.evts.at(-1)?.n ?? 0;
    if (!p || p.id !== q.id) { passage++; suite = Promise.resolve(); vu = n; return montrer(q); }
    const j = passage, neufs = q.evts.filter(e => e.n > vu), trou = neufs.length && neufs[0].n > vu + 1;
    vu = Math.max(vu, n);
    suite = suite.then(async () => { if (j !== passage) return; if (neufs.length && !trou && !document.hidden) await derouler(q, neufs, j); if (j === passage) montrer(q); }).catch(e => { console.error(e); if (j === passage) montrer(q); });
  }
  const attendre = ms => new Promise(f => setTimeout(f, ms));
  /** Retrouve la table après chaque évènement, en remontant le temps depuis l'état reçu. */
  function etapes(q, evts) {
    const neuve = evts.some(e => e.t === 'donne'), l = [];
    let t = { ...q, main: q.main.map(m => ({ ...m, c: '' })), autre: Array.isArray(q.autre) ? q.autre.length : q.autre, tour: false, pause: null, fini: null, restes: null, points: neuve ? q.points : p.points, score: p.score };
    for (const e of [...evts].reverse()) {
      l.unshift([e, { ...t, evts: [e] }]);
      if (e.t === 'donne') break; // avant, c'était une autre donne
      if (e.t === 'pioche') { if (e.j && !e.ds) return null; t = { ...t, pioche: t.pioche + e.nb, ...(e.j ? { main: t.main.filter(m => !e.ds.some(d => cle(d) === cle(m.d))) } : { autre: t.autre - e.nb }) }; }
      if (e.t === 'pose') { if (!e.c) return null; const g = e.c === 'g' && t.chaine.length > 1; t = { ...t, chaine: g ? t.chaine.slice(1) : t.chaine.slice(0, -1), debut: t.debut - (g ? 1 : 0), ...(e.j ? { main: [...t.main, { d: e.d, c: '' }] } : { autre: t.autre + 1 }) }; }
    }
    return l;
  }
  async function derouler(q, evts, j) {
    const l = etapes(q, evts); if (!l) return;
    const vite = l.length > 4 ? .6 : 1, titre = (e, t) => { poserTexte(el.querySelector('.etat b'), e.j ? 'À toi' : S.autre); poserTexte(el.querySelector('.etat small'), t); };
    for (const [e, t] of l) {
      const deja = p.chaine.length === t.chaine.length;
      if (e.t === 'pioche') { // un temps pour comprendre, puis les dominos viennent un par un
        titre(e, e.j ? 'Rien à poser, tu pioches' : 'Rien à poser, pioche'); if (e.j) banniere('Rien à poser, tu pioches');
        await attendre((e.j ? 750 : 500) * vite); if (j !== passage) return;
        cadence = Math.min(150, 1000 / e.nb); choix = null; tire = null; p = t; ranger(t); tete(t); if (e.j) vibrer(10);
        await attendre((calme.matches ? 250 : e.nb * cadence + 420) + (e.j ? 200 : 0)); cadence = 130; if (j !== passage) return;
        if (!e.va) { titre(e, e.j ? 'Toujours rien, tu passes' : 'Toujours rien, passe'); await attendre(800 * vite); if (j !== passage) return; }
        continue;
      }
      choix = null; tire = null; p = t; ranger(t); tete(t);
      if (e.t === 'pose') await attendre(deja || calme.matches ? 420 : 680);
      if (e.t === 'donne') banniere(`Donne ${q.donne}`);
      if (e.t === 'passe') { titre(e, e.j ? 'Rien à poser, pioche vide' : 'Ne peut pas jouer'); banniere(e.j ? 'Tu passes' : `${S.autre} passe`); Sons.jouer('passe'); await attendre(1000 * vite); }
      if (e.t === 'bloque') { banniere('Jeu bloqué'); Sons.jouer('passe'); await attendre(1000); }
      if (j !== passage) return;
    }
  }
  const tete = q => majEntete(el, q, nb(Array.isArray(q.autre) ? q.autre.length : q.autre));
  function montrer(q) {
    const tourne = p && !p.tour && q.tour;
    if (!q.tour || choix && !q.main.some(m => cle(m.d) === choix)) choix = null;
    if (tire && !q.tour) tire = null;
    el.querySelector('.marque').hidden = !q.options.points; // avant de mesurer la table
    p = q; ranger(q); tete(q);
    const t = el.querySelector('.etat');
    poserTexte(t.querySelector('b'), q.fini ? 'Partie finie' : q.pause ? (q.pause.g === 'moi' ? 'Gagné !' : q.pause.g === 'nul' ? 'Donne nulle' : 'Perdu…') : q.tour ? 'À toi' : S.autre);
    poserTexte(t.querySelector('small'), conseil(q));
    if (tourne && !document.hidden) { vibrer(20); Sons.jouer('tour'); }
    const s = el.querySelector('.marque'), but = q.options.points || 0;
    if (but) { [s.querySelector('.moi b'), s.querySelector('.autre b')].forEach((x, k) => { if (x.textContent && x.textContent !== String(q.points[k])) x.animate([{ scale: 1.5 }, { scale: 1 }], 450); poserTexte(x, String(q.points[k])); }); poserTexte(s.querySelector('small'), `en ${but} points`); }
    if (q.pause && pause !== q.donne) { pause = q.donne; enchainer(q); Sons.jouer(q.pause.g === 'moi' ? 'rejoue' : 'passe'); vibrer(30); }
    if (!q.pause) { pause = 0; clearTimeout(relance); }
    majFin(el, q);
  }

  let pause = 0, relance = 0;
  /** La donne suivante part toute seule, le temps de regarder la table. Le premier téléphone qui la demande suffit. */
  function enchainer(q, ms = 4000) {
    clearTimeout(relance);
    relance = setTimeout(() => {
      if (!p?.pause || p.id !== q.id || p.donne !== q.donne) return;
      if (attente) return enchainer(q, 500);
      jouer('domino', { t: 'donne', k: q.donne }); enchainer(q, 3000);
    }, ms);
  }
  function poser(m, c) {
    choix = null;
    jouer('domino', { t: 'pose', d: m.d, c }, q => {
      const [a, b] = m.d, ch = q.chaine;
      q.main = q.main.filter(x => cle(x.d) !== cle(m.d)).map(x => ({ ...x, c: '' }));
      if (!ch.length) ch.push([a, b]); else if (c === 'g') { ch.unshift(b === ch[0][0] ? [a, b] : [b, a]); q.debut++; } else ch.push(a === ch.at(-1)[1] ? [a, b] : [b, a]);
      q.tour = false;
    });
  }
  function clic(ev) {
    const b = ev.target.closest('button'); if (!b || !p || attente || glisse) return;
    if (!p.tour) return;
    if (b.dataset.cote) { const m = p.main.find(x => cle(x.d) === choix); return m && poser(m, b.dataset.cote); }
    if (!b.classList.contains('main')) return;
    const m = p.main.find(x => cle(x.d) === b.dataset.d); if (!m) return;
    if (!m.c) { vibrer(10); Sons.jouer('refus'); return; }
    if (m.c.length === 1) return poser(m, m.c);
    choix = choix === cle(m.d) ? null : cle(m.d); ranger(p); conseiller();
  }
  return { monter, maj, demonter, precharger, couleur: () => '#f5b53d', serpent };
})();
