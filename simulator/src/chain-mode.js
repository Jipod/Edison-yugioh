// Modalità catena stile Master Duel: ON / AUTO / OFF.
// decideChainPrompt({mode, pending, state, human, seen}) -> {action, key, reason}
// action: 'ask' (mostra finestra) | 'pass' (passa priorità automaticamente)
// seen: Set di chiavi già mostrate in questo contesto (anti prompt ripetitivi AUTO).
const C = {
  SOLEMN: 41420027, MIRROR: 44095762, TORRENTIAL: 53582587, BOTTOMLESS: 29401950,
  PRISON: 70342110, STARLIGHT: 58120309, OPPRESSION: 93016201, WAR_CHARIOT: 96216229,
  SABER_HOLE: 44901281, PULLING_RUG: 34717238, TRAP_STUN: 59616123,
  BOOK: 14087893, ECON: 98045062, MST: 5318639, SHRINK: 55713623,
  KALUT: 85215458, HONEST: 37742478, DD_CROW: 24508238, DUST: 60082869,
  ICARUS: 53567095, DELTA_CROW: 59839761, GEMINI_SPARK: 33846209,
  HERO_BLAST: 37412656, CALL: 97077563, RITE: 30450531, GOTTOMS: 13504844,
  NECRO_GARDNA: 4906301, LIGHT_MIRROR: 53341729,
};
// Risposte a evocazione: finestra importante anche a catena vuota.
const SUMMON_RESPONSE = new Set([C.BOTTOMLESS, C.TORRENTIAL, C.SOLEMN, C.OPPRESSION,
  C.SABER_HOLE, C.PULLING_RUG]);
// Risposte battle: finestra in Battle Step / dichiarazione attacco.
const BATTLE_RESPONSE = new Set([C.MIRROR, C.PRISON, C.BOOK, C.ECON, C.SHRINK,
  C.KALUT, C.HONEST, C.NECRO_GARDNA, C.ICARUS, C.GEMINI_SPARK, C.HERO_BLAST, C.SOLEMN]);
// Negazioni/risposte a effetto: finestra quando l'avversario è in catena.
const CHAIN_RESPONSE = new Set([C.SOLEMN, C.STARLIGHT, C.WAR_CHARIOT, C.OPPRESSION,
  C.TRAP_STUN, C.DD_CROW, C.MST, C.DUST, C.BOOK, C.ECON, C.ICARUS, C.DELTA_CROW,
  C.GEMINI_SPARK, C.CALL, C.RITE, C.GOTTOMS, C.LIGHT_MIRROR]);

export function chainPromptKey(pending, state, human) {
  const acts = (pending.actions || []).filter((a) => a.kind === 'chain')
    .map((a) => a.code).sort((x, y) => x - y).join(',');
  const opp = state.players?.[1 - human] || {};
  const oppMon = (opp.monsters || []).filter(Boolean)
    .map((m) => `${m.sequence}:${m.code ?? '?'}:${m.position}`).join(',');
  const chain = (state.chain || []).map((c) => `${c.controller}:${c.code}`).join('>');
  return [state.turn, state.turnPlayer, state.phase, chain, acts, oppMon].join('|');
}

export function decideChainPrompt({ mode = 'auto', pending, state, human = 0, seen = null }) {
  const acts = pending?.actions || [];
  const chainActs = acts.filter((a) => a.kind === 'chain');
  const pass = acts.find((a) => a.kind === 'pass');
  const key = chainPromptKey(pending || {}, state || {}, human);
  if (!pass) return { action: 'ask', key, reason: 'forzata' };
  if (!chainActs.length) return { action: 'pass', key, reason: 'nessuna risposta legale' };
  if (mode === 'on') return { action: 'ask', key, reason: 'ON' };
  if (mode === 'off') return { action: 'pass', key, reason: 'OFF' };

  // AUTO
  if (seen?.has(key)) return { action: 'pass', key, reason: 'AUTO: finestra già mostrata in questo contesto' };
  const codes = chainActs.map((a) => a.code);
  const chain = state.chain || [];
  const last = chain.length ? chain[chain.length - 1] : null;
  const oppTurn = state.turnPlayer !== human;
  const phase = state.phase || 0;
  const inBattle = phase >= 8 && phase <= 128;
  const damage = phase === 32 || phase === 64;
  const endPhase = phase === 512;
  const has = (set) => codes.some((c) => set.has(c));

  // 1) Avversario ha attivato un effetto: chiedi se hai una risposta sensata.
  if (last && last.controller !== human) {
    if (has(CHAIN_RESPONSE) || codes.length) {
      // Qualsiasi carta che il core rende attivabile contro un effetto
      // avversario è potenzialmente rilevante (negazione/rimozione/protezione).
      return { action: 'ask', key, reason: 'AUTO: effetto avversario in catena' };
    }
  }
  // 2) Propria catena: non chiedere di incatenare a sé stessi a vuoto,
  //    salvo negazioni contro un anello avversario già gestito sopra.
  if (last && last.controller === human) {
    return { action: 'pass', key, reason: 'AUTO: catena propria, nessuna risposta necessaria' };
  }
  // 3) Battle / Damage Step avversario: trappole e quick-play di battaglia.
  if (oppTurn && inBattle && has(BATTLE_RESPONSE)) {
    return { action: 'ask', key, reason: damage ? 'AUTO: Damage Step' : 'AUTO: attacco avversario' };
  }
  if (!oppTurn && damage && has(BATTLE_RESPONSE)) {
    return { action: 'ask', key, reason: 'AUTO: Damage Step (tuo attacco)' };
  }
  // 4) Finestra evocazione avversaria (catena vuota, turno avversario):
  //    solo risposte da evocazione, una volta per contesto (chiave seen).
  if (oppTurn && !inBattle && !endPhase && has(SUMMON_RESPONSE)) {
    return { action: 'ask', key, reason: 'AUTO: possibile risposta a evocazione' };
  }
  // 5) End Phase avversaria: quick-play/trappole che vuoi girare prima del
  //    tuo turno (MST/Call/E-Con/Book/Icarus...).
  if (oppTurn && endPhase && codes.some((c) =>
    [C.MST, C.DUST, C.CALL, C.RITE, C.GOTTOMS, C.ECON, C.BOOK, C.ICARUS,
     C.DELTA_CROW, C.GEMINI_SPARK, C.DD_CROW].includes(c))) {
    return { action: 'ask', key, reason: 'AUTO: End Phase avversaria' };
  }
  // 6) Turno proprio, catena vuota: le attivazioni normali si fanno da
  //    Idle/Battle Command, non serve finestra extra.
  return { action: 'pass', key, reason: 'AUTO: nessuna finestra importante' };
}
