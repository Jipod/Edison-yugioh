// Bot euristico rudimentale per il prototipo Edison.
// Input: pending (azioni legali enumerate dal wrapper) + state(viewer=bot).
// Output: {actionId} | {selection:[indici]} | {cancel:true}
// Non è un AI competitiva: gioca mosse sensate (evoca, attiva, attacca,
// risponde con trappole difensive nel turno avversario) ed evita i loop ovvi.

const DEFENSIVE = new Set([
  44095762, // Mirror Force
  53582587, // Torrential Tribute
  29401950, // Bottomless Trap Hole
  70342110, // Dimensional Prison
  53567095, // Icarus Attack
  41420027, // Solemn Judgment
  97077563, // Call of the Haunted
]);
const BATTLE_BOOST = new Set([
  85215458, // Kalut
  55713623, // Shrink
  98045062, // Enemy Controller
  23171610, // Limiter Removal
  14087893, // Book of Moon
]);
// Effetti in risoluzione per cui la selezione è "prendi il meglio"
const PICK_BEST = new Set([
  97077563, 26202165, 58820853, 91351370, 41172955, 13839120, 86445415,
  42940404, 78349103, 22835145, 72714392, 81439173, 44330098, 65192027,
]);

function atkOf(state, code) {
  return state.cardInfo[code]?.attack ?? 0;
}

