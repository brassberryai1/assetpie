/* node tests/themecolors.test.js - 3.10: Home banner, KPI tiles, hero cards and PDFs follow the colour theme;
 * the update check sees 3.10 as newer than 3.01-3.09 (3.15: and 3.15 newer than 3.14; the 3.15 kits are included). */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');
var P = require('../js/pdfdocs.js');
var appCss = fs.readFileSync(path.join(root, 'css/app.css'), 'utf8');
var css = [appCss, fs.readFileSync(path.join(root, 'css/themes2.css'), 'utf8'), fs.readFileSync(path.join(root, 'css/kits-2-18.css'), 'utf8'), fs.readFileSync(path.join(root, 'css/kits-3-15.css'), 'utf8'), fs.readFileSync(path.join(root, 'css/kits-3-16.css'), 'utf8'), fs.readFileSync(path.join(root, 'css/kits-4-02.css'), 'utf8'), fs.readFileSync(path.join(root, 'css/kits-4-21.css'), 'utf8'), fs.readFileSync(path.join(root, 'css/kits-6-45.css'), 'utf8')].join('\n');
var app = require('./appsrc')(root); // 3.13: js/app.js + js/app/*.js
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

// ---------- version compare (the exact function shipped in js/app.js, also on phones still running 3.05) ----------
var src = app.match(/function verNewer\(a, b\) \{[^\n]*\}/)[0];
var verNewer = new Function(src + '; return verNewer;')();
check('3.10 is newer than 3.05 and every 3.01-3.09', function () {
  for (var i = 1; i <= 9; i++) assert.ok(verNewer('3.10', '3.0' + i), '3.10 vs 3.0' + i);
  assert.ok(!verNewer('3.05', '3.10')); assert.ok(!verNewer('3.10', '3.10'));
  assert.ok(verNewer('3.11', '3.10')); assert.ok(verNewer('3.12', '3.11')); assert.ok(verNewer('3.13', '3.12')); assert.ok(verNewer('3.14', '3.13')); assert.ok(verNewer('3.15', '3.14')); assert.ok(verNewer('4.01', '3.15')); assert.ok(!verNewer('3.15', '4.01')); assert.ok(verNewer('4.02', '4.01')); assert.ok(!verNewer('4.01', '4.02')); assert.ok(!verNewer('3.14', '3.15')); assert.ok(verNewer('3.10', '2.21.0'));
});
check('update screen lists only releases newer than the installed 3.05', function () {
  var hist = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')).history;
  var shown = hist.filter(function (h) { return verNewer(h.version, '3.05'); }).map(function (h) { return h.version; });
  assert.ok(shown.length > 0 && shown.indexOf('3.10') >= 0 && shown.indexOf('7.01') >= 0, 'includes known newer releases');
  assert.ok(shown.every(function (v) { return verNewer(v, '3.05'); }), 'every shown release is newer than 3.05');
  assert.ok(shown.indexOf('3.05') < 0 && shown.indexOf('3.04') < 0, 'excludes 3.05 and older');
});
check('APP_VERSION, sw.js VERSION and version.json agree', function () {
  var v = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')).version;
  assert.ok(app.indexOf("var APP_VERSION = '" + v + "'") > 0);
  assert.ok(fs.readFileSync(path.join(root, 'sw.js'), 'utf8').indexOf("var VERSION = 'b2-web-v" + v + "'") > 0);
});

