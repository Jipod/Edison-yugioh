# Edison — simulatore EDOPro offline (Fase 2)

Duello Edison completo nel browser, **offline**, con il vero motore
Project Ignis/EDOPro compilato in WebAssembly (`ocgcore-wasm` 0.1.7,
build **sync**: niente JSPI, quindi niente dipendenza da Safari 27 —
da verificare comunque su iPad, vedi sotto).

Regole impostate: **Master Rule 1** (`MODE_MR1`: ignition priority
`obsolete_ignition`, primo giocatore pesca `first_turn_draw`, una sola
Field Spell scoperta, trigger/negazioni d'epoca) + `TCG_SEGOC_NONPUBLIC`
+ `TCG_SEGOC_FIRSTTRIGGER`, 8000 LP, mano iniziale 5, Extra solo
Fusion/Synchro, banlist marzo 2010 (43/70/19) validata a livello deck.

Fase 2: UI campo da duello a schermata unica (immagini preset incorporate,
mano a ventaglio, drag & drop, menu contestuali, animazioni, registro in
drawer), scelta mazzo proprio salvato o preset, bot da uno dei 18 preset,
chi inizia casuale/manuale, partita singola o match Bo3 con sideboard.
Dati/script motore per l'intero pool Edison (3.750 carte incl. token;
`data/scripts-1/2/3.json`, rigenerabili con `tools/build-data.py` da
BabelCDB + CardScripts). Bot euristico (`src/bot.js`) con euristiche per
archetype principali: non è un AI competitiva.

## Prova rapida

```bash
cd engine
npm install        # solo per i test Node (la pagina usa vendor/)
npm test           # duello bot-vs-bot headless + smoke sul percorso vendor
npm run serve      # poi apri http://localhost:8765/public/
```

Su iPad: servi la cartella `engine/` da un host HTTPS (o LAN con
`python3 -m http.server` + IP del PC, solo per prova: il service worker
richiede HTTPS o localhost), apri `public/`, "Aggiungi a Home", poi
riapri in modalità aereo: il SW precacha motore+dati+script (~2,1 MB).
Verifica: duello avviato, mano visibile, azioni toccabili, bot risponde.

## Architettura / integrazione nell'app finale

```
engine/
  vendor/ocgcore-wasm/   build sync di ocgcore-wasm 0.1.7 (WASM base64 in JS)
  src/edison-engine.js   wrapper Edison (browser+Node, nessuna dipendenza)
  src/bot.js             bot euristico
  data/cards.json        58 carte preset (formato core + nome/testo/str)
  data/scripts.json      script Lua preset + utility Project Ignis
  data/decks.json        i 2 preset (passcode)
  data/banlist-2010-03.json  limiti 0/1/2 per passcode (132 carte)
  public/                UI touch minima + service worker + crediti
  test/headless.mjs      duello scriptato bot-vs-bot in Node
  tools/build-data.py    rigenera data/ da BabelCDB + CardScripts clonati
```

Per integrare: copia `vendor/`, `src/`, `data/` (o i dati completi
generati dal deck manager) e chiama:

```js
import * as ocg from './vendor/ocgcore-wasm/index.js';
import { createEdisonDuel, validateDeck } from './src/edison-engine.js';

const duel = await createEdisonDuel({ ocg, cards, scripts, deckA, deckB, seed });
// duel.pending: { player, kind, prompt?, actions:[{id,kind,label,code}],
//                 multi?: {min,max,amount?,options:[{index,label,code}],canCancel} }
// duel.respond({actionId}) | duel.respond({selection:[indici]}) | duel.respond({cancel:true})
// duel.botStep()           // una mossa del bot per il pending corrente
// duel.state(viewer)       // LP/turno/fase/campo/mano (carte avversarie coperte mascherate)
// duel.log, duel.ended, duel.winner, duel.destroy()
```

