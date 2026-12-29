/* node tests/mv648.test.js - 6.49: the seven sculpted 3D dial themes from Rajiv's own sheet, their two reverse-colour
 * variants, the five class orbs under the dial and the one big round dial that opens from the orbs, the allocation pills,
 * a legend row and the Stocks / Mutual funds / FDs screens. Scope: the sculpted pattern and the orbs belong to the nine
 * new ids only; every other theme keeps its own look and the shared detail view draws the theme's own surface. */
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
const TOKENS = {
  embersolar: ['#292C36', '#353946', '#FFCB3B', '#EF3F3E'],
  kyotomatcha: ['#252622', '#5A7D57', '#B8332A', '#E0D6BF'],
  graphitelime: ['#1E2022', '#2C3035', '#C6FF00', '#FF5722'],
  midnightemerald: ['#0D2818', '#163F28', '#D4AF37', '#34D399'],
  royalplum: ['#3A0353', '#804A8A', '#F8D299', '#F59E51'],
  satrana: ['#043934', '#0E5F56', '#C49A5B', '#FCECD5'],
  olivecitron: ['#2A2621', '#6D6F66', '#C9C555', '#E8E6DC']
};
const shell = rd('js/app/core/shell.js');
const css = rd('css/kits-6-47-sculpted.css');
const dcss = rd('css/dial-detail-6-48.css');
const dial = rd('js/app/portfolio/dial.js');
const home = rd('js/app/portfolio/home.js');
const hold = rd('js/app/portfolio/holdings.js');
const idx = rd('index.html');
const sw = rd('sw.js');
const common = rd('js/app/core/common.js');

check('1. the seven themes are in THEMES, on the Dial layout, with a tabs menu', function () {
  SEVEN.forEach(id => {
    assert.ok(new RegExp("\\['" + id + "', '[^']+', true, '#").test(shell), id + ' is a dark theme row in THEMES');
    assert.ok(new RegExp('\\b' + id + ": 'dial'").test(shell), id + ' sits on the Dial layout');
    assert.ok(new RegExp('\\b' + id + ": 'tabs'").test(shell), id + ' uses the tabs menu');
  });
});

check('2. the two reverse variants exist and are light themes on the Dial layout', function () {
  REV.forEach(id => {
    assert.ok(new RegExp("\\['" + id + "', '[^']+', false, '#").test(shell), id + ' is a light theme row');
    assert.ok(new RegExp('\\b' + id + ": 'dial'").test(shell), id + ' sits on the Dial layout');
    assert.ok(new RegExp('\\b' + id + ": 'tabs'").test(shell), id + ' uses the tabs menu');
  });
});

check('3. every printed colour is in the stylesheet exactly as his sheet prints it', function () {
  Object.keys(TOKENS).forEach(id => {
    const block = css.slice(css.indexOf('html[data-theme="' + id + '"] {'), css.indexOf('}', css.indexOf('html[data-theme="' + id + '"] {')));
    TOKENS[id].forEach(hex => { assert.ok(block.indexOf(hex) > 0, id + ' carries ' + hex); });
    assert.ok(/--bg: /.test(block) && /--accent: /.test(block) && /--accent2: /.test(block), id + ' names its tokens');
  });
});

check('4. the sculpted rules reach only the nine ids: no unscoped selector in the kit', function () {
  const body = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const blocks = body.split('}').map(b => { return b.trim(); }).filter(b => { return b.length; });
  let bare = [];
  blocks.forEach(b => {
    if (b.indexOf('{') < 0) return;
    const sel = b.slice(0, b.indexOf('{')).trim();
    if (sel.indexOf('data-theme=') >= 0) return;
    // the painted preview on a theme card is keyed to its own id, which is the same scope
    if (NINE.some(id => { return sel.indexOf('.thp-' + id) >= 0; })) return;
    bare.push(sel.slice(0, 60));
  });
  assert.deepStrictEqual(bare, [], 'unscoped selectors: ' + bare.join(' | '));
});

check('5. the nine ids are the "New" group, and nothing else moved into it', function () {
  const m = common.match(/var NEW_THEMES = \[([^\]]*)\]/);
  assert.ok(m, 'NEW_THEMES exists');
  const ids = m[1].split(',').map(s => { return s.trim().replace(/'/g, ''); }).filter(Boolean);
  assert.deepStrictEqual(ids, NINE, 'NEW_THEMES holds exactly the nine');
});

check('6. the new sheet and the new script are linked and precached', function () {
  assert.ok(idx.indexOf('css/kits-6-47-sculpted.css') > 0 && idx.indexOf('css/dial-detail-6-48.css') > 0, 'both sheets are linked');
  assert.ok(idx.indexOf('js/app/portfolio/dial.js') > 0, 'the dial module is loaded');
  assert.ok(sw.indexOf("'css/kits-6-47-sculpted.css'") > 0 && sw.indexOf("'css/dial-detail-6-48.css'") > 0, 'both sheets are precached');
  assert.ok(sw.indexOf("'js/app/portfolio/dial.js'") > 0, 'the dial module is precached');
  assert.ok(idx.indexOf('js/app/portfolio/dial.js') > idx.indexOf('js/app/portfolio/home.js'), 'dial.js loads after home.js');
});

check('7. five orbs, and the class each one picks is a real class filter', function () {
  assert.ok(/var DIAL_ORBS = \[\['', 'ALL'[^\]]*\], \['stock', 'EQ'[^\]]*\], \['mf', 'MF'[^\]]*\], \['fd', 'FD'[^\]]*\], \['sgb', 'GLD'/.test(dial), 'ALL / EQ / MF / FD / GLD');
  assert.ok(/function dialOrbsHtml\(\)/.test(dial) && /data-dorb=/.test(dial), 'the orbs are buttons with their class on them');
  assert.ok(/setClsFilter\(k\)/.test(dial), 'an orb sets the class filter the whole screen already uses');
  assert.ok(/if \(!dial7\(\)\) return ''/.test(dial), 'no orbs outside the nine ids');
  assert.ok(/\.dial-orb\.on, [\s\S]{0,400}\.dial-orb:active/.test(css), 'the chosen orb stays sunk in its well');
});

