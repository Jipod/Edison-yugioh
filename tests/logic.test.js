'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const L = require('../logic.js');

const sampleDir = path.join(__dirname, '..', 'sample');
const cards = L.normalizeCards(JSON.parse(fs.readFileSync(path.join(sampleDir, 'cards.json'), 'utf8')));
const ban = L.normalizeBanlist(JSON.parse(fs.readFileSync(path.join(sampleDir, 'banlist.json'), 'utf8')));
const presets = L.normalizePresets(JSON.parse(fs.readFileSync(path.join(sampleDir, 'presets.json'), 'utf8')));
const byId = L.cardsById(cards);

test('campione: normalizzazione carte/banlist/preset', () => {
  assert.equal(cards.length, 40);
  assert.equal(Object.keys(ban.map).length, 4);
  assert.equal(presets.length, 2);
  assert.equal(presets[0].main.length, 40);
});

test('banlist: formati alternativi accettati', () => {
  assert.deepEqual(L.normalizeBanlist({ Forbidden: [1], 'Semi-Limited': [{ id: 2 }] }).map,
    { 1: 'Forbidden', 2: 'Semi-Limited' });
  assert.deepEqual(L.normalizeBanlist({ 10: 'Limited', 11: 0, 12: 3 }).map,
    { 10: 'Limited', 11: 'Forbidden' });
  assert.deepEqual(L.normalizeBanlist([{ id: 5, status: 'semi-limited' }]).map, { 5: 'Semi-Limited' });
  assert.equal(L.copyLimitOf(999, ban.map), 3);
});

test('legalità: preset campione legali', () => {
  for (const p of presets) {
    const v = L.validateDeck(p, byId, ban.map);
    assert.equal(v.legal, true, p.name + ': ' + v.errors.join(' | '));
  }
});

