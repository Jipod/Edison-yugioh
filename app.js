/* Edison Deck Manager — UI. Logica pura in logic.js (window.EdisonLogic). */
(function () {
  'use strict';
  var L = window.EdisonLogic;
  var CACHE_NAME = 'edison-deck-v4';
  var LS_DECKS = 'edison-decks-v1';
  var LS_ACTIVE = 'edison-active-deck-v1';
  var PAGE = 60;

  var state = {
    cards: [], byId: {}, banMap: {}, banMeta: {}, presets: [],
    dataBase: null, imageBases: ['./images/'], isSample: false,
    decks: [], activeId: null,
    catalogShown: PAGE, catalogFiltered: [],
    hand: [], handRest: [], openPresetId: null
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var toastTimer = null;
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 3400);
  }
  function uid() { return 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function activeDeck() {
    return state.decks.find(function (d) { return d.id === state.activeId; }) || state.decks[0] || null;
  }

  /* ---------- persistenza mazzi ---------- */
  function saveDecks() {
    try {
      localStorage.setItem(LS_DECKS, JSON.stringify(state.decks));
      localStorage.setItem(LS_ACTIVE, state.activeId || '');
    } catch (e) { toast('Salvataggio locale fallito: ' + e.message); }
  }
  function loadDecks() {
    try {
      state.decks = JSON.parse(localStorage.getItem(LS_DECKS) || '[]');
      state.activeId = localStorage.getItem(LS_ACTIVE) || null;
    } catch (e) { state.decks = []; }
    if (!Array.isArray(state.decks) || state.decks.length === 0) {
      var d = L.emptyDeck('Il mio mazzo Edison'); d.id = uid();
      state.decks = [d]; state.activeId = d.id; saveDecks();
    }
    if (!state.decks.some(function (d) { return d.id === state.activeId; })) state.activeId = state.decks[0].id;
  }
  function addDeck(deck, makeActive) {
    deck.id = uid(); deck.updatedAt = new Date().toISOString();
    state.decks.push(deck);
    if (makeActive !== false) state.activeId = deck.id;
    saveDecks(); renderAll();
    return deck;
  }

  /* ---------- caricamento dati ----------
     Ordine: ../data/ (layout fase1: app/ e data/ fratelli) → ./data/ (deploy piatto)
     → ./sample/ (campione dev, dichiarato in UI). */
  function fetchJson(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(r.status + ' ' + url);
      return r.json();
    });
  }
  function tryBases(bases, file) {
    if (!bases.length) return Promise.reject(new Error('nessuna base per ' + file));
    return fetchJson(bases[0] + file).then(function (json) {
      return { json: json, base: bases[0] };
    }).catch(function () { return tryBases(bases.slice(1), file); });
  }
  function imageBasesFor(base) {
    if (base === '../data/') return ['../data/images/', '../images/', './images/', './data/images/'];
    if (base === './data/') return ['./data/images/', './images/', '../data/images/', '../images/'];
    return ['./images/', '../data/images/', './data/images/'];
  }
  function loadData() {
    var realBases = ['../data/', './data/'];
    return tryBases(realBases, 'cards.json').then(function (res) {
      state.isSample = false; state.dataBase = res.base;
      state.cards = L.normalizeCards(res.json);
      return Promise.all([
        fetchJson(res.base + 'banlist.json').catch(function () { return null; }),
        fetchJson(res.base + 'presets.json').catch(function () { return null; })
      ]);
    }).catch(function () {
      state.isSample = true; state.dataBase = './sample/';
      return Promise.all([
        fetchJson('./sample/cards.json'), fetchJson('./sample/banlist.json'), fetchJson('./sample/presets.json')
      ]).then(function (r) {
        state.cards = L.normalizeCards(r[0]);
        return [r[1], r[2]];
      });
    }).then(function (pair) {
      var ban = L.normalizeBanlist(pair[0]);
      state.banMap = ban.map; state.banMeta = ban.meta;
      state.presets = L.normalizePresets(pair[1]);
      state.byId = L.cardsById(state.cards);
      state.imageBases = imageBasesFor(state.dataBase);
      var pill = $('dataStatus');
      if (state.isSample) {
        pill.textContent = '⚠️ Dati campione dev (' + state.cards.length + ' carte finte)';
        pill.className = 'pill dev';
        $('devBanner').hidden = false;
      } else {
        pill.textContent = state.cards.length.toLocaleString('it-IT') + ' carte Edison · ' +
          Object.keys(state.banMap).length + ' in banlist · ' + state.presets.length + ' preset';
        pill.className = 'pill ok';
      }
    }).catch(function (err) {
      $('dataStatus').textContent = 'Errore caricamento dati: ' + err.message;
      $('dataStatus').className = 'pill dev';
    });
  }

  /* ---------- immagini con fallback testuale ---------- */
  function artHtml(card, cls) {
    var status = L.banStatusOf(card.id, state.banMap);
    var badge = status ? '<span class="badge ' + esc(status) + '">' + esc(status) + '</span>' : '';
    var stats = L.isMonster(card)
      ? (card.level != null ? 'Liv. ' + card.level + ' · ' : '') +
        (card.atk != null ? 'ATK ' + card.atk : '') + (card.def != null ? ' / DEF ' + card.def : '')
      : esc(card.race || card.type);
    var embedded = window.EDISON_IMAGES && window.EDISON_IMAGES[String(card.id)];
    return '<div class="' + cls + '" data-open-card="' + card.id + '" role="button" aria-label="Dettaglio ' + esc(card.name) + '">' +
      badge +
      (embedded
        ? '<img alt="' + esc(card.name) + '" loading="lazy" data-card-img="' + card.id + '" src="' + embedded + '">'
        : '<div class="art-fallback"><strong>' + esc(card.name) + '</strong>' +
          esc(card.type) + (card.attribute ? ' · ' + esc(card.attribute) : '') + '<br>' + esc(stats) +
          '<br><span class="muted">immagine non incorporata (solo preset)</span></div>') +
      '</div>';
  }
  function wireImages(root) {
    root.querySelectorAll('img[data-card-img]').forEach(function (img) {
      var id = img.getAttribute('data-card-img');
      var idx = 0;
      img.addEventListener('error', function () {
        idx++;
        if (idx < state.imageBases.length) img.src = state.imageBases[idx] + id + '.webp';
        else {
          img.hidden = true;
          var fb = img.parentElement.querySelector('.art-fallback');
          if (fb) fb.hidden = false;
        }
      });
    });
  }
  function thumbHtml(id) {
    var embedded = window.EDISON_IMAGES && window.EDISON_IMAGES[String(id)];
    var card = state.byId[id];
    return embedded
      ? '<img class="zone-thumb" alt="" loading="lazy" src="' + embedded + '">'
      : '<span class="zone-thumb zone-thumb-text" aria-hidden="true">' + esc(card ? card.name.slice(0, 2).toUpperCase() : '?') + '</span>';
  }
  function presetCoverHtml(p) {
    var seen = {}, ids = [];
    p.main.concat(p.extra).forEach(function (id) {
      if (!seen[id] && window.EDISON_IMAGES && window.EDISON_IMAGES[String(id)]) {
        seen[id] = 1; if (ids.length < 5) ids.push(id);
      }
    });
    if (!ids.length) return '';
    return '<div class="preset-cover" aria-hidden="true">' + ids.map(function (id, i) {
      return '<img alt="" loading="lazy" style="--i:' + i + '" src="' + window.EDISON_IMAGES[String(id)] + '">';
    }).join('') + '</div>';
  }
  function cardSub(card) {
    var bits = [card.type];
    if (card.attribute) bits.push(card.attribute);
    if (card.race && L.isMonster(card)) bits.push(card.race);
    if (card.level != null) bits.push('Liv. ' + card.level);
    if (card.atk != null) bits.push(card.atk + '/' + (card.def == null ? '?' : card.def));
    return bits.filter(Boolean).join(' · ');
  }

  /* ---------- catalogo ---------- */
  function populateFilterOptions() {
    function fill(id, values) {
      var sel = $(id), cur = sel.value;
      sel.innerHTML = '<option value="">' + (id === 'fLevel' ? 'Tutti' : 'Tutte/Tutti') + '</option>' +
        values.map(function (v) { return '<option value="' + esc(v) + '">' + esc(v) + '</option>'; }).join('');
      sel.value = cur;
    }
    function uniq(key) {
      var s = {};
      state.cards.forEach(function (c) { if (c[key] !== '' && c[key] != null) s[c[key]] = 1; });
      return Object.keys(s).sort();
    }
    fill('fAttribute', uniq('attribute'));
    fill('fRace', uniq('race'));
    fill('fLevel', uniq('level').sort(function (a, b) { return a - b; }));
  }
  function currentFilters() {
    return {
      query: $('fQuery').value, type: $('fType').value, attribute: $('fAttribute').value,
      race: $('fRace').value, level: $('fLevel').value,
      atkMin: $('fAtk').value, defMin: $('fDef').value, ban: $('fBan').value
    };
  }
  function renderCatalog(resetPage) {
    if (resetPage) state.catalogShown = PAGE;
    var filtered = L.sortCards(L.filterCards(state.cards, currentFilters(), state.banMap),
      $('fSort').value === 'images' ? 'name' : $('fSort').value);
    if ($('fSort').value === 'images') {
      filtered.sort(function (a, b) {
        var ai = window.EDISON_IMAGES && window.EDISON_IMAGES[String(a.id)] ? 0 : 1;
        var bi = window.EDISON_IMAGES && window.EDISON_IMAGES[String(b.id)] ? 0 : 1;
        return ai - bi || a.name.localeCompare(b.name);
      });
    }
    state.catalogFiltered = filtered;
    $('catalogCount').textContent = filtered.length.toLocaleString('it-IT') + ' carte' +
      (filtered.length > state.catalogShown ? ' (mostrate ' + state.catalogShown + ')' : '');
    var deck = activeDeck();
    $('activeDeckNameCatalog').textContent = deck ? deck.name : '—';
    var grid = $('catalogGrid');
    grid.innerHTML = filtered.slice(0, state.catalogShown).map(function (card) {
      var extra = L.isExtraDeckCard(card);
      var copies = deck ? (L.countCopies(deck)[card.id] || 0) : 0;
      var limit = L.copyLimitOf(card.id, state.banMap);
      return '<article class="card-tile">' + artHtml(card, 'art') +
        '<div class="card-meta"><span class="name" data-open-card="' + card.id + '">' + esc(card.name) + '</span>' +
        '<span class="sub">' + esc(cardSub(card)) + '</span>' +
        '<span class="sub">Nel mazzo: ' + copies + '/' + limit + '</span></div>' +
        '<div class="card-actions">' +
        (extra ? '' : '<button class="btn small" data-add="main" data-id="' + card.id + '">+Main</button>') +
        (extra ? '<button class="btn small" data-add="extra" data-id="' + card.id + '">+Extra</button>' : '') +
        '<button class="btn small ghost" data-add="side" data-id="' + card.id + '"' + (extra ? ' disabled title="Fusion/Synchro: solo Extra"' : '') + '>+Side</button>' +
        '</div></article>';
    }).join('') || '<p class="empty">Nessuna carta con questi filtri.</p>';
    wireImages(grid);
    $('catalogMore').hidden = filtered.length <= state.catalogShown;
  }

  /* ---------- dettaglio carta (zoom chiudibile: X + tocco sfondo) ---------- */
  function openCard(id) {
    var card = state.byId[id];
    if (!card) { toast('Carta ' + id + ' non nel catalogo caricato.'); return; }
    var status = L.banStatusOf(card.id, state.banMap);
    var deck = activeDeck();
    var copies = deck ? (L.countCopies(deck)[card.id] || 0) : 0;
    var extra = L.isExtraDeckCard(card);
    $('modalBody').innerHTML = '<div class="modal-body-grid">' + artHtml(card, 'modal-art') +
      '<div><h2 id="modalName">' + esc(card.name) + '</h2>' +
      '<dl class="kv">' +
      '<dt>Tipo</dt><dd>' + esc(card.type || '—') + '</dd>' +
      (card.attribute ? '<dt>Attributo</dt><dd>' + esc(card.attribute) + '</dd>' : '') +
      (card.race ? '<dt>' + (L.isMonster(card) ? 'Razza' : 'Sottotipo') + '</dt><dd>' + esc(card.race) + '</dd>' : '') +
      (card.level != null ? '<dt>Livello</dt><dd>' + card.level + '</dd>' : '') +
      (card.atk != null ? '<dt>ATK / DEF</dt><dd>' + card.atk + ' / ' + (card.def == null ? '?' : card.def) + '</dd>' : '') +
      (card.archetype ? '<dt>Archetipo</dt><dd>' + esc(card.archetype) + '</dd>' : '') +
      '<dt>Banlist</dt><dd>' + (status ? esc(status) + ' (max ' + L.copyLimitOf(card.id, state.banMap) + ')' : 'Nessuna restrizione (max 3)') + '</dd>' +
      '<dt>Passcode</dt><dd>' + card.id + '</dd>' +
      '<dt>Nel mazzo attivo</dt><dd>' + copies + ' copie</dd></dl>' +
      '<div class="modal-desc">' + esc(card.desc || 'Nessun testo disponibile.') + '</div>' +
      '<div class="row wrap" style="margin-top:.8rem">' +
      (extra ? '<button class="btn" data-add="extra" data-id="' + card.id + '">+ Extra</button>'
             : '<button class="btn" data-add="main" data-id="' + card.id + '">+ Main</button>' +
               '<button class="btn ghost" data-add="side" data-id="' + card.id + '">+ Side</button>') +
      '</div></div></div>';
    wireImages($('modalBody'));
    $('cardModal').hidden = false;
  }
  function closeCard() { $('cardModal').hidden = true; }

  /* ---------- mazzi ---------- */
  function renderDeckSelect() {
    $('deckSelect').innerHTML = state.decks.map(function (d) {
      return '<option value="' + esc(d.id) + '"' + (d.id === state.activeId ? ' selected' : '') + '>' + esc(d.name) + '</option>';
    }).join('');
  }
  function zoneHtml(ids, zone) {
    var groups = L.grouped(ids, state.byId);
    if (!groups.length) return '<li class="empty">Vuoto — aggiungi carte dal Catalogo.</li>';
    return groups.map(function (g) {
      var name = g.card ? g.card.name : 'Carta ' + g.id + ' (fuori catalogo)';
      var status = L.banStatusOf(g.id, state.banMap);
      return '<li>' + thumbHtml(g.id) + '<span class="copies">' + g.count + '×</span>' +
        '<span class="nm" data-open-card="' + g.id + '">' + esc(name) +
        (status ? ' <span class="muted">(' + esc(status) + ')</span>' : '') + '</span>' +
        '<button class="mini" data-remove="' + zone + '" data-id="' + g.id + '" aria-label="Togli una copia">−</button>' +
        '<button class="mini" data-add="' + zone + '" data-id="' + g.id + '" aria-label="Aggiungi una copia">+</button></li>';
    }).join('');
  }
  function barRow(label, value, max) {
    var pct = max ? Math.round(value / max * 100) : 0;
    return '<div class="bar-row"><span>' + esc(label) + '</span><span class="bar"><i style="width:' + pct + '%"></i></span><span>' + value + '</span></div>';
  }
  function renderStats(deck) {
    var s = L.deckStats(deck, state.byId);
    var html = '<h3>Tipi (Main)</h3>' +
      ['Mostro', 'Magia', 'Trappola'].map(function (k) { return barRow(k, s.kinds[k], Math.max(1, s.main)); }).join('') +
      '<h3>Curva livelli mostri</h3>' +
      ['1-4', '5-6', '7+'].map(function (k) { return barRow('Liv. ' + k, s.curve[k] || 0, Math.max(1, s.monsters)); }).join('') +
      '<p class="hint">Mostri: ' + s.monsters + (s.avgLevel != null ? ' · livello medio ' + s.avgLevel : '') + '</p>';
    var attrs = Object.keys(s.attributes).sort(function (a, b) { return s.attributes[b] - s.attributes[a]; });
    if (attrs.length) html += '<h3>Attributi</h3>' + attrs.map(function (a) {
      return barRow(a, s.attributes[a], Math.max(1, s.monsters));
    }).join('');
    var races = Object.keys(s.races).sort(function (a, b) { return s.races[b] - s.races[a]; }).slice(0, 6);
    if (races.length) html += '<h3>Razze principali</h3>' + races.map(function (r) {
      return barRow(r, s.races[r], Math.max(1, s.monsters));
    }).join('');
    $('deckStats').innerHTML = html;
  }
  function renderOdds(deck) {
    var groups = L.grouped(deck.main, state.byId);
    var sel = $('oddsCard'), cur = sel.value;
    sel.innerHTML = groups.map(function (g) {
      return '<option value="' + g.id + '">' + esc(g.card ? g.card.name : 'Carta ' + g.id) + ' (' + g.count + ' copie)</option>';
    }).join('') || '<option value="">Main vuoto</option>';
    if (cur && groups.some(function (g) { return String(g.id) === cur; })) sel.value = cur;
    var g = groups.find(function (x) { return String(x.id) === sel.value; });
    if (!g || deck.main.length === 0) { $('oddsOut').textContent = ''; return; }
    function fmt(hand) {
      var o = L.openingOdds(deck.main.length, g.count, hand);
      return 'Mano da ' + hand + ': almeno 1 copia ' + (o.atLeast1 * 100).toFixed(1) + '%' +
        ' · esattamente: ' + o.exactly.map(function (p, k) { return k + '→' + (p * 100).toFixed(1) + '%'; }).join('  ');
    }
    $('oddsOut').textContent = fmt(5) + '\n' + fmt(6) +
      '\n(Main da ' + deck.main.length + ', ' + g.count + ' copie — ipergeometrica, senza rimpiazzo)';
  }
  function renderDeck() {
    var deck = activeDeck();
    renderDeckSelect();
    if (!deck) return;
    var v = L.validateDeck(deck, state.byId, state.banMap);
    $('countMain').textContent = '(' + v.counts.main + '/40–60)';
    $('countExtra').textContent = '(' + v.counts.extra + '/15)';
    $('countSide').textContent = '(' + v.counts.side + '/15)';
    $('zoneMain').innerHTML = zoneHtml(deck.main, 'main');
    $('zoneExtra').innerHTML = zoneHtml(deck.extra, 'extra');
    $('zoneSide').innerHTML = zoneHtml(deck.side, 'side');
    var box = $('legality');
    if (v.legal) {
      box.className = 'legality ok';
      box.innerHTML = '✅ <strong>Mazzo legale Edison</strong> — Main ' + v.counts.main +
        ', Extra ' + v.counts.extra + ', Side ' + v.counts.side + '.';
    } else {
      box.className = 'legality bad';
      box.innerHTML = '⛔ <strong>Non ancora legale</strong> (' + v.errors.length + ' problemi):<ul>' +
        v.errors.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul>';
    }
    renderStats(deck);
    renderOdds(deck);
    $('simMyDeck').textContent = deck.name + ' (Main ' + deck.main.length + ' / Extra ' + deck.extra.length + ' / Side ' + deck.side.length + ')' +
      (v.legal ? ' — legale' : ' — ⚠️ non legale');
  }
  function mutateDeck(fn) {
    var deck = activeDeck(); if (!deck) return;
    fn(deck);
    deck.updatedAt = new Date().toISOString();
    saveDecks(); renderDeck(); renderCatalog(false);
  }
  function addToDeck(id, zone) {
    var card = state.byId[id];
    var deck = activeDeck();
    if (!card || !deck) return;
    var check = L.canAdd(deck, card, zone, state.banMap);
    if (!check.ok) { toast(check.reason); return; }
    mutateDeck(function (d) { d[zone].push(Number(id)); });
    toast(card.name + ' → ' + zone + ' (' + (L.countCopies(activeDeck())[id] || 0) + '/' + L.copyLimitOf(id, state.banMap) + ')');
  }
  function removeFromDeck(id, zone) {
    mutateDeck(function (d) {
      var i = d[zone].lastIndexOf(Number(id));
      if (i >= 0) d[zone].splice(i, 1);
    });
  }

  /* ---------- mano di prova ---------- */
  function renderHand() {
    $('handCards').innerHTML = state.hand.map(function (id) {
      var c = state.byId[id];
      var embedded = window.EDISON_IMAGES && window.EDISON_IMAGES[String(id)];
      return '<span class="hand-card" data-open-card="' + id + '">' +
        (embedded ? '<img alt="" src="' + embedded + '">' : '') +
        '<span>' + esc(c ? c.name : 'Carta ' + id) + '</span></span>';
    }).join('') || '<span class="muted">Nessuna mano pescata.</span>';
    $('handDraw').disabled = state.handRest.length === 0;
  }
  function drawOpening(n) {
    var deck = activeDeck();
    if (!deck || deck.main.length < n) { toast('Main troppo piccolo per pescare ' + n + '.'); return; }
    var r = L.drawHand(deck.main, n);
    state.hand = r.hand; state.handRest = r.rest;
    renderHand();
  }

  /* ---------- download / import ---------- */
  function download(filename, text, type) {
    var blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function safeName(name) { return name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') || 'mazzo'; }
  function importDeckText(text, sourceName) {
    var trimmed = String(text || '').trim();
    if (!trimmed) { toast('Niente da importare.'); return; }
    try {
      if (trimmed[0] === '{' || trimmed[0] === '[') {
        var decks = L.parseBackup(trimmed);
        decks.forEach(function (d) { d.id = uid(); state.decks.push(d); });
        if (decks.length) state.activeId = state.decks[state.decks.length - 1].id;
        saveDecks(); renderAll();
        toast('Backup ripristinato: ' + decks.length + ' mazzi aggiunti.');
        return;
      }
      var deck, unknown = [];
      if (/#main|#extra|!side/i.test(trimmed) || /^\d{5,}$/m.test(trimmed)) {
        deck = L.parseYdk(trimmed);
        if (sourceName) deck.name = sourceName.replace(/\.(ydk|txt)$/i, '');
      } else {
        var parsed = L.parseTextDeck(trimmed, state.cards);
        deck = parsed.deck; unknown = parsed.unknown;
      }
      addDeck(deck, true);
      var v = L.validateDeck(deck, state.byId, state.banMap);
      toast('Importato "' + deck.name + '" (Main ' + deck.main.length + ')' +
        (v.legal ? ' — legale ✅' : ' — ⚠️ ' + v.errors.length + ' problemi di legalità') +
        (unknown.length ? ' · nomi non riconosciuti: ' + unknown.join(', ') : ''));
    } catch (e) { toast('Import fallito: ' + e.message); }
  }

  /* ---------- preset ---------- */
  function renderPresets() {
    var list = $('presetList');
    if (!state.presets.length) {
      list.innerHTML = '<p class="empty">Nessun preset caricato (presets.json assente o vuoto).</p>';
      $('presetDetail').innerHTML = '';
      return;
    }
    list.innerHTML = state.presets.map(function (p) {
      var v = L.validateDeck(p, state.byId, state.banMap);
      return '<article class="preset">' + presetCoverHtml(p) + '<h3>' + esc(p.name) + '</h3>' +
        '<p class="hint">Main ' + p.main.length + ' · Extra ' + p.extra.length + ' · Side ' + p.side.length +
        (v.legal ? ' · ✅ legale' : ' · ⚠️ ' + v.errors.length + ' problemi') + '</p>' +
        (p.source ? '<p class="hint">Fonte: ' + esc(p.source) + '</p>' : '') +
        (p.note ? '<p class="hint">' + esc(p.note) + '</p>' : '') +
        '<div class="row wrap">' +
        '<button class="btn small ghost" data-preset-open="' + esc(p.id) + '">' +
        (state.openPresetId === p.id ? 'Chiudi' : 'Apri') + '</button>' +
        '<button class="btn small" data-preset-copy="' + esc(p.id) + '">Copia nei miei mazzi</button>' +
        '<button class="btn small ghost" data-preset-ydk="' + esc(p.id) + '">Esporta .ydk</button>' +
        '</div></article>';
    }).join('');
    var open = state.presets.find(function (p) { return p.id === state.openPresetId; });
    if (!open) { $('presetDetail').innerHTML = ''; return; }
    function readOnlyZone(title, ids) {
      var groups = L.grouped(ids, state.byId);
      return '<div class="zone"><h2>' + title + ' <span class="count">(' + ids.length + ')</span></h2><ul class="zone-list">' +
        (groups.map(function (g) {
          return '<li>' + thumbHtml(g.id) + '<span class="copies">' + g.count + '×</span><span class="nm" data-open-card="' + g.id + '">' +
            esc(g.card ? g.card.name : 'Carta ' + g.id) + '</span></li>';
        }).join('') || '<li class="empty">Vuoto</li>') + '</ul></div>';
    }
    var v = L.validateDeck(open, state.byId, state.banMap);
    $('presetDetail').innerHTML = '<h2 style="margin-top:1rem">' + esc(open.name) + '</h2>' +
      (open.source ? '<p class="hint">Fonte: ' + esc(open.source) + '</p>' : '') +
      (v.legal ? '<p class="hint">✅ Legale Edison.</p>'
               : '<div class="legality bad">⚠️<ul>' + v.errors.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul></div>') +
      '<div class="zones">' + readOnlyZone('Main', open.main) + readOnlyZone('Extra', open.extra) + readOnlyZone('Side', open.side) + '</div>';
    $('simBotDeck').textContent = state.presets.length + ' preset Edison giocabili';
  }

  /* ---------- offline / PWA ---------- */
  function shellUrls() {
    return ['./', './index.html', './styles.css', './logic.js', './app.js',
      './manifest.webmanifest', './icon.svg', './images-1.js', './images-2.js', './images-3.js',
      './simulator/public/index.html', './simulator/public/app.js', './simulator/public/style.css',
      './simulator/public/credits.html', './simulator/src/edison-engine.js', './simulator/src/bot.js', './simulator/src/chain-mode.js',
      './simulator/vendor/ocgcore-wasm/index.js', './simulator/vendor/ocgcore-wasm/chunk-6GYI7QPM.js',
      './simulator/vendor/ocgcore-wasm/chunk-L5TW24SS.js',
      './simulator/vendor/ocgcore-wasm/ocgcore.sync-QT457TNR.js',
      './simulator/vendor/ocgcore-wasm/ocgcore.sync-VACWSK37.js',
      './simulator/data/cards.json', './simulator/data/scripts-1.json',
      './simulator/data/scripts-2.json', './simulator/data/scripts-3.json',
      './simulator/data/decks.json', './simulator/data/banlist-2010-03.json',
      './simulator/data/manifest.json'];
  }
  function dataUrls() {
    var base = state.dataBase || './sample/';
    return [base + 'cards.json', base + 'banlist.json', base + 'presets.json'];
  }
  function presetImageIds() {
    var s = {};
    state.presets.forEach(function (p) {
      p.main.concat(p.extra, p.side).forEach(function (id) { s[id] = 1; });
    });
    return Object.keys(s);
  }
  function prepareOffline() {
    var out = $('offlineOut');
    if (!('caches' in window)) { out.textContent = 'Cache Storage non disponibile in questo browser/contesto (serve HTTPS o localhost).'; return; }
    out.textContent = 'Preparo la cache…';
    caches.open(CACHE_NAME).then(function (cache) {
      var stats = { shellOk: 0, shellFail: 0, dataOk: 0, dataFail: 0, imgOk: 0, imgFail: 0 };
      function put(url, kind) {
        return fetch(url).then(function (r) {
          if (!r.ok) throw new Error(r.status);
          return cache.put(url, r);
        }).then(function () { stats[kind + 'Ok']++; })
          .catch(function () { stats[kind + 'Fail']++; });
      }
      var jobs = shellUrls().map(function (u) { return put(u, 'shell'); })
        .concat(dataUrls().map(function (u) { return put(u, 'data'); }));
      return Promise.all(jobs).then(function () {
        // immagini preset: prova le basi in ordine, cache alla prima che risponde
        var ids = presetImageIds();
        return ids.reduce(function (chain, id) {
          return chain.then(function () {
            if (window.EDISON_IMAGES && window.EDISON_IMAGES[id]) { stats.imgOk++; return; }
            var bases = state.imageBases.slice();
            function attempt() {
              if (!bases.length) { stats.imgFail++; return Promise.resolve(); }
              var url = bases.shift() + id + '.webp';
              return fetch(url).then(function (r) {
                if (!r.ok) throw new Error(r.status);
                return cache.put(url, r);
              }).then(function () { stats.imgOk++; }).catch(attempt);
            }
            return attempt();
          });
        }, Promise.resolve()).then(function () { return stats; });
      });
    }).then(function (stats) {
      out.textContent = 'Preparazione completata.\n' +
        '• App (shell): ' + stats.shellOk + ' file in cache' + (stats.shellFail ? ' (' + stats.shellFail + ' mancanti)' : '') + '\n' +
        '• Dati (' + (state.isSample ? 'campione dev' : state.dataBase) + '): ' + stats.dataOk + '/3 file' + (stats.dataFail ? ' (' + stats.dataFail + ' mancanti)' : '') + '\n' +
        '• Immagini preset: ' + stats.imgOk + ' incorporate/in cache, ' + stats.imgFail + ' non trovate (per quelle userò il fallback testuale).\n' +
        'Ora: Aggiungi a Home, poi prova in modalità aereo.';
    }).catch(function (e) { out.textContent = 'Preparazione fallita: ' + e.message; });
  }
  function verifyOffline() {
    var out = $('offlineOut');
    if (!('caches' in window)) { out.textContent = 'Cache Storage non disponibile in questo browser/contesto.'; return; }
    caches.keys().then(function (names) {
      return Promise.all(names.map(function (name) {
        return caches.open(name).then(function (c) { return c.keys(); }).then(function (keys) {
          var cats = { shell: 0, data: 0, images: 0, other: 0 };
          keys.forEach(function (req) {
            var u = req.url;
            if (/\.webp($|\?)/.test(u)) cats.images++;
            else if (/(cards|banlist|presets)\.json/.test(u)) cats.data++;
            else if (/\.(html|css|js|webmanifest|svg|png)($|\?)|\/$/.test(u)) cats.shell++;
            else cats.other++;
          });
          return { name: name, total: keys.length, cats: cats };
        });
      }));
    }).then(function (rows) {
      if (!rows.length) { out.textContent = 'Nessuna cache presente. Tocca "Prepara offline" (serve HTTPS/localhost e service worker attivo).'; return; }
      var lines = rows.map(function (r) {
        return 'Cache "' + r.name + '": ' + r.total + ' voci — app ' + r.cats.shell +
          ', dati ' + r.cats.data + ', immagini ' + r.cats.images + ', altro ' + r.cats.other + '.';
      });
      var sw = ('serviceWorker' in navigator && navigator.serviceWorker.controller)
        ? 'Service worker: attivo e controlla questa pagina ✅'
        : 'Service worker: non sta controllando questa pagina (primo caricamento? ricarica, o contesto non sicuro).';
      var est = (navigator.storage && navigator.storage.estimate)
        ? navigator.storage.estimate().then(function (e) {
            return '\nSpazio usato stimato: ' + ((e.usage || 0) / 1048576).toFixed(1) + ' MB' +
              (e.quota ? ' su ~' + (e.quota / 1048576).toFixed(0) + ' MB disponibili' : '') + '.';
          })
        : Promise.resolve('');
      return est.then(function (extra) { out.textContent = lines.join('\n') + '\n' + sw + extra; });
    }).catch(function (e) { out.textContent = 'Verifica fallita: ' + e.message; });
  }

  /* ---------- simulatore: check dispositivo ---------- */
  function checkDevice() {
    var hasWasm = typeof WebAssembly === 'object';
    var hasJspi = hasWasm && typeof WebAssembly.Suspending === 'function' &&
      typeof WebAssembly.promising === 'function';
    $('simCheckOut').textContent =
      'WebAssembly: ' + (hasWasm ? '✅ presente' : '⛔ assente') + '\n' +
      'JSPI: ' + (hasJspi ? '✅ presente (non richiesto dalla build sync)' : 'non rilevato — ok, la build sync non lo richiede') + '\n' +
      'User agent: ' + navigator.userAgent;
    $('simEngine').textContent = hasWasm
      ? 'core EDOPro WASM pronto — apri il simulatore'
      : 'WebAssembly assente — motore non avviabile su questo browser';
  }

  /* ---------- eventi ---------- */
  function switchTab(name) {
    document.querySelectorAll('.tabs [data-tab]').forEach(function (b) {
      b.setAttribute('aria-selected', b.getAttribute('data-tab') === name ? 'true' : 'false');
    });
    ['catalogo', 'mazzi', 'preset', 'simulatore', 'offline'].forEach(function (t) {
      $('tab-' + t).hidden = t !== name;
    });
    window.scrollTo(0, 0);
  }
  function renderAll() { renderCatalog(false); renderDeck(); renderPresets(); }

  function wire() {
    document.querySelectorAll('.tabs [data-tab]').forEach(function (b) {
      b.addEventListener('click', function () { switchTab(b.getAttribute('data-tab')); });
    });
    ['fQuery', 'fType', 'fAttribute', 'fRace', 'fLevel', 'fAtk', 'fDef', 'fBan', 'fSort'].forEach(function (id) {
      $(id).addEventListener('input', function () { renderCatalog(true); });
      $(id).addEventListener('change', function () { renderCatalog(true); });
    });
    $('filters').addEventListener('submit', function (e) { e.preventDefault(); });
    $('fReset').addEventListener('click', function () {
      ['fQuery', 'fType', 'fAttribute', 'fRace', 'fLevel', 'fAtk', 'fDef', 'fBan'].forEach(function (id) { $(id).value = ''; });
      $('fSort').value = 'images'; renderCatalog(true);
    });
    $('catalogMore').addEventListener('click', function () {
      state.catalogShown += PAGE; renderCatalog(false);
    });

    document.body.addEventListener('click', function (e) {
      var add = e.target.closest('[data-add]');
      if (add && !add.disabled) { addToDeck(Number(add.getAttribute('data-id')), add.getAttribute('data-add')); return; }
      var rem = e.target.closest('[data-remove]');
      if (rem) { removeFromDeck(Number(rem.getAttribute('data-id')), rem.getAttribute('data-remove')); return; }
      var open = e.target.closest('[data-open-card]');
      if (open) { openCard(Number(open.getAttribute('data-open-card'))); return; }
      var pOpen = e.target.closest('[data-preset-open]');
      if (pOpen) {
        var pid = pOpen.getAttribute('data-preset-open');
        state.openPresetId = state.openPresetId === pid ? null : pid;
        renderPresets(); return;
      }
      var pCopy = e.target.closest('[data-preset-copy]');
      if (pCopy) {
        var p = state.presets.find(function (x) { return x.id === pCopy.getAttribute('data-preset-copy'); });
        if (p) { addDeck(L.cloneDeck(p, p.name + ' (copia)'), true); toast('Preset copiato nei tuoi mazzi.'); switchTab('mazzi'); }
        return;
      }
      var pYdk = e.target.closest('[data-preset-ydk]');
      if (pYdk) {
        var p2 = state.presets.find(function (x) { return x.id === pYdk.getAttribute('data-preset-ydk'); });
        if (p2) download(safeName(p2.name) + '.ydk', L.toYdk(p2));
        return;
      }
      if (e.target.closest('[data-close]')) closeCard();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeCard(); });

    $('deckSelect').addEventListener('change', function () {
      state.activeId = $('deckSelect').value; saveDecks();
      state.hand = []; state.handRest = []; renderHand();
      renderDeck(); renderCatalog(false);
    });
    $('deckNew').addEventListener('click', function () {
      var name = prompt('Nome del nuovo mazzo:', 'Mazzo Edison ' + (state.decks.length + 1));
      if (name) addDeck(L.emptyDeck(name.trim()), true);
    });
    $('deckDuplicate').addEventListener('click', function () {
      var d = activeDeck(); if (d) addDeck(L.cloneDeck(d, d.name + ' (copia)'), true);
    });
    $('deckRename').addEventListener('click', function () {
      var d = activeDeck(); if (!d) return;
      var name = prompt('Nuovo nome:', d.name);
      if (name && name.trim()) mutateDeck(function (x) { x.name = name.trim(); });
    });
    $('deckDelete').addEventListener('click', function () {
      var d = activeDeck(); if (!d) return;
      if (state.decks.length === 1) { toast('È l\'unico mazzo: creane un altro prima di eliminarlo.'); return; }
      if (!confirm('Eliminare "' + d.name + '"? (Fai un backup JSON se vuoi conservarlo)')) return;
      state.decks = state.decks.filter(function (x) { return x.id !== d.id; });
      state.activeId = state.decks[0].id; saveDecks(); renderAll();
    });

    $('hand5').addEventListener('click', function () { drawOpening(5); });
    $('hand6').addEventListener('click', function () { drawOpening(6); });
    $('handDraw').addEventListener('click', function () {
      if (state.handRest.length) { state.hand.push(state.handRest.shift()); renderHand(); }
    });
    $('oddsCard').addEventListener('change', function () { renderOdds(activeDeck()); });

    $('exportYdk').addEventListener('click', function () {
      var d = activeDeck(); if (d) download(safeName(d.name) + '.ydk', L.toYdk(d));
    });
    $('exportText').addEventListener('click', function () {
      var d = activeDeck(); if (d) download(safeName(d.name) + '.txt', L.toTextDeck(d, state.byId));
    });
    $('copyText').addEventListener('click', function () {
      var d = activeDeck(); if (!d) return;
      var text = L.toTextDeck(d, state.byId);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { toast('Lista copiata negli appunti.'); },
          function () { $('importText').value = text; toast('Copia non riuscita: testo messo nella casella import.'); });
      } else { $('importText').value = text; toast('Testo messo nella casella import (copialo da lì).'); }
    });
    $('importPaste').addEventListener('click', function () {
      importDeckText($('importText').value, null);
    });
    function readFile(input, cb) {
      var f = input.files && input.files[0];
      if (!f) return;
      f.text().then(function (text) { cb(text, f.name); })
        .catch(function (e) { toast('Lettura file fallita: ' + e.message); });
      input.value = '';
    }
    $('importFile').addEventListener('change', function () {
      readFile($('importFile'), function (text, name) { importDeckText(text, name); });
    });
    $('backupExport').addEventListener('click', function () {
      download('edison-mazzi-backup.json', JSON.stringify(L.makeBackup(state.decks), null, 2), 'application/json');
    });
    $('backupImport').addEventListener('change', function () {
      readFile($('backupImport'), function (text) { importDeckText(text, null); });
    });

    $('offlinePrepare').addEventListener('click', prepareOffline);
    $('offlineVerify').addEventListener('click', verifyOffline);
    var _sc=$('simCheck'); if(_sc) _sc.addEventListener('click', checkDevice);
  }

  /* ---------- avvio ---------- */
  loadDecks();
  wire();
  renderHand();
  loadData().then(function () {
    populateFilterOptions();
    renderAll();
  });
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('./sw.js').catch(function (e) {
      console.warn('Service worker non registrato:', e.message);
    });
  }
})();
