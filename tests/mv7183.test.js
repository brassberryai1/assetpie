/* node tests/mv7183.test.js - 7.183: never let a price wear the word official when the app cannot stand behind it.
 *
 * Two fail-open gaps left in 7.182:
 *  1. js/app/market/nseclose-7-162.js official() returned true when no eod object was loaded - the one state where the screen
 *     knows least could still call a figure the exchange's official close. It now fails closed: no file, not official,
 *     and the strip says the day's close has not been fetched.
 *  2. tools/nse-data.mjs stamped a wrong-day file honestly but still used it for the day that was asked for, without
 *     trying the next archive name. On 25 Dec 2026 that is how 24 Dec rows were served at all. Now every archive name
 *     for the asked day is tried first, and a wrong-day file is only settled for when none of them has the right day.
 *
 * What is checked:
 *  - official() is false with no eod object, false when the file says official:false, false when the source is not the
 *    bhavcopy, and true only for the bhavcopy file
 *  - the strip says "close not fetched" when nothing is loaded, and is left exactly as it was when the close is official
 *  - a wrong-date payload is not used when a later URL answers with the right date
 *  - with only wrong-date payloads the newest is used, with its own date, never the requested one
 *  - the runner collects the attempts and hands on the picked day, not the last stamp it saw
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const rd = rel => fs.readFileSync(path.join(root, rel), 'utf8');

let n = 0, bad = 0;
function check(name, fn) {
  n++;
  try { fn(); console.log('ok   ' + name); }
  catch (e) { bad++; console.log('FAIL ' + name + ': ' + (e.stack || e.message)); }
}

// ---------- the real nseclose file, run against a stub window ----------
const closeSrc = rd('js/app/market/nseclose-7-162.js');
function loadClose(eodObj, base) {
  // base is what the app's own strip and helpers look like before this file wraps them. The context's global object
  // is the window, the way it is in a browser, so the file's bare NseData / esc resolve as they do on the page.
  const sandbox = { console: console, Math: Math, String: String, Date: Date, RegExp: RegExp, esc: function (s) { return String(s); } };
  sandbox.window = sandbox;
  sandbox.NseData = { state: function () { return { eod: eodObj }; } };
  Object.assign(sandbox, base || {});
  vm.runInNewContext(closeSrc, sandbox);
  return sandbox;
}
const bhavcopy = { official: true, src: 'NSE bhavcopy', date: '2026-12-24', asOf: '2026-12-24T15:30:00+05:30' };

// ---------- 1. official() fails closed ----------
check('official() is false when no eod object is loaded', function () {
  const w = loadClose(null);
  assert.strictEqual(w.NseClose.official(), false, 'no file means not official');
});
check('official() is true only for the bhavcopy file that says so', function () {
  assert.strictEqual(loadClose(bhavcopy).NseClose.official(), true);
});
check('official() is false when the file says official:false', function () {
  assert.strictEqual(loadClose({ official: false, src: 'NSE bhavcopy', date: '2026-12-24' }).NseClose.official(), false);
});
check('official() is false when the source is the live feed', function () {
  assert.strictEqual(loadClose({ official: true, src: 'NSE live feed', date: '2026-12-24' }).NseClose.official(), false);
});

// ---------- 2. the strip says the close has not been fetched ----------
check('with nothing loaded the strip says the close has not been fetched', function () {
  // what the base strip prints on a first open: no close date, because there is no eod file to name one
  const w = loadClose(null, { snapText: function () { return 'v7.183 · 3 holdings · not fetched yet'; } });
  const out = w.snapText();
  assert.ok(/close not fetched/.test(out), 'the strip says the close has not been fetched, got: ' + out);
  assert.ok(!/official close/i.test(out), 'and claims nothing about an official close');
  assert.ok(!/live feed/i.test(out), 'and does not claim the prices came from the live feed either');
});
check('with an official close the strip is left exactly as it was', function () {
  const line = 'v7.183 · 3 holdings · close 24 Dec · fetched 4:02 pm';
  const w = loadClose(bhavcopy, { snapText: function () { return line; } });
  assert.strictEqual(w.snapText(), line);
});
check('with a non-official close the strip still names the close as unavailable', function () {
  const w = loadClose({ official: false, src: 'NSE live feed', date: '2026-12-24' }, { snapText: function () { return 'v7.183 · 3 holdings · close 24 Dec'; } });
  const out = w.snapText();
  assert.ok(/close 24 Dec unavailable/.test(out), 'got: ' + out);
  assert.ok(/not the official close/.test(out), 'got: ' + out);
});

// ---------- 3. the day picker: a wrong-day file never beats a right-day file ----------
const src = rd('tools/nse-data.mjs');
function lift(startMarker, endMarker) {
  const a = src.indexOf(startMarker);
  assert.ok(a > 0, 'found ' + startMarker);
  const b = src.indexOf(endMarker, a);
  assert.ok(b > a, 'found ' + endMarker);
  return src.slice(a, b);
}
const pieces = lift('function pickBhavDay(', '\n// 7.162: each session');
const pickBhavDay = new Function(pieces + '\nreturn pickBhavDay;')();
const rowsOf = k => { const m = new Map(); for (let i = 0; i < k; i++) m.set('SYM' + i, {}); return m; };

check('a wrong-date payload is not used when a later URL answers with the right date', function () {
  const tried = [
    { url: 'https://example/old-name-25122026.csv', rows: rowsOf(120), date: '2026-12-24' },
    { url: 'https://example/udiff-20261225.zip', rows: rowsOf(130), date: '2026-12-25' }
  ];
  const pick = pickBhavDay('2026-12-25', tried);
  assert.strictEqual(pick.exact, true, 'the right day was found');
  assert.strictEqual(pick.day.date, '2026-12-25', 'the right day is the one used');
  assert.strictEqual(pick.day.url, 'https://example/udiff-20261225.zip', 'and it is the later URL that supplied it');
});
check('the right date wins even when it arrives first and a wrong one follows', function () {
  const tried = [
    { url: 'a', rows: rowsOf(120), date: '2026-12-25' },
    { url: 'b', rows: rowsOf(120), date: '2026-12-24' }
  ];
  assert.strictEqual(pickBhavDay('2026-12-25', tried).day.date, '2026-12-25');
});
check('with only wrong-date payloads the newest is used, with its own date', function () {
  const tried = [
    { url: 'a', rows: rowsOf(120), date: '2026-12-23' },
    { url: 'b', rows: rowsOf(120), date: '2026-12-24' }
  ];
  const pick = pickBhavDay('2026-12-25', tried);
  assert.strictEqual(pick.exact, false, 'not the day that was asked for');
  assert.strictEqual(pick.day.date, '2026-12-24', 'the newest session on offer');
  assert.notStrictEqual(pick.day.date, '2026-12-25', 'never the requested date');
});
check('nothing usable means no day at all', function () {
  assert.strictEqual(pickBhavDay('2026-12-25', []).day, null);
  assert.strictEqual(pickBhavDay('2026-12-25', [{ url: 'a', rows: rowsOf(0), date: '2026-12-24' }]).day, null);
  assert.strictEqual(pickBhavDay('2026-12-25', [{ url: 'a', rows: rowsOf(120), date: '' }]).day, null);
});

// ---------- 4. the runner uses the picker, not the last stamp it saw ----------
check('bhavForDay collects every attempt and hands on the picked day', function () {
  assert.ok(/const tried = \[\];/.test(src), 'the attempts are collected');
  assert.ok(/tried\.push\(\{ url, rows, date: stamp \}\);/.test(src), 'each usable attempt is kept');
  assert.ok(/if \(stamp === iso\) break;/.test(src), 'the asked-for day stops the search');
  assert.ok(/const pick = pickBhavDay\(iso, tried\);/.test(src), 'the picker decides');
  assert.ok(/return \{ date: pick\.day\.date, requested: iso, rows: pick\.day\.rows, url: pick\.day\.url \};/.test(src), 'the picked day is handed on');
  assert.ok(!/return \{ date: stamp, requested: iso, rows, url \};/.test(src), 'a wrong-day file is no longer returned on sight');
  assert.ok(!/return \{ date: iso, rows, url \};/.test(src), 'the requested date is never handed on as the day');
});
check('a wrong-day file is only settled for after every archive name was tried', function () {
  const loop = src.slice(src.indexOf('async function bhavForDay'), src.indexOf('async function latestBhavcopy'));
  assert.ok(loop.indexOf('for (const url of bhavUrls(iso))') < loop.indexOf('pickBhavDay(iso, tried)'), 'the loop runs first');
  assert.ok(/no file for ' \+ iso \+ '; using the ' \+ pick\.day\.date \+ ' file as it stands/.test(loop), 'and the fallback says so');
});

// ---------- the end ----------
console.log('');
if (bad) { console.log(bad + ' of ' + n + ' checks failed'); process.exit(1); }
console.log('all ' + n + ' checks passed');
