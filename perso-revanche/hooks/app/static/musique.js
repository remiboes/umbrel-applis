'use strict';
// Une musique de fond par jeu, jouée sur de vrais instruments échantillonnés. Morceaux, sources et licences : musique/CREDITS.txt.
const Musique = (() => {
  // Le fichier (son nom change avec son contenu), puis la durée exacte de la boucle en secondes.
  const MORCEAUX = {
    zou: ['zou-781f9e33', 125.62],
    zinzin: ['zinzin-4a48c685', 102.68],
    bataille: ['bataille-8b9c76b9', 91.29],
    domino: ['domino-8bce8a6f', 104.71],
    mancala: ['mancala-5ee7a67a', 95.9],
    flechettes: ['flechettes-f627a135', 115.04],
    bowling: ['bowling-df8fd667', 117.03],
    billard: ['billard-c8b70d28', 128.73],
    aligne: ['aligne-b5d933b6', 121.43],
    mots: ['mots-b6394fd9', 123.58],
    murs: ['murs-02b5d42f', 108.82],
    pions: ['pions-39682ad8', 110.58],
    des: ['des-46aa3312', 128.66],
    reflexes: ['reflexes-01b685e3', 89.36],
  };
  // Chaque fichier contient un peu de la fin avant le début, et un peu du début après la fin. La boucle tourne entre les deux :
  // même si le téléphone décale le son de quelques millièmes en le décodant, le raccord ne s'entend pas.
  const MARGE = .3, NIVEAU = .5, ENTREE = 1.5, SORTIE = .35;

  let allumee = true, voulue = '', enCours = null, demande = null, minuteur = 0, essais = 0, pause = 0;
  try { allumee = localStorage.getItem('revanche-musique') !== '0'; } catch {}

  /** Éteint en douceur ce qui joue, abandonne ce qui arrive, et rend la mémoire. */
  function arreter() {
    demande?.abort(); demande = null;
    if (!enCours) return;
    const { ctx, src, g } = enCours, t = ctx.currentTime; enCours = null;
    src.onended = () => { src.disconnect(); g.disconnect(); src.buffer = null; };
    g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, SORTIE / 4); src.stop(t + SORTIE);
  }
  async function lancer(ctx, nom) {
    const d = demande = new AbortController(), [fichier, duree] = MORCEAUX[nom];
    try {
      const r = await fetch(`/musique/${fichier}.m4a`, { signal: d.signal });
      if (!r.ok) throw new Error(r.status);
      const buffer = await ctx.decodeAudioData(await r.arrayBuffer());
      if (demande !== d) return; // on a changé de jeu entre-temps
      const src = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + .03;
      src.buffer = buffer; src.loop = true; src.loopStart = MARGE; src.loopEnd = MARGE + duree;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(NIVEAU, t + ENTREE);
      src.connect(g); g.connect(Sons.sortie()); src.start(t, MARGE);
      enCours = { ctx, src, g }; essais = 0;
    } catch { // pas de réseau, ou fichier illisible : le jeu continue sans musique, on réessaie plus tard
      if (demande === d) pause = Date.now() + Math.min(60, 5 * 2 ** essais++) * 1000;
    } finally { if (demande === d) demande = null; }
  }
  /** Le son n'est permis qu'après un premier toucher : on attend ce moment pour charger le morceau. */
  function veiller() {
    const ctx = Sons.contexte();
    if (voulue && allumee && !enCours && !demande && ctx?.state === 'running' && !document.hidden && Date.now() >= pause) lancer(ctx, voulue);
  }
  return {
    noms: Object.keys(MORCEAUX),
    get allumee() { return allumee; },
    pour(nom) {
      nom = Object.hasOwn(MORCEAUX, nom) ? nom : ''; if (nom === voulue) return;
      arreter(); voulue = nom; essais = pause = 0; clearInterval(minuteur); if (voulue) minuteur = setInterval(veiller, 250);
    },
    regler(oui) { allumee = oui; try { localStorage.setItem('revanche-musique', oui ? '1' : '0'); } catch {} essais = pause = 0; if (oui) Sons.ouvrir(); else arreter(); },
  };
})();
