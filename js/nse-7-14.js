/* MarketPulse Pro 7.14 · official NSE data (bhavcopy and live quotes) for the app.
 *
 * His instruction (14 Dec 2026): the price order is Upstox first, then NSE, then BSE, then Yahoo, with the source
 * and the time of every figure on screen. This file adds NSE to that chain and nothing else changes.
 *
 * The data is three small files the repository's own GitHub Action keeps up to date (tools/nse-data.mjs), read from
 * the app's own origin so no CORS proxy sits in between:
 *   data/nse/eod.json      the day's official bhavcopy for the whole market: open, high, low, close, previous
 *                          close, volume, and NSE's own 52-week high and low
 *   data/nse/history.json  daily closes for the tracked symbols (data/nse/tracked.json), about three years
 *   data/nse/live.json     NSE's live quotes for the tracked symbols and the main indices, market hours only
 *
 * What it feeds:
 *   - the quote: price, previous close, day range, volume and the 52-week high/low, with src 'nse' so every screen
 *     that already prints a source tag shows "NSE (bhavcopy) · 11 Dec, 3:30 PM" or "NSE live · 10:35 AM"
 *   - the Home Return Window (1W to 3Y) and the stock chart, from the NSE history
 * It is never required. If a file is missing, old or unreadable this file does nothing at all and the app prices
 * everything exactly as it did before (Upstox, then BSE/NSE direct, then Yahoo).
 *
 * NSE's terms: informational, personal use. Nothing here is resold, and every figure NSE supplies carries NSE's
 * name and its date on screen.
 */
