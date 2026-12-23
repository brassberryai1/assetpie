/* MarketPulse Pro · head startup: cover preloader, saved background, and UI hint theme applier
 * Extracted from inline <head> scripts in index.html so CSP can disallow 'unsafe-inline' in script-src. */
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
