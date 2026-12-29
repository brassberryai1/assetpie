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
  let shown = 0;
  all.forEach(b => {
    const t = b.getAttribute('data-tab');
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
  const btns = $$('#tabbar [data-tab]').filter(b => { return !b.hidden; });
  if (menuMode() === 'simple') {
    const byTab = {}; btns.forEach(b => { byTab[b.getAttribute('data-tab')] = b; });
    const out = [];
    const add = (r, sub) => { const b = byTab[r[0]]; if (b) out.push({ tab: r[0], label: r[1], sub: sub, icon: $('svg', b) ? $('svg', b).outerHTML : '' }); };
    MENU_SIMPLE.forEach(r => { add(r, false); (MENU_SUBS[r[0]] || []).forEach(c => { add(c, true); }); });
    return out;
  }
  return btns.map(b => {
    return { tab: b.getAttribute('data-tab'), label: ($('span', b) || {}).textContent || b.getAttribute('data-tab'), icon: $('svg', b) ? $('svg', b).outerHTML : '' };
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
  return '<div class="nrg-card nrg-card-solo"><button type="button" class="nav-route nav-route-sheet nav-route-solo" data-navroute="' + esc(r.tab) + '">' + r.icon + '<span class="nrg-txt"><b>' + esc(r.label) + '</b>' + descHtml + '</span></button></div>';
}
function navSheetSubHtml(tiles, selfLbl) {
  return tiles.map((t, idx) => {
    const extraCls = idx === 0 && selfLbl ? ' nrg-self' : '';
    return '<button type="button" class="nav-route nav-route-sheet nav-route-subitem' + extraCls + '" data-navroute="' + esc(t.tab) + '">' + t.icon + '<span>' + esc(t.label) + '</span></button>';
  }).join('');
}
// 6.11: the Navigate sheet follows the simple menu's groups. Top-level entries are full-width rows;
// a group with screens under it opens its sub tiles in place (same open/close state as the drawer menu).
// Full menu mode keeps the flat 2-column grid.
function navSheetHtml(filterQ) {
  const routes = navigationRoutes();
  const q = String(filterQ || '').trim();
  if (q) {
    const byTab = {}; routes.forEach(r => { byTab[r.tab] = r; });
    const hits = routes.filter(r => menuMatchesFind(r.tab, r.label, q));
    if (!hits.length) return `<div class="menu-find-empty hint">No screen found for "${esc(q)}"</div>`;
    return `<nav aria-label="Matching screens" class="nav-route-list nav-route-sheet nav-route-search">${hits.map(r => {
      const grp = menuGroupLabelOf(r.tab);
      const subLbl = MENU_SELF_TILE[r.tab] || r.label;
      return `<button type="button" class="nav-route nav-route-sheet" data-navroute="${esc(r.tab)}">${r.icon}<span>${esc(subLbl)}${grp ? `<small class="nav-grp-hint">${esc(grp)}</small>` : ''}</span></button>`;
    }).join('')}</nav>`;
  }
  if (menuMode() !== 'simple') return `<nav aria-label="Main navigation" class="nav-route-list nav-route-sheet">${routes.map(r => { return navRouteHtml(r, 'sheet'); }).join('')}</nav>`;
  const byTab = {}; routes.forEach(r => { byTab[r.tab] = r; });
  let h = '<nav aria-label="Main navigation" class="nav-route-list nav-route-sheet nav-route-grouped">';
  MENU_SIMPLE.forEach(mr => {
    const r = byTab[mr[0]]; if (!r) return;
    const kids = (MENU_SUBS[mr[0]] || []).filter(c => { return byTab[c[0]]; });
    const descHtml = MENU_DESC[mr[0]] ? '<small class="nrg-desc">' + esc(MENU_DESC[mr[0]]) + '</small>' : '';
    if (!kids.length) { h += navSheetSoloHtml(r, descHtml); return; }
    // 6.30: the group row is a switch, not a door. Every door is a tile inside, with the group's own screen first.
    const touched = Object.prototype.hasOwnProperty.call(menuOpenSubs, mr[0]);
    const open = touched ? !!menuOpenSubs[mr[0]] : (menuSubParent(tab) === mr[0]);
    const SELF_TILE = MENU_SELF_TILE;
    const tiles = kids.map(c => { return byTab[c[0]]; });
    if (SELF_TILE[mr[0]]) tiles.unshift(Object.assign({}, r, { label: SELF_TILE[mr[0]], sub: true }));
    const subHtml = navSheetSubHtml(tiles, SELF_TILE[mr[0]]);
    h += '<div class="nrg-card' + (open ? ' open' : '') + '">';
    h += `<button type="button" class="nav-route nav-route-sheet nav-route-group${(open ? ' open' : '')}" data-navgrp="${esc(mr[0])}" aria-expanded="${open}" aria-controls="nrg-${esc(mr[0])}" aria-label="${(open ? 'Hide' : 'Show')} ${tiles.length} screens under ${esc(r.label)}">${r.icon}<span class="nrg-txt"><b>${esc(r.label)}</b>${descHtml}</span><small class="nrg-cnt">${tiles.length}</small><i class="cz-chev nav-grp-chev" data-open="${(open ? 1 : 0)}" aria-hidden="true"></i></button>`;
    h += `<div class="nrg-subs" id="nrg-${esc(mr[0])}"${(open ? '' : ' hidden')}>${subHtml}</div>`;
    h += '</div>';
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
    body.innerHTML = `<div class="nav-find-wrap"><input id="navSheetFind" type="search" class="menu-find-inp" placeholder="Find a screen (FD, news, ratio, API, backup…)" aria-label="Find a screen"></div><div id="navSheetList"></div>`;
    paintList();
    const inp = $('#navSheetFind', body);
    if (inp) {
      inp.addEventListener('input', () => { q = inp.value || ''; paintList(); });
      inp.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          const first = $('[data-navroute]', body);
          if (first) { const d = first.getAttribute('data-navroute'); closeTop(); setTab(d); }
        }
      });
    }
    body.onclick = e => {
      const g = e.target.closest('[data-navgrp]');
      if (g) { e.stopPropagation(); e.preventDefault(); menuToggleSub(g.getAttribute('data-navgrp'), g.getAttribute('aria-expanded') !== 'true'); paintList(); return; }
      const b = e.target.closest('[data-navroute]'); if (!b) return;
      const destination = b.getAttribute('data-navroute');
      closeTop(); setTab(destination);
    };
    body.onkeydown = e => {
      if (e.target && e.target.id === 'navSheetFind') return;
      if (e.key !== 'Enter' && e.key !== ' ') return;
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
