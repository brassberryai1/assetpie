/* node tests/mv630.test.js - 6.30: the Screener screen, and the Navigate sheet group row that did two things at once.
 *
 * The screener tests run the real functions out of js/app/research/screener.js in a sandbox, so what is checked is the code that
 * ships, not a copy of it. The point of most of them is the dash: a check that could not be made is never a pass. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

var src = rd('js/app/research/screener.js');
function load() {
  var fn = new Function('bi', 'esc', 'C', 'S', 'window', 'document', 'CACHE', 'DP', src + '\nreturn {cov: scrCoverage, ev: scrEval, row: scrRowResult, ctx: scrCtxFrom, presets: SCR_PRESETS, conds: SCR_CONDS, pcov: scrPresetCoverage, growth: scrGrowth, line: scrCoverageLine};');
  return fn(function (a, b) { return a; }, function (s) { return s; }, { fmtNum: function (v) { return String(v); } }, { holdings: [] }, {}, {}, {}, {});
}
var API = load();

// a healthy company, shaped exactly like the Upstox payloads
function goodRaw() {
  return {
    inc: {
      income_statement: [
        { category: 'revenue', history: [{ period: 'Mar 2021', value: 100 }, { period: 'Mar 2022', value: 120 }, { period: 'Mar 2023', value: 145 }, { period: 'Mar 2024', value: 175 }, { period: 'Mar 2025', value: 210 }, { period: 'Mar 2026', value: 250 }] },
        { category: 'operating_profit', history: [{ period: 'Mar 2021', value: 18 }, { period: 'Mar 2022', value: 21 }, { period: 'Mar 2023', value: 25 }, { period: 'Mar 2024', value: 31 }, { period: 'Mar 2025', value: 37 }, { period: 'Mar 2026', value: 44 }] },
        { category: 'net_profit', history: [{ period: 'Mar 2021', value: 10 }, { period: 'Mar 2022', value: 12 }, { period: 'Mar 2023', value: 15 }, { period: 'Mar 2024', value: 19 }, { period: 'Mar 2025', value: 24 }, { period: 'Mar 2026', value: 30 }] }
      ],
      full_statement: [{ particular: 'EPS - Basic', history: [{ period: 'Mar 2021', value: 10 }, { period: 'Mar 2022', value: 12 }, { period: 'Mar 2023', value: 15 }, { period: 'Mar 2024', value: 19 }, { period: 'Mar 2025', value: 24 }, { period: 'Mar 2026', value: 30 }] }]
    },
    incq: {
      income_statement: [
        { category: 'revenue', history: [{ period: 'Mar 2025', value: 50 }, { period: 'Jun 2025', value: 52 }, { period: 'Sep 2025', value: 55 }, { period: 'Dec 2025', value: 58 }, { period: 'Mar 2026', value: 62 }] },
        { category: 'net_profit', history: [{ period: 'Mar 2025', value: 6 }, { period: 'Jun 2025', value: 6.5 }, { period: 'Sep 2025', value: 7 }, { period: 'Dec 2025', value: 7.5 }, { period: 'Mar 2026', value: 8 }] }
      ]
    },
    cf: { cash_flow: [{ category: 'operating', history: [{ period: 'Mar 2024', value: 20 }, { period: 'Mar 2025', value: 26 }, { period: 'Mar 2026', value: 33 }] }] },
    rat: [{ name: 'P/E', company_value: '18.5', sector_value: '24.0' }, { name: 'ROE', company_value: '19.4%', sector_value: '15%' }, { name: 'ROCE', company_value: '22.1%', sector_value: '18%' }],
    // 6.68: the categories Upstox's share-holdings endpoint really sends. It has no "dii" and no "public"
    // row; the old fixture used "dii", which is why this test never caught that DII was always empty.
    hold: [{ category: 'promoters', history: [{ period: 'Mar 2026', value: 52 }] }, { category: 'fii', history: [{ period: 'Mar 2026', value: 9 }] }, { category: 'other_dii', history: [{ period: 'Mar 2026', value: 9 }] }, { category: 'mutual_funds', history: [{ period: 'Mar 2026', value: 3 }] }, { category: 'retail_and_other', history: [{ period: 'Mar 2026', value: 27 }] }],
    bs: { history: [{ period: 'Mar 2026', total_asset: 1000, total_liability: 300 }] }
  };
}
function goodCtx() {
  var c = API.ctx(goodRaw());
  c.price = 3000; c.ma50 = 280; c.ma200 = 250;   // 1 Cr shares x 3000 = 3000 Cr market cap
  c.px = [];
  for (var i = 0; i < 2400; i++) c.px.push([Date.UTC(2020, 0, 1) + i * 86400000, 240 + i * 0.1]);   // six years, so the 5-year P/E average has prices to use
  return c;
}

// ---------------- the presets are his lists ----------------
check('the three presets are his two lists and ours, with the counts he was told', function () {
  var p = API.presets;
  assert.strictEqual(p.length, 3);
  assert.strictEqual(p[0].ids.length, 14, 'Quality + Growth is 14 conditions');
  assert.strictEqual(p[1].ids.length, 19, 'Stricter is 19 conditions');
  assert.strictEqual(p[2].ids.length, 10, 'MarketPulse Pro pick is 10 conditions');
  assert.ok(/Quality \+ Growth \(14\)/.test(p[0].en) && /गुणवत्ता \+ वृद्धि \(14\)/.test(p[0].hi), 'named in both languages');
  assert.ok(/Stricter \(19\)/.test(p[1].en) && p[1].mode === 'filter', 'the stricter list filters');
  assert.ok(/MarketPulse Pro pick/.test(p[2].en) && p[2].mode === 'rank', 'ours ranks rather than filters');
});

check('his conditions are the ones from his message, not a convenient subset', function () {
  var a = API.presets[0].ids.join(','), b = API.presets[1].ids.join(',');
  ['mcap', 'sales5', 'profit5', 'roce5', 'roce', 'roe', 'de', 'cfo_np', 'promoter', 'pledged', 'piotroski', 'pe_hist', 'dma200', 'dma50'].forEach(function (id) { assert.ok(a.indexOf(id) >= 0, id + ' missing from the 14'); });
  ['qsales', 'qprofit', 'opm', 'opm5', 'intcov', 'cfo_pos', 'cfo_prev', 'prom_fii_dii', 'pe_or_peg'].forEach(function (id) { assert.ok(b.indexOf(id) >= 0, id + ' missing from the 19'); });
  assert.ok(b.indexOf('prom_fii_dii') >= 0 && b.indexOf('promoter') < 0, 'the stricter list asks promoter + FII + DII, not promoter alone');
});

// ---------------- the honest counts ----------------
check('the coverage line is derived from the condition table: 22 of 33, 4 approximate, 7 not available', function () {
  var c = API.cov();
  assert.strictEqual(c.total, 33, '33 conditions across his two lists');
  assert.strictEqual(c.solid, 22, '22 can really be checked');
  assert.strictEqual(c.approx, 4, '4 are our own arithmetic');
  assert.strictEqual(c.na, 7, '7 cannot be checked from a source we may use');
  assert.strictEqual(c.solid + c.approx + c.na, c.total, 'every condition is counted once');
});

check('the seven that cannot be checked are the ones we said, and they say why', function () {
  var na = Object.keys(API.conds).filter(function (k) { return API.conds[k].kind === 'na'; });
  assert.deepStrictEqual(na.sort(), ['intcov', 'piotroski', 'pledged', 'roce5'].sort(), 'exactly these four conditions');
  na.forEach(function (k) {
    assert.ok(API.conds[k].why_en && API.conds[k].why_en.length > 20, k + ' explains itself in English');
    assert.ok(API.conds[k].why_hi && /[\u0900-\u097F]/.test(API.conds[k].why_hi), k + ' explains itself in Hindi, in Devanagari');
  });
  // 4 conditions, 7 appearances across the two lists (roce5, pledged and piotroski are in both; intcov only in the 19)
  var appear = 0;
  API.presets[0].ids.concat(API.presets[1].ids).forEach(function (id) { if (API.conds[id].kind === 'na') appear++; });
  assert.strictEqual(appear, 7);
});

check('the two approximate ones are labelled, with the arithmetic named', function () {
  ['mcap', 'de'].forEach(function (k) {
    assert.strictEqual(API.conds[k].kind, 'approx', k + ' is approximate');
    assert.ok(/our figure/.test(API.conds[k].note_en), k + ' says it is our figure');
    assert.ok(/screener\.in/.test(API.conds[k].note_en), k + ' says it is not screener.in\'s number');
  });
  assert.ok(/P\/E/.test(API.conds.pe_hist.note_en) && /not screener\.in/.test(API.conds.pe_hist.note_en), 'the P/E history is named as ours too');
});

// ---------------- a dash is never a pass ----------------
check('a condition no source can answer comes back as a dash, never a pass', function () {
  var c = goodCtx(), r = API.ev('pledged', c);
  assert.strictEqual(r.state, 'na');
  assert.ok(r.why_en && r.why_en.length > 10, 'with the reason');
  assert.ok(!r.missing, 'it is a source gap, not this company\'s missing data');
  assert.notStrictEqual(r.state, 'pass');
});

check('a company whose data did not arrive does not pass', function () {
  var c = goodCtx(); c.h = { promoters: null, fii: null, dii: null };   // share-holdings call failed
  var row = API.row({ ctx: c }, API.presets[0].ids);
  var pr = row.checks.filter(function (x) { return x.id === 'promoter'; })[0];
  assert.strictEqual(pr.state, 'na', 'the promoter check shows as a dash');
  assert.ok(pr.missing, 'and it is marked as this company\'s missing data');
  assert.strictEqual(row.qualified, false, 'so the company is not shown as passing');
});

check('a healthy company passes the 14, with the dashes counted and shown', function () {
  var row = API.row({ ctx: goodCtx() }, API.presets[0].ids);
  assert.strictEqual(row.fail, 0, 'nothing failed: ' + JSON.stringify(row.checks.filter(function (x) { return x.state === 'fail'; }).map(function (x) { return x.id + '=' + x.value; })));
  assert.strictEqual(row.qualified, true);
  assert.strictEqual(row.na, 3, 'three dashes on the 14-condition list');
  assert.strictEqual(row.missing, 0);
  assert.strictEqual(row.checked, 11, 'and 11 checks really ran');
});

check('a company that fails a check does not pass, and the failing value is kept', function () {
  var c = goodCtx(); c.r.ROE = 9;
  var row = API.row({ ctx: c }, API.presets[0].ids);
  assert.strictEqual(row.qualified, false);
  var roe = row.checks.filter(function (x) { return x.id === 'roe'; })[0];
  assert.strictEqual(roe.state, 'fail');
  assert.strictEqual(roe.value, 9, 'the number behind the cross is kept for the checklist');
});

check('no check is silently dropped: every condition in a preset has a result', function () {
  API.presets.forEach(function (p) {
    var row = API.row({ ctx: goodCtx() }, p.ids);
    assert.strictEqual(row.checks.length, p.ids.length, p.en + ': one result per condition');
    row.checks.forEach(function (ck) { assert.ok(['pass', 'fail', 'na'].indexOf(ck.state) >= 0, ck.id + ' has a state'); });
  });
});

// ---------------- nothing scraped, token untouched ----------------
check('the screen reads Upstox fundamentals only, and never scrapes a site', function () {
  // 6.88: both paths read through one function, so the call names the item's ISIN rather than one variable's
  assert.ok(/fundamentals\(item\.isin, what\)/.test(src), 'it asks the Upstox module for fundamentals by ISIN');
  // 6.78: the market scope reads NSE's own published Nifty 500 constituent CSV - a data file, not a scraped page.
  // Every other third-party site stays forbidden, and the fundamentals still come only from Upstox.
  ['screener.in', 'trendlyne', 'moneycontrol', 'bseindia'].forEach(function (host) {
    assert.ok(!new RegExp('https?://[^\\s\'"]*' + host.replace(/\./g, '\\.')).test(src), host + ' is not called');
  });
  var nseUrls = (src.match(/https?:\/\/[^'"\s)]*nseindia[^'"\s)]*/g) || []);
  nseUrls.forEach(function (u) { assert.ok(/ind_nifty500list\.csv$/.test(u), 'the only NSE address is the constituent list: ' + u); });
  assert.ok(!/fetch\(/.test(src), 'screener.js does no network of its own');
  assert.ok(/Upstox\.fundamentals|window\.Upstox/.test(src), 'the token stays inside the Upstox module');
});

