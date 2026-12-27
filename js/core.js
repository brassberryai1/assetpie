/* MarketPulse Pro - core logic (pure functions, no DOM). Works in browser (window.Core) and node (module.exports). */
((root => {
  'use strict';
  const DAY = 86400000;
  // 2.10.0: mutual fund codes (Morningstar 0P... ids) helper, loaded before core in the browser
  // 2.18.0: NSE / BSE weekday holidays (js/holidays.js), loaded before core in the browser
  function HOL() { if (root && root.Holidays) return root.Holidays; try { return typeof require === 'function' ? require('./holidays.js') : null; } catch (e) { return null; } }
  function isHoliday(key) { const h = HOL(); return !!(h && h.isHoliday(key)); }
  function setExtraHolidays(list) { const h = HOL(); return h ? h.setExtra(list) : []; }
  function MFC() { if (root && root.MfCodes) return root.MfCodes; try { return typeof require === 'function' ? require('./mfcodes.js') : null; } catch (e) { return null; } }
  // 2.19.5: collapsible folder groups (js/foldtree.js), loaded before core in the browser
  function FT() { if (root && root.FoldTree) return root.FoldTree; try { return typeof require === 'function' ? require('./foldtree.js') : null; } catch (e) { return null; } }
  function fixMf(list) { const m = MFC(); if (m) m.fixDrafts(list, MF_MAP); return list; }
  var MF_MAP = {};
  function setMfMap(m) { MF_MAP = m || {}; }

  // ---------- formatting ----------
  function num(v) {
    if (v === null || v === undefined) return NaN;
    if (typeof v === 'number') return v;
    let s = String(v).trim();
    if (!s) return NaN;
    const neg = /^\(.*\)$/.test(s) || /^-/.test(s) || /\bDr\b/i.test(s);
    s = s.replace(/(rs\.?|inr|₹|,|\s|\(|\)|cr\b|dr\b)/gi, '').replace(/^-/, '');
    if (!/^\d*\.?\d+(e[-+]?\d+)?$/i.test(s)) return NaN;
    const n = parseFloat(s);
    return neg ? -n : n;
  }

  function fmtINR(n, dec) {
    if (n === null || n === undefined || isNaN(n)) return '—';
    if (dec === undefined) dec = 2;
    const sign = n < 0 ? '-' : '';
    const s = Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    return sign + '₹' + s;
  }

  function fmtShort(n) {
    if (n === null || n === undefined || isNaN(n)) return '—';
    const a = Math.abs(n);
    const sign = n < 0 ? '-' : '';
    if (a >= 1e7) return sign + '₹' + (a / 1e7).toLocaleString('en-IN', { maximumFractionDigits: 2 }) + ' Cr';
    if (a >= 1e5) return sign + '₹' + (a / 1e5).toLocaleString('en-IN', { maximumFractionDigits: 2 }) + ' L';
    return sign + '₹' + a.toLocaleString('en-IN', { maximumFractionDigits: 0 });
  }

  function fmtNum(n, dec) {
    if (n === null || n === undefined || isNaN(n)) return '—';
    return Number(n).toLocaleString('en-IN', { maximumFractionDigits: dec === undefined ? 2 : dec });
  }

  function fmtPct(n) {
    if (n === null || n === undefined || isNaN(n) || !isFinite(n)) return '—';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }

  // ---------- dates ----------
  function parseDate(s) {
    if (!s) return null;
    if (s instanceof Date) return isNaN(s) ? null : s;
    if (typeof s === 'number') {
      // Excel serial date
      if (s > 20000 && s < 80000) return new Date(Math.round((s - 25569) * DAY));
      return new Date(s);
    }
    s = String(s).trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/); // dd/mm/yyyy (Indian)
    if (m) { let y = +m[3]; if (y < 100) y += 2000; return new Date(Date.UTC(y, +m[2] - 1, +m[1])); }
    const mon = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
    m = s.match(/^(\d{1,2})[\s\-\/]([A-Za-z]{3})[A-Za-z]*[\s\-\/,]*(\d{2,4})$/);
    if (m && mon[m[2].toLowerCase()] !== undefined) { let yy = +m[3]; if (yy < 100) yy += 2000; return new Date(Date.UTC(yy, mon[m[2].toLowerCase()], +m[1])); }
    const d = new Date(s);
    return isNaN(d) ? null : d;
  }

  function isoDate(d) {
    d = parseDate(d);
    if (!d) return '';
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
  }

  function addMonths(d, months) {
    d = parseDate(d);
    let r = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, d.getUTCDate()));
    // clamp to month end (e.g. 31 Jan + 1 month)
    if (r.getUTCDate() !== d.getUTCDate()) r = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth(), 0));
    return r;
  }

  function fmtDate(d) {
    d = parseDate(d);
    if (!d) return '—';
    const m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return d.getUTCDate() + ' ' + m[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
  }

  // NSE market hours check, in IST regardless of device timezone
  function istNow(now) {
    const t = (now === undefined ? Date.now() : +now) + 5.5 * 3600000;
    const d = new Date(t);
    return { day: d.getUTCDay(), minutes: d.getUTCHours() * 60 + d.getUTCMinutes(), date: d };
  }
  // auto refresh runs until 15:45 IST so the closing price is picked up, then stops
  function isPollWindow(now) {
    const i = istNow(now);
    if (i.day === 0 || i.day === 6 || isHoliday(i.date.toISOString().slice(0, 10))) return false;
    return i.minutes >= 9 * 60 + 15 && i.minutes < 15 * 60 + 45;
  }
  // the latest 15:45 IST of a trading day that has passed, in ms
  function lastPollEnd(now) {
    const t = now ? +now : Date.now();
    for (let n = 0; n < 15; n++) {
      const day = new Date(t + 19800000 - n * 864e5).toISOString().slice(0, 10), end = Date.parse(day + 'T15:45:00+05:30'), wd = new Date(day + 'T00:00:00Z').getUTCDay();
      if (end <= t && wd !== 0 && wd !== 6 && !isHoliday(day)) return end;
    }
    return 0;
  }
  function isMarketOpen(now) {
    const i = istNow(now);
    if (i.day === 0 || i.day === 6) return false;
    if (isHoliday(i.date.toISOString().slice(0, 10))) return false;
    return i.minutes >= 9 * 60 + 15 && i.minutes <= 15 * 60 + 30;
  }

  // ---------- symbols ----------
  // 2.19.9: holdings imported with only an ISIN as their symbol are priced through the Yahoo ticker found for that ISIN
  let ISIN_SYM = {};
  function setIsinMap(m) { ISIN_SYM = m || {}; }
  function yahooSymbol(symbol, exchange) {
    if (!symbol) return '';
    let s = String(symbol).trim().toUpperCase().replace(/\s+/g, '');
    const al0 = aliasOf(s);                          // 6.21: old ticker or broker short name -> the live scrip
    if (al0 && al0.y) return al0.y;
    if (ISIN_SYM[s] && /\.(NS|BO)$/.test(ISIN_SYM[s])) return ISIN_SYM[s];
    if (/^IN[A-Z0-9]{9}\d$/.test(s)) { // 2.19.10: built-in NSE list (js/isinmap.js)
      const G = typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : {});
      if (G.ISIN_NSE && G.ISIN_NSE[s]) return String(G.ISIN_NSE[s]).toUpperCase() + '.NS';
    }
    if (/^IN[A-Z0-9]{9}\d$/.test(s)) { const b0 = bseByIsin(s); if (b0 && b0.ticker) return b0.ticker + '.BO'; } // 2.19.12: BSE-only -> TICKER.BO (Yahoo has no CODE.BO)
    if (/\.(NS|BO)$/.test(s) || s.indexOf('^') === 0) return s;
    if (/^(NSE|BSE):/.test(s)) { exchange = s.slice(0, 3); s = s.slice(4); }
    s = s.replace(/-EQ$|-BE$/, '');
    if (/^\d{6}$/.test(s)) { const bc = bseIdx().byCode[s]; return (bc && bc.ticker ? bc.ticker : s) + '.BO'; } // BSE scrip code -> Yahoo TICKER.BO (2.19.12)
    return s + ((exchange || 'NSE').toUpperCase() === 'BSE' ? '.BO' : '.NS');
  }


  // ---------- 2.19.12: built-in BSE list (js/bsemap.js) + NSE list (js/isinmap.js) ----------
  let BSE_IDX = null;
  function gl() { return typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : {}); }
  // 6.21: identifiers the statement import still carries but today's lists no longer do (renamed tickers, broker short
  // names, ETFs). js/app/symalias.js holds them with the evidence for each; by symbol or by ISIN.
  function aliasOf(v) {
    const T = gl().SYM_ALIAS || {};
    const k = String(v || '').trim().toUpperCase();
    if (!k) return null;
    if (T[k]) return T[k];
    const hit = Object.keys(T).filter(x => T[x] && T[x].isin === k)[0];
    return hit ? T[hit] : null;
  }
  function bseIdx() {
    if (BSE_IDX) return BSE_IDX;
    const G = gl();
    const byIsin = {};
    const byCode = {};
    const byTick = {};
    const all = [];
    String(G.BSE_LIST || '').split(';').forEach(p => {
      const f = p.split('|'); if (f.length < 4) return;
      const o = { code: f[0], isin: f[1], ticker: f[2], name: f[3] };
      byIsin[o.isin] = byIsin[o.isin] || o; byCode[o.code] = o; if (o.ticker) byTick[o.ticker] = byTick[o.ticker] || o; all.push(o);
    });
    const nseByIsin = G.ISIN_NSE || {};
    const nseSym = {};
    Object.keys(nseByIsin).forEach(i => { nseSym[String(nseByIsin[i]).toUpperCase()] = i; });
    BSE_IDX = { byIsin: byIsin, byCode: byCode, byTick: byTick, all: all, nse: nseByIsin, nseSym: nseSym };
    return BSE_IDX;
  }
  function bseByIsin(isin) { return bseIdx().byIsin[String(isin || '').toUpperCase()] || null; }
  // Everything the lists know about a stock, from an ISIN, NSE symbol, BSE code or BSE ticker:
  // { isin, nse, bseCode, name, yahoo } (yahoo = NSE.NS when NSE-listed, else BSECODE.BO), or null
  function listedInfo(v) {
    const I = bseIdx();
    const s = String(v || '').trim().toUpperCase().replace(/\.(NS|BO)$/, '').replace(/^(NSE|BSE):/, '').replace(/-EQ$|-BE$/, '');
    if (!s) return null;
    const al = aliasOf(s);
    if (al) return { isin: al.isin, nse: al.nse || '', bseCode: '', name: al.name || s, yahoo: al.y || '', bseTicker: '', alias: true };
    const isin = /^IN[A-Z0-9]{9}\d$/.test(s) ? s : (/^\d{6}$/.test(s) && I.byCode[s] ? I.byCode[s].isin : (I.nseSym[s] || (I.byTick[s] ? I.byTick[s].isin : '')));
    if (!isin) return null;
    const b = I.byIsin[isin] || null;
    const n = I.nse[isin] ? String(I.nse[isin]).toUpperCase() : '';
    if (!b && !n) return null;
    return { isin: isin, nse: n, bseCode: b ? b.code : '', name: b ? b.name : n, yahoo: n ? n + '.NS' : (b.ticker || b.code) + '.BO', bseTicker: b ? b.ticker : '' };
  }
  // 2.19.13: a short / broker name ('LARSEN & TOUBR', 'LARSENTOUBR', 'TATA CONSULTAN') -> listedInfo, only when exactly one
  // listed company's name starts with it (letters and digits compared, 'LTD' etc. ignored); else null
  function listedByName(v) {
    const k = (x, amp) => {
      const t = String(x || '').toUpperCase()
        .replace(/\(FV.*$/, '').replace(/[-\s]*(EQTY|EQUITY|EQ)(\b|\d|-|\s|\/).*$/, '').replace(/(LTD|IND|INDUSTR)EQ.*$/, '$1')
        .replace(/[-\s]+(RE|RS)\.?\s*\d.*$/, '').replace(/\s*\d+(\.\d+)?\s*\/-?.*$/, '').replace(/\s+(NEW|SHARES?)\b.*$/, '');
      return t.replace(/&/g, amp).replace(/\b(LTD|LIMITED|THE)\b/g, '').replace(/[^A-Z0-9]/g, '');
    };
    const I = bseIdx();
    let best = null;
    const sym = k(v, '&');if (sym.length >= 2) { const li = listedInfo(sym); if (li) return li; } // 'BPCL EQUITY', 'ONGC-EQ-RS.5/-'
    ['AND', ''].forEach(amp => {
      if (best) return;
      const q = k(v, amp); if (q.length < 3) return;
      const hits = [];
      for (let i = 0; i < I.all.length && hits.length < 6; i++) { const nm = k(I.all[i].name, amp); if (nm.indexOf(q) === 0) hits.push({ o: I.all[i], n: nm }); }
      const ex = hits.filter(h => { return h.n === q; });
      if (ex.length === 1) { best = ex[0].o; return; }
      if (q.length < 6 || !hits.length) return;
      hits.sort((x, y) => { return x.n.length - y.n.length; });
      // one match, or a clear shortest one (a cut-off broker name such as RELIANCE INDUS)
      if (hits.length === 1 || (hits.length === 2 && hits[0].n.length <= q.length + 6 && hits[1].n.length > hits[0].n.length + 3)) best = hits[0].o;
    });
    return best ? listedInfo(best.isin) : null;
  }
  // instant offline company search over the BSE list (+ NSE symbols): best matches first
  function localStockSearch(q, max) {
    const I = bseIdx();
    const Q = String(q || '').trim().toUpperCase();
    if (Q.length < 2) return [];
    const words = Q.split(/\s+/);
    const res = [];
    I.all.forEach(o => {
      const n = I.nse[o.isin] ? String(I.nse[o.isin]).toUpperCase() : '';
      const nm = o.name.toUpperCase();
      let sc = 0;
      if (n === Q || o.ticker === Q || o.code === Q || o.isin === Q) sc = 100;
      else if (n.indexOf(Q) === 0 || o.ticker.indexOf(Q) === 0) sc = 60;
      else if (nm.indexOf(Q) === 0) sc = 50;
      else if (words.every(w => { return nm.indexOf(w) >= 0 || n.indexOf(w) >= 0; })) sc = 30;
      if (!sc) return;
      if (n) sc += 5;
      res.push({ sc: sc, o: o, n: n });
    });
    res.sort((a, b) => { return b.sc - a.sc || a.o.name.length - b.o.name.length; });
    return res.slice(0, max || 12).map(r => {
      return { symbol: r.n || r.o.ticker || r.o.code, yahoo: r.n ? r.n + '.NS' : (r.o.ticker || r.o.code) + '.BO', name: r.o.name, exchange: r.n ? 'NSE' : 'BSE', isin: r.o.isin, bseCode: r.o.code };
    });
  }

  // ---------- FD ----------
  const COMP = { monthly: 12, quarterly: 4, 'half-yearly': 2, yearly: 1 };

  function fdMaturityDate(fd) {
    const start = parseDate(fd.startDate);
    if (!start) return null;
    let d = addMonths(start, Math.floor(+fd.tenureMonths || 0));
    if (fd.tenureDays) d = new Date(+d + (+fd.tenureDays) * DAY);
    return d;
  }

  function fdAmountAt(P, ratePct, years, comp) {
    const r = (+ratePct || 0) / 100;
    if (years <= 0) return P;
    if (comp === 'simple') return P * (1 + r * years);
    const n = COMP[comp] || 4;
    return P * Math.pow(1 + r / n, n * years);
  }

  // Solve the annual rate (%) that turns P into M over `years` with the given compounding (bisection).
  function fdSolveRate(P, M, years, comp) {
    if (!(P > 0) || !(M > P) || !(years > 0)) return NaN;
    let lo = 0.001;
    let hi = 40;
    for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (fdAmountAt(P, mid, years, comp) > M) hi = mid; else lo = mid; }
    return Math.round((lo + hi) / 2 * 1000) / 1000;
  }
  // FD calculator. Needs principal + start date + tenure; the rate comes from fd.rate, or is solved from the
  // receipt's maturity amount when the rate is missing. Compounding defaults to quarterly (Indian bank standard).
  function fdValue(fd, asOf) {
    let P = pnum(fd.principal) || 0;
    const start = parseDate(fd.startDate);
    const mat = fdMaturityDate(fd);
    const now = asOf ? (asOf instanceof Date ? asOf : parseDate(asOf)) : new Date();
    const comp = fd.compounding || 'quarterly';
    if (!start || !mat) return { current: P, maturity: +fd.maturityAmount > P ? +fd.maturityAmount : P, maturityDate: null, matured: false, interestEarned: 0, interestAtMaturity: 0, rate: +fd.rate || 0, compounding: comp, incomplete: true };
    const totalYears = (+fd.tenureMonths || 0) / 12 + (+fd.tenureDays || 0) / 365;
    const span = mat - start;
    const elapsedYears = span > 0 ? totalYears * Math.max(0, Math.min(now, mat) - start) / span : 0;
    var rate = +fd.rate || 0;
    let derived = false;
    // 2.19.18: principal missing -> worked out from the receipt's maturity amount and the rate
    let pDerived = false;
    if (!(P > 0) && rate > 0 && +fd.maturityAmount > 0 && totalYears > 0) { P = Math.round(+fd.maturityAmount / fdAmountAt(1, rate, totalYears, comp)); pDerived = true; }
    if (!(rate > 0) && +fd.maturityAmount > P && P > 0) { const rr = fdSolveRate(P, +fd.maturityAmount, totalYears, comp); if (isFinite(rr)) { rate = rr; derived = true; } }
    var maturity = fdAmountAt(P, rate, totalYears, comp);
    var current = fdAmountAt(P, rate, elapsedYears, comp);
    return {
      principalDerived: pDerived, principal: P,
      current: current,
      maturity: maturity,
      maturityDate: mat,
      matured: now >= mat,
      interestEarned: current - P,
      interestAtMaturity: maturity - P,
      rate: rate, rateDerived: derived, compounding: comp,
      // effective annual yield of the compounding frequency (e.g. 7.10% quarterly = 7.29% a year)
      yield: totalYears > 0 && P > 0 ? (Math.pow(maturity / P, 1 / totalYears) - 1) * 100 : 0,
      totalDays: Math.round(span / DAY), elapsedDays: Math.max(0, Math.round((Math.min(now, mat) - start) / DAY)),
      daysLeft: Math.max(0, Math.ceil((mat - now) / DAY))
    };
  }

  const DAY_PCT_MAX = 25;
  const MF_DAY_PCT_MAX = 15;
  function realNum(v) { return typeof v === 'number' && isFinite(v) ? v : NaN; }
  function istDayKey(ms) { return new Date(ms + 5.5 * 3600000).toISOString().slice(0, 10); }
  // 2.18.0: previous TRADING day (skips weekends and NSE / BSE holidays)
  function prevWeekdayKey(key) { let d = new Date(key + 'T00:00:00Z'); do { d = new Date(+d - DAY); } while (d.getUTCDay() === 0 || d.getUTCDay() === 6 || isHoliday(d.toISOString().slice(0, 10))); return d.toISOString().slice(0, 10); }
  // the IST date of the latest NSE session that has started (today after 9:15 on a weekday, else the previous weekday)
  function lastSessionKey(now) {
    const ms = now ? +now : Date.now();
    const d = new Date(ms + 5.5 * 3600000);
    const key = d.toISOString().slice(0, 10);
    const dow = d.getUTCDay();
    if (dow >= 1 && dow <= 5 && !isHoliday(key) && d.getUTCHours() * 60 + d.getUTCMinutes() >= 555) return key;
    return prevWeekdayKey(key);
  }
  function quoteIsCurrent(q, now) {
    if (!q) return false;
    const t = realNum(+q.time) || realNum(+q.ts);
    if (!(t > 0)) return false;
    const ms = now ? +now : Date.now();
    const k = istDayKey(t);
    const last = lastSessionKey(ms);
    if (k < last) return false;
    // 7.73: after the 15:30 close a quote stamped during the session is not the day's price. Only the session's own
    // close - a quote stamped at or after 15:30 IST, the bhavcopy among them - counts, so two devices that fetched at
    // different minutes cannot show two different "today" figures (his 3.65 against 3.58).
    const i = istNow(ms);
    if (i.date.toISOString().slice(0, 10) === last && i.minutes >= 930) {
      const qm = new Date(t + 5.5 * 3600000);
      if (qm.getUTCHours() * 60 + qm.getUTCMinutes() < 930) return false;
    }
    if (!q.stale) return true;
    // 2.19.8: a quote the latest refresh could not update still counts once it carries the session's closing price
    // (quoted at or after 15:25 IST on the latest session): after the close that price is final, so today's change is real.
    const m = new Date(t + 5.5 * 3600000);return k > last || m.getUTCHours() * 60 + m.getUTCMinutes() >= 925;
  }
  // NAV dates: mfapi "30-11-2026", AMFI "30-Nov-2026"
  const MON3 = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  function navDayKey(s) {
    const m = String(s || '').trim().match(/^(\d{1,2})[\-\/ ]([A-Za-z]{3}|\d{1,2})[\-\/ ](\d{4})$/);
    if (!m) { const iso = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return iso ? iso[0] : ''; }
    const mo = isNaN(+m[2]) ? MON3[m[2].toLowerCase()] : +m[2]; if (!mo) return '';
    return m[3] + '-' + (mo < 10 ? '0' : '') + mo + '-' + (+m[1] < 10 ? '0' : '') + (+m[1]);
  }
  // a NAV counts for "today" when it is the newest NAV that can exist: the latest trading day's, or (during the day,
  // before AMCs publish tonight's NAV) the trading day before it. Older NAVs give 0 change.
  function navIsCurrent(nav, now) {
    const k = navDayKey(nav && nav.date); if (!k) return false;
    return k >= prevWeekdayKey(lastSessionKey(now));
  }
  // returns { change, pct, known, flag } for qty units moving from prev to price (sign -1 for shorts).
  // known = false: no usable previous close / NAV (only a positive finite number counts; JSON-cached NaN is null)
  // or an implausible move; such a holding adds 0 and is left out of advances / declines.
  function posNum(v) { return typeof v === 'number' && isFinite(v) && v > 0 ? v : NaN; }
  function dayMove(qty, price, prev, sign, maxPct) {
    price = posNum(price);prev = posNum(prev);sign = sign || 1;
    if (isNaN(price) || isNaN(prev) || !qty) return { change: 0, pct: 0, known: false };
    const raw = (price - prev) / prev * 100;
    const lim = maxPct > 0 ? maxPct : DAY_PCT_MAX;
    // 6.31: a move past the limit stays out of the day total, but the move itself is kept so the card can show it and
    // say why it is not counted. A newly listed scrip on its first session moves far more than any real one-day move.
    if (Math.abs(raw) > lim) return { change: 0, pct: 0, known: false, why: 'big', rawPct: raw, flag: 'Day move of ' + (Math.round(raw * 10) / 10) + '% (price ' + price + ' vs previous ' + prev + ') looks wrong: left out of today\'s total' };
    return { change: qty * (price - prev) * sign, pct: raw * sign, known: true };
  }

  // 7.136: the last price a row actually had, kept on the device. A source that is locked or failing freezes the price
  // here; it never falls back to cost, and never to an older statement price while a real market price exists.
  function lastPxOf(ys) { try { const L = (typeof window !== 'undefined' && window.CACHE) ? window.CACHE.lastPx : null; const r = L && ys ? L[ys] : null; return (r && +r.p > 0) ? r : null; } catch (e) { return null; } }
  function lastNavOf(code) { try { const L = (typeof window !== 'undefined' && window.CACHE) ? window.CACHE.lastNav : null; const r = L && code ? L[code] : null; return (r && +r.n > 0) ? r : null; } catch (e) { return null; } }

  function stockMetrics(h, q, now) {
    const qty = +h.qty || 0;
    const avg = +h.avgPrice || 0;
    let price = q ? realNum(q.price) : NaN;
    let prev = q ? realNum(q.prevClose) : NaN;
    if (!(prev > 0)) prev = NaN;
    let fromFile = false;
    let manual = false;
    if (isNaN(price) && +h.manualPrice > 0) { price = +h.manualPrice; manual = true; } // 2.7.9: value per share set by the user (no market price)
    // 7.136: no quote this time (locked token, failed fetch, relay busy) is not a reason to change the number: the row
    // keeps the last price it actually had, on this device, and says how old it is. Cost is only for a row that has
    // never had any price at all.
    let frozen = null;
    if (isNaN(price)) { frozen = lastPxOf(yahooSymbol(h.symbol, h.exchange)); if (frozen) price = frozen.p; }
    if (isNaN(price) && +h.lastPrice > 0) { price = +h.lastPrice; fromFile = true; } // price from the imported statement
    const cost = qty * avg;
    const short = h.position === 'short';
    const hasPrice = !isNaN(price);
    const mv = hasPrice ? qty * price : cost;
    const pnl = hasPrice ? (short ? cost - mv : mv - cost) : 0;
    // today's change: only a market price from a current (today's session, not stale) quote with a real previous close
    const dm = (hasPrice && !manual && !fromFile && !frozen && quoteIsCurrent(q, now)) ? dayMove(qty, price, prev, short ? -1 : 1, DAY_PCT_MAX) : { change: 0, pct: 0, known: false };
    // 6.31: why today's move is unknown, so a card can say it in words instead of leaving a silent gap. The entry
    // price is never a stand-in for the previous close: 'noPrev' means there is no previous close, full stop.
    let dayWhy = '';
    if (!dm.known) {
      if (!hasPrice) dayWhy = 'noPrice';
      else if (!(qty > 0)) dayWhy = 'noQty';
      else if (manual || fromFile || frozen) dayWhy = 'noQuote';
      else if (!quoteIsCurrent(q, now)) dayWhy = 'notToday';
      else if (!(prev > 0)) dayWhy = 'noPrev';
      else if (dm.why === 'big') dayWhy = 'big';
      else dayWhy = 'noPrev';
    }
    // priceSource: 'live' (fresh quote), 'stale' (last known price; latest refresh failed), 'cost' (no price ever -> valued at cost)
    // 6.31: 'live' means the price belongs to today's session. A price from an earlier session is 'stale' even when the
    // last refresh succeeded: the source label and the date must agree, or a screen can call a six-day-old price live.
    const src = manual ? 'manual' : (frozen ? 'stale' : (fromFile ? 'file' : (hasPrice ? ((q.stale || !quoteIsCurrent(q, now)) ? 'stale' : 'live') : 'cost')));
    return {
      price: price, prevClose: prev, hasPrice: hasPrice, priceSource: src, priceTime: (frozen ? frozen.t : (q && q.time)),
      // 7.08: the 52-week high / low a quote carries, for the sort menu's High and Low orders (NaN when the quote has none)
      high52: q ? realNum(q.high52) : NaN, low52: q ? realNum(q.low52) : NaN,
      exposure: cost, marketValue: mv,
      invested: short ? 0 : cost,
      value: short ? pnl : mv,
      pnl: pnl,
      pnlPct: cost ? (pnl / cost) * 100 : 0,
      dayChange: dm.change,
      dayChangePct: dm.pct,
      dayKnown: !!dm.known,
      dayWhy: dayWhy,
      dayRawPct: isFinite(dm.rawPct) ? dm.rawPct : NaN,
      dayFlag: dm.flag || ''
    };
  }

  function mfMetrics(h, nav, now) {
    const units = +h.units || 0;
    const invested = +h.invested || 0;
    let n = nav ? realNum(nav.nav) : NaN;
    if (!(n > 0)) n = NaN;
    // 2.10.0: a fund with no AMFI NAV yet (e.g. moved from stocks, scheme still being looked up) uses the statement price
    // 7.136: same rule for a fund - a NAV that did not arrive freezes the last NAV the row had, it never drops the
    // holding to what he paid for it while a real NAV exists on this device.
    let frozenNav = null;
    if (!(n > 0)) { frozenNav = lastNavOf(h.schemeCode); if (frozenNav) n = frozenNav.n; }
    const fileNav = !(n > 0) && +h.lastNav > 0 ? +h.lastNav : NaN;
    const value = isNaN(n) ? (fileNav > 0 ? units * fileNav : invested) : units * n;
    const prev = nav ? realNum(nav.prevNav) : NaN;
    const dm = (!isNaN(n) && navIsCurrent(nav, now)) ? dayMove(units, n, prev, 1, MF_DAY_PCT_MAX) : { change: 0, pct: 0, known: false };
    return {
      price: isNaN(n) ? fileNav : n, prevClose: prev > 0 ? prev : NaN, // 3.14: previous NAV (today's per-unit move = price - prevClose when dayKnown)
      hasPrice: !isNaN(n), priceSource: isNaN(n) ? (frozenNav ? 'stale' : (fileNav > 0 ? 'file' : 'cost')) : 'nav', invested: invested, value: value, priceTime: frozenNav ? frozenNav.t : NaN,
      pnl: value - invested, pnlPct: invested ? ((value - invested) / invested) * 100 : 0,
      dayChange: dm.change,
      dayChangePct: dm.pct,
      dayKnown: !!dm.known,
      dayFlag: dm.flag || ''
    };
  }

  function otherMetrics(h) {
    const inv = +h.invested || 0;
    let val = (h.currentValue === '' || h.currentValue === undefined || h.currentValue === null) ? inv : +h.currentValue;
    if (isNaN(val)) val = inv;
    return { invested: inv, value: val, pnl: val - inv, pnlPct: inv ? ((val - inv) / inv) * 100 : 0, dayChange: 0, dayChangePct: 0 };
  }

  const CLASS_LABEL = { stock: 'Stocks', mf: 'Mutual Funds', fd: 'Fixed Deposits', ppf: 'PPF', epf: 'EPF', nps: 'NPS', gold: 'Gold', sgb: 'SGBs', bond: 'Bonds', realestate: 'Real Estate', crypto: 'Crypto', other: 'Other' };

  function assetClass(h) {
    if (h.type === 'other') return h.subtype || 'other';
    return h.type;
  }

  function holdingRow(h, ctx, asOf) {
    var m;
    var name;
    let sub = '';
    if (h.type === 'stock') {
      const ys = yahooSymbol(h.symbol, h.exchange);
      m = stockMetrics(h, ctx.quotes && ctx.quotes[ys]);
      name = stockName(h);
      sub = stockLabel(h) + ' · ' + (h.exchange || 'NSE') + (h.isin && cleanSymbol(h.isin) !== cleanSymbol(stockLabel(h)) && isCodeLike(h.symbol) ? ` · ${cleanSymbol(h.isin)}` : '') + (h.position === 'short' ? ' · SHORT' : '') + ' · ' + fmtNum(h.qty, 4) + ' sh';
    } else if (h.type === 'mf') {
      m = mfMetrics(h, ctx.navs && ctx.navs[h.schemeCode]);
      name = h.name || (h.schemeCode ? `Scheme ${h.schemeCode}` : (h.msId ? `Mutual fund ${h.msId}` : 'Mutual fund'));
      sub = (h.folio ? `Folio ${h.folio} · ` : '') + fmtNum(h.units, 3) + ' units' + (h.sipActive ? ` · SIP · ${(h.sipFrequency === 'weekly' ? 'weekly' : 'monthly')}` : (h.sipInstallment ? ' · SIP' : ''));
    } else if (h.type === 'fd') {
      const f = fdValue(h, asOf);
      const fP = pnum(h.principal) || (f.principalDerived ? f.principal : 0);
      if (!isFinite(f.current)) f.current = fP;
      if (!isFinite(f.interestEarned)) f.interestEarned = f.current - fP;
      // 2.8.0: a matured FD is NOT closed automatically. It keeps counting in net worth at its maturity value
      // (the receipt's maturity amount when known) until the user marks it Redeemed or Renewed (fdInactive).
      if (f.matured) { const recM = pnum(h.maturityAmount); if (recM > fP) { f.current = recM; f.interestEarned = recM - fP; } f.notRedeemed = true; }
      m = { invested: fP, value: f.current, pnl: f.interestEarned, pnlPct: fP ? f.interestEarned / fP * 100 : 0, dayChange: 0, dayChangePct: 0, fd: f };
      name = (h.bank || 'FD');
      sub = (+h.rate || 0) + '% · matures ' + fmtDate(f.maturityDate);
    } else if (isDebt(h)) {
      const sg = isSgb(h);
      const qd = h.symbol && ctx.quotes ? ctx.quotes[yahooSymbol(h.symbol, h.exchange)] : null;
      m = sg ? sgbMetrics(h, qd, asOf) : bondMetrics(h, qd, asOf);
      name = h.name || h.series || h.symbol || (sg ? 'Sovereign Gold Bond' : 'Bond');
      const md = sg ? m.sgb.maturityDate : m.bond.maturityDate;
      sub = (sg ? 'SGB' : `Bond${(+h.coupon > 0 ? ` · ${(+h.coupon)}%` : '')}`) + (h.symbol ? ` · ${cleanSymbol(h.symbol)}` : '') + (+h.qty > 0 ? ` · ${fmtNum(h.qty, 4)}${(sg ? ' g' : ' units')}` : '') + (md ? ` · ${(m.matured ? 'matured ' : 'matures ')}${fmtDate(md)}` : '') + (debtRedeemed(h) ? ' · REDEEMED' : '');
    } else {
      m = otherMetrics(h);
      name = h.name || CLASS_LABEL[assetClass(h)] || 'Investment';
      sub = CLASS_LABEL[assetClass(h)] || 'Other';
    }
    const mem = (ctx.members || []).filter(x => { return x.id === h.memberId; })[0];
    return {
      id: h.id, type: h.type, cls: assetClass(h), name: name, sub: sub,
      memberId: h.memberId, member: mem ? mem.name : 'Unassigned',
      invested: m.invested, value: m.value, pnl: m.pnl, pnlPct: m.pnlPct,
      dayChange: m.dayChange || 0, dayChangePct: m.dayChangePct || 0, m: m, h: h
    };
  }

  // 2.6: view filter by asset class: 'stock' | 'mf' | 'fd' | 'other' (PPF, EPF, NPS, gold, bonds, property...)
  // 2.7.9: an FD marked Redeemed (paid out; stored as 'closed') or Renewed no longer counts in net worth or any total.
  // 2.8.0: maturity alone never makes an FD inactive (no auto-close).
  // 2.14.5: 'redeemed' is accepted as the same as 'closed' (the stored value stays 'closed' for older backups / devices).
  function fdRedeemed(h) { return !!h && h.type === 'fd' && (h.fdStatus === 'closed' || h.fdStatus === 'redeemed'); }
  function fdInactive(h) { return fdRedeemed(h) || (!!h && h.type === 'fd' && h.fdStatus === 'renewed'); }
  // 2.14.6: SGBs and bonds are their own classes ('sgb', 'bond')
  // 7.179: which metal a holding is made of, so Portfolio Breakdown can show Gold and Silver as their own lines.
  // Only what is provably a metal lands there: an SGB, an Other > Gold / Other > Silver entry, or a gold / silver ETF
  // recognised by its symbol (GOLDBEES, ICICISILVE ...) or by a name that says gold or silver AND ETF / BeES / Fund.
  // A jewellery entry named "Gold chain" is not an exchange instrument and is left alone. Nothing here changes a
  // value: it only says which line a holding is counted on.
  var GOLD_SYMBOLS = { GOLDBEES: 1, GOLDSHARE: 1, GOLDETF: 1, SETFGOLD: 1, HDFCGOLD: 1, AXISGOLD: 1, ICICIGOLD: 1, KOTAKGOLD: 1, IDBIGOLD: 1, QGOLDHALF: 1, SBIGETS: 1, GOLDCASE: 1, LICMFGOLD: 1, TATAGOLD: 1, BSLGOLDETF: 1, MOGSEC: 1, ESGOLD: 1, GOLD1: 1, GOLDIETF: 1 };
  var SILVER_SYMBOLS = { SILVERBEES: 1, SILVERETF: 1, SILVER: 1, SETFSILVER: 1, ICICISILVE: 1, SBISILVER: 1, TATSILV: 1, AXISSILVER: 1, HDFCSILVER: 1, MOSILVER: 1, SILVERIETF: 1 };
  function metalClass(h) {
    if (!h) return '';
    try { if (isSgb(h)) return 'gold'; } catch (e) { }
    const nm = String(h.name || '');
    if (h.type === 'other') {
      if (h.subtype === 'gold') return 'gold';
      if (h.subtype === 'silver') return 'silver';
      if (/\bsilver\b/i.test(nm)) return 'silver';
      if (/\bgold\b/i.test(nm)) return 'gold';
      return '';
    }
    if (h.type === 'stock') {
      const sym = String(h.symbol || '').trim().toUpperCase().replace(/\.(NS|BO)$/, '');
      if (SILVER_SYMBOLS[sym]) return 'silver';
      if (GOLD_SYMBOLS[sym]) return 'gold';
      if (/(etf|bees|fund)/i.test(nm)) {
        if (/\bsilver\b/i.test(nm)) return 'silver';
        if (/\bgold\b/i.test(nm)) return 'gold';
      }
    }
    return '';
  }
  function viewClass(h) { const t = h && h.type; if (t === 'stock' || t === 'mf' || t === 'fd') return t; if (isSgb(h)) return 'sgb'; if (isBond(h)) return 'bond'; return 'other'; }
  const SGB_RATE = 2.5;
  const SGB_MONTHS = 96;
  const BOND_FREQ = { monthly: 1, quarterly: 3, 'half-yearly': 6, yearly: 12 };
  function isSgb(h) { return !!h && h.type === 'other' && h.subtype === 'sgb'; }
  function isBond(h) { return !!h && h.type === 'other' && h.subtype === 'bond'; }
  function isDebt(h) { return isSgb(h) || isBond(h); }
  function debtRedeemed(h) { return isDebt(h) && (h.debtStatus === 'redeemed' || h.debtStatus === 'closed'); }
  function holdingInactive(h) { return fdInactive(h) || fdMaturedUncredited(h) || debtRedeemed(h) || soldOut(h); }
  // ---------- 4.01: buy more / sell a stock or fund, close an FD early (average-cost method) ----------
  // Each trade is kept with the holding in h.txns: [{ t: 'buy' | 'sell' | 'close', qty, price, date, pnl, amount }], so
  // it syncs like the rest. Holdings saved before 4.01 have no txns and work as before. A sell adds to h.realizedPnl
  // (the field statements already import). Selling everything keeps the holding, marked soldOut (date), out of totals.
  function heldUnits(h) { return h.type === 'mf' ? (+h.units || 0) : (+h.qty || 0); }
  function soldOut(h) { return !!h && !!h.soldOut && (h.type === 'stock' || h.type === 'mf') && !(heldUnits(h) > 0); }
  function avgCost(h) { const q = heldUnits(h); return h.type === 'mf' ? (q > 0 ? (+h.invested || 0) / q : 0) : (+h.avgPrice || 0); }
  function rnd(v, d) { const f = Math.pow(10, d); return Math.round(v * f) / f; }
  function tradeOk(h, qty, price) { return !!h && (h.type === 'stock' || h.type === 'mf') && h.position !== 'short' && +qty > 0 && +price > 0; }
  function buyMore(h, qty, price, date) {
    if (!tradeOk(h, qty, price)) return false;
    qty = +qty;price = +price;
    const q0 = heldUnits(h);
    const cost = avgCost(h) * q0 + qty * price;
    const q1 = rnd(q0 + qty, 6);
    if (h.type === 'mf') { h.units = q1; h.invested = rnd(cost, 2); } else { h.qty = q1; h.avgPrice = rnd(cost / q1, 4); }
    delete h.soldOut;
    (h.txns = h.txns || []).push({ t: 'buy', qty: qty, price: price, date: date || '' });
    return true;
  }
  function sellUnits(h, qty, price, date) {
    if (!tradeOk(h, qty, price)) return null;
    qty = +qty;price = +price;
    const q0 = heldUnits(h);if (qty > q0 + 1e-9) return null;
    const avg = avgCost(h);
    const known = avg > 0;   // 6.75: no cost, no realised figure - a dash beats a plausible wrong number
    const pnl = known ? rnd((price - avg) * qty, 2) : null;
    let q1 = rnd(q0 - qty, 6);
    if (q1 < 1e-9) q1 = 0;
    if (h.type === 'mf') { h.units = q1; h.invested = rnd(avg * q1, 2); } else h.qty = q1;
    if (known) h.realizedPnl = rnd((+h.realizedPnl || 0) + pnl, 2);
    if (!q1) h.soldOut = date || isoDate(new Date());
    (h.txns = h.txns || []).push({ t: 'sell', qty: qty, price: price, date: date || '', pnl: pnl });
    return pnl;
  }
  function fdCloseEarly(h, date, amount) {
    if (!h || h.type !== 'fd' || !(+amount > 0) || !date) return null;
    const P = pnum(h.principal) || fdValue(h).principal || 0;
    const gain = rnd(+amount - P, 2);
    h.fdStatus = 'closed';h.closedDate = date;h.closedEarly = 1;h.closeAmount = +amount;h.realizedPnl = gain;
    (h.txns = h.txns || []).push({ t: 'close', date: date, amount: +amount, pnl: gain });
    return gain;
  }
  // ---------- 6.75: a holding leaving the portfolio records what came back ----------
  // Every exit is one event with a date and an amount he entered: a sell, a short cover, an FD credited at maturity, an
  // SGB or bond redeemed. A realised figure is only worked out when the cost is known; when it is not, the trade is kept
  // with pnl: null and the screens print a dash, never a number built on a guessed average.
  function fyOf(iso) {
    const d = parseDate(iso); if (!d) return '';
    const y = d.getFullYear(), m = d.getMonth();   // Indian financial year: 1 April to 31 March
    const start = m >= 3 ? y : y - 1;
    return start + '-' + String((start + 1) % 100).padStart(2, '0');
  }
  function fyLabel(fy) { const p = String(fy || '').split('-'); return p.length === 2 ? 'FY ' + p[0] + '-' + p[1] : fy; }
  // the whole realised history, split by financial year, from the trades themselves (each has a date and an amount)
  function realizedLedger(state) {
    const out = { years: [], undated: { pnl: 0, count: 0 }, dated: 0, total: 0 };
    const by = {};
    ((state && state.holdings) || []).forEach(h => {
      let dated = 0;
      (h.txns || []).forEach(t => {
        if (!t || typeof t.pnl !== 'number' || !isFinite(t.pnl)) return;
        const fy = fyOf(t.date); if (!fy) return;
        const b = by[fy] || (by[fy] = { fy: fy, pnl: 0, count: 0, entries: [] });
        b.pnl = rnd(b.pnl + t.pnl, 2); b.count++; dated += t.pnl;
        b.entries.push({ date: t.date, name: (h.name || h.bank || h.symbol || h.schemeCode || 'Holding'), id: h.id, kind: t.t, pnl: t.pnl });
      });
      // anything in realizedPnl that no dated trade explains came from a statement header, which carries no date
      const rest = rnd((+h.realizedPnl || 0) - dated, 2);
      if (rest) { out.undated.pnl = rnd(out.undated.pnl + rest, 2); out.undated.count++; }
    });
    out.years = Object.keys(by).sort().reverse().map(k => by[k]);
    out.dated = rnd(out.years.reduce((a, b) => a + b.pnl, 0), 2);
    out.total = rnd(out.dated + out.undated.pnl, 2);
    return out;
  }
  function realizedThisFy(state, asOf) {
    const fy = fyOf(isoDate(asOfDate(asOf)));
    const L = realizedLedger(state);
    const y = L.years.filter(x => x.fy === fy)[0];
    return y ? y.pnl : 0;
  }
  // a matured FD is money in the bank, not money invested: it leaves net worth on its maturity date by itself and waits,
  // marked credit pending, until the amount received is recorded - which is what turns its interest into realised profit
  function fdMaturityValueOf(h) {
    const f = fdValue(h);
    const m = pnum(h && h.maturityAmount);
    return m > 0 ? m : Math.round(f.maturity || pnum(h && h.principal) || 0);
  }
  // 6.81: the same FD must not go in twice. A deposit advice is identified by its own deposit number; a receipt that
  // prints none is identified by the company, the principal and the deposit date together. Nothing is merged or
  // overwritten here - the caller shows him the FD that is already there and lets him decide.
  function fdKey(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  // 6.85: a masked number is not a deposit number. An FD saved by a build before 6.80 can carry the bank account the
  // money moved through ("00XXXXXXXX4085") as its FD number; both sides of the comparison are judged the same way.
  function fdNoUsable(s) { const k = fdKey(s); return !!k && !/X{2,}/.test(k); }
  // company + principal + deposit date, the identity a receipt without a deposit number is matched on
  function fdTriple(h) {
    const bank = fdKey(h && h.bank);
    const prin = Math.round((+((h && h.principal) || 0)) * 100);
    const date = String((h && h.startDate) || '');
    return (bank && prin > 0 && date) ? { bank: bank, prin: prin, date: date } : null;
  }
  function fdDuplicateIn(list, h) {
    if (!h || h.type !== 'fd') return null;
    const no = fdNoUsable(h.fdNo) ? fdKey(h.fdNo) : '';
    const others = (list || []).filter(x => { return x && x.type === 'fd' && x.id !== h.id; });
    // the deposit number settles it whenever both sides carry one
    if (no) {
      const same = others.filter(x => { return fdNoUsable(x.fdNo) && fdKey(x.fdNo) === no; });
      if (same.length) return same[0];
    }
    // 6.85: when the stored row carries no usable number (an FD saved before 6.81 existed, or one saved with the
    // masked bank account as its number) the number cannot decide it, so company + principal + deposit date does - for
    // that row only. A row that carries a different deposit number is a different FD and is never matched this way.
    const t = fdTriple(h);
    if (!t) return null;
    const same = others.filter(x => {
      if (no && fdNoUsable(x.fdNo)) return false;
      const o = fdTriple(x);
      return o && o.bank === t.bank && o.prin === t.prin && o.date === t.date;
    });
    return same.length ? same[0] : null;
  }
  // 6.81/6.85: true when the check could not be made at all. The caller then ADDS the FD and says the check could not
  // be made - it never guesses that it is a duplicate, and never guesses that it is new. A number on the new record is
  // not enough on its own: if a stored FD has no number of its own, that row can only be matched on the triple.
  function fdDupUnknown(h, list) {
    if (!h || h.type !== 'fd') return false;
    const no = fdNoUsable(h.fdNo);
    const t = fdTriple(h);
    const rows = (list || []).filter(x => { return x && x.type === 'fd' && x.id !== h.id; });
    if (!no && !t) return true;                            // nothing to compare with at all
    if (!no) return false;                                 // no number, but the triple compares against every row
    if (!t) return rows.some(x => { return !fdNoUsable(x.fdNo); });   // a number, no triple: only numbered rows are settled
    // both rules apply: certain, unless a stored row carries neither a number nor a triple and so cannot be ruled out
    return rows.some(x => { return !fdNoUsable(x.fdNo) && !fdTriple(x); });
  }
  function fdMaturedUncredited(h) {
    if (!h || h.type !== 'fd' || fdInactive(h)) return false;
    return !!fdValue(h).matured;
  }
  function fdPendingCredit(h) { return fdMaturedUncredited(h) ? fdMaturityValueOf(h) : 0; }
  function fdMature(h, date, amount) {
    if (!h || h.type !== 'fd' || !(+amount > 0) || !date) return null;
    const P = pnum(h.principal) || fdValue(h).principal || 0;
    const gain = P > 0 ? rnd(+amount - P, 2) : null;
    h.fdStatus = 'closed'; h.closedDate = date; h.closedAtMaturity = 1; h.closeAmount = +amount;
    delete h.closedEarly;
    if (gain !== null) h.realizedPnl = rnd((+h.realizedPnl || 0) + gain, 2);
    (h.txns = h.txns || []).push({ t: 'mature', date: date, amount: +amount, pnl: gain });
    return gain;
  }
  function debtCost(h) { const q = +h.qty || 0, ap = +h.avgPrice || 0; return q > 0 && ap > 0 ? q * ap : (pnum(h.invested) || 0); }
  function debtRedeem(h, date, amount) {
    if (!isDebt(h) || !(+amount > 0) || !date) return null;
    const cost = debtCost(h);
    const gain = cost > 0 ? rnd(+amount - cost, 2) : null;
    h.debtStatus = 'redeemed'; h.closedDate = date; h.closeAmount = +amount;
    if (gain !== null) h.realizedPnl = rnd((+h.realizedPnl || 0) + gain, 2);
    (h.txns = h.txns || []).push({ t: 'redeem', date: date, amount: +amount, pnl: gain });
    return gain;
  }
  // a short is not sold, it is covered: he sold borrowed shares at avgPrice and buys them back at price
  function coverOk(h, qty, price) { return !!h && h.type === 'stock' && h.position === 'short' && +qty > 0 && +price > 0; }
  function coverShort(h, qty, price, date) {
    if (!coverOk(h, qty, price)) return null;
    qty = +qty; price = +price;
    const q0 = +h.qty || 0;
    if (qty > q0 + 1e-9) return null;
    const sold = +h.avgPrice || 0;
    const pnl = sold > 0 ? rnd((sold - price) * qty, 2) : null;
    let q1 = rnd(q0 - qty, 6);
    if (q1 < 1e-9) q1 = 0;
    h.qty = q1;
    if (pnl !== null) h.realizedPnl = rnd((+h.realizedPnl || 0) + pnl, 2);
    if (!q1) h.soldOut = date || isoDate(new Date());
    (h.txns = h.txns || []).push({ t: 'cover', qty: qty, price: price, date: date || '', pnl: pnl });
    return pnl;
  }
  // "SGB" alone counts only with a year / series / gold / bond word after it (never "SGB Logistics Ltd")
  const SGB_NAME = /SOVEREIGN\s*GOLD|\bSOV\.?\s*GOLD\b|\bGOLD\s*BONDS?\b|\bSGBS?\b(?=.*(\d{2}|SERIES|\bSR\b|TRANCHE|GOLD|BOND))/i;
  const SGB_SYM = /^SGB[A-Z]{0,6}\d{2,4}[A-Z]{0,6}$/;
  const FUNDISH = /\b(ETF|BEES|FUNDS?|INDEX|MUTUAL|GROWTH|IDCW|PLAN|SCHEME OF)\b/i;
  function debtParts(h) {
    let sym = String((h && h.symbol) || '').toUpperCase().replace(/\s+/g, '').replace(/^(NSE|BSE):/, '').replace(/\.(NS|BO)$/, '');
    let series = '';
    const sm = sym.match(/^(.+)-([A-Z0-9]{2})$/);
    if (sm) { sym = sm[1]; series = sm[2]; }
    let isin = String((h && h.isin) || '').toUpperCase().replace(/\s+/g, '');
    if (!/^IN[A-Z0-9]{10}$/.test(isin)) isin = /^IN[A-Z0-9]{10}$/.test(sym) ? sym : '';
    return { sym: sym, series: series, isin: isin, name: String((h && h.name) || '').toUpperCase().replace(/\s+/g, ' ').trim() };
  }
  // 'sgb' | 'bond' | '' for a stock-like holding or import draft. Conservative: an equity-share ISIN (INE....01...)
  // or a fund / ETF name is never a bond (e.g. BHARAT BOND ETF, a company called "... Bonds Ltd").
  function debtKind(h) {
    if (!h || h.type === 'mf' || h.position === 'short') return '';
    const p = debtParts(h);
    const n = p.name;
    const s = p.sym;
    const isin = p.isin;
    if (FUNDISH.test(n) || /^INF/.test(isin) || /(BEES|ETF)$/.test(s) || /^EBBETF/.test(s)) return '';
    const eqIsin = /^IN[E9][A-Z0-9]{4}0[1-6][A-Z0-9]{2}\d$/.test(isin);
    // central / state government securities: IN + 2-digit issuer code + 20YY (IN0020200153 = SGB 2020-21 Sr III, IN1520... = SDL)
    const govIsin = /^IN\d{2}(19|20)\d{2}[A-Z0-9]{4}$/.test(isin);
    const gold = SGB_NAME.test(n) || /\bGOLD\b/.test(n) && /\bBOND/.test(n);
    if (!eqIsin && (SGB_SYM.test(s) || p.series === 'GB' || gold || (govIsin && /GOLD|SGB/.test(n + ' ' + s)))) return 'sgb';
    if (eqIsin) return '';
    if (govIsin || /^INE[A-Z0-9]{4}0[78][A-Z0-9]{2}\d$/.test(isin)) return 'bond';
    if (/^(N[0-9A-Z]|GS|TB|SG)$/.test(p.series)) return 'bond';
    if (/^\d{3,4}GS20\d{2}[A-Z]?$/.test(s) || /^(91|182|364)D\d{6}$/.test(s)) return 'bond';
    if (/\bPREF(ERENCE)?\b/.test(n)) return '';
    const coupon = /(^|[^\d.])\d{1,2}(\.\d{1,4})?\s*%/.test(n) || /\b\d{1,2}\.\d{1,4}\s*(GS|GOI|SDL)\b/.test(n);
    const year = /\b(19|20)\d{2}\b/.test(n) || /\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*[\s\-']*\d{2}\b/.test(n);
    const strong = /\b(NCDS?|DEBENTURES?|G-?SECS?|GOI|T-?BILLS?|TREASURY BILLS?|SDL|TAX ?FREE|STRIPS)\b/.test(n);
    const bondWord = /\bBONDS?\b/.test(n) && !/\bBONDS?\s*(LTD|LIMITED|INDIA|CORP|CO)\b\.?\s*$/.test(n);
    if (coupon && (year || strong || bondWord)) return 'bond';
    if ((strong || bondWord) && year) return 'bond';
    return '';
  }
  const MON_IX = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11 };
  // NSE SGB symbols carry the maturity month and year: SGBFEB32IV = matures Feb 2032 (issued Feb 2024, Series IV)
  function sgbSeriesInfo(symbol) {
    const m = debtParts({ symbol: symbol }).sym.match(/^SGB(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)(\d{2})/);
    if (!m) return null;
    const mat = new Date(Date.UTC(2000 + +m[2], MON_IX[m[1]], 15));
    return { maturityDate: isoDate(mat), issueDate: isoDate(addMonths(mat, -SGB_MONTHS)), estimated: true };
  }
  function asOfDate(asOf) { if (asOf === undefined || asOf === null || asOf === '') return new Date(); if (asOf instanceof Date) return asOf; return typeof asOf === 'number' ? new Date(asOf) : (parseDate(asOf) || new Date()); }
  function sgbMaturityDate(h) { const m = parseDate(h.maturityDate); if (m) return m; const i = parseDate(h.issueDate); return i ? addMonths(i, SGB_MONTHS) : null; }
  // interest 2.5% a year on the issue price, paid every 6 months from the issue date (last payout with the redemption)
  function sgbInterest(h, asOf) {
    const now = asOfDate(asOf);
    const units = +h.qty || 0;
    const ip = +h.issuePrice || +h.avgPrice || 0;
    const rate = h.rate === undefined || h.rate === null || h.rate === '' ? SGB_RATE : +h.rate || 0;
    const per = units * ip * rate / 100 / 2;
    const issue = parseDate(h.issueDate);
    const mat = sgbMaturityDate(h);
    const from = parseDate(h.buyDate);
    const o = { rate: rate, perPayout: per, perYear: per * 2, paid: 0, paidCount: 0, next: null, nextAmount: 0, accrued: 0, remaining: 0, issueDate: issue, maturityDate: mat, matured: !!mat && now >= mat };
    if (!issue || !mat || !(per > 0)) return o;
    let last = from && from > issue ? from : issue;
    for (let k = 1; k <= 40; k++) {
      let d = addMonths(issue, 6 * k); if (d > mat) d = mat;
      if (d <= now) { if (!from || d > from) { o.paidCount++; o.paid += per; } last = d > last ? d : last; }
      else { if (!o.next) o.next = d; o.remaining++; }
      if (+d >= +mat) break;
    }
    if (o.next) { o.nextAmount = per; const span = o.next - last; o.accrued = span > 0 ? per * Math.max(0, Math.min(1, (now - last) / span)) : 0; }
    return o;
  }
  // coupon dates step back from the maturity date every 12 / 6 / 3 / 1 months
  function bondCoupon(h, asOf) {
    const now = asOfDate(asOf);
    const qty = +h.qty || 0;
    const face = +h.faceValue || 0;
    const c = +h.coupon || 0;
    const months = BOND_FREQ[h.couponFreq || 'yearly'];
    const mat = parseDate(h.maturityDate);
    const issue = parseDate(h.issueDate);
    const o = { coupon: c, freq: h.couponFreq || 'yearly', perCoupon: 0, perYear: qty * face * c / 100, accrued: 0, next: null, nextAmount: 0, last: null, maturityDate: mat, matured: !!mat && now >= mat };
    if (!mat || !months || !(c > 0) || !(face > 0) || !(qty > 0)) return o;
    o.perCoupon = qty * face * c / 100 * months / 12;
    if (o.matured) return o;
    let k = 1;
    let prev = addMonths(mat, -months);
    while (prev > now && k < 1200) { k++; prev = addMonths(mat, -months * k); }
    var next = addMonths(mat, -months * (k - 1)), last = issue && issue > prev ? issue : prev;
    o.next = next;o.last = last;o.nextAmount = o.perCoupon;
    const span = next - prev;o.accrued = span > 0 ? o.perCoupon * Math.max(0, Math.min(1, (now - last) / span)) : 0;
    return o;
  }
  function legacyDebt(h) { const o = otherMetrics(h); o.legacy = true; o.priceSource = 'manual'; return o; }
  // value: live exchange price of the SGB symbol > manual price per gram > statement price > issue / buy price
  function sgbMetrics(h, q, asOf) {
    if (!(+h.qty > 0)) { const lo = legacyDebt(h); lo.sgb = sgbInterest(h, asOf); return lo; }
    let hh = h; if (!(+h.avgPrice > 0) && +h.issuePrice > 0) hh = Object.assign({}, h, { avgPrice: +h.issuePrice });
    const m = stockMetrics(hh, h.symbol ? q : null, asOf === undefined ? undefined : +asOfDate(asOf));
    m.sgb = sgbInterest(h, asOf); m.matured = m.sgb.matured;
    return m;
  }
  // value: live price (listed bond) > manual price > statement price > face value; a matured bond is valued at face
  // value (its redemption amount) and keeps counting until it is marked Redeemed.
  function bondMetrics(h, q, asOf) {
    if (!(+h.qty > 0)) { const lo = legacyDebt(h); lo.bond = bondCoupon(h, asOf); return lo; }
    const face = +h.faceValue || 0;
    const cp = bondCoupon(h, asOf);
    const hh = Object.assign({}, h);
    let faceUsed = false;
    if (!(+hh.avgPrice > 0) && face > 0) hh.avgPrice = face;
    if (cp.matured && face > 0) { hh.manualPrice = face; hh.lastPrice = 0; faceUsed = true; }
    else if (!(+h.manualPrice > 0) && !(+h.lastPrice > 0) && face > 0) { hh.lastPrice = face; faceUsed = true; }
    const m = stockMetrics(hh, h.symbol && !cp.matured ? q : null, asOf === undefined ? undefined : +asOfDate(asOf));
    if (faceUsed && (m.priceSource === 'file' || m.priceSource === 'manual')) m.priceSource = 'face';
    cp.faceValue = face;cp.redemption = (+h.qty || 0) * face;
    m.bond = cp;m.matured = cp.matured;
    return m;
  }
  function couponText(c) { return { monthly: 'monthly', quarterly: 'quarterly', 'half-yearly': 'half-yearly', yearly: 'yearly', none: 'cumulative / zero coupon' }[c || 'yearly'] || 'yearly'; }
  // move a stock (or an Other > Gold holding named like an SGB) to SGB / Bonds; keeps every field, remembers where it
  // came from (debtFrom) for Undo. Returns true when it changed.
  function toDebt(h, kind) {
    if (!h || (kind !== 'sgb' && kind !== 'bond')) return false;
    if (isDebt(h) && h.subtype === kind) return false;
    if (!h.debtFrom) h.debtFrom = { type: h.type, subtype: h.subtype === undefined ? null : h.subtype };
    const qty = +h.qty || 0;
    if (h.type === 'other') {
      // Other > Gold: invested / current value become a price per gram when units are known (same value as before)
      if (qty > 0 && +h.invested > 0 && !(+h.avgPrice > 0)) h.avgPrice = +h.invested / qty;
      if (qty > 0 && h.currentValue !== '' && h.currentValue !== undefined && h.currentValue !== null && isFinite(+h.currentValue) && !(+h.manualPrice > 0)) h.manualPrice = +h.currentValue / qty;
    } else {
      h.type = 'other';
      if (qty > 0 && +h.avgPrice > 0 && !(+h.invested > 0)) h.invested = qty * +h.avgPrice;
      if (qty > 0 && +h.lastPrice > 0 && (h.currentValue === undefined || h.currentValue === '')) h.currentValue = qty * +h.lastPrice;
    }
    h.subtype = kind;
    const pp = debtParts(h);
    if (h.symbol && pp.series) { if (kind === 'bond' && !h.nseSeries) h.nseSeries = pp.series; h.symbol = pp.sym; } // SGBFEB32IV-GB -> SGBFEB32IV
    if (h.symbol && /\s/.test(String(h.symbol).trim())) h.symbol = ''; // a name in the symbol column
    if (kind === 'sgb') {
      if (!(+h.issuePrice > 0) && +h.avgPrice > 0) h.issuePrice = +h.avgPrice;
      if (!h.series) h.series = h.name || h.symbol || '';
      const si = h.symbol ? sgbSeriesInfo(h.symbol) : null;
      if (si && !h.issueDate && !h.maturityDate) { h.issueDate = si.issueDate; h.maturityDate = si.maturityDate; h.datesEstimated = 1; }
    } else {
      const cm = String(h.name || '').match(/(^|[^\d.])(\d{1,2}(?:\.\d{1,4})?)\s*%/);
      if (cm && !(+h.coupon > 0)) h.coupon = +cm[2];
    }
    return true;
  }
  function undoDebt(h) {
    if (!h || !h.debtFrom) return false;
    h.type = h.debtFrom.type || 'stock';
    if (h.debtFrom.subtype === null || h.debtFrom.subtype === undefined) delete h.subtype; else h.subtype = h.debtFrom.subtype;
    delete h.debtFrom; h.debtKeep = 1;
    return true;
  }
  // stocks that are SGBs / bonds and Other > Gold holdings named like an SGB. Never deletes; holdings moved back by the
  // user (debtKeep) are left alone. Returns [{ id, kind, from }].
  function reclassifyDebt(st) {
    const moved = [];
    ((st && st.holdings) || []).forEach(h => {
      if (!h || h.debtKeep) return;
      let kind = '';
      if (h.type === 'stock') kind = debtKind(h);
      else if (h.type === 'other' && h.subtype === 'gold' && SGB_NAME.test(String(h.name || '') + ' ' + String(h.notes || ''))) kind = 'sgb';
      if (!kind) return;
      const from = h.type === 'stock' ? 'stock' : 'gold';
      if (toDebt(h, kind)) moved.push({ id: h.id, kind: kind, from: from });
    });
    return moved;
  }
  function hasDebt(st, kind) { return ((st && st.holdings) || []).some(h => { return kind === 'sgb' ? isSgb(h) : isBond(h); }); }
  // 7.177: a row with no price from any source - no live quote, nothing in the bhavcopy, no statement price, no NAV -
  // is valued at what it cost, and that cost figure used to sit inside the trading total as if it were a market value.
  // He asked for it out of that total and named on its own line. The rule is only about a missing price: a row with an
  // old or stale price still has a price and stays in trading.
  function hasNoPrice(r) { return !!(r && r.m && r.m.priceSource === 'cost'); }
  function tradeSplit(rows) {
    const out = { trading: 0, nonTrading: 0, nonTradingCount: 0, tradingCount: 0, total: 0 };
    (rows || []).forEach(r => {
      const v = +r.value || 0;
      out.total += v;
      if (hasNoPrice(r)) { out.nonTrading += v; out.nonTradingCount++; }
      else { out.trading += v; out.tradingCount++; }
    });
    return out;
  }
  function summarize(state, ctx, opts) {
    opts = opts || {};
    const c = { members: state.members, quotes: ctx.quotes || {}, navs: ctx.navs || {} };
    let idSet = null;
    if (opts.memberIds) { idSet = {}; opts.memberIds.forEach(id => { idSet[id] = 1; }); }
    const rows = (state.holdings || [])
      .filter(h => { return (opts.includeClosed || !holdingInactive(h)) && (!opts.memberId || h.memberId === opts.memberId) && (!idSet || idSet[h.memberId]) && (!opts.cls || viewClass(h) === opts.cls); })
      .map(h => { return holdingRow(h, c, opts.asOf); });
    const t = { invested: 0, value: 0, pnl: 0, dayChange: 0, dayFlagged: 0, dayFlags: [], byClass: {}, byMember: {}, unpriced: 0, unpricedValue: 0, stale: 0, staleValue: 0, priced: 0, excluded: 0, excludedInvested: 0, byNature: 0, byNatureValue: 0, priceable: 0 };
    rows.forEach(r => {
      // 7.125: every priced class counts, not only stocks. A fund whose NAV did not arrive is valued at its cost, and
      // until now that never reached the unpriced count, so the total could move by lakhs with nothing on screen saying
      // why. Now a holding is priced only if it has a price of its own: live, last known, statement NAV or manual.
      // 7.137: a fixed deposit has no market price by nature - its value is principal plus interest to date - and a
      // bond or SGB valued at face value is the same kind of row. Those are not "without a live price"; they are
      // valued the way they are meant to be valued, and counting them as missing a price made his coverage line read
      // 687 of 705 when part of that 705 could never have a price at all.
      const psrc = (r.m && r.m.priceSource) || '';
      const byNature = !psrc || psrc === 'face';
      // 7.134: back to counting a holding with no price at what he paid for it. He has said the total he wants on
      // screen is the one that includes them, and that is how his book read before. They are counted, named and
      // listed, so the total is never silent about them - but they are IN it, not out.
      if (byNature) {
        t.byNature++; t.byNatureValue += Math.max(0, +r.value || 0);
      } else if (psrc === 'cost') {
        t.unpriced++; t.unpricedValue += Math.max(0, +r.value || 0); t.excludedInvested += Math.max(0, +r.invested || 0);
        t.excluded = (t.excluded || 0) + 1;
      } else if (psrc === 'stale') { t.stale++; t.staleValue += Math.max(0, +r.value || 0); t.priced++; }
      else t.priced++;
      t.invested += r.invested; t.value += r.value; t.pnl += r.pnl; t.dayChange += r.dayChange;
      if (r.m && r.m.dayFlag) { t.dayFlagged++; t.dayFlags.push(r.name); }
      t.byClass[r.cls] = (t.byClass[r.cls] || 0) + Math.max(0, r.value);
      t.byMember[r.member] = (t.byMember[r.member] || 0) + Math.max(0, r.value);
    });
    // 7.137: the denominator for "N of M priced" is only the rows that can have a price
    t.priceable = Math.max(0, rows.length - t.byNature);
    t.pnlPct = t.invested ? t.pnl / t.invested * 100 : 0;
    const prevValue = t.value - t.dayChange;
    t.dayChangePct = prevValue ? t.dayChange / prevValue * 100 : 0;
    t.rows = rows;
    return t;
  }

  function sortRows(rows, key, dir) {
    const d = dir === 'asc' ? 1 : -1;
    const get = {
      name: r => { return (r.name || '').toLowerCase(); },
      value: r => { return r.value; },
      invested: r => { return r.invested; },
      pnl: r => { return r.pnl; },
      pnlPct: r => { return r.pnlPct; },
      day: r => { return r.dayChange; },
      dayPct: r => { return r.dayChangePct; },
      member: r => { return (r.member || '').toLowerCase() + '\u0000' + (r.name || '').toLowerCase(); },
      type: r => { return r.cls + '\u0000' + (r.name || '').toLowerCase(); },
      // 7.08: price and the 52-week high / low of a stock or a fund's NAV, for the sort menu (js/sort-7-08.js)
      price: r => { return r.m && isFinite(+r.m.price) ? +r.m.price : NaN; },
      high52: r => { return r.m && isFinite(+r.m.high52) ? +r.m.high52 : NaN; },
      low52: r => { return r.m && isFinite(+r.m.low52) ? +r.m.low52 : NaN; },
      // 7.08: change over the Return Window in force on Home (its own figures, so the two can never disagree)
      winAmt: r => {
        if (typeof window === 'undefined' || typeof window.ledEnds !== 'function') return NaN;
        const from = (typeof window.ledFrom === 'number') ? window.ledFrom : 5;
        const to = (typeof window.ledToIdx === 'function') ? window.ledToIdx() : 0;
        const e = window.ledEnds(r, from, to);
        return e ? (e.v1 - e.v0) : NaN;
      },
      winPct: r => {
        if (typeof window === 'undefined' || typeof window.ledRowPct !== 'function') return NaN;
        const from = (typeof window.ledFrom === 'number') ? window.ledFrom : 5;
        const to = (typeof window.ledToIdx === 'function') ? window.ledToIdx() : 0;
        const v = window.ledRowPct(r, from, to);
        return isFinite(v) ? v : NaN;
      }
    }[key] || (r => { return r.value; });
    return rows.slice().sort((a, b) => {
      const x = get(a);
      const y = get(b);
      // 7.08: a holding with no value for this order (a fund with no 52-week high, an FD with no price) goes last
      // whichever way the list runs, instead of sorting as if it were equal to everything
      if (typeof x === 'number' || typeof y === 'number') {
        const nx = !(typeof x === 'number' && isFinite(x));
        const ny = !(typeof y === 'number' && isFinite(y));
        if (nx || ny) return nx && ny ? 0 : (nx ? 1 : -1);
      }
      if (x < y) return -d;if (x > y) return d;return 0;
    });
  }

  function filterRows(rows, f) {
    f = f || {};
    const q = (f.q || '').toLowerCase();
    return rows.filter(r => {
      if (f.cls && f.cls !== 'all') {
        if (f.cls === 'others') { if (['stock', 'mf', 'fd', 'sgb', 'bond'].indexOf(r.cls) >= 0) return false; }
        else if (r.cls !== f.cls) return false;
      }
      if (f.memberId && r.memberId !== f.memberId) return false;
      if (f.memberIds && f.memberIds.indexOf(r.memberId) < 0) return false;
      if (f.pnl === 'gain' && r.pnl < 0) return false;
      if (f.pnl === 'loss' && r.pnl >= 0) return false;
      if (f.position && r.type === 'stock' && (r.h.position || 'long') !== f.position) return false;
      if (f.position && r.type !== 'stock') return false;
      if (q && (r.name + ' ' + r.sub).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }

  // ---------- API response parsers ----------
  function parseYahooChart(json) {
    const j = typeof json === 'string' ? JSON.parse(json) : json;
    const r = j && j.chart && j.chart.result && j.chart.result[0];
    if (!r) throw new Error((j && j.chart && j.chart.error && j.chart.error.description) || 'No data');
    const m = r.meta || {};
    const closes = (r.indicators && r.indicators.quote && r.indicators.quote[0] && r.indicators.quote[0].close) || [];
    const ts = r.timestamp || [];
    const series = [];
    for (let i = 0; i < ts.length; i++) if (closes[i] !== null && closes[i] !== undefined) series.push([ts[i] * 1000, closes[i]]);
    let prev = m.chartPreviousClose !== undefined ? m.chartPreviousClose : m.previousClose;
    if (m.regularMarketChangePercent !== undefined && m.regularMarketPrice && m.range === '1d' && prev === undefined) {
      prev = m.regularMarketPrice / (1 + m.regularMarketChangePercent / 100);
    }
    return {
      symbol: m.symbol, name: cleanCoName(m.longName || m.shortName, m.symbol), currency: m.currency,
      exchange: m.fullExchangeName || m.exchangeName,
      price: m.regularMarketPrice, prevClose: prev,
      dayHigh: m.regularMarketDayHigh, dayLow: m.regularMarketDayLow, volume: m.regularMarketVolume,
      open: isFinite(m.regularMarketOpen) ? m.regularMarketOpen : (m.range === '1d' && r.indicators && r.indicators.quote && r.indicators.quote[0] && r.indicators.quote[0].open ? r.indicators.quote[0].open.filter(x => { return isFinite(x) && x !== null; })[0] : undefined), // 2.19.1: today's candle
      high52: m.fiftyTwoWeekHigh, low52: m.fiftyTwoWeekLow,
      time: m.regularMarketTime ? m.regularMarketTime * 1000 : Date.now(),
      series: series
    };
  }

  function parseYahooSearch(json) {
    const j = typeof json === 'string' ? JSON.parse(json) : json;
    return ((j && j.quotes) || []).filter(q => {
      return q.symbol && (q.quoteType === 'EQUITY' || q.quoteType === 'ETF' || q.quoteType === 'MUTUALFUND' || q.quoteType === 'INDEX');
    }).map(q => {
      const sym = q.symbol;
      const exch = /\.BO$/.test(sym) ? 'BSE' : (/\.NS$/.test(sym) ? 'NSE' : (q.exchDisp || q.exchange));
      return { yahoo: sym, symbol: sym.replace(/\.(NS|BO)$/, ''), exchange: exch, name: cleanCoName(q.longname || q.shortname, sym), type: q.quoteType };
    });
  }

  function parseMfLatest(json) {
    const j = typeof json === 'string' ? JSON.parse(json) : json;
    let d = (j && j.data) || [];
    // 2.14.5: '/latest' has one NAV; '?startDate=&endDate=' (last ~2 weeks) has the previous one too. Rows are
    // ordered newest first by date (not trusted as given); the previous NAV counts only when it is a real positive
    // number from at most 7 days before the latest NAV (weekends / holidays), otherwise there is no day change.
    d = d.filter(r => { return r && posNum(parseFloat(r.nav)) > 0 && navDayKey(r.date); })
      .sort((a, b) => { return navDayKey(b.date) < navDayKey(a.date) ? -1 : (navDayKey(b.date) > navDayKey(a.date) ? 1 : 0); });
    if (!d.length) throw new Error('No NAV');
    const k0 = navDayKey(d[0].date);
    const k1 = d[1] ? navDayKey(d[1].date) : '';
    const gap = k1 ? (Date.parse(k0) - Date.parse(k1)) / DAY : 0;
    const prevOk = gap > 0 && gap <= 7;
    return {
      nav: parseFloat(d[0].nav), date: d[0].date,
      prevNav: prevOk ? parseFloat(d[1].nav) : NaN, prevDate: prevOk ? d[1].date : '',
      name: j.meta && j.meta.scheme_name, house: j.meta && j.meta.fund_house, category: j.meta && j.meta.scheme_category
    };
  }

  function parseMfNavOnOrBefore(data, date) {
    const target = parseDate(date);
    if (!target || !Array.isArray(data)) return null;
    const targetDay = Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate());
    let bestDay = -Infinity;
    let best = null;
    data.forEach(row => {
      if (!row) return;
      const d = parseDate(row.date);
      const nav = parseFloat(row.nav);
      if (!d || !(nav > 0) || !isFinite(nav)) return;
      const day = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
      if (day <= targetDay && day > bestDay) { bestDay = day; best = { nav: nav, date: isoDate(d) }; }
    });
    return best;
  }

  function mfSipDates(schedule, through) {
    schedule = schedule || {};
    const start = parseDate(schedule.startDate);
    const end = parseDate(through);
    const frequency = schedule.frequency || 'monthly';
    const months = +schedule.durationMonths || 0;
    if (!start || !end || (frequency !== 'weekly' && frequency !== 'monthly') || months < 0 || months > 1200 || Math.floor(months) !== months) return [];
    const limit = months ? addMonths(start, months) : null;
    const out = [];
    let index = 0;
    var date;
    while (index < 3000) {
      date = frequency === 'weekly' ? new Date(start.getTime() + index * 7 * DAY) : addMonths(start, index);
      if (date > end || (limit && date >= limit)) break;
      out.push(isoDate(date));
      index++;
    }
    return out;
  }

  function applyMfSipSchedule(holding, history, through) {
    if (!holding || holding.type !== 'mf' || !holding.sipActive) return { added: 0, amount: 0, units: 0 };
    const dates = mfSipDates({ startDate: holding.sipStartDate, frequency: holding.sipFrequency, durationMonths: holding.sipDurationMonths }, through);
    var amount = +holding.sipAmount;
    if (!(amount > 0) || !isFinite(amount) || !dates.length) return { added: 0, amount: 0, units: 0 };
    const entries = Array.isArray(holding.sipContributions) ? holding.sipContributions : [];
    const existing = Object.create(null);
    entries.forEach(entry => { if (entry && entry.date) existing[entry.date] = 1; });
    var added = 0;
    let addedAmount = 0;
    let addedUnits = 0;
    dates.forEach(date => {
      if (existing[date]) return;
      const nav = parseMfNavOnOrBefore(history, date);
      if (!nav) return;
      const today = isoDate(new Date());
      const todayDate = parseDate(today);
      if (date === today && todayDate && todayDate.getUTCDay() > 0 && todayDate.getUTCDay() < 6 && nav.date !== date) return;
      const units = amount / nav.nav;
      if (!(units > 0) || !isFinite(units)) return;
      entries.push({ date: date, amount: amount, nav: nav.nav, navDate: nav.date, units: units });
      existing[date] = 1;
      added++;
      addedAmount += amount;
      addedUnits += units;
    });
    if (!isFinite(+holding.sipBaseInvested)) {
      holding.sipBaseInvested = (+holding.invested || 0) - entries.reduce((sum, entry) => { return sum + (+entry.amount || 0); }, 0);
    }
    if (!isFinite(+holding.sipBaseUnits)) {
      holding.sipBaseUnits = (+holding.units || 0) - entries.reduce((sum, entry) => { return sum + (+entry.units || 0); }, 0);
    }
    holding.sipContributions = entries;
    holding.invested = (+holding.sipBaseInvested || 0) + entries.reduce((sum, entry) => { return sum + (+entry.amount || 0); }, 0);
    holding.units = (+holding.sipBaseUnits || 0) + entries.reduce((sum, entry) => { return sum + (+entry.units || 0); }, 0);
    const duration = +holding.sipDurationMonths || 0;
    const start = parseDate(holding.sipStartDate);
    const end = parseDate(through);
    if (duration && start && end && end >= addMonths(start, duration) && dates.every(date => { return !!existing[date]; })) holding.sipActive = false;
    return { added: added, amount: addedAmount, units: addedUnits };
  }

  function parseAmfiNav(text, codes) {
    const want = {}; (codes || []).forEach(c => { want[String(c)] = 1; });
    const out = {};
    String(text).split(/\r?\n/).forEach(line => {
      const p = line.split(';');
      if (p.length >= 6 && /^\d+$/.test(p[0]) && (!codes || want[p[0]])) {
        const nav = parseFloat(p[p.length - 2]);
        if (!isNaN(nav)) out[p[0]] = { nav: nav, date: p[p.length - 1].trim(), name: p[3], prevNav: NaN };
      }
    });
    return out;
  }

  function decodeEntities(s) {
    return String(s || '')
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
      .replace(/&#(\d+);/g, (_, n) => { return String.fromCharCode(+n); })
      .replace(/&amp;/g, '&');
  }

  function parseRss(xml) {
    const items = [];
    const re = /<item>([\s\S]*?)<\/item>/g;
    var m;
    function tag(block, t) {
      const mm = block.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`));
      return mm ? decodeEntities(mm[1]).trim() : '';
    }
    while ((m = re.exec(xml))) {
      const b = m[1];
      let title = tag(b, 'title');
      const source = tag(b, 'source');
      if (source && title.slice(-(source.length + 3)) === ` - ${source}`) title = title.slice(0, -(source.length + 3));
      items.push({ title: title, link: tag(b, 'link'), pubDate: tag(b, 'pubDate'), ts: Date.parse(tag(b, 'pubDate')) || 0, source: source });
    }
    return items;
  }

  // Yahoo v8 spark (batch, up to 20 symbols): { "TCS.NS": { close:[..], chartPreviousClose, timestamp:[..] }, ... }
  // Older shape: { spark: { result: [ { symbol, response: [ chart-result ] } ] } }
  function parseYahooSpark(json) {
    const j = typeof json === 'string' ? JSON.parse(json) : json;
    const out = {};
    if (j && j.spark && j.spark.result) {
      j.spark.result.forEach(r => {
        const c = r.response && r.response[0]; if (!c) return;
        try { const q = parseYahooChart({ chart: { result: [c] } }); delete q.series; out[r.symbol] = q; } catch (e) { }
      });
      return out;
    }
    Object.keys(j || {}).forEach(k => {
      const r = j[k]; if (!r || typeof r !== 'object') return;
      const closes = (r.close || []).filter(v => { return v !== null && v !== undefined; });
      const price = r.fulldayPrice !== undefined && r.fulldayPrice !== null ? r.fulldayPrice : closes[closes.length - 1];
      if (price === undefined || price === null || isNaN(price)) return;
      const tsArr = r.timestamp || [];
      out[r.symbol || k] = {
        symbol: r.symbol || k, price: +price,
        prevClose: r.previousClose !== null && r.previousClose !== undefined ? r.previousClose : r.chartPreviousClose,
        time: tsArr.length ? tsArr[tsArr.length - 1] * 1000 : Date.now()
      };
    });
    return out;
  }

  function splitSourceFromTitle(title, source) {
    if (source && title.slice(-(source.length + 3)) === ` - ${source}`) return { title: title.slice(0, -(source.length + 3)), source: source };
    const m = !source && title.match(/^(.*\S)\s+-\s+([^-]{2,60})$/);
    if (m) return { title: m[1], source: m[2].trim() };
    return { title: title, source: source || '' };
  }
  // News as JSON: rss2json.com ({status, items:[{title,link,pubDate,author}]}) or Yahoo search ({news:[...]}).
  // Returns the same item shape as parseRss.
  function parseNewsJson(json) {
    const j = typeof json === 'string' ? JSON.parse(json) : json;
    if (j && Array.isArray(j.items)) {
      return j.items.map(it => {
        const t = splitSourceFromTitle(decodeEntities(it.title || '').trim(), decodeEntities(it.source || '').trim());
        const pd = String(it.pubDate || '');
        const ts = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(pd) ? Date.parse(pd.replace(' ', 'T') + 'Z') : Date.parse(pd);
        return { title: t.title, link: it.link || it.guid || '', pubDate: pd, ts: ts || 0, source: t.source };
      });
    }
    if (j && Array.isArray(j.news)) {
      return j.news.map(n => {
        const ts = n.providerPublishTime ? n.providerPublishTime * 1000 : 0;
        return { title: n.title || '', link: n.link || '', pubDate: ts ? new Date(ts).toUTCString() : '', ts: ts, source: n.publisher || '' };
      });
    }
    return [];
  }
  function newsShortName(h) {
    return (h.name || h.symbol || '').replace(/\b(limited|ltd\.?|inc\.?|corporation|corp\.?|company|co\.?)\b/gi, '').replace(/[^\w&\s.-]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  // One Google News query for several holdings: ("HDFC Bank" OR "Infosys") share
  function groupNewsUrl(list) {
    const q = `(${list.map(h => { return `"${newsShortName(h)}"`; }).join(' OR ')}) share`;
    return `https://news.google.com/rss/search?q=${encodeURIComponent(q).replace(/%20/g, '+')}&hl=en-IN&gl=IN&ceid=IN:en`;
  }
  // Which holding (of list) a headline is about, by name words / symbol; '' when unknown
  function matchNewsSymbol(title, list) {
    const t = ` ${String(title || '').toLowerCase().replace(/[^a-z0-9&]+/g, ' ')} `;
    for (let i = 0; i < list.length; i++) {
      const h = list[i];
      const nm = newsShortName(h).toLowerCase().replace(/[^a-z0-9&]+/g, ' ').trim();
      const words = nm.split(' ').filter(Boolean);
      const key2 = words.slice(0, 2).join(' ');
      if (key2 && t.indexOf(` ${key2} `) >= 0) return h.symbol;
      if (h.symbol && h.symbol.length >= 3 && t.indexOf(` ${h.symbol.toLowerCase()} `) >= 0) return h.symbol;
    }
    for (let k = 0; k < list.length; k++) {
      const w = newsShortName(list[k]).toLowerCase().split(' ')[0];
      if (w && w.length >= 4 && t.indexOf(` ${w} `) >= 0) return list[k].symbol;
    }
    return '';
  }

  function newsQuery(h) {
    const n = (h.name || h.symbol || '').replace(/\b(limited|ltd\.?|inc\.?)\b/gi, '').replace(/\s+/g, ' ').trim();
    return n + ' share';
  }
  function newsUrl(h) {
    return `https://news.google.com/rss/search?q=${encodeURIComponent(newsQuery(h)).replace(/%20/g, '+')}&hl=en-IN&gl=IN&ceid=IN:en`;
  }

  // ---------- import parsing ----------
  // 2.14.8: import files are recognised by their bytes, not their extension (an ICICI "Eqportfolio.xls" is a UTF-8 CSV).
  const CP1252 = { 128: 8364, 130: 8218, 131: 402, 132: 8222, 133: 8230, 134: 8224, 135: 8225, 136: 710, 137: 8240, 138: 352, 139: 8249, 140: 338, 142: 381, 145: 8216, 146: 8217, 147: 8220, 148: 8221, 149: 8226, 150: 8211, 151: 8212, 152: 732, 153: 8482, 154: 353, 155: 8250, 156: 339, 158: 382, 159: 376 };
  function toBytes(b) { return b instanceof Uint8Array ? b : (b && b.buffer instanceof ArrayBuffer ? new Uint8Array(b.buffer, b.byteOffset || 0, b.byteLength) : new Uint8Array(b || [])); }
  function sniffFormat(bytes) {
    const b = toBytes(bytes);
    if (b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5 || b[2] === 7)) return 'zip'; // xlsx / xlsm / ods
    if (b.length >= 8 && b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) return 'xls'; // Excel 97-2003 (OLE)
    if (b.length >= 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'pdf';
    if ((b[0] === 0xff && b[1] === 0xd8) || (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e) || (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45)) return 'image';
    const head = decodeText(b.subarray(0, 2048)).text.replace(/^\s+/, '').slice(0, 600).toLowerCase();
    if (/^<\?xml[\s\S]*urn:schemas-microsoft-com:office:spreadsheet|^<(!doctype html|html|table)\b/.test(head) || /<table[\s>]/.test(head)) return 'html'; // Excel "xls" saved as HTML / SpreadsheetML
    return 'text';
  }
  // text encoding: UTF-8 (with / without BOM), UTF-16 LE / BE (BOM, or every other byte 0), else windows-1252
  function decodeText(bytes) {
    const b = toBytes(bytes);
    var enc;
    let start = 0;
    if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) { enc = 'utf-8'; start = 3; }
    else if (b[0] === 0xff && b[1] === 0xfe) { enc = 'utf-16le'; start = 2; }
    else if (b[0] === 0xfe && b[1] === 0xff) { enc = 'utf-16be'; start = 2; }
    else {
      const n = Math.min(b.length, 4000);
      let ev = 0;
      let od = 0;
      for (let i = 0; i < n; i++) if (b[i] === 0) { if (i % 2) od++; else ev++; }
      const half = n / 2;
      if (n >= 4 && od > half * 0.3 && ev < half * 0.05) enc = 'utf-16le';
      else if (n >= 4 && ev > half * 0.3 && od < half * 0.05) enc = 'utf-16be';
      else enc = validUtf8(b) ? 'utf-8' : 'windows-1252';
    }
    const body = b.subarray(start);
    let text = '';
    if (enc === 'utf-16le' || enc === 'utf-16be') {
      const le = enc === 'utf-16le';
      const parts = [];
      let chunk = [];
      for (let j = 0; j + 1 < body.length; j += 2) { chunk.push(le ? body[j] | (body[j + 1] << 8) : (body[j] << 8) | body[j + 1]); if (chunk.length >= 8192) { parts.push(String.fromCharCode.apply(null, chunk)); chunk = []; } }
      parts.push(String.fromCharCode.apply(null, chunk));text = parts.join('');
    } else if (enc === 'utf-8') {
      text = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8').decode(body) : decodeURIComponent(escape(binStr(body)));
    } else {
      const out = []; for (let k = 0; k < body.length; k++) out.push(String.fromCharCode(CP1252[body[k]] || body[k])); text = out.join('');
    }
    return { text: text.replace(/^\ufeff/, ''), encoding: enc, bom: start > 0 };
  }
  function binStr(b) { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return s; }
  function validUtf8(b) {
    for (let i = 0; i < b.length; i++) {
      const c = b[i];
      const n = c < 0x80 ? 0 : (c >> 5) === 6 ? 1 : (c >> 4) === 14 ? 2 : (c >> 3) === 30 ? 3 : -1;
      if (n < 0) return false;
      for (let k = 1; k <= n; k++) { if (i + k >= b.length) return true; if ((b[i + k] >> 6) !== 2) return false; }
      i += n;
    }
    return true;
  }
  const ENC_LABEL = { 'utf-8': 'UTF-8', 'utf-16le': 'UTF-16 LE', 'utf-16be': 'UTF-16 BE', 'windows-1252': 'Windows-1252' };
  // bytes -> { kind: 'sheet' | 'text' | 'pdf' | 'image', format, sheets: [{ name, rows }], text, encoding }
  // XLSX (SheetJS) is passed in so this stays usable from Node tests; without it workbooks cannot be read.
  function readImportBytes(bytes, XLSX) {
    const b = toBytes(bytes);
    const fmt = sniffFormat(b);
    if (fmt === 'pdf' || fmt === 'image') return { kind: fmt, format: fmt.toUpperCase() };
    if (fmt === 'zip' || fmt === 'xls' || fmt === 'html') {
      if (!XLSX) throw new Error('Spreadsheet reader not loaded');
      const wb = fmt === 'html' ? XLSX.read(decodeText(b).text, { type: 'string', cellDates: false }) : XLSX.read(b, { type: 'array', cellDates: false });
      var sheets = wb.SheetNames.map(nm => { return { name: nm, rows: XLSX.utils.sheet_to_json(wb.Sheets[nm], { header: 1, raw: true, defval: '' }) }; });
      return { kind: 'sheet', format: fmt === 'zip' ? 'Excel (xlsx)' : fmt === 'xls' ? 'Excel 97-2003 (xls)' : 'Excel HTML table', sheets: sheets };
    }
    const dec = decodeText(b);
    const text = dec.text;
    const delim = detectDelimiter(unwrapQuotedLines(text, ',')) || detectDelimiter(text);
    const label = (delim === '\t' ? 'TSV' : delim ? 'CSV' : 'Text') + ' · ' + ENC_LABEL[dec.encoding] + (dec.bom ? ' (BOM)' : '');
    if (delim) return { kind: 'sheet', format: label, sheets: [{ name: delim === '\t' ? 'TSV' : 'CSV', rows: parseCSV(text, delim) }], text: text, encoding: dec.encoding, delimiter: delim };
    return { kind: 'text', format: label, text: text, encoding: dec.encoding };
  }
  // the sheet that gives the most holdings
  function bestSheet(sheets) {
    let best = null;
    (sheets || []).forEach(s => { const t = tableAuto(s.rows); t.sheet = s; if (!best || t.drafts.length > best.drafts.length) best = t; });
    return best;
  }
  function detectDelimiter(text) {
    const lines = String(text).split(/\r?\n/).filter(l => { return l.trim(); }).slice(0, 10);
    const cands = ['\t', ',', ';', '|'];
    let best = null;
    let bestScore = 0;
    cands.forEach(d => {
      const counts = lines.map(l => { return l.split(d).length - 1; });
      const nz = counts.filter(c => { return c > 0; });
      if (!nz.length) return;
      const avg = nz.reduce((a, b) => { return a + b; }, 0) / nz.length;
      const score = avg * nz.length / lines.length;
      if (score > bestScore) { bestScore = score; best = d; }
    });
    return bestScore >= 1 ? best : null;
  }

  // 2.14.8: some exports wrap every whole line in quotes ("AADHARHFC,47,315,..."): when most lines are one quoted
  // field that holds the delimiter, the outer quotes are removed so each line splits into its columns.
  function unwrapQuotedLines(text, delim) {
    const lines = String(text).split(/\r\n|\r|\n/);
    const filled = lines.filter(l => { return l.trim(); });
    if (!filled.length) return String(text);
    const re = /^\s*"((?:[^"]|"")*)"\s*$/;
    const hits = filled.filter(l => { const m = l.match(re); return m && m[1].indexOf(delim) >= 0; }).length;
    if (hits < Math.max(1, Math.ceil(filled.length * 0.8))) return String(text);
    return lines.map(l => { const m = l.match(re); return m ? m[1].replace(/""/g, '"') : l; }).join('\n');
  }

  function parseCSV(text, delim) {
    delim = delim || detectDelimiter(text) || ',';
    text = unwrapQuotedLines(String(text).replace(/^\ufeff/, ''), delim);
    const rows = [];
    let row = [];
    let cur = '';
    let q = false;
    const s = String(text);
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (q) {
        if (ch === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cur.trim()); cur = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && s[i + 1] === '\n') i++;
        row.push(cur.trim()); cur = '';
        if (row.some(c => { return c !== ''; })) rows.push(row);
        row = [];
      } else cur += ch;
    }
    row.push(cur.trim());
    if (row.some(c => { return c !== ''; })) rows.push(row);
    return rows;
  }

  const FIELD_ALIASES = {
    symbol: ['symbol', 'nse code', 'scrip symbol', 'stock symbol', 'trading code', 'security symbol', 'stock code', 'security code', 'scrip id', 'trading symbol', 'tradingsymbol', 'scrip', 'scrip code', 'ticker', 'stock symbol', 'nse symbol', 'instrument', 'stock'],
    name: ['name', 'scrip name', 'scrip description', 'security description', 'instrument name', 'company', 'company name', 'security', 'security name', 'stock name', 'scheme', 'scheme name', 'fund', 'fund name', 'description', 'isin description', 'particulars'],
    isin: ['isin', 'isin code', 'isin no', 'isin number'],
    // 2.16.2: AMFI scheme code column prices a fund by its exact plan / option (no name search)
    schemeCode: ['scheme code', 'amfi code', 'amfi scheme code', 'amfi', 'schemecode', 'mf scheme code'],
    bseCode: ['bse code', 'bse scrip code', 'bse scrip id'],
    folio: ['folio', 'folio no', 'folio no.', 'folio number', 'folio num', 'folio id', 'account folio'],
    qty: ['qty', 'quantity', 'current qty', 'quantity held', 'holding qty', 'net balance', 'closing balance', 'closing qty', 'total quantity', 'settled qty', 'dp qty', 'demat qty', 'qty.', 'shares', 'no of shares', 'no. of shares', 'units', 'balance', 'current bal', 'free bal', 'holding', 'holdings', 'quantity available', 'total qty', 'net qty', 'available qty', 'balance units', 'closing balance'],
    // 7.58: ATP is Angel One's average traded price - the cost of the position. Without it the cost field fell back to a
    // market price column and every row showed a market price as its average cost.
    avg: ['atp', 'atp avg', 'avg traded price', 'average traded price', 'avg traded rate', 'average traded rate', 'avg rate', 'avg. rate', 'average rate', 'purchase rate', 'wap', 'weighted avg', 'weighted average price', 'cost rate', 'holding price', 'avg', 'avg.', 'avg cost', 'avg. cost', 'average cost', 'avg price', 'avg. price', 'average price', 'buy price', 'buy avg', 'buy avg.', 'cost price', 'purchase price', 'avg buy price', 'average buy price', 'buy rate', 'rate', 'avg rate', 'average', 'avg cost price', 'average cost price', 'average purchase price', 'avg purchase price', 'buy average', 'avg buy rate', 'average buy rate'],
    invested: ['invested', 'invested value', 'invested amount', 'investment', 'buy value', 'cost value', 'total cost', 'purchase value', 'cost', 'amount invested', 'amount', 'invested amt', 'investment value', 'total investment', 'buy amount', 'holding cost'],
    ltp: ['market rate', 'closing rate', 'mkt rate', 'current rate', 'last traded price', 'previous close', 'ltp', 'cmp', 'current price', 'close', 'close price', 'closing price', 'market price', 'last price', 'nav', 'price', 'current market price', 'last trade price', 'last traded rate'],
    value: ['holding value', 'total value', 'market val', 'value at cmp', 'current value', 'market value', 'cur. val', 'present value', 'value', 'valuation', 'mkt value', 'closing value', 'current market value', 'value at ltp', 'present market value'],
    exchange: ['exchange', 'exch', 'exch.', 'segment'],
    date: ['date', 'date of purchase', 'acquisition date', 'allotment date', 'buy date', 'purchase date', 'trade date', 'investment date'],
    // 6.76: a column that just says Profit/Loss (or P&L) is the broker's own arithmetic on the broker's own prices. The app
    // computes its own, so it is ignored on import; only a column that names itself unrealised is kept, and even then it is
    // shown on its own line as the statement's figure, never as the app's.
    statementUnrealisedPnl: ['unrealised pnl', 'unrealized pnl', 'unrealised p&l', 'unrealized p&l', 'unrealised profit', 'unrealized profit', 'unrealised profit/loss', 'unrealized profit/loss', 'unrealised gain/loss', 'unrealized gain/loss', 'unrealised', 'unrealized'],
    realizedPnl: ['realised pnl', 'realized pnl', 'realised p&l', 'realized p&l', 'realised profit', 'realized profit', 'realised profit/loss', 'realized profit/loss', 'realised gain/loss', 'realized gain/loss'],
    member: ['member', 'owner', 'holder', 'account', 'family member', 'name of holder'],
    position: ['position', 'side', 'type', 'buy/sell', 'long/short']
  };

  function normHeader(h) { return String(h || '').replace(/^\ufeff/, '').toLowerCase().replace(/[_\-]+/g, ' ').replace(/\s+/g, ' ').replace(/[()₹:]/g, '').replace(/\brs\b/g, '').trim(); }
  // 2.14.8: fuzzy form for matching: any punctuation except '&' is a space ("Avg.Price " = "avg price", "Profit / Loss" = "profit loss")
  function fuzzHeader(h) { return normHeader(h).replace(/[^a-z0-9&]+/g, ' ').replace(/\s+/g, ' ').trim(); }

  const IGNORE_HEADERS = /^(value date|valuation date|report date|freeze qty|frozen qty|locked qty|lock in qty|pledge qty|pledged qty|remat qty|demat pending|earmarked qty|lien qty|sr no|sr|s no|no)$/;
  // percentage / day-change columns ("% change over prev close", "Unrealized Profit / Loss %", "Day's P&L") are never a holding field
  const IGNORE_FUZZY = /^(change|chg)\b|^net (change|chg)\b|\bchange over\b|\b(day|days|day s|today|todays|today s|daily|prev|previous)\b.*\b(change|chg|p&l|pnl|gain|profit|loss|return)\b/;
  function mapHeader(h) {
    const raw = String(h === null || h === undefined ? '' : h);
    const n = normHeader(raw);
    const z = fuzzHeader(raw);
    if (!n || IGNORE_HEADERS.test(n) || IGNORE_HEADERS.test(z)) return null;
    if (/%/.test(raw) || /\b(percent|pct)\b/.test(z) || IGNORE_FUZZY.test(z)) return null;
    let best = null;
    let bestLen = 0;
    Object.keys(FIELD_ALIASES).forEach(f => {
      FIELD_ALIASES[f].forEach(a => {
        const az = fuzzHeader(a);
        if (n === a || z === az) { if (a.length + 100 > bestLen) { best = f; bestLen = a.length + 100; } }
        else if (((` ${n} `).indexOf(` ${a} `) >= 0 || (` ${z} `).indexOf(` ${az} `) >= 0) && a.length > bestLen) { best = f; bestLen = a.length; }
      });
    });
    return best;
  }

  function findHeaderRow(rows) {
    let best = -1;
    let bestScore = 1;
    for (let i = 0; i < Math.min(rows.length, 40); i++) {
      const seen = {};
      let score = 0;
      (rows[i] || []).forEach(c => {
        if (typeof c === 'number') return;
        const f = mapHeader(c);
        if (f && !seen[f]) { seen[f] = 1; score += (f === 'qty' || f === 'symbol' || f === 'name' || f === 'avg') ? 2 : 1; }
      });
      if (score > bestScore) { bestScore = score; best = i; }
    }
    return best;
  }

  function autoMapping(header) {
    const map = {};
    const used = {};
    header.forEach((h, i) => {
      const f = mapHeader(h);
      if (f && used[f] === undefined) { used[f] = i; map[i] = f; }
      else map[i] = '';
    });
    // 7.58: a column that names itself a cost (ATP, avg cost, cost price, purchase price, WAP...) is the cost, whatever
    // order the sheet puts it in and whatever generic "rate" / "average" column it also has. A generic column only stands
    // in for the cost when the sheet has no explicit cost column at all.
    const STRONG_COST = /^(atp|atp avg|avg traded price|average traded price|avg traded rate|average traded rate|avg cost|avg\. cost|average cost|avg cost price|average cost price|cost price|cost rate|purchase price|purchase rate|average purchase price|avg purchase price|buy avg|buy avg\.|buy average|avg buy price|average buy price|avg buy rate|average buy rate|holding price|wap|weighted avg|weighted average price)$/;
    const WEAK_COST = /^(rate|average|avg|avg\.|avg price|avg\. price|average price|avg rate|average rate)$/;
    const strongAt = header.findIndex(h => { return STRONG_COST.test(normHeader(h)); });
    if (strongAt >= 0) {
      Object.keys(map).forEach(k => { if (map[k] === 'avg' && +k !== strongAt) map[k] = ''; });
      if (map[strongAt] !== 'avg') {
        const clash = Object.keys(map).filter(k => { return map[k] === map[strongAt]; })[0];
        if (clash !== undefined && map[strongAt]) map[clash] = '';
        map[strongAt] = 'avg';
      }
      used.avg = strongAt;
    }
    // A bare "Rate" next to a "Valuation" / "Value" column with no cost column is the market rate
    // (Upstox, Mehta and most DP holding statements), not your buy price.
    if (used.avg !== undefined && WEAK_COST.test(normHeader(header[used.avg])) && used.value !== undefined && used.invested === undefined) {
      if (used.ltp === undefined) { map[used.avg] = 'ltp'; } else map[used.avg] = '';
    }
    return map;
  }
  // "AADHAR HOUSING-EQ" / "CDSL EQUITY" -> "AADHAR HOUSING" / "CDSL"
  function cleanSecName(n) { return String(n || '').replace(/\s*-\s*(EQ|BE|RE|BZ|SM|ST|E1|N\d)(?![A-Za-z]).*$/i, '').replace(/\s*[-–]\s*(EQ|BE|BZ|SM|ST|EQUITY)\s*$/i, '').replace(/\s+(EQUITY|EQ|SHARES?|LTD\.?|LIMITED)\s*$/i, '').replace(/\s+/g, ' ').trim(); }
  // Account details printed above the table: holder name, PAN, client code, DP / BO ID, statement date
  function sheetMeta(rows, headerIdx) {
    const m = {};
    const lim = headerIdx >= 0 ? headerIdx : Math.min(rows.length, 30);
    for (let i = 0; i < lim; i++) {
      const r = (rows[i] || []).map(c => { return String(c === null || c === undefined ? '' : c).trim(); });
      for (let j = 0; j < r.length; j++) {
        let k = r[j].toLowerCase().replace(/[:.]+$/, '').trim();
        let v = '';
        const inl = r[j].match(/^([A-Za-z /.]{2,30})\s*[:\-]\s*(.+)$/);
        if (inl) { k = inl[1].toLowerCase().trim(); v = inl[2].trim(); }
        else for (let q = j + 1; q < r.length; q++) if (r[q]) { v = r[q]; break; }
        if (!v) continue;
        if (!m.holder && /^(name|client name|account name|holder name|first holder|name of (the )?holder|investor name|customer name|account holder)$/.test(k)) m.holder = v;
        else if (!m.pan && /^(pan|pan no|pan number|first holder pan)$/.test(k) && /^[A-Z]{5}\d{4}[A-Z]$/i.test(v)) m.pan = v.toUpperCase();
        else if (!m.clientId && /^(ucc|client id|client code|clientid|client no|user id|account no|trading code)$/.test(k)) m.clientId = v;
        else if (!m.boid && /^(boid|bo id|dp id|demat no|demat account|dp client id|beneficiary id)$/.test(k)) m.boid = v;
        else if (!m.asOn && /(report date|as on|statement date|holding date|date till)/.test(k)) m.asOn = v;
      }
    }
    const flat = [];for (let fi = 0; fi < lim; fi++) flat.push((rows[fi] || []).join('  '));
    return dematMeta(mergeAccount(m, accountDetails(flat.join('\n'))), flat.join('\n'));
  }
  function textMeta(text) {
    const t = String(text || '').slice(0, 8000);
    const m = {};
    // 2.14.1: the DP / broker's own letterhead ("I.T. Pan : AAACR4143C, CIN : ...") is not the account holder's PAN
    const tp = t.split(/\r?\n/).filter(l => { return !/\bCIN\b|\bGSTIN\b|I\.\s*T\.\s*PAN/i.test(l); }).join('\n');
    const pan = tp.match(/\bPAN\s*(no\.?|number)?\s*[:\-]?\s*([A-Z]{5}\d{4}[A-Z])\b/i) || tp.match(/\b([A-Z]{5}\d{4}[A-Z])\b/);if (pan) m.pan = (pan[2] || pan[1]).toUpperCase();
    const nm = t.match(/(?:client\s*name|account\s*name|name\s*of\s*(?:the\s*)?holder|first\s*holder|investor\s*name|\bname)\s*[:\-]\s*([A-Za-z][A-Za-z .]{2,50})/i) ||
      t.match(/(?:client\s*name|account\s*holder(?:\s*name)?|name\s*of\s*(?:the\s*)?holder|first\s*holder(?:\s*name)?|investor\s*name)[ \t]{2,}([A-Za-z][A-Za-z .]{2,50})/i);
    if (nm) m.holder = nm[1].split(/\s{2,}/)[0].trim();
    const ci = t.match(/(?:ucc|client\s*(?:id|code))\s*[:\-]?\s*([A-Z0-9]{4,16})/i);if (ci) m.clientId = ci[1];
    const bo = t.match(/(?:bo\s*id|boid|dp\s*id|client\s*id)\s*[:\-]?\s*(\d{8,16}|IN\d{6}\s*\d{8})/i);if (bo) m.boid = bo[1];
    const dt = t.match(/(?:as\s*on|report\s*(?:generated\s*)?date(?:\s*till)?|statement\s*date|holding\s*as\s*of)\s*[:\-]?\s*(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})/i);if (dt) m.asOn = dt[1];
    if (!m.holder || !m.clientId) {
      const ls = t.split(/\r?\n/).map(x => { return x.trim(); }).filter(Boolean).slice(0, 12);
      for (let i = 0; i < ls.length - 1; i++) {
        if (/^[A-Z][A-Z .]{3,40}$/.test(ls[i]) && /^[A-Z]{1,3}\d{3,8}$/.test(ls[i + 1].split(/\s+/)[0])) {
          if (!m.holder) m.holder = ls[i]; if (!m.clientId) m.clientId = ls[i + 1].split(/\s+/)[0]; break;
        }
      }
      if (!m.clientId) { const cc = t.match(/^\s*([A-Z]{1,3}\d{4,8})\s+\S+@\S+/m); if (cc) m.clientId = cc[1]; }
    }
    return dematMeta(mergeAccount(m, accountDetails(t)), text);
  }

  const ISIN_RE = /\b(IN[EF][A-Z0-9]{8}\d)\b/;

  function guessType(r) {
    const t = (r.name || '') + ' ' + (r.symbol || '');
    // 2.14.1: ETFs / BeES have INF ISINs but are exchange-listed shares
    if (/\b(etf|bees)\b/i.test(r.name || '') && !/\b(fund of funds?|fof)\b/i.test(t)) return 'stock';
    if (/^INF/.test(r.isin || '')) return 'mf';
    // 6.76: fund names that never say "fund" - Quant Small Cap, SBI Contra, Parag Parikh Flexi Cap - were landing as stocks
    // and then failing to price. A style / cap / option word is what a fund name has and a company name does not.
    if (/\b(fund|scheme|plan|growth|idcw|dividend option|direct|regular)\b/i.test(t)) return 'mf';
    if (/\b(flexi ?cap|small ?cap|mid ?cap|large ?cap|multi ?cap|micro ?cap|mega ?cap|contra|elss|nfo|arbitrage|liquid|overnight|gilt|index fund|fund of funds|fof|cap fund)\b/i.test(t)) return 'mf';
    return 'stock';
  }

  function cleanSymbol(s) {
    s = String(s || '').trim().toUpperCase();
    s = s.replace(/^(NSE|BSE):/, '').replace(/-(EQ|BE|BZ|SM)$/, '').replace(/\.(NS|BO)$/, '');
    return s;
  }
  // 6.31: a company name never carries the ticker. A search reply that has no real name falls back to the Yahoo
  // symbol ('ENCUBE.NS'), which was landing in the Company name box; here that becomes an empty name instead.
  function cleanCoName(n, sym) {
    let s = String(n || '').trim();
    s = s.replace(/\s*\.(NS|BO)$/i, '').trim();
    const sy = String(sym || '').trim().toUpperCase().replace(/\.(NS|BO)$/i, '');
    if (!s) return '';
    if (sy && s.toUpperCase() === sy) return '';
    return s;
  }

  // ---------- 6.77: ISINs from the exchange instrument master ----------
  // The instrument list itself is js/stocklist.js (bundled, refreshed weekly). What is needed here is the symbol
  // normalisation and the words for a row that could not be matched. An ISIN is never guessed.
  function normIsinSym(s) {
    return String(s || '').toUpperCase().replace(/^(NSE|BSE):/, '').replace(/\.(NS|BO)$/, '')
      .replace(/[- ](EQ|BE|BZ|SM|ST|E1|N\d{1,2})$/, '').replace(/[^A-Z0-9&]/g, '').trim();
  }
  function isinWhyText(why) {
    if (why === 'ambiguous') return 'two listings, so the ISIN was left blank';
    if (why === 'noMatch') return 'not in the exchange list';
    if (why === 'noSymbol') return 'no symbol to look up';
    return '';
  }
  // Turn a table (array of arrays) + column mapping into holdings drafts
  function tableToDrafts(rows, headerIdx, mapping) {
    const out = [];
    for (let i = headerIdx + 1; i < rows.length; i++) {
      const row = rows[i] || [];
      const r = {};
      Object.keys(mapping).forEach(ci => { const f = mapping[ci]; if (f && r[f] === undefined) r[f] = row[ci]; });
      const qty = num(r.qty);
      const label = String(r.symbol || r.name || r.bseCode || r.isin || '').trim();
      if (!label || isNaN(qty) || qty === 0) continue;
      if (/^(total|grand total|sub ?total|net)\b/i.test(label)) continue;
      let avg = num(r.avg);
      const inv = num(r.invested);
      const ltp = num(r.ltp);
      let val = num(r.value);
      if (isNaN(avg) && !isNaN(inv) && qty) avg = inv / qty;
      const d = {
        symbol: r.symbol ? cleanSymbol(r.symbol) : (r.bseCode ? cleanSymbol(r.bseCode) : ''),
        name: r.name ? String(r.name).trim() : '',
        isin: r.isin ? String(r.isin).trim() : ((label.match(ISIN_RE) || [])[1] || ''),
        bseCode: r.bseCode ? cleanSymbol(r.bseCode) : (/^\d{6}$/.test(cleanSymbol(r.symbol)) ? cleanSymbol(r.symbol) : ''),
        qty: Math.abs(qty),
        avgPrice: isNaN(avg) ? 0 : avg,
        invested: !isNaN(inv) ? inv : (isNaN(avg) ? 0 : avg * Math.abs(qty)),
        ltp: isNaN(ltp) ? null : ltp,
        exchange: /bse/i.test(String(r.exchange || '')) || r.bseCode || /^\d{6}$/.test(cleanSymbol(r.symbol)) ? 'BSE' : 'NSE',
        date: r.date ? isoDate(r.date) : '',
        statementUnrealisedPnl: num(r.statementUnrealisedPnl),
        realizedPnl: num(r.realizedPnl),
        // 6.75: only an explicit short word or a negative quantity makes a short. A buy/sell column that says "Sell"
        // used to turn an ordinary holding into a short, which silently inverted its profit and hid its Sell button.
        position: (/\bshort\b|sold\s+short/i.test(String(r.position || '')) || qty < 0) ? 'short' : 'long',
        memberName: r.member ? String(r.member).trim() : '',
        folio: r.folio !== undefined && r.folio !== null ? String(r.folio).replace(/\.0+$/, '').trim() : '',
        schemeCode: /^\d{5,6}$/.test(String(r.schemeCode === undefined || r.schemeCode === null ? '' : r.schemeCode).replace(/\.0+$/, '').trim()) ? String(r.schemeCode).replace(/\.0+$/, '').trim() : ''
      };
      if (d.symbol && (/\s/.test(d.symbol) || d.symbol.length > 20)) { if (!d.name) d.name = cleanSecName(r.symbol); d.symbol = ''; }
      if (d.name) d.name = cleanSecName(d.name) || d.name;
      if (!d.symbol && d.name && /^[A-Z0-9&\-]{2,20}$/.test(d.name.trim())) d.symbol = d.name.trim();
      d.type = d.schemeCode ? 'mf' : guessType(d);
      if (!d.schemeCode) delete d.schemeCode;
      if (isNaN(val)) val = null;
      d.value = val;
      const aq = Math.abs(qty);
      const near = (a, b) => { return isFinite(a) && isFinite(b) && b !== 0 && Math.abs(a - b) <= Math.max(1, Math.abs(b) * 0.01); };
      if (near(aq * avg, inv) || near(aq * ltp, val) || (ltp === 0 && (avg > 0 || inv > 0))) d.verified = true;
      out.push(d);
    }
    return fixMf(out);
  }

  function tableAuto(rows) {
    const hi = findHeaderRow(rows);
    if (hi < 0) return { headerIdx: -1, mapping: {}, drafts: [] };
    var mapping = autoMapping(rows[hi]);
    return { headerIdx: hi, header: rows[hi], mapping: mapping, drafts: tableToDrafts(rows, hi, mapping) };
  }

  const STOP = { 'TOTAL': 1, 'QTY': 1, 'NSE': 1, 'BSE': 1, 'EQ': 1, 'INR': 1, 'RS': 1, 'AVG': 1, 'BUY': 1, 'SELL': 1, 'LTP': 1, 'CMP': 1, 'NAV': 1, 'DATE': 1, 'PAGE': 1, 'LONG': 1, 'SHORT': 1, 'SHARES': 1, 'UNITS': 1, 'PRICE': 1, 'VALUE': 1, 'NIL': 1 };

  // Heuristic parser for pasted text / PDF text lines.
  // Mehta Equities style "Holding Reports (Equity & Bond)": Scrip | Free Qty | Pledge Qty | AVG Price | Buy Value | CMP | Current Value | P&L | Net Change%
  function parseHoldingReport(text) {
    const lines = String(text).split(/\r?\n/);
    const out = [];
    let on = false;
    const seen = {};
    lines.forEach(raw => {
      const line = raw.replace(/\u00a0/g, ' ').trim();
      if (!line) return;
      if (/free\s*qty/i.test(line) && /pledge\s*qty/i.test(line) && /(avg|cmp|current\s*value)/i.test(line)) { on = true; return; }
      if (!on) return;
      if (/^total\b/i.test(line) || /corporate action/i.test(line)) { on = false; return; }
      const nums = (line.match(/-?[\d,]*\.\d+|-?\d[\d,]*(?=\s|$)/g) || []).map(x => { return num(x); }).filter(n => { return !isNaN(n); });
      if (nums.length < 8) return;
      const t = nums.slice(-8);
      const free = t[0];
      const pledge = t[1];
      const avg = t[2];
      const buyVal = t[3];
      const cmp = t[4];
      const cur = t[5];
      const qty = free + pledge;
      const firstNum = line.search(/\s-?[\d,]*\.\d+\s/);
      const label = (firstNum > 0 ? line.slice(0, firstNum) : line).replace(/\s+/g, ' ').trim();
      if (!label || !/[A-Za-z]/.test(label) || qty <= 0) return;
      const isin = (line.match(ISIN_RE) || [])[1] || '';
      const key = (isin || label).toUpperCase();if (seen[key]) return;seen[key] = 1;
      const name = cleanSecName ? cleanSecName(label) : label;
      const d = { symbol: '', name: name, isin: isin, qty: qty, avgPrice: avg || (buyVal && qty ? buyVal / qty : 0), invested: buyVal || avg * qty,
        ltp: cmp || null, value: cur || null, exchange: 'NSE', date: '', position: 'long', memberName: '', pledged: pledge || 0 };
      d.type = guessType(d);
      out.push(d);
    });
    return out;
  }

  // 2.14.3: broker "Client Holding Report" (Mehta Equities and similar back-office reports):
  //   Scrip Name | Buy Qty | Avg Price | Buy Value | CMP | Current Value | Profit & Loss | Net Change%
  // Only rows inside the table (after the header, before "Total") whose numbers check out (qty x CMP = current value)
  // become holdings. The letterhead (address, Board / Fax phone numbers), client name / code lines and totals never do.
  function looksLikeClientHoldingReport(text) {
    return /scrip\s*name/i.test(text) && /\b(buy|net|hold(ing)?|total)?\s*qty\b|\bquantity\b/i.test(text) && /\bcmp\b|current\s*value|market\s*value|closing\s*price/i.test(text);
  }
  function parseClientHoldingReport(text) {
    const lines = String(text || '').split(/\r?\n/);
    const out = [];
    let on = false;
    const seen = {};
    const NUMT = /^-?\d[\d,]*(\.\d+)?$/;
    function ok(q, r, v) { return q > 0 && r >= 0 && v >= 0 && Math.abs(q * r - v) <= Math.max(1, 0.01 * v); }
    lines.forEach(raw => {
      const line = raw.replace(/\u00a0/g, ' ').replace(/[|\t]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!line) return;
      if (/scrip\s*name/i.test(line) && /qty|quantity/i.test(line) && /\bcmp\b|current\s*value|market\s*value|closing/i.test(line)) { on = true; return; }
      if (!on) return;
      if (/^(grand\s*)?total\b/i.test(line)) { on = false; return; }
      if (/client\s*(name|code)|branch\s*code|^page\b|run\s*date/i.test(line)) return;
      const toks = line.split(' ');
      const end = toks.length;
      let start = end;
      while (start > 0 && NUMT.test(toks[start - 1])) start--;
      if (end - start < 4) return;
      let hit = null;
      // a name that ends in a number ("NETWORK 18") can lend its last token to the numeric run: try a few starts
      for (let s0 = start; s0 <= Math.min(start + 2, end - 3) && !hit; s0++) {
        const n = toks.slice(s0).map(num);
        const q = n[0];
        if (!(q > 0) || toks.slice(0, s0).join(' ').search(/[A-Za-z]/) < 0) continue;
        let cmpI = -1;
        let avgI = -1;
        var i;
        // CMP / current value: the last pair with qty x CMP = value (both > 0); avg / buy value: an earlier matching pair (may be 0 / 0)
        for (i = 1; i < n.length - 1; i++) if (n[i] > 0 && n[i + 1] > 0 && ok(q, n[i], n[i + 1])) cmpI = i;
        if (cmpI < 0) continue;
        for (i = 1; i < cmpI - 1; i++) if (ok(q, n[i], n[i + 1])) { avgI = i; break; }
        hit = { s0: s0, q: q, avg: avgI >= 0 ? n[avgI] : 0, inv: avgI >= 0 ? n[avgI + 1] : 0, cmp: n[cmpI], val: n[cmpI + 1] };
      }
      if (!hit) return;
      let label = toks.slice(0, hit.s0).join(' ').replace(/\s+-?\s*EQ\b.*$/i, '').trim();
      const isin = (label.match(ISIN_RE) || [])[1] || '';
      if (isin) label = label.replace(isin, ' ').replace(/\s+/g, ' ').trim();
      const name = cleanSecName(label) || label;
      const key = (isin || label).toUpperCase();if (seen[key]) return;seen[key] = 1;
      var avg = hit.avg > 0 ? hit.avg : 0, inv = hit.inv > 0.5 ? hit.inv : (avg ? avg * hit.q : 0);
      if (avg && inv && Math.abs(avg * hit.q - inv) > Math.max(1, 0.01 * inv)) avg = +(inv / hit.q).toFixed(4);
      const d = { symbol: '', name: name, isin: isin, qty: hit.q, avgPrice: avg, invested: avg ? inv : 0, ltp: hit.cmp > 0 ? hit.cmp : null,
        value: hit.val, exchange: 'NSE', date: '', position: 'long', memberName: '', verified: true };
      d.type = guessType(d);
      out.push(d);
    });
    return out;
  }

  // 2.14.3: online check of an imported row. cands = [{symbol, yahoo, name}], prices = {yahoo: live price}.
  // With a statement price (ltp), the candidate whose live price is closest and within 25% wins (INDIAN RAILWAY at 82
  // is IRFC, not IRCTC at 447). Returns {pick, status}: 'ok' (price matches), 'name' (found, no price to compare),
  // 'price' (found by name but no candidate's price is near the statement's), 'none' (not listed online).
  function pickByPrice(cands, prices, ltp) {
    cands = (cands || []).filter(c => { return c && c.yahoo; });
    if (!cands.length) return { pick: null, status: 'none' };
    if (!(ltp > 0)) { const first = cands.filter(c => { return /\.NS$/.test(c.yahoo); })[0] || cands[0]; return { pick: first, status: 'name' }; }
    let best = null;
    let bestGap = Infinity;
    cands.forEach((c, i) => {
      const p = (prices || {})[c.yahoo]; if (!(p > 0)) return;
      const gap = Math.abs(p - ltp) / ltp + (/\.NS$/.test(c.yahoo) ? 0 : 0.001) + i * 0.0001;
      if (gap < bestGap) { bestGap = gap; best = c; }
    });
    // the same company's NSE line wins over its BSE line when their prices are close
    if (best && /\.BO$/.test(best.yahoo)) {
      const ns = cands.filter(c => { return c.symbol === best.symbol && /\.NS$/.test(c.yahoo) && prices[c.yahoo] > 0; })[0];
      if (ns && Math.abs(prices[ns.yahoo] - ltp) / ltp <= bestGap + 0.03) { best = ns; bestGap = Math.abs(prices[ns.yahoo] - ltp) / ltp; }
    }
    if (best && bestGap <= 0.25) return { pick: best, status: 'ok', gap: bestGap };
    return { pick: null, status: 'price' };
  }

  // 2.14.1: DP / depository "Holding Statement" PDFs (CDSL / NSDL, any DP or broker). Only rows anchored by a valid
  // ISIN (2 letters + 9 alphanumerics + Luhn check digit) followed by Quantity, Rate and Value (qty x rate = value)
  // become holdings. Address, contact, header (Type / Category / Branch...), Total / Grand Total, notes and page
  // footers are never holdings. Pledge / lock-in / earmarked balances are still owned: they are added to the same
  // ISIN's quantity (pledged qty kept in d.pledged, note "includes pledged") instead of making duplicate rows.
  const ISIN_ANY_RE = /\b([A-Z]{2}[A-Z0-9]{9}\d)\b/g;
  function isinCheck(s) {
    s = String(s || '').toUpperCase();
    if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(s)) return false;
    const digits = s.replace(/[A-Z]/g, c => { return String(c.charCodeAt(0) - 55); });
    let sum = 0;
    for (let i = digits.length - 1, k = 0; i >= 0; i--, k++) { let d = +digits.charAt(i); if (k % 2 === 1) { d *= 2; if (d > 9) d -= 9; } sum += d; }
    return sum % 10 === 0;
  }
  function looksLikeHoldingStatement(text) {
    const t = String(text || '');
    if (/consolidated\s+account\s+statement|\bfolio\s*(no|number)?\b/i.test(t)) return false;
    return /holding\s*statement|statement\s*of\s*holdings?|holdings?\s*as\s*(on|of)|free\s*bal(ance)?|pledge[d]?\s*bal(ance)?|beneficiary|\bbo\s*id\b|\bdp\s*id\b|demat\s*holding/i.test(t);
  }
  function parseDematStatement(text) {
    const lines = String(text || '').split(/\r?\n/);
    const out = [];
    const byIsin = {};
    let section = 'free';
    const NUM_TOKEN = /^-?\d[\d,]*(\.\d+)?$/;
    lines.forEach(raw => {
      const line = raw.replace(/\u00a0/g, ' ').replace(/[|\t]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!line) return;
      let isin = '';
      var mm;
      const re = new RegExp(ISIN_ANY_RE.source, 'g');
      while ((mm = re.exec(line))) { if (isinCheck(mm[1])) { isin = mm[1]; break; } }
      if (!isin) {
        // section headings: "Holding Description  Pledge Balance", "Free Balance", "Lock-in Balance"...
        if (/^(total|grand\s*total|sub\s*total)\b/i.test(line)) return;
        // a column header naming several balances ("Free Bal  Pledge Bal  Lock-in") is not a section heading
        if (/\bfree\b/i.test(line) && /\bpledge/i.test(line)) return;
        if (/\bpledge[de]?\b|\bpledgee\b/i.test(line) && line.length < 80) section = 'pledged';
        else if (/\b(lock\s*-?\s*in|locked)\b/i.test(line) && line.length < 80) section = 'locked';
        else if (/\bearmark(ed)?\b/i.test(line) && line.length < 80) section = 'earmarked';
        else if (/\bfree\s*bal(ance)?\b|\bfree\b\s*$/i.test(line) && line.length < 80) section = 'free';
        return;
      }
      const at = line.indexOf(isin);
      const before = line.slice(0, at).trim();
      const after = line.slice(at + isin.length).trim();
      const toks = after.split(' ');
      // the rightmost run "qty rate value" with qty x rate = value (1% / Re 1 tolerance)
      let hit = -1;
      for (let i = toks.length - 3; i >= 0; i--) {
        if (!NUM_TOKEN.test(toks[i]) || !NUM_TOKEN.test(toks[i + 1]) || !NUM_TOKEN.test(toks[i + 2])) continue;
        const q = num(toks[i]);
        const r = num(toks[i + 1]);
        const v = num(toks[i + 2]);
        if (q > 0 && r >= 0 && v >= 0 && Math.abs(q * r - v) <= Math.max(1, 0.01 * v)) { hit = i; break; }
      }
      if (hit < 0) return;
      const qty = num(toks[hit]);
      const rate = num(toks[hit + 1]);
      const value = num(toks[hit + 2]);
      const nameToks = toks.slice(0, hit);
      // a settlement id between the name and the quantity (long pure number) is not part of the name
      while (nameToks.length && /^\d{7,}$/.test(nameToks[nameToks.length - 1])) nameToks.pop();
      let name = nameToks.join(' ').replace(/^[\s|:\-]+|[\s|:]+$/g, '').trim();
      if (!/[A-Za-z]/.test(name)) name = before.replace(/^\d+\s*[.)]?\s*/, '').replace(/[|:]+/g, ' ').trim();
      if (!/[A-Za-z]/.test(name)) name = '';
      let d = byIsin[isin];
      if (d) {
        d.qty = +(d.qty + qty).toFixed(6);
        d.value = +((d.value || 0) + value).toFixed(2);
        if (section !== 'free') { d[section === 'pledged' ? 'pledged' : section] = +((d[section === 'pledged' ? 'pledged' : section] || 0) + qty).toFixed(6); }
        if (!d.name && name) d.name = cleanSecName(name) || name;
        if (!(d.ltp > 0) && rate > 0) d.ltp = rate;
        if (d.ltp > 0 && Math.abs(d.ltp * d.qty - d.value) > Math.max(1, 0.01 * d.value) && d.qty > 0) d.ltp = +(d.value / d.qty).toFixed(4);
      } else {
        d = { symbol: isin, name: name ? (cleanSecName(name) || name) : '', isin: isin, qty: qty, avgPrice: 0, invested: 0,
          ltp: rate > 0 ? rate : null, value: value, exchange: 'NSE', date: '', position: 'long', memberName: '', pledged: 0, verified: true };
        if (section === 'pledged') d.pledged = qty; else if (section !== 'free') d[section] = qty;
        // ETFs / BeES (INF ISIN) are exchange-listed shares; other INF holdings are fund units
        d.type = guessType(d);
        if (d.type === 'mf') d.symbol = '';
        byIsin[isin] = d; out.push(d);
      }
    });
    out.forEach(d => {
      const parts = [];
      if (d.pledged) parts.push('pledged'); if (d.locked) parts.push('lock-in'); if (d.earmarked) parts.push('earmarked');
      if (parts.length) d.notes = `includes ${parts.join(', ')}${(d.pledged ? ` (${d.pledged})` : '')}`;
    });
    return out;
  }

  const LETTERHEAD = /\+91|\b(board|fax|tel|telephone|phone|mobile|mob|e-?mail|website|web\s*site|cin|gstin|address|pin\s*code|pincode)\b\s*(no\.?)?\s*[:.\-]|\bwww\.|\b[\w.]+@[\w-]+\.[a-z]{2,}\b|\b(road|marg|nagar|floor|tower|building|lane|chowk|naka|society|apartment|near|opp)\b.*\b(mumbai|delhi|kolkata|chennai|ahmedabad|surat|bengaluru|bangalore|pune|hyderabad|jaipur|pin)\b/i;
  // 4.02: a section title ("Mutual funds (demat)", "Sovereign Gold Bond", "Fixed deposits", "Stocks") or a table header
  // ("Name  Units  NAV  Value") -> 'mf' | 'sgb' | 'fd' | 'eq' ('hdr-eq' = a share table header); '' for any other line
  function summarySection(line) {
    const l = line.replace(/[|:]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!/\d/.test(l) && l.length <= 60) {
      if (/^(demat\s+)?(mutual\s*funds?|funds?|mfs?)\b/i.test(l)) return 'mf';
      if (/^(sovereign\s*gold\s*bonds?|sgbs?|gold\s*bonds?)\b/i.test(l)) return 'sgb';
      if (/^(fixed\s*deposits?|fds?|bank\s*deposits?|deposits?)\b/i.test(l)) return 'fd';
      if (/^(stocks?|equit(y|ies)|shares?|listed\s+shares?)\b/i.test(l)) return 'eq';
    }
    if (!/^(scheme\s*|scrip\s*|security\s*|instrument\s*|stock\s*|fund\s*|bank\s*)?(name|scheme|scrip|security|instrument|bank)\b/i.test(l) || /\d/.test(l.replace(/\b\d+\s*%/g, ''))) return '';
    if (/\b(units?)\b/i.test(l) && /\bnav\b/i.test(l)) return 'mf';
    if (/\b(principal|deposit\s*amount|maturity)\b/i.test(l)) return 'fd';
    if (/\b(qty|quantity|shares)\b/i.test(l) && /\b(price|ltp|cmp|value|rate)\b/i.test(l)) return 'hdr-eq';
    return '';
  }
  // 4.02: one row of a fixed-deposit table in a holdings summary: bank / name, principal, rate %, start and maturity dates
  function summaryFdRow(work) {
    const dRe = /\b(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}[\s\-](?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s\-,]+\d{2,4})\b/gi;
    const dates = (work.match(dRe) || []).map(x => { return isoDate(x); }).filter(Boolean).sort();
    let w = work.replace(dRe, ' ');
    const rateM = w.match(/(\d{1,2}(?:\.\d+)?)\s*%/);
    let rate = rateM ? num(rateM[1]) : NaN;
    if (rateM) w = w.replace(rateM[0], ' ');
    const label = (w.split(/(?:\s|^)(?:rs\.?|₹|inr)?\s*-?[\d,]*\.?\d+(?:\s|$)/i)[0] || '').replace(/[,:;|]+/g, ' ').replace(/\s+/g, ' ').trim();
    const amts = (w.replace(/(?:rs\.?|₹|inr)\s*/gi, ' ').match(/(?:^|\s)([\d,]*\.?\d+)(?=$|\s)/g) || []).map(x => { return num(x.trim()); }).filter(n => { return n >= 100; });
    if (!label || !/[A-Za-z]/.test(label) || !amts.length || STOP[label.toUpperCase()]) return null;
    if (isNaN(rate)) { const rs = (w.match(/(?:^|\s)(\d{1,2}\.\d{1,2})(?=$|\s)/) || [])[1]; rate = rs ? num(rs) : NaN; }
    const principal = amts[0];
    return { type: 'fd', symbol: '', name: label, isin: '', qty: 1, avgPrice: principal, invested: principal, ltp: null, value: amts.length > 1 ? amts[amts.length - 1] : principal,
      rate: isNaN(rate) ? 0 : rate, date: dates[0] || '', maturityDate: dates.length > 1 ? dates[dates.length - 1] : '', exchange: '', position: 'long', memberName: '' };
  }
  // 4.11: a summary that says it has no buy prices ("price per unit is the closing value divided by quantity"): the
  // price is today's price, not the cost, so a sync keeps the buy prices already saved and only updates qty / price
  function parsePlainText(text) {
    const out0 = parsePlainText0(text);
    if (/doesn['’]?t\s+show\s+buy\s+prices|price\s+per\s+unit\s+is\s+the\s+closing\s+value/i.test(String(text).slice(0, 3000))) {
      (out0 || []).forEach(d => {
        if (!d || d.type === 'fd' || !(+d.avgPrice > 0)) return;
        if (!(+d.ltp > 0)) d.ltp = +d.avgPrice;
        if (+d.invested > 0 && Math.abs(+d.invested - (+d.avgPrice) * (+d.qty || 0)) < 1) d.invested = 0;
        d.avgPrice = 0; d.noCost = true;
      });
    }
    return out0;
  }
  function parsePlainText0(text) {
    const hr = parseHoldingReport(text);
    if (hr.length) return hr;
    // 2.14.3: broker client holding reports (Scrip Name | Buy Qty | Avg Price | ... | CMP | Current Value)
    if (looksLikeClientHoldingReport(text)) {
      const cr = parseClientHoldingReport(text);
      const mc0 = MFC();
      if (cr.length) { if (mc0) mc0.fixDrafts(cr, MF_MAP); return cr; }
    }
    // 2.14.1: DP holding statements: only valid-ISIN security rows (never address / header / total / footer lines)
    if (looksLikeHoldingStatement(text)) {
      const ds = parseDematStatement(text);
      const mcd = MFC();
      if (ds.length) { if (mcd) mcd.fixDrafts(ds, MF_MAP); return ds; }
    }
    const lines = String(text).split(/\r?\n/);
    // If it looks like a delimited table with a header, use the table parser first.
    const delim = detectDelimiter(text);
    if (delim) {
      const t = tableAuto(parseCSV(text, delim));
      if (t.drafts.length) return t.drafts;
    }
    const out = [];
    let curFolio = '';
    let section = '';
    lines.forEach(raw => {
      let line = raw.replace(/\u00a0/g, ' ').trim();
      if (!line || line.length > 300) return;
      // 4.02: holdings summaries (Angel One and other brokers) list stocks, demat mutual funds, SGBs and FDs in one file:
      // a section title or the table header (Units / NAV, Principal / Maturity) says what the rows below it are
      const sec = summarySection(line);
      if (sec) { section = sec === 'hdr-eq' ? 'eq' : sec; return; }
      // 2.10.0: CAS / RTA statements print 'Folio No: 1234567/89' above (or inside) each scheme's lines
      const fm = line.match(/\bfolio\s*(?:no\.?|number|#)?\s*[:\-]?\s*([0-9][0-9A-Z]*(?:\s*\/\s*[0-9A-Z]+)?)/i);
      if (fm) { curFolio = fm[1].replace(/\s+/g, ''); line = line.replace(fm[0], ' ').replace(/\b(PAN|KYC)\b.*$/i, '').trim(); if (!/[A-Za-z]{3}/.test(line) || !/\d/.test(line)) return; }
      if (/^(total|grand total|statement|page \d|summary)/i.test(line)) return;
      // 2.14.3: letterhead / address / contact lines are never holdings (the broker's office address, "Board: +91 ..." phone numbers)
      if (LETTERHEAD.test(line)) return;
      const short = /\b(short|sold short)\b/i.test(line);   // 6.75: "sell" alone is not a short (see the import note above)
      let exch = /\bBSE\b/.test(line) ? 'BSE' : 'NSE';
      const isin = (line.match(ISIN_RE) || [])[1] || '';
      let work = line.replace(ISIN_RE, ' ');
      if (section === 'fd' && !isin) { const fdr = summaryFdRow(work); if (fdr) out.push(fdr); return; }
      let sgbLabel = '';
      const sgbM = (section === 'sgb' || SGB_NAME.test(work)) && work.match(/^(.*?\b(?:SGBS?|GOLD\s*BONDS?)\b(?:[\s\-]*(?:\d{4}(?:[\s\-]+\d{2,4})?|\d+(?:\.\d+)?%|SR\.?|SERIES|TRANCHE|[IVX]{1,5})\b)*)/i);
      if (sgbM && sgbM[1]) { sgbLabel = sgbM[1].trim(); work = work.slice(sgbM[1].length); }
      // dates out of the way
      const dateM = work.match(/\b(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}[\s\-](?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s\-,]+\d{2,4})\b/i);
      if (dateM) work = work.replace(dateM[0], ' ');
      // explicit "qty 10" / "avg 1500" / "@ 1500"
      const qtyKw = work.match(/\b(?:qty|quantity|shares|units)\s*[:=]?\s*([\d,]+(?:\.\d+)?)/i);
      const avgKw = work.match(/(?:@|\bavg(?:\.|\s*price|\s*cost)?|\bat|\bbuy\s*price|\bprice)\s*[:=]?\s*(?:rs\.?|₹|inr)?\s*([\d,]+(?:\.\d+)?)/i);
      const numsRaw = work.replace(/(?:rs\.?|₹|inr)\s*/gi, ' ').match(/(?:^|[\s,:@x×(])(-?[\d,]*\.?\d+)(?=$|[\s,)%])/g) || [];
      const nums = numsRaw.map(s => { return num(s.replace(/^[\s,:@x×(]/, '')); }).filter(n => { return !isNaN(n); });
      // label: the text before the first number
      let labelPart = sgbLabel || work.split(/(?:\s|^)(?:qty|quantity|@|-?[\d,]*\.?\d+(?:\s|$))/i)[0] || '';
      labelPart = labelPart.replace(/\b(buy|sell|short|long|nse|bse|eq|equity|shares?|of)\b/gi, ' ').replace(/[,:;|]+/g, ' ').replace(/\s+/g, ' ').trim();
      let bseCode = '';
      if (!labelPart && nums.length >= 2 && /^\d{6}$/.test(String(nums[0]))) { bseCode = String(nums.shift()); labelPart = bseCode; }
      if (!labelPart && !isin) return;
      if (labelPart && STOP[labelPart.toUpperCase()]) return;
      if (labelPart && !bseCode && !/[A-Za-z]/.test(labelPart)) return;
      let qty = qtyKw ? num(qtyKw[1]) : NaN;
      let avg = avgKw ? num(avgKw[1]) : NaN;
      const rest = nums.slice();
      if (!isNaN(qty)) { const qi = rest.indexOf(qty); if (qi >= 0) rest.splice(qi, 1); }
      if (!isNaN(avg)) { const ai = rest.indexOf(avg); if (ai >= 0) rest.splice(ai, 1); }
      const ltp = null;
      let value = null;
      if (isNaN(qty) && rest.length) qty = rest.shift();
      if (isNaN(avg) && rest.length) {
        // pattern: qty price value  -> check product; CAS style: qty value -> price unknown
        if (rest.length >= 2 && Math.abs(qty * rest[0] - rest[1]) <= Math.max(1, 0.02 * rest[1])) { avg = rest[0]; value = rest[1]; }
        else if (rest.length === 1 && isin && rest[0] > qty * 1.0 && rest[0] > 1000 && !avgKw) { value = rest[0]; }
        else avg = rest[0];
      }
      if (isNaN(qty) || qty <= 0) return;
      let sym = '';
      let name = '';
      if (bseCode) sym = bseCode;
      else if (/^[A-Z0-9&\-]{2,20}(\.(NS|BO))?$/.test(labelPart)) sym = cleanSymbol(labelPart);
      else if (/^[A-Z0-9&\-]{2,20}\s/.test(labelPart) && labelPart.split(' ').length <= 2 && labelPart === labelPart.toUpperCase() && !isin) sym = cleanSymbol(labelPart.split(' ')[0]);
      else name = labelPart;
      if (/^\d{6}$/.test(sym)) exch = 'BSE';
      const d = {
        symbol: sym, name: name, isin: isin, qty: qty, avgPrice: isNaN(avg) ? 0 : avg,
        invested: isNaN(avg) ? 0 : avg * qty, ltp: ltp, value: value, exchange: exch,
        date: dateM ? isoDate(dateM[0]) : '', position: short ? 'short' : 'long', memberName: ''
      };
      d.type = guessType(d);
      const mc = MFC();
      if (section === 'mf' && !/\b(etf|bees)\b/i.test(labelPart)) { d.type = 'mf'; if (d.name && mc && mc.expandName) d.name = mc.expandName(d.name); }
      if (section === 'sgb' && d.type === 'mf') d.type = 'stock';
      if (mc) mc.fixDraft(d, MF_MAP);
      if (d.type === 'mf' && curFolio) d.folio = curFolio;
      out.push(d);
    });
    return out;
  }

  // Group pdf.js text items into lines (items: {str, transform:[a,b,c,d,x,y]})
  function pdfItemsToLines(items) {
    const rows = [];
    items.forEach(it => {
      if (!it.str || !it.str.trim()) return;
      const t = it.transform;
      let x = t[4];
      let y = t[5];
      // rotated pages (text drawn sideways, e.g. Mehta Equities landscape reports): swap axes
      if (Math.abs(t[0]) < 0.01 && Math.abs(t[1]) > 0.01) {
        if (t[1] > 0) { x = t[5]; y = -t[4]; } else { x = -t[5]; y = t[4]; }
      }
      let r = null;
      for (let i = 0; i < rows.length; i++) if (Math.abs(rows[i].y - y) < 3) { r = rows[i]; break; }
      if (!r) { r = { y: y, parts: [] }; rows.push(r); }
      r.parts.push({ x: x, s: it.str });
    });
    rows.sort((a, b) => { return b.y - a.y; });
    return rows.map(r => {
      r.parts.sort((a, b) => { return a.x - b.x; });
      return r.parts.map(p => { return p.s.trim(); }).join('  ');
    });
  }

  // ---------- misc ----------
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  const STATE_VERSION = 3;
  // Suggested persons (seeded only when there are no persons yet; fully editable / removable)
  const SEED_PERSONS = [
    ['p_rajiv', 'Primary holder', 'Individual', 'Self', '#3d6bff'],
    ['p_rajiv_huf', 'Family HUF', 'HUF', '', '#f39c12'],
    ['p_priya', 'Kavya', 'Individual', '', '#00b894'],
    ['p_rhythm', 'Neel', 'Individual', '', '#a685ff']
  ];
  function seedPersons() { return SEED_PERSONS.map(x => { return { id: x[0], name: x[1], entity: x[2], relation: x[3], color: x[4], profile: {}, suggested: true }; }); }
  function emptyState() {
    return {
      version: STATE_VERSION,
      persons: seedPersons(),
      members: [{ id: 'self', name: 'Main account', relation: 'Self', color: '#4f7cff', personId: 'p_rajiv', kind: 'demat', broker: '' }],
      holdings: [],
      // 6.35: lang is part of the default settings, in English: the app's own wording is English, so a device that
      // never opened Settings > Language must not have the setting silently sitting at Hindi. See appLang().
      settings: { theme: 'cyberglass', autoRefresh: true, sort: 'value', sortDir: 'desc', liveExchange: true, dataStyle: 'heat', priceSource: 'auto', lang: 'en' }
    };
  }

  function validateBackup(obj) {
    if (!obj || typeof obj !== 'object') return 'Not a JSON object';
    const s = obj.state || obj;
    if (Array.isArray(obj.sections)) {
      const known = ['portfolio', 'settings'];
      if (obj.sections.some(x => { return known.indexOf(x) < 0; })) return 'Unknown backup section';
      if (obj.sections.indexOf('portfolio') >= 0 && (!Array.isArray(s.members) || !Array.isArray(s.holdings))) return 'Missing members/holdings';
      if (obj.sections.indexOf('settings') >= 0 && (!s.settings || typeof s.settings !== 'object' || Array.isArray(s.settings))) return 'Missing settings';
      if (!obj.sections.length && !Array.isArray(obj.docs) && !obj.secure) return 'Backup has no data';
    } else if (!Array.isArray(s.members) || !Array.isArray(s.holdings)) return 'Missing members/holdings';
    return null;
  }

  // ---------- brokers / sources ----------
  // [label, regex on file name or statement text, folder kind]
  const BROKERS = [
    ['Angel One', /angel\s*one|angelone|angel\s*broking|\bangel\b/i, 'demat'],
    ['Zerodha', /zerodha|\bkite\b|\bconsole\b/i, 'demat'],
    ['Groww', /groww/i, 'demat'],
    ['Upstox', /upstox|rksv/i, 'demat'],
    ['ICICI Direct', /icici\s*(direct|securities|sec|bank)|icicidirect|\beq\s?portfolio\b/i, 'demat'],
    ['HDFC Securities', /hdfc\s*sec(urities)?|hdfcsec/i, 'demat'],
    ['Kotak Securities', /kotak\s*(sec(urities)?|neo|bank|mahindra)/i, 'demat'],
    ['Mehta Equities', /mehta\s*equit|mehtagroup|mehta\s*group/i, 'demat'],
    ['Motilal Oswal', /motilal/i, 'demat'],
    ['Sharekhan', /sharekhan/i, 'demat'],
    ['5paisa', /5\s*paisa/i, 'demat'],
    ['Dhan', /\bdhan\b/i, 'demat'],
    ['Paytm Money', /paytm\s*money/i, 'demat'],
    ['IIFL', /\biifl\b/i, 'demat'],
    ['Fyers', /fyers/i, 'demat'],
    ['Alice Blue', /alice\s*blue/i, 'demat'],
    ['Axis Direct', /axis\s*direct|axis\s*sec/i, 'demat'],
    ['SBI Securities', /sbi\s*(cap|sec)/i, 'demat'],
    ['Nuvama', /nuvama|edelweiss/i, 'demat'],
    ['IFA Planet', /ifa\s*planet|ifaplanet/i, 'mf'],
    ['CAMS', /\bcams\b|computer age management/i, 'mf'],
    ['KFintech', /kfin|karvy/i, 'mf'],
    ['CDSL CAS', /\bcdsl\b/i, 'demat'],
    ['NSDL CAS', /\bnsdl\b/i, 'demat'],
    ['MF Central', /mf\s*central|mfcentral/i, 'mf'],
    ['Coin (Zerodha)', /\bcoin\b/i, 'mf']
  ];
  // brokers / banks the user adds themselves (Settings > Brokers & banks): [{name, kind}]
  let CUSTOM = [];
  function setCustomBrokers(list) { CUSTOM = (list || []).filter(b => { return b && b.name; }); }
  function customRe(n) { return new RegExp(String(n).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*'), 'i'); }
  function brokerLabels() { return BROKERS.map(b => { return b[0]; }).concat(CUSTOM.map(c => { return c.name; })).filter((v, i, a) => { return a.indexOf(v) === i; }); }
  function brokerKind(label) { const b = BROKERS.filter(x => { return x[0] === label; })[0]; if (b) return b[2]; const c = CUSTOM.filter(x => { return x.name === label; })[0]; return c ? (c.kind || 'demat') : ''; }
  // Which broker / RTA a statement comes from: file name first, then the first part of its text
  function detectSource(fileName, text) {
    const fn = String(fileName || '').replace(/[_\-.]+/g, ' ');
    var i;
    for (i = 0; i < BROKERS.length; i++) if (BROKERS[i][1].test(fn)) return BROKERS[i][0];
    for (i = 0; i < CUSTOM.length; i++) if (customRe(CUSTOM[i].name).test(fn)) return CUSTOM[i].name;
    const t = String(text || '').slice(0, 6000);
    for (i = 0; i < CUSTOM.length; i++) if (customRe(CUSTOM[i].name).test(t)) return CUSTOM[i].name;
    if (/consolidated account statement/i.test(t)) {
      if (/\bcdsl\b/i.test(t)) return 'CDSL CAS';
      if (/\bnsdl\b/i.test(t)) return 'NSDL CAS';
      if (/kfin|karvy/i.test(t)) return 'KFintech';
      if (/\bcams\b/i.test(t)) return 'CAMS';
    }
    const firstIsin = t.search(/\b[A-Z]{2}[A-Z0-9]{9}\d\b/);
    const head = firstIsin > 0 ? t.slice(0, firstIsin) : '';
    if (head) for (i = 0; i < BROKERS.length; i++) if (BROKERS[i][0] !== 'Coin (Zerodha)' && BROKERS[i][1].test(head)) return BROKERS[i][0];
    for (i = 0; i < BROKERS.length; i++) if (BROKERS[i][0] !== 'Coin (Zerodha)' && BROKERS[i][1].test(t)) return BROKERS[i][0];
    return '';
  }
  function normKey(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  const FOLDER_WORDS = /\b(angel\s*one|angelone|angel|zerodha|kite|groww|upstox|icici(\s*direct)?|hdfc(\s*sec(urities)?)?|kotak(\s*sec(urities)?)?|motilal(\s*oswal)?|sharekhan|5\s*paisa|dhan|paytm(\s*money)?|iifl|fyers|alice\s*blue|axis(\s*direct)?|sbi(\s*sec)?|nuvama|edelweiss|mehta(\s*equities)?|ifa\s*planet|cams|kfin(tech)?|karvy|cdsl|nsdl|cas|mutual\s*funds?|mf|fds?|fixed\s*deposits?|demat|account|a\/c|portfolio|stocks?|shares?|equity|ppf|epf|nps|gold|bonds?|trading|holdings?)\b/gi;
  // "Amit Sharma - Angel One" -> "Amit Sharma"; returns '' when nothing personal is left
  function personNameGuess(folderName) {
    const s = String(folderName || '').replace(FOLDER_WORDS, ' ').replace(/[-_|·:()\[\]\/,]+/g, ' ').replace(/\s+/g, ' ').trim();
    return s.length >= 2 ? s : '';
  }
  // Persons are grouped by the EXACT holder name (case/spacing ignored). "Amit Sharma HUF" is its own entity,
  // never merged into "Amit Sharma": only broker/account words are removed from folder names, never HUF/entity words.
  const ENTITIES = ['Individual', 'HUF', 'Minor', 'Joint', 'Trust', 'Company', 'Other'];
  function entityGuess(name) { return /\bHUF\b/i.test(String(name || '')) ? 'HUF' : 'Individual'; }
  function personKey(name) { return normKey(name); }
  function folderKindGuess(name) {
    const n = String(name || '');
    if (/\b(mf|mutual|cams|kfin|karvy|coin)\b/i.test(n)) return 'mf';
    if (/\b(fd|fds|fixed)\b/i.test(n)) return 'fd';
    if (/\b(ppf|epf|nps|gold|bond|property|real)\b/i.test(n)) return 'other';
    return 'demat';
  }
  function folderBrokerGuess(name) {
    for (let i = 0; i < BROKERS.length; i++) if (BROKERS[i][1].test(String(name || ''))) return BROKERS[i][0];
    return '';
  }

  // 2.7.1: canonical broker label so "Kotak", "Kotak Securities" and "kotak sec" count as the same source tag
  const BROKER_SHORT = [[/^kotak\b/i, 'Kotak Securities'], [/^icici\b/i, 'ICICI Direct'], [/^mehta\b/i, 'Mehta Equities'], [/^angel\b/i, 'Angel One'], [/^(zerodha|kite)\b/i, 'Zerodha'], [/^ifa\b/i, 'IFA Planet'], [/^hdfc\b/i, 'HDFC Securities'], [/^(bank\s*\/\s*fd|bank|banks|fd|fds|fixed\s*deposits?)$/i, 'Bank/FD']];
  function brokerCanon(label) {
    const s = String(label || '').trim().replace(/\s+/g, ' ');
    var i;
    if (!s) return '';
    for (i = 0; i < BROKERS.length; i++) if (BROKERS[i][0].toLowerCase() === s.toLowerCase()) return BROKERS[i][0];
    for (i = 0; i < CUSTOM.length; i++) if (CUSTOM[i].name.toLowerCase() === s.toLowerCase()) return CUSTOM[i].name;
    for (i = 0; i < BROKER_SHORT.length; i++) if (BROKER_SHORT[i][0].test(s)) return BROKER_SHORT[i][1];
    for (i = 0; i < BROKERS.length; i++) if (BROKERS[i][1].test(s)) return BROKERS[i][0];
    return s;
  }
  function sameSource(a, b) { a = brokerCanon(a); b = brokerCanon(b); return !!a && !!b && normKey(a) === normKey(b); }

  // ---------- 2.11.0: demat account ids (DP ID + Client ID) and the MF broker / platform ----------
  // NSDL: DP ID "IN" + 6 digits, Client ID 8 digits (BO = IN300214 10234567). CDSL: 16-digit BO ID = DP ID (8) + Client ID (8).
  function digitsOnly(v) { return String(v || '').replace(/\D/g, ''); }
  function parseDemat(v) {
    const s = String(v || '').toUpperCase().replace(/\b(DP\s*ID|CLIENT\s*ID|BO\s*ID|BOID|DEMAT(\s*A\/?C)?)\b/g, ' ').replace(/[:]/g, ' ').trim();
    if (!s) return null;
    const n = s.match(/IN\s*[-\/]?\s*(\d{6})\s*[-\/,]?\s*(\d{8})(?!\d)/);
    if (n) return { depository: 'NSDL', dpId: `IN${n[1]}`, clientId: n[2], boId: `IN${n[1]}${n[2]}`, valid: true };
    const nd = s.match(/^IN\s*(\d{6})$/); if (nd) return { depository: 'NSDL', dpId: `IN${nd[1]}`, clientId: '', boId: '', valid: false };
    const d = digitsOnly(s);
    if (d.length === 16 && !/[A-Z]/.test(s)) return { depository: 'CDSL', dpId: d.slice(0, 8), clientId: d.slice(8), boId: d, valid: true };
    const two = s.match(/^(\d{8})\s*[-\/,\s]\s*(\d{8})$/); if (two) return { depository: 'CDSL', dpId: two[1], clientId: two[2], boId: two[1] + two[2], valid: true };
    return null;
  }
  // DP ID field + Client ID field as typed (either may hold the whole BO ID). Loose: returns a warning, never blocks.
  function dematFields(dpIn, clIn) {
    const dp = String(dpIn || '').toUpperCase().replace(/\s+/g, '');
    const cl = String(clIn || '').replace(/\s+/g, '');
    const whole = parseDemat(dp) || (!dp ? parseDemat(cl) : null);
    if (whole && whole.valid && (!cl || cl === whole.clientId || digitsOnly(cl) === whole.boId || cl.toUpperCase() === whole.boId)) return { depository: whole.depository, dpId: whole.dpId, clientId: whole.clientId, boId: whole.boId, valid: true, warn: '' };
    const out = { depository: '', dpId: dp, clientId: cl, boId: '', valid: false, warn: '' };
    if (/^IN\d{6}$/.test(dp)) out.depository = 'NSDL'; else if (/^\d{8}$/.test(dp)) out.depository = 'CDSL';
    if (dp && !out.depository) out.warn = 'DP ID is usually IN + 6 digits (NSDL) or 8 digits (CDSL)';
    else if (cl && !/^\d{8}$/.test(cl)) out.warn = 'Client ID is usually 8 digits';
    else if (dp && !cl) out.warn = 'Client ID missing';
    if (out.depository && /^\d{8}$/.test(cl)) { out.boId = dp + cl; out.valid = true; }
    return out;
  }
  function fmtDemat(o) { if (!o || !o.dpId) return ''; return o.dpId + (o.clientId ? ` ${o.clientId}` : ''); }
  // All demat accounts printed in a statement / CAS text: [{ dpName, depository, dpId, clientId, boId }]
  function dematFromText(text) {
    const t = String(text || '').slice(0, 60000);
    const out = [];
    const seen = {};
    var m;
    function add(o, at) {
      if (!o || !o.valid || seen[o.boId]) return;seen[o.boId] = 1;
      const before = t.slice(Math.max(0, at - 260), at);
      const dn = before.match(/DP\s*Name\s*[:\-]?\s*[A-Za-z][A-Za-z0-9&.,()' \-]{2,70}?(?=\s{2,}|\n|DP\s*ID|$)/gi);
      if (dn) o.dpName = dn[dn.length - 1].replace(/^DP\s*Name\s*[:\-]?\s*/i, '').trim();
      out.push(o);
    }
    const pair = /DP\s*[-.]?\s*ID\s*[:\-]?\s*(IN\s?\d{6}|\d{8})(?!\d)[\s,;|]*(?:and\s*)?(?:Client\s*[-.]?\s*ID|Cl\.?\s*ID)\s*[:\-]?\s*(\d{8})(?!\d)/gi;
    while ((m = pair.exec(t))) add(parseDemat(m[1].replace(/\s/g, '') + ' ' + m[2]), m.index);
    const one = /(?:BO\s*ID|BOID|Beneficiary\s*(?:ID|A\/?c(?:count)?)|Demat\s*(?:A\/?c|Account)(?:\s*No\.?)?|DP\s*ID\s*(?:&|and|\/|-)\s*Client\s*ID)\s*[:\-]?\s*(IN\s?\d{6}\s?[-\/]?\s?\d{8}|\d{16})(?!\d)/gi;
    while ((m = one.exec(t))) add(parseDemat(m[1]), m.index);
    const bare = /\b(IN\d{6})\s?(\d{8})\b/g;
    while ((m = bare.exec(t))) add(parseDemat(m[1] + m[2]), m.index);
    return out;
  }
  // meta from sheetMeta / textMeta: split the BO / DP ids into dpId, dpClientId, depository (boid kept, for matching folders)
  function dematMeta(m, text) {
    const list = text ? dematFromText(text) : [];
    let o = list[0] || null;
    if (!o && m.boid) {
      o = parseDemat(m.boid);
      if (o && !o.valid && o.dpId && /^\d{8}$/.test(String(m.clientId || ''))) o = parseDemat(o.dpId + ' ' + m.clientId);
      if (!o && /^\d{8}$/.test(digitsOnly(m.boid)) && /^\d{8}$/.test(String(m.clientId || ''))) o = parseDemat(digitsOnly(m.boid) + ' ' + m.clientId);
    }
    if (o && o.valid) { m.dpId = o.dpId; m.dpClientId = o.clientId; m.depository = o.depository; m.boid = o.boId; if (o.dpName) m.dpName = o.dpName; if (m.clientId === o.clientId) delete m.clientId; }
    if (list.length > 1) m.demats = list;
    return m;
  }
  // folders saved before 2.11.0 may only have m.boid (read from a statement): fill the split fields (idempotent)
  function migrateDemat(st) {
    let n = 0;
    (st.members || []).forEach(m => {
      if (m.dpId || !m.boid) return;
      const o = parseDemat(m.boid); if (o && o.valid) { m.dpId = o.dpId; m.dpClientId = o.clientId; m.depository = o.depository; n++; }
    });
    return n;
  }
  // ---------- 2.14.2: account details printed on a holding statement ----------
  // Holder name, BO ID, address (multi-line), phone, email, PAN, holder type, joint holders, nominee, branch, as-on date,
  // plus the DP / broker name from the letterhead. The letterhead's own PAN / phone / email are never the holder's.
  const ACC_LABELS = [
    ['holder', /^(client name|name of (the )?(account |first )?holder|account holder( name)?|holder name|first holder( name)?|sole( \/ first)? holder( name)?|investor name|customer name|account name|beneficiary name|name)$/],
    ['boid', /^(client bo id|bo id|boid|beneficiary (id|a \/ ?c( no)?|account( no)?)|demat (a \/ ?c|account)( no| number)?|dp id client id|dp id (and|&) client id|dp id \/ client id)$/],
    ['dpId', /^dp id$/], ['clientIdAny', /^client id$/],
    ['asOn', /^(holding(s)? as on|as on|as on date|statement date|holding(s)? as of|report date)$/],
    ['address', /^(address|correspondence address|address of (the )?first holder|permanent address|holder address|registered address)$/],
    ['holderType', /^(type|client type|holder type|bo type|beneficiary type|investor type|account type)$/],
    ['subType', /^(sub type|bo sub type|client sub type)$/],
    ['accountStatus', /^(client status|account status|bo status)$/],
    ['ucc', /^(ld code|ucc|ucc code|client code|trading code|unique client code|trading account( no)?)$/],
    ['category', /^(category|bo category|client category)$/],
    ['secondHolder', /^(second holder( name)?|2nd holder( name)?|joint holder 1|joint holder( name)?)$/],
    ['thirdHolder', /^(third holder( name)?|3rd holder( name)?|joint holder 2)$/],
    ['branch', /^(branch|branch name|branch code)$/],
    ['phone', /^(tel|tel no|telephone|telephone no|phone|phone no|mobile|mobile no|mobile number|contact no|contact number)$/],
    ['email', /^(email|e mail|email id|e mail id)$/],
    ['pan', /^(pan|pan no|pan number|first holder pan|pan of (the )?first holder|holder pan)$/],
    ['nominee', /^(nominee register(ed)? status|nominee registered|nominee status|nomination( status)?|nominee( name)?)$/],
    ['dpName', /^(dp name|depository participant|participant name|dp \/ broker|broker name|dp)$/],
    ['ignore', /^(family|ld|run date|run time|page no)$/]
  ];
  function accLabelNorm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9\/&]+/g, ' ').replace(/\s*\/\s*/g, ' / ').replace(/\s+/g, ' ').trim(); }
  function accLabel(cell) {
    const n = accLabelNorm(cell); if (!n || n.length > 40) return '';
    for (let i = 0; i < ACC_LABELS.length; i++) if (ACC_LABELS[i][1].test(n)) return ACC_LABELS[i][0];
    return '';
  }
  function titleWords(s) {
    return String(s || '').replace(/\s+/g, ' ').trim().toLowerCase().replace(/(^|[\s\/(\-.&])([a-z])/g, (a, b, c) => { return b + c.toUpperCase(); })
      .replace(/\b(Huf|Llp|Pan|Bo|Dp|Nsdl|Cdsl|Nri|Ucc)\b/g, w => { return w.toUpperCase(); });
  }
  const ACC_EMAIL = /[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/;
  const ACC_PHONE = /(\+?\d[\d \-]{6,}\d)/;
  function accountDetails(text) {
    const lines = String(text || '').slice(0, 12000).split(/\r?\n/).map(l => { return l.replace(/\s+$/, ''); });
    const out = {};
    let start = -1;
    var i;
    function cellsOf(l) { return l.split(/\t|\s{2,}/).map(c => { return c.trim(); }).filter(Boolean); }
    function inline(c) {
      const tel = c.match(/^(tel(?:ephone)?|phone|mobile|contact)\s*(?:no\.?|number)?\s*[:.\-]?\s*(\+?\d[\d \-]{6,}\d)$/i);
      if (tel) return ['phone', tel[2]];
      const mm = c.match(/^([A-Za-z][A-Za-z .\/&\-]{1,40}?)\s*(?::|\.(?=\s)|\s-\s)\s*(.+)$/);
      if (mm) { const lb = accLabel(mm[1]); if (lb) return [lb, mm[2].trim()]; }
      return null;
    }
    for (i = 0; i < Math.min(lines.length, 60); i++) {
      const c0 = cellsOf(lines[i])[0] || '';
      const lb0 = accLabel(c0) || (inline(c0) || [])[0];
      if (lb0 === 'holder' || lb0 === 'boid') { start = i; break; }
      if (/\b[A-Z]{2}[A-Z0-9]{9}\d\b/.test(lines[i]) && i > 3) break;
    }
    if (start < 0) return out;
    const head = lines.slice(0, start).join('\n');
    const not = {};
    (head.match(/\b[A-Z]{5}\d{4}[A-Z]\b/g) || []).forEach(p => { not[p] = 1; });
    (head.match(new RegExp(ACC_EMAIL.source, 'g')) || []).forEach(e => { not[e.toLowerCase()] = 1; });
    (head.match(/\d[\d \-]{6,}\d/g) || []).forEach(p => { not[p.replace(/\D/g, '')] = 1; });
    for (i = 0; i < start && i < 12; i++) {
      const hl = lines[i].trim();
      if (hl && !/\d{3,}|@|www\.|https?:/i.test(hl) && hl.length < 80 && /\b(limited|ltd|llp|securities|broking|brokers|capital|equities|stock|shares|finance|financial|investments?|wealth|depository|bank)\b/i.test(hl)) { out.dpName = titleWords(hl.replace(/[,.]+$/, '')).replace(/\bPvt\b/, 'Pvt'); out.dpFromLetterhead = true; break; }
    }
    let addr = [];
    let addrOpen = false;
    const end = Math.min(lines.length, start + 40);
    function set(k, v) {
      v = String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim().replace(/^[:\-]\s*/, '');
      if (k === 'ignore' || k === 'address') return;
      if (k === 'secondHolder' || k === 'thirdHolder') { if (!(k in out)) out[k] = /^[A-Za-z]/.test(v) ? titleWords(v) : ''; return; }
      if (!v) return;
      if (k === 'holder') { if (!out.holder && /^[A-Za-z][A-Za-z .&'()\-]{1,60}$/.test(v)) out.holder = v; return; }
      if (k === 'boid' || k === 'dpId') { const o = parseDemat(v); if (o && o.valid) { if (!out.boid) out.boid = o.boId; } else if (k === 'dpId' && /^(IN\d{6}|\d{8})$/i.test(v.replace(/\s/g, ''))) out.dpId = v.replace(/\s/g, '').toUpperCase(); return; }
      if (k === 'clientIdAny') { if (/^\d{8}$/.test(v)) out.dpClientId = v; else if (!out.ucc && /^[A-Z0-9]{3,16}$/i.test(v)) out.ucc = v.toUpperCase(); return; }
      if (k === 'phone') { const ph = v.match(ACC_PHONE); if (ph && !out.phone && !not[ph[1].replace(/\D/g, '')]) out.phone = ph[1].replace(/[ \-]/g, ''); return; }
      if (k === 'email') { const em = v.match(ACC_EMAIL); if (em && !out.email && !not[em[0].toLowerCase()]) out.email = em[0]; return; }
      if (k === 'pan') { const pn = v.toUpperCase().match(/\b[A-Z]{5}\d{4}[A-Z]\b/); if (pn && !out.pan && !not[pn[0]]) out.pan = pn[0]; return; }
      if (k === 'nominee') {
        if (/^(yes|y|registered|opted in|available)\b/i.test(v)) out.nominee = 'Yes';
        else if (/^(no|n|not registered|opted out|nil|none|not available)\b/i.test(v)) out.nominee = 'No';
        else if (/^[A-Za-z][A-Za-z .]{2,50}$/.test(v)) { out.nominee = 'Yes'; out.nomineeName = titleWords(v); }
        return;
      }
      if (k === 'dpName') { const dpn = v.replace(/\(([^)]*)\)/g, (a, inner) => { const d = inner.match(/\b(CDSL|NSDL)\b.*?\b(IN\d{6}|\d{8})\b/i); if (d && !out.dpId) out.dpId = d[2].toUpperCase(); return ' '; }).replace(/\s+/g, ' ').trim(); if (dpn && (!out.dpName || out.dpFromLetterhead)) { out.dpName = titleWords(dpn); delete out.dpFromLetterhead; } return; }
      if (k === 'ucc') { if (!out.ucc && /^[A-Z0-9\-\/]{3,20}$/i.test(v)) out.ucc = v.toUpperCase(); return; }
      if (k === 'holderType') { if (!out.holderType) out.holderType = titleWords(v); return; }
      if (k === 'asOn') { const dt = v.match(/\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|\d{1,2}[\s\-][A-Za-z]{3,9}[\s\-]\d{2,4}/); if (dt && !out.asOn) out.asOn = dt[0]; return; }
      if (!out[k]) out[k] = k === 'branch' ? v : titleWords(v);
    }
    for (i = start; i < end; i++) {
      const l = lines[i];
      if (/\b[A-Z]{2}[A-Z0-9]{9}\d\b/.test(l) || /^\s*isin\b/i.test(l)) break;
      const cells = cellsOf(l); if (!cells.length) continue;
      for (let j = 0; j < cells.length;) {
        const c = cells[j];
        const lb = accLabel(c);
        const il = lb ? null : inline(c);
        if (lb) {
          const nx = cells[j + 1];
          const nxLabel = nx !== undefined && (accLabel(nx) || (inline(nx) || [])[0]);
          if (lb === 'address') { addrOpen = true; if (nx !== undefined && !nxLabel) { addr.push(nx); j += 2; } else j += 1; continue; }
          if (j === 0) addrOpen = false;
          if (nx !== undefined && !nxLabel) { set(lb, nx); j += 2; } else { set(lb, ''); j += 1; }
          continue;
        }
        if (il) { if (j === 0) addrOpen = false; set(il[0], il[1]); j += 1; continue; }
        if (j === 0 && addrOpen) addr.push(c);
        j += 1;
      }
    }
    if (addr.length) {
      // a phone / e-mail written inside the address block
      addr = addr.filter(a => {
        const em = a.match(ACC_EMAIL); if (em && a.replace(ACC_EMAIL, '').replace(/[^A-Za-z0-9]/g, '').length < 8) { set('email', em[0]); return false; }
        return true;
      });
      out.address = addr.map(a => { return a.replace(/\s+,/g, ',').replace(/,\s*$/, '').trim(); }).filter(Boolean).join('\n');
    }
    if (out.dpId && out.dpClientId && !out.boid) { const oo = parseDemat(out.dpId + ' ' + out.dpClientId); if (oo && oo.valid) out.boid = oo.boId; }
    delete out.dpFromLetterhead;
    out.notIds = Object.keys(not);
    return out;
  }
  // merge statement account details into a textMeta / sheetMeta result (fills only what is missing)
  function mergeAccount(m, a) {
    const notPan = {}; (a.notIds || []).forEach(x => { notPan[x] = 1; });
    if (m.pan && notPan[m.pan]) delete m.pan;
    Object.keys(a).forEach(k => { if (k === 'notIds' || k === 'ucc' || k === 'dpClientId' || k === 'dpId') return; if ((m[k] === undefined || m[k] === '') && a[k] !== undefined) m[k] = a[k]; });
    if (a.ucc && !m.clientId) m.clientId = a.ucc;
    if (!m.boid && a.dpId && a.dpClientId) m.boid = a.dpId + a.dpClientId;
    return m;
  }

  // Which person / sub-folder a statement belongs to. Strict: BO ID / demat no. first, then trading code at the same
  // broker, then PAN, then the exact holder name (or a saved alias / full name). A partial name ("Sharma") never matches.
  function matchAccount(st, meta, src) {
    meta = meta || {};st = st || {};
    const ps = st.persons || [];
    const ms = st.members || [];
    function pOf(id) { return ps.filter(p => { return p.id === id; })[0] || null; }
    function boOf(v) { const o = parseDemat(v); return o && o.valid ? o.boId : ''; }
    function folderBo(m) { return boOf(m.boid) || boOf((m.dpId || '') + ' ' + (m.dpClientId || '')); }
    const bo = boOf(meta.boid) || boOf((meta.dpId || '') + ' ' + (meta.dpClientId || ''));
    function bySrc(p) {
      if (!p || !src) return null;
      return ms.filter(m => { const fb = folderBo(m); return m.personId === p.id && sameSource(m.broker, src) && (!bo || !fb || fb === bo); })[0] || null;
    }
    if (bo) {
      const f = ms.filter(m => { return folderBo(m) === bo; })[0];
      if (f && pOf(f.personId)) return { person: pOf(f.personId), folder: f, by: 'boid', folderBy: 'boid' };
      const pd = ps.filter(p => { return ((p.profile || {}).demats || []).some(d => { return boOf(d.boId) === bo; }); })[0];
      if (pd) { const f2 = bySrc(pd); return { person: pd, folder: f2, by: 'boid', folderBy: f2 ? 'broker' : '' }; }
    }
    if (meta.clientId && src) {
      const u = ms.filter(m => { return m.clientId && normKey(m.clientId) === normKey(meta.clientId) && sameSource(m.broker, src) && (!bo || !folderBo(m) || folderBo(m) === bo); })[0];
      if (u && pOf(u.personId)) return { person: pOf(u.personId), folder: u, by: 'ucc', folderBy: 'ucc' };
    }
    let p = null;
    var by = '';
    if (meta.pan) { p = ps.filter(x => { return x.profile && String(x.profile.pan || '').toUpperCase() === String(meta.pan).toUpperCase(); })[0] || null; if (p) by = 'pan'; }
    if (!p && meta.holder) {
      const k = personKey(meta.holder);
      p = ps.filter(x => { return personKey(x.name) === k; })[0] ||
        ps.filter(x => { return (x.profile && x.profile.fullName && personKey(x.profile.fullName) === k) || (x.aliases || []).some(a => { return personKey(a) === k; }); })[0] || null;
      if (p) by = 'name';
    }
    if (!p) return { person: null, folder: null, by: '' };
    const fo = bySrc(p);
    return { person: p, folder: fo, by: by, folderBy: fo ? 'broker' : '' };
  }

  // Fields a statement can fill: on the person's profile and on the sub-folder (account).
  const ACCOUNT_FIELDS = [
    { t: 'person', k: 'fullName', label: 'Full name' },
    { t: 'person', k: 'address', label: 'Address', multi: true },
    { t: 'person', k: 'phone', label: 'Phone' },
    { t: 'person', k: 'email', label: 'Email' },
    { t: 'person', k: 'pan', label: 'PAN', mask: 'pan' },
    { t: 'person', k: 'demat', label: 'Demat account (profile list)', mask: 'id' },
    { t: 'folder', k: 'broker', label: 'Broker' },
    { t: 'folder', k: 'dpName', label: 'DP / depository participant' },
    { t: 'folder', k: 'boid', label: 'BO ID / demat no. (DP ID + Client ID)', mask: 'id' },
    { t: 'folder', k: 'clientId', label: 'Trading / UCC code' },
    { t: 'folder', k: 'holderType', label: 'Holder type' },
    { t: 'folder', k: 'secondHolder', label: 'Second holder' },
    { t: 'folder', k: 'thirdHolder', label: 'Third holder' },
    { t: 'folder', k: 'nominee', label: 'Nominee registered' },
    { t: 'folder', k: 'accountStatus', label: 'Account status' },
    { t: 'folder', k: 'branch', label: 'Branch' },
    { t: 'folder', k: 'stmtAsOn', label: 'Holdings as on' }
  ];
  function acctFromMeta(meta, k, src) {
    meta = meta || {};
    switch (k) {
      case 'fullName': return meta.holder ? titleWords(meta.holder) : '';
      case 'broker': return src || '';
      case 'boid': var o = parseDemat(meta.boid) || (meta.dpId && meta.dpClientId ? parseDemat(meta.dpId + ' ' + meta.dpClientId) : null); return o && o.valid ? o.boId : '';
      case 'demat': return acctFromMeta(meta, 'boid');
      case 'stmtAsOn': return meta.asOn || '';
      default: return meta[k] === undefined || meta[k] === null ? '' : String(meta[k]);
    }
  }
  function acctCurrent(f, p, m) {
    const pr = (p && p.profile) || {};
    if (f.t === 'person') {
      if (f.k === 'demat') return '';
      return pr[f.k] ? String(pr[f.k]) : '';
    }
    if (!m) return '';
    if (f.k === 'boid') { const o = parseDemat(m.boid) || parseDemat((m.dpId || '') + ' ' + (m.dpClientId || '')); return o && o.valid ? o.boId : (m.dpId ? m.dpId + (m.dpClientId || '') : ''); }
    return m[f.k] ? String(m[f.k]) : '';
  }
  function acctSame(k, a, b) {
    if (k === 'phone') { a = digitsOnly(a).slice(-10); b = digitsOnly(b).slice(-10); return a === b; }
    if (k === 'broker') return sameSource(a, b) || normKey(a) === normKey(b);
    if (k === 'stmtAsOn') {
      const da = parseDate(a);
      const db = parseDate(b);
      if (da && db) return isoDate(da) === isoDate(db);
    }
    return normKey(a) === normKey(b);
  }
  // rows: { t, k, label, value, cur, state: 'new' | 'fill' | 'same' | 'diff', on }
  // new = the person / folder is being created; fill = the field is empty now; diff = it differs (a suggestion, off by default)
  function accountPlan(meta, src, p, m) {
    const rows = [];
    ACCOUNT_FIELDS.forEach(f => {
      const v = acctFromMeta(meta, f.k, src); if (!v) return;
      const r = { t: f.t, k: f.k, label: f.label, value: v, cur: '', state: '', on: false, multi: !!f.multi, mask: f.mask || '' };
      const obj = f.t === 'person' ? p : m;
      if (f.k === 'demat') {
        if (!p) { r.state = 'new'; r.on = true; }
        else { const has = ((p.profile || {}).demats || []).some(d => { const o = parseDemat(d.boId); return o && o.valid && o.boId === v; }); r.state = has ? 'same' : 'fill'; r.on = !has; }
        rows.push(r); return;
      }
      if (!obj) { r.state = 'new'; r.on = true; rows.push(r); return; }
      r.cur = acctCurrent(f, p, m);
      if (!r.cur) { r.state = 'fill'; r.on = true; }
      else if (acctSame(f.k, r.cur, v)) r.state = 'same';
      else r.state = 'diff';
      rows.push(r);
    });
    return rows;
  }
  // Writes the ticked rows (returns the number of fields written). Rows not ticked never change anything.
  function applyAccountPlan(rows, p, m) {
    let n = 0;
    (rows || []).forEach(r => {
      if (!r.on || r.state === 'same') return;
      let v = String(r.value || '').trim(); if (!v) return;
      if (r.t === 'person') {
        if (!p) return; p.profile = p.profile || {};
        if (r.k === 'demat') {
          const o = parseDemat(v); if (!o || !o.valid) return;
          p.profile.demats = p.profile.demats || [];
          if (p.profile.demats.some(d => { const x = parseDemat(d.boId); return x && x.valid && x.boId === o.boId; })) return;
          p.profile.demats.push({ broker: (m && m.broker) || '', dp: o.depository, clientId: (m && m.clientId) || o.clientId, boId: o.boId }); n++; return;
        }
        if (r.k === 'pan') v = v.toUpperCase();
        p.profile[r.k] = v; n++; return;
      }
      if (!m) return;
      if (r.k === 'boid') {
        const d = dematFields(v, ''); if (!d.dpId) return;
        m.dpId = d.dpId; m.dpClientId = d.clientId; if (d.depository) m.depository = d.depository; if (d.valid) m.boid = d.boId; n++; return;
      }
      if (r.k === 'clientId') v = v.toUpperCase();
      m[r.k] = v; n++;
    });
    return n;
  }
  const MF_PLATFORMS = ['Angel One', 'Zerodha Coin', 'IFA Planet', 'Kotak Securities', 'ICICI Direct', 'Mehta Equities', 'Groww', 'Upstox', 'Kuvera', 'Paytm Money', 'HDFC Securities', 'MF Central', 'Direct · CAMS', 'Direct · KFintech', 'Direct (AMC)'];
  const PLATFORM_RULES = [[/zerodha|\bcoin\b|\bkite\b/i, 'Zerodha Coin'], [/angel/i, 'Angel One'], [/ifa\s*planet|ifaplanet/i, 'IFA Planet'], [/kotak/i, 'Kotak Securities'], [/icici/i, 'ICICI Direct'], [/mehta/i, 'Mehta Equities'],
    [/groww/i, 'Groww'], [/upstox/i, 'Upstox'], [/kuvera/i, 'Kuvera'], [/paytm/i, 'Paytm Money'], [/hdfc\s*sec/i, 'HDFC Securities'], [/mf\s*central|mfcentral/i, 'MF Central'], [/\bcams\b/i, 'Direct · CAMS'], [/kfin|karvy/i, 'Direct · KFintech'],
    [/^\s*(direct|amc)\b/i, 'Direct (AMC)'], [/cdsl/i, 'Demat · CDSL'], [/nsdl/i, 'Demat · NSDL']];
  function canonPlatform(s) {
    s = String(s || '').trim(); if (!s || /^(manual|other|bank\s*\/?\s*fd)$/i.test(s)) return '';
    for (let i = 0; i < PLATFORM_RULES.length; i++) if (PLATFORM_RULES[i][0].test(s)) return PLATFORM_RULES[i][1];
    return brokerCanon(s);
  }
  // Broker / distributor / platform of a fund holding: the user's choice (h.mfBroker), else the folder's broker, else the statement source
  function mfPlatform(h, m) {
    if (!h) return '';
    if (h.mfBroker) return canonPlatform(h.mfBroker) || String(h.mfBroker);
    const f = m && canonPlatform(m.broker); if (f) return f;
    return canonPlatform(h.source);
  }

  // ---------- state migration (v1 -> v2: persons, folder kind, holding source) ----------
  // Old backups / old localStorage have only {members, holdings, settings}. Each member becomes a
  // "folder" that belongs to a person; folders whose names differ only by broker words share a person.
  function migrate(st) {
    const s = st && typeof st === 'object' ? st : emptyState();
    if (!Array.isArray(s.members) || !s.members.length) s.members = emptyState().members.slice();
    if (!Array.isArray(s.holdings)) s.holdings = [];
    if (!Array.isArray(s.persons) || !s.persons.length) s.persons = seedPersons();
    s.settings = Object.assign(emptyState().settings, s.settings || {});
    // 6.35: an older state has no lang at all, which used to read as Hindi. Store the real choice instead, so the
    // Settings control shows what the app is actually doing.
    s.settings.lang = s.settings.lang === 'hi' ? 'hi' : 'en';
    const byId = {};
    const byKey = {};
    s.persons.forEach(p => { if (!p.id) p.id = `p_${uid()}`; p.profile = p.profile || {}; if (!p.entity) p.entity = entityGuess(p.name); byId[p.id] = p; byKey[normKey(p.name)] = p; });
    s.members.forEach(m => {
      if (!m.id) m.id = uid();
      if (!m.kind) m.kind = folderKindGuess(m.name);
      if (m.broker === undefined) m.broker = folderBrokerGuess(m.name);
      if (m.personId && byId[m.personId]) { delete m.unassigned; return; }
      // 2.19.4: a sub-folder whose main name was deleted with 'keep holdings, not under a name' stays without one
      if (m.unassigned) { m.personId = ''; return; }
      const base = personNameGuess(m.name) || m.name || 'Me';
      const k = normKey(base);
      let p = byKey[k];
      if (!p) {
        p = { id: `p_${uid()}`, name: base, entity: entityGuess(base), relation: m.relation === 'HUF' ? '' : (m.relation || ''), color: m.color, profile: {} };
        s.persons.push(p); byKey[k] = p; byId[p.id] = p;
      }
      m.personId = p.id;
    });
    s.members.forEach(m => { if (byId[m.personId]) delete byId[m.personId].suggested; });
    const mById = {};s.members.forEach(m => { mById[m.id] = m; });
    s.holdings.forEach(h => {
      if (!h.id) h.id = uid();
      if (h.source === undefined) {
        const m = mById[h.memberId];
        // older holdings: tag with the folder's broker when its name says which; otherwise untagged ('')
        h.source = m && m.broker && (h.type === 'stock' || h.type === 'mf') ? m.broker : (h.type === 'stock' || h.type === 'mf' ? '' : 'Manual');
      }
    });
    // v3 (2.7.0): global data style (heat / column); every folder remembers the holder name it came from
    // (fromName) so statements that still carry the old name land in the right sub-folder after a merge.
    if (s.settings.dataStyle !== 'heat' && s.settings.dataStyle !== 'column') s.settings.dataStyle = 'heat';
    s.members.forEach(m => { if (m.fromName === undefined) { const p = byId[m.personId]; m.fromName = p ? p.name : ''; } });
    s.persons.forEach(p => { if (!Array.isArray(p.aliases)) p.aliases = []; });
    // 2.19.4: duplicate groups the user chose to keep (signatures of sorted holding ids, see js/datacheck.js)
    if (!Array.isArray(s.dupOk)) s.dupOk = [];
    s.dupOk = s.dupOk.filter((x, i, a) => { return typeof x === 'string' && x && a.indexOf(x) === i; });
    // 2.19.5: open / closed folder groups in holdings lists (only open ones stored; missing = all collapsed)
    const ft = FT();s.settings.foldOpen = ft ? ft.clean(s.settings.foldOpen) : (s.settings.foldOpen && typeof s.settings.foldOpen === 'object' && !Array.isArray(s.settings.foldOpen) ? s.settings.foldOpen : {});
    migrateDemat(s); // 2.11.0
    // 2.14.6 (one-time): demat SGBs / bonds saved as stocks and Other > Gold holdings named like an SGB move to the new
    // SGB / Bonds classes. Nothing is deleted; the app keeps a safety copy and offers Undo (debtFrom on each holding).
    if (!s.settings.debt2146) {
      const mvd = reclassifyDebt(s);
      s.settings.debt2146 = { at: Date.now(), ids: mvd.map(x => { return x.id; }), moved: mvd, pending: mvd.length ? 1 : 0 };
    }
    s.version = STATE_VERSION;
    return s;
  }

  // ---------- 2.7: organise separate entries into main names + sub-folders ----------
  // "Meera Devi Sharma IFA Planet" -> main "Meera Devi Sharma". Only broker / bank / account words are stripped
  // from the END of a name, never HUF / entity words, so "Amit Sharma HUF Bank" -> "Amit Sharma HUF" (its own
  // entity, created if missing) and never "Amit Sharma". Returns proposals only; nothing is changed here.
  const ORG_SUFFIX = /\s+(bank|banks|ifa\s*planet|ifaplanet|mehta(\s*equities)?|kotak(\s*(securities|bank|neo))?|icici(\s*(direct|bank|securities))?|hdfc(\s*(bank|securities|sec))?|sbi(\s*(bank|securities|cap))?|axis(\s*(bank|direct))?|zerodha|angel(\s*one)?|angelone|groww|upstox|motilal(\s*oswal)?|sharekhan|iifl|nuvama|cams|kfintech|kfin|demat|mf|mutual\s*funds?|fds?|fixed\s*deposits?|account|a\/c|portfolio|stocks?|equity)\s*$/i;
  function orgBase(name) {
    let s = String(name || '').replace(/[-_|·:()\[\]\/,]+/g, ' ').replace(/\s+/g, ' ').trim();
    var prev;
    do { prev = s; s = s.replace(ORG_SUFFIX, '').trim(); } while (s !== prev && s);
    return s.split(' ').length >= 2 ? s : '';
  }
  function suggestOrganise(st, hasFolders) {
    const ps = (st.persons || []);
    const out = [];
    const byKey = {};ps.forEach(p => { byKey[normKey(p.name)] = p; });
    ps.forEach(p => {
      if (hasFolders && !hasFolders(p.id)) return;
      const base = orgBase(p.name);
      if (!base || normKey(base) === normKey(p.name)) return;
      const dst = byKey[normKey(base)];
      if (dst && dst.id === p.id) return;
      out.push({ srcId: p.id, srcName: p.name, dstId: dst ? dst.id : '', dstName: dst ? dst.name : base, entity: entityGuess(base), suffix: String(p.name).slice(base.length).trim() });
    });
    return out;
  }

  // ---------- snapshot sync (import replaces one source's holdings in one folder) ----------
  function normFolio(f) { return String(f || '').toUpperCase().replace(/\s+/g, ''); }
  function holdingKey(x) {
    const t = x.type === 'mf' ? 'mf' : 'stock';
    if (t === 'mf') { const fo = x.folio ? `|F${normFolio(x.folio)}` : ''; return (x.schemeCode ? `M|${String(x.schemeCode)}` : (x.msId ? `MS|${x.msId}` : (x.isin ? `MI|${x.isin}` : `MN|${normKey(x.name)}`))) + fo; }
    const sym = cleanSymbol(x.symbol || '');
    return sym ? `S|${sym}|${(x.position === 'short' ? 'S' : 'L')}` : (x.isin ? `SI|${x.isin}` : `SN|${normKey(x.name)}`);
  }
  // merge duplicate rows of the same instrument (statements often split lots)
  function mergeDrafts(drafts) {
    const map = {};
    const out = [];
    drafts.forEach(d => {
      const k = holdingKey(d);
      let e = map[k];
      if (!e) { e = map[k] = Object.assign({}, d); out.push(e); return; }
      const q1 = +e.qty || 0;
      const q2 = +d.qty || 0;
      const tot = q1 + q2;
      const c1 = (+e.avgPrice || 0) * q1;
      const c2 = (+d.avgPrice || 0) * q2;
      e.avgPrice = tot && (e.avgPrice || d.avgPrice) ? (c1 + c2) / tot : 0;
      e.invested = (+e.invested || 0) + (+d.invested || 0);
      e.qty = tot;
      if (d.realizedPnl !== null && d.realizedPnl !== undefined && isFinite(+d.realizedPnl)) e.realizedPnl = (+e.realizedPnl || 0) + +d.realizedPnl;
      if (d.statementUnrealisedPnl !== null && d.statementUnrealisedPnl !== undefined && isFinite(+d.statementUnrealisedPnl)) e.statementUnrealisedPnl = (+e.statementUnrealisedPnl || 0) + +d.statementUnrealisedPnl;
      if (!e.date && d.date) e.date = d.date;
      if (!e.isin && d.isin) e.isin = d.isin;
      if (!e.bseCode && d.bseCode) e.bseCode = d.bseCode;
      if (!e.name && d.name) e.name = d.name;
    });
    return out;
  }
  function near(a, b) { a = +a || 0; b = +b || 0; return Math.abs(a - b) <= Math.max(1e-6, Math.abs(b) * 1e-6); }
  /** Compare a statement (drafts) with the folder's current holdings from that source.
   * existing: holdings already filtered to the folder + source (+ untagged if chosen).
   * Only the instrument types present in the file are compared (an equity-only statement never removes MFs).
   * Returns {added:[draft], updated:[{h,d,changes}], unchanged:[{h,d}], removed:[h], types:{stock,mf}} */
  function snapshotDiff(existing, drafts) {
    const inc = mergeDrafts(drafts);
    const types = {};
    inc.forEach(d => { types[d.type === 'mf' ? 'mf' : 'stock'] = 1; });
    // 2.14.6: SGBs / bonds from a demat statement are compared with the statement's stock rows (same qty / symbol fields)
    const pool = existing.filter(h => { return types[h.type] || (types.stock && isDebt(h) && !!(h.symbol || h.isin || h.debtFrom)); });
    const byKey = {};
    const byIsin = {};
    const byName = {};
    const byMs = {};
    pool.forEach(h => {
      byKey[holdingKey(h)] = h; if (h.msId) byMs[h.msId] = h; if (h.isin) byIsin[(h.type === 'mf' ? 'M' : 'S') + h.isin] = h;
      const nk = normKey(h.name); if (nk) byName[(h.type === 'mf' ? 'M' : 'S') + nk] = h;
    });
    const used = {};
    const out = { added: [], updated: [], unchanged: [], removed: [], types: types };
    inc.forEach(d => {
      let h = byKey[holdingKey(d)];
      const tp = d.type === 'mf' ? 'M' : 'S';
      if ((!h || used[h.id]) && d.msId && byMs[d.msId]) h = byMs[d.msId];
      if ((!h || used[h.id]) && tp === 'M' && d.schemeCode) h = pool.filter(x => { return x.type === 'mf' && !used[x.id] && String(x.schemeCode) === String(d.schemeCode) && (!x.folio || !d.folio || normFolio(x.folio) === normFolio(d.folio)); })[0] || h;
      if ((!h || used[h.id]) && d.isin) h = byIsin[tp + d.isin];
      if ((!h || used[h.id]) && normKey(d.name)) h = byName[tp + normKey(d.name)];
      if (!h && tp === 'S' && d.symbol) h = pool.filter(x => { return (x.type === 'stock' || isDebt(x)) && !used[x.id] && cleanSymbol(x.symbol) === cleanSymbol(d.symbol); })[0];
      if (!h || used[h.id]) { out.added.push(d); return; }
      used[h.id] = 1;
      const changes = [];
      if (d.type === 'mf') {
        if (!near(h.units, d.qty)) changes.push({ f: 'Units', from: h.units, to: d.qty });
        const inv = +d.invested || (d.avgPrice ? d.avgPrice * d.qty : 0);
        if (inv && !near(h.invested, inv)) changes.push({ f: 'Invested', from: h.invested, to: inv });
        // 2.16.3: a scheme code in the file wins over an earlier name-search guess (wrong plan / option priced the fund wrong)
        if (d.schemeCode && String(h.schemeCode || '') !== String(d.schemeCode)) changes.push({ f: 'Scheme code', from: h.schemeCode || '', to: d.schemeCode });
      } else {
        if (!near(h.qty, d.qty)) changes.push({ f: 'Qty', from: h.qty, to: d.qty });
        if (+d.avgPrice > 0 && !near(h.avgPrice, d.avgPrice)) changes.push({ f: 'Avg', from: h.avgPrice, to: d.avgPrice });
      }
      if (d.date && h.buyDate !== d.date) changes.push({ f: 'Purchase date', from: h.buyDate, to: d.date });
      if (d.realizedPnl !== null && d.realizedPnl !== undefined && !near(h.realizedPnl, d.realizedPnl)) changes.push({ f: 'Realised P&L', from: h.realizedPnl, to: d.realizedPnl });
      if (d.statementUnrealisedPnl !== null && d.statementUnrealisedPnl !== undefined && !near(h.statementUnrealisedPnl, d.statementUnrealisedPnl)) changes.push({ f: 'Statement unrealised P&L', from: h.statementUnrealisedPnl, to: d.statementUnrealisedPnl });
      if (d.bseCode && h.bseCode !== d.bseCode) changes.push({ f: 'BSE code', from: h.bseCode, to: d.bseCode });
      (changes.length ? out.updated : out.unchanged).push(changes.length ? { h: h, d: d, changes: changes } : { h: h, d: d });
    });
    pool.forEach(h => { if (!used[h.id]) out.removed.push(h); });
    return out;
  }

  // ---------- NSE / BSE quote parsers ----------
  const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  function istMs(y, mo, d, hh, mi, ss) { return Date.UTC(y, mo, d, hh || 0, mi || 0, ss || 0) - 5.5 * 3600000; }
  // "28-Nov-2026 15:41:12" (NSE) or "27 Nov 26 | 16:00" (BSE), both IST
  function parseIstStamp(s) {
    const m = String(s || '').match(/(\d{1,2})[\s\-]([A-Za-z]{3})[A-Za-z]*[\s\-](\d{2,4})\D+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (!m || MON[m[2].toLowerCase()] === undefined) return NaN;
    let y = +m[3]; if (y < 100) y += 2000;
    return istMs(y, MON[m[2].toLowerCase()], +m[1], +m[4], +m[5], +(m[6] || 0));
  }
  function pnum(v) { const n = parseFloat(String(v === undefined || v === null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : NaN; }
  function parseNseQuote(json) {
    const j = typeof json === 'string' ? JSON.parse(json) : json;
    // new NSE site API: /api/NextApi/apiClient/GetQuoteApi?functionName=getSymbolData -> {equityResponse:[{metaData, tradeInfo, priceInfo, lastUpdateTime}]}
    if (j && Array.isArray(j.equityResponse)) {
      const e = j.equityResponse[0] || {};
      const md = e.metaData || {};
      const ti = e.tradeInfo || {};
      const pi = e.priceInfo || {};
      let lp = pnum(ti.lastPrice !== undefined ? ti.lastPrice : (e.orderBook && e.orderBook.lastPrice));
      if (!isFinite(lp) || lp <= 0) lp = pnum(md.closePrice);
      if (!isFinite(lp) || lp <= 0) throw new Error('No NSE price');
      const t2 = parseIstStamp(e.lastUpdateTime);
      return {
        symbol: md.symbol, name: md.companyName, isin: md.isinCode, price: lp, prevClose: pnum(md.previousClose), open: pnum(md.open !== undefined ? md.open : pi.open),
        dayHigh: pnum(md.dayHigh), dayLow: pnum(md.dayLow), high52: pnum(pi.yearHigh), low52: pnum(pi.yearLow),
        volume: pnum(ti.totalTradedVolume), time: isFinite(t2) ? t2 : Date.now(), src: 'nse'
      };
    }
    const p = j && j.priceInfo;
    if (!p || !isFinite(pnum(p.lastPrice))) throw new Error('No NSE price');
    const hl = p.intraDayHighLow || {};
    const w = p.weekHighLow || {};
    const t = parseIstStamp((j.metadata && j.metadata.lastUpdateTime) || (j.preOpenMarket && j.preOpenMarket.lastUpdateTime));
    return {
      symbol: j.info && j.info.symbol, name: j.info && j.info.companyName,
      price: pnum(p.lastPrice), prevClose: pnum(p.previousClose), dayHigh: pnum(hl.max), dayLow: pnum(hl.min), open: pnum(p.open),
      high52: pnum(w.max), low52: pnum(w.min), time: isFinite(t) ? t : Date.now(), src: 'nse'
    };
  }
  function parseBseHeader(json) {
    const s = typeof json === 'string' ? json : JSON.stringify(json);
    const j = JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
    const hd = j.Header || {};
    const cr = j.CurrRate || {};
    const ltp = pnum(cr.LTP || hd.LTP);
    if (!isFinite(ltp) || ltp <= 0) throw new Error('No BSE price');
    const t = parseIstStamp(hd.Ason);
    return {
      name: j.Cmpname && j.Cmpname.FullN, price: ltp, prevClose: pnum(hd.PrevClose), open: pnum(hd.Open),
      dayHigh: pnum(hd.High), dayLow: pnum(hd.Low), chg: pnum(cr.Chg), pct: pnum(cr.PcChg), asOn: hd.Ason || '',
      time: isFinite(t) ? t : Date.now(), src: 'bse'
    };
  }
  // BSE quote search (HTML-ish lines "SYMBOL  ISIN  CODE") -> 6-digit scrip code
  function parseBseSearch(text, symbol, isin) {
    const key = String(symbol || '').toUpperCase();
    let code = null;
    let first = null;
    String(text).replace(/<[^>]+>/g, '\n').split(/\n/).forEach(l => {
      const m = l.trim().match(/^(\S+)\s+(IN[EF]\w{9})\s+(\d{6})$/);
      if (!m) return;
      if (!first) first = m[3];
      if (!code && ((isin && m[2] === isin) || m[1].toUpperCase() === key)) code = m[3];
    });
    return code || (isin ? first : null);
  }
  // 2.15.0: the whole matching line: { symbol, isin, code } (same rules as parseBseSearch), or null
  function parseBseSearchFull(text, symbol, isin) {
    const key = String(symbol || '').toUpperCase();
    let hit = null;
    let first = null;
    String(text).replace(/<[^>]+>/g, '\n').split(/\n/).forEach(l => {
      const m = l.trim().match(/^(\S+)\s+(IN[EF]\w{9})\s+(\d{6})$/);
      if (!m) return;
      const o = { symbol: m[1].toUpperCase(), isin: m[2], code: m[3] };
      if (!first) first = o;
      if (!hit && ((isin && o.isin === isin) || o.symbol === key)) hit = o;
    });
    return hit || (isin ? first : null);
  }
  // 2.15.0: which stock holdings still need an ISIN and / or a BSE code
  function needsCodes(h) {
    if (!h || h.type !== 'stock') return false;
    const okIsin = /^IN[A-Z0-9]{10}$/.test(String(h.isin || '').toUpperCase());
    const okBse = /^\d{6}$/.test(String(h.bseCode || '').trim());
    return !okIsin || !okBse;
  }


  // ---------- readable stock names (ISIN / BSE scrip code -> company name) ----------
  // Some statements (Upstox, broker PDFs) give only an ISIN or a numeric scrip code. These are shown by company
  // name instead. Order: the name in the import file, names resolved on this device (cached in state.names),
  // then this small built-in list of common holdings.
  const KNOWN_NAMES = {
    'INE589A01014': 'NLC India', '513683': 'NLC India',
    'INE002A01018': 'Reliance Industries', '500325': 'Reliance Industries',
    'INE467B01029': 'Tata Consultancy Services', '532540': 'Tata Consultancy Services',
    'INE040A01034': 'HDFC Bank', '500180': 'HDFC Bank',
    'INE009A01021': 'Infosys', '500209': 'Infosys',
    'INE090A01021': 'ICICI Bank', '532174': 'ICICI Bank',
    'INE062A01020': 'State Bank of India', '500112': 'State Bank of India',
    'INE154A01025': 'ITC', '500875': 'ITC',
    'INE018A01030': 'Larsen & Toubro', '500510': 'Larsen & Toubro',
    'INE397D01024': 'Bharti Airtel', '532454': 'Bharti Airtel',
    'INE030A01027': 'Hindustan Unilever', '500696': 'Hindustan Unilever',
    'INE238A01034': 'Axis Bank', '532215': 'Axis Bank',
    'INE237A01028': 'Kotak Mahindra Bank', '500247': 'Kotak Mahindra Bank',
    'INE733E01010': 'NTPC', '532555': 'NTPC',
    'INE213A01029': 'Oil & Natural Gas Corporation', '500312': 'Oil & Natural Gas Corporation',
    'INE522F01014': 'Coal India', '533278': 'Coal India',
    'INE752E01010': 'Power Grid Corporation of India', '532898': 'Power Grid Corporation of India',
    'INE075A01022': 'Wipro', '507685': 'Wipro',
    'INE081A01020': 'Tata Steel', '500470': 'Tata Steel',
    'INE155A01022': 'Tata Motors', '500570': 'Tata Motors',
    'INE585B01010': 'Maruti Suzuki India', '532500': 'Maruti Suzuki India',
    'INE044A01036': 'Sun Pharmaceutical Industries', '524715': 'Sun Pharmaceutical Industries',
    'INE021A01026': 'Asian Paints', '500820': 'Asian Paints',
    'INE296A01024': 'Bajaj Finance', '500034': 'Bajaj Finance',
    'INE848E01016': 'NHPC', '533098': 'NHPC',
    'INE257A01026': 'Bharat Heavy Electricals', '500103': 'Bharat Heavy Electricals',
    'INE129A01019': 'GAIL (India)', '532155': 'GAIL (India)',
    'INE242A01010': 'Indian Oil Corporation', '530965': 'Indian Oil Corporation',
    'INE029A01011': 'Bharat Petroleum Corporation', '500547': 'Bharat Petroleum Corporation',
    'INE114A01011': 'Steel Authority of India', '500113': 'Steel Authority of India',
    'INE038A01020': 'Hindalco Industries', '500440': 'Hindalco Industries',
    'INE205A01025': 'Vedanta', '500295': 'Vedanta',
    'INE335Y01020': 'Indian Railway Catering & Tourism Corp', '542830': 'Indian Railway Catering & Tourism Corp',
    'INE053F01010': 'Indian Railway Finance Corporation', '543257': 'Indian Railway Finance Corporation',
    'INE263A01024': 'Bharat Electronics', '500049': 'Bharat Electronics',
    'INE066F01020': 'Hindustan Aeronautics', '541154': 'Hindustan Aeronautics',
    'INE239A01024': 'Nestle India', '500790': 'Nestle India'
  };
  let NAME_CACHE = {};
  function setNameMap(m) { NAME_CACHE = m || {}; }
  function isIsin(s) { return /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(String(s || '').trim().toUpperCase()); }
  // an ISIN, a bare number (BSE scrip / broker code) or nothing at all: not something to show as the stock's name
  function isCodeLike(s) {
    s = cleanSymbol(s);
    return !s || isIsin(s) || /^\d{3,8}$/.test(s);
  }
  function knownName(code) {
    const k = cleanSymbol(code);
    if (!k) return '';
    return NAME_CACHE[k] || KNOWN_NAMES[k] || '';
  }
  function tidyName(n) { return cleanSecName(n).replace(/\s+(LTD\.?|LIMITED)$/i, '').trim() || String(n || '').trim(); }
  // Full readable company name of a stock holding (never an ISIN when a name is known anywhere)
  function stockName(h) {
    if (!h) return '';
    if (h.name && !isCodeLike(h.name) && cleanSymbol(h.name) !== cleanSymbol(h.isin)) return String(h.name).trim();
    return knownName(h.isin) || knownName(h.symbol) || String(h.name || h.symbol || h.isin || '').trim();
  }
  // Short label for lists, tiles and heatmaps: the ticker when it is a readable ticker (NLCINDIA),
  // otherwise the company name (instead of INE589A01014 / 513683)
  function stockLabel(h) {
    if (!h) return '';
    const sym = cleanSymbol(h.symbol);
    if (sym && !isCodeLike(sym)) return sym;
    const n = stockName(h);
    return (n && !isCodeLike(n)) ? tidyName(n) : (sym || cleanSymbol(h.isin) || n);
  }
  // stock holdings whose name still has to be looked up (only an ISIN / code is known)
  function needsName(h) {
    return !!h && h.type === 'stock' && isCodeLike(stockLabel(h));
  }

  // ---------- market-cap buckets (SEBI / AMFI convention) ----------
  // Large = top 100 listed companies by full market cap, Mid = 101–250, Small = 251–500, Micro = everything after 500.
  // No market-cap feed is available to the app, so this is a built-in snapshot of well-known NSE symbols, based on the
  // AMFI half-yearly list (approx. H2 2025). Buckets change every six months: the user can override any stock
  // (state.capOverride[SYMBOL]); stocks not in the list show as 'Unclassified' until classified.
  const CAP_LARGE = 'RELIANCE HDFCBANK TCS BHARTIARTL ICICIBANK SBIN INFY BAJFINANCE HINDUNILVR ITC LICI LT HCLTECH KOTAKBANK SUNPHARMA MARUTI M&M AXISBANK ULTRACEMCO NTPC BAJAJFINSV HAL ONGC ADANIPORTS TITAN ADANIENT BEL POWERGRID DMART WIPRO JSWSTEEL TATAMOTORS TMPV TMCV BAJAJ-AUTO COALINDIA ETERNAL ZOMATO ASIANPAINT NESTLEIND ADANIPOWER TRENT IOC TATASTEEL SBILIFE JIOFIN HINDZINC GRASIM DLF EICHERMOT VEDL HDFCLIFE TECHM LTIM VBL DIVISLAB IRFC BAJAJHLDNG PIDILITIND ADANIGREEN HINDALCO AMBUJACEM LODHA BPCL BRITANNIA PFC TVSMOTOR CHOLAFIN GODREJCP TATAPOWER SIEMENS ENRIN ABB CIPLA BANKBARODA PNB GAIL SHRIRAMFIN HDFCAMC MAZDOCK TORNTPHARM RECLTD UNIONBANK INDHOTEL CGPOWER ADANIENSOL SOLARINDS DRREDDY APOLLOHOSP ICICIGI BOSCHLTD INDIGO MOTHERSON CANBK JINDALSTEL ZYDUSLIFE DABUR SHREECEM HAVELLS BAJAJHFL IOB POLYCAB NAUKRI HYUNDAI TATACONSUM SWIGGY INDUSTOWER ICICIPRULI BHEL MUTHOOTFIN UNITDSPR MCDOWELL-N HEROMOTOCO TATAMTRDVR LUPIN';
  const CAP_MID = 'AUROPHARMA PERSISTENT COFORGE DIXON BSE CUMMINSIND MAXHEALTH SUZLON PAYTM YESBANK IDFCFIRSTB AUBANK FEDERALBNK INDIANB BANKINDIA MAHABANK UCOBANK CENTRALBK MARICO COLPAL TIINDIA ASHOKLEY BHARATFORG MRF BALKRISIND APOLLOTYRE SRF PIIND UPL POLICYBZR NHPC IRCTC RVNL OIL HINDPETRO PETRONET IGL GODREJPROP OBEROIRLTY PRESTIGE PHOENIXLTD VOLTAS BLUESTARCO KEI SUPREMEIND ASTRAL APLAPOLLO JSWENERGY TORNTPOWER NMDC SAIL NATIONALUM HINDCOPPER LICHSGFIN MFSL ABCAPITAL LTF M&MFIN SUNDARMFIN POONAWALLA IREDA HUDCO SJVN COCHINSHIP BDL GMRAIRPORT GMRINFRA CONCOR OFSS MPHASIS LTTS TATAELXSI KPITTECH TATACOMM IDEA ALKEM MANKIND GLENMARK BIOCON IPCALAB LAURUSLABS ABBOTINDIA GLAXO FORTIS NYKAA PAGEIND JUBLFOOD UBL BERGEPAINT KALYANKJIL ESCORTS EXIDEIND SONACOMS UNOMINDA SCHAEFFLER TIMKEN SKFINDIA THERMAX ACC DALBHARAT JKCEMENT COROMANDEL DEEPAKNTR TATACHEM GUJGASLTD ATGL PATANJALI AWL CDSL MOTILALOFS NAM-INDIA 360ONE KAYNES WAAREEENER PREMIERENE NTPCGREEN HDBFS ITCHOTELS JSWINFRA LINDEINDIA GODREJIND TATAINVEST HONAUT 3MINDIA EMAMI PGHH GILLETTE POWERINDIA NLCINDIA APARINDS ENDURANCE CRISIL MCX DELHIVERY SBICARD PFIZER AJANTPHARM GLAND SYNGENE NATCOPHARM JBCHEPHARM TATATECH KPRMILL HAVELLS PERSISTENT ZFCVINDIA BHARTIHEXA LLOYDSME OLAELEC VMM ABREL INDUSINDBK BANDHANBNK COHANCE NUVAMA ANANDRATHI IKS GODFRYPHLP RADICO VISHAL FIRSTCRY ACMESOLAR IXIGO ABFRL ABLBL ICICIAMC MOTHERSUMI ASAHIINDIA';
  const CAP_SMALL = 'HFCL IRCON NBCC RAILTEL ANGELONE CAMS KFINTECH IEX BSOFT SONATSOFTW ZENSARTECH CYIENT TANLA ROUTE HAPPSTMNDS RBLBANK CUB KARURVYSYA J&KBANK UJJIVANSFB EQUITASBNK MANAPPURAM IIFL CREDITACC AAVAS CHAMBLFERT GNFC RCF NFL DEEPAKFERT BEML GRSE DATAPATTNS MTARTECH ASTRAMICRO ZENTEC TITAGARH JWL TEXRAIL RITES IRB NCC KEC KPIL ENGINERSIN MOIL GMDCLTD JBMA OLECTRA ARE&M AMARAJABAT CEATLTD JKTYRE TRIDENT WELSPUNLIV RAYMOND VGUARD CROMPTON AMBER BLUEDART CASTROLIND GRAPHITE HEG PCBL BIRLACORPN RAMCOCEM INDIACEM NUVOCO JKLAKSHMI CENTURYPLY GREENPANEL KAJARIACER CERA SUPRAJIT CRAFTSMAN SAMMAANCAP INDIAMART JUSTDIAL AFFLE NAZARA LATENTVIEW MASTEK INTELLECT NEWGEN BIRLASOFT ECLERX SAREGAMA PVRINOX ZEEL SUNTV NETWORK18 TV18BRDCST DEVYANI SAPPHIRE WESTLIFE BIKAJI METROBRAND CAMPUS VIPIND RELAXO BATAINDIA VSTIND GODFRY RENUKA BALRAMCHIN TRIVENI EIDPARRY CCL TATACOFFEE AVANTIFEED APLLTD ERIS GRANULES ALEMBICLTD CAPLIPOINT SUVENPHAR SANOFI ASTERDM NH RAINBOW KIMS MEDANTA METROPOLIS LALPATHLAB THYROCARE POLYMED VIJAYA FINEORG NAVINFLUOR CLEAN ATUL SUMICHEM BASF ALKYLAMINE AARTIIND VINATIORGA GALAXYSURF ROSSARI JUBLINGREA HSCL CHEMPLASTS EPL GPPL ADANIPOWER GESHIP SCI ALLCARGO MAHLIFE SOBHA BRIGADE SUNTECK KOLTEPATIL PURVA ANANTRAJ SIGNATURE ARVIND GOKEX PNBHOUSING CANFINHOME HOMEFIRST APTUS REPCOHOME IFCI TMB CSBBANK SOUTHBANK DCBBANK ESAFSFB SURYODAY UTKARSHBNK JMFINANCIL EDELWEISS ICRA CARERATING GICRE NIACL STARHEALTH MAXFIN CHOLAHLDNG KIRLOSENG KIRLOSBROS ELGIEQUIP AIAENG CARBORUNIV GRINDWELL TIMKEN ESABINDIA TRITURBINE PRAJIND ISGEC HBLENGINE GRAVITA HINDZINC JSL JINDALSAW WELCORP RATNAMANI SHYAMMETL APLAPOLLO MSUMI SUNDRMFAST GABRIEL LUMAXTECH MINDACORP SANSERA ZFCVINDIA SWANENERGY GSPL MGL INOXWIND INOXGREEN KPIGREEN BORORENEW STERLINWIL SJVN JPPOWER RPOWER RELINFRA RTNPOWER IEX PTC CESC';
  let CAP_MAP = null;
  function capMap() {
    if (CAP_MAP) return CAP_MAP;
    CAP_MAP = {};
    [['small', CAP_SMALL], ['mid', CAP_MID], ['large', CAP_LARGE]].forEach(x => { x[1].split(/\s+/).forEach(s => { if (s) CAP_MAP[s] = x[0]; }); }); // larger bucket wins on a duplicate
    return CAP_MAP;
  }
  const CAP_LABEL = { large: 'Large cap', mid: 'Mid cap', small: 'Small cap', micro: 'Micro cap', etf: 'ETF / index fund', none: 'Unclassified' };
  const CAP_ORDER = ['large', 'mid', 'small', 'micro', 'etf', 'none'];
  const CAP_COLOR = { large: '#3d6bff', mid: '#00b894', small: '#fdcb6e', micro: '#e17055', etf: '#a685ff', none: '#9aa1ad' };
  // h: a stock holding (or {symbol, name}); overrides: state.capOverride ({SYMBOL: 'large'|'mid'|'small'|'micro'|'etf'})
  function capOf(h, overrides) {
    const sym = cleanSymbol((h && (h.symbol || h.isin)) || '').toUpperCase();
    const o = overrides && (overrides[sym] || (h && h.isin && overrides[cleanSymbol(h.isin).toUpperCase()]));
    if (o && CAP_LABEL[o]) return o;
    if (/(BEES|ETF|IETF|NIFTY|SENSEX|LIQUID|GOLD1|SILVER1)$/.test(sym) || /\bETF\b/i.test((h && h.name) || '')) return 'etf';
    const m = capMap();
    if (m[sym]) return m[sym];
    // ISIN / BSE code: try the resolved company name against known symbols (e.g. NLC India -> NLCINDIA)
    const nm = String(stockName(h || {}) || '').toUpperCase().replace(/\b(LTD|LIMITED|INDIA LTD)\b\.?/g, '').replace(/[^A-Z0-9&]/g, '');
    if (nm && m[nm]) return m[nm];
    return 'none';
  }

  const Core = {
    num: num, fmtINR: fmtINR, fmtShort: fmtShort, fmtNum: fmtNum, fmtPct: fmtPct,
    parseDate: parseDate, isoDate: isoDate, addMonths: addMonths, fmtDate: fmtDate, isMarketOpen: isMarketOpen, isPollWindow: isPollWindow, lastPollEnd: lastPollEnd, istNow: istNow,
    yahooSymbol: yahooSymbol, fdValue: fdValue, fdSolveRate: fdSolveRate, fdMaturityDate: fdMaturityDate, fdAmountAt: fdAmountAt,
    stockMetrics: stockMetrics, mfMetrics: mfMetrics, dayMove: dayMove, quoteIsCurrent: quoteIsCurrent, navIsCurrent: navIsCurrent, prevWeekdayKey: prevWeekdayKey, isHoliday: isHoliday, setExtraHolidays: setExtraHolidays, lastSessionKey: lastSessionKey, navDayKey: navDayKey, otherMetrics: otherMetrics, holdingRow: holdingRow, summarize: summarize, hasNoPrice: hasNoPrice, tradeSplit: tradeSplit, fdInactive: fdInactive, fdRedeemed: fdRedeemed, DAY_PCT_MAX: DAY_PCT_MAX, MF_DAY_PCT_MAX: MF_DAY_PCT_MAX,
    sortRows: sortRows, filterRows: filterRows, CLASS_LABEL: CLASS_LABEL, assetClass: assetClass,
    parseYahooChart: parseYahooChart, parseYahooSearch: parseYahooSearch, parseMfLatest: parseMfLatest, parseMfNavOnOrBefore: parseMfNavOnOrBefore, mfSipDates: mfSipDates, applyMfSipSchedule: applyMfSipSchedule, parseAmfiNav: parseAmfiNav,
    parseRss: parseRss, newsUrl: newsUrl, parseYahooSpark: parseYahooSpark, parseNewsJson: parseNewsJson, groupNewsUrl: groupNewsUrl, matchNewsSymbol: matchNewsSymbol, newsShortName: newsShortName, newsQuery: newsQuery, decodeEntities: decodeEntities,
    detectDelimiter: detectDelimiter, parseCSV: parseCSV, unwrapQuotedLines: unwrapQuotedLines, decodeText: decodeText, sniffFormat: sniffFormat, readImportBytes: readImportBytes, bestSheet: bestSheet, mapHeader: mapHeader, findHeaderRow: findHeaderRow, autoMapping: autoMapping,
    tableToDrafts: tableToDrafts, tableAuto: tableAuto, parsePlainText: parsePlainText, pdfItemsToLines: pdfItemsToLines,
    cleanSymbol: cleanSymbol, cleanCoName: cleanCoName, guessType: guessType, FIELD_ALIASES: FIELD_ALIASES,
    isSgb: isSgb, isBond: isBond, isDebt: isDebt, debtRedeemed: debtRedeemed, holdingInactive: holdingInactive, soldOut: soldOut, avgCost: avgCost, buyMore: buyMore, sellUnits: sellUnits, fdCloseEarly: fdCloseEarly,
    normIsinSym: normIsinSym, isinWhyText: isinWhyText,
    fyOf: fyOf, fyLabel: fyLabel, realizedLedger: realizedLedger, realizedThisFy: realizedThisFy, fdMaturityValueOf: fdMaturityValueOf, fdDuplicateIn: fdDuplicateIn, fdDupUnknown: fdDupUnknown,
    fdMaturedUncredited: fdMaturedUncredited, fdPendingCredit: fdPendingCredit, fdMature: fdMature, debtRedeem: debtRedeem, debtCost: debtCost, coverOk: coverOk, coverShort: coverShort, debtKind: debtKind, sgbSeriesInfo: sgbSeriesInfo, sgbInterest: sgbInterest, sgbMaturityDate: sgbMaturityDate, bondCoupon: bondCoupon, sgbMetrics: sgbMetrics, bondMetrics: bondMetrics, toDebt: toDebt, undoDebt: undoDebt, reclassifyDebt: reclassifyDebt, hasDebt: hasDebt, couponText: couponText, SGB_RATE: SGB_RATE, SGB_NAME: SGB_NAME, BOND_FREQ: BOND_FREQ,
    uid: uid, viewClass: viewClass, metalClass: metalClass, emptyState: emptyState, validateBackup: validateBackup, migrate: migrate, STATE_VERSION: STATE_VERSION, suggestOrganise: suggestOrganise, orgBase: orgBase, brokerCanon: brokerCanon, sameSource: sameSource,
    detectSource: detectSource, brokerLabels: brokerLabels, setCustomBrokers: setCustomBrokers, brokerKind: brokerKind, sheetMeta: sheetMeta, textMeta: textMeta, parseHoldingReport: parseHoldingReport, parseClientHoldingReport: parseClientHoldingReport, pickByPrice: pickByPrice, looksLikeClientHoldingReport: looksLikeClientHoldingReport, parseDematStatement: parseDematStatement, looksLikeHoldingStatement: looksLikeHoldingStatement, isinCheck: isinCheck, cleanSecName: cleanSecName, personNameGuess: personNameGuess, folderKindGuess: folderKindGuess, folderBrokerGuess: folderBrokerGuess,
    ENTITIES: ENTITIES, entityGuess: entityGuess, personKey: personKey, holdingKey: holdingKey, mergeDrafts: mergeDrafts, snapshotDiff: snapshotDiff,
    parseNseQuote: parseNseQuote, parseBseHeader: parseBseHeader, parseBseSearch: parseBseSearch, listedInfo: listedInfo, listedByName: listedByName, localStockSearch: localStockSearch, parseBseSearchFull: parseBseSearchFull, needsCodes: needsCodes, parseIstStamp: parseIstStamp,
    isIsin: isIsin, setIsinMap: setIsinMap, isCodeLike: isCodeLike, knownName: knownName, stockName: stockName, stockLabel: stockLabel, needsName: needsName, setNameMap: setNameMap, KNOWN_NAMES: KNOWN_NAMES,
    capOf: capOf, CAP_LARGE_LIST: CAP_LARGE.split(/\s+/).filter(Boolean), CAP_LABEL: CAP_LABEL, CAP_ORDER: CAP_ORDER, CAP_COLOR: CAP_COLOR, setMfMap: setMfMap, normFolio: normFolio,
    parseDemat: parseDemat, dematFields: dematFields, fmtDemat: fmtDemat, dematFromText: dematFromText, dematMeta: dematMeta, migrateDemat: migrateDemat,
    accountDetails: accountDetails, matchAccount: matchAccount, accountPlan: accountPlan, applyAccountPlan: applyAccountPlan, ACCOUNT_FIELDS: ACCOUNT_FIELDS, titleWords: titleWords,
    MF_PLATFORMS: MF_PLATFORMS, canonPlatform: canonPlatform, mfPlatform: mfPlatform
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Core;
  else root.Core = Core;
}))(typeof window !== 'undefined' ? window : this);
