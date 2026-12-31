/* MarketPulse Pro · prices: quote / NAV refresh, NSE / BSE exchange prices, API-key live prices, stock names
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// ---------------- data refresh ----------------
var refreshing = false;
function stockSymbols() {
  const set = {};
  S.holdings.forEach(h => { if (h.type === 'stock' && h.symbol) set[C.yahooSymbol(h.symbol, h.exchange)] = 1; });
  return Object.keys(set);
}
// 2.19.6: one network request per symbol at a time; screens asking for the same quote share it
var quoteInflight = {};
function fetchQuote(ys) {
  if (quoteInflight[ys]) return quoteInflight[ys];
  const p = fetchQuoteNet(ys);
  quoteInflight[ys] = p;
  const done = () => { if (quoteInflight[ys] === p) delete quoteInflight[ys]; };
  p.then(done, done);
  return p;
}
function fetchQuoteNet(ys) {
  return yahoo(`/v8/finance/chart/${encodeURIComponent(ys)}?range=1d&interval=1d`).then(t => {
    const q = C.parseYahooChart(t); delete q.series; q.ts = Date.now(); q.src = 'yahoo';
    const old = CACHE.quotes[ys];
    if (old && (old.src === 'nse' || old.src === 'bse') && old.time >= q.time) { q.price = old.price; q.time = old.time; q.src = old.src; q.exCode = old.exCode; q.via = old.via; }
    CACHE.quotes[ys] = q; gotPrice(ys); logCandle(ys); return q;
  });
}
// Web: batch quotes through Yahoo spark (20 symbols per request = Yahoo's max) to stay inside relay rate limits.
// v7 spark returns full chart meta per symbol (price, prev close, day high/low, volume, 52-week range).
// Failed batches are retried (2 more rounds); symbols still missing fall back to one chart call each.
// Symbols that could not be refreshed keep their last known price, flagged stale; never-priced ones count at cost.
var quoteProgress = null; // {done, total} while a web quote refresh runs
function applySparkQuote(s, q) {
  const old = CACHE.quotes[s] || {};
  const np = Object.assign({}, q, { ts: Date.now(), src: 'yahoo' });
  // 2.8.0: carry an older previous close over only from a quote of the same IST trading day (never from yesterday's quote)
  if (!(typeof np.prevClose === 'number' && np.prevClose > 0)) np.prevClose = (old.time && np.time && istDayKey(old.time) === istDayKey(np.time) && old.prevClose > 0) ? old.prevClose : NaN;
  if ((old.src === 'nse' || old.src === 'bse') && old.time >= (np.time || 0) && isFinite(old.price)) {
    // keep the fresher exchange price; take only the extra market data from Yahoo
    np.price = old.price; np.time = old.time; np.src = old.src; np.ts = old.ts; np.exCode = old.exCode; np.via = old.via;
    if (isFinite(old.dayHigh)) { np.dayHigh = old.dayHigh; np.dayLow = old.dayLow; }
  }
  delete np.stale; delete np.series;
  if (!isFinite(np.open) && isFinite(old.open) && old.time && np.time && istDayKey(old.time) === istDayKey(np.time)) np.open = old.open;
  CACHE.quotes[s] = np; gotPrice(s); logCandle(s);
}
function sparkBatch(b, idx) {
  const qs = `symbols=${b.map(encodeURIComponent).join(',')}&range=1d&interval=1d`;
  return yahoo(`/v7/finance/spark?${qs}`, false, idx).then(t => { return C.parseYahooSpark(t); }).catch(e => {
    // 6.52: do not waste another full timeout hitting /v8 when the relay itself is rate-limited, blocked, or timed out
    if (e && (e.status === 429 || e.status === 403 || /relay busy|Timeout/i.test(String(e.message || '')))) throw e;
    return yahoo(`/v7/finance/spark?${qs}`, false, (idx || 0) + 1).then(t => { return C.parseYahooSpark(t); });
  });
}
// 7.68: how much of the book sits behind each symbol, so the post-close catch-up asks about the biggest rows first
function valueRank(syms) {
  const m = {};
  (S.holdings || []).forEach(h => {
    if (h.type !== 'stock' || !h.symbol) return;
    const ys = C.yahooSymbol(h.symbol, h.exchange);
    m[ys] = (m[ys] || 0) + (+h.qty || 0) * (+h.lastPrice || +h.avgPrice || 0);
  });
  return m;
}
function fetchQuotesWeb(syms, onProgress) {
  const batches = [];for (let i = 0; i < syms.length; i += 20) batches.push(syms.slice(i, i + 20));
  const got = {};
  const seen = {};
  quoteProgress = { done: 0, total: syms.length, t: Date.now() };
  function tick() { quoteProgress = { done: Math.min(syms.length, Object.keys(seen).length), total: syms.length, t: quoteProgress ? quoteProgress.t : Date.now() }; if (onProgress) onProgress(quoteProgress); }
  function round(list, finalRound) {
    const failed = [];
    return pool(list, 3, (b, idx) => {
      return sparkBatch(b, idx).then(m => {
        b.forEach(s => { seen[s] = 1; if (m[s]) { applySparkQuote(s, m[s]); got[s] = 1; } });
        tick();
      }, (e) => {
        // 7.141: the reason a refresh failed is kept in words, so the screen can name the source instead of saying
        // only "latest refresh failed" while the console knows the status.
        failed.push(b);
        try {
          const st = (e && e.status) || 0;
          const why = st === 429 ? 'the price relay refused this device (429, too many requests)'
            : st === 403 ? 'the price relay refused this device (403)'
            : /timeout/i.test(String((e && e.message) || '')) ? 'the price relay did not answer in time'
            : st ? ('the price relay answered HTTP ' + st)
            : 'the price relay could not be reached';
          CACHE.lastFail = { why: why, at: Date.now(), status: st };
        } catch (x) { }
        if (finalRound) { b.forEach(s => { seen[s] = 1; }); tick(); }
      });
    }).then(() => { return failed; });
  }
  // 6.52: 1 fast pass + at most 1 retry (skip retry storm if every batch in a multi-batch run failed because the relay is busy)
  return round(batches, false).then(f => {
    if (!f.length) return [];
    if (f.length === batches.length && batches.length > 2) {
      f.forEach(b => { b.forEach(s => { seen[s] = 1; }); });
      tick();
      return f;
    }
    return round(f, true);
  }).then(() => {
    const dsy = debtSymbols();
    // 2.14.6: Yahoo has no SGB / bond quotes ("No data found"), so they get no one-by-one retry; NSE / BSE price them
    const missing = syms.filter(s => { return !got[s] && dsy.indexOf(s) < 0; });
    // 6.52: only run one-by-one chart fallback when Yahoo is actually responding (or small list), capped to 8 so refresh stays fast
    // 7.68: after the close a holding that never got a quote keeps the previous session's bhavcopy close and shows no
    // today's move at all (his MVGJL row on 15 Dec: Rs 143.83 of 14 Dec, today's close Rs 154.87 never fetched). One pass
    // per session, biggest holdings first, asks for today's close of up to 40 of them.
    const closedDay = (window.Core && Core.isMarketOpen) ? (Core.isMarketOpen() ? '' : istDayKey()) : '';
    const closedPass = !!(closedDay && CACHE.closedFill !== closedDay);
    const cap = closedPass ? 40 : 8;
    let pick = missing;
    if (closedPass) { const rank = valueRank(syms); pick = missing.slice().sort((a, b) => { return (rank[b] || 0) - (rank[a] || 0); }); }
    const singles = (Object.keys(got).length > 0 || syms.length <= 8) ? pick.slice(0, cap) : [];
    if (closedPass && singles.length) CACHE.closedFill = closedDay;
    let errs = 0;
    return pool(singles, 3, s => {
      return fetchQuote(s).then(() => { got[s] = 1; seen[s] = 1; delete CACHE.quotes[s].stale; tick(); }, () => { seen[s] = 1; errs++; tick(); });
    }).then(() => {
      let still = syms.filter(s => { return !got[s]; });
      // 2.19.8: a quote NSE / BSE gave in the last 30 minutes is fresh, even when Yahoo failed for it
      still.forEach(s => { const cq = CACHE.quotes[s]; if (cq && !((cq.src === 'nse' || cq.src === 'bse') && Date.now() - (+cq.ts || 0) < 30 * 60000)) cq.stale = true; noPrice(s, 'Yahoo gave no price (relay busy or symbol unknown)'); });
      still = still.filter(s => { return CACHE.quotes[s] && CACHE.quotes[s].stale || !CACHE.quotes[s]; });
      CACHE.quoteStatus = { t: Date.now(), total: syms.length, ok: syms.length - still.length, failed: still };
      quoteProgress = null;
      return still.length;
    });
  });
}
// 2.14.5: '/latest' has only one NAV, so funds never had a previous NAV (no day change). Ask for the last 14 days
// (startDate / endDate, IST dates) to get the previous NAV too; fall back to '/latest', keeping a cached NAV of the
// NAV day just before (<= 7 days older) as the previous NAV.
function fetchNav(code) {
  const u = `https://api.mfapi.in/mf/${encodeURIComponent(code)}`;
  const now = Date.now();
  // 7.123: a fund NAV outranks background work - it jumps the network queue ahead of the history batches, so his
  // Rs 45.66 L fund leg is never the thing that waits while a 652-stock history crawl uses up the relay
  return httpGet(u + '?startDate=' + istDayKey(now - 14 * 86400000) + '&endDate=' + istDayKey(now), null, { pri: true }).then(t => { return C.parseMfLatest(t); })
    .catch(() => {
      return httpGet(u + '/latest', null, { pri: true }).then(t => {
        const n = C.parseMfLatest(t); n.prevNav = amfiPrevNav(CACHE.navs[code], n); return n;
      });
    })
    .then(n => { n.ts = Date.now(); CACHE.navs[code] = n; rememberNav(code, n); return n; });
}
var sipUpdatePromise = null;
var sipLastCheckAt = 0;
function processMfSips(notify) {
  if (sipUpdatePromise) return sipUpdatePromise;
  if (!notify && Date.now() - sipLastCheckAt < 3600000) return Promise.resolve();
  const active = S.holdings.filter(h => { return h.type === 'mf' && h.sipActive && h.schemeCode; });
  const codes = active.map(h => { return String(h.schemeCode); }).filter((code, i, all) => { return all.indexOf(code) === i; });
  if (!codes.length) return Promise.resolve();
  sipLastCheckAt = Date.now();
  let added = 0;
  const failed = [];
  sipUpdatePromise = pool(codes, 4, code => {
    return httpGet(`https://api.mfapi.in/mf/${encodeURIComponent(code)}`, null, { pri: true }).then(text => {
      const response = JSON.parse(text);
      const history = response && response.data;
      if (!Array.isArray(history)) throw new Error('No historical NAV data returned');
      active.filter(h => { return String(h.schemeCode) === code; }).forEach(h => {
        const result = C.applyMfSipSchedule(h, history, istDayKey());
        if (result.added) added += result.added;
      });
    }).catch(error => { failed.push({ code: code, message: error.message || 'NAV lookup failed' }); });
  }).then(() => {
    sipUpdatePromise = null;
    if (added) {
      save();
      if (notify) toast(added + ' SIP installment' + (added === 1 ? '' : 's') + ' added using historical NAV');
      render(true);
    }
    failed.forEach(error => { toast(`SIP NAV update failed for scheme ${error.code}: ${error.message}`); });
  }, error => { sipUpdatePromise = null; throw error; });
  return sipUpdatePromise;
}
// 2.8.0: AMFI has no previous NAV; use the cached one only when it is the NAV of the trading day just before
// (2.14.5: within 7 days, e.g. a long weekend + holiday)
function amfiPrevNav(old, cur) {
  if (!old || !(old.nav > 0)) return NaN;
  const ko = C.navDayKey(old.date);
  const kn = C.navDayKey(cur.date);
  if (!ko || !kn) return NaN;
  if (ko === kn) return old.prevNav > 0 ? old.prevNav : NaN;
  const gap = (Date.parse(kn) - Date.parse(ko)) / 86400000;
  return gap > 0 && gap <= 7 ? old.nav : NaN;
}
// the newest NAV day that can exist: the last weekday before today (IST); AMCs publish a day's NAV that night
function navExpectedKey() {
  // 2.18.0: skips NSE / BSE holidays as well as weekends (no NAV is published for a closed day)
  return C.prevWeekdayKey(new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10));
}
function fetchAmfi(codes) {
  return httpGet('https://www.amfiindia.com/spages/NAVAll.txt').then(t => {
    const m = C.parseAmfiNav(t, codes);
    Object.keys(m).forEach(c => {
      const old = CACHE.navs[c];
      // 7.212: keep the NAV this device read on the earlier day, so a fund's previous NAV comes from the AMFI file it
      // has already read instead of one mfapi request per scheme (see fillNavPrev).
      try {
        const kd = old && C.navDayKey(old.date);
        if (kd && +old.nav > 0) { const h = CACHE.navHist || (CACHE.navHist = {}); if (!h[c] || !h[c].d || C.navDayKey(h[c].d) < kd) h[c] = { d: old.date, n: +old.nav }; }
      } catch (e) { }
      // 2.17.1: never replace a newer NAV with an older one
      if (old && C.navDayKey(old.date) && C.navDayKey(m[c].date) && C.navDayKey(m[c].date) < C.navDayKey(old.date)) { delete m[c]; return; }
      if (old && C.navDayKey(old.date) === C.navDayKey(m[c].date)) { m[c].prevNav = old.prevNav; } else m[c].prevNav = amfiPrevNav(old, m[c]);
      m[c].ts = Date.now(); CACHE.navs[c] = m[c]; rememberNav(c, m[c]);
    });
    return m;
  });
}
// ---------------- live exchange prices (NSE / BSE), Yahoo as automatic fallback ----------------
// NSE: www.nseindia.com/api/quote-equity (bot-protected; works through the user's own proxy, usually not via public relays)
// BSE: api.bseindia.com getScripHeaderData (works via r.jina.ai with a bseindia.com Referer); code lookup cached forever.
// Through the shared public relay only the biggest holdings get an exchange quote per refresh (relay rate limit);
// with an own proxy every stock does. Anything that fails keeps the Yahoo price (~15 min delayed).
var EX = { nseFail: 0, nseDownUntil: 0, nseErr: '', bseErr: '', lastRun: 0, ok: { nse: 0, bse: 0 }, running: false };
function exSym(h) { return C.cleanSymbol(h.symbol || ''); }
function isBseScrip(h) { return (h.exchange || 'NSE') === 'BSE' || /^\d{6}$/.test(exSym(h)); }
// NSE: the new site API (getSymbolData) first, the classic quote-equity API second (the latter is Akamai-blocked on public relays)
function nseQuote(h) {
  const sym = encodeURIComponent(exSym(h));
  const ser = C.isSgb(h) ? 'GB' : (h.nseSeries || 'EQ');
  return httpGet(`https://www.nseindia.com/api/NextApi/apiClient/GetQuoteApi?functionName=getSymbolData&marketType=N&series=${ser}&symbol=${sym}`).then(t => { return C.parseNseQuote(t); })
    .catch(() => { return httpGet(`https://www.nseindia.com/api/quote-equity?symbol=${sym}`).then(t => { return C.parseNseQuote(t); }); });
}
// 2.19.12: the four codes of a stock: NSE symbol (Yahoo .NS), BSE code (number), BSE symbol (Yahoo .BO), ISIN
function stockCodes(h) {
  const i = C.listedInfo(h.isin) || C.listedInfo(h.bseCode) || C.listedInfo(h.symbol) || C.listedInfo(h.name) || C.listedByName(h.name) || C.listedByName(h.symbol) || {};
  const sy = C.cleanSymbol(h.symbol || '');
  const nse = i.nse || ((h.exchange || 'NSE') !== 'BSE' && sy && !/^\d{6}$/.test(sy) && !/^IN[A-Z0-9]{10}$/.test(sy) ? sy : '');
  const bt = h.bseSymbol || i.bseTicker || ((h.exchange === 'BSE' && sy && !/^\d{6}$/.test(sy)) ? sy : '');
  return { nse: nse, yNs: nse ? nse + '.NS' : '', bseCode: h.bseCode || i.bseCode || '', bseSym: bt, yBo: bt ? bt + '.BO' : '', isin: h.isin || i.isin || '' };
}
function stockCodesHtml(h, inline) {
  const c = stockCodes(h);
  const cell = (k, v) => { return `<div><div class="muted small">${k}</div><b>${esc(v || '—')}</b></div>`; };
  return `<div class="${(inline ? '' : 'card')}" style="${(inline ? 'margin:8px 0;padding-top:8px;border-top:1px solid var(--line, rgba(128,128,128,.25))' : '')}"><div class="muted small" style="margin-bottom:6px">Codes</div><div class="grid2">${cell('NSE symbol', c.nse)}${cell('Yahoo NSE', c.yNs)}${cell('BSE code', c.bseCode)}${cell('BSE symbol', c.bseSym)}${cell('Yahoo BSE', c.yBo)}${cell('ISIN', c.isin)}</div></div>`;
}
function bseCode(h) {
  CACHE.bse = CACHE.bse || {};
  const key = exSym(h);
  if (/^\d{6}$/.test(C.cleanSymbol(h.bseCode || ''))) return Promise.resolve(C.cleanSymbol(h.bseCode));
  if (/^\d{6}$/.test(key)) return Promise.resolve(key);
  if (CACHE.bse[key]) return Promise.resolve(CACHE.bse[key]);
  const q = h.isin || key;
  return httpGet(`https://api.bseindia.com/Msource/1D/getQouteSearch.aspx?Type=EQ&text=${encodeURIComponent(q)}&flag=site`).then(t => {
    const code = C.parseBseSearch(t, key, h.isin);
    if (!code) throw new Error(`BSE code not found for ${key}`);
    CACHE.bse[key] = code; saveCache(); return code;
  });
}
// 2.15.0: fill missing ISIN and BSE scrip code of every stock from BSE's search (one lookup gives both).
// A valid ISIN / code already saved is kept; only empty or malformed ones are filled. Found codes are cached.
var CODEFILL = { running: false, lastAuto: 0 };
function lookupCodes(h) {
  CACHE.codes = CACHE.codes || {};
  const key = exSym(h);
  const okIsin = /^IN[A-Z0-9]{10}$/.test(String(h.isin || '').toUpperCase());
  const ck = okIsin ? String(h.isin).toUpperCase() : key;
  if (CACHE.codes[ck]) return Promise.resolve(CACHE.codes[ck]);
  const tries = [okIsin ? h.isin : null, /^\d{6}$/.test(key) ? key : null, key, h.name].filter((q, i, a) => { return q && a.indexOf(q) === i; });
  function next(i) {
    if (i >= tries.length) return Promise.reject(new Error('not found'));
    return httpGet(`https://api.bseindia.com/Msource/1D/getQouteSearch.aspx?Type=EQ&text=${encodeURIComponent(tries[i])}&flag=site`).then(t => {
      let o = C.parseBseSearchFull(t, key, okIsin ? String(h.isin).toUpperCase() : '');
      if (!o && /^\d{6}$/.test(key)) { const all = C.parseBseSearchFull(t, '', ''); if (all && all.code === key) o = all; }
      if (!o) return next(i + 1);
      CACHE.codes[ck] = o; return o;
    }, () => { return next(i + 1); });
  }
  return next(0);
}
function fillCodes(opts) {
  opts = opts || {};
  if (CODEFILL.running) return Promise.resolve(null);
  const todo = S.holdings.filter(C.needsCodes);
  if (!todo.length) { if (opts.manual) toast('All stocks already have ISIN and BSE code'); return Promise.resolve({ filled: 0, missing: 0 }); }
  CODEFILL.running = true;
  var filled = 0, missing = [];
  if (opts.manual) toast(`Looking up ISIN / BSE codes for ${todo.length} stocks…`);
  return pool(todo, 2, h => {
    return lookupCodes(h).then(o => {
      let ch = false;
      if (!/^IN[A-Z0-9]{10}$/.test(String(h.isin || '').toUpperCase()) && o.isin) { h.isin = o.isin; ch = true; }
      if (!/^\d{6}$/.test(String(h.bseCode || '').trim()) && o.code) { h.bseCode = o.code; ch = true; }
      if (ch) filled++;
      if (C.needsCodes(h)) missing.push(h);
    }, () => { missing.push(h); });
  }).then(() => {
    CODEFILL.running = false; saveCache();
    if (filled) { save(); render(true); }
    if (opts.manual) toast(filled + ' stocks updated' + (missing.length ? ` · ${missing.length} not found online (delisted / suspended?)` : ''));
    return { filled: filled, missing: missing.length };
  });
}
function bseQuote(h) {
  return bseCode(h).then(code => {
    return httpGet(`https://api.bseindia.com/BseIndiaAPI/api/getScripHeaderData/w?Debtflag=&scripcode=${code}&seriesid=`).then(t => {
      const q = C.parseBseHeader(t); q.exCode = code; return q;
    });
  });
}
function nseAvailable() { return Date.now() > EX.nseDownUntil; }
// NSE first for NSE stocks, BSE for BSE scrips (and as the second try for dual-listed NSE stocks)
function exchangeQuote(h) {
  if (!isBseScrip(h) && nseAvailable()) {
    return nseQuote(h).then(q => { EX.nseFail = 0; EX.nseErr = ''; return q; }, e => {
      EX.nseFail++; EX.nseErr = e.message;
      if (EX.nseFail >= 2) EX.nseDownUntil = Date.now() + 30 * 60000; // stop hammering a blocked route
      return bseQuote(h);
    });
  }
  return bseQuote(h);
}
function applyExchangeQuote(ys, q) {
  const old = CACHE.quotes[ys] || {};
  const nq = Object.assign({}, old, { price: q.price, time: q.time, src: q.src, ts: Date.now(), exCode: q.exCode || old.exCode, via: q.via || '' });
  if (typeof q.prevClose === 'number' && q.prevClose > 0) nq.prevClose = q.prevClose;
  else if (!(old.time && q.time && istDayKey(old.time) === istDayKey(q.time))) nq.prevClose = NaN; // 2.8.0: no stale previous close
  if (isFinite(q.dayHigh)) { nq.dayHigh = q.dayHigh; nq.dayLow = q.dayLow; }
  if (isFinite(q.open) && q.open > 0) nq.open = q.open; else if (!(old.time && q.time && istDayKey(old.time) === istDayKey(q.time))) nq.open = NaN;
  if (isFinite(q.volume) && q.volume > 0) nq.volume = q.volume;
  // 7.149: the range only widens - a high never replaces a higher one already on the row, a low never replaces a lower one
  if (isFinite(q.high52) && q.high52 > 0) { nq.high52 = (isFinite(old.high52) && old.high52 > q.high52) ? old.high52 : q.high52; nq.low52 = (isFinite(q.low52) && q.low52 > 0) ? ((isFinite(old.low52) && old.low52 > 0 && old.low52 < q.low52) ? old.low52 : q.low52) : old.low52; }
  if (!nq.name && q.name) nq.name = q.name;
  if (q.isin) nq.isin = q.isin;
  delete nq.stale;
  CACHE.quotes[ys] = nq; gotPrice(ys); logCandle(ys);
}
// 2.19.1: keep each day's real candle (open / high / low / close / volume) from exchange quotes for the scans: { ys: { day: [o,h,l,c,v] } }; 2.19.6: last 60 days
var CANDLE_DAYS = 60;
function logCandle(ys) {
  const q = CACHE.quotes[ys];
  if (!q || !(q.price > 0) || !q.time) return;
  const d = istDayKey(q.time);
  const wd = new Date(Date.parse(d + 'T00:00:00Z')).getUTCDay();
  if (wd === 0 || wd === 6 || (window.Holidays && Holidays.isHoliday(d))) return;
  const L = (CACHE.candles = CACHE.candles || {})[ys] || (CACHE.candles[ys] = {});
  const old = L[d] || [];
  const pos = v => { return isFinite(v) && v > 0 ? +v : null; };
  // a close-only quote keeps the open / high / low / volume already saved for that day
  L[d] = [pos(q.open) || old[0] || null, pos(q.dayHigh) || old[1] || null, pos(q.dayLow) || old[2] || null, +q.price, pos(q.volume) || old[4] || null];
  const ks = Object.keys(L).sort();while (ks.length > CANDLE_DAYS) delete L[ks.shift()];
}
function exchangeBudget() {
  if (!WEB) return 300;
  return window.WebNet.getConfig().custom ? 200 : 10;
}
// stocks whose exchange quote is due, biggest value first
function exchangeDue(force) {
  if (!S.settings.liveExchange) return [];
  const ttl = force ? 30000 : quoteTtl();
  const seen = {};
  const list = [];
  C.summarize(S, ctx(), {}).rows.forEach(r => {
    if (!(r.type === 'stock' || ((r.cls === 'sgb' || r.cls === 'bond') && !r.m.legacy && !r.m.matured)) || !r.h.symbol) return;
    const ys = C.yahooSymbol(r.h.symbol, r.h.exchange);
    if (seen[ys]) { seen[ys].v += Math.abs(r.m.marketValue || 0); return; }
    seen[ys] = { ys: ys, h: r.h, v: Math.abs(r.m.marketValue || 0) }; list.push(seen[ys]);
  });
  return list.filter(x => {
    const q = CACHE.quotes[x.ys];
    return !q || !(q.src === 'nse' || q.src === 'bse') || Date.now() - (q.ts || 0) > ttl;
  }).sort((a, b) => { return b.v - a.v; }).slice(0, exchangeBudget());
}
function refreshExchange(force) {
  const due = exchangeDue(force);
  if (!due.length || EX.running) return Promise.resolve(0);
  EX.running = true; EX.ok = { nse: 0, bse: 0 };
  return pool(due, 2, x => {
    return exchangeQuote(x.h).then(q => { applyExchangeQuote(x.ys, q); EX.ok[q.src]++; }, e => { EX.bseErr = e.message; });
  }).then(() => { EX.running = false; EX.lastRun = Date.now(); saveCache(); return EX.ok.nse + EX.ok.bse; });
}
// ---------------- 2.6: live prices with the user's own API keys (Breeze / NSE relay / BSE / custom) ----------------
// Keys are read from the encrypted vault (only while it is unlocked). Keys are tried in list order; a stock that
// one key could not price is offered to the next key that covers its person, then to the public NSE/BSE/Yahoo
// routes as before. One quote per symbol serves every person / folder holding it (the whole family shares keys).
var LIVE = { running: false, lastRun: 0, ok: 0, fail: 0, byKey: {} };
function liveKeys() {
  if (!window.Secure || !window.LiveData || !Secure.vault.isUnlocked()) return [];
  try { return Secure.vault.get().keys.filter(LiveData.usable); } catch (e) { return []; }
}
function liveDue(force) {
  const keys = liveKeys();if (!keys.length) return [];
  const ttl = force ? 30000 : quoteTtl();
  const seen = {};
  const list = [];
  S.holdings.forEach(h => {
    if (h.type !== 'stock' || !h.symbol) return;
    const ys = C.yahooSymbol(h.symbol, h.exchange);
    const p = personOf(h.memberId);
    const pid = p ? p.id : '';
    if (seen[ys]) { if (seen[ys].pids.indexOf(pid) < 0) seen[ys].pids.push(pid); return; }
    seen[ys] = { ys: ys, h: h, pids: [pid], symbol: exSym(h), exchange: isBseScrip(h) ? 'BSE' : 'NSE', isin: h.isin || '' };list.push(seen[ys]);
  });
  return list.filter(x => { const q = CACHE.quotes[x.ys]; return !q || !q.via || Date.now() - (q.ts || 0) > ttl; }).slice(0, 300);
}
function refreshLive(force) {
  const keys = liveKeys();
  let todo = liveDue(force);
  if (!keys.length || !todo.length || LIVE.running) return Promise.resolve(0);
  LIVE.running = true;LIVE.ok = 0;LIVE.fail = 0;
  const ctxL = { bseCode: it => { return bseCode(it.h); } };
  const saves = {};
  const chain = keys.reduce((p, k) => {
    return p.then(() => {
      const mine = todo.filter(it => { return it.pids.some(pid => { return LiveData.covers(k, pid); }) && LiveData.supports(k, it); });
      if (!mine.length) return;
      return LiveData.quotes(k, mine, ctxL).then(r => {
        let ok = 0;
        const errs = [];
        Object.keys(r.quotes).forEach(ys => { applyExchangeQuote(ys, r.quotes[ys]); ok++; });
        Object.keys(r.errors).forEach(ys => { errs.push(ys.replace(/\.(NS|BO)$/, '') + ': ' + r.errors[ys]); });
        todo = todo.filter(it => { return !r.quotes[it.ys]; });
        LIVE.ok += ok;LIVE.byKey[k.id] = { t: Date.now(), ok: ok, fail: errs.length, err: errs.slice(0, 3).join(' · ') };
        if (Object.keys(r.updates).length) saves[k.id] = r.updates;
      });
    });
  }, Promise.resolve());
  return chain.then(() => {
    LIVE.fail = todo.length;
    const ids = Object.keys(saves);
    if (ids.length && Secure.vault.isUnlocked()) {
      const d = Secure.vault.get();
      d.keys.forEach(k => { if (saves[k.id]) Object.assign(k, saves[k.id]); });
      return Secure.vault.put(d).catch(() => { });
    }
  }).then(() => { LIVE.running = false; LIVE.lastRun = Date.now(); saveCache(); return LIVE.ok; }, e => { LIVE.running = false; throw e; });
}
function refreshDashboardPriceStatus() {
  const hs = $('.hero-status');
  if (hs && tab === 'dashboard') {
    hs.innerHTML = priceStatusHtml(C.summarize(S, ctx(), scopeOpts()));
    $$('[data-act="unpriced"]', hs).forEach(n => { n.onclick = showUnpriced; });
  }
}
// "NSE live · 3:41 PM" / "BSE · 27 Nov, 4:00 PM" / "Yahoo ~15m · 3:26 PM"
function clockIST(ms) {
  if (!ms) return '—';
  const d = new Date(ms);
  const sameDay = istDayKey(ms) === istDayKey(Date.now());
  const o = { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' };
  if (!sameDay) { o.day = 'numeric'; o.month = 'short'; }
  return d.toLocaleString('en-IN', o).replace(/\b(am|pm)\b/, x => { return x.toUpperCase(); });
}
var VIA_LABEL = { breeze: 'Breeze', custom: 'API', relay: 'relay', direct: '' };
function srcName(q) { if (!q) return ''; const n = q.src === 'upstox' ? ('Upstox' + (q.seg ? ' ' + q.seg : '')) : (q.src === 'nse' ? 'NSE' : (q.src === 'bse' ? 'BSE' : 'Yahoo')); const v = (q.src === 'nse' || q.src === 'bse') && q.via && VIA_LABEL[q.via] ? ` (${VIA_LABEL[q.via]})` : ''; return n + v; }
function srcLabel(q) {
  if (!q || !isFinite(q.price)) return '';
  const ex = q.src === 'nse' || q.src === 'bse';
  const fresh = ex && C.isMarketOpen() && Date.now() - (q.time || 0) < 20 * 60000;
  if (q.src === 'upstox') return srcName(q) + ' · ' + clockIST(q.time) + (q.stale ? ' · ' + bi('not today', 'आज का नहीं') : '');
  return srcName(q) + (ex ? (fresh ? ' live' : '') : ' ~15m') + ' · ' + clockIST(q.time) + (q.stale ? ' · old' : '');
}
function srcTag(q) { const l = srcLabel(q); return l ? `<span class="src src-${esc(q.src || 'yahoo')}">${esc(l)}</span>` : ''; }
// ---------------- 6.19: where prices come from ----------------
// ONE place to change the order: the first source that can price a stock wins, the next one takes the rest.
//   'upstox' = the read-only Upstox Analytics Token (exchange snapshots, keyed by ISIN; js/app/upstox.js)
//   'yahoo'  = the public Yahoo route through the relay (the only source before 6.19)
var PRICE_SOURCE_ORDER = ['upstox', 'yahoo'];
function priceSourceOrder() {
  const s = (S && S.settings && S.settings.priceSource) || 'auto';
  if (s === 'yahoo') return ['yahoo'];
  if (s === 'upstox') return ['upstox'];
  return PRICE_SOURCE_ORDER.slice();
}
function sourceWanted(k) { return priceSourceOrder().indexOf(k) >= 0; }
function upstoxWanted() { return sourceWanted('upstox') && !!(window.Upstox && Upstox.ready()); }
// ---------------- 6.28: the indices, from the same Upstox feed as the holdings ----------------
// ONE place to change a key. Every key here was read out of Upstox's own published instrument master
// (assets.upstox.com/market-quote/instruments/exchange/complete.json.gz), not guessed from a stock key.
// SENSEX is BSE_INDEX|SENSEX, the BSE index itself - BSE_INDEX|SNSX60 is "BSE SENSEX SIXTY", a different index.
// An index with no key here keeps the old Yahoo route and says so on screen.
var UPX_IDX = {
  '^NSEI': 'NSE_INDEX|Nifty 50',
  '^BSESN': 'BSE_INDEX|SENSEX',
  '^NSEBANK': 'NSE_INDEX|Nifty Bank',
  '^CNXIT': 'NSE_INDEX|Nifty IT',
  '^CNX100': 'NSE_INDEX|Nifty 100',
  '^NSEMDCP50': 'NSE_INDEX|NIFTY MIDCAP 50',
  'NIFTY_MIDCAP_100.NS': 'NSE_INDEX|NIFTY MIDCAP 100',
  '^INDIAVIX': 'NSE_INDEX|India VIX'
};
var UPX_IDX_LAST = { at: 0, ok: {}, miss: {} };
function upxIndexSeg(sym) { const k = String(UPX_IDX[sym] || ''); return k.indexOf('BSE_') === 0 ? 'BSE' : 'NSE'; }
// Ask Upstox for every mapped index in one call and write the answer into the three places the app reads
// (the Home index strip, the ticker, the hero cube), so all of them show one price for one index.
function upxIndexSync(force) {
  if (!upstoxWanted() || !window.Upstox || !Upstox.quotes) return Promise.resolve({});
  const ttl = force ? 0 : quoteTtl();
  if (!force && UPX_IDX_LAST.at && Date.now() - UPX_IDX_LAST.at < ttl) return Promise.resolve({});
  const syms = Object.keys(UPX_IDX);
  if (!syms.length) return Promise.resolve({});
  const list = syms.map(sym => { return { ys: sym, key: UPX_IDX[sym] }; });
  return Upstox.quotes(list).then(r => {
    const qs = (r && r.quotes) || {};
    const out = {}; const ok = {}; const miss = {};
    syms.forEach(sym => {
      const q = qs[sym];
      if (!q || !isFinite(q.price)) { miss[sym] = 1; return; }
      const prev = (isFinite(q.prevClose) && q.prevClose > 0) ? +q.prevClose : NaN;
      const rec = { price: +q.price, prevClose: prev, time: +q.time || Date.now(), ts: Date.now(), src: 'upstox', seg: upxIndexSeg(sym) };
      out[sym] = rec; ok[sym] = 1;
      if (CACHE.indices && CACHE.indices.q) CACHE.indices.q[sym] = Object.assign({}, CACHE.indices.q[sym] || {}, rec);
      if (CACHE.hero) CACHE.hero[sym] = Object.assign({}, CACHE.hero[sym] || {}, { price: rec.price, prevClose: prev, time: rec.time, day: istDayKey() });
      if (window.Market && Market.setQuote) { try { Market.setQuote(sym, rec); } catch (e) { } }
    });
    UPX_IDX_LAST = { at: Date.now(), ok: ok, miss: miss };
    return out;
  }).catch(() => { return {}; });
}
if (typeof window !== 'undefined') window.upxIndexSync = upxIndexSync;
var UPX = { running: false, lastRun: 0, ok: 0, fail: 0, err: '', nokey: {}, reasons: {} };
// 6.22: one price state. A failure message must not outlive the failure: it is cleared the moment the token is opened
// (Upstox calls this) and again at the start of every attempt, so the card can never say "Upstox gave no prices"
// while the token is open, and a success always clears the warning.
function clearUpstoxError() { UPX.err = ''; UPX.ok = 0; UPX.lastRun = 0; }
if (typeof window !== 'undefined') window.clearUpstoxError = clearUpstoxError;
// stocks Upstox should price this cycle: keyed by ISIN, so a renamed / demerged stock keeps working
function upstoxDue(only, force) {
  const ttl = force ? 0 : quoteTtl();   // 6.22: a tap on retry really asks again
  const seen = {};
  const list = [];
  S.holdings.forEach(h => {
    if (h.type !== 'stock' || !h.symbol) return;
    const ys = C.yahooSymbol(h.symbol, h.exchange);
    if (seen[ys]) return;
    seen[ys] = 1;
    if (only && only.indexOf(ys) < 0) return;
    const keys = Upstox.keysFor ? Upstox.keysFor(h) : [Upstox.keyFor(h)];
    if (!keys || !keys.length) { UPX.nokey[ys] = (Upstox.whyNoKey ? Upstox.whyNoKey(h) : '') || 'Upstox: no instrument key for this holding'; logMiss(ys, h, UPX.nokey[ys]); return; }
    const q = CACHE.quotes[ys];
    if (q && q.src === 'upstox' && Date.now() - (+q.ts || 0) < ttl) return;
    list.push({ ys: ys, key: keys[0], keys: keys, h: h });
  });
  return list.slice(0, 400);
}
// 6.20: what the price footer has to say about the Upstox token (locked, or saved and giving no prices), so the app
// never quietly shows the public route while a token sits on the device.
// 6.20: the stocks the last Upstox run could not price, with the reason for each, so the app can list them
function upstoxMisses() {
  const out = [];
  const seen = {};
  const add = (ys, why) => {
    if (!ys || seen[ys]) return;
    seen[ys] = 1;
    const m = (S.pxMiss && S.pxMiss[ys]) || {};
    out.push({ ys: ys, why: String(why || m.why || ''), id: m.id || '', sym: m.sym || String(ys).replace(/\.(NS|BO)$/, ''), name: m.name || '' });
  };
  Object.keys(UPX.reasons || {}).forEach(ys => { add(ys, UPX.reasons[ys]); });
  // the saved list, so the same rows come back after a reload or a new app open
  Object.keys(S.pxMiss || {}).forEach(ys => {
    const q = CACHE.quotes[ys];
    if (q && q.src === 'upstox' && isFinite(q.price)) return;
    add(ys, '');
  });
  S.holdings.forEach(h => {
    if (h.type !== 'stock' || !h.symbol) return;
    const ys = C.yahooSymbol(h.symbol, h.exchange);
    if (seen[ys]) return;
    const q = CACHE.quotes[ys];
    if (q && q.src === 'upstox' && isFinite(q.price)) return;
    const why = (UPX.reasons && UPX.reasons[ys]) || (CACHE.noprice && CACHE.noprice[ys] && CACHE.noprice[ys].why) || '';
    if (!why) return;
    add(ys, why);
  });
  return out;
}
// 6.20: the list he can actually read: which holdings the last Upstox run could not price, and why
function showUpstoxMisses() {
  // 6.23: a row he does not care about can be hidden from this list. His holding is never touched: hiding only
  // shortens the list, and one tap brings the hidden rows back.
  const all = upstoxMisses();
  const hid = S.pxHide || {};
  const rows = all.filter(r => !hid[r.sym]);
  const hiddenN = all.length - rows.length;
  openSheet(bi('Stocks with no Upstox price', 'जिन स्टॉक्स का Upstox भाव नहीं आया'), body => {
    let x = '<div class="card"><p class="hint">' + bi('The holdings the last Upstox run could not price, with the reason for each. Anything the public route can price is still priced and says Yahoo on the row; a row that says "no price today" has no price from any source.', 'पिछली बार Upstox से जिन होल्डिंग्स का भाव नहीं आया, वजह के साथ। जिनका भाव सार्वजनिक रास्ते से आ सकता है वो आता रहेगा और पंक्ति पर Yahoo लिखा रहेगा; जिस पंक्ति पर "आज भाव नहीं आया" है, उसका भाव किसी भी स्रोत से नहीं आया।') + '</p>';
    if (!rows.length) x += '<p class="muted">' + bi('Every holding was priced.', 'हर होल्डिंग का भाव आ गया।') + '</p>';
    else {
      x += '<div class="list">' + rows.map(r => `<div class="list-item"><div class="grow"><b>${esc(r.sym)}</b>${r.id ? `<span class="muted small"> · ${esc(r.id)}</span>` : ''}${r.name && r.name !== r.sym ? `<div class="muted small" style="white-space:normal">${esc(r.name)}</div>` : ''}<div class="muted small" style="white-space:normal;margin-top:2px">${esc(r.why)}</div></div><button type="button" class="btn sm ghost" data-hide="${esc(r.sym)}">${bi('Hide', 'छिपाएँ')}</button></div>`).join('') + '</div>';
      if (hiddenN) x += `<button type="button" class="btn ghost block mt" id="upxShowHidden">${bi('Show ' + hiddenN + ' hidden row' + (hiddenN > 1 ? 's' : ''), hiddenN + ' छिपाई हुई पंक्ति दिखाएँ')}</button>`;
      x += `<p class="hint">${bi('This list is kept on this device, so it can be opened again without copying it by hand.', 'यह सूची इसी डिवाइस पर रहती है, इसलिए इसे दोबारा खोला जा सकता है, हाथ से कॉपी करने की ज़रूरत नहीं।')}</p>`;
      x += `<button class="btn ghost block mt" id="upxMissCopy" type="button">${bi('Copy this list', 'यह सूची कॉपी करें')}</button>`;
    }
    body.innerHTML = x;
    $$('[data-hide]', body).forEach(b => {
      b.onclick = () => {
        S.pxHide = S.pxHide || {};
        S.pxHide[b.getAttribute('data-hide')] = Date.now();
        if (window.save) save();
        closeTop(); showUpstoxMisses();
        toast(bi('Hidden from this list. Your holding is untouched.', 'इस सूची से छिपा दिया। आपकी होल्डिंग पर कोई असर नहीं।'));
      };
    });
    const sh = $('#upxShowHidden', body);
    if (sh) sh.onclick = () => { S.pxHide = {}; if (window.save) save(); closeTop(); showUpstoxMisses(); };
    const cp = $('#upxMissCopy', body);
    if (cp) cp.onclick = () => {
      const t = rows.map(r => [r.sym, r.id || '-', r.name || '-', r.why].join(' | ')).join('\n');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(() => toast(bi('Copied', 'कॉपी हो गया')), () => toast(bi('Copy did not work', 'कॉपी नहीं हो सका')));
      else toast(bi('Copy did not work', 'कॉपी नहीं हो सका'));
    };
  });
}
function priceSourceStatus() {
  if (!window.Upstox || !Upstox.saved()) return null;
  if (UPX.running) return null;   // 6.22: no verdict while the call is in flight
  if (Upstox.locked()) return { locked: true };
  if (UPX.lastRun && UPX.ok === 0 && UPX.err) return { err: UPX.err };
  return null;
}
// 6.22: "tap to retry" has to show that it did something: it clears the line, says it is trying, runs the call and
// then says the outcome (how many it priced, or the new reason). A locked token opens the door first.
function retryUpstox() {
  if (!window.Upstox) return;
  if (Upstox.locked()) { Upstox.promptUnlock(() => { retryUpstox(); }); return; }
  clearUpstoxError();
  if (window.render) render(true);
  if (window.toast) toast(bi('Trying Upstox again…', 'Upstox से फिर कोशिश हो रही है…'));
  refreshUpstox(true).then(priced => {
    if (window.render) render(true);
    if (priced && priced.length) toast(bi('Upstox priced ' + priced.length + ' stocks', 'Upstox से ' + priced.length + ' शेयरों का भाव आया'));
    else toast(UPX.err || bi('Upstox still gave no prices', 'Upstox से अभी भी भाव नहीं आया'));
  }, e => {
    if (window.render) render(true);
    toast(Upstox.redact((e && e.message) || String(e)));
  });
}
if (typeof window !== 'undefined') window.retryUpstox = retryUpstox;

function refreshUpstox(force, only) {
  if (!upstoxWanted() || UPX.running) return Promise.resolve([]);
  UPX.nokey = {};
  clearUpstoxError();   // 6.22: the previous attempt's message never survives into this one
  const due = upstoxDue(only, force);
  if (!due.length) return Promise.resolve([]);
  UPX.running = true;
  return Upstox.quotes(due).then(r => {
    const priced = [];
    Object.keys(r.quotes || {}).forEach(ys => { applyExchangeQuote(ys, r.quotes[ys]); priced.push(ys); clearMiss(ys); });
    const why = (r.errors && r.errors.__all) || '';
    UPX.reasons = {};
    due.forEach(x => {
      if (priced.indexOf(x.ys) >= 0) return;
      const one = (r.errors && r.errors[x.ys]) || '';
      const reason = one || why || 'Upstox gave no price for this stock';
      UPX.reasons[x.ys] = reason;
      noPrice(x.ys, reason);
      logMiss(x.ys, x.h, reason);
    });
    Object.keys(UPX.nokey || {}).forEach(ys => { UPX.reasons[ys] = UPX.nokey[ys]; });
    UPX.running = false; UPX.lastRun = Date.now(); UPX.ok = priced.length; UPX.fail = due.length - priced.length; UPX.err = why;
    if (priced.length) saveCache();
    return priced;
  }, e => {
    UPX.running = false; UPX.lastRun = Date.now(); UPX.ok = 0; UPX.fail = due.length;
    UPX.err = Upstox.redact((e && e.message) || e);
    UPX.reasons = {};
    due.forEach(x => { UPX.reasons[x.ys] = UPX.err; noPrice(x.ys, UPX.err); logMiss(x.ys, x.h, UPX.err); });
    return [];
  });
}
// a stock that ended a refresh with no price: remembered so the row can say so, never shown as today's price
function noPrice(ys, why) {
  CACHE.noprice = CACHE.noprice || {};
  CACHE.noprice[ys] = { t: Date.now(), why: String(why || '').slice(0, 160) };
}
// 6.21: every holding the Upstox run could not price is kept with its identifier and name, so the same list can be
// produced again from Settings instead of Amit copying it off the screen. Symbols, ISINs and reasons only.
function logMiss(ys, h, why) {
  S.pxMiss = S.pxMiss || {};
  const prev = S.pxMiss[ys] || {};
  const isin = String((h && h.isin) || prev.id || '').toUpperCase();
  S.pxMiss[ys] = {
    id: isin,
    sym: String((h && (h.symbol || h.name)) || prev.sym || ''),
    name: String((h && h.name) || prev.name || ''),
    why: String(why || prev.why || '').slice(0, 200),
    t: Date.now(),
    n: (prev.n || 0) + 1
  };
  const keys = Object.keys(S.pxMiss);
  if (keys.length > 300) {
    keys.sort((a, b) => (S.pxMiss[a].t || 0) - (S.pxMiss[b].t || 0));
    keys.slice(0, keys.length - 300).forEach(k => { delete S.pxMiss[k]; });
  }
}
function clearMiss(ys) { if (S.pxMiss && S.pxMiss[ys]) delete S.pxMiss[ys]; }
// 7.147: why a holding has no live price, in the four groups a message or a screen can print. Display only - nothing
// here moves a row, changes a cost, a symbol or a price, and "permanent" is a label computed at display time, never a
// flag written onto his holding. It is only ever applied where the evidence says so: an ISIN with no exchange symbol, a
// source that itself said delisted/suspended/renamed, or a fund with no scheme code. A scrip that simply failed this
// run is "waiting", not dead.
function pxGapWhy(r) {
  const h = (r && r.h) || {};
  const sym = String(h.symbol || '').trim();
  const ys = sym ? C.yahooSymbol(sym, h.exchange) : '';
  let why = '';
  try { why = (ys && CACHE.noprice && CACHE.noprice[ys] && CACHE.noprice[ys].why) || ''; } catch (e) { }
  return { sym: sym, ys: ys, why: why };
}
function pxGapClass(r) {
  const h = (r && r.h) || {};
  const w = pxGapWhy(r);
  const isIsin = /^IN[A-Z0-9]{9}\d$/i.test(w.sym.replace(/\s/g, ''));
  if (h.type === 'mf' && !h.schemeCode) return 'permanent';
  if (h.type === 'stock' && (!w.sym || isIsin)) return 'permanent';
  if (/delist|suspend|renam/i.test(w.why)) return 'permanent';
  const locked = !!(window.Upstox && Upstox.saved && Upstox.saved() && Upstox.locked && Upstox.locked());
  if (/passcode|upstox/i.test(w.why)) return 'unlock';
  if (locked && !w.why) return 'unlock';
  return 'new';
}
function pxGapSummary() {
  const t = C.summarize(S, ctx(), scopeOpts());
  const rows = t.rows.filter(r => { return r.m && r.m.priceSource !== 'live' && r.m.priceSource !== 'nav' && ['fd', 'sgb', 'bond'].indexOf(r.type) < 0; });
  const out = { total: rows.length, unlock: 0, permanent: 0, new: 0, groups: { unlock: [], permanent: [], new: [] } };
  rows.forEach(r => {
    const k = pxGapClass(r);
    out[k]++;
    out.groups[k].push({ name: r.name || '', sym: (r.h && r.h.symbol) || '', value: Math.round(+r.value || 0) });
  });
  out.quiet = (out.total === 0 || (out.new === 0 && out.unlock === 0));
  return out;
}
// 7.148: the 52-week high and low come from the exchange's own fields in the NSE file, read on every open, and they can
// never print a value that today's own high or price contradicts. The all-time figures stop calling a monthly close an
// all-time high: the label says how far back the data goes. Display only - nothing here touches a holding.
function px52Of(h) {
  const sym = String((h && h.symbol) || '').toUpperCase().trim();
  const L = (CACHE.nse && CACHE.nse.live) || null, E = (CACHE.nse && CACHE.nse.eod) || null;
  if (L && L.q && L.q[sym]) { const r = L.q[sym]; if (+r[4] > 0) return { hi: +r[4], lo: +r[5], src: 'NSE live', date: L.date || '' }; }
  if (E && E.q && E.q[sym]) { const r = E.q[sym]; if (+r[6] > 0) return { hi: +r[6], lo: +r[7], src: 'NSE', date: E.date || '' }; }
  return { hi: NaN, lo: NaN, src: '', date: '' };
}
function px52Show(h, q) {
  q = q || {};
  const f = px52Of(h);
  // 7.149: a 52-week high is a maximum, so the honest figure is the highest observation we hold - the exchange's own
  // field, any earlier quote, today's high or the price. Taking the maximum can only correct a field that is too low;
  // it never invents a high. TRENT proved the point: NSE's own bhavcopy shows a high of 4,338.40 on 26 Dec 2025 while
  // the feed's 52-week field says 3,465, so the field alone cannot be trusted in either direction.
  let hi = f.hi, lo = f.lo, src = f.src, date = f.date, atLeastHi = false, atLeastLo = false;
  const q52 = +q.high52, l52 = +q.low52;
  if (q52 > 0 && (!(hi > 0) || q52 > hi)) { hi = q52; src = f.src ? (f.src + ' and an earlier quote') : 'an earlier quote'; if (!f.date) date = q.time ? istDayKey(q.time) : ''; if (f.src) atLeastHi = true; }
  if (l52 > 0 && (!(lo > 0) || l52 < lo)) { lo = l52; src = src || 'an earlier quote'; if (!date) date = q.time ? istDayKey(q.time) : ''; if (f.src) atLeastLo = true; }
  // 7.150: the third observation is the one the all-time figures are built from - Yahoo's own 52-week range, which for
  // TRENT carries the 4,338.40 high that NSE's bhavcopy of 26 Dec 2025 also records while the exchange's field says 3,465
  try {
    const ys = C.yahooSymbol(h && h.symbol, h && h.exchange);
    const st = ys && CACHE.stats && CACHE.stats[ys];
    if (st) {
      const s52 = +st.high52, sl52 = +st.low52;
      if (s52 > 0 && (!(hi > 0) || s52 > hi)) { hi = s52; src = 'Yahoo'; if (f.src) atLeastHi = true; }
      if (sl52 > 0 && (!(lo > 0) || sl52 < lo)) { lo = sl52; src = src || 'Yahoo'; if (f.src) atLeastLo = true; }
    }
  } catch (e) { }
  const px = +q.price, dh = +q.dayHigh, dl = +q.dayLow;
  const top = Math.max(isFinite(dh) && dh > 0 ? dh : 0, isFinite(px) && px > 0 ? px : 0);
  if (hi > 0 && top > hi) { hi = top; atLeastHi = true; }
  const bot = Math.min(isFinite(dl) && dl > 0 ? dl : Infinity, isFinite(px) && px > 0 ? px : Infinity);
  if (lo > 0 && isFinite(bot) && bot < lo) { lo = bot; atLeastLo = true; }
  return { hi: hi, lo: lo, src: src, date: date, atLeastHi: atLeastHi, atLeastLo: atLeastLo };
}
function pxMonthYear(ms) { try { return new Date(+ms).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
// a monthly-close maximum is not an all-time high: the label may only claim the range the data actually covers
function pxAthShow(st) {
  if (!st || !isFinite(+st.ath) || !(+st.ath > 0)) return null;
  const since = +st.athSince > 0 ? +st.athSince : 0;
  const sinceTxt = since ? pxMonthYear(since) : '';
  return {
    hi: +st.ath, lo: isFinite(+st.atl) && +st.atl > 0 ? +st.atl : NaN,
    hiLabel: sinceTxt ? ('Highest since ' + sinceTxt) : 'Highest in the data',
    loLabel: sinceTxt ? ('Lowest since ' + sinceTxt) : 'Lowest in the data',
    fromHi: 'From that high', fromLo: 'From that low',
    note: 'Highest and lowest are monthly closes, so a peak inside a month can be higher' + (sinceTxt ? '; the data starts ' + sinceTxt : '') + '.'
  };
}
if (typeof window !== 'undefined') { window.pxGapSummary = pxGapSummary; window.pxGapClass = pxGapClass; window.px52Of = px52Of; window.px52Show = px52Show; window.pxAthShow = pxAthShow; window.pxClock = pxClock; window.pxDayClock = pxDayClock; }
function gotPrice(ys) { if (CACHE.noprice && CACHE.noprice[ys]) delete CACHE.noprice[ys]; rememberPx(ys); if (typeof mvTapeRecord === 'function') mvTapeRecord(); }   // 6.30: the movers tape
// 7.136: every price that actually arrived is kept, with its time, under CACHE.lastPx. It is the freeze: when a source
// is locked or a fetch fails, the row keeps this price and the total does not move; only a new price changes a number.
function rememberPx(ys) {
  try {
    const q = CACHE.quotes && CACHE.quotes[ys];
    if (!q || !isFinite(q.price) || !(+q.price > 0)) return;
    CACHE.lastPx = CACHE.lastPx || {};
    const prev = CACHE.lastPx[ys] || {};
    const t = +q.time || +q.ts || Date.now();
    if (!(prev.t >= t)) CACHE.lastPx[ys] = { p: +q.price, t: t, src: q.src || 'yahoo' };
  } catch (e) { }
}
function rememberNav(code, n) {
  try {
    if (!code || !n || !isFinite(n.nav) || !(+n.nav > 0)) return;
    CACHE.lastNav = CACHE.lastNav || {};
    const prev = CACHE.lastNav[code] || {};
    const t = +n.ts || Date.now();
    if (!(prev.t >= t)) CACHE.lastNav[code] = { n: +n.nav, t: t, date: n.date || '' };
  } catch (e) { }
}
// 6.26: how old a price is, in the app's language - "just now", "4 min old", "2 h 10 min old"
function pxAge(ms) {
  const m = Math.round((Date.now() - (+ms || 0)) / 60000);
  if (!isFinite(m) || m < 1) return bi('just now', 'अभी');
  if (m < 60) return bi(m + ' min old', m + ' मिनट पुराना');
  const h = Math.floor(m / 60), r = m % 60;
  if (h < 24) return bi(h + ' h' + (r ? ' ' + r + ' min' : '') + ' old', h + ' घं' + (r ? ' ' + r + ' मि' : '') + ' पुराना');
  const d = Math.floor(h / 24);
  return bi(d + ' d' + (h % 24 ? ' ' + (h % 24) + ' h' : '') + ' old', d + ' दिन' + (h % 24 ? ' ' + (h % 24) + ' घं' : '') + ' पुराना');
}
// 6.26: a price older than the interval he chose says so where the number is, in plain words, in both languages.
// A rupee figure that reads as current when it is not is the worst thing this app can show. The floor is one minute.
function pxOldMs() { return Math.max(60000, (typeof refreshMinutes === 'function' ? refreshMinutes() : 1) * 60000); }
// at 5 and 30 minutes a price is old by design, so its age is set in the heavy weight instead of the small grey line
function pxSlow() { return (typeof refreshMinutes === 'function' ? refreshMinutes() : 1) >= 5; }
// what a row says under its price: which source gave it, when, and how old it is, or why there is no price today.
// A price from an earlier session keeps its own date, so yesterday's number is never passed off as today's.
// 7.151: a quote with no usable timestamp must say so. "Invalid Date" is what the sheet printed for a holding whose
// price arrived without a time; a missing fact gets words, never a broken one.
function pxClock(ms) { return (+ms > 0) ? clockIST(+ms) : bi('not known', 'पता नहीं'); }
function pxDayClock(ms) {
  if (!(+ms > 0)) return bi('not known', 'पता नहीं');
  try { return new Date(+ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return bi('not known', 'पता नहीं'); }
}
function priceStamp(q, ys) {
  const hasP = !!(q && +q.price > 0);
  if (!hasP) {
    const np = CACHE.noprice && CACHE.noprice[ys];
    return { ok: false, today: false, old: false, slow: pxSlow(), age: NaN, src: '', text: (np ? bi('No price today', 'आज भाव नहीं आया') : bi('No price yet', 'अभी भाव नहीं आया')), why: np ? np.why : '' };
  }
  if (!(+q.time > 0)) {
    return { ok: false, today: false, old: true, slow: pxSlow(), age: NaN, src: srcName(q),
      text: srcName(q) + ' · ' + bi('time not known', 'समय पता नहीं'), why: bi('The price arrived without a timestamp, so its age cannot be stated', 'भाव बिना समय के आया, इसलिए उसकी उम्र नहीं बताई जा सकती') };
  }
  const today = istDayKey(q.time) === istDayKey(Date.now());
  const src = srcName(q);
  const when = clockIST(q.time);
  const age = Date.now() - (+q.time || 0);
  // 7.113: three states, said separately and never blurred - live, delayed, and a settled close with its date.
  // A six-day-old bhavcopy used to read "not today"; it now reads "close of 11 Dec", which is what it is.
  if (!today) {
    const d = C.fmtDate(new Date(q.time));
    return { ok: false, today: false, old: true, slow: pxSlow(), age: age, src: src,
      text: src + ' · ' + bi('close of ', 'का बंद भाव ') + d, why: bi('This is the last settled close for this holding, not a price from today', 'यह इस होल्डिंग का आखिरी बंद भाव है, आज का भाव नहीं') };
  }
  // today: live if it is inside the live window, delayed if it is today but older than that, and the market being
  // open or closed decides only whether an old price is a problem, not what it is called
  const LIVE_MS = 6 * 60000;
  const live = age <= LIVE_MS;
  const old = !!C.isMarketOpen() && age > pxOldMs();
  const body = src + ' · ' + when + ' · ' + (live ? bi('live', 'लाइव') : bi('delayed', 'देरी') + ' · ' + pxAge(q.time));
  return { ok: !old, today: true, old: old, slow: pxSlow(), age: age, src: src,
    text: (old ? bi('Old price', 'पुराना भाव') + ' · ' : '') + body,
    why: old ? bi('This price is older than the refresh interval you chose, while the market is open', 'बाज़ार खुला है और यह भाव आपके चुने अंतराल से पुराना है') : (live ? '' : bi('Today, but from an earlier fetch - not a live quote', 'आज का है, पर पुराने फ़ेच से - लाइव भाव नहीं')) };
}

function refreshAll(opts) {
  opts = opts || {};
  if (refreshing) return Promise.resolve();
  // 6.22: a progress counter left over from a failed or interrupted refresh used to sit at 0 / N for good.
  clearTimeout(refreshAll._pt);
  refreshAll._pt = setTimeout(() => { if (quoteProgress) { quoteProgress = null; if (window.render) render(true); } }, 25000);
  let syms = stockSymbols().concat(debtSymbols().filter(s => { return stockSymbols().indexOf(s) < 0; })); // 2.14.6: listed SGBs / bonds
  // 7.127: his rule - a symbol the sources have already refused (delisted, unlisted, wrong code) is not asked about on
  // an ordinary refresh. The only time those are looked up is the Refresh on the "Holdings without a live price" list,
  // which clears their marks for one run and asks only for them.
  if (opts.delisted) {
    const marks = CACHE.noprice || {};
    syms = Object.keys(marks).filter(s => { return syms.indexOf(s) >= 0 || true; });
    Object.keys(marks).forEach(s => { delete marks[s]; });
  } else if (CACHE.noprice && !opts.force) {
    syms = syms.filter(s => !CACHE.noprice[s]);
  }
  if (WEB) {
    // respect cache lifetimes in market hours; once settled after 15:45 IST, keep until next trading open
    const ttl = opts.force ? 20000 : quoteTtl();
    syms = syms.filter(s => !quoteFresh(CACHE.quotes[s], opts.force, ttl));
  }
  let codes = {}; S.holdings.forEach(h => { if (h.type === 'mf' && h.schemeCode) codes[h.schemeCode] = 1; });
  codes = Object.keys(codes);
  const pollEnd = !C.isPollWindow() ? C.lastPollEnd() : 0;
  const navCodes = codes.filter(c => { const n = CACHE.navs[c]; return opts.force || !n || (pollEnd ? n.ts < pollEnd : Date.now() - n.ts > 3 * 3600000); });
  if (!syms.length && !navCodes.length) {
    if (!opts.force && pollEnd && CACHE.lastRefresh >= pollEnd) return Promise.resolve();
    if (opts.force && !exchangeDue(true).length && !liveDue(true).length) toast('Nothing to refresh');
    else if ((exchangeDue(opts.force).length || liveDue(opts.force).length) && !refreshing) { refreshing = true; $('#btnRefresh').classList.add('spin'); return refreshLive(opts.force).catch(() => { }).then(() => { return refreshExchange(opts.force); }).catch(() => { }).then(() => { refreshing = false; $('#btnRefresh').classList.remove('spin'); saveCache(); render(true); if (window.checkPriceAlerts) checkPriceAlerts(); if (opts.force) toast('Live prices updated'); }); }
    return Promise.resolve();
  }
  refreshing = true; $('#btnRefresh').classList.add('spin');
  let errs = 0;
  const onProg = refreshDashboardPriceStatus;
  if (WEB) loadIndices(opts.force);
  const nseFast = (window.NseData && NseData.load)
    ? Promise.race([NseData.load(opts.force).then(() => { const n = NseData.applyQuotes ? NseData.applyQuotes() : 0; if (n) render(true); return n; }, () => 0), new Promise(r => setTimeout(() => r(0), 1200))])
    : Promise.resolve(0);
  // 6.19: the Upstox token first (one request for the whole portfolio), then the public route for whatever is left
  const p1 = Promise.all([refreshUpstox(opts.force, syms), nseFast]).then(([priced]) => {
    // 6.52: paint Upstox live prices immediately without waiting for slow Yahoo fallback symbols
    if (priced.length) render(true);
    const ttl = opts.force ? 20000 : quoteTtl();
    let rest = sourceWanted('yahoo') ? syms.filter(s => {
      if (priced.indexOf(s) >= 0) return false;
      return !quoteFresh(CACHE.quotes[s], opts.force, ttl);
    }) : [];
    // 6.52: on automatic refreshes, skip symbols that failed Yahoo within the last 10 minutes so dead/unmapped symbols do not stall every refresh
    if (!opts.force && CACHE.noprice) {
      const now = Date.now();
      rest = rest.filter(s => { const np = CACHE.noprice[s]; return !np || !np.t || now - np.t > 10 * 60000; });
    }
    if (!rest.length) { if (priced.length) refreshDashboardPriceStatus(); return 0; }
    return WEB ? fetchQuotesWeb(rest, onProg).then(n => { errs += n; }, () => { errs += rest.length; })
      : pool(rest, 6, s => { return fetchQuote(s).catch(() => { errs++; }); });
  });
  const fillNavPrev = list => {
    const needPrev = (list || []).filter(c => { const n = CACHE.navs[c]; return n && !(n.prevNav > 0); });
    if (!needPrev.length) return;
    // 7.212: a fund's previous NAV is already on this device - the AMFI file read on the earlier day kept each
    // scheme's NAV in CACHE.navHist. Only the funds with nothing stored go to mfapi (at most 8), so a refresh spends
    // 0 relay calls here instead of up to 15 one-scheme calls.
    const hist = CACHE.navHist || {}, left = [];
    needPrev.forEach(c => {
      const n = CACHE.navs[c], h = hist[c];
      const kn = C.navDayKey(n.date), kh = h && C.navDayKey(h.d);
      if (kn && kh && kh < kn && (Date.parse(kn) - Date.parse(kh)) / 86400000 <= 7 && +h.n > 0) n.prevNav = +h.n;
      else left.push(c);
    });
    if (!left.length) { saveCache(); return; }
    pool(left.slice(0, 8), 3, c => { return fetchNav(c).catch(() => { }); }).then(() => { saveCache(); if (window.render && !sheetStack.length) render(true); });
  };
  const navViaMfapi = list => pool(list, 6, c => { return fetchNav(c).catch(() => { return `fail:${c}`; }); }).then(res => {
    const failed = res.filter(r => { return typeof r === 'string'; }).map(r => { return r.slice(5); });
    if (failed.length) return fetchAmfi(failed).catch(() => { errs++; });
  });
  const p2 = (!navCodes.length ? Promise.resolve() : (WEB
    ? fetchAmfi(navCodes).then(m => {
        const missed = navCodes.filter(c => !m[c]);
        if (Object.keys(m).length) render(true);
        const tail = missed.length ? navViaMfapi(missed) : Promise.resolve();
        return tail.then(() => { fillNavPrev(navCodes.filter(c => m[c])); });
      }, () => navViaMfapi(navCodes))
    : navViaMfapi(navCodes)
  )).then(() => {
    const want = navExpectedKey();
    const stale = codes.filter(c => { const n = CACHE.navs[c]; return n && C.navDayKey(n.date) && C.navDayKey(n.date) < want; });
    if (stale.length && !WEB) return fetchAmfi(stale).catch(() => { });
  });
  // 2.6: your API keys run alongside Yahoo / NAVs (they do not wait for the public relays)
  const p0 = refreshLive(opts.force).then(n => { if (n) render(true); }, () => { });
  return Promise.all([p0, p1, p2]).then(() => {
    render(true);
    return refreshExchange(opts.force).catch(() => { });
  }).then(exchangeUpdated => {
    clearTimeout(refreshAll._pt); quoteProgress = null;   // 6.22: the counter always ends with the refresh
    // 7.127: remember, after every refresh, which symbols the sources refused. From then on an ordinary refresh does not
    // ask about them at all; only the check on the "Holdings without a live price" list does, and it clears these marks.
    // Never blacklist holdings because of a temporary relay/proxy/rate-limit outage.
    try {
      const lf = CACHE.lastFail;
      const outage = !!(lf && Date.now() - (+lf.at || 0) < 60000 && (lf.status === 0 || lf.status === 403 || lf.status === 429 || lf.status >= 500));
      if (!outage) {
        const np = CACHE.noprice || (CACHE.noprice = {});
        stockSymbols().concat(debtSymbols()).forEach(s => {
          const q = CACHE.quotes[s];
          if (!q || !(+q.price > 0)) np[s] = { t: Date.now(), why: 'no price from any source' };
          else if (np[s]) delete np[s];
        });
      }
    } catch (e) { }
    CACHE.lastRefresh = Date.now(); saveCache();
    if (exchangeUpdated) render(true);
    if (window.checkPriceAlerts) checkPriceAlerts();
    // 2.15.0: quietly fill missing ISIN / BSE codes (at most every 6 h; new imports get theirs on the next refresh)
    if (Date.now() - CODEFILL.lastAuto > 6 * 3600000 && S.holdings.some(C.needsCodes)) { CODEFILL.lastAuto = Date.now(); fillCodes().catch(() => { }); }
    else refreshDashboardPriceStatus();
    refreshing = false; $('#btnRefresh').classList.remove('spin');
    resolveStockNames().catch(() => { });
    resolveIsinTickers().catch(() => { });
    if (opts.force) toast(errs ? (`Updated (${errs} failed${(WEB ? ', price relay busy – try again in a minute' : '')})`) : 'Prices updated');
    else if (errs && WEB && !refreshAll._warned) { refreshAll._warned = 1; toast('Some prices could not be loaded (relay busy). Showing last known values.'); }
  });
}


// ---------------- readable stock names (ISIN / numeric code -> company name) ----------------
// Order: name in the import file -> names already resolved on this device (S.names) -> built-in list (Core) ->
// name from the price quote (Yahoo / NSE / BSE) -> Yahoo search by ISIN / code (network). Results are kept in S.names.
var nameJob = null;
function nameKeysOf(h) { return [C.cleanSymbol(h.isin), C.cleanSymbol(h.symbol)].filter(k => { return k && C.isCodeLike(k); }); }
function rememberName(h, name) {
  name = String(name || '').trim();
  if (!name || C.isCodeLike(name)) return false;
  S.names = S.names || {};
  nameKeysOf(h).forEach(k => { S.names[k] = name; });
  if (!h.isin && C.isIsin(h.symbol)) h.isin = C.cleanSymbol(h.symbol);
  if (!h.name || C.isCodeLike(h.name) || C.cleanSymbol(h.name) === C.cleanSymbol(h.symbol)) h.name = name;
  return true;
}
function resolveStockNames() {
  S.names = S.names || {};C.setNameMap(S.names);S.isinSym = S.isinSym || {};C.setIsinMap(S.isinSym);
  let changed = false;
  let todo = [];
  const seen = {};
  S.holdings.forEach(h => {
    if (h.type !== 'stock') return;
    // the import file's own name, when it is a real name, is remembered for the codes it came with
    if (h.name && !C.isCodeLike(h.name) && nameKeysOf(h).some(k => { return !S.names[k]; })) { nameKeysOf(h).forEach(k => { if (!S.names[k]) { S.names[k] = String(h.name).trim(); changed = true; } }); }
    if (!h.name || C.isCodeLike(h.name)) {
      const known = C.knownName(h.isin) || C.knownName(h.symbol);
      const q = CACHE.quotes[C.yahooSymbol(h.symbol, h.exchange)];
      const qn = q && q.name && !C.isCodeLike(q.name) && !/\.(NS|BO)$/i.test(q.name) ? q.name : '';
      if (known || qn) { if (rememberName(h, known || qn)) changed = true; return; }
      const key = nameKeysOf(h)[0];
      if (key && !seen[key]) { seen[key] = 1; todo.push(h); }
    }
  });
  if (changed) save();
  if (!todo.length || nameJob) return Promise.resolve(changed);
  CACHE.nameMiss = CACHE.nameMiss || {};
  todo = todo.filter(h => { const t = CACHE.nameMiss[nameKeysOf(h)[0]]; return !t || Date.now() - t > 24 * 3600000; }).slice(0, 15);
  if (!todo.length) return Promise.resolve(changed);
  nameJob = pool(todo, 1, h => {
    const key = nameKeysOf(h)[0];
    return yahoo(`/v1/finance/search?q=${encodeURIComponent(key)}&quotesCount=6&newsCount=0`).then(t => {
      const r = C.parseYahooSearch(t).filter(x => { return /\.(NS|BO)$/.test(x.yahoo) && x.name && !C.isCodeLike(x.name); });
      const pick = r.filter(x => { return /\.NS$/.test(x.yahoo); })[0] || r[0];
      if (!pick) throw new Error('not found');
      // every holding with the same code gets the name
      S.holdings.forEach(o => { if (o.type === 'stock' && nameKeysOf(o).indexOf(key) >= 0) rememberName(o, pick.name); });
      S.names[key] = pick.name; changed = true;
    }).catch(() => { CACHE.nameMiss[key] = Date.now(); });
  }).then(() => { nameJob = null; saveCache(); if (changed) { save(); render(true); } return changed; });
  return nameJob;
}

// 2.19.9: stocks whose symbol is only an ISIN (some broker statements) had no Yahoo price, so they showed
// "valued at cost" / no change today. Look up the NSE (else BSE) ticker for each ISIN once and keep it in
// S.isinSym; Core.yahooSymbol then prices the holding through that ticker. The holding itself is not changed,
// so statement re-imports still match it.
var isinJob = null;
function resolveIsinTickers() {
  S.isinSym = S.isinSym || {};C.setIsinMap(S.isinSym);
  if (isinJob) return isinJob;
  CACHE.isinMiss = CACHE.isinMiss || {};
  const todo = [];
  const seen = {};
  S.holdings.forEach(h => {
    if (h.type !== 'stock' || C.debtKind(h)) return;
    const k = C.cleanSymbol(h.symbol || '');
    if (!C.isIsin(k) || S.isinSym[k] || seen[k]) return;
    const t = CACHE.isinMiss[k]; if (t && Date.now() - t < 24 * 3600000) return;
    seen[k] = 1; todo.push(k);
  });
  if (!todo.length) return Promise.resolve(0);
  let found = 0;
  isinJob = pool(todo.slice(0, 60), 1, k => {
    return yahoo(`/v1/finance/search?q=${encodeURIComponent(k)}&quotesCount=6&newsCount=0`).then(t => {
      const r = C.parseYahooSearch(t).filter(x => { return /\.(NS|BO)$/.test(x.yahoo); });
      const pick = r.filter(x => { return /\.NS$/.test(x.yahoo); })[0] || r[0];
      if (!pick) throw new Error('not found');
      S.isinSym[k] = String(pick.yahoo).toUpperCase(); found++;
    }).catch(() => { CACHE.isinMiss[k] = Date.now(); });
  }).then(() => {
    isinJob = null; saveCache();
    if (found) { save(); refreshAll({ force: true }); }
    return found;
  }, () => { isinJob = null; return found; });
  return isinJob;
}
