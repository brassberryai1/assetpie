/* MarketPulse Pro 7.153 · app shell: the screen scrolls inside its own box (#main) between the top bar and the bottom
 * menu, so nothing slides under the bars or the menus any more. The page itself (window) no longer scrolls.
 * The existing code reads window.scrollY / scrollTo / scrollBy and listens for window 'scroll'; those are pointed at
 * #main here, so scroll memory, pull-to-refresh and the sheet lock keep working unchanged.
 * It also keeps the box clear of whatever sits on the edges: the docked sidebar (the data strip lines up with the top
 * bar) and a bottom menu (tabs, rudder, rail) that floats over the bottom of the screen. */
(function () {
  'use strict';
  var root = document.documentElement;
  var main = document.getElementById('main');
  if (!main || !window.getComputedStyle) return;
  root.classList.add('shell-box');

  function box() { return document.getElementById('main') || main; }
  function y() { return box().scrollTop || 0; }
  try { Object.defineProperty(window, 'scrollY', { configurable: true, get: y }); } catch (e) { }
  try { Object.defineProperty(window, 'pageYOffset', { configurable: true, get: y }); } catch (e) { }
  function to(a, b) {
    var m = box();
    if (a && typeof a === 'object') { try { m.scrollTo(a); } catch (e) { m.scrollTop = a.top || 0; } return; }
    m.scrollTop = +b || 0;
  }
  function by(a, b) {
    var m = box();
    if (a && typeof a === 'object') { try { m.scrollBy(a); } catch (e) { m.scrollTop += a.top || 0; } return; }
    m.scrollTop += +b || 0;
  }
  window.scrollTo = to; window.scroll = to; window.scrollBy = by;
  // listeners on window 'scroll' (scroll memory, the side panel dot) hear the box
  main.addEventListener('scroll', function () {
    try { window.dispatchEvent(new Event('scroll')); } catch (e) { }
  }, { passive: true });

  // the edges: docked sidebar on the left, a floating bottom menu at the bottom
  var tb = document.querySelector('.topbar');
  var BOTTOM = ['#bottomNav', '#navRudder'];
  function visible(el) {
    if (!el || el.hidden) return false;
    var cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    var r = el.getBoundingClientRect();
    return r.height > 0 && r.width > 0 && r.top < window.innerHeight;
  }
  var lastL = -1, lastB = -1;
  function measure() {
    var left = 0;
    if (tb) { left = Math.max(0, Math.round(tb.getBoundingClientRect().left)); }
    // the slim icon rail on a phone sits on the left under the top bar
    var rail = document.getElementById('navRail');
    if (visible(rail)) { var rr = rail.getBoundingClientRect(); if (rr.left <= 1) left = Math.max(left, Math.round(rr.right)); }
    var bottom = 0;
    BOTTOM.forEach(function (s) {
      var el = document.querySelector(s);
      if (visible(el)) bottom = Math.max(bottom, Math.round(window.innerHeight - el.getBoundingClientRect().top));
    });
    if (left !== lastL) { lastL = left; root.style.setProperty('--shell-left', left + 'px'); }
    if (bottom !== lastB) { lastB = bottom; root.style.setProperty('--shell-bottom', bottom + 'px'); }
  }
  var t = null;
  function soon() { clearTimeout(t); t = setTimeout(measure, 60); }
  window.addEventListener('resize', soon);
  window.addEventListener('orientationchange', soon);
  // the menu style, the sidebar rail and the theme are switched by classes and the hidden attribute
  try {
    var mo = new MutationObserver(soon);
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    mo.observe(root, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-side'] });
    BOTTOM.concat(['#drawer', '#navRail']).forEach(function (s) { var el = document.querySelector(s); if (el) mo.observe(el, { attributes: true, attributeFilter: ['hidden', 'class', 'style'] }); });
  } catch (e) { }
  measure();
  setTimeout(measure, 400); setTimeout(measure, 1500);
})();
