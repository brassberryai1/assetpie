/* MarketPulse Pro · Holdings list, folders tree, combined view, portfolio rows, Not trading folder, SGB / bond helpers
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// ================= 2.7.9: "Not trading" virtual folder =================
// Held stocks with no price ever found, no trade for 90 days, or zero volume over 3 months. A virtual view: data stays in its folder
// unless the user moves it to a real "Not trading" sub-folder.
var volJob = null, VOL_TTL = 7 * 86400000;
var volTried = {};
  // 7.111: a price can be old and still be the right price; it can also be today's and belong to another company. BSE Ltd
// sat at Rs 3.63 for a week because a wrong BSE scrip code priced it as BSEL Algo, and the screen said only "this price
// is not from today". These two checks say the harder thing, in plain words, next to the price.
function priceWarn(h, q) {
  try {
    if (!h || h.type !== 'stock') return null;
    const isin = String(h.isin || '').toUpperCase().trim();
    const code = String(h.bseCode || '').trim();
    if (/^\d{6}$/.test(code) && /^IN[A-Z0-9]{10}$/.test(isin) && C.listedInfo) {
      const byCode = C.listedInfo(code);
      if (byCode && byCode.isin && String(byCode.isin).toUpperCase() !== isin) {
        return { text: 'wrong company', why: 'BSE code ' + code + ' belongs to ' + (byCode.name || 'another company') + ', not to ' + (h.name || h.symbol) + '. This price is not this holding\u2019s price.' };
      }
    }
    const t = q && (+q.time || 0);
    if (t) {
      const days = Math.floor((Date.now() - t) / 86400000);
      if (days >= 1) return { text: 'no fetch since ' + C.fmtDate(new Date(t)), why: 'The last successful price fetch for this holding was ' + days + ' day' + (days > 1 ? 's' : '') + ' ago. The price shown is that one.' };
    }
    return null;
  } catch (e) { return null; }
}
const priceWarnHtml = (h, q) => {
  const w = priceWarn(h, q);
  return w ? `<small class="px-stamp bad"${(w.why ? ` title="${esc(w.why)}"` : '')}>${esc(w.text)}</small>` : '';
};
function ensureVol(force) {
  if (volJob) return volJob;
  CACHE.vol3m = CACHE.vol3m || {};
  const syms = A.volumeCandidates(C.summarize(S, ctx(), {}).rows, CACHE.quotes).filter(sy => { const v = CACHE.vol3m[sy]; return force || ((!v || Date.now() - v.ts > VOL_TTL) && !(Date.now() - (volTried[sy] || 0) < 5 * 60000)); });
  if (!syms.length) return Promise.resolve();
  syms.forEach(sy => { volTried[sy] = Date.now(); });
  const batches = [];
  let need = [];
  for (let i = 0; i < syms.length; i += 20) batches.push(syms.slice(i, i + 20));
  function put(sy, v) { CACHE.vol3m[sy] = { ts: Date.now(), sum: v.sum, bars: v.bars }; }
  volJob = pool(batches, 2, b => {
    return yahoo(`/v7/finance/spark?symbols=${b.map(encodeURIComponent).join(',')}&range=3mo&interval=1d`).then(t => {
      const m = A.parseVolume3m(t);
      b.forEach(sy => { const v = m[sy]; if (v && v.bars > 0) put(sy, v); else need.push(sy); });
    }, () => { need = need.concat(b); });
  }).then(() => {
    // spark gave no volume: weekly chart per symbol (at most 40 per run; the rest next time)
    return pool(need.slice(0, 40), 2, sy => {
      return yahoo(`/v8/finance/chart/${encodeURIComponent(sy)}?range=3mo&interval=1wk`).then(t => {
        const m = A.parseVolume3m(t);
        const k = Object.keys(m)[0];
        if (k) put(sy, m[k]);
      });
    });
  }).then(() => {
    volJob = null; saveCache();
    if (tab === 'reports') render(true); else refreshSheets();
    renderDrawerScope();
  }, () => { volJob = null; });
  return volJob;
}
function isNtFolder(m) { return !!m && (m.notTrading || /^not trading$/i.test(folderLabel(m))); }
function notTradingList(opts) {
  const rows = C.summarize(S, ctx(), opts || {}).rows;
  return A.notTrading(rows, CACHE.quotes, CACHE.vol3m || {}, { refreshed: !!CACHE.lastRefresh });
}
function ntQty(r) { return C.fmtNum(r.h.qty, 4) + (r.h.position === 'short' ? ' sh short' : ' sh'); }

function legend(items) {
  const tot = items.reduce((a, b) => { return a + b.value; }, 0) || 1;
  return `<div class="legend">${items.map(it => {
  const pc = it.value / tot * 100;
  return `<div><i style="background:${esc(it.color)};--c:${esc(it.color)};--p:${pc.toFixed(1)}"></i><span>${esc(it.label)}</span><span class="v">${pc.toFixed(1)}%</span></div>`;
}).join('')}</div>`;
}

function hasImportedPnl(h, key) { return h[key] !== undefined && h[key] !== null && h[key] !== '' && isFinite(+h[key]); }
// 3.14: today's ₹ move per share / unit of one holding row (LTP / NAV minus previous close); NaN when unknown
function rowUnitMove(r) { return (r.type === 'stock' || r.type === 'mf') && r.m.hasPrice ? unitMove(r.m.price, r.m.prevClose, r.m.dayKnown) : NaN; }
function day3Html(r) {
  const u = rowUnitMove(r);
  const known = r.m.dayKnown !== false;
  return `<span class="day3"><span class="d3u ${(isFinite(u) ? cls(unitMoveRound(u, r.type === 'mf').v) : 'muted')}">${fmtUnitMove(u, r.type === 'mf')}</span><span class="d3p ${(known ? cls(r.dayChangePct) : 'muted')}">${(known ? C.fmtPct(r.dayChangePct) : '—')}</span><b class="${(known ? cls(r.dayChange) : 'muted')}">${(known ? sgn(r.dayChange, v => { return C.fmtINR(v, 0); }) : '—')}</b></span>`;
}
function rowHtml(r, mode) { return isinFlag(rowHtmlBase(r, mode), r && r.h); }
function rowHtmlBase(r, mode) {
  const icon = CLASS_ICON[r.cls] || '💼';
  const mkt = r.type === 'stock' || r.type === 'mf';
  const money0 = v => { return C.fmtINR(v, 0); };
  const pc = v => { return `<i class="pc">${(Math.abs(v) >= 100 ? (v > 0 ? '+' : '') + Math.round(v) + '%' : C.fmtPct(v))}</i>`; };
  var right;
  let foot = '';
  let badge = r.type === 'stock' && r.h.position === 'short' ? ' <span class="badge short">SHORT</span>' : '';
  if (r.type === 'stock') badge += priceTag(r.m.priceSource);
  const liveDay = mkt && r.m.hasPrice && r.m.priceSource !== 'file' && r.m.priceSource !== 'manual' && r.m.priceSource !== 'cost';
  const price = r.type === 'stock' && r.m.hasPrice ? `LTP ${C.fmtINR(r.m.price)}` : (r.type === 'mf' && r.m.hasPrice ? `NAV ${C.fmtNum(r.m.price, 4)}` : '');
  // 2.18.1: average cost per share / unit next to the price
  const units = r.type === 'stock' ? +r.h.qty : (r.type === 'mf' ? +(r.h.units || r.h.qty) : 0);
  const avg = r.type === 'stock' ? +r.h.avgPrice : (units > 0 && +r.invested > 0 ? +r.invested / units : 0);
  const avgTxt = mkt && avg > 0 ? `Avg ${(r.type === 'mf' ? C.fmtNum(avg, 4) : C.fmtINR(avg))}` : (mkt ? 'Avg —' : '');
  // 6.19: which source gave the price, when it arrived, or why there is no price today (never yesterday's price as today's)
  const ysPx = r.type === 'stock' ? C.yahooSymbol(r.h.symbol, r.h.exchange) : '';
  const stamp = r.type === 'stock' ? priceStamp(CACHE.quotes[ysPx], ysPx) : null;
  const src = (stamp && stamp.text ? `<span class="px-stamp${(stamp.ok ? '' : (stamp.old ? ' old' : ' bad'))}${(stamp.slow ? ' slow' : '')}"${(stamp.why ? ` title="${esc(stamp.why)}"` : '')}>${esc(stamp.text)}</span>` : '') + priceWarnHtml(r.h, CACHE.quotes[ysPx]);
  if (mode === 'day') {
    right = `<b>${(r.m.hasPrice ? C.fmtINR(r.m.price) : '—')}</b><span class="${cls(r.dayChangePct)}">${C.fmtPct(r.dayChangePct)}</span>`;
  } else if (mkt) {
    // 2.18.1: three lines on the right: total value, today's change (middle), overall gain
    const val = r.type === 'stock' && r.h.position === 'short' ? r.m.marketValue : r.value;
    right = `<div class="metric-line"><small>Value</small><b>${money0(val)}</b></div><div class="metric-line ml-day"><small>Today</small>${(liveDay ? day3Html(r) : '<b class="muted">—</b>')}</div><div class="metric-line"><small>Gain</small><b class="${cls(r.pnl)}">${sgn(r.pnl, money0)} ${pc(r.pnlPct)}</b></div>`;
  } else {
    right = `<b>${money0(r.value)}</b><span class="${cls(r.pnl)}">${sgn(r.pnl, money0)} (${C.fmtPct(r.pnlPct)})</span>`;
  }
  const hasU = hasImportedPnl(r.h, 'statementUnrealisedPnl');
  const hasR = hasImportedPnl(r.h, 'realizedPnl');
  if (mode !== 'day' && (hasU || hasR)) {
    const u = hasU ? +r.h.statementUnrealisedPnl : r.pnl;
    foot = `<div class="li-pnl"><span${(hasU ? ' title="Unrealised P&amp;L as per the imported statement"' : '')}><small>Unrealised</small> <b class="${cls(u)}">${sgn(u, money0)}</b></span><span><small>Realised</small> <b class="${(hasR ? cls(+r.h.realizedPnl) : 'muted')}">${(hasR ? sgn(+r.h.realizedPnl, money0) : '—')}</b></span></div>`;
  }
  return `<div class="list-item${(r.type === 'mf' ? ' mf-holding-row' : '')}${(mkt && mode !== 'day' ? ' hold3' : '')}" data-id="${esc(r.id)}"><div class="avatar" style="background:${(CLASS_COLOR[r.cls] || '#999')}22;font-size:18px">${icon}</div><div class="grow"><div class="li-title${(r.type === 'mf' ? ' mf-holding-name' : '')}">${esc(r.name)}${badge}</div><div class="li-sub">${esc(memberFilter ? '' : r.member + ' · ')}${esc(r.sub)}${(r.type === 'mf' ? (mfPlatformOf(r.h) ? ` · <span class="mf-plat">via ${esc(mfPlatformOf(r.h))}</span>` : '') : (r.h.source && r.h.source !== 'Manual' ? ` · ${esc(r.h.source)}` : ''))}</div>${(price ? `<div class="li-sub li-price">${price}</div>` : '')}${(r.type === 'mf' && mfStarBadge(r.h) ? `<div class="li-sub li-stars">${mfStarBadge(r.h)}</div>` : '')}${(avgTxt && mode !== 'day' ? `<div class="li-sub li-avg">${avgTxt}</div>` : '')}${(src ? `<div class="li-sub li-px">${src}</div>` : '')}</div><div class="li-right${(mkt && mode !== 'day' ? ' three-lines' : '')}">${right}</div>${foot}</div>`;
}

function bindCommon(el) {
  bindIndexTiles(el);
  $$('[data-id]', el).forEach(n => { n.onclick = () => { openHolding(n.getAttribute('data-id')); }; });
  $$('[data-member]', el).forEach(n => { n.onclick = () => { setScope('folder', n.getAttribute('data-member')); }; });
  $$('[data-act="add"]', el).forEach(n => { n.onclick = chooseAddType; });
  bindFdActs(el);
  $$('[data-act="remset"]', el).forEach(n => { n.onclick = openReminderSettings; });
  $$('[data-act="openreminders"]', el).forEach(n => { n.onclick = () => { setTab('reminders'); }; });
  if (window.bindAlertRows) bindAlertRows(el);
  if (window.bindSummaryActs) bindSummaryActs(el);
  bindDpReminderActions(el);
  $$('[data-act="goimport"]', el).forEach(n => { n.onclick = () => { setTab('import'); }; });
  $$('[data-empty-journey]', el).forEach(n => { n.onclick = () => { startEmptyJourney(n.getAttribute('data-empty-journey')); }; });
}

var EMPTY_JOURNEYS = [
  ['setup', '👥', 'Set up people & accounts', 'Create a family profile and at least one broker, fund or FD account.'],
  ['add', '➕', 'Add holdings manually', 'Enter a stock, mutual fund, fixed deposit or other investment.'],
  ['import', '📥', 'Import a statement', 'Load a broker export, CAS, FD receipt, PDF, spreadsheet or CSV.'],
  ['mf', '🧺', 'Add a mutual fund & folio', 'Choose a scheme and enter units, invested amount and folio number.'],
  ['fd', '🏦', 'Add or scan a fixed deposit', 'Enter FD details or scan a receipt to calculate today’s value.'],
  ['search', '🔎', 'Search everything', 'Find screens and reports now; holdings appear here after you add them.'],
  ['downloads', '📄', 'Download PDFs', 'Open family profiles, statements and reports for PDF or ZIP export.'],
  ['backup', '🔐', 'Back up or restore', 'Create an encrypted backup or restore a file from another device.'],
  ['sync', '☁️', 'Set up Google Drive sync', 'Optionally sync an encrypted copy through your own Google Drive.']
];
function startEmptySetup(after) {
  function addFolder(pid) { memberForm(null, () => { if (after) after(); else setTab('family'); }, pid); }
  if (S.members.length) { if (after) after(); else setTab('family'); return; }
  if (S.persons.length) {
    return picker('Choose a person for the first account', S.persons.map(p => { return { label: p.name, sub: p.entity || 'Individual', value: p.id }; }), addFolder);
  }
  addProfileForm(p => {
    if (personFolders(p.id).length) { if (after) after(); else setTab('family'); }
    else addFolder(p.id);
  });
}
function startEmptyJourney(id) {
  if (id === 'setup') return startEmptySetup();
  if (id === 'add') return S.members.length ? chooseAddType() : startEmptySetup(chooseAddType);
  if (id === 'import') return setTab('import');
  if (id === 'mf' || id === 'fd') {
    const type = id;
    return S.members.length ? openForm(type, null) : startEmptySetup(() => { openForm(type, null); });
  }
  if (id === 'search') return openGlobalSearch();
  if (id === 'downloads') return setTab('downloads');
  if (id === 'backup') return openBackup();
  if (id === 'sync') return openAccount();
}

// ---------------- holdings ----------------
var SORTS = [['value', 'Value'], ['name', 'Name'], ['pnl', 'P&L'], ['pnlPct', 'P&L %'], ['day', 'Day change'], ['dayPct', 'Day change %'], ['invested', 'Invested'], ['member', 'Member'], ['type', 'Asset type'], ['broker', 'Broker / platform']];
function brokerKeyOf(r) { return r.type === 'mf' ? (mfPlatformOf(r.h) || '~Broker not set') : (r.h.source && r.h.source !== 'Manual' ? brokerShort(r.h.source) : ((member(r.memberId) || {}).broker ? brokerShort(member(r.memberId).broker) : '~No broker')); }
var holdLimit = 150;
// Unlisted / delisted / suspended / zero-value holdings get their own section.
var DEAD_LABEL = { unlisted: 'Unlisted', delisted: 'Delisted', suspended: 'Suspended', zero: 'Zero value', auto: 'No market price' };
// 7.56: paper that stopped trading keeps its last traded close from the source, never the imported statement price.
// Every entry here is a public record; a scrip with no entry says so instead of showing a guess.
var LAST_CLOSE = { SANCO: { c: 2.9, d: '2026-06-04', src: 'NSE last traded close before suspension w.e.f. 5 Jun 2026' } };
function lastCloseOf(h) { const k = String((h && h.symbol) || '').trim().toUpperCase(); return LAST_CLOSE[k] || null; }
function deadValueOf(r) { const lc = lastCloseOf(r.h); if (lc) return (+r.h.qty || 0) * lc.c; return Math.max(0, +r.value || 0); }
function deadTotal(list) { let v = 0; (list || []).forEach(r => { v += deadValueOf(r); }); return v; }
function deadNoteHtml(r) {
  const lc = lastCloseOf(r.h), q = +r.h.qty || 0;
  if (lc) return `<div class="hint" style="margin:-4px 0 10px 44px">not trading · last close ${C.fmtINR(lc.c)} on ${C.fmtDate(lc.d)} · value ${C.fmtINR(q * lc.c, 0)} at that close</div>`;
  return `<div class="hint" style="margin:-4px 0 10px 44px">not trading · last close not on record · shown at the imported price ${C.fmtINR(+r.h.lastPrice || 0)}</div>`;
}
function deadKind(r) {
  if (!r || r.type !== 'stock') return '';
  // 7.57: a scrip with a recorded last traded close has stopped trading, whatever price a stale quote still shows.
  if (lastCloseOf(r.h)) return 'suspended';
  const st = r.h.status || '';
  if (st === 'listed') return '';
  if (st) return st;
  const q = r.m || {};
  if (q.hasPrice && q.priceSource !== 'cost' && +q.price > 0 && +q.price <= 2) return 'zero';
  if (q.priceSource === 'cost' && CACHE.lastRefresh && !(+r.h.avgPrice > 0) && !(+r.h.lastPrice > 2)) return 'auto';
  return '';
}
function deadSectionHtml(dead) {
  if (!dead.length) return '';
  let tv = 0;
  let ti = 0;
  dead.forEach(r => { tv += deadValueOf(r); ti += r.invested || 0; });
  const open = S.settings.deadOpen !== 0;
  let h = `<div class="section-title" id="deadHead" style="margin:16px 0 6px;cursor:pointer"><i class="cz-chev" data-open="${(open ? 1 : 0)}" aria-hidden="true" style="vertical-align:middle"></i> 🗃 Unlisted, delisted &amp; zero-value · ${dead.length} · ${C.fmtShort(tv)}</div>`;
  if (!open) return h;
  h += `<div class="card" style="padding:4px 14px"><p class="hint" style="margin:6px 0">Kept out of the main list. Invested ${C.fmtShort(ti)}. Tap a holding to change its status.</p>`;
  const groups = {};
  const order = [];
  dead.forEach(r => { if (!groups[r.member]) { groups[r.member] = []; order.push(r.member); } groups[r.member].push(r); });
  order.forEach(g => {
    h += `<div class="section-title" style="margin:10px 0 0">${esc(g)}</div>`;
    groups[g].forEach(r => { h += rowHtml(r).replace('</div><div class="li-sub">', ` <span class="badge">${esc(DEAD_LABEL[deadKind(r)] || '')}</span></div><div class="li-sub">`) + deadNoteHtml(r); });
  });
  return h + '</div>';
}

// 6.75: every holding the app thinks is short, in one place, with the count and a one-tap fix. A short inverts the
// profit shown for that holding and (before 6.75) removed its Sell button, so a wrongly imported one is a wrong number
// on a screen he trusts.
function shortHoldingsList() {
  return (S.holdings || []).filter(h => { return h.type === 'stock' && h.position === 'short' && !h.soldOut; });
}
function setHoldingLong(id) {
  const h = (S.holdings || []).filter(x => { return x.id === id; })[0]; if (!h) return;
  const nm = C.stockName(h) || h.symbol || 'Holding';
  doChange('Set ' + nm + ' as long', () => { h.position = 'long'; }, nm + ' set to Long · its own profit and Sell button are back');
}
function shortCardHtml() {
  const list = shortHoldingsList();
  if (!list.length) return '';
  const rows = list.map(h => {
    const nm = C.stockName(h) || h.symbol || 'Holding';
    const mem = (member(h.memberId) || {}).name || 'Unassigned';
    return `<div class="list-item"><div class="grow"><div class="li-title">${esc(nm)} <span class="badge short">SHORT</span></div><div class="li-sub">${esc(mem)} · ${C.fmtNum(h.qty, 4)} sh${(h.avgPrice ? ' · sold at ' + C.fmtINR(h.avgPrice) : ' · sold price not recorded')}</div><div class="row wrap gap mt"><button type="button" class="btn sm ghost" data-shortfix="${esc(h.id)}">Not a short · set Long</button><button type="button" class="btn sm" data-shortcover="${esc(h.id)}">Cover short</button></div></div></div>`;
  }).join('');
  return `<div class="card span2 short-card"><h3>Short positions <span class="badge warn">${list.length}</span> <span class="muted small">marked SHORT · their profit is shown the other way round</span></h3>${rows}<p class="hint">If one of these was never a short, tap "Not a short · set Long": its real profit and its Buy more / Sell buttons come back. Undo is available.</p></div>`;
}
function bindShortCard(el) {
  $$('[data-shortfix]', el).forEach(b => {
    b.onclick = e => { e.stopPropagation(); e.preventDefault(); setHoldingLong(b.getAttribute('data-shortfix')); };
  });
  $$('[data-shortcover]', el).forEach(b => {
    b.onclick = e => {
      e.stopPropagation(); e.preventDefault();
      const h = (S.holdings || []).filter(x => { return x.id === b.getAttribute('data-shortcover'); })[0];
      if (h) openCover(h);
    };
  });
}
// 4.01: holdings sold in full stay in the data (C.soldOut) with their trades; listed here with the realised P&L
function soldSectionHtml(lock) {
  const sold = C.summarize(S, ctx(), Object.assign({}, scopeOpts(), { includeClosed: true })).rows.filter(r => { return C.soldOut(r.h) && (!lock || r.type === lock); });
  if (!sold.length) return '';
  let tot = 0; sold.forEach(r => { tot += +r.h.realizedPnl || 0; });
  const money0 = v => { return C.fmtINR(v, 0); };
  return `<div class="card" style="padding:4px 14px;margin-top:12px">${blockHtml('sold', `✅ Sold holdings · ${sold.length}`, sold.map(r => {
  return `<div class="list-item" data-id="${esc(r.id)}"><div class="grow"><div class="li-title">${esc(r.name)}</div><div class="li-sub">${esc(r.member)} · sold ${C.fmtDate(r.h.soldOut)}</div></div><div class="li-right"><b class="${cls(+r.h.realizedPnl || 0)}">${sgn(+r.h.realizedPnl || 0, money0)}</b><span class="muted">realised</span></div></div>`;
}).join(''), `Realised <b class="${cls(tot)}">${sgn(tot, money0)}</b> · tap one for its trades`)}</div>`;
}
// opts (v2.5): { lock: 'stock' | 'mf', filter, top: html above the list, after: fn } for the Stocks / Mutual funds menus
/* 6.98: what the list is actually made of. A weight donut of the biggest holdings, with everything past the
 * sixth folded into "others" so the ring stays readable, and the percentage printed next to each name so the
 * ring is never the only place a number lives. The denominator is stated in words under it: it is the value of
 * the rows this screen is showing right now, not of the whole portfolio, because the chips above can filter. */
