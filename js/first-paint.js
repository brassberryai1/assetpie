/* MarketPulse Pro 7.141 - first paint.
 *
 * The app is one page that loads 1.7 MB of scripts. Until they finish, the panel used to be empty: on a cold cache that
 * was tens of seconds of nothing under the header, and it is the one thing he sees every time he opens the app.
 * This file is the first deferred script, so it runs as soon as the document is parsed - before core.js, app.js and the
 * rest have even arrived - and draws the last figures this device saved, with the time they were saved and a plain line
 * saying today's prices are on their way. boot() replaces it a moment later with the real screen.
 * It never writes anything, never fetches anything, and does nothing at all when there is no saved figure yet. */
(function () {
  'use strict';
  var KEY = 'fp_first';
  function inr(n) {
    n = Math.round(+n || 0);
    var neg = n < 0; n = Math.abs(n);
    var s = String(n), last3 = s.slice(-3), rest = s.slice(0, -3);
    if (rest) last3 = ',' + last3;
    rest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    return (neg ? '-' : '') + '\u20B9' + rest + last3;
  }
  function short(n) {
    n = +n || 0;
    var a = Math.abs(n);
    if (a >= 1e7) return '\u20B9' + (n / 1e7).toFixed(2) + ' Cr';
    if (a >= 1e5) return '\u20B9' + (n / 1e5).toFixed(2) + ' L';
    return inr(n);
  }
  function clock(ms) {
    try {
      var d = new Date(ms);
      var today = new Date().toDateString() === d.toDateString();
      var t = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
      return today ? t : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }) + ', ' + t;
    } catch (e) { return ''; }
  }
  function paint() {
    var m = document.getElementById('main');
    if (!m || m.children.length) return false;         // the real screen is already there: never draw over it
    var s = null;
    try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { s = null; }
    if (!s || !isFinite(+s.t)) return false;
    var day = +s.d || 0, pct = +s.pct || 0;
    var cls = day > 0 ? 'gain' : (day < 0 ? 'loss' : '');
    var sign = day > 0 ? '+' : (day < 0 ? '\u2212' : '');
    m.innerHTML = '<div class="card hero span2"><div class="lbl">Last saved figures</div>' +
      '<div class="big">' + inr(s.t) + '</div>' +
      '<div class="grid3"><div><small>Saved</small><b>' + clock(s.at) + '</b></div>' +
      '<div><small>That day</small><b class="' + cls + '">' + sign + short(Math.abs(day)) + '</b><small>' + (pct >= 0 ? '+' : '') + pct.toFixed(2) + '%</small></div>' +
      '<div><small>Now</small><b>Loading today\u2019s prices\u2026</b><small>this card is replaced as soon as they land</small></div></div></div>';
    return true;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paint); else paint();
  // the body may still be parsing when this runs: try again as soon as #main appears
  if (document.readyState === 'loading' && window.MutationObserver) {
    var mo = new MutationObserver(function () { if (paint()) mo.disconnect(); });
    mo.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(function () { mo.disconnect(); }, 8000);
  }
  window.__firstPaint = paint;
})();
