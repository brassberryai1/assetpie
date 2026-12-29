/* node tests/mv621.test.js - 6.21: the 63 holdings Upstox could not price.
 * 1. a renamed ticker / broker short name / ETF short name resolves through its ISIN from a hand-checked table, so a
 *    similar-looking name can never become a wrong rupee figure;
 * 2. an Upstox reply is matched however it names the scrip, and a scrip a long reply left out is asked for once more;
 * 3. the unpriced list is kept on the device with each identifier and reason, so it can be produced again.
 * The resolution tests run the shipped core.js and the shipped alias table. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
function fnText(src, name) {
  var i = src.indexOf('function ' + name + '(');
  if (i < 0) throw new Error(name + ' not found');
  var d = 0;
  for (var k = src.indexOf('{', i); k < src.length; k++) {
    if (src[k] === '{') d++;
    else if (src[k] === '}') { d--; if (!d) return src.slice(i, k + 1); }
  }
  throw new Error(name + ' is not closed');
}

// the alias table is a browser file: load it into this context so core.js sees window.SYM_ALIAS (it reads globalThis)
vm.runInThisContext(rd('js/app/portfolio/symalias.js'), { filename: 'symalias.js' });
var C = require('../js/core.js');

check('a renamed ticker resolves to the live ISIN, not to a similar name', function () {
  var li = C.listedInfo('WELSPUNIND');
  assert.ok(li, 'WELSPUNIND resolves');
  assert.strictEqual(li.isin, 'INE192B01031', 'the unchanged ISIN of Welspun India / Welspun Living');
  assert.strictEqual(li.nse, 'WELSPUNLIV', 'today\'s NSE symbol');
  assert.strictEqual(li.alias, true, 'and it is marked as an alias');
  assert.strictEqual(C.yahooSymbol('WELSPUNIND'), 'WELSPUNLIV.NS', 'the public route follows it too');
});

check('a six-character imported symbol and two ETF short names resolve', function () {
  assert.strictEqual(C.listedInfo('UNIINF').isin, 'INE481Z01011');
  assert.strictEqual(C.listedInfo('UNIINF').nse, 'UNIINFO');
  assert.strictEqual(C.yahooSymbol('UNIINF'), 'UNIINFO.NS');
  assert.strictEqual(C.listedInfo('NIFTYAXIS').isin, 'INF846K01W98');
  assert.strictEqual(C.yahooSymbol('NIFTYAXIS'), 'NIFTYAXIS.NS');
  assert.strictEqual(C.listedInfo('ICICISILVE').isin, 'INF109KC1Y56');
  assert.strictEqual(C.yahooSymbol('ICICISILVE'), 'SILVERIETF.NS');
});

check('the same rows are found from the ISIN side, which is the Upstox key', function () {
  assert.strictEqual(C.yahooSymbol('INF109KC1Y56'), 'SILVERIETF.NS', 'ETF ISIN -> its Yahoo ticker');
  assert.strictEqual(C.yahooSymbol('ine192b01031'), 'WELSPUNLIV.NS', 'any case');
  assert.strictEqual(C.listedInfo('INE192B01031').nse, 'WELSPUNLIV');
});

check('an identifier that is not in the table stays unresolved on purpose', function () {
  ['KINAIR', 'MOSBAE', 'OPTCIR', 'RELCAP', 'SINPLA', 'ICICIPRUDENTIAL', 'MERLIN'].forEach(function (s) {
    assert.strictEqual(C.listedInfo(s), null, s + ' must not be guessed');
  });
  assert.strictEqual(C.yahooSymbol('KINAIR'), 'KINAIR.NS', 'the symbol is left exactly as imported');
});

check('no alias can point at a dead ISIN or an odd Yahoo symbol', function () {
  var T = global.SYM_ALIAS;
  Object.keys(T).forEach(function (k) {
    assert.ok(/^IN[A-Z0-9]{9}\d$/.test(T[k].isin), k + ' has a well-formed ISIN');
    assert.ok(/\.(NS|BO)$/.test(T[k].y), k + ' has a Yahoo symbol');
    assert.ok(String(T[k].name || '').length > 3, k + ' says which company it is');
  });
  assert.ok(Object.keys(T).length <= 12, 'a short hand-checked table, not a name matcher');
});

check('an Upstox reply is matched in the pipe form, the reply key form and the symbol form', function () {
  var src = rd('js/app/market/upstox.js');
  var picker = eval('(' + fnText(src, 'picker') + ')');
  var byKey = { 'NSE_EQ|INE182D01020': 'MARATHON.NS' };
  var p = picker(byKey, { MARATHON: 'MARATHON.NS' });
  assert.strictEqual(p('NSE_EQ|INE182D01020', 'NSE_EQ:MARATHON'), 'MARATHON.NS', 'the key we sent');
  assert.strictEqual(p('NSE_EQ:INE182D01020', ''), 'MARATHON.NS', 'the reply names it with a colon');
  assert.strictEqual(p('NSE_EQ:MARATHON', 'NSE_EQ:MARATHON'), 'MARATHON.NS', 'the reply names it by symbol');
  assert.strictEqual(p('NSE_EQ|INE999Z01099', 'NSE_EQ:NOSUCH'), '', 'an unknown scrip stays unknown');
});

check('a scrip a long reply left out is asked for once more, and only when the batch did answer', function () {
  var src = rd('js/app/market/upstox.js');
  assert.ok(/const miss = keys\.filter\(k => byKey\[k\] && !answered\[byKey\[k\]\]\);/.test(src), 'the missing keys are collected');
  assert.ok(/if \(!miss\.length \|\| miss\.length === keys\.length\) return;/.test(src), 'no retry when nothing came back at all');
  assert.ok(/return request\('\/v3\/market-quote\/ltp\?' \+ qs\)\.then\(t => \{/.test(src), 'the second ask is a single ltp request');
  assert.ok(/answered\[ys\] = 1;/.test(src), 'and an answer marks the scrip as answered');
});

check('every unpriced row names the identifier it asked about', function () {
  var src = rd('js/app/market/upstox.js');
  assert.ok(/out\.errors\[x\.ys\] = 'No quote for ' \+ String\(ks\[0\]\)\.split\('\|'\)\.pop\(\)/.test(src), 'the ISIN is in the reason');
  var isinOf = function () { return ''; };
  var whyNoKey = eval('(' + fnText(src, 'whyNoKey') + ')');
  assert.ok(/KINAIR is not/.test(whyNoKey({ symbol: 'KINAIR' })), 'and the symbol is in the no-key reason');
  assert.ok(/NSE \/ BSE list/.test(whyNoKey({ symbol: 'KINAIR' })));
});

check('the unpriced list is kept on the device with ISIN, name and reason', function () {
  var src = rd('js/app/market/prices.js');
  assert.ok(/function logMiss\(ys, h, why\)/.test(src), 'logMiss');
  assert.ok(/S\.pxMiss = S\.pxMiss \|\| \{\};/.test(src), 'saved in the app state');
  assert.ok(/id: isin,/.test(src) && /name: String\(\(h && h\.name\) \|\| prev\.name \|\| ''\)/.test(src), 'identifier and name');
  assert.ok(/if \(keys\.length > 300\)/.test(src), 'capped');
  assert.ok(/clearMiss\(ys\); \}\);/.test(src), 'a priced holding drops out of the list');
  assert.ok(/Object\.keys\(S\.pxMiss \|\| \{\}\)\.forEach\(ys => \{/.test(src), 'the saved list is shown again after a reload');
  assert.ok(/\[r\.sym, r\.id \|\| '-', r\.name \|\| '-', r\.why\]\.join\(' \| '\)/.test(src), 'the copy text carries symbol | ISIN | name | reason');
  assert.ok(/This list is kept on this device/.test(src), 'and the sheet says so');
});

check('the alias table loads before the price code, in the page and in the offline cache', function () {
  var html = rd('index.html');
  var a = html.indexOf('js/app/portfolio/symalias.js'), b = html.indexOf('js/app/market/prices.js');
  assert.ok(a > 0, 'index.html loads the alias table');
  assert.ok(a < b, 'before prices.js');
  var sw = rd('sw.js');
  assert.ok(sw.indexOf("'js/app/portfolio/symalias.js'") > 0, 'the service worker caches it');
  assert.ok(sw.indexOf("'js/app/portfolio/symalias.js'") < sw.indexOf("'js/app/market/prices.js'"), 'in that order');
});

check('no picture in the app can be saved by pressing and holding it', function () {
  var css = rd('css/layout-dial.css');
  var i = css.indexOf('img { -webkit-touch-callout: none');
  assert.ok(i > 0, 'the picture rule is in layout-dial.css');
  var rule = css.slice(i, css.indexOf('}', i));
  assert.ok(/pointer-events:\s*none/.test(rule), 'a picture takes no press, so no image menu can open on it');
  assert.ok(/-webkit-touch-callout:\s*none/.test(rule), 'and no save sheet on a long press');
  assert.ok(/-webkit-user-drag:\s*none/.test(rule), 'and it cannot be dragged out');
  assert.ok(/-webkit-user-select:\s*none/.test(rule), 'and it cannot be selected');
  var boot = rd('js/app/core/boot.js');
  assert.ok(boot.indexOf("document.addEventListener('contextmenu'") > 0, 'the image menu is refused too');
  assert.ok(/contextmenu', e => \{ const t = e\.target; if \(t && \(t\.tagName === 'IMG' \|\| \(t\.closest && t\.closest\('picture'\)\)\)\) e\.preventDefault\(\); \}, true\)/.test(boot), 'on a picture or its picture wrapper, in the capture phase');
  assert.ok(/dragstart', e => \{ if \(e\.target && e\.target\.tagName === 'IMG'\) e\.preventDefault\(\); \}, true\)/.test(boot), 'and a drag of a picture');
});

check('the only files the app writes are the ones a labelled button asks for', function () {
  var out = [];
  (function walk(dir) {
    fs.readdirSync(dir).forEach(function (f) {
      var p = path.join(dir, f), st = fs.statSync(p);
      if (st.isDirectory()) { if (f !== 'lib') walk(p); return; }
      if (!/\.js$/.test(f)) return;
      fs.readFileSync(p, 'utf8').split('\n').forEach(function (line, n) { if (/\.download\s*=/.test(line)) out.push(path.relative(root, p)); });
    });
  })(path.join(root, 'js'));
  var uniq = out.filter(function (v, i, a) { return a.indexOf(v) === i; }).sort();
  assert.deepStrictEqual(uniq, ['js/app.js', 'js/app/core/app.js', 'js/app/portfolio/profiles.js', 'js/app/core/shell.js'], 'an anchor with download exists only in the save helpers');
  assert.ok(out.length >= 3, 'save helpers present');
  var cover = rd('js/app/core/cover.js');
  assert.ok(cover.indexOf("localStorage.setItem('fp_cover_p'") > 0, 'a photo picked as the cover stays on the device');
  assert.ok(!/\.download\s*=|saveFile\(|downloadBlob\(|navigator\.share|toBlob\(|showSaveFilePicker/.test(cover), 'and is never written out as a file');
  var v5 = rd('js/app/core/v5.js');
  var bg = v5.slice(v5.indexOf('function openBgPicker('), v5.indexOf('// ---------- Home: quick card'));
  assert.ok(bg.length > 200, 'the background picker was found');
  assert.ok(!/\.download\s*=|saveFile\(|downloadBlob\(|navigator\.share|toBlob\(/.test(bg), 'the background picker only sets a key');
  var html = rd('index.html');
  assert.ok(!/share_target|file_handlers/.test(html + rd('manifest.webmanifest')), 'the app is not a share or file-handler target');
});

check('every save or share control says in Hindi what it saves', function () {
  var need = [
    ['js/app/portfolio/downloads.js', ["bi('⬇ Download all · one PDF'", "bi('📊 Excel workbook'", "bi('📤 Share all'", "bi('⬇ PDF'"]],
    ['js/app/system/settings.js', ["bi('Download encrypted backup (.dpbk)'", "bi('Share encrypted backup'", "bi('Download backup (JSON)'", "bi('Share / save to Drive or WhatsApp'", "bi('Export holdings (CSV)'"]],
    ['js/app/portfolio/profiles.js', ["bi('⬇ Save'", "bi('⬇ Download'"]],
    ['js/app/research/scans.js', ["bi('Export CSV'"]],
    ['js/app/system/acctui.js', ["bi('⬇ Download'"]],
    ['js/app/system/reminders.js', ["bi('Export all FD maturities (.ics)'"]],
    ['js/app/core/shell.js', ["bi('Download this table as CSV'", "bi('Download this table as Excel'"]]
  ];
  need.forEach(function (pair) {
    var src = rd(pair[0]);
    pair[1].forEach(function (t) { assert.ok(src.indexOf(t) >= 0, pair[0] + ' labels ' + t); });
  });
  var bi = rd('js/app/core/common.js');
  assert.ok(/function bi\(en, hi\) \{ return appLang\(\) === 'hi' \? hi : en; \}/.test(bi), 'bi() picks the language');
});

check('the 6.21 note tells him the gallery copies stop', function () {
  var v = JSON.parse(rd('version.json'));
  assert.ok(/gallery/.test(JSON.stringify(v.notes)) || /gallery/.test(JSON.stringify(v.history)), 'the release note covers it');
  assert.ok(/gallery/.test(JSON.stringify(v.history)), 'and the history entry');
  assert.ok(/gallery/.test(rd('README.md')), 'README');
  assert.ok(/private photos/.test(rd('UPLOAD-GUIDE.txt')), 'the guide keeps photos out of the repository');
});

check('version matches everywhere, release notes and guide', function () {
  var v = JSON.parse(rd('version.json'));
  assert.ok(v.version && v.history[0].version === v.version, 'version.json history[0]');
  assert.ok(/delisted/.test(JSON.stringify(v.history.filter(h => h.version === '6.21'))), 'the 6.21 note explains the dead identifiers');
  assert.ok(rd('js/app.js').indexOf("var APP_VERSION = '" + v.version + "'") > 0);
  assert.ok(rd('sw.js').indexOf("var VERSION = 'b2-web-v" + v.version + "'") > 0);
  assert.ok(rd('README.md').indexOf('# MarketPulse Pro (web app) v' + v.version) === 0, 'README title');
  assert.ok(rd('README.md').indexOf('## New in ') > 0, 'README release notes');
  var g = rd('UPLOAD-GUIDE.txt');
  assert.ok(g.indexOf('MarketPulse Pro ') === 0 && g.indexOf('marketpulse-pro') > 0 && /"version": "\d+\.\d+"/.test(g), 'upload guide');
});

console.log(fails ? ('\n' + fails + ' failed') : '\nall passed');
process.exit(fails ? 1 : 0);
