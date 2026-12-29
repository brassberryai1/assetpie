/* node tests/mv6105.test.js - 6.105: the warm open is quick, the first open keeps the brand moment.
 *
 * He asked for the app to open instantly with the last prices on screen. The prices were already cached and already
 * carried an "as of" time; what was slow was the cover, held 3.2 seconds on every open whether or not the first
 * screen was already painted behind it.
 */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
var root = path.join(__dirname, '..');
var SHELL = fs.readFileSync(path.join(root, 'js/app/core/shell.js'), 'utf8');

check('a warm open does not hold the cover for the full brand moment', function () {
  var src = SHELL.match(/function splashHoldMs\(firstRun\) \{[^\n]*\n/)[0];
  var fn = new Function(src + '; return splashHoldMs;')();
  assert.strictEqual(fn(true), 3200, 'a first open, with nothing stored, keeps the full cover');
  assert.strictEqual(fn(false), 600, 'a returning device is past the cover in under a second');
});

check('the cover reads the device state, not a fixed number', function () {
  assert.ok(/firstRun = !\(window\.CACHE && CACHE\.lastRefresh\)/.test(SHELL), 'it looks at whether prices were ever refreshed');
  assert.ok(/splashHoldMs\(firstRun\) - \(Date\.now\(\) - t0\)/.test(SHELL), 'and the wait is built from it');
  assert.ok(!/Math\.max\(0, 3200 - \(Date\.now\(\) - t0\)\)/.test(SHELL), 'the old fixed 3.2 seconds is gone');
});

check('the last prices and their time were already on the card, and still are', function () {
  assert.ok(/newest price /.test(SHELL), 'the card prints the newest price time');
  assert.ok(/ageText\(t\)/.test(SHELL), 'with its age');
  assert.ok(/at last known price/.test(SHELL), 'and a row priced from cache says so');
});

process.exit(fails ? 1 : 0);
