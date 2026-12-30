/* MarketPulse Pro · on-demand loading (3.13).
 * Home needs only the scripts listed in index.html. Everything else is a "group" below: its files load once, in order,
 * after the groups it depends on (lib/ files and js/ modules first, then the js/app/ screen file). Callers either
 *  - await need('group') before using it (screens: render() shows "Loading…" until it arrives; xlsx / pdf.js / market), or
 *  - call one of the stub functions at the bottom: the stub loads the group, then calls the real function, which has
 *    replaced the stub by then (a later classic script's function declaration overrides the global).
 * Every file here is cached by sw.js, so this also works offline. */
'use strict';
var LAZY = {
  xlsx: { files: ["lib/xlsx.full.min.js"] },
  pdfjs: { files: ["lib/pdf.min.js"] },
  market: { files: ["js/commodities.js", "js/market.js"] },
  gsearch: { files: ["js/gsearch.js"] },
  fdparse: { files: ["js/fdparse.js"] },
  news: { files: ["js/app/market/news.js"] },
  reports: { deps: ["news"], files: ["js/signals.js", "js/app/research/reports.js"] },
  mfstars: { files: ["js/mfrating.js", "js/app/portfolio/mfstars.js"] },
  signals: { deps: ["mfstars"], files: ["js/barstore.js", "js/signals.js", "js/app/research/signals.js"] },
  scans: { deps: ["signals"], files: ["js/scans.js", "js/app/research/scans.js"] },
  detail: { deps: ["mfstars"], files: ["js/barstore.js", "js/signals.js", "js/app/portfolio/detail.js"] },
  fds: { files: ["js/app/portfolio/fds.js"] },
  fdscan: { deps: ["fds", "fdparse"], files: ["js/fdocr.js", "js/app/portfolio/fdscan.js"] },
  forms: { deps: ["fds", "fdscan"], files: ["js/app/portfolio/forms.js"] },
  debt: { files: ["js/app/portfolio/debt.js"] },
  stocks: { files: ["js/app/portfolio/stocks.js"] },
  import: { deps: ["fdscan"], files: ["js/app/system/import.js"] },
  themes: { files: ["js/app/core/themes.js"] },
  settings: { deps: ["themes", "fdparse"], files: ["js/app/system/settings.js", "js/app/system/push.js"] },
  organise: { files: ["js/app/portfolio/organise.js"] },
  family: { files: ["js/app/portfolio/family.js"] },
  profiles: { files: ["js/app/portfolio/profiles.js"] },
  analysis: { files: ["js/app/research/cfo-ratio-7-115.js", "js/app/research/analysis.js"] },
  fundamentals: { files: ["js/barstore.js", "js/signals.js", "js/stockanalysis.js", "js/app/research/fundamentals.js"] },
  candle: { files: ["js/signals.js", "js/candlescan.js", "js/app/research/candle.js"] },
  acctui: { files: ["js/app/system/acctui.js"] },
  downloads: { files: ["js/health.js", "js/pdfdocs.js", "js/app/portfolio/downloads.js"] },
  plus: { files: ["js/health.js", "js/app/core/plus.js"] },
  v5: { deps: ["plus"], files: ["js/v5.js", "js/app/core/v5.js"] },
  edgehub: { files: ["js/app/research/edgehub.js"] }
};
var lazyP = {};
// load a group (and its deps) once; resolves when every file has run
function need(g) {
  if (lazyP[g]) return lazyP[g];
  const d = LAZY[g]; if (!d) return Promise.reject(new Error(`Unknown feature ${g}`));
  const p = Promise.all((d.deps || []).map(need)).then(() => {
    return d.files.reduce((q, f) => { return q.then(() => { return loadScript(f); }); }, Promise.resolve());
  });
  lazyP[g] = p.then(() => { d.ready = true; }, e => { delete lazyP[g]; throw e; });
  return lazyP[g];
}
function needReady(g) { const d = LAZY[g]; return !!(d && d.ready); }
function markStubs(fns) { fns.forEach(f => { f.lazyStub = true; }); }
function lazyCall(g, n, self, args) {
  const p = need(g).then(() => {
    const f = window[n];
    if (typeof f !== 'function' || f.lazyStub) throw new Error(n + ' is missing from its file');
    return f.apply(self, args);
  });
  p.catch(e => {
    if (!needReady(g)) { try { toast(`Could not load this part of the app (${(e && e.message || e)}). Check your connection and try again.`); } catch (x) { } }
    else console.error(e);
  });
  return p;
}
// screens (tab ids) whose code is not part of the start-up scripts
var TAB_GROUP = { stocks: 'stocks', mfs: 'stocks', fds: 'fds', sgbs: 'debt', bonds: 'debt', fundamentals: 'fundamentals', reports: 'reports', signals: 'signals', scans: 'scans', candle: 'candle', breadth: 'scans', screener: 'market', news: 'news', import: 'import', family: 'family', analysis: 'analysis', profiles: 'profiles', docs: 'profiles', apikeys: 'settings', themes: 'themes', downloads: 'downloads', settings: 'settings' };
var TAB_EAGER = { dashboard: 1, holdings: 1, market: 1, reminders: 1 };
function lazyGroupOf(t) { return TAB_EAGER[t] ? '' : (TAB_GROUP[t] || 'settings'); } // render() shows Settings for any other id
function lazyScreen(main, g) {
  const t = tab;
  main.innerHTML = '<div class="card lazy-load"><div class="muted">Loading…</div></div>';
  need(g).then(() => { if (tab === t) render(true); }, e => {
    if (tab === t) main.innerHTML = `<div class="card"><div class="loss">This screen could not load: ${esc(e && e.message || e)}</div><p class="hint">Check your connection, then pull down or tap ⟳ to try again.</p></div>`;
  });
}

