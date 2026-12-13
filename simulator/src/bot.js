// Bot euristico Edison (marzo 2010, MR1) sopra motore EDOPro.
// Input: pending (azioni legali enumerate dal wrapper) + state(viewer=bot).
// Output: {actionId} | {selection:[indici]} | {cancel:true}
// Non competitivo: euristiche per archetipo (18 preset), non spreca
// rimozioni/negazioni, sequenze base, battle sensata, costi = carte deboli.
// Limiti noti: stato senza attaccante/bersaglio dichiarato (inferito +
// memoria modulo dell'ultimo attacco/evocazione dichiarati dal bot stesso),
// niente lettura delle set avversarie, niente pianificazione multi-turno.

const C = {
  // staple / risposte
  MIRROR: 44095762, TORRENTIAL: 53582587, BOTTOMLESS: 29401950, PRISON: 70342110,
  SOLEMN: 41420027, STARLIGHT: 58120309, OPPRESSION: 93016201, DUSTSHOOT: 64697231,
  CALL: 97077563, BOOK: 14087893, MST: 5318639, HEAVY: 19613556, COLD_WAVE: 60682203,
  SMASHING: 97169186, FISSURE: 66788016, BRAIN: 87910978, MIND: 37520316,
  SOUL_EXCHANGE: 68005187, ECON: 98045062, SHRINK: 55713623, LIMITER: 23171610,
  ALLURE: 1475311, FOOLISH: 81439173, BURIAL_DD: 48976825, AVARICE: 67169062,
  GORZ: 44330098, FADER: 19665973, TRAGOEDIA: 98777036, SANGAN: 26202165,
  CYBER_DRAGON: 70095154, BREAKER: 71413901, THUNDER_KING: 71564252,
  CARD_TROOPER: 85087012, RYKO: 21502796, HAMSTER: 5220687, NECRO_GARDNA: 4906301,
  // Monarch / boss generici
  CAIUS: 9748752, RAIZA: 73125233, MOBIUS: 4929256, THESTALOS: 26205777,
  LADD: 47297616, DAD: 65192027, CHAOS_SORCERER: 9596126,
  // Blackwing / Vayu
  SHURA: 58820853, BORA: 49003716, KALUT: 85215458, SIROCCO: 75498415,
  BLIZZARD: 22835145, GALE: 2009101, VAYU: 72714392, WHIRLWIND: 91351370,
  ICARUS: 53567095, DELTA_CROW: 59839761, ARMAGEDDON: 28985331, GREPHER: 14536035,
  ARMED_WING: 76913983, ARMOR_MASTER: 69031175, SILVERWIND: 33236860,
  // Gladiator Beast
  BESTIARI: 41470137, LAQUARI: 78868776, DARIUS: 25924653, EQUESTE: 57731460,
  MURMILLO: 5975022, HOPLOMUS: 4253484, SECUTOR: 77642288, SAMNITE: 2619149,
  TEST_TIGER: 92373006, PRISMA: 89312388, RESCUE_CAT: 14878871,
  PROVING_GROUND: 35224440, WAR_CHARIOT: 96216229, GYZARUS: 48156348, HERAKLINOS: 27346636,
  // Frog / Hero
  STRATOS: 40044918, ALIUS: 69884162, OCEAN: 37195861, WILDHEART: 86188410,
  DIVA: 78868119, KING_SWAMP: 79109599, MIRACLE: 45906428, ECALL: 213326,
  ROTA: 32807846, GEMINI_SPARK: 33846209, HERO_BLAST: 37412656, ABSOLUTE_ZERO: 40854197,
  SWAP_FROG: 9126351, DUPE_FROG: 46239604, SUBSTITOAD: 20663556, TREEBORN: 12538374,
  DES_FROG: 84451804, POISON_FROG: 56840658, UNIFROG: 56052205, FLIPFLOP_FROG: 81278754,
  BEELZE_FROG: 49522489, GRIZZLY: 57839750, ONE_FOR_ONE: 2295440,
  MASS_DRIVER: 34906152, WETLANDS: 2084239,
  // Lightsworn / Twilight
  JD: 57774843, LUMINA: 95503687, LYLA: 22624373, WULF: 58996430, GAROTH: 59019082,
  JAIN: 96235275, EHREN: 44178886, CELESTIA: 94381039, AURKUS: 7183277,
  HONEST: 37742478, CHARGE: 94886282, SOLAR: 691925, REINCARNATION: 74848038,
  BECKONING: 16255442,
  // Tele-DAD
  MALICIOUS: 9411399, DIAMOND_DUDE: 13093792, DOOM_LORD: 41613948, KREBONS: 59575539,
  COMMANDER: 21454943, E_TELEPORT: 67723438, DESTINY_DRAW: 45809008,
  PLAGUE: 33420078,
  // Macro Monarch
  SURVIVOR: 48092532, SCOUT_PLANE: 3773196, DD_WARRIOR: 7572887, BANISHER: 94853057,
  KYCOO: 88240808, DIM_FISSURE: 81674782, MACRO: 30241314,
  // Quickdraw Plants
  QUICKDRAW: 20932152, DANDYLION: 15341821, DEBRIS: 14943837, LONEFIRE: 48686504,
  TYTANNIAL: 11819616, COPY_PLANT: 66457407, NETTLES: 19505896, BOTANICAL_LION: 20546916,
  MARK_ROSE: 45247637, DRILL_WARRIOR: 3429238, JUNK_ARCHER: 42810973,
  NITRO: 18013090, TURBO: 46195773,
  // Machina
  GEARFRAME: 42940404, FORTRESS: 5556499, PEACEKEEPER: 78349103, SOLDIER: 60999392,
  SNIPER: 23782705, GREEN_GADGET: 41172955, RED_GADGET: 86445415, YELLOW_GADGET: 13839120,
  SCRAP_RECYCLER: 4334811, SOLIDARITY: 86780027,
  // X-Saber (Darksoul non presente nei preset/dati: nessuna euristica dedicata)
  FAULTROLL: 51808422, EMMERSBLADE: 42737833, GARSEM: 77330185, RAGIGURA: 87292536,
  AIRBELLUM: 90508760, AXEL: 53100061, SABER_HOLE: 44901281, SABER_SLASH: 11052544,
  GOTTOMS_CALL: 13504844, HYUNLEI: 2203790, URBELLUM: 80108118,
  // Zombie
  MEZUKI: 92826944, GOBLIN_ZOMBIE: 63665875, PYRAMID_TURTLE: 77044671,
  ZOMBIE_MASTER: 17259470, IL_BLUD: 70595331, SPIRIT_REAPER: 23205979, BOOK_OF_LIFE: 2204140,
  // Gravekeeper's
  SPY: 24317029, DESCENDANT: 30213599, COMMANDANT: 17393207, ASSAILANT: 25262697,
  GUARD: 37101832, PRIESTESS: 3381441, VISIONARY: 3825890, RITE: 30450531,
  NECROVALLEY: 47355498, ROYAL_TRIBUTE: 72405967, STELE: 99523325, TERRAFORMING: 73628505,
  // Disaster Dragon
  REDMD: 88264978, PRIME_MATERIAL: 12298909, TOTEM: 564541, EXPLODER: 20586572,
  DRAGONS_MIRROR: 71490127, STAMPING: 81385346, KOAKI_DRAGO: 12435193,
  MASKED_DRAGON: 39191307, WYVERN: 67300516, GENESIS: 31038159, FUTURE_FUSION: 77565204,
  FGD: 99267150,
  // Extra generici
  CATASTOR: 26593852, BRIONAC: 50321796, GOYO: 7391448, BLACK_ROSE: 73580471,
  STARDUST: 44508094, COLOSSAL: 23693634, THOUGHT_RULER: 70780151,
  GAIA_KNIGHT: 97204936, ANCIENT_FAIRY: 25862681, ARCANITE: 31924889,
  TEMPEST: 63101919, ANDROID: 43385557, CHIMERATECH: 79229522, RED_DRAGON: 70902743,
  DD_CROW: 24508238, DUST: 60082869, LIGHT_MIRROR: 53341729, NOBLEMAN: 71044499,
  PULLING_RUG: 34717238, SOUL_RELEASE: 5758500, TRAP_STUN: 59616123, ROAD_WARRIOR: 2322421,
};
const MONARCHS = new Set([C.CAIUS, C.RAIZA, C.MOBIUS, C.THESTALOS]);
const BOSSES = new Set([C.JD, C.DAD, C.REDMD, C.FORTRESS, C.FAULTROLL, C.GYZARUS,
  C.HERAKLINOS, C.ABSOLUTE_ZERO, C.LADD, C.GORZ, C.ARMOR_MASTER, C.SILVERWIND,
  C.STARDUST, C.GOYO, C.COLOSSAL, C.THOUGHT_RULER, C.FGD, C.TYTANNIAL, C.PRIME_MATERIAL,
  C.GENESIS, C.CHAOS_SORCERER, ...MONARCHS]);
const FLIP_SET = new Set([C.RYKO, C.SPY, C.HAMSTER, C.GUARD, C.FLIPFLOP_FROG]);
const SET_PREFERRED = new Set([...FLIP_SET, C.DUPE_FROG, C.SANGAN, C.TOTEM, C.AURKUS]);
const HAND_TRAPS = new Set([C.KALUT, C.HONEST, C.GORZ, C.FADER, C.TRAGOEDIA]);
const KEY_FACEUP = new Set([C.WHIRLWIND, C.NECROVALLEY, C.MACRO, C.DIM_FISSURE,
  C.WETLANDS, C.MASS_DRIVER, C.SOLIDARITY, C.OPPRESSION, C.FUTURE_FUSION, C.CALL]);
// Magie/trappole avversarie che meritano Solemn (negazione) se in catena.
const SOLEMN_CHAIN = new Set([C.HEAVY, C.COLD_WAVE, C.BRAIN, C.MIND, C.SOUL_EXCHANGE,
  C.MIRACLE, C.FUTURE_FUSION, C.DRAGONS_MIRROR, C.ROYAL_TRIBUTE, C.MASS_DRIVER]);
// Effetti mostro avversari che meritano War Chariot / negazione.
const KEY_EFFECTS = new Set([C.JD, C.DAD, C.CHAOS_SORCERER, C.REDMD, C.FAULTROLL,
  C.GYZARUS, C.CAIUS, C.RAIZA, C.MOBIUS, C.THESTALOS, C.CELESTIA, C.LUMINA, C.LYLA,
  C.BREAKER, C.GALE, C.MEZUKI, C.ZOMBIE_MASTER, C.DESCENDANT, C.STRATOS, C.BLACK_ROSE,
  C.BRIONAC, C.HYUNLEI, C.ARMAGEDDON, C.GREPHER, C.SWAP_FROG, C.SUBSTITOAD, C.LONEFIRE,
  C.DEBRIS, C.BLIZZARD, C.DARIUS, C.EQUESTE, C.BESTIARI, C.MURMILLO, C.SECUTOR,
  C.RYKO, C.SPY, C.TEST_TIGER, C.RESCUE_CAT, C.PRISMA, C.DIVA, C.GEARFRAME,
  C.QUICKDRAW, C.GENESIS, C.DOOM_LORD, C.AXEL, C.IL_BLUD, C.SNIPER, C.MARK_ROSE]);
// Carte che vogliono stare al cimitero: scartarle/mandarle costa poco o giova.
const GRAVE_VALUE = new Map([
  [C.VAYU, 220], [C.DANDYLION, 240], [C.MEZUKI, 200], [C.PLAGUE, 180],
  [C.MALICIOUS, 200], [C.TREEBORN, 190], [C.WULF, 170], [C.NECRO_GARDNA, 170],
  [C.WYVERN, 130], [C.POISON_FROG, 90], [C.DES_FROG, 70], [C.SANGAN, 80],
  [C.FORTRESS, 150], // scartarlo per evocarlo/rianimarlo è la linea standard
  [C.GOBLIN_ZOMBIE, 80], [C.DUPE_FROG, 80], [C.PEACEKEEPER, 90],
]);
// Valore di tenere la carta (mano/campo): pezzi combo e boss alti.
const KEEP = new Map([
  [C.JD, 340], [C.DAD, 340], [C.REDMD, 320], [C.FORTRESS, 300], [C.FAULTROLL, 300],
  [C.LADD, 300], [C.GORZ, 260], [C.FADER, 240], [C.TRAGOEDIA, 220], [C.HONEST, 250],
  [C.KALUT, 240], [C.SOLEMN, 280], [C.MIRROR, 260], [C.TORRENTIAL, 240],
  [C.BOTTOMLESS, 210], [C.WAR_CHARIOT, 230], [C.ICARUS, 200], [C.BOOK, 190],
  [C.MST, 170], [C.HEAVY, 220], [C.COLD_WAVE, 210], [C.WHIRLWIND, 240],
  [C.NECROVALLEY, 240], [C.MACRO, 220], [C.DIM_FISSURE, 210], [C.SUBSTITOAD, 260],
  [C.MASS_DRIVER, 250], [C.SWAP_FROG, 210], [C.STRATOS, 220], [C.SHURA, 200],
  [C.GEARFRAME, 210], [C.LONEFIRE, 210], [C.DIVA, 210], [C.RESCUE_CAT, 230],
  [C.TEST_TIGER, 200], [C.PRISMA, 200], [C.BESTIARI, 230], [C.E_TELEPORT, 220],
  [C.MIRACLE, 210], [C.FUTURE_FUSION, 220], [C.ROYAL_TRIBUTE, 200], [C.SPY, 200],
  [C.DESCENDANT, 200], [C.MEZUKI, 190], [C.VAYU, 170], [C.QUICKDRAW, 200],
  [C.DANDYLION, 180], [C.DEBRIS, 190], [C.CAIUS, 230], [C.RAIZA, 220],
  [C.MOBIUS, 200], [C.THESTALOS, 200], [C.LUMINA, 210], [C.CHARGE, 210],
  [C.ALLURE, 200], [C.SOLAR, 190], [C.DESTINY_DRAW, 200], [C.FOOLISH, 190],
  [C.ONE_FOR_ONE, 200], [C.BRAIN, 210], [C.MIND, 190], [C.ECON, 180],
  [C.STARLIGHT, 200], [C.OPPRESSION, 190], [C.DUSTSHOOT, 180], [C.CALL, 190],
  [C.RITE, 180], [C.GOTTOMS_CALL, 190], [C.BECKONING, 170], [C.BOOK_OF_LIFE, 190],
  [C.GEMINI_SPARK, 190], [C.HERO_BLAST, 170], [C.SABER_HOLE, 200], [C.SABER_SLASH, 180],
  [C.DELTA_CROW, 170], [C.PRISON, 190], [C.LIMITER, 180], [C.SHRINK, 140],
  [C.DD_CROW, 190], [C.DUST, 160], [C.TRAP_STUN, 190], [C.PULLING_RUG, 170],
  [C.LIGHT_MIRROR, 180], [C.NOBLEMAN, 150], [C.SOUL_RELEASE, 130],
]);

