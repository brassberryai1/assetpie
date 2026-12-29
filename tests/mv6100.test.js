/* node tests/mv6100.test.js - 6.100: three faults his own photos showed, each pinned so it cannot come back.
 *
 * 1. The candle axis printed the gap note on the same baseline as the first date, so "12 Oct" read as "Vol2 Oct".
 * 2. The APPROX badge broke its own word across two lines ("APPR / OX") because nothing stopped it.
 * 3. The Home ring's inner disc was a fixed 132px inside a dial that grows to 172px, leaving a wide dark hole.
 */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
var root = path.join(__dirname, '..');
var DET = fs.readFileSync(path.join(root, 'js/app/portfolio/detail.js'), 'utf8');
var CSS = fs.readFileSync(path.join(root, 'css/app.css'), 'utf8');
var HW = fs.readFileSync(path.join(root, 'css/kits-6-51-hardware.css'), 'utf8');

check('the gap note is not drawn on the date baseline', function () {
  var svg = DET.match(/function candleSvg\(b, hist, cur\) \{[\s\S]*?\n\}/)[0];
  assert.ok(!/y="\$\{H - 5\}"[^>]*class="ax">\$\{esc\(missing/.test(svg), 'the note must not sit at the axis baseline');
  assert.ok(/if \(missing > 0\) s \+= `<text x="\$\{pl\}" y="\$\{pt \+ 8\}"/.test(svg), 'the note sits inside the plot, above the candles');
});

check('every date label on the axis still has the baseline to itself', function () {
  var svg = DET.match(/function candleSvg\(b, hist, cur\) \{[\s\S]*?\n\}/)[0];
  var axis = svg.match(/\[0, Math\.floor\(N \/ 2\), N - 1\]\.forEach[\s\S]*?class="ax">/);
  assert.ok(axis, 'the three date labels are still drawn');
  assert.ok(/y="\$\{H - 5\}"/.test(axis[0]), 'and they keep the bottom baseline');
});

check('a badge never breaks its own word', function () {
  assert.ok(/\.scr-tag \{ white-space: nowrap; \}/.test(CSS));
});

check('a check row wraps its value under the label instead of squeezing it to a sliver', function () {
  assert.ok(/\.scr-item \{ flex-wrap: wrap; \}/.test(CSS));
  assert.ok(/\.scr-item \.scr-lb \{ flex: 1 1 220px; \}/.test(CSS));
  assert.ok(/\.scr-cwhy \{ overflow-wrap: anywhere; \}/.test(CSS));
  assert.ok(/\.scr-crow \{ grid-template-columns: minmax\(0, 250px\) minmax\(48px, 1fr\) auto; \}/.test(CSS));
});

check('the Home ring face is a share of the dial, not a fixed size', function () {
  var face = HW.match(/body\.layout-led \.led-face \{\n[\s\S]*?\n\}/);
  assert.ok(face, 'the face rule exists');
  assert.ok(/width: 96%;/.test(face[0]), 'the disc is 84% of the dial');
  assert.ok(/aspect-ratio: 1/.test(face[0]), 'and stays round');
  assert.ok(!/width: 132px/.test(face[0]), 'the fixed 132px is gone');
});

check('the ring face type is tied to the disc, and the figure cannot wrap', function () {
  assert.ok(/body\.layout-led \.led-face \{ container-type: inline-size; \}/.test(HW), 'the disc is the container');
  assert.ok(/@supports \(container-type: inline-size\)/.test(HW), 'with a supported-unit guard');
  assert.ok(/body\.layout-led \.led-face-val \{ font-size: 15cqw;/.test(HW), 'the figure scales with the disc');
  assert.ok(/body\.layout-led \.led-face-lbl \{ font-size: 7cqw;/.test(HW), 'the label too');
  assert.ok(/body\.layout-led \.led-face-pct \{ font-size: 7\.4cqw;/.test(HW), 'and the percentage');
  assert.ok(/body\.layout-led \.led-face-val \{ white-space: nowrap; \}/.test(HW), 'Cr cannot drop to its own line');
});

console.log(fails ? '\n' + fails + ' failed' : '\nall mv6100 checks passed');
process.exit(fails ? 1 : 0);
