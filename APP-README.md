# Edison Deck Manager — Fase 1 (app deck manager)

App statica, nessuna build: `index.html` + `styles.css` + `logic.js` (logica pura) + `app.js` (UI).
Offline-first/PWA per iPad/iPhone Home Screen. Grafica e icona originali, nessun asset Konami.

## Layout dati atteso

L'app cerca i dati in quest'ordine e usa il primo `cards.json` che risponde:

1. `../data/` — layout Fase 1: `app/` e `data/` fratelli (verificato coi dati reali 2026-12-13)
2. `./data/` — deploy piatto, dati dentro la cartella dell'app
3. `./sample/` — campione dev inventato (40 carte finte, passcode 9000xxxx);
   se usato, banner giallo + pill "Dati campione dev" lo dichiarano in UI

File (contratto): `cards.json` (array `id,name,type,frameType,attribute,race,level,atk,def,desc,archetype`),
`banlist.json`, `presets.json` (`name,source,main[],extra[],side[]` passcode),
immagini `images/<passcode>.webp` con passcode **numerico senza zeri iniziali**
(es. `213326.webp`, come prodotto dall'agente dati). Immagini cercate in
`data/images/` → `../images/` → `./images/` → `./data/images/`; se assenti, fallback testuale.

`logic.js` normalizza varianti plausibili di banlist (`{forbidden/limited/semiLimited:[id]}`,
mappa `id→stato`, array `{id,status}`) e wrapper `{cards:[…]}` / `{presets:[…]}`.

## Funzioni

- **Catalogo**: ricerca nome/testo/archetipo, filtri tipo/attributo/razza/livello/ATK≥/DEF≥/banlist,
  ordinamento, badge Forbidden/Limited/Semi-Limited, dettaglio zoom chiudibile (X, tocco sfondo, Esc),
  +Main/+Extra/+Side verso il mazzo attivo con controllo copie/banlist.
- **Mazzi** (localStorage, multipli): nuovo/duplica/rinomina/elimina; Main 40–60, Extra 0–15 solo
  Fusion/Synchro, Side 0–15; copie massime da banlist sul totale Main+Extra+Side; legalità in tempo
  reale con errori espliciti; statistiche tipi/curva livelli/attributi/razze; test mano 5/6 + pesca 1;
  probabilità ipergeometriche di apertura; import/export `.ydk` e testo, copia testo,
  backup JSON di tutti i mazzi (export/import).
- **Preset**: libreria con fonte e legalità, apri (sola lettura), copia nei propri mazzi, export `.ydk`.
- **Simulatore**: placeholder strutturato e onesto (motore non integrato), slot mazzo/bot/motore,
  check dispositivo WebAssembly/JSPI, regole Edison da applicare.
- **Offline**: `sw.js` (shell+dati+immagini cache-first, JSON dati network-first con fallback),
  `manifest.webmanifest`, icone SVG/PNG originali, pannello Prepara/Verifica con conteggi reali
  da Cache Storage, crediti/licenze (EDOPro AGPL-3.0, YGOPRODeck, fan app non affiliata Konami).

## Test

```sh
node --check logic.js && node --check app.js && node --check sw.js
node --test tests/logic.test.js   # 12 test: legalità, banlist, .ydk/testo/backup roundtrip, probabilità, filtri, stats
```

Verifica integrazione coi dati reali (2026-12-13, sola lettura di `../data/`):
3.674 carte, banlist 43 Forbidden / 70 Limited / 19 Semi-Limited, 18 preset **tutti legali**
secondo `validateDeck`. Nota: la fattibilità citava 3.671 carte, i dati ne hanno 3.674 (+3, da chiarire
con l'agente dati). Immagini preset in corso di download al momento della verifica: quelle mancanti
usano il fallback testuale e il pannello Offline le conta come "non trovate".

## Manca per integrazione completa

1. **Motore/simulatore**: integrare il prototipo `ocgcore-wasm` dell'altro agente nella sezione
   Simulatore (slot già pronti), bot JS per preset, verifica JSPI su iPad di Roberto.
2. **Immagini preset complete** in `data/images/` + "Prepara offline" sul dispositivo e prova
   modalità aereo da Home (non verificabile da qui).
3. **Deploy**: pubblicare `app/` + `data/` come fratelli (o dati in `app/data/`) su HTTPS;
   bump di `CACHE_NAME` in `sw.js`/`app.js` a ogni release.
4. Chiarire conteggio pool 3.674 vs 3.671 atteso.
