/* MarketPulse Pro · 7.74: the ask box. Share-market questions only, answered from the app's own data.
 *
 * His words (16 Dec 2026): "aaj kis sector me kya raha, aaj kis ka volume achha tha", and a share's price,
 * dividend, bonus, split, holdings, movers. This answers exactly those, from files the app already holds:
 *   data/nse/eod.json         the day's whole-market bhavcopy (close, previous close, volume) - sector moves,
 *                             volume leaders, and any share's price and one-day move
 *   data/nse/history.json     daily closes for the tracked symbols - a share's return over a window
 *   data/stock-list.json      every NSE / BSE listed share (refreshed weekly, new listings included) - name lookup
 *   data/nse/actions.json     corporate actions, when the daily pull has produced it (dividends, bonus, splits)
 *   the app's own portfolio   biggest gainer and loser among his holdings
 *
 * It never guesses. A question outside share-market questions gets one short line saying so, and a fact it does not
 * have says it has nothing on record instead of inventing a number. */
'use strict';
var ASK_CACHE = { eod: null, eodAt: 0, hist: null, histAt: 0, list: null, listAt: 0, actions: null, actionsAt: 0, listAt2: 0 };
var ASK_TTL = 10 * 60000;

function askFetch(url) {
  return fetch(url, { cache: 'no-store', credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
}
function askEod() {
  if (ASK_CACHE.eod && Date.now() - ASK_CACHE.eodAt < ASK_TTL) return Promise.resolve(ASK_CACHE.eod);
  return askFetch('data/nse/eod.json').then(function (j) { ASK_CACHE.eod = j; ASK_CACHE.eodAt = Date.now(); return j; });
}
function askHist() {
  if (ASK_CACHE.hist) return Promise.resolve(ASK_CACHE.hist);
  return askFetch('data/nse/history.json').then(function (j) { ASK_CACHE.hist = j; return j; }).catch(function () { return null; });
}
function askList() {
  if (ASK_CACHE.list) return Promise.resolve(ASK_CACHE.list);
  return askFetch('data/stock-list.json').then(function (j) { ASK_CACHE.list = j; return j; }).catch(function () { return null; });
}
function askActions() {
  if (ASK_CACHE.actions) return Promise.resolve(ASK_CACHE.actions);
  return askFetch('data/nse/actions.json').then(function (j) { ASK_CACHE.actions = j; return j; }).catch(function () { return null; });
}
function askNum(v) { var n = +v; return isFinite(n) ? n : 0; }
function askPct(v) { return (v > 0 ? '+' : '') + (Math.round(v * 100) / 100).toFixed(2) + '%'; }
function askMoney(v) {
  var n = Math.abs(+v || 0);
  if (n >= 1e7) return 'Rs ' + (n / 1e7).toFixed(2) + ' cr';
  if (n >= 1e5) return 'Rs ' + (n / 1e5).toFixed(2) + ' lakh';
  return 'Rs ' + Math.round(n).toLocaleString('en-IN');
}
function askDay(iso) {
  var p = String(iso || '').split('-');
  if (p.length !== 3) return String(iso || '');
  var M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return (+p[2]) + ' ' + (M[(+p[1] || 0) - 1] || '');
}
function askToday() { return new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10); }

// ---------- the four answers that need nothing new ----------
// sector performance: every symbol in the bhavcopy, grouped by the app's own sector map
function askSectorRows(eod) {
  var q = (eod && eod.q) || {}, S2 = window.Sectors;
  if (!S2 || !S2.lookup) return [];
  var acc = {};
  Object.keys(q).forEach(function (sym) {
    var row = q[sym]; if (!row) return;
    var c = askNum(row[3]), pc = askNum(row[4]);
    if (!(c > 0) || !(pc > 0)) return;
    var sec = S2.lookup(sym, '', '');
    sec = (sec && sec.sector) || 'Unclassified';
    if (sec === 'Unclassified') return;
    var a = acc[sec] || (acc[sec] = { n: 0, sum: 0, up: 0, down: 0 });
    var d = (c - pc) / pc * 100;
    if (Math.abs(d) > 20) return;                       // a split or a bad print, not a day's move
    a.n++; a.sum += d; if (d > 0) a.up++; else if (d < 0) a.down++;
  });
  var out = [];
  Object.keys(acc).forEach(function (k) { var a = acc[k]; if (a.n >= 3) out.push({ sector: k, avg: a.sum / a.n, up: a.up, down: a.down, n: a.n }); });
  out.sort(function (x, y) { return y.avg - x.avg; });
  return out;
}
function askVolumeRows(eod, n) {
  var q = (eod && eod.q) || {}, out = [];
  Object.keys(q).forEach(function (sym) {
    var row = q[sym]; if (!row) return;
    var c = askNum(row[3]), v = askNum(row[5]), pc = askNum(row[4]);
    if (!(c > 0) || !(v > 0)) return;
    out.push({ symbol: sym, value: c * v, volume: v, pct: pc > 0 ? (c - pc) / pc * 100 : 0, price: c });
  });
  out.sort(function (a, b) { return b.value - a.value; });
  return out.slice(0, n || 10);
}
// his own book: the biggest gainer and loser today, from the quotes already on the device
function askBookRows(n) {
  var rows = [], now = Date.now();
  (S && S.holdings ? S.holdings : []).forEach(function (h) {
    if (!h || h.type !== 'stock' || !h.symbol) return;
    var ys = (typeof C !== 'undefined' && C.yahooSymbol) ? C.yahooSymbol(h.symbol, h.exchange) : (String(h.symbol).toUpperCase() + '.NS');
    var q = CACHE && CACHE.quotes ? CACHE.quotes[ys] : null;
    if (!q) return;
    var m = C.stockMetrics(h, q, now);
    if (!m.dayKnown || !isFinite(m.dayChangePct)) return;
    rows.push({ symbol: h.symbol, name: h.name || h.symbol, pct: m.dayChangePct, change: m.dayChange, price: m.price, value: m.marketValue });
  });
  rows.sort(function (a, b) { return b.pct - a.pct; });
  return { up: rows.slice(0, n || 5), down: rows.slice(-(n || 5)).reverse() };
}
// one share: price today, its one-day move, and its return over a window when the app has the history
function askShare(sym, list) {
  return Promise.all([askEod(), askHist()]).then(function (r) {
    var eod = r[0], hist = r[1], row = (eod.q || {})[sym], out = { symbol: sym, name: '', price: 0, pct: 0, close: '', wins: [] };
    if (list && list.rows) {
      for (var i = 0; i < list.rows.length; i++) { if (String(list.rows[i][0]).toUpperCase() === sym) { out.name = list.rows[i][1] || ''; break; } }
    }
    if (row) {
      out.price = askNum(row[3]); out.close = eod.date || '';
      var pc = askNum(row[4]); if (pc > 0) out.pct = (out.price - pc) / pc * 100;
      out.h52 = askNum(row[6]); out.l52 = askNum(row[7]); out.volume = askNum(row[5]);
    }
    if (hist && hist.s && hist.s[sym] && hist.base) {
      var arr = hist.s[sym], base = Date.parse(hist.base + 'T00:00:00Z');
      var last = 0; for (var k = arr.length - 1; k >= 0; k--) { if (askNum(arr[k]) > 0) { last = askNum(arr[k]); break; } }
      [[5, '1 week'], [21, '1 month'], [63, '3 months'], [126, '6 months'], [252, '1 year']].forEach(function (w) {
        var i2 = arr.length - 1 - w[0];
        var old = i2 >= 0 ? askNum(arr[i2]) : 0;
        if (old > 0 && last > 0) out.wins.push({ label: w[1], pct: (last - old) / old * 100 });
      });
    }
    return out;
  });
}
// every listed share: exact symbol, then a name that contains what he typed
function askFindSymbol(q, list) {
  var t = String(q || '').toUpperCase().replace(/[^A-Z0-9&.\- ]/g, ' ').trim();
  if (!t || !list || !list.rows) return null;
  var words = t.split(/\s+/).filter(function (w) { return w.length >= 2; });
  var i, r;
  for (i = 0; i < list.rows.length; i++) { r = list.rows[i]; if (String(r[0]).toUpperCase() === t) return { symbol: r[0], name: r[1] }; }
  for (i = 0; i < list.rows.length; i++) { r = list.rows[i]; if (String(r[4]).toUpperCase() === t) return { symbol: r[0] || r[4], name: r[1] }; }
  for (var w = 0; w < words.length; w++) {
    var word = words[w];
    if (word.length < 3) continue;
    for (i = 0; i < list.rows.length; i++) {
      r = list.rows[i];
      if (r[1] && String(r[1]).toUpperCase().indexOf(word) === 0) return { symbol: r[0] || r[4], name: r[1] };
    }
  }
  return null;
}

// one share's dividends: Yahoo's own dividend events on the daily chart the app already calls (free, no key).
// It is history, not an announcement: every row is an ex-date that has already been set, with its amount.
function askDivs(sym) {
  var ys = (typeof C !== 'undefined' && C.yahooSymbol) ? C.yahooSymbol(sym, 'NSE') : (String(sym).toUpperCase() + '.NS');
  if (typeof yahoo !== 'function') return Promise.resolve(null);
  return yahoo('/v8/finance/chart/' + encodeURIComponent(ys) + '?range=2y&interval=1d&events=div').then(function (t) {
    var j = typeof t === 'string' ? JSON.parse(t) : t;
    var r = j && j.chart && j.chart.result && j.chart.result[0];
    var ev = (r && r.events && r.events.dividends) || {};
    var out = Object.keys(ev).map(function (k) { return { ts: (+k) * 1000, amount: askNum(ev[k].amount) }; }).filter(function (x) { return x.amount > 0; });
    out.sort(function (a, b) { return b.ts - a.ts; });
    return out;
  }).catch(function () { return null; });
}

// ---------- what it will not answer ----------
var ASK_OUT = /weather|mausam|cricket|movie|news about|politics|election|recipe|khana|restaurant|flight|hotel|doctor|email|whatsapp|python|code|joke|kahani|story|song|gaana|poem|shayari|translate|anuvad/i;
function askOutside(q) { return ASK_OUT.test(String(q || '')); }
var ASK_REFUSE = 'That is outside the share market. I answer only about prices, sectors, volume, dividends and your own holdings.';

// ---------- routing ----------
function askAnswer(q) {
  var t = String(q || '').trim();
  if (!t) return Promise.resolve({ title: 'Ask', html: '<p class="hint">Ask about a sector, the most traded share, your own biggest gainer, a share\u2019s price or its dividend. Example: “RELIANCE price”, “sector today”, “volume today”, “my biggest gainer”, “dividend this month”.</p>' });
  if (askOutside(t)) return Promise.resolve({ title: 'Ask', html: '<p>' + esc(ASK_REFUSE) + '</p>' });
  var low = t.toLowerCase();
  if (/sector|सेक्टर|sektor/.test(low)) return askEod().then(function (eod) {
    var rows = askSectorRows(eod);
    if (!rows.length) return { title: 'Sector', html: '<p>The NSE bhavcopy has not loaded yet. Ask again in a moment.</p>' };
    var up = rows.slice(0, 4), down = rows.slice(-4).reverse();
    var line = function (r, cls) { return '<div class="row between" style="padding:4px 0"><span>' + esc(r.sector) + ' <small class="muted">' + r.up + ' up · ' + r.down + ' down</small></span><b class="' + cls + '">' + esc(askPct(r.avg)) + '</b></div>'; };
    return { title: 'Sectors today · ' + askDay(eod.date), html: '<b>Top</b>' + up.map(function (r) { return line(r, 'up'); }).join('') + '<div class="hint mt">Bottom</div>' + down.map(function (r) { return line(r, 'down'); }).join('') + '<div class="hint mt">Average of every share in the sector, NSE bhavcopy ' + esc(askDay(eod.date)) + ' se.</div>' };
  });
  if (/volume|volum|traded|sabse zyada|most active/.test(low)) return askEod().then(function (eod) {
    var rows = askVolumeRows(eod, 10);
    if (!rows.length) return { title: 'Volume', html: '<p>The bhavcopy has not loaded yet.</p>' };
    return { title: 'Most traded today · ' + askDay(eod.date), html: rows.map(function (r, i) { return '<div class="row between" style="padding:4px 0"><span>' + (i + 1) + '. <b>' + esc(r.symbol) + '</b></span><span>' + esc(askMoney(r.value)) + ' <small class="' + (r.pct >= 0 ? 'up' : 'down') + '">' + esc(askPct(r.pct)) + '</small></span></div>'; }).join('') + '<div class="hint mt">Traded value (close × volume), NSE bhavcopy ' + esc(askDay(eod.date)) + '.</div>' };
  });
  if (/mera|meri|my |portfolio|holding|gainer|loser|sabse bada|sabse zyada up|sabse zyada down/.test(low)) {
    var b = askBookRows(5);
    if (!b.up.length) return Promise.resolve({ title: 'Aapka portfolio', html: '<p>No quotes yet today. Refresh on Home first.</p>' });
    var row = function (r, cls) { return '<div class="row between" style="padding:4px 0"><span><b>' + esc(r.symbol) + '</b> <small class="muted">' + esc(askMoney(r.value)) + '</small></span><b class="' + cls + '">' + esc(askPct(r.pct)) + '</b></div>'; };
    return Promise.resolve({ title: 'Aapke portfolio me aaj', html: '<b>Top</b>' + b.up.map(function (r) { return row(r, 'up'); }).join('') + '<div class="hint mt">Bottom</div>' + b.down.map(function (r) { return row(r, 'down'); }).join('') + '<div class="hint mt">Only holdings that have a price today.</div>' });
  }
  if (/dividend|bonus|split|rights|action|ex-date|ex date/.test(low)) return askList().then(function (list) {
    var want = askFindSymbol(t.replace(/dividend|bonus|split|rights|action|ex-date|ex date|ka|ki|kab|hai|is|mahine|month|of|the|show|me/gi, ' '), list);
    if (!want) return { title: 'Dividends', html: '<p>Which share? Ask like “ITC dividend”. A market-wide dividend list needs a daily pull that is not running yet.</p>' };
    var sym = String(want.symbol || '').toUpperCase();
    return Promise.all([askDivs(sym), askActions()]).then(function (r) {
      var divs = r[0], acts = r[1];
      var act = acts && acts.rows ? acts.rows.filter(function (x) { return String(x[0]).toUpperCase() === sym; }) : [];
      if (!divs || !divs.length) {
        return { title: esc(sym) + ' · dividends', html: '<p>No dividend on record for ' + esc(want.name || sym) + ' in the last two years.</p>' + (act.length ? act.map(function (x) { return '<div class="row between" style="padding:4px 0"><span>' + esc(x[3]) + '<br><small>' + esc(x[4]) + '</small></span><b>' + esc(askDay(x[2])) + '</b></div>'; }).join('') : '') };
      }
      var yr = Date.now() - 365 * 86400000;
      var last12 = divs.filter(function (d) { return d.ts >= yr; });
      var sum12 = last12.reduce(function (a, d) { return a + d.amount; }, 0);
      var rows = divs.slice(0, 8).map(function (d) { return '<div class="row between" style="padding:4px 0"><span>' + esc(askDay(new Date(d.ts + 5.5 * 3600000).toISOString().slice(0, 10))) + ' ' + esc(String(new Date(d.ts).getUTCFullYear())) + '</span><b>Rs ' + esc(d.amount.toFixed(2)) + '</b></div>'; }).join('');
      return { title: esc(sym) + ' · dividends', html: (sum12 ? '<div class="row between" style="padding:4px 0"><span>Last 12 months</span><b>Rs ' + esc(sum12.toFixed(2)) + ' per share</b></div>' : '') + rows + (act.length ? '<div class="hint mt">BSE corporate action</div>' + act.map(function (x) { return '<div style="padding:3px 0"><small>' + esc(x[4]) + ' · ' + esc(askDay(x[2])) + '</small></div>'; }).join('') : '') + '<div class="hint mt">Ex-dates and amounts from Yahoo Finance; they are already-announced dates, not today\u2019s news.</div>' };
    });
  });
  // otherwise: a share's name or symbol
  return askList().then(function (list) {
    var hit = askFindSymbol(t.replace(/ka |ki |kya |price|bhav|rate|return|kitna|hai|\?/gi, ' '), list);
    if (!hit) return { title: 'Ask', html: '<p>“' + esc(t) + '” did not match a listed share. Try the symbol, e.g. “RELIANCE price”.</p>' };
    return askShare(String(hit.symbol).toUpperCase(), list).then(function (s) {
      if (!s.price) return { title: esc(s.symbol), html: '<p>' + esc(s.name || s.symbol) + ' has no price on record today.</p>' };
      var w = s.wins.map(function (x) { return '<div class="row between" style="padding:3px 0"><span>' + esc(x.label) + '</span><b class="' + (x.pct >= 0 ? 'up' : 'down') + '">' + esc(askPct(x.pct)) + '</b></div>'; }).join('');
      return { title: esc(s.symbol) + ' · ' + esc(s.name || ''), html: '<div class="row between" style="padding:4px 0"><span>Close ' + esc(askDay(s.close)) + '</span><b>' + esc('Rs ' + s.price.toFixed(2)) + '</b></div>' + '<div class="row between" style="padding:4px 0"><span>Today</span><b class="' + (s.pct >= 0 ? 'up' : 'down') + '">' + esc(askPct(s.pct)) + '</b></div>' + (s.h52 ? '<div class="row between" style="padding:4px 0"><span>52-week</span><b>' + esc(s.l52.toFixed(2) + ' – ' + s.h52.toFixed(2)) + '</b></div>' : '') + (w ? '<div class="hint mt">Return</div>' + w : '<div class="hint mt">A longer-window return is kept only for tracked symbols.</div>') };
    });
  });
}

// ---------- the box ----------
function openAsk() {
  openSheet('Ask · share market only', function (body) {
    body.innerHTML = '<p class="hint">Ask about a sector, the most traded share, your own biggest gainer, a share\u2019s price or its dividend. Example: “RELIANCE price”, “sector today”, “volume today”, “my biggest gainer”, “dividend this month”.</p>' +
      '<input id="askQ" type="text" placeholder="Type your question…" autocomplete="off" style="color:#000 !important;background:#fff !important;-webkit-text-fill-color:#000;padding:10px 12px;border-radius:12px;border:1px solid #999;font-size:16px;width:100%">' +
      '<div class="row wrap gap mt"><button class="btn grow" id="askGo" type="button">Ask</button></div>' +
      '<div id="askOut" class="mt"></div>';
    var q = document.getElementById('askQ'), out = document.getElementById('askOut');
    function go() {
      var t = String(q.value || '').trim();
      out.innerHTML = '<p class="hint">Looking…</p>';
      askAnswer(t).then(function (a) { out.innerHTML = '<div><b>' + esc(a.title) + '</b></div>' + a.html; },
        function (e) { out.innerHTML = '<p>No answer: ' + esc((e && e.message) || 'error') + '</p>'; });
    }
    document.getElementById('askGo').onclick = go;
    q.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
    setTimeout(function () { try { q.focus(); } catch (e) { } }, 200);
  });
}
document.addEventListener('DOMContentLoaded', function () {
  var b = document.getElementById('askOpen');
  if (b) b.onclick = openAsk;
  var t = document.getElementById('askTop');   // 7.76: the top bar, right beside search, on every screen
  if (t) t.onclick = openAsk;
});
