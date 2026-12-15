/* MarketPulse Pro · fill a holding's ISIN from the exchange list (js/stocklist.js), 6.77
 *
 * Why: the Screener and the fundamentals read a company by ISIN. A broker CSV has no ISIN column, so an import used to
 * leave every holding without one and the Screener had nothing to work on.
 *
 * Rules:
 *  - the list is the one that already ships with the app (data/stock-list.json) and refreshes weekly, so this needs no
 *    network of its own and works on a phone with no signal;
 *  - a match is exact on the NSE symbol, the BSE ticker, the BSE scrip code or an ISIN - never on a name, never fuzzy;
 *  - one exact match is written; no match or two different companies is left blank, and the holding says why.
 */
'use strict';
var ISIN_JOB = null;

function isinMissing() {
  return (S.holdings || []).filter(h => { return (h.type === 'stock' || h.type === 'other') && !C.isIsin(String(h.isin || '')); });
}

// one holding -> { isin, why }. Never guesses.
function isinForHolding(SL, h) {
  if (!SL || !h) return { isin: '', why: 'noList' };
  const tries = [];
  const sym = C.normIsinSym(h.symbol);
  if (sym) tries.push(sym);
  if (h.bseCode) tries.push(String(h.bseCode).trim());
  const tick = C.normIsinSym(h.symbol);
  if (tick && tick !== sym) tries.push(tick);
  const found = [];
  tries.forEach(k => {
    const c = SL.info(k);
    if (c && /^IN[A-Z0-9]{9}\d$/.test(String(c.isin || '')) && found.indexOf(c.isin) < 0) found.push(c.isin);
  });
  if (found.length === 1) return { isin: found[0], why: '' };
  if (found.length > 1) return { isin: '', why: 'ambiguous' };
  return { isin: '', why: (tries.length ? 'noMatch' : 'noSymbol') };
}

function isinApply(SL, opts) {
  opts = opts || {};
  const list = isinMissing();
  if (!list.length) return { filled: 0, left: 0, rows: [] };
  let filled = 0;
  const left = [];
  doChange('Fill ISINs', () => {
    list.forEach(h => {
      const r = isinForHolding(SL, h);
      if (r.isin) { h.isin = r.isin; delete h.isinWhy; filled++; }
      else { h.isinWhy = r.why; left.push(h); }
    });
  }, (filled ? `ISIN filled for ${filled} holding${(filled === 1 ? '' : 's')}` : 'No ISIN could be matched') + (left.length ? ` · ${left.length} left blank` : ''));
  return { filled: filled, left: left.length, rows: left };
}

// runs after an import (and from the Holdings button). quiet: no toast while it loads.
function fillIsinsFlow(opts) {
  opts = opts || {};
  if (ISIN_JOB) return ISIN_JOB;
  const list = isinMissing();
  if (!list.length) { if (!opts.quiet) toast('Every holding already has an ISIN'); return Promise.resolve({ filled: 0, left: 0, rows: [] }); }
  if (!window.StockList || !window.StockList.load) { if (!opts.quiet) toast('The exchange list is not available on this build'); return Promise.resolve({ filled: 0, left: list.length, rows: [] }); }
  if (!opts.quiet) toast(`Looking up ISINs for ${list.length} holding${(list.length === 1 ? '' : 's')}…`);
  ISIN_JOB = window.StockList.load().then(SL => {
    const res = isinApply(SL, opts);
    ISIN_JOB = null;
    if (opts.report !== false) {
      if (res.filled && res.left) toast(`ISIN filled for ${res.filled} · ${res.left} left blank (the holding says why)`);
      else if (!res.filled && res.left) toast(`${res.left} holding${(res.left === 1 ? '' : 's')} could not be matched to an exchange listing`);
    }
    return res;
  }).catch(e => {
    ISIN_JOB = null;
    if (!opts.quiet) toast('Could not read the exchange list: ' + ((e && e.message) || 'no connection'));
    return { filled: 0, left: list.length, rows: [], error: true };
  });
  return ISIN_JOB;
}

// ---------------- 7.67: the ISIN fix he ticks himself ----------------
// "Isin ke liye ek update dal do jis me me select karu ke yes or no. Tick" (15 Dec 2026).
// One rule: the exchange record decides. A row the list cannot confirm is shown with the reason and gets no tick,
// and nothing on any row changes until he ticks it and presses Apply.
function isinFixRows(SL) {
  const out = [];
  (S.holdings || []).forEach(h => {
    if (!h || (h.type !== 'stock' && h.type !== 'other')) return;
    if (typeof C.isDebt === 'function' && C.isDebt(h)) return;      // SGBs and bonds are not in the equity list
    const sym = C.cleanSymbol(h.symbol);
    if (!sym || C.isIsin(sym)) return;                              // an ISIN in the symbol field: the symbol repair owns that row
    const rowIsin = String(h.isin || '').trim().toUpperCase();
    const isinOk = C.isIsin(rowIsin);
    const keys = [sym];
    if (h.bseCode) keys.push(String(h.bseCode).trim());
    const cands = [];
    keys.forEach(k => {
      const c = SL.info(k);
      if (c && C.isIsin(c.isin) && !cands.some(x => { return x.isin === c.isin; })) cands.push(c);
    });
    const byIsin = isinOk ? SL.info(rowIsin) : null;
    const row = { id: h.id, symbol: sym, name: h.name || '', member: (member(h.memberId) || {}).name || '', isin: rowIsin, target: '', canFix: false, note: '' };
    if (cands.length > 1) { row.note = 'two exchange records match this symbol (' + cands.map(c => { return c.isin; }).join(', ') + ') - not offered'; out.push(row); return; }
    const rec = cands[0] || null;
    if (!rec) {
      row.note = byIsin
        ? 'ISIN ' + rowIsin + ' belongs to ' + (byIsin.name || byIsin.nse) + (byIsin.nse ? ' (' + byIsin.nse + ')' : '') + ', a different company. The exchange list has no record for ' + sym + ' (suspended, delisted, or not an NSE/BSE equity), so there is nothing to apply - clear the ISIN on the row if it is the wrong one.'
        : 'not in the exchange list, so its ISIN cannot be checked';
      out.push(row); return;
    }
    if (!isinOk) {
      row.canFix = true; row.target = rec.isin;
      row.note = 'no ISIN on the row; the exchange record for ' + sym + ' is ' + rec.isin + (rec.name ? ' (' + rec.name + ')' : '');
      out.push(row); return;
    }
    if (rec.isin === rowIsin) return;                               // already right
    if (byIsin && byIsin.nse && byIsin.nse !== sym) {
      row.canFix = true; row.target = rec.isin;
      row.note = 'ISIN ' + rowIsin + ' belongs to ' + (byIsin.name || byIsin.nse) + ' (' + byIsin.nse + '); the exchange record for ' + sym + ' is ' + rec.isin + (rec.name ? ' (' + rec.name + ')' : '');
      out.push(row); return;
    }
    if (!byIsin) {
      row.canFix = true; row.target = rec.isin;
      row.note = 'ISIN ' + rowIsin + ' is not in the exchange list; the record for ' + sym + ' is ' + rec.isin;
      out.push(row); return;
    }
    row.note = 'the ISIN is a real listing under ' + sym + ', but the exchange record differs (' + rec.isin + ') - not offered';
    out.push(row);
  });
  return out;
}