// Memoria modulo: ultimo attacco/evocazione dichiarati dal bot (lo stato non
// li espone) + conteggio attivazioni per turno (anti-loop). Chiave giocatore.
const mem = { turnKey: null, lastAttack: {}, lastSummon: {}, activations: {} };
function memTick(ctx) {
  const key = `${ctx.state.turn}:${ctx.state.turnPlayer}`;
  if (mem.turnKey !== key) { mem.turnKey = key; mem.activations = {}; }
}
function memCount(ctx, code) {
  const k = `${ctx.me}:${code}`;
  mem.activations[k] = (mem.activations[k] || 0) + 1;
  return mem.activations[k];
}
function memSeen(ctx, code) { return mem.activations[`${ctx.me}:${code}`] || 0; }

function info(state, code) { return (code != null && state.cardInfo?.[code]) || {}; }
function atkOf(state, code) { const i = info(state, code); return i.attack ?? i.atk ?? 0; }
function defOf(state, code) { const i = info(state, code); return i.defense ?? i.def ?? 0; }
function levelOf(state, code) { return info(state, code).level ?? 0; }
function nameOf(state, code) { return info(state, code).name || ''; }
function typeBits(state, code) {
  const t = info(state, code).type;
  if (typeof t === 'number') return t;
  if (typeof t === 'string') {
    let b = 0;
    if (/Monster/i.test(t)) b |= 1;
    if (/Spell/i.test(t)) b |= 2;
    if (/Trap/i.test(t)) b |= 4;
    if (/Tuner/i.test(t)) b |= 32;
    if (/Fusion/i.test(t)) b |= 64;
    if (/Synchro/i.test(t)) b |= 8192;
    if (/Normal Monster/i.test(t)) b |= 16;
    if (/Ritual/i.test(t)) b |= 128;
    return b;
  }
  return 0;
}
const isMonster = (s, c) => (typeBits(s, c) & 1) !== 0;
const isSpell = (s, c) => (typeBits(s, c) & 2) !== 0;
const isTrap = (s, c) => (typeBits(s, c) & 4) !== 0;
const isTuner = (s, c) => (typeBits(s, c) & 32) !== 0;
const isSynchro = (s, c) => (typeBits(s, c) & 8192) !== 0;
const isFusion = (s, c) => (typeBits(s, c) & 64) !== 0;
function attrOf(state, code) {
  const a = info(state, code).attribute;
  if (typeof a === 'number') return a;
  return { EARTH: 1, WATER: 2, FIRE: 4, WIND: 8, LIGHT: 16, DARK: 32 }[a] || 0;
}
function raceOf(state, code) {
  const r = info(state, code).race;
  if (typeof r === 'number') return r;
  return { Warrior: 1, Spellcaster: 2, Fairy: 4, Fiend: 8, Zombie: 16, Machine: 32,
    Aqua: 64, Pyro: 128, Rock: 256, 'Winged Beast': 512, Plant: 1024, Insect: 2048,
    Thunder: 4096, Dragon: 8192, Beast: 16384, 'Beast-Warrior': 32768, Dinosaur: 65536,
    Fish: 131072, 'Sea Serpent': 262144, Reptile: 524288, Psychic: 1048576 }[r] || 0;
}

function buildCtx(pending, state) {
  const me = pending.player ?? 0;
  const opp = 1 - me;
  const P = state.players || [{}, {}];
  const mine = P[me] || {}, theirs = P[opp] || {};
  const monsters = (p) => (p.monsters || []).filter(Boolean);
  const spells = (p) => (p.spells || []).filter(Boolean);
  const ctx = {
    pending, state, me, opp, mine, theirs,
    myMon: monsters(mine), oppMon: monsters(theirs),
    myBack: spells(mine), oppBack: spells(theirs),
    myHand: (mine.hand || []).filter(Boolean),
    oppHandCount: (theirs.hand || []).length,
    myGrave: (mine.grave || []).filter(Boolean),
    oppGrave: (theirs.grave || []).filter(Boolean),
    myBanished: (mine.banished || []).filter(Boolean),
    lp: state.lp?.[me] ?? mine.lp ?? 8000,
    oppLp: state.lp?.[opp] ?? theirs.lp ?? 8000,
    phase: state.phase ?? 0,
    myTurn: state.turnPlayer === me,
    chain: state.chain || [],
  };
  ctx.lastChain = ctx.chain.length ? ctx.chain[ctx.chain.length - 1] : null;
  ctx.inBattle = ctx.phase >= 8 && ctx.phase <= 128;
  ctx.damageStep = ctx.phase === 32 || ctx.phase === 64;
  ctx.mainPhase = ctx.phase === 4 || ctx.phase === 256;
  ctx.mp2 = ctx.phase === 256;
  ctx.endPhase = ctx.phase === 512;
  ctx.lowLp = ctx.lp <= 2000;
  ctx.myAtkTotal = ctx.myMon.filter((m) => m.position & 1)
    .reduce((s, m) => s + (m.attack ?? atkOf(state, m.code)), 0);
  ctx.oppAtkTotal = ctx.oppMon.filter((m) => m.position & 1)
    .reduce((s, m) => s + (m.attack ?? atkOf(state, m.code) ?? 0), 0);
  ctx.handCodes = ctx.myHand.map((c) => c.code).filter((c) => c != null);
  ctx.fieldCodes = [...ctx.myMon, ...ctx.myBack].map((c) => c.code).filter((c) => c != null);
  ctx.graveCodes = ctx.myGrave.map((c) => c.code).filter((c) => c != null);
  ctx.inHand = (code) => ctx.handCodes.includes(code);
  ctx.onField = (code) => ctx.fieldCodes.includes(code);
  ctx.inGrave = (code) => ctx.graveCodes.includes(code);
  ctx.darkGrave = ctx.graveCodes.filter((c) => attrOf(state, c) === 32 && isMonster(state, c)).length;
  ctx.lightswornNames = new Set(ctx.graveCodes.filter((c) => /Lightsworn/.test(nameOf(state, c)))).size;
  return ctx;
}

// Statistica di battaglia di un mostro sul campo (coperta avversaria: stima).
function battleStat(ctx, m) {
  if (!m) return 0;
  if (m.position & 1) return m.attack ?? atkOf(ctx.state, m.code) ?? 1500;
  if (m.position & 4) return m.defense ?? defOf(ctx.state, m.code) ?? 1500;
  return m.code != null ? defOf(ctx.state, m.code) : 1600; // coperta: DEF ignota
}
function threatOf(ctx, code, m) {
  if (code == null) return 1500; // carta coperta avversaria
  let v = Math.max(atkOf(ctx.state, code), m ? battleStat(ctx, m) : 0);
  if (BOSSES.has(code)) v += 700;
  else if (KEY_EFFECTS.has(code)) v += 350;
  if (KEY_FACEUP.has(code)) v += 900;
  if (isSynchro(ctx.state, code) || isFusion(ctx.state, code)) v += 300;
  if (isSpell(ctx.state, code) || isTrap(ctx.state, code)) v = Math.max(v, KEY_FACEUP.has(code) ? 1700 : 900);
  return v;
}
function keepValue(ctx, code) {
  if (code == null) return 120;
  let v = KEEP.get(code);
  if (v == null) {
    v = isMonster(ctx.state, code)
      ? 60 + atkOf(ctx.state, code) / 14 + levelOf(ctx.state, code) * 6
      : 110;
    if (BOSSES.has(code)) v += 160;
  }
  // duplicati in mano valgono meno
  const copies = ctx.handCodes.filter((c) => c === code).length;
  if (copies > 1) v *= copies === 2 ? 0.72 : 0.55;
  // contesto
  if ((code === C.WHIRLWIND || code === C.NECROVALLEY || code === C.MACRO ||
       code === C.DIM_FISSURE || code === C.WETLANDS) && ctx.onField(code)) v *= 0.45;
  if (code === C.DAD && ctx.darkGrave !== 3) v *= 0.8;
  if (code === C.JD && ctx.lightswornNames < 4) v *= 0.8;
  if (MONARCHS.has(code) && !ctx.myMon.length && !ctx.inGrave(C.TREEBORN)) v *= 0.75;
  if (code === C.KALUT && !ctx.myMon.some((m) => /Blackwing/.test(nameOf(ctx.state, m.code)))) v *= 0.85;
  if (code === C.HONEST && !ctx.myMon.some((m) => attrOf(ctx.state, m.code) === 16)) v *= 0.85;
  if ((code === C.GORZ || code === C.FADER) && (ctx.myMon.length || ctx.myBack.length)) v *= 0.7;
  return v;
}
const discardCost = (ctx, code) => keepValue(ctx, code) - (GRAVE_VALUE.get(code) || 0);
function tributeCost(ctx, opt) {
  if (opt.controller !== ctx.me) return -500; // tributa il mostro avversario rubato
  let v = keepValue(ctx, opt.code);
  const m = ctx.myMon.find((x) => x.sequence === opt.sequence && x.code === opt.code);
  const atk = m?.attack ?? atkOf(ctx.state, opt.code);
  if (atk <= 1000) v -= 90; // token / debole
  if (opt.code === C.TREEBORN || opt.code === C.FADER) v -= 160;
  if (opt.code === C.SANGAN || opt.code === C.GOBLIN_ZOMBIE || opt.code === C.DUPE_FROG ||
      opt.code === C.POISON_FROG || opt.code === C.DANDYLION) v -= 110; // cerca/pesca/token morendo
  if (opt.code === C.VAYU) v -= 140; // vuole il cimitero
  if (BOSSES.has(opt.code) || isSynchro(ctx.state, opt.code) || isFusion(ctx.state, opt.code)) v += 260;
  if (m && (m.position & 8)) v -= 40; // coperta sacrificabile
  return v;
}
function materialCost(ctx, opt) {
  if (opt.controller !== ctx.me) return -600; // materiale avversario (Mind/Brain/Chimeratech)
  let v = keepValue(ctx, opt.code);
  if (opt.location === 16) v *= 0.25;       // dal cimitero: quasi gratis
  else if (opt.location === 1) v *= 0.3;    // dal deck (Future Fusion)
  else if (opt.location === 2) v *= 0.7;    // dalla mano
  else if (opt.location === 32) v *= 0.3;   // bandita
  const atk = atkOf(ctx.state, opt.code);
  if (opt.location === 4 && atk <= 1000) v -= 100; // token/debole sul campo
  if (opt.code === C.DANDYLION) v -= 90;
  if (opt.code === C.TREEBORN || opt.code === C.PLAGUE) v -= 80;
  if (opt.code === C.VAYU && opt.location === 4) v += 120; // Vayu serve al cimitero
  if (HAND_TRAPS.has(opt.code)) v += 120;
  if (BOSSES.has(opt.code)) v += 240;
  return v;
}

