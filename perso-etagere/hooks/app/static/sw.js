// Réseau d'abord pour l'appli et les données, copie locale si le serveur est injoignable. Images : copie d'abord.
const V = 'etagere-__V__', IMG = 'etagere-img', DATA = 'etagere-data';
const FICHIERS = ['/', '/style.css?v=__V__', '/app.js?v=__V__', '/affiches.js?v=__V__', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/fonts/sg.woff2', '/fonts/sg-ext.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => ![V, IMG, DATA].includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname === '/api/exporter' || u.pathname === '/api/recherche' || u.pathname.startsWith('/api/personnes') || u.pathname === '/etagere.apk') return;
  const api = u.pathname.startsWith('/api/'), img = u.pathname.startsWith('/img/');
  e.respondWith((async () => {
    const c = await caches.open(img ? IMG : api ? DATA : V), cle = e.request.mode === 'navigate' ? '/' : e.request;
    if (img) { const r = await c.match(cle); if (r) return r; }
    try {
      const r = await fetch(e.request);
      if (r.ok) await c.put(cle, r.clone()).catch(() => {});
      return r;
    } catch (err) {
      const r = await c.match(cle);
      if (!r) throw err;
      if (!api) return r;
      const h = new Headers(r.headers); h.set('X-Hors-Ligne', '1');
      return new Response(r.body, { status: 200, headers: h });
    }
  })());
});

// Le serveur réveille le téléphone sans rien dire ; on vient lire chez lui ce qu'il y a à afficher.
self.addEventListener('push', e => e.waitUntil((async () => {
  let ns = [];
  try { const r = await fetch('/api/abonnement/lire', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); if (r.ok) ns = await r.json(); } catch {}
  if (!ns.length) ns = [{ titre: 'Étagère', texte: 'Il y a du nouveau dans tes séries.', lien: '/', sujet: 'groupe' }];
  await Promise.all(ns.map(n => self.registration.showNotification(n.titre, { body: n.texte, tag: n.sujet, icon: '/icon-192.png', badge: '/badge.png', lang: 'fr', data: n.lien })));
})()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const lien = new URL(e.notification.data || '/', location.origin).href, [f] = await self.clients.matchAll({ type: 'window' });
    if (f) try { await f.focus(); await f.navigate(lien); return; } catch {}
    await self.clients.openWindow(lien);
  })());
});