function showIsinFixSheet(rows) {
  const fixable = rows.filter(r => { return r.canFix; });
  const picks = {};
  openSheet('Fix ISINs', body => {
    const draw = () => {
      const n = fixable.filter(r => { return picks[r.id]; }).length;
      let x = `<div class="card soft"><b>${rows.length} holding${(rows.length === 1 ? '' : 's')} need${(rows.length === 1 ? 's' : '')} an ISIN look</b>`
        + `<div class="hint">${(n ? `<b>${n}</b> will take the exchange record's ISIN and <b>${(rows.length - n)}</b> will stay as ${(rows.length - n === 1 ? 'it is' : 'they are')}.` : `<b>All ${rows.length} are set to stay as they are</b>, so nothing will change.`)} Tick a row and press Apply. A row you leave unticked stays exactly as it is.</div>`
        + (fixable.length ? `<div class="row gap"><button class="btn sm ghost" id="if_all" type="button">Tick all ${fixable.length}</button><button class="btn sm ghost" id="if_none" type="button">Untick all</button></div>` : '') + '</div>';
      x += fixable.map(r => `<label class="row check-row" style="align-items:flex-start;margin:6px 0"><input type="checkbox" data-fix="${esc(r.id)}"${(picks[r.id] ? ' checked' : '')}> <span><b>${esc(r.symbol)}</b>${(r.name ? ' · ' + esc(r.name) : '')}${(r.member ? ` <small class="muted">· ${esc(r.member)}</small>` : '')}<br><small class="muted">${esc(r.note)}</small></span></label>`).join('');
      const stuck = rows.filter(r => { return !r.canFix; });
      if (stuck.length) x += `<div class="section-title" style="margin-top:14px">Not offered (${stuck.length})</div>` + stuck.map(r => `<div class="list-item"><div class="grow"><div class="li-title">${esc(r.symbol)}${(r.name ? ' · ' + esc(r.name) : '')}</div><div class="li-sub">${esc(r.note)}</div></div></div>`).join('');
      x += `<div class="sticky-save row"><button class="btn ghost grow" id="if_cancel" type="button">Cancel</button><button class="btn grow" id="if_apply" type="button"${(n ? '' : ' disabled')}>${(n ? `Apply (changes ${n}, keeps ${(rows.length - n)})` : `Apply (keeps ${rows.length} as ${(rows.length === 1 ? 'it is' : 'they are')})`)}</button></div>`;
      body.innerHTML = x;
      $$('[data-fix]', body).forEach(c => { c.onchange = () => { picks[c.getAttribute('data-fix')] = c.checked; draw(); }; });
      const a = $('#if_all', body); if (a) a.onclick = () => { fixable.forEach(r => { picks[r.id] = 1; }); draw(); };
      const u = $('#if_none', body); if (u) u.onclick = () => { fixable.forEach(r => { picks[r.id] = 0; }); draw(); };
      $('#if_cancel', body).onclick = () => { closeTop(); };
      $('#if_apply', body).onclick = () => {
        const list = fixable.filter(r => { return picks[r.id]; });
        if (!list.length) return;
        doChange('Fix ISINs', () => {
          list.forEach(r => {
            const h = (S.holdings || []).filter(x => { return x.id === r.id; })[0];
            if (!h) return;
            h.isin = r.target; delete h.isinWhy;
          });
        }, `ISIN changed on ${list.length} holding${(list.length === 1 ? '' : 's')}`);
        closeTop();
      };
    };
    draw();
  }, '', { size: 'form' });
}

// Entry point for Audit data, the warning card and the Holdings button.
function openIsinFix() {
  if (!window.StockList || !window.StockList.load) { toast('The exchange list is not available on this build'); return; }
  toast('Checking every holding against the exchange list…');
  window.StockList.load().then(SL => {
    const rows = isinFixRows(SL);
    if (!rows.length) { toast('Every holding\'s ISIN matches the exchange record'); return; }
    showIsinFixSheet(rows);
  }).catch(e => { toast('Could not read the exchange list: ' + ((e && e.message) || 'no connection')); });
}
