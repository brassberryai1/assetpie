/* MarketPulse Pro · 7.72: the snapshot strip.
 * His phone and his PC showed different figures because each browser keeps its own copy of the
 * book (fp_state_v1) and its own price cache (fp_cache_v1); nothing on the screen said so. This
 * line says it, on every screen: the build, how many holdings this device's book has, which
 * session's close the figures come from, when prices were last fetched here, and - in amber -
 * that this device is not sharing its book with the other one. Tapping it opens the detail.
 * Nothing here changes any figure; it only reports what is already on screen. */
var SNAP_STAMP_KEY = 'fp_snap_stamp_v1';
var SNAP_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// last time the book changed on this device (written by save())
function snapStamp(t) {
  try {
    if (t) localStorage.setItem(SNAP_STAMP_KEY, String(t));
    return +localStorage.getItem(SNAP_STAMP_KEY) || 0;
  } catch (e) { return 0; }
}
function snapRows() { try { return (S && S.holdings) ? S.holdings.length : 0; } catch (e) { return 0; } }
// when prices were last fetched here.
// 7.156: this is the same clock the portfolio line under the strip uses (priceNewest), so the two cannot show two
// different times for the same prices. The reading itself was already right; what was wrong was that the strip was
// drawn once at load and never again, so it kept the time of the previous session's last quote while the figures
// under it moved on. The redraw at the end of this file is the other half of the fix.
function snapFetchTs() {
  try { if (typeof priceNewest === 'function') { const t = priceNewest(); if (t) return t; } } catch (e) { }
  let mx = 0;
  try {
    Object.keys(CACHE.quotes || {}).forEach(function (k) {
      const t = +((CACHE.quotes[k] || {}).ts) || 0;
      if (t > mx) mx = t;
    });
  } catch (e) { }
  return mx;
}
// the session whose official close the figures come from (NSE bhavcopy date, yyyy-mm-dd)
function snapCloseDate() {
  try { const w = (typeof window !== 'undefined') ? window : {}; return (w.NseData && w.NseData.eodDate) ? w.NseData.eodDate() : ''; } catch (e) { return ''; }
}
// is this device's book shared with his other devices, or a copy on its own?
function snapMode() {
  try {
    if (typeof famOn === 'function' && famOn()) return { k: 'fam', t: 'family copy', ok: true, s: (typeof famStatus === 'function') ? famStatus() : 'family cloud on' };
  } catch (e) { }
  try {
    if (typeof ACC !== 'undefined' && ACC && typeof DEK !== 'undefined' && DEK) return { k: 'drive', t: 'Drive backup', ok: true, s: (typeof acctStatus === 'function') ? acctStatus() : 'signed in to Google' };
  } catch (e) { }
  return { k: 'local', t: 'not shared', ok: false, s: 'This device keeps its own copy of the book; it is not signed in to Family cloud' };
}
function snapDay(iso) {
  const p = String(iso || '').split('-');
  if (p.length !== 3 || !(+p[2])) return '';
  return (+p[2]) + ' ' + (SNAP_MON[(+p[1] || 0) - 1] || '');
}
function snapClock(ts) {
  if (!ts) return '';
  const d = new Date(+ts);
  let h = d.getHours(), m = d.getMinutes();
  const ap = h < 12 ? 'am' : 'pm';
  h = h % 12 || 12;
  return h + ':' + (m < 10 ? '0' : '') + m + ' ' + ap;
}
// the one line: build · book size · close date · fetched time · shared or not
function snapText() {
  const out = [];
  out.push('<b>v' + esc(APP_VERSION) + '</b>');
  out.push('<b>' + snapRows() + '</b> holdings');
  const cd = snapDay(snapCloseDate());
  if (cd) out.push('close ' + esc(cd));
  const ft = snapFetchTs();
  out.push(ft ? 'prices fetched ' + esc(snapClock(ft)) : 'no live prices yet');
  const m = snapMode();
  out.push(m.ok ? '<span>' + esc(m.t) + '</span>' : '<span class="snap-local">● not shared</span>');
  return out.join('<span class="snap-sep"> · </span>');
}
function snapDraw() {
  const el = document.getElementById('snapStrip');
  if (!el) return;
  if (typeof S === 'undefined' || !S || !S.holdings) { el.hidden = true; return; }
  const h = snapText();
  el.hidden = false;
  if (el.getAttribute('data-h') !== h) { el.innerHTML = h; el.setAttribute('data-h', h); }
}
function snapOpen() {
  const rows = snapRows(), cd = snapCloseDate(), ft = snapFetchTs(), m = snapMode(), st = snapStamp(0);
  openSheet('What this screen is showing', (body) => {
    const line = (k, v, cls) => '<div class="row between" style="padding:5px 0;gap:12px"><span class="muted">' + esc(k) + '</span><b class="' + (cls || '') + '" style="text-align:right">' + esc(v) + '</b></div>';
    let x = '';
    x += line('Build', 'v' + APP_VERSION + (typeof WEB !== 'undefined' && WEB ? ' · web' : ''));
    x += line('This device’s book', rows + ' holdings' + (st ? ' · changed ' + fmtLocal(new Date(st)) : ''));
    x += line('Prices from', cd ? 'NSE close ' + snapDay(cd) : 'no NSE close loaded yet');
    x += line('Last fetched here', ft ? snapClock(ft) + ' · ' + fmtLocal(new Date(ft)) : 'not fetched on this device yet');
    x += line('Sharing', m.ok ? m.t : 'not shared', m.ok ? '' : 'snap-local');
    x += m.ok
      ? '<div class="card soft mt"><b>Shared:</b> ' + esc(m.s) + '. Your other devices show these same holdings.</div>'
      : '<div class="card soft warn-t mt">⚠️ <b>This device is not signed in, so it keeps its own copy.</b> The same link on your other device is a separate copy of the book with its own prices. Sign in here (Settings › Family cloud) or restore a backup there to make them one.</div>';
    x += '<div class="hint mt">If your phone and your PC disagree, compare these lines on both. The first one that differs is the reason: a different build is an old cached copy, a different holding count is a separate book, a different fetched time is a device that has not refreshed since.</div>';
    body.innerHTML = x;
  });
}
document.addEventListener('DOMContentLoaded', function () { try { snapDraw(); } catch (e) { } });
setTimeout(function () { try { snapDraw(); } catch (e) { } }, 1500);

// 7.156: the strip reports when prices were fetched here, so it has to move with the prices. It is redrawn after
// every render (the app renders when a price refresh finishes) and on a slow tick while the screen is visible.
// snapDraw only writes when the text has changed, so a redraw with nothing new costs nothing.
(function () {
  try {
    if (typeof window.render === 'function' && !window.render._snapWrapped) {
      const r0 = window.render;
      const wrapped = function () { const out = r0.apply(this, arguments); try { snapDraw(); } catch (e) { } return out; };
      wrapped._snapWrapped = true;
      window.render = wrapped;
    }
  } catch (e) { }
  try { setInterval(function () { try { if (!document.hidden) snapDraw(); } catch (e) { } }, 20000); } catch (e) { }
  try { document.addEventListener('visibilitychange', function () { try { if (!document.hidden) snapDraw(); } catch (e) { } }); } catch (e) { }
})();
