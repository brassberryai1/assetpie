/* MarketPulse Pro · add / edit forms and the folder (account) form (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
function chooseAddType() {
  picker('Add investment', [
    { label: '📈  Stock (NSE / BSE) – long or short', value: 'stock' },
    { label: '🧺  Mutual fund', value: 'mf' },
    { label: '🏦  Fixed deposit', value: 'fd' },
    { label: '🪙  Sovereign Gold Bond (SGB)', value: 'sgb' },
    { label: '📜  Bond / NCD / G-sec / T-bill', value: 'bond' },
    { label: '💼  PPF, EPF, NPS, gold, property, crypto…', value: 'other' }
  ], v => { openForm(v, null); });
}

// fopts (2.7.9): { isNew: true } opens a prefilled draft as a new holding (e.g. the renewed FD), { title }
function openForm(type, h, fopts) {
  fopts = fopts || {};
  if (h && C.isDebt(h)) type = h.subtype; // 2.14.6: an SGB / bond always opens its own form
  if (type === 'sgb' || type === 'bond') return openDebtForm(type, h, fopts);
  const isNew = !h || !!fopts.isNew;
  h = h ? JSON.parse(JSON.stringify(h)) : { id: C.uid(), type: type, memberId: defaultFolderId(), source: 'Manual' };
  const prevFdStatus = h.fdStatus || '';
  const titles = { stock: 'stock', mf: 'mutual fund', fd: 'fixed deposit', other: 'investment' };
  openSheet(fopts.title || ((isNew ? 'Add ' : 'Edit ') + titles[type]), body => {
    // 6.84: the duplicate warning sits at the top of the FD form, above the holder, where he cannot miss it
    let x = type === 'fd' ? `<div id="f_dupbanner"></div>` + fdHolderHtml(h, isNew) : fld('Folder (person · account)', `<select id="f_member">${memberOptions(h.memberId)}</select>`);
    if (type === 'stock') {
      x += fld('Search company (NSE/BSE)', inp('f_search', '', 'search', 'placeholder="e.g. Reliance, TCS, HDFC Bank" autocomplete="off"') + '<div id="f_results"></div>');
      x += `<div class="grid2">${fld('NSE symbol (Yahoo .NS)', inp('f_symbol', h.symbol, 'text', 'autocapitalize="characters" placeholder="RELIANCE"'))}${fld('Exchange', `<select id="f_exch"><option${(h.exchange !== 'BSE' ? ' selected' : '')}>NSE</option><option${(h.exchange === 'BSE' ? ' selected' : '')}>BSE</option></select>`)}</div>`;
      x += `<div class="grid2">${fld('BSE code (number)', inp('f_bse', h.bseCode || stockCodes(h).bseCode, 'text', 'inputmode="numeric" placeholder="6-digit number"'))}${fld('BSE symbol (Yahoo .BO)', inp('f_bsesym', stockCodes(h).bseSym, 'text', 'autocapitalize="characters" placeholder="BSE symbol"'))}</div><div class="grid2">${fld('ISIN', inp('f_isin2', h.isin || stockCodes(h).isin, 'text', 'autocapitalize="characters" placeholder="12-character ISIN"'))}</div>`;
      x += fld('Company name', inp('f_name', h.name));
      x += fld('Position', `<div class="seg" id="f_pos"><button type="button" data-v="long" class="${(h.position !== 'short' ? 'on' : '')}">Long (bought)</button><button type="button" data-v="short" class="short ${(h.position === 'short' ? 'on' : '')}">Short (sold)</button></div>`);
      x += fld('Listing status', `<select id="f_status">${[['', 'Auto-detect'], ['listed', 'Listed (always in main list)'], ['unlisted', 'Unlisted'], ['delisted', 'Delisted'], ['suspended', 'Suspended'], ['zero', 'Zero / near-zero value']].map(o => { return `<option value="${o[0]}"${((h.status || '') === o[0] ? ' selected' : '')}>${o[1]}</option>`; }).join('')}</select>`);
      x += `<div class="grid2">${fld('Quantity', inp('f_qty', h.qty, 'number', 'inputmode="decimal" step="any"'))}${fld(`<span id="f_avgl">Avg ${(h.position === 'short' ? 'sell' : 'buy')} price (₹)</span>`, inp('f_avg', h.avgPrice, 'number', 'inputmode="decimal" step="any"'))}</div>`;
      x += fld('Buy / entry date', inp('f_date', h.buyDate, 'date'));
      x += '<div class="preview-box" id="f_prev"></div><br>';
    } else if (type === 'mf') {
      x += fld('Search scheme', inp('f_search', '', 'search', 'placeholder="e.g. Parag Parikh Flexi Cap Direct" autocomplete="off"') + '<div id="f_results"></div>');
      x += `<div class="grid2">${fld('Scheme code', inp('f_code', h.schemeCode, 'text', 'inputmode="numeric"'))}${fld('Units', inp('f_units', h.units, 'number', 'inputmode="decimal" step="any"'))}</div>`;
      x += fld('Scheme name', inp('f_name', h.name));
      x += `<div class="grid2">${fld('Folio number', inp('f_folio', h.folio || '', 'text', 'autocapitalize="characters" autocomplete="off" placeholder="e.g. 12345678/90"'))}${fld('Broker / fund code', inp('f_msid', h.msId || '', 'text', 'autocapitalize="characters" placeholder="optional, e.g. 0P0001RK6R"'))}</div>`;
      const defPlat = C.mfPlatform({ source: h.source }, member(h.memberId));
      x += fld('Broker / distributor / platform', inp('f_mfb', h.mfBroker || '', 'text', `list="mfbList" autocomplete="off" placeholder="${esc(defPlat ? `Default: ${defPlat} (from the folder)` : 'e.g. Angel One, Zerodha Coin, IFA Planet, Direct · CAMS')}"`) + '<datalist id="mfbList">' + C.MF_PLATFORMS.map(b => { return `<option value="${esc(b)}">`; }).join('') + '</datalist><div class="hint">Leave empty to use the sub-folder\'s broker.</div>');
      const mfBaseAmount = isFinite(+h.sipBaseInvested) ? +h.sipBaseInvested : h.invested;
      x += `<div class="grid2">${fld('Base amount invested (₹)', inp('f_inv', mfBaseAmount, 'number', 'inputmode="decimal" step="any"'))}${fld('Initial investment date', inp('f_date', h.buyDate, 'date'))}</div>`;
      x += `<div class="card soft mf-sip-box"><div class="row between"><div><b>Recurring SIP</b><div class="hint">Your initial investment stays as entered; SIP installments are added separately.</div></div><label class="switch"><input type="checkbox" id="f_sip_active"${(h.sipActive ? ' checked' : '')}><span></span></label></div>`;
      x += `<div id="f_sip_fields"${(h.sipActive ? '' : ' hidden')}><div class="grid2">${fld('SIP amount per installment (₹)', inp('f_sip_amount', h.sipAmount, 'number', 'inputmode="decimal" step="any" min="1"'))}${fld('First SIP date', inp('f_sip_date', h.sipStartDate, 'date'))}</div>`;
      x += `<div class="grid2">${fld('Frequency', `<select id="f_sip_frequency"><option value="weekly"${(h.sipFrequency === 'weekly' ? ' selected' : '')}>Weekly</option><option value="monthly"${(h.sipFrequency !== 'weekly' ? ' selected' : '')}>Monthly</option></select>`)}${fld('Duration (months)', inp('f_sip_duration', h.sipDurationMonths || '', 'number', 'inputmode="numeric" min="1" max="1200" step="1" placeholder="Until stopped"'))}</div><div class="hint">Blank duration means continue until you switch SIP off. Due installments use the latest historical NAV on or before each scheduled date; updates run when the app is opened.</div></div></div>`;
      x += '<button type="button" class="btn sm ghost" id="f_sipcalc">Calculate SIP units from historical NAV</button><div class="hint" id="f_sipresult" aria-live="polite">Uses the latest available scheme NAV on or before the date. You can still enter units manually.</div>';
      x += '<div class="preview-box" id="f_prev"></div><br>';
    } else if (type === 'fd') {
      x += fdScanHtml(h);
      x += fld('Bank / institution', inp('f_bank', h.bank, 'text', 'placeholder="SBI, HDFC Bank, Post Office…"'));
      x += `<div class="grid2">${fld('Principal (₹)', inp('f_p', h.principal, 'number', 'inputmode="decimal" step="any"'))}${fld('Interest rate (% p.a.)', inp('f_rate', h.rate, 'number', 'inputmode="decimal" step="any"'))}</div>`;
      x += `<div class="grid2">${fld('Start date', inp('f_start', h.startDate || C.isoDate(new Date()), 'date'))}${fld('Compounding', `<select id="f_comp">${[['quarterly', 'Quarterly'], ['monthly', 'Monthly'], ['half-yearly', 'Half-yearly'], ['yearly', 'Yearly'], ['simple', 'Simple interest']].map(o => { return `<option value="${o[0]}"${((h.compounding || 'quarterly') === o[0] ? ' selected' : '')}>${o[1]}</option>`; }).join('')}</select>`)}</div>`;
      x += `<div class="grid2">${fld('Tenure (months)', inp('f_tm', h.tenureMonths, 'number', 'inputmode="numeric"'))}${fld('+ days', inp('f_td', h.tenureDays, 'number', 'inputmode="numeric"'))}</div>`;
      x += `<div class="grid2">${fld('Maturity date (fills tenure)', inp('f_mdate', h.startDate ? ((() => { const md = C.fdValue(h).maturityDate; return md ? isoDay(md) : ''; }))() : '', 'date'))}${fld('Maturity amount on receipt (₹)', inp('f_mamt', h.maturityAmount, 'number', 'inputmode="decimal" step="any" placeholder="optional"'))}</div>`;
      x += `<div class="grid2">${fld('FD / receipt number', inp('f_fdno', h.fdNo, 'text', 'autocapitalize="characters"'))}${fld('Notes', inp('f_notes', h.notes))}</div>`;
      x += `<div class="grid2">${fld('Nominee', inp('f_nominee', h.nominee || '', 'text', 'autocapitalize="words" placeholder="blank if none"'))}${fld('Maturity instruction', `<select id="f_minstr">${FD_INSTR.map(o => { return `<option value="${o[0]}"${((h.maturityInstr || '') === o[0] ? ' selected' : '')}>${o[1]}</option>`; }).join('')}</select>`)}</div>`;
      if (!isNew) x += fdChainHtml(h);
      if (!isNew) {
        // 2.7.9: a matured FD that was paid out or renewed stops counting in net worth
        const fdMd = C.fdValue(h).maturityDate;
        x += `<div class="grid2">${fld('Status', `<select id="f_fdst">${[['', 'Active (matured FDs stay active until redeemed)'], ['closed', 'Redeemed (paid out)'], ['renewed', 'Renewed']].map(o => { return `<option value="${o[0]}"${((C.fdRedeemed(h) ? 'closed' : (h.fdStatus || '')) === o[0] ? ' selected' : '')}>${o[1]}</option>`; }).join('')}</select>`)}${fld('Redeemed / renewed on', inp('f_cdate', h.closedDate || (fdMd ? isoDay(fdMd) : ''), 'date'))}</div>`;
        x += '<p class="hint" style="margin-top:-6px">A matured FD stays in net worth (at its maturity value) until you mark it Redeemed or Renewed. Redeemed and renewed FDs are kept on the FDs screen under “Redeemed / renewed” but no longer count in net worth or any total.</p>';
      }
      if (h.renewedFrom) x += '<p class="hint">Renewal of an earlier FD: principal = its maturity value, start = its maturity date. The new rate is read from the renewal advice or entered here; the earlier FD keeps its original rate.</p>';
      x += `<div class="row between toggle-row"><div><b>Maturity reminder</b><div class="hint">Dashboard alert and notification before it matures</div></div><label class="switch"><input type="checkbox" id="f_rem"${(h.remind !== false ? ' checked' : '')}><span></span></label></div>`;
      if (!isNew) x += '<div class="row"><button type="button" class="btn ghost sm grow" id="fd_gcal">📅 Google Calendar</button><button type="button" class="btn ghost sm grow" id="fd_ics">📅 Calendar file (.ics)</button></div>';
      x += '<div class="preview-box" id="f_prev"></div><br>';
    } else {
      x += fld('Type', `<select id="f_sub">${OTHER_TYPES.map(o => { return `<option value="${o[0]}"${(h.subtype === o[0] ? ' selected' : '')}>${o[1]}</option>`; }).join('')}</select>`);
      x += fld('Name / description', inp('f_name', h.name, 'text', 'placeholder="e.g. PPF – SBI, Gold coins, Flat in Pune"'));
      x += `<div class="grid2">${fld('Invested (₹)', inp('f_inv', h.invested, 'number', 'inputmode="decimal" step="any"'))}${fld('Current value (₹)', inp('f_cur', h.currentValue, 'number', 'inputmode="decimal" step="any"'))}</div>`;
      x += `<div class="grid2">${fld('Date', inp('f_date', h.date, 'date'))}${fld('Units / qty (optional)', inp('f_qty', h.qty, 'number', 'step="any"'))}</div>`;
      x += fld('Notes', inp('f_notes', h.notes));
      x += '<p class="hint">Update the current value whenever you get a new statement (e.g. PPF passbook, EPF passbook, NPS statement).</p>';
    }
    x += `<button class="btn block" id="f_save">${(isNew ? 'Add' : 'Save changes')}</button>`;
    if (type === 'fd' && isNew) x += `<button class="btn block" id="f_dupopen" style="display:none">Open the existing FD</button>`;
    if (!isNew) x += '<br><br><button class="btn danger block" id="f_del">Delete</button>';
    body.innerHTML = x;
    const g = id => { const e = $(`#${id}`, body); return e ? e.value.trim() : ''; };
    let pos = h.position || 'long';
    let sepLot = false; // 6.31: "Keep as a separate lot" for a second buy of the same stock in the same folder
    // 6.31: the holding a new lot of the same stock would join (same folder, symbol, exchange and side)
    function blendTarget(sym, exch, memberId, position) {
      if (!sym || !isNew) return null;
      return S.holdings.filter(x => {
        return x.type === 'stock' && !C.isDebt(x) && x.id !== h.id && x.memberId === memberId &&
          (x.position || 'long') === position && C.cleanSymbol(x.symbol) === sym && (x.exchange || 'NSE') === exch;
      })[0] || null;
    }
    const scanSt = { files: [] };
    let sipCalc = null;
    if (type === 'fd') {
      bindFdHolder(body, h, scanSt); bindFdScan(body, h, scanSt); bindFdActs(body);
      // 6.84: the duplicate check follows the fields - it is right the moment the scan fills them, and it clears (Add
      // comes back) as soon as an edit makes this a different FD
      scanSt.isNew = isNew;
      ['f_bank', 'f_fdno', 'f_p', 'f_start', 'f_mamt', 'f_rate', 'f_tm'].forEach(id => {
        const e = $(`#${id}`, body);
        if (!e) return;
        const run = () => { if (typeof fdLiveDup === 'function') fdLiveDup(body, h, isNew, scanSt); };
        e.addEventListener('input', run); e.addEventListener('change', run);
      });
      if (typeof fdLiveDup === 'function') fdLiveDup(body, h, isNew, scanSt);
      if (fopts.scanFile && scanSt.handle) scanSt.handle(fopts.scanFile);
    }

    function preview() {
      const p = $('#f_prev', body); if (!p) return;
      if (type === 'fd') {
        let P0 = +g('f_p');
        const R0 = +g('f_rate');
        const M0 = +g('f_mamt');
        const tmv = +g('f_tm');
        const tdv = +g('f_td');
        const comp = g('f_comp') || 'quarterly';
        const yrs = (tmv || 0) / 12 + (tdv || 0) / 365;
        let note = '';
        // 2.19.18: principal blank -> worked out and put in the box straight away (marked, editable)
        const pBox = $('#f_p', body);
        if (pBox && pBox.dataset.auto === '1' && !(R0 > 0 && M0 > 0 && yrs > 0)) { pBox.value = ''; delete pBox.dataset.auto; P0 = 0; }
        if ((!(P0 > 0) || (pBox && pBox.dataset.auto === '1')) && R0 > 0 && M0 > 0 && yrs > 0) { P0 = Math.round(M0 / C.fdAmountAt(1, R0, yrs, comp)); if (pBox) { pBox.value = P0; pBox.dataset.auto = '1'; if (!pBox._autoBound) { pBox._autoBound = 1; pBox.addEventListener('input', e => { if (e.isTrusted) delete pBox.dataset.auto; }); } } note = `Principal worked out from the maturity amount: <b>${C.fmtINR(P0, 0)}</b> (filled in, edit if your receipt shows another)<br>`; }
        if (!(P0 > 0)) { p.innerHTML = 'Enter the principal (or the rate and maturity amount) to calculate the FD.'; return; }
        if (!g('f_start') || !yrs) { p.innerHTML = 'Add the start date and the tenure or maturity date to calculate maturity and interest.'; return; }
        const f = C.fdValue({ principal: P0, rate: R0, maturityAmount: M0, startDate: g('f_start'), tenureMonths: tmv, tenureDays: tdv, compounding: comp });
        if (!(f.rate > 0)) { p.innerHTML = note + 'Add the interest rate (or the maturity amount from the receipt) to calculate.'; return; }
        p.innerHTML = note + (f.rateDerived ? `Rate worked out from the maturity amount: <b>${f.rate.toFixed(2)}% p.a.</b> <button type="button" class="btn sm ghost" id="f_useR">Use it</button><br>` : '') +
          '<div class="fd-kv calc"><div><small>Maturity amount</small><b>' + C.fmtINR(f.maturity, 0) + '</b></div><div><small>Interest at maturity</small><b class="gain">' + C.fmtINR(f.interestAtMaturity, 0) + '</b></div><div><small>Matures on</small><b>' + C.fmtDate(f.maturityDate) + '</b></div>' +
          '<div><small>Value today</small><b>' + C.fmtINR(f.current, 0) + '</b></div><div><small>Interest so far</small><b class="gain">' + C.fmtINR(f.interestEarned, 0) + '</b></div><div><small>Effective yield</small><b>' + f.yield.toFixed(2) + '%</b></div></div>' +
          '<small class="muted">' + esc(fdCompLabel(comp)) + ' compounding' + (comp === 'quarterly' ? ' (Indian bank default)' : '') + (M0 > 0 && !f.rateDerived && Math.abs(M0 - f.maturity) >= 2 ? ` · receipt says ${C.fmtINR(M0, 0)}` : '') + '</small>';
        const up = $('#f_useP', body);if (up) up.onclick = () => { $('#f_p', body).value = P0; preview(); };
        const ur = $('#f_useR', body);if (ur) ur.onclick = () => { $('#f_rate', body).value = f.rate.toFixed(2); preview(); };
      } else if (type === 'stock') {
        const ys = C.yahooSymbol(g('f_symbol'), g('f_exch'));
        const q = CACHE.quotes[ys];
        const qty = +g('f_qty'), avgP = +g('f_avg');
        const m = C.stockMetrics({ qty: qty, avgPrice: avgP, position: pos }, q);
        let t = (g('f_symbol') ? `Yahoo symbol: <b>${esc(ys)}</b>${(q ? ` · LTP <b>${C.fmtINR(q.price)}</b>` : '')}` : '');
        // 6.31: no average price means no invested figure and no P&L. An empty box is not a cost of zero.
        if (qty > 0 && avgP > 0) t += (t ? '<br>' : '') + (pos === 'short' ? 'Exposure ' : 'Invested ') + '<b>' + C.fmtINR(m.exposure) + '</b>' + (q ? ` · P&amp;L <b class="${cls(m.pnl)}">${C.fmtINR(m.pnl)}</b>` : '');
        else if (qty > 0) t += (t ? '<br>' : '') + `<span class="muted">${esc(bi('Enter the average price to see the invested amount and the P&L.', 'निवेश और मुनाफ़ा देखने के लिए औसत भाव भरें।'))}</span>`;
        // 6.31: a second buy of the same stock blends into the holding you already have, and says so before it saves
        const ex = blendTarget(C.cleanSymbol(g('f_symbol')), g('f_exch'), g('f_member'), pos);
        if (ex && qty > 0 && avgP > 0) {
          const q1 = +ex.qty || 0, p1 = +ex.avgPrice || 0;
          if (q1 > 0 && p1 > 0) {
            const nq = q1 + qty, na = (q1 * p1 + qty * avgP) / nq;
            t += `<br><span class="muted">${esc(bi('Adds to your existing ' + C.fmtNum(q1, 4) + ' sh at ' + C.fmtINR(p1) + ' → ' + C.fmtNum(nq, 4) + ' sh at ' + C.fmtINR(na), 'आपके मौजूदा ' + C.fmtNum(q1, 4) + ' शेयर (औसत ' + C.fmtINR(p1) + ') में जुड़ेगा → ' + C.fmtNum(nq, 4) + ' शेयर, औसत ' + C.fmtINR(na)))}</span>`;
            t += `<br><label style="display:flex;gap:6px;align-items:center;margin-top:4px"><input type="checkbox" id="f_seplot"${(sepLot ? ' checked' : '')}><span>${esc(bi('Keep as a separate lot', 'अलग लॉट के रूप में रखें'))}</span></label>`;
          } else {
            t += `<br><span class="muted">${esc(bi('Your existing holding has no average price, so this is kept as a separate lot.', 'मौजूदा होल्डिंग का औसत भाव नहीं है, इसलिए यह अलग लॉट रहेगा।'))}</span>`;
          }
        }
        p.innerHTML = t;
        const sp = $('#f_seplot', body);
        if (sp) sp.onchange = function () { sepLot = this.checked; };
      } else if (type === 'mf') {
        const n = CACHE.navs[g('f_code')];
        p.innerHTML = n ? (`Latest NAV <b>${C.fmtNum(n.nav, 4)}</b> (${esc(n.date)}) · Value <b>${C.fmtINR((+g('f_units')) * n.nav)}</b>`) : 'Pick a scheme to fetch the latest NAV.';
      }
    }
    $$('input,select', body).forEach(e => { e.addEventListener('input', preview); e.addEventListener('change', preview); });
    if (type === 'stock') {
      $$('#f_pos button', body).forEach(b => { b.onclick = () => { pos = b.getAttribute('data-v'); $$('#f_pos button', body).forEach(o => { o.classList.toggle('on', o === b); }); $('#f_avgl', body).textContent = `Avg ${(pos === 'short' ? 'sell' : 'buy')} price (₹)`; preview(); }; });
      var lookupT;
      $('#f_symbol', body).addEventListener('change', () => {
        const ys = C.yahooSymbol(g('f_symbol'), g('f_exch'));
        clearTimeout(lookupT); lookupT = setTimeout(() => { fetchQuote(ys).then(q => { saveCache(); if (!g('f_name')) $('#f_name', body).value = C.cleanCoName(q.name, g('f_symbol')); preview(); }).catch(() => { $('#f_prev', body).innerHTML += `<br><span class="loss">Could not find ${esc(ys)} on Yahoo Finance.</span>`; }); }, 200);
      });
      bindSearch(body, (q, push) => {
        // 6.31: the app's own NSE / BSE list answers at once (it is also the list that gives Upstox its instrument
        // keys), and Yahoo fills in behind it. Whatever answers first is on screen; neither waits for the other.
        // 6.33: the shipped list answers first and needs no network; the older bundled map fills any gap, and a
        // search that finds nothing asks for a fresh copy of the list (rate limited) instead of waiting for a week
        const row = x => { return { title: x.name || x.symbol, sub: x.yahoo + (x.bseCode ? ` · BSE ${x.bseCode}` : '') + ' · ' + x.isin, data: x }; };
        let loc = (window.StockList && StockList.ready()) ? StockList.search(q, 12).map(row) : [];
        const seenI = {}; loc.forEach(m => { seenI[m.data.isin] = 1; });
        C.localStockSearch(q, 12).forEach(x => { if (!seenI[x.isin]) loc.push(row(x)); });
        if (loc.length) push(loc, bi('From the app’s NSE / BSE list', 'ऐप की NSE / BSE सूची से'));
        else if (window.StockList) {
          push([], bi('Nothing in the stored list - refreshing it now…', 'सूची में कुछ नहीं मिला - सूची अभी दोबारा लाई जा रही है…'), true);
          StockList.refresh({}).then(r => {
            if (!r || !r.ok) return;
            const again = StockList.search(q, 12).map(row);
            if (again.length) push(again, bi('Found after refreshing the list', 'सूची दोबारा लाने पर मिला'), true);
          }).catch(() => { });
        }
        return yahoo(`/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=12&newsCount=0&lang=en-IN&region=IN`).then(t => {
          const r = C.parseYahooSearch(t);
          const ind = r.filter(x => { return /\.(NS|BO)$/.test(x.yahoo); });
          const more = (ind.length ? ind : r).map(x => { return { title: x.name || x.symbol, sub: x.yahoo + ' · ' + x.exchange, data: x }; });
          // 6.33: the same company from both sources is one row, whether it came back as .NS or .BO
          const seen = {};loc.forEach(m => { seen[m.data.yahoo] = 1; seen[String(m.data.symbol || '').toUpperCase()] = 1; });
          const merged = loc.concat(more.filter(m => { return !seen[m.data.yahoo] && !seen[String(m.data.symbol || '').toUpperCase()]; }));
          if (merged.length) push(merged, loc.length ? bi('NSE / BSE list and Yahoo Finance', 'NSE / BSE सूची और Yahoo Finance') : bi('From Yahoo Finance', 'Yahoo Finance से'));
          return merged;
        }).catch(() => { return loc; });
      }, x => {
        $('#f_symbol', body).value = x.symbol; $('#f_exch', body).value = /\.BO$/.test(x.yahoo) ? 'BSE' : 'NSE';
        // 6.31: a company name is never the ticker (no "ENCUBE.NS"); with no real name the box stays empty
        $('#f_name', body).value = C.cleanCoName(x.name, x.symbol);
        if (x.bseCode && $('#f_bse', body)) $('#f_bse', body).value = x.bseCode;
        if (x.isin && $('#f_isin2', body)) $('#f_isin2', body).value = x.isin;
        const li = C.listedInfo(x.isin); if (li && $('#f_bsesym', body)) $('#f_bsesym', body).value = li.bseTicker || '';
        fetchQuote(x.yahoo).then(() => { saveCache(); preview(); }).catch(() => { });
        preview();
      });
    }
    if (type === 'mf') {
      $('#f_sip_active', body).onchange = function () { $('#f_sip_fields', body).hidden = !this.checked; };
      const clearSipCalc = changedId => {
        const hadCalc = !!sipCalc || !!h.sipInstallment;
        if (sipCalc && changedId !== 'f_units' && +g('f_units') === sipCalc.units) $('#f_units', body).value = '';
        sipCalc = null;
        delete h.sipInstallment; delete h.sipNav; delete h.sipNavDate;
        if (hadCalc) {
          const result = $('#f_sipresult', body);
          if (result) result.textContent = 'Inputs changed; calculate the SIP units again to update them.';
        }
      };
      bindSearch(body, q => {
        return mfSearchText(q).then(t => {
          return JSON.parse(t).slice(0, 40).map(x => { return { title: x.schemeName, sub: `Code ${x.schemeCode}`, data: x }; });
        });
      }, x => {
        clearSipCalc('f_code');
        $('#f_code', body).value = x.schemeCode; $('#f_name', body).value = x.schemeName;
        fetchNav(String(x.schemeCode)).then(() => { saveCache(); preview(); }).catch(() => { });
      });
      ['f_code', 'f_inv', 'f_date', 'f_units'].forEach(id => {
        const input = $(`#${id}`, body);
        input.addEventListener('input', () => { clearSipCalc(id); });
      });
      $('#f_sipcalc', body).onclick = () => {
        const code = g('f_code');
        const amount = +g('f_inv');
        const date = g('f_date');
        if (!code) return toast('Pick a mutual fund scheme first');
        if (!(amount > 0)) return toast('Enter the SIP installment amount');
        if (!C.parseDate(date)) return toast('Enter the SIP installment date');
        if (date > istDayKey()) return toast('The SIP date cannot be in the future');
        const button = $('#f_sipcalc', body);
        const result = $('#f_sipresult', body);
        button.disabled = true;
        result.textContent = 'Fetching historical NAV…';
        httpGet(`https://api.mfapi.in/mf/${encodeURIComponent(code)}`).then(text => {
          if (!document.body.contains(body)) return;
          if (g('f_code') !== code || +g('f_inv') !== amount || g('f_date') !== date) throw new Error('Inputs changed while NAV was loading');
          const response = JSON.parse(text);
          const nav = C.parseMfNavOnOrBefore(response && response.data, date);
          if (!nav) throw new Error('No NAV is available on or before that date');
          const units = amount / nav.nav;
          if (!(units > 0) || !isFinite(units)) throw new Error('Could not calculate valid units');
          $('#f_units', body).value = String(units);
          sipCalc = { schemeCode: code, amount: amount, date: date, nav: nav.nav, navDate: nav.date, units: units };
          result.textContent = `NAV ${C.fmtNum(nav.nav, 4)} on ${C.fmtDate(nav.date)} · ${C.fmtNum(units, 6)} units calculated.`;
          preview();
        }).catch(e => {
          if (!document.body.contains(body)) return;
          result.textContent = `Historical NAV lookup failed: ${(e.message || 'unknown error')}`;
          toast(`Could not calculate SIP units: ${(e.message || 'historical NAV unavailable')}`);
        }).then(() => {
          if (document.body.contains(body)) button.disabled = false;
        });
      };
    }
    preview();
    $('#f_save', body).onclick = () => {
      h.memberId = g('f_member');
      if (type === 'stock') {
        const bse2 = String(g('f_bse') || '').trim();
        let sym2 = C.cleanSymbol(g('f_symbol'));
        if (sym2 !== h.symbol) h.symbolManual = true;
        h.bseCode = bse2;h.isin = String(g('f_isin2') || '').trim().toUpperCase();h.bseSymbol = C.cleanSymbol(g('f_bsesym') || '');
        if (!sym2 && /^\d{6}$/.test(bse2)) { sym2 = bse2; }
        h.symbol = sym2;h.exchange = /^\d{6}$/.test(sym2) ? 'BSE' : g('f_exch');h.name = g('f_name') || h.symbol;h.qty = +g('f_qty');h.avgPrice = +g('f_avg');h.buyDate = g('f_date');h.position = pos;h.status = g('f_status') || '';
        if (!h.symbol || !(h.qty > 0)) return toast('Symbol and quantity are required');
      } else if (type === 'mf') {
        const previousBaseInvested = isFinite(+h.sipBaseInvested) ? +h.sipBaseInvested : (+h.invested || 0);
        const previousUnits = +h.units || 0;
        const sipEntries = Array.isArray(h.sipContributions) ? h.sipContributions : [];
        const sipAddedAmount = sipEntries.reduce((sum, entry) => { return sum + (+entry.amount || 0); }, 0);
        const sipAddedUnits = sipEntries.reduce((sum, entry) => { return sum + (+entry.units || 0); }, 0);
        const enteredBaseAmount = +g('f_inv');
        const sipEnabled = $('#f_sip_active', body).checked;
        const hasSipAccounting = sipEnabled || isFinite(+h.sipBaseInvested) || sipEntries.length > 0;
        h.schemeCode = g('f_code');h.name = g('f_name');h.units = +g('f_units');h.invested = hasSipAccounting ? enteredBaseAmount + sipAddedAmount : enteredBaseAmount;h.buyDate = g('f_date');
        if (sipCalc && sipCalc.schemeCode === h.schemeCode && sipCalc.amount === h.invested && sipCalc.date === h.buyDate && sipCalc.units === h.units) {
          h.sipInstallment = true; h.sipNav = sipCalc.nav; h.sipNavDate = sipCalc.navDate;
        }
        h.sipActive = sipEnabled;
        if (h.sipActive) {
          if (!h.schemeCode) return toast('Choose the AMFI scheme code to enable automatic SIP units');
          h.sipAmount = +g('f_sip_amount');h.sipStartDate = g('f_sip_date');h.sipFrequency = g('f_sip_frequency');
          const durationText = g('f_sip_duration');
          const duration = durationText ? +durationText : 0;
          if (!(h.sipAmount > 0) || !C.parseDate(h.sipStartDate)) return toast('Enter a valid SIP amount and first SIP date');
          if (h.sipFrequency !== 'weekly' && h.sipFrequency !== 'monthly') return toast('Choose weekly or monthly SIP frequency');
          if (durationText && (!(duration >= 1) || duration > 1200 || Math.floor(duration) !== duration)) return toast('SIP duration must be 1–1,200 months, or blank for until stopped');
          h.sipDurationMonths = duration;
          if (!isFinite(+h.sipBaseInvested) || enteredBaseAmount !== previousBaseInvested) h.sipBaseInvested = enteredBaseAmount;
          if (!isFinite(+h.sipBaseUnits) || h.units !== previousUnits) h.sipBaseUnits = h.units - sipAddedUnits;
        } else if (hasSipAccounting) {
          h.sipBaseInvested = enteredBaseAmount;
          h.sipBaseUnits = h.units - sipAddedUnits;
        }
        h.folio = g('f_folio').replace(/\s+/g, '');if (!h.folio) delete h.folio;
        const mfb = (g('f_mfb') || '').trim();
        const mfbC = mfb ? (C.canonPlatform(mfb) || mfb) : '';
        if (mfbC && mfbC !== C.mfPlatform({ source: h.source }, member(h.memberId))) h.mfBroker = mfbC; else delete h.mfBroker; // empty or same as the folder = follow the folder
        const msv = MFC ? MFC.normCode(g('f_msid')) : '';if (msv && MFC.isMsCode(msv)) h.msId = msv; else if (!g('f_msid')) delete h.msId;
        if ((!h.schemeCode && !h.msId) || !(h.units > 0)) return toast('Scheme and units are required');
        if (h.msId && h.schemeCode) rememberMfCode(h.msId, h.schemeCode, h.name, 'user');
      } else if (type === 'fd') {
        h.bank = g('f_bank'); h.principal = +g('f_p'); h.rate = +g('f_rate'); h.startDate = g('f_start'); h.tenureMonths = +g('f_tm') || 0; h.tenureDays = +g('f_td') || 0; h.compounding = g('f_comp'); h.notes = g('f_notes'); h.fdNo = g('f_fdno'); h.nominee = (g('f_nominee') || '').trim(); h.maturityAmount = +g('f_mamt') || ''; h.remind = $('#f_rem', body).checked;
        h.maturityInstr = g('f_minstr'); if (!h.maturityInstr) delete h.maturityInstr;
        // 6.81: a principal worked out from the page's own maturity amount is marked as worked out, never passed off as printed
        if (!(h.principal > 0) && h.rate > 0 && h.maturityAmount > 0 && (h.tenureMonths || h.tenureDays)) { h.principal = Math.round(h.maturityAmount / C.fdAmountAt(1, h.rate, h.tenureMonths / 12 + h.tenureDays / 365, h.compounding || 'quarterly')); h.principalDerived = 1; }
        if (!h.compounding) h.compounding = 'quarterly';
        // 6.81: his rule - a detail missing never blocks the add. What could not be read stays blank and is named, so he
        // can fill it by hand; the FD card already lists what it needs to calculate.
        fdMissing = [];
        if (!(h.principal > 0)) fdMissing.push(bi('principal', 'मूलधन'));
        if (!(h.tenureMonths || h.tenureDays) && !(h.maturityAmount > 0)) fdMissing.push(bi('tenure', 'अवधि'));
        if (!h.bank) fdMissing.push(bi('institution', 'बैंक/कंपनी'));
        if (!h.startDate) fdMissing.push(bi('deposit date', 'जमा तारीख'));
        // 2.8.2: the FD goes under the holder's person (their FD folder, created when they have none)
        const fpid = g('f_person');
        if (!person(fpid)) return toast('Pick the holder (person) of this FD');
        h.memberId = g('f_member') && g('f_member') !== '__newfd' && member(g('f_member')) ? g('f_member') : ensureFdFolder(fpid);
        h.holderName = g('f_holder'); if (!h.holderName) delete h.holderName;
        h.bankShort = FdGroup.bankShort(h.bank);
        if (scanSt.aliasFor === fpid && h.holderName) addPersonAlias(fpid, h.holderName);
        if ($('#f_fdst', body)) {
          const fst = g('f_fdst');
          if (fst) { h.fdStatus = fst; h.closedDate = g('f_cdate') || h.closedDate || ((() => { const md = C.fdValue(h).maturityDate; return md ? isoDay(md) : C.isoDate(new Date()); }))(); }
          else { delete h.fdStatus; delete h.closedDate; }
        }
      } else {
        h.subtype = g('f_sub'); h.name = g('f_name'); h.invested = +g('f_inv') || 0; h.currentValue = g('f_cur') === '' ? '' : +g('f_cur'); h.date = g('f_date'); h.qty = g('f_qty') === '' ? '' : +g('f_qty'); h.notes = g('f_notes');
        if (!h.name && !h.invested) return toast('Add a name and amount');
      }
      // 6.31: a second buy of the same stock joins the holding already there, at the weighted average, unless "keep as a
      // separate lot" is ticked. Otherwise the list would show one lot's average while the app knew about two.
      let mergedInto = null;
      let dupUnknown = false;
      let fdMissing = [];
      if (type === 'stock' && isNew && !sepLot && h.qty > 0 && h.avgPrice > 0) {
        const ex = blendTarget(C.cleanSymbol(h.symbol), h.exchange, h.memberId, h.position);
        if (ex && +ex.qty > 0 && +ex.avgPrice > 0) {
          const q1 = +ex.qty, p1 = +ex.avgPrice, nq = q1 + h.qty;
          ex.avgPrice = Math.round((q1 * p1 + h.qty * h.avgPrice) / nq * 10000) / 10000;
          ex.qty = nq;
          if (+ex.invested > 0) ex.invested = Math.round(ex.qty * ex.avgPrice * 100) / 100;
          if (h.buyDate && (!ex.buyDate || h.buyDate < ex.buyDate)) ex.buyDate = h.buyDate;
          ['isin', 'bseCode', 'bseSymbol'].forEach(k => { if (!ex[k] && h[k]) ex[k] = h[k]; });
          if (!ex.name && h.name) ex.name = h.name;
          mergedInto = ex;
        }
      }
      // 6.81: a receipt scanned twice must not become two FDs. The deposit number identifies it; a receipt with no
      // number is identified by company + principal + deposit date. Nothing is merged or overwritten - he is shown the
      // FD that is already there, because a duplicate he never notices is worse than a missing one.
      if (type === 'fd' && isNew && !h.renewedFrom) {
        const dup = C.fdDuplicateIn(S.holdings, h);
        dupUnknown = !dup && C.fdDupUnknown(h, S.holdings);
        if (dup) {
          while (sheetStack.length) closeTop();
          const what = [dup.bank || 'FD', dup.fdNo ? '#' + dup.fdNo : '', (+dup.principal > 0 ? C.fmtINR(dup.principal, 0) : ''), dup.startDate ? C.fmtDate(dup.startDate) : ''].filter(Boolean).join(' · ');
          picker(bi('This FD is already in the app: ' + what + '. Nothing was added.', 'यह FD ऐप में पहले से है: ' + what + '। कुछ नहीं जोड़ा गया।'),
            [{ label: bi('Open the existing FD', 'मौजूदा FD खोलें'), value: true }, { label: bi('Close', 'बंद करें'), value: false }],
            v => { if (v) openHolding(dup.id); });
          render(true);
          return;
        }
      }
      const i = S.holdings.findIndex(x => { return x.id === h.id; });
      if (i >= 0) S.holdings[i] = h; else if (!mergedInto) S.holdings.push(h);
      save();
      while (sheetStack.length) closeTop();
      let after = (isNew ? bi('Added', 'जोड़ा गया') : bi('Saved', 'सहेजा गया'));
      if (type === 'fd' && fdMissing.length) after += ' · ' + bi('still blank: ' + fdMissing.join(', '), 'अभी खाली: ' + fdMissing.join(', '));
      if (type === 'fd' && dupUnknown) after += ' · ' + bi('could not check for a duplicate: no deposit number, and the company, amount or date is missing', 'डुप्लीकेट की जाँच नहीं हो सकी: जमा संख्या नहीं है, और कंपनी, रकम या तारीख में से कुछ नहीं है');
      toast(mergedInto ? bi('Added · now ' + C.fmtNum(mergedInto.qty, 4) + ' sh at average ' + C.fmtINR(mergedInto.avgPrice), 'जोड़ा गया · अब ' + C.fmtNum(mergedInto.qty, 4) + ' शेयर, औसत ' + C.fmtINR(mergedInto.avgPrice)) : after);
      render(true);
      if (type === 'mf' && h.sipActive) processMfSips(true);
      if (type === 'stock' || type === 'mf') refreshAll();
      if (type === 'fd') saveFdDocs(h, scanSt.files).then(() => { notifyDueFds(); });
      if (type === 'fd' && h.renewedFrom) { const oldFd = S.holdings.filter(o => { return o.id === h.renewedFrom; })[0]; if (oldFd && isNew) { oldFd.renewedTo = h.id; if (!C.fdInactive(oldFd)) { oldFd.fdStatus = 'renewed'; oldFd.closedDate = h.startDate; } save(); render(true); }
        // 2.8.3: gentle nudge when the bank was told to auto-renew but no renewal advice copy is attached
        if (isNew && !scanSt.files.length && !(h.renewalDocIds || []).length) setTimeout(() => { toast((oldFd && oldFd.maturityInstr === 'renew' ? 'Auto-renewed FD saved. ' : 'Renewed FD saved. ') + 'When the bank sends the renewal advice, attach it with 📎 on the FD.'); }, 1800); }
      if (type === 'fd' && h.fdStatus === 'renewed' && prevFdStatus !== 'renewed' && !h.renewedTo && !isNew) confirmBox('Add the renewed FD now? (same bank and folder, principal = maturity value)', () => { openRenewedFd(h.id); });
    };
    if ($('#f_del', body)) $('#f_del', body).onclick = () => { deleteHolding(h); };
  }, '', { size: 'form' });
}

// ---------------- folders (accounts) ----------------
function memberForm(m, onSaved, presetPerson) {
  const isNew = !m;
  m = m ? Object.assign({}, m) : { id: C.uid(), name: '', relation: '', color: Charts.PALETTE[S.members.length % Charts.PALETTE.length], personId: presetPerson || personFilter || '', kind: 'demat', broker: '' };
  openSheet(isNew ? 'Add folder / account' : 'Edit folder', body => {
    let x = fld('Main name (person / entity)', `<select id="m_person"><option value="">— choose —</option>${(S.persons || []).map(p => { return `<option value="${esc(p.id)}"${(m.personId === p.id ? ' selected' : '')}>${esc(p.name)}${(p.entity && p.entity !== 'Individual' ? ` (${esc(p.entity)})` : '')}</option>`; }).join('')}<option value="__new">+ New person / entity…</option></select>`);
    x += `<div class="grid2">${fld('Type', `<select id="m_kind">${KINDS.map(k => { return `<option value="${k[0]}"${(m.kind === k[0] ? ' selected' : '')}>${k[1]}</option>`; }).join('')}</select>`)}${fld('Broker / institution', inp('m_broker', m.broker, 'text', 'list="brokerList2" placeholder="Angel One, Zerodha, CAMS, SBI…"'))}</div>`;
    x += `<datalist id="brokerList2">${C.brokerLabels().map(b => { return `<option value="${esc(b)}">`; }).join('')}</datalist>`;
    x += fld('Sub-folder name', inp('m_name', m.name, 'text', 'placeholder="e.g. Meera Devi Sharma Kotak"'));
    x += fld('Colour', `<div class="swatches">${Charts.PALETTE.map(c => { return `<button type="button" data-c="${c}" class="sw${(m.color === c ? ' on' : '')}" style="background:${c}"></button>`; }).join('')}</div>`);
    x += `<div id="m_dm">${(m.kind !== 'fd' && m.kind !== 'other' ? dematFieldsHtml(m) : '')}</div>`;
    x += `<button class="btn block" id="m_save">${(isNew ? 'Add folder' : 'Save')}</button>`;
    if (!isNew && S.members.length > 1) x += '<button class="btn danger block mt" id="m_del">Remove folder</button>';
    body.innerHTML = x;
    let autoName = isNew;
    function suggest() {
      if (!autoName) return;
      const p = person($('#m_person', body).value);
      const b = $('#m_broker', body).value.trim();
      const k = $('#m_kind', body).value;
      $('#m_name', body).value = (p ? p.name : '') + (p ? ' · ' : '') + (b || kindLabel(k).replace(/ \/.*| \(.*/, ''));
    }
    $('#m_name', body).oninput = () => { autoName = false; };
    $('#m_broker', body).oninput = suggest; $('#m_kind', body).onchange = function () {
    suggest();
    const k = this.value;
    const box = $('#m_dm', body);
    if ((k === 'fd' || k === 'other') !== !box.innerHTML) { box.innerHTML = k === 'fd' || k === 'other' ? '' : dematFieldsHtml(m); bindDematFields(body); }
  };
    bindDematFields(body);
    $('#m_person', body).onchange = function () {
      if (this.value === '__new') { const sel = this; sel.value = ''; personForm(null, np => { closeTop(); memberForm(Object.assign(m, { personId: np.id, name: $('#m_name', body) ? $('#m_name', body).value : '' }), onSaved); }); return; }
      suggest();
    };
    $$('[data-c]', body).forEach(b => { b.onclick = () => { m.color = b.getAttribute('data-c'); $$('[data-c]', body).forEach(o => { o.classList.toggle('on', o === b); }); }; });
    if (isNew && m.personId) suggest();
    $('#m_save', body).onclick = () => {
      m.personId = $('#m_person', body).value; m.kind = $('#m_kind', body).value; m.broker = $('#m_broker', body).value.trim(); m.name = $('#m_name', body).value.trim();
      applyDemat(m, readDematFields(body));
      if (!m.personId) return toast('Choose the person / entity this folder belongs to');
      if (!m.name) return toast('Enter a folder name');
      const pp = person(m.personId); if (pp) { delete pp.suggested; m.relation = pp.relation || ''; if (!m.fromName) m.fromName = pp.name; }
      const i = S.members.findIndex(o => { return o.id === m.id; });
      if (i >= 0) S.members[i] = m; else S.members.push(m);
      save(); closeTop(); render(true); renderDrawerScope(); toast('Saved');
      if (onSaved) onSaved(m);
    };
    if ($('#m_del', body)) $('#m_del', body).onclick = () => { closeTop(); deleteFolderFlow(m.id); };
  }, '', { size: 'form' });
}
