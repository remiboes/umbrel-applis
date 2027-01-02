'use strict';
// Billard. Le trajet des boules n'utilise que + - * / et la racine carrée : deux téléphones trouvent exactement le même.
JEUX.billard = (() => {
  const R = .034, PAS = 1 / 960, GLISSE = 1.7, ROULE = .33, VMAX = 4.4;
  const POCHES = [[-.006, -.006, .077], [1.006, -.006, .077], [-.024, 1, .07], [1.024, 1, .07], [-.006, 2.006, .077], [1.006, 2.006, .077]];

  /** jet : [dx, dy, vitesse, effet]. L'effet est la part de roulement donnée à la blanche : 1 coulé, 0 arrêt, négatif rétro. */
  function simuler(billes, [dx, dy, v, eff]) {
    const n = Math.sqrt(dx * dx + dy * dy) || 1;
    const b = billes.map((p, k) => p && { k, x: p[0], y: p[1], vx: 0, vy: 0, wx: 0, wy: 0, va: false }).filter(Boolean), bl = b.find(p => p.k === 0);
    bl.vx = dx / n * v; bl.vy = dy / n * v; bl.wx = bl.vx * eff; bl.wy = bl.vy * eff; bl.va = true;
    const images = [], chocs = [], entrees = []; let premiere = null;
    for (let i = 0; i < 960 * 20; i++) {
      let bouge = false;
      for (const p of b) {
        if (!p.va || p.out) continue;
        const ux = p.vx - p.wx, uy = p.vy - p.wy, u = Math.sqrt(ux * ux + uy * uy);
        if (u > .012) { const a = GLISSE * PAS / u; p.vx -= ux * a; p.vy -= uy * a; p.wx += ux * a * 2.5; p.wy += uy * a * 2.5; }
        else { const s = Math.sqrt(p.vx * p.vx + p.vy * p.vy), f = s > ROULE * PAS * 1.5 ? 1 - ROULE * PAS / s : 0; p.vx *= f; p.vy *= f; p.wx = p.vx; p.wy = p.vy; if (!f) { p.va = false; continue; } }
        p.x += p.vx * PAS; p.y += p.vy * PAS; bouge = true;
        for (const [px, py, pr] of POCHES) { const ex = p.x - px, ey = p.y - py; if (ex * ex + ey * ey < pr * pr) { p.out = [i, px, py]; entrees.push(p.k); chocs.push([i, 'poche', 1]); break; } }
        if (p.out) continue;
        let w = 0;
        if (p.x < R) { w = -p.vx; p.x = R; p.vx *= -.8; p.wx *= -.3; } else if (p.x > 1 - R) { w = p.vx; p.x = 1 - R; p.vx *= -.8; p.wx *= -.3; }
        if (p.y < R) { w = Math.max(w, -p.vy); p.y = R; p.vy *= -.8; p.wy *= -.3; } else if (p.y > 2 - R) { w = Math.max(w, p.vy); p.y = 2 - R; p.vy *= -.8; p.wy *= -.3; }
        if (w > .15) chocs.push([i, 'bande', w]);
      }
      for (let g = 1; g < b.length; g++) { const p = b[g]; if (p.out) continue; for (let h = 0; h < g; h++) {
        const o = b[h]; if (o.out || !p.va && !o.va) continue;
        const ex = p.x - o.x, ey = p.y - o.y, d2 = ex * ex + ey * ey; if (d2 >= 4 * R * R || !d2) continue;
        const d = Math.sqrt(d2), nx = ex / d, ny = ey / d, ec = (2 * R - d) / 2, w = (o.vx - p.vx) * nx + (o.vy - p.vy) * ny;
        o.x -= nx * ec; o.y -= ny * ec; p.x += nx * ec; p.y += ny * ec;
        if (w <= 0) continue;
        if (premiere === null) premiere = p.k || o.k;
        const q = w * .975; o.vx -= q * nx; o.vy -= q * ny; p.vx += q * nx; p.vy += q * ny; o.va = p.va = true;
        if (w > .03) chocs.push([i, 'bille', w]);
      } }
      if (i % 16 === 0 || !bouge) images.push(b.map(p => p.out ? null : [p.x, p.y]));
      if (!bouge) break;
    }
    const net = z => Math.round(z * 1e6) / 1e6, fin = Array(16).fill(null);
    for (const p of b) if (!p.out) fin[p.k] = [net(Math.min(1 - R, Math.max(R, p.x))), net(Math.min(2 - R, Math.max(R, p.y)))];
    return { images, chocs, entrees, premiere, fin, ids: b.map(p => p.k), sorties: b.filter(p => p.out).map(p => ({ k: p.k, i: p.out[0], x: p.out[1], y: p.out[2] })) };
  }

  // --- Dessin ---
  const TEINTE = ['#fff8f0', '#f5b53d', '#2b49d1', '#e5381c', '#7b4bd6', '#ff8a3d', '#0b5a44', '#8c1438', '#17181c'];
  let el, zone, toile, ctx, W, H, u, ox, oy, p, manche, vu, suite, passage = 0, anime = false, vise = null, blanche = null, geste = null, force = 0, effet = 1, tapis = null, demande = 0;
  const EFFETS = [['Rétro', -.9, 15], ['Milieu', .35, 0], ['Coulé', 1.05, -7]];
  const pause = ms => new Promise(f => setTimeout(f, ms));
  const X = x => ox + x * u, Y = y => oy + y * u;
  const disque = (x, y, r, f, c = ctx) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill(); };
  function bille(k, x, y, r, c = ctx) {
    const t = TEINTE[k > 8 ? k - 8 : k];
    disque(x, y, r, k > 8 ? '#fff8f0' : t, c);
    if (k > 8) { c.save(); c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.clip(); c.fillStyle = t; c.fillRect(x - r, y - r * .58, 2 * r, r * 1.16); c.restore(); }
    if (k) { disque(x, y, r * .5, '#fff', c); c.fillStyle = '#17181c'; c.font = `800 ${r * .72}px SG,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(k, x, y + r * .05); }
  }
  function taille() {
    const d = Math.min(3, devicePixelRatio || 1); W = zone.clientWidth; H = zone.clientHeight;
    u = Math.min((W - 72 - 40) / 1, (H - 44) / 2); ox = (W - 62 - u) / 2; oy = (H - 2 * u) / 2;
    for (const c of [toile, tapis ??= document.createElement('canvas')]) { c.width = W * d; c.height = H * d; }
    toile.style.width = W + 'px'; toile.style.height = H + 'px'; ctx.setTransform(d, 0, 0, d, 0, 0);
    const c = tapis.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); // la table ne change pas : on la dessine une fois
    const b = 18, rr = (x, y, l, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, l, h, r); c.fill(); };
    rr(ox - b, oy - b + 5, u + 2 * b, 2 * u + 2 * b, 22, '#3a1c0c'); rr(ox - b, oy - b, u + 2 * b, 2 * u + 2 * b, 22, '#7a4322'); rr(ox - 7, oy - 7, u + 14, 2 * u + 14, 8, '#0b5a44'); rr(ox, oy, u, 2 * u, 3, '#1b9a76');
    c.strokeStyle = '#178765'; c.lineWidth = 2; c.beginPath(); c.moveTo(ox, Y(1.5)); c.lineTo(ox + u, Y(1.5)); c.stroke(); disque(X(.5), Y(.52), 3, '#178765', c);
    for (const [x, y, r] of POCHES) disque(X(x), Y(y), r * u * .88, '#07291f', c);
    for (const k of [.25, .5, .75]) { disque(X(k), oy - 12, 2, '#e9c28a', c); disque(X(k), oy + 2 * u + 12, 2, '#e9c28a', c); disque(ox - 12, Y(k * 2 === 1 ? .25 : k), 2, '#e9c28a', c); for (const y of [k, 1 + k]) { disque(ox - 12, Y(y), 2, '#e9c28a', c); disque(ox + u + 12, Y(y), 2, '#e9c28a', c); } }
  }
  function table() { ctx.clearRect(0, 0, W, H); ctx.drawImage(tapis, 0, 0, W, H); }
  function queue(x, y, [dx, dy], recul) {
    const a = R + .02 + recul, L = .95; ctx.lineCap = 'round';
    const t = (a0, a1, l, f) => { ctx.strokeStyle = f; ctx.lineWidth = l * u; ctx.beginPath(); ctx.moveTo(X(x - dx * a0), Y(y - dy * a0)); ctx.lineTo(X(x - dx * a1), Y(y - dy * a1)); ctx.stroke(); };
    t(a, a + L, .024, '#3a1c0c'); t(a, a + L * .6, .02, '#e9c28a'); t(a, a + .012, .02, '#9fd0ff');
  }
  /** Ce que touche la blanche en ligne droite. */
  function premierChoc([bx, by], [dx, dy], billes) {
    let t = Infinity, k = null;
    for (const [m, d, b] of [[1 - R, dx, bx], [R, dx, bx], [2 - R, dy, by], [R, dy, by]]) if (d && (m - b) / d > 1e-9) t = Math.min(t, (m - b) / d);
    billes.forEach((b, i) => { if (!i || !b) return; const ex = b[0] - bx, ey = b[1] - by, l = ex * dx + ey * dy, h2 = ex * ex + ey * ey - l * l; if (l > 0 && h2 < 4 * R * R) { const q = l - Math.sqrt(4 * R * R - h2); if (q < t) { t = q; k = i; } } });
    return { t, k, x: bx + dx * t, y: by + dy * t };
  }
  const legale = (q, k) => { const g = q.groupes[0]; if (q.casse) return true; if (!g) return k !== 8; const reste = q.billes.some((b, i) => b && i && i !== 8 && (i < 8 ? 'p' : 'r') === g); return reste ? k !== 8 && (k < 8 ? 'p' : 'r') === g : k === 8; };
  function repos() {
    if (!p || anime) return;
    table();
    const bl = blanche || p.billes[0];
    p.billes.forEach((b, k) => { if (!b) return; const [x, y] = k ? b : bl; disque(X(x) + 2, Y(y) + 3, R * u, '#0b5a4499'); bille(k, X(x), Y(y), R * u); });
    if (!p.tour || p.fini) return;
    if (p.main && !force) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.500; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.arc(X(bl[0]), Y(bl[1]), R * u + 8, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
    if (geste?.quoi === 'main') return;
    const c = premierChoc(bl, vise, p.billes), [dx, dy] = vise, faux = c.k !== null && !legale(p, c.k);
    ctx.lineCap = 'round'; ctx.strokeStyle = '#ffffffcc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(bl[0] + dx * R), Y(bl[1] + dy * R)); ctx.lineTo(X(c.x), Y(c.y)); ctx.stroke();
    ctx.strokeStyle = faux ? '#ff8b98' : '#fff'; ctx.beginPath(); ctx.arc(X(c.x), Y(c.y), R * u, 0, 7); ctx.stroke();
    if (faux) { const r = R * u * .6; ctx.beginPath(); ctx.moveTo(X(c.x) - r, Y(c.y) - r); ctx.lineTo(X(c.x) + r, Y(c.y) + r); ctx.moveTo(X(c.x) + r, Y(c.y) - r); ctx.lineTo(X(c.x) - r, Y(c.y) + r); ctx.stroke(); }
    else if (c.k !== null) {
      const o = p.billes[c.k], nx = (o[0] - c.x) / (2 * R), ny = (o[1] - c.y) / (2 * R), w = dx * nx + dy * ny, tx = dx - nx * w, ty = dy - ny * w;
      ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(X(o[0]), Y(o[1])); ctx.lineTo(X(o[0] + nx * (.05 + .2 * w)), Y(o[1] + ny * (.05 + .2 * w))); ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = '#ffffff99'; ctx.beginPath(); ctx.moveTo(X(c.x), Y(c.y)); ctx.lineTo(X(c.x + tx * .16), Y(c.y + ty * .16)); ctx.stroke();
    }
    queue(bl[0], bl[1], vise, force * .22);
  }
  const redessiner = () => { cancelAnimationFrame(demande); demande = requestAnimationFrame(repos); };

  async function rouler(avant, jet, jeton) {
    const r = simuler(avant, jet), coul = new Map(r.sorties.map(s => [s.k, s])); let c = 0;
    anime = true;
    const n = Math.sqrt(jet[0] * jet[0] + jet[1] * jet[1]), dir = [jet[0] / n, jet[1] / n], recul = jet[2] / VMAX * .22;
    await new Promise(fini => {
      const t0 = performance.now(); let parti = false;
      const pas = t => {
        if (jeton !== passage) return fini();
        const e = t - t0 - 110, k = Math.max(0, Math.min(r.images.length - 1, e / 1000 * 60)), i = Math.floor(k), v = k - i, A = r.images[i], B = r.images[Math.min(i + 1, r.images.length - 1)];
        if (e >= 0 && !parti) { parti = true; Sons.jouer('queue', jet[2] / VMAX); vibrer(10); }
        if (parti) { let b = 0, d = 0; while (c < r.chocs.length && r.chocs[c][0] <= k * 16) { const [, q, w] = r.chocs[c++]; if (q === 'poche') { Sons.jouer('poche'); vibrer(18); } else if (q === 'bille') b = Math.max(b, w); else d = Math.max(d, w); } if (b) Sons.jouer('bille', Math.min(1, b / 2.5)); if (d) Sons.jouer('bande', Math.min(1, d / 2.5)); }
        table();
        r.ids.forEach((id, m) => { const a = A[m], z = B[m] || a; if (a) { const x = a[0] + (z[0] - a[0]) * v, y = a[1] + (z[1] - a[1]) * v; disque(X(x) + 2, Y(y) + 3, R * u, '#0b5a4499'); bille(id, X(x), Y(y), R * u); } else { const s = coul.get(id), q = (k * 16 - s.i) / 960 / .22; if (q < 1) { ctx.globalAlpha = 1 - q; bille(id, X(s.x), Y(s.y), R * u * (1 - q * .5)); ctx.globalAlpha = 1; } } });
        if (e < 160) queue(avant[0][0], avant[0][1], dir, e < 0 ? recul * -e / 110 : -.01);
        if (e > 0 && k >= r.images.length - 1) return fini();
        requestAnimationFrame(pas);
      };
      requestAnimationFrame(pas);
    });
  }

  function monter(e, partie) {
    el = e; el.classList.add('plat'); manche = null; p = null; geste = null; blanche = null; force = 0; anime = false; suite = Promise.resolve();
    vu = partie.evts.at(-1)?.n ?? 0;
    el.innerHTML = `${entete()}<div class="groupes"><canvas aria-hidden="true"></canvas></div><div class="zone"><canvas></canvas><div class="puissance" role="slider" aria-label="Force du coup" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i><b></b></div><button class="effet-b" aria-label="Effet"><span></span><small></small></button></div><div class="etat"><div aria-live="polite"><b></b><small></small></div></div><p class="bulle autre"></p><p class="bulle moi"></p><p class="banniere"></p>${reactions()}${fin()}`;
    zone = el.querySelector('.zone'); toile = zone.querySelector('canvas'); ctx = toile.getContext('2d');
    zone.onpointerdown = appui; zone.onpointermove = bouge; zone.onpointerup = lache; zone.onpointercancel = () => { geste = null; regler(0); redessiner(); };
    el.querySelector('.effet-b').onclick = () => { effet = (effet + 2) % 3; montrerEffet(); vibrer(6); };
    addEventListener('resize', redim); montrerEffet();
  }
  const redim = () => { if (p) { taille(); groupes(p); if (!anime) repos(); } };
  const demonter = () => { passage++; removeEventListener('resize', redim); p = null; };
  function montrerEffet() { const b = el.querySelector('.effet-b'); b.querySelector('span').style.setProperty('--y', EFFETS[effet][2] * .8 + 'px'); poserTexte(b.querySelector('small'), EFFETS[effet][0]); }

  // --- Gestes : tourner autour de la blanche pour viser, tirer la jauge vers le bas pour jouer ---
  const unit = (x, y) => { const n = Math.hypot(x, y) || 1; return [x / n, y / n]; };
  const ou = e => { const r = zone.getBoundingClientRect(); return [(e.clientX - r.left - ox) / u, (e.clientY - r.top - oy) / u]; };
  const libre = (x, y) => x >= R && x <= 1 - R && y >= R && y <= 2 - R && p.billes.every((b, k) => !k || !b || Math.hypot(b[0] - x, b[1] - y) >= 2 * R + 1e-4);
  function regler(f) { force = f; const j = el.querySelector('.puissance'); j.style.setProperty('--f', f); j.style.setProperty('--h', j.clientHeight * .8 + 'px'); j.setAttribute('aria-valuenow', Math.round(f * 100)); }
  function appui(e) {
    if (!p?.tour || p.fini || anime || attente || e.target.closest('.effet-b')) return;
    zone.setPointerCapture(e.pointerId);
    const q = ou(e), bl = blanche || p.billes[0];
    if (e.target.closest('.puissance')) geste = { quoi: 'force', y: e.clientY, h: el.querySelector('.puissance').clientHeight * .8 };
    else if (p.main && Math.hypot(q[0] - bl[0], q[1] - bl[1]) < .11) geste = { quoi: 'main', d: [bl[0] - q[0], bl[1] - q[1]] };
    else geste = { quoi: 'vise', q, depart: q, bouge: false };
  }
  function bouge(e) {
    if (!geste || !p) return;
    const q = ou(e), bl = blanche || p.billes[0];
    if (geste.quoi === 'force') { const f = Math.max(0, Math.min(1, (e.clientY - geste.y) / geste.h)); if (Math.floor(f * 12) !== Math.floor(force * 12)) vibrer(3); regler(f); }
    else if (geste.quoi === 'main') { const x = Math.max(R, Math.min(1 - R, q[0] + geste.d[0])), y = Math.max(R, Math.min(2 - R, q[1] + geste.d[1])); if (libre(x, y)) blanche = [x, y]; }
    else {
      if (!geste.bouge && Math.hypot(q[0] - geste.depart[0], q[1] - geste.depart[1]) < .02) return;
      geste.bouge = true; // le doigt fait tourner la visée : plus il est loin de la blanche, plus c'est précis
      const a = unit(geste.q[0] - bl[0], geste.q[1] - bl[1]), b = unit(q[0] - bl[0], q[1] - bl[1]), c = a[0] * b[0] + a[1] * b[1], s = a[0] * b[1] - a[1] * b[0];
      vise = unit(vise[0] * c - vise[1] * s, vise[0] * s + vise[1] * c); geste.q = q;
    }
    redessiner();
  }
  function lache(e) {
    const g = geste; geste = null; if (!g || !p) return;
    if (g.quoi === 'vise' && !g.bouge) { const q = ou(e), bl = blanche || p.billes[0]; if (Math.hypot(q[0] - bl[0], q[1] - bl[1]) > R) vise = unit(q[0] - bl[0], q[1] - bl[1]); }
    if (g.quoi === 'force') { const f = force; regler(0); if (f > .04) return tirer([...vise.map(v => Math.round(v * 1e6) / 1e6), Math.round((.25 + f ** 1.35 * (VMAX - .25)) * 1e4) / 1e4, EFFETS[effet][1]]); }
    redessiner();
  }
  function tirer(jet) {
    const avant = p.billes.map(b => b && [...b]), place = blanche && blanche.map(v => Math.round(v * 1e6) / 1e6), jeton = passage;
    if (place) avant[0] = place;
    const { fin, entrees, premiere } = simuler(avant, jet);
    vu++; anime = true; blanche = null;
    poserTexte(el.querySelector('.etat b'), 'C’est parti !'); poserTexte(el.querySelector('.etat small'), '');
    suite = suite.then(() => rouler(avant, jet, jeton)).then(async () => { for (let i = 0; i < 400 && attente && jeton === passage; i++) await pause(20); if (jeton === passage && p) verdict(p.evts.find(e => e.n === vu)); });
    jouer('billard', { jet, fin, entrees, premiere, ...(place && { place }) });
  }
  const NOMG = { p: 'pleines', r: 'rayées' };
  function verdict(e) {
    if (!e || p.fini) return;
    if (e.faute) { banniere({ blanche: 'Blanche dans le trou', rien: 'Rien touché', mauvaise: 'Mauvaise boule' }[e.faute]); Sons.jouer('passe'); }
    else if (e.pris) { banniere(`${e.j ? 'Tu as' : `${S.autre} a`} les ${NOMG[e.pris]}`); Sons.jouer('rejoue'); }
    else if (e.encore) banniere(e.j ? 'Tu rejoues !' : `${S.autre} rejoue`);
  }

  function groupes(q) {
    const c = el.querySelector('.groupes canvas'), w = el.clientWidth - 32, h = 30, d = Math.min(3, devicePixelRatio || 1), x = c.getContext('2d');
    c.width = w * d; c.height = h * d; c.style.width = w + 'px'; c.style.height = h + 'px'; x.setTransform(d, 0, 0, d, 0, 0);
    const pas = Math.min(23, (w / 2 - 10) / 8);
    [0, 1].forEach(j => { const g = q.groupes[j]; const ids = g ? [...Array(7).keys()].map(k => k + (g === 'p' ? 1 : 9)) : []; [...(g ? ids : Array(7).fill(null)), 8].forEach((k, n) => { const cx = j ? w - pas / 2 - n * pas : pas / 2 + n * pas; if (k === null || !q.billes[k]) disque(cx, h / 2, pas * .4, '#0b5a44', x); else { x.globalAlpha = k === 8 && !g ? .35 : 1; bille(k, cx, h / 2, pas * .44, x); x.globalAlpha = 1; } }); });
  }
  function maj(q) {
    if (!q || !el) return;
    const neuve = manche !== q.id, tourne = p && !p.tour && q.tour, n = q.evts.at(-1)?.n ?? 0;
    p = q;
    if (neuve) { if (manche) passage++; manche = q.id; suite = Promise.resolve(); anime = false; blanche = null; geste = null; vise = null; vu = n; taille(); return finir(q); }
    const jeton = passage, neufs = q.evts.filter(e => e.n > vu);
    if (neufs.length) anime = true;
    vu = n;
    for (const e of neufs) suite = suite.then(async () => { if (jeton !== passage) return; if (e.avant) await rouler(e.avant, e.jet, jeton); if (jeton === passage) { verdict(e); await pause(300); } });
    suite = suite.then(() => { if (jeton === passage && p === q) finir(q, tourne); });
    majEntete(el, q, q.groupes[1] ? `A les ${NOMG[q.groupes[1]]}` : 'En ligne');
  }
  let tirage = '';
  function finir(q, son) {
    anime = false; majEntete(el, q, q.groupes[1] ? `A les ${NOMG[q.groupes[1]]}` : 'En ligne'); groupes(q);
    const cle = `${q.id}-${q.evts.at(-1)?.n ?? 0}`;
    if (!vise || tirage !== cle) { // vise d'office la boule permise la plus proche
      tirage = cle; blanche = null; const bl = q.billes[0]; let m = 9;
      vise = [0, -1]; if (bl && !q.casse) q.billes.forEach((b, k) => { if (b && k && legale(q, k)) { const d = Math.hypot(b[0] - bl[0], b[1] - bl[1]); if (d < m) { m = d; vise = unit(b[0] - bl[0], b[1] - bl[1]); } } });
      if (q.main && q.tour) blanche = [...bl];
    }
    repos();
    const t = el.querySelector('.etat'), g = q.groupes[0], noire = g && !q.billes.some((b, i) => b && i && i !== 8 && (i < 8 ? 'p' : 'r') === g);
    poserTexte(t.querySelector('b'), q.fini ? 'Manche finie' : q.tour ? 'À toi' : S.autre);
    poserTexte(t.querySelector('small'), q.fini ? '' : !q.tour ? (S.present ? (q.main ? 'Place la blanche où il faut' : 'Prépare son coup') : 'Hors ligne, la partie attend')
      : q.main ? 'Glisse la blanche où tu veux, puis vise' : q.casse ? 'Casse ! Tire la jauge vers le bas, puis lâche' : noire ? 'Il ne te reste que la noire' : g ? `À toi les ${NOMG[g]}` : 'La première boule rentrée choisit ton groupe');
    el.querySelector('.puissance').classList.toggle('inactif', !q.tour || !!q.fini);
    if (son && !document.hidden) { vibrer(20); Sons.jouer('tour'); }
    majFin(el, q);
  }
  return { monter, maj, demonter, couleur: () => '#12795c', simuler, tirer, legale: k => legale(p, k), POCHES, R };
})();
