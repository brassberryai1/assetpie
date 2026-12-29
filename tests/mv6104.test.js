/* node tests/mv6104.test.js - 6.104: Live calls.
 *
 * The three promises this screen makes, each pinned here:
 *   1. The upside is computed from the broker's target and the app's own price, and it is blank - never a number -
 *      when either side is missing.
 *   2. The filters are true ones (newest / this week / this month / all), not invented holding periods.
 *   3. The baked list carries facts only: no upside of the source's own, no term, no fabricated target.
 */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
var root = path.join(__dirname, '..');
var SRC = fs.readFileSync(path.join(root, 'js/app/market/calls.js'), 'utf8');

// run the real functions from the shipped file, with only the app's helpers stubbed
var CACHE = { quotes: {} };
var C = {
  yahooSymbol: function (s) { return s + '.NS'; },
  fmtINR: function (n) { return '\u20b9' + (+n).toLocaleString('en-IN', { maximumFractionDigits: 2 }); }
};
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
var sandbox = new Function('CACHE', 'C', 'esc', SRC + '\nreturn { callsUpside: callsUpside, callsFiltered: callsFiltered, callsRowHtml: callsRowHtml, callsBrokers: callsBrokers, callsDays: callsDays };');
var M = sandbox(CACHE, C, esc);

check('upside is the broker target against a price, and blank when either is missing', function () {
  assert.strictEqual(M.callsUpside(1500, 1200), 25);
  assert.strictEqual(Math.round(M.callsUpside(900, 1000)), -10);
  assert.strictEqual(M.callsUpside(null, 1200), null, 'no target means no upside');
  assert.strictEqual(M.callsUpside(1500, null), null, 'no price means no upside');
  assert.strictEqual(M.callsUpside(1500, 0), null, 'a zero price is not a price');
  assert.strictEqual(M.callsUpside(0, 1200), null, 'a zero target is not a target');
});

check('a row with no price on the device prints words, never a number', function () {
  var html = M.callsRowHtml({ broker: 'Motilal Oswal', date: '2026-12-10', stock: 'Astral', symbol: 'ASTRAL', target: 1608, priceAtCall: 1229, src: 'Trendlyne' });
  assert.ok(/no price here/.test(html), 'it says the price is missing');
  assert.ok(!/\+?\d+\.\d%/.test(html.replace(/[^0-9.%+-]/g, '')), 'and prints no upside percentage');
});

check('a row with no published target prints no target, never a made-up one', function () {
  CACHE.quotes['ASTRAL.NS'] = { price: 1200 };
  var html = M.callsRowHtml({ broker: 'X', date: '2026-12-10', stock: 'Astral', symbol: 'ASTRAL', target: null, src: 'Moneycontrol' });
  assert.ok(/no target published/.test(html));
  assert.ok(/no target/.test(html), 'the box says why it is blank');
  assert.ok(!/%/.test(html), 'no percentage anywhere on that row');
});

check('with both a target and a price the row prints the computed upside', function () {
  CACHE.quotes['ASTRAL.NS'] = { price: 1200 };
  var html = M.callsRowHtml({ broker: 'Motilal Oswal', date: '2026-12-10', stock: 'Astral', symbol: 'ASTRAL', target: 1500, priceAtCall: 1229, src: 'Trendlyne' });
  assert.ok(/\+25\.0%/.test(html), 'upside is 1500/1200 - 1');
  assert.ok(/target ₹1,500/.test(html), 'and the target is shown as published');
});

check('a target already reached is said in words', function () {
  CACHE.quotes['ASTRAL.NS'] = { price: 1700 };
  var html = M.callsRowHtml({ broker: 'Motilal Oswal', date: '2026-12-10', stock: 'Astral', symbol: 'ASTRAL', target: 1500, src: 'Trendlyne' });
  assert.ok(/target met/.test(html));
});

check('the filters are newest, this week, this month and all - no invented term', function () {
  var list = [];
  for (var i = 0; i < 40; i++) {
    var d = new Date(Date.UTC(2026, 11, 11) - i * 86400000).toISOString().slice(0, 10);
    list.push({ broker: 'B' + (i % 3), date: d, stock: 'S' + i, target: 100, src: 'x' });
  }
  var newest = M.callsFiltered(list, 'new', '2026-12-11');
  assert.strictEqual(newest.length, 25, 'newest is a short list');
  assert.ok(newest[0].date >= newest[24].date, 'sorted newest first');
  var week = M.callsFiltered(list, 'week', '2026-12-11');
  assert.ok(week.every(function (c) { return M.callsDays(c.date, '2026-12-11') <= 7; }), 'a week means seven days');
  var month = M.callsFiltered(list, 'month', '2026-12-11');
  assert.ok(month.length > week.length && month.every(function (c) { return M.callsDays(c.date, '2026-12-11') <= 30; }));
  assert.strictEqual(M.callsFiltered(list, 'all', '2026-12-11').length, 40);
  assert.ok(!/long term|short term|mid term/i.test(SRC.replace(/no long term[\s\S]*?call\./i, '')), 'no term buckets anywhere in the code');
});

check('the baked list is facts only, with a date on every call and no borrowed upside', function () {
  var d = JSON.parse(fs.readFileSync(path.join(root, 'data/broker-calls.json'), 'utf8'));
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(d.asOf), 'the list carries the day it was taken');
  assert.ok(d.calls.length > 50, 'and a real number of calls: ' + d.calls.length);
  d.calls.forEach(function (c) {
    assert.ok(c.broker && c.stock, 'every call names a broker and a stock');
    assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(c.date), 'and has a real date: ' + c.date);
    assert.ok(!('upside' in c) && !('term' in c), 'no borrowed upside and no invented term on the data');
    assert.ok(c.target === null || typeof c.target === 'number', 'a target is a number or nothing');
  });
  var withTarget = d.calls.filter(function (c) { return c.target; }).length;
  assert.ok(withTarget > d.calls.length * 0.9, 'nearly every call has a published target: ' + withTarget + '/' + d.calls.length);
});

process.exit(fails ? 1 : 0);
