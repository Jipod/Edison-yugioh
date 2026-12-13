# Edison Yu-Gi-Oh! — Deck Manager + Simulatore (Fase 2)

Web app offline-first per il formato Edison (banlist marzo 2010, Master Rule 1),
pensata per iPhone/iPad Home Screen. Fan app non affiliata a Konami.
Live: https://jipod.github.io/Edison-yugioh/ (E maiuscola: il repo si chiama
`Edison-yugioh` e i path Pages sono case-sensitive).

## Contenuto
- Deck manager completo: catalogo 3.674 carte legali Edison offline, banlist
  43/70/19, ricerca/filtri, mazzi multipli con legalità in tempo reale,
  statistiche, test mano, import/export .ydk/testo/backup JSON.
- 18 preset legali (top tier attuali + Tele-DAD, Macro Monarch, Frog Monarch,
  Vayu Turbo e classici), liste ricostruite dal core noto e dichiarate in UI.
- Immagini delle 212 carte uniche dei preset incorporate (images-1/2/3.js,
  WebP base64) per l'offline su iOS; fallback testuale per il resto.
- `simulator/`: simulatore completo offline con core EDOPro in WebAssembly
  (ocgcore-wasm build sync, niente JSPI richiesto). Campo da duello a
  schermata unica con immagini, mano a ventaglio, drag & drop, menu
  contestuali, animazioni (evocazioni, catene, attacchi, danni LP) e bot
  euristico per i preset. Tutti i 18 preset e i mazzi salvati sono
  giocabili: dati/script motore coprono l'intero pool Edison
  (3.750 carte incl. token, script in `simulator/data/scripts-*.json`).
  Partita singola o match Bo3 con sideboard. UI originale ispirata
  funzionalmente ai duelli digitali moderni, nessun asset Konami.

## Prova iPad
1. Apri l'URL in Safari, sezione Offline → Prepara offline, verifica conteggi.
2. Condividi → Aggiungi a Home; apri dall'icona (dati separati da Safari).
3. Simulatore → scegli mazzi → Inizia duello.
4. Modalità aereo, chiudi e riapri: catalogo, mazzi, preset e simulatore
   devono funzionare senza rete.

## Licenze/crediti
Motore e script carte: Project Ignis/EDOPro, AGPL-3.0 (vedi
`simulator/NOTICE.md` e `simulator/LICENSE-AGPL-3.0.txt`); wrapper
ocgcore-wasm MIT. Dati carta: YGOPRODeck / BabelCDB. Nomi/testi/artwork
Yu-Gi-Oh! © Konami; progetto fan non commerciale.
