// Rune name helpers.
export const isMint = (q) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q);
export const isRuneId = (q) => /^\d{5,8}:\d{1,6}$/.test(q);

// "sealed runes", "SEALED.RUNES", "sealed•runes" → "SEALED•RUNES"
export function toSpaced(q) {
  const up = String(q).toUpperCase().replace(/[\s._\-·•]+/g, '•').replace(/[^A-Z•]/g, '');
  return up.replace(/^•+|•+$/g, '').replace(/•{2,}/g, '•');
}
export const bare = (s) => String(s || '').toUpperCase().replace(/[^A-Z]/g, '');

// Rune names a Solana coin could be pointing at, from its name and ticker.
export function candidates(name, symbol) {
  const out = [];
  const add = (s) => {
    const v = toSpaced(s);
    if (v && v.replace(/•/g, '').length >= 1 && v.replace(/•/g, '').length <= 26 && !out.includes(v)) out.push(v);
  };
  if (name && /[•.]/.test(name)) add(name);
  if (symbol) add(symbol);
  if (name) add(bare(name));
  return out.slice(0, 3);
}

export const mentionsRune = (s) => /RUNE/i.test(String(s || ''));