check('the Upstox fundamentals call puts the ISIN in the path and the token in the header', function () {
  var up = rd('js/app/market/upstox.js');
  assert.ok(/\/v2\/fundamentals\/' \+ encodeURIComponent\(id\)/.test(up), 'ISIN in the path, encoded');
  assert.ok(/function fundamentals\(isin, what\)/.test(up), 'one reader for the fundamentals endpoints');
  ['income-statement', 'balance-sheet', 'cash-flow', 'key-ratios', 'share-holdings'].forEach(function (e) {
    assert.ok(up.indexOf("'" + e + "'") >= 0, e + ' is one of the allowed endpoints');
  });
  assert.ok(/if \(!TOK\) return Promise\.reject/.test(up), 'and it refuses without the token in memory');
  assert.ok(up.indexOf('Bearer ') >= 0 && up.indexOf('/v2/fundamentals/') >= 0, 'header, never a URL parameter');
});

// ---------------- the Navigate sheet row that did two things ----------------
check('a group row in the Navigate sheet only opens and closes, it does not navigate', function () {
  var nav = rd('js/app/core/nav.js');
  var grp = nav.match(/nav-route-group[^`]*`[^`]*`/);
  assert.ok(grp, 'group row found');
  assert.ok(grp[0].indexOf('data-navgrp') >= 0, 'the row carries the toggle');
  assert.ok(grp[0].indexOf('data-navroute') < 0, 'and not a route: tapping Analytics no longer opens Reports');
  assert.ok(/aria-expanded="\$\{open\}"/.test(grp[0]), 'it still says whether it is open');
});

check('every group keeps a door to its own screen, as the first tile inside it', function () {
  var nav = rd('js/app/core/nav.js');
  assert.ok(/SELF_TILE = \{ holdings: 'All holdings', market: 'Live market', reports: 'Reports', import: 'Import' \}/.test(nav), 'all four groups have a self tile');
  assert.ok(/tiles\.unshift\(Object\.assign\(\{\}, r, \{ label: SELF_TILE\[mr\[0\]\], sub: true \}\)\)/.test(nav), 'placed first');
});

check('an explicit close now wins over "the current screen is inside this group"', function () {
  var nav = rd('js/app/core/nav.js');
  assert.ok(/Object\.prototype\.hasOwnProperty\.call\(menuOpenSubs, mr\[0\]\)/.test(nav), 'the sheet respects a deliberate close');
  assert.ok(/Object\.prototype\.hasOwnProperty\.call\(menuOpenSubs, t\)/.test(nav), 'so does the drawer');
});


// ---------------- the movers strip ----------------
check('the movers tape is kept on the phone, capped, and pruned', function () {
  var mv = rd('js/app/market/movers.js');
  assert.ok(/localStorage\.getItem\(MV_TAPE_KEY\)/.test(mv) && /localStorage\.setItem\(MV_TAPE_KEY/.test(mv), 'kept in localStorage');
  assert.ok(/var MV_KEEP_MS = 75 \* 60000/.test(mv), 'an hour and a bit, then pruned');
  assert.ok(/var MV_MAX_POINTS = 240/.test(mv), 'capped per stock');
  assert.ok(/\.slice\(-MV_MAX_POINTS\)/.test(mv), 'the cap is applied, not just declared');
  assert.ok(/now - MV_SAVE_AT < 30000/.test(mv), 'written at most every 30 s');
  assert.ok(/keep\.indexOf\(k\) < 0\) delete T\[k\]/.test(mv), 'a sold stock leaves the tape');
});

check('two windows, never one blended figure, and a gap is never a zero', function () {
  var mv = rd('js/app/market/movers.js');
  assert.ok(/\[5, 10\]\.map/.test(mv), '5 and 10 minutes are separate windows');
  assert.ok(/mvRows\([^)]*MV_WIN/.test(mv), 'the strip shows one window at a time');
  assert.ok(/if \(!from \|\| !\(from\[1\] > 0\)\) return;/.test(mv), 'no point near the start means the stock is left out, not filled with 0');
  assert.ok(/if \(!best \|\| bestD > MV_NEAR_MS\) return null/.test(mv), 'and the point has to be near the moment asked for');
  assert.ok(/mvThinText/.test(mv) && /नहीं दिखाया गया/.test(mv), 'the thin case is said in words, in both languages');
});

check('the strip carries detail: name, from-price, to-price, percentage and the window', function () {
  var mv = rd('js/app/market/movers.js');
  var row = mv.slice(mv.indexOf('function mvRowHtml'), mv.indexOf('function moversStripHtml'));
  assert.ok(/mv-nm/.test(row) && /esc\(r\.name\)/.test(row), 'the name');
  assert.ok(/C\.fmtNum\(r\.from, 2\)/.test(row), 'the price it came from');
  assert.ok(/C\.fmtNum\(r\.to, 2\)/.test(row), 'the price now');
  assert.ok(/r\.pct\.toFixed\(2\)/.test(row), 'the percentage');
  assert.ok(/last ' \+ MV_WIN \+ ' min/.test(mv), 'the window is named in the strip title');
  // 6.35: the strip draws the rows mvTopRows() picked (the biggest move and the other sign), still with no extra chip
  assert.ok(/shown\.map\(function \(r\) \{ return mvRowHtml\(r\); \}\)\.join\(''\)/.test(mv), 'the strip row carries no extra chip: the name gets the room');
});

check('the strip sits above Market indices and says it is not a signal to trade', function () {
  var home = rd('js/app/portfolio/home.js');
  var a = home.indexOf('moversStripHtml()'), b = home.indexOf("indicesCard('span2')");
  assert.ok(a > 0 && b > 0 && a < b, 'the strip is rendered before the indices card');
  var mv = rd('js/app/market/movers.js');
  assert.ok(/not a signal to trade/.test(mv) && /खरीद-बेचने का संकेत नहीं/.test(mv), 'said in both languages');
  assert.ok(/From the prices this app collected/.test(mv), 'and where the numbers come from');
});

check('the tape only records real, fresh prices', function () {
  var mv = rd('js/app/market/movers.js');
  assert.ok(/q\.stale\) return;/.test(mv), 'a stale price is not a point');
  assert.ok(/toDateString\(\) !== today\) a = \[\]/.test(mv), 'yesterday is dropped, so it is never today move');
  var prices = rd('js/app/market/prices.js');
  assert.ok(/mvTapeRecord\(\)/.test(prices), 'and it is called where every stored price passes');
});


check('a cached or stale quote arriving again is not a new tick, and sources are never mixed', function () {
  var mv = rd('js/app/market/movers.js');
  assert.ok(/var ts = \+q\.time \|\| 0;/.test(mv), 'each point carries the quote own timestamp');
  assert.ok(/if \(last && last\[0\] >= ts\) return;/.test(mv), 'the same quote arriving twice adds nothing');
  assert.ok(/q\.stale\) return;/.test(mv), 'a stale price is not a point');
  assert.ok(/a\.push\(\[ts, \+q\.price, String\(q\.src \|\| ''\)\]\)/.test(mv), 'the source is stored with the price');
  assert.ok(/String\(a\[i\]\[2\] \|\| ''\) !== String\(src \|\| ''\)\) continue;/.test(mv), 'a comparison never mixes two sources');
  assert.ok(/mvPointNear\(ys, win \* 60000, q\.src\)/.test(mv), 'the window asks for the same source it compares with');
});

