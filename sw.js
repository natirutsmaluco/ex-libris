/* Ex Libris v2 — funciona offline: app em cache; bases de ISBN sempre pela rede */
const V = 'exlibris-v11';
const SHELL = ['./', './index.html', './app.js', './texto.js', './ficha.js', './covers.js', './xlsx.js', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
const IMG = /m\.media-amazon\.com|covers\.openlibrary\.org|archive\.org|books\.google|googleusercontent\.com|brasilapi|mercadoeditorial/;
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
// outros apps publicados no mesmo endereço dividem este armazenamento: aqui só saem as cópias antigas do Ex Libris
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('exlibris-') && k !== V && k !== 'exlibris-capas').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // sempre confere com o servidor (no-cache = revalida, não baixa de novo o que não mudou)
    e.respondWith(fetch(new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' })).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(ca => ca.put(req, c)); } return r; })
      .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html'))));
  } else if (/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/.test(url.host)) {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => {
      if (res.ok || res.type === 'opaque') { const c = res.clone(); caches.open(V).then(ca => ca.put(req, c)); }
      return res;
    })));
  } else if (req.destination === 'image' && req.mode === 'no-cors' && IMG.test(url.host)) {
    // capas: guarda para ver a estante sem internet
    e.respondWith(caches.open('exlibris-capas').then(ca => ca.match(req).then(r => r || fetch(req).then(res => { if (res.ok || res.type === 'opaque') ca.put(req, res.clone()); return res; }))));
  }
});