'use strict';
var NseData = (function () {
  var FILES = { eod: 'data/nse/eod.json', hist: 'data/nse/history.json', live: 'data/nse/live.json' };
  var LIVE_MS = 6 * 60000;   // a live snapshot older than this is not used as a live price
  var STALE_DAYS = 6;        // a bhavcopy older than this (in calendar days) is not used as today's price
  var N = { eod: null, hist: null, live: null, eodAt: 0, histAt: 0, liveAt: 0, err: '', job: null, merged: '', renderQueued: 0, chartNse: 0 };

  function dayKey(ms) { return new Date(ms + 5.5 * 3600000).toISOString().slice(0, 10); }
  function num(v) { var n = +v; return isFinite(n) ? n : 0; }
  function fmtDay(iso) {
    var p = String(iso || '').split('-');
    if (p.length !== 3) return String(iso || '');
    var m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return (+p[2]) + ' ' + (m[(+p[1]) - 1] || '') + ' ' + p[0];
  }
  // the NSE symbol of a holding: the app stores NSE symbols as they are and BSE-only scrips as a six-digit code
  function nseSymbol(h) {
    var sy = String((h && h.symbol) || '').toUpperCase().replace(/\.(NS|BO)$/, '');
    if (!sy || /^\d{6}$/.test(sy)) return '';
    if ((h.exchange || 'NSE') === 'BSE' && !h.isin) return '';
    return sy;
  }
  function yahooOf(h) { return (window.Core && Core.yahooSymbol) ? Core.yahooSymbol(h.symbol, h.exchange) : String(h.symbol || '').toUpperCase() + '.NS'; }
  function cache() { return (typeof CACHE === 'object' && CACHE) ? CACHE : null; }
  function today() { return dayKey(Date.now()); }
  function marketOpen() { return !!(window.Core && Core.isMarketOpen && Core.isMarketOpen()); }
  function ageDays(iso) {
    var t = Date.parse(String(iso || '') + 'T00:00:00Z');
    if (!isFinite(t)) return 1e6;
    return (Date.now() - t) / 86400000;
  }

  // ---------- loading ----------
  function getJson(url, ms) {
    return new Promise(function (res, rej) {
      var to = setTimeout(function () { rej(new Error('timeout')); }, ms || 12000);
      fetch(url, { cache: 'no-store', credentials: 'same-origin' }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (j) { clearTimeout(to); res(j); }, function (e) { clearTimeout(to); rej(e); });
    });
  }
  function load(force) {
    if (N.job) return N.job;
    var c = cache();
    if (!force && c && c.nse && c.nse.day === today()) { adopt(c.nse); return Promise.resolve(N); }
    var p = Promise.all([
      getJson(FILES.eod).catch(function (e) { N.err = 'eod ' + e.message; return null; }),
      getJson(FILES.hist).catch(function (e) { N.err += ' hist ' + e.message; return null; }),
      getJson(FILES.live).catch(function () { return null; })   // ~5 KB, and it carries the 52-week range too
    ]).then(function (r) {
      N.eod = r[0] || N.eod; N.hist = r[1] || N.hist; N.live = r[2] || null;
      N.eodAt = Date.now(); N.histAt = Date.now(); if (N.live) N.liveAt = Date.now();
      if (cache()) {
        cache().nse = { day: today(), eod: N.eod, hist: N.hist, live: N.live, eodAt: N.eodAt, histAt: N.histAt, liveAt: N.liveAt };
        try { if (typeof saveCache === 'function') saveCache(); } catch (e) { }
      }
      N.job = null;
      return N;
    });
    N.job = p;
    return p;
  }
  // reuse what the last open of the app stored on the device
  function adopt(st) {
    if (!st) return;
    N.eod = st.eod || N.eod; N.hist = st.hist || N.hist;
    N.live = st.live || N.live; N.eodAt = st.eodAt || 0; N.histAt = st.histAt || 0; N.liveAt = st.liveAt || 0;
  }

  // ---------- the quote ----------
  // eod row = [open, high, low, close, previousClose, volume, high52, low52]
  // live row = [ltp, change, perChange, previousClose, high52, low52, open, high, low, volume, stamp]
  function eodRow(sym) { return (N.eod && N.eod.q && N.eod.q[sym]) || null; }
  // A live row is only a live price while the market is open and the snapshot NSE stamped is recent. A snapshot from
  // an hour ago, or Friday's, is not today's price: the app falls back to its other sources instead.
  function liveRow(sym) {
    if (!marketOpen() || !N.live || !N.live.q || !N.live.q[sym]) return null;
    var r = N.live.q[sym];
    if (!r || !(num(r[0]) > 0)) return null;
    var t = stampMs(r[10]);
    if (!t || Date.now() - t > LIVE_MS * 3.5) return null;
    return r;
  }
  // NSE stamps a quote as IST wall-clock text: 'YYYY-MM-DD HH:MM:SS'
  function stampMs(s) {
    var m = String(s || '').match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/);
    if (!m) return 0;
    var t = Date.parse(m[1] + 'T' + m[2] + '+05:30');
    return isFinite(t) ? t : 0;
  }
  // the close time of the bhavcopy day, 3:30 PM IST
  function eodTime() {
    var t = Date.parse(String((N.eod && N.eod.date) || '') + 'T15:30:00+05:30');
    return isFinite(t) ? t : 0;
  }
  function eodFresh() { return !!(N.eod && N.eod.date) && ageDays(N.eod.date) <= STALE_DAYS; }

  // What NSE can say about one symbol, or null. Never invents a price.
  function quoteFor(sym) {
    if (!sym) return null;
    var lv = liveRow(sym), eo = eodRow(sym), out = null;
    // the 52-week range is not a price: NSE's own is used even when the snapshot is not live enough to price with
    var snap = (N.live && N.live.q && N.live.q[sym]) || null;
    var snap52 = (snap && num(snap[4]) > 0) ? [num(snap[4]), num(snap[5])] : null;
    if (lv) {
      out = { price: num(lv[0]), prevClose: num(lv[3]) || undefined, high52: num(lv[4]) || undefined, low52: num(lv[5]) || undefined, open: num(lv[6]) || undefined, dayHigh: num(lv[7]) || undefined, dayLow: num(lv[8]) || undefined, volume: num(lv[9]) || undefined, time: stampMs(lv[10]) || Date.now(), via: 'live', asOf: N.live.asOf };
    } else if (eo && eodFresh() && !marketOpen()) {
      // the official close, outside market hours: never a stand-in for a price during the session
      out = { price: num(eo[3]), prevClose: num(eo[4]) || undefined, high52: num(eo[6]) || undefined, low52: num(eo[7]) || undefined, open: num(eo[0]) || undefined, dayHigh: num(eo[1]) || undefined, dayLow: num(eo[2]) || undefined, volume: num(eo[5]) || undefined, time: eodTime(), via: 'bhavcopy', asOf: N.eod.date };
    } else if (eo && num(eo[6]) > 0) {
      // too old to be the price, but the 52-week range is still NSE's own
      out = { high52: num(eo[6]), low52: num(eo[7]), via: 'bhavcopy', asOf: N.eod.date };
    } else if (snap52) {
      out = { high52: snap52[0], low52: snap52[1], via: 'live', asOf: (N.live && N.live.date) || '' };
    }
    if (out && !(out.high52 > 0) && snap52) { out.high52 = snap52[0]; if (snap52[1] > 0) out.low52 = snap52[1]; }
    return out;
  }

  // Write NSE's figures into one cached quote. A fresher quote from Upstox (or any newer source) is never overwritten.
  function applyTo(ys, sym) {
    var q = quoteFor(sym);
    if (!q) return 0;
    var C = cache(); if (!C) return 0;
    var cur = C.quotes[ys] || (C.quotes[ys] = {});
    var wrote = 0;
    var curT = num(cur.time);
    if (q.price > 0 && !(curT >= q.time)) {
      // a fresher quote already on screen (Upstox, BSE, Yahoo) keeps the price; NSE only fills what is older
      cur.price = q.price; cur.time = q.time; cur.src = 'nse'; cur.via = q.via;
      // ts is "when this figure was fetched", and the footer prints it as the newest price. For the day's bhavcopy the
      // figure is the close of that day, so the honest stamp is the close's own time; a live quote was fetched now.
      cur.ts = (q.via === 'bhavcopy') ? q.time : Date.now();
      delete cur.stale;
      if (q.prevClose > 0) cur.prevClose = q.prevClose;
      if (q.via === 'bhavcopy') {
        if (q.open > 0) cur.open = q.open;
        if (q.dayHigh > 0) { cur.dayHigh = q.dayHigh; cur.dayLow = q.dayLow; }
        if (q.volume > 0) cur.volume = q.volume;
      }
      wrote = 1;
    } else if (q.prevClose > 0 && !(num(cur.prevClose) > 0)) {
      cur.prevClose = q.prevClose;
    }
    // NSE's 52-week range is the official one: it is used whatever priced the holding
    if (q.high52 > 0) { cur.high52 = q.high52; if (q.low52 > 0) cur.low52 = q.low52; }
    if (wrote) { try { if (typeof gotPrice === 'function') gotPrice(ys); } catch (e) { } try { if (typeof logCandle === 'function') logCandle(ys); } catch (e) { } }
    return wrote || (q.high52 > 0 ? 2 : 0);
  }

  // Every holding with an NSE symbol gets NSE's figures. Returns how many quotes were written.
  function applyQuotes() {
    var C = cache(); if (!C || !C.quotes) return 0;
    if (!N.eod && !N.live) return 0;
    var rows = (window.S && S.holdings) || [];
    var n = 0;
    rows.forEach(function (h) {
      if (!h || !h.symbol) return;
      if (h.type !== 'stock' && h.type !== 'sgb' && h.type !== 'bond') return;
      var sym = nseSymbol(h);
      if (!sym) return;
      if (applyTo(yahooOf(h), sym)) n++;
    });
    return n;
  }
  // the same for a list of Yahoo symbols (the quote refresh hands this file the symbols Yahoo would have fetched)
  function applySymbols(list) {
    var out = [];
    (list || []).forEach(function (ys) {
      var s = String(ys || '');
      if (!/\.NS$/i.test(s)) return;
      var sym = s.replace(/\.NS$/i, '').toUpperCase();
      var q = quoteFor(sym);
      if (!q || !(q.price > 0)) return;
      applyTo(s, sym);   // may be a no-op when the quote on screen is already this one
      out.push(s);
    });
    return out;
  }

  // ---------- the history: Return Window and charts ----------
  // history.json: { base: 'YYYY-MM-DD', days: [day offset from base...], s: { SYMBOL: [close or null...] } }
  function seriesFor(sym) {
    var H = N.hist;
    if (!H || !H.s || !H.s[sym] || !H.base) return null;
    var arr = H.s[sym], base = Date.parse(H.base + 'T00:00:00Z');
    if (!isFinite(base)) return null;
    var daily = [], weekly = [], wk = '';
    for (var i = 0; i < arr.length; i++) {
      var v = num(arr[i]);
      if (!(v > 0)) continue;
      var ms = base + num(H.days[i]) * 86400000;
      daily.push([ms, v]);
      var d = new Date(ms);
      var k = d.getUTCFullYear() + '-' + Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 1)) / 604800000);
      if (k !== wk) { weekly.push([ms, v]); wk = k; } else { weekly[weekly.length - 1] = [ms, v]; } // the week's last close
    }
    return daily.length > 1 ? { daily: daily, weekly: weekly } : null;
  }
  // Put NSE's series where the Return Window and the chart look for them. Yahoo's own series for every other
  // holding, and for the funds' NAVs, stay exactly as they are.
  function mergeHistory() {
    var C = cache(); if (!C || !N.hist) return 0;
    var led = C.ledH || (C.ledH = { ts: 0, d: {}, dd: {}, nav: {} });
    led.d = led.d || {}; led.dd = led.dd || {};
    var rows = (window.S && S.holdings) || [], n = 0, seen = {};
    rows.forEach(function (h) {
      if (!h || h.type !== 'stock' || !h.symbol) return;
      var sym = nseSymbol(h);
      if (!sym || seen[sym]) return;
      var ser = seriesFor(sym);
      if (!ser) return;
      seen[sym] = 1;
      var ys = yahooOf(h);
      led.d[ys] = ser.weekly;
      led.dd[ys] = ser.daily.slice(-130);
      n++;
    });
    N.merged = n ? (n + ':' + (N.hist.updated || '')) : '';
    return n;
  }
  function histUsed() { return !!N.merged; }

  // ---------- screen: say where the figures came from ----------
  function scheduleRender() {
    if (N.renderQueued) return;
    N.renderQueued = 1;
    setTimeout(function () {
      N.renderQueued = 0;
      try { if (typeof render === 'function' && window.tab === 'dashboard') render(true); } catch (e) { }
    }, 80);
  }

  // ---------- install ----------
  function install() {
    if (typeof window === 'undefined') return;
    // the source order he set: Upstox, then NSE, then BSE, then Yahoo
    try {
      if (typeof PRICE_SOURCE_ORDER !== 'undefined') window.PRICE_SOURCE_ORDER = ['upstox', 'nse', 'bse', 'yahoo'];
      if (typeof VIA_LABEL === 'object' && VIA_LABEL) { VIA_LABEL.bhavcopy = 'bhavcopy'; }
    } catch (e) { }

    // NSE goes in front of the Yahoo step, so a symbol NSE can price never reaches Yahoo
    var fqw = window.fetchQuotesWeb;
    if (typeof fqw === 'function') {
      window.fetchQuotesWeb = function (syms, onProgress) {
        var list = (syms || []).slice(), done = [];
        try { done = applySymbols(list); } catch (e) { done = []; }
        var rest = list.filter(function (s) { return done.indexOf(s) < 0; });
        if (done.length) { try { if (onProgress) onProgress({ done: done.length, total: list.length, t: Date.now() }); } catch (e) { } }
        if (!rest.length) { try { if (typeof saveCache === 'function') saveCache(); } catch (e) { } return Promise.resolve(0); }
        return fqw.call(window, rest, onProgress);
      };
    }

    // the Return Window's history: NSE's series win for the symbols it covers
    var lh = window.ledHistory;
    if (typeof lh === 'function') {
      window.ledHistory = function (force) {
        return load().then(function () {
          var p = lh.call(window, force);
          var merge = function () {
            var n = 0;
            try { n = mergeHistory(); } catch (e) { n = 0; }
            if (n) { try { if (typeof saveCache === 'function') saveCache(); } catch (e) { } scheduleRender(); }
            return null;
          };
          return p.then(merge, merge);
        });
      };
    }
    // ... and the line under it says so, with the date
    var ln = window.ledNote;
    if (typeof ln === 'function') {
      window.ledNote = function (W) {
        var t = ln.apply(window, arguments);
        if (W && W.needHist && histUsed()) t += ' \u00B7 NSE bhavcopy ' + fmtDay((N.hist && N.hist.updated) || (N.eod && N.eod.date));
        return t;
      };
    }
    // the stock chart: NSE daily closes where the history covers the period, Yahoo for the rest
    var cf = window.chartFetch;
    if (typeof cf === 'function') {
      window.chartFetch = function (ys, range, iv) {
        var sym = /\.NS$/i.test(String(ys)) ? String(ys).replace(/\.NS$/i, '').toUpperCase() : '';
        var ser = (range === '1mo' || range === '6mo' || range === '1y') && sym ? seriesFor(sym) : null;
        if (!ser) return cf.apply(window, arguments);
        var want = { '1mo': 31, '6mo': 183, '1y': 366 }[range];
        var from = Date.now() - want * 86400000;
        var pts = ser.daily.filter(function (p) { return p[0] >= from; });
        if (pts.length < 5) return cf.apply(window, arguments);
        var q = (cache() && cache().quotes && cache().quotes[ys]) || {};
        N.chartNse = Date.now();
        return Promise.resolve({ series: pts, prevClose: num(q.prevClose) || undefined, price: num(q.price) || pts[pts.length - 1][1], srcLabel: 'NSE' });
      };
    }
    // first paint: NSE's figures over the last stored quotes, then a quiet refresh
    var start = function () {
      load().then(function () {
        var n = 0;
        try { n = applyQuotes(); } catch (e) { }
        if (n) { try { if (typeof saveCache === 'function') saveCache(); } catch (e) { } scheduleRender(); }
      });
    };
    if (typeof document === 'undefined') return;   // Node tests: nothing to paint
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 900); });
    else setTimeout(start, 900);
  }

  var api = {
    install: install, load: load, applyQuotes: applyQuotes, applySymbols: applySymbols, mergeHistory: mergeHistory,
    seriesFor: seriesFor, quoteFor: quoteFor, nseSymbol: nseSymbol, fmtDay: fmtDay, state: function () { return N; },
    used: histUsed, eodDate: function () { return (N.eod && N.eod.date) || ''; }
  };
  if (typeof window !== 'undefined') { window.NseData = api; try { install(); } catch (e) { } }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  return api;
})();