check('no bridged gap and no overnight move', function () {
  var mv = rd('js/app/market/movers.js');
  assert.ok(/bestD > MV_NEAR_MS\) return null/.test(mv), 'a point outside the window tolerance is not used, so a gap is not bridged');
  assert.ok(/toDateString\(\) !== today\) a = \[\]/.test(mv), 'yesterday points are dropped before today first price');
  assert.ok(/if \(\+q\.time && from\[0\] >= \+q\.time\) return;/.test(mv), 'the two points must be two different quotes');
  assert.ok(/mvThinText/.test(mv), 'and thin history is said, not filled');
});

// ---------------- 6.68: the data the screen reads matches the API that sends it ----------------
check('6.68: DII is mutual funds plus other domestic institutions, the rows Upstox actually sends', function () {
  var c = goodCtx();
  assert.strictEqual(c.h.dii, 12, 'other_dii 9 + mutual_funds 3');
  assert.strictEqual(c.h.public, 27, 'retail_and_other is the public row');
  var r = API.ev('prom_fii_dii', c);
  assert.strictEqual(r.state, 'pass', '52 + 9 + 12 is above 60');
  assert.strictEqual(r.value, 73);
  // the Stricter list can now pass a company at all: this was the check that blocked every row
  var row = API.row({ ctx: goodCtx() }, API.presets[1].ids);
  assert.strictEqual(row.missing, 0, 'no hole left in the 19: ' + JSON.stringify(row.checks.filter(function (x) { return x.missing; }).map(function (x) { return x.id; })));
  assert.strictEqual(row.qualified, true, 'a healthy company can clear the Stricter list');
});

