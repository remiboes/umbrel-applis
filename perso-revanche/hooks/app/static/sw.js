// Réseau d'abord pour l'appli, copie locale si le serveur est injoignable. Les parties ne passent jamais par la copie.
const V = 'revanche-__V__';
const FIXES = 'revanche-fixes'; // moteur 3D, musiques, bruitages et images des jeux : gardés d'une version à l'autre, leur nom change avec leur contenu
const FICHIERS = ['/', '/style.css?v=__V__', '/dessins.js?v=__V__', '/sons.js?v=__V__', '/musique.js?v=__V__', '/scenes.js?v=__V__', '/app.js?v=__V__', '/zou.js?v=__V__', '/bataille.js?v=__V__', '/plateau.js?v=__V__', '/mancala.js?v=__V__', '/domino.js?v=__V__', '/flechettes.js?v=__V__', '/bowling.js?v=__V__', '/billard.js?v=__V__', '/aligne.js?v=__V__', '/mots.js?v=__V__', '/murs.js?v=__V__', '/pions.js?v=__V__', '/des.js?v=__V__', '/reflexes.js?v=__V__', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/fonts/sg.woff2', '/fonts/sg-ext.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== FIXES).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith((async () => {
    const c = await caches.open(/^\/(lib|musique|sons|images)\//.test(u.pathname) ? FIXES : V), page = e.request.mode === 'navigate', cle = page ? '/' : e.request;
    // L'adresse des fichiers change avec leur contenu : la copie est donc toujours bonne, et l'ouverture immédiate.
    if (!page) { const r = await c.match(cle); if (r) return r; }
    try {
      const r = await fetch(e.request, page ? { signal: AbortSignal.timeout(4000) } : {});
      if (r.ok) await c.put(cle, r.clone()).catch(() => {});
      else if (r.status >= 502) return await c.match(cle) || r;
      return r;
    } catch (err) {
      const r = await c.match(cle);
      if (!r) throw err;
      return r;
    }
  })());
});
// Le serveur réveille le téléphone sans rien dire ; on vient lire chez lui ce qu'il y a à afficher.
self.addEventListener('push', e => e.waitUntil((async () => {
  let n = { titre: 'Revanche', texte: 'Un défi t’attend.' };
  try { const r = await fetch('/api/notif', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); if (r.ok) n = await r.json(); } catch {}
  await self.registration.showNotification(n.titre, { body: n.texte, tag: 'defi', renotify: true, icon: '/icon-192.png', badge: '/badge.png', lang: 'fr', vibrate: [80, 60, 80], data: n.lien || '/' });
})()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const [f] = await self.clients.matchAll({ type: 'window' });
    const lien = e.notification.data || '/';
    if (f) try { await f.focus(); if (lien !== '/') await f.navigate(lien); return; } catch {}
    await self.clients.openWindow(lien);
  })());
});
