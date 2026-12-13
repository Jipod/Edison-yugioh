// Wrapper Edison (Master Rule 1) sopra ocgcore-wasm (build sync, niente JSPI).
// Usabile in browser e Node: il chiamante passa il namespace del pacchetto
// ocgcore-wasm e i dati precaricati (cards/scripts/decks/banlist JSON).
// API: createEdisonDuel(...) -> { advance, respond, botStep, state, pending, log, destroy }
//       validateDeck(deck, cards, banlist) -> {ok, errors[]}
import { botChoose } from './bot.js';

export const EDISON_FLAGS_NOTE =
  'MODE_MR1 (obsolete_ignition=priorità ignition, first_turn_draw, one_faceup_field, ' +
  'return_to_deck_triggers, spsummon_once_old_negate, cannot_summon_oath_old) ' +
  '| TCG_SEGOC_NONPUBLIC | TCG_SEGOC_FIRSTTRIGGER';

const LOC = { DECK: 1, HAND: 2, MZONE: 4, SZONE: 8, GRAVE: 16, REMOVED: 32, EXTRA: 64 };
const LOC_IT = { 1: 'deck', 2: 'mano', 4: 'campo mostri', 8: 'campo M/T', 16: 'cimitero', 32: 'bandite', 64: 'extra' };
const PHASE_IT = { 1: 'Draw Phase', 2: 'Standby Phase', 4: 'Main Phase 1', 8: 'Battle Phase', 16: 'Battle Step', 32: 'Damage Step', 64: 'Damage Calculation', 128: 'End Step', 256: 'Main Phase 2', 512: 'End Phase' };
const POS_IT = { 1: 'attacco scoperta', 2: 'attacco coperta', 4: 'difesa scoperta', 8: 'difesa coperta' };

export function validateDeck(deck, cards, banlist) {
  const errors = [];
  if (!deck || !Array.isArray(deck.main) || !Array.isArray(deck.extra)) return { ok: false, errors: ['deck malformato'] };
  if (deck.main.length < 40 || deck.main.length > 60) errors.push(`main ${deck.main.length} (40-60)`);
  if (deck.extra.length > 15) errors.push(`extra ${deck.extra.length} (max 15)`);
  const counts = {};
  for (const code of [...deck.main, ...deck.extra]) {
    counts[code] = (counts[code] || 0) + 1;
    const card = cards[code];
    if (!card) { errors.push(`passcode sconosciuto ${code}`); continue; }
  }
  for (const code of deck.extra) {
    const card = cards[code];
    if (card && !(card.type & (64 | 8192))) errors.push(`extra non Fusion/Synchro: ${card.name}`);
  }
  for (const [code, qty] of Object.entries(counts)) {
    const limit = banlist[code] ?? 3;
    if (qty > limit) errors.push(`${cards[code]?.name ?? code}: ${qty} copie, limite Edison ${limit}`);
  }
  return { ok: errors.length === 0, errors };
}

