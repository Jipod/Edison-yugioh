# NOTICE — crediti e licenze

Prototipo fan-made, non commerciale, non affiliato a Konami.
Yu-Gi-Oh!, nomi e testi delle carte sono © Konami Holdings Corporation.

## Componenti di terze parti

- **Motore duello (ocgcore / EDOPro core)** — Project Ignis, edo9300/ygopro-core,
  https://github.com/edo9300/ygopro-core — **AGPL-3.0-or-later**
  (testo in `LICENSE-AGPL-3.0.txt`). Qui è incluso compilato in WebAssembly
  (base64 dentro `vendor/ocgcore-wasm/ocgcore.sync-*.js`, core v11.0);
  il Corresponding Source è il repository upstream sopra.
- **ocgcore-wasm 0.1.7** (wrapper JS + build Emscripten) — n1xx1,
  https://github.com/n1xx1/ocgcore-wasm, npm `ocgcore-wasm` — wrapper **MIT**
  (`vendor/ocgcore-wasm/LICENSE.md`). Inclusa solo la build *sync*
  (niente JSPI).
- **Script carte Lua** — ProjectIgnis/CardScripts,
  https://github.com/ProjectIgnis/CardScripts, commit
  `35c181d29d86d0cb9b457069ba466c88dab3d20f` — **AGPL-3.0** (COPYING upstream).
  In `data/scripts.json`: script delle sole carte dei preset + utility root.
- **Database carte** — ProjectIgnis/BabelCDB (`cards.cdb`),
  https://github.com/ProjectIgnis/BabelCDB, commit
  `59c0a67a6b774af3bd43e506d31ab6946c01124e`.
  In `data/cards.json`: solo le 58 carte dei preset (+ token Gorz),
  estratte con `tools/build-data.py`. Testi carta © Konami.

## Codice di questo prototipo

`src/`, `public/`, `test/`, `tools/` — rilasciato sotto **AGPL-3.0-or-later**
(come il core a cui si collega). Se l'app finale viene pubblicata
(GitHub Pages ecc.), AGPL richiede di offrire il sorgente corrispondente
dell'intera opera combinata: tenere pubblico il repository dell'app e
questa pagina crediti soddisfa in pratica l'obbligo per un fan project.
