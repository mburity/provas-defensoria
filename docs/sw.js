// Busca sempre a versão nova e guarda uma cópia para o app abrir sem internet.
const NOME = 'provas-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(NOME);
    try { const r = await fetch(e.request, { cache: 'no-cache' }); if (r.ok) e.waitUntil(c.put(e.request, r.clone())); return r; }
    catch (x) { const g = await c.match(e.request, { ignoreSearch: true }); if (g) return g; throw x; }
  })());
});
