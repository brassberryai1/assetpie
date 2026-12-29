/* node tests/mv634.test.js - 6.35: the movers strip's window chips, and the candle warm-up on a cold open.
 *
 * js/app/market/movers.js is a plain script, so it is loaded here against a small fake window: real code, fake page.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const queue = [];
let n = 0, bad = 0;
function check(name, fn) { queue.push({ name: name, fn: fn }); }
async function runAll() {
  for (const c of queue) {
    n++;
    try { await c.fn(); console.log('ok  ' + c.name); }
    catch (e) { bad++; console.log('FAIL ' + c.name + ': ' + (e && e.message)); }
  }
  if (bad) { console.log('\n' + bad + ' check(s) failed'); process.exit(1); }
  console.log('\nall ' + n + ' 6.35 checks passed');
}

const NOW = Date.now();
const MIN = 60000;

// ---- the fake page -------------------------------------------------------------------------------------
function sandbox(opts) {
  opts = opts || {};
  const store = Object.assign({}, opts.store || {});
  const clock = { now: opts.now || NOW };
  const doc = {
    handlers: {},
    addEventListener: function (type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); },
    getElementById: function (id) { return id === 'mvStrip' && opts.strip !== false ? (opts.stripEl || { getBoundingClientRect: () => ({ width: 320, top: 100 }) }) : null; },
    querySelectorAll: function () { return []; }
  };
  const quotes = opts.quotes || {};
  const holdings = opts.holdings || [];
  const calls = [];
  const Upstox = {
    hasToken: () => opts.token !== false,
    keysFor: h => (h.isin ? ['NSE_EQ|' + h.isin] : []),
    candles: key => {
      calls.push(key);
      const r = (opts.candles && opts.candles[key]) || [];
      if (opts.failWith) { const e = new Error('nope'); e.kind = opts.failWith; return Promise.reject(e); }
      return Promise.resolve(r);
    }
  };
  const win = {
    localStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); }
    },
    innerHeight: 800,
    Upstox: Upstox
  };
  const C = {
    isMarketOpen: () => opts.market !== false,
    yahooSymbol: (sym, ex) => sym + ((ex || 'NSE') === 'BSE' ? '.BO' : '.NS'),
    fmtNum: (v, d) => (+v).toFixed(d || 2),
    fmtINR: v => '₹' + (+v).toFixed(2),
    fmtPct: v => (+v).toFixed(2) + '%'
  };
  const state = { holdings: holdings };
  const code = rd('js/app/market/movers.js');
  const fn = new Function('window', 'document', 'localStorage', 'S', 'CACHE', 'C', 'S_', 'bi', 'esc', 'render', 'openSheet', 'setTimeout', 'Upstox',
    '"use strict";\nvar S = S_;\n' + code + '\nreturn { mvRows: mvRows, mvWarmUp: mvWarmUp, mvSeedFromCandles: mvSeedFromCandles, mvThinText: mvThinText, mvEmptyText: mvEmptyText, mvWire: mvWire, MV: function () { return MV_WIN; }, tape: function () { return mvTapeLoad(); }, err: function () { return MV_WARM_ERR; }, warmed: function () { return MV_WARMED; } };');
  const realTimeout = setTimeout;
  const api = fn(win, doc, win.localStorage, state, { quotes: quotes }, C, state,
    (en, hi) => (opts.lang === 'hi' ? hi : en), s => String(s), () => { }, () => { },
    (f, ms) => realTimeout(f, 0), Upstox);
  return { api: api, doc: doc, calls: calls, store: store, state: state, quotes: quotes };
}

const HOLD = [
  { id: 'h1', type: 'stock', symbol: 'TCS', exchange: 'NSE', isin: 'INE467B01029', name: 'TCS' },
  { id: 'h2', type: 'stock', symbol: 'ENCUBE', exchange: 'NSE', isin: 'INE302V01026', name: 'Encube' }
];

// ---- the window chips ----------------------------------------------------------------------------------
check('the 5 / 10 min chips are handled on the document, so a re-render cannot leave them dead', function () {
  const s = sandbox({ holdings: HOLD, strip: false });
  assert.ok(s.doc.handlers.click && s.doc.handlers.click.length, 'a click handler is registered at load');
  const src = rd('js/app/market/movers.js');
  const wire = src.slice(src.indexOf('function mvWire()'), src.indexOf('function mvOpenList'));
  assert.ok(!/data-mvwin/.test(wire), 'mvWire no longer binds the chips');
  assert.ok(/data-mvwin/.test(src), 'the chips still carry their window');
});

check('a tap on a chip switches the window and remembers it', function () {
  const s = sandbox({ holdings: HOLD, strip: false });
  const btn = { getAttribute: () => '10' };
  const ev = { target: { closest: sel => (sel === '[data-mvwin]' ? btn : null) }, preventDefault() { }, stopPropagation() { } };
  s.doc.handlers.click[0](ev);
  assert.strictEqual(s.api.MV(), 10, 'the window is now 10 min');
  assert.strictEqual(s.store.mv_win, '10', 'and it is stored');
  const again = sandbox({ holdings: HOLD, strip: false, store: s.store });
  assert.strictEqual(again.api.MV(), 10, 'a reload keeps it');
});

check('a tap that is not on a chip does nothing', function () {
  const s = sandbox({ holdings: HOLD, strip: false });
  s.doc.handlers.click[0]({ target: { closest: () => null }, preventDefault() { }, stopPropagation() { } });
  assert.strictEqual(s.api.MV(), 5);
  assert.strictEqual(s.store.mv_win, undefined);
});

check('with both windows empty the card says both are empty and which window is showing', function () {
  const s = sandbox({ holdings: HOLD, quotes: {}, strip: false });
  const en5 = s.api.mvThinText(5), en10 = s.api.mvThinText(10);
  assert.ok(/Both windows are empty/.test(en5), en5);
  assert.ok(/Showing the 5 min window/.test(en5));
  assert.ok(/Showing the 10 min window/.test(en10));
  assert.notStrictEqual(en5, en10, 'the two windows never read the same');
  const hi = sandbox({ holdings: HOLD, quotes: {}, strip: false, lang: 'hi' });
  assert.ok(/दोनों अवधि खाली हैं/.test(hi.api.mvThinText(5)), 'Hindi is Devanagari, not Roman');
});

check('a refused or missing token is named on the card, not blamed on the phone', function () {
  const s = sandbox({ holdings: HOLD, quotes: {}, token: false });   // strip on screen, no token
  // the warm-up sets the reason when the token is missing
  return s.api.mvWarmUp().then(() => {
    assert.strictEqual(s.api.err().kind, 'token');
    const t = s.api.mvEmptyText(5);
    assert.ok(/Upstox token/.test(t) && /Settings/.test(t), t);
    assert.ok(!/this phone has no price/.test(t), 'it does not blame the phone');
  });
});

// ---- the warm-up ---------------------------------------------------------------------------------------
const q = (price, src, at) => ({ price: price, src: src || 'upstox', time: at || NOW, stale: false });

check('a cold open fills the last minutes from the exchange candles, so the strip shows a number', function () {
  const candles = { 'NSE_EQ|INE467B01029': [[NOW - 6 * MIN, 100], [NOW - 5 * MIN, 101], [NOW - 1 * MIN, 103]] };
  const s = sandbox({ holdings: [HOLD[0]], quotes: {}, candles: candles });
  s.quotes['TCS.NS'] = q(105, 'upstox', NOW);
  return s.api.mvWarmUp().then(n => {
    assert.ok(n >= 2, 'candles seeded: ' + n);
    const rows = s.api.mvRows(5);
    assert.strictEqual(rows.length, 1, 'a row exists on a cold open');
    assert.strictEqual(rows[0].from, 101, 'the price 5 minutes ago comes from the candle');
    assert.strictEqual(rows[0].pct.toFixed(2), '3.96');
    assert.deepStrictEqual(s.calls, ['NSE_EQ|INE467B01029'], 'one request for one holding');
  });
});

check('a candle at a minute this app already recorded replaces it, never both', function () {
  const s = sandbox({ holdings: [HOLD[0]], quotes: {}, strip: false });
  // the app recorded its own sample 5 minutes ago at 100.4
  const store = { mv_px_tape_v1: JSON.stringify({ 'TCS.NS': [[NOW - 5 * MIN, 100.4, 'upstox']] }) };
  const t = sandbox({ holdings: [HOLD[0]], quotes: {}, strip: false, store: store });
  const added = t.api.mvSeedFromCandles('TCS.NS', [[NOW - 5 * MIN, 101]]);
  assert.strictEqual(added, 1);
  const tape = t.api.tape()['TCS.NS'];
  assert.strictEqual(tape.length, 1, 'one point for that minute, not two');
  assert.strictEqual(tape[0][1], 101, 'the exchange candle wins');
  assert.ok(tape.every(p => p[2] === 'upstox'));
});

check('yesterday\u2019s candle is dropped: the tape never crosses the overnight break', function () {
  const s = sandbox({ holdings: [HOLD[0]], quotes: {}, strip: false });
  const yesterday = NOW - 24 * 60 * MIN;
  assert.strictEqual(s.api.mvSeedFromCandles('TCS.NS', [[yesterday, 99]]), 0);
  assert.deepStrictEqual(s.api.tape()['TCS.NS'], undefined);
});

check('a candle older than the tape keeps is dropped', function () {
  const s = sandbox({ holdings: [HOLD[0]], quotes: {}, strip: false });
  assert.strictEqual(s.api.mvSeedFromCandles('TCS.NS', [[NOW - 3 * 60 * MIN, 90]]), 0);
});

check('a candle and a Yahoo sample are never compared inside one window', function () {
  const s = sandbox({ holdings: [HOLD[0]], quotes: {}, strip: false });
  s.api.mvSeedFromCandles('TCS.NS', [[NOW - 5 * MIN, 101]]);
  s.quotes['TCS.NS'] = q(105, 'yahoo', NOW);          // the price now is a Yahoo sample
  assert.strictEqual(s.api.mvRows(5).length, 0, 'no row: the two ends are from different sources');
  s.quotes['TCS.NS'] = q(105, 'upstox', NOW);         // the price now is Upstox, like the candle
  assert.strictEqual(s.api.mvRows(5).length, 1);
});

check('a gap is not bridged: a candle 9 minutes old does not answer a 5 minute window', function () {
  const s = sandbox({ holdings: [HOLD[0]], quotes: {}, strip: false });
  s.api.mvSeedFromCandles('TCS.NS', [[NOW - 9 * MIN, 100]]);
  s.quotes['TCS.NS'] = q(105, 'upstox', NOW);
  assert.strictEqual(s.api.mvRows(5).length, 0, 'nothing within 90 s of five minutes ago');
  assert.strictEqual(s.api.mvRows(10).length, 1, 'but the 10 minute window has its point');
});

check('nothing is fetched when the strip is not on the screen, or when the market is shut', function () {
  const off = sandbox({ holdings: HOLD, strip: false });
  return off.api.mvWarmUp().then(n => {
    assert.strictEqual(n, 0); assert.strictEqual(off.calls.length, 0, 'no request off screen');
    const shut = sandbox({ holdings: HOLD, market: false });
    return shut.api.mvWarmUp();
  }).then(n2 => {
    assert.strictEqual(n2, 0); assert.strictEqual(n2, 0);
  });
});

check('only the holdings on screen are warmed, and only once per app open', function () {
  const many = [];
  for (let i = 0; i < 20; i++) many.push({ id: 'h' + i, type: 'stock', symbol: 'S' + i, exchange: 'NSE', isin: 'INE0000000' + (10 + i) });
  const s = sandbox({ holdings: many, quotes: {}, candles: {} });
  return s.api.mvWarmUp().then(() => {
    assert.strictEqual(s.calls.length, 12, 'capped at the twelve on the screen: ' + s.calls.length);
    assert.strictEqual(s.api.warmed(), true);
    return s.api.mvWarmUp();
  }).then(() => {
    assert.strictEqual(s.calls.length, 12, 'a second call in the same open fetches nothing');
  });
});

check('a rate limit or a refused token stops the warm-up instead of retrying hard', function () {
  const s = sandbox({ holdings: HOLD, quotes: {}, failWith: 'rate' });
  return s.api.mvWarmUp().then(() => {
    assert.strictEqual(s.calls.length, 1, 'one request, then it stopped: ' + s.calls.length);
    assert.strictEqual(s.api.err().kind, 'rate');
    assert.ok(/slow down/.test(s.api.mvEmptyText(5)), 'the card says why');
  });
});

check('a failed warm-up leaves the strip on the sentence it shows today', function () {
  const s = sandbox({ holdings: HOLD, quotes: {}, candles: {}, failWith: 'net' });
  return s.api.mvWarmUp().then(() => {
    assert.strictEqual(s.api.mvRows(5).length, 0);
    assert.ok(/Both windows are empty/.test(s.api.mvEmptyText(5)));
  });
});

// ---- wiring and version --------------------------------------------------------------------------------
check('the strip is wired on every render, and the candle call is one instrument per request', function () {
  const home = rd('js/app/portfolio/home.js');
  assert.ok(/if \(typeof mvWire === 'function'\) mvWire\(\);/.test(home));
  const idx = home.slice(home.indexOf('idxJob = null;'));
  assert.ok(/mvWire/.test(idx), 'the indices path still wires it as a fallback');
  const up = rd('js/app/market/upstox.js');
  assert.ok(/\/v3\/historical-candle\/intraday\/' \+ encodeURIComponent\(key\) \+ '\/minutes\/1'/.test(up), 'Intraday Candle V3, minutes/1');
  assert.ok(/candles: candles/.test(up), 'it is exported for the strip');
  assert.ok(/Authorization/.test(up), 'the token travels in the header, never in the URL');
  assert.ok(!/intraday\/[^']*token/.test(up), 'no token in a candle URL');
});

check('version 6.35 everywhere, with the warm-up in the notes', function () {
  const v = JSON.parse(rd('version.json'));
  assert.match(v.version, /^\d+\.\d+$/);
  assert.strictEqual(v.history[0].version, v.version);
  const notes = v.notes.concat(v.history.reduce(function (a, h) { return a.concat(h.notes || []); }, [])).join(' ');
  assert.ok(/movers strip/.test(notes) && /candle/.test(notes));
  assert.ok(/sixteen of the oldest flat colour-swap themes/.test(notes), 'older notes are carried forward');
  assert.ok(rd('js/app.js').indexOf("var APP_VERSION = '" + v.version + "'") > 0);
  assert.ok(rd('sw.js').indexOf("var VERSION = 'b2-web-v" + v.version + "'") > 0);
  assert.ok(rd('README.md').indexOf('# MarketPulse Pro (web app) v' + v.version) === 0);
});

runAll();
