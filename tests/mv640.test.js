/* node tests/mv640.test.js - 6.40: Rajiv's three phone fixes.
 *  1. drawer labels fit at phone width (no wrapping, no mid-word break, no label running over its card)
 *  2. the star is gone: the side-panel opener is a plain thin handle with the same tap target
 *  3. the dial ring glows in place instead of spinning round
 * plus the 6.40 version sync and the compatibility identifiers that must not move. */
'use strict';
var fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');
function rd(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
function assert(c, m) { if (!c) throw new Error(m || 'assertion failed'); }

var late = rd('css/layout-dial.css');
var nav = rd('js/app/core/nav.js');
var app = rd('css/app.css');

check('1. the drawer label gets the room, and the small controls stop growing', function () {
  var m = late.match(/#drawer button\[data-tab\] > span:not\(\.pin-btn\)[^{]*\{[^}]*\}/);
  assert(m, 'the label rule is there (6.46 took it out of the phone-only media query)');
  assert(/white-space: nowrap/.test(m[0]), 'the label stays on one line');
  assert(/flex: 1 1 auto !important; min-width: 0 !important/.test(m[0]), 'and takes what is left');
  assert(/#drawer \.pin-btn \{[^}]*flex: 0 0 20px !important; width: 20px !important/.test(late), 'the pin no longer grows');
  assert(/#drawer \.nav-chev, #drawer \.cz-chev \{[^}]*flex: 0 0 22px !important/.test(late), 'the chevron has a fixed size');
});

check('1. the All reports hint stays inside its card', function () {
  assert(/#drawer \.drawer-rp-h small \{[^}]*white-space: nowrap; overflow: hidden; text-overflow: ellipsis/.test(late), 'one line, clipped only if it ever overflows');
  assert(nav.indexOf('All reports<small>Movers, volume +') > 0, 'and the hint is short enough to fit the narrowest drawer');
  assert(/#drawer \.drawer-rp-h \.grow \{ min-width: 0 !important; \}/.test(late), 'the header can shrink around it');
  assert(nav.indexOf('= side panel</small>') < 0, 'the long hint is gone');
  assert(/Movers, volume \+' \+ \(ds\.length - 3\) \+ '</.test(nav), 'it still says how many more reports there are');
});

check('2. the star is gone and a plain handle takes its place', function () {
  assert(/html body \.side-panel \.sp-tab::before \{ content: none !important; \}/.test(late), 'the star shape is not drawn');
  assert(/html body \.side-panel \.sp-tab \{[^}]*width: 5px !important; height: 56px !important/.test(late), 'a thin handle instead');
  assert(/html body \.side-panel \.sp-tab \{[^}]*animation: none !important/.test(late), 'and it does not move');
  assert(/html body \.side-panel \.sp-tab \{[^}]*box-shadow: none !important/.test(late), 'no glow of its own');
  assert(late.indexOf('clip-path: polygon') < 0, 'no replacement ornament');
  assert(late.indexOf('\u2728') < 0 && late.indexOf('\u2605') < 0 && late.indexOf('\u2b50') < 0, 'no star character either');
});

check('2. the tap target is the same as before', function () {
  assert(/\.sp-tab::after \{ content: ''; position: absolute; inset: -12px; \}/.test(app), 'the finger target from app.css still applies');
  assert(/html body \.side-panel \.sp-tab::after \{ inset: -12px -20px !important; \}/.test(late), 'and the thin handle keeps a 45 px wide target, not a 29 px one');
  assert(/\$\('#spTab', box\)\.onclick/.test(nav), 'and tapping the handle still opens and closes the panel');
});

check('3. the dial ring was put back exactly as 6.39 had it (6.46: he meant the refresh button, not this)', function () {
  assert(/@keyframes ddSpin \{ to \{ transform: rotate\(360deg\); \} \}/.test(late), 'ddSpin is back');
  assert(/body\.layout-dial \.dial-disc::after[^{]*\{[^}]*animation: ddSpin 6s linear infinite/.test(late), 'the dial ring turns again, 6 s linear');
  assert(/html\[data-theme="lavpill"\] body\.layout-dial \.dd-clock::after[^{]*\{[^}]*animation: ddSpin 6s linear infinite/.test(late), 'and so does the Lavender Pill clock ring');
  assert(/@keyframes ddSweep \{ to \{ --sw: 360deg; \} \}/.test(late), 'ddSweep is back');
  assert(/html\[data-theme="mintarc"\] body\.layout-dial \.dial-disc::after[^{]*\{[^}]*animation: ddSweep 5s linear infinite/.test(late), 'and the Mint Arc highlight sweeps again');
  assert(late.indexOf('ddGlow') < 0, 'the glow I had added is gone');
});

check('3. reduced motion and low-end phones still switch the restored ring off', function () {
  assert(/@media \(prefers-reduced-motion: reduce\) \{ body\.layout-dial \.dial-disc::after, body\.layout-dial \.dd-clock::after \{ animation: none !important; \} \}/.test(late), 'reduced motion');
  assert(/html\.no-blur body\.layout-dial \.dial-disc::after, html\.no-blur body\.layout-dial \.dd-clock::after \{ animation: none !important; \}/.test(late), 'no-blur phones');
});

check('the identifiers that carry saved data did not move', function () {
  assert(rd('js/app.js').indexOf("var STATE_KEY = 'fp_state_v1'") > 0, 'the saved-state key');
  assert(rd('js/config.js').indexOf("DRIVE_FILE: 'dugar-portfolio.enc'") > 0, 'the Drive file name');
  assert(rd('js/secure.js').indexOf("'dugar-enc'") > 0, 'the encryption envelope tag');
  assert(rd('sw.js').indexOf("k.indexOf('b2-web-') === 0") > 0, 'the service-worker cache prefix');
  assert(rd('js/appname.js').indexOf("const DEFAULT_NAME = 'MarketPulse Pro'") > 0, 'the display name');
});

check('the 6.40 release stays in the history with its own note', function () {
  var v = JSON.parse(rd('version.json'));
  var h = v.history.filter(function (x) { return x.version === '6.40'; })[0];
  assert(h, '6.40 kept in history');
  var notes = h.notes.join(' ');
  assert(/star/.test(notes) && /drawer/.test(notes), 'the 6.40 note still says what it changed');
  assert(/var APP_VERSION = '\d+\.\d+'/.test(rd('js/app.js')), 'APP_VERSION');
  assert(/var VERSION = 'b2-web-v\d+\.\d+'/.test(rd('sw.js')), 'sw.js VERSION');
  assert(/^# MarketPulse Pro \(web app\) v\d+\.\d+/.test(rd('README.md')), 'README title');
  assert(rd('README.md').indexOf('## New in 6.40') > 0, 'README release notes');
  var g = rd('UPLOAD-GUIDE.txt');
  assert(/^MarketPulse Pro \d+\.\d+/.test(g), 'UPLOAD-GUIDE header');
  assert(/"version": "\d+\.\d+"/.test(g), 'UPLOAD-GUIDE version line');
});

if (fails) { console.log('\n' + fails + ' check(s) failed'); process.exit(1); }
console.log('\nall 6.40 checks passed');
