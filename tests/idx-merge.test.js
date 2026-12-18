/* MarketPulse Pro 7.102 · the merge rule on the index sheet, one case per line.
 * Run with: node tests/idx-merge.test.js
 * Four cases, because three separate bugs came from getting these wrong:
 *   1. the same ISIN merges, even when the two rows spell the company differently;
 *   2. two rows with no ISIN but the same symbol merge (HFCL);
 *   3. two different symbols never merge (TMPV and TATAMOTORS are two companies);
 *   4. a face value printed in the name - "EQ1/-", "(FV RS.2/-)" - is stripped and takes no part in matching.
 */
'use strict';
const assert = require('assert');
const M = require('../js/idxmerge-7-102.js');

const symOf = h => String((h && h.symbol) || '').toUpperCase();
const row = o => Object.assign({ h: { exchange: 'NSE', qty: 0 }, name: '', value: 0, invested: 0, pnl: 0, dayChange: 0, member: 'A', id: 'x' }, o);
const merge = list => M.merge(list, { symOf: symOf, fmtNum: (n, d) => String(n) });

// 1. same ISIN, different spellings -> one row, quantities added
const a = merge([
  row({ h: { symbol: 'HCLTECH', isin: 'INE860A01027', qty: 40 }, name: 'HCL TECH (FV RS.2/-)', value: 58, invested: 40 }),
  row({ h: { symbol: 'HCLTECH', isin: 'INE860A01027', qty: 60 }, name: 'HCLTECH', value: 87, invested: 60, member: 'B' })
]);
assert.strictEqual(a.length, 1, 'same ISIN must merge into one row');
assert.strictEqual(a[0].members.length, 2, 'both lots are kept as members');
assert.strictEqual(a[0].members.reduce((n, m) => n + (+m.h.qty || 0), 0), 100, 'quantities add up across the members');
assert.strictEqual(a.onSymbol, 0, 'an ISIN merge is not reported as a symbol merge');

// 2. no ISIN on one side, a different ISIN on the other, same symbol -> still one stock (HFCL)
const b = merge([
  row({ h: { symbol: 'HFCL', isin: '', qty: 1000 }, name: 'HFCL LIMITED EQ1/-', value: 184000, invested: 183600 }),
  row({ h: { symbol: 'HFCL', isin: 'INE548A01028', qty: 455 }, name: 'HFCL LIMITED', value: 83538, invested: 49454, member: 'B' })
]);
assert.strictEqual(b.length, 1, 'two rows of one symbol must merge even when their ISINs differ');
assert.strictEqual(b.onSymbol, 1, 'and the sheet is told it merged on the symbol');
assert.strictEqual(b[0].name, 'HFCL LIMITED', 'the face value suffix is not shown');
assert.strictEqual(b[0].value, 267538, 'value adds up across the members');
assert.ok(b[0].sub.indexOf('HFCL') === 0, 'the merged row keeps the symbol on its line');

// 3. different symbols stay apart
const c = merge([
  row({ h: { symbol: 'TMPV', qty: 33 }, name: 'TATA MOTORS', value: 8762 }),
  row({ h: { symbol: 'TATAMOTORS', qty: 5 }, name: 'TATA MOTORS PASSENGER VE', value: 1328 })
]);
assert.strictEqual(c.length, 2, 'different symbols are different companies');

// 4. face values never take part in matching, and are stripped for display
assert.strictEqual(M.cleanName('HFCL LIMITED EQ1/-'), 'HFCL LIMITED');
assert.strictEqual(M.cleanName('HCL TECH (FV RS.2/-)'), 'HCL TECH');
assert.strictEqual(M.cleanName('TECHM-RS.2/-'), 'TECHM');
const d = merge([
  row({ h: { symbol: 'ABC', qty: 10 }, name: 'ABC LTD EQ1/-', value: 10 }),
  row({ h: { symbol: 'ABC', qty: 10 }, name: 'ABC LTD', value: 10 })
]);
assert.strictEqual(d.length, 1, 'a name suffix must not keep one stock apart');

// 5. rows with neither symbol nor ISIN fall back to the name, and different names stay apart
const e = merge([
  row({ h: { symbol: '', isin: '' }, name: 'SOME BOND', value: 5 }),
  row({ h: { symbol: '', isin: '' }, name: 'SOME BOND', value: 7 }),
  row({ h: { symbol: '', isin: '' }, name: 'OTHER BOND', value: 9 })
]);
assert.strictEqual(e.length, 2, 'same name merges, different names do not');

console.log('idx-merge: 5 cases passed');
