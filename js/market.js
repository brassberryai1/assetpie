/* MarketPulse Pro 2.13.0 - Live market + extra search engines.
 * window.Market:
 *   init(DP)            mounts the live bar under the top bar and starts the polling loop
 *   renderTab(el)       the "Live market" screen (indices, global, watchlist, my movers)
 *   search(engine, q)   engines for the search sheet: live (Yahoo Finance), mf (mfapi.in), news (Google News), web (shortcuts)
 *   openQuote(sym, nm)  quote sheet with a live price, intraday chart, watchlist star and links to other sites
 *   paint()             writes the latest ticks into every [data-lq="SYMBOL"] element on screen
 * DP is the small bridge that app.js exposes (window.DP): network, sheets, toast, held symbols and applyQuotes().
 * Prices come from Yahoo Finance through the same network layer as the rest of the app (net.js), so a relay or a
 * custom proxy set in API keys is used automatically. Live bar / interval / watchlist live in localStorage (fp_live_v1).
 * 2.16.0: Indian commodities (window.Commodities, js/commodities.js): gold 999 ₹/10 g and silver 999 ₹/kg from IBJA
 * (fallback: COMEX GC=F / SI=F × USD/INR, marked approx), NCDEX pepper futures (all active contracts, auto-roll) and
 * Kochi spot. Synthetic symbols IN:GOLD, IN:SILVER, NCDEX:PEPPER:1..3 (contract slots, nearest first), NCDEX:PEPPER:SPOT.
 * Last commodity data is kept in localStorage fp_cx_v1 so a closed market still shows the last price with its time.
 * 2.16.0: the live bar scrolls by itself (marquee; cfg.marquee, cfg.speed), paused on hover / touch / drag / focus.
 */
