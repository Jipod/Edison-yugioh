#!/usr/bin/env python3
"""Genera simulator/data/*.json per il motore Edison (ocgcore-wasm).

Sorgenti (upstream clonati in locale, non versionati nel repo):
  - BabelCDB      /tmp/babel/cards.cdb      (datas + texts)
  - CardScripts   /tmp/cardscripts          (utility root + official/c<code>.lua)
Input nel repo:
  - data/cards.json    catalogo Edison completo (3.674 carte)
  - data/presets.json  18 mazzi preset
Output in simulator/data/:
  - cards-N.json    mappa passcode -> dati carta (catalogo + token/riferite)
  - scripts-N.json  mappa nome file -> sorgente Lua (utility + script carte)
  - decks.json      18 preset {slug: {name, main[], extra[], side[]}}
  - manifest.json   elenco dei chunk + conteggi (per il loader UI)
  - banlist-2010-03.json NON viene riscritta: solo verificata (43/70/19).

cards/scripts sono spezzati in chunk <= ~2,5 MB (push GitHub in pezzi,
caricamento progressivo). Ricomposizione in JS:
    const cards = Object.assign({}, ...await Promise.all(
      manifest.cards.map(f => fetch(f).then(r => r.json()))));
    const scripts = Object.assign({}, ...await Promise.all(
      manifest.scripts.map(f => fetch(f).then(r => r.json()))));

Uso: python3 simulator/tools/build-data.py [--cdb PATH] [--scripts DIR]
     [--repo DIR] [--out DIR] [--max-chunk BYTES]
"""
import argparse
import collections
import json
import os
import re
import sqlite3
import sys
import unicodedata

# Passcode nel catalogo data/cards.json che non esiste in BabelCDB:
# Barrel Dragon e' 81480461 nel catalogo, ma 81480460 in CDB e CardScripts.
# Generiamo la carta 81480461 come clone con alias=81480460 (+ copia script),
# cosi' un mazzo personale costruito dal catalogo resta giocabile.
CATALOG_CODE_FIXES = {81480461: 81480460}

# Carte senza script official proprio, con script equivalente upstream:
# Red-Eyes Darkness Metal Dragon (88264978) ha solo lo script pre-errata
# c88264988.lua, che e' anche il testo corretto per Edison (2010).
SCRIPT_FALLBACKS = {88264978: 88264988}

TYPE_TOKEN = 0x4000


