/* MarketPulse Pro 6.48 · the big-round dial detail and the five class orbs.
 *
 * One view for every way in: a Home orb (EQ / MF / FD / GLD / ALL), an allocation pill, a legend row, or the
 * Stocks / Mutual funds / FDs tab. The view is drawn from the theme's own variables only, so an old theme shows its
 * own surface; the seven sculpted ids add their carved face in css/kits-6-47-sculpted.css.
 * No number is invented here: every figure comes from the same summary the screen behind it uses.
 */
'use strict';

var DIAL7 = ['hwgunmetal', 'hwcarboncyan', 'hwtitanium', 'hwobsidian', 'hwbronze', 'hwgunmetalmixed', 'hwcarboncyanmixed', 'hwtitaniummixed', 'hwobsidianmixed', 'hwbronzemixed', 'embersolar', 'kyotomatcha', 'graphitelime', 'midnightemerald', 'royalplum', 'satrana', 'olivecitron', 'pulsenavy', 'pulseemerald', 'pulsemidnight', 'pulsemaroon'];
// 6.49: the ring as his own sheet draws it - one fat closed track with a round-capped value arc lying on top of it,
// so the bare track shows in the gap between the two ends. One constant stroke width, matte, no bevel anywhere.
// pct is 0-100; the arc starts at 12 o'clock and runs clockwise.
function dialRingSvg(pct) {
  var g = Math.max(0, Math.min(100, Number(pct) || 0));
  var C = 2 * Math.PI * 43, dash = (g / 100) * C;
  // the gradient runs from the arc's first end to its last, so gold is at the start of the sweep and red at its end
  var a0 = 0, a1 = (g / 100) * 2 * Math.PI;
  var x1 = (50 + 50 * Math.cos(a0)).toFixed(2), y1 = (50 + 50 * Math.sin(a0)).toFixed(2);
  var x2 = (50 + 50 * Math.cos(a1)).toFixed(2), y2 = (50 + 50 * Math.sin(a1)).toFixed(2);
  return '<svg class="dring" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><defs>' +
    '<linearGradient id="dringG" gradientUnits="userSpaceOnUse" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '">' +
    '<stop class="s0" offset="0"/><stop class="s1" offset="1"/></linearGradient></defs>' +
    '<circle class="dring-track" cx="50" cy="50" r="43"/>' +
    '<circle class="dring-arc" cx="50" cy="50" r="43" stroke-dasharray="' + dash.toFixed(2) + ' ' + (C - dash).toFixed(2) + '"/>' +
    '</svg>';
}
window.dialRingSvg = dialRingSvg;

var DIAL_ORBS = [['', 'ALL', '\u25C9'], ['stock', 'EQ', '\u25B2'], ['mf', 'MF', '\u2263'], ['fd', 'FD', '\u25A4'], ['sgb', 'GLD', '\u25CF']];

/* 7.28: the ring and the class buttons name the class they are, and each button carries that class's own figure.
 * He said it himself: the ring read "All assets" over "100.0% of Rs 3.61 Cr" when it was the whole family, which says
 * nothing. A class ring now says its class name and its share of the family; the family ring says it is the family. */
var DIAL_NAME = { stock: 'Equities', mf: 'Mutual funds', fd: 'FDs', sgb: 'Gold' };
function dialClsName(k) { return DIAL_NAME[k] || viewClsLabel(k); }

// the class figures the buttons print: the same summary the dial behind them is drawn from, never a second reckoning
function dialOrbValues() {
  try {
    // 7.32: the buttons always print every class's own figure. With Equities chosen they read Mutual funds Rs 0, FDs Rs 0,
    // as if he had none - the class choice narrows the list, never these figures.
    const t = summarizeForRender(scopeOpts(''));
    return { total: t.value || 0, byClass: t.byClass || {} };
  } catch (e) { return null; }
}

function dial7() {
  try { return DIAL7.indexOf(String((S.settings && S.settings.theme) || '')) >= 0; } catch (e) { return false; }
}

// 6.55: the five Mixed hardware themes draw no corner button; the dial face itself is the door to the same sheet
var MIXED_THEMES = ['hwgunmetalmixed', 'hwcarboncyanmixed', 'hwtitaniummixed', 'hwobsidianmixed', 'hwbronzemixed'];
function dialMixedTheme() { try { return MIXED_THEMES.indexOf(String((S.settings && S.settings.theme) || '')) >= 0; } catch (e) { return false; } }

