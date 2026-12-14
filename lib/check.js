// The verdict engine.
//   etched  – a rune exists on Bitcoin and it belongs to this coin
//   pending – the launchpad is etching it right now
//   taken   – a rune with this coin's name exists, but it is not this coin's
//   not     – no rune behind this coin
import { getRune, getMetadata, findPremine, ordinalsUrl } from './ordinals.js';
import { etchyCoin, etchyBridge, jupToken, dexToken, dexSearch, ISSUER_RECORDS } from './sources.js';
import { isMint, isRuneId, toSpaced, bare, candidates, mentionsRune } from './names.js';

const short = (s) => (s && s.length > 12 ? `${s.slice(0, 4)}…${s.slice(-5)}` : s);
const mintFromMeta = (m) => (m && typeof m === 'object' ? (m.solanaMint || m.solana_mint || m.mint || null) : null);

function runeView(r) {
  if (!r) return null;
  return {
    name: r.name, id: r.id, number: r.number, block: r.block, time: r.time,
    supply: r.supply, premine: r.premine, preminePct: r.preminePct, burned: r.burned,
    divisibility: r.divisibility, symbol: r.symbol, mintOpen: r.mintOpen, mints: r.mints, cap: r.cap,
    etching: r.etching, parent: r.parent, url: ordinalsUrl(r.id || r.name),
    txUrl: r.etching ? `https://mempool.space/tx/${r.etching}` : null,
  };
}

async function premineFor(rune, etchy) {
  if (!rune) return null;
  if (rune.preminePct === 0 || !rune.premine) {
    return { kind: 'none', text: 'No premine. Every unit came from public mints.' };
  }
  if (etchy) {
    const b = await etchyBridge(etchy.mint);
    return {
      kind: 'custody',
      text: 'Held by Etchy custody and backs the Solana token 1:1.',
      custody: b,
    };
  }
  const p = await findPremine(rune.etching, rune.name);
  if (!p) return { kind: 'unknown', text: 'Premine output not found in the etching transaction.' };
  return {
    kind: 'single',
    address: p.address,
    outpoint: p.outpoint,
    spent: p.spent,
    amount: p.amount,
    url: `https://ordinals.com/output/${p.outpoint}`,
    text: p.spent
      ? 'The premine has moved since it was etched.'
      : 'The whole premine still sits on the address it was etched to.',
  };
}

async function coinInfo(ca) {
  const [jup, dex] = await Promise.all([jupToken(ca), dexToken(ca)]);
  if (!jup && !dex) return null;
  return { ...(dex || {}), ...(jup || {}), url: dex?.url || `https://dexscreener.com/solana/${ca}`, mint: ca };
}

// Does another coin hold a real rune under this coin's ticker?
async function etchyTwin(coin) {
  if (!coin || !coin.symbol) return null;
  const hits = (await dexSearch(coin.symbol))
    .filter((t) => t.mint !== coin.mint && /ETCH$/.test(t.mint) && bare(t.symbol) === bare(coin.symbol))
    .slice(0, 3);
  for (const h of hits) {
    const e = await etchyCoin(h.mint);
    if (e && e.onBitcoin) return e;
  }
  return null;
}

