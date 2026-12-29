/* node tests/mv647.test.js - 6.49: the Card layout's P&L card shows the NIFTY 50 index panel and the session sparkline
 * in its right half in every theme, and the price-status line on the net-worth card follows that card's own ink instead
 * of being forced white. Rajiv circled the empty right half of the Last session card on Rose Dial in 6.46. */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const rd = p => { return fs.readFileSync(path.join(ROOT, p), 'utf8'); };
let n = 0;
function check(name, fn) { fn(); n++; console.log('ok ' + n + ' - ' + name); }

const lay = rd('css/layout-dial.css');
const kits = rd('css/kits-6-45.css');
const home = rd('js/app/portfolio/home.js');

check('1. the card layout has an index panel rule of its own', function () {
  assert.ok(/body\.layout-hero \.dd-nifty \{ display: grid;/.test(lay), 'layout-hero shows .dd-nifty');
  assert.ok(/body\.layout-hero \.dd-chart \{ display: block;/.test(lay), 'layout-hero shows .dd-chart');
  assert.ok(/body\.layout-hero \.dial-disc \{[^}]*grid-template-columns: minmax\(0, 1fr\) minmax\(0, 38%\)/.test(lay),
    'the card is two columns: P&L left, index panel right');
  assert.ok(/body\.layout-hero \.dd-chart \{[^}]*inset: 0; width: 100%; height: 100%/.test(lay), 'the session line is a full-bleed card background, edge to edge');
  assert.ok(/body\.layout-hero \.dial-disc::before \{[^}]*background: inherit/.test(lay), 'a scrim of the card\'s own paint sits between the line and the text');
  assert.ok(/-webkit-mask-image: linear-gradient\(90deg, #000 0 42%, transparent 74%\)/.test(lay), 'the scrim fades out towards the right so the line shows');
});

check('2. the big number cannot wrap next to the panel', function () {
  assert.ok(/body\.layout-hero \.dd-txt \.dd-big \{ white-space: nowrap;/.test(lay), 'nowrap on the day P&L in the card layout');
});

check('3. the rules do not leak into the other layouts', function () {
  // every rule this build added for the card layout is scoped to body.layout-hero
  const block = lay.slice(lay.indexOf('6.47: P&L card layout'));
  const rules = block.split('\n').filter(l => { return l.trim() && l.indexOf('{') > 0 && l.indexOf('.dring') < 0; });
  assert.ok(rules.length >= 8, 'the 6.47 block is there');
  rules.forEach(l => {
    assert.ok(/layout-hero/.test(l), 'rule is scoped to the card layout: ' + l.slice(0, 80));
  });
  assert.ok(/\.dd-nifty, \.dd-chart \{ display: none; \}/.test(lay), 'the old hide rule is still in place for the other layouts');
  assert.ok(/body\.layout-dial \.dd-nifty \{ display: grid;/.test(lay), 'the Dial layout still shows the panel');
  assert.ok(/body\.layout-strip \.dial-idx \{ display: grid;/.test(lay), 'the Strip layout still shows its index tiles');
});

check('4. the panel is drawn from the same markup the Dial layout uses', function () {
  assert.ok(/class="dd-nifty"/.test(home) && /class="dn-price"/.test(home) && /class="dn-chg"/.test(home), 'nifty panel markup');
  assert.ok(/<span class="dd-chart" aria-hidden="true">/.test(home), 'sparkline markup');
  assert.ok(/n\.has \? esc\(n\.f\.price\) : '--'/.test(home), 'no index quote still renders a panel, never an empty box');
});

check('5. the price-status line follows the card ink', function () {
  assert.ok(/html body \.card\.hero \.hero-status \.pstat:not\(\.warn\) \{ color: inherit; \}/.test(kits),
    'the line inherits the hero card text colour');
  assert.ok(/\.hero \.pstat\.muted \{ background: none; padding: 0; opacity: \.85; color: #fff; \}/.test(rd('css/app.css')),
    'the old forced-white rule is still in app.css, overridden by the 6.47 rule above');
});

check('6. the sheets that changed are in the offline precache list', function () {
  const sw = rd('sw.js');
  if (sw.indexOf("'css/all.css'") > 0) {
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'css/all.css')), 'css/all.css exists');
  } else {
    ['css/layout-dial.css', 'css/kits-6-45.css', 'css/app.css'].forEach(f => {
      assert.ok(sw.indexOf("'" + f + "'") > 0, f + ' is precached');
    });
  }
});

check('7. version sync', function () {
  const v = JSON.parse(rd('version.json'));
  const app = rd('js/app.js');
  assert.ok(v.version && /^\d+\.\d+/.test(v.version));
  assert.strictEqual(v.history[0].version, v.version);
  assert.ok(v.history.some(h => h.version === '6.47'), 'the 6.47 release stays in history');
  assert.ok(app.indexOf("var APP_VERSION = '" + v.version + "'") > 0);
  assert.ok(rd('sw.js').indexOf("var VERSION = 'b2-web-v" + v.version + "'") > 0);
});

console.log('\nall ' + n + ' 6.47 checks passed');
