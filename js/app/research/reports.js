/* MarketPulse Pro · Reports: report sections, FII / DII, broker MF report, new listings, Not trading sheet, portfolio report, breadth and dividends (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
function openBreadth() {
  openSheet(`Advances / declines · ${scopeName()}`, (body, entry) => {
    function draw() {
      const t = C.summarize(S, ctx(), scopeOpts());
      const agg = A.aggregateStocks(t.rows, CACHE.quotes, CACHE.stats).filter(a => { return a.priceSource !== 'cost' && a.hasPrice && isFinite(a.dayPct); });
      const adv = agg.filter(a => { return a.dayPct > 0; }).sort((a, b) => { return b.dayPct - a.dayPct; });
      const dec = agg.filter(a => { return a.dayPct < 0; }).sort((a, b) => { return a.dayPct - b.dayPct; });
      const unch = agg.length - adv.length - dec.length;
      const sum = l => { return l.reduce((s, a) => { return s + (a.dayChange || 0); }, 0); };
      const mode = breadthView();
      let x = `<div class="br-sum"><div class="br-box up"><small>Advances</small><b>${adv.length}</b><span>${moneyS(sum(adv))} today</span></div><div class="br-box dn"><small>Declines</small><b>${dec.length}</b><span>${moneyS(sum(dec))} today</span></div><div class="br-box"><small>Unchanged</small><b>${unch}</b><span>${agg.length} priced stocks</span></div></div>`;
      if (agg.length) {
        const tot = adv.length + dec.length || 1;
        x += `<div class="br-bar"><i class="up" style="width:${(adv.length / tot * 100).toFixed(1)}%"></i><i class="dn" style="width:${(dec.length / tot * 100).toFixed(1)}%"></i></div>`;
      }
      x += `<div class="seg br-seg" id="brSeg"><button type="button" data-v="heat" class="${(mode === 'heat' ? 'on' : '')}">🔥 Heatmap</button><button type="button" data-v="table" class="${(mode === 'table' ? 'on' : '')}">📋 Column list</button></div>`;
      function section(title, list, id) {
        const s = `<div class="section-title">${title} (${list.length})</div>`;
        if (!list.length) return s + '<div class="muted small">None right now.</div>';
        if (mode === 'heat') return s + '<div class="treemap" id="' + id + '"></div>';
        const tbl = '<div class="tbl-wrap br-wrap rp-tbl-wrap"><table class="tbl br-tbl"><thead><tr><th>Stock</th><th class="num">LTP</th><th class="num">Prev close</th><th class="num">% chg</th><th class="num">₹ chg / sh</th><th class="num">Qty</th><th class="num">Your ₹ chg</th></tr></thead><tbody>' + list.map(a => {
          const per = isFinite(a.prevClose) && a.prevClose ? a.price - a.prevClose : (a.qty ? (a.dayChange || 0) / a.qty : 0);
          return `<tr class="br-tile" data-sym="${esc(a.ys)}"><td><b>${esc(a.label || a.symbol)}</b></td><td class="num">${C.fmtNum(a.price, 2)}</td><td class="num">${(isFinite(a.prevClose) ? C.fmtNum(a.prevClose, 2) : '—')}</td><td class="num" style="${heatBg(a.dayPct, 5)}"><b class="${cls(a.dayPct)}">${C.fmtPct(a.dayPct)}</b></td><td class="num ${cls(per)}">${(per >= 0 ? '+' : '')}${C.fmtNum(per, 2)}</td><td class="num">${C.fmtNum(a.qty, 0)}</td><td class="num"><b class="${cls(a.dayChange)}">${moneyS(a.dayChange || 0)}</b></td></tr>`;
        }).join('') + '<tr class="br-tot"><td colspan="6"><b>Total</b></td><td class="num"><b class="' + cls(sum(list)) + '">' + moneyS(sum(list)) + '</b></td></tr></tbody></table></div>';
        const cards = '<div class="rp-cards">' + list.map(a => {
          const per = isFinite(a.prevClose) && a.prevClose ? a.price - a.prevClose : (a.qty ? (a.dayChange || 0) / a.qty : 0);
          return rpCardHtml({
            clsName: 'br-tile',
            attr: ` data-sym="${esc(a.ys)}"`,
            sym: esc(a.label || a.symbol),
            ov: rpOv(a.dayChange || 0, a.dayPct, true),
            l2: `<span>Prev ${(isFinite(a.prevClose) ? C.fmtNum(a.prevClose, 2) : '—')}</span><span>LTP ${C.fmtNum(a.price, 2)} <i class="${rpCls(a.dayPct)}">(${C.fmtPct(a.dayPct)})</i></span>`,
            l3: `<span>Shares ${C.fmtNum(a.qty, 0)}</span><span>Chg/sh <b class="${rpCls(per)}">${(per >= 0 ? '+' : '')}${C.fmtNum(per, 2)}</b></span>`
          });
        }).join('') + rpCardHtml({ clsName: 'rp-tot', sym: 'Total', ov: rpOv(sum(list), NaN, true) }) + '</div>';
        return s + tbl + cards;
      }
      x += section('📈 Advances', adv, 'brAdv') + section('📉 Declines', dec, 'brDec');
      if (!agg.length) x += '<p class="hint">No live prices yet. Pull down or tap ⟳ to refresh prices.</p>';
      x += `<p class="hint mt">Colour = today\'s % change${(mode === 'heat' ? ', tile size = holding value' : '')}. Tap a stock for details. Default comes from Settings › Appearance › Data style (Heat / Column).</p>`;
      body.innerHTML = x;
      const toItems = l => { return l.filter(a => { return a.value > 0; }).map(a => { return { ys: a.ys, label: a.label || a.symbol, value: a.value, pct: a.dayPct }; }); };
      if (mode === 'heat') { drawTreemap($('#brAdv', body), toItems(adv)); drawTreemap($('#brDec', body), toItems(dec)); }
      $$('.br-tile', body).forEach(n => { n.onclick = () => { openStockBySym(n.getAttribute('data-sym')); }; });
      $$('#brSeg button', body).forEach(b => { b.onclick = () => { styleOverride.breadth = b.getAttribute('data-v') === 'heat' ? 'heat' : 'column'; draw(); }; });
    }
    entry.refresh = draw; draw();
  });
}

// ---------------- dividends earned, by share ----------------
function openDividends() {
  openSheet(`Dividends earned · ${scopeName()}`, (body, entry) => {
    function draw() {
      const dv = divIncome();
      if (!dv) {
        body.innerHTML = '<div class="card soft"><b>Loading NSE dividend calendar…</b><p class="hint">This takes a few seconds the first time.</p></div>';
        ensureEvents().then(() => { if (divIncome()) draw(); else body.innerHTML = '<p class="hint">Could not load the NSE corporate calendar right now. Try again in a minute.</p>'; }, () => { body.innerHTML = '<p class="hint">Could not load the NSE corporate calendar right now. Try again in a minute.</p>'; });
        return;
      }
      const ids = scopeIds();
      const items = dv.items.filter(i => { return !ids || ids.indexOf(i.memberId) >= 0; });
      const by = {};
      const list = [];
      let total = 0;
      items.forEach(i => {
        const k = String(i.sym).toUpperCase();
        let g = by[k];
        if (!g) { g = by[k] = { sym: i.sym, amount: 0, payouts: {}, events: [], holders: {} }; list.push(g); }
        g.amount += i.amount;total += i.amount;g.payouts[i.date + '|' + i.perShare] = 1;g.events.push(i);
        const m = member(i.memberId);g.holders[m ? m.name : 'Unassigned'] = (g.holders[m ? m.name : 'Unassigned'] || 0) + i.amount;
      });
      list.sort((a, b) => { return b.amount - a.amount; });
      let x = `<div class="card hero" style="margin-bottom:12px"><div class="lbl">Dividends earned · last 12 months</div><div class="big">${C.fmtINR(total, 0)}</div><div class="hero-status"><div class="pstat">${list.length} paying share${(list.length === 1 ? '' : 's')} · ${items.length} credits</div></div></div>`;
      if (!list.length) x += '<p class="hint">None of these holdings had an NSE dividend ex-date in the last 12 months.</p>';
      else {
        const max = list[0].amount || 1;
        x += '<div class="section-title">By share</div>';
        x += list.map(g => {
          const evs = {}; g.events.forEach(e => { const k = e.date + '|' + e.perShare; (evs[k] = evs[k] || { date: e.date, perShare: e.perShare, qty: 0, amount: 0 }); evs[k].qty += e.qty; evs[k].amount += e.amount; });
          const evl = Object.keys(evs).map(k => { return evs[k]; }).sort((a, b) => { return b.date - a.date; });
          const holders = Object.keys(g.holders).sort((a, b) => { return g.holders[b] - g.holders[a]; });
          return `<details class="dv-row"><summary><div class="grow"><div class="li-title">💰 ${esc(g.sym)} <span class="muted small">${evl.length} payout${(evl.length === 1 ? '' : 's')}</span></div><div class="mini-bar"><i style="width:${(g.amount / max * 100).toFixed(1)}%;background:var(--gain)"></i></div></div><div class="li-right"><b class="gain">${C.fmtINR(g.amount, 0)}</b><span class="muted">${(total ? (g.amount / total * 100).toFixed(1) : 0)}%</span></div></summary><div class="dv-detail">${evl.map(e => { return `<div class="dv-ev"><span>${fmtDay(e.date)}</span><span>₹${C.fmtNum(e.perShare, 2)} × ${C.fmtNum(e.qty, 0)} sh</span><b>${C.fmtINR(e.amount, 0)}</b></div>`; }).join('')}${(holders.length > 1 || isScoped() === false ? `<div class="hint">${holders.map(h => { return esc(h) + ': ' + C.fmtINR(g.holders[h], 0); }).join(' · ')}</div>` : '')}<button class="btn ghost sm" type="button" data-dvsym="${esc(g.sym)}">Open ${esc(g.sym)} ›</button></div></details>`;
        }).join('');
      }
      x += '<p class="hint mt">Estimate = current quantity × dividend per share for every NSE ex-date in the last 12 months (assumes the shares were held on the ex-date; BSE-only stocks not included).</p>';
      body.innerHTML = x;
      $$('[data-dvsym]', body).forEach(b => { b.onclick = () => { const s0 = b.getAttribute('data-dvsym'); const h = S.holdings.filter(q => { return q.type === 'stock' && String(q.symbol).toUpperCase() === String(s0).toUpperCase(); })[0]; if (h) openStockSheet(h.id); }; });
    }
    entry.refresh = draw; draw();
  });
}
// today's volume vs the average daily volume of the last ~3 months (Yahoo daily bars), cached per IST day
var avgVolJob = null;
function ensureAvgVol(force) {
  if (avgVolJob) return avgVolJob;
  CACHE.avgVol = CACHE.avgVol || {};
  const today = istDayKey();
  const pollEnd = !C.isPollWindow() ? C.lastPollEnd() : 0;
  const syms = stockSymbols().filter(sy => {
    if (!force && CACHE.noprice && CACHE.noprice[sy]) return false;
    const v = CACHE.avgVol[sy];
    return force || !v || (istDayKey(v.ts) !== today && !(pollEnd && v.ts >= pollEnd));
  });
  if (!syms.length) return Promise.resolve();
  const batches = []; for (let i = 0; i < syms.length; i += 20) batches.push(syms.slice(i, i + 20));
  function miss(b) { b.forEach(sy => { if (!CACHE.avgVol[sy]) CACHE.avgVol[sy] = { ts: Date.now(), avg: null, bars: 0 }; else CACHE.avgVol[sy].ts = Date.now(); }); }
  avgVolJob = pool(batches, 2, (b, idx) => {
    return yahoo(`/v7/finance/spark?symbols=${b.map(encodeURIComponent).join(',')}&range=3mo&interval=1d`, false, idx).then(t => {
      const m = A.parseAvgVolume(t);
      b.forEach(sy => { const v = m[sy]; CACHE.avgVol[sy] = v && v.avg > 0 ? { ts: Date.now(), avg: v.avg, bars: v.bars } : { ts: Date.now(), avg: null, bars: 0 }; });
    }, () => { miss(b); });
  }).then(() => { avgVolJob = null; saveCache(); if (tab === 'reports') render(true); }, () => { avgVolJob = null; });
  return avgVolJob;
}
function stockCols(extra, base) {
  let cols = [{ k: 'sym', label: 'Stock', v: a => { return a.label || a.symbol; }, td: stockNameTd },
    { k: 'ltp', label: 'Price', num: 1, v: a => { return a.price; }, td: a => { return `<td class="num">${(a.hasPrice ? C.fmtINR(a.price) + '<small>' + srcTag(CACHE.quotes[a.ys]) + '</small>' : '—')}</td>`; } },
    { k: 'day', label: 'Today', num: 1, v: a => { return a.dayPct; }, td: a => { return fmtPctCell(a.dayPct, 5); } }];
  cols = cols.concat(extra || []);
  if (base !== false) cols.push({ k: 'val', label: 'Value', num: 1, hideSm: 1, v: a => { return a.value; }, td: a => { return `<td class="num">${money(a.value)}</td>`; } },
    { k: 'pnlp', label: 'P&amp;L %', num: 1, hideSm: 1, v: a => { return a.pnlPct; }, td: a => { return fmtPctCell(a.pnlPct, 50); } });
  return cols;
}
function symAttr(a) { return ` data-sym="${esc(a.ys)}"`; }
function idAttr(a) { return ` data-id="${esc(a.id)}"`; }
function mfReportRows(rows) {
  const by = {};
  const list = [];
  (rows || []).forEach(r => {
    if (r.type !== 'mf') return;
    const key = String(r.h.schemeCode || r.h.isin || r.name || r.id).toUpperCase();
    let g = by[key];
    if (!g) {
      g = by[key] = {
        id: r.id,
        name: r.name,
        code: r.h.schemeCode || r.h.isin || '',
        price: r.m && r.m.hasPrice ? r.m.price : NaN,
        hasPrice: !!(r.m && r.m.hasPrice),
        cost: 0,
        value: 0,
        pnl: 0,
        dayChange: 0,
        dayBase: 0,
        dayKnown: false,
        date: (r.m && r.m.date) || ''
      };
      list.push(g);
    }
    g.cost += (+r.cost || 0);
    g.value += (+r.value || 0);
    g.pnl += (+r.pnl || 0);
    if (r.m && r.m.hasPrice && r.m.dayKnown !== false && isFinite(r.dayChangePct)) {
      g.dayKnown = true;
      g.dayChange += (+r.dayChange || 0);
      g.dayBase += ((+r.value || 0) - (+r.dayChange || 0));
    }
  });
  list.forEach(g => {
    g.pnlPct = g.cost > 0 ? (g.pnl / g.cost) * 100 : NaN;
    g.dayPct = g.dayKnown && g.dayBase > 0 ? (g.dayChange / g.dayBase) * 100 : NaN;
  });
  return list;
}
function mfCols(extra, base) {
  let cols = [
    { k: 'sym', label: 'Fund', v: a => { return a.name; }, td: a => { return `<td class="nm"><b>${esc(a.name)}</b>${(a.code ? `<small>${esc(a.code)}</small>` : '')}</td>`; } },
    { k: 'ltp', label: 'NAV', num: 1, v: a => { return a.price; }, td: a => { return `<td class="num">${(a.hasPrice ? C.fmtNum(a.price, 4) + (a.date ? `<small>${esc(a.date)}</small>` : '') : '—')}</td>`; } },
    { k: 'day', label: 'Today', num: 1, v: a => { return a.dayPct; }, td: a => { return fmtPctCell(a.dayPct, 3); } }
  ];
  cols = cols.concat(extra || []);
  if (base !== false) cols.push(
    { k: 'val', label: 'Value', num: 1, hideSm: 1, v: a => { return a.value; }, td: a => { return `<td class="num">${money(a.value)}</td>`; } },
    { k: 'pnlp', label: 'P&amp;L %', num: 1, hideSm: 1, v: a => { return a.pnlPct; }, td: a => { return fmtPctCell(a.pnlPct, 50); } }
  );
  return cols;
}
function rpCls(n) { return (isFinite(n) && n > 0) ? 'gain' : ((isFinite(n) && n < 0) ? 'loss' : ''); }
function rpArrow(n) { return (isFinite(n) && n > 0) ? '↑ ' : ((isFinite(n) && n < 0) ? '↓ ' : ''); }
function rpSigned(n, d) { return (isFinite(n) && n < 0 ? '−' : '') + C.fmtINR(Math.abs(n), d == null ? 0 : d); }
function rpDots(a) { return a && a.memberIds && a.memberIds.length && !memberFilter ? ' ' + a.memberIds.map(memberDot).join('') : ''; }
function rpOv(val, pct, isMoney) {
  if (!isFinite(val)) return '<span class="hc-ov muted">—</span>';
  const txt = isMoney ? (rpSigned(val) + (isFinite(pct) ? ' (' + C.fmtPct(pct) + ')' : '')) : C.fmtPct(val);
  return `<span class="hc-ov ${rpCls(val)}">${rpArrow(val)}${txt}</span>`;
}
function rpCardHtml(o) {
  return `<div class="hcard${(o.clsName ? ' ' + o.clsName : '')}"${(o.attr || '')}>`
    + `<div class="hc-l1"><b class="hc-sym">${o.sym}</b>${(o.dots || '')}${(o.ov || '')}</div>`
    + (o.l2 ? `<div class="hc-l2">${o.l2}</div>` : '')
    + (o.l3 ? `<div class="hc-l3">${o.l3}</div>` : '')
    + (o.l4 ? `<div class="hc-l4">${o.l4}</div>` : '')
    + '</div>';
}
function rpStockCard(a, o) {
  o = o || {};
  const atp = a.qty && a.cost > 0 ? C.fmtINR(a.cost / Math.abs(a.qty)) : '—';
  const ltp = a.hasPrice ? C.fmtINR(a.price) : '—';
  const dp = isFinite(a.dayPct) ? ` <i class="${rpCls(a.dayPct)}">(${C.fmtPct(a.dayPct)})</i>` : '';
  const dayTxt = isFinite(a.dayChange) && a.hasPrice ? `<b class="${rpCls(a.dayChange)}">${rpArrow(a.dayChange)}${rpSigned(a.dayChange)}${(isFinite(a.dayPct) ? ' (' + C.fmtPct(a.dayPct) + ')' : '')}</b>` : '<b class="muted">—</b>';
  return rpCardHtml({
    attr: symAttr(a),
    sym: esc(a.label || a.symbol),
    dots: rpDots(a),
    ov: o.ov != null ? o.ov : rpOv(a.pnl, a.pnlPct, true),
    l2: o.l2 != null ? o.l2 : `<span>ATP ${atp}</span><span>LTP ${ltp}${dp}</span>`,
    l3: o.l3 != null ? o.l3 : `<span>Shares ${C.fmtNum(a.qty, 0)}</span><span>Today's gain ${dayTxt}</span>`,
    l4: o.l4 != null ? o.l4 : `<span>Invested ${C.fmtINR(a.cost, 0)}</span><span>Current ${C.fmtINR(a.value, 0)}</span>`
  });
}
function rpMfCard(a, o) {
  o = o || {};
  const nav = a.hasPrice ? C.fmtNum(a.price, 4) : '—';
  const dp = a.dayKnown && isFinite(a.dayPct) ? ` <i class="${rpCls(a.dayPct)}">(${C.fmtPct(a.dayPct)})</i>` : '';
  const dayTxt = a.dayKnown && isFinite(a.dayChange) ? `<b class="${rpCls(a.dayChange)}">${rpArrow(a.dayChange)}${rpSigned(a.dayChange)}${(isFinite(a.dayPct) ? ' (' + C.fmtPct(a.dayPct) + ')' : '')}</b>` : '<b class="muted">—</b>';
  return rpCardHtml({
    attr: idAttr(a),
    sym: esc(a.name),
    ov: o.ov != null ? o.ov : rpOv(a.pnl, a.pnlPct, true),
    l2: o.l2 != null ? o.l2 : `<span>${esc(a.code || 'MF')}</span><span>NAV ${nav}${dp}</span>`,
    l3: o.l3 != null ? o.l3 : `<span>P&amp;L ${(isFinite(a.pnlPct) ? `<b class="${rpCls(a.pnlPct)}">${C.fmtPct(a.pnlPct)}</b>` : '—')}</span><span>Today's gain ${dayTxt}</span>`,
    l4: o.l4 != null ? o.l4 : `<span>Invested ${C.fmtINR(a.cost, 0)}</span><span>Current ${C.fmtINR(a.value, 0)}</span>`
  });
}
function renderReports(el) {
  if (isSigSec(rpSec)) { sigSec = rpSec; rpSec = 'summary'; return setTab('signals'); } // old Reports links -> Signals
  const t = C.summarize(S, ctx(), scopeOpts());
  const R = A.buildReports(t.rows, CACHE.quotes, CACHE.stats || {}, 15, CACHE.avgVol || {});
  const stocksN = R.stocks.length;
  // 6.53: the Reports wording follows the selected scope, not whichever rows survived the filter
  const clsScoped = clsApplies() ? clsFilter : '';
  const fundScope = clsScoped === 'mf';
  const mfList = (fundScope || !stocksN) ? mfReportRows(t.rows) : [];
  const mfMode = fundScope || (!stocksN && mfList.length > 0);
  const noStockFundScope = !!(clsScoped && !fundScope && !stocksN); // FDs / SGBs / Bonds: gainers and losers do not apply
  const statsN = R.stocks.filter(a => { return CACHE.stats && CACHE.stats[a.ys]; }).length;
  let x = `<div class="chips rp-chips">${RP_SECTIONS.map(s => { return `<button class="chip${(rpSec === s[0] ? ' on' : '')}" data-rp="${s[0]}">${s[1]}</button>`; }).join('')}</div>`;
  const pinned = spItems().indexOf(`rp:${rpSec}`) >= 0;
  const rm = RP_META[rpSec] || ['📊', rpSec];
  x += `<div class="rp-pinbar"><span class="muted small">${rm[0]} ${esc(rm[1])}</span><span class="row gap"><button type="button" class="btn sm ghost" data-act="unpriced">⚠ Missing data</button><button type="button" class="btn sm ghost${(pinned ? ' on' : '')}" id="rpPin" data-pin="rp:${esc(rpSec)}">${(pinned ? '📌 In side panel' : '📌 Add to side panel')}</button></span></div>`;
  x += `<div class="rp-status">${priceStatusHtml(t, true)}`;
  if (statsProgress && !mfMode) x += `<div class="pstat" id="statsProg">📈 Loading 52-week / all-time data <span>${statsProgress.done} / ${statsProgress.total}</span><div class="prog"><i style="width:${(statsProgress.done / statsProgress.total * 100).toFixed(0)}%"></i></div></div>`;
  // 6.53: every number in this line comes from the rows in view; a filtered count next to an unfiltered folder total read as "0 stocks across 17 folders"
  const fseen = {}; let foldersN = 0;
  t.rows.forEach(r => { if (!fseen[r.memberId]) { fseen[r.memberId] = 1; foldersN++; } });
  // 6.53: the count noun follows the rows in view, so an FDs or Bonds view never reads "0 stocks"
  const CLS_ONE = { fd: 'FD', sgb: 'SGB', bond: 'bond' };
  const rowsByCls = {};
  t.rows.forEach(r => { const k = C.viewClass(r.h); rowsByCls[k] = (rowsByCls[k] || 0) + 1; });
  const rowKeys = Object.keys(rowsByCls).filter(k => { return k !== 'stock' && k !== 'mf'; });
  const plainNoun = (n, one) => { return n + ' ' + one + (n === 1 ? '' : 's'); };
  const otherNoun = (n, keys, cls) => {
    if (keys.length === 1 && CLS_ONE[keys[0]]) return plainNoun(n, CLS_ONE[keys[0]]);
    if (!n && CLS_ONE[cls]) return '0 ' + CLS_ONE[cls] + 's';
    return n + ' asset' + (n === 1 ? '' : 's');
  };
  const countTxt = mfMode ? plainNoun(mfList.length, 'fund') : (stocksN ? plainNoun(stocksN, 'stock') : otherNoun(t.rows.length, rowKeys, clsScoped));
  const scopeTxt = clsScoped ? `${esc(viewClsLabel(clsScoped))} · ` : (isScoped() ? `${esc(scopeName())} · ` : '');
  x += `<div class="pstat muted">${scopeTxt}${countTxt} across ${foldersN} folder${(foldersN === 1 ? '' : 's')} · ${priceMixText()}${(mfMode ? '' : ` · ATH/ATL: ${statsN}/${stocksN} loaded`)}</div></div>`;
  const sec = rpSec;
  let body = '';
  const rr = () => { renderReports(el); };
  if (sec === 'summary') {
    const P0 = A.portfolioTable(S, ctx());
    const P = P0.filter(p => { return inScope(p.id); });
    P.total = isScoped() ? { name: 'Total', count: t.rows.length, invested: t.invested, value: t.value, pnl: t.pnl, pnlPct: t.pnlPct, day: t.dayChange, dayPct: t.dayChangePct } : P0.total;
    const cols = [
      { k: 'n', label: 'Portfolio', v: p => { return p.name; }, td: p => { return `<td class="nm"><b><i class="dot" style="background:${esc(p.color || '#999')}"></i>${esc(p.name)}</b>${(p.unpriced ? `<small class="warn-t">${p.unpriced} at cost</small>` : '')}</td>`; } },
      { k: 'c', label: 'Holdings', num: 1, hideSm: 1, v: p => { return p.count; }, td: p => { return `<td class="num">${p.count}</td>`; } },
      { k: 'i', label: 'Cost basis', num: 1, hideSm: 1, v: p => { return p.invested; }, td: p => { return `<td class="num">${money(p.invested)}</td>`; } },
      { k: 'v', label: 'Market value', num: 1, v: p => { return p.value; }, td: p => { return `<td class="num"><b>${money(p.value)}</b></td>`; } },
      { k: 'p', label: 'Gain / loss', num: 1, hideSm: 1, v: p => { return p.pnl; }, td: p => { return `<td class="num ${cls(p.pnl)}">${moneyS(p.pnl)}</td>`; } },
      { k: 'pp', label: 'G/L %', num: 1, v: p => { return p.pnlPct; }, td: p => { return fmtPctCell(p.pnlPct, 60); } },
      { k: 'd', label: 'Day change', num: 1, hideSm: 1, v: p => { return p.day; }, td: p => { return `<td class="num ${cls(p.day)}">${moneyS(p.day)}</td>`; } },
      { k: 'dp', label: 'Day %', num: 1, v: p => { return p.dayPct; }, td: p => { return fmtPctCell(p.dayPct, 3); } }
    ];
    const T = P.total;
    const pfCard = (p, isTot) => {
      const dayTxt = isFinite(p.day) ? `<b class="${rpCls(p.day)}">${rpArrow(p.day)}${rpSigned(p.day)}${(isFinite(p.dayPct) ? ' (' + C.fmtPct(p.dayPct) + ')' : '')}</b>` : '<b class="muted">—</b>';
      return rpCardHtml({
        clsName: isTot ? 'rp-tot' : '',
        attr: isTot ? '' : ` data-pf="${esc(p.id)}"`,
        sym: (isTot ? '' : `<i class="dot" style="background:${esc(p.color || '#999')}"></i>`) + esc(p.name),
        ov: rpOv(p.pnl, p.pnlPct, true),
        l2: `<span>Holdings ${p.count}${(p.unpriced ? ` · ${p.unpriced} at cost` : '')}</span><span>Today ${dayTxt}</span>`,
        l4: `<span>Invested ${C.fmtINR(p.invested, 0)}</span><span>Current ${C.fmtINR(p.value, 0)}</span>`
      });
    };
    const foot = `<td><b>Total</b></td><td class="num hide-sm">${T.count}</td><td class="num hide-sm">${money(T.invested)}</td><td class="num"><b>${money(T.value)}</b></td><td class="num hide-sm ${cls(T.pnl)}">${moneyS(T.pnl)}</td><td class="num ${cls(T.pnl)}">${C.fmtPct(T.pnlPct)}</td><td class="num hide-sm ${cls(T.day)}">${moneyS(T.day)}</td><td class="num ${cls(T.day)}">${C.fmtPct(T.dayPct)}</td>`;
    body = `<div class="card wide"><h3>Portfolio summary <span class="muted small">tap a portfolio for its full report</span></h3>${tableHtml('pf', cols, P, { sort: 'v', rowAttr: p => { return ` data-pf="${esc(p.id)}"`; }, foot: foot, card: p => pfCard(p, false), footCard: P.length ? pfCard(T, true) : '' })}</div>`;
    body += `<div class="card"><h3>Value by portfolio</h3>${barsHtml(P.slice().sort((a, b) => { return b.value - a.value; }).map(p => { return { label: p.name, value: p.value, color: p.color, sub: C.fmtPct(p.pnlPct), attr: ` data-pf="${esc(p.id)}"` }; }))}</div>`;
  } else if (sec === 'realised') {
    // 4.01: also holdings sold in full and FDs closed early (out of the totals, kept with their realised P&L)
    const realisedRows = t.rows.concat(C.summarize(S, ctx(), Object.assign({}, scopeOpts(), { includeClosed: true })).rows.filter(r => { return C.holdingInactive(r.h); })).filter(r => { return hasImportedPnl(r.h, 'realizedPnl'); }).sort((a, b) => { return (+b.h.realizedPnl || 0) - (+a.h.realizedPnl || 0); });
    const realisedTotal = realisedRows.reduce((sum, r) => { return sum + (+r.h.realizedPnl || 0); }, 0);
    body = `<div class="card"><h3>Realised profit / loss <span class="muted small">${realisedRows.length} holdings</span></h3><div class="kpi"><small>Total realised P&amp;L</small><b class="${cls(realisedTotal)}">${moneyS(realisedTotal)}</b></div><p class="hint">Imported from statement headers. This is shown separately and is not added to current value or net worth.</p></div>`;
    // 6.75: every realised figure traced to a date and an amount he entered, split by financial year (April to March)
    const L = C.realizedLedger(S);
    body += `<div class="card wide"><h3>Realised by financial year <span class="muted small">April to March · only exits with a date you entered</span></h3>${(L.years.length ? tableHtml('rfy', [
  { k: 'fy', label: 'Financial year', v: y => { return y.fy; }, td: y => { return `<td class="nm"><b>${esc(C.fyLabel(y.fy))}</b><small>1 Apr ${esc(String(y.fy).slice(0, 4))} – 31 Mar 20${esc(String(y.fy).slice(5))}</small></td>`; } },
  { k: 'n', label: 'Exits', num: 1, v: y => { return y.count; }, td: y => { return `<td class="num">${y.count}</td>`; } },
  { k: 'pnl', label: 'Realised P&amp;L', num: 1, v: y => { return y.pnl; }, td: y => { return `<td class="num ${cls(y.pnl)}">${moneyS(y.pnl)}</td>`; } }
], L.years, { sort: 'fy', dir: 'desc', card: y => rpCardHtml({ sym: esc(C.fyLabel(y.fy)), ov: rpOv(y.pnl, NaN, true), l2: `<span>1 Apr ${esc(String(y.fy).slice(0, 4))} – 31 Mar 20${esc(String(y.fy).slice(5))}</span><span>Exits ${y.count}</span>` }) }) : '<div class="muted small">No dated exits yet. Sell a share or fund, cover a short, redeem a bond or record an FD credit, and it appears here.</div>')}${(L.undated.count ? `<p class="hint">${L.undated.count} imported figure${(L.undated.count === 1 ? '' : 's')} with no date (${moneyS(L.undated.pnl)}) ${(L.undated.count === 1 ? 'is' : 'are')} kept out of the years above: a statement header cannot say which year it belongs to.</p>` : '')}</div>`;
    body += `<div class="card wide">${tableHtml('realised', [
  { k: 'name', label: 'Holding', v: r => { return r.name.toLowerCase(); }, td: r => { return `<td class="nm"><b>${esc(r.name)}</b><small>${esc(r.h.symbol || r.h.schemeCode || r.h.isin || '')}</small></td>`; } },
  { k: 'member', label: 'Folder', v: r => { return r.member; }, td: r => { return `<td>${esc(r.member)}</td>`; } },
  { k: 'date', label: 'Purchase date', v: r => { return r.h.buyDate || ''; }, td: r => { return `<td>${(r.h.buyDate ? C.fmtDate(r.h.buyDate) : '—')}</td>`; } },
  { k: 'realized', label: 'Realised P&amp;L', num: 1, v: r => { return +r.h.realizedPnl; }, td: r => { return `<td class="num ${cls(+r.h.realizedPnl)}">${moneyS(+r.h.realizedPnl)}</td>`; } },
  { k: 'statementUnrealised', label: 'Statement unrealised P&amp;L', num: 1, v: r => { return hasImportedPnl(r.h, 'statementUnrealisedPnl') ? +r.h.statementUnrealisedPnl : NaN; }, td: r => { return `<td class="num">${(hasImportedPnl(r.h, 'statementUnrealisedPnl') ? moneyS(+r.h.statementUnrealisedPnl) : '—')}</td>`; } }
], realisedRows, { sort: 'realized', dir: 'desc', rowAttr: r => { return ` data-id="${esc(r.id)}"`; }, empty: 'No realised P&amp;L imported yet. Map the statement’s Realised P&amp;L column during import.', card: r => {
  const code = r.h.symbol || r.h.schemeCode || r.h.isin || '';
  const unr = hasImportedPnl(r.h, 'statementUnrealisedPnl') ? `<b class="${rpCls(+r.h.statementUnrealisedPnl)}">${rpSigned(+r.h.statementUnrealisedPnl)}</b>` : '—';
  return rpCardHtml({
    attr: ` data-id="${esc(r.id)}"`,
    sym: esc(r.name),
    ov: rpOv(+r.h.realizedPnl, NaN, true),
    l2: `<span>${esc(r.member)}</span><span>Bought ${(r.h.buyDate ? C.fmtDate(r.h.buyDate) : '—')}</span>`,
    l4: `<span>${esc(code || 'Realised')}</span><span>Unrealised ${unr}</span>`
  });
} })}</div>`;
  } else if (sec === 'heatmaps') {
    body = `<div class="card wide"><h3>My holdings heatmap <span class="muted small">size = current value · colour = today\'s % change${(isScoped() ? ` · ${esc(scopeName())}` : ' · whole family (use the filter above)')}</span></h3><div class="treemap big" id="rpTmap"></div><div class="heat-legend"><span>-4%</span><i></i><span>+4%</span></div></div>${indicesCard('wide')}`;
  } else if (sec === 'movers') {
    if (noStockFundScope) {
      body = `<div class="card"><h3>🚀 Top gainers today</h3><p class="hint">Gainers and losers rank stocks and mutual funds. This view is filtered to ${esc(viewClsLabel(clsScoped))}, so there is nothing to rank here.</p><button type="button" class="btn sm ghost" id="rpAllCls">Show all assets</button></div>`;
    } else if (mfMode) {
      const mfG = mfList.filter(a => { return a.dayKnown && isFinite(a.dayPct) && a.dayPct > 0; }).sort((a, b) => { return b.dayPct - a.dayPct; }).slice(0, 15);
      const mfL = mfList.filter(a => { return a.dayKnown && isFinite(a.dayPct) && a.dayPct < 0; }).sort((a, b) => { return a.dayPct - b.dayPct; }).slice(0, 15);
      const mfMoverCard = a => rpMfCard(a, { ov: rpOv(a.dayChange, a.dayPct, true) });
      body = `<div class="rp-2"><div class="card"><h3>🚀 Top gainers today <span class="muted small">mutual funds</span></h3>${tableHtml('g', mfCols(), mfG, { sort: 'day', rowAttr: idAttr, empty: 'No mutual fund gainers yet', card: mfMoverCard })}</div>`;
      body += `<div class="card"><h3>🔻 Top losers today <span class="muted small">mutual funds</span></h3>${tableHtml('l', mfCols(), mfL, { sort: 'day', dir: 'asc', rowAttr: idAttr, empty: 'No mutual fund losers yet', card: mfMoverCard })}</div></div>`;
    } else {
      const stMoverCard = a => rpStockCard(a, { ov: isFinite(a.dayChange) ? rpOv(a.dayChange, a.dayPct, true) : rpOv(a.dayPct, NaN, false) });
      body = `<div class="rp-2"><div class="card"><h3>🚀 Top gainers today</h3>${tableHtml('g', stockCols(), R.gainers, { sort: 'day', rowAttr: symAttr, empty: 'No gainers yet', card: stMoverCard })}</div>`;
      body += `<div class="card"><h3>🔻 Top losers today</h3>${tableHtml('l', stockCols(), R.losers, { sort: 'day', dir: 'asc', rowAttr: symAttr, empty: 'No losers yet', card: stMoverCard })}</div></div>`;
    }
  } else if (sec === 'volume') {
    const vc = stockCols([{ k: 'vol', label: 'Volume', num: 1, v: a => { return a.volume; }, td: a => { return `<td class="num">${C.fmtNum(a.volume, 0)}</td>`; } },
      { k: 'to', label: 'Turnover', num: 1, hideSm: 1, v: a => { return a.turnover; }, td: a => { return `<td class="num">${C.fmtShort(a.turnover)}</td>`; } }], false);
    const xc = stockCols([{ k: 'vol', label: 'Volume', num: 1, v: a => { return a.volume; }, td: a => { return `<td class="num">${C.fmtNum(a.volume, 0)}</td>`; } },
      { k: 'avg', label: '3M avg', num: 1, hideSm: 1, v: a => { return a.avgVol; }, td: a => { return `<td class="num">${(isFinite(a.avgVol) ? C.fmtNum(a.avgVol, 0) : '—')}</td>`; } },
      { k: 'vx', label: '× avg', num: 1, v: a => { return a.volX; }, td: a => { return `<td class="num" style="${(isFinite(a.volX) ? heatBg(Math.min(a.volX - 1, 4), 4) : '')}"><b>${(isFinite(a.volX) ? a.volX.toFixed(1) + '×' : '—')}</b></td>`; } }], false);
    const volCard = (a, isAvg) => rpStockCard(a, {
      ov: isAvg && isFinite(a.volX) ? `<span class="hc-ov ${a.volX >= (A.VOL_SHOCK || 2) ? 'gain' : ''}">${a.volX.toFixed(1)}× avg</span>` : rpOv(a.dayPct, NaN, false),
      l2: `<span>LTP ${(a.hasPrice ? C.fmtINR(a.price) : '—')}${(isFinite(a.dayPct) ? ` <i class="${rpCls(a.dayPct)}">(${C.fmtPct(a.dayPct)})</i>` : '')}</span><span>Vol ${C.fmtNum(a.volume, 0)}</span>`,
      l3: isAvg ? `<span>3M avg ${(isFinite(a.avgVol) ? C.fmtNum(a.avgVol, 0) : '—')}</span><span>× avg ${(isFinite(a.volX) ? a.volX.toFixed(1) + '×' : '—')}</span>` : `<span>Turnover ${C.fmtShort(a.turnover)}</span><span>Shares ${C.fmtNum(a.qty, 0)}</span>`
    });
    const avN = R.stocks.filter(a => { return isFinite(a.avgVol); }).length;
    body = `<div class="card wide"><h3>⚡ Volume shockers <span class="muted small">today ≥ ${(A.VOL_SHOCK || 2)}× the 3-month average daily volume · averages ${avN} / ${R.stocks.length}</span></h3>${tableHtml('vs', xc, R.volShock, { sort: 'vx', rowAttr: symAttr, empty: avgVolJob ? 'Loading 3-month average volumes…' : `No held stock is trading at ${(A.VOL_SHOCK || 2)}× its average volume today`, card: a => volCard(a, true) })}</div>`;
    body += `<div class="rp-2"><div class="card"><h3>📊 Highest volume today</h3>${tableHtml('vh', vc, R.topVolume, { sort: 'vol', rowAttr: symAttr, card: a => volCard(a, false) })}</div>`;
    body += `<div class="card"><h3>💤 Lowest volume today</h3>${tableHtml('vl', vc, R.lowVolume, { sort: 'vol', dir: 'asc', rowAttr: symAttr, card: a => volCard(a, false) })}</div></div>`;
    body += `<div class="card wide"><h3>Volume vs 3-month average · all stocks</h3>${tableHtml('vva', xc, R.volVsAvg, { sort: 'vx', rowAttr: symAttr, empty: avgVolJob ? 'Loading 3-month average volumes…' : 'No averages yet (prices not loaded)', card: a => volCard(a, true) })}<p class="hint">Average = mean daily volume of the previous ~3 months (Yahoo Finance daily bars, today left out). Above 1× = busier than usual.</p></div>`;
  } else if (sec === 'dayrange') {
    // 7.26: the range is named, and when a quote carried no range for today the card says that instead of a figure
    const drN = {}, drRows = (R.dayRange || []);
    let drOk = 0;
    drRows.forEach(a => { if (isFinite(a.dayHigh) && isFinite(a.dayLow)) { drOk++; const k = a.dayRangeSrc || 'quote'; drN[k] = (drN[k] || 0) + 1; } });
    const drLine = drOk
      ? ('day range from ' + Object.keys(drN).map(k => drN[k] + ' ' + k).join(' · ') + ' · same session as the price' + (drOk < drRows.length ? ' · ' + (drRows.length - drOk) + ' without a range for today' : ''))
      : 'no quote carried a range for today, so no range is shown';
    body = `<div class="card wide"><h3>Today\'s high / low <span class="muted small">position of price within the day\'s range · ${esc(drLine)}</span></h3>${tableHtml('dr', stockCols([
  { k: 'lo', label: 'Day low', num: 1, v: a => { return a.dayLow; }, td: a => { return `<td class="num">${C.fmtNum(a.dayLow)}</td>`; } },
  { k: 'hi', label: 'Day high', num: 1, v: a => { return a.dayHigh; }, td: a => { return `<td class="num">${C.fmtNum(a.dayHigh)}</td>`; } },
  { k: 'pos', label: 'In range', v: a => { return a.dayRangePos; }, td: a => { return `<td>${rangeBar(a.dayRangePos)}</td>`; } }], false), R.dayRange, { sort: 'pos', rowAttr: symAttr, card: a => rpStockCard(a, {
    ov: rpOv(a.dayPct, NaN, false),
    l2: `<span>LTP ${(a.hasPrice ? C.fmtINR(a.price) : '—')}</span><span>In range ${rangeBar(a.dayRangePos)}</span>`,
    l3: `<span>Day low ${C.fmtNum(a.dayLow)}</span><span>Day high ${C.fmtNum(a.dayHigh)}</span>`
  }) })}</div>`;
  } else if (sec === 'w52') {
    const wc = stockCols([
      { k: 'l52', label: '52W low', num: 1, hideSm: 1, v: a => { return a.low52; }, td: a => { return `<td class="num">${C.fmtNum(a.low52)}</td>`; } },
      { k: 'h52', label: '52W high', num: 1, hideSm: 1, v: a => { return a.high52; }, td: a => { return `<td class="num">${C.fmtNum(a.high52)}</td>`; } },
      { k: 'fh', label: 'From high', num: 1, v: a => { return a.from52h; }, td: a => { return fmtPctCell(a.from52h, 40); } },
      { k: 'fl', label: 'From low', num: 1, v: a => { return a.from52l; }, td: a => { return fmtPctCell(a.from52l, 60); } },
      { k: 'rp', label: '52W range', hideSm: 1, v: a => { return a.rangePos; }, td: a => { return `<td>${rangeBar(a.rangePos)}</td>`; } }], false);
    const w52Card = a => rpStockCard(a, {
      ov: rpOv(a.dayPct, NaN, false),
      l2: `<span>LTP ${(a.hasPrice ? C.fmtINR(a.price) : '—')}</span><span>52W ${rangeBar(a.rangePos)}</span>`,
      l3: `<span>52W low ${C.fmtNum(a.low52)} <i class="${rpCls(a.from52l)}">(${C.fmtPct(a.from52l)})</i></span><span>52W high ${C.fmtNum(a.high52)} <i class="${rpCls(a.from52h)}">(${C.fmtPct(a.from52h)})</i></span>`
    });
    body = `<div class="rp-2"><div class="card"><h3>🟢 Near 52-week high <span class="muted small">within 5%</span></h3>${tableHtml('n52h', wc, R.near52h, { sort: 'fh', rowAttr: symAttr, empty: 'None within 5% of the 52-week high', card: w52Card })}</div>`;
    body += `<div class="card"><h3>🔴 Near 52-week low <span class="muted small">within 5%</span></h3>${tableHtml('n52l', wc, R.near52l, { sort: 'fl', dir: 'asc', rowAttr: symAttr, empty: 'None within 5% of the 52-week low', card: w52Card })}</div></div>`;
    const w52w = R.stocks.filter(a => { return a.r52atLeast || a.r52atLeastLow; }).length;
    const w52src = (R.stocks.find(a => { return a.r52src; }) || {}).r52src || '';
    const w52date = (R.stocks.find(a => { return a.r52date; }) || {}).r52date || '';
    body += `<div class="card wide"><h3>All stocks · 52-week range</h3>${tableHtml('all52', wc, R.stocks.filter(a => { return isFinite(a.rangePos); }), { sort: 'rp', rowAttr: symAttr, card: w52Card })}<p class="hint">52-week high and low are the exchange's own figures${(w52src ? ' (' + esc(w52src) + (w52date ? ' ' + esc(w52date) : '') + ')' : '')}, read on every open. A 52-week high is never shown below today's high, nor a low above today's low${(w52w ? '; ' + w52w + (w52w === 1 ? ' row was' : ' rows were') + ' widened to today\'s own range because the stored figure sat inside it' : '')}.</p></div>`;
  } else if (sec === 'ath') {
    const ac = stockCols([
      { k: 'ath', label: 'Highest since', num: 1, v: a => { return a.ath; }, td: a => { return `<td class="num">${C.fmtNum(a.ath)}<small>${(a.athSince ? new Date(+a.athSince).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : (a.athDate ? fmtDay(a.athDate).replace(/^\d+ /, '') : ''))}</small></td>`; } },
      { k: 'fath', label: 'From high', num: 1, v: a => { return a.fromAth; }, td: a => { return fmtPctCell(a.fromAth, 60); } },
      { k: 'atl', label: 'Lowest since', num: 1, hideSm: 1, v: a => { return a.atl; }, td: a => { return `<td class="num">${C.fmtNum(a.atl)}</td>`; } },
      { k: 'fatl', label: 'From ATL', num: 1, hideSm: 1, v: a => { return a.fromAtl; }, td: a => { return fmtPctCell(a.fromAtl, 300); } }], false);
    const athCard = a => {
      const since = a.athSince ? new Date(+a.athSince).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : (a.athDate ? fmtDay(a.athDate).replace(/^\d+ /, '') : '');
      return rpStockCard(a, {
        ov: rpOv(a.fromAth, NaN, false),
        l2: `<span>LTP ${(a.hasPrice ? C.fmtINR(a.price) : '—')}${(isFinite(a.dayPct) ? ` <i class="${rpCls(a.dayPct)}">(${C.fmtPct(a.dayPct)})</i>` : '')}</span><span>From high <b class="${rpCls(a.fromAth)}">${C.fmtPct(a.fromAth)}</b></span>`,
        l3: `<span>High ${C.fmtNum(a.ath)}${(since ? ' · ' + esc(since) : '')}</span><span>Low ${C.fmtNum(a.atl)} <i class="${rpCls(a.fromAtl)}">(${C.fmtPct(a.fromAtl)})</i></span>`
      });
    };
    body = `<div class="rp-2"><div class="card"><h3>🏔️ At / near the highest close in the data <span class="muted small">within 5%</span></h3>${tableHtml('ath1', ac, R.atAth, { sort: 'fath', rowAttr: symAttr, empty: statsN ? 'None near their highest close' : 'Loading that history…', card: athCard })}</div>`;
    body += `<div class="card"><h3>🕳️ At / near the lowest close in the data <span class="muted small">within 10%</span></h3>${tableHtml('atl1', ac, R.atAtl, { sort: 'fatl', dir: 'asc', rowAttr: symAttr, empty: statsN ? 'None near their lowest close' : 'Loading that history…', card: athCard })}</div></div>`;
    body += `<div class="card wide"><h3>All stocks · % from the highest close in the data</h3>${tableHtml('athall', ac, R.stocks.filter(a => { return isFinite(a.fromAth); }), { sort: 'fath', dir: 'asc', rowAttr: symAttr, card: athCard })}<p class="hint">These are monthly closes from Yahoo, split-adjusted, so a peak inside a month can be higher than the figure here. The small text under each number says how far back the data goes, and the figure is not called an all-time high because monthly closes cannot prove one.</p></div>`;
  } else if (sec === 'nonperf') {
    const nc = [{ k: 'sym', label: 'Stock', v: a => { return a.label || a.symbol; }, td: stockNameTd },
      { k: 'cost', label: 'Cost', num: 1, hideSm: 1, v: a => { return a.cost; }, td: a => { return `<td class="num">${money(a.cost)}</td>`; } },
      { k: 'val', label: 'Value', num: 1, v: a => { return a.value; }, td: a => { return `<td class="num">${money(a.value)}</td>`; } },
      { k: 'pnl', label: 'Loss', num: 1, v: a => { return a.pnl; }, td: a => { return `<td class="num ${cls(a.pnl)}">${moneyS(a.pnl)}</td>`; } },
      { k: 'pnlp', label: 'Loss %', num: 1, v: a => { return a.pnlPct; }, td: a => { return fmtPctCell(a.pnlPct, 60); } },
      { k: 'fl', label: 'vs 52W low', num: 1, hideSm: 1, v: a => { return a.from52l; }, td: a => { return fmtPctCell(a.from52l, 60); } }];
    const npCard = a => rpStockCard(a, {
      ov: rpOv(a.pnl, a.pnlPct, true),
      l3: `<span>Shares ${C.fmtNum(a.qty, 0)}</span><span>vs 52W low <b class="${rpCls(a.from52l)}">${(isFinite(a.from52l) ? C.fmtPct(a.from52l) : '—')}</b></span>`
    });
    const lossTot = R.nonPerformers.reduce((s, a) => { return s + a.pnl; }, 0);
    body = `<div class="card wide"><h3>📉 Non-performing shares <span class="muted small">${R.nonPerformers.length} below cost · unrealised ${C.fmtShort(lossTot)}</span></h3>${tableHtml('np', nc, R.nonPerformers, { sort: 'pnlp', dir: 'asc', rowAttr: symAttr, empty: 'Every priced stock is above cost', card: npCard })}</div>`;
    body += `<div class="card wide"><h3>⚠️ At or below the 52-week low zone <span class="muted small">within 2% of the 52W low</span></h3>${tableHtml('b52', nc, R.below52l, { sort: 'fl', dir: 'asc', rowAttr: symAttr, empty: 'None', card: npCard })}</div>`;
  } else if (sec === 'biggest') {
    const tv = t.value || 1;
    if (mfMode) {
      const mfsSorted = mfList.slice().sort((a, b) => { return b.value - a.value; });
      body = `<div class="card wide"><h3>Biggest mutual fund holdings</h3>${tableHtml('big', mfCols([{ k: 'w', label: 'Weight', num: 1, v: a => { return a.value / tv; }, td: a => { return `<td class="num">${(a.value / tv * 100).toFixed(1)}%</td>`; } }]), mfsSorted, { sort: 'val', limit: 25, rowAttr: idAttr, card: a => rpMfCard(a, {
        l3: `<span>Weight ${(a.value / tv * 100).toFixed(1)}%</span><span>Today's gain ${(a.dayKnown && isFinite(a.dayChange) ? `<b class="${rpCls(a.dayChange)}">${rpArrow(a.dayChange)}${rpSigned(a.dayChange)}</b>` : '<b class="muted">—</b>')}</span>`
      }) })}</div>`;
    } else {
      body = `<div class="rp-2"><div class="card"><h3>Biggest holdings</h3>${tableHtml('big', stockCols([{ k: 'w', label: 'Weight', num: 1, v: a => { return a.value / tv; }, td: a => { return `<td class="num">${(a.value / tv * 100).toFixed(1)}%</td>`; } }]), R.stocks, { sort: 'val', limit: 25, rowAttr: symAttr, card: a => rpStockCard(a, {
        l3: `<span>Shares ${C.fmtNum(a.qty, 0)} · Wt ${(a.value / tv * 100).toFixed(1)}%</span><span>Today's gain ${(isFinite(a.dayChange) && a.hasPrice ? `<b class="${rpCls(a.dayChange)}">${rpArrow(a.dayChange)}${rpSigned(a.dayChange)}</b>` : '<b class="muted">—</b>')}</span>`
      }) })}</div>`;
      body += `<div class="card"><h3>Allocation by stock</h3><div class="donut-wrap"><canvas id="dStock"></canvas>${legend(stockAlloc(R.stocks, 10))}</div></div></div>`;
    }
  } else if (sec === 'events') body = eventsSection(t);
  else if (sec === 'share') body = shareSection(t, R);
  else if (sec === 'newlist') body = newListingsCard(R);
  else if (sec === 'mfbroker') body = mfBrokerReport(t);
  else if (sec === 'nottrading') body = notTradingCard(t);
  else if (sec === 'fiidii') body = fiiDiiSection();
  else if (sec === 'insights') {
    const ins = A.insights(S, ctxFull(), Object.assign(scopeOpts(), { events: evList(), dividends: divIncome() }));
    body = `<div class="card wide"><h3>Insights <span class="badge">rule-based · not investment advice</span></h3>${(ins.length ? ins.map(insightHtml).join('') : '<div class="muted">No flags right now.</div>')}</div>`;
    if (!memberFilter) S.members.filter(m => { return inScope(m.id); }).forEach(m => {
      const mi = A.insights(S, ctxFull(), { memberId: m.id, events: evList(), dividends: divIncome() });
      if (mi.length) body += `<div class="card"><h3><i class="dot" style="background:${esc(m.color)}"></i>${esc(m.name)}</h3>${mi.slice(0, 5).map(insightHtml).join('')}</div>`;
    });
  }
  el.innerHTML = x + '<div class="rp-body">' + body + '</div>';
  $$('[data-rp]', el).forEach(b => { b.onclick = () => { rpSec = b.getAttribute('data-rp'); renderReports(el); renderDrawerReports(); }; });
  const rpp = $('#rpPin', el);if (rpp) rpp.onclick = () => { const id = rpp.getAttribute('data-pin'); if (spItems().indexOf(id) >= 0) return toast('Already in the side panel · long-press its slot to remove'); pinToPanel(id); renderReports(el); renderDrawerReports(); };
  $$('[data-mfplatgo]', el).forEach(n => { n.onclick = () => { mfFilter.plat = n.getAttribute('data-mfplatgo'); setTab('mfs'); }; });
  if (sec === 'mfbroker') $$('.list-item[data-id]', el).forEach(n => { n.onclick = () => { openStockSheet(n.getAttribute('data-id')); }; });
  $$('[data-act="unpriced"]', el).forEach(n => { n.onclick = showUnpriced; });
  const rpCls = $('#rpAllCls', el); if (rpCls) rpCls.onclick = () => { setClsFilter(''); };
  $$('.bar-row[data-pf]', el).forEach(n => { n.onclick = () => { openPortfolioReport(n.getAttribute('data-pf')); }; });
  if ($('#dStock', el)) Charts.donut($('#dStock', el), stockAlloc(R.stocks, 10), { size: 140 });
  const shb = $('#shLoad', el);if (shb) shb.onclick = () => { loadShareholdingTop(30); renderReports(el); };
  const evb = $('#evReload', el);if (evb) evb.onclick = () => { ensureEvents(true); toast('Reloading NSE events…'); };
  bindTables(el, rr);
  $$('[data-act="ntopen"]', el).forEach(n => { n.onclick = () => { openNotTrading(); }; });
  if ($('#rpTmap', el)) drawTreemap($('#rpTmap', el), treemapItems(t.rows, 150));
  ensureStats();ensureEvents();if (sec === 'heatmaps') loadIndices();
  if (sec === 'nottrading') ensureVol();
  if (sec === 'volume') ensureAvgVol();
  if (sec === 'fiidii') { ensureFiiDii(); bindFiiDii(el); }
}

// FII / DII: NSE cash-market provisional figures (Rs crore) + FII F&O open interest from the participant-wise OI file (contracts)
var FD = { job: null, err: '', oiErr: '', tried: 0 };
function nseDayKeys(n) {
  const out = [];
  const d = new Date(Date.now() + 19800000);
  if (d.getUTCHours() < 18) d.setUTCDate(d.getUTCDate() - 1);
  for (let g = 0; out.length < n && g < 20; g++, d.setUTCDate(d.getUTCDate() - 1)) {
    const k = d.toISOString().slice(0, 10);
    const wd = d.getUTCDay();
    if (wd === 0 || wd === 6 || (window.Holidays && Holidays.isHoliday(k))) continue;
    out.push(k);
  }
  return out;
}
function oiUrl(k, host) { const p = k.split('-'); return `https://${host}/content/nsccl/fao_participant_oi_${p[2]}${p[1]}${p[0]}.csv`; }
function fetchOI(k) {
  CACHE.fiiOI = CACHE.fiiOI || {};
  if (CACHE.fiiOI[k]) return Promise.resolve(CACHE.fiiOI[k]);
  return httpGet(oiUrl(k, 'nsearchives.nseindia.com'), null, { pri: true }).catch(() => { return httpGet(oiUrl(k, 'archives.nseindia.com'), null, { pri: true }); }).then(t => {
    const r = Signals.parseParticipantOI(t); r.key = k; CACHE.fiiOI[k] = r;
    const ks = Object.keys(CACHE.fiiOI).sort(); while (ks.length > 12) delete CACHE.fiiOI[ks.shift()];
    return r;
  });
}
function ensureFiiDii(force) {
  if (FD.job) return FD.job;
  CACHE.fiidii = CACHE.fiidii || { hist: {} };
  const c = CACHE.fiidii;
  const fresh = c.ts && Date.now() - c.ts < (c.date && fdKey(c.date) === nseDayKeys(1)[0] ? 6 * 3600000 : 20 * 60000);
  const keys = nseDayKeys(3);
  const needOI = !(CACHE.fiiOI || {})[keys[0]] || !(CACHE.fiiOI || {})[keys[1]];
  if (fresh && !needOI && !force) return Promise.resolve();
  if (!force && Date.now() - FD.tried < 3 * 60000) return Promise.resolve(); // 2.19.1: no automatic retry loop
  FD.tried = Date.now();FD.err = '';FD.oiErr = '';
  const cash = (fresh && !force) ? Promise.resolve() : httpGet('https://www.nseindia.com/api/fiidiiTradeReact', null, { pri: true }).then(t => {
    const r = Signals.parseFiiDii(t);
    c.ts = Date.now(); c.date = r.date; c.fii = r.fii; c.dii = r.dii;
    if (r.date) { c.hist[fdKey(r.date)] = { fii: r.fii.net, dii: r.dii ? r.dii.net : null }; const hk = Object.keys(c.hist).sort(); while (hk.length > 60) delete c.hist[hk.shift()]; }
  }, e => { FD.err = (e && e.message) || 'NSE unavailable'; });
  // newest OI file may not be out yet: walk back until two consecutive days load
  const oi = fetchOI(keys[0]).then(() => { return fetchOI(keys[1]); }, () => { return fetchOI(keys[1]).then(() => { return fetchOI(keys[2]); }); })
    .catch(e => { FD.oiErr = (e && e.message) || 'NSE archive unavailable'; });
  FD.job = Promise.all([cash, oi]).then(() => { FD.job = null; saveCache(); if (tab === 'reports' && rpSec === 'fiidii') render(true); });
  return FD.job;
}
var MON = { JAN: '01', FEB: '02', MAR: '03', APR: '04', MAY: '05', JUN: '06', JUL: '07', AUG: '08', SEP: '09', OCT: '10', NOV: '11', DEC: '12' };
function fdKey(s) { const m = String(s).match(/(\d{1,2})[-\s]([A-Za-z]{3})[a-z]*[-\s,]+(\d{4})/); return m ? m[3] + '-' + MON[m[2].toUpperCase()] + '-' + (`0${m[1]}`).slice(-2) : String(s); }
function crS(v) { return isFinite(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + C.fmtNum(Math.abs(v), 2) : '—'; }
function fdBar(v, max) { const w = Math.min(50, Math.abs(v) / (max || 1) * 50); return `<span class="fd-bar"><i class="${(v >= 0 ? 'pos' : 'neg')}" style="width:${w.toFixed(1)}%;${(v >= 0 ? 'left:50%' : 'right:50%')}"></i></span>`; }
function fiiDiiSection() {
  const c = CACHE.fiidii || {};
  let x = '';
  x += `<div class="card wide fd-card"><div class="row between wrap gap"><h3 style="margin:0">🏛️ FII / DII activity <span class="muted small">${(c.date ? esc(c.date) : '')} · net buy / (sell), ₹ crore</span></h3><button type="button" class="btn sm ghost" id="fdReload">⟳ Reload</button></div>`;
  if (FD.job && !c.fii) x += '<div class="pstat">Loading from NSE…</div>';
  if (FD.err) x += `<p class="hint warn-t">NSE cash figures did not load (${esc(FD.err)}).</p>`;
  if (c.fii) {
    const rows = [['FII / FPI · cash (prov.)', c.fii], ['DII · cash (prov.)', c.dii]].filter(r => { return r[1]; });
    const mx = Math.max.apply(null, rows.map(r => { return Math.abs(r[1].net); }));
    x += `<div class="fd-rows">${rows.map(r => { return `<div class="fd-row"><span class="fd-l">${r[0]}<small>Buy ${C.fmtNum(r[1].buy, 2)} · Sell ${C.fmtNum(r[1].sell, 2)}</small></span>${fdBar(r[1].net, mx)}<b class="${cls(r[1].net)}">${crS(r[1].net)}</b></div>`; }).join('')}</div>`;
  }
  x += '</div>';
  const ks = Object.keys(CACHE.fiiOI || {}).sort().reverse();
  const a = ks[0] && CACHE.fiiOI[ks[0]];
  const b = ks[1] && CACHE.fiiOI[ks[1]];
  x += `<div class="card wide fd-card"><h3>📜 FII derivatives · open interest <span class="muted small">${(a ? esc(a.asOn || fmtDay(Date.parse(a.key))) : '')} · contracts${(b ? ` · change vs ${esc(b.asOn || b.key)}` : '')}</span></h3>`;
  if (!a) x += FD.job ? '<div class="pstat">Loading NSE participant-wise OI…</div>' : `<p class="hint warn-t">NSE F&amp;O file did not load${(FD.oiErr ? ` (${esc(FD.oiErr)})` : '')}.</p>`;
  else {
    const f = a.fii;
    const p = b ? b.fii : null;
    const items = [['Index futures', f.idxFutLong, f.idxFutShort, p && p.idxFutLong, p && p.idxFutShort], ['Stock futures', f.stkFutLong, f.stkFutShort, p && p.stkFutLong, p && p.stkFutShort],
      ['Index calls', f.idxCallLong, f.idxCallShort, p && p.idxCallLong, p && p.idxCallShort], ['Index puts', f.idxPutLong, f.idxPutShort, p && p.idxPutLong, p && p.idxPutShort]];
    const mx2 = Math.max.apply(null, items.map(r => { return Math.abs(r[1] - r[2]) || 1; }));
    x += `<div class="fd-rows">${items.map(r => {
      const net = r[1] - r[2];
      const chg = p ? net - (r[3] - r[4]) : NaN;
      const lp = r[1] + r[2] ? r[1] / (r[1] + r[2]) * 100 : NaN;
      return `<div class="fd-row"><span class="fd-l">FII ${r[0]}<small>Long ${C.fmtNum(r[1], 0)} · Short ${C.fmtNum(r[2], 0)}${(isFinite(lp) ? ` · ${lp.toFixed(0)}% long` : '')}</small></span>${fdBar(net, mx2)}<b class="${cls(net)}">${crS(net).replace(/\.00$/, '')}${(isFinite(chg) ? `<small class="${cls(chg)}">${(chg > 0 ? '+' : chg < 0 ? '−' : '')}${C.fmtNum(Math.abs(chg), 0)} d/d</small>` : '')}</b></div>`;
    }).join('')}</div><p class="hint">Net = long − short open contracts held by FIIs (NSE participant-wise OI). For index puts, a net long position is a bearish hedge.</p>`;
  }
  x += '</div>';
  const hk = Object.keys((c.hist) || {}).sort().reverse();
  if (hk.length > 1) {
    const fdRows = hk.slice(0, 20).map(k => ({ k: k, fii: c.hist[k].fii, dii: c.hist[k].dii }));
    x += `<div class="card wide"><h3>📅 Recent days <span class="muted small">₹ crore · collected as you open this report</span></h3>${tableHtml('fdhist', [
      { k: 'k', label: 'Date', v: r => r.k, td: r => `<td>${fmtDay(Date.parse(r.k))}</td>` },
      { k: 'fii', label: 'FII / FPI', num: 1, v: r => r.fii, td: r => `<td class="num ${cls(r.fii)}">${crS(r.fii)}</td>` },
      { k: 'dii', label: 'DII', num: 1, v: r => r.dii, td: r => `<td class="num ${cls(r.dii)}">${crS(r.dii)}</td>` }
    ], fdRows, { sort: 'k', dir: 'desc', card: r => rpCardHtml({
      sym: fmtDay(Date.parse(r.k)),
      ov: `<span class="hc-ov ${rpCls(r.fii)}">${rpArrow(r.fii)}${crS(r.fii)} Cr</span>`,
      l2: `<span>FII / FPI <b class="${rpCls(r.fii)}">${crS(r.fii)}</b></span><span>DII <b class="${rpCls(r.dii)}">${crS(r.dii)}</b></span>`
    }) })}</div>`;
  }
  x += '<p class="hint">Cash figures are NSE\'s provisional numbers for NSE, BSE and MSEI combined, published after market hours (about 6–7 pm). The F&amp;O file comes out in the evening too.</p>';
  return x;
}
function bindFiiDii(el) { const b = $('#fdReload', el); if (b) b.onclick = () => { ensureFiiDii(true); toast('Reloading from NSE…'); renderReports(el); }; }

// 2.11.0: Reports › Mutual funds by broker (broker / distributor / platform of each fund)
function mfBrokerReport(t) {
  const rows = t.rows.filter(r => { return r.type === 'mf'; });
  const g = platformGroups(rows);
  const tot = rows.reduce((s, r) => { return s + r.value; }, 0);
  const cols = [{ k: 'p', label: 'Broker / platform', v: x => { return x.key; }, td: x => { return `<td class="nm"><b>${esc(x.label)}</b><small>${esc(x.people.join(', '))}</small></td>`; } },
    { k: 'n', label: 'Schemes', num: 1, v: x => { return x.n; }, td: x => { return `<td class="num">${x.n}</td>`; } },
    { k: 'i', label: 'Invested', num: 1, hideSm: 1, v: x => { return x.inv; }, td: x => { return `<td class="num">${money(x.inv)}</td>`; } },
    { k: 'v', label: 'Value', num: 1, v: x => { return x.val; }, td: x => { return `<td class="num"><b>${money(x.val)}</b></td>`; } },
    { k: 'g', label: 'Gain %', num: 1, v: x => { return x.inv ? (x.val - x.inv) / x.inv * 100 : NaN; }, td: x => { return fmtPctCell(x.inv ? (x.val - x.inv) / x.inv * 100 : NaN, 60); } },
    { k: 'w', label: 'Share', num: 1, hideSm: 1, v: x => { return x.val / (tot || 1); }, td: x => { return `<td class="num">${(x.val / (tot || 1) * 100).toFixed(1)}%</td>`; } }];
  let x = `<div class="card wide"><h3>🧺 Mutual funds by broker / platform <span class="muted small">${rows.length} schemes · ${esc(scopeName())} · tap a broker to see its funds</span></h3>${tableHtml('mfb', cols, g, { sort: 'v', rowAttr: x => { return ` data-mfplatgo="${esc(x.key)}"`; }, empty: 'No mutual funds in this view', card: grp => {
    const gp = grp.inv ? (grp.val - grp.inv) / grp.inv * 100 : NaN;
    return rpCardHtml({
      attr: ` data-mfplatgo="${esc(grp.key)}"`,
      sym: esc(grp.label),
      ov: rpOv(grp.val - grp.inv, gp, true),
      l2: `<span>Schemes ${grp.n}${(grp.people.length ? ' · ' + esc(grp.people.join(', ')) : '')}</span><span>Share ${(grp.val / (tot || 1) * 100).toFixed(1)}%</span>`,
      l4: `<span>Invested ${C.fmtINR(grp.inv, 0)}</span><span>Current ${C.fmtINR(grp.val, 0)}</span>`
    });
  } })}<p class="hint">Broker = the platform / distributor the fund was bought through: set on the fund (Edit › Broker / platform), else the sub-folder\'s broker, else the statement it came from (CAMS / KFintech CAS = bought direct or via an RTA).</p></div>`;
  g.forEach(grp => {
    x += `<div class="card"><h3>${esc(grp.label)} <span class="muted small">${grp.n} · ${C.fmtShort(grp.val)}</span></h3>${grp.rows.sort((a, b) => { return b.value - a.value; }).map(r => {
      const m = member(r.memberId);
      const p = m && person(m.personId);
      return `<div class="list-item" data-id="${esc(r.id)}"><div class="grow"><div class="li-title">${esc(r.name)}</div><div class="li-sub">${esc((p ? p.name : '') + (r.h.folio ? ` · Folio ${r.h.folio}` : ''))}</div></div><div class="li-right"><b>${money(r.value)}</b><span class="${cls(r.pnl)}">${C.fmtPct(r.pnlPct)}</span></div></div>`;
    }).join('')}</div>`;
  });
  return x;
}

// ================= 2.7.9: new listings report =================
function newListingsCard(R) {
  const list = A.newListings(R.stocks, CACHE.stats || {});
  const loading = statsProgress || R.stocks.some(a => { const st = (CACHE.stats || {})[a.ys]; return !st || !('firstTrade' in st); });
  const cols = [{ k: 'sym', label: 'Stock', v: a => { return a.label || a.symbol; }, td: stockNameTd },
    { k: 'ld', label: 'Listed on', v: a => { return a.listedOn; }, td: a => { return `<td>${fmtDay(a.listedOn)}</td>`; } },
    { k: 'lp', label: 'Listing price <small>(first month close)</small>', num: 1, hideSm: 1, v: a => { return a.listPrice; }, td: a => { return `<td class="num">${(a.listPrice > 0 ? C.fmtNum(a.listPrice) : '—')}</td>`; } },
    { k: 'cp', label: 'Current price', num: 1, v: a => { return a.price; }, td: a => { return `<td class="num">${C.fmtNum(a.price)}</td>`; } },
    { k: 'm1', label: '1-month %', num: 1, hideSm: 1, v: a => { return a.m1Ret; }, td: a => { return fmtPctCell(a.m1Ret, 20); } },
    { k: 'sl', label: 'Since listing %', num: 1, v: a => { return a.sinceList; }, td: a => { return fmtPctCell(a.sinceList, 60); } },
    { k: 'yr', label: 'Your return %', num: 1, v: a => { return a.yourRet; }, td: a => { return fmtPctCell(a.yourRet, 60); } }];
  return `<div class="card wide"><h3>🆕 New listings in your portfolio <span class="muted small">last 12 months · ${list.length}</span></h3>${tableHtml('newl', cols, list, { sort: 'ld', rowAttr: symAttr, empty: loading ? 'Loading listing dates…' : 'None of your stocks listed in the last 12 months', card: a => rpStockCard(a, {
    ov: rpOv(a.sinceList, NaN, false),
    l2: `<span>Listed ${fmtDay(a.listedOn)}</span><span>Listing ${(a.listPrice > 0 ? C.fmtNum(a.listPrice) : '—')}</span>`,
    l3: `<span>Current ${C.fmtNum(a.price)}</span><span>1M ${(isFinite(a.m1Ret) ? `<b class="${rpCls(a.m1Ret)}">${C.fmtPct(a.m1Ret)}</b>` : '—')}</span>`,
    l4: `<span>Your return ${(isFinite(a.yourRet) ? `<b class="${rpCls(a.yourRet)}">${C.fmtPct(a.yourRet)}</b>` : '—')}</span><span>Current ${C.fmtINR(a.value, 0)}</span>`
  }) })}<p class="hint">Listed on = first trade date on Yahoo Finance. Listing price is the <b>first month\'s closing price</b> (approximate: the actual issue / listing-day price can differ). 1-month % compares today\'s price with the previous monthly close. Your return % is against your average buy price. A stock that changed its symbol (merger, demerger, re-listing) can show a recent first trade date.</p></div>`;
}
function notTradingCard(t) {
  const list = A.notTrading(t.rows, CACHE.quotes, CACHE.vol3m || {}, { refreshed: !!CACHE.lastRefresh });
  const tv = list.reduce((sm, x) => { return sm + (x.row.value || 0); }, 0);
  const cols = [{ k: 'n', label: 'Stock', v: x => { return C.stockLabel(x.row.h); }, td: x => { return `<td class="nm"><b>${esc(C.stockLabel(x.row.h))}</b>${priceTag(x.row.m.priceSource)}<small>${esc(folderPathOf(x.row.memberId))}</small></td>`; } },
    { k: 'q', label: 'Qty', num: 1, hideSm: 1, v: x => { return +x.row.h.qty || 0; }, td: x => { return `<td class="num">${C.fmtNum(x.row.h.qty, 4)}</td>`; } },
    { k: 'v', label: 'Counted at', num: 1, v: x => { return x.row.value; }, td: x => { return `<td class="num">${money(x.row.value)}</td>`; } },
    { k: 'r', label: 'Reason', v: x => { return x.reasons[0].k; }, td: x => { return `<td class="nt-why">${x.reasons.map(z => { return esc(z.text); }).join('<br>')}</td>`; } }];
  return `<div class="card wide"><div class="row between wrap gap"><h3 style="margin:0">💤 Not trading <span class="muted small">${list.length} holding${(list.length === 1 ? '' : 's')} · counted at ${C.fmtShort(tv)}</span></h3><button type="button" class="btn sm" data-act="ntopen">Open list · move / set value</button></div>${(CACHE.lastRefresh ? '' : '<p class="hint warn-t">Prices have not loaded yet: refresh first, or every stock looks unpriced.</p>')}${tableHtml('ntr', cols, list, { sort: 'v', rowAttr: x => { return ` data-id="${esc(x.row.id)}"`; }, empty: 'Every held stock has a recent price and volume', card: x => rpCardHtml({
    attr: ` data-id="${esc(x.row.id)}"`,
    sym: esc(C.stockLabel(x.row.h)),
    ov: `<span class="hc-ov">${C.fmtINR(x.row.value, 0)}</span>`,
    l2: `<span>${esc(folderPathOf(x.row.memberId))}</span><span>Qty ${C.fmtNum(x.row.h.qty, 4)}</span>`,
    l4: `<span>${x.reasons.map(z => esc(z.text)).join(' · ')}</span>`
  }) })}<p class="hint">A virtual folder: these stay in their own folders. Collected automatically when no price was ever found (unlisted, delisted, grey market or a wrong symbol), the last trade is older than ${A.NT_DAYS} days, or Yahoo shows zero volume over the last 3 months (checked weekly, only for stocks without volume today)${(volJob ? ' · checking volumes…' : '')}. Set a stock to “Listed” in its edit form to keep it out of here.</p></div>`;
}
function openNotTrading() {
  let sel = {};
  openSheet('💤 Not trading', (body, entry) => {
    function draw() {
      const list = notTradingList({}).sort((a, b) => { return (b.row.value || 0) - (a.row.value || 0); });
      const tv = list.reduce((sm, x) => { return sm + (x.row.value || 0); }, 0);
      const movable = list.filter(x => { return !isNtFolder(member(x.row.memberId)); });
      const nSel = movable.filter(x => { return sel[x.row.id]; }).length;
      let x = `<p class="hint" style="margin-top:0">Held stocks with no price found, no trade for ${A.NT_DAYS} days, or zero volume for 3 months: ${list.length} · counted in net worth at ${C.fmtINR(tv, 0)}. This list is virtual: nothing moves unless you choose to.${(volJob ? ' Checking 3-month volumes…' : '')}</p>`;
      if (!CACHE.lastRefresh) x += '<p class="hint warn-t">Prices have not loaded yet: tap ⟳ first.</p>';
      if (!list.length) x += '<div class="empty"><div class="em">✅</div>Every held stock has a recent price and volume.</div>';
      else {
        x += (movable.length ? `<label class="row check-row mh-all"><input type="checkbox" id="nt_all"${(nSel && nSel === movable.length ? ' checked' : '')}> <span><b>Select all</b> <small class="muted">${movable.length} not yet in a “Not trading” sub-folder</small></span></label>` : '') + '<div class="mh-list">';
        x += list.map(it => {
          const r = it.row;
          const inNt = isNtFolder(member(r.memberId));
          const canVal = !(CACHE.quotes[it.ys] && isFinite(CACHE.quotes[it.ys].price));
          return `<div class="mh-row nt-row">${(inNt ? '<span class="nt-in" title="Already in a Not trading sub-folder">📁</span>' : `<input type="checkbox" data-nt="${esc(r.id)}"${(sel[r.id] ? ' checked' : '')}>`)}<span class="grow"><b>${esc(C.stockLabel(r.h))}</b>${priceTag(r.m.priceSource)}<small>${esc(folderPathOf(r.memberId))} · ${ntQty(r)}</small><small class="nt-why">${it.reasons.map(z => { return esc(z.text); }).join(' · ')}</small><span class="row gap nt-btns"><button type="button" class="btn sm ghost" data-ntopen="${esc(r.id)}">Open</button>${(canVal ? `<button type="button" class="btn sm ghost" data-ntval="${esc(r.id)}">${(+r.h.manualPrice > 0 ? 'Change value' : 'Set value')}</button>` : '')}</span></span><span class="num">${C.fmtShort(r.value)}</span></div>`;
        }).join('') + '</div>';
        if (movable.length) x += `<div class="sticky-save row"><button class="btn grow" id="nt_go" type="button"${(nSel ? '' : ' disabled')}>Move ${nSel} to a “Not trading” sub-folder</button></div><p class="hint">Each goes to a sub-folder named “Not trading” under the same person (created if needed). Values still count in net worth. An undo copy is kept. Note: a later statement import into the old sub-folder may add a moved stock back there.</p>`;
      }
      body.innerHTML = x;
      const all = $('#nt_all', body); if (all) all.onchange = function () { const on = this.checked; movable.forEach(z => { sel[z.row.id] = on; }); draw(); };
      $$('[data-nt]', body).forEach(c => { c.onchange = () => { sel[c.getAttribute('data-nt')] = c.checked; draw(); }; });
      $$('[data-ntopen]', body).forEach(b => { b.onclick = () => { openHolding(b.getAttribute('data-ntopen')); }; });
      $$('[data-ntval]', body).forEach(b => { b.onclick = () => { openManualValue(b.getAttribute('data-ntval')); }; });
      const go = $('#nt_go', body); if (go) go.onclick = () => {
        const ids = movable.filter(z => { return sel[z.row.id]; }).map(z => { return z.row.id; }); if (!ids.length) return;
        let res = { n: 0, skipped: 0 };
        sel = {};
        doChange(`Move ${ids.length} to Not trading`, () => { res = opMoveToNotTrading(ids); }, ids.length + ' moved to “Not trading” sub-folders');
        if (res.skipped) toast(res.skipped + ' skipped: their folder is not under a main name');
      };
    }
    entry.refresh = draw; draw();
    ensureVol();
  }, '', { size: 'form' });
}
function opMoveToNotTrading(ids) {
  let n = 0;
  let skipped = 0;
  ids.forEach(id => {
    const h = S.holdings.filter(x => { return x.id === id; })[0];if (!h) return;
    const m = member(h.memberId);
    const p = m && person(m.personId);
    if (!p) { skipped++; return; }
    if (isNtFolder(m)) return;
    let tgt = personFolders(p.id).filter(isNtFolder)[0];
    if (!tgt) {
      const used = {}; S.members.forEach(o => { used[o.color] = 1; });
      tgt = { id: C.uid(), name: p.name + ' · Not trading', relation: p.relation || '', color: Charts.PALETTE.filter(c => { return !used[c]; })[0] || '#95a5a6', personId: p.id, kind: 'demat', broker: '', fromName: p.name, notTrading: true };
      S.members.push(tgt);
    }
    h.ntFrom = h.memberId;h.memberId = tgt.id;n++;
  });
  return { n: n, skipped: skipped };
}
// value per share for a stock with no market price (stored as h.manualPrice; a live price always wins)
function openManualValue(hid) {
  const h = S.holdings.filter(x => { return x.id === hid; })[0]; if (!h) return;
  openSheet(`Set value · ${C.stockLabel(h)}`, body => {
    let x = `<p class="hint" style="margin-top:0">No market price is found for this stock, so it is counted at ${(+h.lastPrice > 0 ? 'the statement price' : 'cost')}. Enter what one share is worth (e.g. a grey-market or last deal price; 0 to write it off is not allowed, use a tiny value like 0.01). Enter what one share is worth (e.g. a grey-market or last deal price; 0 to write it off is not allowed, use a tiny value like 0.01).</p>`;
    x += fld('Value per share (₹)', inp('mv_p', h.manualPrice || '', 'number', 'inputmode="decimal" step="any" min="0"'));
    x += `<div class="preview-box" id="mv_prev"></div><br><button class="btn block" id="mv_save" type="button">Save</button>${(+h.manualPrice > 0 ? '<br><br><button class="btn ghost block" id="mv_clr" type="button">Remove my value</button>' : '')}`;
    body.innerHTML = x;
    const pv = () => { const v = +$('#mv_p', body).value; $('#mv_prev', body).innerHTML = v > 0 ? C.fmtNum(h.qty, 4) + ' × ' + C.fmtINR(v) + ' = <b>' + C.fmtINR(v * (+h.qty || 0), 0) + '</b>' : ''; };
    $('#mv_p', body).oninput = pv; pv();
    $('#mv_save', body).onclick = () => {
      const v = +$('#mv_p', body).value; if (!(v > 0)) return toast('Enter a value above 0');
      closeTop(); doChange(`Set value of ${C.stockLabel(h)}`, () => { h.manualPrice = v; }, C.stockLabel(h) + ' now counted at ' + C.fmtINR(v) + ' a share');
    };
    const clr = $('#mv_clr', body); if (clr) clr.onclick = () => { closeTop(); doChange(`Remove value of ${C.stockLabel(h)}`, () => { delete h.manualPrice; }, 'Value removed'); };
  }, '', { size: 'form' });
}
function stockAlloc(list, n) {
  const s = list.slice().sort((a, b) => { return b.value - a.value; });
  const out = s.slice(0, n).map((a, i) => { return { label: a.label || a.symbol, value: a.value, color: Charts.PALETTE[i % Charts.PALETTE.length] }; });
  const rest = s.slice(n).reduce((x, a) => { return x + Math.max(0, a.value); }, 0);
  if (rest > 0) out.push({ label: 'Others (' + (s.length - n) + ')', value: rest, color: '#95a5a6' });
  return out;
}
function rangeBar(p) { return isFinite(p) ? `<div class="rbar"><i style="left:${Math.max(0, Math.min(100, p)).toFixed(0)}%"></i></div>` : '—'; }
function eventsSection(t) {
  const syms = rowSyms(t.rows);
  const now = Date.now() - 86400000;
  const list = evList().filter(e => { return syms[e.sym]; });
  const upcoming = list.filter(e => { return e.date >= now; });
  const recentRes = list.filter(e => { return e.type === 'results' && e.date < now; }).reverse();
  const recentDiv = list.filter(e => { return e.type === 'dividend' && e.date < now; }).reverse();
  const dv = divIncome();
  let x = '';
  if (!CACHE.events) return '<div class="card wide"><div class="muted">Loading the NSE corporate calendar…</div></div>';
  if (CACHE.events.err) x += `<div class="card wide warn-card">Some NSE data could not be loaded (${esc(CACHE.events.err)}). <button class="btn sm ghost" id="evReload">Retry</button></div>`;
  x += `<div class="rp-2"><div class="card"><h3>📅 Upcoming events <span class="muted small">next 90 days</span></h3>${(upcoming.length ? upcoming.map(eventHtml).join('') : '<div class="muted small">None announced for your stocks.</div>')}</div>`;
  x += `<div class="card"><h3>📊 Results announced <span class="muted small">last 60 days</span></h3>${(recentRes.length ? recentRes.slice(0, 40).map(eventHtml).join('') : '<div class="muted small">None.</div>')}</div></div>`;
  x += `<div class="rp-2"><div class="card"><h3>💰 Recent dividends <span class="muted small">ex-dates, last 12 months</span></h3>${(recentDiv.length ? recentDiv.slice(0, 60).map(eventHtml).join('') : '<div class="muted small">None.</div>')}</div>`;
  if (dv) {
    const rows = S.members.filter(m => { return inScope(m.id); }).map(m => { return { id: m.id, name: m.name, color: m.color, v: dv.byMember[m.id] || 0, n: dv.items.filter(i => { return i.memberId === m.id; }).length }; });
    x += `<div class="card"><h3>Dividend income by portfolio <span class="muted small">trailing 12 months</span></h3>${tableHtml('div', [
  { k: 'n', label: 'Portfolio', v: r => { return r.name; }, td: r => { return `<td class="nm"><b><i class="dot" style="background:${esc(r.color)}"></i>${esc(r.name)}</b></td>`; } },
  { k: 'c', label: 'Payouts', num: 1, v: r => { return r.n; }, td: r => { return `<td class="num">${r.n}</td>`; } },
  { k: 'v', label: 'Est. income', num: 1, v: r => { return r.v; }, td: r => { return `<td class="num gain">${money(r.v)}</td>`; } }], rows, { sort: 'v', rowAttr: r => { return ` data-pf="${esc(r.id)}"`; }, card: r => rpCardHtml({
    attr: ` data-pf="${esc(r.id)}"`,
    sym: `<i class="dot" style="background:${esc(r.color)}"></i>` + esc(r.name),
    ov: `<span class="hc-ov gain">${C.fmtINR(r.v, 0)}</span>`,
    l2: `<span>Payouts ${r.n}</span><span>Trailing 12m</span>`
  }) })}<p class="hint">Estimate = current quantity × dividend per share for every NSE ex-date in the last 12 months (assumes the shares were held on the ex-date; BSE-only stocks not included).</p></div>`;
  }
  x += `</div><p class="hint">Source: NSE corporate actions and board-meeting calendar (nseindia.com), refreshed daily. Last loaded ${fmtTime(CACHE.events.t)}.</p>`;
  return x;
}
function shareSection(t, R) {
  const have = R.stocks.map(a => { const c = (CACHE.sh || {})[a.symbol]; return c && c.d ? { a: a, ch: A.shareholdingChange(c.d) } : null; }).filter(x => { return x && x.ch; });
  let x = '<div class="card wide"><h3>Shareholding changes <span class="muted small">latest quarter vs previous · screener.in</span></h3>';
  x += shJob ? `<div class="pstat">Loading shareholding… <span id="shProg">${shProgress.done} / ${shProgress.total}</span></div>` : '<button class="btn sm" id="shLoad">Load for top 30 holdings by value</button> <span class="hint">One request per stock (relay limits), cached for a week.</span>';
  const shFmt = (v, d) => (isFinite(v) ? v.toFixed(2) + '%' : '—') + (isFinite(d) ? ` <i class="${rpCls(d)}">(${(d > 0 ? '+' : '')}${d.toFixed(2)})</i>` : '');
  x += tableHtml('sh', [
    { k: 'sym', label: 'Stock', v: r => { return r.a.label || r.a.symbol; }, td: r => { return stockNameTd(r.a); } },
    { k: 'q', label: 'Quarter', hideSm: 1, v: r => { return r.ch.quarter; }, td: r => { return `<td>${esc(r.ch.quarter)}</td>`; } },
    { k: 'pr', label: 'Promoter', num: 1, v: r => { return r.ch.dPromoter; }, td: r => { return shCell(r.ch.promoter, r.ch.dPromoter); } },
    { k: 'fii', label: 'FII', num: 1, v: r => { return r.ch.dFii; }, td: r => { return shCell(r.ch.fii, r.ch.dFii); } },
    { k: 'dii', label: 'DII', num: 1, v: r => { return r.ch.dDii; }, td: r => { return shCell(r.ch.dDii, r.ch.dDii); } },
    { k: 'pub', label: 'Public', num: 1, hideSm: 1, v: r => { return r.ch.dPublic; }, td: r => { return shCell(r.ch.public, r.ch.dPublic); } },
    { k: 'f', label: 'Flags', v: r => { return r.ch.flags.length; }, td: r => { return `<td>${r.ch.flags.map(f => { return `<span class="badge ${(f.bad ? 'neg' : 'pos')}">${esc(f.t)}</span>`; }).join(' ')}</td>`; } }
  ], have, { sort: 'f', rowAttr: r => { return ` data-sym="${esc(r.a.ys)}"`; }, empty: 'No shareholding data loaded yet.', card: r => rpCardHtml({
    attr: symAttr(r.a),
    sym: esc(r.a.label || r.a.symbol),
    dots: rpDots(r.a),
    ov: r.ch.flags.length ? `<span class="hc-ov">${r.ch.flags.map(f => `<span class="badge ${(f.bad ? 'neg' : 'pos')}">${esc(f.t)}</span>`).join(' ')}</span>` : `<span class="hc-ov muted">${esc(r.ch.quarter)}</span>`,
    l2: `<span>Promoter ${shFmt(r.ch.promoter, r.ch.dPromoter)}</span><span>FII ${shFmt(r.ch.fii, r.ch.dFii)}</span>`,
    l3: `<span>DII ${shFmt(r.ch.dii, r.ch.dDii)}</span><span>Public ${shFmt(r.ch.public, r.ch.dPublic)}</span>`,
    l4: `<span>Quarter ${esc(r.ch.quarter)}</span><span>Current ${C.fmtINR(r.a.value, 0)}</span>`
  }) });
  return x + '<p class="hint">Holding % at quarter end; QoQ change in percentage points (flag at ±0.5). Pledge data is not available from this source.</p></div>';
}
function shCell(v, d) { return `<td class="num" style="${heatBg(d, 3)}">${(isFinite(v) ? v.toFixed(2) + '%' : '—')}<small class="${cls(d)}">${(isFinite(d) ? (d > 0 ? '+' : '') + d.toFixed(2) : '')}</small></td>`; }

// ---------------- individual portfolio report ----------------
function openPortfolioReport(mid) {
  const m = member(mid); if (!m) return;
  openSheet(m.name, (body, entry) => {
    function draw() {
      const t = C.summarize(S, ctx(), { memberId: mid });
      const R = A.buildReports(t.rows, CACHE.quotes, CACHE.stats || {}, 6);
      const xr = A.portfolioXirr(t.rows);
      const dv = divIncome();
      let x = '<div class="dgrid">';
      x += `<div class="card hero span2"><div class="lbl">${esc(m.name)} · ${t.rows.length} holdings</div><div class="big">${C.fmtINR(t.value, 0)}</div>`;
      x += `<div class="grid3"><div><small>Cost basis</small><b>${C.fmtShort(t.invested)}</b></div><div><small>Gain / loss</small><b>${sgn(t.pnl, C.fmtShort)}</b><small>${C.fmtPct(t.pnlPct)}</small></div><div><small>${dayWord()}</small><b>${sgn(t.dayChange, C.fmtShort)}</b><small>${C.fmtPct(t.dayChangePct)}</small></div></div>`;
      x += `<div class="grid3" style="margin-top:8px"><div><small>XIRR</small><b>${(isFinite(xr.rate) ? C.fmtPct(xr.rate * 100) : 'n/a')}</b><small>${(isFinite(xr.rate) ? 'per year' : esc(xr.reason || ''))}</small></div><div><small>Dividends 12 m</small><b>${(dv ? C.fmtShort(dv.byMember[mid] || 0) : '—')}</b><small>estimated</small></div><div><small>Unpriced</small><b>${(t.unpriced || 0)}</b><small>${(t.unpriced ? 'counted at cost' : 'all priced')}</small></div></div></div>`;
      x += `<div class="card"><h3>Allocation by stock</h3><div class="donut-wrap"><canvas id="pDonut"></canvas>${legend(stockAlloc(R.stocks, 8))}</div></div>`;
      x += '<div class="card"><h3>Heatmap · today</h3><div class="treemap" id="pTmap"></div></div>';
      const sc = stockCols(null, false);
      const pmCard = a => rpStockCard(a, { ov: isFinite(a.dayChange) ? rpOv(a.dayChange, a.dayPct, true) : rpOv(a.dayPct, NaN, false) });
      x += `<div class="card"><h3>🚀 Top gainers today</h3>${tableHtml(`pg${mid}`, sc, R.gainers, { sort: 'day', rowAttr: symAttr, empty: 'None', card: pmCard })}</div>`;
      x += `<div class="card"><h3>🔻 Top losers today</h3>${tableHtml(`pl${mid}`, sc, R.losers, { sort: 'day', dir: 'asc', rowAttr: symAttr, empty: 'None', card: pmCard })}</div>`;
      x += `<div class="card"><h3>📉 Non-performers</h3>${tableHtml(`pn${mid}`, stockCols([{ k: 'pnl', label: 'Loss', num: 1, v: a => { return a.pnl; }, td: a => { return `<td class="num loss">${moneyS(a.pnl)}</td>`; } }, { k: 'pnlp', label: 'Loss %', num: 1, v: a => { return a.pnlPct; }, td: a => { return fmtPctCell(a.pnlPct, 60); } }], false), R.nonPerformers, { sort: 'pnlp', dir: 'asc', limit: 10, rowAttr: symAttr, empty: 'All above cost', card: a => rpStockCard(a, { ov: rpOv(a.pnl, a.pnlPct, true) }) })}</div>`;
      const nh = R.near52h.map(a => { return { a: a, k: 'High' }; }).concat(R.near52l.map(a => { return { a: a, k: 'Low' }; }));
      x += `<div class="card"><h3>Near 52-week high / low</h3>${tableHtml(`p52${mid}`, [{ k: 'sym', label: 'Stock', v: r => { return r.a.label || r.a.symbol; }, td: r => { return stockNameTd(r.a); } },
  { k: 'k', label: 'Near', v: r => { return r.k; }, td: r => { return `<td><span class="badge ${(r.k === 'High' ? 'pos' : 'neg')}">52W ${r.k.toUpperCase()}</span></td>`; } },
  { k: 'p', label: 'From level', num: 1, v: r => { return r.k === 'High' ? r.a.from52h : r.a.from52l; }, td: r => { return fmtPctCell(r.k === 'High' ? r.a.from52h : r.a.from52l, 10); } }], nh, { sort: 'k', rowAttr: r => { return ` data-sym="${esc(r.a.ys)}"`; }, empty: 'None within 5%', card: r => {
    const fl = r.k === 'High' ? r.a.from52h : r.a.from52l;
    return rpCardHtml({
      attr: symAttr(r.a),
      sym: esc(r.a.label || r.a.symbol),
      dots: rpDots(r.a),
      ov: `<span class="hc-ov"><span class="badge ${(r.k === 'High' ? 'pos' : 'neg')}">52W ${r.k.toUpperCase()}</span></span>`,
      l2: `<span>LTP ${(r.a.hasPrice ? C.fmtINR(r.a.price) : '—')}</span><span>From level <b class="${rpCls(fl)}">${C.fmtPct(fl)}</b></span>`
    });
  } })}</div>`;
      const up = upcomingEvents(t.rows, 90);
      x += `<div class="card"><h3>📅 Upcoming events</h3>${(CACHE.events ? (up.length ? up.slice(0, 12).map(eventHtml).join('') : '<div class="muted small">None announced.</div>') : '<div class="muted small">Loading…</div>')}</div>`;
      const ins = A.insights(S, ctxFull(), { memberId: mid, events: evList(), dividends: dv });
      x += `<div class="card"><h3>Insights <span class="badge">not investment advice</span></h3>${(ins.length ? ins.map(insightHtml).join('') : '<div class="muted small">No flags.</div>')}</div>`;
      x += '<div class="card span2"><h3>📰 News on this portfolio\'s top holdings</h3><div id="pNews" class="muted small">Loading…</div></div>';
      x += `</div><button class="btn block" id="pHold">Show all holdings of ${esc(m.name)}</button>`;
      body.innerHTML = x;
      Charts.donut($('#pDonut', body), stockAlloc(R.stocks, 8), { size: 130 });
      drawTreemap($('#pTmap', body), treemapItems(t.rows, 40));
      bindTables(body, draw);
      $('#pHold', body).onclick = () => { memberFilter = mid; personFilter = ''; while (sheetStack.length) closeTop(); setTab('holdings'); };
      const top = R.stocks.slice().sort((a, b) => { return b.value - a.value; }).slice(0, 6).map(a => { return { symbol: a.symbol, name: a.name }; });
      const nb = $('#pNews', body);
      if (top.length) fetchNews(`g:${top.map(h => { return h.symbol; }).join(',')}`, C.groupNewsUrl(top), null, 20).then(items => {
        if (!document.body.contains(nb)) return;
        items = items.map(n => { return Object.assign({ sym: C.matchNewsSymbol(n.title, top) }, n); });
        nb.classList.remove('muted', 'small'); nb.innerHTML = items.length ? newsHtml(items.slice(0, 12), n => { return n.sym; }) : 'No recent news.'; bindLinks(nb);
      }).catch(e => { if (document.body.contains(nb)) nb.textContent = `News unavailable: ${e.message}`; });
      else nb.textContent = 'No stocks in this portfolio.';
    }
    entry.refresh = draw;
    draw();
  });
  ensureStats(); ensureEvents();
}
