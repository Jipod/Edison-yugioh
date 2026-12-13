// Simulatore Edison — UI campo stile duello digitale moderno (nostra
// implementazione, nessun asset Konami) sopra motore EDOPro ocgcore-wasm.
// Interazioni: drag & drop dalla mano, menu contestuale sulla carta,
// selezioni toccando le carte evidenziate, animazioni mosse bot/giocatore.
import * as ocg from '../vendor/ocgcore-wasm/index.js';
import { createEdisonDuel, validateDeck } from '../src/edison-engine.js';
import { botSideboard } from '../src/bot.js';
import { decideChainPrompt } from '../src/chain-mode.js';

const $ = (id) => document.getElementById(id);
const LOC = { DECK: 1, HAND: 2, MZONE: 4, SZONE: 8, GRAVE: 16, REMOVED: 32, EXTRA: 64 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function setVh() { document.documentElement.style.setProperty('--vh', (window.innerHeight / 100) + 'px'); }
setVh(); addEventListener('resize', setVh); addEventListener('orientationchange', () => setTimeout(setVh, 60));

/* ---------------- caricamento dati (anche spezzati in più file) ---------------- */
async function fetchJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(r.status + ' ' + url);
  return r.json();
}
async function loadMerged(base) {
  // base.json completo, oppure base-1.json, base-2.json, ... da unire
  try {
    const whole = await fetchJson(`../data/${base}.json`);
    if (whole && Object.keys(whole).length > 300) return whole;
    let merged = { ...whole };
    for (let i = 1; i <= 12; i++) {
      try { Object.assign(merged, await fetchJson(`../data/${base}-${i}.json`)); }
      catch { break; }
    }
    return merged;
  } catch {
    let merged = {};
    for (let i = 1; i <= 12; i++) {
      try { Object.assign(merged, await fetchJson(`../data/${base}-${i}.json`)); }
      catch { break; }
    }
    if (!Object.keys(merged).length) throw new Error('dati mancanti: ' + base);
    return merged;
  }
}

let cards, scripts, presets, banlist;
try {
  [cards, scripts, presets, banlist] = await Promise.all([
    loadMerged('cards'), loadMerged('scripts'),
    fetchJson('../data/decks.json'), fetchJson('../data/banlist-2010-03.json'),
  ]);
} catch (e) {
  $('loadingText').textContent = 'Errore caricamento dati: ' + e.message;
  throw e;
}
if (!Array.isArray(presets)) presets = Object.values(presets);
const cardName = (code) => cards[code]?.name ?? ('#' + code);
const imgOf = (code) => (window.EDISON_IMAGES || {})[String(code)] || null;

function savedDecks() {
  try {
    const d = JSON.parse(localStorage.getItem('edison-decks-v1') || '[]');
    return Array.isArray(d) ? d.filter((x) => x && Array.isArray(x.main)) : [];
  } catch { return []; }
}

/* ---------------- stato app ---------------- */
let duel = null, human = 0, bot = 1;
let myDeckDef = null, botDeckDef = null;      // {name, main, extra, side}
let match = { bo3: false, wins: [0, 0], game: 1 }; // wins indicizzate [human, bot]
let selection = new Set(), busy = false, paused = false, skipFx = false;
let speed = 1; const SPEEDS = [0.6, 1, 1.8]; let speedIdx = 1;
let dispLp = [8000, 8000], lastRects = new Map(), gameOverShown = false;
let chainMode = localStorage.getItem('edison-chain-mode') || 'auto';
if (!['on', 'auto', 'off'].includes(chainMode)) chainMode = 'auto';
const chainSeen = new Set();
const fxMs = (ms) => Math.max(30, ms / speed);

function state() { return duel.state(human); }
function isHumanPending() { return duel?.pending && duel.pending.player === human && !duel.ended; }

/* ---------------- elementi carta ---------------- */
function cardInner(code, opts = {}) {
  const info = cards[code];
  const img = code ? imgOf(code) : null;
  if (img) return `<img src="${img}" alt="${esc(cardName(code))}" draggable="false">`;
  if (!code) return '';
  return `<div class="fallback"><b>${esc(cardName(code))}</b>${info && (info.type & 1) ? `Lv${info.level} ${info.attack}/${info.defense}` : ''}<br>${esc((info?.desc || '').slice(0, 90))}</div>`;
}
function statsHtml(c) {
  const info = cards[c.code];
  if (!info || !(info.type & 1) || (c.position & 10)) return '';
  const atk = c.attack ?? info.attack, def = c.defense ?? info.defense;
  const cls = (v, base) => v > base ? 'up' : v < base ? 'down' : '';
  return `<div class="stats">★${c.level || info.level} <span class="${cls(atk, info.attack)}">${atk}</span>/<span class="${cls(def, info.defense)}">${def}</span></div>`;
}
function fieldCardEl(c, controller, location, sequence) {
  if (!c) return null;
  const d = document.createElement('div');
  const facedown = (c.position & 10) !== 0;
  // Orientamento Yu-Gi-Oh!: ruota solo un MOSTRO in difesa (scoperta o coperta).
  // Magie/Trappole posizionate restano verticali anche se il core le marca
  // FACEDOWN_DEFENSE (8); idem pile cimitero/extra.
  const isDefenseMonster = location === LOC.MZONE && (c.position & 12) !== 0;
  d.className = 'card' + (isDefenseMonster ? ' defense' : '') + (facedown ? ' facedown' : '');
  d.dataset.key = `p${controller}-l${location}-s${sequence}`;
  d.dataset.controller = controller; d.dataset.location = location; d.dataset.sequence = sequence;
  if (c.code) d.dataset.code = c.code;
  if (!facedown && c.code) d.innerHTML = cardInner(c.code) + statsHtml(c);
  else if (facedown && controller === human && c.code) {
    d.innerHTML = `<div class="stats" style="font-size:.58rem">${esc(cardName(c.code))}</div>`;
  }
  d.addEventListener('click', (e) => { e.stopPropagation(); onCardTap(controller, location, sequence, c.code, d); });
  return d;
}

