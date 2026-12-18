/* MarketPulse Pro 2.19.3 - Home hero: real Nifty 50 chart + gold ticker. Pure helpers, browser (window.HeroChart) and
 * Node (module.exports) compatible; no DOM here (js/app.js draws).
 *   parseSession(json)          Yahoo v8 chart (range=5d, interval=5m) -> the latest IST session only:
 *                               { points:[[ms, close]], day:'YYYY-MM-DD', price, prevClose, chg, pct, time, hi, lo }
 *                               Previous close = the last 5-min close of the session before (Yahoo's 1d chartPreviousClose
 *                               for indices can be two sessions old), then meta.fulldayChange, then the change %.
 *   chartPaths(s, w, h)         SVG path strings for the session line / area, x scaled to 09:15-15:30 IST
 *   fmtNum(n, dp)               Indian digit grouping ('25,648.50'), '—' when missing
 *   tickerItem(name, q, opts)   { name, price, chg, pct, dir, approx } display strings for one ticker entry ('—' when missing)
 *   statusLine(now, isOpen, H)  'Market open' / 'Market closed' / 'Market closed · Christmas'
 *   sessionLabel(s, isOpen)     'Live · 11:42 IST' / 'Last session · Wed 2 Dec'
 * All IST maths is done from UTC, so the device time zone does not matter. */
