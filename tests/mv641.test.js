/* node tests/mv641.test.js - 6.46: the correction build.
 *  1. the dial ring is back exactly as 6.39 had it (ddSpin / ddSweep, same timings, same off switches)
 *  2. the refresh button is a star that blinks only while prices are actually being fetched
 *  3. the drawer label rule applies at every viewport width, not only under 480 px
 * plus the 6.46 version sync and the identifiers that carry saved data. */
'use strict';
var fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');
function rd(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
function assert(c, m) { if (!c) throw new Error(m || 'assertion failed'); }

var late = rd('css/layout-dial.css');
var app = rd('css/app.css');
var html = rd('index.html');
var prices = rd('js/app/market/prices.js');
var boot = rd('js/app/core/boot.js');
var nav = rd('js/app/core/nav.js');

check('1. the dial ring turns again, exactly as 6.39 had it', function () {
  assert(/@keyframes ddSpin \{ to \{ transform: rotate\(360deg\); \} \}/.test(late), 'ddSpin is back');
  assert(/body\.layout-dial \.dial-disc::after[^{]*\{[^}]*animation: ddSpin 6s linear infinite; will-change: transform;/.test(late), 'the dial ring, 6 s linear, infinite');
  assert(/html\[data-theme="lavpill"\] body\.layout-dial \.dd-clock::after[^{]*\{[^}]*animation: ddSpin 6s linear infinite; will-change: transform;/.test(late), 'the Lavender Pill clock ring, same timing');
  assert(/@keyframes ddSweep \{ to \{ --sw: 360deg; \} \}/.test(late), 'ddSweep is back');
  assert(/html\[data-theme="mintarc"\] body\.layout-dial \.dial-disc::after[^{]*\{[^}]*animation: ddSweep 5s linear infinite; will-change: auto;/.test(late), 'the Mint Arc highlight sweeps again, 5 s');
  assert(late.indexOf('ddGlow') < 0, 'the glow from 6.40 is gone');
  assert(/@media \(prefers-reduced-motion: reduce\) \{ body\.layout-dial \.dial-disc::after, body\.layout-dial \.dd-clock::after \{ animation: none !important; \} \}/.test(late), 'reduced motion still stops it');
  assert(/html\.no-blur body\.layout-dial \.dial-disc::after, html\.no-blur body\.layout-dial \.dd-clock::after \{ animation: none !important; \}/.test(late), 'and low-end phones too');
});

check('2. the refresh button is a star, not the circular arrow', function () {
  var m = html.match(/<button class="icon-btn" id="btnRefresh"[^>]*>([\s\S]*?)<\/button>/);
  assert(m, 'the button is there');
  assert(/aria-label="Refresh prices"/.test(m[0]), 'aria-label kept');
  assert(/title="Refresh prices"/.test(m[0]), 'title added, same words');
  assert(/class="rf-star"/.test(m[0]), 'the icon is marked as the star');
  assert(/<path fill="currentColor" d="M12 2\.4/.test(m[0]), 'a drawn star path, not an emoji');
  assert(m[0].indexOf('A7.95 7.95 0 0 0 12 4') < 0, 'the circular arrow path is gone');
  assert(/width="22" height="22"/.test(m[0]), 'same icon size as before');
});

check('2. it blinks only while prices are actually being fetched', function () {
  assert(/\.icon-btn\.spin svg \{ animation: refreshBlink 1s ease-in-out infinite; \}/.test(app), 'the blink hangs off the same .spin class');
  assert(/@keyframes refreshBlink \{ 0%, 100% \{ opacity: 1; \} 50% \{ opacity: \.2; \} \}/.test(app), 'a blink, not a spin');
  assert(app.indexOf('.icon-btn.spin svg { animation: spin') < 0, 'the rotation is gone from the refresh icon');
  assert(/\$\('#btnRefresh'\)\.classList\.add\('spin'\)/.test(prices), 'the class is added in the fetch path only');
  assert(/\$\('#btnRefresh'\)\.classList\.remove\('spin'\)/.test(prices), 'and removed when the fetch finishes');
  assert(/\$\('#btnRefresh'\)\.onclick = /.test(boot), 'tapping it still starts a refresh');
});

check('2. no blink under reduced motion, and the tap target is unchanged', function () {
  assert(/@media \(prefers-reduced-motion: reduce\) \{ \.icon-btn\.spin svg \{ animation: none !important; opacity: 1; \} \}/.test(app), 'the star stays still');
  assert(/\.icon-btn \{ border: 0; background: var\(--card\); width: 40px; height: 40px;/.test(app), 'the button keeps its own size; only the icon inside changed');
});

check('3. the drawer label rule is not tied to a viewport width', function () {
  assert(late.indexOf('@media (max-width: 480px)') < 0, 'the phone-only wrapper is gone');
  assert(/#drawer button\[data-tab\] > span:not\(\.pin-btn\)[^{]*\{[^}]*flex: 1 1 auto !important; min-width: 0 !important; white-space: nowrap !important/.test(late), 'the label takes the room on one line at any width');
  assert(/#drawer \.pin-btn \{[^}]*flex: 0 0 20px !important; width: 20px !important/.test(late), 'the pin is a fixed 20 px');
  assert(/#drawer \.nav-chev, #drawer \.cz-chev \{[^}]*flex: 0 0 22px !important/.test(late), 'the chevron is a fixed 22 px');
  assert(/@media \(max-width: 360px\) \{ #drawer \.drawer-rp-h small \{ font-size: 10px/.test(late), 'the smallest phones still get the smaller hint');
  assert(nav.indexOf('All reports<small>Movers, volume +') > 0, 'the hint is short enough for the narrowest drawer');
});

check('the identifiers that carry saved data did not move', function () {
  assert(rd('js/app.js').indexOf("var STATE_KEY = 'fp_state_v1'") > 0, 'the saved-state key');
  assert(rd('js/config.js').indexOf("DRIVE_FILE: 'dugar-portfolio.enc'") > 0, 'the Drive file name');
  assert(rd('js/secure.js').indexOf("'dugar-enc'") > 0, 'the encryption envelope tag');
  assert(rd('sw.js').indexOf("k.indexOf('b2-web-') === 0") > 0, 'the service-worker cache prefix');
  assert(rd('js/appname.js').indexOf("const DEFAULT_NAME = 'MarketPulse Pro'") > 0, 'the display name');
});

check('version 6.47 everywhere, with this build in the notes', function () {
  var v = JSON.parse(rd('version.json'));
  assert(/^\d+\.\d+$/.test(v.version), 'version.json');
  assert(v.history[0].version === v.version, 'history carries it first');
  var notes = ((v.history.find(function (x) { return x.version === '6.49'; }) || {}).notes || [''])[0];
  assert(/MarketPulse Pro/.test(notes), 'the note names the app');
  assert(/MarketPulse Pro/.test(notes) && notes.length > 200, 'and says what changed');
  assert(rd('js/app.js').indexOf("var APP_VERSION = '" + v.version + "'") > 0, 'APP_VERSION');
  assert(rd('sw.js').indexOf("var VERSION = 'b2-web-v" + v.version + "'") > 0, 'sw.js VERSION');
  assert(rd('README.md').indexOf('# MarketPulse Pro (web app) v' + v.version) === 0, 'README title');
  assert(/## New in \d+\.\d+/.test(rd('README.md')), 'README release notes');
  var g = rd('UPLOAD-GUIDE.txt');
  assert(/^MarketPulse Pro \d+\.\d+/.test(g), 'UPLOAD-GUIDE header');
  assert(/"version": "\d+\.\d+"/.test(g), 'UPLOAD-GUIDE version line');
});

if (fails) { console.log('\n' + fails + ' check(s) failed'); process.exit(1); }
console.log('\nall 6.47 checks passed');
