/* node tests/mv692.test.js - 6.92: a screen he builds, with a range per check and a capital.
 *
 * He asked for a screen with as many checks as he likes, each with a low and a high he sets himself ("Pe more then 1
 * less the 5"), and a capital like 5,000 or 10,000 so the answer is a number of shares, not just a filter. This is the
 * rule set behind that: both ends included, an empty end means no limit, a company with no value never passes, and the
 * capital turns a price into shares. The sheet itself is checked for the parts he asked for by name: the search box,
 * the groups, the unit, the badge on a check no free data can answer, the suggestion, and the two capital lists.
 */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
var root = path.join(__dirname, '..');
var SRC = fs.readFileSync(path.join(root, 'js/app/research/screener.js'), 'utf8');

function grab(re) { var m = SRC.match(re); assert.ok(m, 'missing: ' + re); return m[0]; }
var condsSrc = grab(/var SCR_CONDS = \{[\s\S]*?\n\};/);
var boundsSrc = grab(/function scrUnitText\(u\)[\s\S]*?\n\}/) + '\n' +
  grab(/function scrRuleBounds\(r\) \{[\s\S]*?\n\}/) + '\n' +
  grab(/function scrInRange\(v, b\) \{[\s\S]*?\n\}/) + '\n' +
  grab(/function scrRuleText\(r\) \{[\s\S]*?\n\}/) + '\n' +
  grab(/function scrShares\(price, capital\) \{[\s\S]*?\n\}/);
var sugsSrc = grab(/var SCR_SUG = \{[\s\S]*?\n\};/);
var fmtSrc = grab(/function scrFmt\(v, unit\) \{[\s\S]*?\n\}/);
var lastSrc = grab(/function scrLast\(s\) \{[\s\S]*?\n\}/);
var resultSrc = grab(/function scrCustomResult\(row, screen\) \{[\s\S]*?\n\}/);

function build() {
  var bi = function (en, hi) { return en; };
  var esc = function (s) { return String(s); };
  var body = condsSrc + '\n' + sugsSrc + '\n' + fmtSrc + '\n' + lastSrc + '\n' + boundsSrc + '\n' + resultSrc +
    '; return {bounds: scrRuleBounds, inRange: scrInRange, text: scrRuleText, shares: scrShares, result: scrCustomResult, conds: SCR_CONDS};';
  return new Function('bi', 'esc', body)(bi, esc);
}
var M = build();

// ---------- the bounds he asked for ----------
check('both ends count: a P/E of exactly 1 and exactly 5 both pass a 1 to 5 range', function () {
  var b = { min: 1, max: 5 };
  assert.strictEqual(M.inRange(1, b), true);
  assert.strictEqual(M.inRange(5, b), true);
  assert.strictEqual(M.inRange(0.99, b), false);
  assert.strictEqual(M.inRange(5.01, b), false);
});

check('an empty end means no limit, and two empty ends mean anything', function () {
  assert.strictEqual(M.inRange(9999, { min: null, max: null }), true);
  assert.strictEqual(M.inRange(9999, { min: 15, max: null }), true);
  assert.strictEqual(M.inRange(1, { min: null, max: 5 }), true);
  assert.strictEqual(M.inRange(6, { min: null, max: 5 }), false);
});

check('a screen saved before 6.92 is read as a range with the other end open, so nothing he saved breaks', function () {
  assert.deepStrictEqual(M.bounds({ id: 'roce', op: '>', value: 15 }), { min: 15, max: null });
  assert.deepStrictEqual(M.bounds({ id: 'de', op: '<', value: 0.5 }), { min: null, max: 0.5 });
  assert.deepStrictEqual(M.bounds({ id: 'pe', min: 1, max: 5 }), { min: 1, max: 5 });
  assert.deepStrictEqual(M.bounds({ id: 'pe', min: '', max: '5' }), { min: null, max: 5 });
});

check('the range is printed the way he would say it', function () {
  assert.ok(/1.0x to 5.0x/.test(M.text({ id: 'pe', min: 1, max: 5 })), M.text({ id: 'pe', min: 1, max: 5 }));
  assert.ok(/at least 15.0%/.test(M.text({ id: 'roce', min: 15, max: null })), M.text({ id: 'roce', min: 15, max: null }));
  assert.ok(/at most 0.5x/.test(M.text({ id: 'de', min: null, max: 0.5 })), M.text({ id: 'de', min: null, max: 0.5 }));
});

