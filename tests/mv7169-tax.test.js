/* node tests/mv7169-tax.test.js - Task 2: Tax-Loss Harvesting + ₹1.25L LTCG Exemption Meter */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const V5 = require('../js/v5.js');

const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');

let fails = 0;
function check(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); }
}

const nowMs = Date.parse('2026-12-25T00:00:00Z');
const holdings = [
  { id: 'h1', type: 'stock', symbol: 'AAA', name: 'Alpha', qty: 100, avgPrice: 500, buyDate: '2026-08-01', txns: [{ t: 'sell', date: '2026-06-15', qty: 10, pnl: 50000 }] }, // short-term loss of -20,000 + LT/ST sell
  { id: 'h2', type: 'stock', symbol: 'BBB', name: 'Beta', qty: 50, avgPrice: 1000, buyDate: '2024-01-10', txns: [{ t: 'sell', date: '2026-07-01', qty: 20, pnl: 75000 }] }, // long-term loss of -30,000 + LT sell
  { id: 'h3', type: 'stock', symbol: 'CCC', name: 'Gamma', qty: 10, avgPrice: 100, buyDate: '2025-01-01' }, // gain (excluded)
  { id: 'h4', type: 'mf', symbol: 'MF1', name: 'Some MF', qty: 10, avgPrice: 100 } // non-stock (excluded)
];
const prices = { AAA: 300, BBB: 400, CCC: 200, MF1: 50 };

check('taxHarvestCandidates finds only stock losses sorted by largest loss first', function () {
  const res = V5.taxHarvestCandidates(holdings, prices, '2026-27', undefined, nowMs);
  assert.strictEqual(res.items.length, 2);
  assert.strictEqual(res.items[0].sym, 'BBB');
  assert.strictEqual(res.items[0].gain, -30000);
  assert.strictEqual(res.items[0].term, 'long');
  assert.strictEqual(res.items[0].offset, Math.round(30000 * 0.125));
  assert.strictEqual(res.items[1].sym, 'AAA');
  assert.strictEqual(res.items[1].gain, -20000);
  assert.strictEqual(res.items[1].term, 'short');
  assert.strictEqual(res.items[1].offset, Math.round(20000 * 0.2));
  assert.strictEqual(res.totalLoss, -50000);
  assert.strictEqual(res.totalOffset, 3750 + 4000);
});

check('ltcgMeter tracks used / remaining out of ₹1,25,000', function () {
  const res = V5.taxHarvestCandidates(holdings, h => prices[h.symbol] || 0, '2026-27', undefined, nowMs);
  assert.strictEqual(res.ltcgMeter.exempt, 125000);
  assert.strictEqual(res.ltcgMeter.used, 75000);
  assert.strictEqual(res.ltcgMeter.remaining, 50000);
  assert.strictEqual(res.ltcgMeter.pct, 60);
});

check('ltcgMeter handles empty fy cleanly', function () {
  const res = V5.taxHarvestCandidates([], {}, '');
  assert.strictEqual(res.items.length, 0);
  assert.strictEqual(res.ltcgMeter.used, 0);
  assert.strictEqual(res.ltcgMeter.remaining, 125000);
  assert.strictEqual(res.ltcgMeter.pct, 0);
});

check('openTaxHelper wires meter and tax-loss harvesting card with escaping', function () {
  const src = rd('js/app/core/v5.js');
  assert.ok(/V5\.taxHarvestCandidates\(/.test(src), 'calls V5.taxHarvestCandidates');
  assert.ok(/LTCG Exemption Meter/.test(src), 'renders exemption meter');
  assert.ok(/Tax-Loss Harvesting/.test(src), 'renders harvesting section');
  assert.ok(/esc\(i\.name\)/.test(src), 'escapes holding name');
});

console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
