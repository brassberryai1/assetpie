/* node tests/mv622.test.js - 6.22: the price lines on Home could contradict each other.
 * 1. one price state: a failed attempt's message is cleared the moment the token opens and before every attempt,
 *    and no verdict is shown while a call is in flight;
 * 2. the footer reports the age of the newest stored price, and the card says when the prices are from another day;
 * 3. the loading counter cannot outlive a refresh, and "tap to retry" says what it is doing and what came of it. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
function fnText(src, name) {
  var i = src.indexOf('function ' + name + '(');
  if (i < 0) throw new Error(name + ' not found');
  var d = 0;
  for (var k = src.indexOf('{', i); k < src.length; k++) {
    if (src[k] === '{') d++;
    else if (src[k] === '}') { d--; if (!d) return src.slice(i, k + 1); }
  }
  throw new Error(name + ' is not closed');
}

check('a failed Upstox message cannot outlive the failure', function () {
  var px = rd('js/app/market/prices.js');
  var clear = fnText(px, 'clearUpstoxError');
  assert.ok(/UPX\.err = ''/.test(clear) && /UPX\.ok = 0/.test(clear) && /UPX\.lastRun = 0/.test(clear), 'clearing forgets the error, the count and the time');
  assert.ok(/window\.clearUpstoxError = clearUpstoxError/.test(px), 'the token code can call it');
  var run = fnText(px, 'refreshUpstox');
  var iClear = run.indexOf('clearUpstoxError()'), iDue = run.indexOf('upstoxDue(');
  assert.ok(iClear > 0 && iClear < iDue, 'every attempt clears the last verdict before it starts');
  var st = fnText(px, 'priceSourceStatus');
  assert.ok(/if \(UPX\.running\) return null;/.test(st), 'no verdict while the call is in flight');
  assert.ok(st.indexOf('locked') < st.indexOf('UPX.err'), 'a locked token is reported as locked, never as a failure');
  var up = rd('js/app/market/upstox.js');
  assert.ok(/function tokSet\(v\) \{ TOK = v; if \(v && typeof window !== 'undefined' && window\.clearUpstoxError\)/.test(up), 'opening the token clears the message');
  assert.strictEqual((up.match(/tokSet\(/g) || []).length, 4, 'the setter is defined and used at all three places a token reaches memory');
  assert.ok(!/^\s*TOK = (token|new TextDecoder)/m.test(up), 'and no site assigns the token around it');
});

check('the footer reports the age of the price, not the time of the refresh', function () {
  var sh = rd('js/app/core/shell.js');
  assert.ok(!/updated \$\{fmtTime\(CACHE\.lastRefresh\)\}/.test(sh), 'the refresh time is no longer printed as if it were the price time');
  assert.ok(/priceFresh\(\)/.test(sh) && /pf2\.line/.test(sh), 'the footer line carries the newest price and its age');
  assert.ok(/data-act="refreshnow"/.test(sh), 'and an old price offers a refresh on the card itself');
  // the shipped functions, run against a fixed clock
  var now = Date.parse('2026-12-09T22:54:00+05:30');
  var code = [fnText(rd('js/app/market/prices.js'), 'pxAge'), fnText(sh, 'istDayKey'), fnText(sh, 'fmtDay'), fnText(sh, 'priceNewest'), fnText(sh, 'fmtClock'), fnText(sh, 'ageText'), fnText(sh, 'priceFresh')].join('\n');
  function build(quotes, today) {
    var RealDate = Date;
    function FakeDate(v) { return new RealDate(v === undefined ? today : v); }
    FakeDate.now = function () { return today; };
    var sandbox = {
      Date: FakeDate, isFinite: isFinite, Math: Math, String: String,
      S: { holdings: [{ type: 'stock', symbol: 'X', exchange: 'NSE' }, { type: 'mf', symbol: 'Y' }] },
      CACHE: { quotes: quotes },
      C: { yahooSymbol: function (s) { return s + '.NS'; }, isMarketOpen: function () { return false; } },
      bi: function (en, hi) { return en; }
    };
    return new Function('sandbox', 'with (sandbox) { ' + code + '; return { priceFresh: priceFresh, ageText: ageText, fmtClock: fmtClock }; }')(sandbox);
  }
  var mins = function (n) { return now - n * 60000; };
  var fresh = build({ 'X.NS': { price: 100, src: 'upstox', ts: mins(12) } }, now).priceFresh();
  assert.ok(/newest price .*\(12 min old\)/.test(fresh.line), 'today: the time and the age, no warning: ' + fresh.line);
  assert.strictEqual(fresh.warn, '', 'a price from today is not called stale');
  var old = build({ 'X.NS': { price: 100, src: 'upstox', ts: Date.parse('2026-12-08T15:30:00+05:30') } }, now).priceFresh();
  assert.ok(/not today/.test(old.warn), 'yesterday: the card says so: ' + old.warn);
  assert.ok(/8 Dec/.test(old.warn) && /1 d/.test(old.warn), 'with the day and the age');
  var a = build({}, now);
  assert.strictEqual(a.ageText(now - 20000), 'just now');
  assert.strictEqual(a.ageText(mins(75)), '1 h 15 min old');
  assert.strictEqual(a.ageText(mins(60 * 30)), '1 d 6 h old');
  assert.strictEqual(a.priceFresh(), null, 'no prices, no line');
});

check('the loading counter always ends with the refresh', function () {
  var px = rd('js/app/market/prices.js');
  assert.ok(/quoteProgress = \{ done: 0, total: syms\.length, t: Date\.now\(\) \}/.test(px), 'the counter carries the time it started');
  var all = fnText(px, 'refreshAll');
  assert.ok(/clearTimeout\(refreshAll\._pt\)/.test(all), 'the watchdog is cleared');
  assert.ok(/quoteProgress = null;/.test(all), 'and the counter is cleared with the refresh');
  assert.ok(/setTimeout\(\(\) => \{ if \(quoteProgress\) \{ quoteProgress = null;/.test(all), 'a refresh that never ends cannot leave the line behind');
  assert.ok(/quoteProgress && Date\.now\(\) - \(quoteProgress\.t \|\| 0\) < 120000/.test(rd('js/app/core/shell.js')), 'the line is not drawn from a counter older than two minutes');
});

check('tap to retry says what it is doing and what came of it', function () {
  var px = rd('js/app/market/prices.js'), boot = rd('js/app/core/boot.js');
  var retry = fnText(px, 'retryUpstox');
  assert.ok(/Upstox\.locked\(\)/.test(retry) && /promptUnlock/.test(retry), 'a locked token opens the door first');
  assert.ok(/clearUpstoxError\(\)/.test(retry), 'the old line goes at once');
  assert.ok(/Trying Upstox again/.test(retry), 'it says it is trying');
  assert.ok(/refreshUpstox\(true\)/.test(retry), 'it really asks Upstox again');
  assert.ok(/priced\.length\) toast/.test(retry), 'and reports how many it priced');
  assert.ok(/window\.retryUpstox = retryUpstox/.test(px), 'the button can reach it');
  assert.ok(/closest\('\[data-act="upstoxretry"\]'\)/.test(boot) && /retryUpstox\(\)/.test(boot), 'the retry line calls it');
  assert.ok(/closest\('\[data-act="refreshnow"\]'\)/.test(boot), 'the stale-price line refreshes');
  var due = fnText(px, 'upstoxDue');
  assert.ok(/const ttl = force \? 0 : quoteTtl\(\)/.test(due), 'a forced retry is not filtered out by the cache lifetime');
  assert.ok(/upstoxDue\(only, force\)/.test(px), 'and force reaches it');
});

check('version 6.24 everywhere, with the price fix in the notes', function () {
  var v = JSON.parse(rd('version.json'));
  assert.match(v.version, /^\d+\.\d+$/);
  assert.strictEqual(v.history[0].version, v.version);
  assert.ok(/Upstox warning/.test(JSON.stringify(v.history)) && /gallery/.test(JSON.stringify(v.history)), 'the 6.22 note covers both fixes');
  assert.ok(/var APP_VERSION = '\d+\.\d+'/.test(rd('js/app.js')));
  assert.ok(/var VERSION = 'b2-web-v\d+\.\d+'/.test(rd('sw.js')));
  assert.ok(/^# MarketPulse Pro \(web app\) v\d+\.\d+/.test(rd('README.md')));
  assert.ok(rd('README.md').indexOf('## New in 6.24') > 0 && rd('README.md').indexOf('## New in 6.21') > 0);
  var g = rd('UPLOAD-GUIDE.txt');
  assert.ok(/^MarketPulse Pro \d+\.\d+/.test(g) && g.indexOf('marketpulse-pro') > 0 && /"version": "\d+\.\d+"/.test(g));
});

console.log(fails ? ('\n' + fails + ' failed') : '\nall passed');
process.exit(fails ? 1 : 0);
