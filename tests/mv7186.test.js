/* node tests/mv7186.test.js - 7.186: the holding card.
 * He sent a card from another app on 28 Dec with "Sab is type ke chaye": symbol with the overall gain on line 1, ATP
 * beside LTP on line 2, shares or units beside today's gain on line 3, then a hairline and invested beside current
 * value. Green and red with an arrow, the dots kept, every class - equity, mutual funds, SGB, bonds - in that shape.
 *
 * What is checked:
 *  - the card is installed only on phone widths and leaves the desktop row and every table alone
 *  - each of the four lines is built from a figure the app already holds, and a missing one is a dash, never a guess
 *  - a holding with nothing invested says "no cost saved" instead of a 0% or 100% gain
 *  - the arrow carries the direction, so no amount is printed with a second plus sign
 *  - a mutual fund says Units and NAV where a share says Shares and LTP
 *  - the script is loaded by the page after holdings.js, so the override lands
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

const src = rd('js/app/portfolio/holdcard-7-186.js');
const html = rd('index.html');

check('every class he holds is a card, not only the four he named first', function () {
  assert.ok(/if \(phone\(\) && mode !== 'day' && r && r\.id\) \{/.test(src), 'no class filter left');
  assert.ok(!/if \(phone\(\)[\s\S]{0,200}ac === 'stock'/.test(src), 'and no allow-list in the condition');
});
check('it is a phone-width layout and leaves the desktop row alone', function () {
  assert.ok(/max-width: 699px/.test(src), 'the same phone breakpoint as the rest of the app');
  assert.ok(/return base\.apply\(this, arguments\);/.test(src), 'the old row is used everywhere else');
});
check('the four lines are the ones he asked for', function () {
  ['hc-l1', 'hc-l2', 'hc-l3', 'hc-l4'].forEach(k => assert.ok(src.indexOf(k) >= 0, k));
  assert.ok(/ATP /.test(src) && /Invested /.test(src) && /Current /.test(src), 'ATP, invested and current are printed');
  assert.ok(/Today\\'s gain /.test(src), "today's gain is printed");
});
check('a missing figure is a dash, never a guess', function () {
  assert.ok(/var ltpTxt = m\.hasPrice \?/.test(src) && /: '—';/.test(src), 'no price means a dash');
  assert.ok(/var atp = \(costKnown && avg > 0\) \? inr2\(avg\) : '—';/.test(src), 'no cost means a dash');
  assert.ok(/var dayTxt = dayKnown/.test(src) && /'<b class="muted">—<\/b>'/.test(src), 'an unknown day is a dash');
});
check('a holding priced at cost is not reported as a 0% move', function () {
  assert.ok(/var priced = !!m\.hasPrice && m\.priceSource !== 'cost';/.test(src), 'cost-priced holdings are not priced');
  assert.ok(/at cost, no market price/.test(src), 'and the card says so instead of ₹0 (0.00%)');
  // a holding with no invested amount says that first: "no cost saved" is the more useful truth than "at cost"
  assert.ok(/!costKnown\s*\? '<span class="hc-ov muted"[^>]*>no cost saved/.test(src), 'no cost saved wins over at cost');
});
check('nothing invested means no gain is claimed', function () {
  assert.ok(/var costKnown = isFinite\(\+r\.invested\) && \+r\.invested > 0;/.test(src), 'the invested amount is the cost test');
  assert.ok(/var pnlKnown = priced && costKnown && isFinite\(r\.pnl\);/.test(src), 'no cost basis, no gain');
  assert.ok(/no cost saved/.test(src), 'and it says so');
  assert.ok(/var atp = \(costKnown && avg > 0\) \? inr2\(avg\) : '—';/.test(src), 'ATP is not printed beside Invested ₹0');
});
check('the arrow carries the direction, so no double sign', function () {
  assert.ok(/function signed\(n\) \{ return \(isFinite\(n\) && n < 0 \? '−' : ''\) \+ inr\(Math\.abs\(n\)\); \}/.test(src), 'no leading plus');
  assert.ok(/↑ /.test(src) && /↓ /.test(src), 'both arrows exist');
});
check('a fund says Units and NAV, a share says Shares and LTP, an SGB says Grams', function () {
  assert.ok(/isStock \? 'Shares' : \(isMetal \? 'Grams' : \(units \? 'Units'/.test(src), 'units for a fund, grams for an SGB');
  assert.ok(/\(isMf \? 'NAV' : 'LTP'\)/.test(src), 'NAV for a fund');
});
check('the page loads it after holdings.js, so the override lands', function () {
  const i = html.indexOf('js/app/portfolio/holdings.js');
  const j = html.indexOf('js/app/portfolio/holdcard-7-186.js');
  assert.ok(i > 0 && j > i, 'holdcard comes after holdings');
});

console.log('');
if (bad) { console.log(bad + ' of ' + n + ' checks failed'); process.exit(1); }
console.log('all ' + n + ' checks passed');
