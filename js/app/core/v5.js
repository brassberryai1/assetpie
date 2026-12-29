/* MarketPulse Pro · 5.01: who is buying / selling (promoters, FIIs, DIIs), goals, watchlist notes, earnings dates, tax estimate,
 * backgrounds and the quick card. On demand (group 'v5'). Pure maths is in js/v5.js (V5). Goals and notes live in S.settings.v5
 * so they sync and go into backups with the rest. */
'use strict';
function v5cfg() { S.settings = S.settings || {}; const c = S.settings.v5 = S.settings.v5 || {}; c.goals = c.goals || []; c.notes = c.notes || {}; c.sh = c.sh || {}; return c; }
function v5lim() { const l = v5cfg().sh; return { promoter: +l.promoter || V5.SH_LIMITS.promoter, fii: +l.fii || V5.SH_LIMITS.fii, dii: +l.dii || V5.SH_LIMITS.dii }; }
function v5stocks(rows) {
  const seen = {}, out = [];
  (rows || plusRows()).forEach(r => {
    const h = r.h; if (!h || h.type !== 'stock' || !h.symbol || (h.exchange && h.exchange !== 'NSE') || seen[h.symbol] || C.soldOut(h)) return;
    seen[h.symbol] = 1; out.push({ sym: h.symbol, name: C.stockLabel(h), value: (r.m && r.m.value) || 0 });
  });
  return out.sort((a, b) => { return b.value - a.value; });
}
function v5pct(v) { return isFinite(v) ? v.toFixed(2) + '%' : '—'; }
function v5d(v) { return isFinite(v) ? `<span class="${cls(v)}">${v > 0 ? '+' : ''}${v.toFixed(2)}</span>` : '<span class="muted">—</span>'; }
function v5shRows(list) {
  return list.map(s => {
    const c = CACHE.sh && CACHE.sh[s.sym];
    const ch = c && c.d ? V5.shChanges(c.d, v5lim()) : null;
    return { s: s, ch: ch, loaded: !!c, ts: c ? c.ts : 0 };
  });
}
function v5shSeenKey(r) { return r.s.sym + ':' + r.ch.q; }
function v5shNew(rows) {
  const seen = v5cfg().sh.seen || {};
  return rows.filter(r => { return r.ch && r.ch.flags.length && !seen[v5shSeenKey(r)]; });
}
function openShWatch() {
  openSheet('Who is buying and selling', body => {
    const list = v5stocks();
    function draw() {
      const rows = v5shRows(list);
      const miss = rows.filter(r => { return !r.loaded; }).length;
      const flagged = rows.filter(r => { return r.ch && r.ch.flags.length; }).sort((a, b) => { return b.ch.score - a.ch.score; });
      const rest = rows.filter(r => { return r.ch && !r.ch.flags.length; });
      const lim = v5lim();
      let x = `<div class="card soft"><b>Promoters, FIIs and DIIs in your ${list.length} stocks</b><div class="hint">Each company files its shareholding pattern with NSE and BSE once a quarter, up to 21 days after the quarter ends. So this is never live: it shows the last filed quarter against the one before. A flag means a holder moved by at least ${lim.promoter} pts (promoters), ${lim.fii} pts (FIIs) or ${lim.dii} pts (DIIs).</div></div>`;
      if (!list.length) { body.innerHTML = x + '<p class="hint">Add NSE stocks to see their shareholding.</p>'; return; }
      x += `<div class="row gap mt"><button type="button" class="btn" id="v5shLoad">${miss ? `Load ${miss} stock${miss > 1 ? 's' : ''}` : 'Refresh all'}</button><span class="muted small" id="v5shProg"></span>${flagged.length ? '<button type="button" class="btn ghost" id="v5shSeen">Mark as seen</button>' : ''}</div>`;
      if (flagged.length) {
        x += '<div class="section-title">Moved this quarter</div>';
        flagged.forEach(r => { x += v5shCard(r, true); });
      } else if (rows.some(r => { return r.ch; })) x += '<div class="card soft mt">No big moves in the stocks loaded so far.</div>';
      if (rest.length) { x += '<div class="section-title">Steady</div><div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Stock</th><th class="num">Promoter</th><th class="num">FII</th><th class="num">DII</th></tr></thead><tbody>' + rest.map(r => { return `<tr><td>${esc(r.s.name)}<br><small class="muted">${esc(r.ch.q)}</small></td><td class="num">${v5pct(r.ch.promoter)}<br>${v5d(r.ch.dPromoter)}</td><td class="num">${v5pct(r.ch.fii)}<br>${v5d(r.ch.dFii)}</td><td class="num">${v5pct(r.ch.dii)}<br>${v5d(r.ch.dDii)}</td></tr>`; }).join('') + '</tbody></table></div></div>'; }
      const none = rows.filter(r => { return r.loaded && !r.ch; });
      if (none.length) x += `<p class="hint">No pattern found for: ${none.map(r => { return esc(r.s.name); }).join(', ')}. ETFs, new listings and some BSE-only names have none.</p>`;
      x += '<p class="hint">Source: screener.in, which copies the quarterly filings made to NSE and BSE. Promoter pledge: no free source gives it reliably, so it is not shown. FII and DII figures can jump when the exchanges change how they classify holders. Not advice.</p>';
      x += `<details class="mt"><summary>Alert limits</summary><div class="row gap mt"><label class="small">Promoter pts <input type="number" step="0.1" min="0.1" id="v5lp" value="${lim.promoter}" style="width:64px"></label><label class="small">FII pts <input type="number" step="0.1" min="0.1" id="v5lf" value="${lim.fii}" style="width:64px"></label><label class="small">DII pts <input type="number" step="0.1" min="0.1" id="v5ld" value="${lim.dii}" style="width:64px"></label></div></details>`;
      body.innerHTML = x;
      const bl = $('#v5shLoad', body);
      if (bl) bl.onclick = () => {
        bl.disabled = true; let n = 0; const todo = list.filter(s => { return !miss || !(CACHE.sh && CACHE.sh[s.sym]); });
        pool(todo.length ? todo : list, 1, s => { return loadShareholding(s.sym, !miss).catch(() => { }).then(() => { n++; const p = $('#v5shProg', body); if (p) p.textContent = n + ' / ' + (todo.length || list.length); }); }).then(() => { if (document.body.contains(body)) draw(); homeV5(); });
      };
      const sn = $('#v5shSeen', body);
      if (sn) sn.onclick = () => { const c = v5cfg(); c.sh.seen = c.sh.seen || {}; flagged.forEach(r => { c.sh.seen[v5shSeenKey(r)] = 1; }); save(); toast('Marked as seen'); draw(); homeV5(); };
      [['v5lp', 'promoter'], ['v5lf', 'fii'], ['v5ld', 'dii']].forEach(p => { const el = $('#' + p[0], body); if (el) el.onchange = () => { const v = parseFloat(el.value); if (v > 0) { v5cfg().sh[p[1]] = v; save(); draw(); homeV5(); } }; });
    }
    draw();
  });
}
function v5shCard(r, big) {
  const c = r.ch;
  return `<div class="card"><div class="row between"><b>${esc(r.s.name)}</b><span class="muted small">${esc(c.prevQ)} → ${esc(c.q)}</span></div><div class="flags mt">${c.flags.map(f => { return `<span class="badge ${f.bad ? 'neg' : 'pos'}">${esc(f.t)}</span>`; }).join(' ')}</div><div class="muted small mt">Promoter ${v5pct(c.promoter)} (${isFinite(c.dPromoter) ? (c.dPromoter > 0 ? '+' : '') + c.dPromoter.toFixed(2) : '—'}) · FII ${v5pct(c.fii)} (${isFinite(c.dFii) ? (c.dFii > 0 ? '+' : '') + c.dFii.toFixed(2) : '—'}) · DII ${v5pct(c.dii)} (${isFinite(c.dDii) ? (c.dDii > 0 ? '+' : '') + c.dDii.toFixed(2) : '—'})</div></div>`;
}
// ---------- goals ----------
function goalValue() { return C.summarize(S, ctx(), scopeOpts()).value; }
function openGoals() {
  openSheet('Goals', body => {
    function draw() {
      const c = v5cfg(), v = goalValue(), now = Date.now();
      let x = '<div class="card soft"><div class="hint">Set a target and a date. The bar counts everything in the folders you are viewing. The monthly amount is what you would still need to add. The second number assumes your money grows 10% a year, which is a guess, not a promise.</div></div>';
      c.goals.forEach(g => {
        const p = V5.goalPlan(g, v, now);
        x += `<div class="card"><div class="row between"><b>${esc(g.name)}</b><button type="button" class="btn ghost sm" data-gdel="${esc(g.id)}">Remove</button></div><div class="plus-bar"><div class="row between"><span>${C.fmtINR(v, 0)} of ${C.fmtINR(g.target, 0)}</span><b>${p.pct.toFixed(0)}%</b></div><div class="prog"><i class="${p.status === 'overdue' ? 'warn' : ''}" style="width:${p.pct}%"></i></div></div><div class="muted small">By ${esc(g.date)} · ${p.status === 'done' ? 'Reached 🎉' : (p.status === 'overdue' ? 'Date passed, ' + C.fmtINR(p.gap, 0) + ' short' : p.months + ' months left · add about ' + C.fmtINR(p.flat, 0) + ' a month, or ' + C.fmtINR(p.grow, 0) + ' a month if it grows 10% a year')}</div></div>`;
      });
      x += '<div class="section-title">New goal</div><div class="card"><input id="gN" placeholder="Name, e.g. Daughter\'s wedding" maxlength="40" style="width:100%"><div class="row gap mt"><input id="gT" type="number" inputmode="numeric" placeholder="Target amount ₹" style="flex:1"><input id="gD" type="date" style="flex:1"></div><button type="button" class="btn mt" id="gAdd">Add goal</button></div>';
      body.innerHTML = x;
      $$('[data-gdel]', body).forEach(b => { b.onclick = () => { c.goals = c.goals.filter(g => { return g.id !== b.getAttribute('data-gdel'); }); save(); draw(); homeV5(); }; });
      $('#gAdd', body).onclick = () => {
        const name = $('#gN', body).value.trim(), t = +$('#gT', body).value, d = $('#gD', body).value;
        if (!name || !(t > 0) || !d) return toast('Fill the name, amount and date');
        c.goals.push({ id: 'g' + Date.now().toString(36), name: name, target: t, date: d }); save(); draw(); homeV5();
      };
    }
    draw();
  });
}
// ---------- watchlist notes ----------
function wlSymbols() {
  let w = []; try { w = (JSON.parse(localStorage.getItem('fp_live_v1') || '{}').watch) || []; } catch (e) { }
  const held = v5stocks().map(s => { return s.sym; });
  const seen = {}; return held.concat(w.map(s => { return String(s).replace(/\.(NS|BO)$/i, ''); })).filter(s => { if (!s || seen[s]) return false; seen[s] = 1; return true; });
}
function openWlNotes() {
  openSheet('Notes: why I hold, when to sell', body => {
    function draw() {
      const c = v5cfg(); const syms = wlSymbols();
      let x = '<div class="card soft"><div class="hint">One line on why you bought and when you plan to sell. Your held stocks and your Live market watchlist are listed. Notes stay in your backup.</div></div>';
      if (!syms.length) x += '<p class="hint">Add stocks or star some in Live market first.</p>';
      syms.forEach(s => {
        const n = c.notes[s] || {};
        x += `<div class="card"><b>${esc(s)}</b><input class="mt" data-nw="${esc(s)}" placeholder="Why I bought" maxlength="160" value="${esc(n.why || '')}" style="width:100%"><input class="mt" data-ns="${esc(s)}" placeholder="Sell when…" maxlength="160" value="${esc(n.sell || '')}" style="width:100%"></div>`;
      });
      body.innerHTML = x;
      const upd = (s, k, v) => { const n = c.notes[s] = c.notes[s] || {}; n[k] = v.trim(); n.ts = Date.now(); if (!n.why && !n.sell) delete c.notes[s]; save(); };
      $$('[data-nw]', body).forEach(i => { i.onchange = () => { upd(i.getAttribute('data-nw'), 'why', i.value); }; });
      $$('[data-ns]', body).forEach(i => { i.onchange = () => { upd(i.getAttribute('data-ns'), 'sell', i.value); }; });
    }
    draw();
  });
}
// ---------- earnings dates ----------
function earningsRows(days) {
  const syms = {}; v5stocks().forEach(s => { syms[s.sym] = 1; });
  return V5.earningsAhead(evList(), syms, Date.now(), days);
}
function openEarnings() {
  openSheet('Results calendar', body => {
    function draw() {
      if (!CACHE.events) {
        body.innerHTML = '<div class="card soft"><b>Loading NSE calendar…</b></div>';
        ensureEvents().then(() => { if (CACHE.events) draw(); else body.innerHTML = '<p class="hint">Could not load the NSE calendar right now. Try again in a minute.</p>'; }, () => { body.innerHTML = '<p class="hint">Could not load the NSE calendar right now.</p>'; });
        return;
      }
      const ev = earningsRows(60);
      let x = '<div class="card soft"><div class="hint">Quarterly results dates NSE has announced for your stocks, next 60 days. Dates can move. Home shows a card when results are 3 days away or less.</div></div>';
      x += ev.length ? '<div class="card">' + ev.map(eventHtml).join('') + '</div>' : '<p class="hint">No results dates announced yet for your stocks in the next 60 days.</p>';
      body.innerHTML = x;
    }
    draw();
  });
}
// ---------- tax estimate ----------
function openTaxHelper() {
  openSheet('Capital gains (tax estimate)', body => {
    const fys = V5.fyList(S.holdings);
    let fy = fys[0] || '';
    function draw() {
      let x = '<div class="card soft"><div class="hint">Realised gains on stocks you sold in the app, for one financial year (April to March). Long term means held over 12 months, judged from the holding\'s oldest purchase date, so a stock bought in several lots can split differently. Mutual funds, F&amp;O and intraday are not included. The tax is an estimate with the rates shown. Check current rates and use a CA before filing.</div></div>';
      const pxLook = h => {
        const ys = (typeof C !== 'undefined' && C.yahooSymbol) ? C.yahooSymbol(h.symbol, h.exchange) : '';
        const q = (typeof CACHE !== 'undefined' && CACHE.quotes && ys) ? CACHE.quotes[ys] : null;
        return (q && +q.price > 0) ? +q.price : 0;
      };
      const hv = V5.taxHarvestCandidates(S.holdings, pxLook, fy);
      const m = hv.ltcgMeter;
      const meterHtml = `<div class="card mt"><div class="row between"><b>₹1.25L LTCG Exemption Meter</b><span class="hint">${m.pct}% used</span></div><div style="height:8px;border-radius:99px;background:var(--line);overflow:hidden;margin:8px 0"><div style="height:100%;width:${m.pct}%;background:${m.pct >= 100 ? 'var(--loss)' : 'var(--accent)'};border-radius:99px"></div></div><div class="row between"><span class="hint">Used: ${C.fmtINR(m.used, 0)} / ${C.fmtINR(m.exempt, 0)}</span><span class="hint">Free left: <b>${C.fmtINR(m.remaining, 0)}</b></span></div></div>`;
      const harvestHtml = hv.items.length
        ? `<div class="card mt"><div class="row between"><b>Tax-Loss Harvesting</b><span class="hint">Est. offset ${C.fmtINR(hv.totalOffset, 0)}</span></div><div class="hint" style="margin:4px 0 8px">Unrealised losses you could book before 31 March to offset realised gains (20% STCG / 12.5% LTCG).</div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Stock</th><th class="num">Loss</th><th>Term</th><th class="num">Est. saving</th></tr></thead><tbody>${hv.items.slice(0, 10).map(i => { return `<tr><td>${esc(i.name)}</td><td class="num ${cls(i.gain)}">${C.fmtINR(i.gain, 0)}</td><td>${i.term === 'long' ? 'Long' : (i.term === 'short' ? 'Short' : '?')}</td><td class="num">${C.fmtINR(i.offset, 0)}</td></tr>`; }).join('')}</tbody></table></div></div>`
        : '<div class="card mt"><div class="row between"><b>Tax-Loss Harvesting</b></div><div class="hint">No unrealised loss positions with a live price right now.</div></div>';
      if (!fys.length) { body.innerHTML = x + meterHtml + harvestHtml + '<p class="hint mt">No sales with a date yet. Record a sale on a holding and it shows here.</p>'; return; }
      const r = V5.taxReport(S.holdings, fy);
      x += `<div class="row gap mt">${fys.map(f => { return `<button type="button" class="btn ${f === fy ? '' : 'ghost'} sm" data-fy="${f}">FY ${f}</button>`; }).join('')}</div>`;
      x += `<div class="card mt"><div class="row between"><span>Short term gain</span><b class="${cls(r.st)}">${C.fmtINR(r.st, 0)}</b></div><div class="row between"><span>Long term gain</span><b class="${cls(r.lt)}">${C.fmtINR(r.lt, 0)}</b></div>${r.unknown ? `<div class="row between"><span>No purchase date (not counted)</span><b>${C.fmtINR(r.unknown, 0)}</b></div>` : ''}<div class="row between"><span>Long term tax-free limit</span><b>${C.fmtINR(r.rates.exempt, 0)}</b></div><div class="row between"><span>Estimated tax (${(r.rates.stcg * 100).toFixed(0)}% short, ${(r.rates.ltcg * 100).toFixed(1)}% long above the limit)</span><b>${C.fmtINR(r.tax, 0)}</b></div></div>`;
      x += meterHtml + harvestHtml;
      x += '<div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Sold</th><th>Stock</th><th class="num">Gain</th><th>Term</th></tr></thead><tbody>' + r.items.map(i => { return `<tr><td>${esc(i.date)}</td><td>${esc(i.name)}</td><td class="num ${cls(i.gain)}">${C.fmtINR(i.gain, 0)}</td><td>${i.term === 'long' ? 'Long' : (i.term === 'short' ? 'Short' : '?')}</td></tr>`; }).join('') + '</tbody></table></div></div>';
      body.innerHTML = x;
      $$('[data-fy]', body).forEach(b => { b.onclick = () => { fy = b.getAttribute('data-fy'); draw(); }; });
    }
    draw();
  });
}
// ---------- backgrounds ----------
const BGS = [['none', 'Plain (as before)', 'Your theme colour'], ['b1', 'BSE at night', 'Calm navy, gold bull and silver bear'], ['b2', 'Rain and mist', 'Moody street, bull and bear'], ['b3', 'BSE gates', 'Bronze bull and bear statues']];
function bgChoice() { try { return localStorage.getItem('fp_bg') || 'none'; } catch (e) { return 'none'; } }
function bgApply(id) {
  try { if (id === 'none') localStorage.removeItem('fp_bg'); else localStorage.setItem('fp_bg', id); } catch (e) { return; }
  const r = document.documentElement;
  if (id === 'none') { r.classList.remove('bgimg'); r.style.removeProperty('--bgimg'); } else { r.style.setProperty('--bgimg', `url(../img/bg-bse-${id.slice(1)}.webp)`); r.classList.add('bgimg'); }
}
function openBgPicker() {
  openSheet('App background', body => {
    function draw() {
      const cur = bgChoice();
      let x = '<p class="hint">' + bi('A dark picture behind the screens, with a dark layer on top so text stays readable. Your choice is remembered on this phone. Nothing is saved to your gallery or your files. It looks best with a dark theme.', 'स्क्रीन के पीछे एक गहरी तस्वीर, ऊपर एक गहरी परत ताकि लिखा हुआ पढ़ा जा सके। आपकी पसंद इसी फ़ोन पर याद रहती है। कुछ भी गैलरी या फ़ाइलों में सहेजा नहीं जाता। यह गहरे थीम के साथ सबसे अच्छा दिखता है।') + '</p><div class="cover-grid">';
      x += BGS.map(b => { return `<button type="button" class="cover-opt${cur === b[0] ? ' on' : ''}" data-bg="${b[0]}" aria-pressed="${cur === b[0]}">${b[0] === 'none' ? '<span class="cover-add">∅</span>' : `<img src="img/bg-thumb-${b[0].slice(1)}.webp" alt="" loading="lazy" decoding="async" width="144" height="258">`}<b>${esc(b[1])}</b><small>${esc(b[2])}</small></button>`; }).join('') + '</div>';
      body.innerHTML = x;
      $$('[data-bg]', body).forEach(b => { b.onclick = () => { bgApply(b.getAttribute('data-bg')); draw(); toast('Background set'); }; });
    }
    draw();
  });
}
// ---------- Home: quick card + alerts ----------
function v5IdxLine(sym, name) {
  const r = indexRows().filter(i => { return i.sym === sym; })[0];
  return r ? `<div><small>${name}</small><b>${C.fmtNum ? C.fmtNum(r.price, 0) : Math.round(r.price)}</b><small class="${cls(r.pct)}">${isFinite(r.pct) ? (r.pct > 0 ? '+' : '') + r.pct.toFixed(2) + '%' : ''}</small></div>` : `<div><small>${name}</small><b>—</b></div>`;
}
function homeV5(rows) {
  const slot = $('#v5Slot'); if (!slot) return;
  rows = rows || plusRows();
  const c = v5cfg(); let x = '';
  const day = rows.reduce((a, r) => { return a + ((r.m && isFinite(r.m.dayChange)) ? r.m.dayChange : 0); }, 0);
  x += `<div class="card tap v5-quick" data-v5="quick" role="button" tabindex="0"><div class="v5-q">${v5IdxLine('^BSESN', 'Sensex')}${v5IdxLine('^NSEI', 'Nifty')}<div><small>Today</small><b class="${cls(day)}">${(day > 0 ? '+' : '') + C.fmtShort(day)}</b></div></div></div>`;
  const stocks = v5stocks(rows); const shr = v5shRows(stocks); const nw = v5shNew(shr);
  if (nw.length) x += `<div class="card tap" data-v5="sh" role="button" tabindex="0"><h3>Holders moved <span class="badge warn">${nw.length} new</span></h3>${nw.slice(0, 3).map(r => { return `<div class="li-sub"><b>${esc(r.s.name)}</b> · ${esc(r.ch.flags[0].t)}${r.ch.flags.length > 1 ? ' +' + (r.ch.flags.length - 1) : ''}</div>`; }).join('')}<div class="muted small">Quarterly filings, ${esc(nw[0].ch.q)}. Tap for details.</div></div>`;
  else if (stocks.length && shr.some(r => { return !r.loaded; })) x += '<div class="card tap" data-v5="sh" role="button" tabindex="0"><h3>Promoters, FIIs, DIIs</h3><div class="muted small">Tap to load who is buying or selling your stocks.</div></div>';
  const er = CACHE.events ? earningsRows(3) : [];
  if (er.length) x += `<div class="card tap" data-v5="earn" role="button" tabindex="0"><h3>Results soon <span class="badge warn">${er.length}</span></h3>${er.slice(0, 3).map(eventHtml).join('')}</div>`;
  c.goals.slice(0, 2).forEach(g => { const p = V5.goalPlan(g, goalValue(), Date.now()); if (p) x += `<div class="card tap" data-v5="goals" role="button" tabindex="0"><h3>🎯 ${esc(g.name)}</h3><div class="plus-bar"><div class="prog"><i style="width:${p.pct}%"></i></div></div><div class="muted small">${p.pct.toFixed(0)}% of ${C.fmtShort(g.target)} · by ${esc(g.date)}</div></div>`; });
  slot.innerHTML = x; slot.hidden = !x;
  $$('[data-v5]', slot).forEach(n => {
    const go = () => { const k = n.getAttribute('data-v5'); if (k === 'sh') openShWatch(); else if (k === 'earn') openEarnings(); else if (k === 'goals') openGoals(); else if (window.setTab) setTab('reports'); };
    n.onclick = go; n.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
  });
  v5Notify(nw);
  v5Background(stocks);
}
// one phone notification per stock and quarter, only if notifications were already allowed in Price alerts
function v5Notify(nw) {
  if (!nw.length || !('Notification' in window) || Notification.permission !== 'granted' || !alertCfg().notify) return;
  const c = v5cfg(); c.sh.pushed = c.sh.pushed || {};
  const fresh = nw.filter(r => { return !c.sh.pushed[v5shSeenKey(r)]; });
  if (!fresh.length) return;
  fresh.forEach(r => { c.sh.pushed[v5shSeenKey(r)] = 1; });
  save();
  const title = `Holders moved in ${fresh.length} of your stocks`, opt = { body: fresh.slice(0, 3).map(r => { return r.s.name + ': ' + r.ch.flags[0].t; }).join('\n'), icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'sh-' + fresh[0].ch.q };
  if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) navigator.serviceWorker.getRegistration().then(reg => { if (reg) reg.showNotification(title, opt); else new Notification(title, opt); }).catch(() => { });
}
// once a day, in the background, fetch the shareholding of stocks not loaded this week (one at a time, about 40 at most)
function v5Background(stocks) {
  const c = v5cfg(); const day = istDayKey();
  if (c.sh.day === day || !stocks.length || typeof loadShareholdingTop !== 'function') return;
  const conn = navigator.connection || {}; if (conn.saveData) return;
  c.sh.day = day; save();
  setTimeout(() => { loadShareholdingTop(40).then(() => { homeV5(); }, () => { }); }, 6000);
}
