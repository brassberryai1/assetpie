/* node tests/mv7169-analysis.test.js - 7.169: MF XIRR vs. Nifty 50 + What-If Rebalance & SIP Step-Up Simulator */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'js/app/research/analysis.js'), 'utf8');

const ctx = {
  window: {},
  document: { getElementById: () => null },
  console,
  Math, Number, Array, Object, Date, isFinite
};
vm.runInNewContext(src, ctx, { filename: 'js/app/research/analysis.js' });
const T = ctx.window.AnalysisTools;
assert.ok(T, 'AnalysisTools exported on window');

// 1. XIRR: 1-year +10% return
const x1 = T.calcXirr([
  { date: '2025-01-01', amount: -100000 },
  { date: '2026-01-01', amount: 110000 }
]);
assert.ok(x1 !== null && Math.abs(x1 - 0.10) < 0.001, '1Y +10% XIRR ~ 0.10, got ' + x1);

// 2. XIRR: missing/one-sided flows return null
assert.strictEqual(T.calcXirr([]), null, 'empty flows => null');
assert.strictEqual(T.calcXirr([{ date: '2025-01-01', amount: -1000 }]), null, 'single flow => null');
assert.strictEqual(T.calcXirr([{ date: '2025-01-01', amount: -1000 }, { date: '2026-01-01', amount: -500 }]), null, 'all negative => null');

// 3. SIP Step-Up simulator
const s0 = T.calcSipStepUp(10000, 0, 0, 1);
assert.strictEqual(s0.invested, 120000, '0% return 0% step-up 1yr invested');
assert.strictEqual(s0.value, 120000, '0% return 0% step-up 1yr value');
assert.strictEqual(s0.gain, 0, '0% return gain');

const s1 = T.calcSipStepUp(10000, 10, 12, 10);
assert.ok(s1.invested > 1200000, 'step-up invested > flat invested');
assert.ok(s1.value > s1.invested, 'positive return grows corpus');
assert.strictEqual(s1.gain, s1.value - s1.invested, 'gain === value - invested');

// 4. Rebalance math
const r1 = T.calcRebalance({ equity: 800000, debt: 100000, gold: 100000 }, { equity: 70, debt: 20, gold: 10 });
assert.strictEqual(r1.equity, -100000, 'trim equity by 1L');
assert.strictEqual(r1.debt, 100000, 'add debt by 1L');
assert.strictEqual(r1.gold, 0, 'gold on target');

// 5. Wiring checks
assert.ok(src.includes('id="an-xirr-card"'), 'MF XIRR card present');
assert.ok(src.includes('Alpha vs. Nifty 50'), 'Alpha vs. Nifty 50 label present');
assert.ok(src.includes('id="an-sim-card"'), 'What-If simulator card present');
assert.ok(src.includes('id="sim-sip"') && src.includes('id="reb-eq"'), 'SIP & rebalance inputs wired');

console.log('all 7.169 analysis checks passed');
