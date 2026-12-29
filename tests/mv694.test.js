/* node tests/mv694.test.js - 6.94: the Data check screen names every problem.
 *
 * He has been chasing a holdings mismatch for two days, so this screen has to answer by name: which holding has no
 * ISIN, which one is not in the exchange list, which one has no price, which one has no quantity, which is stored
 * twice, and where the rows came from. A blank stays blank (never a zero), and nothing is repaired here.
 */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
var root = path.join(__dirname, '..');
var SRC = fs.readFileSync(path.join(root, 'js/app/research/screener.js'), 'utf8');
function grab(re) { var m = SRC.match(re); assert.ok(m, 'missing ' + re); return m[0]; }

var code = grab(/function dcBlank\(v\) \{[\s\S]*?\n\}/) + '\n' +
  grab(/function dcRowOf\(h, quotes\) \{[\s\S]*?\n\}/) + '\n' +
  grab(/function dcReport\(holdings, master, quotes\) \{[\s\S]*?\n\}/);
var C = { yahooSymbol: function (s, ex) { return String(s).toUpperCase() + '.' + (ex === 'BSE' ? 'BO' : 'NS'); } };
var window = { C: C };
var M = new Function('window', 'C', code + '; return {report: dcReport, row: dcRowOf};')(window, C);

var MASTER = { ok: true, isins: { INE040A01034: 1, INE090A01021: 1 }, syms: { HDFCBANK: 1, ICICIBANK: 1 } };
var QUOTES = { 'HDFCBANK.NS': { price: 900 }, 'ICICIBANK.NS': { price: 1700 } };

check('a holding with no ISIN is named, and its ISIN is reported blank rather than invented', function () {
  var rep = M.report([{ id: 'a', type: 'stock', symbol: 'HDFCBANK', name: 'HDFC Bank', qty: 10, invested: 7000, isin: '' }], MASTER, QUOTES);
  assert.strictEqual(rep.blankIsin.length, 1);
  assert.strictEqual(rep.blankIsin[0].name, 'HDFC Bank');
  assert.strictEqual(rep.blankIsin[0].isin, '');
});

check('a holding whose ISIN is not in the exchange list is named, with the ISIN it carries', function () {
  var rep = M.report([{ id: 'b', type: 'stock', symbol: 'VIKASWSP-BE', name: 'Vikas WSP', qty: 498, isin: 'INE000X01011' }], MASTER, {});
  assert.strictEqual(rep.notInMaster.length, 1);
  assert.strictEqual(rep.notInMaster[0].isin, 'INE000X01011');
});

check('a holding with no price keeps a blank value, and the total counts only what could be valued', function () {
  var rep = M.report([
    { id: 'a', type: 'stock', symbol: 'HDFCBANK', qty: 10, invested: 7000, isin: 'INE040A01034' },
    { id: 'c', type: 'stock', symbol: 'NOPRICE', qty: 5, invested: 500, isin: 'INE090A01021' }
  ], MASTER, QUOTES);
  assert.strictEqual(rep.noPrice.length, 1);
  assert.strictEqual(rep.noPrice[0].symbol, 'NOPRICE');
  assert.strictEqual(rep.noPrice[0].value, null, 'a missing price must be null, never 0');
  assert.strictEqual(rep.value, 9000, 'only the priced row counts');
  assert.strictEqual(rep.valued.length, 1);
});

check('a blank quantity is not a zero quantity', function () {
  var rep = M.report([{ id: 'd', type: 'stock', symbol: 'HDFCBANK', qty: '', isin: 'INE040A01034' }], MASTER, QUOTES);
  assert.strictEqual(rep.noQty.length, 1);
  assert.strictEqual(rep.noQty[0].qty, null);
});

check('two rows on the same ISIN are reported as a duplicate group', function () {
  var rep = M.report([
    { id: 'a', type: 'stock', symbol: 'HDFCBANK', qty: 10, isin: 'INE040A01034' },
    { id: 'b', type: 'stock', symbol: 'HDFCBANK', qty: 5, isin: 'INE040A01034' }
  ], MASTER, QUOTES);
  assert.strictEqual(rep.dupes.length, 1);
  assert.strictEqual(rep.dupes[0].holdings.length, 2);
});

check('the source of each row is reported, and a row with none says so instead of guessing', function () {
  var rep = M.report([
    { id: 'a', type: 'stock', symbol: 'HDFCBANK', qty: 10, isin: 'INE040A01034', src: 'Zerodha 11-12-2026.pdf' },
    { id: 'b', type: 'stock', symbol: 'ICICIBANK', qty: 1, isin: 'INE090A01021' }
  ], MASTER, QUOTES);
  assert.strictEqual(rep.sources['Zerodha 11-12-2026.pdf'], 1);
  assert.strictEqual(rep.sources['not recorded'], 1);
});

check('when the exchange list did not load, the check says so and does not claim a pass', function () {
  var rep = M.report([{ id: 'a', type: 'stock', symbol: 'HDFCBANK', qty: 1, isin: 'INE040A01034' }], { ok: false, isins: {}, syms: {} }, QUOTES);
  assert.strictEqual(rep.masterOk, false);
  assert.strictEqual(rep.notInMaster.length, 0, 'no verdict without a list');
});

check('the screen is reachable: a menu entry and a route', function () {
  var html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(/data-tab="datacheck"/.test(html), 'menu entry');
  assert.ok(/renderDataCheck/.test(fs.readFileSync(path.join(root, 'js/app/core/shell.js'), 'utf8')), 'route');
});

check('nothing on the screen repairs anything - it says what it would do and waits', function () {
  assert.ok(/Nothing on this screen changes anything/.test(SRC));
  assert.ok(/Nothing has been merged/.test(SRC));
});

console.log(fails ? '\n' + fails + ' failed' : '\nall mv694 checks passed');
process.exit(fails ? 1 : 0);
