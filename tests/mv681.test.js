/* node tests/mv681.test.js - 6.81: the same FD cannot go in twice.
 *
 * He asked what happens if he scans one receipt twice. Before this build: nothing stopped it. The FD form pushed a new
 * holding with a fresh id, so a second scan made a second identical card and every FD total counted both - the FDs
 * screen, the portfolio breakdown, net worth and the interest at maturity - and the scan said only "Added".
 *
 * The rule now: an FD is identified by its own deposit number; a receipt that prints none is identified by company +
 * principal + deposit date together. A match adds nothing, is never merged or overwritten, and he is shown the FD that
 * is already there. A renewal is exempt, because it is a new FD on purpose and may carry the old number.
 */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var C = require('../js/core.js');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

var EXISTING = [
  { id: 'fd1', type: 'fd', bank: 'Shriram Finance', fdNo: 'SFL-70060646', principal: 93514, startDate: '2026-12-09', maturityAmount: 100714, rate: 7.7 },
  { id: 's1', type: 'stock', symbol: 'BPCL', qty: 94 },
  { id: 'fd2', type: 'fd', bank: 'HDFC Bank', fdNo: 'FD-2026-0001', principal: 200000, startDate: '2026-04-01' }
];

check('the same deposit number in another spelling is the same FD', function () {
  var d = C.fdDuplicateIn(EXISTING, { id: 'new', type: 'fd', fdNo: ' sfl/70060646 ' });
  assert.ok(d && d.id === 'fd1', 'matched: ' + (d && d.id));
});
check('a different deposit number is a different FD', function () {
  assert.strictEqual(C.fdDuplicateIn(EXISTING, { id: 'new', type: 'fd', fdNo: 'SFL-70060647' }), null);
});
check('no deposit number: company + principal + deposit date identifies it', function () {
  var d = C.fdDuplicateIn(EXISTING, { id: 'new', type: 'fd', bank: 'SHRI RAM  finance', principal: 93514, startDate: '2026-12-09' });
  assert.ok(d && d.id === 'fd1', 'matched: ' + (d && d.id));
});
check('no deposit number: a different amount is not the same FD', function () {
  assert.strictEqual(C.fdDuplicateIn(EXISTING, { id: 'new', type: 'fd', bank: 'Shriram Finance', principal: 93515, startDate: '2026-12-09' }), null);
});
check('no deposit number: a different date is not the same FD', function () {
  assert.strictEqual(C.fdDuplicateIn(EXISTING, { id: 'new', type: 'fd', bank: 'Shriram Finance', principal: 93514, startDate: '2026-12-10' }), null);
});
check('a holding that is not an FD is never matched', function () {
  assert.strictEqual(C.fdDuplicateIn(EXISTING, { id: 'new', type: 'stock', symbol: 'BPCL' }), null);
});
check('editing an FD does not match itself', function () {
  assert.strictEqual(C.fdDuplicateIn(EXISTING, { id: 'fd1', type: 'fd', fdNo: 'SFL-70060646' }), null);
});
check('two real FDs at the same bank stay two', function () {
  assert.strictEqual(C.fdDuplicateIn(EXISTING, { id: 'new', type: 'fd', bank: 'HDFC Bank', fdNo: 'FD-2026-0002', principal: 200000, startDate: '2026-04-01' }), null);
});

// the form must actually consult it, before it writes, and must not overwrite anything when it matches
var forms = rd('js/app/portfolio/forms.js');
check('the FD form checks for the duplicate before it saves', function () {
  var at = forms.indexOf("if (type === 'fd' && isNew && !h.renewedFrom)");
  assert.ok(at > 0, 'the guard is in the save path');
  var pushAt = forms.indexOf('S.holdings.push(h)', at);
  assert.ok(pushAt > at, 'and it runs before the holding is pushed');
  assert.ok(forms.slice(at, at + 900).indexOf('C.fdDuplicateIn(S.holdings, h)') > 0, 'it asks core for the match');
});
check('a match adds nothing and shows him the one already there', function () {
  var at = forms.indexOf("if (type === 'fd' && isNew && !h.renewedFrom)");
  var block = forms.slice(at, forms.indexOf('const i = S.holdings.findIndex', at));
  assert.ok(/return;/.test(block), 'the save stops');
  assert.ok(/openHolding\(dup\.id\)/.test(block), 'and offers the existing FD');
  assert.ok(/already in the app/.test(block), 'and says so plainly');
  assert.ok(!/S\.holdings\[i\] = h/.test(block) && !/S\.holdings\.push/.test(block), 'nothing is added or overwritten in that path');
});
check('a renewal is exempt: it is a new FD on purpose', function () {
  assert.ok(/!h\.renewedFrom/.test(forms), 'the guard skips a renewal');
});