export function botChoose(pending, state) {
  const me = pending.player;
  const opp = 1 - me;
  const myMonsters = state.players[me].monsters.filter(Boolean);
  const oppMonsters = state.players[opp].monsters.filter(Boolean);
  const oppBackrow = state.players[opp].spells.filter(Boolean).length;
  const myBackrow = state.players[me].spells.filter(Boolean).length;
  const acts = pending.actions || [];
  const byKind = (k) => acts.filter((a) => a.kind === k);

  if (pending.multi) {
    const { min, options } = pending.multi;
    const resolving = state.chain?.length ? state.chain[state.chain.length - 1].code : null;
    const scored = options.map((o) => ({ ...o, atk: atkOf(state, o.code) }));
    let sorted;
    const fieldOptions = options.filter((o) => o.location === 4 || o.location === 8);
    if (state.phase >= 8 && state.phase <= 128 && !state.chain?.length &&
        options.every((o) => o.controller === opp && o.location === 4)) {
      // bersaglio d'attacco: il più debole
      return { selection: [...scored].sort((a, b) => a.atk - b.atk).slice(0, Math.max(min, 1)).map((o) => o.index) };
    }
    if (fieldOptions.some((o) => o.controller === opp) && !PICK_BEST.has(resolving)) {
      // rimozione/bersaglio: preferisci carte avversarie sul campo
      sorted = [...scored].sort((a, b) =>
        ((b.controller === opp) - (a.controller === opp)) || (b.atk - a.atk));
    } else if (options.every((o) => o.controller === opp)) {
      sorted = [...scored].sort((a, b) => b.atk - a.atk); // bersaglia il più grosso
    } else if (options.some((o) => o.location === 1 /*deck*/) || PICK_BEST.has(resolving)) {
      sorted = [...scored].sort((a, b) => b.atk - a.atk); // cerca/evoca il meglio
    } else {
      sorted = [...scored].sort((a, b) => a.atk - b.atk); // costo/tributo: il più debole
    }
    let n = Math.max(min, pending.multi.kind === 'select_sum' ? 0 : min);
    if (pending.multi.kind === 'select_sum') {
      // sottoinsieme a costo minimo: eccesso di somma + ATK sacrificato
      const mustSum = (pending.multi.must || []).reduce((s, o) => s + o.amount, 0);
      const opts = scored.slice(0, 16);
      let best = null;
      for (let mask = 0; mask < (1 << opts.length); mask++) {
        const sel = opts.filter((_, i) => mask & (1 << i));
        if (sel.length < min || sel.length > pending.multi.max) continue;
        const sum = mustSum + sel.reduce((s, o) => s + o.amount, 0);
        if (sum < pending.multi.amount) continue;
        const cost = (sum - pending.multi.amount) * 1000 + sel.reduce((s, o) => s + o.atk, 0);
        if (!best || cost < best.cost) best = { cost, sel };
      }
      if (best) return { selection: best.sel.map((o) => o.index) };
      return { selection: sorted.slice(0, Math.max(min, 1)).map((o) => o.index) };
    }
    return { selection: sorted.slice(0, n).map((o) => o.index) };
  }

  switch (pending.kind) {
    case 'select_idlecmd': {
      const activates = byKind('activate').filter((a) => {
        if (a.code === 19613556) return oppBackrow >= 2 && oppBackrow > myBackrow; // Heavy
        if (a.code === 5318639) return oppBackrow >= 1; // MST
        if (a.code === 97169186 || a.code === 66788016) return oppMonsters.length > 0; // Smashing/Fissure
        if (a.code === 87910978) return oppMonsters.length > 0; // Brain
        if (a.code === 14087893) return oppMonsters.length > 0; // Book
        if (a.code === 71413901) return oppBackrow > 0; // Breaker
        if (a.code === 55713623 || a.code === 98045062 || a.code === 23171610) return false; // Shrink/E-Con/Limiter: solo in battle
        if (a.code === 1475311) return state.players[me].hand.some((c) => c.code && (state.cardInfo[c.code]?.attribute === 32) && (state.cardInfo[c.code]?.type & 1)); // Allure: serve DARK in mano
        return true;
      });
      const specials = byKind('special_summon')
        .sort((a, b) => atkOf(state, b.code) - atkOf(state, a.code));
      // Synchro/Fusion grossi prima, ma non sprecare i materiali se il campo è già pieno di grossi
      if (specials.length && atkOf(state, specials[0].code) >= 2100) return { actionId: specials[0].id };
      const summons = byKind('summon').sort((a, b) => atkOf(state, b.code) - atkOf(state, a.code));
      if (summons.length) return { actionId: summons[0].id };
      if (specials.length) return { actionId: specials[0].id };
      if (activates.length) return { actionId: activates[0].id };
      const spellSets = byKind('spell_set');
      if (spellSets.length) return { actionId: spellSets[0].id };
      const posChanges = byKind('pos_change').filter((a) => {
        const m = state.players[me].monsters[a.sequence];
        return m && (m.position & 12) && atkOf(state, a.code) >= 1500; // difesa -> attacco
      });
      if (posChanges.length) return { actionId: posChanges[0].id };
      const monsterSets = byKind('monster_set');
      if (monsterSets.length && myMonsters.length === 0) return { actionId: monsterSets[0].id };
      const toBp = byKind('to_bp');
      if (toBp.length && myMonsters.some((m) => m.position & 1)) return { actionId: toBp[0].id };
      const toEp = byKind('to_ep');
      if (toEp.length) return { actionId: toEp[0].id };
      return { actionId: acts[0].id };
    }
    case 'select_battlecmd': {
      const boosts = byKind('chain').filter((a) => BATTLE_BOOST.has(a.code));
      const oppBest = oppMonsters.length
        ? Math.max(...oppMonsters.map((m) => (m.position & 1) ? (m.attack ?? 1500) : (m.defense ?? 1500)))
        : -1;
      const attacks = byKind('attack')
        .filter((a) => atkOf(state, a.code) > oppBest)
        .sort((a, b) => atkOf(state, b.code) - atkOf(state, a.code));
      if (attacks.length && boosts.length && oppMonsters.length) return { actionId: boosts[0].id };
      if (attacks.length) return { actionId: attacks[0].id };
      const next = byKind('to_m2')[0] || byKind('to_ep')[0];
      return { actionId: (next || acts[0]).id };
    }
    case 'select_chain': {
      const options = byKind('chain');
      const inBattle = state.phase >= 8 && state.phase <= 128;
      const pick = options.find((a) =>
        (DEFENSIVE.has(a.code) && state.turnPlayer !== me) ||
        (BATTLE_BOOST.has(a.code) && inBattle) ||
        a.code === 14087893 && state.turnPlayer !== me);
      if (pick) return { actionId: pick.id };
      const pass = byKind('pass')[0];
      if (pass) return { actionId: pass.id };
      return { actionId: options[0].id }; // forced
    }
    case 'select_effectyn':
    case 'select_yesno': {
      // Black Rose Dragon: nuke solo se svantaggio di campo
      if (pending.code === 73580471 && oppMonsters.length <= myMonsters.length) {
        return { actionId: byKind('no')[0].id };
      }
      return { actionId: (byKind('yes')[0] || acts[0]).id };
    }
    case 'select_position': {
      const info = state.cardInfo[pending.code] || {};
      const wantAttack = (info.attack ?? 0) >= Math.max(info.defense ?? 0, 1500);
      const pick = acts.find((a) => a.position === (wantAttack ? 1 : 4)) ||
        acts.find((a) => a.position === 4) || acts[0];
      return { actionId: pick.id };
    }
    case 'select_place':
    case 'select_disfield': {
      const order = [2, 1, 3, 0, 4, 5];
      const sorted = [...acts].sort((a, b) =>
        ((a.player === pending.player ? 0 : 1) - (b.player === pending.player ? 0 : 1)) || (order.indexOf(a.sequence) - order.indexOf(b.sequence)));
      return { actionId: sorted[0].id };
    }
    case 'select_unselect_card': {
      // Continua a selezionare finché il core non offre "finish" con almeno
      // un materiale scelto; poi chiudi. (Synchro/Fusion: il core valida.)
      const finish = byKind('finish')[0];
      const selects = byKind('select');
      if (finish && pending.selectedCount > 0) return { actionId: finish.id };
      if (selects.length) {
        const sorted = [...selects].sort((a, b) => atkOf(state, a.code) - atkOf(state, b.code));
        return { actionId: sorted[0].id };
      }
      if (finish) return { actionId: finish.id };
      return { actionId: acts[0].id };
    }
    default:
      return { actionId: acts[0]?.id };
  }
}
