/* node tests/mv7169-alerts.test.js - Missing average price menu in Alerts */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'js/app/system/alerts.js'), 'utf8');

let fails = 0;
function check(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); }
}

const sandbox = {
  S: { holdings: [], settings: {}, alerts: [] },
  CACHE: { quotes: {} },
  C: { stockLabel: h => h.name || h.symbol, yahooSymbol: s => s, fmtINR: n => String(n) },
  esc: s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
  $: () => null,
  $$: () => [],
  console
};
vm.createContext(sandbox);
vm.runInContext(src, sandbox);

check('missingAvgHoldings flags stocks and MFs without avgPrice/buyPrice/cost/avgNav', function () {
  const list = sandbox.missingAvgHoldings([
    { id: '1', type: 'stock', symbol: 'AAA', name: 'Alpha', qty: 10, avgPrice: 0 },
    { id: '2', type: 'mf', name: 'Beta Fund', qty: 25 },
    { id: '3', type: 'stock', symbol: 'CCC', name: 'Gamma', qty: 5, avgPrice: 120 },
    { id: '4', type: 'mf', name: 'Delta Fund', qty: 15, buyPrice: 45 },
    { id: '5', type: 'fd', name: 'Fixed Deposit', qty: 1 }
  ]);
  assert.deepStrictEqual(list.map(h => h.id), ['1', '2']);
});

check('missingAvgCardHtml renders collapsible section with badge and edit button', function () {
  sandbox.S.holdings = [
    { id: 'h1', type: 'stock', symbol: 'TCS', name: 'TCS <Test>', qty: 4, avgPrice: 0 }
  ];
  const html = sandbox.missingAvgCardHtml();
  assert.ok(html.includes('<details'), 'uses collapsible details');
  assert.ok(html.includes('Missing average price'), 'section title present');
  assert.ok(html.includes('>1<'), 'count badge present');
  assert.ok(html.includes('TCS &lt;Test&gt;'), 'name is escaped');
  assert.ok(html.includes('data-missavg-edit="h1"'), 'edit button wired with id');
});

check('patternAlertsCardHtml includes missingAvgCardHtml', function () {
  assert.ok(/return x \+ '<\/div>' \+ missingAvgCardHtml\(\);/.test(src));
});

console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
