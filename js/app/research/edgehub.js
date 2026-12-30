/* MarketPulse Pro · 7.205: Edge Analytics & Market Radar Hub (loaded on demand via LAZY.edgehub).
 * Built purely from data already on the device (S.holdings, CACHE.quotes, CACHE.events, StockAnalysis cache)
 * and the repo's real NSE daily files (data/nse/eod.json, history.json, candles.json, index-constituents.json,
 * plus optional daily Python outputs edge_breadth.json, sector_rotation.json, fii_dii.json).
 * Zero mock figures: any metric whose source is not on this device says so plainly. */
'use strict';

var EDGE_STATE = {
  view: 'home',
  myOnly: true,
  ddSort: 'deep',
  rsSort: 'rank',
  patFilter: 'all',
  scoreSym: '',
  calFilter: 'all',
  secSel: '',
  eod: null,
  hist: null,
  cnd: null,
  ic: null,
  eb: null,
  sr: null,
  fd: null,
  loading: false,
  loadedAt: 0
};

var EDGE_TILES = [
  { key: 'home', label: 'Analytics Home', icon: 'an_home', desc: 'Overview & ADR' },
  { key: 'rotation', label: 'Sector Rotation', icon: 'an_rotation', desc: 'RRG 4 quadrants' },
  { key: 'drawdown', label: '52W Drawdown', icon: 'an_drawdown', desc: 'High correction %' },
  { key: 'rs', label: 'RS Rating', icon: 'an_rs', desc: '1–99 relative rank' },
  { key: 'patterns', label: 'NR7 & Breakouts', icon: 'an_patterns', desc: '4,683 NSE stocks' },
  { key: 'score', label: 'Fund. Score', icon: 'an_score', desc: '0–100 checklist' },
  { key: 'calendar', label: 'Action Calendar', icon: 'an_calendar', desc: 'Div · Split · FD' },
  { key: 'radar', label: 'Deals & Filings', icon: 'an_radar', desc: 'FII · IPO · SME' }
];

function edgeFetchJson(url) {
  return fetch(url, { cache: 'no-cache' })
    .then(r => (r.ok ? r.json() : null))
    .catch(() => null);
}

function edgeEnsureData(force) {
  if (!force && EDGE_STATE.loadedAt && Date.now() - EDGE_STATE.loadedAt < 300000) {
    return Promise.resolve();
  }
  if (EDGE_STATE.loading) return EDGE_STATE.loading;
  EDGE_STATE.loading = Promise.all([
    edgeFetchJson('data/nse/eod.json'),
    edgeFetchJson('data/nse/history.json'),
    edgeFetchJson('data/nse/candles.json'),
    edgeFetchJson('data/nse/index-constituents.json'),
    edgeFetchJson('data/nse/edge_breadth.json'),
    edgeFetchJson('data/nse/sector_rotation.json'),
    edgeFetchJson('data/nse/fii_dii.json')
  ]).then(res => {
    EDGE_STATE.eod = res[0];
    EDGE_STATE.hist = res[1];
    EDGE_STATE.cnd = res[2];
    EDGE_STATE.ic = res[3];
    EDGE_STATE.eb = res[4];
    EDGE_STATE.sr = res[5];
    EDGE_STATE.fd = res[6];
    EDGE_STATE.loadedAt = Date.now();
    EDGE_STATE.loading = false;
  }, () => {
    EDGE_STATE.loading = false;
  });
  return EDGE_STATE.loading;
}

function edgeBaseSym(h) {
  if (!h) return '';
  let s = String(h.symbol || h.nse || h.ticker || '').toUpperCase().trim();
  s = s.replace(/\.(NS|BO|NSE|BSE)$/i, '');
  return s;
}

function edgeHoldingMap() {
  const map = {};
  const list = (typeof S !== 'undefined' && S && Array.isArray(S.holdings)) ? S.holdings : [];
  for (let i = 0; i < list.length; i++) {
    const h = list[i];
    if (!h || (h.type !== 'stock' && h.type !== 'etf')) continue;
    const sym = edgeBaseSym(h);
    if (!sym) continue;
    if (!map[sym]) {
      map[sym] = { sym, name: h.name || sym, qty: 0, avg: 0, inv: 0, val: 0, ids: [] };
    }
    const q = +h.qty || 0;
    const inv = (+h.invested || (q * (+h.avgPrice || 0))) || 0;
    map[sym].qty += q;
    map[sym].inv += inv;
    map[sym].ids.push(h.id);
  }
  Object.keys(map).forEach(k => {
    const o = map[k];
    o.avg = o.qty > 0 ? o.inv / o.qty : 0;
    const p = edgeQuoteOf(k);
    o.cmp = p ? p.cmp : 0;
    o.pc = p ? p.pc : 0;
    o.h52 = p ? p.h52 : 0;
    o.l52 = p ? p.l52 : 0;
    o.val = o.cmp > 0 ? o.qty * o.cmp : o.inv;
  });
  return map;
}

function edgeEodRow(sym) {
  const q = EDGE_STATE.eod && EDGE_STATE.eod.q;
  if (!q || !sym) return null;
  const arr = q[sym];
  if (!Array.isArray(arr) || arr.length < 5) return null;
  return {
    o: +arr[0] || 0,
    h: +arr[1] || 0,
    l: +arr[2] || 0,
    c: +arr[3] || 0,
    pc: +arr[4] || 0,
    v: +arr[5] || 0,
    h52: +arr[6] || 0,
    l52: +arr[7] || 0
  };
}

