/* MarketPulse Pro - UI. 3.13: this file is the app core (version, storage, network, script loader); the screens live in
 * js/app/*.js (classic scripts sharing globals; order in index.html). Screens other than Home load on first use (js/app/lazy.js). */
'use strict';
var C = window.Core;
var $ = (s, r) => { return (r || document).querySelector(s); };
var $$ = (s, r) => { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
var UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
var STATE_KEY = 'fp_state_v1', CACHE_KEY = 'fp_cache_v1', AUTO_BACKUP_KEY = 'fp_state_v1_auto_backup';
var APP_VERSION = '7.165';
// 3.14: Home top holdings show the invested value (FD: principal); % change list, heatmap tiles and Stocks / Mutual funds rows show today's ₹ move per share / unit (LTP or NAV minus previous close)
// 3.13: faster start: js/app.js is split into js/app/*.js; Home loads first, other screens, xlsx, pdf.js, signals and PDFs load on first use (js/app/lazy.js). 3.12: Home 'sorted by % change' rows show LTP (NAV for funds) and today's ₹ gain (overall ₹ P&L in Overall mode)
// 3.11: the name and the line under it come from Settings › App name (js/appname.js); before the state loads (sign-in,
// lock screen) the last values shown on this device are read from the UI hint
var APP_NAME = 'MarketPulse Pro', APP_FAMILY = 'Portfolio tracker';
((() => { try {
  const h = JSON.parse(localStorage.getItem('fp_ui_hint') || 'null') || {};
  const n = window.AppName ? AppName.get({ appName: h.appName, appSub: h.appSub }) : null;
  if (n) { APP_NAME = n.name; APP_FAMILY = n.sub; }
} catch (e) { } }))();
var Bridge = window.AndroidBridge || null;
// Web build: no native bridge, so HTTP goes through js/net.js (CORS relays, queue, cache)
var WEB = !(Bridge && Bridge.httpGet) && !!window.WebNet;

function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function cls(n) { return n > 0 ? 'gain' : (n < 0 ? 'loss' : ''); }
function sgn(n, f) { return (n > 0 ? '+' : '') + f(n); }

// ---------------- storage ----------------
var S, CACHE;
// 7.151: saved data that cannot be read is never overwritten: save() stays off and boot() shows the recovery screen
var loadFailed = false, damagedRaw = '';
var BK_DB = 'mp_backups', BK_KEEP = 3, bkDb = null;
function bkStore(mode, fn) {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  bkDb = bkDb || new Promise((res, rej) => {
    const r = indexedDB.open(BK_DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('b', { keyPath: 'createdAt' }); };
    r.onsuccess = () => { res(r.result); }; r.onerror = () => { rej(r.error); };
  });
  return bkDb.then(db => new Promise((res, rej) => {
    const tx = db.transaction('b', mode), q = fn(tx.objectStore('b'));
    tx.oncomplete = () => { res(q && q.result); }; tx.onerror = tx.onabort = () => { rej(tx.error); };
  }));
}
function logFail(what, e) { try { ErrLog.note('storage', what + ': ' + ((e && e.message) || e)); } catch (x) { } }
// keeps the newest BK_KEEP snapshots, a second place beside localStorage
function bkPut(snapshot) {
  return bkStore('readwrite', st => {
    st.put(JSON.parse(JSON.stringify(snapshot)));
    const k = st.getAllKeys();
    k.onsuccess = () => { k.result.slice(0, -BK_KEEP).forEach(x => { st.delete(x); }); };
  }).then(() => typeof indexedDB !== 'undefined').catch(e => { logFail('backup copy', e); return false; });
}
function bkList() { return bkStore('readonly', st => st.getAll()).then(l => (l || []).reverse()).catch(() => []); }
function bkClear() { bkStore('readwrite', st => st.clear()).catch(e => { logFail('backup delete', e); }); }
function showRecovery() {
  const box = document.createElement('div');
  box.setAttribute('role', 'alertdialog');
  box.style.cssText = 'position:fixed;inset:0;z-index:99999;overflow:auto;background:#10131a;color:#fff;padding:32px 20px;font:16px/1.5 system-ui,sans-serif';
  const add = (tag, text, fn) => {
    const n = document.createElement(tag); n.textContent = text;
    if (fn) { n.style.cssText = 'display:block;width:100%;margin:12px 0;padding:14px;border:0;border-radius:12px;font:inherit;background:#e8eaf0;color:#111'; n.onclick = fn; }
    box.appendChild(n); return n;
  };
  add('h2', 'सेव किया हुआ डेटा पढ़ा नहीं जा सका');
  add('p', 'आपके डेटा पर कुछ भी दोबारा नहीं लिखा गया है। नीचे से बैकअप वापस लाएँ।');
  const restore = snap => {
    try { localStorage.setItem(STATE_KEY, JSON.stringify(snap.state)); location.reload(); }
    catch (e) { alert('Restore failed: ' + e.message); }
  };
  const seen = {};
  const offer = snap => {
    if (!snap || !snap.state || !snap.state.members || seen[snap.createdAt]) return;
    seen[snap.createdAt] = 1;
    add('button', 'बैकअप लाएँ: ' + new Date(snap.createdAt).toLocaleString('en-IN'), () => { restore(snap); });
  };
  try { offer(JSON.parse(localStorage.getItem(AUTO_BACKUP_KEY))); } catch (e) { }
  bkList().then(l => { l.forEach(offer); });
  add('button', 'खराब डेटा की फ़ाइल डाउनलोड करें', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([damagedRaw], { type: 'text/plain' })); a.download = 'marketpulse-damaged-data.txt'; a.click();
  });
  add('button', 'नए सिरे से शुरू करें (बैकअप फ़ाइल से Restore के लिए)', () => {
    if (!confirm('खाली ऐप से शुरू करें? पहले खराब डेटा की फ़ाइल डाउनलोड कर लें।')) return;
    try { localStorage.removeItem(STATE_KEY); location.reload(); } catch (e) { alert(e.message); }
  });
  const sp = document.getElementById('splash'); if (sp) sp.remove();
  document.body.appendChild(box);
  window.__mpReady = true;
}
function load() {
  let raw = null;
  try { raw = localStorage.getItem(STATE_KEY); S = JSON.parse(raw); } catch (e) { S = null; }
  if (raw && (!S || !S.members)) {
    loadFailed = true; damagedRaw = raw;
    try { localStorage.setItem(STATE_KEY + '_damaged', raw); } catch (e) { }
  }
  if (!S || !S.members) S = C.emptyState();
  if ((S.version || 1) < 2 && raw) {
    // one-time safety copy of the pre-2.0 data before migrating (persons, folder kinds, holding sources)
    try { if (!localStorage.getItem(STATE_KEY + '_pre2')) localStorage.setItem(STATE_KEY + '_pre2', raw); } catch (e) { }
  }
  if ((S.version || 1) < 3 && raw) {
    // 2.7.0: one-time untouched copy of the 2.6 data before the v3 migration (main names / sub-folders, data style)
    try { if (!localStorage.getItem(STATE_KEY + '_pre27')) localStorage.setItem(STATE_KEY + '_pre27', raw); } catch (e) { }
  }
  const preDebt = !!raw && !(S.settings && S.settings.debt2146);
  S = C.migrate(S);
  if (S.settings && S.settings.hideAmtOpen) S.settings.hideAmt = true; // 2.18.0: privacy mode on every launch
  // 2.14.6: untouched copy of the data before SGBs / bonds were moved out of stocks / Other > Gold
  if (preDebt && S.settings.debt2146 && S.settings.debt2146.ids.length) { try { if (!localStorage.getItem(STATE_KEY + '_pre2146')) localStorage.setItem(STATE_KEY + '_pre2146', raw); localStorage.setItem(STATE_KEY, JSON.stringify(S)); } catch (e) { } }
  C.setMfMap(S.mfCodeMap || {});
  // 2.19.11: stocks imported with an ISIN (or a name like 'TRENT-EQTY') as symbol get their real NSE symbol
  // from the built-in NSE list; the ISIN moves to h.isin. Yahoo had no data for 'INE....NS'.
  ((() => {
    const M = window.ISIN_NSE || {};
    let ch = 0;
    const isIsin = v => { return /^IN[A-Z0-9]{9}\d$/.test(String(v || '').trim().toUpperCase()); };
    (S.holdings || []).forEach(h => {
      if (h.type !== 'stock') return;
      const sy = String(h.symbol || '').trim().toUpperCase();
      const isin = String(h.isin || (isIsin(sy) ? sy : '')).trim().toUpperCase();
      if (!isin || !M[isin]) return;
      if (!h.isin) { h.isin = isin; ch = 1; }
      if (h.symbolManual) return;
      if (isIsin(sy) || (/[^A-Z0-9&-]|-EQTY$|-EQ$/.test(sy) && sy !== M[isin])) { h.symbol = M[isin]; h.exchange = 'NSE'; ch = 1; }
    });
    if (ch) { try { localStorage.setItem(STATE_KEY, JSON.stringify(S)); } catch (e) { } }
  }))();
  // 2.19.12: fill ISIN + BSE code from the built-in BSE / NSE lists; a stock not on NSE is priced by its BSE code
  // (Yahoo CODE.BO). Symbols like a BSE ticker or a 6-digit code are resolved too. Typed (manual) symbols are kept.
  ((() => {
    let ch = 0;
    const isIsin = v => { return /^IN[A-Z0-9]{9}\d$/.test(String(v || '').trim().toUpperCase()); };
    (S.holdings || []).forEach(h => {
      if (h.type !== 'stock') return;
      const sy = String(h.symbol || '').trim().toUpperCase();
      const info = C.listedInfo(h.isin) || C.listedInfo(h.bseCode) || C.listedInfo(sy) || C.listedInfo(h.name) || C.listedByName(h.name) || C.listedByName(sy);
      if (!info) return;
      if (!isIsin(h.isin)) { h.isin = info.isin; ch = 1; }
      if (!/^\d{6}$/.test(String(h.bseCode || '')) && info.bseCode) { h.bseCode = info.bseCode; ch = 1; }
      if (!h.bseSymbol && info.bseTicker) { h.bseSymbol = info.bseTicker; ch = 1; }
      if (h.symbolManual) return;
      const want = info.nse || info.bseTicker || info.bseCode;
      const ex = info.nse ? 'NSE' : 'BSE';
      if (want && C.yahooSymbol(sy, h.exchange) !== info.yahoo) { h.symbol = want; h.exchange = ex; ch = 1; }
    });
    if (ch) { try { localStorage.setItem(STATE_KEY, JSON.stringify(S)); } catch (e) { } }
  }))();
  // 2.8.2: FDs are grouped Person > Bank; every FD keeps a short bank name derived from its bank field
  if (window.FdGroup && FdGroup.migrateFds(S)) { try { localStorage.setItem(STATE_KEY, JSON.stringify(S)); } catch (e) { } }
  // 2.13.10: exit confirmation is shown on every exit attempt.
  S.settings.backAsk = 0;
  S.settings.backMode = 'none';
  C.setCustomBrokers(S.customBrokers || []); C.setExtraHolidays(S.settings && S.settings.extraHolidays);
  if (window.ThemeOpts) ThemeOpts.sanitize(S.settings); // 2.13.0: unknown font / pattern / style values fall back to the theme
  S.names = S.names || {}; C.setNameMap(S.names); S.isinSym = S.isinSym || {}; C.setIsinMap(S.isinSym);
  if (S.settings.breadthView === 'color') S.settings.breadthView = 'table';
  // give every portfolio its own colour (older imports reused an 8-colour palette)
  const usedC = {};
  S.members.forEach((m, i) => {
    if (!m.color || usedC[m.color]) { const free = Charts.PALETTE.filter(c => { return !usedC[c]; }); m.color = free[0] || Charts.PALETTE[i % Charts.PALETTE.length]; }
    usedC[m.color] = 1;
  });
  try { CACHE = JSON.parse(localStorage.getItem(CACHE_KEY)) || {}; } catch (e) { CACHE = {}; }
  CACHE.quotes = CACHE.quotes || {}; CACHE.navs = CACHE.navs || {}; CACHE.news = CACHE.news || {};
  cacheHydrate();
  try { localStorage.removeItem('fp_cover_p'); localStorage.removeItem('fp_cover_w'); } catch (e) { } // the cover picker is gone
  // 2.10.1: broker fund codes (Angel One 0P0001RK6R...) saved as stocks are mutual funds: checked on every open (all folders)
  mfReclassify(raw);
}
// 7.164: the book is the one thing on this device that cannot be fetched again, so it gets the room it needs
// BEFORE it is written. The order is: write, and if the device is full clear what is expendable (the copies old
// migrations left behind, the last dashboard markup, then the price cache) and write again. Nothing here ever
// removes, trims or rewrites fp_state_v1 itself, its automatic backup, or the undo copies - and a save that still
// cannot fit says so on the screen, in a bar that stays until a save goes through.
var statePutErr = null, stateSaveWarn = null;
function putState(raw) { try { localStorage.setItem(STATE_KEY, raw); return true; } catch (e) { statePutErr = e; return false; } }
function stateSaveFailed(e) {
  logFail('save', e);
  try {
    if (!stateSaveWarn) {
      const d = document.createElement('div');
      d.setAttribute('role', 'alert');
      d.id = 'stateSaveWarn';
      d.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99998;background:#b3261e;color:#fff;padding:10px 14px;font:14px/1.4 system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.35)';
      d.textContent = 'This device is full: your latest change is not saved. Free some space or save a backup, then change something again.';
      document.body.appendChild(d);
      stateSaveWarn = d;
    }
  } catch (x) { }
}
function stateSaved() { try { if (stateSaveWarn) { if (stateSaveWarn.parentNode) stateSaveWarn.parentNode.removeChild(stateSaveWarn); stateSaveWarn = null; } } catch (e) { } }
function save() {
  if (loadFailed) return;
  const raw = JSON.stringify(S);
  if (!putState(raw)) {
    freeSpace();
    if (!putState(raw)) {
      // a price is worth nothing next to the book: the cache goes, and the book is written with the room
      try { localStorage.removeItem(CACHE_KEY); cacheOffUntil = Date.now() + 10 * 60000; } catch (e) { }
      if (!putState(raw)) { stateSaveFailed(statePutErr); toast('Could not save: device storage is full'); return; }
    }
  }
  stateSaved();
  try { if (typeof snapStamp === 'function') snapStamp(Date.now()); } catch (e) { } // 7.72: when this device's book last changed
  maybeAutoBackup();
  acctChanged(); // 2.9.0: queue an encrypted upload to Google Drive
  if (typeof famChanged === 'function') famChanged(); // 7.35: family cloud (Firebase)
}
var autoBackupFailed = false, AUTO_AT_KEY = 'fp_auto_bk_at';
function autoBackupAt() { try { return +localStorage.getItem(AUTO_AT_KEY) || 0; } catch (e) { return 0; } }
function autoBackupPrefs() {
  const p = S && S.settings && S.settings.autoBackup;
  return { enabled: !p || p.enabled !== false, frequency: p && p.frequency === 'daily' ? 'daily' : 'weekly' };
}
function maybeAutoBackup() {
  if (!S || loadFailed || autoBackupFailed || !((S.holdings || []).length)) return;
  const prefs = autoBackupPrefs();
  if (!prefs.enabled) return;
  let prior = null;
  try { prior = JSON.parse(localStorage.getItem(AUTO_BACKUP_KEY) || 'null'); } catch (e) { }
  const interval = prefs.frequency === 'daily' ? 86400000 : 604800000;
  const at = autoBackupAt() || (prior && prior.createdAt);
  if (at && Date.now() - at < interval) return;
  const d = new Date();
  const snapshot = { app: 'DugarPortfolio', version: C.STATE_VERSION, appVersion: APP_VERSION, exportedAt: d.toISOString(), createdAt: d.getTime(), sections: ['portfolio', 'settings'], state: S };
  bkPut(snapshot).then(ok => {
    try {
      if (ok) { localStorage.removeItem(AUTO_BACKUP_KEY); localStorage.setItem(AUTO_AT_KEY, String(snapshot.createdAt)); }
      else localStorage.setItem(AUTO_BACKUP_KEY, JSON.stringify(snapshot));
    } catch (e2) { logFail('auto backup', e2); autoBackupFailed = true; toast('Automatic local backup failed: device storage is full'); }
  });
}
// 7.158: bulky, re-fetchable parts of the price cache live in IndexedDB; localStorage keeps the small rest
var HEAVY = ['candles', 'charts', 'news', 'hist', 'sig', 'stats', 'events', 'sh'], cacheDbP = null, cacheReady = null;
function cacheDb(mode, fn) {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('no IndexedDB'));
  cacheDbP = cacheDbP || new Promise((res, rej) => {
    const r = indexedDB.open('mp_cache', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('c'); };
    r.onsuccess = () => { res(r.result); }; r.onerror = () => { rej(r.error); };
  });
  return cacheDbP.then(db => new Promise((res, rej) => {
    const tx = db.transaction('c', mode), q = fn(tx.objectStore('c'));
    tx.oncomplete = () => { res(q && q.result); }; tx.onerror = tx.onabort = () => { rej(tx.error); };
  }));
}
function cacheHydrate() {
  cacheReady = cacheDb('readonly', st => st.get('heavy')).then(d => {
    Object.keys(d || {}).forEach(k => {
      const now = CACHE[k];
      if (now === undefined) CACHE[k] = d[k];
      else if (now && typeof now === 'object' && !Array.isArray(now)) CACHE[k] = Object.assign({}, d[k], now);
    });
    return true;
  }).catch(() => false);
}
function cacheClear() { cacheDb('readwrite', st => st.clear()).catch(() => { }); }
var cacheTimer;
function saveCache() {
  clearTimeout(cacheTimer);
  cacheTimer = setTimeout(() => {
    const heavy = {}, light = {};
    Object.keys(CACHE).forEach(k => { (HEAVY.indexOf(k) >= 0 ? heavy : light)[k] = CACHE[k]; });
    (cacheReady || Promise.resolve(false)).then(ok => {
      if (!ok) return writeCacheLocal(light);
      // 7.163: when the large store cannot be written, the bulky part is simply not kept - it is fetched again.
      // Writing it into localStorage (as before) is what pushed this site's shared 5 MB over the edge.
      return cacheDb('readwrite', st => st.put(heavy, 'heavy')).then(() => writeCacheLocal(light), () => writeCacheLocal(light));
    });
  }, 300);
}
// 7.163: the price cache has a fixed budget, and a full device recovers instead of failing on every refresh.
// The report of 24 Dec held 28 identical "fp_cache_v1 exceeded the quota" rows: the write was retried, never shrank,
// and never freed anything, so the same failure was recorded again and again while the cache quietly stopped updating.
var CACHE_BUDGET = 320000;          // characters of JSON kept for prices; the book (fp_state_v1) is never touched
var cacheOffUntil = 0, cacheFails = 0, cachePutErr = null;
// what is given up first when the cache has to get smaller: cheap to fetch again, and not a price
var CACHE_DROP = ['news', 'charts', 'hist', 'stats', 'events', 'sh', 'sig', 'candles', 'hero', 'ledH', 'avgVol', 'vol', 'msTry', 'nameMiss', 'isinMiss', 'noprice', 'lastFail'];
function bookSymbols() {
  const set = {};
  try { (S.holdings || []).forEach(h => { if (h.symbol) set[C.yahooSymbol(h.symbol, h.exchange)] = 1; }); } catch (e) { }
  return set;
}
// Shrink a copy of the cache to `budget` characters: first the blocks that are re-fetched anyway, then the oldest
// prices. A symbol the book holds is kept before one it does not, and within each group the newest price wins.
function cacheShrink(data, budget) {
  const out = {}, parts = {}, keys = Object.keys(data || {});
  let size = 0;
  keys.forEach(k => { parts[k] = JSON.stringify(data[k] === undefined ? null : data[k]); size += k.length + parts[k].length + 4; });
  keys.forEach(k => { out[k] = data[k]; });
  const drop = k => { if (parts[k] === undefined) return; size -= k.length + parts[k].length + 4; delete parts[k]; delete out[k]; };
  for (let i = 0; i < CACHE_DROP.length && size > budget; i++) drop(CACHE_DROP[i]);
  if (size <= budget || !out.quotes) return out;
  const book = bookSymbols(), q = (out.quotes = Object.assign({}, out.quotes)), lens = {};   // a copy: the live cache is never cut
  Object.keys(q).forEach(s => { lens[s] = JSON.stringify(q[s]).length; });
  const order = Object.keys(q).map(s => { return { s: s, t: (+q[s].ts || 0), b: book[s] ? 1 : 0 }; })
    .sort((a, b) => { return (a.b - b.b) || (a.t - b.t); });   // least worth keeping first
  for (let i = 0; i < order.length && size > budget; i++) {
    const s = order[i].s;
    size -= s.length + lens[s] + 4; delete q[s];
  }
  return out;
}
// 7.163: what actually fills the 5 MB this site shares between his apps is not the cache - it is whole copies of the
// book left behind by one-time migrations from 2.0 / 2.7 / 2.14.6 (written once, never read again), the raw copy of a
// load that has since been read fine, and up to 300 KB of the last dashboard's markup. None of them is the book:
// fp_state_v1 and the backups are never touched here.
function freeSpace() {
  let freed = 0;
  try {
    if (!loadFailed) {   // while a load is failing these old copies are the only thing left to fall back on
      const old = [STATE_KEY + '_pre2', STATE_KEY + '_pre27', STATE_KEY + '_pre2146', STATE_KEY + '_damaged'];
      old.forEach(k => { const v = localStorage.getItem(k); if (v === null) return; freed += v.length; localStorage.removeItem(k); });
    }
    const d = localStorage.getItem('fp_dash_html');
    if (d !== null) { freed += d.length; localStorage.removeItem('fp_dash_html'); }
  } catch (e) { }
  return freed;
}
function putCache(s) { try { localStorage.setItem(CACHE_KEY, s); return true; } catch (e) { cachePutErr = e; return false; } }
function writeCacheLocal(data) {
  if (Date.now() < cacheOffUntil) return;   // a full device is one fact, not a failure every 300 ms
  let s = '';
  try { s = JSON.stringify(data); } catch (e) { return; }
  if (s.length > CACHE_BUDGET) { data = cacheShrink(data, CACHE_BUDGET); try { s = JSON.stringify(data); } catch (e) { return; } }
  if (putCache(s)) { cacheFails = 0; return; }
  // no room: free the copies that are not the book, then keep a much smaller cache (prices still, the rest next time)
  freeSpace();
  if (putCache(s)) { cacheFails = 0; return; }
  data = cacheShrink(data, 60000);
  try { if (putCache(JSON.stringify(data))) { cacheFails = 0; return; } } catch (e) { }
  cacheFails++;
  if (cacheFails === 1) logFail('price cache', cachePutErr);   // once, not 28 times a night
  cacheOffUntil = Date.now() + 15 * 60000;
}

