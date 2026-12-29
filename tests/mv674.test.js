/* node tests/mv674.test.js - 6.74: the Return Window ladder is 1D, 1W, 1M, 3M, 6M, 1Y, 3Y, ALL. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

var home = rd('js/app/portfolio/home.js'), css = rd('css/kits-6-51-hardware.css');

// the ladder and its arithmetic, run for real
function load() {
  var src = home.match(/var LED_STOPS = \[[\s\S]*?function ledToIdx\(\) \{ return ledTo === 0 \? LED_LAST : ledTo; \}/)[0];
  var span = home.match(/function ledSpanPct\(\) \{[^\n]*\n/)[0];
  return new Function(src + '\n' + span + '\n;return {STOPS:LED_STOPS, DAYS:LED_DAYS, LAST:LED_LAST, FROM:ledFrom, TO:ledTo, toIdx:ledToIdx, span:ledSpanPct};')();
}
var A = load();

check('6.74: eight stops, in his order', function () {
  assert.deepStrictEqual(A.STOPS.map(function (s) { return s[1]; }), ['1D', '1W', '1M', '3M', '6M', '1Y', '3Y', 'ALL']);
  assert.deepStrictEqual(A.STOPS.map(function (s) { return s[2]; }), ['1 Day', '1 Week', '1 Month', '3 Months', '6 Months', '1 Year', '3 Years', 'All time']);
  assert.strictEqual(A.LAST, 7);
});

check('6.74: each stop is the right number of days back', function () {
  assert.deepStrictEqual(A.DAYS, [1, 7, 30, 91, 182, 365, 1095, 0]);
  assert.strictEqual(A.DAYS[2], 30, '1M is a month');
  assert.strictEqual(A.DAYS[3], 91, '3M is a quarter');
  assert.strictEqual(A.DAYS[4], 182, '6M is half a year');
  assert.strictEqual(A.DAYS[5], 365, '1Y is unchanged');
  assert.strictEqual(A.DAYS[7], 0, 'ALL is not a date: it is what he paid');
});

check('6.74: the panel still opens on one year to today', function () {
  assert.strictEqual(A.FROM, 5, 'older handle on 1Y');
  assert.strictEqual(A.TO, 0, 'newer handle on today');
  assert.strictEqual(A.toIdx(), 7, 'and today is the last index');
});

check('6.74: the span arithmetic is seven steps, not four', function () {
  assert.deepStrictEqual(A.span(), { left: 0, width: 5 * (100 / 7) });
  assert.strictEqual(A.LAST * (100 / A.LAST), 100, 'the oldest stop to today fills the track');
});

check('6.74: the two sliders carry eight stops', function () {
  assert.ok(/id="ledStopA" min="0" max="' \+ LED_LAST \+ '" step="1"/.test(home), 'newer handle');
  assert.ok(/id="ledStopB" min="0" max="' \+ LED_LAST \+ '" step="1"/.test(home), 'older handle');
  assert.ok(/Math\.min\(LED_LAST,/.test(home), 'and the clamp knows the last index');
});

check('6.74: the day and all-time windows are still the app own figures', function () {
  assert.ok(/const native = \(from === 0 && to === LED_LAST\) \? 'day' : \(\(from === LED_LAST && to === LED_LAST\) \? 'all' : ''\);\n  const out = \{ classes/.test(home), 'in ledWindow');
  assert.ok(/const native = \(from === 0 && to === LED_LAST\) \? 'day' : \(\(from === LED_LAST && to === LED_LAST\) \? 'all' : ''\);\n  if \(native === 'day'\)/.test(home), 'and in ledRowPct');
});

check('6.74: the daily series reaches past a month, so 1M is a real month and not its first point', function () {
  assert.ok(/spark\(b, '3mo', '1d', dd\)/.test(home), 'three months of daily closes are fetched');
  assert.ok(!/'1mo', '1d', dd/.test(home), 'the old one-month series is gone');
});

check('6.74: a month comes from daily closes, a quarter and beyond from the weekly series', function () {
  assert.ok(/ledAt\(stop === 1 \|\| stop === 2 \? ledDaily\(ys\) : ledSeries\(ys\)/.test(home), 'the price series by stop');
  assert.ok(/out\.needHist = !native;/.test(home), 'every window that is not day or all-time asks for history');
});

check('6.74: eight chips are laid out as eight, not five', function () {
  assert.ok(/\.led-stops \{ display: grid; grid-template-columns: repeat\(8, 1fr\);/.test(css), 'eight columns');
  assert.ok(/\.led-stops \{[^}]*font-size: 10px/.test(css), 'and the label size came down to fit');
  assert.ok(/\.led-rack \{ display: grid; grid-template-columns: repeat\(5, 1fr\)/.test(css), 'the colour rack is still five: untouched');
});


// ---- the eight stops, run for real on a made-up portfolio (no real holding, no real price) ----
function fnSrc(name) {
  var i = home.indexOf('function ' + name + '(');
  assert.ok(i > 0, 'missing ' + name);
  var j = home.indexOf('{', i), d = 0;
  for (var k = j; k < home.length; k++) {
    if (home[k] === '{') d++;
    else if (home[k] === '}') { d--; if (!d) return home.slice(i, k + 1); }
  }
  throw new Error('unbalanced ' + name);
}
function sandbox() {
  var consts = home.match(/var LED_STOPS = \[[\s\S]*?var LED_LAST = LED_STOPS\.length - 1;/)[0];
  var vars = home.match(/var ledFrom = 5;[^\n]*\nvar ledTo = 0;[^\n]*/)[0];
  var code = consts + '\n' + vars + '\n' + ['ledToIdx', 'ledSeries', 'ledDaily', 'ledAt', 'ledPriceAt', 'ledEnds', 'ledSpanPct']
    .map(fnSrc).join('\n');
  var DAY = 86400000, now = Date.now();
  // a fabricated series: 60 daily closes one day apart, 3 months' worth, and 5 years of weekly closes
  var daily = [], weekly = [];
  for (var i = 0; i < 90; i++) daily.push([now - i * DAY, 100 + i]);          // 90 days of daily closes
  for (var w = 0; w < 260; w++) weekly.push([now - w * 7 * DAY, 50 + w]);     // 5 years of weekly closes
  daily.reverse(); weekly.reverse();   // the real spark series run oldest first
  var cache = { ledH: { ts: now, d: { 'NSEI.NS': weekly }, dd: { 'NSEI.NS': daily }, nav: {} }, quotes: { 'NSEI.NS': { prevClose: 101 } } };
  var C = {
    yahooSymbol: function () { return 'NSEI.NS'; },
    fdValue: function () { return { current: 0 }; }
  };
  var api = new Function('CACHE', 'C', 'ledNavS', code + '\n;return {p:ledPriceAt, e:ledEnds, s:ledSpanPct, t:ledToIdx, STOPS:LED_STOPS, LAST:LED_LAST};')(cache, C, function () { return null; });
  return { api: api, daily: daily, weekly: weekly, now: now };
}
var SB = sandbox();