// ---- his rule: a missing detail never blocks the add, and never gets guessed ----
check('a partly-read FD still adds: no principal, no tenure is not a refusal', function () {
  var at = forms.indexOf("} else if (type === 'fd') {");
  var block = forms.slice(at, forms.indexOf('// 2.8.2: the FD goes under', at));
  assert.ok(!/return toast\('Principal and tenure/.test(block), 'the old hard block is gone');
  assert.ok(/fdMissing\.push/.test(block), 'and what is missing is collected instead');
});
check('what it could not read is named, not filled in', function () {
  var at = forms.indexOf("} else if (type === 'fd') {");
  var block = forms.slice(at, forms.indexOf('// 2.8.2: the FD goes under', at));
  ['principal', 'tenure', 'institution', 'deposit date'].forEach(function (k) {
    assert.ok(block.indexOf("bi('" + k + "'") > 0, k + ' is named when blank');
  });
  assert.ok(!/h\.bank = g\('f_bank'\) \|\| /.test(block), 'nothing is invented for a blank institution');
});
check('a worked-out principal says it was worked out', function () {
  var at = forms.indexOf("} else if (type === 'fd') {");
  var block = forms.slice(at, forms.indexOf('// 2.8.2: the FD goes under', at));
  assert.ok(/h\.principalDerived = 1/.test(block), 'the derived figure is marked');
});
check('the check says when it could not be made', function () {
  assert.strictEqual(C.fdDupUnknown({ type: 'fd' }), true, 'nothing to match on');
  assert.strictEqual(C.fdDupUnknown({ type: 'fd', fdNo: 'SFL-1' }), false, 'a deposit number is enough');
  assert.strictEqual(C.fdDupUnknown({ type: 'fd', bank: 'Shriram Finance', principal: 93514, startDate: '2026-12-09' }), false, 'the triple is enough');
  assert.strictEqual(C.fdDupUnknown({ type: 'fd', bank: 'Shriram Finance', principal: 93514 }), true, 'a date missing means it cannot be certain');
  assert.ok(/could not check for a duplicate/.test(forms), 'and he is told in words');
});
check('adding or refusing never touches the FDs already there', function () {
  // the duplicate path only reads; the only writes in the save path are the new holding itself
  var at = forms.indexOf("if (type === 'fd' && isNew && !h.renewedFrom) {");
  var block = forms.slice(at, forms.indexOf('const i = S.holdings.findIndex', at));
  assert.ok(!/S\.holdings\s*\[[^\]]*\]\s*=/.test(block), 'no existing holding is reassigned');
  assert.ok(!/\.fdNo\s*=/.test(block) && !/\.bank\s*=/.test(block), 'no number or name is rewritten');
  assert.ok(!/splice|delete S\.holdings/.test(block), 'nothing is removed');
});
check('the scan says which fields it could not read', function () {
  var scan = rd('js/app/portfolio/fdscan.js');
  assert.ok(/Not read: /.test(scan), 'the line exists');
  ['institution', 'principal', 'tenure', 'rate', 'deposit date', 'maturity date', 'deposit number'].forEach(function (k) {
    assert.ok(scan.indexOf("bi('" + k + "'") > 0, k + ' can be named');
  });
  assert.ok(/the FD can be saved without them/.test(scan), 'and it says the add is not blocked');
});

if (fails) { console.log('\n' + fails + ' failed'); process.exit(1); }
console.log('\nall mv681 checks passed');
