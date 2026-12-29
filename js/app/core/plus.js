/* MarketPulse Pro · 4.29: portfolio health card, dividend calendar and the backup reminder on Home. On demand (group 'plus').
 * Pure maths lives in js/health.js (Health.concentration / Health.upcomingDividends) so it is tested in Node. */
'use strict';
const HEALTH_ICON = { high: '🔴', warn: '🟠', ok: '🟢', '': '🟢' };
function plusRows(rows) { return rows || C.summarize(S, ctx(), scopeOpts()).rows; }
function plusSector(r) {
  if (!r.h || r.h.type !== 'stock') return '';
  const s = sectorOf(C.yahooSymbol(r.h.symbol, r.h.exchange), r.h.symbol, r.h);
  return s && s.sector ? s.sector : '';
}
function plusHealth(rows) {
  return Health.concentration(plusRows(rows), { sectorOf: plusSector, label: r => { return r.h.type === 'stock' ? C.stockLabel(r.h) : (r.h.name || 'Fund'); } });
}
function lastBackupAt() { try { return +localStorage.getItem('fp_last_backup') || 0; } catch (e) { return 0; } }
function dayWordFor(ms) { return new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }); }
function healthCardHtml(hl) {
  if (!hl.total) return '';
  const top = hl.names.slice(0, 3).map(n => { return `${esc(n.label)} ${n.pct.toFixed(0)}%`; }).join(' · ');
  const w = hl.warnings.slice(0, 2).map(x => { return `<div class="li-sub">${HEALTH_ICON[x.level]} ${esc(x.text)}</div>`; }).join('');
  return `<div class="card tap plus-health" data-plus="health" role="button" tabindex="0"><h3>Portfolio health <span class="badge ${hl.level === 'ok' ? '' : (hl.level === 'high' ? 'neg' : 'warn')}">${hl.level === 'ok' ? 'balanced' : (hl.level === 'high' ? 'too concentrated' : 'check')}</span></h3>${w || '<div class="li-sub">🟢 No single stock, sector or asset class is unusually large.</div>'}<div class="muted small mt">Biggest: ${top || '—'}</div></div>`;
}
function divCardHtml(dv) {
  if (!dv.items.length) return `<div class="card tap" data-plus="divcal" role="button" tabindex="0"><h3>Dividend calendar</h3><div class="muted small">No dividend ex-dates for your stocks in the next 90 days.</div></div>`;
  const rows = dv.items.slice(0, 3).map(i => { return `<div class="li-sub">💰 <b>${esc(i.sym)}</b> · ex-date ${dayWordFor(i.date)} · ${isFinite(i.perShare) ? C.fmtINR(i.perShare, 2) + '/share' : 'amount not announced'}${isFinite(i.amount) ? ` · you get about <b>${C.fmtINR(i.amount, 0)}</b>` : ''}</div>`; }).join('');
  return `<div class="card tap" data-plus="divcal" role="button" tabindex="0"><h3>Dividend calendar <span class="badge">${dv.items.length} coming</span></h3>${rows}${dv.total > 0 ? `<div class="muted small mt">About ${C.fmtINR(dv.total, 0)} in the next 90 days · tap for the full list</div>` : ''}</div>`;
}
function homePlus(rows) {
  const slot = $('#plusSlot'); if (!slot) return;
  const hl = plusHealth(rows);
  const dv = CACHE.events ? Health.upcomingDividends(S.holdings, evList(), Date.now(), 90) : null;
  const lb = lastBackupAt(), age = lb ? Math.floor((Date.now() - lb) / 86400000) : Infinity;
  let x = healthCardHtml(hl);
  x += dv ? divCardHtml(dv) : '<div class="card tap" data-plus="divcal" role="button" tabindex="0"><h3>Dividend calendar</h3><div class="muted small">Tap to load the NSE calendar for your stocks.</div></div>';
  if (S.holdings.length && age > 30) x += `<div class="card tap" data-plus="backup" role="button" tabindex="0"><h3>💾 Back up your data</h3><div class="muted small">${lb ? `Last backup ${age} days ago.` : 'No backup saved from this phone yet.'} One tap saves everything to a file you can restore on a new phone.</div></div>`;
  slot.innerHTML = x; slot.hidden = false;
  $$('[data-plus]', slot).forEach(n => {
    const go = () => { const k = n.getAttribute('data-plus'); if (k === 'health') openHealth(); else if (k === 'divcal') openDivCal(); else openBackup(); };
    n.onclick = go; n.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
  });
}
function openHealth() {
  openSheet('Portfolio health', body => {
    const hl = plusHealth();
    if (!hl.total) { body.innerHTML = '<p class="hint">Add holdings to see how your money is spread.</p>'; return; }
    const bar = (label, pct, lim) => { const c = pct >= lim.high ? 'neg' : (pct >= lim.warn ? 'warn' : 'pos'); return `<div class="plus-bar"><div class="row between"><span>${esc(label)}</span><b>${pct.toFixed(1)}%</b></div><div class="prog"><i class="${c}" style="width:${Math.min(100, pct).toFixed(0)}%"></i></div></div>`; };
    let x = `<div class="card soft"><b>${HEALTH_ICON[hl.level]} ${hl.level === 'ok' ? 'Well spread' : 'Too much in one place'}</b><div class="hint">Warns when one name is over ${Health.LIMITS.name.warn}% of everything you hold, one sector is over ${Health.LIMITS.sector.warn}% of your stocks, or one asset class is over ${Health.LIMITS.cls.warn}%. It is a spread check, not investment advice.</div></div>`;
    if (hl.warnings.length) x += '<div class="card">' + hl.warnings.map(w => { return `<div class="ins ins-warn${w.level === 'high' ? ' plus-high' : ''}"><span class="ins-i">${HEALTH_ICON[w.level]}</span><div class="grow"><b>${esc(w.text)}</b></div></div>`; }).join('') + '</div>';
    x += '<div class="section-title">Biggest holdings</div><div class="card">' + hl.names.slice(0, 8).map(n => { return bar(n.label, n.pct, Health.LIMITS.name); }).join('') + '</div>';
    if (hl.sectors.length) x += '<div class="section-title">Sectors (of your stocks)</div><div class="card">' + hl.sectors.slice(0, 8).map(s => { return bar(s.name, s.pct, Health.LIMITS.sector); }).join('') + '</div>';
    x += '<div class="section-title">Asset classes</div><div class="card">' + hl.classes.map(k => { return bar(C.CLASS_LABEL[k.cls] || k.cls, k.pct, Health.LIMITS.cls); }).join('') + '</div>';
    body.innerHTML = x;
  });
}
function openDivCal() {
  openSheet('Dividend calendar', body => {
    function draw() {
      if (!CACHE.events) {
        body.innerHTML = '<div class="card soft"><b>Loading NSE calendar…</b><p class="hint">This takes a few seconds the first time.</p></div>';
        ensureEvents().then(() => { if (CACHE.events) draw(); else body.innerHTML = '<p class="hint">Could not load the NSE calendar right now. Try again in a minute.</p>'; }, () => { body.innerHTML = '<p class="hint">Could not load the NSE calendar right now. Try again in a minute.</p>'; });
        return;
      }
      const ids = scopeIds();
      const hs = ids ? S.holdings.filter(h => { return ids.indexOf(h.memberId) >= 0; }) : S.holdings;
      const dv = Health.upcomingDividends(hs, evList(), Date.now(), 90);
      let x = `<div class="card hero"><div class="lbl">Dividends coming · next 90 days</div><div class="big">${dv.total > 0 ? C.fmtINR(dv.total, 0) : '—'}</div><div class="hint" style="color:rgba(255,255,255,.85)">${dv.items.length} ex-date${dv.items.length === 1 ? '' : 's'} on stocks you hold. Estimated: quantity × announced dividend per share.</div></div>`;
      if (!dv.items.length) x += '<p class="hint">None of your NSE stocks have a dividend ex-date in the next 90 days.</p>';
      else x += '<div class="card">' + dv.items.map(i => {
        return `<div class="ev"><div class="ev-d"><b>${new Date(i.date).toLocaleDateString('en-IN', { day: 'numeric', timeZone: 'UTC' })}</b><span>${new Date(i.date).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' })}</span></div><div class="grow"><div class="li-title">${esc(i.sym)} · ${isFinite(i.perShare) ? C.fmtINR(i.perShare, 2) + ' per share' : 'amount not announced'}</div><div class="li-sub">${C.fmtNum(i.qty, 0)} shares${isFinite(i.amount) ? ` · about ${C.fmtINR(i.amount, 0)}` : ''} · buy before the ex-date to receive it</div></div></div>`;
      }).join('') + '</div>';
      x += '<p class="hint">Source: NSE corporate calendar. Ex-date is the first day the share trades without the dividend. Amounts can change until the company confirms.</p>';
      body.innerHTML = x;
    }
    draw();
  });
}
