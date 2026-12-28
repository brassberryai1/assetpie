/* node tests/mv7184.test.js - 7.184: a report row with a range bar is three lines on a phone.
 * He said at 09:44 on 28 Dec, with a screenshot: "Sahi karo %nahi hai and itna bada kyo ho gaya 3 line me aacha tha".
 * The rows had become one labelled block per column - price, live chip, day low, in-range bar - so three holdings
 * filled the screen and the day's percentage was gone. He also asked that the coloured dots beside each name stay.
 *
 * What is checked:
 *  - the rule exists, is inside the phone media query, and is scoped to rows that carry a range bar
 *  - the price and the day percentage sit on the same line, and the percentage cell is not hidden
 *  - the low / high / bar line is one row, not a block each, and the bar keeps a small height
 *  - the same rule is in the stylesheet the app actually loads (css/all.css), not only the source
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

const src = rd('css/app.css');
const all = rd('css/all.css');
const phone = src.slice(src.indexOf('@media (max-width: 699px)'), src.indexOf('@media (max-width: 380px)'));

check('the compact row is scoped to rows that carry a range bar', function () {
  assert.ok(/\.tbl\.cardify tr:has\(td\[data-label="In range"\]\)/.test(phone), 'day range rows');
  assert.ok(/\.tbl\.cardify tr:has\(td\[data-label="52W range"\]\)/.test(phone), '52-week range rows');
});
check('it is a phone rule, inside the cardify media query', function () {
  assert.ok(phone.length > 1000, 'found the phone block');
  assert.ok(/grid-template-columns: auto auto 1fr/.test(phone), 'three columns: price, percentage, bar');
});
check('the price and the day percentage share one line', function () {
  const m = phone.match(/td\[data-label="Price"\][^}]*grid-row: 2[^}]*\}/);
  assert.ok(m, 'price placed on row 2');
  const t = phone.match(/td\[data-label="Today"\][^}]*grid-row: 2[^}]*\}/);
  assert.ok(t, 'today placed on row 2, beside the price');
  assert.ok(!/td\[data-label="Today"\]\s*\{[^}]*display: none/.test(phone), 'the percentage is never hidden');
});
check('low, high and the bar are one line, and the bar stays thin', function () {
  assert.ok(/td\[data-label="Day low"\][^}]*grid-row: 3/.test(phone), 'day low on row 3');
  assert.ok(/td\[data-label="In range"\][^}]*grid-row: 3/.test(phone), 'bar on row 3');
  assert.ok(/\.rbar \{[^}]*height: 5px/.test(phone), 'a 5px bar, not a block');
});
check('the first cell keeps the name and its dots, full width', function () {
  const m = phone.match(/td:first-child[^}]*grid-column: 1 \/ -1[^}]*\}/);
  assert.ok(m, 'the name row spans the card');
});
check('the stylesheet the app loads carries the same rule', function () {
  assert.ok(/\.tbl\.cardify tr:has\(td\[data-label="In range"\]\)/.test(all), 'css/all.css is rebuilt');
});

console.log('');
if (bad) { console.log(bad + ' of ' + n + ' checks failed'); process.exit(1); }
console.log('all ' + n + ' checks passed');
