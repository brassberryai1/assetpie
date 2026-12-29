/* node tests/mv691.test.js - 6.91: the table cannot claim a check no free source can answer.
 *
 * 6.90 made the coverage card count the run. The table under it was still built from whatever the rows carried, so a
 * check like 5-year average ROCE, pledged shares or the Piotroski score could print a computed count in the table
 * while the card above said it could not be checked at all - the same disagreement, the other way round. Those rows
 * are now structural: 0 of N, not available, with their own plain reason, whatever the data says. The card also names
 * them now instead of only counting them.
 */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
var root = path.join(__dirname, '..');
var SRC = fs.readFileSync(path.join(root, 'js/app/research/screener.js'), 'utf8');

var condsSrc = SRC.match(/var SCR_CONDS = \{[\s\S]*?\n\};/)[0];
var covSrc = SRC.match(/function scrCheckCoverage\(rows, ids\) \{[\s\S]*?\n\}/)[0];
var tableSrc = SRC.match(/function scrCoverageTableHtml\(rows, ids\) \{[\s\S]*?\n\}/)[0];
var runSrc = SRC.match(/function scrRunCoverage\(rows, ids\) \{[\s\S]*?\n\}/)[0];
var namesSrc = SRC.match(/function scrCovNames\(list, lang, max\) \{[\s\S]*?\n\}/)[0];
var htmlSrc = SRC.match(/function scrRunCoverageHtml\(rows, ids\) \{[\s\S]*?\n\}/)[0];
var donutSrc = SRC.match(/function chartDonut\(parts, size\) \{[\s\S]*?\n\}/)[0];   // 6.97: the split is a donut

function build() {
  var bi = function (en, hi) { return en; };
  var esc = function (s) { return String(s); };
  return new Function('bi', 'esc', condsSrc + '\n' + covSrc + '\n' + tableSrc + '\n' + runSrc + '\n' + donutSrc + '\n' + namesSrc + '\n' + htmlSrc +
    '; return {table: scrCoverageTableHtml, card: scrRunCoverageHtml, cov: scrRunCoverage};')(bi, esc);
}
var M = build();
function rowWith(map) {
  return { checks: Object.keys(map).map(function (id) { return { id: id, state: map[id][0], why_en: map[id][1] || '' }; }) };
}

check('a check no free source can answer prints 0 of N and its own reason, even when a row carries a pass', function () {
  // a real run can never produce this row: scrEval returns na for these checks. The table must not depend on that.
  var rows = [rowWith({ sales5: ['pass'], roce5: ['pass'], pledged: ['pass'], piotroski: ['pass'] })];
  var h = M.table(rows, ['sales5', 'roce5', 'pledged', 'piotroski']);
  // 6.95: the table is a meter and a fraction now; the name, the count and the reason all still print
  assert.ok(/Sales growth 5 years above 12%<\/div>[\s\S]*?<b>1<\/b>\/1/.test(h), h);
  assert.ok(/Average ROCE 5 years above 15%<\/div>[\s\S]*?<b>0<\/b>\/1/.test(h), h);
  assert.ok(/Pledged shares below 5%<\/div>[\s\S]*?<b>0<\/b>\/1/.test(h), h);
  assert.ok(/Piotroski score 6 or more<\/div>[\s\S]*?<b>0<\/b>\/1/.test(h), h);
  assert.ok(!/Average ROCE 5 years above 15%<\/div>[\s\S]{0,160}?<b>1<\/b>\/1/.test(h), 'a structural check must never show a computed count');
});

check('each structural row carries its own plain reason, not a blank line', function () {
  var rows = [rowWith({ pledged: ['na'] })];
  var h = M.table(rows, ['pledged']);
  assert.ok(/Upstox share holdings has no pledged field/.test(h), h);
});

check('the card and the table agree on a structural check: 0 of N in the table, never counted as run in the card', function () {
  var rows = [rowWith({ sales5: ['pass'], roce5: ['pass'] }), rowWith({ sales5: ['pass'], roce5: ['pass'] })];
  var h = M.table(rows, ['sales5', 'roce5']);
  assert.ok(/Average ROCE 5 years above 15%<\/div>[\s\S]*?<b>0<\/b>\/2/.test(h), h);
  var c = M.cov(rows, ['sales5', 'roce5']);
  assert.strictEqual(c.all, 1, 'only sales5 counts as run for every company');
  assert.strictEqual(c.struct, 1);
  assert.strictEqual(c.gap, 0, 'a structural check is not a company data gap');
});

check('the card names the checks it says cannot be checked, instead of only counting them', function () {
  var rows = [rowWith({ roce5: ['na'], pledged: ['na'] })];
  var h = M.card(rows, ['roce5', 'pledged']);
  assert.ok(/<b>2<\/b> no free source can answer/.test(h), h);
  assert.ok(/Not possible, named: /.test(h), h);
  assert.ok(/Average ROCE 5 years above 15%/.test(h) && /Pledged shares below 5%/.test(h), h);
});

console.log(fails ? '\n' + fails + ' failed' : '\nall mv691 checks passed');
process.exit(fails ? 1 : 0);
