/* MarketPulse Pro · Fixed deposits screen, renewal chain, maturity instruction (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// ---------------- Fixed deposits menu (calculator view) ----------------
var fdShowMatured = false, fdShowClosed = false;
// 2.8.0: a matured FD is never closed automatically: it stays in net worth (at its maturity value) with a
// "Matured – not redeemed" badge until the user marks it Redeemed (paid out, stored as fdStatus 'closed' as in 2.7.9) or Renewed.
function fdMaturityValue(h) { const f = C.fdValue(h); return +h.maturityAmount > 0 ? +h.maturityAmount : Math.round(f.maturity || +h.principal || 0); }
function setFdStatus(id, st) {
  const h = S.holdings.filter(x => { return x.id === id && x.type === 'fd'; })[0];if (!h) return;
  const md = C.fdValue(h).maturityDate;
  const nm = (h.bank || 'FD') + (h.fdNo ? ` #${h.fdNo}` : '');
  doChange((st ? (st === 'closed' ? 'Redeem' : 'Renew') : 'Reopen') + ' FD ' + nm, () => {
    if (st) { h.fdStatus = st; h.closedDate = h.closedDate || (md ? isoDay(md) : C.isoDate(new Date())); }
    else { delete h.fdStatus; delete h.closedDate; if (h.closedEarly) { delete h.closedEarly; delete h.closeAmount; delete h.realizedPnl; h.txns = (h.txns || []).filter(t => { return t.t !== 'close'; }); } }
  }, st ? nm + (st === 'closed' ? ' marked redeemed' : ' marked renewed') + ' · out of net worth' : nm + ' is active again');
}
// 4.01: close / sell an FD early: the date and the amount received; realised gain = amount received − principal (C.fdCloseEarly)
function openFdEarly(id) {
  const h = S.holdings.filter(x => { return x.id === id && x.type === 'fd'; })[0];if (!h) return;
  const f = C.fdValue(h);
  const P = +h.principal || f.principal || 0;
  const nm = (h.bank || 'FD') + (h.fdNo ? ` #${h.fdNo}` : '');
  openSheet(`Close / sell early · ${nm}`, body => {
    body.innerHTML = `<div class="card"><div class="stats"><div><small>Principal</small><b>${C.fmtINR(P, 0)}</b></div><div><small>Value today (calculated)</small><b>${C.fmtINR(f.value || P, 0)}</b></div></div><div class="grid2">${fld('Closed on', inp('e_date', isoDay(new Date()), 'date'))}${fld('Amount received (₹)', inp('e_amt', Math.round(f.value || P) || '', 'number', 'step="any" min="0" inputmode="decimal"'))}</div><p class="hint" id="e_prev" aria-live="polite"></p><button type="button" class="btn block" id="e_go">Close FD early</button><p class="hint">Use the amount the bank actually paid (after any premature-withdrawal penalty). The FD leaves net worth; Mark active undoes it.</p></div>`;
    const prev = () => {
      const a = +$('#e_amt', body).value;
      const o = $('#e_prev', body);
      o.innerHTML = a > 0 ? `Realised gain <b class="${cls(a - P)}">${sgn(a - P, v => { return C.fmtINR(v, 0); })}</b>` : '';
    };
    $('#e_amt', body).oninput = prev; prev();
    $('#e_go', body).onclick = () => {
      const d = $('#e_date', body).value;
      const a = +$('#e_amt', body).value;
      if (!d || !(a > 0)) return toast('Enter the date and the amount received');
      closeTop();
      doChange(`Close FD early ${nm}`, () => { C.fdCloseEarly(S.holdings.filter(x => { return x.id === id; })[0], d, a); }, nm + ' closed early · out of net worth');
    };
  }, '', { size: 'form' });
}
// 6.75: the money the bank actually paid. Recording it is what turns the FD's interest into realised profit, and it is
// the only place a matured FD leaves net worth.
function openFdCredit(id) {
  const h = S.holdings.filter(x => { return x.id === id && x.type === 'fd'; })[0]; if (!h) return;
  const f = C.fdValue(h);
  const P = +h.principal || f.principal || 0;
  const nm = (h.bank || 'FD') + (h.fdNo ? ` #${h.fdNo}` : '');
  const sug = Math.round(C.fdMaturityValueOf(h) || 0);
  const md = f.maturityDate ? isoDay(f.maturityDate) : isoDay(new Date());
  openSheet(`Credit received · ${nm}`, body => {
    body.innerHTML = `<div class="card"><div class="stats"><div><small>Principal</small><b>${C.fmtINR(P, 0)}</b></div><div><small>Maturity amount (calculated)</small><b>${C.fmtINR(sug, 0)}</b></div></div><div class="grid2">${fld('Credited on', inp('c_date', md, 'date'))}${fld('Amount received (₹)', inp('c_amt', sug || '', 'number', 'step="any" min="0" inputmode="decimal"'))}</div><p class="hint" id="c_prev" aria-live="polite"></p><button type="button" class="btn block" id="c_go">Record credit</button><p class="hint">Use the amount the bank actually credited. This FD has already left net worth on its maturity date; recording the credit keeps the interest as realised profit.</p></div>`;
    const prev = () => {
      const a = +$('#c_amt', body).value;
      const o = $('#c_prev', body);
      if (!(a > 0)) { o.textContent = ''; return; }
      o.innerHTML = P > 0 ? `Realised gain <b class="${cls(a - P)}">${sgn(a - P, v => { return C.fmtINR(v, 0); })}</b>` : '<span class="warn-t">Principal is not known, so the realised figure will be left blank.</span>';
    };
    $('#c_amt', body).oninput = prev; prev();
    $('#c_go', body).onclick = () => {
      const d = $('#c_date', body).value;
      const a = +$('#c_amt', body).value;
      if (!d || !(a > 0)) return toast('Enter the date and the amount received');
      closeTop();
      doChange(`Credit FD ${nm}`, () => { C.fdMature(S.holdings.filter(x => { return x.id === id; })[0], d, a); }, nm + ' credited · realised kept');
    };
  }, '', { size: 'form' });
}
function openRenewedFd(id, file) {
  const o = S.holdings.filter(x => { return x.id === id && x.type === 'fd'; })[0]; if (!o) return;
  const md = C.fdValue(o).maturityDate;
  const d = { id: C.uid(), type: 'fd', memberId: o.memberId, source: o.source || 'Manual', bank: o.bank || '', bankShort: o.bankShort || '', nominee: o.nominee || '', principal: fdMaturityValue(o),
    startDate: md ? isoDay(md) : C.isoDate(new Date()), tenureMonths: o.tenureMonths || 0, tenureDays: o.tenureDays || 0, compounding: o.compounding || 'quarterly', remind: o.remind !== false, renewedFrom: o.id };
  if (o.holderName) d.holderName = o.holderName;
  if (o.maturityInstr) d.maturityInstr = o.maturityInstr;
  openForm('fd', d, { isNew: true, title: 'Add renewed FD', scanFile: file || null });
}
// ---- 2.8.3: maturity instruction, "Renewed or redeemed?" (2.14.5 wording), renewal copies and the renewal chain ----
var FD_INSTR = [['', '—'], ['renew', 'Auto renewal'], ['withdraw', 'Withdraw on maturity'], ['unsure', 'Not sure']];
function fdInstrLabel(v) { const o = FD_INSTR.filter(x => { return x[0] === v; })[0]; return o && v ? o[1] : ''; }
function fdById(id) { return id ? S.holdings.filter(x => { return x.id === id && x.type === 'fd'; })[0] : null; }
function fdName(h) { return (h.bankShort || FdGroup.bankShort(h.bank) || 'FD') + (h.fdNo ? ` #${h.fdNo}` : '') + (h.startDate ? ` · ${C.fmtDate(h.startDate)}` : ''); }
// oldest -> newest, following renewedFrom / renewedTo (guarded against loops)
function fdChain(h) {
  let seen = {};
  const back = [];
  let cur = h;
  while (cur && cur.renewedFrom && !seen[cur.id]) { seen[cur.id] = 1; cur = fdById(cur.renewedFrom); if (cur && !seen[cur.id]) back.unshift(cur); else break; }
  const out = back.concat([h]);seen = {};out.forEach(x => { seen[x.id] = 1; });cur = h;
  while (cur && cur.renewedTo) { cur = fdById(cur.renewedTo); if (!cur || seen[cur.id]) break; seen[cur.id] = 1; out.push(cur); }
  return out;
}
function fdChainHtml(h) {
  const ch = fdChain(h); if (ch.length < 2) return '';
  return `<div class="card soft fd-chainbox"><b>↻ Renewal chain</b> <span class="muted small">${ch.length} terms</span>${ch.map((x, i) => {
  const f = C.fdValue(x);
  return '<div class="row between small fd-chain-row' + (x.id === h.id ? ' on' : '') + '"><span>' + (i + 1) + '. ' + esc(fdName(x)) + (f.maturityDate ? ` → ${C.fmtDate(f.maturityDate)}` : '') + ' · ' + C.fmtINR(+x.principal || 0, 0) + ' · ' + ((+x.rate || 0).toFixed(2)) + '%</span>' + ((x.renewalDocIds || []).length ? `<button type="button" class="btn sm ghost" data-fdact="viewren" data-fid="${esc(x.id)}">View copy</button>` : '') + '</div>';
}).join('')}</div>`;
}
function linkRenewalDocs(newId, ids) {
  if (!ids || !ids.length) return;
  const n = fdById(newId);
  const o = n && fdById(n.renewedFrom);
  [n, o].forEach(x => { if (!x) return; x.renewalDocIds = (x.renewalDocIds || []).concat(ids.filter(i => { return (x.renewalDocIds || []).indexOf(i) < 0; })); });
  save();render(true);
}
function viewRenewalCopy(id) {
  const h = fdById(id);
  const ids = (h && h.renewalDocIds) || [];
  if (!ids.length || !window.Vault) return;
  Promise.all(ids.map(i => { return Vault.getDoc(i).catch(() => { return null; }); })).then(docs => {
    const live = docs.filter(Boolean);
    if (live.length !== ids.length) { const keep = live.map(d => { return d.id; }); fdChain(h).forEach(x => { if (x.renewalDocIds) x.renewalDocIds = x.renewalDocIds.filter(i => { return keep.indexOf(i) >= 0 || ids.indexOf(i) < 0; }); }); save(); render(true); }
    if (!live.length) return toast('The renewal copy was deleted from Documents');
    if (live.length === 1) return viewDoc(live[0].id);
    picker('Renewal copies', live.map(d => { return { label: d.name, sub: fmtLocal(new Date(d.added)), value: d.id }; }), v => { viewDoc(v); });
  });
}
// attach the renewal advice later. With a renewed FD already added: the copy is linked to both. Without one: the
// copy opens "Add renewed FD" and is scanned there to fill it in.
function attachRenewalCopy(id) {
  const h = fdById(id); if (!h) return;
  const nw = h.renewedFrom ? h : fdById(h.renewedTo);
  const inp0 = document.createElement('input'); inp0.type = 'file'; inp0.accept = 'application/pdf,image/*'; inp0.style.display = 'none'; document.body.appendChild(inp0);
  inp0.onchange = () => {
    const f = (inp0.files || [])[0]; inp0.remove(); if (!f) return;
    if (f.size > 25 * 1048576) return toast('File is over 25 MB');
    if (!nw) { if (!C.fdInactive(h)) setFdStatus(h.id, 'renewed'); openRenewedFd(h.id, f); return; }
    saveFdDocs(nw, [f]);
  };
  inp0.click();
}
function fdAskHtml(h, f) {
  const ins = h.maturityInstr === 'renew' ? 'Set to auto-renew at the bank. ' : (h.maturityInstr === 'withdraw' ? 'Set to be paid out on maturity. ' : '');
  return `<div class="fd-ask mt"><b>Matured on ${C.fmtDate(f.maturityDate)}: Renewed, or credit received?</b><div class="small muted">${ins}Out of net worth since its maturity date. ${C.fmtINR(fdMaturityValue(h), 0)} is waiting to be recorded as credited, and then its interest is kept as realised profit.</div><div class="row wrap gap mt"><button type="button" class="btn sm${(h.maturityInstr === 'withdraw' ? ' ghost' : '')}" data-fdact="autorenewed" data-fid="${esc(h.id)}">↻ Renewed</button><button type="button" class="btn sm${(h.maturityInstr === 'withdraw' ? '' : ' ghost')}" data-fdact="credit" data-fid="${esc(h.id)}">Record credit</button></div></div>`;
}
function fdLinksHtml(h) {
  let x = '';
  const rf = fdById(h.renewedFrom);
  const rt = fdById(h.renewedTo);
  const docs = (h.renewalDocIds || []).length;
  if (rt) { const nf = C.fdValue(rt); x += `<div class="fd-renewinfo"><b>↻ ${(h.maturityInstr === 'renew' ? 'Auto-renewed' : 'Renewed')}${(rt.startDate ? ` on ${C.fmtDate(rt.startDate)}` : '')}</b> · new rate <b>${((+rt.rate || nf.rate || 0).toFixed(2))}%</b> · new principal ${C.fmtINR(+rt.principal || 0, 0)} · new maturity <b>${C.fmtINR(+rt.maturityAmount > 0 ? +rt.maturityAmount : (nf.maturity || 0), 0)}</b>${(nf.maturityDate ? ` on ${C.fmtDate(nf.maturityDate)}` : '')}</div>`; }
  if (rf) x += `<span>↻ Renewal of <a href="#" data-fdact="goto" data-fid="${esc(rf.id)}">${esc(fdName(rf))}</a></span>`;
  if (rt) x += `<span>→ Renewed as <a href="#" data-fdact="goto" data-fid="${esc(rt.id)}">${esc(fdName(rt))}</a></span>`;
  let btn = '';
  if (docs) btn += `<button type="button" class="btn sm ghost" data-fdact="viewren" data-fid="${esc(h.id)}">📄 View renewal copy</button>`;
  else if (rf || h.fdStatus === 'renewed') {
    const auto = h.maturityInstr === 'renew' || (rf && rf.maturityInstr === 'renew');
    btn += `<span class="small muted grow">${(auto ? 'Auto-renewed: attach the bank’s renewal advice when you have it.' : 'No renewal advice copy yet.')}</span><button type="button" class="btn sm ghost" data-fdact="attachren" data-fid="${esc(h.id)}">📎 Attach renewal copy</button>`;
  }
  return x || btn ? `<div class="fd-links small mt">${x}${(btn ? `<div class="row wrap gap">${btn}</div>` : '')}</div>` : '';
}
function fdCompLabel(c) { return { quarterly: 'quarterly', monthly: 'monthly', 'half-yearly': 'half-yearly', yearly: 'yearly', simple: 'simple interest' }[c || 'quarterly'] || 'quarterly'; }
function renderFds(el) {
  const t = C.summarize(S, ctx(), Object.assign(scopeOpts(), { includeClosed: true }));
  const all0 = t.rows.filter(r => { return r.type === 'fd'; });
  const closed = all0.filter(r => { return C.fdInactive(r.h); });
  const all = all0.filter(r => { return !C.fdInactive(r.h); });     // in net worth
  const live = all.filter(r => { return !(r.m.fd && r.m.fd.matured); });
  // 6.75: a matured FD leaves net worth on its maturity date by itself and waits here as credit pending
  const matured = all0.filter(r => { return C.fdPendingCredit(r.h) > 0; });
  const pendAmt = matured.reduce((a, r) => { return a + C.fdPendingCredit(r.h); }, 0);
  let P = 0;
  let cur = 0;
  let mat = 0;
  let accr = 0;
  let wr = 0;
  all.forEach(r => { const f = r.m.fd || {}; const p0 = +r.h.principal || 0; P += p0; cur += r.value; mat += (f.maturity || p0); accr += f.interestEarned || 0; wr += p0 * (f.rate || 0); });
  let x = '<div class="dgrid">';
  x += `<div class="kpis span2 asset-kpis"><div class="kpi k1"><small>FDs in net worth</small><b>${all.length}</b><span>${(matured.length ? matured.length + ' matured · ' + C.fmtShort(pendAmt) + ' credit pending' : esc(scopeName()))}</span></div><div class="kpi k2"><small>Principal</small><b>${C.fmtShort(P)}</b><span>avg rate ${(P ? (wr / P).toFixed(2) : '0')}%</span></div><div class="kpi k3"><small>Value today</small><b>${C.fmtShort(cur)}</b><span>interest so far ${C.fmtShort(accr)}</span></div><div class="kpi k4"><small>At maturity</small><b>${C.fmtShort(mat)}</b><span>interest ${C.fmtShort(mat - P)}</span></div></div>`;
  x += '<div class="card span2"><div class="row between wrap gap"><h3 style="margin:0">Fixed deposits <span class="muted small">calculated · compounding quarterly unless set</span></h3><div class="row gap">' + ((window.SortMenu) ? SortMenu.pillHtml('fd') : '') + '<button class="btn sm" data-act="addfd">+ Add / scan FD</button></div></div>';
  if (!all0.length) x += '<div class="empty"><div class="em">🏦</div>No FDs yet. Add one, or scan an FD receipt (PDF / photo): with the principal known, the maturity amount, interest and today’s value are calculated.</div>';
  let list = live.slice().sort((a, b) => { return ((a.m.fd && a.m.fd.daysLeft) || 9e9) - ((b.m.fd && b.m.fd.daysLeft) || 9e9); });
  // 6.75: matured FDs are out of net worth but always listed first, with their credit pending, until credited or renewed
  list = matured.slice().sort((a, b) => { return a.m.fd.maturityDate - b.m.fd.maturityDate; }).concat(list);
  // 7.08: the FD panel's own sort order (js/sort-7-08.js). Maturity stays the default, and matured FDs stay on top.
  const fdSrt = (window.SortMenu) ? SortMenu.state('fd') : { k: 'maturity', d: 'asc' };
  if (fdSrt.k !== 'maturity') {
    const byFd = arr => { return C.sortRows(arr, fdSrt.k, fdSrt.d); };
    list = byFd(matured).concat(byFd(live));
  }
  function fdCard(r) {
    const f = r.m.fd || {};
    const h = r.h;
    const p0 = +h.principal || (f.principalDerived ? f.principal : 0);
    const inact = C.fdInactive(h);
    const pend = C.fdPendingCredit(h);
    const prog = f.totalDays ? Math.min(100, f.elapsedDays / f.totalDays * 100) : 0;
    const miss = [];
    if (!h.startDate) miss.push('start date');if (!(h.tenureMonths || h.tenureDays)) miss.push('tenure / maturity date');if (!(f.rate > 0)) miss.push('rate (or maturity amount)');
    const diff = +h.maturityAmount > 0 && f.maturity ? +h.maturityAmount - f.maturity : 0;
    return `<div class="fd-card${(f.matured ? ' matured' : '')}${(inact ? ' closed' : '')}" data-id="${esc(r.id)}"><div class="row between"><div><b>${esc(h.bank || 'FD')}</b>${(h.fdNo ? ` <small class="muted">#${esc(h.fdNo)}</small>` : '')}${(h.nominee ? ` <small class="muted">· Nominee: ${esc(h.nominee)}</small>` : '')}${(inact ? ` <span class="badge">${(h.fdStatus === 'renewed' ? 'RENEWED' : 'REDEEMED')}</span>` : (pend ? ` <span class="badge warn fd-unred">CREDIT PENDING ${C.fmtINR(pend, 0)}</span>` : ''))}<div class="li-sub">${esc(r.member)}</div></div><div class="fd-rate">${(f.rate ? (+f.rate).toFixed(2) + '%' : '—')}<small>${(f.rateDerived ? 'from maturity amt' : fdCompLabel(f.compounding))}</small></div></div><div class="fd-kv"><div><small>Principal</small><b>${C.fmtINR(p0, 0)}</b></div><div><small>${(pend ? 'Credit pending' : 'Value today')}</small><b>${(pend ? C.fmtINR(pend, 0) : C.fmtINR(r.value, 0))}</b></div><div><small>Interest so far</small><b class="gain">${C.fmtINR(f.interestEarned || 0, 0)}</b></div><div><small>Maturity amount</small><b>${C.fmtINR(f.maturity || p0, 0)}</b></div><div><small>Interest at maturity</small><b class="gain">${C.fmtINR(f.interestAtMaturity || 0, 0)}</b></div><div><small>Effective yield</small><b>${(f.yield ? f.yield.toFixed(2) + '%' : '—')}</b></div></div><div class="fd-prog"><i style="width:${prog.toFixed(1)}%"></i></div><div class="row between small muted"><span>${(h.startDate ? C.fmtDate(h.startDate) : '—')}</span><span>${(f.matured ? 'matured' : (f.maturityDate ? f.daysLeft + ' days left' : ''))}</span><span>${(f.maturityDate ? C.fmtDate(f.maturityDate) : '—')}</span></div>${(miss.length ? `<div class="warn-t small mt">Add ${esc(miss.join(', '))} to calculate.</div>` : '')}${(Math.abs(diff) >= 2 ? `<div class="small muted mt">Receipt says ${C.fmtINR(+h.maturityAmount, 0)} (${(diff > 0 ? '+' : '')}${C.fmtINR(diff, 0)} vs calculated: bank day-count / compounding may differ)</div>` : '')}${(inact ? `<div class="row wrap gap mt fd-acts"><span class="small muted grow">${(h.fdStatus === 'renewed' ? 'Renewed' : (h.closedEarly ? 'Closed early' : 'Redeemed'))}${(h.closedDate ? ` on ${C.fmtDate(h.closedDate)}` : '')}${((h.closedEarly || h.closedAtMaturity) ? ` · received ${C.fmtINR(+h.closeAmount, 0)} · realised <b class="${cls(+h.realizedPnl)}">${(typeof h.realizedPnl === 'number' ? sgn(+h.realizedPnl, v => { return C.fmtINR(v, 0); }) : '—')}</b>` : '')} · not in net worth</span>${(h.fdStatus === 'renewed' && !h.renewedTo ? `<button type="button" class="btn sm" data-fdact="renewadd" data-fid="${esc(r.id)}">+ Add renewed FD</button>` : '')}<button type="button" class="btn sm ghost" data-fdact="reopen" data-fid="${esc(r.id)}">Mark active</button></div>` : (pend ? fdAskHtml(h, f) : (h.maturityInstr ? `<div class="small muted mt">On maturity: ${esc(fdInstrLabel(h.maturityInstr).toLowerCase())}</div>` : '') + '<div class="row mt fd-acts"><button type="button" class="btn sm ghost" data-fdact="early" data-fid="' + esc(r.id) + '" data-seen="fdearly">Close / sell early' + newDot('fdearly') + '</button></div>'))}${fdLinksHtml(h)}</div>`;
  }
  const seenFd = {};
  list = list.filter(r => { if (seenFd[r.id]) return false; seenFd[r.id] = 1; return true; });
  // 2.19.17: a renewal is shown as a pair – the earlier FD on top (with its renewal: new rate and maturity), the
  // renewed FD below it on a 10% darker background, so the two can be told apart
  const rowById = {};all0.forEach(r => { rowById[r.id] = r; });
  const fdCard1 = fdCard;
  fdCard = r => {
    const h = r.h;
    const o = h.renewedFrom && rowById[h.renewedFrom];
    if (!o || !C.fdInactive(o.h)) return fdCard1(r);
    return `<div class="fd-pair">${fdCard1(o).replace('class="fd-card', 'class="fd-card fd-old')}<div class="fd-pair-arrow small muted">↓ renewed ${(h.startDate ? C.fmtDate(h.startDate) : '')}</div>${fdCard1(r).replace('class="fd-card', 'class="fd-card fd-renew')}</div>`;
  };
  // 2.8.2: Person > Bank groups (default) or one list by maturity
  const grouped = S.settings.fdGroup !== 'list';
  if (list.length) x += `<div class="seg fd-gseg mt"><button type="button" data-fdg="person" class="${(grouped ? 'on' : '')}">Person › Bank</button><button type="button" data-fdg="list" class="${(grouped ? '' : 'on')}">By maturity</button></div>`;
  if (grouped && list.length) {
    const gr = FdGroup.group(list.map(r => { return { personId: (member(r.memberId) || {}).personId || '', bank: r.h.bank, bankShort: r.h.bankShort, value: r.value, r: r }; }), S.persons || []);
    x += gr.map(g => {
      const pn = g.person ? g.person.name : 'No person';
      const col = (g.person && g.person.color) || '#999';
      return `<details class="fdg-person" open><summary class="fdg-ph" style="border-left-color:${esc(col)}"><b>${esc(pn)}</b><span class="muted small">${g.count} FD${(g.count === 1 ? '' : 's')} · ${g.banks.length} bank${(g.banks.length === 1 ? '' : 's')}</span><b class="fdg-tot">${C.fmtINR(g.total, 0)}</b></summary>${cboxHtml(`fd-${(g.person ? g.person.id : 'none')}`, g.banks.map(b => {
  return `<details class="fdg-bank" open><summary><span class="fdg-bn">🏦 ${esc(b.bank)}</span><span class="muted small">${b.count} FD${(b.count === 1 ? '' : 's')}</span><b class="fdg-tot">${C.fmtINR(b.total, 0)}</b></summary><div class="fd-grid">${b.items.map(it => { return fdCard(it.r); }).join('')}</div></details>`;
}).join(''), g.count, 2)}</details>`; // 4.01: compact box
    }).join('');
  } else x += cboxHtml('fd-list', `<div class="fd-grid">${list.map(fdCard).join('')}</div>`, list.length, 2);
  if (matured.length) x += `<p class="hint mt">${matured.length} matured FD${(matured.length === 1 ? ' is' : 's are')} still counted in net worth at maturity value. Answer <b>Renewed or redeemed?</b> on each: <i>Mark redeemed</i> = paid out (then it leaves net worth); <i>Renewed</i> marks it renewed and opens <i>Add renewed FD</i>, where you can scan the renewal advice.</p>`;
  if (closed.length) {
    const cv = closed.reduce((sm, r) => { return sm + fdMaturityValue(r.h); }, 0);
    x += ` <button class="btn ghost sm mt" data-act="fdclosed">${(fdShowClosed ? 'Hide' : 'Show')} redeemed / renewed (${closed.length})</button>`;
    if (fdShowClosed) x += `<div class="section-title" style="margin:14px 0 6px">Redeemed / renewed <span class="muted small">${closed.length} · paid out ${C.fmtShort(cv)} · not counted in net worth</span></div><div class="fd-grid">${closed.sort((a, b) => { return String(b.h.closedDate || '').localeCompare(String(a.h.closedDate || '')); }).map(fdCard).join('')}</div>`;
  }
  x += '</div>';
  if (live.length) {
    const byY = {}; live.forEach(r => { if (r.m.fd && r.m.fd.maturityDate) { const y = r.m.fd.maturityDate.getFullYear(); byY[y] = (byY[y] || 0) + r.m.fd.maturity; } });
    x += `<div class="card"><h3>Maturity ladder <span class="muted small">maturity value by year</span></h3>${barsHtml(Object.keys(byY).sort().map(y => { return { label: y, value: byY[y], color: 'var(--accent)' }; }))}</div>`;
    var bank = {}; live.forEach(r => { const k = r.h.bankShort || FdGroup.bankShort(r.h.bank) || 'Unknown'; bank[k] = (bank[k] || 0) + r.value; });
    var bi = Object.keys(bank).map((k, i) => { return { label: k, value: bank[k], color: Charts.PALETTE[i % Charts.PALETTE.length] }; }).sort((a, b) => { return b.value - a.value; });
    x += `<div class="card"><h3>By bank</h3><div class="donut-wrap"><canvas id="fdBank"></canvas>${legend(bi)}</div></div>`;
  }
  x += '</div><p class="hint">Maturity = P × (1 + r/n)^(n×years), n = 4 for quarterly (the Indian bank default), 12 monthly, 2 half-yearly, 1 yearly; simple interest for payout FDs. Value today = the same formula up to today. When only the maturity amount is known, the rate is worked out from it. Banks may round or count days slightly differently.</p>';
  el.innerHTML = x;
  const c = $('#fdBank', el);if (c) Charts.donut(c, bi, { size: 120 });
  $$('[data-id]', el).forEach(n => { n.onclick = () => { openHolding(n.getAttribute('data-id')); }; });
  $$('[data-act="addfd"]', el).forEach(n => { n.onclick = () => { openForm('fd'); }; });
  $$('[data-act="fdmat"]', el).forEach(n => { n.onclick = () => { fdShowMatured = !fdShowMatured; render(true); }; });
  $$('[data-act="fdclosed"]', el).forEach(n => { n.onclick = () => { fdShowClosed = !fdShowClosed; render(true); }; });
  $$('[data-fdg]', el).forEach(b => { b.onclick = () => { S.settings.fdGroup = b.getAttribute('data-fdg'); save(); render(true); }; });
  const sBtn = $('#sortBtn', el);
  if (sBtn && window.SortMenu) sBtn.onclick = () => { SortMenu.open('fd', all0, () => { render(true); }); };
  bindFdActs(el);
}
