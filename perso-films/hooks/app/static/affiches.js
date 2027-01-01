// Dessine une affiche abstraite par film : le même titre donne toujours la même image.
const Affiches = (() => {
  // fond, forme principale, ombre, lumière, texte
  const TEINTES = [
    ['#f2542d', '#7a1626', '#4a0a18', '#ffd9b8', '#2b040c'],
    ['#f6c9c0', '#d83a52', '#8d1a36', '#fff4ec', '#4a0a1e'],
    ['#0f5e5a', '#7fd6c2', '#0a3b3c', '#f6efd9', '#f6efd9'],
    ['#f3b53f', '#c4451f', '#6d1c14', '#fff0c4', '#45100d'],
    ['#22376e', '#e98aa2', '#141f45', '#ffe3dc', '#ffe3dc'],
    ['#dfe6d2', '#3f7a5c', '#1c4534', '#fbfff0', '#12301f'],
    ['#6b2a63', '#f59a6c', '#3a1338', '#ffe2c9', '#ffe2c9'],
    ['#bfe0ea', '#1f6f96', '#103d5c', '#ffffff', '#0b2a42'],
  ];
  // Repère 200 x 300 ; le titre occupe le haut, le dessin le bas.
  const SCENES = [
    c => `<circle cx="138" cy="168" r="44" fill="${c[3]}"/><path d="M0 232Q50 168 104 214T200 196V300H0Z" fill="${c[1]}"/><path d="M0 268Q70 214 132 252T200 240V300H0Z" fill="${c[2]}"/>`,
    c => `<path d="M24 124L196 236V300H40Z" fill="${c[3]}" opacity=".55"/><ellipse cx="122" cy="272" rx="74" ry="17" fill="${c[3]}"/><path d="M116 268v-38q0-12 8-12t8 12v38z" fill="${c[2]}"/><circle cx="124" cy="208" r="9" fill="${c[2]}"/><path d="M8 108l26 8-7 22-26-8z" fill="${c[1]}"/>`,
    c => `<rect x="28" y="142" width="62" height="158" fill="${c[1]}"/><rect x="90" y="176" width="48" height="124" fill="${c[2]}"/><rect x="138" y="124" width="46" height="176" fill="${c[1]}"/>${[0, 1, 2, 3, 4].map(i => `<rect x="${i % 2 ? 62 : 40}" y="${156 + i * 24}" width="13" height="13" fill="${c[3]}"/><rect x="${i % 2 ? 148 : 164}" y="${140 + i * 27}" width="10" height="14" fill="${c[3]}"/>`).join('')}`,
    c => [92, 70, 48, 26].map((r, i) => `<circle cx="100" cy="204" r="${r}" fill="${c[[1, 3, 2, 3][i]]}"/>`).join('') + `<circle cx="100" cy="204" r="9" fill="${c[2]}"/>`,
    c => `<path d="M0 186q25-22 50 0t50 0 50 0 50 0V300H0Z" fill="${c[1]}"/><path d="M0 222q25-22 50 0t50 0 50 0 50 0V300H0Z" fill="${c[2]}"/><path d="M76 190h62l-12 20H90z" fill="${c[3]}"/><path d="M104 130v56H76z" fill="${c[3]}"/><path d="M109 142v44h22z" fill="${c[3]}"/>`,
    c => `<path d="M56 300V184a44 44 0 0188 0V300Z" fill="${c[2]}"/><path d="M70 300V186a30 30 0 0160 0V300Z" fill="${c[3]}"/><path d="M70 300h60l44 0-44-34z" fill="${c[3]}" opacity=".6"/><path d="M94 284v-40q0-10 7-10t7 10v40z" fill="${c[1]}"/><circle cx="101" cy="225" r="8" fill="${c[1]}"/>`,
    c => `<path d="M0 300L84 160l38 62 22-32 56 110Z" fill="${c[1]}"/><path d="M84 160l38 62 48 78H92Z" fill="${c[2]}"/><path d="M84 160l-20 33 12-5 9 10 8-9 11 4z" fill="${c[3]}"/><circle cx="160" cy="146" r="15" fill="${c[3]}"/>`,
  ];
  const hash = s => { let h = 2166136261; for (const x of s) h = Math.imul(h ^ x.codePointAt(0), 16777619); h ^= h >>> 15; return h >>> 0; };
  return {
    dessiner(titre) {
      const h = hash(titre.trim().toLocaleLowerCase('fr')), c = TEINTES[h % TEINTES.length];
      return { encre: c[4], svg: `<svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="200" height="300" fill="${c[0]}"/>${SCENES[(h >>> 8) % SCENES.length](c)}<rect y="266" width="200" height="34" fill="${c[0]}"/></svg>` };
    },
  };
})();
