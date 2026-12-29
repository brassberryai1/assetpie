/* node tests/mv685.test.js - 6.85: the duplicate check against FDs that were saved before the check existed.
 *
 * He scanned the same Shriram receipt twice and got no warning. 6.78, 6.80 and 6.82 had no duplicate check when the
 * first copy went in, so the stored record is whatever that build wrote - and the check only ever compared the deposit
 * number when the NEW receipt carried one. A stored FD with no number, or with the masked bank account in place of a
 * number (what the scan wrote before 6.80 fixed it), could never match, and the form said nothing at all.
 *
 * Now: the number decides it whenever both sides carry one (compared after stripping spaces, punctuation and case on
 * BOTH sides), a stored row with no usable number is matched on company + principal + deposit date, a row with a
 * different number is never matched that way, and when neither rule can be applied the form says the check could not
 * be made instead of staying silent.
 */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var C = require('../js/core.js');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
var rd = function (f) { return fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); };

// the record his receipt produces now
var NEW = { id: 'new', type: 'fd', bank: 'Shriram Finance', fdNo: 'SFL-70060646', principal: 93514, startDate: '2026-12-09', maturityAmount: 100714, rate: 7.7 };
// the shapes a stored FD can have: saved before 6.81 (no check), or with the masked account as its number (before 6.80)
var SAVED_678_NO_NUMBER = [{ id: 'a', type: 'fd', bank: 'Shriram Finance', principal: 93514, startDate: '2026-12-09', rate: 7.7, maturityAmount: 100714 }];
var SAVED_678_MASKED = [{ id: 'b', type: 'fd', bank: 'Shriram Finance', fdNo: 'OOXXXXXXXX4085', principal: 93514, startDate: '2026-12-09' }];
var SAVED_NUMBER = [{ id: 'c', type: 'fd', bank: 'Shriram Finance', fdNo: 'sfl / 70060646', principal: 93514, startDate: '2026-12-09' }];
var SAVED_OTHER_NUMBER = [{ id: 'd', type: 'fd', bank: 'Shriram Finance', fdNo: 'SFL-99999999', principal: 93514, startDate: '2026-12-09' }];

check('a stored FD with the same number in any spelling is the same FD', function () {
  var d = C.fdDuplicateIn(SAVED_NUMBER, NEW); assert.ok(d && d.id === 'c', 'matched: ' + (d && d.id));
});
check('a stored FD saved with no deposit number is matched on company + principal + deposit date', function () {
  var d = C.fdDuplicateIn(SAVED_678_NO_NUMBER, NEW); assert.ok(d && d.id === 'a', 'matched: ' + (d && d.id));
});
check('a stored FD saved with the masked bank account as its number is matched the same way', function () {
  var d = C.fdDuplicateIn(SAVED_678_MASKED, NEW); assert.ok(d && d.id === 'b', 'matched: ' + (d && d.id));
});
check('a stored FD with a different deposit number is a different FD, even with the same amounts', function () {
  assert.strictEqual(C.fdDuplicateIn(SAVED_OTHER_NUMBER, NEW), null);
});
check('a stored FD with no number and a different principal is not a match', function () {
  assert.strictEqual(C.fdDuplicateIn([{ id: 'x', type: 'fd', bank: 'Shriram Finance', principal: 93515, startDate: '2026-12-09' }], NEW), null);
});
check('a stored FD with no number and a different date is not a match', function () {
  assert.strictEqual(C.fdDuplicateIn([{ id: 'x', type: 'fd', bank: 'Shriram Finance', principal: 93514, startDate: '2026-12-10' }], NEW), null);
});
check('a stored FD with no number and a different company is not a match', function () {
  assert.strictEqual(C.fdDuplicateIn([{ id: 'x', type: 'fd', bank: 'Bajaj Finance', principal: 93514, startDate: '2026-12-09' }], NEW), null);
});
check('both sides are normalised: case, spaces, dots and slashes', function () {
  assert.ok(C.fdDuplicateIn([{ id: 'y', type: 'fd', fdNo: ' sfl.70060646 ' }], NEW));
  assert.ok(C.fdDuplicateIn([{ id: 'y', type: 'fd', fdNo: 'SFL70060646' }], { id: 'n', type: 'fd', fdNo: 'sfl-7006-0646' }));
});
check('a masked number on the NEW record is not a number either: the triple decides', function () {
  var d = C.fdDuplicateIn(SAVED_678_NO_NUMBER, { id: 'n', type: 'fd', bank: 'Shriram Finance', fdNo: 'OOXXXXXXXX4085', principal: 93514, startDate: '2026-12-09' });
  assert.ok(d && d.id === 'a', 'matched: ' + (d && d.id));
});
check('a receipt with no number at all still matches a numbered stored FD on the triple', function () {
  var d = C.fdDuplicateIn(SAVED_NUMBER, { id: 'n', type: 'fd', bank: 'Shriram Finance', principal: 93514, startDate: '2026-12-09' });
  assert.ok(d && d.id === 'c', 'matched: ' + (d && d.id));
});
check('a renewal is never matched: the caller skips the check for it', function () {
  var r = { id: 'n', type: 'fd', fdNo: 'SFL-70060646', renewedFrom: 'old', bank: 'Shriram Finance', principal: 93514, startDate: '2026-12-09' };
  assert.ok(C.fdDuplicateIn(SAVED_NUMBER, r), 'the core still reports the match; the form is what exempts a renewal');
  assert.ok(/h && h\.renewedFrom/.test(rd('js/app/portfolio/fdscan.js')), 'and the form does exempt it');
});

