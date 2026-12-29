/* node tests/mv426.test.js - 4.26: edge panel (Samsung Edge style) */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');
var nav = fs.readFileSync(path.join(root, 'js/app/core/nav.js'), 'utf8');
var css = fs.readFileSync(path.join(root, 'css/kits-4-21.css'), 'utf8');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
check('edge panel is on by default with five shortcuts, an explicit Off is kept', function () {
  assert.ok(/S\.settings\.sidePanel === undefined/.test(nav));
  var m = nav.match(/SP_DEFAULTS = \[([^\]]*)\]/); assert.ok(m);
  assert.strictEqual(m[1].split(',').length, 5);
});
check('handle opens by tap or swipe, closes by swipe, outside tap and Escape', function () {
  assert.ok(/function spOpen\(/.test(nav) && /touchend/.test(nav) && /'Escape'/.test(nav));
});
check('slow glide and reduced-motion in css', function () {
  var ms = css.match(/spEdgeIn \.(\d+)s/); assert.ok(ms && +ms[1] >= 55);
  assert.ok(/prefers-reduced-motion[\s\S]*spHandleGlow|sp-tab \{ animation: none/.test(css));
});
check('close timer matches the 0.5 s close animation', function () { assert.ok(/}, 560\);/.test(nav) && /spEdgeOut \.5s/.test(css)); });
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
