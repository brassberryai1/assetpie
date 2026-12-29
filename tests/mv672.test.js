/* node tests/mv672.test.js - 6.72: Hindi data, and a scan that never waits for it. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path'), zlib = require('zlib');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

var boot = rd('js/app/core/boot.js'), scan = rd('js/app/portfolio/fdscan.js'), prof = rd('js/app/portfolio/profiles.js');

check('6.72: the Hindi data is in the build, and it is real traineddata', function () {
  var p = path.join(root, 'lib/ocr/hin.traineddata.gz');
  assert.ok(fs.existsSync(p), 'hin.traineddata.gz is there');
  var raw = zlib.gunzipSync(fs.readFileSync(p));
  assert.ok(raw.length > 800000, 'it decompresses to ' + raw.length + ' bytes');
  assert.strictEqual(raw.slice(0, 4).toString('hex'), '18000000', 'it carries the traineddata header');
  var mb = fs.statSync(p).size / 1048576;
  assert.ok(mb > 0.5 && mb < 2, 'and it is ' + mb.toFixed(2) + ' MB on disk');
});

check('6.72: Hindi is warmed last, so it can never hold up the English engine', function () {
  var files = boot.match(/var OCR_FILES = \[([^\]]+)\]/)[1].match(/'([^']+)'/g).map(function (s) { return s.replace(/'/g, ''); });
  assert.strictEqual(files[files.length - 1], 'lib/ocr/hin.traineddata.gz', 'last in the list');
  assert.strictEqual(files[0], 'lib/ocr/tesseract.min.js', 'the engine itself first');
});

// the language choice, run for real against a fake cache
function langsWith(hasHindi, opts) {
  opts = opts || {};
  var src = scan.match(/var ocrLangsUsed = 'eng';[\s\S]*?\nfunction ocrLangs\(\) \{[\s\S]*?\n\}/)[0];
  var caches = opts.noCaches ? undefined : { open: function () { return Promise.resolve({ match: function () { return Promise.resolve(hasHindi ? { ok: 1 } : undefined); } }); } };
  var win = opts.noCaches ? {} : { caches: caches };
  var fn = new Function('window', 'caches', 'OCR_CACHE', src + '\n;return ocrLangs;');
  return fn(win, caches, 'mv-ocr-v1')();
}

check('6.72: Hindi is used only when its data is already on the device', function (done) {
  return Promise.all([langsWith(true), langsWith(false), langsWith(false, { noCaches: true })]).then(function (r) {
    assert.strictEqual(r[0], 'eng+hin', 'cached: both languages');
    assert.strictEqual(r[1], 'eng', 'not cached: English only, and the scan runs');
    assert.strictEqual(r[2], 'eng', 'no cache support: English only, never a failure');
  });
});

check('6.72: the worker is created with the languages that were chosen', function () {
  assert.ok(/Promise\.all\(\[loadTesseract\(\), ocrLangs\(\)\]\)/.test(scan), 'engine and languages resolved together');
  assert.ok(/T\.createWorker\(langs, 1,/.test(scan), 'and handed to the worker');
  assert.ok(/ocrLangsUsed = langs;/.test(scan), 'remembered for the sheet');
});

check('6.72: the sheet says which languages it read with', function () {
  assert.ok(/const langWords = langs === 'eng\+hin' \? 'English \+ Hindi' : 'English only'/.test(prof), 'plain words');
  assert.ok(/Read ' \+ ocrLines \+ ' line' \+ \(ocrLines === 1 \? '' : 's'\) \+ ' with ' \+ esc\(langWords\)/.test(prof), 'on a good scan');
  assert.ok(/from the photo with ' \+ esc\(langWords\)/.test(prof), 'and on a scan that found nothing');
});

check('6.72: when Hindi is not there yet, the sheet says so and says it will be next time', function () {
  assert.ok(/Hindi data is still downloading, so a Devanagari line cannot be read yet; it will be next time\./.test(prof), 'the note is there');
  assert.ok(/langs === 'eng\+hin' \? '' : ' Hindi data/.test(prof), 'and it disappears once Hindi is loaded');
});

check('6.72: the engine is still fetched once, in the background, and nothing waits on it', function () {
  assert.ok(/requestIdleCallback\(warmOcrEngine, \{ timeout: 10000 \}\)/.test(boot), 'idle, after the first screen');
  assert.ok(!/SHELL[\s\S]{0,4000}hin\.traineddata/.test(rd('sw.js')), 'Hindi is not in the app shell');
});

process.exit(fails ? 1 : 0);
