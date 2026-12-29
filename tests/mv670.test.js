/* node tests/mv670.test.js - 6.70: the ID scan reads a card however the photo is taken, and says what it did.
 *
 * Every card in this file is made up. No real person's name, number, date of birth or address appears here, and none
 * may be added: this file ships inside the zip. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

var src = rd('js/app/portfolio/profiles.js');
function load() {
  var stub = "var window={},document={getElementById:function(){return null;},querySelectorAll:function(){return [];},querySelector:function(){return null;},addEventListener:function(){}};"
    + "var S={persons:[],holdings:[],settings:{}};var C={uid:function(){return 'x';},fmtDate:function(x){return x;}};"
    + "var $=function(){return null;},$$=function(){return [];};function esc(x){return String(x);}function kv(){return '';}"
    + "function toast(){}function openSheet(){}function person(){return null;}function fmtLocal(){return '';}"
    + "function requirePin(){}function initials(){return '';}function entityBadge(){return '';}function txt(){return '';}"
    + "function inp(){return '';}function fld(){return '';}function confirmBox(){}function picker(){}function render(){}"
    + "function bi(a,b){return a;}var tab='';var HI=false;";
  var title = rd('js/app/core/common.js').match(/function titleCase\(s\)[^\n]*\n/)[0];
  return new Function(stub + '\n' + title + '\n' + src + '\n;return {parseIdDoc:parseIdDoc,idAddress:idAddress,isNameLineAny:isNameLineAny};')();
}
var API = load();

// ---- made-up cards ----
var FRONT = ['Government of India', 'TESTA KUMAR', 'DOB : 01/02/1990', 'Male', '2345 6789 0123'].join('\n');
var BACK_LABEL = ['Unique Identification Authority of India', 'Address: S/O Example Person, 12 Sample Road,', 'Model Town, Testpur City, Testpur,', 'Karnataka, 560001'].join('\n');
var BACK_NOLABEL = ['Unique Identification Authority of India', 'S/O Example Person, 12 Sample Road,', 'Model Town, Testpur City, Testpur,', 'Karnataka, 560001', 'Print Date: 01/01/2020'].join('\n');
var BACK_GARBLED = ['Unique Identification Authority of India', 'S/O Example Person, 12 Sample Road,', 'Model Town, Testpur City, Testpur,', 'Karnataka, 560001', 'Addre55: 5/0 Examp1e Pers0n, 12 Samp1e Road'].join('\n');

check('6.70: both sides in one photo are read, with the label intact', function () {
  var r = API.parseIdDoc(FRONT + '\n' + BACK_LABEL);
  assert.strictEqual(r.kind, 'aadhaar');
  assert.strictEqual(r.name, 'Testa Kumar');
  assert.strictEqual(r.dob, '1990-02-01');
  assert.strictEqual(r.gender, 'Male');
  assert.strictEqual(r.aadhaar, '234567890123');
  assert.strictEqual(r.address, '12 Sample Road, Model Town, Testpur City, Testpur, Karnataka, 560001');
});

check('6.70: the address is found when the "Address" label is missing', function () {
  var r = API.parseIdDoc(FRONT + '\n' + BACK_NOLABEL);
  assert.ok(r.address, 'an address was offered');
  assert.strictEqual(r.address, '12 Sample Road, Model Town, Testpur City, Testpur, Karnataka, 560001');
});

check('6.70: the address is found when the label is garbled', function () {
  var r = API.parseIdDoc(FRONT + '\n' + BACK_GARBLED);
  assert.ok(r.address, 'an address was offered');
  assert.ok(/12 Sample Road/.test(r.address), 'the block, not the garbled label: ' + r.address);
  assert.ok(!/^Unique Identification/.test(r.address), 'the card header is not part of the address');
});

check('6.70: a front-only photo reads the front and leaves the address empty, without inventing one', function () {
  var r = API.parseIdDoc(FRONT);
  assert.strictEqual(r.name, 'Testa Kumar');
  assert.strictEqual(r.aadhaar, '234567890123');
  assert.ok(!r.address, 'no address on the front, so none is offered');
});

check('6.70: a name in Devanagari is offered when that is the only name line', function () {
  var r = API.parseIdDoc(['भारत सरकार', 'परीक्षण कुमार', 'DOB : 01/02/1990', '2345 6789 0123'].join('\n'));
  assert.strictEqual(r.name, 'परीक्षण कुमार');
});

check('6.70: the government header is never taken as the name', function () {
  assert.strictEqual(API.isNameLineAny('भारत सरकार'), false);
  assert.strictEqual(API.isNameLineAny('Government of India'), false);
  assert.strictEqual(API.isNameLineAny('Testa Kumar'), true);
});

check('6.70: the address block never swallows the UIDAI header or a print date', function () {
  var lines = ['Unique Identification Authority of India', '12 Sample Road, Model Town,', 'Testpur, 560001', 'Print Date: 01/01/2020'];
  var a = API.idAddress(lines, lines.join(' '));
  assert.ok(/12 Sample Road/.test(a), a);
  assert.ok(!/Unique Identification/.test(a), 'no header');
});

check('6.70: a scan that read nothing says so on the sheet, and nothing is filled in', function () {
  assert.ok(/The scanner could not read this card/.test(src), 'the sheet says it in words');
  assert.ok(/found none of the fields/.test(src), 'and says that nothing was found');
  assert.ok(/Read ' \+ ocrLines \+ ' line/.test(src), 'a good scan reports how much it read and how many fields it found');
});

check('6.70: a scanner that could not run opens a sheet, not a toast that disappears', function () {
  assert.ok(/openSheet\('Scanner'/.test(src), 'a sheet titled Scanner');
  assert.ok(/Nothing has been filled in and nothing has been saved/.test(src), 'says the state plainly');
  assert.ok(/id="scRetry"/.test(src) && /id="scDoc"/.test(src), 'offers a retry and saving the card only');
});

check('6.70: both places that start a scan pass a retry back to their own picker', function () {
  var hits = src.match(/scanIdCard\(/g) || [];
  assert.ok(hits.length >= 4, 'the definition plus three call sites');
  assert.ok(/scanIdCard\(pid, fl, \(\) => \{/.test(src), 'the profile view passes its picker');
  assert.ok(/scanIdCard\(scanFor, f, \(\) => \{/.test(src), 'the profile list passes its picker');
});

check('6.70: the app source carries no card-shaped number', function () {
  // a real card's 12-digit number and its 6-digit PIN have no business in the source; the parser only ever sees them
  // at run time, in the text the OCR returns on the device
  assert.ok(!/\b\d{12}\b/.test(src), 'no 12-digit run in profiles.js');
  assert.ok(!/\b\d{6}\b/.test(src), 'no 6-digit run in profiles.js');
  assert.ok(!/[a-z0-9._%-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(src.replace(/help@uidai\.gov\.in/g, '')), 'no stray address');
});

process.exit(fails ? 1 : 0);
