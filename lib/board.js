// Today's register: every rune coin we can see, stamped.
import { getStatus } from './ordinals.js';
import { etchyList, etchyCoin, jupSearch, jupToken, dexSearch, ISSUER_RECORDS } from './sources.js';
import { bare, mentionsRune } from './names.js';
import { pool } from './http.js';

const DAY = 864e5;
let memo = null;

export async function board() {
  if (memo && Date.now() - memo.at < 45e3) return memo.data;

  const [status, etchyNew, etchyTop, jRune, jRunes, dRune, issuerCoins] = await Promise.all([
    getStatus(),
    etchyList({ sort: 'new', limit: 40 }),
    etchyList({ sort: 'mcap', limit: 12 }),
    jupSearch('rune'),
    jupSearch('runes'),
    dexSearch('rune'),
    Promise.all(Object.keys(ISSUER_RECORDS).map((m) => jupToken(m))),
  ]);

  const items = new Map();
  const put = (it) => { if (it && it.mint && !items.has(it.mint)) items.set(it.mint, it); };

  // Etchy coins: their rune is part of the launch
  const etchyAll = [...etchyNew.coins, ...etchyTop.coins].filter((c) => !c.platform);
  for (const c of etchyAll) {
    put({
      mint: c.mint, name: c.name, symbol: c.ticker, icon: c.image,
      label: c.onBitcoin ? 'etched' : 'pending',
      rune: c.runeName ? { name: c.runeName, id: c.runeId } : null,
      mcap: c.mcap, createdAt: c.createdAt, source: 'Etchy', url: c.url,
      detail: c.onBitcoin ? `${c.runeName || c.runeId} · rune ${c.runeId}` : 'Rune being etched',
    });
  }
  // Issuer-named runes (runes.fun)
  Object.entries(ISSUER_RECORDS).forEach(([mint, rec], i) => {
    const t = issuerCoins[i] || {};
    put({
      mint, name: t.name || rec.issuer, symbol: t.symbol || '', icon: t.icon || null,
      label: 'etched', rune: { name: rec.rune, id: null },
      mcap: t.mcap ?? null, change24h: t.change24h ?? null, createdAt: t.createdAt || null,
      source: rec.issuer, url: `https://dexscreener.com/solana/${mint}`,
      detail: `${rec.rune} · named by ${rec.issuer}`,
    });
  });

  // Who got there first, by name and ticker (originals that really have a rune)
  const originals = new Map();
  for (const it of items.values()) {
    if (it.label !== 'etched') continue;
    for (const k of [bare(it.symbol), bare(it.name)]) {
      if (!k) continue;
      const prev = originals.get(k);
      if (!prev || (it.createdAt && prev.createdAt && Date.parse(it.createdAt) < Date.parse(prev.createdAt))) originals.set(k, it);
    }
  }

  // Everything else that says rune
  const seen = new Map();
  for (const t of [...jRune, ...jRunes, ...dRune]) if (t && t.mint && !seen.has(t.mint)) seen.set(t.mint, t);
  // A market cap is only shown when the pool behind it holds real liquidity.
  const sane = (t) => (t.mcap && t.liquidity && t.liquidity >= 500 && t.mcap / t.liquidity <= 150 ? t.mcap : null);
  for (const t of seen.values()) t.mcap = sane(t);
  const fresh = [...seen.values()].filter((t) => !items.has(t.mint) && (!t.createdAt || Date.now() - Date.parse(t.createdAt) < 3 * DAY));

  // ETCH-suffixed mints we have not listed: ask Etchy
  const etchSuffixed = fresh.filter((t) => /ETCH$/.test(t.mint)).slice(0, 8);
  const etchyHits = await pool(etchSuffixed, 4, (t) => etchyCoin(t.mint));
  etchSuffixed.forEach((t, i) => {
    const c = etchyHits[i];
    if (!c) return;
    put({
      mint: c.mint, name: c.name, symbol: c.ticker, icon: c.image || t.icon,
      label: c.onBitcoin ? 'etched' : 'pending',
      rune: c.runeName ? { name: c.runeName, id: c.runeId } : null,
      mcap: c.mcap ?? t.mcap, change24h: t.change24h, createdAt: c.createdAt, source: 'Etchy', url: c.url,
      detail: c.onBitcoin ? `${c.runeName || c.runeId} · rune ${c.runeId}` : 'Rune being etched',
    });
  });

  for (const t of fresh) {
    if (items.has(t.mint)) continue;
    const bySym = originals.get(bare(t.symbol));
    const orig = bySym || originals.get(bare(t.name));
    const matchBy = bySym ? 'ticker' : 'name';
    const later = orig && orig.mint !== t.mint && (!orig.createdAt || !t.createdAt || Date.parse(t.createdAt) > Date.parse(orig.createdAt));
    if (later) {
      put({
        mint: t.mint, name: t.name, symbol: t.symbol, icon: t.icon, label: 'copy',
        copyOf: { name: orig.name, symbol: orig.symbol, mint: orig.mint }, matchBy, rune: null,
        mcap: t.mcap, change24h: t.change24h, createdAt: t.createdAt, source: t.dex || 'Solana',
        url: t.url || `https://dexscreener.com/solana/${t.mint}`,
        detail: matchBy === 'ticker' ? `Same ticker as ${orig.name} ($${orig.symbol}), launched later · no rune` : `Same name as ${orig.name}, launched later · no rune`,
      });
    } else if (mentionsRune(t.name) || mentionsRune(t.symbol)) {
      put({
        mint: t.mint, name: t.name, symbol: t.symbol, icon: t.icon, label: 'claimed', rune: null,
        mcap: t.mcap, change24h: t.change24h, createdAt: t.createdAt, source: t.dex || 'Solana',
        url: t.url || `https://dexscreener.com/solana/${t.mint}`,
        detail: 'Says rune · no rune on Bitcoin',
      });
    }
  }

  const all = [...items.values()].filter((it) => !it.createdAt || Date.now() - Date.parse(it.createdAt) < 7 * DAY || it.label === 'etched');
  const biggest = all.slice().sort((a, b) => (b.mcap || 0) - (a.mcap || 0)).slice(0, 20);
  const newest = all.slice().sort((a, b) => (Date.parse(b.createdAt || 0) || 0) - (Date.parse(a.createdAt || 0) || 0));
  const keep = new Map();
  for (const it of [...biggest, ...newest]) { if (keep.size >= 100) break; keep.set(it.mint, it); }
  const list = [...keep.values()];

  const count = (l) => list.filter((x) => x.label === l).length;
  const data = {
    stats: {
      height: status?.height ?? null,
      runes: status?.runes ?? null,
      nextName: status?.nextName ?? null,
      etchyTotal: etchyNew.total ?? null,
      etched: count('etched'),
      pending: count('pending'),
      copies: count('copy'),
      claimed: count('claimed'),
    },
    items: list,
    updatedAt: new Date().toISOString(),
  };
  memo = { at: Date.now(), data };
  return data;
}