/* ---------------- rendering campo ---------------- */
function zoneEl(cls, label, key) {
  const z = document.createElement('div');
  z.className = 'zone ' + cls; z.dataset.key = key;
  if (label) z.innerHTML = `<div class="zlabel">${label}</div>`;
  return z;
}
function render() {
  if (!duel) return;
  const st = state();
  const me = st.players[human], opp = st.players[bot];
  $('myName').textContent = myDeckDef?.name || 'Tu';
  $('oppName').textContent = 'Bot · ' + (botDeckDef?.name || '');
  tweenLp(human, st.lp[human]); tweenLp(bot, st.lp[bot]);
  $('turnLabel').textContent = duel.ended ? 'Duello finito' :
    `Turno ${st.turn} · ${st.turnPlayer === human ? 'tuo' : 'avversario'}`;
  $('phaseLabel').textContent = st.phaseName || '';
  const chain = st.chain || [];
  $('chainPill').hidden = !chain.length;
  if (chain.length) $('chainPill').textContent =
    `Catena ${chain.length}: ${chain.map((c) => c.name).join(' → ')}`;
  $('matchScore').textContent = match.bo3 ? `Match ${match.wins[0]}–${match.wins[1]} · Game ${match.game}` : '';

  // mano avversaria (dorsi a ventaglio)
  const oh = $('oppHand'); oh.innerHTML = '';
  opp.hand.forEach((_, i) => {
    const b = document.createElement('div'); b.className = 'back';
    const mid = (opp.hand.length - 1) / 2;
    const spacing = Math.min(30, 190 / Math.max(1, opp.hand.length));
    b.style.left = `calc(50% + ${(i - mid) * spacing}px)`;
    b.style.transform = `translateX(-50%) rotate(${(i - mid) * 5}deg) translateY(${Math.abs(i - mid) * 3}px)`;
    b.style.zIndex = 10 + i;
    oh.appendChild(b);
  });

  // campo
  const field = $('field'); field.innerHTML = '';
  const addZone = (cls, label, key, card, controller, location, sequence, count) => {
    const z = zoneEl(cls, label, key);
    if (count != null) z.innerHTML += `<div class="zcount">${count}</div>`;
    if (card) z.appendChild(fieldCardEl(card, controller, location, sequence));
    z.addEventListener('click', () => onZoneTap(controller, location, sequence, z));
    field.appendChild(z); return z;
  };
  const pile = (z) => { const p = document.createElement('div'); p.className = 'pile'; z.appendChild(p); };
  // riga magie/trappole avversario: [terreno, 5 zone, deck]
  addZone('fieldzone', 'Terreno', `p${bot}-l8-s5`, opp.spells[5], bot, LOC.SZONE, 5);
  for (let i = 0; i < 5; i++) addZone('szone', '', `p${bot}-l8-s${i}`, opp.spells[i], bot, LOC.SZONE, i);
  pile(addZone('sidezone', 'Deck', `p${bot}-l1`, null, bot, LOC.DECK, 0, opp.deckCount));
  // riga mostri avversario: [extra, 5 zone, cimitero]
  pile(addZone('sidezone', 'Extra', `p${bot}-l64`, null, bot, LOC.EXTRA, 0, opp.extraCount));
  for (let i = 0; i < 5; i++) addZone('mzone', '', `p${bot}-l4-s${i}`, opp.monsters[i], bot, LOC.MZONE, i);
  addZone('sidezone', 'Cimitero', `p${bot}-l16`, opp.grave[opp.grave.length - 1] || null, bot, LOC.GRAVE, Math.max(0, opp.grave.length - 1), opp.grave.length);
  // riga mostri miei
  pile(addZone('sidezone', 'Extra', `p${human}-l64`, null, human, LOC.EXTRA, 0, me.extraCount));
  for (let i = 0; i < 5; i++) addZone('mzone', '', `p${human}-l4-s${i}`, me.monsters[i], human, LOC.MZONE, i);
  addZone('sidezone', 'Cimitero', `p${human}-l16`, me.grave[me.grave.length - 1] || null, human, LOC.GRAVE, Math.max(0, me.grave.length - 1), me.grave.length);
  // riga magie/trappole mie
  addZone('fieldzone', 'Terreno', `p${human}-l8-s5`, me.spells[5], human, LOC.SZONE, 5);
  for (let i = 0; i < 5; i++) addZone('szone', '', `p${human}-l8-s${i}`, me.spells[i], human, LOC.SZONE, i);
  pile(addZone('sidezone', 'Deck', `p${human}-l1`, null, human, LOC.DECK, 0, me.deckCount));

  renderHand(st);
  renderPrompt(st);
  markActionable(st);
}
function renderHand(st) {
  const me = st.players[human];
  const hand = $('myHand'); hand.innerHTML = '';
  const n = me.hand.length, mid = (n - 1) / 2;
  const handW = hand.clientWidth || Math.min(innerWidth * 0.76, 760);
  const cardW = Math.max(54, Math.min(innerHeight * 0.118, handW / Math.max(1, Math.min(n, 6)) * 1.25));
  const spacing = n <= 1 ? 0 : Math.min(cardW * 0.66, (handW - cardW) / (n - 1));
  me.hand.forEach((c, i) => {
    const d = document.createElement('div');
    d.className = 'hand-card';
    d.dataset.key = `p${human}-l2-s${i}`;
    d.dataset.controller = human; d.dataset.location = LOC.HAND; d.dataset.sequence = i;
    if (c.code) d.dataset.code = c.code;
    d.innerHTML = cardInner(c.code);
    d.style.width = cardW + 'px';
    d.style.left = `calc(50% + ${(i - mid) * spacing}px)`;
    d.style.transform = `translateX(-50%) rotate(${(i - mid) * 4.5}deg) translateY(${Math.abs(i - mid) * 4}px)`;
    d.style.zIndex = 10 + i;
    attachHandPointer(d, i, c.code);
    hand.appendChild(d);
  });
}
function tweenLp(player, target) {
  const el = player === human ? $('myLp') : $('oppLp');
  const fill = player === human ? $('myLpFill') : $('oppLpFill');
  const from = dispLp[player];
  fill.style.width = Math.max(0, Math.min(100, target / 80)) + '%';
  fill.classList.toggle('low', target <= 2000);
  if (from === target) { el.textContent = target; return; }
  const t0 = performance.now(), dur = fxMs(650);
  const tick = (t) => {
    const k = Math.min(1, (t - t0) / dur);
    dispLp[player] = Math.round(from + (target - from) * k);
    el.textContent = dispLp[player];
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* ---------------- prompt, azioni evidenziate ---------------- */
const PHASE_ACTIONS = { to_bp: 'Battle Phase ▶', to_m2: 'Main Phase 2 ▶', to_ep: 'Fine turno ⏭' };
function renderPrompt(st) {
  const bar = $('promptBar'), txt = $('promptText'), btns = $('promptBtns');
  const phaseBtn = $('phaseBtn');
  btns.innerHTML = ''; phaseBtn.hidden = true;
  $('selectBar').hidden = true;
  if (duel.ended) { bar.hidden = true; return; }
  const p = duel.pending;
  if (!p) { bar.hidden = true; return; }
  if (p.player !== human) {
    bar.hidden = false; bar.className = '';
    txt.textContent = '🤖 L’avversario sta giocando…';
    return;
  }
  bar.className = p.kind === 'select_chain' ? 'chain' : '';
  const phaseAct = p.actions.find((a) => PHASE_ACTIONS[a.kind]);
  if (phaseAct) {
    phaseBtn.hidden = false;
    phaseBtn.textContent = PHASE_ACTIONS[phaseAct.kind];
    phaseBtn.className = 'phase-btn' + (phaseAct.kind === 'to_ep' ? ' end' : '');
    phaseBtn.onclick = () => doRespond({ actionId: phaseAct.id });
  }
  if (p.multi) {
    bar.hidden = true;
    const sb = $('selectBar'); sb.hidden = false;
    const sum = [...selection].reduce((s, i) => s + (p.multi.options[i]?.amount || 0), 0);
    $('selectText').textContent = `${p.prompt || 'Seleziona'} (${selection.size}/${p.multi.min}–${p.multi.max}` +
      (p.multi.kind === 'select_sum' ? `, somma ${sum}/${p.multi.amount}` : '') + ')';
    const ok = selection.size >= p.multi.min && selection.size <= p.multi.max &&
      (p.multi.kind !== 'select_sum' || sum >= p.multi.amount);
    $('selectConfirm').disabled = !ok;
    $('selectConfirm').onclick = () => { closeSheet(); doRespond({ selection: [...selection] }); };
    $('selectCancel').hidden = !p.multi.canCancel;
    $('selectCancel').onclick = () => { closeSheet(); doRespond({ cancel: true }); };
    return;
  }
  if (p.kind === 'select_unselect_card') {
    bar.hidden = true;
    const sb = $('selectBar'); sb.hidden = false;
    $('selectText').textContent = `${p.prompt || 'Seleziona materiali'} (${p.selectedCount || 0} scelti)`;
    const fin = p.actions.find((a) => a.kind === 'finish' || a.kind === 'cancel');
    $('selectConfirm').disabled = !fin;
    $('selectConfirm').textContent = fin?.kind === 'cancel' ? 'Annulla' : 'Conferma';
    $('selectConfirm').onclick = () => fin && doRespond({ actionId: fin.id });
    $('selectCancel').hidden = true;
    return;
  }
  $('selectConfirm').textContent = 'Conferma';
  bar.hidden = false;
  const hints = {
    select_idlecmd: 'Tocca o trascina una carta per giocarla',
    select_battlecmd: 'Tocca un mostro per attaccare',
    select_chain: '⚡ Vuoi rispondere in catena? Tocca una carta evidenziata',
    select_place: 'Tocca la zona evidenziata',
    select_disfield: 'Tocca la zona da disabilitare',
  };
  txt.textContent = hints[p.kind] || p.prompt || 'Tocca a te';
  if (p.kind === 'select_chain') {
    const pass = p.actions.find((a) => a.kind === 'pass');
    if (pass) {
      const b = document.createElement('button');
      b.className = 'big-btn'; b.textContent = 'Non rispondere';
      b.onclick = () => doRespond({ actionId: pass.id });
      btns.appendChild(b);
    }
  }
}
function actionableMap() {
  // chiave p{c}-l{loc}-s{seq} -> azioni legali su quella carta/zona
  const map = new Map();
  const p = duel?.pending;
  if (!p || p.player !== human) return map;
  const add = (key, a) => { if (!map.has(key)) map.set(key, []); map.get(key).push(a); };
  for (const a of p.actions) {
    if (a.code != null && a.location != null) add(`p${a.controller ?? human}-l${a.location}-s${a.sequence}`, a);
    else if (a.kind === 'place') add(`p${a.player}-l${a.location}-s${a.sequence}`, a);
  }
  return map;
}
function selectableOptions() {
  const p = duel?.pending;
  if (!p || p.player !== human || !p.multi) return [];
  return p.multi.options;
}
function markActionable(st) {
  const map = actionableMap();
  const opts = selectableOptions();
  document.querySelectorAll('[data-key]').forEach((el) => {
    const key = el.dataset.key;
    const acts = map.get(key);
    if (acts?.length) {
      if (acts[0].kind === 'place') el.classList.add('highlight');
      else el.classList.add('actionable');
    }
    const opt = opts.find((o) => `p${o.controller}-l${o.location}-s${o.sequence}` === key);
    if (opt) {
      el.classList.add('selectable');
      if (selection.has(opt.index)) el.classList.add('selected');
    }
  });
  // Extra Deck evocabile: alone sulla pila extra
  const extraActs = [...map.entries()].filter(([k]) => k.includes('-l64-'));
  if (extraActs.length) {
    document.querySelector(`[data-key="p${human}-l64"]`)?.classList.add('highlight');
  }
}

/* ---------------- interazioni carte/zone ---------------- */
function onCardTap(controller, location, sequence, code, el) {
  if (busy || !duel || duel.ended) return;
  const p = duel.pending;
  if (p && p.player === human && p.multi) {
    const opt = p.multi.options.find((o) =>
      o.controller === controller && o.location === location && o.sequence === sequence);
    if (opt) { toggleSelection(opt.index); return; }
  }
  const acts = actionableMap().get(`p${controller}-l${location}-s${sequence}`) || [];
  if (acts.length && p?.player === human) { openCtxMenu(el, code, acts); return; }
  if (location === LOC.GRAVE || location === LOC.REMOVED) { openPileSheet(controller, 'grave'); return; }
  if (code) openZoom(code);
}
function onZoneTap(controller, location, sequence, el) {
  if (busy || !duel) return;
  const p = duel.pending;
  if (p && p.player === human) {
    const acts = actionableMap().get(`p${controller}-l${location}-s${sequence}`) || [];
    const place = acts.find((a) => a.kind === 'place');
    if (place) { doRespond({ actionId: place.id }); return; }
    if (location === LOC.EXTRA && controller === human) {
      const summons = p.actions.filter((a) => a.location === LOC.EXTRA);
      if (summons.length) { openExtraSheet(summons); return; }
    }
  }
  if (location === LOC.GRAVE || location === LOC.REMOVED) openPileSheet(controller, 'grave');
  else if (location === LOC.EXTRA) openPileSheet(controller, 'extra');
  else if (location === LOC.DECK) flashPrompt(`Deck ${controller === human ? 'tuo' : 'avversario'}: ${state().players[controller].deckCount} carte`);
}
function flashPrompt(msg) {
  const bar = $('promptBar'); bar.hidden = false; bar.className = '';
  $('promptText').textContent = msg; $('promptBtns').innerHTML = '';
  setTimeout(() => { if (duel && !duel.ended) render(); }, 1600);
}
const ACT_LABEL = {
  summon: '⬆ Evoca normalmente', monster_set: '⬇ Posiziona mostro',
  special_summon: '✨ Evoca specialmente', spell_set: '⬇ Posiziona',
  activate: '⚡ Attiva effetto', chain: '⚡ Attiva in catena',
  attack: '⚔ Attacca', pos_change: '🔄 Cambia posizione',
  select: '✓ Seleziona', unselect: '✗ Deseleziona',
};
function openCtxMenu(anchorEl, code, acts) {
  closeCtx();
  const menu = $('ctxMenu');
  menu.innerHTML = `<div class="ctx-title">${esc(code ? cardName(code) : 'Carta')}</div>`;
  const order = ['summon', 'special_summon', 'attack', 'activate', 'chain', 'monster_set', 'spell_set', 'pos_change', 'select', 'unselect'];
  [...acts].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).forEach((a) => {
    const b = document.createElement('button');
    b.textContent = ACT_LABEL[a.kind] || a.label;
    if (['summon', 'special_summon', 'attack', 'activate', 'chain'].includes(a.kind)) b.className = 'main-act';
    b.onclick = () => { closeCtx(); doRespond({ actionId: a.id }); };
    menu.appendChild(b);
  });
  if (code) {
    const z = document.createElement('button');
    z.textContent = '🔍 Ingrandisci';
    z.onclick = () => { closeCtx(); openZoom(code); };
    menu.appendChild(z);
  }
  menu.hidden = false;
  const r = anchorEl.getBoundingClientRect();
  const mw = 220, mh = menu.offsetHeight || 200;
  menu.style.left = Math.max(8, Math.min(innerWidth - mw - 8, r.left + r.width / 2 - mw / 2)) + 'px';
  menu.style.top = (r.top > mh + 16 ? r.top - mh - 10 : r.bottom + 10) + 'px';
}
function closeCtx() { $('ctxMenu').hidden = true; }
document.addEventListener('pointerdown', (e) => {
  if (!$('ctxMenu').hidden && !$('ctxMenu').contains(e.target)) closeCtx();
});

/* drag dalla mano */
function attachHandPointer(el, index, code) {
  el.addEventListener('pointerdown', (e) => {
    if (busy || !duel || duel.ended) return;
    e.preventDefault();
    const startX = e.clientX, startY = e.clientY;
    let dragging = false, clone = null;
    const acts = actionableMap().get(`p${human}-l2-s${index}`) || [];
    const move = (ev) => {
      if (!dragging && Math.hypot(ev.clientX - startX, ev.clientY - startY) > 14) {
        dragging = true;
        clone = document.createElement('div');
        clone.className = 'drag-clone';
        const r = el.getBoundingClientRect();
        clone.style.width = r.width + 'px'; clone.style.height = r.height + 'px';
        clone.innerHTML = cardInner(code);
        document.body.appendChild(clone);
        el.style.opacity = '.35';
        highlightDropZones(acts);
      }
      if (dragging && clone) { clone.style.left = ev.clientX + 'px'; clone.style.top = ev.clientY + 'px'; }
    };
    const up = (ev) => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up);
      el.style.opacity = '';
      document.querySelectorAll('.zone.drop-ok').forEach((z) => z.classList.remove('drop-ok'));
      if (clone) clone.remove();
      if (!dragging) { // tap
        el.classList.add('lifted');
        setTimeout(() => el.classList.remove('lifted'), 900);
        onCardTap(human, LOC.HAND, index, code, el);
        return;
      }
      const field = $('fieldWrap').getBoundingClientRect();
      const overField = ev.clientX >= field.left && ev.clientX <= field.right &&
        ev.clientY >= field.top && ev.clientY <= field.bottom;
      if (!overField || !acts.length) { render(); return; }
      const playable = acts.filter((a) => a.kind !== 'select' && a.kind !== 'unselect');
      if (playable.length === 1) doRespond({ actionId: playable[0].id });
      else if (playable.length > 1) {
        const anchor = document.createElement('div');
        anchor.style.cssText = `position:fixed;left:${ev.clientX}px;top:${ev.clientY}px;width:2px;height:2px`;
        document.body.appendChild(anchor);
        openCtxMenu(anchor, code, playable);
        setTimeout(() => anchor.remove(), 50);
      } else render();
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  });
}
function highlightDropZones(acts) {
  const kinds = new Set(acts.map((a) => a.kind));
  const sel = [];
  if (kinds.has('summon') || kinds.has('monster_set') || kinds.has('special_summon'))
    sel.push(`[data-key^="p${human}-l4-"]`);
  if (kinds.has('spell_set') || kinds.has('activate'))
    sel.push(`[data-key^="p${human}-l8-"]`);
  document.querySelectorAll(sel.join(',') || 'none').forEach((z) => z.classList.add('drop-ok'));
}
function toggleSelection(index) {
  selection.has(index) ? selection.delete(index) : selection.add(index);
  render();
  if (!$('sheet').hidden) refreshSheetSelection();
}

