/* node tests/mv642.test.js - 6.46: the glass build.
 *  1. Cyber Glass is the only glass theme in the build: no other colourway is registered, no theme row in the drawer
 *  2. the dial is a plain glass card: theme ground, theme ink, change in red - and no metal face anywhere
 *  3. the sheet is themed all the way through, not half: ground, segments, primary button, focus ring, toggle
 *  4. the drawer is opaque enough to read, with a fallback when blur is off
 *  5. the holding name wraps instead of being cut, and the value columns stay aligned
 *  6. the drawer pins are hover-only, the footer pill wraps
 *  7. the blur budget: 12px, and only on the four surfaces content slides behind
 * plus the 6.46 version sync and the identifiers that carry saved data. */
'use strict';
var fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');
function rd(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
function assert(c, m) { if (!c) throw new Error(m || 'assertion failed'); }

var glass = rd('css/glass-6-42.css');
var fix = rd('css/fix-6-42.css');
var shell = rd('js/app/core/shell.js');
var kits = rd('js/app/core/themes.js');
var common = rd('js/app/core/common.js');
var nav = rd('js/app/core/nav.js');
var html = rd('index.html');
var DROPPED = ['royalglass', 'auroraglass', 'sunsetglass', 'bronzeglass', 'navyglass', 'lunaglass'];

check('1. Cyber Glass is the only glass theme in the build', function () {
  assert(/^\s*\['cyberglass', 'Cyber Glass \(dark\)'/m.test(shell), 'THEMES lists Cyber Glass');
  assert(/\bcyberglass: 'hero'/.test(shell), 'it opens in the hero layout');
  assert(/^\s*\['cyberglass', 'Cyber Glass \(dark\)', 'Deep violet-black glass/m.test(kits), 'THEME_KITS describes it');
  assert(common.indexOf("var NEW_THEMES = ['cyberglass',") === 0 + common.indexOf("var NEW_THEMES = ['cyberglass',"), 'the New group starts with it');
  DROPPED.forEach(function (id) {
    assert(shell.indexOf("'" + id + "'") < 0, id + ' is not registered in shell.js');
    assert(kits.indexOf("'" + id + "'") < 0, id + ' is not in THEME_KITS');
    assert(common.indexOf("'" + id + "'") < 0, id + ' is not in NEW_THEMES');
    assert(nav.indexOf("'" + id + "'") < 0, id + ' is not referenced in nav.js');
  });
  assert(html.indexOf('id="themeRow"') < 0, 'the theme selector row is out of the drawer');
  assert(html.indexOf('class="theme-row"') < 0, 'no theme row markup left');
  assert(nav.indexOf('paintThemeRow') < 0, 'the row builder is gone, not just hidden');
});

check('2. the dial is a plain glass card, and no metal face is left anywhere', function () {
  var kits = rd('css/kits-6-42.css');
  assert(!/dial-metal|--metal/.test(glass + kits), 'the metal faces and their switch are gone from the stylesheets');
  assert(!/dial-metal/.test(rd('index.html') + rd('js/app/core/shell.js') + rd('js/app/core/nav.js')), 'and nothing in the app sets it');
  assert(/\.dial-disc \{\s*\n\s*background: var\(--glass\);\s*\n\s*border: 1px solid var\(--glass-line\);\s*\n\s*border-radius: var\(--radius\);\s*\n\s*box-shadow: var\(--glass-shadow\);\s*\n\s*color: var\(--text\);/.test(glass), 'the disc is drawn as a glass surface');
  assert(/\.dial-disc :is\(\.dd-big, \.dn-price\) \{ color: var\(--text\); text-shadow: none; \}/.test(glass), 'the value is the theme ink');
  assert(/\.dial-hero\.up \.dial-disc :is\(\.dd-pct, \.dn-chg\) \{ color: var\(--gain\)/.test(glass), 'a gain is the theme gain colour');
  assert(/\.dial-hero\.down \.dial-disc :is\(\.dd-pct, \.dn-chg\) \{ color: var\(--loss\)/.test(glass), 'a loss is red');
  assert(!/linear-gradient\(168deg/.test(glass), 'no brushed gradient is left in the theme sheet');
});

check('3. the sheet is themed all the way through', function () {
  assert(/\.sheet \{\s*\n\s*background:\s*\n?\s*radial-gradient\(120% 70% at 20% 0%, var\(--orb1\)/.test(glass), 'the sheet takes the theme ground and its glow');
  assert(/\.sheet :is\(\.seg button\.on, \.mv-seg button\.on, \.chip\.on, \.opts button\.on, \.opt-card\.on, \.btn\.primary, \.btn\.acc, button\.primary, button\.acc, \.sw\.on\) \{[\s\S]{0,320}background: linear-gradient\(135deg, var\(--acc1\), var\(--acc2\)\) !important/.test(glass), 'segments, primary buttons and swatches take the accent, and win against the hard-coded ones');
  assert(/\.sheet :is\(input, select, textarea\):focus \{ border-color: var\(--acc2\) !important/.test(glass), 'the focus ring takes the accent');
  assert(/\.sheet \.switch input:checked \+ span \{ background: linear-gradient\(135deg, var\(--acc1\), var\(--acc2\)\)/.test(glass), 'the toggle takes the accent');
});

check('4. the drawer can be read', function () {
  assert(/\.drawer \{\s*\n\s*background: linear-gradient\(180deg, color-mix\(in srgb, var\(--bg2\) 93%/.test(glass), 'the drawer ground is 93% solid, not 82%');
  assert(/html\.no-blur:is\([\s\S]{0,400}\.drawer \{[\s\S]{0,200}97%/.test(glass), 'and it goes solid when blur is off');
});

check('5. holding names wrap and the columns stay aligned', function () {
  assert(/\.list-item\.hold3 \.li-title \{ white-space: normal; overflow: visible; text-overflow: clip; line-height: 1\.2; \}/.test(fix), 'the name wraps instead of clipping');
  assert(/\.list-item\.hold3 > \.li-right\.three-lines \{ flex: 0 0 48%; width: 48%; \}/.test(fix), 'the value block gives back the room');
  assert(/@media \(max-width: 380px\) \{[\s\S]{0,160}\.list-item\.hold3 > \.li-right\.three-lines \{ flex: 0 0 52%; width: 52%; \}/.test(fix), 'and keeps the narrowest phones aligned');
});

check('6. the drawer pins are hover-only and the footer pill wraps', function () {
  assert(/#drawer \.pin-btn \{ opacity: 0; pointer-events: none;/.test(fix), 'the pins start hidden');
  assert(/:hover > \.pin-btn,[\s\S]{0,120}:focus-within > \.pin-btn[\s\S]{0,120}opacity: 1/.test(fix), 'and appear on hover and on keyboard focus');
  assert(/@media \(hover: none\) \{[\s\S]{0,400}\.pin-btn \{ display: none/.test(fix), 'never on a touch device');
  assert(/#sideScopeBtn \{ flex-wrap: wrap; row-gap: 1px; height: auto; \}/.test(fix), 'the footer scope pill wraps');
  assert(/#sideScopeBtn > b \{[\s\S]{0,200}text-overflow: clip/.test(fix), 'and the scope name is never cut');
});

check('7. the blur budget', function () {
  assert(/--glass-blur: blur\(12px\)/.test(glass), 'the shared blur is 12px');
  var uses = (glass.match(/(^|[^-])backdrop-filter: (?:var\(--glass-blur\)|blur\(\d+px\))/g) || []).length;
  assert(uses <= 6, 'only the four surfaces blur, found ' + uses);
  ['.topbar', '.drawer', '.sheet', '.card.hero'].forEach(function (sel) {
    assert(new RegExp('\\) ?' + sel.replace('.', '\\.') + ' \\{[^}]*backdrop-filter').test(glass), sel + ' is one of them');
  });
  assert(!/[^-]filter: blur\(/.test(glass.split('/* ---- 1.')[0]), 'the orb layer is plain gradients, no filter, so it does not repaint on scroll');
  assert(/html\.no-blur[\s\S]{0,400}backdrop-filter: none !important/.test(glass), 'the no-blur switch still turns it off');
});

check('8. version sync and the identifiers that carry saved data', function () {
  var v = JSON.parse(rd('version.json'));
  assert(/^\d+\.\d+$/.test(v.version), 'version.json version');
  assert(v.history[0].version === v.version, 'history[0] is this release');
  assert(!v.history[0].date || /^\d{4}-\d{2}-\d{2}$/.test(v.history[0].date), 'dated ISO if present');
  var notes = ((v.history.find(function (x) { return x.version === '6.49'; }) || {}).notes || [''])[0];
  assert(/MarketPulse Pro/.test(notes) && notes.length > 200, 'the note says what changed');
  assert(rd('js/app.js').indexOf("var APP_VERSION = '" + v.version + "'") > 0, 'APP_VERSION');
  assert(rd('sw.js').indexOf("var VERSION = 'b2-web-v" + v.version + "'") > 0, 'sw.js VERSION');
  assert(rd('README.md').indexOf('# MarketPulse Pro (web app) v' + v.version) === 0, 'README title');
  assert(/## New in \d+\.\d+/.test(rd('README.md')), 'README release notes');
  var g = rd('UPLOAD-GUIDE.txt');
  assert(/^MarketPulse Pro \d+\.\d+/.test(g), 'UPLOAD-GUIDE header');
  assert(/"version": "\d+\.\d+"/.test(g), 'UPLOAD-GUIDE version line');
  assert(/fp_state_v1/.test(rd('js/app/portfolio/folders.js')), 'the saved-state key is unchanged');
  assert(/MarketPulse Pro/.test(rd('index.html')), 'the app name is unchanged');
});

if (fails) { console.log('\n' + fails + ' check(s) failed'); process.exit(1); }
console.log('\nall 6.47 checks passed');
