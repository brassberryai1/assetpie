/* MarketPulse Pro 7.102 · THE merge rule for a holdings list, in one place.
 *
 * The same stock can reach a sheet as several rows: held in two folders, spelled two ways by two statements, or carrying
 * two different ISINs for one company (one blank, one stale, one re-issued). Three bugs in one morning came from that:
 * folders listed apart, Tata Motors and TMPV wrongly apart (they are two companies), and HFCL wrongly apart (one company,
 * two rows, two different ISINs).
 *
 * The rule, in order, and nothing else:
 *   1. the same symbol on the same exchange is the same stock - this wins over everything, because that is what the
 *      symbol means on an exchange;
 *   2. with no symbol, the same ISIN is the same stock;
 *   3. with neither, the same name is the same stock.
 * Different symbols never merge, so TMPV (Tata Motors Passenger Vehicles) and TATAMOTORS stay apart.
 * The face value a statement prints in the name - "HFCL LIMITED EQ1/-", "HCL TECH (FV RS.2/-)" - is stripped for display
 * and never takes part in matching.
 *
 * merge() returns the merged rows; the array also carries .onSymbol, the number of rows that were joined on the symbol
 * rather than on an ISIN, so the sheet can say so instead of merging silently.
 * Pure: it takes the symbol reader and the number formatter from the caller, so it runs in the browser and in Node.
 */
'use strict';
var IdxMerge = (function () {
  function cleanName(v) {
    return String(v == null ? '' : v)
      .replace(/\(\s*(?:FV|FACE\s*VALUE)[^)]*\)/ig, ' ')
      .replace(/\([^)]*\bRS\.?\s*[\d.]+\s*\/?-?\s*\)/ig, ' ')
      .replace(/[\s-]*\bEQ\s*[\d.]+\s*\/?-?\s*$/i, ' ')
      .replace(/[\s-]*\bEQ\s*\/?-?\s*$/i, ' ')
      .replace(/[\s-]*\bFV\.?\s*(?:RS\.?)?\s*[\d.]+\s*\/?-?\s*$/i, ' ')
      .replace(/[\s-]*\bRS\.?\s*[\d.]+\s*\/?-?\s*$/i, ' ')   // "TECHM-RS.2/-"
      .replace(/[\s\/-]+$/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }
  function keyOf(h, symOf, name) {
    h = h || {};
    var sym = '';
    try { sym = symOf ? symOf(h) : ''; } catch (e) { sym = ''; }
    sym = String(sym || '').toUpperCase().trim();
    var ex = String(h.exchange || 'NSE').toUpperCase().trim();
    if (sym) return 's:' + ex + ':' + sym;
    var isin = String(h.isin || '').toUpperCase().trim();
    if (isin) return 'i:' + isin;
    return 'n:' + String(h.name || name || '').trim().toUpperCase();
  }
  // list: rows shaped like { h, name, value, invested, pnl, dayChange, member, id, type, cls, m }
  function merge(list, opts) {
    opts = opts || {};
    var symOf = opts.symOf || function (h) { return h && h.symbol; };
    var fmtNum = opts.fmtNum || function (n) { return String(n); };
    var order = [], by = {}, onSymbol = 0;
    (list || []).forEach(function (r) {
      var k = keyOf(r && r.h, symOf, r && r.name);
      var g = by[k] || (by[k] = { members: [], key: k });
      if (!g.members.length) order.push(g);
      g.members.push(r);
    });
    var out = order.map(function (g) {
      var ms = g.members;
      if (ms.length === 1) return ms[0];
      // counted as a symbol merge only when the ISINs did not already agree - a merge on a shared ISIN is not a
      // merge "on the symbol", and saying so would overstate what the sheet had to fall back on
      if (g.key.charAt(0) === 's') {
        var isins = ms.map(function (m) { return String((m.h || {}).isin || '').trim().toUpperCase(); }).filter(Boolean);
        var uniq = [];
        isins.forEach(function (v) { if (uniq.indexOf(v) < 0) uniq.push(v); });
        if (uniq.length !== 1 || isins.length !== ms.length) onSymbol++;
      }
      var rep = ms.slice().sort(function (a, b) { return (+b.value || 0) - (+a.value || 0); })[0];
      var qty = 0, invested = 0, value = 0, pnl = 0, dayChange = 0;
      ms.forEach(function (m) {
        qty += +(((m.h || {}).qty)) || 0;
        invested += +m.invested || 0;
        value += +m.value || 0;
        pnl += +m.pnl || 0;
        dayChange += +m.dayChange || 0;
      });
      var prev = value - dayChange;
      var who = [];
      ms.forEach(function (m) { var n = String(m.member || '').trim(); if (n && who.indexOf(n) < 0) who.push(n); });
      var names = ms.map(function (m) { return cleanName(m.name); })
        .filter(function (n) { return n && n.length >= 3; })
        .sort(function (a, b) { return b.length - a.length; });
      var h0 = rep.h || {};
      var sym = '';
      try { sym = symOf(h0) || ''; } catch (e) { sym = ''; }
      return {
        id: rep.id, type: rep.type, cls: rep.cls, name: names[0] || rep.name, h: rep.h, m: rep.m,
        sub: (sym ? sym + ' \u00B7 ' : '') + fmtNum(qty, 4) + ' sh' + (who.length ? ' \u00B7 ' + who.join(', ') : ''),
        invested: invested, value: value, pnl: pnl, pnlPct: invested ? pnl / invested * 100 : 0,
        dayChange: dayChange, dayChangePct: prev ? dayChange / prev * 100 : 0,
        members: ms, nHold: ms.length, avg: (qty > 0) ? (invested / qty) : 0
      };
    });
    out.onSymbol = onSymbol;
    return out;
  }
  return { cleanName: cleanName, keyOf: keyOf, merge: merge };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = IdxMerge;
