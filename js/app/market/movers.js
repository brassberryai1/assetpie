/* MarketPulse Pro 6.30 · Movers strip
 *
 * "Last 5 / 10 min me koi share me jyada move hui ho to who bhi batye before market indices."
 *
 * The 5 and 10 minute numbers come from the prices THIS app collected while it was open. There is no intraday history
 * feed behind them, so the tape is a local record: one point per stock per refresh, kept in localStorage so a reload or
 * a closed app does not lose the last hour, capped so it cannot grow.
 *
 * The rule: a window with no point near its start shows nothing for that stock and says so in words. It never shows a
 * number it cannot stand behind, and a gap is never filled with zero. Two windows, never blended into one figure.
 */
'use strict';
var MV_TAPE_KEY = 'mv_px_tape_v1';
var MV_KEEP_MS = 75 * 60000;    // keep a little over an hour of prices
var MV_MAX_POINTS = 240;        // per stock; at one a minute that is four hours, and the age cap bites first
var MV_MIN_GAP_MS = 25000;      // a second identical price inside 25 s is not a new point
var MV_NEAR_MS = 90000;         // a point has to be within 90 s of the moment a window asks for
// 6.34: the chosen window is remembered, so a reload does not silently put him back on 5 min
var MV_WIN = (function () { try { return +localStorage.getItem('mv_win') === 10 ? 10 : 5; } catch (e) { return 5; } })();
var MV_TAPE = null, MV_SAVE_AT = 0;
var MV_WARMED = false, MV_WARM_ERR = null;   // the candle warm-up runs at most once per app open