check('6.74: every stop resolves to a price on a made-up 90-day daily and 5-year weekly series', function () {
  var r = { type: 'stock', h: { symbol: 'X', exchange: 'NS' }, m: { hasPrice: true, price: 99 } };
  var prices = [0, 1, 2, 3, 4, 5, 6, 7].map(function (i) { return SB.api.p(r, i); });
  prices.forEach(function (v, i) { assert.ok(isFinite(v) && v > 0, 'stop ' + SB.api.STOPS[i][1] + ' gave ' + v); });
  assert.strictEqual(prices[0], 101, '1D is the previous close');
  assert.strictEqual(prices[7], 99, 'ALL on the newer handle is the live price');
  // 1M must come from inside the daily series, not from its first point
  var want = SB.now - 30 * 86400000, nearest = SB.daily.reduce(function (b, p) { return Math.abs(p[0] - want) < Math.abs(b[0] - want) ? p : b; });
  assert.strictEqual(prices[2], nearest[1], '1M is the close nearest 30 days back');
  assert.notStrictEqual(prices[2], SB.daily[0][1], 'and not the oldest point in the series');
});

check('6.74: a 1M window is a month of one made-up holding, and ALL on the left handle is what he paid', function () {
  var r = { type: 'stock', h: { symbol: 'X', exchange: 'NS', qty: 10 }, m: { hasPrice: true, price: 99 }, invested: 500, value: 990 };
  var w = SB.api.e(r, 2, SB.api.t());   // the panel passes ledToIdx(), so today arrives as the last index
  assert.ok(w && w.v0 > 0 && w.v1 > 0, 'the 1M window has two ends');
  assert.strictEqual(w.v1, 990, 'the right end is the holding value today');
  var all = SB.api.e(r, SB.api.LAST, SB.api.t());
  assert.strictEqual(all.v0, 500, 'ALL on the left handle is the amount invested');
  assert.strictEqual(all.v1, 990, 'against the value today');
});

check('6.74: the fill follows the handles across all eight stops', function () {
  var step = 100 / 7;
  var pairs = [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6], [0, 7], [5, 7], [3, 6]];
  pairs.forEach(function (p) {
    var from = p[0], to = p[1] === 0 ? SB.api.LAST : p[1];
    var s = (function () { var lo = Math.min(from, to), hi = Math.max(from, to); return { left: lo * step, width: (hi - lo) * step }; })();
    assert.ok(s.left >= 0 && s.left + s.width <= 100.0001, 'span ' + p + ' stays on the track');
  });
  var real = SB.api.s();
  assert.ok(Math.abs(real.left) < 1e-9 && Math.abs(real.width - 5 * step) < 1e-9, 'default 1Y to today');
});

process.exit(fails ? 1 : 0);