// Stubs: the real functions replace these when their file loads (a later script's function declaration wins).
// acctui
function forgotPassword() { return lazyCall('acctui', 'forgotPassword', this, arguments); }
function forgotUserId() { return lazyCall('acctui', 'forgotUserId', this, arguments); }
function openAccount() { return lazyCall('acctui', 'openAccount', this, arguments); }
// analysis
function renderAnalysis() { return lazyCall('analysis', 'renderAnalysis', this, arguments); }
function setSectorFlow() { return lazyCall('analysis', 'setSectorFlow', this, arguments); }
function setSectorFor() { return lazyCall('analysis', 'setSectorFor', this, arguments); }
// plus
function homePlus() { return lazyCall('plus', 'homePlus', this, arguments); }
function openHealth() { return lazyCall('plus', 'openHealth', this, arguments); }
function openDivCal() { return lazyCall('plus', 'openDivCal', this, arguments); }
// 5.01
function homeV5() { return lazyCall('v5', 'homeV5', this, arguments); }
function openShWatch() { return lazyCall('v5', 'openShWatch', this, arguments); }
function openGoals() { return lazyCall('v5', 'openGoals', this, arguments); }
function openWlNotes() { return lazyCall('v5', 'openWlNotes', this, arguments); }
function openEarnings() { return lazyCall('v5', 'openEarnings', this, arguments); }
function openTaxHelper() { return lazyCall('v5', 'openTaxHelper', this, arguments); }
function openBgPicker() { return lazyCall('v5', 'openBgPicker', this, arguments); }
// edgehub
function openEdgeHub() { return lazyCall('edgehub', 'openEdgeHub', this, arguments); }
// cover
// debt
function openDebtForm() { return lazyCall('debt', 'openDebtForm', this, arguments); }
function renderDebt() { return lazyCall('debt', 'renderDebt', this, arguments); }
// detail
function deleteHolding() { return lazyCall('detail', 'deleteHolding', this, arguments); }
function openStockSheet() { return lazyCall('detail', 'openStockSheet', this, arguments); }
function openMfDetail() { return lazyCall('detail', 'openMfDetail', this, arguments); }
function openStockDetail() { return lazyCall('detail', 'openStockDetail', this, arguments); }
function openCover() { return lazyCall('detail', 'openCover', this, arguments); }   // 6.75: the short card on Home can cover a short before the detail screen is loaded
// downloads
function dlScopeVal() { return lazyCall('downloads', 'dlScopeVal', this, arguments); }
function ensurePdfLib() { return lazyCall('downloads', 'ensurePdfLib', this, arguments); }
function makePdf() { return lazyCall('downloads', 'makePdf', this, arguments); }
function pdfColors() { return lazyCall('downloads', 'pdfColors', this, arguments); }
function pdfEnv() { return lazyCall('downloads', 'pdfEnv', this, arguments); }
function renderDownloads() { return lazyCall('downloads', 'renderDownloads', this, arguments); }
// family
function openPerson() { return lazyCall('family', 'openPerson', this, arguments); }
function personForm() { return lazyCall('family', 'personForm', this, arguments); }
function renderFamily() { return lazyCall('family', 'renderFamily', this, arguments); }
// fds
function attachRenewalCopy() { return lazyCall('fds', 'attachRenewalCopy', this, arguments); }
function fdChainHtml() { return lazyCall('fds', 'fdChainHtml', this, arguments); }
function fdCompLabel() { return lazyCall('fds', 'fdCompLabel', this, arguments); }
function fdInstrLabel() { return lazyCall('fds', 'fdInstrLabel', this, arguments); }
function linkRenewalDocs() { return lazyCall('fds', 'linkRenewalDocs', this, arguments); }
function openFdEarly() { return lazyCall('fds', 'openFdEarly', this, arguments); }
function openRenewedFd() { return lazyCall('fds', 'openRenewedFd', this, arguments); }
function renderFds() { return lazyCall('fds', 'renderFds', this, arguments); }
function setFdStatus() { return lazyCall('fds', 'setFdStatus', this, arguments); }
function viewRenewalCopy() { return lazyCall('fds', 'viewRenewalCopy', this, arguments); }
// fdscan
function addPersonAlias() { return lazyCall('fdscan', 'addPersonAlias', this, arguments); }
function bindFdHolder() { return lazyCall('fdscan', 'bindFdHolder', this, arguments); }
function bindFdScan() { return lazyCall('fdscan', 'bindFdScan', this, arguments); }
function ensureFdFolder() { return lazyCall('fdscan', 'ensureFdFolder', this, arguments); }
function fdHolderHtml() { return lazyCall('fdscan', 'fdHolderHtml', this, arguments); }
function fdScanHtml() { return lazyCall('fdscan', 'fdScanHtml', this, arguments); }
function fileToText() { return lazyCall('fdscan', 'fileToText', this, arguments); }
function saveFdDocs() { return lazyCall('fdscan', 'saveFdDocs', this, arguments); }
// forms
function chooseAddType() { return lazyCall('forms', 'chooseAddType', this, arguments); }
function memberForm() { return lazyCall('forms', 'memberForm', this, arguments); }
function openForm() { return lazyCall('forms', 'openForm', this, arguments); }
// fundamentals
function renderFundamentalAnalysis() { return lazyCall('fundamentals', 'renderFundamentalAnalysis', this, arguments); }
// import
function openPreview() { return lazyCall('import', 'openPreview', this, arguments); }
function openSyncPreview() { return lazyCall('import', 'openSyncPreview', this, arguments); }
function renderImport() { return lazyCall('import', 'renderImport', this, arguments); }
// mfstars
function bindMfSuggest() { return lazyCall('mfstars', 'bindMfSuggest', this, arguments); }
function ensureMfStars() { return lazyCall('mfstars', 'ensureMfStars', this, arguments); }
function mfName() { return lazyCall('mfstars', 'mfName', this, arguments); }
function mfRatingCard() { return lazyCall('mfstars', 'mfRatingCard', this, arguments); }
function mfSuggestHtml() { return lazyCall('mfstars', 'mfSuggestHtml', this, arguments); }
// news
function bindLinks() { return lazyCall('news', 'bindLinks', this, arguments); }
function fetchNews() { return lazyCall('news', 'fetchNews', this, arguments); }
function loadNewsInto() { return lazyCall('news', 'loadNewsInto', this, arguments); }
function newsHtml() { return lazyCall('news', 'newsHtml', this, arguments); }
function renderNews() { return lazyCall('news', 'renderNews', this, arguments); }
// organise
function addProfileForm() { return lazyCall('organise', 'addProfileForm', this, arguments); }
function addSubFolderQuick() { return lazyCall('organise', 'addSubFolderQuick', this, arguments); }
function applyScopeValue() { return lazyCall('organise', 'applyScopeValue', this, arguments); }
function chooseMember() { return lazyCall('organise', 'chooseMember', this, arguments); }
function deleteFolderFlow() { return lazyCall('organise', 'deleteFolderFlow', this, arguments); }
function deleteProfileFlow() { return lazyCall('organise', 'deleteProfileFlow', this, arguments); }
function editSubFolder() { return lazyCall('organise', 'editSubFolder', this, arguments); }
function moveHoldingsFlow() { return lazyCall('organise', 'moveHoldingsFlow', this, arguments); }
function movePerson() { return lazyCall('organise', 'movePerson', this, arguments); }
function openAccountsCheck() { return lazyCall('organise', 'openAccountsCheck', this, arguments); }
function openManageProfiles() { return lazyCall('organise', 'openManageProfiles', this, arguments); }
function openOrganise() { return lazyCall('organise', 'openOrganise', this, arguments); }
function refreshAfterOrg() { return lazyCall('organise', 'refreshAfterOrg', this, arguments); }
function renamePerson() { return lazyCall('organise', 'renamePerson', this, arguments); }
function scopeActions() { return lazyCall('organise', 'scopeActions', this, arguments); }
function undoLegacy() { return lazyCall('organise', 'undoLegacy', this, arguments); }
// profiles
function openProfile() { return lazyCall('profiles', 'openProfile', this, arguments); }
function renderDocs() { return lazyCall('profiles', 'renderDocs', this, arguments); }
function renderProfiles() { return lazyCall('profiles', 'renderProfiles', this, arguments); }
function viewDoc() { return lazyCall('profiles', 'viewDoc', this, arguments); }
// reports
function openBreadth() { return lazyCall('reports', 'openBreadth', this, arguments); }
function openDividends() { return lazyCall('reports', 'openDividends', this, arguments); }
function openNotTrading() { return lazyCall('reports', 'openNotTrading', this, arguments); }
function openPortfolioReport() { return lazyCall('reports', 'openPortfolioReport', this, arguments); }
function renderReports() { return lazyCall('reports', 'renderReports', this, arguments); }
// settings
function finishDropboxAuth() { return lazyCall('settings', 'finishDropboxAuth', this, arguments); }
function openAppearance() { return lazyCall('settings', 'openAppearance', this, arguments); }
function openBackup() { return lazyCall('settings', 'openBackup', this, arguments); }
function renderApiKeys() { return lazyCall('settings', 'renderApiKeys', this, arguments); }
function renderSettings() { return lazyCall('settings', 'renderSettings', this, arguments); }
// signals
function ensureSignals() { return lazyCall('signals', 'ensureSignals', this, arguments); }
function renderSignals() { return lazyCall('signals', 'renderSignals', this, arguments); }
function runStockSuggest() { return lazyCall('signals', 'runStockSuggest', this, arguments); }
// stocks
function renderMfs() { return lazyCall('stocks', 'renderMfs', this, arguments); }
function renderStocks() { return lazyCall('stocks', 'renderStocks', this, arguments); }
// themes
function renderThemesTab() { return lazyCall('themes', 'renderThemesTab', this, arguments); }
function themeSummary() { return lazyCall('themes', 'themeSummary', this, arguments); }
function tpMark() { return lazyCall('themes', 'tpMark', this, arguments); }
markStubs([
  'forgotPassword', 'forgotUserId', 'openAccount', 'renderAnalysis', 'setSectorFlow', 'setSectorFor',
  'openDebtForm', 'renderDebt', 'deleteHolding', 'openStockSheet', 'openMfDetail', 'openStockDetail',
  'dlScopeVal', 'ensurePdfLib', 'makePdf', 'pdfColors', 'pdfEnv', 'renderDownloads',
  'openPerson', 'personForm', 'renderFamily', 'attachRenewalCopy', 'fdChainHtml', 'fdCompLabel',
  'fdInstrLabel', 'linkRenewalDocs', 'openFdEarly', 'openRenewedFd', 'renderFds', 'setFdStatus',
  'viewRenewalCopy', 'addPersonAlias', 'bindFdHolder', 'bindFdScan', 'ensureFdFolder', 'fdHolderHtml',
  'fdScanHtml', 'fileToText', 'saveFdDocs', 'chooseAddType', 'memberForm', 'openForm',
  'renderFundamentalAnalysis', 'openPreview', 'openSyncPreview', 'renderImport', 'bindMfSuggest', 'ensureMfStars',
  'mfName', 'mfRatingCard', 'mfSuggestHtml', 'bindLinks', 'fetchNews', 'loadNewsInto',
  'newsHtml', 'renderNews', 'addProfileForm', 'addSubFolderQuick', 'applyScopeValue', 'chooseMember',
  'deleteFolderFlow', 'deleteProfileFlow', 'editSubFolder', 'moveHoldingsFlow', 'movePerson', 'openAccountsCheck',
  'openManageProfiles', 'openOrganise', 'refreshAfterOrg', 'renamePerson', 'scopeActions', 'undoLegacy',
  'openProfile', 'renderDocs', 'renderProfiles', 'viewDoc', 'openBreadth', 'openDividends',
  'openNotTrading', 'openPortfolioReport', 'renderReports', 'finishDropboxAuth', 'openAppearance', 'openBackup',
  'homePlus', 'homeV5', 'openShWatch', 'openGoals', 'openWlNotes', 'openEarnings',
  'openTaxHelper', 'openBgPicker', 'openHealth', 'openDivCal', 'renderApiKeys', 'renderSettings',
  'ensureSignals', 'renderSignals', 'runStockSuggest', 'renderMfs', 'renderStocks', 'renderThemesTab',
  'themeSummary', 'tpMark', 'openEdgeHub'
].map(function (n) {
  // 7.155: look each name up instead of naming it directly. A screen that is removed later then leaves a warning
  // naming it, instead of a ReferenceError that stops this file half-way and leaves every screen after it unmarked.
  var f = window[n];
  if (typeof f !== 'function') { try { console.warn('lazy.js: "' + n + '" is listed as a lazy stub but no longer exists'); } catch (e) { } return null; }
  return f;
}).filter(Boolean));

// 4.29: once the app is idle and the connection is not a metered / slow one, fetch the screens people open most.
// They are cached by sw.js, so the next tap opens them without a network wait.
((() => {
  const conn = navigator.connection || {};
  if (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '')) return;
  const idle = window.requestIdleCallback || (f => { return setTimeout(f, 3000); });
  window.addEventListener('load', () => {
    setTimeout(() => { idle(() => { ['settings', 'reports', 'detail'].reduce((p, g) => { return p.then(() => { return need(g).catch(() => { }); }); }, Promise.resolve()); }); }, 4000);
  });
}))();
