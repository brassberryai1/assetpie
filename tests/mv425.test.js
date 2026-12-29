/* node tests/mv425.test.js - 4.25: new candles, weekly candles, trend / volume signals, track record, pattern alerts, export */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');
var S = require(path.join(root, 'js/signals.js'));
var app = require('./appsrc')(root);
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
// build bars from [o, h, l, c] rows; flat history in front so trend rules have context
function mk(rows) { var b = { t: [], o: [], h: [], l: [], c: [], v: [], real: [], ohlc: true }; rows.forEach(function (r, i) { b.t.push(Date.UTC(2026, 0, 1 + i) ); b.o.push(r[0]); b.h.push(r[1]); b.l.push(r[2]); b.c.push(r[3]); b.v.push(r[4] || 1000); b.real.push(true); }); return b; }
function fall(n, from, step) { var r = [], p = from; for (var i = 0; i < n; i++) { r.push([p, p + 0.3, p - step - 0.3, p - step]); p -= step; } return r; }
function rise(n, from, step) { var r = [], p = from; for (var i = 0; i < n; i++) { r.push([p, p + step + 0.3, p - 0.3, p + step]); p += step; } return r; }
function names(b, i) { return S.candleTest(b, i).map(function (x) { return x.k; }); }
check('candle list has the 12 new patterns', function () {
  ['bullharami', 'bearharami', 'tweezerbottom', 'tweezertop', 'invhammer', 'hangingman', 'bullmarubozu', 'bearmarubozu', 'insideup', 'insidedown', 'doji', 'spinning'].forEach(function (k) { assert.ok(S.CANDLES.some(function (c) { return c.k === k; }), k); });
});
check('bullish harami after a fall', function () {
  var b = mk(fall(8, 120, 2).concat([[100, 100.5, 91, 92], [95, 98, 94, 97]]));
  assert.ok(names(b, b.c.length - 1).indexOf('bullharami') >= 0, names(b, b.c.length - 1).join());
});
check('hanging man after a rise, hammer after a fall', function () {
  var up = mk(rise(8, 100, 2).concat([[116, 116.2, 108, 115]]));
  assert.ok(names(up, up.c.length - 1).indexOf('hangingman') >= 0 && names(up, up.c.length - 1).indexOf('hammer') < 0, names(up, up.c.length - 1).join());
  var dn = mk(fall(8, 120, 2).concat([[104, 104.2, 96, 103]]));
  assert.ok(names(dn, dn.c.length - 1).indexOf('hammer') >= 0, names(dn, dn.c.length - 1).join());
});
check('marubozu and doji', function () {
  var b = mk(rise(8, 100, 0.5).concat([[104, 108.2, 103.9, 108]]));
  assert.ok(names(b, b.c.length - 1).indexOf('bullmarubozu') >= 0, names(b, b.c.length - 1).join());
  var d = mk(rise(8, 100, 0.5).concat([[104, 106, 102, 104.1]]));
  assert.ok(names(d, d.c.length - 1).indexOf('doji') >= 0, names(d, d.c.length - 1).join());
});
check('three inside up', function () {
  var b = mk(fall(8, 120, 2).concat([[104, 104.5, 95, 96], [98, 101, 97.5, 100], [100, 106, 99.8, 105]]));
  assert.ok(names(b, b.c.length - 1).indexOf('insideup') >= 0, names(b, b.c.length - 1).join());
});
check('MACD and golden cross signals', function () {
  var rows = fall(230, 400, 0.6).concat(rise(40, 262, 1.2));
  var b = mk(rows);
  var m = S.macd(b.c);
  assert.ok(m.m.length === b.c.length && isFinite(m.s[b.c.length - 1]), 'macd arrays');
  var seen = {};
  for (var n = 120; n <= b.c.length; n++) { var sub = { t: b.t.slice(0, n), o: b.o.slice(0, n), h: b.h.slice(0, n), l: b.l.slice(0, n), c: b.c.slice(0, n), v: b.v.slice(0, n), real: b.real.slice(0, n) }; S.indSignals(sub).forEach(function (x) { seen[x.ik] = 1; }); }
  assert.ok(seen.macdbull, 'macd bull cross seen');
});
check('golden cross is found when the 50-day passes the 200-day', function () {
  var c = []; var i; for (i = 0; i < 200; i++) c.push(100); for (i = 0; i < 60; i++) c.push(80); for (i = 0; i < 60; i++) c.push(80 + i * 1.2);
  var seen = {};
  for (var n = 210; n <= c.length; n++) { var b = mk(c.slice(0, n).map(function (x) { return [x, x + 0.5, x - 0.5, x]; })); S.indSignals(b).forEach(function (x) { seen[x.ik] = 1; }); }
  assert.ok(seen.golden && seen.hi52, Object.keys(seen).join());
});
check('volume breakout needs volume', function () {
  var r = rise(45, 100, 0.1); var b = mk(r); b.v[b.v.length - 1] = 5000;
  b.c[b.c.length - 1] = b.h[b.h.length - 1] = 120;
  assert.ok(S.indSignals(b).some(function (x) { return x.ik === 'volbreak'; }));
  var nv = mk(r); nv.v = nv.v.map(function () { return NaN; }); nv.c[nv.c.length - 1] = 120;
  assert.ok(!S.indSignals(nv).some(function (x) { return x.ik === 'volbreak'; }));
});
check('track record tally', function () {
  var b = mk(fall(30, 200, 1).concat(rise(20, 170, 1)));
  var h = S.candleHistory(b, 5);
  var t = S.tallyHistory({}, h);
  assert.ok(Array.isArray(h) && typeof t === 'object');
  var t2 = S.tallyHistory({}, [{ k: 'x', bias: 'bull', fwd: 0.02 }, { k: 'x', bias: 'bull', fwd: -0.01 }, { k: 'x', bias: 'bull', fwd: null }, { k: 'y', bias: 'bear', fwd: -0.03 }]);
  assert.deepStrictEqual([t2.x.n, t2.x.done, t2.x.win, t2.y.win], [3, 2, 1, 1]);
});
check('patterns() includes weekly candle and trend families without throwing', function () {
  var b = mk(fall(150, 300, 0.5).concat(rise(110, 225, 0.4)));
  var p = S.patterns(b);
  assert.ok(Array.isArray(p));
  assert.ok(S.PATTERNS.some(function (x) { return x.k === 'wkcandle'; }) && S.PATTERNS.some(function (x) { return x.k === 'ind'; }));
});
check('app wiring: pattern alerts, candle chart, table export, orb indicator', function () {
  ['function checkPatternAlerts()', 'function patternAlertsCardHtml()', 'function fillCandleCard(', 'function candleSvg(', 'function addTableExports(', 'function exportTable(', 'function trackLine('].forEach(function (f) { assert.ok(app.indexOf(f) > 0, f + ' missing'); });
  assert.ok(fs.readFileSync(path.join(root, 'js/app/research/signals.js'), 'utf8').indexOf('checkPatternAlerts()') > 0, 'scan does not call checkPatternAlerts');
  var css = fs.readFileSync(path.join(root, 'css/kits-4-21.css'), 'utf8');
  assert.ok(css.indexOf('mvPulseRing') > 0 && css.indexOf('prefers-reduced-motion') > 0, 'orb css');
  var lazy = fs.readFileSync(path.join(root, 'js/app/core/lazy.js'), 'utf8');
  assert.ok(/detail: \{[^}]*js\/signals\.js/.test(lazy), 'detail group must load signals.js');
});
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
