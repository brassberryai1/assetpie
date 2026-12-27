/* node tests/mv7163.test.js - 7.163: the price cache stays inside a fixed budget and a full device recovers,
 * and the public relay is asked at a rate it allows (no 429 storm). Source of the defects: the app's own error
 * report of 24 Dec 2026 (build 7.162) - 28 x "fp_cache_v1 exceeded the quota" and 12 relay 429s / aborted fetches.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const rd = rel => fs.readFileSync(path.join(root, rel), 'utf8');

let n = 0, bad = 0;
function check(name, fn) {
  n++;
  try { fn(); console.log('ok   ' + name); }
  catch (e) { bad++; console.log('FAIL ' + name + ': ' + (e.stack || e.message)); }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- a localStorage that behaves like a browser's: one 5 MB pool shared by every key ----------
function fakeStore(limit) {
  const data = {};
  let used = 0, writes = 0;
  const store = {
    getItem: k => (k in data ? data[k] : null),
    setItem: (k, v) => {
      v = String(v);
      writes++;
      const old = k in data ? data[k].length : 0;
      if (used - old + v.length > limit) { const e = new Error("Failed to execute 'setItem' on 'Storage': Setting the value of '" + k + "' exceeded the quota."); e.name = 'QuotaExceededError'; throw e; }
      used += v.length - old; data[k] = v;
    },
    removeItem: k => { if (k in data) { used -= data[k].length; delete data[k]; } },
    clear: () => { Object.keys(data).forEach(k => { delete data[k]; }); used = 0; },
    key: i => Object.keys(data)[i],
    get length() { return Object.keys(data).length; },
    _used: () => used,
    _data: data,
    _writes: () => writes
  };
  return store;
}
function loadApp(ls) {
  const sandbox = {
    console, Promise, Date, JSON, Math, setTimeout, clearTimeout, Object, Array, String, Number, isFinite, parseInt, parseFloat,
    localStorage: ls, document: { querySelector: () => null, querySelectorAll: () => [] }, navigator: { userAgent: '' },
    location: { hash: '' }, indexedDB: undefined, ErrLog: { noted: [], note: function (k, m) { this.noted.push(k + ': ' + m); } }
  };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  vm.runInNewContext(rd('js/app.js'), sandbox, { filename: 'js/app.js' });
  sandbox.C = { yahooSymbol: (s, e) => String(s).toUpperCase() + '.' + (String(e || 'NSE') === 'BSE' ? 'BO' : 'NS') };
  return sandbox;
}
function quoteCache(n) {
  const quotes = {};
  for (let i = 0; i < n; i++) quotes['S' + i + '.NS'] = { price: i + 1, prevClose: i, dayHigh: i + 2, dayLow: i - 1, open: i, volume: 10000, time: 1766000000000 + i, ts: 1766000000000 + i, src: 'yahoo', name: 'Company number ' + i };
  return { quotes: quotes, navs: {}, lastRefresh: Date.now() };
}

// ---------- 1. the cache has a budget and gives up what is cheap to fetch again ----------
check('app.js: the price cache has a fixed budget, well under one app copy of the 5 MB', function () {
  const app = rd('js/app.js');
  const m = app.match(/var CACHE_BUDGET = (\d+);/);
  assert.ok(m, 'CACHE_BUDGET declared');
  const budget = +m[1];
  assert.ok(budget > 100000 && budget <= 400000, 'budget is a few hundred KB, not megabytes: ' + budget);
  assert.ok(/var CACHE_DROP = \[[^\]]*'news'[^\]]*'charts'[^\]]*'candles'/.test(app), 'the re-fetchable blocks are listed first');
});

check('app.js: the bulky part is never written back into localStorage', function () {
  const app = rd('js/app.js');
  assert.ok(!/writeCacheLocal\(CACHE\)/.test(app), 'no full-cache write to localStorage');
  assert.ok(/then\(\(\) => writeCacheLocal\(light\), \(\) => writeCacheLocal\(light\)\)/.test(app), 'both IndexedDB outcomes write only the small part');
});

check('cacheShrink: keeps prices, drops news/charts/history, cuts the oldest symbols first', function () {
  const app = loadApp(fakeStore(5000000));
  app.S = { holdings: [{ symbol: 'OLD', exchange: 'NSE', type: 'stock' }] };
  const data = quoteCache(400);
  data.news = { a: 'x'.repeat(2000) }; data.charts = { b: 'y'.repeat(2000) }; data.hist = { c: 'z'.repeat(2000) };
  data.quotes['OLD.NS'] = { price: 9, ts: 1, prevClose: 8 };   // oldest quote of all, but the book holds it
  const out = app.cacheShrink(data, 20000);
  assert.ok(JSON.stringify(out).length <= 20000, 'fits the budget: ' + JSON.stringify(out).length);
  assert.ok(!out.news && !out.charts && !out.hist, 're-fetchable blocks gone');
  assert.ok(out.quotes && Object.keys(out.quotes).length > 0 && Object.keys(out.quotes).length < 400, 'some prices kept, not all');
  assert.ok(out.quotes['OLD.NS'], 'a symbol the book holds survives even though its price is the oldest');
  assert.ok(out.quotes['S399.NS'], 'the newest price survives');
  assert.ok(!out.quotes['S0.NS'], 'the oldest price that is not held goes first');
  assert.strictEqual(Object.keys(data.quotes).length, 401, 'the live cache itself is never cut');
});

// ---------- 2. a full device recovers instead of failing on every refresh ----------
check('writeCacheLocal: a full disk frees the copies that are not the book, then the write succeeds', function () {
  const ls = fakeStore(500000);          // ~5 MB in the browser, scaled down
  const app = loadApp(ls);
  app.S = { holdings: [{ symbol: 'TCS', exchange: 'NSE', type: 'stock' }] };
  // what really fills the origin: whole copies of the book from 2.x migrations, and the last dashboard's markup
  ls.setItem('fp_state_v1_pre2', 'p'.repeat(150000));
  ls.setItem('fp_state_v1_pre27', 'q'.repeat(150000));
  ls.setItem('fp_state_v1_pre2146', 'r'.repeat(150000));
  ls.setItem('fp_dash_html', JSON.stringify({ h: 'd'.repeat(40000), at: Date.now() }));
  ls.setItem('fp_state_v1', JSON.stringify({ version: 27, members: [], holdings: [] }));
  const before = ls._used();
  app.writeCacheLocal(quoteCache(200));
  assert.ok(ls.getItem('fp_cache_v1'), 'the cache was written');
  assert.ok(JSON.parse(ls.getItem('fp_cache_v1')).quotes['TCS.NS'] || Object.keys(JSON.parse(ls.getItem('fp_cache_v1')).quotes).length > 0, 'prices are in it');
  assert.ok(ls._used() < before, 'the device holds less than before: ' + before + ' -> ' + ls._used());
  assert.strictEqual(ls.getItem('fp_state_v1_pre2'), null, 'the 2.0 copy is gone');
  assert.strictEqual(ls.getItem('fp_dash_html'), null, 'the dashboard markup is gone');
  assert.ok(ls.getItem('fp_state_v1'), 'the book is untouched');
  assert.strictEqual(app.ErrLog.noted.length, 0, 'nothing was reported as a failure');
});

check('writeCacheLocal: when nothing fits it reports once and stops trying, instead of 28 times', function () {
  const ls = fakeStore(1000);            // nothing can fit
  const app = loadApp(ls);
  app.S = { holdings: [] };
  app.writeCacheLocal(quoteCache(50));
  const writes = ls._writes();
  assert.strictEqual(app.ErrLog.noted.length, 1, 'reported once: ' + app.ErrLog.noted.join(' | '));
  for (let i = 0; i < 27; i++) app.writeCacheLocal(quoteCache(50));   // the other 27 refreshes of the evening
  assert.strictEqual(ls._writes(), writes, 'no further attempt inside the cool-down');
  assert.strictEqual(app.ErrLog.noted.length, 1, 'still one report, not 28');
});

check('freeSpace: the old copies are kept while a load is failing', function () {
  const ls = fakeStore(5000000);
  const app = loadApp(ls);
  ls.setItem('fp_state_v1_pre2', 'p'.repeat(1000));
  app.loadFailed = true;
  app.freeSpace();
  assert.ok(ls.getItem('fp_state_v1_pre2'), 'the pre-2.0 copy stays while the book cannot be read');
});

// ---------- 3. the relay is asked at a rate it allows ----------
check('net.js: the public relay budget sits under the relay allowance (~20 a minute), not above it', function () {
  const net = rd('js/net.js');
  const m = net.match(/relay: \{ perMin: (\d+), spacing: (\d+)/);
  assert.ok(m, 'relay lane declared');
  assert.ok(+m[1] <= 18, 'per-minute budget is below the allowance: ' + m[1]);
  assert.ok(+m[2] >= 500, 'requests are spaced out: ' + m[2] + ' ms');
  assert.ok(/HOST_GAP = \{ relay: (\d+)/.test(net), 'a per-host gap exists');
});

function loadNet(fetchImpl) {
  const calls = [];
  const sandbox = {
    console, Promise, Date, JSON, Math, setTimeout, clearTimeout, Object, Array, String, Number, isFinite, parseInt, parseFloat,
    URL, TextDecoder, AbortController, DOMException,
    localStorage: fakeStore(5000000),
    fetch: (url, init) => { calls.push({ url: String(url), at: Date.now() }); return fetchImpl(url, init); }
  };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  vm.runInNewContext(rd('js/net.js'), sandbox, { filename: 'js/net.js' });
  return { net: sandbox.WebNet, calls: calls, sandbox: sandbox };
}
const jsonReply = body => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(body)) });

(async function () {
  // a 429 on one host must pause the whole route: the next request does not leave the device straight away
  {
    const t = loadNet(() => Promise.resolve({ ok: false, status: 429, text: () => Promise.resolve('too many requests') }));
    t.net.get('https://www.nseindia.com/api/quote-equity?symbol=A').catch(() => { });
    await sleep(250);
    const afterFirst = t.calls.length;
    assert.ok(afterFirst >= 1, 'the first request went out');
    t.net.get('https://api.bseindia.com/BseIndiaAPI/api/getScripHeaderData/w?scripcode=500325').catch(() => { });
    t.net.get('https://query1.finance.yahoo.com/v7/finance/spark?symbols=A.NS').catch(() => { });
    await sleep(600);
    check('net.js: after a 429 the rest of the relay route waits, it does not fire straight away', function () {
      assert.strictEqual(t.calls.length, afterFirst, 'no new request inside the pause (was ' + afterFirst + ', now ' + t.calls.length + ')');
    });
  }
  // two requests to the same host never start together
  {
    const t = loadNet(() => jsonReply({ priceInfo: { lastPrice: 1 } }));
    t.net.get('https://www.nseindia.com/api/quote-equity?symbol=A').catch(() => { });
    t.net.get('https://www.nseindia.com/api/quote-equity?symbol=B').catch(() => { });
    t.net.get('https://www.nseindia.com/api/quote-equity?symbol=C').catch(() => { });
    await sleep(400);
    check('net.js: one screen cannot fire the same host in a burst', function () {
      assert.strictEqual(t.calls.length, 1, 'only one request to that host started: ' + t.calls.length);
    });
    await sleep(2000);
    check('net.js: the queued ones still go, spaced out', function () {
      assert.ok(t.calls.length >= 2, 'the queue kept moving: ' + t.calls.length);
      const gaps = t.calls.slice(1).map((c, i) => c.at - t.calls[i].at);
      assert.ok(Math.min.apply(null, gaps) >= 700, 'starts are spaced: ' + gaps.join(', '));
    });
  }
  // our own timeout says what it is
  check('net.js: a timeout names itself in the report, not "signal is aborted without reason"', function () {
    const net = rd('js/net.js');
    assert.ok(/new DOMException\('Timeout', 'AbortError'\)/.test(net), 'the abort carries a reason');
  });
  // 429 cooling is exponential and resets
  check('net.js: 429 cooling grows and resets on a reply that comes through', function () {
    const net = rd('js/net.js');
    assert.ok(/coolFor\(lane\)/.test(net) && /Math\.min\(120000, 45000 \* Math\.pow\(2, n - 1\)\)/.test(net), '45 s, 90 s, 120 s');
    assert.ok(/coolStep\[s\.lane\] = 0;/.test(net), 'reset on success');
  });

  // ---------- 4. version ----------
  check('the 7.163 release is in the history and the three version files agree', function () {
    const v = JSON.parse(rd('version.json'));
    assert.ok(v.notes.some(x => /^7\.163:/.test(x)), 'the 7.163 release note is still in the history');
    assert.ok(/var APP_VERSION = '([0-9.]+)';/.test(rd('js/app.js')), 'APP_VERSION');
    assert.ok(new RegExp("var APP_VERSION = '" + v.version.replace(/\./g, '\\.') + "';").test(rd('js/app.js')), 'APP_VERSION matches version.json');
    assert.ok(new RegExp("var VERSION = 'b2-web-v" + v.version.replace(/\./g, '\\.') + "';").test(rd('sw.js')), 'sw VERSION matches');
  });

  console.log(bad ? `\n${bad} of ${n} checks failed` : `all passed (${n})`);
  process.exit(bad ? 1 : 0);
})();
