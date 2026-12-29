// 6.27: every Upcoming events row opens in place, with the company, the event, the date and
// the detail the NSE feed actually carries - and a row with nothing more to show stays flat.
// Run: node tests/mv627.test.js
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

var home = rd('js/app/portfolio/home.js');
var css = rd('css/app.css');
var app = rd('js/app.js');

// ---- load the real event functions out of home.js, with only the app around them stubbed ----
var start = home.indexOf('function rowSyms(');
var end = home.indexOf('function insightHtml(');
assert(start > 0 && end > start, 'the event functions are still in js/app/portfolio/home.js');
var src = home.slice(start, end);
var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); };
function make(lang, holdings, events) {
  var bi = function (en, hi) { return lang === 'hi' ? hi : en; };
  var S = { holdings: holdings };
  var evList = function () { return events; };
  var body = src + '\nreturn { eventHtml: eventHtml, eventExtra: eventExtra, eventCompany: eventCompany, eventDay: eventDay, upcomingEvents: upcomingEvents, INS_OPEN: INS_OPEN };';
  var f = new Function('S', 'esc', 'bi', 'evList', body);
  return f(S, esc, bi, evList);
}
var D = 86400000;
var now = Date.now();
var HOLD = [{ type: 'stock', symbol: 'GALAXYSURF', name: 'Galaxy Surf India Ltd' }, { type: 'stock', symbol: 'XYZ', name: 'XYZ' }];
var RICH = { sym: 'GALAXYSURF', date: now + 5 * D, recDate: now + 7 * D, type: 'split', text: 'Stock Split \u2014 To consider stock split of equity shares', amount: null, src: 'nse-ca' };
var DIV = { sym: 'GALAXYSURF', date: now + 9 * D, recDate: null, type: 'dividend', text: 'Dividend - Rs 12.50 Per Share', amount: 12.5, src: 'nse-ca' };
var ROWS = [{ type: 'stock', h: { symbol: 'GALAXYSURF' } }, { type: 'stock', h: { symbol: 'XYZ' } }];
var BARE = { sym: 'XYZ', date: now + 3 * D, recDate: null, type: 'board', text: 'Board meeting', amount: null, src: 'nse-ev' };

// ---- the row opens, and the panel is built from real fields ----
check('a row with more to show opens in place, and says so with a chevron', function () {
  var api = make('en', HOLD, [RICH]);
  var h = api.eventHtml(RICH);
  assert(h.indexOf('data-ins="ev:GALAXYSURF') > 0, 'the row carries an open key');
  assert(h.indexOf('ev-btn') > 0 && h.indexOf('aria-expanded="false"') > 0, 'the button is there, closed');
  assert(h.indexOf('ev-list') > 0, 'and the panel it opens');
});

check('the panel carries the company, the event, the full date and the feed\'s own detail', function () {
  var api = make('en', HOLD, [RICH]);
  var h = api.eventHtml(RICH);
  assert(h.indexOf('Galaxy Surf India Ltd') > 0, 'company from his own holding');
  assert(h.indexOf('Stock split') > 0, 'the event type in words');
  var day = api.eventDay(RICH.date);
  assert(/^\d{1,2} [A-Z][a-z]{2} \d{4}$/.test(day), 'a full date, not just the day tile: ' + day);
  assert(h.indexOf(day) > 0, 'the date is in the panel');
  assert(h.indexOf('To consider stock split of equity shares') > 0, 'the detail the company filed');
  assert(h.indexOf(api.eventDay(RICH.recDate)) > 0, 'the record date the feed carries');
  assert(h.indexOf('NSE corporate actions') > 0, 'which feed it came from');
});

check('a field the feed does not carry is left out, never filled in', function () {
  var api = make('en', HOLD, [DIV]);
  var h = api.eventHtml(DIV);
  assert(h.indexOf('Record date') < 0, 'no record date row when the feed has none');
  assert(h.indexOf('\u20b912.5 per share') > 0, 'the dividend per share, exactly as the feed gives it');
  var bare = make('en', HOLD, [{ sym: 'XYZ', date: now + 4 * D, type: 'board', text: 'Board meeting', amount: null, src: 'nse-ev' }]);
  assert(bare.eventHtml({ sym: 'XYZ', date: now + 4 * D, type: 'board', text: 'Board meeting', amount: null, src: 'nse-ev' }).indexOf('Dividend') < 0, 'no dividend row on a board meeting');
});

check('a row with nothing beyond its own line stays flat: no chevron, no tap, no empty panel', function () {
  var api = make('en', HOLD, [BARE]);
  var h = api.eventHtml(BARE);
  assert(api.eventExtra(BARE) === null, 'there is nothing to add');
  assert(h.indexOf('data-ins') < 0 && h.indexOf('ev-btn') < 0 && h.indexOf('ev-list') < 0, 'so the row does not open at all');
  assert(h.indexOf('Board meeting') > 0, 'and still shows its own line');
});

