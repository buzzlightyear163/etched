// Small fetch helpers with timeouts and retries.
const UA = 'ETCHED/1.0 (+https://etched)';

export async function get(url, { headers = {}, timeout = 8000 } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, ...headers }, signal: ctrl.signal });
    const text = await r.text();
    return { status: r.status, ok: r.ok, text };
  } catch (e) {
    return { status: 0, ok: false, text: '', error: String(e && e.message || e) };
  } finally {
    clearTimeout(t);
  }
}

export async function getJson(url, opts = {}) {
  const r = await get(url, { ...opts, headers: { Accept: 'application/json', ...(opts.headers || {}) } });
  let json = null;
  if (r.text) {
    try { json = JSON.parse(r.text); } catch { json = null; }
  }
  return { ...r, json };
}

// Run async fn over items with limited parallelism.
export async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) {
      const k = i++;
      try { out[k] = await fn(items[k], k); } catch { out[k] = null; }
    }
  });
  await Promise.all(workers);
  return out;
}

export function send(res, status, body, maxAge = 30) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 10}`);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.status(status).send(JSON.stringify(body));
}
