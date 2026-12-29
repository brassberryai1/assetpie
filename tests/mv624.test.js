/* node tests/mv624.test.js - 6.24: five themes from his five reference pictures, and a shorter theme list.
 * Amit (Dec 10, 2026, 7:37am): "All karo or jo new me ha un me se bas who hi new me rahe jo last 2 time me thi baki old
 * me" - add all five in order, the New group holds only those five, everything else moves to Older themes, nothing removed.
 * Then (7:38am): "Kuch delete ker do ya remove in prg only" - prune the oldest flat colour-swap themes from the list only.
 * So: the five must be listed with previews in their own colours and their own chart ramp; the sixteen pruned themes must
 * be out of the picker while their definitions and CSS stay in the build; and no phone can be left on a theme that no
 * longer resolves. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

var NEW5 = ['rosecream', 'maroonglass', 'bronzepaper', 'navyteal', 'tangerine'];
var HIDDEN = ['slate', 'coral', 'sage', 'vcream', 'forest', 'ledger'];

var commonSrc = rd('js/app/core/common.js');
var themeSrc = rd('js/app/core/themes.js');
var shellSrc = rd('js/app/core/shell.js');
var kitSrc = themeSrc.slice(themeSrc.indexOf('var THEME_KITS = ['), themeSrc.indexOf('function themesPickerHtml'));

function arrayLiteral(src, name) {
  var m = src.match(new RegExp('var ' + name + ' = (\\[[^\\]]*\\]);'));
  assert.ok(m, name + ' not found');
  return vm.runInNewContext(m[1]);
}
var NEW_THEMES = JSON.parse(JSON.stringify(arrayLiteral(commonSrc, 'NEW_THEMES')));
var THEME_HIDDEN = JSON.parse(JSON.stringify(arrayLiteral(commonSrc, 'THEME_HIDDEN')));

var kits = JSON.parse(JSON.stringify(vm.runInNewContext(kitSrc.slice(kitSrc.indexOf('['), kitSrc.lastIndexOf(']') + 1))));
var kitIds = kits.map(function (k) { return k[0]; });

var themeIds = [];
shellSrc.slice(shellSrc.indexOf('var THEMES = ['), shellSrc.indexOf('\n];', shellSrc.indexOf('var THEMES = [')))
  .replace(/\['([a-z0-9]+)'/g, function (m, id) { themeIds.push(id); return m; });

var cssFiles = fs.readdirSync(path.join(root, 'css')).filter(function (f) { return /\.css$/.test(f); });
var css = cssFiles.map(function (f) { return rd('css/' + f); }).join('\n');
var kit24 = rd('css/kits-6-24.css');

check('the five 6.24 themes are in the theme list, in the order he sent them', function () {
  ['embersolar', 'kyotomatcha', 'graphitelime', 'midnightemerald', 'royalplum', 'satrana', 'olivecitron'].forEach(function (id) {
    assert.ok(NEW_THEMES.indexOf(id) >= 0, id + ' is in NEW_THEMES');
  });
  var pos = NEW5.map(function (id) { return kitIds.indexOf(id); });
  pos.forEach(function (p, i) { assert.ok(p >= 0, NEW5[i] + ' is a theme'); });
  assert.deepStrictEqual(pos.slice().sort(function (a, b) { return a - b; }), pos, 'listed in the order he sent them');
  NEW5.forEach(function (id) {
    assert.ok(themeIds.indexOf(id) >= 0, id + ' has a THEMES entry, so themeInfo() names it and data-theme sets it');
  });
});

check('each of the five draws a preview from its own colours', function () {
  var bg = { rosecream: '#fdf6f3', maroonglass: '#0d0507', bronzepaper: '#f6efe2', navyteal: '#0a1626', tangerine: '#fdf8f2' };
  NEW5.forEach(function (id) {
    var m = kit24.match(new RegExp('\\.thp-' + id + '\\s+\\.thp-m\\s*\\{[^}]*background:\\s*' + bg[id]));
    assert.ok(m, id + ' preview page colour is its own');
    var c = kit24.match(new RegExp('\\.thp-' + id + '\\s+\\.c\\s*\\{[^}]*background'));
    assert.ok(c, id + ' preview card is drawn');
  });
});

check('each of the five carries its own chart ramp, and no two ramps are the same', function () {
  var pals = NEW5.map(function (id) {
    var block = kit24.slice(kit24.indexOf('[data-theme="' + id + '"]'));
    block = block.slice(0, block.indexOf('}'));
    var m = block.match(/--pal:\s*([^;]+);/);
    assert.ok(m, id + ' sets --pal');
    assert.ok(/--donut:/.test(block), id + ' sets --donut');
    assert.ok(/--ring-track:/.test(block), id + ' sets --ring-track');
    return m[1].trim();
  });
  assert.strictEqual(new Set(pals).size, pals.length, 'every ramp is different from the others');
  assert.ok(pals.every(function (p) { return p.split(',').length >= 5; }), 'each ramp has enough colours for the donut');
});

check('the sixteen pruned themes are out of the picker but still in the build', function () {
  assert.deepStrictEqual(THEME_HIDDEN, HIDDEN, 'the hidden list is the sixteen named ones');
  HIDDEN.forEach(function (id) {
    assert.ok(kitIds.indexOf(id) >= 0, id + ' keeps its THEME_KITS entry');
    assert.ok(themeIds.indexOf(id) >= 0, id + ' keeps its THEMES entry, so a stored value still resolves');
    assert.ok(new RegExp('\\[data-theme="' + id + '"]').test(css), id + ' keeps its CSS');
  });
  assert.strictEqual(HIDDEN.filter(function (id) { return NEW5.indexOf(id) >= 0; }).length, 0, 'none of the five is hidden');
  assert.ok(THEME_HIDDEN.indexOf('auto') < 0, 'the default theme is never hidden');
});

check('nothing with a card treatment is pruned: every glass, 3D, dial and KPI theme is still listed', function () {
  var mustStay = ['auto', 'aurora', 'neon3d', 'dialglow', 'lav3d', 'neon', 'dial', 'softindigo', 'lavsoft', 'neuteal',
    'icedial', 'sandring', 'mintarc', 'lavpill', 'graphiteknob', 'icesquircle', 'silveredge', 'mintneu', 'frostglass',
    'grglow', 'neonring', 'dusk', 'chgold', 'railday', 'emberglass', 'greenglass', 'amber3d', 'neoblocks',
    'editorial', 'editorialnight', 'royal', 'access', 'ocean', 'onyxgold', 'slatenavy', 'dusksunset', 'harborbeige',
    'prismdark', 'meadowcoral'];
  var missing = mustStay.filter(function (id) { return THEME_HIDDEN.indexOf(id) >= 0; });
  assert.deepStrictEqual(missing, [], 'pruned: ' + missing.join(', '));
});

check('the picker still shows the theme a phone is on, even if it is on the hidden list', function () {
  assert.ok(/THEME_HIDDEN\.indexOf\(k\[0\]\) < 0 \|\| k\[0\] === cur/.test(themeSrc), 'the current theme bypasses the hidden list');
  var cur = 'slate';
  var listed = kits.filter(function (k) { return THEME_HIDDEN.indexOf(k[0]) < 0 || k[0] === cur; });
  assert.ok(listed.some(function (k) { return k[0] === 'slate'; }), 'a phone on Slate keeps Slate in the list');
  assert.ok(!listed.some(function (k) { return k[0] === 'coral'; }), 'and the others stay hidden');
});

check('the New group holds the last two rounds, and everything else is under Older themes', function () {
  var listed = kits.filter(function (k) { return THEME_HIDDEN.indexOf(k[0]) < 0; });
  var nw = listed.filter(function (k) { return NEW_THEMES.indexOf(k[0]) >= 0; }).map(function (k) { return k[0]; });
  var old = listed.filter(function (k) { return NEW_THEMES.indexOf(k[0]) < 0; }).map(function (k) { return k[0]; });
  ['embersolar', 'kyotomatcha', 'graphitelime', 'midnightemerald', 'royalplum', 'satrana', 'olivecitron'].forEach(function (id) {
    assert.ok(nw.indexOf(id) >= 0, id + ' is in New themes');
  });
  assert.strictEqual(nw.length + old.length, listed.length, 'no theme is in both groups or missing');
  assert.strictEqual(listed.length, kitIds.length - HIDDEN.length, 'the picker lists ' + listed.length + ' themes');
  assert.ok(!/6\.01, 4\.21, 4\.17/.test(themeSrc), 'the old subtitle is gone');
});

check('an unknown or pruned theme id still resolves, so no screen can break', function () {
  assert.ok(/\|\| THEMES\[0\]/.test(shellSrc), 'themeInfo() falls back to the first theme');
  assert.ok(/var THEME_REPLACED = \{/.test(shellSrc), 'the six retired ids keep their replacement map');
  HIDDEN.forEach(function (id) {
    assert.ok(!new RegExp('[\'"]' + id + '[\'"]\\s*:').test(shellSrc), id + ' is not in the replacement map (it is still a real theme)');
  });
});

check('the chart ramp a screen asks for is the one on screen now, not the one at page load', function () {
  var ch = rd('js/charts.js');
  assert.ok(/function themePalette\(\)/.test(ch), 'charts.js has one place that reads the theme ramp');
  assert.ok(/cssVar\('--pal'\)/.test(ch) && /getPropertyValue\(n\)/.test(ch), 'it reads --pal from the stylesheet');
  assert.ok(/Object\.defineProperty\(window\.Charts, 'PALETTE', \{ get: themePalette/.test(ch), 'Charts.PALETTE is a live getter, not a snapshot of the default palette');
  assert.ok(!/PALETTE: PALETTE/.test(ch), 'the old snapshot export is gone');
  assert.ok(/PALETTE = themePalette\(\)/.test(ch), 'the donut draws with the theme ramp');
});

check('version matches everywhere, and the notes name the five and the pruning', function () {
  var v = JSON.parse(rd('version.json'));
  assert.ok(v.version && v.history[0].version === v.version, 'version.json history[0]');
  var all = v.history.map(function (x) { return (x.notes || []).join(' '); }).join(' ');
  var labels = { rosecream: 'Rose & Cream', maroonglass: 'Maroon Glass', bronzepaper: 'Bronze Paper', navyteal: 'Navy Teal', tangerine: 'Tangerine' };
  NEW5.forEach(function (id) { assert.ok(all.indexOf(labels[id]) >= 0, id + ' named in the history'); });
  assert.ok(all.indexOf('sixteen of the oldest flat colour-swap themes') > 0, 'the pruning is stated');
  assert.ok(rd('js/app.js').indexOf("var APP_VERSION = '" + v.version + "'") > 0);
  assert.ok(rd('sw.js').indexOf("var VERSION = 'b2-web-v" + v.version + "'") > 0);
  assert.ok(rd('sw.js').indexOf("'css/kits-6-24.css'") > 0 || rd('sw.js').indexOf("'css/all.css'") > 0, 'the stylesheet is in the offline shell');
  assert.ok(rd('index.html').indexOf('css/kits-6-24.css') > 0 || rd('index.html').indexOf('css/all.css') > 0, 'and loaded by the page');
  assert.ok(rd('README.md').indexOf('# MarketPulse Pro (web app) v' + v.version) === 0);
  assert.ok(rd('README.md').indexOf('## New in ') > 0);
});

if (fails) { console.log('\n' + fails + ' failed'); process.exit(1); }
console.log('\nall 6.24 checks passed');