test('legalità: errori chiari per main corto, copie, forbidden, extra sbagliato', () => {
  const forbiddenId = Number(Object.keys(ban.map).find(id => ban.map[id] === 'Forbidden'));
  const limitedId = Number(Object.keys(ban.map).find(id => ban.map[id] === 'Limited'));
  const synchro = cards.find(c => L.isExtraDeckCard(c));
  const monster = cards.find(c => L.isMonster(c) && !L.isExtraDeckCard(c));

  let v = L.validateDeck({ main: [monster.id], extra: [], side: [] }, byId, ban.map);
  assert.equal(v.legal, false);
  assert.ok(v.errors.some(e => /Main Deck: 1 carte/.test(e)));

  const deck = { main: Array(40).fill(monster.id), extra: [], side: [] };
  v = L.validateDeck(deck, byId, ban.map);
  assert.ok(v.errors.some(e => /copie in totale/.test(e)), v.errors.join('|'));

  // copie contate su Main+Side insieme (Limited = max 1 totale)
  const base = presets[0];
  const withTwoLimited = { main: base.main.slice(), extra: base.extra.slice(), side: base.side.concat(limitedId) };
  if (!base.main.includes(limitedId)) withTwoLimited.main[0] = limitedId;
  v = L.validateDeck(withTwoLimited, byId, ban.map);
  assert.ok(v.errors.some(e => /Limited/.test(e)), v.errors.join('|'));

  v = L.validateDeck({ main: base.main.slice(0, 39).concat(forbiddenId), extra: [], side: [] }, byId, ban.map);
  assert.ok(v.errors.some(e => /Forbidden/.test(e)));

  v = L.validateDeck({ main: base.main.slice(0, 39).concat(synchro.id), extra: [monster.id], side: [] }, byId, ban.map);
  assert.ok(v.errors.some(e => /va nell'Extra/.test(e)), v.errors.join('|'));
  assert.ok(v.errors.some(e => /non è Fusion\/Synchro/.test(e)), v.errors.join('|'));

  v = L.validateDeck({ main: base.main, extra: Array(16).fill(synchro.id), side: Array(16).fill(monster.id) }, byId, ban.map);
  assert.ok(v.errors.some(e => /Extra Deck: 16/.test(e)));
  assert.ok(v.errors.some(e => /Side Deck: 16/.test(e)));
});

test('canAdd: blocca zona sbagliata e limite copie', () => {
  const synchro = cards.find(c => L.isExtraDeckCard(c));
  const monster = cards.find(c => L.isMonster(c) && !L.isExtraDeckCard(c));
  const deck = { main: [monster.id, monster.id, monster.id], extra: [], side: [] };
  assert.equal(L.canAdd(deck, synchro, 'main', ban.map).ok, false);
  assert.equal(L.canAdd(deck, monster, 'extra', ban.map).ok, false);
  assert.equal(L.canAdd(deck, monster, 'side', ban.map).ok, false); // già 3 copie
  assert.equal(L.canAdd({ main: [], extra: [], side: [] }, synchro, 'extra', ban.map).ok, true);
});

test('.ydk roundtrip', () => {
  const deck = presets[0];
  const parsed = L.parseYdk(L.toYdk(deck));
  assert.deepEqual(parsed.main, deck.main);
  assert.deepEqual(parsed.extra, deck.extra);
  assert.deepEqual(parsed.side, deck.side);
  assert.throws(() => L.parseYdk('ciao mondo'), /non riconosciuto/);
  const crlf = L.parseYdk('#main\r\n123\r\n#extra\r\n456\r\n!side\r\n789\r\n');
  assert.deepEqual([crlf.main, crlf.extra, crlf.side], [[123], [456], [789]]);
});

test('testo roundtrip + nomi sconosciuti segnalati', () => {
  const deck = Object.assign({}, presets[1], { name: 'Prova Testo' });
  const parsed = L.parseTextDeck(L.toTextDeck(deck, byId), cards);
  assert.equal(parsed.deck.name, 'Prova Testo');
  assert.deepEqual(parsed.unknown, []);
  assert.deepEqual(L.countCopies(parsed.deck), L.countCopies(deck));
  const bad = L.parseTextDeck('Main Deck\n3x Carta Che Non Esiste\n2 ' + cards[0].name, cards);
  assert.deepEqual(bad.unknown, ['Carta Che Non Esiste']);
  assert.equal(bad.deck.main.length, 2);
});

test('backup JSON roundtrip', () => {
  const decks = [Object.assign({}, presets[0], { id: 'x' })];
  const restored = L.parseBackup(JSON.stringify(L.makeBackup(decks)));
  assert.equal(restored[0].name, decks[0].name);
  assert.deepEqual(restored[0].main, decks[0].main);
  assert.equal(restored[0].id, null); // id rigenerato dall'app
  assert.throws(() => L.parseBackup('{"foo":1}'), /non riconosciuto/);
});

test('probabilità ipergeometriche: valori noti', () => {
  // 3 copie in 40, mano 5: P(>=1) = 1 - C(37,5)/C(40,5) ≈ 0.3376
  const p = L.hypergeometricAtLeast(40, 3, 5, 1);
  assert.ok(Math.abs(p - (1 - L.choose(37, 5) / L.choose(40, 5))) < 1e-12);
  assert.ok(Math.abs(p - 0.3376) < 0.001, String(p));
  // mano 6 (primo giocatore Edison pesca): più alta
  assert.ok(L.hypergeometricAtLeast(40, 3, 6, 1) > p);
  // distribuzione completa somma a 1
  const odds = L.openingOdds(40, 3, 5);
  assert.ok(Math.abs(odds.exactly.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.equal(L.hypergeometricAtLeast(40, 0, 5, 1), 0);
  assert.equal(L.hypergeometricExactly(40, 40, 5, 5), 1);
});

test('mano di prova: pesca senza rimpiazzo', () => {
  const main = presets[0].main;
  const { hand, rest } = L.drawHand(main, 6, () => 0.42);
  assert.equal(hand.length, 6);
  assert.equal(rest.length, 34);
  assert.deepEqual(L.countCopies({ main: hand.concat(rest), extra: [], side: [] }),
    L.countCopies({ main, extra: [], side: [] }));
});

test('filtri catalogo', () => {
  assert.ok(L.filterCards(cards, { query: 'synchro campione' }, ban.map).length >= 3);
  assert.ok(L.filterCards(cards, { type: 'synchro' }, ban.map).every(c => L.isExtraDeckCard(c)));
  assert.ok(L.filterCards(cards, { attribute: 'DARK' }, ban.map).every(c => c.attribute === 'DARK'));
  assert.ok(L.filterCards(cards, { atkMin: 2500 }, ban.map).every(c => c.atk >= 2500));
  assert.equal(L.filterCards(cards, { ban: 'Forbidden' }, ban.map).length, 1);
  assert.equal(L.filterCards(cards, { ban: 'any' }, ban.map).length, 4);
  const sorted = L.sortCards(cards, 'atk');
  assert.ok(sorted[0].atk >= sorted[1].atk);
});

test('statistiche mazzo', () => {
  const s = L.deckStats(presets[0], byId);
  assert.equal(s.main, 40);
  assert.equal(s.kinds.Mostro + s.kinds.Magia + s.kinds.Trappola + s.kinds.Altro, 40);
  assert.ok(s.monsters > 0 && s.avgLevel > 0);
});