check('8. one big round dial, reachable from the orbs, a pill, a legend row and the three class screens', function () {
  assert.ok(/function openDialSlice\(spec\)/.test(dial), 'one shared view');
  assert.ok(/openSheet\('\\u25C9 ' \+ s\.label/.test(dial), 'it opens in the app sheet, not a second kind of overlay');
  assert.ok(/kind: 'cls', key: k/.test(dial), 'the orb opens it for the class it picked');
  assert.ok(/\.cls-chips\[data-ccard="alloc"\] \[data-ccls\]/.test(dial), 'an allocation pill opens it');
  assert.ok(/kind === 'sector' \|\| kind === 'industry' \|\| kind === 'person'/.test(dial), 'only legend rows a slice can be built from are made tappable');
  assert.ok(/\.dial-tabbtn/.test(dial), 'the class screens get their own door');
  assert.ok(/if \(typeof bindDialEntries === 'function'\) bindDialEntries\(el\);/.test(home), 'wired on the dashboard render');
  assert.ok(/if \(typeof bindDialEntries === 'function'\) bindDialEntries\(el\);/.test(hold), 'wired on the holdings render');
  assert.ok(/data-lgkind="\$\{esc\(dashAlloc\)\}"/.test(home), 'the allocation card says how it is grouped');
  assert.ok(/id="ddExpand"/.test(home), 'the dial itself has the door on it');
});

check('9. the shared view draws the theme\'s own surface: no carved chrome in the shared sheet', function () {
  assert.ok(dcss.indexOf('box-shadow') > 0, 'the shared sheet has its own plain depth');
  assert.ok(!/inset 0 [1-9]px/.test(dcss), 'no carved inner lip in the shared stylesheet');
  assert.ok(!/data-theme=/.test(dcss), 'the shared stylesheet is not keyed to any theme');
  assert.ok(/\.dds-face \{ position: absolute; inset: 8px; border-radius: 50%; background: var\(--card\)/.test(dcss), 'the shared face is the theme card');
  assert.ok(/html:is\(\[data-theme="embersolar"\][\s\S]{0,400}\.dds-face \{ inset: 17px;/.test(css), 'only the nine carve it');
});

check('10. the dial\'s numbers clear 4.5:1 on the carved face in all nine', function () {
  assert.ok(/--loss-lt: color-mix\(in srgb, var\(--loss\) 52%, #fff 48%\)/.test(css), 'the day line is lifted on the dark faces');
  assert.ok(/html\[data-theme="kyotomatcha"\] \{ --loss-lt: color-mix\(in srgb, var\(--loss\) 44%, #fff 56%\)/.test(css), 'Kyoto is lifted further');
  assert.ok(/\.dial-disc \.dn-price \{ color: var\(--text\)/.test(css), 'the index price is the theme ink');
  REV.forEach(id => { assert.ok(css.indexOf('[data-theme="' + id + '"]') > 0, id + ' has its own reverse rules'); });
  assert.ok(/html:is\(\[data-theme="embersolarrev"\], \[data-theme="kyotomatcharev"\]\) \.hero \{ color: var\(--text\)/.test(css), 'the hero ink turns round on the light plate');
});

check('11. the reverse variants reverse the geometry: light base, dark lip at the top of a groove', function () {
  const rev = css.slice(css.indexOf('html[data-theme="embersolarrev"] { --bg:'));
  assert.ok(/--bg: #E8E4DA; --card: #F7F3EA/.test(rev), 'the matte base became the light tone');
  assert.ok(/inset 0 5px 14px rgba\(80, 70, 55, \.26\), inset 0 -4px 10px rgba\(255, 255, 255, \.9\)/.test(rev), 'the disc lip is reversed');
  assert.ok(/inset 0 1px 0 rgba\(120, 108, 88, \.22\), inset 0 -1px 0 rgba\(255, 255, 255, \.95\)/.test(rev), 'the groove is reversed');
});

check('12. version 6.49 in APP_VERSION, sw.js, version.json, README, UPLOAD-GUIDE, PLAN', function () {
  const v = JSON.parse(rd('version.json'));
  const app = rd('js/app.js');
  assert.strictEqual(v.version, '6.49');
  assert.strictEqual(v.history[0].version, '6.49');
  assert.strictEqual(v.history[0].version, '6.49');
  assert.strictEqual(v.history[1].version, '6.48');
  assert.ok(v.notes[0].indexOf('6.49') === 0);
  assert.ok(/sculpted|reverse|orb/i.test(v.notes[0]), 'the note says what changed');
  assert.ok(app.indexOf("var APP_VERSION = '6.49'") > 0);
  assert.ok(rd('sw.js').indexOf("var VERSION = 'b2-web-v6.49'") > 0);
  assert.ok(rd('README.md').indexOf('# MarketPulse Pro (web app) v6.49') === 0);
  assert.ok(rd('README.md').indexOf('## New in 6.49') > 0);
  const g = rd('UPLOAD-GUIDE.txt');
  assert.ok(g.indexOf('MarketPulse Pro 6.49') === 0 && g.indexOf('"version": "6.49"') > 0);
  assert.ok(rd('docs/PLAN.md').indexOf('| **6.49** |') > 0);
});

console.log('\nall ' + n + ' 6.49 checks passed');
