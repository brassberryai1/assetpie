/* MarketPulse Pro · 7.73: from the 15:30 close, no screen may call an intraday price today's price.
 *
 * His two devices showed 3.65% and 3.58% for the same book because each priced it at the minute it last fetched
 * (one at 3:20, one after the close). The figure was device-dependent by construction. This file removes that:
 * the moment the session closes, every cached quote stamped during the session loses its stamp, so it can no
 * longer enter today's change on any screen, and the app pulls the official bhavcopy close for the session that
 * has just ended. Before 15:30 nothing changes - intraday prices are correct then, and the snapshot strip shows
 * the fetch time so a stale one is visible.
 *
 * The number itself is kept, as a last known value with no session claim: a holding whose close cannot be fetched
 * still shows its price, labelled as an earlier one, instead of dropping to the statement price. */
'use strict';
var CLOSE_GATE_MS = 60000;   // how often the boundary is checked while the app is open
var closeGateT = 0, closeGateBusy = false;

// the 15:30 IST close of the current IST day, in ms
function closeGateCut(now) {
  var ms = now ? +now : Date.now();
  var d = new Date(ms + 5.5 * 3600000);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 15, 30, 0) - 5.5 * 3600000;
}
function closeGateDay(ms) { return new Date(ms + 5.5 * 3600000).toISOString().slice(0, 10); }
// is today a session day that has already closed? (weekends and exchange holidays are not)
function closeGateClosed(now) {
  var ms = now ? +now : Date.now();
  var d = new Date(ms + 5.5 * 3600000);
  var wd = d.getUTCDay();
  if (wd === 0 || wd === 6) return false;
  try { if (window.Core && Core.isMarketOpen && Core.isMarketOpen(ms)) return false; } catch (e) { }
  return d.getUTCHours() * 60 + d.getUTCMinutes() >= 930;
}
// 7.73: discard the session stamp of every quote fetched during the session. Returns how many lost theirs.
function closeGatePurge(now) {
  if (typeof CACHE === 'undefined' || !CACHE || !CACHE.quotes) return 0;
  var ms = now ? +now : Date.now();
  var cut = closeGateCut(ms), today = closeGateDay(ms), n = 0;
  Object.keys(CACHE.quotes).forEach(function (k) {
    var q = CACHE.quotes[k];
    if (!q) return;
    var t = +q.time || 0;
    if (!(t > 0) || t >= cut) return;                      // already a close, or no stamp to discard
    if (closeGateDay(t) !== today) return;                 // an earlier session's close: honest, keep it
    if (q.via === 'bhavcopy') return;                      // the exchange's own close
    q.time = 0; q.stale = true; n++;                       // the number stays; its claim to be today's price does not
  });
  return n;
}
// run at the boundary, on return to the app, and on a slow timer
function closeGate() {
  if (closeGateBusy || !closeGateClosed()) return 0;
  closeGateBusy = true;
  var n = 0;
  try { n = closeGatePurge(); } catch (e) { }
  try { if (n && typeof saveCache === 'function') saveCache(); } catch (e) { }
  // pull the official close for the session that has just ended, then repaint with it
  var after = function () {
    closeGateBusy = false;
    try { if (n && typeof render === 'function') render(true); } catch (e) { }
  };
  try {
    if (window.NseData && NseData.load) {
      NseData.load(true).then(function () {
        try { NseData.applyQuotes(); if (typeof saveCache === 'function') saveCache(); } catch (e) { }
        after();
      }, after);
      return n;
    }
  } catch (e) { }
  after();
  return n;
}
function closeGateStart() {
  if (closeGateT) return;
  closeGateT = setInterval(closeGate, CLOSE_GATE_MS);
  setTimeout(closeGate, 3000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) closeGate(); });
}
closeGateStart();