check('6.68: a payload with the old "dii" name still reads, and DII is never counted twice', function () {
  var raw = goodRaw();
  raw.hold = [{ category: 'promoters', history: [{ period: 'Mar 2026', value: 52 }] }, { category: 'fii', history: [{ period: 'Mar 2026', value: 9 }] }, { category: 'dii', history: [{ period: 'Mar 2026', value: 12 }] }];
  var c = API.ctx(raw);
  assert.strictEqual(c.h.dii, 12, 'the old key alone gives 12, not 24');
});

check('6.68: the growth checks use the longest span the statement has, and say which span', function () {
  // four yearly points is what Upstox carries for most companies: five years of growth is impossible from it
  var raw = goodRaw();
  raw.inc.income_statement[0].history = [{ period: 'Mar 2023', value: 145 }, { period: 'Mar 2024', value: 175 }, { period: 'Mar 2025', value: 210 }, { period: 'Mar 2026', value: 250 }];
  var c = API.ctx(raw);
  var r = API.ev('sales5', c);
  assert.strictEqual(r.state, 'pass', 'it still runs, over three years');
  assert.strictEqual(r.approx, true, 'and it is marked approximate, because it is not the five years asked for');
  assert.ok(/over 3 years/.test(r.note_en) && /5/.test(r.note_en), 'the row says the span and the span asked for: ' + r.note_en);
  assert.ok(/[\u0900-\u097F]/.test(r.note_hi), 'and says it in Hindi too');
  // with the six points the 5-year check asked for, it is exact and not marked approximate
  var full = API.ev('sales5', goodCtx());
  assert.strictEqual(full.approx, false, 'six points: exactly the five years asked for, no approximate tag');
});

