/* MarketPulse Pro - analytics (pure functions, no DOM): reports, insights, events, shareholding, XIRR, treemap.
 * Browser: window.Analytics. Node: module.exports. Depends on Core (window.Core / require('./core.js')). */
((root => {
  'use strict';
  const C = root.Core || (typeof require !== 'undefined' ? require('./core.js') : null);
  const DAY = 86400000;
  function fin(v) { return typeof v === 'number' && isFinite(v); }


  // ---------- period references (IST): start of this calendar year and of this calendar quarter ----------
  function monthKeyIST(ms) { const d = new Date(ms + 5.5 * 3600000 + 12 * 3600000); return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2); }
  function periodRefs(now) {
    const d = new Date((now || Date.now()) + 5.5 * 3600000);
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth();
    const q = Math.floor(m / 3);
    let qm = q * 3 - 1;
    let qy = y;
    if (qm < 0) { qm = 11; qy = y - 1; }
    return {
      year: y, quarter: q + 1,
      yeKey: String(y), qeKey: y + 'Q' + (q + 1),
      yeMonth: (y - 1) + '-12', qeMonth: qy + '-' + ('0' + (qm + 1)).slice(-2),
      yStart: Date.UTC(y, 0, 1) - 5.5 * 3600000, qStart: Date.UTC(y, q * 3, 1) - 5.5 * 3600000
    };
  }

  // ---------- Yahoo v7 spark (range=max&interval=1mo): all-time high/low on monthly closes ----------
  // Shape: { spark: { result: [ { symbol, response: [ { meta, timestamp:[..], indicators:{quote:[{close:[..]}]} } ] } ] } }
  function parseSparkStats(json) {
    const j = typeof json === 'string' ? JSON.parse(json) : json;
    const out = {};
    const res = (j && j.spark && j.spark.result) || [];
    res.forEach(r => {
      const c = r.response && r.response[0];if (!c) return;
      const m = c.meta || {};
      const ts = c.timestamp || [];
      const cl = (c.indicators && c.indicators.quote && c.indicators.quote[0] && c.indicators.quote[0].close) || [];
      let hi = -Infinity;
      let lo = Infinity;
      let hiT = 0;
      let loT = 0;
      for (let i = 0; i < cl.length; i++) {
        const v = cl[i]; if (!fin(v) || v <= 0) continue;
        if (v > hi) { hi = v; hiT = ts[i]; }
        if (v < lo) { lo = v; loT = ts[i]; }
      }
      const s = {
        symbol: r.symbol, high52: m.fiftyTwoWeekHigh, low52: m.fiftyTwoWeekLow,
        athClose: hi > -Infinity ? hi : NaN, atlClose: lo < Infinity ? lo : NaN,
        athDate: hiT ? hiT * 1000 : 0, atlDate: loT ? loT * 1000 : 0,
        athSince: (() => { for (let i2 = 0; i2 < cl.length; i2++) { if (fin(cl[i2]) && cl[i2] > 0 && ts[i2]) return ts[i2] * 1000; } return 0; })(),
        firstTrade: m.firstTradeDate ? m.firstTradeDate * 1000 : 0, price: m.regularMarketPrice
      };
      // monthly closes miss intraday extremes: widen with the 52-week range
      s.ath = Math.max(fin(s.athClose) ? s.athClose : -Infinity, fin(s.high52) ? s.high52 : -Infinity);
      s.atl = Math.min(fin(s.atlClose) ? s.atlClose : Infinity, fin(s.low52) ? s.low52 : Infinity);
      if (!isFinite(s.ath)) s.ath = NaN;if (!isFinite(s.atl)) s.atl = NaN;
      if (fin(s.high52) && s.high52 >= s.athClose) s.athDate = 0; // within the last year (exact day unknown)
      if (fin(s.low52) && s.low52 <= s.atlClose) s.atlDate = 0;
      // closes at the start of this calendar year / quarter (monthly bar of the month before) for YTD / QTD returns
      const ref = periodRefs();
      for (let k = 0; k < cl.length; k++) {
        if (!fin(cl[k]) || cl[k] <= 0 || !ts[k]) continue;
        const mk = monthKeyIST(ts[k] * 1000);
        if (mk === ref.yeMonth) s.yeClose = cl[k];
        if (mk === ref.qeMonth) s.qeClose = cl[k];
      }
      s.yeKey = ref.yeKey;s.qeKey = ref.qeKey;
      // 2.7.9: first monthly close (approximate listing price) and the close one bar before the latest (1-month return)
      const valid = [];
      for (let v2 = 0; v2 < cl.length; v2++) if (fin(cl[v2]) && cl[v2] > 0) valid.push(cl[v2]);
      s.listClose = valid.length ? valid[0] : NaN;
      s.m1Close = valid.length >= 2 ? valid[valid.length - 2] : NaN;
      out[r.symbol] = s;
    });
    return out;
  }

  // ---------- per-stock aggregation across portfolios ----------
  // rows: Core.summarize(...).rows ; quotes: CACHE.quotes ; stats: CACHE.stats
  function aggregateStocks(rows, quotes, stats) {
    const by = {};
    const list = [];
    (rows || []).forEach(r => {
      if (r.type !== 'stock') return;
      const ys = C.yahooSymbol(r.h.symbol, r.h.exchange);
      let a = by[ys];
      if (!a) {
        const q = (quotes || {})[ys] || {};
        const st = (stats || {})[ys] || {};
        a = by[ys] = {
          ys: ys, symbol: r.h.symbol, label: C.stockLabel(r.h), isin: r.h.isin || '', exchange: r.h.exchange || 'NSE', name: r.name, qty: 0, invested: 0, value: 0, pnl: 0, dayChange: 0, cost: 0,
          price: r.m.price, prevClose: r.m.prevClose, hasPrice: r.m.hasPrice, priceSource: r.m.priceSource,
          dayPct: r.m.hasPrice && r.m.dayKnown !== false ? r.dayChangePct : NaN, // 2.14.5: no previous close / implausible move -> unknown (not an advance, decline or unchanged)
          dayHigh: q.dayHigh, dayLow: q.dayLow, volume: q.volume,
          high52: fin(q.high52) ? q.high52 : st.high52, low52: fin(q.low52) ? q.low52 : st.low52,
          ath: st.ath, atl: st.atl, athDate: st.athDate, atlDate: st.atlDate, athSince: st.athSince, athClose: st.athClose,
          members: [], memberIds: [], rowIds: [], short: false
        };
        list.push(a);
      }
      a.qty += (+r.h.qty || 0) * (r.h.position === 'short' ? -1 : 1);
      a.invested += r.invested; a.value += r.value; a.pnl += r.pnl; a.dayChange += r.dayChange; a.cost += r.m.exposure || 0;
      if (r.h.position === 'short') a.short = true;
      if (a.memberIds.indexOf(r.memberId) < 0) { a.memberIds.push(r.memberId); a.members.push(r.member); }
      a.rowIds.push(r.id);
    });
    list.forEach(a => {
      a.pnlPct = a.cost ? a.pnl / a.cost * 100 : 0;
      const p = a.price;
      // 7.148: the exchange's own 52-week range wins over any cached value, and a 52-week high can never sit below
      // today's high (nor a low above today's low): where the stored pair fails that test the wider figure is shown
      try {
        if (root.px52Of) {
          const f = root.px52Of({ symbol: a.symbol, exchange: a.exchange });
          // 7.149: the exchange's field and the figure already on the row are both observations of the same extreme,
          // so the high is the higher of them and the low is the lower; a field that is too low cannot hide a real high
          if (fin(f.hi)) { a.high52 = fin(a.high52) ? Math.max(a.high52, f.hi) : f.hi; a.r52src = f.src; a.r52date = f.date; }
          if (fin(f.lo)) { a.low52 = fin(a.low52) ? Math.min(a.low52, f.lo) : f.lo; a.r52src = f.src; a.r52date = f.date; }
        }
      } catch (e) { }
      {
        const top52 = Math.max(fin(a.dayHigh) ? a.dayHigh : 0, fin(p) ? p : 0);
        if (fin(a.high52) && top52 > a.high52) { a.high52 = top52; a.r52atLeast = true; }
        const bot52 = Math.min(fin(a.dayLow) && a.dayLow > 0 ? a.dayLow : Infinity, fin(p) && p > 0 ? p : Infinity);
        if (fin(a.low52) && isFinite(bot52) && bot52 < a.low52) { a.low52 = bot52; a.r52atLeastLow = true; }
      }
      // 7.26: the day range has to belong to the same symbol, the same exchange and the same trading date as the price.
      // It was taken from whatever the cached quote carried, which could be yesterday's session (a bhavcopy range, or a
      // Yahoo range from the previous close) while the price on the row was a live BSE or NSE figure from today. Now the
      // range is used only when the quote it came from is today's and it actually contains the price; otherwise the
      // range is dropped and the card says so, instead of printing a figure that looks authoritative and is not.
      {
        const q0 = (quotes || {})[a.ys] || {};
        const dayOf = ms => { try { return (typeof istDayKey === 'function') ? istDayKey(ms) : new Date(ms).toDateString(); } catch (e) { return ''; } };
        const qDay = (+q0.ts > 0) ? dayOf(+q0.ts) : '';
        const todayK = dayOf(Date.now());
        const has = fin(a.dayHigh) && fin(a.dayLow) && a.dayHigh > 0 && a.dayLow > 0 && a.dayHigh >= a.dayLow;
        const holds = has && (!fin(p) || (p >= a.dayLow * 0.97 && p <= a.dayHigh * 1.03));
        a.dayRangeOk = !!(has && holds && qDay && qDay === todayK);
        a.dayRangeSrc = q0.src === 'nse' ? (q0.via === 'bhavcopy' ? 'NSE bhavcopy' : 'NSE live')
          : (q0.src === 'bse' ? 'BSE live' : (q0.src === 'upstox' ? 'Upstox' : (q0.src ? 'Yahoo' : 'quote')));
        if (!a.dayRangeOk) { a.dayHigh = NaN; a.dayLow = NaN; }
      }
      // if today's price is outside the cached ATH/ATL (new high today) extend them
      if (fin(p)) {
        if (fin(a.dayHigh) && (!fin(a.ath) || a.dayHigh > a.ath)) { a.ath = a.dayHigh; a.athDate = Date.now(); }
        if (fin(a.dayLow) && a.dayLow > 0 && (!fin(a.atl) || a.dayLow < a.atl)) { a.atl = a.dayLow; a.atlDate = Date.now(); }
      }
      a.fromAth = fin(p) && fin(a.ath) && a.ath ? (p - a.ath) / a.ath * 100 : NaN;
      a.fromAtl = fin(p) && fin(a.atl) && a.atl ? (p - a.atl) / a.atl * 100 : NaN;
      a.from52h = fin(p) && fin(a.high52) && a.high52 ? (p - a.high52) / a.high52 * 100 : NaN;
      a.from52l = fin(p) && fin(a.low52) && a.low52 ? (p - a.low52) / a.low52 * 100 : NaN;
      a.rangePos = fin(p) && fin(a.high52) && fin(a.low52) && a.high52 > a.low52 ? (p - a.low52) / (a.high52 - a.low52) * 100 : NaN;
      a.dayRangePos = fin(p) && fin(a.dayHigh) && fin(a.dayLow) && a.dayHigh > a.dayLow ? (p - a.dayLow) / (a.dayHigh - a.dayLow) * 100 : NaN;
      a.turnover = fin(a.volume) && fin(p) ? a.volume * p : NaN;
    });
    return list;
  }

  function topBy(list, key, dir, n, filt) {
    const l = list.filter(a => { return fin(a[key]) && (!filt || filt(a)); });
    l.sort((x, y) => { return dir === 'asc' ? x[key] - y[key] : y[key] - x[key]; });
    return n ? l.slice(0, n) : l;
  }

  const VOL_SHOCK = 2; // 2.11.0: 'volume shocker' = today's volume at least 2x the 3-month average
  const NEAR = 5; // % band for "near 52w / all-time high or low"
  function buildReports(rows, quotes, stats, n, avgVols) {
    n = n || 15;
    const agg = aggregateStocks(rows, quotes, stats);
    // 2.11.0: today's volume against the average daily volume of the previous ~3 months (Yahoo daily bars)
    agg.forEach(a => { const v = (avgVols || {})[a.ys]; a.avgVol = v && v.avg > 0 ? v.avg : NaN; a.volX = fin(a.volume) && a.volume > 0 && fin(a.avgVol) ? a.volume / a.avgVol : NaN; });
    const priced = a => { return a.hasPrice && a.priceSource !== 'cost'; };
    const R = {
      stocks: agg,
      gainers: topBy(agg, 'dayPct', 'desc', n, a => { return priced(a) && a.dayPct > 0; }),
      losers: topBy(agg, 'dayPct', 'asc', n, a => { return priced(a) && a.dayPct < 0; }),
      topVolume: topBy(agg, 'volume', 'desc', n, a => { return a.volume > 0; }),
      lowVolume: topBy(agg, 'volume', 'asc', n, a => { return a.volume > 0; }),
      dayRange: topBy(agg, 'dayRangePos', 'desc', 0),
      near52h: topBy(agg, 'from52h', 'desc', 0, a => { return a.from52h >= -NEAR; }),
      near52l: topBy(agg, 'from52l', 'asc', 0, a => { return a.from52l <= NEAR; }),
      atAth: topBy(agg, 'fromAth', 'desc', 0, a => { return a.fromAth >= -NEAR; }),
      atAtl: topBy(agg, 'fromAtl', 'asc', 0, a => { return a.fromAtl <= NEAR * 2; }),
      farFromAth: topBy(agg, 'fromAth', 'asc', n),
      nonPerformers: topBy(agg, 'pnlPct', 'asc', 0, a => { return priced(a) && !a.short && a.pnl < 0; }),
      below52l: topBy(agg, 'from52l', 'asc', 0, a => { return priced(a) && a.from52l <= 2; }),
      biggest: topBy(agg, 'value', 'desc', n),
      volShock: topBy(agg, 'volX', 'desc', 0, a => { return a.volX >= VOL_SHOCK; }),
      volVsAvg: topBy(agg, 'volX', 'desc', 0)
    };
    return R;
  }

  // Portfolio-wise summary (Yahoo "portfolio view"): one line per member + total.
  function portfolioTable(state, ctx) {
    const out = (state.members || []).map(m => {
      const t = C.summarize(state, ctx, { memberId: m.id });
      return { id: m.id, name: m.name, color: m.color, count: t.rows.length, invested: t.invested, value: t.value, pnl: t.pnl, pnlPct: t.pnlPct, day: t.dayChange, dayPct: t.dayChangePct, unpriced: t.unpriced, stale: t.stale };
    });
    const all = C.summarize(state, ctx, {});
    out.total = { name: 'Total', count: all.rows.length, invested: all.invested, value: all.value, pnl: all.pnl, pnlPct: all.pnlPct, day: all.dayChange, dayPct: all.dayChangePct, unpriced: all.unpriced, stale: all.stale };
    return out;
  }

  // ---------- NSE corporate data (www.nseindia.com/api via relay) ----------
  const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  function parseNseDate(s) {
    const m = String(s || '').match(/(\d{1,2})-([A-Za-z]{3})-(\d{4})/);
    if (!m || MON[m[2].toLowerCase()] === undefined) return 0;
    return Date.UTC(+m[3], MON[m[2].toLowerCase()], +m[1]); // calendar day (UTC midnight)
  }
  function nseDateParam(d) { const x = new Date(d); return (`0${x.getUTCDate()}`).slice(-2) + '-' + ('0' + (x.getUTCMonth() + 1)).slice(-2) + '-' + x.getUTCFullYear(); }
  // "Interim Dividend - Rs 11 Per Share", "Dividend - Re 0.50 Per Share", "Final Dividend - Rs 5.5 Per Share And Special Dividend - Rs 10 Per Share"
  function dividendAmount(subject) {
    const s = String(subject || '');
    let tot = 0;
    const re = /dividend[^-]*-\s*(?:rs|re|inr)\.?\s*([\d.]+)/gi;
    var m;
    let any = false;
    while ((m = re.exec(s))) { const v = parseFloat(m[1]); if (isFinite(v)) { tot += v; any = true; } }
    return any ? tot : NaN;
  }
  function actionType(subject) {
    const s = String(subject || '').toLowerCase();
    if (/dividend/.test(s)) return 'dividend';
    if (/bonus/.test(s)) return 'bonus';
    if (/split|sub-division|subdivision/.test(s)) return 'split';
    if (/rights/.test(s)) return 'rights';
    if (/buy ?back/.test(s)) return 'buyback';
    if (/demerger|scheme of arrangement/.test(s)) return 'demerger';
    return 'other';
  }
  // symSet: { NSE symbol: 1 } of the user's stocks
  function parseNseActions(json, symSet) {
    const j = typeof json === 'string' ? JSON.parse(json) : json;
    return (Array.isArray(j) ? j : (j && j.data) || []).filter(x => { return x && x.symbol && (!symSet || symSet[x.symbol]); }).map(x => {
      const type = actionType(x.subject);
      return { sym: x.symbol, date: parseNseDate(x.exDate), recDate: parseNseDate(x.recDate), type: type, text: String(x.subject || '').trim(), amount: type === 'dividend' ? dividendAmount(x.subject) : NaN, src: 'nse-ca' };
    }).filter(e => { return e.date; });
  }
  function parseNseEvents(json, symSet) {
    const j = typeof json === 'string' ? JSON.parse(json) : json;
    return (Array.isArray(j) ? j : (j && j.data) || []).filter(x => { return x && x.symbol && (!symSet || symSet[x.symbol]); }).map(x => {
      const p = String(x.purpose || '');
      return { sym: x.symbol, date: parseNseDate(x.date), type: /financial result/i.test(p) ? 'results' : 'board', text: p + (x.bm_desc && x.bm_desc !== p ? ` — ${String(x.bm_desc).slice(0, 160)}` : ''), purpose: p, src: 'nse-ev' };
    }).filter(e => { return e.date; });
  }
  function dedupeEvents(list) {
    const seen = {};
    const out = [];
    (list || []).forEach(e => { const k = e.sym + '|' + e.date + '|' + e.type + '|' + e.text; if (!seen[k]) { seen[k] = 1; out.push(e); } });
    return out.sort((a, b) => { return a.date - b.date; });
  }
  // Dividend income per member: qty x per-share dividend for ex-dates in (from, to]. Holdings bought on/after an ex-date get nothing for it.
  function dividendIncome(holdings, events, opts) {
    opts = opts || {};
    const to = opts.to || Date.now();
    const from = opts.from || (to - 365 * DAY);
    const divs = {};
    (events || []).forEach(e => { if (e.type === 'dividend' && fin(e.amount) && e.date > from && e.date <= to) (divs[e.sym] = divs[e.sym] || []).push(e); });
    const by = {};
    const items = [];
    (holdings || []).forEach(h => {
      if (h.type !== 'stock' || h.position === 'short' || (h.exchange && h.exchange !== 'NSE')) return;
      const list = divs[String(h.symbol).toUpperCase()]; if (!list) return;
      const bd = opts.sinceBuy && h.buyDate ? (C.parseDate(h.buyDate) || 0) : 0;
      list.forEach(e => {
        if (bd && e.date <= +bd) return;
        const amt = (+h.qty || 0) * e.amount;
        by[h.memberId] = (by[h.memberId] || 0) + amt;
        items.push({ memberId: h.memberId, sym: h.symbol, date: e.date, perShare: e.amount, qty: +h.qty || 0, amount: amt });
      });
    });
    let total = 0;Object.keys(by).forEach(k => { total += by[k]; });
    return { byMember: by, total: total, items: items.sort((a, b) => { return b.date - a.date; }) };
  }

  // ---------- screener.in company page (text via r.jina.ai): shareholding pattern ----------
  function parseScreenerShareholding(text) {
    const lines = String(text || '').split(/\r?\n/);
    const hdrRe = /((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4})/g;
    for (let i = 0; i < lines.length; i++) {
      const L = lines[i];
      const qs = L.match(hdrRe);
      if (!qs || qs.length < 2 || L.replace(hdrRe, '').trim().length > 4) continue;
      const rows = {};
      let k = i + 1;
      let found = false;
      for (; k < Math.min(lines.length, i + 10); k++) {
        const m = lines[k].match(/^\s*(Promoters|FIIs|DIIs|Government|Public|Others)\s*\+?\s+((?:-?[\d.]+%\s*)+)/);
        if (m) { found = true; rows[m[1].toLowerCase()] = (m[2].match(/-?[\d.]+(?=%)/g) || []).map(parseFloat); }
        else if (found && lines[k].trim()) break;
      }
      if (rows.promoters || rows.fiis) {
        const n = qs.length;
        const fix = a => { a = a || []; return a.length === n ? a : (a.length > n ? a.slice(a.length - n) : Array(n - a.length).fill(NaN).concat(a)); };
        return { quarters: qs, promoters: fix(rows.promoters), fiis: fix(rows.fiis), diis: fix(rows.diis), government: fix(rows.government), public: fix(rows.public) };
      }
    }
    return parseShTable(text);
  }
  // 5.01: screener.in now gives the shareholding rows with no names in the first column (markdown) or as an HTML table.
  // Rows come in a fixed order: Promoters, FIIs, DIIs, Government, Public, Others. Names are used when they are there.
  function parseShTable(text) {
    let t = String(text || '');
    if (/<table/i.test(t)) t = t.replace(/<\/t[dh]>/gi, ' | ').replace(/<\/tr>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
    const lines = t.split(/\r?\n/);
    const hdrRe = /(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}/g;
    const ORDER = ['promoters', 'fiis', 'diis', 'government', 'public', 'others'];
    for (let i = 0; i < lines.length; i++) {
      const L = lines[i];
      if (L.indexOf('|') < 0) continue;
      const qs = L.match(hdrRe);
      if (!qs || qs.length < 4 || L.replace(hdrRe, '').replace(/[|\s-]/g, '').length > 0) continue;
      const rows = []; let k = i + 1;
      if (/^\s*\|?\s*(?:-+\s*\|\s*)+/.test(lines[k] || '')) k++;
      for (; k < lines.length && rows.length < 8; k++) {
        const cells = lines[k].split('|').map(c => { return c.trim(); }); if (cells[0] === '') cells.shift(); if (cells.length && cells[cells.length - 1] === '') cells.pop();
        const nums = cells.filter(c => { return /^-?[\d.]+%$/.test(c); });
        if (nums.length < qs.length - 1) break;
        const lab = (cells[0] || '').replace(/[+\s]+$/, '').toLowerCase();
        rows.push({ lab: /%$/.test(cells[0] || '') ? '' : lab, v: nums.map(c => { return parseFloat(c); }) });
      }
      if (rows.length < 3) continue;
      const out = {}; const n = qs.length;
      rows.forEach((r, j) => {
        let key = ORDER.filter(o => { return r.lab.indexOf(o.slice(0, 3)) === 0 || (o === 'public' && /public/.test(r.lab)); })[0];
        if (!key) key = ORDER[j];
        const a = r.v.length === n ? r.v : (r.v.length > n ? r.v.slice(r.v.length - n) : Array(n - r.v.length).fill(NaN).concat(r.v));
        if (!out[key]) out[key] = a;
      });
      if (!out.promoters || !out.fiis) continue;
      const nan = Array(n).fill(NaN);
      return { quarters: qs, promoters: out.promoters, fiis: out.fiis, diis: out.diis || nan, government: out.government || nan, public: out.public || nan };
    }
    return null;
  }
  // Latest quarter vs the one before, with flags.
  function shareholdingChange(sh, threshold) {
    if (!sh || !sh.quarters || sh.quarters.length < 2) return null;
    threshold = threshold === undefined ? 0.5 : threshold;
    const n = sh.quarters.length - 1;
    function d(a) { return a && fin(a[n]) && fin(a[n - 1]) ? +(a[n] - a[n - 1]).toFixed(2) : NaN; }
    const c = {
      quarter: sh.quarters[n], prevQuarter: sh.quarters[n - 1],
      promoter: sh.promoters[n], fii: sh.fiis[n], dii: sh.diis[n], public: sh.public[n],
      dPromoter: d(sh.promoters), dFii: d(sh.fiis), dDii: d(sh.diis), dPublic: d(sh.public), flags: []
    };
    if (c.dPromoter <= -threshold) c.flags.push({ k: 'promoter-sell', t: `Promoters sold ${Math.abs(c.dPromoter)} pts`, bad: true });
    if (c.dPromoter >= threshold) c.flags.push({ k: 'promoter-buy', t: `Promoters added ${c.dPromoter} pts` });
    if (c.dFii >= threshold) c.flags.push({ k: 'fii-buy', t: `FIIs bought ${c.dFii} pts` });
    if (c.dFii <= -threshold) c.flags.push({ k: 'fii-sell', t: `FIIs sold ${Math.abs(c.dFii)} pts`, bad: true });
    if (c.dDii >= threshold) c.flags.push({ k: 'dii-buy', t: `DIIs bought ${c.dDii} pts` });
    if (c.dDii <= -threshold) c.flags.push({ k: 'dii-sell', t: `DIIs sold ${Math.abs(c.dDii)} pts`, bad: true });
    return c;
  }

  // ---------- XIRR ----------
  // flows: [{t: ms, v: amount}] (investments negative, current value positive). Returns annual rate (0.12 = 12%) or NaN.
  function xirr(flows) {
    if (!flows || flows.length < 2) return NaN;
    const pos = flows.some(f => { return f.v > 0; });
    const neg = flows.some(f => { return f.v < 0; });
    if (!pos || !neg) return NaN;
    const t0 = Math.min.apply(null, flows.map(f => { return f.t; }));
    function npv(r) { return flows.reduce((s, f) => { return s + f.v / Math.pow(1 + r, (f.t - t0) / (365 * DAY)); }, 0); }
    let lo = -0.9999;
    let hi = 100;
    let flo = npv(lo);
    const fhi = npv(hi);
    if (!isFinite(flo) || !isFinite(fhi) || flo * fhi > 0) return NaN;
    for (let i = 0; i < 200; i++) {
      const mid = (lo + hi) / 2;
      const fm = npv(mid);
      if (Math.abs(fm) < 1e-6) return mid;
      if (fm * flo > 0) { lo = mid; flo = fm; } else hi = mid;
    }
    return (lo + hi) / 2;
  }
  // XIRR for a set of summarized rows; null when buy dates are missing/too recent to be meaningful.
  function portfolioXirr(rows, now) {
    now = now || Date.now();
    const flows = [];
    let wDays = 0;
    let wSum = 0;
    let missing = 0;
    rows.forEach(r => {
      if (!r.invested) return;
      const d = r.h && C.parseDate(r.h.buyDate || r.h.startDate);
      if (!d) { missing++; return; }
      flows.push({ t: +d, v: -r.invested });
      wDays += r.invested * (now - d) / DAY; wSum += r.invested;
    });
    const value = rows.reduce((s, r) => { return s + (r.invested ? r.value : 0); }, 0);
    const avgDays = wSum ? wDays / wSum : 0;
    if (!flows.length || missing > rows.length / 2 || avgDays < 180) return { rate: NaN, avgDays: avgDays, reason: !flows.length || missing > rows.length / 2 ? 'Buy dates missing' : 'Buy dates are too recent (imported holdings use their import date)' };
    flows.push({ t: now, v: value });
    return { rate: xirr(flows), avgDays: avgDays };
  }

  // ---------- insights (rule-based, not advice) ----------
  function insights(state, ctx, opts) {
    opts = opts || {};
    const t = C.summarize(state, ctx, { memberId: opts.memberId, memberIds: opts.memberIds });
    const R = buildReports(t.rows, ctx.quotes, ctx.stats);
    const out = [];
    const val = t.value || 1;
    const fmt = C.fmtShort;
    // 6.26: every row that shows a count also carries the list behind it, built once here, so a number and the list
    // under it can never disagree. Each list is ordered the way its summary reads: worst first for the down rows,
    // biggest first for the value rows. Amit (10 Dec): "Yeh sab extend kyo nahi hote".
    const push = (key, level, icon, title, rows, detail) => { out.push({ key: key, level: level, icon: icon, title: title, detail: detail, rows: rows }); };
    const nameOf = a => { return (a.name || a.label || a.symbol || ''); };   // 6.26: the list shows the stock by name, as he asked
    // concentration
    R.biggest.forEach(a => { const w = a.value / val * 100; if (w > 15) out.push({ level: 'warn', icon: '⚖️', title: `Concentration: ${(a.label || a.symbol)} is ${w.toFixed(1)}% of ${(opts.memberId || opts.memberIds ? 'this portfolio' : 'the family portfolio')}`, detail: 'A single stock above 15% adds concentration risk.', sym: a.ys }); });
    // big losers vs cost: nonPerformers is sorted by pnlPct ascending, so the worst is first
    const deep = R.nonPerformers.filter(a => { return a.pnlPct <= -30; });
    if (deep.length) {
      const rows = deep.map(a => { return { label: nameOf(a), num: C.fmtPct(a.pnlPct), ys: a.ys }; });
      push('deep', 'warn', '📉', rows.length + ' stock' + (rows.length > 1 ? 's are' : ' is') + ' down more than 30% from cost', rows, rows.slice(0, 8).map(r => { return r.label + ' ' + r.num; }).join(', ') + (rows.length > 8 ? '…' : ''));
    }
    // 52-week rows: near52l is sorted closest to the low first, near52h closest to the high first
    if (R.near52l.length) {
      const rows = R.near52l.map(a => { return { label: nameOf(a), num: C.fmtPct(a.from52l) + ' above the low', ys: a.ys }; });
      push('near52l', 'info', '🔻', rows.length + ' near their 52-week low (within 5%)', rows, rows.slice(0, 8).map(r => { return r.label; }).join(', '));
    }
    if (R.near52h.length) {
      const rows = R.near52h.map(a => { return { label: nameOf(a), num: C.fmtPct(a.from52h) + ' below the high', ys: a.ys }; });
      push('near52h', 'good', '🚀', rows.length + ' near their 52-week high (within 5%)', rows, rows.slice(0, 8).map(r => { return r.label; }).join(', '));
    }
    // duplicates across portfolios
    if (!opts.memberId && !opts.memberIds) {
      const dup = R.stocks.filter(a => { return a.memberIds.length > 1; }).sort((a, b) => { return b.memberIds.length - a.memberIds.length; });
      if (dup.length) {
        const rows = dup.map(a => { return { label: nameOf(a), num: a.memberIds.length + ' portfolios', ys: a.ys }; });
        push('dup', 'info', '🔁', rows.length + ' stocks are held in more than one portfolio', rows, rows.slice(0, 8).map(r => { return r.label + ' (' + r.num.split(' ')[0] + ')'; }).join(', ') + (rows.length > 8 ? '…' : ''));
      }
    }
    // tiny positions: biggest first, and the total comes from the same list the rows are built from
    const tiny = t.rows.filter(r => { return r.type === 'stock' && r.value > 0 && r.value < 5000 && r.h.position !== 'short'; });
    if (tiny.length) {
      const rows = tiny.slice().sort((a, b) => { return b.value - a.value; }).map(r => { return { label: (r.name || (r.h && r.h.name) || (r.h && r.h.symbol) || ''), num: fmt(r.value), id: r.id }; });
      const total = tiny.reduce((s, r) => { return s + r.value; }, 0);
      push('tiny', 'info', '🧩', rows.length + ' tiny positions worth under ₹5,000 each', rows, 'Together ' + fmt(total) + '. Small positions add tracking effort without moving the portfolio.');
    }
    const ev = (opts.events || []);
    const now = opts.now || Date.now();
    const syms = {};t.rows.forEach(r => { if (r.type === 'stock') syms[String(r.h.symbol).toUpperCase()] = 1; });
    const res = ev.filter(e => { return e.type === 'results' && syms[e.sym] && e.date >= now - DAY && e.date <= now + 30 * DAY; });
    if (res.length) {
      const rows = res.map(e => { return { label: e.sym, num: new Date(e.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }), ys: e.sym }; });
      push('results', 'info', '📅', rows.length + ' holding' + (rows.length > 1 ? 's announce' : ' announces') + ' results in the next 30 days', rows, rows.slice(0, 8).map(r => { return r.label + ' ' + r.num; }).join(', '));
    }
    const acts = ev.filter(e => { return (e.type === 'bonus' || e.type === 'split' || e.type === 'demerger') && syms[e.sym] && e.date >= now - DAY && e.date <= now + 60 * DAY; });
    acts.forEach(e => { out.push({ level: 'warn', icon: '✂️', title: e.sym + ': ' + e.text, detail: `Ex-date ${new Date(e.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}. Update the quantity and average price after the ex-date so P&L stays right.` }); });
    if (opts.dividends && opts.dividends.total > 0) {
      const payers = {}; opts.dividends.items.forEach(i => { if ((!opts.memberId || i.memberId === opts.memberId) && (!opts.memberIds || opts.memberIds.indexOf(i.memberId) >= 0)) payers[i.sym] = (payers[i.sym] || 0) + i.amount; });
      const top = Object.keys(payers).sort((a, b) => { return payers[b] - payers[a]; });
      if (top.length) {
        const rows = top.map(s => { return { label: s, num: fmt(payers[s]), ys: s }; });   // biggest payer first
        push('div', 'good', '💰', rows.length + ' dividend payers in the last 12 months', rows, 'Top: ' + rows.slice(0, 6).map(r => { return r.label + ' ' + r.num; }).join(', '));
      }
    }
    if (t.unpriced) {
      const rows = t.rows.filter(r => { return r.m && r.m.priceSource === 'cost'; }).map(r => { return { label: (r.name || (r.h && r.h.name) || (r.h && r.h.symbol) || ''), num: fmt(r.value) + ' at cost', id: r.id }; });
      if (rows.length) push('unpriced', 'warn', '⏳', rows.length + ' holdings have no live price', rows, 'They are counted at cost until a price loads.');
    }
    return out;
  }

  // ---------- treemap (squarified) ----------
  // items: [{value, ...}] -> [{x,y,w,h,item}] in a w x h box
  function squarify(items, W, H) {
    const data = items.filter(i => { return i.value > 0; }).sort((a, b) => { return b.value - a.value; });
    const total = data.reduce((s, i) => { return s + i.value; }, 0);
    const out = [];
    if (!total) return out;
    const scale = W * H / total;
    let x = 0;
    let y = 0;
    let w = W;
    let h = H;
    let row = [];
    let i = 0;
    function worst(r, side) {
      const s = r.reduce((a, b) => { return a + b.value * scale; }, 0);
      let mx = 0;
      let mn = Infinity;
      r.forEach(it => { const v = it.value * scale; if (v > mx) mx = v; if (v < mn) mn = v; });
      return Math.max(side * side * mx / (s * s), s * s / (side * side * mn));
    }
    function layout(r) {
      const s = r.reduce((a, b) => { return a + b.value * scale; }, 0);
      if (w >= h) {
        const cw = s / h;
        let cy = y;
        r.forEach(it => { const ch = it.value * scale / cw; out.push({ x: x, y: cy, w: cw, h: ch, item: it }); cy += ch; });x += cw;w -= cw;
      }
      else {
        const rh = s / w;
        let cx = x;
        r.forEach(it => { const cw2 = it.value * scale / rh; out.push({ x: cx, y: y, w: cw2, h: rh, item: it }); cx += cw2; });y += rh;h -= rh;
      }
    }
    while (i < data.length) {
      const side = Math.min(w, h);
      const it = data[i];
      if (!row.length || worst(row.concat([it]), side) <= worst(row, side)) { row.push(it); i++; }
      else { layout(row); row = []; }
    }
    if (row.length) layout(row);
    return out;
  }

  // green/red heat colour for a % change (clamped at +-cap)
  function heatColor(pct, cap, dark) {
    cap = cap || 4;
    if (!fin(pct)) return dark ? '#2a3140' : '#c9ceda';
    const a = Math.min(1, Math.abs(pct) / cap);
    const base = pct >= 0 ? [16, 163, 94] : [224, 56, 74];
    const neutral = dark ? [42, 49, 64] : [200, 206, 218];
    const c = neutral.map((n, k) => { return Math.round(n + (base[k] - n) * (0.25 + 0.75 * a)); });
    return `rgb(${c.join(',')})`;
  }

  // ---------- 2.7.9: new listings (first trade within the last 365 days) ----------
  // agg: aggregateStocks(...) ; stats: CACHE.stats (firstTrade, listClose, m1Close)
  function newListings(agg, stats, now) {
    now = now || Date.now();
    const out = [];
    (agg || []).forEach(a => {
      const st = (stats || {})[a.ys]; if (!st || !(st.firstTrade > 0) || st.firstTrade < now - 365 * DAY || st.firstTrade > now + DAY) return;
      const priced = a.hasPrice && a.priceSource !== 'cost' && a.priceSource !== 'manual' && fin(a.price);
      const p = priced ? a.price : NaN;
      out.push({
        ys: a.ys, symbol: a.symbol, label: a.label, name: a.name, isin: a.isin, memberIds: a.memberIds, priceSource: a.priceSource, value: a.value,
        listedOn: st.firstTrade, listPrice: st.listClose, price: p,
        m1Ret: fin(p) && st.m1Close > 0 ? (p / st.m1Close - 1) * 100 : NaN,
        sinceList: fin(p) && st.listClose > 0 ? (p / st.listClose - 1) * 100 : NaN,
        yourRet: priced && a.cost ? a.pnlPct : NaN
      });
    });
    return out.sort((x, y) => { return y.listedOn - x.listedOn; });
  }

  // ---------- 2.7.9: stocks that are not trading ----------
  // Yahoo spark / chart (range=3mo) -> { SYM: { sum: total volume, bars: bars with a volume value } }; bars 0 = no volume data
  function parseVolume3m(json) {
    const j = typeof json === 'string' ? JSON.parse(json) : json;
    const out = {};
    function one(sym, c) {
      if (!c) return;
      const vol = (c.indicators && c.indicators.quote && c.indicators.quote[0] && c.indicators.quote[0].volume) || null;
      let sum = 0;
      let bars = 0;
      if (Array.isArray(vol)) vol.forEach(v => { if (fin(v)) { sum += v; bars++; } });
      out[sym || (c.meta && c.meta.symbol)] = { sum: sum, bars: bars, last: c.meta && c.meta.regularMarketTime ? c.meta.regularMarketTime * 1000 : 0 };
    }
    if (j && j.spark && j.spark.result) j.spark.result.forEach(r => { one(r.symbol, r.response && r.response[0]); });
    else if (j && j.chart && j.chart.result) one(null, j.chart.result[0]);
    return out;
  }
  // 2.11.0: Yahoo spark / chart range=3mo interval=1d -> { SYM: { avg: average daily volume of the earlier bars (today left out), bars } }
  function parseAvgVolume(json) {
    const j = typeof json === 'string' ? JSON.parse(json) : json;
    const out = {};
    function one(sym, c) {
      if (!c) return;
      const vol = (c.indicators && c.indicators.quote && c.indicators.quote[0] && c.indicators.quote[0].volume) || null;
      if (!Array.isArray(vol)) return;
      let v = vol.filter(x => { return fin(x); }); if (v.length > 1) v = v.slice(0, -1);
      const sum = v.reduce((s, x) => { return s + x; }, 0);
      out[sym || (c.meta && c.meta.symbol)] = { avg: v.length ? sum / v.length : NaN, bars: v.length };
    }
    if (j && j.spark && j.spark.result) j.spark.result.forEach(r => { one(r.symbol, r.response && r.response[0]); });
    else if (j && j.chart && j.chart.result) one(null, j.chart.result[0]);
    return out;
  }
  const NT_DAYS = 90;
  // rows: summarize rows ; quotes: CACHE.quotes ; vols: { ys: {sum, bars} } ; opts.refreshed: prices were loaded at least once
  // Returns [{ row, ys, reasons: [{ k: 'noprice'|'status'|'old'|'novol', text }] }]
  function notTrading(rows, quotes, vols, opts) {
    opts = opts || {};
    const now = opts.now || Date.now();
    const out = [];
    const LBL = { unlisted: 'Marked unlisted', delisted: 'Marked delisted', suspended: 'Marked suspended' };
    (rows || []).forEach(r => {
      if (r.type !== 'stock') return;
      const h = r.h;
      const st = h.status || '';
      if (st === 'listed') return;
      const ys = C.yahooSymbol(h.symbol, h.exchange);
      const q = (quotes || {})[ys];
      const src = r.m.priceSource;
      const reasons = [];
      if (LBL[st]) reasons.push({ k: 'status', text: LBL[st] });
      const hasQuote = q && fin(q.price);
      if (!hasQuote && opts.refreshed !== false) {
        if (src === 'manual') reasons.push({ k: 'noprice', text: 'No price found · value set by you' });
        else if (src === 'file') reasons.push({ k: 'noprice', text: 'No live price found (statement price only): unlisted / delisted / grey market?' });
        else reasons.push({ k: 'noprice', text: 'No price found: unlisted / delisted / grey market?' });
      }
      if (hasQuote && q.time && q.time < now - NT_DAYS * DAY) reasons.push({ k: 'old', text: `Last trade ${C.fmtDate(new Date(q.time))}` });
      const v = (vols || {})[ys];
      if (hasQuote && v && v.bars > 0 && v.sum === 0) reasons.push({ k: 'novol', text: 'Zero volume for 3 months' });
      if (reasons.length) out.push({ row: r, ys: ys, reasons: reasons });
    });
    return out;
  }
  // which held stocks need the 3-month volume check: priced, but no volume today or no trade in the last week
  function volumeCandidates(rows, quotes, now) {
    now = now || Date.now();
    const set = {};
    (rows || []).forEach(r => {
      if (r.type !== 'stock') return;
      const ys = C.yahooSymbol(r.h.symbol, r.h.exchange);
      const q = (quotes || {})[ys];
      if (!q || !fin(q.price)) return;
      if (!(q.volume > 0) || !q.time || q.time < now - 7 * DAY) set[ys] = 1;
    });
    return Object.keys(set);
  }

  const A = {
    newListings: newListings, parseVolume3m: parseVolume3m, parseAvgVolume: parseAvgVolume, VOL_SHOCK: VOL_SHOCK, notTrading: notTrading, volumeCandidates: volumeCandidates, NT_DAYS: NT_DAYS,
    parseSparkStats: parseSparkStats, aggregateStocks: aggregateStocks, buildReports: buildReports, portfolioTable: portfolioTable,
    parseNseDate: parseNseDate, nseDateParam: nseDateParam, dividendAmount: dividendAmount, actionType: actionType,
    parseNseActions: parseNseActions, parseNseEvents: parseNseEvents, dedupeEvents: dedupeEvents, dividendIncome: dividendIncome,
    parseScreenerShareholding: parseScreenerShareholding, parseShTable: parseShTable, shareholdingChange: shareholdingChange,
    xirr: xirr, portfolioXirr: portfolioXirr, periodRefs: periodRefs, monthKeyIST: monthKeyIST, insights: insights, squarify: squarify, heatColor: heatColor, NEAR: NEAR
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = A;
  else root.Analytics = A;
}))(typeof window !== 'undefined' ? window : this);
