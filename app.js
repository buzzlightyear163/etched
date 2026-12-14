// ETCHED front end
const CONFIG = {
  ca: 'C5hqdD8tyz3r7W3D7ChMxFviRMrvJfJLhdCZo6Mfpump', // $ETCHED contract address
  x: '',           // X profile URL
};

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const ph = (name) => `<div class="ph">${String(name || '?').replace(/[^A-Za-z0-9]/g, '').slice(0, 1).toUpperCase() || '?'}</div>`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const short = (s, a = 4, b = 5) => (s && s.length > a + b + 2 ? `${s.slice(0, a)}…${s.slice(-b)}` : s || '');
const int = (n) => (n == null || isNaN(n) ? '—' : Math.round(n).toLocaleString('en-US'));
function usd(n) {
  if (n == null || isNaN(n)) return '—';
  const a = Math.abs(n);
  if (a >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}
function amount(n) {
  if (n == null || isNaN(n)) return '—';
  if (n >= 1e15) return n.toExponential(2).replace('e+', ' × 10^');
  return n.toLocaleString('en-US', { maximumFractionDigits: 6 });
}
function when(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function ago(iso) {
  if (!iso) return '';
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), 1800);
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast(text); }
}

/* ---------- config links ---------- */
if (CONFIG.ca) {
  $('#buyLink').href = `https://pump.fun/coin/${CONFIG.ca}`;
  $('#footCa').hidden = false;
  $('#footCaText').textContent = short(CONFIG.ca, 6, 6);
  $('#footCaCopy').onclick = () => copy(CONFIG.ca);
}
if (CONFIG.x) { $('#xLink').href = CONFIG.x; $('#xLink').hidden = false; }

/* ---------- verdict looks ---------- */
const LOOK = {
  etched:  { seal: 'etched', word: 'ETCHED ✓',     color: '#F5C542', rgb: [245, 190, 60],  glow: 'rgba(245,190,60,.22)' },
  pending: { seal: 'etched', word: 'BEING ETCHED', color: '#E9B95A', rgb: [233, 185, 90],  glow: 'rgba(233,185,90,.16)' },
  taken:   { seal: 'taken',  word: 'NAME TAKEN',   color: '#C9D2DC', rgb: [190, 200, 212], glow: 'rgba(201,210,220,.16)' },
  not:     { seal: 'not',    word: 'NOT ETCHED ✗', color: '#FF5C6C', rgb: [255, 59, 78],   glow: 'rgba(255,59,78,.18)' },
};

/* ---------- hero: seal cycle ---------- */
const DEMO = [
  { v: 'etched', who: 'RuneX · Fez4…AETCH', rest: 'rune AAAA…TJKNVWH · CA written on Bitcoin · block 980,058' },
  { v: 'taken',  who: 'RUNEX (the name)',   rest: 'a different rune · etched 21 Sep · block 968,054' },
  { v: 'not',    who: 'XMAS (the name)',    rest: 'not etched · the name opens at block 981,707' },
];
const seals = $$('.seal');
const cap = $('#cap');
const stage = $('#stage');
const params = new URLSearchParams(location.search);
const still = params.has('still');
let dotTarget = LOOK.etched.rgb.slice(), dotCur = dotTarget.slice();
let cycleTimer = null, cycleIdx = 0;

function heroShow(v, who, rest) {
  const look = LOOK[v] || LOOK.etched;
  seals.forEach((s) => { if (s.classList.contains('in')) { s.classList.remove('in'); s.classList.add('out'); } });
  const el = seals.find((s) => s.dataset.v === look.seal);
  el.classList.remove('out'); void el.offsetWidth; el.classList.add('in');
  stage.dataset.v = v === 'pending' ? 'etched' : v;
  stage.classList.remove('hit'); void stage.offsetWidth; stage.classList.add('hit');
  cap.style.opacity = 0;
  setTimeout(() => {
    cap.style.setProperty('--c', look.color);
    cap.innerHTML = `<span class="dot"></span><b>${esc(who)}</b><span class="vt">${esc(look.word)}</span><span class="rest">${esc(rest || '')}</span>`;
    cap.style.opacity = 1;
  }, 180);
  dotTarget = look.rgb.slice();
}
function startCycle() {
  const first = params.get('v') ? Math.max(0, DEMO.findIndex((d) => d.v === params.get('v'))) : 0;
  cycleIdx = first;
  const d = DEMO[cycleIdx];
  dotCur = LOOK[d.v].rgb.slice();
  heroShow(d.v, d.who, d.rest);
  if (still) return;
  cycleTimer = setInterval(() => {
    cycleIdx = (cycleIdx + 1) % DEMO.length;
    const x = DEMO[cycleIdx]; heroShow(x.v, x.who, x.rest);
  }, 4600);
}
startCycle();

