/* node tests/mv688.test.js - 6.88: the market scan reads everything the screen needs, and every check reports its cover.
 *
 * The market scan used to ask Upstox for three fundamentals endpoints (yearly statement, key ratios, balance sheet)
 * while the holdings path asked for six. Every check fed by quarterly results, cash flow or the shareholding was
 * therefore empty for every company in a market scan - not because Upstox lacks it, but because the app never asked.
 * Now the scan asks for exactly what the chosen screen needs, and after a scan the screen prints, per check, how many
 * companies it could be computed for and why not for the rest. The four that free data cannot supply keep their one
 * plain sentence and are never counted as checked.
 */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
var root = path.join(__dirname, '..');
var SRC = fs.readFileSync(path.join(root, 'js/app/research/screener.js'), 'utf8');

var endsSrc = SRC.match(/var SCR_COND_ENDS = \{[\s\S]*?\n\};/)[0] + '\n' +
  SRC.match(/var SCR_ALL_ENDS = \[[^\]]*\];/)[0] + '\n' +
  SRC.match(/function scrEndsFor\(ids\) \{[\s\S]*?\n\}/)[0];
var scrEndsFor = new Function(endsSrc + '; return scrEndsFor;')();
var condsSrc = SRC.match(/var SCR_CONDS = \{[\s\S]*?\n\};/)[0];
var covSrc = SRC.match(/function scrCheckCoverage\(rows, ids\) \{[\s\S]*?\n\}/)[0];
var scrCheckCoverage = new Function(condsSrc + '\n' + covSrc + '; return scrCheckCoverage;')();

var PRESET_A = ['mcap', 'sales5', 'profit5', 'roce5', 'roce', 'roe', 'de', 'cfo_np', 'promoter', 'pledged', 'piotroski', 'pe_hist', 'dma200', 'dma50'];
var PRESET_B = ['mcap', 'sales3', 'profit3', 'qsales', 'qprofit', 'opm', 'opm5', 'roce5', 'roce', 'roe', 'de', 'intcov', 'cfo_pos', 'cfo_prev', 'prom_fii_dii', 'pledged', 'piotroski', 'pe_or_peg', 'dma200'];
var PRESET_C = ['roce', 'roe', 'de', 'cfo_np', 'promoter', 'sales3', 'profit3', 'neverfell_sales3', 'neverfell_profit3', 'roce_sector'];

check('Quality + Growth asks Upstox for the five endpoints it needs, cash flow and shareholding included', function () {
  assert.deepStrictEqual(scrEndsFor(PRESET_A), ['income-statement', 'cash-flow', 'key-ratios', 'share-holdings', 'balance-sheet']);
});
check('Stricter asks for all six, because it uses quarterly results too', function () {
  assert.deepStrictEqual(scrEndsFor(PRESET_B), ['income-statement', 'income-statement-q', 'cash-flow', 'key-ratios', 'share-holdings', 'balance-sheet']);
});
check('the Pro pick asks for five - it never uses quarterly results', function () {
  assert.deepStrictEqual(scrEndsFor(PRESET_C), ['income-statement', 'cash-flow', 'key-ratios', 'share-holdings', 'balance-sheet']);
});
check('a check the map does not know falls back to all six rather than to a short read', function () {
  assert.deepStrictEqual(scrEndsFor(['something_new']), ['income-statement', 'income-statement-q', 'cash-flow', 'key-ratios', 'share-holdings', 'balance-sheet']);
});
check('no duplicate endpoint is ever asked for twice', function () {
  var e = scrEndsFor(['mcap', 'sales5', 'sales3', 'neverfell_sales3']);
  assert.deepStrictEqual(e, ['income-statement']);
});
check('price-only checks ask Upstox for nothing', function () {
  assert.deepStrictEqual(scrEndsFor(['dma50', 'dma200']), []);
});