check('6.68: the P/E series uses the price at each year end, from five years of prices', function () {
  assert.ok(/range=5y/.test(src), 'the price history asked for is five years, so past year ends have a price');
  assert.ok(!/e\.t \+ 365/.test(src), 'the P/E of a year is not taken from a price a year later');
  var avg = goodCtx();
  assert.ok(avg.px.length > 1000, 'the fixture carries the history the screen now asks for');
  var r = API.ev('pe_hist', avg);
  assert.notStrictEqual(r.state, 'na', 'the check runs instead of showing a permanent dash');
  assert.ok(isFinite(r.value), 'with a number behind it');
});

// ---------------- 6.69: a number that cannot be right is a dash, and a comparison shows both sides ----------------
check('6.69: a P/E series that does not line up with the current P/E is a dash, not a pass', function () {
  var c = goodCtx();
  c.r['P/E'] = 18.5;
  // force the derived series to be wildly off: EPS a hundredth of what the prices imply
  c.eps = c.eps.map(function (e) { return { t: e.t, v: e.v / 100 }; });
  var r = API.ev('pe_hist', c);
  assert.strictEqual(r.state, 'na', 'not a pass off an impossible average');
  assert.ok(r.missing, 'marked as this company\'s own data problem');
  assert.ok(/does not line up/.test(r.why_en), 'and it says why, not "the data did not arrive": ' + r.why_en);
});

