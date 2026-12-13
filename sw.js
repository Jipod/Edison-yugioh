/* Edison Deck Manager — service worker.
   Cache-first per app/dati/immagini (offline-first), network-first con
   fallback cache per i JSON dati così un aggiornamento dati viene visto
   quando c'è rete, ma l'app parte comunque offline.
   Bump CACHE_NAME a ogni release dell'app. */
'use strict';
var CACHE_NAME = 'edison-deck-v4';
var SHELL = [
  './', './index.html', './styles.css', './logic.js', './app.js',
  './manifest.webmanifest', './icon.svg', './images-1.js', './images-2.js', './images-3.js',
  './simulator/public/index.html', './simulator/public/app.js', './simulator/public/style.css', './simulator/public/credits.html',
  './simulator/src/edison-engine.js', './simulator/src/bot.js', './simulator/src/chain-mode.js',
  './simulator/vendor/ocgcore-wasm/chunk-6GYI7QPM.js',
  './simulator/vendor/ocgcore-wasm/chunk-L5TW24SS.js',
  './simulator/vendor/ocgcore-wasm/index.js',
  './simulator/vendor/ocgcore-wasm/ocgcore.sync-QT457TNR.js',
  './simulator/vendor/ocgcore-wasm/ocgcore.sync-VACWSK37.js',
  './simulator/data/cards.json', './simulator/data/scripts-1.json', './simulator/data/scripts-2.json', './simulator/data/scripts-3.json', './simulator/data/manifest.json',
  './simulator/data/decks.json', './simulator/data/banlist-2010-03.json'
];
/* Dati: prova entrambi i layout (../data fratello, ./data piatto) + campione dev.
   I 404 vengono ignorati: in cache finisce solo ciò che esiste davvero. */
var DATA_CANDIDATES = [
  '../data/cards.json', '../data/banlist.json', '../data/presets.json',
  './data/cards.json', './data/banlist.json', './data/presets.json',
  './sample/cards.json', './sample/banlist.json', './sample/presets.json'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(SHELL.concat(DATA_CANDIDATES).map(function (url) {
        return fetch(url).then(function (res) {
          if (res.ok) return cache.put(url, res);
        }).catch(function () { /* assente: ok, fallback a runtime */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(names.filter(function (n) { return n !== CACHE_NAME; })
        .map(function (n) { return caches.delete(n); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // niente cache cross-origin

  var isData = /\/(cards|banlist|presets)\.json$/.test(url.pathname);
  if (isData) {
    // network-first: dati freschi se c'è rete, cache se offline
    event.respondWith(
      fetch(req).then(function (res) {
        if (res.ok) {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match(req, { ignoreSearch: true }).then(function (hit) {
          return hit || new Response('{"error":"offline, dati non in cache"}',
            { status: 504, headers: { 'Content-Type': 'application/json' } });
        });
      })
    );
    return;
  }

  // shell + immagini preset: cache-first, poi rete (e salva in cache)
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res.ok && (/\.(webp|png|svg|css|js|html|webmanifest)$/.test(url.pathname) || url.pathname.endsWith('/'))) {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () {
        if (req.mode === 'navigate') return caches.match('./index.html');
        return new Response('', { status: 504 });
      });
    })
  );
});