// ---------- selezioni multiple ----------
function chooseMulti(ctx) {
  const multi = ctx.pending.multi;
  const { min, max, options } = multi;
  const resolving = ctx.lastChain?.code ?? ctx.pending.code ?? null;
  const opt = options.map((o) => ({ ...o }));
  const pick = (sorted, n) => ({ selection: sorted.slice(0, Math.max(0, Math.min(n, max, sorted.length))).map((o) => o.index) });

  // select_sum: sottoinsieme a costo minimo (Fortress: scarta macchine lv>=8;
  // Synchro: somma esatta preferita). Costo = keepValue + eccesso.
  if (multi.kind === 'select_sum') {
    const mustSum = (multi.must || []).reduce((s, o) => s + (o.amount || 0), 0);
    const pool = opt.slice(0, 18);
    let best = null;
    for (let mask = 0; mask < (1 << pool.length); mask++) {
      const sel = pool.filter((_, i) => mask & (1 << i));
      if (sel.length < min || sel.length > max) continue;
      const sum = mustSum + sel.reduce((s, o) => s + (o.amount || 0), 0);
      if (sum < multi.amount) continue;
      const cost = sel.reduce((s, o) => s + discardCost(ctx, o.code), 0) +
        (sum - multi.amount) * 90 + sel.length * 15;
      if (!best || cost < best.cost) best = { cost, sel };
    }
    if (best) return { selection: best.sel.map((o) => o.index) };
    return pick([...opt].sort((a, b) => discardCost(ctx, a.code) - discardCost(ctx, b.code)), Math.max(min, 1));
  }
  if (multi.kind === 'select_counter') {
    const mine = opt.filter((o) => o.controller === ctx.me);
    return pick([...(mine.length ? mine : opt)].sort((a, b) => atkOf(ctx.state, a.code) - atkOf(ctx.state, b.code)), min);
  }
  if (multi.kind === 'select_tribute') {
    return pick([...opt].sort((a, b) => tributeCost(ctx, a) - tributeCost(ctx, b)), min);
  }

  const allOppMon = opt.every((o) => o.controller !== ctx.me && o.location === 4);
  // Bersaglio d'attacco: battle, nessuna catena. Attaccante da memoria bot.
  if (ctx.inBattle && !ctx.chain.length && allOppMon && ctx.myTurn) {
    const last = mem.lastAttack[ctx.me];
    const attackerAtk = last && last.turn === ctx.state.turn ? last.atk
      : Math.max(0, ...ctx.myMon.filter((m) => m.position & 1).map((m) => m.attack ?? atkOf(ctx.state, m.code)));
    const withStat = opt.map((o) => {
      const m = ctx.oppMon.find((x) => x.sequence === o.sequence);
      return { ...o, stat: battleStat(ctx, m), threat: threatOf(ctx, o.code, m), faceup: m && (m.position & 5) };
    });
    const beatable = withStat.filter((o) => attackerAtk > o.stat);
    const pool = beatable.length ? beatable : withStat;
    // tra i battibili: minaccia maggiore (non sprecare il grosso sul piccolo
    // se un altro attaccante può prenderlo: approssimazione stateless)
    pool.sort((a, b) => (b.threat - a.threat) || (a.stat - b.stat));
    return pick(pool, Math.max(min, 1));
  }

  const sendToGrave = new Set([C.FOOLISH, C.ARMAGEDDON, C.GREPHER, C.SWAP_FROG,
    C.PRISMA, C.FUTURE_FUSION]);
  const deckOpts = opt.filter((o) => o.location === 1 && o.controller === ctx.me);
  if (deckOpts.length === opt.length) {
    if (sendToGrave.has(resolving)) {
      // manda al cimitero: Vayu/Dandylion/Mezuki/Plague/Treeborn/Malicious/Wulf...
      const score = (o) => {
        let v = (GRAVE_VALUE.get(o.code) || 0) + (isMonster(ctx.state, o.code) ? 40 : -200);
        if (o.code === C.VAYU && (ctx.inGrave(C.SIROCCO) || ctx.inHand(C.SIROCCO))) v += 120;
        if (o.code === C.TREEBORN && ctx.handCodes.some((c) => MONARCHS.has(c) || c === C.LADD)) v += 120;
        if (o.code === C.WULF) v += 80;
        if (attrOf(ctx.state, o.code) === 32 && ctx.inHand(C.DAD)) {
          if (ctx.darkGrave === 2) v += 100; else if (ctx.darkGrave >= 3) v -= 160;
        }
        if (/Lightsworn/.test(nameOf(ctx.state, o.code)) && ctx.inHand(C.JD)) v += 60;
        if (resolving === C.PRISMA && o.code === C.BESTIARI) v += 300;
        if (resolving === C.SWAP_FROG && o.code === C.TREEBORN) v += 150;
        if (resolving === C.FUTURE_FUSION && (o.code === C.WYVERN || o.code === C.TOTEM)) v += 120;
        return v;
      };
      return pick([...opt].sort((a, b) => score(b) - score(a)), min);
    }
    // cerca / evoca dal deck: pezzo mancante
    const score = (o) => {
      let v = keepValue(ctx, o.code) + atkOf(ctx.state, o.code) / 12;
      if (ctx.inHand(o.code)) v -= 70;
      if (resolving === C.WHIRLWIND) {
        if (o.code === C.BORA) v += 130; else if (o.code === C.KALUT) v += 110;
        else if (o.code === C.GALE) v += 100; else if (o.code === C.BLIZZARD && ctx.graveCodes.some((c) => /Blackwing/.test(nameOf(ctx.state, c)))) v += 90;
      }
      if (resolving === C.CHARGE) {
        if (o.code === C.LUMINA && ctx.myGrave.length) v += 130;
        else if (o.code === C.LYLA && ctx.oppBack.length) v += 110;
        else if (o.code === C.RYKO && !ctx.myMon.length) v += 100;
      }
      if (resolving === C.STRATOS || resolving === C.ECALL) {
        if (o.code === C.ALIUS) v += 120; else if (o.code === C.OCEAN) v += 60;
      }
      if (resolving === C.PROVING_GROUND || resolving === C.SAMNITE) {
        if (o.code === C.BESTIARI) v += 160;
        else if (o.code === C.DARIUS && ctx.graveCodes.some((c) => /Gladiator Beast/.test(nameOf(ctx.state, c)))) v += 90;
        else if (o.code === C.MURMILLO && ctx.oppMon.length) v += 70;
      }
      if (resolving === C.GEARFRAME) v += o.code === C.FORTRESS && !ctx.inHand(C.FORTRESS) ? 180 : o.code === C.PEACEKEEPER ? 90 : 0;
      if (resolving === C.SANGAN) {
        if ([C.KALUT, C.GALE, C.TREEBORN, C.SWAP_FROG, C.SUBSTITOAD, C.EMMERSBLADE,
             C.DIVA, C.LONEFIRE, C.RESCUE_CAT, C.TEST_TIGER].includes(o.code)) v += 130;
      }
      if (resolving === C.GOBLIN_ZOMBIE && o.code === C.MEZUKI) v += 160;
      if (resolving === C.DUPE_FROG) {
        if (o.code === C.SWAP_FROG || o.code === C.SUBSTITOAD) v += 130;
        else if (o.code === C.TREEBORN) v += 90;
      }
      if (resolving === C.SUBSTITOAD) {
        if (ctx.onField(C.MASS_DRIVER)) v += o.code === C.POISON_FROG ? 160 : 80;
        else if (o.code === C.DES_FROG) v += 130;
        else if (o.code === C.DUPE_FROG) v += 80;
        if (o.code === C.SUBSTITOAD) v -= 120;
      }
      if (resolving === C.LONEFIRE) {
        if (o.code === C.TYTANNIAL) v += 150;
        else if (o.code === C.COPY_PLANT || o.code === C.NETTLES) v += 70;
        if (o.code === C.LONEFIRE) v -= 160; // anti-loop Lonefire->Lonefire
      }
      if (resolving === C.RESCUE_CAT) {
        if (o.code === C.AIRBELLUM) v += 140;
        else if (o.code === C.SAMNITE) v += 120;
        else if (o.code === C.TEST_TIGER) v += 100;
      }
      if (resolving === C.TEST_TIGER && o.code === C.BESTIARI) v += 180;
      if (resolving === C.DIVA && o.code === C.DIVA) v += 140;
      if (resolving === C.SPY) {
        if (o.code === C.DESCENDANT) v += 150;
        else if (o.code === C.ASSAILANT) v += 70;
      }
      if (resolving === C.HAMSTER && o.code === C.RYKO) v += 150;
      if (resolving === C.SHURA) {
        if (o.code === C.GALE) v += 140; else if (o.code === C.BLIZZARD) v += 100;
        else if (o.code === C.KALUT) v -= 60; // Kalut meglio in mano
      }
      if (resolving === C.PYRAMID_TURTLE && o.code === C.GOBLIN_ZOMBIE) v += 120;
      if (resolving === C.MASKED_DRAGON && (o.code === C.TOTEM || o.code === C.EXPLODER)) v += 110;
      if (resolving === C.GRIZZLY && (o.code === C.SWAP_FROG || o.code === C.DUPE_FROG)) v += 120;
      if (resolving === C.COMMANDANT || resolving === C.TERRAFORMING) {
        if (o.code === C.NECROVALLEY || o.code === C.WETLANDS) v += 200;
      }
      return v;
    };
    const n = max > min ? max : min; // Rescue Cat / Secutor / Des Frog: prendi il massimo
    return pick([...opt].sort((a, b) => score(b) - score(a)), n);
  }

  const handOpts = opt.filter((o) => o.location === 2 && o.controller === ctx.me);
  if (handOpts.length === opt.length) {
    // costo scarto / topdeck Plague: carta meno utile, bonus combo
    const score = (o) => {
      let v = discardCost(ctx, o.code);
      if (resolving === C.DESTINY_DRAW && o.code === C.MALICIOUS) v -= 260;
      if (resolving === C.QUICKDRAW && o.code === C.DANDYLION) v -= 260;
      else if (resolving === C.QUICKDRAW && raceOf(ctx.state, o.code) === 1024) v -= 120;
      if (resolving === C.ALLURE && o.code === C.DAD) v += 400;
      if (resolving === C.ALLURE && o.code === C.VAYU) v += 150; // bandito != cimitero
      if (resolving === C.SOLAR || resolving === C.LUMINA) {
        if (/Lightsworn/.test(nameOf(ctx.state, o.code))) v -= 90;
        if (o.code === C.JD || o.code === C.HONEST) v += 300;
      }
      if (resolving === C.GREPHER || resolving === C.ARMAGEDDON) v -= (GRAVE_VALUE.get(o.code) || 0);
      if (resolving === C.ZOMBIE_MASTER && raceOf(ctx.state, o.code) === 16) v -= 120;
      if (resolving === C.ONE_FOR_ONE) v -= (GRAVE_VALUE.get(o.code) || 0);
      if (resolving === C.GENESIS && raceOf(ctx.state, o.code) === 8192) v -= 100;
      return v;
    };
    let n = min;
    if (resolving === C.BECKONING && max > min) {
      const goodLight = ctx.graveCodes.filter((c) => attrOf(ctx.state, c) === 16 &&
        [C.JD, C.HONEST, C.LUMINA, C.CELESTIA].includes(c)).length;
      n = Math.max(min, Math.min(max, goodLight));
    }
    return pick([...opt].sort((a, b) => score(a) - score(b)), n);
  }

  const graveMine = opt.filter((o) => o.location === 16 && o.controller === ctx.me);
  if (graveMine.length === opt.length) {
    // costo banish dal cimitero (DAD/Chaos): il DARK/LIGHT meno utile lì
    if (resolving === C.DAD || resolving === C.CHAOS_SORCERER) {
      return pick([...opt].sort((a, b) =>
        (keepValue(ctx, a.code) - (GRAVE_VALUE.get(a.code) || 0)) -
        (keepValue(ctx, b.code) - (GRAVE_VALUE.get(b.code) || 0))), min);
    }
    if (resolving === C.AVARICE) { // restituisci i meno utili, tieni Vayu/Mezuki/Treeborn
      return pick([...opt].sort((a, b) =>
        (keepValue(ctx, a.code) - (GRAVE_VALUE.get(a.code) || 0)) -
        (keepValue(ctx, b.code) - (GRAVE_VALUE.get(b.code) || 0))), min);
    }
    if (resolving === C.VAYU) { // Vayu + Sirocco = Armed Wing
      return pick([...opt].sort((a, b) => (b.code === C.SIROCCO) - (a.code === C.SIROCCO) ||
        atkOf(ctx.state, b.code) - atkOf(ctx.state, a.code)), min);
    }
    // rianima / recupera: il meglio
    const score = (o) => {
      let v = keepValue(ctx, o.code) + atkOf(ctx.state, o.code) / 10;
      if (resolving === C.LUMINA && o.code === C.LYLA && ctx.oppBack.length) v += 90;
      if (resolving === C.MEZUKI || resolving === C.BOOK_OF_LIFE || resolving === C.ZOMBIE_MASTER) {
        if (o.code === C.IL_BLUD) v += 90; else if (o.code === C.PLAGUE) v += 70;
      }
      if (resolving === C.BECKONING || resolving === C.REINCARNATION) {
        if (o.code === C.JD) v += 200; else if (o.code === C.HONEST) v += 150;
      }
      if (resolving === C.GENESIS && o.code === C.REDMD) v += 200;
      if (resolving === C.EQUESTE && o.code === C.WAR_CHARIOT) v += 160;
      if (resolving === C.RAGIGURA || resolving === C.GARSEM) {
        if (o.code === C.FAULTROLL) v += 160; else if (o.code === C.AIRBELLUM) v += 80;
      }
      if (resolving === C.OCEAN && o.code === C.STRATOS) v += 140;
      if (resolving === C.STELE && o.code === C.DESCENDANT) v += 120;
      if (resolving === C.SCRAP_RECYCLER && o.code === C.FORTRESS) v += 150;
      return v;
    };
    const n = max > min ? max : min; // Gottoms Call: 2
    return pick([...opt].sort((a, b) => score(b) - score(a)), n);
  }

  const banishedMine = opt.filter((o) => o.location === 32 && o.controller === ctx.me);
  if (banishedMine.length && opt.every((o) => o.location === 32)) {
    // Burial from DD: riporta al cimitero le chiavi bandite
    const sorted = [...opt].sort((a, b) =>
      ((b.controller === ctx.me) - (a.controller === ctx.me)) ||
      ((GRAVE_VALUE.get(b.code) || 0) - (GRAVE_VALUE.get(a.code) || 0)));
    const mineCount = sorted.filter((o) => o.controller === ctx.me).length;
    return pick(sorted, Math.max(min, Math.min(max, mineCount || min)));
  }

  // Campo (mio e/o avversario): bersaglio rimozione o costo sul campo.
  const fieldOpts = opt.filter((o) => o.location === 4 || o.location === 8);
  if (fieldOpts.length === opt.length) {
    const oppOpts = opt.filter((o) => o.controller !== ctx.me);
    const myOpts = opt.filter((o) => o.controller === ctx.me);
    // Costi sul campo: Icarus (BW debole, Vayu ideale), Gemini Spark, Mass
    // Driver/Substitoad (rana debole), Lonefire (pianta), Descendant (GK),
    // E-Con tributo, Swap Frog bounce.
    const costEffects = new Set([C.ICARUS, C.GEMINI_SPARK, C.MASS_DRIVER, C.SUBSTITOAD,
      C.LONEFIRE, C.DESCENDANT, C.BEELZE_FROG, C.TOTEM]);
    if (costEffects.has(resolving) && myOpts.length && !oppOpts.length) {
      return pick([...myOpts].sort((a, b) => tributeCost(ctx, a) - tributeCost(ctx, b)), min);
    }
    if (resolving === C.SWAP_FROG && myOpts.length && !oppOpts.length) {
      const frogs = myOpts.filter((o) => /Frog|Treeborn/.test(nameOf(ctx.state, o.code)));
      if (!frogs.length && multi.canCancel) return { cancel: true };
      return pick([...(frogs.length ? frogs : myOpts)].sort((a, b) => tributeCost(ctx, a) - tributeCost(ctx, b)), min);
    }
    if (resolving === C.ECON && myOpts.length && !oppOpts.length) {
      return pick([...myOpts].sort((a, b) => tributeCost(ctx, a) - tributeCost(ctx, b)), min);
    }
    if (resolving === C.REDMD && myOpts.length && !oppOpts.length) {
      return pick([...myOpts].sort((a, b) => tributeCost(ctx, a) - tributeCost(ctx, b)), min);
    }
    // Book of Moon: difensivo/offensivo su avversario grosso; salva il mio
    // boss se in catena c'è una rimozione avversaria e il campo opp è piccolo.
    if (resolving === C.BOOK && oppOpts.length) {
      const oppBest = Math.max(...oppOpts.map((o) => threatOf(ctx, o.code,
        ctx.oppMon.find((x) => x.sequence === o.sequence && o.location === 4))));
      const myBoss = myOpts.filter((o) => BOSSES.has(o.code));
      const chainRemoval = ctx.chain.some((l) => l.controller !== ctx.me &&
        [C.SMASHING, C.FISSURE, C.SABER_SLASH, C.GEMINI_SPARK, C.ICARUS, C.DAD].includes(l.code));
      if (chainRemoval && myBoss.length && oppBest < 2400) return pick(myBoss, min);
      return pick([...oppOpts].sort((a, b) => threatOf(ctx, b.code) - threatOf(ctx, a.code)), min);
    }
    if (oppOpts.length) {
      // bersaglio: minaccia maggiore; rimozioni "fino a N" prendono il massimo
      const sorted = [...oppOpts].sort((a, b) => {
        const ma = ctx.oppMon.find((x) => x.sequence === a.sequence && a.location === 4);
        const mb = ctx.oppMon.find((x) => x.sequence === b.sequence && b.location === 4);
        return threatOf(ctx, b.code, mb) - threatOf(ctx, a.code, ma);
      });
      const upTo = new Set([C.GYZARUS, C.CELESTIA, C.SILVERWIND, C.HYUNLEI, C.MOBIUS,
        C.SABER_SLASH, C.ICARUS, C.DELTA_CROW]);
      const n = upTo.has(resolving) && max > min ? Math.min(max, sorted.length) : min;
      if (min === 0 && !sorted.length) return { selection: [] };
      return pick(sorted, Math.max(n, min));
    }
    // solo mie carte sul campo: costo/materiale debole
    return pick([...myOpts].sort((a, b) => materialCost(ctx, a) - materialCost(ctx, b)), min);
  }

  // Misto (materiali fusione da campo/cimitero/mano, Book of Life banish opp
  // grave, ecc.): avversario al cimitero = bandisci la chiave; altrimenti
  // materiale a costo minore.
  const oppGrave = opt.filter((o) => o.controller !== ctx.me && o.location === 16);
  if (oppGrave.length === opt.length) {
    return pick([...opt].sort((a, b) =>
      ((GRAVE_VALUE.get(b.code) || 0) + keepValue(ctx, b.code)) -
      ((GRAVE_VALUE.get(a.code) || 0) + keepValue(ctx, a.code))), min);
  }
  return pick([...opt].sort((a, b) => materialCost(ctx, a) - materialCost(ctx, b)), min);
}