function edgeQuoteOf(sym) {
  const e = edgeEodRow(sym);
  let cmp = e ? e.c : 0;
  let pc = e ? e.pc : 0;
  let h52 = e ? e.h52 : 0;
  let l52 = e ? e.l52 : 0;
  try {
    const yk = (typeof C !== 'undefined' && C.yahooSymbol) ? C.yahooSymbol(sym, 'NSE') : sym + '.NS';
    const qq = (typeof CACHE !== 'undefined' && CACHE && CACHE.quotes) ? (CACHE.quotes[yk] || CACHE.quotes[sym]) : null;
    if (qq && +qq.price > 0) {
      cmp = +qq.price;
      if (+qq.prevClose > 0) pc = +qq.prevClose;
      if (+qq.fiftyTwoWeekHigh > 0) h52 = Math.max(h52, +qq.fiftyTwoWeekHigh);
      if (+qq.fiftyTwoWeekLow > 0) l52 = l52 > 0 ? Math.min(l52, +qq.fiftyTwoWeekLow) : +qq.fiftyTwoWeekLow;
    }
  } catch (err) { }
  if (!h52 && EDGE_STATE.hist && EDGE_STATE.hist.s && Array.isArray(EDGE_STATE.hist.s[sym])) {
    const arr = EDGE_STATE.hist.s[sym];
    const tail = arr.slice(-252);
    let mx = 0, mn = Infinity;
    for (let i = 0; i < tail.length; i++) {
      const v = +tail[i];
      if (v > mx) mx = v;
      if (v > 0 && v < mn) mn = v;
    }
    if (mx > 0) h52 = mx;
    if (isFinite(mn)) l52 = mn;
  }
  return cmp > 0 ? { cmp, pc, h52, l52, chg: pc > 0 ? (cmp / pc - 1) * 100 : null } : null;
}

function edgeMarketBreadth() {
  if (EDGE_STATE.eb && EDGE_STATE.eb.adv !== undefined) {
    return EDGE_STATE.eb;
  }
  const q = EDGE_STATE.eod && EDGE_STATE.eod.q;
  if (!q) return null;
  let adv = 0, dec = 0, unch = 0, nearHigh = 0, nearLow = 0, total = 0;
  const keys = Object.keys(q);
  for (let i = 0; i < keys.length; i++) {
    const r = edgeEodRow(keys[i]);
    if (!r || r.c <= 0 || r.pc <= 0) continue;
    total++;
    const ch = (r.c / r.pc - 1) * 100;
    if (ch > 0.05) adv++;
    else if (ch < -0.05) dec++;
    else unch++;
    if (r.h52 > 0 && r.c >= r.h52 * 0.97) nearHigh++;
    if (r.l52 > 0 && r.c <= r.l52 * 1.03) nearLow++;
  }
  return {
    asOf: EDGE_STATE.eod.date || '',
    total, adv, dec, unch,
    adr: dec > 0 ? adv / dec : null,
    nearHigh, nearLow,
    above50Pct: EDGE_STATE.cnd && typeof EDGE_STATE.cnd.above50 === 'number' ? EDGE_STATE.cnd.above50 : null
  };
}

function edgeIndexSyms(entry) {
  if (Array.isArray(entry)) return entry.map(x => (Array.isArray(x) ? x[0] : x)).filter(Boolean);
  if (entry && Array.isArray(entry.rows)) return entry.rows.map(x => (Array.isArray(x) ? x[0] : '')).filter(Boolean);
  return [];
}

function edgeComputeSectors(hMap) {
  const ic = EDGE_STATE.ic && EDGE_STATE.ic.indices;
  if (EDGE_STATE.sr && Array.isArray(EDGE_STATE.sr.sectors) && EDGE_STATE.sr.sectors.length) {
    return EDGE_STATE.sr.sectors.map(s => {
      const syms = ic ? edgeIndexSyms(ic[s.fullName || s.name]) : [];
      const held = syms.filter(sym => !!hMap[sym]);
      return Object.assign({}, s, { heldCount: held.length, heldSyms: held, constituents: syms });
    });
  }
  if (!ic) return [];
  const niftyChg = edgeIndexAvgChg(edgeIndexSyms(ic['NIFTY 50']));
  const out = [];
  Object.keys(ic).forEach(name => {
    if (/NIFTY (50|100|MIDCAP|SMALLCAP)/i.test(name)) return;
    const syms = edgeIndexSyms(ic[name]);
    let sum = 0, n = 0, up = 0;
    const held = [];
    for (let i = 0; i < syms.length; i++) {
      const s = syms[i];
      if (hMap[s]) held.push(s);
      const r = edgeEodRow(s);
      if (r && r.c > 0 && r.pc > 0) {
        const ch = (r.c / r.pc - 1) * 100;
        sum += ch;
        n++;
        if (ch > 0) up++;
      }
    }
    if (!n) return;
    const avg = sum / n;
    const breadth = (up / n) * 100;
    const rsRatio = 100 + (avg - niftyChg) * 5;
    const rsMom = 100 + (breadth - 50) * 0.14;
    let quad = 'Improving';
    if (rsRatio >= 100 && rsMom >= 100) quad = 'Leading';
    else if (rsRatio >= 100 && rsMom < 100) quad = 'Weakening';
    else if (rsRatio < 100 && rsMom < 100) quad = 'Lagging';
    out.push({
      name: name.replace(/^NIFTY\s+/i, ''),
      fullName: name,
      avgChg: avg,
      breadthPct: breadth,
      rsRatio: +rsRatio.toFixed(2),
      rsMom: +rsMom.toFixed(2),
      quad,
      count: n,
      heldCount: held.length,
      heldSyms: held,
      constituents: syms
    });
  });
  return out.sort((a, b) => b.rsRatio - a.rsRatio);
}