// 7.181: the ring's percentages are shares of the figure the list prints under it, so the slices always add up to that
// total. It used to divide by trading + non-trading only, so with unlisted / zero-value rows on screen the pie and the
// total disagreed by exactly their value - the rupee he would notice. The unlisted value is now its own slice.
function weightDonutHtml(rows, total, deadVal) {
  if (!(total > 0) || !rows || !rows.length) return '';
  var named = rows.slice().sort(function (a, b) { return (+b.value || 0) - (+a.value || 0); });
  var top = named.slice(0, 6);
  var rest = named.slice(6);
  var restVal = rest.reduce(function (a, r) { return a + (+r.value || 0); }, 0);
  var parts = top.map(function (r, i) {
    return { label: holdLabel(r), n: +r.value || 0, cls: 'w' + (i + 1) };
  });
  // 7.181: the unlisted / zero-value rows are part of the total the list prints, so their value sits inside the ring's
  // last slice instead of being left out of it - the slices now add up to exactly the total printed under the ring.
  var deadN = +deadVal || 0;
  if (restVal > 0 || deadN > 0) parts.push({ label: (rest.length ? rest.length + ' others' : '') + (deadN > 0 ? (rest.length ? ' + unlisted' : 'Unlisted / zero') : ''), n: restVal + deadN, cls: 'w7' });
  var ring = chartDonut(parts, 104);
  var key = parts.map(function (p) {
    var pc = (p.n / total) * 100;
    return '<li><i class="wdot dg-' + p.cls + '"></i><span class="wnm">' + esc(p.label) + '</span>'
      + '<b>' + (pc < 0.05 ? '<0.1' : pc.toFixed(1)) + '%</b></li>';
  }).join('');
  return '<div class="card wcard"><div class="wcard-h"><b>What the portfolio is made of</b>'
    + '<span class="small muted">weight of each holding in the value shown below</span></div>'
    + '<div class="wcard-b"><div class="wring">' + ring + '</div><ul class="wkey">' + key + '</ul></div>'
    + '<p class="hint">Weight = that holding\'s value ÷ ' + C.fmtShort(total) + ', the value of the '
    + rows.length + ' row' + (rows.length === 1 ? '' : 's') + ' this screen is showing. Change the chips above and these weights follow.</p></div>';
}
// 7.41: the average price of a row when none was saved with it
function avgOfRow(r) { const q = +(r.h.qty || r.h.units) || 0; return q ? (+r.invested || 0) / q : NaN; }
function holdLabel(r) {
  if (!r) return 'Holding';
  if (r.name) return r.name;
  var h = r.h || {};
  return h.name || h.symbol || h.sym || r.sym || r.label || 'Holding';
}

