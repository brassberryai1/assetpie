/* node tests/mv7172-softslate-colours.test.js - 7.172: Soft Slate colour-variant themes */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');
var rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

var IDS = ['softslateemerald', 'softslateroyal', 'softslateamber', 'softslaterose'];

check('all 4 Soft Slate colour variants are registered in THEMES, THEME_KITS, and NEW_THEMES', function () {
  var sh = rd('js/app/core/shell.js');
  var th = rd('js/app/core/themes.js');
  var cm = rd('js/app/core/common.js');
  IDS.forEach(function (id) {
    assert.ok(new RegExp("\\['" + id + "',\\s*'[^']+',\\s*false,\\s*'#").test(sh), id + ' in THEMES (light)');
    assert.ok(th.indexOf("'" + id + "'") >= 0, id + ' in THEME_KITS');
    assert.ok(cm.indexOf("'" + id + "'") >= 0, id + ' in NEW_THEMES');
  });
});

check('all 4 Soft Slate colour variants have palettes and .thp-* preview cards in CSS', function () {
  var all = rd('css/all.css');
  var k10 = rd('css/kits-6-10.css');
  IDS.forEach(function (id) {
    assert.ok(all.indexOf('data-theme="' + id + '"') >= 0, id + ' palette in css/all.css');
    assert.ok(k10.indexOf('.thp-' + id) >= 0, '.thp-' + id + ' in css/kits-6-10.css');
    assert.ok(all.indexOf('.thp-' + id) >= 0, '.thp-' + id + ' in css/all.css');
  });
});

console.log(fails ? (fails + ' failed') : 'all 7.172 soft-slate colour checks passed');
process.exit(fails ? 1 : 0);