/* ---------------- zoom / sheet / modali ---------------- */
function openModal(html) {
  $('modalCard').className = 'modal-card';
  $('modalCard').innerHTML = html;
  $('modal').hidden = false;
}
function closeModal() { $('modal').hidden = true; }
$('modal').addEventListener('pointerdown', (e) => { if (e.target === $('modal')) closeModal(); });
function openZoom(code) {
  const info = cards[code];
  const img = imgOf(code);
  openModal(`
    ${img ? `<img class="zoom-img" src="${img}" alt="">` : `<div class="zoom-img" style="display:flex;align-items:center;justify-content:center;background:#232c4d;font-weight:900;padding:1rem">${esc(cardName(code))}</div>`}
    <h2>${esc(cardName(code))}</h2>
    ${info && (info.type & 1) ? `<div>★${info.level} · ATK ${info.attack} / DEF ${info.defense}</div>` : ''}
    <div class="card-text">${esc(info?.desc || '')}</div>
    <div class="row"><button class="big-btn primary" onclick="document.getElementById('modal').hidden=true">Chiudi ✕</button></div>`);
}
function openSheet(html) {
  $('sheetCard').className = 'modal-card';
  $('sheetCard').style.width = 'min(96vw,720px)';
  $('sheetCard').innerHTML = html;
  $('sheet').hidden = false;
}
function closeSheet() { $('sheet').hidden = true; }
$('sheet').addEventListener('pointerdown', (e) => { if (e.target === $('sheet')) closeSheet(); });
function sheetCardHtml(code, extraCls = '', data = '') {
  return `<div class="sheet-card ${extraCls}" ${data}>${cardInner(code)}</div>`;
}
function openPileSheet(controller, which) {
  const st = state();
  const pl = st.players[controller];
  const title = which === 'extra' ? 'Extra Deck' : 'Cimitero';
  const list = which === 'extra' ? pl.extra : pl.grave;
  const ban = which === 'grave' ? pl.banished : [];
  openSheet(`<h2>${title} ${controller === human ? '(tuo)' : '(avversario)'} · ${list.length}</h2>
    <div class="sheet-grid">${list.map((c) => c.code ? sheetCardHtml(c.code, '', `data-zoom="${c.code}"`) :
      '<div class="sheet-card facedown" style="background:repeating-linear-gradient(45deg,#5a2d82 0 7px,#3c1d5e 7px 14px)"></div>').join('') || '<p>Nessuna carta.</p>'}</div>
    ${ban.length ? `<h2>Bandite · ${ban.length}</h2><div class="sheet-grid">${ban.map((c) => c.code ? sheetCardHtml(c.code, '', `data-zoom="${c.code}"`) : '').join('')}</div>` : ''}
    <div class="row"><button class="big-btn primary" id="sheetClose">Chiudi ✕</button></div>`);
  $('sheetClose').onclick = closeSheet;
  $('sheetCard').querySelectorAll('[data-zoom]').forEach((el) =>
    el.onclick = () => { closeSheet(); openZoom(+el.dataset.zoom); });
}
function openExtraSheet(summons) {
  const st = state();
  const extra = st.players[human].extra;
  openSheet(`<h2>Extra Deck — tocca per evocare</h2>
    <div class="sheet-grid">${extra.map((c, i) => {
      const act = summons.find((a) => a.sequence === i);
      return sheetCardHtml(c.code, act ? 'selectable' : '', `data-extra="${i}" style="${act ? '' : 'opacity:.45'}"`);
    }).join('')}</div>
    <div class="row"><button class="big-btn" id="sheetClose">Chiudi ✕</button></div>`);
  $('sheetClose').onclick = closeSheet;
  $('sheetCard').querySelectorAll('[data-extra]').forEach((el) => {
    el.onclick = () => {
      const act = summons.find((a) => a.sequence === +el.dataset.extra);
      if (act) { closeSheet(); doRespond({ actionId: act.id }); }
      else { const c = extra[+el.dataset.extra]; if (c?.code) { closeSheet(); openZoom(c.code); } }
    };
  });
}
function openSelectionSheet() {
  const p = duel.pending;
  if (!p?.multi) return;
  openSheet(`<h2>${esc(p.prompt || 'Seleziona')}</h2>
    <div class="sheet-grid" id="selGrid">${p.multi.options.map((o) =>
      sheetCardHtml(o.code, 'selectable' + (selection.has(o.index) ? ' selected' : ''), `data-opt="${o.index}" title="${esc(o.label)}"`)).join('')}</div>
    <div class="row">
      <button class="big-btn primary" id="selSheetConfirm">Conferma</button>
      ${p.multi.canCancel ? '<button class="big-btn" id="selSheetCancel">Annulla</button>' : ''}
    </div>`);
  $('sheetCard').querySelectorAll('[data-opt]').forEach((el) =>
    el.onclick = () => toggleSelection(+el.dataset.opt));
  $('selSheetConfirm').onclick = () => $('selectConfirm').click();
  const cc = $('selSheetCancel'); if (cc) cc.onclick = () => $('selectCancel').click();
  refreshSheetSelection();
}
function refreshSheetSelection() {
  const p = duel?.pending;
  document.querySelectorAll('#selGrid [data-opt]').forEach((el) =>
    el.classList.toggle('selected', selection.has(+el.dataset.opt)));
  const sum = p?.multi ? [...selection].reduce((s, i) => s + (p.multi.options[i]?.amount || 0), 0) : 0;
  const ok = p?.multi && selection.size >= p.multi.min && selection.size <= p.multi.max &&
    (p.multi.kind !== 'select_sum' || sum >= p.multi.amount);
  const b = $('selSheetConfirm'); if (b) b.disabled = !ok;
}

