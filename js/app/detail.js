/* MarketPulse Pro · stock / fund sheet, stock detail, MF detail, cached price charts (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// ---------------- stock / fund sheet: totals + who holds how much, with chart / news / data in a second tab ----------------
function openStockSheet(hid, opts) {
  opts = opts || {};
  const h0 = S.holdings.filter(x => { return x.id === hid; })[0];
  if (!h0) return;
  let useScope = isScoped() && inScope(h0.memberId);
  let tabNow = opts.tab || gsTab;
  let detailEntry = null;
  let detailFor = null;
  openSheet(h0.type === 'stock' ? (C.cleanSymbol(h0.symbol) + (h0.name ? ` · ${h0.name}` : '')) : (h0.name || 'Mutual fund'), (body, entry) => {
    function current() {
      const keyOf = groupIndex();
      const k = keyOf[hid];
      const t = C.summarize(S, ctx(), useScope ? scopeOpts() : {});
      const g = buildGroups(t.rows.filter(r => { return keyOf[r.id] === k; }), keyOf)[0];
      if (!g && useScope) { useScope = false; return current(); }
      return g;
    }
    function draw() {
      if (!document.body.contains(body)) return;
      const g = current();
      if (!g) { body.innerHTML = '<div class="card empty">No holdings of this stock left.</div>'; return; }
      let x = '';
      if (isScoped()) x += `<div class="seg gs-scope"><button type="button" data-gscope="1" class="${(useScope ? 'on' : '')}">${esc(scopeName())}</button><button type="button" data-gscope="0" class="${(useScope ? '' : 'on')}">Whole family</button></div>`;
      x += `<div class="seg gs-tabs"><button type="button" data-gtab="holders" class="${(tabNow === 'holders' ? 'on' : '')}">👥 Who holds it</button><button type="button" data-gtab="details" class="${(tabNow === 'details' ? 'on' : '')}">📊 Chart, news &amp; data</button></div>`;
      x += sectorLineHtml(g.rep.h);
      x += '<div class="gs-pane"></div>';
      body.innerHTML = x;
      $$('[data-setsec]', body).forEach(b => { b.onclick = () => { setSectorFor(b.getAttribute('data-setsec'), draw); }; });
      $$('[data-gtab]', body).forEach(b => { b.onclick = () => { tabNow = gsTab = b.getAttribute('data-gtab'); detailFor = null; draw(); }; });
      $$('[data-gscope]', body).forEach(b => { b.onclick = () => { useScope = b.getAttribute('data-gscope') === '1'; draw(); }; });
      const pane = $('.gs-pane', body);
      if (tabNow === 'details') {
        detailEntry = {}; detailFor = g.repId;
        const hr = g.rep.h;
        if (g.type === 'stock') stockDetailInto(pane, detailEntry, hr, { group: g.rows.length > 1 || g.folders.length > 1 });
        else mfDetailInto(pane, detailEntry, hr, { group: g.rows.length > 1 });
        return;
      }
      pane.innerHTML = holdersHtml(g, useScope);
      $$('.bk-row[data-hid]', pane).forEach(n => { n.onclick = () => { const hh = S.holdings.filter(y => { return y.id === n.getAttribute('data-hid'); })[0]; if (!hh) return; if (hh.type === 'stock') openStockDetail(hh); else openMfDetail(hh); }; });
      $$('[data-gtab-go]', pane).forEach(b => { b.onclick = () => { tabNow = gsTab = 'details'; draw(); }; });
    }
    entry.refresh = () => {
      if (tabNow === 'details' && detailEntry && detailEntry.refresh && detailFor && document.body.contains(body) && $('.gs-pane', body)) { detailEntry.refresh(); return; }
      draw();
    };
    draw();
    if (h0.type === 'stock') ensureEvents();
  });
}
// 7.17: who holds how much, right under the "held by ..." line - one plain sentence when a single person holds it,
// and a small Holder | Qty | Value table when several do, person by person and folder by folder.
function holdersBriefHtml(g, unit, dec) {
  const rows = (g.rows || []).slice().sort((a, b) => { return (+b.value || 0) - (+a.value || 0); });
  if (!rows.length) return '';
  const who = r => { const p = personOf(r.memberId); return { name: (p && p.name) || r.member || 'Unassigned', color: (p && p.color) || '#999' }; };
  const qty = r => C.fmtNum(g.type === 'mf' ? (+r.h.units || 0) : (+r.h.qty || 0), dec);
  if (rows.length === 1) {
    const r = rows[0]; const w = who(r);
    return `<div class="gs-hbrief"><i class="dot" style="background:${esc(w.color)}"></i><span>Held by <b>${esc(w.name)}</b> in ${esc(r.member || 'a folder')}</span><b class="gs-hq">${qty(r)} ${unit}</b><b class="gs-hv">${C.fmtINR(+r.value || 0, 0)}</b></div>`;
  }
  const list = rows.map(r => {
    const w = who(r);
    return `<div class="gs-hrow"><span class="gs-hwho"><i class="dot" style="background:${esc(w.color)}"></i><b>${esc(w.name)}</b><small>${esc(r.member || '—')}</small></span><span class="gs-hq">${qty(r)} ${unit}</span><span class="gs-hv">${C.fmtINR(+r.value || 0, 0)}</span></div>`;
  }).join('');
  return `<div class="gs-holders"><div class="gs-hhead"><span>Holder</span><span>Qty</span><span>Value</span></div>${list}</div>`;
}
function holdersHtml(g, useScope) {
  const isMf = g.type === 'mf';
  const unit = isMf ? 'units' : 'shares';
  const dec = isMf ? 3 : 4;
  const q = g.quote || {};
  let x = `<div class="card gs-head"><div class="muted small">${(isMf ? `Scheme ${esc(g.rep.h.schemeCode || '—')}${(g.rep.h.msId ? ` · broker code ${esc(g.rep.h.msId)}` : '')}` : esc(g.label || g.symbol) + ' · ' + esc(g.exchanges.join(' + ')))}${(g.isin ? ` · ISIN ${esc(g.isin)}` : '')} · ${esc(useScope ? scopeName() : 'Whole family')}</div>`;
  if (!isMf && g.rep && g.rep.h) x += stockCodesHtml(g.rep.h, true);
  // 6.31: a short-only holding is not "0 shares long"; the badge and the net are the whole quantity line
  x += `<div class="gs-total">${(g.longQty || !g.shortQty ? `<b>${C.fmtNum(g.longQty, dec)}</b> <span>${unit}${(g.shortQty ? ' long' : '')}</span>` : '')}`;
  if (g.shortQty) x += ` <span class="badge short">SHORT ${C.fmtNum(g.shortQty, dec)}</span> <span class="muted small">net ${C.fmtNum(g.longQty - g.shortQty, dec)}${(g.longQty ? '' : ' ' + unit)}</span>`;
  x += `</div><div class="gs-held"><span class="pdots">${personDots(g)}</span>held by ${holdersText(g)}</div>`;
  x += holdersBriefHtml(g, unit, dec);
  // price line with source
  if (isMf) x += `<div class="gs-price"><b>NAV ${(g.hasPrice ? C.fmtNum(g.price, 4) : '—')}</b>${(q.date ? ` <span class="muted">as of ${esc(q.date)}, the latest published</span>` : '')} <span class="src">AMFI</span>${mfStarBadge(g.rep.h)}</div>`;
  // 7.41: units that cannot be right are said out loud. Every number on the screen adds up for them, so
  // nothing else looks broken: 9.055 units bought for 40,008 against a NAV of 193.64 cannot be true.
  if (isMf && g.hasPrice && g.price > 0 && isFinite(g.avg) && g.avg > 0 && (g.avg / g.price > 5 || g.price / g.avg > 5)) {
    const inv0 = +(g.exposure || 0);
    const should = inv0 / g.price;
    x += `<div class="card" style="border-left:3px solid #e0a03a;padding:10px 12px;margin:8px 0"><b>&#9888; Check the units of this holding</b>`
      + `<p class="hint" style="margin:4px 0 0">Average cost is ${C.fmtINR(g.avg)} a unit, but the NAV is ${C.fmtINR(g.price)}. `
      + `At this NAV ${C.fmtINR(inv0, 0)} buys about ${C.fmtNum(should, 3)} units, not ${C.fmtNum(g.longQty, 3)}. `
      + `Tap the folder row below to correct the units.</p></div>`;
  }
  else {
    x += `<div class="gs-price"><b>${(g.hasPrice ? C.fmtINR(g.price) : '—')}</b>`;
    // 6.31: today's move comes from the previous close or it says why it cannot be shown (never the entry price)
    const dmv = dayMoveHtml(g.rep.m) || dayWhyHtml(g.rep.m);
    if (dmv) x += ` ${dmv}`;
    x += ` ${(g.quote ? srcTag(g.quote) : '<span class="warn-t">No price yet: valued at cost</span>')}${(g.quote && (g.quote.src === 'yahoo' || !g.quote.src) ? ' <span class="muted small">may be ~15 min delayed</span>' : '')}${(g.quote && g.quote.stale ? ' <span class="warn-t small">last known (refresh failed)</span>' : '')}</div>`;
  }
  x += '<div class="stats gs-stats">';
  // 6.31: "Total value" is what the shares are worth now. A short row's contribution to net worth is its P&L, not its
  // market value, so for a group with a short the card shows the market value under its own name and the net-worth
  // figure beside it. A short holding's market value is never printed as a loss.
  const mvAll = (g.mv || 0) + (g.shortMv || 0);
  const hasLong = isFinite(g.avg), hasShort = isFinite(g.shortAvg);
  // 6.31: no row with a known day move means today's P&L is unknown, not ₹0
  const dayAny = g.rows.some(r => { return r.m && r.m.dayKnown; });
  x += `<div><small>${(g.shortQty ? 'Market value' : 'Total value')}</small><b>${C.fmtINR(mvAll, 0)}</b></div>`;
  x += `<div><small>${(g.shortQty && !g.longQty ? 'Exposure at entry' : 'Invested')}</small><b>${C.fmtINR(g.exposure, 0)}</b></div>`;
  x += `<div><small>Unrealised P&amp;L</small><b class="${cls(g.pnl)}">${sgn(g.pnl, v => { return C.fmtINR(v, 0); })} (${C.fmtPct(g.pnlPct)})</b></div>`;
  x += `<div><small>${dayWord()} P&amp;L</small><b class="${(dayAny ? cls(g.day) : 'muted')}">${(dayAny ? sgn(g.day, v => { return C.fmtINR(v, 0); }) : '—')}</b></div>`;
  x += `<div><small>${(hasLong ? 'Avg cost (weighted)' : (hasShort ? 'Avg sell price (weighted)' : 'Avg cost (weighted)'))}</small><b>${(hasLong ? C.fmtINR(g.avg, isMf ? 4 : 2) : (hasShort ? C.fmtINR(g.shortAvg, isMf ? 4 : 2) : '—'))}</b></div>`;
  x += `<div><small>${(g.shortQty && hasLong ? 'Avg sell price (short)' : 'Holders')}</small><b>${(g.shortQty && hasLong ? C.fmtINR(g.shortAvg) : holdersText(g))}</b></div>`;
  if (g.shortQty && g.longQty) x += `<div><small>Counts in net worth</small><b class="${cls(g.value)}">${sgn(g.value, v => { return C.fmtINR(v, 0); })}</b></div>`;
  x += '</div>';
  const byP = {};
  const order = [];
  g.rows.forEach(r => {
    const p = personOf(r.memberId);
    const pid = p ? p.id : '_none';
    if (!byP[pid]) { byP[pid] = { p: p, rows: [], longQty: 0, shortQty: 0, value: 0, pnl: 0, exposure: 0 }; order.push(pid); }
    const b = byP[pid];
    const qy = isMf ? (+r.h.units || 0) : (+r.h.qty || 0);
    b.rows.push(r);
    if (!isMf && r.h.position === 'short') b.shortQty += qy; else b.longQty += qy;
    b.value += r.value;b.pnl += r.pnl;b.exposure += isMf ? r.invested : r.m.exposure;
  });
  const pOrder = (S.persons || []).map(p => { return p.id; });
  order.sort((a, b) => { const d = byP[b].longQty - byP[a].longQty; if (d) return d; return pOrder.indexOf(a) - pOrder.indexOf(b); });
  if (g.longQty > 0 && order.length > 1) {
    x += `<div class="gs-bar">${order.filter(pid => { return byP[pid].longQty > 0; }).map(pid => { const b = byP[pid]; return `<i style="width:${(b.longQty / g.longQty * 100).toFixed(2)}%;background:${esc((b.p && b.p.color) || '#999')}" title="${esc((b.p ? b.p.name : 'Unassigned') + ' ' + (b.longQty / g.longQty * 100).toFixed(1) + '%')}"></i>`; }).join('')}</div>`;
    x += `<div class="gs-legend">${order.filter(pid => { return byP[pid].longQty > 0; }).map(pid => { const b = byP[pid]; return `<span><i class="dot" style="background:${esc((b.p && b.p.color) || '#999')}"></i>${esc(b.p ? b.p.name : 'Unassigned')} <b>${(b.longQty / g.longQty * 100).toFixed(1)}%</b></span>`; }).join('')}</div>`;
  }
  x += '</div>';
  // breakdown
  x += '<div class="card gs-bk"><h3>Who holds how much <span class="muted small">tap a folder to edit it</span></h3>';
  x += '<div class="bk-headrow"><span>Person / folder</span><span>Qty</span><span>Avg price</span><span>Invested</span><span>Value</span><span>P&amp;L</span><span>% of total</span></div>';
  order.forEach(pid => {
    const b = byP[pid];
    const p = b.p;
    const pct = g.longQty ? b.longQty / g.longQty * 100 : NaN;
    x += `<div class="bk-person"><div class="bk-ph"><i class="dot" style="background:${esc((p && p.color) || '#999')}"></i><div class="grow"><b>${esc(p ? p.name : 'Unassigned')}</b>${(p && p.entity && p.entity !== 'Individual' ? ` <span class="badge">${esc(p.entity)}</span>` : '')}<small>${b.rows.length}${(b.rows.length === 1 ? ' holding' : ' holdings')}${(p && p.relation ? ` · ${esc(p.relation)}` : '')}</small></div><div class="bk-pt"><b>${(b.longQty || !b.shortQty ? C.fmtNum(b.longQty, dec) + ' ' + (isMf ? 'u' : 'sh') : '')}${(b.shortQty ? ` <span class="badge short">SHORT ${C.fmtNum(b.shortQty, dec)}</span>` : '')}</b><small>${C.fmtINR(b.value, 0)}${(isFinite(pct) && b.longQty ? ` · ${pct.toFixed(1)}%` : '')}</small></div></div>`;
    b.rows.slice().sort((r1, r2) => { return r2.value - r1.value; }).forEach(r => {
      const m = member(r.memberId) || {};
      const short = !isMf && r.h.position === 'short';
      const qy = isMf ? (+r.h.units || 0) : (+r.h.qty || 0);
      const avg = isMf ? (qy ? r.invested / qy : NaN) : (+r.h.avgPrice || NaN);
      const inv = isMf ? r.invested : r.m.exposure;
      const val = isMf ? r.value : r.m.marketValue;
      const rp = short ? (g.shortQty ? qy / g.shortQty * 100 : NaN) : (g.longQty ? qy / g.longQty * 100 : NaN);
      const srcBits = [isMf ? (mfPlatformOf(r.h) ? `via ${mfPlatformOf(r.h)}` : 'Broker not set') : (m.broker || r.h.source || '')].filter(s => { return s && s !== 'Manual'; });
      if (isMf) srcBits.unshift(r.h.folio ? `Folio ${r.h.folio}` : 'Folio not added');
      if (!isMf) srcBits.push((r.h.exchange || 'NSE') + (/^\d{6}$/.test(C.cleanSymbol(r.h.symbol)) ? ` ${C.cleanSymbol(r.h.symbol)}` : ''));
      x += `<div class="bk-row${(short ? ' short' : '')}" data-hid="${esc(r.id)}"><div class="bk-f"><b>${esc(m.name || 'Unassigned')}</b>${(short ? ' <span class="badge short">SHORT</span>' : '')}${priceTag(r.type === 'stock' ? r.m.priceSource : '')}<small>${esc(srcBits.join(' · '))}</small></div><div class="bk-c" data-l="Qty">${(short ? '−' : '')}${C.fmtNum(qy, dec)}</div><div class="bk-c" data-l="${(short ? 'Avg sell' : 'Avg price')}">${(isFinite(avg) ? C.fmtNum(avg, isMf ? 4 : 2) : '—')}</div><div class="bk-c" data-l="${(short ? 'Exposure' : 'Invested')}">${money(inv)}</div><div class="bk-c" data-l="Value">${money(val)}${(short ? '<small>short</small>' : '')}</div><div class="bk-c ${cls(r.pnl)}" data-l="P&amp;L">${moneyS(r.pnl)}<small>${C.fmtPct(r.pnlPct)}</small></div><div class="bk-c" data-l="% of total">${(isFinite(rp) ? rp.toFixed(1) + '%' : '—')}${(short ? '<small>of short</small>' : '')}</div></div>`;
    });
    x += '</div>';
  });
  x += `<div class="bk-row bk-tot"><div class="bk-f"><b>Total</b><small>${esc(useScope ? scopeName() : 'Whole family')}</small></div><div class="bk-c" data-l="Qty">${C.fmtNum(g.longQty, dec)}${(g.shortQty ? `<small>−${C.fmtNum(g.shortQty, dec)} short</small>` : '')}</div><div class="bk-c" data-l="Avg price">${(isFinite(g.avg) ? C.fmtNum(g.avg, isMf ? 4 : 2) : (isFinite(g.shortAvg) ? C.fmtNum(g.shortAvg, isMf ? 4 : 2) + '<small>sell</small>' : '—'))}</div><div class="bk-c" data-l="Invested">${money(g.exposure)}</div><div class="bk-c" data-l="Value">${money((g.mv || 0) + (g.shortMv || 0))}${(g.shortQty ? '<small>at market</small>' : '')}</div><div class="bk-c ${cls(g.pnl)}" data-l="P&amp;L">${moneyS(g.pnl)}<small>${C.fmtPct(g.pnlPct)}</small></div><div class="bk-c" data-l="% of total">100%</div></div>`;
  x += `<p class="hint">Each folder is valued at its own exchange price; the headline price is ${(isMf ? 'the latest NAV.' : esc(srcLabel(g.quote) || 'the best available quote') + '.')}${(g.shortQty ? ' Short positions add only their unrealised P&amp;L to total value; a short row\'s Value is its market exposure.' : '')}</p>`;
  x += `<button class="btn ghost block" type="button" data-gtab-go="1">📊 Chart, news, corporate events${(isMf ? '' : ', 52-week &amp; highest')} ›</button>`;
  x += '</div>';
  return x;
}

// ---------------- 2.19.6: price charts kept on the device + "data as of" / source line ----------------
var chartReq = 0, chartInflight = {}, CHART_KEEP = 24, navHistMem = {};
function chartFetch(ys, range, iv) {
  const k = ys + '|' + range;
  if (chartInflight[k]) return chartInflight[k];
  const p = yahoo(`/v8/finance/chart/${encodeURIComponent(ys)}?range=${range}&interval=${iv}`, true).then(t => { return C.parseYahooChart(t); });
  chartInflight[k] = p;
  const done = () => { if (chartInflight[k] === p) delete chartInflight[k]; };
  p.then(done, done);
  return p;
}
function chartCacheGet(key) {
  const c = (CACHE.charts || {})[key];
  return c && Array.isArray(c.s) && c.s.length >= 2 ? c : null;
}
function chartCachePut(key, q) {
  const all = CACHE.charts = CACHE.charts || {};
  all[key] = { t: Date.now(), s: q.series.map(p => { return [p[0], +(+p[1]).toFixed(4)]; }), pc: q.prevClose };
  const ks = Object.keys(all).sort((a, b) => { return all[b].t - all[a].t; });
  ks.slice(CHART_KEEP).forEach(k => { delete all[k]; });
  saveCache();
}
function chartNoData(e) { return /no data|not found|404|delisted|no chart/i.test(String(e && e.message || e)); }
// label: 'Yahoo' | 'NSE' | 'BSE' | 'Cached' | 'mfapi.in' | '' ; asOf = time of the last data point
function chartSrcLine(el, label, asOf, extra, dateOnly) {
  if (!el) return;
  const when = !asOf ? '' : dateOnly ? new Date(asOf).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : new Date(asOf).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }) + ' IST';
  el.innerHTML = (label ? `<span class="src-badge src-${esc(label.toLowerCase().replace(/[^a-z]/g, ''))}">${esc(label)}</span> ` : '') +
    (when ? `Data as of ${esc(when)}` : '') + (extra ? (when ? ' · ' : '') + esc(extra) : '');
}

// ---------------- stock detail ----------------
function openStockDetail(h) {
  openSheet(C.stockName(h) || h.symbol, (body, entry) => { stockDetailInto(body, entry, h, {}); });
}
// o.group: shown inside the combined stock sheet (hides the single-folder position card and edit / delete)
function stockDetailInto(body, entry, h, o) {
  o = o || {};
  const ys = C.yahooSymbol(h.symbol, h.exchange);
  let range = '1mo';
  ((() => {
    function draw() {
      if (!document.body.contains(body)) return;
      h = holdingNow(h);
      const q = CACHE.quotes[ys];
      const r = C.holdingRow(h, { members: S.members, quotes: CACHE.quotes, navs: CACHE.navs });
      const m = r.m;
      let x = `<div class="card"><div class="row between"><div><div class="muted small">${esc(ys)} · ${esc(h.exchange || 'NSE')}${(h.isin ? ` · ISIN ${esc(h.isin)}` : '')}${(h.bseCode ? ` · BSE ${esc(h.bseCode)}` : '')}${(h.position === 'short' ? ' · <span class="badge short">SHORT</span>' : '')}${(h.isin ? '' : ` · <span class="warn-t" title="The Screener reads a company by ISIN">ISIN not known${(h.isinWhy ? ' · ' + esc(C.isinWhyText(h.isinWhy)) : '')}</span>`)}</div>`;
      x += `<div style="font-size:28px;font-weight:800;margin-top:4px">${(m.hasPrice ? C.fmtINR(m.price) : '—')}</div>`;
      const dl = dayMoveHtml(m);
      if (dl) x += `<div style="font-weight:600">${dl}</div>`;
      else { const dw = dayWhyHtml(m); if (dw) x += `<div>${dw}</div>`; }
      // 6.19: source + when the price arrived, in the app's language; an older price keeps its own date
      const stamp = priceStamp(q, ys);
      x += `<div class="psrc"><span class="px-stamp${(stamp.ok ? '' : (stamp.old ? ' old' : ' bad'))}${(stamp.slow ? ' slow' : '')}"${(stamp.why ? ` title="${esc(stamp.why)}"` : '')}>${esc(stamp.text)}</span>${(q && (q.src === 'yahoo' || !q.src) ? ' <span class="muted">· Yahoo Finance may be delayed ~15 min</span>' : '')}</div>`;
      x += `<div class="psrc" id="bseLive"><button class="btn sm ghost" id="bseBtn" type="button">⚡ Get live ${(isBseScrip(h) || !nseAvailable() ? 'BSE' : 'NSE / BSE')} price now</button></div>`;
      x += '</div></div>';
      if (!o.group && h.position === 'short') x += `<div class="card soft warn-t"><b>SHORT position</b> · ${C.fmtNum(h.qty, 4)} sh sold at ${(h.avgPrice ? C.fmtINR(h.avgPrice) : '—')} · while a holding is marked short its profit is shown the other way round on purpose. Tap Cover short to close it, or Edit → Position → Long (bought) if it was never a short.</div>`;   // 6.75: never leave a short page with no way forward
      if (!o.group) x += tradeBtnsHtml(h);   // 6.75: Sell / Cover at the top of the page, where he looks for it
      x += `<div class="chips" style="margin-top:12px">${[['1d', '1D'], ['5d', '5D'], ['1mo', '1M'], ['6mo', '6M'], ['1y', '1Y'], ['5y', '5Y']].map(rg => { return `<button class="chip${(range === rg[0] ? ' on' : '')}" data-rg="${rg[0]}">${rg[1]}</button>`; }).join('')}</div>`;
      x += '<div class="chart-box"><div class="chart-tip" id="ctip"></div><canvas id="pchart"></canvas></div><div class="chart-src" id="csrc" aria-live="polite"></div></div>';
      x += '<div class="card" id="cdlCard"><h3>🕯️ Candles &amp; patterns <span class="muted small">last 60 days</span></h3><div id="cdlBox" class="muted small">Loading candles…</div></div>';
      if (!o.group) x += '<div class="card"><h3>Your position</h3><div class="stats">';
      if (!o.group) x += `<div><small>Quantity</small><b>${C.fmtNum(h.qty, 4)}</b></div><div><small>Avg ${(h.position === 'short' ? 'sell' : 'buy')} price</small><b>${C.fmtINR(h.avgPrice)}</b></div>`;
      if (!o.group) x += `<div><small>${(h.position === 'short' ? 'Exposure at entry' : 'Invested')}</small><b>${C.fmtINR(m.exposure, 0)}</b></div><div><small>Market value</small><b>${C.fmtINR(m.marketValue, 0)}</b></div>`;
      if (!o.group) x += `<div><small>Unrealised P&amp;L</small><b class="${cls(m.pnl)}">${sgn(m.pnl, v => { return C.fmtINR(v, 0); })} (${C.fmtPct(m.pnlPct)})</b></div><div><small>${dayWord()} P&amp;L</small><b class="${cls(m.dayChange)}">${sgn(m.dayChange, v => { return C.fmtINR(v, 0); })}</b></div>`;
      if (!o.group && hasImportedPnl(h, 'realizedPnl')) x += `<div><small>Realised P&amp;L</small><b class="${cls(+h.realizedPnl)}">${sgn(+h.realizedPnl, v => { return C.fmtINR(v, 0); })}</b></div>`;
      if (!o.group && hasImportedPnl(h, 'statementUnrealisedPnl')) x += `<div><small>Statement unrealised P&amp;L</small><b class="${cls(+h.statementUnrealisedPnl)}">${sgn(+h.statementUnrealisedPnl, v => { return C.fmtINR(v, 0); })}</b></div>`;
      if (!o.group) x += `<div><small>Member</small><b>${esc(r.member)}</b></div><div><small>Buy date</small><b>${(h.buyDate ? C.fmtDate(h.buyDate) : '—')}</b></div>`;
      if (!o.group) x += '</div></div>';
      if (q) {
        x += '<div class="card"><h3>Market data</h3><div class="stats">';
        x += `<div><small>Prev close</small><b>${C.fmtINR(q.prevClose)}</b></div><div><small>Day range</small><b>${C.fmtNum(q.dayLow)} – ${C.fmtNum(q.dayHigh)}</b></div>`;
        // 7.148: the exchange's own 52-week range, and never a high below today's own high
        const r52 = (typeof px52Show === 'function') ? px52Show(h, q) : { hi: q.high52, lo: q.low52, src: '', date: '', atLeastHi: false, atLeastLo: false };
        const v52 = v => { return (isFinite(+v) && +v > 0) ? C.fmtINR(+v) : '—'; };
        x += `<div><small>52W high</small><b>${v52(r52.hi)}${(r52.atLeastHi ? ' <span class="muted small">at least</span>' : '')}</b></div><div><small>52W low</small><b>${v52(r52.lo)}${(r52.atLeastLo ? ' <span class="muted small">at most</span>' : '')}</b></div>`;
        x += `<div><small>Volume</small><b>${C.fmtNum(q.volume, 0)}</b></div><div><small>Last trade</small><b>${esc((typeof pxDayClock === 'function') ? pxDayClock(q.time) : ((+q.time > 0) ? new Date(q.time).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'not known'))}</b></div>`;
        // 7.148: a monthly-close maximum is not an all-time high, so the label says how far back the data goes
        const st = (CACHE.stats || {})[ys];
        const A = (st && typeof pxAthShow === 'function') ? pxAthShow(st) : null;
        if (A) {
          x += `<div><small>${esc(A.hiLabel)}</small><b>${C.fmtINR(A.hi)}</b></div><div><small>${esc(A.fromHi)}</small><b class="${cls(q.price - A.hi)}">${C.fmtPct((q.price - A.hi) / A.hi * 100)}</b></div>`;
          if (isFinite(A.lo) && A.lo > 0) x += `<div><small>${esc(A.loLabel)}</small><b>${C.fmtINR(A.lo)}</b></div><div><small>${esc(A.fromLo)}</small><b class="${cls(q.price - A.lo)}">${C.fmtPct((q.price - A.lo) / A.lo * 100)}</b></div>`;
        }
        x += `</div><p class="hint">Price: ${esc(srcLabel(q))}. Day range / volume: exchange where available, else Yahoo Finance (unofficial). 52-week range: ${esc(r52.src || 'not available')}${(r52.date ? ' ' + esc(r52.date) : '')}${((r52.atLeastHi || r52.atLeastLo) ? ', widened to today\'s own range where the stored figure sat inside it' : '')}.${(A ? ' ' + esc(A.note) : '')}</p></div>`;
      }
      const evs = evList().filter(e => { return e.sym === String(h.symbol).toUpperCase() && e.date >= Date.now() - 400 * 86400000; });
      if (evs.length || (h.exchange || 'NSE') === 'NSE') {
        const nowD = Date.now() - 86400000;
        x += `<div class="card"><h3>Corporate events <span class="muted small">NSE</span></h3>${(evs.length ? evs.filter(e => { return e.date >= nowD; }).concat(evs.filter(e => { return e.date < nowD; }).reverse()).slice(0, 10).map(eventHtml).join('') : `<div class="muted small">${(CACHE.events ? 'No events in the last year or the next 90 days.' : 'Loading…')}</div>`)}</div>`;
      }
      if ((h.exchange || 'NSE') === 'NSE' && !/^0P/.test(h.symbol)) x += shareholdingCard(h.symbol);
      x += stockSugHtml(ys);
      x += '<div class="card"><h3>Latest news</h3><div id="snews" class="muted small">Loading…</div></div>';
      if (!o.group) x += tradesHtml(h) + tradeBtnsHtml(h);
      if (!o.group) x += '<div class="row" style="gap:10px"><button class="btn ghost block" id="edit">Edit</button><button class="btn danger block" id="del">Delete</button></div>';
      else x += '<p class="hint">To edit or delete one folder\'s holding, open the Holders tab and tap that folder.</p>';
      body.innerHTML = x;
      $$('[data-rg]', body).forEach(b => { b.onclick = () => { range = b.getAttribute('data-rg'); draw(); }; });
      if (!o.group) { $('#edit', body).onclick = () => { openForm('stock', h); }; $('#del', body).onclick = () => { deleteHolding(h); }; bindTradeBtns(body, h); }
      const ssb = $('#stSugBtn', body); if (ssb) ssb.onclick = () => { runStockSuggest(ys, () => { if (document.body.contains(body)) draw(); }); };
      loadChart();
      fillCandleCard($('#cdlBox', body), ys, h);
      loadNewsInto($('#snews', body), h, 8);
      fillShareholding($('#shBox', body), h.symbol);
      const bb = $('#bseBtn', body);
      if (bb) bb.onclick = () => {
        const box = $('#bseLive', body); box.textContent = `Checking ${(isBseScrip(h) || !nseAvailable() ? 'BSE' : 'NSE')}…`;
        exchangeQuote(h).then(eq => {
          applyExchangeQuote(ys, eq); saveCache();
          if (!document.body.contains(box)) return;
          draw();
          const nb = $('#bseLive', body);
          if (nb) nb.innerHTML = `⚡ <b>${srcName(eq)} ${C.fmtINR(eq.price)}</b> · H ${C.fmtNum(eq.dayHigh)} / L ${C.fmtNum(eq.dayLow)}${(eq.exCode ? ` · BSE code ${esc(eq.exCode)}` : '')}`;
        }).catch(e => { if (document.body.contains(box)) box.innerHTML = `<span class="warn-t">Exchange price unavailable (${esc(e.message)}). Showing Yahoo.</span>`; });
      };
    }
    function loadChart() {
      const iv = { '1d': '5m', '5d': '15m', '1mo': '1d', '6mo': '1d', '1y': '1d', '5y': '1wk' }[range];
      const canvas = $('#pchart', body);
      const tip = $('#ctip', body);
      const src = $('#csrc', body);
      if (!canvas) return;
      const intraday = range === '1d' || range === '5d';
      const rg = range;
      const key = ys + '|' + rg;
      const my = ++chartReq;
      function current() { return my === chartReq && document.body.contains(canvas); }
      function paint(series, prevClose, label, asOf) {
        const first = series.length ? series[0][1] : 0;
        const lastV = series.length ? series[series.length - 1][1] : 0;
        const chg = rg === '1d' && prevClose ? lastV - prevClose : lastV - first;
        const base = rg === '1d' ? prevClose : first;
        Charts.line(canvas, series, {
          tip: tip, baseline: rg === '1d' ? prevClose : undefined,
          defaultTip: (chg >= 0 ? '+' : '') + C.fmtNum(chg) + ' (' + C.fmtPct(base ? chg / base * 100 : 0) + ') in ' + rg.toUpperCase(),
          fmtY: v => { return C.fmtNum(v, 2); },
          fmtX: ts => { return intraday ? new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: rg === '5y' || rg === '1y' ? '2-digit' : undefined }); },
          fmtTip: p => { return C.fmtINR(p[1]) + ' · ' + new Date(p[0]).toLocaleString('en-IN', intraday ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', year: 'numeric' }); }
        });
        chartSrcLine(src, label, asOf || (series.length ? series[series.length - 1][0] : 0), '', !intraday);
      }
      const c = chartCacheGet(key);
      if (c) paint(c.s, c.pc, 'Cached', c.s[c.s.length - 1][0]);
      else { Charts.line(canvas, [], { loading: true }); chartSrcLine(src, '', 0, 'Loading chart…'); }
      // a cached chart that is still fresh is not fetched again
      if (c && Date.now() - c.t < (intraday ? quoteTtl() : 6 * 3600000)) return;
      chartFetch(ys, rg, iv).then(q => {
        if (!q.series || q.series.length < 2) throw new Error('no data');
        chartCachePut(key, q);
        if (current()) paint(q.series, q.prevClose, q.srcLabel || 'Yahoo');   // 7.14: NSE's own history is labelled NSE
      }).catch(e => {
        if (!current()) return;
        if (c) { chartSrcLine(src, 'Cached', c.s[c.s.length - 1][0], 'could not refresh', !intraday); return; }
        Charts.line(canvas, [], { empty: chartNoData(e) ? 'No chart data' : 'Chart unavailable · check your connection' });
        chartSrcLine(src, '', 0, chartNoData(e) ? 'Yahoo Finance has no chart for this holding' : `Could not load the chart (${e.message})`);
      });
    }
    entry.refresh = () => { draw(); };
    draw();
    ensureEvents();
    if (!CACHE.quotes[ys] || (WEB && CACHE.quotes[ys].dayHigh === undefined)) fetchQuote(ys).then(() => { saveCache(); if (entry.refresh) entry.refresh(); }).catch(() => { });
  }))();
}

// ---------------- MF detail ----------------
function openMfDetail(h) {
  openSheet(h.name || 'Mutual fund', (body, entry) => { mfDetailInto(body, entry, h, {}); });
}
function mfDetailInto(body, entry, h, o) {
  o = o || {};
  ((() => {
    let hist = null;
    let range = 365;
    function draw() {
      if (!document.body.contains(body)) return;
      h = holdingNow(h);
      const r = C.holdingRow(h, { members: S.members, quotes: CACHE.quotes, navs: CACHE.navs });
      const n = CACHE.navs[h.schemeCode] || {};
      const fk = MFC ? MFC.fundKey(h) : h.msId;
      let x = (!h.schemeCode && fk ? `<div class="card soft"><b>Scheme not confirmed yet</b><div class="hint">Your broker shows this fund as <b>${esc(h.msId || h.isin || h.name)}</b>. Pick the scheme once so it is priced by NAV.</div><button type="button" class="btn sm mt" id="mspick">🔎 Choose scheme</button></div>` : '');
      if (h.schemeCode && h.msId) x += '<div class="row" style="justify-content:flex-end;margin-bottom:6px"><button type="button" class="btn sm ghost" id="mspick">🔁 Change scheme</button></div>';
      x += `<div class="card"><div class="muted small">${(h.schemeCode ? `AMFI scheme ${esc(h.schemeCode)}` : 'Scheme —')}${(n.house ? ` · ${esc(n.house)}` : '')}${(h.msId ? ` · broker code ${esc(h.msId)}` : '')}</div>`;
      x += `<div class="mf-folio"><small>Folio number</small><b>${(h.folio ? esc(h.folio) : '<span class="muted">not added · Edit to add</span>')}</b></div>`;
      const plat = mfPlatformOf(h);
      x += `<div class="mf-folio"><small>Broker / platform</small><b>${(plat ? esc(plat) + (h.mfBroker ? '' : ` <span class="muted small">(from ${(member(h.memberId) && C.mfPlatform({}, member(h.memberId)) ? 'sub-folder' : 'statement')})</span>`) : '<span class="muted">not set · Edit to add</span>')}</b></div>`;
      x += `<div style="font-size:26px;font-weight:800;margin:4px 0">NAV ${(r.m.hasPrice ? C.fmtNum(r.m.price, 4) : '—')}</div><div class="muted small">as of ${esc(n.date || '—')}${(n.category ? ` · ${esc(n.category)}` : '')}</div>`;
      if (!o.group) x += tradeBtnsHtml(h);   // 6.75: Sell at the top here too
      x += `<div class="chips" style="margin-top:12px">${[[30, '1M'], [182, '6M'], [365, '1Y'], [1095, '3Y'], [1825, '5Y']].map(rg => { return `<button class="chip${(range === rg[0] ? ' on' : '')}" data-rg="${rg[0]}">${rg[1]}</button>`; }).join('')}</div>`;
      x += '<div class="chart-box"><div class="chart-tip" id="ctip"></div><canvas id="pchart"></canvas></div><div class="chart-src" id="csrc" aria-live="polite"></div></div>';
      x += mfRatingCard(h);
      if (!o.group) x += '<div class="card"><h3>Your investment</h3><div class="stats">';
      if (!o.group) x += `<div><small>Units</small><b>${C.fmtNum(h.units, 3)}</b></div><div><small>Avg NAV</small><b>${(h.units ? C.fmtNum(h.invested / h.units, 4) : '—')}</b></div>`;
      if (!o.group) x += `<div><small>Invested</small><b>${C.fmtINR(r.invested, 0)}</b></div><div><small>Current value</small><b>${C.fmtINR(r.value, 0)}</b></div>`;
      if (!o.group) x += `<div><small>Returns</small><b class="${cls(r.pnl)}">${sgn(r.pnl, v => { return C.fmtINR(v, 0); })} (${C.fmtPct(r.pnlPct)})</b></div><div><small>Day change</small><b class="${cls(r.dayChange)}">${sgn(r.dayChange, v => { return C.fmtINR(v, 0); })}</b></div>`;
      if (!o.group && hasImportedPnl(h, 'realizedPnl')) x += `<div><small>Realised P&amp;L</small><b class="${cls(+h.realizedPnl)}">${sgn(+h.realizedPnl, v => { return C.fmtINR(v, 0); })}</b></div>`; // 4.01
      if (!o.group) x += `<div><small>Member</small><b>${esc(r.member)}</b></div><div><small>Since</small><b>${(h.buyDate ? C.fmtDate(h.buyDate) : '—')}</b></div></div>`;
      x += `<p class="hint">NAV source: mfapi.in (AMFI data), fallback AMFI NAVAll.txt.</p>${(o.group ? '' : '</div>')}`;
      if (!o.group) x += tradesHtml(h) + tradeBtnsHtml(h);
      if (!o.group) x += '<div class="row" style="gap:10px"><button class="btn ghost block" id="edit">Edit</button><button class="btn danger block" id="del">Delete</button></div>';
      body.innerHTML = x;
      $$('[data-rg]', body).forEach(b => { b.onclick = () => { range = +b.getAttribute('data-rg'); draw(); }; });
      if (!o.group) { $('#edit', body).onclick = () => { openForm('mf', h); }; $('#del', body).onclick = () => { deleteHolding(h); }; bindTradeBtns(body, h); }
      bindMfSuggest(body, h, () => { if (document.body.contains(body)) draw(); });
      const msb = $('#mspick', body); if (msb) msb.onclick = () => { chooseMfScheme(fk, () => { const nh = S.holdings.filter(q => { return q.id === h.id; })[0]; if (nh) { h = nh; draw(); } }); };
      drawChart();
    }
    let histSrc = '';
    let histErr = '';
    function drawChart() {
      const canvas = $('#pchart', body);
      const tip = $('#ctip', body);
      const src = $('#csrc', body);
      if (!canvas) return;
      if (!hist) { Charts.line(canvas, [], { loading: true, empty: 'Loading NAV history…' }); chartSrcLine(src, '', 0, 'Loading NAV history…'); return; }
      const cut = Date.now() - range * 86400000;
      const s = hist.filter(p => { return p[0] >= cut; });
      if (s.length < 2) {
        Charts.line(canvas, [], { empty: 'No chart data' });
        chartSrcLine(src, '', 0, !h.schemeCode ? 'Choose the scheme to see its NAV chart' : (histErr ? `Could not load NAV history (${histErr})` : 'No NAV history for this period'));
        return;
      }
      Charts.line(canvas, s, { tip: tip, fmtY: v => { return C.fmtNum(v, 2); }, fmtTip: p => { return `NAV ${C.fmtNum(p[1], 4)} · ${C.fmtDate(new Date(p[0]))}`; }, defaultTip: s.length > 1 ? C.fmtPct((s[s.length - 1][1] / s[0][1] - 1) * 100) + ' over period' : '' });
      const last = s[s.length - 1][0];
      if (src) src.innerHTML = `<span class="src-badge src-${(histSrc === 'Cached' ? 'cached' : 'mfapiin')}">${esc(histSrc || 'mfapi.in')}</span> NAV as of ${esc(new Date(last).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }))}`;
    }
    entry.refresh = draw;
    // 2.19.6: NAV history kept for this session, so reopening a fund draws at once and refreshes behind it
    const memo = h.schemeCode && navHistMem[h.schemeCode];
    if (memo) { hist = memo.s; histSrc = 'Cached'; }
    draw();
    if (memo && Date.now() - memo.t < 30 * 60000) { histSrc = 'mfapi.in'; drawChart(); }
    else (h.schemeCode ? httpGet(`https://api.mfapi.in/mf/${encodeURIComponent(h.schemeCode)}`) : Promise.reject(new Error('no scheme'))).then(t => {
      const j = JSON.parse(t);
      hist = (j.data || []).map(d => { return [+C.parseDate(d.date), parseFloat(d.nav)]; }).filter(p => { return p[0] && !isNaN(p[1]); }).reverse();
      histSrc = 'mfapi.in'; histErr = '';
      if (hist.length) navHistMem[h.schemeCode] = { t: Date.now(), s: hist };
      if (document.body.contains(body)) drawChart();
    }).catch(e => { if (!memo) hist = []; histErr = e && e.message !== 'no scheme' ? e.message : ''; if (document.body.contains(body)) drawChart(); });
    if (h.schemeCode && !mfRatingOf(h)) ensureMfStars(false, [String(h.schemeCode)], true); // 2.20.0
    if (h.schemeCode && !CACHE.navs[h.schemeCode]) fetchNav(h.schemeCode).then(() => { saveCache(); if (entry.refresh) entry.refresh(); }).catch(() => { });
  }))();
}

function deleteHolding(h) {
  confirmBox(`Delete "${((h.type === 'stock' ? C.stockName(h) : h.name) || h.symbol || h.bank)}"?`, () => {
    S.holdings = S.holdings.filter(x => { return x.id !== h.id; }); save();
    while (sheetStack.length) closeTop();
    toast('Deleted'); render(true);
  });
}

// ---------------- 4.01: Buy more / Sell on one stock or fund holding (average-cost method, js/core.js) ----------------
function holdingNow(h) { return S.holdings.filter(x => { return x.id === h.id; })[0] || h; }
function tradesHtml(h) {
  if (!h.txns || !h.txns.length) return '';
  const mf = h.type === 'mf';
  const money0 = v => { return C.fmtINR(v, 0); };
  return `<div class="card"><h3>Trades <small class="muted">buy, sell and cover history</small></h3>${h.txns.slice().reverse().map(t => {
  const out = t.t === 'sell' || t.t === 'cover';
  const word = t.t === 'buy' ? 'Bought ' : (t.t === 'cover' ? 'Covered ' : 'Sold ');
  return `<div class="tx-row"><div class="grow"><b>${word}${C.fmtNum(t.qty, mf ? 3 : 4)}${(mf ? ` units @ NAV ${C.fmtNum(t.price, 4)}` : ` sh @ ${C.fmtINR(t.price)}`)}</b><small>${(t.date ? C.fmtDate(t.date) : '—')}</small></div>${(out ? `<div class="li-right"><b class="${(typeof t.pnl === 'number' ? cls(t.pnl) : 'muted')}">${(typeof t.pnl === 'number' ? sgn(t.pnl, money0) : '—')}</b><span class="muted">realised</span></div>` : `<div class="li-right"><b>${money0(t.qty * t.price)}</b><span class="muted">paid</span></div>`)}</div>`;
}).join('')}</div>`;
}
// 6.75: the row is drawn twice - once at the top of the page, where he looks, and once at the bottom where it has always
// been - so it is bound by data-trade, not by id. A short gets "Cover short" instead: it is not sold, it is bought back.
function tradeBtnsHtml(h) {
  const short = h.position === 'short';
  const held = h.type === 'mf' ? +h.units > 0 : +h.qty > 0;
  const buy = short ? '' : `<button type="button" class="btn block" data-trade="buy" data-seen="buy">＋ Buy more${newDot('buy')}</button>`;
  const sell = short
    ? (held ? `<button type="button" class="btn ghost block" data-trade="cover" data-seen="cover">− Cover short${newDot('cover')}</button>` : '')
    : (held ? `<button type="button" class="btn ghost block" data-trade="sell" data-seen="sell">− Sell${newDot('sell')}</button>` : '');
  return `<div class="row trade-acts" style="gap:10px;margin-bottom:10px">${buy}${sell}</div>`;
}
function bindTradeBtns(body, h) {
  $$('[data-trade]', body).forEach(b => {
    b.onclick = () => {
      const k = b.getAttribute('data-trade');
      if (k === 'cover') openCover(h); else openTrade(h, k);
    };
  });
}
// 6.75: covering a short. Realised = (price he sold at - price he bought back at) x shares; blank when the sold price is
// not known, never a number built on a guess.
function openCover(h0) {
  const h = holdingNow(h0);
  const r = C.holdingRow(h, { members: S.members, quotes: CACHE.quotes, navs: CACHE.navs });
  const held = +h.qty || 0;
  const sold = +h.avgPrice || 0;
  const nm = C.stockName(h) || h.symbol || '';
  openSheet('Cover short ' + nm, body => {
    body.innerHTML = `<div class="card"><div class="stats"><div><small>Short now</small><b>${C.fmtNum(held, 4)} sh</b></div><div><small>Sold at</small><b>${(sold ? C.fmtINR(sold) : '—')}</b></div></div><div class="grid2">${fld('Shares to cover', inp('cv_qty', '', 'number', 'step="any" min="0" inputmode="decimal"'))}${fld('Cover price per share', inp('cv_px', r.m.hasPrice ? +(+r.m.price).toFixed(2) : '', 'number', 'step="any" min="0" inputmode="decimal"'))}</div>${fld('Date', inp('cv_date', isoDay(new Date()), 'date'))}<button type="button" class="btn sm ghost" id="cv_all">Cover all ${C.fmtNum(held, 4)}</button><p class="hint" id="cv_prev" aria-live="polite"></p><button type="button" class="btn block" id="cv_go">Cover</button><p class="hint">Realised P&amp;L = (sold price − cover price) × shares covered.${(sold ? '' : ' The price he sold at is not recorded, so the realised figure will be left blank - add it in Edit first to see it.')}</p></div>`;
    const g = id => { return +$(id, body).value; };
    const prev = () => {
      const q = g('#cv_qty');
      const p = g('#cv_px');
      const o = $('#cv_prev', body);
      if (!(q > 0) || !(p > 0)) { o.textContent = ''; return; }
      if (q > held + 1e-9) { o.innerHTML = `<span class="warn-t">The short is only ${C.fmtNum(held, 4)} shares.</span>`; return; }
      o.innerHTML = sold > 0
        ? `Realised P&amp;L <b class="${cls((sold - p) * q)}">${sgn((sold - p) * q, v => { return C.fmtINR(v, 0); })}</b>${(q >= held - 1e-9 ? ' · closes the short' : ` · ${C.fmtNum(held - q, 4)} left`)}`
        : '<span class="warn-t">Sold price not recorded: the realised figure will be left blank.</span>';
    };
    $('#cv_qty', body).oninput = prev; $('#cv_px', body).oninput = prev;
    $('#cv_all', body).onclick = () => { $('#cv_qty', body).value = held; prev(); };
    $('#cv_go', body).onclick = () => {
      const q = g('#cv_qty');
      const p = g('#cv_px');
      const d = $('#cv_date', body).value;
      if (!(q > 0) || !(p > 0) || !d) return toast('Enter the shares, the cover price and the date');
      if (q > held + 1e-9) return toast(`The short is only ${C.fmtNum(held, 4)} shares`);
      closeTop();
      doChange('Cover short ' + nm, () => { C.coverShort(holdingNow(h), q, p, d); }, `Covered ${C.fmtNum(q, 4)} of ${nm}`);
    };
  }, '', { size: 'form' });
}
function openTrade(h0, kind) {
  const h = holdingNow(h0);
  const mf = h.type === 'mf';
  const sell = kind === 'sell';
  const r = C.holdingRow(h, { members: S.members, quotes: CACHE.quotes, navs: CACHE.navs });
  const held = mf ? +h.units || 0 : +h.qty || 0;
  const avg = C.avgCost(h);
  const uL = mf ? 'Units' : 'Quantity';
  const pL = mf ? 'NAV per unit' : 'Price per share';
  const nm = (mf ? h.name : C.stockName(h) || h.symbol) || '';
  openSheet((sell ? 'Sell ' : 'Buy more ') + nm, body => {
    body.innerHTML = `<div class="card"><div class="stats"><div><small>Held now</small><b>${C.fmtNum(held, mf ? 3 : 4)}${(mf ? ' units' : ' sh')}</b></div><div><small>Average cost</small><b>${(avg ? (mf ? C.fmtNum(avg, 4) : C.fmtINR(avg)) : '—')}</b></div></div><div class="grid2">${fld(uL + (sell ? ' to sell' : ' bought'), inp('t_qty', '', 'number', 'step="any" min="0" inputmode="decimal"'))}${fld(pL, inp('t_px', r.m.hasPrice ? +(+r.m.price).toFixed(mf ? 4 : 2) : '', 'number', 'step="any" min="0" inputmode="decimal"'))}</div>${fld('Date', inp('t_date', isoDay(new Date()), 'date'))}${(sell ? `<button type="button" class="btn sm ghost" id="t_all">Sell all ${C.fmtNum(held, mf ? 3 : 4)}</button>` : '')}<p class="hint" id="t_prev" aria-live="polite"></p><button type="button" class="btn block" id="t_go">${(sell ? 'Sell' : 'Buy')}</button><p class="hint">${(sell ? 'Realised P&amp;L = (sell price − average cost) × quantity sold. Selling everything closes the holding; it stays under Sold holdings with its trades.' : 'The average cost becomes the quantity-weighted average of what you held and what you bought.')}</p></div>`;
    const g = id => { return +$(id, body).value; };
    const prev = () => {
      const q = g('#t_qty');
      const p = g('#t_px');
      const out = $('#t_prev', body);
      if (!(q > 0) || !(p > 0)) { out.textContent = ''; return; }
      if (sell) out.innerHTML = q > held + 1e-9 ? `<span class="warn-t">You hold only ${C.fmtNum(held, mf ? 3 : 4)}.</span>` : `Realised P&amp;L <b class="${cls((p - avg) * q)}">${sgn((p - avg) * q, v => { return C.fmtINR(v, 0); })}</b>${(q >= held - 1e-9 ? ' · closes the holding' : ` · ${C.fmtNum(held - q, mf ? 3 : 4)} left`)}`;
      else out.innerHTML = `New average cost <b>${(mf ? C.fmtNum((avg * held + q * p) / (held + q), 4) : C.fmtINR((avg * held + q * p) / (held + q)))}</b> on ${C.fmtNum(held + q, mf ? 3 : 4)}`;
    };
    $('#t_qty', body).oninput = prev; $('#t_px', body).oninput = prev;
    const all = $('#t_all', body); if (all) all.onclick = () => { $('#t_qty', body).value = held; prev(); };
    $('#t_go', body).onclick = () => {
      const q = g('#t_qty');
      const p = g('#t_px');
      const d = $('#t_date', body).value;
      if (!(q > 0) || !(p > 0) || !d) return toast(`Enter the ${uL.toLowerCase()}, the ${(mf ? 'NAV' : 'price')} and the date`);
      if (sell && q > held + 1e-9) return toast(`You hold only ${C.fmtNum(held, mf ? 3 : 4)}`);
      closeTop();
      doChange((sell ? 'Sell ' : 'Buy ') + nm, () => {
        const hh = holdingNow(h);
        if (sell) C.sellUnits(hh, Math.min(q, held), p, d); else C.buyMore(hh, q, p, d);
      }, sell ? `Sold ${C.fmtNum(q, mf ? 3 : 4)} of ${nm}` : `Bought ${C.fmtNum(q, mf ? 3 : 4)} more of ${nm}`);
    };
  }, '', { size: 'form' });
}

// ---------------- 4.25: candle chart with the patterns marked + track record ----------------
var DET_BARS = {}, DET_STATS = null;
function detBars(ys) {
  const today = istDayKey();
  const c = DET_BARS[ys];
  if (c && c.day === today && Date.now() - c.ts < 10 * 60000) return Promise.resolve(c.b);
  return (window.BarStore ? BarStore.all() : Promise.resolve({})).then(store => {
    const rec = store[ys];
    if (rec && rec.b && rec.d === today) return Signals.mergeCandles(Signals.cloneBars(rec.b), (CACHE.candles || {})[ys]);
    return yahoo(`/v7/finance/spark?symbols=${encodeURIComponent(ys)}&range=1y&interval=1d`, true).then(t => {
      const B = Signals.bars(t); const b = B[ys] || B[Object.keys(B)[0]];
      if (b && window.BarStore) BarStore.put(ys, { d: today, ts: Date.now(), b: b });
      return b ? Signals.mergeCandles(Signals.cloneBars(b), (CACHE.candles || {})[ys]) : null;
    }, () => { return rec && rec.b ? Signals.mergeCandles(Signals.cloneBars(rec.b), (CACHE.candles || {})[ys]) : null; });
  }).then(b => { if (b) DET_BARS[ys] = { day: today, ts: Date.now(), b: b }; return b; });
}
function detStats() {
  if (DET_STATS && Date.now() - DET_STATS.ts < 6 * 3600000) return Promise.resolve(DET_STATS);
  return (window.BarStore ? BarStore.all() : Promise.resolve({})).then(store => {
    const tally = {}; let n = 0;
    Object.keys(store).forEach(y => { const r = store[y]; if (!r || !r.b || r.b.c.length < 60) return; n++; Signals.tallyHistory(tally, Signals.candleHistory(r.b, 5)); });
    DET_STATS = { ts: Date.now(), stocks: n, by: tally }; return DET_STATS;
  }, () => { return { ts: Date.now(), stocks: 0, by: {} }; });
}
function detTrackText(t, bias) {
  if (!t || !t.done) return t && t.n ? `${t.n} past case${(t.n === 1 ? '' : 's')}, too recent to measure` : 'no past cases';
  const avg = t.sum / t.done * 100;
  return `worked ${t.win} of ${t.done} (${Math.round(t.win / t.done * 100)}%), avg ${(avg >= 0 ? '+' : '')}${avg.toFixed(1)}% in 5 sessions${(t.done < 20 ? ' · small sample' : '')}`;
}
// 6.98: the candle chart is drawn on a real trading-day grid, not on the index of the bars it happens to have.
// A day with no stored candle therefore leaves a visible gap instead of being closed over, a day that carries only a
// close is drawn as a tick and never as a candle, and the range is stated in words under the chart.
function cdlSlots(t0, t1) {
  var out = [], d = new Date(t0), end = new Date(t1);
  if (!isFinite(d.getTime()) || !isFinite(end.getTime())) return out;
  var guard = 0;
  while (d <= end && guard++ < 4000) {
    var wd = d.getUTCDay(), key = d.toISOString().slice(0, 10);
    if (wd !== 0 && wd !== 6 && !(window.Holidays && window.Holidays.isHoliday(key))) out.push(key);
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}
function cdlFull(o, h, l, c) { return isFinite(o) && o > 0 && isFinite(h) && h > 0 && isFinite(l) && l > 0 && isFinite(c) && c > 0; }
function candleSvg(b, hist, cur) {
  const N = Math.min(60, b.c.length), from = b.c.length - N;
  const W = 360, H = 200, pl = 4, pr = 46, pt = 10, pb = 20;
  const e20 = Signals._ema(b.c, 20), e50 = Signals._ema(b.c, 50);
  // 6.98: the grid is the trading days between the first and last bar drawn, so a missing day is empty space
  const firstT = b.t[from], lastT = b.t[b.c.length - 1];
  const slots = (firstT && lastT) ? cdlSlots(firstT, lastT) : [];
  const slotOf = {};
  slots.forEach((k, i) => { slotOf[k] = i; });
  const pos = [];                                  // bar index -> slot index (or -1 when the grid is unknown)
  // 6.98a: istDay lives inside Signals, not at file scope, and this file is loaded on its own route
  for (let i = from; i < b.c.length; i++) { pos[i] = slots.length ? slotOf[Signals.istDay(b.t[i])] : (i - from); }
  const nSlots = slots.length ? slots.length : N;
  const missing = slots.length ? (slots.length - (b.c.length - from)) : 0;
  let lo = Infinity, hi = -Infinity;
  for (let i = from; i < b.c.length; i++) {
    const has = cdlFull(b.o[i], b.h[i], b.l[i], b.c[i]);
    const l = has ? b.l[i] : b.c[i], h = has ? b.h[i] : b.c[i];
    if (isFinite(l)) lo = Math.min(lo, l);
    if (isFinite(h)) hi = Math.max(hi, h);
    [e20[i], e50[i]].forEach(v => { if (isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } });
  }
  if (!isFinite(lo) || !isFinite(hi)) { lo = 0; hi = 1; }
  const padv = (hi - lo) * 0.06 || 1; lo -= padv; hi += padv;
  const cw = (W - pl - pr) / nSlots;
  const X = i => { return pl + ((pos[i] === undefined ? -1 : pos[i]) + 0.5) * cw; };
  const XS = k => { return pl + (k + 0.5) * cw; };
  const Y = v => { return pt + (hi - v) / (hi - lo) * (H - pt - pb); };
  let s = `<svg class="cdl-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Daily candles for the last ${N} sessions with detected patterns marked">`;
  for (let g = 0; g <= 3; g++) { const v = lo + (hi - lo) * g / 3; s += `<line x1="${pl}" x2="${W - pr}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="gl"/><text x="${W - pr + 3}" y="${(Y(v) + 3).toFixed(1)}" class="ax">${esc(C.fmtNum(v, v >= 1000 ? 0 : 1))}</text>`; }
  // pattern bands for the latest candle(s)
  cur.filter(p => { return p.k === 'candle' || p.k === 'wkcandle'; }).forEach(p => {
    const P = Signals.CANDLES.filter(c => { return c.k === p.ck; })[0]; const n = p.k === 'wkcandle' ? 5 : (P ? P.n : 1);
    const x0 = X(b.c.length - n) - cw / 2 + 0.5;
    s += `<rect x="${x0.toFixed(1)}" y="${pt}" width="${(n * cw - 1).toFixed(1)}" height="${H - pt - pb}" class="band ${p.bias === 'bull' ? 'bu' : p.bias === 'bear' ? 'be' : 'ne'}"/>`;
  });
  for (let i = from; i < b.c.length; i++) {
    const x = X(i);
    const day = b.t[i] ? new Date(b.t[i]).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '';
    if (!cdlFull(b.o[i], b.h[i], b.l[i], b.c[i])) {
      // 6.98: a close-only day is a tick on the close, never a candle - an invented open or high would be a made-up shape
      if (isFinite(b.c[i]) && b.c[i] > 0) s += `<g class="co"><title>${esc(day + '  close only  C ' + C.fmtNum(b.c[i], 2))}</title><line x1="${(x - cw * 0.28).toFixed(1)}" x2="${(x + cw * 0.28).toFixed(1)}" y1="${Y(b.c[i]).toFixed(1)}" y2="${Y(b.c[i]).toFixed(1)}"/></g>`;
      continue;
    }
    const up = b.c[i] >= b.o[i];
    const t = `${day}  O ${C.fmtNum(b.o[i], 2)}  H ${C.fmtNum(b.h[i], 2)}  L ${C.fmtNum(b.l[i], 2)}  C ${C.fmtNum(b.c[i], 2)}`;
    const top = Y(Math.max(b.o[i], b.c[i])), bot = Y(Math.min(b.o[i], b.c[i]));
    s += `<g class="${up ? 'up' : 'dn'}"><title>${esc(t)}</title><line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${Y(b.h[i]).toFixed(1)}" y2="${Y(b.l[i]).toFixed(1)}"/><rect x="${(x - cw * 0.32).toFixed(1)}" y="${top.toFixed(1)}" width="${(cw * 0.64).toFixed(1)}" height="${Math.max(1, bot - top).toFixed(1)}"/></g>`;
  }
  // 6.98: the days on the grid with nothing stored are left as empty space, and counted in words under the chart
  // 6.100: this note used to sit on the same baseline as the date labels, so "12 Oct" came out as "Vol2 Oct" - two
  // strings printed on top of each other. It now sits inside the plot, above the candles, and the axis belongs to dates.
  if (missing > 0) s += `<text x="${pl}" y="${pt + 8}" text-anchor="start" class="ax gapn">${esc(missing + ' day' + (missing === 1 ? '' : 's') + ' with no stored candle left as a gap')}</text>`;
  [[e20, 'ma20'], [e50, 'ma50']].forEach(m => { const pts = []; for (let i = from; i < b.c.length; i++) if (isFinite(m[0][i])) pts.push(X(i).toFixed(1) + ',' + Y(m[0][i]).toFixed(1)); if (pts.length > 1) s += `<polyline points="${pts.join(' ')}" class="${m[1]}"/>`; });
  // earlier occurrences of any bullish / bearish candle
  hist.filter(x => { return x.i >= from && x.i < b.c.length - 1 && x.bias !== 'neutral'; }).forEach(x => {
    const nm = (Signals.CANDLES.filter(c => { return c.k === x.k; })[0] || {}).name || x.k; const cx = X(x.i);
    const res = x.fwd === null ? '' : ` · 5 sessions later ${(x.fwd >= 0 ? '+' : '')}${(x.fwd * 100).toFixed(1)}%`;
    s += x.bias === 'bull' ? `<path d="M${cx.toFixed(1)} ${(Y(b.l[x.i]) + 3).toFixed(1)} l-3.5 6 h7z" class="mk bu"><title>${esc(nm + res)}</title></path>` : `<path d="M${cx.toFixed(1)} ${(Y(b.h[x.i]) - 3).toFixed(1)} l-3.5 -6 h7z" class="mk be"><title>${esc(nm + res)}</title></path>`;
  });
  // current candle labels
  cur.filter(p => { return p.k === 'candle' || p.k === 'wkcandle'; }).slice(0, 2).forEach((p, k) => { s += `<text x="${(W - pr - 2).toFixed(1)}" y="${(pt + 9 + k * 11)}" text-anchor="end" class="lbl ${p.bias === 'bull' ? 'bu' : p.bias === 'bear' ? 'be' : 'ne'}">${esc(p.name)}</text>`; });
  const lx = X(b.c.length - 1); s += `<line x1="${pl}" x2="${W - pr}" y1="${Y(b.c[b.c.length - 1]).toFixed(1)}" y2="${Y(b.c[b.c.length - 1]).toFixed(1)}" class="last"/>`;
  [0, Math.floor(N / 2), N - 1].forEach(k => { const i = from + k; if (b.t[i]) s += `<text x="${X(i).toFixed(1)}" y="${H - 5}" text-anchor="${k === 0 ? 'start' : k === N - 1 ? 'end' : 'middle'}" class="ax">${esc(new Date(b.t[i]).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }))}</text>`; });
  return s + '</svg>';
}
function fillCandleCard(box, ys, h) {
  if (!box) return;
  if (!window.Signals) { box.textContent = 'Candles are not available.'; return; }
  Promise.all([detBars(ys), detStats()]).then(r => {
    if (!document.body.contains(box)) return;
    const b = r[0], st = r[1];
    if (!b || b.c.length < 30) { box.innerHTML = 'Not enough daily history to draw candles for this stock.'; return; }
    const hist = Signals.candleHistory(b, 5);
    const cur = Signals.patterns(b);
    const real = b.real && b.real[b.c.length - 1];
    let x = candleSvg(b, hist, cur);
    // 6.98: the range is on the screen, so a short candle window can never read as a short history
    const drawn = Math.min(60, b.c.length);
    x += '<p class="hint cdl-range">' + esc('Last ' + drawn + ' sessions from exchange daily candles'
      + (b.c.length > 60 ? ' (the chart shows 60 of ' + b.c.length + ' stored)' : '')
      + '. A day with only a close is a tick, not a candle; a day with nothing stored is a gap.') + '</p>';
    x += '<div class="cdl-leg"><span><i class="lg up"></i>Up</span><span><i class="lg dn"></i>Down</span><span><i class="lg l20"></i>20-day</span><span><i class="lg l50"></i>50-day</span><span><i class="lg tb"></i>Earlier bullish</span><span><i class="lg tr"></i>Earlier bearish</span></div>';
    const show = cur.filter(p => { return p.bias === 'bull' || p.bias === 'bear' || p.k === 'candle' || p.k === 'wkcandle'; });
    if (!real) x += '<p class="hint">Today\'s candle has no open / high / low yet (price only), so single candles are not tested.</p>';
    if (!show.length) x += '<p class="hint">No candle, chart pattern or signal on the latest candle. Triangles on the chart mark earlier candle patterns; hold a finger on one to see what the stock did 5 sessions later.</p>';
    else x += '<ul class="cdl-now">' + show.map(p => {
      let tr = '';
      if ((p.k === 'candle' || p.k === 'wkcandle') && p.bias !== 'neutral') {
        const own = Signals.tallyHistory({}, hist.filter(q => { return q.k === p.ck && q.i < b.c.length - 1; }))[p.ck];
        tr = `<small>This stock, last year: ${esc(detTrackText(own, p.bias))}<br>All ${st.stocks} stocks stored here: ${esc(detTrackText(st.by[p.ck], p.bias))}</small>`;
      }
      return `<li><span class="badge ${(p.bias === 'bull' ? 'pos' : p.bias === 'bear' ? 'neg' : '')}">${esc(p.name)}</span> <small class="muted">${esc(p.family || '')}</small>${tr}</li>`;
    }).join('') + '</ul><p class="hint">Rule-based reading of price action, not advice. The track record counts how often the price moved the pattern\'s way 5 sessions later.</p>';
    box.classList.remove('muted', 'small'); box.innerHTML = x;
  }).catch(() => { if (document.body.contains(box)) box.textContent = 'Candles could not be loaded right now.'; });
          }