export async function checkMint(ca) {
  const issuer = ISSUER_RECORDS[ca];
  const [etchy, coin] = await Promise.all([etchyCoin(ca), coinInfo(ca)]);
  const base = {
    kind: 'ca',
    query: ca,
    coin: coin || (etchy ? { mint: ca, name: etchy.name, symbol: etchy.ticker, icon: etchy.image, mcap: etchy.mcap, createdAt: etchy.createdAt } : { mint: ca }),
    notes: [],
  };
  if (etchy && !base.coin.icon) base.coin.icon = etchy.image;
  if (etchy) base.coin.launchpad = 'Etchy';

  // 1. The issuer itself names the rune (runes.fun)
  if (issuer) {
    const r = await getRune(issuer.rune);
    if (r.found) {
      return {
        ...base,
        verdict: 'etched',
        rune: runeView(r.rune),
        link: { level: 'issuer', text: `${issuer.issuer} names this CA as the coin behind ${r.rune.name}. The CA is not written into the rune's Bitcoin data, so the link rests on ${issuer.issuer}'s own record.`, url: issuer.url },
        premine: await premineFor(r.rune, null),
      };
    }
  }

  // 2. Etchy coin: the CA should be written into the rune's inscription
  if (etchy) {
    if (!etchy.runeId || !etchy.onBitcoin) {
      return {
        ...base,
        verdict: 'pending',
        link: { level: 'pending', text: 'Etchy is etching this rune right now. It lands on Bitcoin within a few blocks.', url: etchy.url },
        notes: ['Check again in a few minutes.'],
      };
    }
    const r = await getRune(etchy.runeId);
    if (!r.found) {
      return { ...base, verdict: 'pending', link: { level: 'pending', text: `Etchy lists rune ${etchy.runeId}, but Bitcoin does not show it yet.`, url: etchy.url } };
    }
    const [meta, premine] = await Promise.all([getMetadata(r.rune.parent), premineFor(r.rune, etchy)]);
    const metaMint = mintFromMeta(meta);
    const proven = metaMint === ca;
    const out = {
      ...base,
      verdict: 'etched',
      rune: runeView(r.rune),
      link: proven
        ? { level: 'bitcoin', text: "This CA is written into the rune's own data on Bitcoin.", url: `https://ordinals.com/inscription/${r.rune.parent}` }
        : { level: 'etchy', text: "Etchy links this CA to the rune, but the CA isn't written into the rune's Bitcoin data.", url: etchy.url },
      premine,
    };
    // the ticker's own name may belong to someone else on Bitcoin
    const tick = toSpaced(etchy.ticker);
    if (tick && bare(tick) !== bare(r.rune.name)) {
      const t = await getRune(tick);
      if (t.found) {
        out.taken = { name: t.rune.name, id: t.rune.id, block: t.rune.block, time: t.rune.time, url: ordinalsUrl(t.rune.id) };
        out.notes.push(`The rune ${t.rune.name} on Bitcoin is someone else's. This coin's rune is ${r.rune.name}.`);
      }
    }
    return out;
  }

  // 3. Anything else: does its name point at a real rune?
  if (!coin) {
    return { ...base, verdict: 'not', link: { level: 'none', text: 'No coin trades under this CA yet, and no rune is tied to it.' } };
  }
  const cands = candidates(coin.name, coin.symbol);
  const found = (await Promise.all(cands.map((c) => getRune(c)))).map((r, i) => (r.found ? r.rune : null)).filter(Boolean);
  if (found.length) {
    const r = found[0];
    const meta = await getMetadata(r.parent);
    let owner = mintFromMeta(meta);
    if (!owner) {
      const rec = Object.entries(ISSUER_RECORDS).find(([, v]) => bare(v.rune) === bare(r.name));
      if (rec) owner = rec[0];
    }
    if (owner === ca) {
      return {
        ...base, verdict: 'etched', rune: runeView(r),
        link: { level: 'bitcoin', text: "This CA is written into the rune's own data on Bitcoin.", url: `https://ordinals.com/inscription/${r.parent}` },
        premine: await premineFor(r, null),
      };
    }
    const out = {
      ...base,
      verdict: 'taken',
      taken: { name: r.name, id: r.id, block: r.block, time: r.time, url: ordinalsUrl(r.id), owner: owner || null },
      link: { level: 'none', text: `A rune named ${r.name} exists, but nothing ties it to this CA.` },
    };
    if (owner) {
      let o = await etchyCoin(owner);
      if (!o) {
        const t = await jupToken(owner);
        if (t) o = { mint: owner, name: t.name, ticker: t.symbol, url: `https://dexscreener.com/solana/${owner}`, createdAt: t.createdAt };
      }
      out.taken.ownerCoin = o ? { mint: o.mint, name: o.name, ticker: o.ticker, url: o.url, createdAt: o.createdAt } : { mint: owner };
      const ownerTime = o && o.createdAt ? Date.parse(o.createdAt) : null;
      const mine = coin.createdAt ? Date.parse(coin.createdAt) : null;
      out.notes.push(`That rune belongs to ${o ? `${o.name} (${short(owner)})` : short(owner)}.`);
      if (ownerTime && mine && mine > ownerTime) out.copyOf = out.taken.ownerCoin;
    } else {
      out.notes.push(`${r.name} was etched ${r.time ? new Date(r.time).toUTCString().slice(5, 16) : ''} at block ${r.block}. No Solana coin is written into it.`);
    }
    const twin = await etchyTwin(coin);
    if (twin) {
      out.twin = { mint: twin.mint, name: twin.name, ticker: twin.ticker, runeName: twin.runeName, runeId: twin.runeId, url: twin.url, createdAt: twin.createdAt };
      out.notes.push(`An Etchy coin with the same ticker has its own rune: ${twin.name} (${short(twin.mint)}) → ${twin.runeName}.`);
      const mine = coin.createdAt ? Date.parse(coin.createdAt) : null;
      if (!out.copyOf && mine && twin.createdAt && mine > Date.parse(twin.createdAt)) out.copyOf = out.twin;
    }
    return out;
  }

  const out = {
    ...base,
    verdict: 'not',
    link: { level: 'none', text: 'No rune on Bitcoin carries this coin\'s name or CA.' },
  };
  if (mentionsRune(coin.name) || mentionsRune(coin.symbol)) out.notes.push('It says rune, but there is no rune behind this CA.');
  const twin = await etchyTwin(coin);
  if (twin) {
    out.twin = { mint: twin.mint, name: twin.name, ticker: twin.ticker, runeName: twin.runeName, runeId: twin.runeId, url: twin.url, createdAt: twin.createdAt };
    out.notes.push(`An Etchy coin with the same ticker has a real rune: ${twin.name} (${short(twin.mint)}) → ${twin.runeName}.`);
    const mine = coin.createdAt ? Date.parse(coin.createdAt) : null;
    if (mine && twin.createdAt && mine > Date.parse(twin.createdAt)) out.copyOf = out.twin;
  }
  return out;
}

