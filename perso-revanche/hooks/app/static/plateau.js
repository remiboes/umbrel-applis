'use strict';
// La table en 3D des dominos et du mancala. Le monde est mesuré en pixels : x vers la droite, z vers le bas de l'écran, y vers le joueur.
// L'œil est penché, mais le plan y = 0 reste exactement à sa place à l'écran : on touche donc toujours ce qu'on voit.
const Plateau = (() => {
  let T = null, charge = null;
  const charger = () => charge ??= import('/lib/three-0.188.0.js').then(m => T = m).catch(e => { charge = null; throw e; });
  const borne = (v, a, b) => Math.max(a, Math.min(b, v)), doux = k => k * k * (3 - 2 * k);
  const LUM = [-.5, 1, -.42]; // d'où vient la lumière
  const BOIS = `
float h1(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float br(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return br(p)*.5+br(p*2.1+7.)*.27+br(p*4.3+3.)*.15+br(p*8.7)*.08;}
// un bloc de bois plein, fil le long de z : en creusant, on coupe les cernes
vec3 bois(vec3 p,vec3 clair,vec3 fonce,float cernes){
  vec3 q=p*vec3(1.,1.,.16);float d=fb(q*1.3)*1.9+fb(q*.5+9.)*2.2;
  float r=length(vec2(p.x*.55+2.1+d*.34,p.y*1.5+3.4))*cernes+d*.5,c=fract(r);c=smoothstep(0.,.72,c)*(1.-smoothstep(.86,1.,c));
  float fil=br(vec3(p.x*46.,p.y*46.,p.z*1.1)),pore=smoothstep(.7,.93,br(vec3(p.x*85.,p.y*85.,p.z*4.5)));
  vec3 k=mix(clair,fonce,c*.52+(fb(q*.9+4.)-.5)*.75);k*=.9+.2*fil;return max(k*(1.-.33*pore),0.);}
`;

  /** Ouvre une scène dans el. mesure(sc) est rappelée quand l'écran change de taille. */
  function ouvrir(el, { pente = .4, loin = 1.75, jour = 2.5, ciel = .55 } = {}) {
    const rendu = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }), toile = rendu.domElement;
    rendu.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); rendu.toneMapping = T.NeutralToneMapping;
    rendu.shadowMap.enabled = true; rendu.shadowMap.type = T.PCFShadowMap; rendu.shadowMap.autoUpdate = false;
    toile.className = 'toile'; toile.setAttribute('aria-hidden', 'true'); el.prepend(toile);
    const scene = new T.Scene(), oeil = new T.PerspectiveCamera(), pm = new T.PMREMGenerator(rendu), piece = new T.RoomEnvironment();
    scene.environment = pm.fromScene(piece, .03).texture; scene.environmentIntensity = ciel; pm.dispose(); piece.dispose();
    const soleil = new T.DirectionalLight('#fff1dc', jour); soleil.castShadow = true; soleil.shadow.mapSize.set(1024, 2048); soleil.shadow.radius = 4; soleil.shadow.bias = -.0004; soleil.shadow.normalBias = .9;
    soleil.shadow.camera.up.set(0, 0, -1); scene.add(soleil, soleil.target);
    const sc = { T, rendu, scene, oeil, soleil, W: 0, H: 0, D: 1, anims: new Set(), rid: 0, dernier: 0, ombres: true, cuissons: [] };
    toile.addEventListener('webglcontextrestored', () => { sc.cuissons.forEach(f => f()); ombrer(); });

    sc.taille = () => {
      const W = sc.W = el.clientWidth, H = sc.H = el.clientHeight, D = sc.D = H * loin; if (!W || !H) return;
      sc.cx = W / 2; sc.cz = H / 2 + pente * D; rendu.setSize(W, H);
      oeil.position.set(sc.cx, D, sc.cz); oeil.rotation.set(-Math.PI / 2, 0, 0); oeil.near = D * .55; oeil.far = D * 1.35;
      const n = oeil.near / D; oeil.projectionMatrix.makePerspective(-sc.cx * n, (W - sc.cx) * n, sc.cz * n, (sc.cz - H) * n, oeil.near, oeil.far, oeil.coordinateSystem); oeil.projectionMatrixInverse.copy(oeil.projectionMatrix).invert();
      const c = soleil.shadow.camera, l = new T.Vector3(...LUM).normalize(), m = H * .62;
      soleil.target.position.set(W / 2, 0, H / 2); soleil.position.copy(soleil.target.position).addScaledVector(l, 900);
      Object.assign(c, { left: -W * .62 - 20, right: W * .62 + 20, top: m, bottom: -m, near: 500, far: 1400 }); c.updateProjectionMatrix();
      ombrer();
    };
    /** Où tombe à l'écran un point du monde, et l'inverse à une hauteur donnée. */
    sc.ecran = (x, y, z) => { const f = sc.D / (sc.D - y); return [sc.cx + (x - sc.cx) * f, sc.cz + (z - sc.cz) * f]; };
    sc.monde = (x, y, h = 0) => { const f = (sc.D - h) / sc.D; return [sc.cx + (x - sc.cx) * f, h, sc.cz + (y - sc.cz) * f]; };

    // on ne redessine que si quelque chose bouge
    function boucle(t) {
      if (sc.ferme) return; sc.rid = -1; // une seule image à la fois
      const dt = borne(t - sc.dernier, 1, 50); sc.dernier = t;
      for (const a of sc.anims) a(t, dt);
      if (sc.ombres) { rendu.shadowMap.needsUpdate = true; sc.ombres = false; }
      rendu.render(scene, oeil);
      sc.rid = sc.anims.size || sc.ombres ? requestAnimationFrame(boucle) : 0;
    }
    const reveiller = sc.reveiller = () => { if (!sc.rid && !sc.ferme) { sc.dernier = performance.now(); sc.rid = requestAnimationFrame(boucle); } };
    const ombrer = sc.ombrer = () => { sc.ombres = true; reveiller(); };

    /** Peint une texture une fois pour toutes. code : du GLSL qui donne « c » (couleur) à partir de « p » (de 0 à 1, y vers le bas). */
    sc.cuire = (l, h, code, uniforms = {}, { couleur = true, repete = false } = {}) => {
      const rt = new T.WebGLRenderTarget(l, h, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, depthBuffer: false, ...(repete && { wrapS: T.MirroredRepeatWrapping, wrapT: T.MirroredRepeatWrapping }), colorSpace: couleur ? T.SRGBColorSpace : T.NoColorSpace, anisotropy: 8 });
      const peindre = () => {
        const m = new T.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 p;void main(){p=vec2(uv.x,1.-uv.y);gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 p;${BOIS}${uniforms.decl?.value ?? ''}\nvoid main(){vec3 c=vec3(0.);${code}\ngl_FragColor=vec4(c,1.);}`, depthTest: false, depthWrite: false, toneMapped: false });
        const s = new T.Scene(), g = new T.PlaneGeometry(2, 2), o = new T.Mesh(g, m); o.frustumCulled = false; s.add(o);
        rendu.setRenderTarget(rt); rendu.render(s, oeil); rendu.setRenderTarget(null); m.dispose(); g.dispose();
      };
      peindre(); sc.cuissons.push(peindre); rt.texture.cuisson = { rt, peindre }; return rt.texture;
    };
    sc.jeter = t => { if (!t) return; sc.cuissons = sc.cuissons.filter(f => f !== t.cuisson.peindre); t.cuisson.rt.dispose(); };
    sc.pose = (g, m, ombre = true) => { const o = new T.Mesh(g, m); o.castShadow = ombre; o.receiveShadow = true; scene.add(o); return o; };
    sc.mat = (color, roughness = .5, metalness = 0, x = {}) => new T.MeshStandardMaterial({ color, roughness, metalness, ...x });
    sc.fermer = () => {
      sc.ferme = true; cancelAnimationFrame(sc.rid); sc.anims.clear();
      scene.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) m?.dispose(); if (o.isInstancedMesh) o.dispose(); });
      sc.cuissons.length = 0; scene.environment?.dispose(); soleil.shadow.map?.dispose(); rendu.dispose(); rendu.forceContextLoss(); toile.remove();
    };
    sc.taille(); return sc;
  }

  /** Un tube qui suit un contour fermé [x, z, nx, nz] ; section : [écart vers l'extérieur, hauteur]. */
  function ruban(contour, section) {
    const n = contour.length, m = section.length, pos = [], idx = [];
    for (const [x, z, a, b] of contour) for (const [e, y] of section) pos.push(x + a * e, y, z + b * e);
    for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = (i + 1) % n * m + j; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  /** Contour d'un rectangle arrondi centré en 0, dans le sens des aiguilles d'une montre. */
  function arrondi(l, h, r, n = 14) {
    const c = [];
    for (const [sx, sz, a0] of [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]]) for (let i = 0; i <= n; i++) { const a = (a0 + 90 * i / n) * Math.PI / 180, x = Math.cos(a), z = Math.sin(a); c.push([sx * (l / 2 - r) + x * r, sz * (h / 2 - r) + z * r, x, z]); }
    return c;
  }

  /** Joue un des enregistrements au hasard, sans jamais en empiler trop. */
  const voix = [];
  function bruit(liste, vol = 1, vitesse = 1, pan = 0) {
    const t = performance.now(); while (voix.length && t - voix[0] > 90) voix.shift();
    if (voix.length > 4) return; voix.push(t);
    Sons.echantillon(liste[Math.random() * liste.length | 0], { vol: vol * (.9 + Math.random() * .2), vitesse: vitesse * (.95 + Math.random() * .1), pan: borne(pan, -.5, .5) });
  }
  return { charger, ouvrir, ruban, arrondi, bruit, borne, doux, LUM, BOIS, get T() { return T; } };
})();
