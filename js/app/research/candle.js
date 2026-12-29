/* Market › Candle: the daily whole-market scan (data/nse/candles.json), plus a report on any single share (data/nse/candle-flags.json). */
var CND = { d: null, err: '', pick: '', ex: '', liquid: true, q: '', fl: null, busy: false, flErr: '', rep: '', ix: null, el: null };
function renderCandle(el) {
  CND.el = el;
  if (!CND.d) {
    el.innerHTML = `<div class="card"><div class="muted">${CND.err || 'Loading market scan…'}</div></div>`;
    if (!CND.err) fetch(`data/nse/candles.json?t=${Date.now()}`, { cache: 'no-store' }).then(r => { if (!r.ok) throw 0; return r.json(); })
      .then(d => { CND.d = d; }, () => { CND.err = 'No scan yet. In GitHub, run Actions › Candle scan once.'; }).then(() => { if (tab === 'candle') renderCandle(el); });
    return;
  }
  const D = CND.d, CS = window.CandleScan, chip = (attr, val, on, label) => `<button type="button" class="chip${on ? ' active on' : ''}" ${attr}="${val}">${label}</button>`;
  const base = D.rows.filter(r => (!CND.ex || r.x === CND.ex) && (!CND.liquid || r.to >= 0.5));
  const rule = CS.COMBOS.find(x => x[0] === CND.pick);
  el.innerHTML = `<div class="card"><h3>🕯️ Candle combinations</h3><p class="hint">Close of ${esc(D.asOf)} · ${D.scanned} shares · ${D.above50}% above 50 EMA${D.above50 < 40 ? ' (weak market: breakouts fail more)' : ''}${D.bse ? '' : ' · BSE file not received'}.${CND.pick === 'wkrs' ? ' ' + esc(benchLine(D)) : ''} A screen, not advice.</p>
    <div id="cndFilters"><div class="chips">${chip('data-p', '', !CND.pick, 'Best ranked')}${CS.COMBOS.map(x => chip('data-p', x[0], CND.pick === x[0], `${x[2]} (${base.filter(r => is(r, x[0])).length})`)).join('')}${chip('data-p', 'warn', CND.pick === 'warn', `⚠ Avoid (${base.filter(r => is(r, 'warn')).length})`)}</div>
    <div class="chips">${['', 'NSE', 'BSE'].map(x => chip('data-x', x, CND.ex === x, x || 'All')).join('')}${chip('data-l', 1, CND.liquid, '₹50 lakh+ a day')}</div></div>
    <input id="cndQ" placeholder="Any share: type a name, get its own report" value="${esc(CND.q)}">${rule ? `<p class="hint">${rule[3]}</p>` : ''}</div>
    <div id="cndBody"></div>`;
  el.querySelectorAll('[data-p],[data-x],[data-l]').forEach(b => { b.onclick = () => { const s = b.dataset; if (s.p !== undefined) CND.pick = s.p; else if (s.x !== undefined) CND.ex = s.x; else CND.liquid = !CND.liquid; CND.rep = ''; renderCandle(el); }; });
  el.querySelector('#cndQ').oninput = e => {
    CND.q = e.target.value;
    const m = cndMatches(CND.q);
    CND.rep = (m.length === 1 && CND.q.trim().length >= 3) ? m[0] : '';
    paintCandle();
  };
  cndFlags();
  cndLoadList();
  paintCandle();
}
// what the benchmark itself says, so an empty weekly list is never read as "no share qualifies"
function benchLine(D) {
  const B = (D && D.bench) || {};
  return !B.weeks ? (B.missing ? 'Benchmark unavailable: ' + B.missing + '.' : 'Benchmark unavailable: this file was written before the index was added. Run the scan again.')
    : !B.aligned ? 'Benchmark unavailable for the period: Smallcap 250 is current only to the week of ' + B.week + ', the shares to the week of ' + B.shareWeek + '.'
      : B.chg8 > 2 ? 'Not in play today: Smallcap 250 is up ' + B.chg8 + '% over the last 8 weeks, and this setup needs it falling or choppy (2% or less).'
        : 'In play: Smallcap 250 ' + (B.chg8 >= 0 ? '+' : '') + B.chg8 + '% over 8 weeks, so the index is falling or choppy.';
}
function is(r, p) { return p === 'warn' ? r.warn.length : p ? r.hit.includes(p) : r.hit.length && !r.warn.length; }
// the per-share flags: fetched once, the first time he searches, so the screen itself stays light
function cndFlags() {
  if (CND.fl || CND.busy) return;
  CND.busy = true;
  fetch(`data/nse/candle-flags.json?t=${Date.now()}`, { cache: 'no-store' }).then(r => { if (!r.ok) throw 0; return r.json(); })
    .then(d => { CND.fl = d; CND.flErr = ''; }, () => { CND.flErr = 'Share reports are not in this scan yet. In GitHub, run Actions › Candle scan once.'; })
    .then(() => {
      CND.busy = false;
      const m = cndMatches(CND.q);   // he may have typed the name before the file arrived
      if (!CND.rep && m.length === 1 && CND.q.trim().length >= 3) CND.rep = m[0];
      if (tab === 'candle') paintCandle();
    });
}
// names and BSE tickers for every listed share come from the app's own stock list, so the scan file carries no names
function cndIndex() {
  if (CND.ix) return CND.ix;
  const ix = {};
  const byT = {};
  try { (window.StockList && StockList.allRows() ? StockList.allRows() : []).forEach(r => { if (r[0]) ix['N:' + r[0]] = { n: r[1] || r[0], s: r[0] }; if (r[2]) { ix['B:' + r[2]] = { n: r[1] || (r[4] || r[3]), s: r[4] || r[3] || '' }; byT['B:' + String(r[4] || r[3] || '').toUpperCase()] = 'B:' + r[2]; } }); } catch (e) { /* no list: the symbol is enough */ }
  CND.ixT = byT;
  CND.ix = ix;
  return ix;
}
function cndLoadList() {
  if (!window.StockList || CND.ix) return;
  try { StockList.load().then(() => { CND.ix = null; cndIndex(); if (tab === 'candle') paintCandle(); }); } catch (e) { /* older build: symbols only */ }
}
function cndMatches(q) {
  const Q = String(q || '').trim().toUpperCase();
  if (!Q || !CND.fl) return [];
  const ix = cndIndex(), sh = CND.fl.shares, out = [], seen = {};
  const add = k => { if (k && sh[k] && !seen[k]) { seen[k] = 1; out.push(k); } };
  Object.keys(sh).forEach(k => { const t = (ix[k] && ix[k].s) || k.slice(2); if (t.toUpperCase() === Q) add(k); });
  Object.keys(sh).forEach(k => { const t = (ix[k] && ix[k].s) || k.slice(2); if (t.toUpperCase().indexOf(Q) === 0 && t.toUpperCase() !== Q) add(k); });
  Object.keys(sh).forEach(k => { const n = (ix[k] && ix[k].n) || ''; if (n && n.toUpperCase().indexOf(Q) >= 0) add(k); });
  return out;
}
function paintCandle() {
  const el = CND.el, box = el && el.querySelector('#cndBody');
  if (!box || !CND.d) return;
  const f = el.querySelector('#cndFilters');
  if (f) f.style.display = CND.rep ? 'none' : '';
  box.innerHTML = CND.rep ? cndReport(CND.rep) : cndList();
  box.querySelectorAll('[data-rep]').forEach(b => { b.onclick = () => { CND.rep = b.dataset.rep; paintCandle(); }; });
  const back = box.querySelector('[data-back]');
  if (back) back.onclick = () => { CND.rep = ''; paintCandle(); };
}
function cndList() {
  const D = CND.d, CS = window.CandleScan, names = {};
  CS.COMBOS.forEach(x => { names[x[0]] = x[2]; }); CS.WARNS.forEach(x => { names[x[0]] = '⚠ ' + x[1]; });
  Signals.CANDLES.forEach(x => { names[x.k] = x.name; });
  const base = D.rows.filter(r => (!CND.ex || r.x === CND.ex) && (!CND.liquid || r.to >= 0.5));
  const q = CND.q.toUpperCase();
  const rows = base.filter(r => is(r, CND.pick) && (!q || (r.s + ' ' + r.n).toUpperCase().includes(q)));
  const hits = q ? cndMatches(CND.q).slice(0, 6) : [];
  const pick = hits.length ? `<div class="card"><h3>Share report</h3><p class="hint">Any share, whether it matched today or not.</p><div class="chips">${hits.map(k => `<button type="button" class="chip" data-rep="${esc(k)}">${esc(cndLabel(k))}</button>`).join('')}</div></div>` : '';
  return pick + `<div class="card"><p class="hint">Tap a name for its full report.</p>${rows.slice(0, 100).map(r => `<div${cndKeyOf(r.s, r.x) ? ` data-rep="${esc(cndKeyOf(r.s, r.x))}"` : ''} style="padding:8px 0;border-bottom:1px solid rgba(128,128,128,.25)${cndKeyOf(r.s, r.x) ? ';cursor:pointer' : ''}"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(r.s)} <small class="muted">${r.x}</small></b><span>₹${r.c} <span class="${r.ch >= 0 ? 'gain' : 'loss'}">${r.ch}%</span></span></div>
      <div class="hint">${r.hit.concat(r.warn).map(k => names[k]).join(' + ')}</div><div class="hint">Vol ${r.vr}x${r.dp ? ` · Delivery ${r.dp}% on ${esc(D.asOf)}` : ''} · Candle: ${r.k.map(k => names[k]).join(', ') || '—'}${r.hit.length ? ` · Stop ref ₹${r.st}` : ''}</div></div>`).join('') || `<div class="muted">${q && !hits.length ? esc(CND.q.trim().toUpperCase()) + ' is not in this scan. Bonds, ETFs and shares that did not trade today are not scanned.' : 'No share matches today.'}${CND.pick === 'wkrs' ? ' ' + esc(benchLine(D)) : ''}</div>`}${rows.length > 100 ? `<p class="hint">Showing 100 of ${rows.length}.</p>` : ''}</div>`;
}
function cndKeyOf(sym, ex) {
  if (ex === 'NSE') return 'N:' + sym;
  return (CND.ixT || {})['B:' + String(sym || '').toUpperCase()] || '';
}
function cndLabel(k) {
  const ix = cndIndex()[k] || {};
  return (ix.s || k.slice(2)) + (ix.n && ix.n !== (ix.s || '') ? ' · ' + ix.n : '');
}
// one share: all nine setups and all four warnings, yes or no, with the reason on the ones that fired
function cndReport(key) {
  const F = CND.fl, D = CND.d, CS = window.CandleScan;
  if (!F) return `<div class="card"><div class="muted">${CND.busy ? 'Loading share reports…' : (CND.flErr || 'Loading share reports…')}</div></div>`;
  // 7.85: the chips above are counted from candles.json and this report comes from candle-flags.json. If the two
  // files are from different sessions the same share would show a count and a report that disagree, so say it in one
  // line and do not show a report from the older file.
  if (F.asOf && D.asOf && String(F.asOf) !== String(D.asOf)) {
    return `<div class="card"><button type="button" class="chip" data-back="1">‹ All shares</button><p class="hint">This share's report is from ${esc(F.asOf)} and the counts above are from ${esc(D.asOf)}. They must be the same close - run Actions › Candle scan once and both will match.</p></div>`;
  }
  const r = F.shares[key];
  if (!r) return `<div class="card"><button type="button" class="chip" data-back="1">‹ All shares</button><p class="hint">${esc(cndLabel(key))} was not in this scan, so there is nothing to report. It may not have traded today.</p></div>`;
  const ix = cndIndex()[key] || {}, nm = ix.n || '', sym = ix.s || key.slice(2), ex = key.charAt(0) === 'N' ? 'NSE' : 'BSE';
  const H = r.h || [], W = r.w || [], Y = r.y || {}, B = D.bench || {};
  const bench = benchLine(D);
  const yes = k => H.includes(k) || W.includes(k);
  const row = (id, name, rule, warn) => {
    const on = yes(id), why = on ? (Y[id] || '') : '';
    let need = rule;
    if (id === 'wkrs' && !on) need = (!B.weeks || !B.aligned) ? bench : (B.chg8 > 2 ? bench : rule);
    return `<div style="padding:7px 0;border-bottom:1px solid rgba(128,128,128,.25)"><div style="display:flex;justify-content:space-between;gap:8px"><b>${warn ? '⚠ ' : ''}${esc(name)}</b><span class="${on ? (warn ? 'loss' : 'gain') : 'muted'}">${on ? 'Yes' : 'No'}</span></div><div class="hint">${esc(why || need)}</div></div>`;
  };
  const head = !H.length && !W.length ? 'No pattern today.'
    : !H.length ? `${W.length} warning${W.length > 1 ? 's' : ''} today, no setup.`
      : `${H.length} setup${H.length > 1 ? 's' : ''} today: ${H.map(k => (CS.COMBOS.find(x => x[0] === k) || [])[2] || k).join(', ')}${W.length ? ` · ⚠ ${W.map(k => (CS.WARNS.find(x => x[0] === k) || [])[1] || k).join(', ')}` : ''}`;
  const hist = (F.hist || {})[key] || {}, hd = Object.keys(hist).sort().reverse();
  const thin = r.t < 0.5 ? ' · under your ₹50 lakh a day filter' : '';
  return `<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><button type="button" class="chip" data-back="1">‹ All shares</button><span class="hint">Close of ${esc(F.asOf || D.asOf)}</span></div>
    <h3>🕯️ ${esc(sym)} <small class="muted">${ex}</small></h3>${nm && nm !== sym ? `<div class="hint">${esc(nm)}</div>` : ''}
    <div style="display:flex;justify-content:space-between;margin-top:4px"><b>₹${r.c}</b><span class="${r.ch >= 0 ? 'gain' : 'loss'}">${r.ch}%</span></div>
    <p class="hint"><b>${esc(head)}</b></p>
    <p class="hint">Vol ${r.v}x${r.d ? ` · Delivery ${r.d}% on ${esc(F.asOf || D.asOf)}` : ' · no delivery data on BSE'} · ₹${r.t} cr a day${thin} · Candle: ${(r.k || []).map(k => (Signals.CANDLES.find(x => x.k === k) || {}).name || k).join(', ') || '—'}${r.st ? ` · Stop ref ₹${r.st}` : ''}</p></div>
    <div class="card"><h3>Setups · ${H.length} of 9</h3>${CS.COMBOS.map(x => row(x[0], x[2], x[3], 0)).join('')}</div>
    <div class="card"><h3>Warnings · ${W.length} of 4</h3>${CS.WARNS.map(x => row(x[0], x[1], x[2], 1)).join('')}</div>
    <div class="card"><h3>Last 10 sessions</h3><p class="hint">The sessions this share traded, newest first.</p>${hd.length ? hd.map(d => `<div class="hint"><b>${esc(d)}</b> · ${hist[d].map(k => { const c0 = CS.COMBOS.find(x => x[0] === k), w0 = CS.WARNS.find(x => x[0] === k); return (w0 ? '⚠ ' : '') + esc(w0 ? w0[1] : (c0 ? c0[2] : k)); }).join(', ')}</div>`).join('') : `<p class="hint">Nothing fired in the last 10 sessions.</p>`}</div>`;
}
