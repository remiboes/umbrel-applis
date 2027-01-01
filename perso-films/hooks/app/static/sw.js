// Réseau d'abord ; la dernière copie ne sert que si le serveur est injoignable.
const CACHE = 'films-vus-1';
const FICHIERS = ['./', 'style.css', 'affiches.js', 'app.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'fonts/big-shoulders.woff2', 'fonts/big-shoulders-ext.woff2', 'fonts/instrument-sans.woff2', 'api/films'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('films-vus-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/export')) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const r = await fetch(e.request);
      if (r.ok && !r.redirected) await c.put(e.request, r.clone());
      return r;
    } catch (err) {
      const r = await c.match(e.request);
      if (!r) throw err;
      if (!u.pathname.endsWith('/api/films')) return r;
      const h = new Headers(r.headers); h.set('X-Hors-Ligne', '1');
      return new Response(r.body, { status: 200, headers: h });
    }
  })());
});
