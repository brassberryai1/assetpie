require('./cssbundle');
/* node tests/themecontrast.test.js - 2.18.0: every colour theme keeps readable text (WCAG 2.x contrast).
 * muted text >= 4.5:1 on cards and on the page background, main text >= 7:1, accent >= 3:1 (UI colour),
 * and the High Contrast theme meets AAA (7:1) for muted text and 4.5:1 for gain / loss. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');
var css = ['css/app.css', 'css/themes2.css', 'css/kits-2-18.css', 'css/kits-3-15.css', 'css/kits-3-16.css', 'css/kits-4-02.css', 'css/kits-4-21.css', 'css/kits-6-01.css', 'css/layout-dial.css', 'css/kits-6-45.css'].map(function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); }).join('\n');
var app = require('./appsrc')(root); // 3.13: js/app.js + js/app/*.js
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

function rgb(c) {
  c = String(c).trim().toLowerCase(); var m;
  if ((m = c.match(/^#([0-9a-f]{3})$/))) return m[1].split('').map(function (x) { return parseInt(x + x, 16); });
  if ((m = c.match(/^#([0-9a-f]{6})$/))) return [0, 2, 4].map(function (i) { return parseInt(m[1].substr(i, 2), 16); });
  return null;
}
function lum(c) { var f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }
function ratio(a, b) { var x = lum(a), y = lum(b); if (x < y) { var t = x; x = y; y = t; } return (x + 0.05) / (y + 0.05); }

// theme ids with their dark flag, straight from the THEMES table in app.js
var dark = {}; var re = /\['([a-z0-9]+)', '[^']*', (true|false|null),/g, m;
var block = app.slice(app.indexOf('var THEMES = ['), app.indexOf('var FX3D'));
while ((m = re.exec(block))) dark[m[1]] = m[2] === 'true';
var BASE = { text: '#121826', card: '#ffffff', bg: '#f4f6fb', muted: '#6b7385', accent: '#3d6bff', gain: '#0a9f5c', loss: '#e0384a' };
var DARK = { text: '#e9edf5', card: '#161b25', bg: '#0d1017', muted: '#8b93a7', accent: '#6b8cff', gain: '#2ec27e', loss: '#ff5c6c' };
var themes = {}; var rr = /html\[data-theme="([a-z0-9]+)"\]\s*\{([^}]*)\}/g;
while ((m = rr.exec(css))) {
  var t = themes[m[1]] = themes[m[1]] || {}, vr = /--([a-z0-9]+):\s*([^;]+);/g, v;
  while ((v = vr.exec(m[2]))) t[v[1]] = v[2].trim();
}
function pal(id) { var d = Object.assign({}, dark[id] ? DARK : BASE), t = themes[id] || {}; Object.keys(d).forEach(function (k) { if (t[k] && rgb(t[k])) d[k] = t[k]; }); return d; }
var ids = Object.keys(themes).filter(function (id) { return id in dark; });

check('found the colour themes (at least 30, including the three new kits)', function () {
  assert.ok(ids.length >= 30, ids.length + ' themes');
  ['saffron', 'slate', 'access'].forEach(function (id) { assert.ok(ids.indexOf(id) >= 0, id + ' missing'); });
});
ids.forEach(function (id) {
  check(id + ': muted text >= 4.5:1 on card and page, text >= 7:1, accent >= 3:1', function () {
    var p = pal(id), card = rgb(p.card), bg = rgb(p.bg);
    assert.ok(ratio(rgb(p.text), card) >= 7, 'text ' + ratio(rgb(p.text), card).toFixed(2));
    assert.ok(ratio(rgb(p.muted), card) >= 4.5, 'muted/card ' + ratio(rgb(p.muted), card).toFixed(2));
    assert.ok(ratio(rgb(p.muted), bg) >= 4.5, 'muted/bg ' + ratio(rgb(p.muted), bg).toFixed(2));
    assert.ok(ratio(rgb(p.accent), card) >= 3, 'accent ' + ratio(rgb(p.accent), card).toFixed(2));
  });
});
var KITS315 = ['wallet', 'coral', 'lavsoft', 'graphite', 'mgold'];
var KITS316 = ['forest', 'vcream', 'neuteal', 'pearl', 'lilac', 'ocean', 'sage', 'orix'];
function kitChecks(list) {
  list.forEach(function (id) {
    assert.ok(new RegExp("\\['" + id + "', '[^']+', (true|false), '#").test(block), id + ' not in THEMES');
    assert.ok(/var THEME_KITS[\s\S]*?\];/.exec(app)[0].indexOf("['" + id + "', '") > 0, id + ' not in THEME_KITS');
    assert.ok(ids.indexOf(id) >= 0, id + ' palette');
    assert.ok(css.indexOf('.thp-' + id + ' .thp-m') > 0, id + ' preview CSS');
    var p = pal(id), g = rgb(p.gain), l = rgb(p.loss), card = rgb(p.card);
    assert.ok(g[1] > g[0] && g[1] > g[2], id + ' gain is green ' + p.gain);
    assert.ok(l[0] > l[1] && l[0] > l[2], id + ' loss is red ' + p.loss);
    assert.ok(ratio(g, card) >= 4.2 && ratio(l, card) >= 4.2, id + ' gain / loss readable on cards');
  });
}
check('3.15: the five new kits are registered in THEMES and THEME_KITS, have a palette, a picker preview and green gain / red loss', function () { kitChecks(KITS315); });
check('3.16: the eight new kits are registered, have a palette, a picker preview, green gain / red loss, readable on cards', function () { kitChecks(KITS316); });
var KITS402 = ['mintneu', 'frostglass', 'grglow', 'clay', 'neonring', 'dusk', 'chgold'];
check('4.02: the seven new kits are registered, have a palette, a picker preview, green gain / red loss, readable on cards', function () { kitChecks(KITS402); });
check('4.02: new kits use bundled fonts only, are precached and linked', function () {
  var k = fs.readFileSync(path.join(root, 'css/kits-4-02.css'), 'utf8'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(!/fonts\.(googleapis|gstatic)\.com|@import|url\(\s*['"]?https?:/.test(k));
  assert.ok(sw.indexOf("'css/kits-4-02.css'") > 0 && html.indexOf('href="css/kits-4-02.css"') > 0);
  // 6.24: the New group holds only the five newest themes, so these are listed under Older themes instead
  KITS402.forEach(function (id) { assert.ok(app.indexOf("'" + id + "'") > 0 && !/var THEME_HIDDEN = \[[^\]]*\]/.exec(app)[0].indexOf("'" + id + "'") >= 0, id + ' still listed'); });
});
check('3.15: new kits use bundled fonts only (no Google Fonts / external font requests)', function () {
  var k = fs.readFileSync(path.join(root, 'css/kits-3-15.css'), 'utf8');
  assert.ok(!/fonts\.(googleapis|gstatic)\.com|@import/.test(k));
  var sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(sw.indexOf("'css/kits-3-15.css'") > 0 && html.indexOf('href="css/kits-3-15.css"') > 0);
  var k16 = fs.readFileSync(path.join(root, 'css/kits-3-16.css'), 'utf8');
  assert.ok(!/fonts\.(googleapis|gstatic)\.com|@import|url\(\s*['"]?https?:/.test(k16), '3.16 kits: no external requests');
  assert.ok(sw.indexOf("'css/kits-3-16.css'") > 0 && html.indexOf('href="css/kits-3-16.css"') > 0, '3.16 kits precached and linked');
  ['rajdhani-latin-500', 'rajdhani-latin-600', 'jost-latin-var'].forEach(function (f) { assert.ok(fs.existsSync(path.join(root, 'css/fonts/' + f + '.woff2')), f); assert.ok(sw.indexOf("'css/fonts/" + f + ".woff2'") > 0, f + ' precache'); });
});
check('High Contrast: muted >= 7:1 (AAA), gain and loss >= 4.5:1', function () {
  var p = pal('access'), card = rgb(p.card);
  assert.ok(ratio(rgb(p.muted), card) >= 7); assert.ok(ratio(rgb(p.gain), card) >= 4.5); assert.ok(ratio(rgb(p.loss), card) >= 4.5);
});
check('every new kit is registered in THEMES and THEME_KITS and has a picker preview', function () {
  ['saffron', 'slate', 'access'].forEach(function (id) {
    assert.ok(new RegExp("\\['" + id + "', '[^']+', (true|false), '#").test(block), id + ' not in THEMES');
    assert.ok(app.indexOf("['" + id + "', '") > 0 && /var THEME_KITS[\s\S]*?\['access'/.test(app), id + ' not in THEME_KITS');
    assert.ok(css.indexOf('.thp-' + id + ' .thp-m') > 0, id + ' preview CSS');
  });
});
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
