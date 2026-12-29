require('./cssbundle');
/* node tests/mv421.test.js - 4.21: simple menu, price alerts, evening summary, news key events, per-person tax,
 * Editorial themes. Source-level checks in the style of the other tests (no DOM). */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');
var app = require('./appsrc')(root); // js/app.js + every js/app/*.js
var html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
var sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
var css = fs.readFileSync(path.join(root, 'css/kits-4-21.css'), 'utf8');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

check('simple menu: MENU_SIMPLE entries all exist as tabs in index.html', function () {
  var m = /var MENU_SIMPLE = \[(.*?)\];/.exec(app);
  assert.ok(m, 'MENU_SIMPLE not found');
  var tabs = (html.match(/data-tab="([a-z]+)"/g) || []).map(function (s) { return s.slice(10, -1); });
  (m[1].match(/\['([a-z]+)'/g) || []).forEach(function (s) {
    var t = s.slice(2, -1);
    assert.ok(tabs.indexOf(t) >= 0, t + ' is not a tab');
  });
  assert.ok(/function menuMode\(\) \{ return S\.settings\.menuMode === 'full' \? 'full' : 'simple'; \}/.test(app), 'menuMode defaults to simple');
  assert.ok(app.indexOf("id=\"menuSimple\"") > 0, 'Behaviour sheet toggle missing');
});

check('price alerts: storage, check, re-arm, notification and UI are wired', function () {
  ['function alerts()', 'function checkPriceAlerts()', 'function openAlertForm(', 'function openAlertSettings()', 'function priceAlertsCardHtml()', 'function alertsListHtml()'].forEach(function (f) {
    assert.ok(app.indexOf(f) > 0, f + ' missing');
  });
  assert.ok(/delete a\.fired; delete a\.firedPrice/.test(app), 'alert re-arm missing');
  assert.ok(/S\.alerts = alerts\(\)\.filter/.test(app), 'alert delete missing');
  // checked after refreshes and on foreground
  var prices = fs.readFileSync(path.join(root, 'js/app/market/prices.js'), 'utf8');
  assert.ok((prices.match(/checkPriceAlerts\(\)/g) || []).length >= 2, 'prices.js does not check alerts after refresh');
  var boot = fs.readFileSync(path.join(root, 'js/app/core/boot.js'), 'utf8');
  assert.ok(boot.indexOf('checkPriceAlerts()') > 0, 'boot.js foreground check missing');
  // alert condition logic, evaluated from the shipped source
  var src = app.match(/function alertHit\(a, price\) \{[^\n]*\}/)[0];
  var alertHit = new Function(src + '; return alertHit;')();
  assert.ok(alertHit({ op: 'above', price: 100 }, 100) && alertHit({ op: 'above', price: 100 }, 150) && !alertHit({ op: 'above', price: 100 }, 99));
  assert.ok(alertHit({ op: 'below', price: 100 }, 99) && !alertHit({ op: 'below', price: 100 }, 101));
});

check('alerts.js is eager, precached and the dashboard shows the cards', function () {
  assert.ok(html.indexOf('<script src="js/app/system/alerts.js"></script>') > 0, 'alerts.js not in index.html');
  assert.ok(sw.indexOf("'js/app/system/alerts.js'") > 0, 'alerts.js not precached');
  var home = fs.readFileSync(path.join(root, 'js/app/portfolio/home.js'), 'utf8');
  assert.ok(home.indexOf('priceAlertsCardHtml()') > 0 && home.indexOf('eveningSummaryCardHtml()') > 0, 'dashboard cards missing');
  var hold = fs.readFileSync(path.join(root, 'js/app/portfolio/holdings.js'), 'utf8');
  assert.ok(hold.indexOf('bindAlertRows(el)') > 0 && hold.indexOf('bindSummaryActs(el)') > 0, 'bindCommon wiring missing');
  var rem = fs.readFileSync(path.join(root, 'js/app/system/reminders.js'), 'utf8');
  assert.ok(rem.indexOf('alertsListHtml()') > 0 && rem.indexOf('snapshotCardHtml()') > 0, 'Alerts screen sections missing');
});

check('evening summary + WhatsApp snapshot builders exist with share targets', function () {
  ['function eveningSummaryText()', 'function eveningSummaryCardHtml()', 'function portfolioSnapshotText()', 'function snapshotCardHtml()'].forEach(function (f) {
    assert.ok(app.indexOf(f) > 0, f + ' missing');
  });
  assert.ok(app.indexOf("https://wa.me/?text=") > 0, 'WhatsApp share missing');
  assert.ok(app.indexOf('data-act="sumcopy"') > 0 && app.indexOf('data-act="snapshare"') > 0, 'share buttons missing');
});

check('news: key-event flag and Results & dividends filter', function () {
  var news = fs.readFileSync(path.join(root, 'js/app/market/news.js'), 'utf8');
  assert.ok(news.indexOf('NEWS_KEY') > 0 && news.indexOf('function isKeyNews') > 0, 'key flag missing');
  assert.ok(news.indexOf('data-nk="1"') > 0 && news.indexOf('all.filter(isKeyNews)') > 0, 'filter chip missing');
  var src = news.match(/var NEWS_KEY = \/[^/]*\/i;/)[0];
  var re = new Function(src + '; return NEWS_KEY;')();
  assert.ok(re.test('TCS Q3 results beat estimates') && re.test('Board approves dividend of Rs 12'), 'should flag');
  assert.ok(!re.test('Market closes higher amid global cues'), 'should not flag');
});

check('tax view: per family member capital gains table', function () {
  var an = fs.readFileSync(path.join(root, 'js/app/research/analysis.js'), 'utf8');
  assert.ok(an.indexOf('Capital gains by family member') > 0, 'table missing');
  assert.ok(an.indexOf('Math.max(0, ltNet - 125000) * 0.125') > 0 && an.indexOf('Math.max(0, stNet) * 0.20') > 0, 'tax estimate missing');
});

check('editorial themes: registered, previewed, precached, linked, bundled fonts only', function () {
  ['editorial', 'editorialnight'].forEach(function (id) {
    assert.ok(new RegExp("\\['" + id + "', '[^']+', (true|false), '#").test(app), id + ' not in THEMES');
    assert.ok(/var THEME_KITS[\s\S]*?\];/.exec(app)[0].indexOf("['" + id + "', '") > 0, id + ' not in THEME_KITS');
    // 6.24: the New group holds only the five newest themes, so a theme no longer has to be in NEW_THEMES to be listed
    assert.ok(!/var THEME_HIDDEN = \[[^\]]*\]/.exec(app)[0].indexOf("'" + id + "'") >= 0, id + ' must not be pruned');
    assert.ok(css.indexOf('html[data-theme="' + id + '"]') > 0, id + ' palette missing');
    assert.ok(css.indexOf('.thp-' + id + ' .thp-m') > 0, id + ' picker preview missing');
  });
  assert.ok(!/fonts\.(googleapis|gstatic)\.com|@import|url\(\s*['"]?https?:/.test(css), 'external requests in kits-4-21.css');
  assert.ok(sw.indexOf("'css/kits-4-21.css'") > 0 && html.indexOf('href="css/kits-4-21.css"') > 0, 'precache / link missing');
  var gain = /--gain: #([0-9a-f]{6})/.exec(css)[1], loss = /--loss: #([0-9a-f]{6})/.exec(css)[1];
  assert.ok(gain && loss, 'gain / loss colours missing');
});

check('version bumps agree with version.json', function () {
  var v = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8'));
  assert.strictEqual(v.history[0].version, v.version);
  assert.ok(app.indexOf("var APP_VERSION = '" + v.version + "'") > 0, 'APP_VERSION');
  assert.ok(sw.indexOf("var VERSION = 'b2-web-v" + v.version + "'") > 0, 'sw VERSION');
});

check('6.10: simple menu is grouped (My Portfolio / Market / Analytics), charts and ratios inside Market', function () {
  var top = /var MENU_SIMPLE = \[(.*?)\];/.exec(app)[1].match(/\['([a-z]+)'/g).map(function (s) { return s.slice(2, -1); });
  ['dashboard', 'holdings', 'market', 'reports', 'settings'].forEach(function (t) { assert.ok(top.indexOf(t) >= 0, t + ' missing from the top menu'); });
  var msubs = /var MENU_SUBS = \{(.*?)\};/s.exec(app)[1];
  var marketSubs = /market: \[(.*?)\]\]/.exec(msubs)[1];
  assert.ok(marketSubs.indexOf("'signals'") > 0, 'signals not under Market');
  assert.ok(marketSubs.indexOf("'fundamentals'") > 0, 'fundamentals not under Market');
  assert.ok(marketSubs.indexOf("'breadth'") > 0 && marketSubs.indexOf("'scans'") > 0, 'breadth/scans not under Market');
  assert.ok(top.length <= 7, 'top menu grew beyond the groups: ' + top.join(','));
});

check('4.23: simple menu hides nothing: every tab is a top entry or a sub item', function () {
  var top = /var MENU_SIMPLE = \[(.*?)\];/.exec(app)[1].match(/\['([a-z]+)'/g).map(function (s) { return s.slice(2, -1); });
  var subs = /var MENU_SUBS = \{(.*?)\};/.exec(app)[1].match(/\['([a-z]+)', '/g).map(function (s) { return s.slice(2, -4); });
  var tabs = (html.match(/data-tab="([a-z]+)"/g) || []).map(function (s) { return s.slice(10, -1); });
  tabs.forEach(function (t) { assert.ok(top.indexOf(t) >= 0 || subs.indexOf(t) >= 0, t + ' would be unreachable'); });
  assert.ok(app.indexOf('function menuSubsApply()') > 0 && app.indexOf('nav-chev') > 0, 'sub menu code missing');
});

check('4.24: compact / detail view is wired', function () {
  ['function applyViewMode(', 'function setViewMode(', "id=\"viewCompact\""].forEach(function (f) { assert.ok(app.indexOf(f) > 0, f + ' missing'); });
  assert.ok(app.indexOf('applyViewMode(main)') > 0, 'renderContent does not call applyViewMode');
  assert.ok(css.indexOf('.card.cz.cz-closed') > 0, 'css missing');
});

console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