// ---------- when the check could not be made ----------
check('nothing to compare with: unknown', function () { assert.strictEqual(C.fdDupUnknown({ type: 'fd' }), true); });
check('a number but no triple, with a stored FD that has no number: unknown', function () {
  assert.strictEqual(C.fdDupUnknown({ type: 'fd', fdNo: 'SFL-70060646' }, SAVED_678_NO_NUMBER), true);
});
check('a number but no triple, every stored FD numbered: certain', function () {
  assert.strictEqual(C.fdDupUnknown({ type: 'fd', fdNo: 'SFL-70060646' }, SAVED_NUMBER), false);
});
check('a number and a triple, every stored FD numbered: certain', function () {
  assert.strictEqual(C.fdDupUnknown(NEW, SAVED_NUMBER), false);
});
check('a number and a triple, but a stored FD that carries neither: unknown', function () {
  assert.strictEqual(C.fdDupUnknown(NEW, [{ id: 'e', type: 'fd', bank: 'Shriram Finance' }]), true);
});
check('no number but a triple: certain (it compares against every row)', function () {
  assert.strictEqual(C.fdDupUnknown({ type: 'fd', bank: 'Shriram Finance', principal: 93514, startDate: '2026-12-09' }, SAVED_NUMBER), false);
});

// ---------- the form says so instead of staying silent ----------
var SCAN = rd('js/app/portfolio/fdscan.js'), FORM = rd('js/app/portfolio/forms.js');
check('the form passes the stored FDs to the check', function () {
  assert.ok(/C\.fdDupUnknown\(cand, S\.holdings\)/.test(SCAN), 'scan side');
  assert.ok(/C\.fdDupUnknown\(h, S\.holdings\)/.test(FORM), 'Add side');
});
check('the could-not-check line is not limited to a scan', function () {
  assert.ok(/unknown && \(cand\.fdNo \|\| cand\.principal > 0 \|\| cand\.startDate/.test(SCAN));
});
check('and the Add-time message still says it', function () {
  assert.ok(/could not check for a duplicate/.test(FORM));
});

// ---------- the cases 6.81 already covered must not change ----------
check('6.81 still: the same number in another spelling is the same FD', function () {
  assert.ok(C.fdDuplicateIn([{ id: 'z', type: 'fd', fdNo: 'SFL-70060646' }], { id: 'n', type: 'fd', fdNo: ' sfl/70060646 ' }));
});
check('6.81 still: a different number is a different FD', function () {
  assert.strictEqual(C.fdDuplicateIn([{ id: 'z', type: 'fd', fdNo: 'SFL-70060646' }], { id: 'n', type: 'fd', fdNo: 'SFL-70060647' }), null);
});
check('6.81 still: the same stock is never an FD duplicate', function () {
  assert.strictEqual(C.fdDuplicateIn([{ id: 's', type: 'stock', symbol: 'BPCL' }], NEW), null);
});

console.log(fails ? fails + ' check(s) failed' : 'all checks passed');
process.exit(fails ? 1 : 0);