// ---------- colour helpers ----------
function rgb(c) { var m = String(c).trim().match(/^#([0-9a-f]{6})$/i); if (m) { var n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; } m = String(c).trim().match(/^#([0-9a-f]{3})$/i); return m ? m[1].split('').map(function (x) { return parseInt(x + x, 16); }) : null; }
function mix(a, b, t) { return [0, 1, 2].map(function (i) { return Math.round(a[i] * t + b[i] * (1 - t)); }); } // color-mix(in srgb, a t%, b)
var ratio = P.contrast;
var dark = {}, re = /\['([a-z0-9]+)', '[^']*', (true|false|null),/g, m;
var block = app.slice(app.indexOf('var THEMES = ['), app.indexOf('var FX3D'));
while ((m = re.exec(block))) dark[m[1]] = m[2] === 'true';
var BASE = { text: '#121826', card: '#ffffff', bg: '#f4f6fb', accent: '#3d6bff', accent2: '#7c4dff' };
var DARK = { text: '#e9edf5', card: '#161b25', bg: '#0d1017', accent: '#6b8cff', accent2: '#a685ff' };
var themes = {}, rr = /html\[data-theme="([a-z0-9]+)"\]\s*\{([^}]*)\}/g;
while ((m = rr.exec(css))) { var t = themes[m[1]] = themes[m[1]] || {}, vr = /--([a-z0-9]+):\s*([^;]+);/g, v; while ((v = vr.exec(m[2]))) t[v[1]] = v[2].trim(); }
function pal(id) { var d = Object.assign({}, dark[id] ? DARK : BASE), t = themes[id] || {}; Object.keys(d).forEach(function (k) { if (t[k] && rgb(t[k])) d[k] = t[k]; }); var o = {}; Object.keys(d).forEach(function (k) { o[k] = rgb(d[k]); }); return o; }
var ids = Object.keys(dark).filter(function (id) { return id !== 'auto'; });

check('Home banner has no fixed navy / gold colours left', function () {
  var hero = appCss.slice(appCss.indexOf('.mkt-hero {'), appCss.indexOf('/* 2.19.5: gold 3D cube'));
  ['#16305f', '#0b1a3a', '#070f24', '#f3d27a', '#f6d77a', '#d9a93f', '#2fe0a0', '#ff6b81'].forEach(function (c) { assert.ok(hero.indexOf(c) < 0, c + ' still in the banner'); });
  assert.ok(/\.mkt-hero \{[^}]*var\(--accent\)/.test(appCss));
});
ids.forEach(function (id) {
  check(id + ': banner text and title readable on the banner background', function () {
    var p = pal(id), bg = mix(p.accent, p.card, 0.22); // the strongest (most tinted) stop of the banner
    var t1 = mix(p.accent, p.text, 0.72), t2 = mix(p.accent2, p.text, 0.60);
    assert.ok(ratio(p.text, bg) >= 4.5, 'text ' + ratio(p.text, bg).toFixed(2));
    assert.ok(ratio(t1, bg) >= 3, 'title top ' + ratio(t1, bg).toFixed(2));   // large bold title: 3:1
    assert.ok(ratio(t2, bg) >= 3, 'title bottom ' + ratio(t2, bg).toFixed(2));
  });
});
ids.forEach(function (id) {
  check(id + ': market cube faces keep text and up / down colours readable', function () {
    var p = pal(id), gain = rgb((themes[id] || {}).gain || (dark[id] ? '#2ec27e' : '#0a9f5c')), loss = rgb((themes[id] || {}).loss || (dark[id] ? '#ff5c6c' : '#e0384a'));
    [mix(p.accent, p.card, 0.30), mix(p.accent2, p.card, 0.22)].forEach(function (f) {
      assert.ok(ratio(p.text, f) >= 4.5, 'text ' + ratio(p.text, f).toFixed(2));
      assert.ok(ratio(mix(gain, p.text, 0.4), f) >= 3.5, 'gain ' + ratio(mix(gain, p.text, 0.4), f).toFixed(2));
      assert.ok(ratio(mix(loss, p.text, 0.4), f) >= 3.5, 'loss ' + ratio(mix(loss, p.text, 0.4), f).toFixed(2));
    });
  });
});
// themes that do not draw their own KPI tiles use the shared .k1-.k4 (white text on the darkened accents)
var kpiOwn = {}; (css.match(/data-theme="([a-z0-9]+)"\] \.kpi\.k1/g) || []).forEach(function (s) { kpiOwn[s.match(/"([a-z0-9]+)"/)[1]] = 1; });
ids.filter(function (id) { return !kpiOwn[id]; }).forEach(function (id) {
  check(id + ': KPI tiles keep white text readable (>= 3:1, large bold numbers)', function () {
    var p = pal(id), W = [255, 255, 255];
    [p.accent, p.accent2].forEach(function (a) { var c = mix(a, [0, 0, 0], 0.70); assert.ok(ratio(W, c) >= 3, ratio(W, c).toFixed(2)); });
  });
});

// ---------- PDFs ----------
check('PDF colours come from the theme (hex and rgb() values)', function () {
  var c = P.themeColors('#2d6a4f', '#52b788');
  assert.deepStrictEqual(c.c1, [45, 106, 79]);
  assert.notDeepStrictEqual(c.c2, [61, 107, 255]);
  assert.deepStrictEqual(P.themeColors('rgb(0, 119, 182)', '#036').c1, [0, 119, 182]);
});
check('PDF colours fall back to the classic blue / purple when the theme gives nothing', function () {
  var c = P.themeColors('', undefined);
  assert.ok(c.c1[2] > 200 && c.c1[2] > c.c1[0] * 3, 'classic blue ' + c.c1); assert.deepStrictEqual(c.c2, [124, 77, 255]);
});
check('PDF header text stays readable for light accents (Cyber yellow, Mint, Solar)', function () {
  [['#fcee0a', '#00f0ff'], ['#3ee0a1', '#16b8a6'], ['#ff6b00', '#ffb300']].forEach(function (a) {
    var c = P.themeColors(a[0], a[1]);
    assert.ok(P.contrast(c.head, c.c1) >= 4.5 && P.contrast(c.head, c.c2) >= 4.5, a.join('/'));
  });
});
check('every theme makes a PDF header with readable text', function () {
  ids.forEach(function (id) { var p = pal(id), c = P.themeColors('#' + p.accent.map(function (x) { return (x < 16 ? '0' : '') + x.toString(16); }).join(''), '#' + p.accent2.map(function (x) { return (x < 16 ? '0' : '') + x.toString(16); }).join('')); assert.ok(P.contrast(c.head, c.c1) >= 4.5, id); });
});
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
