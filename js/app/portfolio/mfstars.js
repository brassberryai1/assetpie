/* MarketPulse Pro · mutual fund star rating (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js).
 * Needs js/mfrating.js. */
'use strict';
// ---------------- 2.20.0: MF star rating (js/mfrating.js) ----------------
// Each fund is ranked against up to 15 peers of its SEBI category and plan (Direct / Regular, Growth option, from
// data/mf-cats.json) on 1y / 3y / 5y CAGR, median rolling 1-year return and 3-year max drawdown (mfapi.in NAV, last
// ~5 years). Own funds are re-rated once a day, peer measures are kept 3 days. No stars when peers cannot load.
var MFR = { cats: null, catsP: null, job: null, done: 0, total: 0, err: '' };
function mfCats() {
  if (MFR.cats) return Promise.resolve(MFR.cats);
  if (!MFR.catsP) MFR.catsP = fetch('data/mf-cats.json').then(r => { if (!r.ok) throw new Error(`mf categories ${r.status}`); return r.json(); })
    .then(j => { MFR.cats = j; return j; }, e => { MFR.catsP = null; throw e; });
  return MFR.catsP;
}
function mfmFresh(e, peer) { return !!e && (peer ? Date.now() - e.ts < 3 * 864e5 : istDayKey(e.ts) === istDayKey()); }
function r2(v) { return typeof v === 'number' && isFinite(v) ? Math.round(v * 100) / 100 : null; }
function mfMetrics(code, peer, force, pri) {
  CACHE.mfm = CACHE.mfm || {};
  const e = CACHE.mfm[code];
  if (!force && mfmFresh(e, peer)) return Promise.resolve(e.m);
  const u = `https://api.mfapi.in/mf/${encodeURIComponent(code)}?startDate=${istDayKey(Date.now() - (5 * 365 + 45) * 864e5)}&endDate=${istDayKey()}`;
  return httpGet(u, null, pri ? { pri: true } : null).then(t => {
    const m = MFRating.metrics(MFRating.series(t), Date.now());
    CACHE.mfm[code] = { ts: Date.now(), m: m ? { r1: r2(m.r1), r3: r2(m.r3), r5: r2(m.r5), roll: r2(m.roll), dd: r2(m.dd) } : null };
    return CACHE.mfm[code].m;
  });
}
function mfName(code) { const o = window.MFLIST && MFLIST.byCode(+code); return o ? o.schemeName : `Scheme ${code}`; }
function mfRateCode(h, cats) {
  const code = +h.schemeCode; if (!cats || !window.MFLIST) return code;
  return MFRating.growthSibling(cats, c => { const o = MFLIST.byCode(c); return o && o.schemeName; }, code) || code;
}
var mfPaintT = 0;
function mfPaint(now) {
  if (now) { clearTimeout(mfPaintT); mfPaintT = 0; if (tab === 'mfs') render(true); else refreshSheets(); return; }
  if (!mfPaintT) mfPaintT = setTimeout(() => { mfPaintT = 0; if (tab === 'mfs') render(true); else refreshSheets(); }, 1500);
}
// codes: only these schemeCodes (a fund's detail); force: refetch the funds' own NAV (Suggestions)
function ensureMfStars(force, codes, pri) {
  if (MFR.job) return MFR.job;
  const hs = S.holdings.filter(h => { return h.type === 'mf' && h.schemeCode && (!codes || codes.indexOf(String(h.schemeCode)) >= 0); });
  if (!hs.length || !window.MFRating) return Promise.resolve();
  if (!force && MFR.failAt && Date.now() - MFR.failAt < 5 * 60000) return Promise.resolve(); // offline: no retry loop
  CACHE.mfr = CACHE.mfr || {};
  MFR.err = '';
  MFR.job = mfCats().then(cats => {
    return (window.MFLIST ? MFLIST.load().catch(() => { }) : Promise.resolve()).then(() => {
      const todo = {};
      const now = Date.now();
      hs.forEach(h => {
        const rc = String(mfRateCode(h, cats)); CACHE.mfr[`h${h.schemeCode}`] = rc;
        const r = CACHE.mfr[rc];
        if (!force && r && istDayKey(r.ts) === istDayKey() && (r.stars !== null || now - r.ts < 30 * 60000)) return; // a failed rating retries after 30 min
        todo[rc] = MFRating.pickPeers(cats, rc, 15);
      });
      const codesTodo = Object.keys(todo);if (!codesTodo.length) return false;
      const all = {};codesTodo.forEach(c => { all[c] = 0; ((todo[c] && todo[c].peers) || []).forEach(p => { if (!(p in all)) all[p] = 1; }); });
      const list = Object.keys(all);MFR.done = 0;MFR.total = list.length;
      return pool(list, 6, c => { return mfMetrics(c, all[c] === 1, !!force && all[c] === 0, pri).catch(e => { MFR.err = (e && e.message) || 'mfapi.in unavailable'; return null; }).then(() => { MFR.done++; mfPaint(); }); })
        .then(() => {
          codesTodo.forEach(c => {
            const pk = todo[c];
            const at = Date.now();
            if (!pk) { CACHE.mfr[c] = { ts: at, stars: null, why: 'Category not in the AMFI list: not rated' }; return; }
            const self = (CACHE.mfm[c] || {}).m || null;
            const peers = pk.peers.map(p => { return (CACHE.mfm[p] || {}).m; }).filter(Boolean);
            CACHE.mfr[c] = Object.assign({ ts: at, cat: pk.category, direct: pk.direct, sib: String(c) }, MFRating.rate(self, peers));
          });
          return true;
        });
    });
  }).catch(e => { MFR.err = (e && e.message) || 'rating unavailable'; MFR.failAt = Date.now(); return true; }).then(changed => { MFR.job = null; if (changed) { saveCache(); mfPaint(true); } });
  return MFR.job;
}
// best-rated peers (top 3 by score) for a fund, each peer rated against the rest of the sample
function mfAlternatives(h) {
  const cats = MFR.cats;
  const rc = cats ? String(mfRateCode(h, cats)) : '';
  const pk = rc && MFRating.pickPeers(cats, rc, 15);
  if (!pk) return [];
  const pool0 = [rc].concat(pk.peers.map(String));
  const ms = {};
  const ratings = {};
  pool0.forEach(c => { const e = (CACHE.mfm || {})[c]; if (e && e.m) ms[c] = e.m; });
  Object.keys(ms).forEach(c => { ratings[c] = MFRating.rate(ms[c], Object.keys(ms).filter(o => { return o !== c; }).map(o => { return ms[o]; })); });
  return MFRating.suggest(rc, ratings, 3).map(c => { return { code: c, name: mfName(c), r: ratings[c] }; });
}
function mfRatingCard(h) {
  const r = mfRatingOf(h);
  let x = '<div class="card mf-rate"><h3>⭐ Category rating <span class="muted small">rule-based, past NAV</span></h3>';
  if (!h.schemeCode) return x + '<p class="hint">Choose the scheme to rate it against its category.</p></div>';
  if (MFR.job && (!r || codesBusy(h))) x += `<div class="pstat">⏳ Comparing with category peers <span>${MFR.done} / ${MFR.total}</span><div class="prog"><i style="width:${(MFR.total ? MFR.done / MFR.total * 100 : 0).toFixed(0)}%"></i></div></div>`;
  if (r && r.stars !== null && r.stars !== undefined) {
    x += `<div class="row gap wrap" style="align-items:center">${starsHtml(r.stars)}${(r.switchHint ? '<span class="badge neg mf-switch">Switch?</span>' : '')}</div>`;
    x += `<p class="small" style="margin:6px 0 0">${esc(r.why)}</p><p class="hint" style="margin:4px 0 0">${esc(r.cat || '')} · ${(r.direct ? 'Direct' : 'Regular')} plan · vs ${r.peers} peers${(String(r.sib) !== String(h.schemeCode) ? ' · rated on the Growth option of this fund' : '')}</p>`;
  } else if (r) x += `<p class="hint">No stars: ${esc(r.why || 'not rated')}${(MFR.err ? ` (${esc(MFR.err)})` : '')}</p>`;
  else if (!MFR.job) x += `<p class="hint">Not rated yet${(MFR.err ? ` (${esc(MFR.err)})` : '')}.</p>`;
  const so = mfSugOpen[h.id];
  x += `<div class="row gap mt"><button type="button" class="btn sm ghost" data-mfsug="${esc(h.id)}"${(so === 'loading' ? ' disabled' : '')}>💡 Suggestions</button></div><div class="mf-sug-box">${(so === 'loading' ? '<p class="hint">⏳ Fetching current NAVs from mfapi.in…</p>' : (so ? mfSuggestHtml(h) : ''))}</div>`;
  return x + '<p class="hint" style="margin:6px 0 0">5 = top of its category, ½ = bottom. Based on 1y / 3y / 5y return, rolling 1-year return and the worst fall. Rule-based, not investment advice.</p></div>';
}
function codesBusy() { return !!MFR.job; }
function mfSuggestHtml(h) {
  const r = mfRatingOf(h);
  if (!r || r.stars === null || r.stars === undefined) return `<p class="hint">No rating, so no suggestion${(r && r.why ? `: ${esc(r.why)}` : '')}.</p>`;
  if (r.stars > 2) return `<p class="small">✅ ${(r.stars >= 4 ? 'Rated well' : 'Mid-table')} in its category: no switch suggested. Review again if it slips to 2 stars or less.</p>`;
  const alt = mfAlternatives(h);
  if (!alt.length) return '<p class="hint">No better-rated peer found in the sample.</p>';
  return `<p class="small"><b>Better-rated funds in the same category</b> (${(r.direct ? 'Direct' : 'Regular')}, Growth):</p>${alt.map(a => {
  return `<div class="mf-alt"><b>${esc(a.name)}</b> ${starsHtml(a.r.stars, true)}<small>${esc(a.r.why)}</small></div>`;
}).join('')}<p class="hint">Check exit load and capital-gains tax before switching. Rule-based on past NAV, not investment advice.</p>`;
}
var mfSugOpen = {};
function bindMfSuggest(root, h, done) {
  const b = $('[data-mfsug]', root); if (!b) return;
  b.onclick = () => {
    mfSugOpen[h.id] = 'loading'; if (done) done();
    const go = () => { return ensureMfStars(true, [String(h.schemeCode)], true); };
    (MFR.job ? MFR.job.then(go) : go()).then(() => { mfSugOpen[h.id] = true; if (done) done(); });
  };
}
