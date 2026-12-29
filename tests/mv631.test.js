/* node tests/mv631.test.js - 6.31: the four things Amit found on two screenshots, and the two he asked for.
 *
 * The numbers are the point. A short holding's value is what the shares are worth now, today's change comes from the
 * previous close or says why it cannot, an empty average price is not a cost of zero, a name is never a ticker, a second
 * buy blends at the weighted average, and the app's own list answers a search before Yahoo does. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var C = require('../js/core.js');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

// a quote for the latest session, 10:00 IST
var sess = C.lastSessionKey(Date.now());
var tSess = Date.parse(sess + 'T10:00:00Z');
function q(o) { return Object.assign({ price: 100, prevClose: 98, time: tSess }, o); }
// the holding from his screenshot: 22 sh sold at 657, now 940.65, previous close 657.00 (listing day)
var encube = { type: 'stock', symbol: 'ENCUBE', exchange: 'NSE', qty: 22, avgPrice: 657, position: 'short' };
var encubeQ = { price: 940.65, prevClose: 657, time: tSess, src: 'upstox' };

check('short: market value is 22 x 940.65, and the P&L is the -6,240 the card used to print as value', function () {
  var m = C.stockMetrics(encube, encubeQ);
  assert.strictEqual(Math.round(m.marketValue * 100) / 100, 20694.3);
  assert.strictEqual(Math.round(m.exposure * 100) / 100, 14454);
  assert.strictEqual(Math.round(m.pnl * 100) / 100, -6240.3);
  assert.strictEqual(Math.round(m.value * 100) / 100, -6240.3); // unchanged: this is what a short adds to net worth
});

check('the entry price is never used as the previous close', function () {
  // the exact shape that would have produced "+283.65 (+43.17%) today" from 657: no previous close at all
  var m = C.stockMetrics(encube, { price: 940.65, prevClose: NaN, time: tSess, src: 'upstox' });
  assert.strictEqual(m.dayChange, 0); assert.strictEqual(m.dayKnown, false); assert.strictEqual(m.dayWhy, 'noPrev');
  // and with a price from the statement (no live quote) there is no today's move either
  var f = C.stockMetrics(Object.assign({}, encube, { lastPrice: 940.65 }), null);
  assert.strictEqual(f.dayKnown, false); assert.strictEqual(f.dayWhy, 'noQuote');
});

check('a move past the day limit keeps its number and says why it is not counted', function () {
  var m = C.stockMetrics(encube, encubeQ);
  assert.strictEqual(m.dayKnown, false);
  assert.strictEqual(m.dayWhy, 'big');
  assert.ok(Math.abs(m.dayRawPct - 43.1689) < 0.01, 'raw pct kept: ' + m.dayRawPct);
  assert.strictEqual(m.dayChange, 0);
});

check('a quote from an older session says so instead of counting as today', function () {
  var m = C.stockMetrics(encube, q({ price: 101, prevClose: 100, time: tSess - 6 * 86400000 }));
  assert.strictEqual(m.dayKnown, false); assert.strictEqual(m.dayWhy, 'notToday');
});

check('a normal day is unchanged: known, and the rupee move is the position move', function () {
  var m = C.stockMetrics(encube, q({ price: 100, prevClose: 98 }));
  assert.strictEqual(m.dayKnown, true); assert.strictEqual(m.dayWhy, '');
  assert.strictEqual(m.dayChange, -44); // 22 sh short, +2 a share
});

check('cleanCoName never returns a ticker, and never touches a real name', function () {
  assert.strictEqual(C.cleanCoName('ENCUBE.NS', 'ENCUBE'), '');
  assert.strictEqual(C.cleanCoName('encube.bo', 'ENCUBE'), '');
  assert.strictEqual(C.cleanCoName('ENCUBE.NS', 'ENCUBE.NS'), '');
  assert.strictEqual(C.cleanCoName('Encube Ethicals Ltd', 'ENCUBE'), 'Encube Ethicals Ltd');
  assert.strictEqual(C.cleanCoName('', 'X'), '');
  assert.strictEqual(C.cleanCoName(undefined, 'X'), '');
});

check('a Yahoo search reply with no name yields an empty name, not the symbol', function () {
  var r = C.parseYahooSearch({ quotes: [{ symbol: 'ENCUBE.NS', quoteType: 'EQUITY', exchange: 'NSI' }] });
  assert.strictEqual(r.length, 1);
  assert.strictEqual(r[0].name, '');
  assert.strictEqual(r[0].symbol, 'ENCUBE');
});

check('the card shows market value for a short, and keeps the net-worth figure separate', function () {
  var s = rd('js/app/portfolio/detail.js');
  assert.ok(/const mvAll = \(g\.mv \|\| 0\) \+ \(g\.shortMv \|\| 0\);/.test(s));
  assert.ok(/<small>\$\{\(g\.shortQty \? 'Market value' : 'Total value'\)\}<\/small><b>\$\{C\.fmtINR\(mvAll, 0\)\}/.test(s));
  assert.ok(!/Total value<\/small><b>\$\{C\.fmtINR\(g\.value/.test(s), 'the old total-value line is gone');
  assert.ok(/g\.shortQty && g\.longQty\) x \+= `<div><small>Counts in net worth/.test(s));
  assert.ok(/const dayAny = g\.rows\.some\(r => \{ return r\.m && r\.m\.dayKnown; \}\);/.test(s));
  assert.ok(/\(dayAny \? sgn\(g\.day, v => \{ return C\.fmtINR\(v, 0\); \}\) : '—'\)/.test(s), 'an unknown day move is a dash, not 0');
  assert.ok(/'Avg sell price \(weighted\)'/.test(s), 'a short-only group shows its weighted sell price');
});

check('both "today" lines go through the one helper, and nothing else subtracts the previous close by hand', function () {
  var d = rd('js/app/portfolio/detail.js'), sh = rd('js/app/core/shell.js');
  assert.ok(/function dayMoveHtml\(m\)/.test(sh) && /function dayWhyHtml\(m\)/.test(sh));
  assert.strictEqual((d.match(/dayMoveHtml\(/g) || []).length, 2);
  assert.strictEqual((d.match(/dayWhyHtml\(/g) || []).length, 2);
  assert.ok(!/q\.price - q\.prevClose/.test(d), 'no hand-rolled today change left in the detail screen');
});

check('the reasons are in English and in Devanagari, never Roman Hindi', function () {
  var sh = rd('js/app/core/shell.js');
  var dev = /[\u0900-\u097F]/;
  ['noPrev', 'notToday', 'noQuote', 'noPrice', 'big'].forEach(function (k) {
    var re = new RegExp("why === '" + k + "'");
    assert.ok(re.test(sh), 'reason ' + k + ' has its own line');
  });
  // every bi(...) in dayWhyHtml carries Devanagari in its Hindi half
  var body = sh.slice(sh.indexOf('function dayWhyHtml'), sh.indexOf('function unitMoveHtml'));
  var calls = body.match(/bi\(/g) || [];
  assert.ok(calls.length >= 5);
  assert.ok(dev.test(body), 'the Hindi half is Devanagari');
  assert.ok(!/\b(nahi|nahin|dikh|bhau)\b/.test(body), 'no Roman Hindi');
});

check('the add form shows no P&L and no exposure without an average price', function () {
  var f = rd('js/app/portfolio/forms.js');
  assert.ok(/if \(qty > 0 && avgP > 0\) t \+=/.test(f), 'P&L only with both numbers');
  assert.ok(/Enter the average price to see the invested amount and the P&L/.test(f));
  assert.ok(!/p\.innerHTML = \(g\('f_symbol'\)/.test(f), 'the old always-on footer is gone');
});

check('a second buy of the same stock blends at the weighted average, with a way to keep lots apart', function () {
  var f = rd('js/app/portfolio/forms.js');
  assert.ok(/function blendTarget\(sym, exch, memberId, position\)/.test(f));
  assert.ok(/ex\.avgPrice = Math\.round\(\(q1 \* p1 \+ h\.qty \* h\.avgPrice\) \/ nq \* 10000\) \/ 10000;/.test(f));
  assert.ok(/let sepLot = false;/.test(f) && /id=\\"f_seplot\\"|id="f_seplot"/.test(f));
  assert.ok(/type === 'stock' && isNew && !sepLot && h\.qty > 0 && h\.avgPrice > 0/.test(f));
  assert.ok(/else if \(!mergedInto\) S\.holdings\.push\(h\);/.test(f), 'a merged lot is not also pushed as a second holding');
  assert.ok(/Keep as a separate lot/.test(f));
});

check('the app\'s own list answers a search before Yahoo, and Yahoo never blocks it', function () {
  var c = rd('js/app/core/common.js'), f = rd('js/app/portfolio/forms.js');
  assert.ok(/const push = \(items, note, keepEmpty\) =>/.test(c), 'bindSearch can paint twice');
  assert.ok(/let lastNote = '';/.test(c));
  assert.ok(/lastNote = ''; \/\/ 6\.31: a note belongs to one search, never to the next one/.test(c), 'a source note never carries into the next search');
  assert.ok(/if \(!items \|\| !items\.length\) \{ out\.innerHTML = \(\(note && keepEmpty\)/.test(c) && /No results<\/div>/.test(c), 'an empty answer says No results, not a source note');
  assert.ok(/if \(loc\.length\) push\(loc, bi\('From the app/.test(f), 'the local list paints first');
  assert.ok(/\.catch\(\(\) => \{ return loc; \}\);/.test(f), 'a failed Yahoo search keeps the local results');
});

check('the name box is filled from cleanCoName, not from the raw reply', function () {
  var f = rd('js/app/portfolio/forms.js');
  assert.ok(/\$\('#f_name', body\)\.value = C\.cleanCoName\(x\.name, x\.symbol\);/.test(f));
  assert.ok(/\$\('#f_name', body\)\.value = C\.cleanCoName\(q\.name, g\('f_symbol'\)\);/.test(f));
  assert.ok(!/\$\('#f_name', body\)\.value = x\.name;/.test(f));
});

check('version 6.32 everywhere the app and the guide look', function () {
  assert.ok(rd('js/app.js').indexOf("var APP_VERSION = '" + JSON.parse(rd('version.json')).version + "';") > 0);
  assert.ok(rd('sw.js').indexOf("var VERSION = 'b2-web-v" + JSON.parse(rd('version.json')).version + "';") >= 0);
  var v = JSON.parse(rd('version.json'));
  assert.match(v.version, /^\d+\.\d+$/);
  assert.ok(v.notes.length >= 2, 'the notes carry every release');
  assert.ok(/short holding/.test((v.notes.concat(v.history.reduce(function (a, h) { return a.concat(h.notes || []); }, [])).join(' '))));
  assert.ok(v.notes.concat(v.history.reduce(function (a, h) { return a.concat(h.notes || []); }, [])).some(function (n) { return /Unchanged from 6\.31/.test(n); }), 'the carry-over paragraph is still in the notes');
  assert.strictEqual(v.history[0].version, v.version);
  assert.ok(rd('README.md').indexOf('# MarketPulse Pro (web app) v' + v.version) === 0);
  assert.ok(/## New in 6\.31/.test(rd('README.md')));
  assert.ok(/MarketPulse Pro \d+\.\d+/.test(rd('UPLOAD-GUIDE.txt')));
});


console.log(fails ? fails + ' check(s) failed' : 'all checks passed');
process.exit(fails ? 1 : 0);
