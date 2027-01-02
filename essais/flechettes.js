// Fléchettes : ce qu'on voit, ce que le téléphone affiche et ce que le serveur compte doivent être la même chose, dans les 82 cases et au ras des fils.
// node essais/flechettes.js   (il faut Playwright : PLAYWRIGHT=/chemin/vers/playwright, et python3)
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const { spawn, execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const A = path.join(__dirname, '../perso-revanche/hooks/app'), PORT = process.env.PORT || 8103, U = 'http://127.0.0.1:' + PORT, D = fs.mkdtempSync(path.join(os.tmpdir(), 'flechettes-')), IMG = process.env.IMAGES;
const env = { ...process.env, DATA_DIR: D, PORT, APP_PASSWORD: 'x', PYTHONDONTWRITEBYTECODE: '1' }, dodo = ms => new Promise(f => setTimeout(f, ms));
let rates = 0; const ok = (c, t) => { console.log(c ? 'ok  ' : 'RATÉ', t); if (!c) rates++; };
const S20 = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5], mm = v => v / 170, pt = (r, a) => [Math.sin(a) * r, -Math.cos(a) * r];

// --- Les points : le milieu de chaque case, puis ses quatre bords, à 0,2 mm du fil ---
const pts = [], e = mm(.2), q = Math.PI / 20;
const zone = (r0, r1, k, s, m) => {
  const a = k * 2 * q, r = (r0 + r1) / 2, d = q - e / r; pts.push([...pt(r, a), s, m, 'milieu'], [...pt(r0 + e, a), s, m, 'bord intérieur'], [...pt(r1 - e, a), s, m, 'bord extérieur'], [...pt(r, a - d), s, m, 'bord gauche'], [...pt(r, a + d), s, m, 'bord droit']);
};
S20.forEach((s, k) => { zone(mm(15.9), mm(99), k, s, 1); zone(mm(99), mm(107), k, s, 3); zone(mm(107), mm(162), k, s, 1); zone(mm(162), 1, k, s, 2); });
for (let a = 0; a < 6.2; a += .7) { pts.push([...pt(mm(6.35) - e, a), 25, 2, 'bord du centre'], [...pt(mm(6.35) + e, a), 25, 1, 'bord de la bulle'], [...pt(mm(15.9) - e, a), 25, 1, 'bord de la bulle'], [...pt(mm(11), a), 25, 1, 'milieu'], [...pt(1 + e, a + .05), 0, 0, 'juste dehors']); }
pts.push([0, 0, 25, 2, 'milieu']);

const serveur = JSON.parse(execFileSync('python3', ['-c', `
import json, sys
sys.path.insert(0, sys.argv[1])
import flechettes as F
o, r = {"long": True, "double": False}, []
for x, y, *_ in json.load(sys.stdin):
    s = F.nouvelle(o, 0); F.jouer(s, 0, {"x": x, "y": y}, o); e = s["evts"][-1]; r.append([e["s"], e["m"], 501 - s["restes"][0]])
print(json.dumps(r))`, A], { input: JSON.stringify(pts), env }));
ok(serveur.every(([s, m, t], i) => s === pts[i][2] && m === pts[i][3] && t === s * m), `serveur : ${pts.length} points dans 82 cases, au milieu et au ras des fils`);
execFileSync('python3', ['-c', `
import sys
sys.path.insert(0, sys.argv[1])
import flechettes as F
from commun import NUL
o, rate = {"long": False, "double": True}, {"x": 2, "y": 2}
for a, b, attendu in ((100, 90, 1), (90, 100, 0), (90, 90, NUL)):
    s = F.nouvelle(o, 0); s["restes"] = [a, b]
    for t in range(40):
        assert s["fini"] is None, t
        for _ in range(3): F.jouer(s, t % 2, rate, o)
    assert s["fini"] == attendu and s["evts"][-1]["limite"], (s["fini"], attendu)
s = F.nouvelle(o, 0); s["restes"] = [40, 40]; F.jouer(s, 0, {"x": 0, "y": -.976}, o); assert s["fini"] == 0
s = F.nouvelle(o, 0); s["restes"] = [50, 40]; F.jouer(s, 0, {"x": 0, "y": 0}, o); assert s["fini"] == 0
s = F.nouvelle(o, 0); s["restes"] = [20, 40]; F.jouer(s, 0, {"x": 0, "y": -.8}, o); assert s["volee"]["creve"] and s["restes"][0] == 20
s = F.nouvelle(o, 0); del s["tours"]; F.vue(s, 0, o); [F.jouer(s, 0, rate, o) for _ in range(3)]; assert s["tours"] == [1, 0]
o["double"] = False; s = F.nouvelle(o, 0)
for t in range(60): [F.jouer(s, t % 2, rate, o) for _ in range(3)]
assert s["fini"] is None`, A], { env, stdio: 'inherit' });
ok(true, 'serveur : limite de 20 tours, égalité, fin sur un double');

