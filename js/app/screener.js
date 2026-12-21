/* MarketPulse Pro 6.68 · Screener
 *
 * Amit's two screener.in formulas (14 conditions and 19 conditions) plus one of ours, run over HIS OWN holdings.
 *
 * Where the numbers come from: the Upstox Company Fundamentals suite, which is free with the same Analytics Token he
 * already entered (read-only, no static IP). Nothing is scraped: screener.in, Trendlyne and Moneycontrol are not
 * touched, and no paid feed is used.
 *
 * The rule that shapes this file: a condition is a tick only when it was really checked. Three states, and the third
 * one is the point -
 *   pass / fail  the check ran, from Upstox fundamentals and our own price history
 *   approx       the check ran, but with OUR arithmetic (market cap, debt/equity), so it is never shown as screener's
 *                own number
 *   na           the check could NOT be made from a source we are allowed to use. It shows as a dash, it never counts
 *                as a pass, and it is never hidden. 5-year average ROCE, interest coverage, pledged percentage and the
 *                Piotroski score are the four.
 */
'use strict';

var SCR_STATE = { preset: 'a', scope: 'mine', customId: '', running: false, rows: [], at: 0, err: '', open: {}, groups: {}, done: 0, total: 0, note: '' };   // 6.78: scope = mine | market | nse

// ---------------- the conditions, written once ----------------
// kind: 'solid' | 'approx' | 'na'.  val(ctx) returns a number, or null when it could not be worked out.
var SCR_CONDS = {
  mcap: {
    kind: 'approx', en: 'Market cap above 500 Cr', hi: 'बाज़ार पूँजी 500 करोड़ से ऊपर',
    note_en: 'our figure: price x shares (net profit / EPS), not screener.in\'s', note_hi: 'हमारा आँकड़ा: भाव × शेयर (शुद्ध लाभ ÷ EPS), स्क्रीनर.इन का नहीं',
    // 6.69: the arithmetic is printed with the number, so a share count that came out wrong is visible instead of
    // hidden behind a plausible total
    detail: function (c) {
      var np = scrLast(c.np), eps = scrLast(c.eps);
      if (!(np > 0) || !(eps > 0) || !(c.price > 0)) return '';
      var sh = np / eps;
      return 'our figure: ' + scrFmt(c.price, '₹') + ' x ' + (sh >= 100 ? C.fmtNum(sh, 0) : sh.toFixed(1)) + ' Cr shares (shares = net profit ÷ EPS), not screener.in\'s number';
    },
    val: function (c) { var np = scrLast(c.np), eps = scrLast(c.eps); if (!(np > 0) || !(eps > 0) || !(c.price > 0)) return null; return c.price * (np / eps); },
    test: function (v) { return v > 500; }, unit: 'Cr'
  },
  sales5: { kind: 'solid', want: 5, en: 'Sales growth 5 years above 12%', hi: '5 साल की बिक्री वृद्धि 12% से ऊपर', val: function (c) { var y = scrGrowthSpan(c.rev, 5); return y ? scrGrowth(c.rev, y) : null; }, span: function (c) { return scrGrowthSpan(c.rev, 5); }, test: function (v) { return v > 12; }, unit: '%' },
  profit5: { kind: 'solid', want: 5, en: 'Profit growth 5 years above 15%', hi: '5 साल का लाभ वृद्धि 15% से ऊपर', val: function (c) { var y = scrGrowthSpan(c.np, 5); return y ? scrGrowth(c.np, y) : null; }, span: function (c) { return scrGrowthSpan(c.np, 5); }, test: function (v) { return v > 15; }, unit: '%' },
  sales3: { kind: 'solid', want: 3, en: 'Sales growth 3 years above 12%', hi: '3 साल की बिक्री वृद्धि 12% से ऊपर', val: function (c) { var y = scrGrowthSpan(c.rev, 3); return y ? scrGrowth(c.rev, y) : null; }, span: function (c) { return scrGrowthSpan(c.rev, 3); }, test: function (v) { return v > 12; }, unit: '%' },
  profit3: { kind: 'solid', want: 3, en: 'Profit growth 3 years above 15%', hi: '3 साल का लाभ वृद्धि 15% से ऊपर', val: function (c) { var y = scrGrowthSpan(c.np, 3); return y ? scrGrowth(c.np, y) : null; }, span: function (c) { return scrGrowthSpan(c.np, 3); }, test: function (v) { return v > 15; }, unit: '%' },
  qsales: { kind: 'solid', en: 'Quarterly sales up 10% from a year ago', hi: 'तिमाही बिक्री पिछले साल से 10% ऊपर', val: function (c) { return scrYoy(c.qrev); }, test: function (v) { return v > 10; }, unit: '%' },
  qprofit: { kind: 'solid', en: 'Quarterly profit up 12% from a year ago', hi: 'तिमाही लाभ पिछले साल से 12% ऊपर', val: function (c) { return scrYoy(c.qnp); }, test: function (v) { return v > 12; }, unit: '%' },
  opm: { kind: 'solid', en: 'Operating margin above 12%', hi: 'परिचालन मार्जिन 12% से ऊपर', val: function (c) { return scrMargin(c, 0); }, test: function (v) { return v > 12; }, unit: '%' },
  opm5: { kind: 'solid', en: 'Margin at least its own 5-year average', hi: 'मार्जिन अपने 5 साल के औसत से कम नहीं', val: function (c) { var now = scrMargin(c, 0), avg = scrMarginAvg(c); return (now === null || avg === null) ? null : now - avg; }, pair: function (c) { return [scrMargin(c, 0), scrMarginAvg(c)]; }, test: function (v) { return v >= 0; }, unit: 'pp' },
  roce5: { kind: 'na', en: 'Average ROCE 5 years above 15%', hi: '5 साल का औसत ROCE 15% से ऊपर', why_en: 'Upstox publishes only the current ROCE, and its statements have no interest or depreciation lines, so a 5-year average cannot be worked out', why_hi: 'Upstox सिर्फ़ मौजूदा ROCE देता है, और उसके ब्यौरों में ब्याज या मूल्यह्रास की पंक्ति नहीं है, इसलिए 5 साल का औसत नहीं निकल सकता' },
  roce: { kind: 'solid', en: 'ROCE above 15%', hi: 'ROCE 15% से ऊपर', val: function (c) { return c.r.ROCE; }, test: function (v) { return v > 15; }, unit: '%' },
  roe: { kind: 'solid', en: 'ROE above 15%', hi: 'ROE 15% से ऊपर', val: function (c) { return c.r.ROE; }, test: function (v) { return v > 15; }, unit: '%' },
  de: {
    kind: 'approx', en: 'Debt to equity below 0.5', hi: 'कर्ज़-से-इक्विटी 0.5 से नीचे',
    note_en: 'our figure: all liabilities / equity, which includes payables, so it reads higher than screener.in\'s borrowings-only number',
    note_hi: 'हमारा आँकड़ा: सारी देनदारियाँ ÷ इक्विटी, जिसमें देय रकम भी है, इसलिए स्क्रीनर.इन के सिर्फ़ कर्ज़ वाले आँकड़े से ऊँचा दिखता है',
    val: function (c) { if (!(c.assets > 0) || !(c.liab >= 0)) return null; var eq = c.assets - c.liab; return eq > 0 ? c.liab / eq : null; },
    test: function (v) { return v < 0.5; }, unit: 'x'
  },
  intcov: { kind: 'na', en: 'Interest cover above 5x', hi: 'ब्याज कवर 5 गुना से ऊपर', why_en: 'interest expense is not in the Upstox statements', why_hi: 'Upstox के ब्यौरों में ब्याज खर्च नहीं है' },
  cfo_np: { kind: 'solid', en: 'Cash from operations at least 0.8x net profit', hi: 'परिचालन से नकदी शुद्ध लाभ की कम से कम 0.8 गुना', val: function (c) { var cf = scrLast(c.cfo), np = scrLast(c.np); return (cf === null || !(np > 0)) ? null : cf / np; }, test: function (v) { return v > 0.8; }, unit: 'x' },
  cfo_pos: { kind: 'solid', en: 'Cash from operations positive last year', hi: 'पिछले साल परिचालन से नकदी धनात्मक', val: function (c) { return scrLast(c.cfo); }, test: function (v) { return v > 0; }, unit: 'Cr' },
  cfo_prev: { kind: 'solid', en: 'Cash from operations positive the year before', hi: 'उससे पिछले साल भी परिचालन से नकदी धनात्मक', val: function (c) { return scrPrev(c.cfo); }, test: function (v) { return v > 0; }, unit: 'Cr' },
  promoter: { kind: 'solid', en: 'Promoter holding above 40%', hi: 'प्रमोटर की हिस्सेदारी 40% से ऊपर', val: function (c) { return c.h.promoters; }, test: function (v) { return v > 40; }, unit: '%' },
  prom_fii_dii: { kind: 'solid', en: 'Promoter + FII + DII above 60%', hi: 'प्रमोटर + FII + DII 60% से ऊपर', val: function (c) { var p = c.h.promoters, f = c.h.fii, d = c.h.dii; return (p === null || f === null || d === null) ? null : p + f + d; }, test: function (v) { return v > 60; }, unit: '%' },
  pledged: { kind: 'na', en: 'Pledged shares below 5%', hi: 'गिरवी रखे शेयर 5% से कम', why_en: 'Upstox share holdings has no pledged field; it exists only in the exchange shareholding filings, which we do not read', why_hi: 'Upstox की शेयरधारिता में गिरवी का कोई खाना नहीं है; वह सिर्फ़ एक्सचेंज की फ़ाइलों में है, जिन्हें हम नहीं पढ़ते' },
  piotroski: { kind: 'na', en: 'Piotroski score 6 or more', hi: 'पियोट्रोस्की स्कोर 6 या ज़्यादा', why_en: 'it needs gross profit, long-term debt and share count across two years, which these statements do not all carry', why_hi: 'इसके लिए दो साल का सकल लाभ, दीर्घकालीन कर्ज़ और शेयर संख्या चाहिए, जो इन ब्यौरों में पूरी नहीं है' },
  pe: {
    kind: 'solid', en: 'P/E ratio', hi: 'P/E अनुपात', unit: 'x',
    // 6.92: the plain P/E he asked to range - price over earnings per share, from the same two numbers market cap uses
    val: function (c) { var eps = scrLast(c.eps); if (!(eps > 0) || !(c.price > 0)) return null; return c.price / eps; },
    detail: function (c) { var eps = scrLast(c.eps); if (!(eps > 0) || !(c.price > 0)) return ''; return 'price ' + scrFmt(c.price, '₹') + ' ÷ EPS ' + scrFmt(eps, '₹'); },
    test: function (v) { return v > 0; }
  },
  pe_hist: {
    kind: 'solid', en: 'P/E at or below its own 5-year average P/E', hi: 'P/E अपने 5 साल के औसत P/E से ज़्यादा नहीं',
    note_en: 'our P/E series: yearly EPS from Upstox against the year-end price, not screener.in\'s series', note_hi: 'हमारी P/E श्रृंखला: Upstox का सालाना EPS और साल के आख़िर का भाव, स्क्रीनर.इन की श्रृंखला नहीं',
    // 6.69: a P/E series built from the statements that does not line up with the reported current P/E means a split,
    // a change of basis or a bad EPS row. Then the average is not shown and the check is a dash - never a pass off a
    // number that cannot be right.
    miss_en: 'the P/E series from the statements does not line up with the current P/E (a split, or a different basis), so the 5-year average is not shown',
    miss_hi: 'ब्यौरों से बनी P/E श्रृंखला मौजूदा P/E से मेल नहीं खाती (स्प्लिट या अलग आधार), इसलिए 5 साल का औसत नहीं दिखाया जा रहा',
    val: function (c) { var pe = c.r['P/E'], avg = scrPeAvg(c); if (!(pe > 0) || avg === null || !(avg > 0)) return null; if (avg > pe * 5 || avg < pe / 5) return null; return pe - avg; },
    pair: function (c) { return [c.r['P/E'], scrPeAvg(c)]; }, pairUnit: '', test: function (v) { return v <= 0; }, unit: 'pp'
  },
  peg: { kind: 'solid', en: 'PEG below 1.5', hi: 'PEG 1.5 से नीचे', val: function (c) { var pe = c.r['P/E'], g = scrGrowth(c.np, 3); return (pe === null || g === null || !(g > 0)) ? null : pe / g; }, test: function (v) { return v < 1.5; }, unit: 'x' },
  pe_or_peg: { kind: 'solid', en: 'P/E at or below its 5-year average, or PEG below 1.5', hi: 'P/E 5 साल के औसत से कम, या PEG 1.5 से नीचे', val: function (c) { var pe = c.r['P/E'], avg = scrPeAvg(c), g = scrGrowth(c.np, 3); if (pe === null) return null; if (avg !== null && pe <= avg) return 1; if (g !== null && g > 0 && pe / g < 1.5) return 1; return 0; }, test: function (v) { return v === 1; }, unit: '' },
  dma200: { kind: 'solid', en: 'Price above the 200-day average', hi: 'भाव 200 दिन के औसत से ऊपर', val: function (c) { return (c.price > 0 && c.ma200 > 0) ? c.price - c.ma200 : null; }, pair: function (c) { return [c.price, c.ma200]; }, test: function (v) { return v > 0; }, unit: '₹' },
  dma50: { kind: 'solid', en: 'Price above the 50-day average', hi: 'भाव 50 दिन के औसत से ऊपर', val: function (c) { return (c.price > 0 && c.ma50 > 0) ? c.price - c.ma50 : null; }, pair: function (c) { return [c.price, c.ma50]; }, test: function (v) { return v > 0; }, unit: '₹' },
  // ---- ours, in the third preset ----
  neverfell_sales3: { kind: 'solid', en: 'Sales never fell in the last 3 years', hi: 'पिछले 3 साल बिक्री कभी नहीं गिरी', val: function (c) { return scrNeverFell(c.rev, 3); }, test: function (v) { return v === 1; }, unit: '' },
  neverfell_profit3: { kind: 'solid', en: 'Profit never fell in the last 3 years', hi: 'पिछले 3 साल लाभ कभी नहीं गिरा', val: function (c) { return scrNeverFell(c.np, 3); }, test: function (v) { return v === 1; }, unit: '' },
  roce_sector: { kind: 'solid', en: 'ROCE at or above its sector', hi: 'ROCE अपने सेक्टर से कम नहीं', val: function (c) { var v = c.r.ROCE, s = c.rSector.ROCE; return (v === null || s === null) ? null : v - s; }, pair: function (c) { return [c.r.ROCE, c.rSector.ROCE]; }, test: function (v) { return v >= 0; }, unit: 'pp' }
};

// ---------------- his two lists, exactly as he sent them, plus ours ----------------
var SCR_PRESETS = [
  { id: 'a', en: 'Quality + Growth (14)', hi: 'गुणवत्ता + वृद्धि (14)', mode: 'filter', ids: ['mcap', 'sales5', 'profit5', 'roce5', 'roce', 'roe', 'de', 'cfo_np', 'promoter', 'pledged', 'piotroski', 'pe_hist', 'dma200', 'dma50'] },
  { id: 'b', en: 'Stricter (19)', hi: 'सख़्त (19)', mode: 'filter', ids: ['mcap', 'sales3', 'profit3', 'qsales', 'qprofit', 'opm', 'opm5', 'roce5', 'roce', 'roe', 'de', 'intcov', 'cfo_pos', 'cfo_prev', 'prom_fii_dii', 'pledged', 'piotroski', 'pe_or_peg', 'dma200'] },
  { id: 'c', en: 'MarketPulse Pro pick', hi: 'मार्केटपल्स प्रो चयन', mode: 'rank', ids: ['roce', 'roe', 'de', 'cfo_np', 'promoter', 'sales3', 'profit3', 'neverfell_sales3', 'neverfell_profit3', 'roce_sector'] }
];

// ---------------- small maths, shared ----------------
function scrNum(v) { var n = (v === null || v === undefined || v === '') ? NaN : parseFloat(String(v).replace(/[%,]/g, '')); return isFinite(n) ? n : null; }
function scrPeriodMs(p) {
  var m = /^([A-Za-z]{3})[a-z]*\s+(\d{4})$/.exec(String(p || '').trim());
  if (!m) return null;
  var i = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m[1].toLowerCase());
  return i < 0 ? null : Date.UTC(+m[2], i, 1);
}
// oldest -> newest, so [length-1] is the latest reported period
function scrSeries(arr) {
  if (!arr || !arr.length) return [];
  var out = arr.map(function (x) { return { t: scrPeriodMs(x.period), v: scrNum(x.value) }; }).filter(function (x) { return x.t !== null && x.v !== null; });
  out.sort(function (a, b) { return a.t - b.t; });
  return out;
}
function scrLast(s) { return (s && s.length) ? s[s.length - 1].v : null; }
function scrPrev(s) { return (s && s.length > 1) ? s[s.length - 2].v : null; }
// 6.68: how many years of growth this company's statement can actually give. Upstox's yearly statement carries
// four periods for most companies, so asking for the sixth point (five years of growth) came back empty and both
// 5-year checks were a permanent dash - which, because a blank check blocks a pass, emptied the whole preset.
// Use the longest span there is, never fewer than three years, and the row says which span it used.
function scrGrowthSpan(s, want) {
  if (!s || s.length < 2) return 0;
  var have = s.length - 1;
  if (have > want) have = want;
  return have >= 3 ? have : 0;
}
function scrGrowth(s, years) {
  if (!s || s.length < years + 1) return null;
  var now = s[s.length - 1].v, then = s[s.length - 1 - years].v;
  if (!(then > 0) || !(now > 0)) return null;
  return (Math.pow(now / then, 1 / years) - 1) * 100;
}
function scrYoy(s) {
  if (!s || s.length < 5) return null;
  var now = s[s.length - 1], then = null;
  for (var i = s.length - 5; i >= 0 && i >= s.length - 5; i--) if (s[i] && Math.abs(s[i].t - now.t - 365 * 86400000) < 60 * 86400000) then = s[i].v;
  if (then === null) then = s[s.length - 5].v;   // four quarters back
  if (!(then > 0) || !(now.v > 0)) return null;
  return (now.v / then - 1) * 100;
}
function scrMargin(c, back) {
  var r = c.rev, o = c.op;
  if (!r || !o || !r.length || !o.length) return null;
  var i = r.length - 1 - (back || 0);
  if (i < 0) return null;
  var rev = r[i].v, opv = o[Math.min(o.length - 1, i)] && o[Math.min(o.length - 1, i)].v;
  if (!(rev > 0) || opv === null || opv === undefined) return null;
  return opv / rev * 100;
}
function scrMarginAvg(c) {
  var vals = [], i;
  for (i = 0; i < 5; i++) { var m = scrMargin(c, i); if (m !== null) vals.push(m); }
  if (vals.length < 3) return null;
  return vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
}
function scrNeverFell(s, years) {
  if (!s || s.length < years + 1) return null;
  for (var i = s.length - years; i < s.length; i++) if (!(s[i].v >= s[i - 1].v)) return 0;
  return 1;
}
// our own 5-year average P/E: the yearly EPS we have, against the price near that year's end
function scrPeAvg(c) {
  if (!c.eps || c.eps.length < 3 || !c.px || c.px.length < 60) return null;
  var pes = [];
  c.eps.forEach(function (e) {
    if (!(e.v > 0)) return;
    // 6.68: the price AT that year's end, not a year later - the old line shifted the whole series forward
    var px = scrPriceNear(c.px, e.t);
    if (px > 0) pes.push(px / e.v);
  });
  if (pes.length < 3) return null;
  return pes.reduce(function (a, b) { return a + b; }, 0) / pes.length;
}
function scrPriceNear(px, ms) {
  var best = null, bestD = Infinity;
  for (var i = 0; i < px.length; i++) { var d = Math.abs(px[i][0] - ms); if (d < bestD) { bestD = d; best = px[i][1]; } }
  return bestD < 90 * 86400000 ? best : null;
}
function scrMa(px, days) {
  if (!px || px.length < days) return null;
  var sum = 0;
  for (var i = px.length - days; i < px.length; i++) sum += px[i][1];
  return sum / days;
}

