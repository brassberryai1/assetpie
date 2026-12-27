/* node tests/mv7167.test.js - 7.167: the evening NSE run retries a 200 that comes back with an empty body.
 * Source of the defect: the 24 Dec 2026 run. NSE's archive answered 200 and sent nothing; the fetch loop treated that
 * as a final answer and broke, so the one attempt was spent, the official close was never read, and the run fell
 * through to the live feed - the app then showed a close that was not the official close.
 * This test pulls fetchRes out of tools/nse-data.mjs and drives it with a stubbed fetch, so it checks the behaviour
 * rather than the wording of the code.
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
const asyncCheck = async (name, fn) => {
  n++;
  try { await fn(); console.log('ok   ' + name); }
  catch (e) { bad++; console.log('FAIL ' + name + ': ' + (e.stack || e.message)); }
};

// ---------- the fetch loop, lifted out of the runner ----------
const src = rd('tools/nse-data.mjs');
const from = src.indexOf('async function fetchRes(');
const to = src.indexOf('async function fetchText(');
assert.ok(from > 0 && to > from, 'fetchRes found in tools/nse-data.mjs');
const fetchResSrc = src.slice(from, to);

function makeFetchRes(queue) {
  const calls = { urls: [], logs: [] };
  const fetchStub = async url => {
    calls.urls.push(url);
    const next = queue.length > 1 ? queue.shift() : queue[0];
    return {
      ok: next.status >= 200 && next.status < 300,
      status: next.status,
      headers: { get: () => '' },
      arrayBuffer: async () => Uint8Array.from(Buffer.from(next.body || '')).buffer
    };
  };
  const make = new Function('UA', 'nseCookies', 'note', 'sleep', 'console', 'fetch', 'Buffer', 'AbortSignal', 'Date',
    fetchResSrc + '\nreturn fetchRes;');
  const noteStub = (res, url, bytes, ms, mode) => calls.logs.push('note HTTP ' + res.status + ', ' + bytes + ' bytes, ' + mode);
  const fn = make('test-agent', async () => '', noteStub, async () => { },
    { log: m => calls.logs.push(String(m)) }, fetchStub, Buffer, AbortSignal, Date);
  return { fn, calls };
}
const URL_A = 'https://nsearchives.nseindia.com/content/cm/BhavCopy_NSE_CM_0_0_0_20261224_F_0000.csv.zip';

(async () => {

  // ---------- 1. an empty 200 is retried, and the next answer is used ----------
  await asyncCheck('a 200 with an empty body is retried instead of ending the loop', async () => {
    const { fn, calls } = makeFetchRes([{ status: 200, body: '' }, { status: 200, body: 'SYMBOL,SERIES\nSBIN,EQ\n' }]);
    const got = await fn(URL_A, 2, null, false);
    assert.strictEqual(got.buf.toString('utf8'), 'SYMBOL,SERIES\nSBIN,EQ\n', 'the second answer is used');
    assert.strictEqual(calls.urls.length, 2, 'two attempts were made');
    assert.ok(calls.logs.some(l => /empty body/.test(l)), 'the log says an empty body was retried');
  });

  await asyncCheck('two empty 200s in a row use both tries and then fail loudly', async () => {
    const { fn, calls } = makeFetchRes([{ status: 200, body: '' }]);
    let err = null;
    try { await fn(URL_A, 2, null, false); } catch (e) { err = e; }
    assert.ok(err, 'it throws when every answer is empty');
    assert.ok(/200/.test(err.message), 'the error names the status: ' + err.message);
    assert.strictEqual(calls.urls.length, 2, 'both tries were used, not one');
  });

  // ---------- 2. the other retry rules still behave ----------
  await asyncCheck('403 and 429 are still retried', async () => {
    const a = makeFetchRes([{ status: 403, body: '' }]);
    let e1 = null; try { await a.fn(URL_A, 3, null, false); } catch (e) { e1 = e; }
    assert.ok(e1 && a.calls.urls.length === 3, '403 retried to the last try');
    const b = makeFetchRes([{ status: 429, body: '' }]);
    let e2 = null; try { await b.fn(URL_A, 3, null, false); } catch (e) { e2 = e; }
    assert.ok(e2 && b.calls.urls.length === 3, '429 retried to the last try');
  });

  await asyncCheck('a real client error is not retried', async () => {
    const { fn, calls } = makeFetchRes([{ status: 404, body: 'not here' }]);
    let err = null;
    try { await fn(URL_A, 3, null, false); } catch (e) { err = e; }
    assert.ok(err, 'it throws');
    assert.strictEqual(calls.urls.length, 1, 'one attempt only');
  });

  await asyncCheck('the run log still prints the status and the bytes on every attempt', async () => {
    const { fn, calls } = makeFetchRes([{ status: 200, body: '' }, { status: 200, body: 'x' }]);
    await fn(URL_A, 2, null, false);
    assert.ok(calls.logs.some(l => /HTTP 200, 0 bytes/.test(l)), 'status and bytes are logged: ' + JSON.stringify(calls.logs));
    assert.ok(calls.logs.some(l => /cookie/.test(l)), 'the cookie state is logged');
  });

  // ---------- 3. both archive names go through the same loop ----------
  check('both archive names are fetched through fetchRes', function () {
    const bhav = src.slice(src.indexOf('async function bhavForDay('), src.indexOf('async function latestBhavcopy('));
    assert.ok(/for \(const url of bhavUrls\(iso\)\)/.test(bhav), 'the loop walks both names');
    assert.ok(/await fetchRes\(url/.test(bhav), 'and each name is fetched through fetchRes');
  });

  // ---------- 4. the version ----------
  check('the version is the same in js/app.js, sw.js, version.json and README', function () {
    const v = JSON.parse(rd('version.json'));
    const esc = v.version.replace(/\./g, '\\.');
    assert.ok(new RegExp("var APP_VERSION = '" + esc + "';").test(rd('js/app.js')), 'APP_VERSION');
    assert.ok(new RegExp("var VERSION = 'b2-web-v" + esc + "';").test(rd('sw.js')), 'sw VERSION');
    assert.ok(new RegExp('^' + esc + ':').test(v.notes[0]), 'release note is first');
    assert.ok(new RegExp('^# MarketPulse Pro \\(web app\\) v' + esc + '$', 'm').test(rd('README.md')), 'README header');
    assert.ok(v.notes.some(x => /^7\.167:/.test(x)), 'the 7.167 note is in the history');
  });

  console.log(bad ? `\n${bad} of ${n} checks failed` : `all passed (${n})`);
  process.exit(bad ? 1 : 0);
})();
