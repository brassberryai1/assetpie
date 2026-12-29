/* MarketPulse Pro · mutual fund codes from brokers (Morningstar ids -> AMFI scheme codes)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// ======================= 2.10.0: mutual fund codes from brokers (Angel One 0P0001RK6R) =======================
// Codes like 0P0001RK6R are Morningstar ids of mutual funds (Yahoo: 0P0001RK6R.BO). They were saved as stocks and
// showed in "Not trading"; load() moves them to mutual funds once (copy kept as fp_state_v1_pre210, Undo in the
// Mutual funds screen). The AMFI scheme code comes from the built-in list, the scheme name in the statement, or a
// lookup (Yahoo fund name -> mfapi.in search). Unsure ones are picked by the user once and remembered (S.mfCodeMap).
var MFC = window.MfCodes;
function mfMap() { S.mfCodeMap = S.mfCodeMap || {}; return S.mfCodeMap; }
// 2.10.1: a symbol counts as an exchange share only when the last price refresh found a share quote for it
function mfListed(h) { if (!CACHE || !CACHE.lastRefresh) return true; const q = (CACHE.quotes || {})[C.yahooSymbol(h.symbol, h.exchange)]; return !!(q && +q.price > 0); }
// 2.10.1: every open / Drive load / restore / import / render: any stock holding that is really a mutual fund moves
// to Mutual funds (all folders, no one-time flag). The moved stock rows are kept (fp_state_v1_premf) for Undo, and
// the first time an untouched copy of the whole data is kept as fp_state_v1_pre210 too. Returns the number moved.
function mfReclassify(raw, noSave) {
  if (!MFC || !S || !S.holdings) return 0;
  const mg0 = S.settings.mfMig210;
  if (mg0 && mg0.undone && !S.settings.mfKeep210) {
    // the 2.10.0 move was undone by hand: leave those holdings as stocks
    S.settings.mfKeep210 = 1; S.holdings.forEach(h => { if (MFC.stockIsMf(h)) h.keepStock = 1; });
  }
  if (!S.holdings.some(h => { return MFC.stockIsMf(h, mfListed); })) return 0;
  try { if (!localStorage.getItem(STATE_KEY + '_pre210')) localStorage.setItem(STATE_KEY + '_pre210', raw || JSON.stringify(S)); } catch (e) { }
  const r = MFC.reclassify(S, mfMap(), mfListed);
  let prev = []; try { prev = JSON.parse(localStorage.getItem(STATE_KEY + '_premf') || '[]') || []; } catch (e) { prev = []; }
  const keep = prev.filter(h => { return !r.moved.some(m => { return m.id === h.id; }); }).concat(r.moved);
  try { localStorage.setItem(STATE_KEY + '_premf', JSON.stringify(keep)); } catch (e) { }
  const mg = S.settings.mfMig210 && !S.settings.mfMig210.undone ? S.settings.mfMig210 : { ids: [] };
  var ids = (mg.ids || []).concat(r.moved.map(h => { return h.id; })).filter((v, i, a) => { return a.indexOf(v) === i; });
  S.settings.mfMig210 = { at: Date.now(), n: ids.length, ids: ids, dropped: (mg.dropped || []).concat(r.dropped), v: '2.10.1' };
  if (!noSave) { try { localStorage.setItem(STATE_KEY, JSON.stringify(S)); } catch (e) { } }
  return r.moved.length;
}
function rememberMfCode(key, code, name, via) {
  if (!key || !code) return;
  mfMap()[key] = { code: String(code), name: name || '', via: via || 'user', at: Date.now() };
  C.setMfMap(mfMap());
  S.holdings.forEach(h => { if (h.type === 'mf' && MFC.fundKey(h) === key && (!h.schemeCode || via === 'user')) { h.schemeCode = String(code); if (name && (!h.name || h.name.length < 6 || via === 'user' || MFC.isMsCode(h.name))) h.name = name; } });
}
function mfUnresolved() { const o = {}; if (!MFC) return o; S.holdings.forEach(h => { if (h.type === 'mf' && !h.schemeCode) { const k = MFC.fundKey(h); if (k && (h.msId || h.migratedFrom)) (o[k] = o[k] || []).push(h); } }); return o; }
var mfCodeJob = null;
function msTimed(p, ms) { return Promise.race([p, new Promise(function (res, rej) { setTimeout(() => { rej(new Error('Timeout')); }, ms || 40000); })]); }
function msSearch(q) { return q ? msTimed(mfSearchText(q), 40000).then(t => { const j = JSON.parse(t); return Array.isArray(j) ? j : []; }).catch(() => { return []; }) : Promise.resolve([]); }
// fund name of a Morningstar code from Yahoo: search "<code>.BO", then "<code>", then the chart's longName
function msYahooName(code) {
  function fromSearch(q) {
    return msTimed(yahoo(`/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=5&newsCount=0`), 60000).then(t => {
      const j = JSON.parse(t);
      const qs = j.quotes || [];
      const x = qs.filter(y => { return String(y.symbol || '').toUpperCase().indexOf(code) === 0; })[0];
      return x ? (x.longname || '') : '';
    }).catch(() => { return ''; });
  }
  return fromSearch(code + '.BO').then(n => { return n || fromSearch(code); }).then(n => {
    return n || msTimed(yahoo(`/v8/finance/chart/${encodeURIComponent(code + '.BO')}?range=1d&interval=1d`), 60000).then(t => { let m = ((JSON.parse(t).chart || {}).result || [])[0]; m = m && m.meta || {}; return m.longName || ''; }).catch(() => { return ''; });
  }).then(n => { return n && !MFC.isMsCode(n) ? n : ''; });
}
// name -> mfapi.in scheme (full query, then AMC + first words); returns pickScheme result or null
function msMatch(nm) {
  return msSearch(MFC.searchQuery(nm)).then(r => {
    const p = MFC.pickScheme(r, nm); if (p && p.sure) return p;
    return msSearch(MFC.simpleQuery(nm)).then(r2 => { const p2 = MFC.pickScheme(r2, nm); return (p2 && (p2.sure || !p || p2.score > p.score)) ? p2 : p; });
  });
}
// Resolution chain: remembered / built-in map -> scheme name in the statement -> Yahoo fund name -> mfapi.in search.
function ensureMfCodes(force) {
  if (!MFC || mfCodeJob) return mfCodeJob || Promise.resolve();
  // 2.11.2: 0P0000XWAT (Yahoo: ICICI Prudential Large Cap Dir Gr) was mapped to Large & Mid Cap (120596) by mistake
  let fx = 0;S.holdings.forEach(h => { if (h.type === 'mf' && MFC.fundKey(h) === '0P0000XWAT' && String(h.schemeCode) === '120596') { h.schemeCode = '120586'; h.name = 'ICICI Prudential Large Cap Fund (erstwhile Bluechip Fund) - Direct Plan - Growth'; fx = 1; } });
  const mm = mfMap();if (mm['0P0000XWAT'] && mm['0P0000XWAT'].code === '120596' && mm['0P0000XWAT'].via !== 'user') { delete mm['0P0000XWAT']; fx = 1; }
  if (fx) { C.setMfMap(mm); save(); }
  if (MFC.applyMap(S, mfMap())) save();
  const todo = mfUnresolved();
  let codes = Object.keys(todo);
  CACHE.msTry = CACHE.msTry || {};
  codes = codes.filter(c => { const t = CACHE.msTry[c]; return force || !t || Date.now() - t.t > (t.fail || !t.name ? 30 * 60000 : 12 * 3600000); });
  if (!codes.length) return Promise.resolve();
  mfCodeJob = pool(codes, 2, code => {
    const hName = (todo[code].filter(h => { return h.name && h.name.length > 6 && !MFC.isMsCode(h.name); })[0] || {}).name || '';
    const isMs = MFC.isMsCode(code);
    const yP = isMs ? msYahooName(code) : Promise.resolve('');
    return yP.then(yName => {
      CACHE.msTry[code] = { t: Date.now(), name: yName || hName };
      const names = [hName, yName].filter((n, i, a) => { return n && a.indexOf(n) === i; });
      if (!names.length) { CACHE.msTry[code].fail = 1; return; }
      let best = null;
      return names.reduce((p, nm) => {
        return p.then(() => { if (best && best.sure) return; return msMatch(nm).then(r => { if (r && (!best || r.sure || r.score > best.score)) best = r; }); });
      }, Promise.resolve()).then(() => {
        if (!best) { CACHE.msTry[code].fail = 1; return; }
        if (best.sure) rememberMfCode(code, best.schemeCode, best.schemeName, 'auto');
        else CACHE.msTry[code].suggest = { code: best.schemeCode, name: best.schemeName };
      });
    }).catch(() => { CACHE.msTry[code] = { t: Date.now(), fail: 1 }; });
  }).then(() => { mfCodeJob = null; saveCache(); save(); render(true); refreshAll(); }, () => { mfCodeJob = null; });
  return mfCodeJob;
}
// pick the scheme for a fund code by hand (search mfapi.in); remembered for every holding / import with that code
function chooseMfScheme(key, after) {
  const hint = (CACHE.msTry || {})[key] || {};
  const hs = S.holdings.filter(h => { return h.type === 'mf' && MFC.fundKey(h) === key; });
  const label = /^N:/.test(key) ? (hs[0] && hs[0].name) || key.slice(2) : key;
  const isMs = MFC.isMsCode(key);
  openSheet((hs.some(h => { return h.schemeCode; }) ? 'Change scheme · ' : 'Which mutual fund is ') + label + (hs.some(h => { return h.schemeCode; }) ? '' : '?'), body => {
    const cur = hs.filter(h => { return h.schemeCode; })[0];
    let x = `<p class="hint" style="margin-top:0">${(isMs ? `Your broker lists this fund only by the code <b>${esc(key)}</b> (a Morningstar fund id). ` : `Your broker statement does not give the AMFI scheme for <b>${esc(label)}</b>. `)}Pick the scheme once: the app remembers it, prices it by NAV and uses it for future imports.${(hint.name ? ` Yahoo / statement name: <b>${esc(hint.name)}</b>.` : '')}${(cur ? ` Now: <b>${esc(cur.name)}</b> (AMFI ${esc(cur.schemeCode)}).` : '')}</p>`;
    if (hint.suggest) x += `<button type="button" class="btn block" id="ms_sug">Use: ${esc(hint.suggest.name)} (AMFI ${esc(hint.suggest.code)})</button>`;
    x += fld('Search scheme', inp('f_search', '', 'search', 'placeholder="e.g. HDFC Pharma Direct Growth" autocomplete="off"') + '<div id="f_results"></div>');
    x += `<p class="hint">${hs.length} holding${(hs.length === 1 ? '' : 's')} with this fund: ${esc(hs.map(h => { return folderPathOf(h.memberId) + ' · ' + C.fmtNum(h.units, 3) + ' units'; }).join('; '))}</p>`;
    body.innerHTML = x;
    const done = (code, name) => { rememberMfCode(key, code, name, 'user'); save(); closeTop(); toast(`Saved: ${label} = ${name}`); render(true); refreshAll(); if (after) after(); };
    const sb = $('#ms_sug', body);if (sb) sb.onclick = () => { done(hint.suggest.code, hint.suggest.name); };
    bindSearch(body, q => {
      return mfSearchText(q).then(t => { return JSON.parse(t).slice(0, 40).map(r => { return { title: r.schemeName, sub: `AMFI ${r.schemeCode}`, data: r }; }); });
    }, r => { done(String(r.schemeCode), r.schemeName); });
    const si = $('#f_search', body);
    const sq = hint.name || (hs[0] && !MFC.isMsCode(hs[0].name) ? hs[0].name : '');
    if (si && sq) { si.value = MFC.searchQuery(sq); si.oninput(); }
  }, '', { size: 'form' });
}
function mfMigNoticeHtml() {
  const mg = S.settings.mfMig210;
  if (!mg || !mg.n || mg.seen) return '';
  const un = Object.keys(mfUnresolved()).length;
  return `<div class="card soft span2 mig-card"><b>🔁 ${mg.n} mutual fund${(mg.n === 1 ? ' was' : 's were')} listed as stocks</b><div class="hint">Your broker statement (Angel One) shows funds by a code such as 0P0001RK6R. ${(mg.n === 1 ? 'It is' : 'They are')} now under Mutual funds, priced by NAV, and no longer in “Not trading”.${(un ? ` ${un} still need${(un === 1 ? 's' : '')} the scheme picked: tap it below.` : '')}</div><div class="row gap mt"><button type="button" class="btn sm" data-act="migok">OK</button><button type="button" class="btn sm ghost" data-act="migundo">Undo</button></div></div>`;
}
function bindMigNotice(el) {
  $$('[data-act="migok"]', el).forEach(b => { b.onclick = () => { S.settings.mfMig210.seen = 1; save(); render(true); }; });
  $$('[data-act="migundo"]', el).forEach(b => { b.onclick = undoMfMigration; });
}
function undoMfMigration() {
  const mg = S.settings.mfMig210 || {};
  let prev = null;
  try { prev = JSON.parse(localStorage.getItem(STATE_KEY + '_premf') || 'null'); } catch (e) { }
  if (prev && prev.length) {
    return confirmBox(`Put the ${prev.length} fund(s) back under Stocks, as they were before they were moved? Nothing else changes, and the app will not move them again.`, () => {
      const byId = {}; prev.forEach(h => { byId[h.id] = h; });
      const seen = {};
      S.holdings = S.holdings.map(h => { if (byId[h.id]) { seen[h.id] = 1; const o = byId[h.id]; o.keepStock = 1; return o; } return h; });
      prev.forEach(h => { if (!seen[h.id] && (mg.dropped || []).indexOf(h.id) >= 0) { h.keepStock = 1; S.holdings.push(h); } });
      S.settings.mfMig210 = { undone: Date.now(), n: 0 }; S.settings.mfKeep210 = 1;
      try { localStorage.removeItem(STATE_KEY + '_premf'); } catch (e) { }
      save(); render(); toast('Undone: funds are back under Stocks');
    });
  }
  let raw = null;try { raw = localStorage.getItem(STATE_KEY + '_pre210'); } catch (e) { }
  if (!raw) return toast('No copy from before the move was found');
  confirmBox(`Put the ${(mg.n || '')} fund(s) back under Stocks, exactly as before ${(mg.at ? fmtTime(mg.at) : 'the update')}? Other changes made since then are undone too.`, () => {
    try {
      const old = C.migrate(JSON.parse(raw));
      old.settings.mfMig210 = { undone: Date.now(), n: 0 }; old.settings.mfKeep210 = 1;
      old.holdings.forEach(h => { if (MFC.stockIsMf(h)) h.keepStock = 1; });
      old.mfCodeMap = S.mfCodeMap;
      S = old; save(); render(); renderDrawerScope(); toast('Undone: funds are back under Stocks');
    } catch (e) { toast(`Could not undo: ${e.message}`); }
  });
}
function mfPickHtml() {
  const un = mfUnresolved();
  const ks = Object.keys(un);
  if (!ks.length) return '';
  return `<div class="card span2 mf-confirm" style="border:2px solid var(--accent,#f59e0b)"><h3 style="margin:0 0 6px">🔎 Funds to confirm <span class="muted small">${ks.length}</span></h3><div class="hint" style="margin-bottom:6px">Your broker shows ${(ks.length === 1 ? 'this mutual fund' : 'these mutual funds')} only by a code. Pick the scheme once (search by name) and the app remembers it and prices it by NAV. Until then it is valued at the statement price.</div>${ks.map(k => {
    const hs = un[k];
    const tr = (CACHE.msTry || {})[k] || {};
    const nm = (hs[0].name && !MFC.isMsCode(hs[0].name) ? hs[0].name : '') || tr.name || '';
    return `<div class="list-item"><div class="grow"><div class="li-title">${esc(nm || `Fund ${k}`)}</div><div class="li-sub">${esc(/^N:/.test(k) ? 'no scheme code' : k)} · ${hs.length} holding${(hs.length === 1 ? '' : 's')}${(tr.suggest ? ` · maybe ${esc(tr.suggest.name)}` : '')}</div></div>${(tr.suggest ? `<button type="button" class="btn sm" data-msuse="${esc(k)}">Use</button> ` : '')}<button type="button" class="btn sm${(tr.suggest ? ' ghost' : '')}" data-mspick="${esc(k)}">🔎 Search</button></div>`;
  }).join('')}</div>`;
}
