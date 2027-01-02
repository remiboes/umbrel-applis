'use strict';
// Zou : chaque carte est un élément qui dure toute la manche. On ne fait que changer sa place, le téléphone anime le trajet.
const COULEURS = { h: { n: 'Cœur', f: '#f08fab', e: '#4a0a22', o: '#dd6188', c: '#f08fab' }, s: { n: 'Soleil', f: '#f5b53d', e: '#3d2600', o: '#dd9222', c: '#f5b53d' }, m: { n: 'Lune', f: '#2b49d1', e: '#fff', o: '#1d33a0', c: '#8fa3ff' }, l: { n: 'Feuille', f: '#12795c', e: '#fff', o: '#0b5a44', c: '#4cc79f' } };
const FLECHES = 'M3.200 12a8.800 8.800 0 0 1 15-6.200L20.500 3.500V11H13l2.800-2.800A5.400 5.400 0 0 0 6.600 12zM20.800 12a8.800 8.800 0 0 1-15 6.200L3.500 20.500V13H11l-2.800 2.800A5.400 5.400 0 0 0 17.400 12z';
function face(c) {
  const svg = (fond, d) => `<svg aria-hidden="true" viewBox="0 0 84 124"><path fill="${fond}" d="M0 0h84v124H0z"/>${d}</svg>`, t = (x, y, s, d, f) => `<path fill-rule="evenodd" transform="translate(${x} ${y}) scale(${s})" d="${d}" fill="${f}"/>`;
  if (c.k === 'f') { const z = ZINZIN[c.v]; return svg(z.bg, t(8, 8, .85, z.d, z.ink) + t(16, 34, 2.2, z.d, z.ink) + `<text x="42" y="113" text-anchor="middle" font-size="${z.n.length > 8 ? 12.5 : 15}" font-weight="800" fill="${z.ink}">${z.n}</text>`); }
  if (c.k === 'j') { const g = c.v === '+4'; return svg('#fff6ec', ['h', 's', 'm', 'l'].map((k, i) => t((g ? 10 : 8) + i % 2 * 35, (g ? 50 : 26) + (i >> 1) * 35, 1.25, SYMBOLES[k], k === 'm' || k === 'l' ? COULEURS[k].f : COULEURS[k].o)).join('') + (g ? '<text x="9" y="36" font-size="31" font-weight="900" fill="#17181c">+4</text>' : '')); }
  const o = COULEURS[c.k];
  return svg(o.f, t(20, 52, 3.4, SYMBOLES[c.k], o.o) + (c.v === 'R' ? t(7, 10, 1.15, FLECHES, o.e) : `<text x="9" y="36" font-size="31" font-weight="900" fill="${o.e}">${c.v}</text>`) + t(9, 46, .75, SYMBOLES[c.k], o.e));
}
const DOS = '<svg aria-hidden="true" viewBox="0 0 84 124"><path fill="#f5512b" d="M0 0h84v124H0z"/><circle cx="33" cy="62" r="22" fill="#2e0800"/><circle cx="53" cy="62" r="22" fill="#fff6ec"/><path d="M43 42.400a22 22 0 0 1 0 39.200 22 22 0 0 1 0-39.200z" fill="#f5512b"/></svg>';
const nomCarte = c => c.k === 'f' ? ZINZIN[c.v].n : c.k === 'j' ? (c.v === 'J' ? 'Joker' : 'Joker +4') : `${c.v === 'R' ? 'Rejoue' : c.v} ${COULEURS[c.k].n}`;

