// Les images des jeux, prises dans les vraies parties. Le nom d'un fichier change avec son contenu.
// fond : couleur sous l'image · court : nom sous la vignette · haute : image en grand · large : vignette · vers : cadrage de la vignette
'use strict';
const SCENES = {
  zou: { fond: '#2b0f29', court: 'Zou', sous: 'Vide ta main en premier', haute: '/images/zou-p-4c0996a1.webp', large: '/images/zou-l-83197571.webp', vers: '50% 35%' },
  bataille: { fond: '#06304f', court: 'Bataille', sous: 'Coule les cinq navires d’en face', haute: '/images/bataille-p-f40bbcda.webp', large: '/images/bataille-l-a2eb6ccf.webp' },
  domino: { fond: '#5a3206', court: 'Dominos', sous: 'Pose tout avant l’autre', haute: '/images/domino-p-955f70a3.webp', large: '/images/domino-l-550d83dc.webp' },
  mancala: { fond: '#4a2611', court: 'Mancala', sous: 'Sème tes billes, remplis ton grenier', haute: '/images/mancala-p-35cbe70c.webp', large: '/images/mancala-l-c9786c0a.webp' },
  flechettes: { fond: '#4a0a22', court: 'Fléchettes', sous: '301, pile à zéro', haute: '/images/flechettes-p-5483c4c7.webp', large: '/images/flechettes-l-d368b32a.webp' },
  bowling: { fond: '#43130a', court: 'Bowling', sous: 'Dix quilles, deux lancers', haute: '/images/bowling-p-d416bda6.webp', large: '/images/bowling-l-570f2f7f.webp' },
  billard: { fond: '#0a3d2b', court: 'Billard', sous: 'Pleines ou rayées, puis la noire', haute: '/images/billard-p-5bb2b195.webp', large: '/images/billard-l-ca643c42.webp' },
  aligne: { fond: '#122a86', court: 'Aligne 4', sous: 'Quatre jetons à la suite', haute: '/images/aligne-p-cab543fb.webp', large: '/images/aligne-l-23cf49f5.webp' },
  mots: { fond: '#35215f', court: 'Mots', sous: 'Le même mot caché pour vous deux', haute: '/images/mots-p-32f6ab00.webp', large: '/images/mots-l-aca63281.webp', vers: '0 0' },
  murs: { fond: '#54401f', court: 'Murs', sous: 'Traverse la cour avant l’autre', haute: '/images/murs-p-17cfba59.webp', large: '/images/murs-l-c009fa60.webp', vers: '50% 60%' },
  pions: { fond: '#24481a', court: 'Pions', sous: 'Trouve le drapeau d’en face', haute: '/images/pions-p-c533d5d5.webp', large: '/images/pions-l-ea14b4d6.webp' },
  des: { fond: '#0a3b42', court: 'Dés', sous: 'Annonce, bluffe, ou dis « menteur »', haute: '/images/des-p-e8d634a3.webp', large: '/images/des-l-2d7943b6.webp' },
  reflexes: { fond: '#5f3800', court: 'Réflexes', sous: 'Le premier qui tape gagne', haute: '/images/reflexes-p-9aa62005.webp', large: '/images/reflexes-l-673cfe18.webp', vers: '50% 60%' },
};
