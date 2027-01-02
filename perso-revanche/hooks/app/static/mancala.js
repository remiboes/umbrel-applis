'use strict';
// Mancala : les 48 graines existent toute la manche. Un coup est un trajet, joué de la même façon sur les deux téléphones.
JEUX.mancala = (() => {
  const TEINTES = ['#f5b53d', '#f5512b', '#cfe8ef', '#f08fab'], PAS = 190;
  let el, zone, p, manche, vu, trous, geo, suite, taille, passage = 0;
  const pause = ms => new Promise(f => setTimeout(f, calme.matches ? 0 : ms));

  function monter(e, partie) {
    el = e; el.classList.add('plat'); manche = null; taille = ''; p = null; suite = Promise.resolve();
    vu = partie.evts.at(-1)?.n ?? 0;
    el.innerHTML = `${entete()}<div class="zone"></div><div class="etat"><div aria-live="polite"><b></b><small></small></div></div><p class="bulle autre"></p><p class="bulle moi"></p><p class="banniere"></p>${reactions()}${fin()}`;
    zone = el.querySelector('.zone');
    el.onclick = clic; addEventListener('resize', redim);
  }
  const redim = () => { if (p) { taille = ''; poserTout(p); } };
  const demonter = () => { passage++; removeEventListener('resize', redim); el.onclick = null; p = null; };

  // Mes trous descendent à gauche vers mon grenier, en bas. Ceux de l'autre remontent à droite vers le sien.
  function dessiner() {
    const W = zone.clientWidth, H = zone.clientHeight, g = Math.min(84, H * .15), l = (W - 28 - 20 - 84) / 2, h = (H - 6 - 2 * g - 20 - 8) / 6;
    geo = Array.from({ length: 14 }, (_, k) => k === 6 ? { x: W / 2, y: H - 16 - g / 2, l: W - 48, h: g } : k === 13 ? { x: W / 2, y: 10 + g / 2, l: W - 48, h: g }
      : k < 6 ? { x: 24 + l / 2, y: 14 + g + h * (k + .5), l, h: h - 8 } : { x: W - 24 - l / 2, y: 14 + g + h * (12 - k + .5), l, h: h - 8 });
    zone.innerHTML = '<div class="planche"></div>' + geo.map((r, k) => `<${k < 6 ? 'button' : 'div'} class="trou" data-trou="${k}" style="left:${r.x - r.l / 2}px;top:${r.y - r.h / 2}px;width:${r.l}px;height:${r.h}px;border-radius:${r.h / 2}px"></${k < 6 ? 'button' : 'div'}>`).join('')
      + geo.map((r, k) => `<span class="compte${k % 7 === 6 ? ' gr' : ''}" style="left:${k % 7 === 6 ? r.x + r.l / 2 - 38 : W / 2 + (k < 6 ? -22 : 22)}px;top:${r.y}px"></span>`).join('');
  }
  /** La n-ième graine d'un trou : en spirale, serrée quand il y en a beaucoup. */
  function coin(k, n) {
    const r = geo[k], gr = k % 7 === 6, a = n * 2.4, d = Math.sqrt(n + .4), m = gr ? 6.5 : 4;
    const x = Math.cos(a) * d / m * 1.25, y = Math.sin(a) * d / m, f = Math.max(1, Math.hypot(x, y) / .95);
    return [r.x + (gr ? -24 : 0) + x / f * (r.l / 2 - (gr ? 46 : 14)), r.y + y / f * (r.h / 2 - 13) + 2];
  }
  function mettre(g, k, n, haut = 0) { const [x, y] = coin(k, n); g.at = [x, y]; g.style.transform = `translate(${x - 10}px,${y - 10 - haut}px)`; }
  function aller(g, k, n, ms, saut = 26) {
    const [x0, y0] = g.at, [x, y] = coin(k, n); g.at = [x, y];
    g.style.transform = `translate(${x - 10}px,${y - 10}px)`; g.style.zIndex = 10 + n;
    if (!calme.matches) g.animate([{ transform: `translate(${x0 - 10}px,${y0 - 10}px)` }, { transform: `translate(${(x0 + x) / 2 - 10}px,${(y0 + y) / 2 - 10 - saut}px) scale(1.25)` }, { transform: `translate(${x - 10}px,${y - 10}px)` }], { duration: ms, easing: 'ease-in-out' });
  }
  const graines = n => `${n} graine${n > 1 ? 's' : ''}`;
  const compter = () => zone.querySelectorAll('.compte').forEach((c, k) => poserTexte(c, String(trous[k].length)));

  function poserTout(q) {
    const t = `${el.clientWidth}x${el.clientHeight}`;
    if (t !== taille) { taille = t; dessiner(); }
    zone.querySelectorAll('.graine').forEach(g => g.remove());
    let n = 0;
    trous = q.trous.map((nb, k) => Array.from({ length: nb }, (_, i) => { const g = document.createElement('i'); g.className = 'graine'; g.style.background = TEINTES[(n++ * 7 + (n >> 2)) % 4]; zone.append(g); mettre(g, k, i); return g; }));
    compter();
  }

  /** Joue un coup à l'écran. base : 0 pour moi, 7 pour l'autre. */
  async function semer(trou, base, prise, jeton) {
    const mien = base + 6, sien = (mien + 7) % 14;
    let c = base + trou; const main = trous[c]; trous[c] = []; compter();
    let n = 0;
    for (const g of main) {
      do c = (c + 1) % 14; while (c === sien);
      aller(g, c, trous[c].length, 240); trous[c].push(g);
      const la = c; n++;
      setTimeout(() => { if (jeton === passage) { Sons.jouer(la === mien ? 'grenier' : 'graine', n); if (!base) vibrer(5); compter(); } }, calme.matches ? 0 : 190);
      await pause(PAS); if (jeton !== passage) return;
    }
    await pause(160); if (jeton !== passage) return;
    if (prise && c >= base && c < mien && trous[c].length === 1 && trous[12 - c].length) {
      const pris = [...trous[c], ...trous[12 - c]]; trous[c] = []; trous[12 - c] = [];
      Sons.jouer('prise'); vibrer(base ? 50 : 25); banniere(base ? `${S.autre} en prend ${pris.length - 1}` : `+${pris.length} pour toi`);
      pris.forEach(g => { aller(g, mien, trous[mien].length, 480, 50); trous[mien].push(g); }); await pause(480); if (jeton !== passage) return; compter();
    } else if (c === mien && p.fini === null) banniere(base ? `${S.autre} rejoue` : 'Tu rejoues !');
    for (const a of [0, 7]) if (trous.slice(a, a + 6).every(t => !t.length)) { // un côté est vide : chacun rentre ses graines
      let reste = 0;
      for (const b of [0, 7]) for (let k = b; k < b + 6; k++) { trous[k].forEach(g => { reste++; aller(g, b + 6, trous[b + 6].length, 600, 40); trous[b + 6].push(g); }); trous[k] = []; }
      if (reste) { Sons.jouer('prise'); await pause(620); if (jeton !== passage) return; compter(); }
      break;
    }
  }

  /** Les coups s'enchaînent dans l'ordre ; les textes changent quand la dernière graine est tombée. */
  function maj(q) {
    if (!q || !el) return;
    const neuve = manche !== q.id, tourne = p && !p.tour && q.tour, n = q.evts.at(-1)?.n ?? 0;
    p = q;
    if (neuve) { if (manche) passage++; manche = q.id; suite = Promise.resolve(); vu = n; poserTout(q); return finir(q); }
    const jeton = passage, neufs = q.evts.filter(e => e.n > vu);
    vu = n;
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
    zone.querySelectorAll('button.trou').forEach((b, k) => { b.classList.toggle('libre', q.tour && q.trous[k] > 0); b.setAttribute('aria-label', `Trou ${k + 1}, ${q.trous[k]} graines`); });
    if (son && !document.hidden) { vibrer(20); Sons.jouer('tour'); }
    majFin(el, q);
  }

  function clic(ev) {
    const b = ev.target.closest('button.trou.libre'); if (!b || !p?.tour || attente) return;
    vibrer(8);
    zone.querySelectorAll('.libre').forEach(x => x.classList.remove('libre'));
    const jeton = passage, prise = p.options.prise;
    vu++; // mon coup part à l'écran sans attendre le serveur
    suite = suite.then(() => semer(+b.dataset.trou, 0, prise, jeton));
    jouer('mancala', { trou: +b.dataset.trou });
  }
  return { monter, maj, demonter, couleur: () => '#dce6cf' };
})();
