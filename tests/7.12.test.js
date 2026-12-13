// 7.12: Sort for the Home breakdown sheets (js/sort-7-12.js) - comparator, window-following labels, missing values
'use strict';
const assert = require('assert');
const SS = require('../js/sort-7-12.js');

// demo rows only (no real holdings)
const win = { A: { pct: 12, amt: 1200 }, B: { pct: -4, amt: -800 }, C: { pct: NaN, amt: NaN }, D: { pct: 30, amt: 300 } };
const ctx = { win: r => win[r.name] || null };
const rows = [
  { name: 'B', type: 'stock', cls: 'stock', value: 5000, invested: 4000, pnl: 1000, pnlPct: 25, dayChange: -50, dayChangePct: -1, h: { avgPrice: 40, qty: 100 }, m: { price: 50 } },
  { name: 'A', type: 'stock', cls: 'stock', value: 9000, invested: 10000, pnl: -1000, pnlPct: -10, dayChange: 90, dayChangePct: 1, h: { avgPrice: 100, qty: 100 }, m: { price: 90 } },
  { name: 'C', type: 'stock', cls: 'stock', value: 1000, invested: 500, pnl: 500, pnlPct: 100, dayChange: 0, dayChangePct: 0, h: { qty: 10 }, m: { price: NaN } },
  { name: 'D', type: 'stock', cls: 'stock', value: 1000, invested: 800, pnl: 200, pnlPct: 25, dayChange: 10, dayChangePct: 2, h: { avgPrice: 80, qty: 10 }, m: { price: 100 } }
];
const names = l => l.map(r => r.name).join('');

// labels follow the Return Window
assert.strictEqual(SS.label('winPct', '1 Year'), 'Return in 1 Year (%)');
assert.strictEqual(SS.label('winAmt', '1 Year'), 'Return in 1 Year (\u20B9)');
assert.strictEqual(SS.label('winPct', '3 Months'), 'Return in 3 Months (%)');
assert.strictEqual(SS.label('winAmt', '1 Day'), 'Return in 1 Day (\u20B9)');
assert.strictEqual(SS.label('winPct', 'All time'), 'Return, all time (%)');
assert.strictEqual(SS.label('winPct', '1M \u2013 1Y'), 'Return 1M \u2013 1Y (%)');
assert.strictEqual(SS.label('value', '1 Year'), 'Market value');
assert.strictEqual(SS.summary('winPct', 'desc', '1 Year'), 'Sorted: Return 1 Year %, high to low');
assert.strictEqual(SS.summary('winAmt', 'asc', '6 Months'), 'Sorted: Return 6 Months \u20B9, low to high');
assert.strictEqual(SS.summary('name', 'asc', '1 Year'), 'Sorted: Name, A to Z');
assert.strictEqual(SS.summary('winPct', 'desc', 'All time'), 'Sorted: Return all time %, high to low');
assert.deepStrictEqual(SS.dirLabels('name').map(x => x.l), ['A to Z', 'Z to A']);
assert.deepStrictEqual(SS.dirLabels('pnl').map(x => x.l), ['High to Low', 'Low to High']);

// comparator
assert.strictEqual(names(SS.sortRows(rows, 'name', 'asc', ctx)), 'ABCD');
assert.strictEqual(names(SS.sortRows(rows, 'name', 'desc', ctx)), 'DCBA');
assert.strictEqual(names(SS.sortRows(rows, 'winPct', 'desc', ctx)), 'DABC');   // C has no history -> last
assert.strictEqual(names(SS.sortRows(rows, 'winPct', 'asc', ctx)), 'BADC');    // still last when ascending
assert.strictEqual(names(SS.sortRows(rows, 'winAmt', 'desc', ctx)), 'ADBC');
assert.strictEqual(names(SS.sortRows(rows, 'value', 'desc', ctx)), 'ABCD');    // tie C/D keeps list order
assert.strictEqual(names(SS.sortRows(rows, 'ltp', 'desc', ctx)), 'DABC');      // C has no price -> last
assert.strictEqual(names(SS.sortRows(rows, 'avg', 'asc', ctx)), 'BDAC');       // C has no avg -> last
assert.strictEqual(names(SS.sortRows(rows, 'dayPct', 'desc', ctx)), 'DACB');
assert.strictEqual(names(SS.sortRows(rows, 'pnlPct', 'desc', ctx)), 'CBDA');   // B/D tie at 25%: bigger value first
assert.strictEqual(names(SS.sortRows(rows, 'winPct', 'desc', {})), 'BACD');    // no window at all: every row missing, order kept
assert.strictEqual(rows[0].name, 'B', 'input not mutated');

// options per class
const all = SS.options('stock', rows, ctx);
assert.deepStrictEqual(all, ['name', 'winPct', 'winAmt', 'dayPct', 'day', 'value', 'invested', 'pnl', 'pnlPct', 'avg', 'ltp']);
const fd = [{ name: 'Bank', type: 'fd', cls: 'fd', value: 110, invested: 100, pnl: 10, pnlPct: 10, dayChange: 0, dayChangePct: 0, h: { principal: 100 }, m: {} }];
const fdOpts = SS.options('fd', fd, { win: () => ({ pct: 5, amt: 5 }) });
['dayPct', 'day', 'avg', 'ltp'].forEach(k => assert.ok(fdOpts.indexOf(k) < 0, 'fd hides ' + k));
assert.ok(fdOpts.indexOf('winPct') >= 0 && fdOpts.indexOf('value') >= 0);
assert.ok(SS.options('fd', fd, { win: () => null }).indexOf('winPct') < 0, 'no window data -> no return order');
// a fund: avg buy price = invested / units, LTP = NAV
const mf = [{ name: 'Fund', type: 'mf', cls: 'mf', value: 2000, invested: 1000, h: { units: 10 }, m: { price: 200 } }];
assert.strictEqual(SS.valueOf(mf[0], 'avg', ctx), 100);
assert.strictEqual(SS.valueOf(mf[0], 'ltp', ctx), 200);

// saved state: old 7.08 keys map over, unknown or hidden orders fall back to Market value high to low
assert.deepStrictEqual(SS.norm(null, all), { k: 'value', d: 'desc' });
assert.deepStrictEqual(SS.norm({ k: 'price', d: 'asc' }, all), { k: 'ltp', d: 'asc' });
assert.deepStrictEqual(SS.norm({ k: 'high52', d: 'asc' }, all), { k: 'value', d: 'desc' });
assert.deepStrictEqual(SS.norm({ k: 'ltp', d: 'asc' }, fdOpts), { k: 'value', d: 'desc' });
assert.deepStrictEqual(SS.norm({ k: 'winPct', d: 'desc' }, all), { k: 'winPct', d: 'desc' });
assert.ok(SS.isDefault({ k: 'value', d: 'desc' }) && !SS.isDefault({ k: 'value', d: 'asc' }));

console.log('7.12 sort: all checks passed');