function edgeIndexAvgChg(syms) {
  let sum = 0, n = 0;
  for (let i = 0; i < syms.length; i++) {
    const r = edgeEodRow(syms[i]);
    if (r && r.c > 0 && r.pc > 0) {
      sum += (r.c / r.pc - 1) * 100;
      n++;
    }
  }
  return n ? sum / n : 0;
}

function edgeRrgSvg(sectors) {
  if (!sectors.length) return '';
  const w = 320, h = 220, cx = w / 2, cy = h / 2;
  const maxDx = Math.max(4, ...sectors.map(s => Math.abs(s.rsRatio - 100)));
  const maxDy = Math.max(4, ...sectors.map(s => Math.abs(s.rsMom - 100)));
  const dots = sectors.map(s => {
    const x = cx + ((s.rsRatio - 100) / maxDx) * (cx - 28);
    const y = cy - ((s.rsMom - 100) / maxDy) * (cy - 24);
    const col = s.quad === 'Leading' ? '#16a34a' : (s.quad === 'Weakening' ? '#d97706' : (s.quad === 'Lagging' ? '#dc2626' : '#2563eb'));
    const r = s.heldCount > 0 ? 7 : 5;
    return `<g><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${col}" fill-opacity=".9" stroke="#fff" stroke-width="1.4"/><text x="${x.toFixed(1)}" y="${(y - 9).toFixed(1)}" font-size="8.5" font-weight="700" text-anchor="middle" fill="currentColor">${esc(s.name)}</text></g>`;
  }).join('');
  return `<svg class="eh-rrg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Sector Rotation 4-quadrant chart">
    <rect x="0" y="0" width="${cx}" height="${cy}" fill="#2563eb" opacity=".06"/>
    <rect x="${cx}" y="0" width="${cx}" height="${cy}" fill="#16a34a" opacity=".08"/>
    <rect x="0" y="${cy}" width="${cx}" height="${cy}" fill="#dc2626" opacity=".07"/>
    <rect x="${cx}" y="${cy}" width="${cx}" height="${cy}" fill="#d97706" opacity=".07"/>
    <line x1="${cx}" y1="0" x2="${cx}" y2="${h}" stroke="currentColor" stroke-opacity=".22" stroke-dasharray="3 3"/>
    <line x1="0" y1="${cy}" x2="${w}" y2="${cy}" stroke="currentColor" stroke-opacity=".22" stroke-dasharray="3 3"/>
    <text x="8" y="13" font-size="8.5" font-weight="700" fill="#2563eb">Improving</text>
    <text x="${w - 8}" y="13" font-size="8.5" font-weight="700" text-anchor="end" fill="#16a34a">Leading</text>
    <text x="8" y="${h - 7}" font-size="8.5" font-weight="700" fill="#dc2626">Lagging</text>
    <text x="${w - 8}" y="${h - 7}" font-size="8.5" font-weight="700" text-anchor="end" fill="#d97706">Weakening</text>
    ${dots}
  </svg>`;
}

function edgeDrawdownRows(hMap, myOnly) {
  const out = [];
  const src = myOnly ? Object.keys(hMap) : Object.keys((EDGE_STATE.eod && EDGE_STATE.eod.q) || {});
  for (let i = 0; i < src.length; i++) {
    const sym = src[i];
    const h = hMap[sym];
    const q = edgeQuoteOf(sym);
    if (!q || !q.cmp || !q.h52 || q.h52 <= 0) continue;
    const dd = ((q.cmp - q.h52) / q.h52) * 100;
    out.push({
      sym,
      name: (h && h.name) || sym,
      cmp: q.cmp,
      h52: q.h52,
      dd,
      val: h ? h.val : 0,
      held: !!h,
      id: h && h.ids[0]
    });
  }
  if (EDGE_STATE.ddSort === 'near') out.sort((a, b) => b.dd - a.dd);
  else if (EDGE_STATE.ddSort === 'val') out.sort((a, b) => b.val - a.val);
  else out.sort((a, b) => a.dd - b.dd);
  return myOnly ? out : out.slice(0, 80);
}

function edgeRsRows(hMap, myOnly) {
  const hs = (EDGE_STATE.hist && EDGE_STATE.hist.s) || {};
  const syms = Object.keys(hs);
  const raw = [];
  for (let i = 0; i < syms.length; i++) {
    const sym = syms[i];
    const arr = hs[sym];
    if (!Array.isArray(arr) || arr.length < 65) continue;
    const last = +arr[arr.length - 1];
    if (!last) continue;
    const r3 = arr.length > 63 && +arr[arr.length - 64] ? (last / +arr[arr.length - 64] - 1) * 100 : null;
    const r6 = arr.length > 126 && +arr[arr.length - 127] ? (last / +arr[arr.length - 127] - 1) * 100 : null;
    const r12 = arr.length > 250 && +arr[arr.length - 251] ? (last / +arr[arr.length - 251] - 1) * 100 : null;
    let w = 0, s = 0;
    if (r3 !== null) { s += r3 * 0.4; w += 0.4; }
    if (r6 !== null) { s += r6 * 0.3; w += 0.3; }
    if (r12 !== null) { s += r12 * 0.3; w += 0.3; }
    if (!w) continue;
    raw.push({
      sym,
      name: (hMap[sym] && hMap[sym].name) || sym,
      cmp: last,
      r3, r6, r12,
      blend: s / w,
      held: !!hMap[sym],
      id: hMap[sym] && hMap[sym].ids[0]
    });
  }
  const sorted = raw.slice().sort((a, b) => a.blend - b.blend);
  const n = sorted.length;
  sorted.forEach((o, i) => {
    o.rank = n > 1 ? Math.max(1, Math.min(99, Math.round(1 + (i / (n - 1)) * 98))) : 50;
  });
  let view = myOnly ? raw.filter(o => o.held) : raw;
  if (EDGE_STATE.rsSort === 'low') view.sort((a, b) => a.rank - b.rank);
  else view.sort((a, b) => b.rank - a.rank);
  return { rows: view, totalUniverse: n };
}

