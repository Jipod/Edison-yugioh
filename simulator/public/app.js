// UI minima touch sopra src/edison-engine.js. Nessuna immagine carta (testo).
import * as ocg from '../vendor/ocgcore-wasm/index.js';
import { createEdisonDuel } from '../src/edison-engine.js';

const $ = (id) => document.getElementById(id);
const load = async (n) => (await fetch(`../data/${n}`)).json();
const [cards, scripts, decks] = await Promise.all([
  load('cards.json'), load('scripts.json'), load('decks.json'),
]);

let duel = null, human = 0, auto = false, selection = new Set(), busy = false;

function cardTile(c) {
  const d = document.createElement('div');
  if (!c) { d.className = 'card empty'; return d; }
  const facedown = (c.position & 10) !== 0;
  d.className = 'card' + (facedown && !c.code ? ' facedown' : '') + ((c.position & 12) ? ' defense' : '');
  const stats = c.code && (cards[c.code].type & 1)
    ? `<div class="st">Lv${c.level} ${c.attack ?? '?'}/${c.defense ?? '?'}</div>` : '';
  d.innerHTML = `<div class="nm">${c.name}</div>${stats}<div>${facedown ? 'coperta' : 'scoperta'}${(c.position & 12) ? ' · difesa' : ''}</div>`;
  d.onclick = () => {
    if (!c.code) { $('desc').textContent = 'Carta coperta.'; return; }
    const info = cards[c.code];
    $('desc').textContent = `${info.name}\n${info.desc}`;
  };
  return d;
}

function render() {
  if (!duel) return;
  const viewer = auto ? 0 : (duel.pending && $('mode').value === 'hotseat' ? duel.pending.player : human);
  const st = duel.state(viewer);
  const me = st.players[viewer], opp = st.players[1 - viewer];
  $('lp0').textContent = `G${viewer + 1} LP ${st.lp[viewer]}`;
  $('lp1').textContent = `G${2 - viewer} LP ${st.lp[1 - viewer]}`;
  $('turninfo').textContent = duel.ended
    ? `Fine: vince G${duel.winner + 1}`
    : `Turno ${st.turn} · G${st.turnPlayer + 1} · ${st.phaseName}`;
  $('oppLabel').textContent = `G${2 - viewer} — mostri`;
  $('myLabel').textContent = `G${viewer + 1} — magie/trappole`;
  $('handLabel').textContent = `Mano G${viewer + 1} (${me.hand.length}) · mano avversaria ${opp.hand.length}`;
  const fill = (id, arr) => { const el = $(id); el.innerHTML = ''; arr.forEach((c) => el.appendChild(cardTile(c))); };
  fill('oppMonsters', opp.monsters); fill('oppSpells', opp.spells);
  fill('mySpells', me.spells); fill('myMonsters', me.monsters);
  fill('hand', me.hand);
  $('counts').textContent =
    `Deck ${me.deckCount} · Extra ${me.extraCount} · Cimitero ${me.grave.length} (${me.grave.map((c) => c.name).join(', ') || '—'}) · Bandite ${me.banished.length}` +
    ` | Avv: deck ${opp.deckCount} · extra ${opp.extraCount} · cimitero ${opp.grave.length}`;
  $('log').textContent = duel.log.slice(-160).join('\n');
  $('log').scrollTop = $('log').scrollHeight;
  renderActions(st);
}

function isBotTurn() {
  if (!duel?.pending || duel.ended) return false;
  if (auto) return true;
  if ($('mode').value === 'hotseat') return false;
  return duel.pending.player !== human;
}

function renderActions(st) {
  const box = $('actions'); box.innerHTML = '';
  const p = duel.pending;
  if (duel.ended) { $('prompt').textContent = `Duello finito: vince G${duel.winner + 1}.`; return; }
  if (!p) { $('prompt').textContent = '…'; return; }
  $('prompt').textContent = (p.prompt ? p.prompt + ' — ' : '') +
    `Tocca a G${p.player + 1}${isBotTurn() ? ' (bot)' : ''}`;
  if (isBotTurn()) return;
  if (p.multi) {
    const m = p.multi;
    m.options.forEach((o) => {
      const b = document.createElement('button');
      b.textContent = (selection.has(o.index) ? '✓ ' : '') + o.label;
      b.className = selection.has(o.index) ? 'sel' : '';
      b.onclick = () => {
        selection.has(o.index) ? selection.delete(o.index) : selection.add(o.index);
        render();
      };
      box.appendChild(b);
    });
    const sum = [...selection].reduce((s, i) => s + (m.options[i]?.amount || 0), 0);
    const ok = selection.size >= m.min && selection.size <= m.max &&
      (m.kind !== 'select_sum' || sum >= m.amount);
    const confirm = document.createElement('button');
    confirm.className = 'primary';
    confirm.textContent = `Conferma (${selection.size}/${m.min}-${m.max}${m.kind === 'select_sum' ? `, somma ${sum}/${m.amount}` : ''})`;
    confirm.disabled = !ok;
    confirm.onclick = () => step({ selection: [...selection] });
    box.appendChild(confirm);
    if (m.canCancel) {
      const cancel = document.createElement('button');
      cancel.textContent = 'Annulla';
      cancel.onclick = () => step({ cancel: true });
      box.appendChild(cancel);
    }
    return;
  }
  for (const a of p.actions) {
    const b = document.createElement('button');
    b.textContent = a.label;
    if (['to_bp', 'to_ep', 'to_m2', 'pass', 'finish'].includes(a.kind)) b.className = 'primary';
    b.onclick = () => step({ actionId: a.id });
    box.appendChild(b);
  }
}

async function step(choice) {
  if (busy) return; busy = true;
  selection = new Set();
  try {
    if (choice) duel.respond(choice);
    render();
    // bot + auto-pass delle finestre con unica azione "Non rispondere"
    while (!duel.ended && duel.pending) {
      const p = duel.pending;
      const onlyPass = p.actions.length === 1 && p.actions[0].kind === 'pass' && !auto && $('mode').value !== 'hotseat';
      if (isBotTurn() || onlyPass) {
        await new Promise((r) => setTimeout(r, auto ? 120 : 320));
        if (onlyPass && !isBotTurn()) duel.respond({ actionId: p.actions[0].id });
        else duel.botStep();
        render();
      } else break;
    }
  } catch (e) {
    $('prompt').textContent = 'Errore: ' + e.message;
    console.error(e);
  }
  busy = false;
  render();
}

async function newDuel() {
  const mode = $('mode').value;
  auto = mode === 'auto';
  human = mode === 'bot2' ? 1 : 0;
  const deckA = mode === 'bot2' ? decks.machina : decks.blackwing;
  const deckB = mode === 'bot2' ? decks.blackwing : decks.machina;
  if (duel) duel.destroy();
  selection = new Set();
  $('prompt').textContent = 'Avvio motore…';
  duel = await createEdisonDuel({ ocg, cards, scripts, deckA, deckB });
  render();
  step(null);
}

$('new').onclick = newDuel;
$('mode').onchange = newDuel;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
newDuel();
