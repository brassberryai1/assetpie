require('./cssbundle');
/* node tests/themeopts.test.js — Settings > Theme appearance options (2.13.0). */
'use strict';
var assert = require('assert');
var fs = require('fs'), path = require('path');
var T = require('../js/themeopts.js');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

check('defaults follow the theme', function () {
  var a = T.appearance({});
  assert.deepStrictEqual(a, { font: '', pattern: '', cardStyle: '', corners: '', sideTone: '', sidebar: 'full', carved: '', ui3d: '' });
  assert.deepStrictEqual(T.appearance(null), a);
});
check('known values map to CSS', function () {
  var a = T.appearance({ font: 'inter', pattern: 'dots', cardStyle: 'glass', corners: 'pill', sideTone: 'dark', sidebar: 'rail' });
  assert.ok(/DP Inter/.test(a.font));
  assert.strictEqual(a.pattern, 'dots'); assert.strictEqual(a.cardStyle, 'glass'); assert.strictEqual(a.corners, 'pill');
  assert.strictEqual(a.sideTone, 'dark'); assert.strictEqual(a.sidebar, 'rail');
});
check('unknown values fall back without throwing', function () {
  var a = T.appearance({ font: 'comic', pattern: '<x>', cardStyle: 5, corners: {}, sideTone: 'blue', sidebar: 'x' });
  assert.deepStrictEqual(a, { font: '', pattern: '', cardStyle: '', corners: '', sideTone: '', sidebar: 'full', carved: '', ui3d: '' });
});
check('3.16: carved title is off by default and turns on only when chosen (sanitize too)', function () {
  assert.strictEqual(T.appearance({}).carved, '');
  assert.strictEqual(T.appearance({ carved: 'on' }).carved, 'on');
  assert.strictEqual(T.appearance({ carved: 'yes' }).carved, '');
  var st = { carved: 'bogus' }; assert.strictEqual(T.sanitize(st), true); assert.strictEqual(st.carved, '');
  st = { carved: 'on' }; assert.strictEqual(T.sanitize(st), false); assert.strictEqual(st.carved, 'on');
});
check('sanitize is idempotent and only touches set keys', function () {
  var st = { font: 'comic', pattern: 'grid', theme: 'aurora' };
  assert.strictEqual(T.sanitize(st), true);
  assert.deepStrictEqual(st, { font: '', pattern: 'grid', theme: 'aurora' });
  assert.strictEqual(T.sanitize(st), false);
  assert.strictEqual(T.sanitize({}), false);
  assert.strictEqual(T.sanitize(null), false);
});
check('every bundled font has an @font-face, a file and a service-worker entry', function () {
  var root = path.join(__dirname, '..');
  var css = fs.readFileSync(path.join(root, 'css/app.css'), 'utf8');
  var sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  T.FONTS.forEach(function (f) {
    if (!f[3]) return;
    var m = f[3].match(/^"(DP [^"]+)"/); if (!m) return;
    var re = new RegExp('@font-face \\{ font-family: "' + m[1] + '"[^}]*url\\((fonts/[^)]+)\\)', 'g'), hit, n = 0;
    while ((hit = re.exec(css))) {
      n++;
      assert.ok(fs.existsSync(path.join(root, 'css', hit[1])), hit[1] + ' missing');
      assert.ok(sw.indexOf("'css/" + hit[1] + "'") >= 0, hit[1] + ' not precached in sw.js');
    }
    assert.ok(n > 0, m[1] + ' has no @font-face');
  });
});
check('option ids are unique', function () {
  [T.FONTS, T.PATTERNS, T.STYLES, T.CORNERS, T.SIDE_TONES].forEach(function (l) {
    var ids = l.map(function (x) { return x[0]; });
    assert.strictEqual(ids.length, new Set(ids).size);
  });
});
console.log(fails ? fails + ' FAILED' : 'all passed');
if (fails) process.exit(1);
// 4.15: 3D style option
(function () {
  var T = require('../js/themeopts.js'), a = require('assert');
  a.strictEqual(T.appearance({}).ui3d, '');
  a.strictEqual(T.appearance({ ui3d: 'on' }).ui3d, 'on');
  a.strictEqual(T.appearance({ ui3d: 'bogus' }).ui3d, '');
  var st = { ui3d: 'bogus' }; a.strictEqual(T.sanitize(st), true); a.strictEqual(st.ui3d, '');
  var fs = require('fs'), p = require('path'), root = p.join(__dirname, '..');
  a.ok(fs.readFileSync(p.join(root, 'sw.js'), 'utf8').indexOf("'css/ui3d.css'") > 0, 'ui3d.css precached');
  a.ok(fs.readFileSync(p.join(root, 'index.html'), 'utf8').indexOf('href="css/ui3d.css"') > 0, 'ui3d.css linked');
  console.log('ok 3D style option');
})();
