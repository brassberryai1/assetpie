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
  const WARNS = [['dist', 'Distribution: shooting star on huge volume'], ['climax', 'Climax gap after a big rally'], ['break', 'Heavy-volume break below 20 EMA'], ['lowdel', 'Breakout on huge volume, delivery under 25%']];
  const avg = a => a.reduce((s, x) => s + x, 0) / (a.length || 1);
  function scan(b, bench) {
    const { o, h, l, c, v } = b, i = c.length - 1;
    if (i < 70) return null;
    const e20 = S._ema(c, 20), e50 = S._ema(c, 50), e200 = i >= 199 ? S._ema(c, 200) : [], r = S._rsi(c, 14);
    const pat = k => S.candleTest(b, k).map(p => p.k), P = pat(i), has = (...k) => k.some(x => P.includes(x));
    const hi = (a, n, end = i - 1) => Math.max(...a.slice(end - n + 1, end + 1)), lo = (a, n, end = i - 1) => Math.min(...a.slice(end - n + 1, end + 1));
    const va = avg(v.slice(i - 20, i)), vr = va ? v[i] / va : 0, green = c[i] > o[i];
    const strong = green && h[i] > l[i] && (c[i] - l[i]) / (h[i] - l[i]) >= 0.75;
    const up = c[i] > e50[i] && (!e200.length || c[i] > e200[i]);
    const hit = [], warn = [];
    const brk = c[i] > hi(h, 60) && has('bullmarubozu', 'bullengulf') && vr >= 2;
    if (brk && b.dp >= 45) hit.push('base');
    else if (brk && b.dp < 25) warn.push('lowdel'); // his own lower band: huge volume, almost nothing delivered
    const sup = lo(l, 20);
    if ([sup, e50[i]].some(s => l[i] < s && c[i] > s) && has('hammer', 'dragonfly', 'bullengulf') && c[i] > e50[i] * 0.97) hit.push('sweep');
    const redMax = Math.max(0, ...v.slice(i - 10, i).filter((x, k) => c[i - 10 + k] < o[i - 10 + k]));
    if (up && green && l[i] <= e20[i] * 1.01 && c[i] > e20[i] && redMax && v[i] > redMax) hit.push('pocket');
    const rng = n => (hi(h, n) - lo(l, n)) / c[i - 1];
    if (up && rng(10) < 0.12 && rng(10) < rng(30) * 0.6 && avg(v.slice(i - 10, i)) < avg(v.slice(i - 40, i - 10)) * 0.8 && green && c[i] > hi(h, 10) && vr >= 2) hit.push('vcp');
    for (let n = 1; n <= 3; n++) {
      const k = i - n - 1, mid = (h[k] + l[k]) / 2, vk = avg(v.slice(k - 20, k));
      if (c[k] / c[k - 1] >= 1.05 && v[k] >= 2 * vk && lo(l, n) >= mid && Math.max(...v.slice(k + 1, i)) < v[k] * 0.6 && c[i] > hi(h, n)) { hit.push('power'); break; }
    }
    const band = k => { const a = c.slice(k - 19, k + 1), m = avg(a), sd = Math.sqrt(avg(a.map(x => (x - m) ** 2))); return { top: m + 2 * sd, w: 4 * sd / m }; };
    const widths = []; for (let k = i - 60; k < i; k++) widths.push(band(k).w);
    if (widths[59] <= [...widths].sort((x, y) => x - y)[11] && strong && c[i] > band(i).top && vr >= 1.5) hit.push('bb');
    // the last week is only finished if it ended on a Friday; a half-built candle is not a weekly engulfing
    const w = S.weekly(b), j = Math.max(0, w.days[w.days.length - 1] === 4 ? w.c.length - 1 : w.c.length - 2);
    if (bench && bench.weeks && j >= 8 && S.candleTest(w, j).some(p => p.k === 'bullengulf')) {
      const key = Math.floor((w.t[j] + 19800000) / 864e5) - ((new Date(w.t[j] + 19800000).getUTCDay() + 6) % 7);
      const k = bench.weeks.indexOf(key);                                    // the same finished week, matched by its Monday
      if (k >= 8 && bench.chg8 !== null && bench.chg8 <= 2) {                // the index has to be falling or choppy
        const st8 = (w.c[j] / w.c[j - 8] - 1) * 100;
        if (st8 - bench.chg8 >= 5) hit.push('wkrs');                         // and the share has to be beating it
      }
    }
    const p = i - 1, prior = lo(l, 25, p - 5), at = l.lastIndexOf(prior, p - 5);
    if (l[p] < prior && r[p] > r[at] && pat(p).some(k => k === 'doji' || k === 'spinning' || k === 'dragonfly') && green && c[i] > h[p]) hit.push('rsidiv');
    if (up && h[i] < h[p] && l[i] > l[p] && l[i] <= e20[i] * 1.015) hit.push('inside');
    const rallied = c[i] > lo(l, 60) * 1.4;
    if (rallied && vr >= 2 && has('shootingstar', 'gravestone')) warn.push('dist');
    if (rallied && o[i] > h[p] * 1.02 && v[i] >= hi(v, 40) && c[i] < o[i]) warn.push('climax');
    if (c[p] >= e20[p] && c[i] < e20[i] && vr >= 1.5 && has('bearmarubozu')) warn.push('break');
    const score = hit.reduce((s, id) => s + COMBOS.find(x => x[0] === id)[1], 0) + (hit.length ? (up ? 2 : 0) + (vr >= 2 ? 1 : 0) + (b.dp >= 45 ? 1 : 0) : 0) - warn.length * 5;
    return { hit, warn, vr, up, score, stop: hit.includes('inside') ? l[p] : l[i], candles: P, above50: c[i] > e50[i] };
  }
  const api = { COMBOS, WARNS, scan };
  if (S) module.exports = api; else root.CandleScan = api;
}))(this);
