// Réseau d'abord, copie locale si le serveur est injoignable.
const V = 'ade-__V__', DATA = 'ade-data';
const FICHIERS = ['/', '/style.css?v=__V__', '/app.js?v=__V__', '/scenes.js?v=__V__', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/fonts/sg.woff2', '/fonts/sg-ext.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => ![V, DATA].includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const api = u.pathname === '/api/etat';
  e.respondWith((async () => {
    const c = await caches.open(api ? DATA : V), cle = e.request.mode === 'navigate' ? '/' : e.request;
    const secours = async () => {
      const r = await c.match(cle);
      if (!r || !api) return r;
      const h = new Headers(r.headers); h.set('X-Hors-Ligne', '1');
      return new Response(r.body, { status: 200, headers: h });
    };
    try {
      const r = await fetch(e.request, api ? { signal: AbortSignal.timeout(8000) } : {});
      if (r.ok) await c.put(cle, r.clone()).catch(() => {});
      else if (r.status >= 502) return await secours() || r; // tunnel ouvert mais serveur éteint
      return r;
    } catch (err) {
      const r = await secours();
      if (!r) throw err;
      return r;
    }
  })());
});
