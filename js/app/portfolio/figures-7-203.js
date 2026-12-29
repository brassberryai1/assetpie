/* MarketPulse Pro · 7.203: four figures on the holdings screen that were saying something untrue.
 *
 * His screenshot, 29 Dec 2026 16:03 (two rows of the holdings table):
 *   CYIENT DLM · qty 100 · AVG COST 0 · INVESTED Rs 0 · P&L +Rs 74,500 · P&L % 0.00%
 *   CYIENT     · qty 11  · AVG COST 1,035.26 · LTP "NSE (bhavcopy) - close of 28 Dec 2026, no fetch since 28 Dec 2026"
 *   TODAY a dash and DAY P&L Rs 0 on both.
 *
 * 1. THE PRICE. 7.73 clears the session stamp of every quote at 15:30 (so no screen can call an intraday price today's
 *    price) and then pulls the official close. The day's own bhavcopy is not published until about 18:45, so what it
 *    pulled at 15:30 was YESTERDAY's file, and the row was left holding the 28 Dec close with "no fetch since 28 Dec".
 *    A closed market also never polls (js/app/core/app.js), so nothing refreshed it afterwards. From 7.203 the gate
 *    clears the stamps only when the session's own official close is loaded; until then today's prices stay, with
 *    their own times on them, and the app asks once for the session's closing quote so every row ends on the same
 *    figure. The official close still replaces it the moment it is published (7.70's same-day rule).
 * 2. DAY P&L printed Rs 0 for a row whose today's move is not known. An unknown is not a zero: it reads a dash now.
 * 3. NO COST. A holding whose average cost was never saved showed INVESTED Rs 0 and P&L + the whole value, and
 *    P&L % 0.00% beside it: a profit that was never made, and it was in the P&L total too. Cost 0 means the gain is
 *    unknown, not that the shares were free. The row now says "no cost saved" where the 0 was, its gain and % read a
 *    dash, and it is kept out of the P&L total with the count named on the strip. Nothing stored is changed: the cost
 *    is still missing until he enters it on the row.
 * 4. CYIENT DLM had no market-cap bucket, so it read "Unclassified". It is a small cap.
 */
