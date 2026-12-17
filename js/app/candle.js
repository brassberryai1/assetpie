/* Market › Candle: shows the daily whole-market scan (data/nse/candles.json). */
var CND = { d: null, err: '', pick: '', ex: '', liquid: true, q: '' };
function renderCandle(el) {
  if (!CND.d) {
    el.innerHTML = `<div class="card"><div class="muted">${CND.err || 'Loading market scan…'}</div></div>`;
    if (!CND.err) fetch(`data/nse/candles.json?t=${Date.now()}`, { cache: 'no-store' }).then(r => { if (!r.ok) throw 0; return r.json(); })
      .then(d => { CND.d = d; }, () => { CND.err = 'No scan yet. In GitHub, run Actions › Candle scan once.'; }).then(() => { if (tab === 'candle') renderCandle(el); });
    return;
  }
  const D = CND.d, CS = window.CandleScan, names = {};
  // what the benchmark itself says, so an empty weekly list is never read as "no share qualifies"
  const B = D.bench || {};
  const benchLine = !B.weeks ? (B.missing ? 'Benchmark unavailable: ' + B.missing + '.' : 'Benchmark unavailable: this file was written before the index was added. Run the scan again.')
    : !B.aligned ? 'Benchmark unavailable for the period: Smallcap 250 is current only to the week of ' + B.week + ', the shares to the week of ' + B.shareWeek + '.'
      : B.chg8 > 2 ? 'Not in play today: Smallcap 250 is up ' + B.chg8 + '% over the last 8 weeks, and this setup needs it falling or choppy (2% or less).'
        : 'In play: Smallcap 250 ' + (B.chg8 >= 0 ? '+' : '') + B.chg8 + '% over 8 weeks, so the index is falling or choppy.';
  CS.COMBOS.forEach(x => { names[x[0]] = x[2]; }); CS.WARNS.forEach(x => { names[x[0]] = '⚠ ' + x[1]; });
  Signals.CANDLES.forEach(x => { names[x.k] = x.name; });
  const base = D.rows.filter(r => (!CND.ex || r.x === CND.ex) && (!CND.liquid || r.to >= 0.5));
  const is = (r, p) => p === 'warn' ? r.warn.length : p ? r.hit.includes(p) : r.hit.length && !r.warn.length;
  const chip = (attr, val, on, label) => `<button type="button" class="chip${on ? ' active on' : ''}" ${attr}="${val}">${label}</button>`;
  const q = CND.q.toUpperCase();
  const rows = base.filter(r => is(r, CND.pick) && (!q || (r.s + ' ' + r.n).toUpperCase().includes(q)));
  const rule = CS.COMBOS.find(x => x[0] === CND.pick);
  el.innerHTML = `<div class="card"><h3>🕯️ Candle combinations</h3><p class="hint">Close of ${esc(D.asOf)} · ${D.scanned} shares · ${D.above50}% above 50 EMA${D.above50 < 40 ? ' (weak market: breakouts fail more)' : ''}${D.bse ? '' : ' · BSE file not received'}.${CND.pick === 'wkrs' ? ' ' + esc(benchLine) : ''} A screen, not advice.</p>
    <div class="chips">${chip('data-p', '', !CND.pick, 'Best ranked')}${CS.COMBOS.map(x => chip('data-p', x[0], CND.pick === x[0], `${x[2]} (${base.filter(r => is(r, x[0])).length})`)).join('')}${chip('data-p', 'warn', CND.pick === 'warn', `⚠ Avoid (${base.filter(r => is(r, 'warn')).length})`)}</div>
    <div class="chips">${['', 'NSE', 'BSE'].map(x => chip('data-x', x, CND.ex === x, x || 'All')).join('')}${chip('data-l', 1, CND.liquid, '₹50 lakh+ a day')}</div>
    <input id="cndQ" placeholder="Find a share, press Enter" value="${esc(CND.q)}">${rule ? `<p class="hint">${rule[3]}</p>` : ''}</div>
    <div class="card">${rows.slice(0, 100).map(r => `<div style="padding:8px 0;border-bottom:1px solid rgba(128,128,128,.25)"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(r.s)} <small class="muted">${r.x}</small></b><span>₹${r.c} <span class="${r.ch >= 0 ? 'gain' : 'loss'}">${r.ch}%</span></span></div>
      <div class="hint">${r.hit.concat(r.warn).map(k => names[k]).join(' + ')}</div><div class="hint">Vol ${r.vr}x${r.dp ? ` · Delivery ${r.dp}% on ${esc(D.asOf)}` : ''} · Candle: ${r.k.map(k => names[k]).join(', ') || '—'}${r.hit.length ? ` · Stop ref ₹${r.st}` : ''}</div></div>`).join('') || `<div class="muted">No share matches today.${CND.pick === 'wkrs' ? ' ' + esc(benchLine) : ''}</div>`}${rows.length > 100 ? `<p class="hint">Showing 100 of ${rows.length}.</p>` : ''}</div>`;
  el.querySelectorAll('[data-p],[data-x],[data-l]').forEach(b => { b.onclick = () => { const s = b.dataset; if (s.p !== undefined) CND.pick = s.p; else if (s.x !== undefined) CND.ex = s.x; else CND.liquid = !CND.liquid; renderCandle(el); }; });
  el.querySelector('#cndQ').onchange = e => { CND.q = e.target.value; renderCandle(el); };
}
