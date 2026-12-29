/* node tests/mv633.test.js - 6.33: the full NSE / BSE list inside the app.
 *
 * The module is loaded twice: once as the browser sees it (window + localStorage + fetch + DecompressionStream)
 * and once against the real shipped file, so the tests check both the rules and the data that actually ships.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { execSync } = require('child_process');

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
  console.log('\nall ' + n + ' 6.33 checks passed');
}

// ---- a browser-shaped sandbox, so the module runs the way it does on his phone -------------------------
function sandbox(opts) {
  opts = opts || {};
  const store = Object.assign({}, opts.store || {});
  const win = {
    localStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { if (opts.quota && k === 'fp_stocklist_v1') throw new Error('QuotaExceededError'); store[k] = String(v); },
      removeItem: k => { delete store[k]; }
    },
    DecompressionStream: zlib.DecompressionStream || global.DecompressionStream,
    TextDecoder: TextDecoder,
    console: console
  };
  win.fetch = opts.fetch || (() => Promise.reject(new Error('offline')));
  const code = rd('js/stocklist.js');
  const fn = new Function('window', 'module', 'fetch', 'DecompressionStream', code + '\nreturn window.StockList;');
  const api = fn(win, { exports: {} }, win.fetch, win.DecompressionStream);
  return { api: api, store: store, win: win };
}

// a miniature instrument master: two NSE equities, one BSE-only, one bond (must be dropped), one fund unit
const MASTER_ROWS = [
  { segment: 'NSE_EQ', instrument_type: 'EQ', isin: 'INE302V01026', name: 'ENCUBE ETHICALS LIMITED', trading_symbol: 'ENCUBE', exchange_token: '767416' },
  { segment: 'BSE_EQ', instrument_type: 'B', isin: 'INE302V01026', name: 'Encube Ethicals Limited', trading_symbol: 'ENCUBE', exchange_token: '545047' },
  { segment: 'NSE_EQ', instrument_type: 'EQ', isin: 'INE467B01029', name: 'TATA CONSULTANCY SERVICES LTD.', trading_symbol: 'TCS', exchange_token: '11536' },
  { segment: 'BSE_EQ', instrument_type: 'F', isin: 'INE053F08270', name: 'IRFC-7.75%-15-4-33-PVT', trading_symbol: '775IRFC33', exchange_token: '974629' },
  { segment: 'BSE_EQ', instrument_type: 'X', isin: 'INE055E01034', name: 'REAL ECO-ENERGY LIMITED', trading_symbol: 'REALECO', exchange_token: '530053' },
  { segment: 'NSE_FO', instrument_type: 'FUT', isin: 'INE009A01021', name: 'NIFTY FUT', trading_symbol: 'NIFTY25DECFUT', exchange_token: '1' }
];
const masterGz = () => zlib.gzipSync(Buffer.from(JSON.stringify(MASTER_ROWS)));
const masterFetch = () => {
  const buf = masterGz();
  return () => Promise.resolve({
    ok: true, status: 200,
    body: new Response(buf).body
  });
};

const SHIPPED = JSON.parse(rd('data/stock-list.json'));

// a fetch that answers with the shipped file, as the app does on a first open
const fileFetch = () => () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(SHIPPED) });
// the network as the app sees it: the bundled file always answers, the master can be made to fail
function netFetch(state) {
  return url => {
    if (String(url).indexOf('upstox.com') > 0) {
      if (state.fail) return Promise.reject(new Error('offline'));
      return Promise.resolve({ ok: true, status: 200, body: new Response(masterGz()).body });
    }
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(SHIPPED) });
  };
}

check('the shipped list carries the whole exchange, with ISIN and BSE code on every row it can', function () {
  assert.ok(SHIPPED.rows.length > 5000, 'companies: ' + SHIPPED.rows.length);
  assert.strictEqual(SHIPPED.v, 1);
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(SHIPPED.asOf), 'the list says when it was built');
  assert.strictEqual(SHIPPED.src, 'upstox-instrument-master');
  const withIsin = SHIPPED.rows.filter(r => /^IN[A-Z0-9]{9}\d$/.test(r[2])).length;
  assert.strictEqual(withIsin, SHIPPED.rows.length, 'every row has a real ISIN');
  const nse = SHIPPED.rows.filter(r => r[0]).length;
  const bseOnly = SHIPPED.rows.filter(r => !r[0]).length;
  assert.ok(nse > 3000, 'NSE-listed: ' + nse);
  assert.ok(bseOnly > 2000, 'BSE-only: ' + bseOnly);
  assert.ok(SHIPPED.rows.every(r => r[1] && r[1].trim()), 'every row has a name');
});

check('a recent listing is in the shipped list, so the re-index can fill it', function () {
  const enc = SHIPPED.rows.filter(r => r[0] === 'ENCUBE')[0];
  assert.ok(enc, 'ENCUBE is in the list');
  assert.strictEqual(enc[2], 'INE302V01026', 'its ISIN');
  assert.strictEqual(enc[3], '545047', 'its BSE scrip code');
  assert.ok(/ENCUBE/i.test(enc[1]), 'its name: ' + enc[1]);
});

check('the file stays small enough to ship', function () {
  const raw = fs.statSync(path.join(root, 'data/stock-list.json')).size;
  const gz = zlib.gzipSync(fs.readFileSync(path.join(root, 'data/stock-list.json')), { level: 9 }).length;
  assert.ok(raw < 700 * 1024, 'raw bytes ' + raw);
  assert.ok(gz < 250 * 1024, 'gzipped bytes ' + gz);
});

check('search answers from the phone, best match first, with the fields a form needs', function () {
  const s = sandbox({ fetch: fileFetch() });
  return s.api.load().then(() => {
    const r = s.api.search('ENCUBE', 12);
    assert.ok(r.length, 'ENCUBE found');
    assert.strictEqual(r[0].symbol, 'ENCUBE');
    assert.strictEqual(r[0].isin, 'INE302V01026');
    assert.strictEqual(r[0].bseCode, '545047');
    assert.strictEqual(r[0].exchange, 'NSE');
    assert.strictEqual(r[0].yahoo, 'ENCUBE.NS');
    assert.strictEqual(r[0].instrumentKey, 'NSE_EQ|INE302V01026', 'the key is built from the ISIN');
    const byName = s.api.search('encube ethicals', 5);
    assert.ok(byName.length && byName[0].isin === 'INE302V01026', 'a name finds it too');
    const byIsin = s.api.search('INE302V01026', 5);
    assert.ok(byIsin.length, 'an ISIN finds it');
    const byCode = s.api.search('545047', 5);
    assert.ok(byCode.length, 'a BSE code finds it');
    assert.ok(s.api.search('TATA CONSULTANCY', 5).length, 'a long name finds it');
    assert.deepStrictEqual(s.api.search('Z', 5), [], 'one letter searches nothing');
  });
});

check('a BSE-only company is searchable and carries its BSE key', function () {
  const s = sandbox({ fetch: fileFetch() });
  return s.api.load().then(() => {
    const r = s.api.search('REALECO', 5);
    assert.ok(r.length, 'found');
    assert.strictEqual(r[0].exchange, 'BSE');
    assert.strictEqual(r[0].instrumentKey, 'BSE_EQ|INE055E01034');
    assert.ok(/\.BO$/.test(r[0].yahoo));
  });
});

check('info() answers from a symbol, an ISIN or a BSE code, and says nothing it does not know', function () {
  const s = sandbox({ fetch: fileFetch() });
  return s.api.load().then(() => {
    assert.strictEqual(s.api.info('TCS').isin, 'INE467B01029');
    assert.strictEqual(s.api.info('INE467B01029').symbol, 'TCS');
    assert.strictEqual(s.api.info('TCS.NS').symbol, 'TCS');
    assert.strictEqual(s.api.info('532540').symbol, 'TCS');
    assert.strictEqual(s.api.info('NOTACOMPANY'), null);
    assert.strictEqual(s.api.info(''), null);
  });
});

check('before the list loads, search answers nothing rather than guessing', function () {
  const s = sandbox({ fetch: () => Promise.reject(new Error('offline')) });
  assert.deepStrictEqual(s.api.search('TCS', 5), []);
  assert.strictEqual(s.api.info('TCS'), null);
  assert.strictEqual(s.api.ready(), false);
});

check('the shipped copy still answers when the network is down', function () {
  const s = sandbox({ fetch: netFetch({ fail: true }) });
  return s.api.load().then(() => s.api.refresh({}))
    .then(r => {
      assert.strictEqual(r.ok, false, 'the refresh failed');
      assert.ok(/offline/.test(r.why), r.why);
      assert.ok(s.api.search('ENCUBE', 5).length, 'and the list still answers');
    });
});

check('a refresh reads the master, keeps the equities and drops debt and derivatives', function () {
  const s = sandbox({ fetch: masterFetch() });
  return s.api.refresh({ force: true }).then(r => {
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.count, 3, 'ENCUBE (joined), TCS, REALECO: ' + r.count);
    const enc = s.api.info('ENCUBE');
    assert.strictEqual(enc.isin, 'INE302V01026');
    assert.strictEqual(enc.bseCode, '545047', 'the NSE row and the BSE row are joined by ISIN');
    assert.strictEqual(s.api.info('775IRFC33'), null, 'a bond is not in the list');
    assert.strictEqual(s.api.info('NIFTY25DECFUT'), null, 'a future is not in the list');
  });
});

check('a refreshed list is written to this device and read before the shipped copy', function () {
  const s = sandbox({ fetch: masterFetch() });
  return s.api.refresh({ force: true }).then(r => {
    assert.strictEqual(r.stored, true);
    assert.ok(s.store.fp_stocklist_v1 && s.store.fp_stocklist_ok);
    // a second sandbox, same storage, no network at all
    const again = sandbox({ fetch: () => Promise.reject(new Error('offline')), store: s.store });
    return again.api.load().then(() => {
      assert.ok(again.api.ready());
      assert.strictEqual(again.api.count(), 3);
      assert.strictEqual(again.api.status().meta.from, 'refreshed');
    });
  });
});

check('a storage that refuses the copy does not lose the refreshed list in memory', function () {
  const s = sandbox({ fetch: masterFetch(), quota: true });
  return s.api.refresh({ force: true }).then(r => {
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.stored, false, 'it says the copy could not be stored');
    assert.strictEqual(s.api.count(), 3, 'and the list is still usable');
  });
});

check('a refresh that fails keeps the list that already works, byte for byte', function () {
  const state = { fail: false };
  const s = sandbox({ fetch: netFetch(state) });
  return s.api.refresh({ force: true }).then(r => {
    assert.strictEqual(r.ok, true, 'the first refresh worked');
    const before = JSON.stringify(s.store.fp_stocklist_v1);
    state.fail = true;
    return s.api.refresh({ force: true }).then(r2 => {
      assert.strictEqual(r2.ok, false);
      assert.strictEqual(JSON.stringify(s.store.fp_stocklist_v1), before, 'the stored list is untouched');
      assert.strictEqual(s.api.count(), 3, 'and still answers');
      assert.strictEqual(r2.kept, 3, 'and the failure says what was kept');
    });
  });
});

check('the on-demand refresh waits ten minutes after a failed attempt', function () {
  const s = sandbox({ fetch: () => Promise.reject(new Error('offline')), store: {} });
  return s.api.refresh({}).then(r => {
    assert.strictEqual(r.ok, false);
    assert.ok(s.store.fp_stocklist_try, 'the attempt was recorded');
    return s.api.refresh({});
  }).then(r2 => {
    assert.strictEqual(r2.skipped, 'recent', 'a typo cannot hammer the source: ' + JSON.stringify(r2));
    assert.ok(/min ago/.test(r2.why));
    return s.api.refresh({ force: true });
  }).then(r3 => {
    assert.strictEqual(r3.ok, false, 'force still tries');
    assert.ok(!r3.skipped, 'and is not skipped');
  });
});

check('the weekly refresh runs when the list is a week old and not before', function () {
  const day = 86400000;
  const old = { fp_stocklist_ok: String(Date.now() - 8 * day) };
  const fresh = { fp_stocklist_ok: String(Date.now() - 2 * day) };
  const a = sandbox({ fetch: masterFetch(), store: Object.assign({}, old) });
  const b = sandbox({ fetch: masterFetch(), store: Object.assign({}, fresh) });
  return a.api.maybeWeekly().then(r => {
    assert.strictEqual(r.ok, true, 'eight days old: refreshed');
    return b.api.maybeWeekly();
  }).then(r2 => {
    assert.strictEqual(r2.skipped, 'fresh', 'two days old: left alone');
  });
});

check('a damaged stored copy is ignored, never fatal', function () {
  const s = sandbox({ fetch: fileFetch(), store: { fp_stocklist_v1: '{not json' } });
  return s.api.load().then(() => {
    assert.ok(s.api.ready(), 'the shipped copy loaded');
    assert.ok(s.api.search('TCS', 3).length);
  });
});

check('the module is wired where the app needs it', function () {
  assert.ok(/js\/stocklist\.js/.test(rd('index.html')), 'index.html loads it');
  assert.ok(/'js\/stocklist\.js'/.test(rd('sw.js')) && /'data\/stock-list\.json'/.test(rd('sw.js')), 'the service worker caches both');
  const boot = rd('js/app/core/boot.js');
  assert.ok(/StockList\.load\(\)/.test(boot) && /StockList\.maybeWeekly\(\)/.test(boot), 'boot loads it and asks for the weekly refresh');
  const forms = rd('js/app/portfolio/forms.js');
  assert.ok(/StockList\.ready\(\)/.test(forms) && /StockList\.refresh\(\{\}\)/.test(forms), 'a search miss refreshes the list');
  assert.ok(/C\.localStockSearch\(q, 12\)/.test(forms), 'the older bundled map still fills any gap');
  const set = rd('js/app/system/settings.js');
  assert.ok(/StockList\.info/.test(set) && /StockList\.search/.test(set), 'the re-index asks the new list first');
  const com = rd('js/app/core/common.js');
  assert.ok(/a source note never sits on top of "No results"/.test(com) && /keepEmpty/.test(com), 'a status note is shown, a source note is not');
});

check('version 6.33 everywhere, with the list in the notes', function () {
  const v = JSON.parse(rd('version.json'));
  assert.strictEqual(v.version, '6.49');
  assert.strictEqual(v.history[0].version, '6.49');
  const notes = v.notes.join(' ');
  assert.ok(/NSE and BSE share list/.test(notes));
  assert.ok(/refreshes itself once a week/.test(notes));
  assert.ok(/sixteen of the oldest flat colour-swap themes/.test(notes), 'older notes are carried forward');
  assert.ok(/stops breathing/.test(notes) && /Screener screen/.test(notes) && /movers strip/.test(notes));
  assert.ok(rd('js/app.js').indexOf("var APP_VERSION = '6.49'") > 0);
  assert.ok(rd('sw.js').indexOf("var VERSION = 'b2-web-v6.49'") > 0);
  assert.ok(rd('README.md').indexOf('# MarketPulse Pro (web app) v6.49') === 0);
  const g = rd('UPLOAD-GUIDE.txt');
  assert.ok(g.indexOf('MarketPulse Pro 6.49') === 0 && g.indexOf('marketpulse-pro') > 0 && g.indexOf('"version": "6.49"') > 0);
});

check('the build tool regenerates the same shape', function () {
  const stockPath = path.join(root, 'data/stock-list.json');
  const origStockList = fs.readFileSync(stockPath);
  fs.mkdirSync('/tmp/t', { recursive: true });
  const tmpGz = '/tmp/t/mv633-master.json.gz';
  fs.writeFileSync(tmpGz, masterGz());
  try {
    const out = execSync('node tools/build-stock-list.mjs ' + tmpGz, { cwd: root }).toString();
    const r = JSON.parse(out);
    assert.strictEqual(r.companies, 3, out);
    assert.strictEqual(r.nseListed, 2, out);
    assert.strictEqual(r.bseOnly, 1, out);
    const built = JSON.parse(fs.readFileSync(stockPath, 'utf8'));
    assert.strictEqual(built.v, 1);
    assert.strictEqual(built.src, 'upstox-instrument-master');
    const enc = built.rows.filter(row => row[0] === 'ENCUBE')[0];
    assert.ok(enc && enc[2] === 'INE302V01026' && enc[3] === '545047');
  } finally {
    fs.writeFileSync(stockPath, origStockList);
    try { fs.unlinkSync(tmpGz); } catch (e) { }
  }
});

runAll();