/* ---------------- animazioni ---------------- */
function captureRects() {
  lastRects = new Map();
  document.querySelectorAll('[data-key]').forEach((el) =>
    lastRects.set(el.dataset.key, el.getBoundingClientRect()));
  lastRects.set('myLp', $('myLp').getBoundingClientRect());
  lastRects.set('oppLp', $('oppLp').getBoundingClientRect());
  lastRects.set('oppHand', $('oppHand').getBoundingClientRect());
}
function rectOf(key) {
  const el = document.querySelector(`[data-key="${key}"]`);
  if (el) return el.getBoundingClientRect();
  return lastRects.get(key) || null;
}
async function waitFx(ms) {
  const t0 = performance.now();
  while (performance.now() - t0 < fxMs(ms)) {
    if (skipFx) return;
    await sleep(24);
  }
}
async function flyCard(code, fromRect, toRect, { back = false, ms = 480, spin = false } = {}) {
  if (!fromRect || !toRect || skipFx) return;
  const d = document.createElement('div');
  d.className = 'fx-card' + (back || !code ? ' back' : '');
  d.style.left = fromRect.left + 'px'; d.style.top = fromRect.top + 'px';
  d.style.width = fromRect.width + 'px'; d.style.height = fromRect.height + 'px';
  if (!back && code) d.innerHTML = cardInner(code);
  $('fxLayer').appendChild(d);
  const dx = toRect.left + toRect.width / 2 - (fromRect.left + fromRect.width / 2);
  const dy = toRect.top + toRect.height / 2 - (fromRect.top + fromRect.height / 2);
  const sc = toRect.width / Math.max(1, fromRect.width);
  const anim = d.animate([
    { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1 },
    { transform: `translate(${dx * .5}px,${dy * .5 - 46}px) scale(${(1 + sc) / 2 + .18}) rotate(${spin ? 180 : 0}deg)`, opacity: 1, offset: .55 },
    { transform: `translate(${dx}px,${dy}px) scale(${sc}) rotate(${spin ? 360 : 0}deg)`, opacity: .92 },
  ], { duration: fxMs(ms), easing: 'cubic-bezier(.3,.7,.3,1)' });
  await Promise.race([anim.finished.catch(() => {}), waitFx(ms + 60)]);
  d.remove();
}
async function showcase(code, ms = 620) {
  if (!code || skipFx) return;
  const d = document.createElement('div');
  d.className = 'fx-showcase';
  d.innerHTML = cardInner(code);
  $('fxLayer').appendChild(d);
  const anim = d.animate([
    { transform: 'translate(-50%,-50%) scale(.55) rotateY(90deg)', opacity: 0 },
    { transform: 'translate(-50%,-50%) scale(1.06) rotateY(0deg)', opacity: 1, offset: .3 },
    { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .78 },
    { transform: 'translate(-50%,-58%) scale(.92)', opacity: 0 },
  ], { duration: fxMs(ms), easing: 'ease-out' });
  await Promise.race([anim.finished.catch(() => {}), waitFx(ms + 40)]);
  d.remove();
}
async function banner(text, ms = 850) {
  if (skipFx) return;
  $('bannerText').textContent = text;
  $('banner').hidden = false;
  const anim = $('bannerText').animate([
    { transform: 'scaleX(.6)', opacity: 0 }, { transform: 'scaleX(1)', opacity: 1, offset: .25 },
    { transform: 'scaleX(1)', opacity: 1, offset: .8 }, { transform: 'scaleX(1.04)', opacity: 0 },
  ], { duration: fxMs(ms), easing: 'ease-out' });
  await Promise.race([anim.finished.catch(() => {}), waitFx(ms + 40)]);
  $('banner').hidden = true;
}
function floatText(text, rect, cls = '') {
  if (!rect) return;
  const d = document.createElement('div');
  d.className = 'fx-dmg ' + cls; d.textContent = text;
  d.style.left = (rect.left + rect.width / 2) + 'px';
  d.style.top = (rect.top + rect.height / 2) + 'px';
  $('fxLayer').appendChild(d);
  const anim = d.animate([
    { transform: 'translate(-50%,-50%) scale(.6)', opacity: 0 },
    { transform: 'translate(-50%,-90%) scale(1.25)', opacity: 1, offset: .3 },
    { transform: 'translate(-50%,-190%) scale(1)', opacity: 0 },
  ], { duration: fxMs(950), easing: 'ease-out' });
  anim.finished.catch(() => {}).then(() => d.remove());
  setTimeout(() => d.remove(), fxMs(1100));
}
function ringAt(rect) {
  if (!rect || skipFx) return;
  const d = document.createElement('div');
  d.className = 'fx-ring';
  const size = Math.max(rect.width, rect.height) * 1.25;
  d.style.left = (rect.left + rect.width / 2) + 'px';
  d.style.top = (rect.top + rect.height / 2) + 'px';
  d.style.width = d.style.height = size + 'px';
  $('fxLayer').appendChild(d);
  const anim = d.animate([
    { transform: 'translate(-50%,-50%) scale(.35)', opacity: 1 },
    { transform: 'translate(-50%,-50%) scale(1.35)', opacity: 0 },
  ], { duration: fxMs(520), easing: 'ease-out' });
  anim.finished.catch(() => {}).then(() => d.remove());
}
const zoneKey = (c, l, s) => `p${c}-l${l}-s${s}`;
async function playEvents(events) {
  // limita le animazioni per step: le più significative, in ordine
  const prio = { win: 9, attack: 8, summon: 7, spsummon: 7, flipsummon: 7, chaining: 6,
    damage: 6, set: 5, draw: 4, move: 3, new_turn: 8, recover: 4, pay_lp: 3, confirm: 5, coin: 6, dice: 6 };
  let list = events.filter((e) => prio[e.kind] != null);
  if (list.length > 7) list = [...list].sort((a, b) => prio[b.kind] - prio[a.kind]).slice(0, 7)
    .sort((a, b) => events.indexOf(a) - events.indexOf(b));
  for (const e of list) {
    if (skipFx && e.kind !== 'win') break;
    switch (e.kind) {
      case 'new_turn':
        await banner(e.player === human ? 'Il tuo turno' : 'Turno avversario', 780); break;
      case 'draw': {
        const from = rectOf(zoneKey(e.player, LOC.DECK, 0));
        const to = e.player === human ? $('myHand').getBoundingClientRect() : rectOf('oppHand');
        for (let i = 0; i < Math.min(e.codes.length, 2); i++)
          await flyCard(null, from, to, { back: true, ms: 380 });
        break;
      }
      case 'summon': case 'spsummon': case 'flipsummon': {
        const to = rectOf(zoneKey(e.controller, e.location, e.sequence));
        await showcase(e.code, e.kind === 'spsummon' ? 700 : 560);
        ringAt(to);
        break;
      }
      case 'set': {
        const from = e.controller === human ? $('myHand').getBoundingClientRect() : rectOf('oppHand');
        await flyCard(null, from, rectOf(zoneKey(e.controller, e.location, e.sequence)), { back: true, ms: 420 });
        break;
      }
      case 'chaining':
        await showcase(e.code, 600); break;
      case 'confirm':
        if (e.cards?.length) await showcase(e.cards[0].code, 560); break;
      case 'attack': {
        const from = rectOf(zoneKey(e.card.controller, e.card.location, e.card.sequence));
        const to = e.target ? rectOf(zoneKey(e.target.controller, e.target.location, e.target.sequence))
          : rectOf(e.card.controller === human ? 'oppLp' : 'myLp');
        const code = document.querySelector(`[data-key="${zoneKey(e.card.controller, e.card.location, e.card.sequence)}"]`)?.dataset.code;
        await flyCard(code ? +code : null, from, to, { ms: 460 });
        if (e.target) {
          const tEl = document.querySelector(`[data-key="${zoneKey(e.target.controller, e.target.location, e.target.sequence)}"] .card`);
          tEl?.classList.add('shake');
          setTimeout(() => tEl?.classList.remove('shake'), 450);
        }
        ringAt(to);
        break;
      }
      case 'damage': floatText('-' + e.amount, rectOf(e.player === human ? 'myLp' : 'oppLp')); await waitFx(420); break;
      case 'recover': floatText('+' + e.amount, rectOf(e.player === human ? 'myLp' : 'oppLp'), 'heal'); await waitFx(360); break;
      case 'pay_lp': floatText('-' + e.amount, rectOf(e.player === human ? 'myLp' : 'oppLp')); await waitFx(320); break;
      case 'move': {
        if ((e.to.location === LOC.GRAVE || e.to.location === LOC.REMOVED) &&
            (e.from.location === LOC.MZONE || e.from.location === LOC.SZONE)) {
          const from = lastRects.get(zoneKey(e.from.controller, e.from.location, e.from.sequence));
          const to = rectOf(zoneKey(e.to.controller, LOC.GRAVE, 0));
          await flyCard(e.code, from, to, { ms: 440, spin: true });
        }
        break;
      }
      case 'coin': await banner('🪙 ' + (e.results?.map((r) => r ? 'Testa' : 'Croce').join(' · ') || ''), 700); break;
      case 'dice': await banner('🎲 ' + (e.results?.join(' · ') || ''), 700); break;
      case 'win': break; // gestito dall'overlay fine duello
    }
  }
  skipFx = false;
}