function mvSyms() {
  var out = [];
  (S.holdings || []).forEach(function (h) {
    if (h.type !== 'stock' || !h.symbol) return;
    var ys = C.yahooSymbol(h.symbol, h.exchange || 'NSE');
    if (ys && out.indexOf(ys) < 0) out.push(ys);
  });
  return out;
}
function mvName(ys) {
  var h = (S.holdings || []).filter(function (x) { return x.type === 'stock' && x.symbol && C.yahooSymbol(x.symbol, x.exchange || 'NSE') === ys; })[0];
  return (h && (h.name || h.symbol)) || ys.replace(/\.(NS|BO)$/, '');
}
function mvTapeLoad() {
  if (MV_TAPE) return MV_TAPE;
  MV_TAPE = {};
  try { var raw = localStorage.getItem(MV_TAPE_KEY); if (raw) MV_TAPE = JSON.parse(raw) || {}; } catch (e) { MV_TAPE = {}; }
  var cut = Date.now() - MV_KEEP_MS;
  Object.keys(MV_TAPE).forEach(function (k) {
    var a = (MV_TAPE[k] || []).filter(function (p) { return p && p[0] >= cut && isFinite(p[1]) && p[1] > 0; });
    if (a.length) MV_TAPE[k] = a.slice(-MV_MAX_POINTS); else delete MV_TAPE[k];
  });
  return MV_TAPE;
}
function mvTapeSave(force) {
  var now = Date.now();
  if (!force && now - MV_SAVE_AT < 30000) return;   // write at most every 30 s, so a refresh is not a disk write
  MV_SAVE_AT = now;
  try { localStorage.setItem(MV_TAPE_KEY, JSON.stringify(mvTapeLoad())); } catch (e) { }
}
// called from gotPrice() after every price the app stores
function mvTapeRecord() {
  var T = mvTapeLoad(), now = Date.now(), keep = mvSyms(), changed = false;
  var today = new Date(now).toDateString();
  keep.forEach(function (ys) {
    var q = (CACHE.quotes || {})[ys];
    if (!q || !isFinite(q.price) || q.price <= 0 || q.stale) return;
    // a point is the QUOTE'S OWN time and its source, never the moment the app received it: a cached or stale price
    // arriving again is not a new tick, and two prices from different sources are two prices, not a move.
    var ts = +q.time || 0;
    if (!(ts > 0)) return;
    var a = T[ys] || [];
    var last = a[a.length - 1];
    if (last && new Date(last[0]).toDateString() !== today) a = [];   // yesterday's tape is not today's move
    if (last && last[0] >= ts) return;                                // the same quote again, or an older one
    a.push([ts, +q.price, String(q.src || '')]);
    T[ys] = a.filter(function (p) { return p[0] >= now - MV_KEEP_MS; }).slice(-MV_MAX_POINTS);
    changed = true;
  });
  Object.keys(T).forEach(function (k) { if (keep.indexOf(k) < 0) delete T[k]; });   // a sold stock leaves the tape
  if (changed) mvTapeSave(false);
}
// the point at or near `msAgo`, from the same source as the price now, and only if it is that close: a gap is not bridged
function mvPointNear(sym, msAgo, src) {
  var a = mvTapeLoad()[sym] || [];
  if (!a.length) return null;
  var target = Date.now() - msAgo, best = null, bestD = Infinity;
  for (var i = 0; i < a.length; i++) {
    if (src !== undefined && String(a[i][2] || '') !== String(src || '')) continue;   // never mix sources in one comparison
    var d = Math.abs(a[i][0] - target);
    if (d < bestD) { bestD = d; best = a[i]; }
  }
  if (!best || bestD > MV_NEAR_MS) return null;
  return best;
}
// ---------- 6.34: seed the tape from the exchange's own minutes ----------
// A closed app collects nothing, so a cold open used to show the empty sentence. On open, for the holdings on the
// screen only, one Intraday Candle V3 request per stock fills the last minutes from the exchange itself.
function mvDelay(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }
function mvIstDay(ms) { return new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }); }
// a candle at the same minute replaces what this app recorded inside that minute: the exchange's own bar is the
// better evidence, and dropping the recorded point first is what stops the same minute being counted twice.
function mvSeedFromCandles(ys, bars) {
  if (!ys || !bars || !bars.length) return 0;
  var T = mvTapeLoad(), now = Date.now(), today = mvIstDay(now);
  var a = (T[ys] || []).filter(function (p) { return mvIstDay(p[0]) === today; });   // never across the overnight break
  var added = 0;
  bars.forEach(function (b) {
    var ts = +b[0], px = +b[1];
    if (!(ts > 0) || !(px > 0)) return;
    if (mvIstDay(ts) !== today) return;
    if (ts < now - MV_KEEP_MS || ts > now + 60000) return;
    a = a.filter(function (p) { return Math.abs(p[0] - ts) >= 60000; });
    a.push([ts, px, 'upstox']);
    added++;
  });
  if (!added) return 0;
  a.sort(function (x, y) { return x[0] - y[0]; });
  T[ys] = a.slice(-MV_MAX_POINTS);
  return added;
}
function mvStripOnScreen() {
  var el = document.getElementById('mvStrip');
  if (!el) return false;                                   // not on this screen at all
  var r = el.getBoundingClientRect();
  return r.width > 0 && r.top < (window.innerHeight || 800) * 2;
}
var MV_NOCANDLE = {};   // 7.138: symbol -> why it has no intraday bars, so the row can say it instead of vanishing
function mvWarmUp() {
  if (MV_WARMED) return Promise.resolve(0);
  if (!window.Upstox || !Upstox.candles) return Promise.resolve(0);
  if (!mvStripOnScreen()) return Promise.resolve(0);
  if (!(C.isMarketOpen && C.isMarketOpen())) return Promise.resolve(0);   // no minutes to fetch when the market is shut
  if (!Upstox.hasToken()) { MV_WARM_ERR = { kind: 'token' }; return Promise.resolve(0); }
  var hs = (S.holdings || []).filter(function (h) { return h.type === 'stock' && h.symbol; }).slice(0, 12);
  if (!hs.length) return Promise.resolve(0);
  MV_WARMED = true;
  var added = 0, stop = false, i = 0;
  function step() {
    if (stop || i >= hs.length) return Promise.resolve(added);
    var h = hs[i++];
    var ys = C.yahooSymbol(h.symbol, h.exchange || 'NSE');
    var ks = (Upstox.keysFor ? Upstox.keysFor(h) : []) || [];
    if (!ys || !ks.length) return mvDelay(60).then(step);
    // 7.138: both segment keys are tried (Upstox answers 400 for the segment a scrip is not listed on). If both are
    // refused the stock is remembered with that reason and the strip shows a dash and the reason, not an empty space.
    return (Upstox.candlesFor ? Upstox.candlesFor(ks) : Upstox.candles(ks[0])).then(function (bars) {
      delete MV_NOCANDLE[ys];
      added += mvSeedFromCandles(ys, bars);
      return mvDelay(150).then(step);           // at most ~7 requests a second: far under 50/s and 500/min
    }, function (e) {
      // a refused token or a rate limit stops the warm-up there and then: no retry, no hammering
      if (e && (e.kind === 'token' || e.kind === 'rate')) { MV_WARM_ERR = { kind: e.kind }; stop = true; }
      else if (e && (e.kind === 'nocandle' || e.kind === 'key')) MV_NOCANDLE[ys] = 'no intraday data from Upstox for this stock';
      return mvDelay(120).then(step);
    });
  }
  return step().then(function (n) {
    if (n) { mvTapeSave(true); render(true); }
    return n;
  }).catch(function () { return 0; });
}

