// A Bancinha divide o endereço com os outros apps: aqui só se mexe nos caches que começam com "bancinha-".
const VERSAO = 'bancinha-v14';
const BASE = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', ...['app', 'fichas', 'arte', 'estado', 'nuvem', 'cofre', 'ia', 'palavras', 'repetidas'].map(f => `js/${f}.js`), 'icons/icone-180.png', 'icons/icone-192.png', 'fonts/baloo2.woff2', 'fonts/onest.woff2'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(VERSAO).then(c => c.addAll(BASE.map(u => new Request(u, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('bancinha-') && k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(VERSAO).then(async c => {
    const lim = new AbortController(), t = setTimeout(() => lim.abort(), 5000);
    try { const r = await fetch(e.request.mode === 'navigate' ? e.request.url : e.request, { cache: 'no-cache', signal: lim.signal }); if (r.ok) e.waitUntil(c.put(e.request, r.clone())); return r; }
    catch { return (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' ? c.match('index.html') : Response.error()); }
    finally { clearTimeout(t); }
  }));
});
