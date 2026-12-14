// Etchy, Jupiter and DexScreener readers, plus the runes.fun record.
import { getJson } from './http.js';

const ETCHY = 'https://api.etchy.fun/api';

export function etchyImage(u) {
  if (!u) return null;
  if (/^https?:/.test(u)) return u;
  if (u.startsWith('/api/')) return `https://api.etchy.fun${u}`;
  return `https://etchy.fun${u}`;
}

function slimEtchy(c) {
  if (!c) return null;
  return {
    mint: c.mint,
    name: c.name,
    ticker: c.ticker,
    runeId: c.runeId || null,
    runeName: c.runeName || null,
    status: c.status,
    onBitcoin: !!c.onBitcoin,
    etching: !!c.runeEtching,
    createdAt: c.createdAt,
    image: etchyImage(c.imageUrl),
    mcap: c.market ? c.market.marketCapUsd : null,
    graduated: c.market ? !!c.market.graduated : false,
    progress: c.market ? c.market.progressPct : null,
    platform: !!c.platform,
    venue: c.venue || null,
    url: `https://etchy.fun/rune/${c.mint}`,
  };
}

export async function etchyCoin(mint) {
  const r = await getJson(`${ETCHY}/coins/${mint}`, { timeout: 7000 });
  if (r.status === 200 && r.json && r.json.coin) return slimEtchy(r.json.coin);
  return null;
}

export async function etchyBridge(mint) {
  const r = await getJson(`${ETCHY}/bridge/${mint}`, { timeout: 6000 });
  const b = r.json && r.json.bridge;
  if (!b) return null;
  return {
    custody: Number(b.custodyRunes || 0),
    circulating: Number(b.circulating || 0),
    burned: Number(b.burned || 0),
  };
}

export async function etchyList({ sort = 'new', limit = 40 } = {}) {
  const r = await getJson(`${ETCHY}/coins?sort=${sort}&limit=${limit}`, { timeout: 8000 });
  const coins = (r.json && (r.json.coins || r.json.items)) || [];
  return { total: r.json ? r.json.total : null, coins: coins.map(slimEtchy).filter(Boolean) };
}

function slimJup(t) {
  if (!t) return null;
  return {
    mint: t.id,
    name: t.name,
    symbol: t.symbol,
    icon: t.icon || null,
    website: t.website || null,
    twitter: t.twitter || null,
    launchpad: t.launchpad || null,
    holders: t.holderCount ?? null,
    mcap: t.mcap ?? null,
    liquidity: t.liquidity ?? null,
    change24h: t.stats24h ? t.stats24h.priceChange : null,
    createdAt: t.createdAt || (t.firstPool && t.firstPool.createdAt) || null,
  };
}

export async function jupToken(mint) {
  const r = await getJson(`https://lite-api.jup.ag/tokens/v2/search?query=${mint}`, { timeout: 7000 });
  const arr = Array.isArray(r.json) ? r.json : [];
  return slimJup(arr.find((t) => t.id === mint) || null);
}

export async function jupSearch(q) {
  const r = await getJson(`https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(q)}`, { timeout: 7000 });
  return (Array.isArray(r.json) ? r.json : []).map(slimJup).filter(Boolean);
}

export async function dexToken(mint) {
  const r = await getJson(`https://api.dexscreener.com/latest/dex/tokens/${mint}`, { timeout: 7000 });
  const pairs = (r.json && r.json.pairs) || [];
  const p = pairs.filter((x) => x.chainId === 'solana').sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0];
  if (!p) return null;
  const tok = p.baseToken.address === mint ? p.baseToken : p.quoteToken;
  return {
    mint,
    name: tok.name,
    symbol: tok.symbol,
    icon: p.info?.imageUrl || null,
    website: p.info?.websites?.[0]?.url || null,
    mcap: p.marketCap ?? p.fdv ?? null,
    change24h: p.priceChange?.h24 ?? null,
    createdAt: p.pairCreatedAt ? new Date(p.pairCreatedAt).toISOString() : null,
    dex: p.dexId,
    url: p.url,
  };
}

export async function dexSearch(q) {
  const r = await getJson(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(q)}`, { timeout: 8000 });
  const pairs = (r.json && r.json.pairs) || [];
  const seen = new Map();
  for (const p of pairs) {
    if (p.chainId !== 'solana') continue;
    const t = p.baseToken;
    if (!t || seen.has(t.address)) continue;
    seen.set(t.address, {
      mint: t.address,
      name: t.name,
      symbol: t.symbol,
      icon: p.info?.imageUrl || null,
      mcap: p.marketCap ?? p.fdv ?? null,
      liquidity: p.liquidity?.usd ?? null,
      change24h: p.priceChange?.h24 ?? null,
      createdAt: p.pairCreatedAt ? new Date(p.pairCreatedAt).toISOString() : null,
      dex: p.dexId,
      url: p.url,
    });
  }
  return [...seen.values()];
}

// Runes the issuer itself names for a Solana CA, where the CA is not written
// into the rune's Bitcoin data. Checked against Bitcoin on every request.
export const ISSUER_RECORDS = {
  BviYtfn4ZEvqvuPf5DVsyzDuEU8mFNipLAfasFStpump: {
    rune: 'RUNES•FUN',
    issuer: 'runes.fun',
    url: 'https://www.runes.fun/runes',
  },
};
