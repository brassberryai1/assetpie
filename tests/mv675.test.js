/* node tests/mv675.test.js - 6.75: a holding leaves the portfolio through a real event, and what it made is kept.
 * Everything here runs on made-up holdings: no real account, no real price, no real document. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var C = require(path.join(root, 'js/core.js'));
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
function near(a, b, tol) { return Math.abs(a - b) <= (tol || 0.5); }
function state(holdings, members) { return { members: members || [{ id: 'm1', name: 'Test' }], holdings: holdings }; }
function ctx0() { return { quotes: {}, navs: {} }; }

// ---------------- the FD that matured ----------------
function maturedFd(extra) {
  return Object.assign({ id: 'f1', type: 'fd', memberId: 'm1', bank: 'Test Bank', principal: 100000, rate: 7, startDate: '2025-01-01', tenureMonths: 12 }, extra || {});
}

check('6.75: a matured FD leaves net worth on its maturity date by itself', function () {
  var h = maturedFd();
  assert.ok(C.fdValue(h).matured, 'the fixture really has matured');
  assert.strictEqual(C.fdMaturedUncredited(h), true);
  var t = C.summarize(state([h]), ctx0());
  assert.strictEqual(t.rows.length, 0, 'it is not in the live portfolio');
  assert.strictEqual(t.value, 0, 'and not in net worth');
  var all = C.summarize(state([h]), ctx0(), { includeClosed: true });
  assert.strictEqual(all.rows.length, 1, 'but it is still in the data');
});

check('6.75: it waits as credit pending, at the maturity amount', function () {
  var h = maturedFd({ maturityAmount: 107500 });
  assert.strictEqual(C.fdPendingCredit(h), 107500, 'the receipt amount when the receipt has one');
  var h2 = maturedFd();
  assert.ok(near(C.fdPendingCredit(h2), 107186, 120), 'else the calculated maturity value: ' + C.fdPendingCredit(h2));
  assert.strictEqual(C.fdPendingCredit(maturedFd({ fdStatus: 'closed' })), 0, 'nothing pending once it is closed');
});

check('6.75: recording the credit keeps the interest as realised profit, with its date', function () {
  var h = maturedFd();
  var gain = C.fdMature(h, '2026-01-02', 107500);
  assert.strictEqual(gain, 7500, 'amount received minus principal');
  assert.strictEqual(h.fdStatus, 'closed');
  assert.strictEqual(h.closedDate, '2026-01-02');
  assert.strictEqual(h.closeAmount, 107500);
  assert.strictEqual(h.realizedPnl, 7500);
  assert.strictEqual(h.txns.length, 1);
  assert.deepStrictEqual({ t: h.txns[0].t, date: h.txns[0].date, amount: h.txns[0].amount, pnl: h.txns[0].pnl }, { t: 'mature', date: '2026-01-02', amount: 107500, pnl: 7500 });
  assert.strictEqual(C.fdPendingCredit(h), 0, 'no longer pending');
});

check('6.75: an FD with no principal gets no realised figure, not a made-up one', function () {
  var h = { id: 'f2', type: 'fd', memberId: 'm1', bank: 'Test Bank', startDate: '2025-01-01', tenureMonths: 12, maturityAmount: 107500 };
  var gain = C.fdMature(h, '2026-01-02', 107500);
  assert.strictEqual(gain, null);
  assert.strictEqual(h.realizedPnl, undefined, 'nothing is invented');
  assert.strictEqual(h.txns[0].pnl, null);
});

// ---------------- a short is covered, not sold ----------------
check('6.75: a short is covered, in part or in full, and keeps what it made', function () {
  var h = { id: 's1', type: 'stock', memberId: 'm1', symbol: 'EXMPL', exchange: 'NS', position: 'short', qty: 10, avgPrice: 200, buyDate: '2026-05-01' };
  assert.strictEqual(C.coverShort(h, 4, 180, '2026-06-10'), 80, '(200 - 180) x 4');
  assert.strictEqual(h.qty, 6, 'the rest of the short is still open');
  assert.ok(!h.soldOut, 'and it has not left the book');
  assert.strictEqual(C.coverShort(h, 6, 210, '2026-07-01'), -60, '(200 - 210) x 6');
  assert.strictEqual(h.qty, 0);
  assert.strictEqual(h.soldOut, '2026-07-01');
  assert.strictEqual(h.realizedPnl, 20, 'the two covers add up');
});

check('6.75: covering more than the short is refused', function () {
  var h = { id: 's2', type: 'stock', memberId: 'm1', symbol: 'EXMPL', position: 'short', qty: 5, avgPrice: 100 };
  assert.strictEqual(C.coverShort(h, 6, 90, '2026-06-10'), null);
  assert.strictEqual(h.qty, 5, 'nothing changed');
});

check('6.75: a short whose sold price is unknown records the cover but no realised figure', function () {
  var h = { id: 's3', type: 'stock', memberId: 'm1', symbol: 'EXMPL', position: 'short', qty: 5 };
  assert.strictEqual(C.coverShort(h, 5, 90, '2026-06-10'), null);
  assert.strictEqual(h.qty, 0);
  assert.strictEqual(h.realizedPnl, undefined, 'a dash, not a guess');
  assert.strictEqual(h.txns[0].pnl, null);
});

// ---------------- selling a holding with no known cost ----------------
check('6.75: a sell with no average cost is recorded but earns no realised figure', function () {
  var h = { id: 'x1', type: 'stock', memberId: 'm1', symbol: 'EXMPL', qty: 10 };
  assert.strictEqual(C.sellUnits(h, 4, 150, '2026-06-10'), null);
  assert.strictEqual(h.qty, 6);
  assert.strictEqual(h.realizedPnl, undefined);
  assert.strictEqual(h.txns[0].pnl, null);
});

check('6.75: a sell with a known cost still works exactly as before', function () {
  var h = { id: 'x2', type: 'stock', memberId: 'm1', symbol: 'EXMPL', qty: 10, avgPrice: 100 };
  assert.strictEqual(C.sellUnits(h, 4, 150, '2026-06-10'), 200);
  assert.strictEqual(h.realizedPnl, 200);
  assert.strictEqual(h.qty, 6);
});

// ---------------- a bond or SGB redemption ----------------
check('6.75: redeeming a bond records what came back and what it made', function () {
  var h = { id: 'b1', type: 'other', subtype: 'bond', memberId: 'm1', name: 'Test Bond', qty: 100, avgPrice: 1000, maturityDate: '2026-06-01' };
  assert.strictEqual(C.debtRedeem(h, '2026-06-01', 108000), 8000);
  assert.strictEqual(h.debtStatus, 'redeemed');
  assert.strictEqual(h.closeAmount, 108000);
  assert.strictEqual(h.realizedPnl, 8000);
  assert.strictEqual(h.txns[0].t, 'redeem');
  assert.strictEqual(C.debtRedeem(h, '2026-06-01', 0), null, 'no amount, no record');
});

// ---------------- realised by financial year ----------------
check('6.75: the financial year runs April to March', function () {
  assert.strictEqual(C.fyOf('2026-03-31'), '2025-26', 'the last day of the old year');
  assert.strictEqual(C.fyOf('2026-04-01'), '2026-27', 'the first day of the new one');
  assert.strictEqual(C.fyOf('2025-12-11'), '2025-26');
  assert.strictEqual(C.fyOf(''), '');
  assert.strictEqual(C.fyLabel('2025-26'), 'FY 2025-26');
});

check('6.75: realised is split by year from the trade dates, and undated imports stay out of the years', function () {
  var a = { id: 'a', type: 'stock', memberId: 'm1', name: 'Alpha', qty: 0, soldOut: '2026-05-10', realizedPnl: 1500, txns: [{ t: 'sell', qty: 1, price: 10, date: '2026-05-10', pnl: 1000 }, { t: 'sell', qty: 1, price: 10, date: '2026-02-01', pnl: 500 }] };
  var b = { id: 'b', type: 'stock', memberId: 'm1', name: 'Beta', qty: 5, realizedPnl: 300 };
  var L = C.realizedLedger(state([a, b]));
  assert.deepStrictEqual(L.years.map(function (y) { return y.fy; }), ['2026-27', '2025-26'], 'newest first');
  assert.strictEqual(L.years[0].pnl, 1000);
  assert.strictEqual(L.years[1].pnl, 500);
  assert.strictEqual(L.undated.pnl, 300, 'the statement figure with no date is kept separately');
  assert.strictEqual(L.undated.count, 1);
  assert.strictEqual(L.dated, 1500);
  assert.strictEqual(L.total, 1800, 'and it is still counted all-time');
});

check('6.75: a trade with no realised figure is not counted as zero-profit', function () {
  var h = { id: 'c', type: 'stock', memberId: 'm1', name: 'Gamma', txns: [{ t: 'sell', qty: 1, price: 10, date: '2026-05-10', pnl: null }, { t: 'cover', qty: 1, price: 9, date: '2026-05-11', pnl: 50 }] };
  var L = C.realizedLedger(state([h]));
  assert.strictEqual(L.years.length, 1);
  assert.strictEqual(L.years[0].count, 1, 'only the cover has a figure');
  assert.strictEqual(L.years[0].pnl, 50);
});

check('6.75: this financial year picks the right bucket', function () {
  var h = { id: 'd', type: 'stock', memberId: 'm1', name: 'Delta', txns: [{ t: 'sell', qty: 1, price: 10, date: '2026-05-10', pnl: 700 }, { t: 'sell', qty: 1, price: 10, date: '2025-05-10', pnl: 200 }] };
  var S = state([h]);
  assert.strictEqual(C.realizedThisFy(S, '2026-12-11'), 700, 'FY 2026-27');
  assert.strictEqual(C.realizedThisFy(S, '2026-02-01'), 200, 'FY 2025-26');
  assert.strictEqual(C.realizedThisFy(state([]), '2026-12-11'), 0);
});

// ---------------- the screens that carry it ----------------
check('6.75: the FD card records the credit and routes the old button to it', function () {
  var fds = rd('js/app/portfolio/fds.js'), hold = rd('js/app/portfolio/holdings.js');
  assert.ok(/function openFdCredit\(id\)/.test(fds), 'the sheet exists');
  assert.ok(/C\.fdMature\(/.test(fds), 'and it writes through fdMature');
  assert.ok(/data-fdact="credit"/.test(fds), 'the card offers Record credit');
  assert.ok(/a === 'credit'\) openFdCredit\(id\)/.test(hold), 'and the old Mark redeemed button now asks for the amount');
  assert.ok(/CREDIT PENDING/.test(fds), 'the card says what is waiting');
});

check('6.75: a matured FD is still listed, out of net worth, with its amount', function () {
  var fds = rd('js/app/portfolio/fds.js'), home = rd('js/app/portfolio/home.js');
  assert.ok(/const matured = all0\.filter\(r => \{ return C\.fdPendingCredit\(r\.h\) > 0; \}\);/.test(fds), 'FD screen');
  assert.ok(/const pendFds = \(S\.holdings \|\| \[\]\)\.filter/.test(home), 'and Home, from the holdings themselves');
  assert.ok(/credit pending/.test(home) && /data-fdact="credit"/.test(home), 'with the amount and the button');
});

check('6.75: Sell and Cover sit at the top of the holding page, and a short gets Cover', function () {
  var d = rd('js/app/portfolio/detail.js');
  assert.strictEqual((d.match(/if \(!o\.group\) x \+= tradeBtnsHtml\(h\);/g) || []).length, 2, 'stock page and fund page');
  assert.ok(/data-trade="cover"/.test(d), 'a short is covered');
  assert.ok(/function openCover\(h0\)/.test(d), 'with its own sheet');
  assert.ok(/C\.coverShort\(/.test(d), 'writing through coverShort');
  assert.ok(/\$\$\('\[data-trade\]', body\)/.test(d), 'both copies of the row are bound');
});

check('6.75: redeeming a bond asks for the amount, and Reports has the year table', function () {
  var dbt = rd('js/app/portfolio/debt.js'), rep = rd('js/app/research/reports.js');
  assert.ok(/function openDebtRedeem\(id\)/.test(dbt) && /C\.debtRedeem\(/.test(dbt), 'debt redemption sheet');
  assert.ok(/openDebtRedeem\(b\.getAttribute\('data-did'\)\)/.test(dbt), 'wired to the Redeem button');
  assert.ok(/Realised by financial year/.test(rep) && /C\.realizedLedger\(S\)/.test(rep), 'Reports');
});

check('6.75: Home carries the realised line and opens the year table', function () {
  var home = rd('js/app/portfolio/home.js');
  assert.ok(/id="realisedStrip"/.test(home), 'the strip');
  assert.ok(/C\.realizedThisFy\(S\)/.test(home), 'this year');
  assert.ok(/rpSec = 'realised'; setTab\('reports'\)/.test(home), 'tapping it opens the table');
});


check('6.75: a "Sell" column no longer turns an ordinary holding into a short', function () {
  var core = rd('js/core.js');
  assert.ok(!/\(\/short\|sell\/i\.test\(String\(r\.position/.test(core), 'the sell-is-short rule is gone');
  assert.ok(/position: \(\/\\bshort\\b\|sold\\s\+short\/i\.test\(String\(r\.position \|\| ''\)\) \|\| qty < 0\) \? 'short' : 'long'/.test(core), 'only an explicit short word or a negative quantity');
  assert.ok(!/const short = \/\\b\(short\|sell\|sold short\)\\b\/i\.test\(line\)/.test(core), 'and the plain-text reader too');
  assert.ok(/const short = \/\\b\(short\|sold short\)\\b\/i\.test\(line\)/.test(core));
});

check('6.75: every short is listed in one place, with its count and a one-tap fix', function () {
  var hold = rd('js/app/portfolio/holdings.js'), home = rd('js/app/portfolio/home.js'), lazy = rd('js/app/core/lazy.js');
  assert.ok(/function shortCardHtml\(\)/.test(hold), 'the card');
  assert.ok(/Short positions <span class="badge warn">\$\{list\.length\}/.test(hold), 'with the count');
  assert.ok(/data-shortfix=/.test(hold) && /function setHoldingLong\(id\)/.test(hold), 'one tap sets it long, with undo');
  assert.ok(/data-shortcover=/.test(hold), 'and it can be covered from the same row');
  assert.ok(/h \+= shortCardHtml\(\);/.test(hold), 'it is on the holdings screen');
  assert.ok(/h \+= shortCardHtml\(\)/.test(home), 'and on Home');
  assert.ok(/function openCover\(\) \{ return lazyCall\('detail', 'openCover'/.test(lazy), 'Home can cover before the detail screen is loaded');
});

check('6.75: a short holding says so on its own page and can always be closed', function () {
  var d = rd('js/app/portfolio/detail.js');
  assert.ok(/SHORT position<\/b>/.test(d), 'a plain-words strip at the top');
  assert.ok(/Edit → Position → Long \(bought\)/.test(d), 'and the fix, in the same sentence');
});

process.exit(fails ? 1 : 0);