// ---------------- evaluate one condition for one company ----------------
function scrEval(id, c) {
  var d = SCR_CONDS[id];
  if (!d) return { id: id, state: 'na', kind: 'na', value: null, why_en: 'unknown condition', why_hi: 'अज्ञात शर्त' };
  if (d.kind === 'na') return { id: id, state: 'na', kind: 'na', value: null, why_en: d.why_en, why_hi: d.why_hi };
  var v = null;
  try { v = d.val(c); } catch (e) { v = null; }
  if (v === null || v === undefined || !isFinite(v)) {
    // a hole in THIS company's data, not a condition no free source can answer: marked missing so it can never be
    // counted as a pass, and a company with a hole is not shown as passing
    return { id: id, state: 'na', kind: d.kind, missing: true, value: null, why_en: d.miss_en || 'the data for this check did not arrive for this company', why_hi: d.miss_hi || 'इस कंपनी के लिए इस जाँच का आँकड़ा नहीं आया' };
  }
  // 6.68: a difference of two percentages (margin against its own average, P/E against its average, ROCE against
  // its sector) is compared at 0.01 pp, so floating-point dust from the division cannot turn an exact match into a
  // cross - a company whose margin never moved was failing "margin at least its own 5-year average" by -0.0
  if (d.unit === 'pp') v = Math.round(v * 100) / 100;
  var ok = false;
  try { ok = !!d.test(v); } catch (e) { ok = false; }
  // 6.68: a growth check answered over a shorter span than asked for is approximate, and the row says the span
  var span = 0;
  if (d.want && d.span) { try { var y = d.span(c); if (y && y < d.want) span = y; } catch (e) { span = 0; } }
  var noteEn = d.note_en, noteHi = d.note_hi;
  // 6.69: a check that compares two numbers shows both of them ("1,450.00 vs 1,300.00"), so the row is not a bare
  // difference that reads like a price
  var pairText = '';
  if (d.pair) {
    try {
      var pr = d.pair(c);
      if (pr && isFinite(pr[0]) && isFinite(pr[1])) pairText = scrFmt(pr[0], d.pairUnit === undefined ? d.unit : d.pairUnit) + ' vs ' + scrFmt(pr[1], d.pairUnit === undefined ? d.unit : d.pairUnit);
    } catch (e) { pairText = ''; }
  }
  if (d.detail) { try { var det = d.detail(c); if (det) noteEn = det; } catch (e) { } }
  if (span) {
    noteEn = 'over ' + span + ' years, the longest statement Upstox has for this company (the check asks for ' + d.want + ')';
    noteHi = 'इस कंपनी के लिए Upstox के पास सिर्फ़ ' + span + ' साल के ब्यौरे हैं, इसलिए ' + span + ' साल की वृद्धि (जाँच ' + d.want + ' साल माँगती है)';
  }
  return { id: id, state: ok ? 'pass' : 'fail', kind: d.kind, value: v, approx: d.kind === 'approx' || !!span, note_en: noteEn, note_hi: noteHi, unit: d.unit, pairText: pairText };
}

/* 6.88: which Upstox fundamentals endpoints a set of checks actually needs. The market scan used to read only the
 * yearly statement, key ratios and the balance sheet, so every check fed by quarterly results, cash flow or the
 * shareholding came back empty for every company - not because Upstox lacks the data, but because the app never asked
 * for it. The scan now asks for exactly what the chosen screen needs: five endpoints for Quality + Growth, six for
 * Stricter, and never one it will not read. */
var SCR_COND_ENDS = {
  mcap: ['income-statement'], sales5: ['income-statement'], profit5: ['income-statement'], sales3: ['income-statement'],
  profit3: ['income-statement'], qsales: ['income-statement-q'], qprofit: ['income-statement-q'],
  opm: ['income-statement'], opm5: ['income-statement'], roce5: ['key-ratios'], roce: ['key-ratios'], roe: ['key-ratios'],
  de: ['balance-sheet'], intcov: ['income-statement'], cfo_np: ['cash-flow'], cfo_pos: ['cash-flow'], cfo_prev: ['cash-flow'],
  promoter: ['share-holdings'], prom_fii_dii: ['share-holdings'], pledged: ['share-holdings'], piotroski: ['income-statement', 'balance-sheet'],
  pe_hist: ['income-statement', 'key-ratios'], peg: ['key-ratios', 'income-statement'], pe_or_peg: ['key-ratios', 'income-statement'],
  pe: ['income-statement'], dma200: [], dma50: [], neverfell_sales3: ['income-statement'], neverfell_profit3: ['income-statement'], roce_sector: ['key-ratios']
};
var SCR_ALL_ENDS = ['income-statement', 'income-statement-q', 'cash-flow', 'key-ratios', 'share-holdings', 'balance-sheet'];
function scrEndsFor(ids) {
  var want = {}, out = [];
  (ids || []).forEach(function (id) { (SCR_COND_ENDS[id] || SCR_ALL_ENDS).forEach(function (e) { if (!want[e]) { want[e] = 1; out.push(e); } }); });
  // keep the canonical order so a cached context is built the same way every time
  return SCR_ALL_ENDS.filter(function (e) { return want[e]; });
}

// how many of the 33 checks in his two lists can actually run
function scrCoverage() {
  var seen = {}, total = 0, solid = 0, approx = 0, na = 0;
  SCR_PRESETS[0].ids.concat(SCR_PRESETS[1].ids).forEach(function (id) {
    total++;
    var k = (SCR_CONDS[id] || {}).kind;
    if (k === 'approx') approx++; else if (k === 'na') na++; else solid++;
  });
  return { total: total, solid: solid, approx: approx, na: na, seen: seen };
}
function scrPresetCoverage(p) {
  var solid = 0, approx = 0, na = 0;
  p.ids.forEach(function (id) { var k = (SCR_CONDS[id] || {}).kind; if (k === 'approx') approx++; else if (k === 'na') na++; else solid++; });
  return { total: p.ids.length, solid: solid, approx: approx, na: na };
}
// a row passes only when every checkable condition passed, and it says how many could not be checked
function scrRowResult(row, ids) {
  var pass = 0, fail = 0, na = 0, approx = 0, missing = 0, score = 0;
  row.checks = ids.map(function (id) {
    var r = scrEval(id, row.ctx);
    if (r.state === 'na') { na++; if (r.missing) missing++; } else if (r.state === 'pass') pass++; else fail++;
    if (r.approx && r.state !== 'na') approx++;
    return r;
  });
  row.pass = pass; row.fail = fail; row.na = na; row.approx = approx; row.missing = missing;
  row.checked = pass + fail;
  // 6.30: a condition no free source can answer (pledged, Piotroski, 5Y average ROCE, interest cover) is a dash on
  // every company and does not block a pass. A condition that could not be checked for THIS company does block it:
  // a company must never pass because its data quietly failed to arrive.
  row.qualified = (fail === 0 && pass > 0 && missing === 0);
  score = (row.ctx.r.ROCE || 0) + (scrGrowth(row.ctx.rev, 3) || 0) + (scrGrowth(row.ctx.np, 3) || 0);
  row.score = score;
  return row;
}

// ---------------- reading the Upstox payloads ----------------
function scrCtxFrom(raw) {
  var inc = raw.inc || {}, incq = raw.incq || {}, cf = raw.cf || {}, rat = raw.rat || [], hold = raw.hold || [], bs = raw.bs || {};
  var pick = function (list, cat) {
    var row = (list || []).filter(function (x) { return String(x.category || '').toLowerCase() === cat; })[0];
    return scrSeries(row && row.history);
  };
  var r = {}, rSector = {};
  (rat || []).forEach(function (x) {
    var n = String(x.name || '').toUpperCase();
    var cv = scrNum(x.company_value), sv = scrNum(x.sector_value);
    if (n === 'P/E') { r['P/E'] = cv; rSector['P/E'] = sv; }
    else if (n === 'P/B') { r['P/B'] = cv; rSector['P/B'] = sv; }
    else if (n === 'ROA') { r.ROA = cv; rSector.ROA = sv; }
    else if (n === 'ROE') { r.ROE = cv; rSector.ROE = sv; }
    else if (n === 'ROCE') { r.ROCE = cv; rSector.ROCE = sv; }
    else if (n === 'EV/EBITDA') { r['EV/EBITDA'] = cv; rSector['EV/EBITDA'] = sv; }
  });
  // 6.68: Upstox's share-holdings feed names its categories promoters / fii / other_dii / mutual_funds /
  // retail_and_other. There is no "dii" row and no "public" row in it at all, so the old mapping left DII empty for
  // every company, the Promoter + FII + DII check could never run, and - because a blank check blocks a pass - the
  // Stricter preset could never pass anything. DII is domestic institutions: mutual funds plus other domestic
  // institutions, the two rows screener.in adds up. Public is retail and other.
  var h = { promoters: null, fii: null, dii: null, public: null };
  var diiSum = 0, diiSeen = 0;
  (hold || []).forEach(function (x) {
    var cat = String(x.category || '').toLowerCase(), last = scrLast(scrSeries(x.history));
    if (last === null) return;
    if (cat === 'promoters') h.promoters = last;
    else if (cat === 'fii') h.fii = last;
    else if (cat === 'other_dii' || cat === 'mutual_funds' || cat === 'dii') { diiSum += last; diiSeen = 1; }
    else if (cat === 'public' || cat === 'retail_and_other') h.public = last;
  });
  if (diiSeen) h.dii = diiSum;
  var bsh = (bs.history || []).slice().sort(function (a, b) { return (scrPeriodMs(a.period) || 0) - (scrPeriodMs(b.period) || 0); });
  var lastBs = bsh[bsh.length - 1] || {};
  // EPS - Basic from the full statement, yearly
  var epsRow = ((inc.full_statement) || []).filter(function (x) { return /^EPS\s*-\s*Basic/i.test(String(x.particular || '')); })[0];
  return {
    rev: pick(inc.income_statement, 'revenue'), op: pick(inc.income_statement, 'operating_profit'), np: pick(inc.income_statement, 'net_profit'),
    qrev: pick(incq.income_statement, 'revenue'), qnp: pick(incq.income_statement, 'net_profit'),
    cfo: pick(cf.cash_flow, 'operating'),
    eps: scrSeries(epsRow && epsRow.history),
    r: r, rSector: rSector, h: h,
    assets: scrNum(lastBs.total_asset), liab: scrNum(lastBs.total_liability),
    price: 0, ma50: null, ma200: null, px: []
  };
}

// ---------------- 6.86: a company that is not trading is not screened ----------------
// He said it plainly: "Those company that are desisted on 0 value not trading must not get in screener". The evidence
// is the app's own copy of the exchanges' instrument master (NSE_EQ and BSE_EQ equities, refreshed weekly, with its own
// as-of date): an ISIN that is not in it is not trading on either exchange, whatever its old price on the device says.
// A company that IS in it but has no price anywhere - no last price and no moving average from its price history - is
// not trading either, and a price of zero is not a value to screen on. When the master has not loaded the test cannot
// be made, so nothing is dropped and the screen says so.
var SCR_LIVE = { ready: false, err: '', set: null, asOf: '', n: 0, busy: null };
function scrLiveSet() {
  if (SCR_LIVE.ready || SCR_LIVE.err) return Promise.resolve(SCR_LIVE);
  if (SCR_LIVE.busy) return SCR_LIVE.busy;
  SCR_LIVE.busy = Promise.resolve((window.StockList && window.StockList.load) ? window.StockList.load() : null).then(function (SL) {
    var all = (SL && SL.allRows && SL.allRows()) || [];
    var set = {};
    all.forEach(function (r) { var isin = String((r && r[2]) || '').toUpperCase(); if (/^IN[A-Z0-9]{9}\d$/.test(isin)) set[isin] = 1; });
    SCR_LIVE.busy = null;
    if (Object.keys(set).length < 500) { SCR_LIVE.err = bi('the exchange list did not load', 'एक्सचेंज की सूची नहीं खुली'); return SCR_LIVE; }
    var st = SL.status ? SL.status() : null;
    SCR_LIVE.set = set; SCR_LIVE.n = Object.keys(set).length; SCR_LIVE.asOf = (st && st.meta && st.meta.asOf) || '';
    SCR_LIVE.ready = true;
    return SCR_LIVE;
  }, function () { SCR_LIVE.busy = null; SCR_LIVE.err = bi('the exchange list did not load', 'एक्सचेंज की सूची नहीं खुली'); return SCR_LIVE; });
  return SCR_LIVE.busy;
}
// pure: set = the master's ISINs (or null when it could not be read), ctx = what was read for the company (or null)
function scrLiveVerdict(isin, ctx, set) {
  if (set && Object.keys(set).length) {
    if (!set[String(isin || '').toUpperCase()]) return { keep: false, why: 'not-listed' };
  }
  if (ctx && !(+ctx.price > 0) && !(+ctx.ma50 > 0) && !(+ctx.ma200 > 0)) return { keep: false, why: 'not-trading' };
  return { keep: true, why: '' };
}
function scrLiveKeep(item, ctx) {
  var v = scrLiveVerdict(item && item.isin, ctx || null, SCR_LIVE.ready ? SCR_LIVE.set : null);
  return v.keep;
}
function scrLeftOutLine(n) {
  return bi(n + ' left out: not listed on the exchange, or not trading', n + ' हटाई गईं: एक्सचेंज पर सूचीबद्ध नहीं, या ट्रेड नहीं हो रहीं');
}

/* ---------------- 7.03: the list is the one the app already holds ----------------
 * He was asked twice for his holdings and did not send them, because the app already has them: the Equity Stocks panel
 * draws every share with its name, its NSE symbol and its count. So the Screener reads S.holdings, the same list that
 * panel draws, and resolves each row against the app's own exchange list - the NSE symbol first, the ISIN second.
 *
 * The rule: nothing is dropped in silence. A holding that matches neither is not screened, and it is named on the
 * coverage line with the reason, so a wrong row in the portfolio reads as a name instead of disappearing. Until 7.02
 * a holding without an ISIN was skipped without a word, which is how 33 of his rows went missing from every run.
 */
var SCR_HOLD = { ready: false, busy: null, tried: false, n: 0, companies: 0, bySym: 0, byIsin: 0, dup: 0, unmatched: [], list: [] };
var SCR_ISIN_RE = /^IN[A-Z0-9]{9}\d$/;