/* 7.47: "Audit data" - every holding checked against what the app can actually see: does the symbol exist,
 * is the company confirmed by an ISIN, is there a price, where did it come from and how old is it. It lists the rows
 * that fail with one reason each. It never changes a price, and it says what it cannot check. */
// 7.54: paper that no source quotes any more is kept apart. Nothing is hidden and nothing is thrown away: the rows
// sit in their own card with the price they carry and the fact that it is not a live one, and the headline value says
// how much of it is that dead paper.
// 7.62: a holding whose value is wildly out of line with what it cost is not a profit, it is a suspect row - the shape a
// wrong-company symbol match takes (Sanco turned into Sancode at Rs 1,605 read as a 1.7 crore gain). Nothing here changes a
// number; it names the row and puts it in front of him.
// 7.63: the BSE list carries the company name next to the ISIN, so a row whose ISIN belongs to a different company than the
// row's own name can be named exactly - "this ISIN belongs to Sancode Technologies, not Sanco Industries" - without guessing.
function isinOwnerName(isin) {
  try {
    const key = String(isin || '').trim().toUpperCase();
    if (!/^IN[A-Z0-9]{9}\d$/.test(key)) return '';
    const list = String((window.BSE_LIST || '')).split(';');
    for (let i = 0; i < list.length; i++) {
      const q = list[i].split('|');
      if (q.length >= 4 && q[1] === key) return q[3] || '';
    }
  } catch (e) { }
  return '';
}
function isinForSymbol(sym) {
  if (!sym) return '';
  const m = String((typeof window !== 'undefined' && window.BSE_LIST) || '').match(new RegExp('\\|(IN[A-Z0-9]{10})\\|' + sym.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\|'));
  return m ? m[1] : '';
}
function isinFlag(html, h) {
  const why = h && suspectReason(h);
  return why ? html.replace('<div class="li-sub">', '<div class="li-sub loss" style="font-weight:700">🚩 CHECK: ' + esc(why) + '</div><div class="li-sub">') : html;
}
function nameTokensOf(s) { return String(s || '').toUpperCase().replace(/[^A-Z ]+/g, ' ').split(/\s+/).filter(function(w) { return w.length > 3 && !/^(LIMITED|INDIA|INDIAN|INDUSTRIES|INDUSTRY|COMPANY|CORPORATION|ENTERPRISES)$/.test(w); }); }
function isinNameMismatch(h) {
  if (!h || h.type !== 'stock') return '';
  const owner = isinOwnerName(h.isin);
  if (!owner) return '';
  const mine = nameTokensOf(h.name);
  const theirs = nameTokensOf(owner);
  if (!mine.length || !theirs.length) return '';
  const hit = mine.some(function(w) {
    return theirs.some(function(t) {
      if (t === w) return true;
      // Handle broker truncations (e.g. INFRASTRUC vs INFRASTRUCTURE, BEARING vs BEARINGS) while keeping short prefixes like SANCO vs SANCODE distinct.
      return w.length >= 6 && t.length >= 6 && (t.indexOf(w) === 0 || w.indexOf(t) === 0);
    });
  });
  return hit ? '' : owner;
}
function suspectReason(h) {
  if (!h || h.type !== 'stock') return '';
  const isin = String(h.isin || '').trim().toUpperCase(), sym = String(h.symbol || '').trim().toUpperCase();
  if (!isin) return 'ISIN is missing';
  if (!/^IN[A-Z0-9]{9}\d$/.test(isin)) return 'ISIN ' + isin + ' is not in a valid format';
  const listed = isinForSymbol(sym);
  if (listed && listed !== isin) return 'ISIN does not match ' + sym + ' (exchange list has ' + listed + ')';
  // If the exchange list confirms both the symbol and ISIN point to the same security, skip fuzzy name checks.
  if (!(listed && listed === isin)) {
    const owner = isinNameMismatch(h);
    if (owner) return 'its ISIN belongs to ' + owner + ', not ' + (h.name || 'this company');
  }
  const q = +h.qty || 0, avg = +h.avgPrice || 0, lp = +h.lastPrice || 0;
  if (!(q > 0)) return '';
  const inv = q * avg, val = q * lp;
  if (avg > 0 && lp > 0 && lp > 5 * avg) return 'price is ' + (lp / avg).toFixed(1) + 'x its average cost';
  if (inv > 0 && val > 20 * inv) return 'value is ' + Math.round(val / inv) + 'x what it cost';
  return '';
}
function suspectHoldings(filterType) {
  if (filterType && filterType !== 'all' && filterType !== 'stock') return [];
  return (S.holdings || []).filter(function(h) { return !!suspectReason(h); });
}
function suspectCardHtml(filterType) {
  const list = suspectHoldings(filterType);
  if (!list.length) return '';
  const body = list.map(function(h) {
    return '<div class="list-item suspect-row" data-hid="' + esc(h.id) + '" role="button" tabindex="0"><div class="grow"><div class="li-title">' + esc(C.stockName(h) || h.symbol || 'Holding') + ' <span class="badge">CHECK</span></div>'
      + '<div class="li-sub suspect-why">' + esc(h.symbol || '') + (h.isin ? ' · ' + esc(h.isin) : '') + ' · ' + esc(suspectReason(h)) + '</div></div>'
      + '<div class="li-right"><b>' + C.fmtINR((+h.qty || 0) * (+h.lastPrice || 0), 0) + '</b><span class="muted small">at that price</span></div></div>';
  }).join('');
  const openAttr = list.length <= 3 ? ' open' : '';
  return '<div class="card suspect-card"><details class="suspect-details"' + openAttr + '>'
    + '<summary class="suspect-sum"><span class="suspect-title">⚠️ ' + list.length + ' stock' + (list.length === 1 ? ' holding needs' : ' holdings need') + ' a check</span>'
    + '<span class="muted small suspect-sub">ISIN, symbol or price · tap to ' + (list.length <= 3 ? 'hide' : 'view') + ' rows</span></summary>'
    + '<div class="suspect-body">' + body
    // 7.67: the warning card also opens the tick list, so a wrong company is fixed by him, row by row
    + '<div class="row" style="margin:10px 0 4px"><button type="button" class="btn sm ghost" data-isinfix="1">🆔 Check these rows\' ISINs</button></div></div></details></div>';
}
function nonTradingRows(rows) {
  // The test is the NSE bhavcopy, not the row: a scrip NSE did not trade today and that no quote reaches is not trading.
  // A row with a live quote stays out of this card even when the symbol is missing from the file.
  const N = (window.NseData && NseData.state) ? NseData.state() : null;
  const eod = (N && N.eod) || null;
  const q = (eod && eod.q) || null;
  const haveList = !!(q && Object.keys(q).length > 500);
  return (rows || []).filter(r => {
    if (r.type !== 'stock') return false;
    const m = r.m || {}, h = r.h || {};
    if (m.priceSource === 'live') return false;
    if (m.priceSource === 'cost' || !m.hasPrice) return true;
    if (!haveList) return false;
    const sym = (window.NseData && NseData.nseSymbol) ? NseData.nseSymbol(h) : C.cleanSymbol(h.symbol);
    const isNse = !h.exchange || String(h.exchange).toUpperCase() === 'NSE';
    return !!(sym && isNse && !q[sym]);
  });
}
function nonTradingValue(rows) { let v = 0; nonTradingRows(rows).forEach(r => { v += +r.value || 0; }); return v; }
function nonTradingHtml(rows) {
  const list = nonTradingRows(rows);
  if (!list.length) return '';
  let tot = 0;
  list.forEach(r => { tot += +r.value || 0; });
  const body = list.slice().sort((a, b) => { return (+b.value || 0) - (+a.value || 0); }).map(r => {
    const h = r.h || {};
    const p = +h.lastPrice > 0 ? C.fmtINR(+h.lastPrice) : 'no price';
    const d = h.priceDate || h.statementDate || '';
    return `<div class="list-item"><div class="grow"><div class="li-title">${esc(holdLabel(r))} <span class="badge">NOT TRADING</span></div>`
      + `<div class="li-sub">${esc(r.member || '')} · ${C.fmtNum(+h.qty || 0, 4)} shares · ${esc(h.source || 'imported')} price ${p}${(d ? ' · ' + esc(d) : '')} · no source quotes this symbol</div></div>`
      + `<div class="li-right"><b>${C.fmtINR(+r.value || 0, 0)}</b><span class="muted small">at that price</span></div></div>`;
  }).join('');
  return `<div class="card" style="padding:6px 14px;margin-top:10px"><h3>Non trading <span class="badge">${list.length}</span> `
    + `<span class="muted small">no live price · shown at the imported price, never counted as a live quote</span></h3>${body}`
    + `<p class="hint">Total here ${C.fmtINR(tot, 0)}. These are suspended, delisted or BSE-only scrips; Audit data names the reason for each one.</p></div>`;
}
// ISIN -> BSE scrip (code, symbol) from the app's own BSE list, for rows imported with an ISIN as the symbol
function bseByIsin(isin) {
  try {
    const key = String(isin || '').trim().toUpperCase();
    if (!/^IN[A-Z0-9]{9}\d$/.test(key)) return null;
    const list = String((window.BSE_LIST || '')).split(';');
    for (let i = 0; i < list.length; i++) {
      const q = list[i].split('|');
      if (q.length >= 3 && q[1] === key) return { code: q[0], symbol: q[2], name: q[3] || '' };
    }
  } catch (e) { }
  return null;
}
function auditDataRows() {
  const t = C.summarize(S, ctx(), scopeOpts());
  const N = (window.NseData && NseData.state) ? NseData.state() : null;
  const eod = (N && N.eod) || null;
  const eodDate = (eod && eod.date) || '';
  const out = [];
  const deadRows = [];
  const repair = [];
  const ntIds = {};
  nonTradingRows(t.rows).forEach(r => { ntIds[r.id] = 1; });
  t.rows.forEach(r => {
    const h = r.h || {};
    const issues = [];
    const m = r.m || {};
    if (r.type === 'stock') {
      const sym = (window.NseData && NseData.nseSymbol) ? NseData.nseSymbol(h) : C.cleanSymbol(h.symbol);
      if (!sym) issues.push('no symbol, so no price can be looked up');
      if (suspectReason(h)) issues.push(suspectReason(h) + ' - check the symbol and ISIN, a wrong company match reads like a profit');
      const isin = String(h.isin || '').toUpperCase();
      if (!/^IN[A-Z0-9]{9}\d$/.test(isin)) issues.push('no ISIN, so the company is not confirmed');
      const isNse = !h.exchange || String(h.exchange).toUpperCase() === 'NSE';
      if (sym && isNse && eod && eod.q && !eod.q[sym]) issues.push('not in the latest NSE bhavcopy (' + eodDate + '): suspended, delisted, or a symbol that is not an NSE equity');
      if (m.priceSource === 'cost') {
        const p = +h.lastPrice > 0 ? ' - it is showing the imported price ' + C.fmtINR(+h.lastPrice) + (h.source ? ' from ' + h.source : '') : '';
        issues.push('no live price at all' + p);
      } else if (m.priceSource === 'stale') issues.push('price is stale: the last refresh did not get a new one');
      else if (m.priceSource === 'file') issues.push('statement price only, not a live quote');
      else if (m.hasPrice && h.lastPrice && +h.lastPrice > 0 && Math.abs(+h.lastPrice - +m.price) > 0.001 && !m.dayKnown) issues.push('imported price ' + C.fmtINR(+h.lastPrice) + ' differs from the quote ' + C.fmtINR(+m.price));
    } else if (r.type === 'mf') {
      if (!h.schemeCode) issues.push('no AMFI scheme code, so the NAV cannot be matched');
      if (!(+h.units > 0)) issues.push('no units');
      if (m.priceSource === 'cost') issues.push('no NAV found for this scheme yet');
    }
    // 7.53: a blank average cost and a zero imported price are missing data, not duplicates - two rows of the same
    // symbol under two different people are two different holdings and are never flagged here.
    if (r.type === 'stock') {
      if (!(+h.avgPrice > 0)) issues.push('no average cost, so its P&L cannot be right');
      if (!(+h.lastPrice > 0) && !(m.hasPrice)) issues.push('the imported price is 0, which silently makes its value 0');
    }
    // 7.54: a row no source quotes is not a row-by-row data error - it is listed as non trading.
    if (ntIds[r.id]) {
      deadRows.push({ name: holdLabel(r), member: r.member || '', value: +r.value || 0 });
      const b = bseByIsin(h.symbol) || bseByIsin(h.isin);
      if (b) repair.push({ id: r.id, name: holdLabel(r), code: b.code, symbol: b.symbol });
      return;
    }
    if (issues.length) out.push({ id: r.id, name: holdLabel(r), member: r.member || '', type: r.type, sym: h.symbol || '', value: +r.value || 0, issues });
  });
  return { rows: out, dead: deadRows, repair: repair, total: t.rows.length, eodDate };
}
function openAuditData() {
  const a = auditDataRows();
  openSheet('Audit data', body => {
    const deadN = (a.dead || []).length, deadV = (a.dead || []).reduce((s2, d) => { return s2 + (+d.value || 0); }, 0);
    let x = `<p class="hint">${a.total} holding${a.total === 1 ? '' : 's'} checked. ${a.rows.length ? `<b>${a.rows.length}</b> need a look` : '<b>none</b> need a look'}.${(deadN ? ` ${deadN} non trading (${C.fmtINR(deadV, 0)}) - they sit in their own card on the holdings screen.` : '')} NSE bhavcopy date: ${esc(a.eodDate || 'not loaded')}.</p>`;
    x += `<button class="btn block" id="au_isin" type="button">🆔 Check every ISIN against the exchange list</button>`
      + `<p class="hint">Lists every row whose ISIN does not belong to its symbol, with what the exchange record says instead. Nothing changes until you tick a row and press Apply.</p>`;
    if ((a.repair || []).length) x += `<button class="btn block" id="au_rep" type="button">🔧 Repair ${a.repair.length} row${(a.repair.length === 1 ? '' : 's')} to their BSE symbol</button><p class="hint">Each of these was imported with an ISIN where the symbol belongs. The BSE code comes from the app's own BSE list, and only when the row's ISIN is exactly that BSE record's ISIN - a similar name is never enough. A row with no ISIN match is not offered here.</p>`;
    if (a.rows.length) {
      x += a.rows.map(r => `<div class="list-item"><div class="grow"><div class="li-title">${esc(r.name)}${(r.sym ? ` <span class="muted small">${esc(r.sym)}</span>` : '')}${(r.member ? ` <span class="muted small">· ${esc(r.member)}</span>` : '')}</div>`
        + `<div class="li-sub">${r.issues.map(i => esc(i)).join(' · ')}</div></div>`
        + `<div class="li-right"><b>${C.fmtINR(r.value, 0)}</b><span class="muted small">value shown</span></div></div>`).join('');
    } else {
      x += '<div class="card soft">✅ Every holding has a symbol, a confirmed identity and a price with a known source.</div>';
    }
    x += '<p class="hint mt">The same symbol under two different people is two different holdings, never a duplicate - this list only looks at each row on its own.</p>'
      + '<p class="hint">What this cannot check: whether an old imported price was ever right, and whether a suspended share will trade again. It never changes a price by itself - tap a row on the holdings screen to correct it.</p>';
    body.innerHTML = x;
    const ib = $('#au_isin', body); if (ib) ib.onclick = () => { if (typeof openIsinFix === 'function') openIsinFix(); };
    const rb = $('#au_rep', body);
    if (rb) rb.onclick = () => {
      let n = 0;
      (a.repair || []).forEach(fix => {
        const h = (S.holdings || []).filter(x2 => { return x2.id === fix.id; })[0];
        if (!h) return;
        h.symbol = fix.symbol; h.exchange = 'BSE'; h.bseCode = fix.code; n++;
      });
      if (n) { save(); toast(n + ' row' + (n === 1 ? '' : 's') + ' set to their BSE symbol'); closeTop(); render(true); }
    };
  }, '', { size: 'form' });
}
/* 7.177: the trading total and the non-trading line that belongs under it. A holding with no price from any source -
 * not in the bhavcopy, no live quote, no statement price, no NAV - has no market value, so it is kept out of the trading
 * figures and named here with its count and the value it carries. The grand total under it counts it, so the figure he
 * reads as his net worth does not move: only the split does. A row with an old or stale price is not here - it has a price. */
function tradeSplitHtml(split, deadVal, deadView) {
  if (deadView || !split || !split.nonTradingCount) return '';
  const n = split.nonTradingCount;
  const grand = split.trading + split.nonTrading + (+deadVal || 0);
  return `<div class="nt-line"><div class="nt-l"><span class="badge warn">NON-TRADING</span> <b>${n} holding${(n === 1 ? '' : 's')} · ${C.fmtShort(split.nonTrading)}</b><small>no market price from any source · shown at what they cost · kept out of the trading value above</small></div>`
    + `<div class="nt-r"><b>Total incl. non-trading ${C.fmtShort(grand)}</b><small>trading ${C.fmtShort(split.trading)} + non-trading ${C.fmtShort(split.nonTrading)}${((+deadVal > 0) ? ' + the unlisted/delisted list below' : '')}</small></div></div>`;
}
function renderHoldings(el, opts) {
  opts = opts || {};
  holdFilter = opts.filter || mainHoldFilter;
  const lock = opts.lock || '';
  if (lock) holdFilter.cls = lock;
  const again = () => { renderHoldings(el, opts); };
  const t = C.summarize(S, ctx(), scopeOpts());
  let rows = C.filterRows(t.rows, holdFilter.cls === 'dead' ? Object.assign({}, holdFilter, { cls: 'all' }) : holdFilter);
  if (lock === 'stock' && holdFilter.cap && holdFilter.cap !== 'all') rows = rows.filter(r => { return capOfH(r.h) === holdFilter.cap; });
  rows = C.sortRows(rows, S.settings.sort, S.settings.sortDir);
  const mfAll = lock === 'mf' ? rows.slice() : null;
  if (lock === 'mf' && holdFilter.plat) rows = rows.filter(r => { return (mfPlatformOf(r.h) || '__none') === holdFilter.plat; });
  if (S.settings.sort === 'broker') { const bdir = S.settings.sortDir === 'desc' ? -1 : 1; rows = rows.slice().sort((a, b) => { return bdir * brokerKeyOf(a).localeCompare(brokerKeyOf(b)) || b.value - a.value; }); }
  const deadRows = rows.filter(r => { return deadKind(r); });
  if (holdFilter.cls === 'dead') { rows = deadRows; }
  else rows = rows.filter(r => { return !deadKind(r); });
  // 7.177: the four figures on the strip are the trading figures. A row with no price from any source is not a market
  // value, so it is kept out of all four (value, invested, P&L and today) instead of sitting in the total at its cost;
  // it is named on its own line right under them, and the grand total under that still counts it.
  const split = C.tradeSplit(rows);
  // the grand total must be the same figure he had before the split: every row in scope at its own value
  const deadVal = deadRows.reduce((s, r) => { return s + (+r.value || 0); }, 0);
  let inv = 0;
  let val = 0;
  let pnl = 0;
  let day = 0;
  rows.forEach(r => { if (C.hasNoPrice(r)) return; inv += r.invested; val += r.value; pnl += r.pnl; day += r.dayChange; });
  let h = (opts.top || '') + '<div class="toolbar"><input class="search" id="hq" placeholder="Search ' + (lock === 'stock' ? 'stocks' : (lock === 'mf' ? 'mutual funds' : 'holdings')) + '" value="' + esc(holdFilter.q) + '">';
  h += `<button class="btn ghost sm" id="sortBtn">⇅ ${esc((SORTS.filter(s => { return s[0] === S.settings.sort; })[0] || SORTS[0])[1])}${(S.settings.sortDir === 'asc' ? ' ↑' : ' ↓')}</button>`;
  h += `<button class="btn ghost sm" id="auditBtn" type="button" title="Check every holding's symbol, ISIN and price against the source">🩺 Audit data</button></div>`;
  // 7.191: the accounts view is a phone view; on a wide screen the same setting falls back to the list
  holdView = S.settings.holdView === 'combined' ? 'combined' : (S.settings.holdView === 'folders' ? 'folders' : (S.settings.holdView === 'portfolios' && !isWide() ? 'portfolios' : 'list'));
  const comb = holdView === 'combined';
  const foldersOn = holdView === 'folders';
  const pfOn = holdView === 'portfolios';
  h += `<div class="seg hv-seg${(isWide() ? '' : ' hv-seg4')}"><button type="button" data-hv="list" class="${(holdView === 'list' ? 'on' : '')}">☰ List</button><button type="button" data-hv="folders" class="${(foldersOn ? 'on' : '')}">📁 Folders</button>${(isWide() ? '' : `<button type="button" data-hv="portfolios" class="${(pfOn ? 'on' : '')}">▤ Accounts</button>`)}<button type="button" data-hv="combined" class="${(comb ? 'on' : '')}">⧉ Combined</button></div>`;
  let chips = comb ? [['all', 'All'], ['stock', 'Stocks'], ['mf', 'Mutual funds']] : [['all', 'All'], ['stock', 'Stocks'], ['mf', 'Mutual funds'], ['fd', 'FDs']].concat(['sgb', 'bond'].filter(k => { return debtShown(k); }).map(k => { return [k, k === 'sgb' ? 'SGBs' : 'Bonds']; })).concat([['others', 'Others'], ['dead', '🗃 Unlisted/zero']]);
  if (comb && holdFilter.cls !== 'all' && holdFilter.cls !== 'stock' && holdFilter.cls !== 'mf') holdFilter.cls = 'all';
  if (lock === 'stock') chips = [['all', 'All caps']].concat(['large', 'mid', 'small', 'micro', 'etf', 'none'].map(k => { return [k, C.CAP_LABEL[k].replace(' / index fund', '')]; }));
  else if (lock) chips = [];
  if (lock === 'mf' && mfAll) {
    const pg = platformGroups(mfAll);
    if (holdFilter.plat && !pg.some(g => { return g.key === holdFilter.plat; })) holdFilter.plat = '';
    if (pg.length) h += `<div class="chips mf-plat-chips" aria-label="Broker / platform"><button class="chip${(!holdFilter.plat ? ' on' : '')}" data-mfplat="">All brokers</button>${pg.map(g => { return `<button class="chip${(holdFilter.plat === g.key ? ' on' : '')}" data-mfplat="${esc(g.key)}">${esc(g.label)} <small>${g.n}</small></button>`; }).join('')}</div>`;
  }
  h += `<div class="chips">${chips.map(c => { return lock === 'stock' ? `<button class="chip${((holdFilter.cap || 'all') === c[0] ? ' on' : '')}" data-cap="${c[0]}">${c[1]}</button>` : `<button class="chip${(holdFilter.cls === c[0] ? ' on' : '')}" data-cls="${c[0]}">${c[1]}</button>`; }).join('')}`;
  if (lock !== 'mf') h += `<button class="chip${(holdFilter.position === 'short' ? ' on' : '')}" data-pos="short">Short only</button>`;
  h += `<button class="chip${(holdFilter.pnl === 'gain' ? ' on' : '')}" data-pnl="gain">Gainers</button>`;
  h += `<button class="chip${(holdFilter.pnl === 'loss' ? ' on' : '')}" data-pnl="loss">Losers</button></div>`;
  h += shortCardHtml();   // 6.75: the count of holdings the app thinks are short, right at the top
  const scopeCls = lock || holdFilter.cls || 'all';
  const showIsinTools = scopeCls === 'all' || scopeCls === 'stock';
  h += suspectCardHtml(scopeCls);   // 7.62 / 7.201: stock-only check so Mutual funds / FDs / Bonds never show equity warnings
  // 7.67: he asked to tick each ISIN change himself, so this opens the tick list; nothing is written here
  const missIsin = showIsinTools && typeof isinMissing === 'function' ? isinMissing().length : 0;
  const isinCheck = showIsinTools ? (missIsin + (typeof suspectHoldings === 'function' ? suspectHoldings(scopeCls).length : 0)) : 0;
  if (isinCheck && !comb && !pfOn) h += `<div class="row wrap gap" style="margin:8px 0"><button type="button" class="btn sm ghost" data-fillisin="1">🆔 Fix ISINs${(missIsin ? ` (${missIsin} missing)` : '')}</button><span class="small muted">the Screener reads a company by ISIN · you tick each row</span></div>`;
  // 7.191: the accounts view carries its own total card, so the strip, the donut and the split line stay out of it
  if (pfOn) { }
  else if (comb) h += renderCombined(t);
  else h += `<div class="sum-strip"><div><span class="muted">Value</span><b>${C.fmtShort(val)}</b>${((holdFilter.cls !== 'dead' && (split.nonTradingCount || deadTotal(deadRows) > 0)) ? '<small>trading only</small>' : '')}</div><div><span class="muted">Invested</span><b>${C.fmtShort(inv)}</b></div><div><span class="muted">P&amp;L</span><b class="${cls(pnl)}">${sgn(pnl, C.fmtShort)}</b></div><div><span class="muted">${dayWord()}</span><b class="${cls(day)}">${sgn(day, C.fmtShort)}</b></div></div>`;
  // 7.177: the holdings with no price anywhere, named where the total is, with their count and the value they carry,
  // and the grand total under it so his own figure never moves by a rupee - only the split does.
  if (!comb && !pfOn) h += tradeSplitHtml(split, deadVal, holdFilter.cls === 'dead');
  if (!comb && !pfOn && rows.length > 1 && holdFilter.cls !== 'dead') h += weightDonutHtml(rows, val + split.nonTrading + (+deadVal || 0), deadVal);   // 6.98: the weight donut · 7.181: the same total the list prints
  if (pfOn) h += (window.PortfoliosView ? PortfoliosView.html(rows) : '');
  else if (comb) { }
  else if (!rows.length) h += `<div class="card empty"><div class="em">📭</div>${(S.holdings.length ? 'No holdings match these filters.' : 'No holdings yet. Tap + to add one, or use Import.')}</div>`;
  else if (foldersOn || S.settings.sort === 'member') h += foldTreeHtml(rows);
  else {
    if (isWide()) {
      h += `<div class="card wide">${tableHtml('hold', holdCols(), rows, { sort: 'value', rowAttr: r => { return ` data-id="${esc(r.id)}"`; } })}</div>`;
      h += '<p class="hint">Click a column to sort. Short positions add only their unrealised P&amp;L to net worth; the amount shown is market exposure.</p>';
    } else {
      let lastGroup = null;
      let lh = '';
      const shownRows = rows.slice(0, holdLimit);
      shownRows.forEach(r => {
        if (S.settings.sort === 'member' && r.member !== lastGroup) { lastGroup = r.member; lh += `<div class="section-title" style="margin:12px 0 0">${esc(r.member)}</div>`; }
        if (S.settings.sort === 'broker' && brokerKeyOf(r) !== lastGroup) { lastGroup = brokerKeyOf(r); lh += `<div class="section-title" style="margin:12px 0 0">${esc(lastGroup.replace(/^~/, ''))}</div>`; }
        if (S.settings.sort === 'type' && r.cls !== lastGroup) { lastGroup = r.cls; lh += `<div class="section-title" style="margin:12px 0 0">${esc(C.CLASS_LABEL[r.cls] || r.cls)}</div>`; }
        lh += rowHtml(r);
      });
      h += `<div class="card" style="padding:4px 14px">${cboxHtml(`hold-${(lock || 'all')}`, lh, shownRows.length)}</div>`; // 4.01: compact box
      if (rows.length > holdLimit) h += '<button class="btn block ghost" id="moreRows">Show more (' + (rows.length - holdLimit) + ' more)</button>';
      h += '<p class="hint">Short positions add only their unrealised P&amp;L to net worth; the amount shown is market exposure.</p>';
    }
  }
  if (!comb && holdFilter.cls !== 'dead') h += deadSectionHtml(deadRows);
  if (!comb) h += soldSectionHtml(lock);
  el.innerHTML = h;
  bindShortCard(el);
  $$('[data-fillisin]', el).forEach(b => { b.onclick = e => { e.preventDefault(); e.stopPropagation(); if (typeof openIsinFix === 'function') openIsinFix(); else if (typeof fillIsinsFlow === 'function') fillIsinsFlow({}); }; });
  $$('[data-isinfix]', el).forEach(b => { b.onclick = e => { e.preventDefault(); e.stopPropagation(); if (typeof openIsinFix === 'function') openIsinFix(); }; });
  bindTables(el, () => { again(); });
  bindCommon(el);
  if (pfOn && window.PortfoliosView) PortfoliosView.bind(el, again);   // 7.188: opening an account and the hide-values eye
  if (typeof bindDialEntries === 'function') bindDialEntries(el);
  bindFoldTree(el);
  const dh = $('#deadHead', el);if (dh) dh.onclick = () => { S.settings.deadOpen = S.settings.deadOpen === 0 ? 1 : 0; save(); again(); };
  const mb = $('#moreRows', el);if (mb) mb.onclick = () => { holdLimit += 150; again(); };
  $$('[data-hid]', el).forEach(n => { n.onclick = () => { openStockSheet(n.getAttribute('data-hid')); }; });
  $$('[data-hv]', el).forEach(b => { b.onclick = () => { S.settings.holdView = b.getAttribute('data-hv'); save(); again(); }; });
  const q = $('#hq', el);
  q.oninput = () => { holdFilter.q = q.value; const pos = q.selectionStart; again(); const nq = $('#hq', el); nq.focus(); try { nq.setSelectionRange(pos, pos); } catch (e) { } };
  $$('[data-cls]', el).forEach(b => { b.onclick = () => { holdFilter.cls = b.getAttribute('data-cls'); holdFilter.position = ''; again(); }; });
  $$('[data-cap]', el).forEach(b => { b.onclick = () => { holdFilter.cap = b.getAttribute('data-cap'); again(); }; });
  $$('[data-mfplat]', el).forEach(b => { b.onclick = () => { holdFilter.plat = b.getAttribute('data-mfplat'); again(); }; });
  $$('[data-pnl]', el).forEach(b => { b.onclick = () => { const v = b.getAttribute('data-pnl'); holdFilter.pnl = holdFilter.pnl === v ? '' : v; again(); }; });
  $$('[data-pos]', el).forEach(b => { b.onclick = () => { holdFilter.position = holdFilter.position ? '' : 'short'; if (holdFilter.position && !lock) holdFilter.cls = 'all'; again(); }; });
  const ab = $('#auditBtn', el); if (ab) ab.onclick = () => { openAuditData(); };
  $('#sortBtn', el).onclick = () => {
    picker('Sort holdings by', SORTS.map(s => {
      const on = S.settings.sort === s[0];
      return { label: s[1] + (on ? (S.settings.sortDir === 'asc' ? '  ↑ (tap to flip)' : '  ↓ (tap to flip)') : ''), on: on, value: s[0] };
    }), v => {
      if (S.settings.sort === v) S.settings.sortDir = S.settings.sortDir === 'asc' ? 'desc' : 'asc';
      else { S.settings.sort = v; S.settings.sortDir = (v === 'name' || v === 'member' || v === 'type') ? 'asc' : 'desc'; }
      save(); again();
    });
  };
  if (opts.after) opts.after();
}

// 2.19.5: holdings table columns (desktop list and each folder in the Folders view)
function holdCols() {
  return [
    { k: 'name', label: 'Holding', v: r => { return r.name.toLowerCase(); }, td: r => { return `<td class="nm"><b>${esc(r.type === 'stock' ? C.stockLabel(r.h) : r.name)}</b>${(r.type === 'stock' && r.h.position === 'short' ? ' <span class="badge short">SHORT</span>' : '')}${(r.type === 'stock' ? priceTag(r.m.priceSource) : '')}<small>${esc(r.type === 'stock' ? r.name : (C.CLASS_LABEL[r.cls] || ''))}</small></td>`; } },
    { k: 'cap', label: 'Cap', v: r => { return r.type === 'stock' ? C.CAP_ORDER.indexOf(capOfH(r.h)) : 99; }, td: r => { return `<td>${(r.type === 'stock' ? capBadge(r.h) : '<span class="muted">—</span>')}</td>`; } },
    { k: 'member', label: 'Folder', v: r => { return r.member; }, td: r => { const src = r.type === 'mf' ? (mfPlatformOf(r.h) ? `via ${mfPlatformOf(r.h)}` : '') : (r.h.source && r.h.source !== 'Manual' ? r.h.source : ''); return `<td class="pf">${memberDot(r.memberId)}${esc(r.member)}${(src ? `<small>${esc(src)}</small>` : '')}</td>`; } },
    { k: 'qty', label: 'Qty', num: 1, v: r => { return +(r.h.qty || r.h.units) || 0; }, td: r => { return `<td class="num">${C.fmtNum(r.h.qty || r.h.units, 3)}</td>`; } },
    // 7.41: a holding with no saved average price still has one: invested / units. This column used to
    // print a dash while the detail sheet showed the same number worked out (112.1987 for JM Flexi Cap).
    { k: 'avg', label: 'Avg cost', num: 1, v: r => { return +r.h.avgPrice || avgOfRow(r); }, td: r => { const a = +r.h.avgPrice || avgOfRow(r); return `<td class="num">${(isFinite(a) ? C.fmtNum(a, r.type === 'mf' ? 4 : 2) : '—')}</td>`; } },
    { k: 'ltp', label: 'LTP', num: 1, v: r => { return r.m.price; }, td: r => { const ys = r.type === 'stock' ? C.yahooSymbol(r.h.symbol, r.h.exchange) : ''; const st = r.type === 'stock' ? priceStamp(CACHE.quotes[ys], ys) : null; return `<td class="num">${(r.m.hasPrice ? C.fmtNum(r.m.price) : '—')}${(st && st.text ? `<small class="px-stamp${(st.ok ? '' : (st.old ? ' old' : ' bad'))}${(st.slow ? ' slow' : '')}"${(st.why ? ` title="${esc(st.why)}"` : '')}>${esc(st.text)}</small>` : '')}${priceWarnHtml(r.h, CACHE.quotes[ys])}</td>`; } },
    { k: 'dayPct', label: 'Today', num: 1, v: r => { return r.m.hasPrice && r.m.dayKnown !== false ? r.dayChangePct : NaN; }, td: r => { return dayPctCell(r.m.hasPrice && r.m.dayKnown !== false ? r.dayChangePct : NaN, rowUnitMove(r), r.type === 'mf'); } },
    { k: 'day', label: 'Day P&amp;L', num: 1, v: r => { return r.dayChange; }, td: r => { return `<td class="num ${cls(r.dayChange)}">${moneyS(r.dayChange)}</td>`; } },
    { k: 'invested', label: 'Invested', num: 1, v: r => { return r.invested; }, td: r => { return `<td class="num">${money(r.type === 'stock' ? r.m.exposure : r.invested)}</td>`; } },
    { k: 'value', label: 'Value', num: 1, v: r => { return r.value; }, td: r => { return `<td class="num"><b>${money(r.type === 'stock' && r.h.position === 'short' ? r.m.marketValue : r.value)}</b></td>`; } },
    { k: 'pnl', label: 'P&amp;L', num: 1, v: r => { return r.pnl; }, td: r => { return `<td class="num ${cls(r.pnl)}">${moneyS(r.pnl)}</td>`; } },
    { k: 'realized', label: 'Realised P&amp;L', num: 1, v: r => { return hasImportedPnl(r.h, 'realizedPnl') ? +r.h.realizedPnl : NaN; }, td: r => { return `<td class="num ${(hasImportedPnl(r.h, 'realizedPnl') ? cls(+r.h.realizedPnl) : '')}">${(hasImportedPnl(r.h, 'realizedPnl') ? moneyS(+r.h.realizedPnl) : '—')}</td>`; } },
    { k: 'pnlPct', label: 'P&amp;L %', num: 1, v: r => { return r.pnlPct; }, td: r => { return fmtPctCell(r.pnlPct, 60); } }
  ];
}
// 2.19.5: Folders view (and sort by Folder): main name › sub-folder groups, collapsed by default, each with totals.
// Open groups are remembered in S.settings.foldOpen (js/foldtree.js); toggling only flips the DOM (no re-render).
function foldInfo(mid) {
  const m = member(mid);
  const p = m ? person(m.personId) : null;
  return { personId: p ? p.id : '', personName: p ? p.name : '', folderName: m ? folderLabel(m, p) : 'No folder' };
}
function foldTotsHtml(t) {
  return `<span class="fold-tot"><b data-amt>${C.fmtShort(t.value)}</b><small class="${cls(t.pnl)}" data-amt>${sgn(t.pnl, C.fmtShort)} (${C.fmtPct(t.pnlPct)})</small><small class="${cls(t.day)}" data-amt>${sgn(t.day, C.fmtShort)} ${dayWord(true)}</small></span>`;
}
function foldTreeHtml(rows) {
  const tree = FoldTree.build(rows, foldInfo);
  const map = S.settings.foldOpen || {};
  const all = FoldTree.keys(tree);
  const wide = isWide();
  const allOn = FoldTree.allOpen(map, all);
  const nF = tree.reduce((n, p) => { return n + p.folders.length; }, 0);
  let x = `<div class="fold-bar"><span class="muted small">${tree.length}${(tree.length === 1 ? ' name' : ' names')} · ${nF}${(nF === 1 ? ' folder' : ' folders')} · ${rows.length} holdings</span><button type="button" class="btn ghost sm" id="foldAll" data-open="${(allOn ? '1' : '0')}">${(allOn ? '⊟ Collapse all' : '⊞ Expand all')}</button></div>`;
  x += '<div class="fold-tree">';
  tree.forEach((p, pi) => {
    const po = FoldTree.isOpen(map, p.key);
    const pp = p.id !== '__none' ? person(p.id) : null;
    x += `<section class="card fold fold-p${(po ? ' open' : '')}"><button type="button" class="fold-h" data-fold="${esc(p.key)}" aria-expanded="${po}" aria-controls="fd_p${pi}"><span class="fold-chev" aria-hidden="true">›</span><i class="dot" style="background:${esc((pp && pp.color) || '#999')}"></i><span class="fold-nm"><b>${esc(p.name)}</b><small>${p.folders.length}${(p.folders.length === 1 ? ' folder' : ' folders')} · ${p.tot.n}${(p.tot.n === 1 ? ' holding' : ' holdings')}</small></span>${foldTotsHtml(p.tot)}</button>`;
    x += `<div class="fold-b" id="fd_p${pi}"${(po ? '' : ' hidden')}>`;
    p.folders.forEach((f, fi) => {
      const fo = FoldTree.isOpen(map, f.key);
      const m = member(f.id);
      x += `<div class="fold fold-f${(fo ? ' open' : '')}"><button type="button" class="fold-h" data-fold="${esc(f.key)}" aria-expanded="${fo}" aria-controls="fd_f${pi}_${fi}"><span class="fold-chev" aria-hidden="true">›</span><i class="dot" style="background:${esc((m && m.color) || '#999')}"></i><span class="fold-nm"><b>${esc(f.name)}</b><small>${(m && (m.broker || kindLabel(m.kind)) && (m.broker || kindLabel(m.kind)) !== f.name ? esc(m.broker || kindLabel(m.kind)) + ' · ' : '')}${f.tot.n}${(f.tot.n === 1 ? ' holding' : ' holdings')}</small></span>${foldTotsHtml(f.tot)}</button>`;
      x += `<div class="fold-b fold-rows" id="fd_f${pi}_${fi}"${(fo ? '' : ' hidden')}>`;
      if (wide) x += tableHtml('hold', holdCols(), f.rows, { sort: 'value', rowAttr: r => { return ` data-id="${esc(r.id)}"`; } }).replace(/^<div class="tbl-sort">[\s\S]*?<\/div>/, '');
      else x += cboxHtml(`f-${f.key}`, f.rows.map(r => { return rowHtml(r); }).join(''), f.rows.length); // 4.01: compact box
      x += '</div></div>';
    });
    x += '</div></section>';
  });
  x += `</div><p class="hint">Tap a name or folder (›) to open or close it, or use Expand all / Collapse all. Each one stays the way you left it.${(wide ? ' Click a column title to sort inside the folders.' : '')}</p>`;
  return x;
}
function bindFoldTree(el) {
  if (!$('.fold-tree', el)) return;
  const keysNow = () => { return $$('[data-fold]', el).map(n => { return n.getAttribute('data-fold'); }); };
  const setBtn = () => {
    const b = $('#foldAll', el); if (!b) return;
    const on = FoldTree.allOpen(S.settings.foldOpen, keysNow());
    b.setAttribute('data-open', on ? '1' : '0'); b.textContent = on ? '⊟ Collapse all' : '⊞ Expand all';
  };
  const apply = (n, open) => {
    n.setAttribute('aria-expanded', open ? 'true' : 'false');
    const body = document.getElementById(n.getAttribute('aria-controls'));
    if (n.parentNode) n.parentNode.classList.toggle('open', open);
    if (body) { if (open) body.removeAttribute('hidden'); else body.setAttribute('hidden', ''); }
  };
  $$('[data-fold]', el).forEach(n => {
    n.onclick = () => {
      const k = n.getAttribute('data-fold');
      const open = !FoldTree.isOpen(S.settings.foldOpen, k);
      S.settings.foldOpen = FoldTree.setOpen(S.settings.foldOpen, k, open);save();
      apply(n, open);setBtn();
    };
  });
  const all = $('#foldAll', el);
  if (all) all.onclick = () => {
    const open = all.getAttribute('data-open') !== '1';
    S.settings.foldOpen = FoldTree.setAll(S.settings.foldOpen, keysNow(), open); save();
    $$('[data-fold]', el).forEach(n => { apply(n, open); }); setBtn();
  };
}

// ---------------- combined holdings: one stock / fund across every person and folder ----------------
var holdView = 'list'; // 'list' | 'folders' | 'combined' | 'portfolios'
var gsTab = 'holders';  // last tab used in the stock sheet
function nameKey(n) {
  return String(n || '').toLowerCase().replace(/\((nse|bse)\)/g, ' ').replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(the|ltd|limited|pvt|private|co|company|corp|corporation|inc|eq|nse|bse)\b/g, ' ').replace(/\s+/g, ' ').trim();
}
// Union-find over all stock / MF holdings. Stocks link by ISIN, exchange-free symbol, BSE scrip code
// (a 6-digit symbol, the cached BSE search, or the code on the live quote) and normalised company name,
// so NSE RELIANCE and BSE 500325 land in one group. Funds link by scheme code, then ISIN, then name.
function groupIndex() {
  const parent = {};
  const keyOf = {};
  const bse = CACHE.bse || {};
  function add(x) { if (!(x in parent)) parent[x] = x; }
  function find(x) { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }
  function link(a, b) {
    add(a);add(b);
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  }
  S.holdings.forEach(h => {
    const node = `h:${h.id}`; add(node);
    if (h.type === 'stock') {
      const sym = C.cleanSymbol(h.symbol || '');
      const q = CACHE.quotes[C.yahooSymbol(h.symbol, h.exchange)] || {};
      if (h.isin) link(node, `SI:${String(h.isin).toUpperCase()}`);
      if (/^\d{6}$/.test(sym)) link(node, `SB:${sym}`);
      else if (sym) { link(node, `SY:${sym}`); if (bse[sym]) link(node, `SB:${bse[sym]}`); }
      if (q.exCode) link(node, `SB:${q.exCode}`);
      const nk = nameKey(h.name);if (nk.length >= 3) link(node, `SN:${nk}`);
    } else if (h.type === 'mf') {
      if (h.schemeCode) link(node, `M:${h.schemeCode}`);
      if (h.msId) link(node, `MS:${h.msId}`);
      if (h.isin) link(node, `MI:${String(h.isin).toUpperCase()}`);
      if (!h.schemeCode && !h.isin && nameKey(h.name)) link(node, `MN:${nameKey(h.name)}`);
    }
  });
  S.holdings.forEach(h => { if (h.type === 'stock' || h.type === 'mf') keyOf[h.id] = find(`h:${h.id}`); });
  return keyOf;
}
function buildGroups(rows, keyOf) {
  const by = {};
  const list = [];
  rows.forEach(r => {
    if (r.type !== 'stock' && r.type !== 'mf') return;
    const k = keyOf[r.id];if (!k) return;
    let g = by[k];
    if (!g) { g = by[k] = { key: k, type: r.type, rows: [], longQty: 0, shortQty: 0, longCost: 0, shortCost: 0, shortMv: 0, exposure: 0, invested: 0, value: 0, mv: 0, pnl: 0, day: 0, persons: [], folders: [] }; list.push(g); }
    g.rows.push(r);
    const p = personOf(r.memberId);
    const pid = p ? p.id : '_none';
    if (g.persons.indexOf(pid) < 0) g.persons.push(pid);
    if (g.folders.indexOf(r.memberId) < 0) g.folders.push(r.memberId);
    if (r.type === 'stock') {
      const q = +r.h.qty || 0;
      if (r.h.position === 'short') { g.shortQty += q; g.shortCost += r.m.exposure; g.shortMv += r.m.marketValue; }
      else { g.longQty += q; g.longCost += r.m.exposure; g.mv += r.m.marketValue; }
      g.exposure += r.m.exposure;
    } else { g.longQty += +r.h.units || 0; g.longCost += r.invested; g.exposure += r.invested; g.mv += r.value; }
    g.invested += r.invested;g.value += r.value;g.pnl += r.pnl;g.day += r.dayChange;
  });
  list.forEach(g => {
    const pick = f => { return g.rows.filter(f)[0]; };
    const rep = g.type === 'stock'
      ? (pick(r => { return r.m.priceSource === 'live' && (r.h.exchange || 'NSE') === 'NSE' && !/^\d{6}$/.test(C.cleanSymbol(r.h.symbol)); }) || pick(r => { return r.m.priceSource === 'live'; }) || pick(r => { return r.m.hasPrice; }) || g.rows[0])
      : (pick(r => { return r.m.hasPrice; }) || g.rows[0]);
    const named = g.type === 'stock' ? (pick(r => { return !/^\d{6}$/.test(C.cleanSymbol(r.h.symbol)) && (r.h.exchange || 'NSE') === 'NSE'; }) || pick(r => { return !/^\d{6}$/.test(C.cleanSymbol(r.h.symbol)); }) || rep) : rep;
    g.rep = rep; g.repId = rep.id;
    g.symbol = g.type === 'stock' ? named.h.symbol : '';
    g.label = g.type === 'stock' ? (g.rows.map(r => { return C.stockLabel(r.h); }).filter(l => { return !C.isCodeLike(l); })[0] || C.stockLabel(named.h)) : '';
    g.name = (named.h.name && !C.isCodeLike(named.h.name) && !/\((bse|nse)\)/i.test(named.h.name)) ? named.h.name : (g.rows.map(r => { return r.type === 'stock' ? C.stockName(r.h) : r.h.name; }).filter(n => { return n && !C.isCodeLike(n) && !/\((bse|nse)\)/i.test(n); }).sort((a, b) => { return b.length - a.length; })[0] || named.name);
    g.ys = g.type === 'stock' ? C.yahooSymbol(rep.h.symbol, rep.h.exchange) : '';
    g.quote = g.type === 'stock' ? CACHE.quotes[g.ys] : CACHE.navs[rep.h.schemeCode];
    g.price = rep.m.price; g.hasPrice = rep.m.hasPrice; g.priceSource = rep.m.priceSource;
    g.dayPct = rep.m.hasPrice && rep.m.dayKnown !== false ? (g.type === 'stock' && rep.h.position === 'short' ? -rep.dayChangePct : rep.dayChangePct) : NaN;
    g.chg = rowUnitMove(rep); // 3.14: today's ₹ move per share / unit
    g.avg = g.longQty ? g.longCost / g.longQty : NaN;
    g.shortAvg = g.shortQty ? g.shortCost / g.shortQty : NaN;
    g.pnlPct = g.exposure ? g.pnl / g.exposure * 100 : 0;
    const ex = {}; g.rows.forEach(r => { if (r.type === 'stock') ex[(r.h.exchange || (/^\d{6}$/.test(C.cleanSymbol(r.h.symbol)) ? 'BSE' : 'NSE'))] = 1; });
    g.exchanges = Object.keys(ex).sort().reverse();
    g.isin = (g.rows.filter(r => { return r.h.isin; })[0] || { h: {} }).h.isin || '';
    g.searchText = (g.symbol + ' ' + (g.label || '') + ' ' + g.name + ' ' + (g.isin || '') + ' ' + g.rows.map(r => { return r.h.symbol || ''; }).join(' ')).toLowerCase();
  });
  return list;
}
function personDots(g) {
  return g.persons.map(pid => { const p = person(pid); return `<i class="dot" title="${esc(p ? p.name : 'Unassigned')}" style="background:${esc((p && p.color) || '#999')}"></i>`; }).join('');
}
function holdersText(g) { return g.persons.length + (g.persons.length === 1 ? ' person' : ' people') + ' · ' + g.folders.length + (g.folders.length === 1 ? ' folder' : ' folders'); }
function qtyUnit(g) { return g.type === 'mf' ? 'units' : 'sh'; }
function groupQtyHtml(g) {
  let x = C.fmtNum(g.longQty, g.type === 'mf' ? 3 : 4);
  if (g.shortQty) x = (g.longQty ? x + ' ' : '') + '<span class="badge short">SHORT ' + C.fmtNum(g.shortQty, 4) + '</span>';
  return x;
}
function sortGroups(list) {
  const key = S.settings.sort;
  const d = S.settings.sortDir === 'asc' ? 1 : -1;
  const get = { name: g => { return (g.label || g.symbol || g.name).toLowerCase(); }, value: g => { return g.value; }, invested: g => { return g.invested; }, pnl: g => { return g.pnl; }, pnlPct: g => { return g.pnlPct; }, day: g => { return g.day; }, dayPct: g => { return isFinite(g.dayPct) ? g.dayPct : -1e9; }, member: g => { return g.persons.length * 1000 + g.folders.length; }, type: g => { return g.type + '\u0000' + (g.symbol || g.name).toLowerCase(); } }[key] || (g => { return g.value; });
  return list.slice().sort((a, b) => {
    const x = get(a);
    const y = get(b);
    return x < y ? -d : (x > y ? d : 0);
  });
}
function renderCombined(t) {
  const keyOf = groupIndex();
  const capF = holdFilter.cap && holdFilter.cap !== 'all' && holdFilter.cls === 'stock' ? holdFilter.cap : '';
  const rows = t.rows.filter(r => { return (r.type === 'stock' || r.type === 'mf') && (holdFilter.cls === 'all' || holdFilter.cls === r.type) && (!capF || capOfH(r.h) === capF); });
  let groups = buildGroups(rows, keyOf);
  const q = (holdFilter.q || '').toLowerCase();
  groups = groups.filter(g => {
    if (q && g.searchText.indexOf(q) < 0) return false;
    if (holdFilter.pnl === 'gain' && g.pnl < 0) return false;
    if (holdFilter.pnl === 'loss' && g.pnl >= 0) return false;
    if (holdFilter.position === 'short' && !g.shortQty) return false;
    return true;
  });
  groups = sortGroups(groups);
  let inv = 0;
  let val = 0;
  let pnl = 0;
  let day = 0;
  groups.forEach(g => { inv += g.invested; val += g.value; pnl += g.pnl; day += g.day; });
  const nS = groups.filter(g => { return g.type === 'stock'; }).length;
  const nM = groups.length - nS;
  const multi = groups.filter(g => { return g.folders.length > 1; }).length;
  let h = `<div class="sum-strip"><div><span class="muted">Value</span><b>${C.fmtShort(val)}</b></div><div><span class="muted">Invested</span><b>${C.fmtShort(inv)}</b></div><div><span class="muted">P&amp;L</span><b class="${cls(pnl)}">${sgn(pnl, C.fmtShort)}</b></div><div><span class="muted">${dayWord()}</span><b class="${cls(day)}">${sgn(day, C.fmtShort)}</b></div></div>`;
  h += `<p class="hint comb-note">${nS} stock${(nS === 1 ? '' : 's')}${(nM ? ` · ${nM} fund${(nM === 1 ? '' : 's')}` : '')} combined across ${esc(scopeName() === 'Whole family' ? 'the whole family' : scopeName())}${(multi ? ` · ${multi} held in more than one folder` : '')}. Tap one to see who holds how much.${(holdFilter.cls !== 'all' && holdFilter.cls !== 'stock' && holdFilter.cls !== 'mf' ? '' : '')}</p>`;
  if (!groups.length) return h + '<div class="card empty"><div class="em">📭</div>' + (holdFilter.cls === 'fd' || holdFilter.cls === 'others' ? 'The combined view covers stocks and mutual funds. Switch to List for FDs and other assets.' : 'No stocks or funds match these filters.') + '</div>';
  if (isWide()) {
    h += `<div class="card wide">${tableHtml('comb', [
  { k: 'name', label: 'Stock / fund', v: g => { return (g.label || g.symbol || g.name).toLowerCase(); }, td: g => { return `<td class="nm"><b>${esc(g.type === 'stock' ? (g.label || g.symbol) : g.name)}</b>${(g.shortQty ? ' <span class="badge short">SHORT</span>' : '')}${(g.type === 'stock' ? priceTag(g.priceSource) : '')}<small>${esc(g.type === 'stock' ? g.name : `Mutual fund · ${(g.rep.h.schemeCode || '')}`)}</small></td>`; } },
  { k: 'holders', label: 'Held by', v: g => { return g.persons.length * 1000 + g.folders.length; }, td: g => { return `<td class="pf"><span class="pdots">${personDots(g)}</span>${g.persons.length}${(g.persons.length === 1 ? ' person' : ' people')}<small>${g.folders.length}${(g.folders.length === 1 ? ' folder' : ' folders')}</small></td>`; } },
  { k: 'qty', label: 'Qty', num: 1, v: g => { return g.longQty - g.shortQty; }, td: g => { return `<td class="num"><b>${groupQtyHtml(g)}</b></td>`; } },
  { k: 'avg', label: 'Avg cost', num: 1, v: g => { return g.avg; }, td: g => { return `<td class="num">${(isFinite(g.avg) ? C.fmtNum(g.avg, g.type === 'mf' ? 4 : 2) : (isFinite(g.shortAvg) ? C.fmtNum(g.shortAvg) + '<small>sell</small>' : '—'))}</td>`; } },
  { k: 'ltp', label: 'LTP', num: 1, v: g => { return g.price; }, td: g => { return `<td class="num">${(g.hasPrice ? C.fmtNum(g.price, g.type === 'mf' ? 4 : 2) : '—')}${(g.type === 'stock' ? `<small>${srcTag(g.quote)}</small>` : '<small>NAV</small>')}</td>`; } },
  { k: 'dayPct', label: 'Today', num: 1, v: g => { return g.dayPct; }, td: g => { return dayPctCell(g.dayPct, g.chg, g.type === 'mf'); } },
  { k: 'invested', label: 'Invested', num: 1, v: g => { return g.exposure; }, td: g => { return `<td class="num">${money(g.exposure)}</td>`; } },
  { k: 'value', label: 'Value', num: 1, v: g => { return g.value; }, td: g => { return `<td class="num"><b>${money(g.value)}</b></td>`; } },
  { k: 'pnl', label: 'P&amp;L', num: 1, v: g => { return g.pnl; }, td: g => { return `<td class="num ${cls(g.pnl)}">${moneyS(g.pnl)}</td>`; } },
  { k: 'pnlPct', label: 'P&amp;L %', num: 1, v: g => { return g.pnlPct; }, td: g => { return fmtPctCell(g.pnlPct, 60); } }
], groups, { sort: 'value', rowAttr: g => { return ` data-hid="${esc(g.repId)}"`; } })}</div>`;
  } else {
    h += `<div class="card" style="padding:4px 14px">${groups.map(g => {
  const sub2 = (g.longQty || !g.shortQty ? C.fmtNum(g.longQty, g.type === 'mf' ? 3 : 4) + ' ' + qtyUnit(g) : '') + (g.shortQty ? ` <span class="badge short">SHORT ${C.fmtNum(g.shortQty, 4)}</span>` : '') + (isFinite(g.avg) ? ` · avg ${C.fmtINR(g.avg, g.type === 'mf' ? 2 : 2)}` : '') + (g.hasPrice ? ` · ${(g.type === 'mf' ? `NAV ${C.fmtNum(g.price, 2)}` : C.fmtINR(g.price) + ' ' + srcTag(g.quote))}` : '');
  const bad = (S.holdings || []).find(x => x.type === 'stock' && g.type === 'stock' && x.symbol === g.symbol && suspectReason(x));
      return isinFlag(`<div class="list-item cg" data-hid="${esc(g.repId)}"><div class="avatar" style="background:${(CLASS_COLOR[g.type] || '#999')}22;font-size:18px">${(CLASS_ICON[g.type] || '💼')}</div><div class="grow"><div class="li-title">${esc(g.type === 'stock' ? (g.label || g.symbol) : g.name)}${(g.type === 'stock' ? priceTag(g.priceSource) : '')}</div>${(g.type === 'stock' ? `<div class="li-sub">${esc(g.name)}</div>` : '')}<div class="li-sub">${sub2}</div><div class="li-sub cg-holders"><span class="pdots">${personDots(g)}</span>${holdersText(g)}${(isFinite(g.dayPct) ? ` · ${(isFinite(g.chg) ? unitMoveHtml(g.chg, g.type === 'mf') + ' · ' : '')}<span class="${cls(g.dayPct)}">${C.fmtPct(g.dayPct)} today</span>` : '')}</div></div><div class="li-right"><b>${C.fmtINR(g.value, 0)}</b><span class="${cls(g.pnl)}">${sgn(g.pnl, v => { return C.fmtINR(v, 0); })} (${C.fmtPct(g.pnlPct)})</span></div></div>`, bad);
    }).join('')}</div>`;
  }
  h += '<p class="hint">The same company is merged across NSE and BSE (by ISIN, BSE scrip code or name) and across every folder; funds by scheme code. Average cost is quantity-weighted.</p>';
  return h;
}
function bindFdActs(el) {
  $$('[data-fdact]', el).forEach(b => {
    b.onclick = e => {
      e.stopPropagation();e.preventDefault();
      const a = b.getAttribute('data-fdact');
      const id = b.getAttribute('data-fid');
      if (a === 'closed' || a === 'withdrawn' || a === 'credit') openFdCredit(id); // 6.75: the amount received is what makes it realised
      else if (a === 'renewed' || a === 'autorenewed') { setFdStatus(id, 'renewed'); openRenewedFd(id); }
      else if (a === 'renewadd') openRenewedFd(id);
      else if (a === 'reopen') setFdStatus(id, '');
      else if (a === 'goto') openHolding(id);
      else if (a === 'viewren') viewRenewalCopy(id);
      else if (a === 'attachren') attachRenewalCopy(id);
      else if (a === 'early') openFdEarly(id); // 4.01
    };
  });
}
// ======================= 2.14.6: Sovereign Gold Bonds (SGBs) and bonds =======================
// Own classes (C.viewClass 'sgb' / 'bond'), own screens (tabs 'sgbs' / 'bonds'), own forms. A screen / tile shows
// automatically when the portfolio holds one; otherwise only after ticking Settings > Show SGBs / Show Bonds.
// "Add SGB" / "Add bond" are always in the + menus. Matured ones stay in net worth until marked Redeemed.
var DEBT = { sgb: { tab: 'sgbs', icon: '🪙', one: 'SGB', many: 'SGBs', long: 'Sovereign Gold Bonds', set: 'showSgb' }, bond: { tab: 'bonds', icon: '📜', one: 'bond', many: 'Bonds', long: 'Bonds', set: 'showBond' } };
var debtShowRedeemed = { sgb: false, bond: false };
function debtHeld(kind) { return C.hasDebt(S, kind); }
function debtShown(kind) { return !!S && !!S.settings && (debtHeld(kind) || !!S.settings[DEBT[kind].set]); }
function debtTabShown(t) { return t === 'sgbs' ? debtShown('sgb') : (t === 'bonds' ? debtShown('bond') : true); }
// drawer menu entries; the rail is rebuilt when they change
function syncDebtNav() {
  let ch = false;
  $$('#tabbar [data-tab="sgbs"], #tabbar [data-tab="bonds"]').forEach(b => { const hid = !debtTabShown(b.getAttribute('data-tab')); if (b.hidden !== hid) { b.hidden = hid; ch = true; } });
  // 4.21: simple menu - tabs outside the short list are hidden from the drawer / sidebar too,
  // and the ones that stay get short, plain-word labels (originals restored on the full menu)
  const simple = window.menuMode && menuMode() === 'simple';
  const keep = {}; const lbl = {};
  if (window.MENU_SIMPLE) MENU_SIMPLE.forEach(r => { keep[r[0]] = 1; lbl[r[0]] = r[1]; });
  $$('#tabbar [data-tab]').forEach(b => {
    const t = b.getAttribute('data-tab');
    if (t !== 'sgbs' && t !== 'bonds') { // debt rule above wins
      // 4.23: nothing is hidden any more; the other screens are sub items (see menuSubsApply)
      if (b.hidden !== !debtTabShown(t)) { b.hidden = !debtTabShown(t); ch = true; }
    }
    const sp = $('span', b);
    if (sp) {
      if (!b.getAttribute('data-orig-label')) b.setAttribute('data-orig-label', sp.textContent);
      const sub = simple && window.MENU_SUBS && menuSubParent(t) ? MENU_SUBS[menuSubParent(t)].filter(c => { return c[0] === t; })[0] : null;
      const want = simple && lbl[t] ? lbl[t] : (sub ? sub[1] : b.getAttribute('data-orig-label'));
      if (sp.textContent !== want) sp.textContent = want;
    }
  });
  if (window.menuSubsApply) menuSubsApply();
  if (ch) { const rail = $('#navRail'); if (rail) { rail.innerHTML = ''; if (!rail.hidden) applyMenuLayout(); } }
}
function debtSymbols() {
  const set = {};
  S.holdings.forEach(h => { if (C.isDebt(h) && h.symbol && !C.debtRedeemed(h)) set[C.yahooSymbol(h.symbol, h.exchange)] = 1; });
  return Object.keys(set);
}
function toastAction(msg, label, fn, ms) {
  const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span> <button type="button" class="toast-undo">${esc(label)}</button>`;
  t.classList.add('show', 'has-btn');
  clearTimeout(t._h); t._h = setTimeout(() => { t.classList.remove('show', 'has-btn'); }, ms || 10000);
  $('.toast-undo', t).onclick = () => { clearTimeout(t._h); t.classList.remove('show', 'has-btn'); fn(); };
}
function debtMovedText(moved) {
  const n = { sgb: 0, bond: 0 }; moved.forEach(x => { n[x.kind]++; });
  return [n.sgb ? n.sgb + ' SGB' + (n.sgb === 1 ? '' : 's') : '', n.bond ? n.bond + ' bond' + (n.bond === 1 ? '' : 's') : ''].filter(Boolean).join(' and ');
}
function undoDebtMoves(ids) {
  let n = 0; S.holdings.forEach(h => { if (ids.indexOf(h.id) >= 0 && C.undoDebt(h)) n++; });
  if (S.settings.debt2146) S.settings.debt2146.undone = (S.settings.debt2146.undone || 0) + n;
  save(); render(true); toast(n ? n + ' moved back' : 'Nothing to move back');
}
// one-time notice for the 2.14.6 move (C.migrate sets pending); shown once the app is unlocked and the cover is gone
function debtMigNotice() {
  const mg = S.settings.debt2146;
  if (!mg || !mg.pending || appLocked || document.querySelector('#splash:not(.out)')) return;
  mg.pending = 0; save();
  const moved = (mg.moved || []).filter(x => { return S.holdings.some(h => { return h.id === x.id && C.isDebt(h); }); });
  if (!moved.length) return;
  setTimeout(() => { toastAction(debtMovedText(moved) + ' found in your holdings: now under SGBs / Bonds (nothing deleted)', 'Undo', () => { undoDebtMoves(moved.map(x => { return x.id; })); }, 12000); }, 600);
}
// after an import: SGB / bond rows that came in as stocks (C.toDebt in draftToHolding)
function debtImportNotice(ids) {
  if (!ids.length) return;
  const moved = S.holdings.filter(h => { return ids.indexOf(h.id) >= 0 && C.isDebt(h); }).map(h => { return { id: h.id, kind: h.subtype }; });
  if (moved.length) setTimeout(() => { toastAction(debtMovedText(moved) + ' imported under SGBs / Bonds', 'Keep as stocks', () => { undoDebtMoves(moved.map(x => { return x.id; })); }); }, 2600);
}
function debtSettingsHtml() {
  return `<div class="card"><h3>SGBs &amp; bonds</h3>${['sgb', 'bond'].map(k => {
    const held = debtHeld(k);
    const D = DEBT[k];
    return `<label class="row check-row"><input type="checkbox" data-dshow="${k}"${(held || S.settings[D.set] ? ' checked' : '')}${(held ? ' disabled' : '')}> <span><b>Show ${D.many}</b><small class="hint" style="display:block">${(held ? `Shown automatically: your portfolio holds ${D.many}.` : `Tick to add the ${D.long} screen and tile${(k === 'sgb' ? ' (Sovereign Gold Bonds: 2.5% interest, 8-year term)' : ' (bonds, NCDs, G-secs, T-bills)')}. “Add ${D.one}” is always in the + menu.`)}</small></span></label>`;
  }).join('')}</div>`;
}
function bindDebtSettings(el) {
  $$('[data-dshow]', el).forEach(c => { c.onchange = () => { const k = c.getAttribute('data-dshow'); S.settings[DEBT[k].set] = c.checked ? 1 : 0; save(); render(true); if (c.checked) toast(DEBT[k].long + ' screen added · Menu › Home tiles'); }; });
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  }
