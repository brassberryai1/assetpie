/* MarketPulse Pro · 7.162: a price that is not the official close may never read as one.
 *
 * 24 Dec 2026: the end-of-day job could not download the day's bhavcopy and wrote data/nse/eod.json from NSE's live
 * feed instead. The file says so in its own fields, but nothing on screen read them: the strip under the top bar said
 * "close 24 Dec", the row tag said "NSE (bhavcopy) · close of 24 Dec" and the footer said "NSE live", so a last-traded
 * price was on screen as the exchange's official close. He checks his closes against his broker; this is the one line
 * on the screen that must never be a guess.
 *
 * This file reads eod.json's own honesty fields - `official` and `src` - and changes wording only. No figure, holding,
 * cost or symbol is touched, and when the close is official every line reads exactly as it did before. */
'use strict';
(function () {
  function eod() { try { return (window.NseData && NseData.state && NseData.state().eod) || null; } catch (e) { return null; } }
  // official only when the file says so: `official: false` is final, otherwise the source must be the bhavcopy.
  // 7.183: no eod object is not official. Until 7.183 this returned true when nothing was loaded, which is fail-open -
  // the one state where the screen knows least could still wear the word official. With no file, the answer is no.
  function official() {
    var e = eod();
    if (!e) return false;                                 // nothing loaded: not official, and the strip says so
    if (e.official === false) return false;
    return /^NSE bhavcopy/i.test(String(e.src || ''));
  }
  function eodDate() { var e = eod(); return (e && e.date) || ''; }
  function feedText() { return 'NSE live feed (not the official close)'; }
  function snapDay2(iso) {
    var p = String(iso || '').split('-');
    var m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return (p.length === 3 && +p[2]) ? (+p[2]) + ' ' + (m[(+p[1] || 0) - 1] || '') : '';
  }
  window.NseClose = { official: official, date: eodDate, feedText: feedText };

  // ---- the strip under the top bar: "close 24 Dec" only when the close really is the close ----
  var snapText0 = window.snapText;
  if (typeof snapText0 === 'function') {
    window.snapText = function () {
      var h = snapText0.apply(this, arguments);
      if (official()) return h;
      // 7.183: with no eod file there is no close date to report and no source to name. Say the one true thing - the
      // day's close has not been fetched - and claim nothing about where the prices came from.
      if (!eod()) return h + '<span class="snap-sep"> · </span><span class="snap-local">close not fetched</span>';
      var cd = (typeof snapDay === 'function') ? snapDay(snapCloseDate()) : snapDay2(eodDate());
      var from = cd ? 'close ' + esc(cd) : '';
      var to = cd
        ? '<span class="snap-local">close ' + esc(cd) + ' unavailable</span><span class="snap-sep"> · </span>prices: ' + esc(feedText())
        : '<span class="snap-local">official close unavailable</span>';
      if (from && h.indexOf(from) >= 0) return h.replace(from, to);
      return h + '<span class="snap-sep"> · </span>' + to;
    };
  }

  // ---- the sheet behind the strip, for whoever wires it up ----
  var snapOpen0 = window.snapOpen;
  if (typeof snapOpen0 === 'function') {
    window.snapOpen = function () {
      var out = snapOpen0.apply(this, arguments);
      try {
        if (!eod()) return out;                           // 7.183: the sheet's own line already reads "no NSE close loaded yet"
        if (!official()) {
          var cd = snapDay2(eodDate());
          var body = document.querySelector('.sheet-body');
          if (body) {
            var line = '<div class="row between" style="padding:5px 0;gap:12px"><span class="muted">Prices from</span><b class="snap-local" style="text-align:right">' + esc(feedText() + (cd ? ' · ' + cd : '')) + '</b></div>';
            var h = body.innerHTML.replace(/<div class="row between"[^>]*><span class="muted">Prices from<\/span><b[^>]*>[^<]*<\/b><\/div>/, line);
            body.innerHTML = h;
          }
        }
      } catch (e) { }
      return out;
    };
  }

  // ---- the footer's source mix: NSE live is the live feed, not the close ----
  var mix0 = window.priceMixText;
  if (typeof mix0 === 'function') {
    window.priceMixText = function () {
      var t = mix0.apply(this, arguments);
      if (official()) return t;
      var n = 0;
      try {
        var seen = {};
        (window.S && S.holdings || []).forEach(function (h) {
          if (!h || h.type !== 'stock' || !h.symbol) return;
          var ys = C.yahooSymbol(h.symbol, h.exchange); if (seen[ys]) return; seen[ys] = 1;
          var q = CACHE.quotes[ys];
          if (q && isFinite(q.price) && q.src === 'nse') n++;
        });
      } catch (e) { n = 0; }
      if (!n) return t;
      return String(t).replace(n + ' NSE live', n + ' ' + feedText());
    };
  }

  // ---- the row tag: no "bhavcopy" and no "close of" on a figure that came from the live feed ----
  var srcName0 = window.srcName;
  if (typeof srcName0 === 'function') {
    window.srcName = function (q) {
      if (q && q.src === 'nse' && !official()) return 'NSE live feed';
      return srcName0.apply(this, arguments);
    };
  }
  var priceStamp0 = window.priceStamp;
  if (typeof priceStamp0 === 'function') {
    window.priceStamp = function (q, ys) {
      var st = priceStamp0.apply(this, arguments);
      try {
        if (st && q && q.src === 'nse' && !official()) {
          st.text = String(st.text || '').replace('close of ', 'last traded ');
          st.why = 'This is NSE\u2019s live feed for the session, not the exchange\u2019s official close: the day\u2019s bhavcopy has not been downloaded.';
        }
      } catch (e) { }
      return st;
    };
  }
})();
