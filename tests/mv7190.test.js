/* node tests/mv7190.test.js - 7.190: report rows are the holding card's shape on a phone.
 * He said on 28 Dec, quoting the holding card: "Same is style me karna ha her report section ko" - the four-line card
 * for every report section of MarketPulse. This is the one renderer every section draws through, so the shape is added
 * there, beside the table rather than instead of it: the table stays in the DOM because the CSV and Excel buttons read
 * it, and it is hidden on a phone while the cards show.
 *
 * What is checked:
 *  - the card is built from the very cells the table prints, so no column can be dropped or merged
 *  - line 1 is the row's subject and its main figure; the rest come two to a line, with a hairline above the last pair
 *  - the table markup survives and is only hidden on a phone; desktop shows the table as before
 *  - a row's click still opens the stock, from a card as well as from a table row
 *  - the empty case says the section's own empty message rather than rendering nothing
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

const shell = rd('js/app/core/shell.js');
const css = rd('css/app.css');
const all = rd('css/all.css');

check('the card is built from the table\'s own cells', function () {
  assert.ok(/function repCardHtml\(it, cols, opts\)/.test(shell), 'one card builder');
  assert.ok(/cols\.map\(c => \{ return \{ label: stripTags\(c\.label\), html: String\(c\.td\(it\)\)/.test(shell), 'every column is taken from its own td');
});
check('line 1 is the subject and its main figure, the rest two to a line', function () {
  assert.ok(/rc-l1/.test(shell) && /rc-main/.test(shell), 'line 1');
  assert.ok(/for \(let i = 0; i < rest\.length; i \+= 2\)/.test(shell), 'pairs after it');
  assert.ok(/rc-last/.test(shell), 'a hairline above the last pair');
});
check('the table is kept for export and only hidden on a phone', function () {
  assert.ok(/rep-table/.test(shell), 'the table is marked');
  assert.ok(/\.rep-table \{ display: none; \}/.test(css.slice(css.indexOf('@media (max-width: 699px)'))), 'hidden on a phone');
  assert.ok(/^\.rep-cards \{ display: none; \}/m.test(css), 'cards never show on desktop');
});
check('a card opens the stock the way a row does', function () {
  assert.ok(/\$\$\('tr\[data-sym\], \.rep-card\[data-sym\]'/.test(shell), 'the click binding reaches a card');
});
check('an empty section says its own message', function () {
  assert.ok(/opts\.empty \|\| 'Nothing to show'/.test(shell), 'the empty message is carried into the card');
});
check('the stylesheet the app loads carries the card rules', function () {
  assert.ok(/\.rep-card \{/.test(all), 'css/all.css is rebuilt');
});

console.log('');
if (bad) { console.log(bad + ' of ' + n + ' checks failed'); process.exit(1); }
console.log('all ' + n + ' checks passed');
