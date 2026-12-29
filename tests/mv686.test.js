/* node tests/mv686.test.js - 6.86: a company that is not trading does not get into the Screener.
 *
 * His words: "Those company that are desisted on 0 value not trading must not get in screener". The evidence used is
 * the app's own copy of the exchanges' instrument master (data/stock-list.json, NSE_EQ + BSE_EQ equities, weekly
 * refresh, its own as-of date). An ISIN that is not in it is not trading on either exchange. A company that is in it
 * but has no price anywhere - no last price, no moving average from its price history - is not trading either, and a
 * price of zero is not a value to screen on. When the master has not loaded nothing is dropped and the screen says so,
 * because a silently shorter list is the same fault in the other direction.
 */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
var root = path.join(__dirname, '..');
var SRC = fs.readFileSync(path.join(root, 'js/app/research/screener.js'), 'utf8');
var MASTER = JSON.parse(fs.readFileSync(path.join(root, 'data/stock-list.json'), 'utf8'));

// the pure verdict, lifted out of the module exactly as the app runs it
var verdictSrc = SRC.match(/function scrLiveVerdict\(isin, ctx, set\) \{[\s\S]*?\n\}/)[0];
var scrLiveVerdict = new Function(verdictSrc + '; return scrLiveVerdict;')();

var SET = {};
MASTER.rows.forEach(function (r) { var i = String(r[2] || '').toUpperCase(); if (/^IN[A-Z0-9]{9}\d$/.test(i)) SET[i] = 1; });

check('the exchange list carries both exchanges and is dated', function () {
  assert.ok(Object.keys(SET).length > 4000, 'ISINs in the master: ' + Object.keys(SET).length);
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(String(MASTER.asOf)), 'as-of date: ' + MASTER.asOf);
});
check('BCC FUBA and Bharat Dynamics are in the exchange list (they stay)', function () {
  assert.ok(SET['INE788D01016'], 'BCC FUBA');
  assert.ok(SET['INE171Z01026'], 'Bharat Dynamics');
});
check('B. Nanji and Bellary Steel are not in the exchange list (they go)', function () {
  var names = MASTER.rows.map(function (r) { return String(r[1] || '').toUpperCase(); });
  assert.strictEqual(names.filter(function (n) { return n.indexOf('NANJI') >= 0; }).length, 0);
  assert.strictEqual(names.filter(function (n) { return n.indexOf('BELLARY') >= 0; }).length, 0);
});

check('an ISIN that is not in the exchange list is left out as not listed', function () {
  var v = scrLiveVerdict('INE000A01000', null, SET);
  assert.strictEqual(v.keep, false); assert.strictEqual(v.why, 'not-listed');
});
check('an ISIN that is in the list is kept', function () {
  assert.strictEqual(scrLiveVerdict('INE788D01016', null, SET).keep, true);
});
check('in the list but with no price at all: not trading', function () {
  var v = scrLiveVerdict('INE788D01016', { price: 0, ma50: null, ma200: null }, SET);
  assert.strictEqual(v.keep, false); assert.strictEqual(v.why, 'not-trading');
});
check('a price of zero with a price history behind it is still trading', function () {
  assert.strictEqual(scrLiveVerdict('INE788D01016', { price: 0, ma50: 101.2, ma200: 98.4 }, SET).keep, true);
});
check('a real last price is trading', function () {
  assert.strictEqual(scrLiveVerdict('INE788D01016', { price: 243.5, ma50: null, ma200: null }, SET).keep, true);
});
check('with no exchange list the listing test is skipped, and nothing is dropped for it', function () {
  assert.strictEqual(scrLiveVerdict('INE000A01000', null, null).keep, true);
  assert.strictEqual(scrLiveVerdict('INE000A01000', { price: 0, ma50: null, ma200: null }, null).keep, false);
});

// ---------- where the rule is applied ----------
check('his own holdings are filtered before they are screened, and the count is kept', function () {
  assert.ok(/var list = allHold\.filter\(function \(one\) \{ return scrLiveKeep\(one, null\); \}\);\s*\n\s*SCR_STATE\.leftOut = allHold\.length - list\.length;/.test(SRC));
});
check('a saved screen on his holdings is filtered the same way', function () {
  assert.ok(/var rows = allHold\.filter\(function \(one\) \{ return scrLiveKeep\(one, null\); \}\)/.test(SRC));
});
check('market rows that are not trading are skipped and counted', function () {
  assert.ok(/if \(rec\.dead \|\| !scrLiveKeep\(rec, rec\.c\)\) \{ leftOut\+\+; return; \}/.test(SRC));
  assert.ok(/SCR_STATE\.leftOut = leftOut;/.test(SRC));
});
check('the scan records the verdict, so a cached copy is filtered the same way', function () {
  assert.ok(/var dead = scrLiveVerdict\(item\.isin, ctx, SCR_LIVE\.ready \? SCR_LIVE\.set : null\)\.keep \? 0 : 1;/.test(SRC));
  assert.ok(/dead: dead \};/.test(SRC));
});
check('the coverage line says how many were left out, in both places', function () {
  assert.ok(/function scrLeftOutLine\(n\)/.test(SRC));
  assert.ok(/if \(SCR_STATE\.leftOut > 0\) x \+= '<div class="hint">' \+ esc\(scrLeftOutLine\(SCR_STATE\.leftOut\)\)/.test(SRC), 'under the coverage card');
  assert.ok(/\(SCR_STATE\.leftOut > 0 \? ' · ' \+ esc\(scrLeftOutLine\(SCR_STATE\.leftOut\)\) : ''\)/.test(SRC), 'on the result card');
});
check('when the exchange list cannot be read it says so and drops nothing', function () {
  assert.ok(/Could not check the exchange list, so nothing was left out/.test(SRC));
  assert.ok(/if \(!SCR_LIVE\.ready && !SCR_LIVE\.err\) return scrLiveSet\(\)\.then/.test(SRC), 'it loads the list before filtering');
});
check('the list is read once, from the app\'s own instrument master', function () {
  assert.ok(/window\.StockList\.load/.test(SRC));
  assert.ok(/Object\.keys\(set\)\.length < 500/.test(SRC), 'a short read is treated as a failure, not as an empty exchange');
});

console.log(fails ? fails + ' check(s) failed' : 'all checks passed');
process.exit(fails ? 1 : 0);
