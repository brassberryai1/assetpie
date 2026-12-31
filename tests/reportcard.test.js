/* node tests/reportcard.test.js - Report section cards in the Holdings (.hcard) style & performance checks.
 *
 * What is checked:
 *  - tableHtml in js/app/core/shell.js supports opts.card / opts.footCard and bindTables binds .hcard & .rep-card click targets
 *  - stripTags in js/app/core/shell.js fast-paths plain strings without DOMParser
 *  - boot.js calls setTab(tab) only once during startup
 *  - css/app.css and css/all.css toggle .rp-tbl-wrap / .rp-cards at the 699px phone breakpoint
 *  - every tableHtml() call in js/app/research/reports.js provides a card renderer
 *  - rpCardHtml uses the .hcard / .hc-l1..hc-l4 layout classes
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
const boot = rd('js/app/core/boot.js');
const reports = rd('js/app/research/reports.js');
const css = rd('css/app.css');
const all = rd('css/all.css');

check('tableHtml supports opts.card and bindTables binds .hcard & .rep-card targets', function () {
  assert.ok(/if \(opts\.card\)/.test(shell), 'opts.card branch exists');
  assert.ok(/rp-tbl-wrap/.test(shell) && /rp-cards/.test(shell), 'wrapper classes exist');
  assert.ok(/\.hcard\[data-sym\]/.test(shell) && /\.hcard\[data-pf\]/.test(shell) && /\.hcard\[data-id\]/.test(shell), 'hcard click bindings exist');
  assert.ok(/\.rep-card\[data-pf\]/.test(shell) && /\.rep-card\[data-id\]/.test(shell), 'rep-card pf/id bindings exist');
});

check('stripTags fast-paths plain text without allocating DOMParser', function () {
  assert.ok(/if \(k\.indexOf\('<'\) < 0 && k\.indexOf\('&'\) < 0\) return k;/.test(shell), 'plain-text fast path exists');
});

check('boot.js does not call setTab(tab) twice on startup', function () {
  const hits = boot.match(/setTab\(tab\)/g) || [];
  assert.strictEqual(hits.length, 1, 'expected exactly 1 setTab(tab) call in boot.js, got ' + hits.length);
});

check('css toggles .rp-tbl-wrap and .rp-cards at the 699px phone breakpoint', function () {
  const phone = css.slice(css.indexOf('@media (max-width: 699px)'), css.indexOf('@media (max-width: 380px)'));
  const tablet = css.slice(css.indexOf('@media (min-width: 700px)'));
  assert.ok(/\.rp-tbl-wrap\s*\{\s*display:\s*none;\s*\}/.test(phone), 'table hidden on phone when cards are present');
  assert.ok(/\.rp-cards\s*\{\s*display:\s*block;\s*\}/.test(phone), 'cards shown on phone');
  assert.ok(/\.rp-cards\s*\{\s*display:\s*none;\s*\}/.test(tablet), 'cards hidden on desktop');
  assert.ok(/\.rp-cards\s*\{\s*display:\s*none;\s*\}/.test(all), 'css/all.css is rebuilt');
});

check('rpCardHtml uses the 4-line .hcard structure', function () {
  ['hcard', 'hc-l1', 'hc-sym', 'hc-l2', 'hc-l3', 'hc-l4'].forEach(k => {
    assert.ok(reports.indexOf(k) >= 0, k + ' present in reports.js');
  });
});

check('every tableHtml call in reports.js provides a card renderer', function () {
  const matches = reports.match(/tableHtml\(/g) || [];
  const cards = reports.match(/card:\s*/g) || [];
  assert.ok(matches.length >= 20, 'expected all report tables (' + matches.length + ')');
  assert.strictEqual(cards.length, matches.length, 'every tableHtml call has card: (' + cards.length + ' vs ' + matches.length + ')');
});

console.log('');
if (bad) { console.log(bad + ' of ' + n + ' checks failed'); process.exit(1); }
console.log('all ' + n + ' checks passed');