// ---------- the capital ----------
check('shares affordable is capital divided by price, rounded down', function () {
  assert.strictEqual(M.shares(412, 5000), 12);
  assert.strictEqual(M.shares(6000, 5000), 0);
  assert.strictEqual(M.shares(1000, 10000), 10);
  assert.strictEqual(M.shares(0, 5000), 0);
});

// ---------- a value he does not have never passes ----------
check('a company with no P/E does not pass a P/E range - it comes back as not computable', function () {
  var row = { ctx: { price: 100, eps: [], r: {}, h: {}, rev: [], np: [], cfo: [], qrev: [], qnp: [] } };
  var out = M.result(row, { rules: [{ id: 'pe', min: 1, max: 5 }] });
  assert.strictEqual(out.rules[0].state, 'na', JSON.stringify(out.rules[0]));
  assert.strictEqual(out.passed, false);
});

check('P/E is price over earnings per share, and a value inside the range passes', function () {
  assert.ok(M.conds.pe && typeof M.conds.pe.val === 'function', 'the plain P/E check must exist');
  var row = { ctx: { price: 100, eps: [{ v: 25 }], r: {}, h: {}, rev: [], np: [], cfo: [], qrev: [], qnp: [] } };
  var out = M.result(row, { rules: [{ id: 'pe', min: 1, max: 5 }] });
  assert.strictEqual(out.rules[0].state, 'pass', JSON.stringify(out.rules[0]));
  assert.ok(Math.abs(out.rules[0].value - 4) < 1e-9, 'value ' + out.rules[0].value);
  assert.strictEqual(M.result(row, { rules: [{ id: 'pe', min: 1, max: 3 }] }).rules[0].state, 'fail');
});

check('a check no free data can answer can never pass, whatever range is set', function () {
  var row = { ctx: { price: 100, eps: [{ v: 25 }], r: {}, h: {}, rev: [], np: [], cfo: [], qrev: [], qnp: [] } };
  var out = M.result(row, { rules: [{ id: 'pledged', min: 0, max: 100 }] });
  assert.strictEqual(out.rules[0].state, 'na');
  assert.strictEqual(out.passed, false);
});

// ---------- the sheet he asked for ----------
check('Customise opens the whole catalogue: search box, groups, units, a low and a high per check', function () {
  var sheet = grab(/function openScreenBuilder\(id\) \{[\s\S]*?\n\/\/ 6\.92: the screen says what it asks/);
  assert.ok(/id="sc_search"/.test(sheet), 'search box');
  assert.ok(/var SCR_GROUPS = \[/.test(SRC), 'groups');
  ['Valuation', 'Growth', 'Profitability', 'Debt and cash', 'Shareholding', 'Price'].forEach(function (g) {
    assert.ok(new RegExp("en: '" + g + "'").test(SRC), 'group ' + g);
  });
  assert.ok(/data-min="' \+ cid \+ '"/.test(sheet) && /data-max="' \+ cid \+ '"/.test(sheet), 'a low and a high per check');
  assert.ok(/scrUnitText\(d\.unit\)/.test(sheet), 'the unit next to the check');
});

check('the bounds rule is on the screen in his words', function () {
  assert.ok(/Both ends count\. Leave a box empty for no limit\./.test(SRC));
  assert.ok(/Shares affordable = capital ÷ last price, rounded down\./.test(SRC));
});

check('a check no free data can answer stays in the menu, named, with its reason and no boxes', function () {
  var sheet = grab(/function openScreenBuilder\(id\) \{[\s\S]*?\n\/\/ 6\.92: the screen says what it asks/);
  assert.ok(/if \(d\.kind === 'na'\) \{[\s\S]*?cannot be checked[\s\S]*?scr-covwhy/.test(sheet), sheet.slice(0, 400));
  assert.ok(/market scan ✓/.test(sheet), 'the other checks say the market scan can compute them');
});

check('a suggestion is offered only when today\'s scan has a company in that range', function () {
  assert.ok(/if \(n === 0\) return bi\('no suggestion: nothing in your scan fits this range'/.test(SRC));
  assert.ok(/not checked against a scan yet/.test(SRC));
});

check('the result splits what fits his capital from what passes but costs more', function () {
  assert.ok(/Fits ₹/.test(SRC) && /that passed every check we could read/.test(SRC));
  assert.ok(/Passes but costs more than your capital: /.test(SRC));
  assert.ok(/Nothing that passes every check fits ₹/.test(SRC));
  assert.ok(/had no last price, so affordability could not be judged/.test(SRC));
});

console.log(fails ? '\n' + fails + ' failed' : '\nall mv692 checks passed');
process.exit(fails ? 1 : 0);
