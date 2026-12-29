/* MarketPulse Pro · Signals: chart patterns, one-day strategies, Suggestions (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js).
 * Needs js/barstore.js and js/signals.js. */
'use strict';
// ---------------- 2.19.0: FII / DII activity, one-day strategies, chart patterns ----------------
function sigUniverse() { return (S.settings && S.settings.sigUniverse) || 'held'; }
function heldStockSet(scoped) {
  const set = {};
  S.holdings.forEach(h => { if (h.type === 'stock' && h.symbol && h.position !== 'short' && h.status !== 'unlisted' && h.status !== 'delisted' && (!scoped || inScope(h.memberId))) set[C.yahooSymbol(h.symbol, h.exchange)] = h; });
  return set;
}
function majorSyms() { return (C.CAP_LARGE_LIST || []).slice(0, 100).map(s => { return C.yahooSymbol(s, 'NSE'); }); }
var SIG = { gen: 0, job: null, done: 0, total: 0, err: '', tried: {}, local: 0, net: 0, t0: 0, ms: 0, last: null };
function sigFresh(e) {
  if (!e || !e.ts) return false;
  if (istDayKey(e.ts) !== istDayKey()) return false;
  const ist = new Date(Date.now() + 19800000);
  const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const today = ist.toISOString().slice(0, 10);
  const age = Date.now() - e.ts;
  if (!isTradingDay(today)) return true;
  if (mins >= 555 && mins < 930) return age < 30 * 60000;                 // live candle: rescan every 30 min
  const ets = new Date(e.ts + 19800000);
  const emins = ets.getUTCHours() * 60 + ets.getUTCMinutes();
  if (mins >= 935 && emins < 935) return false;                          // first look after the close: pick up the formed candle
  if (mins >= 930 && e.day && e.day < today) return age < 20 * 60000;    // today's candle still missing: retry every 20 min
  return true;
}
// 2.20.0: scan only the selected universe (Nifty 100 no longer waits on every held stock); daily candles kept per stock
// per IST day in IndexedDB (js/barstore.js) so a rescan the same day reads the device; 4 spark batches in flight
// (the relay lane still caps them at its own rate); results paint as each batch lands.
function sigWant() {
  const uni = sigUniverse();
  const want = uni === 'major' ? [] : Object.keys(heldStockSet(true));
  if (uni !== 'held') majorSyms().forEach(y => { if (want.indexOf(y) < 0) want.push(y); });
  return want;
}
function sigCompute(y, bb) {
  if (!bb || bb.c.length < 60) { CACHE.sig[y] = { ts: Date.now(), s: [], p: [], n: bb ? bb.c.length : 0 }; return; }
  const k = bb.c.length - 1;
  const lc = Signals.lastCandle(bb);
  const ad = Signals.advice(bb);
  CACHE.sig[y] = { ts: Date.now(), day: lc.day, real: lc.real, cnd: [lc.o, lc.h, lc.l, lc.c], at: bb.t[k], c: bb.c[k], chg: (bb.c[k] / bb.c[k - 1] - 1) * 100, s: Signals.strategies(bb), p: Signals.patterns(bb), n: bb.c.length,
    a: ad ? { v: ad.verdict, w: ad.why, d50: ad.d50, d200: ad.d200, pos: ad.pos52 } : null };
}
var sigPaintT = 0;
function sigPaint(now) {
  if (tab !== 'signals' && tab !== 'scans' && tab !== 'breadth') return; // 6.10: Scans and Breadth repaint as the scan lands
  if (now) { clearTimeout(sigPaintT); sigPaintT = 0; render(true); return; }
  if (!sigPaintT) sigPaintT = setTimeout(() => { sigPaintT = 0; if (tab === 'signals' || tab === 'scans' || tab === 'breadth') render(true); }, 350);
}
function sigCacheOpts(y, rec, force, now, cs, today, live, needAfter) {
  const q = CACHE.quotes[y];
  const logged = CACHE.candles && CACHE.candles[y] && CACHE.candles[y][today];
  return { fetchedDay: rec && rec.d, today: today, session: cs.session, live: live, force: force, age: rec ? now - rec.ts : Infinity, fetchedTs: rec ? rec.ts : 0, quoteTs: logged && q && q.ts ? q.ts : 0, needAfter: needAfter };
}
function ensureSignals(force, bg, list) {
  if (SIG.job) return SIG.job;
  CACHE.sig = CACHE.sig || {};
  const want = list || sigWant();
  const now = Date.now();
  // 2.19.1: never retry a symbol on its own within 3 min (a failed fetch used to re-render and re-fetch in a loop)
  const syms = want.filter(y => { return force || (!sigFresh(CACHE.sig[y]) && !(now - (SIG.tried[y] || 0) < 3 * 60000)); });
  if (!syms.length) return Promise.resolve();
  SIG.done = 0;SIG.total = syms.length;SIG.err = '';SIG.local = 0;SIG.net = 0;SIG.t0 = now;SIG.ms = 0;
  const today = istDayKey(now);
  const ist = new Date(now + 19800000);
  const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const cs = candleState('');
  const trading = isTradingDay(today);
  const live = trading && mins >= 555 && mins < 930;
  const needAfter = trading && mins >= 935 ? Date.parse(today + 'T10:05:00Z') : 0; // 3:35 pm IST: the formed candle
  SIG.job = (window.BarStore ? BarStore.all() : Promise.resolve({})).then(store => {
    const net = [];
    syms.forEach(y => {
      const rec = store[y];
      const bb = rec && rec.b ? Signals.mergeCandles(Signals.cloneBars(rec.b), (CACHE.candles || {})[y]) : null;
      if (bb && Signals.cacheUsable(bb, sigCacheOpts(y, rec, !!force, now, cs, today, live, needAfter))) { sigCompute(y, bb); SIG.done++; SIG.local++; }
      else net.push(y);
    });
    net.forEach(y => { SIG.tried[y] = now; });
    if (SIG.done) sigPaint(true);
    const batches = []; for (let i = 0; i < net.length; i += 20) batches.push(net.slice(i, i + 20));
    const gen = SIG.gen;
    return pool(batches, 4, b => {
      if (gen !== SIG.gen) { SIG.done += b.length; b.forEach(y => { delete SIG.tried[y]; }); return null; } // universe changed: drop the rest of this scan
      return yahoo(`/v7/finance/spark?symbols=${b.map(encodeURIComponent).join(',')}&range=1y&interval=1d`, !bg).then(t => {
        const B = Signals.bars(t);
        const ts = Date.now();
        b.forEach(y => {
          if (B[y] && window.BarStore) BarStore.put(y, { d: today, ts: ts, b: B[y] });
          sigCompute(y, B[y] ? Signals.mergeCandles(Signals.cloneBars(B[y]), (CACHE.candles || {})[y]) : null);
        });
        SIG.net += b.length;
      }, e => { SIG.err = (e && e.message) || 'Yahoo unavailable'; }).then(() => { SIG.done += b.length; sigPaint(); });
    });
  }).then(() => { SIG.ms = Date.now() - SIG.t0; SIG.last = { n: SIG.total, local: SIG.local, ms: SIG.ms }; SIG.job = null; saveCache(); sigPaint(true); sigTrackRecord(true).then(() => { if (tab === 'signals') sigPaint(); }); if (window.checkPatternAlerts) checkPatternAlerts(); if (window.BarStore && !ensureSignals._pruned) { ensureSignals._pruned = 1; BarStore.prune(10); } },
    () => { SIG.job = null; });
  return SIG.job;
}
function sigRows(t, pick) {
  const held = heldStockSet(true);
  const uni = sigUniverse();
  const list = [];
  const sess = candleState('').session;
  const keys = uni === 'major' ? majorSyms() : Object.keys(held);
  if (uni === 'both') majorSyms().forEach(y => { if (keys.indexOf(y) < 0) keys.push(y); });
  keys.forEach(y => {
    const e = (CACHE.sig || {})[y]; if (!e) return;
    const h = held[y];
    (pick(e) || []).forEach(hit => {
      list.push({ ys: y, hit: hit, held: !!h, adv: e.a || null, session: sess, stale: !!(e.day && e.day < sess), day: e.day || '', cnd: e.real ? e.cnd : null, label: h ? C.stockLabel(h) : y.replace(/\.(NS|BO)$/, ''), price: e.c, chg: e.chg, at: e.at });
    });
  });
  return list;
}
function sigHead(kind) {
  const uni = sigUniverse();
  const held = Object.keys(heldStockSet(true)).length;
  const any = Object.keys(CACHE.sig || {}).map(k => { return CACHE.sig[k]; }).filter(e => { return e && e.at; });
  const at = any.reduce((m, e) => { return Math.max(m, e.at || 0); }, 0);
  let x = `<div class="card wide sig-top"><div class="row between wrap gap"><div class="chips sig-uni">${[['held', `My stocks · ${held}`], ['major', 'Major stocks · Nifty 100'], ['both', 'Both']].map(u => { return `<button type="button" class="chip${(uni === u[0] ? ' on' : '')}" data-siguni="${u[0]}">${esc(u[1])}</button>`; }).join('')}</div><div class="row gap"><button type="button" class="btn sm ghost" id="sigSuggest">💡 Suggestions</button><button type="button" class="btn sm ghost" id="sigReload">⟳ Rescan</button></div></div>`;
  if (SIG.job) x += `<div class="pstat">🔎 Scanning daily charts <span>${SIG.done} / ${SIG.total}${(SIG.local ? ` · ${SIG.local} from this device` : '')}</span><div class="prog"><i style="width:${(SIG.total ? SIG.done / SIG.total * 100 : 0).toFixed(0)}%"></i></div></div>`;
  else if (SIG.err) x += `<p class="hint warn-t">Some charts did not load (${esc(SIG.err)}). Tap Rescan to try again.</p>`;
  else if (SIG.last) x += `<p class="hint" style="margin:6px 0 0">Last scan: ${SIG.last.n} stock${(SIG.last.n === 1 ? '' : 's')} in ${(SIG.last.ms / 1000).toFixed(1)} s${(SIG.last.local ? ` (${SIG.last.local} from today\'s saved candles)` : '')}.</p>`;
  const days = any.map(e => { return e.day || (e.at ? istDayKey(e.at) : ''); }).filter(Boolean).sort();
  const cs = candleState(days[days.length - 1]);
  const realN = any.filter(e => { return e.real; }).length;
  x += `<p class="cndl ${cs.kind}">${esc(cs.text)}${(any.length ? ` <small>${realN} of ${any.length} with a true open-high-low candle; the rest close-only.</small>` : '')}</p>`;
  x += `<p class="hint" style="margin:6px 0 0">${(kind === 'strategy' ? 'Setups for the next trading session.' : kind === 'scans' ? 'Price, technical and volume scans with counts, from the daily charts of the stocks in the list above.' : kind === 'breadth' ? 'How many stocks in the list above rose or fell, and how many sit above their averages.' : 'Patterns from swing highs / lows over the last ~6 months; candlestick patterns on the latest true candle.')} Rule-based screens on Yahoo daily data, not investment advice. The Lean column combines the signal with the trend check (Buy / Accumulate / Hold / Reduce / Sell) and shows its reason; it is a rule of thumb, not investment advice.</p></div>`;
  return x;
}
var sigBias = 'bull', patOpen = {};
// 4.27: a rule-based lean (Buy / Accumulate / Hold / Reduce / Sell / Avoid / Watch) on every signal row,
// from the signal's bias, whether you hold the stock and the trend check (Signals.advice). A rule of thumb, not investment advice.
var SIG_LEAN = { buy: ['Buy', 'pos'], add: ['Accumulate', 'pos'], hold: ['Hold', ''], reduce: ['Reduce', 'warn'], sell: ['Sell', 'neg'], avoid: ['Avoid', 'neg'], watch: ['Watch', 'warn'] };
var SIG_LEAN_ORD = { buy: 0, add: 1, hold: 2, watch: 3, reduce: 4, avoid: 5, sell: 6 };
var SIG_TREND_OK = { Hold: 1, Watch: 1, Review: 1 };
// 4.29: a directional lean needs fresh data. No candle for the latest session, or no trend verdict, falls back to Watch.
function sigLean(hit, held, a, stale, day) {
  const b = hit && hit.bias, v = a && a.v;
  if ((b === 'bull' || b === 'bear') && (stale || !SIG_TREND_OK[v])) {
    return { k: 'watch', why: stale ? ('data is old' + (day ? ' (last candle ' + day + ')' : '') + ': wait for a fresh candle before acting') : 'trend check unavailable: wait for it before acting', fallback: true };
  }
  if (b === 'bull') {
    if (held) {
      if (v === 'Review') return { k: 'hold', why: 'bullish signal, but the trend is weak: adding now fights the trend' };
      return { k: 'add', why: 'bullish signal on a stock you hold' + (v === 'Hold' ? ' in an uptrend' : '') };
    }
    if (v === 'Review') return { k: 'watch', why: 'bullish signal, but the trend is weak: wait for strength first' };
    return { k: 'buy', why: 'bullish signal' + (v === 'Hold' ? ' in an uptrend' : '') };
  }
  if (b === 'bear') {
    if (held) {
      if (v === 'Review') return { k: 'sell', why: (a && a.w) ? ('trend says Review: ' + a.w) : 'bearish signal and a weak trend: consider selling' };
      if (v === 'Watch') return { k: 'reduce', why: 'bearish signal in a mixed trend: consider trimming' };
      return { k: 'hold', why: v === 'Hold' ? 'bearish signal, but the uptrend is intact: keep a stop in mind' : 'bearish signal on a stock you hold: watch it closely' };
    }
    return { k: 'avoid', why: 'bearish signal: not an entry' };
  }
  return { k: held ? 'hold' : 'watch', why: 'indecision: wait for the next candle for direction' };
}
function sigLeanCell(r) {
  const l = sigLean(r.hit, r.held, r.adv, r.stale, r.day && typeof shortDay === 'function' ? shortDay(r.day) : r.day);
  const m = SIG_LEAN[l.k] || SIG_LEAN.watch;
  return `<td class="sig-lean"><span class="badge ${m[1]}">${l.fallback ? 'Watch · ' + (r.stale ? 'data old' : 'no trend') : m[0]}</span><small>${esc(l.why)}</small></td>`;
}
function sigTable(id, rows, extraCol) {
  const cols = [{ k: 's', label: 'Stock', v: r => { return r.label; }, td: r => { return `<td class="nm"><b>${esc(r.label)}</b>${(r.held ? ' <span class="badge">HELD</span>' : '')}${(r.stale ? ` <span class="badge neg" title="No candle for the latest session">no ${esc(shortDay(r.session))} candle</span>` : '')}<small>${esc(r.hit.why)}${(r.cnd ? ` · O ${C.fmtNum(r.cnd[0], 1)} H ${C.fmtNum(r.cnd[1], 1)} L ${C.fmtNum(r.cnd[2], 1)} C ${C.fmtNum(r.cnd[3], 1)}` : '')}</small></td>`; } },
    { k: 'p', label: 'Price', num: 1, v: r => { return r.price; }, td: r => { return `<td class="num">${(isFinite(r.price) ? C.fmtINR(r.price) : '—')}</td>`; } },
    { k: 'c', label: 'Day', num: 1, v: r => { return r.chg; }, td: r => { return fmtPctCell(r.chg, 6); } }];
  if (extraCol) cols.push(extraCol);
  cols.push({ k: 'ln', label: 'Lean', v: r => { const o = SIG_LEAN_ORD[sigLean(r.hit, r.held, r.adv, r.stale, r.day).k]; return o === undefined ? 9 : o; }, td: r => { return sigLeanCell(r); } });
  return tableHtml(id, cols, rows, { sort: 'c', rowAttr: r => { return ` data-sigsym="${esc(r.ys)}"`; }, empty: SIG.job ? 'Scanning…' : 'No stocks right now' });
}
function strategySection(t) {
  const rows = sigRows(t, e => { return e.s; });
  let x = sigHead('strategy');
  x += `<div class="chips sig-bias">${[['bull', '🟢 Bullish'], ['bear', '🔴 Bearish']].map(b => { const n = rows.filter(r => { return r.hit.bias === b[0]; }).length; return `<button type="button" class="chip${((sigBias === 'neutral' ? 'bull' : sigBias) === b[0] ? ' on' : '')}" data-sigbias="${b[0]}">${b[1]} · ${n}</button>`; }).join('')}</div>`;
  Signals.STRATS.filter(s => { return s.bias === (sigBias === 'neutral' ? 'bull' : sigBias); }).forEach(s => {
    const rs = rows.filter(r => { return r.hit.k === s.k; });
    x += `<div class="card wide sig-card"><h3>${s.icon} ${esc(s.label)} <span class="muted small">${rs.length} stock${(rs.length === 1 ? '' : 's')}</span></h3><p class="hint" style="margin-top:0">${esc(s.what)}</p>${sigTable(`sg_${s.k}`, rs)}</div>`;
  });
  return x;
}
// 3.01: status text for chart patterns, candlestick patterns and the weekly screener
var SIG_STAGE = { indecision: '⚪ Indecision', fresh: '✚ Fresh signal', breakout: '⬆ Breakout', breakdown: '⬇ Breakdown', forming: '… Forming', confluence: '⭐ Confluence', atlevel: '📍 At a key level', nolevel: '· Not at a key level', weekclosed: '✓ Week closed', weekopen: '… Week in progress', rsid: '📅 Daily RSI', rsiw: '🗓️ Weekly RSI', rsiwopen: '🗓️ Weekly RSI · week in progress', warning: '⚠ Warning: not a buy' };
function rsiHelp(bias) {
  const list = Signals.RSIS.filter(c => { return c.bias === bias; });
  return `<details class="cdl-help"><summary>📘 ${(bias === 'bull' ? 'Bullish' : 'Bearish')} RSI signals: the exact rules</summary><ul class="cdl-list">${list.map(c => { return `<li><b>${esc(c.name)}</b> <span class="muted small">(${(c.tf === 'D' ? 'daily' : 'weekly')})</span><br><span class="small">${esc(c.rule)}</span></li>`; }).join('')}</ul><p class="hint">RSI(14) uses Wilder smoothing: average gain = (previous average × 13 + today\'s gain) ÷ 14. Weekly regime: bull when weekly RSI held 40–80 over the last 20 weeks, bear when it held 20–60.${(bias === 'bear' ? ' The oversold-trap row is a warning against buying, not a sell signal.' : '')} Not investment advice.</p></details>`;
}
// 3.01: help card for the candlestick group (Candlestick, RSI & VWAP playbook): the pattern rules for the open tab + how to read them
function candleHelp(bias) {
  const list = Signals.CANDLES.filter(c => { return c.bias === bias; });
  const nm = bias === 'bull' ? 'Bullish' : (bias === 'bear' ? 'Bearish' : 'Neutral');
  return `<details class="cdl-help"><summary>📘 ${nm} candles: what each one means &amp; the exact rule</summary><ul class="cdl-list">${list.map(c => { return `<li><b>${esc(c.name)}</b> <span class="muted small">(${c.n}-candle)</span><br><span class="small">${esc(c.what)}</span><br><code class="small">${esc(c.rule)}</code>${trackLine(c.k, bias)}</li>`; }).join('')}</ul><p class="hint"><b>Location first:</b> a candle counts most at a support / resistance level, a moving average or VWAP. <b>Track record</b> = what the stock did 5 sessions after the same candle in the last year, on the stocks scanned on this device; past results do not promise the future. Not investment advice.</p></details>`;
}
function indHelp(bias) {
  const list = Signals.INDS.filter(c => { return c.bias === bias; });
  return `<details class="cdl-help"><summary>📘 ${(bias === 'bull' ? 'Bullish' : 'Bearish')} trend and volume signals: the exact rules</summary><ul class="cdl-list">${list.map(c => { return `<li><b>${esc(c.name)}</b><br><span class="small">${esc(c.rule)}</span></li>`; }).join('')}</ul><p class="hint">These are fresh events on daily closes. MACD uses 12 / 26 / 9. Volume needs a volume figure, so a stock with price only (no volume) cannot show the volume signals. Not investment advice.</p></details>`;
}
// 4.25: track record of each candle (5 sessions later) from the daily bars stored on this device
var SIGSTATS = null, sigStatsJob = null;
function sigTrackRecord(force) {
  if (!window.BarStore || !window.Signals) return Promise.resolve(null);
  if (sigStatsJob) return sigStatsJob;
  if (SIGSTATS && !force && Date.now() - SIGSTATS.ts < 6 * 3600000) return Promise.resolve(SIGSTATS);
  sigStatsJob = BarStore.all().then(store => {
    const tally = {}; let n = 0;
    Object.keys(store).forEach(y => { const rec = store[y]; if (!rec || !rec.b || rec.b.c.length < 60) return; n++; Signals.tallyHistory(tally, Signals.candleHistory(rec.b, 5)); });
    SIGSTATS = { ts: Date.now(), stocks: n, by: tally };
    sigStatsJob = null; return SIGSTATS;
  }, () => { sigStatsJob = null; return null; });
  return sigStatsJob;
}
function trackText(t, bias) {
  if (!t || !t.n) return 'no past cases in the stored data';
  if (bias === 'neutral') return `${t.n} past cases`;
  if (!t.done) return `${t.n} past case${(t.n === 1 ? '' : 's')}, too recent to measure`;
  const avg = t.sum / t.done * 100;
  return `worked ${Math.round(t.win / t.done * 100)}% of ${t.done} times (avg ${(avg >= 0 ? '+' : '')}${avg.toFixed(1)}% in 5 sessions)${(t.done < 20 ? ' · small sample' : '')}`;
}
function trackLine(k, bias) {
  if (!SIGSTATS) return '';
  return `<br><span class="small trk">📊 Track record (last year, ${SIGSTATS.stocks} stocks): ${esc(trackText(SIGSTATS.by[k], bias))}</span>`;
}
function patternSection(t) {
  let rows = sigRows(t, e => { return e.p; });
  let x = sigHead('patterns');
  const stageCol = { k: 'st', label: 'Status', v: r => { return r.hit.stage; }, td: r => {
    const b = r.hit.bias;
    const st = r.hit.stage;
    return `<td><span class="badge ${(b === 'bull' ? 'pos' : b === 'bear' ? 'neg' : '')}">${esc(r.hit.name)}</span><small>${(SIG_STAGE[st] || '… Forming')}</small></td>`;
  } };
  // 2.21.0: patterns split Bullish / Bearish (and Neutral when a symmetrical triangle or flat channel has not broken yet)
  const nNeu = rows.filter(r => { return r.hit.bias !== 'bull' && r.hit.bias !== 'bear'; }).length;
  const pb = sigBias === 'neutral' && !nNeu ? 'bull' : sigBias;
  x += `<div class="chips sig-bias">${[['bull', '🟢 Bullish'], ['bear', '🔴 Bearish']].concat(nNeu ? [['neutral', '⚪ Neutral']] : []).map(b => { const n = rows.filter(r => { return b[0] === 'neutral' ? (r.hit.bias !== 'bull' && r.hit.bias !== 'bear') : r.hit.bias === b[0]; }).length; return `<button type="button" class="chip${(pb === b[0] ? ' on' : '')}" data-sigbias="${b[0]}">${b[1]} · ${n}</button>`; }).join('')}</div>`;
  rows = rows.filter(r => { return pb === 'neutral' ? (r.hit.bias !== 'bull' && r.hit.bias !== 'bear') : r.hit.bias === pb; });
  Signals.PATTERNS.forEach(P => {
    if (P.only && P.only !== pb) return; // 3.01: the weekly bearish screener shows on the Bearish tab only
    if ((P.rsi || P.ind) && pb === 'neutral') return; // RSI and trend signals are strictly Bullish or Bearish; candles also have neutral ones (doji, spinning top)
    const rs = rows.filter(r => { return r.hit.k === P.k; });
    const open = !!patOpen[P.k];
    x += `<div class="card wide pat-card${(open ? ' open' : '')}"><button type="button" class="pat-head" data-patk="${P.k}"><span class="pat-ic">${P.icon}</span><span class="pat-t"><b>${esc(P.label)}</b><small>${esc(P.what)}</small></span><span class="pat-n">${rs.length} stock${(rs.length === 1 ? '' : 's')} <i class="cz-chev" data-open="${(open ? 1 : 0)}" aria-hidden="true"></i></span></button>${(open ? (P.candles ? candleHelp(pb) : P.rsi ? rsiHelp(pb) : P.ind ? indHelp(pb) : '') + sigTable(`pt_${P.k}`, rs, stageCol) : '')}</div>`;
  });
  return x;
}
// ---------------- 2.20.0: Signals page (chart patterns + one-day strategies, out of Reports) ----------------
function renderSignals(el) {
  const t = C.summarize(S, ctx(), scopeOpts());
  let x = `<div class="chips rp-chips sig-secs">${SIG_SECTIONS.map(s => { return `<button class="chip${(sigSec === s[0] ? ' on' : '')}" data-sigsec="${s[0]}">${s[1]}</button>`; }).join('')}</div>`;
  const pinned = spItems().indexOf(`rp:${sigSec}`) >= 0;
  const rm = RP_META[sigSec];
  x += `<div class="rp-pinbar"><span class="muted small">${rm[0]} ${esc(rm[1])}</span><button type="button" class="btn sm ghost${(pinned ? ' on' : '')}" id="rpPin" data-pin="rp:${esc(sigSec)}">${(pinned ? '📌 In side panel' : '📌 Add to side panel')}</button></div>`;
  x += `<div class="rp-body">${(sigSec === 'strategy' ? strategySection(t) : patternSection(t))}</div>`;
  el.innerHTML = x;
  $$('[data-sigsec]', el).forEach(b => { b.onclick = () => { sigSec = b.getAttribute('data-sigsec'); render(true); if ($('#drawerRp')) renderDrawerReports(); }; });
  const pb = $('#rpPin', el);if (pb) pb.onclick = () => { const id = pb.getAttribute('data-pin'); if (spItems().indexOf(id) >= 0) toast('Already in the side panel'); else pinToPanel(id); render(true); };
  bindTables(el, () => { render(true); });
  bindSignals(el);
  if (!SIGSTATS) sigTrackRecord().then(() => { if (tab === 'signals') sigPaint(); });
  ensureSignals();
}
function bindSignals(el) {
  $$('[data-siguni]', el).forEach(b => { b.onclick = () => { const u = b.getAttribute('data-siguni'); if (u === sigUniverse()) return; S.settings.sigUniverse = u; saveUi(); SIG.gen++; const j = SIG.job; render(true); if (j) j.then(() => { ensureSignals(); }); }; });
  $$('[data-sigbias]', el).forEach(b => { b.onclick = () => { sigBias = b.getAttribute('data-sigbias'); render(true); }; });
  $$('[data-patk]', el).forEach(b => { b.onclick = () => { const k = b.getAttribute('data-patk'); patOpen[k] = !patOpen[k]; render(true); }; });
  const rl = $('#sigReload', el); if (rl) rl.onclick = () => { if (SIG.job) return toast('Scan already running'); ensureSignals(true); render(true); };
  const sgb = $('#sigSuggest', el); if (sgb) sgb.onclick = () => { openSuggestions(); };
  $$('tr[data-sigsym]', el).forEach(tr => { tr.onclick = () => {
    const ys = tr.getAttribute('data-sigsym');
    if (heldStockSet(false)[ys]) return openStockBySym(ys);
    window.open(`https://www.nseindia.com/get-quotes/equity?symbol=${encodeURIComponent(ys.replace(/\.(NS|BO)$/, ''))}`, '_blank', 'noopener');
  }; });
}
function runStockSuggest(ys, done) {
  STSUG[ys] = { loading: true }; done();
  yahoo(`/v7/finance/spark?symbols=${encodeURIComponent(ys)}&range=1y&interval=1d`, true).then(t => {
    const B = Signals.bars(t);
    const b = B[ys] || B[Object.keys(B)[0]];
    if (!b) throw new Error('no chart data');
    if (window.BarStore) BarStore.put(ys, { d: istDayKey(), ts: Date.now(), b: b });
    const a = Signals.advice(Signals.mergeCandles(Signals.cloneBars(b), (CACHE.candles || {})[ys]));
    if (!a) throw new Error('not enough history');
    STSUG[ys] = { a: a, at: Date.now() };
  }).catch(e => { STSUG[ys] = { err: (e && e.message) || 'unavailable' }; }).then(done);
}
// Signals page: every held stock in view (trend verdicts) + funds rated 2 stars or less (better-rated peers)
function openSuggestions() {
  const st = { stage: 'start' };
  openSheet('💡 Suggestions', (body, entry) => {
    function draw() {
      if (!document.body.contains(body)) return;
      const held = heldStockSet(true);
      const syms = Object.keys(held);
      let x = `<p class="hint" style="margin-top:0">Fetched now from Yahoo (daily charts) and mfapi.in (NAVs) for ${esc(isScoped() ? scopeName() : 'the whole family')}. Rule-based screens, not investment advice.</p>`;
      x += `<div class="card"><h3>📈 Stocks · trend check <span class="muted small">${syms.length}</span></h3>`;
      if (st.stage === 'stocks') x += `<div class="pstat">🔎 Fetching daily charts <span>${SIG.done} / ${SIG.total}</span><div class="prog"><i style="width:${(SIG.total ? SIG.done / SIG.total * 100 : 0).toFixed(0)}%"></i></div></div>`;
      const rows = syms.map(y => {
        const e = (CACHE.sig || {})[y];
        const h = held[y];
        return e && e.a ? { ys: y, label: C.stockLabel(h), a: e.a, p: (e.p || []).map(q => { return q.name; }).join(', '), c: e.c, chg: e.chg } : null;
      }).filter(Boolean);
      const ord = { Review: 0, Watch: 1, Hold: 2 };
      rows.sort((a, b) => { return ord[a.a.v] - ord[b.a.v] || a.label.localeCompare(b.label); });
      const cnt = { Hold: 0, Watch: 0, Review: 0 };rows.forEach(r => { cnt[r.a.v]++; });
      if (rows.length) x += `<p class="small">${['Review', 'Watch', 'Hold'].map(v => { return verdictBadge(v) + ' ' + cnt[v]; }).join(' &nbsp; ')}</p>${tableHtml('sugst', [
  { k: 's', label: 'Stock', v: r => { return r.label; }, td: r => { return `<td class="nm"><b>${esc(r.label)}</b><small>${esc(r.a.w + (r.p ? ` · ${r.p}` : ''))}</small></td>`; } },
  { k: 'v', label: 'Verdict', v: r => { return ord[r.a.v]; }, td: r => { return `<td>${verdictBadge(r.a.v)}</td>`; } },
  { k: 'd', label: 'vs 200-DMA', num: 1, v: r => { return isFinite(r.a.d200) && r.a.d200 ? (r.c / r.a.d200 - 1) * 100 : NaN; }, td: r => { return isFinite(r.a.d200) && r.a.d200 ? fmtPctCell((r.c / r.a.d200 - 1) * 100, 20) : '<td class="num">—</td>'; } },
  { k: 'w', label: '52-wk', num: 1, hideSm: 1, v: r => { return r.a.pos; }, td: r => { return `<td class="num">${(isFinite(r.a.pos) ? Math.round(r.a.pos * 100) + '%' : '—')}</td>`; } }
], rows, { sort: 'v', dir: 'asc', rowAttr: r => { return ` data-sigsym="${esc(r.ys)}"`; } })}`;
      else if (st.stage !== 'stocks') x += `<p class="hint">${(syms.length ? 'No trend data yet.' : 'No stocks in this view.')}</p>`;
      x += '</div><div class="card"><h3>🧺 Mutual funds · switch check</h3>';
      const mfs = S.holdings.filter(h => { return h.type === 'mf' && h.schemeCode && inScope(h.memberId); });
      const seen = {};
      if (st.stage === 'mf' || (MFR.job && st.stage !== 'done')) x += `<div class="pstat">⏳ Comparing funds with category peers <span>${MFR.done} / ${MFR.total}</span><div class="prog"><i style="width:${(MFR.total ? MFR.done / MFR.total * 100 : 0).toFixed(0)}%"></i></div></div>`;
      const low = mfs.filter(h => {
        const r = mfRatingOf(h);
        const k = r && r.sib;
        if (!r || r.stars === null || r.stars === undefined || r.stars > 2 || seen[k]) return false;seen[k] = 1;return true;
      });
      const rated = mfs.filter(h => { const r = mfRatingOf(h); return r && r.stars !== null && r.stars !== undefined; }).length;
      if (low.length) x += low.map(h => { const r = mfRatingOf(h); return `<div class="mf-sug-one"><div class="row gap wrap" style="align-items:center"><b>${esc(h.name || mfName(h.schemeCode))}</b>${starsHtml(r.stars, true)}${(r.switchHint ? '<span class="badge neg mf-switch">Switch?</span>' : '')}</div><small class="muted">${esc(r.why)}</small>${mfSuggestHtml(h)}</div>`; }).join('');
      else if (st.stage === 'done') x += `<p class="small">${(mfs.length ? (rated ? `✅ None of the ${rated} rated fund${(rated === 1 ? '' : 's')} is at 2 stars or less: no switch suggested.` : `No fund could be rated${(MFR.err ? ` (${esc(MFR.err)})` : '')}.`) : 'No mutual funds in this view.')}</p>`;
      x += '</div>';
      body.innerHTML = x;
      bindTables(body, draw);
      $$('tr[data-sigsym]', body).forEach(tr => { tr.onclick = () => { openStockBySym(tr.getAttribute('data-sigsym')); }; });
    }
    entry.refresh = draw;
    draw();
    const list = Object.keys(heldStockSet(true));
    const waitSig = SIG.job ? SIG.job : Promise.resolve();
    waitSig.then(() => { st.stage = 'stocks'; draw(); const t = setInterval(draw, 700); return ensureSignals(true, false, list).then(() => { clearInterval(t); }, () => { clearInterval(t); }); })
      .then(() => { st.stage = 'mf'; draw(); const t = setInterval(draw, 900); return (MFR.job || Promise.resolve()).then(() => { return ensureMfStars(false, null, true); }).then(() => { clearInterval(t); }, () => { clearInterval(t); }); })
      .then(() => { st.stage = 'done'; draw(); });
  }, '', { size: 'wide' });
}