export async function checkRune(q) {
  const key = isRuneId(q) ? q : toSpaced(q);
  if (!key) return { kind: 'rune', query: q, verdict: 'not', link: { level: 'none', text: 'That is not a valid rune name.' }, notes: [] };
  const r = await getRune(key);
  if (!r.found) {
    const out = { kind: 'rune', query: key, verdict: 'not', link: { level: 'none', text: `No rune named ${key} has been etched on Bitcoin.` }, notes: [] };
    if (r.unlock) {
      out.unlock = r.unlock;
      out.notes.push(r.unlock.reserved ? 'This name is reserved.' : `The name opens at block ${r.unlock.height?.toLocaleString('en-US')}${r.unlock.time ? ` (${r.unlock.time})` : ''}.`);
    }
    if (r.error) out.notes.push(r.error);
    return out;
  }
  const rune = r.rune;
  const meta = await getMetadata(rune.parent);
  let mint = mintFromMeta(meta);
  let level = mint ? 'bitcoin' : 'none';
  if (!mint) {
    const rec = Object.entries(ISSUER_RECORDS).find(([, v]) => bare(v.rune) === bare(rune.name));
    if (rec) { mint = rec[0]; level = 'issuer'; }
  }
  let etchy = null, coin = null;
  if (mint) {
    [etchy, coin] = await Promise.all([etchyCoin(mint), coinInfo(mint)]);
  }
  const out = {
    kind: 'rune',
    query: key,
    verdict: 'etched',
    rune: runeView(rune),
    coin: mint ? (coin || { mint, name: etchy?.name, symbol: etchy?.ticker, icon: etchy?.image }) : null,
    link: mint
      ? (level === 'bitcoin'
        ? { level, text: "A Solana CA is written into this rune's own data on Bitcoin.", url: `https://ordinals.com/inscription/${rune.parent}` }
        : { level, text: `${ISSUER_RECORDS[mint].issuer} names this CA as the coin behind the rune.`, url: ISSUER_RECORDS[mint].url })
      : { level: 'none', text: 'No Solana coin is tied to this rune.' },
    premine: await premineFor(rune, etchy),
    notes: [],
  };
  if (etchy && out.coin) out.coin.launchpad = 'Etchy';
  return out;
}

export async function check(qRaw) {
  const q = String(qRaw || '').trim();
  if (!q) return { verdict: 'not', notes: ['Paste a Solana CA or a rune name.'] };
  const res = isMint(q) ? await checkMint(q) : await checkRune(q);
  res.checkedAt = new Date().toISOString();
  return res;
}
