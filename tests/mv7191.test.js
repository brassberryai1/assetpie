/* node tests/mv7191.test.js - 7.191: the accounts list.
 * He sent a portfolios screen from another app on 28 Dec with "Asa bhi chaye": a total card with the day's change and
 * the all-time gain, then a row per member-and-broker account with its value and change, each opening to its holdings
 * in the same four-line card 7.187 put on the phone.
 *
 * What is checked:
 *  - the total is the sum of the accounts, and an account is the sum of its holdings (no second calculation)
 *  - a holding with no market price still counts at cost, but adds no gain and no day change
 *  - a holding valued by nature (a fixed deposit at face value) is not counted as "missing a price"
 *  - an account with no price today reports no change instead of a flat 0.00%
 *  - the view is phone-only, it reuses the 7.187 card for the holdings inside an account, and the desktop row, the
 *    report tables and the other three views are left alone
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const rd = rel => fs.readFileSync(path.join(root, rel), 'utf8');

let n = 0, bad = 0;
function check(name, fn) {
  n++;
  try { fn(); console.log('ok   ' + name); }
  catch (e) { bad++; console.log('FAIL ' + name + ': ' + (e.stack || e.message)); }
}

const pure = rd('js/portfolios.js');
const view = rd('js/app/portfolio/portfolios-7-191.js');
const hold = rd('js/app/portfolio/holdings.js');
const html = rd('index.html');
const P = require('../js/portfolios.js');

function row(o) {
  return Object.assign({ memberId: 'a', member: 'A', value: 0, invested: 0, pnl: 0, dayChange: 0, m: { hasPrice: true, priceSource: 'nse', dayKnown: true } }, o || {});
}

check('an account is the sum of its holdings and the total is the sum of the accounts', function () {
  const rows = [
    row({ memberId: 'a', value: 1000, invested: 800, pnl: 200, dayChange: 10 }),
    row({ memberId: 'a', value: 500, invested: 600, pnl: -100, dayChange: -5 }),
    row({ memberId: 'b', value: 250, invested: 200, pnl: 50, dayChange: 2 })
  ];
  const b = P.build(rows, id => ({ name: id }));
  const sumRows = rows.reduce((s, r) => s + r.value, 0);
  const sumAcc = b.accounts.reduce((s, a) => s + a.value, 0);
  assert.strictEqual(b.total.value, sumRows, 'the total is every holding once');
  assert.strictEqual(b.total.value, sumAcc, 'and the accounts add up to it');
  assert.strictEqual(b.accounts[0].value, 1500, 'largest account first');
  assert.strictEqual(b.accounts[0].pnl, 100, 'the gain is the holdings own pnl added up');
  assert.strictEqual(b.accounts[0].day, 5, 'the day change is the holdings own day change added up');
  assert.strictEqual(b.total.accounts, 2);
});

check('a holding with no market price counts at cost but adds no gain and no day change', function () {
  const rows = [
    row({ memberId: 'a', value: 1000, invested: 800, pnl: 200, dayChange: 10 }),
    row({ memberId: 'a', value: 400, invested: 400, pnl: 0, dayChange: 0, m: { hasPrice: true, priceSource: 'cost' } })
  ];
  const a = P.build(rows, id => ({ name: id })).accounts[0];
  assert.strictEqual(a.value, 1400, 'it is still in the account at what it cost');
  assert.strictEqual(a.day, 10, 'but it adds no day change');
  assert.strictEqual(a.pnl, 200, 'and no gain');
  assert.strictEqual(a.unpriced, 1, 'and it is counted as unpriced');
  assert.strictEqual(a.dayMissing, 1, 'so the account says one holding has no price today');
});

check('a fixed deposit valued at face is not a missing price', function () {
  const rows = [
    row({ memberId: 'a', value: 1000, invested: 800, pnl: 200, dayChange: 10 }),
    row({ memberId: 'a', value: 5000, invested: 5000, pnl: 0, dayChange: 0, m: { hasPrice: false, priceSource: 'face' } })
  ];
  const a = P.build(rows, id => ({ name: id })).accounts[0];
  assert.strictEqual(a.dayMissing, 0, 'an FD has no day change by nature, it is not missing a price');
  assert.strictEqual(a.dayKnown, true);
  assert.strictEqual(a.value, 6000, 'it still counts in the value');
});

check('an account with no price today reports no change, not a flat 0.00%', function () {
  const rows = [row({ memberId: 'a', value: 400, invested: 400, pnl: 0, dayChange: 0, m: { hasPrice: true, priceSource: 'cost' } })];
  const a = P.build(rows, id => ({ name: id })).accounts[0];
  assert.strictEqual(a.dayKnown, false, 'nothing here has a price');
  assert.ok(!isFinite(a.dayPct), 'so there is no percentage to print');
  assert.ok(/no price today/.test(view), 'and the row says so in words');
});

check('an account of deposits only is not worded as a missing price', function () {
  const rows = [row({ memberId: 'a', value: 5000, invested: 5000, m: { hasPrice: false, priceSource: 'face' } })];
  const a = P.build(rows, id => ({ name: id })).accounts[0];
  assert.strictEqual(a.dayKnown, false, 'a deposit has no day change');
  assert.strictEqual(a.allByNature, true, 'and nothing here is missing a price');
  assert.ok(/at cost, no market price/.test(view), 'so the row says that, not "no price today"');
});

check('a holding with no saved cost claims no gain', function () {
  const rows = [row({ memberId: 'a', value: 100, invested: 0, pnl: 100, dayChange: 1 })];
  const a = P.build(rows, id => ({ name: id })).accounts[0];
  assert.strictEqual(a.pnl, 0, 'no cost basis, no gain');
  assert.strictEqual(a.gainKnown, false);
  assert.ok(/no cost saved/.test(view), 'and the total says so in words');
});

check('the view is phone-only and leaves the desktop and the other views alone', function () {
  assert.ok(/S\.settings\.holdView === 'portfolios' && !isWide\(\)/.test(hold), 'portfolios only on a phone');
  assert.ok(/isWide\(\) \? '' : `<button type="button" data-hv="portfolios"/.test(hold), 'and the segment button is phone-only');
  assert.ok(!/renderCombined[\s\S]{0,40}portfolios/.test(hold), 'the combined view is untouched');
});

check('the holdings inside an account are the 7.187 card, not a second shape', function () {
  assert.ok(/rowHtml\(r\)/.test(view), 'the account body draws the same row');
  assert.ok(!/class="hcard"/.test(view), 'and does not build a card of its own');
});

check('it is loaded after holdings.js and the pure module is loaded first', function () {
  const i = html.indexOf('js/app/portfolio/holdings.js');
  const j = html.indexOf('js/app/portfolio/portfolios-7-191.js');
  const k = html.indexOf('js/portfolios.js');
  assert.ok(i > 0 && j > i, 'the view loads after holdings');
  assert.ok(k > 0 && k < i, 'the pure module loads before the screens');
});

check('the desktop row and the report tables are not touched', function () {
  assert.ok(!/rowHtml\s*=/.test(view), 'the view does not replace the row');
  assert.ok(!/cardify|tableHtml/.test(view), 'and does not touch the tables');
});

console.log('');
if (bad) { console.log(bad + ' of ' + n + ' checks failed'); process.exit(1); }
console.log('all ' + n + ' checks passed');
