/* node tests/mv676.test.js - 6.76: the broker's own holdings CSV, read without hand-mapping and without its arithmetic.
 * Every number here is made up: a fabricated file in the broker's layout, no real holding and no real price. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var C = require(path.join(root, 'js/core.js'));
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

// the broker's layout, quirks and all: trailing space before the comma, mixed LTP spellings, quoted thousands,
// percentages with a %, today's columns, and a Total row at the end
function brokerRows() {
  return [
    ['Name', 'Quantity', 'Avg. Price', 'LTP', 'Invested Value', 'Current Value', 'Profit/Loss', 'Profit/Loss %', 'Todays Profit/Loss', 'Todays Profit/Loss %'],
    ['ALPHAIND ', '120', '250.50', '266.65', '30060.00', '31998.00', '+1938', '6.45%', '+865', '2.80%'],
    ['BETATECH ', '40', '4693.0', '4701.5', '187720.00', '188060.00', '+340', '0.18%', '-2,650', '-1.39%'],
    ['GAMMA MOTORS LTD ', '15', '305.0', '305.0', '4575.00', '4575.00', '0', '0.00%', '0', '0.00%'],
    ['DELTA-BZ ', '75', '12.40', '11.90', '930.00', '892.50', '-37.5', '-4.03%', '-0.10', '-0.84%'],
    ['Total', '', '', '', '', '', '', '', '', '']
  ];
}
var T = C.tableAuto(brokerRows());

check('6.76: the ten columns map themselves, with no hand-mapping', function () {
  var m = T.mapping;
  assert.strictEqual(m[0], 'name');
  assert.strictEqual(m[1], 'qty');
  assert.strictEqual(m[2], 'avg', 'Avg. Price is the cost');
  assert.strictEqual(m[3], 'ltp', 'LTP is the market price');
  assert.strictEqual(m[4], 'invested');
  assert.strictEqual(m[5], 'value');
});

check('6.76: the broker Profit/Loss and both percentage columns are never imported', function () {
  var m = T.mapping;
  assert.strictEqual(m[6], '', 'Profit/Loss is ignored: the app works out its own');
  assert.strictEqual(m[7], '', 'Profit/Loss % too');
  assert.strictEqual(m[8], '', "Today's Profit/Loss too");
  assert.strictEqual(m[9], '', "and its percentage");
  T.drafts.forEach(function (d) { assert.ok(!(d.statementUnrealisedPnl > 0) && !(d.statementUnrealisedPnl < 0), 'no broker figure rides in on a row: ' + d.name); });
});

check('6.76: the cost is the average price, never the LTP', function () {
  var a = T.drafts[0];
  assert.strictEqual(a.qty, 120);
  assert.strictEqual(a.avgPrice, 250.5);
  assert.strictEqual(a.invested, 30060, 'invested comes from the file and equals qty x avg');
  assert.strictEqual(a.ltp, 266.65, 'the LTP is kept as a price, on its own');
  assert.notStrictEqual(a.avgPrice, a.ltp);
});

check('6.76: 4693.0 and 305.0 are read as numbers, and names lose their trailing space', function () {
  assert.strictEqual(T.drafts[1].avgPrice, 4693);
  assert.strictEqual(T.drafts[1].ltp, 4701.5);
  assert.strictEqual(T.drafts[2].avgPrice, 305);
  assert.strictEqual(T.drafts[0].name, 'ALPHAIND', 'no trailing space');
  assert.strictEqual(T.drafts[2].name, 'GAMMA MOTORS', 'and the Ltd. tail is cleaned, as before');
});

check('6.76: the Total row never becomes a holding', function () {
  assert.strictEqual(T.drafts.length, 4, 'four rows in, four holdings out');
  assert.ok(!T.drafts.some(function (d) { return /^total/i.test(String(d.name || '')); }));
});

check('6.76: a BSE series suffix is stripped, so -BZ and -BE still resolve by their real symbol', function () {
  var d = T.drafts[3];
  assert.strictEqual(d.name, 'DELTA');
  assert.strictEqual(d.symbol, 'DELTA', 'the -BZ suffix is not part of the symbol');
  assert.strictEqual(d.exchange, 'NSE');
});

// ---------------- stocks and funds in the same file ----------------
function mixed() {
  return C.tableAuto([
    ['Name', 'Quantity', 'Avg. Price', 'LTP', 'Invested Value', 'Current Value', 'Profit/Loss', 'Profit/Loss %', 'Todays Profit/Loss', 'Todays Profit/Loss %'],
    ['ALPHAIND ', '10', '100.00', '110.00', '1000.00', '1100.00', '+100', '10%', '+5', '0.5%'],
    ['Axis Bluechip Fund - Direct Growth', '1250.500', '48.20', '52.10', '60274.10', '65151.05', '+4876.95', '8.09%', '+120', '0.18%'],
    ['Quant Small Cap', '100', '150.20', '170.10', '15020.00', '17010.00', '1990', '13.25%', '+50', '0.29%'],
    ['SBI Contra', '200', '320.00', '350.00', '64000.00', '70000.00', '6000', '9.38%', '+80', '0.11%'],
    ['NIFTYBEES', '50', '250.00', '265.00', '12500.00', '13250.00', '750', '6%', '+10', '0.1%'],
    ['Total', '', '', '', '', '', '', '', '', '']
  ]);
}
var M = mixed();

check('6.76: a fund is told from a share by the file itself, not by him choosing a mode', function () {
  assert.strictEqual(M.drafts[0].type, 'stock', 'a plain name is a share');
  assert.strictEqual(M.drafts[1].type, 'mf', 'the word Fund');
  assert.strictEqual(M.drafts[2].type, 'mf', 'no "fund" word at all, but a cap style: Quant Small Cap');
  assert.strictEqual(M.drafts[3].type, 'mf', 'and SBI Contra');
  assert.strictEqual(M.drafts[4].type, 'stock', 'an ETF is an exchange-traded share, as before');
});

check('6.76: a fund keeps units and NAV, a share keeps quantity and price', function () {
  var f = M.drafts[1];
  assert.strictEqual(f.qty, 1250.5, 'units, to three decimals');
  assert.strictEqual(f.avgPrice, 48.2, 'NAV paid');
  assert.strictEqual(f.ltp, 52.1, 'NAV today');
  assert.strictEqual(f.symbol, '', 'a fund name is not turned into a ticker');
});

check('6.76: a row the app cannot price still imports, at cost, and says so', function () {
  // a share whose symbol no public source knows: no price, no zero, no invented ticker
  var h = { id: 'z1', type: 'stock', memberId: 'm1', symbol: 'VIMIVEDLAB', exchange: 'NSE', name: 'VIMIVEDLAB', qty: 75, avgPrice: 12.4, invested: 930 };
  var r = C.holdingRow(h, { members: [{ id: 'm1', name: 'T' }], quotes: {}, navs: {} });
  assert.strictEqual(r.value, 930, 'valued at cost, not at zero');
  assert.strictEqual(r.m.priceSource, 'cost', 'and it says the price is the cost');
  assert.strictEqual(r.pnl, 0, 'so no invented profit');
});

check('6.76: the preview offers a Type on every row, so nothing is silently a share', function () {
  var imp = rd('js/app/system/import.js');
  assert.ok(/<td data-label="Type"><select data-k="type">/.test(imp), 'a Stock / MF / FD control on each row');
  assert.ok(/not found online/.test(imp), 'and a plain warning on a row that does not resolve');
});

check('6.76: the importer no longer offers a bare Profit/Loss column as a field to map', function () {
  var core = rd('js/core.js');
  assert.ok(!/'p&l', 'pnl'/.test(core), 'the bare aliases are gone from the statement P&L');
  assert.ok(/statementUnrealisedPnl: \['unrealised pnl'/.test(core), 'only a column that names itself unrealised is kept');
});

process.exit(fails ? 1 : 0);
