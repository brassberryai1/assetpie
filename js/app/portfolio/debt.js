/* MarketPulse Pro · Sovereign Gold Bonds and bonds screens and form (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
function setDebtStatus(id, st) {
  const h = S.holdings.filter(x => { return x.id === id && C.isDebt(x); })[0]; if (!h) return;
  const nm = h.name || h.series || h.symbol || DEBT[h.subtype].one;
  doChange((st ? 'Redeem ' : 'Reopen ') + nm, () => {
    if (st) { h.debtStatus = 'redeemed'; const md = C.isSgb(h) ? C.sgbMaturityDate(h) : C.parseDate(h.maturityDate); h.closedDate = h.closedDate || (md && md <= new Date() ? isoDay(md) : C.isoDate(new Date())); }
    else { delete h.debtStatus; delete h.closedDate; }
  }, st ? nm + ' marked redeemed · out of net worth' : nm + ' is active again');
}
// 6.75: a redemption records what actually came back, so its gain or loss is kept as realised P&L instead of vanishing
function openDebtRedeem(id) {
  const h = S.holdings.filter(x => { return x.id === id && C.isDebt(x); })[0]; if (!h) return;
  const r = C.holdingRow(h, { members: S.members, quotes: CACHE.quotes, navs: CACHE.navs });
  const cost = C.debtCost(h);
  const nm = h.name || h.series || h.symbol || DEBT[h.subtype].one;
  const sug = Math.round(isFinite(r.value) && r.value > 0 ? r.value : cost) || '';
  const md = C.isSgb(h) ? C.sgbMaturityDate(h) : C.parseDate(h.maturityDate);
  openSheet('Redeem ' + nm, body => {
    body.innerHTML = `<div class="card"><div class="stats"><div><small>Cost</small><b>${(cost ? C.fmtINR(cost, 0) : '—')}</b></div><div><small>Value today</small><b>${(isFinite(r.value) ? C.fmtINR(r.value, 0) : '—')}</b></div></div><div class="grid2">${fld('Redeemed on', inp('d_date', md && md <= new Date() ? isoDay(md) : isoDay(new Date()), 'date'))}${fld('Amount received (₹)', inp('d_amt', sug, 'number', 'step="any" min="0" inputmode="decimal"'))}</div><p class="hint" id="d_prev" aria-live="polite"></p><button type="button" class="btn block" id="d_go">Redeem</button><p class="hint">Use the amount actually credited. It leaves net worth and the gain or loss is kept as realised profit.</p></div>`;
    const prev = () => {
      const a = +$('#d_amt', body).value;
      const o = $('#d_prev', body);
      if (!(a > 0)) { o.textContent = ''; return; }
      o.innerHTML = cost > 0 ? `Realised <b class="${cls(a - cost)}">${sgn(a - cost, v => { return C.fmtINR(v, 0); })}</b>` : '<span class="warn-t">Cost is not known, so the realised figure will be left blank.</span>';
    };
    $('#d_amt', body).oninput = prev; prev();
    $('#d_go', body).onclick = () => {
      const d = $('#d_date', body).value;
      const a = +$('#d_amt', body).value;
      if (!d || !(a > 0)) return toast('Enter the date and the amount received');
      closeTop();
      doChange('Redeem ' + nm, () => { C.debtRedeem(S.holdings.filter(x => { return x.id === id; })[0], d, a); }, nm + ' redeemed · realised kept');
    };
  }, '', { size: 'form' });
}
function debtPriceTag(r) {
  const s = r.m.priceSource;
  if (r.m.legacy) return ' <span class="badge" title="Entered as a total value">YOUR VALUE</span>';
  if (s === 'face') return ' <span class="badge" title="No market price: valued at face value">FACE VALUE</span>';
  if (s === 'cost') return ` <span class="badge warn" title="No price loaded: valued at ${(r.cls === 'sgb' ? 'issue / buy' : 'purchase')} price">AT COST</span>`;
  if (s === 'live' || s === 'stale') return ` ${srcTag(CACHE.quotes[C.yahooSymbol(r.h.symbol, r.h.exchange)])}${priceTag(s)}`;
  return priceTag(s);
}
function renderDebt(el, kind) {
  const D = DEBT[kind];
  const sg = kind === 'sgb';
  const t = C.summarize(S, ctx(), Object.assign(scopeOpts(), { includeClosed: true }));
  const all0 = t.rows.filter(r => { return r.cls === kind; });
  const closed = all0.filter(r => { return C.debtRedeemed(r.h); });
  const all = all0.filter(r => { return !C.debtRedeemed(r.h); });
  const matured = all.filter(r => { return r.m.matured; });
  let inv = 0;
  let val = 0;
  let inc = 0;
  let perYear = 0;
  let units = 0;
  let nextR = null;
  all.forEach(r => {
    inv += r.invested; val += r.value; units += +r.h.qty || 0;
    const i = sg ? r.m.sgb : r.m.bond;
    if (i) { inc += sg ? i.paid : i.accrued; perYear += i.perYear || 0; if (i.next && (!nextR || i.next < (sg ? nextR.m.sgb : nextR.m.bond).next)) nextR = r; }
  });
  const ni = nextR ? (sg ? nextR.m.sgb : nextR.m.bond) : null;
  let x = '<div class="dgrid">';
  x += `<div class="kpis span2 asset-kpis"><div class="kpi k1"><small>${D.many} in net worth</small><b>${all.length}</b><span>${(matured.length ? matured.length + ' matured – not redeemed' : (sg ? C.fmtNum(units, 3) + ' g of gold' : esc(scopeName())))}</span></div><div class="kpi k2"><small>Invested</small><b>${C.fmtShort(inv)}</b><span>${(sg ? 'issue / buy price' : 'purchase price')}</span></div><div class="kpi k3"><small>Value today</small><b>${C.fmtShort(val)}</b><span class="${cls(val - inv)}">${sgn(val - inv, C.fmtShort)} ${C.fmtPct(inv ? (val - inv) / inv * 100 : 0)}</span></div><div class="kpi k4"><small>${(sg ? 'Interest received so far' : 'Accrued coupon')}</small><b>${C.fmtShort(inc)}</b><span>${C.fmtShort(perYear)} a year${(ni ? ` · next ${C.fmtDate(ni.next)}` : '')}</span></div></div>`;
  x += `<div class="card span2"><div class="row between wrap gap"><h3 style="margin:0">${esc(D.long)} <span class="muted small">${(sg ? '2.5% a year on the issue price, paid half-yearly · matures 8 years after issue' : 'coupon, accrued interest and maturity')}</span></h3><div class="row gap"><button class="btn sm" data-act="adddebt">+ Add ${D.one}</button></div></div>`;
  if (!all0.length) x += `<div class="empty"><div class="em">${D.icon}</div>No ${D.many} yet. ${(sg ? 'Add a Sovereign Gold Bond with its series, grams, issue price and issue date: interest earned, the next payout and today’s value (live NSE price when the SGB symbol is known, e.g. SGBFEB32IV) are worked out.' : 'Add a bond, NCD, G-sec or T-bill with face value, quantity, coupon and maturity date: accrued coupon, next coupon and value (live price for listed bonds, else your price, else face value) are worked out.')} SGBs and bonds in an imported demat statement are recognised automatically.</div>`;
  const list = matured.concat(all.filter(r => { return !r.m.matured; }).sort((a, b) => { return b.value - a.value; }));
  function card(r) {
    const h = r.h;
    const i = (sg ? r.m.sgb : r.m.bond) || {};
    const red = C.debtRedeemed(h);
    const md = i.maturityDate;
    const start = sg ? i.issueDate : C.parseDate(h.issueDate);
    const prog = start && md && md > start ? Math.max(0, Math.min(100, (Date.now() - start) / (md - start) * 100)) : 0;
    const kv = sg ? [['Grams', r.m.legacy ? '—' : C.fmtNum(h.qty, 4)], ['Issue price / g', +h.issuePrice > 0 ? C.fmtINR(+h.issuePrice) : '—'], ['Price / g', r.m.legacy ? '—' : (isFinite(r.m.price) ? C.fmtINR(r.m.price) : '—')], ['Value today', C.fmtINR(r.value, 0)], ['Gain', `<span class="${cls(r.pnl)}">${sgn(r.pnl, v => { return C.fmtINR(v, 0); })}</span>`], ['Interest so far', `<span class="gain">${C.fmtINR(i.paid || 0, 0)}</span>${(i.paidCount ? `<small>${i.paidCount} payouts</small>` : '')}`]]
      : [['Quantity', r.m.legacy ? '—' : C.fmtNum(h.qty, 4)], ['Face value', +h.faceValue > 0 ? C.fmtINR(+h.faceValue) : '—'], ['Price', r.m.legacy ? '—' : (isFinite(r.m.price) ? C.fmtINR(r.m.price) : '—')], ['Value today', C.fmtINR(r.value, 0)], ['Gain', `<span class="${cls(r.pnl)}">${sgn(r.pnl, v => { return C.fmtINR(v, 0); })}</span>`], ['Accrued coupon', `<span class="gain">${C.fmtINR(i.accrued || 0, 0)}</span>`]];
    const miss = [];
    if (sg) { if (!h.issueDate) miss.push('issue date'); if (!(+h.issuePrice > 0)) miss.push('issue price'); }
    else { if (!h.maturityDate) miss.push('maturity date'); if (!(+h.coupon > 0) && h.couponFreq !== 'none') miss.push('coupon %'); if (!(+h.faceValue > 0)) miss.push('face value'); }
    if (r.m.legacy) miss.unshift(sg ? 'grams' : 'quantity');
    return `<div class="fd-card${(r.m.matured ? ' matured' : '')}${(red ? ' closed' : '')}" data-id="${esc(r.id)}"><div class="row between"><div><b>${esc(r.name)}</b>${debtPriceTag(r)}${(red ? ' <span class="badge">REDEEMED</span>' : (r.m.matured ? ' <span class="badge warn fd-unred">MATURED</span> <small class="muted">not redeemed</small>' : ''))}<div class="li-sub">${esc(r.member)}${(h.symbol ? ` · ${esc(C.cleanSymbol(h.symbol))}` : '')}${(h.isin ? ` · ${esc(h.isin)}` : '')}</div></div><div class="fd-rate">${(sg ? (i.rate || 0).toFixed(2) + '%' : (+h.coupon > 0 ? (+h.coupon).toFixed(2) + '%' : '—'))}<small>${(sg ? 'half-yearly' : esc(C.couponText(h.couponFreq)))}</small></div></div><div class="fd-kv">${kv.map(k => { return `<div><small>${k[0]}</small><b>${k[1]}</b></div>`; }).join('')}</div>${(i.next ? `<div class="small mt">Next ${(sg ? 'interest' : 'coupon')}: <b>${C.fmtINR(i.nextAmount, 0)}</b> on ${C.fmtDate(i.next)}${(sg && h.datesEstimated ? ' <span class="muted">(dates estimated from the series name – edit for exact)</span>' : '')}</div>` : '')}${(md ? `<div class="fd-prog"><i style="width:${prog.toFixed(1)}%"></i></div><div class="row between small muted"><span>${(start ? C.fmtDate(start) : '—')}</span><span>${(r.m.matured ? 'matured' : Math.max(0, Math.ceil((md - Date.now()) / 86400000)) + ' days left')}</span><span>${C.fmtDate(md)}</span></div>` : '')}${(miss.length ? `<div class="warn-t small mt">Add ${esc(miss.join(', '))} to calculate.</div>` : '')}${(red ? `<div class="row wrap gap mt fd-acts"><span class="small muted grow">Redeemed${(h.closedDate ? ` on ${C.fmtDate(h.closedDate)}` : '')} · not in net worth</span><button type="button" class="btn sm ghost" data-dbact="reopen" data-did="${esc(r.id)}">Mark active</button></div>` : (r.m.matured ? `<div class="fd-ask mt"><b>Matured on ${C.fmtDate(md)}</b><div class="small muted">Still counted in net worth${(sg ? ' at the last price' : ' at face value')} until you mark it redeemed. It is never closed automatically.</div><div class="row wrap gap mt"><button type="button" class="btn sm" data-dbact="redeem" data-did="${esc(r.id)}">Mark redeemed</button></div></div>` : ''))}</div>`;
  }
  if (list.length) x += `<div class="fd-grid mt">${list.map(card).join('')}</div>`;
  if (matured.length) x += `<p class="hint mt">${matured.length} matured ${(matured.length === 1 ? D.one + ' is' : D.many + ' are')} still counted in net worth until you tap <i>Mark redeemed</i>.</p>`;
  if (closed.length) {
    x += ` <button class="btn ghost sm mt" data-act="debtclosed">${(debtShowRedeemed[kind] ? 'Hide' : 'Show')} redeemed (${closed.length})</button>`;
    if (debtShowRedeemed[kind]) x += `<div class="section-title" style="margin:14px 0 6px">Redeemed <span class="muted small">${closed.length} · not counted in net worth</span></div><div class="fd-grid">${closed.map(card).join('')}</div>`;
  }
  x += '</div>';
  if (all.length > 1) {
    const byY = {}; all.forEach(r => {
    const i = sg ? r.m.sgb : r.m.bond;
    const md = i && i.maturityDate;
    if (md) { const y = md.getUTCFullYear(); byY[y] = (byY[y] || 0) + r.value; }
  });
    if (Object.keys(byY).length) x += `<div class="card"><h3>Maturity ladder <span class="muted small">value by year of maturity</span></h3>${barsHtml(Object.keys(byY).sort().map(y => { return { label: y, value: byY[y], color: 'var(--accent)' }; }))}</div>`;
  }
  x += `</div><p class="hint">${(sg ? 'Value = grams × live NSE / BSE price of the SGB (when its symbol is known and a price loads), else your price per gram, else the issue / buy price. Interest = grams × issue price × 2.5% ÷ 2 every six months from the issue date (only payouts after your buy date count). The redemption value at maturity is set by RBI from the gold price.' : 'Value = quantity × live price for an exchange-listed bond (when a price loads), else your price, else face value; a matured bond counts at face value until marked redeemed. Accrued coupon = coupon since the last coupon date, with coupon dates counted back from the maturity date.')} Today’s change follows the same checks as stocks (only a fresh exchange price with a real previous close).</p>`;
  el.innerHTML = x;
  $$('[data-id]', el).forEach(n => { n.onclick = () => { openHolding(n.getAttribute('data-id')); }; });
  $$('[data-act="adddebt"]', el).forEach(n => { n.onclick = () => { openDebtForm(kind, null); }; });
  $$('[data-act="debtclosed"]', el).forEach(n => { n.onclick = () => { debtShowRedeemed[kind] = !debtShowRedeemed[kind]; render(true); }; });
  $$('[data-dbact]', el).forEach(b => { b.onclick = e => { e.stopPropagation(); e.preventDefault(); if (b.getAttribute('data-dbact') === 'redeem') openDebtRedeem(b.getAttribute('data-did')); else setDebtStatus(b.getAttribute('data-did'), ''); }; });
}
function debtNum(v) { return v === '' || v === undefined || v === null ? '' : +v; }
function openDebtForm(kind, h0, fopts) {
  fopts = fopts || {};
  const sg = kind === 'sgb';
  const D = DEBT[kind];
  const isNew = !h0 || !!fopts.isNew;
  const h = h0 ? JSON.parse(JSON.stringify(h0)) : { id: C.uid(), type: 'other', subtype: kind, memberId: defaultFolderId(), source: 'Manual' };
  if (sg && (h.rate === undefined || h.rate === '')) h.rate = C.SGB_RATE;
  if (!sg && isNew && !h.couponFreq) h.couponFreq = 'yearly';
  const legacy = !isNew && !(+h.qty > 0) && (+h.invested > 0 || h.currentValue !== undefined && h.currentValue !== '');
  openSheet(fopts.title || ((isNew ? 'Add ' : 'Edit ') + (sg ? 'Sovereign Gold Bond' : 'bond')), body => {
    let x = fld('Folder (person · account)', `<select id="f_member">${memberOptions(h.memberId)}</select>`);
    if (sg) {
      x += fld('Series', inp('f_name', h.name || h.series, 'text', 'placeholder="e.g. SGB 2023-24 Series IV"'));
      x += `<div class="grid2">${fld('NSE / BSE symbol (optional)', inp('f_symbol', h.symbol, 'text', 'autocapitalize="characters" placeholder="e.g. SGBFEB32IV"'))}${fld('Exchange', `<select id="f_exch"><option${(h.exchange !== 'BSE' ? ' selected' : '')}>NSE</option><option${(h.exchange === 'BSE' ? ' selected' : '')}>BSE</option></select>`)}</div>`;
      x += `<div class="grid2">${fld('Units (grams)', inp('f_qty', h.qty, 'number', 'inputmode="decimal" step="any"'))}${fld('Issue price per gram (₹)', inp('f_ip', h.issuePrice, 'number', 'inputmode="decimal" step="any"'))}</div>`;
      x += `<div class="grid2">${fld('Issue date', inp('f_issue', h.issueDate, 'date'))}${fld('Maturity date (issue + 8 years)', inp('f_mat', h.maturityDate, 'date'))}</div>`;
      x += `<div class="grid2">${fld('Interest (% a year)', inp('f_rate', h.rate, 'number', 'inputmode="decimal" step="any"'))}${fld('Bought on (if later, on the exchange)', inp('f_buy', h.buyDate, 'date'))}</div>`;
      x += `<div class="grid2">${fld('Buy price per gram (₹, if not the issue price)', inp('f_avg', +h.avgPrice > 0 && +h.avgPrice !== +h.issuePrice ? h.avgPrice : '', 'number', 'inputmode="decimal" step="any" placeholder="= issue price"'))}${fld('Your price per gram (₹, when no live price)', inp('f_mp', h.manualPrice, 'number', 'inputmode="decimal" step="any" placeholder="optional"'))}</div>`;
    } else {
      x += fld('Bond / NCD name', inp('f_name', h.name, 'text', 'placeholder="e.g. 8.30% REC Tax-free Bonds 2027, 7.26% GOI 2033"'));
      x += `<div class="grid2">${fld('ISIN (optional)', inp('f_isin', h.isin, 'text', 'autocapitalize="characters" placeholder="e.g. INE020B07HN8"'))}${fld('NSE / BSE symbol (optional)', inp('f_symbol', h.symbol, 'text', 'autocapitalize="characters" placeholder="listed bonds only"'))}</div>`;
      x += `<div class="grid2">${fld('Exchange', `<select id="f_exch"><option${(h.exchange !== 'BSE' ? ' selected' : '')}>NSE</option><option${(h.exchange === 'BSE' ? ' selected' : '')}>BSE</option></select>`)}${fld('Face value per unit (₹)', inp('f_face', h.faceValue, 'number', 'inputmode="decimal" step="any" placeholder="e.g. 1000"'))}</div>`;
      x += `<div class="grid2">${fld('Quantity (units)', inp('f_qty', h.qty, 'number', 'inputmode="decimal" step="any"'))}${fld('Purchase price per unit (₹)', inp('f_avg', h.avgPrice, 'number', 'inputmode="decimal" step="any" placeholder="= face value"'))}</div>`;
      x += `<div class="grid2">${fld('Coupon (% a year)', inp('f_cpn', h.coupon, 'number', 'inputmode="decimal" step="any"'))}${fld('Coupon paid', `<select id="f_freq">${[['yearly', 'Yearly'], ['half-yearly', 'Half-yearly'], ['quarterly', 'Quarterly'], ['monthly', 'Monthly'], ['none', 'Cumulative / zero coupon']].map(o => { return `<option value="${o[0]}"${((h.couponFreq || 'yearly') === o[0] ? ' selected' : '')}>${o[1]}</option>`; }).join('')}</select>`)}</div>`;
      x += `<div class="grid2">${fld('Maturity date', inp('f_mat', h.maturityDate, 'date'))}${fld('Allotment / buy date (optional)', inp('f_issue', h.issueDate || h.buyDate, 'date'))}</div>`;
      x += fld('Your price per unit (₹, when no live price)', inp('f_mp', h.manualPrice, 'number', 'inputmode="decimal" step="any" placeholder="optional · else face value"'));
    }
    x += `<details class="card soft"${(legacy ? ' open' : '')}><summary><b>Only totals (no ${(sg ? 'grams' : 'quantity')})</b></summary><div class="hint">Used only when ${(sg ? 'grams are' : 'quantity is')} blank, as before 2.14.6.</div><div class="grid2">${fld('Invested (₹)', inp('f_inv', legacy ? h.invested : '', 'number', 'inputmode="decimal" step="any"'))}${fld('Current value (₹)', inp('f_cur', legacy ? h.currentValue : '', 'number', 'inputmode="decimal" step="any"'))}</div></details>`;
    if (!isNew) x += `<div class="grid2">${fld('Status', `<select id="f_dst"><option value=""${(C.debtRedeemed(h) ? '' : ' selected')}>Active (matured ones stay active until redeemed)</option><option value="redeemed"${(C.debtRedeemed(h) ? ' selected' : '')}>Redeemed (paid out)</option></select>`)}${fld('Redeemed on', inp('f_cdate', h.closedDate || '', 'date'))}</div>`;
    x += fld('Notes', inp('f_notes', h.notes));
    x += '<div class="preview-box" id="f_prev"></div><br>';
    x += `<button class="btn block" id="f_save">${(isNew ? 'Add' : 'Save changes')}</button>`;
    if (!isNew && h.debtFrom) x += `<br><button class="btn ghost block" id="f_back" type="button">Move back to ${(h.debtFrom.type === 'stock' ? 'stocks' : `Other › ${esc(C.CLASS_LABEL[h.debtFrom.subtype] || 'Other')}`)}</button>`;
    if (!isNew) x += '<br><br><button class="btn danger block" id="f_del">Delete</button>';
    body.innerHTML = x;
    const g = id => { const e = $(`#${id}`, body); return e ? e.value.trim() : ''; };
    let matAuto = sg && !h.maturityDate;
    function read(o) {
      o.memberId = g('f_member') || o.memberId; o.name = g('f_name'); o.symbol = C.cleanSymbol(g('f_symbol')); o.exchange = g('f_exch') || 'NSE';
      o.qty = debtNum(g('f_qty')); o.manualPrice = debtNum(g('f_mp')); o.notes = g('f_notes');
      if (sg) {
        o.series = o.name; o.issuePrice = debtNum(g('f_ip')); o.issueDate = g('f_issue'); o.maturityDate = g('f_mat'); o.rate = g('f_rate') === '' ? C.SGB_RATE : +g('f_rate'); o.buyDate = g('f_buy');
        o.avgPrice = debtNum(g('f_avg')) || o.issuePrice;
      } else {
        o.isin = g('f_isin').toUpperCase(); o.faceValue = debtNum(g('f_face')); o.avgPrice = debtNum(g('f_avg')) || o.faceValue; o.coupon = debtNum(g('f_cpn')); o.couponFreq = g('f_freq') || 'yearly'; o.maturityDate = g('f_mat'); o.issueDate = g('f_issue');
      }
      if (!(+o.qty > 0)) { o.invested = +g('f_inv') || 0; o.currentValue = g('f_cur') === '' ? '' : +g('f_cur'); }
      return o;
    }
    function preview() {
      const p = $('#f_prev', body);if (!p) return;
      const o = read(JSON.parse(JSON.stringify(h)));
      const r = C.holdingRow(o, { quotes: CACHE.quotes, members: S.members });
      const i = (sg ? r.m.sgb : r.m.bond) || {};
      if (!(+o.qty > 0) && !(+o.invested > 0)) { p.innerHTML = `Enter ${(sg ? 'grams and the issue price' : 'quantity and face value')} to see the value${(sg ? ', interest and next payout.' : ', accrued coupon and maturity.')}`; return; }
      p.innerHTML = `<div class="fd-kv calc"><div><small>Invested</small><b>${C.fmtINR(r.invested, 0)}</b></div><div><small>Value today</small><b>${C.fmtINR(r.value, 0)}</b><small>${esc({ live: 'live price', stale: 'last known price', manual: 'your price', file: 'statement price', face: 'face value', cost: 'at cost' }[r.m.priceSource] || '')}</small></div>${(sg ? `<div><small>Interest so far</small><b class="gain">${C.fmtINR(i.paid || 0, 0)}</b></div><div><small>Per payout</small><b>${C.fmtINR(i.perPayout || 0, 0)}</b></div><div><small>Next payout</small><b>${(i.next ? C.fmtDate(i.next) : '—')}</b></div><div><small>Matures</small><b>${(i.maturityDate ? C.fmtDate(i.maturityDate) : '—')}</b></div>` : `<div><small>Accrued coupon</small><b class="gain">${C.fmtINR(i.accrued || 0, 0)}</b></div><div><small>Coupon a year</small><b>${C.fmtINR(i.perYear || 0, 0)}</b></div><div><small>Next coupon</small><b>${(i.next ? C.fmtDate(i.next) : '—')}</b></div><div><small>At maturity</small><b>${(i.redemption ? C.fmtINR(i.redemption, 0) : '—')}</b></div>`)}</div>${(o.symbol ? `<small class="muted">Price symbol ${esc(C.yahooSymbol(o.symbol, o.exchange))}${(S.settings.liveExchange ? ' · NSE / BSE first' : '')}</small>` : '')}`;
    }
    $$('input,select', body).forEach(e => { e.addEventListener('input', preview); e.addEventListener('change', preview); });
    if (sg) {
      $('#f_issue', body).addEventListener('change', () => { const d = C.parseDate(g('f_issue')); if (d && (matAuto || !g('f_mat'))) { $('#f_mat', body).value = C.isoDate(C.addMonths(d, 96)); matAuto = true; preview(); } });
      $('#f_mat', body).addEventListener('input', () => { matAuto = false; });
      $('#f_symbol', body).addEventListener('change', () => { const si = C.sgbSeriesInfo(g('f_symbol')); if (si && !g('f_issue') && !g('f_mat')) { $('#f_issue', body).value = si.issueDate; $('#f_mat', body).value = si.maturityDate; matAuto = true; toast('Dates estimated from the series name: check them against your SGB statement'); preview(); } });
    }
    preview();
    $('#f_save', body).onclick = () => {
      const o = read(h);
      if (!(+o.qty > 0) && !(+o.invested > 0)) return toast(sg ? 'Enter the grams (or a total invested)' : 'Enter the quantity (or a total invested)');
      if (sg && +o.qty > 0 && !(+o.issuePrice > 0) && !(+o.avgPrice > 0)) return toast('Enter the issue price per gram');
      if (!sg && +o.qty > 0 && !(+o.faceValue > 0) && !(+o.avgPrice > 0) && !(+o.manualPrice > 0)) return toast('Enter the face value or the purchase price');
      if (!o.name) o.name = o.symbol || (sg ? 'Sovereign Gold Bond' : 'Bond');
      if (o.issueDate && o.maturityDate && C.parseDate(o.maturityDate) <= C.parseDate(o.issueDate)) return toast('The maturity date must be after the issue date');
      if (sg && (o.issueDate !== (h0 || {}).issueDate || o.maturityDate !== (h0 || {}).maturityDate)) delete o.datesEstimated;
      ['symbol', 'isin', 'buyDate', 'issueDate', 'maturityDate', 'notes'].forEach(k => { if (o[k] === '') delete o[k]; });
      if ($('#f_dst', body)) { if (g('f_dst') === 'redeemed') { o.debtStatus = 'redeemed'; o.closedDate = g('f_cdate') || o.closedDate || C.isoDate(new Date()); } else { delete o.debtStatus; delete o.closedDate; } }
      if (+o.qty > 0) { const r = C.holdingRow(o, { quotes: CACHE.quotes, members: S.members }); o.invested = Math.round(r.invested * 100) / 100; o.currentValue = Math.round(r.value * 100) / 100; } // totals for older app versions
      o.type = 'other'; o.subtype = kind;
      const ix = S.holdings.findIndex(y => { return y.id === o.id; });
      if (ix >= 0) S.holdings[ix] = o; else S.holdings.push(o);
      save();
      while (sheetStack.length) closeTop();
      toast(isNew ? D.one.charAt(0).toUpperCase() + D.one.slice(1) + ' added' : 'Saved');
      if (tab !== D.tab) setTab(D.tab); else render(true);
      if (o.symbol) refreshAll();
    };
    if ($('#f_back', body)) $('#f_back', body).onclick = () => { const o = S.holdings.filter(y => { return y.id === h.id; })[0]; if (o && C.undoDebt(o)) { save(); while (sheetStack.length) closeTop(); toast('Moved back'); render(true); } };
    if ($('#f_del', body)) $('#f_del', body).onclick = () => { deleteHolding(h); };
  }, '', { size: 'form' });
}
