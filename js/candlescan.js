/* Candle combinations on daily bars {t,o,h,l,c,v} (+ delivery % dp). Pure: Node (tools/candle-scan.mjs) and browser (labels). */
((root => {
  'use strict';
  const S = typeof module === 'object' && module.exports ? require('./signals.js') : null;
  // id, weight (ranking), name, rule
  const COMBOS = [
    ['base', 5, 'Base breakout + volume + delivery', 'Marubozu / engulfing above the 60-day high, volume 2x, delivery 45%+ (NSE)'],
    ['sweep', 4, 'Undercut & rally (liquidity sweep)', 'Dips below 20-day support or 50 EMA, closes back above as hammer / engulfing'],
    ['pocket', 4, 'Pocket pivot at 20 EMA', 'Uptrend, bounce off 20 EMA, volume above every red day of the last 10'],
    ['vcp', 4, 'Tight range breakout (VCP)', 'Quiet, narrowing range with dry volume, then a green break on 2x volume'],
    ['power', 3, 'Power play / bull flag', '5%+ day on 2x volume, 1–3 quiet candles in its upper half, then breakout'],
    ['bb', 3, 'Bollinger squeeze breakout', 'Narrow bands, strong close above the upper band with volume'],
    ['wkrs', 3, 'Weekly engulfing + relative strength', 'Weekly bullish engulfing in the last finished week, while the Smallcap 250 is falling or choppy and the share is beating it by 5 points over 8 weeks'],
    ['rsidiv', 2, 'RSI divergence + doji + green', 'Lower low in price, higher low in RSI, doji, then a green close above it'],
    ['inside', 2, 'Inside bar at 20 EMA (watch)', 'Uptrend pullback; buy only above the mother candle high']
  ];
  // id, name, what it needs (the screen shows the rule under a "No", so a miss still says something)
  const WARNS = [
    ['dist', 'Distribution: shooting star on huge volume', 'Shooting star or gravestone doji on 2x volume after a 40% rally'],
    ['climax', 'Climax gap after a big rally', 'Gaps 2% above the previous high on the highest volume in 40 days, then closes red'],
    ['break', 'Heavy-volume break below 20 EMA', 'Closes below the 20 EMA on 1.5x volume with a bearish marubozu'],
    ['lowdel', 'Breakout on huge volume, delivery under 25%', 'Closes above the 60-day high on 2x volume, delivery under 25%']
  ];
  const avg = a => a.reduce((s, x) => s + x, 0) / (a.length || 1);
  // Every indicator below looks only backwards, so one pass per share answers every session we ask about.
  // That is what lets the scan report a share's flags for the last ten sessions as well as today.
  function prep(b) {
    if (b.__pr) return b.__pr;
    const n = b.c.length, w = S.weekly(b), wl = [];
    for (let k = 0; k < n; k++) {
      const t = b.t[k] || 0, dow = (new Date(t + 19800000).getUTCDay() + 6) % 7, wk = Math.floor((t + 19800000) / 864e5) - dow;
      if (!wl.length || wl[wl.length - 1].wk !== wk) wl.push({ wk, last: k }); else wl[wl.length - 1].last = k;
    }
    return (b.__pr = { e20: S._ema(b.c, 20), e50: S._ema(b.c, 50), e200: n >= 199 ? S._ema(b.c, 200) : [], r: S._rsi(b.c, 14), w, wl });
  }
  // ix = the session to judge (default: the last bar). Returns null before there is enough history.
  function scanAt(b, bench, ix) {
    const { o, h, l, c, v } = b, i = ix === undefined ? c.length - 1 : ix;
    if (i < 70) return null;
    const P0 = prep(b), e20 = P0.e20, e50 = P0.e50, e200 = i >= 199 ? P0.e200 : [], r = P0.r, W = P0.w;
    // that session's delivery % (NaN on BSE, which publishes none)
    const dp = b.dpv && b.dpv[i] === b.dpv[i] ? b.dpv[i] : b.dp;
    const pat = k => S.candleTest(b, k).map(p => p.k), P = pat(i), has = (...k) => k.some(x => P.includes(x));
    const hi = (a, n, end = i - 1) => Math.max(...a.slice(end - n + 1, end + 1)), lo = (a, n, end = i - 1) => Math.min(...a.slice(end - n + 1, end + 1));
    const va = avg(v.slice(i - 20, i)), vr = va ? v[i] / va : 0, green = c[i] > o[i];
    const strong = green && h[i] > l[i] && (c[i] - l[i]) / (h[i] - l[i]) >= 0.75;
    const up = c[i] > e50[i] && (!e200.length || c[i] > e200[i]);
    const hit = [], warn = [], why = {};
    const rs = x => '₹' + x.toFixed(2);
    const brk = c[i] > hi(h, 60) && has('bullmarubozu', 'bullengulf') && vr >= 2;
    if (brk && dp >= 45) { hit.push('base'); why.base = 'close ' + rs(c[i]) + ' above the 60-day high ' + rs(hi(h, 60)) + ' on ' + vr.toFixed(1) + 'x volume, delivery ' + dp.toFixed(1) + '%'; }
    else if (brk && dp < 25) { warn.push('lowdel'); why.lowdel = 'close ' + rs(c[i]) + ' above the 60-day high ' + rs(hi(h, 60)) + ' on ' + vr.toFixed(1) + 'x volume, but delivery only ' + dp.toFixed(2) + '%'; } // his own lower band: huge volume, almost nothing delivered
    const sup = lo(l, 20), sHit = [sup, e50[i]].find(s => l[i] < s && c[i] > s);
    if (sHit && has('hammer', 'dragonfly', 'bullengulf') && c[i] > e50[i] * 0.97) { hit.push('sweep'); why.sweep = 'dipped to ' + rs(l[i]) + ', under the ' + (sHit === sup ? '20-day low ' : '50 EMA ') + rs(sHit) + ', and closed back above it at ' + rs(c[i]); }
    const redMax = Math.max(0, ...v.slice(i - 10, i).filter((x, k) => c[i - 10 + k] < o[i - 10 + k]));
    if (up && green && l[i] <= e20[i] * 1.01 && c[i] > e20[i] && redMax && v[i] > redMax) { hit.push('pocket'); why.pocket = 'bounce off the 20 EMA ' + rs(e20[i]) + ' on ' + vr.toFixed(1) + 'x volume, ' + (v[i] / redMax).toFixed(1) + 'x the biggest red day of the last 10'; }
    const rng = n => (hi(h, n) - lo(l, n)) / c[i - 1];
    if (up && rng(10) < 0.12 && rng(10) < rng(30) * 0.6 && avg(v.slice(i - 10, i)) < avg(v.slice(i - 40, i - 10)) * 0.8 && green && c[i] > hi(h, 10) && vr >= 2) { hit.push('vcp'); why.vcp = '10-day range ' + (rng(10) * 100).toFixed(1) + '% against ' + (rng(30) * 100).toFixed(1) + '% over 30 days, dry volume, breakout above ' + rs(hi(h, 10)) + ' on ' + vr.toFixed(1) + 'x'; }
    for (let n = 1; n <= 3; n++) {
      const k = i - n - 1, mid = (h[k] + l[k]) / 2, vk = avg(v.slice(k - 20, k));
      if (c[k] / c[k - 1] >= 1.05 && v[k] >= 2 * vk && lo(l, n) >= mid && Math.max(...v.slice(k + 1, i)) < v[k] * 0.6 && c[i] > hi(h, n)) { hit.push('power'); why.power = 'a ' + ((c[k] / c[k - 1] - 1) * 100).toFixed(1) + '% day on ' + (v[k] / vk).toFixed(1) + 'x volume ' + n + ' session' + (n > 1 ? 's' : '') + ' back, held its upper half, breakout above ' + rs(hi(h, n)); break; }
    }
    const band = k => { const a = c.slice(k - 19, k + 1), m = avg(a), sd = Math.sqrt(avg(a.map(x => (x - m) ** 2))); return { top: m + 2 * sd, w: 4 * sd / m }; };
    const widths = []; for (let k = i - 60; k < i; k++) widths.push(band(k).w);
    if (widths[59] <= [...widths].sort((x, y) => x - y)[11] && strong && c[i] > band(i).top && vr >= 1.5) { hit.push('bb'); why.bb = 'band width in the tightest fifth of 60 days, close ' + rs(c[i]) + ' above the upper band ' + rs(band(i).top) + ' on ' + vr.toFixed(1) + 'x volume'; }
    // the last week is only finished if it ended on a Friday; a half-built candle is not a weekly engulfing
    let jl = -1; for (let k = 0; k < P0.wl.length; k++) if (P0.wl[k].last <= i) jl = k;
    const j = Math.max(0, jl >= 0 && W.days[jl] === 4 ? jl : jl - 1);
    if (bench && bench.weeks && j >= 8 && S.candleTest(W, j).some(p => p.k === 'bullengulf')) {
      const key = Math.floor((W.t[j] + 19800000) / 864e5) - ((new Date(W.t[j] + 19800000).getUTCDay() + 6) % 7);
      const k = bench.weeks.indexOf(key);                                    // the same finished week, matched by its Monday
      if (k >= 8 && bench.chg8 !== null && bench.chg8 <= 2) {                // the index has to be falling or choppy
        const st8 = (W.c[j] / W.c[j - 8] - 1) * 100;
        if (st8 - bench.chg8 >= 5) { hit.push('wkrs'); why.wkrs = 'weekly bullish engulfing in the week of ' + new Date(W.t[j] + 19800000).toISOString().slice(0, 10) + ', the share ' + st8.toFixed(1) + '% against the index ' + bench.chg8 + '% over 8 weeks'; } // and the share has to be beating it
      }
    }
    const p = i - 1, prior = lo(l, 25, p - 5), at = l.lastIndexOf(prior, p - 5);
    if (l[p] < prior && r[p] > r[at] && pat(p).some(k => k === 'doji' || k === 'spinning' || k === 'dragonfly') && green && c[i] > h[p]) { hit.push('rsidiv'); why.rsidiv = 'price made a lower low ' + rs(l[p]) + ' while RSI made a higher low ' + r[p].toFixed(0) + ' against ' + r[at].toFixed(0) + ', then a green close above ' + rs(h[p]); }
    if (up && h[i] < h[p] && l[i] > l[p] && l[i] <= e20[i] * 1.015) { hit.push('inside'); why.inside = 'inside bar of ' + rs(l[p]) + '–' + rs(h[p]) + ' at the 20 EMA ' + rs(e20[i]) + '; buy only above ' + rs(h[p]); }
    const rallied = c[i] > lo(l, 60) * 1.4;
    if (rallied && vr >= 2 && has('shootingstar', 'gravestone')) { warn.push('dist'); why.dist = 'shooting star after a 40%+ rally on ' + vr.toFixed(1) + 'x volume'; }
    if (rallied && o[i] > h[p] * 1.02 && v[i] >= hi(v, 40) && c[i] < o[i]) { warn.push('climax'); why.climax = 'gapped ' + ((o[i] / h[p] - 1) * 100).toFixed(1) + '% above the previous high on the highest volume in 40 days, then closed red'; }
    if (c[p] >= e20[p] && c[i] < e20[i] && vr >= 1.5 && has('bearmarubozu')) { warn.push('break'); why.break = 'closed below the 20 EMA ' + rs(e20[i]) + ' on ' + vr.toFixed(1) + 'x volume with a bearish marubozu'; }
    const score = hit.reduce((s, id) => s + COMBOS.find(x => x[0] === id)[1], 0) + (hit.length ? (up ? 2 : 0) + (vr >= 2 ? 1 : 0) + (dp >= 45 ? 1 : 0) : 0) - warn.length * 5;
    return { hit, warn, why, vr, up, score, stop: hit.includes('inside') ? l[p] : l[i], candles: P, above50: c[i] > e50[i] };
  }
  const scan = (b, bench) => scanAt(b, bench, b.c.length - 1);
  const api = { COMBOS, WARNS, scan, scanAt };
  if (S) module.exports = api; else root.CandleScan = api;
}))(this);
