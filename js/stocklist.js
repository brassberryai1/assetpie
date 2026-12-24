/* 6.33: the whole NSE and BSE equity list, inside the app.
 *
 * Where it comes from: the instrument master Upstox publishes for API users
 * (assets.upstox.com/market-quote/instruments/exchange/complete.json.gz). It is a public file, so no token is
 * used, nothing about the token touches this code, and the exchange websites are never scraped.
 *
 * What is kept per company: NSE symbol, BSE scrip code, BSE ticker, ISIN and company name. The instrument key
 * Upstox needs is derived from the ISIN (NSE_EQ|ISIN, BSE_EQ|ISIN), so it is never stored twice.
 *
 * How it is kept fresh, in the order that keeps search instant:
 *   1. a copy ships with the app (data/stock-list.json) - search answers from it with no network at all;
 *   2. a refresh re-reads that file from the app's own origin and keeps a copy on this device; every later open
 *      reads the copy on the device first;
 *   3. a refresh runs by itself once a week, and once on demand when a search finds nothing;
 *   4. a refresh that fails keeps the copy that already works - the old list is only replaced by a good one.
 *
 * 7.156: this file used to download Upstox's master itself (3.8 MB gzipped, 65 MB of text) and build the list in the
 * browser. That request never completed: a plain CORS fetch of it ends in "Failed to fetch" (an opaque no-cors
 * request to the same URL succeeds, and the server does send access-control-allow-origin: *), so the list on this
 * device stayed at the copy shipped on 10 Dec and every new listing was missing from search. The master is now
 * rebuilt into data/stock-list.json by .github/workflows/stock-list.yml, server-side, once a week, and the app only
 * ever reads its own origin. That also takes a 65 MB parse off his phone.
 */