// ---------- battle helpers ----------
function boostFlips(ctx, boostCode) {
  // Kalut +1400 a un BW in battaglia; Honest +ATK avversario a un LIGHT.
  // Senza attaccante dichiarato: cerca una coppia (mio, opp) in cui il boost
  // cambia l'esito, o letale diretto (solo Kalut).
  const mine = ctx.myMon.filter((m) => m.position & 1 &&
    (boostCode === C.KALUT ? /Blackwing/.test(nameOf(ctx.state, m.code))
      : attrOf(ctx.state, m.code) === 16));
  if (!mine.length) return false;
  if (!ctx.oppMon.length) {
    return boostCode === C.KALUT && mine.some((m) => {
      const a = m.attack ?? atkOf(ctx.state, m.code);
      return a < ctx.oppLp && a + 1400 >= ctx.oppLp;
    });
  }
  return mine.some((m) => {
    const a = m.attack ?? atkOf(ctx.state, m.code);
    return ctx.oppMon.some((o) => {
      const stat = battleStat(ctx, o);
      const boost = boostCode === C.KALUT ? 1400 : (o.attack ?? atkOf(ctx.state, o.code) ?? 0);
      if (ctx.myTurn) return a <= stat && a + boost > stat; // vinco una battaglia persa/pareggiata
      return stat >= a && a + boost > stat; // salvo il mio mostro e distruggo l'attaccante
    });
  });
}
function battleBoostWorth(ctx, code) {
  if (code === C.KALUT || code === C.HONEST) return boostFlips(ctx, code);
  if (code === C.SHRINK) {
    // dimezza ATK avversario: vale se ribalta uno scontro plausibile
    return ctx.myMon.some((m) => (m.position & 1) && ctx.oppMon.some((o) => {
      const a = m.attack ?? atkOf(ctx.state, m.code), s = battleStat(ctx, o);
      return ctx.myTurn ? (a <= s && a > s / 2) : (s >= a && s / 2 < a);
    }));
  }
  if (code === C.LIMITER) {
    const machines = ctx.myMon.filter((m) => (m.position & 1) && raceOf(ctx.state, m.code) === 32);
    if (!machines.length) return false;
    const extra = machines.reduce((s, m) => s + (m.attack ?? atkOf(ctx.state, m.code)), 0);
    if (!ctx.oppMon.length) return ctx.myAtkTotal < ctx.oppLp && ctx.myAtkTotal + extra >= ctx.oppLp;
    return machines.some((m) => {
      const a = m.attack ?? atkOf(ctx.state, m.code);
      return ctx.oppMon.some((o) => a <= battleStat(ctx, o) && a * 2 > battleStat(ctx, o));
    });
  }
  if (code === C.ECON) {
    const oppBest = Math.max(0, ...ctx.oppMon.map((m) => battleStat(ctx, m)));
    if (!ctx.myTurn) return oppBest >= 1800 || oppBest >= ctx.lp || !ctx.myMon.length;
    return oppBest >= 2000 || (ctx.myAtkTotal + oppBest >= ctx.oppLp && ctx.oppMon.length <= 1);
  }
  if (code === C.BOOK) {
    const oppBest = Math.max(0, ...ctx.oppMon.filter((m) => m.position & 5).map((m) => battleStat(ctx, m)));
    if (!ctx.myTurn) return oppBest >= 1900 || oppBest >= ctx.lp || (!ctx.myMon.length && oppBest >= 1500);
    return oppBest >= 2100 && ctx.myAtkTotal > 0;
  }
  return false;
}

// ---------- finestre di risposta (select_chain / battlecmd chain) ----------
function chainScore(ctx, code) {
  const last = ctx.lastChain;
  const oppChain = last && last.controller !== ctx.me;
  const oppAttackers = ctx.oppMon.filter((m) => m.position & 1);
  const oppBestAtk = Math.max(0, ...oppAttackers.map((m) => m.attack ?? atkOf(ctx.state, m.code) ?? 0));
  const oppBest = Math.max(0, ...ctx.oppMon.map((m) => threatOf(ctx, m.code, m)));
  const myBest = Math.max(0, ...ctx.myMon.map((m) => threatOf(ctx, m.code, m)));
  const lethalIncoming = !ctx.myMon.length && ctx.oppAtkTotal >= ctx.lp && ctx.oppAtkTotal > 0;

  switch (code) {
    case C.SOLEMN: {
      if (ctx.lp <= 1000 && !lethalIncoming) return -1; // metà LP: solo se altrimenti muoio
      if (!ctx.chain.length) {
        // finestra evocazione: solo evocazione grossa / boss / letale
        if (ctx.myTurn) return -1; // è la mia evocazione
        const big = ctx.oppMon.some((m) => BOSSES.has(m.code) ||
          isSynchro(ctx.state, m.code) || isFusion(ctx.state, m.code) ||
          (m.attack ?? atkOf(ctx.state, m.code) ?? 0) >= 2100);
        if (big) return 100;
        if (oppBestAtk >= ctx.lp && oppBestAtk > 0) return 95;
        return -1;
      }
      if (!oppChain) return -1;
      if (SOLEMN_CHAIN.has(last.code)) {
        if (last.code === C.HEAVY && ctx.myBack.length < 2 &&
            !ctx.myBack.some((s) => KEY_FACEUP.has(s.code))) return -1;
        if (last.code === C.MASS_DRIVER && ctx.oppLp > 2000 && ctx.oppMon.length < 3) return -1;
        return 100;
      }
      if (last.code === C.MST && ctx.myBack.some((s) => KEY_FACEUP.has(s.code))) return 85;
      if (last.code === C.BOOK && ctx.myTurn && ctx.inBattle && ctx.myAtkTotal >= ctx.oppLp) return 90;
      if ([C.SMASHING, C.FISSURE].includes(last.code) && myBest >= 2800 && ctx.myMon.length === 1) return 80;
      if ([C.ICARUS, C.DELTA_CROW, C.GEMINI_SPARK, C.SABER_SLASH].includes(last.code) &&
          ctx.myMon.length + ctx.myBack.length >= 2) return 85;
      if (last.code === C.E_TELEPORT && ctx.oppMon.some((m) => levelOf(ctx.state, m.code) >= 6)) return 80;
      if ([C.MIRROR, C.TORRENTIAL, C.BOTTOMLESS, C.PRISON, C.WAR_CHARIOT, C.SABER_HOLE].includes(last.code)) return 95;
      return -1;
    }
    case C.MIRROR: {
      if (ctx.myTurn || !ctx.inBattle) return -1;
      if (oppAttackers.length >= 2) return 95;
      if (oppBestAtk >= 2000 || oppBestAtk >= ctx.lp || lethalIncoming) return 90;
      return -1; // un attaccante piccolo: conserva
    }
    case C.TORRENTIAL: {
      if (ctx.chain.length) return -1; // solo finestra evocazione
      if (ctx.myTurn) {
        // solo se il campo avversario è molto più pieno del mio (es. Gorz opp)
        return ctx.oppMon.length >= 3 && ctx.myMon.length <= 1 ? 80 : -1;
      }
      const oppBoss = ctx.oppMon.some((m) => BOSSES.has(m.code));
      if (ctx.oppMon.length >= 2 && (ctx.myMon.length <= 1 || ctx.oppAtkTotal > ctx.myAtkTotal + 800)) return 90;
      if (oppBoss && ctx.myMon.length <= 1) return 85;
      if (ctx.oppMon.length >= 3 && ctx.myMon.length < ctx.oppMon.length) return 85;
      return -1;
    }
    case C.BOTTOMLESS: case C.SABER_HOLE: {
      if (ctx.chain.length || ctx.myTurn) return -1;
      const target = ctx.oppMon.some((m) => (m.attack ?? atkOf(ctx.state, m.code) ?? 0) >= 1500);
      return target ? 88 : -1;
    }
    case C.PRISON: {
      if (ctx.myTurn || !ctx.inBattle) return -1;
      return oppBestAtk >= 1700 || oppBestAtk >= ctx.lp || lethalIncoming ? 88 : -1;
    }
    case C.STARLIGHT: return 100; // il core la offre solo su distruzione 2+
    case C.WAR_CHARIOT: {
      if (!oppChain) return -1;
      if (KEY_EFFECTS.has(last.code)) return 95;
      if (isMonster(ctx.state, last.code) && atkOf(ctx.state, last.code) >= 2000) return 85;
      return -1; // non sprecarla su Sangan/effetti piccoli
    }
    case C.OPPRESSION: {
      if (ctx.lp <= 1600 && !lethalIncoming) return -1; // costo 800
      if (!ctx.chain.length) {
        return !ctx.myTurn && ctx.oppMon.some((m) => (m.attack ?? atkOf(ctx.state, m.code) ?? 0) >= 2100) ? 85 : -1;
      }
      if (!oppChain) return -1;
      const summonEffects = [C.E_TELEPORT, C.MIRACLE, C.FUTURE_FUSION, C.CALL, C.RITE,
        C.GOTTOMS_CALL, C.BOOK_OF_LIFE, C.MEZUKI, C.LUMINA, C.FAULTROLL, C.REDMD,
        C.BLIZZARD, C.DARIUS, C.SUBSTITOAD, C.LONEFIRE, C.DIVA, C.DRAGONS_MIRROR];
      return summonEffects.includes(last.code) ? 85 : -1;
    }
    case C.ICARUS: {
      const myBW = ctx.myMon.filter((m) => /Blackwing/.test(nameOf(ctx.state, m.code)));
      if (!myBW.length) return -1;
      const weakest = Math.min(...myBW.map((m) => m.attack ?? atkOf(ctx.state, m.code)));
      const targets = ctx.oppMon.length + ctx.oppBack.length;
      if (targets < 2 && oppBest < 2400) return -1;
      if (weakest > 1900 && oppBest < 2600) return -1; // non sacrificare Armor Master per poco
      if (oppChain && [C.SMASHING, C.FISSURE, C.BOOK, C.MST].includes(last.code)) return 90;
      if (!ctx.myTurn && ctx.inBattle && oppBestAtk >= 2000) return 85;
      if (ctx.endPhase && !ctx.myTurn && oppBest >= 2100) return 80;
      return ctx.myTurn && oppBest >= 2400 ? 80 : -1;
    }
    case C.DELTA_CROW: {
      const setBack = ctx.oppBack.filter((s) => s.position & 8).length;
      return setBack >= 2 || (setBack >= 1 && ctx.myAtkTotal >= ctx.oppLp) ? 82 : -1;
    }
    case C.DUSTSHOOT:
      return !ctx.myTurn && ctx.oppHandCount >= 4 && ctx.phase <= 4 ? 85 : -1;
    case C.KALUT: case C.HONEST: case C.SHRINK: case C.LIMITER:
      return ctx.inBattle && battleBoostWorth(ctx, code) ? 92 : -1;
    case C.ECON: case C.BOOK:
      return battleBoostWorth(ctx, code) ? 88 : -1;
    case C.MST: {
      if (oppChain && KEY_FACEUP.has(last.code)) return 88; // spegne continua in attivazione
      if (oppChain && [C.CALL, C.RITE, C.MACRO].includes(last.code)) return 88;
      if (!ctx.myTurn && ctx.endPhase && ctx.oppBack.length) return 70;
      return -1; // MST non nega: non incatenarla a caso
    }
    case C.CALL: case C.RITE: case C.GOTTOMS_CALL: {
      if (!ctx.myGrave.some((g) => isMonster(ctx.state, g.code))) return -1;
      if (oppChain && last.code === C.HEAVY) return -1; // morirebbe con Call
      if (!ctx.myTurn && ctx.inBattle && !ctx.myMon.length && oppBestAtk >= 1500) return 85;
      if (!ctx.myTurn && ctx.endPhase) return 80;
      if (ctx.myTurn && ctx.mainPhase) return 75;
      return -1;
    }
    case C.BECKONING: {
      const good = ctx.graveCodes.some((c) => [C.JD, C.HONEST, C.LUMINA].includes(c));
      return good && (!ctx.myTurn && ctx.endPhase || ctx.myTurn) ? 75 : -1;
    }
    case C.MACRO: {
      // gira presto: prima che l'avversario carichi il cimitero
      if (ctx.onField(C.MACRO)) return -1;
      return ctx.phase <= 4 || (oppChain && [C.FOOLISH, C.CHARGE, C.ALLURE].includes(last.code)) ? 80 : -1;
    }
    case C.HERO_BLAST: {
      const aliusGrave = ctx.inGrave(C.ALIUS);
      return aliusGrave && ctx.oppMon.some((m) => (m.attack ?? atkOf(ctx.state, m.code) ?? 0) <= 1900) ? 80 : -1;
    }
    case C.GEMINI_SPARK: {
      if (oppChain && [C.SMASHING, C.FISSURE, C.BOOK].includes(last.code)) return 88;
      return oppBest >= 2100 || ctx.oppBack.some((s) => KEY_FACEUP.has(s.code)) ? 80 : -1;
    }
    case C.BURIAL_DD: {
      const key = ctx.myBanished.some((b) => (GRAVE_VALUE.get(b.code) || 0) >= 170);
      return key && ctx.myTurn ? 72 : -1;
    }
    case C.NECRO_GARDNA: {
      if (ctx.myTurn || !ctx.inBattle) return -1;
      return oppBestAtk >= 1800 || oppBestAtk >= ctx.lp || !ctx.myMon.length ? 86 : -1;
    }
    case C.STARDUST: case C.PRIME_MATERIAL: case C.TYTANNIAL: {
      if (!oppChain) return -1;
      const destruction = [C.HEAVY, C.MIRROR, C.TORRENTIAL, C.SMASHING, C.FISSURE,
        C.JD, C.BLACK_ROSE, C.GYZARUS, C.CELESTIA, C.SABER_SLASH, C.ICARUS, C.DAD];
      return destruction.includes(last.code) && (ctx.myMon.length + ctx.myBack.length >= 1) ? 90 : -1;
    }
    case C.DD_CROW: {
      // bandisci la chiave nel cimitero avversario quando sta per usarla
      if (oppChain && [C.MEZUKI, C.LUMINA, C.FAULTROLL, C.REDMD, C.BLIZZARD,
          C.DARIUS, C.CALL, C.RITE, C.BOOK_OF_LIFE, C.VAYU, C.SUBSTITOAD].includes(last.code)) return 92;
      if (!ctx.myTurn && ctx.endPhase && ctx.oppGrave.some((g) => (GRAVE_VALUE.get(g.code) || 0) >= 170)) return 78;
      return -1;
    }
    case C.DUST: {
      if (oppChain && KEY_FACEUP.has(last.code)) return 86;
      if (!ctx.myTurn && ctx.endPhase && ctx.oppBack.length) return 82; // end phase: colpisci una set
      if (ctx.myTurn && ctx.mainPhase && ctx.oppBack.some((x) => KEY_FACEUP.has(x.code))) return 84;
      return -1;
    }
    case C.TRAP_STUN: {
      // spegne le trappole avversarie per il push letale / in risposta a una trappola chiave
      if (oppChain && isTrap(ctx.state, last.code)) return 94;
      if (ctx.myTurn && ctx.inBattle && ctx.myAtkTotal >= ctx.oppLp && ctx.oppBack.length) return 92;
      if (!ctx.myTurn && ctx.inBattle && lethalIncoming) return 80;
      return -1;
    }
    case C.PULLING_RUG: {
      if (ctx.chain.length || ctx.myTurn) return -1;
      return ctx.oppMon.some((m) => MONARCHS.has(m.code) || BOSSES.has(m.code) ||
        (m.attack ?? atkOf(ctx.state, m.code) ?? 0) >= 2100) ? 90 : -1;
    }
    case C.LIGHT_MIRROR: {
      // continua anti-LIGHT: girala presto se l'avversario gioca LIGHT
      const oppLight = ctx.oppMon.some((m) => attrOf(ctx.state, m.code) === 16) ||
        ctx.oppGrave.some((g) => attrOf(ctx.state, g.code) === 16);
      return oppLight && ctx.phase <= 4 ? 84 : -1;
    }
    default: {
      // Generico basato su tipo/testo: mai più "carta morta" per carte fuori
      // dalle liste. Contro-trap vs catena avversaria, trappola di rimozione
      // vs boss, quick-play di rimozione in battle/end phase.
      const d = (info(ctx.state, code).desc || '').toLowerCase();
      const t = typeBits(ctx.state, code);
      if (oppChain && (t & 1048576) && /negate/.test(d)) return 90; // counter trap
      if (oppChain && /negate the activation/.test(d)) return 88;
      if (!ctx.myTurn && ctx.inBattle && isTrap(ctx.state, code) &&
          /destroy|banish|return/.test(d) && (oppBestAtk >= 1900 || lethalIncoming)) return 84;
      if (!ctx.myTurn && ctx.endPhase && /destroy/.test(d) && ctx.oppBack.length) return 72;
      if (oppChain && /destroy/.test(d) && oppBest >= 2400) return 80;
      return -1;
    }
  }
}
function chooseChain(ctx) {
  const acts = ctx.pending.actions || [];
  const options = acts.filter((a) => a.kind === 'chain');
  let best = null;
  for (const a of options) {
    const s = chainScore(ctx, a.code);
    if (s > 0 && (!best || s > best.s || (s === best.s && keepValue(ctx, a.code) < keepValue(ctx, best.a.code)))) best = { a, s };
  }
  if (best) return { actionId: best.a.id };
  const pass = acts.find((a) => a.kind === 'pass');
  if (pass) return { actionId: pass.id };
  // forzato: scegli l'opzione meno dannosa (mai Solemn/Mirror a vuoto se c'è altro)
  const sorted = [...options].sort((a, b) => keepValue(ctx, a.code) - keepValue(ctx, b.code));
  return { actionId: (sorted[0] || acts[0]).id };
}