// the five orbs sit under the dial and are the dial's class selector: the chosen one stays sunk in its well
function dialOrbsHtml() {
  if (!dial7()) return '';
  const cur = clsFilter || '';
  const v = dialOrbValues();
  const tot = v && isFinite(v.total) ? v.total : 0;
  return `<div class="dial-orbs dial-orbs-fig" role="group" aria-label="Class for the dial">${DIAL_ORBS.map(o => {
    const on = cur === o[0];
    const val = o[0] ? ((v && v.byClass[o[0]]) || 0) : tot;
    const share = (tot > 0 && val > 0) ? Math.max(0, Math.min(100, val / tot * 100)) : 0;
    const col = o[0] ? (CLASS_COLOR[o[0]] || 'var(--accent)') : 'var(--accent)';
    const nm = o[0] ? dialClsName(o[0]) : 'All assets';
    const fig = tot > 0 ? C.fmtShort(val) : '\u2014';
    return `<button type="button" class="dial-orb dial-orb-fig${(on ? ' on' : '')}" data-dorb="${esc(o[0])}" aria-pressed="${on}">`
      + `<span class="dof-dot" style="--p:${share.toFixed(1)};--c:${col}"></span>`
      + `<span class="dof-txt"><b>${esc(nm)}</b><small>${esc(fig)}</small></span></button>`;
  }).join('')}</div>`;
}

// a sector / industry / person slice of the stocks in view, grouped the same way the Analysis screen groups them
function dialGroup(agg, kind) {
  const g = {}, list = [];
  (agg || []).forEach(a => {
    let s = null;
    try { s = sectorOf(a.ys, a.symbol); } catch (e) { s = null; }
    const k = s ? (kind === 'industry' ? (s.industry || s.sector) : s.sector) : 'Unclassified';
    let x = g[k];
    if (!x) { x = g[k] = { name: k, value: 0, invested: 0, pnl: 0, day: 0, items: [] }; list.push(x); }
    x.value += a.value || 0; x.invested += a.invested || 0; x.pnl += a.pnl || 0; x.day += a.dayChange || 0; x.items.push(a);
  });
  return list.sort((a, b) => { return b.value - a.value; });
}

function dialSliceStats(spec) {
  spec = spec || {};
  const all = summarizeForRender(scopeOpts('')); // 7.32: the family, whatever class is chosen
  const total = all.value || 0;
  const out = { label: 'All assets', value: total, day: all.dayChange || 0, pnl: all.pnl || 0, inv: all.invested || 0, total: total, rows: [] };
  const k = spec.kind === 'cls' ? ({ eq: 'stock', gld: 'sgb' }[spec.key] || spec.key || '') : null;
  if (spec.kind === 'cls') {
    const t = k ? summarizeForRender(scopeOpts(k)) : all;
    out.label = k ? dialClsName(k) : 'All assets';
    out.value = t.value || 0; out.day = t.dayChange || 0; out.pnl = t.pnl || 0; out.inv = t.invested || 0;
    out.rows = (t.rows || []).filter(r => { return (r.value || 0) > 0; }).sort((a, b) => { return b.value - a.value; }).slice(0, 10)
      .map(r => { return { label: r.label || r.name || '\u2014', sub: r.member || '', value: r.value || 0 }; });
  } else if (spec.kind === 'sector' || spec.kind === 'industry') {
    const agg = A.aggregateStocks(all.rows, CACHE.quotes, CACHE.stats).filter(a => { return a.value > 0; });
    const g = dialGroup(agg, spec.kind).filter(x => { return x.name === spec.key; })[0];
    if (g) {
      out.label = g.name; out.value = g.value; out.day = g.day || 0; out.pnl = g.pnl || 0; out.inv = g.invested || 0;
      out.rows = g.items.slice(0, 10).map(a => { return { label: a.label || a.symbol || '\u2014', sub: '', value: a.value || 0 }; });
    }
  } else if (spec.kind === 'person') {
    const p = (S.persons || []).filter(x => { return x.name === spec.key; })[0];
    if (p) {
      const t = personTotals(p.id), sp = classSplit(t);
      out.label = p.name; out.value = t.value || 0; out.day = t.dayChange || 0; out.pnl = t.pnl || 0; out.inv = t.invested || 0;
      out.rows = DIAL_ORBS.filter(o => { return o[0]; }).map(o => { return { label: viewClsLabel(o[0]), sub: '', value: sp[o[0]] || 0 }; })
        .filter(r => { return Math.abs(r.value) >= 1; }).sort((a, b) => { return b.value - a.value; });
    }
  }
  out.share = total ? out.value / total * 100 : NaN;
  out.dayPct = (out.value - out.day) ? out.day / (out.value - out.day) * 100 : NaN;
  return out;
}

// 7.28: a ring that is the whole family says so; every other ring says its share of the family, with the family's total
function shareTxt(s, whole) {
  if (!isFinite(s.share)) return 'no value yet';
  // only the ring that really is everything says so; a class that happens to be all of the family still prints its share
  if (whole) return 'the whole family \u00B7 ' + C.fmtShort(s.total);
  return s.share.toFixed(1) + '% of the family \u00B7 ' + C.fmtShort(s.total);
}