((root => {
  'use strict';
  const IST = 5.5 * 3600000;
  const OPEN_MIN = 9 * 60 + 15;
  const CLOSE_MIN = 15 * 60 + 30;
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function isNum(n) { return typeof n === 'number' && isFinite(n); }
  function istKey(ms) { return new Date(ms + IST).toISOString().slice(0, 10); }
  function istHm(ms) {
    const d = new Date(ms + IST);
    const p = n => { return (n < 10 ? '0' : '') + n; };
    return p(d.getUTCHours()) + ':' + p(d.getUTCMinutes());
  }
  function dayStart(key) { return Date.parse(key + 'T00:00:00Z') - IST; }

  function parseSession(json) {
    const j = typeof json === 'string' ? JSON.parse(json) : json;
    const r = j && j.chart && j.chart.result && j.chart.result[0];
    if (!r) throw new Error((j && j.chart && j.chart.error && j.chart.error.description) || 'No chart data');
    const m = r.meta || {};
    const ts = r.timestamp || [];
    const q = (r.indicators && r.indicators.quote && r.indicators.quote[0]) || {};
    const cl = q.close || [];
    const all = [];
    for (let i = 0; i < ts.length; i++) { const v = cl[i]; if (isNum(v) && v > 0 && isNum(ts[i])) all.push([ts[i] * 1000, v]); }
    if (!all.length) {
      if (!isNum(m.regularMarketPrice)) throw new Error('No chart data');
      all.push([(m.regularMarketTime || 0) * 1000 || Date.now(), m.regularMarketPrice]);
    }
    const day = istKey(all[all.length - 1][0]);
    const pts = all.filter(p => { return istKey(p[0]) === day; });
    const before = all.filter(p => { return istKey(p[0]) < day; });
    const mt = isNum(m.regularMarketTime) ? m.regularMarketTime * 1000 : NaN;
    const metaToday = isNum(mt) && istKey(mt) === day && isNum(m.regularMarketPrice) && m.regularMarketPrice > 0;
    const price = metaToday ? m.regularMarketPrice : pts[pts.length - 1][1];
    let prev = NaN;
    if (before.length) prev = before[before.length - 1][1];
    else if (metaToday && isNum(m.fulldayChange)) prev = price - m.fulldayChange;
    else if (metaToday && isNum(m.regularMarketChangePercent)) prev = price / (1 + m.regularMarketChangePercent / 100);
    else if (m.range === '1d' && isNum(m.chartPreviousClose)) prev = m.chartPreviousClose;
    if (!(prev > 0)) prev = NaN;
    if (metaToday && pts.length && pts[pts.length - 1][1] !== price) pts.push([Math.max(mt, pts[pts.length - 1][0]), price]);
    let hi = -Infinity;
    let lo = Infinity;
    pts.forEach(p => { if (p[1] > hi) hi = p[1]; if (p[1] < lo) lo = p[1]; });
    const chg = isNum(prev) ? price - prev : NaN;
    return {
      symbol: m.symbol || '', points: pts, day: day, price: price, prevClose: prev, chg: chg, pct: isNum(prev) ? chg / prev * 100 : NaN,
      time: metaToday ? mt : pts[pts.length - 1][0], hi: hi, lo: lo
    };
  }

  // x: share of the 09:15-15:30 session (a live session draws only up to now); y: the day's range plus the previous close
  function chartPaths(s, w, h, padTop, padBot) {
    if (!s || !s.points || s.points.length < 2) return null;
    padTop = padTop === undefined ? 8 : padTop;padBot = padBot === undefined ? 4 : padBot;
    const t0 = dayStart(s.day) + OPEN_MIN * 60000;
    const t1 = dayStart(s.day) + CLOSE_MIN * 60000;
    let lo = s.lo;
    let hi = s.hi;
    if (isNum(s.prevClose)) { lo = Math.min(lo, s.prevClose); hi = Math.max(hi, s.prevClose); }
    const span = hi - lo || Math.max(1, hi * 0.001);
    const X = t => { return Math.max(0, Math.min(1, (t - t0) / (t1 - t0))) * w; };
    const Y = v => { return padTop + (1 - (v - lo) / span) * (h - padTop - padBot); };
    // 7.105: a stretch the feed missed is a hole, not a flat price. Bars arrive every few minutes, so anything longer
    // than GAP_MS between two points is a gap: the line is broken there (a new M, so nothing is drawn across it) and the
    // x of the break is returned so the chart can mark it. Drawing straight across the hole is what made a missing hour
    // look like a frozen price.
    const GAP_MS = 20 * 60000;
    const gaps = [];
    let d = '';
    s.points.forEach((p, i) => {
      const broken = i > 0 && (p[0] - s.points[i - 1][0]) > GAP_MS;
      if (broken) gaps.push(+X(s.points[i - 1][0]).toFixed(1));
      d += (i === 0 || broken ? 'M' : 'L') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1);
    });
    const x0 = X(s.points[0][0]).toFixed(1);
    const xn = X(s.points[s.points.length - 1][0]).toFixed(1);
    return {
      line: d, area: d + 'L' + xn + ' ' + h + 'L' + x0 + ' ' + h + 'Z',
      prevY: isNum(s.prevClose) ? +Y(s.prevClose).toFixed(1) : NaN, lastX: +xn, lastY: +Y(s.points[s.points.length - 1][1]).toFixed(1),
      gaps: gaps, up: !(s.chg < 0)
    };
  }

  function fmtNum(n, dp) {
    if (!isNum(n)) return '—';
    dp = dp === undefined ? 2 : dp;
    const neg = n < 0;
    const s = Math.abs(n).toFixed(dp);
    const parts = s.split('.');
    let x = parts[0];
    if (x.length > 3) {
      const last = x.slice(-3);
      const rest = x.slice(0, -3);
      x = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last;
    }
    return (neg ? '-' : '') + x + (parts[1] ? `.${parts[1]}` : '');
  }
  function signed(n, dp) { return isNum(n) ? (n > 0 ? '+' : n < 0 ? '−' : '') + fmtNum(Math.abs(n), dp) : ''; }

  // q: { price, chg, pct, prev, approx } (any subset). opts.rupee prefixes ₹, opts.dp decimals
  function tickerItem(name, q, opts) {
    opts = opts || {}; q = q || {};
    const price = isNum(q.price) && q.price > 0 ? q.price : NaN;
    const chg = isNum(q.chg) ? q.chg : (isNum(price) && isNum(q.prev) && q.prev > 0 ? price - q.prev : NaN);
    const pct = isNum(q.pct) ? q.pct : (isNum(chg) && isNum(q.prev) && q.prev > 0 ? chg / q.prev * 100 : NaN);
    const dp = opts.dp === undefined ? 2 : opts.dp;
    return {
      name: name,
      price: isNum(price) ? (opts.rupee ? '₹' : '') + fmtNum(price, dp) + (q.approx ? ' ≈' : '') : '—',
      chg: isNum(price) ? signed(chg, dp) : '',
      pct: isNum(price) && isNum(pct) ? (pct > 0 ? '+' : pct < 0 ? '−' : '') + Math.abs(pct).toFixed(2) + '%' : '',
      dir: isNum(price) && isNum(chg) ? (chg > 0 ? 1 : chg < 0 ? -1 : 0) : 0,
      approx: !!q.approx
    };
  }

  function statusLine(now, open, H) {
    if (open) return 'Market open';
    const key = istKey(now === undefined ? Date.now() : +now);
    const hn = H && H.name ? H.name(key) : '';
    const dow = new Date(key + 'T00:00:00Z').getUTCDay();
    return `Market closed${(hn ? ` · ${hn}` : (dow === 0 || dow === 6 ? ' · weekend' : ''))}`;
  }
  function sessionLabel(s, open) {
    if (!s || !s.day) return '';
    const d = new Date(s.day + 'T00:00:00Z');
    if (open) return `Live · ${istHm(s.time)} IST`;
    return `Last session · ${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
  }

  const api = { parseSession: parseSession, chartPaths: chartPaths, fmtNum: fmtNum, signed: signed, tickerItem: tickerItem, statusLine: statusLine, sessionLabel: sessionLabel, istKey: istKey, istHm: istHm };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.HeroChart = api;
}))(typeof window !== 'undefined' ? window : this);