// ---------- idle cmd: punteggi ----------
function activateScore(ctx, code) {
  const oppBest = Math.max(0, ...ctx.oppMon.map((m) => threatOf(ctx, m.code, m)));
  const oppSetBack = ctx.oppBack.filter((s) => s.position & 8).length;
  const lethalPush = ctx.myAtkTotal >= ctx.oppLp && ctx.myAtkTotal > 0;
  if (memSeen(ctx, code) >= 4 && ![C.MASS_DRIVER, C.SUBSTITOAD, C.DAD].includes(code)) return -1;
  switch (code) {
    // setup continuo/campo prima di evocare
    case C.WHIRLWIND: case C.NECROVALLEY: case C.DIM_FISSURE: case C.WETLANDS:
    case C.SOLIDARITY: case C.FUTURE_FUSION:
      return ctx.onField(code) ? -1 : 125;
    case C.MASS_DRIVER:
      return ctx.myMon.some((m) => /Frog|Treeborn/.test(nameOf(ctx.state, m.code))) ||
        ctx.onField(C.SUBSTITOAD) ? 120 : 60;
    case C.MACRO: return ctx.onField(C.MACRO) ? -1 : 110; // gira la trappola continua
    case C.OPPRESSION: return -1; // tienila set: si usa in finestra evocazione
    // pescate/cerche
    case C.ALLURE: {
      const darks = ctx.handCodes.filter((c) => attrOf(ctx.state, c) === 32 && isMonster(ctx.state, c));
      if (!darks.length) return -1;
      if (darks.length === 1 && darks[0] === C.DAD && ctx.darkGrave === 3) return -1;
      return 118;
    }
    case C.DESTINY_DRAW: return ctx.handCodes.some((c) => /Destiny HERO/.test(nameOf(ctx.state, c))) ? 118 : -1;
    case C.SOLAR: return ctx.handCodes.some((c) => /Lightsworn/.test(nameOf(ctx.state, c))) ? 116 : -1;
    case C.CHARGE: case C.ECALL: case C.ROTA: case C.PROVING_GROUND: case C.TERRAFORMING:
      return 116;
    case C.COMMANDANT: return ctx.onField(C.NECROVALLEY) || ctx.inHand(C.NECROVALLEY) ? -1 : 118;
    case C.KING_SWAMP: return -1; // niente Polymerization nei preset: è materiale fusione
    case C.FOOLISH: return 112;
    case C.ONE_FOR_ONE: return 110;
    case C.E_TELEPORT: {
      const synchroSetup = ctx.myMon.some((m) => levelOf(ctx.state, m.code) >= 4);
      return synchroSetup || !ctx.myMon.length ? 108 : 70;
    }
    case C.AVARICE: return ctx.myGrave.filter((g) => isMonster(ctx.state, g.code)).length >= 5 ? 104 : -1;
    case C.BURIAL_DD:
      return ctx.myBanished.some((b) => (GRAVE_VALUE.get(b.code) || 0) >= 170) ? 100 : -1;
    case C.REINCARNATION:
      return ctx.graveCodes.some((c) => [C.JD, C.HONEST, C.LUMINA].includes(c)) ? 102 : -1;
    case C.BECKONING:
      return ctx.graveCodes.some((c) => [C.JD, C.HONEST, C.LUMINA].includes(c)) ? 96 : -1;
    case C.CALL: case C.RITE: case C.GOTTOMS_CALL:
      return ctx.myGrave.some((g) => isMonster(ctx.state, g.code) && atkOf(ctx.state, g.code) >= 1500) ? 100 : -1;
    case C.BOOK_OF_LIFE:
      return ctx.graveCodes.some((c) => raceOf(ctx.state, c) === 16) ? 104 : -1;
    case C.STELE:
      return ctx.graveCodes.some((c) => /Gravekeeper/.test(nameOf(ctx.state, c))) ? 96 : -1;
    // rimozioni / controllo
    case C.HEAVY: {
      const oppKey = ctx.oppBack.some((s) => KEY_FACEUP.has(s.code));
      if (ctx.oppBack.length >= 2 && ctx.oppBack.length > ctx.myBack.length) return 112;
      if (oppKey && ctx.myBack.length <= 1) return 106;
      if (lethalPush && ctx.oppBack.length >= 1 && !ctx.myBack.length) return 110;
      return -1;
    }
    case C.COLD_WAVE:
      return !ctx.mp2 && ctx.oppBack.length >= 1 && (lethalPush || ctx.myAtkTotal > ctx.oppAtkTotal) ? 108 : -1;
    case C.ROYAL_TRIBUTE: {
      if (!ctx.onField(C.NECROVALLEY)) return -1;
      const myHandMon = ctx.handCodes.filter((c) => isMonster(ctx.state, c)).length;
      return ctx.oppHandCount >= 4 && myHandMon <= 1 ? 110 : -1;
    }
    case C.MST: {
      if (ctx.inHand(C.HEAVY) && ctx.oppBack.length >= 2) return -1; // Heavy fa il lavoro
      if (ctx.oppBack.some((s) => KEY_FACEUP.has(s.code))) return 104;
      if (lethalPush && ctx.oppBack.length >= 1) return 100;
      if (ctx.mp2 && ctx.oppBack.length >= 1) return 78;
      return -1; // conserva per la continua chiave / fine turno
    }
    case C.SMASHING: return oppBest >= 1900 || (ctx.oppMon.length === 1 && oppBest >= 1600) ? 102 : -1;
    case C.FISSURE: return ctx.oppMon.length >= 1 && oppBest >= 1500 ? 94 : -1;
    case C.SABER_SLASH:
      return ctx.oppMon.length && ctx.myMon.some((m) => /Saber/.test(nameOf(ctx.state, m.code))) ? 100 : -1;
    case C.BRAIN: {
      if (ctx.lp <= 1600 && !lethalPush) return -1; // costo 800
      const steal = Math.max(0, ...ctx.oppMon.map((m) => m.attack ?? atkOf(ctx.state, m.code) ?? 0));
      if (steal >= 2000) return 106;
      if (steal >= 1500 && ctx.handCodes.some((c) => MONARCHS.has(c))) return 98;
      return -1;
    }
    case C.MIND: {
      const steal = ctx.oppMon.length > 0;
      const tuner = ctx.myMon.some((m) => isTuner(ctx.state, m.code)) ||
        ctx.handCodes.some((c) => isTuner(ctx.state, c));
      return steal && tuner ? 100 : -1; // niente tributo/attacco: solo Synchro/Fusione
    }
    case C.SOUL_EXCHANGE:
      return ctx.oppMon.length && ctx.handCodes.some((c) => MONARCHS.has(c) || c === C.LADD) ? 104 : -1;
    case C.ECON: {
      const steal = Math.max(0, ...ctx.oppMon.map((m) => m.attack ?? atkOf(ctx.state, m.code) ?? 0));
      const fodder = ctx.myMon.some((m) => (m.attack ?? atkOf(ctx.state, m.code)) <= 1000);
      return steal >= 2100 && fodder ? 100 : -1;
    }
    case C.BOOK: return oppBest >= 2200 && ctx.myAtkTotal > 0 && !ctx.mp2 ? 96 : -1;
    case C.SHRINK: case C.LIMITER: return -1; // solo in battle/damage step
    case C.MIRACLE: {
      const graveHero = ctx.graveCodes.some((c) => /HERO/.test(nameOf(ctx.state, c)));
      const graveWater = ctx.graveCodes.some((c) => attrOf(ctx.state, c) === 2);
      return graveHero && graveWater ? 108 : 70;
    }
    case C.DRAGONS_MIRROR:
      return ctx.graveCodes.filter((c) => raceOf(ctx.state, c) === 8192).length >= 5 ? 108 : -1;
    case C.MARK_ROSE: return oppBest >= 2000 ? 100 : -1;
    case C.STAMPING: return ctx.oppBack.length >= 1 ? 96 : -1;
    case C.NOBLEMAN:
      return ctx.oppMon.some((m) => m.position & 8) ? 98 : -1;
    case C.SOUL_RELEASE:
      return ctx.oppGrave.filter((g) => (GRAVE_VALUE.get(g.code) || 0) >= 130).length >= 2 ? 92 : -1;
    case C.DUST:
      return ctx.oppBack.some((x) => KEY_FACEUP.has(x.code)) ? 96 : -1;
    case C.TRAP_STUN: return -1; // si tiene set per battle/push
    case C.LIGHT_MIRROR: return -1;
    case C.GEMINI_SPARK: return oppBest >= 2100 || ctx.oppBack.some((s) => KEY_FACEUP.has(s.code)) ? 98 : -1;
    case C.HERO_BLAST:
      return ctx.inGrave(C.ALIUS) && ctx.oppMon.some((m) => (m.attack ?? atkOf(ctx.state, m.code) ?? 0) <= 1900) ? 94 : -1;
    case C.ICARUS: case C.DELTA_CROW: return chainScore(ctx, code) > 0 ? 96 : -1;
    case C.DUSTSHOOT: return ctx.oppHandCount >= 4 ? 90 : -1;
    // effetti mostro ignition / cimitero
    case C.VAYU:
      return ctx.inGrave(C.SIROCCO) && (oppBest >= 1800 || !ctx.myMon.length || lethalPush) ? 104 : -1;
    case C.MEZUKI:
      return ctx.graveCodes.some((c) => raceOf(ctx.state, c) === 16 && c !== C.MEZUKI) ? 104 : -1;
    case C.PLAGUE: return ctx.myMon.length ? 96 : 60; // tuner per Synchro
    case C.MALICIOUS: return 100;
    case C.DAD: return ctx.oppMon.length + ctx.oppBack.length > 0 ? 108 : -1;
    case C.CHAOS_SORCERER: return ctx.oppMon.length ? 104 : -1;
    case C.JD: { // effetto nuke (costo 1000)
      if (ctx.lp <= 1500 && !lethalPush) return -1;
      const oppCards = ctx.oppMon.length + ctx.oppBack.length;
      const myCards = ctx.myMon.length + ctx.myBack.length;
      return oppCards >= 2 && oppCards > myCards - 1 || oppBest >= 2600 ? 110 : -1;
    }
    case C.LUMINA:
      return ctx.graveCodes.some((c) => /Lightsworn/.test(nameOf(ctx.state, c))) ? 102 : -1;
    case C.LYLA: return ctx.oppBack.length ? 100 : -1;
    case C.GALE: return oppBest >= 1900 ? 100 : -1;
    case C.SIROCCO: {
      const bw = ctx.myMon.filter((m) => /Blackwing/.test(nameOf(ctx.state, m.code)));
      if (bw.length < 2) return -1;
      const pumped = Math.max(...bw.map((m) => m.attack ?? atkOf(ctx.state, m.code))) +
        bw.reduce((s, m) => s + (m.attack ?? atkOf(ctx.state, m.code)), 0);
      return pumped >= ctx.oppLp || pumped > oppBest + 400 ? 98 : -1;
    }
    case C.GREPHER: return 98; // dump Vayu/Malicious/Plague/Necro
    case C.DESCENDANT:
      return (oppBest >= 1800 || ctx.oppBack.some((s) => KEY_FACEUP.has(s.code))) &&
        ctx.myMon.filter((m) => /Gravekeeper/.test(nameOf(ctx.state, m.code))).length >= 2 ? 100 : -1;
    case C.ZOMBIE_MASTER:
      return ctx.graveCodes.some((c) => raceOf(ctx.state, c) === 16) ? 100 : -1;
    case C.IL_BLUD: case C.ALIUS: // Gemini summon
      return code === C.ALIUS && ctx.inHand(C.GEMINI_SPARK) ? 96 : 72;
    case C.PRISMA: return !ctx.inGrave(C.BESTIARI) ? 102 : 70;
    case C.TEST_TIGER:
      return ctx.myMon.some((m) => /Gladiator Beast/.test(nameOf(ctx.state, m.code))) ? 104 : -1;
    case C.RESCUE_CAT: return 106;
    case C.LONEFIRE: return memSeen(ctx, code) >= 2 ? -1 : 102;
    case C.SUBSTITOAD: {
      if (ctx.onField(C.MASS_DRIVER)) return 112; // loop burn finché ci sono rane nel deck
      return memSeen(ctx, code) >= 2 ? -1 : 98;
    }
    case C.MASS_DRIVER: return ctx.myMon.length ? 110 : -1;
    case C.SWAP_FROG: return 84; // bounce + evocazione extra rana (una volta, core)
    case C.BEELZE_FROG: return 80;
    case C.CARD_TROOPER: return 88; // mill + ATK: setup cimitero
    case C.BREAKER: return ctx.oppBack.length ? 100 : -1;
    case C.DIAMOND_DUDE: return 90;
    case C.DOOM_LORD: return ctx.oppMon.length ? 96 : -1;
    case C.FAULTROLL:
      return ctx.graveCodes.some((c) => /Saber/.test(nameOf(ctx.state, c))) ? 106 : -1;
    case C.REDMD:
      return ctx.graveCodes.some((c) => raceOf(ctx.state, c) === 8192) ||
        ctx.handCodes.some((c) => raceOf(ctx.state, c) === 8192 && c !== C.REDMD) ? 106 : -1;
    case C.GENESIS:
      return ctx.graveCodes.some((c) => raceOf(ctx.state, c) === 8192) ? 96 : -1;
    case C.TOTEM: // tributa per drago grosso in mano
      return ctx.handCodes.some((c) => [C.REDMD, C.PRIME_MATERIAL].includes(c)) ? 100 : -1;
    case C.AXEL: return 94;
    case C.SCRAP_RECYCLER: return 86;
    case C.SNIPER: return ctx.oppMon.length ? 88 : -1;
    case C.COPY_PLANT: return 84;
    case C.VISIONARY: return -1; // non scartare GK per ATK a vuoto
    case C.GEARFRAME: case C.PEACEKEEPER: return -1; // equip: quasi mai
    default: {
      if (isSpell(ctx.state, code)) return 70;
      if (isTrap(ctx.state, code)) return -1; // trappole: si settano, non si girano a vuoto
      return 76; // effetto mostro generico una tantum
    }
  }
}
function summonScore(ctx, code, kind) {
  const atk = atkOf(ctx.state, code);
  const oppBest = Math.max(0, ...ctx.oppMon.map((m) => battleStat(ctx, m)));
  let v = 40 + atk / 28;
  if (kind === 'special_summon') {
    if (isSynchro(ctx.state, code) || isFusion(ctx.state, code)) {
      v = 92 + atk / 30;
      if (code === C.BLACK_ROSE) {
        const oppCards = ctx.oppMon.length + ctx.oppBack.length;
        const myCards = ctx.myMon.length;
        if (oppCards <= myCards && oppBest < 2400) v = 46; // nuke svantaggioso: tieni materiali
        else v = 112;
      }
      if (code === C.GYZARUS) v = ctx.oppMon.length + ctx.oppBack.length >= 1 ? 116 : 84;
      if (code === C.HERAKLINOS || code === C.ABSOLUTE_ZERO || code === C.STARDUST ||
          code === C.ARMOR_MASTER) v = 114;
      if (code === C.SILVERWIND) v = ctx.oppMon.length ? 110 : 88;
      if (code === C.HYUNLEI) v = ctx.oppBack.length ? 110 : 92;
      if (code === C.BRIONAC) v = ctx.oppMon.length + ctx.oppBack.length ? 108 : 80;
      if (code === C.ARCANITE) v = ctx.oppMon.length + ctx.oppBack.length ? 104 : 40;
      if (code === C.CHIMERATECH) {
        const oppMachine = ctx.oppMon.some((m) => raceOf(ctx.state, m.code) === 32);
        v = oppMachine ? 108 : 38; // non fondere via il proprio campo
      }
      if (code === C.ANCIENT_FAIRY) v = ctx.oppBack.some((s) => s.sequence === 5) ? 100 : 78;
      if (code === C.CATASTOR) v = ctx.oppMon.some((m) => attrOf(ctx.state, m.code) !== 32) ? 106 : 90;
      return v;
    }
    switch (code) {
      case C.JD: return ctx.oppMon.length + ctx.oppBack.length >= 2 || ctx.myAtkTotal + 3000 >= ctx.oppLp ? 122 : 104;
      case C.DAD: return 118; // il core lo offre solo con 3 DARK esatti
      case C.CHAOS_SORCERER: return 108;
      case C.FORTRESS: {
        const fodder = ctx.handCodes.filter((c) => raceOf(ctx.state, c) === 32 &&
          [C.PEACEKEEPER, C.FORTRESS, C.GREEN_GADGET, C.RED_GADGET, C.YELLOW_GADGET,
           C.SOLDIER, C.SNIPER, C.SCRAP_RECYCLER].includes(c)).length;
        return fodder ? 112 : 88;
      }
      case C.FAULTROLL: return 112;
      case C.REDMD: return 114;
      case C.BORA: return 104; // speciale con BW sul campo
      case C.SIROCCO: return 102; // speciale se opp ha mostro
      case C.CYBER_DRAGON: return 102;
      case C.QUICKDRAW: {
        if (ctx.inHand(C.DANDYLION)) return 112;
        if (ctx.handCodes.some((c) => raceOf(ctx.state, c) === 1024)) return 104;
        return 76;
      }
      case C.GREPHER:
        return ctx.handCodes.some((c) => (GRAVE_VALUE.get(c) || 0) >= 170) ? 100 : 78;
      case C.SOLDIER: return 88;
      default: return Math.max(v, 84);
    }
  }
  // evocazione normale
  if (HAND_TRAPS.has(code)) {
    // Kalut/Honest/Gorz/Fader: in mano, salvo letale diretto a campo vuoto
    return !ctx.oppMon.length && atk >= ctx.oppLp ? 90 : -1;
  }
  if (MONARCHS.has(code) || code === C.LADD || code === C.CELESTIA ||
      code === C.IL_BLUD || code === C.PRIME_MATERIAL || code === C.VISIONARY) {
    const fodder = ctx.myMon.some((m) => (m.attack ?? atkOf(ctx.state, m.code)) <= 1600 ||
      m.code === C.TREEBORN || m.controller !== ctx.me);
    const target = ctx.oppMon.length + ctx.oppBack.length > 0;
    if (!fodder && ctx.myMon.length && Math.min(...ctx.myMon.map((m) => m.attack ?? atkOf(ctx.state, m.code))) >= 2100 && oppBest < 2600) return -1;
    return (fodder ? 108 : 82) + (target ? 6 : 0);
  }
  const prio = new Map([
    [C.STRATOS, 112], [C.SHURA, 108], [C.GEARFRAME, 108], [C.DIVA, 106],
    [C.SWAP_FROG, 106], [C.SUBSTITOAD, 104], [C.BLIZZARD, 104], [C.GALE, 102],
    [C.ARMAGEDDON, 102], [C.GREPHER, 100], [C.LUMINA, 102], [C.LYLA, 100],
    [C.ALIUS, 100], [C.EMMERSBLADE, 100], [C.AIRBELLUM, 100], [C.MEZUKI, 100],
    [C.ZOMBIE_MASTER, 100], [C.LONEFIRE, 102], [C.DEBRIS, 102], [C.SPY, -1],
    [C.RYKO, -1], [C.HAMSTER, -1], [C.GUARD, -1], [C.DUPE_FROG, 30],
    [C.SANGAN, 44], [C.TREEBORN, 36], [C.DANDYLION, 78], [C.CARD_TROOPER, 88],
    [C.BORA, 96], [C.KALUT, -1], [C.HONEST, -1], [C.DESCENDANT, 96],
    [C.COMMANDANT, 92], [C.ASSAILANT, 92], [C.PYRAMID_TURTLE, 86],
    [C.GOBLIN_ZOMBIE, 84], [C.SPIRIT_REAPER, 90], [C.MASKED_DRAGON, 92],
    [C.KOAKI_DRAGO, 96], [C.WYVERN, 94], [C.EXPLODER, 82], [C.TOTEM, 40],
    [C.GREEN_GADGET, 98], [C.RED_GADGET, 98], [C.YELLOW_GADGET, 98],
    [C.JAIN, 98], [C.GAROTH, 98], [C.EHREN, 94], [C.WULF, 96], [C.AURKUS, 60],
    [C.LAQUARI, 98], [C.BESTIARI, 96], [C.DARIUS, 94], [C.EQUESTE, 92],
    [C.SAMNITE, 94], [C.TEST_TIGER, 88], [C.PRISMA, 100], [C.RESCUE_CAT, 104],
    [C.OCEAN, 92], [C.WILDHEART, 92], [C.KREBONS, 84], [C.COMMANDER, 90],
    [C.DIAMOND_DUDE, 90], [C.DOOM_LORD, 84], [C.THUNDER_KING, 100],
    [C.BANISHER, 92], [C.SURVIVOR, 94], [C.KYCOO, 94], [C.DD_WARRIOR, 90],
    [C.GARSEM, 92], [C.RAGIGURA, 88], [C.AXEL, 90], [C.DES_FROG, 86],
    [C.GRIZZLY, 88], [C.BOTANICAL_LION, 90], [C.NETTLES, 84], [C.COPY_PLANT, 80],
    [C.SCRAP_RECYCLER, 86], [C.PEACEKEEPER, 52], [C.SOLDIER, 88], [C.SNIPER, 88],
  ]);
  if (prio.has(code)) v = prio.get(code);
  if (v > 0 && ctx.mp2 && atk < oppBest && !ctx.lowLp) v -= 14; // MP2: niente attaccanti deboli a vuoto
  if (v > 0 && ctx.lowLp && defOf(ctx.state, code) >= 1800) v += 10; // muro
  return v;
}
function chooseIdle(ctx) {
  const acts = ctx.pending.actions || [];
  const candidates = [];
  const treebornPlan = ctx.inGrave(C.TREEBORN) &&
    ctx.handCodes.some((c) => MONARCHS.has(c) || c === C.LADD);
  // Valutazione campo / letale / rischio overextension.
  const oppSetBack = ctx.oppBack.filter((x) => x.position & 8).length;
  const myAttackers = ctx.myMon.filter((m) => m.position & 1);
  const directLethal = !ctx.oppMon.length && ctx.myAtkTotal >= ctx.oppLp && ctx.myAtkTotal > 0;
  const weakestOpp = ctx.oppMon.length ? Math.min(...ctx.oppMon.map((m) => battleStat(ctx, m))) : 0;
  const throughLethal = ctx.oppMon.length === 1 && myAttackers.length >= 2 &&
    myAttackers.some((m) => (m.attack ?? atkOf(ctx.state, m.code)) > weakestOpp) &&
    (ctx.myAtkTotal - Math.min(...myAttackers.map((m) => m.attack ?? atkOf(ctx.state, m.code)))) >= ctx.oppLp;
  const lethalNow = directLethal || throughLethal;
  const boardAhead = ctx.myMon.length >= 2 && ctx.myAtkTotal > ctx.oppAtkTotal + 600;
  const hasBackrowAnswer = ctx.handCodes.some((c) => [C.HEAVY, C.MST, C.DUST, C.TRAP_STUN, C.COLD_WAVE].includes(c)) ||
    ctx.myBack.some((x) => [C.TRAP_STUN, C.DUST].includes(x.code));
  const summonOptions = acts.filter((a) => a.kind === 'summon');
  for (const a of acts) {
    let s = -1;
    if (a.kind === 'activate') s = activateScore(ctx, a.code);
    else if (a.kind === 'summon' || a.kind === 'special_summon') s = summonScore(ctx, a.code, a.kind);
    else if (a.kind === 'monster_set') {
      if (FLIP_SET.has(a.code)) s = 92;
      else if (SET_PREFERRED.has(a.code)) s = 84;
      else if (!ctx.myMon.length && ctx.lowLp) s = 70;
      else if (!ctx.myMon.length && HAND_TRAPS.has(a.code)) s = 30;
      else s = ctx.myMon.length ? -1 : 46;
      if (summonScore(ctx, a.code, 'summon') >= 96) s = Math.min(s, 40); // evoca con vantaggio, non settare
    } else if (a.kind === 'spell_set') {
      if (isTrap(ctx.state, a.code)) s = 66 + keepValue(ctx, a.code) / 12;
      else if ([C.BOOK, C.MST, C.ECON, C.GEMINI_SPARK, C.BURIAL_DD, C.LIMITER].includes(a.code)) {
        s = ctx.mp2 ? 68 : 34; // quick-play: in MP1 tienila in mano per la battle
      } else s = -1; // non settare magie normali
      if (treebornPlan) s = -1; // le set bloccano Treeborn in Standby
      if (ctx.inHand(C.GORZ) && !ctx.myMon.length && !ctx.myBack.length && s < 80) s = -1;
    } else if (a.kind === 'pos_change') {
      const m = ctx.myMon.find((x) => x.sequence === a.sequence);
      if (!m) s = -1;
      else if (m.position & 8) { // flip summon
        if (a.code === C.RYKO) s = ctx.oppMon.length + ctx.oppBack.length ? 96 : 62; // distrugge + mill
        else if (a.code === C.SPY) s = 96;
        else if (a.code === C.HAMSTER) s = 90;
        else if (a.code === C.GUARD) s = ctx.oppMon.length ? 92 : 50;
        else s = 78;
      } else if (m.position & 4) { // difesa scoperta -> attacco
        const atk = m.attack ?? atkOf(ctx.state, a.code);
        const oppBest = Math.max(0, ...ctx.oppMon.map((x) => battleStat(ctx, x)));
        s = atk >= 1500 && (atk > oppBest || !ctx.oppMon.length) ? 82 : -1;
      } else if (m.position & 1) { // attacco -> difesa: solo muri deboli (anti flip-flop)
        const atk = m.attack ?? atkOf(ctx.state, a.code);
        const def = m.defense ?? defOf(ctx.state, a.code);
        const oppBest = Math.max(0, ...ctx.oppMon.map((x) => battleStat(ctx, x)));
        s = atk <= 1200 && def >= 1800 && oppBest > atk ? 76 : -1;
      }
    } else if (a.kind === 'to_bp') {
      const attackers = ctx.myMon.filter((m) => m.position & 1);
      if (!attackers.length) s = -1;
      else if (!ctx.oppMon.length) s = 64;
      else {
        const oppBest = Math.max(...ctx.oppMon.map((m) => battleStat(ctx, m)));
        const canWin = attackers.some((m) => (m.attack ?? atkOf(ctx.state, m.code)) > oppBest) ||
          ctx.inHand(C.KALUT) || ctx.inHand(C.HONEST) || ctx.inHand(C.BOOK) ||
          attackers.some((m) => [C.EXPLODER, C.SPIRIT_REAPER, C.ARMOR_MASTER, C.CATASTOR].includes(m.code));
        const battleEffect = attackers.some((m) => /Gladiator Beast/.test(nameOf(ctx.state, m.code)) ||
          [C.SHURA, C.EMMERSBLADE, C.PYRAMID_TURTLE, C.MASKED_DRAGON, C.GRIZZLY, C.GOBLIN_ZOMBIE].includes(m.code));
        s = canWin || battleEffect ? 64 : 18;
      }
    } else if (a.kind === 'to_ep') s = 10;
    // --- aggiustamenti strategici ---
    if (s > 0 && lethalNow && !ctx.mp2) {
      // Letale sul campo: vai in battle, non sprecare risorse/pescate/set.
      if (a.kind === 'to_bp') s = 140;
      else if (a.kind === 'spell_set' || a.kind === 'monster_set') s = -1;
      else if (a.kind === 'activate' && [C.ALLURE, C.DESTINY_DRAW, C.SOLAR, C.CHARGE,
          C.ECALL, C.ROTA, C.FOOLISH, C.AVARICE].includes(a.code)) s = Math.min(s, 40);
      else if (a.kind === 'activate' && [C.HEAVY, C.MST, C.DUST, C.BOOK, C.ECON,
          C.SMASHING, C.FISSURE, C.TRAP_STUN].includes(a.code)) s += 24; // libera la strada
      else if ((a.kind === 'summon' || a.kind === 'special_summon') && !directLethal) s -= 18;
    }
    if (s > 0 && boardAhead && oppSetBack >= 2 && !hasBackrowAnswer) {
      // Già avanti con 2+ set avversarie: non overextendere altri boss.
      if (a.kind === 'special_summon' && (BOSSES.has(a.code) || isSynchro(ctx.state, a.code) || isFusion(ctx.state, a.code))) s -= 34;
      if (a.kind === 'summon' && BOSSES.has(a.code)) s -= 26;
    }
    if (s > 0 && a.kind === 'spell_set') {
      // Disciplina backrow: max ~3 set, la terza solo se è una risposta chiave.
      if (ctx.myBack.length >= 3) s = -1;
      else if (ctx.myBack.length >= 2 && ![C.SOLEMN, C.MIRROR, C.TORRENTIAL, C.STARLIGHT].includes(a.code)) s -= 30;
      if (ctx.oppHandCount >= 5 && ctx.myBack.length >= 2) s -= 18; // rischio Heavy Storm
    }
    if (s > 0 && a.kind === 'summon' && oppSetBack >= 1 && !hasBackrowAnswer && summonOptions.length > 1) {
      // Bait: con set avversarie, evoca prima il mostro sacrificabile
      // (1500-1900) e tieni il pezzo chiave per dopo la risposta.
      const atk = atkOf(ctx.state, a.code);
      if (BOSSES.has(a.code) || keepValue(ctx, a.code) >= 205) s -= 16;
      else if (atk >= 1500 && atk <= 1950) s += 10;
    }
    if (s > 0 && a.kind === 'activate' && ctx.mp2 &&
        [C.ALLURE, C.DESTINY_DRAW, C.SOLAR, C.CHARGE, C.ECALL, C.ROTA].includes(a.code)) {
      s += 6; // in MP2 le pescate/cerche non espongono a risposte in battle
    }
    if (s > 0) candidates.push({ a, s });
  }
  candidates.sort((x, y) => y.s - x.s);
  const best = candidates[0];
  if (!best) {
    const ep = acts.find((a) => a.kind === 'to_ep') || acts.find((a) => a.kind === 'to_bp');
    return { actionId: (ep || acts[0]).id };
  }
  if (best.a.kind === 'activate') memCount(ctx, best.a.code);
  if (best.a.kind === 'summon' || best.a.kind === 'special_summon') {
    mem.lastSummon[ctx.me] = { turn: ctx.state.turn, code: best.a.code,
      level: levelOf(ctx.state, best.a.code) };
  }
  return { actionId: best.a.id };
}