export async function createEdisonDuel({ ocg, cards, scripts, deckA, deckB, seed, onLog }) {
  const {
    default: createCore, OcgDuelMode, OcgLocation, OcgPosition,
    OcgProcessResult, OcgMessageType, OcgResponseType,
    SelectIdleCMDAction, SelectBattleCMDAction, OcgQueryFlags,
  } = ocg;

  const lib = await createCore({ sync: true });
  const log = [];
  const missingScripts = new Set();
  const requestedScripts = new Set();
  const missingCards = new Set();
  const pushLog = (line) => { log.push(line); onLog?.(line); };
  const pushEvent = (ev) => { duel.events.push(ev); };
  const name = (code) => cards[code]?.name ?? `#${code}`;

  const flags = OcgDuelMode.MODE_MR1 |
    OcgDuelMode.TCG_SEGOC_NONPUBLIC | OcgDuelMode.TCG_SEGOC_FIRSTTRIGGER;
  const s = seed ?? [BigInt(Date.now()), 0x9e3779b97f4a7c15n, 0xbf58476d1ce4e5b9n, 0x94d049bb133111ebn];
  const handle = lib.createDuel({
    flags,
    seed: s,
    team1: { startingLP: 8000, startingDrawCount: 5, drawCountPerTurn: 1 },
    team2: { startingLP: 8000, startingDrawCount: 5, drawCountPerTurn: 1 },
    cardReader: (code) => {
      const c = cards[code];
      if (!c) { missingCards.add(code); return null; }
      return {
        code: c.code, alias: c.alias, setcodes: c.setcodes, type: c.type,
        level: c.level, attribute: c.attribute, race: BigInt(c.race),
        attack: c.attack, defense: c.defense,
        lscale: c.lscale, rscale: c.rscale, link_marker: c.link_marker,
      };
    },
    scriptReader: (scriptName) => { requestedScripts.add(scriptName.split('/').pop());
      const base = scriptName.split('/').pop();
      const content = scripts[base] ?? scripts[scriptName];
      if (content == null) { missingScripts.add(scriptName); return ''; } // es. proc_unofficial.lua, token
      return content;
    },
    errorHandler: (type, text) => pushLog(`[core ${type}] ${text}`),
  });
  if (!handle) throw new Error('createDuel fallita');
  // Il core NON carica da solo le utility: senza constant+utility gli script
  // carta falliscono (GetID nil) e le carte restano vanilla. utility.lua
  // carica a sua volta proc_*.lua ecc. tramite scriptReader.
  for (const name of ['constant.lua', 'utility.lua']) {
    if (!scripts[name]) throw new Error(`script utility mancante: ${name}`);
    const ok = lib.loadScript(handle, name, scripts[name]);
    pushLog(`[core] loadScript ${name}: ${ok}`);
  }

  // Il core (0.1.7 sync) non mescola i deck all'avvio con sequence=2:
  // mescoliamo noi in JS con RNG seedato (come fa il server EDOPro).
  let rngState = Number(s[0] & 0xffffffffn) || 1;
  const rng = () => { rngState |= 0; rngState = (rngState + 0x6D2B79F5) | 0; let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const shuffled = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const addDeck = (team, deck) => {
    for (const code of shuffled(deck.main)) {
      lib.duelNewCard(handle, { team, duelist: 0, code, controller: team, location: OcgLocation.DECK, sequence: 2, position: OcgPosition.FACEDOWN_DEFENSE });
    }
    for (const code of deck.extra) {
      lib.duelNewCard(handle, { team, duelist: 0, code, controller: team, location: OcgLocation.EXTRA, sequence: 0, position: OcgPosition.FACEDOWN_DEFENSE });
    }
  };
  addDeck(0, deckA);
  addDeck(1, deckB);
  lib.startDuel(handle);

  const duel = {
    log, missingScripts, missingCards, requestedScripts,
    lp: [8000, 8000], turn: 0, turnPlayer: 0, phase: 0,
    winner: null, winReason: null, pending: null, ended: false, events: [],
    coreVersion: lib.getVersion(), flags,
    _hint: null, _actionSeq: 0,
  };

  function describeDescription(desc) {
    // aux.Stringid(code, i) = (code << 20) | i -> strings[i] del CDB
    const d = BigInt(desc);
    const code = Number(d >> 20n), idx = Number(d & 0xfffffn);
    const card = cards[code];
    if (card?.strings?.[idx]) return card.strings[idx];
    if (card) return `effetto di ${card.name}`;
    return 'effetto';
  }

  function handleMessage(m) {
    const T = OcgMessageType;
    switch (m.type) {
      case T.NEW_TURN: duel.turn++; duel.turnPlayer = m.player; pushLog(`— Turno ${duel.turn}: giocatore ${m.player + 1} —`); pushEvent({kind:'new_turn',player:m.player,turn:duel.turn}); break;
      case T.NEW_PHASE: duel.phase = m.phase; pushLog(`[${PHASE_IT[m.phase] ?? m.phase}]`); pushEvent({kind:'new_phase',phase:m.phase,phaseName:PHASE_IT[m.phase]??''}); break;
      case T.DRAW: pushLog(`G${m.player + 1} pesca ${m.drawn.length} carta/e`); pushEvent({kind:'draw',player:m.player,codes:m.drawn.map(d=>d.code)}); break;
      case T.LPUPDATE: { const from=duel.lp[m.player]; duel.lp[m.player] = m.lp; pushLog(`LP G${m.player + 1}: ${m.lp}`); pushEvent({kind:'lp',player:m.player,from,to:m.lp}); } break;
      case T.DAMAGE: { const from=duel.lp[m.player]; duel.lp[m.player] -= m.amount; pushLog(`G${m.player + 1} subisce ${m.amount} danni (LP ${duel.lp[m.player]})`); pushEvent({kind:'damage',player:m.player,amount:m.amount,from,to:duel.lp[m.player]}); } break;
      case T.RECOVER: { const from=duel.lp[m.player]; duel.lp[m.player] += m.amount; pushLog(`G${m.player + 1} recupera ${m.amount} LP (LP ${duel.lp[m.player]})`); pushEvent({kind:'recover',player:m.player,amount:m.amount,from,to:duel.lp[m.player]}); } break;
      case T.PAY_LPCOST: { const from=duel.lp[m.player]; duel.lp[m.player] -= m.amount; pushLog(`G${m.player + 1} paga ${m.amount} LP (LP ${duel.lp[m.player]})`); pushEvent({kind:'pay_lp',player:m.player,amount:m.amount,from,to:duel.lp[m.player]}); } break;
      case T.SUMMONING: pushLog(`G${m.controller + 1} evoca normalmente ${name(m.code)}`); pushEvent({kind:'summon',code:m.code,controller:m.controller,location:m.location,sequence:m.sequence,position:m.position}); break;
      case T.SPSUMMONING: pushLog(`G${m.controller + 1} evoca specialmente ${name(m.code)}`); pushEvent({kind:'spsummon',code:m.code,controller:m.controller,location:m.location,sequence:m.sequence,position:m.position}); break;
      case T.FLIPSUMMONING: pushLog(`G${m.controller + 1} flip-evoca ${name(m.code)}`); pushEvent({kind:'flipsummon',code:m.code,controller:m.controller,location:m.location,sequence:m.sequence,position:m.position}); break;
      case T.SET: pushLog(`G${m.controller + 1} posiziona una carta (${LOC_IT[m.location] ?? m.location})`); pushEvent({kind:'set',code:m.code,controller:m.controller,location:m.location,sequence:m.sequence,position:m.position}); break;
      case T.CHAINING: pushLog(`Catena ${m.chain_size}: ${name(m.code)} (G${m.controller + 1})`); pushEvent({kind:'chaining',code:m.code,controller:m.controller,location:m.location,sequence:m.sequence,chainSize:m.chain_size}); break;
      case T.CHAIN_SOLVING: pushLog(`Risoluzione catena ${m.chain_size}`); pushEvent({kind:'chain_solving',chainSize:m.chain_size}); break;
      case T.CHAIN_NEGATED: pushLog(`Catena ${m.chain_size} negata`); pushEvent({kind:'chain_negated',chainSize:m.chain_size}); break;
      case T.ATTACK: pushLog(`G${m.card.controller + 1} dichiara un attacco${m.target ? '' : ' diretto'}`); pushEvent({kind:'attack',card:m.card,target:m.target}); break;
      case T.BATTLE: pushLog(`Battaglia: ATK ${m.card.attack} vs ${m.target ? `ATK/DEF ${m.target.attack}/${m.target.defense}` : 'diretto'}`); pushEvent({kind:'battle',card:m.card,target:m.target}); break;
      case T.MOVE: if (m.to.location === LOC.GRAVE && m.from.location !== LOC.GRAVE) pushLog(`${name(m.card)} va al cimitero`); pushEvent({kind:'move',code:m.card,from:m.from,to:m.to,reason:m.reason}); break;
      case T.POS_CHANGE: pushEvent({kind:'pos_change',code:m.code,controller:m.controller,location:m.location,sequence:m.sequence,prev:m.prev_position,position:m.position}); break;
      case T.CONFIRM_CARDS: pushEvent({kind:'confirm',player:m.player,cards:m.cards}); break;
      case T.CONFIRM_DECKTOP: pushEvent({kind:'confirm',player:m.player,cards:m.cards}); break;
      case T.TOSS_COIN: pushEvent({kind:'coin',player:m.player,results:m.results}); break;
      case T.TOSS_DICE: pushEvent({kind:'dice',player:m.player,results:m.results}); break;
      case T.HINT: duel._hint = m; break;
      case T.WIN:
        // Fine duello: il core continua a generare finestre se il client
        // continua a rispondere, quindi ci fermiamo noi al primo WIN.
        if (!duel.ended) { duel.winner = m.player; duel.winReason = m.reason; duel.ended = true; pushLog(`Fine duello: vince G${m.player + 1} (reason ${m.reason})`); pushEvent({kind:'win',player:m.player,reason:m.reason}); }
        break;
      case T.RETRY: pushLog('[core] RETRY: risposta non valida, riprovare'); break;
      default: break;
    }
  }

  const act = (kind, label, response, extra = {}) =>
    ({ id: duel._actionSeq++, kind, label, response, ...extra });

  function enumeratePending(m) {
    const T = OcgMessageType, R = OcgResponseType;
    const p = { player: m.player, kind: null, actions: [], multi: null, code: m.code ?? null, raw: m };
    const locLabel = (c) => `${name(c.code)} (${LOC_IT[c.location] ?? c.location} G${c.controller + 1})`;
    switch (m.type) {
      case T.SELECT_IDLECMD: {
        p.kind = 'select_idlecmd';
        m.summons.forEach((c, i) => p.actions.push(act('summon', `Evoca normalmente ${name(c.code)}`, { type: R.SELECT_IDLECMD, action: SelectIdleCMDAction.SELECT_SUMMON, index: i }, { code: c.code, sequence: c.sequence, controller: c.controller, location: c.location })));
        m.special_summons.forEach((c, i) => p.actions.push(act('special_summon', `Evoca specialmente ${name(c.code)}`, { type: R.SELECT_IDLECMD, action: SelectIdleCMDAction.SELECT_SPECIAL_SUMMON, index: i }, { code: c.code, sequence: c.sequence, controller: c.controller, location: c.location })));
        m.pos_changes.forEach((c, i) => p.actions.push(act('pos_change', `Cambia posizione: ${name(c.code)}`, { type: R.SELECT_IDLECMD, action: SelectIdleCMDAction.SELECT_POS_CHANGE, index: i }, { code: c.code, sequence: c.sequence, controller: c.controller, location: c.location })));
        m.monster_sets.forEach((c, i) => p.actions.push(act('monster_set', `Posiziona mostro ${name(c.code)}`, { type: R.SELECT_IDLECMD, action: SelectIdleCMDAction.SELECT_MONSTER_SET, index: i }, { code: c.code, sequence: c.sequence, controller: c.controller, location: c.location })));
        m.spell_sets.forEach((c, i) => p.actions.push(act('spell_set', `Posiziona ${name(c.code)}`, { type: R.SELECT_IDLECMD, action: SelectIdleCMDAction.SELECT_SPELL_SET, index: i }, { code: c.code, sequence: c.sequence, controller: c.controller, location: c.location })));
        m.activates.forEach((c, i) => p.actions.push(act('activate', `Attiva ${name(c.code)}: ${describeDescription(c.description)}`, { type: R.SELECT_IDLECMD, action: SelectIdleCMDAction.SELECT_ACTIVATE, index: i }, { code: c.code, sequence: c.sequence, controller: c.controller, location: c.location })));
        if (m.to_bp) p.actions.push(act('to_bp', 'Vai alla Battle Phase', { type: R.SELECT_IDLECMD, action: SelectIdleCMDAction.TO_BP, index: null }));
        if (m.to_ep) p.actions.push(act('to_ep', 'Vai alla End Phase', { type: R.SELECT_IDLECMD, action: SelectIdleCMDAction.TO_EP, index: null }));
        break;
      }
      case T.SELECT_BATTLECMD: {
        p.kind = 'select_battlecmd';
        m.chains.forEach((c, i) => p.actions.push(act('chain', `Attiva ${name(c.code)}`, { type: R.SELECT_BATTLECMD, action: SelectBattleCMDAction.SELECT_CHAIN, index: i }, { code: c.code, sequence: c.sequence, controller: c.controller, location: c.location })));
        m.attacks.forEach((c, i) => p.actions.push(act('attack', `Attacca con ${name(c.code)}${c.can_direct ? ' (diretto possibile)' : ''}`, { type: R.SELECT_BATTLECMD, action: SelectBattleCMDAction.SELECT_BATTLE, index: i }, { code: c.code, sequence: c.sequence, controller: c.controller, location: c.location })));
        if (m.to_m2) p.actions.push(act('to_m2', 'Vai alla Main Phase 2', { type: R.SELECT_BATTLECMD, action: SelectBattleCMDAction.TO_M2, index: null }));
        if (m.to_ep) p.actions.push(act('to_ep', 'Vai alla End Phase', { type: R.SELECT_BATTLECMD, action: SelectBattleCMDAction.TO_EP, index: null }));
        break;
      }
      case T.SELECT_CHAIN: {
        p.kind = 'select_chain';
        m.selects.forEach((c, i) => p.actions.push(act('chain', `Incatena ${name(c.code)}: ${describeDescription(c.description)}`, { type: R.SELECT_CHAIN, index: i }, { code: c.code, sequence: c.sequence, controller: c.controller, location: c.location })));
        if (!m.forced) p.actions.push(act('pass', 'Non rispondere', { type: R.SELECT_CHAIN, index: null }));
        break;
      }
      case T.SELECT_EFFECTYN:
        p.kind = 'select_effectyn';
        p.prompt = `Attivare l'effetto di ${name(m.code)}? ${describeDescription(m.description)}`;
        p.actions.push(act('yes', 'Sì', { type: R.SELECT_EFFECTYN, yes: true }, { code: m.code }));
        p.actions.push(act('no', 'No', { type: R.SELECT_EFFECTYN, yes: false }, { code: m.code }));
        break;
      case T.SELECT_YESNO:
        p.kind = 'select_yesno';
        p.prompt = describeDescription(m.description);
        p.actions.push(act('yes', 'Sì', { type: R.SELECT_YESNO, yes: true }));
        p.actions.push(act('no', 'No', { type: R.SELECT_YESNO, yes: false }));
        break;
      case T.SELECT_OPTION:
        p.kind = 'select_option';
        m.options.forEach((o, i) => p.actions.push(act('option', describeDescription(o), { type: R.SELECT_OPTION, index: i })));
        break;
      case T.SELECT_POSITION:
        p.kind = 'select_position';
        p.prompt = `Posizione per ${name(m.code)}`;
        [1, 2, 4, 8].filter((pos) => m.positions & pos)
          .forEach((pos) => p.actions.push(act('position', POS_IT[pos], { type: R.SELECT_POSITION, position: pos }, { position: pos, code: m.code })));
        break;
      case T.SELECT_CARD:
      case T.SELECT_TRIBUTE: {
        const isTribute = m.type === T.SELECT_TRIBUTE;
        p.kind = isTribute ? 'select_tribute' : 'select_card';
        p.multi = {
          kind: p.kind, min: m.min, max: m.max, canCancel: m.can_cancel,
          options: m.selects.map((c, i) => ({ index: i, code: c.code, controller: c.controller, location: c.location, sequence: c.sequence, label: locLabel(c) })),
          makeResponse: (indicies) => ({ type: isTribute ? R.SELECT_TRIBUTE : R.SELECT_CARD, indicies }),
          cancelResponse: { type: isTribute ? R.SELECT_TRIBUTE : R.SELECT_CARD, indicies: null },
        };
        p.prompt = `Seleziona ${m.min === m.max ? m.min : `${m.min}-${m.max}`} carta/e`;
        break;
      }
      case T.SELECT_SUM: {
        p.kind = 'select_sum';
        p.multi = {
          kind: 'select_sum', min: m.min || 1, max: m.max || m.selects.length, amount: m.amount, canCancel: false,
          must: m.selects_must,
          options: m.selects.map((c, i) => ({ index: i, code: c.code, controller: c.controller, location: c.location, sequence: c.sequence, amount: c.amount, label: `${locLabel(c)} [${c.amount}]` })),
          makeResponse: (indicies) => ({ type: R.SELECT_SUM, indicies }),
        };
        p.prompt = `Seleziona carte per somma ${m.amount}`;
        break;
      }
      case T.SELECT_UNSELECT_CARD: {
        p.kind = 'select_unselect_card';
        p.selectedCount = m.unselect_cards.length;
        m.select_cards.forEach((c, i) => p.actions.push(act('select', `Seleziona ${locLabel(c)}`, { type: R.SELECT_UNSELECT_CARD, index: i }, { code: c.code, sequence: c.sequence, controller: c.controller, location: c.location })));
        m.unselect_cards.forEach((c, i) => p.actions.push(act('unselect', `Deseleziona ${locLabel(c)}`, { type: R.SELECT_UNSELECT_CARD, index: m.select_cards.length + i }, { code: c.code, sequence: c.sequence, controller: c.controller, location: c.location })));
        if (m.can_finish) p.actions.push(act('finish', 'Conferma selezione', { type: R.SELECT_UNSELECT_CARD, index: null }));
        else if (m.can_cancel) p.actions.push(act('cancel', 'Annulla', { type: R.SELECT_UNSELECT_CARD, index: null }));
        p.prompt = `Seleziona materiali/carte (${m.min}-${m.max})`;
        break;
      }
      case T.SELECT_PLACE:
      case T.SELECT_DISFIELD: {
        const isDis = m.type === T.SELECT_DISFIELD;
        p.kind = isDis ? 'select_disfield' : 'select_place';
        // field_mask: bit = zona NON disponibile; layout RELATIVO al giocatore
        // che sceglie: blocco 0 = sue zone, blocco 1 = avversario.
        // 16 bit/blocco: mzone seq0-4 (bit0-4), szone seq0-4 (bit8-12), field seq5 (bit13).
        // La risposta invece vuole il player assoluto.
        for (let block = 0; block < 2; block++) {
          const player = block === 0 ? m.player : 1 - m.player;
          for (const [location, base, seqs] of [[LOC.MZONE, 0, 5], [LOC.SZONE, 8, 6]]) {
            for (let seq = 0; seq < seqs; seq++) {
              const bit = block * 16 + base + seq;
              if (!(m.field_mask & (1 << bit))) {
                p.actions.push(act('place',
                  `${location === LOC.MZONE ? 'Mostro' : seq === 5 ? 'Terreno' : 'M/T'} G${player + 1} zona ${seq + 1}`,
                  { type: isDis ? R.SELECT_DISFIELD : R.SELECT_PLACE, places: [{ player, location, sequence: seq }] },
                  { player, location, sequence: seq }));
              }
            }
          }
        }
        // count>1 non gestito dai preset (nessuna carta lo richiede): prima zona libera ripetuta non valida,
        // documentato come limite; il bot/UI scelgono una zona.
        p.prompt = `Scegli la zona (${m.count})`;
        break;
      }
      case T.SELECT_COUNTER: {
        p.kind = 'select_counter';
        p.multi = {
          kind: 'select_counter', min: m.count, max: m.count, canCancel: false,
          options: m.cards.map((c, i) => ({ index: i, code: c.code, controller: c.controller, location: c.location, sequence: c.sequence, label: `${locLabel(c)} (${c.count} segnalini)` })),
          makeResponse: (indicies) => {
            const counters = m.cards.map(() => 0);
            for (const i of indicies) counters[i]++;
            return { type: R.SELECT_COUNTER, counters };
          },
        };
        p.prompt = `Rimuovi ${m.count} segnalini`;
        break;
      }
      case T.SORT_CARD:
      case T.SORT_CHAIN:
        p.kind = 'sort_card';
        p.actions.push(act('sort', 'Mantieni ordine', { type: R.SORT_CARD, order: m.cards.map((_, i) => i) }));
        break;
      case T.ANNOUNCE_RACE:
        p.kind = 'announce_race';
        p.actions.push(act('announce', 'Dichiara Guerriero', { type: R.ANNOUNCE_RACE, races: [1n] }));
        break;
      case T.ANNOUNCE_ATTRIB:
        p.kind = 'announce_attrib';
        p.actions.push(act('announce', 'Dichiara OSCURITÀ', { type: R.ANNOUNCE_ATTRIB, attributes: [32] }));
        break;
      case T.ANNOUNCE_NUMBER:
        p.kind = 'announce_number';
        m.options.forEach((o, i) => p.actions.push(act('announce', `Dichiara ${o}`, { type: R.ANNOUNCE_NUMBER, value: i }))); // value = indice, non il numero
        break;
      case T.ANNOUNCE_CARD: {
        p.kind = 'announce_card';
        const matches = Object.values(cards).filter((c) =>
          ocg.cardMatchesOpcode({ ...c, race: BigInt(c.race) }, m.opcodes));
        matches.slice(0, 40).forEach((c) => p.actions.push(act('announce', `Dichiara ${c.name}`, { type: R.ANNOUNCE_CARD, card: c.code }, { code: c.code })));
        if (!p.actions.length) p.actions.push(act('announce', 'Dichiara (nessuna carta nel DB preset)', { type: R.ANNOUNCE_CARD, card: 0 }));
        break;
      }
      case T.ROCK_PAPER_SCISSORS:
        p.kind = 'rps';
        p.actions.push(act('rps', 'Sasso', { type: R.ROCK_PAPER_SCISSORS, value: 2 }));
        break;
      default:
        p.kind = `unknown_${m.type}`;
        pushLog(`[wrapper] messaggio di selezione non gestito: type=${m.type}`);
        break;
    }
    return p;
  }

  const SELECT_TYPES = new Set([
    OcgMessageType.SELECT_BATTLECMD, OcgMessageType.SELECT_IDLECMD,
    OcgMessageType.SELECT_EFFECTYN, OcgMessageType.SELECT_YESNO,
    OcgMessageType.SELECT_OPTION, OcgMessageType.SELECT_CARD,
    OcgMessageType.SELECT_CHAIN, OcgMessageType.SELECT_PLACE,
    OcgMessageType.SELECT_POSITION, OcgMessageType.SELECT_TRIBUTE,
    OcgMessageType.SORT_CHAIN, OcgMessageType.SELECT_COUNTER,
    OcgMessageType.SELECT_SUM, OcgMessageType.SELECT_DISFIELD,
    OcgMessageType.SORT_CARD, OcgMessageType.SELECT_UNSELECT_CARD,
    OcgMessageType.ANNOUNCE_RACE, OcgMessageType.ANNOUNCE_ATTRIB,
    OcgMessageType.ANNOUNCE_CARD, OcgMessageType.ANNOUNCE_NUMBER,
    OcgMessageType.ROCK_PAPER_SCISSORS,
  ]);

  duel.advance = () => {
    const prevPending = duel.pending;
    duel.pending = null;
    for (let guard = 0; guard < 10000; guard++) {
      const status = lib.duelProcess(handle);
      const messages = lib.duelGetMessage(handle);
      let selectMsg = null;
      for (const m of messages) {
        handleMessage(m);
        if (SELECT_TYPES.has(m.type)) selectMsg = m;
      }
      if (duel.ended || status === OcgProcessResult.END) { duel.ended = true; duel.pending = null; return null; }
      if (status === OcgProcessResult.CONTINUE) continue;
      // WAITING
      if (!selectMsg) {
        // RETRY: il core ri-chiede la stessa selezione senza rimandarla
        if (prevPending) { duel.pending = prevPending; return duel.pending; }
        pushLog('[wrapper] WAITING senza messaggio di selezione'); return null;
      }
      duel.pending = enumeratePending(selectMsg);
      return duel.pending;
    }
    throw new Error('advance: troppi step senza attesa (possibile loop core)');
  };

  duel.respond = (choice) => {
    const p = duel.pending;
    if (!p) throw new Error('nessuna azione in attesa');
    let response, label;
    if (choice.cancel && p.multi?.cancelResponse) {
      response = p.multi.cancelResponse; label = 'Annulla';
    } else if (choice.selection && p.multi) {
      response = p.multi.makeResponse(choice.selection);
      label = 'Seleziona: ' + choice.selection.map((i) => p.multi.options[i]?.label ?? i).join(', ');
    } else {
      const a = p.actions.find((x) => x.id === choice.actionId);
      if (!a) throw new Error(`azione ${choice.actionId} non valida`);
      response = a.response; label = a.label;
    }
    pushLog(`G${p.player + 1} ▸ ${label}`);
    lib.duelSetResponse(handle, response);
    return duel.advance();
  };

  duel.state = (viewer = 0) => {
    // NOTA: OcgQueryFlags.TYPE rompe il parser di ocgcore-wasm 0.1.7 (eof/
    // disallineamento, verificato in Node): il type lo prendiamo dal DB carte.
    const flagsQ = OcgQueryFlags.CODE | OcgQueryFlags.POSITION |
      OcgQueryFlags.ATTACK | OcgQueryFlags.DEFENSE | OcgQueryFlags.LEVEL;
    const queryLoc = (controller, location) => {
      try { return lib.duelQueryLocation(handle, { flags: flagsQ, controller, location }); }
      catch (e) { if (!duel._queryWarned) { duel._queryWarned = true; pushLog(`[wrapper] duelQueryLocation fallita loc=${location}: ${e.message}`); } return []; }
    };
    const decorate = (q, controller, location, sequence) => {
      if (!q || !q.code) return null;
      const hidden = controller !== viewer &&
        (location === LOC.HAND || location === LOC.EXTRA || location === LOC.DECK || ((q.position & 10) !== 0 && (location === LOC.MZONE || location === LOC.SZONE)));
      return {
        code: hidden ? null : q.code,
        name: hidden ? 'Carta coperta' : name(q.code),
        position: q.position,
        attack: hidden ? null : q.attack, defense: hidden ? null : q.defense,
        level: q.level || cards[q.code]?.level, type: cards[q.code]?.type, controller, location, sequence,
      };
    };
    const players = [0, 1].map((controller) => ({
      lp: duel.lp[controller],
      hand: queryLoc(controller, LOC.HAND).map((q, i) => decorate(q, controller, LOC.HAND, i)).filter(Boolean),
      monsters: queryLoc(controller, LOC.MZONE).slice(0, 5).map((q, i) => decorate(q, controller, LOC.MZONE, i)),
      spells: queryLoc(controller, LOC.SZONE).slice(0, 6).map((q, i) => decorate(q, controller, LOC.SZONE, i)),
      grave: queryLoc(controller, LOC.GRAVE).map((q, i) => decorate(q, controller, LOC.GRAVE, i)).filter(Boolean),
      banished: queryLoc(controller, LOC.REMOVED).map((q, i) => decorate(q, controller, LOC.REMOVED, i)).filter(Boolean),
      extra: queryLoc(controller, LOC.EXTRA).map((q, i) => decorate(q, controller, LOC.EXTRA, i)).filter(Boolean),
      deckCount: lib.duelQueryCount(handle, controller, LOC.DECK),
      extraCount: lib.duelQueryCount(handle, controller, LOC.EXTRA),
    }));
    let chain = [];
    try { chain = lib.duelQueryField(handle).chain.map((c) => ({ code: c.code, name: name(c.code), controller: c.controller })); } catch { /* fine */ }
    return {
      lp: [...duel.lp], turn: duel.turn, turnPlayer: duel.turnPlayer,
      phase: duel.phase, phaseName: PHASE_IT[duel.phase] ?? '',
      winner: duel.winner, ended: duel.ended, players, chain,
      pending: duel.pending, cardInfo: cards,
    };
  };

  duel.drainEvents = () => { const ev = duel.events; duel.events = []; return ev; };

  duel.botStep = () => {
    if (!duel.pending) return null;
    const choice = botChoose(duel.pending, duel.state(duel.pending.player));
    return duel.respond(choice);
  };

  duel.destroy = () => lib.destroyDuel(handle);
  duel.advance();
  return duel;
}