const srv = spawn('python3', [A + '/server.py'], { env, stdio: ['ignore', 'ignore', 'inherit'] }); process.on('exit', () => { srv.kill('SIGKILL'); fs.rmSync(D, { recursive: true, force: true }); });
const post = async (k, u, o) => { const r = await fetch(U + '/api/' + u, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: 'revanche=' + k }, body: JSON.stringify(o) }); return { c: (r.headers.get('set-cookie') || '').match(/revanche=([\w-]+)/)?.[1], d: await r.json() }; };
(async () => {
  await dodo(900);
  const a = (await post('', 'installer', { code: 'x', nom: 'Alix', email: 'a@ex.fr', mdp: 'motdepasse' })).c, j = (await post(a, 'inviter', {})).d.jeton, b = (await post('', 'rejoindre', { jeton: j, oui: true, nom: 'Camille', email: 'b@ex.fr', mdp: 'motdepasse' })).c;
  const nav = await chromium.launch(), tel = async (k, width, height) => { const c = await nav.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); await c.addCookies([{ name: 'revanche', value: k, url: U }]); const p = await c.newPage(); p.on('pageerror', e => ok(false, e.message)); await p.goto(U); await p.waitForSelector('.tuiles'); return p; };
  const r = await tel(a, 412, 915), c = await tel(b, 360, 640);
  await r.evaluate(() => { opts.long = true; location.hash = 'pre/flechettes'; }); await r.click('[data-defier]'); await c.click('[data-accepter]');
  for (const p of [r, c]) await p.waitForFunction(() => document.querySelector('.zone canvas') && !document.querySelector('.attend'), null, { timeout: 40000 });

  // --- Ce qui est dessiné : on plante chaque fléchette, et on regarde la couleur et la case à l'endroit exact où sa pointe entre dans la cible ---
  const voir = p => p.evaluate(pts => {
    const J = JEUX.flechettes, sc = J.scene(), q0 = S.parties.flechettes, mal = [], R = sc.rendu.domElement.clientWidth, V = sc.oeil.position.constructor;
    const face = sc.cible.children.find(o => o.geometry?.type === 'CircleGeometry'), g = face.material.map.image.getContext('2d'), n = g.canvas.width, B = face.geometry.parameters.radius;
    const px = g.getImageData(0, 0, n, n).data, teinte = (x, y) => { let t = [0, 0, 0]; for (let i = -1; i < 2; i++) for (let k = -1; k < 2; k++) { const o = (Math.round(n / 2 + y / B * n / 2 + i) * n + Math.round(n / 2 + x / B * n / 2 + k)) * 4; t = t.map((v, c) => v + px[o + c] / 9); } const [a, b, c] = t; return c > a + 50 ? 'bleu' : a > 170 && b < 130 ? 'orange' : a > 170 ? 'clair' : 'sombre'; };
    sc.mo.metal.computeBoundingBox(); if (Math.abs(sc.mo.metal.boundingBox.min.z) > 1e-6) mal.push('la pointe n’est pas à l’origine du modèle');
    sc.oeil.updateMatrixWorld(); let pire = 0;
    const SEC = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
    for (let i = 0; i < pts.length; i += 3) {
      const l = pts.slice(i, i + 3);
      J.maj({ ...q0, id: 'essai' + i, evts: [], volee: { j: true, f: l.map(([x, y, s, m]) => ({ x, y, s, m })) } });
      l.forEach(([x, y, s, m, ou], k) => {
        const d = sc.plantees[k], axe = new V(0, 0, 1).applyQuaternion(d.quaternion), t = -d.position.z / axe.z, e = d.position.clone().addScaledVector(axe, t), vx = e.x, vy = -e.y; // là où le fer traverse la surface
        const num = SEC.indexOf(s), attendu = s === 25 ? (m === 2 ? 'orange' : 'bleu') : !m ? 'sombre' : m > 1 ? (num % 2 ? 'bleu' : 'orange') : num % 2 ? 'clair' : 'sombre';
        const v = J.valeur(x, y), w = J.valeur(vx, vy), c = teinte(vx, vy), ec = Math.hypot(vx - x, vy - y) * 170; pire = Math.max(pire, ec);
        if (v[0] !== s || v[1] !== m) mal.push(['compte du téléphone', s, m, ou, v]); if (w[0] !== s || w[1] !== m) mal.push(['case visible', s, m, ou, w]); if (c !== attendu) mal.push(['couleur', s, m, ou, c]);
        const sil = Math.abs(Math.hypot(vx, vy) * 170 - Math.hypot(x, y) * 170); if (sil > 1.8) mal.push(['trop loin', s, m, ou, ec]);
        const P = e.clone().project(sc.oeil), B0 = new V(0, 0, 0).project(sc.oeil), B1 = new V(1, 0, 0).project(sc.oeil), ux = (P.x - B0.x) / (B1.x - B0.x); if (Math.abs(ux - vx) > .002) mal.push(['perspective', s, m, ou, ux, vx]);
      });
    }
    JEUX.flechettes.maj({ ...q0 }); return { mal, pire };
  }, pts);
  for (const [nom, p] of [['412x915', r], ['360x640', c]]) { const { mal, pire } = await voir(p); ok(!mal.length, `${nom} : pointe visible = case comptée, ${pts.length} points (écart le plus grand ${pire.toFixed(1)} mm)`); if (mal.length) console.log(mal.length, JSON.stringify(mal.slice(0, 8))); }

  // --- Une vraie partie : triples, doubles, centre et bulle, sur les deux téléphones ---
  const etat = p => p.evaluate(() => { const q = S.parties.flechettes; return { tour: q.tour, restes: q.restes, f: q.volee.f, n: q.evts.at(-1)?.n || 0, att: !!attente }; });
  const volees = [[['T', 20], ['D', 20], ['C']], [['B'], ['T', 19], ['D', 3]], [['S', 20], ['T', 5], ['D', 1]]], pos = ([t, s]) => t === 'C' ? [0, 0] : t === 'B' ? pt(mm(11), 1) : pt({ T: mm(103), D: mm(166), S: .8 }[t], S20.indexOf(s) * 2 * q), vaut = ([t, s]) => t === 'C' ? 50 : t === 'B' ? 25 : s * { T: 3, D: 2, S: 1 }[t];
  const somme = [501, 501]; let n = 0, qui = (await etat(r)).tour ? 0 : 1;
  for (const v of volees) {
    const p = [r, c][qui], o = [c, r][qui];
    for (const d of v) {
      await p.waitForFunction(() => !attente && S.parties.flechettes.tour); const [x, y] = pos(d); await p.evaluate(xy => { // l'étiquette passe vite : on la note dès qu'elle apparaît
        window.vuPts = ''; window.guet?.disconnect(); window.guet = new MutationObserver(() => { const t = document.querySelector('.pts')?.textContent; if (t) window.vuPts = t; }); window.guet.observe(document.querySelector('#jeu'), { childList: true, subtree: true, characterData: true });
        return jouer('flechettes', xy);
      }, { x, y }); n++; somme[qui] -= vaut(d);
      const t = await (await p.waitForFunction(() => window.vuPts, null, { timeout: 9000 })).jsonValue(); if (d[0] !== 'S') ok(t.includes(String(vaut(d))) && t.includes({ T: 'Triple', D: 'Double', C: 'Centre', B: 'Bulle' }[d[0]]), `affiché : ${t}`);
      if (IMG) await p.screenshot({ path: `${IMG}/${n}.png` });
      await p.waitForFunction(k => JEUX.flechettes.scene().plantees.length === k && !document.querySelector('.pts'), v.indexOf(d) + 1, { timeout: 9000 }); await dodo(300);
    }
    await o.waitForFunction(() => JEUX.flechettes.scene().plantees.length === 3, null, { timeout: 15000 }); await dodo(2500);
    const lire = p => p.evaluate(() => JEUX.flechettes.scene().plantees.map(d => [...d.position.toArray(), ...d.quaternion.toArray()].map(v => +v.toFixed(3)).join())), [u, w] = [await lire(p), await lire(o)];
    ok(u.join('|') === w.join('|'), 'mêmes fléchettes, au même endroit, sur les deux téléphones');
    const t = await p.evaluate(() => [...document.querySelectorAll('.restes b')].map(b => +b.textContent)); ok(t[0] === somme[qui] && t[1] === somme[1 - qui], `restes affichés ${t}`);
    qui = 1 - qui;
  }
  await nav.close(); console.log(rates ? `${rates} ratés` : 'Tout va bien'); process.exit(rates ? 1 : 0);
})().catch(e => { console.log('ÉCHEC', e.stack.slice(0, 700)); process.exit(1); });