// ---------- battle cmd ----------
function chooseBattle(ctx) {
  const acts = ctx.pending.actions || [];
  // boost/quick-play prima di dichiarare attacco (Book su boss, E-Con furto,
  // Limiter letale): Kalut/Honest/Shrink si tengono per il damage step.
  for (const a of acts.filter((x) => x.kind === 'chain')) {
    if ([C.BOOK, C.ECON, C.LIMITER].includes(a.code) && battleBoostWorth(ctx, a.code)) {
      return { actionId: a.id };
    }
    if ([C.ICARUS, C.GEMINI_SPARK, C.HERO_BLAST].includes(a.code) && chainScore(ctx, a.code) > 0) {
      return { actionId: a.id };
    }
  }
  const attacks = acts.filter((a) => a.kind === 'attack').map((a) => {
    const m = ctx.myMon.find((x) => x.sequence === a.sequence);
    return { a, m, atk: m?.attack ?? atkOf(ctx.state, a.code) };
  });
  const declare = (entry) => {
    mem.lastAttack[ctx.me] = { turn: ctx.state.turn, code: entry.a.code,
      sequence: entry.a.sequence, atk: entry.atk };
    return { actionId: entry.a.id };
  };
  if (attacks.length && !ctx.oppMon.length) {
    // diretto: il più piccolo che è letale, altrimenti crescente (bait Gorz)
    const sorted = [...attacks].sort((x, y) => x.atk - y.atk);
    const lethal = sorted.find((e) => e.atk >= ctx.oppLp);
    return declare(lethal || sorted[0]);
  }
  if (attacks.length && ctx.oppMon.length) {
    const oppStats = ctx.oppMon.map((m) => battleStat(ctx, m));
    const oppWeakest = Math.min(...oppStats);
    const oppBest = Math.max(...oppStats);
    const hasBoost = (ctx.inHand(C.KALUT) && attacks.some((e) => /Blackwing/.test(nameOf(ctx.state, e.a.code)))) ||
      (ctx.inHand(C.HONEST) && attacks.some((e) => attrOf(ctx.state, e.a.code) === 16)) ||
      ctx.inHand(C.SHRINK) || ctx.inHand(C.ECON) || ctx.inHand(C.BOOK) ||
      ctx.myBack.some((s) => [C.BOOK, C.ECON, C.SHRINK, C.LIMITER].includes(s.code));
    const special = (e) => [C.EXPLODER, C.SPIRIT_REAPER, C.ARMOR_MASTER, C.CATASTOR,
      C.EHREN, C.ASSAILANT].includes(e.a.code);
    const battleEffect = (e) => /Gladiator Beast/.test(nameOf(ctx.state, e.a.code)) ||
      [C.SHURA, C.EMMERSBLADE, C.PYRAMID_TURTLE, C.MASKED_DRAGON, C.GRIZZLY].includes(e.a.code);
    // attaccanti che vincono almeno uno scontro: prima effetti battle,
    // poi il più debole sufficiente (conserva i grossi per i grossi)
    const winners = attacks.filter((e) => e.atk > oppWeakest || special(e));
    if (winners.length) {
      winners.sort((x, y) => (battleEffect(y) - battleEffect(x)) || (x.atk - y.atk));
      return declare(winners[0]);
    }
    // nessuno vince: attacca solo con boost in mano che ribalta, o trade
    // pari favorevole, o letale dopo rimozione del muro
    if (hasBoost) {
      const boosted = attacks.filter((e) => e.atk + 1400 > oppWeakest || e.atk * 2 > oppWeakest);
      if (boosted.length) {
        boosted.sort((x, y) => x.atk - y.atk);
        return declare(boosted[0]);
      }
    }
    const equalTrade = attacks.filter((e) => e.atk === oppBest && !BOSSES.has(e.a.code) && oppBest >= 2000);
    if (equalTrade.length && !ctx.lowLp) return declare(equalTrade[0]);
    const facedownOnly = ctx.oppMon.every((m) => m.position & 8);
    if (facedownOnly) {
      const scout = [...attacks].sort((x, y) => x.atk - y.atk)
        .find((e) => e.atk >= 1700 || battleEffect(e));
      if (scout) return declare(scout);
    }
  }
  const next = acts.find((a) => a.kind === 'to_m2') || acts.find((a) => a.kind === 'to_ep');
  return { actionId: (next || acts[0]).id };
}

