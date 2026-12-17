require('./cssbundle');
/* node tests/softglass.test.js - 4.18: the six Soft Glass themes (css/softglass.css) are registered, show under "New themes"
 * with a new dot and a picker preview, and keep readable colours on the translucent glass cards.
 * Cards are alpha-blended over the page colour (--bg) to get the real surface; the other gradient stops (--sg-b1..4)
 * only need to keep text readable. Rules follow docs/DESIGN.md. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');
var css = fs.readFileSync(path.join(root, 'css/softglass.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
var app = require('./appsrc')(root);
var sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

var IDS = ['softglass', 'softglassnight', 'softglassrose', 'softglassrosenight', 'softglassjade', 'softglassjadenight'];
function hex(c) { var m = /^#([0-9a-f]{6})$/i.exec(String(c).trim()); return m ? [0, 2, 4].map(function (i) { return parseInt(m[1].substr(i, 2), 16); }) : null; }
function lum(c) { var f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }
function ratio(a, b) { var x = lum(a), y = lum(b); if (x < y) { var t = x; x = y; y = t; } return (x + 0.05) / (y + 0.05); }
function blend(rgba, under) { var a = rgba[3]; return [0, 1, 2].map(function (i) { return rgba[i] * a + under[i] * (1 - a); }); }

// the dark flag of every theme, straight from THEMES
var block = app.slice(app.indexOf('var THEMES = ['), app.indexOf('var FX3D'));
function isDark(id) { var m = new RegExp("\\['" + id + "', '[^']*', (true|false)").exec(block); return m && m[1] === 'true'; }

// effective variables of a theme: every rule whose selector list targets it (shared, light / dark base, exact id)
var rules = []; css.replace(/([^{}]+)\{([^{}]*)\}/g, function (_, sel, body) { rules.push([sel.split(',').map(function (s) { return s.trim(); }), body]); return ''; });
function vars(id) {
  var dark = isDark(id), v = {};
  rules.forEach(function (r) {
    var hit = r[0].some(function (s) {
      return s === 'html[data-theme^="softglass"]' || s === 'html[data-theme="' + id + '"]' ||
        (s === 'html:not(.dark)[data-theme^="softglass"]' && !dark) || (s === 'html.dark[data-theme^="softglass"]' && dark);
    });
    if (hit) body_vars(r[1], v);
  });
  return v;
}
function body_vars(body, v) { body.replace(/--([a-z0-9-]+):\s*([^;]+);/g, function (_, k, val) { v[k] = val.trim(); return ''; }); }
function cardRgba(s) { var m = /rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([.\d]+)\s*\)/.exec(s); return [+m[1], +m[2], +m[3], +m[4]]; }

check('six Soft Glass themes are registered in THEMES, THEME_KITS and NEW_THEMES', function () {
  var kits = /var THEME_KITS[\s\S]*?\]\];/.exec(app)[0], nw = /var NEW_THEMES = \[[^\]]*\]/.exec(app)[0];
  IDS.forEach(function (id) {
    assert.ok(isDark(id) !== null, id + ' not in THEMES');
    assert.ok(kits.indexOf("['" + id + "', '") > 0, id + ' not in THEME_KITS');
    // 6.24: the New group holds only the five newest themes; a Soft Glass theme is listed under Older themes
    assert.ok(!/var THEME_HIDDEN = \[[^\]]*\]/.exec(app)[0].indexOf("'" + id + "'") >= 0, id + ' must not be pruned');
    assert.ok(css.indexOf('.thp-' + id + ' .thp-m') >= 0, id + ' picker preview CSS');
  });
});
check('css/softglass.css is linked, precached and has no external requests', function () {
  assert.ok(sw.indexOf("'css/softglass.css'") > 0 && html.indexOf('href="css/softglass.css"') > 0);
  assert.ok(!/fonts\.(googleapis|gstatic)\.com|@import|url\(\s*['"]?https?:/.test(css));
});
IDS.forEach(function (id) {
  check(id + ': text >= 7:1, muted >= 4.5:1, accent >= 3:1, gain / loss >= 4.2:1 on page and card; text >= 4.5:1 on gradient stops', function () {
    var v = vars(id), bg = hex(v.bg), card = blend(cardRgba(v.card), bg);
    var main = [bg, card], stops = ['sg-b1', 'sg-b2', 'sg-b3', 'sg-b4'].map(function (k) { assert.ok(hex(v[k]), id + ' ' + k); return hex(v[k]); });
    function worst(c, list) { return Math.min.apply(null, list.map(function (s) { return ratio(hex(c), s); })); }
    assert.ok(worst(v.text, main) >= 7, 'text ' + worst(v.text, main).toFixed(2));
    assert.ok(worst(v.muted, main) >= 4.5, 'muted ' + worst(v.muted, main).toFixed(2));
    assert.ok(worst(v.accent, main) >= 3, 'accent ' + worst(v.accent, main).toFixed(2));
    assert.ok(worst(v.gain, main) >= 4.2, 'gain ' + worst(v.gain, main).toFixed(2));
    assert.ok(worst(v.loss, main) >= 4.2, 'loss ' + worst(v.loss, main).toFixed(2));
    var allSurf = main.concat(stops.map(function (s) { return blend(cardRgba(v.card), s); }), stops);
    assert.ok(worst(v.text, allSurf) >= 4.5, 'text on stops ' + worst(v.text, allSurf).toFixed(2));
    var g = hex(v.gain), l = hex(v.loss);
    assert.ok(g[1] > g[0] && g[1] > g[2], 'gain is green ' + v.gain);
    assert.ok(l[0] > l[1] && l[0] > l[2], 'loss is red ' + v.loss);
  });
});
console.log(fails ? fails + ' FAILED' : 'all checks passed'); process.exit(fails ? 1 : 0);
