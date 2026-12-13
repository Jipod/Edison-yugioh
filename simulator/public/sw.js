// Offline simulatore Edison: precache UI, motore WASM, dati carte/script (chunk), immagini preset.
const CACHE = 'edison-sim-v3';
const ASSETS = [
  './', 'index.html', 'app.js', 'style.css', 'credits.html',
  '../src/edison-engine.js', '../src/bot.js', '../src/chain-mode.js',
  '../data/cards.json', '../data/scripts-1.json', '../data/scripts-2.json', '../data/scripts-3.json',
  '../data/decks.json', '../data/banlist-2010-03.json', '../data/manifest.json',
  '../vendor/ocgcore-wasm/index.js',
  '../vendor/ocgcore-wasm/chunk-6GYI7QPM.js',
  '../vendor/ocgcore-wasm/chunk-L5TW24SS.js',
  '../vendor/ocgcore-wasm/ocgcore.sync-QT457TNR.js',
  '../vendor/ocgcore-wasm/ocgcore.sync-VACWSK37.js',
  '../../images-1.js', '../../images-2.js', '../../images-3.js',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) =>
    Promise.all(ASSETS.map((u) => fetch(u).then((r) => { if (r.ok) return c.put(u, r); }).catch(() => {})))
  ).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) =>
    Promise.all(ks.filter((k) => k !== CACHE && k.startsWith('edison-sim')).map((k) => caches.delete(k)))
  ).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((r) => {
    if (r.ok && new URL(e.request.url).origin === self.location.origin) {
      const copy = r.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
    }
    return r;
  })));
});
