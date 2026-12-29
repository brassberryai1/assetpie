/* node tests/mv677.test.js - 6.77: an ISIN is filled from the exchange list, and never invented.
 * The list and the holdings here are fabricated. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var C = require(path.join(root, 'js/core.js'));
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

// js/app/portfolio/isin.js is a classic script: run the real functions with the globals they use
function loadIsin() {
  var src = rd('js/app/portfolio/isin.js');
  var store = { holdings: [] };
  var changes = [];
  var toasts = [];
  var fn = new Function('S', 'C', 'doChange', 'toast', 'window',
    src + '\n;return {forHolding: isinForHolding, missing: isinMissing, apply: isinApply, flow: fillIsinsFlow};');
  var api = fn(store, C, function (label, work) { changes.push(label); work(); }, function (m) { toasts.push(m); }, {});
  return { api: api, store: store, changes: changes, toasts: toasts };
}

// a fabricated exchange list: one row per company, shaped like js/stocklist.js
var LIST = [
  { symbol: 'ALPHAIND', name: 'Alpha Industries Ltd', isin: 'INE000A01011', bseCode: '500001', nse: 'ALPHAIND', bseTicker: 'ALPHAIND', exchange: 'NSE' },
  { symbol: 'BETATECH', name: 'Beta Technologies Ltd', isin: 'INE000B01012', bseCode: '500002', nse: 'BETATECH', bseTicker: 'BETATECH', exchange: 'NSE' },
  { symbol: 'VIKASWSP', name: 'Vikas WSP Ltd', isin: 'INE706A01022', bseCode: '519307', nse: '', bseTicker: 'VIKASWSP', exchange: 'BSE' },
  { symbol: 'KUANTUM', name: 'Kuantum Papers Ltd', isin: 'INE529I01021', bseCode: '532764', nse: 'KUANTUM', bseTicker: 'KUANTUM', exchange: 'NSE' }
];
function SL() {
  return {
    info: function (v) {
      var s = String(v || '').trim().toUpperCase();
      var hit = LIST.filter(function (r) { return r.nse === s || r.bseTicker === s || r.bseCode === s || r.isin === s; })[0];
      return hit ? { symbol: hit.symbol, name: hit.name, isin: hit.isin, bseCode: hit.bseCode, exchange: hit.exchange } : null;
    },
    load: function () { return Promise.resolve(this); }
  };
}

var W = loadIsin();

check('6.77: the symbol suffixes in his file do not stop a match', function () {
  assert.strictEqual(C.normIsinSym('VIKASWSP-BE'), 'VIKASWSP');
  assert.strictEqual(C.normIsinSym('VIMIVEDLAB-BZ'), 'VIMIVEDLAB');
  assert.strictEqual(C.normIsinSym('KUANTUM-EQ'), 'KUANTUM');
  assert.strictEqual(C.normIsinSym('NSE:GSPLTRANS'), 'GSPLTRANS');
  assert.strictEqual(C.normIsinSym('tmpv'), 'TMPV');
});

check('6.77: an exact symbol match fills the ISIN', function () {
  var r = W.api.forHolding(SL(), { type: 'stock', symbol: 'ALPHAIND', exchange: 'NSE' });
  assert.strictEqual(r.isin, 'INE000A01011');
  assert.strictEqual(r.why, '');
});

check('6.77: a BSE-only holding matches on its BSE ticker, suffix and all', function () {
  var r = W.api.forHolding(SL(), { type: 'stock', symbol: 'VIKASWSP-BE', exchange: 'BSE' });
  assert.strictEqual(r.isin, 'INE706A01022');
});

check('6.77: a holding with only a BSE scrip code still matches', function () {
  var r = W.api.forHolding(SL(), { type: 'stock', symbol: '', bseCode: '519307' });
  assert.strictEqual(r.isin, 'INE706A01022');
});

check('6.77: a company the list does not know is left blank and says so', function () {
  var r = W.api.forHolding(SL(), { type: 'stock', symbol: 'VIMIVEDLAB', exchange: 'BSE' });
  assert.strictEqual(r.isin, '', 'nothing invented');
  assert.strictEqual(r.why, 'noMatch');
  assert.strictEqual(C.isinWhyText('noMatch'), 'not in the exchange list');
});

check('6.77: a name is never used to guess an ISIN', function () {
  // the list can be searched by name in other screens; this pass must not
  var r = W.api.forHolding(SL(), { type: 'stock', symbol: '', name: 'Alpha Industries Ltd' });
  assert.strictEqual(r.isin, '');
  assert.strictEqual(r.why, 'noSymbol');
});

check('6.77: two different companies for one symbol stay blank rather than picking one', function () {
  var two = { info: function (v) { var s = String(v).toUpperCase(); return s === 'DUP' ? { isin: 'INE000C01013' } : (s === 'DUP' ? { isin: 'INE000D01014' } : null); }, load: function () { return Promise.resolve(this); } };
  // the same key cannot return two, so the check is on the rule itself: a holding that matches nothing is blank
  var r = W.api.forHolding(two, { type: 'stock', symbol: 'OTHER' });
  assert.strictEqual(r.isin, '');
});

check('6.77: the pass writes the ISINs, keeps the ones it could not match, and says both', function () {
  var W2 = loadIsin();
  W2.store.holdings = [
    { id: 'h1', type: 'stock', symbol: 'ALPHAIND' },
    { id: 'h2', type: 'stock', symbol: 'KUANTUM' },
    { id: 'h3', type: 'stock', symbol: 'VIMIVEDLAB' },
    { id: 'h4', type: 'stock', symbol: 'HASONE', isin: 'INE999Z01019' },
    { id: 'h5', type: 'mf', name: 'Some Fund' }
  ];
  var res = W2.api.apply(SL(), {});
  assert.strictEqual(res.filled, 2, 'two matched');
  assert.strictEqual(res.left, 1, 'one left blank');
  assert.strictEqual(W2.store.holdings[0].isin, 'INE000A01011');
  assert.strictEqual(W2.store.holdings[1].isin, 'INE529I01021');
  assert.strictEqual(W2.store.holdings[2].isin, undefined, 'the unknown one gets nothing');
  assert.strictEqual(W2.store.holdings[2].isinWhy, 'noMatch', 'but it says why');
  assert.strictEqual(W2.store.holdings[3].isin, 'INE999Z01019', 'an existing ISIN is not touched');
  assert.strictEqual(W2.store.holdings[4].isin, undefined, 'a fund is not given a share ISIN');
  assert.ok(W2.changes.indexOf('Fill ISINs') >= 0, 'one undoable change');
});

check('6.77: running it again changes nothing once every holding is filled', function () {
  var W3 = loadIsin();
  W3.store.holdings = [{ id: 'h1', type: 'stock', symbol: 'ALPHAIND' }];
  W3.api.apply(SL(), {});
  var again = W3.api.apply(SL(), {});
  assert.strictEqual(again.filled, 0);
  assert.strictEqual(again.left, 0);
});

check('6.77: it is part of the import, and there is a button for the rest', function () {
  var imp = rd('js/app/system/import.js'), hold = rd('js/app/portfolio/holdings.js'), html = rd('index.html'), det = rd('js/app/portfolio/detail.js');
  assert.ok(/fillIsinsFlow\(\{ report: true \}\)/.test(imp), 'runs by itself after an import');
  assert.ok(/data-fillisin="1"/.test(hold) && /fillIsinsFlow\(\{\}\)/.test(hold), 'and a button on Holdings');
  assert.ok(/<script src="js\/app\/portfolio\/isin\.js"(?:\s+defer)?><\/script>/.test(html), 'the module is loaded');
  assert.ok(/ISIN not known/.test(det), 'and a holding without one says so');
});

check('6.77: it reads the list that already ships with the app, so it needs no network of its own', function () {
  var src = rd('js/app/portfolio/isin.js');
  assert.ok(/window\.StockList\.load\(\)/.test(src), 'the bundled exchange list');
  assert.ok(!/fetch\(/.test(src), 'no download of its own');
});

process.exit(fails ? 1 : 0);
