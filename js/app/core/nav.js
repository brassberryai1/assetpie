/* MarketPulse Pro · navigation: drawer, scope menu, "+" button, overflow menu, side panel, global search
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// ---------------- reports tab ----------------
var rpSec = 'summary';
var RP_SECTIONS = [['summary', 'Portfolios'], ['realised', 'Realised P&L'], ['heatmaps', 'Heatmaps'], ['movers', 'Gainers / losers'], ['fiidii', '🏛️ FII / DII'], ['volume', 'Volume'], ['dayrange', 'Day high / low'], ['w52', '52-week'], ['ath', 'Highest / lowest close'], ['nonperf', 'Non-performers'], ['biggest', 'Biggest holdings'], ['events', 'Events & dividends'], ['share', 'Shareholding'], ['mfbroker', '🧺 MF by broker'], ['newlist', '🆕 New listings'], ['nottrading', '💤 Not trading'], ['insights', 'Insights']];
// 2.11.0: every report (Reports + Analysis) as a destination for the side menu, the side panel and search
var RP_META = { summary: ['📋', 'Portfolio summary', 'Portfolios', 'portfolio summary folders'], heatmaps: ['🟩', 'Heatmaps', 'Heatmap', 'heatmap treemap indices'],
  movers: ['🚀', 'Top movers · gainers / losers', 'Movers', 'moving shares gainers losers top movers today'], fiidii: ['🏛️', 'FII / DII activity', 'FII / DII', 'fii dii fpi institutional net buy sell activity cash futures options open interest'], strategy: ['⚡', 'One-day bullish / bearish strategies', 'Strategies', 'cannon sword dagger momentum continuation reversal bullish bearish one day strategy setup'], patterns: ['📐', 'Chart patterns', 'Patterns', 'chart pattern triangle head shoulders flag wedge channel double top bottom rounding technical'], volume: ['📊', 'Volume · shockers, high, low', 'Volume', 'volume shockers high volume average turnover'],
  dayrange: ['↕️', 'Day high / low', 'Day range', 'intraday range'], w52: ['📈', '52-week high / low', '52-week', '52 week high low 52w near'], ath: ['🏔️', 'Highest / lowest close', 'ATH / ATL', 'all time high low ath atl'],
  nonperf: ['📉', 'Non-performers', 'Losers', 'non performing below cost loss'], biggest: ['🥇', 'Biggest holdings', 'Biggest', 'largest concentration weight'], events: ['📅', 'Events & dividends', 'Events', 'results board meeting dividend bonus split'],
  share: ['🧾', 'Shareholding', 'Holding %', 'promoter fii dii shareholding pattern'], realised: ['💰', 'Realised P&L', 'Realised P&L', 'realised realized profit loss sold holdings'], mfbroker: ['🧺', 'Mutual funds by broker', 'MF broker', 'mutual fund broker platform distributor angel zerodha coin ifa planet cams kfintech'],
  newlist: ['🆕', 'New listings', 'New listings', 'ipo listing'], nottrading: ['💤', 'Not trading', 'Not trading', 'suspended delisted unlisted no price'], insights: ['💡', 'Insights', 'Insights', 'flags alerts'] };
var AN_META = { sector: ['🏭', 'Sector-wise', 'Sectors'], industry: ['🔧', 'Industry', 'Industry'], mcap: ['📏', 'Market cap split', 'Mkt cap'], conc: ['🎯', 'Concentration', 'Concentr.'], mix: ['🧩', 'Asset mix', 'Asset mix'], fd: ['🏦', 'FD ladder', 'FD ladder'], income: ['💰', 'Income', 'Income'], tax: ['🧾', 'Tax view', 'Tax view'] };
// 2.20.0: chart patterns and one-day strategies moved out of Reports to their own Signals page (ids stay rp:* so
// side-panel pins and saved links keep working; goDest sends them to Signals)
var SIG_SECTIONS = [['patterns', '📐 Chart patterns'], ['strategy', '⚡ One-day strategies']];
var sigSec = 'patterns';
function isSigSec(k) { return k === 'patterns' || k === 'strategy'; }
function reportDests() {
  let out = SIG_SECTIONS.map(sc => { const m = RP_META[sc[0]]; return { id: `rp:${sc[0]}`, icon: m[0], label: m[1], short: m[2], kind: 'report', group: 'Signals', keys: `signals technical ${(m[3] || '')}` }; });
  out = out.concat(RP_SECTIONS.map(sc => { const m = RP_META[sc[0]] || ['📊', sc[1], sc[1], '']; return { id: `rp:${sc[0]}`, icon: m[0], label: m[1], short: m[2], kind: 'report', group: 'Reports', keys: `report ${(m[3] || '')}` }; }));
  return out.concat(AN_SECTIONS.map(sc => { const m = AN_META[sc[0]] || ['🧭', sc[1].replace(/^\S+\s/, ''), sc[1], '']; return { id: `an:${sc[0]}`, icon: m[0], label: m[1], short: m[2], kind: 'report', group: 'Analysis', keys: 'analysis report' }; }));
}

// ---------------- drawer (hamburger menu) + scope ----------------
var drawerGridMode = false;
function setDrawerMenuMode(grid) {
  drawerGridMode = !!grid;
  const nav = $('#tabbar');
  const button = $('#drawerMenuMode');
  if (nav) nav.classList.toggle('grid-mode', drawerGridMode);
  if (button) {
    button.setAttribute('aria-pressed', String(drawerGridMode));
    button.setAttribute('aria-label', drawerGridMode ? 'Switch to list menu' : 'Switch to grid menu');
    button.title = drawerGridMode ? 'Switch to list menu' : 'Switch to grid menu';
  }
}
function openDrawer() { closeOverflowMenu(false); fabOpen(false); closeNavFabMenu(); spClose(); setDrawerMenuMode(drawerGridMode); document.body.classList.add('drawer-open'); $('#menuBtn').setAttribute('aria-expanded', 'true'); renderDrawerScope(); bindMenuFind(); }
function closeDrawer() { document.body.classList.remove('drawer-open'); $('#menuBtn').setAttribute('aria-expanded', 'false'); }
// 2.13.0: on a laptop / desktop (wide window) the menu is always a permanent left sidebar, expanded or an icon rail
function drawerIsOverlay() { return !isWide(); }
function toggleSideRail(rail) {
  rail = rail === undefined ? !document.documentElement.classList.contains('side-rail') : !!rail;
  S.settings.sidebar = rail ? 'rail' : 'full'; saveUi(); applyAppearance(); writeUiHint(); syncSideToggle();
  if (tab === 'themes') tpMark($('#main'), 'sidebar', S.settings.sidebar);
}
function syncSideToggle() {
  const b = $('#sideToggle'); if (!b) return;
  const rail = document.documentElement.classList.contains('side-rail');
  b.setAttribute('aria-expanded', String(!rail)); b.setAttribute('aria-label', rail ? 'Expand sidebar' : 'Collapse sidebar'); b.title = rail ? 'Expand sidebar' : 'Collapse sidebar';
}
// account / family card at the bottom of the sidebar (no e-mail shown, only the User ID)
function renderSideUser() {
  const box = $('#sideUser');if (!box) return;
  const name = ACC && ACC.userId ? ACC.userId : APP_FAMILY;
  const sub = ACC ? (DEK ? 'Google Drive sync on' : 'Signed out') : 'Data only on this device';
  box.innerHTML = `<button type="button" class="su-main" data-su="account" title="${esc(name + ' · ' + sub)}"><span class="su-av">${esc(initials(name))}<i class="${(ACC && DEK ? 'on' : '')}"></i></span><span class="su-t"><b>${esc(name)}</b><small>${esc(sub)}</small></span></button><button type="button" class="su-more" data-su="settings" aria-label="Settings" title="Settings">⋮</button>`;
  box.onclick = e => { const b = e.target.closest('[data-su]'); if (!b) return; if (b.getAttribute('data-su') === 'account') openAccount(); else setTab('settings'); };
  const sn = $('#sideScopeName');if (sn) sn.textContent = scopeName();
}
// 7.200: 6 clear, logical menu groups (matching index.html markup order so Simple and Full modes agree).
// Every tab id stays unchanged so bookmarks, ?tab=... links and saved data remain intact.
var MENU_SIMPLE = [['dashboard', 'Home'], ['holdings', 'My Portfolio'], ['family', 'Family & Records'], ['market', 'Market & News'], ['reports', 'Research & Tools'], ['settings', 'System & Data']];
var MENU_SUBS = { holdings: [['stocks', 'Stocks'], ['mfs', 'Mutual funds'], ['fds', 'Fixed deposits'], ['sgbs', 'Gold bonds (SGB)'], ['bonds', 'Bonds']], family: [['profiles', 'Profiles'], ['docs', 'Documents'], ['downloads', 'Downloads']], market: [['breadth', 'Market breadth'], ['calls', 'Live calls'], ['news', 'News']], reports: [['analysis', 'Sector analysis'], ['fundamentals', 'Fundamentals & ratios'], ['screener', 'Screener'], ['scans', 'Scans'], ['candle', 'Candle'], ['signals', 'Signals & patterns']], settings: [['reminders', 'Alerts & reminders'], ['import', 'Add data (Import)'], ['datacheck', 'Data check'], ['apikeys', 'API keys & live data']] };
var MENU_SELF_TILE = { holdings: 'All holdings', family: 'Family & profiles', market: 'Live market', reports: 'Reports', settings: 'Settings' };
var MENU_DESC = {
  dashboard: 'Overview & net worth',
  holdings: 'Stocks · MFs · FDs · SGB · Bonds',
  family: 'Members · Profiles · Docs · Exports',
  market: 'Live · Breadth · Calls · News',
  reports: 'Reports · Ratios · Screener · Scans',
  settings: 'Alerts · Import · Audit · API'
};
// 7.204: short 1-2 line labels for the 4-column StockEdge-style icon grid in the Navigate / Menu sheet
var MENU_GRID_LBL = {
  dashboard: 'Home',
  holdings: 'All Holdings',
  stocks: 'Stocks',
  mfs: 'Mutual Funds',
  fds: 'Fixed Deposits',
  sgbs: 'Gold Bonds',
  bonds: 'Bonds',
  family: 'Family',
  profiles: 'Profiles',
  docs: 'Documents',
  downloads: 'Downloads',
  market: 'Live Market',
  breadth: 'Market Breadth',
  calls: 'Live Calls',
  news: 'News & Updates',
  reports: 'Reports',
  analysis: 'Sector Analysis',
  fundamentals: 'Fundamentals',
  screener: 'Screener',
  scans: 'Scans',
  candle: 'Candle Patterns',
  signals: 'Signals & Setups',
  settings: 'Settings',
  reminders: 'Alerts',
  import: 'Import Data',
  datacheck: 'Data Check',
  apikeys: 'API Keys'
};
// Shared gradients for glossy 3D isometric blue + amber/orange icons (works offline & across light/dark themes)
function ensureNav3dDefs() {
  if (typeof document === 'undefined' || !document.body) return;
  if (document.getElementById('mp3dDefs')) return;
  const wrap = document.createElement('div');
  wrap.innerHTML = '<svg id="mp3dDefs" width="0" height="0" aria-hidden="true" focusable="false" style="position:absolute;left:-9999px;top:-9999px;pointer-events:none"><defs>'
    + '<linearGradient id="mp3d-b1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#4FC3F7"/><stop offset="48%" stop-color="#1E88E5"/><stop offset="100%" stop-color="#1565C0"/></linearGradient>'
    + '<linearGradient id="mp3d-b2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1976D2"/><stop offset="100%" stop-color="#0D47A1"/></linearGradient>'
    + '<linearGradient id="mp3d-b3" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#B3E5FC"/><stop offset="55%" stop-color="#42A5F5"/><stop offset="100%" stop-color="#1E88E5"/></linearGradient>'
    + '<linearGradient id="mp3d-a1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FFE082"/><stop offset="45%" stop-color="#FFB300"/><stop offset="100%" stop-color="#EF6C00"/></linearGradient>'
    + '<linearGradient id="mp3d-a2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FFA726"/><stop offset="100%" stop-color="#E65100"/></linearGradient>'
    + '<linearGradient id="mp3d-w" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="100%" stop-color="#DCEEFF"/></linearGradient>'
    + '<linearGradient id="mp3d-g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#69F0AE"/><stop offset="100%" stop-color="#00897B"/></linearGradient>'
    + '<radialGradient id="mp3d-sh" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#0D47A1" stop-opacity=".26"/><stop offset="100%" stop-color="#0D47A1" stop-opacity="0"/></radialGradient>'
    + '</defs></svg>';
  if (wrap.firstChild) document.body.appendChild(wrap.firstChild);
}
var NAV_ICONS_3D = {
  // ---- Home ----
  dashboard: '<ellipse cx="24" cy="42" rx="16" ry="3.6" fill="url(#mp3d-sh)"/>'
    + '<rect x="7" y="9" width="15" height="16" rx="4" fill="url(#mp3d-b2)" transform="translate(1 1.5)" opacity=".55"/>'
    + '<rect x="6" y="8" width="15" height="16" rx="4" fill="url(#mp3d-b1)"/>'
    + '<rect x="8.5" y="10.5" width="6" height="2.4" rx="1.2" fill="#fff" opacity=".65"/>'
    + '<rect x="25" y="8" width="16" height="10" rx="3.5" fill="url(#mp3d-a1)"/>'
    + '<path d="M28 15l3.2-3 2.5 2 3.8-3.4" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'
    + '<rect x="6" y="27" width="15" height="11" rx="3.5" fill="url(#mp3d-b3)"/>'
    + '<rect x="9.5" y="31.5" width="8" height="2.6" rx="1.3" fill="#fff" opacity=".88"/>'
    + '<rect x="25" y="21" width="16" height="17" rx="4" fill="url(#mp3d-b1)"/>'
    + '<rect x="28.5" y="30" width="2.8" height="5" rx="1.2" fill="#fff" opacity=".9"/>'
    + '<rect x="32.6" y="26.5" width="2.8" height="8.5" rx="1.2" fill="url(#mp3d-a1)"/>'
    + '<rect x="36.6" y="24" width="2.8" height="11" rx="1.2" fill="#fff"/>',
  // ---- My Portfolio ----
  holdings: '<ellipse cx="24" cy="42" rx="16" ry="3.6" fill="url(#mp3d-sh)"/>'
    + '<rect x="9" y="10" width="32" height="22" rx="4.5" fill="url(#mp3d-b2)" transform="rotate(-7 25 21)"/>'
    + '<rect x="7" y="15" width="34" height="23" rx="4.5" fill="url(#mp3d-b1)"/>'
    + '<rect x="7" y="15" width="34" height="6" rx="3" fill="url(#mp3d-b3)" opacity=".7"/>'
    + '<rect x="28" y="23" width="14" height="8" rx="3" fill="url(#mp3d-a1)"/>'
    + '<circle cx="32.5" cy="27" r="2" fill="#fff"/>'
    + '<rect x="11" y="25" width="11" height="2.4" rx="1.2" fill="#fff" opacity=".82"/>'
    + '<rect x="11" y="30" width="7" height="2.2" rx="1.1" fill="#fff" opacity=".55"/>',
  stocks: '<ellipse cx="24" cy="42" rx="16" ry="3.5" fill="url(#mp3d-sh)"/>'
    + '<path d="M8 35l8-8 6 5 11-12 5 4.2V12H26l4.6 3.8-8.6 9.5-6-5L5.5 31.8a2.2 2.2 0 1 0 2.5 3.2z" fill="url(#mp3d-b2)" transform="translate(0 2.2)" opacity=".55"/>'
    + '<rect x="8" y="27" width="5.5" height="11" rx="2" fill="url(#mp3d-b3)"/>'
    + '<rect x="16.5" y="22" width="5.5" height="16" rx="2" fill="url(#mp3d-b1)"/>'
    + '<rect x="25" y="17" width="5.5" height="21" rx="2" fill="url(#mp3d-b1)"/>'
    + '<rect x="33.5" y="12" width="5.5" height="26" rx="2" fill="url(#mp3d-b2)"/>'
    + '<path d="M7.5 23.5l9-7 7 4.5 14-12.5" fill="none" stroke="url(#mp3d-a1)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'
    + '<circle cx="37.5" cy="8.5" r="3.4" fill="url(#mp3d-a1)" stroke="#fff" stroke-width="1.2"/>',
  mfs: '<ellipse cx="24" cy="42" rx="15.5" ry="3.6" fill="url(#mp3d-sh)"/>'
    + '<path d="M8 18c0-5 7.2-9 16-9s16 4 16 9v5c0 4.4-7.2 8-16 8S8 27.4 8 23v-5z" fill="url(#mp3d-b2)"/>'
    + '<ellipse cx="24" cy="18" rx="16" ry="7.8" fill="url(#mp3d-b3)"/>'
    + '<path d="M8 23v7c0 4.4 7.2 8 16 8s16-3.6 16-8v-7c0 4.4-7.2 8-16 8S8 27.4 8 23z" fill="url(#mp3d-b1)"/>'
    + '<ellipse cx="33" cy="17" rx="8.5" ry="4" fill="url(#mp3d-a2)" transform="translate(0 6)"/>'
    + '<path d="M24.5 17v6c0 2.2 3.8 4 8.5 4s8.5-1.8 8.5-4v-6" fill="url(#mp3d-a2)"/>'
    + '<ellipse cx="33" cy="17" rx="8.5" ry="4" fill="url(#mp3d-a1)"/>'
    + '<text x="33" y="18.7" text-anchor="middle" font-size="6.4" font-weight="800" fill="#fff">₹</text>'
    + '<rect x="13" y="15.5" width="9" height="2.4" rx="1.2" fill="#fff" opacity=".75"/>',
  fds: '<ellipse cx="24" cy="42" rx="15.5" ry="3.6" fill="url(#mp3d-sh)"/>'
    + '<rect x="8" y="12" width="32" height="26" rx="5.5" fill="url(#mp3d-b2)" transform="translate(0 2)" opacity=".6"/>'
    + '<rect x="8" y="10" width="32" height="26" rx="5.5" fill="url(#mp3d-b1)"/>'
    + '<rect x="8" y="10" width="32" height="8" rx="4.5" fill="url(#mp3d-b3)"/>'
    + '<rect x="15" y="7" width="4" height="7" rx="2" fill="url(#mp3d-a1)"/>'
    + '<rect x="29" y="7" width="4" height="7" rx="2" fill="url(#mp3d-a1)"/>'
    + '<circle cx="24" cy="26.5" r="7.2" fill="url(#mp3d-a1)" stroke="#fff" stroke-width="1.3"/>'
    + '<text x="24" y="29.4" text-anchor="middle" font-size="9" font-weight="900" fill="#fff">₹</text>',
  sgbs: '<ellipse cx="24" cy="42" rx="16.5" ry="3.6" fill="url(#mp3d-sh)"/>'
    + '<path d="M5 32l6-9h14l6 9z" fill="url(#mp3d-a2)"/>'
    + '<path d="M7.5 31l4.8-7h11.4l4.8 7z" fill="url(#mp3d-a1)"/>'
    + '<path d="M17 32l6-9h14l6 9z" fill="url(#mp3d-a2)"/>'
    + '<path d="M19.5 31l4.8-7h11.4l4.8 7z" fill="url(#mp3d-a1)"/>'
    + '<path d="M11 21l6-9h14l6 9z" fill="url(#mp3d-a2)"/>'
    + '<path d="M13.5 20l4.8-7h11.4l4.8 7z" fill="url(#mp3d-a1)"/>'
    + '<path d="M16 14.5h16l-1.5 2.2H17.5z" fill="#fff" opacity=".65"/>'
    + '<rect x="5" y="32" width="38" height="5.5" rx="2.75" fill="url(#mp3d-b1)"/>',
  bonds: '<ellipse cx="24" cy="42" rx="15" ry="3.5" fill="url(#mp3d-sh)"/>'
    + '<rect x="10" y="7" width="26" height="32" rx="4" fill="url(#mp3d-b2)" transform="rotate(4 23 23)"/>'
    + '<rect x="8" y="6" width="26" height="32" rx="4" fill="url(#mp3d-b1)"/>'
    + '<rect x="12.5" y="12" width="16" height="2.8" rx="1.4" fill="#fff" opacity=".9"/>'
    + '<rect x="12.5" y="18" width="13" height="2.4" rx="1.2" fill="#fff" opacity=".7"/>'
    + '<rect x="12.5" y="23.5" width="9" height="2.4" rx="1.2" fill="#fff" opacity=".55"/>'
    + '<path d="M29 31l-2.5 9 4-2.2 4 2.2-2.5-9z" fill="url(#mp3d-a2)"/>'
    + '<circle cx="30.5" cy="28" r="7" fill="url(#mp3d-a1)" stroke="#fff" stroke-width="1.3"/>'
    + '<path d="M28 28l1.8 1.9 3.6-3.8" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  // ---- Family & Records ----
  family: '<ellipse cx="24" cy="42" rx="16.5" ry="3.6" fill="url(#mp3d-sh)"/>'
    + '<circle cx="31" cy="17.5" r="6.2" fill="url(#mp3d-a1)"/>'
    + '<path d="M22.5 36.5c0-6 4.2-10 9.5-10s9.5 4 9.5 10c0 1.4-1.1 2.5-2.5 2.5H25c-1.4 0-2.5-1.1-2.5-2.5z" fill="url(#mp3d-a2)"/>'
    + '<circle cx="18" cy="15.5" r="7" fill="url(#mp3d-b3)"/>'
    + '<path d="M7.5 37c0-6.8 4.8-11.5 11-11.5S29.5 30.2 29.5 37c0 1.7-1.3 3-3 3h-16c-1.7 0-3-1.3-3-3z" fill="url(#mp3d-b1)"/>'
    + '<path d="M11 31.5c1.7-2.7 4.4-4 7.5-4s5.7 1.3 7.5 4" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".55"/>',
  profiles: '<ellipse cx="24" cy="42" rx="16" ry="3.5" fill="url(#mp3d-sh)"/>'
    + '<rect x="7" y="12" width="34" height="25" rx="5" fill="url(#mp3d-b2)" transform="translate(0 1.8)" opacity=".55"/>'
    + '<rect x="7" y="11" width="34" height="25" rx="5" fill="url(#mp3d-b1)"/>'
    + '<circle cx="17.5" cy="21" r="4.6" fill="url(#mp3d-a1)"/>'
    + '<path d="M11 32c.5-4 3.1-6.2 6.5-6.2s6 2.2 6.5 6.2" fill="url(#mp3d-a2)"/>'
    + '<rect x="27" y="18" width="10" height="2.6" rx="1.3" fill="#fff" opacity=".9"/>'
    + '<rect x="27" y="23.5" width="8.5" height="2.3" rx="1.15" fill="#fff" opacity=".7"/>'
    + '<rect x="27" y="28.5" width="6" height="2.3" rx="1.15" fill="url(#mp3d-a1)"/>',
  docs: '<ellipse cx="24" cy="42" rx="16" ry="3.5" fill="url(#mp3d-sh)"/>'
    + '<path d="M6 15a4 4 0 0 1 4-4h8l3.5 4H38a4 4 0 0 1 4 4v16a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V15z" fill="url(#mp3d-b2)"/>'
    + '<rect x="11" y="9" width="24" height="19" rx="2.5" fill="url(#mp3d-w)" transform="rotate(-4 23 18)"/>'
    + '<rect x="15" y="13" width="13" height="2.2" rx="1.1" fill="url(#mp3d-a1)"/>'
    + '<rect x="15" y="17.5" width="10" height="2" rx="1" fill="#90CAF9"/>'
    + '<path d="M5 21.5a3.5 3.5 0 0 1 3.5-3.5h31a3.5 3.5 0 0 1 3.4 4.3l-2.6 12.2A4 4 0 0 1 36.4 38H11.6a4 4 0 0 1-3.9-3.2L5 21.5z" fill="url(#mp3d-b1)"/>'
    + '<rect x="9" y="21.5" width="18" height="2.2" rx="1.1" fill="#fff" opacity=".45"/>',
  downloads: '<ellipse cx="24" cy="42" rx="16" ry="3.5" fill="url(#mp3d-sh)"/>'
    + '<rect x="7" y="27" width="34" height="11" rx="4" fill="url(#mp3d-b1)"/>'
    + '<rect x="10" y="29" width="28" height="3.2" rx="1.6" fill="url(#mp3d-b3)" opacity=".65"/>'
    + '<path d="M20.5 7h7v12.5h5.2L24 30l-8.7-10.5h5.2z" fill="url(#mp3d-a2)" transform="translate(0 1.6)" opacity=".5"/>'
    + '<path d="M20.5 7h7v12.5h5.2L24 30l-8.7-10.5h5.2z" fill="url(#mp3d-a1)" stroke="#fff" stroke-width="1" stroke-linejoin="round"/>'
    + '<circle cx="35.5" cy="33.5" r="2" fill="#fff" opacity=".9"/>',
  // ---- Market & News (StockEdge-style hero 3D icons) ----
  market: '<ellipse cx="24" cy="42" rx="16" ry="3.6" fill="url(#mp3d-sh)"/>'
    + '<circle cx="23.5" cy="24.5" r="15.5" fill="url(#mp3d-b2)" transform="translate(0 1.8)" opacity=".55"/>'
    + '<circle cx="23.5" cy="23.5" r="15.5" fill="url(#mp3d-b1)"/>'
    + '<circle cx="23.5" cy="23.5" r="11" fill="url(#mp3d-w)"/>'
    + '<path d="M23.5 14v9.5l6.5 4" fill="none" stroke="url(#mp3d-b2)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'
    + '<path d="M23.5 8A15.5 15.5 0 0 1 39 23.5" fill="none" stroke="url(#mp3d-a1)" stroke-width="3.4" stroke-linecap="round"/>'
    + '<circle cx="37.5" cy="10.5" r="5.5" fill="url(#mp3d-a1)" stroke="#fff" stroke-width="1.6"/>'
    + '<circle cx="23.5" cy="23.5" r="2.6" fill="url(#mp3d-a2)"/>',
  breadth: '<ellipse cx="24" cy="42" rx="17" ry="3.6" fill="url(#mp3d-sh)"/>'
    + '<path d="M6 34l18-5.5L42 34l-18 5.5z" fill="url(#mp3d-w)" stroke="#BBDEFB" stroke-width="1"/>'
    + '<rect x="9" y="19" width="6.5" height="16" rx="2" fill="url(#mp3d-b3)"/>'
    + '<rect x="17.5" y="10" width="6.5" height="25" rx="2" fill="url(#mp3d-b1)"/>'
    + '<rect x="26" y="15" width="6.5" height="20" rx="2" fill="url(#mp3d-a1)"/>'
    + '<rect x="34.5" y="23" width="6" height="12" rx="2" fill="url(#mp3d-b2)"/>'
    + '<circle cx="20.75" cy="7.5" r="3" fill="url(#mp3d-a1)"/>',
  calls: '<ellipse cx="24" cy="42" rx="15.5" ry="3.5" fill="url(#mp3d-sh)"/>'
    + '<path d="M10 21l20-9.5v22L10 26.5z" fill="url(#mp3d-b2)" transform="translate(0 1.8)" opacity=".5"/>'
    + '<rect x="6.5" y="20" width="7" height="11" rx="2.5" fill="url(#mp3d-b2)"/>'
    + '<path d="M12.5 21l17.5-9.5v23.5L12.5 29z" fill="url(#mp3d-b1)"/>'
    + '<rect x="14" y="29" width="4.8" height="9" rx="2.2" fill="url(#mp3d-b2)" transform="rotate(-10 16 33)"/>'
    + '<ellipse cx="30" cy="23.2" rx="3.4" ry="11.7" fill="url(#mp3d-b3)"/>'
    + '<path d="M36 16.5l3.5-2.5M37.5 23.2H42M36 30l3.5 2.5" stroke="url(#mp3d-a1)" stroke-width="2.8" stroke-linecap="round"/>'
    + '<circle cx="34.5" cy="10.5" r="4.6" fill="url(#mp3d-a1)" stroke="#fff" stroke-width="1.2"/>',
  news: '<ellipse cx="24" cy="42" rx="16" ry="3.6" fill="url(#mp3d-sh)"/>'
    + '<rect x="9" y="11" width="32" height="27" rx="4.5" fill="url(#mp3d-b2)" transform="rotate(-5 25 24)"/>'
    + '<rect x="7" y="9" width="31" height="28" rx="4.5" fill="url(#mp3d-b1)"/>'
    + '<rect x="11" y="14" width="11" height="9.5" rx="2.2" fill="url(#mp3d-a1)"/>'
    + '<rect x="25" y="14.5" width="9" height="2.6" rx="1.3" fill="#fff"/>'
    + '<rect x="25" y="19.5" width="8" height="2.4" rx="1.2" fill="#fff" opacity=".78"/>'
    + '<rect x="11" y="27" width="23" height="2.5" rx="1.25" fill="#fff" opacity=".88"/>'
    + '<rect x="11" y="31.5" width="16" height="2.3" rx="1.15" fill="#fff" opacity=".62"/>'
    + '<circle cx="38" cy="10" r="4.6" fill="url(#mp3d-a2)" stroke="#fff" stroke-width="1.4"/>',
  // ---- Research & Tools (StockEdge-style hero 3D icons) ----
  reports: '<ellipse cx="24" cy="42" rx="16" ry="3.6" fill="url(#mp3d-sh)"/>'
    + '<rect x="7" y="9" width="34" height="28" rx="5.5" fill="url(#mp3d-b2)" transform="translate(0 1.8)" opacity=".55"/>'
    + '<rect x="7" y="8" width="34" height="28" rx="5.5" fill="url(#mp3d-w)" stroke="#90CAF9" stroke-width="1.2"/>'
    + '<path d="M7 13.5A5.5 5.5 0 0 1 12.5 8h23A5.5 5.5 0 0 1 41 13.5V15H7z" fill="url(#mp3d-b1)"/>'
    + '<rect x="12" y="25" width="5.2" height="7.5" rx="1.8" fill="url(#mp3d-b3)"/>'
    + '<rect x="19.5" y="20" width="5.2" height="12.5" rx="1.8" fill="url(#mp3d-b1)"/>'
    + '<rect x="27" y="17" width="5.2" height="15.5" rx="1.8" fill="url(#mp3d-a1)"/>'
    + '<rect x="34.2" y="22.5" width="3.6" height="10" rx="1.6" fill="url(#mp3d-b2)"/>',
  analysis: '<ellipse cx="24" cy="42" rx="16" ry="3.6" fill="url(#mp3d-sh)"/>'
    + '<path d="M22 25L9.5 31A14 14 0 1 1 25 11v14z" fill="url(#mp3d-b2)" transform="translate(0 2)" opacity=".5"/>'
    + '<path d="M22 23L9.5 29A13.5 13.5 0 1 1 24 9.5V23z" fill="url(#mp3d-b1)"/>'
    + '<path d="M25.5 8.5A13.5 13.5 0 0 1 39 22H25.5z" fill="url(#mp3d-a1)" stroke="#fff" stroke-width="1.2"/>'
    + '<circle cx="23.5" cy="24.5" r="8" fill="rgba(255,255,255,.32)" stroke="url(#mp3d-b2)" stroke-width="3.2"/>'
    + '<path d="M29.5 30.5l7 7" stroke="url(#mp3d-b2)" stroke-width="4.2" stroke-linecap="round"/>',
  fundamentals: '<ellipse cx="24" cy="42" rx="14.5" ry="3.5" fill="url(#mp3d-sh)"/>'
    + '<path d="M24 5.5l14.5 9.5v16L24 39.5 9.5 31V15z" fill="url(#mp3d-b2)" transform="translate(0 1.8)" opacity=".5"/>'
    + '<path d="M24 5l14.5 9.5v15.5L24 38.5 9.5 30V14.5z" fill="url(#mp3d-b1)" stroke="#B3E5FC" stroke-width="1"/>'
    + '<path d="M24 12.2l8.2 5.2v10L24 32.6l-8.2-5.2v-10z" fill="url(#mp3d-b3)" opacity=".45"/>'
    + '<polygon points="24,13.5 26.8,19.4 33.2,20.2 28.4,24.7 29.7,31 24,27.8 18.3,31 19.6,24.7 14.8,20.2 21.2,19.4" fill="url(#mp3d-a1)" stroke="#fff" stroke-width="1"/>',
  screener: '<ellipse cx="24" cy="42" rx="14" ry="3.4" fill="url(#mp3d-sh)"/>'
    + '<circle cx="19" cy="9.5" r="3.4" fill="url(#mp3d-a1)"/>'
    + '<circle cx="29" cy="11.5" r="2.7" fill="url(#mp3d-a2)"/>'
    + '<path d="M7.5 14h33l-12.5 14.5v10l-8-4v-6z" fill="url(#mp3d-b2)" transform="translate(0 1.8)" opacity=".5"/>'
    + '<path d="M7.5 13h33L28 27.5v10l-8-4v-6z" fill="url(#mp3d-b1)"/>'
    + '<ellipse cx="24" cy="13.5" rx="16.5" ry="3.8" fill="url(#mp3d-b3)"/>'
    + '<circle cx="24" cy="36.5" r="3" fill="url(#mp3d-a1)"/>',
  scans: '<ellipse cx="24" cy="42" rx="12" ry="3.4" fill="url(#mp3d-sh)"/>'
    + '<rect x="17.5" y="31" width="13" height="6.8" rx="3" fill="url(#mp3d-b2)"/>'
    + '<path d="M18.5 33.8h11" stroke="#B3E5FC" stroke-width="1.4" stroke-linecap="round"/>'
    + '<circle cx="24" cy="19" r="12.5" fill="url(#mp3d-a2)" transform="translate(0 1.5)" opacity=".45"/>'
    + '<path d="M24 6.5A12.2 12.2 0 0 0 15.2 27.2c1.4 1.4 2.3 2.8 2.5 4.3h12.6c.2-1.5 1.1-2.9 2.5-4.3A12.2 12.2 0 0 0 24 6.5z" fill="url(#mp3d-a1)"/>'
    + '<path d="M17.5 12.5a7.5 7.5 0 0 1 6-3" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".7"/>'
    + '<text x="24" y="24" text-anchor="middle" font-size="14.5" font-weight="900" fill="#fff">₹</text>',
  candle: '<ellipse cx="24" cy="42" rx="16.5" ry="3.5" fill="url(#mp3d-sh)"/>'
    + '<path d="M12 7v30M24 10v28M36 6v32" stroke="url(#mp3d-b2)" stroke-width="2.4" stroke-linecap="round"/>'
    + '<rect x="7.5" y="13" width="9" height="17" rx="3" fill="url(#mp3d-b3)"/>'
    + '<rect x="19.5" y="16" width="9" height="14" rx="3" fill="url(#mp3d-a1)"/>'
    + '<rect x="31.5" y="10" width="9" height="20" rx="3" fill="url(#mp3d-b1)"/>'
    + '<rect x="9.5" y="15.5" width="2.2" height="7" rx="1.1" fill="#fff" opacity=".65"/>'
    + '<rect x="21.5" y="18.5" width="2.2" height="5.5" rx="1.1" fill="#fff" opacity=".65"/>'
    + '<rect x="33.5" y="12.5" width="2.2" height="8" rx="1.1" fill="#fff" opacity=".65"/>',
  signals: '<ellipse cx="24" cy="42" rx="16" ry="3.5" fill="url(#mp3d-sh)"/>'
    + '<rect x="19" y="33" width="10" height="5.5" rx="2" fill="url(#mp3d-b2)"/>'
    + '<rect x="14" y="36.5" width="20" height="3.2" rx="1.6" fill="url(#mp3d-b1)"/>'
    + '<rect x="6" y="9" width="36" height="25" rx="4.5" fill="url(#mp3d-b1)"/>'
    + '<rect x="9" y="12" width="30" height="19" rx="2.5" fill="url(#mp3d-w)"/>'
    + '<path d="M12.5 26.5l6.5-6 5 3.6 9.5-9" fill="none" stroke="url(#mp3d-b1)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>'
    + '<circle cx="19" cy="20.5" r="2.2" fill="url(#mp3d-b2)"/>'
    + '<circle cx="24" cy="24.1" r="2.2" fill="url(#mp3d-a2)"/>'
    + '<circle cx="33.5" cy="15.1" r="3.2" fill="url(#mp3d-a1)" stroke="#fff" stroke-width="1"/>',
  // ---- System & Data ----
  settings: '<ellipse cx="24" cy="42" rx="15" ry="3.5" fill="url(#mp3d-sh)"/>'
    + '<path d="M21 6h6l1.3 4.2a13 13 0 0 1 3.7 1.5l3.9-2.1 4.2 4.2-2.1 3.9a13 13 0 0 1 1.5 3.7L43.5 22v6l-4.2 1.3a13 13 0 0 1-1.5 3.7l2.1 3.9-4.2 4.2-3.9-2.1a13 13 0 0 1-3.7 1.5L27 42h-6l-1.3-4.2a13 13 0 0 1-3.7-1.5l-3.9 2.1-4.2-4.2 2.1-3.9a13 13 0 0 1-1.5-3.7L4.5 28v-6l4.2-1.3a13 13 0 0 1 1.5-3.7l-2.1-3.9 4.2-4.2 3.9 2.1a13 13 0 0 1 3.7-1.5z" fill="url(#mp3d-b1)" transform="scale(.86) translate(3.9 1.5)"/>'
    + '<circle cx="24" cy="22.8" r="7.2" fill="url(#mp3d-w)"/>'
    + '<circle cx="24" cy="22.8" r="4" fill="url(#mp3d-a1)"/>',
  reminders: '<ellipse cx="24" cy="42" rx="14" ry="3.4" fill="url(#mp3d-sh)"/>'
    + '<circle cx="24" cy="36.5" r="4" fill="url(#mp3d-a2)"/>'
    + '<path d="M24 7a11 11 0 0 0-11 11v7.5L9.5 32v2h29v-2L35 25.5V18A11 11 0 0 0 24 7z" fill="url(#mp3d-b1)"/>'
    + '<rect x="8.5" y="31.5" width="31" height="4" rx="2" fill="url(#mp3d-b3)"/>'
    + '<circle cx="33.5" cy="11.5" r="5" fill="url(#mp3d-a1)" stroke="#fff" stroke-width="1.5"/>',
  import: '<ellipse cx="24" cy="42" rx="16" ry="3.5" fill="url(#mp3d-sh)"/>'
    + '<rect x="7" y="23" width="34" height="15" rx="4.5" fill="url(#mp3d-b1)"/>'
    + '<path d="M12 27h24l-2.2 6H14.2z" fill="url(#mp3d-b2)" opacity=".45"/>'
    + '<path d="M20.5 7h7v12.5h5.2L24 29.5l-8.7-10h5.2z" fill="url(#mp3d-a1)" stroke="#fff" stroke-width="1" stroke-linejoin="round"/>',
  datacheck: '<ellipse cx="24" cy="42" rx="13.5" ry="3.4" fill="url(#mp3d-sh)"/>'
    + '<path d="M24 6l15 5.5v11.2c0 8.8-6 14.5-15 17.8-9-3.3-15-9-15-17.8V11.5z" fill="url(#mp3d-b1)"/>'
    + '<path d="M24 9.5l11.5 4.2v8.8c0 6.8-4.5 11.4-11.5 14.1z" fill="url(#mp3d-b3)" opacity=".35"/>'
    + '<circle cx="24" cy="22.8" r="8.2" fill="url(#mp3d-a1)" stroke="#fff" stroke-width="1.2"/>'
    + '<path d="M20.2 22.8l2.6 2.8 5.4-5.6" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  apikeys: '<ellipse cx="24" cy="42" rx="15.5" ry="3.5" fill="url(#mp3d-sh)"/>'
    + '<rect x="8" y="8" width="32" height="30" rx="7" fill="url(#mp3d-b1)"/>'
    + '<circle cx="19" cy="23" r="6.8" fill="none" stroke="url(#mp3d-a1)" stroke-width="4.2"/>'
    + '<path d="M25 23h10.5M31 23v4.5M35 23v3.5" stroke="url(#mp3d-a1)" stroke-width="3.6" stroke-linecap="round"/>'
    + '<circle cx="19" cy="23" r="2.2" fill="#fff" opacity=".85"/>',
  // ---- Dedicated Mutual Funds section (StockEdge-style piggy bank, AMC tower, classes, stars, plan, search) ----
  mf_home: '<ellipse cx="24" cy="42" rx="15.5" ry="3.6" fill="url(#mp3d-sh)"/>'
    + '<circle cx="24" cy="11" r="4.8" fill="url(#mp3d-a1)" stroke="#fff" stroke-width="1.2"/>'
    + '<text x="24" y="12.9" text-anchor="middle" font-size="6.2" font-weight="900" fill="#fff">₹</text>'
    + '<ellipse cx="24" cy="25.5" rx="14.5" ry="11.2" fill="url(#mp3d-b1)"/>'
    + '<ellipse cx="22.5" cy="22.5" rx="10" ry="6.2" fill="url(#mp3d-b3)" opacity=".38"/>'
    + '<rect x="19" y="16.8" width="10" height="2.4" rx="1.2" fill="url(#mp3d-b2)"/>'
    + '<ellipse cx="10.2" cy="26.5" rx="3.8" ry="4.5" fill="url(#mp3d-b3)"/>'
    + '<circle cx="9.2" cy="25.8" r=".9" fill="#0D47A1"/><circle cx="11.4" cy="25.8" r=".9" fill="#0D47A1"/>'
    + '<path d="M14 15.5l4-3.8 2.2 4.8z" fill="url(#mp3d-b2)"/>'
    + '<rect x="14.5" y="34" width="4.2" height="5" rx="1.8" fill="url(#mp3d-b2)"/>'
    + '<rect x="29" y="34" width="4.2" height="5" rx="1.8" fill="url(#mp3d-b2)"/>'
    + '<circle cx="16.5" cy="22.5" r="1.4" fill="#fff"/>',
  mf_amc: '<ellipse cx="24" cy="42" rx="15" ry="3.5" fill="url(#mp3d-sh)"/>'
    + '<rect x="13" y="8" width="22" height="31" rx="3.5" fill="url(#mp3d-b1)"/>'
    + '<path d="M13 11.5h22v3H13zM13 18h22v2.4H13zM13 24h22v2.4H13zM13 30h22v2.4H13z" fill="url(#mp3d-b3)" opacity=".55"/>'
    + '<rect x="20" y="31.5" width="8" height="7.5" rx="1.8" fill="url(#mp3d-a1)"/>'
    + '<path d="M17 8l7-3.5 7 3.5z" fill="url(#mp3d-b2)"/>'
    + '<rect x="17" y="13.8" width="4" height="2.8" rx=".8" fill="#fff" opacity=".9"/>'
    + '<rect x="27" y="13.8" width="4" height="2.8" rx=".8" fill="#fff" opacity=".9"/>'
    + '<rect x="17" y="20.4" width="4" height="2.8" rx=".8" fill="#fff" opacity=".82"/>'
    + '<rect x="27" y="20.4" width="4" height="2.8" rx=".8" fill="#fff" opacity=".82"/>'
    + '<rect x="17" y="26.4" width="4" height="2.8" rx=".8" fill="#fff" opacity=".75"/>'
    + '<rect x="27" y="26.4" width="4" height="2.8" rx=".8" fill="#fff" opacity=".75"/>',
  mf_cat: '<ellipse cx="24" cy="42" rx="16" ry="3.5" fill="url(#mp3d-sh)"/>'
    + '<rect x="7" y="12" width="16" height="12" rx="3.5" fill="url(#mp3d-b1)"/>'
    + '<rect x="25" y="12" width="16" height="12" rx="3.5" fill="url(#mp3d-b3)"/>'
    + '<rect x="7" y="26" width="16" height="12" rx="3.5" fill="url(#mp3d-b2)"/>'
    + '<rect x="25" y="26" width="16" height="12" rx="3.5" fill="url(#mp3d-a1)"/>'
    + '<rect x="10.5" y="16.5" width="9" height="2.6" rx="1.3" fill="#fff" opacity=".85"/>'
    + '<rect x="28.5" y="16.5" width="9" height="2.6" rx="1.3" fill="#fff" opacity=".85"/>'
    + '<rect x="10.5" y="30.5" width="9" height="2.6" rx="1.3" fill="#fff" opacity=".75"/>'
    + '<circle cx="33" cy="32" r="3.4" fill="#fff" opacity=".9"/>',
  mf_broker: '<ellipse cx="24" cy="42" rx="16.5" ry="3.6" fill="url(#mp3d-sh)"/>'
    + '<circle cx="31.5" cy="17" r="6" fill="url(#mp3d-a1)"/>'
    + '<path d="M23 36.5c0-5.8 4-9.6 9-9.6s9 3.8 9 9.6c0 1.4-1 2.5-2.4 2.5H25.4c-1.4 0-2.4-1.1-2.4-2.5z" fill="url(#mp3d-a2)"/>'
    + '<circle cx="17.5" cy="15.5" r="6.8" fill="url(#mp3d-b3)"/>'
    + '<path d="M7 37c0-6.6 4.7-11.2 10.6-11.2s10.6 4.6 10.6 11.2c0 1.6-1.3 3-2.9 3H9.9C8.3 40 7 38.6 7 37z" fill="url(#mp3d-b1)"/>'
    + '<path d="M17.6 25.8l-2 4.5 2 3.2 2-3.2z" fill="#fff" opacity=".88"/>',
  mf_stars: '<ellipse cx="24" cy="42" rx="14.5" ry="3.4" fill="url(#mp3d-sh)"/>'
    + '<path d="M24 6l14 5.2v11c0 8.5-5.6 14-14 17.2-8.4-3.2-14-8.7-14-17.2v-11z" fill="url(#mp3d-b1)"/>'
    + '<path d="M24 9.5l10.8 4v8.6c0 6.5-4.3 10.9-10.8 13.4z" fill="url(#mp3d-b3)" opacity=".35"/>'
    + '<polygon points="24,12.5 27.1,18.9 34.1,19.9 29,24.8 30.2,31.8 24,28.5 17.8,31.8 19,24.8 13.9,19.9 20.9,18.9" fill="url(#mp3d-a1)" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/>',
  mf_plan: '<ellipse cx="24" cy="42" rx="16" ry="3.6" fill="url(#mp3d-sh)"/>'
    + '<path d="M23 24L10 30A14 14 0 1 1 26 10v14z" fill="url(#mp3d-b2)" transform="translate(0 1.8)" opacity=".5"/>'
    + '<path d="M23 22.5L10 28.5A13.8 13.8 0 1 1 23 8.7v13.8z" fill="url(#mp3d-b1)"/>'
    + '<path d="M25.5 7.5A14 14 0 0 1 39.5 21.5H25.5z" fill="url(#mp3d-a1)" stroke="#fff" stroke-width="1.2"/>'
    + '<circle cx="23" cy="22.5" r="4.8" fill="url(#mp3d-w)"/>',
  mf_search: '<ellipse cx="24" cy="42" rx="15" ry="3.4" fill="url(#mp3d-sh)"/>'
    + '<rect x="8" y="7" width="23" height="29" rx="4" fill="url(#mp3d-b1)"/>'
    + '<rect x="12" y="13" width="14" height="2.6" rx="1.3" fill="#fff" opacity=".9"/>'
    + '<rect x="12" y="18.5" width="11" height="2.3" rx="1.15" fill="#fff" opacity=".7"/>'
    + '<rect x="12" y="23.5" width="8" height="2.3" rx="1.15" fill="#fff" opacity=".55"/>'
    + '<circle cx="30" cy="26.5" r="8.2" fill="url(#mp3d-w)" stroke="url(#mp3d-a1)" stroke-width="3.6"/>'
    + '<path d="M36 32.5l6.2 6.2" stroke="url(#mp3d-a2)" stroke-width="4.2" stroke-linecap="round"/>',
  an_home: '<ellipse cx="24" cy="42" rx="15" ry="3.4" fill="url(#mp3d-sh)"/>'
    + '<rect x="8" y="25" width="7" height="13" rx="2" fill="url(#mp3d-b2)"/>'
    + '<rect x="18" y="18" width="7" height="20" rx="2" fill="url(#mp3d-b1)"/>'
    + '<rect x="28" y="11" width="7" height="27" rx="2" fill="url(#mp3d-a1)"/>'
    + '<circle cx="29" cy="25" r="8.5" fill="url(#mp3d-w)" fill-opacity=".85" stroke="url(#mp3d-b1)" stroke-width="3"/>'
    + '<path d="M35.5 31.5l6 6" stroke="url(#mp3d-b3)" stroke-width="4" stroke-linecap="round"/>',
  an_rotation: '<ellipse cx="24" cy="42" rx="14" ry="3.2" fill="url(#mp3d-sh)"/>'
    + '<path d="M24 9a15 15 0 0 1 13.8 9.2l-5 2.1A9.5 9.5 0 0 0 24 14.5z" fill="url(#mp3d-b1)"/>'
    + '<path d="M39 24a15 15 0 0 1-9.2 13.8l-2.1-5A9.5 9.5 0 0 0 33.5 24z" fill="url(#mp3d-a1)"/>'
    + '<path d="M24 39a15 15 0 0 1-13.8-9.2l5-2.1A9.5 9.5 0 0 0 24 33.5z" fill="url(#mp3d-b2)"/>'
    + '<path d="M9 24a15 15 0 0 1 9.2-13.8l2.1 5A9.5 9.5 0 0 0 14.5 24z" fill="url(#mp3d-a2)"/>'
    + '<circle cx="24" cy="24" r="5" fill="url(#mp3d-w)"/>',
  an_drawdown: '<ellipse cx="24" cy="42" rx="15" ry="3.4" fill="url(#mp3d-sh)"/>'
    + '<rect x="7" y="8" width="34" height="27" rx="5" fill="url(#mp3d-w)" stroke="url(#mp3d-b2)" stroke-width="1.6"/>'
    + '<path d="M12 16l8 5 6-3 10 10" fill="none" stroke="url(#mp3d-a1)" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>'
    + '<path d="M31 28h5.5v-5.5" fill="none" stroke="url(#mp3d-a2)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>'
    + '<line x1="11" y1="12.5" x2="37" y2="12.5" stroke="url(#mp3d-b1)" stroke-width="2" stroke-dasharray="3 2.5"/>',
  an_rs: '<ellipse cx="24" cy="42" rx="15" ry="3.4" fill="url(#mp3d-sh)"/>'
    + '<path d="M24 8l13 5.5v10.5c0 8.5-5.6 14.8-13 17.8-7.4-3-13-9.3-13-17.8V13.5z" fill="url(#mp3d-b1)"/>'
    + '<path d="M24 14l2.7 5.5 6.1.9-4.4 4.3 1 6-5.4-2.8-5.4 2.8 1-6-4.4-4.3 6.1-.9z" fill="url(#mp3d-a1)"/>',
  an_patterns: '<ellipse cx="24" cy="42" rx="15" ry="3.4" fill="url(#mp3d-sh)"/>'
    + '<rect x="8" y="10" width="32" height="24" rx="4" fill="url(#mp3d-w)" stroke="url(#mp3d-b1)" stroke-width="2.4"/>'
    + '<path d="M13 27l5.5-7 5 4.5 6.5-8.5 5 5" fill="none" stroke="url(#mp3d-b1)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'
    + '<circle cx="30" cy="16" r="3" fill="url(#mp3d-a1)"/>'
    + '<rect x="19" y="34" width="10" height="4" rx="2" fill="url(#mp3d-b2)"/>',
  an_score: '<ellipse cx="24" cy="42" rx="15" ry="3.4" fill="url(#mp3d-sh)"/>'
    + '<polygon points="24,6 39,14.5 39,31.5 24,40 9,31.5 9,14.5" fill="url(#mp3d-b1)"/>'
    + '<polygon points="24,13 33,18 33,28 24,33 15,28 15,18" fill="none" stroke="url(#mp3d-a1)" stroke-width="2.6"/>'
    + '<path d="M19 23.5l3.2 3.2 6.8-7" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  an_calendar: '<ellipse cx="24" cy="42" rx="15" ry="3.4" fill="url(#mp3d-sh)"/>'
    + '<rect x="8" y="11" width="32" height="28" rx="5" fill="url(#mp3d-w)" stroke="url(#mp3d-b2)" stroke-width="1.6"/>'
    + '<path d="M8 16a5 5 0 0 1 5-5h22a5 5 0 0 1 5 5v5H8z" fill="url(#mp3d-b1)"/>'
    + '<rect x="15" y="7" width="4" height="8" rx="2" fill="url(#mp3d-a1)"/>'
    + '<rect x="29" y="7" width="4" height="8" rx="2" fill="url(#mp3d-a1)"/>'
    + '<circle cx="17" cy="28" r="3" fill="url(#mp3d-b2)"/>'
    + '<circle cx="24" cy="28" r="3" fill="url(#mp3d-a1)"/>'
    + '<circle cx="31" cy="28" r="3" fill="url(#mp3d-b1)"/>',
  an_radar: '<ellipse cx="24" cy="42" rx="15" ry="3.4" fill="url(#mp3d-sh)"/>'
    + '<path d="M9 19l15-10 15 10v4H9z" fill="url(#mp3d-b1)"/>'
    + '<rect x="12" y="23" width="5" height="12" rx="1.5" fill="url(#mp3d-b2)"/>'
    + '<rect x="21.5" y="23" width="5" height="12" rx="1.5" fill="url(#mp3d-b2)"/>'
    + '<rect x="31" y="23" width="5" height="12" rx="1.5" fill="url(#mp3d-b2)"/>'
    + '<rect x="8" y="34" width="32" height="5" rx="2" fill="url(#mp3d-a1)"/>'
};
var MF_HUB_TILES = [
  { key: 'all', label: 'MF Home', icon: 'mf_home', desc: 'Overview & holdings' },
  { key: 'amc', label: 'AMCs', icon: 'mf_amc', desc: 'By fund house' },
  { key: 'cat', label: 'MF Classes', icon: 'mf_cat', desc: 'By SEBI category' },
  { key: 'broker', label: 'By Broker', icon: 'mf_broker', desc: 'Coin, Groww, Angel…' },
  { key: 'stars', label: 'Star Ratings', icon: 'mf_stars', desc: 'Peer ranking' },
  { key: 'plan', label: 'Plan Split', icon: 'mf_plan', desc: 'Direct vs Regular' },
  { key: 'search', label: 'Scheme Search', icon: 'mf_search', desc: 'All AMFI schemes' }
];
function mfHubOpen(key) {
  window.mfHubPending = key || 'all';
  if (tab === 'mfs') {
    if (typeof window.mfHubSelect === 'function') window.mfHubSelect(window.mfHubPending);
    else render(true);
  } else {
    setTab('mfs');
  }
}
function mfMenuSectionHtml() {
  const tiles = MF_HUB_TILES.map(t => {
    return '<button type="button" class="nav-route nav-route-sheet nav-route-subitem' + (t.key === 'all' ? ' nrg-self' : '') + '" data-mfhub="' + esc(t.key) + '"><span class="nrg-icbox">' + navIcon3d(t.icon) + '</span><span class="nrg-glbl">' + esc(t.label) + '</span></button>';
  }).join('');
  return '<section class="nrg-card nrg-se-sec open nrg-mf-sec">'
    + '<button type="button" class="nav-route nav-route-sheet nrg-se-head nrg-mf-head open" data-mfsec="1" aria-expanded="true" aria-controls="nrg-mfhub"><span class="nrg-txt"><b>Mutual Funds</b><small class="nrg-desc">AMCs · Classes · Broker · Ratings · Plans · Search</small></span><small class="nrg-cnt">' + MF_HUB_TILES.length + '</small><i class="cz-chev nav-grp-chev" data-open="1" aria-hidden="true"></i></button>'
    + '<div class="nrg-subs nrg-se-grid" id="nrg-mfhub">' + tiles + '</div>'
    + '</section>';
}
var EDGE_MENU_TILES = [
  { key: 'home', label: 'Analytics Home', icon: 'an_home', desc: 'ADR & breadth summary' },
  { key: 'rotation', label: 'Sector Rotation', icon: 'an_rotation', desc: 'RRG 4 quadrants' },
  { key: 'drawdown', label: '52W Drawdown', icon: 'an_drawdown', desc: 'High correction %' },
  { key: 'rs', label: 'RS Rating', icon: 'an_rs', desc: '1–99 relative rank' },
  { key: 'patterns', label: 'NR7 & Breakouts', icon: 'an_patterns', desc: '4,683 NSE scans' },
  { key: 'score', label: 'Fund. Score', icon: 'an_score', desc: '0–100 checklist' },
  { key: 'calendar', label: 'Action Calendar', icon: 'an_calendar', desc: 'Div · Split · FD' },
  { key: 'radar', label: 'Deals & Filings', icon: 'an_radar', desc: 'FII · IPO · SME' }
];
function edgeMenuSectionHtml() {
  const tiles = EDGE_MENU_TILES.map(t => {
    return '<button type="button" class="nav-route nav-route-sheet nav-route-subitem' + (t.key === 'home' ? ' nrg-self' : '') + '" data-edgehub="' + esc(t.key) + '"><span class="nrg-icbox">' + navIcon3d(t.icon) + '</span><span class="nrg-glbl">' + esc(t.label) + '</span></button>';
  }).join('');
  return '<section class="nrg-card nrg-se-sec open nrg-edge-sec">'
    + '<button type="button" class="nav-route nav-route-sheet nrg-se-head nrg-mf-head open" data-edgesec="1" aria-expanded="true" aria-controls="nrg-edgehub"><span class="nrg-txt"><b>Analytics</b><small class="nrg-desc">Rotation · Drawdown · RS · Scans · Score · Deals · IPO</small></span><small class="nrg-cnt">' + EDGE_MENU_TILES.length + '</small><i class="cz-chev nav-grp-chev" data-open="1" aria-hidden="true"></i></button>'
    + '<div class="nrg-subs nrg-se-grid" id="nrg-edgehub">' + tiles + '</div>'
    + '</section>';
}
function navIcon3d(tabId) {
  const body = NAV_ICONS_3D[tabId] || NAV_ICONS_3D.dashboard;
  return '<svg class="ic3d" viewBox="0 0 48 48" aria-hidden="true" focusable="false">' + body + '</svg>';
}
var MENU_FIND_KEYS = {
  dashboard: 'home overview net worth summary',
  holdings: 'portfolio all holdings invested value',
  stocks: 'shares equity nse bse demat',
  mfs: 'mutual funds sip nav folio amfi',
  fds: 'fixed deposit bank nbfc maturity interest',
  sgbs: 'gold sovereign bond bullion',
  bonds: 'ncd debt debentures coupon',
  family: 'members accounts folders who owns',
  profiles: 'pan aadhaar bank dp kyc details',
  docs: 'documents vault pdf receipt copy',
  downloads: 'export excel csv pdf statement report',
  market: 'live market indices nifty sensex commodities',
  breadth: 'advances declines gainers losers',
  calls: 'broker tips target live calls',
  news: 'headlines results dividends events',
  reports: 'analytics pnl heatmap movers fii dii volume tax',
  analysis: 'sector industry mcap concentration mix fd ladder income tax',
  fundamentals: 'pe pb roe roce cfo profit balance sheet ratios',
  screener: 'filter stocks fundamentals score',
  scans: 'technical price breakout volume rsi',
  candle: 'candlestick setups patterns flags',
  signals: 'chart patterns strategy bullish bearish',
  settings: 'theme backup drive sync lock language preferences',
  reminders: 'alerts maturity due notifications price alert',
  import: 'add data upload statement csv excel pdf cas',
  datacheck: 'audit verify missing isin price errors',
  apikeys: 'upstox token relay api keys live data'
};
var menuFindQuery = '';
function menuGroupLabelOf(t) {
  const top = MENU_SIMPLE.filter(r => r[0] === t)[0];
  if (top) return '';
  const par = menuSubParent(t);
  const pRow = par ? MENU_SIMPLE.filter(r => r[0] === par)[0] : null;
  return pRow ? pRow[1] : '';
}
function menuMatchesFind(tabId, label, q) {
  if (!q) return true;
  const parts = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const hay = [tabId, label || '', menuGroupLabelOf(tabId), MENU_FIND_KEYS[tabId] || '', MENU_SELF_TILE[tabId] || ''].join(' ').toLowerCase();
  return parts.every(p => hay.indexOf(p) >= 0);
}
function bindMenuFind() {
  const inp = $('#menuFind');
  if (!inp || inp.getAttribute('data-bound') === '1') return;
  inp.setAttribute('data-bound', '1');
  inp.addEventListener('input', () => {
    menuFindQuery = inp.value || '';
    menuSubsApply();
  });
  inp.addEventListener('keydown', e => {
    if (e.key === 'Escape' && inp.value) {
      e.stopPropagation();
      inp.value = '';
      menuFindQuery = '';
      menuSubsApply();
    } else if (e.key === 'Enter') {
      const first = $$('#tabbar [data-tab]').filter(b => !b.hidden && !b.classList.contains('sub-closed') && !b.classList.contains('find-hide'))[0];
      if (first) { setTab(first.getAttribute('data-tab')); }
    }
  });
}
var menuOpenSubs = (function () { try { return JSON.parse(localStorage.getItem('mv_menu_open') || '{}') || {}; } catch (e) { return {}; } })();
function menuSubParent(tab) { for (const k in MENU_SUBS) { if (MENU_SUBS[k].some(r => { return r[0] === tab; })) return k; } return ''; }
function menuToggleSub(parent, on) {
  menuOpenSubs[parent] = on === undefined ? !menuOpenSubs[parent] : !!on;
  try { localStorage.setItem('mv_menu_open', JSON.stringify(menuOpenSubs)); } catch (e) { }
  menuSubsApply();
}
// order, card groups, subtitles, indent, tree branches, arrows and open / closed state of the drawer / sidebar buttons
function menuSubsApply() {
  const nav = $('#tabbar'); if (!nav) return;
  const simple = menuMode() === 'simple';
  const q = String(menuFindQuery || '').trim();
  const all = $$('#tabbar [data-tab]');
  all.forEach((b, i) => { if (b.getAttribute('data-ord') === null) b.setAttribute('data-ord', i); });
  const order = [];
  const byTab = {}; all.forEach(b => { byTab[b.getAttribute('data-tab')] = b; });
  if (simple) {
    MENU_SIMPLE.forEach(r => { if (byTab[r[0]]) { order.push(byTab[r[0]]); (MENU_SUBS[r[0]] || []).forEach(c => { if (byTab[c[0]]) order.push(byTab[c[0]]); }); } });
    all.forEach(b => { if (order.indexOf(b) < 0) order.push(b); });
  } else all.slice().sort((a, b) => { return a.getAttribute('data-ord') - b.getAttribute('data-ord'); }).forEach(b => { order.push(b); });
  const same = order.every((b, i) => { return $$('#tabbar [data-tab]')[i] === b; });
  if (!same) order.forEach(b => { nav.appendChild(b); });
  const activeParent = menuSubParent(tab);
  const simpleLabelByTab = {};
  MENU_SIMPLE.forEach(r => { simpleLabelByTab[r[0]] = r[1]; });
  const lastVisibleChild = {};
  if (simple && !q) {
    MENU_SIMPLE.forEach(r => {
      const vis = (MENU_SUBS[r[0]] || []).filter(c => { const cb = byTab[c[0]]; return cb && !cb.hidden; });
      if (vis.length) lastVisibleChild[r[0]] = vis[vis.length - 1][0];
    });
  }
  if (typeof ensureNav3dDefs === 'function') ensureNav3dDefs();
  let shown = 0;
  all.forEach(b => {
    const t = b.getAttribute('data-tab');
    const oldSvg = $('svg', b);
    if (oldSvg && !oldSvg.classList.contains('ic3d') && NAV_ICONS_3D[t]) {
      oldSvg.outerHTML = navIcon3d(t);
    }
    const lblEl = $('span', b);
    if (lblEl && lblEl.getAttribute('data-lbl-orig') === null) lblEl.setAttribute('data-lbl-orig', lblEl.textContent || t);
    const origLbl = lblEl ? (lblEl.getAttribute('data-lbl-orig') || t) : t;
    const isTop = simple && !q && Object.prototype.hasOwnProperty.call(simpleLabelByTab, t);
    if (lblEl) lblEl.textContent = isTop ? simpleLabelByTab[t] : origLbl;
    const par = simple ? menuSubParent(t) : '';
    const isHit = menuMatchesFind(t, origLbl + ' ' + (simpleLabelByTab[t] || ''), q);
    const kids = (!q && simple && MENU_SUBS[t]) ? MENU_SUBS[t].filter(c => { const cb = byTab[c[0]]; return cb && !cb.hidden; }).length : 0;
    const isOpenGrp = kids > 0 && (Object.prototype.hasOwnProperty.call(menuOpenSubs, t) ? !!menuOpenSubs[t] : (activeParent === t));
    b.classList.toggle('nav-grp-card', isTop);
    b.classList.toggle('nav-grp-open', isTop && isOpenGrp);
    b.classList.toggle('nav-grp-home', isTop && t === 'dashboard');
    b.classList.toggle('nav-sub', !!par && !q);
    b.classList.toggle('nav-sub-last', !q && !!par && lastVisibleChild[par] === t);
    b.classList.toggle('sub-closed', !q && !!par && !menuOpenSubs[par] && activeParent !== par);
    b.classList.toggle('find-hide', !!q && !isHit);
    if (lblEl) {
      if (isTop && MENU_DESC[t]) lblEl.setAttribute('data-desc', MENU_DESC[t]);
      else lblEl.removeAttribute('data-desc');
    }
    if (!b.hidden && (!q || isHit)) shown++;
    let hint = $('.nav-grp-hint', b);
    if (q && isHit && !b.hidden) {
      const grp = menuGroupLabelOf(t);
      if (grp) {
        if (!hint) { hint = document.createElement('small'); hint.className = 'nav-grp-hint'; b.appendChild(hint); }
        hint.textContent = grp;
      } else if (hint) hint.remove();
    } else if (hint) hint.remove();
    let ch = $('.nav-chev', b);
    if (kids) {
      if (!ch) { ch = document.createElement('i'); ch.className = 'nav-chev'; ch.setAttribute('data-open', '0'); ch.setAttribute('role', 'button'); ch.setAttribute('tabindex', '0'); ch.onclick = e => { e.stopPropagation(); e.preventDefault(); menuToggleSub(t, ch.getAttribute('data-open') !== '1'); }; ch.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); e.preventDefault(); menuToggleSub(t); } }; b.appendChild(ch); }
      const open = Object.prototype.hasOwnProperty.call(menuOpenSubs, t) ? !!menuOpenSubs[t] : (activeParent === t);   // 6.30: an explicit close wins
      ch.textContent = ''; ch.setAttribute('data-open', open ? '1' : '0'); ch.setAttribute('aria-label', (open ? 'Hide ' : 'Show ') + kids + ' more under ' + ($('span', b) ? $('span', b).textContent : t)); ch.setAttribute('aria-expanded', String(open));
      ch.setAttribute('data-n', kids);
    } else if (ch) ch.remove();
  });
  let empty = $('#menuFindEmpty');
  if (q && !shown) {
    if (!empty) { empty = document.createElement('div'); empty.id = 'menuFindEmpty'; empty.className = 'menu-find-empty hint'; nav.appendChild(empty); }
    empty.textContent = `No screen found for "${q}"`;
  } else if (empty) empty.remove();
}
// 4.24: Detail / Compact view. Compact (default): long cards fold to their heading; tap the heading (or its arrow) to open.
// "Detail" shows every card in full as before. The bar at the top of each screen switches both ways and has Open all / Fold all.
function viewMode() { return S.settings.viewMode === 'detail' ? 'detail' : 'compact'; }
var czOpen = {};
function czKey(card) { const h = card.firstElementChild; return tab + '|' + (h ? h.textContent.trim().slice(0, 60) : ''); }
function setViewMode(m) { S.settings.viewMode = m === 'detail' ? 'detail' : 'compact'; saveUi(); render(true); }
function czSetAll(open) {
  $$('#main .card.cz').forEach(c => { czOpen[czKey(c)] = open; czPaint(c); });
}
function czPaint(c) {
  const open = !!czOpen[czKey(c)];
  c.classList.toggle('cz-closed', !open);
  const ch = $('.cz-chev', c); if (ch) { ch.setAttribute('data-open', open ? '1' : '0'); }
  const h = c.firstElementChild; if (h) h.setAttribute('aria-expanded', String(open));
}
function applyViewMode(main) {
  main = main || $('#main'); if (!main) return;
  document.body.classList.toggle('view-compact', viewMode() === 'compact');
  const old = $('#viewBar'); if (old) old.remove();
  if (tab === 'settings' || tab === 'themes') return;
  const compact = viewMode() === 'compact';
  let n = 0;
  if (compact) {
    $$('.card', main).forEach(c => {
      const h = c.firstElementChild;
      if (!h || h.tagName !== 'H3' || c.classList.contains('cz') || c.closest('.sheet')) return;
      if (c.scrollHeight < 240) return; // short cards stay open: nothing to save
      c.classList.add('cz'); n++;
      const ch = document.createElement('i'); ch.className = 'cz-chev'; ch.setAttribute('aria-hidden', 'true'); ch.setAttribute('data-open', '0'); h.appendChild(ch);
      h.setAttribute('role', 'button'); h.setAttribute('tabindex', '0');
      const tg = e => { if (e.target.closest('a,input,select,textarea') ) return; if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); czOpen[czKey(c)] = !czOpen[czKey(c)]; czPaint(c); };
      h.addEventListener('click', tg); h.addEventListener('keydown', tg);
      czPaint(c);
    });
  }
  const bar = document.createElement('div'); bar.id = 'viewBar'; bar.className = 'view-bar';
  bar.innerHTML = `<span class="vb-seg" role="group" aria-label="Page view"><button type="button" data-vm="compact" class="${compact ? 'on' : ''}" aria-pressed="${compact}">▤ Compact</button><button type="button" data-vm="detail" class="${compact ? '' : 'on'}" aria-pressed="${!compact}">☰ Detail</button></span>${(n ? '<span class="vb-all"><button type="button" data-vall="1">Open all</button><button type="button" data-vall="0">Fold all</button></span>' : '')}`;
  bar.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.hasAttribute('data-vm')) setViewMode(b.getAttribute('data-vm')); else if (b.hasAttribute('data-vall')) czSetAll(b.getAttribute('data-vall') === '1'); };
  main.insertBefore(bar, main.firstChild);
}
function menuMode() { return S.settings.menuMode === 'full' ? 'full' : 'simple'; }
// 6.12: the grouped simple menu is the default for everyone, including older installs whose saved
// settings still say full. One-time migration, called from boot() after load() has restored S;
// the Settings > Behaviour switch still works after it.
function menuModeMigrate612() {
  try {
    if (localStorage.getItem('mv_menu_mig612') === '1') return;
    if (S && S.settings && S.settings.menuMode === 'full') { S.settings.menuMode = 'simple'; saveUi(); }
    localStorage.setItem('mv_menu_mig612', '1');
  } catch (e) { }
}
function navigationRoutes() {
  syncDebtNav();
  if (typeof ensureNav3dDefs === 'function') ensureNav3dDefs();
  const btns = $$('#tabbar [data-tab]').filter(b => { return !b.hidden; });
  if (menuMode() === 'simple') {
    const byTab = {}; btns.forEach(b => { byTab[b.getAttribute('data-tab')] = b; });
    const out = [];
    const add = (r, sub) => { const b = byTab[r[0]]; if (b) out.push({ tab: r[0], label: r[1], sub: sub, icon: navIcon3d(r[0]) }); };
    MENU_SIMPLE.forEach(r => { add(r, false); (MENU_SUBS[r[0]] || []).forEach(c => { add(c, true); }); });
    return out;
  }
  return btns.map(b => {
    const t = b.getAttribute('data-tab');
    return { tab: t, label: ($('span', b) || {}).textContent || t, icon: navIcon3d(t) };
  });
}
function navThemeControlHtml() {
  const mode = menuColorMode();
  const dark = menuIsDark(mode);
  const next = dark ? 'light' : 'dark';
  return `<button type="button" class="nav-theme-control" data-navtheme aria-label="Switch navigation menu to ${next}"><span aria-hidden="true">${(next === 'dark' ? '🌙' : '☀️')}</span><span>Switch menu to ${(next === 'dark' ? 'Dark' : 'Light')}</span></button>`;
}
function menuIsDark(mode) {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  if (mode === 'custom') {
    const hex = menuCustomColor();
    return (parseInt(hex.slice(1, 3), 16) * 299 + parseInt(hex.slice(3, 5), 16) * 587 + parseInt(hex.slice(5, 7), 16) * 114) / 1000 <= 150;
  }
  return document.documentElement.classList.contains('dark');
}
function refreshNavThemeControls() {
  $$('[data-navtheme]').forEach(b => { const holder = document.createElement('div'); holder.innerHTML = navThemeControlHtml(); b.replaceWith(holder.firstChild); });
}
function toggleNavTheme() {
  const dark = menuIsDark(menuColorMode());
  S.settings.menuColor = dark ? 'light' : 'dark';
  saveUi(); applyTheme(); writeUiHint(); refreshNavThemeControls();
  toast(dark ? 'Light navigation menu' : 'Dark navigation menu');
}
function navRouteHtml(route, style) {
  const role = style === 'sheet' ? '' : ' role="menuitem"';
  return `<button type="button"${role} class="nav-route nav-route-${esc(style)}${(route.sub ? ' nav-route-subitem' : '')}" data-navroute="${esc(route.tab)}">${route.icon}<span>${esc(route.label)}</span></button>`;
}
function navSheetSoloHtml(r, descHtml) {
  return '<div class="nrg-card nrg-card-solo nrg-se-solo"><button type="button" class="nav-route nav-route-sheet nav-route-solo" data-navroute="' + esc(r.tab) + '"><span class="nrg-icbox-sm">' + r.icon + '</span><span class="nrg-txt"><b>' + esc(r.label) + '</b>' + descHtml + '</span></button></div>';
}
function navSheetSubHtml(tiles, selfLbl) {
  return tiles.map((t, idx) => {
    const extraCls = (idx === 0 && selfLbl ? ' nrg-self' : '') + (t.tab === tab ? ' nrg-active' : '');
    const lbl = MENU_GRID_LBL[t.tab] || t.label;
    return '<button type="button" class="nav-route nav-route-sheet nav-route-subitem' + extraCls + '" data-navroute="' + esc(t.tab) + '"><span class="nrg-icbox">' + t.icon + '</span><span class="nrg-glbl">' + esc(lbl) + '</span></button>';
  }).join('');
}
// 6.11: the Navigate sheet follows the simple menu's groups.
// 7.204: open StockEdge-style 4-column glossy 3D icon grid with a standalone Mutual Funds section.
function navSheetHtml(filterQ) {
  ensureNav3dDefs();
  const routes = navigationRoutes();
  const q = String(filterQ || '').trim();
  if (q) {
    const ql = q.toLowerCase();
    const hits = routes.filter(r => menuMatchesFind(r.tab, r.label, q));
    const mfHits = MF_HUB_TILES.filter(t => (t.label + ' ' + t.desc + ' mutual funds mf').toLowerCase().indexOf(ql) >= 0);
    const edgeHits = EDGE_MENU_TILES.filter(t => (t.label + ' ' + t.desc + ' analytics sector rotation rrg drawdown rs score fii dii deals ipo sme calendar filings').toLowerCase().indexOf(ql) >= 0);
    if (!hits.length && !mfHits.length && !edgeHits.length) return `<div class="menu-find-empty hint">No screen found for "${esc(q)}"</div>`;
    const routeHtml = hits.map(r => {
      const grp = menuGroupLabelOf(r.tab);
      const subLbl = MENU_GRID_LBL[r.tab] || MENU_SELF_TILE[r.tab] || r.label;
      return `<button type="button" class="nav-route nav-route-sheet${r.tab === tab ? ' nrg-active' : ''}" data-navroute="${esc(r.tab)}"><span class="nrg-icbox">${r.icon}</span><span class="nrg-glbl">${esc(subLbl)}${grp ? `<small class="nav-grp-hint">${esc(grp)}</small>` : ''}</span></button>`;
    }).join('');
    const mfHtml = mfHits.map(t => {
      return `<button type="button" class="nav-route nav-route-sheet" data-mfhub="${esc(t.key)}"><span class="nrg-icbox">${navIcon3d(t.icon)}</span><span class="nrg-glbl">${esc(t.label)}<small class="nav-grp-hint">Mutual Funds</small></span></button>`;
    }).join('');
    const edgeHtml = edgeHits.map(t => {
      return `<button type="button" class="nav-route nav-route-sheet" data-edgehub="${esc(t.key)}"><span class="nrg-icbox">${navIcon3d(t.icon)}</span><span class="nrg-glbl">${esc(t.label)}<small class="nav-grp-hint">Analytics</small></span></button>`;
    }).join('');
    return `<nav aria-label="Matching screens" class="nav-route-list nav-route-sheet nav-route-search nav-grid-4">${routeHtml}${mfHtml}${edgeHtml}</nav>`;
  }
  if (menuMode() !== 'simple') {
    return `<nav aria-label="Main navigation" class="nav-route-list nav-route-sheet nav-grid-4">${routes.map(r => {
      const lbl = MENU_GRID_LBL[r.tab] || r.label;
      return `<button type="button" class="nav-route nav-route-sheet${r.tab === tab ? ' nrg-active' : ''}" data-navroute="${esc(r.tab)}"><span class="nrg-icbox">${r.icon}</span><span class="nrg-glbl">${esc(lbl)}</span></button>`;
    }).join('')}</nav>`;
  }
  const byTab = {}; routes.forEach(r => { byTab[r.tab] = r; });
  let h = '<nav aria-label="Main navigation" class="nav-route-list nav-route-sheet nav-route-grouped nav-se-menu">';
  MENU_SIMPLE.forEach(mr => {
    const r = byTab[mr[0]]; if (!r) return;
    const kids = (MENU_SUBS[mr[0]] || []).filter(c => { return byTab[c[0]]; });
    const descHtml = MENU_DESC[mr[0]] ? '<small class="nrg-desc">' + esc(MENU_DESC[mr[0]]) + '</small>' : '';
    if (!kids.length) { h += navSheetSoloHtml(r, descHtml); return; }
    // 6.30: the group row is a switch, not a door. Every door is a tile inside, with the group's own screen first.
    const touched = Object.prototype.hasOwnProperty.call(menuOpenSubs, mr[0]);
    const open = touched ? !!menuOpenSubs[mr[0]] : true;
    const SELF_TILE = MENU_SELF_TILE;
    const tiles = kids.map(c => { return byTab[c[0]]; });
    if (SELF_TILE[mr[0]]) tiles.unshift(Object.assign({}, r, { label: SELF_TILE[mr[0]], sub: true }));
    const subHtml = navSheetSubHtml(tiles, SELF_TILE[mr[0]]);
    h += '<section class="nrg-card nrg-se-sec' + (open ? ' open' : '') + '">';
    h += `<button type="button" class="nav-route nav-route-sheet nav-route-group nrg-se-head${(open ? ' open' : '')}" data-navgrp="${esc(mr[0])}" aria-expanded="${open}" aria-controls="nrg-${esc(mr[0])}" aria-label="${(open ? 'Hide' : 'Show')} ${tiles.length} screens under ${esc(r.label)}"><span class="nrg-txt"><b>${esc(r.label)}</b>${descHtml}</span><small class="nrg-cnt">${tiles.length}</small><i class="cz-chev nav-grp-chev" data-open="${(open ? 1 : 0)}" aria-hidden="true"></i></button>`;
    h += `<div class="nrg-subs nrg-se-grid" id="nrg-${esc(mr[0])}"${(open ? '' : ' hidden')}>${subHtml}</div>`;
    h += '</section>';
    if (mr[0] === 'holdings') h += mfMenuSectionHtml();
    if (mr[0] === 'market') h += edgeMenuSectionHtml();
  });
  return h + '</nav>';
}
function openNavSheet() {
  closeDrawer(); closeOverflowMenu(false); closeNavFabMenu();
  openSheet('Navigate', body => {
    let q = '';
    const paintList = () => {
      const box = $('#navSheetList', body);
      if (box) box.innerHTML = navSheetHtml(q) + navThemeControlHtml();
    };
    body.innerHTML = `<div class="nav-find-wrap"><input id="navSheetFind" type="search" class="menu-find-inp" placeholder="Find a screen (MF, AMC, FD, news, ratio, API…)" aria-label="Find a screen"></div><div id="navSheetList"></div>`;
    paintList();
    const inp = $('#navSheetFind', body);
    if (inp) {
      inp.addEventListener('input', () => { q = inp.value || ''; paintList(); });
      inp.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          const first = $('[data-navroute], [data-mfhub], [data-edgehub]', body);
          if (first) {
            const mf = first.getAttribute('data-mfhub');
            if (mf) { closeTop(); mfHubOpen(mf); return; }
            const eh = first.getAttribute('data-edgehub');
            if (eh) { closeTop(); openEdgeHub(eh); return; }
            const d = first.getAttribute('data-navroute');
            if (d) { closeTop(); setTab(d); }
          }
        }
      });
    }
    const toggleCustomSec = (btn, secCls, gridId) => {
      const sec = btn.closest(secCls);
      const grid = $(gridId, body);
      const next = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', String(next));
      btn.classList.toggle('open', next);
      if (sec) sec.classList.toggle('open', next);
      const chev = $('.cz-chev', btn);
      if (chev) chev.setAttribute('data-open', next ? '1' : '0');
      if (grid) grid.hidden = !next;
    };
    body.onclick = e => {
      const mg = e.target.closest('[data-mfsec]');
      if (mg) { e.stopPropagation(); e.preventDefault(); toggleCustomSec(mg, '.nrg-mf-sec', '#nrg-mfhub'); return; }
      const eg = e.target.closest('[data-edgesec]');
      if (eg) { e.stopPropagation(); e.preventDefault(); toggleCustomSec(eg, '.nrg-edge-sec', '#nrg-edgehub'); return; }
      const mh = e.target.closest('[data-mfhub]');
      if (mh) { e.stopPropagation(); e.preventDefault(); const k = mh.getAttribute('data-mfhub'); closeTop(); mfHubOpen(k); return; }
      const eh = e.target.closest('[data-edgehub]');
      if (eh) { e.stopPropagation(); e.preventDefault(); const k = eh.getAttribute('data-edgehub'); closeTop(); openEdgeHub(k); return; }
      const g = e.target.closest('[data-navgrp]');
      if (g) { e.stopPropagation(); e.preventDefault(); menuToggleSub(g.getAttribute('data-navgrp'), g.getAttribute('aria-expanded') !== 'true'); paintList(); return; }
      const b = e.target.closest('[data-navroute]'); if (!b) return;
      const destination = b.getAttribute('data-navroute');
      closeTop(); setTab(destination);
    };
    body.onkeydown = e => {
      if (e.target && e.target.id === 'navSheetFind') return;
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const mg = e.target.closest('[data-mfsec]');
      if (mg) { e.stopPropagation(); e.preventDefault(); toggleCustomSec(mg, '.nrg-mf-sec', '#nrg-mfhub'); return; }
      const eg = e.target.closest('[data-edgesec]');
      if (eg) { e.stopPropagation(); e.preventDefault(); toggleCustomSec(eg, '.nrg-edge-sec', '#nrg-edgehub'); return; }
      const g = e.target.closest('[data-navgrp]'); if (!g) return;
      e.stopPropagation(); e.preventDefault(); menuToggleSub(g.getAttribute('data-navgrp'), g.getAttribute('aria-expanded') !== 'true'); paintList();
    };
  }, '', { size: 'form' });
}
function openNavFabMenu(on) {
  const menu = $('#navFabMenu');
  const button = $('#navFab');
  if (!menu || !button) return;
  on = on === undefined ? menu.hidden : !!on;
  if (on) {
    fabOpen(false); closeDrawer(); closeOverflowMenu(false); spClose();
    menu.innerHTML = navigationRoutes().map(r => { return navRouteHtml(r, 'fab'); }).join('') + navThemeControlHtml();
  }
  menu.hidden = !on;
  button.setAttribute('aria-expanded', String(on));
}
function closeNavFabMenu() { openNavFabMenu(false); }
function openPrimaryNav() {
  if (isWide()) return toggleSideRail();
  const style = menuLayout();
  if (style === 'side' || style === 'grid') return openDrawer();
  if (style === 'tabs') return openNavSheet();
  if (style === 'fab') return openNavFabMenu();
  if (style === 'sheet' || style === 'rail' || style === 'rudder') return openNavSheet();
  openOverflowMenu();
}
// 2.7: "Viewing" is organised by asset type (Stocks, Mutual funds, FDs, Other) in serial order. Under each section
// the main names (persons) in the user's order, expandable to their sub-folders. Tap a main name = whole person,
// a sub-folder = only that folder; the asset filter follows the section. Long-press (or ✎) = rename / organise.
var DS_SECS = [['stock', '📈', 'Stocks', 'stocks'], ['mf', '🧺', 'Mutual funds', 'mfs'], ['fd', '🏦', 'FDs', 'fds'], ['other', '💼', 'Other assets', '']];
var drawerExp = {}, drawerEdit = false;
function folderTypes() {
  const t = {};
  S.holdings.forEach(h => { const k = h.type === 'stock' || h.type === 'mf' || h.type === 'fd' ? h.type : 'other'; (t[h.memberId] = t[h.memberId] || {})[k] = (t[h.memberId][k] || 0) + 1; });
  S.members.forEach(m => { if (!t[m.id]) { t[m.id] = {}; t[m.id][m.kind === 'mf' ? 'mf' : (m.kind === 'fd' ? 'fd' : (m.kind === 'other' ? 'other' : 'stock'))] = 0; } });
  return t;
}
function shortFolderName(m, p) {
  let n = m.name || '';
  const pn = p ? p.name : '';
  if (pn && n.toLowerCase().indexOf(pn.toLowerCase()) === 0) { const rest = n.slice(pn.length).replace(/^[\s·:\-|]+/, ''); if (rest) n = rest; }
  const parts = n.split(/\s+·\s+/);if (parts.length === 2 && C.personKey(parts[0]).slice(-C.personKey(parts[1]).length) === C.personKey(parts[1])) n = parts[0];
  return n;
}
function renderDrawerScope() {
  renderSideUser();
  const box = $('#drawerScope');if (!box) return;
  const ft = folderTypes();
  const sugg = organiseSuggestions().length;
  const DS_TAG = { stock: 'Stocks', mf: 'MF', fd: 'FD', other: 'Other' };
  let x = `<div class="ds-top"><div class="ds-label">Viewing · Family folders</div><button type="button" class="ds-edit${(drawerEdit ? ' on' : '')}" id="dsEdit" aria-pressed="${drawerEdit}">${(drawerEdit ? '✓ Done' : '✎ Edit')}</button></div>`;
  x += `<div class="ds-chips"><button type="button" class="ds-chip${(!isScoped() && !clsFilter ? ' on' : '')}" data-scope="" data-cls="">👪 Whole family</button></div>`;
  if (sugg) x += `<button type="button" class="ds-org" id="dsOrg">✨ Organise into main names <b>${sugg}</b></button>`;
  if (drawerEdit) x += '<div class="ds-hint">Tap ✎ to rename, add a sub-folder, move under a main name or change the order. Long-press works too.</div>';
  let personRows = '';
  (S.persons || []).forEach(p => {
    const fs = personFolders(p.id);
    if (!fs.length) return;
    const pCnt = { stock: 0, mf: 0, fd: 0, other: 0 };
    let pTotal = 0;
    fs.forEach(m => {
      const mt = ft[m.id] || {};
      Object.keys(mt).forEach(k => { pCnt[k] = (pCnt[k] || 0) + (+mt[k] || 0); pTotal += (+mt[k] || 0); });
    });
    const metaParts = ['stock', 'mf', 'fd', 'other'].filter(k => pCnt[k] > 0).map(k => DS_TAG[k] + ' ' + pCnt[k]);
    const metaTxt = metaParts.length ? metaParts.join(' · ') : (fs.length + (fs.length === 1 ? ' account' : ' accounts'));
    const key = 'person:' + p.id;
    const onP = personFilter === p.id;
    const subOn = memberFilter && fs.some(m => { return m.id === memberFilter; });
    const canExp = fs.length > 1 || (fs[0] && folderLabel(fs[0], p) !== 'Main account') || metaParts.length > 1;
    const open = canExp && (drawerExp[key] || subOn || drawerEdit);
    personRows += `<div class="ds-p ds-person-card${(open ? ' open' : '')}"><div class="ds-prow"><button type="button" class="ds-row ds-main${(onP ? ' on' : '')}" data-scope="p:${esc(p.id)}" data-cls="" data-lp="p:${esc(p.id)}"><i class="dot" style="background:${esc(p.color || '#999')}"></i><span class="ds-txt"><span class="ds-n">${esc(p.name)}</span><small class="ds-meta">${esc(metaTxt)}</small></span>${(pTotal > 0 ? `<small class="ds-cnt">${pTotal}</small>` : '')}</button>${(canExp ? `<button type="button" class="ds-exp" data-exp="${esc(key)}" aria-label="${(open ? 'Hide' : 'Show')} accounts of ${esc(p.name)}" aria-expanded="${!!open}"><i class="cz-chev ds-chev" data-open="${(open ? 1 : 0)}" aria-hidden="true"></i></button>` : '')}${(drawerEdit ? `<button type="button" class="ds-pen" data-act="p:${esc(p.id)}" aria-label="Edit ${esc(p.name)}">✎</button>` : '')}</div>`;
    if (open) {
      let subBody = '';
      if (metaParts.length > 1) {
        subBody += `<div class="ds-p-cls">${['stock', 'mf', 'fd', 'other'].filter(k => pCnt[k] > 0).map(k => `<button type="button" class="ds-p-chip${(personFilter === p.id && clsFilter === k ? ' on' : '')}" data-scope="p:${esc(p.id)}" data-cls="${k}">${DS_TAG[k]} <b>${pCnt[k]}</b></button>`).join('')}</div>`;
      }
      subBody += fs.map(m => {
        const mt = ft[m.id] || {};
        let fTotal = 0;
        const fKinds = [];
        ['stock', 'mf', 'fd', 'other'].forEach(k => { if (mt[k] > 0) { fTotal += mt[k]; fKinds.push(DS_TAG[k]); } });
        if (!fKinds.length) {
          Object.keys(mt).forEach(k => { if (DS_TAG[k]) fKinds.push(DS_TAG[k]); });
        }
        const bk = m.broker && C.personKey(brokerShort(m.broker)) !== C.personKey(folderLabel(m, p)) ? brokerShort(m.broker) : '';
        const tag = [bk, fKinds.join('/')].filter(Boolean).join(' · ');
        return `<div class="ds-prow"><button type="button" class="ds-row ds-subf${(memberFilter === m.id ? ' on' : '')}" data-scope="f:${esc(m.id)}" data-cls="" data-lp="f:${esc(m.id)}"><span class="ds-tree">└</span><span class="ds-n">${esc(folderLabel(m, p))}</span>${(tag ? `<small class="ds-bk">${esc(tag)}</small>` : '')}${(fTotal > 0 ? `<small class="ds-cnt">${fTotal}</small>` : '')}</button>${(drawerEdit ? `<button type="button" class="ds-pen" data-act="f:${esc(m.id)}" aria-label="Edit folder ${esc(m.name)}">✎</button>` : '')}</div>`;
      }).join('');
      if (drawerEdit) subBody += `<button type="button" class="ds-addsub" data-addsub="${esc(p.id)}">+ Sub-folder</button>`;
      personRows += `<div class="ds-subs">${subBody}</div>`;
    }
    personRows += '</div>';
  });
  if (personRows) x += `<div class="ds-sec ds-people">${personRows}</div>`;
  // 2.7.1: main names without any sub-folder (new profiles, or every folder moved away) were invisible here
  const bare = (S.persons || []).filter(p => { return !personFolders(p.id).length; });
  if (bare.length) x += `<div class="ds-sec"><div class="ds-sec-h"><span>👤</span>No sub-folders yet</div>${bare.map(p => { return `<div class="ds-prow"><button type="button" class="ds-row ds-main ds-bare" data-bare="${esc(p.id)}" data-lp="p:${esc(p.id)}"><i class="dot" style="background:${esc(p.color || '#999')}"></i><span class="ds-n">${esc(p.name)}</span><small class="ds-cnt">+ add</small></button></div>`; }).join('')}</div>`;
  const orphH = S.holdings.filter(h => { return !member(h.memberId); }).length;
  if (orphH) x += `<button type="button" class="ds-org ds-warn" id="dsOrph">⚠ ${orphH} holding${(orphH > 1 ? 's' : '')} without a folder <b>Fix</b></button>`;
  const orphan = S.members.filter(m => { return !person(m.personId); });
  if (orphan.length) x += `<div class="ds-sec"><div class="ds-sec-h">📁 No main name</div>${orphan.map(m => { return `<div class="ds-prow"><button type="button" class="ds-row ds-subf" data-scope="f:${esc(m.id)}" data-cls="" data-lp="f:${esc(m.id)}"><span class="ds-n">${esc(m.name)}</span></button></div>`; }).join('')}</div>`;
  x += `<div class="ds-label ds-label2">Asset type</div><div class="ds-chips ds-cls">${viewClsList().map(c => { return `<button type="button" class="ds-chip${(clsFilter === c[0] ? ' on' : '')}" data-vcls="${c[0]}">${(c[0] ? c[1] : '🧩 All')}</button>`; }).join('')}</div>`;
  const nIss = issueCount();
  const nRec = typeof recordIssueCount === 'function' ? recordIssueCount() : 0;
  let nNt = 0; try { nNt = notTradingList({}).length; } catch (e) { }
  x += `<div class="ds-label ds-label2">Tools</div><div class="ds-tools ds-tools-grid"><button type="button" class="ds-tool" id="dsCheck"><span>🩺 Check accounts</span>${(nIss ? `<b>${nIss}</b>` : '')}</button><button type="button" class="ds-tool" id="dsFix"><span>🛠️ Fix records</span>${(nRec ? `<b>${nRec}</b>` : '')}</button><button type="button" class="ds-tool" id="dsManage"><span>👥 Manage profiles</span></button><button type="button" class="ds-tool" id="dsNotTrading"><span>💤 Not trading</span>${(nNt ? `<b>${nNt}</b>` : '')}</button></div>`;
  box.innerHTML = x;
  let lpFired = false;
  $$('[data-scope]', box).forEach(b => {
    b.onclick = () => {
      if (lpFired) { lpFired = false; return; }
      const v = b.getAttribute('data-scope');
      const c = b.getAttribute('data-cls') || '';
      const sec = DS_SECS.filter(s => { return s[0] === c; })[0];
      clsFilter = c;
      if (!v) { clsFilter = ''; setScope('', ''); }
      else if (oneClassTab(tab) && sec && sec[3]) { memberFilter = v.indexOf('f:') === 0 ? v.slice(2) : ''; personFilter = v.indexOf('p:') === 0 ? v.slice(2) : ''; holdLimit = 150; if (tab !== sec[3]) setTab(sec[3]); else render(); renderDrawerScope(); }
      else applyScopeValue(v);
      if (drawerIsOverlay()) closeDrawer();
    };
  });
  $$('[data-lp]', box).forEach(b => {
    let t = null;
    const start = () => { clearTimeout(t); t = setTimeout(() => { lpFired = true; scopeActions(b.getAttribute('data-lp')); if (navigator.vibrate) try { navigator.vibrate(15); } catch (e) { } }, 550); };
    const stop = () => { clearTimeout(t); };
    b.addEventListener('touchstart', start, { passive: true }); b.addEventListener('touchend', stop); b.addEventListener('touchmove', stop, { passive: true });
    b.addEventListener('mousedown', start); b.addEventListener('mouseup', stop); b.addEventListener('mouseleave', stop);
    b.addEventListener('contextmenu', e => { e.preventDefault(); clearTimeout(t); lpFired = false; scopeActions(b.getAttribute('data-lp')); });
  });
  $$('[data-act]', box).forEach(b => { b.onclick = () => { scopeActions(b.getAttribute('data-act')); }; });
  $$('[data-exp]', box).forEach(b => { b.onclick = () => { const k = b.getAttribute('data-exp'); drawerExp[k] = !b.closest('.ds-p').classList.contains('open'); renderDrawerScope(); }; });
  $$('[data-addsub]', box).forEach(b => { b.onclick = () => { memberForm(null, null, b.getAttribute('data-addsub')); }; });
  $('#dsEdit', box).onclick = () => { drawerEdit = !drawerEdit; renderDrawerScope(); };
  if ($('#dsOrg', box)) $('#dsOrg', box).onclick = () => { openOrganise(); };
  $('#dsCheck', box).onclick = () => { if (drawerIsOverlay()) closeDrawer(); openAccountsCheck(); };
  $('#dsFix', box).onclick = () => { if (drawerIsOverlay()) closeDrawer(); openRecordCheck(); };
  $('#dsManage', box).onclick = () => { if (drawerIsOverlay()) closeDrawer(); openManageProfiles(); };
  $('#dsNotTrading', box).onclick = () => { if (drawerIsOverlay()) closeDrawer(); openNotTrading(); };
  if ($('#dsOrph', box)) $('#dsOrph', box).onclick = () => { if (drawerIsOverlay()) closeDrawer(); openAccountsCheck(); };
  $$('[data-bare]', box).forEach(b => { b.onclick = () => { if (lpFired) { lpFired = false; return; } addSubFolderQuick(b.getAttribute('data-bare')); }; });
  $$('[data-vcls]', box).forEach(b => { b.onclick = () => { const c = b.getAttribute('data-vcls'); if (oneClassTab(tab) && c) { clsFilter = c; setTab('dashboard'); renderDrawerScope(); } else setClsFilter(c); if (drawerIsOverlay()) closeDrawer(); }; });
}
var AN_SECTIONS = [['sector', '🏭 Sector-wise'], ['cfo', '💵 CFO / Profit'], ['industry', '🔧 Industry'], ['mcap', '📏 Market cap'], ['conc', '🎯 Concentration'], ['mix', '🧩 Asset mix'], ['fd', '🏦 FD ladder'], ['income', '💰 Income'], ['tax', '🧾 Tax view']];

// ================= 2.8.0: "+" button on every screen with a small chooser =================
var FAB_ITEMS = [['stock', '📈', 'Add stock', 'NSE / BSE · long or short'], ['mf', '🧺', 'Add mutual fund', 'Search by scheme name'], ['fd', '🏦', 'Add FD', 'Type it in or scan the receipt'], ['sgb', '🪙', 'Add SGB', 'Sovereign Gold Bond · interest & live price'], ['bond', '📜', 'Add bond', 'Bond, NCD, G-sec, T-bill'], ['other', '💼', 'Other asset', 'PPF, EPF, NPS, gold, property, crypto'], ['sep'], ['import', '⬇️', 'Import statement', 'Broker / CAS file, PDF or text']];
function fabMenuHtml() {
  return FAB_ITEMS.map(f => { return f[0] === 'sep' ? '<div class="fm-sep"></div>' : `<button type="button" role="menuitem" data-fab="${f[0]}"><span class="fm-ic">${f[1]}</span><span>${esc(f[2])}<small>${esc(f[3])}</small></span></button>`; }).join('');
}
function fabOpen(on) {
  const b = document.body; on = on === undefined ? !b.classList.contains('fab-open') : !!on;
  if (on) { const m = $('#fabMenu'); if (m && !m.innerHTML) m.innerHTML = fabMenuHtml(); measureBottomNav(); closeOverflowMenu(false); closeNavFabMenu(); spClose(); } // 7.153: one menu open at a time
  b.classList.toggle('fab-open', on);
  const g = $('#gFab'); if (g) g.setAttribute('aria-expanded', String(on));
}
function fabPick(k) {
  fabOpen(false);
  if (k === 'import') return setTab('import');
  if (k === 'other') return picker('Add other asset', OTHER_TYPES.map(o => { return { label: (CLASS_ICON[o[0]] || '💼') + '  ' + o[1], value: o[0] }; }), v => {
    openForm('other', { id: C.uid(), type: 'other', subtype: v, memberId: defaultFolderId(), source: 'Manual' }, { isNew: true, title: `Add ${(OTHER_TYPES.filter(o => { return o[0] === v; })[0] || [0, 'investment'])[1]}` });
  });
  openForm(k, null);
}
function syncFab() { const g = $('#gFab'); if (g) g.hidden = !!appLocked; if (appLocked) fabOpen(false); }
// the + sits just above the bottom bar (Cards / grid layout): measure its real height per theme
function measureBottomNav() {
  const bn = $('#bottomNav');if (!bn || bn.hidden) return;
  const h = bn.getBoundingClientRect().height;
  const cs = getComputedStyle(bn);
  const off = parseFloat(cs.bottom) || 0;
  if (h > 0) document.documentElement.style.setProperty('--bn-h', Math.round(h + off) + 'px');
}
function bindFab() {
  const g = $('#gFab'); if (!g) return;
  g.onclick = e => { e.stopPropagation(); fabOpen(); };
  const sc = $('#fabScrim'); if (sc) sc.onclick = () => { fabOpen(false); };
  const m = $('#fabMenu'); if (m) m.onclick = e => { const b = e.target.closest('[data-fab]'); if (b) fabPick(b.getAttribute('data-fab')); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('fab-open')) fabOpen(false); });
  window.addEventListener('resize', () => { clearTimeout(bindFab._t); bindFab._t = setTimeout(measureBottomNav, 150); });
}
function closeOverflowMenu(restoreFocus) {
  const menu = $('#overflowMenu');
  const button = $('#moreBtn');
  if (!menu || menu.hidden) return;
  menu.hidden = true;
  if (button) {
    button.setAttribute('aria-expanded', 'false');
    if (restoreFocus) button.focus();
  }
}
function openOverflowMenu(on) {
  const menu = $('#overflowMenu');
  const button = $('#moreBtn');
  if (!menu || !button) return;
  on = on === undefined ? menu.hidden : !!on;
  if (on) { fabOpen(false); closeDrawer(); closeNavFabMenu(); spClose(); }
  menu.hidden = !on;
  button.setAttribute('aria-expanded', String(on));
  if (on) {
    const first = $('[role="menuitem"]', menu);
    if (first) first.focus();
  }
}
function pickOverflowAction(action) {
  closeOverflowMenu(false);
  if (action === 'search') return openGlobalSearch();
  if (action === 'reports' || action === 'settings') return setTab(action);
  if (action === 'add') return fabOpen(true);
  if (action === 'refresh') {
    if (tab === 'news') { CACHE.news = {}; renderNews($('#main')); }
    return refreshAll({ force: true });
  }
}
function bindOverflowMenu() {
  const button = $('#moreBtn');
  const menu = $('#overflowMenu');
  if (!button || !menu) return;
  const actions = menu.innerHTML;
  menu.innerHTML = `<div class="nav-route-list nav-route-overflow">${navigationRoutes().map(r => { return navRouteHtml(r, 'overflow'); }).join('')}</div>${navThemeControlHtml()}<div class="overflow-divider"></div>${actions}`;
  button.onclick = () => { openOverflowMenu(); };
  menu.onclick = e => {
    const route = e.target.closest('[data-navroute]');
    if (route) { const destination = route.getAttribute('data-navroute'); closeOverflowMenu(false); setTab(destination); return; }
    const item = e.target.closest('[data-overflow]');
    if (item) pickOverflowAction(item.getAttribute('data-overflow'));
  };
  menu.onkeydown = e => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const items = $$('[role="menuitem"]', menu);
    const current = items.indexOf(document.activeElement);
    if (!items.length) return;
    e.preventDefault();
    items[(current + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
  };
  document.addEventListener('click', e => {
    const themeButton = e.target && e.target.closest && e.target.closest('[data-navtheme]');
    if (themeButton) { e.preventDefault(); e.stopPropagation(); toggleNavTheme(); return; }
  });
  document.addEventListener('click', e => {
    if (!menu.hidden && !e.target.closest('#overflowMenu') && !e.target.closest('#moreBtn')) closeOverflowMenu(false);
    if (!$('#navFabMenu').hidden && !e.target.closest('#navFabMenu') && !e.target.closest('#navFab')) closeNavFabMenu();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeNavFabMenu(); });
}

// ================= 2.7.9: side panel ("Shortcuts"): 5 slots on the right edge =================
// Destinations come from the drawer menu (#tabbar) plus the menu actions below, so the list follows the menu.
var SP_SLOTS = 5;
var SP_ACTIONS = [['act:check', '🩺', 'Check accounts', 'Accounts'], ['act:nottrading', '💤', 'Not trading', 'Not trading'], ['act:newlist', '🆕', 'New listings', 'New listings'], ['act:manage', '👥', 'Manage profiles', 'Profiles']];
var SET_DEST = { check: 'act:check', manage: 'act:manage', nottrading: 'act:nottrading', newlist: 'act:newlist' };
function navDests() {
  const icon = { dashboard: ['🏠', 'Home'] };
  QUICK_TILES.forEach(q => { icon[q[0]] = [q[1], q[2]]; });
  syncDebtNav();
  const out = $$('#tabbar button[data-tab]').filter(b => { return !b.hidden; }).map(b => {
    const t = b.getAttribute('data-tab');
    const sp = b.querySelector('span');
    const lbl = sp ? sp.textContent.trim() : t;
    const ic = icon[t] || ['•', lbl];
    return { id: `tab:${t}`, icon: ic[0], label: lbl, short: ic[1] };
  });
  SP_ACTIONS.forEach(a => { out.push({ id: a[0], icon: a[1], label: a[2], short: a[3] }); });
  out.push({ id: 'act:search', icon: '🔍', label: 'Search everything', short: 'Search' });
  return out.concat(reportDests());
}
function destById(id) { return navDests().filter(d => { return d.id === id; })[0]; }
function goDest(id) {
  while (sheetStack.length) closeTop();
  if (drawerIsOverlay()) closeDrawer();
  document.body.classList.remove('sp-open');
  if (/^tab:/.test(id)) return setTab(id.slice(4));
  if (id === 'act:check') return openAccountsCheck();
  if (id === 'act:manage') return openManageProfiles();
  if (id === 'act:nottrading') return openNotTrading();
  if (id === 'act:newlist') { rpSec = 'newlist'; return setTab('reports'); }
  if (id === 'act:search') return openGlobalSearch();
  if (/^rp:/.test(id) && isSigSec(id.slice(3))) { sigSec = id.slice(3); if (tab === 'signals') { render(); renderDrawerReports(); return; } return setTab('signals'); }
  if (/^rp:/.test(id)) { rpSec = id.slice(3); if (tab === 'reports') { render(); renderDrawerReports(); return; } return setTab('reports'); }
  if (/^an:/.test(id)) { anSec = id.slice(3); if (tab === 'analysis') { render(); renderDrawerReports(); return; } return setTab('analysis'); }
}
// 2.11.0: side menu › "All reports": every report and analysis view, each with a pin for the side panel
function renderDrawerReports() {
  const rb = $('#tabbar button[data-tab="reports"]');if (!rb) return;
  let box = $('#drawerRp');
  if (!box) { box = document.createElement('div'); box.id = 'drawerRp'; box.className = 'drawer-rp'; rb.insertAdjacentElement('afterend', box); }
  const open = !!S.settings.drawerRpOpen;
  const ds = reportDests();
  const sp = spItems();
  let x = '<button type="button" class="drawer-rp-h" id="drawerRpH" aria-expanded="' + open + '" aria-controls="drawerRpList"><span class="drp-ic">📑</span><span class="grow">All reports<small>Movers, volume +' + (ds.length - 3) + '</small></span><i class="cz-chev drp-car" data-open="' + (open ? 1 : 0) + '" aria-hidden="true"></i></button>';
  if (open) {
    let grp = '';
    x += `<div class="drawer-rp-list" id="drawerRpList">${ds.map(d => {
      const head = d.group !== grp ? `<div class="drp-g">${esc(d.group)}</div>` : '';grp = d.group;
      const on = (tab === 'reports' && d.id === `rp:${rpSec}`) || (tab === 'signals' && d.id === `rp:${sigSec}`) || (tab === 'analysis' && d.id === `an:${anSec}`);
      const pin = sp.indexOf(d.id) >= 0;
      return head + '<div class="drp-row' + (on ? ' on' : '') + '"><button type="button" class="drp-go" data-rpgo="' + esc(d.id) + '"><span class="drp-i">' + d.icon + '</span><span class="grow">' + esc(d.label) + '</span></button><button type="button" class="drp-pin' + (pin ? ' on' : '') + '" data-rppin="' + esc(d.id) + '" aria-pressed="' + pin + '" title="' + (pin ? 'In the side panel' : 'Add to side panel') + '" aria-label="' + (pin ? esc(d.label) + ' is in the side panel' : `Add ${esc(d.label)} to the side panel`) + '">📌</button></div>';
    }).join('')}</div>`;
  }
  box.innerHTML = x;
  $('#drawerRpH', box).onclick = () => { S.settings.drawerRpOpen = !open; save(); renderDrawerReports(); };
  $$('[data-rpgo]', box).forEach(b => { b.onclick = () => { goDest(b.getAttribute('data-rpgo')); renderDrawerReports(); }; });
  $$('[data-rppin]', box).forEach(b => { b.onclick = e => { e.stopPropagation(); const id = b.getAttribute('data-rppin'); if (spItems().indexOf(id) >= 0) toast('Already in the side panel · long-press its slot to remove'); else pinToPanel(id); renderDrawerReports(); }; });
}

// 2.11.0: one search over stocks, funds, FDs, other assets, people, sub-folders, screens and reports
function searchDests() {
  const out = navDests().filter(d => { return !/^(rp|an):/.test(d.id) && d.id !== 'act:search'; }).map(d => { return { id: d.id, icon: d.icon, label: d.label, kind: 'screen' }; });
  return out.concat(reportDests());
}
let gsRecent = [];
let gsEngine = 'all';
function openGlobalSearch(q0, eng0) {
  // 2.12.0: js/gsearch.js is fetched on first use; 2.13.0: js/market.js adds the extra engines
  if (!window.GSearch) { need('gsearch').then(() => { openGlobalSearch(q0, eng0); }, e => { toast(`Search could not load: ${e.message}`); }); return; }
  if (!window.Market) { need('market').then(() => { window.Market.init(window.DP); openGlobalSearch(q0, eng0); }, e => { toast(`Search engines could not load: ${e.message}`); }); return; }
  if (drawerIsOverlay()) closeDrawer();
  document.body.classList.remove('sp-open'); if (S.settings.sidePanel) renderSidePanel();
  if (eng0) gsEngine = eng0;
  const idx = GSearch.build(S, { dests: searchDests(), folderLabel(m) { return folderLabel(m); }, platform(h, m) { return C.mfPlatform(h, m); } });
  openSheet('Search', (body, entry) => {
    const ENG = window.Market.ENGINES;
    body.innerHTML = `<div class="gs-box"><span class="gs-mag" aria-hidden="true">🔍</span><input type="search" id="gsq" class="gs-q" placeholder="Stocks, funds, FDs, people, reports…" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" aria-label="Search everything" value="${esc(q0 || '')}"></div><div class="gs-eng" id="gse" role="tablist" aria-label="Where to search">${ENG.map(e => `<button type="button" role="tab" class="gs-e" data-eng="${e[0]}"><span aria-hidden="true">${e[2]}</span> ${esc(e[1])}</button>`).join('')}</div><div id="gsr" class="gs-res"></div>`;
    const q = $('#gsq', body);
    // 5.01: speak to search (Hindi or English), where the phone's browser supports it. Nothing is recorded or sent by the app.
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR && q.parentNode) {
      const mic = document.createElement('button'); mic.type = 'button'; mic.className = 'gs-mic'; mic.textContent = '🎤'; mic.title = 'Speak to search'; mic.setAttribute('aria-label', 'Speak to search');
      let rec = null;
      mic.onclick = () => {
        if (rec) { try { rec.stop(); } catch (e) { } return; }
        rec = new SR(); rec.lang = (localStorage.getItem('fp_voice_lang') === 'en' ? 'en-IN' : 'hi-IN'); rec.interimResults = false; rec.maxAlternatives = 1;
        mic.classList.add('on');
        rec.onresult = e => { const t = e.results[0] && e.results[0][0] && e.results[0][0].transcript; if (t) { q.value = t.replace(/[.।]$/, ''); q.dispatchEvent(new Event('input', { bubbles: true })); } };
        rec.onerror = e => { if (e.error === 'not-allowed') toast('Allow the microphone for this site to use voice search'); else if (e.error === 'language-not-supported') toast('Voice language not supported on this phone'); };
        rec.onend = () => { rec = null; mic.classList.remove('on'); };
        try { rec.start(); } catch (e) { rec = null; mic.classList.remove('on'); }
      };
      mic.oncontextmenu = e => { e.preventDefault(); const en = localStorage.getItem('fp_voice_lang') === 'en'; localStorage.setItem('fp_voice_lang', en ? 'hi' : 'en'); toast(en ? 'Voice: Hindi' : 'Voice: English'); };
      q.parentNode.appendChild(mic);
    }
    const res = $('#gsr', body);
    let cur = [];
    let liveItems = [];
    let seq = 0;
    let deb = 0;
    const PH = { all: 'Stocks, funds, FDs, people, reports…', live: 'Any stock, index or ETF: NSE, BSE, world…', mf: 'Mutual fund name or AMC…', news: 'News about a company or topic…', web: 'Search Google, Screener, Moneycontrol…' };
    function item(e, i) { return `<button type="button" class="gs-item" data-gi="${i}"><span class="gs-ic">${e.icon}</span><span class="grow"><b>${esc(e.label)}</b><small>${esc(e.sub || '')}</small></span><span class="gs-k">${esc(GSearch.KIND_LABEL[e.kind].replace(/ &.*$/, ''))}</span></button>`; }
    function xitem(e, i) { return `<button type="button" class="gs-item" data-xi="${i}"${e.sym ? ` data-lq="${esc(e.sym)}"` : ''}><span class="gs-ic">${e.icon}</span><span class="grow"><b>${esc(e.label)}</b><small>${esc(e.sub || '')}</small></span>${e.sym ? '<span class="gs-px"><b class="lq-p"></b><small class="lq-c"></small></span>' : `<span class="gs-k">${esc(e.tag || '')}</span>`}</button>`; }
    function syncEng() {
      $$('#gse [data-eng]', body).forEach(b => { const on = b.getAttribute('data-eng') === gsEngine; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
      q.placeholder = PH[gsEngine] || PH.all;
    }
    function elsewhere(v) {
      return `<div class="gs-h">Search elsewhere for “${esc(v)}”</div><div class="chips gs-else">${ENG.filter(e => e[0] !== 'all').map(e => `<button type="button" class="chip" data-else="${e[0]}">${e[2]} ${esc(e[1])}</button>`).join('')}</div>`;
    }
    function bindCommon() {
      $$('[data-gi]', res).forEach(b => { b.onclick = () => { pick(cur[+b.getAttribute('data-gi')]); }; });
      $$('[data-gsr]', res).forEach(b => { b.onclick = () => { q.value = b.getAttribute('data-gsr'); draw(); q.focus(); }; });
      $$('[data-else]', res).forEach(b => { b.onclick = () => { gsEngine = b.getAttribute('data-else'); syncEng(); draw(); }; });
      $$('[data-xi]', res).forEach(b => { b.onclick = () => { const e = liveItems[+b.getAttribute('data-xi')]; if (e && e.act) { remember(); e.act(); } }; });
    }
    function remember() { const v = q.value.trim(); if (v) gsRecent = [v].concat(gsRecent.filter(r => r.toLowerCase() !== v.toLowerCase())).slice(0, 6); }
    function drawLocal() {
      const v = q.value.trim();
      if (!v) {
        const quick = ['rp:w52', 'rp:movers', 'rp:volume', 'rp:mfbroker', 'tab:market', 'tab:mfs', 'tab:fds', 'act:check', 'tab:downloads'].map(id => idx.filter(e => e.id === id)[0]).filter(Boolean);
        cur = quick;
        res.innerHTML = `${gsRecent.length ? `<div class="gs-h">Recent</div><div class="chips">${gsRecent.map(r => `<button type="button" class="chip" data-gsr="${esc(r)}">${esc(r)}</button>`).join('')}</div>` : ''}<div class="gs-h">Quick open</div>${quick.map(item).join('')}<p class="hint">Type a stock (TCS, Reliance), a fund or folio, an FD bank or number, a person, a broker, a DP ID or a report (52-week, volume, movers). Use the tabs above to search live stocks, all mutual funds, news or other websites.</p>`;
      } else {
        cur = GSearch.query(idx, v, 80);
        res.innerHTML = (cur.length ? GSearch.group(cur).map(g => `<div class="gs-h">${esc(g.label)} <span class="muted">${g.items.length}</span></div>${g.items.map(e => item(e, cur.indexOf(e))).join('')}`).join('') : `<div class="empty"><div class="em">🔎</div>Nothing in your portfolio for “${esc(v)}”.</div>`) + elsewhere(v);
      }
      bindCommon();
    }
    function drawRemote() {
      const v = q.value.trim();
      if (!v) { res.innerHTML = `<div class="empty"><div class="em">${gsEngine === 'live' ? '📈' : (gsEngine === 'mf' ? '🧺' : (gsEngine === 'news' ? '📰' : '🌐'))}</div>${esc(PH[gsEngine])}</div>`; return; }
      const my = ++seq;
      res.innerHTML = '<div class="gs-wait"><i></i><i></i><i></i></div>';
      clearTimeout(deb);
      deb = setTimeout(() => {
        window.Market.search(gsEngine, v).then(r => {
          if (my !== seq || !document.body.contains(res)) return;
          liveItems = r.items;
          res.innerHTML = (r.items.length ? r.items.map(xitem).join('') + (r.note ? `<p class="hint">${esc(r.note)}</p>` : '') : `<div class="empty"><div class="em">🔎</div>No ${esc(ENG.filter(e => e[0] === gsEngine)[0][1].toLowerCase())} results for “${esc(v)}”.</div>`) + (gsEngine === 'web' ? '' : `<div class="gs-h">Try another source</div><div class="chips gs-else">${ENG.filter(e => e[0] !== 'all' && e[0] !== gsEngine).map(e => `<button type="button" class="chip" data-else="${e[0]}">${e[2]} ${esc(e[1])}</button>`).join('')}</div>`);
          bindCommon(); window.Market.paint();
        }, e => {
          if (my !== seq || !document.body.contains(res)) return;
          res.innerHTML = `<div class="empty"><div class="em">📡</div>Could not reach the ${esc(ENG.filter(x => x[0] === gsEngine)[0][1])} source: ${esc(e.message)}.<br><button type="button" class="btn sm ghost" id="gsRetry" style="margin-top:10px">Try again</button></div>`;
          const rb = $('#gsRetry', res); if (rb) rb.onclick = () => { drawRemote(); };
        });
      }, 320);
    }
    function draw() { if (gsEngine === 'all') drawLocal(); else drawRemote(); }
    function pick(e) {
      if (!e) return;
      remember();
      openSearchHit(e);
    }
    $$('#gse [data-eng]', body).forEach(b => { b.onclick = () => { gsEngine = b.getAttribute('data-eng'); syncEng(); draw(); q.focus(); }; });
    q.oninput = draw;
    q.onkeydown = e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const v = q.value.trim(); if (!v) return;
      if (gsEngine === 'all') {
        const top = GSearch.query(idx, v, 1)[0];
        if (top) pick(top); else { gsEngine = 'live'; syncEng(); draw(); }
      } else {
        const first = $('[data-xi]', res); if (first) first.click();
      }
    };
    syncEng(); draw();
    setTimeout(() => { try { q.focus(); } catch (er) { } }, 80);
  }, '', { size: 'wide' });
}
function openSearchHit(e) {
  while (sheetStack.length) closeTop();
  if (e.kind === 'screen' || e.kind === 'report') return goDest(e.id);
  if (e.kind === 'person') return openPerson(e.id);
  if (e.kind === 'folder') { setScope('folder', e.id); return setTab('holdings'); }
  const h = S.holdings.filter(x => { return x.id === e.id; })[0]; if (!h) return;
  if (h.type === 'fd') { setTab('fds'); return openForm('fd', h); }
  if (C.isDebt(h)) { setTab(DEBT[h.subtype].tab); return openDebtForm(h.subtype, h); }
  openHolding(e.id);
}
function spItems() {
  const l = Array.isArray(S.settings.sidePanelItems) ? S.settings.sidePanelItems.slice(0, SP_SLOTS) : [];
  while (l.length < SP_SLOTS) l.push(null);
  return l.map(id => { return id && destById(id) ? id : null; });
}
function spSet(i, id) { const l = spItems(); l[i] = id || null; S.settings.sidePanelItems = l; save(); renderSidePanel(); refreshSheets(); if ($('#drawerRp')) renderDrawerReports(); }
function pinToPanel(id) {
  const l = spItems();
  const d = destById(id);
  if (!d) return;
  if (l.indexOf(id) >= 0) return toast(d.label + ' is already in the side panel');
  const i = l.indexOf(null);if (i < 0) return toast('Side panel is full (5 slots): long-press a slot to replace it');
  spSet(i, id);
  if (!S.settings.sidePanel) { S.settings.sidePanel = true; save(); renderSidePanel(); }
  toast(`📌 ${d.label} added to the side panel`);
}
function pinHtml(id) { return `<span class="pin-btn" role="button" tabindex="0" data-pin="${esc(id)}" title="Add to side panel" aria-label="Add to side panel">📌</span>`; }
function bindPins(root) {
  $$('[data-pin]', root).forEach(p => {
    const go = e => { e.preventDefault(); e.stopPropagation(); pinToPanel(p.getAttribute('data-pin')); };
    p.onclick = go; p.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') go(e); };
  });
}
function spPick(i) {
  const cur = spItems();
  const opts = navDests().filter(d => { return cur.indexOf(d.id) < 0 || cur[i] === d.id; }).map(d => { return { label: d.icon + '  ' + d.label, sub: /^rp:/.test(d.id) ? 'Report' : (/^an:/.test(d.id) ? 'Analysis' : ''), value: d.id, on: cur[i] === d.id }; });
  picker('Shortcut ' + (i + 1) + ' of ' + SP_SLOTS, opts, v => { spSet(i, v); });
}
function spEdit(i) {
  const d = destById(spItems()[i]); if (!d) return spPick(i);
  picker(d.icon + ' ' + d.label, [{ label: '🔁 Replace with…', value: 'rep' }, { label: '✕ Remove from side panel', value: 'del' }, { label: 'Cancel', value: '' }], v => { if (v === 'rep') spPick(i); else if (v === 'del') spSet(i, null); });
}
var spEditMode = false, spAnimNext = false, spCloseT = null;
// 2.19.3: spring close (3D swing out) before the rail is hidden; instant when motion is reduced or on the desktop rail
function spClose() {
  if (!document.body.classList.contains('sp-open')) return;
  const still = heroReduced();
  if (still) { document.body.classList.remove('sp-open'); renderSidePanel(); return; }
  document.body.classList.add('sp-closing');
  clearTimeout(spCloseT);
  spCloseT = setTimeout(() => { document.body.classList.remove('sp-open', 'sp-closing'); renderSidePanel(); }, 560);
}
function spPulseOn() { return S.settings.spPulse !== false; }
function spOpen() { fabOpen(false); closeOverflowMenu(false); closeNavFabMenu(); if (drawerIsOverlay()) closeDrawer(); clearTimeout(spCloseT); document.body.classList.remove('sp-closing'); document.body.classList.add('sp-open'); spAnimNext = true; renderSidePanel(); }
var SP_DEFAULTS = ['tab:dashboard', 'tab:holdings', 'tab:signals', 'tab:reports', 'tab:settings'];
function renderSidePanel() {
  const on = !!S.settings.sidePanel;
  document.body.classList.toggle('has-sidepanel', on);
  let box = $('#sidePanel');
  if (!on) { if (box) box.remove(); document.body.classList.remove('sp-open'); return; }
  if (!box) {
    box = document.createElement('aside'); box.id = 'sidePanel'; box.className = 'side-panel'; box.setAttribute('aria-label', 'Shortcuts');
    box.addEventListener('click', e => { e.stopPropagation(); }); // the panel redraws itself on tap: keep the outside-tap closer away
    ($('#app') || document.body).appendChild(box);
  }
  const items = spItems();
  const anim = spAnimNext && document.body.classList.contains('sp-open'); spAnimNext = false; // stagger only on the render that opens the panel
  const panim = spPageAnim; spPageAnim = '';
  // 6.29: one gate for the pulse, so turning it off (or removing it for good) is one line
  document.body.classList.toggle('sp-pulse', spPulseOn());
  let x = `<button type="button" class="sp-tab" id="spTab" aria-label="Shortcuts" aria-expanded="${document.body.classList.contains('sp-open')}"><span></span></button><div class="sp-rail${(anim ? ' sp-anim' : '')}"><div class="sp-pages">`;
  // 4.27: swipeable pages - Shortcuts, Top 5 with mini charts, Today, Alerts
  const pages = [spPageShortcuts(items), spPageTop(), spPageToday(), spPageAlerts()];
  x += pages.map((pg, i) => { return `<div class="sp-page${(i === spPage ? ' on' + (panim ? ' sp-in-' + panim : '') : '')}" data-spp="${i}" role="group" aria-label="${SP_PAGE_TITLES[i]}">${pg}</div>`; }).join('');
  x += `</div><div class="sp-dots">${SP_PAGE_TITLES.map((t, i) => { return `<button type="button" class="sp-dot${(i === spPage ? ' on' : '')}" data-spdot="${i}" aria-label="${t} page" aria-pressed="${(i === spPage)}"></button>`; }).join('')}</div></div>`;
  box.innerHTML = x;
  $('#spTab', box).onclick = () => { if (spSwiped) return; if (document.body.classList.contains('sp-open')) return spClose(); spOpen(); };
  // 6.29: the star is a tap target only. The old edge-swipe gesture is gone, so a swipe near it belongs to the page.
  // 4.27: a horizontal swipe on the open rail flips between its pages
  (function () {
    const rail = $('.sp-rail', box); if (!rail) return;
    let sx = 0, sy = 0, sw = false;
    rail.addEventListener('touchstart', e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; sw = true; }, { passive: true });
    rail.addEventListener('touchmove', e => {
      if (!sw) return;
      const t = e.touches[0], dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) > 34 && Math.abs(dx) > Math.abs(dy) * 1.4) { sw = false; spSwiped = true; spGoPage(spPage + (dx < 0 ? 1 : -1), dx < 0 ? 'l' : 'r'); }
    }, { passive: true });
    rail.addEventListener('touchend', () => { sw = false; setTimeout(() => { spSwiped = false; }, 320); });
  })();
  $$('[data-spdot]', box).forEach(b => { b.onclick = () => { if (spSwiped) return; const i = +b.getAttribute('data-spdot'); spGoPage(i, i > spPage ? 'l' : 'r'); }; });
  $$('[data-spstock]', box).forEach(b => { b.onclick = () => { if (spSwiped) return; document.body.classList.remove('sp-open'); openStockBySym(b.getAttribute('data-spstock')); }; });
  $$('[data-spgo]', box).forEach(b => { b.onclick = () => { if (spSwiped) return; document.body.classList.remove('sp-open'); setTab(b.getAttribute('data-spgo')); }; });
  $('#spEdit', box).onclick = () => { if (spSwiped) return; spEditMode = !spEditMode; renderSidePanel(); };
  $('#spSearch', box).onclick = () => { if (spSwiped) return; openGlobalSearch(); };
  $$('[data-sp]', box).forEach(b => {
    const i = +b.getAttribute('data-sp');
    let t = null;
    let long = false;
    const start = () => { long = false; clearTimeout(t); t = setTimeout(() => { long = true; if (items[i]) spEdit(i); }, 550); };
    const stop = () => { clearTimeout(t); };
    b.addEventListener('touchstart', start, { passive: true });b.addEventListener('touchend', stop);b.addEventListener('touchmove', stop, { passive: true });
    b.addEventListener('mousedown', start);b.addEventListener('mouseup', stop);b.addEventListener('mouseleave', stop);
    b.addEventListener('contextmenu', e => { e.preventDefault(); if (items[i]) { long = true; spEdit(i); } });
    b.onclick = () => { if (long) { long = false; return; } if (spSwiped) return; if (!items[i]) return spPick(i); if (spEditMode) return spEdit(i); goDest(items[i]); };
  });
  if (spPage === 1) spBarsEnsure();
}
// 4.27: the four edge-panel pages
var SP_PAGE_TITLES = ['Shortcuts', 'Top 5', 'Today', 'Alerts'];
var spPage = 0, spPageAnim = '', spSwiped = false, spBars = null, spBarsJob = false;
function spGoPage(n, dir) {
  const N = SP_PAGE_TITLES.length;
  n = ((n % N) + N) % N;
  if (n === spPage) return;
  spPage = n; spPageAnim = dir || '';
  renderSidePanel();
}
function spPageShortcuts(items) {
  let x = `<button type="button" class="sp-search" id="spSearch" aria-label="Search everything" title="Search" style="--i:0"><span class="sp-ic">🔍</span><span class="sp-l">Search</span></button>`;
  x += items.map((id, i) => {
    const d = id && destById(id);
    return d ? '<button type="button" class="sp-slot' + ((`tab:${tab}`) === id ? ' on' : '') + (spEditMode ? ' editing' : '') + '" data-sp="' + i + '" title="' + esc(d.label) + '" style="--i:' + (i + 1) + '"><span class="sp-ic">' + d.icon + '</span><span class="sp-l">' + esc(d.short) + '</span>' + (spEditMode ? '<i class="sp-x">✕</i>' : '') + '</button>'
      : '<button type="button" class="sp-slot empty" data-sp="' + i + '" aria-label="Add shortcut ' + (i + 1) + '" style="--i:' + (i + 1) + '"><span class="sp-ic">+</span></button>';
  }).join('');
  x += '<button type="button" class="sp-edit' + (spEditMode ? ' on' : '') + '" id="spEdit" aria-pressed="' + spEditMode + '" title="Edit shortcuts" style="--i:' + (items.length + 1) + '">' + (spEditMode ? '✓' : '✎') + '</button>';
  return x;
}
// last ~40 daily closes per stock from the on-device store (Signals scans keep it fresh) for the mini charts
function spBarsEnsure() {
  if (spBars || spBarsJob || !window.BarStore) return;
  spBarsJob = true;
  BarStore.all().then(store => {
    spBars = {};
    Object.keys(store || {}).forEach(y => { const b = store[y] && store[y].b; if (b && b.c && b.c.length > 10) spBars[y] = b.c.slice(-40); });
    spBarsJob = false;
    if (document.body.classList.contains('sp-open') && spPage === 1 && S.settings.sidePanel) renderSidePanel();
  }, () => { spBarsJob = false; });
}
function spSparkSvg(closes) {
  if (!closes || closes.length < 2) return '<span class="sp-spark no">···</span>';
  const w = 46, hgt = 20, n = closes.length;
  let mn = Infinity, mx = -Infinity;
  closes.forEach(c => { if (c < mn) mn = c; if (c > mx) mx = c; });
  const rg = (mx - mn) || 1;
  const pts = closes.map((c, i) => { return (i / (n - 1) * w).toFixed(1) + ',' + (hgt - 1.5 - (c - mn) / rg * (hgt - 3)).toFixed(1); }).join(' ');
  const up = closes[n - 1] >= closes[0];
  return `<svg class="sp-spark" viewBox="0 0 ${w} ${hgt}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="var(--${(up ? 'gain' : 'loss')})" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function spPageTop() {
  const t = C.summarize(S, ctx(), scopeOpts());
  const rows = (t.rows || []).filter(r => { return r.type === 'stock' && r.h && r.h.symbol; }).sort((a, b) => { return b.value - a.value; }).slice(0, 5);
  let x = `<div class="sp-pt">Top 5<small>by value</small></div>`;
  if (!rows.length) return x + `<p class="sp-empty">No stocks yet</p>`;
  x += rows.map(r => {
    const ys = C.yahooSymbol(r.h.symbol, r.h.exchange);
    const pct = r.dayChangePct;
    const closes = spBars && spBars[ys];
    return `<button type="button" class="sp-mini" data-spstock="${esc(ys)}" title="${esc(r.name)}"><span class="sp-mini-h"><b>${esc(C.stockLabel(r.h))}</b><small class="${cls(pct)}">${(isFinite(pct) ? C.fmtPct(pct) : '—')}</small></span>${spSparkSvg(closes)}</button>`;
  }).join('');
  if (!spBars) x += `<p class="sp-empty">charts appear after a Signals scan</p>`;
  return x;
}
function spPageToday() {
  const t = C.summarize(S, ctx(), scopeOpts());
  let x = `<div class="sp-pt">${esc(dayWord())}<small>${esc(isScoped() ? scopeName() : 'whole family')}</small></div>`;
  x += `<button type="button" class="sp-stat" data-spgo="dashboard"><small>Total amount</small><b>${C.fmtShort(t.value)}</b></button>`;
  x += `<button type="button" class="sp-stat" data-spgo="dashboard"><small>${esc(dayWord())} P&amp;L</small><b class="${cls(t.dayChange)}">${sgn(t.dayChange, C.fmtShort)}</b><small class="${cls(t.dayChange)}">${C.fmtPct(t.dayChangePct)}</small></button>`;
  x += `<button type="button" class="sp-stat" data-spgo="dashboard"><small>Total P&amp;L</small><b class="${cls(t.pnl)}">${sgn(t.pnl, C.fmtShort)}</b><small class="${cls(t.pnl)}">${C.fmtPct(t.pnlPct)}</small></button>`;
  const priced = (t.rows || []).filter(r => { return r.type === 'stock' && isFinite(r.dayChangePct) && r.dayChangePct !== 0 && r.m && r.m.priceSource !== 'cost'; });
  const g = priced.slice().sort((a, b) => { return b.dayChangePct - a.dayChangePct; });
  if (g.length) {
    const best = g[0], worst = g[g.length - 1];
    x += `<button type="button" class="sp-stat" data-spgo="dashboard"><small>▲ ${esc(best.name.slice(0, 14))}</small><b class="gain">${C.fmtPct(best.dayChangePct)}</b></button>`;
    if (worst !== best) x += `<button type="button" class="sp-stat" data-spgo="dashboard"><small>▼ ${esc(worst.name.slice(0, 14))}</small><b class="loss">${C.fmtPct(worst.dayChangePct)}</b></button>`;
  }
  return x;
}
function spPageAlerts() {
  let x = `<div class="sp-pt">Alerts<small>tap to open</small></div>`;
  const fired = alerts().filter(a => { return a.fired; });
  const log = (S.settings.patLog || []).slice(0, 3);
  fired.slice(0, 3).forEach(a => {
    x += `<button type="button" class="sp-stat" data-spgo="reminders"><small>🔔 ${esc(a.name || a.symbol)}</small><b class="warn-t">${(a.op === 'below' ? '▼' : '▲')} ${C.fmtNum(a.price, 1)}</b></button>`;
  });
  log.forEach(f => {
    x += `<button type="button" class="sp-stat" data-spgo="reminders"><small>🕯 ${esc(f.label)}</small><b class="${(f.bias === 'bull' ? 'gain' : 'loss')}">${esc(f.name)}</b></button>`;
  });
  if (!fired.length && !log.length) x += `<p class="sp-empty">No alerts yet. Price alerts and new patterns on your stocks show up here.</p>`;
  return x;
}
function initSidePanel() {
  // 4.26: the edge panel is on by default (first run only; a later Off is kept) with five ready shortcuts
  if (S.settings.sidePanel === undefined) { S.settings.sidePanel = true; if (!Array.isArray(S.settings.sidePanelItems) || !S.settings.sidePanelItems.some(Boolean)) S.settings.sidePanelItems = SP_DEFAULTS.slice(); save(); }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('sp-open')) spClose(); });
  // 6.29: the dot fades while he is scrolling and comes back when the screen is still
  let spStillT = null;
  document.addEventListener('scroll', () => {
    if (!document.body.classList.contains('sp-scrolling')) document.body.classList.add('sp-scrolling');
    clearTimeout(spStillT);
    spStillT = setTimeout(() => { document.body.classList.remove('sp-scrolling'); }, 520);
  }, true);
  // a pin on every drawer menu item (shown only while the side panel is on)
  $$('#tabbar button[data-tab]').forEach(b => { if (!b.querySelector('.pin-btn')) b.insertAdjacentHTML('beforeend', pinHtml(`tab:${b.getAttribute('data-tab')}`)); });
  bindPins($('#tabbar'));
  renderDrawerReports();
  document.addEventListener('click', e => { if (document.body.classList.contains('sp-open') && e.target.isConnected && !e.target.closest('#sidePanel') && !e.target.closest('.modal-bg')) spClose(); });
  renderSidePanel();
}
function openSidePanelSettings() {
  openSheet('Side panel (shortcuts)', (body, entry) => {
    function draw() {
      const items = spItems();
      let x = `<div class="row between toggle-row"><div><b>Show side panel</b><div class="hint">A rail of 5 shortcuts on the right edge, opened by the star. On a wide screen the rail stays docked.</div></div><label class="switch"><input type="checkbox" id="spOn"${(S.settings.sidePanel ? ' checked' : '')}><span></span></label></div>`;
      x += `<div class="row between toggle-row"><div><b>${bi('Breathing star', 'साँस लेता सितारा')}</b><div class="hint">${bi('The star on the right edge grows and shrinks slowly so it is easy to find, and sits still while you scroll or while the panel is open. Off = it stays one size. Turning "Show side panel" off removes the star entirely.', 'दाईं ओर का सितारा धीरे-धीरे बड़ा-छोटा होता है ताकि वह आसानी से मिल जाए, और स्क्रॉल करते समय या पैनल खुला होने पर स्थिर रहता है। बंद = वह एक ही आकार में रहेगा। "Show side panel" बंद करने पर सितारा पूरी तरह हट जाता है।')}</div></div><label class="switch"><input type="checkbox" id="spPulse"${(spPulseOn() ? ' checked' : '')}><span></span></label></div>`;
      x += `<div class="section-title">Slots</div><div class="mh-list">${items.map((id, i) => { const d = id && destById(id); return '<div class="mh-row"><span class="grow"><b>' + (i + 1) + '. ' + (d ? d.icon + ' ' + esc(d.label) : '<span class="muted">Empty</span>') + '</b></span><button type="button" class="btn sm ghost" data-sps="' + i + '">' + (d ? 'Change' : '+ Add') + '</button>' + (d ? `<button type="button" class="btn sm ghost" data-spd="${i}">Remove</button>` : '') + '</div>'; }).join('')}</div>`;
      x += '<p class="hint">Also: tap 📌 next to a menu item or a report (side menu › All reports, or the 📌 button on each report) to put it in the first empty slot; long-press a slot (or tap ✎ on the panel) to replace or remove it. 🔍 at the top of the panel searches everything.</p>';
      x += '<p class="hint">4.27: swipe the open panel left / right (or tap the dots) for more pages: <b>Top 5</b> (your biggest stocks with a small chart), <b>Today</b> (value and profit) and <b>Alerts</b> (price alerts and new patterns).</p>';
      body.innerHTML = x;
      $('#spOn', body).onchange = function () { S.settings.sidePanel = this.checked; save(); renderSidePanel(); render(true); };
      $('#spPulse', body).onchange = function () { S.settings.spPulse = this.checked; save(); renderSidePanel(); };
      $$('[data-sps]', body).forEach(b => { b.onclick = () => { spPick(+b.getAttribute('data-sps')); }; });
      $$('[data-spd]', body).forEach(b => { b.onclick = () => { spSet(+b.getAttribute('data-spd'), null); draw(); }; });
    }
    entry.refresh = draw; draw();
  }, '', { size: 'form' });
}
