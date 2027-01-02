'use strict';
// Tous les sons sont fabriqués par le téléphone : rien à télécharger, et aucun délai au premier coup.
const Sons = (() => {
  let ctx = null, sortie, souffle, tir = 0, muet = false;
  try { muet = localStorage.getItem('revanche-muet') === '1'; } catch {}

  // Un navigateur n'autorise le son qu'après un premier toucher.
  function ouvrir() {
    if (muet && !Musique.allumee) return;
    if (!ctx) {
      const A = window.AudioContext; if (!A) return;
      try { ctx = new A({ latencyHint: 'interactive' }); } catch { return; }
      const limite = ctx.createDynamicsCompressor();
      sortie = ctx.createGain(); sortie.gain.value = .8;
      sortie.connect(limite); limite.connect(ctx.destination);
      souffle = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = souffle.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, ouvrir, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (ctx) (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {}); });

  function enveloppe(t, d, vol, att) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    g.connect(sortie); return g;
  }
  /** Une note : hauteur f, départ t, durée d ; elle glisse vers « vers ». */
  function note(f, t, d, { type = 'triangle', vol = .25, vers, att = .006 } = {}) {
    t += ctx.currentTime;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (vers) o.frequency.exponentialRampToValueAtTime(vers, t + d);
    o.connect(enveloppe(t, d, vol, att)); o.start(t); o.stop(t + d + .02);
  }
  /** Un souffle filtré : frottement de carte, vent, éclaboussure, explosion. */
  function bruit(f, t, d, { type = 'bandpass', q = .8, vol = .3, vers, att = .004 } = {}) {
    t += ctx.currentTime;
    const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(); s.buffer = souffle; s.loop = true;
    b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t);
    if (vers) b.frequency.exponentialRampToValueAtTime(vers, t + d);
    s.connect(b); b.connect(enveloppe(t, d, vol, att)); s.start(t, Math.random() * .5); s.stop(t + d + .02);
  }
  const suite = (fs, t, pas, d, o) => fs.forEach((f, i) => note(f, t + i * pas, d, o));
  const pose = t => { bruit(1700, t, .07, { vol: .55, q: .7 }); note(190, t, .08, { type: 'sine', vol: .35, vers: 95 }); };
  const glisse = t => bruit(2200, t, .22, { vol: .38, vers: 4800, att: .07 });
  const boum = (t, v = 1) => { bruit(900, t, .55, { type: 'lowpass', vol: .8 * v, vers: 90 }); note(130, t, .45, { type: 'sine', vol: .7 * v, vers: 38 }); };
  const TROMBE = { type: 'sine', vol: .3 };

  // Une quille heurtée : trois résonances de bois et un claquement, calculés une fois puis rejoués à des hauteurs variées.
  let bois;
  function clac(t, vol) {
    if (!bois) { const n = ctx.sampleRate * .16 | 0; bois = ctx.createBuffer(1, n, ctx.sampleRate); const d = bois.getChannelData(0); for (let i = 0; i < n; i++) { const s = i / ctx.sampleRate; d[i] = .5 * Math.sin(s * 7350) * Math.exp(-s * 27) + .32 * Math.sin(s * 15900) * Math.exp(-s * 48) + .2 * Math.sin(s * 26100) * Math.exp(-s * 95) + .5 * (Math.random() * 2 - 1) * Math.exp(-s * 330); } }
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = bois; s.playbackRate.value = .78 + Math.random() * .5; g.gain.value = .2 + 1.35 * vol; s.connect(g); g.connect(sortie); s.start(ctx.currentTime + t);
  }

  const BILLARD = { bande: ['bande-1-6d22f6bc', 'bande-2-25166448'], bille_d: ['bille-d1-adb6e5ba', 'bille-d2-2f6f0dd4', 'bille-d3-d89b477e'], bille_f: ['bille-f1-c1595d26', 'bille-f2-cfecde71', 'bille-f3-13966722', 'bille-f4-2b820929'], casse: ['casse-1-84a97b29', 'casse-2-0e05f0f9'], poche: ['poche-1-74b69d3d', 'poche-2-1ef9034a', 'poche-3-49b36ea4'], queue: ['queue-1-6d05743d', 'queue-2-34669161', 'queue-3-ba75aaa8', 'queue-4-0e47078f'] };
  const nomBillard = n => `billard-${n}.m4a`, dernierB = {};
  /** Un enregistrement au hasard, jamais deux fois de suite le même, à une hauteur un peu différente à chaque fois. */
  function billard(quoi, vol, o = {}) {
    const l = BILLARD[quoi]; let i = Math.floor(Math.random() * l.length); if (i === dernierB[quoi]) i = (i + 1) % l.length; dernierB[quoi] = i;
    echantillon(nomBillard(l[i]), { ...o, vol: vol * (.9 + Math.random() * .2), vitesse: (o.vitesse || 1) * (.97 + Math.random() * .06) });
  }

  const sons = {
    touche: () => note(520, 0, .1, { vol: .3 }),
    carte: () => { glisse(0); pose(.3); },             // la carte part, puis se pose
    pioche: (n = 1) => { for (let i = 0; i < Math.min(n, 8); i++) { glisse(i * .09); bruit(1300, i * .09 + .16, .05, { vol: .5 }); } },
    distribue: () => { for (let i = 0; i < 9; i++) { glisse(i * .05); bruit(1500, i * .05 + .12, .04, { vol: .2 }); } },
    tour: () => suite([587, 880], .38, .11, .24, { type: 'sine', vol: .2 }),
    refus: () => suite([180, 150], 0, .08, .09, { vol: .25 }),
    zou: () => { suite([523, 659, 784, 1047], 0, .06, .16, { type: 'square', vol: .1 }); note(1047, .24, .4, { vol: .25, vers: 1568 }); },
    contre: () => suite([330, 247, 165], 0, .1, .2, { type: 'sawtooth', vol: .13 }),
    rejoue: () => suite([660, 990], .32, .08, .14, { vol: .2 }),
    joker: () => suite([523, 659, 784, 988], .3, .055, .26, { type: 'sine', vol: .18 }),
    plus: (n = 2) => { const f = Math.min(n, 12); boum(.3, .5); for (let i = 0; i < Math.min(f, 6); i++) note(740 - i * 75, .34 + i * .07, .12, { type: 'square', vol: .09 }); },
    E: () => { bruit(500, .28, .35, { vol: .35, vers: 3200, att: .1 }); bruit(3200, .5, .35, { vol: .35, vers: 500, att: .1 }); },
    V: () => suite([1319, 1760, 2637], .32, .07, .35, { type: 'sine', vol: .14 }),
    T: () => { for (let i = 0; i < 4; i++) bruit(350 + i * 130, .25 + i * .2, .34, { vol: .9, q: 2.500, vers: 1500 + i * 350, att: .12 }); },
    K: () => { note(420, .3, .13, { type: 'sine', vol: .3, vers: 1500 }); bruit(2600, .42, .06, { vol: .55, q: 2 }); suite([784, 988], .56, .1, .26, { type: 'sine', vol: .16 }); },
    B: () => { suite([1480, 2217, 3322], .32, .004, .55, { type: 'sine', vol: .12 }); bruit(5200, .32, .06, { vol: .35 }); },
    C: () => suite([1047, 1319, 1568, 2093], .32, .09, .35, { type: 'sine', vol: .14 }),
    graine: (n = 0) => { note(620 + (n * 97) % 260, 0, .07, { type: 'sine', vol: .4, vers: 430 }); bruit(2600, 0, .03, { vol: .3, q: 2 }); },
    grenier: () => suite([784, 1175], 0, .07, .2, { type: 'sine', vol: .24 }),
    prise: () => { for (let i = 0; i < 6; i++) note(480 + i * 90, i * .035, .08, { type: 'sine', vol: .3 }); },
    domino: () => { bruit(2100, .24, .05, { vol: .8, q: 1.2 }); note(310, .24, .07, { type: 'triangle', vol: .5, vers: 170 }); },
    passe: () => suite([300, 240], 0, .12, .14, { type: 'sine', vol: .25 }),
    lance: (f = 1) => { const v = Math.min(1.5, Math.max(.6, f)); bruit(900 * v, 0, .2, { vol: 1.1 * v, q: 1.3, vers: 2900 * v, att: .05 }); bruit(3000 * v, .08, .24, { vol: .4 * v, q: 2.500, vers: 1100, att: .05 }); }, // la fléchette fend l'air
    plante: (m = 1) => { // la pointe entre dans le sisal, le fût vibre un instant
      bruit(3400, 0, .018, { type: 'highpass', vol: .8, att: .001 }); bruit(620, 0, .1, { type: 'lowpass', vol: 2.6, q: 1.2, vers: 190, att: .002 }); note(178, 0, .13, { type: 'sine', vol: 1.1, vers: 78, att: .002 });
      note(1330, .012, .16, { type: 'sine', vol: .05 }); note(2110, .012, .1, { type: 'sine', vol: .03 }); if (m > 1) note(3950, .004, .3, { type: 'sine', vol: .045, att: .002 }); // le fil de fer, tout près
    },
    mur: bois => { // elle cogne le mur ou le bois, puis tombe
      if (bois) { note(330, 0, .09, { type: 'triangle', vol: .55, vers: 190, att: .001 }); bruit(1100, 0, .05, { vol: .6, q: 1.5, att: .001 }); } else { bruit(1500, 0, .05, { vol: .6, q: .8, att: .001 }); note(210, 0, .08, { type: 'sine', vol: .5, vers: 120, att: .001 }); }
      [[0, .1], [.46, .13], [.545, .07], [.6, .04]].forEach(([t, v], i) => { for (const [f, d] of [[2730, .2], [4410, .15], [6890, .09]]) note(f * (1 + i * .013), t, d, { type: 'sine', vol: v * 2730 / f, att: .001 }); bruit(5200, t, .02, { vol: v * 2, q: 1, att: .001 }); });
    },
    roule: (d = 2.5) => { // le grondement de la boule sur le bois, jusqu'aux quilles
      const t = ctx.currentTime, g = ctx.createGain(), s = ctx.createBufferSource(), v = ctx.createOscillator(), p = ctx.createGain();
      note(150, 0, .16, { type: 'sine', vol: .7, vers: 62 }); bruit(700, 0, .05, { vol: .35 });
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.5, t + .15); g.gain.linearRampToValueAtTime(.85, t + d); g.gain.linearRampToValueAtTime(.0001, t + d + .2); g.connect(sortie);
      v.frequency.value = 13; p.gain.value = .16; v.connect(p); p.connect(g.gain); s.buffer = souffle; s.loop = true;
      for (const [type, f, q, vol] of [['lowpass', 170, 1, .9], ['bandpass', 430, 1.6, .6], ['bandpass', 950, 2, .12]]) { const b = ctx.createBiquadFilter(), h = ctx.createGain(); b.type = type; b.frequency.value = f; b.Q.value = q; h.gain.value = vol; s.connect(b); b.connect(h); h.connect(g); }
      s.start(t, Math.random() * .5); s.stop(t + d + .22); v.start(t); v.stop(t + d + .22);
    },
    quilles: ([f, n] = [1, 1]) => { for (let i = 0; i < Math.min(4, n + (f > .6 ? 1 : 0)); i++) clac(i ? Math.random() * .035 : 0, f * (i ? .6 : 1)); if (f > .5) { note(210, 0, .12, { type: 'sine', vol: .5 * f, vers: 90 }); bruit(1400, 0, .1, { vol: .3 * f, vers: 600 }); } },
    fond: () => { bruit(240, 0, .3, { type: 'lowpass', vol: .9, vers: 90 }); note(95, 0, .25, { type: 'sine', vol: .6, vers: 45 }); },
    rateau: () => { note(88, 0, 1.5, { type: 'sawtooth', vol: .05, vers: 104, att: .15 }); bruit(520, .42, .6, { vol: .16, vers: 900, att: .2 }); for (let i = 0; i < 4; i++) clac(.55 + i * .11 + Math.random() * .05, .1); },
    repose: () => { for (let i = 0; i < 3; i++) clac(i * .014, .13); note(170, 0, .07, { type: 'sine', vol: .3, vers: 110 }); },
    strike: () => { suite([392, 523, 659], 0, .075, .16, { type: 'square', vol: .09 }); [784, 1047, 1319].forEach(f => note(f, .24, .8, { vol: .16 })); bruit(6000, .24, .7, { vol: .12 }); suite([1568, 2093, 1568, 2093, 2637], .42, .07, .2, { type: 'sine', vol: .1 }); },
    spare: () => { suite([523, 784], 0, .09, .16, { type: 'square', vol: .08 }); [659, 988].forEach(f => note(f, .2, .5, { vol: .17 })); },
    rigole: () => { clac(0, .3); note(200, 0, .2, { type: 'sine', vol: .6, vers: 75 }); bruit(330, .05, .9, { vol: .7, q: 1.5, vers: 240 }); },
    // Billard : de vrais enregistrements (voir sons/CREDITS-billard.txt), choisis et dosés selon la force f, de 0 à 1, et placés de gauche à droite
    queue: (f = .5) => billard('queue', .35 + .75 * f, { vitesse: .9 + .12 * f }),
    bille: ([f, pan] = [.5, 0]) => { if (f < .24) billard('bille_d', .1 + 2.4 * f, { pan }); else billard('bille_f', .12 + .95 * f, { pan, vitesse: .97 + .06 * f }); },
    casse: (f = 1) => { billard('casse', .5 + .6 * f); billard('bille_f', .5 * f, { quand: .045 }); billard('bille_f', .35 * f, { quand: .11 }); billard('bille_d', .3 * f, { quand: .19 }); },
    bande: ([f, pan] = [.5, 0]) => billard('bande', .1 + 1.1 * f, { pan, vitesse: .9 + .16 * f }),
    poche: ([f, pan] = [.5, 0]) => billard('poche', .55 + .45 * f, { pan }),
    tir: () => { tir = ctx.currentTime; bruit(900, 0, .2, { type: 'lowpass', vol: 1, vers: 150 }); note(160, 0, .18, { type: 'sine', vol: .6, vers: 60 }); note(1250, .05, .45, { type: 'sine', vol: .16, vers: 420 }); },
    eau: () => { const t = arrivee(); bruit(1100, t, .4, { vol: .45, vers: 380, att: .02 }); suite([420, 620, 360], t + .06, .07, .1, TROMBE); },
    touchee: () => { const t = arrivee(); boum(t); bruit(3200, t, .12, { vol: .4 }); },
    coule: () => { const t = arrivee(); boum(t); boum(t + .22, .8); note(300, t + .35, .9, { type: 'sine', vol: .25, vers: 65 }); for (let i = 0; i < 5; i++) note(320 + i * 70, t + .7 + i * .09, .08, TROMBE); },
    mer: () => { bruit(600, 0, .3, { vol: .6, vers: 300, att: .03 }); note(260, .02, .2, { type: 'sine', vol: .45, vers: 180 }); },
    bulle: () => note(480, 0, .2, { type: 'sine', vol: .5, vers: 1000, att: .02 }),
    defi: () => { suite([587, 784, 587, 784, 1175], 0, .12, .2, { vol: .24 }); },
    depart: () => suite([392, 523, 784], 0, .1, .26, { vol: .24 }),
    victoire: () => { suite([523, 523, 523, 784], 0, .12, .18, { type: 'square', vol: .1 }); [523, 659, 784, 1047].forEach(f => note(f, .5, .95, { vol: .17 })); },
    defaite: () => suite([392, 370, 349, 294], 0, .2, .34, { vol: .2 }),
  };
  const arrivee = () => Math.max(0, tir + .3 - ctx.currentTime); // l'obus met un instant à tomber

  // --- Bruitages enregistrés, dans /sons/ : chargés à l'ouverture du jeu, gardés ensuite ---
  const bruts = new Map(), prets = new Map();
  function preparer(fichiers) { for (const f of fichiers) if (!bruts.has(f)) bruts.set(f, fetch('/sons/' + f).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).catch(() => { bruts.delete(f); })); }
  async function decoder(f) { const b = await bruts.get(f); if (b && ctx && !prets.has(f)) { prets.set(f, null); try { prets.set(f, await ctx.decodeAudioData(b.slice(0))); } catch { prets.delete(f); } } }
  /** Joue un enregistrement. vol : force ; vitesse : hauteur ; quand : retard en secondes ; pan : de -1 à 1 ; duree : coupe avant la fin. Rend false s'il n'est pas prêt. */
  function echantillon(f, { vol = 1, vitesse = 1, quand = 0, pan = 0, duree } = {}) {
    if (muet || ctx?.state !== 'running' || document.hidden) return false;
    const b = prets.get(f); if (!b) { preparer([f]); decoder(f); return false; }
    const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(), t = ctx.currentTime + quand;
    s.buffer = b; s.playbackRate.value = vitesse; g.gain.value = vol; p.pan.value = pan; s.connect(g); g.connect(p); p.connect(sortie); s.start(t);
    if (duree) { g.gain.setValueAtTime(vol, t + duree * .7); g.gain.linearRampToValueAtTime(0, t + duree); s.stop(t + duree + .02); }
    return true;
  }
  setInterval(() => { if (ctx?.state === 'running') for (const f of bruts.keys()) if (!prets.has(f)) decoder(f); }, 400);

  return {
    preparer, echantillon, billard: () => preparer(Object.values(BILLARD).flat().map(nomBillard)),
    ouvrir, contexte: () => ctx, sortie: () => sortie, souffle: () => souffle,
    get muet() { return muet; },
    regler(m) { muet = m; try { localStorage.setItem('revanche-muet', m ? '1' : '0'); } catch {} if (!m) { ouvrir(); ctx?.resume().then(sons.zou).catch(() => {}); } },
    jouer(nom, x) { if (!muet && ctx?.state === 'running' && !document.hidden && sons[nom]) try { sons[nom](x); } catch {} },
    noms: Object.keys(sons),
  };
})();