/* ---------------- flusso duello ---------------- */
async function doRespond(choice) {
  if (busy || !duel || duel.ended) return;
  busy = true; closeCtx();
  captureRects();
  selection = new Set();
  try {
    duel.respond(choice);
    render();
    await playEvents(duel.drainEvents());
    render();
    await runBot();
  } catch (err) {
    console.error(err);
    flashPrompt('Errore: ' + err.message);
  }
  busy = false;
  render();
  maybeHumanModal();
  checkGameOver();
}
function humanAutoPass() {
  // Ritorna l'azione di pass automatico secondo modalità catena, o null.
  const p = duel?.pending;
  if (!p || p.player !== human || duel.ended) return null;
  if (p.kind === 'select_chain') {
    const d = decideChainPrompt({ mode: chainMode, pending: p, state: state(), human, seen: chainSeen });
    if (d.action === 'ask') { chainSeen.add(d.key); return null; }
    const pass = p.actions.find((a) => a.kind === 'pass');
    return pass ? { actionId: pass.id } : null;
  }
  if (chainMode === 'off' && (p.kind === 'select_effectyn' || p.kind === 'select_yesno')) {
    const no = p.actions.find((a) => a.kind === 'no');
    return no ? { actionId: no.id } : null; // OFF: nessuna attivazione opzionale
  }
  return null;
}
async function runBot() {
  while (duel && !duel.ended && duel.pending) {
    const p = duel.pending;
    const autoPass = humanAutoPass();
    if (p.player === human && !autoPass) break;
    while (paused) await sleep(160);
    await waitFx(autoPass ? 40 : 520);
    captureRects();
    if (autoPass) duel.respond(autoPass);
    else duel.botStep();
    render();
    await playEvents(duel.drainEvents());
    render();
  }
}
function maybeHumanModal() {
  if (!duel || duel.ended || busy) return;
  const p = duel.pending;
  if (!p || p.player !== human) return;
  if (p.multi) {
    const needsSheet = p.multi.options.some((o) =>
      [LOC.GRAVE, LOC.REMOVED, LOC.EXTRA, LOC.DECK].includes(o.location));
    if (needsSheet) openSelectionSheet();
    return;
  }
  switch (p.kind) {
    case 'select_effectyn': case 'select_yesno': {
      const yes = p.actions.find((a) => a.kind === 'yes');
      const no = p.actions.find((a) => a.kind === 'no');
      const img = p.code ? imgOf(p.code) : null;
      openModal(`${img ? `<img class="zoom-img" style="width:min(46vw,190px)" src="${img}" alt="">` : ''}
        <h2>${esc(p.prompt || 'Attivare?')}</h2>
        <div class="row">
          <button class="big-btn primary" id="ynYes">Sì, attiva</button>
          <button class="big-btn" id="ynNo">No</button>
        </div>`);
      $('ynYes').onclick = () => { closeModal(); doRespond({ actionId: yes.id }); };
      $('ynNo').onclick = () => { closeModal(); doRespond({ actionId: no.id }); };
      break;
    }
    case 'select_position': {
      const img = p.code ? imgOf(p.code) : null;
      const labels = { 1: 'Attacco', 2: 'Attacco coperta', 4: 'Difesa', 8: 'Difesa coperta' };
      openModal(`<h2>${esc(p.prompt || 'Posizione')}</h2>
        <div class="pos-choices">${p.actions.map((a) => `
          <button class="pos-choice ${(a.position & 12) ? 'def' : ''}" data-pos="${a.id}">
            ${img ? `<img src="${img}" alt="" style="${(a.position & 10) ? 'filter:brightness(.45)' : ''}">` : `<div style="width:110px;aspect-ratio:59/86;background:#232c4d;border-radius:8px"></div>`}
            <div>${labels[a.position]}</div></button>`).join('')}</div>`);
      $('modalCard').querySelectorAll('[data-pos]').forEach((el) =>
        el.onclick = () => { closeModal(); doRespond({ actionId: +el.dataset.pos }); });
      break;
    }
    case 'select_option': case 'announce_number': case 'announce_race': case 'announce_attrib': {
      openModal(`<h2>${esc(p.prompt || 'Scegli')}</h2>
        <div class="row" style="flex-direction:column;align-items:stretch">
        ${p.actions.map((a) => `<button class="big-btn" data-act="${a.id}">${esc(a.label)}</button>`).join('')}
        </div>`);
      $('modalCard').querySelectorAll('[data-act]').forEach((el) =>
        el.onclick = () => { closeModal(); doRespond({ actionId: +el.dataset.act }); });
      break;
    }
    case 'announce_card': {
      openModal(`<h2>Dichiara una carta</h2>
        <input type="search" id="annSearch" placeholder="Cerca nome carta…">
        <div class="sheet-grid" id="annGrid"></div>`);
      const grid = $('annGrid');
      const draw = (q) => {
        const list = p.actions.filter((a) => !q || a.label.toLowerCase().includes(q.toLowerCase())).slice(0, 30);
        grid.innerHTML = list.map((a) => sheetCardHtml(a.code, 'selectable', `data-act="${a.id}" title="${esc(a.label)}"`)).join('')
          || '<p>Nessuna carta corrispondente nel pool supportato.</p>';
        grid.querySelectorAll('[data-act]').forEach((el) =>
          el.onclick = () => { closeModal(); doRespond({ actionId: +el.dataset.act }); });
      };
      draw('');
      $('annSearch').oninput = (e) => draw(e.target.value);
      break;
    }
    case 'sort_card': case 'rps': {
      // scelte senza impatto pratico nei preset: rispondi subito
      const a = p.actions[0];
      if (a) setTimeout(() => doRespond({ actionId: a.id }), 60);
      break;
    }
  }
}

