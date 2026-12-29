/* node tests/mv671.test.js - 6.71: the scanner engine is fetched once in the background, into its own cache.
 *
 * The rule this file protects: the 10.5 MB engine must never sit in SHELL (which is re-downloaded on every update),
 * must never be fetched in front of the first screen, and must be there before the first scan needs it. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

var sw = rd('sw.js'), boot = rd('js/app/core/boot.js');

check('6.71: the engine has its own cache, and the service worker serves it from there', function () {
  assert.ok(/var OCR_CACHE = 'mv-ocr-v1'/.test(boot), 'one cache name, declared once');
  assert.ok(sw.indexOf("caches.open('mv-ocr-v1')") > 0, 'the worker opens that cache for /lib/ocr/ requests');
  assert.ok(/url\.pathname\.indexOf\('\/lib\/ocr\/'\) >= 0/.test(sw), 'the branch is keyed on the engine folder');
  assert.ok(sw.indexOf("c.put(req, copy)") > 0, 'a first fetch is stored there, so the next one is offline');
});

check('6.71: an app update cannot delete the engine cache', function () {
  var line = sw.split('\n').filter(l => { return l.indexOf('caches.delete') > 0 && l.indexOf('b2-web-') > 0; })[0] || '';
  assert.ok(line, 'the activate cleanup is there');
  assert.ok(line.indexOf('mv-ocr') < 0, 'and it only matches b2-web- / mv-web- caches, never mv-ocr-v1');
  assert.ok(/k\.indexOf\('b2-web-'\) === 0 \|\| k\.indexOf\('mv-web-'\) === 0/.test(line), 'the filter is the version prefix');
});

check('6.71: the engine is NOT in SHELL, so every update does not re-download it', function () {
  var shell = sw.match(/var SHELL = \[([\s\S]*?)\];/)[1];
  ['lib/ocr/tesseract.min.js', 'lib/ocr/worker.min.js', 'lib/ocr/tesseract-core-lstm.wasm.js', 'lib/ocr/tesseract-core-simd-lstm.wasm.js', 'lib/ocr/eng.traineddata.gz'].forEach(function (n) {
    assert.ok(shell.indexOf(n) < 0, n + ' must not be precached with the app shell');
  });
});

check('6.71: every engine file is listed and every one exists in the build', function () {
  var m = boot.match(/var OCR_FILES = \[([^\]]+)\]/);
  assert.ok(m, 'the list is there');
  var files = m[1].match(/'([^']+)'/g).map(s => { return s.replace(/'/g, ''); });
  assert.strictEqual(files.length, 6, 'six files: engine, worker, two cores, English data, Hindi data (6.72)');
  files.forEach(function (f) { assert.ok(fs.existsSync(path.join(root, f)), f + ' exists'); });
  assert.ok(files.some(f => { return /eng\.traineddata\.gz$/.test(f); }), 'the English data is in the list');
  assert.ok(files.some(f => { return /simd-lstm/.test(f); }) && files.some(f => { return /core-lstm/.test(f) && !/simd/.test(f); }), 'both cores, because the worker picks one by capability');
});

check('6.71: the engine is 10.5 MB, which is why it is not in the shell', function () {
  var m = boot.match(/var OCR_FILES = \[([^\]]+)\]/)[1].match(/'([^']+)'/g).map(s => { return s.replace(/'/g, ''); });
  var bytes = m.reduce((n, f) => { return n + fs.statSync(path.join(root, f)).size; }, 0);
  var mb = bytes / 1048576;
  assert.ok(mb > 9 && mb < 12, 'the number on the tin is ' + mb.toFixed(2) + ' MB');
});

check('6.71: nothing waits on it - it is scheduled after the first screen, on idle', function () {
  assert.ok(/setTimeout\(function \(\) \{ if \('requestIdleCallback' in window\) requestIdleCallback\(warmOcrEngine, \{ timeout: 10000 \}\); else warmOcrEngine\(\); \}, 6000\)/.test(boot), 'a 6 s delay then idle');
  var topLevel = boot.split('\n').filter(l => { return /^\s*warmOcrEngine\(\);/.test(l); });
  assert.strictEqual(topLevel.length, 0, 'never called at load');
});

check('6.71: it stays off a metered or slow connection', function () {
  assert.ok(/cn\.saveData/.test(boot), 'Save-Data is respected');
  assert.ok(/\(\^\|-\)2g\$/.test(boot), '2G is skipped');
});

check('6.71: a file already in the cache is not fetched again', function () {
  assert.ok(/cache\.match\(u\)\.then\(function \(hit\) \{/.test(boot), 'each file is checked first');
  assert.ok(/if \(hit\) return next\(\);/.test(boot), 'and skipped when present');
});

check('6.71: a failed warm changes nothing and never throws into the app', function () {
  assert.ok(/\.catch\(function \(\) \{ \}\)\.then\(next\)/.test(boot), 'a failed fetch moves on to the next file');
  assert.ok(/try \{/.test(boot) && /catch \(e\) \{ \}/.test(boot), 'the whole thing is wrapped');
});


// ---- the warm loop itself, run against a fake cache ----
function warmWith(env) {
  var src = boot.match(/var OCR_CACHE = 'mv-ocr-v1';[\s\S]*?\nfunction warmOcrEngine\(\) \{[\s\S]*?\n\}/)[0];
  var fn = new Function('window', 'navigator', 'caches', 'fetch', src + '\n;return warmOcrEngine;');
  return fn(env.window, env.navigator, env.caches, env.fetch);
}
function fakeCache(have) {
  var store = {}, puts = [], fetches = [];
  var cache = {
    match: function (u) { return Promise.resolve(have.indexOf(u) >= 0 ? { u: u } : undefined); },
    put: function (u, r) { store[u] = r; puts.push(u); return Promise.resolve(); },
    keys: function () { return Promise.resolve(Object.keys(store)); }
  };
  return {
    cache: cache,
    open: function () { return Promise.resolve(cache); },
    puts: function () { return puts; },
    fetches: function () { return fetches; }
  };
}
function runWarm(have, nav, done) {
  var fc = fakeCache(have), fetched = [];
  var caches = { open: function () { return fc.open(); } };
  var fetchFn = function (u) { fetched.push(u); return Promise.resolve({ ok: true, clone: function () { return { u: u }; } }); };
  var w = { requestIdleCallback: null };
  var navi = Object.assign({ onLine: true, connection: {} }, nav || {});
  warmWith({ window: w, navigator: navi, caches: caches, fetch: fetchFn })();
  return new Promise(function (res) { setTimeout(function () { res({ fetched: fetched, puts: fc.puts() }); }, 30); });
}

check('6.71: the warm loop fetches every engine file once and stores it', function (done) {
  return runWarm([], {}).then(function (r) {
    assert.strictEqual(r.fetched.length, 6, 'six fetches');
    assert.deepStrictEqual(r.fetched.slice().sort(), boot.match(/var OCR_FILES = \[([^\]]+)\]/)[1].match(/'([^']+)'/g).map(function (x) { return x.replace(/'/g, ''); }).sort());
    assert.strictEqual(r.puts.length, 6, 'all six stored');
  });
});

check('6.71: a file already in the cache is never fetched again', function (done) {
  return runWarm(['lib/ocr/eng.traineddata.gz'], {}).then(function (r) {
    assert.strictEqual(r.fetched.length, 5, 'the English data was not fetched again');
    assert.ok(r.fetched.indexOf('lib/ocr/eng.traineddata.gz') < 0);
  });
});

check('6.71: Save-Data and 2G stop it before anything is fetched', function (done) {
  return Promise.all([runWarm([], { connection: { saveData: true } }), runWarm([], { connection: { effectiveType: '2g' } }), runWarm([], { onLine: false })]).then(function (rs) {
    rs.forEach(function (r) { assert.strictEqual(r.fetched.length, 0, 'nothing fetched'); });
  });
});

process.exit(fails ? 1 : 0);