JEUX.zou = (() => {
  const L = 96, H = 142, ordre = { h: 0, s: 1, m: 2, l: 3, f: 4, j: 5 };
  let el, table, cartes, manche, vu, p, choix = null, don = null, taille = '';
  const trier = m => [...m].sort((a, b) => ordre[a.k] - ordre[b.k] || (a.v < b.v ? -1 : a.v > b.v ? 1 : a.i - b.i));

  function monter(e, partie) {
    el = e; cartes = new Map(); manche = null; taille = ''; choix = don = null;
    el.innerHTML = `${entete()}<div class="ronds" aria-hidden="true"></div><div class="table"></div><button class="pioche" aria-label="Piocher"><i>${DOS}</i><i>${DOS}</i></button><span class="etiq p"></span><span class="etiq coul"></span>
<div class="etat"><div aria-live="polite"><b></b><small></small></div><div class="actions"><button class="passer" hidden>Garder</button><button class="contre" hidden>Contre !</button><button class="zou-b">Zou !</button></div></div>
<p class="bulle autre"></p><p class="bulle moi"></p><p class="banniere"></p>${reactions()}
<div class="couleurs" hidden><p>Quelle couleur ?</p><div>${Object.entries(COULEURS).map(([k, c]) => `<button data-col="${k}" style="background:${c.f};color:${c.e}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="${SYMBOLES[k]}"/></svg>${c.n}</button>`).join('')}</div><button class="texte" data-col="">Annuler</button></div>
<div class="bisou" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${ZINZIN.K.d}"/></svg></div>${fin()}`;
    table = el.querySelector('.table');
    el.onclick = clic;
    addEventListener('resize', redim);
    vu = partie.evts.at(-1)?.n ?? 0;
  }
  const redim = () => { if (p) maj(p); };
  const demonter = () => { removeEventListener('resize', redim); el.onclick = null; p = null; };

  function plan() {
    const W = el.clientWidth, h = el.clientHeight, u = Math.min(1.12, Math.max(.7, Math.min(h / 844, W / 372))), t = `${W}x${h}`;
    const yMain = h - 72 - 20 - H * u, yEtat = yMain - 108 * u, haut = 78, yAutre = haut + 12;
    const milieu = (yAutre + 86 * u + yEtat) / 2 - 8 * u, s = 1.08 * u;
    if (t !== taille) {
      taille = t;
      el.style.setProperty('--u', u);
      const px = (q, x, y) => { const e = el.querySelector(q); e.style.left = x + 'px'; e.style.top = y + 'px'; };
      px('.pioche', W / 2 - 17 * u - L * s, milieu - H * s / 2);
      px('.etiq.p', W / 2 - 17 * u - L * s / 2, milieu + H * s / 2 + 12);
      px('.etiq.coul', W / 2 + 17 * u + L * s / 2, milieu + H * s / 2 + 12);
      px('.etat', 0, yEtat); px('.ronds', W / 2, milieu); px('.bulle.autre', 72, haut - 8); px('.banniere', W / 2, milieu);
      el.querySelector('.bulle.moi').style.bottom = h - yMain + 18 * u + 'px';
    }
    return { W, u, yMain, yAutre, milieu, s, xp: W / 2 - 17 * u - L * s / 2, xt: W / 2 + 17 * u + L * s / 2 };
  }

  /** Donne une place à chaque carte visible : milieu x, y, angle, taille, rang. */
  function places(q, g) {
    const r = [], { W, u } = g;
    q.pile.forEach((c, n) => r.push({ c, x: g.xt + (q.pile.length - 1 - n) * -2, y: g.milieu, r: [4, -5, 7, -3][c.i % 4], s: g.s, z: 20 + n, ou: 'pile' }));
    const m = q.autre.length, sa = .6 * u, pa = m > 1 ? Math.min(40 * u, (W - 150) / (m - 1)) : 0;
    q.autre.forEach((c, n) => { const t = n - (m - 1) / 2; r.push({ c, x: W / 2 + t * pa, y: g.yAutre + H * sa / 2 - Math.abs(t) * 1.5, r: -t * Math.min(4, 24 / m), s: sa, z: 30 + n, ou: 'autre' }); });
    const main = trier(q.main), k = main.length, rangs = k > 9 ? 2 : 1, s = rangs === 2 ? .8 * u : u, par = Math.ceil(k / rangs);
    main.forEach((c, n) => {
      const rang = Math.floor(n / par), nb = rang ? k - par : par, i = n - rang * par, t = i - (nb - 1) / 2, pas = nb > 1 ? Math.min(62 * u, (W - 24 - L * s) / (nb - 1)) : 0;
      const leve = don ? c.i !== don.i : c.ok && q.tour && !q.fini;
      const y = rangs === 2 ? g.yMain + H * u - H * s / 2 - (1 - rang) * 62 * u + 10 * u : g.yMain + H * s / 2 + 12 * u;
      r.push({ c, x: W / 2 + t * pas, y: y - (leve ? (rangs === 2 ? 15 : 24) * u : 0) + Math.abs(t) * (rangs === 2 ? 0 : 2.5), r: t * Math.min(2.5, 16 / nb), s, z: 50 + n, ou: 'main', leve });
    });
    return r;
  }
  const place = (e, a) => { e.style.transform = `translate3d(${a.x - L / 2}px,${a.y - H / 2}px,0) rotate(${a.r}deg) scale(${a.s})`; e.style.zIndex = a.z; };

  function ranger(q) {
    const g = plan(), neuf = manche !== q.id, l = places(q, g), ids = new Set(l.map(a => a.c.i));
    if (neuf) { table.textContent = ''; cartes.clear(); manche = q.id; choix = don = null; }
    for (const [i, e] of cartes) if (!ids.has(i)) {
      cartes.delete(i);
      if (e.ou === 'pile' || calme.matches) e.remove();
      else { place(e, { x: g.W / 2, y: g.milieu, r: 200, s: .3, z: 60 }); e.style.opacity = 0; setTimeout(() => e.remove(), 560); }
    }
    const tornade = q.evts.at(-1)?.n > vu && q.evts.at(-1)?.c?.v === 'T';
    let n = 0;
    const arrivent = [], apres = !neuf && q.evts.at(-1)?.n > vu && q.evts.at(-1)?.t === 'pose' ? 320 : 0; // la carte se pose, puis on pioche
    if (neuf) Sons.jouer('distribue');
    for (const a of l) if (!cartes.has(a.c.i)) {
      const e = document.createElement('button');
      e.className = 'c cachee'; e.innerHTML = `<span><i class="recto"></i><i class="dos">${DOS}</i></span>`;
      e.dataset.i = a.c.i;
      place(e, a.ou === 'pile' ? a : tornade ? { x: g.W / 2, y: g.milieu, r: 0, s: .3, z: a.z } : { x: g.xp, y: g.milieu, r: 0, s: g.s, z: a.z });
      e.style.transitionDelay = a.ou === 'pile' ? '0s' : `${apres + Math.min(n++ * (neuf ? 50 : 70), 490)}ms`;
      table.append(e); cartes.set(a.c.i, e); arrivent.push(e);
    }
    if (arrivent.length) void table.offsetWidth; // la position de départ compte avant le premier déplacement
    for (const a of l) {
      const e = cartes.get(a.c.i), f = a.c.v ? a.c.k + a.c.v : '';
      if (!arrivent.includes(e)) e.style.transitionDelay = '0s';
      if (f && e.f !== f) { e.querySelector('.recto').innerHTML = face(a.c); e.f = f; }
      e.classList.toggle('cachee', !f);
      e.classList.toggle('sombre', a.ou === 'main' && q.tour && !a.leve && !q.fini && !don);
      e.classList.toggle('vue', a.ou === 'main' && !!a.c.vue);
      e.tabIndex = a.ou === 'main' ? 0 : -1; e.disabled = a.ou !== 'main';
      e.setAttribute('aria-label', f ? nomCarte(a.c) : 'Carte cachée');
      e.ou = a.ou; place(e, a);
    }
  }

  function conseil(q) {
    const d = q.evts.at(-1), ok = q.main.some(c => c.ok), nom = S.autre;
    if (q.fini) return '';
    if (q.danger) return 'Vite, dis Zou !';
    if (don) return 'Touche la carte à offrir';
    if (!q.tour) return !S.present ? 'Hors ligne, la partie attend' : attente ? '' : q.due ? `+${q.due} à encaisser ou à renvoyer` : d?.t === 'pioche' && d.j ? 'Tu as pioché' : 'Joue en ce moment';
    if (q.due) return ok ? `Réponds, ou pioche ${q.due} cartes` : `Pioche ${q.due} cartes`;
    if (q.tiree) return 'Pose ta carte, ou garde-la';
    if (q.main.length === 2 && !q.dit && ok && q.options.oubli) return 'Dis Zou avant de jouer';
    if (d && !d.j && d.t === 'pioche') return d.nb > 1 ? `${nom} a pioché ${d.nb} cartes` : `${nom} a pioché`;
    return ok ? 'Joue une carte levée' : 'Rien ne va, pioche';
  }

  function maj(q) {
    if (!q || !el) return;
    const change = p?.id !== q.id || (p && !p.tour && q.tour);
    if (p?.id !== q.id) { don = choix = null; el.querySelector('.couleurs').hidden = true; if (p) vu = 0; }
    if (!q.tour) { don = null; }
    p = q;
    el.classList.toggle('zinzin', q.options.mode === 'zinzin');
    ranger(q);
    for (const e of q.evts) if (e.n > vu) evenement(e, q);
    vu = Math.max(vu, q.evts.at(-1)?.n ?? 0);
    majEntete(el, q, `${q.autre.length} carte${q.autre.length > 1 ? 's' : ''}`);
    const t = el.querySelector('.etat');
    poserTexte(t.querySelector('b'), q.fini ? '' : q.tour ? 'À toi' : S.autre);
    poserTexte(t.querySelector('small'), conseil(q));
    t.classList.toggle('tour', q.tour);
    t.querySelector('.passer').hidden = !q.tiree || !!don;
    t.querySelector('.contre').hidden = !q.contre;
    const z = t.querySelector('.zou-b'), k = q.main.length;
    const pret = !q.fini && !q.dit && (k === 1 || k === 2 && q.tour);
    z.hidden = !pret && (q.contre || !!q.tiree);
    z.classList.toggle('pret', pret);
    poserTexte(el.querySelector('.etiq.p'), q.due && q.tour ? `Piocher ${q.due}` : 'Piocher');
    el.querySelector('.pioche').classList.toggle('appelle', q.tour && !q.tiree && !q.fini && !q.main.some(c => c.ok));
    const c = COULEURS[q.col], e = el.querySelector('.etiq.coul');
    if (e.dataset.c !== q.col) { e.dataset.c = q.col; e.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${SYMBOLES[q.col]}" fill="${c.c}"/></svg>${c.n}`; }
    if (change && q.tour && !q.fini && !document.hidden) { vibrer(25); Sons.jouer('tour'); }
    majFin(el, q);
  }

  function evenement(e, q) {
    const nom = S.autre;
    if (e.t === 'zou') { Sons.jouer('zou'); return bulle(e.j, 'Zou !'); }
    if (e.t === 'pioche' && !e.j) Sons.jouer('pioche', e.nb);
    if (e.t === 'contre') { Sons.jouer('contre'); vibrer(e.j ? 20 : [60, 40, 60]); return banniere(e.j ? 'Contré ! +2 cartes' : 'Contré… +2 pour toi'); }
    if (e.t !== 'pose') return;
    const v = e.c.v;
    if (!e.j) Sons.jouer('carte'); // la mienne a déjà fait son bruit
    if (v === 'J') Sons.jouer('joker'); else if (v === 'R') Sons.jouer('rejoue'); else if (v[0] === '+') Sons.jouer('plus', e.due || 4); else Sons.jouer(v);
    if (v === 'E') banniere('Échange !');
    else if (v === 'T') banniere('Tornade !');
    else if (v === 'K') { if (e.j) banniere('Bisou envoyé'); else { const b = el.querySelector('.bisou'); b.hidden = false; vibrer([40, 60, 120]); clearTimeout(b.t); b.t = setTimeout(() => { b.hidden = true; }, 1700); } }
    else if (v === 'V') banniere(e.j ? 'Une carte dévoilée' : `${nom} voit une de tes cartes`);
    else if (v === 'C') banniere(e.j ? 'Cadeau offert' : 'Un cadeau pour toi');
    else if (v === 'B' && e.due) { banniere(`Renvoyé ! +${e.due}`); if (!e.j) vibrer([50, 40, 50]); }
    else if (v === '+2') { banniere(`+${e.due}`); if (!e.j) vibrer([50, 40, 50]); }
    else if (v === '+4') { banniere('+4'); if (!e.j) vibrer([50, 40, 50, 40, 50]); }
  }

  const refuser = e => { vibrer(10); Sons.jouer('refus'); e?.animate([{ translate: '0' }, { translate: '-7px' }, { translate: '7px' }, { translate: '0' }], 180); };
  /** Montre la carte posée sans attendre ; le serveur confirme juste après. */
  function poser(c, col, offerte) {
    vibrer(8); Sons.jouer('carte');
    const coup = { t: 'pose', i: c.i, ...(col && { col }), ...(offerte && { don: offerte.i }) };
    don = null;
    jouer('zou', coup, q => {
      q.main = q.main.filter(x => x.i !== c.i && x.i !== offerte?.i).map(x => ({ ...x, ok: false }));
      if (offerte) q.autre.push(offerte);
      q.pile = [...q.pile, c].slice(-3); q.col = col || (c.k === 'f' ? q.col : c.k);
      q.tour = false; q.tiree = null; q.contre = false;
    });
  }

  function clic(ev) {
    const b = ev.target.closest('button'); if (!b || !p) return;
    if (b.dataset.col !== undefined) { el.querySelector('.couleurs').hidden = true; const c = choix; choix = null; if (c && b.dataset.col) poser(c, b.dataset.col); return; }
    if (b.classList.contains('zou-b')) { if (!b.classList.contains('pret')) return dire('Zou se dit quand il te reste deux cartes, avant de jouer.'); return jouer('zou', { t: 'zou' }, q => { q.dit = true; q.danger = false; }); }
    if (b.classList.contains('contre')) return jouer('zou', { t: 'contre' }, q => { q.contre = false; });
    if (attente) return;
    if (b.classList.contains('passer')) return jouer('zou', { t: 'passe' }, q => { q.tour = false; q.tiree = null; q.main.forEach(c => { c.ok = false; }); });
    if (b.classList.contains('pioche')) {
      if (!p.tour || p.tiree || p.fini || don) return refuser(b);
      if (!p.due && p.main.some(c => c.ok)) { dire('Tu peux poser une carte levée.'); return refuser(b); }
      vibrer(8); Sons.jouer('pioche', p.due || 1);
      return jouer('zou', { t: 'pioche' }, q => { q.main.forEach(c => { c.ok = false; }); q.tour = false; });
    }
    if (!b.dataset.i) return;
    const c = p.main.find(x => x.i === +b.dataset.i); if (!c) return;
    if (don) { if (c.i === don.i) { don = null; return maj(p); } return poser(don, null, c); }
    if (!p.tour || !c.ok) return refuser(b.firstElementChild);
    if (c.k === 'j') { if (p.main.length === 1) return poser(c, 'h'); choix = c; el.querySelector('.couleurs').hidden = false; return; }
    if (c.v === 'C' && p.main.length > 1) { don = c; return maj(p); }
    poser(c);
  }
  return { monter, maj, demonter, couleur: q => q.options.mode === 'zinzin' ? '#0e4a52' : '#3b1638' };
})();
