/* MarketPulse Pro 7.14 · tests for the NSE data module (js/nse-7-14.js).
 * Runs in Node with the repository's own data files, no network: `node tests/nse-7-14.test.js`.
 * Checks the price order, the 52-week range, the Return Window series, and that a missing or stale file changes
 * nothing at all (the app must never go blank because NSE did not answer).
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
let fails = 0;
function ok(cond, what) { if (cond) { console.log('  ok  ' + what); } else { fails++; console.log('  FAIL ' + what); } }
function eq(a, b, what) { ok(JSON.stringify(a) === JSON.stringify(b), what + ' (' + JSON.stringify(a) + ')'); }

// ---- the smallest app the module touches ----
const files = {};
['eod.json', 'history.json', 'live.json'].forEach(f => {
  const p = path.join(ROOT, 'data', 'nse', f);
  files['data/nse/' + f] = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
});
let fetchBroken = false;
global.fetch = (url) => {
  if (fetchBroken) return Promise.reject(new Error('offline'));
  const j = files[String(url)];
  if (j === undefined || j === null) return Promise.resolve({ ok: false, status: 404, json: () => Promise.reject(new Error('404')) });
  return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(JSON.stringify(j))) });
};

const CACHE = { quotes: {}, ledH: { ts: 0, d: {}, dd: {}, nav: {} } };
const S = { holdings: [
  { type: 'stock', symbol: 'CESC', exchange: 'NSE', qty: 800 },
  { type: 'stock', symbol: 'SBIN', exchange: 'NSE', qty: 22 },
  { type: 'stock', symbol: 'RELIANCE', exchange: 'NSE', qty: 10 },
  { type: 'stock', symbol: 'SOMEBSE', exchange: 'BSE', symbol2: '', isin: '', qty: 1 },
  { type: 'mf', schemeCode: '120503', units: 100 }
] };
global.CACHE = CACHE;
global.S = S;
global.saveCache = () => { };
global.gotPrice = () => { };
global.logCandle = () => { };
global.render = () => { };
global.tab = 'dashboard';
global.Core = {
  yahooSymbol: (sym, ex) => String(sym).toUpperCase() + ((ex || 'NSE') === 'BSE' ? '.BO' : '.NS'),
  isMarketOpen: () => false
};
global.window = global;
global.PRICE_SOURCE_ORDER = ['upstox', 'yahoo'];
global.VIA_LABEL = { breeze: 'Breeze', custom: 'API', relay: 'relay', direct: '' };
global.ledNote = () => '1 Year ago to now';
global.fetchQuotesWeb = () => Promise.resolve(0);
global.ledHistory = () => Promise.resolve(CACHE.ledH);
global.chartFetch = () => Promise.reject(new Error('yahoo only'));

if (process.argv[2] === 'fallback') {
  // the network is down and nothing is on the device: the app must be untouched, not blank
  global.fetch = () => Promise.reject(new Error('offline'));
  global.CACHE = { quotes: {}, ledH: { ts: 0, d: {}, dd: {}, nav: {} } };
  global.S = { holdings: [{ type: 'stock', symbol: 'CESC', exchange: 'NSE', qty: 1 }] };
  const N2 = require(path.join(ROOT, 'js', 'nse-7-14.js'));
  N2.load(true).then(() => {
    eq(N2.applyQuotes(), 0, 'with no data nothing is written');
    eq(Object.keys(global.CACHE.quotes).length, 0, 'no quote is created and none is blanked');
    eq(N2.mergeHistory(), 0, 'and no history is invented');
    ok(N2.used() === false, 'the module does not claim to be in use');
    console.log(fails ? fails + ' checks failed' : 'all checks passed');
    process.exit(fails ? 1 : 0);
  }, e => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1); });
  return;
}

const Nse = require(path.join(ROOT, 'js', 'nse-7-14.js'));

(async () => {
  console.log('install');
  eq(window.PRICE_SOURCE_ORDER, ['upstox', 'nse', 'bse', 'yahoo'], 'the price order is Upstox, NSE, BSE, Yahoo');
  eq(VIA_LABEL.bhavcopy, 'bhavcopy', 'an NSE bhavcopy quote has a label');
  ok(typeof window.fetchQuotesWeb === 'function' && typeof window.ledHistory === 'function' && typeof window.chartFetch === 'function', 'the quote, history and chart hooks are wrapped');

  console.log('load');
  await Nse.load(true);
  ok(!!Nse.state().eod, 'the day\'s bhavcopy is read');
  ok(!!Nse.state().hist, 'the history is read');
  eq(Nse.eodDate(), Nse.state().eod.date, 'the data date is the bhavcopy\'s own date');

  console.log('quote');
  const q = Nse.quoteFor('CESC');
  ok(q && q.price > 0, 'CESC has an NSE price');
  eq(q.via, 'bhavcopy', 'outside market hours the official close is the price');
  ok(q.high52 > 0 && q.low52 > 0, 'the 52-week range comes with it');
  eq(Nse.quoteFor('NOSUCHSYMBOL'), null, 'an unknown symbol invents nothing');

  console.log('apply');
  const n = Nse.applyQuotes();
  ok(n >= 2, 'holdings with an NSE symbol are priced (' + n + ')');
  const c = CACHE.quotes['CESC.NS'];
  eq(c.src, 'nse', 'the quote is marked as NSE');
  eq(c.via, 'bhavcopy', 'and says it came from the bhavcopy');
  eq(c.price, q.price, 'the price is NSE\'s close');
  eq(c.prevClose, files['data/nse/eod.json'].q.CESC[4], 'the previous close is NSE\'s own');
  // the 52-week range comes from the bhavcopy file when it has one, otherwise from NSE's own snapshot
  const eodRow = files['data/nse/eod.json'].q.CESC;
  const liveRow = files['data/nse/live.json'] && files['data/nse/live.json'].q.CESC;
  const want52 = eodRow[6] > 0 ? eodRow[6] : (liveRow ? liveRow[4] : 0);
  eq(c.high52, want52, 'the 52-week high is NSE\'s own');
  ok(c.time > 0, 'the quote carries the time of the close');
  eq(CACHE.quotes['SOMEBSE.BO'], undefined, 'a BSE-only scrip is left alone');

  // a fresher Upstox quote (newer than the bhavcopy day) must survive
  const tomorrow = Date.now() + 86400000;
  CACHE.quotes['SBIN.NS'] = { price: 999, prevClose: 998, time: tomorrow, src: 'upstox', ts: tomorrow };
  Nse.applyQuotes();
  eq(CACHE.quotes['SBIN.NS'].price, 999, 'a fresher Upstox price is never overwritten');
  eq(CACHE.quotes['SBIN.NS'].src, 'upstox', 'and keeps its source');
  ok(CACHE.quotes['SBIN.NS'].high52 > 0, 'NSE still fills the 52-week range under it');

  // the quote refresh: NSE takes the symbols it can price, Yahoo gets the rest
  let asked = null;
  window.fetchQuotesWeb = function (syms) { asked = syms; return Promise.resolve(0); };
  // (the module captured the original function when it was installed, so the wrapper still calls the first one)
  const priced = Nse.applySymbols(['CESC.NS', 'SBIN.NS', 'NOSUCH.NS', 'X.BO']);
  ok(priced.indexOf('CESC.NS') >= 0, 'CESC is priced from NSE before Yahoo is asked');
  ok(priced.indexOf('NOSUCH.NS') < 0, 'a symbol NSE cannot price is left for Yahoo');

  console.log('history');
  const ser = Nse.seriesFor('CESC');
  ok(ser && ser.daily.length > 400, 'three years of daily closes (' + (ser ? ser.daily.length : 0) + ')');
  ok(ser.weekly.length > 100 && ser.weekly.length < ser.daily.length, 'and a weekly series for the long windows');
  ok(ser.daily[0][0] < ser.daily[ser.daily.length - 1][0], 'oldest first, as the Return Window expects');
  const m = Nse.mergeHistory();
  ok(m >= 2, 'the Return Window series are filled (' + m + ')');
  ok(CACHE.ledH.d['CESC.NS'] && CACHE.ledH.d['CESC.NS'].length > 100, 'CESC has a weekly series in the cache');
  ok(CACHE.ledH.dd['CESC.NS'] && CACHE.ledH.dd['CESC.NS'].length > 60, 'and a daily one');
  eq(CACHE.ledH.d['RELIANCE.NS'], undefined, 'a symbol with no NSE history is left to Yahoo');
  ok(Nse.used(), 'the module reports that NSE history is in use');
  ok(window.ledNote({ needHist: true }).indexOf('NSE bhavcopy') >= 0, 'the window note names NSE and the date');

  console.log('chart');
  const cq = await window.chartFetch('CESC.NS', '1y', '1d');
  ok(cq && cq.series.length > 200 && cq.srcLabel === 'NSE', 'a one-year chart comes from NSE');
  await window.chartFetch('CESC.NS', '5y', '1wk').then(() => ok(false, 'the 5-year chart should still ask Yahoo'), () => ok(true, 'a period NSE does not cover still asks Yahoo'));

  console.log('fallback: NSE does not answer (own process, nothing cached)');
  const { execFileSync } = require('child_process');
  try {
    const out = execFileSync(process.execPath, [__filename, 'fallback'], { encoding: 'utf8' });
    process.stdout.write(out);
    if (out.indexOf('FAIL') >= 0) fails++;
  } catch (e) {
    process.stdout.write(String(e.stdout || ''));
    fails++;
  }

  console.log(fails ? '\n' + fails + ' checks failed' : '\nall checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1); });
