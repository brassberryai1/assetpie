/* MarketPulse Pro 7.13 · Table rows for the Home Portfolio breakdown sheets (Equity Stocks, Mutual Funds, SGBs, Bonds,
 * Fixed Deposits, Other; opened by openLedClsSheet in js/app/home.js).
 * A heading row ("Stock | Price | Value", "Fund | NAV | Value") stays visible above the list. Classes with a price per
 * share / unit get three columns: name, the price (LTP / NAV) with the Return Window % under it, and the holding value
 * with the window's rupee gain or loss under it. Classes without a unit price (FDs, Other) keep name | value, value with
 * the window % under it, as before.
 * Hide amounts: the value, the rupee gain and the % carry data-amt (blurred, as the rows were before); the per-share
 * price stays visible, as LTP / NAV does in the Holdings list.
 * 7.17: the share / unit count carries the theme's accent colour (span.s13-qty), and every row carries data-id so a tap
 * opens that holding (js/sheetclick-7-17.js).
 * Pure string builders, exported for Node tests (tests/7.13.test.js). */
'use strict';
var SheetRows = (function () {
  var Cx = (typeof C !== 'undefined' && C && C.fmtShort) ? C
    : ((typeof Core !== 'undefined' && Core) ? Core : (typeof require === 'function' ? require('./core.js') : null));
  // [name heading, price heading or '' for none]
  var HEAD = { stock: ['Stock', 'Price'], mf: ['Fund', 'NAV'], sgb: ['SGB', 'Price'], bond: ['Bond', 'Price'], fd: ['FD', ''], other: ['Holding', ''] };
  // which column the active sort order reads: 0 name, 1 price, 2 value
  var SORT_COL = { name: 0, ltp: 1, winPct: 1, value: 2, winAmt: 2 };

  function h(s) {
    if (typeof esc === 'function') return esc(s);
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; });
  }
  function tone(n) { return n > 0 ? 'gain' : (n < 0 ? 'loss' : ''); }
  function hasPriceCol(k) { var x = HEAD[k] || HEAD.other; return !!x[1]; }
  function head(k) { return HEAD[k] || HEAD.other; }
  // the price per share (2 decimals) or NAV per unit (4 decimals, as elsewhere in the app); "—" when there is none
  function priceText(r) {
    var m = (r && r.m) || {};
    var p = +m.price;
    if (!m.hasPrice || !(p > 0)) return '\u2014';
    return Cx.fmtINR(p, r.type === 'mf' ? 4 : 2);
  }
  function gainText(a) {
    if (a === null || a === undefined || a === '' || !isFinite(+a)) return '\u2014';
    a = +a;
    return (a > 0 ? '+' : '') + Cx.fmtShort(a);
  }
  function pctHtml(p) {
    var ok = isFinite(p);
    return '<small class="' + (ok ? tone(p) : 'muted') + '" data-amt' + (ok ? '' : ' title="no price history for this window"') + '>' + (ok ? Cx.fmtPct(p) : '\u2014') + '</small>';
  }
  // 7.17: the quantity is the last part of the sub line ("CESC · NSE · 800 sh"); it gets its own span so it can carry
  // the theme's accent colour while the rest of the line stays muted. Anything that does not end in a count is left whole.
  // 7.20: the count is the last part of the line and the one thing on it that must never be cut. The rest of the line
  // ("BCC FUBA INDIA · NSE · INE788D01016") goes in its own span that takes the ellipsis when the column is narrow, and
  // the count keeps its full width beside it.
  // 7.27: the average buy cost follows the count, the way he writes it - "SUBEXLTD · NSE · 100 sh @ 18.42". It is the
  // holding's own average, weighted by quantity across every lot when the row is a merged stock. A row with no known
  // average simply has no "@" part: never a zero, never a dash.
  function avgText(r) {
    var a = (r && isFinite(+r.avg) && +r.avg > 0) ? +r.avg : ((r && r.h && +r.h.avgPrice > 0) ? +r.h.avgPrice : 0);
    if (!(a > 0)) return '';
    return Cx.fmtNum(a, 2);
  }
  function subHtml(r) {
    var sub = String((r && r.sub) || '');
    var avg = avgText(r);
    var at = avg ? ' <span class="s13-avg">@ ' + h(avg) + '</span>' : '';
    var m = sub.match(/^(.*?)(\d[\d,.]*\s*(?:sh|units|g))$/);
    if (!m) return '<small class="s13-sub"><span class="s13-subx">' + h(sub) + '</span>' + at + '</small>';
    var head = m[1].replace(/\s*\u00B7\s*$/, '');
    return '<small class="s13-sub"><span class="s13-subx">' + (head ? h(head) + ' \u00B7' : '') + '</span><span class="s13-qty">' + h(m[2]) + '</span>' + at + '</small>';
  }
  function headHtml(k, sortKey) {
    var x = head(k);
    var on = SORT_COL.hasOwnProperty(sortKey) ? SORT_COL[sortKey] : -1;
    var cell = function (t, i, cl) { return '<span role="columnheader" class="s13-h ' + cl + (on === i ? ' s13-on' : '') + '">' + h(t) + '</span>'; };
    return '<div class="s13-head" role="row">' + cell(x[0], 0, 's13-cn') + (x[1] ? cell(x[1], 1, 's13-cp') : '') + cell('Value', 2, 's13-cv') + '</div>';
  }
  // w: { pct, amt } for this holding over the Home Return Window
  function rowHtml(r, k, w) {
    w = w || {};
    var p = +w.pct;
    var nm = (r && r.name) ? String(r.name) : '';
    if (!nm.trim()) nm = (r && r.h && r.h.symbol) ? String(r.h.symbol) : '\u2014';
    var name = '<span role="cell" class="s13-c s13-cn"><span class="s13-nm">' + h(nm) + '</span>' + subHtml(r) + '</span>';
    if (!hasPriceCol(k)) {
      return '<div class="s13-row" role="row" data-id="' + h((r && r.id) || '') + '">' + name +
        '<span role="cell" class="s13-c s13-cv"><b data-amt>' + Cx.fmtShort((r && r.value) || 0) + '</b>' + pctHtml(p) + '</span></div>';
    }
    var a = w.amt;
    var aok = a !== null && a !== undefined && a !== '' && isFinite(+a);
    // 7.20: a price that is not there is never left blank next to a percentage - the column says so and the window
    // figure under it is a dash too, so the row cannot read as if the price were simply missing from the list.
    var pt = priceText(r);
    var noPx = (pt === '\u2014');
    return '<div class="s13-row" role="row" data-id="' + h((r && r.id) || '') + '">' + name +
      '<span role="cell" class="s13-c s13-cp"><b' + (noPx ? ' class="s13-nopx" title="no price for this stock yet"' : '') + '>' + pt + '</b>' + (noPx ? pctHtml(NaN) : pctHtml(p)) + '</span>' +
      '<span role="cell" class="s13-c s13-cv"><b data-amt>' + Cx.fmtShort((r && r.value) || 0) + '</b><small class="' + (aok ? tone(+a) : 'muted') + '" data-amt>' + gainText(a) + '</small></span></div>';
  }
  // the whole table: heading + rows; win(r) -> { pct, amt }
  function tableHtml(list, k, win, sortKey) {
    var rows = (list || []).map(function (r) { return rowHtml(r, k, typeof win === 'function' ? win(r) : null); }).join('');
    return '<div class="s13-tbl ledcls-rows' + (hasPriceCol(k) ? ' s13-3' : ' s13-2') + '" role="table" aria-label="' + h(head(k)[0] + ' holdings') + '">' +
      headHtml(k, sortKey) + (rows || '<div class="s13-empty muted small">Nothing in this class yet.</div>') + '</div>';
  }
  return { HEAD: HEAD, SORT_COL: SORT_COL, hasPriceCol: hasPriceCol, priceText: priceText, gainText: gainText, avgText: avgText, subHtml: subHtml, headHtml: headHtml, rowHtml: rowHtml, tableHtml: tableHtml };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = SheetRows;

