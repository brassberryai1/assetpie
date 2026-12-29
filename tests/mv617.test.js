/* node tests/mv617.test.js - 6.17: no Roman-script Hindi (Hinglish) in the app.
 * Amit (Dec 9, 2026): "Hinglish nahi, Hindi karo" - everything the app shows is proper Hindi in Devanagari or English.
 * Covers: both languages for every scan, Devanagari only in the Hindi lines, no Hinglish words left in any user-visible
 * string, the Language setting wiring, and the version bump. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
var Sc = require('../js/scans.js');

// Words that only exist in Roman-script Hindi (Hinglish). None of them may appear in a string the app shows.
// "Karta" (HUF manager) is a standard English term in Indian tax law and is deliberately not in this list.
var HL = /\b(yani|hai|hain|karo|karein|karna|karke|dekho|batao|accha|achha|nahi|nahin|zyada|jab|agar|lekin|abhi|kya|kyun|matlab|wala|wale|wali|jaisa|jaise|jaisi|bhav|bhau|paisa|paise|sabse|sirf|thoda|bahut|bohot|chhota|chhote|bada|bade|neeche|upar|kharid|kharidari|khareed|bech|becha|bechawali|bechne|chahiye|milega|milegi|hoga|hogi|hota|hoti|raha|rahi|gaya|gayi|padega|lagta|lagti|samajh|dhyan|poora|poori|naya|nayi|purana|jaldi|phir|toh|rukh|dabav|majboot|kamzor|lagataar|khula|khuli|guna|tezi|mandi|ishara|hafta|hafte|hafton|mahina|mahine|saal|hissa|hisse|kareeb|bilkul|paas|nazar|sambhal|sakta|sakti|sakte|kiya|hui|hua|hue|kijiye|dijiye|sahi|galat)\b/i;
var DEVA = /[\u0900-\u097F]/;

function stripComments(src) { return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''); }
function literals(src) {
  var out = [], m, STR = /'([^'\\\n]*(?:\\.[^'\\\n]*)*)'|"([^"\\\n]*(?:\\.[^"\\\n]*)*)"|`([^`]*)`/g;
  while ((m = STR.exec(src))) out.push(m[1] || m[2] || m[3] || '');
  return out;
}

check('every scan has a plain English line and a proper Hindi line', function () {
  assert.ok(Sc.HINTS_EN && Sc.HINTS_HI, 'both hint tables');
  Sc.SCANS.forEach(function (s) {
    var en = Sc.HINTS_EN[s[0]], hi = Sc.HINTS_HI[s[0]];
    assert.ok(typeof en === 'string' && en.length > 20 && en.length < 160, 'English line for ' + s[0]);
    assert.ok(typeof hi === 'string' && hi.length > 15 && hi.length < 160, 'Hindi line for ' + s[0]);
    assert.ok(DEVA.test(hi), 'Hindi line in Devanagari for ' + s[0]);
    assert.ok(!DEVA.test(en), 'English line stays in Latin script for ' + s[0]);
  });
  assert.strictEqual(Object.keys(Sc.HINTS_EN).length, Sc.SCANS.length, 'no extra English lines');
  assert.strictEqual(Object.keys(Sc.HINTS_HI).length, Sc.SCANS.length, 'no extra Hindi lines');
});

check('Scans.hint picks the language and falls back to English', function () {
  assert.strictEqual(Sc.hint('pdb', 'hi'), Sc.HINTS_HI.pdb);
  assert.strictEqual(Sc.hint('pdb', 'en'), Sc.HINTS_EN.pdb);
  assert.strictEqual(Sc.hint('pdb'), Sc.HINTS_EN.pdb, 'no language = English');
  assert.strictEqual(Sc.hint('pdb', 'fr'), Sc.HINTS_EN.pdb, 'unknown language = English');
  assert.strictEqual(Sc.hint('nope', 'hi'), '', 'unknown scan = empty line');
});

check('no Hinglish words in any user-visible string of the app', function () {
  var files = ['index.html', 'js/app.js', 'js/core.js', 'js/scans.js', 'js/signals.js', 'js/market.js', 'js/analytics.js',
    'js/pdfdocs.js', 'js/health.js', 'js/v5.js', 'js/themeopts.js', 'js/account.js', 'js/secure.js', 'js/config.js', 'js/net.js',
    'js/livedata.js', 'js/charts.js', 'js/holidays.js', 'js/recordcheck.js', 'js/fdparse.js', 'js/fdocr.js', 'js/fdgroup.js',
    'js/gsearch.js', 'js/stockanalysis.js', 'js/herochart.js', 'js/datacheck.js', 'js/foldtree.js', 'js/appname.js', 'js/barstore.js',
    'js/mflist.js', 'js/mfrating.js', 'js/sectors.js'];
  fs.readdirSync(path.join(root, 'js/app')).forEach(function (f) { if (/\.js$/.test(f)) files.push('js/app/' + f); });
  var bad = [];
  files.forEach(function (f) {
    var src = stripComments(rd(f));
    literals(src).forEach(function (s) {
      var m = s.match(HL);
      if (m) bad.push(f + ': "' + m[0] + '" in ' + s.slice(0, 90));
    });
  });
  assert.deepStrictEqual(bad, [], 'Hinglish left: ' + bad.slice(0, 5).join(' | '));
});

check('Language setting: default English, हिंदी on request, saved on the device', function () {
  var cm = rd('js/app/core/common.js');
  // 6.35: English is the default; only an explicit 'hi' renders Hindi
  assert.ok(/function appLang\(\) \{ return S && S\.settings && S\.settings\.lang === 'hi' \? 'hi' : 'en'; \}/.test(cm), 'appLang');
  assert.ok(/function setAppLang\(l\) \{ S\.settings\.lang = \(l === 'en' \? 'en' : 'hi'\); saveUi\(\); \}/.test(cm), 'setAppLang');
  var st = rd('js/app/system/settings.js');
  assert.ok(st.indexOf('id="appLang"') > 0, 'select in Settings');
  assert.ok(st.indexOf("option value=\"hi\"") > 0 && st.indexOf("option value=\"en\"") > 0, 'both options');
  assert.ok(/\$\('#appLang', body\)\.onchange = function \(\) \{ setAppLang\(this\.value\);/.test(st), 'onchange saves the choice');
  var sc = rd('js/app/research/scans.js');
  assert.ok(sc.indexOf('Scans.hint(SCN.sel, lg)') > 0 && sc.indexOf('lang="${lg}"') > 0, 'scan card uses the chosen language');
  assert.ok(rd('css/app.css').indexOf('.scn-hint[lang="hi"]') > 0, 'Devanagari font for the Hindi line');
  assert.ok(sc.indexOf('advance ya declines') < 0, 'no Roman-script Hindi left in the scan screen source');
});

check('version consistent across version.json, app.js and sw.js', function () {
  var v = JSON.parse(rd('version.json'));
  var ver = String(v.version);
  assert.ok(/^\d+\.\d+$/.test(ver), 'version.json version is a number like 7.66');
  assert.strictEqual(v.history[0].version, ver, 'history[0] is the live version');
  assert.ok(rd('js/app.js').indexOf("APP_VERSION = '" + ver + "'") > 0, 'APP_VERSION matches version.json');
  assert.ok(rd('sw.js').indexOf("var VERSION = 'b2-web-v" + ver + "'") > 0, 'sw.js VERSION matches version.json');
});

console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
