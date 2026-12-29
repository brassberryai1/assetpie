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

// 7.114: the CFO / Profit rows. Bands as in the video he watched: below 50% red, 50 to 100% amber, above 100% green.
// Worst ratio first; the rows with no number sit at the end, out of the bands, each with its reason.
function cfoLast(series) { return (series && series.length) ? series[series.length - 1] : null; }
var CFO_JOB = { running: false, total: 0, done: 0, failed: 0, stopped: '', startedAt: 0, finishedAt: 0 };
function fillCfo(el) {
  const box = el.querySelector ? el.querySelector('#anCfo') : document.getElementById('anCfo');
  if (!box) return;
  const head = box.querySelector('h3').outerHTML;
  const rows = C.summarize(S, ctx(), scopeOpts()).rows.filter(r => {
    return r.type === 'stock' && /^IN[A-Z0-9]{10}$/.test(String((r.h && r.h.isin) || '').toUpperCase());
  });
  if (!window.ScrCache || !window.ScrCache.all) {
    box.innerHTML = head + '<p class="hint">The screener cache is not available in this browser, so no fundamentals can be read here.</p>';
    return;
  }
  window.ScrCache.all().then(cache => {
    // 7.116: 623 holdings at two Upstox calls each is about 1,250 calls. His token allows 50 a second, 500 a minute and
    // 2,000 per 30 minutes, so this reads in batches of 40 companies (80 calls) with a pause between batches - roughly
    // 440 calls a minute, comfortably under every one of those limits - and it keeps going through the whole list
    // instead of stopping after one pass. What it reads is written to the Screener cache as it goes, so a second press
    // resumes where it stopped rather than starting over, and the job survives leaving the screen because it lives
    // outside the card.
    function fetchNow() {
      const todo = rows.filter(r => { const c0 = cache[String(r.h.isin).toUpperCase()]; return !(c0 && c0.c); });
      if (!todo.length) { fillCfo(el); return; }
      CFO_JOB.running = true; CFO_JOB.total = todo.length; CFO_JOB.done = 0; CFO_JOB.failed = 0;
      CFO_JOB.stopped = ''; CFO_JOB.startedAt = Date.now();
      // 7.123: one request at a time, a fixed gap between companies, and the reader stands back whenever the price
      // ticker is fetching. No concurrency and no burst, so it is safe under any published limit. A full pass can take
      // as long as it takes: nobody is watching it, because the card draws from what is already on the device.
      const GAP = 400;                 // ms between companies; two calls each, so about one call every 200 ms
      const RETRY_CAP = 15 * 60000;    // never wait more than a quarter of an hour for one reset
      const MAX_RATE = 12;             // this many rate limits in a row means something is wrong, not just busy
      let i = 0, sincePaint = 0, rateHits = 0;
      const sleep = ms => new Promise(r => setTimeout(r, Math.max(0, ms)));
      function waitTicker() {
        // lowest priority in the app: if the ticker is refreshing, the reader waits for it
        if (typeof refreshing !== 'undefined' && refreshing) return sleep(700).then(waitTicker);
        return Promise.resolve();
      }
      // honour retry-after / reset exactly when Upstox sends them; back off further on a second 429 in a row
      function rateWaitMs(e) {
        let ms = 0;
        const ra = +(e && e.retryAfter);
        if (isFinite(ra) && ra > 0) ms = ra * 1000;
        if (!ms) {
          const rs = +(e && e.rlReset);
          if (isFinite(rs) && rs > 0) ms = (rs > 1e12 ? rs : (rs > 1e9 ? rs * 1000 : Date.now() + rs * 1000)) - Date.now();
        }
        if (!ms || ms < 1000) ms = 60000;
        rateHits++;
        if (rateHits > 1) ms = ms * Math.min(4, rateHits);
        return Math.min(RETRY_CAP, Math.max(1000, ms));
      }
      function step() {
        if (!CFO_JOB.running || i >= todo.length) return Promise.resolve();
        const r = todo[i++];
        const isin = String(r.h.isin).toUpperCase();
        if (typeof scrScanOne !== 'function') { CFO_JOB.failed++; return step(); }
        return waitTicker()
          .then(() => sleep(GAP))
          .then(() => scrScanOne({ isin: isin, symbol: r.h.symbol }, ['cash-flow', 'income-statement']))
          .then(rec => {
            rateHits = 0;
            if (rec && rec.c) { window.ScrCache.put(isin, rec); CFO_JOB.done++; } else CFO_JOB.failed++;
          }, e => {
            // 7.123: a rate limit is a wait, not a stop. Only a real refusal ends the pass, and it says which.
            if (e && e.kind === 'rate') {
              i--;                                    // this company is not read yet; try it again after the wait
              if (rateHits >= MAX_RATE) {
                CFO_JOB.stopped = 'Upstox kept rate limiting after ' + rateHits + ' waits in a row';
                CFO_JOB.running = false;
                return Promise.reject(Object.assign(new Error('rate'), { kind: 'stop' }));
              }
              const ms = rateWaitMs(e);
              CFO_JOB.waitingUntil = Date.now() + ms;
              paintProgress();
              return sleep(ms).then(() => { CFO_JOB.waitingUntil = 0; });
            }
            if (e && (e.kind === 'token' || e.kind === 'http' || e.kind === 'stop')) throw e;
            CFO_JOB.failed++;
          })
          .then(() => {
            sincePaint++;
            if (sincePaint >= 4) { sincePaint = 0; fillCfo(el); }
            return step();
          });
      }
      paintProgress();
      step().then(() => {
        CFO_JOB.running = false; CFO_JOB.finishedAt = Date.now(); CFO_JOB.waitingUntil = 0;
        fillCfo(el);
      }, e => {
        CFO_JOB.running = false; CFO_JOB.finishedAt = Date.now(); CFO_JOB.waitingUntil = 0;
        if (!CFO_JOB.stopped) {
          CFO_JOB.stopped = (e && e.kind === 'token') ? 'the Upstox token in this app is not working'
            : (e && e.status === 403 ? 'Upstox did not allow this account to read the fundamentals'
              : 'Upstox returned an error (' + ((e && e.kind) || 'unknown') + ')');
        }
        paintProgress();
      });
    }
    // the line he watches: how many are read, how long it has been going, and what stopped it if anything did
    function paintProgress() {
      const j = CFO_JOB;
      let line = box.querySelector('#anCfoProg');
      if (!line) { line = document.createElement('p'); line.id = 'anCfoProg'; line.className = 'hint'; const h3 = box.querySelector('h3'); if (h3) h3.insertAdjacentElement('afterend', line); else box.insertBefore(line, box.firstChild); }
      const mins = Math.max(0, Math.round((Date.now() - (j.startedAt || Date.now())) / 60000));
      line.className = 'hint' + (j.stopped ? ' loss' : '');
      const waitS = j.waitingUntil ? Math.max(1, Math.round((j.waitingUntil - Date.now()) / 1000)) : 0;
      line.textContent = j.stopped
        ? 'Stopped: ' + j.stopped + ' \u00B7 ' + j.done + ' read, ' + j.failed + ' not. Press again to carry on where it stopped.'
        : (j.running
          ? (waitS ? 'Waiting ' + waitS + 's for Upstox\u2019s limit to reset \u00B7 ' + j.done + ' of ' + j.total + ' read'
            : 'Reading in the background, ' + j.done + ' of ' + j.total + ' \u00B7 rows fill in as they arrive' + (mins ? ' \u00B7 ' + mins + ' min so far' : ''))
          : '');
      const btn = box.querySelector('#anCfoGo');
      if (btn) { btn.disabled = !!j.running; btn.textContent = j.running ? 'Reading… ' + j.done + ' / ' + j.total : (j.stopped ? '📥 Carry on reading' : '📥 Read the fundamentals for my holdings'); }
    }
    const got = [], na = [];
    rows.forEach(r => {
      const isin = String(r.h.isin).toUpperCase();
      const label = r.name || (r.h && (r.h.name || r.h.symbol)) || isin;
      const rec = cache && cache[isin];
      if (!rec || !rec.c) { na.push({ label: label, why: 'not in the screener cache - this company has not been fetched yet' }); return; }
      // 7.115: the pairing is done by CfoRatio, which matches the two figures on the same financial year and refuses
      // to divide across years - the old code took the last cash-flow point and the last profit point independently,
      // so Mar 2026 cash over Mar 2025 profit could print as a percentage labelled Mar 2026
      const r2 = window.CfoRatio ? window.CfoRatio.ratioFor(rec.c.cfo, rec.c.np) : { na: 'the ratio module is not loaded' };
      if (r2.na) { na.push({ label: label, why: r2.na }); return; }
      const cfv = (rec.c.cfo || []).filter(x => x && x.p === r2.fy)[0], npv = (rec.c.np || []).filter(x => x && x.p === r2.fy)[0];
      got.push({ label: label, cfo: cfv ? +cfv.v : 0, np: npv ? +npv.v : 0, pct: r2.pct, fy: r2.fy, ts: rec.ts || 0 });
    });
    got.sort((a, b) => { return a.pct - b.pct; });
    // 7.115: his bands, boundaries included - 50 is amber and 100 is amber, only above 100 is green
    const band = v => { return window.CfoRatio ? window.CfoRatio.band(v) : ''; };
    const fetched = got.concat([]).map(g => g.ts).filter(Boolean).sort((a, b) => b - a)[0];
    const body = got.length ? got.map(g => {
      // 7.114: the percentage is the point of the screen, so it is never the thing that gets clipped - the middle
      // column gives up its width first, and the card keeps a right margin clear of the floating button at every width
      return `<div class="dv-ev" style="flex-wrap:nowrap"><span style="flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><b>${esc(g.label)}</b> <small class="muted">${esc(g.fy)}</small></span><span class="muted" style="flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:right">CFO ${C.fmtNum(g.cfo, 0)} Cr · Profit ${C.fmtNum(g.np, 0)} Cr</span><b class="${band(g.pct)}" style="flex:0 0 auto;margin-left:10px;font-size:15px;font-variant-numeric:tabular-nums">${C.fmtNum(g.pct, 0)}%</b></div>`;
    }).join('') : '<div class="muted small">No holding in this view has a CFO / Profit number yet.</div>';
    const naHtml = na.length ? `<details class="dv-row"><summary><div class="grow"><div class="li-title">${na.length} without a number <span class="muted small">shown as na, not counted</span></div></div></summary><div class="dv-detail">${na.map(n => { return `<div class="dv-ev"><span><b>${esc(n.label)}</b> <small class="muted">${esc(n.why)}</small></span><b class="muted">na</b></div>`; }).join('')}</div></details>` : '';
    box.innerHTML = head
      + `<p class="hint">${got.length} of ${rows.length} equity holdings have a number${(fetched ? ' · fundamentals fetched ' + esc(C.fmtDate(new Date(fetched))) : '')} · annual figures only (FY)${(got.length ? ' · ' + esc(got[0].fy || '') + ' or the latest year Upstox carries' : '')}</p>`
      + `<p class="hint">Below 50% is shown red, 50 to 100% amber, above 100% green: a company earning profit it does not collect in cash sits low.</p>`
      + body + naHtml
      + ((got.length < rows.length) ? `<div class="row mt"><button type="button" class="btn ghost sm" id="anCfoGo"${(CFO_JOB.running ? ' disabled' : '')}>${(CFO_JOB.running ? 'Reading… ' + CFO_JOB.done + ' / ' + CFO_JOB.total : '📥 Read the fundamentals for my holdings')}</button><span class="muted small">${(rows.length - got.length)} without a number${(CFO_JOB.running ? ' \u00B7 reading in the background, rows fill in as they arrive' : '')}</span></div>` : '');
    const go = box.querySelector('#anCfoGo');
    if (go) go.onclick = fetchNow;
    if (CFO_JOB.running || CFO_JOB.stopped) paintProgress();
  }).catch(() => { box.innerHTML = head + '<p class="hint">The screener cache could not be read.</p>'; });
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
  } else if (anSec === 'cfo') {
    // 7.114: CFO / Profit - operating cash flow divided by net profit, the earnings-quality measure he asked for.
    // Read-only: it reads the Screener's cached fundamentals (js/app/scrcache.js) and changes nothing. Annual only, so
    // the column says FY and names the financial year; a company with no cash-flow payload says "na" and why, and never
    // enters a colour band; a company with zero or negative profit is not divided at all.
    x += `<div class="card span2" id="anCfo" style="padding-right:64px"><h3>CFO / Profit <span class="muted small">cash from operations ÷ net profit · annual, FY</span></h3><div class="muted small">Reading the cached fundamentals…</div></div>`;
    after.push(() => { fillCfo(el); });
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
  const mfRows = (t.rows || []).filter(r => r.type === 'mf');
  const mfFlows = [];
  let mfMissingDates = 0;
  let mfTotalVal = 0;
  const nowMs = Date.now();
  mfRows.forEach(r => {
    const bd = r.h && C.parseDate ? C.parseDate(r.h.buyDate) : null;
    const inv = Number(r.invested) || 0;
    const val = Number(r.value) || 0;
    if (!bd || inv <= 0) { mfMissingDates++; return; }
    mfFlows.push({ date: bd, amount: -inv });
    mfTotalVal += val;
  });
  if (mfTotalVal > 0 && mfFlows.length) mfFlows.push({ date: nowMs, amount: mfTotalVal });
  const mfXirr = calcXirr(mfFlows);
  const niftyRec = (typeof CACHE !== 'undefined' && CACHE && CACHE.quotes && CACHE.quotes['^NSEI']) || null;
  const niftyHist = (typeof window !== 'undefined' && window.NSE_HIST && window.NSE_HIST['^NSEI']) || null;
  let niftyRet = null;
  if (niftyHist && niftyHist.ret1y != null && isFinite(niftyHist.ret1y)) niftyRet = Number(niftyHist.ret1y);
  else if (niftyRec && niftyRec.ret1y != null && isFinite(niftyRec.ret1y)) niftyRet = Number(niftyRec.ret1y);
  const alpha = (mfXirr != null && niftyRet != null) ? (mfXirr * 100 - niftyRet) : null;
  x += `<div class="card span2" id="an-xirr-card"><h3>MF XIRR vs. Nifty 50 <span class="muted small">mutual fund pace</span></h3>`;
  x += `<div class="kpis"><div class="kpi k2"><small>Portfolio MF XIRR</small><b>${mfXirr != null ? (mfXirr * 100).toFixed(2) + '%' : '—'}</b><span>${mfFlows.length > 1 ? (mfFlows.length - 1) + ' dated folios' : 'add buy dates to MF holdings'}</span></div>`;
  x += `<div class="kpi k4"><small>Alpha vs. Nifty 50</small><b>${alpha != null ? (alpha >= 0 ? '+' : '') + alpha.toFixed(2) + '%' : '—'}</b><span>${niftyRet != null ? 'Nifty 1Y ' + niftyRet.toFixed(1) + '%' : 'benchmark return not cached'}</span></div></div>`;
  if (mfMissingDates) x += `<p class="hint">${mfMissingDates} MF holding(s) without a buy date or cost are excluded from XIRR.</p>`;
  x += `</div>`;

  const curEq = (t.rows || []).filter(r => r.type === 'stock' || r.type === 'mf').reduce((s, r) => s + Math.max(0, Number(r.value) || 0), 0);
  const curDebt = (t.rows || []).filter(r => r.type === 'fd' || r.type === 'bond' || r.type === 'epf' || r.type === 'ppf').reduce((s, r) => s + Math.max(0, Number(r.value) || 0), 0);
  const curGold = (t.rows || []).filter(r => r.type === 'gold' || r.type === 'sgb').reduce((s, r) => s + Math.max(0, Number(r.value) || 0), 0);
  const sim0 = calcSipStepUp(10000, 10, 12, 10);
  const reb0 = calcRebalance({ equity: curEq, debt: curDebt, gold: curGold }, { equity: 70, debt: 20, gold: 10 });
  x += `<div class="card span2" id="an-sim-card"><h3>What-If Rebalance &amp; SIP Step-Up Simulator</h3>`;
  x += `<div class="grid2" style="gap:10px;margin:8px 0">`;
  x += `<label class="small muted">Monthly SIP (₹)<input type="number" id="sim-sip" class="inp" value="10000" min="0" step="500"></label>`;
  x += `<label class="small muted">Annual Step-Up (%)<input type="number" id="sim-step" class="inp" value="10" min="0" max="50" step="1"></label>`;
  x += `<label class="small muted">Expected Return (% p.a.)<input type="number" id="sim-ret" class="inp" value="12" min="0" max="30" step="0.5"></label>`;
  x += `<label class="small muted">Horizon (years)<input type="number" id="sim-yrs" class="inp" value="10" min="1" max="40" step="1"></label>`;
  x += `</div>`;
  x += `<div class="kpis" id="sim-out"><div class="kpi k2"><small>Projected Corpus</small><b>${C.fmtShort(sim0.value)}</b><span>${C.fmtINR(sim0.value, 0)}</span></div><div class="kpi k3"><small>Total Invested</small><b>${C.fmtShort(sim0.invested)}</b><span>Est. gain ${C.fmtShort(sim0.gain)}</span></div></div>`;
  x += `<div class="grid3" style="gap:8px;margin:10px 0 6px">`;
  x += `<label class="small muted">Target Equity %<input type="number" id="reb-eq" class="inp" value="70" min="0" max="100"></label>`;
  x += `<label class="small muted">Target Debt %<input type="number" id="reb-dt" class="inp" value="20" min="0" max="100"></label>`;
  x += `<label class="small muted">Target Gold %<input type="number" id="reb-gd" class="inp" value="10" min="0" max="100"></label>`;
  x += `</div>`;
  x += `<div id="reb-out" class="small"></div>`;
  x += `</div>`;

  const fmtReb = reb => ['equity', 'debt', 'gold'].map(k => {
    const label = k.charAt(0).toUpperCase() + k.slice(1);
    const d = reb[k] || 0;
    const act = Math.abs(d) < 100 ? 'on target' : (d > 0 ? 'add ' + C.fmtINR(d, 0) : 'trim ' + C.fmtINR(-d, 0));
    return `<div class="dv-ev"><span><b>${esc(label)}</b></span><span class="${d >= 0 ? 'gain' : 'loss'}">${esc(act)}</span></div>`;
  }).join('');
  after.push(() => {
    const updSim = () => {
      const m = Number((document.getElementById('sim-sip') || {}).value) || 0;
      const st = Number((document.getElementById('sim-step') || {}).value) || 0;
      const rt = Number((document.getElementById('sim-ret') || {}).value) || 0;
      const yr = Number((document.getElementById('sim-yrs') || {}).value) || 1;
      const r = calcSipStepUp(m, st, rt, yr);
      const out = document.getElementById('sim-out');
      if (out) out.innerHTML = `<div class="kpi k2"><small>Projected Corpus</small><b>${C.fmtShort(r.value)}</b><span>${C.fmtINR(r.value, 0)}</span></div><div class="kpi k3"><small>Total Invested</small><b>${C.fmtShort(r.invested)}</b><span>Est. gain ${C.fmtShort(r.gain)}</span></div>`;
    };
    const updReb = () => {
      const eq = Number((document.getElementById('reb-eq') || {}).value) || 0;
      const dt = Number((document.getElementById('reb-dt') || {}).value) || 0;
      const gd = Number((document.getElementById('reb-gd') || {}).value) || 0;
      const reb = calcRebalance({ equity: curEq, debt: curDebt, gold: curGold }, { equity: eq, debt: dt, gold: gd });
      const out = document.getElementById('reb-out');
      if (out) out.innerHTML = fmtReb(reb);
    };
    ['sim-sip', 'sim-step', 'sim-ret', 'sim-yrs'].forEach(id => { const n = document.getElementById(id); if (n) n.oninput = updSim; });
    ['reb-eq', 'reb-dt', 'reb-gd'].forEach(id => { const n = document.getElementById(id); if (n) n.oninput = updReb; });
    const ro = document.getElementById('reb-out'); if (ro) ro.innerHTML = fmtReb(reb0);
  });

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

function calcXirr(flows) {
  if (!Array.isArray(flows) || flows.length < 2) return null;
  const clean = flows.map(f => ({
    t: typeof f.date === 'number' ? f.date : new Date(f.date).getTime(),
    a: Number(f.amount)
  })).filter(f => isFinite(f.t) && isFinite(f.a) && f.a !== 0);
  if (clean.length < 2) return null;
  const hasPos = clean.some(f => f.a > 0), hasNeg = clean.some(f => f.a < 0);
  if (!hasPos || !hasNeg) return null;
  clean.sort((x, y) => x.t - y.t);
  const t0 = clean[0].t;
  const yr = 365 * 24 * 60 * 60 * 1000;
  let r = 0.1;
  for (let i = 0; i < 60; i++) {
    let f = 0, df = 0;
    for (let j = 0; j < clean.length; j++) {
      const yrs = (clean[j].t - t0) / yr;
      const base = Math.pow(1 + r, yrs);
      f += clean[j].a / base;
      df -= yrs * clean[j].a / (base * (1 + r));
    }
    if (Math.abs(f) < 1e-6) return r;
    if (!isFinite(df) || Math.abs(df) < 1e-12) break;
    const nr = r - f / df;
    if (!isFinite(nr) || nr <= -0.9999) break;
    if (Math.abs(nr - r) < 1e-7) return nr;
    r = nr;
  }
  return null;
}

function calcSipStepUp(monthly, stepPct, ratePct, years) {
  const m0 = Math.max(0, Number(monthly) || 0);
  const st = Math.max(0, Number(stepPct) || 0) / 100;
  const mr = Math.max(0, Number(ratePct) || 0) / 100 / 12;
  const yrs = Math.max(1, Math.min(40, Math.round(Number(years) || 1)));
  let invested = 0, value = 0;
  for (let y = 0; y < yrs; y++) {
    const m = m0 * Math.pow(1 + st, y);
    for (let mo = 0; mo < 12; mo++) {
      invested += m;
      value = (value + m) * (1 + mr);
    }
  }
  return { invested: Math.round(invested), value: Math.round(value), gain: Math.round(value - invested) };
}

function calcRebalance(buckets, targets) {
  const eq = Math.max(0, Number(buckets && buckets.equity) || 0);
  const dt = Math.max(0, Number(buckets && buckets.debt) || 0);
  const gd = Math.max(0, Number(buckets && buckets.gold) || 0);
  const tot = eq + dt + gd;
  const te = Math.max(0, Number(targets && targets.equity) || 0);
  const td = Math.max(0, Number(targets && targets.debt) || 0);
  const tg = Math.max(0, Number(targets && targets.gold) || 0);
  const tsum = te + td + tg || 100;
  return {
    equity: Math.round(tot * (te / tsum) - eq),
    debt: Math.round(tot * (td / tsum) - dt),
    gold: Math.round(tot * (tg / tsum) - gd)
  };
}

if (typeof window !== 'undefined') {
  window.AnalysisTools = { calcXirr, calcSipStepUp, calcRebalance };
}