/* ---------------- setup / avvio / fine partita ---------------- */
let setupChoice = { first: 'random', bo3: false };
function deckOptionsHtml(selected) {
  const saved = savedDecks();
  const opt = (v, label) => `<option value="${esc(v)}" ${v === selected ? 'selected' : ''}>${esc(label)}</option>`;
  return (saved.length ? `<optgroup label="I tuoi mazzi">${saved.map((d, i) => opt('saved:' + i, d.name)).join('')}</optgroup>` : '') +
    `<optgroup label="Preset Edison">${presets.map((d, i) => opt('preset:' + i, d.name)).join('')}</optgroup>`;
}
function resolveDeck(value) {
  const [kind, idx] = value.split(':');
  const src = kind === 'saved' ? savedDecks()[+idx] : presets[+idx];
  if (!src) return null;
  return { name: src.name, main: [...src.main], extra: [...src.extra], side: [...(src.side || [])] };
}
function openSetup() {
  const mySel = myDeckDef ? null : 'preset:1';
  $('setupCard').className = 'modal-card';
  $('setupCard').style.width = 'min(96vw,640px)';
  $('setupCard').innerHTML = `
    <h2>⚔ Duello Edison</h2>
    <p style="color:var(--mut);margin:.2rem 0 .9rem">Motore EDOPro offline · regole 2010 (MR1, ignition priority) ·
    bot euristico non competitivo · immagini preset incorporate, altre carte testuali.</p>
    <div class="setup-grid">
      <div><label>Il tuo mazzo</label><select id="setupMy">${deckOptionsHtml(mySel)}</select></div>
      <div><label>Mazzo del bot</label><select id="setupBot">${presets.map((d, i) =>
        `<option value="preset:${i}" ${i === 0 ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></div>
      <div><label>Chi inizia</label><div class="seg" id="setupFirst">
        <button data-v="random" class="${setupChoice.first === 'random' ? 'on' : ''}">🎲 Casuale</button>
        <button data-v="me" class="${setupChoice.first === 'me' ? 'on' : ''}">Io</button>
        <button data-v="bot" class="${setupChoice.first === 'bot' ? 'on' : ''}">Bot</button></div></div>
      <div><label>Formato</label><div class="seg" id="setupFormat">
        <button data-v="single" class="${!setupChoice.bo3 ? 'on' : ''}">Partita singola</button>
        <button data-v="bo3" class="${setupChoice.bo3 ? 'on' : ''}">Match Bo3 + side</button></div></div>
    </div>
    <div id="setupErr" style="color:#ff8a8a;font-weight:700;margin-top:.6rem"></div>
    <div class="row">
      <button class="big-btn primary" id="setupStart" style="font-size:1.15rem;padding:.8rem 2rem">Inizia duello</button>
      <a href="../../index.html"><button class="big-btn">Deck manager</button></a>
      <a href="credits.html"><button class="big-btn">Crediti</button></a>
    </div>`;
  $('setup').hidden = false;
  const seg = (id, fn) => $(id).querySelectorAll('button').forEach((b) => b.onclick = () => {
    $(id).querySelectorAll('button').forEach((x) => x.classList.remove('on'));
    b.classList.add('on'); fn(b.dataset.v);
  });
  seg('setupFirst', (v) => setupChoice.first = v);
  seg('setupFormat', (v) => setupChoice.bo3 = v === 'bo3');
  $('setupStart').onclick = async () => {
    myDeckDef = resolveDeck($('setupMy').value);
    botDeckDef = resolveDeck($('setupBot').value);
    const err = validatePlayable(myDeckDef) || validatePlayable(botDeckDef);
    if (err) { $('setupErr').textContent = err; return; }
    match = { bo3: setupChoice.bo3, wins: [0, 0], game: 1 };
    $('setup').hidden = true;
    let first = setupChoice.first;
    if (first === 'random') first = Math.random() < .5 ? 'me' : 'bot';
    await startGame(first);
    if (setupChoice.first === 'random')
      await banner(first === 'me' ? '🎲 Inizi tu' : '🎲 Inizia il bot', 900);
  };
}
function validatePlayable(deck) {
  if (!deck) return 'Mazzo non trovato.';
  const v = validateDeck(deck, cards, banlist);
  if (!v.ok) return `Mazzo "${deck.name}" non legale Edison: ${v.errors.slice(0, 3).join('; ')}`;
  const missing = [...deck.main, ...deck.extra].filter((c) => !cards[c]);
  if (missing.length) return `Carte non supportate dal motore: ${missing.slice(0, 3).join(', ')}`;
  return null;
}
async function startGame(first) {
  if (duel) { try { duel.destroy(); } catch { /* già chiuso */ } }
  human = first === 'me' ? 0 : 1;
  bot = 1 - human;
  dispLp = [8000, 8000]; selection = new Set(); gameOverShown = false; paused = false;
  chainSeen.clear(); updateChainModeUi();
  $('btnPause').textContent = '⏸';
  const deckA = human === 0 ? myDeckDef : botDeckDef;
  const deckB = human === 0 ? botDeckDef : myDeckDef;
  duel = await createEdisonDuel({ ocg, cards, scripts, deckA, deckB });
  duel.drainEvents();
  render();
  busy = true;
  await banner(match.bo3 ? `Game ${match.game}` : 'Duello!', 800);
  await runBot();
  busy = false;
  render();
  maybeHumanModal();
  checkGameOver();
}
function checkGameOver() {
  if (!duel?.ended || gameOverShown) return;
  gameOverShown = true;
  const iWon = duel.winner === human;
  if (match.bo3) match.wins[iWon ? 0 : 1]++;
  render();
  const matchDone = !match.bo3 || match.wins[0] === 2 || match.wins[1] === 2;
  openModal(`
    <div style="font-size:3.4rem">${iWon ? '🏆' : '💀'}</div>
    <h2 style="font-size:2rem">${iWon ? 'VITTORIA!' : 'SCONFITTA'}</h2>
    <p>LP finali — Tu: ${duel.lp[human]} · Bot: ${duel.lp[bot]}
    ${match.bo3 ? `<br>Match: ${match.wins[0]}–${match.wins[1]} (game ${match.game})` : ''}</p>
    <div class="row">
      ${!matchDone ? '<button class="big-btn primary" id="goSide">Sideboard → Game ' + (match.game + 1) + '</button>' : ''}
      <button class="big-btn ${matchDone ? 'primary' : ''}" id="goRematch">Rivincita</button>
      <button class="big-btn" id="goSetup">Cambia mazzi</button>
    </div>`);
  $('goRematch').onclick = async () => {
    closeModal();
    match = { bo3: match.bo3, wins: [0, 0], game: 1 };
    let first = setupChoice.first;
    if (first === 'random') first = Math.random() < .5 ? 'me' : 'bot';
    await startGame(first);
  };
  $('goSetup').onclick = () => { closeModal(); openSetup(); };
  const side = $('goSide');
  if (side) side.onclick = () => openSideboard(iWon);
}
function openSideboard(iWonLast) {
  // copie di lavoro: scambi main<->side selezionando una carta per lato
  const main = [...myDeckDef.main], side = [...myDeckDef.side];
  let selMain = -1, selSide = -1;
  const draw = () => {
    openModal(`<h2>Sideboard — Game ${match.game + 1}</h2>
      <p style="color:var(--mut)">Tocca una carta del Main e una del Side per scambiarle. Main deve restare ${myDeckDef.main.length} carte.</p>
      <div class="side-cols">
        <div><label style="font-weight:800">Main (${main.length})</label><div class="side-list" id="sbMain">
          ${main.map((c, i) => `<button data-i="${i}" class="${i === selMain ? 'sel' : ''}">${esc(cardName(c))}</button>`).join('')}
        </div></div>
        <div><label style="font-weight:800">Side (${side.length})</label><div class="side-list" id="sbSide">
          ${side.map((c, i) => `<button data-i="${i}" class="${i === selSide ? 'sel' : ''}">${esc(cardName(c))}</button>`).join('') || '<p>Side vuota.</p>'}
        </div></div>
      </div>
      <div class="row"><button class="big-btn primary" id="sbDone">Conferma e gioca</button></div>`);
    const swap = () => {
      if (selMain >= 0 && selSide >= 0) {
        [main[selMain], side[selSide]] = [side[selSide], main[selMain]];
        selMain = selSide = -1;
      }
      draw();
    };
    $('sbMain').querySelectorAll('button').forEach((b) => b.onclick = () => { selMain = +b.dataset.i; swap(); });
    $('sbSide').querySelectorAll('button').forEach((b) => b.onclick = () => { selSide = +b.dataset.i; swap(); });
    $('sbDone').onclick = async () => {
      myDeckDef = { ...myDeckDef, main, side };
      applyBotSideboard();
      match.game++;
      closeModal();
      // chi ha perso sceglie chi inizia: se hai perso tu scegli, altrimenti il bot inizia
      if (!iWonLast) {
        openModal(`<h2>Hai perso il game: scegli chi inizia</h2>
          <div class="row"><button class="big-btn primary" id="fsMe">Inizio io</button>
          <button class="big-btn" id="fsBot">Inizia il bot</button></div>`);
        $('fsMe').onclick = async () => { closeModal(); await startGame('me'); };
        $('fsBot').onclick = async () => { closeModal(); await startGame('bot'); };
      } else {
        await startGame('bot');
      }
    };
  };
  draw();
}
function applyBotSideboard() {
  botDeckDef = botSideboard(botDeckDef, myDeckDef?.name || '', cards);
}

/* ---------------- controlli ---------------- */
function updateChainModeUi() {
  document.querySelectorAll('#chainMode button').forEach((b) =>
    b.classList.toggle('on', b.dataset.mode === chainMode));
}
document.querySelectorAll('#chainMode button').forEach((b) => {
  b.onclick = async () => {
    chainMode = b.dataset.mode;
    localStorage.setItem('edison-chain-mode', chainMode);
    updateChainModeUi();
    flashPrompt('Catena: ' + chainMode.toUpperCase() +
      (chainMode === 'on' ? ' — finestra a ogni azione' :
       chainMode === 'auto' ? ' — solo finestre importanti' : ' — nessuna finestra'));
    // Se un prompt catena è già aperto e la nuova modalità lo filtra, passa subito.
    if (duel && !busy && humanAutoPass()) {
      busy = true;
      try { await runBot(); } catch (e) { console.error(e); }
      busy = false; render(); maybeHumanModal(); checkGameOver();
    }
  };
});
updateChainModeUi();
$('btnSpeed').onclick = () => {
  speedIdx = (speedIdx + 1) % SPEEDS.length;
  speed = SPEEDS[speedIdx];
  $('btnSpeed').textContent = speed < 1 ? '▶' : speed > 1 ? '▶▶▶' : '▶▶';
  flashPrompt('Velocità animazioni ×' + speed);
};
$('btnPause').onclick = () => {
  paused = !paused;
  $('btnPause').textContent = paused ? '▶' : '⏸';
  flashPrompt(paused ? '⏸ Bot in pausa' : '▶ Ripreso');
};
$('btnSkip').onclick = () => { skipFx = true; };
$('btnLog').onclick = () => {
  $('logBox').textContent = duel ? duel.log.slice(-220).join('\n') : '';
  $('drawer').hidden = false;
  $('logBox').scrollTop = $('logBox').scrollHeight;
};
$('drawerClose').onclick = () => $('drawer').hidden = true;
$('btnMenu').onclick = () => {
  openModal(`<h2>Menu duello</h2>
    <div class="row" style="flex-direction:column;align-items:stretch">
      <button class="big-btn" id="mSetup">Nuovo duello / cambia mazzi</button>
      <button class="big-btn" id="mSurrender">🏳 Arrenditi</button>
      <a href="../../index.html"><button class="big-btn" style="width:100%">Deck manager</button></a>
      <a href="credits.html"><button class="big-btn" style="width:100%">Crediti e licenze</button></a>
      <button class="big-btn primary" id="mClose">Torna al duello</button>
    </div>`);
  $('mClose').onclick = closeModal;
  $('mSetup').onclick = () => { closeModal(); openSetup(); };
  $('mSurrender').onclick = () => {
    closeModal();
    if (duel && !duel.ended) {
      duel.winner = bot; duel.ended = true;
      duel.log.push('Ti sei arreso.');
      render(); checkGameOver();
    }
  };
};
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeModal(); closeSheet(); closeCtx(); $('drawer').hidden = true; }
});
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.register('../../sw.js').catch(() => {});
}

/* avvio: preset di default per mostrare subito il campo, poi setup */
myDeckDef = { ...presets[1] };
botDeckDef = { ...presets[0] };
$('loading').classList.add('done');
await startGame('me');
openSetup();
