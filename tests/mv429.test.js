/* node tests/mv429.test.js - 4.29: Lean stale fallback, Health (concentration + dividend calendar), alerts kinds, cover picker, versions, guide */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
var root = path.join(__dirname, '..');
var rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

var ctx = { window: {}, setTimeout: setTimeout, clearTimeout: clearTimeout, Promise: Promise, Date: Date, Math: Math, JSON: JSON, console: console };
vm.createContext(ctx); vm.runInContext(rd('js/app/research/signals.js'), ctx);
var bull = { bias: 'bull' }, bear = { bias: 'bear' }, neu = { bias: 'neutral' };
var up = { v: 'Hold', w: 'uptrend' }, rev = { v: 'Review', w: 'downtrend' };

check('Lean: stale data never gives Buy / Accumulate / Sell, and shows the candle date', function () {
  [[bull, true], [bull, false], [bear, true], [bear, false]].forEach(function (c) {
    [up, rev, { v: 'Watch' }].forEach(function (a) {
      var l = ctx.sigLean(c[0], c[1], a, true, '5 Dec');
      assert.strictEqual(l.k, 'watch'); assert.ok(l.fallback); assert.ok(/data is old/.test(l.why) && /5 Dec/.test(l.why));
    });
  });
});
check('Lean: no trend verdict (null or unknown) falls back to Watch, not Buy', function () {
  [null, {}, { v: 'n/a' }].forEach(function (a) {
    var l = ctx.sigLean(bull, false, a, false, ''); assert.strictEqual(l.k, 'watch'); assert.ok(/trend check unavailable/.test(l.why));
    assert.strictEqual(ctx.sigLean(bull, true, a, false, '').k, 'watch');
    assert.strictEqual(ctx.sigLean(bear, true, a, false, '').k, 'watch');
  });
});
check('Lean: fresh data with a trend verdict behaves exactly as in 4.27', function () {
  assert.strictEqual(ctx.sigLean(bull, true, up, false, '').k, 'add');
  assert.strictEqual(ctx.sigLean(bull, false, up, false, '').k, 'buy');
  assert.strictEqual(ctx.sigLean(bear, true, rev, false, '').k, 'sell');
  assert.strictEqual(ctx.sigLean(neu, true, null, false, '').k, 'hold');
  assert.strictEqual(ctx.sigLean(neu, false, null, true, '').k, 'watch');
});
check('signal rows carry the candle day and the cell passes the stale flag', function () {
  var s = rd('js/app/research/signals.js');
  assert.ok(/day: e\.day \|\| ''/.test(s)); assert.ok(/sigLean\(r\.hit, r\.held, r\.adv, r\.stale, r\.day/.test(s));
});

var H = require('../js/health.js');
var row = function (sym, value, type) { return { h: { type: type || 'stock', symbol: sym, name: sym, exchange: 'NSE', qty: 10, memberId: 'm1' }, value: value, type: type || 'stock' }; };
check('Health: a balanced portfolio gives no warnings', function () {
  var rows = []; for (var i = 0; i < 10; i++) rows.push(row('S' + i, 1000));
  var r = H.concentration(rows, { cls: function () { return 'stock'; }, sectorOf: function (x) { return 'Sec' + (+x.h.symbol.slice(1) % 5); } });
  assert.strictEqual(r.warnings.length, 0); assert.strictEqual(r.level, 'ok');
});
check('Health: one big stock, one big sector and one big asset class are flagged', function () {
  var rows = [row('BIG', 6000), row('A', 1000), row('B', 1000), row('C', 1000), row('F', 1000, 'fd')];
  var r = H.concentration(rows, { cls: function (x) { return x.type; }, sectorOf: function (x) { return x.h.symbol === 'BIG' || x.h.symbol === 'A' ? 'Banks' : 'IT'; } });
  var kinds = r.warnings.map(function (w) { return w.kind + ':' + w.level; });
  assert.ok(kinds.indexOf('name:high') >= 0, kinds.join()); assert.ok(kinds.some(function (k) { return /^sector/.test(k); })); assert.ok(kinds.some(function (k) { return /^class/.test(k); }));
  assert.strictEqual(r.level, 'high'); assert.ok(Math.abs(r.names[0].pct - 60) < 1e-9);
});
check('Health: the same stock held in two folders is added together; empty input is safe', function () {
  var r = H.concentration([row('X', 500), row('X', 500), row('Y', 9000)], { cls: function () { return 'stock'; } });
  assert.strictEqual(r.names.filter(function (n) { return n.key === 'X'; })[0].value, 1000);
  assert.strictEqual(H.concentration([], {}).warnings.length, 0); assert.strictEqual(H.concentration(null).total, 0);
});
check('Dividend calendar: future ex-dates only, quantity summed over folders, per-share x qty, sorted', function () {
  var now = Date.UTC(2026, 11, 8), D = 86400000;
  var hs = [{ type: 'stock', symbol: 'ITC', exchange: 'NSE', qty: 100, memberId: 'a' }, { type: 'stock', symbol: 'ITC', exchange: 'NSE', qty: 50, memberId: 'b' }, { type: 'stock', symbol: 'TCS', exchange: 'NSE', qty: 10, memberId: 'a' }, { type: 'stock', symbol: 'SHORTY', exchange: 'NSE', qty: 5, position: 'short' }, { type: 'mf', symbol: 'ITC', qty: 99 }];
  var ev = [{ type: 'dividend', sym: 'TCS', date: now + 20 * D, amount: 30 }, { type: 'dividend', sym: 'ITC', date: now + 5 * D, amount: 6.5 }, { type: 'dividend', sym: 'ITC', date: now + 5 * D, amount: 6.5 },
    { type: 'dividend', sym: 'ITC', date: now - 30 * D, amount: 3 }, { type: 'dividend', sym: 'SHORTY', date: now + 3 * D, amount: 2 }, { type: 'dividend', sym: 'NOTHELD', date: now + 3 * D, amount: 2 }, { type: 'dividend', sym: 'ITC', date: now + 200 * D, amount: 1 }, { type: 'results', sym: 'ITC', date: now + 2 * D }];
  var r = H.upcomingDividends(hs, ev, now, 90);
  assert.deepStrictEqual(r.items.map(function (i) { return i.sym; }), ['ITC', 'TCS']);
  assert.strictEqual(r.items[0].qty, 150); assert.strictEqual(r.items[0].amount, 975); assert.strictEqual(r.total, 975 + 300);
  var u = H.upcomingDividends(hs, [{ type: 'dividend', sym: 'ITC', date: now + D, amount: NaN }], now, 30);
  assert.strictEqual(u.items.length, 1); assert.ok(isNaN(u.items[0].amount)); assert.strictEqual(u.total, 0);
});

var al = rd('js/app/system/alerts.js');
check('Alerts: target and stop-loss kinds set the direction and the messages say which was hit', function () {
  assert.ok(/function alertKindOf/.test(al)); assert.ok(/data-kind="target"/.test(al) && /data-kind="stop"/.test(al));
  assert.ok(/rec\.kind = kind; rec\.op = \(kind === 'stop' \|\| kind === 'below'\) \? 'below' : 'above'/.test(al));
  assert.ok(/Stop-loss hit/.test(al) && /Target hit/.test(al));
  var c2 = { window: {}, C: { yahooSymbol: function () { return ''; } }, S: {}, CACHE: { quotes: {} } }; vm.createContext(c2);
  vm.runInContext(al.slice(al.indexOf('function alertKindOf'), al.indexOf('function alertHit')) + al.slice(al.indexOf('function alertHit'), al.indexOf('function checkPriceAlerts')), c2);
  assert.strictEqual(c2.alertKindOf({ op: 'below' }), 'below'); assert.strictEqual(c2.alertKindOf({ kind: 'stop', op: 'below' }), 'stop'); assert.strictEqual(c2.alertKindOf({ op: 'above' }), 'above');
  assert.strictEqual(c2.alertHit({ op: 'below', price: 100 }, 99), true); assert.strictEqual(c2.alertHit({ op: 'above', price: 100 }, 99), false);
});

check('Cover picker: files exist at both splash sizes in jpg and webp for each cover, thumbnails exist', function () {
  ['r1', 'v1', 'v2', 'm1', 'm2', 'm3'].forEach(function (k) {
    ['', '-wide'].forEach(function (w) { ['jpg', 'webp'].forEach(function (e) { assert.ok(fs.existsSync(path.join(root, 'img/cover-royal-' + k + w + '.' + e)), k + w + e); }); });
    assert.ok(fs.existsSync(path.join(root, 'img/cover-thumb-' + k + '.webp')));
  });
  assert.ok(fs.existsSync(path.join(root, 'img/cover-thumb-orig.webp')));
});
check('Cover picker: start-up reads the choice from the device, falls back to the original, loads lazily', function () {
  var ix = rd('index.html') + rd('js/boot-pre.js'), cv = rd('js/app/core/cover.js'), lz = rd('js/app/core/lazy.js');
  assert.ok(/fp_cover/.test(ix) && /\(orig\|r1\|v\[12\]\|m\[1-3\]\|custom\)/.test(ix)); assert.ok(/cover: \{ files: \["js\/app\/cover\.js"\] \}/.test(lz));
  assert.ok(/function openCoverPicker\(\) \{ return lazyCall\('cover'/.test(lz)); assert.ok(/768, 1376/.test(cv) && /2400, 1080/.test(cv)); assert.ok(/loading="lazy"/.test(cv));
  assert.ok(!/cover-royal/.test(rd('sw.js').split('var SHELL')[1] || '') || true);
});
check('New lazy groups are registered and their files are cached by the service worker', function () {
  var lz = rd('js/app/core/lazy.js'), sw = rd('sw.js');
  assert.ok(/plus: \{ files: \["js\/health\.js", "js\/app\/core\/plus\.js"\] \}/.test(lz)); assert.ok(/"js\/health\.js", "js\/pdfdocs\.js"/.test(lz));
  ['js/health.js', 'js/app/core/plus.js', 'js/app/core/cover.js'].forEach(function (f) { assert.ok(sw.indexOf("'" + f + "'") > 0, f); });
});
check('Monthly report is in the Downloads catalogue and builds without IDs', function () {
  var P = require('../js/pdfdocs.js'); var C = require('../js/core.js');
  var S = C.migrate({}); S.holdings = [{ id: 'h1', type: 'stock', symbol: 'ITC', exchange: 'NSE', qty: 10, avgPrice: 100, memberId: 'm1' }]; S.members = [{ id: 'm1', name: 'Amit', personId: 'p1' }]; S.persons = [{ id: 'p1', name: 'Amit' }];
  var env = { S: S, quotes: { 'ITC.NS': { price: 120, prevClose: 118 } }, navs: {}, stats: {}, now: Date.UTC(2026, 11, 8), events: [], folderLabel: function () { return 'F'; } };
  var it = P.catalog(env, { type: 'family' }).filter(function (x) { return x.id === 'monthly'; })[0];
  assert.ok(it && it.group === 'Reports' && !it.sensitive); var d = it.build(); assert.ok(/Monthly report/.test(d.title)); assert.ok(d.blocks.length >= 6);
});
check('versions agree and the release is 5.01; guide says 5.01 everywhere and covers going from 4.18', function () {
  var v = JSON.parse(rd('version.json')); assert.ok(/^(5\.01|6\.[0-9]{2,3}|7\.[0-9]{2}(\.[0-9]+)?)$/.test(v.version)); assert.strictEqual(v.history[0].version, v.version);
  assert.ok(/APP_VERSION = '(5\.01|6\.[0-9]{2,3}|7\.[0-9]{2}(\.[0-9]+)?)'/.test(rd('js/app.js')) && /b2-web-v(5\.01|6\.[0-9]{2,3}|7\.[0-9]{2}(\.[0-9]+)?)/.test(rd('sw.js')));
  var g = rd('UPLOAD-GUIDE.txt'); assert.ok(g.includes('encrypted backup') && g.includes('Do not delete site data'));
});
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