/* ---------- dot matrix ---------- */
const cv = $('#dots'), ctx = cv.getContext('2d');
let W = 0, H = 0;
function size() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
size(); addEventListener('resize', size);
const GAP = 7;
let visible = true;
new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(stage);
function frame(t) {
  t /= 1000;
  if (visible) {
    for (let k = 0; k < 3; k++) dotCur[k] += (dotTarget[k] - dotCur[k]) * 0.06;
    ctx.clearRect(0, 0, W, H);
    const mob = W < 860;
    const cx = W / 2, cy = mob ? 180 : 300, rx = Math.min(W * 0.62, 880), ry = mob ? 260 : 400;
    const [r, g, b] = dotCur.map(Math.round);
    for (let y = GAP / 2; y < H; y += GAP) {
      for (let x = GAP / 2; x < W; x += GAP) {
        const dx = (x - cx) / rx, dy = (y - cy) / ry, d2 = dx * dx + dy * dy;
        let I = Math.exp(-d2 * 0.95) + 0.16 * Math.sin(t * 0.9 + x * 0.012 - y * 0.018) * Math.exp(-d2 * 0.45);
        if (I < 0) I = 0;
        const s = 1.1 + 1.5 * I;
        ctx.fillStyle = `rgba(${r},${g},${b},${(0.07 + 0.72 * I).toFixed(3)})`;
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
      }
    }
  }
  if (!still) requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* ---------- check ---------- */
const result = $('#result');
const LEVEL = {
  bitcoin: 'Proven on Bitcoin',
  issuer: 'Named by the launchpad',
  etchy: 'Etchy record',
  pending: 'Being etched',
  none: 'No link',
};

function sealCard(v, line) {
  const look = LOOK[v] || LOOK.not;
  const cls = v === 'pending' ? 'pulse' : 'thunk';
  return `<div class="card res-seal" style="--rc:${look.glow};--vc:${look.color}">
    <img class="${cls}" src="assets/seal-${look.seal}.webp" alt="">
    <div class="res-verdict">${look.word}</div>
    <div class="res-line">${esc(line || '')}</div>
  </div>`;
}

function render(r) {
  const v = r.verdict || 'not';
  const rune = r.rune, coin = r.coin;
  const head = rune && rune.number ? `REGISTER ENTRY · Nº ${int(rune.number)}` : 'REGISTER ENTRY';
  let coinHtml = '';
  if (coin && (coin.name || coin.mint)) {
    coinHtml = `<div class="coin">
      ${coin.icon ? `<img src="${esc(coin.icon)}" alt="" onerror="this.replaceWith(document.createRange().createContextualFragment('${esc(ph(coin.name))}'))">` : ph(coin.name)}
      <div>
        <div class="nm">${esc(coin.name || 'Unknown coin')} ${coin.symbol ? `<small>$${esc(coin.symbol)}</small>` : ''} ${coin.launchpad ? `<span class="tag etched" style="color:var(--t2)">${esc(coin.launchpad)}</span>` : ''}</div>
        ${coin.mint ? `<div class="ca"><span>${esc(short(coin.mint, 6, 6))}</span><button data-copy="${esc(coin.mint)}">Copy CA</button></div>` : ''}
      </div>
      ${coin.mcap != null ? `<div class="mc"><b>${usd(coin.mcap)}</b><span>market cap${coin.holders ? ` · ${int(coin.holders)} holders` : ''}</span></div>` : ''}
    </div>`;
  }

  let fields = '';
  if (rune) {
    const mint = rune.mintOpen ? `Mint open · ${int(rune.mints)} of ${int(rune.cap)} mints` : 'Mint closed';
    fields = `<dl class="fields">
      <div class="f wide"><dt>Rune on Bitcoin</dt><dd><span class="rn">${esc(rune.name)}</span></dd></div>
      <div class="f"><dt>Rune ID</dt><dd class="mono">${esc(rune.id || '—')}</dd></div>
      <div class="f"><dt>Etched</dt><dd>Block ${int(rune.block)} <span class="sub">· ${esc(when(rune.time))}</span></dd></div>
      <div class="f"><dt>Supply</dt><dd>${amount(rune.supply)} <span class="sub">· ${mint}</span></dd></div>
      <div class="f"><dt>Premine</dt><dd>${rune.preminePct != null ? `${Number(rune.preminePct).toFixed(rune.preminePct % 1 ? 2 : 0)}%` : '—'} <span class="sub">· ${esc(premineText(r.premine))}</span></dd></div>
      <div class="f wide"><dt>Link to this coin</dt><dd><span class="lvl ${esc(r.link?.level || 'none')}"><i></i>${esc(LEVEL[r.link?.level] || 'No link')}</span> <span class="sub">· ${esc(r.link?.text || '')}</span></dd></div>
    </dl>`;
  }

  const calls = [];
  if (r.taken) {
    const owner = r.taken.ownerCoin;
    calls.push(`<div class="call silver"><span class="tag taken">NAME TAKEN</span><div>The rune <b>${esc(r.taken.name)}</b> on Bitcoin is someone else's: etched ${esc(when(r.taken.time))}, block ${int(r.taken.block)}.${owner ? ` It belongs to <b>${esc(owner.name || short(owner.mint))}</b> <span class="mono">${esc(short(owner.mint, 6, 6))}</span>.` : ' No Solana coin is written into it.'}</div></div>`);
  }
  if (r.copyOf) {
    calls.push(`<div class="call red"><span class="tag copy">COPY</span><div><b>${esc(r.copyOf.name || 'The original')}</b> launched first with a real rune${r.copyOf.runeName ? ` (${esc(r.copyOf.runeName)})` : ''}. Its CA: <span class="mono">${esc(r.copyOf.mint)}</span> <button class="btn-ghost" style="height:28px;padding:0 10px;font-size:12px" data-check="${esc(r.copyOf.mint)}">Check it</button></div></div>`);
  } else if (r.twin) {
    calls.push(`<div class="call"><span class="tag etched">TWIN</span><div><b>${esc(r.twin.name)}</b> on Etchy uses the same ticker and has its own rune${r.twin.runeName ? ` (${esc(r.twin.runeName)})` : ''}. <span class="mono">${esc(short(r.twin.mint, 6, 6))}</span> <button class="btn-ghost" style="height:28px;padding:0 10px;font-size:12px" data-check="${esc(r.twin.mint)}">Check it</button></div></div>`);
  }
  if (r.unlock && !r.unlock.reserved) {
    calls.push(`<div class="call"><span class="tag pending">OPENS</span><div>Nobody has etched <b>${esc(r.query)}</b> yet. The name opens at block <b>${int(r.unlock.height)}</b>${r.unlock.time ? ` (${esc(r.unlock.time)})` : ''}.</div></div>`);
  }
  (r.notes || []).forEach((n) => {
    if (r.taken && (/someone else's/.test(n) || n.startsWith(r.taken.name) || /belongs to/.test(n))) return;
    if (r.unlock && /opens at block/.test(n)) return;
    if (r.copyOf && /same ticker/.test(n)) return;
    if (r.twin && /same ticker/.test(n)) return;
    calls.push(`<div class="call"><div>${esc(n)}</div></div>`);
  });

  const links = [];
  if (rune) links.push(`<a href="${esc(rune.url)}" target="_blank" rel="noopener">Rune on ordinals.com ↗</a>`);
  if (rune && rune.txUrl) links.push(`<a href="${esc(rune.txUrl)}" target="_blank" rel="noopener">Etching tx ↗</a>`);
  if (r.link && r.link.url) links.push(`<a href="${esc(r.link.url)}" target="_blank" rel="noopener">${r.link.level === 'bitcoin' ? 'Inscription data ↗' : 'Source ↗'}</a>`);
  if (r.premine && r.premine.url) links.push(`<a href="${esc(r.premine.url)}" target="_blank" rel="noopener">Premine output ↗</a>`);
  if (r.taken && r.taken.url) links.push(`<a href="${esc(r.taken.url)}" target="_blank" rel="noopener">${esc(r.taken.name)} ↗</a>`);
  if (coin && coin.url) links.push(`<a href="${esc(coin.url)}" target="_blank" rel="noopener">Chart ↗</a>`);
  links.push(`<a href="#" data-share="${esc(r.query || '')}">Share this check</a>`);

  const line = r.link?.text || '';
  result.innerHTML = `<div class="res">
    ${sealCard(v, line)}
    <div class="card res-entry">
      <div class="ent-top"><span>${head}</span><span>${esc(r.checkedAt ? new Date(r.checkedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '')}</span></div>
      ${coinHtml}
      ${fields}
      ${calls.length ? `<div class="calls">${calls.join('')}</div>` : ''}
      <div class="links">${links.join('')}</div>
    </div>
  </div>`;
  const who = coin && coin.name ? `${coin.name}${coin.mint ? ` · ${short(coin.mint)}` : ''}` : (r.query || '');
  const rest = rune ? `${rune.name.length > 16 ? short(rune.name, 4, 7) : rune.name} · block ${int(rune.block)}` : (r.taken ? `${r.taken.name} is someone else's rune` : 'no rune on Bitcoin');
  clearInterval(cycleTimer);
  heroShow(v, who, rest);
}

function premineText(p) {
  if (!p) return '';
  if (p.kind === 'custody') {
    const c = p.custody;
    return c ? `Etchy custody holds it and backs the token 1:1` : p.text;
  }
  if (p.kind === 'single') return `${p.spent ? 'moved since the etch' : 'still on one address, untouched'}${p.address ? ` (${short(p.address, 6, 5)})` : ''}`;
  return p.text || '';
}

let running = 0;
async function runCheck(q, push = true) {
  q = String(q || '').trim();
  if (!q) return;
  const id = ++running;
  $('#q').value = q;
  result.classList.add('on');
  result.innerHTML = `<div class="card loading"><span class="spin"></span>Reading Bitcoin for <b class="mono">${esc(short(q, 8, 8))}</b>…</div>`;
  result.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (push) history.replaceState(null, '', `?q=${encodeURIComponent(q)}`);
  try {
    const r = await fetch(`/api/check?q=${encodeURIComponent(q)}`).then((x) => x.json());
    if (id !== running) return;
    if (r.error) throw new Error(r.error);
    render(r);
  } catch (e) {
    if (id !== running) return;
    result.innerHTML = `<div class="card loading">Bitcoin didn't answer in time. Try again in a moment.</div>`;
  }
}

$('#form').addEventListener('submit', (e) => { e.preventDefault(); runCheck($('#q').value); });
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-q],[data-check],[data-copy],[data-share],[data-filter]');
  if (!t) return;
  if (t.dataset.q) { e.preventDefault(); runCheck(t.dataset.q); }
  else if (t.dataset.check) { e.preventDefault(); runCheck(t.dataset.check); }
  else if (t.dataset.copy) { e.preventDefault(); copy(t.dataset.copy); }
  else if (t.dataset.share != null) { e.preventDefault(); copy(`${location.origin}/?q=${encodeURIComponent(t.dataset.share)}`); }
  else if (t.dataset.filter) { setFilter(t.dataset.filter); }
});
if (params.get('q')) runCheck(params.get('q'), false);

