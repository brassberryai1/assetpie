/* MarketPulse Pro 7.115 · CFO / Profit, the arithmetic in one tested place.
 *
 * Cash from operations divided by net profit is the earnings-quality measure he asked for: a company that reports profit
 * it does not collect in cash sits low. The danger is not the division, it is the pairing - a cash-flow figure for one
 * financial year over a profit figure for another would print as a confident percentage with a single year beside it,
 * and be wrong by whatever the two years differ by.
 *
 * So this file does the pairing and nothing else:
 *   - both figures must come from the SAME financial year, matched on the period label Upstox gives ("Mar 2026");
 *   - the latest year that has both is the one used, and its label is returned so the row can print it;
 *   - no cash-flow series, no profit series, no year with both, or a year whose label is missing: no ratio, a reason;
 *   - profit zero or negative: no ratio at all - it is not a percentage, it is a sign change;
 *   - the bands are his: below 50 red, 50 to 100 amber, ABOVE 100 green, so exactly 100 is amber.
 *
 * Returns { pct, fy } or { na: reason }. Pure: no DOM, no globals, runs in the browser and in Node.
 */
'use strict';
var CfoRatio = (function () {
  function byPeriod(series) {
    var out = {};
    (series || []).forEach(function (row) {
      if (!row) return;
      var p = String(row.p || '').trim();
      var v = +row.v;
      if (!p || !isFinite(v)) return;
      out[p] = v;
    });
    return out;
  }
  // newest first by the year in the label, so "Mar 2026" beats "Mar 2025" and "Dec 2025" still sorts by its year
  function yearOf(p) {
    var m = /(\d{4})/.exec(String(p || ''));
    return m ? +m[1] : -Infinity;
  }
  function periodsNewestFirst(a, b) {
    var all = {};
    Object.keys(a).forEach(function (k) { all[k] = 1; });
    Object.keys(b).forEach(function (k) { all[k] = 1; });
    return Object.keys(all).sort(function (x, y) { return yearOf(y) - yearOf(x); });
  }
  function ratioFor(cfoSeries, npSeries) {
    var cf = byPeriod(cfoSeries), np = byPeriod(npSeries);
    var cfKeys = Object.keys(cf), npKeys = Object.keys(np);
    if (!cfKeys.length) return { na: 'no cash-flow statement for this company' };
    if (!npKeys.length) return { na: 'no profit figure for this company' };
    var order = periodsNewestFirst(cf, np);
    var common = order.filter(function (p) { return cf[p] !== undefined && np[p] !== undefined; });
    if (!common.length) {
      return { na: 'no financial year has both a cash-flow and a profit figure (cash flow ' + order.filter(function (p) { return cf[p] !== undefined; })[0] + ', profit ' + order.filter(function (p) { return np[p] !== undefined; })[0] + ')' };
    }
    var fy = common[0];
    var profit = np[fy], cash = cf[fy];
    if (!(profit > 0)) return { na: 'profit is zero or negative in ' + fy + ', so the ratio does not apply' };
    return { pct: cash / profit * 100, fy: fy, mixedYears: (order.filter(function (p) { return cf[p] !== undefined; })[0] !== order.filter(function (p) { return np[p] !== undefined; })[0]) };
  }
  // his bands, and the boundaries matter: 50 is amber, 100 is amber, 100.1 is green
  function band(pct) {
    if (!isFinite(pct)) return '';
    if (pct < 50) return 'loss';
    if (pct <= 100) return 'warn';
    return 'gain';
  }
  return { ratioFor: ratioFor, band: band };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = CfoRatio;
