/* node tests/mv678.test.js - 6.78: the Screener's scope (mine / Nifty 500 / all NSE), the cached market scan,
 * and his own screens. Fabricated data only. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

var store = {};
var LS = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
var toastMsgs = [];
var S = { holdings: [] };
var C = { yahooSymbol: (s) => s + '.NS', fmtNum: (v) => String(v) };

function loadScreener() {
  var src = rd('js/app/research/screener.js');
  var fn = new Function('bi', 'esc', 'C', 'S', 'CACHE', 'DP', 'document', 'window', 'localStorage', 'toast', 'openSheet', 'fld', 'inp', '$', '$$', 'closeTop', 'renderScreener', 'httpGet', 'fetch',
    src + '\n;return {SCR_STATE:SCR_STATE, SCR_MKT:SCR_MKT, SCR_CONDS:SCR_CONDS, SCR_PRESETS:SCR_PRESETS,'
    + 'csv:scrParseCsvLine, uni500:scrUniverseNifty500, cmp:scrCmpOk, customResult:scrCustomResult,'
    + 'customList:scrCustomList, customSaveAll:scrCustomSaveAll, customById:scrCustomById,'
    + 'card:scrMarketCardHtml, stamp:scrMarketStamp, meta:scrMarketMeta, scan:scrMarketScan, run:scrRun,'
    + 'marketRun:scrMarketRun, rowResult:scrRowResult, quoteCtx:scrQuoteCtx, scanOne:scrScanOne};');
  return fn(function (en) { return en; }, function (s) { return s; }, C, S, { quotes: {} }, {}, { querySelectorAll: () => [] }, {},
    LS, function (m) { toastMsgs.push(m); }, function () { }, function () { return ''; }, function () { return ''; },
    function () { return null; }, function () { return []; }, function () { }, function () { }, null, null);
}
var K = loadScreener();

check('6.78: the screen opens on his own holdings, with market as a choice', function () {
  assert.strictEqual(K.SCR_STATE.scope, 'mine');
  var src = rd('js/app/research/screener.js');
  assert.ok(/'mine', bi\('My holdings'/.test(src) && /'market', bi\('Market/.test(src) && /'nse', bi\('All NSE'/.test(src), 'three scopes');
  assert.ok(/data-scrscope="' \+ sc\[0\]/.test(src), 'each one is a chip');
  assert.ok(/scope === 'mine' \? bi\('Run'/.test(src), 'the button says Run on holdings and Scan now on market');
});

check('6.78/6.88: a market pass costs the calls the chosen screen needs, and never one it will not read', function () {
  // 6.78 kept the market pass to three calls. 6.88 changed that on purpose: three of the six endpoints were never
  // asked for, so cash flow, promoter holding and the quarterly checks were empty for every company in a market scan.
  // The scan now asks for what the screen needs - five endpoints for Quality + Growth, six for Stricter - and the
  // number is taken from the conditions themselves, so an endpoint no condition reads is still never fetched.
  var src = rd('js/app/research/screener.js');
  var m = src.match(/function scrQuoteCtx[\s\S]*?\n\}/);
  assert.ok(m, 'scrQuoteCtx exists');
  assert.ok(/var need = \(ends && ends\.length\) \? ends : SCR_ALL_ENDS;/.test(m[0]), 'the endpoint list is passed in');
  assert.ok(/need\.map\(get\)/.test(m[0]), 'and only those endpoints are fetched');
  assert.ok(/function scrEndsFor\(ids\)/.test(src), 'the list comes from the checks in the screen');
  assert.ok(/SCR_MKT\.ends = scrEndsFor\(SCR_MKT\.ids\);/.test(src), 'the market scan uses it');
});

check('6.78: the scan runs in small batches with a pause, and can be stopped', function () {
  var src = rd('js/app/research/screener.js');
  assert.ok(/todo\.slice\(i, i \+ 3\)/.test(src), 'three in flight');
  assert.ok(/setTimeout\(r, 220\)/.test(src), 'a pause between batches');
  assert.ok(/SCR_MKT\.stop/.test(src), 'a stop flag');
  assert.ok(/SCR_MKT\.stop = true/.test(src), 'and a button that sets it');
});

check('6.78: what it reads is kept, so a second run the same day is free', function () {
  var src = rd('js/app/research/screener.js');
  assert.ok(/cache\[it\.isin\] && cache\[it\.isin\]\.ts > Date\.now\(\) - 20 \* 3600 \* 1000/.test(src), 'only companies not read in the last 20 hours are fetched');
  assert.ok(/window\.ScrCache\.put/.test(src), 'written to the cache');
});

check('6.78: a partial or old scan says so on the face of the screen', function () {
  store = {};
  K.SCR_STATE.scope = 'market';
  K.SCR_STATE.rows = [];
  K.SCR_MKT.cached = 0;
  var none = K.card();
  assert.ok(/No market scan yet/.test(none), 'no scan: says there is none');

  store['scr_market_meta_v1'] = JSON.stringify({ scope: 'market', at: Date.now(), total: 500, missing: 13, stopped: false });
  K.SCR_MKT.cached = 487;
  var partial = K.card();
  assert.ok(/PARTIAL/.test(partial), 'read < total is called partial');
  assert.ok(/487 of 500/.test(partial), 'with the counts');

  store['scr_market_meta_v1'] = JSON.stringify({ scope: 'market', at: Date.now() - 40 * 3600 * 1000, total: 500, missing: 0, stopped: false });
  K.SCR_MKT.cached = 500;
  var old = K.card();
  assert.ok(/OLD/.test(old), 'more than a day old is called old');

  store['scr_market_meta_v1'] = JSON.stringify({ scope: 'market', at: Date.now(), total: 500, missing: 0, stopped: false });
  var fresh = K.card();
  assert.ok(!/PARTIAL|OLD/.test(fresh), 'a complete, fresh scan carries neither warning');
});

check('6.78: results always carry the scan date, and say so when there is none', function () {
  store = {};
  assert.strictEqual(K.stamp(), 'no scan yet');
  store['scr_market_meta_v1'] = JSON.stringify({ scope: 'market', at: Date.parse('2026-12-12T09:00:00+05:30'), total: 500 });
  assert.ok(/from the scan of/.test(K.stamp()));
});

check('6.78: the Nifty 500 list is read from NSE, quoted commas and all', function () {
  assert.deepStrictEqual(K.csv('"Company, Name",Industry,Symbol,Series,ISIN Code'), ['Company, Name', 'Industry', 'Symbol', 'Series', 'ISIN Code']);
  var rows = ['Company Name,Industry,Symbol,Series,ISIN Code'];
  for (var i = 0; i < 420; i++) rows.push('Company ' + i + ',Sector,SYM' + i + ',EQ,INE' + String(100000 + i) + '0101' + (i % 10));
  var src = rd('js/app/research/screener.js');
  var fn = new Function('bi', 'esc', 'C', 'S', 'CACHE', 'DP', 'document', 'window', 'localStorage', 'toast', 'openSheet', 'fld', 'inp', '$', '$$', 'closeTop', 'renderScreener', 'httpGet', 'fetch',
    src + '\n;return {uni500:scrUniverseNifty500};');
  var api = fn(x => x, x => x, C, S, { quotes: {} }, {}, {}, {}, LS, () => { }, () => { }, () => '', () => '', () => null, () => [], () => { }, () => { }, () => Promise.resolve(rows.join('\n')), null);
  return api.uni500().then(function (u) {
    assert.strictEqual(u.items.length, 420, 'every row with an ISIN is taken');
    assert.strictEqual(u.items[0].symbol, 'SYM0');
    assert.ok(/^IN/.test(u.items[0].isin));
  });
});

check('6.78: a short list is refused instead of screening a fraction of the market', function () {
  var src = rd('js/app/research/screener.js');
  var fn = new Function('bi', 'esc', 'C', 'S', 'CACHE', 'DP', 'document', 'window', 'localStorage', 'toast', 'openSheet', 'fld', 'inp', '$', '$$', 'closeTop', 'renderScreener', 'httpGet', 'fetch',
    src + '\n;return {uni500:scrUniverseNifty500};');
  var api = fn(x => x, x => x, C, S, { quotes: {} }, {}, {}, {}, LS, () => { }, () => { }, () => '', () => '', () => null, () => [], () => { }, () => { }, () => Promise.resolve('a,b\n1,2'), null);
  return api.uni500().then(function () { throw new Error('should have refused'); }, function (e) { assert.ok(/short/.test(e.message)); });
});

// ---------------- his own screens ----------------
check('6.78: a custom screen saves, lists and reloads', function () {
  store = {};
  assert.deepStrictEqual(K.customList(), []);
  K.customSaveAll([{ id: 's1', name: 'Cheap quality', rules: [{ id: 'roe', op: '>', value: 18 }] }]);
  assert.strictEqual(K.customList().length, 1);
  assert.strictEqual(K.customById('s1').name, 'Cheap quality');
});

check('6.78: a condition the data cannot answer is a dash, never a pass', function () {
  var screen = { id: 's1', name: 'x', rules: [{ id: 'roe', op: '>', value: 18 }, { id: 'roce5', op: '>', value: 10 }] };
  // a ctx with no ROE at all
  var row = K.customResult({ symbol: 'A', ctx: { r: {}, rSector: {} } }, screen);
  assert.strictEqual(row.rules.length, 2);
  assert.strictEqual(row.rules[0].state, 'na');
  assert.strictEqual(row.passed, false, 'a hole cannot pass');
  assert.strictEqual(row.rules[0].value, null);
});

check('6.78: a threshold is compared the way he set it', function () {
  assert.strictEqual(K.cmp(20, '>', 18), true);
  assert.strictEqual(K.cmp(18, '>', 18), false);
  assert.strictEqual(K.cmp(18, '>=', 18), true);
  assert.strictEqual(K.cmp(12, '<', 18), true);
  assert.strictEqual(K.cmp(18, '<=', 18), true);
});

check('6.78: a passing custom row shows the number, the operator and his threshold', function () {
  var screen = { id: 's1', name: 'x', rules: [{ id: 'roe', op: '>', value: 18 }] };
  var row = K.customResult({ symbol: 'A', ctx: { r: { ROE: 22.5 }, rSector: {} } }, screen);
  assert.strictEqual(row.rules[0].state, 'pass');
  // 6.92: a rule is a range now, so the threshold reads 'at least 18.0%' instead of '> 18' - the row still carries it
  assert.ok(/at least 18/.test(row.rules[0].pairText), 'the threshold is on the row: ' + row.rules[0].pairText);
  assert.ok(/22.5/.test(row.rules[0].pairText), 'and the value');
});

check('6.78: the builder writes through the same condition list the presets use', function () {
  var src = rd('js/app/research/screener.js');
  assert.ok(/function openScreenBuilder/.test(src), 'the builder exists');
  // 6.92: the builder draws the catalogue from SCR_GROUPS and looks every id up in SCR_CONDS, so the list is still one
  assert.ok(/var SCR_GROUPS = \[/.test(src) && /SCR_CONDS\[cid\]/.test(src), 'its conditions come from the one list');
  assert.ok(/data-scrnew/.test(src), 'and there is a way in from the screen');
});


// ---------------- the row that printed undefined/undefined ----------------
function loadRow() {
  var src = rd('js/app/research/screener.js');
  var fn = new Function('bi', 'esc', 'C', 'S', 'CACHE', 'DP', 'document', 'window', 'localStorage', 'toast', 'openSheet', 'fld', 'inp', '$', '$$', 'closeTop', 'renderScreener', 'httpGet', 'fetch',
    src + '\n;return {rowHtml:scrRowHtml, rowResult:scrRowResult, holdings:scrHoldings, CONDS:SCR_CONDS};');
  return fn(x => x, x => x, C, S, { quotes: {} }, {}, { querySelectorAll: () => [] }, {}, LS, () => { }, () => { }, () => '', () => '', () => null, () => [], () => { }, () => { }, null, null);
}
var R = loadRow();

check('6.78: a row that was never scored prints a dash, never undefined/undefined', function () {
  var html = R.rowHtml({ symbol: 'ASMS', name: 'AVIO SMART', ctx: {} }, 0, { en: 'x', hi: 'x' });
  assert.ok(html.indexOf('undefined') < 0, 'no undefined anywhere in the row: ' + html.slice(0, 200));
  assert.ok(/not scored/.test(html), 'it says the company has not been scored');
});

check('6.78: a scored row still prints its fraction', function () {
  var row = R.rowResult({ symbol: 'A', name: 'A', ctx: { rev: [], np: [], eps: [], r: {}, rSector: {}, h: {} } }, ['roe']);
  var html = R.rowHtml(row, 0, { en: 'x', hi: 'x' });
  assert.ok(/0\/0/.test(html) || /[0-9]+\/[0-9]+/.test(html), 'a real fraction');
  assert.ok(html.indexOf('undefined') < 0);
});

check('6.78: a holding whose symbol is really its ISIN is shown by its name', function () {
  S.holdings = [{ id: 'h1', type: 'stock', symbol: 'INE735G01010', name: 'B. NANJI ENTERPRISE', isin: 'INE735G01010' }];
  var list = R.holdings();
  assert.strictEqual(list.length, 1, 'the holding is still screened (the ISIN is its key)');
  assert.strictEqual(list[0].symbol, '', 'the ISIN is not used as a symbol');
  var html = R.rowHtml({ symbol: '', name: 'B. NANJI ENTERPRISE', ctx: {} }, 0, { en: 'x', hi: 'x' });
  assert.ok(/B\. NANJI ENTERPRISE/.test(html), 'the name leads the row');
  assert.ok(html.indexOf('INE735G01010') < 0, 'and the ISIN is not the label');
  S.holdings = [];
});


check('6.78: a row that could not be read says why, in two or three words', function () {
  var src = rd('js/app/research/screener.js');
  assert.ok(/function scrWhyShort/.test(src), 'a short reason for each case');
  assert.ok(/token refused/.test(src) && /rate limit/.test(src) && /no fundamentals/.test(src), 'token, rate limit, no data');
  var html = R.rowHtml({ symbol: 'X', name: 'X', failed: true, why: 'empty', reason: 'Upstox has no fundamentals for this ISIN' }, 0, { en: 'x', hi: 'x' });
  assert.ok(/no fundamentals/.test(html), 'the badge names the reason');
  assert.ok(!/>not read</.test(html), 'and no longer just "not read"');
});

check('6.78: stopping a scan keeps what it read and marks the result partial', function () {
  var src = rd('js/app/research/screener.js');
  assert.ok(/window\.ScrCache\.put\(it\.isin, rec\)/.test(src), 'each company is stored the moment it is read');
  assert.ok(/stopped: !!SCR_MKT\.stop/.test(src), 'the stop is recorded in the scan meta');
  assert.ok(/PARTIAL/.test(src), 'and the card calls it partial');
  store = {};
  store['scr_market_meta_v1'] = JSON.stringify({ scope: 'market', at: Date.now(), total: 500, missing: 0, stopped: true });
  K.SCR_STATE.scope = 'market';
  K.SCR_MKT.cached = 213;
  var card = K.card();
  assert.ok(/PARTIAL/.test(card) && /213 of 500/.test(card), 'with the count that was kept');
});

check('6.78: progress is a count, not a spinner', function () {
  var src = rd('js/app/research/screener.js');
  // 6.95: the ring carries the share and the counts are printed beside it - "done of total companies read"
  assert.ok(/SCR_MKT\.done \+ ' of ' \+ \(SCR_MKT\.total \|\| '\?'\) \+ ' companies read'/.test(src), 'done of total while it runs');
  assert.ok(/SCR_MKT\.stop = true/.test(src), 'and a stop button while it runs');
});

process.exit(fails ? 1 : 0);
