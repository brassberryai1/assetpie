/* MarketPulse Pro 5.01 · pure helpers for the shareholding watch, goals, tax estimate and earnings list. No DOM.
 * Browser: window.V5. Node: module.exports. Tested in tests/mv501.test.js. */
((root => {
  'use strict';
  const DAY = 86400000;
  const fin = v => typeof v === 'number' && isFinite(v);
  const r2 = v => Math.round(v * 100) / 100;
  // points of the company a holder gained or lost in one quarter that are worth a flag
  const SH_LIMITS = { promoter: 1, fii: 1.5, dii: 1.5 };
  function shChanges(d, lim) {
    lim = Object.assign({}, SH_LIMITS, lim || {});
    if (!d || !d.quarters || d.quarters.length < 2) return null;
    const n = d.quarters.length;
    const now = a => { return a && fin(a[n - 1]) ? a[n - 1] : NaN; };
    const dl = a => { return a && fin(a[n - 1]) && fin(a[n - 2]) ? r2(a[n - 1] - a[n - 2]) : NaN; };
    const c = { q: d.quarters[n - 1], prevQ: d.quarters[n - 2], promoter: now(d.promoters), fii: now(d.fiis), dii: now(d.diis), dPromoter: dl(d.promoters), dFii: dl(d.fiis), dDii: dl(d.diis), flags: [] };
    const add = (k, who, delta, limit, goodWhenUp) => {
      if (!fin(delta) || Math.abs(delta) < limit) return;
      const up = delta > 0;
      c.flags.push({ k: k + (up ? '-up' : '-down'), who: who, delta: delta, bad: goodWhenUp ? !up : false, t: `${who} ${up ? 'raised' : 'cut'} their stake by ${Math.abs(delta).toFixed(2)} pts` });
    };
    add('promoter', 'Promoters', c.dPromoter, lim.promoter, true);
    add('fii', 'FIIs', c.dFii, lim.fii, true);
    add('dii', 'DIIs', c.dDii, lim.dii, true);
    c.score = Math.max(fin(c.dPromoter) ? Math.abs(c.dPromoter) / lim.promoter : 0, fin(c.dFii) ? Math.abs(c.dFii) / lim.fii : 0, fin(c.dDii) ? Math.abs(c.dDii) / lim.dii : 0);
    return c;
  }
  // months from now to a date (YYYY-MM-DD), rounded up, at least 0
  function monthsTo(dateStr, nowMs) {
    const t = Date.parse(dateStr + 'T00:00:00Z'); if (!fin(t)) return NaN;
    return Math.max(0, Math.ceil((t - nowMs) / (DAY * 30.4375)));
  }
  // goal: { target, date }. value: what the goal tracks today. Returns progress and the monthly amount still needed.
  function goalPlan(goal, value, nowMs, annualReturn) {
    const target = +goal.target; const v = fin(value) ? value : 0;
    if (!(target > 0)) return null;
    const pct = Math.max(0, Math.min(100, v / target * 100));
    const m = monthsTo(goal.date, nowMs);
    const gap = Math.max(0, target - v);
    const out = { pct: pct, gap: gap, months: m, status: gap <= 0 ? 'done' : (m === 0 ? 'overdue' : 'on') };
    if (out.status === 'on') {
      out.flat = gap / m;
      const r = Math.pow(1 + (annualReturn == null ? 0.1 : annualReturn), 1 / 12) - 1;
      const grown = v * Math.pow(1 + r, m);
      const f = r > 0 ? (Math.pow(1 + r, m) - 1) / r : m;
      out.grow = Math.max(0, (target - grown) / f);
    }
    return out;
  }
  // Indian financial year of an ISO date: Apr to Mar
  function fyOf(dateStr) {
    const t = Date.parse(String(dateStr).slice(0, 10) + 'T00:00:00Z'); if (!fin(t)) return '';
    const d = new Date(t), y = d.getUTCFullYear(), m = d.getUTCMonth();
    const a = m >= 3 ? y : y - 1;
    return a + '-' + String(a + 1).slice(2);
  }
  // Realised gains on stock sales in one FY, split short / long term by the holding's oldest purchase date.
  const TAX_RATES = { stcg: 0.2, ltcg: 0.125, exempt: 125000 };
  function taxReport(holdings, fy, rates) {
    rates = Object.assign({}, TAX_RATES, rates || {});
    const o = { fy: fy, st: 0, lt: 0, unknown: 0, n: 0, items: [], rates: rates };
    (holdings || []).forEach(h => {
      if (!h || h.type !== 'stock' || !Array.isArray(h.txns)) return;
      h.txns.forEach(x => {
        if (x.t !== 'sell' || !x.date || fyOf(x.date) !== fy || !fin(+x.pnl)) return;
        const sold = Date.parse(x.date.slice(0, 10) + 'T00:00:00Z'), bought = h.buyDate ? Date.parse(String(h.buyDate).slice(0, 10) + 'T00:00:00Z') : NaN;
        let term = 'unknown';
        if (fin(sold) && fin(bought)) term = (sold - bought) / DAY > 365 ? 'long' : 'short';
        const g = +x.pnl;
        if (term === 'long') o.lt += g; else if (term === 'short') o.st += g; else o.unknown += g;
        o.n++; o.items.push({ sym: h.symbol, name: h.name || h.symbol, date: x.date, qty: +x.qty, gain: g, term: term });
      });
    });
    let st = o.st, lt = o.lt;
    if (st < 0) { lt += st; st = 0; }
    if (lt < 0) lt = 0;
    o.taxableLt = Math.max(0, lt - rates.exempt);
    o.tax = Math.round(st * rates.stcg + o.taxableLt * rates.ltcg);
    o.items.sort((a, b) => { return a.date < b.date ? 1 : -1; });
    return o;
  }
  function fyList(holdings) {
    const set = {};
    (holdings || []).forEach(h => { (h.txns || []).forEach(x => { if (x.t === 'sell' && x.date) { const f = fyOf(x.date); if (f) set[f] = 1; } }); });
    return Object.keys(set).sort().reverse();
  }
  // results dates for held stocks inside the next N days, soonest first
  function earningsAhead(events, syms, nowMs, days) {
    const from = nowMs - DAY, to = nowMs + days * DAY;
    return (events || []).filter(e => { return e.type === 'results' && syms[e.sym] && e.date >= from && e.date <= to; }).sort((a, b) => { return a.date - b.date; });
  }
  // Unrealised loss positions sorted by largest loss first, plus ₹1.25L LTCG exemption meter data.
  function taxHarvestCandidates(holdings, priceLookup, fy, rates, nowMs) {
    rates = Object.assign({}, TAX_RATES, rates || {});
    const now = fin(nowMs) ? nowMs : Date.now();
    const lookup = typeof priceLookup === 'function'
      ? priceLookup
      : (h => { return priceLookup && h ? (+priceLookup[h.symbol] || +priceLookup[h.id] || 0) : 0; });
    const items = [];
    let totalLoss = 0, totalOffset = 0;
    (holdings || []).forEach(h => {
      if (!h || h.type !== 'stock') return;
      const qty = +h.qty || 0, avg = +h.avgPrice || 0, px = +lookup(h) || 0;
      if (!(qty > 0 && avg > 0 && px > 0)) return;
      const gain = (px - avg) * qty;
      if (!(gain < 0)) return;
      const bought = h.buyDate ? Date.parse(String(h.buyDate).slice(0, 10) + 'T00:00:00Z') : NaN;
      let term = 'unknown';
      if (fin(bought)) term = (now - bought) / DAY > 365 ? 'long' : 'short';
      const rate = term === 'short' ? rates.stcg : rates.ltcg;
      const offset = Math.round(Math.abs(gain) * rate);
      totalLoss += gain;
      totalOffset += offset;
      items.push({ sym: h.symbol, name: h.name || h.symbol, qty: qty, avg: avg, price: px, gain: gain, term: term, rate: rate, offset: offset });
    });
    items.sort((a, b) => { return a.gain - b.gain; });
    let ltNet = 0;
    if (fy) {
      const r = taxReport(holdings, fy, rates);
      ltNet = r.lt + (r.st < 0 ? r.st : 0);
    }
    const used = Math.min(rates.exempt, Math.max(0, ltNet));
    const remaining = Math.max(0, rates.exempt - used);
    const pct = rates.exempt > 0 ? Math.min(100, Math.round((used / rates.exempt) * 100)) : 0;
    return {
      items: items,
      totalLoss: totalLoss,
      totalOffset: totalOffset,
      ltcgMeter: { exempt: rates.exempt, used: used, remaining: remaining, pct: pct }
    };
  }
  const api = { SH_LIMITS: SH_LIMITS, TAX_RATES: TAX_RATES, shChanges: shChanges, monthsTo: monthsTo, goalPlan: goalPlan, fyOf: fyOf, taxReport: taxReport, fyList: fyList, taxHarvestCandidates: taxHarvestCandidates, earningsAhead: earningsAhead };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.V5 = api;
}))(typeof window !== 'undefined' ? window : this);
