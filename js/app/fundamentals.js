/* MarketPulse Pro · Fundamental & stock analysis, candlestick scan (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js).
 * Needs js/barstore.js, js/signals.js and js/stockanalysis.js. */
'use strict';
// ---------------- Stock Analysis: daily technicals + source-linked fundamentals ----------------
function stockAnalysisHoldings() {
  const by = {};
  S.holdings.filter(h => { return h.type === 'stock' && h.symbol; }).forEach(h => {
    const symbol = C.yahooSymbol(h.symbol, h.exchange || 'NSE');
    if (symbol && !by[symbol]) by[symbol] = { symbol: symbol, name: h.name || h.symbol };
  });
  return Object.keys(by).sort().map(k => { return by[k]; });
}
function stockAnalysisRsiText(n) {
  if (!isFinite(n)) return 'Not enough history';
  return n > 70 ? 'Overbought zone' : (n < 30 ? 'Oversold zone' : 'Neutral range');
}
function stockAnalysisVerdict(d, f, score) {
  const short = d.price > d.ma20 && d.ma20 > d.ma50 ? 'Positive short-term alignment (price above the 20 and 50 DMA).' :
    (d.price < d.ma20 && d.ma20 < d.ma50 ? 'Negative short-term alignment (price below the 20 and 50 DMA).' : 'Mixed short-term alignment around the 20 and 50 DMA.');
  const medium = d.alignment === 'Bullish' ? 'Positive long-term alignment (price > 20 > 50 > 200 DMA).' :
    (d.alignment === 'Bearish' ? 'Negative long-term alignment (price < 20 < 50 < 200 DMA).' : 'Mixed long-term moving-average alignment.');
  const rsi = `Daily RSI is ${(isFinite(d.dailyRsi) ? d.dailyRsi.toFixed(1) : 'unavailable')} (${stockAnalysisRsiText(d.dailyRsi).toLowerCase()}).`;
  const pe = StockAnalysis.hasHistoricalPeAverage(f) && isFinite(f.pe) ? `Current P/E is ${C.fmtNum(f.pe, 1)} vs a calculated 5-year fiscal-year-end average of ${C.fmtNum(f.peHistory.average, 1)}.` : '';
  const p = score === '' || score === undefined ? '' : `Entered Piotroski score: ${score}/9 (${StockAnalysis.scoreLabel(+score).toLowerCase()}).`;
  return [short, medium, rsi, d.cross, pe, p].filter(Boolean).join(' ');
}
// 2.19.6: last analysis per share kept for this session: shown at once (badge "Cached") while fresh data loads
var saMem = {}, stockAnalysisCached = false;
// 7.132: the analysis he has already read is kept on the device, with the date it was read, and drawn from there. The
// screen fetches only when he presses Refresh - once per share, kept, not once per open. Capped at 40 shares.
var SA_KEY = 'fp_sa_v1';
function saStore() { try { const j = JSON.parse(localStorage.getItem(SA_KEY) || '{}'); return (j && typeof j === 'object') ? j : {}; } catch (e) { return {}; } }
function saGet(t) { const a = saStore(), r = a[t]; return (r && r.ts && r.d) ? r : null; }
function saPut(t, d, f) {
  try {
    const a = saStore(); a[t] = { ts: Date.now(), d: d, f: f || null };
    const keys = Object.keys(a).sort((x, y) => (a[y].ts || 0) - (a[x].ts || 0)).slice(0, 40), out = {};
    keys.forEach(k => { out[k] = a[k]; });
    localStorage.setItem(SA_KEY, JSON.stringify(out));
  } catch (e) { }
}
function saDay(ts) { try { return new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
function saAsOf(d) {
  const b = d.bars && d.bars[d.bars.length - 1];
  const t = d.time || (b && b.time);
  return t ? new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }) + ' IST' : '—';
}
function saCandleHtml(d) {
  const b = d.bars && d.bars[d.bars.length - 1];if (!b) return '';
  const day = istDayKey(b.time);
  const cs = candleState(day);
  return `<p class="cndl ${cs.kind}">${esc(cs.text)}<small>Last candle ${esc(shortDay(day))}: O ${C.fmtNum(b.open, 2)} · H ${C.fmtNum(b.high, 2)} · L ${C.fmtNum(b.low, 2)} · C ${C.fmtNum(b.close, 2)}</small></p>`;
}
function stockAnalysisResultHtml() {
  if (stockAnalysisLoading) return `<div class="card span2 sa-status" role="status">Loading daily candles and Screener fundamentals for <b>${esc(stockAnalysisTicker)}</b>…</div>`;
  if (stockAnalysisError) return `<div class="card span2 sa-status warn-t" role="alert">${esc(stockAnalysisError)}</div>`;
  const d = stockAnalysisData;
  const f = stockAnalysisFund;
  if (!d) return '<div class="card span2 sa-status muted">Select a share from your saved Stocks list, then choose <b>Analyze stock</b>.</div>';
  const score = stockAnalysisScores[d.symbol] === undefined ? '' : stockAnalysisScores[d.symbol];
  const sourceSymbol = d.symbol.replace(/\.(NS|BO)$/, '');
  const exchange = /\.BO$/.test(d.symbol) ? 'BSE' : 'NSE';
  const screenerUrl = `https://www.screener.in/company/${encodeURIComponent(sourceSymbol)}/`;
  const tvUrl = `https://www.tradingview.com/symbols/${exchange}-${encodeURIComponent(sourceSymbol)}/`;
  const fscore = score === '' ? 'Enter a verified score' : esc(score) + '/9 · ' + esc(StockAnalysis.scoreLabel(+score));
  const peCmp = f && f.peHistory && isFinite(f.pe) ? (f.pe <= f.peHistory.average * .9 ? 'Below' : (f.pe >= f.peHistory.average * 1.1 ? 'Above' : 'Near')) + ' the historical average' : 'Historical comparison unavailable';
  const patterns = d.patterns.length ? `<ul class="sa-list">${d.patterns.map(p => { return `<li><b>${esc(p.name)}</b> · ${esc(p.side)}${(p.level ? ` · near recent ${esc(p.level)}` : ' · not confirmed at a recent support / resistance level')}</li>`; }).join('')}</ul>` : '<p class="muted">No named reversal pattern was detected in the latest candles.</p>';
  const fetched = new Date(d.time).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
  const fundamentals = stockAnalysisFundLoading ?
    '<p class="muted" role="status">Loading Screener fundamentals… Technical analysis is ready above.</p>' :
    (f && isFinite(f.pe) ?
    `<div class="sa-metrics"><div><small>Current P/E · Screener</small><b>${C.fmtNum(f.pe, 1)}</b></div><div><small>5-year fiscal-year-end average</small><b>${(f.peHistory ? C.fmtNum(f.peHistory.average, 1) : 'Not enough history')}</b></div><div><small>Relative to average</small><b>${esc(peCmp)}</b></div></div>` :
    `<p class="muted">${(f && f.error ? `Screener data could not be loaded: ${esc(f.error)}. ` : 'Current P/E could not be read from the public Screener page. ')}Open the source to verify it.</p>`);
  return `<div class="dgrid sa-results"><section class="card span2 sa-result-head"><div><p class="eyebrow">${(stockAnalysisCached ? 'SAVED EARLIER · PRESS REFRESH TO UPDATE' : 'JUST READ · YAHOO FINANCE')}</p><h2>${esc(d.name || d.symbol)}</h2><p class="muted">${esc(d.symbol)} · ${esc(d.currency || 'currency unavailable')} · data time ${esc(fetched)}</p><p class="chart-src"><span class="src-badge src-${(stockAnalysisCached ? 'cached' : 'yahoo')}">${(stockAnalysisCached ? 'Cached' : 'Yahoo')}</span> Data as of ${esc(saAsOf(d))}</p></div><b class="sa-price">${esc(C.fmtNum(d.price, 2))} ${esc(d.currency)}</b>${(() => { const st = saGet(stockAnalysisTicker); return '<div class="row mt" style="gap:8px;align-items:center"><button type="button" class="btn sm" id="saRefresh">\u21BB Refresh this share</button><small class="muted">' + (st ? 'read ' + esc(saDay(st.ts)) : 'reading now') + '</small></div>'; })()}</section><section class="card span2"><h3>Trend · daily moving averages</h3><div class="sa-metrics"><div><small>20 DMA</small><b>${esc(C.fmtNum(d.ma20, 2))}</b></div><div><small>50 DMA</small><b>${esc(C.fmtNum(d.ma50, 2))}</b></div><div><small>200 DMA</small><b>${esc(C.fmtNum(d.ma200, 2))}</b></div><div><small>Alignment</small><b>${esc(d.alignment)}</b></div></div><p class="hint">${esc(d.cross || 'No 50 / 200 DMA cross detected in the last 20 trading sessions.')}</p></section><section class="card"><h3>Momentum · RSI</h3><div class="sa-metrics"><div><small>Daily RSI (14)</small><b>${esc(isFinite(d.dailyRsi) ? d.dailyRsi.toFixed(1) : '—')}</b><small>${esc(stockAnalysisRsiText(d.dailyRsi))}</small></div><div><small>Weekly RSI (14)</small><b>${esc(isFinite(d.weeklyRsi) ? d.weeklyRsi.toFixed(1) : '—')}</b><small>${esc(stockAnalysisRsiText(d.weeklyRsi))}</small></div></div><p class="hint">RSI is a momentum measure, not a promise of a reversal.</p></section><section class="card"><h3>Recent candles &amp; levels</h3>${saCandleHtml(d)}${patterns}<p class="hint">Recent 20-session range: support area ${esc(C.fmtNum(d.support, 2))} · resistance area ${esc(C.fmtNum(d.resistance, 2))}. These are approximate, not fixed levels.</p></section><section class="card span2"><h3>Fundamentals</h3>${fundamentals}<div class="sa-actions"><a class="btn sm ghost" href="${esc(screenerUrl)}" target="_blank" rel="noopener noreferrer">Open Screener · fundamentals &amp; peers ↗</a><a class="btn sm ghost" href="${esc(tvUrl)}" target="_blank" rel="noopener noreferrer">Open TradingView chart ↗</a></div><div class="sa-score"><label for="saFScore">Piotroski F-score (verified manually)</label><input id="saFScore" type="number" min="0" max="9" step="1" value="${esc(score)}" placeholder="0–9"><span id="saScoreLabel">${fscore}</span></div><p class="hint">The public data feed does not provide a verified Piotroski score or peer median. Enter a score after checking the source; it is not saved. Historical P/E uses annual EPS and the nearest available daily close around each March fiscal year-end.</p></section><section class="card span2"><h3>Signal summary · not investment advice</h3><p id="saVerdict">${esc(stockAnalysisVerdict(d, f, score))}</p><p class="hint">Signals describe historical price data only. They do not predict returns or account for your risk, taxes or investment goals.</p></section></div>`;
}
function runStockAnalysis(raw, force) {
  const ticker = String(raw || '').trim();
  if (!stockAnalysisHoldings().some(h => { return h.symbol === ticker; })) {
    toast('Choose a share from your saved Stocks list.');
    return;
  }
  const stored = saGet(ticker);
  const memo = saMem[ticker] || (stored ? { d: stored.d, f: stored.f } : null);
  if (memo && !saMem[ticker]) saMem[ticker] = memo;
  stockAnalysisTicker = ticker;stockAnalysisData = memo ? memo.d : null;stockAnalysisFund = memo ? memo.f : null;stockAnalysisError = '';stockAnalysisLoading = !memo;stockAnalysisFundLoading = !memo;stockAnalysisCached = !!memo;
  const request = ++stockAnalysisRequest;
  const result = $('#saResult');
  if (result) result.innerHTML = stockAnalysisResultHtml();
  if (tab === 'fundamentals') render(true);
  // 7.132: what is on the device is what he sees. Nothing is fetched until he presses Refresh.
  if (memo && !force) { bindStockAnalysisScore(); bindSaRefresh(); return; }
  const chart = yahoo(`/v8/finance/chart/${encodeURIComponent(ticker)}?range=5y&interval=1d`, true).then(text => { return StockAnalysis.analyzeChart(text); });
  const code = ticker.replace(/\.(NS|BO)$/, '');
  const fundamentals = httpGet(`https://www.screener.in/company/${encodeURIComponent(code)}/`, null, { pri: true }).then(text => {
    return StockAnalysis.parseFundamentals(text);
  }).catch(e => { return { pe: NaN, eps: [], error: e.message }; });
  fundamentals.then(f => {
    if (request !== stockAnalysisRequest) return;
    // 7.133: a failed refresh never replaces what is already on screen. The last good fundamentals stay, with their
    // date, and the failure is said out loud instead of turning a good page into an error page.
    if (f && f.error && stockAnalysisFund && !stockAnalysisFund.error) {
      stockAnalysisFundLoading = false;
      toast('Could not refresh the fundamentals: showing the copy read ' + saDay((saGet(ticker) || {}).ts || Date.now()));
      const o = $('#saResult'); if (o) o.innerHTML = stockAnalysisResultHtml(); bindStockAnalysisScore(); bindSaRefresh();
      if (tab === 'fundamentals') render(true);
      return;
    }
    stockAnalysisFund = f; stockAnalysisFundLoading = false;
    if (saMem[ticker] && !f.error) saMem[ticker].f = f;
    if (stockAnalysisData) f.peHistory = StockAnalysis.historicalPeAverage(f, stockAnalysisData.bars, Date.now());
    const out = $('#saResult'); if (out) out.innerHTML = stockAnalysisResultHtml();
    if (tab === 'fundamentals') render(true);
  });
  chart.then(data => {
    if (request !== stockAnalysisRequest) return;
    stockAnalysisData = data; stockAnalysisLoading = false; stockAnalysisCached = false;
    saMem[ticker] = { d: data, f: stockAnalysisFund };
    saPut(ticker, data, stockAnalysisFund);
    if (stockAnalysisFund) stockAnalysisFund.peHistory = StockAnalysis.historicalPeAverage(stockAnalysisFund, data.bars, Date.now());
    const out = $('#saResult'); if (out) out.innerHTML = stockAnalysisResultHtml();
    bindStockAnalysisScore(); bindSaRefresh();
    if (tab === 'fundamentals') render(true);
  }).catch(e => {
    if (request !== stockAnalysisRequest) return;
    stockAnalysisLoading = false;
    if (stockAnalysisData) { toast(`Could not refresh ${ticker}: showing the earlier analysis`); const o2 = $('#saResult'); if (o2) o2.innerHTML = stockAnalysisResultHtml(); bindStockAnalysisScore(); return; }
    stockAnalysisError = `Could not load chart data for ${ticker}: ${e.message}. Check the ticker and network, then try again.`;
    const out = $('#saResult'); if (out) out.innerHTML = stockAnalysisResultHtml();
    if (tab === 'fundamentals') render(true);
  });
}
// 7.132: the one control that fetches on this screen. It says what it will do, and it does nothing while a read is
// already running.
function bindSaRefresh() {
  const b = $('#saRefresh');
  if (!b) return;
  b.onclick = () => {
    if (b.disabled) return;
    b.disabled = true; b.textContent = 'Reading\u2026';
    runStockAnalysis(stockAnalysisTicker, true);
    setTimeout(() => { const x = $('#saRefresh'); if (x) { x.disabled = false; x.textContent = '\u21BB Refresh this share'; } }, 1500);
  };
}
function bindStockAnalysisScore() {
  const input = $('#saFScore');
  const label = $('#saScoreLabel');
  if (!input || !label) return;
  input.oninput = () => {
    const v = input.value.trim();
    const n = v === '' ? NaN : +v;
    if (v !== '' && (!isFinite(n) || n < 0 || n > 9 || Math.floor(n) !== n)) { label.textContent = 'Enter a whole number from 0 to 9'; return; }
    if (v === '') delete stockAnalysisScores[stockAnalysisTicker];
    else stockAnalysisScores[stockAnalysisTicker] = v;
    label.textContent = v === '' ? 'Enter a verified score' : v + '/9 · ' + StockAnalysis.scoreLabel(n);
    const verdict = $('#saVerdict');
    if (verdict && stockAnalysisData) verdict.textContent = stockAnalysisVerdict(stockAnalysisData, stockAnalysisFund, v);
  };
}
var FUNDAMENTAL_SECTIONS = [
  { id: 'stock', label: 'Stock analysis', short: 'Trend, DMA, RSI, candles' },
  { id: 'candles', label: 'Candlestick patterns', short: 'Patterns in saved family stocks' },
  { id: 'company', label: 'Company & stock', short: 'Company, price, codes' },
  { id: 'valuation', label: 'Valuation & size', short: 'Market cap, P/E, book value' },
  { id: 'returns', label: 'Returns & performance', short: 'ROCE, ROE, EPS growth' },
  { id: 'metrics', label: 'Financial metrics', short: 'Piotroski, Graham, debt' },
  { id: 'history', label: 'Historical P/E', short: '3-year / 7-year average' },
  { id: 'holding', label: 'Shareholding', short: 'Promoter, FII, DII' }
];
function fundamentalMetricRows(d, f, score) {
  const fields = f && f.fields ? f.fields : {};
  const eps = f && f.eps && f.eps.length ? f.eps[f.eps.length - 1].value : NaN;
  const epsLast = fields.epsLastYear;
  const peRows = f && f.peHistory && f.peHistory.years ? f.peHistory.years : [];
  const peAvg = n => {
    const rows = peRows.slice(-n);
    if (rows.length < n) return '';
    return C.fmtNum(rows.reduce((sum, r) => { return sum + r.pe; }, 0) / rows.length, 1);
  };
  const val = v => { return v === undefined || v === null || v === '' || (typeof v === 'number' && !isFinite(v)) ? 'Not available' : String(v); };
  const groups = {
    company: [
      ['Company name', d ? d.name : 'Not available'],
      ['Current price', d ? C.fmtNum(d.price, 2) : 'Not available'],
      ['BSE code', 'Open Screener to verify'],
      ['NSE symbol', d ? d.symbol.replace(/\.(NS|BO)$/, '') : 'Not available'],
      ['F&O', 'Open Screener to verify']
    ],
    valuation: [
      ['Market cap', val(fields.marketCap)],
      ['Stock P/E', isFinite(f && f.pe) ? C.fmtNum(f.pe, 1) : 'Not available'],
      ['Book value', val(fields.bookValue)],
      ['High / Low', val(fields.highLow)],
      ['Dividend yield', val(fields.dividendYield)],
      ['Face value', val(fields.faceValue)]
    ],
    returns: [
      ['ROCE', val(fields.roce)], ['ROE', val(fields.roe)],
      ['EPS', isFinite(eps) ? C.fmtNum(eps, 2) : 'Not available'],
      ['EPS last year', val(epsLast)],
      ['EPS growth 5 years', val(fields.epsGrowth5y)]
    ],
    metrics: [
      ['Piotroski score', score === '' ? 'Enter / verify manually' : score + '/9'],
      ['Graham number', val(fields.grahamNumber)],
      ['Debt to equity', val(fields.debtEquity)],
      ['Industry P/E', val(fields.industryPe)]
    ],
    history: [
      ['3-year P/E average', peAvg(3) || 'Not enough verified history'],
      ['7-year P/E average', peAvg(7) || 'Not enough verified history'],
      ['Calculated 5-year P/E average', f && f.peHistory ? C.fmtNum(f.peHistory.average, 1) : 'Not enough verified history']
    ],
    holding: [
      ['Promoter holding', val(fields.promoterHolding)],
      ['FII holding', val(fields.fiiHolding)],
      ['DII holding', val(fields.diiHolding)]
    ]
  };
  return groups;
}
function renderFundamentalAnalysis(el) {
  const holdings = stockAnalysisHoldings();
  const options = holdings.map(h => { return `<option value="${esc(h.symbol)}">${esc(h.name)} · ${esc(h.symbol)}</option>`; }).join('');
  const isCandles = fundamentalSection === 'candles';
  const picker = isCandles ? '' : holdings.length ?
    `<form class="card span2 sa-form" id="fundForm"><label for="fundTicker">Choose a saved share</label><div class="sa-form-row"><select id="fundTicker" required><option value="" disabled${(stockAnalysisTicker ? '' : ' selected')}>Select a saved share</option>${options}</select><button class="btn" type="submit">${(fundamentalSection === 'stock' ? 'Analyze stock' : 'Load fundamentals')}</button></div></form>` :
    '<section class="card span2 sa-form"><h3>No saved shares yet</h3><p class="muted">Add a stock from the Stocks menu first.</p></section>';
  let result = '';
  if (isCandles) {
    result = '<div id="fundCandleResult" class="span2"></div>';
  } else if (fundamentalSection === 'stock') {
    if (stockAnalysisLoading) result = `<section class="card span2 sa-status" role="status">Loading Stock Analysis for <b>${esc(stockAnalysisTicker)}</b>…</section>`;
    else if (stockAnalysisError) result = `<section class="card span2 sa-status warn-t" role="alert">${esc(stockAnalysisError)}</section>`;
    else if (!stockAnalysisData) result = '<section class="card span2 sa-status muted">Select a saved share to open Stock Analysis.</section>';
    else result = `<div id="fundSaResult" class="span2">${stockAnalysisResultHtml()}</div>`;
  } else if (stockAnalysisLoading) {
    result = `<section class="card span2 sa-status" role="status">Loading fundamentals for <b>${esc(stockAnalysisTicker)}</b>…</section>`;
  } else if (stockAnalysisError) {
    result = `<section class="card span2 sa-status warn-t" role="alert">${esc(stockAnalysisError)}</section>`;
  } else if (!stockAnalysisData) {
    result = '<section class="card span2 sa-status muted">Select a saved share to open its fundamental fields.</section>';
  } else {
    const d = stockAnalysisData;
    const f = stockAnalysisFund;
    const score = stockAnalysisScores[d.symbol] === undefined ? '' : stockAnalysisScores[d.symbol];
    const sourceSymbol = d.symbol.replace(/\.(NS|BO)$/, '');
    const screenerUrl = `https://www.screener.in/company/${encodeURIComponent(sourceSymbol)}/`;
    const groups = fundamentalMetricRows(d, f, score);
    const active = FUNDAMENTAL_SECTIONS.filter(s => { return s.id === fundamentalSection; })[0] || FUNDAMENTAL_SECTIONS[0];
    result = `<section class="card span2"><h3>${esc(active.label)}</h3><div class="fund-metrics">${groups[active.id].map(m => {
  return `<div><small>${esc(m[0])}</small><b>${esc(m[1])}</b></div>`;
}).join('')}</div><div class="sa-actions mt"><a class="btn sm ghost" href="${esc(screenerUrl)}" target="_blank" rel="noopener noreferrer">Verify on Screener.in ↗</a></div>${(stockAnalysisFundLoading ? '<p class="hint" role="status">Loading company fundamentals…</p>' : '')}<p class="hint">Values marked unavailable could not be verified from the public source. No field is estimated or invented.</p></section>`;
  }
  const menu = `<section class="card span2 fund-menu"><h3>Analysis menu</h3><div class="fund-sections">${FUNDAMENTAL_SECTIONS.map(s => {
  return '<button type="button" data-fund-section="' + esc(s.id) + '" class="' + (fundamentalSection === s.id ? 'on' : '') + '" aria-pressed="' + (fundamentalSection === s.id) + '"><b>' + esc(s.label) + '</b><small>' + esc(s.short) + '</small></button>';
}).join('')}</div></section>`;
  el.innerHTML = `<div class="dgrid"><section class="card span2 sa-intro"><p class="eyebrow">ALL STOCK ANALYSIS IN ONE PLACE</p><h2>Fundamental &amp; stock analysis</h2><p class="muted">Choose technical Stock Analysis, scan family candlestick patterns, or view any fundamental section from this menu.</p></section>${menu}${picker}${result}<p class="hint span2">For investment decisions, verify every number on the source pages and company filings. This is financial information, not investment advice.</p></div>`;
  if (isCandles) renderCandlestickPatterns($('#fundCandleResult', el));
  const form = $('#fundForm', el);
  if (form) form.onsubmit = e => { e.preventDefault(); runStockAnalysis($('#fundTicker', el).value); };
  $$('[data-fund-section]', el).forEach(b => {
    b.onclick = () => { fundamentalSection = b.getAttribute('data-fund-section'); render(true); };
  });
  if (fundamentalSection === 'stock' && stockAnalysisData) bindStockAnalysisScore();
}

