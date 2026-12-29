/* node tests/mv699.test.js - 6.99: two counts on one screen must not wear the same words.
 *
 * His screen read "0 of 327 companies pass every check" in the header and "4 companies pass every check" on the first
 * card. The header counts all 14 checks of the preset, three of which no free source can answer, so nothing can pass
 * all of them; the card counts only the checks that could actually be read for those companies. Both numbers were
 * right and the words were wrong, which is the kind of thing that makes a screen look broken when it is not.
 *
 * Also held here: a check with no data must never be drawn with a full-length meter. The width is the count it could
 * be computed for over the companies it was asked about, so a check with nothing is zero wide - not a full bar.
 */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
var root = path.join(__dirname, '..');
var SRC = fs.readFileSync(path.join(root, 'js/app/research/screener.js'), 'utf8');

check('the header names the count it makes: all of the preset checks', function () {
  assert.ok(/companies pass all ' \+ scrPresetIds\(\)\.length \+ ' checks/.test(SRC), 'the header says "all 14 checks"');
  assert.ok(!/companies pass every check · highest score first/.test(SRC), 'the old shared wording is gone');
});

check('the group card names its own count: every check that could be read', function () {
  assert.ok(/passed every check we could read/.test(SRC));
  var card = SRC.match(/function scrGroupCardHtml[\s\S]*?\n\}/)[0];
  assert.ok(/passed every check we could read/.test(card), 'the card carries the readable-checks wording');
  assert.ok(!/'pass every check'/.test(card), 'and not the old one');
});

check('the capital line on a custom screen uses the same words as the card', function () {
  assert.ok(/that passed every check we could read/.test(SRC));
});

check('a check with no data draws a zero-width meter, never a full one', function () {
  var tbl = SRC.match(/function scrCoverageTableHtml[\s\S]*?\n  return x \+ '<\/div>'/)[0];
  assert.ok(/var pct = Math\.round\(\(got \/ n\) \* 100\);/.test(tbl), 'the width is the computed count over the companies asked');
  assert.ok(/var got = struct \? 0 : c\.got;/.test(tbl), 'a check no free source can answer counts zero');
  assert.ok(!/width:' \+ (100|pct \|\| 100)/.test(tbl), 'no fallback that fills the bar when the count is missing');
});

check('the wording change moved no count: pass, checked and qualified are untouched', function () {
  // the two edits are strings inside bi(...) only; the arithmetic that decides who passes is not in this diff
  assert.ok(/row\.pass = pass; row\.fail = fail;/.test(SRC));
  assert.ok(/var qualified = rows\.filter\(function \(r\) \{ return r\.qualified; \}\);/.test(SRC));
});

console.log(fails ? '\n' + fails + ' failed' : '\nall mv699 checks passed');
process.exit(fails ? 1 : 0);
