/* MarketPulse Pro · Stocks and Mutual funds screens (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
function assetSummaryHtml(rows, label) {
  let inv = 0;
  let val = 0;
  let pnl = 0;
  let day = 0;
  rows.forEach(r => { inv += r.invested; val += r.value; pnl += r.pnl; day += r.dayChange; });
  const prev = val - day;
  return `<div class="kpis asset-kpis"><div class="kpi k1"><small>${esc(label)} value</small><b>${C.fmtShort(val)}</b><span>${rows.length} holdings · ${esc(scopeName())}</span></div><div class="kpi k2"><small>Invested</small><b>${C.fmtShort(inv)}</b><span>cost</span></div><div class="kpi ${(pnl >= 0 ? 'k2' : 'k5')}"><small>Total P&amp;L</small><b>${sgn(pnl, C.fmtShort)}</b><span>${C.fmtPct(inv ? pnl / inv * 100 : 0)}</span></div><div class="kpi ${(day >= 0 ? 'k3' : 'k5')}"><small>${dayWord()}</small><b>${sgn(day, C.fmtShort)}</b><span>${C.fmtPct(prev ? day / prev * 100 : 0)}</span></div></div>`;
}
function renderStocks(el) {
  const t = C.summarize(S, ctx(), scopeOpts());
  const rows = t.rows.filter(r => { return r.type === 'stock'; });
  const agg = A.aggregateStocks(rows, CACHE.quotes, CACHE.stats).filter(a => { return a.value > 0; });
  let top = `<div class="dgrid">${assetSummaryHtml(rows, 'Stocks').replace('class="kpis asset-kpis"', 'class="kpis asset-kpis span2"')}`;
  if (rows.length) {
    top += capCardHtml(agg, 'stCap');
    top += `<div class="card"><h3>Returns · stocks</h3><div class="hero-mini">${heroReturnsHtml(rows)}</div></div>`;
    top += heatCardHtml('stTm', 'stocks');
  }
  top += '</div>';
  renderHoldings(el, { lock: 'stock', filter: stockFilter, top: top, after: () => {
    bindCapCard(el, agg, 'stCap'); bindHeatCard(el, 'stTm', rows, 'stocks');
  } });
  if (Date.now() - (renderDashboard._st || 0) > 10 * 60000) { renderDashboard._st = Date.now(); ensureStats(); }
}
var mfHubActive = 'all';
var mfHubFilter = { kind: '', value: '' }; // { kind: 'amc'|'cat'|'plan', value: '...' }
var MF_AMC_RULES = [
  ['PPFAS / Parag Parikh', /parag\s*parikh|ppfas/i],
  ['HDFC', /\bhdfc\b/i],
  ['ICICI Prudential', /\bicici\b/i],
  ['SBI', /\bsbi\b/i],
  ['Axis', /\baxis\b/i],
  ['Nippon India', /nippon|reliance\s+mf/i],
  ['Kotak', /\bkotak\b/i],
  ['Mirae Asset', /\bmirae\b/i],
  ['Quant', /\bquant\b(?!um)/i],
  ['Quantum', /\bquantum\b/i],
  ['DSP', /\bdsp\b/i],
  ['Motilal Oswal', /motilal/i],
  ['Aditya Birla Sun Life', /aditya\s*birla|\babsl\b|\bbirla\b/i],
  ['UTI', /\buti\b/i],
  ['Tata', /\btata\b/i],
  ['Bandhan', /bandhan|\bidfc\b/i],
  ['Canara Robeco', /canara/i],
  ['Edelweiss', /edelweiss/i],
  ['Franklin Templeton', /franklin/i],
  ['HSBC', /\bhsbc\b|\bl\s*&\s*t\b/i],
  ['Invesco', /invesco/i],
  ['JM Financial', /\bjm\b/i],
  ['PGIM India', /\bpgim\b/i],
  ['Sundaram', /sundaram/i],
  ['Mahindra Manulife', /mahindra/i],
  ['WhiteOak', /whiteoak/i],
  ['360 ONE', /360\s*one|iifl/i],
  ['Navi', /\bnavi\b/i],
  ['Bajaj Finserv', /bajaj\s*finserv/i],
  ['Zerodha', /zerodha/i],
  ['Groww', /groww/i],
  ['Helios', /helios/i],
  ['Samco', /samco/i],
  ['Union', /\bunion\b/i],
  ['Baroda BNP', /baroda|bnp/i],
  ['LIC MF', /\blic\b/i],
  ['Bank of India', /bank\s*of\s*india|\bboi\b/i],
  ['ITI MF', /\biti\b/i],
  ['Shriram', /shriram/i],
  ['Old Bridge', /old\s*bridge/i]
];
function mfAmcOf(h) {
  const nm = String((h && (h.name || h.amc)) || '').trim();
  for (let i = 0; i < MF_AMC_RULES.length; i++) if (MF_AMC_RULES[i][1].test(nm)) return MF_AMC_RULES[i][0];
  const w = nm.split(/[\s\-–·]+/)[0];
  return w && w.length > 1 ? w.toUpperCase() : 'Other AMC';
}
function mfClassOf(h) {
  try {
    const c = typeof mfCatOf === 'function' ? mfCatOf(h) : null;
    if (c && c.industry && c.industry !== 'Mutual funds') return c.industry;
    if (c && c.sector) return c.sector;
  } catch (e) { }
  return String((h && h.category) || 'Mutual funds');
}
function mfPlanOf(h) {
  const nm = String((h && h.name) || '').toLowerCase();
  const plan = /\bdirect\b|\bdir\b/.test(nm) ? 'Direct' : (/\bregular\b|\breg\b/.test(nm) ? 'Regular' : 'Unspecified');
  const opt = /\bidcw\b|\bdividend\b|\bdiv\b|\bpayout\b|\breinvest/.test(nm) ? 'IDCW / Dividend' : (/\bgrowth\b|\bgr\b/.test(nm) ? 'Growth' : 'Other');
  return { plan: plan, opt: opt };
}
function mfGroupRows(rows, keyFn) {
  const m = {};
  rows.forEach(r => {
    const k = keyFn(r) || 'Other';
    if (!m[k]) m[k] = { key: k, n: 0, inv: 0, val: 0, day: 0 };
    m[k].n++; m[k].inv += +r.invested || 0; m[k].val += +r.value || 0; m[k].day += +r.dayChange || 0;
  });
  return Object.keys(m).map(k => m[k]).sort((a, b) => b.val - a.val);
}
function mfHubGridHtml() {
  const tiles = (typeof MF_HUB_TILES !== 'undefined' && Array.isArray(MF_HUB_TILES)) ? MF_HUB_TILES : [];
  if (!tiles.length || typeof navIcon3d !== 'function') return '';
  if (typeof ensureNav3dDefs === 'function') ensureNav3dDefs();
  return `<section class="card mf-hub-card"><div class="mf-hub-head"><h3>Mutual Funds</h3><span class="muted small">Tap any view</span></div><div class="mf-hub-grid">${tiles.map(t => {
    const on = mfHubActive === t.key;
    return `<button type="button" class="mf-hub-tile${on ? ' on' : ''}" data-mfh="${esc(t.key)}" aria-pressed="${on}"><span class="nrg-icbox">${navIcon3d(t.icon)}</span><span class="nrg-glbl">${esc(t.label)}</span></button>`;
  }).join('')}</div></section>`;
}
function mfHubPanelHtml(rows) {
  if (mfHubActive === 'all') return '';
  const totalVal = rows.reduce((s, r) => s + (+r.value || 0), 0) || 1;
  const barRow = (kind, key, label, n, inv, val) => {
    const pct = inv ? ((val - inv) / inv * 100) : 0;
    const share = Math.max(0, Math.min(100, val / totalVal * 100));
    const on = mfHubFilter.kind === kind && mfHubFilter.value === key;
    return `<button type="button" class="mfh-row${on ? ' on' : ''}" data-mfh-filt="${esc(kind)}" data-mfh-val="${esc(key)}"><div class="mfh-top"><b>${esc(label)}</b><span class="mfh-v">${C.fmtShort(val)}</span></div><div class="mfh-sub"><span>${n} fund${n === 1 ? '' : 's'} · ${share.toFixed(1)}%</span><span class="${cls(pct)}">${C.fmtPct(pct)}</span></div><div class="mfh-bar"><i style="width:${share.toFixed(1)}%"></i></div></button>`;
  };
  if (mfHubActive === 'amc') {
    const list = mfGroupRows(rows, r => mfAmcOf(r.h));
    return `<section class="card mfh-panel" id="mfHubPanel"><div class="mf-hub-head"><h3>AMCs · Fund Houses (${list.length})</h3><button type="button" class="btn ghost sm" data-mfh="all">Close</button></div>${list.length ? `<div class="mfh-list">${list.map(g => barRow('amc', g.key, g.key, g.n, g.inv, g.val)).join('')}</div><p class="hint">Tap an AMC to filter your mutual funds list below.</p>` : '<p class="hint">No mutual fund holdings yet.</p>'}</section>`;
  }
  if (mfHubActive === 'cat') {
    const list = mfGroupRows(rows, r => mfClassOf(r.h));
    return `<section class="card mfh-panel" id="mfHubPanel"><div class="mf-hub-head"><h3>MF Classes · Categories (${list.length})</h3><button type="button" class="btn ghost sm" data-mfh="all">Close</button></div>${list.length ? `<div class="mfh-list">${list.map(g => barRow('cat', g.key, g.key, g.n, g.inv, g.val)).join('')}</div><p class="hint">Tap a category to filter your mutual funds list below.</p>` : '<p class="hint">No mutual fund holdings yet.</p>'}</section>`;
  }
  if (mfHubActive === 'broker') {
    const pgs = platformGroups(rows);
    return `<section class="card mfh-panel" id="mfHubPanel"><div class="mf-hub-head"><h3>By Broker / Platform (${pgs.length})</h3><button type="button" class="btn ghost sm" data-mfh="all">Close</button></div>${pgs.length ? `<div class="mfh-list">${pgs.map(g => {
      const pct = g.inv ? ((g.val - g.inv) / g.inv * 100) : 0;
      const share = Math.max(0, Math.min(100, g.val / totalVal * 100));
      const on = mfFilter.plat === g.key;
      return `<button type="button" class="mfh-row${on ? ' on' : ''}" data-mfplatbar="${esc(g.key)}"><div class="mfh-top"><b>${esc(g.label)}</b><span class="mfh-v">${C.fmtShort(g.val)}</span></div><div class="mfh-sub"><span>${g.n} fund${g.n === 1 ? '' : 's'} · ${share.toFixed(1)}%</span><span class="${cls(pct)}">${C.fmtPct(pct)}</span></div><div class="mfh-bar"><i style="width:${share.toFixed(1)}%"></i></div></button>`;
    }).join('')}</div><p class="hint">Tap a broker/platform to filter your mutual funds list below.</p>` : '<p class="hint">No mutual fund holdings yet.</p>'}</section>`;
  }
  if (mfHubActive === 'stars') {
    const rated = [];
    let unrated = 0;
    rows.forEach(r => {
      const rt = typeof mfRatingOf === 'function' ? mfRatingOf(r.h) : null;
      if (rt && rt.stars !== null && rt.stars !== undefined) rated.push({ r: r, rt: rt });
      else unrated++;
    });
    rated.sort((a, b) => (b.rt.stars - a.rt.stars) || (b.r.value - a.r.value));
    const listHtml = rated.length ? `<div class="mfh-list">${rated.map(x => {
      const stTxt = typeof starsHtml === 'function' ? starsHtml(x.rt.stars, true) : (x.rt.stars + '★');
      return `<button type="button" class="mfh-row" data-mfh-open="${esc(x.r.id)}"><div class="mfh-top"><b>${esc(x.r.name)}</b><span class="mfh-v">${C.fmtShort(x.r.value)}</span></div><div class="mfh-sub"><span>${stTxt}${x.rt.switchHint ? ' · <em class="mfh-sw">Switch?</em>' : ''}</span><span>${esc(x.rt.cat || '')}</span></div></button>`;
    }).join('')}</div>` : '<p class="hint">No rated funds yet. Tap <b>Rate now</b> to rank your funds against SEBI category peers.</p>';
    return `<section class="card mfh-panel" id="mfHubPanel"><div class="mf-hub-head"><h3>Category Star Ratings</h3><div class="row gap"><button type="button" class="btn sm ghost" id="mfHubRateBtn">Rate now</button><button type="button" class="btn ghost sm" data-mfh="all">Close</button></div></div><p class="hint" style="margin:0 0 8px">${rated.length} rated · ${unrated} pending/unrated</p>${listHtml}</section>`;
  }
  if (mfHubActive === 'plan') {
    const plans = mfGroupRows(rows, r => mfPlanOf(r.h).plan);
    const opts = mfGroupRows(rows, r => mfPlanOf(r.h).opt);
    return `<section class="card mfh-panel" id="mfHubPanel"><div class="mf-hub-head"><h3>Plan &amp; Option Split</h3><button type="button" class="btn ghost sm" data-mfh="all">Close</button></div><div class="mfh-split"><div><small class="mfh-lbl">Direct vs Regular</small><div class="mfh-list">${plans.map(g => barRow('plan', g.key, g.key, g.n, g.inv, g.val)).join('')}</div></div><div><small class="mfh-lbl">Growth vs IDCW</small><div class="mfh-list">${opts.map(g => barRow('opt', g.key, g.key, g.n, g.inv, g.val)).join('')}</div></div></div><p class="hint">Tap any row to filter your mutual funds below.</p></section>`;
  }
  if (mfHubActive === 'search') {
    const cnt = window.MFLIST && MFLIST.count ? MFLIST.count() : 0;
    return `<section class="card mfh-panel" id="mfHubPanel"><div class="mf-hub-head"><h3>AMFI Scheme Search</h3><button type="button" class="btn ghost sm" data-mfh="all">Close</button></div><input id="mfHubSearchInp" type="search" class="menu-find-inp" placeholder="Search fund name, code or ISIN (e.g. Parag Parikh, HDFC Mid Cap…)" autocomplete="off"><div id="mfHubSearchRes" class="mfh-sres"><p class="hint">${cnt ? cnt.toLocaleString('en-IN') + ' AMFI schemes ready offline.' : 'Type 2+ letters to load AMFI scheme list (~8,900 funds).'}</p></div></section>`;
  }
  return '';
}
window.mfHubSelect = function (key) {
  mfHubActive = key || 'all';
  if (tab === 'mfs') render(true);
  else setTab('mfs');
  setTimeout(() => {
    const p = document.getElementById('mfHubPanel');
    if (p && p.scrollIntoView) p.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, 80);
};
function mfRowMatchesHub(r) {
  if (!mfHubFilter.kind || !mfHubFilter.value) return true;
  if (mfHubFilter.kind === 'amc') return mfAmcOf(r.h) === mfHubFilter.value;
  if (mfHubFilter.kind === 'cat') return mfClassOf(r.h) === mfHubFilter.value;
  if (mfHubFilter.kind === 'plan') return mfPlanOf(r.h).plan === mfHubFilter.value;
  if (mfHubFilter.kind === 'opt') return mfPlanOf(r.h).opt === mfHubFilter.value;
  return true;
}
function renderMfs(el) {
  if (window.mfHubPending) { mfHubActive = window.mfHubPending; window.mfHubPending = ''; }
  const t = C.summarize(S, ctx(), scopeOpts());
  const allRows = t.rows.filter(r => { return r.type === 'mf'; });
  const rows = (mfHubFilter.kind && mfHubFilter.value) ? allRows.filter(mfRowMatchesHub) : allRows;
  let top = mfHubGridHtml() + mfHubPanelHtml(allRows);
  if (mfHubFilter.kind && mfHubFilter.value) {
    const kindLbl = { amc: 'AMC', cat: 'Class', plan: 'Plan', opt: 'Option' }[mfHubFilter.kind] || 'Filter';
    top += `<div class="mfh-active-bar"><span><b>${esc(kindLbl)}:</b> ${esc(mfHubFilter.value)} · ${rows.length} fund${rows.length === 1 ? '' : 's'}</span><button type="button" class="btn sm ghost" id="mfHubClr">Clear</button></div>`;
  }
  top += `<div class="dgrid">${mfMigNoticeHtml()}${mfPickHtml()}${assetSummaryHtml(rows, 'Mutual funds').replace('class="kpis asset-kpis"', 'class="kpis asset-kpis span2"')}`;
  if (rows.length) {
    top += `<div class="card"><h3>Returns · mutual funds</h3><div class="hero-mini">${heroReturnsHtml(rows)}</div></div>`;
    const byP = {}; rows.forEach(r => {
    const m = member(r.memberId);
    const p = m && person(m.personId);
    const k = p ? p.name : 'Unassigned';byP[k] = (byP[k] || 0) + r.value;
  });
    var pi = Object.keys(byP).map((k, i) => { return { label: k, value: byP[k], color: Charts.PALETTE[i % Charts.PALETTE.length] }; }).sort((a, b) => { return b.value - a.value; });
    top += `<div class="card"><h3>By person</h3><div class="donut-wrap"><canvas id="mfP"></canvas>${legend(pi)}</div></div>`;
    const pgs = platformGroups(rows);
    top += `<div class="card"><h3>By broker / platform <span class="muted small">tap to filter</span></h3>${barsHtml(pgs.map((g, i) => { return { label: g.label, value: g.val, color: Charts.PALETTE[(i + 3) % Charts.PALETTE.length], sub: g.n + ' · ' + C.fmtPct(g.inv ? (g.val - g.inv) / g.inv * 100 : 0), attr: ` data-mfplatbar="${esc(g.key)}"` }; }))}</div>`;
    top += heatCardHtml('mfTm', 'mf');
  }
  top += '</div>';
  renderHoldings(el, { lock: 'mf', filter: mfFilter, top: top, after: () => {
    const c = $('#mfP', el); if (c) Charts.donut(c, pi, { size: 120 });
    bindHeatCard(el, 'mfTm', rows, 'mf');
    bindMigNotice(el);
    $$('[data-mfplatbar]', el).forEach(n => { n.onclick = () => { const k = n.getAttribute('data-mfplatbar'); mfFilter.plat = mfFilter.plat === k ? '' : k; render(true); }; });
    $$('[data-mfh]', el).forEach(b => { b.onclick = () => { const k = b.getAttribute('data-mfh'); mfHubActive = (mfHubActive === k && k !== 'all') ? 'all' : k; render(true); }; });
    $$('[data-mfh-filt]', el).forEach(b => { b.onclick = () => { const k = b.getAttribute('data-mfh-filt'), v = b.getAttribute('data-mfh-val'); if (mfHubFilter.kind === k && mfHubFilter.value === v) mfHubFilter = { kind: '', value: '' }; else mfHubFilter = { kind: k, value: v }; render(true); }; });
    $$('[data-mfh-open]', el).forEach(b => { b.onclick = () => { if (typeof openStockSheet === 'function') openStockSheet(b.getAttribute('data-mfh-open')); }; });
    const clr = $('#mfHubClr', el); if (clr) clr.onclick = () => { mfHubFilter = { kind: '', value: '' }; render(true); };
    const rbtn = $('#mfHubRateBtn', el); if (rbtn) rbtn.onclick = () => { toast('Rating funds against peers…'); if (typeof ensureMfStars === 'function') ensureMfStars(true); };
    const sinp = $('#mfHubSearchInp', el);
    const sres = $('#mfHubSearchRes', el);
    if (sinp && sres && window.MFLIST) {
      let st = 0;
      const runS = () => {
        const q = String(sinp.value || '').trim();
        if (q.length < 2) { sres.innerHTML = '<p class="hint">Type at least 2 characters to search AMFI schemes.</p>'; return; }
        sres.innerHTML = '<p class="hint">Searching…</p>';
        MFLIST.search(q, 24).then(list => {
          if (!list.length) { sres.innerHTML = `<p class="hint">No scheme found for "${esc(q)}".</p>`; return; }
          sres.innerHTML = list.map(o => `<div class="mfh-srow"><div class="grow"><b>${esc(o.schemeName)}</b><small class="muted">AMFI ${esc(o.schemeCode)}${o.isin ? ' · ' + esc(o.isin) : ''}</small></div><button type="button" class="btn sm ghost" data-mfadd="${esc(o.schemeCode)}" data-mfname="${esc(o.schemeName)}">+ Add</button></div>`).join('');
          $$('[data-mfadd]', sres).forEach(ab => {
            ab.onclick = () => {
              if (typeof openForm === 'function') openForm('mf', { id: C.uid(), type: 'mf', memberId: defaultFolderId(), source: 'Manual', schemeCode: ab.getAttribute('data-mfadd'), name: ab.getAttribute('data-mfname') }, { isNew: true });
            };
          });
        }).catch(() => { sres.innerHTML = '<p class="hint">Could not load AMFI scheme list.</p>'; });
      };
      sinp.addEventListener('input', () => { clearTimeout(st); st = setTimeout(runS, 140); });
      setTimeout(() => { try { sinp.focus(); } catch (e) { } }, 60);
    }
    if (mfHubFilter.kind && mfHubFilter.value) {
      const keepIds = {};
      rows.forEach(r => { keepIds[r.id] = 1; });
      $$('[data-id]', el).forEach(n => {
        if (!keepIds[n.getAttribute('data-id')]) n.hidden = true;
      });
    }
  } });
  ensureMfRefs(); ensureMfCodes();
  setTimeout(() => { if (tab === 'mfs') ensureMfStars(); }, 1200); // 2.20.0: star ratings, behind the NAV refresh
}