var CANDLE_TYPES = [
  { id: 'all', label: 'All patterns', desc: 'Latest detected patterns' },
  { id: 'hammer', label: 'Hammer', desc: 'Bullish rejection near support' },
  { id: 'shooting', label: 'Shooting star', desc: 'Bearish rejection near resistance' },
  { id: 'doji', label: 'Doji', desc: 'Market indecision' },
  { id: 'bull-engulf', label: 'Bullish engulfing', desc: 'Two-candle bullish reversal' },
  { id: 'bear-engulf', label: 'Bearish engulfing', desc: 'Two-candle bearish reversal' },
  { id: 'morning', label: 'Morning star', desc: 'Three-candle bullish reversal' },
  { id: 'evening', label: 'Evening star', desc: 'Three-candle bearish reversal' }
];
function candlePatternMatches(type, patternName) {
  const n = String(patternName || '').toLowerCase();
  if (type === 'hammer') return /hammer/.test(n);
  if (type === 'shooting') return /shooting/.test(n);
  if (type === 'doji') return /doji/.test(n);
  if (type === 'bull-engulf') return /bullish engulfing/.test(n);
  if (type === 'bear-engulf') return /bearish engulfing/.test(n);
  if (type === 'morning') return /morning star/.test(n);
  if (type === 'evening') return /evening star/.test(n);
  return true;
}
function candlePatternInfo(patternName) {
  const n = String(patternName || '').toLowerCase();
  if (/hammer/.test(n)) return { signal: 'Bullish', text: 'A long lower wick shows sellers pushed price down, then buyers recovered it. Best read near support; wait for the next candle to confirm.' };
  if (/shooting/.test(n)) return { signal: 'Bearish', text: 'A long upper wick shows buyers reached higher prices, then sellers rejected them. Best read near resistance; wait for confirmation.' };
  if (/doji/.test(n)) return { signal: 'Neutral', text: 'Open and close are nearly equal, showing indecision. It matters most after an extended move or near support / resistance.' };
  if (/bullish engulfing/.test(n)) return { signal: 'Bullish', text: 'The latest green candle fully covers the previous red candle, showing a possible shift from selling to buying.' };
  if (/bearish engulfing/.test(n)) return { signal: 'Bearish', text: 'The latest red candle fully covers the previous green candle, showing a possible shift from buying to selling.' };
  if (/morning star/.test(n)) return { signal: 'Bullish', text: 'Three candles show an extended sell-off, a small indecisive middle candle and renewed buying. Context and confirmation are important.' };
  if (/evening star/.test(n)) return { signal: 'Bearish', text: 'Three candles show an extended rise, a small indecisive middle candle and renewed selling. Context and confirmation are important.' };
  return { signal: 'Technical', text: 'Check the location, volume and next candle before drawing a conclusion.' };
}
function scanFamilyCandles(force) {
  if (candleScanLoading && !force) return;
  const holdings = stockAnalysisHoldings();
  if (!holdings.length) { candleScanResults = []; candleScanError = 'Add a stock to the family portfolio first.'; render(true); return; }
  candleScanLoading = true; candleScanError = ''; candleScanResults = [];
  candleScanDone = false;
  const request = ++candleScanRequest;
  const jobs = holdings.map(h => {
    return yahoo(`/v8/finance/chart/${encodeURIComponent(h.symbol)}?range=1y&interval=1d`)
      .then(text => { return StockAnalysis.analyzeChart(text); })
      .then(d => {
        const matches = d.patterns.filter(p => { return candlePatternMatches(candleFilter, p.name); });
        if (!matches.length) return null;
        const hs = S.holdings.filter(x => { return x.type === 'stock' && C.yahooSymbol(x.symbol, x.exchange || 'NSE') === h.symbol; });
        const owners = hs.map(x => {
          const m = member(x.memberId);
          const p = m ? person(m.personId) : null;
          return p ? p.name : (m ? m.name : 'Family');
        }).filter((v, i, a) => { return v && a.indexOf(v) === i; });
        const last = d.bars[d.bars.length - 1];
        return { symbol: d.symbol, name: d.name || h.name, price: d.price, date: last ? last.time : d.time, patterns: matches, alignment: d.alignment, owners: owners };
      })
      .catch(() => { return null; });
  });
  Promise.all(jobs).then(rows => {
    if (request !== candleScanRequest) return;
    candleScanResults = rows.filter(Boolean).sort((a, b) => { return a.name.localeCompare(b.name); });
    candleScanLoading = false;
    candleScanDone = true;
    render(true);
  });
}
function renderCandlestickPatterns(el) {
  const hasStocks = stockAnalysisHoldings().length > 0;
  if (!hasStocks) {
    candleScanResults = [];
    candleScanError = 'Add a stock to the family portfolio first.';
    candleScanDone = false;
  } else if (candleScanError === 'Add a stock to the family portfolio first.') {
    candleScanError = '';
  }
  const type = CANDLE_TYPES.filter(t => { return t.id === candleFilter; })[0] || CANDLE_TYPES[0];
  const intro = '<section class="card span2 sa-intro"><p class="eyebrow">LATEST AVAILABLE DAILY CANDLE</p><h2>Candlestick patterns</h2><p class="muted">Choose a pattern to check every saved family stock. Context at support / resistance and confirmation on the next candle matter more than a candle alone.</p></section>';
  const picker = `<section class="card span2 candle-picker"><h3>Pattern menu</h3><div class="candle-types">${CANDLE_TYPES.map(t => {
  return '<button type="button" data-candle-type="' + esc(t.id) + '" class="' + (candleFilter === t.id ? 'on' : '') + '" aria-pressed="' + (candleFilter === t.id) + '"><b>' + esc(t.label) + '</b><small>' + esc(t.desc) + '</small></button>';
}).join('')}</div></section>`;
  let status = '';
  if (candleScanLoading) status = `<section class="card span2 sa-status" role="status">Scanning family stocks for <b>${esc(type.label)}</b>…</section>`;
  else if (candleScanError) status = `<section class="card span2 sa-status warn-t" role="alert">${esc(candleScanError)}</section>`;
  else {
    status = `<section class="card span2"><div class="row between"><div><h3 style="margin:0">Latest family matches</h3><small class="muted">${candleScanResults.length} of ${stockAnalysisHoldings().length} held stocks</small></div><button type="button" class="btn sm ghost" id="candleRefresh">Refresh</button></div>`;
    if (candleScanResults.length) {
      status += `<div class="candle-results">${candleScanResults.map(r => {
  const pats = r.patterns.map(p => {
    const info = candlePatternInfo(p.name);
    return `<div class="candle-match"><div class="row between"><b>${esc(p.name)}</b><span class="badge ${(info.signal === 'Bullish' ? 'gain' : (info.signal === 'Bearish' ? 'loss' : ''))}">${esc(info.signal)}</span></div><p>${esc(info.text)}</p>${(p.level ? `<small class="muted">Context: near recent ${esc(p.level)}</small>` : '<small class="muted">Context: no recent support / resistance confirmation</small>')}`;
  }).join('</div>');
  const date = r.date ? C.fmtDate(new Date(r.date)) : 'Latest available';
  return `<div class="candle-result"><div class="row between"><div><b>${esc(r.name)}</b><div class="muted small">${esc(r.symbol)} · ${esc(r.owners.join(', ') || 'Family')}</div></div><div class="li-right"><b>${esc(C.fmtNum(r.price, 2))}</b><small class="muted">${esc(date)}</small></div></div>${pats}<button type="button" class="btn sm ghost candle-open" data-candle-symbol="${esc(r.symbol)}">Open full analysis ›</button></div>`;
}).join('')}</div>`;
    } else status += `<p class="muted">No ${esc(type.label.toLowerCase())} detected on the latest available daily candle.</p>`;
    status += '</section>';
  }
  const guide = '<section class="card"><h3>Golden rule</h3><p>Check support / resistance, trend, moving averages and volume, then wait for the next candle to confirm. A named pattern is not a buy or sell signal by itself.</p></section>';
  el.innerHTML = `<div class="dgrid">${intro}${picker}${status}${guide}<p class="hint span2">Daily Yahoo Finance candles are used when available. Some exchanges have delayed or missing sessions. This information is for technical analysis only, not investment advice.</p></div>`;
  $$('[data-candle-type]', el).forEach(b => {
    b.onclick = () => { candleFilter = b.getAttribute('data-candle-type'); candleScanDone = false; scanFamilyCandles(true); };
  });
  const refresh = $('#candleRefresh', el); if (refresh) refresh.onclick = () => { scanFamilyCandles(true); };
  $$('[data-candle-symbol]', el).forEach(b => {
    b.onclick = () => { const symbol = b.getAttribute('data-candle-symbol'); setTab('stockanalysis'); setTimeout(() => { runStockAnalysis(symbol); }, 0); };
  });
  if (hasStocks && !candleScanDone && !candleScanLoading) setTimeout(() => { scanFamilyCandles(); }, 0);
}
