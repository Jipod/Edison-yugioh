// Offline: precache di tutto il prototipo (motore WASM incluso in JS, dati, script).
const CACHE = 'edison-engine-v1';
const ASSETS = [
  './', 'index.html', 'app.js', 'credits.html',
  '../src/edison-engine.js', '../src/bot.js',
  '../data/cards.json', '../data/scripts.json', '../data/decks.json', '../data/banlist-2010-03.json',
  '../vendor/ocgcore-wasm/index.js',
  '../vendor/ocgcore-wasm/chunk-6GYI7QPM.js',
  '../vendor/ocgcore-wasm/chunk-L5TW24SS.js',
  '../vendor/ocgcore-wasm/ocgcore.sync-QT457TNR.js',
  '../vendor/ocgcore-wasm/ocgcore.sync-VACWSK37.js',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
});
self.addEventListener('fetch', (e) => {
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)));
});
