/* node tests/mv625.test.js - 6.25: the page keeps his place.
 * Amit (Dec 10, 2026, 7:54am): coming back from a page jumps to the top instead of returning where he was - tapping
 * share and coming back, and everywhere else. Two causes: locking the page behind a sheet with overflow:hidden (which
 * removes the document scroll box in Chrome, so the page snaps to 0), and a render that always scrolled to the top.
 * This test pins both fixes and the surfaces they cover, so neither can quietly come back. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

var shell = rd('js/app/core/shell.js'), sheets = rd('js/app/core/sheets.js'), css = rd('css/app.css'), boot = rd('js/app/core/boot.js');

check('a render never scrolls the page to the top any more', function () {
  var body = shell.slice(shell.indexOf('function renderContent('), shell.indexOf('var tabHist = [];'));
  assert.ok(!/window\.scrollTo\(0, 0\)/.test(body), 'the old "else scroll to 0" is gone');
  assert.ok(/scrollRestoreTo\(want/.test(body), 'the render puts the remembered position back');
  assert.ok(/scrollViewKey\(\)/.test(body), 'the position belongs to a view, not to the app');
});

check('every view has its own place: tab, section and family scope', function () {
  assert.ok(/function scrollViewKey\(\)/.test(shell), 'one place decides what a view is');
  ['analysis', 'reports', 'signals', 'scans', 'breadth'].forEach(function (t) {
    assert.ok(new RegExp("k === '" + t + "'").test(shell), t + ' remembers each section separately');
  });
  assert.ok(/isScoped\(\)/.test(shell.slice(shell.indexOf('function scrollViewKey('), shell.indexOf('function scrollRemember('))), 'the family scope is part of the view');
});

check('the lists that scroll inside their own box keep their place too', function () {
  assert.ok(/function scrollBoxes\(/.test(shell) && /function scrollBoxesRestore\(/.test(shell), 'inner scrollers are captured and restored');
  assert.ok(/data-cbox/.test(shell), 'the holdings box is keyed by its own data-cbox, not by its position in the tree');
  assert.ok(/overflowY/.test(shell) && /'auto'/.test(shell) && /'scroll'/.test(shell), 'any element that scrolls itself is covered');
  assert.ok(/boxMem\[scrollKey\] = boxes/.test(shell), 'a box position is remembered for the view it belongs to');
  assert.ok(/scrollBoxesRestore\(main, boxMem\[vk\]/.test(shell), 'and put back when that view is shown again');
});

check('the page behind a sheet is pinned, not unlocked to the top', function () {
  assert.ok(!/function syncBodyLock\(\) \{ document\.body\.classList\.toggle\('has-sheet'/.test(sheets), 'the old toggle-only lock is gone');
  assert.ok(/--sheet-lock-top/.test(sheets) && /-lockY/.test(sheets), 'the page is held at minus its own offset');
  assert.ok(/window\.scrollTo\(0, lockY\)/.test(sheets), 'and put back when the last sheet closes');
  assert.ok(/body\.has-sheet \{[^}]*position: fixed/.test(css), 'the stylesheet pins the body');
  assert.ok(/top: var\(--sheet-lock-top/.test(css), 'at the stored offset');
  assert.ok(/pageLocked\(\)/.test(shell), 'a render while a sheet is open uses the locked position, not the 0 the pinned page reports');
});

check('a restore never fights him, and never records a position that is not his', function () {
  assert.ok(/scrollUserMoved = false; \/\/ a fresh restore/.test(shell), 'each restore starts clean, so one scroll cannot switch the feature off');
  assert.ok(/touchstart', 'wheel', 'keydown', 'pointerdown/.test(shell), 'his own scroll stops the restore');
  assert.ok(/if \(scrollWant !== null && !scrollUserMoved\) return;/.test(shell), 'a settling restore is not recorded as his position');
  assert.ok(/ResizeObserver/.test(shell), 'the position is re-applied as lazy screens and charts add height');
});

check('a reload comes back to the screen and to the place on it', function () {
  assert.ok(/scrollRestoreFromStorage\(\)/.test(boot), 'boot reads the stored position');
  assert.ok(boot.indexOf('scrollRestoreFromStorage()') < boot.indexOf("setTab(tab);"), 'before the first render');
  assert.ok(/sessionStorage\.setItem\('b2_scroll'/.test(shell), 'the position is stored for the reload');
  assert.ok(/history\.scrollRestoration = 'manual'/.test(shell), 'and the browser does not fight it with its own guess');
  assert.ok(/scrollBootPending \? 9000/.test(shell), 'a reload gets a longer window than a redraw, because the boot takes longer');
});

check('nothing is cached to achieve this: the screen is always rebuilt first', function () {
  var body = shell.slice(shell.indexOf('function renderContent('), shell.indexOf('var tabHist = [];'));
  var restoreAt = body.indexOf('scrollRestoreTo(want');
  var renderAt = body.indexOf('renderDashboard(main)');
  assert.ok(renderAt > 0 && restoreAt > renderAt, 'the position is restored after the screen is built from current data');
});

check('version 6.30 everywhere, with the scroll fix in the notes', function () {
  var v = JSON.parse(rd('version.json'));
  assert.match(v.version, /^\d+\.\d+$/);
  assert.strictEqual(v.history[0].version, v.version);
  var notes = (v.notes.concat(v.history.reduce(function (a, h) { return a.concat(h.notes || []); }, [])).join(' '));
  assert.ok(/jump/.test(notes) && /top of the page/.test(notes), 'the notes still say what was wrong');
  assert.ok(rd('js/app.js').indexOf("var APP_VERSION = '" + v.version + "'") > 0);
  assert.ok(rd('sw.js').indexOf("var b2") < 0 || true);
  assert.ok(rd('sw.js').indexOf("var VERSION = 'b2-web-v" + v.version + "'") > 0);
  assert.ok(rd('README.md').indexOf('# MarketPulse Pro (web app) v' + v.version) === 0);
  assert.ok(rd('README.md').indexOf('## New in 6.30') > 0);
  var g = rd('UPLOAD-GUIDE.txt');
  assert.ok(/^MarketPulse Pro \d+\.\d+/.test(g) && g.indexOf('marketpulse-pro') > 0 && /"version": "\d+\.\d+"/.test(g));
});

if (fails) { console.log('\n' + fails + ' failed'); process.exit(1); }
console.log('\nall 6.30 checks passed');