check('6.69: a comparison row shows both numbers, not a bare difference', function () {
  var c = goodCtx();
  var d2 = API.ev('dma200', c);
  assert.strictEqual(d2.pairText, '₹3000 vs ₹250', 'the price and the 200-day average: ' + d2.pairText);
  var d5 = API.ev('dma50', c);
  assert.ok(/ vs /.test(d5.pairText), 'same for the 50-day: ' + d5.pairText);
  var pe = API.ev('pe_hist', c);
  assert.ok(/^[\d.]+ vs [\d.]+$/.test(pe.pairText), 'the P/E and its average, with no unit glued on: ' + pe.pairText);
  var mg = API.ev('opm5', c);
  assert.ok(/% vs /.test(mg.pairText), 'and the two margins in per cent: ' + mg.pairText);
});

check('6.69: the market cap row prints the arithmetic behind it', function () {
  var c = goodCtx();
  var r = API.ev('mcap', c);
  assert.ok(/Cr shares/.test(r.note_en), 'the derived share count is on screen: ' + r.note_en);
  assert.ok(/net profit ÷ EPS/.test(r.note_en), 'and where it came from');
  assert.strictEqual(r.value, 3000, 'the cap itself is unchanged');
});

// ---------------- version ----------------
check('version matches everywhere, with Screener history preserved', function () {
  var v = JSON.parse(rd('version.json'));
  assert.ok(v.version && v.history[0].version === v.version, 'version.json history[0]');
  // 7.01: notes is a rolling window, so this fact is checked in the history where the 6.68 release recorded it
  var all = v.history.map(function (x) { return (x.notes || []).join(' '); }).join(' ');
  assert.ok(/Screener/i.test(all), 'the history records Screener changes');
  assert.ok(/mutual funds/i.test(all) || /other domestic institutions/i.test(all), 'and name the category fix');
  // 6.30's own note stays in the history: the screen itself was built then, this build fixes it
  var h = v.history.filter(function (x) { return x.version === '6.30'; })[0];
  assert.ok(h && h.notes.join(' ').indexOf('Screener screen') > 0, '6.30 still records the screen being added');
  assert.ok(new RegExp("APP_VERSION = '" + v.version.replace(/\./g, '\\.') + "'").test(rd('js/app.js')), 'APP_VERSION');
  assert.ok(new RegExp("b2-web-v" + v.version.replace(/\./g, '\\.')).test(rd('sw.js')), 'service worker version');
});

process.exit(fails ? 1 : 0);