def slugify(name):
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser()
    ap.add_argument("--cdb", default="/tmp/babel/cards.cdb")
    ap.add_argument("--scripts", default="/tmp/cardscripts")
    ap.add_argument("--repo", default=os.path.normpath(os.path.join(here, "..", "..")))
    ap.add_argument("--out", default=os.path.normpath(os.path.join(here, "..", "data")))
    ap.add_argument("--max-chunk", type=int, default=2_500_000)
    args = ap.parse_args()

    catalog = json.load(open(os.path.join(args.repo, "data", "cards.json"), encoding="utf-8"))
    presets = json.load(open(os.path.join(args.repo, "data", "presets.json"), encoding="utf-8"))
    banlist_path = os.path.join(args.out, "banlist-2010-03.json")
    banlist = json.load(open(banlist_path, encoding="utf-8"))
    counts = collections.Counter(banlist.values())
    assert (counts[0], counts[1], counts[2]) == (43, 70, 19), counts
    print(f"banlist-2010-03.json: 43/70/19 OK ({len(banlist)} carte, invariata)")

    con = sqlite3.connect(args.cdb)
    str_cols = ",".join(f"texts.str{i}" for i in range(1, 17))

    def lookup(code):
        """Dati carta dal CDB; None se il passcode non esiste."""
        src = CATALOG_CODE_FIXES.get(code, code)
        row = con.execute(
            "SELECT datas.id,datas.alias,datas.setcode,datas.type,datas.atk,datas.def,"
            f"datas.level,datas.race,datas.attribute,texts.name,texts.desc,{str_cols} "
            "FROM datas JOIN texts ON texts.id=datas.id WHERE datas.id=?",
            (src,)).fetchone()
        if row is None:
            return None
        # setcode CDB: fino a 4 setcode da 16 bit impacchettati in un int64
        setcodes, sc = [], row[2]
        for _ in range(4):
            if sc & 0xFFFF:
                setcodes.append(sc & 0xFFFF)
            sc >>= 16
        # strings posizionali (Stringid(code,i) -> strings[i]): via solo le
        # vuote finali, le interne vanno conservate per non disallineare.
        strings = list(row[11:])
        while strings and not strings[-1]:
            strings.pop()
        return {
            "code": code,
            "alias": src if src != code else row[1],
            "setcodes": setcodes,
            "type": row[3],
            "attack": row[4],
            "defense": row[5],
            "level": row[6] & 0xFF,
            "lscale": (row[6] >> 24) & 0xFF,
            "rscale": (row[6] >> 16) & 0xFF,
            "race": row[7],
            "attribute": row[8],
            "link_marker": 0,
            "name": row[9],
            "desc": row[10],
            "strings": strings,
        }

    def in_cdb(code):
        return con.execute("SELECT 1 FROM datas WHERE id=?", (code,)).fetchone() is not None

    def script_path(code):
        """Script Lua per una carta: proprio, else alias, else fallback noto."""
        candidates = [code]
        card = lookup(code)
        if card and card["alias"]:
            candidates.append(card["alias"])
        if code in SCRIPT_FALLBACKS:
            candidates.append(SCRIPT_FALLBACKS[code])
        for cand in candidates:
            p = os.path.join(args.scripts, "official", f"c{cand}.lua")
            if os.path.exists(p):
                return p, cand
        return None, None

    # --- chiusura: catalogo + token/riferite dagli script + alias target ---
    catalog_codes = [c["id"] for c in catalog]
    assert len(catalog_codes) == len(set(catalog_codes)), "passcode duplicati nel catalogo"
    included = set(catalog_codes)
    reasons = {}  # code -> (motivo, carta che lo referenzia)
    frontier = set(catalog_codes)
    while frontier:
        new = set()
        for code in sorted(frontier):
            card = lookup(code)
            cand = {}
            if card and card["alias"]:
                cand[card["alias"]] = "alias"
            path, _ = script_path(code)
            if path:
                txt = open(path, encoding="utf-8", errors="replace").read()
                txt = re.sub(r"--\[\[.*?\]\]", "", txt, flags=re.S)
                txt = re.sub(r"--[^\n]*", "", txt)
                txt = re.sub(r'"[^"\n]*"', '""', txt)
                # codici letterali (listed_names, materiali, token, ...)
                for m in re.finditer(r"\b(\d{6,8})\b", txt):
                    cand.setdefault(int(m.group(1)), "riferita")
                # Duel.CreateToken(tp, id+N)
                for m in re.finditer(r"CreateToken\s*\([^,]+,\s*id\s*\+\s*(\d+)", txt):
                    cand[code + int(m.group(1))] = "token"
                # Duel.CreateToken(tp, id+i) in loop (es. Dandylion: 2 token)
                if re.search(r"CreateToken\s*\([^,]+,\s*id\s*\+\s*[A-Za-z_]\w*", txt):
                    cand.setdefault(code + 1, "token")
                    cand.setdefault(code + 2, "token")
            for ref, why in cand.items():
                if ref not in included and in_cdb(ref):
                    new.add(ref)
                    reasons.setdefault(ref, (why, code))
        included |= new
        frontier = new

    cards, missing_cdb = {}, []
    for code in sorted(included):
        card = lookup(code)
        if card is None:
            missing_cdb.append(code)
        else:
            cards[code] = card
    assert not missing_cdb, f"passcode senza dati CDB: {missing_cdb}"

    extra = sorted(set(cards) - set(catalog_codes))
    tokens = [c for c in extra if cards[c]["type"] & TYPE_TOKEN]
    print(f"catalogo: {len(catalog_codes)} carte; chiusura +{len(extra)} "
          f"({len(tokens)} token, {len(extra) - len(tokens)} alias/riferite); "
          f"totale cards: {len(cards)}")
    for code in extra:
        why, by = reasons[code]
        print(f"  + {code} {cards[code]['name']} [{why} da {by} {cards[by]['name']}]")

    # --- script: utility root + official per ogni carta inclusa ---
    scripts, missing_scripts, copied_scripts = {}, [], []
    for fn in sorted(os.listdir(args.scripts)):
        if fn.endswith(".lua"):
            scripts[fn] = open(os.path.join(args.scripts, fn), encoding="utf-8").read()
    utility_count = len(scripts)
    for code in sorted(cards):
        path, src = script_path(code)
        if path is None:
            missing_scripts.append(code)
        else:
            scripts[f"c{code}.lua"] = open(path, encoding="utf-8").read()
            if src != code:
                copied_scripts.append((code, src))
    print(f"script: {len(scripts)} ({utility_count} utility root, "
          f"{len(scripts) - utility_count} carte); copiati da alias/fallback: "
          f"{[(c, cards[c]['name'], s) for c, s in copied_scripts]}")
    vanilla = [c for c in missing_scripts if not (cards[c]["type"] & 0x20)]  # no TYPE_EFFECT
    print(f"script mancanti: {len(missing_scripts)} "
          f"({len(vanilla)} senza effetto/token attese, "
          f"{len(missing_scripts) - len(vanilla)} con effetto da verificare)")
    for code in missing_scripts:
        if code not in vanilla:
            print(f"  ! senza script ma con effetto: {code} {cards[code]['name']} type={cards[code]['type']}")

    # --- decks: 18 preset, verifica legalita' Edison ---
    decks = {}
    preset_codes = set()
    for preset in presets:
        deck = {"name": preset["name"], "main": preset["main"],
                "extra": preset["extra"], "side": preset.get("side", [])}
        slug = slugify(preset["name"])
        assert slug not in decks, slug
        decks[slug] = deck
        preset_codes |= set(deck["main"]) | set(deck["extra"]) | set(deck["side"])
        assert 40 <= len(deck["main"]) <= 60 and len(deck["extra"]) <= 15 and len(deck["side"]) <= 15, preset["name"]
        for code in deck["extra"]:
            assert cards[code]["type"] & (64 | 8192), (preset["name"], cards[code]["name"], "extra non Fusion/Synchro")
        for code, qty in collections.Counter(deck["main"] + deck["extra"] + deck["side"]).items():
            limit = banlist.get(str(code), 3)
            assert qty <= limit, (preset["name"], cards[code]["name"], qty, limit)
    print(f"decks: {len(decks)} preset, {len(preset_codes)} codici unici, tutti legali vs banlist")

    # --- scrittura con chunking deterministico (chiavi ordinate) ---
    os.makedirs(args.out, exist_ok=True)

    def dump_chunks(prefix, mapping):
        items = [(k, mapping[k]) for k in sorted(mapping, key=lambda k: (len(str(k)), str(k)))]
        chunks, cur, cur_size = [], {}, 2
        for key, value in items:
            entry = json.dumps({str(key): value}, ensure_ascii=False, separators=(",", ":"))
            size = len(entry.encode("utf-8")) - 2 + (1 if cur else 0)
            if cur and cur_size + size > args.max_chunk:
                chunks.append(cur)
                cur, cur_size = {}, 2
                size -= 1
            cur[str(key)] = value
            cur_size += size
        if cur:
            chunks.append(cur)
        names = []
        for i, chunk in enumerate(chunks, 1):
            name = f"{prefix}-{i}.json" if len(chunks) > 1 else f"{prefix}.json"
            with open(os.path.join(args.out, name), "w", encoding="utf-8") as f:
                json.dump(chunk, f, ensure_ascii=False, separators=(",", ":"))
            names.append(name)
            print(f"  {name}: {len(chunk)} voci, {os.path.getsize(os.path.join(args.out, name))} byte")
        # rimuovi chunk/monoliti stale di run precedenti
        for fn in os.listdir(args.out):
            if re.fullmatch(rf"{prefix}(-\d+)?\.json", fn) and fn not in names:
                os.remove(os.path.join(args.out, fn))
                print(f"  rimosso stale {fn}")
        return names

    card_files = dump_chunks("cards", cards)
    script_files = dump_chunks("scripts", scripts)

    with open(os.path.join(args.out, "decks.json"), "w", encoding="utf-8") as f:
        json.dump(decks, f, ensure_ascii=False, separators=(",", ":"))
    print(f"  decks.json: {len(decks)} mazzi, {os.path.getsize(os.path.join(args.out, 'decks.json'))} byte")

    manifest = {
        "cards": card_files,
        "scripts": script_files,
        "decks": "decks.json",
        "banlist": "banlist-2010-03.json",
        "counts": {
            "catalog": len(catalog_codes),
            "cards": len(cards),
            "tokens_added": len(tokens),
            "referenced_added": len(extra) - len(tokens),
            "scripts": len(scripts),
            "utility_scripts": utility_count,
            "missing_scripts": len(missing_scripts),
            "decks": len(decks),
            "preset_unique_codes": len(preset_codes),
        },
        "missing_scripts": missing_scripts,
        "copied_scripts": {str(c): s for c, s in copied_scripts},
    }
    with open(os.path.join(args.out, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=1)
    print(f"  manifest.json: {os.path.getsize(os.path.join(args.out, 'manifest.json'))} byte")
    return 0


if __name__ == "__main__":
    sys.exit(main())
