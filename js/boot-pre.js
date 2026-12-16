/* MarketPulse Pro · head startup: cover preloader, saved background, and UI hint theme applier
 * Extracted from inline <head> scripts in index.html so CSP can disallow 'unsafe-inline' in script-src. */
(function () {
  'use strict';
  // 4.29: the opening cover is the user's pick (Settings > Opening cover); only that cover's files are fetched
  var id = 'orig', wide = matchMedia('(min-width: 700px) and (min-aspect-ratio: 1/1)').matches;
  // 7.04: the default is the moving 'Market pulse' cover (p1); an explicit pick (orig included) is kept
  try { id = localStorage.getItem('fp_cover') || 'p1'; } catch (e) { }
  // 7.47: the n1 / a1 / g1 covers (Royal Navy, Aurora Orb, Liquid Gold) are removed; a saved pick goes back to the default p1
  if (/^(n1|a1|g1)$/.test(id)) { id = 'p1'; try { localStorage.removeItem('fp_cover'); } catch (e) { } }
  var b = id === 'orig' ? 'img/cover-bull-bear-2' : 'img/cover-royal-' + id;
  var w = id === 'orig' ? 'img/cover-bull-bear-wide' : b + '-wide';
  // 7.47: three soft 3D covers (s1 Soft Blue, c1 Soft Capsule, l1 Soft Slate); n1 / a1 / g1 (7.05-fix5) are removed
  // 7.50: four 3D glass covers (g6 Glass Layered, g7 Glass Capsule, g8 Glass Clay, g9 Glass Board) and the Astrolabe (ast1)
  var vids = { p1: 'img/cover-pulse.mp4', s1: 'img/cover-s1.mp4', c1: 'img/cover-c1.mp4', l1: 'img/cover-l1.mp4', g6: 'img/cover-g6.mp4', g7: 'img/cover-g7.mp4', g8: 'img/cover-g8.mp4', g9: 'img/cover-g9.mp4', g10: 'img/cover-g10.mp4', g11: 'img/cover-g11.mp4', g12: 'img/cover-g12.mp4', g13: 'img/cover-g13.mp4', ast1: 'img/cover-ast1.mp4' };
  var hasV = Object.prototype.hasOwnProperty.call(vids, id);
  if (!hasV && !/^(orig|r1|v[12]|m[1-3]|custom)$/.test(id)) { id = 'orig'; b = 'img/cover-bull-bear-2'; w = 'img/cover-bull-bear-wide'; }
  var o = { id: id, p: b, w: w };
  if (hasV) o.v = vids[id];
  if (id === 'custom') {
    try { o.pd = localStorage.getItem('fp_cover_p'); o.wd = localStorage.getItem('fp_cover_w'); } catch (e) { }
    if (!o.pd || !o.wd) { o.id = 'orig'; o.p = 'img/cover-bull-bear-2'; o.w = 'img/cover-bull-bear-wide'; delete o.pd; delete o.wd; }
  }
  window.__cover = o;
  if (!o.pd) {
    var l = document.createElement('link');
    l.rel = 'preload'; l.as = 'image'; l.type = 'image/webp';
    l.href = (wide ? o.w : o.p) + '.webp';
    document.head.appendChild(l);
  }
})();

(function () {
  'use strict';
  // 5.01: the chosen app background (Settings > App background); only that picture is fetched
  try {
    var b = localStorage.getItem('fp_bg');
    if (/^b[1-3]$/.test(b)) {
      var r = document.documentElement;
      r.style.setProperty('--bgimg', 'url(../img/bg-bse-' + b.slice(1) + '.webp)');
      r.classList.add('bgimg');
    }
  } catch (e) { }
})();

(function () {
  'use strict';
  // Apply the saved app theme before the app script loads.
  window.__splashT0 = Date.now();
  try {
    var h = JSON.parse(localStorage.getItem('fp_ui_hint') || 'null');
    if (!h) return;
    var d = document.documentElement, mc = h.menuColor || (h.menuDark ? 'dark' : 'default');
    if (h.dark) d.classList.add('dark');
    // 7.47: Royal Navy, Aurora Orb and Liquid Gold are removed; paint the default theme until the app saves it
    if (/^(royalnavy|auroraorb|liquidgold)$/.test(h.theme || '')) { h.theme = 'cyberglass'; h.dark = true; }
    if (h.theme) d.setAttribute('data-theme', h.theme);
    if (mc === 'dark') d.classList.add('menu-dark');
    if (mc === 'light') d.classList.add('menu-light');
    if (/^(theme|colorful)$/.test(h.menuIconColor || '')) d.setAttribute('data-menu-icons', h.menuIconColor);
    if (mc === 'custom' && /^#[0-9a-f]{6}$/i.test(h.menuCustomColor || '')) {
      var hex = h.menuCustomColor, r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
      var light = (r * 299 + g * 587 + b * 114) / 1000 > 150;
      d.classList.add('menu-custom');
      d.style.setProperty('--menu-bg', hex);
      d.style.setProperty('--menu-card', 'color-mix(in srgb, var(--menu-bg) 90%, var(--menu-text))');
      d.style.setProperty('--menu-text', light ? '#202633' : '#eef2f8');
      d.style.setProperty('--menu-muted', light ? '#606a78' : '#a4aec1');
      d.style.setProperty('--menu-line', light ? 'rgba(20,30,45,.16)' : 'rgba(255,255,255,.16)');
    }
    if (/^(neon3d|dialglow|lav3d)$/.test(h.theme)) d.classList.add('fx3d');
    if (h.font) d.style.setProperty('--font', h.font);
    if (h.pattern) d.setAttribute('data-pattern', h.pattern);
    if (h.cstyle) d.setAttribute('data-cstyle', h.cstyle);
    if (h.corners) d.setAttribute('data-corners', h.corners);
    if (h.side) d.setAttribute('data-side', h.side);
    if (h.rail) d.classList.add('side-rail');
    if (h.carved) d.classList.add('carved-title');
    if (h.ui3d) d.classList.add('ui3d');
  } catch (e) { }
})();