function edgePatternRows(hMap, myOnly, flt) {
  const list = (EDGE_STATE.cnd && Array.isArray(EDGE_STATE.cnd.rows)) ? EDGE_STATE.cnd.rows : [];
  let rows = list.map(r => Object.assign({}, r, { held: !!hMap[r.s], id: hMap[r.s] && hMap[r.s].ids[0] }));
  if (myOnly) rows = rows.filter(r => r.held);
  if (flt === 'pocket') rows = rows.filter(r => (r.hit || []).indexOf('pocket') >= 0);
  else if (flt === 'vcp') rows = rows.filter(r => (r.hit || []).indexOf('vcp') >= 0);
  else if (flt === 'bb') rows = rows.filter(r => (r.hit || []).indexOf('bb') >= 0);
  else if (flt === 'vol') rows = rows.filter(r => (+r.vr || 0) >= 2.5);
  else if (flt === 'del') rows = rows.filter(r => (+r.dp || 0) >= 50);
  return rows.sort((a, b) => (+b.sc || 0) - (+a.sc || 0) || (+b.vr || 0) - (+a.vr || 0));
}

function edgeCalcFundScore(vals) {
  let score = 0, used = 0;
  const rows = [];
  const add = (label, v, maxPts, fn, fmt) => {
    const has = v !== '' && v !== null && v !== undefined && isFinite(+v);
    if (!has) { rows.push({ label, val: '—', pts: null, max: maxPts }); return; }
    const n = +v;
    const pts = fn(n);
    score += pts;
    used += maxPts;
    rows.push({ label, val: fmt(n), pts, max: maxPts });
  };
  add('ROCE / ROE', vals.roe, 25, n => (n > 20 ? 25 : (n >= 12 ? 15 : 5)), n => n.toFixed(1) + '%');
  add('Debt / Equity', vals.de, 20, n => (n < 0.3 ? 20 : (n <= 1.0 ? 10 : 0)), n => n.toFixed(2));
  add('3Y Profit CAGR', vals.cagr, 25, n => (n > 15 ? 25 : (n >= 8 ? 15 : 5)), n => n.toFixed(1) + '%');
  add('PEG Ratio', vals.peg, 15, n => (n > 0 && n < 1.5 ? 15 : (n <= 2.5 ? 8 : 0)), n => n.toFixed(2));
  add('Promoter Pledging', vals.pledge, 15, n => (n === 0 ? 15 : (n < 5 ? 8 : 0)), n => n.toFixed(1) + '%');
  return { score, used, rows };
}

function edgeCalendarRows(hMap, myOnly, flt) {
  const out = [];
  const today = new Date().toISOString().slice(0, 10);
  try {
    const evs = (typeof CACHE !== 'undefined' && CACHE && CACHE.events && Array.isArray(CACHE.events.list)) ? CACHE.events.list : [];
    for (let i = 0; i < evs.length; i++) {
      const e = evs[i];
      if (!e || !e.date) continue;
      const sym = String(e.symbol || '').toUpperCase().replace(/\.(NS|BO)$/i, '');
      const held = !!hMap[sym];
      if (myOnly && !held) continue;
      const kind = e.type === 'dividend' ? 'dividend' : (e.type === 'results' ? 'results' : (/split|bonus/i.test(String(e.purpose || e.type || '')) ? 'split' : 'other'));
      if (flt !== 'all' && kind !== flt) continue;
      out.push({ date: e.date, kind, title: sym || e.company || 'Corporate event', sub: e.purpose || e.subject || e.type || '', held, upcoming: e.date >= today });
    }
  } catch (err) { }
  if (flt === 'all' || flt === 'fd') {
    const list = (typeof S !== 'undefined' && S && Array.isArray(S.holdings)) ? S.holdings : [];
    for (let i = 0; i < list.length; i++) {
      const h = list[i];
      if (!h || h.type !== 'fd' || !h.maturityDate) continue;
      const d = String(h.maturityDate).slice(0, 10);
      out.push({ date: d, kind: 'fd', title: h.name || h.bank || 'FD Maturity', sub: (h.rate ? h.rate + '% · ' : '') + (h.maturityAmount ? '₹' + Math.round(+h.maturityAmount).toLocaleString('en-IN') : 'FD maturing'), held: true, upcoming: d >= today });
    }
  }
  return out.sort((a, b) => (a.upcoming !== b.upcoming ? (a.upcoming ? -1 : 1) : (a.upcoming ? (a.date < b.date ? -1 : 1) : (a.date < b.date ? 1 : -1)))).slice(0, 100);
}

function edgeHubTabsHtml() {
  return `<div class="eh-tabs">${EDGE_TILES.map(t => `<button type="button" class="eh-tab${EDGE_STATE.view === t.key ? ' on' : ''}" data-ehview="${esc(t.key)}">${esc(t.label)}</button>`).join('')}</div>`;
}

function edgeMyToggleHtml() {
  return `<label class="eh-toggle"><input type="checkbox" id="ehMyOnly"${EDGE_STATE.myOnly ? ' checked' : ''}><span>My Holdings Only</span></label>`;
}

function edgeFmtPct(v) {
  if (v === null || v === undefined || !isFinite(+v)) return '—';
  return (+v >= 0 ? '+' : '') + (+v).toFixed(2) + '%';
}