// ---------- effectyn / yesno / option / position / place / unselect ----------
function chooseEffectYn(ctx) {
  const acts = ctx.pending.actions || [];
  const yes = acts.find((a) => a.kind === 'yes');
  const no = acts.find((a) => a.kind === 'no');
  const code = ctx.pending.code;
  const oppCards = ctx.oppMon.length + ctx.oppBack.length;
  const myCards = ctx.myMon.length + ctx.myBack.length;
  let want = true;
  switch (code) {
    case C.BLACK_ROSE:
      want = oppCards > ctx.myMon.length || Math.max(0, ...ctx.oppMon.map((m) => threatOf(ctx, m.code, m))) >= 2600;
      break;
    case C.JD:
      want = ctx.lp > 1500 && (oppCards >= 2 && oppCards > myCards - 1);
      break;
    case C.CELESTIA: want = oppCards >= 1; break;
    case C.MOBIUS: want = ctx.oppBack.length >= 1; break;
    case C.GORZ: case C.FADER: want = true; break;
    case C.TRAGOEDIA: want = ctx.lp <= 4000 || ctx.oppAtkTotal >= 2000; break;
    case C.KREBONS: want = ctx.lp > 1600; break; // paga 800, nega attacco
    case C.THUNDER_KING: // tributa sé stesso per negare evocazione speciale
      want = ctx.oppMon.some((m) => (m.attack ?? atkOf(ctx.state, m.code) ?? 0) >= 2000 || BOSSES.has(m.code));
      break;
    case C.DD_WARRIOR:
      want = ctx.oppMon.some((m) => (m.attack ?? atkOf(ctx.state, m.code) ?? 0) >= 1800);
      break;
    case C.TREEBORN: case C.OCEAN: case C.WYVERN: case C.SURVIVOR: case C.SCOUT_PLANE:
    case C.GAROTH: case C.WULF: case C.DANDYLION: case C.SANGAN: case C.GOBLIN_ZOMBIE:
    case C.DUPE_FROG: case C.POISON_FROG: case C.PYRAMID_TURTLE: case C.MASKED_DRAGON:
    case C.GRIZZLY: case C.SHURA: case C.EMMERSBLADE: case C.SPY: case C.HAMSTER:
    case C.GUARD: case C.RYKO: case C.DIVA: case C.STRATOS: case C.GEARFRAME:
    case C.GREEN_GADGET: case C.RED_GADGET: case C.YELLOW_GADGET: case C.SWAP_FROG:
    case C.DES_FROG: case C.FLIPFLOP_FROG: case C.DARIUS: case C.EQUESTE:
    case C.BESTIARI: case C.MURMILLO: case C.SECUTOR: case C.SAMNITE: case C.BLIZZARD:
    case C.ARMAGEDDON: case C.DEBRIS: case C.EXPLODER: case C.SPIRIT_REAPER:
    case C.AIRBELLUM: case C.EHREN: case C.CATASTOR: case C.ASSAILANT:
    case C.GARSEM: case C.RAGIGURA: case C.FORTRESS: case C.PEACEKEEPER:
    case C.CARD_TROOPER: case C.SCRAP_RECYCLER: case C.LADD:
      want = true; break;
    default:
      // tag-out GB a fine battle e trigger generici: sì. Mill LS a deck basso: no.
      if (/Gladiator Beast/.test(nameOf(ctx.state, code))) want = true;
      else if (/Lightsworn/.test(nameOf(ctx.state, code)) && (ctx.mine.deckCount ?? 99) <= 4) want = false;
      else want = true;
  }
  return { actionId: (want ? yes : no)?.id ?? acts[0].id };
}
function chooseOption(ctx) {
  const acts = ctx.pending.actions || [];
  const code = ctx.pending.code;
  const label = (a) => (a.label || '').toLowerCase();
  // Stratos: cerca HERO, distrugge backrow solo se 2+ o continua chiave
  if (code === C.STRATOS) {
    const destroy = acts.find((a) => /destroy|distrugg/.test(label(a)));
    const search = acts.find((a) => /add|search|aggiungi|cerca/.test(label(a)));
    if (destroy && (ctx.oppBack.length >= 2 || ctx.oppBack.some((s) => KEY_FACEUP.has(s.code)))) {
      return { actionId: destroy.id };
    }
    if (search) return { actionId: search.id };
  }
  if (code === C.GEARFRAME || code === C.PEACEKEEPER) {
    const search = acts.find((a) => /add|search|aggiungi|cerca/.test(label(a)));
    if (search) return { actionId: search.id };
  }
  const prefer = [/special summon|evoca specialmente/, /add|search|aggiungi|cerca/,
    /destroy|distrugg/, /draw|pesca/, /return|rimanda|restituisci/, /banish|bandisci/];
  for (const re of prefer) {
    const hit = acts.find((a) => re.test(label(a)));
    if (hit) return { actionId: hit.id };
  }
  return { actionId: acts[0].id };
}
function choosePosition(ctx) {
  const acts = ctx.pending.actions || [];
  const code = ctx.pending.code;
  const atk = atkOf(ctx.state, code), def = defOf(ctx.state, code);
  const oppBest = Math.max(0, ...ctx.oppMon.map((m) => battleStat(ctx, m)));
  const defenseFirst = new Set([C.DUPE_FROG, C.SUBSTITOAD, C.TREEBORN, C.FADER,
    C.TRAGOEDIA, C.HOPLOMUS, C.AURKUS, C.SPY, C.HAMSTER, C.GUARD, C.PRIESTESS,
    C.DIVA, C.PLAGUE, C.TOTEM, C.LONEFIRE, C.COPY_PLANT, C.DANDYLION, C.HONEST]);
  let want;
  if (defenseFirst.has(code)) want = 4;
  else if (FLIP_SET.has(code)) want = 8;
  else if (atk >= 1500 && atk >= def) want = 1;
  else if (def >= 1800 && atk < oppBest) want = 4;
  else if (ctx.lowLp && def >= 1500 && atk < oppBest) want = 4;
  else if (!ctx.oppMon.length && atk >= 800) want = 1; // danni diretti
  else want = atk >= def ? 1 : 4;
  const pick = acts.find((a) => a.position === want) ||
    acts.find((a) => a.position === 4) || acts.find((a) => a.position === 1) || acts[0];
  return { actionId: pick.id };
}
function choosePlace(ctx) {
  const acts = ctx.pending.actions || [];
  const order = [2, 1, 3, 0, 4, 5];
  const isDis = ctx.pending.kind === 'select_disfield';
  const sorted = [...acts].sort((a, b) => {
    const pa = isDis ? (a.player !== ctx.me ? 0 : 1) : (a.player === ctx.me ? 0 : 1);
    const pb = isDis ? (b.player !== ctx.me ? 0 : 1) : (b.player === ctx.me ? 0 : 1);
    return (pa - pb) || (order.indexOf(a.sequence) - order.indexOf(b.sequence));
  });
  return { actionId: sorted[0].id };
}
function chooseUnselect(ctx) {
  const acts = ctx.pending.actions || [];
  const finish = acts.find((a) => a.kind === 'finish');
  const cancel = acts.find((a) => a.kind === 'cancel');
  const selects = acts.filter((a) => a.kind === 'select');
  const selected = acts.filter((a) => a.kind === 'unselect');
  // Bersagli avversari "fino a N" (Gyzarus/Celestia/...): continua finché
  // ci sono bersagli avversari, poi conferma.
  const resolving = ctx.lastChain?.code ?? ctx.pending.code;
  const targetEffects = new Set([C.GYZARUS, C.CELESTIA, C.SILVERWIND, C.HYUNLEI, C.SABER_SLASH]);
  if (targetEffects.has(resolving)) {
    if (selects.length && selected.length < 2) {
      const sorted = [...selects].sort((a, b) => threatOf(ctx, b.code) - threatOf(ctx, a.code));
      return { actionId: sorted[0].id };
    }
    if (finish) return { actionId: finish.id };
  }
  // Materiali Synchro/Fusione: se la selezione è già valida, conferma subito
  // (aggiungere materiali perde solo carte).
  if (finish && (ctx.pending.selectedCount > 0 || selected.length > 0)) {
    return { actionId: finish.id };
  }
  if (selects.length) {
    // Se conosco il livello target (evocazione dichiarata dal bot), cerca il
    // sottoinsieme esatto a costo minore e seleziona il suo primo materiale.
    const last = mem.lastSummon[ctx.me];
    const targetLevel = last && last.turn === ctx.state.turn ? last.level : 0;
    const optOf = (a) => ({ code: a.code, controller: ctx.me, location: 4, sequence: a.sequence });
    let pool = selects;
    if (targetLevel > 0 && isSynchro(ctx.state, last.code)) {
      const selectedLevel = selected.reduce((s, a) => s + levelOf(ctx.state, a.code), 0);
      const selectedTuner = selected.some((a) => isTuner(ctx.state, a.code));
      const cand = selects.slice(0, 14);
      let best = null;
      for (let mask = 1; mask < (1 << cand.length); mask++) {
        const sel = cand.filter((_, i) => mask & (1 << i));
        const lvl = selectedLevel + sel.reduce((s, a) => s + levelOf(ctx.state, a.code), 0);
        if (lvl !== targetLevel) continue;
        const tuners = (selectedTuner ? 1 : 0) + sel.filter((a) => isTuner(ctx.state, a.code)).length;
        if (tuners !== 1) continue;
        const cost = sel.reduce((s, a) => s + materialCost(ctx, optOf(a)), 0);
        if (!best || cost < best.cost) best = { cost, sel };
      }
      if (best) pool = best.sel;
    }
    const sorted = [...pool].sort((a, b) => materialCost(ctx, optOf(a)) - materialCost(ctx, optOf(b)));
    return { actionId: sorted[0].id };
  }
  if (finish) return { actionId: finish.id };
  if (cancel) return { actionId: cancel.id };
  return { actionId: acts[0].id };
}

