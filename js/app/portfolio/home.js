/* MarketPulse Pro · Home (dashboard): summary, report data (events, stats, shareholding), indices, sector / allocation, market cap, returns, heatmaps, hero banner
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// ---------------- dashboard ----------------
// 6.02: big round day P&L dial, shown only by Layout = Dial (css/layout-dial.css hides it otherwise). Green for a gain, red for a loss.
function dialIdxHtml() {
  try {
    return [1, 0].map(i => { const f = heroFaceInner(HERO_TICK[i]); return `<span class="di-tile ${f.cls}"><small>${esc(HERO_TICK[i][1])}</small><b>${esc(f.price || '-')}</b><em>${esc(f.short || '')}</em></span>`; }).join('');
  } catch (e) { return ''; }
}
// 6.03: the Dial layout shows NIFTY 50 (price, change, last-session trend chart behind, green up / red down). The P&L spans stay for the other layouts.
function dialNifty() {
  let f = null; try { f = heroFaceInner(HERO_TICK[0]); } catch (e) { }
  const has = !!(f && f.price);
  const dir = has ? (f.cls === 'up' ? 'up' : f.cls === 'dn' ? 'dn' : '') : '';
  const q = (typeof heroTickQuote === 'function') ? heroTickQuote('^NSEI') : null;
  const pct = q && isFinite(q.pct) ? q.pct : NaN;
  let chart = ''; try { chart = heroChartSvg().replace(/mhFill/g, 'ddFill'); } catch (e) { }
  return { has, dir, f, pct, chart };
}
function dialSessionLabel() {
  try { const sd = heroData()['^NSEI']; if (!sd || !sd.day) return ''; return HeroChart.sessionLabel(sd, C.isMarketOpen() && sd.day === HeroChart.istKey(Date.now())); } catch (e) { return ''; }
}
// 6.49: the fat ring leaves a 62%-wide text column, so the dial face drops the "Last session . " prefix and keeps the day
// ("Thu 10 Dec"); the long form still goes to the big-round detail view.
function dialSessionLabelShort() {
  const s = dialSessionLabel();
  const i = s.lastIndexOf('\u00B7');
  return i >= 0 ? s.slice(i + 1).trim() : s;
}
// 7.05-fix4: Pulse 3D home top, as in his mockup: a half-round gauge with net worth and today's P&L, then four rings for the
// biggest investment classes (share of the portfolio), then the Nifty chart card with its bar strip.
function pulseTheme() { return /^pulse/.test(String((S.settings && S.settings.theme) || '')); }
function pulseHeroHtml(t) {
  const up = (t.dayChange || 0) >= 0;
  const gain = t.invested ? (t.value - t.invested) / t.invested * 100 : 0;
  const fr = Math.max(0.04, Math.min(1, 0.5 + gain / 100));
  const L = Math.PI * 140;
  const arc = `<svg class="pu-gauge" viewBox="0 0 320 175" aria-hidden="true"><defs><linearGradient id="puG" x1="0" x2="1"><stop offset="0" stop-color="var(--accent)"/><stop offset=".8" stop-color="var(--accent)"/><stop offset="1" stop-color="var(--accent2)"/></linearGradient></defs><path class="pu-track" d="M20 160 A140 140 0 0 1 300 160" fill="none" stroke-width="18" stroke-linecap="round"/><path class="pu-fill" d="M20 160 A140 140 0 0 1 300 160" fill="none" stroke="url(#puG)" stroke-width="18" stroke-linecap="round" stroke-dasharray="${(L * fr).toFixed(1)} ${L.toFixed(1)}"/></svg>`;
  const tot = t.value || 1;
  const cls = Object.keys(t.byClass || {}).map(k => ({ k, v: t.byClass[k] })).filter(x => isFinite(x.v) && x.v > 0).sort((a, b) => b.v - a.v).slice(0, 4);
  const C2 = 2 * Math.PI * 22;
  const rings = cls.map((x, i) => { const p = x.v / tot * 100; return `<div class="pu-ring"><svg viewBox="0 0 56 56"><circle class="pu-rt" cx="28" cy="28" r="22" fill="none" stroke-width="6"/><circle cx="28" cy="28" r="22" fill="none" stroke-width="6" stroke-linecap="round" stroke="${i ? 'var(--accent2)' : 'var(--accent)'}" stroke-dasharray="${(C2 * p / 100).toFixed(1)} ${C2.toFixed(1)}" transform="rotate(-90 28 28)"/></svg><span>${esc(C.CLASS_LABEL[x.k] || x.k)}</span><b>${p.toFixed(0)}%</b></div>`; }).join('');
  let chart = ''; try { chart = heroChartSvg().replace(/mhFill/g, 'puFill'); } catch (e) { }
  return `<div class="pu-hero span2 ${up ? 'up' : 'down'}">${arc}<div class="pu-val"><b>${C.fmtINR(t.value, 0)}</b><small>${esc(dayWord(true))} <span class="nwv">${sgn(t.dayChange, C.fmtShort)} (${C.fmtPct(t.dayChangePct)})</span></small></div></div>${rings ? `<div class="pu-rings span2">${rings}</div>` : ''}${chart ? `<div class="pu-chart span2"><small>NIFTY 50 · ${esc(dialSessionLabelShort())}</small>${chart}</div>` : ''}`;
}
// 7.47: Royal Navy, Aurora Orb and Liquid Gold (7.05-fix5) are removed from the app; their tops of Home went with them.
// 7.47: Soft Blue, Soft Capsule and Soft Slate - three soft-3D (neumorphic) looks from his three reference pictures,
// each with its own top of Home (css/kits-6-47-sculpted.css). Every figure is the same summary the net worth card uses
// (net worth, today's or the last session's change, invested, total P&L and the class split); nothing is invented.
// No half gauge: Soft Blue's dial is a full round clock face.
var SOFT_THEMES = ['softblue', 'softcapsule', 'softslate', 'softslateemerald', 'softslateroyal', 'softslateamber', 'softslaterose'];
function softTheme() { const th = String((S.settings && S.settings.theme) || ''); return SOFT_THEMES.indexOf(th) >= 0 ? th : ''; }
// Equity, MF, FD, Gold (gold + SGBs) and Bonds as a share of the whole portfolio, always in this order and always all five
function softClasses(t) {
  const b = t.byClass || {}, tot = t.value || 0;
  const v = k => { const x = +b[k]; return isFinite(x) && x > 0 ? x : 0; };
  return [['eq', 'Equity', v('stock')], ['mf', 'MF', v('mf')], ['fd', 'FD', v('fd')], ['gold', 'Gold', v('gold') + v('sgb')], ['bond', 'Bonds', v('bond')]]
    .map(r => ({ k: r[0], label: r[1], v: r[2], pct: tot > 0 ? Math.max(0, Math.min(100, r[2] / tot * 100)) : 0 }));
}
var SOFT_ICON = {
  add: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.5v15M4.5 12h15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  hold: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4" width="17" height="4.4" rx="1.6" fill="currentColor"/><rect x="3.5" y="9.8" width="17" height="4.4" rx="1.6" fill="currentColor" opacity=".75"/><rect x="3.5" y="15.6" width="17" height="4.4" rx="1.6" fill="currentColor" opacity=".5"/></svg>',
  pie: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 3.2A8.8 8.8 0 1 0 20.8 13H11z" fill="currentColor"/><path d="M13 1.6V11h9.4A9.4 9.4 0 0 0 13 1.6z" fill="currentColor" opacity=".55"/></svg>',
  doc: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2.5h8.5L19 7v14.5H6z" fill="currentColor"/><path class="ln" d="M9 12h7M9 15.5h7M9 19h4.5" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".9"/></svg>'
};
function softKey(icon, label, attr, cls) { return `<button type="button" class="${cls}" ${attr} aria-label="${esc(label)}"><i class="sf-ico">${SOFT_ICON[icon]}</i><span>${esc(label)}</span></button>`; }
// Soft Blue's round dial: 0% at 12 o'clock, +-6% a half turn either way (clamped), a blue arc from 12 o'clock to the hand
function softDialSvg(pct) {
  const p = isFinite(pct) ? Math.max(-6, Math.min(6, pct)) : 0, ang = p / 6 * 180, R = 74, cx = 90, cy = 90;
  let ticks = '';
  for (let i = 0; i < 60; i++) {
    const a = i * 6 * Math.PI / 180, r1 = i % 5 ? 60 : 56, r2 = 64;
    ticks += `<line x1="${(cx + r1 * Math.sin(a)).toFixed(1)}" y1="${(cy - r1 * Math.cos(a)).toFixed(1)}" x2="${(cx + r2 * Math.sin(a)).toFixed(1)}" y2="${(cy - r2 * Math.cos(a)).toFixed(1)}" class="${i % 5 ? 'sb-tk' : 'sb-tk5'}"/>`;
  }
  const L = 2 * Math.PI * R, arcLen = Math.abs(ang) / 360 * L;
  const arc = arcLen > 0.5 ? `<circle cx="${cx}" cy="${cy}" r="${R}" class="sb-arc ${p >= 0 ? 'up' : 'dn'}" stroke-dasharray="${arcLen.toFixed(1)} ${L.toFixed(1)}" transform="rotate(${p >= 0 ? -90 : (-90 + ang).toFixed(1)} ${cx} ${cy})"/>` : '';
  const ha = ang * Math.PI / 180, hx = cx + 50 * Math.sin(ha), hy = cy - 50 * Math.cos(ha), kx = cx + R * Math.sin(ha), ky = cy - R * Math.cos(ha);
  return `<svg class="sb-dial-svg" viewBox="0 0 180 180" aria-hidden="true"><circle cx="${cx}" cy="${cy}" r="${R}" class="sb-ring"/>${arc}${ticks}<line x1="${cx}" y1="${cy}" x2="${hx.toFixed(1)}" y2="${hy.toFixed(1)}" class="sb-hand"/><circle cx="${cx}" cy="${cy}" r="5" class="sb-hub"/><circle cx="${kx.toFixed(1)}" cy="${ky.toFixed(1)}" r="5.5" class="sb-knob"/></svg>`;
}
function softHeroHtml(t, th) {
  const up = (t.dayChange || 0) >= 0, dir = up ? 'up' : 'down';
  const nw = C.fmtINR(t.value, 0), dw = dayWord(), cl = softClasses(t);
  const day = sgn(t.dayChange, C.fmtShort), dayPct = C.fmtPct(t.dayChangePct);
  const now = new Date(), dstr = now.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: '2-digit' });
  if (th === 'softblue') {
    const bars = cl.map((c, i) => `<div class="sb-bar${i % 2 ? ' y' : ''}"><small>${c.pct.toFixed(0)}%</small><span class="sb-track"><i style="height:${Math.max(c.pct > 0 ? 4 : 0, c.pct).toFixed(1)}%"></i></span><b>${esc(c.label)}</b></div>`).join('');
    return `<div class="sb-top span2 ${dir}">` +
      `<div class="sb-w sb-nw span2"><small class="sb-k">Net worth</small><b class="sb-big" data-amt>${nw}</b><small class="sb-date">${esc(dstr)} · <span class="nwv" data-amt>${esc(dw)} ${day} (${dayPct})</span></small><span class="sb-lr"><span class="sb-line" title="Total return"><i style="width:${Math.max(0, Math.min(100, t.pnlPct || 0)).toFixed(1)}%"></i></span><small class="${(t.pnl || 0) >= 0 ? '' : 'neg'}">${C.fmtPct(t.pnlPct)} return</small></span></div>` +
      `<div class="sb-w sb-badges span2"><div><small>Invested</small><b class="sb-bd" data-amt>${C.fmtShort(t.invested)}</b></div><div><small>Total P&amp;L</small><b class="sb-bd${(t.pnl || 0) >= 0 ? '' : ' r'}" data-amt>${sgn(t.pnl, C.fmtShort)}</b></div><div><small>${esc(dw)}</small><b class="sb-bd y${up ? '' : ' r'}" data-amt>${day}</b></div></div>` +
      `<div class="sb-w sb-keys">${softKey('add', 'Add', 'data-act="add"', 'sb-key')}${softKey('hold', 'Holdings', 'data-qt="holdings"', 'sb-key')}${softKey('pie', 'Analysis', 'data-qt="analysis"', 'sb-key')}${softKey('doc', 'Reports', 'data-act="reports"', 'sb-key')}</div>` +
      `<div class="sb-w sb-dial"><div class="sb-face">${softDialSvg(t.dayChangePct)}<span class="sb-dc"><b class="nwv">${dayPct}</b><small>${esc(dw)}</small></span></div></div>` +
      `<div class="sb-w sb-count span2"><small class="sb-k">Asset mix</small><div class="sb-bars">${bars}</div></div></div>`;
  }
  if (th === 'softcapsule') {
    const open = C.isMarketOpen();
    const strip = cl.map(c => `<div><small>${esc(c.label === 'Equity' ? 'EQ' : c.label === 'Bonds' ? 'BOND' : c.label.toUpperCase())}</small><b>${c.pct.toFixed(0)}</b></div>`).join('');
    const cap = (c, col) => `<div class="sc-cap ${col}"><div class="sc-tube"><i class="sc-liq" style="height:${Math.max(c.pct > 0 ? 6 : 0, c.pct).toFixed(1)}%"></i><b>${c.pct.toFixed(0)}%</b><small>${esc(c.label === 'MF' ? 'Mutual funds' : c.label)}</small></div></div>`;
    return `<div class="sc-top span2 ${dir}">` +
      `<div class="sc-clock"><div class="sc-cl"><small class="sc-k">Net worth</small><b class="sc-digits" data-amt>${nw}</b><small class="sc-date">${esc(now.toLocaleDateString('en-CA').replace(/-/g, '.'))} <span>${esc(now.toLocaleDateString('en-IN', { weekday: 'short' }))}</span></small></div>` +
      `<div class="sc-cr"><b class="sc-tile nwv">${dayPct}</b><span class="sc-ap"><em class="${open ? 'on' : ''}">TODAY</em><em class="${open ? '' : 'on'}">LAST</em></span></div>` +
      `<div class="sc-strip">${strip}</div></div>` +
      `<div class="sc-badges"><div><i class="sc-hg" aria-hidden="true">\u29D7</i><span>${esc(dw)}</span><b class="sc-bd ${up ? 'g' : 'r'}" data-amt>${day}</b></div><div><i class="sc-hg" aria-hidden="true">\u29D7</i><span>Total P&amp;L</span><b class="sc-bd ${(t.pnl || 0) >= 0 ? 'g' : 'r'}" data-amt>${sgn(t.pnl, C.fmtShort)}</b></div><div><i class="sc-hg" aria-hidden="true">\u29D7</i><span>Invested</span><b class="sc-bd a" data-amt>${C.fmtShort(t.invested)}</b></div></div>` +
      `<div class="sc-caps">${cap(cl[0], 'o')}${cap(cl[1], 'b')}</div>` +
      `<div class="sc-row"><button type="button" class="sc-energy" data-act="add"><i class="sc-ring">${SOFT_ICON.add}</i><span><b>Add</b><small>investment</small></span></button>${softKey('doc', 'Reports', 'data-act="reports"', 'sc-sq')}${softKey('hold', 'Holdings', 'data-qt="holdings"', 'sc-sq')}</div></div>`;
  }
  // softslate
  const who = isScoped() ? scopeName() : 'Whole family';
  const ini = String(who).split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'F';
  const tubes = cl.map(c => `<div class="ss-tube${c.pct < 24 ? ' lo' : ''}"><i style="height:${Math.max(c.pct > 0 ? 8 : 0, c.pct).toFixed(1)}%"></i><b>${c.pct.toFixed(0)}%</b><small>${esc(c.label)}</small></div>`).join('');
  return `<div class="ss-top span2 ${dir}">` +
    `<div class="ss-time"><b class="ss-pill" data-amt>${nw}</b><ul><li>Net worth</li><li>${esc(dw)} <span class="nwv" data-amt>${day} (${dayPct})</span></li></ul></div>` +
    `<div class="ss-prof"><span class="ss-av" aria-hidden="true">${esc(ini)}</span><span class="ss-pn"><b>${esc(who)}</b><small data-amt>Invested ${C.fmtShort(t.invested)} · P&amp;L ${sgn(t.pnl, C.fmtShort)} (${C.fmtPct(t.pnlPct)})</small></span><i class="ss-div" aria-hidden="true"></i>${softKey('add', 'Add', 'data-act="add"', 'ss-sq ss-add')}</div>` +
    `<div class="ss-tubes">${tubes}</div>` +
    `<div class="ss-keys">${softKey('hold', 'Holdings', 'data-qt="holdings"', 'ss-sq')}${softKey('pie', 'Analysis', 'data-qt="analysis"', 'ss-sq')}${softKey('doc', 'Reports', 'data-act="reports"', 'ss-sq')}</div></div>`;
}
// 7.50: Glass Layered, Glass Capsule, Glass Clay and Glass Board - four 3D glass looks from his designs 6-9 and his four
// reference pictures (frosted see-through panels, bright edges, inner glow, deep shadows, glossy keys). Each draws its own
// top of Home (css/kits-6-47-sculpted.css, the 7.50 block). Every figure is the same summary the net worth card uses
// (net worth, today's or the last session's change, invested, total P&L and the Equity / MF / FD / Gold / Bonds split).
// No half gauge: the Board ring and the Clay mix are full circles.
var GLASS_THEMES = ['glasslayer', 'glasscapsule', 'glassclay', 'glassboard'];
function glassTheme() { const th = String((S.settings && S.settings.theme) || ''); return GLASS_THEMES.indexOf(th) >= 0 ? th : ''; }
// the five classes (softClasses order) with each one's own day change from the holding rows
function glassClasses(t) {
  const cl = softClasses(t), day = { eq: 0, mf: 0, fd: 0, gold: 0, bond: 0 };
  const map = { stock: 'eq', mf: 'mf', fd: 'fd', gold: 'gold', sgb: 'gold', bond: 'bond' };
  (t.rows || []).forEach(r => { const k = map[r.cls]; if (k && isFinite(r.dayChange)) day[k] += r.dayChange; });
  return cl.map(c => { const prev = c.v - day[c.k]; return Object.assign({}, c, { day: day[c.k], dayPct: prev > 0 ? day[c.k] / prev * 100 : 0 }); });
}
var GLASS_ICON = Object.assign({}, SOFT_ICON, {
  eq: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><rect x="5" y="11" width="3.2" height="7" rx="1" fill="currentColor"/><rect x="10.4" y="7" width="3.2" height="11" rx="1" fill="currentColor"/><rect x="15.8" y="4" width="3.2" height="14" rx="1" fill="currentColor"/></svg>',
  mf: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="7" width="17" height="12.5" rx="2.4" fill="currentColor"/><path d="M8.5 7V5.2A1.7 1.7 0 0 1 10.2 3.5h3.6a1.7 1.7 0 0 1 1.7 1.7V7" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  fd: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 3 7.5h18z" fill="currentColor"/><path d="M5.5 9.5v7.5M9.8 9.5v7.5M14.2 9.5v7.5M18.5 9.5v7.5" stroke="currentColor" stroke-width="2.2"/><rect x="3" y="18" width="18" height="2.6" rx="1" fill="currentColor"/></svg>',
  gold: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10h10l3 9H4z" fill="currentColor"/><path d="M9 4.5h6l1.6 4.5H7.4z" fill="currentColor" opacity=".7"/></svg>',
  bond: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2" fill="currentColor"/><path class="ln" d="M7 10h10M7 14h6" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".9"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>'
});
function glassKey(icon, label, attr, cls) { return `<button type="button" class="${cls}" ${attr} aria-label="${esc(label)}"><i class="gl-ico">${GLASS_ICON[icon]}</i><span>${esc(label)}</span></button>`; }
function glassGreeting() { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
// a full ring of the five classes (conic), never a half gauge
function glassRingBg(cl, cols) {
  let a = 0; const st = [];
  cl.forEach((c, i) => { if (c.pct > 0) { st.push(`${cols[i]} ${a.toFixed(2)}% ${(a + c.pct).toFixed(2)}%`); a += c.pct; } });
  if (!st.length) return 'rgba(255,255,255,.12)';
  if (a < 99.9) st.push(`rgba(255,255,255,.10) ${a.toFixed(2)}% 100%`);
  return `conic-gradient(${st.join(', ')})`;
}
// the Nifty session as a small line (shape only), for the Board balance slab; empty until the chart data has loaded
function glassSparkSvg() {
  try {
    const sd = heroData()['^NSEI']; const pts = sd && sd.points; if (!pts || pts.length < 4) return '';
    const n = Math.min(40, pts.length), v = [];
    for (let i = 0; i < n; i++) v.push(pts[Math.round(i * (pts.length - 1) / (n - 1))][1]);
    const lo = Math.min.apply(null, v), hi = Math.max.apply(null, v), sp = (hi - lo) || 1;
    const xy = v.map((y, i) => `${(i / (n - 1) * 300).toFixed(1)} ${(54 - (y - lo) / sp * 46).toFixed(1)}`);
    return `<svg class="gb-spark ${(sd.pct || 0) >= 0 ? 'up' : 'dn'}" viewBox="0 0 300 60" preserveAspectRatio="none" aria-hidden="true"><path class="a" d="M${xy.join(' L')} L300 60 L0 60Z"/><path class="l" d="M${xy.join(' L')}"/></svg><small class="gb-sl">NIFTY 50 · ${esc(dialSessionLabelShort())}</small>`;
  } catch (e) { return ''; }
}
var GLASS_COLS = { glasslayer: ['#7F8C8D', '#F39C12', '#E6DD2E', '#169C8B', '#5B7FD6'], glassclay: ['#2A4562', '#5D8FC0', '#A7C4E0', '#F0C27A', '#9C8AD8'], glassboard: ['#18E0FF', '#3A7BFF', '#7FA8FF', '#C9D6FF', '#9B6BFF'] };
function glassHeroHtml(t, th) {
  const up = (t.dayChange || 0) >= 0, dir = up ? 'up' : 'down';
  const nw = C.fmtINR(t.value, 0), dw = dayWord(), cl = glassClasses(t);
  const day = sgn(t.dayChange, C.fmtShort), dayPct = C.fmtPct(t.dayChangePct);
  const pnl = sgn(t.pnl, C.fmtShort), pnlPct = C.fmtPct(t.pnlPct), inv = C.fmtShort(t.invested);
  const pc = v => (v || 0) >= 0 ? 'g' : 'r';
  const who = isScoped() ? scopeName() : 'Whole family';
  if (th === 'glasslayer') {
    // nested glass sheets, 01 the innermost; each sheet's label is that class's real share
    const col = GLASS_COLS.glasslayer;
    const lay = cl.map((c, i) => `<div class="gy-l gy-l${i + 1}" style="--c:${col[i]};animation-delay:${(4 - i) * 90}ms"><b>${String(i + 1).padStart(2, '0')}</b><small>${esc(c.label)} ${c.pct.toFixed(0)}%</small></div>`).reverse().join('');
    return `<div class="gy-top span2 ${dir}">` +
      `<div class="gy-hd"><small>My allocation</small><b data-amt>${nw}</b></div>` +
      `<div class="gy-lay" aria-label="Asset mix">${lay}</div>` +
      `<div class="gy-tot"><div><small>${esc(dw)}</small><b class="nwv ${pc(t.dayChange)}" data-amt>${day}</b><em>${dayPct}</em></div><div><small>Invested</small><b data-amt>${inv}</b></div><div><small>Total P&amp;L</small><b class="${pc(t.pnl)}" data-amt>${pnl}</b><em>${pnlPct}</em></div></div>` +
      `<div class="gy-keys">${glassKey('add', 'Add', 'data-act="add"', 'gy-key p')}${glassKey('hold', 'Holdings', 'data-qt="holdings"', 'gy-key')}${glassKey('pie', 'Analysis', 'data-qt="analysis"', 'gy-key')}${glassKey('doc', 'Reports', 'data-act="reports"', 'gy-key')}</div></div>`;
  }
  if (th === 'glasscapsule') {
    const n = (t.rows || []).length, eq = cl[0], mf = cl[1];
    const safe = cl[2].v + cl[3].v + cl[4].v;
    const capsule = (icon, title, sub, attr, cls) => `<button type="button" class="gc-cp ${cls}" ${attr}><i class="gc-ic">${GLASS_ICON[icon]}</i><span class="gc-tx"><b>${esc(title)}</b><small data-amt>${esc(sub)}</small></span></button>`;
    return `<div class="gc-top span2 ${dir}">` +
      `<div class="gc-hi"><b>${esc(glassGreeting())}</b><small>${esc(who)} · ${esc(new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' }))}</small></div>` +
      `<div class="gc-split"><div class="a"><small>Net worth</small><b data-amt>${nw}</b><small>Total P&amp;L <span data-amt>${pnl}</span> (${pnlPct})</small></div><div class="b"><small>${esc(dw)}</small><b class="nwv" data-amt>${day}</b><small>${dayPct}</small></div></div>` +
      capsule('hold', 'Holdings', `${n} investment${n === 1 ? '' : 's'} · invested ${inv}`, 'data-qt="holdings"', 'c1') +
      capsule('eq', 'Equity & MF', `Equity ${eq.pct.toFixed(0)}% · MF ${mf.pct.toFixed(0)}% · ${C.fmtShort(eq.v + mf.v)}`, 'data-qt="analysis"', 'c2 rv') +
      capsule('gold', 'FD, Gold & Bonds', `${C.fmtShort(safe)} · FD ${cl[2].pct.toFixed(0)}% · Gold ${cl[3].pct.toFixed(0)}% · Bonds ${cl[4].pct.toFixed(0)}%`, 'data-act="reports"', 'c3') +
      `<button type="button" class="gc-call" data-act="add">+ Add investment</button></div>`;
  }
  if (th === 'glassclay') {
    const ini = String(who).split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'F';
    const tile = (c, i) => `<div class="gk-t gk-t${i + 1}"><i class="gk-ti">${GLASS_ICON[c.k]}</i><small>${esc(c.label === 'MF' ? 'Mutual funds' : c.label)}</small><b data-amt>${C.fmtShort(c.v)}</b><em class="${c.v > 0 ? pc(c.day) : ''}">${c.v > 0 ? C.fmtPct(c.dayPct) : '—'} · ${c.pct.toFixed(0)}%</em></div>`;
    const col = GLASS_COLS.glassclay;
    const lg = cl.map((c, i) => `<li><i style="background:${col[i]}"></i>${esc(c.label)}<b>${c.pct.toFixed(0)}%</b></li>`).join('');
    return `<div class="gk-top span2 ${dir}">` +
      `<div class="gk-hd"><span class="gk-av" aria-hidden="true">${esc(ini)}</span><b>Hi, ${esc(who)}!</b>${glassKey('add', 'Add', 'data-act="add"', 'gk-add')}</div>` +
      `<div class="gk-hero"><small>${esc(glassGreeting())}</small><b data-amt>${nw}</b><small class="nwv" data-amt>${esc(dw)} ${day} (${dayPct})</small><button type="button" class="gk-pb" data-act="reports"><i class="gl-ico">${GLASS_ICON.play}</i>View report</button></div>` +
      `<div class="gk-tl">${cl.map(tile).join('')}<div class="gk-t gk-t6"><i class="gk-ti">${GLASS_ICON.pie}</i><small>Total P&amp;L</small><b class="${pc(t.pnl)}" data-amt>${pnl}</b><em>${pnlPct} · on ${inv}</em></div></div>` +
      `<div class="gk-cb"><div class="gk-ring" style="background:${glassRingBg(cl, col)}" aria-hidden="true"><span>${cl[0].pct.toFixed(0)}%<small>Equity</small></span></div><ul class="gk-lg">${lg}</ul></div></div>`;
  }
  // glassboard
  const col = GLASS_COLS.glassboard;
  const lg = cl.map((c, i) => `<div><i style="--c:${col[i]}"></i><span>${esc(c.label)}</span><b>${c.pct.toFixed(0)}%</b><span class="gb-bar"><em style="width:${c.pct.toFixed(1)}%;--c:${col[i]}"></em></span><small data-amt>${C.fmtShort(c.v)}</small></div>`).join('');
  return `<div class="gb-top span2 ${dir}">` +
    `<div class="gb-tabs">${glassKey('add', 'Add', 'data-act="add"', 'gb-tab on')}${glassKey('hold', 'Holdings', 'data-qt="holdings"', 'gb-tab')}${glassKey('pie', 'Analysis', 'data-qt="analysis"', 'gb-tab')}${glassKey('doc', 'Reports', 'data-act="reports"', 'gb-tab')}</div>` +
    `<div class="gb-bal"><small>Balance · ${esc(who)}</small><b data-amt>${nw}</b><small>Actual change <span class="nwv" data-amt>${day} (${dayPct})</span> · ${esc(dw.toLowerCase())}</small>${glassSparkSvg()}</div>` +
    `<div class="gb-main"><div class="gb-ring" style="background:${glassRingBg(cl, col)}" aria-hidden="true"><span><small>Invested</small><b data-amt>${inv}</b><small class="${pc(t.pnl)}">${pnlPct}</small></span></div>` +
    `<div class="gb-side"><div class="gb-chip"><small>Total P&amp;L</small><b class="${pc(t.pnl)}" data-amt>${pnl}</b></div><div class="gb-chip"><small>${esc(dw)}</small><b class="${pc(t.dayChange)}" data-amt>${day}</b></div></div></div>` +
    `<div class="gb-lgd">${lg}</div></div>`;
}
// 7.71: Planner, Vision, Earth and Fire Glass - four looks from his designs 10-13 (and his five reference photos). Each
// draws its own top of Home (css/kits-6-47-sculpted.css, the 7.71 block). Every figure is real: the same summary the net
// worth card uses, the Equity / MF / FD / Gold / Bonds split, today's stock moves from the heatmap rows
// (heatItemsFor(rows, 'day', 'stocks')) and the NIFTY 50 quote. A stock without today's price is left out, never guessed.
// No half gauge anywhere: Earth's class emblems are full rings.
var DESIGN_THEMES = ['planner10', 'vision11', 'earth12', 'fireglass13'];
function designTheme() { const th = String((S.settings && S.settings.theme) || ''); return DESIGN_THEMES.indexOf(th) >= 0 ? th : ''; }
// today's stock moves, only stocks with a real day % (aggregated over the family's rows)
function designMoves(t) {
  let it = []; try { it = heatItemsFor((t.rows || []).filter(r => { const why = r.h ? suspectReason(r.h) : ''; return !deadKind(r) && (!why || why === 'ISIN is missing'); }), 'day', 'stocks', 400); } catch (e) { }
  return it.filter(x => isFinite(x.pct));
}
function designName() {
  let n = isScoped() ? scopeName() : (((S.persons || [])[0] || {}).name || '');
  n = String(n || '').trim().split(/\s+/)[0] || '';
  return n && !/^(primary|me|self)$/i.test(n) ? n : 'there';
}
function designPctTxt(p) { return isFinite(p) ? C.fmtPct(p) : '—'; }
function designNiftyHtml() {
  const n = dialNifty();
  return `<small>NIFTY 50 · <span class="dz-nd">${esc(dialSessionLabelShort() || dayWord())}</span></small><b class="dz-np">${n.has ? esc(n.f.price) : '--'}</b><small class="dz-nc">${n.has ? esc(n.f.chg || n.f.short || '') : 'Waiting for index data'}</small>`;
}
// keep the Vision NIFTY card fresh when hero data arrives (called from dialPaint)
function designPaint() {
  const c = document.querySelector('.dz-nifty'); if (!c) return;
  const n = dialNifty(); if (!n.has) return;
  const p = c.querySelector('.dz-np'), g = c.querySelector('.dz-nc'), d = c.querySelector('.dz-nd');
  if (p) p.textContent = n.f.price; if (g) g.textContent = n.f.chg || n.f.short || '';
  if (d) d.textContent = dialSessionLabelShort() || dayWord();
  c.classList.toggle('dn', n.dir === 'dn');
}
var DESIGN_ICON = Object.assign({}, GLASS_ICON, {
  user: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="currentColor"/><path d="M4 20.5c.8-4.2 4-6.5 8-6.5s7.2 2.3 8 6.5z" fill="currentColor"/></svg>',
  chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  leaf: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 4C9 4 4 9.5 4 16c0 1.4.3 2.7.8 4 1-4.8 4.6-8.6 9.2-10.2-3.6 2.2-6.2 5.6-7.2 9.7C15.5 20.5 20 14 20 4z" fill="currentColor"/></svg>'
});
function designHeroHtml(t, th) {
  const up = (t.dayChange || 0) >= 0, dir = up ? 'up' : 'down';
  const nw = C.fmtINR(t.value, 0), dw = dayWord(), cl = glassClasses(t);
  const day = sgn(t.dayChange, C.fmtShort), dayPct = C.fmtPct(t.dayChangePct);
  const pnl = sgn(t.pnl, C.fmtShort), pnlPct = C.fmtPct(t.pnlPct), inv = C.fmtShort(t.invested);
  const pc = v => (v || 0) >= 0 ? 'g' : 'r';
  const mv = designMoves(t);
  const best = mv.slice().sort((a, b) => b.pct - a.pct)[0];
  const held = cl.filter(c => c.v > 0), shown = held.length ? held : cl;
  const nHold = (t.rows || []).length;
  const ltp = x => isFinite(x.ltp) ? C.fmtINR(x.ltp, 2) : '';
  if (th === 'planner10') {
    const list = shown.map(c => `<li><span>${esc(c.label === 'MF' ? 'Mutual funds' : c.label === 'FD' ? 'Fixed deposits' : c.label)}</span><em>${c.pct.toFixed(0)}%</em><b data-amt>${C.fmtShort(c.v)}</b></li>`).join('');
    const movers = mv.slice().sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct)).slice(0, 4)
      .map(x => `<li><span>${esc(x.label)}</span><b class="${pc(x.pct)}">${C.fmtPct(x.pct)}</b></li>`).join('');
    const bestH = best ? `<small>Today's best</small><b>${esc(best.label)}</b><small>${best.pct >= 0 ? '\u25B2' : '\u25BC'} ${C.fmtPct(best.pct)}${ltp(best) ? ' · ' + ltp(best) : ''}</small>`
      : `<small>Today's best</small><b>—</b><small>No stock price for ${esc(dw.toLowerCase())} yet</small>`;
    return `<div class="pl-top span2 ${dir}"><div class="pl-sheet">` +
      `<div class="pl-nav"><i class="pl-clip" aria-hidden="true"></i><small>Net worth</small><b data-amt>${nw}</b><small class="nwv" data-amt>${esc(dw)} ${day} (${dayPct})</small><ol>${list}</ol></div>` +
      `<button type="button" class="pl-best" data-qt="stocks">${bestH}</button>` +
      `<div class="pl-two"><div class="pl-notes"><h5>Notes</h5><p><span>Invested</span><b data-amt>${inv}</b></p><p><span>Total P&amp;L</span><b class="${pc(t.pnl)}" data-amt>${pnl} (${pnlPct})</b></p><p><span>Holdings</span><b>${nHold}</b></p><p><span>${esc(dw)}</span><b class="${pc(t.dayChange)}" data-amt>${day}</b></p></div>` +
      `<button type="button" class="pl-movers" data-qt="analysis"><b>Top movers</b>${movers ? `<ul>${movers}</ul>` : '<small>No stock prices yet</small>'}</button></div>` +
      `<button type="button" class="pl-pill" data-qt="holdings">Holdings</button><button type="button" class="pl-pill o" data-act="add">+ Add investment</button>` +
      `</div></div>`;
  }
  if (th === 'vision11') {
    const eq = cl[0], mf = cl[1], safe = cl[2].v + cl[3].v + cl[4].v, safePct = cl[2].pct + cl[3].pct + cl[4].pct;
    const pod = mv.filter(x => x.pct > 0).sort((a, b) => b.pct - a.pct).slice(0, 3);
    const order = [1, 0, 2].filter(i => pod[i]);
    const podH = pod.length ? `<div class="vi-pod" aria-label="Top gainers ${esc(dw.toLowerCase())}">${order.map(i => `<div class="vi-st s${i + 1}"><small>${esc(pod[i].label)}</small><b>${C.fmtPct(pod[i].pct)}</b><i>${i + 1}</i></div>`).join('')}</div>` : '';
    return `<div class="vi-top span2 ${dir}">` +
      `<div class="vi-bar"><b>MarketPulse Pro</b><small>${esc(new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }))} · ${C.isMarketOpen() ? 'Market open' : 'Market closed'}</small><button type="button" class="vi-chip" data-qt="stocks">Stocks</button></div>` +
      `<div class="vi-grid">` +
      `<div class="vi-c vi-big"><small>Net worth</small><b data-amt>${nw}</b><small class="nwv" data-amt>${day} (${dayPct})</small><small class="vi-sub" data-amt>Invested ${inv} · P&amp;L <span class="${pc(t.pnl)}">${pnl}</span></small><span class="vi-btns"><button type="button" class="vi-btn w" data-act="reports">Report</button><button type="button" class="vi-btn" data-act="add">Add</button></span></div>` +
      `<button type="button" class="vi-c vi-org" data-qt="stocks"><small>Equity</small><b data-amt>${C.fmtShort(eq.v)}</b><small>${eq.pct.toFixed(0)}% · ${eq.v > 0 ? designPctTxt(eq.dayPct) : '—'}</small></button>` +
      `<button type="button" class="vi-c vi-org l" data-qt="mfs"><small>Mutual funds</small><b data-amt>${C.fmtShort(mf.v)}</b><small>${mf.pct.toFixed(0)}% · ${mf.v > 0 ? designPctTxt(mf.dayPct) : '—'}</small></button>` +
      `<div class="vi-c vi-grn dz-nifty">${designNiftyHtml()}</div>` +
      `<div class="vi-c vi-safe"><small>FD · Gold · Bonds</small><b data-amt>${C.fmtShort(safe)}</b><small>${safePct.toFixed(0)}% of net worth</small><button type="button" class="vi-btn" data-qt="analysis">View</button></div>` +
      `</div>${podH}<div class="vi-base" aria-hidden="true"></div></div>`;
  }
  if (th === 'earth12') {
    const R = 2 * Math.PI * 25;
    const em = shown.map((c, i) => `<div class="ea-em${i % 2 ? ' b' : ''}"><span class="ea-ring"><svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="25" class="t"/><circle cx="30" cy="30" r="25" class="f" stroke-dasharray="${(R * c.pct / 100).toFixed(1)} ${R.toFixed(1)}" transform="rotate(-90 30 30)"/></svg><i class="gl-ico">${DESIGN_ICON[c.k]}</i></span><small>${esc(c.label)}</small><b>${c.pct.toFixed(0)}%</b></div>`).join('');
    const tops = mv.slice().sort((a, b) => b.value - a.value).slice(0, 6);
    const tiles = tops.map((x, i) => `<button type="button" class="ea-leaf l${i % 3 + 1}" data-qt="stocks" style="animation-delay:${i * 60}ms"><i class="gl-ico">${DESIGN_ICON.leaf}</i><b>${esc(x.label)}</b><em class="${pc(x.pct)}">${C.fmtPct(x.pct)}</em><small data-amt>${C.fmtShort(x.value)}</small></button>`).join('');
    return `<div class="ea-top span2 ${dir}">` +
      `<div class="ea-hero"><small>YOUR WEALTH</small><b data-amt>${nw}</b><small class="nwv" data-amt>${up ? '\u25B2' : '\u25BC'} ${day} · ${dayPct} <span>${esc(dw.toLowerCase())}</span></small><small class="ea-sub" data-amt>Invested ${inv} · P&amp;L ${pnl} (${pnlPct})</small><button type="button" class="ea-pill" data-qt="analysis">View growth</button></div>` +
      `<div class="ea-ems">${em}</div>` +
      (tiles ? `<div class="ea-hd"><b>Top holdings</b><small>${esc(dw)}</small></div><div class="ea-leaves">${tiles}</div>` : '') +
      `<div class="ea-keys"><button type="button" class="ea-key" data-qt="holdings">Holdings</button><button type="button" class="ea-key" data-act="reports">Reports</button><button type="button" class="ea-key a" data-act="add">+ Add</button></div></div>`;
  }
  // fireglass13
  const gain = mv.filter(x => x.pct > 0).length, lose = mv.filter(x => x.pct < 0).length;
  const row = (icon, label, val, attr) => `<button type="button" class="fg-row" ${attr}><i class="gl-ico">${DESIGN_ICON[icon]}</i><span>${esc(label)}</span><small data-amt>${val}</small><i class="gl-ico fg-ch">${DESIGN_ICON.chev}</i></button>`;
  const bestH = best ? `<small>Top gainer · ${esc(dw.toLowerCase())}</small><b>${esc(best.label)}</b><small>${ltp(best) ? ltp(best) + ' · ' : ''}${C.fmtPct(best.pct)}</small>`
    : `<small>Top gainer</small><b>—</b><small>No stock price for ${esc(dw.toLowerCase())} yet</small>`;
  return `<div class="fg-top span2 ${dir}">` +
    `<div class="fg-gl fg-menu"><div class="fg-hd"><span class="fg-lo" aria-hidden="true">MP</span><span class="fg-hey">Hey ${esc(designName())}!</span></div><b class="fg-nw" data-amt>${nw}</b><small class="nwv" data-amt>${day} (${dayPct}) ${esc(dw.toLowerCase())}</small>` +
    `<div class="fg-mn">${row('hold', 'Holdings', `${nHold} · ${inv}`, 'data-qt="holdings"')}${row('eq', 'Stocks', C.fmtShort(cl[0].v), 'data-qt="stocks"')}${row('mf', 'Funds', C.fmtShort(cl[1].v), 'data-qt="mfs"')}${row('pie', 'Analysis', `P&amp;L ${pnl}`, 'data-qt="analysis"')}${row('doc', 'Reports', '', 'data-act="reports"')}${row('add', 'Add', 'investment', 'data-act="add"')}</div></div>` +
    `<div class="fg-gl fg-side"><button type="button" class="fg-best" data-qt="stocks">${bestH}</button>` +
    `<div class="fg-chs"><div class="g"><b>${gain}</b><small>Gainers</small></div><div class="r"><b>${lose}</b><small>Losers</small></div><div><b>${mv.length}</b><small>Priced</small></div></div></div></div>`;
}
function dialHeroHtml(t) {
  const soft = softTheme(); if (soft) return softHeroHtml(t, soft);
  const glass = glassTheme(); if (glass) return glassHeroHtml(t, glass);
  const design = designTheme(); if (design) return designHeroHtml(t, design);
  if (pulseTheme()) return pulseHeroHtml(t);
  const up = (t.dayChange || 0) >= 0;
  // 6.55: the Mixed hardware themes drop the corner button and make the face itself the door
  const mixedFace = (typeof dialMixedTheme === 'function' && dialMixedTheme());
  const n = dialNifty();
  const mk = n.dir || (up ? 'up' : 'dn');
  const pctv = isFinite(n.pct) ? n.pct : (t.dayChangePct || 0);
  const g = Math.max(4, Math.min(100, Math.round(50 + pctv * 50 / 3)));
  const pl = `Your ${esc(dayWord(true))}: <span class="nwv">${sgn(t.dayChange, C.fmtShort)} (${C.fmtPct(t.dayChangePct)})</span>`;
  return `<div class="dial-hero span2 ${up ? 'up' : 'down'} mk-${mk}" style="--g:${g}" aria-label="Today's profit and loss"><div class="dial-disc"${(mixedFace ? ' role="button" tabindex="0" aria-label="Open the big dial"' : '')}>${(typeof dialRingSvg === 'function' ? dialRingSvg(g) : '')}<span class="dd-chart" aria-hidden="true">${n.chart}</span><span class="dd-clock"><b>${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })}</b><small>${C.isMarketOpen() ? 'open' : 'closed'}</small></span><span class="dd-nifty"><small class="dn-lbl">NIFTY 50</small><small class="dn-day">${esc(dialSessionLabelShort())}</small><b class="dn-price">${n.has ? esc(n.f.price) : '--'}</b><span class="dn-chg">${n.has ? esc(n.f.chg || n.f.short || '') : 'Waiting for index data'}</span><small class="dn-pl">${pl}</small></span><span class="dd-txt"><small class="dd-lbl">${esc(dayWord())}</small><b class="dd-big">${sgn(t.dayChange, C.fmtShort)}</b><span class="dd-pct">${up ? '\u25B2' : '\u25BC'} ${C.fmtPct(t.dayChangePct)}</span><small class="dd-nw">Net worth ${C.fmtShort(t.value)}</small></span>${(mixedFace ? '' : '<button type="button" class="dd-expand" id="ddExpand" aria-label="Open the big dial">⤢</button>')}<span class="dd-date"><b>${new Date().getDate()}</b><small>${new Date().toLocaleDateString('en-IN', { month: 'long' })}</small></span></div><div class="dial-idx">${dialIdxHtml()}</div>${(typeof dialOrbsHtml === 'function' ? dialOrbsHtml() : '')}</div>`;
}
// keep the dial's Nifty and chart fresh when hero data arrives (called from heroPaint)
function dialPaint() {
  try { designPaint(); } catch (e) { }
  const d = document.querySelector('.dial-hero'); if (!d) return;
  const n = dialNifty();
  const c = d.querySelector('.dd-chart'); if (c && n.chart && c.innerHTML !== n.chart) c.innerHTML = n.chart;
  const nf = d.querySelector('.dd-nifty');
  const dy = d.querySelector('.dn-day'); if (dy) dy.textContent = dialSessionLabelShort();
  if (nf && n.has) { const p = nf.querySelector('.dn-price'), g = nf.querySelector('.dn-chg'); if (p) p.textContent = n.f.price; if (g) g.textContent = n.f.chg || n.f.short || ''; }
  if (n.dir) { d.classList.toggle('mk-up', n.dir === 'up'); d.classList.toggle('mk-dn', n.dir === 'dn'); }
  if (isFinite(n.pct)) d.style.setProperty('--g', String(Math.max(4, Math.min(100, Math.round(50 + n.pct * 50 / 3)))));
}

// 6.10: NIFTY 50 semicircle gauge + first goal's progress ring on Home. Only the six 6.10 themes display .mvn (CSS);
// both parts fail soft: no live index quote means no gauge, no saved goal means no ring, neither means no card.
function mvnSemi(p) {
  const c = 60, R = 46, a = Math.PI * Math.max(0, Math.min(1, p));
  const pt = t => { return [c - R * Math.cos(Math.PI * t), c - R * Math.sin(Math.PI * t)]; };
  const A = pt(0), B = pt(1), M = pt(Math.max(0, Math.min(1, p)));
  const nx = c - (R - 11) * Math.cos(a), ny = c - (R - 11) * Math.sin(a);
  return `<svg class="mvn-semi" width="120" height="70" viewBox="0 0 120 70" aria-hidden="true"><path d="M${A[0].toFixed(1)} ${A[1].toFixed(1)} A${R} ${R} 0 0 1 ${B[0].toFixed(1)} ${B[1].toFixed(1)}" fill="none" stroke="var(--card2)" stroke-width="10" stroke-linecap="round"/><path d="M${A[0].toFixed(1)} ${A[1].toFixed(1)} A${R} ${R} 0 0 1 ${M[0].toFixed(1)} ${M[1].toFixed(1)}" fill="none" stroke="var(--accent)" stroke-width="10" stroke-linecap="round"/><line x1="${c}" y1="${c}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="var(--text)" stroke-width="2.4" stroke-linecap="round"/><circle cx="${c}" cy="${c}" r="4.4" fill="var(--text)"/></svg>`;
}
function mvnRingSvg(p) {
  const r = 30, c = 2 * Math.PI * r, off = c * (1 - Math.max(0, Math.min(1, p)));
  return `<svg class="mvn-ring" width="72" height="72" viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="${r}" fill="none" stroke="var(--card2)" stroke-width="8"/><circle cx="36" cy="36" r="${r}" fill="none" stroke="var(--accent)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 36 36)"/></svg>`;
}
function mvnExtrasHtml(t) {
  let gauge = '', ring = '';
  try {
    const n = dialNifty();
    if (n.has && isFinite(n.pct)) gauge = `<div class="mvn-half"><small>NIFTY 50 · ${esc(dayWord(true))}</small>${mvnSemi(0.5 + n.pct / 6)}<b>${esc(n.f.price)}</b><span class="${n.pct >= 0 ? 'gain' : 'loss'}">${C.fmtPct(n.pct)}</span></div>`;
  } catch (e) { }
  try {
    const goals = (S.settings && S.settings.v5 && S.settings.v5.goals) || [];
    const g0 = goals.filter(g => { return g && +g.target > 0; })[0];
    if (g0) {
      const p = t.value / (+g0.target);
      ring = `<div class="mvn-half"><small>${esc(g0.name || 'Goal')}</small>${mvnRingSvg(p)}<b>${Math.round(Math.max(0, Math.min(1, p)) * 100)}%</b><span class="muted">${C.fmtShort(t.value)} of ${C.fmtShort(+g0.target)}</span></div>`;
    }
  } catch (e) { }
  if (!gauge && !ring) return '';
  return `<div class="card mvn span2">${gauge}${ring}</div>`;
}
// 7.50: on the three light soft themes the silver astrolabe turns faintly behind the net worth card (css/kits-6-47-sculpted.css,
// .ast-bg). A small muted loop (img/cover-ast1-bg.mp4, ~0.3 MB) that is never precached; left out when the phone asks for less
// motion or saves data.
function astBgHtml() {
  if (!softTheme()) return '';
  try { if (heroReduced() || (navigator.connection && navigator.connection.saveData)) return ''; } catch (e) { }
  return '<video class="ast-bg" src="img/cover-ast1-bg.mp4" muted autoplay loop playsinline disablepictureinpicture preload="auto" aria-hidden="true" tabindex="-1"></video>';
}
function renderDashboard(el) {
  const t = summarizeForRender(scopeOpts());
  // 7.141: the last figures this device drew, kept so the panel can show them at once on the next open instead of
  // staying empty while 1.7 MB of scripts arrive (js/first-paint.js paints them). Nothing is invented: it is the
  // number this screen last showed, with the time it was saved.
  try { localStorage.setItem('fp_first', JSON.stringify({ t: Math.round(t.value), d: Math.round(t.dayChange), pct: t.dayChangePct, at: Date.now() })); } catch (e) { }
  const sc = scopeColor();
  const ledLayout = (layoutName() === 'led'); // 6.56: the Hardware LED panel layout draws its own top block
  let h = `<div class="dgrid">${(ledLayout ? ledPanelHtml(t) : '')}${dialHeroHtml(t)}${heroBannerHtml()}`;
  h += `<div class="card hero span2" style="${(sc ? `background:linear-gradient(135deg,${esc(sc)},var(--accent2))` : '')}">${astBgHtml()}<div class="lbl">${esc(isScoped() ? scopeName() + ' · net worth' : 'Family net worth')}${(clsApplies() ? ` · ${esc(viewClsLabel(clsFilter))} only <button type="button" class="cls-clear" data-clsclear="1" aria-label="Show every asset again">✕ Show all</button>` : '')}${(personFilter ? ` · ${personFolders(personFilter).length} folders` : '')}</div>`;
  if (!personFilter) h += `<div class="big">${C.fmtINR(t.value, 0)}</div>`;
  // 6.01: gauge for today's move (shown only by the Ice Dial, Sand Ring, Mint Arc, Lavender Pill and Graphite Knob themes); --g is 0..100, 50 = flat, +-3% = the ends
  if (!personFilter) h += `<span class="hero-gauge" aria-hidden="true" style="--g:${Math.max(4, Math.min(100, Math.round(50 + (t.dayChangePct || 0) * 50 / 3)))}">${C.fmtPct(t.dayChangePct)}</span>`;
  if (personFilter) h += personMetricsBlockHtml(t);
  else {
    h += `<div class="grid3"><div><small>Invested</small><b>${C.fmtShort(t.invested)}</b></div>`;
    h += `<div><small>Total P&amp;L</small><b>${sgn(t.pnl, C.fmtShort)}</b><small>${C.fmtPct(t.pnlPct)}</small></div>`;
    h += `<div><small>${dayWord()}</small><b>${sgn(t.dayChange, C.fmtShort)}</b><small>${C.fmtPct(t.dayChangePct)}</small>${(t.dayFlagged ? `<small class="day-flag" title="${esc(`Left out of the day change: ${t.dayFlags.slice(0, 8).join(', ')} (move over ±${C.DAY_PCT_MAX}% for a stock or ±${C.MF_DAY_PCT_MAX}% for a fund: price data looks wrong)`)}">⚠ ${t.dayFlagged} left out</small>` : '')}</div></div>`;
  }
  ((() => {
    // 7.180: this strip sits under the same total as Portfolio Breakdown, so it splits the same way. Gold here means
    // the gold line (SGBs and gold ETFs), Silver the silver line - otherwise the card would say Stocks 48,256 while the
    // breakdown under it said Stocks 8,598, which is exactly the kind of two-answers-on-one-screen he does not accept.
    const sp = (() => { const o = { stock: 0, mf: 0, fd: 0, gold: 0, silver: 0, bond: 0, other: 0 }; (t.rows || []).forEach(r => { const k = ledClsOf(r.h); o[k] = (o[k] || 0) + (+r.value || 0); }); return o; })();
    const parts = [['stock', 'Stocks'], ['mf', 'MF'], ['fd', 'FD'], ['gold', 'Gold'], ['silver', 'Silver'], ['bond', 'Bonds'], ['other', 'Other']].filter(k => { return Math.abs(sp[k[0]]) >= 1; });
    if (parts.length > 1) h += `<div class="nw-split">${parts.map(k => { return `<div><small>${k[1]}</small><b>${C.fmtShort(sp[k[0]])}</b></div>`; }).join('')}</div>`;
  }))();
  if (S.holdings.length) h += `<div class="ret-lbl">Returns · ${esc(isScoped() ? scopeName() : 'whole family')}</div>${heroReturnsHtml(t.rows)}`;
  h += `<div class="hero-status">${priceStatusHtml(t)}</div></div>`;
  h += reminderCardHtml();
  h += priceAlertsCardHtml();
  h += eveningSummaryCardHtml();
  h += mfPickHtml();

  if (!S.holdings.length) {
    h = `<div class="dgrid">${heroBannerHtml()}`;
    h += `<section class="card span2 empty-library-intro"><span class="empty-library-mark" aria-hidden="true">👋</span><div><p class="eyebrow">YOUR PORTFOLIO STARTS HERE</p><h2>Welcome to ${esc(APP_NAME)}</h2><p>Choose a first step below. Add your family and account details, then enter holdings manually or import a statement. Every option is a direct link into the app.</p></div></section>`;
    h += `<div class="empty-journeys span2" aria-label="Getting started journeys">${EMPTY_JOURNEYS.map(j => {
  return `<button type="button" class="empty-journey" data-empty-journey="${j[0]}"><span class="ej-icon" aria-hidden="true">${j[1]}</span><span class="ej-copy"><b>${esc(j[2])}</b><small>${esc(j[3])}</small></span><span class="ej-arrow" aria-hidden="true">›</span></button>`;
}).join('')}</div></div>`;
    el.innerHTML = h; bindCommon(el); return;
  }
  // KPI tiles
  const stocks = t.rows.filter(r => { return r.type === 'stock' && r.m.priceSource !== 'cost'; });
  const agg = A.aggregateStocks(t.rows, CACHE.quotes, CACHE.stats).sort((a, b) => { return b.value - a.value; });
  const pricedAgg = agg.filter(a => { return a.priceSource !== 'cost'; });
  const up = pricedAgg.filter(a => { return a.dayPct > 0; }).length;
  const dn = pricedAgg.filter(a => { return a.dayPct < 0; }).length;
  const inProfit = t.rows.filter(r => { return r.pnl > 0; }).length;
  const kbar = p => { return `<i class="kbar" aria-hidden="true"><u style="width:${Math.max(0, Math.min(100, Math.round(p || 0)))}%"></u></i>`; }; // 6.10: thin progress bar in the KPI cards of the 6.10 themes (hidden in the other looks)
  h += '<div class="kpis span2">';
  h += `<div class="kpi k1 tap" data-kpi="holdings" role="button" tabindex="0"><small>Holdings</small><b>${t.rows.length}</b><span>${(memberFilter ? 'in this folder' : (personFilter ? personFolders(personFilter).length + ' folders' : S.members.length + ' folders'))}</span>${kbar(t.rows.length ? pricedAgg.length / t.rows.length * 100 : 0)}</div>`;
  h += `<div class="kpi k2 tap" data-kpi="profit" role="button" tabindex="0"><small>In profit</small><b>${inProfit} / ${t.rows.length}</b><span>${(t.rows.length ? Math.round(inProfit / t.rows.length * 100) : 0)}% of holdings</span>${kbar(t.rows.length ? inProfit / t.rows.length * 100 : 0)}</div>`;
  h += `<div class="kpi k3 tap" data-kpi="breadth" role="button" tabindex="0"><small>Advances / declines</small><b><span class="up">${up}</span> / <span class="dn">${dn}</span></b><span>stocks · ${dayWord(true)}</span>${kbar(up + dn ? up / (up + dn) * 100 : 0)}</div>`;
  const dv = divIncome();
  h += `<div class="kpi k4 tap" data-kpi="dividends" role="button" tabindex="0"><small>Dividends (12 m)</small><b>${(dv ? C.fmtShort(isScoped() ? scopeIds().reduce((a, id) => { return a + (dv.byMember[id] || 0); }, 0) : dv.total) : '—')}</b><span>${(dv ? 'estimated, NSE ex-dates' : 'open Reports to load')}</span></div>`;
  h += '</div>';
  // 6.75: what he actually made - every figure here comes from a date and an amount he entered, and an imported figure
  // with no date is kept out of the year on purpose
  const RL = C.realizedLedger(S);
  const rFy = C.realizedThisFy(S);
  const rAny = RL.years.length || RL.undated.count;
  h += `<div class="card span2 realised-strip" id="realisedStrip" role="button" tabindex="0"><div class="row between wrap gap"><div class="grow"><h3 style="margin:0">Realised <span class="muted small">what you actually made · this financial year, Apr to Mar</span></h3><div class="small muted">${(RL.years.length ? RL.years[0].count + ' exit' + (RL.years[0].count === 1 ? '' : 's') + ' recorded this year' : 'no exits recorded this year yet')}${(RL.undated.count ? ' · ' + RL.undated.count + ' imported figure' + (RL.undated.count === 1 ? '' : 's') + ' with no date, kept separate' : '')}</div></div><div class="li-right"><b class="${(rAny ? cls(rFy) : 'muted')}">${(rAny ? sgn(rFy, v => { return C.fmtINR(v, 0); }) : '—')}</b><span class="muted">${(RL.total ? 'all time ' + C.fmtINR(RL.total, 0) : 'nothing recorded yet')}</span></div></div></div>`;
  if (typeof shortCardHtml === 'function') h += shortCardHtml();   // 6.75: he should never have to open each holding to find a wrong SHORT
  h += mvnExtrasHtml(t); // 6.10: Nifty gauge + goal ring, shown only by the 6.10 themes

  if (isGridLayout() || menuLayout() === 'grid') h += quickTilesHtml();
  h += moversStripHtml();   // 6.30: movers, one row, above the indices
  h += indicesCard('span2');
  // allocation by portfolio / class (2.6: each card has its own Stocks / Mutual funds / FDs chips)
  const clsItems = Object.keys(t.byClass).map(k => { return { label: C.CLASS_LABEL[k] || k, value: t.byClass[k], color: CLASS_COLOR[k] || '#999' }; }).filter(x => { return isFinite(x.value) && x.value > 0; }).sort((a, b) => { return b.value - a.value; });
  let tMem = null;
  let memItems = [];
  if (!memberFilter) {
    tMem = cardSummary('mem', t);
    memItems = S.members.map((m, i) => { return { label: m.name, value: tMem.byMember[m.name] || 0, color: m.color || Charts.PALETTE[i % Charts.PALETTE.length], id: m.id }; }).filter(x => { return x.value > 0; }).sort((a, b) => { return b.value - a.value; });
    if (tMem.byMember.Unassigned) memItems.push({ label: 'Unassigned', value: tMem.byMember.Unassigned, color: '#999' });
    h += `<div class="card alloc-card"><h3>Allocation by ${(personFilter ? 'folder' : 'folder (account)')}${clsTitle('mem')}</h3>${clsChipsHtml('mem')}${(memItems.length ? `<div class="donut-wrap"><canvas id="dMem"></canvas>${legend(memItems)}</div>` : `<div class="muted small">No ${esc(viewClsLabel(cardCls('mem')).toLowerCase())} in this view.</div>`)}</div>`;
  }
  if (clsItems.length > 1 || memberFilter || clsItems.some(c => { return c.label === C.CLASS_LABEL.fd; })) h += `<div class="card alloc-card"><h3>Asset allocation${(clsApplies() ? ` · ${esc(viewClsLabel(clsFilter))}` : '')}</h3><div class="donut-wrap"><canvas id="dClass"></canvas>${legend(clsItems)}</div></div>`;
  const tAl = cardSummary('alloc', t);
  const aggAl = tAl === t ? agg : A.aggregateStocks(tAl.rows, CACHE.quotes, CACHE.stats).sort((a, b) => { return b.value - a.value; });
  const allocItems = dashAllocItems(tAl, aggAl);
  const unclassN = (dashAlloc === 'sector' || dashAlloc === 'industry') ? aggAl.filter(a => { return !sectorOf(a.ys, a.symbol); }).length : 0;
  h += `<div class="card alloc-card" data-lgkind="${esc(dashAlloc)}"><h3>Allocation · ${esc((DASH_ALLOC.filter(d => { return d[0] === dashAlloc; })[0] || DASH_ALLOC[0])[1])}${clsTitle('alloc')}</h3>${clsChipsHtml('alloc')}<div class="chips an-tabs" id="dAllocTabs">${DASH_ALLOC.map(d => { return `<button type="button" class="chip${(dashAlloc === d[0] ? ' on' : '')}" data-dal="${d[0]}">${d[1]}</button>`; }).join('')}</div>${(allocItems.length ? `<div class="donut-wrap"><canvas id="dAlloc"></canvas>${legend(allocItems.slice(0, 12))}</div>` : `<div class="muted small">${(dashAlloc === 'sector' || dashAlloc === 'industry' ? (secJob ? 'Loading sector data…' : 'Nothing in this view.') : 'Nothing to show.')}</div>`)}<div class="row gap wrap mt"><button type="button" class="btn ghost sm" data-act="analysis">Full analysis ›</button>${((dashAlloc === 'sector' || dashAlloc === 'industry') && aggAl.length ? `<button type="button" class="btn ghost sm" data-act="setsector">✎ Set a stock\'s sector${(unclassN ? ` (${unclassN} unclassified)` : '')}</button>` : '')}</div></div>`;
  const tTop = cardSummary('top', t);
  const topCls = cardCls('top');
  const topStocks = topHoldingItems(tTop, tTop === t ? agg : null).slice(0, 10).map((a, i) => { a.color = Charts.PALETTE[i % Charts.PALETTE.length]; a.sub = (a.value / (tTop.value || 1) * 100).toFixed(1) + '%'; return a; });
  h += `<div class="card alloc-card"><h3>Top holdings by value${clsTitle('top')}</h3>${clsChipsHtml('top')}${(topStocks.length ? barsHtml(topStocks) : `<div class="muted small">No ${esc(viewClsLabel(topCls).toLowerCase())} in this view.</div>`)}</div>`;
  // heatmap
  h += heatCardHtml('tmap');
  if (!isScoped()) { h += familyHeatHtml(); h += personReturnsCardHtml(); }
  // portfolios
  if (!isScoped()) h += personsCardHtml(t);
  if (!memberFilter) {
    h += `<div class="card"><h3>${(personFilter ? esc(scopeName()) + ' · folders' : 'Folders / accounts')}</h3>`;
    let fh = '';
    let fn = 0;
    S.members.filter(m => { return inScope(m.id); }).map(m => { return { m: m, t: summarizeForRender({ memberId: m.id }) }; }).sort((a, b) => { return b.t.value - a.t.value; }).forEach(x => {
      const m = x.m;
      const mt = x.t;
      fn++;
      fh += `<div class="list-item${tintCls(mt.pnlPct)}" data-report="${esc(m.id)}"${retTint(mt.pnlPct)}><div class="avatar" style="background:${esc(m.color || '#999')}">${esc(initials(m.name))}</div>`;
      fh += `<div class="grow"><div class="li-title">${esc(m.name)}</div><div class="li-sub">${(personFilter ? '' : esc((person(m.personId) || {}).name || '') + ' · ')}${mt.rows.length} holdings · <span class="${cls(mt.dayChange)}">${sgn(mt.dayChange, C.fmtShort)} ${dayWord(true)}</span>${(mt.unpriced ? ` · <span class="warn-t">${mt.unpriced} counted at cost</span>` : '')}</div>`;
      fh += `<div class="mini-bar"><i style="width:${(mt.value / (t.value || 1) * 100).toFixed(1)}%;background:${esc(m.color || '#999')}"></i></div></div>`;
      fh += `<div class="li-right"><b>${C.fmtShort(mt.value)}</b><span class="${cls(mt.pnl)}">${sgn(mt.pnl, C.fmtShort)} (${C.fmtPct(mt.pnlPct)})</span></div></div>`;
    });
    h += cboxHtml('home-folders', fh, fn) + '</div>'; // 4.01: compact box
  }
  // movers
  if (stocks.length) {
    const movers = agg.filter(a => { return a.hasPrice && a.priceSource !== 'cost' && isFinite(a.dayPct); }).sort((a, b) => { return b.dayPct - a.dayPct; });
    h += `<div class="card"><h3>${dayWord()}\'s movers</h3><div class="movers">`;
    movers.slice(0, 5).concat(movers.slice(-5).reverse()).forEach((a, i) => {
      if (i === 5) h += '<div class="mv-sep"></div>';
      h += `<div class="mv" data-sym="${esc(a.ys)}" style="${heatBg(a.dayPct, 6)}"><b>${esc(a.label || a.symbol)}</b><span>${C.fmtINR(a.price)}</span><span class="${cls(a.dayPct)}">${C.fmtPct(a.dayPct)}</span></div>`;
    });
    h += '</div><button class="btn ghost sm" data-act="reports">All reports ›</button></div>';
  }
  // insights
  const ins = A.insights(S, ctxFull(), Object.assign(scopeOpts(), { events: evList(), dividends: dv })).slice(0, 6);
  if (ins.length) {
    h += `<div class="card"><h3>Insights <span class="badge">not investment advice</span></h3>${ins.map(insightHtml).join('')}</div>`;
  }
  // events
  const up2 = upcomingEvents(t.rows, 21);
  h += `<div class="card"><h3>Upcoming events</h3>${(CACHE.events ? (up2.length ? up2.slice(0, 8).map(eventHtml).join('') : '<div class="muted small">No results, dividends or corporate actions for your stocks in the next 3 weeks.</div>') : '<div class="muted small">Loading NSE corporate calendar…</div>')}</div>`;
  h += '<div id="plusSlot" class="plus-slot span2" hidden></div><div id="v5Slot" class="plus-slot span2" hidden></div>';
  // FDs
  const fds = t.rows.filter(r => { return r.type === 'fd' && r.m.fd && !r.m.fd.matured; }).sort((a, b) => { return a.m.fd.daysLeft - b.m.fd.daysLeft; }).slice(0, 4);
  // 6.75: a matured FD is out of net worth on its maturity date, so it is no longer in t.rows - but the money is real and
  // still his, so it is listed here as credit pending until he records what the bank paid
  const pendFds = (S.holdings || []).filter(x => { return x.type === 'fd' && C.fdPendingCredit(x) > 0; });
  if (fds.length || pendFds.length) {
    h += '<div class="card"><h3>Fixed deposits</h3>';
    pendFds.forEach(hh => {
      const f = C.fdValue(hh);
      const nm = (hh.bank || 'FD') + (hh.fdNo ? ` #${hh.fdNo}` : '');
      const mem = ((S.members || []).filter(m => { return m.id === hh.memberId; })[0] || {}).name || 'Unassigned';
      const amt = C.fdPendingCredit(hh);
      h += `<div class="list-item fd-dask" data-id="${esc(hh.id)}"><div class="grow"><div class="li-title">${esc(nm)} <span class="badge warn fd-unred">CREDIT PENDING</span></div><div class="li-sub">${esc(mem)} · matured ${C.fmtDate(f.maturityDate)}${(hh.maturityInstr === 'renew' ? ' · set to auto-renew' : '')}</div><div class="row wrap gap mt"><span class="small"><b>Renewed, or credit received?</b></span><button type="button" class="btn sm" data-fdact="autorenewed" data-fid="${esc(hh.id)}">↻ Renewed</button><button type="button" class="btn sm ghost" data-fdact="credit" data-fid="${esc(hh.id)}">Record credit</button></div></div><div class="li-right"><b>${C.fmtINR(amt, 0)}</b><span class="muted">credit pending</span></div></div>`;
    });
    fds.forEach(r => { h += `<div class="list-item" data-id="${r.id}"><div class="grow"><div class="li-title">${esc(r.name)}</div><div class="li-sub">${esc(r.member)} · matures in ${r.m.fd.daysLeft} days</div></div><div class="li-right"><b>${C.fmtINR(r.m.fd.maturity, 0)}</b><span class="muted">${C.fmtDate(r.m.fd.maturityDate)}</span></div></div>`; });
    h += '</div>';
  }
  h += '</div>';
  // 7.143: the finished dashboard is kept, markup and all, so the next open can draw the screen he expects instead of
  // a placeholder or a blank panel while 1.7 MB of scripts arrive. It is this device's own screen, written by this
  // device, and js/first-paint.js only ever draws it into an empty panel.
  try {
    if (h.length < 300000) localStorage.setItem('fp_dash_html', JSON.stringify({ h: h, at: Date.now(), tab: 'dashboard' }));
  } catch (e) { }
  el.innerHTML = h;
  // 6.34: the movers strip is wired here, on every render that draws it, not inside the indices refresh - that is
  // why its 5 / 10 min chips did nothing on a cold open
  if (typeof mvWire === 'function') mvWire();
  if (typeof bindShortCard === 'function') bindShortCard(el);
  const rs = $('#realisedStrip');
  if (rs) rs.onclick = () => { rpSec = 'realised'; setTab('reports'); };   // 6.75: the realised line opens the year table
  if ($('#plusSlot')) homePlus(t.rows);
  if ($('#v5Slot')) homeV5(t.rows);
  if ($('#dClass')) Charts.donut($('#dClass'), clsItems, (typeof dial7 === 'function' && dial7()) ? { size: 120, band: 0.14 } : { size: 120 });
  if ($('#dAlloc')) Charts.donut($('#dAlloc'), allocItems.slice(0, 12), (typeof dial7 === 'function' && dial7()) ? { size: 120, band: 0.14 } : { size: 120 });
  $$('[data-ccls]', el).forEach(b => { b.onclick = () => { const k = b.parentNode.getAttribute('data-ccard'); S.settings.cardCls = S.settings.cardCls || {}; S.settings.cardCls[k] = b.getAttribute('data-ccls'); save(); render(true); }; });
  if (typeof bindDialEntries === 'function') bindDialEntries(el);
  $$('[data-act="setsector"]', el).forEach(b => { b.onclick = () => { setSectorFlow(aggAl); }; });
  // 7.32: one tap brings back every asset when a class (Stocks, Funds, FDs, Gold) is narrowing Home
  $$('[data-clsclear]', el).forEach(b => { b.onclick = e => { if (e) e.stopPropagation(); setClsFilter(''); }; });
  $$('[data-dal]', el).forEach(b => { b.onclick = () => { dashAlloc = b.getAttribute('data-dal'); S.settings.dashAlloc = dashAlloc; save(); render(true); }; });
  $$('[data-act="analysis"]', el).forEach(b => { b.onclick = () => { anSec = { sector: 'sector', industry: 'industry', person: 'mix', broker: 'mix', fdbank: 'fd' }[dashAlloc] || 'sector'; setTab('analysis'); }; });
  if ($('#dMem')) Charts.donut($('#dMem'), memItems, (typeof dial7 === 'function' && dial7()) ? { size: 130, band: 0.14 } : { size: 130 });
  bindHeatCard(el, 'tmap', t.rows);
  drawFamilyHeat(el);
  bindCommon(el);
  $$('[data-report]', el).forEach(n => { n.onclick = () => { openPortfolioReport(n.getAttribute('data-report')); }; });
  $$('[data-person]', el).forEach(n => { n.onclick = () => { openPerson(n.getAttribute('data-person')); }; });
  $$('[data-sym]', el).forEach(n => { if (!n.classList.contains('tm-cell')) n.onclick = () => { openStockBySym(n.getAttribute('data-sym')); }; });
  $$('[data-topid]', el).forEach(n => { n.onclick = () => { openHolding(n.getAttribute('data-topid')); }; });
  $$('[data-act="unpriced"]', el).forEach(n => { n.onclick = showUnpriced; });
  $$('[data-act="reports"]', el).forEach(n => { n.onclick = () => { setTab('reports'); }; });
  $$('video.ast-bg', el).forEach(v => { try { v.muted = true; const pr = v.play(); if (pr && pr.catch) pr.catch(() => { }); } catch (e) { } });
  // 7.47: the Add buttons on the 3D home tops open the same add sheet as Holdings (they were drawn but not wired here)
  $$('[data-act="add"]', el).forEach(n => { n.onclick = () => { if (S.members && S.members.length) chooseAddType(); else if (typeof startEmptySetup === 'function') startEmptySetup(chooseAddType); else chooseAddType(); }; });
  $$('[data-qt]', el).forEach(n => { n.onclick = () => { setTab(n.getAttribute('data-qt')); }; });
  $$('[data-kpi]', el).forEach(n => {
    const go = () => {
      const k = n.getAttribute('data-kpi');
      if (k === 'holdings') { mainHoldFilter.pnl = ''; setTab('holdings'); }
      else if (k === 'profit') { mainHoldFilter.pnl = 'gain'; setTab('holdings'); }
      else if (k === 'breadth') openBreadth();
      else openDividends();
    };
    n.onclick = go; n.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
  });
  if (ledLayout) { bindLedPanel(el); ledHistory(); } // 6.56: once a day, only while this layout is on screen
  ensureEvents();loadIndices();
  clearTimeout(renderDashboard._rt);renderDashboard._rt = setTimeout(() => { if (Date.now() - (renderDashboard._st || 0) > 10 * 60000) { renderDashboard._st = Date.now(); ensureStats(); } ensureMfRefs(); }, 1200);
}

// ---------------- report data loaders (cached in localStorage via CACHE) ----------------
function ctxFull() { return { quotes: CACHE.quotes, navs: CACHE.navs, stats: CACHE.stats || {} }; }
function nseSymSet() { const s = {}; S.holdings.forEach(h => { if (h.type === 'stock' && h.symbol && (h.exchange || 'NSE') === 'NSE') s[String(h.symbol).toUpperCase()] = 1; }); return s; }
function evList() { return (CACHE.events && CACHE.events.list) || []; }
var divMemo = { key: '', v: null };
function divIncome() {
  if (!CACHE.events) return null;
  const key = CACHE.events.t + '|' + S.holdings.length;
  if (divMemo.key !== key) divMemo = { key: key, v: A.dividendIncome(S.holdings, evList(), {}) };
  return divMemo.v;
}
function rowSyms(rows) { const s = {}; rows.forEach(r => { if (r.type === 'stock') s[String(r.h.symbol).toUpperCase()] = 1; }); return s; }
function upcomingEvents(rows, days) {
  const syms = rowSyms(rows);
  const now = Date.now() - 86400000;
  return evList().filter(e => { return syms[e.sym] && e.date >= now && e.date <= now + (days + 1) * 86400000; });
}
var EV_ICON = { results: '📊', board: '🏛️', dividend: '💰', bonus: '🎁', split: '✂️', rights: '📜', buyback: '🔄', demerger: '🧬', other: '📌' };
function eventHtml(e) {
  const d = `<div class="ev-d"><b>${new Date(e.date).toLocaleDateString('en-IN', { day: 'numeric', timeZone: 'UTC' })}</b><span>${new Date(e.date).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' })}</span></div>`;
  const main = `<div class="li-title">${(EV_ICON[e.type] || '📌')} ${esc(e.sym)} <span class="badge ev-${esc(e.type)}">${esc(e.type === 'results' ? 'RESULTS' : e.type.toUpperCase())}</span></div><div class="li-sub">${esc(e.text)}${(e.type !== 'results' && e.type !== 'board' ? ' · ex-date' : '')}</div>`;
  const rows = eventExtra(e);
  if (!rows) return `<div class="ev">${d}<div class="grow">${main}</div></div>`;   // nothing more than its own line: flat, no tap
  const key = 'ev:' + e.sym + '|' + e.date + '|' + e.type + '|' + String(e.text || '').slice(0, 24);
  const open = INS_OPEN[key] === 'open';
  return `<div class="ev${(open ? ' ins-open' : '')}">${d}<div class="grow">${main}<button class="ev-btn" type="button" data-ins="${esc(key)}" aria-expanded="${(open ? 'true' : 'false')}">${(open ? bi('Hide details', '\u091b\u093f\u092a\u093e\u090f\u0902') : bi('Details', '\u092c\u094d\u092f\u094c\u0930\u093e'))} <span class="ins-chev" aria-hidden="true">▾</span></button><div class="ev-list">${rows.map(r => { return `<div class="ins-row${(r.wide ? ' wrap' : '')}"><span class="ins-n">${esc(r.label)}</span><b class="ins-v">${esc(r.num)}</b></div>`; }).join('')}</div></div></div>`;
}
// 6.26: an Insights row opens in place, so the number it shows can be checked against the stocks behind it.
// The summary line he scans stays as it is while the row is closed. The open state is kept per row for the session,
// because the screen re-renders on every price refresh and a row that closed itself would be worse than no row.
var INS_OPEN = {};
var INS_CAP = 8;
// 6.27: an Upcoming events row opens in place, the same way an Insights row does - same state map, same handler.
// Only a row with something real to add opens: the company name, a record date, a dividend amount, or a detail the
// feed carries beyond the one line. A row that would only repeat itself stays flat, with no chevron and no tap.
var EV_TYPES = { results: ['Results', '\u0928\u0924\u0940\u091c\u0947'], board: ['Board meeting', '\u092c\u094b\u0930\u094d\u0921 \u092c\u0948\u0920\u0915'], dividend: ['Dividend', '\u0932\u093e\u092d\u093e\u0902\u0936'], bonus: ['Bonus', '\u092c\u094b\u0928\u0938'], split: ['Stock split', '\u0938\u094d\u091f\u0949\u0915 \u0938\u094d\u092a\u094d\u0932\u093f\u091f'], rights: ['Rights', '\u0930\u093e\u0907\u091f\u094d\u0938'], buyback: ['Buyback', '\u092c\u093e\u092f\u092c\u0948\u0915'], demerger: ['Demerger', '\u0921\u0940\u092e\u0930\u094d\u091c\u0930'], other: ['Corporate action', '\u0915\u0949\u0930\u094d\u092a\u094b\u0930\u0947\u091f \u090f\u0915\u094d\u0936\u0928'] };
function evTypeName(t) { const p = EV_TYPES[t] || EV_TYPES.other; return bi(p[0], p[1]); }
function eventCompany(sym) {
  const s = String(sym || '').toUpperCase();
  let out = '';
  (S.holdings || []).forEach(h => { if (!out && h.type === 'stock' && String(h.symbol || '').toUpperCase() === s) out = h.name || ''; });
  return out;
}
function eventDay(ms) { return ms ? new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : ''; }
function eventExtra(e) {
  const co = eventCompany(e.sym);
  const detail = String(e.text || '').trim();
  const hasMore = !!(co && co.toUpperCase().indexOf(String(e.sym || '').toUpperCase()) < 0) || !!e.recDate || (isFinite(e.amount) && e.amount > 0) || /\u2014|—/.test(detail);
  if (!hasMore) return null;
  const rows = [];
  if (co) rows.push({ label: bi('Company', '\u0915\u0902\u092a\u0928\u0940'), num: co });
  rows.push({ label: bi('Event', '\u0918\u091f\u0928\u093e'), num: evTypeName(e.type) });
  rows.push({ label: bi('Date', '\u0924\u093e\u0930\u0940\u0916'), num: eventDay(e.date) });
  if (e.recDate) rows.push({ label: bi('Record date', '\u0930\u093f\u0915\u0949\u0930\u094d\u0921 \u0924\u093e\u0930\u0940\u0916'), num: eventDay(e.recDate) });
  if (isFinite(e.amount) && e.amount > 0) rows.push({ label: bi('Dividend', '\u0932\u093e\u092d\u093e\u0902\u0936'), num: '\u20b9' + e.amount + ' ' + bi('per share', '\u092a\u094d\u0930\u0924\u093f \u0936\u0947\u092f\u0930') });
  if (detail) rows.push({ label: bi('Detail', '\u0935\u093f\u0935\u0930\u0923'), num: detail, wide: 1 });
  rows.push({ label: bi('Source', '\u0938\u094d\u0930\u094b\u0924'), num: (e.src === 'nse-ca' ? bi('NSE corporate actions', 'NSE \u0915\u0949\u0930\u094d\u092a\u094b\u0930\u0947\u091f \u090f\u0915\u094d\u0936\u0928') : bi('NSE board meetings and results', 'NSE \u092c\u094b\u0930\u094d\u0921 \u092c\u0948\u0920\u0915 \u0914\u0930 \u0928\u0924\u0940\u091c\u0947')) });
  return rows;
}
function insightHtml(i) {
  const rows = (i.rows || []);
  if (!i.key || !rows.length) return `<div class="ins ins-${esc(i.level)}"><span class="ins-i">${i.icon}</span><div class="grow"><b>${esc(i.title)}</b><div class="li-sub">${esc(i.detail || '')}</div></div></div>`;
  const st = INS_OPEN[i.key] || '';
  const open = st === 'open' || st === 'all';
  const all = st === 'all';
  const body = rows.map((r, k) => { return `<div class="ins-row${(k >= INS_CAP && !all ? ' ins-more' : '')}"><span class="ins-n">${esc(r.label)}</span><b class="ins-v">${esc(r.num)}</b></div>`; }).join('');
  const more = rows.length > INS_CAP ? `<button class="ins-all" type="button" data-ins-all="${esc(i.key)}">${(all ? 'Show first ' + INS_CAP : 'See all ' + rows.length)}</button>` : '';
  return `<div class="ins ins-${esc(i.level)}${(open ? ' ins-open' : '')}${(all ? ' ins-expanded' : '')}"><span class="ins-i">${i.icon}</span><div class="grow"><button class="ins-head" type="button" data-ins="${esc(i.key)}" aria-expanded="${(open ? 'true' : 'false')}"><b>${esc(i.title)}</b><span class="ins-chev" aria-hidden="true">▾</span></button><div class="li-sub">${esc(i.detail || '')}</div><div class="ins-list"${(rows.length > INS_CAP ? ' data-cap="' + INS_CAP + '"' : '')}>${body}</div>${more}</div></div>`;
}
// one delegated listener for every Insights row on every screen; the cards themselves are re-rendered constantly
function insWire() {
  if (insWire.done || typeof document === 'undefined') return;
  insWire.done = true;
  document.addEventListener('click', ev => {
    const t = ev.target;
    if (!t || !t.closest) return;
    const head = t.closest('[data-ins]');
    if (head) {
      const el = head.closest('.ins') || head.closest('.ev'); if (!el) return;
      const key = head.getAttribute('data-ins');
      const open = el.classList.toggle('ins-open');
      if (!open) el.classList.remove('ins-expanded');
      INS_OPEN[key] = open ? (el.classList.contains('ins-expanded') ? 'all' : 'open') : '';
      head.setAttribute('aria-expanded', open ? 'true' : 'false');
      // an events row carries its own label, so the label has to follow the tap as well as the chevron
      if (head.classList.contains('ev-btn')) head.innerHTML = esc(open ? bi('Hide details', '\u091b\u093f\u092a\u093e\u090f\u0902') : bi('Details', '\u092c\u094d\u092f\u094c\u0930\u093e')) + ' <span class="ins-chev" aria-hidden="true">\u25be</span>';
      ev.preventDefault(); return;
    }
    const btn = t.closest('[data-ins-all]');
    if (btn) {
      const el = btn.closest('.ins'); if (!el) return;
      const key = btn.getAttribute('data-ins-all');
      const ex = el.classList.toggle('ins-expanded');
      INS_OPEN[key] = ex ? 'all' : 'open';
      const n = el.querySelectorAll('.ins-row').length;
      btn.textContent = ex ? ('Show first ' + INS_CAP) : ('See all ' + n);
      ev.preventDefault();
    }
  }, true);
}
insWire();

var evJob = null;
function ensureEvents(force) {
  if (evJob) return evJob;
  const pollEnd = !C.isPollWindow() ? C.lastPollEnd() : 0;
  if (!force && CACHE.events && CACHE.events.ok && (CACHE.events.day === istDayKey() || (pollEnd && CACHE.events.t >= pollEnd))) return Promise.resolve();
  if (!force && CACHE.events && CACHE.events.t && Date.now() - CACHE.events.t < 5 * 60000) return Promise.resolve(); // 2.19.1: a failed load no longer retries in a render loop
  const set = nseSymSet();if (!Object.keys(set).length) return Promise.resolve();
  const now = Date.now();
  const D = 86400000;
  const P = A.nseDateParam;
  const evUrl = `https://www.nseindia.com/api/event-calendar?index=equities&from_date=${P(now - 60 * D)}&to_date=${P(now + 90 * D)}`;
  const caUrl = `https://www.nseindia.com/api/corporates-corporateActions?index=equities&from_date=${P(now - 365 * D)}&to_date=${P(now + 90 * D)}`;
  const res = { ev: null, ca: null };
  evJob = Promise.all([
    httpGet(evUrl).then(t => { res.ev = A.parseNseEvents(t, set); }).catch(e => { res.evErr = e.message; }),
    httpGet(caUrl).then(t => { res.ca = A.parseNseActions(t, set); }).catch(e => { res.caErr = e.message; })
  ]).then(() => {
    const old = CACHE.events || {};
    const list = (res.ev || (old.list || []).filter(e => { return e.src === 'nse-ev'; })).concat(res.ca || (old.list || []).filter(e => { return e.src === 'nse-ca'; }));
    CACHE.events = { day: istDayKey(), t: Date.now(), list: A.dedupeEvents(list), ok: !!(res.ev && res.ca), err: [res.evErr, res.caErr].filter(Boolean).join('; ') };
    saveCache(); evJob = null;
    if (tab === 'dashboard' || tab === 'reports') render(true);
  });
  return evJob;
}

var statsJob = null, statsProgress = null, statsTried = {};
function ensureStats(force) {
  if (statsJob) return statsJob;
  CACHE.stats = CACHE.stats || {};
  const today = istDayKey();
  const qk = A.periodRefs().qeKey;
  const pollEnd = !C.isPollWindow() ? C.lastPollEnd() : 0;
  const tnow = Date.now(); statsTried = statsTried || {};
  const syms = stockSymbols().filter(s => {
    if (!force && CACHE.noprice && CACHE.noprice[s]) return false;
    const st = CACHE.stats[s];
    const settled = st && st.qeKey === qk && ('firstTrade' in st) && (istDayKey(st.ts) === today || (pollEnd && st.ts >= pollEnd));
    return force || (!settled && !(tnow - (statsTried[s] || 0) < 5 * 60000));
  });
  if (!syms.length) return Promise.resolve();
  syms.forEach(s => { statsTried[s] = tnow; }); // 2.19.1: failed symbols wait 5 min instead of looping
  const batches = []; for (let i = 0; i < syms.length; i += 20) batches.push(syms.slice(i, i + 20));
  let done = 0; statsProgress = { done: 0, total: syms.length };
  function upd() { const p = $('#statsProg'); if (p) { p.querySelector('i').style.width = (statsProgress.done / statsProgress.total * 100).toFixed(0) + '%'; p.querySelector('span').textContent = statsProgress.done + ' / ' + statsProgress.total; } }
  function round(list) {
    const failed = [];
    return pool(list, 2, (b, idx) => {
      return yahoo(`/v7/finance/spark?symbols=${b.map(encodeURIComponent).join(',')}&range=max&interval=1mo`, false, idx).then(t => {
        const m = A.parseSparkStats(t);
        b.forEach(s => { const st = m[s]; if (st) { CACHE.stats[s] = { ts: Date.now(), ath: st.ath, atl: st.atl, athClose: st.athClose, atlClose: st.atlClose, athDate: st.athDate, atlDate: st.atlDate, athSince: st.athSince, high52: st.high52, low52: st.low52, yeClose: st.yeClose, qeClose: st.qeClose, yeKey: st.yeKey, qeKey: st.qeKey, firstTrade: st.firstTrade || 0, listClose: st.listClose, m1Close: st.m1Close }; } });
        done += b.length; statsProgress.done = Math.min(done, syms.length); upd();
      }, () => { failed.push(b); });
    }).then(() => { return failed; });
  }
  statsJob = round(batches).then(f => { return f.length ? round(f) : f; }).then(() => {
    saveCache(); statsJob = null; statsProgress = null;
    if (tab === 'reports' || tab === 'dashboard' || tab === 'stocks') render(true);
  });
  return statsJob;
}

// shareholding pattern (screener.in via relay), cached a week per symbol
var SH_TTL = 7 * 86400000;
function loadShareholding(sym, force) {
  CACHE.sh = CACHE.sh || {};
  const c = CACHE.sh[sym];
  if (!force && c && Date.now() - c.ts < SH_TTL) return Promise.resolve(c.d);
  return httpGet(`https://www.screener.in/company/${encodeURIComponent(sym)}/`).then(t => {
    const d = A.parseScreenerShareholding(t);
    CACHE.sh[sym] = { ts: Date.now(), d: d }; saveCache();
    return d;
  });
}
var shJob = null, shProgress = null;
function loadShareholdingTop(n) {
  if (shJob) return shJob;
  const t = C.summarize(S, ctx(), scopeOpts());
  const agg = A.aggregateStocks(t.rows, CACHE.quotes, CACHE.stats).filter(a => { return a.exchange === 'NSE' || !a.exchange; }).sort((a, b) => { return b.value - a.value; });
  const list = agg.filter(a => { const c = (CACHE.sh || {})[a.symbol]; return !c || Date.now() - c.ts >= SH_TTL; }).slice(0, n || 30);
  if (!list.length) return Promise.resolve();
  shProgress = { done: 0, total: list.length };
  shJob = pool(list, 1, a => { return loadShareholding(a.symbol).catch(() => { }).then(() => { shProgress.done++; const p = $('#shProg'); if (p) p.textContent = shProgress.done + ' / ' + shProgress.total; }); }).then(() => {
    shJob = null; shProgress = null; if (tab === 'reports') render(true);
  });
  return shJob;
}
function shareholdingCard(sym) {
  return `<div class="card"><h3>Shareholding pattern <span class="muted small">screener.in</span></h3><div id="shBox" data-shsym="${esc(sym)}" class="muted small">Loading…</div></div>`;
}
function fillShareholding(box, sym) {
  if (!box) return;
  loadShareholding(sym).then(d => {
    if (!document.body.contains(box)) return;
    if (!d) { box.textContent = `Shareholding pattern not available for ${sym}.`; return; }
    const n = d.quarters.length;
    const from = Math.max(0, n - 6);
    const ch = A.shareholdingChange(d);
    let x = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Holder</th>${d.quarters.slice(from).map(q => { return `<th class="num">${esc(q)}</th>`; }).join('')}<th class="num">QoQ</th></tr></thead><tbody>`;
    [['Promoters', d.promoters], ['FIIs', d.fiis], ['DIIs', d.diis], ['Public', d.public]].forEach(r => {
      const a = r[1] || [];
      const dl = a[n - 1] - a[n - 2];
      x += `<tr><td>${r[0]}</td>${a.slice(from).map(v => { return `<td class="num">${(isFinite(v) ? v.toFixed(2) + '%' : '—')}</td>`; }).join('')}<td class="num ${cls(dl)}">${(isFinite(dl) ? (dl > 0 ? '+' : '') + dl.toFixed(2) : '—')}</td></tr>`;
    });
    x += '</tbody></table></div>';
    if (ch && ch.flags.length) x += `<div class="flags">${ch.flags.map(f => { return `<span class="badge ${(f.bad ? 'neg' : 'pos')}">${esc(f.t)}</span>`; }).join(' ')}</div>`;
    x += '<p class="hint">Quarter-end holding % from screener.in. Promoter pledge data is not available from this source.</p>';
    box.classList.remove('muted', 'small');box.innerHTML = x;
  }).catch(e => { if (document.body.contains(box)) box.textContent = `Shareholding unavailable: ${e.message}`; });
}

// ---------------- market indices heatmap (one Yahoo spark batch) ----------------
var INDICES = [['^NSEI', 'NIFTY 50'], ['^BSESN', 'SENSEX'], ['^NSEBANK', 'NIFTY BANK'], ['^CNXIT', 'NIFTY IT'], ['^CNXAUTO', 'NIFTY AUTO'], ['^CNXPHARMA', 'NIFTY PHARMA'],
  ['^CNXFMCG', 'NIFTY FMCG'], ['^CNXMETAL', 'NIFTY METAL'], ['^CNXREALTY', 'NIFTY REALTY'], ['^CNXENERGY', 'NIFTY ENERGY'], ['^CNXFIN', 'NIFTY FIN SERVICE'], ['^CNXPSUBANK', 'NIFTY PSU BANK'],
  ['^CNXINFRA', 'NIFTY INFRA'], ['^CNXMEDIA', 'NIFTY MEDIA'], ['^CNX100', 'NIFTY 100'], ['^NSEMDCP50', 'NIFTY MIDCAP 50'], ['NIFTY_MIDCAP_100.NS', 'NIFTY MIDCAP 100'], ['^CNXSC', 'NIFTY SMALLCAP 100'], ['^INDIAVIX', 'INDIA VIX']];
var idxJob = null;
function loadIndices(force) {
  if (idxJob) return idxJob;
  const c = CACHE.indices;
  if (quoteFresh(c, force, quoteTtl())) return Promise.resolve();
  if (typeof upxIndexSync === 'function') { try { upxIndexSync(force); } catch (e) { } }   // 6.28: Upstox first
  idxJob = sparkBatch(INDICES.map(i => { return i[0]; })).then(m => {
    // 6.28: an index Upstox answered for keeps the Upstox price and its age; Yahoo only fills the rest.
    const old = (CACHE.indices && CACHE.indices.q) || {};
    Object.keys(m || {}).forEach(sym => { const u = old[sym]; if (u && u.src === 'upstox' && Date.now() - (+u.ts || 0) < 2 * 60000) m[sym] = u; });
    CACHE.indices = { ts: Date.now(), q: m }; saveCache();
  }).catch(e => { if (CACHE.indices) CACHE.indices.err = e.message; }).then(() => {
    idxJob = null;
    $$('.idx-box').forEach(b => { b.innerHTML = indicesInner(); bindIndexTiles(b); });
    if (typeof mvWire === 'function') mvWire();   // 6.30: the movers strip's window toggle and its list
  });
  return idxJob;
}
// Index heatmap: same colour scale and tile look as the advances / declines heatmap (green / red, intensity = % change).
// Benchmarks first, then sector indices sorted by today's move. Tap a tile for its level and previous close.
var IDX_BENCH = { '^NSEI': 1, '^BSESN': 1, '^NSEBANK': 1, '^CNX100': 1, '^NSEMDCP50': 1, 'NIFTY_MIDCAP_100.NS': 1, '^CNXSC': 1, '^INDIAVIX': 1 };
var IDX_CAP = 2; // indices move less than single stocks: full colour at ±2%
function indexRows() {
  const c = CACHE.indices; if (!c || !c.q) return [];
  const ttl = (typeof quoteTtl === 'function') ? quoteTtl() : 60000;
  return INDICES.map(i => {
    const q = c.q[i[0]]; if (!q || !isFinite(q.price)) return null;
    const age = q.time ? Date.now() - (+q.time || 0) : NaN;
    return { sym: i[0], name: i[1], price: q.price, prevClose: q.prevClose, pct: q.prevClose ? (q.price - q.prevClose) / q.prevClose * 100 : NaN,
      bench: !!IDX_BENCH[i[0]], vix: i[0] === '^INDIAVIX', src: q.src || 'yahoo', time: q.time || 0,
      age: age, old: isFinite(age) ? age > ttl : false };
  }).filter(Boolean);
}
function idxSrcText(r) {
  const src = (r.src === 'upstox') ? ('Upstox ' + (r.sym === '^BSESN' ? 'BSE' : 'NSE')) : 'Yahoo, may be delayed';
  const when = r.time ? (typeof clockIST === 'function' ? clockIST(r.time) : '') : '';
  return src + (when ? ' · ' + when : '');
}
function indexTile(r, dark) {
  // VIX up = more fear, so it is coloured inversely
  const colPct = r.vix ? -r.pct : r.pct;
  const tip = r.name + ' ' + C.fmtPct(r.pct) + (r.vix ? ' (volatility: up = more fear)' : '') + ' · ' + idxSrcText(r) + (r.old ? ' · ' + bi('old', 'पुराना') : '');
  return `<button type="button" class="idx-tile${(r.bench ? ' bench' : '')}${(r.old ? ' idx-old' : '')}" data-idx="${esc(r.sym)}" style="background:${A.heatColor(colPct, IDX_CAP, dark)}" title="${esc(tip)}"><b>${esc(r.name)}</b><span class="lv">${C.fmtNum(r.price, 2)}</span><span class="p">${C.fmtPct(r.pct)}</span></button>`;
}
function indicesInner() {
  const c = CACHE.indices;
  if (!c || !c.q) return '<div class="muted small">Loading indices…</div>';
  const dark = isDark();
  const rows = indexRows();
  if (!rows.length) return `<div class="muted small">Indices unavailable right now${(c.err ? ` (${esc(c.err)})` : '')}.</div>`;
  const bench = rows.filter(r => { return r.bench; });
  const sect = rows.filter(r => { return !r.bench; }).sort((a, b) => { return (isFinite(b.pct) ? b.pct : -99) - (isFinite(a.pct) ? a.pct : -99); });
  const nonVix = rows.filter(r => { return !r.vix && isFinite(r.pct); });
  const up = nonVix.filter(r => { return r.pct > 0; }).length;
  const dn = nonVix.filter(r => { return r.pct < 0; }).length;
  let x = `<div class="idx-sum"><span class="up">▲ ${up} up</span><span class="dn">▼ ${dn} down</span>${(nonVix.length - up - dn ? '<span>' + (nonVix.length - up - dn) + ' flat</span>' : '')}</div>`;
  x += `<div class="idx-heat bench">${bench.map(r => { return indexTile(r, dark); }).join('')}</div>`;
  if (sect.length) x += `<div class="idx-sub">Sectors</div><div class="idx-heat">${sect.map(r => { return indexTile(r, dark); }).join('')}</div>`;
  x += `<div class="heat-legend"><span>-${IDX_CAP}%</span><i></i><span>+${IDX_CAP}%</span></div>`;
  // 6.28: the footer tells the truth about which source each number came from, and names the ones Upstox does not carry
  const upxRows = rows.filter(r => { return r.src === 'upstox'; });
  const yhRows = rows.filter(r => { return r.src !== 'upstox'; });
  const srcLine = (upxRows.length ? `Upstox ${(upxRows.some(r => { return r.sym === '^BSESN'; }) ? 'BSE / NSE' : 'NSE')}` : 'Yahoo Finance')
    + (yhRows.length ? ` · Yahoo for ${yhRows.map(r => { return r.name; }).join(', ')} (no Upstox key)` : '');
  x += `<div class="hint" style="margin-top:4px">${esc(srcLine)} · ${fmtTime(c.ts)}${(c.err ? ' · last refresh failed' : '')} · India VIX coloured inversely (up = more fear)</div>`;
  return x;
}
function bindIndexTiles(root) {
  $$('.idx-tile', root || document).forEach(b => {
    b.onclick = () => {
      const r = indexRows().filter(x => { return x.sym === b.getAttribute('data-idx'); })[0]; if (!r) return;
      // 7.90: a tile opens the index's own sheet - the family's holdings in it and, where a list exists, the companies
      // the index is made of. INDIA VIX has no shares in it, so it stays a plain tile that only reports its level.
      if (!r.vix && typeof openIdxSheet === 'function') { openIdxSheet(r.sym); return; }
      toast(r.name + ' ' + C.fmtNum(r.price, 2) + ' · ' + C.fmtPct(r.pct) + (isFinite(r.prevClose) ? ` · prev close ${C.fmtNum(r.prevClose, 2)}` : ''));
    };
  });
}
// ---------------- 7.90: an index tile's own sheet ----------------
// A tile answers "how is this index today". Tapping it has to answer the two things that number cannot: which of the
// family's holdings are in the index, and which shares the index is made of. Neither is guessed.
//  - holdings: matched against the index's own constituent list, ISIN first and then the NSE symbol (a statement can
//    carry one without the other), in the same family scope Home is showing - a class filter on Home does not shrink it;
//  - constituents: data/nse/index-constituents.json, written once a day from NSE Indices' own files (SENSEX from the
//    Wikipedia page BSE's own article transcludes, and named as such on the sheet), printed with the date the file
//    carries, so a stale list can never pass for today's.
// Nothing is dropped quietly: the line above the holdings says how many matched, how many carry no price, and how many
// could not be checked at all.
var IDX_CONST = { data: null, at: 0, err: '', job: null };
function idxConstLoad(force) {
  if (IDX_CONST.job) return IDX_CONST.job;
  if (!force && IDX_CONST.data && (Date.now() - IDX_CONST.at) < 6 * 3600 * 1000) return Promise.resolve(IDX_CONST.data);
  IDX_CONST.job = fetch('data/nse/index-constituents.json', { cache: 'no-store', credentials: 'same-origin' })
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(j => { IDX_CONST.data = j; IDX_CONST.at = Date.now(); IDX_CONST.err = ''; return j; })
    .catch(e => { IDX_CONST.err = (e && e.message) || String(e); return IDX_CONST.data; })
    .then(d => { IDX_CONST.job = null; return d; });
  return IDX_CONST.job;
}
function idxConstEntry(name) {
  const d = IDX_CONST.data;
  const e = d && d.indices && d.indices[name];
  return (e && e.rows && e.rows.length) ? e : null;
}
function idxDateText(iso) {
  const p = String(iso || '').split('-');
  if (p.length !== 3) return String(iso || '');
  const m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return (+p[2]) + ' ' + (m[(+p[1]) - 1] || '') + ' ' + p[0];
}
// the family's stocks, in the same scope the Home screen is showing
function idxFamilyStocks() {
  try {
    const t = summarizeForRender(scopeOpts('stock'));
    return ((t && t.rows) || []).filter(r => { return (+r.value || 0) > 0.5; });
  } catch (e) { return []; }
}
function idxSymOf(h) {
  try { if (window.NseData && NseData.nseSymbol) { const s = NseData.nseSymbol(h); if (s) return s; } } catch (e) { }
  return String((h && h.symbol) || '').toUpperCase().replace(/\.(NS|BO)$/, '').trim();
}
// which of the family's stocks are in this index, which are not, and which could not be checked at all
function idxSplit(rows) {
  const byIsin = {}, bySym = {};
  (rows || []).forEach(c => {
    if (c && c[1]) byIsin[String(c[1]).toUpperCase()] = 1;
    if (c && c[0]) bySym[String(c[0]).toUpperCase()] = 1;
  });
  const inIdx = [], out = [], blind = [];
  idxFamilyStocks().forEach(r => {
    const h = r.h || {};
    const isin = String(h.isin || '').trim().toUpperCase();
    const sym = idxSymOf(h);
    if (!isin && !sym) { blind.push(r); return; }
    if ((isin && byIsin[isin]) || (sym && bySym[sym])) inIdx.push(r); else out.push(r);
  });
  return { inIdx: inIdx, out: out, blind: blind };
}
// 7.90: a sector index covers more of the family than the index itself does, so the sheet also names the stocks the
// app's own sector map puts in that sector and the index leaves out. The names are the ones js/sectors.js already uses.
// NIFTY PSU BANK has no entry: the sector map knows "Banks" but not which of them are state owned, so nothing is claimed.
var IDX_SECTOR = {
  'NIFTY BANK': { sector: 'Financial Services', ind: ['Banks'] },
  'NIFTY IT': { sector: 'Technology' },
  'NIFTY AUTO': { sector: 'Consumer Cyclical', ind: ['Automobiles', 'Auto components'] },
  'NIFTY PHARMA': { sector: 'Healthcare' },
  'NIFTY FMCG': { sector: 'Consumer Defensive' },
  'NIFTY METAL': { sector: 'Basic Materials' },
  'NIFTY REALTY': { sector: 'Real Estate' },
  'NIFTY ENERGY': { sector: 'Energy' },
  'NIFTY FIN SERVICE': { sector: 'Financial Services' },
  'NIFTY INFRA': { sector: 'Industrials' },
  'NIFTY MEDIA': { sector: 'Communication Services' }
};
function idxInSector(r, spec) {
  if (!spec) return false;
  let s = null;
  try { s = (window.Sectors && Sectors.lookup) ? Sectors.lookup((r.h || {}).symbol, [r.name]) : null; } catch (e) { s = null; }
  if (!s) return false;
  if (spec.ind && spec.ind.length) return spec.ind.indexOf(s.industry) >= 0;
  return s.sector === spec.sector;
}
var idxTab = 'hold';
function openIdxSheet(sym) {
  idxTab = 'hold';
  const r0 = indexRows().filter(x => { return x.sym === sym; })[0];
  if (!r0) return;
  const name = r0.name;
  const from = ledFrom, to = ledToIdx();
  const SR = window.SheetRows || null;
  const winOf = r => {
    const native = (from === 0 && to === LED_LAST) ? 'day' : ((from === LED_LAST && to === LED_LAST) ? 'all' : '');
    const pct = ledRowPct(r, from, to);
    let amt = NaN;
    if (native === 'day') amt = +r.dayChange;
    else if (native === 'all') amt = +r.pnl;
    else { const e = ledEnds(r, from, to); amt = e ? e.v1 - e.v0 : NaN; }
    return { pct: pct, amt: amt };
  };
  const headHtml = () => {
    const rr = indexRows().filter(x => { return x.sym === sym; })[0] || r0;
    return '<div class="idx-sh-head"><small class="dds-lbl">' + esc(name) + '</small>' +
      '<b class="dds-val">' + C.fmtNum(rr.price, 2) + '</b>' +
      '<span class="dds-day ' + (isFinite(rr.pct) ? cls(rr.pct) : 'muted') + '">' + (isFinite(rr.pct) ? C.fmtPct(rr.pct) : '—') + ' · today</span>' +
      '<small class="dds-sub">' + esc(idxSrcText(rr)) + (isFinite(rr.prevClose) ? ' · prev close ' + C.fmtNum(rr.prevClose, 2) : '') + '</small></div>';
  };
  // 7.94: one row per stock. The family holds the same company in several folders - Jio Financial 200 + 60, Eternal
  // 130 + 550, ITC 55 + 25 - and listing them per folder made one stock appear twice and the rows disagree with the
  // total. They are merged on ISIN, else on the exact symbol, never on the name, so TMPV (Tata Motors Passenger
  // Vehicles) and Tata Motors stay apart. Quantity, invested and value are added up and the folders are named on the
  // sub line, so nothing is hidden.
  // 7.102: THE merge rule lives in js/idxmerge-7-102.js, so it can be tested on its own and there is exactly one copy
  // of it. Same symbol on the same exchange is the same stock; with no symbol, the same ISIN; with neither, the name.
  // Different symbols never merge, and a name that carries a face value ("HFCL LIMITED EQ1/-") is cleaned for display.
  const idxMerge = list => {
    const IM = window.IdxMerge || null;
    if (IM && IM.merge) return IM.merge(list, { symOf: idxSymOf, fmtNum: C.fmtNum });
    return (list || []).slice();
  };
  // a merged row's window figure is its holdings' values added up, exactly as the class sheet does it
  const winIdx = r => {
    if (!r.members) return winOf(r);
    const native = (from === 0 && to === LED_LAST) ? 'day' : ((from === LED_LAST && to === LED_LAST) ? 'all' : '');
    let v0 = 0, v1 = 0, seen = 0;
    r.members.forEach(m => { const e = ledEnds(m, from, to); if (e) { v0 += e.v0; v1 += e.v1; seen++; } });
    let amt = NaN;
    if (native === 'day') amt = +r.dayChange;
    else if (native === 'all') amt = +r.pnl;
    else amt = seen ? (v1 - v0) : NaN;
    const pct = (native === 'day') ? +r.dayChangePct : ((native === 'all') ? +r.pnlPct : (v0 > 0 ? (v1 - v0) / v0 * 100 : NaN));
    return { pct: pct, amt: amt };
  };
  // 7.94: two buttons, not two long lists one under the other. The holdings come first because that is what he opened it
  // for; the constituents are one tap away.
  const tabBtn = (id, label) => '<button type="button" class="idx-tab' + (idxTab === id ? ' on' : '') + '" data-idxtab="' + id + '" role="tab" aria-selected="' + (idxTab === id) + '">' + label + '</button>';
  const tabsHtml = () => '<div class="idx-tabs" role="tablist">' + tabBtn('hold', 'Your holdings') + tabBtn('const', 'What\u2019s in the index') + '</div>';
  const noListLine = () => name === 'SENSEX'
    ? 'The constituent list for SENSEX is not published by NSE Indices, and BSE does not publish a machine-readable one, so this sheet cannot say which of your holdings are in it.'
    : 'The constituent list for ' + name + ' is not in the app\u2019s data file right now, so this sheet cannot say which of your holdings are in it.';
  const holdingsHtml = () => {
    const e = idxConstEntry(name);
    if (!e) {
      const why = (IDX_CONST.err ? ' (' + IDX_CONST.err + ')' : (IDX_CONST.data || name === 'SENSEX' ? '' : ' \u00B7 still loading'));
      return '<div class="idx-sh-sec"><p class="hint">' + esc(noListLine()) + esc(why) + ' The level above is live either way.</p></div>';
    }
    const s = idxSplit(e.rows);
    const merged = idxMerge(s.inIdx);
    const tot = merged.reduce((a, r) => { return a + (+r.value || 0); }, 0);
    const noPx = merged.filter(r => { return !((r.m && r.m.hasPrice && +r.m.price > 0)); }).length;
    const bits = [merged.length + (merged.length === 1 ? ' stock' : ' stocks') + ' in ' + name];
    if (s.inIdx.length !== merged.length) bits.push('held in ' + (s.inIdx.length - merged.length) + ' extra folder rows, added up here');
    // 7.102: say it out loud when two rows were joined on the symbol and not on an ISIN
    if (merged.onSymbol) bits.push(merged.onSymbol + ' merged on the symbol, not on an ISIN');
    if (noPx) bits.push(noPx + ' without a price');
    if (s.out.length) bits.push(s.out.length + ' of your other stocks ' + (s.out.length === 1 ? 'is' : 'are') + ' not in this index');
    if (s.blind.length) bits.push(s.blind.length + ' with no ISIN or symbol, so ' + (s.blind.length === 1 ? 'it' : 'they') + ' could not be checked');
    let x = '<div class="idx-sh-sec"><p class="hint">' + esc(bits.join(' \u00B7 ')) + '</p>';
    x += merged.length
      ? (SR ? SR.tableHtml(merged, 'stock', winIdx, '') : '<p class="hint">' + esc(merged.length + ' stocks') + '</p>')
      : '<p class="hint">None of your holdings are in this index.</p>';
    if (merged.length) x += '<p class="hint idx-sh-tot">Total ' + C.fmtShort(tot) + ' across ' + merged.length + (merged.length === 1 ? ' stock' : ' stocks') + '</p>';
    const spec = IDX_SECTOR[name];
    if (spec) {
      // 7.102: the sector list merges on the same rule - HFCL appears twice in the family and showed twice here
      const extra = idxMerge(s.out.filter(r => { return idxInSector(r, spec); }));
      if (extra.length) {
        x += '<div class="idx-sh-t idx-sh-t2">In this sector, not in the index</div>' +
          '<p class="hint">' + esc(extra.length + (extra.length === 1 ? ' holding' : ' holdings') + ' the app\u2019s sector map puts in ' + (spec.ind && spec.ind.length ? spec.ind.join(' / ') : spec.sector) + (extra.onSymbol ? ' \u00B7 ' + extra.onSymbol + ' merged on the symbol, not on an ISIN' : '')) + '</p>' +
          (SR ? SR.tableHtml(extra, 'stock', winIdx, '') : '');
      }
    }
    return x + '</div>';
  };
  const constHtml = () => {
    const e = idxConstEntry(name);
    if (!e) {
      if (!IDX_CONST.data && !IDX_CONST.err && name !== 'SENSEX') return '<div class="idx-sh-sec"><p class="hint">Loading the constituent list\u2026</p></div>';
      return '<div class="idx-sh-sec"><p class="hint">' + esc(name === 'SENSEX' ? 'The list of companies in SENSEX is not available.' : 'No constituent list for ' + name + ' is available, so the companies in it are not shown here.') + '</p></div>';
    }
    const d = IDX_CONST.data;
    const mine = {};
    idxFamilyStocks().forEach(r => {
      const h = r.h || {};
      const i = String(h.isin || '').trim().toUpperCase();
      const sy = idxSymOf(h);
      if (i) mine['i:' + i] = 1;
      if (sy) mine['s:' + sy] = 1;
    });
    let rows = '';
    (e.rows || []).forEach(c => {
      const sy = String(c[0] || '').toUpperCase();
      const isin = String(c[1] || '').toUpperCase();
      const held = (isin && mine['i:' + isin]) || (sy && mine['s:' + sy]);
      rows += '<div class="idx-c-row"><span class="idx-c-sym">' + esc(sy) + '</span><span class="idx-c-nm">' + esc(c[2] || '') + '</span><span class="idx-c-own">' + (held ? 'held' : '') + '</span></div>';
    });
    return '<div class="idx-sh-sec"><p class="hint">' + esc((e.rows || []).length + ((e.rows || []).length === 1 ? ' company' : ' companies')) + ' \u00B7 as on ' + esc(idxDateText(d.asOf)) + ' \u00B7 ' + esc(e.src || 'NSE Indices') + '</p>' +
      '<div class="idx-c-list">' + rows + '</div></div>';
  };
  openSheet('\u25C9 ' + name, body => {
    const draw = () => {
      body.innerHTML = '<div class="dds">' + headHtml() + tabsHtml() + (idxTab === 'hold' ? holdingsHtml() : constHtml()) + '</div>';
      $$('[data-idxtab]', body).forEach(b => { b.onclick = () => { idxTab = b.getAttribute('data-idxtab'); draw(); }; });
    };
    draw();
    if (!IDX_CONST.data) idxConstLoad().then(draw);
  }, '', { size: 'form' });
}
function indicesCard(extraCls) { return `<div class="card idx-card ${(extraCls || '')}"><h3>Market indices · today <span class="muted small">heatmap</span></h3><div class="idx-box">${indicesInner()}</div></div>`; }

// ---------------- family: persons and their folders ----------------
function personTotals(pid) { const ids = personFolders(pid).map(m => { return m.id; }); return summarizeForRender({ memberIds: ids }); }
function personHeatPct(t) {
  if (heatMode !== 'day') return t.pnlPct;
  const prev = t.value - t.dayChange;
  return prev ? t.dayChange / prev * 100 : NaN;
}
function personStatsHtml(t) {
  return `<div class="li-right three-lines"><span class="metric-line"><small>Total amount</small><b>${C.fmtShort(t.value)}</b></span><span class="metric-line"><small>${dayWord()} profit</small><b class="${cls(t.dayChange)}">${sgn(t.dayChange, C.fmtShort)}</b></span><span class="metric-line"><small>Total profit</small><b class="${cls(t.pnl)}">${sgn(t.pnl, C.fmtShort)}</b></span></div>`;
}
function personMetricsBlockHtml(t) {
  return `<div class="person-metrics"><div><small>Total amount</small><b>${C.fmtShort(t.value)}</b></div><div><small>${dayWord()} profit</small><b class="${cls(t.dayChange)}">${sgn(t.dayChange, C.fmtShort)}</b><small>${C.fmtPct(t.dayChangePct)}</small></div><div><small>Total profit</small><b class="${cls(t.pnl)}">${sgn(t.pnl, C.fmtShort)}</b><small>${C.fmtPct(t.pnlPct)}</small></div></div>`;
}
function personsCardHtml(t) {
  const ps = (S.persons || []).filter(p => { return personFolders(p.id).length; });
  if (!ps.length) return '';
  let h = '<div class="card"><h3>By person <span class="muted small">tap for combined view</span></h3>';
  ps.map(p => { return { p: p, t: personTotals(p.id) }; }).sort((a, b) => { return b.t.value - a.t.value; }).forEach(x => {
    const p = x.p;
    const pt = x.t;
    const n = personFolders(p.id).length;
    const heatPct = personHeatPct(pt);
    h += `<div class="list-item${tintCls(heatPct)}" data-person="${esc(p.id)}"${retTint(heatPct)}><div class="avatar" style="background:${esc(p.color || '#999')}">${esc(initials(p.name))}</div>`;
    h += `<div class="grow"><div class="li-title">${esc(p.name)}${entityBadge(p)}</div><div class="li-sub">${n} folder${(n > 1 ? 's' : '')} · ${pt.rows.length} holdings</div>`;
    h += `<div class="mini-bar"><i style="width:${(pt.value / (t.value || 1) * 100).toFixed(1)}%;background:${esc(p.color || '#999')}"></i></div></div>`;
    h += personStatsHtml(pt) + '</div>';
  });
  return h + '</div>';
}
function entityBadge(p) { return p.entity && p.entity !== 'Individual' ? ` <span class="badge ent">${esc(p.entity)}</span>` : ''; }

// ---------------- Analysis: sector-wise and more ----------------
var anSec = 'sector', secJob = null;
// 2.6: your choice > bundled NSE/BSE map (js/sectors.js) > Yahoo (if it answered) > company-name keywords
function holdingBySym(ys) { for (let i = 0; i < S.holdings.length; i++) { const h = S.holdings[i]; if (h.type === 'stock' && h.symbol && C.yahooSymbol(h.symbol, h.exchange) === ys) return h; } return null; }
function sectorOf(ys, sym, h) {
  const key = C.cleanSymbol(sym || '').toUpperCase();
  const o = (S.sectorOverride || {})[key] || (S.sectorOverride || {})[String(sym).toUpperCase()];
  if (o) return typeof o === 'string' ? { sector: o, industry: o, manual: true } : { sector: o.sector, industry: o.industry || o.sector, manual: true };
  h = h || holdingBySym(ys);
  const q = CACHE.quotes[ys] || {};
  const names = h ? [C.stockLabel(h), h.name, C.knownName(h.isin), C.knownName(h.symbol), q.name] : [q.name];
  const st = window.Sectors ? Sectors.lookup(key, names.filter(Boolean)) : null;
  if (st && !st.guess) return st;
  const c = (CACHE.sectors || {})[ys]; if (c && c.sector) return c;
  return st || null;
}
function mfCatOf(h) {
  const o = (S.sectorOverride || {})[`MF:${(h.schemeCode || h.name)}`];
  if (o) return { sector: o.sector || o, industry: o.industry || o.sector || o, manual: true };
  return window.Sectors ? Sectors.mfCategory(h.name, h.category) : { sector: 'Mutual funds', industry: 'Mutual funds' };
}
function sectorLineHtml(h) {
  if (!h) return '';
  if (h.type === 'stock') {
    const s = sectorOf(C.yahooSymbol(h.symbol, h.exchange), h.symbol, h);
    return `<div class="sec-line">🏭 <b>${esc(s ? s.sector : 'Unclassified')}</b>${(s && s.industry && s.industry !== s.sector ? ` · ${esc(s.industry)}` : '')}${(s && s.manual ? ' <span class="badge">set by you</span>' : (s && s.guess ? ' <span class="badge">from name</span>' : ''))} <button type="button" class="btn sm ghost" data-setsec="${esc(h.symbol)}">✎ Sector</button></div>`;
  }
  if (h.type === 'mf') { const c = mfCatOf(h); return `<div class="sec-line">🧺 <b>${esc(c.sector)}</b> · ${esc(c.industry)}</div>`; }
  return '';
}
function ensureSectors() {
  if (secJob) return secJob;
  CACHE.sectors = CACHE.sectors || {};
  const need = stockSymbols().filter(ys => { const st = sectorOf(ys, ys.replace(/\.(NS|BO)$/, '')); if (st && !st.guess) return false; const c = CACHE.sectors[ys]; return !c || (!c.sector && Date.now() - (c.t || 0) > 7 * DAYMS); }).slice(0, 40);
  if (!need.length) return Promise.resolve();
  secJob = pool(need, 3, ys => {
    return yahoo(`/v1/finance/search?q=${encodeURIComponent(ys)}&quotesCount=3&newsCount=0`).then(t => {
      const j = JSON.parse(t);
      const q = (j.quotes || []).filter(x => { return x.symbol === ys; })[0] || (j.quotes || [])[0] || {};
      CACHE.sectors[ys] = { sector: q.sectorDisp || q.sector || '', industry: q.industryDisp || q.industry || '', t: Date.now() };
    }).catch(() => { CACHE.sectors[ys] = { sector: '', industry: '', t: Date.now() }; });
  }).then(() => { secJob = null; saveCache(); if (tab === 'analysis' || tab === 'dashboard') render(true); });
  return secJob;
}

// dashboard: extra allocation views next to Asset allocation
var DASH_ALLOC = [['sector', '🏭 Sector'], ['industry', '🔧 Industry'], ['person', '👪 Person'], ['broker', '🏦 Broker / account'], ['equity', '📈 Stocks vs funds vs FD'], ['mcap', '📏 Market cap'], ['fdbank', '🏛 FD by bank']];
var dashAlloc = 'sector';
// 2.6: per-card asset-class chips (unset = follow the menu's Asset type filter)
function cardCls(k) { const cc = S.settings.cardCls || {}; return cc[k] !== undefined && cc[k] !== null ? cc[k] : (clsApplies() ? clsFilter : ''); }
function cardSummary(k, tDefault) {
  const c = cardCls(k);
  const g = clsApplies() ? clsFilter : '';
  return c === g ? tDefault : summarizeForRender(scopeOpts(c));
}
function clsChipsHtml(k) { const cur = cardCls(k); return `<div class="chips cls-chips" data-ccard="${k}">${viewClsList().map(c => { return `<button type="button" class="chip sm${(cur === c[0] ? ' on' : '')}" data-ccls="${c[0]}">${(c[0] ? c[1] : '🧩 All')}</button>`; }).join('')}</div>`; }
function clsTitle(k) { const c = cardCls(k); return c ? ` · ${esc(viewClsLabel(c))}` : ''; }
function topHoldingItems(tt, aggPre) {
  const out = [];
  const agg = aggPre || A.aggregateStocks(tt.rows, CACHE.quotes, CACHE.stats);
  // 3.14: inv = invested (cost; FD principal) shown next to the current value
  agg.forEach(a => { out.push({ label: a.label || a.symbol, value: a.value, inv: a.invested, attr: ` data-sym="${esc(a.ys)}"` }); });
  const mf = {};
  tt.rows.forEach(r => {
    if (r.type === 'stock' || !(r.value > 0)) return;
    if (r.type === 'mf') { const k = `mf:${(r.h.schemeCode || r.name)}`; if (!mf[k]) { mf[k] = { label: `🧺 ${r.name}`, value: 0, inv: 0, attr: ` data-topid="${esc(r.id)}"` }; out.push(mf[k]); } mf[k].value += r.value; mf[k].inv += r.invested || 0; }
    else out.push({ label: (r.type === 'fd' ? `🏦 ${(r.h.bank || 'FD')}${(r.m.fd && r.m.fd.maturityDate ? ` · ${C.fmtDate(r.m.fd.maturityDate)}` : '')}` : (CLASS_ICON[r.cls] || '💼') + ' ' + r.name) + ' · ' + r.member, value: r.value, inv: r.invested, attr: ` data-topid="${esc(r.id)}"` });
  });
  return out.sort((a, b) => { return b.value - a.value; });
}
function dashAllocItems(t, agg) {
  const map = {};
  const add = (k, v) => { if (v > 0) map[k] = (map[k] || 0) + v; };
  if (dashAlloc === 'sector' || dashAlloc === 'industry') {
    ensureSectors();
    const ind = dashAlloc === 'industry';
    agg.forEach(a => { const s = sectorOf(a.ys, a.symbol); const lab = s ? (ind ? (s.industry || s.sector) : s.sector) : 'Unclassified'; add((s && s.guess) ? lab + ' (from name)' : lab, a.value); }); // 7.66: a guess is labelled
    // 2.6: funds by category (equity / debt / hybrid…), FDs and other assets get their own slices instead of "Unclassified"
    t.rows.forEach(r => {
      if (r.type === 'stock') return;
      if (r.type === 'mf') { const c = mfCatOf(r.h); add(ind ? `MF · ${c.industry}` : c.sector, r.value); }
      else if (r.type === 'fd') add(ind ? `FD · ${(r.h.bank || 'Bank')}` : 'Fixed deposits', r.value);
      else add(C.CLASS_LABEL[r.cls] || 'Other', r.value);
    });
  } else if (dashAlloc === 'person') {
    t.rows.forEach(r => {
      const m = member(r.memberId);
      const p = m && person(m.personId);
      add(p ? p.name : 'Unassigned', r.value);
    });
  } else if (dashAlloc === 'broker') {
    t.rows.forEach(r => { const m = member(r.memberId); add(m ? (m.broker || kindLabel(m.kind)) : 'Unassigned', r.value); });
  } else if (dashAlloc === 'equity') {
    t.rows.forEach(r => { add(r.type === 'stock' ? 'Stocks' : r.type === 'mf' ? 'Mutual funds' : r.type === 'fd' ? 'Fixed deposits' : r.cls === 'sgb' ? 'SGBs' : r.cls === 'bond' ? 'Bonds' : 'Other', r.value); });
  } else if (dashAlloc === 'mcap') {
    agg.forEach(a => { add(C.CAP_LABEL[capOfH({ symbol: a.symbol, isin: a.isin, name: a.name })], a.value); });
    const cm = {}; C.CAP_ORDER.forEach(k => { cm[C.CAP_LABEL[k]] = C.CAP_COLOR[k]; });
    return C.CAP_ORDER.map(k => { return C.CAP_LABEL[k]; }).filter(l => { return map[l] > 0; }).map(l => { return { label: l, value: map[l], color: cm[l] }; });
  } else if (dashAlloc === 'fdbank') {
    t.rows.forEach(r => { if (r.type === 'fd') add(r.h.bank || 'FD', r.value); });
  }
  return Object.keys(map).map(k => { return { label: k, value: map[k] }; }).sort((a, b) => { return b.value - a.value; })
    .map((it, i) => { it.color = it.label === 'Unclassified' ? '#999' : (it.label === 'Fixed deposits' ? CLASS_COLOR.fd : Charts.PALETTE[i % Charts.PALETTE.length]); return it; });
}


// =====================================================================
// v2.5.0: market-cap split, period returns, heatmaps, Stocks / MF / FD menus, hero banner, ID review
// =====================================================================

// ---------------- market cap (Large / Mid / Small / Micro, SEBI / AMFI ranks) ----------------
function capOfH(h) { return C.capOf(h, S.capOverride || {}); }
function capGroups(agg) {
  const g = {}; C.CAP_ORDER.forEach(k => { g[k] = { key: k, name: C.CAP_LABEL[k], value: 0, invested: 0, pnl: 0, day: 0, items: [] }; });
  agg.forEach(a => {
    const k = capOfH({ symbol: a.symbol, isin: a.isin, name: a.name });
    const x = g[k]; x.value += a.value; x.invested += a.invested; x.pnl += a.pnl; x.day += a.dayChange || 0; x.items.push(a);
  });
  return C.CAP_ORDER.map(k => { return g[k]; }).filter(x => { return x.items.length; });
}
function capItems(groups) { return groups.map(g => { return { label: g.name, value: Math.max(0, g.value), color: C.CAP_COLOR[g.key] }; }).filter(i => { return i.value > 0; }); }
function capBadge(h) { const k = capOfH(h); return `<span class="badge cap cap-${k}">${esc(k === 'none' ? 'Unclassified' : C.CAP_LABEL[k].replace(' cap', ''))}</span>`; }
// allocation card: donut + table with value / weight / P&L per bucket
function capCardHtml(agg, canvasId, extraCls) {
  const tot = agg.reduce((s, a) => { return s + Math.max(0, a.value); }, 0);
  const groups = capGroups(agg);
  if (!groups.length) return '';
  let h = `<div class="card ${(extraCls || '')}"><h3>Market cap split <span class="muted small">Large · Mid · Small · Micro</span></h3>`;
  h += `<div class="donut-wrap"><canvas id="${canvasId}"></canvas>${legend(capItems(groups))}</div>`;
  h += `<div class="tbl-wrap mt"><table class="tbl cap-tbl"><thead><tr><th>Bucket</th><th class="num">Stocks</th><th class="num">Value</th><th class="num">Weight</th><th class="num">P&amp;L</th></tr></thead><tbody>${groups.map(g => {
  return `<tr data-capk="${g.key}"><td><i class="dot" style="background:${C.CAP_COLOR[g.key]}"></i>${esc(g.name)}</td><td class="num">${g.items.length}</td><td class="num">${C.fmtShort(g.value)}</td><td class="num">${(g.value / (tot || 1) * 100).toFixed(1)}%</td><td class="num ${cls(g.pnl)}">${sgn(g.pnl, C.fmtShort)}<small>${C.fmtPct(g.invested ? g.pnl / g.invested * 100 : 0)}</small></td></tr>`;
}).join('')}</tbody></table></div>`;
  h += `<p class="hint">SEBI / AMFI ranks: top 100 by market cap = Large, 101–250 = Mid, 251–500 = Small, the rest = Micro. Built-in list (approx. AMFI H2 2025); ${(groups.some(g => { return g.key === 'none'; }) ? 'stocks not in it show as Unclassified. ' : '')}<a href="#" data-act="setcap">Set the bucket for a stock</a>.</p></div>`;
  return h;
}
function setCapFlow(agg, onDone) {
  picker('Which stock?', agg.map(a => { const k = capOfH({ symbol: a.symbol, isin: a.isin, name: a.name }); const o = (S.capOverride || {})[String(a.symbol).toUpperCase()]; return { label: a.label || a.symbol, sub: C.CAP_LABEL[k] + (o ? ' (set by you)' : ''), value: a.symbol }; }), sym => { setCapFor(sym, onDone); });
}
function setCapFor(sym, onDone) {
  const key = C.cleanSymbol(sym).toUpperCase();
  picker(`Market cap for ${key}`, ['large', 'mid', 'small', 'micro', 'etf'].map(k => { return { label: C.CAP_LABEL[k], value: k, on: (S.capOverride || {})[key] === k }; }).concat([{ label: '↺ Use the built-in list', value: '__clear' }]), v => {
    S.capOverride = S.capOverride || {};
    if (v === '__clear') delete S.capOverride[key]; else S.capOverride[key] = v;
    save(); toast(key + ': ' + (v === '__clear' ? 'built-in classification' : C.CAP_LABEL[v])); if (onDone) onDone(); else render(true);
  });
}
function bindCapCard(el, agg, canvasId) {
  const c = $(`#${canvasId}`, el); if (c) Charts.donut(c, capItems(capGroups(agg)), { size: 120 });
  $$('[data-act="setcap"]', el).forEach(a => { a.onclick = e => { e.preventDefault(); setCapFlow(agg); }; });
  $$('[data-capk]', el).forEach(r => { r.onclick = () => { stockFilter.cap = r.getAttribute('data-capk'); setTab('stocks'); }; });
}

// ---------------- returns: this year (YTD), this quarter (QTD), yearly (XIRR / CAGR) ----------------
// Start-of-period values: stocks = monthly close of the month before (Yahoo spark, cached in CACHE.stats),
// mutual funds = NAV on the last day before the period (mfapi.in history, cached in CACHE.mfRef), FDs = accrued value
// on that day (calculated). Holdings bought inside the period start at cost. PPF / EPF / other assets have no history
// and are left out (the coverage line says how much of net worth the figure covers).
var mfRefJob = null;
function ensureMfRefs() {
  if (mfRefJob) return mfRefJob;
  CACHE.mfRef = CACHE.mfRef || {};
  const ref = A.periodRefs();
  const today = istDayKey();
  const codes = {};S.holdings.forEach(h => { if (h.type === 'mf' && h.schemeCode) codes[h.schemeCode] = 1; });
  const need = Object.keys(codes).filter(c => { const r = CACHE.mfRef[c]; return !r || r.qeKey !== ref.qeKey || (r.fail && istDayKey(r.ts) !== today); });
  if (!need.length) return Promise.resolve();
  mfRefJob = pool(need, 2, code => {
    return httpGet(`https://api.mfapi.in/mf/${encodeURIComponent(code)}`, null, { pri: true }).then(t => {
      const j = JSON.parse(t);
      const d = (j && j.data) || [];
      let ye = NaN;
      let qe = NaN;
      for (let i = 0; i < d.length; i++) { // newest first: first NAV dated before the period start
        const dt = C.parseDate(d[i].date); if (!dt) continue; const ms = +dt - 5.5 * 3600000;
        if (isNaN(qe) && ms < ref.qStart) qe = parseFloat(d[i].nav);
        if (isNaN(ye) && ms < ref.yStart) { ye = parseFloat(d[i].nav); break; }
      }
      CACHE.mfRef[code] = { ts: Date.now(), yeKey: ref.yeKey, qeKey: ref.qeKey, ye: ye, qe: qe };
    }).catch(() => { CACHE.mfRef[code] = { ts: Date.now(), fail: 1 }; });
  }).then(() => { mfRefJob = null; saveCache(); if (tab === 'dashboard' || tab === 'mfs') render(true); });
  return mfRefJob;
}
function periodReturn(rows, which) {
  const ref = A.periodRefs();
  const start = which === 'ytd' ? ref.yStart : ref.qStart;
  const key = which === 'ytd' ? ref.yeKey : ref.qeKey;
  let v0 = 0;
  let v1 = 0;
  let covered = 0;
  let total = 0;
  rows.forEach(r => {
    if (r.type === 'stock' && r.h.position === 'short') return;
    total += Math.max(0, r.value);
    const bd = C.parseDate(r.h.buyDate || r.h.startDate);
    const boughtIn = bd && +bd >= start;
    let s0 = NaN;
    if (r.type === 'stock') {
      if (boughtIn) s0 = r.invested;
      else { const st = (CACHE.stats || {})[C.yahooSymbol(r.h.symbol, r.h.exchange)]; const px = st && (which === 'ytd' ? (st.yeKey === key ? st.yeClose : NaN) : (st.qeKey === key ? st.qeClose : NaN)); if (px > 0 && r.m.priceSource !== 'cost') s0 = (+r.h.qty || 0) * px; }
    } else if (r.type === 'mf') {
      if (boughtIn) s0 = r.invested;
      else { const mr = (CACHE.mfRef || {})[r.h.schemeCode]; const nv = mr && !mr.fail && (which === 'ytd' ? (mr.yeKey === key ? mr.ye : NaN) : (mr.qeKey === key ? mr.qe : NaN)); if (nv > 0 && r.m.hasPrice) s0 = (+r.h.units || 0) * nv; }
    } else if (r.type === 'fd') {
      const f = r.m.fd; if (!f || !f.maturityDate) return;
      if (+f.maturityDate <= start) return; // matured before the period: no change inside it
      s0 = boughtIn ? (+r.h.principal || 0) : C.fdValue(r.h, new Date(start)).current;
    }
    if (isFinite(s0) && s0 > 0) { v0 += s0; v1 += r.value; covered += Math.max(0, r.value); }
  });
  return { gain: v1 - v0, pct: v0 ? (v1 - v0) / v0 * 100 : NaN, cover: total ? covered / total * 100 : 0, label: which === 'ytd' ? `This year (${ref.year})` : `This quarter (Q${ref.quarter})` };
}
function yearlyReturn(rows) {
  const xr = A.portfolioXirr(rows.filter(r => { return !(r.type === 'stock' && r.h.position === 'short'); }));
  if (isFinite(xr.rate)) return { pct: xr.rate * 100, label: 'XIRR', sub: 'per year, from buy dates' };
  let inv = 0;
  let val = 0;
  rows.forEach(r => { if (r.invested > 0) { inv += r.invested; val += r.value; } });
  if (xr.avgDays >= 365 && inv > 0 && val > 0) return { pct: (Math.pow(val / inv, 365 / xr.avgDays) - 1) * 100, label: 'CAGR', sub: `approx., avg holding ${(xr.avgDays / 365).toFixed(1)} yrs` };
  return { pct: inv ? (val - inv) / inv * 100 : NaN, label: 'Total return', sub: 'simple (no buy dates)' };
}
function returnsSet(rows) { return { ytd: periodReturn(rows, 'ytd'), qtd: periodReturn(rows, 'qtd'), yr: yearlyReturn(rows) }; }
function retCell(label, pct, sub, gain) {
  return `<div><small>${esc(label)}</small><b>${(isFinite(pct) ? C.fmtPct(pct) : '—')}</b>${(isFinite(gain) && gain ? `<small>${sgn(gain, C.fmtShort)}</small>` : '')}<small>${esc(sub || '')}</small></div>`;
}
function heroReturnsHtml(rows) {
  const R = returnsSet(rows);
  const loading = !!statsJob || !!mfRefJob;
  const cov = p => { return isFinite(p.pct) ? (p.cover < 99 ? `covers ${Math.round(p.cover)}%` : 'all holdings') : (loading ? 'loading…' : 'no history yet'); };
  return `<div class="grid3 ret3">${retCell(R.ytd.label, R.ytd.pct, cov(R.ytd), R.ytd.gain)}${retCell(R.qtd.label, R.qtd.pct, cov(R.qtd), R.qtd.gain)}${retCell(`Yearly · ${R.yr.label}`, R.yr.pct, R.yr.sub)}</div>`;
}
// v2.7.8: split of net worth by asset class (stocks / mutual funds / FDs / other: PPF, EPF, NPS, gold, bonds...)
function classSplit(t) {
  const o = { stock: 0, mf: 0, fd: 0, sgb: 0, bond: 0, other: 0 };
  (t.rows || []).forEach(r => { o[C.viewClass(r.h)] += r.value || 0; }); // 2.14.6: SGBs / bonds have their own share
  return o;
}
function personReturnsCardHtml() {
  const ps = (S.persons || []).filter(p => { return personFolders(p.id).length; });
  const all = summarizeForRender({});
  const R0 = returnsSet(all.rows);
  const A0 = classSplit(all);
  const showOther = Math.abs(A0.other) >= 1;
  const cols = ['stock', 'mf', 'fd'].concat(['sgb', 'bond'].filter(k => { return Math.abs(A0[k]) >= 1; })).concat(showOther ? ['other'] : []);
  const splitTds = (sp, bold) => { return cols.map(k => { const v = sp[k]; return `<td class="num">${(Math.abs(v) >= 1 ? (bold ? `<b>${C.fmtShort(v)}</b>` : C.fmtShort(v)) : '<span class="muted">—</span>')}</td>`; }).join(''); };
  const retTds = R => { return ['ytd', 'qtd'].map(k => { return `<td class="num ${cls(R[k].pct)}" style="${heatBg(R[k].pct, 15)}">${(isFinite(R[k].pct) ? C.fmtPct(R[k].pct) : '—')}</td>`; }).join('') + '<td class="num ' + cls(R.yr.pct) + '">' + (isFinite(R.yr.pct) ? C.fmtPct(R.yr.pct) : '—') + '<small>' + esc(R.yr.label) + '</small></td>'; };
  let rowsH = `<tr class="fam-row"><td><b>👪 Whole family</b></td><td class="num"><b>${C.fmtShort(all.value)}</b></td><td class="num ${cls(all.dayChange)}">${sgn(all.dayChange, C.fmtShort)}</td><td class="num ${cls(all.pnl)}">${sgn(all.pnl, C.fmtShort)} (${C.fmtPct(all.pnlPct)})</td>${splitTds(A0, true)}${retTds(R0)}</tr>`;
  const inPerson = {};
  ps.forEach(p => {
    personFolders(p.id).forEach(m => { inPerson[m.id] = 1; });
    const t = personTotals(p.id); if (!t.rows.length) return; const R = returnsSet(t.rows);
    rowsH += `<tr data-person="${esc(p.id)}"><td><i class="dot" style="background:${esc(p.color || '#999')}"></i>${esc(p.name)}</td><td class="num">${C.fmtShort(t.value)}</td><td class="num ${cls(t.dayChange)}">${sgn(t.dayChange, C.fmtShort)}</td><td class="num ${cls(t.pnl)}">${sgn(t.pnl, C.fmtShort)} (${C.fmtPct(t.pnlPct)})</td>${splitTds(classSplit(t))}${retTds(R)}</tr>`;
  });
  // holdings in no person's folder (no folder, or a folder not under a main name) still count in the family total: show them so the rows add up
  const loose = all.rows.filter(r => { return !inPerson[r.memberId]; });
  if (loose.length) {
    const lt = { rows: loose, value: loose.reduce((s, r) => { return s + (r.value || 0); }, 0), invested: loose.reduce((s, r) => { return s + (r.invested || 0); }, 0), pnl: loose.reduce((s, r) => { return s + (r.pnl || 0); }, 0), dayChange: loose.reduce((s, r) => { return s + (r.dayChange || 0); }, 0) };
    if (Math.abs(lt.value) >= 1) rowsH += `<tr><td><i class="dot" style="background:#999"></i>Not under a name <small>${loose.length} holding${(loose.length > 1 ? 's' : '')} · Menu › Check accounts</small></td><td class="num">${C.fmtShort(lt.value)}</td><td class="num ${cls(lt.dayChange)}">${sgn(lt.dayChange, C.fmtShort)}</td><td class="num ${cls(lt.pnl)}">${sgn(lt.pnl, C.fmtShort)} (${C.fmtPct(lt.invested ? lt.pnl / lt.invested * 100 : 0)})</td>${splitTds(classSplit(lt))}${retTds(returnsSet(loose))}</tr>`;
  }
  const ref = A.periodRefs();
  const head = `<th>Person</th><th class="num">Total amount</th><th class="num">Today\'s profit</th><th class="num">Total profit</th><th class="num">Stocks</th><th class="num">MF</th><th class="num">FD</th>${(cols.indexOf('sgb') >= 0 ? '<th class="num">SGB</th>' : '')}${(cols.indexOf('bond') >= 0 ? '<th class="num">Bonds</th>' : '')}${(showOther ? '<th class="num">Other</th>' : '')}<th class="num">This year</th><th class="num">Q${ref.quarter}</th><th class="num">Yearly</th>`;
  return `<div class="card span2"><h3>Net worth &amp; returns <span class="muted small">family and each person</span></h3><div class="tbl-wrap"><table class="tbl ret-tbl"><thead><tr>${head}</tr></thead><tbody>${rowsH}</tbody></table></div><p class="hint">Net worth = Stocks + MF + FD${(cols.indexOf('sgb') >= 0 ? ' + SGB' : '')}${(cols.indexOf('bond') >= 0 ? ' + Bonds' : '')}${(showOther ? ' + Other (PPF, EPF, NPS, gold, bonds, property…)' : '')}. FDs count at today\'s value with interest accrued so far. This year = since 1 Jan ${ref.year}, this quarter = since the start of Q${ref.quarter} (calendar). Start values: stock month-end closes, fund NAVs and FD accrual on that day; holdings bought later start at cost; PPF / EPF and other assets without history are left out. Yearly = XIRR when buy dates exist, else CAGR / simple return.</p></div>`;
}

// ---------------- heatmaps: whole family / one person, green = gain, red = loss ----------------
var heatMode = 'day'; // 'day' (today's % change) | 'pnl' (overall P&L %)
var heatScope = 'stocks'; // 'stocks' | 'all' (every asset)
function heatItemsFor(rows, mode, scope, n) {
  const out = [];
  if (scope === 'all' || scope === 'mf' || scope === 'fd') {
    rows.forEach(r => {
      if (scope === 'mf' && r.type !== 'mf') return; if (scope === 'fd' && r.type !== 'fd') return;
      if (r.type === 'stock' || !(r.value > 0)) return;
      const dayOk = r.type === 'mf' && r.m.hasPrice && r.m.dayKnown !== false; // 3.12: no current NAV / previous NAV -> unknown, not 0
      const pct = mode === 'day' ? (dayOk ? r.dayChangePct : NaN) : r.pnlPct;
      // 3.12: column rows also show the NAV (funds) and today's ₹ change, or the overall ₹ P&L in Overall mode
      const amt = mode === 'day' ? (dayOk ? r.dayChange : NaN) : (r.m.priceSource === 'cost' && r.type === 'mf' ? NaN : r.pnl);
      out.push({ hid: r.id, label: r.type === 'fd' ? (r.h.bank || 'FD') + ' FD' : r.name, value: r.value, pct: pct, ltp: r.type === 'mf' && r.m.price > 0 ? r.m.price : NaN, ltpKind: r.type === 'mf' ? 'NAV' : '', amt: amt, day: mode === 'day',
        chg: mode === 'day' && dayOk ? unitMove(r.m.price, r.m.prevClose, true) : NaN }); // 3.14: today's NAV move per unit
    });
  }
  if (scope === 'all' || scope === 'stocks') {
    A.aggregateStocks(rows, CACHE.quotes, CACHE.stats).forEach(a => {
      if (!(a.value > 0)) return;
      const pct = a.priceSource === 'cost' ? NaN : (mode === 'day' ? a.dayPct : (a.invested ? a.pnl / a.invested * 100 : NaN));
      // 3.12: LTP + today's ₹ gain (qty x (price - prev close), summed over the family's rows; unknown day move -> '—')
      const amt = a.priceSource === 'cost' ? NaN : (mode === 'day' ? (isFinite(a.dayPct) ? a.dayChange : NaN) : a.pnl);
      out.push({ ys: a.ys, label: a.label || a.symbol, value: a.value, pct: pct, ltp: a.hasPrice && a.price > 0 ? a.price : NaN, ltpKind: 'LTP', amt: amt, day: mode === 'day',
        chg: mode === 'day' && a.priceSource !== 'cost' ? unitMove(a.price, a.prevClose, isFinite(a.dayPct)) : NaN }); // 3.14: today's ₹ move per share (LTP - prev close)
    });
  }
  return out.sort((a, b) => { return b.value - a.value; }).slice(0, n || 80);
}
function heatCap(mode) { return mode === 'day' ? 4 : 40; }
function heatCardHtml(id, scopeLock) {
  let segs = `<div class="seg heat-seg"><button type="button" data-hm="day" class="${(heatMode === 'day' ? 'on' : '')}">Today</button><button type="button" data-hm="pnl" class="${(heatMode === 'pnl' ? 'on' : '')}">Overall P&amp;L %</button></div>`;
  if (!scopeLock) segs += `<div class="seg heat-seg"><button type="button" data-hs="stocks" class="${(heatScope === 'stocks' ? 'on' : '')}">Stocks</button><button type="button" data-hs="all" class="${(heatScope === 'all' ? 'on' : '')}">All assets</button></div>`;
  const cap = heatCap(heatMode);
  return `<div class="card span2 heat-card"><h3>Heatmap · ${esc(scopeName())} <span class="muted small">size = value · red = loss, green = gain</span></h3><div class="heat-ctl">${segs}</div><div class="treemap" id="${id}"></div><div class="heat-legend"><span>-${cap}%</span><i></i><span>+${cap}%</span></div></div>`;
}
function bindHeatCard(el, id, rows, scopeLock) {
  drawTreemap($(`#${id}`, el), heatItemsFor(rows, heatMode, scopeLock || heatScope, 80), heatCap(heatMode));
  $$('[data-hm]', el).forEach(b => { b.onclick = () => { heatMode = b.getAttribute('data-hm'); S.settings.heatMode = heatMode; save(); render(true); }; });
  $$('[data-hs]', el).forEach(b => { b.onclick = () => { heatScope = b.getAttribute('data-hs'); S.settings.heatScope = heatScope; save(); render(true); }; });
}
// family heatmap: one tile per person (size = net worth, colour = overall P&L %, or today's change)
function familyHeatHtml() {
  const ps = (S.persons || []).filter(p => { return personFolders(p.id).length; });
  if (ps.length < 1) return '';
  return `<div class="card span2"><h3>Family heatmap <span class="muted small">each person · ${(heatMode === 'day' ? 'today' : 'overall P&amp;L %')} · tap to open</span></h3><div class="treemap fam-tm" id="famTm"></div></div>`;
}
function drawFamilyHeat(el) {
  const box = $('#famTm', el); if (!box) return;
  const items = (S.persons || []).map(p => {
    const t = personTotals(p.id); if (!(t.value > 0)) return null;
    return { pid: p.id, label: p.name, value: t.value, pct: personHeatPct(t) };
  }).filter(Boolean);
  drawTreemap(box, items, heatMode === 'day' ? 2 : 40);
}

// ---------------- stock-market hero banner (Home only) ----------------
// 2.19.3: the background is the real Nifty 50 chart of the latest session (Yahoo 5-min, range 5d so a closed day /
// holiday shows the last session); img/market-hero.svg stays underneath as the fallback until data arrives (or if it
// never does). Right: Nifty level + day change. Bottom: gold ticker (Nifty, Sensex, gold, silver). Fetching runs in the
// background with its own backoff and never re-renders the screen: only the hero's own nodes are updated.
var HERO = { busy: false, fails: 0, nextTry: 0, timer: null };
var HERO_TICK = [['^NSEI', 'NIFTY 50', 0], ['^BSESN', 'SENSEX', 0], ['IN:GOLD', 'GOLD ₹/10g', 1], ['IN:SILVER', 'SILVER ₹/kg', 1]];
// 7.140: one number per index on every screen. Home's dial and ticker used to read CACHE.hero, whose previous close
// came from its own Yahoo chart call, while the strip on the same screen read CACHE.indices - so the same NIFTY price
// carried two different changes and his news headline agreed with the strip. The index price, previous close and change
// now come from CACHE.indices (the cache the strip and Live market use); the hero keeps only its intraday series.
function heroData() {
  const h = CACHE.hero || {};
  const c = CACHE.indices;
  if (!c || !c.q) return h;
  let out = null;
  ['^NSEI', '^BSESN'].forEach(sym => {
    const q = c.q[sym];
    if (!q || !isFinite(q.price)) return;
    const base = (h && h[sym]) || {};
    const prev = (isFinite(q.prevClose) && q.prevClose > 0) ? q.prevClose : base.prevClose;
    const rec = Object.assign({}, base, { price: q.price, prevClose: prev, time: q.time || base.time, src: q.src || base.src });
    if (isFinite(prev) && prev > 0) { rec.chg = q.price - prev; rec.pct = (q.price - prev) / prev * 100; }
    if (!out) out = Object.assign({}, h);
    out[sym] = rec;
  });
  return out || h;
}
function heroReduced() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.getAttribute('data-theme') === 'access'; } catch (e) { return false; } }
function heroTickQuote(sym) {
  const hd = heroData()[sym];
  const mq = window.Market && window.Market.state ? window.Market.state().Q[sym] : null;
  if (hd && isFinite(hd.price) && (!mq || !(mq.time > hd.time + 60000) || /^IN:/.test(sym))) return { price: hd.price, chg: hd.chg, pct: hd.pct };
  if (mq && isFinite(mq.price)) {
    // live-bar quote: for indices its change uses Yahoo's 1-day previous close, so take only the price when a session close is known
    if (hd && isFinite(hd.prevClose) && !/^IN:/.test(sym)) return { price: mq.price, prev: hd.day === HeroChart.istKey(mq.time || Date.now()) ? hd.prevClose : NaN };
    return { price: mq.price, prev: mq.prev, chg: mq.chg, pct: mq.pct, approx: !!mq.approx };
  }
  return null;
}
// 2.19.5: the gold ticker strip is gone; its quotes now sit on a gold rotating cube on the right
function heroFaceInner(t) {
  const it = HeroChart.tickerItem(t[1], heroTickQuote(t[0]), { rupee: !!t[2], dp: t[2] ? 0 : 2 });
  const arrow = it.dir > 0 ? '▲ ' : it.dir < 0 ? '▼ ' : '';
  return { cls: it.dir > 0 ? 'up' : it.dir < 0 ? 'dn' : '', price: it.price, chg: it.chg ? arrow + it.chg.replace(/^[+−]/, '') + (it.pct ? ` (${it.pct})` : '') : '', short: it.pct ? arrow + it.pct : (it.chg ? arrow + it.chg : '') };
}
function heroPortfolioData() {
  if (!S.settings.heroPortfolio || !isScoped()) return null;
  const t = memberFilter ? C.summarize(S, ctx(), { memberId: memberFilter }) : personTotals(personFilter);
  return { name: scopeName(), accounts: memberFilter ? 1 : personFolders(personFilter).length, value: t.value, day: t.dayChange, dayPct: t.dayChangePct };
}
function heroPortfolioFaceHtml(p) {
  if (!p) return '';
  const change = sgn(p.day, C.fmtShort);
  const pct = C.fmtPct(p.dayPct);
  const full = change + ' · ' + pct;
  return `<button type="button" class="mc-face mc-f4" data-portfolio-face data-ci="4" aria-label="${esc(p.name)} portfolio summary" title="Open family portfolio"><small class="mq-n">${esc(p.name)} · PORTFOLIO</small><b class="mq-p" data-amt>${esc(C.fmtShort(p.value))}</b><span class="mq-c ${cls(p.day)}"><span class="mq-full" data-amt>${esc(full)}</span><span class="mq-short" data-amt>${esc(full)}</span></span><small class="mq-t">${p.accounts} account${(p.accounts === 1 ? '' : 's')} · ${esc(dayWord())}</small></button>`;
}
function heroCubeHtml() {
  const s = heroData()['^NSEI'];
  const open = C.isMarketOpen();
  const sess = s ? HeroChart.sessionLabel(s, open && s.day === HeroChart.istKey(Date.now())) : (HERO.fails ? 'Chart unavailable' : 'Loading…');
  const portfolio = heroPortfolioData();
  let faces = HERO_TICK.map((t, i) => {
    const f = heroFaceInner(t);
    return `<button type="button" class="mc-face mc-f${i}${(i === 0 ? ' on' : '')}" data-cf="${esc(t[0])}" data-ci="${i}" aria-label="Open ${esc(t[1])} quote"${(i ? ' tabindex="-1" aria-hidden="true"' : '')}><small class="mq-n">${esc(t[1])}</small><b class="mq-p">${esc(f.price)}</b><span class="mq-c ${f.cls}"><span class="mq-full">${esc(f.chg)}</span><span class="mq-short">${esc(f.short)}</span></span>${(i === 0 ? `<small class="mq-t">${esc(sess)}</small>` : '')}</button>`;
  }).join('');
  if (portfolio) faces += heroPortfolioFaceHtml(portfolio);
  return `<div class="mh-cubebox" role="group" aria-label="Market quotes${(portfolio ? ' and selected portfolio' : '')}"><div class="mh-cube" style="--n:0">${faces}</div><div class="mc-dots" aria-hidden="true">${facesDotsHtml(portfolio)}</div></div>`;
}
function facesDotsHtml(portfolio) { return HERO_TICK.concat(portfolio ? [null] : []).map((_, i) => { return `<i class="${(i === 0 ? 'on' : '')}"></i>`; }).join(''); }
function heroChartSvg() {
  const s = heroData()['^NSEI'];
  const p = s && s.points ? HeroChart.chartPaths(s, 1000, 300, 26, 34) : null;
  if (!p) return '';
  return `<svg class="mh-chart ${(p.up ? 'up' : 'dn')}" viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden="true" focusable="false"><defs><linearGradient id="mhFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".42"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>${(isFinite(p.prevY) ? `<line class="mh-prev" x1="0" x2="1000" y1="${p.prevY}" y2="${p.prevY}"/>` : '')}${(p.gaps || []).map(x => { return `<line x1="${x}" x2="${x}" y1="0" y2="300" stroke="currentColor" stroke-opacity=".5" stroke-dasharray="7 7" stroke-width="2" vector-effect="non-scaling-stroke"/>`; }).join('')}${heroBarsSvg(s, p)}<path class="mh-area" d="${p.area}" fill="url(#mhFill)"/><path class="mh-line" d="${p.line}"/></svg>`;
}
// 7.05-fix3: Pulse 3D draws a bar strip under the line, as in his mockup: one bar per slice of the session, its height the
// size of that slice's move, coloured up or down. Hidden by CSS on every other theme.
function heroBarsSvg(s, p) {
  if (!/^pulse/.test(String((S.settings && S.settings.theme) || ''))) return '';
  const pts = s.points; const n = Math.min(48, pts.length - 1); if (n < 4) return '';
  const w = Math.max(1, p.lastX) / n; const mv = [];
  for (let i = 0; i < n; i++) { const a = pts[Math.floor(i * (pts.length - 1) / n)][1]; const b = pts[Math.floor((i + 1) * (pts.length - 1) / n)][1]; mv.push(b - a); }
  const mx = Math.max.apply(null, mv.map(Math.abs)) || 1;
  return '<g class="mh-bars">' + mv.map((d, i) => { const h = Math.max(6, Math.abs(d) / mx * 90); return '<rect class="' + (d < 0 ? 'dn' : 'up') + '" x="' + (i * w + w * 0.18).toFixed(1) + '" y="' + (300 - h).toFixed(1) + '" width="' + (w * 0.64).toFixed(1) + '" height="' + h.toFixed(1) + '" rx="3"/>'; }).join('') + '</g>';
}
function heroStatusHtml() {
  const d = new Date();
  const open = C.isMarketOpen();
  // 7.105: the chart says when its prices were fetched, so a glance that looks frozen has a time beside it
  let asOf = '';
  try { const at = (heroData() || {}).at; if (at) asOf = ' · prices as of ' + new Date(at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }); } catch (e) { }
  return `<span class="mh-dot${(open ? ' on' : '')}"></span>${esc(HeroChart.statusLine(Date.now(), open, window.Holidays))} · ${esc(d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }))}${esc(asOf)}`;
}
function heroBannerHtml() {
  const chart = heroChartSvg();
  setTimeout(heroKick, 0);
  return `<div class="mkt-hero span2${(chart ? ' has-chart' : '')}" id="mktHero"><img src="img/market-hero.svg" alt="" class="mkt-hero-img" width="1200" height="360"><div class="mh-chartbox">${chart}</div><div class="mh-body"><div class="mkt-hero-txt"><div class="mh-name"><span class="mh-gold">${esc(APP_NAME)}</span></div><div class="mh-sub">${esc(APP_FAMILY)}</div><div class="mh-meta">${heroStatusHtml()}</div></div>${heroCubeHtml()}</div></div>`;
}
// repaint only the hero's own nodes (no screen re-render)
function heroPaint() {
  const el = $('#mktHero');if (!el) return;
  const chart = heroChartSvg();
  const box = $('.mh-chartbox', el);
  if (box && chart && box.innerHTML !== chart) box.innerHTML = chart;
  el.classList.toggle('has-chart', !!chart);
  const m = $('.mh-meta', el);if (m) m.innerHTML = heroStatusHtml();
  try { dialPaint(); } catch (e) { }
  // update each cube face in place (text only, no re-render, rotation keeps running)
  HERO_TICK.forEach(t => {
    const f = heroFaceInner(t);
    $$(`[data-cf="${t[0]}"]`, el).forEach(n => {
      const p = $('.mq-p', n);
      const c = $('.mq-c', n);
      const cf = $('.mq-full', n);
      const cs = $('.mq-short', n);
      if (p && p.textContent !== f.price) p.textContent = f.price;
      if (cf && cf.textContent !== f.chg) cf.textContent = f.chg;
      if (cs && cs.textContent !== f.short) cs.textContent = f.short;
      if (c) { c.classList.toggle('up', f.cls === 'up'); c.classList.toggle('dn', f.cls === 'dn'); }
    });
  });
  const portfolio = heroPortfolioData();
  const pf = $('[data-portfolio-face]', el);
  if (pf && portfolio) {
    const pp = $('.mq-p', pf);
    const pc = $('.mq-c', pf);
    const pfull = $('.mq-full', pf);
    const pshort = $('.mq-short', pf);
    const change = sgn(portfolio.day, C.fmtShort);
    const pct = C.fmtPct(portfolio.dayPct);
    const full = change + ' · ' + pct;
    if (pp) pp.textContent = C.fmtShort(portfolio.value);
    if (pfull) pfull.textContent = full;
    if (pshort) pshort.textContent = full;
    if (pc) { pc.classList.toggle('up', portfolio.day > 0); pc.classList.toggle('dn', portfolio.day < 0); }
  }
  const st = $('.mc-f0 .mq-t', el);
  const s0 = heroData()['^NSEI'];
  if (st) st.textContent = s0 ? HeroChart.sessionLabel(s0, C.isMarketOpen() && s0.day === HeroChart.istKey(Date.now())) : (HERO.fails ? 'Chart unavailable' : 'Loading…');
}
// 2.19.5: gold cube - turns to the next face every 3.5 s; pauses on hover / touch / keyboard focus / hidden tab.
// Reduced motion or High Contrast: no turning, the four faces sit as a 2 x 2 grid (all tappable).
var HERO_CUBE_MS = 3500;
function heroBind(el) {
  if (el.getAttribute('data-hb')) return;el.setAttribute('data-hb', '1');
  const box = $('.mh-cubebox', el);
  const cube = box && $('.mh-cube', box);
  if (!cube) return;
  const faces = $$('.mc-face', cube);
  const dots = $$('.mc-dots i', box);
  let n = 0;
  let hold = 0;
  let rel = null;
  let tm = null;
  // one handler on the box: 3D hit-testing can land on the box instead of the turning face, so a tap anywhere on the
  // cube opens the face in front (in the 2 x 2 grid, the face tapped); Enter / Space on a face bubbles here too
  box.addEventListener('click', e => {
    let f = e.target && e.target.closest ? e.target.closest('.mc-face') : null;
    if (!f || (!box.classList.contains('static') && !f.classList.contains('on'))) f = box.classList.contains('static') ? null : $('.mc-face.on', cube);
    if (f && f.hasAttribute('data-portfolio-face')) { setTab('family'); return; }
    const t = f ? HERO_TICK[+f.getAttribute('data-ci')] : null;
    if (t && window.Market) window.Market.openQuote(t[0], t[1].replace(/ ₹.*$/, ''));
  });
  const still = () => { return heroReduced(); };
  const show = () => {
    const i = ((n % faces.length) + faces.length) % faces.length;
    const st = still();
    box.classList.toggle('static', st);
    cube.style.setProperty('--n', st ? 0 : n);
    faces.forEach((f, k) => {
      const on = st || k === i; f.classList.toggle('on', k === i);
      if (on) { f.removeAttribute('tabindex'); f.removeAttribute('aria-hidden'); } else { f.setAttribute('tabindex', '-1'); f.setAttribute('aria-hidden', 'true'); }
    });
    dots.forEach((d, k) => { d.classList.toggle('on', k === i); });
  };
  let tick = () => {
    if (!box.isConnected) { clearInterval(tm); return; }
    if (hold || document.hidden || still()) { show(); return; }
    n++; show();
  };
  const on = () => { clearTimeout(rel); hold = 1; box.classList.add('hold'); };
  const off = ms => { clearTimeout(rel); rel = setTimeout(() => { hold = 0; box.classList.remove('hold'); }, ms || 0); };
  box.addEventListener('mouseenter', on);box.addEventListener('mouseleave', () => { off(0); });
  box.addEventListener('touchstart', on, { passive: true });
  box.addEventListener('touchend', () => { off(2500); });box.addEventListener('touchcancel', () => { off(2500); });
  box.addEventListener('focusin', on);box.addEventListener('focusout', () => { off(0); });
  function layoutFaces() {
    const ch = parseFloat(getComputedStyle(box).getPropertyValue('--ch')) || 84;
    const step = 360 / faces.length;
    const depth = ch / (2 * Math.tan(Math.PI / faces.length));
    cube.style.setProperty('--step', step + 'deg');
    faces.forEach((f, i) => { f.style.transform = 'rotateX(' + (-step * i) + 'deg) translateZ(' + depth.toFixed(2) + 'px)'; });
  }
  const resize = () => { layoutFaces(); };
  window.addEventListener('resize', resize, { passive: true });
  const oldTick = tick;
  tick = () => { if (!box.isConnected) { clearInterval(tm); window.removeEventListener('resize', resize); return; } oldTick(); };
  layoutFaces();show();tm = setInterval(tick, HERO_CUBE_MS);
}
function heroSchedule(ms) { clearTimeout(HERO.timer); HERO.timer = setTimeout(heroKick, Math.max(1000, ms)); }
function heroKick() {
  const el = $('#mktHero');if (!el) return;
  heroBind(el);heroPaint();
  if (HERO.busy || document.hidden) return;
  const now = Date.now();
  const open = C.isMarketOpen();
  const hd = heroData();
  const at = hd.at || 0;
  if (now < HERO.nextTry) return heroSchedule(HERO.nextTry - now);
  // 6.04: a cached session that stops before that day's close (saved at 3:20 pm, opened at 3:40 pm) or is from an older day than the latest session is refetched
  const cs = hd['^NSEI'];
  const closeMs = cs && cs.day ? Date.parse(cs.day + 'T15:30:00+05:30') : 0;
  const cutShort = !!(cs && closeMs && now > closeMs && !(cs.time >= closeMs - 6 * 60000));
  const fresh = cs && !cutShort && now - at < (open ? 90000 : 15 * 60000) && !(open && cs.day !== HeroChart.istKey(now));
  if (fresh) return heroSchedule((open ? 90000 : 15 * 60000) - (now - at));
  HERO.busy = true;
  const got = {};
  const one = sym => {
    return yahoo(`/v8/finance/chart/${encodeURIComponent(sym)}?range=5d&interval=5m`).then(t => { got[sym] = HeroChart.parseSession(t); }, () => { });
  };
  // one after the other: keeps the free relay's per-minute budget for the rest of the app
  one('^NSEI').then(() => { return one('^BSESN'); }).then(() => {
    HERO.busy = false;
    if (got['^NSEI'] || got['^BSESN']) {
      const h = Object.assign({}, CACHE.hero || {}, got, { at: Date.now() });
      if (h['^BSESN']) { h['^BSESN'] = Object.assign({}, h['^BSESN']); delete h['^BSESN'].points; } // only the Nifty chart is drawn
      CACHE.hero = h; saveCache(); HERO.fails = 0; HERO.nextTry = 0;
    } else {
      HERO.fails++; HERO.nextTry = Date.now() + Math.min(15 * 60000, 30000 * Math.pow(2, Math.min(HERO.fails - 1, 5))); // 30 s, 1, 2, 4, 8, 15 min
    }
    heroPaint();
    heroSchedule(HERO.nextTry ? HERO.nextTry - Date.now() : (C.isMarketOpen() ? 90000 : 15 * 60000));
  });
}
document.addEventListener('market:paint', () => { if ($('#mktHero')) heroPaint(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && $('#mktHero')) heroKick(); });

// ---------------- 6.56: Home layout "LED panel" ----------------
// The reference sheet: the app name with a subtitle line and a refresh button, a Live Feed switch and a Hide-rupee switch,
// the big LED dial with its text block on the left, the five orbs, a Return Window with a two-handle slider and the
// Portfolio Breakdown card. Every control here is the real one: Live Feed is S.settings.autoRefresh (the same setting that
// starts and stops polling), Hide rupee is S.settings.hideAmt through applyPrivacy(), and the window drives the figures.
// Windows: 1D and ALL use the figures the app already shows (previous close, and what you paid), so they can never
// disagree with the cards below. 1W / 1Y / 3Y come from a once-a-day price history: a weekly 5-year series per stock plus a
// month of daily closes for 1W, and the mfapi NAV history per fund. It is fetched only while this layout is on screen,
// never blocks first paint, and a holding with no series for a window shows a dash for that window instead of another
// window's number. The coverage line says how much of the value the figure covers.
var LED_PALETTES = [['hwgunmetal', 'Gunmetal Amber', '#FFE600'], ['hwcarboncyan', 'Carbon Cyan', '#00E5FF'], ['hwtitanium', 'Titanium Emerald', '#2BFF88'], ['hwobsidian', 'Obsidian Crimson', '#FF3B5C'], ['hwbronze', 'Bronze Warm Gold', '#FFB830']];
function ledPaletteId(base) { return base + (/mixed$/.test(String((S.settings && S.settings.theme) || '')) ? 'mixed' : ''); }
// 6.74: the full ladder he asked for - 1D, 1W, 1M, 3M, 6M, 1Y, 3Y, ALL. Index 0 is a day ago (the previous close, the
// app's own day figure) and the last index is today for the newer handle and what he paid for the older one.
var LED_STOPS = [['1d', '1D', '1 Day'], ['1w', '1W', '1 Week'], ['1m', '1M', '1 Month'], ['3m', '3M', '3 Months'], ['6m', '6M', '6 Months'], ['1y', '1Y', '1 Year'], ['3y', '3Y', '3 Years'], ['all', 'ALL', 'All time']];
var LED_DAYS = [1, 7, 30, 91, 182, 365, 1095, 0];
var LED_LAST = LED_STOPS.length - 1;
var LED_CLS = [['stock', 'Equity Stocks', 'stock', 'stocks'], ['mf', 'Mutual Funds', 'fund', 'funds'], ['fd', 'Fixed Deposits', 'FD', 'FDs'], ['gold', 'Gold', 'gold holding', 'gold holdings'], ['silver', 'Silver', 'silver holding', 'silver holdings'], ['sgb', 'Sovereign Gold Bonds', 'SGB', 'SGBs'], ['bond', 'Bonds', 'bond', 'bonds'], ['other', 'Other Assets', 'asset', 'assets']];
// 7.179: Portfolio Breakdown shows Gold and Silver as their own lines. A metal holding comes off the line it used to
// sit on - an SGB off the SGB row, a gold or silver ETF off Equity Stocks, Other > Gold off Other Assets - and lands
// on its metal line. This only regroups: every holding is still counted exactly once, so the rows still add up to the
// same total, and no price, cost or quantity is touched.
function ledClsOf(h) { try { const m = (C.metalClass ? C.metalClass(h) : ''); if (m) return m; } catch (e) { } return C.viewClass(h); }
var ledFrom = 5; // the older end of the window (tick 0..LED_LAST, LED_LAST = what he paid); 5 = one year, as before
var ledTo = 0;   // the newer end of the window (tick 0..LED_LAST, 0 = today)
function ledToIdx() { return ledTo === 0 ? LED_LAST : ledTo; }
var ledT = null;
var LED_H = { job: null, triedAt: 0 };
function ledHistCache() { const c = CACHE.ledH; return (c && c.d && Date.now() - (+c.ts || 0) < 24 * 3600 * 1000) ? c : null; }
// 7.122: the last figure each class showed for each window, kept on this device so the card is never blank while the
// price history loads or after a failed fetch. Capped on purpose: 8 windows x 6 classes, one number and one date each.
var LED_LAST_KEY = 'fp_ledlast_v1';
function ledLastAll() { try { const j = JSON.parse(localStorage.getItem(LED_LAST_KEY) || '{}'); return (j && typeof j === 'object') ? j : {}; } catch (e) { return {}; } }
function ledLastKey() { return ledFrom + '-' + ledToIdx(); }
function ledLastGet(k) { const a = ledLastAll(), w = a[ledLastKey()]; const v = w && w[k]; return (v && isFinite(v.p)) ? v : null; }
function ledLastNewest() { const a = ledLastAll(), w = a[ledLastKey()] || {}; let t = 0; Object.keys(w).forEach(k => { if (+w[k].t > t) t = +w[k].t; }); return t; }
function ledLastSet(classes) {
  try {
    const a = ledLastAll(), w = {};
    Object.keys(classes || {}).forEach(k => { const o = classes[k]; if (o && isFinite(o.pct)) w[k] = { p: Math.round(o.pct * 100) / 100, t: Date.now() }; });
    if (!Object.keys(w).length) return;
    a[ledLastKey()] = w;
    const keys = Object.keys(a).slice(-8), out = {};
    keys.forEach(k => { out[k] = a[k]; });
    localStorage.setItem(LED_LAST_KEY, JSON.stringify(out));
  } catch (e) { }
}
function ledDayLabel(t) { try { return new Date(t).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }); } catch (e) { return ''; } }
var ledPaintSoon = function () { };
function ledSeries(ys) { const c = CACHE.ledH; return (c && c.d && c.d[ys]) || null; }
function ledDaily(ys) { const c = CACHE.ledH; return (c && c.dd && c.dd[ys]) || null; }
function ledNavS(code) { const c = CACHE.ledH; return (c && c.nav && c.nav[String(code)]) || null; }
function ledParseSeries(txt) {
  let j = null; try { j = typeof txt === 'string' ? JSON.parse(txt) : txt; } catch (e) { return {}; }
  const out = {};
  (((j || {}).spark || {}).result || []).forEach(it => {
    const sym = String((it && it.symbol) || '').toUpperCase();
    const r = it && it.response && it.response[0];
    if (!sym || !r) return;
    const ts = r.timestamp || [];
    const cl = ((r.indicators && r.indicators.quote && r.indicators.quote[0]) || {}).close || [];
    const pts = [];
    for (let i = 0; i < ts.length; i++) { const c = +cl[i]; if (isFinite(c) && c > 0 && +ts[i] > 0) pts.push([+ts[i] * 1000, c]); }
    pts.sort((a, b) => { return a[0] - b[0]; });
    if (pts.length) out[sym] = pts;
  });
  return out;
}
// mfapi.in history: newest first in the payload, returned oldest first as [[ms, nav], ...]
function ledParseNav(txt) {
  let j = null; try { j = typeof txt === 'string' ? JSON.parse(txt) : txt; } catch (e) { return null; }
  const d = (j && j.data) || [];
  const pts = [];
  d.forEach(x => {
    const p = String((x && x.date) || '').split('-');
    const nav = parseFloat(x && x.nav);
    if (p.length !== 3 || !(nav > 0)) return;
    const ms = Date.UTC(+p[2], (+p[1] || 1) - 1, +p[0] || 1);
    if (isFinite(ms)) pts.push([ms, nav]);
  });
  pts.sort((a, b) => { return a[0] - b[0]; });
  return pts.length ? pts : null;
}
// once a day, only while this layout is on screen; a failed run retries no sooner than 30 minutes
function ledHistory(force) {
  if (LED_H.job) return LED_H.job;
  // 7.122: repaint the rows as results arrive, at most about once a second, so numbers appear while the rest loads
  let ledPaintAt = 0;
  ledPaintSoon = function () {
    const n = Date.now(); if (n - ledPaintAt < 900) return; ledPaintAt = n;
    try { if (tab === 'dashboard' && layoutName() === 'led') render(true); } catch (e) { }
  };
  const c = CACHE.ledH;
  if (!force && c && c.d && Date.now() - (+c.ts || 0) < 24 * 3600 * 1000) return Promise.resolve(c);
  if (!force && LED_H.triedAt && Date.now() - LED_H.triedAt < 30 * 60000) return Promise.resolve(c || null);
  LED_H.triedAt = Date.now();
  const symsAll = (typeof stockSymbols === 'function' ? stockSymbols() : []);
  // 7.122: holdings that can move a class figure go first; a zero-value or unpriced holding never sits ahead of a real one
  const liveSym = {};
  (S.holdings || []).forEach(h => { if (h.type === 'stock' && h.symbol && +h.value > 0) liveSym[C.yahooSymbol(h.symbol, h.exchange)] = 1; });
  const syms = symsAll.filter(x => liveSym[x]).concat(symsAll.filter(x => !liveSym[x]));
  const codes = [];
  (S.holdings || []).forEach(h => { if (h.type === 'mf' && h.schemeCode && codes.indexOf(String(h.schemeCode)) < 0) codes.push(String(h.schemeCode)); });
  const d = (c && c.d) || {};
  const dd = (c && c.dd) || {};
  const nav = (c && c.nav) || {};
  // 7.124: never ask again for a symbol the device already has, and never ask faster than the relay allows.
  // The relay is the shared public one (about 28 requests a minute), so the batches go one at a time with a pause
  // between them: a second open, or a press after a partial run, only fetches what is actually missing.
  const needW = syms.filter(x => !d[x]);
  const needD = syms.filter(x => !dd[x]);
  const needNav = codes.filter(cd => !nav[cd]).slice(0, 200);
  const batchesW = [], batchesD = [];
  for (let i = 0; i < needW.length; i += 20) batchesW.push(needW.slice(i, i + 20));
  for (let i = 0; i < needD.length; i += 20) batchesD.push(needD.slice(i, i + 20));
  const RELAY_GAP = 2200;   // ms between relay requests: about 27 a minute, under the relay's ~28
  const pause = ms => new Promise(r => setTimeout(r, ms));
  const seq = (list, fn) => list.reduce((chain, item) => chain.then(() => fn(item)).then(() => pause(RELAY_GAP)), Promise.resolve());
  const got = { n: 0 };
  const spark = (list, range, interval, into) => {
    return yahoo('/v7/finance/spark?symbols=' + list.map(encodeURIComponent).join(',') + '&range=' + range + '&interval=' + interval).then(txt => {
      const m = ledParseSeries(txt);
      Object.keys(m).forEach(s => { into[s] = m[s]; got.n++; });
      ledPaintSoon();
    }).catch(() => { });
  };
  LED_H.job = Promise.resolve()
    .then(() => seq(batchesW, b => spark(b, '5y', '1wk', d)))
    .then(() => seq(batchesD, b => spark(b, '3mo', '1d', dd)))   // 6.74: a month is now a stop, so the daily series must reach past 30 days
    // 7.89: every scheme code, not the first 15. With 46 fund holdings the cap left 26 codes never requested, so the
    // class return was computed on a quarter of the book while the value beside it was the whole book. All of his 41
    // distinct codes answer api.mfapi.in; the ceiling below only stops a pathological book from hammering a free service.
    .then(() => seq(needNav, code => httpGet('https://api.mfapi.in/mf/' + encodeURIComponent(code)).then(txt => {
      const s = ledParseNav(txt);
      if (s) { nav[code] = s; got.n++; }
    }).catch(() => { })))
    .then(() => {
      if (got.n) CACHE.ledH = { ts: Date.now(), d: d, dd: dd, nav: nav };
      LED_H.job = null;
      try { saveCache(); } catch (e) { }
      if (tab === 'dashboard' && layoutName() === 'led') render(true);
    })
    .catch(() => { LED_H.job = null; });
  return LED_H.job;
}
// the close nearest a moment, from a series of [ms, price] oldest first
function ledAt(s, ms) {
  if (!s || !s.length) return NaN;
  let lo = 0;
  let hi = s.length - 1;
  let best = NaN;
  let bestGap = Infinity;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const gap = Math.abs(s[mid][0] - ms);
    if (gap < bestGap) { bestGap = gap; best = s[mid][1]; }
    if (s[mid][0] === ms) break;
    if (s[mid][0] < ms) lo = mid + 1; else hi = mid - 1;
  }
  return best;
}
// the price of one unit / gram at a stop; 0 = previous close (the app's own day figure), LED_LAST = today's live price
function ledPriceAt(r, stop) {
  const now = Date.now();
  if (r.type === 'stock') {
    const ys = C.yahooSymbol(r.h.symbol, r.h.exchange);
    if (stop === 0) { const q = (CACHE.quotes || {})[ys]; return q && +q.prevClose > 0 ? +q.prevClose : NaN; }
    if (stop === LED_LAST) return (r.m && r.m.hasPrice) ? +r.m.price : NaN;
    // 6.74: a month back is inside the month of daily closes; three months and beyond come from the weekly series
    return ledAt(stop === 1 || stop === 2 ? ledDaily(ys) : ledSeries(ys), now - LED_DAYS[stop] * 86400000);
  }
  if (r.type === 'mf') {
    if (stop === 0) { const n = (CACHE.navs || {})[r.h.schemeCode]; return n && +n.prevNav > 0 ? +n.prevNav : NaN; }
    if (stop === LED_LAST) return (r.m && r.m.hasPrice) ? +r.m.price : NaN;
    return ledAt(ledNavS(r.h.schemeCode), now - LED_DAYS[stop] * 86400000);
  }
  return NaN;
}
// start and end value of one holding over a window. ALL on the left handle = what he paid, which is exactly how the app
// works out its own all-time figure; 1D on the left handle = previous close, which is exactly its own day change.
function ledEnds(r, from, to) {
  const now = Date.now();
  if (r.type === 'fd') {
    const v0 = from === LED_LAST ? (+r.invested || 0) : (+C.fdValue(r.h, new Date(now - LED_DAYS[from] * 86400000)).current || 0);
    const v1 = to === LED_LAST ? Math.max(0, +r.value || 0) : (+C.fdValue(r.h, new Date(now - LED_DAYS[to] * 86400000)).current || 0);
    return (v0 > 0 && v1 > 0) ? { v0: v0, v1: v1 } : null;
  }
  if (r.type !== 'stock' && r.type !== 'mf') return null; // SGB / bonds / other: no price history, counted as a gap
  const units = r.type === 'mf' ? (+r.h.units || 0) : (+r.h.qty || 0);
  if (!(units > 0)) return null;
  const v0 = from === LED_LAST ? (+r.invested || 0) : units * ledPriceAt(r, from);
  const v1 = to === LED_LAST ? Math.max(0, +r.value || 0) : units * ledPriceAt(r, to);
  return (isFinite(v0) && isFinite(v1) && v0 > 0 && v1 > 0) ? { v0: v0, v1: v1 } : null;
}
// 7.88: XIRR for the window that is on screen. Two honest paths and nothing else:
//  - ALL: the app's own XIRR from buy dates, the same call Home's Yearly column makes, so the two can never disagree;
//  - any other window: the annualised return of exactly the values the period figure above uses (that window's start
//    value and its end value), so it cannot contradict that figure either. No purchase date is invented for a window,
//    and a window shorter than six months is not annualised - a month's move blown up to a year is noise, not a return.
function ledXirrOf(rows, from, to) {
  const now = Date.now();
  const list = (rows || []).filter(r => { return !(r.type === 'stock' && r.h && r.h.position === 'short'); });
  if (!list.length) return { rate: NaN, why: 'nothing in this class' };
  if (from === LED_LAST && to === LED_LAST) {
    const dated = list.filter(r => { return r.invested > 0 && C.parseDate(r.h && (r.h.buyDate || r.h.startDate)); }).length;
    const x = A.portfolioXirr(list);
    if (!isFinite(x.rate)) return { rate: NaN, why: x.reason || 'buy dates missing' };
    return { rate: x.rate, basis: 'from buy dates', n: dated, m: list.length };
  }
  const days = LED_DAYS[from] - LED_DAYS[to];
  if (!(days >= 180)) return { rate: NaN, why: 'the window is shorter than six months' };
  let v0 = 0, v1 = 0, n = 0;
  list.forEach(r => { const e = ledEnds(r, from, to); if (!e) return; v0 += e.v0; v1 += e.v1; n++; });
  if (!(v0 > 0) || !(v1 > 0) || !n) return { rate: NaN, why: 'no price history for this window yet' };
  const rate = A.xirr([{ t: now - LED_DAYS[from] * 86400000, v: -v0 }, { t: now - LED_DAYS[to] * 86400000, v: v1 }]);
  if (!isFinite(rate)) return { rate: NaN, why: 'not enough data for this window' };
  return { rate: rate, basis: 'from this period\u2019s values', n: n, m: list.length };
}
// The window. 1D and ALL are the two the app already has, so they are built from its own numbers and can never disagree:
// 1D = today's day change over the value a day ago, ALL = what he paid against today's value (Total P&L). Everything
// else comes from the once-a-day price history, and a holding with no series for that window is counted, not borrowed.
function ledWindow(t, from, to, classOf) {
  const rows = (t && t.rows) || [];
  const native = (from === 0 && to === LED_LAST) ? 'day' : ((from === LED_LAST && to === LED_LAST) ? 'all' : '');
  const out = { classes: {}, total: { value: 0, v0: 0, v1: 0, covered: 0, miss: 0 }, native: native };
  out.needHist = !native;   // 6.74: every window that is not the day or the all-time figure needs the price history
  rows.forEach(r => {
    const k = (classOf || C.viewClass)(r.h);
    const o = out.classes[k] || (out.classes[k] = { value: 0, v0: 0, v1: 0, covered: 0, miss: 0, rows: 0, pct: NaN, cover: 0, dc: 0, base: 0, inv: 0, pnl: 0 });
    const val = Math.max(0, +r.value || 0);
    o.rows++;
    o.value += val;
    out.total.value += val;
    if (native === 'day') {
      const dc = +r.dayChange || 0;
      o.dc += dc;
      o.base += Math.max(0, val - dc);
      o.covered += val;
      out.total.v0 += Math.max(0, val - dc);
      out.total.v1 += val;
      out.total.covered += val;
      return;
    }
    if (native === 'all') {
      const inv = +r.invested || 0;
      if (inv > 0) {
        o.inv += inv;
        o.pnl += (+r.value || 0) - inv;
        o.covered += val;
        out.total.v0 += inv;
        out.total.v1 += (+r.value || 0);
        out.total.covered += val;
      } else { o.miss++; out.total.miss++; }
      return;
    }
    if (r.type === 'stock' && r.h.position === 'short') { o.miss++; out.total.miss++; return; }
    const e = ledEnds(r, from, to);
    if (!e) { o.miss++; out.total.miss++; return; }
    o.v0 += e.v0; o.v1 += e.v1; o.covered += val;
    out.total.v0 += e.v0; out.total.v1 += e.v1; out.total.covered += val;
  });
  Object.keys(out.classes).forEach(k => {
    const o = out.classes[k];
    if (native === 'day') o.pct = o.base > 0 ? o.dc / o.base * 100 : NaN;
    else if (native === 'all') o.pct = o.inv > 0 ? o.pnl / o.inv * 100 : NaN;
    else o.pct = o.v0 > 0 ? (o.v1 - o.v0) / o.v0 * 100 : NaN;
    o.cover = o.value > 0 ? o.covered / o.value * 100 : 0;
  });
  if (native === 'day') out.pct = +t.dayChangePct;
  else if (native === 'all') out.pct = +t.pnlPct;
  else out.pct = out.total.v0 > 0 ? (out.total.v1 - out.total.v0) / out.total.v0 * 100 : NaN;
  out.cover = out.total.value > 0 ? out.total.covered / out.total.value * 100 : 0;
  return out;
}
function ledWinLabel() {
  if (ledTo === 0) return ledFrom === 0 ? '1 Day' : LED_STOPS[ledFrom][2];
  return LED_STOPS[ledTo][1] + ' \u2013 ' + LED_STOPS[ledFrom][1];
}
// the lit part of the rail is the span between the two handles: the newer end on the left, the older end on the right
function ledSpanPct() { const step = 100 / LED_LAST; const a = ledTo * step; return { left: a, width: Math.max(0, ledFrom * step - a) }; }
function ledNote(W) {
  if (ledTo === 0 && ledFrom === 0) return 'Today: previous close against the live price, the same figure as the P&L card.';
  if (ledTo === 0 && ledFrom === LED_LAST) return 'All time: what you paid against today\u2019s value, the same figure as Total P&L.';
  const span = ledTo === 0
    ? LED_STOPS[ledFrom][2].toLowerCase() + ' ago to now'
    : LED_STOPS[ledTo][2].toLowerCase() + ' ago to ' + LED_STOPS[ledFrom][2].toLowerCase() + ' ago';
  if (!W.needHist) return span;
  if (!ledHistCache() && LED_H.job) {
    const t0 = ledLastNewest();
    return span + (t0 ? ' \u00B7 showing the last figures from ' + ledDayLabel(t0) + ', price history loading\u2026' : ' \u00B7 price history loading\u2026');
  }
  if (!ledHistCache() && LED_H.triedAt) {
    const t1 = ledLastNewest();
    return span + ' \u00B7 price history could not be downloaded' + (t1 ? ', showing the last figures from ' + ledDayLabel(t1) : '');
  }
  const bits = [span, 'covers ' + Math.round(W.cover) + '% of value'];
  if (W.total.miss) bits.push(W.total.miss + ' holding' + (W.total.miss === 1 ? '' : 's') + ' with no price history for this window');
  if (!ledHistCache()) bits.push('history not downloaded yet');
  return bits.join(' \u00B7 ');
}
function ledCount(k, rows) { let n = 0; (rows || []).forEach(r => { if (ledClsOf(r.h) === k) n++; }); return n; }
function ledSubLine(k, rows, n) {
  // 7.179: a metal line says what is on it, so "Gold" is not a mystery number: 2 SGBs and 1 gold ETF reads as such
  if (k === 'gold' || k === 'silver') {
    let sgb = 0, etf = 0, oth = 0;
    (rows || []).forEach(r => {
      if (ledClsOf(r.h) !== k) return;
      const h = r.h || {};
      if (typeof C.isSgb === 'function' && C.isSgb(h)) sgb++;
      else if (h.type === 'other') oth++;
      else etf++;
    });
    const bits = [];
    if (sgb) bits.push(sgb + (sgb === 1 ? ' SGB' : ' SGBs'));
    if (etf) bits.push(etf + (etf === 1 ? ' ETF / share' : ' ETFs / shares'));
    if (oth) bits.push(oth + (oth === 1 ? ' holding' : ' holdings'));
    return bits.join(' \u00B7 ') || (n + ' ' + (n === 1 ? 'holding' : 'holdings'));
  }
  const c = LED_CLS.filter(x => { return x[0] === k; })[0] || [k, k, k, k];
  const w = n === 1 ? c[2] : c[3];
  if (k === 'stock') {
    const ex = {};
    (rows || []).forEach(r => { if (C.viewClass(r.h) === 'stock') ex[(r.h.exchange || 'NSE')] = 1; });
    return n + ' ' + w + (Object.keys(ex).length ? ' \u00B7 ' + Object.keys(ex).sort().join('/') : '');
  }
  if (k === 'fd') {
    let rate = 0;
    let rn = 0;
    (rows || []).forEach(r => { if (C.viewClass(r.h) === 'fd' && +r.h.rate > 0) { rate += +r.h.rate; rn++; } });
    return n + ' ' + w + (rn ? ' \u00B7 avg ' + (rate / rn).toFixed(1) + '%' : '');
  }
  return n + ' ' + w;
}
// 6.65: the breakdown is the whole portfolio, so a class filter on the dial no longer shrinks it to one row
function ledBreakRows() {
  const scoped = (ledT && ledT.rows) || [];
  if (!clsApplies()) return scoped;
  try { const all = summarizeForRender(scopeOpts('')); if (all && all.rows) return all.rows; } catch (e) { }
  return scoped;
}
function ledBreakWin() {
  if (!clsApplies()) return ledWindow(ledT, ledFrom, ledToIdx(), ledClsOf);
  try { return ledWindow({ rows: ledBreakRows() }, ledFrom, ledToIdx(), ledClsOf); } catch (e) { return { classes: {} }; }
}
function ledBreakRowsHtml(W) {
  const rows = ledBreakRows();
  const WB = ledBreakWin();
  if (WB && (!WB.needHist || ledHistCache())) ledLastSet(WB.classes);
  const value = {};
  rows.forEach(r => { const k = ledClsOf(r.h); value[k] = (value[k] || 0) + Math.max(0, +r.value || 0); });
  // 7.145: a class that HAS holdings is listed even when its value is zero or could not be priced. Until now a row was
  // dropped as soon as its value rounded below a rupee, so a holding whose price never arrived simply disappeared from
  // the breakdown - the one outcome he has said he will not accept. The row now stays, carries its holding count, and
  // says the price is not available instead of pretending the class is empty.
  const list = LED_CLS.filter(c => { return (value[c[0]] || 0) >= 1 || ledCount(c[0], rows) > 0; });
  if (!list.length) return '<p class="hint">Nothing in view.</p>';
  const inView = clsApplies() ? clsFilter : '';
  return list.map(c => {
    const k = c[0];
    const o = (WB.classes || {})[k];
    // 7.94: no class percentage until the price history for this window has finished loading
    const pend = !!(WB && WB.needHist && !ledHistCache());
    let pct = (!pend && o && isFinite(o.pct)) ? o.pct : NaN;
    // 7.122: while the history loads (or after it failed) show the last figure this class had, with its date - never a bare dash
    let staleAt = 0;
    if (pend) { const last = ledLastGet(k); if (last) { pct = last.p; staleAt = last.t; } }
    const n = ledCount(k, rows);
    const noVal = !((value[k] || 0) >= 1);   // 7.145: holdings, but no price for them
    return '<button type="button" class="led-row' + (k === inView ? ' in-view' : '') + '" data-ledk="' + k + '" aria-label="' + esc(c[1] + ', ' + (noVal ? 'price not available, ' + n + ' holdings' : C.fmtShort(value[k])) + ', open the holdings') + '"><i class="led-dot" aria-hidden="true"></i><div class="led-row-mid"><b>' + esc(c[1]) + '</b><small>' + esc((noVal ? ledSubLine(k, rows, n) + ' \u00B7 price not available' : ledSubLine(k, rows, n)) + (k === inView ? ' \u00B7 in view' : '')) + '</small></div><div class="led-row-val"><b data-amt>' + (noVal ? '\u2014' : C.fmtShort(value[k])) + '</b><small class="' + (isFinite(pct) ? cls(pct) : 'muted') + '" data-amt' + (staleAt ? ' title="last known figure, ' + esc(ledDayLabel(staleAt)) + ' - the price history for this window is still loading"' : (isFinite(pct) ? '' : ' title="no price history for this window yet"')) + '>' + (isFinite(pct) ? (C.fmtPct(pct) + (staleAt ? ' <span class="muted">\u00B7 ' + esc(ledDayLabel(staleAt)) + '</span>' : '')) : '\u2026') + '</small></div><i class="led-go" aria-hidden="true">\u203A</i></button>';
  }).join('');
}
// 6.65: one holding's change over the same window the panel is showing
function ledRowPct(r, from, to) {
  const native = (from === 0 && to === LED_LAST) ? 'day' : ((from === LED_LAST && to === LED_LAST) ? 'all' : '');
  if (native === 'day') return +r.dayChangePct;
  if (native === 'all') return +r.pnlPct;
  const e = (typeof ledEnds === 'function') ? ledEnds(r, from, to) : null;
  if (!e || !e.v0) return NaN;
  return (e.v1 - e.v0) / e.v0 * 100;
}
// 6.65: a breakdown row opens that class as a portfolio of its own holdings, with a way back to Home
function openLedClsSheet(k) {
  // 7.179: Gold and Silver are not storage classes, so their sheet is built from the same rows the line is built from
  const metal = (k === 'gold' || k === 'silver');
  const t = metal ? { rows: ledBreakRows().filter(r => { return ledClsOf(r.h) === k; }) } : summarizeForRender(scopeOpts(k));
  // per holding: this is what the totals above the list are built from, and what the tap-through lists
  const holdings = (t.rows || []).filter(r => { return (+r.value || 0) > 0.5; }).sort((a, b) => { return b.value - a.value; });
  // 7.20: one row per stock. A stock held in several folders is one line here, with the combined quantity, value and
  // P&L; its separate holdings stay on the sheet a tap opens, where the holder table lists every person and folder.
  // Only the stock class merges - an FD, a bond or an Other entry is its own instrument, never a lot of another.
  const mergeStocks = (k === 'stock' || metal);
  // the key is the instrument, never the label: the symbol (with the exchange) and, when a holding carries no symbol,
  // its ISIN. His list has TECHM and TECH MAHINDRA, HCL TECH (FV RS.2/-) and HCLTECH, VARROC ENGINE and VARROC - the
  // same stock written two ways, and the names alone would keep them apart.
  const grpKey = r => {
    const hh = (r && r.h) || {};
    const sym = String(hh.symbol || '').trim();
    if (sym) {
      try { return 'y:' + (C.yahooSymbol(sym, hh.exchange) || (sym + '|' + String(hh.exchange || ''))); }
      catch (e) { return 'y:' + sym + '|' + String(hh.exchange || ''); }
    }
    const isin = String(hh.isin || '').trim();
    return isin ? 'i:' + isin : 'n:' + String(r.name || '');
  };
  // 7.20: a clean display name per merged row. Statements carry the face value in the name ("HCL TECH (FV RS.2/-)",
  // "TECHM-RS.2/-"), and two folders can spell one company differently, so the junk comes off and the fullest readable
  // name wins - "TECH MAHINDRA" over "TECHM". The symbol stays on the line either way.
  const cleanName = v => String(v || '')
    .replace(/\(\s*(?:FV|FACE\s*VALUE)[^)]*\)/ig, ' ')
    .replace(/\([^)]*\bRS\.?\s*[\d.]+\s*\/?-?\s*\)/ig, ' ')
    .replace(/[-\u2013\u2014]?\s*\bFV\.?\s*(?:RS\.?)?\s*[\d.]+\s*\/?-?/ig, ' ')
    .replace(/[-\u2013\u2014]?\s*\bRS\.?\s*[\d.]+\s*\/?\s*-?/ig, ' ')
    .replace(/[\s\/\-\u2013\u2014]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  const pickName = (ms, symbol) => {
    const symU = String(symbol || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const cands = ms.map(m => { return cleanName(m.name); }).filter(n => { return n && n.length >= 3; })
      .filter(n => { return n.toUpperCase().replace(/[^A-Z0-9]/g, '') !== symU; });
    if (!cands.length) return '';
    cands.sort((a, b) => { return b.length - a.length; });
    return cands[0];
  };
  const mergeRows = list => {
    if (!mergeStocks) return list;
    const order = [], by = {};
    list.forEach(r => {
      const key = grpKey(r);
      const g = by[key] || (by[key] = { members: [] });
      if (!g.members.length) order.push(g);
      g.members.push(r);
    });
    return order.map(g => {
      const ms = g.members;
      if (ms.length === 1) return ms[0];
      const byVal = ms.slice().sort((a, b) => { return (+b.value || 0) - (+a.value || 0); });
      const rep = byVal[0];
      const priced = byVal.filter(m => { return m.m && m.m.hasPrice && +m.m.price > 0; })[0] || rep;
      const h0 = rep.h || {};
      const clean = pickName(ms, h0.symbol);
      const qty = ms.reduce((a, m) => { return a + (+((m.h || {}).qty) || 0); }, 0);
      const invested = ms.reduce((a, m) => { return a + (+m.invested || 0); }, 0);
      const value = ms.reduce((a, m) => { return a + (+m.value || 0); }, 0);
      const pnl = ms.reduce((a, m) => { return a + (+m.pnl || 0); }, 0);
      const dayChange = ms.reduce((a, m) => { return a + (+m.dayChange || 0); }, 0);
      const prev = value - dayChange;
      // the sub line the app builds for one holding without its own count: symbol · exchange · ISIN
      const base = String(rep.sub || '').replace(/\s*\u00B7\s*[\d.,]+\s*(?:sh|units)\s*$/, '');
      return {
        id: rep.id, type: rep.type, cls: rep.cls,
        name: clean || cleanName(rep.name) || (h0.symbol || '\u2014'),
        sub: base + ' \u00B7 ' + C.fmtNum(qty, 4) + ' sh',
        memberId: '', member: '',
        invested: invested, value: value, pnl: pnl,
        pnlPct: invested ? pnl / invested * 100 : 0,
        dayChange: dayChange, dayChangePct: prev ? dayChange / prev * 100 : 0,
        m: priced.m, h: priced.h, members: ms, nHold: ms.length,
        // 7.27: the average buy cost of the merged stock, weighted by quantity - his own books, not one lot's price
        avg: (qty > 0) ? (invested / qty) : 0
      };
    });
  };
  const rows = mergeRows(holdings);
  const meta = LED_CLS.filter(c => { return c[0] === k; })[0] || [k, viewClsLabel(k)];
  const from = ledFrom, to = ledToIdx();
  const w = ledWindow(t, from, to, metal ? ledClsOf : null);
  const pct = (w.classes || {})[k] && isFinite(w.classes[k].pct) ? w.classes[k].pct : NaN;
  // 7.12: one Sort button in this sheet's header opens a "Sort by" bottom sheet (js/sort-7-12.js); the return orders
  // follow the Return Window on Home, and each sheet keeps its own order in S.settings.sortP (as 7.08 did)
  const lock = 'sheet' + k.charAt(0).toUpperCase() + k.slice(1);
  const W = ledWinLabel();
  // 7.89: a percentage computed on part of the class must never read as the whole class
  const cw = (w.classes || {})[k] || null;
  const covLine = (cw && cw.miss > 0 && cw.rows > 0) ? ' \u00B7 on ' + (cw.rows - cw.miss) + ' of ' + cw.rows + ' holdings' : '';
  // 7.88: the money-weighted, per-year figure for the window on screen, beside the plain period return
  // 7.89: only on ALL. On a one-year window the annualised figure is the period return repeated, which reads as a
  // feature that did nothing; on ALL it is a genuinely different number (money-weighted, from buy dates).
  const xr = (from === LED_LAST && to === LED_LAST) ? ledXirrOf(rows, from, to) : null;
  const xrLine = !xr ? '' : isFinite(xr.rate)
    ? '<small class="dds-xirr">XIRR ' + C.fmtPct(xr.rate * 100) + ' <span class="muted">\u00B7 per year, ' + esc(xr.basis) + (xr.m && xr.n < xr.m ? ' \u00B7 ' + xr.n + ' of ' + xr.m + ' priced' : '') + '</span></small>'
    : '<small class="dds-xirr muted">XIRR: ' + esc(xr.why) + '</small>';
  const native = (from === 0 && to === LED_LAST) ? 'day' : ((from === LED_LAST && to === LED_LAST) ? 'all' : '');
  const ctx = { win: r => {
    // 7.20: a merged stock row has no series of its own, so its window is its holdings' values added up - the combined
    // stock, never one lot standing in for the rest. A holding with no series for this window is left out of the sum,
    // exactly as ledWindow leaves it out of the class figure above.
    if (r && r.members) {
      let v0 = 0, v1 = 0, seen = 0;
      r.members.forEach(m => { const e = ledEnds(m, from, to); if (e) { v0 += e.v0; v1 += e.v1; seen++; } });
      let amt = NaN;
      if (native === 'day') amt = +r.dayChange;
      else if (native === 'all') amt = +r.pnl;
      else amt = seen ? (v1 - v0) : NaN;
      const pct = (native === 'day') ? +r.dayChangePct : ((native === 'all') ? +r.pnlPct : (v0 > 0 ? (v1 - v0) / v0 * 100 : NaN));
      return { pct: pct, amt: amt };
    }
    const p = ledRowPct(r, from, to);
    let amt = NaN;
    if (native === 'day') amt = +r.dayChange;
    else if (native === 'all') amt = +r.pnl;
    else { const e = ledEnds(r, from, to); amt = e ? e.v1 - e.v0 : NaN; }
    return { pct: p, amt: amt };
  } };
  const SS = window.SheetSort || null;
  const opts = SS ? SS.options(k, rows, ctx) : [];
  const stNow = () => { return SS ? SS.state(lock, opts) : null; };
  const listNow = () => { const st = stNow(); return st ? SS.sortRows(rows, st.k, st.d, ctx) : rows; };
  const sortLine = () => { const st = stNow(); return st ? '<small class="s12-line" data-s12line="1">' + esc(SS.summary(st.k, st.d, W)) + '</small>' : ''; };
  const rowsOld = list => { return list.length ? list.map(r => {
    const p = ledRowPct(r, from, to);
    return '<div><span class="dds-rn">' + esc(r.name || '\u2014') + '<small class="muted">' + esc(r.sub || '') + '</small></span><b data-amt>' + C.fmtShort(r.value || 0) + '<small class="' + (isFinite(p) ? cls(p) : 'muted') + '">' + (isFinite(p) ? C.fmtPct(p) : '\u2014') + '</small></b></div>';
  }).join('') : '<div class="muted small">Nothing in this class yet.</div>'; };
  // 7.13: a small table with a heading row (Stock | Price | Value; FDs and Other: name | Value) from js/sheetrows-7-13.js
  const SR = window.SheetRows || null;
  const tableHtml = list => { const st = stNow(); return SR ? SR.tableHtml(list, k, ctx.win, st ? st.k : '') : '<div class="dds-rows ledcls-rows">' + rowsOld(list) + '</div>'; };
  // 7.94: the header is a function of the finished data, not of the moment the sheet opened. While the price-history
  // batch is still filling, a window figure is computed on part of the class and moves under him as the rest lands - he
  // saw "on 28 of 46 holdings" and +0.52% on a cold load whose settled figure is 45 of 46 and +2.06%. So nothing is
  // printed until the batch has finished: the percentage is an ellipsis, the coverage line is not there to be read as
  // final, the XIRR is withheld, and the sub line says the prices are still loading. When the batch lands the header
  // and the rows are redrawn once from the finished data, and after that nothing can move them: the history is cached.
  const headVals = () => {
    const ww = ledWindow(t, from, to);
    const cww = (ww.classes || {})[k] || null;
    const pend = !!(ww && ww.needHist && !ledHistCache());
    const p = (!pend && cww && isFinite(cww.pct)) ? cww.pct : NaN;
    const cov = (pend || !cww || !(cww.miss > 0) || !(cww.rows > 0)) ? '' : ' \u00B7 on ' + (cww.rows - cww.miss) + ' of ' + cww.rows + ' holdings';
    const x2 = pend ? null : ((from === LED_LAST && to === LED_LAST) ? ledXirrOf(rows, from, to) : null);
    const xl = !x2 ? '' : (isFinite(x2.rate)
      ? '<small class="dds-xirr">XIRR ' + C.fmtPct(x2.rate * 100) + ' <span class="muted">\u00B7 per year, ' + esc(x2.basis) + (x2.m && x2.n < x2.m ? ' \u00B7 ' + x2.n + ' of ' + x2.m + ' priced' : '') + '</span></small>'
      : '<small class="dds-xirr muted">XIRR: ' + esc(x2.why) + '</small>');
    return { pend: pend, pct: p, cov: cov, xrLine: xl };
  };
  const headInner = () => {
    const hv = headVals();
    return '<small class="dds-lbl">' + esc(meta[1]) + '</small>' +
      '<b class="dds-val" data-amt>' + C.fmtShort(t.value || 0) + '</b>' +
      '<span class="dds-day ' + (isFinite(hv.pct) ? cls(hv.pct) : 'muted') + '">' + (hv.pend ? '\u2026' : (isFinite(hv.pct) ? C.fmtPct(hv.pct) : '\u2014')) + ' \u00B7 ' + esc(W) + hv.cov + '</span>' +
      hv.xrLine +
      '<small class="dds-sub">' + (mergeStocks && rows.length !== holdings.length ? (rows.length + (rows.length === 1 ? ' stock' : ' stocks') + ' \u00B7 ' + holdings.length + ' holdings') : (rows.length + (rows.length === 1 ? ' holding' : ' holdings'))) + ' \u00B7 invested ' + C.fmtShort(t.invested || 0) + (hv.pend ? ' \u00B7 prices still loading\u2026' : '') + '</small>' + sortLine();
  };
  openSheet('\u25C9 ' + meta[1], body => {
    body.innerHTML = '<div class="dds">' +
      '<div class="ledcls-head" data-ledh="1">' + headInner() + '</div>' +
      tableHtml(listNow()) +
      '<div class="row gap wrap mt"><button type="button" class="btn ghost sm" data-ledclsf="1">Show only this on Home</button></div>' +
      '</div>';
    const f = $('[data-ledclsf]', body);
    if (f) f.onclick = () => { closeTop(); setClsFilter(k); };
    // 7.94: the batch that fills this window's prices - redraw the header and the rows once, from the finished data
    if (headVals().pend) {
      try {
        ledHistory().then(() => {
          const hd = $('[data-ledh]', body);
          if (!hd || !document.body.contains(hd)) return;
          hd.innerHTML = headInner();
          const box = $('.ledcls-rows', body);
          if (box) box.outerHTML = tableHtml(listNow());
        });
      } catch (e) { }
    }
    const host = body.closest('.sheet');
    // 7.13: the heading row sticks to the top of the scrolling sheet, on the sheet's own colour
    const s13Fit = () => {
      const hd = $('.s13-head', body);
      if (!hd) return;
      try {
        const cs = getComputedStyle(body);
        const top = (-(parseFloat(cs.paddingTop) || 0)) + 'px';
        $$('.s13-h', hd).forEach(c => { c.style.top = top; });
        const bg = host ? getComputedStyle(host).backgroundColor : '';
        if (bg && !/rgba\(0, 0, 0, 0\)|transparent/.test(bg)) hd.style.setProperty('--s13bg', bg);
      } catch (e) { }
    };
    s13Fit();
    if (!SS) return;
    const bindSort = btn => { if (btn) btn.onclick = () => SS.open({ lock: lock, title: meta[1], rows: rows, cls: k, ctx: ctx, W: W, onApply: again }); };
    const again = () => {
      const box = $('.ledcls-rows', body);
      if (box) box.outerHTML = tableHtml(listNow());
      s13Fit();
      const ln = $('[data-s12line]', body);
      if (ln) ln.outerHTML = sortLine();
      const old = host ? $('[data-s12sort]', host) : null;
      if (old) {
        const tmp = document.createElement('div');
        tmp.innerHTML = SS.buttonHtml(stNow(), W);
        const nb = tmp.firstElementChild;
        old.replaceWith(nb);
        bindSort(nb);
      }
    };
    bindSort(host ? $('[data-s12sort]', host) : null);
  }, SS ? SS.buttonHtml(stNow(), W) : '', { size: 'form' });
}
function bindLedRows(root) {
  $$('[data-ledk]', root || document).forEach(b => { b.onclick = () => openLedClsSheet(b.getAttribute('data-ledk')); });
}
function ledPanelHtml(t) {
  ledT = t;
  const up = (+t.dayChange || 0) >= 0;
  const pctv = +t.dayChangePct || 0;
  const g = ledSharePct(t);
  const th = (typeof themeInfo === 'function') ? themeInfo((S.settings && S.settings.theme) || '') : ['', ''];
  const live = !!(S.settings && S.settings.autoRefresh);
  const open = C.isMarketOpen();
  const hide = !!(S.settings && S.settings.hideAmt);
  const state = !live ? 'Paused' : (open ? 'Live' : 'Market closed');
  const stateSub = !live ? 'not polling' : (open ? 'polling now' : 'polls when it opens');
  const scopeLbl = clsApplies() ? viewClsLabel(clsFilter) : (personFilter ? scopeName() : 'All assets');
  const sub = [APP_FAMILY || '', th[1] || ''].filter(Boolean).join(' \u00B7 ');
  const W = ledWindow(t, ledFrom, ledToIdx());
  const sp = ledSpanPct();
  const stops = LED_STOPS.map((s, i) => { return '<b data-stop="' + i + '" class="' + (i === ledTo || i === ledFrom ? 'on' : '') + '">' + s[1] + '</b>'; }).join('');
  const hwOn = /^hw/.test(String((S.settings && S.settings.theme) || ''));
  const rack = hwOn ? '<div class="led-rack" role="group" aria-label="Panel colour">' + LED_PALETTES.map(p => {
    const id = ledPaletteId(p[0]);
    const on = (S.settings.theme || '') === id;
    return '<button type="button" class="led-pal' + (on ? ' on' : '') + '" data-ledpal="' + id + '" style="--pal:' + p[2] + '" aria-pressed="' + on + '" aria-label="' + esc(p[1]) + '" title="' + esc(p[1]) + '"><i class="led-slit' + (on ? ' lit' : '') + '"></i></button>';
  }).join('') + '</div>' : '';
  return '<div class="led-panel span2" id="ledPanel">' + rack +
    '<div class="led-head"><div class="led-titles"><b class="led-name">' + esc(APP_NAME || 'MarketPulse Pro') + '</b>' + (sub ? '<small class="led-sub">' + esc(sub) + '</small>' : '') + '</div>' +
    '<button type="button" class="led-refresh" data-led="refresh" aria-label="Refresh prices" title="Refresh prices">\u21BB</button></div>' +
    '<div class="led-top"><div class="led-ctrls">' +
    '<div class="led-ctl"><small class="led-lbl">Live Feed</small><button type="button" class="led-pill' + (live ? ' on' : '') + '" data-led="live" role="switch" aria-checked="' + live + '" aria-label="Live feed"><span class="led-on">ON</span><span class="led-off">OFF</span><i class="led-knob" aria-hidden="true"><i class="led-slit' + (live ? ' lit' : '') + '"></i></i></button><small class="led-state' + (live ? (open ? ' live' : '') : ' paused') + '">' + esc(state + ' \u00B7 ' + stateSub) + '</small></div>' +
    '<div class="led-ctl"><small class="led-lbl">Hide \u20B9</small><button type="button" class="led-pill' + (hide ? ' on' : '') + '" data-led="hide" role="switch" aria-checked="' + hide + '" aria-label="Hide amounts"><span class="led-on">ON</span><span class="led-off">OFF</span><i class="led-knob" aria-hidden="true"><i class="led-slit' + (hide ? ' lit' : '') + '"></i></i></button><small class="led-state">' + (hide ? 'amounts blurred' : 'amounts shown') + '</small></div>' +
    '</div>' +
    '<div class="led-dial" role="button" tabindex="0" aria-label="Open the big dial" style="--g:' + g + '">' + ledRingSvg(g) +
    '<span class="led-face"><small class="led-face-lbl">' + esc(scopeLbl) + '</small><b class="led-face-val" data-amt>' + C.fmtShort(t.value) + '</b><span class="led-face-pct ' + (up ? 'up' : 'dn') + '" data-amt>' + (up ? '\u25B2' : '\u25BC') + ' ' + C.fmtPct(t.dayChangePct) + '</span></span></div></div>' +
    '<div class="led-orbs">' + (typeof dialOrbsHtml === 'function' ? dialOrbsHtml() : '') + '</div>' +
    '<div class="led-return"><div class="led-return-head"><small class="led-lbl">Return Window</small><span class="led-return-val"><b id="ledRetLbl">' + esc(ledWinLabel()) + '</b> \u00B7 <b id="ledRetVal" class="' + ((W.needHist && !ledHistCache()) ? 'muted' : (isFinite(W.pct) ? cls(W.pct) : 'muted')) + '" data-amt>' + ((W.needHist && !ledHistCache()) ? '\u2026' : (isFinite(W.pct) ? C.fmtPct(W.pct) : '\u2014')) + '</b></span></div>' +
    '<div class="led-slider"><div class="led-track" aria-hidden="true"><span class="led-fill" id="ledFill" style="left:' + sp.left + '%;width:' + sp.width + '%"></span></div>' +
    '<input type="range" class="led-rng led-rng-a" id="ledStopA" min="0" max="' + LED_LAST + '" step="1" value="' + ledTo + '" aria-label="Return window: newer end" aria-valuetext="' + esc(LED_STOPS[ledTo][2]) + '">' +
    '<input type="range" class="led-rng led-rng-b" id="ledStopB" min="0" max="' + LED_LAST + '" step="1" value="' + ledFrom + '" aria-label="Return window: older end" aria-valuetext="' + esc(LED_STOPS[ledFrom][2]) + '">' +
    '</div>' +
    '<div class="led-stops">' + stops + '</div>' +
    '<p class="hint led-note" id="ledRetNote">' + esc(ledNote(W)) + '</p></div>' +
    '<div class="led-break"><div class="led-break-head"><small class="led-lbl">Portfolio Breakdown</small><small class="led-live">' + ((live ? (open ? 'LIVE' : 'CLOSED') : 'PAUSED') + ' \u00B7 ' + ledCountTotal(ledBreakRows()) + (ledCountTotal(ledBreakRows()) === 1 ? ' ITEM' : ' ITEMS')) + '</small></div><div class="led-rows" id="ledRows">' + ledBreakRowsHtml(W) + '</div></div>' +
    '</div>';
}
// 6.59: the ring is the class in view as a share of the whole portfolio, the way his sheet draws it (ALL = full ring)
// 6.59: his dial ring sits on the well's rim at r=46 of 100; the shared builder uses 43, so the panel draws its own
function ledRingSvg(pct) {
  const g = Math.max(0, Math.min(100, Number(pct) || 0));
  // 6.59: the visible sweep is a fixed 320 degrees, like a watch ring, so a full class still leaves the bare gap at the top
  const SWEEP = 320;
  const R = 46, C = 2 * Math.PI * R, dash = (g / 100) * (SWEEP / 360) * C;
  const a1 = (g / 100) * (SWEEP * Math.PI / 180);
  const x1 = (50 + 50 * Math.cos(0)).toFixed(2), y1 = (50 + 50 * Math.sin(0)).toFixed(2);
  const x2 = (50 + 50 * Math.cos(a1)).toFixed(2), y2 = (50 + 50 * Math.sin(a1)).toFixed(2);
  return '<svg class="dring" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><defs>' +
    '<linearGradient id="dringG" gradientUnits="userSpaceOnUse" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '">' +
    '<stop class="s0" offset="0"/><stop class="s1" offset="1"/></linearGradient></defs>' +
    '<circle class="dring-arc" cx="50" cy="50" r="' + R + '" stroke-dasharray="' + dash.toFixed(2) + ' ' + (C - dash).toFixed(2) + '"/></svg>';
}
function ledSharePct(t) {
  if (!clsFilter || !clsApplies()) return 100;
  const tot = +((summarizeForRender(scopeOpts('')) || {}).value) || 0;
  if (!(tot > 0)) return 100;
  return Math.max(0, Math.min(100, (+t.value || 0) / tot * 100));
}
function ledCountTotal(rows) {
  const v = {};
  (rows || []).forEach(r => { const k = C.viewClass(r.h); v[k] = (v[k] || 0) + Math.max(0, +r.value || 0); });
  // 7.146: the count in the header has to agree with the rows under it. A class with holdings but no price is a row now,
  // so it is an item too - otherwise the header read "4 ITEMS" over five rows.
  const cnt = {};
  (rows || []).forEach(r => { const k = C.viewClass(r.h); cnt[k] = (cnt[k] || 0) + 1; });
  return LED_CLS.filter(c => { return (v[c[0]] || 0) >= 1 || (cnt[c[0]] || 0) > 0; }).length;
}
// repaint only what the window changes, so dragging a handle stays smooth and keeps focus
function ledPaintWin(root) {
  const el = root || document;
  if (!ledT) return;
  const W = ledWindow(ledT, ledFrom, ledToIdx());
  const lbl = $('#ledRetLbl', el); if (lbl) lbl.textContent = ledWinLabel();
  const val = $('#ledRetVal', el);
  if (val) { val.textContent = isFinite(W.pct) ? C.fmtPct(W.pct) : '\u2014'; val.className = isFinite(W.pct) ? cls(W.pct) : 'muted'; }
  const rows = $('#ledRows', el); if (rows) { rows.innerHTML = ledBreakRowsHtml(W); bindLedRows(el); }
  const note = $('#ledRetNote', el); if (note) note.textContent = ledNote(W);
  const sp = ledSpanPct();
  const fill = $('#ledFill', el);
  if (fill) { fill.style.left = sp.left + '%'; fill.style.width = sp.width + '%'; }
  const fa = $('#ledStopA', el);
  if (fa) { fa.value = String(ledTo); fa.setAttribute('aria-valuetext', LED_STOPS[ledTo][2]); }
  const fb = $('#ledStopB', el);
  if (fb) { fb.value = String(ledFrom); fb.setAttribute('aria-valuetext', LED_STOPS[ledFrom][2]); }
  $$('.led-stops b', el).forEach(b => { const i = +b.getAttribute('data-stop'); b.classList.toggle('on', i === ledTo || i === ledFrom); });
}
function bindLedPanel(root) {
  const el = root || document;
  const live = $('[data-led="live"]', el);
  if (live) live.onclick = () => {
    S.settings.autoRefresh = !S.settings.autoRefresh; save();
    const on = !!S.settings.autoRefresh;
    if (on && typeof refreshAll === 'function') refreshAll();
    render(true);
    toast(on ? 'Live feed on' : 'Live feed paused');
  };
  const hide = $('[data-led="hide"]', el);
  if (hide) hide.onclick = () => {
    S.settings.hideAmt = !S.settings.hideAmt; save(); applyPrivacy();
    const on = !!S.settings.hideAmt;
    hide.classList.toggle('on', on);
    hide.setAttribute('aria-checked', String(on));
    const sl = hide.querySelector('.led-slit'); if (sl) sl.classList.toggle('lit', on);
    const st = hide.parentElement && hide.parentElement.querySelector('.led-state'); if (st) st.textContent = on ? 'amounts blurred' : 'amounts shown';
    toast(on ? 'Amounts hidden' : 'Amounts shown');
  };
  $$('[data-ledpal]', el).forEach(b => {
    b.onclick = () => {
      const id = b.getAttribute('data-ledpal');
      if (!id || id === S.settings.theme) return;
      S.settings.theme = id; saveUi(); applyTheme(); applyLayout(); render(true);
    };
  });
  const rf = $('[data-led="refresh"]', el);
  if (rf) rf.onclick = () => { if (typeof refreshAll === 'function') refreshAll(); };
  const face = $('.led-dial', el);
  if (face) {
    const open = e => { if (e) e.stopPropagation(); openDialSlice({ kind: 'cls', key: clsFilter || '' }); };
    face.onclick = open;
    face.onkeydown = e => { if (e && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(e); } };
  }
  const fa = $('#ledStopA', el);
  const fb = $('#ledStopB', el);
  const sync = which => {
    ledTo = Math.max(0, Math.min(LED_LAST, +((fa && fa.value) || 0)));
    ledFrom = Math.max(0, Math.min(LED_LAST, +((fb && fb.value) || 0)));
    if (ledTo > ledFrom) { if (which === 'a') ledFrom = ledTo; else ledTo = ledFrom; }
    if (ledTo === ledFrom && ledTo > 0) {
      if (which === 'a') { ledFrom = Math.min(LED_LAST, ledTo + 1); if (ledFrom === ledTo) ledTo = ledTo - 1; }
      else { ledTo = Math.max(0, ledFrom - 1); if (ledTo === ledFrom) ledFrom = Math.min(LED_LAST, ledFrom + 1); }
    }
    ledPaintWin(el);
  };
  bindLedRows(el);
  if (fa) fa.oninput = () => sync('a');
  if (fb) fb.oninput = () => sync('b');
  ledPaintWin(el);
  }
