// Minimal CBOR decoder: enough for ordinals inscription metadata
// (maps, arrays, text/byte strings, ints, floats, simple values, tags).
export function decodeCbor(bytes) {
  let p = 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const td = new TextDecoder();

  function len(info) {
    if (info < 24) return info;
    if (info === 24) return bytes[p++];
    if (info === 25) { const v = view.getUint16(p); p += 2; return v; }
    if (info === 26) { const v = view.getUint32(p); p += 4; return v; }
    if (info === 27) { const hi = view.getUint32(p), lo = view.getUint32(p + 4); p += 8; return hi * 2 ** 32 + lo; }
    if (info === 31) return -1; // indefinite
    throw new Error('bad cbor length');
  }

  function item() {
    const b = bytes[p++];
    const major = b >> 5, info = b & 31;
    switch (major) {
      case 0: return len(info);
      case 1: return -1 - len(info);
      case 2: case 3: {
        const n = len(info);
        if (n === -1) {
          const parts = [];
          while (bytes[p] !== 0xff) parts.push(item());
          p++;
          return major === 3 ? parts.join('') : parts;
        }
        const slice = bytes.subarray(p, p + n); p += n;
        return major === 3 ? td.decode(slice) : slice;
      }
      case 4: {
        const n = len(info); const arr = [];
        if (n === -1) { while (bytes[p] !== 0xff) arr.push(item()); p++; }
        else for (let i = 0; i < n; i++) arr.push(item());
        return arr;
      }
      case 5: {
        const n = len(info); const obj = {};
        if (n === -1) { while (bytes[p] !== 0xff) { const k = item(); obj[k] = item(); } p++; }
        else for (let i = 0; i < n; i++) { const k = item(); obj[k] = item(); }
        return obj;
      }
      case 6: len(info); return item();
      case 7: {
        if (info === 20) return false;
        if (info === 21) return true;
        if (info === 22) return null;
        if (info === 23) return undefined;
        if (info === 25) { const v = view.getUint16(p); p += 2; return v; }
        if (info === 26) { const v = view.getFloat32(p); p += 4; return v; }
        if (info === 27) { const v = view.getFloat64(p); p += 8; return v; }
        return null;
      }
    }
    return null;
  }
  return item();
}

export function hexToBytes(hex) {
  const clean = String(hex).replace(/[^0-9a-f]/gi, '');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.substr(i * 2, 2), 16);
  return out;
}
