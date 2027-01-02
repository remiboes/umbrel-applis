'use strict';
// Une musique de fond par jeu, jouée note à note par le téléphone. Une case de la partition vaut un pas ; « . » est un silence, « - » prolonge la note.
const Musique = (() => {
  const THEMES = {
    zou: { bpm: 108, pas: 4, pistes: [
      ['basse', .5, 'A2 . . A2 . . E2 . G2 . . G2 . . A2 . | A2 . . A2 . . E2 . G2 . . G2 . . E2 . | F2 . . F2 . . C3 . F2 . . F2 . . A2 . | G2 . . G2 . . D3 . G2 . . G2 . . G#2 .'],
      ['marimba', .34, 'A4 . C5 . . E5 . . D5 . C5 . . A4 . . | . . C5 . . D5 . . C5 . A4 . . G4 . . | A4 . C5 . . F5 . . E5 . C5 . . A4 . . | B4 . . D5 . . G5 . . F5 . D5 . . B4 . | E5 . . . . . C5 . . . . . A4 . . . | . . . . G4 . A4 . C5 . . . . . . . | F5 . . . . . C5 . . . . . A4 . . . | . . . . D5 . E5 . G5 . E5 . D5 . B4 .'],
      ['guitare', .13, '. . . . C4+E4 . . C4+E4 . . . . C4+E4 . . . | . . . . C4+E4 . . C4+E4 . . . . C4+E4 . . . | . . . . C4+F4 . . C4+F4 . . . . C4+F4 . . . | . . . . B3+D4 . . B3+D4 . . . . B3+D4 . . .'],
      ['grosse', .5, 'x . . . . . x . x . . . . . . .'], ['claque', .2, '. . . . x . . . . . . . x . . .'], ['grain', .1, 'x . x x x . x x x . x x x . x x']] },
    bataille: { bpm: 66, pas: 6, pistes: [ // à six-huit, comme un chant de marins
      ['basse', .5, 'D2 - . A2 - . | D2 - . A2 - . | C2 - . G2 - . | C2 - . G2 - . | D2 - . A2 - . | F2 - . C3 - . | G2 - . A2 - . | D2 - . D2 - .'],
      ['accordeon', .13, 'D4 - D4 D4 - E4 | F4 - - A4 - - | E4 - E4 E4 - D4 | C4 - - G4 - - | D4 - D4 D4 - E4 | F4 - G4 A4 - C5 | A4 - G4 F4 - E4 | D4 - - - - .| A4 - A4 A4 - G4 | F4 - - D4 - - | G4 - G4 G4 - F4 | E4 - - C4 - - | F4 - F4 F4 - G4 | A4 - C5 A4 - F4 | G4 - F4 E4 - C#4 | D4 - - - - .'],
      ['guitare', .12, '. . D4+F4 . . D4+F4 | . . D4+F4 . . D4+F4 | . . C4+E4 . . C4+E4 | . . C4+E4 . . C4+E4 | . . D4+F4 . . D4+F4 | . . C4+F4 . . C4+F4 | . . D4+G4 . . C#4+E4 | . . D4+F4 . . .'],
      ['grosse', .35, 'x . . x . .'], ['grain', .06, 'x . x x . x']] },
    mancala: { bpm: 84, pas: 4, pistes: [
      ['kalimba', .3, 'G4 . . D5 . . B4 . G4 . A4 . . . D4 . | E4 . . B4 . . A4 . G4 . . . . . . . | C5 . . G4 . . E4 . D4 . E4 . . . G4 . | A4 . . . D5 . . . B4 . . . A4 . . . | G4 . B4 . D5 . . E5 . . D5 . B4 . . . | E5 . . D5 . . B4 . A4 . G4 . . . . . | C5 . . E5 . . D5 . C5 . A4 . G4 . E4 . | D4 . . A4 . . G4 . . . . . . . . .'],
      ['basse', .4, 'G2 . . . . . D3 . . . . . D2 . . . | E2 . . . . . B2 . . . . . E2 . . . | C2 . . . . . G2 . . . . . C2 . . . | D2 . . . . . A2 . . . . . D2 . . .'],
      ['tambour', .3, 'x . . o . . x . . . x . o . . .'], ['grain', .06, '. . x . . . x . . . x . . . x x']] },
    domino: { bpm: 122, pas: 2, pistes: [ // bossa
      ['basse', .45, 'F2 - . C3 F2 - . C3 | F2 - . C3 D2 - . A2 | G2 - . D3 G2 - . D3 | C2 - . G2 C2 - . E2'],
      ['electrique', .13, 'E4+A4 . . E4+A4 . . E4+A4 . | . . E4+A4 . . C4+F4 . . | F4+A#4 . . F4+A#4 . . F4+A#4 . | . . E4+A#4 . . E4+A#4 . .'],
      ['marimba', .28, '. C5 - . A4 - . G4 | A4 - - . . . . . | . A#4 - . G4 - . F4 | G4 - - . . E4 . . | . C5 - . D5 - . C5 | A4 - - F4 . . D4 . | G4 - . A4 - . A#4 . | G4 - - . E4 . C4 .'],
      ['bois', .18, 'x . . x . . x . | . . x . . x . .'], ['grain', .08, 'x x x x x x x x'], ['grosse', .3, 'x . . x x . . x']] },
    flechettes: { bpm: 104, pas: 3, pistes: [ // une gigue de pub
      ['basse', .45, 'G2 - . D3 - . G2 - . D3 - . | C2 - . G2 - . G2 - . D3 - . | G2 - . D3 - . E2 - . B2 - . | C2 - . E2 - . D2 - . D2 - .'],
      ['violon', .1, 'G4 A4 B4 D5 - B4 A4 B4 A4 G4 - D4 | E4 - G4 G4 - E4 D4 - - . . D4 | G4 A4 B4 D5 - E5 D5 B4 G4 B4 - A4 | G4 E4 G4 A4 - F#4 G4 - - - . . | D5 - D5 D5 B4 G4 D5 - D5 D5 B4 G4 | E5 - E5 E5 D5 C5 B4 - - D5 - . | G5 - E5 D5 - B4 G4 A4 B4 E4 - G4 | A4 - B4 A4 - F#4 G4 - - - . .'],
      ['guitare', .13, '. . B3+D4 . . B3+D4 . . B3+D4 . . B3+D4 | . . C4+E4 . . C4+E4 . . B3+D4 . . B3+D4 | . . B3+D4 . . B3+D4 . . B3+E4 . . B3+E4 | . . C4+E4 . . C4+E4 . . A3+D4 . . A3+D4'],
      ['grosse', .4, 'x . . . . . x . . . . .'], ['claque', .12, '. . . x . . . . . x . .'], ['grain', .06, 'x . x x . x x . x x . x']] },
    bowling: { bpm: 148, pas: 2, swing: .12, pistes: [ // rock’n’roll, douze mesures
      ['basse', .5, 'C2 C2 E2 E2 G2 G2 A2 A2 | A#2 A#2 A2 A2 G2 G2 E2 E2 | C2 C2 E2 E2 G2 G2 A2 A2 | A#2 A#2 A2 A2 G2 G2 E2 E2 | F2 F2 A2 A2 C3 C3 D3 D3 | D#3 D#3 D3 D3 C3 C3 A2 A2 | C2 C2 E2 E2 G2 G2 A2 A2 | A#2 A#2 A2 A2 G2 G2 E2 E2 | G2 G2 B2 B2 D3 D3 E3 E3 | F2 F2 A2 A2 C3 C3 D3 D3 | C2 C2 E2 E2 G2 G2 A2 A2 | G2 . G2 . G2 A2 B2 .'],
      ['guitare', .22, 'C4+E4 . . C4+E4 . . . . | . . G4 A4 C5 . A4 . | C4+E4 . . C4+E4 . . . . | . . G4 A#4 A4 G4 E4 . | F4+A4 . . F4+A4 . . . . | . . C5 D5 F5 . D5 . | C4+E4 . . C4+E4 . . . . | . . E4 G4 A4 G4 E4 . | D5 . D5 . B4 . G4 . | C5 . C5 . A4 . F4 . | G4 . E4 . C4 . E4 G4 | B4 . B4 . D5 . . .'],
      ['grosse', .45, 'x . . . x . . .'], ['claque', .24, '. . x . . . x .'], ['grain', .09, 'x x x x x x x x']] },
    billard: { bpm: 92, pas: 2, swing: .2, pistes: [ // jazz de fin de soirée
      ['basse', .5, 'D2 . F2 . A2 . C3 . | G2 . B2 . D3 . F2 . | C2 . E2 . G2 . B2 . | A2 . G2 . E2 . C#2 .'],
      ['electrique', .15, '. . . F4+C5 - - . . | F4+B4 - . . . . F4+B4 . | . . . E4+B4 - - . . | E4+C#5 - . . . . G4+C#5 .'],
      ['electrique', .2, '. . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . A4 C5 | D5 - . C5 A4 . F4 . | G4 - - . . . A4 B4 | C5 - . B4 G4 . E4 . | A4 - - . . . . . | . . F5 - E5 D5 . C5 | B4 . D5 - . . . . | . . E5 - D5 C5 . G4 | A4 - - - . . . . | D5 . D5 C5 . A4 . F4 | G4 - . . B4 . D5 . | C5 - - - . . . . | . . . . . . . .'],
      ['balai', .12, 'x . x x x . x x'], ['grosse', .22, 'x . . . x . . .']] },
  };
  THEMES.zinzin = { ...THEMES.zou, bpm: 128, pistes: THEMES.zou.pistes.map(([i, v, p]) => [i === 'marimba' ? 'kalimba' : i, v, p]) };
  const DEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const hz = n => 440 * 2 ** ((DEMI[n[0]] + (n[1] === '#') + (+n.at(-1) - 4) * 12 - 9) / 12);
  const lire = t => t.pistes.map(([son, vol, texte]) => { const c = texte.replace(/\|/g, ' ').trim().split(/\s+/); return { son, vol, c: c.map((n, i) => { if (n === '.' || n === '-') return null; let d = 1; while (c[i + d] === '-') d++; return { f: /^[xo]$/.test(n) ? [n === 'o' ? 1.6 : 1] : n.split('+').map(hz), d }; }) }; });

  let allumee = true, voulue = '', enCours = null, temps = 0, pas = 0, minuteur = 0;
  try { allumee = localStorage.getItem('revanche-musique') !== '0'; } catch {}

  function jouer(ctx, sortie, son, f, t, d, vol) {
    const osc = (type, freq, v, duree, att = .005, vers) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); if (vers) o.frequency.exponentialRampToValueAtTime(vers, t + duree);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + att); g.gain.exponentialRampToValueAtTime(.0001, t + duree);
      o.connect(g); o.start(t); o.stop(t + duree + .02); return g;
    };
    const tenu = (type, freq, v, duree, detune) => { // une note qui garde sa force, puis s'éteint
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = freq; o.detune.value = detune;
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .05); g.gain.setValueAtTime(v, t + duree * .8); g.gain.linearRampToValueAtTime(.0001, t + duree + .06);
      o.connect(g); o.start(t); o.stop(t + duree + .1); return g;
    };
    const filtre = (type, freq, q = .7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = freq; b.Q.value = q; b.connect(sortie); return b; };
    const souffle = (type, freq, v, duree, q) => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = Sons.souffle(); s.loop = true; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + duree); s.connect(g); g.connect(filtre(type, freq, q)); s.start(t, Math.random() * .6); s.stop(t + duree + .02); };
    if (son === 'basse') { const b = filtre('lowpass', 520); osc('triangle', f, vol, Math.max(.28, d * 1.1), .01).connect(b); osc('sine', f, vol * .6, Math.max(.28, d * 1.1), .01).connect(b); }
    else if (son === 'marimba') { osc('sine', f, vol, .5).connect(sortie); osc('sine', f * 3.9, vol * .22, .09).connect(sortie); }
    else if (son === 'kalimba') { osc('sine', f, vol, .9).connect(sortie); osc('sine', f * 2, vol * .15, .5).connect(sortie); osc('triangle', f * 5.4, vol * .1, .06).connect(sortie); }
    else if (son === 'guitare') { const b = filtre('lowpass', 2200); osc('sawtooth', f, vol * .6, .3).connect(b); osc('triangle', f, vol, .35).connect(b); }
    else if (son === 'electrique') { osc('sine', f, vol, Math.max(.5, d * 1.3), .012).connect(sortie); osc('sine', f * 2, vol * .3, .35).connect(sortie); osc('sine', f * 7, vol * .05, .08).connect(sortie); }
    else if (son === 'accordeon') { const b = filtre('lowpass', 1900); tenu('sawtooth', f, vol * .5, d, -7).connect(b); tenu('sawtooth', f, vol * .5, d, 7).connect(b); tenu('triangle', f * 2, vol * .3, d, 0).connect(b); }
    else if (son === 'violon') { const b = filtre('lowpass', 2600); tenu('sawtooth', f, vol * .7, d * .92, 0).connect(b); tenu('triangle', f, vol * .6, d * .92, 5).connect(b); }
    else if (son === 'grosse') osc('sine', 120, vol, .2, .004, 42).connect(sortie);
    else if (son === 'tambour') osc('sine', 150 * f, vol, .22, .004, 85 * f).connect(sortie);
    else if (son === 'bois') osc('triangle', 1650, vol, .05).connect(sortie);
    else if (son === 'claque') souffle('bandpass', 1700, vol * 1.6, .12, .8);
    else if (son === 'grain') souffle('highpass', 6500, vol, .05);
    else if (son === 'balai') souffle('bandpass', 4200, vol * 1.3, .16, .5);
  }
  /** Programme tous les pas jusqu'à l'instant donné. */
  function avancer(ctx, sortie, t, pistes, jusque) {
    const duree = 60 / t.bpm / t.pas;
    while (temps < jusque) {
      const retard = t.swing && pas % 2 ? t.swing * duree * 1.6 : 0;
      for (const p of pistes) { const n = p.c[pas % p.c.length]; if (n) n.f.forEach(f => jouer(ctx, sortie, p.son, f, temps + retard, n.d * duree, p.vol * (.9 + Math.random() * .2))); }
      temps += duree; pas++;
    }
  }
  function arreter() {
    if (!enCours) return;
    const { g, ctx } = enCours; enCours = null;
    g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, .12); setTimeout(() => g.disconnect(), 900);
  }
  function battre() {
    const ctx = Sons.contexte();
    if (!voulue || !allumee || !ctx || ctx.state !== 'running' || document.hidden) return;
    if (!enCours) {
      const g = ctx.createGain(); g.connect(Sons.sortie()); g.gain.setValueAtTime(.0001, ctx.currentTime); g.gain.linearRampToValueAtTime(.34, ctx.currentTime + 1.2);
      enCours = { g, ctx, t: THEMES[voulue], pistes: lire(THEMES[voulue]) }; temps = ctx.currentTime + .1; pas = 0;
    }
    if (temps < ctx.currentTime) temps = ctx.currentTime + .05; // le téléphone a pris du retard : on reprend, sans rattraper
    avancer(ctx, enCours.g, enCours.t, enCours.pistes, ctx.currentTime + .4);
  }
  return {
    noms: Object.keys(THEMES), THEMES, lire,
    get allumee() { return allumee; },
    pour(nom) { if (nom === voulue) return; arreter(); voulue = THEMES[nom] ? nom : ''; clearInterval(minuteur); if (voulue) minuteur = setInterval(battre, 100); },
    regler(oui) { allumee = oui; try { localStorage.setItem('revanche-musique', oui ? '1' : '0'); } catch {} if (!oui) arreter(); else Sons.ouvrir(); },
    rendre(ctx, sortie, nom, duree) { temps = 0; pas = 0; avancer(ctx, sortie, THEMES[nom], lire(THEMES[nom]), duree); },
  };
})();
