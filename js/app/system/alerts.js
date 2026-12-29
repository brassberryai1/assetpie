/* MarketPulse Pro · 4.21: price alerts (above / below a target on your stocks), the evening summary card and the
 * WhatsApp snapshot that lets the family's Instinct assistant watch prices and news for them.
 * Eager script (loaded with js/app/reminders.js); data lives in S.alerts on this device only. */
'use strict';
// ---------------- price alerts ----------------
function alerts() { if (!Array.isArray(S.alerts)) S.alerts = []; return S.alerts; }
function alertCfg() { const c = S.settings.priceAlert || (S.settings.priceAlert = { notify: false }); return c; }
function alertQuote(a) { const q = CACHE.quotes[C.yahooSymbol(a.symbol, a.exchange)]; return q && q.price ? q : null; }
// 4.29: an alert is a Target (sell-side, at or above), a Stop-loss (at or below) or a plain price alert (either way)
function alertKindOf(a) { return a.kind === 'target' || a.kind === 'stop' ? a.kind : (a.op === 'below' ? 'below' : 'above'); }
function alertKindText(a) { const k = alertKindOf(a); return k === 'target' ? '🎯 Target' : k === 'stop' ? '🛑 Stop-loss' : (k === 'below' ? '▼ at or below' : '▲ at or above'); }
function alertHit(a, price) { return a.op === 'below' ? price <= a.price : price >= a.price; }
function checkPriceAlerts() {
  const list = alerts(); if (!list.length) return;
  let changed = false;
  list.forEach(a => {
    const q = alertQuote(a);
    if (!q) return;
    const hit = alertHit(a, q.price);
    if (hit && !a.fired) {
      a.fired = Date.now(); a.firedPrice = q.price; changed = true;
      notifyAlert(a, q.price);
      toast(`${alertKindOf(a) === 'stop' ? 'Stop-loss hit' : alertKindOf(a) === 'target' ? 'Target hit' : 'Price alert'}: ${a.name} ${(a.op === 'below' ? 'fell to' : 'reached')} ${C.fmtINR(q.price, 2)}`);
    } else if (!hit && a.fired) { delete a.fired; delete a.firedPrice; changed = true; } // re-arm once the price moves back
  });
  if (changed) { save(); if (tab === 'dashboard' || tab === 'reminders') render(true); }
}
function notifyAlert(a, price) {
  const cfg = alertCfg();
  if (!cfg.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
  const title = `${alertKindOf(a) === 'stop' ? 'Stop-loss hit' : alertKindOf(a) === 'target' ? 'Target hit' : 'Price alert'}: ${a.name}`;
  const body = `${(a.op === 'below' ? 'At or below' : 'At or above')} your target ${C.fmtINR(a.price, 2)} · now ${C.fmtINR(price, 2)}`;
  const opt = { body: body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: `pa-${a.id}` };
  if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) navigator.serviceWorker.getRegistration().then(reg => { if (reg) reg.showNotification(title, opt); else new Notification(title, opt); }).catch(() => { });
  else try { new Notification(title, opt); } catch (e) { }
}
function heldAlertStocks() {
  const seen = {}; const out = [];
  S.holdings.forEach(h => {
    if (h.type !== 'stock' || !h.symbol || seen[h.symbol]) return;
    seen[h.symbol] = 1; out.push({ symbol: h.symbol, exchange: h.exchange || '', name: C.stockLabel(h) });
  });
  out.sort((a, b) => { return a.name.localeCompare(b.name); });
  return out;
}
function alertRowHtml(a) {
  const q = alertQuote(a);
  const fired = !!a.fired;
  return `<div class="al-row"><div class="al-tgt"><span class="al-sym">${esc(a.name)}</span> <small>${esc(a.symbol)}</small><small>${alertKindText(a)} <b>${C.fmtINR(a.price, 2)}</b>${(a.note ? ` · ${esc(a.note)}` : '')}</small></div><div class="al-now"><b class="${(fired ? 'al-fired' : '')}">${(q ? C.fmtINR(q.price, 2) : '—')}</b><small>${(fired ? `alerted ${timeAgoShort(a.fired)}` : (q ? 'last price' : 'price not loaded'))}</small></div><button type="button" class="icon-btn sm" data-aledit="${esc(a.id)}" aria-label="Edit alert">✏️</button></div>`;
}
function timeAgoShort(ts) {
  if (!ts) return '';
  const d = (Date.now() - ts) / 60000;
  if (d < 1) return 'just now';
  if (d < 60) return Math.round(d) + 'm ago';
  if (d < 1440) return Math.round(d / 60) + 'h ago';
  return Math.round(d / 1440) + 'd ago';
}
function alertsListHtml() {
  const list = alerts();
  if (!list.length) return '<p class="muted small">No price alerts yet. Add one and the app checks it whenever prices refresh, and can notify you.</p>';
  return list.map(alertRowHtml).join('');
}
// ---------------- 4.25: pattern alerts on the stocks you hold ----------------
// When a stock you hold gets a new candle, chart pattern, RSI or trend signal (a signal it did not have at the previous
// scan), a toast (and a phone notification when Price alerts > Phone notifications is on) tells you. Checked after every
// Signals scan. The first scan only records what is already there, so it does not flood you.
function patAlertsOn() { return S.settings.patAlerts !== false; }
function patKey(h) { return [h.k, h.ck || h.rk || h.ik || '', h.name].join('|'); }
function checkPatternAlerts() {
  if (!patAlertsOn() || !CACHE.sig) return;
  const seen = S.settings.patSeen || (S.settings.patSeen = {});
  const held = {}; S.holdings.forEach(h => { if (h.type === 'stock' && h.symbol && h.position !== 'short') held[C.yahooSymbol(h.symbol, h.exchange)] = h; });
  const fresh = []; let changed = false;
  Object.keys(held).forEach(y => {
    const e = CACHE.sig[y]; if (!e || !e.at || !Array.isArray(e.p)) return;
    const day = e.day || '';
    const cur = e.p.filter(p => { return p.bias === 'bull' || p.bias === 'bear'; }).map(patKey);
    const rec = seen[y];
    if (!rec) { seen[y] = { day: day, keys: cur, cur: cur }; changed = true; return; }
    let add;
    if (rec.day !== day) { add = cur.filter(k => { return (rec.cur || []).indexOf(k) < 0; }); seen[y] = { day: day, keys: cur.slice(), cur: cur }; changed = true; }
    else { add = cur.filter(k => { return rec.keys.indexOf(k) < 0; }); if (add.length) { rec.keys = rec.keys.concat(add); changed = true; } }
    add.forEach(k => { const hit = e.p.filter(p => { return patKey(p) === k; })[0]; if (hit) fresh.push({ t: Date.now(), y: y, label: C.stockLabel(held[y]), name: hit.name, bias: hit.bias, fam: hit.family || '' }); });
  });
  if (fresh.length) {
    const log = S.settings.patLog || (S.settings.patLog = []);
    fresh.forEach(f => { log.unshift(f); });
    if (log.length > 40) log.length = 40;
    changed = true;
    const first = fresh[0];
    toast(fresh.length === 1 ? `${first.label}: ${first.name} (${first.bias === 'bull' ? 'bullish' : 'bearish'})` : `${fresh.length} new signals on your stocks, e.g. ${first.label}: ${first.name}`);
    notifyPattern(fresh);
  }
  if (changed) { save(); if (tab === 'reminders') render(true); }
}
function notifyPattern(list) {
  const cfg = alertCfg();
  if (!cfg.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
  const title = list.length === 1 ? `New signal: ${list[0].label}` : `${list.length} new signals on your stocks`;
  const body = list.slice(0, 4).map(f => { return `${f.label}: ${f.name} (${f.bias === 'bull' ? 'bullish' : 'bearish'})`; }).join('\n');
  const opt = { body: body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'pat-' + Date.now().toString(36) };
  if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) navigator.serviceWorker.getRegistration().then(reg => { if (reg) reg.showNotification(title, opt); else new Notification(title, opt); }).catch(() => { });
  else try { new Notification(title, opt); } catch (e) { }
}
// ---------------- 7.169: stocks & MFs missing average/buy price ----------------
function missingAvgHoldings(holdings) {
  return (holdings || []).filter(h => {
    if (!h || (h.type !== 'stock' && h.type !== 'mf')) return false;
    const avg = +h.avgPrice || +h.buyPrice || +h.cost || +h.avgNav || 0;
    return !(avg > 0);
  });
}
function missingAvgCardHtml() {
  const list = missingAvgHoldings(typeof S !== 'undefined' && S.holdings);
  let x = `<details class="card alert-card reminder-glass"${list.length ? '' : ''}>`;
  x += `<summary class="row between" style="cursor:pointer;list-style:none"><h2 style="margin:0">⚠️ Missing average price</h2><span class="badge ${list.length ? 'warn' : 'pos'}">${list.length}</span></summary>`;
  if (!list.length) {
    x += '<div class="muted small mt">Every stock and mutual fund has an average buy price.</div>';
  } else {
    x += '<div class="hint mt">These holdings have no average / buy price yet, so P&amp;L cannot be calculated accurately. Tap one to edit.</div>';
    x += list.slice(0, 50).map(h => {
      const label = (typeof C !== 'undefined' && C.stockLabel && h.type === 'stock') ? C.stockLabel(h) : (h.name || h.symbol || 'Unnamed');
      const kind = h.type === 'mf' ? 'MF' : 'Stock';
      const qty = +h.qty || +h.units || 0;
      const qtyText = qty ? `${qty} ${h.type === 'mf' ? 'units' : 'qty'}` : 'no qty';
      return `<div class="al-row"><div class="al-tgt"><span class="al-sym">${esc(label)}</span> <small>${esc(kind)} · ${esc(qtyText)}</small></div><button type="button" class="btn ghost sm" data-missavg-edit="${esc(h.id || '')}" data-id="${esc(h.id || '')}">Edit price</button></div>`;
    }).join('');
    if (list.length > 50) x += `<div class="muted small mt">… and ${list.length - 50} more</div>`;
  }
  return x + '</details>';
}
function patternAlertsCardHtml() {
  const log = S.settings.patLog || [];
  let x = `<div class="card alert-card reminder-glass"><div class="row between"><div><h2 style="margin:0">🕯️ Pattern alerts</h2><div class="hint">A heads-up when a stock you hold gets a new candle, chart pattern, RSI or trend signal. Checked after every Signals scan, so open Signals once a day (it keeps scanning in the background after that).</div></div><label class="switch"><input type="checkbox" id="patAlertSw"${(patAlertsOn() ? ' checked' : '')} aria-label="Pattern alerts on or off"><span></span></label></div>`;
  if (log.length) x += log.slice(0, 6).map(f => { return `<div class="al-row"><div class="al-tgt"><span class="al-sym">${esc(f.label)}</span><small>${esc(f.name)} · ${esc(new Date(f.t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</small></div><span class="badge ${(f.bias === 'bull' ? 'pos' : 'neg')}">${(f.bias === 'bull' ? 'Bullish' : 'Bearish')}</span></div>`; }).join('');
  else x += '<div class="muted small mt">No new signals yet. The first scan only notes what is already there.</div>';
  return x + '</div>' + missingAvgCardHtml();
}
function bindAlertRows(root) {
  const ps = $('#patAlertSw', root); if (ps) ps.onchange = function () { S.settings.patAlerts = !!this.checked; save(); toast(this.checked ? 'Pattern alerts on' : 'Pattern alerts off'); };
  $$('[data-aledit]', root).forEach(b => { b.onclick = () => { const a = alerts().filter(x => { return x.id === b.getAttribute('data-aledit'); })[0]; if (a) openAlertForm(a); }; });
  $$('[data-missavg-edit]', root).forEach(b => { b.onclick = () => { const id = b.getAttribute('data-missavg-edit'); if (id && typeof openHolding === 'function') openHolding(id); }; });
  $$('[data-act="alertadd"]', root).forEach(b => { b.onclick = () => { openAlertPicker(); }; });
  $$('[data-act="alertset"]', root).forEach(b => { b.onclick = () => { openAlertSettings(); }; });
}
// dashboard card: only when there are alerts (or fired ones)
function priceAlertsCardHtml() {
  const list = alerts(); if (!list.length) return '';
  const fired = list.filter(a => { return a.fired; });
  const shown = (fired.length ? fired : list).slice(0, 4);
  let x = `<div class="card alert-card reminder-glass"><h3>🔔 Price alerts${(fired.length ? ` <span class="badge warn">${fired.length} hit</span>` : '')}</h3>`;
  x += shown.map(alertRowHtml).join('');
  x += `<div class="row gap wrap mt"><button type="button" class="btn ghost sm" data-act="openreminders">All alerts ›</button><button type="button" class="btn ghost sm" data-act="alertadd">+ New alert</button></div></div>`;
  return x;
}
function openAlertPicker() {
  const stocks = heldAlertStocks();
  const opts = stocks.map(s => { const q = CACHE.quotes[C.yahooSymbol(s.symbol, s.exchange)]; return { label: s.name, sub: s.symbol + (q && q.price ? ' · ' + C.fmtINR(q.price, 2) : ''), value: s.symbol }; });
  opts.push({ label: '✏️ Any other stock', sub: 'type the NSE / BSE symbol yourself', value: '__manual' });
  picker('Alert on which stock?', opts, v => {
    if (v === '__manual') return openAlertForm(null, true);
    const s = stocks.filter(x => { return x.symbol === v; })[0];
    openAlertForm({ symbol: s.symbol, exchange: s.exchange, name: s.name });
  });
}
function openAlertForm(a, manual) {
  const isNew = !a || !a.id;
  a = a || {};
  openSheet(isNew ? 'New alert' : 'Edit alert', body => {
    const q = a.symbol ? CACHE.quotes[C.yahooSymbol(a.symbol, a.exchange)] : null;
    let x = '';
    if (manual && isNew) x += `<div class="field"><label>Stock symbol (NSE)</label><input id="af_sym" class="input" placeholder="e.g. RELIANCE" autocapitalize="characters" spellcheck="false" value="${esc(a.symbol || '')}"></div>`;
    else x += `<div class="card soft"><b>${esc(a.name || a.symbol || '')}</b> <span class="muted small">${esc(a.symbol || '')}${(q && q.price ? ` · now ${C.fmtINR(q.price, 2)}` : '')}</span></div>`;
    const k0 = alertKindOf(a);
    x += `<div class="field"><label>What is this alert for?</label><div class="chips" id="af_op"><button type="button" class="chip${(k0 === 'target' ? ' on' : '')}" data-kind="target">🎯 Target (sell at or above)</button><button type="button" class="chip${(k0 === 'stop' ? ' on' : '')}" data-kind="stop">🛑 Stop-loss (at or below)</button><button type="button" class="chip${(k0 === 'above' ? ' on' : '')}" data-kind="above">▲ Price above</button><button type="button" class="chip${(k0 === 'below' ? ' on' : '')}" data-kind="below">▼ Price below</button></div></div>`;
    if (q && q.price) x += `<div class="chips" id="af_quick"><span class="muted small">Quick fill from ${C.fmtINR(q.price, 2)}:</span> ${[['+10%', 1.1, 'target'], ['+20%', 1.2, 'target'], ['−5%', .95, 'stop'], ['−10%', .9, 'stop']].map(z => { return `<button type="button" class="chip" data-mul="${z[1]}" data-k="${z[2]}">${z[0]}</button>`; }).join('')}</div>`;
    x += `<div class="field"><label>Price (₹)</label><input id="af_price" class="input" type="number" inputmode="decimal" min="0" step="any" placeholder="${(q && q.price ? q.price : 'e.g. 1500')}" value="${(a.price ? a.price : '')}"></div>`;
    x += `<div class="field"><label>Note (optional)</label><input id="af_note" class="input" placeholder="e.g. buy more below this" value="${esc(a.note || '')}"></div>`;
    x += `<div class="row gap wrap mt"><button type="button" class="btn" id="af_save">${(isNew ? 'Add alert' : 'Save')}</button>${(!isNew ? '<button type="button" class="btn danger ghost" id="af_del">Delete</button>' : '')}</div>`;
    x += '<p class="hint">Checked whenever prices refresh while the app is open. For alerts even when the app is closed, share your portfolio snapshot with Instinct on WhatsApp (Alerts screen) and it watches for you.</p>';
    body.innerHTML = x;
    let kind = k0;
    const setKind = k => { kind = k; $$('#af_op .chip', body).forEach(x2 => { x2.classList.toggle('on', x2.getAttribute('data-kind') === k); }); };
    $$('#af_op .chip', body).forEach(b => { b.onclick = () => { setKind(b.getAttribute('data-kind')); }; });
    $$('#af_quick [data-mul]', body).forEach(b => { b.onclick = () => { setKind(b.getAttribute('data-k')); $('#af_price', body).value = (q.price * +b.getAttribute('data-mul')).toFixed(2); }; });
    $('#af_save', body).onclick = () => {
      const price = +($('#af_price', body).value || 0);
      if (!(price > 0)) return toast('Enter a target price');
      const sym = manual && isNew ? ($('#af_sym', body).value || '').trim().toUpperCase() : a.symbol;
      if (!sym) return toast('Enter a stock symbol');
      const rec = isNew ? { id: 'al' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), symbol: sym, exchange: a.exchange || '', name: a.name || sym } : a;
      rec.kind = kind; rec.op = (kind === 'stop' || kind === 'below') ? 'below' : 'above'; rec.price = price; rec.note = ($('#af_note', body).value || '').trim();
      delete rec.fired; delete rec.firedPrice;
      if (isNew) alerts().push(rec);
      save(); closeTop(); render(true); toast(isNew ? 'Alert added' : 'Alert saved'); checkPriceAlerts();
    };
    const del = $('#af_del', body);
    if (del) del.onclick = () => { S.alerts = alerts().filter(x => { return x.id !== a.id; }); save(); closeTop(); render(true); toast('Alert deleted'); };
  }, '', { size: 'form' });
}
function openAlertSettings() {
  openSheet('Price alerts', body => {
    function draw() {
      const cfg = alertCfg();
      const perm = ('Notification' in window) ? Notification.permission : 'unsupported';
      let x = `<div class="row between toggle-row"><div><b>Phone notifications</b><div class="hint">${(perm === 'denied' ? 'Blocked in browser settings. Allow notifications for this site to use it.' : (perm === 'unsupported' ? 'Not supported in this browser.' : 'Shown when a target is hit while you use the app. Install the app for best results.'))}</div></div><label class="switch"><input type="checkbox" id="pa_nt"${(cfg.notify && perm === 'granted' ? ' checked' : '')}${(perm === 'denied' || perm === 'unsupported' ? ' disabled' : '')}><span></span></label></div>`;
      x += `<div class="section-title">Alerts · ${alerts().length}</div><div class="alert-card">${alertsListHtml()}</div>`;
      x += '<button type="button" class="btn block mt" data-act="alertadd">+ New price alert</button>';
      body.innerHTML = x;
      $('#pa_nt', body).onchange = function () {
        const on = this.checked;
        if (!on) { cfg.notify = false; save(); return; }
        Notification.requestPermission().then(p => { cfg.notify = p === 'granted'; save(); draw(); toast(p === 'granted' ? 'Notifications on' : 'Notifications not allowed'); });
      };
      bindAlertRows(body);
    }
    draw();
  }, '', { size: 'form' });
}
// ---------------- evening summary ----------------
function dayWord421() { return (new Date()).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }); }
function eveningSummaryData() {
  const t = summarizeForRender(scopeOpts());
  const agg = A.aggregateStocks(t.rows, CACHE.quotes, CACHE.stats).filter(a => { return a.priceSource !== 'cost' && isFinite(a.dayPct); });
  const up = agg.slice().sort((a, b) => { return b.dayPct - a.dayPct; })[0];
  const dn = agg.slice().sort((a, b) => { return a.dayPct - b.dayPct; })[0];
  return { t: t, agg: agg, up: up && up.dayPct > 0 ? up : null, dn: dn && dn.dayPct < 0 ? dn : null };
}
function eveningSummaryText() {
  const d = eveningSummaryData();
  const t = d.t;
  const L = [];
  L.push(`${APP_NAME} · ${dayWord421()}`);
  L.push(`${isScoped() ? scopeName() : 'Family'} net worth: ${C.fmtINR(t.value, 0)}`);
  L.push(`Today: ${(t.dayChange >= 0 ? '+' : '')}${C.fmtINR(t.dayChange, 0)} (${C.fmtPct(t.dayChangePct)})`);
  L.push(`Total P&L: ${(t.pnl >= 0 ? '+' : '')}${C.fmtINR(t.pnl, 0)} (${C.fmtPct(t.pnlPct)}) on invested ${C.fmtINR(t.invested, 0)}`);
  if (d.up) L.push(`Top gainer: ${d.up.label || d.up.symbol} ${C.fmtPct(d.up.dayPct)}`);
  if (d.dn) L.push(`Top loser: ${d.dn.label || d.dn.symbol} ${C.fmtPct(d.dn.dayPct)}`);
  L.push(`— sent from ${APP_NAME}`);
  return L.join('\n');
}
function eveningSummaryCardHtml() {
  if (!S.holdings.length) return '';
  const d = eveningSummaryData();
  const t = d.t;
  let x = `<div class="card sum-card"><h3>🌇 Evening summary <span class="muted small">${esc(dayWord421())}</span></h3>`;
  x += `<div class="sum-line"><b>${C.fmtINR(t.value, 0)}</b> net worth · <span class="${cls(t.dayChange)}">${sgn(t.dayChange, C.fmtShort)} (${C.fmtPct(t.dayChangePct)})</span> today</div>`;
  x += `<div class="sum-line muted small">${(d.up ? `▲ ${esc(d.up.label || d.up.symbol)} ${C.fmtPct(d.up.dayPct)}` : 'No gainers today')}${(d.dn ? ` · ▼ ${esc(d.dn.label || d.dn.symbol)} ${C.fmtPct(d.dn.dayPct)}` : '')}</div>`;
  x += `<div class="row gap wrap mt"><button type="button" class="btn ghost sm" data-act="sumcopy">📋 Copy summary</button><button type="button" class="btn ghost sm" data-act="sumwa">🟢 Send on WhatsApp</button></div></div>`;
  return x;
}
function openShare(url) { if (window.Bridge && Bridge.openExternal) Bridge.openExternal(url); else window.open(url, '_blank', 'noopener'); }
function copyText(t, okMsg) {
  const done = () => { toast(okMsg || 'Copied'); };
  if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(done, () => { copyTextFallback(t); done(); });
  copyTextFallback(t); done();
}
function copyTextFallback(t) {
  const ta = document.createElement('textarea');
  ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); } catch (e) { }
  document.body.removeChild(ta);
}
// compact holdings snapshot so Instinct (WhatsApp assistant) can watch prices, results and dividends
function portfolioSnapshotText() {
  const t = summarizeForRender(scopeOpts());
  const L = [`${APP_NAME} portfolio snapshot · ${dayWord421()}`, `Net worth ${C.fmtINR(t.value, 0)} · invested ${C.fmtINR(t.invested, 0)} · ${S.holdings.length} holdings`, ''];
  const seen = {};
  const stocks = S.holdings.filter(h => { return h.type === 'stock' && h.symbol && !seen[h.symbol] && (seen[h.symbol] = 1); });
  stocks.slice(0, 80).forEach(h => {
    const p = person((member(h.memberId) || {}).personId);
    L.push(`${C.stockLabel(h)} (${h.symbol}) · ${(+h.qty || 0)} @ ${(+h.avgPrice || 0)}${(p ? ' · ' + p.name : '')}`);
  });
  if (stocks.length > 80) L.push(`… and ${stocks.length - 80} more stocks`);
  const mfN = S.holdings.filter(h => { return h.type === 'mf'; }).length;
  if (mfN) L.push(`Mutual funds: ${mfN} schemes (names in the app)`);
  L.push('', 'Please watch these for price alerts, results, dividends and big news, and message me on WhatsApp.');
  return L.join('\n');
}
function snapshotCardHtml() {
  return `<div class="card soft"><b>🟢 Alerts on WhatsApp from Instinct</b><div class="hint">Send your holdings list to Instinct once. It then watches prices, results, dividends and news for you and messages you on WhatsApp, even when this app is closed. The list leaves your phone only when you tap send.</div><div class="row gap wrap mt"><button type="button" class="btn sm" data-act="snapshare">Send snapshot on WhatsApp</button><button type="button" class="btn ghost sm" data-act="snapcopy">Copy snapshot</button></div></div>`;
}
function bindSummaryActs(root) {
  $$('[data-act="sumcopy"]', root).forEach(b => { b.onclick = () => { copyText(eveningSummaryText(), 'Summary copied'); }; });
  $$('[data-act="sumwa"]', root).forEach(b => { b.onclick = () => { openShare('https://wa.me/?text=' + encodeURIComponent(eveningSummaryText())); }; });
  $$('[data-act="snapshare"]', root).forEach(b => { b.onclick = () => { openShare('https://wa.me/?text=' + encodeURIComponent(portfolioSnapshotText())); }; });
  $$('[data-act="snapcopy"]', root).forEach(b => { b.onclick = () => { copyText(portfolioSnapshotText(), 'Snapshot copied'); }; });
}