'use strict';
(function () {
  if (typeof window === 'undefined' || !window.Core) return;
  var C = window.Core;

  // ---------- 1. the 15:30 close gate ----------
  // The IST day of a close-gate moment, as close-7-73.js spells it.
  function gateDay(ms) {
    try { return closeGateDay(ms); } catch (e) { return new Date((ms || Date.now()) + 5.5 * 3600000).toISOString().slice(0, 10); }
  }
  // Is the official close of the session that just ended in hand? Only eod.json's own date can say yes.
  function officialCloseLoaded(ms) {
    try {
      var st = window.NseData && NseData.state ? NseData.state() : null;
      var eod = st && st.eod;
      return !!(eod && eod.date && String(eod.date) === gateDay(ms));
    } catch (e) { return false; }
  }
  var purge0 = window.closeGatePurge;
  if (typeof purge0 === 'function') {
    var askedDay = '', askedAt = 0;
    window.closeGatePurge = function (now) {
      var ms = now ? +now : Date.now();
      if (officialCloseLoaded(ms)) return purge0.apply(this, arguments);
      // No official close for this session yet: keep today's prices and stamps exactly as they are, and ask for the
      // session's closing quote once (a forced refresh, so rows fetched a few minutes before 15:30 are asked again).
      var day = gateDay(ms);
      if (askedDay !== day && Date.now() - askedAt > 5 * 60000) {
        askedDay = day; askedAt = Date.now();
        setTimeout(function () {
          try {
            var p = refreshAll({ force: true });
            if (p && p.then) p.then(null, function () { askedDay = ''; });
          } catch (e) { askedDay = ''; }
        }, 1200);
      }
      return 0;
    };
  }

  // ---------- 2b. the session's last tick, one minute before the bell ----------
  // 7.73 counts only a quote stamped at or after 15:30 as the day's price, and that test sits inside Core.stockMetrics,
  // which no screen can reach from outside. Yahoo's last tick for a scrip is often 15:29:59 (CYIENT DLM, 29 Dec:
  // 15:29:59, which is the scrip's closing price), so the row kept a dash for the day's move until the bhavcopy landed
  // three hours later. A tick inside the final minute is moved to the 15:30 boundary it belongs to, once, in the cached
  // quote itself, so every screen that prices from it sees the session close. No price is changed: only the stamp.
  function snapCloseMinute(quotes, now) {
    var last = C.lastSessionKey(now || Date.now());
    var t0 = Date.parse(last + 'T15:30:00+05:30');
    if (!isFinite(t0)) return;
    Object.keys(quotes || {}).forEach(function (k) {
      var q = quotes[k];
      if (!q || !(+q.time > 0)) return;
      var t = +q.time;
      if (t >= t0 || (t0 - t) > 60000) return;
      q.time = t0;
    });
  }

  // ---------- 3. a holding with no cost saved ----------
  // A stock's cost is qty x avgPrice; a fund's is the invested amount. Nothing else is a cost.
  function noCostRow(r) {
    if (!r || !r.h) return false;
    if (r.type !== 'stock' && r.type !== 'mf') return false;
    if (+r.h.avgPrice > 0) return false;
    if (+r.invested > 0) return false;
    if (r.m && +r.m.exposure > 0) return false;
    return true;
  }
  // One place for every screen: a row with no cost contributes no gain to any total, and carries the flag that says so.
  var LAST_NC = { n: 0, v: 0 };
  var summarize0 = C.summarize;
  if (typeof summarize0 === 'function') {
    C.summarize = function (state, ctx) {
      try { snapCloseMinute(ctx && ctx.quotes, Date.now()); } catch (e) { }
      var t = summarize0.apply(this, arguments);
      var rows = (t && t.rows) || [];
      var drop = 0, n = 0, val = 0;
      rows.forEach(function (r) {
        if (!noCostRow(r)) return;
        r.noCost = true;
        drop += (+r.pnl || 0);
        val += (+r.value || 0);
        n++;
        r.pnl = 0; r.pnlPct = 0;
      });
      LAST_NC = { n: n, v: val };
      if (n) {
        t.pnl = (+t.pnl || 0) - drop;
        t.pnlPct = t.invested ? (t.pnl / t.invested) * 100 : 0;
        t.noCostN = n;
        t.noCostValue = val;
      }
      return t;
    };
  }

  // ---------- 2 and 3 in the table: Day P&L, Avg cost, Invested, P&L, P&L % ----------
  var holdCols0 = window.holdCols;
  if (typeof holdCols0 === 'function') {
    window.holdCols = function () {
      var cols = holdCols0.apply(this, arguments);
      (cols || []).forEach(function (c) {
        if (!c) return;
        if (c.k === 'day') {
          // 2: today's move unknown is a dash, never Rs 0
          c.td = function (r) {
            var known = !!(r && r.m) && r.m.dayKnown !== false;
            if (!known) return '<td class="num"><span class="muted">—</span></td>';
            return '<td class="num ' + cls(r.dayChange) + '">' + moneyS(r.dayChange) + '</td>';
          };
        } else if (c.k === 'avg') {
          c.td = function (r) {
            if (r && r.noCost) return '<td class="num"><span class="muted">—</span><small class="px-stamp bad" title="No average cost is saved for this holding, so its gain cannot be worked out. Open the row and enter the cost.">no cost saved</small></td>';
            var a = +r.h.avgPrice || avgOfRow(r);
            return '<td class="num">' + (isFinite(a) ? C.fmtNum(a, r.type === 'mf' ? 4 : 2) : '—') + '</td>';
          };
        } else if (c.k === 'invested') {
          c.td = function (r) {
            if (r && r.noCost) return '<td class="num"><span class="muted">—</span></td>';
            return '<td class="num">' + money(r.type === 'stock' ? r.m.exposure : r.invested) + '</td>';
          };
        } else if (c.k === 'pnl') {
          c.td = function (r) {
            if (r && r.noCost) return '<td class="num"><span class="muted">—</span></td>';
            return '<td class="num ' + cls(r.pnl) + '">' + moneyS(r.pnl) + '</td>';
          };
        } else if (c.k === 'pnlPct') {
          c.td = function (r) {
            if (r && r.noCost) return '<td class="num"><span class="muted">—</span></td>';
            return fmtPctCell(r.pnlPct, 60);
          };
        }
      });
      return cols;
    };
  }

  // the strip says how many rows the P&L total leaves out, so the figure never disagrees with the rows under it
  var renderHoldings0 = window.renderHoldings;
  if (typeof renderHoldings0 === 'function') {
    window.renderHoldings = function (el, opts) {
      var out = renderHoldings0.apply(this, arguments);
      try {
        if (el && LAST_NC.n) {
          var strip = el.querySelector('.sum-strip');
          var cells = strip ? strip.querySelectorAll('div') : [];
          for (var i = 0; i < cells.length; i++) {
            var lab = cells[i].querySelector('span');
            if (lab && /^P&L$/.test(String(lab.textContent || '').trim())) {
              var s = document.createElement('small');
              s.className = 'muted';
              s.textContent = LAST_NC.n + ' with no cost not counted';
              cells[i].appendChild(s);
              break;
            }
          }
        }
      } catch (e) { }
      return out;
    };
  }

  // ---------- 4. cap buckets the built-in list does not carry ----------
  // CYIENT DLM (Cyient's demerged DLM business, listed 2023) sits in the small-cap band; the list in js/core.js predates
  // it, so the row read "Unclassified". Only the symbols named here are added, and only when the list has no answer.
  var EXTRA_CAP = { CYIENTDLM: 'small' };
  var capOf0 = C.capOf;
  if (typeof capOf0 === 'function') {
    C.capOf = function (h, overrides) {
      var k = capOf0.apply(this, arguments);
      if (k === 'none' || !k) {
        var sym = String((h && (h.symbol || h.isin)) || '').toUpperCase().replace(/[^A-Z0-9&.-]/g, '');
        if (EXTRA_CAP[sym]) return EXTRA_CAP[sym];
      }
      return k;
    };
  }
})();
