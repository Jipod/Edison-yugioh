# Edison Yu-Gi-Oh! — Fase 1, dati

Dati per l'app Edison offline di Roberto (iPadOS 27). Generati il 2026-12-13.
Script riproducibili: `build_data.py`, `build_presets.py` (+ `presets_src.py`),
`build_images.py`, verifica: `validate.py`. Cache API locale in `.cache/`
(scaricata una volta, non ridistribuire: è la risposta grezza YGOPRODeck).

## File

| File | Contenuto |
|---|---|
| `cards.json` | Catalogo carte legali Edison: **3.674** carte. Campi: `id` (passcode), `name`, `type`, `frameType`, `attribute`, `race`, `level`, `atk`, `def`, `desc`, `archetype` (null dove non applicabile, es. Magie/Trappole). ~1,3 MB. |
| `banlist.json` | Lista marzo 2010: **43 Forbidden / 70 Limited / 19 Semi-Limited**, `{id, name}`. |
| `presets.json` | **18 preset** legali, ognuno `{name, source, main, extra, side}` con array di passcode. Main 40–42, Extra 15, Side 15. |
| `images/<passcode>.webp` | Immagini delle sole carte uniche dei preset, WebP larghezza 360px, qualità 70. Vedi conteggio/peso sotto. |

Preset: Quickdraw Vayu, Blackwing, Gladiator Beast, Hero Frog, Lightsworn,
Vayu Turbo, Frog OTK, Twilight, Diva Hero, Tele-DAD (versione legale Edison),
Macro Monarch, Frog Monarch, Quickdraw Plants (Dandywarrior), Machina,
X-Saber, Zombie, Gravekeeper's, Disaster Dragon.

## Fonti

- Carte/set/immagini: **YGOPRODeck API v7** (`cardinfo.php?misc=yes`,
  `cardsets.php`), scaricata **una volta** e cachata in `.cache/`
  (rate limit API: 20 req/s; qui 2 richieste totali). Immagini scaricate
  sequenzialmente (~4/s) e **ri-ospitate localmente**, niente hotlink, come
  chiede la policy YGOPRODeck.
- Pool/banlist di riferimento: YGO Lab, https://ygolab.net/play/edison-format
  (pool 3.671, lista marzo 2010 43/70/19; banlist trascritta da lì).