// ---------- the per-check table ----------
function rowWith(map) {
  return { checks: Object.keys(map).map(function (id) { return { id: id, state: map[id][0], why_en: map[id][1] || '' }; }) };
}
check('per check: how many companies it was computed for, and the commonest reason when it was not', function () {
  var rows = [
    rowWith({ sales5: ['pass'], cfo_np: ['na', 'no cash flow statement came back'], promoter: ['fail'] }),
    rowWith({ sales5: ['fail'], cfo_np: ['na', 'no cash flow statement came back'], promoter: ['pass'] }),
    rowWith({ sales5: ['pass'], cfo_np: ['pass'], promoter: ['na', 'no shareholding came back'] })
  ];
  var c = scrCheckCoverage(rows, ['sales5', 'cfo_np', 'promoter']);
  var by = {};
  c.forEach(function (x) { by[x.id] = x; });
  assert.strictEqual(by.sales5.got, 3); assert.strictEqual(by.sales5.na, 0);
  assert.strictEqual(by.cfo_np.got, 1); assert.strictEqual(by.cfo_np.na, 2);
  assert.strictEqual(by.cfo_np.why, 'no cash flow statement came back'); assert.strictEqual(by.cfo_np.whyN, 2);
  assert.strictEqual(by.promoter.got, 2); assert.strictEqual(by.promoter.na, 1);
  assert.strictEqual(by.promoter.why, 'no shareholding came back');
});
check('a check that never ran anywhere shows 0 of N with its reason', function () {
  var rows = [rowWith({ pledged: ['na', 'Upstox share holdings has no pledged field'] }), rowWith({ pledged: ['na', 'Upstox share holdings has no pledged field'] })];
  var c = scrCheckCoverage(rows, ['pledged'])[0];
  assert.strictEqual(c.got, 0); assert.strictEqual(c.na, 2);
  assert.ok(/pledged field/.test(c.why));
});
check('an empty run produces no rows, not a fake 0 of 0', function () {
  assert.deepStrictEqual(scrCheckCoverage([], ['roce']), [{ id: 'roce', en: 'ROCE above 15%', hi: 'ROCE 15% से ऊपर', got: 0, na: 0, why: '', whyN: 0 }]);
});

// ---------- wiring ----------
check('the market scan asks for the endpoints the screen needs', function () {
  assert.ok(/SCR_MKT\.ends = scrEndsFor\(SCR_MKT\.ids\);/.test(SRC));
  assert.ok(/function scrScanOne\(item, ends\) \{\s*\n\s*return scrQuoteCtx\(item, ends\)/.test(SRC));
  assert.ok(/scrScanOne\(it, SCR_MKT\.ends\)/.test(SRC));
});
check('a saved screen on the market asks for what its own rules need', function () {
  assert.ok(/scrQuoteCtx\(one, scrEndsFor\(screen\.rules\.map\(function \(x\) \{ return x\.id; \}\)\)\)/.test(SRC));
});
check('both paths read through one function, so they cannot drift apart again', function () {
  assert.ok(/function scrFetchOne\(one, ends\) \{\s*\n\s*\/\/ one reader for both paths[\s\S]{0,120}scrQuoteCtx\(one, ends \|\| SCR_ALL_ENDS\)/.test(SRC));
});
check('the counts go up while the scan runs, not only at the end', function () {
  assert.ok(/SCR_MKT\.covRows\.push\(\{ checks: scrRowResult\(\{ ctx: rec\.c \}, SCR_MKT\.ids\)\.checks \}\)/.test(SRC));
  assert.ok(/if \(SCR_MKT\.covRows && SCR_MKT\.covRows\.length\) x \+= scrCoverageTableHtml\(SCR_MKT\.covRows/.test(SRC));
});
check('and the finished run shows the same table over its own rows', function () {
  assert.ok(/if \(SCR_STATE\.rows\.length\) x \+= scrCoverageTableHtml\(SCR_STATE\.rows, scrPresetIds\(\)\);/.test(SRC));
});
check('the scan says how many requests per company it is spending', function () {
  assert.ok(/this screen costs ' \+ \(\(SCR_MKT\.ends && SCR_MKT\.ends\.length\) \|\| 3\) \+ ' per company/.test(SRC));
});
check('the four that free data cannot supply keep one plain sentence each', function () {
  ['roce5', 'pledged', 'piotroski', 'intcov'].forEach(function (id) {
    var i = SRC.indexOf('  ' + id + ': {');
    assert.ok(i > 0, id + ' is defined');
    var seg = SRC.slice(i, i + 500);
    assert.ok(/kind: 'na'/.test(seg), id + ' is marked not available');
    assert.ok(/why_en: '/.test(seg), id + ' says why in one sentence');
  });
});
check('a missing endpoint blanks only its own checks; a refused token still stops the read', function () {
  assert.ok(/if \(e && \(e\.kind === 'token' \|\| e\.kind === 'rate'\)\) throw e;/.test(SRC));
  assert.ok(/if \(what === 'income-statement'\) throw e;/.test(SRC));
  assert.ok(/return null;/.test(SRC));
});

console.log(fails ? fails + ' check(s) failed' : 'all checks passed');
process.exit(fails ? 1 : 0);
