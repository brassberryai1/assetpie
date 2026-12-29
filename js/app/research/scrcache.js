/* MarketPulse Pro · the Screener's market cache (6.78)
 * One row per company: the trimmed fundamentals context the conditions read, plus when it was fetched. IndexedDB,
 * because a market scan is hundreds of companies and localStorage is far too small for that. Fails soft: with no
 * IndexedDB every read returns nothing and the scan simply does not cache.
 * window.ScrCache.all() -> Promise<{ isin: { ts, c } }>, put(isin, rec), meta(key)/setMeta(key, obj), prune(days).
 */
((() => {
  'use strict';
  const DB = 'b2_scr';
  const ST = 'ctx';
  const MT = 'meta';
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      if (typeof indexedDB === 'undefined') return rej(new Error('no IndexedDB'));
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => {
        if (!r.result.objectStoreNames.contains(ST)) r.result.createObjectStore(ST);
        if (!r.result.objectStoreNames.contains(MT)) r.result.createObjectStore(MT);
      };
      r.onsuccess = () => { res(r.result); };
      r.onerror = () => { rej(r.error || new Error('IndexedDB')); };
    }).catch(e => { dbp = null; throw e; });
    return dbp;
  }
  let mem = null;
  function all() {
    if (mem) return Promise.resolve(mem);
    return open().then(db => {
      return new Promise(function (res) {
        const out = {};
        const t = db.transaction(ST, 'readonly');
        const c = t.objectStore(ST).openCursor();
        c.onsuccess = () => { const cur = c.result; if (cur) { out[cur.key] = cur.value; cur.continue(); } };
        t.oncomplete = () => { mem = out; res(out); };
        t.onerror = () => { mem = out; res(out); };
      });
    }).catch(() => { mem = mem || {}; return mem; });
  }
  function put(isin, rec) {
    if (mem) mem[isin] = rec;
    return open().then(db => {
      return new Promise(function (res) {
        const t = db.transaction(ST, 'readwrite');
        t.objectStore(ST).put(rec, isin);
        t.oncomplete = () => { res(true); };
        t.onerror = t.onabort = () => { res(false); };
      });
    }).catch(() => false);
  }
  function meta(key) {
    return open().then(db => {
      return new Promise(function (res) {
        const t = db.transaction(MT, 'readonly');
        const g = t.objectStore(MT).get(key);
        g.onsuccess = () => { res(g.result || null); };
        t.onerror = () => { res(null); };
      });
    }).catch(() => null);
  }
  function setMeta(key, obj) {
    return open().then(db => {
      return new Promise(function (res) {
        const t = db.transaction(MT, 'readwrite');
        t.objectStore(MT).put(obj, key);
        t.oncomplete = () => { res(true); };
        t.onerror = t.onabort = () => { res(false); };
      });
    }).catch(() => false);
  }
  function prune(days) {
    const cut = Date.now() - (days || 30) * 864e5;
    return all().then(m => {
      const old = Object.keys(m).filter(k => { return !m[k] || !(m[k].ts > cut); });
      if (!old.length) return 0;
      old.forEach(k => { delete m[k]; });
      return open().then(db => {
        return new Promise(function (res) {
          const t = db.transaction(ST, 'readwrite');
          old.forEach(k => { t.objectStore(ST).delete(k); });
          t.oncomplete = () => { res(old.length); };
          t.onerror = t.onabort = () => { res(0); };
        });
      }).catch(() => 0);
    });
  }
  window.ScrCache = { all: all, put: put, meta: meta, setMeta: setMeta, prune: prune, forget: () => { mem = null; } };
}))();
