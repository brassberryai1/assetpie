/* node tests/mv635.test.js - 6.35: the app's language default, and the movers strip showing fallers.
 *
 * js/app/market/movers.js and the language helpers in js/app/core/common.js are plain scripts, so they are loaded here against a
 * small fake page: real code, fake page.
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
}

const NOW = Date.now();
const MIN = 60000;

// ---- the language helpers, loaded from the real file ---------------------------------------------------
function langApi(settings) {
  const src = rd('js/app/core/common.js');
  const start = src.indexOf('function appLang()');
  const end = src.indexOf('function mfRatingOf');
  const code = src.slice(start, end);
  const S = { settings: settings };
  const fn = new Function('S', 'saveUi', '"use strict";\n' + code + '\nreturn { appLang: appLang, bi: bi, setAppLang: setAppLang };');
  return fn(S, () => { });
}

// ---- the fake page for movers.js ------------------------------------------------------------------------
function sandbox(opts) {
  opts = opts || {};
  const store = Object.assign({}, opts.store || {});
  const doc = {
    handlers: {},
    addEventListener: function (type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); },
    getElementById: function (id) { return id === 'mvStrip' && opts.strip !== false ? { getBoundingClientRect: () => ({ width: 320, top: 100 }) } : null; },
    querySelectorAll: function () { return []; }
  };
  const win = { localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } }, innerHeight: 800 };
  const C = {
    isMarketOpen: () => true,
    yahooSymbol: (sym, ex) => sym + ((ex || 'NSE') === 'BSE' ? '.BO' : '.NS'),
    fmtNum: (v, d) => (+v).toFixed(d || 2)
  };
  const state = { holdings: opts.holdings || [] };
  const code = rd('js/app/market/movers.js');
  const fn = new Function('window', 'document', 'localStorage', 'S_', 'CACHE', 'C', 'bi', 'esc', 'render', 'openSheet', '$$', 'setTimeout', 'Upstox',
    '"use strict";\nvar S = S_;\n' + code +
    '\nreturn { mvRows: mvRows, mvTopRows: mvTopRows, moversStripHtml: moversStripHtml, mvRowHtml: mvRowHtml, mvOpenList: mvOpenList, MV: function () { return MV_WIN; } };');
  const sheets = [];
  // openSheet(title, paint) calls paint(body) with the sheet's own body element
  const openSheet = (title, paint) => { const body = { innerHTML: '' }; sheets.push({ title: title, body: body }); if (typeof paint === 'function') paint(body); };
  const api = fn(win, doc, win.localStorage, state, { quotes: opts.quotes || {} }, C,
    (en, hi) => (opts.lang === 'hi' ? hi : en), s => String(s), () => { }, openSheet, () => [], (f, ms) => setTimeout(f, 0), { hasToken: () => true });
  return { api: api, doc: doc, store: store, state: state, quotes: opts.quotes || {}, sheets: sheets };
}

const HOLD = [
  { id: 'h1', type: 'stock', symbol: 'TCS', exchange: 'NSE', isin: 'INE467B01029', name: 'TCS' },
  { id: 'h2', type: 'stock', symbol: 'ENCUBE', exchange: 'NSE', isin: 'INE302V01026', name: 'Encube' },
  { id: 'h3', type: 'stock', symbol: 'IDEA', exchange: 'NSE', isin: 'INE669E01016', name: 'Idea' }
];
// a tape with one point 5 minutes ago per stock, from the same source as the price now
function tapeOf(pairs) {
  const out = {};
  Object.keys(pairs).forEach(ys => { out[ys] = [[NOW - 5 * MIN, pairs[ys][0], 'upstox']]; });
  return { mv_px_tape_v1: JSON.stringify(out) };
}
const quote = p => ({ price: p, src: 'upstox', time: NOW, stale: false });

// ---- the language default ------------------------------------------------------------------------------
check('a state that has never chosen a language reads as English, not Hindi', function () {
  const a = langApi({});
  assert.strictEqual(a.appLang(), 'en', 'no lang at all is English');
  assert.strictEqual(a.bi('English line', 'हिंदी पंक्ति'), 'English line');
  assert.strictEqual(langApi({ lang: 'en' }).appLang(), 'en');
  assert.strictEqual(langApi({ lang: 'hi' }).appLang(), 'hi', 'an explicit choice still works');
  assert.strictEqual(langApi({ lang: 'fr' }).appLang(), 'en', 'anything else is English');
});

check('the app\u2019s default settings carry lang: \'en\'', function () {
  const core = rd('js/core.js');
  const line = core.slice(core.indexOf('settings: { theme:'), core.indexOf('settings: { theme:') + 260);
  assert.ok(/lang: 'en'/.test(line), 'the default state names the language: ' + line.slice(0, 200));
});

check('an older saved state is stored with the real choice instead of being read as Hindi', function () {
  const core = rd('js/core.js');
  assert.ok(/s\.settings\.lang = s\.settings\.lang === 'hi' \? 'hi' : 'en';/.test(core), 'migrate() writes the choice');
});

check('the Language control names what follows it, and says English is the default', function () {
  const st = rd('js/app/system/settings.js');
  const i = st.indexOf('id="appLang"');
  const block = st.slice(i, i + 1400);
  assert.ok(/English is the app(\\u2019|\u2019)s own language and the default/.test(block), 'the hint says English is the default');
  assert.ok(/movers strip/.test(block), 'and names the lines that follow the setting');
  assert.ok(/देवनागरी में लिखी जाती है/.test(block), 'the hint is bilingual');
});

check('no bi() call anywhere has its two languages swapped', function () {
  const files = [];
  (function walk(dir) {
    fs.readdirSync(dir).forEach(f => {
      const p = path.join(dir, f);
      if (fs.statSync(p).isDirectory()) { if (f !== 'lib' && f !== 'node_modules') walk(p); }
      else if (/\.js$/.test(f) && !/^lib\//.test(path.relative(root, p))) files.push(p);
    });
  })(path.join(root, 'js'));
  const bad = [];
  files.forEach(p => {
    const s = fs.readFileSync(p, 'utf8');
    const re = /\bbi\(\s*'((?:[^'\\]|\\.)*)'\s*,\s*'/g;
    let m;
    while ((m = re.exec(s))) if (/[\u0900-\u097F]/.test(m[1])) bad.push(path.relative(root, p) + ': ' + m[1].slice(0, 40));
  });
  assert.deepStrictEqual(bad, [], 'an English argument holds no Devanagari');
});

// ---- the strip shows both directions --------------------------------------------------------------------
check('a faller is shown under the biggest gainer, not hidden', function () {
  const s = sandbox({
    holdings: HOLD, store: tapeOf({ 'TCS.NS': [100], 'ENCUBE.NS': [1000], 'IDEA.NS': [12] }),
    quotes: { 'TCS.NS': quote(105), 'ENCUBE.NS': quote(960), 'IDEA.NS': quote(12.05) }
  });
  const rows = s.api.mvTopRows(5);
  assert.strictEqual(rows.length, 2, 'two rows: the biggest move and the other sign');
  assert.strictEqual(rows[0].sym, 'TCS.NS', 'the gainer is the bigger move (+5%)');
  assert.ok(rows[0].pct > 0);
  assert.strictEqual(rows[1].sym, 'ENCUBE.NS', 'the faller comes second');
  assert.ok(rows[1].pct < 0, 'and it is negative');
  const html = s.api.moversStripHtml();
  assert.strictEqual((html.match(/class="mv-row"/g) || []).length, 2, 'both rows are in the strip');
  assert.ok(/\+5\.00%/.test(html), 'the gainer is signed');
  assert.ok(/-4\.00%/.test(html), 'the faller is signed');
  assert.ok(/mv-pct down/.test(html), 'and carries the down class');
});

check('the biggest move of either sign is on top, even when it is a faller', function () {
  const s = sandbox({
    holdings: HOLD, store: tapeOf({ 'TCS.NS': [100], 'ENCUBE.NS': [1000], 'IDEA.NS': [12] }),
    quotes: { 'TCS.NS': quote(101), 'ENCUBE.NS': quote(950), 'IDEA.NS': quote(12.05) }
  });
  const rows = s.api.mvTopRows(5);
  assert.strictEqual(rows[0].sym, 'ENCUBE.NS', 'the -5% faller is the top row');
  assert.ok(rows[0].pct < 0);
  assert.strictEqual(rows[1].sym, 'TCS.NS', 'the biggest gainer follows it');
  assert.ok(rows[1].pct > 0);
});

check('one row when everything moved the same way', function () {
  const s = sandbox({
    holdings: HOLD, store: tapeOf({ 'TCS.NS': [100], 'ENCUBE.NS': [1000] }),
    quotes: { 'TCS.NS': quote(102), 'ENCUBE.NS': quote(1030) }
  });
  assert.strictEqual(s.api.mvTopRows(5).length, 1, 'no second row to invent');
  assert.strictEqual((s.api.moversStripHtml().match(/class="mv-row"/g) || []).length, 1);
});

check('a stock with no point from 5 minutes ago is still left out, faller or not', function () {
  const s = sandbox({
    holdings: HOLD, store: tapeOf({ 'TCS.NS': [100] }),
    quotes: { 'TCS.NS': quote(103), 'ENCUBE.NS': quote(900) }   // ENCUBE fell but has no old point
  });
  const rows = s.api.mvRows(5);
  assert.strictEqual(rows.length, 1, 'a gap is never bridged to show a faller');
  assert.strictEqual(rows[0].sym, 'TCS.NS');
});

check('two points from different sources are never compared', function () {
  const store = { mv_px_tape_v1: JSON.stringify({ 'ENCUBE.NS': [[NOW - 5 * MIN, 1000, 'yahoo']] }) };
  const s = sandbox({ holdings: [HOLD[1]], store: store, quotes: { 'ENCUBE.NS': quote(900) } });
  assert.strictEqual(s.api.mvRows(5).length, 0, 'an Upstox price now is not compared with a Yahoo sample');
});

check('the full list counts up and down from the list it shows', function () {
  const s = sandbox({
    holdings: HOLD, store: tapeOf({ 'TCS.NS': [100], 'ENCUBE.NS': [1000], 'IDEA.NS': [12] }),
    quotes: { 'TCS.NS': quote(103), 'ENCUBE.NS': quote(960), 'IDEA.NS': quote(11.9) }
  });
  s.api.mvOpenList();
  assert.strictEqual(s.sheets.length, 1, 'the list opens');
  const html = s.sheets[0].body.innerHTML;
  assert.ok(/1 up · 2 down/.test(html), 'the count matches the rows: ' + html.slice(0, 120));
  assert.strictEqual((html.match(/<div class="mv-row">/g) || []).length, 3, 'every row is listed');
  assert.ok(/biggest move first/.test(html), 'and the order is named');
});

check('the Hindi list counts in Devanagari, the English list in English', function () {
  const mk = lang => sandbox({
    holdings: HOLD, lang: lang, store: tapeOf({ 'TCS.NS': [100], 'ENCUBE.NS': [1000] }),
    quotes: { 'TCS.NS': quote(103), 'ENCUBE.NS': quote(960) }
  });
  const en = mk('en'); en.api.mvOpenList();
  assert.ok(/1 up · 1 down/.test(en.sheets[0].body.innerHTML));
  const hi = mk('hi'); hi.api.mvOpenList();
  assert.ok(/चढ़े · 1 गिरे/.test(hi.sheets[0].body.innerHTML), 'Hindi is Devanagari');
});

// ---- the version ----------------------------------------------------------------------------------------
check('version 6.35 everywhere, with the language fix in the notes', function () {
  const v = JSON.parse(rd('version.json'));
  assert.match(v.version, /^\d+\.\d+$/);
  assert.strictEqual(v.history[0].version, v.version);
  assert.ok(/English is now the default/.test((v.notes.concat(v.history.reduce(function (a, h) { return a.concat(h.notes || []); }, [])).join(' '))), 'the note names the fix');
  assert.ok(/faller/.test((v.notes.concat(v.history.reduce(function (a, h) { return a.concat(h.notes || []); }, [])).join(' '))), 'and the fallers');
  assert.ok(rd('js/app.js').indexOf("var APP_VERSION = '" + v.version + "'") > 0);
  assert.ok(rd('sw.js').indexOf("var VERSION = 'b2-web-v" + v.version + "'") > 0);
  assert.ok(rd('README.md').indexOf('# MarketPulse Pro (web app) v' + v.version) === 0);
  const g = rd('UPLOAD-GUIDE.txt');
  assert.ok(/^MarketPulse Pro \d+\.\d+/.test(g) && g.indexOf('marketpulse-pro') > 0 && /"version": "\d+\.\d+"/.test(g));
});

runAll().then(() => {
  console.log(bad ? ('\n' + bad + ' of ' + n + ' 6.35 checks FAILED') : ('\nall ' + n + ' 6.35 checks passed'));
  if (bad) process.exit(1);
});