(() => {
  'use strict';
  const C = window.Core;
  const KEY = 'fp_live_v1';
  const INDEX = [['^NSEI', 'NIFTY 50'], ['^BSESN', 'SENSEX'], ['^NSEBANK', 'BANK NIFTY'], ['^CNXIT', 'NIFTY IT'], ['NIFTY_MIDCAP_100.NS', 'MIDCAP 100'], ['^INDIAVIX', 'INDIA VIX']];
  const GLOBAL = [['USDINR=X', 'USD / INR'], ['GC=F', 'Gold (USD)'], ['SI=F', 'Silver (USD)'], ['CL=F', 'Crude oil'], ['^GSPC', 'S&P 500'], ['^IXIC', 'Nasdaq'], ['^N225', 'Nikkei 225'], ['BTC-USD', 'Bitcoin']];
  const BAR = ['^NSEI', '^BSESN', '^NSEBANK', '^INDIAVIX', 'USDINR=X', 'GC=F', 'CL=F'];
  const NAMES = {};
  INDEX.concat(GLOBAL).forEach(x => { NAMES[x[0]] = x[1]; });
  // 2.16.0 commodities: [cfg.cx key, symbol, ticker name]
  const X = window.Commodities;
  const CX_ITEMS = [['goldInr', 'IN:GOLD', 'Gold ₹/10g'], ['silverInr', 'IN:SILVER', 'Silver ₹/kg'], ['pepperFut', 'NCDEX:PEPPER:1', 'Pepper fut'], ['pepperSpot', 'NCDEX:PEPPER:SPOT', 'Pepper spot Kochi']];
  CX_ITEMS.forEach(x => { NAMES[x[1]] = x[2]; });
  NAMES['NCDEX:PEPPER:2'] = 'Pepper fut (next)'; NAMES['NCDEX:PEPPER:3'] = 'Pepper fut (far)';
  const CX_KEY = 'fp_cx_v1';
  const NCDEX_LIVE = 'https://www.ncdex.com/market-watch/live_quotes';
  const NCDEX_SPOT = 'https://ncdex.com/spotprices/csv_data';
  const IBJA = 'https://ibjarates.com/';
  const SPEEDS = { slow: 28, normal: 50, fast: 90 }; // marquee px per second
  const isCx = s => /^(IN|NCDEX):/.test(String(s || ''));
  const EVERY = [['auto', 'Auto'], ['10', '10 s'], ['30', '30 s'], ['60', '1 min'], ['300', '5 min']];
  const ENGINES = [['all', 'Everything', '🔍'], ['live', 'Live stocks', '📈'], ['mf', 'Mutual funds', '🧺'], ['news', 'News', '📰'], ['web', 'Web', '🌐']];
  const Q = {}; // symbol -> { price, prev, pct, series, time, dir, at, name, ... }
  let DP = null;
  let cfg = loadCfg();
  let timer = null;
  let busy = false;
  let fails = 0;
  let lastOk = 0;
  let lastErr = '';
  let rot = 0; // rotating batch of held stocks
  const pinned = {}; // symbols a sheet / search result needs right now -> expiry ms

  function loadCfg() {
    let c = {};
    try { c = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { c = {}; }
    const cx = c.cx && typeof c.cx === 'object' ? c.cx : {};
    const cxOn = {}; CX_ITEMS.forEach(x => { cxOn[x[0]] = cx[x[0]] !== false; }); // 2.16.0: each new ticker item, default on
    return { bar: c.bar !== false, every: c.every || 'auto', paused: !!c.paused, watch: Array.isArray(c.watch) ? c.watch.slice(0, 40) : [], held: c.held !== false, cx: cxOn, marquee: c.marquee !== false, marqueeForce: !!c.marqueeForce, speed: SPEEDS[c.speed] ? c.speed : 'normal' };
  }
  function saveCfg() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { } }
  const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
  const isNum = n => typeof n === 'number' && isFinite(n);

  // ---------------- number formats ----------------
  function fmt(n, sym) {
    if (!isNum(n)) return '—';
    if (isCx(sym)) return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const big = Math.abs(n) >= 1000;
    const d = 2;
    return n.toLocaleString('en-IN', { minimumFractionDigits: big ? 2 : d, maximumFractionDigits: 2 });
  }
  function fmtPct(p) { return isNum(p) ? `${p > 0 ? '+' : ''}${p.toFixed(2)}%` : '—'; }
  function fmtChg(a) { return isNum(a) ? `${a > 0 ? '+' : ''}${a.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : ''; }
  function nameOf(sym) { return (Q[sym] && Q[sym].label) || NAMES[sym] || (Q[sym] && Q[sym].name) || String(sym).replace(/\.(NS|BO)$/, ''); }
  function istStamp(ms) { if (!isNum(ms)) return ''; const d = new Date(ms + 5.5 * 3600000); const p = n => (n < 10 ? '0' : '') + n; return `${d.getUTCDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`; }
  function istTime(ms) { const d = new Date((ms || Date.now()) + 5.5 * 3600000); const p = n => (n < 10 ? '0' : '') + n; return `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`; }

  // ---------------- fetching ----------------
  function parseBatch(text) {
    const j = typeof text === 'string' ? JSON.parse(text) : text;
    const out = {};
    if (j && j.spark && j.spark.result) {
      j.spark.result.forEach(r => {
        const c = r.response && r.response[0]; if (!c) return;
        try { out[r.symbol] = C.parseYahooChart({ chart: { result: [c] } }); } catch (e) { }
      });
      return out;
    }
    return C.parseYahooSpark(j);
  }
  function fetchBatch(syms) {
    const qs = `symbols=${syms.map(encodeURIComponent).join(',')}&range=1d&interval=5m`;
    return DP.yahoo(`/v7/finance/spark?${qs}`).then(parseBatch).catch(() => DP.yahoo(`/v8/finance/spark?${qs}`).then(parseBatch));
  }
  function fetchChart(sym) {
    return DP.yahoo(`/v8/finance/chart/${encodeURIComponent(sym)}?range=1d&interval=5m`).then(t => C.parseYahooChart(t));
  }
  // 6.28: an index Upstox answered for keeps that price until its own interval passes; the Yahoo route
  // must not overwrite it on the next tick, or the ticker would quietly go back to another source.
  function setQuote(sym, rec) {
    if (!sym || !rec || !isNum(rec.price)) return;
    const o = Q[sym] || {};
    const prev = (isNum(rec.prevClose) && rec.prevClose > 0) ? rec.prevClose : o.prev;
    const n = { price: rec.price, prev: prev, chg: isNum(prev) ? rec.price - prev : NaN, pct: isNum(prev) ? (rec.price - prev) / prev * 100 : NaN,
      time: rec.time || Date.now(), at: Date.now(), src: 'upstox', name: o.name, label: o.label, series: o.series };
    if (isNum(o.price) && o.price !== rec.price) { n.dir = rec.price > o.price ? 1 : -1; n.fl = Date.now(); }
    Q[sym] = n;
    try { paint(); } catch (e) { }
  }
  function store(m) {
    const at = Date.now();
    Object.keys(m).forEach(s => {
      const q = m[s]; if (!q || !isNum(q.price)) return;
      const o = Q[s];
      if (o && o.src === 'upstox' && at - (+o.at || 0) < 120000) return;
      const prev = isNum(q.prevClose) && q.prevClose > 0 ? q.prevClose : (o ? o.prev : NaN);
      const n = { price: q.price, prev, chg: isNum(prev) ? q.price - prev : NaN, pct: isNum(prev) ? (q.price - prev) / prev * 100 : NaN, series: (q.series && q.series.length > 1) ? q.series.map(p => p[1]) : (o ? o.series : []), time: q.time, name: q.name || (o && o.name), hi: q.dayHigh, lo: q.dayLow, vol: q.volume, h52: q.high52, l52: q.low52, cur: q.currency, exch: q.exchange, at, dir: o ? o.dir : 0, fl: o ? o.fl : 0 };
      if (o && isNum(o.price) && n.price !== o.price) { n.dir = n.price > o.price ? 1 : -1; n.fl = at; }
      Q[s] = n;
    });
  }
  function coreSyms() {
    const set = {};
    BAR.concat(INDEX.map(x => x[0]), GLOBAL.map(x => x[0]), cfg.watch).forEach(s => { set[s] = 1; });
    const now = Date.now();
    Object.keys(pinned).forEach(s => { if (pinned[s] > now) set[s] = 1; else delete pinned[s]; });
    return Object.keys(set).filter(s => !isCx(s));
  }
  function pin(syms, ms) { const t = Date.now() + (ms || 120000); syms.forEach(s => { pinned[s] = t; }); }
  function heldBatch() {
    if (!cfg.held || !DP.heldSymbols) return [];
    const all = DP.heldSymbols();
    if (!all.length) return [];
    const start = (rot * 20) % all.length;
    rot++;
    return all.slice(start, start + 20);
  }
  function tick(force) {
    if (busy || !DP) return Promise.resolve();
    if (!force && (document.hidden || cfg.paused)) return Promise.resolve();
    busy = true; setStatus();
    if (typeof upxIndexSync === 'function') { try { upxIndexSync(force); } catch (e) { } }   // 6.28: indices from Upstox
    cxTick(force);
    const core = coreSyms();
    const jobs = [];
    for (let i = 0; i < core.length; i += 20) jobs.push({ syms: core.slice(i, i + 20), held: false });
    const held = heldBatch();
    if (held.length) jobs.push({ syms: held, held: true });
    let ok = 0;
    // one request at a time: keeps the free relay's per-minute budget for the rest of the app
    return jobs.reduce((p, job) => p.then(() => fetchBatch(job.syms).then(m => {
      store(m); ok++;
      if (job.held && DP.applyQuotes) DP.applyQuotes(m, job.syms);
    }, e => { lastErr = e && e.message || 'Network error'; })), Promise.resolve()).then(() => {
      busy = false;
      if (ok) { fails = 0; lastOk = Date.now(); lastErr = ''; } else fails++;
      applyCx(); paint(); setStatus(); schedule();
    });
  }
  function delay() {
    if (cfg.paused) return 0;
    let ms;
    if (cfg.every === 'auto') ms = (C.isMarketOpen() ? 20 : 300) * 1000; else ms = (+cfg.every || 30) * 1000;
    if (fails) ms = Math.min(300000, ms * Math.pow(2, Math.min(fails, 4)));
    return ms;
  }
  function schedule() {
    clearTimeout(timer); timer = null;
    const d = delay(); if (!d) return;
    timer = setTimeout(() => { if (C.isPollWindow()) tick(); else schedule(); }, d);
  }


  // ---------------- 2.16.0: Indian commodities (IBJA gold / silver, NCDEX pepper) ----------------
  let CX = loadCx();
  let cxBusy = false;
  function loadCx() {
    let c = {};
    try { c = JSON.parse(localStorage.getItem(CX_KEY) || '{}') || {}; } catch (e) { c = {}; }
    return { pepper: c.pepper && Array.isArray(c.pepper.rows) ? c.pepper : null, spot: c.spot || null, ibja: c.ibja || null, err: {} };
  }
  function saveCx() { try { localStorage.setItem(CX_KEY, JSON.stringify({ pepper: CX.pepper, spot: CX.spot, ibja: CX.ibja })); } catch (e) { } }
  function cxWanted() { return (cfg.bar && CX_ITEMS.some(x => cfg.cx[x[0]])) || !!$('#lqCx') || !!$('#mktHero'); } // 2.19.3: the Home hero ticker shows gold / silver too
  // own relay (relay/worker.js /proxy) when an API key carries one, else the public routes in net.js (custom proxy, r.jina.ai, allorigins)
  function cxGet(url, check) {
    const r = DP.relay ? DP.relay() : null;
    const pub = () => DP.get(url, { check });
    if (!r || !r.url) return pub();
    return fetch(`${r.url}/proxy?url=${encodeURIComponent(url)}`, { headers: r.token ? { 'X-Relay-Token': r.token } : {}, credentials: 'omit', cache: 'no-store' })
      .then(res => res.text().then(t => { if (!res.ok) throw new Error(`relay ${res.status}`); check(t); return t; })).catch(pub);
  }
  function due(at, ms) { return !at || Date.now() - at > ms; }
  function pepperEvery() {
    if (!X) return Infinity;
    if (X.ncdexOpen()) return 120000;                                                          // every 2 min while NCDEX trades
    return CX.pepper && CX.pepper.at > X.lastSessionClose() + 15 * 60000 ? 3600000 : 0;        // once after the close, then hourly
  }
  function cxTick(force) {
    if (!X || cxBusy || !DP || !cxWanted()) return Promise.resolve();
    const jobs = [];
    const wantPepper = cfg.cx.pepperFut || cfg.cx.pepperSpot || !!$('#lqCx');
    const wantMetal = cfg.cx.goldInr || cfg.cx.silverInr || !!$('#lqCx') || !!$('#mktHero');
    if (wantMetal && due(CX.ibja && CX.ibja.at, 1800000)) {
      jobs.push(() => cxGet(IBJA, t => { X.parseIbja(t); }).then(t => {
        CX.ibja = Object.assign(X.parseIbja(t), { at: Date.now() }); delete CX.err.ibja;
      }, e => { CX.err.ibja = e.message || 'IBJA unreachable'; }));
    }
    if (wantPepper && (force ? due(CX.pepper && CX.pepper.at, 60000) : due(CX.pepper && CX.pepper.at, pepperEvery()))) {
      jobs.push(() => cxGet(NCDEX_LIVE, t => { if (!X.parseNcdexLive(t, 'PEPPER').length) throw new Error('NCDEX: no PEPPER rows'); }).then(t => {
        CX.pepper = { rows: X.parseNcdexLive(t, 'PEPPER'), at: Date.now() }; delete CX.err.pepper;
      }, e => { CX.err.pepper = e.message || 'NCDEX unreachable'; }));
    }
    // spot CSV: only when the live page gave no Kochi spot, every 30 min
    const liveSpot = CX.pepper && CX.pepper.rows.some(r => isNum(r.spot));
    if (wantPepper && !liveSpot && due(CX.spot && CX.spot.at, 1800000)) {
      jobs.push(() => cxGet(NCDEX_SPOT, t => { if (!X.parseNcdexSpotCsv(t, 'PEPPER', 'Kochi')) throw new Error('NCDEX spot: no PEPPER Kochi row'); }).then(t => {
        CX.spot = Object.assign(X.parseNcdexSpotCsv(t, 'PEPPER', 'Kochi'), { at: Date.now() }); delete CX.err.spot;
      }, e => { CX.err.spot = e.message || 'NCDEX spot unreachable'; }));
    }
    if (!jobs.length) return Promise.resolve();
    cxBusy = true;
    return jobs.reduce((p, j) => p.then(j), Promise.resolve()).then(() => { cxBusy = false; saveCx(); applyCx(); paint(); renderCxBox(); });
  }
  function setQ(s, n) {
    const o = Q[s], at = Date.now();
    n = Object.assign({ series: [], at, dir: o ? o.dir : 0, fl: o ? o.fl : 0 }, n);
    n.chg = isNum(n.chg) ? n.chg : (isNum(n.prev) && n.prev > 0 ? n.price - n.prev : NaN);
    n.pct = isNum(n.pct) ? n.pct : (isNum(n.prev) && n.prev > 0 ? (n.price - n.prev) / n.prev * 100 : NaN);
    if (o && isNum(o.price) && n.price !== o.price) { n.dir = n.price > o.price ? 1 : -1; n.fl = at; }
    Q[s] = n;
  }
  function metal(sym, key, yahoo, unit, label) {
    const ib = CX.ibja && CX.ibja[key];
    if (ib && isNum(ib.price)) {
      setQ(sym, { price: ib.price, prev: ib.prev, label, cur: 'INR', exch: 'IBJA', src: `IBJA ${key === 'gold' ? 'gold 999' : 'silver 999'} rate${ib.session ? ` (${ib.session})` : ''}`, date: ib.date, prevDate: ib.prevDate, time: CX.ibja.at, approx: false, unit });
      return;
    }
    const u = Q[yahoo], fx = Q['USDINR=X'];
    if (!u || !fx || !isNum(u.price) || !isNum(fx.price)) return;
    const price = X.derivedInr(u.price, fx.price, unit), prev = X.derivedInr(u.prev, fx.prev, unit);
    setQ(sym, { price, prev, label: `${label} ≈`, cur: 'INR', exch: 'COMEX × USD/INR', src: 'approx (intl × USD/INR), without import duty / GST', time: u.time, approx: true, unit });
  }
  function applyCx() {
    if (!X) return;
    metal('IN:GOLD', 'gold', 'GC=F', '10g', 'Gold ₹/10g');
    metal('IN:SILVER', 'silver', 'SI=F', 'kg', 'Silver ₹/kg');
    const now = Date.now(), open = X.ncdexOpen(now);
    if (CX.pepper) {
      const act = X.activeContracts(CX.pepper.rows, now); // auto-roll: an expired month drops out, the next one moves up
      const asOf = open ? CX.pepper.at : Math.min(CX.pepper.at, X.lastSessionClose(now));
      for (let i = 0; i < 3; i++) {
        const s = `NCDEX:PEPPER:${i + 1}`, r = act[i];
        if (!r) { delete Q[s]; continue; }
        setQ(s, { price: r.ltp, prev: r.close, chg: r.chg, pct: r.pct, label: `Pepper ${X.monthLabel(r.expiry)} fut`, cur: 'INR', exch: 'NCDEX', src: 'NCDEX live quotes', time: asOf, closed: !open, expiry: r.expiry, hi: r.high, lo: r.low, open: r.open, atp: r.atp, oi: r.oi, bid: r.bid, ask: r.ask, unit: 'kg' });
      }
    }
    let spot = null;
    const lr = CX.pepper && CX.pepper.rows.filter(r => isNum(r.spot))[0];
    if (lr) spot = { price: lr.spot, time: lr.spotTime, src: 'NCDEX live quotes (spot column)' };
    if (CX.spot && isNum(CX.spot.price) && (!spot || !(spot.time >= CX.spot.time))) spot = { price: CX.spot.price, time: CX.spot.time, src: 'NCDEX spot prices CSV' };
    if (spot) setQ('NCDEX:PEPPER:SPOT', { price: spot.price, prev: NaN, label: 'Pepper spot Kochi', cur: 'INR', exch: 'NCDEX spot', src: spot.src, time: spot.time, closed: !open, spot: true, unit: 'kg' });
  }
  function cxNote() {
    const open = X && X.ncdexOpen();
    const p = Q['NCDEX:PEPPER:1'];
    return `NCDEX trades Mon–Fri 10:00–17:00 IST · ${open ? 'open now' : `closed now${p ? `, last price as of ${istStamp(p.time)} IST` : ''}`}.`;
  }
  function cxSyms() {
    const out = ['IN:GOLD', 'IN:SILVER'];
    for (let i = 1; i <= 3; i++) if (i === 1 || Q[`NCDEX:PEPPER:${i}`]) out.push(`NCDEX:PEPPER:${i}`);
    out.push('NCDEX:PEPPER:SPOT');
    return out;
  }
  function renderCxBox() {
    const box = $('#lqCx'); if (!box) return;
    const syms = cxSyms(), sig = syms.join();
    if (box.getAttribute('data-sig') !== sig) { box.setAttribute('data-sig', sig); box.innerHTML = `<div class="lq-tiles">${syms.map(tileHtml).join('')}</div>`; bindRows(box); }
    const n = $('#lqCxNote'); if (n) n.textContent = cxNote();
    const errs = Object.keys(CX.err).map(k => CX.err[k]);
    const e = $('#lqCxErr'); if (e) e.textContent = errs.length ? `Could not refresh: ${errs.join(' · ')} The last saved prices are shown, marked ⚠ Old with the time they were saved.` : '';
  }
  function openCx(sym) {
    DP.openSheet(nameOf(sym), body => {
      const draw = () => {
        const q = Q[sym] || {};
        const row = (k, v) => (v === undefined || v === null || v === '' || (typeof v === 'number' && !isNum(v)) ? '' : `<div><small>${esc(k)}</small><b>${esc(typeof v === 'number' ? fmt(v, sym) : v)}</b></div>`);
        const nc = /^NCDEX/.test(sym);
        const links = nc ? [['NCDEX live quotes', NCDEX_LIVE], ['NCDEX Pepper', 'https://www.ncdex.com/products/PEPPER'], ['NCDEX spot prices', 'https://www.ncdex.com/market-watch/spot_prices']] : [['IBJA rates', IBJA], ['MCX', 'https://www.mcxindia.com/'], [`Yahoo: ${(sym === 'IN:GOLD' ? 'GC=F' : 'SI=F')}`, `https://finance.yahoo.com/quote/${sym === 'IN:GOLD' ? 'GC%3DF' : 'SI%3DF'}`]];
        body.innerHTML = `<div class="card"><div class="lq-big" data-lq="${esc(sym)}"><b class="lq-p">${esc(fmt(q.price, sym))}</b><span class="lq-a">${esc(fmtChg(q.chg))}</span> <span class="lq-c">${q.spot ? '' : esc(fmtPct(q.pct))}</span><small class="muted">${q.unit === '10g' ? 'per 10 g' : 'per kg'}</small></div>
          <div class="lq-stats">${row('Previous', q.prev)}${row('Open', q.open)}${row('Day high', q.hi)}${row('Day low', q.lo)}${row('Avg traded', q.atp)}${row('Best buy', q.bid)}${row('Best sell', q.ask)}${isNum(q.oi) ? `<div><small>Open interest</small><b>${esc(q.oi.toLocaleString('en-IN'))}</b></div>` : ''}${q.expiry ? row('Expiry', C.fmtDate ? C.fmtDate(q.expiry) : q.expiry) : ''}${q.date ? row('Rate date', C.fmtDate ? C.fmtDate(q.date) : q.date) : ''}${q.time ? row('As of (IST)', istStamp(q.time)) : ''}</div>
          <p class="hint">Source: ${esc(q.src || '—')}.${nc ? ` ${esc(cxNote())}` : ' IBJA publishes its rate twice on working days (about noon and 5 pm); it includes no GST.'}${q.approx ? ' This is an approximate figure: IBJA could not be reached, so it is the international price converted at today’s USD/INR.' : ''}</p></div>
          <div class="card"><h3>Open on another site</h3><div class="lq-links">${links.map(l => `<a class="chip" target="_blank" rel="noopener noreferrer" href="${esc(l[1])}">${esc(l[0])} ↗</a>`).join('')}</div></div>`;
      };
      draw();
      cxTick(true).then(() => { if (document.body.contains(body)) draw(); });
    }, '', { size: 'wide' });
  }

  // ---------------- 2.16.0: ticker settings (Settings › Live ticker, and the Live market screen) ----------------
  function tickerSettingsHtml() {
    const sw = (id, on, title, hint) => `<div class="row between toggle-row" style="margin-top:10px"><div><b>${title}</b>${hint ? `<div class="hint">${hint}</div>` : ''}</div><label class="switch"><input type="checkbox" data-tk="${id}" ${on ? 'checked' : ''}><span></span></label></div>`;
    let x = sw('bar', cfg.bar, 'Live bar under the top bar', 'Nifty, Sensex, Bank Nifty, VIX, USD/INR, gold, crude, your watchlist and the items below on every screen.');
    x += sw('marquee', cfg.marquee, 'Moving ticker', 'Scrolls right to left like an exchange ticker. Touch, hover or drag to stop it; it carries on when you let go.');
    if (reducedMotion()) {
      x += `<div class="card soft hint" style="margin:8px 0 0">Your phone tells apps to keep animations off (Android: Settings > Accessibility > Remove animations, or Battery saver), so the ticker stays still. You can still drag it sideways by hand.${(cfg.marqueeForce ? '' : ' Turn on the switch below to scroll it anyway.')}</div>`;
      x += sw('marqueeForce', cfg.marqueeForce, 'Scroll the ticker even so', 'Overrides the phone setting for this ticker only. Nothing else in the app changes.');
    }
    x += `<div class="seg lq-every" role="group" aria-label="Ticker speed" style="margin-top:8px">${[['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']].map(e => `<button type="button" data-tks="${e[0]}" class="${cfg.speed === e[0] ? 'on' : ''}">${e[1]}</button>`).join('')}</div>`;
    x += '<div class="gs-h" style="margin-top:12px">Commodities in the ticker</div>';
    x += sw('cx.goldInr', cfg.cx.goldInr, 'Gold ₹ per 10 g', 'IBJA 999 rate; if IBJA is unreachable, the international price × USD/INR (marked ≈).');
    x += sw('cx.silverInr', cfg.cx.silverInr, 'Silver ₹ per kg', 'IBJA 999 rate; same fallback.');
    x += sw('cx.pepperFut', cfg.cx.pepperFut, 'Pepper futures (NCDEX)', 'Nearest month; moves to the next month by itself after expiry.');
    x += sw('cx.pepperSpot', cfg.cx.pepperSpot, 'Pepper spot Kochi (NCDEX)', '');
    return x;
  }
  function bindTickerSettings(root, after) {
    $$('[data-tk]', root).forEach(b => {
      b.onchange = function () {
        const k = b.getAttribute('data-tk');
        if (k.indexOf('cx.') === 0) cfg.cx[k.slice(3)] = this.checked; else cfg[k] = this.checked;
        saveCfg(); mountBar(); cxTick(false);
        if (after) after();
      };
    });
    $$('[data-tks]', root).forEach(b => { b.onclick = () => { cfg.speed = b.getAttribute('data-tks'); saveCfg(); $$('[data-tks]', root).forEach(x => x.classList.toggle('on', x === b)); }; });
  }
  function openTickerSettings() {
    DP.openSheet('Live ticker', body => {
      // 6.23: the strip holds the indices and commodities ticked below, plus anything he put on his watch list. His
      // holdings are not in it, and the sheet says so once instead of leaving the strip looking short of something.
      const mine = (cfg.watch || []).length;
      const line = mine ? `Your strip: the indices and commodities ticked below, and ${mine} of your own watched stock${mine > 1 ? 's' : ''}. Your holdings are not in the strip unless you add one to the watch list.`
                        : 'Your strip: the indices and commodities ticked below. Your holdings are not in the strip; add any stock to the watch list and it joins.';
      body.innerHTML = `<div class="card">${tickerSettingsHtml()}</div><p class="hint">${esc(line)}</p><p class="hint">Gold & silver: IBJA. Pepper: NCDEX (Mon–Fri 10:00–17:00 IST; outside those hours the last price is shown with its time).</p>`;
      bindTickerSettings(body);
    });
  }

  // ---------------- 2.16.0: moving ticker (marquee) ----------------
  // offset moves right-to-left at SPEEDS px/s and wraps at the width of one copy of the chips, so the repeat is seamless.
  function mqStep(off, dtMs, pxPerSec, w) {
    if (!(w > 0)) return off;
    const n = off + pxPerSec * Math.max(0, dtMs) / 1000;
    return ((n % w) + w) % w;
  }
  function mqWrap(off, w) { return w > 0 ? ((off % w) + w) % w : off; }
  const MQ = { on: false, off: 0, w: 0, hold: 0, raf: 0, last: 0, drag: null, moved: false, resume: 0 };
  function reducedMotion() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function mqMeasure() {
    const run = $('#liveBar .lb-run'); if (!run) { MQ.w = 0; return; }
    const first = run.querySelector('.lb-chip'), dup = run.querySelector('.lb-chip[data-copy="1"]');
    MQ.w = first && dup ? dup.offsetLeft - first.offsetLeft : 0;
    MQ.off = mqWrap(MQ.off, MQ.w);
  }
  function mqApply() { const run = $('#liveBar .lb-run'); if (run) run.style.transform = `translate3d(${(-MQ.off).toFixed(2)}px,0,0)`; }
  function mqFrame(t) {
    MQ.raf = 0;
    if (!mqActive()) return;
    const dt = MQ.last ? Math.min(64, t - MQ.last) : 0; MQ.last = t;
    if (!MQ.hold && !MQ.drag && !document.hidden) { MQ.off = mqStep(MQ.off, dt, SPEEDS[cfg.speed] || SPEEDS.normal, MQ.w); mqApply(); }
    MQ.raf = requestAnimationFrame(mqFrame);
  }
  // 7.105: the strip asked for a frame every 16 ms for ever - sixty a second with nothing moving, which on a slower
  // machine shows up as the whole page flickering. A frame is now scheduled only while the strip is actually moving:
  // on, not held, not dragged, tab visible, strip on screen, and motion not reduced. Everything that can stop it calls
  // mqStart() again when it is allowed to move.
  function mqActive() {
    // 7.106: and never while the strip has no measured width - that is the case where it cannot move at all, and the old
    // loop kept asking for frames sixty times a second to move it by nothing. On his machine the strip is in a layout
    // where the measure comes back zero, so the loop ran flat out with a frozen bar.
    // 7.202: respect cfg.marqueeForce so the "Scroll the ticker even so" switch actually runs the marquee.
    return !!(MQ.on && MQ.w > 0 && !MQ.hold && !MQ.drag && !document.hidden && MQ.visible !== false && (cfg.marqueeForce || !reducedMotion()));
  }
  function mqStart() { if (!MQ.raf && mqActive() && typeof requestAnimationFrame === 'function') { MQ.last = 0; MQ.raf = requestAnimationFrame(mqFrame); } }
  function mqStop() { if (MQ.raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(MQ.raf); MQ.raf = 0; }
  function mqCopies(track, html) {
    // need = total copies (the original + data-copy 1..need-1): always >= 2 so data-copy="1" exists for mqMeasure()
    const run = $('.lb-run', track); if (!run) return;
    const one = run.querySelector('.lb-chip[data-copy="1"]') ? null : run.scrollWidth;
    const w = one || MQ.w || run.scrollWidth;
    const need = Math.max(2, Math.ceil(track.clientWidth / Math.max(1, w)) + 1);
    let have = 0; $$('.lb-chip', run).forEach(c => { const k = +(c.getAttribute('data-copy') || 0); if (k > have) have = k; });
    for (let k = have + 1; k < need; k++) run.insertAdjacentHTML('beforeend', html.replace(/<button type="button" class="lb-chip"/g, `<button type="button" class="lb-chip" data-copy="${k}" aria-hidden="true" tabindex="-1"`));
  }
  function mqBind(track, html) {
    const holdOn = () => { MQ.hold++; clearTimeout(MQ.resume); };
    const holdOff = ms => { clearTimeout(MQ.resume); MQ.resume = setTimeout(() => { MQ.hold = 0; MQ.last = 0; mqStart(); }, ms || 0); };
    track.addEventListener('mouseenter', () => { MQ.hold = Math.max(MQ.hold, 1); clearTimeout(MQ.resume); });
    track.addEventListener('mouseleave', () => { if (!MQ.drag) holdOff(0); });
    track.addEventListener('focusin', holdOn);
    track.addEventListener('focusout', () => holdOff(800));
    track.addEventListener('pointerdown', e => { if (e.button > 0) return; MQ.hold = Math.max(MQ.hold, 1); clearTimeout(MQ.resume); MQ.drag = { x: e.clientX, off: MQ.off, id: e.pointerId, type: e.pointerType }; MQ.moved = false; });
    track.addEventListener('pointermove', e => {
      const d = MQ.drag; if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x;
      if (!MQ.moved && Math.abs(dx) > 6) { MQ.moved = true; try { track.setPointerCapture(e.pointerId); } catch (er) { } track.classList.add('dragging'); }
      if (MQ.moved) { MQ.off = mqWrap(d.off - dx, MQ.w); mqApply(); }
    });
    const end = e => {
      const d = MQ.drag; if (!d || d.id !== e.pointerId) return;
      MQ.drag = null; track.classList.remove('dragging');
      if (d.type !== 'mouse') holdOff(1500); // touch / pen: carry on 1.5 s after release; a mouse resumes when it leaves the bar
      else mqStart();
    };
    track.addEventListener('pointerup', end); track.addEventListener('pointercancel', end);
    track.addEventListener('click', e => { if (MQ.moved) { e.preventDefault(); e.stopPropagation(); MQ.moved = false; } }, true); // a drag is not a tap
    track.addEventListener('wheel', e => { const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : (e.shiftKey ? e.deltaY : 0); if (!d) return; e.preventDefault(); MQ.off = mqWrap(MQ.off + d, MQ.w); mqApply(); MQ.hold = Math.max(MQ.hold, 1); holdOff(1500); }, { passive: false });
    if (typeof ResizeObserver === 'function') { const ro = new ResizeObserver(() => { mqCopies(track, html); mqMeasure(); mqApply(); mqStart(); }); ro.observe(track); }
    // 7.105: nothing is drawn while the strip is off the screen or the tab is hidden
    if (typeof IntersectionObserver === 'function') {
      try {
        const io = new IntersectionObserver(es => { es.forEach(e => { MQ.visible = e.isIntersecting; }); if (MQ.visible !== false) { mqMeasure(); mqApply(); } if (mqActive()) mqStart(); else mqStop(); });
        io.observe(track);
      } catch (e) { }
    }
    window.addEventListener('blur', () => { MQ.drag = null; MQ.hold = 0; clearTimeout(MQ.resume); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) mqStop(); else { MQ.drag = null; MQ.hold = 0; mqMeasure(); mqStart(); } });
  }

  // ---------------- painting (no re-render: only text / classes change, so scroll and taps survive) ----------------
  function sparkPath(vals, w, h) {
    if (!vals || vals.length < 2) return '';
    const n = vals.length, step = Math.max(1, Math.floor(n / 60));
    const v = vals.filter((x, i) => i % step === 0 || i === n - 1);
    let lo = Infinity, hi = -Infinity;
    v.forEach(x => { if (x < lo) lo = x; if (x > hi) hi = x; });
    const r = hi - lo || 1;
    return v.map((x, i) => `${i ? 'L' : 'M'}${(i / (v.length - 1) * w).toFixed(1)} ${(h - 2 - (x - lo) / r * (h - 4)).toFixed(1)}`).join('');
  }
  // 4.19: a commodity whose last refresh failed keeps its last saved price, now marked "⚠ Old" with its time
  function cxStale(s) {
    if (!CX || !CX.err) return false;
    if (s === 'NCDEX:PEPPER:SPOT') return !!(CX.err.spot || CX.err.pepper);
    if (/^NCDEX:PEPPER:/.test(s)) return !!CX.err.pepper;
    if (s === 'IN:GOLD' || s === 'IN:SILVER') return !!CX.err.ibja && !(Q[s] && Q[s].approx);
    return false;
  }
  // 7.140: the Live market card kept its own live quote for an index while the strip on the same screen showed the
  // official close, so SENSEX read two different levels and two different changes side by side. For the six indices the
  // card now takes the same CACHE.indices quote the strip and Home use; every other symbol is untouched.
  function idxCanon(s) {
    if (!INDEX.some(x => { return x[0] === s; })) return null;
    const c = (typeof CACHE !== 'undefined' && CACHE) ? CACHE.indices : null;
    const q = c && c.q && c.q[s];
    return (q && isNum(q.price)) ? q : null;
  }
  function paintEl(el) {
    const s = el.getAttribute('data-lq');
    let q = Q[s];
    const cq = idxCanon(s);
    if (cq) {
      const prev = (isNum(cq.prevClose) && cq.prevClose > 0) ? cq.prevClose : (q ? q.prev : NaN);
      q = Object.assign({}, q || {}, { price: cq.price, prev: prev,
        chg: isNum(prev) ? cq.price - prev : (q ? q.chg : NaN),
        pct: isNum(prev) ? (cq.price - prev) / prev * 100 : (q ? q.pct : NaN),
        time: cq.time || (q ? q.time : 0), src: cq.src || (q ? q.src : '') });
    }
    if (!q) return;
    const up = q.pct > 0, dn = q.pct < 0;
    const vix = s === '^INDIAVIX';
    const good = vix ? dn : up, bad = vix ? up : dn;
    el.classList.toggle('lq-up', good); el.classList.toggle('lq-dn', bad);
    const p = $('.lq-p', el); if (p) p.textContent = fmt(q.price, s);
    const c = $('.lq-c', el); if (c) c.textContent = q.spot && !isNum(q.pct) ? '' : `${fmtPct(q.pct)}`;
    if (q.label) { const nm = $('.lb-n, .lq-name', el); if (nm && nm.textContent !== q.label) nm.textContent = q.label; }
    const stale = cxStale(s); el.classList.toggle('lq-stale', stale);
    const w = $('.lb-t, .lq-when', el);
    if (w) { const chip = w.classList.contains('lb-t'); w.textContent = stale ? `⚠ Old${isNum(q.time) || q.time ? ' · ' + istStamp(q.time) : ''}` : q.closed ? istStamp(q.time) : q.approx ? (chip ? '' : 'approx · intl × USD/INR') : (q.date && !chip ? `IBJA ${q.date.slice(8)}/${q.date.slice(5, 7)}` : ''); }
    const a = $('.lq-a', el); if (a) a.textContent = fmtChg(q.chg);
    const sp = $('.lq-sp path', el); if (sp) sp.setAttribute('d', sparkPath(q.series, 100, 28));
    const t = $('.lq-t', el); if (t) t.textContent = istTime(q.time);
    if (q.fl && Date.now() - q.fl < 1200 && el.getAttribute('data-fl') !== String(q.fl)) {
      el.setAttribute('data-fl', String(q.fl));
      el.classList.remove('fl-up', 'fl-dn'); void el.offsetWidth;
      el.classList.add(q.dir > 0 ? 'fl-up' : 'fl-dn');
    }
  }
  function paint() {
    $$('[data-lq]').forEach(paintEl); movers(); if (MQ.on) { mqMeasure(); mqStart(); }
    try { if (typeof CustomEvent === 'function' && document.dispatchEvent) document.dispatchEvent(new CustomEvent('market:paint')); } catch (e) { } // 2.19.3: Home hero ticker
  }

  // ---------------- status ----------------
  function stateInfo() {
    if (cfg.paused) return ['paused', '⏸ Paused'];
    if (busy && !lastOk) return ['wait', 'Connecting…'];
    if (fails >= 2 && Date.now() - lastOk > 120000) return ['err', '⚠ Reconnecting'];
    return C.isMarketOpen() ? ['live', '● LIVE'] : ['closed', '○ Market closed'];
  }
  function setStatus() {
    const st = stateInfo();
    $$('.lq-status').forEach(el => {
      el.textContent = st[1];
      ['st-live', 'st-closed', 'st-wait', 'st-paused', 'st-err'].forEach(c => { el.classList.remove(c); });
      el.classList.add('lq-status', `st-${st[0]}`); el.classList.toggle('busy', busy);
    });
    $$('.lq-updated').forEach(el => { el.textContent = lastOk ? `Updated ${istTime(lastOk)} IST` : (lastErr ? lastErr : 'Waiting for first update'); });
    const bar = $('#liveBar'); if (bar) { bar.setAttribute('data-st', st[0]); }
  }

  // ---------------- live bar ----------------
  function chipHtml(s) {
    return `<button type="button" class="lb-chip" data-lq="${esc(s)}" data-open="${esc(s)}" aria-label="${esc(nameOf(s))}"><span class="lb-n">${esc(nameOf(s))}</span><span class="lb-p lq-p">—</span><span class="lb-c lq-c"></span>${isCx(s) ? '<span class="lb-t"></span>' : ''}</button>`;
  }
  function barItems() {
    const cx = CX_ITEMS.filter(x => cfg.cx[x[0]]).map(x => x[1]);
    const out = [], seen = {};
    BAR.slice(0, 4).concat(cfg.watch.slice(0, 4), BAR.slice(4), cx).forEach(s => { if (!seen[s]) { seen[s] = 1; out.push(s); } });
    return out;
  }
  function mountBar() {
    let bar = $('#liveBar');
    if (!cfg.bar) { if (bar) bar.remove(); document.body.classList.remove('has-livebar'); return; }
    if (!bar) {
      const top = $('.topbar'); if (!top || !top.parentNode) return;
      bar = document.createElement('div'); bar.id = 'liveBar'; bar.className = 'livebar'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Live market ticker');
      top.parentNode.insertBefore(bar, top.nextSibling);
    }
    const items = barItems();
    const my = window.MyShares, html = (my && my.view() === 'mine' ? '' : items.map(chipHtml).join('')) + (my ? my.html() : '');
    mqStop();
    MQ.hold = 0; MQ.drag = null; MQ.visible = true; clearTimeout(MQ.resume);
    // 6.20: the phone's "reduce motion" setting freezes the ticker by default. He can override it explicitly,
    // and the bar says so in Settings > Live ticker, instead of looking broken.
    document.documentElement.classList.toggle('mq-force', !!(cfg.marquee && cfg.marqueeForce));
    MQ.on = cfg.marquee && (cfg.marqueeForce || !reducedMotion());
    bar.innerHTML = `<button type="button" class="lb-live lq-status" aria-label="Open live market">…</button><div class="lb-track${MQ.on ? ' lb-mq' : ''}" ${MQ.on ? 'aria-live="off"' : ''}><div class="lb-run">${html}</div></div>`;
    bar.classList.toggle('mq', MQ.on);
    document.body.classList.add('has-livebar');
    $('.lb-live', bar).onclick = () => { DP.setTab('market'); };
    const track = $('.lb-track', bar);
    if (MQ.on) { mqCopies(track, html); mqBind(track, html); }
    // one delegated handler: covers the repeated copies too
    track.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.lb-chip'); if (b && b.getAttribute('data-open')) openQuote(b.getAttribute('data-open')); });
    paint(); setStatus();
    if (MQ.on) {
      mqMeasure(); mqApply(); mqStart();
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => { mqCopies(track, html); mqMeasure(); mqApply(); mqStart(); });
      }
    }
  }

  // ---------------- Market tab ----------------
  function rowHtml(s, opts = {}) {
    return `<div class="lq-row"><button type="button" class="lq" data-lq="${esc(s)}" data-open="${esc(s)}"><span class="lq-nm"><b>${esc(opts.name || nameOf(s))}</b><small class="lq-t"></small></span><svg class="lq-sp" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><path d="" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg><span class="lq-px"><b class="lq-p">—</b><small><span class="lq-a"></span> <span class="lq-c"></span></small></span></button>${opts.remove ? `<button type="button" class="lq-x" data-rm="${esc(s)}" aria-label="Remove ${esc(nameOf(s))} from watchlist">✕</button>` : ''}</div>`;
  }
  function tileHtml(s) {
    return `<button type="button" class="lq-tile" data-lq="${esc(s)}" data-open="${esc(s)}"><small class="lq-name">${esc(nameOf(s))}</small><b class="lq-p">—</b><span class="lq-c"></span>${isCx(s) ? '<small class="lq-when muted"></small>' : ''}<svg class="lq-sp" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><path d="" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg></button>`;
  }
  function movers() {
    const box = $('#lqMovers'); if (!box || !DP || !DP.heldQuotes) return;
    const list = DP.heldQuotes().filter(x => isNum(x.pct));
    if (!list.length) { box.innerHTML = '<p class="hint">Add stocks to a folder and they show up here, updating live while the market is open.</p>'; return; }
    list.sort((a, b) => b.pct - a.pct);
    const top = list.filter(x => x.pct > 0).slice(0, 5), low = list.slice().reverse().filter(x => x.pct < 0).slice(0, 5);
    const row = x => `<button type="button" class="lq-mv" data-held="${esc(x.sym)}"><span><b>${esc(x.name)}</b><small>₹${esc(fmt(x.price))}</small></span><span class="${x.pct >= 0 ? 'gain' : 'loss'}">${fmtPct(x.pct)}</span></button>`;
    const sig = top.concat(low).map(x => x.sym + x.price).join('|');
    if (box.getAttribute('data-sig') === sig) return;
    box.setAttribute('data-sig', sig);
    box.innerHTML = `<div class="lq-mvcols"><div><div class="gs-h">Gainers</div>${top.map(row).join('') || '<small class="muted">None</small>'}</div><div><div class="gs-h">Losers</div>${low.map(row).join('') || '<small class="muted">None</small>'}</div></div>`;
    $$('[data-held]', box).forEach(b => { b.onclick = () => { DP.openHolding(b.getAttribute('data-held')); }; });
  }
  function bindRows(root) {
    $$('[data-open]', root).forEach(b => { b.onclick = () => { openQuote(b.getAttribute('data-open')); }; });
    $$('[data-rm]', root).forEach(b => { b.onclick = () => { unwatch(b.getAttribute('data-rm')); renderTab($('#main')); }; });
  }
  function renderTab(el) {
    const wl = cfg.watch;
    let x = '<div class="live-page">';
    x += `<div class="card lq-head"><div class="row between"><div><span class="lq-status st-wait">…</span><div class="lq-updated hint" style="margin:4px 0 0"></div></div><div class="row" style="gap:6px"><button type="button" class="btn sm ghost" id="lqNow">↻ Now</button><button type="button" class="btn sm ${cfg.paused ? '' : 'ghost'}" id="lqPause">${cfg.paused ? '▶ Resume' : '⏸ Pause'}</button></div></div>`;
    x += `<div class="seg lq-every" id="lqEvery" role="group" aria-label="Update interval">${EVERY.map(e => `<button type="button" data-ev="${e[0]}" class="${cfg.every === e[0] ? 'on' : ''}">${e[1]}</button>`).join('')}</div>`;
    x += `<p class="hint" style="margin:8px 0 0">Auto = every 20 s while NSE is open, every 5 min otherwise. Updates pause when the app is in the background. A faster interval needs your own proxy (Menu › API keys); the free relay may slow down.</p></div>`;
    x += `<button type="button" class="lq-search" id="lqSearch"><span>🔎</span><span class="grow">Search stocks, funds, news, other sites…</span><kbd>Ctrl K</kbd></button>`;
    x += `<div class="card"><h3>Indian indices</h3><div class="lq-tiles">${INDEX.map(i => tileHtml(i[0])).join('')}</div></div>`;
    x += `<div class="card"><div class="row between"><h3 style="margin:0">⭐ Watchlist</h3><button type="button" class="btn sm ghost" id="lqAdd">＋ Add</button></div><div id="lqWl" class="mt">${wl.length ? wl.map(s => rowHtml(s, { remove: true })).join('') : '<p class="hint">Star any stock, index or fund price to keep it here. Tap ＋ Add to search NSE / BSE / world markets.</p>'}</div></div>`;
    x += `<div class="card"><h3>📊 My stocks · today</h3><div id="lqMovers"></div></div>`;
    x += `<div class="card"><h3>🌾 Commodities · India</h3><div id="lqCx"></div><p class="hint" id="lqCxNote" style="margin:8px 0 0"></p><p class="hint loss" id="lqCxErr" style="margin:4px 0 0"></p><p class="hint" style="margin:4px 0 0">Gold 999 ₹ per 10 g and silver 999 ₹ per kg: IBJA rate (≈ = international price × USD/INR when IBJA cannot be reached). Pepper: NCDEX futures, ₹ per kg, and Kochi spot.</p></div>`;
    x += `<div class="card"><h3>🌍 World &amp; commodities</h3><div class="lq-tiles">${GLOBAL.map(i => tileHtml(i[0])).join('')}</div></div>`;
    x += `<div class="card">${tickerSettingsHtml()}`;
    x += `<div class="row between toggle-row" style="margin-top:10px"><div><b>Keep my holdings live</b><div class="hint">Refreshes prices of your stocks in rotating batches of 20 and updates Home, Stocks and Holdings.</div></div><label class="switch"><input type="checkbox" id="lqHeld" ${cfg.held ? 'checked' : ''}><span></span></label></div></div>`;
    x += '<p class="hint" style="text-align:center">Quotes: Yahoo Finance, usually 0–15 min delayed on NSE / BSE. Gold / silver ₹: IBJA. Pepper: NCDEX. For information only, not investment advice.</p></div>';
    el.innerHTML = x;
    bindRows(el);
    $('#lqNow', el).onclick = () => { tick(true); };
    $('#lqPause', el).onclick = () => { cfg.paused = !cfg.paused; saveCfg(); if (cfg.paused) { clearTimeout(timer); } else tick(true); renderTab(el); };
    $$('#lqEvery [data-ev]', el).forEach(b => { b.onclick = () => { cfg.every = b.getAttribute('data-ev'); saveCfg(); fails = 0; schedule(); renderTab(el); }; });
    $('#lqSearch', el).onclick = () => { DP.openSearch('', 'live'); };
    $('#lqAdd', el).onclick = () => { DP.openSearch('', 'live'); };
    bindTickerSettings(el);
    renderCxBox(); cxTick(false);
    $('#lqHeld', el).onchange = function () { cfg.held = this.checked; saveCfg(); };
    paint(); setStatus();
    if (!cfg.paused && Date.now() - lastOk > 5000) tick(true);
  }

  // ---------------- watchlist ----------------
  function watched(s) { return cfg.watch.indexOf(s) >= 0; }
  function watch(s) { if (!watched(s)) { cfg.watch.unshift(s); cfg.watch = cfg.watch.slice(0, 40); saveCfg(); mountBar(); } }
  function unwatch(s) { cfg.watch = cfg.watch.filter(x => x !== s); saveCfg(); mountBar(); }

  // ---------------- links to other sites ----------------
  function plain(sym) { return String(sym).replace(/\.(NS|BO)$/, '').replace(/^\^/, ''); }
  function links(sym, name, q) {
    const nse = /\.NS$/.test(sym), bse = /\.BO$/.test(sym);
    const base = plain(sym);
    const term = encodeURIComponent(q || name || base);
    const out = [];
    if (nse || bse) {
      out.push(['Screener', `https://www.screener.in/company/${encodeURIComponent(base)}/`]);
      out.push(['TradingView', `https://in.tradingview.com/symbols/${nse ? 'NSE' : 'BSE'}-${encodeURIComponent(base)}/`]);
      out.push(['Google Finance', `https://www.google.com/finance/quote/${encodeURIComponent(base)}:${nse ? 'NSE' : 'BOM'}`]);
      if (nse) out.push(['NSE India', `https://www.nseindia.com/get-quotes/equity?symbol=${encodeURIComponent(base)}`]);
      out.push(['Moneycontrol', `https://www.google.com/search?q=${term}+site%3Amoneycontrol.com`]);
      out.push(['Trendlyne', `https://www.google.com/search?q=${term}+site%3Atrendlyne.com`]);
    }
    out.push(['Yahoo Finance', `https://finance.yahoo.com/quote/${encodeURIComponent(sym)}`]);
    out.push(['Google News', `https://news.google.com/search?q=${term}&hl=en-IN&gl=IN&ceid=IN%3Aen`]);
    return out;
  }
  const WEB = [
    ['Google', '🔍', q => `https://www.google.com/search?q=${q}`],
    ['Google Finance', '💹', q => `https://www.google.com/finance/?q=${q}`],
    ['Screener.in', '📋', q => `https://www.google.com/search?q=${q}+site%3Ascreener.in`],
    ['Moneycontrol', '📰', q => `https://www.google.com/search?q=${q}+site%3Amoneycontrol.com`],
    ['Economic Times', '🗞️', q => `https://www.google.com/search?q=${q}+site%3Aeconomictimes.indiatimes.com`],
    ['TradingView', '📈', q => `https://www.google.com/search?q=${q}+site%3Atradingview.com`],
    ['NSE India', '🏛️', q => `https://www.google.com/search?q=${q}+site%3Anseindia.com`],
    ['BSE India', '🏛️', q => `https://www.google.com/search?q=${q}+site%3Absindia.com`],
    ['Trendlyne', '📊', q => `https://www.google.com/search?q=${q}+site%3Atrendlyne.com`],
    ['Yahoo Finance', '🟣', q => `https://finance.yahoo.com/lookup?s=${q}`],
    ['Google News', '📡', q => `https://news.google.com/search?q=${q}&hl=en-IN&gl=IN&ceid=IN%3Aen`],
    ['DuckDuckGo', '🦆', q => `https://duckduckgo.com/?q=${q}`],
    ['Bing', '🅱️', q => `https://www.bing.com/search?q=${q}`]
  ];
  function openUrl(u) { try { window.open(u, '_blank', 'noopener,noreferrer'); } catch (e) { location.href = u; } }

  // ---------------- search engines ----------------
  function searchLive(q) {
    return DP.yahoo(`/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=12&newsCount=0&lang=en-IN&region=IN`).then(t => {
      const rows = C.parseYahooSearch(t);
      rows.sort((a, b) => (/\.(NS|BO)$/.test(b.yahoo) ? 1 : 0) - (/\.(NS|BO)$/.test(a.yahoo) ? 1 : 0) || (/\.NS$/.test(b.yahoo) ? 1 : 0) - (/\.NS$/.test(a.yahoo) ? 1 : 0));
      const items = rows.slice(0, 12).map(r => ({ icon: r.type === 'INDEX' ? '📊' : (r.type === 'MUTUALFUND' ? '🧺' : '📈'), label: r.name, sub: `${r.yahoo} · ${r.exchange || ''}`.trim(), tag: r.type === 'EQUITY' ? 'Stock' : r.type, sym: r.yahoo, act: () => openQuote(r.yahoo, r.name) }));
      // names for the live bar / rows
      rows.forEach(r => { if (!NAMES[r.yahoo]) NAMES[r.yahoo] = r.name.length > 22 ? (r.symbol || r.name) : r.name; });
      const syms = items.slice(0, 8).map(i => i.sym);
      if (syms.length) { pin(syms, 90000); fetchBatch(syms).then(m => { store(m); paint(); }).catch(() => { }); }
      return { items, note: items.length ? 'Live prices from Yahoo Finance · tap a result for the chart, watchlist star and links.' : '' };
    });
  }
  function searchMf(q) {
    return (window.MFLIST ? window.MFLIST.searchText(q, x => DP.get(`https://api.mfapi.in/mf/search?q=${encodeURIComponent(x)}`)) : DP.get(`https://api.mfapi.in/mf/search?q=${encodeURIComponent(q)}`)).then(t => {
      const j = JSON.parse(t);
      const items = (Array.isArray(j) ? j : []).slice(0, 30).map(r => ({ icon: '🧺', label: r.schemeName, sub: `Scheme code ${r.schemeCode}`, tag: 'Fund', act: () => openMf(r.schemeCode, r.schemeName) }));
      return { items, note: items.length ? `Fund list saved in the app (AMFI${(window.MFLIST && window.MFLIST.asOf() ? `, ${window.MFLIST.asOf()}` : '')}). Tap one for today’s NAV.` : '' };
    });
  }
  function searchNews(q) {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${q} share OR stock OR market`).replace(/%20/g, '+')}&hl=en-IN&gl=IN&ceid=IN:en`;
    return DP.get(url).then(t => {
      const s = String(t).trim();
      const list = s[0] === '{' ? C.parseNewsJson(s) : C.parseRss(s);
      list.sort((a, b) => (b.ts || 0) - (a.ts || 0));
      const items = list.slice(0, 20).map(n => ({ icon: '📰', label: n.title, sub: `${n.source || 'News'}${n.ts ? ` · ${ago(n.ts)}` : ''}`, tag: 'News', act: () => openUrl(n.link) }));
      return { items, note: items.length ? 'Latest headlines from Google News (opens the publisher’s site).' : '' };
    });
  }
  function ago(ts) { const m = Math.round((Date.now() - ts) / 60000); if (m < 1) return 'just now'; if (m < 60) return `${m} min ago`; if (m < 1440) return `${Math.round(m / 60)} h ago`; return `${Math.round(m / 1440)} d ago`; }
  function searchWeb(q) {
    const t = encodeURIComponent(q);
    return Promise.resolve({ items: WEB.map(w => ({ icon: w[1], label: `${w[0]}`, sub: `Search “${q}” on ${w[0]}`, tag: 'Open', act: () => openUrl(w[2](t)) })), note: 'Opens in a new tab. Sites without a public search link are searched through Google (site: filter).' });
  }
  function search(engine, q) {
    q = String(q || '').trim();
    if (!q) return Promise.resolve({ items: [], note: '' });
    if (engine === 'live') return searchLive(q);
    if (engine === 'mf') return searchMf(q);
    if (engine === 'news') return searchNews(q);
    return searchWeb(q);
  }

  // ---------------- mutual fund NAV sheet ----------------
  function openMf(code, name) {
    DP.openSheet(name || 'Mutual fund', body => {
      body.innerHTML = '<div class="card"><div class="muted">Loading NAV…</div></div>';
      DP.get(`https://api.mfapi.in/mf/${encodeURIComponent(code)}`).then(t => {
        const j = JSON.parse(t); const d = j.data || [];
        if (!d.length) throw new Error('No NAV');
        const nav = parseFloat(d[0].nav); const prev = d[1] ? parseFloat(d[1].nav) : NaN;
        const back = n => { const i = Math.min(d.length - 1, n); return parseFloat(d[i].nav); };
        const ret = (n, label) => { if (d.length <= n) return ''; const p = (nav / back(n) - 1) * 100; return `<div><small>${label}</small><b class="${p >= 0 ? 'gain' : 'loss'}">${fmtPct(p)}</b></div>`; };
        const m = j.meta || {};
        body.innerHTML = `<div class="card"><div class="lq-big"><span class="muted">NAV · ${esc(d[0].date)}</span><b>₹${esc(fmt(nav))}</b>${isNum(prev) ? `<span class="${nav >= prev ? 'gain' : 'loss'}">${fmtPct((nav / prev - 1) * 100)} vs previous day</span>` : ''}</div><div class="lq-stats">${ret(7, '1 week')}${ret(30, '1 month')}${ret(91, '3 months')}${ret(182, '6 months')}${ret(365, '1 year')}</div><p class="hint">${esc(m.fund_house || '')}${m.scheme_category ? ` · ${esc(m.scheme_category)}` : ''}${m.scheme_type ? ` · ${esc(m.scheme_type)}` : ''}</p></div><div class="card"><h3>Open on another site</h3><div class="lq-links">${[['Google', `https://www.google.com/search?q=${encodeURIComponent(name || code)}+NAV`], ['Value Research', `https://www.google.com/search?q=${encodeURIComponent(name || code)}+site%3Avalueresearchonline.com`], ['Moneycontrol', `https://www.google.com/search?q=${encodeURIComponent(name || code)}+site%3Amoneycontrol.com`], ['AMFI', 'https://www.amfiindia.com/net-asset-value/nav-history']].map(l => `<a class="chip" target="_blank" rel="noopener noreferrer" href="${esc(l[1])}">${esc(l[0])} ↗</a>`).join('')}</div></div>`;
      }).catch(e => { body.innerHTML = `<div class="card"><div class="loss">Could not load NAV: ${esc(e.message)}</div></div>`; });
    }, '', { size: 'wide' });
  }

  // ---------------- quote sheet ----------------
  function bigChart(series, up) {
    if (!series || series.length < 2) return '<div class="muted small" style="padding:20px 0;text-align:center">No intraday chart yet</div>';
    const w = 320, h = 120;
    const d = sparkPath(series, w, h);
    return `<svg class="lq-chart ${up ? 'up' : 'dn'}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Intraday chart"><path d="${d} L${w} ${h} L0 ${h} Z" class="area"/><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function openQuote(sym, name) {
    if (!sym) return;
    if (isCx(sym)) return openCx(sym);
    pin([sym], 600000);
    DP.openSheet(name || nameOf(sym), (body, entry) => {
      const held = DP.isHeld ? DP.isHeld(sym) : false;
      function draw() {
        const q = Q[sym] || {};
        const up = q.pct >= 0;
        const st = (k, v) => (v === undefined || v === null || !isFinite(v) ? '' : `<div><small>${k}</small><b>${esc(fmt(v, sym))}</b></div>`);
        body.innerHTML = `<div class="card"><div class="row between"><div><b class="lq-sym">${esc(sym)}</b><div class="muted small">${esc(q.exch || '')} ${esc(q.cur || '')}</div></div><button type="button" class="btn sm ${watched(sym) ? '' : 'ghost'}" id="qStar" aria-pressed="${watched(sym)}">${watched(sym) ? '★ In watchlist' : '☆ Watch'}</button></div>
          <div class="lq-big" data-lq="${esc(sym)}"><b class="lq-p">${esc(fmt(q.price, sym))}</b><span class="lq-a">${esc(fmtChg(q.chg))}</span> <span class="lq-c">${esc(fmtPct(q.pct))}</span><small class="lq-t muted">${q.time ? esc(istTime(q.time)) : ''}</small></div>
          <div id="qChart">${bigChart(q.series, up)}</div>
          <div class="lq-stats">${st('Prev close', q.prev)}${st('Day high', q.hi)}${st('Day low', q.lo)}${st('52-wk high', q.h52)}${st('52-wk low', q.l52)}${q.vol ? `<div><small>Volume</small><b>${esc(q.vol.toLocaleString('en-IN'))}</b></div>` : ''}</div>
          <p class="hint">Updates by itself while this sheet is open (${C.isMarketOpen() ? 'market is open' : 'market closed: last close shown'}).</p></div>
          ${held ? '<button type="button" class="btn" id="qHeld" style="width:100%;margin-bottom:12px">📂 Open my holding</button>' : ''}
          <div class="card"><h3>Open on another site</h3><div class="lq-links">${links(sym, name || q.name).map(l => `<a class="chip" target="_blank" rel="noopener noreferrer" href="${esc(l[1])}">${esc(l[0])} ↗</a>`).join('')}</div></div>`;
        $('#qStar', body).onclick = () => { if (watched(sym)) unwatch(sym); else watch(sym); DP.toast(watched(sym) ? 'Added to watchlist' : 'Removed from watchlist'); draw(); };
        const hb = $('#qHeld', body); if (hb) hb.onclick = () => { DP.openHolding(sym); };
        paint();
      }
      draw();
      fetchChart(sym).then(q => { store({ [sym]: q }); if (document.body.contains(body)) draw(); }).catch(() => { });
      entry.refresh = () => { const c = $('#qChart', body); if (c && Q[sym]) c.innerHTML = bigChart(Q[sym].series, Q[sym].pct >= 0); };
    }, '', { size: 'wide' });
  }

  // ---------------- init ----------------
  let inited = false;
  function init(bridge) {
    if (inited) return;
    inited = true;
    DP = bridge;
    applyCx();
    mountBar();
    try { window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => mountBar()); } catch (e) { }
    tick(true);
    const wake = () => { if (!document.hidden && !cfg.paused) { fails = 0; tick(true); } };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
  }
  function onTab(t) { if (t === 'market') { /* the tab renders itself */ } }

  window.Market = { remount: () => { mountBar(); }, measure: () => { if (MQ.on) mqMeasure(); }, init, renderTab, search, openQuote, openMf, paint, ENGINES, WEB, links, onTab, tick, setQuote, state: () => ({ cfg, Q, lastOk, lastErr, CX, MQ }), pin,
    openTickerSettings, applyCx, cxTick, barItems, mqStep, mqWrap, SPEEDS, CX_ITEMS, loadCfg };
})();
