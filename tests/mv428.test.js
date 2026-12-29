/* node tests/mv428.test.js - 4.28: sleeker edge panel (slimmer strip, smaller icons, finer glass) */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');
var nav = fs.readFileSync(path.join(root, 'js/app/core/nav.js'), 'utf8');
var css = fs.readFileSync(path.join(root, 'css/kits-4-21.css'), 'utf8');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

var sleek = css.slice(css.indexOf('4.28: sleeker edge panel'));
check('4.28 sleek block is appended after the 4.26/4.27 panel styles so it wins the cascade', function () {
  assert.ok(css.indexOf('4.28: sleeker edge panel') > css.indexOf('4.27: swipeable pages'));
  assert.ok(css.indexOf('4.27: swipeable pages') > css.indexOf('4.26: edge panel'));
});
check('icons and slots shrink, spacing tightens', function () {
  var ic = sleek.match(/sp-search \.sp-ic \{\s*width: (\d+)px; height: (\d+)px/);
  assert.ok(ic && +ic[1] <= 36 && +ic[1] >= 30, 'icon size');
  assert.ok(/sp-search \{ width: 46px/.test(sleek));
  assert.ok(/sp-rail \{\s*gap: 5px; padding: 8px 5px 7px/.test(sleek));
});
check('page cards, sparklines, dots and handle get slimmer', function () {
  assert.ok(/sp-stat \{\s*width: 46px/.test(sleek));
  assert.ok(/sp-spark \{ width: 38px; height: 15px/.test(sleek));
  assert.ok(/sp-dot \{ width: 5px; height: 5px/.test(sleek));
  assert.ok(/sp-tab \{ width: 6px; height: 64px/.test(sleek));
});
check('the glass finish is more translucent with a finer blur', function () {
  assert.ok(/var\(--sp-glass\) 82%, transparent/.test(sleek));
  assert.ok(/blur\(28px\)/.test(sleek));
});
check('the small-height rule shrinks further and the desktop offset follows the slimmer rail', function () {
  assert.ok(/max-height: 640px[\s\S]*?width: 30px; height: 30px/.test(sleek));
  assert.ok(/min-width: 1000px[\s\S]*?padding-right: calc\(64px/.test(sleek));
});
check('pages, gestures and behaviour code are untouched', function () {
  var m = nav.match(/SP_PAGE_TITLES = \[([^\]]*)\]/); assert.ok(m);
  assert.strictEqual(m[1].split(',').length, 4);
  assert.ok(/function spGoPage\(/.test(nav) && /function spOpen\(/.test(nav) && /function spClose\(/.test(nav));
});
check('version bumps are in step (4.28 or later)', function () {
  var app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
  var sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  var v = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8'));
  assert.ok(app.indexOf("APP_VERSION = '" + v.version + "'") > 0 && sw.indexOf('b2-web-v' + v.version) > 0 && parseFloat(v.version) >= 4.28);
});
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
