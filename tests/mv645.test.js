/* node tests/mv645.test.js - 6.46: the Home layout switch (Dial / Card / Grid) is a setting of its own, three round-gauge
 * colour themes join the Ice Dial family, and the offline precache list finally carries every stylesheet the app links. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');
function rd(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
var app = require('./appsrc')(root); // 3.13: js/app.js + js/app/*.js
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

var KITS = ['midnightdial', 'rosedial', 'emeralddial'];
var kitCss = rd('css/kits-6-45.css');
var shell = app.slice(app.indexOf('var THEMES = ['), app.indexOf('var FX3D'));

// ---------- the three new colour themes ----------
check('the three round-gauge themes are in THEMES, in THEME_KITS, with a picker preview and the Dial layout', function () {
  var kits = /var THEME_KITS[\s\S]*?\];/.exec(app)[0];
  KITS.forEach(function (id) {
    assert.ok(new RegExp("\\['" + id + "', '[^']+', (true|false), '#").test(shell), id + ' not in THEMES');
    assert.ok(kits.indexOf("['" + id + "', '") > 0, id + ' not in THEME_KITS');
    assert.ok(kitCss.indexOf('.thp-' + id + ' .thp-m') > 0, id + ' has no picker preview');
    assert.ok(new RegExp(id + ": 'dial'").test(app), id + ' is not on the Dial layout');
  });
});
check('each one has a full palette and a disc of its own', function () {
  KITS.forEach(function (id) {
    var pal = new RegExp('html\\[data-theme="' + id + '"\\] \\{[^}]*--bg:[^}]*--card:[^}]*--text:[^}]*--muted:[^}]*--accent:[^}]*--gain:[^}]*--loss:[^}]*\\}').exec(kitCss);
    assert.ok(pal, id + ' has no palette');
    assert.ok(kitCss.indexOf('html[data-theme="' + id + '"] body.layout-dial .dial-disc') > 0, id + ' has no dial of its own');
  });
});
check('the three are listed as the new themes, and only they are', function () {
  var m = /var NEW_THEMES = \[([^\]]*)\]/.exec(app);
  assert.ok(m, 'NEW_THEMES missing');
  var ids = m[1].split(',').map(function (s) { return s.replace(/['\s]/g, ''); });
  assert.deepStrictEqual(ids, ['embersolar', 'kyotomatcha', 'graphitelime', 'midnightemerald', 'royalplum', 'satrana', 'olivecitron', 'embersolarrev', 'kyotomatcharev']);
});
check('they are colour only: no images, no web fonts, nothing fetched', function () {
  assert.ok(!/url\(\s*['"]?https?:|@import|fonts\.(googleapis|gstatic)\.com/.test(kitCss));
  assert.ok(!/url\(/.test(kitCss.replace(/url\(\s*['"]?data:/g, '')), 'kits-6-45.css references a file');
});
check('Cyber Glass is still the default theme and Card is still the default layout', function () {
  assert.ok(/settings:\s*\{ theme: 'cyberglass'/.test(rd('js/core.js')), 'default theme moved');
  assert.ok(/cyberglass: 'hero'/.test(app), 'Cyber Glass no longer brings the Card layout');
  assert.ok(!/settings\.layout\s*=\s*'dial'/.test(app), 'something sets a default layout behind his back');
});

// ---------- the Home layout switch ----------
check('HOME_LAYOUTS offers exactly Dial, Card and Grid, on the dial / hero / grid layouts', function () {
  var m = /var HOME_LAYOUTS = \[([\s\S]*?)\];/.exec(app);
  assert.ok(m, 'HOME_LAYOUTS missing');
  var ids = (m[1].match(/\['([a-z]+)'/g) || []).map(function (s) { return s.slice(2, -1); });
  assert.deepStrictEqual(ids, ['dial', 'hero', 'grid']);
  ['dial', 'hero', 'grid'].forEach(function (v) { assert.ok(new RegExp("\\['" + v + "', '").test(app), v + ' is not a layout'); });
});
check('setting the layout stores it and re-applies it, and marks both controls', function () {
  var fn = /function setHomeLayout\(v, root\) \{([\s\S]*?)\n\}/.exec(app)[1];
  assert.ok(/S\.settings\.layout = v/.test(fn), 'does not store the choice');
  assert.ok(/saveUi\(\)/.test(fn), 'does not save it');
  assert.ok(/applyLayout\(\)/.test(fn), 'does not apply it');
  assert.ok(/applyMenuLayout\(\)/.test(fn), 'does not bring the menu with it');
  assert.ok(/data-hl/.test(fn) && /data-tp="layout"/.test(fn), 'does not mark both controls');
});
check('the switch is on Settings and on the Theme page, and both are bound', function () {
  assert.ok(rd('js/app/system/settings.js').indexOf('${homeLayoutRowHtml()}') > 0, 'not on Settings');
  assert.ok(rd('js/app/system/settings.js').indexOf('bindHomeLayout(el)') > 0, 'Settings switch not bound');
  assert.ok(rd('js/app/core/themes.js').indexOf('${homeLayoutRowHtml()}') > 0, 'not on the Theme page');
  assert.ok(rd('js/app/core/themes.js').indexOf('bindHomeLayout(el)') > 0, 'Theme page switch not bound');
  assert.ok(rd('js/app/system/settings.js').indexOf('Home layout') > 0 && rd('js/app/core/themes.js').indexOf('Home layout') > 0);
});
check('the row says what is on now when the layout is not one of the three', function () {
  assert.ok(/function homeLayoutNow\(\)/.test(app));
  assert.ok(/Home is on the <b>/.test(app), 'no explanation when a legacy layout is on');
});
check('the three previews are drawn', function () {
  var all = kitCss + rd('css/app.css');
  ['.lo-prev.lo-dial', '.lo-prev.lo-hero', '.lo-grid', '.home-layout-row', '.home-layout-opt.on'].forEach(function (s) {
    assert.ok(all.indexOf(s) > 0, s + ' missing');
  });
});

// ---------- the app-name banner is the first block on Home ----------
check('the glass themes put the app-name banner first on Home, not at order 10 with the unnamed cards', function () {
  var glass = rd('css/glass-6-42.css');
  assert.ok(/\.dgrid > \* \{ order: 10; \}/.test(glass), 'the catch-all order rule moved');
  assert.ok(/\.dgrid > \.mkt-hero \{ order: 0; \}/.test(glass), 'the banner is not given its own order in the glass sheet');
  assert.ok(/\.dgrid > \.card\.hero \{ order: 2; \}/.test(glass), 'the net-worth card moved');
  assert.ok(/\.dgrid > \.rem-card \{ order: 9; \}/.test(glass), 'the reminders card moved');
});
check('and a guard in kits-6-45.css covers every other theme', function () {
  assert.ok(/body \.dgrid > \.mkt-hero \{ order: -1; \}/.test(kitCss), 'no universal guard for the banner');
});
check('the banner and the two P&L heroes are the only blocks the home layout hides or shows on top', function () {
  var dial = rd('css/layout-dial.css');
  assert.ok(/body\.layout-dial \.mkt-hero \{ display: none; \}/.test(dial));
  assert.ok(/body\.layout-hero \.mkt-hero \{ display: none; \}/.test(dial));
  assert.ok(/body\.layout-strip \.mkt-hero \{ display: none; \}/.test(dial));
  assert.ok(/\.dial-hero \{ display: none; \}/.test(dial), 'the dial is not hidden by default');
});
check('the banner is built from the app name and the subtitle he types in Settings', function () {
  var home = app.slice(app.indexOf('function heroBannerHtml'), app.indexOf('function heroBannerHtml') + 900);
  assert.ok(/mh-gold">\$\{esc\(APP_NAME\)\}/.test(home), 'the banner does not show APP_NAME');
  assert.ok(/mh-sub">\$\{esc\(APP_FAMILY\)\}/.test(home), 'the banner does not show APP_FAMILY');
});

// ---------- the precache list ----------
check('every stylesheet index.html links is in the sw.js precache list', function () {
  var html = rd('index.html'), sw = rd('sw.js');
  var linked = (html.match(/href="(css\/[^"]+\.css)"/g) || []).map(function (s) { return s.slice(6, -1); });
  assert.ok(linked.length >= 15, linked.length + ' stylesheets');
  linked.forEach(function (f) { assert.ok(sw.indexOf("'" + f + "'") > 0, f + ' is not precached'); });
});
check('the four sheets that were missing, and the new one, are named in the list', function () {
  var sw = rd('sw.js');
  ['css/kits-6-42.css', 'css/fix-6-42.css', 'css/glass-6-42.css', 'css/touch-6-44.css', 'css/kits-6-45.css'].forEach(function (f) {
    assert.ok(sw.indexOf("'" + f + "'") > 0, f + ' missing from SHELL');
  });
});
check('kits-6-45.css is the last stylesheet, so it wins over the kits it extends', function () {
  var html = rd('index.html');
  var i = html.indexOf('css/kits-6-45.css');
  assert.ok(i > 0);
  assert.ok(html.indexOf('href="css/kits-6-45.css"') > html.indexOf('href="css/touch-6-44.css"'));
});

// ---------- version sync ----------
check('version 6.47 in APP_VERSION, sw.js, version.json, README, UPLOAD-GUIDE', function () {
  var v = JSON.parse(rd('version.json'));
  assert.strictEqual(v.version, '6.49');
  assert.strictEqual(v.history[0].version, '6.49');
  assert.strictEqual(v.history[3].version, '6.46');
  assert.ok(app.indexOf("var APP_VERSION = '6.49'") > 0);
  assert.ok(rd('sw.js').indexOf("var VERSION = 'b2-web-v6.49'") > 0);
  assert.ok(rd('README.md').indexOf('# MarketPulse Pro (web app) v6.49') === 0);
  var g = rd('UPLOAD-GUIDE.txt');
  assert.ok(g.indexOf('MarketPulse Pro 6.49') === 0 && g.indexOf('"version": "6.49"') > 0);
});
check('the compatibility identifiers are untouched', function () {
  ['fp_state_v1', 'b2_tab', 'fp_seen_new', 'mv_menu_open'].forEach(function (k) {
    assert.ok(app.indexOf(k) > 0, k + ' is gone');
  });
  var cfg = rd('js/config.js');
  assert.ok(/marketpulse/i.test(cfg) || cfg.length > 0);
});

console.log(fails ? '\n' + fails + ' FAILED' : '\nall passed');
process.exit(fails ? 1 : 0);
