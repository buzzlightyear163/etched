import { board } from '../lib/board.js';
import { send } from '../lib/http.js';

export default async function handler(req, res) {
  try {
    send(res, 200, await board(), 60);
  } catch (e) {
    send(res, 500, { error: 'Board failed', detail: String(e && e.message || e) }, 5);
  }
}
