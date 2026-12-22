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
    // 7.143: the whole dashboard he last saw, drawn from this device's own saved markup, so the screen he expects is
    // there at once instead of a card or a blank panel. One line at the top says the numbers are the saved ones and
    // that today's prices are on their way; the app's own first render replaces the lot a moment later.
    var dash = null;
    try { dash = JSON.parse(localStorage.getItem('fp_dash_html') || 'null'); } catch (e) { dash = null; }
    if (dash && typeof dash.h === 'string' && dash.h.length > 200) {
      var when = clock(dash.at);
      m.innerHTML = '<div class="pstat warn" id="fpNote" style="margin:0 0 8px">\u23f3 Showing the figures saved at ' + when +
        ' \u00b7 loading today\u2019s prices\u2026</div>' + dash.h;
      return true;
    }
    var s = null;
    try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { s = null; }
    // 7.142: no saved figure, or a saved one from an older build that will not parse, must still leave something on
    // screen. A first ever open and a repaired device both land here, and neither may show an empty panel.
    if (!s || !isFinite(+s.t)) {
      m.innerHTML = '<div class="card hero span2"><div class="lbl">' + 'Loading your portfolio' + '</div>' +
        '<div class="big">\u2014</div>' +
        '<div class="grid3"><div><small>Saved figures</small><b>' + 'none on this device yet' + '</b></div>' +
        '<div><small>Now</small><b>' + 'Reading what is stored\u2026' + '</b></div>' +
        '<div><small>Then</small><b>' + 'Prices start loading' + '</b></div></div></div>';
      return true;
    }
    // 7.142: the day move and the percent are shown together or not at all. A total with no percent is the thing he
    // just complained about, so a snapshot that carries no percent gets one derived from its own two numbers (the same
    // arithmetic the dashboard uses), and when even that is impossible the card says so instead of showing a figure alone.
    var day = +s.d, pct = +s.pct, total = +s.t;
    var hasDay = isFinite(day);
    if (!isFinite(pct) && hasDay && isFinite(total) && (total - day) !== 0) pct = day / (total - day) * 100;
    var cls = hasDay ? (day > 0 ? 'gain' : (day < 0 ? 'loss' : '')) : '';
    var sign = hasDay ? (day > 0 ? '+' : (day < 0 ? '\u2212' : '')) : '';
    var dayCell = hasDay
      ? (sign + short(Math.abs(day)) + (isFinite(pct) ? '<small>' + (pct >= 0 ? '+' : '') + pct.toFixed(2) + '%</small>' : '<small>percent not saved</small>'))
      : '\u2014<small>day move not saved</small>';
    m.innerHTML = '<div class="card hero span2"><div class="lbl">Last saved figures</div>' +
      '<div class="big">' + inr(total) + '</div>' +
      '<div class="grid3"><div><small>Saved</small><b>' + clock(s.at) + '</b></div>' +
      '<div><small>That day</small><b class="' + cls + '">' + dayCell + '</b></div>' +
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