- Eccezione Duel Terminal/Hidden Arsenal: edisonformat.com,
  "Why aren't they legal? Duel Terminal 1"
  (https://www.edisonformat.com/home/why-arent-they-legal-duel-terminal-1).
- Carte "Illegal": Yugipedia, "Illegal" (https://yugipedia.com/wiki/Illegal).
- Cutoff pool (fino a Duelist Pack: Kaiba, ultimo main set Absolute
  Powerforce, The Shining Darkness escluso): TCGplayer / edisonformat,
  coerente con SJC Edison 24–25 aprile 2010.

## Metodo di filtro del catalogo (cards.json)

Una carta è nel pool se ha **almeno una stampa TCG in un set datato
≤ 2010-04-24** (SJC Edison; Duelist Pack: Kaiba è datato 2010-04-16
nell'API), con queste esclusioni:

1. **Stampe Duel Terminal non contano.** Le nuove carte di Duel Terminal 1
   (29/01/2010) non erano legali ai tornei finché non uscivano in Hidden
   Arsenal o altro prodotto (policy Konami dell'epoca). Quindi:
   Hidden Arsenal 1 (05/11/2009) **conta** (Brionac, Catastor, Mist Wurm…
   legali); le 28 carte nuove solo-DT01 restano fuori (Genex, Worm, Mist
   Valley Watcher/Windmaster, X-Saber Wayne/Pashuul/Palomuro, Flamvell
   Poun/Fiend/Archer, Ally of Justice Light Gazer/Thousand Arms/Unknown
   Crusher, Ally Salvo, Hydro Genex, Reese, Royal Knight, Numbing Grub,
   Mist Condor…); Hidden Arsenal 2 (15/07/2010) è dopo il cutoff, fuori.
2. **Token esclusi** (Sheep Token, Ceremonial Token): non sono carte da mazzo.
3. **8 carte premio "Illegal" escluse** ("This card cannot be used in a
   Duel" / "Not usable in Official Duels"): Chimaera the Master of Beasts,
   Emperor of Lightning, Get Your Game On!, King of Destruction - Xexex,
   Meteo the Matchless, Queen of Fate - Eternia, Testament of the Arcane
   Lords, Ulevo. Victory Dragon invece è nel pool (Forbidden, ma legale
   come carta) e Obelisk the Tormentor pure (promo Shonen Jump gen 2010).
4. Placeholder `???` dell'API escluso (nessun set).

Il filtro usa le **date dei set** (`cardsets.php` + `card_sets` di ogni
carta), non `misc_info.tcg_date`: quest'ultimo è assente o sbagliato per
carte stampate prima del cutoff come promo — Change of Heart (assente),
Thunder King Rai-Oh, Exodius the Ultimate Forbidden Lord, Darkness
Neosphere, Genesis Dragon, Orichalcos Shunoros (tcg_date = ristampa
successiva). Col solo tcg_date si perderebbero carte Edison vere
(Rai-Oh!) e si includerebbero le 28 DT01 illegali.

### Confronto col riferimento 3.671

- Stampa non-DT ≤ 24/04/2010, token esclusi: **3.682**
- Meno 8 Illegal: **3.674** ← conteggio finale
- Riferimento YGO Lab: **3.671** → scarto **+3**, non spiegato dalle fonti
  pubbliche consultate (il loro conteggio è "carte nel loro deck builder",
  potrebbe escludere carte senza script/testo d'epoca nel loro DB).
  Non ho forzato il numero escludendo carte a caso: 3.674 è il conteggio
  difendibile col metodo sopra. Da segnalare a Roberto se serve allineamento
  esatto al pool YGO Lab/EDOPro (servirebbe la loro whitelist).

Composizione: 1.640 Effect, 408 Normal, 783 Spell, 638 Trap, 123 Fusion,
56 Synchro, 26 Ritual (frameType).

Note di legalità verificate in costruzione preset (errori comuni evitati):
Ronintoadin, XX-Saber Boggart Knight, X-Saber Pashuul/Palomuro, XX-Saber
Fulhelmknight, Gravekeeper's Recruiter ed Elemental HERO Great Tornado
**non** sono Edison (The Shining Darkness o dopo / DT01).

## Banlist

Marzo 2010 TCG, in vigore dal 01/03/2010. Nomi trascritti da YGO Lab,
passcode risolti sul catalogo, conteggi esatti 43/70/19, tutte presenti in
`cards.json` (verificato da `validate.py`). Nota: Monster Reborn è
Forbidden in questa lista; Blackwing - Kalut the Moon Shadow è illimitato;
Black Whirlwind è Semi-Limited.

## Preset: provenienza e limiti

Le liste **non** sono trascrizioni 1:1 di una singola lista pubblica:
in questa sessione non erano recuperabili liste complete 40/15/15 da
TopDeck.gg/ygolab/edisonformat per tutti gli archetipi, quindi ogni preset
è **ricostruito dal core noto** dell'archetipo Edison (dichiarato nel campo
`source` di ciascun preset). Quickdraw Plants segue il core Dandywarrior
vincitore SJC Edison 2010 (Jeff Jones); Tele-DAD è adattato alla lista
marzo 2010 (Emergency Teleport/Destiny Draw/Allure Limited, Malicious
Semi, Dark Armed Dragon Limited), non la lista 2008. X-Saber è legale ma
depotenziato (niente Boggart Knight/Pashuul/Fulhelmknight).

Verifica automatica (`build_presets.py` + `validate.py`, tutte passate):
ogni passcode è nel catalogo; Main 40–60, Extra/Side ≤15; Extra solo
Fusion/Synchro; copie totali Main+Extra+Side ≤ limiti banlist (Forbidden 0).

## Immagini

**212 immagini** (tutte le carte uniche dei preset, 0 fallimenti),
**6.170.528 byte = 6,17 MB** totali (target <20 MB rispettato),
media ~29 KB/carta. File `images/<passcode>.webp`, larghezza 360px.

Solo carte dei preset (212 uniche), non tutto il catalogo: il resto
dell'app dovrà usare fallback testuale finché Roberto non sceglie un suo
mazzo da aggiungere. Immagini attuali YGOPRODeck (artwork/testo moderni
sulla carta), ridimensionate 360px WebP q70.

## Limiti noti

- **Testi attuali, non pre-errata.** `desc` è il testo PSCT moderno di
  YGOPRODeck, non quello stampato nel 2010 (es. Brionac, Necrovalley,
  nomi con errata come Elemental HERO). Per il simulatore servono testi/
  ruling d'epoca a parte; per deck manager e ricerca va bene, ma l'app
  dovrebbe dichiararlo.
- ATK/DEF/Level/Attribute/Race sono quelli attuali (stabili per queste
  carte, salvo rare errata di statistica).
- Nomi in inglese (niente nomi italiani in questa fase).
- Scarto pool +3 vs YGO Lab: vedi sopra.
- Preset ricostruiti da core, non liste da torneo trascritte: buoni per
  sperimentare/bot, da sostituire con liste reali se Roberto ne fornisce
  o se si recuperano da TopDeck.gg.
