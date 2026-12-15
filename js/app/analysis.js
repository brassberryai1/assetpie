/* MarketPulse Pro · Analysis (sector-wise and more) (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
function groupStocks(agg, key) {
  const g = {};
  const list = [];
  agg.forEach(a => {
    const s = sectorOf(a.ys, a.symbol);
    // 7.66: a sector read from the company name is a guess and is labelled as one, never shown as a fact
    const k = s ? ((key === 'industry' ? (s.industry || s.sector) : s.sector) + (s.guess ? ' (from name)' : '')) : 'Unclassified';
    let x = g[k];if (!x) { x = g[k] = { name: k, value: 0, invested: 0, pnl: 0, day: 0, items: [] }; list.push(x); }
    x.value += a.value;x.invested += a.invested;x.pnl += a.pnl;x.day += a.dayChange || 0;x.items.push(a);
  });
  return list.sort((a, b) => { return b.value - a.value; });
}
function renderAnalysis(el) {
  const t = C.summarize(S, ctx(), scopeOpts());
  const agg = A.aggregateStocks(t.rows, CACHE.quotes, CACHE.stats).filter(a => { return a.value > 0; }).sort((a, b) => { return b.value - a.value; });
  const eqTot = agg.reduce((s, a) => { return s + a.value; }, 0);
  let x = `<div class="chips an-tabs">${AN_SECTIONS.map(s => { return `<button type="button" class="chip${(anSec === s[0] ? ' on' : '')}" data-an="${s[0]}">${s[1]}</button>`; }).join('')}</div>`;
  const after = [];
  if (anSec === 'sector' || anSec === 'industry') {
    ensureSectors();
    const groups = groupStocks(agg, anSec);
    const unc = groups.filter(g => { return g.name === 'Unclassified'; })[0];
    const items = groups.map((g, i) => { return { label: g.name, value: g.value, color: g.name === 'Unclassified' ? '#999' : Charts.PALETTE[i % Charts.PALETTE.length] }; });
    x += `<div class="dgrid"><div class="card"><h3>${(anSec === 'sector' ? 'Sector' : 'Industry')} allocation <span class="muted small">${esc(scopeName())} · stocks ${C.fmtShort(eqTot)}</span></h3>${(agg.length ? `<div class="donut-wrap"><canvas id="anDonut"></canvas>${legend(items.slice(0, 12))}</div>` : '<div class="muted small">No stocks in this view.</div>')}${(secJob ? '<div class="pstat">⏳ Loading sector data…</div>' : '')}</div>`;
    x += `<div class="card"><h3>By value</h3>${barsHtml(items.map(it => { return { label: it.label, value: it.value, color: it.color, sub: (it.value / (eqTot || 1) * 100).toFixed(1) + '%' }; }))}</div>`;
    x += `<div class="card span2"><h3>Details <span class="muted small">tap a ${(anSec === 'sector' ? 'sector' : 'industry')}</span></h3>${groups.map(g => {
  return `<details class="dv-row"><summary><div class="grow"><div class="li-title">${esc(g.name)} <span class="muted small">${g.items.length} stock${(g.items.length === 1 ? '' : 's')}</span></div><div class="li-sub"><span class="${cls(g.pnl)}">P&amp;L ${moneyS(g.pnl)}</span> · <span class="${cls(g.day)}">today ${moneyS(g.day)}</span></div></div><div class="li-right"><b>${C.fmtShort(g.value)}</b><span class="muted">${(g.value / (eqTot || 1) * 100).toFixed(1)}%</span></div></summary><div class="dv-detail">${g.items.map(a => { const s = sectorOf(a.ys, a.symbol); return `<div class="dv-ev" data-sym="${esc(a.ys)}"><span><b>${esc(a.label || a.symbol)}</b>${(anSec === 'sector' && s && s.industry ? ` <small class="muted">${esc(s.industry)}</small>` : '')}</span><span class="${cls(a.dayPct)}">${(isFinite(a.dayPct) ? C.fmtPct(a.dayPct) : '')}</span><b>${C.fmtShort(a.value)}</b></div>`; }).join('')}<button type="button" class="btn ghost sm" data-setsec="${esc(g.name)}">✏️ Set sector for a stock</button></div></details>`;
}).join('')}</div></div>`;
    if (unc) x += `<p class="hint">${unc.items.length} stock(s) have no sector from Yahoo yet. Use “Set sector for a stock” to classify them yourself.</p>`;
    if (anSec === 'sector') { x += indicesCard(); loadIndices(); after.push(() => { bindIndexTiles(el); }); }
    after.push(() => {
      const c = $('#anDonut', el); if (c) Charts.donut(c, items, { size: 130 });
      $$('[data-setsec]', el).forEach(b => { b.onclick = () => { setSectorFlow(agg); }; });
    });
  } else if (anSec === 'mcap') {
    if (!agg.length) x += '<div class="card empty"><div class="em">📏</div>No stocks in this view.</div>';
    else {
      const cg = capGroups(agg);
      x += `<div class="dgrid">${capCardHtml(agg, 'anCap')}`;
      x += `<div class="card"><h3>By value</h3>${barsHtml(cg.map(g => { return { label: g.name, value: g.value, color: C.CAP_COLOR[g.key], sub: (g.value / (eqTot || 1) * 100).toFixed(1) + '%' }; }))}</div>`;
      x += `<div class="card span2"><h3>Stocks by bucket <span class="muted small">tap a bucket · ✏️ to change a stock</span></h3>${cg.map(g => {
  return `<details class="dv-row"${(g.key === 'none' ? ' open' : '')}><summary><div class="grow"><div class="li-title"><i class="dot" style="background:${C.CAP_COLOR[g.key]}"></i>${esc(g.name)} <span class="muted small">${g.items.length} stock${(g.items.length === 1 ? '' : 's')}</span></div><div class="li-sub"><span class="${cls(g.pnl)}">P&amp;L ${moneyS(g.pnl)}</span> · ${(g.value / (eqTot || 1) * 100).toFixed(1)}%</div></div><b>${C.fmtShort(g.value)}</b></summary>${g.items.sort((a, b) => { return b.value - a.value; }).map(a => { return `<div class="dv-ev"><span data-sym="${esc(a.ys)}"><b>${esc(a.label || a.symbol)}</b> <small class="muted">${C.fmtShort(a.value)}</small></span><span class="${cls(a.pnl)}">${C.fmtPct(a.invested ? a.pnl / a.invested * 100 : 0)} <button type="button" class="icon-btn sm" data-capset="${esc(a.symbol)}" aria-label="Change bucket">✏️</button></span></div>`; }).join('')}</details>`;
}).join('')}</div></div>`;
      after.push(() => { bindCapCard(el, agg, 'anCap'); $$('[data-capset]', el).forEach(b => { b.onclick = e => { e.stopPropagation(); setCapFor(b.getAttribute('data-capset')); }; }); });
    }
  } else if (anSec === 'conc') {
    const w = agg.map(a => { return a.value / (eqTot || 1); });
    const top = n => { return w.slice(0, n).reduce((s, v) => { return s + v; }, 0) * 100; };
    const hhi = w.reduce((s, v) => { return s + v * v; }, 0);
    const eff = hhi ? 1 / hhi : 0;
    x += `<div class="kpis"><div class="kpi k1"><small>Stocks</small><b>${agg.length}</b><span>${esc(scopeName())}</span></div><div class="kpi k2"><small>Top 5 weight</small><b>${top(5).toFixed(1)}%</b><span>of stock value</span></div><div class="kpi k3"><small>Top 10 weight</small><b>${top(10).toFixed(1)}%</b><span>of stock value</span></div><div class="kpi k4"><small>Effective no. of stocks</small><b>${eff.toFixed(1)}</b><span>diversification (1/HHI)</span></div></div>`;
    x += `<div class="card"><h3>Biggest positions</h3>${barsHtml(agg.slice(0, 15).map((a, i) => { return { label: a.label || a.symbol, value: a.value, color: (a.value / (eqTot || 1)) > 0.1 ? 'var(--loss)' : Charts.PALETTE[i % Charts.PALETTE.length], sub: (a.value / (eqTot || 1) * 100).toFixed(1) + '%', attr: ` data-sym="${esc(a.ys)}"` }; }))}<p class="hint">Red bars: a single stock above 10% of your stock portfolio.</p></div>`;
    const gs = groupStocks(agg, 'sector').filter(g => { return g.name !== 'Unclassified'; });
    if (gs[0]) x += `<div class="card soft">Largest sector: <b>${esc(gs[0].name)}</b> at ${(gs[0].value / (eqTot || 1) * 100).toFixed(1)}% of stocks.</div>`;
    ensureSectors();
  } else if (anSec === 'mix') {
    const all = C.summarize(S, ctx(), {});
    const clsSet = {};
    all.rows.forEach(r => { clsSet[r.cls] = 1; });const classes = Object.keys(clsSet);
    x += `<div class="card"><h3>Asset mix by person</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Person</th>${classes.map(k => { return `<th class="num">${esc(C.CLASS_LABEL[k] || k)}</th>`; }).join('')}<th class="num">Total</th></tr></thead><tbody>${(S.persons || []).map(p => { const pt = personTotals(p.id); if (!pt.rows.length) return ''; return `<tr><td><b>${esc(p.name)}</b></td>${classes.map(k => { const v = pt.byClass[k] || 0; return `<td class="num">${(v ? C.fmtShort(v) + '<small>' + (v / (pt.value || 1) * 100).toFixed(0) + '%</small>' : '—')}</td>`; }).join('')}<td class="num"><b>${C.fmtShort(pt.value)}</b></td></tr>`; }).join('')}</tbody></table></div></div>`;
    const ci = classes.map(k => { return { label: C.CLASS_LABEL[k] || k, value: all.byClass[k] || 0, color: CLASS_COLOR[k] || '#999' }; }).sort((a, b) => { return b.value - a.value; });
    x += `<div class="card"><h3>Whole family</h3><div class="donut-wrap"><canvas id="anMix"></canvas>${legend(ci)}</div></div>`;
    after.push(() => { const c = $('#anMix', el); if (c) Charts.donut(c, ci, { size: 130 }); });
  } else if (anSec === 'fd') {
    const fds = t.rows.filter(r => { return r.type === 'fd' && r.m.fd; });
    const live = fds;
    const upc = fds.filter(r => { return !r.m.fd.matured; });
    const nMat = fds.length - upc.length;
    const P = live.reduce((s, r) => { return s + (+r.h.principal || 0); }, 0);
    const wr = P ? live.reduce((s, r) => { return s + (+r.h.principal || 0) * (+r.h.rate || 0); }, 0) / P : 0;
    x += `<div class="kpis"><div class="kpi k1"><small>FDs held</small><b>${live.length}</b><span>${(nMat ? nMat + ' matured · not redeemed' : esc(scopeName()))}</span></div><div class="kpi k2"><small>Principal</small><b>${C.fmtShort(P)}</b><span>value ${C.fmtShort(live.reduce((s, r) => { return s + r.value; }, 0))}</span></div><div class="kpi k3"><small>Avg rate</small><b>${wr.toFixed(2)}%</b><span>weighted</span></div><div class="kpi k4"><small>Maturing in 90 d</small><b>${upc.filter(r => { return r.m.fd.daysLeft <= 90; }).length}</b><span>${C.fmtShort(upc.filter(r => { return r.m.fd.daysLeft <= 90; }).reduce((s, r) => { return s + (r.h.maturityAmount || r.m.fd.maturity); }, 0))}</span></div></div>`;
    const byY = {};live.forEach(r => { if (!r.m.fd.maturityDate) return; const y = r.m.fd.maturityDate.getFullYear(); byY[y] = (byY[y] || 0) + (r.h.maturityAmount || r.m.fd.maturity); });
    x += `<div class="card"><h3>Maturity ladder <span class="muted small">maturity value by year</span></h3>${barsHtml(Object.keys(byY).sort().map(y => { return { label: y, value: byY[y], color: 'var(--accent)' }; }))}</div>`;
    const bank = {};live.forEach(r => {
      const p = (member(r.memberId) || {}).personId || '';
      const k = (r.h.bank || 'Unknown') + '|' + p;
      bank[k] = (bank[k] || 0) + r.value;
    });
    x += `<div class="card"><h3>Bank-wise exposure <span class="muted small">per person</span></h3>${Object.keys(bank).sort((a, b) => { return bank[b] - bank[a]; }).map(k => {
      const parts = k.split('|');
      const pp = person(parts[1]);
      const over = bank[k] > 500000;return `<div class="list-item"><div class="grow"><div class="li-title">${esc(parts[0])}${(over ? ' <span class="badge warn">ABOVE ₹5 L</span>' : '')}</div><div class="li-sub">${esc(pp ? pp.name : '—')}</div></div><div class="li-right"><b>${C.fmtShort(bank[k])}</b></div></div>`;
    }).join('')}<p class="hint">DICGC deposit insurance covers up to ₹5 lakh per depositor per bank (principal + interest). Amounts above that in one bank are flagged.</p></div>`;
    x += `<div class="card span2"><h3>All FDs by maturity</h3>${live.sort((a, b) => { return a.m.fd.maturityDate - b.m.fd.maturityDate; }).map(r => { return `<div class="list-item" data-id="${esc(r.id)}"><div class="grow"><div class="li-title">${esc(r.name)}${(r.h.fdNo ? ` · ${esc(r.h.fdNo)}` : '')}</div><div class="li-sub">${esc(r.member)} · ${(+r.h.rate || 0)}% · ${(r.m.fd.matured ? '<span class="badge warn fd-unred">MATURED</span> not redeemed' : r.m.fd.daysLeft + ' days left')}</div></div><div class="li-right"><b>${C.fmtINR(r.h.maturityAmount || r.m.fd.maturity, 0)}</b><span class="muted">${C.fmtDate(r.m.fd.maturityDate)}</span></div></div>`; }).join('')}<div class="row mt"><button class="btn ghost sm" data-act="remset">⏰ Reminder settings</button><button class="btn ghost sm" id="anIcs">📅 Export to calendar</button></div></div>`;
    after.push(() => { const b = $('#anIcs', el); if (b) b.onclick = () => { exportFdIcs(upc.map(r => { return r.h; })); }; });
  } else if (anSec === 'income') {
    const dv = divIncome();
    const ids = scopeIds();
    const div12 = dv ? dv.items.filter(i => { return !ids || ids.indexOf(i.memberId) >= 0; }).reduce((s, i) => { return s + i.amount; }, 0) : NaN;
    const fdRows = t.rows.filter(r => { return r.type === 'fd' && r.m.fd && !r.m.fd.matured; });
    const fdInt = fdRows.reduce((s, r) => {
      const P0 = +r.h.principal || 0;
      const nowV = r.value;
      const yrs = Math.min(1, r.m.fd.daysLeft / 365);
      return s + Math.max(0, C.fdValue(r.h, new Date(Date.now() + yrs * 365 * DAYMS)).current - nowV);
    }, 0);
    x += `<div class="kpis"><div class="kpi k4 tap" data-kpi="dividends"><small>Dividends · last 12 m</small><b>${(isFinite(div12) ? C.fmtShort(div12) : '—')}</b><span>${(dv ? 'NSE ex-dates' : 'loading calendar…')}</span></div><div class="kpi k2"><small>FD interest · next 12 m</small><b>${C.fmtShort(fdInt)}</b><span>accrual estimate</span></div></div>`;
    x += '<p class="hint">Dividend = current quantity × dividend per share for NSE ex-dates in the last 12 months. FD interest = estimated accrual on active FDs over the next 12 months (or until maturity). Interest is taxable at your slab; TDS applies above ₹40,000 a year per bank (₹50,000 for seniors).</p>';
    if (!dv) ensureEvents().then(() => { if (tab === 'analysis') render(true); });
    after.push(() => { $$('[data-kpi="dividends"]', el).forEach(n => { n.onclick = openDividends; }); });
  } else if (anSec === 'tax') {
    const now2 = Date.now();
    const lt = { g: 0, l: 0, n: 0 };
    const st = { g: 0, l: 0, n: 0 };
    let nodate = 0;
    const rowsT = [];
    t.rows.filter(r => { return (r.type === 'stock' || r.type === 'mf') && r.h.position !== 'short'; }).forEach(r => {
      const bd = C.parseDate(r.h.buyDate);if (!bd) { nodate++; return; }
      const days = (now2 - bd) / DAYMS;
      const isLt = days > 365;
      const b = isLt ? lt : st;
      if (r.pnl >= 0) b.g += r.pnl; else b.l += r.pnl;b.n++;
      rowsT.push({ r: r, days: days, lt: isLt });
    });
    x += `<div class="kpis"><div class="kpi k2"><small>Long-term (&gt; 1 yr)</small><b>${moneyS(lt.g + lt.l)}</b><span>${lt.n} holdings · tax 12.5% above ₹1.25 L</span></div><div class="kpi k3"><small>Short-term (≤ 1 yr)</small><b>${moneyS(st.g + st.l)}</b><span>${st.n} holdings · tax 20%</span></div></div>`;
    // 4.21: per family member - unrealised gains split long / short with an estimated tax if sold today
    const perP = {};
    rowsT.forEach(o => {
      const m0 = member(o.r.memberId);
      const pid = (m0 && m0.personId) || '_';
      let e = perP[pid]; if (!e) { const p0 = person(pid); e = perP[pid] = { name: p0 ? p0.name : 'Unassigned', ltg: 0, ltl: 0, stg: 0, stl: 0, ltn: 0, stn: 0 }; }
      if (o.lt) { e.ltn++; if (o.r.pnl >= 0) e.ltg += o.r.pnl; else e.ltl += o.r.pnl; }
      else { e.stn++; if (o.r.pnl >= 0) e.stg += o.r.pnl; else e.stl += o.r.pnl; }
    });
    const perL = Object.keys(perP).map(k => { return perP[k]; }).sort((a, b) => { return (b.ltg + b.ltl + b.stg + b.stl) - (a.ltg + a.ltl + a.stg + a.stl); });
    if (perL.length) {
      x += `<div class="card span2"><h3>Capital gains by family member <span class="muted small">unrealised, if sold today</span></h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Person</th><th class="num">Long-term P&amp;L</th><th class="num">Short-term P&amp;L</th><th class="num">Est. tax if sold</th></tr></thead><tbody>${perL.map(e => {
        const ltNet = e.ltg + e.ltl, stNet = e.stg + e.stl;
        const tax = Math.max(0, ltNet - 125000) * 0.125 + Math.max(0, stNet) * 0.20;
        return `<tr><td><b>${esc(e.name)}</b> <small class="muted">${e.ltn + e.stn} holdings</small></td><td class="num ${cls(ltNet)}">${moneyS(ltNet)}<small>${e.ltn} LT</small></td><td class="num ${cls(stNet)}">${moneyS(stNet)}<small>${e.stn} ST</small></td><td class="num">${(tax > 0 ? '≈ ' + C.fmtINR(tax, 0) : '—')}</td></tr>`;
      }).join('')}</tbody></table></div><p class="hint">Est. tax = 12.5% of long-term gains above ₹1.25 L + 20% of short-term gains, per person. Losses are netted within their own kind only; actual set-off rules differ. Not tax advice.</p></div>`;
    }
    const soon = rowsT.filter(x2 => { return !x2.lt && x2.r.pnl > 0 && x2.days > 300; }).sort((a, b) => { return b.days - a.days; });
    x += `<div class="card"><h3>Turning long-term soon <span class="muted small">in profit, within 65 days</span></h3>${(soon.length ? soon.map(o => { return `<div class="list-item" data-id="${esc(o.r.id)}"><div class="grow"><div class="li-title">${esc(o.r.name)}</div><div class="li-sub">${esc(o.r.member)} · long-term in ${Math.ceil(366 - o.days)} days</div></div><div class="li-right"><b class="gain">${moneyS(o.r.pnl)}</b></div></div>`; }).join('') : '<div class="muted small">None.</div>')}</div>`;
    const lossH = rowsT.filter(o => { return o.r.pnl < 0; }).sort((a, b) => { return a.r.pnl - b.r.pnl; }).slice(0, 10);
    x += `<div class="card"><h3>Unrealised losses <span class="muted small">could offset gains</span></h3>${(lossH.length ? lossH.map(o => { return `<div class="list-item" data-id="${esc(o.r.id)}"><div class="grow"><div class="li-title">${esc(o.r.name)}</div><div class="li-sub">${esc(o.r.member)} · ${(o.lt ? 'long-term' : 'short-term')}</div></div><div class="li-right"><b class="loss">${moneyS(o.r.pnl)}</b></div></div>`; }).join('') : '<div class="muted small">None.</div>')}</div>`;
    x += `<p class="hint">Estimate on unrealised gains of listed equity / equity funds using buy dates (rates for transfers from 23 Jul 2024). ${(nodate ? nodate + ' holding(s) without a buy date are not included. ' : '')}Not tax advice; debt funds and FDs are taxed at your slab.</p>`;
  }
  el.innerHTML = x;
  $$('[data-an]', el).forEach(b => { b.onclick = () => { anSec = b.getAttribute('data-an'); render(); }; });
  $$('[data-sym]', el).forEach(n => { n.onclick = () => { openStockBySym(n.getAttribute('data-sym')); }; });
  $$('[data-id]', el).forEach(n => { n.onclick = () => { openHolding(n.getAttribute('data-id')); }; });
  $$('[data-act="remset"]', el).forEach(n => { n.onclick = openReminderSettings; });
  after.forEach(f => { f(); });
}
function setSectorFlow(agg) {
  const list = agg.slice().sort((a, b) => {
    const x = sectorOf(a.ys, a.symbol);
    const y = sectorOf(b.ys, b.symbol);
    return (x && !x.guess ? 1 : 0) - (y && !y.guess ? 1 : 0) || b.value - a.value;
  });
  picker('Which stock?', list.map(a => { const s = sectorOf(a.ys, a.symbol); return { label: a.label || a.symbol, sub: s ? s.sector + (s.industry && s.industry !== s.sector ? ` · ${s.industry}` : '') + (s.manual ? ' (set by you)' : (s.guess ? ' (guessed from name)' : '')) : 'Unclassified', value: a.symbol }; }), sym => { setSectorFor(sym); });
}
function setSectorFor(sym, onDone) {
  const key = C.cleanSymbol(sym).toUpperCase();
  const known = {}; (window.Sectors ? Sectors.LIST : []).forEach(s => { known[s] = 1; });
  Object.keys(CACHE.sectors || {}).forEach(k => { const s = CACHE.sectors[k].sector; if (s) known[s] = 1; });
  picker(`Sector for ${key}`, Object.keys(known).sort().map(s => { return { label: s, value: s }; }).concat([{ label: '↺ Automatic (built-in list)', value: '__clear' }]), sec => {
    S.sectorOverride = S.sectorOverride || {};
    if (sec === '__clear') { delete S.sectorOverride[key]; save(); toast(key + ': automatic sector'); if (onDone) onDone(); render(true); return; }
    const inds = {};
    stockSymbols().forEach(ys => { const s = sectorOf(ys, ys.replace(/\.(NS|BO)$/, '')); if (s && s.sector === sec && s.industry) inds[s.industry] = 1; });
    const opts = Object.keys(inds).sort().map(n => { return { label: n, value: n }; });
    const fin = ind => { S.sectorOverride[key] = { sector: sec, industry: ind || sec }; save(); toast(key + ': ' + sec + (ind && ind !== sec ? ` · ${ind}` : '')); if (onDone) onDone(); render(true); };
    if (!opts.length) return fin(sec);
    picker(`Industry for ${key}`, opts.concat([{ label: `Same as sector (${sec})`, value: '' }]), fin);
  });
}
