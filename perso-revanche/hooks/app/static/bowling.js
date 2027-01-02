'use strict';
// Bowling. La chute des quilles est calculée d'un bloc, avec seulement + - * / et racine : deux téléphones trouvent donc exactement la même chose.
JEUX.bowling = (() => {
  const PISTE = .525, LOIN = 12, RB = .108, MB = 5, MQ = 1.5, PASSE = 1 / 480;
  const QUILLES = [[0, 0], [-1, 1], [1, 1], [-2, 2], [0, 2], [2, 2], [-3, 3], [-1, 3], [1, 3], [3, 3]].map(([a, b]) => [a * .1525, LOIN + b * .264]);

  /** Un lancer : x de départ, a angle, v vitesse, c courbe. Rend les images du trajet et les quilles tombées. */
  function simuler({ x, a, v, c }, debout) {
    const n = Math.sqrt(1 + a * a), b = { x, y: .9, vx: v * a / n, vy: v / n, r: RB, m: MB };
    const q = debout.map(k => ({ k, x: QUILLES[k][0], y: QUILLES[k][1], x0: QUILLES[k][0], y0: QUILLES[k][1], vx: 0, vy: 0, r: .062, m: MQ, t: 0, dx: 0, dy: 1 }));
    const images = [], chocs = []; let rigole = false;
    const choc = (o, p, e) => {
      const dx = p.x - o.x, dy = p.y - o.y, d2 = dx * dx + dy * dy, s = o.r + p.r;
      if (d2 >= s * s || d2 === 0) return 0;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, w = (o.vx - p.vx) * nx + (o.vy - p.vy) * ny, ec = s - d, mt = o.m + p.m;
      o.x -= nx * ec * p.m / mt; o.y -= ny * ec * p.m / mt; p.x += nx * ec * o.m / mt; p.y += ny * ec * o.m / mt;
      if (w <= 0) return 0;
      const j = (1 + e) * w / (1 / o.m + 1 / p.m);
      o.vx -= j / o.m * nx; o.vy -= j / o.m * ny; p.vx += j / p.m * nx; p.vy += j / p.m * ny;
      return w;
    };
    for (let i = 0; i < 480 * 5; i++) {
      if (b.y < LOIN + 2) {
        if (!rigole && b.y > 5) b.vx += c * PASSE; // l'effet prend dans la deuxième moitié de la piste
        if (b.vy < 2.5) b.vy = 2.5; // une boule ne s'arrête jamais dans les quilles
        b.x += b.vx * PASSE; b.y += b.vy * PASSE;
        if (!rigole && (b.x > PISTE || b.x < -PISTE) && b.y < LOIN + .9) { rigole = true; chocs.push([i, 'rigole', 1]); b.x = b.x > 0 ? PISTE + .12 : -PISTE - .12; b.vx = 0; }
        if (!rigole) for (const p of q) { const w = choc(b, p, .5); if (w > .2) chocs.push([i, 'quille', w]); }
      }
      let bouge = b.y < LOIN + 2;
      for (let g = 0; g < q.length; g++) {
        const p = q[g], s2 = p.vx * p.vx + p.vy * p.vy;
        if (s2 > 1e-6) {
          bouge = true; const s = Math.sqrt(s2), f = Math.max(0, 1 - (p.t ? 5 : 3.5) * PASSE / s);
          if (!p.t && (s > .45 || (p.x - p.x0) * (p.x - p.x0) + (p.y - p.y0) * (p.y - p.y0) > .0012)) { p.t = PASSE; p.dx = p.vx / s; p.dy = p.vy / s; p.r = .08; } // elle bascule : couchée, elle balaie plus large
          p.vx *= f; p.vy *= f; p.x += p.vx * PASSE; p.y += p.vy * PASSE;
          if (p.x > .74 || p.x < -.74) { p.x = p.x > 0 ? .74 : -.74; p.vx *= -.45; }
          if (p.y > LOIN + 1.5) { p.y = LOIN + 1.5; p.vy *= -.25; }
        }
        if (p.t && p.t < 1) { p.t = Math.min(1, p.t + PASSE * 3.2); bouge = true; }
        for (let h = 0; h < g; h++) if (s2 > 1e-6 || q[h].vx || q[h].vy) { const w = choc(q[h], p, .6); if (w > .4) chocs.push([i, 'quille', w * .6]); }
      }
      if (i % 8 === 0) images.push([b.x, b.y, ...q.flatMap(p => [p.x, p.y, p.t, p.dx, p.dy])]);
      if (!bouge) break;
    }
    return { images, chocs, ids: q.map(p => p.k), tombees: q.filter(p => p.t > 0).map(p => p.k) };
  }

  // --- Dessin en perspective ---
  let el, zone, toile, ctx, W, H, ech, p, manche, vu, suite, passage = 0, place = 0, prise = null, anime = false, rideau = 0;
  const pause = ms => new Promise(f => setTimeout(f, ms));
  function proj(x, y) { const s = 1 / (1 + y * .135); return [W / 2 + x * s * W * .74, H * .1 + (H * .93 - H * .1) * (s - .34) / .66, s * W * .74]; }
  const poly = (f, ...pts) => { ctx.fillStyle = f; ctx.beginPath(); pts.forEach((q, i) => { const [x, y] = proj(...q); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.fill(); };
  const QUILLE = typeof Path2D === 'function' ? new Path2D('M-5-30C-9-22-4-16-7-8-12 2-11 16-7 26H7C11 16 12 2 7-8 4-16 9-22 5-30-1-35-3-35-5-30z') : null;
  function piste() {
    const f = LOIN + 1.7, b = -.6;
    poly('#a8300f', [-.8, b], [-.8, f], [.8, f], [.8, b]);
    poly('#7c2008', [-.76, b], [-.76, f], [-.53, f], [-.53, b]); poly('#7c2008', [.53, b], [.53, f], [.76, f], [.76, b]);
    poly('#f5b53d', [-PISTE, b], [-PISTE, f], [PISTE, f], [PISTE, b]);
    for (let k = 0; k < 7; k += 2) poly('#eda82c', [-PISTE + k * .15, b], [-PISTE + k * .15, f], [-PISTE + (k + 1) * .15, f], [-PISTE + (k + 1) * .15, b]);
    poly('#7a4a06', [-PISTE, 1.3], [-PISTE, 1.36], [PISTE, 1.36], [PISTE, 1.3]);
    for (let k = -3; k <= 3; k++) { const y = 4.6 - Math.abs(k) * .28; poly('#b8741a', [k * .14 - .022, y], [k * .14, y + .5], [k * .14 + .022, y]); }
    const [x0, y0, s] = proj(0, f); ctx.fillStyle = '#2e0800'; ctx.fillRect(x0 - s * .8, y0 - s * .62, s * 1.6, s * .62);
  }
  function quille(x, y, t, dx, dy, opacite = 1, haut = 0) {
    const [X, Y, s] = proj(x, y), k = s * .385 / 60, cote = Math.abs(dx);
    ctx.save(); ctx.globalAlpha = opacite; ctx.translate(X, Y - haut * s);
    if (t) { ctx.rotate((dx >= 0 ? 1 : -1) * t * Math.PI / 2 * Math.min(1, cote * 1.6 + .15)); ctx.scale(k, k * (1 - t * .5 * (1 - cote))); } else ctx.scale(k, k);
    ctx.translate(0, -26); ctx.fillStyle = '#fff8f0'; ctx.fill(QUILLE); ctx.fillStyle = '#2b49d1'; ctx.fillRect(-5.600, -17, 11.200, 4); ctx.fillStyle = '#e9d8c6'; ctx.fillRect(-7.600, 22, 15.200, 4); ctx.restore();
  }
  function boule(x, y, tour) {
    const [X, Y, s] = proj(x, y), r = s * RB * 1.15;
    ctx.fillStyle = '#0004'; ctx.beginPath(); ctx.ellipse(X, Y + r * .15, r * 1.05, r * .4, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#2b49d1'; ctx.beginPath(); ctx.arc(X, Y - r * .8, r, 0, 7); ctx.fill();
    ctx.fillStyle = '#101c5c'; for (const [a, o] of [[0, -.25], [0, .25], [.45, 0]]) { const v = tour + a, c = Math.cos(v); if (c > 0) { ctx.beginPath(); ctx.arc(X + o * r, Y - r * .8 - Math.sin(v) * r * .8, r * .13 * (0.4 + c * .6), 0, 7); ctx.fill(); } }
  }
  function repos(q, haut = 0) {
    ctx.clearRect(0, 0, W, H); piste();
    for (const k of [...q.debout].reverse()) quille(...QUILLES[k], 0, 0, 1, 1, haut);
    if (!q.fini) boule(q.tour ? place : 0, .9, 4.5);
    if (q.tour && prise?.haut) { const [x, y] = proj(place, 1.5), [x2, y2] = proj(place + prise.a * 4.5, 5); ctx.strokeStyle = '#2b49d1aa'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.setLineDash([2, 12]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]); }
  }
  /** Rejoue un lancer image par image, puis balaie les quilles couchées. */
  async function rouler(jet, avant, jeton) {
    const r = simuler(jet, avant); let c = 0;
    anime = true; Sons.jouer('roule', Math.min(1.4, LOIN / jet.v));
    await new Promise(fini => {
      const t0 = performance.now(), pas = t => {
        if (jeton !== passage) return fini();
        const k = Math.min(r.images.length - 1, Math.max(0, (t - t0) / 1000 * 60)), i = Math.floor(k), u = k - i, A = r.images[i], B = r.images[Math.min(i + 1, r.images.length - 1)], m = n => A[n] + (B[n] - A[n]) * u;
        let fort = 0; while (c < r.chocs.length && r.chocs[c][0] <= k * 8) { if (r.chocs[c][1] === 'rigole') Sons.jouer('rigole'); else fort = Math.max(fort, r.chocs[c][2]); c++; }
        if (fort) { Sons.jouer('quilles', Math.min(1, fort / 6)); if (fort > 3) vibrer(20); }
        ctx.clearRect(0, 0, W, H); piste();
        const objets = r.ids.map((_, n) => { const o = 2 + n * 5; return [m(o + 1), () => quille(m(o), m(o + 1), m(o + 2), B[o + 3], B[o + 4])]; });
        if (A[1] < LOIN + 1.6) objets.push([m(1), () => boule(m(0), m(1), m(1) * 5)]);
        objets.sort((a, b) => b[0] - a[0]).forEach(o => o[1]());
        if (k >= r.images.length - 1) return fini();
        requestAnimationFrame(pas);
      };
      requestAnimationFrame(pas);
    });
    if (jeton !== passage) return;
    await pause(250);
    for (let i = 1; i <= 10 && jeton === passage; i++) { // les quilles restées debout se relèvent, les autres disparaissent
      await new Promise(requestAnimationFrame); ctx.clearRect(0, 0, W, H); piste();
      const f = r.images.at(-1); r.ids.forEach((k, n) => { const o = 2 + n * 5, bas = r.tombees.includes(k); if (bas) quille(f[o], f[o + 1], f[o + 2], f[o + 3], f[o + 4], 1 - i / 10); else quille(...QUILLES[k], 0, 0, 1); });
    }
    anime = false;
  }

  function monter(e, partie) {
    el = e; el.classList.add('plat'); manche = null; p = null; prise = null; anime = false; place = 0; suite = Promise.resolve();
    vu = partie.evts.at(-1)?.n ?? 0;
    el.innerHTML = `${entete()}<div class="feuilles"></div><div class="zone"><canvas></canvas></div><div class="etat"><div aria-live="polite"><b></b><small></small></div></div><p class="bulle autre"></p><p class="bulle moi"></p><p class="banniere"></p>${reactions()}${fin()}`;
    zone = el.querySelector('.zone'); toile = zone.querySelector('canvas'); ctx = toile.getContext('2d');
    zone.onpointerdown = appui; zone.onpointermove = bouge; zone.onpointerup = lache; zone.onpointercancel = () => { prise = null; if (p && !anime) repos(p); };
    addEventListener('resize', redim);
  }
  function taille() { const d = Math.min(3, devicePixelRatio || 1); W = zone.clientWidth; H = zone.clientHeight; toile.width = W * d; toile.height = H * d; toile.style.width = W + 'px'; toile.style.height = H + 'px'; ctx.setTransform(d, 0, 0, d, 0, 0); ech = W * .74 / (1 + .9 * .135); }
  const redim = () => { if (p) { taille(); if (!anime) repos(p); } };
  const demonter = () => { passage++; removeEventListener('resize', redim); p = null; };

  // --- Geste : on glisse de côté pour placer la boule, puis vers le haut pour lancer ; un geste courbe donne de l'effet ---
  function appui(e) { if (!p?.tour || anime || attente) return; zone.setPointerCapture(e.pointerId); prise = { x0: e.clientX, y0: e.clientY, place, pts: [[e.clientX, e.clientY, e.timeStamp]], haut: false, a: 0 }; }
  function bouge(e) {
    if (!prise) return;
    const pts = prise.pts; for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) pts.push([c.clientX, c.clientY, c.timeStamp]);
    const dx = e.clientX - prise.x0, dy = prise.y0 - e.clientY;
    if (!prise.haut && dy > 24) { prise.haut = pts.length - 1; }
    if (!prise.haut) place = Math.max(-.4, Math.min(.4, prise.place + dx / ech));
    else { if (dy < 12) { prise.haut = false; prise.place = place; prise.x0 = e.clientX; prise.y0 = e.clientY; prise.pts = [pts.at(-1)]; } else prise.a = angle(pts.slice(prise.haut)); }
    repos(p);
  }
  const angle = s => { const [x0, y0] = s[0], [x1, y1] = s.at(-1); return Math.max(-.085, Math.min(.085, (x1 - x0) / Math.max(40, y0 - y1) * .17)); };
  function lache() {
    const g = prise; prise = null;
    if (!g || !p) return;
    const s = g.haut ? g.pts.slice(g.haut) : [], der = s.at(-1);
    const rec = s.filter(q => der[2] - q[2] < 130), dh = rec.length > 1 ? rec[0][1] - der[1] : 0, dt = rec.length > 1 ? Math.max(8, der[2] - rec[0][2]) : 1, vit = dh / dt; // pixels par milliseconde
    if (!g.haut || g.y0 - der[1] < 50 || vit < .25) { if (g.haut) dire('Lance vers le haut, d’un geste vif.'); return repos(p); }
    const mi = s[s.length >> 1], [x0, y0] = s[0], h = Math.max(30, y0 - der[1]), fleche = s.length > 3 ? (mi[0] - (x0 + (der[0] - x0) * (y0 - mi[1]) / h)) / h : 0; // écart à la ligne droite
    const net = v => Math.round(v * 1e4) / 1e4;
    envoyerJet({ x: net(place), a: net(angle(s) + Math.max(-.06, Math.min(.06, fleche * .35))), v: net(Math.max(6.5, Math.min(13, 6 + vit * 3.2))), c: net(Math.max(-2.2, Math.min(2.2, -fleche * 11))) });
  }
  function envoyerJet(jet) {
    const avant = p.debout, { tombees } = simuler(jet, avant), jeton = passage;
    vibrer(12); vu++; anime = true;
    poserTexte(el.querySelector('.etat b'), 'C’est parti !'); poserTexte(el.querySelector('.etat small'), '');
    suite = suite.then(() => rouler(jet, avant, jeton)).then(async () => { for (let i = 0; i < 400 && attente && jeton === passage; i++) await pause(20); if (jeton === passage && p) verdict(p.evts.find(e => e.n === vu)); });
    jouer('bowling', { ...jet, tombees });
  }
  function verdict(e) {
    if (!e) return;
    if (e.quoi === 'strike') { banniere('Strike !'); Sons.jouer('zou'); vibrer([30, 40, 80]); }
    else if (e.quoi === 'spare') { banniere('Spare !'); Sons.jouer('rejoue'); }
    else { banniere(e.quoi === 'rien' ? 'Raté…' : `${e.tombees.length} quille${e.tombees.length > 1 ? 's' : ''}`); }
  }

  const marque = (c, k) => { const v = c[k]; if (v === undefined) return ''; if (v === 10 && (k === 0 || c[k - 1] === 10 || c[k - 2] !== undefined && c[k - 2] !== 10 && c[k - 1] + c[k - 2] === 10)) return 'X'; if (k && c[k - 1] !== 10 && c[k - 1] + v === 10 && !(k === 2 && c[0] + c[1] === 10)) return '/'; return v || '–'; };
  function feuille(q) {
    const h = [0, 1].map(j => `<div class="ligne-f ${j ? 'autre' : 'moi'}"><b>${esc(j ? S.autre : 'Toi')}</b><ol style="--nb:${q.nb}">${Array.from({ length: q.nb }, (_, k) => { const f = q.feuilles[j], c = f[k] || [], t = q.cumuls[j][k], ici = !q.fini && (j ? !q.tour : q.tour) && k === f.length - (f.length && !finiC(f.at(-1), f.length === q.nb) ? 1 : 0); return `<li class="${ici ? 'ici' : ''}"><span>${[0, 1, 2].map(n => marque(c, n)).join('') || '&nbsp;'}</span><em>${t ?? '&nbsp;'}</em></li>`; }).join('')}</ol></div>`).join('');
    const f = el.querySelector('.feuilles'); if (f.h !== h) f.innerHTML = f.h = h;
  }
  const finiC = (c, der) => der ? c.length === 3 || c.length === 2 && c[0] + c[1] < 10 : c.length === 2 || c[0] === 10;

  function maj(q) {
    if (!q || !el) return;
    const neuve = manche !== q.id, tourne = p && !p.tour && q.tour, n = q.evts.at(-1)?.n ?? 0;
    p = q;
    if (neuve) { if (manche) passage++; manche = q.id; suite = Promise.resolve(); anime = false; vu = n; place = 0; taille(); return finir(q); }
    const jeton = passage, neufs = q.evts.filter(e => e.n > vu);
    vu = n;
    for (const e of neufs) suite = suite.then(async () => { if (jeton !== passage) return; await rouler(e, e.avant, jeton); if (jeton === passage) { verdict(e); await pause(500); } });
    suite = suite.then(() => { if (jeton === passage && p === q) finir(q, tourne); });
    majEntete(el, q, 'En ligne');
  }
  function finir(q, son) {
    anime = false; majEntete(el, q, 'En ligne'); feuille(q);
    if (!prise) { if (!q.tour) place = 0; repos(q); }
    const t = el.querySelector('.etat'), plein = q.debout.length === 10, [a, b] = q.cumuls.map(c => c.at(-1) || 0);
    poserTexte(t.querySelector('b'), q.fini ? 'Manche finie' : q.tour ? 'À toi' : S.autre);
    poserTexte(t.querySelector('small'), q.fini ? `${a} à ${b}` : q.tour ? (plein ? 'Place la boule, puis lance vers le haut' : `Encore ${q.debout.length} quille${q.debout.length > 1 ? 's' : ''}`) : S.present ? 'Prépare son lancer' : 'Hors ligne, la partie attend');
    if (son && !document.hidden) { vibrer(20); Sons.jouer('tour'); }
    majFin(el, q);
  }
  return { monter, maj, demonter, couleur: () => '#f5512b', simuler, envoyerJet };
})();
