// Read runes straight from Bitcoin through ordinals.com.
// ordinals.com answers JSON when asked with Accept: application/json, but some
// of its backends randomly answer 406 "JSON API disabled". We retry, then fall
// back to reading the normal HTML page, which always works.
import { get, getJson } from './http.js';
import { decodeCbor, hexToBytes } from './cbor.js';

const BASE = 'https://ordinals.com';
const enc = (q) => encodeURIComponent(q).replace(/%3A/gi, ':');

const ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
function decodeEntities(s) {
  return s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENT[m] || m)
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

// Flatten ord's <dl><dt>key</dt><dd>value</dd> pages into a key → value map.
export function flattenDl(html) {
  const main = (html.match(/<main[\s\S]*?<\/main>/i) || [html])[0];
  const marked = main.replace(/<dt[^>]*>/gi, '\u0001').replace(/<\/dt>/gi, '\u0002');
  const text = decodeEntities(marked.replace(/<[^>]+>/g, ' '));
  const map = {};
  for (const part of text.split('\u0001').slice(1)) {
    const [k, v = ''] = part.split('\u0002');
    const key = k.replace(/\s+/g, ' ').trim().toLowerCase();
    const val = v.replace(/\s+/g, ' ').trim();
    if (key && !(key in map)) map[key] = val;
  }
  const h1 = main.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  map.__title = h1 ? decodeEntities(h1[1].replace(/<[^>]+>/g, '')).trim() : '';
  map.__text = text.replace(/\s+/g, ' ');
  return map;
}

const num = (s) => {
  if (s == null) return null;
  const m = String(s).replace(/,/g, '').match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
};

function fromJson(j) {
  const e = j.entry || {};
  const div = e.divisibility || 0;
  const scale = 10 ** div;
  const premineRaw = Number(e.premine || 0);
  const t = e.terms || null;
  const amountRaw = t ? Number(t.amount || 0) : 0;
  const supplyRaw = premineRaw + (e.mints || 0) * amountRaw;
  return {
    name: e.spaced_rune,
    id: j.id,
    number: e.number,
    block: e.block,
    time: e.timestamp ? new Date(e.timestamp * 1000).toISOString() : null,
    divisibility: div,
    symbol: e.symbol || null,
    supply: supplyRaw / scale,
    premine: premineRaw / scale,
    preminePct: supplyRaw > 0 ? (premineRaw / supplyRaw) * 100 : (premineRaw > 0 ? 100 : 0),
    burned: Number(e.burned || 0) / scale,
    mintOpen: !!j.mintable,
    mints: e.mints || 0,
    cap: t ? Number(t.cap || 0) : null,
    amount: t ? amountRaw / scale : null,
    etching: e.etching,
    parent: j.parent || null,
    turbo: !!e.turbo,
    source: 'json',
  };
}

function fromHtml(m) {
  const mintText = m['mint'] || '';
  const closed = /^no\b/i.test(mintText);
  const supply = num(m['supply']);
  const premine = num(m['premine']);
  return {
    name: m.__title || null,
    id: m['id'] || null,
    number: num(m['number']),
    block: num(m['etching block']),
    time: m['timestamp'] ? new Date(m['timestamp'].replace(' UTC', 'Z').replace(' ', 'T')).toISOString() : null,
    divisibility: num(m['divisibility']) || 0,
    symbol: (m['symbol'] || '').trim() || null,
    supply,
    premine,
    preminePct: num(m['premine percentage']) ?? (supply ? (premine / supply) * 100 : null),
    burned: num(m['burned']) || 0,
    mintOpen: closed ? false : /true/i.test(m['mintable'] || ''),
    mints: closed ? 0 : num(m['mints']) || 0,
    cap: closed ? null : num(m['cap']),
    amount: closed ? null : num(m['amount']),
    etching: (m['etching'] || '').split(' ')[0] || null,
    parent: (m['parent'] || '').split(' ')[0] || null,
    turbo: /true/i.test(m['turbo'] || ''),
    source: 'html',
  };
}

// q: spaced rune name ("SEALED•RUNES"), plain name or rune id ("980058:63").
// Returns { found: true, rune } | { found: false, unlock } | { error }
export async function getRune(q) {
  const path = `${BASE}/rune/${enc(q)}`;
  for (let i = 0; i < 3; i++) {
    const r = await getJson(path, { timeout: 7000 });
    if (r.status === 200 && r.json && r.json.entry) return { found: true, rune: fromJson(r.json) };
    if (r.status === 404) break;
    if (r.status !== 406 && r.status !== 0) break;
  }
  const h = await get(path, { headers: { Accept: 'text/html' }, timeout: 8000 });
  if (h.status === 200) {
    const m = flattenDl(h.text);
    if (m['id'] || m['etching block']) return { found: true, rune: fromHtml(m) };
  }
  if (h.status === 404 || h.status === 200) {
    const m = flattenDl(h.text || '');
    return {
      found: false,
      unlock: m['unlock height'] ? {
        height: num(m['unlock height']),
        time: (m['unlock time'] || '').replace(/\s*\(expected\)/, ''),
        reserved: /true/i.test(m['reserved'] || ''),
      } : null,
    };
  }
  return { found: false, error: `ordinals.com ${h.status || 'unreachable'}` };
}

// Inscription metadata (CBOR) → object, or null.
export async function getMetadata(inscriptionId) {
  if (!inscriptionId) return null;
  const r = await get(`${BASE}/r/metadata/${inscriptionId}`, { timeout: 7000 });
  if (r.status !== 200) return null;
  try {
    const hex = JSON.parse(r.text);
    return decodeCbor(hexToBytes(hex));
  } catch {
    return null;
  }
}

export async function getStatus() {
  for (let i = 0; i < 3; i++) {
    const r = await getJson(`${BASE}/status`, { timeout: 6000 });
    if (r.status === 200 && r.json) {
      return { height: r.json.height, runes: r.json.runes, nextName: r.json.minimum_rune_for_next_block || null };
    }
  }
  const h = await get(`${BASE}/status`, { headers: { Accept: 'text/html' }, timeout: 6000 });
  if (h.status === 200) {
    const m = flattenDl(h.text);
    return { height: num(m['height']), runes: num(m['runes']), nextName: m['minimum rune for next block'] || null };
  }
  return null;
}

// Where did the premine land, and has it moved? Walks the etching tx outputs.
export async function findPremine(etchingTx, runeName) {
  if (!etchingTx || !runeName) return null;
  const esc = runeName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (let v = 0; v < 6; v++) {
    const h = await get(`${BASE}/output/${etchingTx}:${v}`, { headers: { Accept: 'text/html' }, timeout: 7000 });
    if (h.status === 404) break;
    if (h.status !== 200) continue;
    const m = flattenDl(h.text);
    const hit = m.__text.match(new RegExp(`${esc}\\s+([\\d.,]+)`));
    if (hit) {
      return {
        outpoint: `${etchingTx}:${v}`,
        address: m['address'] || null,
        spent: /true/i.test(m['spent'] || ''),
        amount: num(hit[1]),
      };
    }
  }
  return null;
}

export const ordinalsUrl = (q) => `${BASE}/rune/${enc(q)}`;
