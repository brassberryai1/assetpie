/* node tests/mv698c.test.js - 6.98: the comparison bars, and the holdings weight donut.
 *
 * The two things that could quietly go wrong here: a bar whose length disagrees with the fraction printed beside it,
 * and a donut whose slices do not add up to the value it says it is a share of. Both are checked on numbers, not on
 * whether the markup looks plausible.
 */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
var root = path.join(__dirname, '..');
var SCR = fs.readFileSync(path.join(root, 'js/app/research/screener.js'), 'utf8');
var HOL = fs.readFileSync(path.join(root, 'js/app/portfolio/holdings.js'), 'utf8');

function grab(src, re) { var m = src.match(re); assert.ok(m, 'missing ' + re); return m[0]; }

var escStub = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
var biStub = function (en) { return en; };

var barsCode = grab(SCR, /function scrCompareBarsHtml\(rows\) \{[\s\S]*?\n\}/);
var bars = new Function('esc', 'bi', barsCode + '; return scrCompareBarsHtml;')(escStub, biStub);

function row(sym, pass, checked) { return { symbol: sym, name: sym + ' Ltd', pass: pass, checked: checked }; }

check('a company that could not be scored is not drawn as a zero bar', function () {
  var h = bars([row('A', 11, 11), row('B', 0, 0), row('C', 5, 10)]);
  assert.ok(!/cmpsym">B</.test(h), 'B has no checkable test and must not appear');
  assert.ok(/cmpsym">A</.test(h) && /cmpsym">C</.test(h));
});

check('the bar length is the fraction beside it, to the tenth of a percent', function () {
  var h = bars([row('A', 11, 11), row('B', 9, 10), row('C', 1, 3)]);
  assert.ok(/cmpsym">A<\/span><span class="cmpbar"><i style="width:100%"><\/i><\/span><b class="cmppc">100%<\/b><span class="cmpfr">11\/11</.test(h), h);
  assert.ok(/width:90%/.test(h) && /90%<\/b><span class="cmpfr">9\/10</.test(h));
  assert.ok(/width:33\.3%/.test(h) && /33%<\/b><span class="cmpfr">1\/3</.test(h));
});

check('the bars are ordered best first, and no company appears twice', function () {
  var h = bars([row('LOW', 2, 10), row('TOP', 10, 10), row('MID', 5, 10)]);
  var order = (h.match(/cmpsym">([A-Z]+)</g) || []).map(function (x) { return x.slice(8, -1); });
  assert.deepStrictEqual(order, ['TOP', 'MID', 'LOW']);
  assert.strictEqual(new Set(order).size, order.length);
});

check('one company alone draws no comparison at all', function () {
  assert.strictEqual(bars([row('ONLY', 5, 5)]), '');
  assert.strictEqual(bars([]), '');
});

check('the fraction is printed, so a percentage on few checks cannot read as a strong one', function () {
  var h = bars([row('A', 3, 3), row('B', 9, 14)]);
  assert.ok(/cmpfr">3\/3</.test(h) && /cmpfr">9\/14</.test(h));
  assert.ok(/read the fraction, not only the percentage/.test(h));
});

// ---- the holdings weight donut -------------------------------------------------------------------------------
var Cstub = { fmtShort: function (v) { return '₹' + Math.round(v).toLocaleString('en-IN'); } };
var donutStub = function (parts, size) { return '<svg data-parts="' + parts.map(function (p) { return p.cls + ':' + p.n; }).join(',') + '"></svg>'; };
var donutCode = grab(HOL, /function weightDonutHtml\(rows, total, deadVal\) \{[\s\S]*?\n\}/) + '\n' + grab(HOL, /function holdLabel\(r\) \{[\s\S]*?\n\}/);
var donut = new Function('esc', 'C', 'chartDonut', donutCode + '; return weightDonutHtml;')(escStub, Cstub, donutStub);

function hold(name, value) { return { name: name, value: value }; }

check('the donut keeps the six biggest and folds the rest into one "others" slice', function () {
  var rows = [], v = 100;
  for (var i = 1; i <= 9; i++) { rows.push(hold('H' + i, v)); v -= 5; }
  var h = donut(rows, rows.reduce(function (a, r) { return a + r.value; }, 0));
  assert.ok(/w1:/.test(h) && /w6:/.test(h), 'six named slices');
  assert.ok(/w7:/.test(h), 'one others slice');
  assert.ok(/3 others/.test(h), 'others is named by count');
});

check('the slices add up to the total the text says they are a share of', function () {
  var rows = [hold('A', 500), hold('B', 300), hold('C', 200)];
  var total = 1000;
  var h = donut(rows, total);
  var nums = (h.match(/data-parts="([^"]+)"/)[1]).split(',').map(function (x) { return +x.split(':')[1]; });
  assert.strictEqual(nums.reduce(function (a, b) { return a + b; }, 0), total);
  assert.ok(/50\.0%/.test(h) && /30\.0%/.test(h) && /20\.0%/.test(h));
});

check('a holding too small to print is shown as <0.1%, not as 0.0%', function () {
  var h = donut([hold('BIG', 1000000), hold('TINY', 10)], 1000010);
  assert.ok(/<0\.1%/.test(h));
});

check('the denominator is stated, and it is the value of the rows on screen', function () {
  var h = donut([hold('A', 500), hold('B', 500)], 1000);
  assert.ok(/value of the 2 rows this screen is showing/.test(h));
  assert.ok(/Change the chips above and these weights follow/.test(h));
});

check('no value, no donut - an empty ring is not drawn', function () {
  assert.strictEqual(donut([], 0), '');
  assert.strictEqual(donut([hold('A', 0)], 0), '');
});

console.log(fails ? '\n' + fails + ' failed' : '\nall mv698c checks passed');
process.exit(fails ? 1 : 0);
