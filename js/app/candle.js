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
  CS.COMBOS.forEach(x => { names[x[0]] = x[2]; }); CS.WARNS.forEach(x => { names[x[0]] = '⚠ ' + x[1]; });
  Signals.CANDLES.forEach(x => { names[x.k] = x.name; });
  const base = D.rows.filter(r => (!CND.ex || r.x === CND.ex) && (!CND.liquid || r.to >= 0.5));
  const is = (r, p) => p === 'warn' ? r.warn.length : p ? r.hit.includes(p) : r.hit.length && !r.warn.length;
  const chip = (attr, val, on, label) => `<button type="button" class="chip${on ? ' active on' : ''}" ${attr}="${val}">${label}</button>`;
  const q = CND.q.toUpperCase();
  const rows = base.filter(r => is(r, CND.pick) && (!q || (r.s + ' ' + r.n).toUpperCase().includes(q)));
  const rule = CS.COMBOS.find(x => x[0] === CND.pick);
  el.innerHTML = `<div class="card"><h3>🕯️ Candle combinations</h3><p class="hint">Close of ${esc(D.asOf)} · ${D.scanned} shares · ${D.above50}% above 50 EMA${D.above50 < 40 ? ' (weak market: breakouts fail more)' : ''}${D.bse ? '' : ' · BSE file not received'}. A screen, not advice.</p>
    <div class="chips">${chip('data-p', '', !CND.pick, 'Best ranked')}${CS.COMBOS.map(x => chip('data-p', x[0], CND.pick === x[0], `${x[2]} (${base.filter(r => is(r, x[0])).length})`)).join('')}${chip('data-p', 'warn', CND.pick === 'warn', `⚠ Avoid (${base.filter(r => is(r, 'warn')).length})`)}</div>
    <div class="chips">${['', 'NSE', 'BSE'].map(x => chip('data-x', x, CND.ex === x, x || 'All')).join('')}${chip('data-l', 1, CND.liquid, '₹50 lakh+ a day')}</div>
    <input id="cndQ" placeholder="Find a share, press Enter" value="${esc(CND.q)}">${rule ? `<p class="hint">${rule[3]}</p>` : ''}</div>
    <div class="card">${rows.slice(0, 100).map(r => `<div style="padding:8px 0;border-bottom:1px solid rgba(128,128,128,.25)"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(r.s)} <small class="muted">${r.x}</small></b><span>₹${r.c} <span class="${r.ch >= 0 ? 'gain' : 'loss'}">${r.ch}%</span></span></div>
      <div class="hint">${r.hit.concat(r.warn).map(k => names[k]).join(' + ')}</div><div class="hint">Vol ${r.vr}x${r.dp ? ` · Delivery ${r.dp}%` : ''} · Candle: ${r.k.map(k => names[k]).join(', ') || '—'}${r.hit.length ? ` · Stop ref ₹${r.st}` : ''}</div></div>`).join('') || '<div class="muted">No share matches today.</div>'}${rows.length > 100 ? `<p class="hint">Showing 100 of ${rows.length}.</p>` : ''}</div>`;
  el.querySelectorAll('[data-p],[data-x],[data-l]').forEach(b => { b.onclick = () => { const s = b.dataset; if (s.p !== undefined) CND.pick = s.p; else if (s.x !== undefined) CND.ex = s.x; else CND.liquid = !CND.liquid; renderCandle(el); }; });
  el.querySelector('#cndQ').onchange = e => { CND.q = e.target.value; renderCandle(el); };
}
