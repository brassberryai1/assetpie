/* node tests/mv427.test.js - 4.27: Buy/Sell leans on signal tables + swipeable edge-panel pages */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
var root = path.join(__dirname, '..');
var sig = fs.readFileSync(path.join(root, 'js/app/research/signals.js'), 'utf8');
var nav = fs.readFileSync(path.join(root, 'js/app/core/nav.js'), 'utf8');
var css = fs.readFileSync(path.join(root, 'css/kits-4-21.css'), 'utf8');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

// load js/app/research/signals.js as a classic script and call the real sigLean()
var ctx = { window: {}, setTimeout: setTimeout, clearTimeout: clearTimeout, Promise: Promise, Date: Date, Math: Math, JSON: JSON, console: console };
vm.createContext(ctx);
vm.runInContext(sig, ctx);
var bull = { bias: 'bull' }, bear = { bias: 'bear' }, neu = { bias: 'neutral' };
var holdA = { v: 'Hold', w: 'uptrend (above rising averages)' };
var watchA = { v: 'Watch', w: 'no clear trend' };
var reviewA = { v: 'Review', w: 'downtrend (below falling averages)' };

check('sigLean: bullish on a held stock in an uptrend says Accumulate, against the trend says Hold', function () {
  assert.strictEqual(ctx.sigLean(bull, true, holdA).k, 'add');
  assert.strictEqual(ctx.sigLean(bull, true, reviewA).k, 'hold');
});
check('sigLean: bullish on a stock not held says Buy, against the trend says Watch', function () {
  assert.strictEqual(ctx.sigLean(bull, false, holdA).k, 'buy');
  assert.strictEqual(ctx.sigLean(bull, false, reviewA).k, 'watch');
});
check('sigLean: bearish on a held stock says Sell in a weak trend, Reduce when mixed, Hold in an uptrend', function () {
  assert.strictEqual(ctx.sigLean(bear, true, reviewA).k, 'sell');
  assert.strictEqual(ctx.sigLean(bear, true, watchA).k, 'reduce');
  assert.strictEqual(ctx.sigLean(bear, true, holdA).k, 'hold');
});
check('sigLean: bearish not held says Avoid; neutral says Hold / Watch; every lean has a reason', function () {
  assert.strictEqual(ctx.sigLean(bear, false, holdA).k, 'avoid');
  assert.strictEqual(ctx.sigLean(neu, true, null).k, 'hold');
  assert.strictEqual(ctx.sigLean(neu, false, null).k, 'watch');
  [bull, bear, neu].forEach(function (h) { [true, false].forEach(function (hd) { [holdA, watchA, reviewA, null].forEach(function (a) {
    var l = ctx.sigLean(h, hd, a); assert.ok(l.why && l.why.length > 10, h.bias + '/' + hd + ': missing reason');
    assert.ok(ctx.SIG_LEAN[l.k], h.bias + '/' + hd + ': unknown lean ' + l.k);
  }); }); });
});
check('signal rows carry the trend check and every signal table gets the Lean column', function () {
  assert.ok(/adv: e\.a \|\| null/.test(sig));
  assert.ok(/cols\.push\(\{ k: 'ln', label: 'Lean'/.test(sig));
  assert.ok(/function sigLeanCell\(r\)/.test(sig));
});
check('the disclaimer line explains the Lean column and stays not-advice', function () {
  var m = sig.match(/The Lean column combines the signal with the trend check[^<]*/);
  assert.ok(m && /not investment advice/.test(m[0]));
});
check('edge panel has four pages: Shortcuts, Top 5, Today, Alerts', function () {
  var m = nav.match(/SP_PAGE_TITLES = \[([^\]]*)\]/); assert.ok(m);
  assert.strictEqual(m[1].split(',').length, 4);
  assert.ok(/function spPageTop\(/.test(nav) && /function spPageToday\(/.test(nav) && /function spPageAlerts\(/.test(nav));
});
check('rail swipe flips pages, dots jump, swiped taps are swallowed', function () {
  assert.ok(/function spGoPage\(/.test(nav) && /touchmove/.test(nav) && /data-spdot/.test(nav));
  assert.ok((nav.match(/if \(spSwiped\) return/g) || []).length >= 5);
});
check('page styles: slow slide, dots, mini chart rows, reduced-motion respected', function () {
  var ms = css.match(/spPageL \.(\d+)s/); assert.ok(ms && +ms[1] >= 40);
  assert.ok(/\.sp-dot/.test(css) && /\.sp-mini/.test(css) && /\.sp-spark/.test(css));
  assert.ok(/prefers-reduced-motion[\s\S]*sp-in-l[\s\S]*animation: none/.test(css));
});
check('APP_VERSION, sw.js VERSION and version.json agree (4.28: version-agnostic)', function () {
  var app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
  var sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  var v = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')).version;
  assert.ok(app.indexOf("var APP_VERSION = '" + v + "'") > 0 && sw.indexOf("var VERSION = 'b2-web-v" + v + "'") > 0);
});
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