`cards` = mappa passcode → `{code,alias,setcodes[],type,level,attribute,
race,attack,defense,lscale,rscale,link_marker,name,desc,strings[]}`;
`scripts` = mappa nome file → contenuto Lua; `deckA/B` = `{main:[code],extra:[code]}`.
Tutto precaricato in memoria: `cardReader`/`scriptReader` del core sync
devono rispondere in modo sincrono (è il motivo della build sync).

Per il pool completo Edison (3.671 carte) il deck manager dovrà generare
`cards.json`/`scripts.json` per tutte le carte legali: script official
interi ≈ 56 MB non compressi (13.575 file), da filtrare sul pool Edison
e comprimere; le utility root sono ~560 KB e vanno sempre incluse tutte
(`utility.lua` carica ogni `proc_*.lua`).

## Peso asset (prototipo, non compresso)

| Parte | Peso |
|---|---|
| vendor ocgcore-wasm sync (WASM base64) | 1.357 KB (gzip ≈ 470 KB) |
| data/scripts.json | 651 KB (gzip ≈ 124 KB) |
| data/cards+decks+banlist | 30 KB |
| src + public | 46 KB |
| **Totale** | **≈ 2,1 MB** |

## Test headless (Node 24, reale)

`node test/headless.mjs <seed> 2000` — bot vs bot fino a fine duello:

| seed | azioni | turni | vincitore | RETRY |
|---|---|---|---|---|
| 42 | 433 | 17 | G1 | 0 |
| 7 | 260 | 8 | G2 | 0 |
| 1234 | 226 | 9 | G1 | 0 |
| 999 | 309 | 9 | G1 | 0 |
| 2026 | 260 | 6 | G2 | 0 |
| 31337 | 288 | 8 | G2 | 0 |

Osservati in log: pesca primo giocatore, evocazioni normali/speciali/
tributo, Synchro (anche via Vayu), catene e risposte (Bottomless,
Icarus, Kalut…), battle con danni LP, selezioni carta/tributo/somma/
materiali/posizione/zona/opzione, announce number (Card Trooper),
fine duello per LP. `test/vendor-smoke.mjs` ripete con l'import
`vendor/` usato dalla pagina.

## Limiti onesti / note tecniche scoperte

- **Non ancora provato su iPad/Safari vero** (solo Node + asset serviti
  via HTTP locale). La build sync non usa JSPI; resta da verificare
  memoria/tempo di avvio WASM su iPadOS 27 e il SW da Home.
- Il core gira sul main thread: ogni `duelProcess` è sincrono; per
  l'app finale valutare un Web Worker se l'UI scatta.
- Testi carta = CDB attuale, **non pre-errata** Edison; script = quelli
  moderni Project Ignis (alcune carte possono comportarsi post-errata).
- `constant.lua`+`utility.lua` vanno caricati con `loadScript` prima
  dei mazzi, altrimenti gli script carta falliscono in silenzio
  (`GetID` nil) e le carte restano vanilla.
- Il core non mescola i deck all'avvio: mescola il wrapper in JS
  (RNG seedato). Gli shuffle in-duello li fa il core.
- `OcgQueryFlags.TYPE` rompe il parser query di ocgcore-wasm 0.1.7
  (eof/disallineamento): il wrapper non lo usa, type dal DB.
- `field_mask` di SELECT_PLACE è relativo al giocatore che sceglie;
  la risposta vuole il player assoluto. `ANNOUNCE_NUMBER`: value = indice.
- Al messaggio WIN il client deve fermarsi: il core continua a generare
  finestre se riceve altre risposte.
- SELECT_PLACE con count>1, announce race/attrib (dichiara un valore
  fisso) e sort (ordine invariato) sono gestiti in modo minimale:
  nessuna carta dei preset li richiede in forma complessa.
- Bot: niente pianificazione, niente lettura delle coperte avversarie,
  scelte di target/costo euristiche. Va bene per provare il motore,
  non come avversario finale per i preset top tier.
- Nessuna immagine carta: UI testuale.

Licenze/crediti: `NOTICE.md`, `LICENSE-AGPL-3.0.txt`,
`vendor/ocgcore-wasm/LICENSE.md`, `public/credits.html`.