// every holding that has a price now AND a point near the start of this window
function mvRows(win, withGaps) {
  var rows = [];
  mvSyms().forEach(function (ys) {
    var q = (CACHE.quotes || {})[ys];
    if (!q || !isFinite(q.price) || q.price <= 0) return;
    var from = mvPointNear(ys, win * 60000, q.src);
    if (!from || !(from[1] > 0)) return;
    if (+q.time && from[0] >= +q.time) return;   // the two points must be two different quotes, oldest first
    rows.push({ sym: ys, name: mvName(ys), from: from[1], to: +q.price, pct: (q.price - from[1]) / from[1] * 100, at: from[0], src: q.src || '' });
  });
  rows.sort(function (a, b) { return Math.abs(b.pct) - Math.abs(a.pct); });
  // 7.138: a stock the exchange refused candle data for is listed with a dash and the reason, at the end, rather than
  // leaving a gap he cannot explain. Only the drawing path asks for these (withGaps), never the "is the window empty"
  // test, so a gap row can never make an empty window look full.
  if (withGaps) {
    var have = {};
    rows.forEach(function (r) { have[r.sym] = 1; });
    Object.keys(MV_NOCANDLE).forEach(function (ys) {
      if (have[ys]) return;
      if (mvSyms().indexOf(ys) < 0) return;
      rows.push({ sym: ys, name: mvName(ys), nocandle: true, pct: NaN, reason: MV_NOCANDLE[ys] });
    });
  }
  return rows;
}
function mvThinText(win) {
  var other = win === 5 ? 10 : 5;
  var otherHas = mvRows(other).length > 0;
  // 6.34: a tap has to change what he reads. The sentence always names the window on screen, and when both windows
  // are empty it says that in so many words instead of repeating the same line twice.
  if (!otherHas) {
    return bi('Both windows are empty: this phone has no price from 5 or 10 minutes ago yet. Showing the ' + win + ' min window. The app keeps a price each time it refreshes while it is open.',
      'दोनों अवधि खाली हैं: इस फ़ोन पर 5 या 10 मिनट पुराना कोई भाव अभी नहीं है। अभी ' + win + ' मिनट की अवधि दिख रही है। ऐप खुला रहने पर हर रीफ़्रेश पर एक भाव सहेजता है।');
  }
  return bi('No price from ' + win + ' min ago is on this phone yet, so the last ' + win + ' minutes show nothing. The ' + other + ' min window has data.',
    win + ' मिनट पुराना कोई भाव इस फ़ोन पर अभी नहीं है, इसलिए पिछले ' + win + ' मिनट के लिए कुछ नहीं दिखाया गया। ' + other + ' मिनट की अवधि में भाव हैं।');
}
// why a window is empty: the token is a reason the card can name, and it is not the phone's fault
function mvEmptyText(win) {
  if (MV_WARM_ERR && MV_WARM_ERR.kind === 'token') {
    return bi('The Upstox token on this device is missing or was not accepted, so the last ' + win + ' minutes cannot be filled in. Enter or renew it in Settings > Upstox prices.',
      'इस डिवाइस पर Upstox टोकन नहीं है या स्वीकार नहीं हुआ, इसलिए पिछले ' + win + ' मिनट नहीं भरे जा सके। सेटिंग्स > Upstox भाव में टोकन डालें या नया बनाएं।');
  }
  if (MV_WARM_ERR && MV_WARM_ERR.kind === 'rate') {
    return bi('Upstox asked this app to slow down, so the last ' + win + ' minutes were not filled in this time. It will try again the next time the app opens.',
      'Upstox ने इस ऐप को धीमा करने को कहा, इसलिए इस बार पिछले ' + win + ' मिनट नहीं भरे गए। अगली बार ऐप खुलने पर फिर कोशिश होगी।');
  }
  return mvThinText(win);
}
function mvWhen(ms) {
  return new Date(ms).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' });
}
// one row of detail: name, the price it came from, the price now, and the move (signed: a faller is shown, not hidden)
function mvRowHtml(r, asDiv) {
  if (r && r.nocandle) {
    // 7.138: a dash with a reason. The row still names the stock, so a missing chart is never a mystery.
    var gap = '<span class="mv-nm">' + esc(r.name) + '</span><span class="mv-px muted">\u2014</span><span class="mv-pct muted" style="font-size:11px">' + esc(r.reason || 'no intraday data') + '</span>';
    return asDiv ? '<div class="mv-row">' + gap + '</div>' : '<div class="mv-row">' + gap + '</div>';
  }
  var up = r.pct >= 0;
  var inner = '<span class="mv-nm">' + esc(r.name) + '</span>' +
    '<span class="mv-px">' + C.fmtNum(r.from, 2) + ' \u2192 <b>' + C.fmtNum(r.to, 2) + '</b></span>' +
    '<span class="mv-pct ' + (up ? 'up' : 'down') + '">' + (up ? '+' : '') + r.pct.toFixed(2) + '%</span>';
  if (asDiv) return '<div class="mv-row">' + inner + '</div>';
  return '<button type="button" class="mv-row" data-mvopen="1">' + inner + '</button>';   // the window is named in the strip's title, so the row gives its room to the stock's name
}
// 6.35: the biggest move of EITHER sign is the top row, and when the other sign also moved that row is shown under it.
// Until 6.34 the strip showed one row, so a day when the biggest move was a gainer hid every faller.
function mvTopRows(win) {
  var rows = mvRows(win, true);                 // already sorted by size of move, biggest first
  if (!rows.length) return [];
  var top = rows[0], out = [top];
  var other = rows.filter(function (r) { return (r.pct >= 0) !== (top.pct >= 0); })[0];
  if (other) out.push(other);
  return out;
}
function moversStripHtml() {
  var rows = mvRows(MV_WIN, true);
  var shown = mvTopRows(MV_WIN);
  var held = mvSyms().length;
  var seg = '<span class="mv-seg" role="group" aria-label="' + esc(bi('Mover window', 'मूवर अवधि')) + '">' +
    [5, 10].map(function (w) { return '<button type="button" data-mvwin="' + w + '" class="' + (w === MV_WIN ? 'on' : '') + '" aria-pressed="' + (w === MV_WIN) + '">' + esc(bi(w + ' min', w + ' मिनट')) + '</button>'; }).join('') + '</span>';
  var body;
  if (!held) body = '<div class="hint">' + esc(bi('No shares in your holdings yet.', 'आपकी होल्डिंग्स में अभी कोई शेयर नहीं है।')) + '</div>';
  else if (!rows.length) body = '<div class="hint mv-thin">' + esc(mvEmptyText(MV_WIN)) + '</div>';
  else {
    // the biggest move of either sign, then the biggest of the other sign when there is one; the rows open the full list
    // no "and N more" chip in the row: at 369 px it took the room the stock's name needed. The row opens the full list.
    body = shown.map(function (r) { return mvRowHtml(r); }).join('');
  }
  return '<div class="card mv-strip" id="mvStrip"><div class="row between mv-top"><b>' + esc(bi('Movers · last ' + MV_WIN + ' min', 'मूवर · पिछले ' + MV_WIN + ' मिनट')) + '</b>' + seg + '</div>' + body +
    '<div class="hint mv-src">' + esc(bi('Last ' + MV_WIN + ' min · from the prices this app collected · not a signal to trade', 'पिछले ' + MV_WIN + ' मिनट · इस ऐप ने जो भाव जुटाए उनसे · खरीद-बेचने का संकेत नहीं')) + '</div></div>';
}
// 6.34: the window chips are handled on the document, not on the buttons a render just made. Until 6.33 the handler
// was attached inside the indices refresh, so on a cold open the chips had no handler at all and a tap did nothing.
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest ? e.target.closest('[data-mvwin]') : null;
  if (!b) return;
  e.preventDefault();
  e.stopPropagation();
  var w = +b.getAttribute('data-mvwin') === 10 ? 10 : 5;
  MV_WIN = w;
  try { localStorage.setItem('mv_win', String(w)); } catch (er) { }
  render(true);
}, true);
function mvWire() {
  var strip = document.getElementById('mvStrip');
  if (!strip) return;
  // 6.35: every row in the strip opens the full list, so the second row (the other sign) is as tappable as the first
  $$('[data-mvopen]', strip).forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); mvOpenList(); }; });
  // the warm-up is asked for here because this only runs when the strip is actually on the screen
  if (typeof mvWarmUp === 'function') setTimeout(function () { mvWarmUp(); }, 900);
}
function mvOpenList() {
  var rows = mvRows(MV_WIN, true);
  var upN = rows.filter(function (r) { return r.pct >= 0; }).length, dnN = rows.length - upN;
  openSheet(bi('Movers · last ' + MV_WIN + ' min', 'मूवर · पिछले ' + MV_WIN + ' मिनट'), function (body) {
    if (!rows.length) { body.innerHTML = '<div class="hint">' + esc(mvEmptyText(MV_WIN)) + '</div>'; return; }
    // 6.35: the count is built from the list underneath it, and both signs are named
    body.innerHTML = '<div class="hint">' + esc(bi(upN + ' up · ' + dnN + ' down, biggest move first', upN + ' चढ़े · ' + dnN + ' गिरे, सबसे बड़ा बदलाव पहले')) + '</div>' +
      '<div class="mv-list">' + rows.map(function (r) { return mvRowHtml(r, true); }).join('') + '</div>' +
      '<div class="hint mt">' + esc(bi('Each move compares the price this app collected ' + MV_WIN + ' minutes ago with the price now. From the prices this app collected, not a signal to trade.',
        'हर बदलाव ' + MV_WIN + ' मिनट पहले इस ऐप ने जो भाव जुटाया था और अब के भाव की तुलना है। इस ऐप ने जो भाव जुटाए उनसे, खरीद-बेचने का संकेत नहीं।')) + '</div>';
  }, '', { size: 'form' });
}
