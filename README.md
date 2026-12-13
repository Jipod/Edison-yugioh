# Edison Yu-Gi-Oh! — Deck Manager + prototipo motore (Fase 1)

Web app offline-first per il formato Edison (banlist marzo 2010, Master Rule 1),
pensata per iPhone/iPad Home Screen. Fan app non affiliata a Konami.

## Contenuto
- Deck manager completo: catalogo 3.674 carte legali Edison offline, banlist
  43/70/19, ricerca/filtri, mazzi multipli con legalità in tempo reale,
  statistiche, test mano, import/export .ydk/testo/backup JSON.
- 18 preset legali (top tier attuali + Tele-DAD, Macro Monarch, Frog Monarch,
  Vayu Turbo e classici), liste ricostruite dal core noto e dichiarate in UI.
- Immagini delle 212 carte uniche dei preset incorporate (images-1/2/3.js,
  WebP base64) per l'offline su iOS; fallback testuale per il resto.
- `simulator/`: prototipo duello offline con core EDOPro in WebAssembly
  (ocgcore-wasm build sync, niente JSPI richiesto), Blackwing vs Machina
  Gadget, bot euristico rudimentale/hotseat. UI testuale minima di verifica.

## Pubblicazione (GitHub Pages)
1. Crea un repository pubblico chiamato `edison-yugioh` (vuoto, senza README).
2. Settings → Pages → Deploy from a branch → `main` / `(root)` → Save.
3. Avvisa Muse: pusha questi file (tutti testo/UTF-8, immagini incorporate)
   e verifica l'URL `https://<utente>.github.io/edison-yugioh/`.

## Prova iPad
1. Apri l'URL in Safari, sezione Offline → Prepara offline, verifica conteggi.
2. Condividi → Aggiungi a Home; apri dall'icona (dati separati da Safari).
3. Simulatore → Apri il duello di prova: avvia una partita vs bot.
4. Modalità aereo, chiudi e riapri: catalogo, mazzi, preset e duello di
   prova devono funzionare senza rete.

## Licenze/crediti
Motore e script carte: Project Ignis/EDOPro, AGPL-3.0 (vedi
`simulator/NOTICE.md` e `simulator/LICENSE-AGPL-3.0.txt`); wrapper
ocgcore-wasm MIT. Dati carta: YGOPRODeck. Nomi/testi/artwork Yu-Gi-Oh!
© Konami; progetto fan non commerciale.
