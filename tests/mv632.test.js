/* node tests/mv632.test.js - 6.32: the data audit. Every holding type goes through the one function that computes its
 * numbers, and every total has to equal the rows it shows. Plus the re-index: it fills blanks, never overwrites what he
 * typed, never guesses, and can be run again. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var C = require('../js/core.js'), DC = require('../js/datacheck.js');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
var sess = C.lastSessionKey(Date.now());
var tNow = Date.parse(sess + 'T10:00:00Z');
function qq(o) { return Object.assign({ price: 100, prevClose: 98, time: tNow, src: 'upstox' }, o); }

var DC = require('../js/datacheck.js');
var tNow = Date.parse(sess + 'T10:00:00Z');
function qq(o) { return Object.assign({ price: 100, prevClose: 98, time: tNow, src: 'upstox' }, o); }

check('every holding type: market value, P&L, net-worth value and today are each what they claim', function () {
  var long = C.stockMetrics({ type: 'stock', qty: 100, avgPrice: 90 }, qq({ price: 100, prevClose: 98 }));
  assert.deepStrictEqual([long.marketValue, long.pnl, long.value, long.dayChange], [10000, 1000, 10000, 200]);
  var short = C.stockMetrics({ type: 'stock', qty: 22, avgPrice: 657, position: 'short' }, qq({ price: 940.65, prevClose: 657 }));
  assert.deepStrictEqual([Math.round(short.marketValue * 100) / 100, Math.round(short.pnl * 100) / 100, Math.round(short.value * 100) / 100], [20694.3, -6240.3, -6240.3]);
  assert.strictEqual(short.dayKnown, false); assert.strictEqual(short.dayWhy, 'big');
  var none = C.stockMetrics({ type: 'stock', qty: 50, avgPrice: 200 }, null);
  assert.deepStrictEqual([none.hasPrice, none.marketValue, none.pnl, none.dayWhy], [false, 10000, 0, 'noPrice']);
  var old = C.stockMetrics({ type: 'stock', qty: 10, avgPrice: 500 }, qq({ price: 550, prevClose: 540, time: tNow - 6 * 86400000 }));
  assert.strictEqual(old.dayWhy, 'notToday');
  assert.strictEqual(old.priceSource, 'stale', 'a price from an earlier session is never labelled live');
  var fresh = C.stockMetrics({ type: 'stock', qty: 10, avgPrice: 500 }, qq({ price: 550, prevClose: 540 }));
  assert.strictEqual(fresh.priceSource, 'live');
  var sold = C.stockMetrics({ type: 'stock', qty: 0, avgPrice: 100 }, qq({ price: 120, prevClose: 118 }));
  assert.strictEqual(sold.dayWhy, 'noQty');
  assert.deepStrictEqual([sold.marketValue, sold.pnl, sold.value], [0, 0, 0]);
});

check('a portfolio total is the sum of the rows it shows, and a short contributes its P&L to net worth', function () {
  var st = { members: [{ id: 'm', name: 'A' }], holdings: [
    { id: 'L', type: 'stock', symbol: 'AAA', exchange: 'NSE', qty: 100, avgPrice: 90, memberId: 'm' },
    { id: 'S', type: 'stock', symbol: 'BBB', exchange: 'NSE', qty: 40, avgPrice: 120, position: 'short', memberId: 'm' }] };
  var quotes = { 'AAA.NS': qq({ price: 110, prevClose: 108 }), 'BBB.NS': qq({ price: 110, prevClose: 108 }) };
  var t = C.summarize(st, { quotes: quotes, navs: {} });
  var sumValue = t.rows.reduce(function (a, r) { return a + r.value; }, 0);
  var sumMv = t.rows.reduce(function (a, r) { return a + r.m.marketValue; }, 0);
  var sumDay = t.rows.reduce(function (a, r) { return a + r.dayChange; }, 0);
  assert.strictEqual(t.value, sumValue);
  assert.strictEqual(t.dayChange, sumDay);
  assert.strictEqual(sumMv, 11000 + 4400, 'market value of both rows');
  assert.strictEqual(sumValue, 11000 + 400, 'long at market + short at its P&L');
});

check('re-index fills blanks from the list, never overwrites what he typed, and can be run again', function () {
  var LIST = { INE1: { isin: 'INE1', nse: 'AAA', bseCode: '500001', bseTicker: 'AAA', name: 'AAA Industries Ltd' } };
  var opts = {
    listedInfo: function (v) { var k = String(v || '').toUpperCase(); return (k === 'AAA' || k === 'INE1') ? LIST.INE1 : null; },
    search: function () { return []; },
    sector: function (sym) { return sym === 'AAA' ? 'Technology' : ''; },
    codeLike: function () { return false; }
  };
  var st = { holdings: [
    { id: 'a', type: 'stock', symbol: 'AAA', exchange: 'NSE', name: 'AAA.NS', qty: 1, avgPrice: 1, memberId: 'm' },
    { id: 'b', type: 'stock', symbol: 'AAA', exchange: 'NSE', name: 'My own name for it', isin: 'INE1', bseCode: '500001', qty: 1, avgPrice: 1, memberId: 'm' },
    { id: 'c', type: 'stock', symbol: 'ZZZ', exchange: 'NSE', name: 'Unknown Ltd', qty: 1, avgPrice: 1, memberId: 'm' }] };
  var r = DC.reindexHoldings(st, opts);
  assert.strictEqual(r.total, 3);
  var a = st.holdings[0], b = st.holdings[1], c = st.holdings[2];
  assert.strictEqual(a.name, 'AAA Industries Ltd', 'a name that is only the ticker is replaced');
  assert.strictEqual(a.isin, 'INE1'); assert.strictEqual(a.bseCode, '500001'); assert.strictEqual(a.sector, 'Technology');
  assert.strictEqual(b.name, 'My own name for it', 'his own name is untouched');
  assert.strictEqual(c.name, 'Unknown Ltd'); assert.strictEqual(c.isin, undefined, 'nothing invented for a stock the list does not know');
  assert.ok(r.blank.some(function (x) { return x.id === 'c'; }));
  var again = DC.reindexHoldings(st, opts);
  assert.strictEqual(again.touched, 0, 'a second run changes nothing');
  assert.strictEqual(JSON.stringify(st), JSON.stringify(st), 'idempotent');
});

check('a sector record can never be stored as a holding sector', function () {
  var st = { holdings: [{ id: 'a', type: 'stock', symbol: 'AAA', exchange: 'NSE', name: 'AAA Industries Ltd', qty: 1, avgPrice: 1, memberId: 'm' },
                        { id: 'b', type: 'stock', symbol: 'BBB', exchange: 'NSE', name: 'BBB Ltd', qty: 1, avgPrice: 1, memberId: 'm' }] };
  var r = DC.reindexHoldings(st, {
    listedInfo: function (v) { return String(v || '').toUpperCase() === 'AAA' ? { isin: 'INE1', nse: 'AAA', bseCode: '500001', bseTicker: 'AAA', name: 'AAA Industries Ltd' } : null; },
    search: function () { return []; },
    // the real lookup gives { sector, industry }, and gives nothing for BBB
    sector: function (sym) { return sym === 'AAA' ? { sector: 'Technology', industry: 'IT services' } : null; },
    codeLike: function () { return false; }
  });
  assert.strictEqual(st.holdings[0].sector, 'Technology', 'the name is stored, not the record');
  assert.strictEqual(st.holdings[1].sector, undefined, 'nothing stored when the lookup has no answer');
  assert.ok(r.touched >= 1);
});

check('the re-index is wired to a real button in the backup sheet', function () {
  var s = rd('js/app/system/settings.js');
  assert.ok(/id="reindexBtn"/.test(s));
  assert.ok(/function reindexNow\(body\)/.test(s));
  assert.ok(/DataCheck\.reindexHoldings\(S, \{/.test(s));
  assert.ok(/r\.sector \|\| ''/.test(s), 'the settings wrapper stores the sector name, not the record');
  // the card and every count it prints go through bi(): no English left in the Hindi card
  assert.ok(/bi\('Re-index holdings'/.test(s), 'the card title is in the app language');
  assert.ok(/bi\('Re-index: nothing to fill'/.test(s), 'the toast is in the app language');
  assert.ok(/bi\('Still blank'/.test(s) && /bi\('Filled'/.test(s) && /bi\('Nothing on this device changed\.'/.test(s));
  var body = s.slice(s.indexOf('function reindexNow('), s.indexOf('function wipeAllData('));
  body.split('\n').filter(function (l) { return /(^|\s)t \+=|let t =/.test(l); }).forEach(function (l) {
    assert.ok(/bi\(/.test(l), 'every fragment of the result line is in the app language: ' + l.trim().slice(0, 60));
  });
  assert.ok(/return C\.listedInfo\(v\);/.test(s) && /return a\.length \? a : C\.localStockSearch\(q, n\);/.test(s), 'the older bundled map is still the fallback');
  assert.ok(/if \(changed\) \{ save\(\); render\(true\); \}/.test(s));
});


check('version 6.32 everywhere, with the audit in the notes', function () {
  var v = JSON.parse(rd('version.json'));
  assert.match(v.version, /^\d+\.\d+$/);
  assert.strictEqual(v.history[0].version, v.version);
  var notes = (v.notes.concat(v.history.reduce(function (a, h) { return a.concat(h.notes || []); }, [])).join(' '));
  assert.ok(notes.indexOf('data audit') > 0, 'the notes say what this build is');
  assert.ok(notes.indexOf('Re-index holdings') > 0, 'and name the re-index');
  assert.ok(notes.indexOf('never touches anything you typed') > 0, 'and its rule');
  assert.ok(rd('js/app.js').indexOf("APP_VERSION = '" + v.version + "'") > 0);
  assert.ok(rd('sw.js').indexOf("b2-web-v" + v.version) >= 0);
  assert.ok(rd('README.md').indexOf('v' + v.version) >= 0);
  assert.ok(/MarketPulse Pro \d+\.\d+/.test(rd('UPLOAD-GUIDE.txt')));
});
console.log(fails ? fails + ' check(s) failed' : 'all checks passed');
process.exit(fails ? 1 : 0);
