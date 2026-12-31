/* MarketPulse Pro · start-up: js/market.js bridge, boot(), window.__app (loaded last)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// 2.19.1: once the scans have been used, keep them current in the background (after the close it picks up the formed candle).
// 3.13: ensureSignals here is the stub from js/app/lazy.js, so the Signals code loads only when there are saved scans
setTimeout(function bgSig() { try { if (CACHE.sig && Object.keys(CACHE.sig).length && !document.hidden) ensureSignals(false, true); } catch (e) { } setTimeout(bgSig, 20 * 60000); }, 30000);


// 6.71: the scanner's engine, fetched once in the background into a cache of its own so the first scan on a phone works
// with no network. It is deliberately NOT in the service worker's SHELL: SHELL is re-downloaded on every update, and this
// is 10.5 MB. A separate cache keyed by nothing but its own name is fetched once per device and survives every update.
// Nothing waits on it - it starts after the first screen, only when the browser is idle, and never on Save-Data or 2G.
var OCR_CACHE = 'mv-ocr-v1';
// 6.72: the Hindi data is last in the list, so a slow or failed download of it never holds up the English engine
var OCR_FILES = ['lib/ocr/tesseract.min.js', 'lib/ocr/worker.min.js', 'lib/ocr/tesseract-core-lstm.wasm.js', 'lib/ocr/tesseract-core-simd-lstm.wasm.js', 'lib/ocr/eng.traineddata.gz', 'lib/ocr/hin.traineddata.gz'];
function warmOcrEngine() {
  try {
    if (!('caches' in window) || !navigator.onLine) return;
    var cn = navigator.connection || {};
    if (cn.saveData || /(^|-)2g$/.test(String(cn.effectiveType || ''))) return;
    caches.open(OCR_CACHE).then(function (cache) {
      var i = 0;
      var next = function () {
        if (i >= OCR_FILES.length) return;
        var u = OCR_FILES[i++];
        cache.match(u).then(function (hit) {
          if (hit) return next();
          return fetch(u, { cache: 'no-cache' }).then(function (r) {
            if (r && r.ok) return cache.put(u, r.clone());
          }).catch(function () { }).then(next);
        }, next);
      };
      next();
    }).catch(function () { });
  } catch (e) { }
}

// ================= 2.13.0: bridge for js/market.js (live bar, Live market screen, extra search engines) =================
let liveRepaintAt = 0;
function exposeBridge() {
  window.DP = {
    yahoo(path) { return WEB ? window.WebNet.get(`https://query1.finance.yahoo.com${path}`, { ttl: 0 }) : yahoo(path); },
    get(url, o) { return WEB ? window.WebNet.get(url, Object.assign({ ttl: 0 }, o || {})) : httpGet(url); },
    // 2.16.0: the user's own relay (relay/worker.js) from an unlocked NSE / Breeze / BSE key, for NCDEX / IBJA pages
    relay() { if (!WEB) return null; const k = liveKeys().filter(x => x.provider !== 'custom' && /^https:\/\//i.test(x.relayUrl || '') && x.relayToken)[0]; return k ? { url: String(k.relayUrl).replace(/\/+$/, ''), token: k.relayToken } : null; },
    toast, openSheet, esc, setTab,
    openSearch(q, eng) { return openGlobalSearch(q || '', eng || 'all'); },
    heldSymbols() { return stockSymbols(); },
    isHeld(ys) { return stockSymbols().indexOf(ys) >= 0; },
    heldQuotes() {
      const nm = {};
      S.holdings.forEach(h => { if (h.type === 'stock' && h.symbol) { const k = C.yahooSymbol(h.symbol, h.exchange); if (!nm[k]) nm[k] = C.stockLabel ? C.stockLabel(h) : h.symbol; } });
      return stockSymbols().map(ys => { const q = CACHE.quotes[ys]; return q && isFinite(q.price) && q.prevClose > 0 ? { sym: ys, name: nm[ys] || ys, price: q.price, pct: (q.price - q.prevClose) / q.prevClose * 100 } : null; }).filter(Boolean);
    },
    openHolding(ys) {
      const h = S.holdings.filter(x => x.type === 'stock' && x.symbol && C.yahooSymbol(x.symbol, x.exchange) === ys)[0];
      if (!h) return;
      while (sheetStack.length) closeTop();
      openHolding(h.id);
    },
    // live prices for the stocks you hold flow into the same cache the portfolio uses, then the open screen repaints
    applyQuotes(m, syms) {
      const mine = {}; stockSymbols().forEach(s => { mine[s] = 1; });
      let n = 0;
      (syms || Object.keys(m)).forEach(s => { if (mine[s] && m[s] && isFinite(m[s].price)) { const q = Object.assign({}, m[s]); delete q.series; applySparkQuote(s, q); n++; } });
      if (!n) return;
      CACHE.lastRefresh = Date.now(); saveCache();
      const t = Date.now();
      const typing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      if (t - liveRepaintAt > 8000 && !sheetStack.length && !typing && !document.hidden && /^(dashboard|stocks|holdings)$/.test(tab)) { liveRepaintAt = t; render(true); }
    }
  };
}

function boot() {
  load();
  if (loadFailed) { showRecovery(); return; }
  menuModeMigrate612();maybeAutoBackup();applyTheme();applyLayout();bindFab();bindOverflowMenu();
  window.addEventListener('pagehide', flushUi);document.addEventListener('visibilitychange', () => { if (document.hidden) flushUi(); });setTimeout(purgeTrash, 5000);setTimeout(() => { ensureMfCodes(); }, 2500);
  // 6.21: a press held on a picture must not open the browser's "Download image" menu. Every picture in the app is
  // decoration and none of them takes a touch (css/layout-dial.css), so this is the second lock on the same door: the
  // copy of the logo / icon / opening cover that used to land in the phone's gallery cannot be made from the page.
  document.addEventListener('contextmenu', e => { const t = e.target; if (t && (t.tagName === 'IMG' || (t.closest && t.closest('picture')))) e.preventDefault(); }, true);
  document.addEventListener('dragstart', e => { if (e.target && e.target.tagName === 'IMG') e.preventDefault(); }, true);
  document.addEventListener('click', e => {
    const tile = e.target && e.target.closest && e.target.closest('.qtile, [data-tab], [data-navroute], .nav-route, .drawer-nav button, .fund-sections button, .candle-types button, .menu-row, .bottom-nav button, .nav-rail button, .nav-rudder button');
    if (!tile || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    tile.classList.remove('menu-tile-click');
    void tile.offsetWidth;
    tile.classList.add('menu-tile-click');
    tile.addEventListener('animationend', () => { tile.classList.remove('menu-tile-click'); }, { once: true });
    setTimeout(() => { tile.classList.remove('menu-tile-click'); }, 320);
  });
  document.addEventListener('click', e => { const b = e.target && e.target.closest && e.target.closest('[data-mspick]'); if (b) { e.preventDefault(); chooseMfScheme(b.getAttribute('data-mspick')); return; } const u = e.target && e.target.closest && e.target.closest('[data-msuse]'); if (u) {
    e.preventDefault();
    const k = u.getAttribute('data-msuse');
    const sg = ((CACHE.msTry || {})[k] || {}).suggest;
    if (sg) { rememberMfCode(k, sg.code, sg.name, 'user'); save(); toast(`Saved: ${sg.name}`); render(true); refreshAll(); }
  } });
  const sp = $('#splash');if (sp) { sp.onclick = () => { hideSplash(true); }; }
  $$('#bottomNav [data-bn]').forEach(b => { b.onclick = () => { const t = b.getAttribute('data-bn'); if (t === 'menu') { openNavSheet(); return; } closeDrawer(); setTab(t); }; });
  $$('#navRudder [data-rd]').forEach(b => { b.onclick = () => { const t = b.getAttribute('data-rd'); if (t === 'menu') { openNavSheet(); return; } while (sheetStack.length) closeTop(); setTab(t); }; });
  const nrl = $('#navRail');if (nrl) nrl.onclick = e => { const b = e.target.closest('[data-navroute]'); if (!b) return; while (sheetStack.length) closeTop(); setTab(b.getAttribute('data-navroute')); };
  const dx = $('#drawerExit');if (dx) dx.onclick = () => { closeDrawer(); askExit(); };
  if (S.settings.dashAlloc) dashAlloc = S.settings.dashAlloc;
  if (S.settings.heatMode === 'pnl') heatMode = 'pnl';
  if (S.settings.heatScope === 'all') heatScope = 'all';
  $$('#tabbar button').forEach(b => { b.onclick = () => { while (sheetStack.length) closeTop(); if (drawerIsOverlay()) closeDrawer(); setTab(b.getAttribute('data-tab')); }; });
  initSidePanel();
  $('#menuBtn').onclick = () => { if (document.body.classList.contains('drawer-open')) closeDrawer(); else openPrimaryNav(); };
  $('#drawerMenuMode').onclick = () => { setDrawerMenuMode(!drawerGridMode); };
  if (typeof bindMenuFind === 'function') bindMenuFind();
  const navFab = $('#navFab');if (navFab) navFab.onclick = e => { e.stopPropagation(); openNavFabMenu(); };
  const navFabMenu = $('#navFabMenu');if (navFabMenu) navFabMenu.onclick = e => {
      const b = e.target.closest('[data-navroute]'); if (!b) return;
      const destination = b.getAttribute('data-navroute'); closeNavFabMenu(); setTab(destination);
    };
  $('#drawerClose').onclick = closeDrawer;
  const stg = $('#sideToggle');if (stg) stg.onclick = () => { toggleSideRail(); };
  syncSideToggle();
  const ssb = $('#sideScopeBtn');if (ssb) ssb.onclick = () => { if (document.documentElement.classList.contains('side-rail')) toggleSideRail(false); const open = !document.body.classList.contains('side-scope-open'); document.body.classList.toggle('side-scope-open', open); ssb.setAttribute('aria-expanded', String(open)); };
  $$('#tabbar [data-tab]').forEach(b => { const l = $('span', b); if (l && !b.title) b.title = l.textContent; });
  $('#scrim').onclick = closeDrawer;
  $('#drawerVer').textContent = APP_NAME + ' ' + APP_VERSION + (WEB ? ' · web' : '');
  let dx0 = null;
  const drw = $('#drawer');
  drw.addEventListener('touchstart', e => { dx0 = e.touches[0].clientX; }, { passive: true });
  drw.addEventListener('touchend', e => { if (dx0 !== null && dx0 - ((e.changedTouches[0] || {}).clientX || dx0) > 60 && drawerIsOverlay()) closeDrawer(); dx0 = null; });
  $('#btnRefresh').onclick = () => { if (tab === 'news') { CACHE.news = {}; renderNews($('#main')); } refreshAll({ force: true }); };
  $('#memberChip').onclick = chooseMember;
  const bs = $('#btnSearch');if (bs) bs.onclick = () => { openGlobalSearch(); };
  const dsr = $('#drawerSearch');if (dsr) dsr.onclick = () => { openGlobalSearch(); };
  document.addEventListener('keydown', e => {
    const t = e.target;
    const typing = t && (/^(input|textarea|select)$/i.test(t.tagName) || t.isContentEditable);
    if (appLocked) return;if (((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) || (e.key === '/' && !typing && !sheetStack.length)) { e.preventDefault(); openGlobalSearch(); }
  });
  if (window.matchMedia) { const mq = window.matchMedia('(prefers-color-scheme: dark)'); if (mq.addEventListener) mq.addEventListener('change', applyTheme); }
  setupPTR();
  let wasWide = isWide();
  var rzT;
  // 2.13.0: only a real width change re-renders; phones fire height-only resizes while scrolling (address bar,
  // keyboard), which used to rebuild the whole dashboard again and again and made the app feel stuck.
  let lastW = window.innerWidth;
  window.addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(() => {
    const w = isWide();
    const vw = window.innerWidth;
    if (w !== wasWide) { wasWide = w; lastW = vw; closeDrawer(); render(true); } else if (Math.abs(vw - lastW) > 40 && (tab === 'dashboard' || tab === 'reports')) { lastW = vw; render(true); }
  }, 200); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && (sheetStack.length || $('.modal-bg') || document.body.classList.contains('drawer-open') || ($('#overflowMenu') && !$('#overflowMenu').hidden))) window.__onBack(); });
  const qt = (location.search.match(/[?&]tab=(\w+)/) || [])[1];
  if (qt && /^(dashboard|holdings|stocks|fundamentals|screener|stockanalysis|mfs|fds|sgbs|bonds|reports|signals|news|import|settings|family|analysis|profiles|docs|apikeys|downloads|themes|candle|candles|reminders)$/.test(qt)) tab = qt;
  else { let lt = ''; try { lt = sessionStorage.getItem('b2_tab') || ''; } catch (e) { } if (lt && /^(dashboard|holdings|stocks|fundamentals|screener|stockanalysis|mfs|fds|sgbs|bonds|reports|signals|news|import|settings|family|analysis|profiles|docs|apikeys|downloads|themes|candles|reminders)$/.test(lt)) tab = lt; } // 2.19.7: stay on the same screen after a reload
  scrollRestoreFromStorage(); // 6.25: a reload comes back to the screen and to the place on it
  // 7.83: the content area must never sit empty. The first paint is local storage only - no network, no session, no
  // token - and if that paint leaves #main empty (a screen that threw, a tab that has nothing to draw yet) the app
  // paints again and then says what it is doing instead of showing a blank page under the header.
  try { setTab(tab); } catch (e) { try { setTab('dashboard'); } catch (e2) { } }
  setTimeout(function () {
    try {
      var m = document.getElementById('main');
      if (!m) return;
      if (!m.children.length) { try { render(true); } catch (e) { } }
      if (!m.children.length) {
        m.innerHTML = '<div class="card soft"><b>Still loading</b><div class="hint">The screen is on its way. Tap here to reload the app.</div></div>';
        m.firstChild.onclick = function () { location.reload(); };
      }
    } catch (e) { }
  }, 1200);
  const stale = !CACHE.lastRefresh || (C.isPollWindow() ? Date.now() - CACHE.lastRefresh > 60000 : CACHE.lastRefresh < C.lastPollEnd());exposeBridge();if (stale) refreshAll();/* 3.13: prices start right after the first render */ renderDrawerScope();renderInstallTop();
  acctBoot(); // 2.9.0: account sign-in screen when this device has an account
  hideSplash(false, showAppLock); // show the app PIN / fingerprint prompt only after the opening screen
  window.__mpReady = true; // 7.39: the boot watchdog in js/boot-cover.js stands down once the first screen is up
  // 6.19: the Upstox token door (face / fingerprint, or the passcode) once per app open, and only when a token is stored
  if (window.Upstox) setTimeout(() => { Upstox.boot(); }, 1400);
  document.addEventListener('click', e => { const b = e.target && e.target.closest && e.target.closest('[data-act="unlockkeys"]'); if (b) { e.preventDefault(); unlockKeys(() => { refreshAll({ force: true }); }); } });
  // 6.20: the footer's Upstox lines
  document.addEventListener('click', e => { const b = e.target && e.target.closest && e.target.closest('[data-act="unlockupstox"]'); if (b && window.Upstox) { e.preventDefault(); Upstox.promptUnlock(() => { render(true); }); } });
  // 6.22: retry has to show that it did something: clear the line, say it is trying, then say the outcome
  document.addEventListener('click', e => { const b = e.target && e.target.closest && e.target.closest('[data-act="upstoxretry"]'); if (b) { e.preventDefault(); if (window.retryUpstox) retryUpstox(); else refreshAll({ force: true }); } });
  document.addEventListener('click', e => { const b = e.target && e.target.closest && e.target.closest('[data-act="refreshnow"]'); if (b) { e.preventDefault(); refreshAll({ force: true }); } });
  if (/[?&]code=/.test(location.search)) setTimeout(finishDropboxAuth, appLocked ? 0 : 300);
  setupBack();
  setTimeout(notifyDueFds, 2500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { notifyDueFds(); if (window.checkPriceAlerts) checkPriceAlerts(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) processMfSips(false); });
  setTimeout(() => { processMfSips(false); }, 3500);
  const du = $('#drawerUpdate');if (du) du.onclick = () => { if (drawerIsOverlay()) closeDrawer(); if (updateInfo) openUpdateSheet(); else checkForUpdate(true); };
  renderUpdateBadge();
  const lastChk = +(localStorage.getItem('fp_upd_check') || 0);
  setTimeout(() => { checkForUpdate(false); }, 4000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - (+(localStorage.getItem('fp_upd_check') || 0)) > 6 * 3600000) checkForUpdate(false); });
  // 3.13: the stale check, the market bridge and the first price refresh run right after setTab() above


  setTimeout(() => { need('market').then(() => { window.Market.init(window.DP); }, () => { }); }, 1200);
  setTimeout(() => { resolveStockNames().catch(() => { }); }, 3000);
  // 6.71: the scanner engine warms itself while the phone is idle, never in front of the first screen
  setTimeout(function () { if ('requestIdleCallback' in window) requestIdleCallback(warmOcrEngine, { timeout: 10000 }); else warmOcrEngine(); }, 6000);
  // 6.33: the full NSE / BSE share list loads after the first screen is up (never in front of it), and refreshes
  // itself once a week from Upstox's instrument master. A failed refresh keeps the copy that already works.
  setTimeout(() => {
    if (!window.StockList) return;
    StockList.load().then(() => StockList.maybeWeekly()).then(r => {
      if (r && r.ok) console.log('share list refreshed:', r.count);
    }).catch(() => { });
  }, 2500);
  setInterval(() => {
    updateHeader();
    if (Date.now() - sipLastCheckAt >= 3600000) processMfSips(false);
    if (S.settings.autoRefresh && C.isPollWindow() && !document.hidden) refreshAll();
  }, 15000); // 6.26: 15 s tick, so Fast (30 s) and Fastest (15 s) can actually be honoured; refreshAll only fetches quotes older than the chosen Refresh speed
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && CACHE.lastRefresh && Date.now() - CACHE.lastRefresh > 60000 && (C.isPollWindow() || CACHE.lastRefresh < C.lastPollEnd())) refreshAll();
  });
}
window.__app = { secure: () => { return window.Secure; }, live: () => { return LIVE; }, setCls: c => { setClsFilter(c); }, sectorOf: (ys, sym) => { return sectorOf(ys, sym); }, appLocked: () => { return appLocked; }, unlockKeys: cb => { unlockKeys(cb); }, state: () => { return S; }, openForm: (t, h) => { openForm(t, h); }, refreshAll: refreshAll, httpGet: httpGet, exchangeQuote: exchangeQuote, EX: EX, setScope: setScope, setTab: t => { setTab(t); }, openProfile: id => { openProfile(id); }, openSyncPreview: openSyncPreview, openPreview: r => { openPreview(r); }, openStockSheet: (id, o) => { openStockSheet(id, o); }, setHoldView: v => { S.settings.holdView = v; render(); }, cache: () => { return CACHE; } };
Object.assign(window.__app, { openAccountsCheck: pid => { openAccountsCheck(pid); }, openManageProfiles: () => { openManageProfiles(); }, addProfile: () => { addProfileForm(); }, audit: () => { return accountsAudit(true); }, undoLast: q => { undoLast(q); }, snaps: () => { return snapList().map(r => { return r.label; }); }, editSubFolder: id => { editSubFolder(id); }, deleteProfile: id => { deleteProfileFlow(id); }, deleteFolder: id => { deleteFolderFlow(id); }, moveHoldings: id => { moveHoldingsFlow(id); }, folderLabel: id => { return folderLabel(member(id)); } });
Object.assign(window.__app, { makePdf: (ids, mode) => { return need('downloads').then(() => { const env0 = { S: S, quotes: CACHE.quotes, navs: CACHE.navs, now: Date.now() }; const it = PdfDocs.catalog(env0, dlScopeVal()).filter(x => { return ids.indexOf(x.id) >= 0; }); makePdf(it, mode || 'one'); }); }, pdfBlob: (ids, scope) => { return need('downloads').then(ensurePdfLib).then(() => { return pdfEnv(true); }).then(env => { const c = PdfDocs.catalog(env, scope || { type: 'family' }).filter(x => { return ids.indexOf(x.id) >= 0; }); const col = pdfColors(); return PdfDocs.toBlob(c.map(x => { return x.build(); }), { accent: col.accent, accent2: col.accent2, appVersion: APP_VERSION, appName: APP_NAME, appSub: APP_FAMILY }); }); }, setDlScope: s => { dlScope = s; }, ensureMfCodes: ensureMfCodes, chooseMfScheme: chooseMfScheme });
Object.assign(window.__app, { openNotTrading: () => { openNotTrading(); }, openRenewedFd: id => { openRenewedFd(id); }, goDest: id => { goDest(id); }, pinToPanel: id => { pinToPanel(id); }, navDests: () => { return navDests(); } });
Object.assign(window.__app, { openOrganise: () => { openOrganise(); }, scopeActions: v => { scopeActions(v); }, undoOrganise: () => { undoLast(); }, openAppearance: () => { openAppearance(); }, suggestions: () => { return organiseSuggestions(); }, drawerEdit: on => { drawerEdit = !!on; renderDrawerScope(); } });
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