/* ---------- register ---------- */
let BOARD = [], filter = 'all', shown = 12, sortBy = 'mcap';
const TAG = { etched: 'ETCHED ✓', pending: 'BEING ETCHED', copy: 'COPY', claimed: 'CLAIMED' };

function card(it) {
  let det = '';
  if (it.label === 'etched' && it.rune) det = `<span class="rn">${esc(it.rune.name && it.rune.name.length > 22 ? short(it.rune.name, 5, 8) : it.rune.name)}</span><br>${esc(it.source === 'Etchy' ? `Rune ${it.rune.id || ''} · CA on Bitcoin` : `Named by ${it.source}`)}`;
  else if (it.label === 'copy' && it.copyOf) det = `Same ${it.matchBy === 'ticker' ? `ticker as <b>${esc(it.copyOf.name)}</b> ($${esc(it.copyOf.symbol)})` : `name as <b>${esc(it.copyOf.name)}</b>`}, launched later.<br>No rune of its own.`;
  else det = esc(it.detail || '');
  return `<article class="card rc" data-check="${esc(it.mint)}">
    <div class="rc-top">
      ${it.icon ? `<img src="${esc(it.icon)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">` : ph(it.name)}
      <div class="t"><b>${esc(it.name || '?')}</b><span>${it.symbol ? `$${esc(it.symbol)} · ` : ''}${esc(short(it.mint))}</span></div>
      <span class="tag ${esc(it.label)}">${TAG[it.label] || ''}</span>
    </div>
    <div class="rc-det">${det}</div>
    <div class="rc-bot"><span><b>${usd(it.mcap)}</b> mcap</span><span>${esc(it.source || '')} · ${esc(ago(it.createdAt))}</span></div>
  </article>`;
}
function drawGrid() {
  const list = BOARD.filter((x) => filter === 'all' || x.label === filter)
    .slice().sort((a, b) => sortBy === 'mcap' ? (b.mcap || 0) - (a.mcap || 0) : (Date.parse(b.createdAt || 0) || 0) - (Date.parse(a.createdAt || 0) || 0));
  $('#grid').innerHTML = list.length ? list.slice(0, shown).map(card).join('') : '<div class="empty">Nothing here right now.</div>';
  $('#moreBtn').hidden = list.length <= shown;
}
function setFilter(f) {
  filter = f; shown = 12;
  $$('#filters button').forEach((b) => b.classList.toggle('on', b.dataset.f === f));
  drawGrid();
}
$('#filters').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setFilter(b.dataset.f); });
$('#moreBtn').addEventListener('click', () => { shown += 12; drawGrid(); });
$('#sort').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  sortBy = b.dataset.s; shown = 12;
  $$('#sort button').forEach((x) => x.classList.toggle('on', x === b));
  drawGrid();
});

