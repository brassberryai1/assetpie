/* node tests/mv7166.test.js - 7.166: the three version markers agree again and the 7.165 screen motion is really
 * delivered - js/app/core/motion.js is in the service worker's shell (7.164 never asked for it), and the motion itself
 * keeps its promises: once per screen open, never on a refresh, about half a second, off for reduced motion.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const rd = rel => fs.readFileSync(path.join(root, rel), 'utf8');

let n = 0, bad = 0;
function check(name, fn) {
  n++;
  try { fn(); console.log('ok   ' + name); }
  catch (e) { bad++; console.log('FAIL ' + name + ': ' + (e.stack || e.message)); }
}

const motion = rd('js/app/core/motion.js');
const version = JSON.parse(rd('version.json')).version;

// ---------- 1. the version is one number everywhere ----------
check('js/app.js, sw.js and version.json carry the same version', function () {
  const esc = version.replace(/\./g, '\\.');
  assert.ok(new RegExp("var APP_VERSION = '" + esc + "';").test(rd('js/app.js')), 'APP_VERSION in js/app.js');
  assert.ok(new RegExp("var VERSION = 'b2-web-v" + esc + "';").test(rd('sw.js')), 'VERSION in sw.js');
  assert.ok(new RegExp('^' + esc + ':').test(JSON.parse(rd('version.json')).notes[0]), 'release note is first');
});

check('the 7.165 motion release is still in the notes, so an older build is told what it missed', function () {
  assert.ok(JSON.parse(rd('version.json')).notes.some(x => /^7\.165:/.test(x)), '7.165 note kept');
});

check('README shows the same version', function () {
  assert.ok(new RegExp('^# MarketPulse Pro \\(web app\\) v' + version.replace(/\./g, '\\.') + '$', 'm').test(rd('README.md')), 'README header');
});

// ---------- 2. the motion file is actually delivered ----------
check('index.html loads js/app/core/motion.js', function () {
  assert.ok(/<script src="js\/app\/core\/motion\.js" defer><\/script>/.test(rd('index.html')), 'script tag');
});

check('the service worker precaches js/app/core/motion.js (7.164 did not, so the file was never fetched)', function () {
  const shell = rd('sw.js').match(/var SHELL = \[([\s\S]*?)\];/);
  assert.ok(shell, 'SHELL list found');
  assert.ok(/'js\/app\/core\/motion\.js'/.test(shell[1]), 'motion.js is in SHELL');
});

check('motion.js compiles', function () {
  new vm.Script(motion, { filename: 'js/app/core/motion.js' });
});

// ---------- 3. the motion keeps its promises ----------
check('reduced motion is checked before anything else runs', function () {
  assert.ok(/prefers-reduced-motion: reduce/.test(motion), 'reduced-motion query');
  const guard = motion.indexOf('prefers-reduced-motion');
  const firstWork = motion.indexOf('function easeOut');
  assert.ok(guard > 0 && guard < firstWork, 'the guard is above the animation code');
});

check('the sweep lasts about half a second, never longer than 600ms', function () {
  const m = motion.match(/var DUR = (\d+);/);
  assert.ok(m, 'DUR is a number');
  const dur = Number(m[1]);
  assert.ok(dur >= 300 && dur <= 600, 'DUR ' + dur + ' is inside 300-600ms');
});

check('one decision per screen render: a reload is skipped, a later open animates', function () {
  assert.ok(/navType === 'reload' \|\| navType === 'back_forward'/.test(motion), 'a reload or a back/forward is skipped');
  assert.ok(/function newRender\(\) \{ pendingSkip = null; \}/.test(motion), 'every new render gets a fresh decision');
  assert.ok(/seenFigure|seenDonut|seenRing/.test(motion), 'the same element is never animated twice');
});

check('the three things the release note promises are the three things it animates', function () {
  assert.ok(/\.hero \.big/.test(motion), 'the Home net-worth figure');
  assert.ok(/canvas#dMem, canvas#dClass, canvas#dAlloc/.test(motion), 'the Home allocation rings');
  assert.ok(/\.scr-ring/.test(motion) && /\.ui-ring/.test(motion), 'the Screener rings');
});

check('it waits for the cover, so the splash and the motion never overlap', function () {
  assert.ok(/whenCoverGone/.test(motion), 'cover wait');
});

console.log(bad ? `\n${bad} of ${n} checks failed` : `all passed (${n})`);
process.exit(bad ? 1 : 0);
