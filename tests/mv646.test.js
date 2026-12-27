/* node tests/mv646.test.js - 6.46: on the three round-gauge dial faces the day line sits in a band at the top and fades
 * before the text, and the ring is the gauge, so nothing is drawn over the value, the change or the last-session line. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');
function rd(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
var app = require('./appsrc')(root);
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

var css = rd('css/kits-6-45.css');
var KITS = ['midnightdial', 'rosedial', 'emeralddial'];

check('the three dial themes are the ones this fix covers', function () {
  KITS.forEach(function (id) { assert.ok(css.indexOf('data-theme="' + id + '"') > 0, id + ' missing'); });
});
check('the day line is confined to a band at the top of the face, not the whole disc', function () {
  var m = /html:is\(\[data-theme="midnightdial"\], \[data-theme="rosedial"\], \[data-theme="emeralddial"\]\) body\.layout-dial \.dial-disc \.dd-chart \{([^}]*)\}/.exec(css);
  assert.ok(m, 'no rule for the chart band');
  var body = m[1];
  assert.ok(/inset:\s*2% 10% auto 10%/.test(body), 'the band is not pinned to the top of the face: ' + body);
  assert.ok(/height:\s*27%/.test(body), 'the band is not a thin strip');
  assert.ok(/mask:\s*linear-gradient/.test(body), 'the band has no fade, so it can end on a hard edge');
});
check('the ring is the gauge: it fills with the day move and does not spin', function () {
  var m = /html:is\(\[data-theme="midnightdial"\], \[data-theme="rosedial"\], \[data-theme="emeralddial"\]\) body\.layout-dial \.dial-disc::after \{([^}]*)\}/.exec(css);
  assert.ok(m, 'no ring rule');
  var body = m[1];
  assert.ok(/animation:\s*none/.test(body), 'the ring still animates');
  assert.ok(/conic-gradient\(from -90deg, var\(--dc\) calc\(var\(--g\) \* 3\.6deg\)/.test(body), 'the ring does not follow the day move');
  assert.ok(/mask:\s*radial-gradient\(farthest-side/.test(body), 'the ring is not masked to an annulus, so it would cover the face');
});
check('the numbers get a shadow so they sit above the face, never under a line', function () {
  KITS.forEach(function (id) {
    assert.ok(new RegExp('html\\[data-theme="' + id + '"\\] body\\.layout-dial \\.dial-disc \\.dd-big \\{ text-shadow').test(css), id + ' has no text shadow');
  });
});
check('the chart is still drawn - the fix moves it, it does not remove it', function () {
  assert.ok(/\.dial-disc \.dd-chart \.mh-line \{ stroke-width: 2px; \}/.test(css), 'the line rule is gone');
  assert.ok(app.indexOf('dd-chart') > 0, 'the chart markup is gone from home.js');
});
check('version 6.47 in APP_VERSION, sw.js, version.json, README, UPLOAD-GUIDE', function () {
  var v = JSON.parse(rd('version.json'));
  assert.match(v.version, /^\d+\.\d+$/);
  assert.strictEqual(v.history[0].version, v.version);
  assert.ok(v.history.some(function (x) { return x.version === '6.46'; }));
  var n646 = (v.history.filter(function (x) { return x.version === '6.46'; })[0] || { notes: [] }).notes[0] || '';
  assert.ok(/dial face|sparkline|day line/i.test(n646), 'the 6.46 note does not say what changed');
  assert.ok(app.indexOf("var APP_VERSION = '" + v.version + "'") > 0);
  assert.ok(rd('sw.js').indexOf("var VERSION = 'b2-web-v" + v.version + "'") > 0);
  assert.ok(rd('README.md').indexOf('# MarketPulse Pro (web app) v' + v.version) === 0);
  assert.ok(/## New in \d+\.\d+/.test(rd('README.md')));
  var g = rd('UPLOAD-GUIDE.txt');
  assert.ok(/^MarketPulse Pro \d+\.\d+/.test(g) && /"version": "\d+\.\d+"/.test(g));
});
check('6.45 keeps its place behind this build', function () {
  var v = JSON.parse(rd('version.json'));
  var i45 = v.history.map(function (h) { return h.version; }).indexOf('6.45');
  assert.ok(i45 > 0, '6.45 is missing from the history');
  assert.ok(rd('README.md').indexOf('## New in 6.45') > 0, 'the 6.45 notes are gone');
});
check('the compatibility identifiers are untouched', function () {
  ['fp_state_v1', 'b2_tab', 'fp_seen_new', 'mv_menu_open'].forEach(function (k) {
    assert.ok(app.indexOf(k) > 0, k + ' is gone');
  });
});

console.log(fails ? '\n' + fails + ' FAILED' : '\nall passed');
process.exit(fails ? 1 : 0);
