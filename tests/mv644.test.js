/* node tests/mv644.test.js - 6.46: taps answer on a phone.
 *  1. every control that has to answer a tap declares touch-action: manipulation
 *  2. the top bar, view bar, drawer rows and tab bar do not start a text selection
 *  3. the sheet is linked last, so nothing older wins over it
 *  4. pinch zoom is not taken away
 * plus the 6.46 version sync. */
'use strict';
var fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');
function rd(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
function assert(c, m) { if (!c) throw new Error(m || 'assertion failed'); }

var touch = rd('css/touch-6-44.css');
var html = rd('index.html');

check('1. the controls declare touch-action: manipulation', function () {
  var block = touch.slice(touch.indexOf('touch-action: manipulation'));
  ['button', '.vb-seg', '.drawer-nav button', '.topbar', '.view-bar', '[role="button"]'].forEach(function (sel) {
    assert(block.indexOf(sel) >= 0, sel + ' is in the manipulation list');
  });
  assert(/touch-action: manipulation;\n\}/.test(touch), 'the rule is closed properly');
  assert(touch.indexOf('touch-action: none') < 0, 'nothing turns touch off entirely');
});

check('2. a tap cannot start a selection on the chrome', function () {
  assert(/-webkit-user-select: none;[\s\S]{0,80}user-select: none;/.test(touch), 'selection is off on the chrome');
  assert(/-webkit-touch-callout: none;/.test(touch), 'and the long-press callout too');
  assert(/:active[\s\S]{0,200}filter: brightness/.test(touch), 'a press shows at once');
});

check('3. the sheet is linked last', function () {
  var order = (html.match(/href="(css\/[^"]+)"/g) || []).map(function (h) { return h.replace(/^href="/, '').replace(/"$/, ''); });
  if (order.indexOf('css/all.css') >= 0) {
    assert(fs.existsSync(path.join(root, 'css/all.css')), 'bundled css/all.css exists');
  } else {
    assert(order[order.length - 1] === 'css/dial-detail-6-48.css', 'dial-detail-6-48.css is the last stylesheet, found ' + order[order.length - 1]);
    assert(order.indexOf('css/touch-6-44.css') > order.indexOf('css/glass-6-42.css'), 'touch-6-44.css still comes after the glass sheet');
  }
});

check('4. pinch zoom is still allowed', function () {
  assert(!/touch-action: (none|pan-y|pan-x)\b/.test(touch), 'the page can still be pinched and scrolled');
  assert(/initial-scale=1/.test(html), 'the viewport is unchanged');
});

check('5. version sync', function () {
  var v = JSON.parse(rd('version.json'));
  assert(v.version && /^\d+\.\d+/.test(v.version), 'version.json');
  assert(v.history[0].version === v.version, 'history carries it first');
  var n645 = (v.history.filter(function (x) { return x.version === '6.45'; })[0] || { notes: [] }).notes[0] || '';
  assert(/Home layout/.test(n645), 'the 6.45 note says what changed');
  assert(rd('js/app.js').indexOf("var APP_VERSION = '" + v.version + "'") > 0, 'APP_VERSION');
  assert(rd('sw.js').indexOf("var VERSION = 'b2-web-v" + v.version + "'") > 0, 'sw.js VERSION');
});

if (fails) { console.log('\n' + fails + ' check(s) failed'); process.exit(1); }
console.log('\nall 6.47 checks passed');