check('the open state is kept for the session, so a price refresh does not close it', function () {
  var api = make('en', HOLD, [RICH]);
  var key = 'ev:GALAXYSURF|' + RICH.date + '|split|' + String(RICH.text).slice(0, 24);
  assert(api.eventHtml(RICH).indexOf('ins-open') < 0, 'closed to begin with');
  api.INS_OPEN[key] = 'open';
  var open = api.eventHtml(RICH);
  assert(open.indexOf('ev ins-open') > 0, 'a re-render comes back open');
  assert(open.indexOf('aria-expanded="true"') > 0 && open.indexOf('Hide details') > 0, 'and says it can be closed again');
  api.INS_OPEN[key] = '';
  assert(api.eventHtml(RICH).indexOf('ins-open') < 0, 'and a second tap closes it');
});

// ---- the handler: one delegated listener, the same one the Insights rows use ----
check('one delegated handler opens an events row, the same one that opens an Insights row', function () {
  assert(/const head = t\.closest\('\[data-ins\]'\);/.test(home), 'the handler reads the same data-ins attribute');
  assert(/head\.closest\('\.ins'\) \|\| head\.closest\('\.ev'\)/.test(home), 'and finds the events row it belongs to');
  assert(home.indexOf('document.addEventListener(\'click\'') > 0, 'delegated once, so re-rendered rows still work');
  assert((home.match(/addEventListener\('click'/g) || []).length <= 2, 'not one listener per row');
});

// ---- past events ----
check('past events leave the list exactly as before', function () {
  var past = { sym: 'GALAXYSURF', date: now - 3 * D, type: 'dividend', text: 'Dividend', amount: 2, src: 'nse-ca' };
  var api = make('en', HOLD, [past, RICH]);
  var rows = api.upcomingEvents(ROWS, 21);
  assert(rows.length === 1 && rows[0] === RICH, 'only the future event is listed');
});

// ---- both languages ----
check('the panel reads in his language, and there is no Roman-script Hindi', function () {
  var api = make('hi', HOLD, [RICH]);
  var h = api.eventHtml(RICH);
  assert(h.indexOf('\u0915\u0902\u092a\u0928\u0940') > 0, 'company label in Devanagari');
  assert(h.indexOf('\u0938\u094d\u091f\u0949\u0915 \u0938\u094d\u092a\u094d\u0932\u093f\u091f') > 0, 'the event type in Devanagari');
  assert(h.indexOf('Stock split') < 0 && h.indexOf('Company') < 0, 'no English label left in Hindi mode');
  var en = make('en', HOLD, [RICH]).eventHtml(RICH);
  assert(en.indexOf('Company') > 0 && en.indexOf('\u0915\u0902\u092a\u0928\u0940') < 0, 'and English in English mode');
  assert(/[\u0900-\u097F]/.test(h), 'Devanagari is used, not Roman Hindi');
});

// ---- the screen it lands on ----
check('every screen that lists events uses the same row, so none is left dead', function () {
  var reports = rd('js/app/research/reports.js');
  assert(home.indexOf('up2.slice(0, 8).map(eventHtml)') > 0, 'Home');
  assert(reports.indexOf('upcoming.map(eventHtml)') > 0 && reports.indexOf('up.slice(0, 12).map(eventHtml)') > 0, 'Reports');
  assert((home.match(/eventHtml/g) || []).length === 2, 'one builder, one place that calls it');
});

check('the stylesheet gives the open row its panel and turns the chevron', function () {
  assert(/\.ev-btn \{/.test(css) && /\.ev-list \{ display: none;/.test(css), 'the panel is closed by default');
  assert(/\.ev\.ins-open \.ev-list \{ display: block; \}/.test(css), 'and opens on the row');
  assert(/\.ev\.ins-open \.ev-btn \.ins-chev \{ transform: rotate\(180deg\); \}/.test(css), 'the chevron turns');
  assert(/\.ins-row\.wrap/.test(css), 'a long detail wraps instead of running off the card');
});

// ---- the build itself ----
check('version 6.30 everywhere, with this build in the notes', function () {
  var v = JSON.parse(rd('version.json'));
  assert(/^\d+\.\d+$/.test(v.version), 'version.json');
  assert(v.history[0].version === v.version, 'history carries it first');
  var notes = (v.notes.concat(v.history.reduce(function (a, h) { return a.concat(h.notes || []); }, [])).join(' '));
  assert(notes.indexOf('Upcoming events') >= 0, 'the notes say what changed');
  assert(notes.indexOf('stays flat') > 0, 'including the flat-row rule');
  assert(app.indexOf("var APP_VERSION = '" + v.version + "'") > 0, 'APP_VERSION');
  assert(rd('sw.js').indexOf("var VERSION = 'b2-web-v" + v.version + "'") > 0, 'sw.js VERSION');
  assert(rd('README.md').indexOf('# MarketPulse Pro (web app) v' + v.version) === 0, 'README title');
  assert(rd('README.md').indexOf('## New in 6.30') > 0, 'README section');
});

if (fails) { console.log('\n' + fails + ' check(s) failed'); process.exit(1); }
console.log('\nall 6.30 checks passed');
