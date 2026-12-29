/* node tests/mv639.test.js - 6.39: the app is renamed to MarketPulse Pro (display only) in the new
 * marketpulse-pro repository, every saved-data and sync identifier stays exactly as it was, the old
 * default name still maps to the new one, the top-bar title fits narrow phones, and the test
 * fixtures are made-up instead of personal.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const rd = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const has = (rel, ...needles) => needles.forEach(x => assert.ok(rd(rel).indexOf(x) >= 0, rel + ' keeps ' + x));

let n = 0, bad = 0;
function check(name, fn) {
  n++;
  try {
    fn();
    console.log('ok   ' + name);
  } catch (e) {
    bad++;
    console.log('FAIL ' + name + ': ' + (e.stack || e.message));
  }
}

check('version 6.39 synchronized across app, sw, version.json, README and UPLOAD-GUIDE', function () {
  const v = JSON.parse(rd('version.json'));
  assert.match(v.version, /^\d+\.\d+$/);
  assert.strictEqual(v.history[0].version, v.version);
  assert.ok(/MarketPulse Pro/.test(((v.history.find(function (x) { return x.version === '6.49'; }) || {}).notes || [''])[0]), 'the note names the app');
  assert.ok(rd('js/app.js').indexOf("var APP_VERSION = '" + v.version + "'") > 0);
  assert.ok(rd('sw.js').indexOf("var VERSION = 'b2-web-v" + v.version + "'") > 0);
  assert.ok(rd('README.md').indexOf('# MarketPulse Pro (web app) v' + v.version) === 0);
  assert.ok(rd('README.md').indexOf('## New in 6.39') > 0);
  const g = rd('UPLOAD-GUIDE.txt');
  assert.ok(/^MarketPulse Pro \d+\.\d+/.test(g) && g.indexOf('marketpulse-pro') > 0 && /"version": "\d+\.\d+"/.test(g));
});

check('the new name is what the phone shows: page title, splash, top bar, manifest, app core', function () {
  const html = rd('index.html'), man = JSON.parse(rd('manifest.webmanifest'));
  assert.ok(/<title>MarketPulse Pro<\/title>/.test(html));
  assert.ok(html.indexOf('id="tbTitle">MarketPulse Pro<') > 0);
  assert.ok(html.indexOf('class="splash-title" id="splashTitle" aria-label="MarketPulse Pro"') > 0);
  assert.ok(html.indexOf('Dugar Family') < 0 && html.indexOf('MarketView') < 0, 'no old display name in the shell');
  assert.strictEqual(man.name, 'MarketPulse Pro');
  assert.strictEqual(man.short_name, 'MarketPulse Pro');
  assert.ok(man.description.indexOf('MarketPulse Pro') === 0);
  assert.ok(rd('js/app.js').indexOf("var APP_NAME = 'MarketPulse Pro', APP_FAMILY = 'Portfolio tracker'") > 0);
  assert.ok(rd('js/appname.js').indexOf("const DEFAULT_NAME = 'MarketPulse Pro'") > 0);
  assert.ok(rd('js/appname.js').indexOf("const DEFAULT_SUB = 'Portfolio tracker'") > 0);
});

check('every identifier that touches saved data or the Drive backup is unchanged', function () {
  has('js/config.js', "DRIVE_FILE: 'dugar-portfolio.enc'", "PROFILE_FILE: 'dugar-portfolio-profile.json'");
  has('js/vault.js', "'dugar_portfolio_vault'");
  has('js/account.js', "'dugar_portfolio_keys'", "'dugar-sync'", 'dugar-portfolio-account');
  has('js/secure.js', "'dugar-enc'", 'dugar-portfolio-vault', "opts.userName || 'dugar-portfolio'");
  has('js/app/system/account.js', "app: 'DugarPortfolio'");
  has('js/app/system/settings.js', "app: 'DugarPortfolio'");
  has('js/app.js', "app: 'DugarPortfolio'");
  has('js/app/system/reminders.js', '@dugar-portfolio');
  has('js/app/market/upstox.js', 'marketview-upstox', 'marketview-upstox-token-v1');
  has('sw.js', "k.indexOf('b2-web-') === 0", "var VERSION = 'b2-web-v");
  has('relay/wrangler.toml', 'dugar-relay');
  // the state key and the other browser keys keep their names too
  ['fp_state_v1', 'fp_cache_v1', 'fp_cover', 'fp_ui_hint', 'fp_upstox_lock_v1', 'b2_bars'].forEach(k => {
    const found = ['js/app.js', 'js/core.js', 'js/barstore.js', 'js/app/market/upstox.js', 'js/app/core/cover.js', 'js/app/core/shell.js']
      .some(rel => rd(rel).indexOf(k) >= 0);
    assert.ok(found, k + ' still used by name');
  });
});

check('a saved setting holding the old default name is shown as MarketPulse Pro, not rewritten', function () {
  assert.ok(/name === 'MarketView' \? DEFAULT_NAME : name/.test(rd('js/appname.js')));
  assert.ok(/sub === 'Dugar Family' \? DEFAULT_SUB : sub/.test(rd('js/appname.js')));
  assert.ok(/h\.appName === 'MarketView' \? '' : h\.appName/.test(rd('js/boot-cover.js')));
  assert.ok(/h\.appSub === 'Dugar Family' \? '' : h\.appSub/.test(rd('js/boot-cover.js')));
});

check('the starter people are generic but keep their stored ids', function () {
  const core = rd('js/core.js');
  assert.ok(core.indexOf("['p_rajiv', 'Primary holder'") > 0);
  assert.ok(core.indexOf("['p_rajiv_huf', 'Family HUF'") > 0);
  assert.ok(core.indexOf("['p_priya', 'Kavya'") > 0);
  assert.ok(core.indexOf("['p_rhythm', 'Neel'") > 0);
  assert.ok(core.indexOf("name: 'Main account'") > 0);
});

check('the top-bar title fits a narrow phone instead of being cut', function () {
  const css = rd('css/layout-dial.css');
  assert.ok(/@media \(max-width: 400px\) \{[\s\S]*\.topbar \.tb-title \{ font-size: 15px/.test(css));
});

check('no personal holdings fixture; the parser test builds its own statement', function () {
  assert.ok(!fs.existsSync(path.join(root, 'tests/fixtures/holdings-summary-angel.txt')), 'fixture removed');
  const t = rd('tests/holdingsummary.test.js');
  assert.ok(t.indexOf('holdings-summary-angel') < 0 && /var text = \[/.test(t), 'inline synthetic statement');
  assert.ok(t.indexOf('Tata Consultancy Services') > 0 && t.indexOf('GOI SGB 2031') > 0);
});

check('no personal email addresses left in the tests', function () {
  const files = fs.readdirSync(path.join(root, 'tests')).filter(f => f.endsWith('.js'));
  files.forEach(f => {
    const s = fs.readFileSync(path.join(root, 'tests', f), 'utf8');
    const bad = (s.match(/[A-Za-z0-9._%+-]+@(gmail|googlemail|outlook|yahoo)\.[A-Za-z]{2,}/g) || [])
      .filter(a => !/^(sample[.0-9a-z+]*|x|name)@/i.test(a));
    assert.deepStrictEqual(bad, [], f + ' has personal addresses: ' + bad.join(', '));
  });
});

console.log(bad ? ('\n' + bad + ' of ' + n + ' 6.39 checks FAILED') : ('\nall ' + n + ' 6.39 checks passed'));
if (bad) process.exit(1);
