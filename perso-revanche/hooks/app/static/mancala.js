'use strict';
// Mancala : les 48 billes existent toute la manche. Un coup est un trajet, joué sur les deux téléphones ; les billes tombent et s'empilent pour de bon, mais seul le serveur compte.
JEUX.mancala = (() => {
  const PAS = 210, HAUT = 74, G = 2900; // temps entre deux billes, hauteur de la main, pesanteur
  const VERRE = ['bille-verre-1-bba9cf02.mp3', 'bille-verre-2-65b7b483.mp3', 'bille-verre-3-b2a5843c.mp3', 'bille-verre-4-2df54a38.mp3', 'bille-verre-5-e8bde376.mp3'], BOIS = ['bille-bois-1-d0c8c2e8.mp3', 'bille-bois-2-b1a58c7b.mp3', 'bille-bois-3-47726889.mp3'];
  const { borne, doux } = Plateau;
  let EP = 24, el, zone, p, manche, vu, trous, geo, suite, taille, R = 12, sc = null, passage = 0, libres = false, creux = [];
  const pause = ms => new Promise(f => setTimeout(f, calme.matches ? 0 : ms));
  const precharger = () => { Plateau.charger().catch(() => {}); Sons.preparer([...VERRE, ...BOIS]); };

  function monter(e, partie) {
    el = e; el.classList.add('plat'); manche = null; taille = ''; p = null; suite = Promise.resolve(); trous = Array.from({ length: 14 }, () => []); creux = [];
    const jeton = ++passage;
    vu = partie.evts.at(-1)?.n ?? 0;
    el.innerHTML = `${entete()}<div class="zone"><p class="attend">On sort la planche…</p></div><div class="etat"><div aria-live="polite"><b></b><small></small></div></div><p class="bulle autre"></p><p class="bulle moi"></p><p class="banniere"></p>${reactions()}${fin()}`;
    zone = el.querySelector('.zone');
    el.onclick = clic; addEventListener('resize', redim); precharger();
    Plateau.charger().then(() => {
      if (jeton !== passage) return;
      sc = Plateau.ouvrir(el, { pente: .26, jour: 2.7, ciel: .5 }); decor(); zone.querySelector('.attend')?.remove(); if (p) { taille = ''; passage++; poserTout(p); finir(p); }
    }).catch(err => { if (jeton !== passage) return; console.error(err); const t = zone.querySelector('.attend'); if (t) t.textContent = navigator.onLine ? 'Ce téléphone n’arrive pas à afficher la planche.' : 'Pas de connexion. Reviens dans un instant.'; });
  }
  const redim = () => { if (p && `${el.clientWidth}x${el.clientHeight}` !== taille) { passage++; suite = Promise.resolve(); poserTout(p); finir(p); } };
  function demonter() { passage++; removeEventListener('resize', redim); el.onclick = null; p = null; if (sc) { sc.fermer(); sc = null; } }

  // --- La planche. On tourne dans le sens antihoraire : mes trous montent à droite vers mon grenier, en haut. Ceux de l'autre descendent à gauche vers le sien. ---
  function dessiner() {
    const W = zone.clientWidth, H = zone.clientHeight, oy = zone.offsetTop, M = 10, g = Math.min(88, H * .142), c = 64, l = (W - 2 * M - 20 - c) / 2, h = (H - 12 - 2 * g - 22) / 6;
    const gx = M + 12 + (W - 2 * M - 80) / 2;
    geo = Array.from({ length: 14 }, (_, k) => k === 13 ? { x: gx, z: oy + H - 16 - g / 2, l: W - 2 * M - 80, h: g - 6 } : k === 6 ? { x: gx, z: oy + 8 + g / 2, l: W - 2 * M - 80, h: g - 6 }
      : k < 6 ? { x: W - M - 10 - l / 2, z: oy + 15 + g + h * (5 - k + .5), l, h: h - 7 } : { x: M + 10 + l / 2, z: oy + 15 + g + h * (k - 7 + .5), l, h: h - 7 });
    geo.planche = { x: W / 2, z: oy + H / 2 - 2, l: W - 2 * M, h: H - 6, r: Math.min(44, g * .5 + 8) };
    R = borne(Math.min(geo[0].h * .285, geo[0].l * .1), 9, 19);
    for (const t of geo) { const a = t.h / 2; t.a = a; t.L = t.l / 2 - a; t.P = borne(a * 1.02, R * 1.5, R * 2.15); // P : profondeur
      t.sol = Array.from({ length: 49 }, (_, i) => { const e = a * i / 48; let y = -1e9; for (let j = -24; j <= 24; j++) { const d = R * j / 24; y = Math.max(y, fond(t, Math.abs(e + d)) + Math.sqrt(R * R - d * d)); } return y; }); } // où peut descendre le centre d'une bille
    EP = Math.max(...geo.map(t => t.P)) + 7; // épaisseur de la planche
    zone.querySelectorAll('.trou,.compte').forEach(x => x.remove());
    zone.insertAdjacentHTML('beforeend', geo.map((r, k) => `<${k < 6 ? 'button' : 'div'} class="trou" data-trou="${k}" style="left:${r.x - r.l / 2 - 5}px;top:${r.z - oy - r.h / 2 - 3}px;width:${r.l + 10}px;height:${r.h + 6}px;border-radius:${r.h / 2}px"></${k < 6 ? 'button' : 'div'}>`).join('')
      + geo.map((r, k) => `<span class="compte${k % 7 === 6 ? ' gr' : ''}" style="left:${k % 7 === 6 ? W - M - 39 : W / 2 + (k < 6 ? 14.5 : -14.5)}px;top:${r.z - oy}px"${k % 7 === 6 ? ` data-nom="${k === 6 ? 'Toi' : esc(S.autre)}"` : ''}></span>`).join(''));
  }
  /** Le profil d'un creux, à e du milieu : un fond rond, une paroi, et un bord adouci. */
  function fond(t, e) { const y = -t.P + t.P * (e / t.a) ** 2.7, k = 5, h = Math.max(k - Math.abs(y), 0) / k; return Math.min(0, y) - h * h * k * .25; }
  const axe = (t, x, z) => { const dx = Math.max(Math.abs(x - t.x) - t.L, 0) * Math.sign(x - t.x), dz = z - t.z; return [Math.hypot(dx, dz), dx, dz]; };
  function relief(x, z) { let y = 0; for (const t of geo) { const e = axe(t, x, z)[0]; if (e < t.a + 6) y = Math.min(y, fond(t, e)); } return y; }

  function decor() {
    const T = sc.T;
    sc.laiton = sc.mat('#d9a441', .28, 1, { envMapIntensity: 1.5 }); sc.actif = sc.mat('#e8a400', .4, .3, { emissive: '#ffb300', emissiveIntensity: .42, envMapIntensity: .4 });
    const n = 48; billes = Array.from({ length: n }, (_, i) => ({ i, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, px: 0, py: 0, pz: 0, q: new T.Quaternion().setFromEuler(new T.Euler(i * 2.3, i * 1.7, i * .9)), vol: null, k: 0 }));
    const sphere = new T.SphereGeometry(1, 30, 20), genre = new Float32Array(n * 2); for (let i = 0; i < n; i++) { genre[i * 2] = (i * 5 + (i >> 2)) % 6; genre[i * 2 + 1] = (i * 7 + (i >> 3)) % 5; }
    sphere.setAttribute('aGenre', new T.InstancedBufferAttribute(genre, 2));
    sc.verre = new T.InstancedMesh(sphere, new T.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, uniforms: { uLum: { value: new T.Vector3(...Plateau.LUM).normalize() } } }), n);
    const plan = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); plan.setAttribute('aGenre', sphere.getAttribute('aGenre'));
    sc.ombre = new T.InstancedMesh(plan, new T.ShaderMaterial({ vertexShader: OMBRE_V, fragmentShader: OMBRE_F, transparent: true, depthWrite: false, depthTest: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }), n);
    for (const m of [sc.verre, sc.ombre]) { m.frustumCulled = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage); sc.scene.add(m); }
    sc.ombre.renderOrder = 1; sc.verre.renderOrder = 2; sc.verre.castShadow = true;
    sc.m4 = new T.Matrix4(); sc.v1 = new T.Vector3(); sc.v2 = new T.Vector3(); sc.q1 = new T.Quaternion(); sc.accu = 0; sc.objets = []; sc.bagues = [];
  }
  let billes = [];

  function batir() { // la planche, refaite quand l'écran change
    const T = sc.T, { x: X, z: Z, l, h, r } = geo.planche;
    sc.objets.forEach(o => { sc.scene.remove(o); o.geometry.dispose(); if (o.material !== sc.laiton) o.material.dispose(); }); sc.textures?.forEach(sc.jeter); sc.objets = [];
    sc.taille();
    const pas = 3.6, nx = Math.ceil(l / pas), nz = Math.ceil(h / pas), pos = new Float32Array((nx + 1) * (nz + 1) * 3), nor = new Float32Array(pos.length), uv = new Float32Array((nx + 1) * (nz + 1) * 2), idx = new Uint32Array(nx * nz * 6);
    for (let j = 0, a = 0, b = 0, c = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, a += 3, b += 2) {
      const x = X - l / 2 + l * i / nx, z = Z - h / 2 + h * j / nz, y = relief(x, z), dx = relief(x + .8, z) - relief(x - .8, z), dz = relief(x, z + .8) - relief(x, z - .8), n = Math.hypot(dx, 1.6, dz);
      pos[a] = x; pos[a + 1] = y; pos[a + 2] = z; nor[a] = -dx / n; nor[a + 1] = 1.6 / n; nor[a + 2] = -dz / n; uv[b] = i / nx; uv[b + 1] = 1 - j / nz;
      if (i < nx && j < nz) { const q = j * (nx + 1) + i; idx.set([q, q + nx + 1, q + 1, q + 1, q + nx + 1, q + nx + 2], c); c += 6; }
    }
    const dessus = new T.BufferGeometry(); for (const [n, t, k] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]]) dessus.setAttribute(n, new T.BufferAttribute(t, k)); dessus.setIndex(new T.BufferAttribute(idx, 1));
    // le bois est peint dans la masse : au fond des trous, on voit les cernes plus profonds, et un peu d'ombre
    const U = { uT: { value: geo.map(t => new T.Vector4(t.x - X, t.z - Z, t.L, t.a)) }, uP: { value: geo.map(t => t.P) }, uL: { value: new T.Vector2(l, h) },
      decl: { value: `uniform vec4 uT[14];uniform float uP[14];uniform vec2 uL;` } };
    const grain = sc.cuire(1024, 2048, `vec2 w=(p-.5)*uL;float y=0.,f=0.;for(int i=0;i<14;i++){vec2 d=w-uT[i].xy;d.x=max(abs(d.x)-uT[i].z,0.);float e=length(d)/uT[i].w;if(e<1.){float t=-uP[i]*(1.-pow(e,2.7));y=min(y,t);f=max(f,smoothstep(0.,1.,-t/uP[i]));}}
      c=bois(vec3(w.x,y*1.4,w.y)/62.,vec3(.50,.205,.066),vec3(.15,.042,.012),2.6);c*=mix(1.,.36,f);`, U);
    // et ses pentes, calculées au pixel près pour des bords bien nets
    const pentes = sc.cuire(1024, 2048, `vec2 w=(p-.5)*uL,g=vec2(0.);float bas=0.;for(int i=0;i<14;i++){vec2 d=w-uT[i].xy;d.x=sign(d.x)*max(abs(d.x)-uT[i].z,0.);float e=length(d),a=uT[i].w;if(e<a+6.&&e>0.){float y=uP[i]*(pow(e/a,2.7)-1.);if(y<bas+6.){bas=min(bas,y);float q=uP[i]*2.7/a*pow(e/a,1.7)*(1.-smoothstep(-5.,5.,y));g=d/e*q;}}}
      c=normalize(vec3(-g.x,1.,-g.y))*.5+.5;`, U, { couleur: false });
    const mb = sc.mat('#fff', .43, 0, { map: grain, normalMap: pentes, normalMapType: T.ObjectSpaceNormalMap, envMapIntensity: .55 }), coin = `vec2 dq=abs(vWp-vec2(${X.toFixed(2)},${Z.toFixed(2)}))-vec2(${(l / 2 - r).toFixed(2)},${(h / 2 - r).toFixed(2)});if(length(max(dq,0.))+min(max(dq.x,dq.y),0.)>${(r - 5.9).toFixed(2)})discard;`;
    mb.onBeforeCompile = s => { s.vertexShader = 'varying vec2 vWp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=position.xz;'); s.fragmentShader = 'varying vec2 vWp;\n' + s.fragmentShader.replace('#include <map_fragment>', coin + '\n#include <map_fragment>'); };
    mb.customProgramCacheKey = () => coin; const planche = sc.pose(dessus, mb, false);
    const bord = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; bord.push([-7 + Math.sin(a) * 7, -7 + Math.cos(a) * 7]); } bord.push([-1.5, -EP]);
    const tour = Plateau.ruban(Plateau.arrondi(l, h, r, 18), bord); { const q = tour.attributes.position, u = new Float32Array(q.count * 2); for (let i = 0; i < q.count; i++) { u[i * 2] = q.getX(i) / l + .5; u[i * 2 + 1] = .5 - q.getZ(i) / h; } tour.setAttribute('uv', new T.BufferAttribute(u, 2)); }
    const cote = sc.pose(tour.translate(X, 0, Z), sc.mat('#fff', .36, 0, { map: grain, side: T.DoubleSide, envMapIntensity: .9 }));
    // le tapis : du lin vert pâle
    const lin = sc.cuire(512, 1024, `vec2 w=p*vec2(210.,420.);float a=sin(w.x*3.1416),b=sin(w.y*3.1416),d=step(0.,a*b);float t=mix(abs(a),abs(b),d);c=vec3(.585,.68,.585)*(.88+.13*t+.1*(br(vec3(w.x*.25,w.y*4.,1.))-.5)+.1*(br(vec3(w.x*4.,w.y*.25,5.))-.5)+.1*(fb(vec3(p*3.,2.))-.5));`);
    const tapis = new T.PlaneGeometry(sc.W * 1.5, sc.H * 1.5).rotateX(-Math.PI / 2); const sol = sc.pose(tapis, sc.mat('#fff', .95, 0, { map: lin, envMapIntensity: .6 }), false); sol.position.set(sc.W / 2, -EP, sc.H / 2);
    // un jonc de laiton autour de mes trous : il s'allume quand je peux les jouer
    const t0 = geo[0], jonc = Plateau.ruban(Plateau.arrondi(t0.l, t0.h, t0.a, 16), Array.from({ length: 7 }, (_, i) => { const a = i / 6 * Math.PI; return [3 - Math.cos(a) * 1.7, Math.sin(a) * 1.7 - .25]; }));
    sc.bagues = geo.slice(0, 6).map(t => { const o = sc.pose(jonc, sc.laiton, false); o.position.set(t.x, 0, t.z); return o; });
    sc.objets = [planche, cote, sol, ...sc.bagues]; sc.textures = [grain, pentes, lin]; allumer(libres);
  }
  function allumer(oui) { libres = oui; if (!sc) return; sc.bagues.forEach((b, k) => { b.material = oui && p?.trous[k] ? sc.actif : sc.laiton; }); sc.reveiller(); }

  // --- Les billes de verre : on suit le rayon à l'intérieur, à travers la spirale de couleur, jusqu'au bois derrière ---
  const COULEURS = `vec3 teinte(float k,int q){vec3 a=vec3(1.,.48,.03),b=vec3(1.,.93,.72),v=vec3(1.,.8,.42);
    if(k>.5){a=vec3(.86,.03,.05);b=vec3(1.,.82,.62);v=vec3(1.,.66,.6);}if(k>1.5){a=vec3(.03,.2,.92);b=vec3(.75,.95,1.);v=vec3(.55,.82,1.);}if(k>2.5){a=vec3(.0,.55,.26);b=vec3(.95,1.,.55);v=vec3(.55,1.,.75);}if(k>3.5){a=vec3(.95,.87,.76);b=vec3(.93,.42,.3);v=vec3(1.,.97,.92);}if(k>4.5){a=vec3(.42,.06,.75);b=vec3(1.,.72,.95);v=vec3(.84,.62,1.);}return q==0?a:q==1?b:v;}`;
  const VERTEX = `attribute vec2 aGenre;uniform vec3 uLum;varying vec3 vP,vO,vL,r0,r1,r2;varying vec2 vG;varying float vY;
void main(){mat4 m=modelMatrix*instanceMatrix;mat3 r=mat3(m);float s=length(r[0]);r/=s;vP=position;vO=(cameraPosition-m[3].xyz)*r/s;vL=uLum*r;r0=r[0];r1=r[1];r2=r[2];vG=aGenre;vY=m[3].y/s;gl_Position=projectionMatrix*viewMatrix*m*vec4(position,1.);}`;
  const FRAGMENT = `varying vec3 vP,vO,vL,r0,r1,r2;varying vec2 vG;varying float vY;${COULEURS}
float ha(float n){return fract(sin(n*127.1)*43758.5453);}
float br(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);vec4 k=vec4(0.,1.,57.,113.);float n=dot(i,k.yzw);return mix(mix(mix(ha(n),ha(n+1.),f.x),mix(ha(n+57.),ha(n+58.),f.x),f.y),mix(mix(ha(n+113.),ha(n+114.),f.x),mix(ha(n+170.),ha(n+171.),f.x),f.y),f.z);}
vec3 piece(vec3 d){ // la pièce qui se reflète : une grande fenêtre à carreaux, un plafond clair, le bois dessous
  vec3 c=d.y>0.?mix(vec3(.34,.27,.2),vec3(.72,.74,.74),d.y):mix(vec3(.3,.15,.07),vec3(.12,.05,.02),-d.y);
  if(d.y>.05){vec2 u=d.xz/d.y-vec2(-.66,-.6);u=vec2(u.x*.9+u.y*.18,u.y-u.x*.12);vec2 a=abs(u);float f=smoothstep(.62,.54,a.x)*smoothstep(.62,.54,a.y)*smoothstep(.03,.08,a.x)*smoothstep(.03,.08,a.y);c+=f*vec3(9.,8.8,8.2);u=d.xz/d.y-vec2(1.25,.7);c+=smoothstep(.55,.1,length(u))*vec3(.5,.55,.6);}
  return c;}
void main(){
  vec3 N=normalize(vP),V=normalize(vP-vO),L=normalize(vL);mat3 M=mat3(r0,r1,r2);float c=clamp(-dot(N,V),0.,1.),k=floor(vG.x+.5),s=floor(vG.y+.5);
  vec3 A=teinte(k,0),B=teinte(k,1),C=teinte(k,2);if(s<1.5)C=mix(C,A+.06,.55);vec3 Nw=M*N,Lw=M*L;
  vec3 D=refract(V,N,1./1.5);float l=-2.*dot(D,N);vec3 E=N+D*l,Ew=M*E;
  // derrière la bille : le bois, éclairé par la lumière que le verre concentre
  float foyer=pow(max(dot(Ew,-Lw),0.),5.);vec3 Dw=M*refract(D,-E,1.5);
  vec3 col=mix(vec3(.2,.085,.03),vec3(.5,.26,.1),smoothstep(-.4,.7,-Dw.y*.5+Ew.z*.3))*(.75+2.6*foyer);col*=mix(vec3(1.),C*C,clamp(.3+.35*l,0.,1.));float op=max(dot(Ew,-Lw),0.);col=col*.55+C*C*(foyer*.9+.42*op*op);
  if(s>3.5){ // agate : des veines dans une pâte opaque
    float v=br(N*1.7+k*9.),w=sin((N.y+.75*v)*8.+k);vec3 t=mix(A,B,smoothstep(.35,.6,w));t=mix(t,A*.35,smoothstep(.75,1.,br(N*3.1+4.))*.7);
    col=t*(.3+.95*max(dot(N,L),0.)+.3*pow(max(dot(E,-L),0.),2.));
  }else{float voile=1.;vec3 som=vec3(0.);
    for(int i=0;i<16;i++){vec3 q=N+D*l*(float(i)+.5)/16.;float z=q.z,ray=length(q.xy),bo=sqrt(max(1.-z*z*1.12,0.)),an=atan(q.y,q.x)+z*(s<1.5?1.9:3.1)+k,d=0.;vec3 t=A;
      if(s<1.5){float n=s<.5?1.5:2.;float e=abs(sin(an*n))*ray/n;d=smoothstep(.085,.03,e)*smoothstep(.74*bo,.6*bo,ray);t=mix(A,B,step(.35,sin(an*n*.5+.8))*.9);} // œil de chat
      else if(s<2.5){float e=abs(ray-.56*bo),st=sin(an*5.);d=smoothstep(.1,.04,e)*smoothstep(-.1,.35,st);t=mix(A,B,step(0.,sin(an*2.5)));float co=smoothstep(.2,.12,ray)*smoothstep(.85,.7,abs(z));d=max(d,co);t=mix(t,B,co);} // rubans autour d'un fil
      else{float e=abs(sin(an)*ray+.16*sin(z*4.));d=smoothstep(.11,.04,e)*smoothstep(.76*bo,.62*bo,ray);t=mix(B,A,smoothstep(.15,.5,ray));} // grande vague
      float a=d*.4*voile;som+=a*t*(.16+.8*max(dot(normalize(q+.001),L),0.)+.5*clamp(.5+.5*dot(q,L),0.,1.)+.25*op*op);voile*=1.-d*.4;}
    col=col*voile+som;}
  float bas=smoothstep(-1.,.45,Nw.y);col*=mix(.5,1.,bas)*mix(.8,1.,smoothstep(-1.6,.6,vY));
  float F=.04+.96*pow(1.-c,5.);col=mix(col,piece(M*reflect(V,N))*mix(.35,1.,bas),clamp(F,0.,.85));
  float h=max(dot(reflect(V,N),L),0.);col+=vec3(1.,.97,.9)*(pow(h,420.)*2.5);
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
  // sous chaque bille : l'ombre de contact, et la tache de lumière colorée que le verre projette
  const OMBRE_V = 'attribute vec2 aGenre;varying vec2 u;varying vec2 vG;varying float vF;void main(){u=position.xz;vG=aGenre;vF=instanceMatrix[1].y;vec4 w=instanceMatrix*vec4(position.x,0.,position.z,1.);gl_Position=projectionMatrix*viewMatrix*w;}';
  const OMBRE_F = `varying vec2 u;varying vec2 vG;varying float vF;${COULEURS}void main(){float d=length(u);if(d>1.)discard;vec3 t=teinte(vG.x,0);float o=smoothstep(1.,.25,d)*.5*vF,f=smoothstep(.34,0.,length(u-vec2(.3,.27)))*vF*step(vG.y,3.5);gl_FragColor=vec4((t+.12)*f*.62,o*(1.-f));}`;

  // --- La chute et le tas ---
  const veille = k => { creux[k] = 0; if (sc) { sc.anims.add(vivre); sc.reveiller(); } };
  function pas(h, son) {
    for (let k = 0; k < 14; k++) {
      if (creux[k] > 60) continue;
      const t = geo[k], l = trous[k].filter(b => !b.vol && !b.main); let vite = 0;
      for (const b of l) { b.vy -= G * h; b.px = b.x; b.py = b.y; b.pz = b.z; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h; b.bx = b.by = b.bz = 0; b.touche = 0; }
      for (let tour = 0; tour < 5; tour++) {
        for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
          const a = l[i], b = l[j]; let x = b.x - a.x, y = b.y - a.y, z = b.z - a.z; const d2 = x * x + y * y + z * z; if (d2 >= 4 * R * R) continue;
          const d = Math.sqrt(d2) || .01, e = (2 * R - d) / 2 / d; x = x * e || .01; y *= e; z *= e; a.x -= x; a.y -= y; a.z -= z; b.x += x; b.y += y; b.z += z; a.touche = b.touche = 1;
          if (!tour) { const n = R * 2, v = ((b.vx - a.vx) * x + (b.vy - a.vy) * y + (b.vz - a.vz) * z) / (e * d); if (v < -70) { const r = .32 * -v / d / e / 2; a.bx -= x * r; a.by -= y * r; a.bz -= z * r; b.bx += x * r; b.by += y * r; b.bz += z * r; if (son) choc(a, -v, VERRE); } }
        }
        for (const b of l) {
          let [e, dx, dz] = axe(t, b.x, b.z); const m = t.a - R * .4;
          if (e > m) { const r = m / e; b.x -= dx * (1 - r); b.z -= dz * (1 - r); dx *= r; dz *= r; e = m; }
          const f = Math.min(47, e / t.a * 48), i = f | 0, sol = t.sol[i] + (t.sol[i + 1] - t.sol[i]) * (f - i); if (b.y >= sol) continue;
          const q = (t.sol[i + 1] - t.sol[i]) / (t.a / 48), n = Math.hypot(1, q), g = (sol - b.y) / n / n, nx = e ? -dx / e * q : 0, nz = e ? -dz / e * q : 0;
          b.x += nx * g; b.z += nz * g; b.y += g; b.touche = 1;
          if (!tour) { const v = (b.vx * nx + b.vy + b.vz * nz) / n; if (v < -90) { const r = .3 * -v / n; b.bx += nx * r; b.by += r; b.bz += nz * r; if (son) choc(b, -v, BOIS); } }
        }
      }
      const u = l.length;
      for (const b of l) {
        const f = b.touche ? .972 : 1; b.vx = (b.x - b.px) / h * f + b.bx; b.vy = (b.y - b.py) / h + b.by; b.vz = (b.z - b.pz) / h * f + b.bz;
        const v = Math.hypot(b.vx, b.vy, b.vz); if (v > 900) { b.vx *= 900 / v; b.vy *= 900 / v; b.vz *= 900 / v; } vite = Math.max(vite, v);
        if (son && b.touche && v > 4) { const w = Math.hypot(b.vx, b.vz); if (w > 3) { sc.q1.setFromAxisAngle(sc.v1.set(b.vz / w, 0, -b.vx / w), w * h / R); b.q.premultiply(sc.q1); } }
      }
      creux[k] = vite < 26 || !u ? creux[k] + 1 : creux[k] + .12; // le tas se fige, au pire, après quelques secondes
    }
  }
  function choc(b, v, liste) { if (v < 110 || b.dernier > performance.now() - 60) return; b.dernier = performance.now(); Plateau.bruit(liste, Math.min(.85, (v / 720) ** 1.3 + .05) * (liste === BOIS ? .8 : .62), 1, (b.x - sc.W / 2) / sc.W); }
  function vivre(t, dt) {
    sc.accu = Math.min(sc.accu + dt / 1000, .05); let bouge = false;
    for (const b of billes) if (b.vol) { b.vol(t); bouge = true; }
    while (sc.accu > 1 / 180) { pas(1 / 180, true); sc.accu -= 1 / 180; }
    placer(); if (!bouge && creux.every(c => c > 60)) sc.anims.delete(vivre);
  }
  function placer() {
    for (const b of billes) {
      sc.verre.setMatrixAt(b.i, sc.m4.compose(sc.v1.set(b.x, b.y, b.z), b.q, sc.v2.setScalar(R)));
      const y = Math.max(relief(b.x, b.z), b.y - R), h = b.y - R - y, f = Math.exp(-Math.max(h, 0) / 26); // l'ombre s'efface quand la bille monte
      sc.m4.makeScale(R * (1.45 + h * .012), f, R * (1.45 + h * .012)); sc.m4.setPosition(b.x + h * .5, y, b.z + h * .42); sc.ombre.setMatrixAt(b.i, sc.m4);
    }
    sc.verre.instanceMatrix.needsUpdate = sc.ombre.instanceMatrix.needsUpdate = true; sc.ombrer();
  }

  const graines = n => `${n} bille${n > 1 ? 's' : ''}`;
  const montrer = (k, n) => { const c = zone.querySelectorAll('.compte')[k], t = String(n); if (c && c.textContent !== t) { c.textContent = t; if (!calme.matches) c.animate([{ scale: 1.35 }, { scale: 1 }], 200); } };
  const compter = () => trous.forEach((t, k) => montrer(k, t.length));

  /** Range toutes les billes, tas déjà formés. */
  function poserTout(q) {
    const t = `${el.clientWidth}x${el.clientHeight}`;
    if (t !== taille) { taille = t; dessiner(); if (sc) batir(); }
    let n = 0; const sorties = sc ? billes : Array.from({ length: 48 }, () => ({}));
    trous = q.trous.map((nb, k) => Array.from({ length: nb }, (_, i) => {
      const b = sorties[n++], g = geo[k], a = i * 2.4; b.vol = null; b.main = false; b.k = k; b.vx = b.vy = b.vz = 0;
      b.x = g.x + (((i * .618 + k * .37) % 1) * 2 - 1) * (g.L + g.a * .35); b.z = g.z + Math.sin(a + k) * g.a * .4; b.y = R + i * R * .55; return b;
    }));
    if (sc) { creux = Array(14).fill(0); for (let i = 0; i < 330; i++) pas(1 / 150, false); creux.fill(61); for (const b of billes) b.vx = b.vy = b.vz = 0; placer(); }
    zone.querySelectorAll('.compte').forEach((c, k) => poserTexte(c, String(trous[k].length)));
  }
  /** Une bille vole en arc jusqu'au-dessus d'un creux, puis y tombe. */
  function voler(b, k, ms, arc, retard = 0) {
    b.k = k; b.main = false; if (!sc) return;
    const g = geo[k], t0 = performance.now() + retard, x0 = b.x, y0 = b.y, z0 = b.z, x1 = g.x + (Math.random() * 2 - 1) * g.L * .9, z1 = g.z + (Math.random() - .5) * g.a * .5, y1 = R + 14;
    b.vol = t => { const u = borne((t - t0) / ms, 0, 1); b.x = x0 + (x1 - x0) * doux(u); b.z = z0 + (z1 - z0) * doux(u); b.y = y0 + (y1 - y0) * u + arc * 4 * u * (1 - u); if (u === 1) { b.vol = null; b.vx = (x1 - x0) / ms * 120; b.vz = (z1 - z0) / ms * 120; b.vy = -260; veille(k); } };
    veille(k);
  }

  /** Joue un coup à l'écran. base : 0 pour moi, 7 pour l'autre. */
  async function semer(trou, base, prise, jeton) {
    const mien = base + 6, sien = (mien + 7) % 14;
    let c = base + trou; const main = trous[c]; trous[c] = []; compter(); if (!main.length) return;
    const pas = main.length > 9 ? PAS * .78 : PAS, paume = { x: geo[c].x, z: geo[c].z, cx: geo[c].x, cz: geo[c].z };
    if (sc) { // la main ramasse le tas et le tient en l'air
      const t0 = performance.now(); let avant = t0;
      main.forEach((b, i) => { const x0 = b.x, y0 = b.y, z0 = b.z, e = Math.floor(i / 7), a = i * 1.047 + e * .5, d = i % 7 ? R * 2.03 : 0; b.main = true;
        b.vol = t => { if (b.i === main.find(x => x.main)?.i && t > avant) { const s = 1 - Math.exp(-(t - avant) / 62); avant = t; paume.x += (paume.cx - paume.x) * s; paume.z += (paume.cz - paume.z) * s; }
          const u = doux(borne((t - t0) / 210, 0, 1)); b.x = x0 + (paume.x + Math.cos(a) * d - x0) * u; b.z = z0 + (paume.z + Math.sin(a) * d * .9 - z0) * u; b.y = y0 + (HAUT + e * R * 1.7 - y0) * u; }; });
      veille(c); Plateau.bruit(VERRE, .3); if (!base) Plateau.bruit(VERRE, .22, 1.1); await pause(215); if (jeton !== passage) return;
    }
    const chute = Math.sqrt(2 * (HAUT + R) / G) * 1000; let n = 0;
    for (const b of [...main].reverse()) {
      do c = (c + 1) % 14; while (c === sien);
      const la = c, g = geo[c]; trous[c].push(b); const total = trous[c].length; paume.cx = g.x; paume.cz = g.z; n++;
      await pause(pas * .62); if (jeton !== passage) return;
      if (sc) { b.main = false; b.vol = null; b.k = la; b.vx = (g.x + Math.sin(b.i * 2.4 + total * 1.9) * g.L * .8 - b.x) / chute * 1000; b.vz = (g.z + Math.cos(b.i * 1.3 + total) * g.a * .25 - b.z) / chute * 1000; b.vy = 0; veille(la); }
      setTimeout(() => { if (jeton === passage) { if (la === mien) Sons.jouer('grenier', n); if (!base) vibrer(5); montrer(la, total); } }, calme.matches ? 0 : chute * .85);
      await pause(pas * .38); if (jeton !== passage) return;
    }
    await pause(chute + 190); if (jeton !== passage) return;
    if (prise && c >= base && c < mien && trous[c].length === 1 && trous[12 - c].length) {
      const pris = [...trous[c], ...trous[12 - c]]; trous[c] = []; trous[12 - c] = [];
      vibrer(base ? 50 : 25); banniere(base ? `${S.autre} en prend ${pris.length - 1}` : `+${pris.length} pour toi`); Plateau.bruit(VERRE, .5);
      pris.forEach((b, i) => { voler(b, mien, 430, 60, i * 32); trous[mien].push(b); }); compter(); await pause(560 + pris.length * 32); if (jeton !== passage) return;
    } else if (c === mien && p.fini === null) banniere(base ? `${S.autre} rejoue` : 'Tu rejoues !');
    for (const a of [0, 7]) if (trous.slice(a, a + 6).every(t => !t.length)) { // un côté est vide : chacun rentre ses billes
      let reste = 0;
      for (const b of [0, 7]) for (let k = b; k < b + 6; k++) { trous[k].forEach(g => { voler(g, b + 6, 560, 46, reste++ * 26); trous[b + 6].push(g); }); trous[k] = []; }
      if (reste) { Plateau.bruit(VERRE, .5); await pause(700 + reste * 26); if (jeton !== passage) return; compter(); }
      break;
    }
  }

  /** Les coups s'enchaînent dans l'ordre ; les textes changent quand la dernière bille est tombée. */
  function maj(q) {
    if (!q || !el) return;
    const neuve = manche !== q.id, tourne = p && !p.tour && q.tour, n = q.evts.at(-1)?.n ?? 0;
    p = q;
    if (neuve) { if (manche) passage++; manche = q.id; suite = Promise.resolve(); vu = n; poserTout(q); return finir(q); }
    const jeton = passage, neufs = q.evts.filter(e => e.n > vu);
    vu = Math.max(vu, n);
    for (const e of neufs) suite = suite.then(() => jeton === passage ? semer(e.trou, e.j ? 0 : 7, q.options.prise, jeton) : 0);
    suite = suite.then(() => { if (jeton === passage && p === q) finir(q, tourne); });
    majEntete(el, q, graines(trous[13].length));
  }
  function finir(q, son) {
    majEntete(el, q, graines(q.trous[13]));
    if (`${el.clientWidth}x${el.clientHeight}` !== taille || trous.some((t, k) => t.length !== q.trous[k])) poserTout(q); // le serveur a toujours raison
    const t = el.querySelector('.etat');
    poserTexte(t.querySelector('b'), q.fini ? 'Manche finie' : q.tour ? 'À toi' : S.autre);
    poserTexte(t.querySelector('small'), q.fini ? `${graines(q.trous[6])} à ${q.trous[13]}` : q.tour ? 'Choisis un trou à semer' : S.present ? 'Choisit un trou' : 'Hors ligne, la partie attend');
    zone.querySelectorAll('button.trou').forEach((b, k) => { b.classList.toggle('libre', q.tour && q.trous[k] > 0); b.setAttribute('aria-label', `Trou ${k + 1}, ${q.trous[k]} billes`); });
    allumer(!!q.tour);
    if (son && !document.hidden) { vibrer(20); Sons.jouer('tour'); }
    majFin(el, q);
  }

  function clic(ev) {
    const b = ev.target.closest('button.trou.libre'); if (!b || !p?.tour || attente) return;
    vibrer(8);
    zone.querySelectorAll('.libre').forEach(x => x.classList.remove('libre')); allumer(false);
    const jeton = passage, prise = p.options.prise;
    vu++; // mon coup part à l'écran sans attendre le serveur
    suite = suite.then(() => semer(+b.dataset.trou, 0, prise, jeton));
    jouer('mancala', { trou: +b.dataset.trou });
  }
  return { monter, maj, demonter, precharger, couleur: () => '#dce6cf' };
})();