function scrHoldStockList() {
  return (window.StockList && window.StockList.load) ? window.StockList.load() : Promise.resolve(null);
}
// one pass over the app's own exchange list -> three plain lookups, so 651 holdings do not cost 651 scans of 6,000 rows
var SCR_HOLD_IDX = { SL: null, sym: null, isin: null, code: null };
function scrHoldIndex(SL) {
  if (SCR_HOLD_IDX.SL === SL && SCR_HOLD_IDX.sym) return SCR_HOLD_IDX;
  var sym = {}, isin = {}, code = {};
  var rows = (SL && SL.allRows && SL.allRows()) || [];
  rows.forEach(function (r) {
    if (!r) return;
    if (r[0]) sym[String(r[0]).toUpperCase()] = r;
    if (r[4]) sym[String(r[4]).toUpperCase()] = r;
    if (r[2]) isin[String(r[2]).toUpperCase()] = r;
    if (r[3]) code[String(r[3]).toUpperCase()] = r;
  });
  SCR_HOLD_IDX = { SL: SL, sym: sym, isin: isin, code: code };
  return SCR_HOLD_IDX;
}
// one name -> the app's own listing for it, or null. The bundled exchange list first, Core's index as the fallback.
function scrHoldFind(SL, v) {
  var s = String(v || '').trim().toUpperCase().replace(/\.(NS|BO)$/, '').replace(/^(NSE|BSE):/, '').replace(/-EQ$|-BE$/, '');
  if (!s) return null;
  if (SL && SL.allRows) {
    var I = scrHoldIndex(SL), r = I.isin[s] || I.sym[s] || I.code[s];
    if (r) return { isin: String(r[2] || '').toUpperCase(), nse: String(r[0] || ''), name: String(r[1] || '') };
  }
  if (window.Core && Core.listedInfo) {
    var li = null;
    try { li = Core.listedInfo(s); } catch (e) { li = null; }
    if (li && li.isin) return { isin: String(li.isin).toUpperCase(), nse: String(li.nse || ''), name: String(li.name || '') };
  }
  return null;
}
// pure: one holding -> { symbol, name, isin, match: 'symbol' | 'isin' | '', why }. Symbol first, ISIN second.
function scrHoldOne(SL, h) {
  var rawSym = String((h && h.symbol) || '');
  var sym = C.cleanSymbol ? C.cleanSymbol(rawSym) : rawSym;
  if (SCR_ISIN_RE.test(String(sym || '').toUpperCase())) sym = '';   // an ISIN is never a symbol
  var own = String((h && h.isin) || '').toUpperCase().trim();
  var ownIsin = SCR_ISIN_RE.test(own) ? own : '';
  var nm = String((h && h.name) || '') || sym || ownIsin;
  if (sym) {
    var a = scrHoldFind(SL, sym);
    if (a && SCR_ISIN_RE.test(a.isin)) return { symbol: a.nse || sym, name: a.name || nm, isin: a.isin, match: 'symbol', why: '' };
  }
  if (ownIsin) {
    var b = scrHoldFind(SL, ownIsin);
    if (b && SCR_ISIN_RE.test(b.isin)) return { symbol: b.nse || sym, name: b.name || nm, isin: b.isin, match: 'isin', why: '' };
    // a well-formed ISIN the list has not caught up with is still a real key for the fundamentals call
    return { symbol: sym, name: nm, isin: ownIsin, match: 'isin', why: '' };
  }
  return { symbol: sym, name: nm, isin: '', match: '', why: sym ? 'noMatch' : 'noSymbol' };
}
// every share the app holds -> the companies to screen, and the ones that could not be matched, named
function scrHoldScan(SL) {
  var list = (S && S.holdings) || [];
  var out = [], seen = {}, unmatched = [], n = 0, bySym = 0, byIsin = 0, dup = 0;
  list.forEach(function (h) {
    if (!h || h.type !== 'stock') return;
    n++;
    var one = scrHoldOne(SL, h);
    if (!one.match) { unmatched.push(one); return; }
    if (one.match === 'symbol') bySym++; else byIsin++;
    if (seen[one.isin]) { dup++; return; }
    seen[one.isin] = 1;
    out.push({ isin: one.isin, symbol: one.symbol, name: one.name, exchange: (h.exchange || 'NSE') });
  });
  SCR_HOLD = { ready: true, busy: null, tried: true, n: n, companies: out.length, bySym: bySym, byIsin: byIsin, dup: dup, unmatched: unmatched, list: out };
  return out;
}
// the list is read on each render; while a run is going the snapshot it started with is reused, so a run cannot change
// its own companies half way through
function scrHoldings() {
  if (SCR_STATE.running && SCR_HOLD.ready) return SCR_HOLD.list;
  var SL = (window.StockList && window.StockList.ready && window.StockList.ready()) ? window.StockList : null;
  return scrHoldScan(SL);
}
function scrHoldEnsure() {
  if (SCR_HOLD.ready || SCR_HOLD.busy || SCR_HOLD.tried) return SCR_HOLD.busy;
  SCR_HOLD.tried = true;
  SCR_HOLD.busy = scrHoldStockList().then(function (SL) {
    SCR_HOLD.busy = null; scrHoldScan(SL);
    if (!SCR_STATE.running) renderScreener();
  }, function () {
    SCR_HOLD.busy = null; scrHoldScan(null);
    if (!SCR_STATE.running) renderScreener();
  });
  return SCR_HOLD.busy;
}
// the names of the holdings that could not be matched, each with its own reason
function scrHoldNames(list, lang) {
  var hi = lang === 'hi';
  var names = (list || []).map(function (u) {
    var nm = String(u.name || ''), sy = String(u.symbol || '');
    var tail = u.why === 'noSymbol' ? bi('no symbol or ISIN', 'न सिंबल न ISIN') : (u.why === 'noMatch' ? bi('not in the exchange list', 'एक्सचेंज सूची में नहीं') : '');
    return (nm || sy || bi('a holding with no name', 'बिना नाम की होल्डिंग')) + (sy && sy !== nm ? ' (' + sy + ')' : '') + (tail ? (hi ? ' - ' : ' - ') + tail : '');
  });
  var max = 6, head = names.slice(0, max);
  return head.join(' · ') + (names.length > head.length ? ' · +' + (names.length - head.length) + bi(' more', ' और') : '');
}
function scrHoldLineHtml() {
  // 7.03: read the app's list on every render, so a holding added a moment ago is on this line without a reload
  if (window.StockList && window.StockList.ready && window.StockList.ready()) scrHoldings();
  if (!SCR_HOLD.ready) {
    scrHoldEnsure();
    return '<div class="hint scr-holdline">' + bi('Reading the holdings already in this app…', 'इस ऐप में मौजूद होल्डिंग्स पढ़ी जा रही हैं…') + '</div>';
  }
  var H = SCR_HOLD;
  if (!H.n) return '<div class="hint scr-holdline">' + bi('This app has no share holdings yet, so there is nothing to screen.', 'इस ऐप में अभी कोई शेयर होल्डिंग नहीं है, इसलिए स्क्रीन करने को कुछ नहीं है।') + '</div>';
  var x = '<div class="small scr-holdline"><b>' + esc(bi(
    H.n + ' share holdings in the app · ' + H.companies + (H.companies === 1 ? ' company matched' : ' companies matched') + ', ' + H.bySym + ' on the NSE symbol and ' + H.byIsin + ' on the ISIN' + (H.dup ? ' · ' + H.dup + ' repeated a company already counted' : ''),
    'ऐप में ' + H.n + ' शेयर होल्डिंग्स · ' + H.companies + ' कंपनियाँ मिलीं, ' + H.bySym + ' NSE सिंबल से और ' + H.byIsin + ' ISIN से' + (H.dup ? ' · ' + H.dup + ' पहले से गिनी कंपनी दोहराई' : ''))) + '</b></div>';
  if (H.unmatched.length) {
    x += '<div class="small warn-t scr-holdmiss">' + esc(bi(
      H.unmatched.length + (H.unmatched.length === 1 ? ' holding' : ' holdings') + ' could not be matched to a listed company, so ' + (H.unmatched.length === 1 ? 'it is' : 'they are') + ' not screened: ' + scrHoldNames(H.unmatched, 'en'),
      H.unmatched.length + ' होल्डिंग्स किसी सूचीबद्ध कंपनी से नहीं मिलीं, इसलिए ' + (H.unmatched.length === 1 ? 'वह स्क्रीन नहीं हुई' : 'वे स्क्रीन नहीं हुईं') + ': ' + scrHoldNames(H.unmatched, 'hi'))) + '</div>';
  } else {
    x += '<div class="hint">' + esc(bi('Every share holding matched a listed company, so every one is screened.', 'हर शेयर होल्डिंग किसी सूचीबद्ध कंपनी से मिली, इसलिए हर एक स्क्रीन हो रही है।')) + '</div>';
  }
  return x;
}
function scrRun() {
  if (SCR_STATE.running) return;
  if (SCR_STATE.scope !== 'mine') { SCR_STATE.rows = []; return scrMarketScan(); }   // 6.78: market / all NSE
  if (SCR_STATE.preset === 'custom') return scrCustomRun();
  // 6.86: the exchange list decides first - a company that is not trading is not screened at all
  if (!SCR_LIVE.ready && !SCR_LIVE.err) return scrLiveSet().then(function () { scrRun(); });
  var allHold = scrHoldings();
  var list = allHold.filter(function (one) { return scrLiveKeep(one, null); });
  SCR_STATE.leftOut = allHold.length - list.length;
  var P = SCR_PRESETS.filter(function (p) { return p.id === SCR_STATE.preset; })[0] || SCR_PRESETS[0];
  SCR_STATE.err = ''; SCR_STATE.note = ''; SCR_STATE.rows = []; SCR_STATE.open = {}; SCR_STATE.groups = {};
  // 7.03: the app's own list decides what is screened, and a holding that could not be matched is named below the run
  // button, never swallowed here
  if (!list.length) { SCR_STATE.err = bi(SCR_HOLD.n + ' share holdings are in this app and none of them could be matched to a listed company, so there is nothing to screen. The coverage line names each one.', SCR_HOLD.n + ' शेयर होल्डिंग्स इस ऐप में हैं और कोई भी किसी सूचीबद्ध कंपनी से नहीं मिली, इसलिए स्क्रीन करने को कुछ नहीं है। कवरेज लाइन हर एक का नाम बताती है।'); renderScreener(); return; }
  if (!window.Upstox || !window.Upstox.hasToken()) { SCR_STATE.err = bi('The Upstox token is locked or not saved, so the fundamentals cannot be read. Open API keys and unlock it first.', 'Upstox टोकन लॉक है या सहेजा नहीं गया, इसलिए बुनियादी आँकड़े नहीं पढ़े जा सकते। पहले API keys खोलकर टोकन अनलॉक करें।'); renderScreener(); return; }
  SCR_STATE.running = true; SCR_STATE.done = 0; SCR_STATE.total = list.length; SCR_STATE.at = Date.now();
  renderScreener();
  var out = [];
  var step = function (i) {
    if (i >= list.length) {
      out.forEach(function (row) { scrRowResult(row, P.ids); });
      SCR_STATE.rows = out; SCR_STATE.running = false; SCR_STATE.at = Date.now();
      if (P.mode === 'rank') out.sort(function (a, b) { return (b.qualified - a.qualified) || (b.score - a.score); });
      scrSaveLast(); renderScreener();
      return;
    }
    var one = list[i];
    scrFetchOne(one, scrEndsFor(P.ids)).then(function (row) {
      scrRowResult(row, P.ids);   // 6.78: scored BEFORE it is drawn - an unscored row printed "undefined/undefined"
      out.push(row);
    }, function (e) {
      out.push({ symbol: one.symbol, name: one.name, isin: one.isin, failed: true, why: (e && e.kind) || 'err', reason: scrErrText(e), ctx: scrEmptyCtx() });
    }).then(function () {
      SCR_STATE.done = i + 1; SCR_STATE.rows = out.slice(); renderScreener();
      setTimeout(function () { step(i + 1); }, 220);   // be gentle with the API: one company at a time
    });
  };
  step(0);
}
function scrEmptyCtx() { return scrCtxFrom({}); }
// 6.78: "not read" alone tells him nothing and reads like a broken app. The badge names the actual reason.
function scrWhyShort(why) {
  if (why === 'token') return bi('token refused', 'टोकन अस्वीकार');
  if (why === 'rate') return bi('rate limit', 'सीमा पूरी');
  if (why === 'empty') return bi('no fundamentals', 'आँकड़े नहीं');
  return bi('could not read', 'नहीं पढ़ा');
}
function scrErrText(e) {
  var k = e && e.kind;
  if (k === 'token') return bi('Upstox did not accept the token', 'Upstox ने टोकन स्वीकार नहीं किया');
  if (k === 'rate') return bi('Upstox rate limit reached', 'Upstox की सीमा पूरी हो गई');
  if (k === 'empty') return bi('Upstox has no fundamentals for this ISIN', 'इस ISIN के लिए Upstox के पास बुनियादी आँकड़े नहीं हैं');
  return bi('the fundamentals could not be read', 'बुनियादी आँकड़े नहीं पढ़े जा सके');
}
function scrFetchOne(one, ends) {
  // one reader for both paths: his holdings and the market scan ask Upstox the same questions
  return scrQuoteCtx(one, ends || SCR_ALL_ENDS).then(function (ctx) {
    return { symbol: one.symbol, name: one.name, isin: one.isin, ctx: ctx };
  });
}
function scrLoadPrices(sym) {
  if (!sym || !window.DP || !DP.yahoo) return Promise.resolve([]);
  return DP.yahoo('/v8/finance/chart/' + encodeURIComponent(sym) + '?range=5y&interval=1d').then(function (t) {
    var q = C.parseYahooChart(t);
    return (q && q.series) || [];
  }, function () { return []; });
}

// ---------------- the screen ----------------
function scrFmt(v, unit) {
  if (v === null || v === undefined || !isFinite(v)) return '—';
  var n = Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1);
  if (unit === '%' || unit === 'pp') return n + '%';
  if (unit === 'x') return n + 'x';
  if (unit === 'Cr') return '₹' + C.fmtNum(v, 0) + ' Cr';
  if (unit === '₹') return '₹' + C.fmtNum(v, 2);
  return n;
}
function scrStateIcon(state) { return state === 'pass' ? '✓' : (state === 'fail' ? '✗' : '—'); }
/* 6.88: for every check in the screen, how many companies it could be computed for and why not for the rest. This is
 * the table he asked for, printed on the screen from his own scan, so no check can be quietly empty again. */