// the one big round dial: the arc is the slice's share of the whole
function openDialSlice(spec) {
  const s = dialSliceStats(spec);
  const pct = isFinite(s.share) ? Math.max(0, Math.min(100, s.share)) : 0;
  const key = spec && spec.kind === 'cls' ? (spec.key || '') : null;
  openSheet('\u25C9 ' + s.label, body => {
    const rows = s.rows.length
      ? s.rows.map(r => `<div><span class="dds-rn">${esc(r.label)}${(r.sub ? ` <small class="muted">${esc(r.sub)}</small>` : '')}</span><b>${C.fmtShort(r.value)}</b></div>`).join('')
      : '<div class="muted small">Nothing in this slice yet.</div>';
    body.innerHTML = `<div class="dds" style="--s:${pct.toFixed(1)}">
      <div class="dds-disc">${dialRingSvg(pct)}<div class="dds-face">
        <small class="dds-lbl">${esc(s.label)}</small>
        <b class="dds-val">${C.fmtShort(s.value)}</b>
        <span class="dds-share">${shareTxt(s, key === '')}</span>
        <span class="dds-day ${cls(s.day)}">${sgn(s.day, C.fmtShort)}${(isFinite(s.dayPct) ? ' (' + C.fmtPct(s.dayPct) + ')' : '')}</span>
        <small class="dds-sub">${esc(dayWord())} \u00B7 invested ${C.fmtShort(s.inv)}</small>
      </div></div>
      <div class="dds-rows">${rows}</div>
      ${(key !== null ? `<div class="row gap wrap mt"><button type="button" class="btn ghost sm" data-ddsf="1">Show only this in the list</button></div>` : '')}
    </div>`;
    const f = $('[data-ddsf]', body);
    if (f) f.onclick = () => { closeTop(); setClsFilter(key); };
  }, '', { size: 'form' });
}

// every way into the view, wired on each render that draws them
function bindDialOrbs(root) {
  const el = root || document;
  $$('[data-dorb]', el).forEach(b => {
    b.onclick = () => {
      const k = b.getAttribute('data-dorb');
      if ((clsFilter || '') === k) openDialSlice({ kind: 'cls', key: k });
      else setClsFilter(k);
    };
  });
  const ex = $('#ddExpand', el);
  if (ex) ex.onclick = e => { if (e) e.stopPropagation(); openDialSlice({ kind: 'cls', key: clsFilter || '' }); };
  // 6.55: in a Mixed theme the face itself opens the same slice; the orbs and cards stay outside .dial-disc, so their taps are untouched
  if (dialMixedTheme()) {
    const disc = $('.dial-disc', el);
    if (disc) {
      const open = e => { if (e) e.stopPropagation(); openDialSlice({ kind: 'cls', key: clsFilter || '' }); };
      disc.onclick = open;
      disc.onkeydown = e => { if (e && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(e); } };
    }
  }
}

function bindDialEntries(root) {
  const el = root || document;
  bindDialOrbs(el);
  // a pill on the allocation card opens that slice in the big dial (the sheet keeps the plain filter as a button);
  // themes outside the seven keep the pill doing exactly what it did before
  if (dial7()) {
    $$('.cls-chips[data-ccard="alloc"] [data-ccls]', el).forEach(b => {
      b.onclick = () => { openDialSlice({ kind: 'cls', key: b.getAttribute('data-ccls') || '' }); };
    });
  }
  // a legend row opens its own slice, when the card is grouped by something a slice can be built from
  const card = $('.alloc-card[data-lgkind]', el);
  if (card) {
    const kind = card.getAttribute('data-lgkind');
    if (kind === 'sector' || kind === 'industry' || kind === 'person') {
      $$('.legend > div', card).forEach(row => {
        const sp = row.querySelector('span');
        if (!sp) return;
        const nm = sp.textContent.trim();
        if (!nm) return;
        row.classList.add('lg-tap');
        row.setAttribute('role', 'button');
        row.setAttribute('tabindex', '0');
        row.onclick = () => { openDialSlice({ kind: kind, key: nm }); };
      });
    }
  }
  // the Stocks / Mutual funds / FDs screens get the same door, in the same row as their class chips
  if (dial7() && typeof oneClassTab === 'function' && oneClassTab(tab)) {
    const bar = $('.chips', el);
    if (bar && !bar.querySelector('.dial-tabbtn')) {
      const k = { stocks: 'stock', mfs: 'mf', fds: 'fd', sgbs: 'sgb', bonds: 'bond' }[tab] || '';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip sm dial-tabbtn';
      b.textContent = '\u25C9 Big dial';
      b.onclick = () => { openDialSlice({ kind: 'cls', key: k }); };
      bar.insertBefore(b, bar.firstChild);
    }
  }
}