function edgeRenderView(view, hMap) {
  const heldCount = Object.keys(hMap).length;
  const br = edgeMarketBreadth();
  if (view === 'home') {
    const tiles = EDGE_TILES.filter(t => t.key !== 'home').map(t => {
      const ic = (typeof navIcon3d === 'function') ? navIcon3d(t.icon) : '';
      return `<button type="button" class="mf-hub-tile" data-ehview="${esc(t.key)}"><span class="nrg-icbox">${ic}</span><span class="nrg-glbl">${esc(t.label)}</span></button>`;
    }).join('');
    const myPat = edgePatternRows(hMap, true, 'all').length;
    const ddAll = edgeDrawdownRows(hMap, true);
    const deepCount = ddAll.filter(r => r.dd <= -20).length;
    return `<div class="eh-kpis">
      <div class="eh-kpi"><small>NSE Adv / Dec</small><b>${br ? (br.adv + ' / ' + br.dec) : '—'}</b><span>${br && br.adr !== null ? 'ADR ' + br.adr.toFixed(2) : (br ? br.asOf : 'loading')}</span></div>
      <div class="eh-kpi"><small>Above 50 DMA</small><b>${br && br.above50Pct !== null ? br.above50Pct + '%' : '—'}</b><span>${br && br.above50Pct !== null ? (br.above50Pct < 20 ? 'Oversold' : (br.above50Pct > 80 ? 'Overbought' : 'Neutral')) : 'Scan needed'}</span></div>
      <div class="eh-kpi"><small>My Holdings</small><b>${heldCount}</b><span>${deepCount} down ≥20%</span></div>
      <div class="eh-kpi"><small>Pattern Hits</small><b>${myPat}</b><span>of ${EDGE_STATE.cnd ? EDGE_STATE.cnd.rows.length : 0} daily</span></div>
    </div>
    <section class="card mf-hub-card"><div class="mf-hub-head"><h3>Edge Analytics</h3><span class="muted small">Real NSE &amp; portfolio data</span></div><div class="mf-hub-grid">${tiles}</div></section>
    <div class="card"><p class="hint" style="margin:0">Every report uses your live holdings, cached quotes, and the daily NSE snapshots (${esc((EDGE_STATE.eod && EDGE_STATE.eod.date) || 'loading')}). No mock scores or estimated targets are shown.</p></div>`;
  }

  if (view === 'rotation') {
    const sectors = edgeComputeSectors(hMap);
    const show = EDGE_STATE.myOnly ? sectors.filter(s => s.heldCount > 0) : sectors;
    const activeSec = show.filter(s => s.name === EDGE_STATE.secSel)[0];
    const rowsHtml = show.map(s => {
      const qCls = s.quad === 'Leading' ? 'gain' : (s.quad === 'Lagging' ? 'loss' : 'eh-warn');
      return `<button type="button" class="eh-row${EDGE_STATE.secSel === s.name ? ' on' : ''}" data-ehsec="${esc(s.name)}">
        <div class="eh-rmain"><b>${esc(s.name)}</b><small class="muted">${s.count} stocks · ${s.heldCount} held · ${s.breadthPct.toFixed(0)}% rising</small></div>
        <div class="eh-rright"><b class="${s.avgChg >= 0 ? 'gain' : 'loss'}">${edgeFmtPct(s.avgChg)}</b><small class="${qCls}">${esc(s.quad)}</small></div>
      </button>`;
    }).join('');
    const detail = activeSec ? `<div class="card"><b>${esc(activeSec.fullName)} · ${activeSec.heldCount} of your stocks</b><div class="eh-pills">${activeSec.constituents.map(sym => `<span class="eh-tag${hMap[sym] ? ' held' : ''}">${esc(sym)}</span>`).join('')}</div></div>` : '';
    return `<div class="card"><div class="eh-head-row"><b>Sector Rotation (RRG)</b>${edgeMyToggleHtml()}</div>
      <p class="hint" style="margin:4px 0 8px">${EDGE_STATE.sr ? '20-day Relative Strength & momentum from daily NSE pipeline.' : 'Live session Relative Strength vs Nifty 50 equal-weight average and sector breadth (' + esc((EDGE_STATE.eod && EDGE_STATE.eod.date) || '—') + '). Larger dots = sectors you hold.'}</p>
      ${edgeRrgSvg(show)}</div>
      <div class="eh-list">${rowsHtml || '<div class="card"><p class="hint">No sectors match this filter.</p></div>'}</div>${detail}`;
  }

  if (view === 'drawdown') {
    const rows = edgeDrawdownRows(hMap, EDGE_STATE.myOnly);
    const bNear = rows.filter(r => r.dd >= -5).length;
    const bMild = rows.filter(r => r.dd < -5 && r.dd >= -15).length;
    const bCorr = rows.filter(r => r.dd < -15 && r.dd >= -30).length;
    const bDeep = rows.filter(r => r.dd < -30).length;
    return `<div class="card"><div class="eh-head-row"><b>52-Week High Drawdown</b>${edgeMyToggleHtml()}</div>
      <div class="eh-kpis eh-kpis-sm">
        <div class="eh-kpi"><small>Near High</small><b>${bNear}</b><span>0 to -5%</span></div>
        <div class="eh-kpi"><small>Mild Dip</small><b>${bMild}</b><span>-5 to -15%</span></div>
        <div class="eh-kpi"><small>Correction</small><b>${bCorr}</b><span>-15 to -30%</span></div>
        <div class="eh-kpi"><small>Deep</small><b>${bDeep}</b><span>&lt; -30%</span></div>
      </div>
      <div class="eh-sortrow">
        <button type="button" class="eh-chip${EDGE_STATE.ddSort === 'deep' ? ' on' : ''}" data-ehdd="deep">Deepest first</button>
        <button type="button" class="eh-chip${EDGE_STATE.ddSort === 'near' ? ' on' : ''}" data-ehdd="near">Near 52W high</button>
        ${EDGE_STATE.myOnly ? `<button type="button" class="eh-chip${EDGE_STATE.ddSort === 'val' ? ' on' : ''}" data-ehdd="val">Largest holding</button>` : ''}
      </div></div>
      <div class="eh-list">${rows.map(r => `<div class="eh-row"${r.id ? ` data-ehopen="${esc(r.id)}"` : ''}>
        <div class="eh-rmain"><b>${esc(r.sym)}</b><small class="muted">CMP ${C.fmtINR(r.cmp, 2)} · 52W High ${C.fmtINR(r.h52, 2)}</small></div>
        <div class="eh-rright"><b class="loss">${r.dd.toFixed(1)}%</b><small class="muted">${r.held ? 'Held' : 'NSE'}</small></div>
      </div>`).join('') || '<div class="card"><p class="hint">No stocks with 52W high data yet. Refresh prices or wait for the daily NSE bhavcopy.</p></div>'}</div>`;
  }

  if (view === 'rs') {
    const out = edgeRsRows(hMap, EDGE_STATE.myOnly);
    return `<div class="card"><div class="eh-head-row"><b>Relative Strength (1–99)</b>${edgeMyToggleHtml()}</div>
      <p class="hint" style="margin:4px 0 8px">Blended 3M (40%) + 6M (30%) + 12M (30%) return percentile across ${out.totalUniverse} tracked NSE stocks (${esc((EDGE_STATE.hist && EDGE_STATE.hist.days) || 0)} sessions in history.json).</p>
      <div class="eh-sortrow">
        <button type="button" class="eh-chip${EDGE_STATE.rsSort === 'rank' ? ' on' : ''}" data-ehrs="rank">Leaders (99 → 1)</button>
        <button type="button" class="eh-chip${EDGE_STATE.rsSort === 'low' ? ' on' : ''}" data-ehrs="low">Laggards (1 → 99)</button>
      </div></div>
      <div class="eh-list">${out.rows.map(r => `<div class="eh-row"${r.id ? ` data-ehopen="${esc(r.id)}"` : ''}>
        <div class="eh-rmain"><b>${esc(r.sym)}${r.held ? ' <span class="eh-badge">Held</span>' : ''}</b><small class="muted">3M ${edgeFmtPct(r.r3)} · 6M ${edgeFmtPct(r.r6)} · 12M ${edgeFmtPct(r.r12)}</small></div>
        <div class="eh-rright"><b class="${r.rank >= 70 ? 'gain' : (r.rank <= 30 ? 'loss' : '')}">RS ${r.rank}</b><small class="muted">${C.fmtINR(r.cmp, 2)}</small></div>
      </div>`).join('') || '<div class="card"><p class="hint">None of your holdings are in the tracked 34-stock history file yet. Turn off "My Holdings Only" to inspect the tracked universe, or open Scans for full Yahoo bar ranking.</p></div>'}</div>`;
  }

  if (view === 'patterns') {
    const rows = edgePatternRows(hMap, EDGE_STATE.myOnly, EDGE_STATE.patFilter);
    const scanned = (EDGE_STATE.cnd && EDGE_STATE.cnd.scanned) || 0;
    const flts = [['all', 'All hits'], ['pocket', 'Pocket Pivot'], ['vcp', 'VCP'], ['bb', 'BB Squeeze'], ['vol', 'Vol ≥2.5×'], ['del', 'Delivery ≥50%']];
    return `<div class="card"><div class="eh-head-row"><b>Daily Scans &amp; Patterns</b>${edgeMyToggleHtml()}</div>
      <p class="hint" style="margin:4px 0 8px">Scanned ${scanned.toLocaleString('en-IN')} NSE stocks (${esc((EDGE_STATE.cnd && EDGE_STATE.cnd.asOf) || '—')}). Also check Charts &amp; Patterns for live NR7 / Inside Bar / Candlestick checks.</p>
      <div class="eh-sortrow">${flts.map(f => `<button type="button" class="eh-chip${EDGE_STATE.patFilter === f[0] ? ' on' : ''}" data-ehpat="${f[0]}">${esc(f[1])}</button>`).join('')}</div></div>
      <div class="eh-list">${rows.slice(0, 80).map(r => `<div class="eh-row"${r.id ? ` data-ehopen="${esc(r.id)}"` : ''}>
        <div class="eh-rmain"><b>${esc(r.s)}${r.held ? ' <span class="eh-badge">Held</span>' : ''}</b><small class="muted">${esc((r.hit || []).join(' · ').toUpperCase() || 'Setup')} · VR ${r.vr || '—'}× · Del ${r.dp || '—'}%</small></div>
        <div class="eh-rright"><b class="${(+r.ch || 0) >= 0 ? 'gain' : 'loss'}">${edgeFmtPct(r.ch)}</b><small class="muted">₹${(+r.c || 0).toFixed(2)}</small></div>
      </div>`).join('') || '<div class="card"><p class="hint">No matching setups in this filter. Turn off "My Holdings Only" to browse all daily NSE scan hits.</p></div>'}</div>`;
  }

  if (view === 'score') {
    const syms = Object.keys(hMap).sort();
    const sel = EDGE_STATE.scoreSym || syms[0] || '';
    const cached = (typeof saGet === 'function' && sel) ? (saGet(sel) && saGet(sel).data) : null;
    const f = (cached && cached.fundamentals) || {};
    const vals = {
      roe: f.roe !== undefined ? f.roe : '',
      de: f.debtToEquity !== undefined ? f.debtToEquity : '',
      cagr: f.profitGrowth !== undefined ? f.profitGrowth : '',
      peg: f.pegRatio !== undefined ? f.pegRatio : '',
      pledge: f.pledgePct !== undefined ? f.pledgePct : ''
    };
    const res = edgeCalcFundScore(vals);
    return `<div class="card"><div class="eh-head-row"><b>Fundamental Score (0–100)</b></div>
      <p class="hint" style="margin:4px 0 8px">Exact weighted checklist: ROCE/ROE (25), Debt/Equity (20), 3Y Profit CAGR (25), PEG (15), Zero Pledge (15). Enter values verified from Screener.in — missing fields are never guessed.</p>
      <div class="eh-sform">
        <input id="ehScSym" class="menu-find-inp" list="ehSyms" value="${esc(sel)}" placeholder="Stock symbol (e.g. TCS, HDFCBANK)">
        <datalist id="ehSyms">${syms.slice(0, 300).map(s => `<option value="${esc(s)}"></option>`).join('')}</datalist>
        <div class="eh-sgrid">
          <label><span>ROCE / ROE %</span><input type="number" step="0.1" id="ehScRoe" value="${esc(vals.roe)}" placeholder="e.g. 22"></label>
          <label><span>Debt / Equity</span><input type="number" step="0.01" id="ehScDe" value="${esc(vals.de)}" placeholder="e.g. 0.2"></label>
          <label><span>3Y CAGR %</span><input type="number" step="0.1" id="ehScCagr" value="${esc(vals.cagr)}" placeholder="e.g. 18"></label>
          <label><span>PEG Ratio</span><input type="number" step="0.01" id="ehScPeg" value="${esc(vals.peg)}" placeholder="e.g. 1.2"></label>
          <label><span>Pledging %</span><input type="number" step="0.1" id="ehScPledge" value="${esc(vals.pledge)}" placeholder="0"></label>
        </div>
        <div id="ehScOut" class="eh-sc-out">${edgeScoreResultHtml(res)}</div>
        ${sel ? `<a class="btn sm ghost" style="margin-top:8px" href="https://www.screener.in/company/${encodeURIComponent(sel)}/" target="_blank" rel="noopener">Open ${esc(sel)} on Screener.in ↗</a>` : ''}
      </div></div>`;
  }

  if (view === 'calendar') {
    const rows = edgeCalendarRows(hMap, EDGE_STATE.myOnly, EDGE_STATE.calFilter);
    const flts = [['all', 'All'], ['dividend', 'Dividends'], ['results', 'Results'], ['split', 'Split / Bonus'], ['fd', 'FD Maturities']];
    return `<div class="card"><div class="eh-head-row"><b>Portfolio Action Calendar</b>${edgeMyToggleHtml()}</div>
      <div class="eh-sortrow">${flts.map(f => `<button type="button" class="eh-chip${EDGE_STATE.calFilter === f[0] ? ' on' : ''}" data-ehcal="${f[0]}">${esc(f[1])}</button>`).join('')}</div></div>
      <div class="eh-list">${rows.map(r => `<div class="eh-row">
        <div class="eh-rmain"><b>${esc(r.title)} <span class="eh-badge">${esc(r.kind.toUpperCase())}</span></b><small class="muted">${esc(r.sub)}</small></div>
        <div class="eh-rright"><b>${esc(r.date)}</b><small class="${r.upcoming ? 'gain' : 'muted'}">${r.upcoming ? 'Upcoming' : 'Past'}</small></div>
      </div>`).join('') || '<div class="card"><p class="hint">No events loaded yet. Open News / Reports once to pull the NSE corporate calendar, or add FD maturity dates.</p></div>'}</div>`;
  }

  // radar (FII/DII, Deals, Filings, IPO & SME)
  const fd = EDGE_STATE.fd;
  const fiiHtml = fd && fd.latest
    ? `<div class="eh-kpis eh-kpis-sm">
        <div class="eh-kpi"><small>FII Net</small><b class="${(+fd.latest.fiiNet || 0) >= 0 ? 'gain' : 'loss'}">${esc(fd.latest.fiiNet)} Cr</b><span>${esc(fd.latest.date || '')}</span></div>
        <div class="eh-kpi"><small>DII Net</small><b class="${(+fd.latest.diiNet || 0) >= 0 ? 'gain' : 'loss'}">${esc(fd.latest.diiNet)} Cr</b><span>5D: ${esc(fd.dii5d ?? '—')} Cr</span></div>
      </div>`
    : `<p class="hint" style="margin:6px 0">Daily FII/DII JSON is populated by the GitHub Action (<code>tools/build_edge_analytics.py</code>). Meanwhile tap Live FII/DII below to fetch directly from Reports.</p>`;
  const heldSyms = Object.keys(hMap).slice(0, 10);
  return `<div class="card"><b>FII / DII Activity</b>${fiiHtml}<button type="button" class="btn sm ghost" data-ehnav="reports:fiidii">Open FII / DII in Reports →</button></div>
    <div class="card"><b>Bulk &amp; Block Deals · Filings · IPO &amp; SME</b>
      <div class="eh-links">
        <a class="cl-house" href="https://www.nseindia.com/report-detail/display-bulk-and-block-deals" target="_blank" rel="noopener"><div class="cl-main"><div class="cl-name">Bulk &amp; Block Deals</div><div class="cl-meta">NSE official daily institutional deals</div></div><span class="cl-go">Open ↗</span></a>
        <a class="cl-house" href="https://www.nseindia.com/companies-listing/corporate-filings-announcements" target="_blank" rel="noopener"><div class="cl-main"><div class="cl-name">Company Filings &amp; Results</div><div class="cl-meta">NSE live announcements &amp; board meetings</div></div><span class="cl-go">Open ↗</span></a>
        <a class="cl-house" href="https://www.bseindia.com/corporates/ann.html" target="_blank" rel="noopener"><div class="cl-main"><div class="cl-name">BSE Announcements</div><div class="cl-meta">Results, splits, orders, press releases</div></div><span class="cl-go">Open ↗</span></a>
        <a class="cl-house" href="https://www.nseindia.com/market-data/all-upcoming-issues-ipo" target="_blank" rel="noopener"><div class="cl-main"><div class="cl-name">IPO &amp; SME Zone</div><div class="cl-meta">Current &amp; upcoming mainboard / SME IPOs</div></div><span class="cl-go">Open ↗</span></a>
        <a class="cl-house" href="https://www.chittorgarh.com/report/ipo-in-india-list-main-board-sme/82/" target="_blank" rel="noopener"><div class="cl-main"><div class="cl-name">Chittorgarh IPO Tracker</div><div class="cl-meta">GMP, dates, subscription &amp; SME calendar</div></div><span class="cl-go">Open ↗</span></a>
      </div></div>
    ${heldSyms.length ? `<div class="card"><b>Quick Filings for Your Holdings</b><div class="eh-pills">${heldSyms.map(sym => `<a class="eh-tag held" href="https://www.nseindia.com/get-quotes/equity?symbol=${encodeURIComponent(sym)}" target="_blank" rel="noopener">${esc(sym)} ↗</a>`).join('')}</div></div>` : ''}`;
}

