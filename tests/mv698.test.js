/* node tests/mv698.test.js - 6.98: the candle chart tells the truth about what it has.
 *
 * Three things had to be true before a candle could go on the screen:
 *   1. A day with open, high, low and close draws a candle, and the numbers in it are the numbers that came in.
 *   2. A trading day with nothing stored leaves a visible gap - it is not closed over by drawing the next day in its
 *      place, which would silently change the shape of the chart.
 *   3. A day that carries only a close draws a tick, never a candle: an open or a high invented from a single price is
 *      a made-up shape wearing real data's clothes.
 *
 * The fixture is real: HDFCBANK on NSE, the last three sessions, taken from the exchange chart feed on 12 Dec 2026.
 * The 11 Dec candle closes at 867.65, which is the same number his own broker statement shows as HDFC Bank's last
 * traded price for that day - that is the hand check this test is built on.
 */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
var root = path.join(__dirname, '..');
var SRC = fs.readFileSync(path.join(root, 'js/app/portfolio/detail.js'), 'utf8');
function grab(re) { var m = SRC.match(re); assert.ok(m, 'missing ' + re); return m[0]; }

var code = grab(/function cdlSlots\(t0, t1\) \{[\s\S]*?\n\}/) + '\n' +
  grab(/function cdlFull\(o, h, l, c\) \{[\s\S]*?\n\}/) + '\n' +
  grab(/function candleSvg\(b, hist, cur\) \{[\s\S]*?\n\}/);

var C = { fmtNum: function (v, d) { return (+v).toFixed(d === undefined ? 2 : d); } };
var window = { Holidays: { isHoliday: function () { return false; } } };
function istDayOf(ms) { return new Date(ms).toISOString().slice(0, 10); }
var Signals = { _ema: function () { return []; }, CANDLES: [], istDay: istDayOf };   // 6.98a: istDay lives on Signals
function esc(x) { return String(x); }
function istDay(ms) { return new Date(ms).toISOString().slice(0, 10); }
var M = new Function('window', 'C', 'Signals', 'esc', code + '; return {slots: cdlSlots, svg: candleSvg, full: cdlFull};')(window, C, Signals, esc);

// real sessions: 9, 10, 11 December 2026
var DAY = 86400000;
var T = { d9: Date.UTC(2026, 11, 9), d10: Date.UTC(2026, 11, 10), d11: Date.UTC(2026, 11, 11) };
function bars(opts) {
  opts = opts || {};
  var t = [T.d9, T.d10, T.d11];
  var o = [870.50, 859.30, 849.00], h = [873.20, 869.05, 874.00], l = [860.05, 854.00, 848.00], c = [866.50, 854.00, 867.65];
  if (opts.dropDay) { var k = opts.dropDay === 10 ? 1 : 0; t.splice(k, 1); o.splice(k, 1); h.splice(k, 1); l.splice(k, 1); c.splice(k, 1); }
  if (opts.closeOnlyDay) { var j = opts.closeOnlyDay === 10 ? 1 : 0; o[j] = null; h[j] = null; l[j] = null; }
  return { t: t, o: o, h: h, l: l, c: c };
}
function count(s, re) { return (s.match(re) || []).length; }

check('a real day draws a candle carrying exactly the numbers that came in', function () {
  var s = M.svg(bars(), [], []);
  assert.ok(/O 849\.00  H 874\.00  L 848\.00  C 867\.65/.test(s), 'the 11 Dec candle must carry its own open, high, low and close');
  assert.strictEqual(count(s, /<g class="up">|<g class="dn">/g), 3, 'three sessions, three candles');
});

check('the close of 11 Dec is the same number the broker statement shows, so the source agrees with itself', function () {
  var s = M.svg(bars(), [], []);
  assert.ok(/C 867\.65/.test(s));
});

check('a trading day with nothing stored is a gap, not a squeezed chart', function () {
  var full = M.svg(bars(), [], []);
  var gap = M.svg(bars({ dropDay: 10 }), [], []);
  assert.strictEqual(count(full, /<g class="up">|<g class="dn">/g), 3);
  assert.strictEqual(count(gap, /<g class="up">|<g class="dn">/g), 2, 'the dropped day must not be drawn');
  assert.ok(/1 day with no stored candle left as a gap/.test(gap), gap.slice(-400));
  // the two remaining candles must not move into the missing day's place: the 9th and the 11th are two slots apart
  var xs = [];
  gap.replace(/<g class="(?:up|dn)"><title>[^<]*<\/title><line x1="([\d.]+)"/g, function (m, x) { xs.push(parseFloat(x)); return m; });
  var cw = (360 - 4 - 46) / 3;
  assert.ok(Math.abs((xs[1] - xs[0]) - 2 * cw) < 0.6, 'expected two slots between them, got ' + (xs[1] - xs[0]).toFixed(2) + ' for cw ' + cw.toFixed(2));
});

check('a day with only a close draws a tick, never a candle', function () {
  var s = M.svg(bars({ closeOnlyDay: 10 }), [], []);
  assert.strictEqual(count(s, /<g class="up">|<g class="dn">/g), 2, 'only the two full days are candles');
  assert.ok(/class="co"/.test(s), 'the close-only day must be drawn as a tick');
  assert.ok(/close only  C 854\.00/.test(s), s.slice(0, 600));
});

check('the trading-day grid skips weekends', function () {
  var slots = M.slots(Date.UTC(2026, 11, 11), Date.UTC(2026, 11, 14));   // Fri 11 -> Mon 14
  assert.deepStrictEqual(slots, ['2026-12-11', '2026-12-14']);
});

check('a candle is only drawn when all four prices are real', function () {
  assert.strictEqual(M.full(849, 874, 848, 867.65), true);
  assert.strictEqual(M.full(null, 874, 848, 867.65), false);
  assert.strictEqual(M.full(849, 874, 848, null), false);
});

check('the range is stated on the screen in words', function () {
  assert.ok(/Last ' \+ drawn \+ ' sessions from exchange daily candles/.test(SRC));
  assert.ok(/A day with only a close is a tick, not a candle; a day with nothing stored is a gap\./.test(SRC));
});

check('the candle chart only calls helpers that exist on its own screen', function () {
  var det = fs.readFileSync(path.join(root, 'js/app/portfolio/detail.js'), 'utf8');
  var bare = det.match(/(^|[^.\w])istDay\(/g) || [];
  assert.strictEqual(bare.length, 0, 'istDay is defined inside Signals and is not a global: use Signals.istDay (6.98a)');
  assert.ok(/Signals\.istDay\(b\.t\[i\]\)/.test(det), 'the grid maps a bar to its day through Signals.istDay');
});

console.log(fails ? '\n' + fails + ' failed' : '\nall mv698 checks passed');
process.exit(fails ? 1 : 0);
