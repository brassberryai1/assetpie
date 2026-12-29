/* node tests/mv673.test.js - 6.73: the scan that did nothing.
 *
 * Root cause: the Content-Security-Policy added in 6.36 has script-src without 'wasm-unsafe-eval', and Chrome refuses
 * to compile WebAssembly under it. Tesseract is WebAssembly, so its worker never started; createWorker's promise never
 * settled, so no progress, no error and no sheet ever appeared - on the Aadhaar scan and on the FD receipt scan alike.
 * The fix is the policy, plus a timeout so any future stall ends in a message. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

var html = rd('index.html'), scan = rd('js/app/portfolio/fdscan.js'), prof = rd('js/app/portfolio/profiles.js'), sw = rd('sw.js');

check('6.73: the policy allows WebAssembly, which the scanner is written in', function () {
  var csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  var script = csp.match(/script-src ([^;]+)/)[1];
  assert.ok(script.indexOf("'wasm-unsafe-eval'") >= 0, 'script-src carries wasm-unsafe-eval: ' + script);
});

check('6.73: and it still forbids JavaScript eval and inline script', function () {
  var csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  var script = csp.match(/script-src ([^;]+)/)[1];
  assert.ok(script.indexOf("'unsafe-eval'") < 0, 'no unsafe-eval');
  assert.ok(script.indexOf("'unsafe-inline'") < 0, 'no unsafe-inline');
  assert.ok(script.indexOf("'self'") >= 0, 'own scripts still allowed');
});

check('6.73: a worker that never starts ends in an error instead of nothing', function () {
  assert.ok(/function ocrTimeout\(p, ms, msg\)/.test(scan), 'a timeout wrapper');
  assert.ok(/ocrTimeout\(getOcrWorker\(\), 20000, 'The scanner did not start'\)/.test(scan), 'the worker gets 20 seconds');
  assert.ok(/ocrTimeout\(w\.recognize\(c\), 120000, 'The scanner stopped responding'\)/.test(scan), 'recognition gets two minutes');
});

check('6.73: a stalled scan does not wedge the next one', function () {
  assert.ok(/catch\(e => \{ ocrProg = null; ocrWorker = null; throw e; \}\)/.test(scan), 'the worker is dropped so the next scan starts a fresh one');
});

check('6.73: the reason is said in words a person can act on', function () {
  assert.ok(/WebAssembly was blocked/.test(scan), 'a blocked engine says so');
  assert.ok(/did not start within 20 seconds/.test(scan), 'a stall says so');
  assert.ok(/could not be downloaded/.test(scan), 'a download failure says so');
  assert.ok(/function ocrErrText\(e\)/.test(scan), 'one place that turns an error into that sentence');
});

check('6.73: both scans use that sentence - the ID sheet and the FD line', function () {
  assert.ok(/typeof ocrErrText === 'function'\) \? ocrErrText\(e\)/.test(prof), 'the ID review sheet');
  assert.ok(/typeof ocrErrText === 'function' \? ocrErrText\(e\) : e\.message/.test(scan), 'the FD receipt line');
});

check('6.73: the engine cache can never fail a request', function () {
  assert.ok(/caches\.open\('mv-ocr-v1'\)\.then\(c => c\.match\(req\)\)\.then\(hit => \{ return hit \|\| fetch\(req\); \}\)\.catch\(\(\) => fetch\(req\)\)/.test(sw), 'cache miss or cache error both fall through to the network');
  var branch = sw.split('\n').filter(l => { return l.indexOf("c.put(req, copy)") >= 0 && l.indexOf('ocr') >= 0; });
  assert.strictEqual(branch.length, 0, 'the worker no longer writes into that cache on a request');
});

check('6.73: every way a scan can fail ends in something on screen', function () {
  assert.ok(/openSheet\('Scanner'/.test(prof), 'the ID scan opens a sheet');
  assert.ok(/Nothing has been filled in and nothing has been saved/.test(prof), 'and says the state');
  assert.ok(/out\.textContent = `⚠️/.test(scan), 'the FD scan writes the reason into the sheet it is already in');
});

process.exit(fails ? 1 : 0);
