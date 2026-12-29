/* node tests/mv687.test.js - 6.87: the Screener results are grouped by score, and the score opens.
 *
 * His words: "Yeh kya ha 9/11 agar 11 parammeter se bhi 9 aa rahe ha to is ki bhi ek list ani chaye 6/11". The pills
 * told him a company passed 9 of 11 checks, but there was no way to see which companies those were.
 *
 * Now: companies are grouped by how many of the applicable checks they passed, highest score first; each group says
 * its score and how many companies are in it, and opening it lists the companies with their ISIN and last price. The
 * denominator is the checks that actually applied to that company - row.checked = pass + fail - the same number the
 * company's own row shows, so a group can never say 9/11 while the row inside it says 9/14. A company with no
 * applicable check (0/0) is not a zero score: it has its own group, labelled "Checks not possible", and is counted as
 * neither a pass nor a fail.
 */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
var root = path.join(__dirname, '..');
var SRC = fs.readFileSync(path.join(root, 'js/app/research/screener.js'), 'utf8');

// the grouping, lifted out of the module exactly as the app runs it
var gsrc = SRC.match(/function scrScoreGroups\(rows\) \{[\s\S]*?\n\}/)[0];
var scrScoreGroups = new Function(gsrc + '; return scrScoreGroups;')();

function row(pass, checked, extra) {
  var r = { pass: pass, checked: checked, isin: 'INE' + String(Math.round(pass * 100 + checked)).padStart(9, '0') + '1', name: 'C' + pass + '_' + checked };
  Object.keys(extra || {}).forEach(function (k) { r[k] = extra[k]; });
  return r;
}

check('groups by passed / applicable, highest score first', function () {
  var rows = [row(9, 11), row(6, 11), row(11, 11), row(9, 11), row(6, 11), row(6, 11), row(0, 0), row(0, 0)];
  var g = scrScoreGroups(rows);
  var labels = g.map(function (x) { return x.none ? 'none' : (x.pass + '/' + x.checked); });
  assert.deepStrictEqual(labels, ['11/11', '9/11', '6/11', 'none']);
  assert.strictEqual(g[0].rows.length, 1);
  assert.strictEqual(g[1].rows.length, 2);
  assert.strictEqual(g[2].rows.length, 3);
  assert.strictEqual(g[3].rows.length, 2);
});
check('the denominator is that company\'s own applicable checks, not one number for the screen', function () {
  var g = scrScoreGroups([row(9, 11), row(9, 14), row(5, 10), row(3, 4)]);
  var byLabel = {};
  g.forEach(function (x) { byLabel[x.pass + '/' + x.checked] = x.rows.length; });
  assert.strictEqual(byLabel['9/11'], 1);
  assert.strictEqual(byLabel['9/14'], 1);
  assert.strictEqual(byLabel['5/10'], 1);
  assert.strictEqual(byLabel['3/4'], 1);
  // ordered by the fraction: 9 of 11 (0.82) before 3 of 4 (0.75), and 9/14 with more passes still comes after both
  assert.deepStrictEqual(g.map(function (x) { return x.pass + '/' + x.checked; }), ['9/11', '3/4', '9/14', '5/10']);
});
check('a company with no applicable check is its own group, last, and never a zero score', function () {
  var g = scrScoreGroups([row(0, 0), row(0, 0), row(2, 9)]);
  assert.strictEqual(g.length, 2);
  assert.strictEqual(g[0].pass + '/' + g[0].checked, '2/9');
  assert.strictEqual(g[1].none, true);
  assert.strictEqual(g[1].rows.length, 2);
  assert.ok(g[1].rows.every(function (r) { return r.checked === 0; }));
});
check('a row that was never scored is not silently counted as a fail', function () {
  var g = scrScoreGroups([{ isin: 'INE000000001', failed: true, reason: 'no fundamentals' }, row(4, 5)]);
  assert.strictEqual(g.length, 2);
  var none = g.filter(function (x) { return x.none; })[0];
  assert.strictEqual(none.rows.length, 1);
});
check('an empty result has no groups', function () {
  assert.deepStrictEqual(scrScoreGroups([]), []);
  assert.deepStrictEqual(scrScoreGroups(null), []);
});

// ---------- the screen ----------
check('the results are drawn as score groups, highest first', function () {
  assert.ok(/var groups = scrScoreGroups\(rows\);/.test(SRC));
  assert.ok(/data-scrgrp="' \+ esc\(gk\)/.test(SRC), 'each group is a button that opens it');
  assert.ok(/SCR_STATE\.groups\[k\] = !SCR_STATE\.groups\[k\]/.test(SRC), 'and the click toggles it');
  assert.ok(/var groups = scrScoreGroups\(rows\);/.test(SRC));
});
check('a group shows its score and how many companies are in it', function () {
  assert.ok(/function scrGroupLabel\(g\)/.test(SRC));
  assert.ok(/function scrGroupCount\(n\)/.test(SRC));
  assert.ok(/scrGroupLabel\(g\)/.test(SRC) && /scrGroupCount\(g\.rows\.length\)/.test(SRC));
});
check('opening a group lists the companies with their ISIN and last price', function () {
  assert.ok(/function scrRowMeta\(r\)/.test(SRC));
  assert.ok(/r\.isin/.test(SRC) && /last price /.test(SRC));
  // 6.95: the open rows live inside the score card now, in a scr-grows block, and still render the same row
  assert.ok(/if \(gopen\) x \+= '<div class="scr-grows">' \+ g\.rows\.map\(function \(r\) \{ r\.inGroup = 1; return scrRowHtml\(r, idx\+\+, P\); \}\)\.join\(''\) \+ '<\/div>'/.test(SRC));
});
check('the per-company row and its checks are still there', function () {
  assert.ok(/function scrRowHtml\(r, i, P\)/.test(SRC));
  assert.ok(/\(r\.checks \|\| \[\]\)\.map/.test(SRC), 'the expanded row still lists every check');
});
check('a company with no applicable check gets its own card, named for what happened', function () {
  assert.ok(/Checks not possible/.test(SRC));
  assert.ok(/No check could be made for these companies, so they are neither a pass nor a fail/.test(SRC));
  assert.ok(/var noneG = groups\.filter\(function \(g\) \{ return g\.none; \}\)\[0\];/.test(SRC));
});
check('the row badge says what its numbers mean, so "9/11 · 3" cannot be read as a score with a count', function () {
  assert.ok(/checks passed/.test(SRC) && /could not be checked/.test(SRC));
});
check('a company row opens by its ISIN, so opening a group cannot move which row is open', function () {
  assert.ok(/function scrRowKey\(r, i\) \{ return String\(r\.isin \|\| \('i' \+ i\)\); \}/.test(SRC));
  assert.ok(/var rk = scrRowKey\(r, i\);/.test(SRC));
});

console.log(fails ? fails + ' check(s) failed' : 'all checks passed');
process.exit(fails ? 1 : 0);
