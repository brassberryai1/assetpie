/* node tests/mv7182.test.js - 7.182: a bhavcopy is stamped with the date its own rows carry, never the date the run
 * asked for.
 * Source of the defect: 25 Dec 2026 is an NSE holiday and there is no bhavcopy for it, but a request for
 * sec_bhavdata_full_25122026.csv answered with the 24 Dec file. The rows parsed, so the run published
 * "official close, 25 Dec" over 24 Dec's prices. A figure on his screen that is confidently wrong about its own day
 * is the one error he does not forgive, so this is pinned here.
 *
 * What is checked:
 *  - the date is read out of the file: DATE1 ("24-Dec-2026") and the UDIFF TradDt / BizDt ("2026-12-24")
 *  - a file whose rows are not the requested day is stamped with the rows' date, never the requested one
 *  - a file with no date in it is not used at all, so no requested date can be stamped onto it
 *  - the runner stamps eod.json from the file (date: stamp -> date: day.date), and official:true only on that path
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const rd = rel => fs.readFileSync(path.join(root, rel), 'utf8');

let n = 0, bad = 0;
function check(name, fn) {
  n++;
  try { fn(); console.log('ok   ' + name); }
  catch (e) { bad++; console.log('FAIL ' + name + ': ' + (e.stack || e.message)); }
}

// ---------- the pieces, lifted out of the runner ----------
const src = rd('tools/nse-data.mjs');
function lift(startMarker, endMarker) {
  const a = src.indexOf(startMarker);
  assert.ok(a > 0, 'found ' + startMarker);
  const b = src.indexOf(endMarker, a);
  assert.ok(b > a, 'found ' + endMarker);
  return src.slice(a, b);
}
const pieces = lift('const BHAV_MON =', '// 7.162: each session is tried against both archive names')
  + '\n' + lift('function parseBhav(txt) {', '\n// 7.162: each session');
const r2 = v => Math.round((+v || 0) * 100) / 100;
const env = new Function('r2', pieces + '\nreturn { bhavDate, bhavStamp, parseBhav };')(r2);
const { bhavDate, bhavStamp, parseBhav } = env;

// a file in the shape of sec_bhavdata_full, whose DATE1 column carries the session date
const csv = (dateCol, dateVal, rows) => {
  const head = 'SYMBOL,SERIES,' + dateCol + ',PREV_CLOSE,OPEN_PRICE,HIGH_PRICE,LOW_PRICE,LAST_PRICE,CLOSE_PRICE,AVG_PRICE,TTL_TRD_QNTY';
  const body = (rows || 3);
  let out = head;
  for (let i = 0; i < body; i++) out += '\nSYM' + i + ',EQ,' + dateVal + ',100,101,102,99,100.5,100.5,100.4,12345';
  return out;
};

// ---------- 1. the date is read out of the file ----------
check('the old bhavcopy date (24-Dec-2026) is read as 2026-12-24', function () {
  assert.strictEqual(bhavDate('24-Dec-2026'), '2026-12-24');
  assert.strictEqual(bhavDate('01-Jan-2027'), '2027-01-01');
});
check('the UDIFF date (2026-12-24) is read as it is', function () {
  assert.strictEqual(bhavDate('2026-12-24'), '2026-12-24');
  assert.strictEqual(bhavDate('2026-12-24T00:00:00'), '2026-12-24');
});
check('a column that is not a date is not mistaken for one', function () {
  assert.strictEqual(bhavDate('EQ'), '');
  assert.strictEqual(bhavDate(''), '');
});

// ---------- 2. the stamp is the rows' date, never the requested one ----------
check('a file whose rows are 24 Dec, asked for 25 Dec, is stamped 24 Dec', function () {
  const p = parseBhav(csv('DATE1', '24-Dec-2026'));
  assert.strictEqual(p.date, '2026-12-24', 'the file says its own date');
  assert.ok(p.rows.size >= 3, 'and its rows are read');
  assert.strictEqual(bhavStamp('2026-12-25', p.date), '2026-12-24');
  assert.notStrictEqual(bhavStamp('2026-12-25', p.date), '2026-12-25', 'never the requested date');
});
check('a UDIFF file is stamped from TradDt', function () {
  const p = parseBhav(csv('TradDt', '2026-12-24'));
  assert.strictEqual(p.date, '2026-12-24');
});
check('a file with no date column is never stamped with the requested date', function () {
  const noDate = 'SYMBOL,SERIES,PREV_CLOSE,OPEN_PRICE,HIGH_PRICE,LOW_PRICE,CLOSE_PRICE,TTL_TRD_QNTY,X\nA,EQ,1,1,1,1,1,1,1';
  const p = parseBhav(noDate);
  assert.strictEqual(p.date, '');
  assert.strictEqual(bhavStamp('2026-12-25', p.date), '', 'no date in the file means no stamp at all');
});
check('rows that disagree are stamped with the majority date', function () {
  const mixed = 'SYMBOL,SERIES,DATE1,PREV_CLOSE,OPEN_PRICE,HIGH_PRICE,LOW_PRICE,LAST_PRICE,CLOSE_PRICE,AVG_PRICE,TTL_TRD_QNTY'
    + '\nA,EQ,24-Dec-2026,1,1,1,1,1,1,1,1\nB,EQ,24-Dec-2026,1,1,1,1,1,1,1,1\nC,EQ,23-Dec-2026,1,1,1,1,1,1,1,1';
  assert.strictEqual(parseBhav(mixed).date, '2026-12-24');
});

// ---------- 3. the runner cannot stamp the requested date ----------
check('the fetch stamps the file date and never the requested one', function () {
  assert.ok(/const stamp = bhavStamp\(iso, parsed\.date\);/.test(src), 'the stamp comes from the parsed file');
  assert.ok(/if \(!stamp\) \{ console\.log\([^)]*no session date/.test(src), 'a file with no date is refused');
  assert.ok(/return \{ date: pick\.day\.date, requested: iso, rows: pick\.day\.rows, url: pick\.day\.url \};/.test(src), 'the day carries the file date');
  // 7.183: the file is handed on through the day picker, which prefers the asked-for day over a wrong-day file
  assert.ok(/const pick = pickBhavDay\(iso, tried\);/.test(src), 'the day is picked from every attempt');
  assert.ok(!/return \{ date: iso, rows, url \};/.test(src), 'the requested date is never handed on as the day');
});
check('eod.json is written from the day the file carries', function () {
  assert.ok(/date: day\.date, asOf: day\.date \+ 'T15:30:00\+05:30'/.test(src), 'the stamp is day.date');
  assert.ok(/let source = 'NSE bhavcopy', official = true;/.test(src), 'the bhavcopy path is the official one');
  assert.ok(/official = false;/.test(src), 'the live-feed fallback is never official');
});

// ---------- the end ----------
console.log('');
if (bad) { console.log(bad + ' of ' + n + ' checks failed'); process.exit(1); }
console.log('all ' + n + ' checks passed');
