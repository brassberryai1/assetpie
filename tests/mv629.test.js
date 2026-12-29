// 6.30: the round pull tab is a breathing star, drawn not emoji.
// 6.40: Rajiv asked for the star to go. The tab is now a plain thin edge handle, nothing drawn on it, nothing breathing.
// Run: node tests/mv629.test.js
var fs = require('fs');
var path = require('path');
var root = path.join(__dirname, '..');
function rd(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }

var fails = 0;
function check(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

var css = rd('css/app.css');
var nav = rd('js/app/core/nav.js');
var tabCss = css.slice(css.indexOf('.sp-tab {'), css.indexOf('@media (prefers-reduced-motion: reduce) { body.sp-pulse .sp-tab::before'));
var tabMarkup = nav.slice(nav.indexOf('class="sp-tab"'), nav.indexOf('class="sp-tab"') + 400);

check('the round tab is gone: no pill, no round background, no glyph', function () {
  assert(/\.sp-tab \{[^}]*background: none/.test(tabCss), 'no background behind the star');
  assert(!/border-radius: 50%/.test(tabCss.slice(0, 400)), 'not a circle any more');
  assert(/\.sp-tab span \{ display: none; \}/.test(tabCss), 'the old glyph is hidden');
  assert(tabMarkup.indexOf('\u2728') < 0, 'no sparkle emoji in the tab');
  assert(!/[\u2600-\u27BF\uD83C-\uDBFF]/.test(tabMarkup), 'no emoji at all in the tab markup');
});

check('6.40: the star is switched off in the last stylesheet, and a plain handle takes its place', function () {
  var late = rd('css/layout-dial.css');
  assert(/\.sp-tab::before \{ content: none !important; \}/.test(late), 'the star shape is not drawn any more');
  assert(/html body \.side-panel \.sp-tab \{[^}]*width: 5px !important; height: 56px !important/.test(late), 'a thin handle instead');
  assert(/html body \.side-panel \.sp-tab \{[^}]*animation: none !important/.test(late), 'and it does not move');
  assert(/html body \.side-panel \.sp-tab \{[^}]*box-shadow: none !important/.test(late), 'no glow of its own');
});

check('the breathing switch still exists, and 6.40 leaves it nothing to breathe', function () {
  assert(/body\.sp-pulse \.sp-tab::before \{ animation: spBreathe/.test(tabCss), 'the 6.30 rule is still in app.css');
  assert(/\.sp-tab::before \{ content: none !important; \}/.test(rd('css/layout-dial.css')), 'and 6.40 draws nothing on it, so the pulse has nothing to scale');
});

check('the handle is dim, brighter with the panel open, and clearly there to tap again', function () {
  var late = rd('css/layout-dial.css');
  assert(/html body \.side-panel \.sp-tab \{[^}]*opacity: \.5 !important/.test(late), 'quiet when closed');
  assert(/html body\.sp-open \.side-panel \.sp-tab \{ opacity: \.85 !important; \}/.test(late), 'brighter when the panel is open');
});

check('it fades while he scrolls and comes back when the screen is still', function () {
  assert(/html body\.sp-scrolling \.side-panel \.sp-tab \{ opacity: \.12 !important; \}/.test(rd('css/layout-dial.css')), 'almost gone while scrolling');
  assert(/body\.sp-scrolling \.sp-tab::before \{ animation: none; \}/.test(tabCss), 'and still while scrolling');
  assert(/addEventListener\('scroll'/.test(nav) && /classList\.add\('sp-scrolling'\)/.test(nav), 'the scroll listener');
  assert(/setTimeout\(\(\) => \{ document\.body\.classList\.remove\('sp-scrolling'\); \}, 520\)/.test(nav), 'and it comes back half a second after the screen stops');
});

check('the phone\u2019s reduced-motion setting is respected, the same rule the ticker follows', function () {
  assert(/@media \(prefers-reduced-motion: reduce\) \{ body\.sp-pulse \.sp-tab::before \{ animation: none; \} \}/.test(css), 'one size, no breathing');
});

check('the pulse is one gate, so removing it is one line', function () {
  assert(/function spPulseOn\(\) \{ return S\.settings\.spPulse !== false; \}/.test(nav), 'one function decides');
  assert(/document\.body\.classList\.toggle\('sp-pulse', spPulseOn\(\)\);/.test(nav), 'and one line applies it');
});

check('two switches: stop the breathing, or remove the star with the panel', function () {
  assert(/'#spPulse', body\)\.onchange/.test(nav), 'the breathing switch');
  assert(/S\.settings\.spPulse = this\.checked/.test(nav), 'saved on the device');
  assert(/'#spOn', body\)\.onchange = function \(\) \{ S\.settings\.sidePanel = this\.checked/.test(nav), 'and Show side panel off still removes the whole panel');
  assert(/id="spPulse"\$\{\(spPulseOn\(\) \? ' checked' : ''\)\}/.test(nav), 'on by default');
});

check('a swipe near the star belongs to the page', function () {
  assert(nav.indexOf("// 4.26: swipe the handle toward the screen") < 0, 'the edge-swipe gesture on the tab is gone');
  assert(/the star is a tap target only/.test(nav), 'and the reason is written down');
  assert(/\$\('#spTab', box\)\.onclick/.test(nav), 'tap still opens and closes the panel');
});

check('nothing else moves: the star has its own hit area and takes no space in the layout', function () {
  assert(/\.sp-tab::after \{ content: ''; position: absolute; inset: -12px; \}/.test(tabCss), 'a finger target that is not layout');
  assert(/\.side-panel \{ position: fixed;/.test(css), 'the panel is still fixed, so no content is pushed');
});

check('version 6.40 everywhere, with this build in the notes', function () {
  var v = JSON.parse(rd('version.json'));
  assert(/^\d+\.\d+$/.test(v.version), 'version.json');
  assert(v.history[0].version === v.version, 'history carries it first');
  var notes = (v.notes.concat(v.history.reduce(function (a, h) { return a.concat(h.notes || []); }, [])).join(' '));
  assert(notes.indexOf('star') > 0, 'the notes mention the star');
  assert(rd('js/app.js').indexOf("var APP_VERSION = '" + v.version + "'") > 0, 'APP_VERSION');
  assert(rd('sw.js').indexOf("var VERSION = 'b2-web-v" + v.version + "'") > 0, 'sw.js VERSION');
  assert(rd('README.md').indexOf('# MarketPulse Pro (web app) v' + v.version) === 0, 'README title');
});

if (fails) { console.log('\n' + fails + ' check(s) failed'); process.exit(1); }
console.log('\nall 6.30/6.40 tab checks passed');