function scrCheckCoverage(rows, ids) {
  return (ids || []).map(function (id) {
    var d = SCR_CONDS[id] || {};
    var got = 0, na = 0, why = {};
    (rows || []).forEach(function (r) {
      var ck = null;
      (r.checks || []).forEach(function (x) { if (x && x.id === id) ck = x; });
      if (!ck) return;
      if (ck.state === 'na') {
        na++;
        var w = ck.why_en || d.miss_en || d.why_en || 'the data for this check did not arrive';
        why[w] = (why[w] || 0) + 1;
      } else got++;
    });
    var top = Object.keys(why).sort(function (a, b) { return why[b] - why[a]; })[0] || '';
    return { id: id, en: d.en || id, hi: d.hi || d.en || id, got: got, na: na, why: top, whyN: top ? why[top] : 0 };
  });
}
function scrCoverageTableHtml(rows, ids) {
  var n = (rows || []).length;
  if (!n) return '';
  var cov = scrCheckCoverage(rows, ids);
  var structIds = {};
  (ids || []).forEach(function (id) { if ((SCR_CONDS[id] || {}).kind === 'na') structIds[id] = 1; });
  var x = '<div class="mt"><div class="small"><b>' + esc(bi('Per check, over ' + n + ' companies', n + ' कंपनियों पर, हर जाँच')) + '</b> <span class="muted">' + esc(bi('how many it could be computed for', 'कितनी के लिए निकाली जा सकी')) + '</span></div>';
  x += cov.map(function (c) {
    var d = SCR_CONDS[c.id] || {};
    var struct = !!structIds[c.id];
    var got = struct ? 0 : c.got;
    var pct = Math.round((got / n) * 100);
    var cls = struct ? 'x' : (c.na && got < n ? 'a' : 's');
    var why = struct ? bi(d.why_en || 'no free source can answer this check', d.why_hi || 'मुफ़्त आँकड़ों से यह जाँच नहीं हो सकती')
      : (c.na && got < n ? (c.why || bi('the data did not arrive for ' + c.na + ' companies', c.na + ' कंपनियों का आँकड़ा नहीं मिला')) : '');
    return '<div class="scr-crow"><div class="scr-cname">' + esc(bi(c.en, c.hi)) + '</div>'
      + '<div class="scr-meter"><i class="' + cls + '" style="width:' + pct + '%"></i></div>'
      + '<div class="scr-frac"><b>' + got + '</b>/' + n + '</div>'
      + (why ? '<div class="scr-cwhy">' + esc(why) + '</div>' : '') + '</div>';
  }).join('');
  return x + '</div>';
}
// 6.90: the card counts what the run actually found, from the same rows the table below is built from. It must be
// impossible for the card to say a check ran when the table says it could not be computed for a single company.
function scrRunCoverage(rows, ids) {
  var n = (rows || []).length, all = 0, some = 0, none = 0, struct = 0, partial = [], dead = [], gap = 0, structList = [];
  var structIds = {};
  (ids || []).forEach(function (id) { if ((SCR_CONDS[id] || {}).kind === 'na') structIds[id] = 1; });
  scrCheckCoverage(rows, ids).forEach(function (c) {
    if (structIds[c.id]) { struct++; structList.push(c); return; }   // no free source can answer it: not "ran", not a data failure
    if (n > 0 && c.got === n) all++;
    else if (c.got > 0) { some++; partial.push(c); }
    else { none++; dead.push(c); }
  });
  // companies with at least one check their own data could not answer; the structural four are not their fault
  (rows || []).forEach(function (r) {
    var hit = (r.checks || []).some(function (x) { return x && !structIds[x.id] && x.state === 'na'; });
    if (hit) gap++;
  });
  return { n: n, total: (ids || []).length, all: all, some: some, none: none, struct: struct, structList: structList, partial: partial, dead: dead, gap: gap };
}
function scrCovNames(list, lang, max) {
  var names = (list || []).map(function (c) { return lang === 'hi' ? (c.hi || c.en) : c.en; });
  var head = names.slice(0, max || 3);
  return head.join(', ') + (names.length > head.length ? ' +' + (names.length - head.length) : '');
}
function scrRunCoverageHtml(rows, ids) {
  var c = scrRunCoverage(rows, ids);
  if (!c.n) return '';
  var rowsAll = rows || [];
  var passAll = rowsAll.filter(function (r) { return r && r.qualified; }).length;
  var noneAll = rowsAll.filter(function (r) { return r && !(typeof r.checked === 'number' && r.checked > 0); }).length;
  var noPrice = rowsAll.filter(function (r) { return r && r.qualified && !(r.ctx && +r.ctx.price > 0); }).length;
  var seg = function (n, cls) { return n > 0 ? '<i class="' + cls + '" style="width:' + (Math.round((n / c.total) * 1000) / 10) + '%"></i>' : ''; };
  // 6.95: the same counts, as one bar you read in a glance, with the colours keyed underneath and every name kept
  var x = '<div class="scr-covtop-row">' + chartDonut([
      { n: c.all, cls: 's', label: bi('ran for every company', 'सभी कंपनियों पर चलीं') },
      { n: c.some, cls: 'a', label: bi('ran for some only', 'सिर्फ़ कुछ पर चलीं') },
      { n: c.none, cls: 'n', label: bi('ran for none', 'किसी पर नहीं चलीं') },
      { n: c.struct, cls: 'x', label: bi('no free source can answer', 'मुफ़्त आँकड़ों से नहीं') }
    ], 64) + '<div class="scr-covkey-wrap">';
  x += '<div class="scr-covkey">'
    + '<span><i class="s"></i><b>' + c.all + '</b> ' + esc(bi('ran for every company', 'सभी कंपनियों पर चलीं')) + '</span>'
    + '<span><i class="a"></i><b>' + c.some + '</b> ' + esc(bi('ran for some only', 'सिर्फ़ कुछ पर चलीं')) + '</span>'
    + '<span><i class="n"></i><b>' + c.none + '</b> ' + esc(bi('ran for none', 'किसी पर नहीं चलीं')) + '</span>'
    + '<span><i class="x"></i><b>' + c.struct + '</b> ' + esc(bi('no free source can answer', 'मुफ़्त आँकड़ों से नहीं')) + '</span>'
    + '</div></div></div>';
  x += '<div class="scr-stats">'
    + '<div class="scr-stat"><b>' + passAll + '</b><span>' + esc(bi('PASS EVERY CHECK', 'हर जाँच पास')) + '</span></div>'
    + '<div class="scr-stat"><b>' + noneAll + '</b><span>' + esc(bi('NO CHECK POSSIBLE', 'कोई जाँच संभव नहीं')) + '</span></div>'
    + '<div class="scr-stat"><b>' + noPrice + '</b><span>' + esc(bi('WITH A BLANK PRICE', 'भाव खाली')) + '</span></div>'
    + '</div>';
  if (c.struct) x += '<div class="scr-covwhy">' + esc(bi('Not possible, named: ' + scrCovNames(c.structList, 'en', 4), 'संभव नहीं, नाम के साथ: ' + scrCovNames(c.structList, 'hi', 4))) + '</div>';
  if (c.some) x += '<div class="scr-covline">' + esc(bi('Ran for some companies only: ' + c.some + ' — ' + c.partial.map(function (p) { return p.en + ' (' + p.got + ' of ' + c.n + ')'; }).join(', '),
    'सिर्फ़ कुछ कंपनियों पर चलीं: ' + c.some + ' — ' + c.partial.map(function (p) { return (p.hi || p.en) + ' (' + c.n + ' में से ' + p.got + ')'; }).join(', '))) + '</div>';
  if (c.none) x += '<div class="scr-covline">' + esc(bi('Could not be computed for any company: ' + c.none + ' — ' + scrCovNames(c.dead, 'en', 4),
    'किसी भी कंपनी के लिए नहीं निकलीं: ' + c.none + ' — ' + scrCovNames(c.dead, 'hi', 4))) + '</div>';
  if (c.gap) x += '<div class="scr-covline">' + esc(bi(c.gap + ' companies had at least one check their own data could not answer; their row says which',
    c.gap + ' कंपनियों में कम से कम एक जाँच का जवाब उनके अपने आँकड़ों में नहीं था; उनकी पंक्ति में लिखा है')) + '</div>';
  return x;
}
// 6.95: one ring for the whole app. It is only used where there is a whole behind the number - a score out of the
// checks, companies read out of the total, holdings that resolved out of all of them. A plain count, a price or a
// percentage with no denominator stays a plain number; a ring there would say nothing.
function uiRing(pct, label, size) {
  var p = Math.max(0, Math.min(100, Math.round(+pct || 0)));
  return '<span class="ui-ring" style="--p:' + p + '%;--sz:' + (size || 44) + 'px" role="img" aria-label="' + esc(String(label || (p + '%'))) + '"><i>' + esc(String(label || (p + '%'))) + '</i></span>';
}
// 6.95: a score group is an object, not a row with a chevron. The ring is the fraction as an arc, the count is the
// loud line, what it missed is the quiet line, and a check that could not be read is called out in amber.
// 6.97: the four-way split of a run, drawn as a donut. It replaces the stacked bar, whose widths were computed by
// hand and could leave a segment invisible - a 3-of-14 slice that read as empty track under a legend that promised a
// colour. An arc cannot go missing: every non-zero part is drawn, and the counts are printed beside it.
function chartDonut(parts, size) {
  var total = (parts || []).reduce(function (a, p) { return a + (+p.n || 0); }, 0);
  var sz = size || 64, r = (sz / 2) - 5, C = 2 * Math.PI * r, off = 0;
  var x = '<svg class="ui-donut" width="' + sz + '" height="' + sz + '" viewBox="0 0 ' + sz + ' ' + sz + '" role="img" aria-label="' + esc((parts || []).map(function (p) { return p.n + ' ' + (p.label || p.cls); }).join(', ')) + '">';
  x += '<circle cx="' + (sz / 2) + '" cy="' + (sz / 2) + '" r="' + r + '" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="9"/>';
  if (total > 0) {
    (parts || []).forEach(function (p) {
      var n = +p.n || 0;
      if (!(n > 0)) return;                     // a zero is simply not drawn; it is still printed in the key
      var len = (n / total) * C;
      x += '<circle cx="' + (sz / 2) + '" cy="' + (sz / 2) + '" r="' + r + '" fill="none" class="dg-' + p.cls + '" stroke-width="9"'
        + ' stroke-dasharray="' + len.toFixed(2) + ' ' + (C - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '"'
        + ' transform="rotate(-90 ' + (sz / 2) + ' ' + (sz / 2) + ')"/>';
      off += len;
    });
  }
  return x + '</svg>';
}
function scrGroupPct(g) {
  if (!g || g.none || !(g.checked > 0)) return 0;
  return Math.max(0, Math.min(100, Math.round((g.pass / g.checked) * 100)));
}
/* 6.98: the same result, company against company, on one measure: the share of the checks that could actually be run
 * for that company that it passes. Bar length is that share, and the fraction is printed next to the name so the bar
 * is never the only place the number lives. Nothing is recomputed here - these are the same pass/checked numbers the
 * cards above are built from, so a company cannot appear better here than it is there. */
function scrCompareBarsHtml(rows) {
  var list = (rows || []).filter(function (r) {
    return r && !r.failed && typeof r.pass === 'number' && typeof r.checked === 'number' && r.checked > 0;
  }).map(function (r) {
    return { sym: String(r.symbol || r.name || ''), nm: String(r.name || ''), pass: r.pass, checked: r.checked, pct: (r.pass / r.checked) * 100 };
  });
  if (list.length < 2) return '';
  list.sort(function (a, b) { return (b.pct - a.pct) || (b.checked - a.checked) || a.sym.localeCompare(b.sym); });
  var shown = list.slice(0, 12), more = list.length - shown.length;
  var bars = shown.map(function (r) {
    var w = Math.max(1, Math.round(r.pct * 10) / 10);
    return '<div class="cmprow"><span class="cmpsym">' + esc(r.sym) + '</span>'
      + '<span class="cmpbar"><i style="width:' + w + '%"></i></span>'
      + '<b class="cmppc">' + Math.round(r.pct) + '%</b>'
      + '<span class="cmpfr">' + esc(r.pass + '/' + r.checked) + '</span></div>';
  }).join('');
  return '<div class="card cmpc"><b>' + bi('Company against company', 'कंपनी बनाम कंपनी') + '</b>'
    + '<div class="small muted">' + esc(bi('One measure: the share of the checks that could be run for that company that it passes. The fraction after each bar is checks passed / checks that could be run.',
      'एक ही माप: उस कंपनी के लिए जो जाँचें चल सकीं, उनमें से कितनी पास हुईं। हर बार के बाद अंश = पास / चल सकीं।')) + '</div>'
    + '<div class="cmpbars">' + bars + '</div>'
    + '<p class="hint">' + esc(bi('Top ' + shown.length + ' of ' + list.length + ' scored companies' + (more > 0 ? ', ' + more + ' more not drawn' : '') + '. A company with more checks that could not be run is measured on fewer checks, so read the fraction, not only the percentage.',
      'जाँची गई ' + list.length + ' कंपनियों में से ऊपर की ' + shown.length + (more > 0 ? ', ' + more + ' नहीं बनीं' : '') + '। जिस कंपनी की ज़्यादा जाँचें नहीं हो सकीं, वह कम जाँचों पर नापी गई है, इसलिए प्रतिशत के साथ अंश भी देखें।')) + '</p></div>';
}
function scrGroupCardHtml(g, gk, open, top) {
  var pct = scrGroupPct(g);
  var missed = (g.checked > 0) ? (g.checked - g.pass) : 0;
  var naN = (g.rows || []).filter(function (r) { return (typeof r.na === 'number' && r.na > 0); }).length;
  var x = '<button type="button" class="scr-gcard' + (top ? ' top' : '') + (open ? ' open' : '') + '" data-scrgrp="' + esc(gk) + '" aria-expanded="' + open + '">';
  x += '<span class="scr-ring" style="--p:' + pct + '%"><i>' + esc(String(g.pass)) + '<small>/' + esc(String(g.checked)) + '</small></i></span>';
  x += '<span class="scr-gbig">' + esc(scrGroupCount(g.rows.length)) + '</span>';
  x += '<span class="scr-gwho">' + esc(missed > 0 ? bi('missed ' + missed + (missed === 1 ? ' check' : ' checks'), missed + ' \u091c\u093e\u0902\u091a \u091b\u0942\u091f\u0940\u0902') : bi('passed every check we could read', '\u091c\u094b \u091c\u093e\u0902\u091a\u0947\u0902 \u092a\u0922\u093c\u0940 \u091c\u093e \u0938\u0915\u0940\u0902, \u0938\u092c \u092a\u093e\u0938')) + '</span>';
  x += '<span class="scr-gna' + (naN ? '' : ' none') + '">' + esc(naN ? bi(naN + ' with a check we could not read', naN + ' \u0915\u0940 \u090f\u0915 \u091c\u093e\u0902\u091a \u0928\u0939\u0940\u0902 \u092a\u0922\u093c\u0940 \u091c\u093e \u0938\u0915\u0940') : bi('nothing missing', '\u0915\u0941\u091b \u0928\u0939\u0940\u0902 \u091b\u0942\u091f\u093e')) + '</span>';
  x += '<span class="scr-gopen">' + esc(open ? bi('close', '\u092c\u0902\u0926 \u0915\u0930\u0947\u0902') : bi('open', '\u0916\u094b\u0932\u0947\u0902')) + '</span>';
  return x + '</button>';
}
function scrCoverageLine() {
  var c = scrCoverage();
  // 6.90: this line describes what the two screens CAN ask for, so it never says a check "ran" - only a run can.
  return bi('Across both screens, ' + c.solid + ' of ' + c.total + ' checks can be computed from this data · ' + c.approx + ' only approximately · ' + c.na + ' cannot be computed at all',
    'दोनों स्क्रीन मिलाकर, ' + c.total + ' में से ' + c.solid + ' जाँचें इन आँकड़ों से निकल सकती हैं · ' + c.approx + ' सिर्फ़ अनुमान से · ' + c.na + ' बिलकुल नहीं निकल सकतीं');
}
function renderScreener(main) {
  // 7.34: a running screen works in the background. Each company it finishes used to repaint the Screener into the page,
  // so Live calls or any other screen he had moved to was replaced by the Screener. It now paints only while the Screener
  // is the screen in view; its progress is kept and shows the moment he comes back.
  if (typeof tab !== 'undefined' && tab !== 'screener') { scrBgBadge(); return; }
  scrBgBadge();
  main = main || document.getElementById('main');
  if (!main) return;
  scrLoadLast();
  var CUSTOM = SCR_STATE.preset === 'custom' ? scrCustomById(SCR_STATE.customId) : null;
  var P = CUSTOM ? { id: 'custom', en: CUSTOM.name, hi: CUSTOM.name, mode: 'filter', ids: (CUSTOM.rules || []).map(function (r) { return r.id; }) } : (SCR_PRESETS.filter(function (p) { return p.id === SCR_STATE.preset; })[0] || SCR_PRESETS[0]);
  var pc = scrPresetCoverage(P);
  var x = '';
  x += '<div class="card scr-head">';
  x += '<div class="row between"><div><b>' + bi('Screener', 'स्क्रीनर') + '</b><div class="hint">' + bi('Runs your two screener.in formulas and one of ours on the shares this app already holds, from the free Upstox fundamentals data.', 'आपकी दोनों स्क्रीनर.इन कसौटियाँ और हमारी एक, इस ऐप में पहले से मौजूद शेयरों पर, Upstox के मुफ़्त बुनियादी आँकड़ों से।') + '</div></div></div>';
  // 6.78: the scope is the first control, because it decides what the whole screen means
  x += '<div class="row wrap gap mt scr-scopes">' + [['mine', bi('My holdings', 'मेरी होल्डिंग्स')], ['market', bi('Market · Nifty 500', 'बाज़ार · निफ्टी 500')], ['nse', bi('All NSE', 'सारा NSE')]].map(function (sc) {
    return '<button type="button" class="chip scr-scope' + (SCR_STATE.scope === sc[0] ? ' on' : '') + '" data-scrscope="' + sc[0] + '" aria-pressed="' + (SCR_STATE.scope === sc[0]) + '">' + esc(sc[1]) + '</button>';
  }).join('') + '</div>';
  if (SCR_STATE.scope !== 'mine') x += scrMarketCardHtml();
  x += '<div class="row wrap gap mt scr-presets">' + SCR_PRESETS.map(function (p) {
    return '<button type="button" class="chip scr-preset' + (p.id === SCR_STATE.preset ? ' on' : '') + '" data-scrpreset="' + p.id + '" aria-pressed="' + (p.id === SCR_STATE.preset) + '">' + esc(bi(p.en, p.hi)) + '</button>';
  }).join('') + scrCustomList().map(function (sc) {
    return '<button type="button" class="chip scr-preset' + (SCR_STATE.preset === 'custom' && SCR_STATE.customId === sc.id ? ' on' : '') + '" data-scrcustom="' + esc(sc.id) + '">' + esc(sc.name) + '</button>';
  }).join('') + '<button type="button" class="chip scr-new" data-scrnew="1">＋ ' + bi('Customise', 'कस्टमाइज़') + '</button></div>';
  var runLabel = SCR_STATE.running ? bi('Checking…', 'जाँच चल रही है…') : (SCR_STATE.scope === 'mine' ? bi('Run', 'चलाएँ') : bi('Scan now', 'स्कैन करें'));
  x += '<div class="row between mt"><button type="button" class="btn" id="scrRun"' + (SCR_STATE.running || SCR_MKT.busy ? ' disabled' : '') + '>' + runLabel + '</button>' + (SCR_MKT.busy ? '<button type="button" class="btn ghost" id="scrStop">' + bi('Stop', 'रोकें') + '</button>' : '');
  x += '<span class="small muted">' + (SCR_STATE.running ? bi(SCR_STATE.done + ' of ' + SCR_STATE.total + ' companies', SCR_STATE.done + ' में से ' + SCR_STATE.total + ' कंपनियाँ') : (SCR_STATE.at ? bi('Checked ' + scrWhen(SCR_STATE.at), scrWhenHi(SCR_STATE.at) + ' को जाँचा') : bi('Not run yet', 'अभी नहीं चला'))) + '</span></div>';
  // 7.03: the coverage line for the list itself - what the app holds, how it matched, and every name it could not
  if (SCR_STATE.scope === 'mine') x += scrHoldLineHtml();
  x += '</div>';

  // the honest line, always visible: what this screen can and cannot check
  // 6.90: when a run is on screen the card counts that run, from the same rows the table below is built from;
  // before a run it says what the screens CAN check, which is a different sentence and never claims anything ran.
  var runRows = SCR_STATE.rows.length ? SCR_STATE.rows : ((SCR_MKT.busy && SCR_MKT.covRows && SCR_MKT.covRows.length) ? SCR_MKT.covRows : null);
  var runIds = SCR_STATE.rows.length ? scrPresetIds() : ((SCR_MKT.ids && SCR_MKT.ids.length) ? SCR_MKT.ids : scrPresetIds());
  x += '<div class="card scr-cov">';
  if (runRows) x += scrRunCoverageHtml(runRows, runIds);
  else x += '<div class="small"><b>' + esc(scrCoverageLine()) + '</b></div>';
  x += '<div class="hint">' + bi('A dash means the check could not be made. It is never counted as a pass and never hidden. This preset asks ' + P.ids.length + ' conditions: from the free data the app can check ' + pc.solid + ' of them, ' + pc.approx + ' only approximately, and ' + pc.na + ' not at all.',
    'डैश का मतलब है कि जाँच नहीं हो सकी। उसे कभी पास नहीं गिना जाता और कभी छिपाया नहीं जाता। यह कसौटी ' + P.ids.length + ' शर्तें पूछती है: मुफ़्त आँकड़ों से ' + pc.solid + ' जाँची जा सकती हैं, ' + pc.approx + ' सिर्फ़ अनुमान से, और ' + pc.na + ' बिलकुल नहीं।') + '</div>';
  x += '<div class="hint">' + bi('Data: Upstox company fundamentals (income statement, cash flow, key ratios, shareholding) and the app\'s own price history. Not investment advice.', 'आँकड़े: Upstox की कंपनी बुनियादी जानकारी (लाभ-हानि, नकदी प्रवाह, मुख्य अनुपात, शेयरधारिता) और ऐप का अपना भाव इतिहास। यह निवेश की सलाह नहीं है।') + '</div></div>';

  if (CUSTOM) x += scrCustomCardHtml(CUSTOM, SCR_STATE.rows);
  // 6.88: the per-check table for the run that is on screen
  if (SCR_STATE.rows.length) x += scrCoverageTableHtml(SCR_STATE.rows, scrPresetIds());
  if (SCR_STATE.leftOut > 0) x += '<div class="hint">' + esc(scrLeftOutLine(SCR_STATE.leftOut)) + (SCR_LIVE.asOf ? ' · ' + esc(bi('exchange list of ' + SCR_LIVE.asOf, SCR_LIVE.asOf + ' की एक्सचेंज सूची')) : '') + '</div>';
  if (SCR_LIVE.err) x += '<div class="hint">' + esc(bi('Could not check the exchange list, so nothing was left out: ' + SCR_LIVE.err, 'एक्सचेंज सूची नहीं जाँची जा सकी, इसलिए कुछ नहीं हटाया गया: ' + SCR_LIVE.err)) + '</div>';
  if (SCR_STATE.err) x += '<div class="card warn-t" role="alert">' + esc(SCR_STATE.err) + '</div>';

  if (SCR_STATE.rows.length) {
    var rows = SCR_STATE.rows.slice();
    var qualified = rows.filter(function (r) { return r.qualified; });
    if (P.mode === 'rank') rows.sort(function (a, b) { return (b.qualified - a.qualified) || (b.score - a.score); });
    var groups = scrScoreGroups(rows);
    var scored = rows.filter(function (r) { return !(typeof r.checked === 'number' && r.checked > 0) ? false : true; });
    x += '<div class="card"><b>' + bi('By score', 'स्कोर के हिसाब से') + '</b> <span class="small muted">' + (SCR_STATE.scope !== 'mine' ? esc(scrMarketStamp()) + ' · ' : '') + esc(bi(qualified.length + ' of ' + scored.length + ' companies pass all ' + scrPresetIds().length + ' checks · highest score first', scored.length + ' में से ' + qualified.length + ' कंपनियाँ सभी ' + scrPresetIds().length + ' जाँचों में पास · सबसे ऊँचा स्कोर पहले')) + (SCR_STATE.leftOut > 0 ? ' · ' + esc(scrLeftOutLine(SCR_STATE.leftOut)) : '') + '</span>';
    var idx = 0, firstGroup = true;
    x += '<div class="scr-gcards">';
    groups.forEach(function (g) {
      if (g.none) { idx += g.rows.length; return; }
      var gk = 'g_' + g.key;
      var gopen = !!SCR_STATE.groups[gk];
      // 6.95: the best group sits forward, and stays the one that sits forward when the cards stack on a phone
      x += '<div class="scr-gwrap' + (firstGroup ? ' lead' : '') + '">' + scrGroupCardHtml(g, gk, gopen, firstGroup);
      firstGroup = false;
      if (gopen) x += '<div class="scr-grows">' + g.rows.map(function (r) { r.inGroup = 1; return scrRowHtml(r, idx++, P); }).join('') + '</div>';
      else idx += g.rows.length;
      x += '</div>';
    });
    x += '</div>';
    if (!scored.length) x += '<div class="hint mt">' + bi('No company could be scored in this preset. That is a result, not an error.', 'इस कसौटी में कोई कंपनी जाँची नहीं जा सकी। यह भी नतीजा है, गड़बड़ नहीं।') + '</div>';
    x += '</div>';
    x += scrCompareBarsHtml(rows);   // 6.98: the comparison bars
    // 6.87: a company with no applicable check is not a zero score - it gets its own group, named for what happened
    var noneG = groups.filter(function (g) { return g.none; })[0];
    if (noneG) {
      var nk = 'g_none';
      var nopen = !!SCR_STATE.groups[nk];
      x += '<div class="scr-gwrap ghost"><button type="button" class="scr-gcard ghost' + (nopen ? ' open' : '') + '" data-scrgrp="' + nk + '" aria-expanded="' + nopen + '"><span class="scr-ring ghost"><i>-</i></span><span class="scr-gbig">' + esc(scrGroupCount(noneG.rows.length)) + '</span><span class="scr-gwho">' + esc(bi('no check could be made', 'कोई जाँच नहीं हो सकी')) + '</span><span class="scr-gna none">' + esc(bi('neither a pass nor a fail', 'न पास न फेल')) + '</span><span class="scr-gopen">' + esc(nopen ? bi('close', 'बंद करें') : bi('open', 'खोलें')) + '</span></button>';
      x += '<div class="hint">' + bi('No check could be made for these companies, so they are neither a pass nor a fail. Open one to see what was missing.', 'इन कंपनियों के लिए कोई जाँच नहीं हो सकी, इसलिए ये न पास हैं न फेल। किसी को खोलकर देखें कि क्या नहीं मिला।') + '</div>';
      if (nopen) x += noneG.rows.map(function (r) { r.inGroup = 1; return scrRowHtml(r, idx++, P); }).join('');
      x += '</div>';
    }
  }
  main.innerHTML = x;
  var runBtn = document.getElementById('scrRun');
  if (runBtn) runBtn.onclick = function () { if (SCR_STATE.scope !== 'mine') { scrMarketScan().then(function () { scrMarketRun(); }); } else scrRun(); };
  var stopBtn = document.getElementById('scrStop');
  if (stopBtn) stopBtn.onclick = function () { SCR_MKT.stop = true; toast(bi('Stopping after the current batch', 'मौजूदा बैच के बाद रुकेगा')); };
  Array.prototype.forEach.call(document.querySelectorAll('[data-scrscope]'), function (b) {
    b.onclick = function () {
      SCR_STATE.scope = b.getAttribute('data-scrscope'); SCR_STATE.rows = []; SCR_STATE.err = ''; SCR_STATE.at = 0;
      if (SCR_STATE.scope !== 'mine') { scrMarketRun(); return; }
      renderScreener();
    };
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-scrcustom]'), function (b) {
    b.onclick = function () { SCR_STATE.preset = 'custom'; SCR_STATE.customId = b.getAttribute('data-scrcustom'); SCR_STATE.rows = []; SCR_STATE.open = {}; SCR_STATE.groups = {}; renderScreener(); };
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-scrnew]'), function (b) {
    b.onclick = function () { openScreenBuilder(''); };
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-scrpreset]'), function (b) {
    b.onclick = function () { SCR_STATE.preset = b.getAttribute('data-scrpreset'); SCR_STATE.open = {}; SCR_STATE.groups = {}; renderScreener(); };
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-scrgrp]'), function (b) {
    b.onclick = function () { var k = b.getAttribute('data-scrgrp'); SCR_STATE.groups[k] = !SCR_STATE.groups[k]; renderScreener(); };
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-scrrow]'), function (b) {
    b.onclick = function () { var k = b.getAttribute('data-scrrow'); SCR_STATE.open[k] = !SCR_STATE.open[k]; renderScreener(); };
  });
}
function scrWhen(ms) { return new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }) + ' IST'; }
function scrWhenHi(ms) { return new Date(ms).toLocaleString('hi-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }); }
/* 6.87: the results are grouped by how many of the applicable checks each company passed, highest score first,
 * because a score he cannot open is a number he cannot use. The denominator is the checks that actually applied to
 * that company (row.checked = pass + fail), the same number its own row shows, so a group can never say 9/11 while
 * the row inside it says 9/14. A company with no applicable check at all (0/0) is not a zero score: it gets its own
 * group, labelled as checks not possible, and is never counted as a pass or a fail. */
function scrScoreGroups(rows) {
  var map = {}, order = [];
  (rows || []).forEach(function (r) {
    var checked = (typeof r.checked === 'number' && isFinite(r.checked)) ? r.checked : 0;
    var pass = (typeof r.pass === 'number' && isFinite(r.pass)) ? r.pass : 0;
    var none = !(checked > 0);
    var key = none ? 'none' : ('s' + pass + '_' + checked);
    if (!map[key]) { map[key] = { key: key, pass: pass, checked: checked, none: none, rows: [] }; order.push(map[key]); }
    map[key].rows.push(r);
  });
  order.forEach(function (g) { g.ratio = g.none ? -1 : g.pass / g.checked; });
  order.sort(function (a, b) {
    if (a.none !== b.none) return a.none ? 1 : -1;
    return (b.ratio - a.ratio) || (b.pass - a.pass) || (b.checked - a.checked);
  });
  return order;
}
function scrGroupLabel(g) {
  return g.none ? bi('Checks not possible', 'जाँच संभव नहीं') : (g.pass + '/' + g.checked);
}
function scrGroupCount(n) { return bi(n + (n === 1 ? ' company' : ' companies'), n + ' कंपनियाँ'); }
function scrRowKey(r, i) { return String(r.isin || ('i' + i)); }
function scrRowMeta(r) {
  var bits = [];
  if (r.isin) bits.push(esc(r.isin));
  var px = (r.ctx && +r.ctx.price > 0) ? +r.ctx.price : null;
  bits.push(px !== null ? esc(bi('last price ', 'आखिरी भाव ') + C.fmtINR(px, 2)) : esc(bi('no last price', 'कोई आखिरी भाव नहीं')));
  return '<div class="small muted scr-meta">' + bits.join(' · ') + '</div>';
}
function scrRowHtml(r, i, P) {
  var rk = scrRowKey(r, i);
  var open = !!SCR_STATE.open[rk];
  var symTxt = String(r.symbol || '');
  if (/^IN[A-Z0-9]{9}\d$/.test(symTxt.toUpperCase())) symTxt = '';   // an ISIN is never the leading label
  var head = '<button type="button" class="scr-row" data-scrrow="' + esc(rk) + '" aria-expanded="' + open + '"><span class="scr-sym">' + esc(symTxt || r.name || '') + '</span><span class="scr-nm">' + esc(symTxt ? (r.name || '') : '') + '</span>';
  if (r.failed) head += '<span class="scr-badge na" title="' + esc(r.reason || '') + '">' + esc(scrWhyShort(r.why)) + '</span>';
  else if (!(typeof r.pass === 'number' && typeof r.checked === 'number' && isFinite(r.pass) && isFinite(r.checked))) {
    // 6.78: a row that was never scored shows a dash and says why. A fraction made of two missing numbers is the
    // exact kind of plausible wrong output this screen must never print.
    head += '<span class="scr-badge na" title="' + esc(bi('this company has not been scored yet', 'यह कंपनी अभी जाँची नहीं गई')) + '">— ' + esc(bi('not scored', 'जाँच नहीं हुई')) + '</span>';
  }
  else head += '<span class="scr-badge ' + (r.qualified ? 'pass' : 'fail') + '" title="' + esc(bi(r.pass + ' of ' + r.checked + ' checks passed' + (r.na ? ' · ' + r.na + ' could not be checked' : ''), r.checked + ' में से ' + r.pass + ' जाँच पास' + (r.na ? ' · ' + r.na + ' जाँची नहीं जा सकीं' : ''))) + '">' + (r.qualified ? '✓' : '✗') + ' ' + esc(bi(r.pass + '/' + r.checked, r.pass + '/' + r.checked)) + (r.na ? ' · ' + r.na + ' —' : '') + '</span>';
  head += '<span class="scr-chev">' + (open ? '▾' : '▸') + '</span></button>';
  if (r.inGroup) head += scrRowMeta(r);
  if (!open) return head;
  var body = '<div class="scr-list">';
  if (r.failed) body += '<div class="hint">' + esc(r.reason || '') + '</div>';
  else body += (r.checks || []).map(function (ck) {
    var d = SCR_CONDS[ck.id] || {};
    var icon = ck.state === 'na' ? '—' : (ck.state === 'pass' ? '✓' : '✗');
    var cls = ck.state === 'na' ? 'na' : (ck.state === 'pass' ? 'pass' : 'fail');
    var val = ck.state === 'na' ? '' : ('<b>' + esc(ck.pairText || scrFmt(ck.value, ck.unit)) + '</b>');
    var tag = ck.approx ? ' <span class="scr-tag">' + esc(bi('approx', 'अनुमानित')) + '</span>' : '';
    var note = (ck.state !== 'na' && ck.note_en) ? '<div class="scr-note">' + esc(bi(ck.note_en, ck.note_hi || ck.note_en)) + '</div>' : '';
    var why = ck.state === 'na' ? '<div class="scr-note">' + esc(bi(ck.why_en || '', ck.why_hi || ck.why_en || '')) + '</div>' : '';
    return '<div class="scr-item ' + cls + '"><span class="scr-ic">' + icon + '</span><span class="scr-lb">' + esc(bi(d.en || ck.id, d.hi || d.en || ck.id)) + tag + note + why + '</span><span class="scr-vl">' + val + '</span></div>';
  }).join('');
  body += '</div>';
  return head + body;
}

// ======================= 6.78: market scope, the cached scan, and his own screens =======================
// Scope is his choice and it is visible: 'mine' (his holdings, instant), 'market' (Nifty 500, a cached scan) or
// 'nse' (every NSE-listed share, a deliberate, resumable, stoppable scan). The rule this section must never break:
// a partial or old scan is never shown as if it were a complete, current one. Every result card carries the scan's
// own date and its counts.
var SCR_MKT = { scope: 'market', items: [], at: 0, src: '', busy: false, stop: false, done: 0, total: 0, missing: 0, err: '', ids: [], ends: [], covRows: [] };
var SCR_MKT_KEY = 'scr_market_meta_v1';

function scrScopeLabel(s) {
  return s === 'mine' ? bi('My holdings', 'मेरी होल्डिंग्स') : (s === 'nse' ? bi('All NSE', 'सारा NSE') : bi('Market · Nifty 500', 'बाज़ार · निफ्टी 500'));
}

// --- the two universes ---
function scrParseCsvLine(line) {
  var out = [], cur = '', q = false;
  for (var i = 0; i < line.length; i++) {
    var ch = line.charAt(i);
    if (ch === '"') { if (q && line.charAt(i + 1) === '"') { cur += '"'; i++; } else q = !q; }
    else if (ch === ',' && !q) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out.map(function (s) { return String(s).trim(); });
}
// Nifty 500: NSE's own published constituent list (company, industry, symbol, series, ISIN)
function scrUniverseNifty500() {
  var URL = 'https://nsearchives.nseindia.com/content/indices/ind_nifty500list.csv';
  var via = (typeof httpGet === 'function') ? httpGet(URL) : Promise.reject(new Error('no reader for the Nifty 500 list'));
  return Promise.resolve(via).then(function (txt) {
    var lines = String(txt || '').split(/\r?\n/).filter(function (l) { return l.trim(); });
    if (lines.length < 50) throw new Error('the Nifty 500 list came back short (' + lines.length + ' lines)');
    var hdr = scrParseCsvLine(lines[0]).map(function (h) { return h.toLowerCase(); });
    var iSym = hdr.findIndex(function (h) { return h === 'symbol'; });
    var iIsin = hdr.findIndex(function (h) { return h.indexOf('isin') >= 0; });
    var iName = hdr.findIndex(function (h) { return h.indexOf('company') >= 0 || h === 'name'; });
    if (iSym < 0 || iIsin < 0) throw new Error('the Nifty 500 list has no symbol / ISIN column');
    var items = [];
    for (var i = 1; i < lines.length; i++) {
      var c = scrParseCsvLine(lines[i]);
      var sym = (c[iSym] || '').toUpperCase(), isin = (c[iIsin] || '').toUpperCase();
      if (!sym || !/^IN[A-Z0-9]{9}\d$/.test(isin)) continue;
      items.push({ symbol: sym, isin: isin, name: c[iName] || sym, exchange: 'NSE' });
    }
    if (items.length < 400) throw new Error('the Nifty 500 list parsed to only ' + items.length + ' companies');
    return { items: items, src: 'NSE Nifty 500 constituent list' };
  });
}
// every NSE-listed share: the instrument list the app already carries (js/stocklist.js)
function scrUniverseNse() {
  if (!window.StockList || !window.StockList.load) return Promise.reject(new Error('the exchange list is not available'));
  return window.StockList.load().then(function (SL) {
    var st = SL.status ? SL.status() : null;
    var rows = (st && st.meta && st.meta.rows) || null;   // not exposed; fall through to the search index
    var items = [];
    var seen = {};
    // StockList.search('') returns nothing, so the list is walked through its own index when it exposes one
    var all = (SL.allRows && SL.allRows()) || null;
    if (all && all.length) {
      all.forEach(function (r) {
        var sym = (r[0] || '').toUpperCase(), isin = (r[2] || '').toUpperCase();
        if (!sym || !/^IN[A-Z0-9]{9}\d$/.test(isin) || seen[isin]) return;
        seen[isin] = 1;
        items.push({ symbol: sym, isin: isin, name: r[1] || sym, exchange: 'NSE' });
      });
    }
    if (items.length < 500) throw new Error('the exchange list did not give a full NSE universe (' + items.length + ' companies)');
    return { items: items, src: 'the app\'s NSE instrument list' };
  });
}

// --- the scan ---
function scrQuoteCtx(item, ends) {
  var U = window.Upstox;
  var need = (ends && ends.length) ? ends : SCR_ALL_ENDS;
  // a missing statement blanks only the checks that needed it; a refused token or a rate limit stops the whole read
  var get = function (what) {
    return U.fundamentals(item.isin, what).then(function (v) { return v; }, function (e) {
      if (e && (e.kind === 'token' || e.kind === 'rate')) throw e;
      if (what === 'income-statement') throw e;     // nothing at all for this ISIN: the row says so
      return null;
    });
  };
  return Promise.all(need.map(get)).then(function (res) {
    var raw = {};
    need.forEach(function (what, i) { raw[what] = res[i]; });
    var ctx = scrCtxFrom({ inc: raw['income-statement'], incq: raw['income-statement-q'], cf: raw['cash-flow'], rat: raw['key-ratios'], hold: raw['share-holdings'], bs: raw['balance-sheet'] });
    var sym = C.yahooSymbol(item.symbol, item.exchange);
    var q = (CACHE.quotes || {})[sym];
    if (q && isFinite(q.price)) ctx.price = +q.price;
    return scrLoadPrices(sym).then(function (px) {
      if (px && px.length) {
        if (!(ctx.price > 0)) ctx.price = px[px.length - 1][1];
        ctx.ma50 = scrMa(px, 50); ctx.ma200 = scrMa(px, 200);
      }
      return ctx;
    });
  });
}
function scrScanOne(item, ends) {
  return scrQuoteCtx(item, ends).then(function (ctx) {
    delete ctx.px;                       // 5 years of prices are not kept: only the two averages are needed
    // 6.86: a company with no price at all is not trading; the record keeps that verdict
    var dead = scrLiveVerdict(item.isin, ctx, SCR_LIVE.ready ? SCR_LIVE.set : null).keep ? 0 : 1;
    return { ts: Date.now(), c: ctx, symbol: item.symbol, name: item.name, isin: item.isin, scope: SCR_MKT.scope, dead: dead };
  });
}
// 6.90: a token that stopped working, or a rate limit, is not this company's missing data. The scan stops and says so
// in one sentence, keeping every company it already read - a scan that quietly marks the rest missing looks exactly
// like a portfolio with nothing in it.
function scrFatalLine(kind, done, total) {
  if (kind === 'rate') return bi('Upstox stopped the scan at ' + done + ' of ' + total + ' companies because its rate limit was reached. Every company already read is kept. Wait a few minutes, then scan again to continue.',
    'Upstox की सीमा पूरी होने पर स्कैन ' + total + ' में से ' + done + ' कंपनियों पर रुक गया। जो पढ़ा गया वह सहेजा है। कुछ मिनट बाद फिर स्कैन करें, वहीं से आगे चलेगा।');
  return bi('The Upstox token stopped working at ' + done + ' of ' + total + ' companies, so the scan stopped rather than reading nothing. Every company already read is kept. Save the token again in API keys, then scan to finish the rest.',
    'Upstox टोकन ने ' + total + ' में से ' + done + ' कंपनियों पर काम करना बंद कर दिया, इसलिए स्कैन रुक गया। जो पढ़ा गया वह सहेजा है। API keys में टोकन फिर सहेजें, फिर स्कैन करें।');
}
// paced: 3 in flight, a short pause between batches, so the run stays under Upstox's 500-a-minute standard budget
function scrMarketScan() {
  if (SCR_MKT.busy) return Promise.resolve();
  if (!window.Upstox || !window.Upstox.hasToken()) { SCR_MKT.err = bi('The Upstox token is locked or not saved, so the market cannot be scanned. Open API keys and unlock it first.', 'Upstox टोकन लॉक है या सहेजा नहीं गया, इसलिए बाज़ार स्कैन नहीं हो सकता। पहले API keys खोलकर टोकन अनलॉक करें।'); renderScreener(); return Promise.resolve(); }
  SCR_MKT.busy = true; SCR_MKT.stop = false; SCR_MKT.err = ''; SCR_MKT.done = 0; SCR_MKT.missing = 0; SCR_MKT.fatalKind = ''; SCR_MKT.waitUntil = 0;
  // 6.88: what this screen needs from Upstox, and the running per-check counts
  SCR_MKT.ids = scrPresetIds();
  SCR_MKT.ends = scrEndsFor(SCR_MKT.ids);
  SCR_MKT.covRows = [];
  var uni = SCR_MKT.scope === 'nse' ? scrUniverseNse() : scrUniverseNifty500();
  return uni.then(function (u) {
    SCR_MKT.items = u.items; SCR_MKT.src = u.src; SCR_MKT.at = Date.now(); SCR_MKT.total = u.items.length;
    return window.ScrCache.all();
  }).then(function (cache) {
    var todo = SCR_MKT.items.filter(function (it) { return !(cache[it.isin] && cache[it.isin].ts > Date.now() - 20 * 3600 * 1000); });
    SCR_MKT.total = SCR_MKT.items.length;
    SCR_MKT.cached = SCR_MKT.items.length - todo.length;
    var i = 0;
    function step() {
      if (SCR_MKT.stop || i >= todo.length) return Promise.resolve();
      // 6.90: 5 endpoints x 3 companies per batch is 15 requests, and 500 companies cost 2,500 - more than Upstox's
      // 2,000 per 30 minutes. Rather than run into a 429 that empties the screen, the scan waits for the window to
      // roll over and says when it will continue. What it already read is kept either way.
      var cost = 3 * ((SCR_MKT.ends && SCR_MKT.ends.length) || 3);
      var nowMs = Date.now();
      if (!SCR_MKT.quota || nowMs - SCR_MKT.quota.start > 30 * 60000) SCR_MKT.quota = { start: nowMs, used: 0 };
      if (1900 - SCR_MKT.quota.used < cost) {
        var waitMs = SCR_MKT.quota.start + 30 * 60000 - nowMs;
        SCR_MKT.waitUntil = nowMs + waitMs;
        renderScreener();
        return new Promise(function (r) { setTimeout(r, Math.max(5000, waitMs + 1000)); }).then(step);
      }
      SCR_MKT.quota.used += cost;
      SCR_MKT.waitUntil = 0;
      var batch = todo.slice(i, i + 3);
      i += 3;
      return Promise.all(batch.map(function (it) {
        return scrScanOne(it, SCR_MKT.ends).then(function (rec) {
          window.ScrCache.put(it.isin, rec);
          // 6.88: the per-check counts go up as the scan runs, so he watches the gap close instead of a blank screen
          try { SCR_MKT.covRows.push({ checks: scrRowResult({ ctx: rec.c }, SCR_MKT.ids).checks }); } catch (e) { }
          if (SCR_MKT.covRows.length > 4000) SCR_MKT.covRows.splice(0, SCR_MKT.covRows.length - 4000);
        }, function (e) {
          // 6.90: a token that stopped working, or a rate limit, stops the scan; it is not this company's missing data
          if (e && (e.kind === 'token' || e.kind === 'rate')) { SCR_MKT.stop = true; if (!SCR_MKT.fatalKind) SCR_MKT.fatalKind = e.kind; return null; }
          SCR_MKT.missing++; return null;
        });
      })).then(function () {
        SCR_MKT.done = Math.min(todo.length, i);
        if (SCR_MKT.done % 15 === 0 || SCR_MKT.done >= todo.length) { renderScreener(); }
        return new Promise(function (r) { setTimeout(r, 220); }).then(step);
      });
    }
    return step();
  }).then(function () {
    SCR_MKT.busy = false;
    // 6.78: a stopped scan keeps every company it already read - that quota is not thrown away - and the meta records
    // that it was stopped so the card can call itself PARTIAL instead of complete.
    var meta = { scope: SCR_MKT.scope, at: SCR_MKT.at, total: SCR_MKT.total, missing: SCR_MKT.missing, stopped: !!SCR_MKT.stop, src: SCR_MKT.src };
    try { localStorage.setItem(SCR_MKT_KEY, JSON.stringify(meta)); } catch (e) { }
    if (window.ScrCache) window.ScrCache.setMeta('last', meta);
    // 6.90: one plain sentence about why it stopped, with the counts it reached, instead of a screen that looks empty
    if (SCR_MKT.fatalKind) { SCR_MKT.err = scrFatalLine(SCR_MKT.fatalKind, SCR_MKT.done, SCR_MKT.total); SCR_MKT.fatalKind = ''; }
    scrMarketRun();
  }).catch(function (e) {
    SCR_MKT.busy = false;
    SCR_MKT.err = bi('The scan could not start: ' + ((e && e.message) || 'no connection') + '. Nothing was changed.', 'स्कैन शुरू नहीं हो सका: ' + ((e && e.message) || 'कनेक्शन नहीं') + '। कुछ नहीं बदला।');
    renderScreener();
  });
}

// --- results, from the cache, always labelled with the scan's date and counts ---
function scrPresetIds() {
  if (SCR_STATE.preset === 'custom') { var cs = scrCustomById(SCR_STATE.customId); return cs ? (cs.rules || []).map(function (r) { return r.id; }) : []; }
  var p = SCR_PRESETS.filter(function (x) { return x.id === SCR_STATE.preset; })[0] || SCR_PRESETS[0];
  return p.ids;
}
function scrMarketRun() {
  var ids = SCR_STATE.preset === 'custom' ? null : (SCR_PRESETS.filter(function (p) { return p.id === SCR_STATE.preset; })[0] || SCR_PRESETS[0]).ids;
  var custom = SCR_STATE.preset === 'custom' ? scrCustomById(SCR_STATE.customId) : null;
  return window.ScrCache.all().then(function (cache) {
    var rows = [];
    var keys = Object.keys(cache);
    if (SCR_MKT.items.length) { keys = SCR_MKT.items.map(function (it) { return it.isin; }); }
    var leftOut = 0;
    keys.forEach(function (k) {
      var rec = cache[k];
      if (!rec || !rec.c) return;
      if (!SCR_MKT.items.length && rec.scope && rec.scope !== SCR_STATE.scope) return;
      // 6.86: not listed, or nothing traded: not a row
      if (rec.dead || !scrLiveKeep(rec, rec.c)) { leftOut++; return; }
      var row = { symbol: rec.symbol || k, name: rec.name || rec.symbol || k, isin: rec.isin || k, ctx: rec.c, at: rec.ts };
      if (custom) { row = scrCustomResult(row, custom); row.qualified = row.passed; row.checked = row.rules.length; row.pass = row.rules.filter(function (r) { return r.state === 'pass'; }).length; row.na = row.rules.filter(function (r) { return r.state === 'na'; }).length; }
      else row = scrRowResult(row, ids);
      rows.push(row);
    });
    SCR_STATE.rows = rows;
    SCR_STATE.leftOut = leftOut;
    SCR_MKT.cached = rows.length;
    SCR_STATE.at = SCR_MKT.at;
    renderScreener();
    return rows;
  });
}

// --- his own screens: conditions he picks, thresholds he sets, saved by name ---
var SCR_CUSTOM_KEY = 'fp_scr_custom_v1';
function scrCustomList() { try { var a = JSON.parse(localStorage.getItem(SCR_CUSTOM_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function scrCustomSaveAll(a) { try { localStorage.setItem(SCR_CUSTOM_KEY, JSON.stringify(a)); } catch (e) { } }
function scrCustomById(id) { return scrCustomList().filter(function (s) { return s.id === id; })[0] || null; }
// --- 6.92: his own screen takes a range per parameter, not one threshold ---
// A rule is { id, min, max }. Both ends are included, and an empty end means no limit. Screens saved before 6.92
// carried one operator and one value; they are read as a range with the other end open, so nothing he saved breaks.
function scrUnitText(u) { return u === '%' ? '%' : u === 'x' ? 'times' : u === 'Cr' ? '₹ crore' : u === '₹' ? '₹' : u === 'pp' ? 'percentage points' : ''; }
function scrRuleBounds(r) {
  if (!r) return { min: null, max: null };
  var has = (r.min !== undefined) || (r.max !== undefined);
  if (has) {
    return {
      min: (r.min === '' || r.min === null || r.min === undefined || !isFinite(+r.min)) ? null : +r.min,
      max: (r.max === '' || r.max === null || r.max === undefined || !isFinite(+r.max)) ? null : +r.max
    };
  }
  var v = (r.value === '' || r.value === null || r.value === undefined || !isFinite(+r.value)) ? null : +r.value;
  if (v === null) return { min: null, max: null };
  if (r.op === '>' || r.op === '>=') return { min: v, max: null };
  if (r.op === '<' || r.op === '<=') return { min: null, max: v };
  return { min: v, max: v };
}
function scrInRange(v, b) {
  if (!b || (b.min === null && b.max === null)) return true;
  if (b.min !== null && !(v >= b.min)) return false;
  if (b.max !== null && !(v <= b.max)) return false;
  return true;
}
function scrRuleText(r) {
  var d = SCR_CONDS[r.id] || {}, b = scrRuleBounds(r);
  if (b.min === null && b.max === null) return bi('any value', 'कोई भी मान');
  if (b.min !== null && b.max !== null) return scrFmt(b.min, d.unit) + ' to ' + scrFmt(b.max, d.unit);
  if (b.min !== null) return bi('at least ', 'कम से कम ') + scrFmt(b.min, d.unit);
  return bi('at most ', 'ज़्यादा से ज़्यादा ') + scrFmt(b.max, d.unit);
}
// the catalogue, grouped the way he has to read it, and where each check lives
var SCR_GROUPS = [
  { en: 'Valuation', hi: 'वैल्यूएशन', ids: ['pe', 'mcap', 'peg', 'pe_hist', 'pe_or_peg'] },
  { en: 'Growth', hi: 'वृद्धि', ids: ['sales5', 'profit5', 'sales3', 'profit3', 'qsales', 'qprofit', 'neverfell_sales3', 'neverfell_profit3'] },
  { en: 'Profitability', hi: 'मुनाफ़ा', ids: ['roce', 'roe', 'opm', 'opm5', 'roce5', 'roce_sector', 'piotroski'] },
  { en: 'Debt and cash', hi: 'कर्ज़ और नकदी', ids: ['de', 'intcov', 'cfo_np', 'cfo_pos', 'cfo_prev'] },
  { en: 'Shareholding', hi: 'शेयरधारिता', ids: ['promoter', 'prom_fii_dii', 'pledged'] },
  { en: 'Price', hi: 'भाव', ids: ['dma200', 'dma50'] }
];
// a suggested range per check: a starting point he can edit, never something already applied
var SCR_SUG = {
  pe: [1, 25], mcap: [500, null], peg: [null, 1.5], pe_hist: [null, 1], pe_or_peg: [null, 1],
  sales5: [12, null], profit5: [15, null], sales3: [12, null], profit3: [15, null], qsales: [10, null], qprofit: [12, null],
  neverfell_sales3: [null, 0], neverfell_profit3: [null, 0],
  roce: [15, null], roe: [15, null], opm: [12, null], opm5: [0, null], roce5: [15, null], roce_sector: [0, null], piotroski: [6, null],
  de: [null, 0.5], intcov: [5, null], cfo_np: [0.8, null], cfo_pos: [0, null], cfo_prev: [0, null],
  promoter: [40, null], prom_fii_dii: [60, null], pledged: [null, 5],
  dma200: [0, null], dma50: [0, null]
};
// a suggestion is only offered if today's scan has at least one company in that range; with no scan it is marked unproven
function scrSugCount(id, b) {
  var rows = SCR_STATE.rows || [];
  if (!rows.length) return -1;
  var d = SCR_CONDS[id] || {}, n = 0;
  rows.forEach(function (r) {
    if (!r || !r.ctx) return;
    var v = null;
    try { v = d.val(r.ctx); } catch (e) { v = null; }
    if (v !== null && v !== undefined && isFinite(v) && scrInRange(v, b)) n++;
  });
  return n;
}
function scrSugLabel(id) {
  var sg = SCR_SUG[id];
  if (!sg) return '';
  var b = { min: sg[0], max: sg[1] };
  var n = scrSugCount(id, b);
  if (n === 0) return bi('no suggestion: nothing in your scan fits this range', 'कोई सुझाव नहीं: आपके स्कैन में इस रेंज में कुछ नहीं');
  var t = (b.min === null ? '' : String(b.min)) + (b.min !== null && b.max !== null ? ' to ' : '') + (b.max === null ? '' : String(b.max));
  return bi('suggested ' + t + (n > 0 ? ' (' + n + ' in your scan)' : ' (not checked against a scan yet)'),
    'सुझाव ' + t + (n > 0 ? ' (' + n + ' आपके स्कैन में)' : ' (अभी स्कैन से नहीं जाँचा)'));
}
function scrShares(price, capital) {
  if (!(price > 0) || !(capital > 0)) return 0;
  return Math.floor(capital / price);
}
function scrCmpOk(v, op, x) {
  if (op === '>') return v > x;
  if (op === '>=') return v >= x;
  if (op === '<') return v < x;
  if (op === '<=') return v <= x;
  return false;
}
// same rule as the presets: a condition that could not be worked out is a dash, never a pass
// same rule as the presets: a condition that could not be worked out is a dash, never a pass
function scrCustomResult(row, screen) {
  var rules = (screen.rules || []).map(function (r) {
    var d = SCR_CONDS[r.id] || {};
    var b = scrRuleBounds(r);
    var txt = scrRuleText(r);
    if (d.kind === 'na') return { id: r.id, state: 'na', value: null, min: b.min, max: b.max, range: txt, why_en: d.why_en || 'no free source can answer this check', why_hi: d.why_hi };
    var v = null;
    try { v = d.val(row.ctx); } catch (e) { v = null; }
    if (v === null || v === undefined || !isFinite(v)) return { id: r.id, state: 'na', value: null, min: b.min, max: b.max, range: txt, why_en: d.miss_en || 'the data for this check did not arrive for this company', why_hi: d.miss_hi };
    if (d.unit === 'pp') v = Math.round(v * 100) / 100;
    return { id: r.id, state: scrInRange(v, b) ? 'pass' : 'fail', value: v, min: b.min, max: b.max, range: txt, unit: d.unit, kind: d.kind, pairText: scrFmt(v, d.unit) + ' in ' + txt };
  });
  var pass = rules.filter(function (r) { return r.state === 'pass'; }).length;
  var na = rules.filter(function (r) { return r.state === 'na'; }).length;
  row.rules = rules;
  row.passed = rules.length > 0 && pass === rules.length;
  return row;
}
function scrCustomRun() {
  var screen = scrCustomById(SCR_STATE.customId);
  if (!screen) { SCR_STATE.err = bi('Pick one of your saved screens first.', 'पहले अपना सहेजा हुआ स्क्रीन चुनें।'); renderScreener(); return; }
  if (SCR_STATE.scope !== 'mine') { scrMarketRun(); return; }
  if (!SCR_LIVE.ready && !SCR_LIVE.err) return scrLiveSet().then(function () { scrCustomRun(); });
  var allHold = scrHoldings();
  var rows = allHold.filter(function (one) { return scrLiveKeep(one, null); }).map(function (one) { return { symbol: one.symbol, name: one.name, isin: one.isin }; });
  SCR_STATE.leftOut = allHold.length - rows.length;
  var U = window.Upstox;
  if (!U || !U.hasToken()) { SCR_STATE.err = bi('The Upstox token is locked or not saved, so the fundamentals cannot be read.', 'Upstox टोकन लॉक है या सहेजा नहीं गया।'); renderScreener(); return; }
  SCR_STATE.running = true; SCR_STATE.rows = []; SCR_STATE.err = ''; SCR_STATE.done = 0; SCR_STATE.total = rows.length;
  renderScreener();
  var out = [];
  var i = 0;
  function step() {
    if (i >= rows.length) { SCR_STATE.running = false; SCR_STATE.rows = out; SCR_STATE.at = Date.now(); scrSaveLast(); renderScreener(); return; }
    var one = rows[i++];
    return scrQuoteCtx(one, scrEndsFor(screen.rules.map(function (x) { return x.id; }))).then(function (ctx) {
      var r = { symbol: one.symbol, name: one.name, isin: one.isin, ctx: ctx };
      r = scrCustomResult(r, screen);
      r.qualified = r.passed;
      r.checked = r.rules.length;
      r.pass = r.rules.filter(function (x) { return x.state === 'pass'; }).length;
      r.na = r.rules.filter(function (x) { return x.state === 'na'; }).length;
      out.push(r);
    }, function () {
      out.push({ symbol: one.symbol, name: one.name, failed: true, reason: bi('Upstox has no fundamentals for this company', 'इस कंपनी के लिए Upstox के पास बुनियादी आँकड़े नहीं हैं'), qualified: false, checked: 0, pass: 0, na: 0, rules: [] });
    }).then(function () { SCR_STATE.done = out.length; renderScreener(); return new Promise(function (r) { setTimeout(r, 120); }).then(step); });
  }
  return step();
}
function openScreenBuilder(id) {
  var existing = id ? scrCustomById(id) : null;
  var draft = existing ? JSON.parse(JSON.stringify(existing)) : { id: 's' + Date.now().toString(36), name: '', rules: [], capital: 5000 };
  if (!(draft.capital > 0)) draft.capital = 5000;
  draft.rules = (draft.rules || []).map(function (r) { var b = scrRuleBounds(r); return { id: r.id, min: b.min, max: b.max }; });
  openSheet(existing ? bi('Edit screen', 'स्क्रीन बदलें') : bi('Customise', 'कस्टमाइज़'), body => {
    function ruleFor(cid) { for (var i = 0; i < draft.rules.length; i++) if (draft.rules[i].id === cid) return draft.rules[i]; return null; }
    function setEnd(cid, end, val) {
      var r = ruleFor(cid);
      if (!r) { r = { id: cid, min: null, max: null }; draft.rules.push(r); }
      r[end] = (val === '' || val === null || val === undefined || !isFinite(+val)) ? null : +val;
      if (r.min === null && r.max === null) draft.rules = draft.rules.filter(function (x) { return x !== r; });
    }
    function fillSet(ids) {
      draft.rules = ids.map(function (cid) { var sg = SCR_SUG[cid] || [null, null]; return { id: cid, min: sg[0], max: sg[1] }; });
      draw();
    }
    function rowHtml(cid) {
      var d = SCR_CONDS[cid] || {}, r = ruleFor(cid), b = scrRuleBounds(r || {});
      var nm = esc(bi(d.en || cid, d.hi || d.en || cid));
      var unit = d.unit ? ' <span class="muted">(' + esc(scrUnitText(d.unit)) + ')</span>' : '';
      var key = esc(String(d.en || cid).toLowerCase());
      if (d.kind === 'na') {
        // 6.92: a check no free data can answer stays in the list, named, and cannot be typed into at all
        return '<div class="scr-catrow" data-name="' + key + '"><div class="scr-covtop"><span class="scr-covname">' + nm + unit + '</span><span class="muted small">' + esc(bi('cannot be checked', 'जाँच नहीं हो सकती')) + '</span></div><div class="hint scr-covwhy">' + esc(bi(d.why_en || '', d.why_hi || '')) + '</div></div>';
      }
      var sg = SCR_SUG[cid] || [null, null];
      return '<div class="scr-catrow" data-name="' + key + '"><div class="scr-covtop"><span class="scr-covname">' + nm + unit + '</span>' + (r
        ? '<button type="button" class="btn sm ghost" data-clear="' + cid + '" aria-label="' + esc(bi('Remove this range', 'यह रेंज हटाएँ')) + '">✕</button>'
        : '<span class="muted small">' + esc(bi('market scan ✓', 'मार्केट स्कैन ✓')) + '</span>') + '</div>'
        + '<div class="row gap mt"><input type="number" step="any" class="scr-catnum" data-min="' + cid + '" value="' + (b.min === null ? '' : b.min) + '" placeholder="' + esc(sg[0] === null ? '' : String(sg[0])) + '" aria-label="' + esc(bi('minimum for ', 'कम से कम ') + (d.en || cid)) + '">'
        + '<input type="number" step="any" class="scr-catnum" data-max="' + cid + '" value="' + (b.max === null ? '' : b.max) + '" placeholder="' + esc(sg[1] === null ? '' : String(sg[1])) + '" aria-label="' + esc(bi('maximum for ', 'ज़्यादा से ज़्यादा ') + (d.en || cid)) + '">'
        + '</div><div class="hint">' + esc(scrSugLabel(cid)) + '</div></div>';
    }
    function draw() {
      var x = '<div class="card">';
      x += fld(bi('Name', 'नाम'), inp('sc_name', draft.name, 'text', 'placeholder="' + esc(bi('e.g. P/E 1 to 5 and growing', 'जैसे P/E 1 से 5 और बढ़ती कंपनी')) + '"'));
      x += fld(bi('Capital (₹)', 'पूँजी (₹)'), inp('sc_cap', draft.capital, 'number', 'min="0" step="500"'));
      x += '<div class="hint">' + bi('Both ends count. Leave a box empty for no limit.', 'दोनों सिरे गिने जाते हैं। कोई सीमा नहीं चाहिए तो खाना खाली छोड़ें।') + '</div>';
      x += '<div class="hint">' + bi('Shares affordable = capital ÷ last price, rounded down. A company with no value for a check never passes that check.', 'कितने शेयर = पूँजी ÷ भाव, नीचे की ओर पूरा अंक। जिस कंपनी का आँकड़ा नहीं है वह उस जाँच में कभी पास नहीं होती।') + '</div>';
      x += '<div class="small mt">' + esc(bi(draft.rules.length + ' checks chosen', draft.rules.length + ' जाँचें चुनी गईं')) + '</div>';
      x += '</div>';
      x += '<div class="card"><b>' + bi('Start from a set', 'किसी सेट से शुरू करें') + '</b><div class="hint">' + bi('One tap fills every range. Nothing is locked - change any box after that.', 'एक टैप में सारी रेंज भर जाएँगी। कुछ भी बंद नहीं होता - बाद में कोई भी खाना बदलें।') + '</div><div class="row wrap gap mt">'
        + SCR_PRESETS.map(function (p) { return '<button type="button" class="chip" data-set="' + p.id + '">' + esc(bi(p.en, p.hi)) + '</button>'; }).join('')
        + '<button type="button" class="chip" data-set="small">' + bi('Small capital', 'छोटी पूँजी') + '</button></div></div>';
      x += '<div class="card"><b>' + bi('Every check', 'सारी जाँचें') + '</b>';
      x += '<div class="hint">' + bi('The grey numbers in the boxes are suggestions, not values you have set.', 'खानों में हल्के अंक सुझाव हैं, आपके सेट किए हुए मान नहीं।') + '</div>';
      x += '<input id="sc_search" type="search" placeholder="' + esc(bi('Search a check', 'जाँच खोजें')) + '" value="" aria-label="' + esc(bi('Search a check', 'जाँच खोजें')) + '">';
      x += SCR_GROUPS.map(function (g) {
        var ids = (g.ids || []).filter(function (cid) { return SCR_CONDS[cid]; });
        if (!ids.length) return '';
        return '<div class="mt" data-grp="' + esc(g.en) + '"><div class="small"><b>' + esc(bi(g.en, g.hi)) + '</b></div>' + ids.map(rowHtml).join('') + '</div>';
      }).join('');
      x += '</div>';
      x += '<div class="row gap mt"><button type="button" class="btn grow" id="sc_save">' + bi('Save screen', 'स्क्रीन सहेजें') + '</button>' + (existing ? '<button type="button" class="btn ghost" id="sc_del">' + bi('Delete', 'हटाएँ') + '</button>' : '') + '</div>';
      body.innerHTML = x;
      var nmEl = $('#sc_name', body); if (nmEl) nmEl.oninput = function () { draft.name = this.value; };
      var capEl = $('#sc_cap', body); if (capEl) capEl.oninput = function () { draft.capital = +this.value || 0; };
      var sb = $('#sc_search', body);
      if (sb) sb.oninput = function () {
        var q = String(this.value || '').toLowerCase();
        $$('[data-name]', body).forEach(function (el) { el.style.display = el.getAttribute('data-name').indexOf(q) >= 0 ? '' : 'none'; });
      };
      $$('[data-set]', body).forEach(function (b) {
        b.onclick = function () {
          var k = b.getAttribute('data-set');
          var ids = k === 'small' ? ['mcap', 'roce', 'roe', 'de', 'cfo_np', 'promoter'] : ((SCR_PRESETS.filter(function (p) { return p.id === k; })[0] || {}).ids || []);
          fillSet(ids);
        };
      });
      $$('[data-min]', body).forEach(function (el) { el.oninput = function () { setEnd(el.getAttribute('data-min'), 'min', el.value); }; });
      $$('[data-max]', body).forEach(function (el) { el.oninput = function () { setEnd(el.getAttribute('data-max'), 'max', el.value); }; });
      $$('[data-clear]', body).forEach(function (b) { b.onclick = function () { draft.rules = draft.rules.filter(function (r) { return r.id !== b.getAttribute('data-clear'); }); draw(); }; });
      $('#sc_save', body).onclick = function () {
        draft.name = ($('#sc_name', body).value || '').trim();
        draft.capital = +($('#sc_cap', body).value || 0);
        if (!draft.name) return toast(bi('Give the screen a name', 'स्क्रीन को नाम दें'));
        if (!draft.rules.length) return toast(bi('Set at least one range', 'कम से कम एक रेंज सेट करें'));
        if (!(draft.capital > 0)) return toast(bi('Enter the capital you want to invest', 'जितनी पूँजी लगानी है वह डालें'));
        var all = scrCustomList().filter(function (sc) { return sc.id !== draft.id; });
        all.push(draft);
        scrCustomSaveAll(all);
        SCR_STATE.customId = draft.id; SCR_STATE.preset = 'custom'; SCR_STATE.rows = [];
        closeTop(); renderScreener();
      };
      var del = $('#sc_del', body);
      if (del) del.onclick = function () {
        scrCustomSaveAll(scrCustomList().filter(function (sc) { return sc.id !== draft.id; }));
        if (SCR_STATE.customId === draft.id) { SCR_STATE.customId = ''; SCR_STATE.preset = 'a'; SCR_STATE.rows = []; }
        closeTop(); renderScreener();
      };
    }
    draw();
  }, '', { size: 'form' });
}

// 6.92: the screen says what it asks, what it costs, and what the capital buys - before and after a run
function scrCustomCardHtml(screen, rows) {
  if (!screen) return '';
  var cap = +screen.capital || 0;
  var rules = screen.rules || [];
  var x = '<div class="card scr-custom"><div class="row between"><b>' + esc(screen.name || bi('Your screen', 'आपका स्क्रीन')) + '</b><span class="small muted">' + esc(bi(rules.length + ' checks · capital ₹' + C.fmtNum(cap, 0), rules.length + ' जाँचें · पूँजी ₹' + C.fmtNum(cap, 0))) + '</span></div>';
  x += '<div class="small mt">' + rules.map(function (r) {
    var d = SCR_CONDS[r.id] || {};
    return esc(bi((d.en || r.id) + ': ' + scrRuleText(r), (d.hi || d.en || r.id) + ': ' + scrRuleText(r)));
  }).join(' · ') + '</div>';
  x += '<div class="hint">' + bi('Both ends count. A company with no value for a check never passes it.', 'दोनों सिरे गिने जाते हैं। जिस कंपनी का आँकड़ा नहीं है वह उस जाँच में कभी पास नहीं होती।') + '</div>';
  var structs = rules.filter(function (r) { return (SCR_CONDS[r.id] || {}).kind === 'na'; });
  if (structs.length) x += '<div class="small warn-t">' + esc(bi('This screen asks ' + structs.map(function (r) { return (SCR_CONDS[r.id] || {}).en || r.id; }).join(', ') + ', which no free data can answer, so no company can pass it. Remove those checks or the screen stays empty.',
    'यह स्क्रीन ' + structs.map(function (r) { return (SCR_CONDS[r.id] || {}).hi || (SCR_CONDS[r.id] || {}).en || r.id; }).join(', ') + ' भी पूछती है, जो मुफ़्त आँकड़ों से नहीं निकल सकती, इसलिए कोई कंपनी पास नहीं हो सकती। इन्हें हटाएँ वरना स्क्रीन खाली रहेगा।')) + '</div>';
  if (cap > 0 && rows && rows.length) {
    var q = rows.filter(function (r) { return r.qualified; });
    var priced = q.filter(function (r) { return r.ctx && r.ctx.price > 0; });
    var fits = priced.filter(function (r) { return r.ctx.price <= cap; }).sort(function (a, b) { return (b.score || 0) - (a.score || 0); });
    var over = priced.filter(function (r) { return r.ctx.price > cap; }).sort(function (a, b) { return a.ctx.price - b.ctx.price; });
    var nop = q.length - priced.length;
    x += '<div class="mt"><b>' + esc(bi('Fits ₹' + C.fmtNum(cap, 0) + ': ' + fits.length + ' of the ' + q.length + ' that passed every check we could read', '₹' + C.fmtNum(cap, 0) + ' में आते हैं: ' + q.length + ' में से ' + fits.length)) + '</b></div>';
    if (fits.length) {
      x += fits.slice(0, 25).map(function (r) {
        var sh = scrShares(r.ctx.price, cap), cost = sh * r.ctx.price;
        return '<div class="scr-row"><span class="scr-sym">' + esc(r.symbol) + '</span><span class="scr-nm">' + esc(r.name) + '</span><span class="small">' + esc(scrFmt(r.ctx.price, '₹') + ' · ' + sh + (sh === 1 ? bi(' share = ', ' शेयर = ') : bi(' shares = ', ' शेयर = ')) + scrFmt(cost, '₹')) + '</span></div>';
      }).join('');
    } else {
      var cheap = over[0];
      x += '<div class="hint">' + esc(cheap
        ? bi('Nothing that passes every check fits ₹' + C.fmtNum(cap, 0) + '. The cheapest that passes is ' + cheap.name + ' at ' + scrFmt(cheap.ctx.price, '₹') + ' - one share is ' + scrFmt(cheap.ctx.price - cap, '₹') + ' more than your capital.',
          'जो हर जाँच में पास हैं उनमें से कुछ भी ₹' + C.fmtNum(cap, 0) + ' में नहीं आता। सबसे सस्ता ' + cheap.name + ' है, ' + scrFmt(cheap.ctx.price, '₹') + ' - एक शेयर आपकी पूँजी से ' + scrFmt(cheap.ctx.price - cap, '₹') + ' ज़्यादा है।')
        : bi('No company that passes every check has a last price, so nothing could be checked against ₹' + C.fmtNum(cap, 0) + '.', 'जो हर जाँच में पास हैं उनमें से किसी का भाव नहीं मिला, इसलिए पूँजी से कुछ नहीं जाँचा जा सका।')) + '</div>';
    }
    if (over.length) x += '<div class="small mt">' + esc(bi('Passes but costs more than your capital: ' + over.length + ' — cheapest ' + over[0].name + ' at ' + scrFmt(over[0].ctx.price, '₹'),
      'पास हैं पर पूँजी से महँगे: ' + over.length + ' — सबसे सस्ता ' + over[0].name + ', ' + scrFmt(over[0].ctx.price, '₹'))) + '</div>';
    if (nop) x += '<div class="small">' + esc(bi(nop + ' had no last price, so affordability could not be judged', nop + ' का भाव नहीं मिला, इसलिए पूँजी से नहीं जाँचा जा सका')) + '</div>';
  }
  return x + '</div>';
}

// --- what the screen says about its own scan, on its face, every time ---
function scrMarketMeta() { try { return JSON.parse(localStorage.getItem(SCR_MKT_KEY) || 'null'); } catch (e) { return null; } }
function scrMarketStamp() {
  var m = scrMarketMeta();
  if (!m || !m.at) return bi('no scan yet', 'अभी स्कैन नहीं');
  return bi('from the scan of ' + scrWhen(m.at), scrWhenHi(m.at) + ' के स्कैन से');
}
function scrMarketCardHtml() {
  var m = scrMarketMeta();
  var scope = SCR_STATE.scope;
  var mine = m && m.scope === scope ? m : null;
  var cached = SCR_MKT.cached || 0;
  var rows = SCR_STATE.rows.length;
  var read = cached || rows;
  var total = (mine && mine.total) || (scope === 'nse' ? 0 : 500);
  var ageH = mine && mine.at ? (Date.now() - mine.at) / 3600000 : null;
  var partial = !!(mine && (mine.stopped || (total && read && read < total)));
  var stale = ageH !== null && ageH > 24;
  var x = '<div class="card scr-mkt' + ((partial || stale) ? ' warn-t' : '') + '">';
  if (SCR_MKT.err) x += '<div class="small warn-t" role="alert">' + esc(SCR_MKT.err) + '</div>';   // 6.90: it was set but never shown
  if (SCR_MKT.busy) {
    // 6.95: the scan is a share of a whole, so it gets the ring - with the counts still printed beside it
    x += '<div class="scr-scanring">' + uiRing(SCR_MKT.total ? (SCR_MKT.done / SCR_MKT.total) * 100 : 0, SCR_MKT.done + '/' + (SCR_MKT.total || '?'), 46)
      + '<div><b>' + bi('Scanning ' + (scope === 'nse' ? 'all NSE' : 'the Nifty 500') + '…', 'स्कैन चल रहा है…') + '</b><div class="small muted">' + esc(SCR_MKT.done + ' of ' + (SCR_MKT.total || '?') + ' companies read') + '</div></div></div>';
    x += '<div class="hint">' + bi('It keeps every company it reads, so stopping and starting again continues where it left off. Upstox allows 2,000 requests per half hour, and this screen costs ' + ((SCR_MKT.ends && SCR_MKT.ends.length) || 3) + ' per company - that is the pace you are watching.', 'जो कंपनी पढ़ी जाती है वह सहेजी जाती है, इसलिए रोककर फिर शुरू करने पर वहीं से चलेगा। Upstox की सीमा हर आधे घंटे में 2,000 अनुरोध है और इस स्क्रीन पर हर कंपनी के ' + ((SCR_MKT.ends && SCR_MKT.ends.length) || 3) + ' लगते हैं।') + '</div>';
    if (SCR_MKT.waitUntil) x += '<div class="small warn-t">' + esc(bi('Waiting for the Upstox quota to reset at ' + scrWhen(SCR_MKT.waitUntil) + ' - ' + SCR_MKT.done + ' of ' + (SCR_MKT.total || '?') + ' companies read so far, and everything read is kept.',
      'Upstox कोटा ' + scrWhenHi(SCR_MKT.waitUntil) + ' को खुलने का इंतज़ार - अब तक ' + (SCR_MKT.total || '?') + ' में से ' + SCR_MKT.done + ' कंपनियाँ पढ़ी गईं, जो पढ़ा गया वह सहेजा है।')) + '</div>';
    if (SCR_MKT.covRows && SCR_MKT.covRows.length) x += scrCoverageTableHtml(SCR_MKT.covRows, SCR_MKT.ids || scrPresetIds());
  } else if (!mine && !rows) {
    x += '<b>' + bi('No market scan yet on this device', 'इस डिवाइस पर अभी बाज़ार स्कैन नहीं हुआ') + '</b>';
    x += '<div class="hint">' + bi((scope === 'nse' ? 'All NSE is about 2,800 companies and roughly 2 to 4 hours on the Upstox budget. It runs in the background, keeps what it reads, and can be stopped at any time.' : 'The Nifty 500 scan reads 500 companies, about 15 to 20 minutes on the Upstox budget. What it reads is kept, so a second run the same day is instant.'), (scope === 'nse' ? 'सारा NSE लगभग 2,800 कंपनियाँ और 2-4 घंटे। यह पृष्ठभूमि में चलता है, जो पढ़ा जाता है वह सहेजा जाता है और कभी भी रोका जा सकता है।' : 'निफ्टी 500 में 500 कंपनियाँ, लगभग 15-20 मिनट। जो पढ़ा जाता है वह सहेजा जाता है, इसलिए उसी दिन दूसरी बार तुरंत।')) + '</div>';
  } else {
    x += '<b>' + esc(bi('Scanned ' + scrWhen((mine && mine.at) || SCR_STATE.at), scrWhenHi((mine && mine.at) || SCR_STATE.at) + ' को स्कैन')) + '</b>';
    x += '<div class="small">' + esc(bi(read + ' of ' + (total || read) + ' companies read', (total || read) + ' में से ' + read + ' कंपनियाँ पढ़ी गईं')) + (mine && mine.missing ? esc(bi(' · ' + mine.missing + ' had no fundamentals', ' · ' + mine.missing + ' के आँकड़े नहीं मिले')) : '') + '</div>';
    if (partial) x += '<div class="small"><b>' + bi('PARTIAL', 'अधूरा') + '</b> — ' + bi('this is not the whole ' + (scope === 'nse' ? 'NSE' : 'Nifty 500') + '. Results below only cover what was read. Scan again to fill the rest.', 'यह पूरा ' + (scope === 'nse' ? 'NSE' : 'निफ्टी 500') + ' नहीं है। नीचे सिर्फ़ पढ़ी गई कंपनियाँ हैं। बाकी के लिए फिर स्कैन करें।') + '</div>';
    if (stale) x += '<div class="small"><b>' + bi('OLD', 'पुराना') + '</b> — ' + bi('this scan is more than a day old; fundamentals move when companies report.', 'यह स्कैन एक दिन से पुराना है; कंपनियों के नतीजों पर आँकड़े बदलते हैं।') + '</div>';
  }
  x += '</div>';
  return x;
}

// ================= 6.94: Data check - what is stored, what is missing, by name =================
// The rule this screen exists for: a problem is named, never counted in the abstract; a blank is shown as blank and
// never as zero; and nothing here is repaired. If something can be fixed, the row says what it would do and waits.
function dcMaster() {
  var SL = window.StockList, all = (SL && SL.allRows && SL.allRows()) || [];
  var isins = {}, syms = {};
  all.forEach(function (r) {
    var isin = String((r && r[2]) || '').toUpperCase();
    if (/^IN[A-Z0-9]{9}\d$/.test(isin)) isins[isin] = 1;
    var sy = String((r && r[0]) || '').toUpperCase();
    if (sy) syms[sy] = 1;
    var bse = String((r && r[4]) || '').toUpperCase();
    if (bse) syms[bse] = 1;
  });
  return { isins: isins, syms: syms, ok: Object.keys(isins).length > 500 };
}
function dcBlank(v) { return v === null || v === undefined || v === ''; }
function dcRowOf(h, quotes) {
  var price = null;
  if (h && h.type === 'stock' && h.symbol && quotes) {
    var q = quotes[window.C.yahooSymbol(h.symbol, h.exchange)];
    if (q && +q.price > 0) price = +q.price;
  }
  var qty = dcBlank(h && h.qty) ? null : +h.qty;
  return {
    id: (h && h.id) || '', type: (h && h.type) || '', name: (h && (h.name || h.symbol || h.bank)) || 'Unnamed entry',
    symbol: (h && h.symbol) || '', isin: String((h && h.isin) || '').toUpperCase(),
    qty: qty, price: price,
    value: (price !== null && qty !== null && qty > 0) ? price * qty : null,
    // 7.140: imported rows carry no stored invested amount, and this screen showed Rs 0 for a holding the portfolio
    // values at Rs 84,292. It now uses the portfolio's own arithmetic (quantity x average price) when the stored
    // amount is missing, so the two screens can never disagree about what a holding cost.
    invested: (function () {
      if (!dcBlank(h && h.invested) && +h.invested > 0) return +h.invested;
      if (qty !== null && +qty > 0 && +((h && h.avgPrice) || 0) > 0) return qty * +h.avgPrice;
      return dcBlank(h && h.invested) ? null : +h.invested;
    })(),
    source: (h && (h.src || h.source || h.broker)) || ''
  };
}
// pure: holdings + the exchange master + the quotes already on the device -> the whole report
function dcReport(holdings, master, quotes) {
  var rows = (holdings || []).map(function (h) { return dcRowOf(h, quotes); });
  var stocks = rows.filter(function (r) { return r.type === 'stock'; });
  var rep = {
    n: rows.length, rows: rows,
    blankIsin: stocks.filter(function (r) { return !r.isin; }),
    badIsin: stocks.filter(function (r) { return r.isin && !/^IN[A-Z0-9]{9}\d$/.test(r.isin); }),
    notInMaster: stocks.filter(function (r) { return r.isin && master && master.ok && !master.isins[r.isin]; }),
    symbolUnknown: stocks.filter(function (r) { return r.symbol && master && master.ok && !master.syms[String(r.symbol).toUpperCase()] && !(r.isin && master.isins[r.isin]); }),
    noPrice: stocks.filter(function (r) { return r.price === null; }),
    noQty: rows.filter(function (r) { return r.qty === null || r.qty === 0; }),
    valued: rows.filter(function (r) { return r.value !== null; }),
    shares: rows.reduce(function (a, r) { return a + ((r.type === 'stock' && r.qty) ? r.qty : 0); }, 0),
    invested: rows.reduce(function (a, r) { return a + (r.invested || 0); }, 0),
    value: rows.reduce(function (a, r) { return a + (r.value || 0); }, 0),
    sources: {}, masterOk: !!(master && master.ok)
  };
  rows.forEach(function (r) { var k = r.source || 'not recorded'; rep.sources[k] = (rep.sources[k] || 0) + 1; });
  // duplicates: the app's own rule (js/datacheck.js) when it is loaded, otherwise two rows on one ISIN
  var groups = [];
  if (window.DataCheck && window.DataCheck.findDuplicates) {
    try { groups = window.DataCheck.findDuplicates({ holdings: holdings || [], persons: [] }, { canon: function (x) { return x; }, ok: [] }) || []; } catch (e) { groups = []; }
  }
  if (!groups.length) {
    var by = {};
    stocks.forEach(function (r) { if (r.isin) { (by[r.isin] = by[r.isin] || []).push(r); } });
    Object.keys(by).forEach(function (k) { if (by[k].length > 1) groups.push({ holdings: by[k], isin: k }); });
  }
  rep.dupes = groups;
  return rep;
}
function dcList(list, extra) {
  if (!list.length) return '';
  return list.map(function (r) {
    return '<div class="scr-row"><span class="scr-sym">' + esc(r.symbol || r.name) + '</span><span class="scr-nm">' + esc(r.name) + '</span><span class="small">' + esc(extra(r)) + '</span></div>';
  }).join('');
}
// 6.103: he asked which companies in the app are not his. The list lives on his device and cannot be read from
// outside it, so this screen hands it over as plain text - every row with its ISIN, its quantity and where it came
// from. Nothing is changed, and a blank prints as blank so a missing figure can never look like a zero.
function dcCopyText(rep) {
  var L = [];
  L.push('MarketPulse Pro holdings list');
  L.push(rep.n + ' rows stored on this device, ' + C.fmtNum(rep.shares, 0) + ' shares');
  L.push('');
  (rep.rows || []).forEach(function (r, i) {
    var bits = [r.name || 'Unnamed entry'];
    if (r.symbol) bits.push(r.symbol);
    if (r.type) bits.push(r.type);
    bits.push(r.isin ? r.isin : 'ISIN blank');
    bits.push(dcBlank(r.qty) ? 'quantity blank' : C.fmtNum(r.qty, 0) + ' shares');
    bits.push(r.price === null ? 'no price' : 'price ' + C.fmtINR(r.price));
    bits.push(r.value === null ? 'value blank' : 'value ' + C.fmtINR(r.value));
    bits.push('source ' + (r.source || 'not recorded'));
    L.push((i + 1) + '. ' + bits.join(' \u00b7 '));
  });
  L.push('');
  L.push('Copying this list changed nothing on the device.');
  return L.join('\n');
}
function dcDraw(main) {
  var master = dcMaster();
  var rep = dcReport((S && S.holdings) || [], master, CACHE && CACHE.quotes);
  var x = '<div class="card scr-head"><div class="row between"><div><b>' + bi('Data check', 'डेटा जाँच') + '</b><div class="hint">' + bi('What is stored on this device, what is missing, by name. Nothing on this screen changes anything.', 'इस डिवाइस पर क्या सहेजा है, क्या नहीं मिला, नाम के साथ। यह स्क्रीन कुछ बदलती नहीं।') + '</div></div><div class="row gap"><button type="button" class="btn sm ghost" id="dcCopy">' + bi('Copy the list', 'सूची कॉपी करें') + '</button><button type="button" class="btn" id="dcAgain">' + bi('Check again', 'फिर जाँचें') + '</button></div></div></div>';

  // totals first, with the blanks named rather than filled in
  var stocksAll = rep.rows.filter(function (r) { return r.type === 'stock'; });
  var resolved = stocksAll.filter(function (r) { return r.isin && master && master.ok && master.isins[r.isin]; }).length;
  x += '<div class="card"><b>' + bi('Totals', 'कुल') + '</b>';
  // 6.95: a share of a whole, so it gets the ring - and the two counts are printed either side of it
  if (stocksAll.length) {
    x += '<div class="dc-ringrow">' + uiRing((resolved / stocksAll.length) * 100, resolved + '/' + stocksAll.length, 52)
      + '<div class="small">' + esc(bi(resolved + ' of ' + stocksAll.length + ' stock holdings have an ISIN that is in the exchange list',
        stocksAll.length + ' \u092e\u0947\u0902 \u0938\u0947 ' + resolved + ' \u0936\u0947\u092f\u0930 \u0915\u093e ISIN \u090f\u0915\u094d\u0938\u091a\u0947\u0902\u091c \u0938\u0942\u091a\u0940 \u092e\u0947\u0902 \u0939\u0948')) + '</div></div>';
  }
  x += '<div class="small mt">' + esc(bi(rep.n + ' holdings stored · ' + C.fmtNum(rep.shares, 0) + ' shares · invested ₹' + C.fmtNum(rep.invested, 0) + ' · current value ₹' + C.fmtNum(rep.value, 0),
    rep.n + ' होल्डिंग्स सहेजी · ' + C.fmtNum(rep.shares, 0) + ' शेयर · लगाया ₹' + C.fmtNum(rep.invested, 0) + ' · आज की कीमत ₹' + C.fmtNum(rep.value, 0))) + '</div>';
  if (rep.valued.length < rep.n) x += '<div class="small warn-t">' + esc(bi((rep.n - rep.valued.length) + ' of the ' + rep.n + ' have no value, so the current value above is the sum of the ' + rep.valued.length + ' that do. They are named below.',
    rep.n + ' में से ' + (rep.n - rep.valued.length) + ' की कीमत नहीं है, इसलिए ऊपर की कीमत सिर्फ़ ' + rep.valued.length + ' का जोड़ है। नीचे नाम हैं।')) + '</div>';
  var srcKeys = Object.keys(rep.sources);
  x += '<div class="small mt">' + esc(bi('Where the rows came from: ', 'पंक्तियाँ कहाँ से आईं: ') + srcKeys.map(function (k) { return k + ' (' + rep.sources[k] + ')'; }).join(' · ')) + '</div>';
  x += '</div>';

  // exchange list
  x += '<div class="card"><b>' + bi('Exchange list', 'एक्सचेंज सूची') + '</b>';
  x += '<div class="small">' + esc(rep.masterOk
    ? bi('The exchange instrument list loaded, so every stock ISIN was checked against it.', 'एक्सचेंज की सूची खुल गई, इसलिए हर शेयर का ISIN उससे जाँचा गया।')
    : bi('The exchange list did not load, so the ISIN check could not be made. That is a gap in this check, not a pass.', 'एक्सचेंज सूची नहीं खुली, इसलिए ISIN की जाँच नहीं हो सकी। यह जाँच में कमी है, पास नहीं।')) + '</div>';
  if (rep.blankIsin.length) {
    x += '<div class="small mt warn-t">' + esc(bi(rep.blankIsin.length + ' with no ISIN stored - the delisted filter cannot check these, and one of them is how a real share goes missing:', rep.blankIsin.length + ' में ISIN सहेजा ही नहीं है - इन्हें delisted फ़िल्टर जाँच नहीं सकता, और असली शेयर ऐसे ही गायब होता है:')) + '</div>';
    x += dcList(rep.blankIsin, function (r) { return bi('ISIN blank', 'ISIN खाली'); });
  }
  if (rep.badIsin.length) {
    x += '<div class="small mt warn-t">' + esc(bi(rep.badIsin.length + ' with an ISIN that is not the right shape:', rep.badIsin.length + ' का ISIN सही रूप में नहीं है:')) + '</div>';
    x += dcList(rep.badIsin, function (r) { return r.isin; });
  }
  if (rep.notInMaster.length) {
    x += '<div class="small mt warn-t">' + esc(bi(rep.notInMaster.length + ' whose ISIN is not in the exchange list - the delisted filter would leave these out:', rep.notInMaster.length + ' का ISIN एक्सचेंज सूची में नहीं है - delisted फ़िल्टर इन्हें हटा देगा:')) + '</div>';
    x += dcList(rep.notInMaster, function (r) { return r.isin; });
  }
  if (!rep.blankIsin.length && !rep.badIsin.length && !rep.notInMaster.length && rep.masterOk) {
    x += '<div class="small mt">' + esc(bi('Every stock holding has an ISIN and every one is in the exchange list. Nothing of yours would be left out.', 'हर शेयर का ISIN है और सब एक्सचेंज सूची में हैं। आपका कुछ भी बाहर नहीं जाएगा।')) + '</div>';
  }
  if (rep.symbolUnknown.length) {
    x += '<div class="small mt">' + esc(bi(rep.symbolUnknown.length + ' whose symbol is not in the exchange list either:', rep.symbolUnknown.length + ' का सिंबल भी एक्सचेंज सूची में नहीं:')) + '</div>';
    x += dcList(rep.symbolUnknown, function (r) { return r.symbol; });
  }
  x += '</div>';

  // price
  x += '<div class="card"><b>' + bi('Price', 'भाव') + '</b>';
  if (rep.noPrice.length) {
    x += '<div class="small mt warn-t">' + esc(bi(rep.noPrice.length + ' with no price from the source - their value is blank, not zero:', rep.noPrice.length + ' का भाव स्रोत से नहीं आया - इनकी कीमत खाली है, शून्य नहीं:')) + '</div>';
    x += dcList(rep.noPrice, function (r) { return bi('no price', 'भाव नहीं'); });
  } else {
    x += '<div class="small mt">' + esc(bi('Every stock holding has a price.', 'हर शेयर का भाव मिला।')) + '</div>';
  }
  x += '</div>';

  // incomplete
  x += '<div class="card"><b>' + bi('Incomplete entries', 'अधूरी एंट्री') + '</b>';
  if (rep.noQty.length) {
    x += '<div class="small mt warn-t">' + esc(bi(rep.noQty.length + ' with no quantity, or a quantity of zero:', rep.noQty.length + ' में संख्या नहीं है, या शून्य है:')) + '</div>';
    x += dcList(rep.noQty, function (r) { return dcBlank(r.qty) ? bi('quantity blank', 'संख्या खाली') : bi('quantity 0', 'संख्या 0'); });
  }
  if (rep.dupes.length) {
    x += '<div class="small mt warn-t">' + esc(bi(rep.dupes.length + ' duplicate group' + (rep.dupes.length === 1 ? '' : 's') + ' - the same holding stored more than once:', rep.dupes.length + ' डुप्लिकेट - एक ही होल्डिंग एक से ज़्यादा बार सहेजी गई:')) + '</div>';
    x += rep.dupes.map(function (g) {
      var hs = g.holdings || [];
      return '<div class="scr-row"><span class="scr-sym">' + esc((hs[0] && (hs[0].symbol || hs[0].name)) || g.isin || '') + '</span><span class="scr-nm">' + esc(hs.map(function (h) { return (h.name || h.symbol || 'entry') + ' · ' + (dcBlank(h.qty) ? bi('qty blank', 'संख्या खाली') : C.fmtNum(h.qty, 0) + ' sh'); }).join(' | ')) + '</span><span class="small">' + esc(bi(hs.length + ' rows', hs.length + ' पंक्तियाँ')) + '</span></div>';
    }).join('');
    x += '<div class="hint">' + esc(bi('Nothing has been merged. Merging these is a separate step that shows you the result before it is saved.', 'कुछ भी मिलाया नहीं गया। मिलाना अलग कदम है, जो सहेजने से पहले नतीजा दिखाता है।')) + '</div>';
  }
  if (!rep.noQty.length && !rep.dupes.length) x += '<div class="small mt">' + esc(bi('No incomplete entry found: every row has a quantity, and no holding is stored twice.', 'कोई अधूरी एंट्री नहीं मिली: हर पंक्ति में संख्या है, और कोई होल्डिंग दो बार नहीं है।')) + '</div>';
  x += '</div>';

  x += '<div class="card"><div class="hint">' + esc(bi('Where each part of the data came from: the exchange list is the instrument master the app carries, prices come from the price source in API keys, and the rows are whatever you imported or entered. A row that says "not recorded" had no source saved with it.', 'हर हिस्सा कहाँ से आया: एक्सचेंज सूची ऐप के पास की इंस्ट्रूमेंट मास्टर है, भाव API keys वाले स्रोत से, और पंक्तियाँ वही जो आपने आयात या दर्ज कीं। जिस पंक्ति में "not recorded" लिखा है, उसके साथ स्रोत सहेजा ही नहीं गया।')) + '</div></div>';

  main.innerHTML = x;
  var b = document.getElementById('dcAgain');
  if (b) b.onclick = function () { renderDataCheck(); };
  var cp = document.getElementById('dcCopy');
  if (cp) cp.onclick = function () {
    var t = dcCopyText(rep);
    var done = function () { toast(bi('The list is on your clipboard. Paste it in the chat.', 'सूची क्लिपबोर्ड पर है। चैट में पेस्ट कर दीजिए।')); };
    var fallback = function () {
      var ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e) { }
      ta.remove(); done();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, fallback); else fallback();
  };
}
// 7.34: a small "Screener running n of m" pill while it works behind another screen; a tap opens it
function scrBgBadge() {
  try {
    var el = document.getElementById('scrBgPill');
    var mk = !!(typeof SCR_MKT !== 'undefined' && SCR_MKT.busy);
    var on = (!!(SCR_STATE && SCR_STATE.running) || mk) && typeof tab !== 'undefined' && tab !== 'screener';
    if (!on) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement('button'); el.type = 'button'; el.id = 'scrBgPill'; el.className = 'scr-bg-pill';
      el.onclick = function () { setTab('screener'); };
      document.body.appendChild(el);
    }
    var d = mk ? (SCR_MKT.done || 0) : (SCR_STATE.done || 0), n = mk ? (SCR_MKT.total || 0) : (SCR_STATE.total || 0);
    el.textContent = '\u23F3 Screener ' + (n ? d + ' / ' + n : 'running');
  } catch (e) { }
}

function renderDataCheck(main) {
  if (typeof tab !== 'undefined' && tab !== 'datacheck') return; // 7.34: never replaces another screen
  main = main || document.getElementById('main');
  if (!main) return;
  main.innerHTML = '<div class="card"><b>' + bi('Data check', 'डेटा जाँच') + '</b><div class="hint">' + bi('Reading your stored data…', 'आपका सहेजा डेटा पढ़ा जा रहा है…') + '</div></div>';
  var go = function () { if (typeof tab !== 'undefined' && tab !== 'datacheck') return; try { dcDraw(main); } catch (e) { main.innerHTML = '<div class="card warn-t" role="alert">' + esc(bi('The check could not run: ' + ((e && e.message) || 'unknown error') + '. Nothing was changed.', 'जाँच नहीं चल सकी: ' + ((e && e.message) || 'अज्ञात गलती') + '। कुछ नहीं बदला।')) + '</div>'; } };
  if (window.StockList && window.StockList.load) { window.StockList.load().then(go, go); } else go();
}

// 7.36: the last run of "My holdings" (each preset / custom screen) is kept with its time in IndexedDB, so the results
// stay on screen after the app is closed or another screen is opened, until he runs it again.
function scrLastKey() { return 'last-mine:' + (SCR_STATE.preset === 'custom' ? 'c:' + SCR_STATE.customId : SCR_STATE.preset); }
function scrSaveLast() {
  if (SCR_STATE.scope !== 'mine' || !window.ScrCache || !SCR_STATE.rows.length) return;
  try { window.ScrCache.setMeta(scrLastKey(), { at: SCR_STATE.at, rows: JSON.parse(JSON.stringify(SCR_STATE.rows)), leftOut: SCR_STATE.leftOut || 0 }); } catch (e) { }
}
var SCR_LAST_TRIED = {};
function scrLoadLast() {
  if (SCR_STATE.scope !== 'mine' || SCR_STATE.running || SCR_STATE.rows.length || !window.ScrCache) return;
  var k = scrLastKey(); if (SCR_LAST_TRIED[k]) return; SCR_LAST_TRIED[k] = 1;
  window.ScrCache.meta(k).then(function (m) {
    if (!m || !m.rows || !m.rows.length || SCR_STATE.running || SCR_STATE.rows.length || scrLastKey() !== k || SCR_STATE.scope !== 'mine') return;
    SCR_STATE.rows = m.rows; SCR_STATE.at = m.at; SCR_STATE.leftOut = m.leftOut || 0; SCR_STATE.saved = true;
    renderScreener();
  });
}
