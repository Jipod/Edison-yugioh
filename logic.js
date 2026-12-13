/* Edison Deck Manager — logica pura (browser + Node).
   Nessun accesso a DOM/localStorage/rete qui: tutto testabile con node --test. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EdisonLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var LIMITS = { mainMin: 40, mainMax: 60, extraMax: 15, sideMax: 15, copiesMax: 3 };

  /* ---------- normalizzazione dati in ingresso ---------- */

  // cards.json: array (contratto) oppure {cards:[...]} / {data:[...]}
  function normalizeCards(raw) {
    var arr = Array.isArray(raw) ? raw : (raw && (raw.cards || raw.data)) || [];
    return arr.filter(function (c) { return c && c.id != null && c.name; }).map(function (c) {
      return {
        id: Number(c.id),
        name: String(c.name),
        type: c.type || '',
        frameType: c.frameType || '',
        attribute: c.attribute || '',
        race: c.race || '',
        level: (c.level == null ? null : Number(c.level)),
        atk: (c.atk == null ? null : Number(c.atk)),
        def: (c.def == null ? null : Number(c.def)),
        desc: c.desc || '',
        archetype: c.archetype || ''
      };
    });
  }

  function cardsById(cards) {
    var m = {};
    (cards || []).forEach(function (c) { m[c.id] = c; });
    return m;
  }

  var BAN_ALIASES = {
    forbidden: 'Forbidden', banned: 'Forbidden', forb: 'Forbidden', '0': 'Forbidden',
    limited: 'Limited', limit: 'Limited', '1': 'Limited',
    semilimited: 'Semi-Limited', 'semi-limited': 'Semi-Limited', semi: 'Semi-Limited', '2': 'Semi-Limited',
    unlimited: null, '3': null
  };
  function canonBanStatus(s) {
    if (s == null) return null;
    var k = String(s).trim().toLowerCase().replace(/[\s_]+/g, '');
    if (k === 'semilimited') return 'Semi-Limited';
    return BAN_ALIASES[k] !== undefined ? BAN_ALIASES[k] : BAN_ALIASES[String(s).trim().toLowerCase()];
  }

  /* banlist.json — formati accettati:
     {forbidden:[id],limited:[id],semiLimited:[id]}   (anche Forbidden/Limited/Semi-Limited)
     {id:"Forbidden", ...}                              mappa passcode->stato
     [{id, status|banStatus|limit}, ...]
     {cards:[...]} / {banlist:{...}} wrapper
     Ritorna { map: {id:'Forbidden'|'Limited'|'Semi-Limited'}, meta:{...} } */
  function normalizeBanlist(raw) {
    var map = {}, meta = {};
    if (!raw) return { map: map, meta: meta };
    var src = raw.banlist || raw.cards || raw;
    ['format', 'name', 'date', 'source', 'note'].forEach(function (k) {
      if (raw[k] != null) meta[k] = raw[k];
    });
    function put(id, status) {
      var st = canonBanStatus(status);
      var n = Number(id);
      if (st && isFinite(n)) map[n] = st;
    }
    if (Array.isArray(src)) {
      src.forEach(function (e) {
        if (e && e.id != null) put(e.id, e.status != null ? e.status : (e.banStatus != null ? e.banStatus : e.limit));
      });
    } else if (typeof src === 'object') {
      var bucketKeys = {
        forbidden: 'Forbidden', banned: 'Forbidden',
        limited: 'Limited',
        semilimited: 'Semi-Limited', 'semi-limited': 'Semi-Limited', semiLimited: 'Semi-Limited'
      };
      var sawBucket = false;
      Object.keys(src).forEach(function (k) {
        var norm = k.toLowerCase().replace(/[\s_]+/g, '');
        var status = bucketKeys[k] || bucketKeys[norm];
        if (status && Array.isArray(src[k])) {
          sawBucket = true;
          src[k].forEach(function (id) {
            // gli elementi possono essere passcode o oggetti {id,...}
            put(id && typeof id === 'object' ? id.id : id, status);
          });
        }
      });
      if (!sawBucket) {
        Object.keys(src).forEach(function (k) {
          if (/^\d+$/.test(k)) {
            var v = src[k];
            put(k, v && typeof v === 'object' ? (v.status != null ? v.status : v.limit) : v);
          }
        });
      }
    }
    return { map: map, meta: meta };
  }

  function banStatusOf(id, banMap) { return (banMap && banMap[Number(id)]) || null; }
  function copyLimitOf(id, banMap) {
    var s = banStatusOf(id, banMap);
    return s === 'Forbidden' ? 0 : s === 'Limited' ? 1 : s === 'Semi-Limited' ? 2 : LIMITS.copiesMax;
  }

  // presets.json: array (contratto) oppure {presets:[...]}
  function normalizePresets(raw) {
    var arr = Array.isArray(raw) ? raw : (raw && raw.presets) || [];
    return arr.filter(function (p) { return p && p.name; }).map(function (p, i) {
      return {
        id: p.id != null ? String(p.id) : 'preset-' + i,
        name: String(p.name),
        source: p.source || '',
        note: p.note || p.description || '',
        main: toIdArray(p.main), extra: toIdArray(p.extra), side: toIdArray(p.side)
      };
    });
  }
  function toIdArray(a) {
    return (Array.isArray(a) ? a : []).map(Number).filter(function (n) { return isFinite(n) && n > 0; });
  }

  /* ---------- tipi carta ---------- */
  function isExtraDeckCard(card) {
    if (!card) return false;
    var t = (card.type + ' ' + card.frameType).toLowerCase();
    return t.indexOf('fusion') >= 0 || t.indexOf('synchro') >= 0;
  }
  function isMonster(card) {
    if (!card) return false;
    var t = (card.type + ' ' + card.frameType).toLowerCase();
    return t.indexOf('monster') >= 0 || isExtraDeckCard(card) ||
      ['effect', 'normal', 'ritual', 'tuner', 'flip', 'spirit', 'union', 'gemini', 'toon'].indexOf(String(card.frameType).toLowerCase()) >= 0;
  }
  function cardKind(card) { // 'Mostro' | 'Magia' | 'Trappola' | 'Altro'
    if (!card) return 'Altro';
    var t = (card.type + ' ' + card.frameType).toLowerCase();
    if (t.indexOf('spell') >= 0) return 'Magia';
    if (t.indexOf('trap') >= 0) return 'Trappola';
    if (isMonster(card)) return 'Mostro';
    return 'Altro';
  }

  /* ---------- mazzi ---------- */
  function emptyDeck(name) {
    return { id: null, name: name || 'Nuovo mazzo', main: [], extra: [], side: [], updatedAt: null };
  }
  function cloneDeck(deck, newName) {
    return {
      id: null,
      name: newName || deck.name,
      main: (deck.main || []).slice(), extra: (deck.extra || []).slice(), side: (deck.side || []).slice(),
      updatedAt: null
    };
  }
  function countCopies(deck) {
    var counts = {};
    ['main', 'extra', 'side'].forEach(function (zone) {
      (deck[zone] || []).forEach(function (id) { counts[id] = (counts[id] || 0) + 1; });
    });
    return counts;
  }
  function grouped(ids, byId) {
    var counts = {}, order = [];
    (ids || []).forEach(function (id) {
      if (!counts[id]) { counts[id] = 0; order.push(id); }
      counts[id]++;
    });
    return order.map(function (id) {
      return { id: Number(id), count: counts[id], card: byId ? byId[id] || null : null };
    }).sort(function (a, b) {
      var ka = a.card ? cardKind(a.card) : 'Altro', kb = b.card ? cardKind(b.card) : 'Altro';
      var rank = { Mostro: 0, Magia: 1, Trappola: 2, Altro: 3 };
      if (rank[ka] !== rank[kb]) return rank[ka] - rank[kb];
      var na = a.card ? a.card.name : String(a.id), nb = b.card ? b.card.name : String(b.id);
      return na.localeCompare(nb);
    });
  }

  /* Legalità Edison: Main 40-60, Extra 0-15 (solo Fusion/Synchro),
     Side 0-15, copie totali (Main+Extra+Side) entro banlist.
     Ritorna {legal, errors:[string], counts:{main,extra,side}} */
  function validateDeck(deck, byId, banMap) {
    var errors = [];
    var main = deck.main || [], extra = deck.extra || [], side = deck.side || [];
    if (main.length < LIMITS.mainMin) errors.push('Main Deck: ' + main.length + ' carte, ne servono almeno ' + LIMITS.mainMin + ' (mancano ' + (LIMITS.mainMin - main.length) + ').');
    if (main.length > LIMITS.mainMax) errors.push('Main Deck: ' + main.length + ' carte, massimo ' + LIMITS.mainMax + ' (togli ' + (main.length - LIMITS.mainMax) + ').');
    if (extra.length > LIMITS.extraMax) errors.push('Extra Deck: ' + extra.length + ' carte, massimo ' + LIMITS.extraMax + '.');
    if (side.length > LIMITS.sideMax) errors.push('Side Deck: ' + side.length + ' carte, massimo ' + LIMITS.sideMax + '.');

    extra.forEach(function (id) {
      var c = byId && byId[id];
      if (c && !isExtraDeckCard(c)) errors.push('Extra Deck: "' + c.name + '" non è Fusion/Synchro, va nel Main o nel Side.');
    });
    main.concat(side).forEach(function (id) {
      var c = byId && byId[id];
      if (c && isExtraDeckCard(c)) errors.push('"' + c.name + '" è Fusion/Synchro: va nell\'Extra Deck, non in Main/Side.');
    });

    var counts = countCopies(deck);
    Object.keys(counts).forEach(function (id) {
      var limit = copyLimitOf(id, banMap);
      var c = byId && byId[id];
      var label = c ? '"' + c.name + '"' : 'Carta ' + id;
      if (counts[id] > limit) {
        var status = banStatusOf(id, banMap);
        errors.push(label + ': ' + counts[id] + ' copie in totale (Main+Extra+Side), massimo ' + limit +
          (status ? ' (' + status + ')' : '') + '.');
      }
      if (!c && byId) errors.push('Carta ' + id + ': non presente nel catalogo Edison caricato.');
    });
    // deduplica errori identici (stessa carta ripetuta)
    errors = errors.filter(function (e, i) { return errors.indexOf(e) === i; });
    return {
      legal: errors.length === 0,
      errors: errors,
      counts: { main: main.length, extra: extra.length, side: side.length }
    };
  }

  /* Può aggiungere 1 copia in zone? Ritorna {ok, reason} senza mutare. */
  function canAdd(deck, card, zone, banMap) {
    if (!card) return { ok: false, reason: 'Carta sconosciuta.' };
    if (zone === 'extra' && !isExtraDeckCard(card)) return { ok: false, reason: '"' + card.name + '" non è Fusion/Synchro: non può andare nell\'Extra.' };
    if (zone !== 'extra' && isExtraDeckCard(card)) return { ok: false, reason: '"' + card.name + '" è Fusion/Synchro: va nell\'Extra.' };
    if (zone === 'main' && deck.main.length >= LIMITS.mainMax) return { ok: false, reason: 'Main Deck pieno (' + LIMITS.mainMax + ').' };
    if (zone === 'extra' && deck.extra.length >= LIMITS.extraMax) return { ok: false, reason: 'Extra Deck pieno (' + LIMITS.extraMax + ').' };
    if (zone === 'side' && deck.side.length >= LIMITS.sideMax) return { ok: false, reason: 'Side Deck pieno (' + LIMITS.sideMax + ').' };
    var total = countCopies(deck)[card.id] || 0;
    var limit = copyLimitOf(card.id, banMap);
    if (total >= limit) {
      var s = banStatusOf(card.id, banMap);
      return { ok: false, reason: '"' + card.name + '": già ' + total + '/' + limit + ' copie' + (s ? ' (' + s + ')' : '') + '.' };
    }
    return { ok: true, reason: '' };
  }

  /* ---------- statistiche ---------- */
  function deckStats(deck, byId) {
    var stats = {
      main: (deck.main || []).length, extra: (deck.extra || []).length, side: (deck.side || []).length,
      kinds: { Mostro: 0, Magia: 0, Trappola: 0, Altro: 0 },
      attributes: {}, races: {}, levels: {}, curve: {}, monsters: 0, avgLevel: null
    };
    var levelSum = 0, levelN = 0;
    (deck.main || []).forEach(function (id) {
      var c = byId && byId[id];
      if (!c) { stats.kinds.Altro++; return; }
      stats.kinds[cardKind(c)]++;
      if (isMonster(c)) {
        stats.monsters++;
        if (c.attribute) stats.attributes[c.attribute] = (stats.attributes[c.attribute] || 0) + 1;
        if (c.race) stats.races[c.race] = (stats.races[c.race] || 0) + 1;
        if (c.level != null) {
          stats.levels[c.level] = (stats.levels[c.level] || 0) + 1;
          var bucket = c.level <= 4 ? '1-4' : c.level <= 6 ? '5-6' : '7+';
          stats.curve[bucket] = (stats.curve[bucket] || 0) + 1;
          levelSum += c.level; levelN++;
        }
      }
    });
    if (levelN) stats.avgLevel = Math.round((levelSum / levelN) * 100) / 100;
    return stats;
  }

  /* ---------- probabilità ipergeometriche ---------- */
  function logChoose(n, k) {
    if (k < 0 || k > n) return -Infinity;
    k = Math.min(k, n - k);
    var s = 0;
    for (var i = 1; i <= k; i++) s += Math.log(n - k + i) - Math.log(i);
    return s;
  }
  function choose(n, k) { return Math.exp(logChoose(n, k)); }
  // P(esattamente k successi pescando hand da deck con copies successi)
  function hypergeometricExactly(deckSize, copies, handSize, k) {
    if (deckSize <= 0 || handSize < 0 || handSize > deckSize) return 0;
    return Math.exp(logChoose(copies, k) + logChoose(deckSize - copies, handSize - k) - logChoose(deckSize, handSize));
  }
  function hypergeometricAtLeast(deckSize, copies, handSize, atLeast) {
    var p = 0;
    for (var k = atLeast; k <= Math.min(copies, handSize); k++) p += hypergeometricExactly(deckSize, copies, handSize, k);
    return Math.min(1, Math.max(0, p));
  }
  // Probabilità di apertura per una carta: {exactly:[p0,p1,...], atLeast1}
  function openingOdds(deckSize, copies, handSize) {
    var exactly = [];
    for (var k = 0; k <= Math.min(copies, handSize); k++) exactly.push(hypergeometricExactly(deckSize, copies, handSize, k));
    return { exactly: exactly, atLeast1: hypergeometricAtLeast(deckSize, copies, handSize, 1) };
  }

  function shuffle(arr, rng) {
    var a = arr.slice(), r = rng || Math.random;
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function drawHand(mainIds, handSize, rng) {
    var shuffled = shuffle(mainIds || [], rng);
    return { hand: shuffled.slice(0, handSize), rest: shuffled.slice(handSize) };
  }

  /* ---------- ricerca / filtri catalogo ---------- */
  function filterCards(cards, f, banMap) {
    f = f || {};
    var q = (f.query || '').trim().toLowerCase();
    return (cards || []).filter(function (c) {
      if (q && c.name.toLowerCase().indexOf(q) < 0 && (c.desc || '').toLowerCase().indexOf(q) < 0 &&
          (c.archetype || '').toLowerCase().indexOf(q) < 0) return false;
      if (f.type && (c.type + ' ' + c.frameType).toLowerCase().indexOf(String(f.type).toLowerCase()) < 0) return false;
      if (f.attribute && c.attribute !== f.attribute) return false;
      if (f.race && c.race !== f.race) return false;
      if (f.level != null && f.level !== '' && c.level !== Number(f.level)) return false;
      if (f.atkMin != null && f.atkMin !== '' && (c.atk == null || c.atk < Number(f.atkMin))) return false;
      if (f.defMin != null && f.defMin !== '' && (c.def == null || c.def < Number(f.defMin))) return false;
      if (f.ban) {
        var s = banStatusOf(c.id, banMap);
        if (f.ban === 'any' && !s) return false;
        if (f.ban !== 'any' && s !== f.ban) return false;
      }
      return true;
    });
  }
  function sortCards(cards, sort) {
    var arr = cards.slice();
    var byName = function (a, b) { return a.name.localeCompare(b.name); };
    if (sort === 'atk') arr.sort(function (a, b) { return (b.atk == null ? -1 : b.atk) - (a.atk == null ? -1 : a.atk) || byName(a, b); });
    else if (sort === 'def') arr.sort(function (a, b) { return (b.def == null ? -1 : b.def) - (a.def == null ? -1 : a.def) || byName(a, b); });
    else if (sort === 'level') arr.sort(function (a, b) { return (b.level == null ? -1 : b.level) - (a.level == null ? -1 : a.level) || byName(a, b); });
    else arr.sort(byName);
    return arr;
  }

  /* ---------- .ydk ---------- */
  function toYdk(deck) {
    var lines = ['#created by Edison Deck Manager (fan app)', '#main'];
    (deck.main || []).forEach(function (id) { lines.push(String(id)); });
    lines.push('#extra');
    (deck.extra || []).forEach(function (id) { lines.push(String(id)); });
    lines.push('!side');
    (deck.side || []).forEach(function (id) { lines.push(String(id)); });
    return lines.join('\n') + '\n';
  }
  function parseYdk(text) {
    var deck = emptyDeck('Mazzo importato (.ydk)');
    var zone = 'main', sawSection = false;
    String(text || '').split(/\r?\n/).forEach(function (raw) {
      var line = raw.trim();
      if (!line) return;
      var low = line.toLowerCase();
      if (low === '#main') { zone = 'main'; sawSection = true; return; }
      if (low === '#extra') { zone = 'extra'; sawSection = true; return; }
      if (low === '!side' || low === '#side') { zone = 'side'; sawSection = true; return; }
      if (line[0] === '#' || line[0] === '!') return; // commenti
      var n = parseInt(line, 10);
      if (isFinite(n) && n > 0 && /^\d+$/.test(line)) deck[zone].push(n);
    });
    if (!sawSection && deck.main.length === 0) throw new Error('File .ydk non riconosciuto: nessuna sezione #main/#extra/!side né passcode.');
    return deck;
  }

  /* ---------- export/import testuale ----------
     Formato nostro (rileggibile anche da umani):
       # Nome mazzo
       Main Deck (40)
       3x Nome Carta
       Extra Deck (15)
       1x ...
       Side Deck (15)
       2x ...
     Import accetta anche "3 Nome", "Nome x3", passcode nudi, sezioni
     Main/Extra/Side in varie forme. Ritorna {deck, unknown:[nomi]}. */
  function toTextDeck(deck, byId) {
    function section(title, ids) {
      var out = [title + ' (' + ids.length + ')'];
      grouped(ids, byId).forEach(function (g) {
        out.push(g.count + 'x ' + (g.card ? g.card.name : 'Carta ' + g.id));
      });
      return out;
    }
    return ['# ' + deck.name, '']
      .concat(section('Main Deck', deck.main || []), [''])
      .concat(section('Extra Deck', deck.extra || []), [''])
      .concat(section('Side Deck', deck.side || []))
      .join('\n') + '\n';
  }
  function parseTextDeck(text, cards) {
    var byName = {};
    (cards || []).forEach(function (c) { byName[c.name.toLowerCase()] = c; });
    var deck = emptyDeck('Mazzo importato (testo)');
    var unknown = [], zone = 'main';
    String(text || '').split(/\r?\n/).forEach(function (raw) {
      var line = raw.trim();
      if (!line) return;
      if (line[0] === '#') {
        var title = line.replace(/^#+\s*/, '');
        if (title && deck.name === 'Mazzo importato (testo)') deck.name = title;
        return;
      }
      var low = line.toLowerCase().replace(/[:()0-9\s]+$/, '');
      if (/^(main( deck)?|mazzo principale)$/.test(low)) { zone = 'main'; return; }
      if (/^(extra( deck)?)$/.test(low)) { zone = 'extra'; return; }
      if (/^(side( deck)?)$/.test(low)) { zone = 'side'; return; }
      if (low === '!side') { zone = 'side'; return; }
      if (/^\d+$/.test(line)) { deck[zone].push(Number(line)); return; } // passcode nudo
      var count = 1, name = line, m;
      if ((m = line.match(/^(\d+)\s*[x×]?\s+(.+)$/))) { count = Number(m[1]); name = m[2].trim(); }
      else if ((m = line.match(/^(.+?)\s*[x×]\s*(\d+)$/))) { name = m[1].trim(); count = Number(m[2]); }
      var card = byName[name.toLowerCase()];
      if (!card) { unknown.push(name); return; }
      for (var i = 0; i < count; i++) deck[zone].push(card.id);
    });
    return { deck: deck, unknown: unknown };
  }

  /* ---------- backup JSON ---------- */
  function makeBackup(decks) {
    return { app: 'edison-deck-manager', version: 1, exportedAt: new Date().toISOString(), decks: decks || [] };
  }
  function parseBackup(raw) {
    var obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
    var arr = Array.isArray(obj) ? obj : obj && obj.decks;
    if (!Array.isArray(arr)) throw new Error('Backup non riconosciuto: manca la lista "decks".');
    return arr.filter(function (d) { return d && d.name; }).map(function (d) {
      return {
        id: null, name: String(d.name),
        main: toIdArray(d.main), extra: toIdArray(d.extra), side: toIdArray(d.side),
        updatedAt: d.updatedAt || null
      };
    });
  }

  return {
    LIMITS: LIMITS,
    normalizeCards: normalizeCards, cardsById: cardsById,
    normalizeBanlist: normalizeBanlist, banStatusOf: banStatusOf, copyLimitOf: copyLimitOf,
    normalizePresets: normalizePresets,
    isExtraDeckCard: isExtraDeckCard, isMonster: isMonster, cardKind: cardKind,
    emptyDeck: emptyDeck, cloneDeck: cloneDeck, countCopies: countCopies, grouped: grouped,
    validateDeck: validateDeck, canAdd: canAdd, deckStats: deckStats,
    choose: choose, hypergeometricExactly: hypergeometricExactly,
    hypergeometricAtLeast: hypergeometricAtLeast, openingOdds: openingOdds,
    shuffle: shuffle, drawHand: drawHand,
    filterCards: filterCards, sortCards: sortCards,
    toYdk: toYdk, parseYdk: parseYdk,
    toTextDeck: toTextDeck, parseTextDeck: parseTextDeck,
    makeBackup: makeBackup, parseBackup: parseBackup
  };
});
