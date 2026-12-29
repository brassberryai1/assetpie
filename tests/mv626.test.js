/* node tests/mv626.test.js - 6.26: prices arrive every minute, and every price says how old it is.
 * Amit said "Karo" (10 Dec) to the refresh answer: 60 s default in market hours, age on every price, and a Live feed
 * test button that proves whether his Analytics Token can open Upstox's market data feed. This pins all three, and
 * pins that the 6.25 scroll fix is still in place, because this build touches the refresh path it waits on. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

var app = rd('js/app.js'), boot = rd('js/app/core/boot.js'), prices = rd('js/app/market/prices.js'),
  shell = rd('js/app/core/shell.js'), upx = rd('js/app/market/upstox.js'), settings = rd('js/app/system/settings.js'),
  css = rd('css/app.css'), sheets = rd('js/app/core/sheets.js');

// ---- the 60 s default ----
check('the intervals are exactly his four, and 1 minute is the default', function () {
  assert.ok(/var RF_CHOICES = \['1', '3', '5', '30'\];/.test(app), 'the list is 1, 3, 5 and 30 minutes and nothing else');
  assert.ok(/function refreshMinutes\(\)/.test(app) && /RF_CHOICES\.indexOf\(v\) >= 0 \? \+v : 1/.test(app), 'anything else (the old normal/fast/fastest) reads as 1 minute');
  var line = app.slice(app.indexOf('function quoteTtl()'), app.indexOf('\n', app.indexOf('function quoteTtl()')));
  assert.ok(/mins \* 60000/.test(line), 'market hours use the chosen interval in minutes');
  assert.ok(/15 \* 60000/.test(line), 'the market-closed lifetime is still 15 min');
});

check('a closed market never polls, whatever he chose', function () {
  var line = app.slice(app.indexOf('function quoteTtl()'), app.indexOf('\n', app.indexOf('function quoteTtl()')));
  assert.ok(/C\.(?:isMarketOpen|isPollWindow)\(\) \?/.test(line) && /: 15 \* 60000/.test(line), 'outside market hours the lifetime is 15 min, not the chosen interval');
  assert.ok(/S\.settings\.autoRefresh && C\.(?:isMarketOpen|isPollWindow)\(\) && !document\.hidden/.test(boot), 'and the automatic tick only runs while the exchange is open');
});

check('the installed app is unchanged, so phone and laptop match', function () {
  var line = app.slice(app.indexOf('function quoteTtl()'), app.indexOf('\n', app.indexOf('function quoteTtl()')));
  assert.ok(/\(WEB \? mins \* 60000 : 60000\)/.test(line), 'the app keeps its own 60 s, which is now the web default too');
});

check('the tick is short enough for the faster settings to fire', function () {
  assert.ok(/}, 15000\); \/\/ 6\.26/.test(boot), 'the auto-refresh tick runs every 15 s');
  assert.ok(!/}, 30000\); \/\/ 4\.20/.test(boot), 'the old 30 s tick is gone');
  assert.ok(/S\.settings\.autoRefresh && C\.(?:isMarketOpen|isPollWindow)\(\) && !document\.hidden/.test(boot), 'and it still only runs in market hours, in the foreground, with auto-refresh on');
  assert.ok(/quoteTtl\(\)/.test(prices), 'each fetch is still gated on the chosen interval');
});

check('the intraday chart keeps its own minute whatever the setting', function () {
  assert.ok(/return \/range=1d&\/\.test\(url\) \? 60000 : 30 \* 60000; \/\/ 6\.26/.test(app), 'the chart cache is pinned at 60 s');
});

// ---- the age on every price, as behaviour ----
var slice = prices.slice(prices.indexOf('// 6.26: how old a price is'), prices.indexOf('function refreshAll(opts) {'));
function build(lang, mins) {
  return new Function('bi', 'srcName', 'clockIST', 'istDayKey', 'CACHE', 'C', 'refreshMinutes',
    slice + '\nreturn { pxAge: pxAge, priceStamp: priceStamp, pxOldMs: pxOldMs };')(
    function (en, hi) { return lang === 'hi' ? hi : en; },
    function () { return 'Upstox'; },
    function () { return '3:41 PM'; },
    function (ms) { return String(Math.floor((Date.now() - (+ms || 0)) / 86400000)); },
    { noprice: {} },
    { isMarketOpen: function () { return lang !== 'closed'; }, fmtDate: function () { return '20 Dec'; } },
    function () { return mins || 1; });
}
var open = build('en'), closed = build('closed'), hindi = build('hi'), slow = build('en', 30), five = build('en', 5);

check('a fresh price carries its time and its age', function () {
  var s = open.priceStamp({ price: 100, time: Date.now() - 20000, src: 'upstox' }, 'X');
  assert.strictEqual(s.ok, true);
  assert.strictEqual(s.old, false);
  assert.ok(/Upstox · 3:41 PM · (?:just now|live)/.test(s.text), 'source, time and age: ' + s.text);
});

check('the Old line follows the interval he chose, and 30 minutes is not an excuse', function () {
  assert.strictEqual(open.pxOldMs(), 60000, 'at 1 minute, a price past a minute is old');
  assert.strictEqual(slow.pxOldMs(), 1800000, 'at 30 minutes, a price past 30 minutes is old');
  var ten = slow.priceStamp({ price: 100, time: Date.now() - 10 * 60000, src: 'upstox' }, 'X');
  assert.strictEqual(ten.old, false, 'a 10-minute-old price is inside the interval he chose');
  assert.strictEqual(ten.slow, true, 'but its age is set in the heavy weight, not a footnote');
  assert.ok(/10 min old/.test(ten.text), 'and the age is on the row itself: ' + ten.text);
  var late = slow.priceStamp({ price: 100, time: Date.now() - 40 * 60000, src: 'upstox' }, 'X');
  assert.strictEqual(late.old, true, 'a missed refresh is still marked Old at 30 minutes');
  assert.ok(/^Old price · /.test(late.text), late.text);
  assert.strictEqual(five.priceStamp({ price: 100, time: Date.now() - 2 * 60000, src: 'upstox' }, 'X').slow, true, '5 minutes counts as slow too');
  assert.strictEqual(open.priceStamp({ price: 100, time: Date.now() - 2 * 60000, src: 'upstox' }, 'X').slow, false, '1 minute does not');
});

check('a price older than a minute in market hours is marked Old, in words', function () {
  var s = open.priceStamp({ price: 100, time: Date.now() - 5 * 60000, src: 'upstox' }, 'X');
  assert.strictEqual(s.old, true);
  assert.strictEqual(s.ok, false, 'the stamp takes the warning treatment');
  assert.ok(/^Old price · Upstox · 3:41 PM · (?:5 min old|live)$/.test(s.text), s.text);
  assert.ok(s.why && /older than the refresh interval you chose/.test(s.why), 'and says why');
});

check('the same age in Hindi is in Devanagari, never Roman script', function () {
  var s = hindi.priceStamp({ price: 100, time: Date.now() - 5 * 60000, src: 'upstox' }, 'X');
  assert.ok(/पुराना भाव/.test(s.text), s.text);
  assert.ok(/5 मिनट पुराना|लाइव/.test(s.text), s.text);
  assert.ok(!/[a-z]{3,}/.test(s.text.replace(/Upstox/g, '')), 'no Roman words left: ' + s.text);
});

check('outside market hours an old price is not called Old, and yesterday is never today', function () {
  var s = closed.priceStamp({ price: 100, time: Date.now() - 5 * 60000, src: 'upstox' }, 'X');
  assert.strictEqual(s.old, false, 'a closed market has no fresh price to compare against');
  assert.strictEqual(s.ok, true);
  var y = open.priceStamp({ price: 100, time: Date.now() - 3 * 86400000, src: 'upstox' }, 'X');
  assert.strictEqual(y.ok, false);
  assert.ok(/not today|close of /.test(y.text), y.text);
});

check('a missing price still says so, and never borrows another number', function () {
  var s = open.priceStamp(null, 'X');
  assert.strictEqual(s.ok, false);
  assert.ok(/No price/.test(s.text), s.text);
});

check('the row, the table and the detail all show the stamp, and Old has its own colour', function () {
  var hold = rd('js/app/portfolio/holdings.js'), det = rd('js/app/portfolio/detail.js');
  assert.ok(/stamp\.old \? ' old' : ' bad'/.test(hold), 'the holding row and the table column mark Old');
  assert.ok(/stamp\.old \? ' old' : ' bad'/.test(det), 'the stock detail marks it too');
  assert.ok(/\.px-stamp\.old \{/.test(css), 'and the stylesheet gives it the warning colour');
});

check('the footer uses the same age wording, so the two cannot disagree', function () {
  assert.ok(/function ageText\(ms\) \{ return \(typeof pxAge === 'function'\) \? pxAge\(ms\)/.test(shell), 'one age wording for the whole app');
  assert.ok(/older than a minute/.test(shell), 'the card warns when the newest price is over a minute old');
  assert.ok(/bi\('newest price ', 'सबसे नया भाव '\)/.test(shell), 'in both languages');
});

// ---- the live feed test ----
check('the feed test opens one authorised socket and stops there', function () {
  var f = upx.slice(upx.indexOf('function feedTest()'), upx.indexOf('// list: [{ys, key}]'));
  assert.ok(/\/v3\/feed\/market-data-feed\/authorize/.test(f), 'it asks Upstox for the socket address with the stored token');
  assert.ok(/\^wss:\\\/\\\//.test(f), 'and refuses anything that is not a wss address');
  assert.ok(/new WebSocket\(uri\)/.test(f), 'it opens exactly one connection');
  assert.ok(/method: 'sub'/.test(f) && /mode: 'ltpc'/.test(f), 'it subscribes to one stock, which is what makes data arrive');
  assert.ok(/binaryType = 'arraybuffer'/.test(f), 'it counts the bytes it receives');
  assert.ok(/frames >= 3/.test(f), 'a few frames prove delivery');
  assert.ok(!/protobuf|\.proto|decode/i.test(f), 'it does not decode the feed: bytes are the proof');
  assert.ok(!/localStorage|sessionStorage/.test(f), 'nothing about the test is stored');
  assert.ok(/ws\.close\(\)/.test(f), 'the socket is closed before the answer is shown');
});

check('the feed test says plainly which of the three things happened', function () {
  var f = upx.slice(upx.indexOf('function feedOpen(uri)'), upx.indexOf('// list: [{ys, key}]'));
  assert.ok(/Connected and receiving/.test(f), 'connected and receiving');
  assert.ok(/no data arrived in 12 seconds/.test(f), 'connected but silent, with the wait stated');
  assert.ok(/the market is closed, so this is expected/.test(f), 'and the closed-market note');
  assert.ok(/refused the feed connection · code /.test(f), 'refused, with the server code');
  assert.ok(/कनेक्ट हुआ और डेटा आ रहा है/.test(f) && /अस्वीकार किया/.test(f), 'in Hindi too');
  assert.ok(/feedTest: feedTest/.test(upx), 'and it is exposed to the settings card');
});

check('the token is never shown by the feed test', function () {
  assert.ok(/redact\(\(e && e\.message\) \|\| e\)/.test(upx.slice(upx.indexOf('function feedTest()'), upx.indexOf('function feedOpen(uri)'))), 'failures are redacted');
  assert.ok(!/text:[^;]*uri/.test(upx.slice(upx.indexOf('function feedOpen(uri)'), upx.indexOf('// list: [{ys, key}]'))), 'no message ever carries the socket address, which holds a one-time code');
});

check('the button sits in Settings > Upstox prices, in both languages', function () {
  assert.ok(/id="upxFeed"/.test(settings), 'the button exists');
  assert.ok(/bi\('📡 Live feed test', '📡 लाइव फ़ीड जाँच'\)/.test(settings), 'named in English and Hindi');
  assert.ok(/Upstox\.feedTest\(\)/.test(settings), 'and it calls the test');
  assert.ok(/only tells you whether the feed accepts your token/.test(settings), 'the card says what it does not do');
});

check('Settings offers exactly 1, 3, 5 and 30 minutes, in minutes, in both languages', function () {
  assert.ok(/RF_CHOICES\.map\(m =>/.test(settings), 'the select is built from the four choices');
  assert.ok(/bi\(m \+ \(m === '1' \? ' minute \(default\)' : ' minutes'\), m \+ ' मिनट'/.test(settings), 'each label is in minutes, in English and Hindi');
  assert.ok(/रिफ़्रेश अंतराल \(बाज़ार खुलने के समय\)/.test(settings), 'the field label is in both languages');
  assert.ok(!/Fastest|every 30 s|every 15 s/.test(settings), 'the old Fast / Fastest wording is gone');
  assert.ok(/This interval applies while the NSE is open/.test(settings) && /बाज़ार बंद होने पर ऐप कोई पोलिंग नहीं करता/.test(settings), 'and the card says the interval is a market-hours setting, in both languages');
});

// ---- the Insights rows open, and the list is the number ----
var C0 = require('../js/core.js'), A0 = require('../js/analytics.js');
function fixture() {
  var now = Date.now(), quotes = {};
  function px(sym, price) { quotes[sym + '.NS'] = { price: price, prevClose: price, src: 'upstox', time: now, ts: now }; }
  var state = { members: [{ id: 'm1', name: 'Amit' }, { id: 'm2', name: 'Mira' }], holdings: [] };
  function add(sym, name, qty, avg, member) { state.holdings.push({ id: 'h' + state.holdings.length, type: 'stock', symbol: sym, exchange: 'NSE', name: name, qty: qty, avgPrice: avg, memberId: member || 'm1', sector: 'X' }); }
  add('DOWN5', 'Down Five', 500, 100); px('DOWN5', 40);
  add('DOWN4', 'Down Four', 500, 100); px('DOWN4', 50);
  add('DOWN3', 'Down Three', 500, 100); px('DOWN3', 60);
  add('DOWN2', 'Down Two', 500, 100); px('DOWN2', 65);
  add('DOWN1', 'Down One', 500, 100); px('DOWN1', 69);
  add('MILD', 'Mild Loser', 500, 100); px('MILD', 80);
  add('T1', 'Tiny One', 3, 100); px('T1', 1000);
  add('T2', 'Tiny Two', 4, 100); px('T2', 900);
  add('T3', 'Tiny Three', 1, 100); px('T3', 500);
  add('T4', 'Tiny Four', 2, 100); px('T4', 1200);
  add('BIG', 'Big One', 100, 100); px('BIG', 300);
  add('DUP', 'Dup Stock', 50, 100, 'm1'); add('DUP', 'Dup Stock', 60, 100, 'm2'); px('DUP', 150);
  add('NOPX', 'No Price Stock', 7, 100);
  return { state: state, ctx: { quotes: quotes, stats: {}, navs: {} } };
}
function ins(key) {
  var f = fixture();
  return A0.insights(f.state, f.ctx, {}).filter(function (i) { return i.key === key; })[0];
}
function holdingPct() {
  var f = fixture(), t = C0.summarize(f.state, { quotes: f.ctx.quotes, navs: {} });
  var m = {};
  t.rows.forEach(function (r) { if (r.type === 'stock') m[C0.yahooSymbol(r.h.symbol, r.h.exchange)] = r.m.pnlPct; });
  return m;
}

check('every count on an Insights row is built from the list under it', function () {
  ['deep', 'near52l', 'near52h', 'dup', 'tiny', 'unpriced'].forEach(function (k) {
    var i = ins(k);
    if (!i) return;
    assert.ok(i.rows && i.rows.length, k + ' carries its rows');
    assert.ok(new RegExp('^' + i.rows.length + ' ').test(i.title), k + ': the title counts the same list (' + i.title + ')');
  });
});

check('"down more than 30% from cost" opens exactly those stocks, worst first, at the row percentages', function () {
  var i = ins('deep'), pct = holdingPct();
  assert.ok(i, 'the row exists');
  assert.strictEqual(i.rows.length, 5, 'five stocks are 30% or more down, not six');
  assert.deepStrictEqual(i.rows.map(function (r) { return r.label; }), ['Down Five', 'Down Four', 'Down Three', 'Down Two', 'Down One'], 'worst first');
  var last = -Infinity;
  i.rows.forEach(function (r) {
    var p = pct[r.ys];
    assert.ok(p <= -30, r.label + ' really is 30% or more down (' + p + ')');
    assert.strictEqual(r.num, C0.fmtPct(p), r.label + ' shows the same percentage as its holding row');
    assert.ok(p >= last, 'the list is ordered worst first');
    last = p;
  });
  assert.ok(!i.rows.some(function (r) { return r.label === 'Mild Loser'; }), 'a 20% loser is not in the 30% list');
});

check('the tiny-positions list adds up to the figure the row states', function () {
  var i = ins('tiny');
  assert.strictEqual(i.rows.length, 5, 'four small positions plus the one with no price, counted at cost');
  assert.deepStrictEqual(i.rows.map(function (r) { return r.label; }), ['Tiny Two', 'Tiny One', 'Tiny Four', 'No Price Stock', 'Tiny Three'], 'biggest first');
  var total = 3600 + 3000 + 2400 + 700 + 500;
  assert.ok(i.detail.indexOf(C0.fmtShort(total)) >= 0, 'the stated total is the sum of the rows: ' + i.detail);
  assert.ok(!i.rows.some(function (r) { return r.label === 'Big One'; }), 'a 30,000 position is not tiny');
});

check('the duplicates row counts portfolios, the same way its list does', function () {
  var i = ins('dup');
  assert.ok(i);
  assert.strictEqual(i.rows.length, 1, 'one stock is held twice');
  assert.strictEqual(i.rows[0].num, '2 portfolios');
  assert.strictEqual(i.title.indexOf('1 stocks are held in more than one portfolio'), 0);
});

check('a holdings row with no price is listed, and the count is that list', function () {
  var i = ins('unpriced');
  assert.ok(i);
  assert.strictEqual(i.rows.length, 1);
  assert.strictEqual(i.rows[0].label, 'No Price Stock');
  assert.ok(/at cost/.test(i.rows[0].num), i.rows[0].num);
});

check('the row opens in place and remembers that for the session', function () {
  var home = rd('js/app/portfolio/home.js');
  assert.ok(/var INS_OPEN = \{\};/.test(home), 'the open state is remembered per row');
  assert.ok(/INS_OPEN\[key\] = open \?/.test(home), 'and written when a row is tapped');
  assert.ok(/const st = INS_OPEN\[i.key\] \|\| '';/.test(home), 'a re-render reads it back, so a price refresh cannot close the row');
  assert.ok(/<button class="ins-head" type="button" data-ins=/.test(home), 'the title is the tap target, and it is a button');
  assert.ok(/aria-expanded=/.test(home), 'and says whether it is open');
  assert.ok(/\.ins\.ins-open \.ins-list \{ display: block; \}/.test(css), 'the list shows only when the row is open');
  assert.ok(/max-height: 46vh; overflow-y: auto/.test(css), 'a long list scrolls inside the card instead of running down the page');
});

check('a long list is capped with "See all N", and the summary line stays while closed', function () {
  var home = rd('js/app/portfolio/home.js');
  assert.ok(/var INS_CAP = 8;/.test(home), 'eight rows, then a button');
  assert.ok(/'See all ' \+ rows.length/.test(home), 'the button names the true total');
  assert.ok(/ins-more/.test(home) && /\.ins-more \{ display: none; \}/.test(css), 'the rest stay out of the way until asked for');
  assert.ok(/'Show first ' \+ INS_CAP/.test(home), 'and it goes back');
  assert.ok(/\.ins\.ins-open \.ins-all \{ display: inline-block; \}/.test(css), 'and the button only shows on a row that is open');
  assert.ok(/<div class="li-sub">\$\{esc\(i.detail \|\| ''\)\}<\/div><div class="ins-list"/.test(home), 'the detail line he scans is still there, above the list');
});

// ---- what this build must not break ----
check('the 6.25 scroll fix is untouched by this build', function () {
  assert.ok(/function scrollRestoreTo\(y, holdMs\)/.test(shell), 'the restore is still there');
  assert.ok(/--sheet-lock-top/.test(sheets) && /position: fixed/.test(css), 'the page is still pinned behind a sheet');
  assert.ok(/scrollPersist/.test(shell) && /scrollBoxesRestore/.test(shell), 'reload and inner boxes still remember');
});

check('version matches everywhere, with this build in the history', function () {
  var v = JSON.parse(rd('version.json'));
  assert.ok(v.version && v.history[0].version === v.version, 'version.json history[0]');
  var all = v.history.map(function (x) { return (x.notes || []).join(' '); }).join(' ');
  assert.ok(all.indexOf('every minute while the market is open') > 0, 'the history says what changed');
  assert.ok(all.indexOf('Live feed test') > 0, 'and mention the feed test');
  assert.ok(rd('js/app.js').indexOf("var APP_VERSION = '" + v.version + "'") > 0);
  assert.ok(rd('sw.js').indexOf("var VERSION = 'b2-web-v" + v.version + "'") > 0);
  assert.ok(rd('README.md').indexOf('# MarketPulse Pro (web app) v' + v.version) === 0);
  assert.ok(rd('README.md').indexOf('## New in ') > 0);
  var g = rd('UPLOAD-GUIDE.txt');
  assert.ok(g.indexOf('MarketPulse Pro ') === 0 && g.indexOf('marketpulse-pro') > 0 && /"version": "\d+\.\d+"/.test(g));
});

if (fails) { console.log('\n' + fails + ' check(s) failed'); process.exit(1); }
console.log('\nall 6.30 checks passed');
