'use strict';
JEUX.flechettes = (() => {
  const SECTEURS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  const DARD = '<svg viewBox="-30 -4 34 60" aria-hidden="true"><path d="M0 0L-9 19" stroke="#8b8e99" stroke-width="2.600" stroke-linecap="round"/><path d="M-7 15L-14.500 31" stroke="#17181c" stroke-width="5.500" stroke-linecap="round"/><path d="M-13 28l8 9-5 12-8-7zM-13 28l-11 1-2 13 8 0z" fill="#2b49d1"/></svg>';
  let el, zone, p, manche, vu, R, cx, cy, vise = null, boucle = 0, suite, passage = 0, enVol = 0;
  const pause = ms => new Promise(f => setTimeout(f, ms));

  function monter(e, partie) {
    el = e; el.classList.add('plat'); manche = null; p = null; vise = null; suite = Promise.resolve(); enVol = 0;
    vu = partie.evts.at(-1)?.n ?? 0;
    el.innerHTML = `${entete()}<div class="restes"><div class="moi"><span>Toi</span><b></b></div><div class="autre"><b></b><span>${esc(S.autre)}</span></div></div><div class="zone"></div><div class="etat"><div aria-live="polite"><b></b><small></small></div><div class="volee" aria-label="Volée"><i></i><i></i><i></i></div></div><p class="bulle autre"></p><p class="bulle moi"></p><p class="banniere"></p>${reactions()}${fin()}`;
    zone = el.querySelector('.zone');
    zone.onpointerdown = appui; zone.onpointermove = bouge; zone.onpointerup = lache; zone.onpointercancel = () => { vise = null; };
    addEventListener('resize', redim);
  }
  const redim = () => { if (p) { cible(); volee(p); } };
  const demonter = () => { passage++; cancelAnimationFrame(boucle); removeEventListener('resize', redim); p = null; vise = null; };

  function cible() {
    const W = zone.clientWidth, H = zone.clientHeight; R = Math.min(W / 2 - 30, H / 2 - 28); cx = W / 2; cy = Math.min(H / 2, R + 34);
    const pt = (r, a) => `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`, q = Math.PI / 20;
    const part = (k, r0, r1, f) => { const a = k * 2 * q; return `<path fill="${f}" d="M${pt(r0, a - q)}L${pt(r1, a - q)}A${r1} ${r1} 0 0 1 ${pt(r1, a + q)}L${pt(r0, a + q)}A${r0} ${r0} 0 0 0 ${pt(r0, a - q)}z"/>`; };
    const d = SECTEURS.map((n, k) => { const c = k % 2; return part(k, 14, 57, c ? '#fff3ee' : '#6d0e2b') + part(k, 57, 66, c ? '#2b49d1' : '#f5512b') + part(k, 66, 91, c ? '#fff3ee' : '#6d0e2b') + part(k, 91, 100, c ? '#2b49d1' : '#f5512b') + `<text x="${(Math.sin(k * 2 * q) * 109).toFixed(1)}" y="${(-Math.cos(k * 2 * q) * 109 + 4.200).toFixed(1)}">${n}</text>`; }).join('');
    zone.innerHTML = `<svg class="cible" aria-hidden="true" viewBox="-122 -122 244 244" style="left:${cx - R * 1.22}px;top:${cy - R * 1.22}px;width:${R * 2.44}px"><circle cy="4" r="117" fill="#2a0413"/><circle r="117" fill="#4a0a22"/>${d}<circle r="15" fill="#2b49d1"/><circle r="6.500" fill="#f5512b"/></svg><div class="dards"></div><svg class="mire" viewBox="-40 -40 80 80" aria-hidden="true" hidden><circle r="25"/><path d="M0-38v20M0 18v20M-38 0h20M18 0h20"/><circle r="2.500" class="pt"/></svg>`;
  }

  // --- Viser : la mire flotte au-dessus du doigt et tremble. On lâche pour lancer ---
  const ou = e => { const r = zone.getBoundingClientRect(); return [(e.clientX - r.left - cx) / R, (e.clientY - r.top - cy) / R]; };
  function appui(e) {
    if (!p?.tour || enVol || e.button) return;
    zone.setPointerCapture(e.pointerId);
    const [x, y] = ou(e); vise = { x, y, t: performance.now(), a: Math.random() * 6, b: Math.random() * 6 };
    cancelAnimationFrame(boucle); mire();
  }
  const bouge = e => { if (vise) [vise.x, vise.y] = ou(e); };
  function point(t) {
    const s = (t - vise.t) / 1000, tremble = .035 + .075 * Math.exp(-s * 2.2) + Math.max(0, s - 2.5) * .025; // on se stabilise, puis le bras fatigue
    return [vise.x + Math.sin(s * 3.1 + vise.a) * tremble + Math.sin(s * 7.3 + vise.b) * tremble * .35, vise.y - 62 / R + Math.cos(s * 2.3 + vise.b) * tremble + Math.sin(s * 6.1 + vise.a) * tremble * .35];
  }
  function mire() {
    const m = zone.querySelector('.mire'); if (!m) return;
    m.toggleAttribute('hidden', !vise); if (!vise) return;
    const [x, y] = point(performance.now()); m.style.transform = `translate(${cx + x * R - 40}px,${cy + y * R - 40}px)`;
    boucle = requestAnimationFrame(mire);
  }
  function lache() {
    if (!vise) return;
    const net = v => Math.round(Math.max(-2.9, Math.min(2.9, v)) * 1e4) / 1e4, [x, y] = point(performance.now()).map(net), jeton = passage;
    vise = null; mire();
    if (attente) return;
    vibrer(12); enVol++; vu++;
    const num = vu;
    suite = suite.then(() => voler(x, y, true, jeton)).then(async () => { // le verdict arrive pendant le vol, ou juste après
      for (let i = 0; i < 400 && jeton === passage && !p.evts.some(e => e.n === num) && attente; i++) await pause(20);
      const e = p?.evts.find(e => e.n === num); if (jeton === passage && e) impact(e);
      enVol = Math.max(0, enVol - 1);
    });
    jouer('flechettes', { x, y });
  }

  function planter(x, y) { const d = document.createElement('div'); d.className = 'dard'; d.innerHTML = DARD; d.style.transform = `translate(${cx + x * R}px,${cy + y * R}px)`; zone.querySelector('.dards').append(d); return d; }
  async function voler(x, y, moi, jeton) {
    if (jeton !== passage) return;
    if (zone.querySelector('.dards').dataset.vieux) { zone.querySelector('.dards').innerHTML = ''; delete zone.querySelector('.dards').dataset.vieux; }
    Sons.jouer('lance');
    const d = planter(x, y), fin = d.style.transform;
    if (!calme.matches) await d.animate([{ transform: `translate(${cx + x * R * .4 + 30}px,${zone.clientHeight + 90}px) scale(4.500)`, opacity: .9 }, { transform: fin, opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.3,.2,.7,1)' }).finished.catch(() => {});
    if (jeton !== passage) return;
    if (moi) vibrer(15);
    d.firstElementChild.animate([{ rotate: '0deg' }, { rotate: '5deg' }, { rotate: '-4deg' }, { rotate: '0deg' }], 200);
  }
  const libelle = f => !f.m ? 'Raté' : f.s === 25 ? (f.m === 2 ? 'Centre' : 'Bulle') : (f.m === 3 ? 'T' : f.m === 2 ? 'D' : '') + f.s;
  function impact(e) {
    const pts = e.s * e.m;
    Sons.jouer(pts ? 'plante' : 'passe');
    const t = document.createElement('b'); t.className = 'pts'; t.textContent = pts ? `+${pts}` : 'Raté'; t.style.left = cx + e.x * R + 'px'; t.style.top = cy + e.y * R + 'px'; zone.append(t); setTimeout(() => t.remove(), 900);
    if (e.creve) { banniere(e.j ? 'Dépassé !' : `${S.autre} dépasse`); Sons.jouer('contre'); }
    else if (e.m === 3 && e.s > 14 || e.s === 25 && e.m === 2) { banniere(e.s === 25 ? 'En plein centre !' : `Triple ${e.s} !`); Sons.jouer('rejoue'); }
    else if (e.k === 3 && e.total >= 60) banniere(`Volée de ${e.total}`);
    chiffres(e);
  }
  function chiffres(e) { const r = el.querySelector(e.j ? '.restes .moi b' : '.restes .autre b'); poserTexte(r, String(e.reste)); r.animate([{ scale: 1.2 }, { scale: 1 }], 220); puces(p, e); }
  function puces(q, e) { const f = q.volee.f.slice(0, e ? e.k : 3); el.querySelectorAll('.volee i').forEach((i, k) => { poserTexte(i, f[k] ? libelle(f[k]) : ''); i.className = f[k] ? 'mis' : ''; }); }
  function volee(q) { const d = zone.querySelector('.dards'); d.innerHTML = ''; q.volee.f.forEach(f => planter(f.x, f.y)); if (q.volee.finie) d.dataset.vieux = 1; else delete d.dataset.vieux; puces(q); }

  function maj(q) {
    if (!q || !el) return;
    const neuve = manche !== q.id, tourne = p && !p.tour && q.tour, n = q.evts.at(-1)?.n ?? 0;
    p = q;
    if (neuve) { if (manche) passage++; manche = q.id; suite = Promise.resolve(); enVol = 0; vu = n; cible(); volee(q); return finir(q); }
    const jeton = passage, neufs = q.evts.filter(e => e.n > vu);
    vu = n;
    for (const e of neufs) suite = suite.then(async () => { if (jeton !== passage) return; await voler(e.x, e.y, false, jeton); if (jeton === passage) impact(e); await pause(250); });
    suite = suite.then(() => { if (jeton === passage && p === q) finir(q, tourne); });
    majEntete(el, q, S.present ? 'En ligne' : '');
  }
  function finir(q, son) {
    majEntete(el, q, 'En ligne');
    const t = el.querySelector('.etat'), [a, b] = q.restes, d = zone.querySelector('.dards');
    if (d.children.length !== q.volee.f.length) volee(q);
    if (q.volee.finie) d.dataset.vieux = 1;
    poserTexte(el.querySelector('.restes .moi b'), String(a)); poserTexte(el.querySelector('.restes .autre b'), String(b));
    el.querySelector('.restes .moi').classList.toggle('actif', q.tour); el.querySelector('.restes .autre').classList.toggle('actif', !q.tour && !q.fini);
    puces(q);
    poserTexte(t.querySelector('b'), q.fini ? 'Manche finie' : q.tour ? 'À toi' : S.autre);
    const f = 3 - (q.volee.finie ? 0 : q.volee.f.length);
    poserTexte(t.querySelector('small'), q.fini ? '' : q.tour ? (f < 3 ? `Encore ${f} fléchette${f > 1 ? 's' : ''}` : 'Vise, puis lâche') : S.present ? 'Vise la cible' : 'Hors ligne, la partie attend');
    if (son && !document.hidden) { vibrer(20); Sons.jouer('tour'); }
    majFin(el, q);
  }
  return { monter, maj, demonter, couleur: () => '#f7c3cf' };
})();
