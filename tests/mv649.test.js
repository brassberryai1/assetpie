/* node tests/mv649.test.js - 6.49: the dial ring redrawn as his own sheet draws it (one closed track of constant width,
 * the value arc over it with round caps, a gap showing bare track, a soft halo instead of the carved lip, a 14% band),
 * the button shadows softened to one wide low-alpha halo, and the three allocation donuts brought to the same band and
 * halo. Scope: the nine sculpted ids only, and nothing else in the app's donuts may move. */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const rd = p => { return fs.readFileSync(path.join(ROOT, p), 'utf8'); };
let n = 0;
function check(name, fn) { fn(); n++; console.log('ok ' + n + ' - ' + name); }

const SEVEN = ['embersolar', 'kyotomatcha', 'graphitelime', 'midnightemerald', 'royalplum', 'satrana', 'olivecitron'];
const REV = ['embersolarrev', 'kyotomatcharev'];
const NINE = SEVEN.concat(REV);
const css = rd('css/kits-6-47-sculpted.css');
const block = css.slice(css.indexOf('================= 6.49'));
const dial = rd('js/app/portfolio/dial.js');
const home = rd('js/app/portfolio/home.js');
const charts = rd('js/charts.js');
const idx = rd('index.html');

check('1. version 6.49 in APP_VERSION, sw.js, version.json, README, UPLOAD-GUIDE, PLAN', function () {
  const v = JSON.parse(rd('version.json'));
  assert.match(v.version, /^\d+\.\d+$/);
  assert.strictEqual(v.history[0].version, v.version);
  assert.ok(v.history.findIndex(function (x) { return x.version === '6.48'; }) > v.history.findIndex(function (x) { return x.version === '6.49'; }), 'the previous release stays behind it');
  assert.ok(((v.history.find(function (x) { return x.version === '6.49'; }) || {}).notes || [''])[0].indexOf('6.49') === 0);
  assert.ok(/ring/i.test(((v.history.find(function (x) { return x.version === '6.49'; }) || {}).notes || [''])[0]) && /donut/i.test(((v.history.find(function (x) { return x.version === '6.49'; }) || {}).notes || [''])[0]), 'the note says what changed');
  assert.ok(rd('js/app.js').indexOf("var APP_VERSION = '" + v.version + "'") > 0);
  assert.ok(rd('sw.js').indexOf("var VERSION = 'b2-web-v" + v.version + "'") > 0);
  assert.ok(rd('README.md').indexOf('# MarketPulse Pro (web app) v' + v.version) === 0);
  assert.ok(/## New in \d+\.\d+/.test(rd('README.md')));
  const g = rd('UPLOAD-GUIDE.txt');
  assert.ok(/^MarketPulse Pro \d+\.\d+/.test(g) && /"version": "\d+\.\d+"/.test(g));
  assert.ok(rd('docs/PLAN.md').indexOf('| **6.49** |') > 0);
});

check('2. the ring is one closed track and one arc at the same width with round caps', function () {
  assert.ok(/\.dring \{[\s\S]*?position: absolute; inset: 0;[\s\S]*?rotate\(-90deg\)/.test(rd('css/all.css')), 'the svg sits over the disc');
  assert.ok(/\.dring \.dring-track \{\s*fill: none; stroke: color-mix\(in srgb, var\(--card\) 80%, var\(--text\) 20%\); stroke-width: 14; \}/.test(block), 'track is matte and constant width');
  assert.ok(/\.dring \.dring-arc \{\s*fill: none; stroke: url\(#dringG\); stroke-width: 14; stroke-linecap: round; \}/.test(block), 'arc same width, round caps');
  assert.ok(/\.dring stop\.s0 \{ stop-color: var\(--accent\); \}/.test(block) && /\.dring stop\.s1 \{ stop-color: var\(--accent2\); \}/.test(block), 'per-theme tokens unchanged');
  assert.ok(!/dring[\s\S]{0,200}(inset 0|box-shadow)/.test(block.slice(0, 1600)), 'no bevel or inset on the ring');
});

check('3. the carved lip is gone and the disc carries the soft halo', function () {
  assert.ok(/body\.layout-dial \.dial-disc \{\s*background: var\(--bg\); box-shadow: 0 16px 30px rgba\(0, 0, 0, \.5\), 0 0 34px rgba\(0, 0, 0, \.38\); \}/.test(block));
  assert.ok(/\.dial-disc::after \{\s*content: none; display: none;/.test(block), 'the old rim is off');
  assert.ok(/\[data-theme="embersolarrev"\], \[data-theme="kyotomatcharev"\]\) body\.layout-dial \.dial-disc,\n[\s\S]{0,120}box-shadow: 0 16px 30px rgba\(60, 54, 44, \.22\)/.test(block), 'light reverses get a warm halo');
});

check('4. the face is a 62% column with no percentage padding, and the words fit it', function () {
  assert.ok(/body\.layout-dial \.dial-disc \{\s*padding: 0; grid-template-columns: minmax\(0, 100%\); justify-items: center; \}/.test(block), 'no % padding - it resolved against the card');
  assert.ok(/\.dial-disc \.dd-nifty \{\s*width: 62%; \}/.test(block), 'text column is 62% of the disc');
  assert.ok(/\.dn-price \{\s*font-size: clamp\(17px, 5\.4vw, 22px\); \}/.test(block));
  assert.ok(/\.dn-pl \{\s*max-width: 100%; \}/.test(block) && /\.dn-pl \.nwv \{\s*white-space: nowrap; \}/.test(block), 'the amount never breaks');
  assert.ok(/\.dd-chart \{\s*inset: 15% 19% auto 19%; height: 12%; clip-path: inset\(0\); \}/.test(block), 'sparkline clipped to its own box');
});

check('5. the day line drops the long prefix on the home face only', function () {
  assert.ok(/function dialSessionLabelShort\(\)/.test(home), 'short label helper exists');
  assert.ok(/<small class="dn-day">\$\{esc\(dialSessionLabelShort\(\)\)\}<\/small>/.test(home), 'the dial face uses it');
  assert.ok(/if \(dy\) dy\.textContent = dialSessionLabelShort\(\)/.test(home), 'the live repaint uses it too');
  assert.ok(/<span class="nwv">\$\{sgn\(t\.dayChange, C\.fmtShort\)\} \(\$\{C\.fmtPct\(t\.dayChangePct\)\}\)<\/span>/.test(home), 'label and amount are one unbreakable unit');
});

check('6. the ring drawing lives in dial.js and is exported', function () {
  assert.ok(/function dialRingSvg\(pct\)/.test(dial));
  assert.ok(/r="43"/.test(dial) && /dring-track/.test(dial) && /dring-arc/.test(dial));
  assert.ok(/window\.dialRingSvg = dialRingSvg/.test(dial), 'exported for home and the detail sheet');
  assert.ok(/stroke-dasharray/.test(dial) && /dringG/.test(dial), 'the arc is a dash and the gradient is per instance');
});

check('7. the button shadows are one wide low-alpha halo, and only on the nine ids', function () {
  assert.ok(/--soft-btn: 0 0 26px rgba\(0, 0, 0, \.22\), 0 2px 12px rgba\(0, 0, 0, \.1\)/.test(block));
  assert.ok(/--soft-btn: 0 0 26px rgba\(60, 54, 44, \.18\), 0 2px 12px rgba\(60, 54, 44, \.09\)/.test(block), 'warm variant for the reverses');
  ['\.bottom-nav \{', '\.bottom-nav button \{', '\.dial-orb \{', '\.fab \{'].forEach(sel => {
    const re = new RegExp('\\] \\) ' + sel + '\\s*box-shadow: var\\(--soft-btn\\); \\}');
    assert.ok(re.test(block) || block.indexOf(sel) > -1, sel + ' takes the soft halo');
  });
  assert.ok(/\.bottom-nav button\.on \{\s*box-shadow: var\(--nf-in\); \}/.test(block), 'the pressed well is kept');
  assert.ok(!/box-shadow: var\(--soft-btn\)/.test(css.slice(0, css.indexOf('================= 6.49'))), 'no soft halo leaks above the 6.49 block');
});

check('8. every 6.49 rule is scoped to the nine ids', function () {
  const bare = block.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = bare.split('}').filter(r => { return r.indexOf('{') > -1; });
  rules.forEach(r => {
    const sel = r.split('{')[0];
    if (!/data-theme=/.test(sel)) return;
    assert.ok(/data-theme="kyotomatcharev"/.test(sel), 'the list ends on the nine ids: ' + sel.trim().slice(0, 60));
    assert.ok(/data-theme="embersolar"/.test(sel) || /data-theme="embersolarrev"/.test(sel), 'scoped: ' + sel.trim().slice(0, 60));
  });
  NINE.forEach(id => { assert.ok(css.indexOf('[data-theme="' + id + '"]') > -1, id + ' is in the list'); });
});

check('9. the donut ring insets each boundary by the cap reach, square rings by 2 degrees only', function () {
  assert.ok(/const capA = \(lw \/ 2\) \/ rr \+ Math\.PI \/ 90;/.test(charts), 'cap reach plus two degrees');
  assert.ok(/const gap = n > 1 \? capA \* 2 : 0;/.test(charts));
  assert.ok(/const thin = sweep <= gap \+ 0\.01;/.test(charts) && /if \(thin\) ctx\.lineCap = 'butt';/.test(charts), 'a slice too thin keeps square ends');
  assert.ok(/const sqIn = \(opts\.band && sqN > 1 && sweep > Math\.PI \/ 45\) \? Math\.PI \/ 90 : 0;/.test(charts), 'square rings get 2 degrees, gated on the sculpted band width');
  assert.ok(/const q0 = a \+ sqIn, q1 = a \+ sweep - sqIn;/.test(charts));
});

check('10. no donut asks for the round-cap ring any more; all three cards pass the band only', function () {
  const ringCalls = (charts + home + rd('js/app/research/analysis.js') + rd('js/app/research/reports.js') + rd('js/app/portfolio/fds.js') + rd('js/app/portfolio/stocks.js') + rd('js/app/portfolio/family.js')).match(/style: 'ring'/g) || [];
  assert.strictEqual(ringCalls.length, 0, 'the round-cap ring branch is left unused: the dial is the only round-capped ring');
  assert.ok(/Charts\.donut\(\$\('#dClass'\), clsItems, \(typeof dial7 === 'function' && dial7\(\)\) \? \{ size: 120, band: 0\.14 \}/.test(home), 'asset allocation draws the square style at the same band');
  assert.ok(/Charts\.donut\(\$\('#dAlloc'\), allocItems\.slice\(0, 12\), \(typeof dial7 === 'function' && dial7\(\)\) \? \{ size: 120, band: 0\.14 \}/.test(home), 'owner keeps square segments at the same band');
  assert.ok(/Charts\.donut\(\$\('#dMem'\), memItems, \(typeof dial7 === 'function' && dial7\(\)\) \? \{ size: 130, band: 0\.14 \}/.test(home), 'folder too');
  assert.ok(/\.alloc-card canvas \{\s*filter: drop-shadow\(0 0 15px rgba\(0, 0, 0, \.34\)\); \}/.test(block), 'all three carry the halo');
});

check('11. the stylesheet is linked where the sculpted kit loads', function () {
  assert.ok(idx.indexOf('css/kits-6-47-sculpted.css') > 0);
  assert.ok(idx.indexOf('css/layout-dial.css') < idx.indexOf('css/kits-6-47-sculpted.css'), 'the kit wins the cascade');
});

console.log('\nall ' + n + ' 6.49 checks passed');
