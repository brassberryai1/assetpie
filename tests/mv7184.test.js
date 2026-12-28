/* node tests/mv7184.test.js - 7.184 / 7.185: every report row is a compact card on a phone.
 * 28 Dec 2026, with a screenshot of the Reports holdings list: "Sahi karo %nahi hai and itna bada kyo ho gaya 3 line me
 * aacha tha" - rows had become one labelled block per column, so three holdings filled the screen and the day's
 * percentage was gone. Then, when 7.184 fixed only the two tables that draw a range bar: "Reports ke sab me karna hai" -
 * the same row in every report.
 *
 * What is checked:
 *  - the rule is inside the phone media query and applies to every cardified report row, not a named table
 *  - line 1 is the name, full width, with its dots and sub-line left alone
 *  - every other cell keeps its label, small and inline, so no column disappears
 *  - the price, LTP and today's percentage carry no label, so the figure line reads as figures
 *  - the range bar is a 5px line, not a block
 *  - the stylesheet the app actually loads carries the same rule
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

check('every cardified report row is compact, not a named table', function () {
  assert.ok(/\.tbl\.cardify tr \{ display: flex; flex-wrap: wrap;/.test(phone), 'rows flow instead of stacking blocks');
  assert.ok(!/tr:has\(td\[data-label=/.test(phone), 'no per-table scoping left over from 7.184');
});
check('line 1 is the name, full width', function () {
  assert.ok(/\.tbl\.cardify td:first-child \{ flex: 1 0 100%/.test(phone), 'the name takes its own line');
  assert.ok(/\.tbl\.cardify td:first-child::before \{ display: none; \}/.test(phone), 'and carries no label');
  assert.ok(/\.tbl\.cardify td:first-child small \{ display: inline/.test(phone), 'the sub-line stays with it');
});
check('every other cell keeps its label, small and inline, so no column is dropped', function () {
  assert.ok(/\.tbl\.cardify td::before \{ content: attr\(data-label\)/.test(phone), 'labels are kept');
  assert.ok(!/\.tbl\.cardify td\[data-label="[^"]+"\] \{[^}]*display: none/.test(phone), 'no cell is hidden');
});
check('the price and the day percentage carry no label, so they read as figures', function () {
  assert.ok(/td\[data-label="Price"\]::before, \.tbl\.cardify td\[data-label="LTP"\]::before, \.tbl\.cardify td\[data-label="Today"\]::before \{ display: none; \}/.test(phone), 'price, LTP and today are bare');
});
check('the range bar is a thin line, not a block', function () {
  assert.ok(/\.tbl\.cardify \.rbar \{ min-width: 40px; height: 5px; \}/.test(phone), 'a 5px bar');
});
check('the stylesheet the app loads carries the same rule', function () {
  assert.ok(/\.tbl\.cardify tr \{ display: flex; flex-wrap: wrap;/.test(all), 'css/all.css is rebuilt');
  assert.ok(!/tr:has\(td\[data-label=/.test(all), 'and the 7.184 scoped rule is gone from it');
});

console.log('');
if (bad) { console.log(bad + ' of ' + n + ' checks failed'); process.exit(1); }
console.log('all ' + n + ' checks passed');