function drawCopies() {
  const list = BOARD.filter((x) => x.label === 'copy').sort((a, b) => (b.mcap || 0) - (a.mcap || 0));
  $('#copyList').innerHTML = list.length ? list.slice(0, 20).map((it) => `<div class="card cp">
      ${it.icon ? `<img src="${esc(it.icon)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">` : ph(it.name)}
      <div class="w"><b>${esc(it.name)}</b> <span class="mono">${esc(short(it.mint, 6, 6))}</span><br>Same ${it.matchBy === 'ticker' ? 'ticker' : 'name'} as <b>${esc(it.copyOf.name)}</b>, the original: <span class="mono">${esc(short(it.copyOf.mint, 6, 6))}</span></div>
      <span class="tag copy">COPY</span>
      <button class="btn-ghost" data-check="${esc(it.copyOf.mint)}">Check the original</button>
    </div>`).join('') : '<div class="card empty">No copies on the register right now. They usually show up within hours of a rune coin running.</div>';
}

async function loadBoard() {
  try {
    const b = await fetch('/api/board').then((x) => x.json());
    BOARD = b.items || [];
    const s = b.stats || {};
    $('#sRunes').textContent = int(s.runes);
    $('#sBlock').textContent = s.height ? `Bitcoin block ${int(s.height)} · read live` : 'Read live from Bitcoin';
    $('#sEtchy').textContent = int(s.etchyTotal);
    $('#sCopies').textContent = int(s.copies);
    $('#sClaimed').textContent = int(s.claimed);
    const counts = { all: BOARD.length };
    BOARD.forEach((x) => { counts[x.label] = (counts[x.label] || 0) + 1; });
    $$('#filters button').forEach((btn) => {
      const n = counts[btn.dataset.f] || 0;
      btn.innerHTML = `${btn.textContent.replace(/\s*\d+$/, '')}<em>${n}</em>`;
    });
    drawGrid(); drawCopies();
  } catch {
    $('#grid').innerHTML = '<div class="empty">The register is busy. Refresh in a moment.</div>';
  }
}
loadBoard();
setInterval(loadBoard, 90e3);
