/* MarketPulse Pro 6.10 · Scans and Market Breadth (loaded on demand)
 * Classic script sharing the globals of js/app/*.js. Needs js/barstore.js, js/signals.js, js/scans.js and js/app/signals.js (its
 * universe, daily-bar loader and header). Both screens read the daily bars the Signals page already keeps in IndexedDB, so opening them
 * costs no extra network when Signals ran today. Everything fails soft: no bars yet shows a note, never an empty or wrong number. */
'use strict';
var SCN = { list: [], res: null, br: null, stamp: '', busy: false, at: 0, ms: 0, open: { price: true }, sel: '', err: '' };
function scnStamp() { const w = sigWant(); let s = 0; w.forEach(y => { const e = CACHE.sig && CACHE.sig[y]; s += e && e.ts ? e.ts % 1e7 : 0; }); return sigUniverse() + ':' + w.length + ':' + s; }
function scnLoad() {
  if (SCN.busy || !window.BarStore || !window.Scans) return;
  const st = scnStamp(); if (st === SCN.stamp) return;
  if (SIG.job && Date.now() - SCN.at < 2500) { setTimeout(() => { if (tab === 'scans' || tab === 'breadth') scnLoad(); }, 2600); return; } // batches land fast: recompute at most every 2.5 s while scanning
  SCN.busy = true;
  BarStore.all().then(store => {
    const t0 = Date.now(), list = [], bars = [];
    sigWant().forEach(y => {
      const rec = store[y]; if (!rec || !rec.b) return;
      const bb = Signals.mergeCandles(Signals.cloneBars(rec.b), (CACHE.candles || {})[y]);
      const f = Scans.features(bb); if (!f) return;
      const q = CACHE.quotes && CACHE.quotes[y];
      list.push({ y: y, sym: y.replace(/\.(NS|BO)$/, ''), name: (q && (q.name || q.shortName)) || '', f: f }); bars.push(bb);
    });
    SCN.list = list; SCN.res = Scans.run(list); SCN.br = Scans.breadth(list, Scans.adLine(bars, 30));
    SCN.stamp = st; SCN.at = Date.now(); SCN.ms = SCN.at - t0; SCN.err = '';
  }).catch(e => { SCN.err = (e && e.message) || 'Could not read the saved charts'; SCN.stamp = st; }).then(() => {
    SCN.busy = false;
    if (tab === 'scans' || tab === 'breadth') render(true);
  });
}
function scnPrice(v) { return (+v).toLocaleString('en-IN', { maximumFractionDigits: 2 }); }
// 6.13: soft green / red row tint, stronger for a bigger day move, capped so text stays readable in every theme
function scnTint(chg) {
  const a = Math.abs(chg); if (a < 0.005) return '';
  return `background:color-mix(in srgb, var(--${chg >= 0 ? 'gain' : 'loss'}) ${Math.min(18, Math.round(2 + a * 1.6))}%, transparent)`;
}
function scnRowHtml(r) {
  return `<tr data-sigsym="${esc(r.y)}" style="${scnTint(r.chg)}"><td><b>${esc(r.sym)}</b>${r.name ? `<br><small class="muted">${esc(r.name)}</small>` : ''}</td><td class="num">${scnPrice(r.price)}</td><td class="num ${r.chg >= 0 ? 'gain' : 'loss'}">${(r.chg >= 0 ? '+' : '') + r.chg.toFixed(2)}%</td><td><small>${esc(r.val)}</small></td></tr>`;
}
function scnListCard(backId, csvId, title, sub, rows) {
  let x = `<div class="card scn-res"><div class="row between wrap gap"><button type="button" class="btn sm ghost" id="${backId}">‹ ${esc(backId === 'scnBack' ? 'All scans' : 'Breadth')}</button><button type="button" class="btn sm" id="${csvId}"${rows.length ? '' : ' disabled'}>${bi('Export CSV', 'CSV सहेजें')}</button></div>`;
  x += `<h3 style="margin:10px 0 2px">${esc(title)}</h3><p class="hint" style="margin:0 0 4px">${esc(sub)}</p>`;
  // 6.17: the meaning line follows Settings > Behaviour > Language: proper Hindi (Devanagari) or English, never Hinglish
  const lg = appLang(), hint = Scans.hint(SCN.sel, lg);
  if (backId === 'scnBack' && hint) x += `<p class="hint scn-hint" lang="${lg}" style="margin:0 0 8px">${esc(hint)}</p>`;
  if (!rows.length) x += '<p class="hint">No stock matches right now.</p>';
  else x += `<div class="tblwrap"><table class="tbl"><thead><tr><th>Stock</th><th class="num">Price</th><th class="num">Day</th><th>Detail</th></tr></thead><tbody>${rows.map(scnRowHtml).join('')}</tbody></table></div>`;
  return x + '</div>';
}
function scnNoData() {
  if (SCN.err) return `<div class="card"><p class="hint warn-t">${esc(SCN.err)}. Tap Rescan to load the charts again.</p></div>`;
  if (SIG.job || SCN.busy) return `<div class="card"><p class="hint">Loading daily charts… results appear as they arrive.</p></div>`;
  return `<div class="card"><p class="hint">No saved charts for this list yet. Tap Rescan (or switch to Major stocks) to load them.</p></div>`;
}
function renderScans(el) {
  let x = sigHead('scans');
  const R = SCN.res;
  if (!R || !SCN.list.length) { x += scnNoData(); el.innerHTML = x; bindSignals(el); ensureSignals(); scnLoad(); return; }
  if (SCN.sel) {
    const sc = Scans.SCANS.filter(s => { return s[0] === SCN.sel; })[0], rows = R[SCN.sel] || [];
    x += scnListCard('scnBack', 'scnCsv', sc[3], `${rows.length} of ${SCN.list.length} stocks${SCN.list[0] ? ' · as of ' + SCN.br.day : ''}`, rows);
    el.innerHTML = x; bindSignals(el);
    const bk = $('#scnBack', el); if (bk) bk.onclick = () => { SCN.sel = ''; render(true); };
    const cv = $('#scnCsv', el); if (cv) cv.onclick = () => { saveFile(`marketview-scan-${SCN.sel}-${C.isoDate(new Date())}.csv`, 'text/csv;charset=utf-8', '\ufeff' + Scans.csv(rows)); toast('CSV saved'); };
    ensureSignals(); return;
  }
  Scans.GROUPS.forEach(g => {
    const list = Scans.SCANS.filter(s => { return s[1] === g[0]; });
    const hits = list.reduce((a, s) => { return a + ((R[s[0]] || []).length ? 1 : 0); }, 0);
    const open = !!SCN.open[g[0]];
    x += `<div class="card scn-grp"><button type="button" class="scn-gh" data-scng="${g[0]}" aria-expanded="${open}"><span><b>${esc(g[1])}</b><small>${esc(g[2])}</small></span><span class="scn-gc">${hits}/${list.length} active <i>${open ? '▴' : '▾'}</i></span></button>`;
    if (open) x += `<div class="scn-list">${list.map(s => { const n = (R[s[0]] || []).length; return `<button type="button" class="scn-row${n ? '' : ' zero'}" data-scn="${s[0]}"><span class="scn-code">${esc(s[2])}</span><span class="scn-name">${esc(s[3])}</span><span class="scn-n">${n}</span></button>`; }).join('')}</div>`;
    x += '</div>';
  });
  // existing screens that already answer a StockEdge-style group
  let cnd = 0, pat = 0; Object.keys(CACHE.sig || {}).forEach(k => { const e = CACHE.sig[k]; if (!e) return; if (e.s && e.s.length) cnd++; if (e.p && e.p.length) pat++; });
  x += `<div class="card scn-grp"><div class="scn-gh static"><span><b>Candlestick, chart patterns and F&amp;O</b><small>Already in the app, opened from here</small></span></div><div class="scn-list">`
    + `<button type="button" class="scn-row" data-scngo="strategy"><span class="scn-code">1D</span><span class="scn-name">One-day candlestick strategies</span><span class="scn-n">${cnd}</span></button>`
    + `<button type="button" class="scn-row" data-scngo="patterns"><span class="scn-code">CP</span><span class="scn-name">Chart patterns (triangles, flags, wedges, tops, bottoms)</span><span class="scn-n">${pat}</span></button>`
    + `<button type="button" class="scn-row" data-scngo="fiidii"><span class="scn-code">F&amp;O</span><span class="scn-name">FII / DII and F&amp;O open interest</span><span class="scn-n">›</span></button></div></div>`;
  x += `<div class="card"><p class="hint" style="margin:0"><b>Not scanned:</b> fundamental scans, delivery volume, strike-wise option data and proprietary scores. There is no reliable free source for them, so they are left out instead of showing doubtful numbers. Relative strength compares each stock with the median of the stocks in this list, not with an index.</p></div>`;
  el.innerHTML = x; bindSignals(el);
  $$('[data-scng]', el).forEach(b => { b.onclick = () => { const k = b.getAttribute('data-scng'); SCN.open[k] = !SCN.open[k]; render(true); }; });
  $$('[data-scn]', el).forEach(b => { b.onclick = () => { SCN.sel = b.getAttribute('data-scn'); render(true); window.scrollTo(0, 0); }; });
  $$('[data-scngo]', el).forEach(b => { b.onclick = () => { const k = b.getAttribute('data-scngo'); if (k === 'fiidii') goDest('rp:fiidii'); else { sigSec = k; setTab('signals'); } }; });
  ensureSignals(); scnLoad();
}
// ---------------- Market Breadth ----------------
function scnGauge(p) { // semicircle: 0 = all declines, 1 = all advances
  const w = 180, c = 90, R = 74, a = Math.PI * Math.max(0, Math.min(1, p)), x = (t) => { return [c - R * Math.cos(Math.PI * t), c - R * Math.sin(Math.PI * t)]; };
  const arc = (t0, t1, col) => { const A = x(t0), B = x(t1); return `<path d="M${A[0].toFixed(1)} ${A[1].toFixed(1)} A${R} ${R} 0 0 1 ${B[0].toFixed(1)} ${B[1].toFixed(1)}" fill="none" stroke="${col}" stroke-width="13" stroke-linecap="round"/>`; };
  const nx = c - (R - 14) * Math.cos(a), ny = c - (R - 14) * Math.sin(a);
  return `<svg class="scn-gauge" width="${w}" height="104" viewBox="0 0 ${w} 104" role="img" aria-label="Market mood">${arc(0, .4, 'var(--loss)')}${arc(.4, .6, 'var(--warn, #c9a227)')}${arc(.6, 1, 'var(--gain)')}<line x1="${c}" y1="${c}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="var(--text)" stroke-width="3" stroke-linecap="round"/><circle cx="${c}" cy="${c}" r="6" fill="var(--text)"/></svg>`;
}
function scnAdLine(line) {
  if (!line || line.length < 3) return '<p class="hint">Not enough days yet.</p>';
  const w = 320, h = 110, mn = Math.min.apply(null, line.map(l => { return l.cum; })), mx = Math.max.apply(null, line.map(l => { return l.cum; })), rg = Math.max(mx - mn, 1);
  const P = line.map((l, i) => { return [i * w / (line.length - 1), h - 8 - (l.cum - mn) / rg * (h - 16)]; });
  const d = 'M' + P.map(p => { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' L');
  const zero = mn <= 0 && mx >= 0 ? `<line x1="0" x2="${w}" y1="${(h - 8 - (0 - mn) / rg * (h - 16)).toFixed(1)}" y2="${(h - 8 - (0 - mn) / rg * (h - 16)).toFixed(1)}" stroke="var(--line)" stroke-dasharray="3 4"/>` : '';
  return `<svg class="scn-ad" viewBox="0 0 ${w} ${h}" width="100%" height="${h}" role="img" aria-label="Advance decline line, last ${line.length} sessions">${zero}<path d="${d} L${w} ${h} L0 ${h}Z" fill="var(--accent)" opacity=".14"/><path d="${d}" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linejoin="round"/>${P.map((p, i) => { return `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${i === P.length - 1 ? 4.5 : 9}" fill="${i === P.length - 1 ? 'var(--accent)' : 'transparent'}"><title>${esc(line[i].d)}: ${line[i].a} up, ${line[i].dc} down, line ${line[i].cum >= 0 ? '+' : ''}${line[i].cum}</title></circle>`; }).join('')}</svg>`;
}
function renderBreadth(el) {
  let x = sigHead('breadth');
  const B = SCN.br;
  if (!B || !SCN.list.length) { x += scnNoData(); el.innerHTML = x; bindSignals(el); ensureSignals(); scnLoad(); return; }
  // 6.13: every breadth number opens its stock list (Amit: tapping an advance or decline count should open that list)
  const BR_TITLES = { adv: 'Advances', dec: 'Declines', hi: 'Near 52-week highs', lo: 'Near 52-week lows', a20: 'Above the 20-day average', a50: 'Above the 50-day average', a200: 'Above the 200-day average' };
  if (SCN.brSel) {
    const rows = Scans.breadthRows(SCN.list, SCN.brSel);
    x += scnListCard('brBack', 'brCsv', BR_TITLES[SCN.brSel] || 'Stocks', `${rows.length} of ${SCN.list.length} stocks${B.day ? ' · as of ' + B.day : ''}`, rows);
    el.innerHTML = x; bindSignals(el);
    const bk = $('#brBack', el); if (bk) bk.onclick = () => { SCN.brSel = ''; render(true); };
    const cv = $('#brCsv', el); if (cv) cv.onclick = () => { saveFile(`marketview-breadth-${SCN.brSel}-${C.isoDate(new Date())}.csv`, 'text/csv;charset=utf-8', '\ufeff' + Scans.csv(rows)); toast('CSV saved'); };
    ensureSignals(); return;
  }
  const pc = (a, n) => { return n ? Math.round(a / n * 100) : 0; };
  const bar = (sel, lab, v, sub) => { return `<button type="button" class="scn-bar scn-tap" data-brsel="${sel}"><div class="row between"><span>${esc(lab)}</span><b>${v}%</b></div><div class="scn-track"><i style="width:${v}%"></i></div><small class="muted">${esc(sub)}</small><i class="scn-go" aria-hidden="true">›</i></button>`; };
  const mood = B.mood >= 0.6 ? 'Mostly rising' : (B.mood <= 0.4 ? 'Mostly falling' : 'Mixed');
  x += `<div class="kpis span2"><button type="button" class="kpi k1 scn-tap" data-brsel="adv"><small>Advances</small><b>${B.adv}</b><span>${pc(B.adv, B.n)}% of ${B.n} stocks</span><i class="kbar"><u style="width:${pc(B.adv, B.n)}%"></u></i><i class="scn-go" aria-hidden="true">›</i></button>`
    + `<button type="button" class="kpi k2 scn-tap" data-brsel="dec"><small>Declines</small><b>${B.dec}</b><span>${pc(B.dec, B.n)}% of ${B.n} stocks</span><i class="kbar"><u style="width:${pc(B.dec, B.n)}%"></u></i><i class="scn-go" aria-hidden="true">›</i></button>`
    + `<button type="button" class="kpi k3 scn-tap" data-brsel="hi"><small>52-week highs</small><b>${B.hi}</b><span>within 2% of the high</span><i class="kbar"><u style="width:${pc(B.hi, B.n)}%"></u></i><i class="scn-go" aria-hidden="true">›</i></button>`
    + `<button type="button" class="kpi k4 scn-tap" data-brsel="lo"><small>52-week lows</small><b>${B.lo}</b><span>within 2% of the low</span><i class="kbar"><u style="width:${pc(B.lo, B.n)}%"></u></i><i class="scn-go" aria-hidden="true">›</i></button></div>`;
  x += `<div class="card scn-mood"><h3 style="margin:0 0 4px">Market mood</h3><div class="row gap" style="align-items:center;justify-content:space-around;flex-wrap:wrap">${scnGauge(B.mood)}<div><b style="font-size:20px">${mood}</b><p class="hint" style="margin:4px 0 0">${B.adv} up · ${B.dec} down${B.flat ? ` · ${B.flat} flat` : ''}<br>as of ${esc(B.day || '')}</p></div></div></div>`;
  x += `<div class="card"><h3 style="margin:0 0 6px">Share of stocks above their average</h3>${bar('a20', 'Above 20-day average', pc(B.a20, B.n20), `${B.a20} of ${B.n20} stocks`)}${bar('a50', 'Above 50-day average', pc(B.a50, B.n50), `${B.a50} of ${B.n50} stocks`)}${bar('a200', 'Above 200-day average', pc(B.a200, B.n200), `${B.a200} of ${B.n200} stocks`)}</div>`;
  x += `<div class="card"><h3 style="margin:0 0 6px">Advance / decline line · last ${B.line.length} sessions</h3>${scnAdLine(B.line)}<p class="hint" style="margin:6px 0 0">Running total of stocks up minus stocks down. Tap a dot for that day.</p></div>`;
  x += `<div class="card"><p class="hint" style="margin:0">Built from the daily charts of the ${B.n} stocks in the list chosen above (switch it at the top). It describes that list, not the whole market. Prices come from the free feed the app already uses and can be a day old. Tap any number above for its stocks.</p></div>`;
  el.innerHTML = x; bindSignals(el);
  $$('[data-brsel]', el).forEach(b => { b.onclick = () => { SCN.brSel = b.getAttribute('data-brsel'); render(true); window.scrollTo(0, 0); }; });
  ensureSignals(); scnLoad();
}
