import { check } from '../lib/check.js';
import { send } from '../lib/http.js';

export default async function handler(req, res) {
  const q = (req.query && req.query.q) || '';
  if (String(q).length > 80) return send(res, 400, { error: 'Query too long' }, 5);
  try {
    const out = await check(q);
    send(res, 200, out, 30);
  } catch (e) {
    send(res, 500, { error: 'Check failed', detail: String(e && e.message || e) }, 5);
  }
}
