/* node tests/mv501.test.js - 5.01: shareholding parse + changes, goals, tax estimate, earnings, wiring, files */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
var c = { window: {}, console: console }; vm.createContext(c); vm.runInContext(rd('js/analytics.js'), c);
var A = c.window.Analytics, V = require('../js/v5.js');
check('screener markdown table with unnamed rows is read (promoters, FIIs, DIIs in order)', function () {
  var d = A.parseScreenerShareholding(rd('tests/fixtures/screener-vedl-shareholding.md'));
  assert.ok(d && d.quarters.length === 12); assert.strictEqual(d.quarters[11], 'Sep 2026');
  assert.strictEqual(d.promoters[11], 54.72); assert.strictEqual(d.fiis[11], 15.78); assert.strictEqual(d.diis[11], 10.69); assert.strictEqual(d.public[11], 18.58);
});
check('old labelled text layout still parses; junk gives null', function () {
  var d = A.parseScreenerShareholding('Jun 2024 Sep 2024\nPromoters + 50.0% 51.0%\nFIIs + 10.0% 9.0%\nDIIs 5.0% 6.0%');
  assert.ok(d && d.promoters[1] === 51 && d.fiis[0] === 10); assert.strictEqual(A.parseScreenerShareholding('nothing here'), null);
});
check('HTML table is read too', function () {
  var h = '<table><tr><th></th><th>Mar 2025</th><th>Jun 2025</th><th>Sep 2025</th><th>Dec 2025</th></tr><tr><td class="text"><button>Promoters&nbsp;+</button></td><td>60.00%</td><td>60.00%</td><td>58.50%</td><td>58.50%</td></tr><tr><td>FIIs&nbsp;+</td><td>10%</td><td>11%</td><td>12%</td><td>12%</td></tr><tr><td>DIIs&nbsp;+</td><td>5%</td><td>5%</td><td>5%</td><td>6%</td></tr></table>';
  var d = A.parseScreenerShareholding(h); assert.ok(d && d.promoters[2] === 58.5 && d.diis[3] === 6);
});
check('shChanges flags only moves past the limits, bad when promoters sell', function () {
  var d = { quarters: ['A', 'B'], promoters: [60, 58.5], fiis: [10, 10.5], diis: [5, 7], government: [0, 0], public: [25, 24] };
  var ch = V.shChanges(d); assert.strictEqual(ch.dPromoter, -1.5); assert.strictEqual(ch.flags.length, 2);
  var p = ch.flags.filter(function (f) { return f.k === 'promoter-down'; })[0]; assert.ok(p && p.bad); assert.ok(ch.flags.some(function (f) { return f.k === 'dii-up' && !f.bad; }));
  assert.strictEqual(V.shChanges(d, { promoter: 2, dii: 3 }).flags.length, 0);
  assert.strictEqual(V.shChanges({ quarters: ['A'], promoters: [1] }), null);
});
check('goalPlan: progress, months, monthly need with and without growth, done and overdue', function () {
  var now = Date.parse('2026-12-08T00:00:00Z'), p = V.goalPlan({ target: 1000000, date: '2028-12-31' }, 400000, now);
  assert.strictEqual(p.pct, 40); assert.strictEqual(p.months, 25); assert.strictEqual(Math.round(p.flat), 24000); assert.ok(p.grow > 0 && p.grow < p.flat);
  assert.strictEqual(V.goalPlan({ target: 100, date: '2030-01-01' }, 150, now).status, 'done');
  assert.strictEqual(V.goalPlan({ target: 100, date: '2026-01-01' }, 50, now).status, 'overdue');
  assert.strictEqual(V.goalPlan({ target: 0, date: '2030-01-01' }, 5, now), null);
});
check('FY and capital gains estimate: split by term, loss set-off, 1.25 lakh limit, unknown dates left out', function () {
  assert.strictEqual(V.fyOf('2026-03-31'), '2025-26'); assert.strictEqual(V.fyOf('2026-04-01'), '2026-27');
  var hs = [{ type: 'stock', symbol: 'A', buyDate: '2024-01-01', txns: [{ t: 'sell', date: '2026-05-01', qty: 10, pnl: 300000 }, { t: 'sell', date: '2026-06-01', qty: 5, pnl: -20000 }] }, { type: 'stock', symbol: 'B', buyDate: '2026-03-01', txns: [{ t: 'sell', date: '2026-07-01', qty: 1, pnl: 50000 }] }, { type: 'stock', symbol: 'C', txns: [{ t: 'sell', date: '2026-08-01', qty: 1, pnl: 999 }] }, { type: 'mf', txns: [{ t: 'sell', date: '2026-08-01', pnl: 777 }] }];
  var r = V.taxReport(hs, '2026-27'); assert.strictEqual(r.st, 50000); assert.strictEqual(r.lt, 280000); assert.strictEqual(r.unknown, 999); assert.strictEqual(r.tax, Math.round(50000 * 0.2 + 155000 * 0.125));
  var r2 = V.taxReport([{ type: 'stock', symbol: 'D', buyDate: '2026-01-01', txns: [{ t: 'sell', date: '2026-09-01', pnl: -10000 }] }, { type: 'stock', symbol: 'E', buyDate: '2020-01-01', txns: [{ t: 'sell', date: '2026-09-01', pnl: 40000 }] }], '2026-27'); assert.strictEqual(r2.tax, 0);
  assert.deepStrictEqual(V.fyList(hs), ['2026-27']);
});
check('earningsAhead keeps results of held stocks in the window, soonest first', function () {
  var now = Date.parse('2026-12-08T00:00:00Z'), D = 86400000;
  var ev = [{ sym: 'A', type: 'results', date: now + 5 * D }, { sym: 'A', type: 'dividend', date: now + D }, { sym: 'B', type: 'results', date: now + D }, { sym: 'C', type: 'results', date: now + 2 * D }, { sym: 'A', type: 'results', date: now + 90 * D }];
  var r = V.earningsAhead(ev, { A: 1, B: 1 }, now, 30); assert.deepStrictEqual(r.map(function (e) { return e.sym; }), ['B', 'A']);
});
check('wiring: lazy group, stubs, settings rows, home slot, service worker, versions, files', function () {
  var lz = rd('js/app/lazy.js'); assert.ok(/v5: \{ deps: \["plus"\], files: \["js\/v5\.js", "js\/app\/v5\.js"\] \}/.test(lz));
  ['homeV5', 'openShWatch', 'openGoals', 'openWlNotes', 'openEarnings', 'openTaxHelper', 'openBgPicker'].forEach(function (f) { assert.ok(lz.indexOf('function ' + f + '() { return lazyCall(\'v5\'') > 0, f); assert.ok(new RegExp('  ' + f + ',').test(lz), f + ' stub'); assert.ok(new RegExp('function ' + f + '\\(').test(rd('js/app/v5.js')), f + ' impl'); });
  var st = rd('js/app/settings.js'); ['shwatch', 'goals', 'wlnotes', 'earnings', 'tax', 'bg'].forEach(function (k) { assert.ok(st.indexOf("['" + k + "',") > 0 && st.indexOf("k === '" + k + "'") > 0, k); });
  assert.ok(rd('js/app/home.js').indexOf('id="v5Slot"') > 0 && rd('js/app/home.js').indexOf('homeV5(t.rows)') > 0);
  var sw = rd('sw.js'); ['js/v5.js', 'js/app/v5.js', 'img/bg-thumb-1.webp', 'img/cover-thumb-m1.webp'].forEach(function (f) { assert.ok(sw.indexOf("'" + f + "'") > 0, f); });
  ['img/bg-bse-1.webp', 'img/bg-bse-2.webp', 'img/bg-bse-3.webp', 'img/bg-thumb-1.webp', 'img/bg-thumb-2.webp', 'img/bg-thumb-3.webp'].forEach(function (f) { assert.ok(fs.existsSync(path.join(root, f)), f); });
  ['m1', 'm2', 'm3'].forEach(function (k) { ['', '-wide'].forEach(function (w) { ['jpg', 'webp'].forEach(function (e) { assert.ok(fs.existsSync(path.join(root, 'img/cover-royal-' + k + w + '.' + e)), k + w + e); }); }); assert.ok(fs.existsSync(path.join(root, 'img/cover-thumb-' + k + '.webp'))); });
  ['v3', 'v4', 'v5'].forEach(function (k) { assert.ok(!fs.existsSync(path.join(root, 'img/cover-royal-' + k + '.jpg')), k + ' replaced'); });
  assert.ok(/fp_bg/.test(rd('index.html') + rd('js/boot-pre.js')) && /gs-mic/.test(rd('js/app/nav.js')) && /SpeechRecognition/.test(rd('js/app/nav.js')));
  assert.ok(/^(5\.01|6\.[0-9]{2,3}|7\.[0-9]{2}(\.[0-9]+)?)$/.test(JSON.parse(rd('version.json')).version)); assert.ok(/APP_VERSION = '(5\.01|6\.[0-9]{2,3}|7\.[0-9]{2}(\.[0-9]+)?)'/.test(rd('js/app.js')));
});
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
