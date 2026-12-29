/* node tests/mv684.test.js - 6.84: a label is never a name.
 *
 * His real receipt prints "Name of Depositor" on one line and "MS INDIRADEVI DUGAR" on the next. The parser split the
 * label: "Name" was taken as the label and "of Depositor" as the person, so the form asked him "Who is of Depositor?"
 * and offered to create a new person by that name. That is the colon-as-"t" bug one layer up - a piece of a label
 * became a value.
 *
 * Now the whole label is the label: Name of Depositor / Name of the Depositor / Depositor Name / Account Holder /
 * Name of Account Holder, and the same for the nominee. The name is the rest of that line, or the value row under it.
 * A candidate made only of label words is refused and the field is left blank, so the form asks him to pick a person
 * instead of offering one called "of Depositor".
 */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var FP = require('../js/fdparse.js');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
function fixture(n) { return fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8'); }

// his receipt, as the scan read it: the label on its own line, the name on the line below
var HIS = ['Shriram Finance Limited', 'Name of Depositor', 'MS INDIRADEVI DUGAR', 'Customer ID : 10000000',
  'Deposit No. SFL-70060646', 'Date of Deposit Rate of interest Maturity Amount Date of Maturity',
  '09-12-2026 7.70% pia. *100714.00 09-12-2027', 'Nominee Name : Samriddhi R Dugar'].join('\n');
var h = FP.parseFdText(HIS);
check('his receipt: the holder is the person, not a piece of the label', function () {
  assert.strictEqual(h.holder, 'MS INDIRADEVI DUGAR');
});
check('his receipt: "of Depositor" is never a name', function () {
  assert.notStrictEqual(String(h.holder || '').toLowerCase(), 'of depositor');
  assert.ok(!/^(of|the)\b/i.test(String(h.holder || '')), 'holder: ' + h.holder);
});
check('his receipt: the nominee still reads, and is not the holder', function () {
  assert.strictEqual(h.nominee, 'Samriddhi R Dugar'); assert.notStrictEqual(h.nominee, h.holder);
});
check('his receipt: the rest of the receipt is unchanged', function () {
  assert.strictEqual(h.bank, 'Shriram Finance'); assert.strictEqual(h.fdNo, 'SFL-70060646');
  assert.strictEqual(h.rate, 7.7); assert.strictEqual(h.maturityAmount, 100714);
  assert.strictEqual(h.startDate.toDateString(), new Date(2026, 11, 9).toDateString());
});

// every wording of the holder label, with the name on the line below
[['Name of Depositor', 'MS INDIRADEVI DUGAR'], ['Name of the Depositor', 'MS INDIRADEVI DUGAR'],
  ['Name of Depositor:', 'MS INDIRADEVI DUGAR'], ['Name of Depositor t', 'MS INDIRADEVI DUGAR'],
  ['Depositor Name', 'MS INDIRADEVI DUGAR'], ['Account Holder', 'MS INDIRADEVI DUGAR'],
  ['Name of Account Holder', 'MS INDIRADEVI DUGAR'], ['Name', 'MS INDIRADEVI DUGAR'],
  ['CUSTOMER NAME', 'MS INDIRADEVI DUGAR'], ['Name.of.Depositor', 'MS INDIRADEVI DUGAR']].forEach(function (c) {
  check('holder label with the name below: ' + c[0], function () {
    assert.strictEqual(FP.parseFdText(c[0] + '\n' + c[1]).holder, c[1]);
  });
});
check('holder label and name on one line', function () {
  assert.strictEqual(FP.parseFdText('Name of Depositor : MS INDIRADEVI DUGAR').holder, 'MS INDIRADEVI DUGAR');
  assert.strictEqual(FP.parseFdText('Name of Depositor MS INDIRADEVI DUGAR').holder, 'MS INDIRADEVI DUGAR');
});

// a label is never a value
check('a label with nothing under it leaves the holder blank', function () {
  assert.ok(!FP.parseFdText('Name of Depositor').holder);
  assert.ok(!FP.parseFdText('Name of Depositor:').holder);
  assert.ok(!FP.parseFdText('Account Holder').holder);
});
check('a label followed by another field leaves the holder blank, not "of Depositor"', function () {
  assert.ok(!FP.parseFdText('Name of Depositor\nCustomer ID : 10000000\nDeposit No. SFL-70060646').holder);
});
check('the label words alone are never a name', function () {
  ['of Depositor', 'of the Depositor', 'the depositor', 'of Nominee', 'Account Holder', 'Name', 'Depositor Name'].forEach(function (x) {
    assert.ok(!FP.parseFdText('Name of Depositor\n' + x + '\nMaturity Value 60,000').holder, x);
  });
});

// the nominee reads its whole label too, and can never become the holder
check('nominee label with the name below it', function () {
  var r = FP.parseFdText('Name of Nominee\nSAMPLE DEVI');
  assert.strictEqual(r.nominee, 'Sample Devi'); assert.ok(!r.holder, 'holder should be blank, got ' + r.holder);
});
check('"Name of Nominee" does not make a holder called "of Nominee"', function () {
  var r = FP.parseFdText('Name of Nominee\nSAMPLE DEVI\nMaturity Value 60,000');
  assert.ok(!/nominee/i.test(String(r.holder || '')), 'holder: ' + r.holder);
  assert.ok(!r.holder);
});
check('"Nominee Name" is the nominee, not the holder', function () {
  var r = FP.parseFdText('Nominee Name : SAMPLE DEVI');
  assert.strictEqual(r.nominee, 'Sample Devi'); assert.ok(!r.holder);
});
check('a nominee of NIL / NA is not a person', function () {
  assert.ok(!FP.parseFdText('Nominee Name : NIL').nominee);
  assert.ok(!FP.parseFdText('Name of Nominee\nNA').nominee);
});

// the layouts that already worked still work
check('the label column layout (": MEERA DEVI SHARMA Mobile No …") still reads the holder', function () {
  var r = FP.parseFdText(['Union Bank of India', 'FIXED DEPOSIT DETAILS', 'Name', ': MEERA DEVI SHARMA Mobile No : 000000000025',
    'Maturity Amount | INR 471968.00'].join('\n'));
  assert.strictEqual(r.holder, 'MEERA DEVI SHARMA');
});
check('numbered customer names ("1)MEERA DEVI SHARMA 2) Mode of Operation:")', function () {
  var r = FP.parseFdText('A. Customer Name/s         1)MEERA DEVI SHARMA         2) Mode of Operation:         3) Scheme:');
  assert.strictEqual(r.holder, 'MEERA DEVI SHARMA');
});
check('his redacted real receipt still reads its holder', function () {
  var r = FP.parseFdText(fixture('fd-shriram-advice-ocr.txt'));
  assert.strictEqual(r.holder, 'MS SAMPLE DEVI'); assert.strictEqual(r.bank, 'Shriram Finance');
});
check('the constructed advices still read their holders', function () {
  assert.strictEqual(FP.parseFdText(fixture('fd-hdfc-advice-ocr.txt')).holder, 'MR SAMPLE KUMAR');
  assert.strictEqual(FP.parseFdText(fixture('fd-sbi-advice-ocr.txt')).holder, 'MR SAMPLE KUMAR');
  assert.strictEqual(FP.parseFdText(fixture('fd-nbfc-advice-ocr.txt')).holder, 'MR SAMPLE KUMAR');
});

// ---------- the duplicate check runs as the form is filled (6.84) ----------
var rd = function (f) { return fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); };
var SCAN = rd('js/app/portfolio/fdscan.js'), FORM = rd('js/app/portfolio/forms.js');
check('the form checks for a duplicate the moment the scan fills it', function () {
  assert.ok(/function fdLiveDup\(/.test(SCAN), 'fdLiveDup is defined');
  assert.ok(/st\.scanned = true;\s*\n\s*if \(typeof fdLiveDup === 'function'\) fdLiveDup\(body, h, st\.isNew !== false, st\);/.test(SCAN), 'the scan runs the check');
});
check('the check uses the same certainty rules as the Add-time refusal', function () {
  assert.ok(/C\.fdDuplicateIn\(S\.holdings, cand\)/.test(SCAN));
  assert.ok(/C\.fdDupUnknown\(cand, S\.holdings\)/.test(SCAN));   // 6.85: the stored FDs are part of the check
  assert.ok(/C\.fdDuplicateIn\(S\.holdings, h\)/.test(FORM), 'the Add-time backstop is still there');
});
check('it says the FD is already there, with the one that exists', function () {
  assert.ok(/This FD is already in the app/.test(SCAN));
  assert.ok(/dup\.fdNo/.test(SCAN) && /dup\.bank/.test(SCAN) && /dup\.principal/.test(SCAN) && /dup\.startDate/.test(SCAN));
});
check('the primary button opens the FD that is there, not Add', function () {
  assert.ok(/add\.style\.display = 'none'/.test(SCAN) && /open\.style\.display = ''/.test(SCAN), 'Add hidden, Open shown');
  assert.ok(/Open the existing FD/.test(SCAN));
  assert.ok(/openHolding\(dup\.id\)/.test(SCAN));
  assert.ok(/id="f_dupopen"/.test(FORM), 'the button exists in the form');
  assert.ok(/id="f_dupbanner"/.test(FORM), 'and the banner sits at the top of the form');
});
check('editing a field clears the warning and brings Add back', function () {
  assert.ok(/\['f_bank', 'f_fdno', 'f_p', 'f_start', 'f_mamt', 'f_rate', 'f_tm'\]\.forEach/.test(FORM), 'the fields are watched');
  assert.ok(/add\.style\.display = ''/.test(SCAN), 'Add comes back when it no longer matches');
});
check('a receipt it could not check says so in one line and still adds', function () {
  assert.ok(/Could not check for a duplicate/.test(SCAN));
  assert.ok(/unknown && \(cand\.fdNo \|\| cand\.principal > 0 \|\| cand\.startDate/.test(SCAN), 'when the check could not be made');
});
check('a renewal is exempt from the check', function () {
  assert.ok(/if \(!isNew \|\| \(h && h\.renewedFrom\)\)/.test(SCAN));
});

console.log(fails ? fails + ' check(s) failed' : 'all checks passed');
process.exit(fails ? 1 : 0);
