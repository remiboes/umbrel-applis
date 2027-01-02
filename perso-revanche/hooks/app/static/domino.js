'use strict';
// Dominos : un élément par domino, qui va de la pioche à la main, puis à la chaîne. La chaîne serpente et se réduit pour tenir à l'écran.
JEUX.domino = (() => {
  const L = 48, H = 96, RANG = 5.5; // largeur d'un rang, en largeurs de domino de part et d'autre du centre
  let el, zone, p, manche, vu, pieces, choix = null;
  const POINTS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function dessin(d) {
    const moitie = (n, y) => (POINTS[n] || []).map(k => `<circle cx="${12 + k % 3 * 12}" cy="${y + 12 + Math.floor(k / 3) * 12}" r="4.600"/>`).join('');
    return `<svg viewBox="0 0 48 96" aria-hidden="true"><rect x="1" y="5" width="46" height="93" rx="10" fill="#b87410"/><rect x="1" y="1" width="46" height="93" rx="10" fill="#fff8ea"/>${d ? `<path d="M9 47.500h30" stroke="#2b1a00" stroke-width="2"/><g fill="#2b1a00">${moitie(d[0], 0)}${moitie(d[1], 47)}</g>` : '<circle cx="19" cy="47.500" r="9" fill="#f5512b"/><circle cx="29" cy="47.500" r="9" fill="#2b49d1" opacity=".85"/>'}</svg>`;
  }
  const nomDom = d => `${d[0]} et ${d[1]}`, cle = d => d.join('-');

  function monter(e, partie) {
    el = e; el.classList.add('plat'); manche = null; p = null; choix = null; pieces = new Map();
    vu = partie.evts.at(-1)?.n ?? 0;
    el.innerHTML = `${entete()}<div class="marque"><div class="moi"><span>Toi</span><b></b></div><small></small><div class="autre"><b></b><span>${esc(S.autre)}</span></div></div><div class="zone"></div><div class="etat"><div aria-live="polite"><b></b><small></small></div><button class="action"></button></div><p class="bulle autre"></p><p class="bulle moi"></p><p class="banniere"></p>${reactions()}${fin()}`;
    zone = el.querySelector('.zone');
    el.onclick = clic; addEventListener('resize', redim);
  }
  const redim = () => { if (p) ranger(p); };
  const demonter = () => { removeEventListener('resize', redim); el.onclick = null; p = null; };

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

  const place = (e, x, y, r, s, z) => { e.style.transform = `translate3d(${x - L / 2}px,${y - H / 2}px,0) rotate(${r}deg) scale(${s})`; e.style.zIndex = z; };
  function piece(k, d, depart) {
    let e = pieces.get(k);
    if (!e) {
      e = document.createElement('button'); e.className = 'dom'; e.innerHTML = dessin(d); e.tabIndex = -1;
      place(e, ...depart); e.neuf = true; zone.append(e); pieces.set(k, e);
    }
    e.vit = true; return e;
  }

  function ranger(q) {
    const W = zone.clientWidth, Hz = zone.clientHeight, neuf = manche !== `${q.id}-${q.donne}`;
    if (neuf) { zone.textContent = ''; pieces.clear(); manche = `${q.id}-${q.donne}`; choix = null; Sons.jouer('distribue'); }
    for (const e of pieces.values()) e.vit = false;
    const nb = q.main.length, rangs = nb > 7 ? 2 : 1, par = Math.ceil(nb / rangs), sm = rangs === 2 ? Math.min(.78, (W - 20) / par / 52) : Math.min(1, (W - 20) / Math.max(par, 7) / 51), hm = H * sm;
    const hautMain = Hz - rangs * (hm + 8) - 4, hautAutre = 46, pioche = [W - 24, -30, 0, .5, 1], places = [], autre = [W / 2, 18, 90, .5, 5];
    // la chaîne, au milieu, aussi grande que possible
    const { r, libres } = serpent(q.chaine, q.debut), tous = [...r, ...Object.values(libres)];
    const x0 = Math.min(0, ...tous.map(c => c.x)) - 1.1, x1 = Math.max(0, ...tous.map(c => c.x)) + 1.1, y0 = Math.min(0, ...tous.map(c => c.y)) - 1.1, y1 = Math.max(0, ...tous.map(c => c.y)) + 1.1;
    const u = Math.min((W - 12) / Math.max(9, x1 - x0), (hautMain - hautAutre - 24) / (y1 - y0), 42), cx = W / 2 - (x0 + x1) / 2 * u, cy = (hautAutre + hautMain - 14) / 2 - (y0 + y1) / 2 * u;
    q.chaine.forEach((d, n) => { const t = [Math.min(...d), Math.max(...d)], c = r[n], e = piece(cle(t), t, autre); places.push([e, cx + c.x * u, cy + c.y * u, c.r + (d[0] > d[1] ? 180 : 0), u * .97 / L, 10 + n]); e.className = 'dom'; });
    // ma main
    [...q.main].sort((a, b) => a.d[0] + a.d[1] - b.d[0] - b.d[1] || a.d[0] - b.d[0]).forEach((m, n) => {
      const rang = Math.floor(n / par), k = rang ? nb - par : par, t = n - rang * par - (k - 1) / 2, e = piece(cle(m.d), m.d, pioche), pas = Math.min(L * sm + 6, (W - 20) / par), leve = m.c && q.tour;
      places.push([e, W / 2 + t * pas, hautMain + hm / 2 + rang * (hm + 8) - (leve ? 8 : 0) - (choix === cle(m.d) ? 8 : 0), 0, sm, 40 + n]);
      e.className = `dom main${leve ? ' jouable' : q.tour ? ' sombre' : ''}`; e.tabIndex = 0; e.d = m; e.setAttribute('aria-label', nomDom(m.d));
    });
    // la main de l'autre : des dos, puis ses dominos en fin de manche
    const sien = Array.isArray(q.autre) ? q.autre : Array(q.autre).fill(null), pa = Math.min(30, (W - 60) / Math.max(1, sien.length));
    sien.forEach((d, n) => { const e = piece(d ? cle(d) : 'dos' + n, d, d ? [W / 2, 18, 0, .5, 5] : pioche); e.className = 'dom'; places.push([e, W / 2 + (n - (sien.length - 1) / 2) * pa, 20, 0, .48, 5 + n]); });
    void zone.offsetWidth;
    let n = 0;
    for (const [e, ...a] of places) { e.style.transitionDelay = e.neuf && a[4] >= 40 ? `${n++ * 55}ms` : '0s'; e.neuf = false; place(e, ...a); }
    for (const [k, e] of pieces) if (!e.vit) { pieces.delete(k); e.remove(); }
    zone.querySelectorAll('.bout').forEach(b => b.remove());
    if (choix) for (const c of ['g', 'd']) {
      const l = libres[c], b = document.createElement('button'), [w, h] = l.v ? [u, 2 * u] : [2 * u, u];
      b.className = 'bout'; b.dataset.cote = c; b.setAttribute('aria-label', c === 'g' ? 'Poser à ce bout-ci' : 'Poser à l’autre bout');
      b.style.cssText = `width:${w}px;height:${h}px;left:${cx + l.x * u - w / 2}px;top:${cy + l.y * u - h / 2}px;z-index:60`; zone.append(b);
    }
  }

  const pts = n => `${n} point${n > 1 ? 's' : ''}`;
  function conseil(q) {
    const d = q.evts.at(-1), ok = q.main.some(m => m.c), nom = S.autre;
    if (q.fini) return q.restes ? `${pts(q.restes[0])} en main contre ${q.restes[1]}` : '';
    if (q.pause) return q.pause.g === 'nul' ? `Égalité, ${pts(q.restes[0])} partout` : `${q.pause.g === 'moi' ? 'Tu marques' : `${nom} marque`} ${pts(q.pause.pts)}`;
    if (!q.tour) return !S.present ? 'Hors ligne, la partie attend' : d?.t === 'pioche' && d.j ? 'Tu as pioché' : 'Joue en ce moment';
    if (choix) return 'Choisis un des deux bouts';
    if (!ok) return 'Rien ne va, pioche';
    if (d?.t === 'passe' && !d.j) return `${S.autre} ne peut pas jouer, à toi encore`;
    if (d?.t === 'pioche' && !d.j) return `${S.autre} a pioché ${d.nb > 1 ? d.nb + ' dominos' : ''}`;
    return q.chaine.length ? 'Pose un domino levé' : 'Pose le premier domino';
  }

  function maj(q) {
    if (!q || !el) return;
    const tourne = p && !p.tour && q.tour, neuve = p && p.id !== q.id;
    if (neuve) vu = 0;
    if (!q.tour) choix = null;
    p = q; ranger(q);
    for (const e of q.evts) if (e.n > vu) {
      if (e.t === 'pose' && !e.j) Sons.jouer('domino');
      if (e.t === 'pioche' && !e.j) Sons.jouer('pioche', e.nb);
      if (e.t === 'passe') { banniere(e.j ? 'Tu passes' : `${S.autre} passe`); Sons.jouer('passe'); }
      if (e.t === 'donne') banniere(`Donne ${q.donne}`);
      if (e.t === 'bloque') { banniere('Jeu bloqué'); Sons.jouer('passe'); }
    }
    vu = Math.max(vu, q.evts.at(-1)?.n ?? 0);
    const n = Array.isArray(q.autre) ? q.autre.length : q.autre;
    majEntete(el, q, `${n} domino${n > 1 ? 's' : ''}`);
    const t = el.querySelector('.etat'), b = t.querySelector('.action');
    poserTexte(t.querySelector('b'), q.fini ? 'Partie finie' : q.pause ? (q.pause.g === 'moi' ? 'Gagné !' : q.pause.g === 'nul' ? 'Donne nulle' : 'Perdu…') : q.tour ? 'À toi' : S.autre);
    poserTexte(t.querySelector('small'), conseil(q));
    b.hidden = !!q.fini; b.classList.toggle('suite', !!q.pause); b.disabled = !q.pause && (!q.tour || !q.pioche || q.main.some(m => m.c));
    poserTexte(b, q.pause ? 'Donne suivante' : q.pioche ? `Piocher (${q.pioche})` : 'Pioche vide');
    if (tourne && !document.hidden) { vibrer(20); Sons.jouer('tour'); }
    const s = el.querySelector('.marque'), but = q.options.points || 0;
    s.hidden = !but;
    if (but) { [s.querySelector('.moi b'), s.querySelector('.autre b')].forEach((x, k) => { if (x.textContent && x.textContent !== String(q.points[k])) x.animate([{ scale: 1.5 }, { scale: 1 }], 450); poserTexte(x, String(q.points[k])); }); poserTexte(s.querySelector('small'), `en ${but} points`); }
    if (q.pause && pause !== q.donne) { pause = q.donne; Sons.jouer(q.pause.g === 'moi' ? 'rejoue' : 'passe'); vibrer(30); }
    if (!q.pause) pause = 0;
    majFin(el, q);
  }

  let pause = 0;
  function poser(m, c) {
    vibrer(8); Sons.jouer('domino'); choix = null;
    jouer('domino', { t: 'pose', d: m.d, c }, q => {
      const [a, b] = m.d, ch = q.chaine;
      q.main = q.main.filter(x => cle(x.d) !== cle(m.d)).map(x => ({ ...x, c: '' }));
      if (!ch.length) ch.push([a, b]); else if (c === 'g') { ch.unshift(b === ch[0][0] ? [a, b] : [b, a]); q.debut++; } else ch.push(a === ch.at(-1)[1] ? [a, b] : [b, a]);
      q.tour = false;
    });
  }
  function clic(ev) {
    const b = ev.target.closest('button'); if (!b || !p || attente) return;
    if (p.pause && b.classList.contains('suite')) { b.disabled = true; return jouer('domino', { t: 'donne', k: p.donne }); }
    if (!p.tour) return;
    if (b.classList.contains('action')) { vibrer(8); Sons.jouer('pioche', 1); return jouer('domino', { t: 'pioche' }); }
    if (b.dataset.cote) { const m = p.main.find(x => cle(x.d) === choix); return m && poser(m, b.dataset.cote); }
    if (!b.classList.contains('main')) return;
    const m = b.d;
    if (!m.c) { vibrer(10); Sons.jouer('refus'); return; }
    if (m.c.length === 1) return poser(m, m.c);
    choix = choix === cle(m.d) ? null : cle(m.d); maj(p);
  }
  return { monter, maj, demonter, couleur: () => '#f5b53d', serpent };
})();