// ---------------- network (native bridge = no CORS) ----------------
var pending = {}, reqN = 0;
window.__nativeHttp = (id, ok, status, b64) => {
  const p = pending[id]; if (!p) return; delete pending[id];
  let text = '';
  try {
    const bin = atob(b64 || '');
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    text = new TextDecoder('utf-8').decode(bytes);
  } catch (e) { text = ''; }
  if (ok && status >= 200 && status < 300) p.res(text); else p.rej(new Error(`HTTP ${status}${(text && status ? '' : ` ${text.slice(0, 120)}`)}`));
};
// 2.17.0: fund search reads the saved AMFI scheme list (js/mflist.js) first; mfapi.in only when nothing matches
function mfSearchText(q) {
  const online = x => { return httpGet(`https://api.mfapi.in/mf/search?q=${encodeURIComponent(x)}`); };
  return window.MFLIST ? window.MFLIST.searchText(q, online) : online(q);
}
// 7.124: one behaviour for every screen that shows fetched data, so they cannot drift apart again.
// Three states and nothing else: cached (draw it and show the date it was read), never fetched (say so in one line and
// offer Refresh), failed (say it failed and keep whatever is cached, with its date). No spinner over a number, no dash,
// no silent zero. One Refresh button per screen, disabled while its fetch runs.
function cvRec(key) { try { const c = CACHE && CACHE[key]; return (c && c.ts) ? c : null; } catch (e) { return null; } }
function cvPut(key, data) { try { CACHE[key] = { ts: Date.now(), data: data }; if (typeof saveCache === 'function') saveCache(); } catch (e) { } }
function cvDay(ts) { try { return new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
// the one line that sits under a fetched block: what is on screen, when it was read, and the Refresh button
function cvLine(key, what, btnId) {
  const c = cvRec(key);
  const when = c ? ('read ' + cvDay(c.ts)) : 'not read yet';
  return '<div class="row between" style="align-items:center;gap:8px;flex-wrap:wrap"><small class="muted" data-cvnote="' + esc(key) + '">' + esc(what) + ' \u00B7 ' + esc(when) + '</small><button type="button" class="btn ghost sm" data-cvrefresh="' + esc(key) + '"' + (btnId ? ' id="' + esc(btnId) + '"' : '') + '>\u21BB Refresh</button></div>';
}
// wire every Refresh button inside root: it runs once, is disabled while it runs, and says what went wrong
function cvBind(root, key, run) {
  const b = (root || document).querySelector('[data-cvrefresh="' + key + '"]');
  if (!b) return;
  b.onclick = () => {
    if (b.disabled) return;
    b.disabled = true; b.textContent = 'Reading\u2026';
    const note = (root || document).querySelector('[data-cvnote="' + key + '"]');
    Promise.resolve().then(run).then(() => {
      b.disabled = false; b.textContent = '\u21BB Refresh';
      const c = cvRec(key); if (note && c) note.textContent = note.textContent.replace(/\u00B7.*$/, '\u00B7 read ' + cvDay(c.ts));
    }, () => {
      b.disabled = false; b.textContent = '\u21BB Try again';
      if (note) note.textContent = 'could not be read' + (cvRec(key) ? ' \u00B7 showing the copy read ' + cvDay(cvRec(key).ts) : ' \u00B7 nothing cached yet');
    });
  };
}
function httpGet(url, headers, hopts) {
  headers = Object.assign({ 'User-Agent': UA, 'Accept': 'application/json,text/plain,application/xml,*/*', 'Accept-Language': 'en-IN,en;q=0.9' }, headers || {});
  if (Bridge && Bridge.httpGet) {
    return new Promise(function (res, rej) {
      const id = `r${(++reqN)}`;
      pending[id] = { res: res, rej: rej };
      Bridge.httpGet(id, url, JSON.stringify(headers));
      setTimeout(() => { if (pending[id]) { delete pending[id]; rej(new Error('Timeout')); } }, 35000);
    });
  }
  if (WEB) return window.WebNet.get(url, { ttl: webTtl(url), pri: !!(hopts && hopts.pri) }); // 2.19.1: pri = the user is waiting on it
  return fetch(url).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); });
}
// in-memory response cache lifetimes for the web network layer
// 6.26: the intervals are exactly his four (Amit, 10 Dec 8:19am: "1 3 5 30 min option hona chaye"), default 1 minute
// while the market is open. Any stored value that is not one of them (the old normal/fast/fastest) is read as 1 minute.
var RF_CHOICES = ['1', '3', '5', '30'];
function refreshMinutes() { const v = String((typeof S !== 'undefined' && S && S.settings && S.settings.refreshSpeed) || '1'); return RF_CHOICES.indexOf(v) >= 0 ? +v : 1; }
// the installed app keeps its own 60 s cache, which is now the web default too, so phone and laptop behave the same.
// A closed market never polls: the automatic refresh only runs while the exchange is open, so this only sets market hours.
function quoteTtl() { const mins = refreshMinutes(); return C.isPollWindow() ? (WEB ? mins * 60000 : 60000) : 15 * 60000; } // 4.20: Settings > Behaviour > Refresh speed
function quoteFresh(q, force, ttl) {
  if (!q || !q.ts) return false;
  if (force) return Date.now() - q.ts < 20000;
  if (!C.isPollWindow()) {
    const end = C.lastPollEnd();
    if (end && q.ts >= end) return true;
  }
  return Date.now() - q.ts < (ttl != null ? ttl : quoteTtl());
}
function webTtl(url) {
  if (/news\.google\.com/.test(url)) return 3 * 3600000;
  if (/\/v8\/finance\/chart\/[^?]*\?range=5d&interval=5m/.test(url)) return C.isMarketOpen() ? 60000 : 10 * 60000; // 2.19.3: Home hero chart
  if (/\/v[78]\/finance\/(chart|spark)/.test(url)) return /range=1d&/.test(url) ? 60000 : 30 * 60000; // 6.26: the chart keeps its own minute whatever Refresh speed says
  if (/\/finance\/search|mfapi\.in\/mf\/search/.test(url)) return 10 * 60000;
  if (/mfapi\.in|amfiindia/.test(url)) return 30 * 60000;
  if (/screener\.in\/company\//.test(url)) return 30 * 60000;
  if (/nseindia\.com\/api\/(quote|NextApi)|getScripHeaderData/.test(url)) return 60000;
  if (/getQouteSearch/.test(url)) return 24 * 3600000;
  return 0;
}
function yahoo(path, pri, hostIdx) {
  const o = pri ? { pri: true } : null;
  const h1 = (hostIdx & 1) ? 'query2' : 'query1';
  const h2 = (hostIdx & 1) ? 'query1' : 'query2';
  return httpGet(`https://${h1}.finance.yahoo.com${path}`, null, o).catch(() => {
    return httpGet(`https://${h2}.finance.yahoo.com${path}`, null, o);
  });
}
function pool(items, n, fn) {
  let i = 0;
  const out = [];
  function next() { if (i >= items.length) return Promise.resolve(); const k = i++; return Promise.resolve(fn(items[k], k)).then(r => { out[k] = r; }, e => { out[k] = e; }).then(next); }
  const runners = [];for (let j = 0; j < Math.min(n, items.length); j++) runners.push(next());
  return Promise.all(runners).then(() => { return out; });
}

// ---------------- script loader; Downloads state (the Downloads screen itself is js/app/downloads.js since 3.13) ----------------
var dlScope = null, pdfLibP = null;
var scriptP = {}; function loadScript(src) { if (!scriptP[src]) scriptP[src] = new Promise(function (res, rej) { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { delete scriptP[src]; if (s.parentNode) s.parentNode.removeChild(s); rej(new Error(`Could not load ${src}`)); }; document.head.appendChild(s); }); return scriptP[src]; } // 3.13: each script is injected once; a failed load can be retried
