/* MarketPulse Pro 7.17 · a tap on a row of a Home Portfolio breakdown sheet (Equity Stocks, Mutual Funds, SGBs, Bonds,
 * Fixed Deposits, Other) opens that holding's own sheet - the same sheet a tap on the Holdings list opens. The rows are
 * built by js/sheetrows-7-13.js and carry the holding's id in data-id; one delegated listener covers every sheet,
 * including ones drawn after this file loaded, so the table layout and the Sort behaviour are untouched. */
'use strict';
(function () {
  if (typeof document === 'undefined' || !document.addEventListener) return;
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var row = t.closest('.s13-row[data-id]');
    if (!row) return;
    var id = row.getAttribute('data-id');
    if (!id || typeof openHolding !== 'function') return;
    e.preventDefault();
    openHolding(id);
  }, true);
})();