export function botChoose(pending, state) {
  const ctx = buildCtx(pending, state);
  memTick(ctx);
  const acts = pending.actions || [];
  if (pending.multi) return chooseMulti(ctx);
  switch (pending.kind) {
    case 'select_idlecmd': return chooseIdle(ctx);
    case 'select_battlecmd': return chooseBattle(ctx);
    case 'select_chain': return chooseChain(ctx);
    case 'select_effectyn': case 'select_yesno': return chooseEffectYn(ctx);
    case 'select_option': return chooseOption(ctx);
    case 'select_position': return choosePosition(ctx);
    case 'select_place': case 'select_disfield': return choosePlace(ctx);
    case 'select_unselect_card': return chooseUnselect(ctx);
    case 'announce_card': {
      const priority = [C.JD, C.DAD, C.REDMD, C.FORTRESS, C.FAULTROLL, C.HONEST,
        C.KALUT, C.GORZ, C.SOLEMN, C.MIRROR, C.HEAVY, C.COLD_WAVE, C.WHIRLWIND,
        C.NECROVALLEY, C.MACRO, C.SUBSTITOAD, C.MASS_DRIVER, C.STRATOS, C.SHURA, C.CAIUS];
      const sorted = [...acts].sort((a, b) =>
        (priority.indexOf(a.code) === -1 ? 99 : priority.indexOf(a.code)) -
        (priority.indexOf(b.code) === -1 ? 99 : priority.indexOf(b.code)));
      return { actionId: sorted[0].id };
    }
    case 'announce_number': {
      // Card Trooper mill: 3 se serve cimitero, altrimenti il massimo sensato
      const sorted = [...acts].sort((a, b) => (b.label || '').localeCompare(a.label || ''));
      return { actionId: sorted[0].id };
    }
    default:
      // announce_race/attrib, sort_card, rps: unica azione offerta dal wrapper
      return { actionId: acts[0]?.id };
  }
}


// Sideboard bot sensata: porta dentro le risposte giuste per l'archetipo
// avversario e toglie le carte main meno utili (mai i pezzi core).
export function botSideboard(deck, oppName = '', cardInfo = {}) {
  if (!deck?.side?.length) return deck;
  const opp = String(oppName).toLowerCase();
  const want = [];
  const add = (codes, n = 3) => codes.forEach((c) => want.push(c));
  if (/lightsworn|twilight|hero/.test(opp)) add([C.LIGHT_MIRROR, C.DD_CROW, C.SOUL_RELEASE]);
  if (/vayu|blackwing|quickdraw|zombie|tele|dad|frog|monarch/.test(opp)) add([C.DD_CROW, C.SOUL_RELEASE]);
  if (/gladiator|gravekeeper|macro|hero|blackwing/.test(opp)) add([C.DUST, C.TRAP_STUN, C.NOBLEMAN]);
  if (/monarch/.test(opp)) add([C.PULLING_RUG, C.NOBLEMAN]);
  if (/frog|gladiator|gravekeeper/.test(opp)) add([C.NOBLEMAN]);
  add([C.DUST, C.TRAP_STUN, C.DD_CROW]); // generiche sempre sensate
  const main = [...deck.main], side = [...deck.side];
  const ctxLike = { state: { cardInfo }, handCodes: main, fieldCodes: [], graveCodes: [],
    darkGrave: 0, lightswornNames: 0, myMon: [], inHand: () => false, onField: () => false, inGrave: () => false };
  let swaps = 0;
  for (const code of want) {
    if (swaps >= 5) break;
    const si = side.indexOf(code);
    if (si < 0) continue;
    // carta main da togliere: valore di tenuta minore, non boss/core, non già in side in 3x
    let outIdx = -1, outVal = Infinity;
    main.forEach((c, i) => {
      if (BOSSES.has(c) || c === code) return;
      const v = keepValue(ctxLike, c);
      if (v < outVal) { outVal = v; outIdx = i; }
    });
    if (outIdx < 0) break;
    [main[outIdx], side[si]] = [side[si], main[outIdx]];
    swaps++;
  }
  return { ...deck, main, side };
}