function edgeScoreResultHtml(res) {
  const rows = res.rows.map(r => `<div class="eh-sc-row"><span>${esc(r.label)}</span><span>${esc(r.val)}</span><b>${r.pts === null ? '—' : r.pts + '/' + r.max}</b></div>`).join('');
  return `<div class="eh-sc-total"><b>${res.used ? res.score + ' / ' + res.used : 'Enter metrics'}</b><small class="muted">${res.used === 100 ? 'Complete score' : (res.used ? 'Partial (' + res.used + ' of 100 pts filled)' : '0–100 checklist')}</small></div>${rows}`;
}

function openEdgeHub(view) {
  EDGE_STATE.view = view || 'home';
  if (typeof closeDrawer === 'function') closeDrawer();
  if (typeof openSheet !== 'function') return;
  openSheet('Edge Analytics', body => {
    const paint = () => {
      const hMap = edgeHoldingMap();
      body.innerHTML = edgeHubTabsHtml() + `<div id="ehBody">${edgeRenderView(EDGE_STATE.view, hMap)}</div>`;
      bindBody();
    };
    const bindBody = () => {
      const myCb = body.querySelector('#ehMyOnly');
      if (myCb) myCb.onchange = () => { EDGE_STATE.myOnly = !!myCb.checked; paint(); };
      body.querySelectorAll('[data-ehview]').forEach(b => {
        b.onclick = () => { EDGE_STATE.view = b.getAttribute('data-ehview') || 'home'; paint(); };
      });
      body.querySelectorAll('[data-ehdd]').forEach(b => {
        b.onclick = () => { EDGE_STATE.ddSort = b.getAttribute('data-ehdd'); paint(); };
      });
      body.querySelectorAll('[data-ehrs]').forEach(b => {
        b.onclick = () => { EDGE_STATE.rsSort = b.getAttribute('data-ehrs'); paint(); };
      });
      body.querySelectorAll('[data-ehpat]').forEach(b => {
        b.onclick = () => { EDGE_STATE.patFilter = b.getAttribute('data-ehpat'); paint(); };
      });
      body.querySelectorAll('[data-ehcal]').forEach(b => {
        b.onclick = () => { EDGE_STATE.calFilter = b.getAttribute('data-ehcal'); paint(); };
      });
      body.querySelectorAll('[data-ehsec]').forEach(b => {
        b.onclick = () => { const nm = b.getAttribute('data-ehsec'); EDGE_STATE.secSel = EDGE_STATE.secSel === nm ? '' : nm; paint(); };
      });
      body.querySelectorAll('[data-ehopen]').forEach(b => {
        b.onclick = () => { if (typeof openStockSheet === 'function') openStockSheet(b.getAttribute('data-ehopen')); };
      });
      body.querySelectorAll('[data-ehnav]').forEach(b => {
        b.onclick = () => {
          const v = b.getAttribute('data-ehnav') || '';
          if (typeof closeTop === 'function') closeTop();
          if (v === 'reports:fiidii' && typeof goDest === 'function') goDest('rp:fiidii');
          else if (v) setTab(v);
        };
      });
      const symInp = body.querySelector('#ehScSym');
      if (symInp) symInp.onchange = () => { EDGE_STATE.scoreSym = String(symInp.value || '').trim().toUpperCase(); paint(); };
      const scIds = ['#ehScRoe', '#ehScDe', '#ehScCagr', '#ehScPeg', '#ehScPledge'];
      const recalc = () => {
        const out = body.querySelector('#ehScOut');
        if (!out) return;
        const valOf = id => { const el = body.querySelector(id); return el ? el.value : ''; };
        out.innerHTML = edgeScoreResultHtml(edgeCalcFundScore({
          roe: valOf('#ehScRoe'), de: valOf('#ehScDe'), cagr: valOf('#ehScCagr'),
          peg: valOf('#ehScPeg'), pledge: valOf('#ehScPledge')
        }));
      };
      scIds.forEach(id => { const el = body.querySelector(id); if (el) el.addEventListener('input', recalc); });
    };
    body.innerHTML = edgeHubTabsHtml() + '<div class="card"><p class="hint">Loading real NSE analytics data…</p></div>';
    edgeEnsureData(false).then(paint, paint);
  }, '', { size: 'form' });
}

window.openEdgeHub = openEdgeHub;