(function (root) {
  'use strict';
  const FILE = 'data/stock-list.json';
  const LS_LIST = 'fp_stocklist_v1';
  const LS_OK = 'fp_stocklist_ok';     // when a refresh last succeeded
  const LS_TRY = 'fp_stocklist_try';   // when a refresh was last attempted
  const WEEK = 7 * 86400000;
  const GAP = 10 * 60 * 1000;          // an on-demand refresh waits this long after the last attempt

  let rows = [];          // [nseSymbol, name, isin, bseCode, bseOnlyTicker]
  let meta = null;        // { v, asOf, src, nse, bse, from: 'bundled' | 'refreshed' }
  let ready = false;
  let busy = null;

  function ls() { try { return root.localStorage; } catch (e) { return null; } }
  function num(k) { const L = ls(); if (!L) return 0; return +L.getItem(k) || 0; }

  function index(doc, from) {
    if (!doc || !doc.rows || !doc.rows.length) return false;
    rows = doc.rows;
    meta = { v: doc.v || 1, asOf: doc.asOf || '', src: doc.src || '', nse: doc.nse || 0, bse: doc.bse || 0, from: from };
    ready = true;
    return true;
  }

  // the copy this device already holds (a refresh wrote it), else the copy that shipped with the app
  function load() {
    if (ready) return Promise.resolve(api);
    if (busy) return busy;
    busy = new Promise(resolve => {
      const L = ls();
      if (L) {
        try {
          const raw = L.getItem(LS_LIST);
          if (raw && index(JSON.parse(raw), 'refreshed')) return resolve(api);
        } catch (e) { /* a damaged copy is ignored, never fatal */ }
      }
      fetch(FILE, { cache: 'no-cache' }).then(r => { return r.ok ? r.json() : null; }).then(doc => {
        index(doc, 'bundled');
        resolve(api);
      }).catch(() => { resolve(api); });
    }).then(() => { busy = null; return api; });
    return busy;
  }

  function yahooOf(r) { return r[0] ? r[0] + '.NS' : ((r[4] || r[3]) + '.BO'); }
  function out(r) {
    return {
      symbol: r[0] || r[4] || r[3], name: r[1], isin: r[2], bseCode: r[3], bseTicker: r[4] || '',
      nse: r[0] || '',
      exchange: r[0] ? 'NSE' : 'BSE', yahoo: yahooOf(r), instrumentKey: r[0] ? 'NSE_EQ|' + r[2] : 'BSE_EQ|' + r[2],
      source: 'stock-list'
    };
  }

  // the same shape C.localStockSearch returns, best matches first
  function search(q, max) {
    const Q = String(q || '').trim().toUpperCase();
    if (!ready || Q.length < 2) return [];
    const words = Q.split(/\s+/).filter(Boolean);
    const res = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const n = r[0], t = r[4], nm = r[1] || '';
      let sc = 0;
      if (n === Q || t === Q || r[3] === Q || r[2] === Q) sc = 100;
      else if ((n && n.indexOf(Q) === 0) || (t && t.indexOf(Q) === 0)) sc = 60;
      else if (nm.toUpperCase().indexOf(Q) === 0) sc = 50;
      else if (words.every(w => { return nm.toUpperCase().indexOf(w) >= 0 || (n && n.indexOf(w) >= 0); })) sc = 30;
      if (!sc) continue;
      if (n) sc += 5;
      res.push({ sc: sc, r: r });
    }
    res.sort((a, b) => { return b.sc - a.sc || (a.r[1] || '').length - (b.r[1] || '').length; });
    return res.slice(0, max || 12).map(x => { return out(x.r); });
  }

  function info(v) {
    if (!ready) return null;
    const s = String(v || '').trim().toUpperCase().replace(/\.(NS|BO)$/, '').replace(/^(NSE|BSE):/, '').replace(/-EQ$|-BE$/, '');
    if (!s) return null;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (r[2] === s || r[0] === s || r[3] === s || r[4] === s) return out(r);
    }
    return null;
  }

  function count() { return rows.length; }
  // 6.78: the whole index, for the Screener's all-NSE universe ([nseSymbol, name, isin, bseCode, bseTicker])
  function allRows() { return rows; }
  function status() { return { ready: ready, count: rows.length, meta: meta, lastOk: num(LS_OK), lastTry: num(LS_TRY) }; }

  // 7.156: read the list the workflow publishes at data/stock-list.json. Same origin, so no CORS, no 65 MB parse,
  // and the file the app already ships is the same shape.
  function readOwn(onProgress) {
    return fetch(FILE, { cache: 'no-cache' }).then(r => {
      if (!r.ok) throw new Error('list download failed: HTTP ' + r.status);
      return r.json();
    }).then(doc => {
      if (!doc || !doc.rows || !doc.rows.length) throw new Error('the list came back empty');
      if (onProgress) onProgress(doc.rows.length);
      return doc;
    });
  }

  // Refresh now, unless one just ran. A failure changes nothing: the working list stays.
  function refresh(opts) {
    opts = opts || {};
    const L = ls();
    const lastTry = num(LS_TRY);
    if (!opts.force && lastTry && Date.now() - lastTry < GAP) {
      return Promise.resolve({ ok: false, skipped: 'recent', why: 'a refresh was tried ' + Math.round((Date.now() - lastTry) / 60000) + ' min ago' });
    }
    if (L) L.setItem(LS_TRY, String(Date.now()));
    return readOwn(opts.onProgress).then(doc => {
      const raw = JSON.stringify(doc);
      let stored = false;
      if (L) { try { L.setItem(LS_LIST, raw); L.setItem(LS_OK, String(Date.now())); stored = true; } catch (e) { stored = false; } }
      index(doc, 'refreshed');
      return { ok: true, count: doc.rows.length, stored: stored };
    }).catch(e => {
      // the list that works is left exactly as it was
      return { ok: false, why: (e && e.message) || 'refresh failed', kept: ready ? rows.length : 0 };
    });
  }

  // once a week, by itself, without holding anything up
  function maybeWeekly() {
    const last = num(LS_OK);
    if (last && Date.now() - last < WEEK) return Promise.resolve({ ok: false, skipped: 'fresh' });
    return refresh({});
  }

  const api = {
    load: load, search: search, info: info, refresh: refresh, maybeWeekly: maybeWeekly,
    count: count, status: status, allRows: allRows, ready: function () { return ready; }, FILE: FILE
  };
  root.StockList = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
