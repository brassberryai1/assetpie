/* node tests/mv6103.test.js - 6.103: the Data check screen hands his holdings list over as plain text.
 *
 * He asked which companies in the app are not his. The list lives on his device, so nothing outside it can read it;
 * the screen now copies it. These checks pin the three things that make that copy trustworthy: every row is on it,
 * a blank prints as blank and never as a zero, and copying writes nothing.
 */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
var root = path.join(__dirname, '..');
var SC = fs.readFileSync(path.join(root, 'js/app/research/screener.js'), 'utf8');

var src = SC.match(/function dcCopyText\(rep\) \{[\s\S]*?\n\}/)[0];
var C = {
  fmtNum: function (n, d) { return (+n).toLocaleString('en-IN', { maximumFractionDigits: d || 0 }); },
  fmtINR: function (n) { return '\u20b9' + (+n).toLocaleString('en-IN', { maximumFractionDigits: 2 }); }
};
var dcBlank = function (v) { return v === null || v === undefined || v === ''; };
var dcCopyText = new Function('C', 'dcBlank', src + '; return dcCopyText;')(C, dcBlank);

function rep() {
  return {
    n: 3, shares: 900,
    rows: [
      { name: 'Data Patterns (India) Limited', symbol: 'DATAPATTNS', type: 'stock', isin: 'INE0IX101010', qty: 25, price: 2145.35, value: 53633.75, source: 'upstox' },
      { name: 'Trident Limited', symbol: 'TRIDENT', type: 'stock', isin: '', qty: 800, price: null, value: null, source: '' },
      { name: 'Some Fund', symbol: '', type: 'mf', isin: 'INF204K01', qty: 75, price: 42.5, value: 3187.5, source: 'pdf import' }
    ]
  };
}

check('every stored row is on the copied list, in order, with its own facts', function () {
  var t = dcCopyText(rep());
  var lines = t.split('\n');
  assert.ok(/MarketPulse Pro holdings list/.test(lines[0]), 'it says what it is');
  assert.ok(/3 rows stored on this device, 900 shares/.test(t), 'and how much it covers');
  assert.ok(/1\. Data Patterns \(India\) Limited \u00b7 DATAPATTNS \u00b7 stock \u00b7 INE0IX101010 \u00b7 25 shares/.test(t), 'row 1 carries name, symbol, type, ISIN and quantity');
  assert.ok(/source upstox/.test(t), 'and where the row came from');
  assert.ok(/2\. Trident Limited/.test(t) && /3\. Some Fund/.test(t), 'the other rows are there too');
});

check('a blank prints as blank, never as a zero', function () {
  var t = dcCopyText(rep());
  var trident = t.split('\n').filter(function (l) { return /Trident/.test(l); })[0];
  assert.ok(/ISIN blank/.test(trident), 'a missing ISIN says so');
  assert.ok(/no price/.test(trident), 'a missing price says so');
  assert.ok(/value blank/.test(trident), 'a missing value says so');
  assert.ok(/source not recorded/.test(trident), 'an unsaved source says so');
  assert.ok(!/\b0 shares\b/.test(trident), 'it must not print a quantity of zero for a real 800');
  assert.ok(!/\u20b90\b/.test(trident), 'and must not print a value of zero for a blank');
});

check('a blank quantity is named, not silently dropped', function () {
  var r = rep(); r.rows[1].qty = null;
  var line = dcCopyText(r).split('\n').filter(function (l) { return /Trident/.test(l); })[0];
  assert.ok(/quantity blank/.test(line), 'the row says the quantity is blank');
});

check('copying is a read: the text builder writes nothing', function () {
  assert.ok(!/setItem|localStorage|indexedDB|fetch\(/.test(src), 'no storage write and no network call in the builder');
  assert.ok(/changed nothing/.test(dcCopyText(rep())), 'and the list says so on itself');
});

check('the button is on the Data check screen and uses the clipboard with a fallback', function () {
  assert.ok(/id="dcCopy"/.test(SC), 'the button is drawn');
  assert.ok(/bi\('Copy the list'/.test(SC), 'and says what it does');
  assert.ok(/navigator\.clipboard\.writeText\(t\)\.then\(done, fallback\)/.test(SC), 'clipboard first');
  assert.ok(/document\.execCommand\('copy'\)/.test(SC), 'and a select-and-copy fallback when the clipboard is refused');
});

check('the two header buttons keep their words on one line, and drop to a second row when narrow', function () {
  var CSS = fs.readFileSync(path.join(root, 'css/app.css'), 'utf8');
  assert.ok(/\.scr-head \.btn \{ white-space: nowrap; flex: 0 0 auto; \}/.test(CSS), 'a header button never breaks its own label');
  assert.ok(/\.scr-head \.row\.between \{ flex-wrap: wrap; gap: 8px 10px; \}/.test(CSS), 'and the row wraps instead of squeezing them');
});

process.exit(fails ? 1 : 0);
