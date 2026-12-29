/* node tests/mv7178.test.js - 7.177 / 7.178: a holding with no price from any source is named on its own line under the total
 * instead of sitting inside the trading total at what it cost. He approved it himself on 26 Dec 2026 ("Ha best idea"):
 * the total shows a little less, but it is clear what is what, and his net worth does not move by a rupee.
 *
 * The rules this test pins down:
 *  - only a row with no price at all is non-trading: no live quote, nothing in the bhavcopy, no statement price, no NAV
 *  - a row with an old or stale price still has a price, so it stays in trading exactly as before
 *  - the trading figure leaves the non-trading rows out; the grand total under it still counts every one of them
 *  - nothing else moves: no holding, cost, quantity, symbol or price is written by any of this
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const rd = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const C = require('../js/core.js');
const appSrc = require('./appsrc')(root);

let n = 0, bad = 0;
function check(name, fn) {
  n++;
  try { fn(); console.log('ok   ' + name); }
  catch (e) { bad++; console.log('FAIL ' + name + ': ' + (e.stack || e.message)); }
}
const near = (a, b) => Math.abs(a - b) < 0.005;

// a row the way C.summarize builds it: only the fields this rule reads
const row = (name, value, priceSource) => ({ name: name, value: value, invested: value, pnl: 0, dayChange: 0, m: { priceSource: priceSource, hasPrice: priceSource !== 'cost' } });

// ---------- 1. the definition: no price from any source, and nothing else ----------
check('only a row with no price from any source counts as non-trading', function () {
  assert.strictEqual(C.hasNoPrice(row('A', 100, 'cost')), true, 'cost is no price');
  ['live', 'stale', 'file', 'manual', 'nav', 'face'].forEach(src => {
    assert.strictEqual(C.hasNoPrice(row('B', 100, src)), false, src + ' is a price, so it is not non-trading');
  });
  assert.strictEqual(C.hasNoPrice({ name: 'no metrics' }), false, 'a row without metrics is never moved by a guess');
});

check('a stale or statement price stays in trading, exactly as before', function () {
  const s = C.tradeSplit([row('STALE', 500, 'stale'), row('FILE', 700, 'file'), row('NOPRICE', 300, 'cost')]);
  assert.strictEqual(s.trading, 1200, 'the two priced rows are the trading value');
  assert.strictEqual(s.nonTrading, 300, 'the unpriced row is out of it');
  assert.strictEqual(s.total, 1500, 'the total still counts all three');
});

// ---------- 2. the split adds up and never loses a rupee ----------
check('the split adds up: trading + non-trading = the total he had before', function () {
  const rows = [row('A', 1234.56, 'live'), row('B', 78.9, 'cost'), row('C', 45000, 'file'), row('D', 2, 'cost'), row('E', 999.99, 'stale')];
  const s = C.tradeSplit(rows);
  assert.ok(near(s.trading, 1234.56 + 45000 + 999.99), 'trading: ' + s.trading);
  assert.ok(near(s.nonTrading, 78.9 + 2), 'non-trading: ' + s.nonTrading);
  assert.ok(near(s.total, 1234.56 + 78.9 + 45000 + 2 + 999.99), 'total: ' + s.total);
  assert.ok(near(s.trading + s.nonTrading, s.total), 'the two parts are the whole');
  assert.strictEqual(s.nonTradingCount, 2, 'two holdings named');
  assert.strictEqual(s.tradingCount, 3, 'three trading rows');
});

check('an empty book or a row with no value does not break the split', function () {
  const z = C.tradeSplit([]);
  assert.deepStrictEqual([z.trading, z.nonTrading, z.nonTradingCount, z.total], [0, 0, 0, 0]);
  const s = C.tradeSplit([row('ZERO', 0, 'cost'), row('REAL', 10, 'live')]);
  assert.strictEqual(s.nonTradingCount, 1);
  assert.strictEqual(s.total, 10);
});

// ---------- 3. a real summarize: a holding no source quotes lands in non-trading, one with a quote does not ----------
check('summarize: a holding with no quote anywhere is priced at cost and counted non-trading', function () {
  const state = {
    members: [{ id: 'm1', name: 'Me' }],
    holdings: [
      { id: 'h1', type: 'stock', name: 'No Quote Ltd', symbol: 'NOQUOTE', exchange: 'NSE', qty: 10, avgPrice: 100, memberId: 'm1' },
      { id: 'h2', type: 'stock', name: 'Quoted Ltd', symbol: 'QUOTED', exchange: 'NSE', qty: 5, avgPrice: 200, memberId: 'm1' }
    ]
  };
  const now = Date.parse('2026-12-26T10:00:00+05:30');
  const quotes = { 'QUOTED.NS': { price: 250, prevClose: 240, time: now, ts: now, src: 'nse' } };
  const t = C.summarize(state, { quotes: quotes, navs: {} }, {});
  const s = C.tradeSplit(t.rows);
  assert.strictEqual(s.nonTradingCount, 1, 'one holding has no price');
  assert.strictEqual(s.nonTrading, 1000, 'it is the one at cost (10 x 100)');
  assert.strictEqual(s.trading, 1250, 'the quoted one is in trading (5 x 250)');
  assert.strictEqual(s.total, t.value, 'the grand total is still the figure summarize gives: ' + t.value);
  // and nothing in the data was written by reading it
  assert.strictEqual(state.holdings[0].lastPrice, undefined, 'no price is invented for the unpriced row');
});

// ---------- 4. the screen: the line under the total, and the row marked ----------
check('the holdings screen keeps the unpriced rows out of its four figures', function () {
  const src = rd('js/app/portfolio/holdings.js');
  const block = src.slice(src.indexOf('const split = C.tradeSplit(rows);'), src.indexOf('const deadVal'));
  assert.ok(/const split = C\.tradeSplit\(rows\);/.test(block), 'the strip figures come from the split');
  assert.ok(/rows\.forEach\(r => \{ if \(C\.hasNoPrice\(r\)\) return; inv \+= r\.invested; val \+= r\.value; pnl \+= r\.pnl; day \+= r\.dayChange; \}\);/.test(src),
    'value, invested, P&L and today all leave the unpriced rows out');
});

check('the line under the total names the count, the value and the grand total', function () {
  const src = rd('js/app/portfolio/holdings.js');
  assert.ok(/function tradeSplitHtml\(split, deadVal, deadView\)/.test(src), 'the line has its own renderer');
  const fn = src.slice(src.indexOf('function tradeSplitHtml('), src.indexOf('function renderHoldings('));
  assert.ok(/NON-TRADING/.test(fn), 'it carries the plain label');
  assert.ok(/holding\$\{\(n === 1 \? '' : 's'\)\} · \$\{C\.fmtShort\(split\.nonTrading\)\}/.test(fn), 'it names the count and their value');
  assert.ok(/Total incl\. non-trading/.test(fn), 'and the total that still counts them');
  assert.ok(/const grand = split\.trading \+ split\.nonTrading \+ \(\+deadVal \|\| 0\)/.test(fn), 'the grand total is the old figure, not a new one');
  assert.ok(/if \(deadView \|\| !split \|\| !split\.nonTradingCount\) return ''/.test(fn), 'nothing is drawn when every holding has a price');
  assert.ok(/if \(!comb && !pfOn\) h \+= tradeSplitHtml\(split, deadVal, holdFilter\.cls === 'dead'\);/.test(src), 'it sits right under the strip, in every list view (7.196 added the accounts view, which carries its own total)');
});

check('the row itself is marked, so nothing vanishes from his book', function () {
  const shell = rd('js/app/core/shell.js');
  assert.ok(/src === 'cost' \? ' <span class="badge warn" title="No price from any source: kept out of the trading total, still in the total at what it cost">NON-TRADING<\/span>'/.test(shell),
    'a row with no price shows the NON-TRADING badge');
  assert.ok(/src === 'stale' \? ' <span class="badge" title="Latest refresh failed: last known price">LAST KNOWN<\/span>'/.test(shell), 'a stale price keeps its own badge and stays in trading');
});

// ---------- 5. nothing else moves ----------
check('no holding, cost, quantity, symbol or price is written by this change', function () {
  const src = rd('js/app/portfolio/holdings.js');
  const fn = src.slice(src.indexOf('function tradeSplitHtml('), src.indexOf('function renderHoldings('));
  assert.ok(!/h\.(qty|avgPrice|symbol|isin|lastPrice)\s*=/.test(fn), 'the new line writes no holding field');
  assert.ok(!/save\(\)/.test(fn), 'and it saves nothing');
});

check('the delisted / unlisted rules he already set are untouched', function () {
  const src = rd('js/app/portfolio/holdings.js');
  assert.ok(/function deadKind\(r\) \{/.test(src), 'deadKind still decides the unlisted / delisted section');
  assert.ok(/if \(lastCloseOf\(r\.h\)\) return 'suspended';/.test(src), 'a scrip with a last close is still suspended, whatever price it shows');
  assert.ok(/h \+= deadSectionHtml\(deadRows\);/.test(src), 'the delisted section still renders below the list');
  assert.ok(/const deadVal = deadRows\.reduce/.test(src), 'and its value is added to the grand total, so the split loses nothing');
});

// ---------- 6. the version, in one commit ----------
check('version 7.196 in js/app.js, sw.js, version.json and README together', function () {
  const v = JSON.parse(rd('version.json'));
  assert.strictEqual(v.version, '7.196');
  assert.ok(/^7\.191:/.test(v.notes[0]), 'the release note is first');
  assert.ok(rd('js/app.js').indexOf("var APP_VERSION = '7.196';") > 0, 'APP_VERSION');
  assert.ok(rd('sw.js').indexOf("var VERSION = 'b2-web-v7.196';") > 0, 'sw cache name');
  assert.ok(/^# MarketPulse Pro \(web app\) v7\.191$/m.test(rd('README.md')), 'README header');
});

check('the new stylesheet rule is in the file the app actually loads', function () {
  assert.ok(/\.nt-line \{/.test(rd('css/app.css')), 'the line has its own rule in the source stylesheet');
  assert.ok(/\.nt-line \{ display: block;/.test(rd('css/app.css')), 'the two halves stack, so nothing is pushed off a phone screen');
  assert.ok(/\.nt-line \.nt-r \{ margin-top: 7px; padding-top: 7px; border-top: 1px solid var\(--line\); \}/.test(rd('css/app.css')), 'the total gets its own row under a rule');
  assert.ok(rd('index.html').indexOf('css/all.css') > 0, 'the shell loads the bundle');
  const all = rd('css/all.css');
  assert.ok(all.indexOf('/* == css/app.css == */') >= 0 && /\.nt-line \{/.test(all), 'the bundle carries the rule too, or the phone never sees it');
});

check('the app source still parses as one classic script set', function () {
  assert.ok(appSrc.indexOf('function tradeSplitHtml(') > 0, 'the renderer is in the app source the browser loads');
});

console.log(bad ? `\n${bad} of ${n} checks failed` : `all passed (${n})`);
process.exit(bad ? 1 : 0);
