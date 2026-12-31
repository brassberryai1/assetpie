/* MarketPulse Pro · UI shell: scope and filters, themes and layouts, splash, header, render() / setTab(), shared table / chart helpers, app updates, install, pull to refresh
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// ---------------- UI shell ----------------
var tab = 'dashboard';
var stockAnalysisTicker = '', stockAnalysisData = null, stockAnalysisFund = null, stockAnalysisLoading = false, stockAnalysisFundLoading = false, stockAnalysisError = '', stockAnalysisRequest = 0, stockAnalysisScores = {};
var candleFilter = 'all', candleScanLoading = false, candleScanError = '', candleScanResults = [], candleScanRequest = 0, candleScanDone = false;
var fundamentalSection = 'stock';
var memberFilter = '';   // one folder (account) id, or ''
var personFilter = '';   // one person id (all of that person's folders), or ''
function person(id) { return (S.persons || []).filter(p => { return p.id === id; })[0]; }
function personOf(mid) { const m = member(mid); return m ? person(m.personId) : null; }
function personFolders(pid) { return S.members.filter(m => { return m.personId === pid; }); }
function scopeIds() { if (memberFilter) return [memberFilter]; if (personFilter) return personFolders(personFilter).map(m => { return m.id; }); return null; }
// 2.6: asset-class view filter ('' = all, 'stock', 'mf', 'fd'), combinable with the person / folder filter.
// The Stocks, Mutual funds and Fixed deposits screens are one class already, so they ignore it.
var clsFilter = '';
var VIEW_CLS0 = [['', 'All'], ['stock', '📈 Stocks'], ['mf', '🧺 Mutual funds'], ['fd', '🏦 FDs'], ['sgb', '🪙 SGBs'], ['bond', '📜 Bonds']];
var VIEW_CLS = VIEW_CLS0;
// 2.14.6: SGBs / Bonds only when held or ticked in Settings
function viewClsList() { return VIEW_CLS0.filter(c => { return (c[0] !== 'sgb' && c[0] !== 'bond') || debtShown(c[0]); }); }
function viewClsLabel(c) { return ({ stock: 'Stocks', mf: 'Mutual funds', fd: 'FDs', sgb: 'SGBs', bond: 'Bonds', other: 'Other' })[c] || 'All assets'; }
function oneClassTab(t) { return t === 'stocks' || t === 'mfs' || t === 'fds' || t === 'sgbs' || t === 'bonds'; }
function clsApplies() { return !!clsFilter && !oneClassTab(tab); }
function scopeOpts(cardCls) {
  const o = memberFilter ? { memberId: memberFilter } : (personFilter ? { memberIds: scopeIds() } : {});
  const c = cardCls !== undefined && cardCls !== null && cardCls !== 'inherit' ? cardCls : (clsApplies() ? clsFilter : '');
  if (c) o.cls = c;
  return o;
}
function setClsFilter(c) { clsFilter = c || ''; if (S.settings.cardCls) S.settings.cardCls = {}; render(); renderDrawerScope(); }
function inScope(mid) { const ids = scopeIds(); return !ids || ids.indexOf(mid) >= 0; }
function isScoped() { return !!(memberFilter || personFilter); }
function scopeName() { const m = member(memberFilter); if (m) return m.name; const p = person(personFilter); return p ? p.name : 'Whole family'; }
function scopeColor() { const m = member(memberFilter); if (m) return m.color; const p = person(personFilter); return p ? p.color : ''; }
function setScope(kind, id) { memberFilter = kind === 'folder' ? id : ''; personFilter = kind === 'person' ? id : ''; holdLimit = 150; render(); renderDrawerScope(); }
function defaultFolderId() { if (memberFilter) return memberFilter; if (personFilter) { const f = personFolders(personFilter)[0]; if (f) return f.id; } return S.members[0] && S.members[0].id; }
var mainHoldFilter = { cls: 'all', q: '', pnl: '', position: '' };
var holdFilter = mainHoldFilter; // points at the filter of the list on screen (Holdings, Stocks or Mutual funds)
var sheetStack = [];

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('has-btn'); t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => { t.classList.remove('show'); }, 2400);
}
// Themes: id -> label, dark base?, status-bar colour, preview swatch [bg, accent, accent2]
var THEMES = [
  ['auto', 'Classic (as before)', null, '', ['#f4f6fb', '#3d6bff', '#0d1017']],
  // 2.6: four designer themes modelled on the reference screens (gradient cards, ring donuts, glowing charts)
  // 2.7: three 3D themes (layered depth, inner highlights, gradient borders, glowing allocation rings) on every screen
  ['neon3d', 'Neon 3D Dark', true, '#151331', ['#151331', '#ff4fd8', '#6c5cff']],
  ['dialglow', 'Dial Glow', true, '#0a0920', ['#0a0920', '#ff7a45', '#3d8bff']],
  ['lav3d', 'Lavender 3D', false, '#e6e9f7', ['#e6e9f7', '#5b4ee8', '#7b6cff']],
  ['neon', 'Neon pulse', true, '#262537', ['#262537', '#e040d0', '#7c3aed']],
  ['dial', 'Midnight dial', true, '#0b0a24', ['#0b0a24', '#ff6b3d', '#e2448f']],
  ['softindigo', 'Soft indigo', false, '#e4e9f4', ['#e4e9f4', '#4f46e5', '#6d5dfc']],
  ['light', 'Light', false, '#f4f6fb', ['#f4f6fb', '#3d6bff', '#7c4dff']],
  ['softglass', 'Soft Glass Frost (light)', false, '#cfdbe6', ['#cfdbe6', '#2f8f9d', '#7b73c9']],
  ['softglassnight', 'Soft Glass Frost (dark)', true, '#1b2a3b', ['#1b2a3b', '#4fb4c0', '#9a92ea']],
  ['softglassrose', 'Soft Glass Rose (light)', false, '#f1dfe0', ['#f1dfe0', '#c2476b', '#e8845f']],
  ['softglassrosenight', 'Soft Glass Rose (dark)', true, '#2a1a26', ['#2a1a26', '#e0657f', '#f7a982']],
  ['softglassjade', 'Soft Glass Jade (light)', false, '#d9e5dc', ['#d9e5dc', '#17855f', '#6aa879']],
  ['softglassjadenight', 'Soft Glass Jade (dark)', true, '#14251d', ['#14251d', '#31ad82', '#9bd073']],
  ['editorial', 'Editorial Ivory (light)', false, '#f7f2e7', ['#f7f2e7', '#9d2235', '#b98a2f']],
  ['editorialnight', 'Editorial Ink (dark)', true, '#12100e', ['#12100e', '#e0a458', '#c96f4a']],
  // 6.01: twelve themes from the reference screens (css/kits-6-01.css)
  ['railday', 'Rail Day (dark rail, light cards)', false, '#eef0f4', ['#eef0f4', '#b45309', '#fbbf24']],
  ['emberglass', 'Ember Glass (dark)', true, '#1c0b06', ['#1c0b06', '#ffb347', '#ff7a18']],
  ['greenglass', 'Green Steps Glass (dark)', true, '#060b08', ['#060b08', '#22c55e', '#16a34a']],
  ['amber3d', 'Amber Night 3D (dark)', true, '#0b0b0d', ['#0b0b0d', '#f59e0b', '#fbbf24']],
  ['neoblocks', 'Neo Blocks (dark)', true, '#1a1e3a', ['#1a1e3a', '#ffb347', '#a855f7']],
  ['silveredge', 'Silver Edge (dark)', true, '#0e0f12', ['#0e0f12', '#d5d9e0', '#8a909c']],
  ['icedial', 'Ice Dial (light blue)', false, '#dfeaf5', ['#dfeaf5', '#2f6fdd', '#60a5fa']],
  ['sandring', 'Sand Ring (warm)', false, '#eadfce', ['#eadfce', '#b45309', '#d97706']],
  ['mintarc', 'Mint Arc (green)', false, '#dff1ea', ['#dff1ea', '#0b7f5f', '#10b981']],
  ['lavpill', 'Lavender Pill (soft)', false, '#e6e1f3', ['#e6e1f3', '#6d28d9', '#8b5cf6']],
  ['graphiteknob', 'Graphite Knob (light grey)', false, '#d9dce1', ['#d9dce1', '#dc2626', '#ef4444']],
  ['icesquircle', 'Ice Squircle (blue + orange)', false, '#dde8f2', ['#dde8f2', '#c2570c', '#f97316']],
  // 6.10: six themes from the reference screens (css/kits-6-10.css); they replace Mocha, Gadget, Dracula, Sand, Violet night and Sunset
  ['onyxgold', 'Onyx Gold (dark)', true, '#161514', ['#161514', '#d9a86a', '#f0c892']],
  ['slatenavy', 'Slate Navy (light)', false, '#e4e8ef', ['#e4e8ef', '#1d2740', '#4a5f8f']],
  ['dusksunset', 'Dusk Sunset (dark)', true, '#1f1727', ['#1f1727', '#ff9a4a', '#a85fc4']],
  ['harborbeige', 'Harbor Beige (light)', false, '#e3ebf1', ['#e3ebf1', '#34495e', '#d9ac85']],
  ['prismdark', 'Prism (dark)', true, '#1c1e25', ['#1c1e25', '#4fd1c5', '#b565d9']],
  ['meadowcoral', 'Meadow Coral (light)', false, '#f4efe9', ['#f4efe9', '#ef5b4c', '#2bd4a0']],
  // 6.42: from his reference image (css/kits-6-42.css)
  // 6.42: the glass family, from his dark 3D-glass reference (css/glass-6-42.css)
  ['cyberglass', 'Cyber Glass (dark)', true, '#0a0818', ['#0a0818', '#f97316', '#38bdf8']],
  // 6.42: the muted metallic set, from his second reference (the one he prefers); Royal Bronze is the default
  ['dark', 'Dark', true, '#0d1017', ['#0d1017', '#6b8cff', '#a685ff']],
  ['ocean', 'Ocean', false, '#eef7fb', ['#eef7fb', '#0077b6', '#00b4d8']],
  ['forest', 'Forest', false, '#f1f7f2', ['#f1f7f2', '#2d6a4f', '#52b788']],
  ['rose', 'Rose', false, '#fdf2f6', ['#fdf2f6', '#d6336c', '#f06595']],
  ['lavender', 'Lavender', false, '#f5f3ff', ['#f5f3ff', '#6d28d9', '#a78bfa']],
  ['amoled', 'AMOLED black', true, '#000000', ['#000000', '#4d8bff', '#9b6bff']],
  ['midnight', 'Midnight blue', true, '#0b1426', ['#0b1426', '#4cc9f0', '#4361ee']],
  ['emerald', 'Emerald night', true, '#07150f', ['#07150f', '#34d399', '#10b981']],
  // 2.7.9: light fintech mint (charcoal top, mint-to-teal cards) and dark navy with green accent + orange chips
  ['mint', 'Mint', false, '#1f2229', ['#f5f7f8', '#3ee0a1', '#16b8a6']],
  ['navy', 'Midnight', false, '#f3f4f8', ['#f3f4f8', '#13223a', '#1fb07a']],
  // 2.8.0: Atom (fintech kit: charcoal header band, white rounded cards, mint-to-teal accents, Poppins) and
  // Gadget (shop kit: deep navy panels, white cards, green buttons, orange / purple icon chips, pill inputs, Montserrat)
  ['atom', 'Atom', false, '#1c1d21', ['#f2f4f5', '#2fd6a0', '#13b3a4']],
  // 2.12.0: modern theme kits with distinct typography and navigation patterns
  ['aurora', 'Aurora Glass', true, '#0b1021', ['#0b1021', '#38bdf8', '#a78bfa']],
  ['carbon', 'Carbon Lime', true, '#10130f', ['#10130f', '#a3e635', '#22c55e']],
  // 2.13.0: Harbor restored (green and blue, rounded cards, bundled Poppins) from the unmerged 2.12.0 Harbor branch
  // 2.14.0: seven more kits, each with its own colour, shape, depth and touch feedback (css/themes2.css)
  ['ledger', 'Ledger Paper', false, '#f6f1e7', ['#f6f1e7', '#8c2f1b', '#1d1a16']],
  ['royal', 'Royal Gold', true, '#0b1020', ['#0b1020', '#d4af37', '#f6e27a']],
  ['cyber', 'Cyber Edge', true, '#0a0a12', ['#0a0a12', '#fcee0a', '#00f0ff']],
  // 2.18.0: three more kits (css/kits-2-18.css): warm Indian ivory with Hindi-friendly type, a dark flat "night reading" slate, and an AAA high-contrast theme
  ['slate', 'Monsoon Slate', true, '#0b121a', ['#0f1720', '#2dd4bf', '#f59e0b']],
  ['access', 'High Contrast', false, '#000000', ['#ffffff', '#0033cc', '#ffd400']],
  // 3.15: five kits modelled on the user's reference screens (css/kits-3-15.css)
  ['coral', 'Coral Teal', false, '#ff7a5c', ['#f7f2ef', '#ff7a5c', '#00897b']],
  ['graphite', 'Graphite Neon', true, '#1c1e21', ['#1c1e21', '#2ee6b0', '#ff9a3c']],
  ['mgold', 'Midnight Gold', true, '#1a1d24', ['#1a1d24', '#f2b53a', '#ffd27a']],
  // 3.16: eight light-shadow kits modelled on the user's reference screens (css/kits-3-16.css)
  ['vcream', 'Vision Cream', false, '#efe9e2', ['#efe9e2', '#f07f1d', '#0e7a5a']],
  ['sage', 'Sage Productive', false, '#cfd9d7', ['#cfd9d7', '#18535c', '#f6a01a']],
  // 4.02: seven kits modelled on the user's reference screens (css/kits-4-02.css): pill buttons with glow, chips, toggles, tabs, icon tiles
  ['chgold', 'Charcoal Gold', true, '#1f2124', ['#1f2124', '#e2b552', '#2c4a7c']],
  // 6.24: the five from his reference pictures
  ['rosecream', 'Rose & Cream (light)', false, '#fdf6f3', ['#fdf6f3', '#b02a4a', '#d9556f']],
  ['maroonglass', 'Maroon Glass (dark)', true, '#0d0507', ['#0d0507', '#ff3b52', '#a3142b']],
  ['bronzepaper', 'Bronze Paper (light)', false, '#f6efe2', ['#f6efe2', '#a8722d', '#c99a5b']],
  ['navyteal', 'Navy Teal (dark)', true, '#0a1626', ['#0a1626', '#14b8c4', '#3b82f6']],
  ['tangerine', 'Tangerine (light)', false, '#fdf8f2', ['#fdf8f2', '#ea580c', '#fb923c']],
  // 6.45: three round-gauge themes in the Ice Dial family, each on the Dial layout (css/kits-6-45.css)
  ['midnightdial', 'Midnight Dial (dark)', true, '#0b1020', ['#0b1020', '#5b8cff', '#22d3ee']],
  ['rosedial', 'Rose Dial (light)', false, '#f7e9ec', ['#f7e9ec', '#b0245e', '#e06a8b']],
  ['emeralddial', 'Emerald Dial (dark)', true, '#06130f', ['#06130f', '#34d399', '#7dd3fc']],
  // 6.48: the seven sculpted 3D dial themes from his own sheet (css/kits-6-47-sculpted.css). Tokens exactly as printed.
  ['embersolar', 'Ember Solar Dial', true, '#292C36', ['#292C36', '#FFCB3B', '#EF3F3E']],
  ['kyotomatcha', 'Kyoto Matcha & Lacquer', true, '#252622', ['#252622', '#5A7D57', '#B8332A']],
  ['graphitelime', 'Graphite & Electric Lime', true, '#1E2022', ['#1E2022', '#C6FF00', '#FF5722']],
  ['midnightemerald', 'Midnight Emerald & Gold', true, '#0D2818', ['#0D2818', '#D4AF37', '#34D399']],
  ['royalplum', 'Royal Plum & Sunset Amber', true, '#3A0353', ['#3A0353', '#F8D299', '#F59E51']],
  ['satrana', 'Satrana Emerald & Brass', true, '#043934', ['#043934', '#C49A5B', '#FCECD5']],
  ['olivecitron', 'Olive Citron & Charcoal Stone', true, '#2A2621', ['#2A2621', '#C9C555', '#E8E6DC']],
  ['pulsenavy', 'Pulse 3D Royal Navy', true, '#16213E', ['#16213E', '#F5C542', '#24357A']],
  ['pulseemerald', 'Pulse 3D Emerald', true, '#0F2B23', ['#0F2B23', '#E8B84A', '#1D5A47']],
  ['pulsemidnight', 'Pulse 3D Midnight Neon', true, '#0E1122', ['#0E1122', '#22F0D0', '#2A2160']],
  ['pulsemaroon', 'Pulse 3D Royal Maroon', true, '#2A1016', ['#2A1016', '#F0C060', '#6B1E30']],
  // 7.05-fix5: three themes from his 13-design sheet, each with its own home top, cards, buttons, font and bottom bar
  // 7.47: three soft-3D (neumorphic) light themes from his three reference pictures (css/kits-6-47-sculpted.css)
  ['softblue', 'Soft Blue', false, '#E8EBF0', ['#E8EBF0', '#1F3BB3', '#F2C230']],
  ['softcapsule', 'Soft Capsule', false, '#E6E6E6', ['#E6E6E6', '#3F3F44', '#F5A623']],
  ['softslate', 'Soft Slate', false, '#E3E5E8', ['#E3E5E8', '#51698F', '#2B2F36']],
  ['softslateemerald', 'Soft Slate · Emerald', false, '#E1EAE6', ['#E1EAE6', '#16684A', '#3D9E7A']],
  ['softslateroyal', 'Soft Slate · Royal', false, '#E3E7F2', ['#E3E7F2', '#2643A8', '#5880E8']],
  ['softslateamber', 'Soft Slate · Champagne', false, '#ECE6DD', ['#ECE6DD', '#8A5A2B', '#D6983A']],
  ['softslaterose', 'Soft Slate · Rose', false, '#ECE3E8', ['#ECE3E8', '#8E3A59', '#D46A84']],
  // 7.50: four 3D glass themes from his designs 6-9 (css/kits-6-47-sculpted.css, the 7.50 block)
  ['glasslayer', 'Glass Layered', true, '#10232A', ['#10232A', '#169C8B', '#F39C12']],
  ['glasscapsule', 'Glass Capsule', true, '#1B1F24', ['#1B1F24', '#E9DFCC', '#7D93A6']],
  ['glassclay', 'Glass Clay', true, '#2C4560', ['#2C4560', '#9FD3D0', '#A99BE0']],
  ['glassboard', 'Glass Board', true, '#06173A', ['#06173A', '#18E0FF', '#3A7BFF']],
  // 7.71: four themes from his designs 10-13 (css/kits-6-47-sculpted.css, the 7.71 block)
  ['planner10', 'Planner', false, '#EEF3F6', ['#EEF3F6', '#1E3A5F', '#F26B1D']],
  ['vision11', 'Vision', false, '#F3EEE7', ['#F3EEE7', '#F2994A', '#2FA36B']],
  ['earth12', 'Earth', true, '#16301F', ['#16301F', '#C9A36A', '#5FAE6E']],
  ['fireglass13', 'Fire Glass', true, '#1A0603', ['#1A0603', '#FF7A1A', '#FFC56B']],
  // 6.51: 5 Hardware Matte + Glowing LED Slit themes (css/kits-6-51-hardware.css)
  ['hwgunmetal', 'Gunmetal Amber LED', true, '#3A3B3F', ['#3A3B3F', '#FFE600', '#505258']],
  ['hwcarboncyan', 'Carbon Cyan LED', true, '#282B30', ['#282B30', '#00E5FF', '#3C414A']],
  ['hwtitanium', 'Titanium Emerald LED', true, '#303734', ['#303734', '#2BFF88', '#454F4A']],
  ['hwobsidian', 'Obsidian Crimson LED', true, '#2E292B', ['#2E292B', '#FF3B5C', '#443D40']],
  ['hwbronze', 'Bronze Warm Gold LED', true, '#3A342E', ['#3A342E', '#FFB830', '#524A42']],
  ['hwgunmetalmixed', 'Gunmetal Amber LED Mixed', true, '#3A3B3F', ['#3A3B3F', '#FFE600', '#505258']],
  ['hwcarboncyanmixed', 'Carbon Cyan LED Mixed', true, '#282B30', ['#282B30', '#00E5FF', '#3C414A']],
  ['hwtitaniummixed', 'Titanium Emerald LED Mixed', true, '#303734', ['#303734', '#2BFF88', '#454F4A']],
  ['hwobsidianmixed', 'Obsidian Crimson LED Mixed', true, '#2E292B', ['#2E292B', '#FF3B5C', '#443D40']],
  ['hwbronzemixed', 'Bronze Warm Gold LED Mixed', true, '#3A342E', ['#3A342E', '#FFB830', '#524A42']],
];
var FX3D = ['neon3d', 'dialglow', 'lav3d'];
function themeInfo(id) { return THEMES.filter(t => { return t[0] === id; })[0] || THEMES[0]; }
// ---------------- layouts (structure, separate from colour themes) ----------------
// classic: side menu + full cards (as before) · compact: dense lists, smaller cards and type ·
// grid: big tile dashboard with quick tiles; primary navigation is selected separately below
var LAYOUTS = [['classic', 'Classic', 'Full-size cards and comfortable spacing'], ['compact', 'Compact', 'Dense lists, smaller cards and text: more on one screen'], ['grid', 'Cards / grid', 'Big tile dashboard with quick-access tiles'], ['dial', 'Dial', 'Big round day P&L dial on top, round side rail and round buttons'], ['hero', 'P&L card', 'Big Today P&L card on top, themed rail or bottom bar'], ['strip', 'Silver strip', 'Brushed silver strip with date, time, P&L and indices'], ['led', 'LED panel', 'Hardware LED panel: switches, dial, orbs, return window and breakdown']];
function layoutInfo(v) { return LAYOUTS.filter(l => { return l[0] === v; })[0] || LAYOUTS[0]; }

// ---------------- 6.45: Home layout, chosen separately from the colour theme ----------------
// The shape of the top of Home is its own setting. A colour theme still brings its own layout (THEME_LAYOUT above) until
// one is picked here; after that the choice is stored in settings.layout and no theme can move it. The three shapes:
// Dial = the big round day P&L / NIFTY 50 gauge, Card = the big Today P&L card, Grid = tiles and cards in a grid.
var HOME_LAYOUTS = [['dial', 'Dial', 'Round day P&L gauge on top'], ['hero', 'Card', 'Big Today P&L card on top'], ['grid', 'Grid', 'Tiles and cards in a grid'], ['led', 'LED panel', 'LED dial, switches, return window and breakdown']];
function homeLayoutNow() { const n = layoutName(); return HOME_LAYOUTS.filter(l => { return l[0] === n; })[0] ? n : ''; }
function homeLayoutRowHtml() {
  const cur = homeLayoutNow();
  const row = `<div class="home-layout-row">${HOME_LAYOUTS.map(l => {
    return '<button type="button" class="opt-card home-layout-opt' + (cur === l[0] ? ' on' : '') + '" data-hl="' + l[0] + '" aria-pressed="' + (cur === l[0]) + '"><span class="lo-prev lo-' + l[0] + '"><i></i><i></i><i></i><i></i></span><b>' + esc(l[1]) + '</b><small>' + esc(l[2]) + '</small></button>';
  }).join('')}</div>`;
  return row + (cur ? '' : `<div class="hint" style="margin:6px 0 0">Home is on the <b>${esc(layoutInfo(layoutName())[1])}</b> layout now. Pick Dial, Card or Grid to change it.</div>`);
}
function setHomeLayout(v, root) {
  if (!HOME_LAYOUTS.some(l => { return l[0] === v; })) return;
  S.settings.layout = v;
  // 6.61: a tap here is a choice for the theme that is on screen, exactly like the All layouts picker, so a hardware
  // theme cannot fall back to its LED default on the next load
  S.settings.layoutByTheme = Object.assign({}, S.settings.layoutByTheme || {}, { [(S.settings.theme || 'auto')]: v });
  saveUi(); applyLayout();
  if (v === 'dial' || v === 'hero' || v === 'strip') { try { applyMenuLayout(); } catch (e) { } }
  if (root) {
    $$('[data-hl]', root).forEach(b => { const on = b.getAttribute('data-hl') === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    $$('[data-tp="layout"]', root).forEach(b => { const on = b.getAttribute('data-v') === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    const hint = $('.home-layout-row', root); if (hint && hint.parentElement) { const h = hint.parentElement.querySelector('.hint'); if (h) h.remove(); }
  }
  toast('Home layout: ' + layoutInfo(v)[1]);
}
function bindHomeLayout(root) { $$('[data-hl]', root).forEach(b => { b.onclick = () => { setHomeLayout(b.getAttribute('data-hl'), root); }; }); }

// 6.02: a theme can bring its own layout (the five dial-type themes use the Dial layout). A layout the user picked in Settings always wins.
var THEME_REPLACED = { mocha: 'onyxgold', gadget: 'slatenavy', dracula: 'dusksunset', sand: 'harborbeige', violet: 'prismdark', sunset: 'meadowcoral', embersolarrev: 'embersolar', kyotomatcharev: 'kyotomatcha', royalnavy: 'cyberglass', auroraorb: 'cyberglass', liquidgold: 'cyberglass' }; // 6.10: a saved old id moves to its replacement. 7.47: the removed Royal Navy, Aurora Orb and Liquid Gold go to the app's default theme (cyberglass, as core.js sets for a new user)
var THEME_LAYOUT = { hwgunmetal: 'led', hwgunmetalmixed: 'led', hwcarboncyan: 'led', hwcarboncyanmixed: 'led', hwtitanium: 'led', hwtitaniummixed: 'led', hwobsidian: 'led', hwobsidianmixed: 'led', hwbronze: 'led', hwbronzemixed: 'led', embersolar: 'dial', kyotomatcha: 'dial', graphitelime: 'dial', midnightemerald: 'dial', royalplum: 'dial', satrana: 'dial', olivecitron: 'dial', pulsenavy: 'dial', pulseemerald: 'dial', pulsemidnight: 'dial', pulsemaroon: 'dial', softblue: 'dial', softcapsule: 'dial', softslate: 'dial', softslateemerald: 'dial', softslateroyal: 'dial', softslateamber: 'dial', softslaterose: 'dial', glasslayer: 'dial', glasscapsule: 'dial', glassclay: 'dial', glassboard: 'dial', planner10: 'dial', vision11: 'dial', earth12: 'dial', fireglass13: 'dial', cyberglass: 'hero', onyxgold: 'hero', slatenavy: 'hero', dusksunset: 'hero', harborbeige: 'hero', prismdark: 'hero', meadowcoral: 'hero', icedial: 'dial', sandring: 'dial', mintarc: 'dial', lavpill: 'dial', graphiteknob: 'dial', railday: 'hero', emberglass: 'hero', greenglass: 'hero', amber3d: 'hero', neoblocks: 'hero', icesquircle: 'hero', silveredge: 'strip', midnightdial: 'dial', rosedial: 'dial', emeralddial: 'dial' };
var THEME_MENU = { hwgunmetal: 'tabs', hwgunmetalmixed: 'tabs', hwcarboncyan: 'tabs', hwcarboncyanmixed: 'tabs', hwtitanium: 'tabs', hwtitaniummixed: 'tabs', hwobsidian: 'tabs', hwobsidianmixed: 'tabs', hwbronze: 'tabs', hwbronzemixed: 'tabs', embersolar: 'tabs', kyotomatcha: 'tabs', graphitelime: 'tabs', midnightemerald: 'tabs', royalplum: 'tabs', satrana: 'tabs', olivecitron: 'tabs', pulsenavy: 'tabs', pulseemerald: 'tabs', pulsemidnight: 'tabs', pulsemaroon: 'tabs', softblue: 'tabs', softcapsule: 'tabs', softslate: 'tabs', softslateemerald: 'tabs', softslateroyal: 'tabs', softslateamber: 'tabs', softslaterose: 'tabs', glasslayer: 'tabs', glasscapsule: 'tabs', glassclay: 'tabs', glassboard: 'tabs', planner10: 'tabs', vision11: 'tabs', earth12: 'tabs', fireglass13: 'tabs', cyberglass: 'side', onyxgold: 'tabs', dusksunset: 'tabs', prismdark: 'tabs', slatenavy: 'tabs', harborbeige: 'tabs', meadowcoral: 'tabs', lavpill: 'tabs', amber3d: 'tabs', neoblocks: 'tabs', silveredge: 'side', icesquircle: 'tabs', railday: 'rail', emberglass: 'side', greenglass: 'side' };
function layoutName() {
  const st = S && S.settings;
  const th = (st && st.theme) || '';
  const byTh = st && st.layoutByTheme;
  // 6.60: a layout he picked while on this theme wins, then the hardware LED default, then his global choice
  if (byTh && byTh[th]) return layoutInfo(byTh[th])[0];
  if (THEME_LAYOUT[th] === 'led') return 'led';
  return layoutInfo((st && st.layout) || (st && THEME_LAYOUT[th]) || '')[0];
}
function isGridLayout() { return layoutName() === 'grid'; }
// 2.13.0: eight styles like the reference sheet (grid menu, side menu, tab bar, FAB menu, bottom sheet,
// three dots, rectangular side rail, rudder). Phones / tablets only: a wide window always shows the sidebar.
var MENU_LAYOUTS = [
  ['side', 'Side menu', 'Drawer that slides in from the left'],
  ['grid', 'Grid menu', 'Drawer with big icon tiles'],
  ['tabs', 'Tab bar', 'Key screens in a bottom bar'],
  ['fab', 'FAB menu', 'A floating button opens the menu'],
  ['sheet', 'Bottom sheet', 'Menu slides up from the bottom'],
  ['overflow', 'Three dots', 'Menu under ⋮ at the top'],
  ['rail', 'Side rail', 'Slim rectangular icon rail, always on'],
  ['rudder', 'Rudder', 'Centre button with screens either side']
];
function menuLayoutInfo(v) { return MENU_LAYOUTS.filter(x => { return x[0] === v; })[0] || MENU_LAYOUTS[0]; }
function menuLayout() {
  const saved = S && S.settings && S.settings.menuLayout;
  return menuLayoutInfo(saved || (layoutName() === 'grid' ? 'tabs' : (layoutName() === 'dial' || layoutName() === 'hero' || layoutName() === 'strip' ? (THEME_MENU[document.documentElement.getAttribute('data-theme')] || 'rail') : 'side')))[0];
}
function applyMenuLayout() {
  const style = menuLayout();
  MENU_LAYOUTS.forEach(x => { document.body.classList.toggle(`nav-style-${x[0]}`, style === x[0]); });
  closeDrawer();
  setDrawerMenuMode(style === 'grid');
  const bn = $('#bottomNav'); if (bn) bn.hidden = style !== 'tabs';
  const navFab = $('#navFab'); if (navFab) navFab.hidden = style !== 'fab';
  const rail = $('#navRail'); if (rail) { rail.hidden = style !== 'rail'; if (style === 'rail' && !rail.innerHTML) rail.innerHTML = navigationRoutes().map(r => { return `<button type="button" data-navroute="${esc(r.tab)}" title="${esc(r.label)}">${r.icon}<span>${esc(railLabel(r))}</span></button>`; }).join(''); }
  const rud = $('#navRudder'); if (rud) rud.hidden = style !== 'rudder';
  closeNavFabMenu();
  closeOverflowMenu(false);
  syncBottomNav();
}
function applyLayout() {
  const b = document.body;
  const cur = layoutName();
  LAYOUTS.forEach(l => { b.classList.toggle(`layout-${l[0]}`, l[0] === cur); });
  applyMenuLayout();
  writeUiHint();
  if (isWide()) closeDrawer();
  syncBottomNav();
  setTimeout(measureBottomNav, 60);
}
function syncBottomNav() {
  $$('#bottomNav [data-bn], #navRudder [data-rd], #navRail [data-navroute]').forEach(b => { const on = (b.getAttribute('data-bn') || b.getAttribute('data-rd') || b.getAttribute('data-navroute')) === tab; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
}
var RAIL_SHORT = { dashboard: 'Home', fundamentals: 'Fundamentals', mfs: 'Funds', fds: 'FDs', sgbs: 'SGBs', bonds: 'Bonds', holdings: 'Holdings', analysis: 'Sectors', family: 'Family', docs: 'Docs', downloads: 'Export', import: 'Import', apikeys: 'API keys' };
function railLabel(r) { return RAIL_SHORT[r.tab] || r.label; }
var QUICK_TILES = [['market', '📡', 'Live market'], ['stocks', '📈', 'Stocks'], ['fundamentals', '🏛️', 'Fundamental & stock analysis'], ['mfs', '🧺', 'Mutual funds'], ['fds', '🏦', 'FDs'], ['sgbs', '🪙', 'SGBs'], ['bonds', '📜', 'Bonds'], ['holdings', '🗂️', 'All holdings'], ['reports', '📊', 'Reports'], ['signals', '📐', 'Signals'], ['analysis', '🧭', 'Analysis'], ['family', '👪', 'Family'], ['profiles', '🪪', 'Profiles'], ['docs', '📁', 'Documents'], ['downloads', '⬇️', 'Downloads'], ['reminders', '⏰', 'Reminders'], ['news', '📰', 'News'], ['import', '📥', 'Import'], ['apikeys', '🔑', 'API keys'], ['settings', '⚙️', 'Settings']];
function quickTilesHtml() {
  return `<div class="qtiles span2">${QUICK_TILES.filter(q => { return debtTabShown(q[0]); }).map(q => { return `<button type="button" class="qtile" data-qt="${q[0]}"><span class="qi">${q[1]}</span><span>${esc(q[2])}</span></button>`; }).join('')}</div>`;
}
// ---------------- bull & bear cover start-up splash (2.14.4) (markup in index.html so it paints before the app loads) ----------------
// 6.105: the cover was held for a full 3.2 seconds on every open, even when the portfolio and the last prices were
// already on the device and the first screen had already been painted behind it. That is what made a warm open feel
// slow. A returning device with data gets the cover out of the way in 0.6s; only a first open, with nothing stored
// yet, keeps the whole brand moment.
function splashHoldMs(firstRun) { return firstRun ? 3200 : 600; }
function hideSplash(now, done) {
  const sp = $('#splash');
  if (done) hideSplash._done = done;
  if (!sp) { if (hideSplash._done) { hideSplash._done(); hideSplash._done = null; } return; }
  if (sp.classList.contains('out')) {
    const alreadyDone = hideSplash._done; hideSplash._done = null;
    if (alreadyDone) alreadyDone();
    return;
  }
  const t0 = window.__splashT0 || Date.now();
  let firstRun = true;
  try {
    firstRun = !(window.CACHE && CACHE.lastRefresh) && !(typeof S !== 'undefined' && S && S.holdings && S.holdings.length);
  } catch (e) { firstRun = true; }
  // 7.04: a moving cover gets its full 3.2s on every open (a 0.6s warm open ended before the video showed)
  const vidLeft = document.querySelector('#splash .splash-video') ? 3200 - (Date.now() - t0) : 0;
  const wait = now ? 0 : Math.max(0, splashHoldMs(firstRun) - (Date.now() - t0), vidLeft);
  clearTimeout(hideSplash._t);
  hideSplash._t = setTimeout(() => {
    sp.classList.add('out'); updateThemeColor();
    setTimeout(() => {
      if (sp.parentNode) sp.parentNode.removeChild(sp);
      const after = hideSplash._done; hideSplash._done = null;
      if (after) after();
    }, 450);
  }, wait);
}
function updateThemeColor() {
  const th = themeInfo(S.settings.theme || 'auto');
  const sysDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = th[2] === null ? sysDark : th[2];
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) { meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.appendChild(meta); }
  meta.setAttribute('content', th[3] || (dark ? '#0d1017' : '#f4f6fb'));
}
function menuColorMode() {
  const mode = S && S.settings && S.settings.menuColor;
  return mode === 'dark' || mode === 'light' || mode === 'custom' ? mode : 'default';
}
function menuIconColorMode() {
  const mode = S && S.settings && S.settings.menuIconColor;
  return mode === 'theme' || mode === 'colorful' ? mode : 'default';
}
function menuCustomColor() {
  const color = S && S.settings && S.settings.menuCustomColor;
  return typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) ? color : '#2b3040';
}
function applyMenuColor() {
  const d = document.documentElement;
  const mode = menuColorMode();
  d.classList.toggle('menu-dark', mode === 'dark');
  d.classList.toggle('menu-light', mode === 'light');
  d.classList.toggle('menu-custom', mode === 'custom');
  d.setAttribute('data-menu-icons', menuIconColorMode());
  ['--menu-bg', '--menu-card', '--menu-text', '--menu-muted', '--menu-line'].forEach(name => { d.style.removeProperty(name); });
  if (mode === 'custom') {
    const hex = menuCustomColor();
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const light = (r * 299 + g * 587 + b * 114) / 1000 > 150;
    d.style.setProperty('--menu-bg', hex);
    d.style.setProperty('--menu-card', 'color-mix(in srgb, var(--menu-bg) 90%, var(--menu-text))');
    d.style.setProperty('--menu-text', light ? '#202633' : '#eef2f8');
    d.style.setProperty('--menu-muted', light ? '#606a78' : '#a4aec1');
    d.style.setProperty('--menu-line', light ? 'rgba(20,30,45,.16)' : 'rgba(255,255,255,.16)');
  }
}
function applyAppName() {
  if (!window.AppName || !S) return;
  const n = AppName.get(S.settings);
  APP_NAME = n.name; APP_FAMILY = n.sub;
  const t = $('#tbTitle'); if (t && tab === 'dashboard') t.textContent = APP_NAME;
  const ts = $('#tbSub'); if (ts) ts.textContent = APP_FAMILY;
  const sb = $('.side-brand b'); if (sb) sb.textContent = APP_NAME;
  const ss = $('.side-brand .sb-sub'); if (ss) ss.textContent = APP_FAMILY;
  const hn = $('#mktHero .mh-gold'); if (hn) hn.textContent = APP_NAME;
  const hs = $('#mktHero .mh-sub'); if (hs) hs.textContent = APP_FAMILY;
  if (tab === 'dashboard') document.title = APP_NAME + ' · ' + APP_FAMILY;
}
function applyTheme() {
  applyAppName();
  applyDataStyle();
  let th = S.settings.theme || 'auto';
  if (THEME_REPLACED[th]) { th = S.settings.theme = THEME_REPLACED[th]; try { saveUi(); } catch (e) { } }
  const ti = themeInfo(th);
  const sysDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = ti[2] === null ? sysDark : ti[2];
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.setAttribute('data-theme', ti[2] === null ? (dark ? 'dark' : 'light') : ti[0]);
  document.documentElement.classList.toggle('fx3d', FX3D.indexOf(ti[0]) >= 0);
  // 6.01: glass themes skip backdrop blur on low-end phones, data saver and reduced transparency (solid cards instead)
  try { const nv = navigator, cn = nv.connection || {}; document.documentElement.classList.toggle('no-blur', !!(cn.saveData || (nv.deviceMemory && nv.deviceMemory <= 3) || (nv.hardwareConcurrency && nv.hardwareConcurrency <= 4) || (window.matchMedia && window.matchMedia('(prefers-reduced-transparency: reduce)').matches))); } catch (e) { }
  applyMenuColor();
  refreshNavThemeControls();
  if (document.body) THEMES.forEach(t => { document.body.classList.toggle(`theme-${t[0]}`, t[0] === ti[0]); });
  if (Bridge && Bridge.setStatusBar) try { Bridge.setStatusBar(dark); } catch (e) { }
  const splash = $('#splash');
  if (!splash || splash.classList.contains('out')) updateThemeColor();
  applyAppearance();
  applyPrivacy();
  if (document.body && S && !document.body.classList.contains('layout-' + layoutName())) { try { applyLayout(); } catch (e) { } }
  if (document.body && (layoutName() === 'dial' || layoutName() === 'hero' || layoutName() === 'strip')) { try { applyMenuLayout(); } catch (e) { } } // Dial layout: the Lavender Pill theme uses the tab bar, the rest the round rail
  writeUiHint();
  setTimeout(measureBottomNav, 60); // icon tiles make the bottom bar taller in some themes
}
// 2.18.0: privacy mode. An eye in the top bar blurs every amount (css/kits-2-18.css, body.amt-hide); press and hold an
// amount to peek. settings.hideAmt = on now, settings.hideAmtOpen = start hidden every time the app opens.
function applyPrivacy() {
  if (!S || !document.body) return;
  const on = !!S.settings.hideAmt;
  let eye = $('#btnEye');
  document.body.classList.toggle('amt-hide', on);
  if (!eye) {
    eye = document.createElement('button'); eye.type = 'button'; eye.id = 'btnEye'; eye.className = 'icon-btn';
    eye.onclick = () => { S.settings.hideAmt = !S.settings.hideAmt; save(); applyPrivacy(); toast(S.settings.hideAmt ? 'Amounts hidden' : 'Amounts shown'); };
    const right = $('.tb-right'); if (right) right.insertBefore(eye, right.firstChild);
  }
  eye.textContent = on ? '🙈' : '👁';
  eye.setAttribute('aria-pressed', String(on));eye.setAttribute('aria-label', on ? 'Show amounts' : 'Hide amounts');eye.title = on ? 'Show amounts' : 'Hide amounts';
}
// 2.13.0: Settings > Theme extras (font, background pattern, card style, corners, side-menu tone, desktop sidebar).
// Pure attribute / CSS-variable changes on <html>: no re-render, so switching is instant.
function applyAppearance() {
  if (!S || !window.ThemeOpts) return;
  const a = ThemeOpts.appearance(S.settings);
  const d = document.documentElement;
  if (a.font) d.style.setProperty('--font', a.font); else d.style.removeProperty('--font');
  d.setAttribute('data-pattern', a.pattern);
  d.setAttribute('data-cstyle', a.cardStyle);
  d.setAttribute('data-corners', a.corners);
  if (a.sideTone) d.setAttribute('data-side', a.sideTone); else d.removeAttribute('data-side');
  d.classList.toggle('side-rail', a.sidebar === 'rail');
  d.classList.toggle('ui3d', a.ui3d === 'on'); // 4.15: opt-in soft 3D look (css/ui3d.css), off by default
  d.classList.toggle('carved-title', a.carved === 'on'); // 3.16: opt-in carved app name (css/kits-3-16.css)
}
// what the inline script in index.html applies before the app loads (no flash of the wrong theme / font)
function writeUiHint() {
  if (!S) return;
  const d = document.documentElement;
  const a = window.ThemeOpts ? ThemeOpts.appearance(S.settings) : {};
  try { localStorage.setItem('fp_ui_hint', JSON.stringify({ appName: APP_NAME, appSub: APP_FAMILY, dark: d.classList.contains('dark'), theme: d.getAttribute('data-theme') || '', layout: layoutName(), font: a.font || '', pattern: a.pattern || '', cstyle: a.cardStyle || '', corners: a.corners || '', side: a.sideTone || '', rail: a.sidebar === 'rail', carved: a.carved === 'on', ui3d: a.ui3d === 'on', menuColor: menuColorMode(), menuCustomColor: menuColorMode() === 'custom' ? menuCustomColor() : '', menuIconColor: menuIconColorMode(), menuDark: menuColorMode() === 'dark' })); } catch (e) { }
}
// 2.13.0: appearance taps are saved on this device only, coalesced (one write for a burst of taps). They do not
// mark the portfolio as changed, so no encrypted Google Drive upload of the whole portfolio runs per tap; the
// choice still travels with the next real data sync.
var uiSaveT = 0;
function saveUi() {
  clearTimeout(uiSaveT);
  uiSaveT = setTimeout(flushUi, 400);
}
function flushUi() {
  if (!uiSaveT) return; clearTimeout(uiSaveT); uiSaveT = 0;
  try { localStorage.setItem(STATE_KEY, JSON.stringify(S)); } catch (e) { toast('Could not save: device storage is full'); }
}
function ctx() { return { quotes: CACHE.quotes, navs: CACHE.navs }; }
function member(id) { return S.members.filter(m => { return m.id === id; })[0]; }
function memberColor(id, i) { const m = member(id); return (m && m.color) || Charts.PALETTE[(i || 0) % Charts.PALETTE.length]; }
function initials(n) { return String(n || '?').split(/\s+/).map(w => { return w[0]; }).join('').slice(0, 2).toUpperCase(); }
var CLASS_COLOR = { stock: '#3d6bff', mf: '#00b894', fd: '#fdcb6e', ppf: '#e17055', epf: '#a685ff', nps: '#00cec9', gold: '#f1c40f', sgb: '#d4a017', bond: '#636e72', realestate: '#fd79a8', crypto: '#ff9f43', other: '#95a5a6' };
var CLASS_ICON = { stock: '📈', mf: '🧺', fd: '🏦', ppf: '🛡️', epf: '🏢', nps: '👴', gold: '🪙', sgb: '🪙', bond: '📜', realestate: '🏠', crypto: '₿', other: '💼' };

function updateHeader() {
  const titles = { dashboard: APP_NAME, stocks: 'Stocks', fundamentals: 'Fundamental & stock analysis', mfs: 'Mutual funds', fds: 'Fixed deposits', sgbs: 'Sovereign Gold Bonds', bonds: 'Bonds', holdings: 'Holdings', reports: 'Reports', signals: 'Signals', news: 'News', import: 'Import', settings: 'Settings', family: 'Family', analysis: 'Analysis', profiles: 'Profiles', docs: 'Documents', apikeys: 'API keys & live data', themes: 'Theme', market: 'Live market', downloads: 'Downloads', reminders: 'Reminders', breadth: 'Market breadth', scans: 'Scans', candle: 'Candle', screener: 'Screener', datacheck: 'Data check', calls: 'Live calls' }; // 6.14: breadth and scans were missing, so the top bar fell back to the app name on those screens
  $('#tbTitle').textContent = titles[tab] || APP_NAME;
  const tbs = $('#tbSub'); if (tbs) tbs.hidden = tab !== 'dashboard';
  document.body.classList.toggle('on-home', tab === 'dashboard');
  const tbb = $('#tbBack'); if (tbb && !tbb._b) { tbb._b = 1; tbb.onclick = () => { if (window.__onBack) window.__onBack(); }; } // 6.06: back arrow on inner pages when there is no menu button
  document.title = tab !== 'dashboard' && titles[tab] ? titles[tab] + ' · ' + APP_NAME : APP_NAME + ' · ' + APP_FAMILY;
  $('#memberChipLabel').textContent = (personFilter ? '👤 ' : (memberFilter ? '📁 ' : '')) + scopeName() + (clsApplies() ? ` · ${viewClsLabel(clsFilter)}` : '');
  $('#memberChip').style.display = (tab === 'dashboard' || tab === 'holdings' || tab === 'stocks' || tab === 'mfs' || tab === 'fds' || tab === 'sgbs' || tab === 'bonds' || tab === 'reports' || tab === 'signals' || tab === 'news' || tab === 'analysis') ? '' : 'none';
  const open = C.isMarketOpen();
  const ms = $('#mktStatus'); ms.textContent = open ? '● Market open' : 'Market closed'; ms.classList.toggle('open', open);
}

var renderSummaryMemo = null;
function summarizeForRender(opts) {
  const options = opts || {};
  if (!renderSummaryMemo) return C.summarize(S, ctx(), options);
  const key = JSON.stringify([
    options.memberId || '',
    options.memberIds ? options.memberIds.slice().sort() : null,
    options.cls || '',
    !!options.includeClosed,
    options.asOf || null
  ]);
  if (!Object.prototype.hasOwnProperty.call(renderSummaryMemo, key)) renderSummaryMemo[key] = C.summarize(S, ctx(), options);
  return renderSummaryMemo[key];
}
// ---------------- 6.25: the page keeps his place ----------------
// Amit (10 Dec, 7:54am): coming back from a page jumps to the top instead of returning where he was - tapping share and
// coming back, and then everywhere else. One mechanism for every screen, instead of a patch per screen:
//  - every view is identified by its tab and the section inside it (Analysis sector/industry/mcap, Reports, Signals,
//    Scans, Breadth) plus the family scope, and remembers the scroll position it was left at;
//  - a render always rebuilds the screen from current data first and then puts the position back, so a list that changed
//    under him shows fresh rows at his old place, never old rows;
//  - the position is stored in sessionStorage, so a reload comes back to it too (with history.scrollRestoration set to
//    manual, so the browser's own guess cannot fight it);
//  - after the render, the position is re-applied for about a second and a half as lazy screens, charts and price lines
//    add height, and it stops the moment he scrolls himself.
var scrollMem = {}, boxMem = {}, scrollKey = '', scrollWant = null, scrollUserMoved = false, scrollRetryT = [], scrollSaveT = null;
function scrollViewKey() {
  var k = tab || 'dashboard';
  if (k === 'analysis') k += ':' + ((typeof anSec === 'string' && anSec) || 'sector');
  else if (k === 'reports') k += ':' + ((typeof rpSec === 'string' && rpSec) || '');
  else if (k === 'signals') k += ':' + ((typeof sigSec === 'string' && sigSec) || '');
  else if (k === 'scans') k += ':' + ((window.SCN && SCN.sel) || '');
  else if (k === 'breadth') k += ':' + ((window.SCN && SCN.brSel) || '');
  if (typeof isScoped === 'function' && isScoped()) { try { k += '|' + scopeName(); } catch (e) { } }
  return k;
}
function scrollRemember(y) {
  if (!scrollKey) return;
  scrollMem[scrollKey] = Math.round(typeof y === 'number' ? y : window.scrollY);
}
function scrollPersist() {
  try { sessionStorage.setItem('b2_scroll', JSON.stringify({ k: scrollKey, y: scrollMem[scrollKey] || 0 })); } catch (e) { }
}
function scrollRestoreFromStorage() {
  try {
    var v = JSON.parse(sessionStorage.getItem('b2_scroll') || 'null');
    if (v && v.k && typeof v.y === 'number') { scrollMem[v.k] = v.y; scrollBootPending = true; }
  } catch (e) { }
}
// 6.25: some lists scroll inside their own box instead of the page (the holdings list in a compact box is 330 px tall and
// scrolls itself, keyed by data-cbox). A render replaces that box, so its scrollTop is put back the same way as the page:
// the boxes are keyed by data-cbox where there is one, otherwise by their place in the tree.
function scrollBoxKey(el, main) {
  var box = el.closest && el.closest('[data-cbox]');
  if (box) return 'cbox:' + box.getAttribute('data-cbox');
  var parts = [], n = el;
  while (n && n !== main && n.parentNode) {
    var i = 0, c = n;
    while ((c = c.previousElementSibling)) i++;
    parts.unshift(n.tagName.toLowerCase() + ':' + i);
    n = n.parentNode;
  }
  return 'path:' + parts.join('>');
}
function scrollBoxes(main) {
  var out = [];
  if (!main) return out;
  Array.prototype.forEach.call(main.querySelectorAll('*'), function (el) {
    // 7.26: a strip that scrolls sideways (the Reports chip row, the tab strips) keeps its offset across a redraw too.
    // It used to be remembered only when it also scrolled vertically, so the chips jumped back to the left whenever a
    // price refresh landed - the same family of fault as the page jumping to the top.
    if (el.scrollWidth > el.clientWidth + 4) {
      var ox = getComputedStyle(el).overflowX;
      if (ox === 'auto' || ox === 'scroll' || (ox === 'hidden' && /(^|\s)chips(\s|$)|tabstrip|hscroll/.test(el.className || ''))) {
        out.push({ k: 'h:' + scrollBoxKey(el, main), left: el.scrollLeft });
      }
    }
    if (el.scrollHeight <= el.clientHeight + 4) return;
    var oy = getComputedStyle(el).overflowY;
    if (oy !== 'auto' && oy !== 'scroll') return;
    out.push({ k: scrollBoxKey(el, main), top: el.scrollTop });
  });
  return out;
}
// the element a saved key belongs to, shared by the vertical and the horizontal restore
function scrollBoxEl(main, k) {
  if (!main) return null;
  if (k.indexOf('cbox:') === 0) {
    var b = main.querySelector('[data-cbox="' + k.slice(5).replace(/"/g, '\\"') + '"]');
    return b ? b.querySelector('.cbox-in') : null;
  }
  var parts = k.slice(5).split('>'), n = main;
  for (var i = 0; i < parts.length && n; i++) { n = n.children[+parts[i].split(':')[1]] || null; }
  return n;
}
function scrollBoxesRestore(main, saved) {
  if (!main || !saved || !saved.length) return;
  saved.forEach(function (s) {
    if (s.k.indexOf('h:') === 0) {
      if (!(s.left > 0)) return;
      var he = scrollBoxEl(main, s.k.slice(2));
      if (he) he.scrollLeft = s.left;
      return;
    }
    if (!(s.top > 0)) return;
    var el = scrollBoxEl(main, s.k);
    if (el) el.scrollTop = s.top;
  });
}
var scrollApplyFn = null, scrollDeadline = 0, scrollRO = null, scrollBootPending = false;
function scrollRestoreTo(y, holdMs) {
  scrollRetryT.forEach(clearTimeout); scrollRetryT = [];
  // 7.107: a re-render of the screen he is already on must not re-apply a position. This ran on every render, and each
  // run cleared "he has scrolled" and started a fresh 3.6 seconds of timed scrollTo retries plus a ResizeObserver that
  // re-applied the same position whenever the body changed size - so anything that repaints and nudges the page height
  // (the hero, a price tick) pulled the page up and down under him. If the page is already where it should be, nothing
  // happens at all.
  if (Math.abs((window.scrollY || 0) - (y || 0)) <= 2 && scrollWant === null) return;
  scrollUserMoved = false; // a fresh restore: what he did before this moment must not block it
  scrollWant = y > 0 ? Math.round(y) : 0;
  var hold = holdMs || 3600;
  scrollDeadline = Date.now() + hold;
  scrollApplyFn = function () {
    if (scrollUserMoved) return;
    // 7.153: the screen scrolls inside #main (js/app/scrollbox-7-153.js), so its own height is the limit
    var sb = document.documentElement.classList.contains('shell-box') && document.getElementById('main');
    var max = sb ? Math.max(0, sb.scrollHeight - sb.clientHeight) : Math.max(0, (document.documentElement.scrollHeight || 0) - window.innerHeight);
    window.scrollTo(0, Math.min(scrollWant || 0, max));
  };
  scrollApplyFn();
  // a lazy screen, a chart or a price line adds height after this render, and a reload has a whole boot to get through:
  // the position is put back as the page grows, and the moment he scrolls himself it stops
  if (window.ResizeObserver) {
    if (!scrollRO) {
      scrollRO = new ResizeObserver(function () {
        // 7.107: once the restore has settled, or he has taken over, stop observing - the observer is what kept the page
        // moving every time the body resized under a repaint
        if (scrollWant === null || scrollUserMoved || Date.now() > scrollDeadline) { try { scrollRO.disconnect(); } catch (e) { } return; }
        if (scrollApplyFn) scrollApplyFn();
      });
      try { scrollRO.observe(document.body); var mc = document.getElementById('main'); if (mc && document.documentElement.classList.contains('shell-box')) Array.prototype.forEach.call(mc.children, function (c) { scrollRO.observe(c); }); } catch (e) { }
    }
  }
  [80, 200, 450, 900, 1600, 2400, 3400].forEach(function (ms) { if (ms < hold) scrollRetryT.push(setTimeout(function () { if (scrollApplyFn) scrollApplyFn(); }, ms)); });
  scrollRetryT.push(setTimeout(function () { scrollWant = null; }, hold));
}
(function () {
  try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) { }
  window.addEventListener('scroll', function () {
    if (!scrollKey) return;
    // while a restore is still settling, the page's own position is not his position: do not record it
    if (scrollWant !== null && !scrollUserMoved) return;
    scrollMem[scrollKey] = Math.round(window.scrollY);
    clearTimeout(scrollSaveT); scrollSaveT = setTimeout(scrollPersist, 120);
  }, { passive: true });
  ['touchstart', 'wheel', 'keydown', 'pointerdown'].forEach(function (ev) {
    window.addEventListener(ev, function () {
      scrollUserMoved = true; scrollWant = null;
      scrollRetryT.forEach(clearTimeout); scrollRetryT = [];
      scrollRemember();
    }, { passive: true });
  });
})();
// 7.31: a background repaint (render(true): prices, NSE snapshot, relays) never lands in the middle of his finger.
// It waits while he is touching or scrolling the screen or typing in a box on it, and several that arrive close
// together become one. A repaint right after his own tap or choice is never held back.
var RQ = { touching: false, scrollAt: 0, actAt: 0, last: 0, held: false, heldAt: 0, t: 0 };
(function () {
  var on = function (evs, fn) { evs.forEach(function (ev) { window.addEventListener(ev, fn, { passive: true, capture: true }); }); };
  on(['touchstart', 'pointerdown'], function () { RQ.touching = true; });
  on(['touchend', 'touchcancel', 'pointerup', 'pointercancel'], function () { RQ.touching = false; RQ.scrollAt = Date.now(); });
  on(['click', 'change', 'keydown'], function () { RQ.actAt = Date.now(); });
  on(['scroll'], function () { RQ.scrollAt = Date.now(); });
})();
function renderTyping() {
  var a = document.activeElement;
  if (!a || !/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return false;
  if (a.type === 'checkbox' || a.type === 'radio' || a.type === 'button') return false;
  var m = document.getElementById('main');
  return !!(m && m.contains(a));
}
function renderMayRun() {
  var now = Date.now();
  if (now - RQ.actAt < 450) return true;                    // his own tap or choice: show it at once
  if (renderTyping()) return now - RQ.heldAt > 60000;       // never wipe a box he is typing in
  if (RQ.touching || now - RQ.scrollAt < 600) return now - RQ.heldAt > 12000;
  return now - RQ.last >= 900;                              // background repaints at most about once a second
}
function render(keepScroll) {
  if (keepScroll === true && !renderMayRun()) {
    if (!RQ.held) { RQ.held = true; RQ.heldAt = Date.now(); }
    clearTimeout(RQ.t);
    RQ.t = setTimeout(function () { render(true); }, 300);
    return;
  }
  clearTimeout(RQ.t); RQ.held = false; RQ.last = Date.now();
  const previousSummaryMemo = renderSummaryMemo;
  renderSummaryMemo = {};
  try { renderContent(keepScroll); }
  finally { renderSummaryMemo = previousSummaryMemo; }
}
// 2.19.2: today's profit / loss on every screen (the dashboard already shows it in its hero)
function todayStrip(main) {
  const old = $('#todayStrip');if (old) old.remove();
  if (tab === 'dashboard' || !S.holdings || !S.holdings.length) return;
  var t;try { t = C.summarize(S, ctx(), scopeOpts()); } catch (e) { return; }
  if (!t || !t.rows || !t.rows.length) return;
  const d = +t.dayChange || 0;
  const c = cls(d);
  const el = document.createElement('div');el.id = 'todayStrip';el.className = 'today-strip';
  el.innerHTML = `<span>${esc(dayWord())}${(isScoped() ? ` · ${esc(scopeName())}` : '')}</span><b class="${c}">${sgn(d, v => { return C.fmtINR(v, 0); })} <small>${C.fmtPct(t.dayChangePct)}</small></b><span class="muted">Total ${sgn(t.pnl, C.fmtShort)}</span>`;
  el.onclick = () => { setTab('dashboard'); };
  main.insertBefore(el, main.firstChild);
}
function renderContent(keepScroll) {
  if (mfReclassify()) save();
  updateHeader();
  const main = $('#main');
  const boxes = scrollBoxes(main); // 6.25: the lists that scroll inside their own box
  if (scrollKey) boxMem[scrollKey] = boxes; // ... remembered for the view they belong to
  // 6.25: while a sheet is open the page is pinned, so window.scrollY is 0 and the real position is the locked one
  const y = (typeof pageLocked === 'function' && pageLocked()) ? lockY : window.scrollY;
  // every render path remembers where the screen it is replacing was, not just a tab switch (a section switch inside
  // Analysis or Reports is a render too), and keeps the stored copy current for a reload
  // ...but a position measured while a restore is still settling is not his position, so it is not recorded
  if (scrollKey && !(scrollWant !== null && !scrollUserMoved)) { scrollMem[scrollKey] = Math.round(y); scrollPersist(); }
  const lzg = lazyGroupOf(tab); if (lzg && !needReady(lzg)) lazyScreen(main, lzg); /* 3.13: a screen whose code is not loaded yet shows Loading… and renders when it arrives */ else if (tab === 'dashboard') renderDashboard(main);
  else if (tab === 'holdings') renderHoldings(main);
  else if (tab === 'stocks') renderStocks(main);
  else if (tab === 'fundamentals') renderFundamentalAnalysis(main);
  else if (tab === 'screener') renderScreener(main);
  else if (tab === 'datacheck') renderDataCheck(main);
  else if (tab === 'calls') renderCalls(main);   // 6.104: broker calls, published by the brokers, dated   // 6.94: what is stored, what is missing, by name
  else if (tab === 'mfs') renderMfs(main);
  else if (tab === 'fds') renderFds(main);
  else if (tab === 'sgbs') renderDebt(main, 'sgb');
  else if (tab === 'bonds') renderDebt(main, 'bond');
  else if (tab === 'reports') renderReports(main);
  else if (tab === 'signals') renderSignals(main);
  else if (tab === 'scans') renderScans(main);
  else if (tab === 'breadth') renderBreadth(main);
  else if (tab === 'candle') renderCandle(main);
  else if (tab === 'news') renderNews(main);
  else if (tab === 'import') renderImport(main);
  else if (tab === 'family') renderFamily(main);
  else if (tab === 'analysis') renderAnalysis(main);
  else if (tab === 'profiles') renderProfiles(main);
  else if (tab === 'docs') renderDocs(main);
  else if (tab === 'apikeys') renderApiKeys(main);
  else if (tab === 'themes') renderThemesTab(main);
  else if (tab === 'market') { if (window.Market) window.Market.renderTab(main); else { main.innerHTML = '<div class="card"><div class="muted">Loading live market…</div></div>'; need('market').then(() => { window.Market.init(window.DP); if (tab === 'market') render(true); }, e => { main.innerHTML = `<div class="card loss">Live market could not load: ${esc(e.message)}</div>`; }); } }
  else if (tab === 'downloads') renderDownloads(main);
  else if (tab === 'reminders') renderReminders(main);
  else renderSettings(main);
  todayStrip(main);
  if (window.applyViewMode) applyViewMode(main);
  syncFab();
  syncDebtNav();
  debtMigNotice();
  // 6.25: keep the place. A render is never a reason to jump to the top: with keepScroll the position is the one the
  // screen had before this render (or the one still being restored), otherwise the position this view was left at.
  const vk = scrollViewKey();
  const want = keepScroll ? ((scrollWant !== null && !scrollUserMoved && scrollKey === vk) ? scrollWant : y) : (scrollMem[vk] || 0);
  scrollKey = vk;
  scrollMem[vk] = Math.round(want);
  scrollBoxesRestore(main, boxMem[vk] || []);
  if (typeof pageLocked === 'function' && pageLocked()) scrollWant = Math.round(want);
  else { scrollRestoreTo(want, scrollBootPending ? 9000 : 0); scrollBootPending = false; }
  const top = sheetStack[sheetStack.length - 1];
  if (top && top.refresh) top.refresh();
  syncBackGuard();
}

var tabHist = [];
function setTab(t, fromBack) {
  scrollRemember(); // 6.25: remember where this screen was before it is replaced
  if (t === 'stockanalysis') { t = 'fundamentals'; fundamentalSection = 'stock'; }
  else if (t === 'candles') { t = 'fundamentals'; fundamentalSection = 'candles'; }
  if (!fromBack && t !== tab) { tabHist.push(tab); if (tabHist.length > 30) tabHist.shift(); }
  if (t === 'dashboard') tabHist = [];
  tab = t;
  try { sessionStorage.setItem('b2_tab', t); } catch (e) { } // 2.19.7: a reload comes back to this screen
  $$('#tabbar button').forEach(b => { const on = b.getAttribute('data-tab') === t; b.classList.toggle('active', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  if (window.menuSubsApply) menuSubsApply();
  const main = $('#main'); main.classList.remove('fade-in'); void main.offsetWidth; main.classList.add('fade-in');
  syncBottomNav();
  render();
  if (typeof scrBgBadge === 'function') scrBgBadge(); // 7.34: the Screener's background pill shows or hides with the screen
  if (S.settings.sidePanel) renderSidePanel();
  if ($('#drawerRp') && S.settings.drawerRpOpen) renderDrawerReports();
}

// ---------------- shared UI helpers (tables, bars, treemap, heat) ----------------
var A = window.Analytics;
function isWide() { return !!(window.matchMedia && window.matchMedia('(min-width: 1000px)').matches); }
function isDark() { return document.documentElement.classList.contains('dark'); }
function applyDataStyle() { document.documentElement.setAttribute('data-style', S && S.settings.dataStyle === 'column' ? 'column' : 'heat'); }
function heatBg(pct, cap) {
  if (dataStyle() === 'column') return '';
  if (pct === null || pct === undefined || isNaN(pct) || !pct) return '';
  let a = Math.min(1, Math.abs(pct) / (cap || 5)); a = 0.08 + a * 0.32;
  return `background:${(pct > 0 ? 'rgba(16,163,94,' : 'rgba(224,56,74,')}${a.toFixed(2)})`;
}
// 2.7.9: folder / person rows tinted by overall return (heat style only): green gain, red loss, min alpha .10, full at ~100%
function retTint(pct) {
  if (dataStyle() !== 'heat' || pct === null || pct === undefined || !isFinite(pct) || !pct) return '';
  const a = 0.10 + Math.min(1, Math.abs(pct) / 100) * 0.30;
  return ` style="background:${(pct > 0 ? 'rgba(16,163,94,' : 'rgba(224,56,74,')}${a.toFixed(2)})"`;
}
function tintCls(pct) { return dataStyle() === 'heat' && isFinite(pct) && pct ? ' ret-tint' : ''; }
function fmtPctCell(v, cap) { return `<td class="num" style="${heatBg(v, cap)}"><span class="${cls(v)}">${C.fmtPct(v)}</span></td>`; }
// 3.14: Today column: today's ₹ move per share / unit on top, % change under it (the Day P&L column next to it has the total)
function dayPctCell(v, chg, nav) { return `<td class="num" style="${heatBg(v, 5)}">${(isFinite(chg) ? `<small class="d-u">${unitMoveHtml(chg, nav)}</small>` : '')}<span class="${cls(v)}">${C.fmtPct(v)}</span></td>`; }
function money(v) { return C.fmtINR(v, 0); }
function moneyS(v) { return sgn(v, x => { return C.fmtINR(x, 0); }); }
function istDayKey(ms) { return new Date((ms || Date.now()) + 5.5 * 3600000).toISOString().slice(0, 10); }
function fmtDay(ms) { return ms ? new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—'; }
function fmtTime(ms) { return ms ? new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '—'; }
function memberDot(id) { const m = member(id); return `<i class="dot" style="background:${esc((m && m.color) || '#999')}"></i>`; }
function priceTag(src) { if (src === 'manual') return ' <span class="badge" title="No market price: value per share set by you">YOUR VALUE</span>'; if (src === 'file') return ' <span class="badge" title="Price from the imported statement">STATEMENT PRICE</span>'; return src === 'cost' ? ' <span class="badge warn" title="No price from any source: kept out of the trading total, still in the total at what it cost">NON-TRADING</span>' : (src === 'stale' ? ' <span class="badge" title="Latest refresh failed: last known price">LAST KNOWN</span>' : ''); }

// Sortable table. cols: [{k, label, v(item) -> sort value, td(item) -> '<td>..</td>', hideSm}]
var TSORT = {};
// 7.190: on a phone a report row is the same card shape as a holding row - the thing the row is about and its main
// figure on the first line, then every other column as small label and value pairs, two to a line, and a hairline above
// the last pair. Nothing is dropped, merged or recomputed: each line prints the very cell the table prints, and the
// table itself stays in the DOM (hidden on a phone) so the CSV and Excel buttons still read it exactly as before.
function repPhone() { try { return !!(window.matchMedia && window.matchMedia('(max-width: 699px)').matches); } catch (e) { return false; } }
function repCardHtml(it, cols, opts) {
  const cells = cols.map(c => { return { label: stripTags(c.label), html: String(c.td(it)).replace(/^<td[^>]*>/, '').replace(/<\/td>$/, '') }; });
  cells.forEach(c => { c.txt = stripTags(c.html); c.bare = !/[₹%]|[A-Za-z]/.test(c.txt); });
  const one = cells[0] || { label: '', html: '' };
  let x = `<div class="rep-card"${(opts.rowAttr ? opts.rowAttr(it) : '')}><div class="rc-l1"><span class="rc-t">${one.html}</span>${(cells[1] ? `<span class="rc-main">${(cells[1].bare ? `<span class="rc-mk">${cells[1].label}</span> ` : '')}${cells[1].html}</span>` : '')}</div>`;
  const rest = cells.slice(2);
  for (let i = 0; i < rest.length; i += 2) {
    const a = rest[i], b = rest[i + 1];
    const last = (i + 2 >= rest.length);
    x += `<div class="rc-l${(last && rest.length > 1 ? ' rc-last' : '')}"><span class="rc-k">${a.label} ${a.html}</span>${(b ? `<span class="rc-k">${b.label} ${b.html}</span>` : '')}</div>`;
  }
  return x + '</div>';
}
function tableHtml(id, cols, items, opts) {
  opts = opts || {};
  const st = TSORT[id] || (TSORT[id] = { k: opts.sort || cols[0].k, dir: opts.dir || 'desc' });
  const col = cols.filter(c => { return c.k === st.k; })[0] || cols[0];
  let list = items.slice();
  if (col.v) list.sort((a, b) => {
    const x = col.v(a);
    const y = col.v(b);
    const xn = x === null || x === undefined || (typeof x === 'number' && isNaN(x));
    const yn = y === null || y === undefined || (typeof y === 'number' && isNaN(y));
    if (xn && yn) return 0;if (xn) return 1;if (yn) return -1;
    if (typeof x === 'string') return st.dir === 'asc' ? x.localeCompare(y) : y.localeCompare(x);
    return st.dir === 'asc' ? x - y : y - x;
  });
  if (opts.limit) list = list.slice(0, opts.limit);
  const sortable = cols.filter(c => { return c.v; });
  let h = sortable.length > 1 ? `<div class="tbl-sort"><button type="button" class="chip" data-tsort="${esc(id)}">⇅ ${stripTags(col.label)}${(st.dir === 'asc' ? ' ↑' : ' ↓')}</button></div>` : '';
  h += `<div class="tbl-wrap cardwrap${(opts.card ? ' rp-tbl-wrap' : '')}"><table class="tbl cardify" data-tbl="${esc(id)}"><thead><tr>`;
  cols.forEach(c => { h += `<th class="${(c.num ? 'num ' : '')}${(c.hideSm ? 'hide-sm ' : '')}${(c.v ? 'sortable' : '')}${(st.k === c.k ? ' on' : '')}"${(c.v ? ` data-sort="${c.k}"` : '')}>${c.label}${(st.k === c.k ? (st.dir === 'asc' ? ' ▲' : ' ▼') : '')}</th>`; });
  h += '</tr></thead><tbody>';
  if (!list.length) h += `<tr><td colspan="${cols.length}" class="muted" style="text-align:center;padding:18px">${esc(opts.empty || 'Nothing to show')}</td></tr>`;
  list.forEach(it => {
    const attr = opts.rowAttr ? opts.rowAttr(it) : '';
    h += `<tr${attr}>${cols.map(c => { const td = c.td(it).replace(/^<td/, `<td data-label="${esc(stripTags(c.label))}"`); return c.hideSm ? td.replace(/^<td( class=")?/, (m0, q) => { return q ? '<td class="hide-sm ' : '<td class="hide-sm"'; }) : td; }).join('')}</tr>`;
  });
  if (opts.foot) { let fi = 0; h += `<tr class="tfoot">${opts.foot.replace(/<td/g, () => { const c = cols[fi++]; return c ? `<td data-label="${esc(stripTags(c.label))}"` : '<td'; })}</tr>`; }
  h += '</tbody></table></div>';
  if (opts.card) {
    h += `<div class="rp-cards" data-rpcards="${esc(id)}">`;
    h += list.length ? list.map(opts.card).join('') : `<div class="muted" style="text-align:center;padding:18px">${esc(opts.empty || 'Nothing to show')}</div>`;
    if (opts.footCard) h += opts.footCard;
    h += '</div>';
  } else if (repPhone()) {
    // 7.190: the same rows as cards for a phone, beside the table rather than instead of it
    h = h.replace('<div class="tbl-wrap cardwrap"><table class="tbl cardify"', '<div class="tbl-wrap cardwrap rep-table"><table class="tbl cardify"');
    h += '<div class="rep-cards">' + (list.length ? list.map(it => { return repCardHtml(it, cols, opts); }).join('') : `<div class="rep-card"><div class="rc-l1"><span class="rc-t muted">${esc(opts.empty || 'Nothing to show')}</span></div></div>`) + '</div>';
  }
  return h;
}
var _stripMemo = {};
function stripTags(s) {
  const k = String(s);
  if (k.indexOf('<') < 0 && k.indexOf('&') < 0) return k;
  if (_stripMemo[k] !== undefined) return _stripMemo[k];
  const txt = new DOMParser().parseFromString(k, 'text/html').body.textContent || '';
  if (Object.keys(_stripMemo).length < 500) _stripMemo[k] = txt;
  return txt;
} // DOMParser does not run scripts or load images
// 4.25: every report table gets CSV / Excel buttons (exports the rows as shown, in the current sort order)
function tableRowsOf(tbl) {
  const cellText = td => { return Array.prototype.map.call(td.childNodes, n => { return (n.textContent || '').replace(/\s+/g, ' ').trim(); }).filter(Boolean).join(' · '); };
  const head = Array.prototype.map.call(tbl.querySelectorAll('thead th'), th => { return th.textContent.replace(/ [▲▼]$/, '').replace(/\s+/g, ' ').trim(); });
  const rows = [head];
  tbl.querySelectorAll('tbody tr').forEach(tr => { const tds = tr.querySelectorAll('td'); if (tds.length === 1 && tds[0].colSpan > 1) return; rows.push(Array.prototype.map.call(tds, cellText)); });
  return rows;
}
function exportTable(tbl, kind, id) {
  const rows = tableRowsOf(tbl);
  if (rows.length < 2) return toast('Nothing to export');
  const day = isoDay(new Date());
  const base = ('MarketView-' + (tab || 'report') + '-' + String(id).replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') + '-' + day).replace(/-+/g, '-');
  if (kind === 'csv') { saveFile(base + '.csv', 'text/csv;charset=utf-8', '\ufeff' + rows.map(r => { return r.map(v => { return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n')); return; }
  const go = () => {
    const num = v => { const t = String(v).replace(/[₹,\s+%]/g, ''); return /^-?\d+(\.\d+)?$/.test(t) && !/^0\d/.test(t) ? parseFloat(t) : v; };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows.map((r, i) => { return i ? r.map(num) : r; })), 'Report');
    const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    downloadBlob(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), base + '.xlsx');
    toast('Downloaded ' + base + '.xlsx');
  };
  if (window.XLSX && XLSX.write) go(); else need('xlsx').then(go, () => { toast('Excel export is unavailable: the spreadsheet library did not load.'); });
}
function addTableExports(el) {
  $$('table[data-tbl]', el).forEach(tbl => {
    const wrap = tbl.closest('.tbl-wrap'); if (!wrap || (wrap.previousElementSibling && wrap.previousElementSibling.classList.contains('tbl-export'))) return;
    if (tbl.querySelectorAll('tbody tr').length < 1 || tbl.querySelector('tbody td[colspan]')) return;
    const id = tbl.getAttribute('data-tbl');
    const bar = document.createElement('div'); bar.className = 'tbl-export';
    bar.innerHTML = '<button type="button" data-ex="csv" aria-label="' + bi('Download this table as CSV', 'यह तालिका CSV में सहेजें') + '">' + bi('⬇ CSV', '⬇ CSV सहेजें') + '</button><button type="button" data-ex="xlsx" aria-label="' + bi('Download this table as Excel', 'यह तालिका Excel में सहेजें') + '">' + bi('⬇ Excel', '⬇ Excel सहेजें') + '</button>';
    bar.onclick = e => { const b = e.target.closest('[data-ex]'); if (b) exportTable(tbl, b.getAttribute('data-ex'), id); };
    wrap.parentNode.insertBefore(bar, wrap);
  });
}
function bindTables(el, rerender) {
  addTableExports(el);
  $$('[data-tsort]', el).forEach(b => {
    b.onclick = () => {
      const id = b.getAttribute('data-tsort');
      const st = TSORT[id];
      const tbl = $(`table[data-tbl="${id}"]`, el);
      if (!tbl) return;
      const opts = $$('th[data-sort]', tbl).map(th => { const k = th.getAttribute('data-sort'); return { label: th.textContent.replace(/ [▲▼]$/, '') + (st.k === k ? (st.dir === 'asc' ? '  ↑ (tap to flip)' : '  ↓ (tap to flip)') : ''), value: k, on: st.k === k }; });
      picker('Sort by', opts, k => { if (st.k === k) st.dir = st.dir === 'asc' ? 'desc' : 'asc'; else { st.k = k; st.dir = 'desc'; } rerender(); });
    };
  });
  $$('th[data-sort]', el).forEach(th => {
    th.onclick = () => {
      const id = th.closest('table').getAttribute('data-tbl');
      const k = th.getAttribute('data-sort');
      const st = TSORT[id];
      if (st.k === k) st.dir = st.dir === 'asc' ? 'desc' : 'asc'; else { st.k = k; st.dir = 'desc'; }
      rerender();
    };
  });
  $$('tr[data-sym], .rep-card[data-sym]', el).forEach(tr => { tr.onclick = () => { openStockBySym(tr.getAttribute('data-sym')); }; });
  $$('.hcard[data-sym]', el).forEach(tr => { tr.onclick = () => { openStockBySym(tr.getAttribute('data-sym')); }; });
  $$('tr[data-pf], .hcard[data-pf], .rep-card[data-pf]', el).forEach(tr => { tr.onclick = () => { openPortfolioReport(tr.getAttribute('data-pf')); }; });
  $$('tr[data-id], .hcard[data-id], .rep-card[data-id]', el).forEach(tr => { tr.onclick = () => { openHolding(tr.getAttribute('data-id')); }; });
}
function openStockBySym(ys) {
  const h = S.holdings.filter(x => { return x.type === 'stock' && C.yahooSymbol(x.symbol, x.exchange) === ys && inScope(x.memberId); })[0] ||
    S.holdings.filter(x => { return x.type === 'stock' && C.yahooSymbol(x.symbol, x.exchange) === ys; })[0];
  if (h) openStockSheet(h.id);
}
function stockNameTd(a) {
  const nm = a.name && a.name !== a.label ? a.name : '';
  const code = a.isin && C.isCodeLike(a.symbol) ? a.isin : (C.isCodeLike(a.symbol) ? C.cleanSymbol(a.symbol) : '');
  return `<td class="nm"><b>${esc(a.label || a.symbol)}</b>${priceTag(a.priceSource)}<small>${esc([nm, code].filter(Boolean).join(' · '))}${(a.memberIds && a.memberIds.length && !memberFilter ? ` · ${a.memberIds.map(memberDot).join('')}` : '')}</small></td>`;
}
// 3.14: today's move per share / unit in ₹ (LTP or NAV minus the previous close). NaN when the day move is unknown
// (no current quote, no real previous close, implausible move), so it shows nothing rather than ₹0.
function unitMove(price, prev, known) { return known && price > 0 && prev > 0 ? price - prev : NaN; }
function unitMoveRound(d, nav) {
  const dec = nav && Math.abs(d) < 1 ? 4 : 2;
  const f = Math.pow(10, dec);
  const v = Math.round(d * f) / f;
  return { v: v === 0 ? 0 : v, dec: dec };
}
function fmtUnitMove(d, nav) {
  if (!isFinite(d)) return '—';
  const u = unitMoveRound(d, nav);
  return (u.v > 0 ? '+' : '') + C.fmtINR(u.v, u.dec);
}
// 6.31: the one "today" line for a stock. The number is (price - previous close) of the same session and nothing else.
// When that cannot be known the line says why, in the app's language, instead of leaving a gap or borrowing the entry
// price. 'big' shows the real move and says it is not counted in today's total.
function dayMoveHtml(m) {
  if (!m || !m.dayKnown || !(m.price > 0) || !(m.prevClose > 0)) return '';
  const d = m.price - m.prevClose, p = d / m.prevClose * 100;
  return `<span class="${cls(d)}">${sgn(d, v => { return C.fmtNum(v, 2); })} (${C.fmtPct(p)}) ${bi('today', 'आज')}</span>`;
}
function dayWhyHtml(m) {
  if (!m) return '';
  if (m.dayKnown) return '';
  const why = m.dayWhy || '';
  let t = '';
  if (why === 'big') t = bi('today ' + C.fmtPct(m.dayRawPct) + ' is too large to count as one day, so it is left out of today\u2019s total', 'आज ' + C.fmtPct(m.dayRawPct) + ': एक दिन के लिए बहुत बड़ी, इसलिए आज के कुल में नहीं');
  else if (why === 'notToday') t = bi('this price is not from today, so there is no today\u2019s move', 'यह भाव आज का नहीं है, इसलिए आज की चाल नहीं');
  else if (why === 'noPrev') t = bi('no previous close, so there is no today\u2019s move', 'पिछला बंद भाव नहीं मिला, इसलिए आज की चाल नहीं');
  else if (why === 'noQuote') t = bi('no market price, so there is no today\u2019s move', 'बाज़ार का भाव नहीं है, इसलिए आज की चाल नहीं');
  else if (why === 'noPrice') t = bi('no price yet', 'अभी भाव नहीं आया');
  else if (why === 'noQty') t = bi('no shares held, so there is no today\u2019s move', 'कोई शेयर नहीं हैं, इसलिए आज की चाल नहीं');
  return t ? `<span class="muted small">${esc(t)}</span>` : '';
}
function unitMoveHtml(d, nav, wrap) {
  if (!isFinite(d)) return '';
  const t = fmtUnitMove(d, nav);
  return `<span class="umv ${cls(unitMoveRound(d, nav).v)}">${(wrap ? `(${t})` : t)}</span>`;
}
function barsHtml(items, fmt) {
  const max = Math.max.apply(null, items.map(i => { return Math.abs(i.value); }).concat([1]));
  return `<div class="bars">${items.map(i => {
  return `<div class="bar-row"${(i.attr || '')}><div class="bar-lbl" title="${esc(i.label)}">${(i.dot || '')}${esc(i.label)}</div><div class="bar-track"><div class="bar-fill" style="width:${Math.max(1, Math.abs(i.value) / max * 100).toFixed(1)}%;background:${esc(i.color || 'var(--accent)')}"></div></div><div class="bar-v">${(fmt || C.fmtShort)(i.value)}${('inv' in i ? `<small class="bar-inv">Inv ${(i.inv > 0 ? C.fmtShort(i.inv) : '—')}${(i.sub ? ` · ${i.sub}` : '')}</small>` : (i.sub ? `<small>${i.sub}</small>` : ''))}</div></div>`;
}).join('')}</div>`;
}
// Treemap: tile size = value, colour = % change (today's by default; cap = % for full colour).
// items: {ys (stock) | hid (holding) | pid (person), label, value, pct, chg (3.14: today's ₹ move per share / unit, optional)}
function drawTreemap(box, items, cap) {
  if (!box) return;
  const tkey = box.id || '';
  if (dataStyle(tkey ? `tm:${tkey}` : '') === 'column') return drawColumns(box, items, cap);
  box.classList.remove('as-cols');
  const W = box.clientWidth || 320;
  const big = box.classList.contains('big');
  let H = Math.max(big ? 320 : 220, Math.min(big ? 640 : 460, Math.round(W * (big ? 0.6 : 0.55))));
  if (box.classList.contains('fam-tm')) H = Math.max(140, Math.min(240, Math.round(W * 0.32)));
  box.style.height = H + 'px';
  const rects = A.squarify(items, W, H);
  const dark = isDark();
  box.innerHTML = rects.map(r => {
    const it = r.item;
    const big = r.w > 64 && r.h > 34;
    const key = it.pid ? ` data-tpid="${esc(it.pid)}"` : (it.hid ? ` data-thid="${esc(it.hid)}"` : ` data-sym="${esc(it.ys)}"`);
    return `<div class="tm-cell"${key} title="${esc(it.label + ' ' + C.fmtPct(it.pct) + ' · ' + C.fmtShort(it.value))}" style="left:${r.x.toFixed(1)}px;top:${r.y.toFixed(1)}px;width:${Math.max(0, r.w - 2).toFixed(1)}px;height:${Math.max(0, r.h - 2).toFixed(1)}px;background:${A.heatColor(it.pct, cap || 4, dark)}">${(big ? `<b>${esc(it.label)}</b><span>${C.fmtPct(it.pct)}</span>${(isFinite(it.chg) && r.h > 50 && r.w > 70 ? `<span class="tm-chg">${fmtUnitMove(it.chg, it.ltpKind === 'NAV')}</span>` : '')}` : (r.w > 34 && r.h > 16 ? `<b class="s">${esc(it.label)}</b>` : ''))}</div>`;
  }).join('');
  $$('.tm-cell', box).forEach(c => { c.onclick = () => {
    const pid = c.getAttribute('data-tpid');
    const hid = c.getAttribute('data-thid');
    if (pid) setScope('person', pid); else if (hid) openHolding(hid); else openStockBySym(c.getAttribute('data-sym'));
  }; });
  if (tkey && rects.length) {
    const fb = document.createElement('button'); fb.type = 'button'; fb.className = 'tm-flip'; fb.title = 'Show as columns here'; fb.textContent = '📊';
    fb.onclick = e => { e.stopPropagation(); styleOverride[`tm:${tkey}`] = 'column'; drawTreemap(box, items, cap); };
    box.appendChild(fb);
  }
}
// 2.7 Column style: the same items as sorted bar columns (length = % change, label + value), tap opens the same thing.
function drawColumns(box, items, cap) {
  const list = items.filter(it => { return it && it.value > 0; }).slice().sort((a, b) => { return (isFinite(b.pct) ? b.pct : -1e9) - (isFinite(a.pct) ? a.pct : -1e9); });
  const max = list.reduce((m, it) => { return isFinite(it.pct) ? Math.max(m, Math.abs(it.pct)) : m; }, 0) || (cap || 4);
  box.classList.add('as-cols'); box.style.height = 'auto';
  const tkey = box.id ? `tm:${box.id}` : '';
  box.innerHTML = `<div class="cols-head"><span>${list.length} · sorted by % change</span>${(tkey ? '<button type="button" class="cols-flip" title="Show as heatmap here">🔥 Heat</button>' : '')}</div><div class="cols-list">${list.map(it => {
    const key = it.pid ? ` data-tpid="${esc(it.pid)}"` : (it.hid ? ` data-thid="${esc(it.hid)}"` : ` data-sym="${esc(it.ys)}"`);
    const p = isFinite(it.pct) ? it.pct : 0;
    const w = Math.min(100, Math.abs(p) / max * 100);
    const bar = `<span class="cr-bar"><i class="${(p >= 0 ? 'up' : 'dn')}" style="width:${Math.max(2, w).toFixed(1)}%"></i></span>`;
    const pv = `<b class="cr-v ${cls(p)}">${(isFinite(it.pct) ? C.fmtPct(it.pct) : '—')}</b>`;
    if ('amt' in it) {
      // 3.12 / 3.14: left = name, holding value, LTP (NAV for funds); right = 3 stacked rows: today's ₹ move per share / unit
      // (Today mode only), % change, total ₹ change for the holding (overall ₹ P&L in Overall mode)
      const lt = it.ltpKind && isFinite(it.ltp) ? `<small class="cr-ltp">${it.ltpKind} ${(it.ltpKind === 'NAV' ? `₹${C.fmtNum(it.ltp, it.ltp < 100 ? 4 : 2)}` : C.fmtINR(it.ltp))}</small>` : '';
      const u = it.day ? `<span class="cr-u ${(isFinite(it.chg) ? cls(unitMoveRound(it.chg, it.ltpKind === 'NAV').v) : 'muted')}">${fmtUnitMove(it.chg, it.ltpKind === 'NAV')}</span>` : '';
      const a = `<span class="cr-a ${(isFinite(it.amt) ? cls(it.amt) : 'muted')}"${(isFinite(it.amt) ? ' data-amt' : '')}>${(isFinite(it.amt) ? moneyS(it.amt) : '—')}</span>`;
      return `<div class="col-row cr2 tm-cell"${key}><span class="cr-l">${esc(it.label)}<small data-amt>${C.fmtShort(it.value)}</small>${lt}</span>${bar}<span class="cr-r">${u}${pv}${a}</span></div>`;
    }
    return `<div class="col-row tm-cell"${key}><span class="cr-l">${esc(it.label)}<small data-amt>${C.fmtShort(it.value)}</small></span>${bar}${pv}</div>`;
  }).join('')}</div>`;
  $$('.tm-cell', box).forEach(c => { c.onclick = () => {
    const pid = c.getAttribute('data-tpid');
    const hid = c.getAttribute('data-thid');
    if (pid) setScope('person', pid); else if (hid) openHolding(hid); else openStockBySym(c.getAttribute('data-sym'));
  }; });
  const fl = $('.cols-flip', box); if (fl) fl.onclick = e => { e.stopPropagation(); styleOverride[tkey] = 'heat'; box.classList.remove('as-cols'); drawTreemap(box, items, cap); };
}
function treemapItems(rows, n) {
  const agg = A.aggregateStocks(rows, CACHE.quotes, CACHE.stats);
  return agg.filter(a => { return a.value > 0; }).sort((a, b) => { return b.value - a.value; }).slice(0, n || 60)
    .map(a => { return { ys: a.ys, label: a.label || a.symbol, value: a.value, pct: a.priceSource === 'cost' ? NaN : a.dayPct, chg: a.priceSource === 'cost' ? NaN : unitMove(a.price, a.prevClose, isFinite(a.dayPct)) }; });
}
function priceStatusHtml(t, compact) {
  // 7.136: a row is counted as "priced" even when its price is not from the market - the statement price that came
  // with the import, a price he set himself, or a quote from an earlier session. Whenever a source is locked most of
  // the book sits like that, and the total then reads lakhs below the market with nothing on its face saying why.
  // Counted here and named here, every time, so a fallback can never lower the headline figure in silence again.
  const rows0 = t.rows || [];
  let nOld = 0;
  rows0.forEach(r => { const ps = r.m && r.m.priceSource; if (ps === 'file' || ps === 'manual') nOld++; });
  const upxS0 = (typeof priceSourceStatus === 'function') ? priceSourceStatus() : null;
  const upxLocked = !!(upxS0 && upxS0.locked);
  let x = '';
  // 7.136: the locked source is said first, in its own line, and it says what it does to the number under it.
  if (upxLocked) x += `<button class="pstat warn" data-act="unlockupstox" type="button">🔒 Upstox is locked${(nOld ? ` · ${nOld} of ${rows0.length} holdings are on older prices` : '')} · this total is below the market until you unlock it · tap to unlock</button>`;
  if (quoteProgress && Date.now() - (quoteProgress.t || 0) < 120000) x += `<div class="pstat">⏳ Loading prices ${quoteProgress.done} / ${quoteProgress.total}<div class="prog"><i style="width:${(quoteProgress.total ? quoteProgress.done / quoteProgress.total * 100 : 0).toFixed(0)}%"></i></div></div>`;
  if (t.unpriced) x += `<button class="pstat warn" data-act="unpriced" type="button">⚠️ ${t.unpriced} holding${(t.unpriced > 1 ? 's' : '')} without a live price · counted at ${(t.unpriced > 1 ? 'their cost' : 'its cost')} (${C.fmtShort(t.unpricedValue)}) · tap to check ${(t.unpriced > 1 ? 'them' : 'it')}</button>`;
  // 7.137: fixed deposits and face-value rows are not missing anything - they are valued at principal + interest to
  // date - so they are stated as what they are, on their own line, never inside the "without a live price" warning.
  if (t.byNature) x += `<div class="pstat muted">🏦 ${t.byNature} fixed deposit${(t.byNature > 1 ? 's' : '')} / face-value row${(t.byNature > 1 ? 's' : '')} · ${C.fmtShort(t.byNatureValue)} · principal + interest to date · no market price exists for these</div>`;
  // 7.69: after the close a failed refresh is not a failure worth that warning - the price these rows show is a finished
  // session's close, so the line names that instead of blaming a refresh he cannot do anything about.
  if (t.stale) {
    // 7.141: say which source failed and why, and put the date of the price on the line itself. "Latest refresh failed"
    // told him nothing; "the price relay refused this device (429)" tells him what to wait for.
    const lf = (CACHE && CACHE.lastFail && (Date.now() - (+CACHE.lastFail.at || 0) < 45 * 60000)) ? CACHE.lastFail.why : '';
    const old = (typeof priceOldest === 'function') ? priceOldest() : 0;
    const dated = (old && istDayKey(old) !== istDayKey(Date.now())) ? (' from ' + fmtDay(old).replace(/\s+\d{4}$/, '')) : '';
    x += `<button class="pstat warn" data-act="refreshnow" type="button">🕘 ${t.stale} at last known price${dated}${(lf ? ' · ' + esc(lf) : (C.isMarketOpen() ? ' · latest refresh failed' : ' · today\u2019s price not fetched'))} · tap to retry</button>`;
  }
  if (EX.running || LIVE.running) x += `<div class="pstat">⚡ Fetching live NSE / BSE prices${(LIVE.running ? ' with your API keys' : '')}…</div>`;
  else if (window.Secure && Secure.vault.exists() && !Secure.vault.isUnlocked() && S.settings.liveKeysHint !== false) x += '<button class="pstat" data-act="unlockkeys" type="button">🔑 API keys locked: tap to unlock for live prices</button>';
  // 6.20: a saved Upstox token that is locked, or that came back with no prices, is said out loud here
  const upxS = (typeof priceSourceStatus === 'function') ? priceSourceStatus() : null;
  // 6.22: the age of the prices themselves, on the card, not only in the footer
  const pf = (typeof priceFresh === 'function') ? priceFresh() : null;
  if (pf && pf.warn) x += `<button class="pstat warn" data-act="refreshnow" type="button">🕘 ${esc(pf.warn)} · ${bi('tap to refresh', 'रीफ़्रेश करने के लिए टैप करें')}</button>`;
  if (upxS && !upxS.locked && upxS.err) x += `<button class="pstat warn" data-act="upstoxretry" type="button">⚠️ Upstox gave no prices: ${esc(upxS.err)} · tap to retry</button>`;
  // 7.125: the total carries its own coverage and the time of the prices it used, on the face of it and always -
  // not only when something failed. A total built from part of the book must never look like a total built from all of it.
  {
    // 7.137: the denominator counts only the rows that can have a price. Fixed deposits and face-value rows are
    // valued at principal + interest to date by nature, so they are not part of "N of M priced" and are named on
    // their own line instead of being counted as rows that failed to get a price.
    const nAll = (typeof t.priceable === 'number' && t.priceable >= 0) ? t.priceable : ((t.rows || []).length || 0);
    const nPriced = Math.max(0, nAll - (t.unpriced || 0) - (t.stale || 0));
    const covPct = nAll ? (nPriced / nAll) * 100 : 100;
    const pfT = (typeof priceNewest === 'function') ? priceNewest() : 0;
    const when = pfT ? fmtClock(pfT) : '';
    const parts = [nPriced + ' of ' + nAll + ' priced'];
    if (t.unpriced) parts.push(t.unpriced + ' without a live price, counted at cost (' + C.fmtShort(t.unpricedValue) + ')');
    if (t.stale) parts.push(t.stale + ' at last known');
    // 7.136: the rows that are "priced" but not at a market price are named, and the line turns into a warning, so
    // "705 of 705 priced" can never again sit under a total built from month-old statement prices.
    if (nOld) parts.push(nOld + ' on older prices (statement or your own, not today\u2019s market)');
    if (when) parts.push('prices as of ' + when);
    if (covPct < 95) parts.push('PARTIAL total');
    if (nOld) parts.push('NOT a full-market total');
    x += `<div class="pstat${(covPct < 95 || nOld) ? ' warn' : ' muted'}">${esc(parts.join(' \u00B7 '))}</div>`;
  }
  if (!compact) {
    const pf2 = (typeof priceFresh === 'function') ? priceFresh() : null;
    x += `<div class="pstat muted">${priceMixText()}${(pf2 && pf2.line ? ` · ${pf2.line}` : '')}</div>`;
  }
  return x;
}
// 6.22: the footer used to print the refresh time next to the counts, which read as "these prices arrived then".
// The time that matters is the newest stored price, and how old it is.
function priceNewest() {
  let t = 0;
  S.holdings.forEach(h => {
    if (h.type !== 'stock' || !h.symbol) return;
    const q = CACHE.quotes[C.yahooSymbol(h.symbol, h.exchange)];
    if (q && isFinite(q.price)) { const x = +q.ts || 0; if (x > t) t = x; }
  });
  return t;
}
// 7.141: the oldest price still doing duty on screen, so a line can say the date a stale figure comes from
function priceOldest() {
  let t = 0;
  S.holdings.forEach(h => {
    if (h.type !== 'stock' || !h.symbol) return;
    const q = CACHE.quotes[C.yahooSymbol(h.symbol, h.exchange)];
    if (q && isFinite(q.price)) { const x = +q.ts || 0; if (x && (!t || x < t)) t = x; }
  });
  return t;
}
function fmtClock(ms) {
  if (!ms) return '—';
  const hm = new Date(ms).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
  return istDayKey(ms) === istDayKey(Date.now()) ? hm : fmtDay(ms).replace(/\s+\d{4}$/, '') + ', ' + hm;
}
// 6.26: one age wording for the whole app (js/app/prices.js owns it), so the row and the footer cannot disagree
function ageText(ms) { return (typeof pxAge === 'function') ? pxAge(ms) : 'just now'; }
function priceFresh() {
  const t = priceNewest();
  if (!t) return null;
  const line = bi('newest price ', 'सबसे नया भाव ') + fmtClock(t) + ' (' + ageText(t) + ')';
  const age = Date.now() - t;
  let warn = '';
  if (istDayKey(t) !== istDayKey(Date.now())) warn = bi('Prices are from ' + fmtDay(t).replace(/\s+\d{4}$/, '') + ', not today: ', 'भाव ' + fmtDay(t).replace(/\s+\d{4}$/, '') + ' के हैं, आज के नहीं: ') + line;
  else if (C.isMarketOpen() && age > 60000) warn = bi('Prices are ' + ageText(t) + ', older than a minute', 'भाव ' + ageText(t) + ' है, एक मिनट से ज़्यादा');
  return { t: t, line: line, warn: warn };
}
function priceMixText() {
  const n = { nse: 0, bse: 0, yahoo: 0, upstox: 0 };   // 6.20: Upstox used to be counted as Yahoo here
  const seen = {};
  let keyed = 0;
  S.holdings.forEach(h => {
    if (h.type !== 'stock' || !h.symbol) return;
    const ys = C.yahooSymbol(h.symbol, h.exchange); if (seen[ys]) return; seen[ys] = 1;
    const q = CACHE.quotes[ys]; if (q && isFinite(q.price)) { n[q.src === 'upstox' ? 'upstox' : (q.src === 'nse' || q.src === 'bse' ? q.src : 'yahoo')]++; if (q.via && (q.src === 'nse' || q.src === 'bse')) keyed++; }
  });
  const parts = [];
  if (n.upstox) parts.push(n.upstox + ' Upstox');   // 6.20: the footer must name the source the rows show
  if (n.nse) parts.push(n.nse + ' NSE live');
  if (n.bse) parts.push(n.bse + ' BSE live');
  if (n.yahoo) parts.push(n.yahoo + ' Yahoo (~15 min delayed)');
  if (keyed) parts.push(keyed + ' via your API keys');
  return `Prices: ${(parts.length ? parts.join(' · ') : 'NSE / BSE, fallback Yahoo')}`;
}
function showUnpriced() {
  // 7.25: he should not have to filter a list or send names by hand. A tap on either warning row opens this: every
  // holding the price chain could not price, with its symbol, company, folder, the figure actually on screen and where
  // that figure came from, then one plain sentence saying why no live price arrived. Read only - nothing here changes a
  // holding - and one button copies the whole list so he can send it in a tap if he wants a name chased.
  const t = C.summarize(S, ctx(), scopeOpts());
  // 7.135: every holding with no live price, not only stocks. A fund whose NAV did not arrive is counted at its cost
  // in the total, and until now it was counted there without ever appearing here - which is why a total could move by
  // lakhs while this list showed only a few small scrips.
  const rows = t.rows.filter(r => { return r.m.priceSource !== 'live' && r.m.priceSource !== 'nav' && r.type !== 'fd' && r.type !== 'sgb' && r.type !== 'bond'; })
    .sort((a, b) => { return (b.value || 0) - (a.value || 0); });
  let miss = {};
  try { (typeof upstoxMisses === 'function' ? upstoxMisses() : []).forEach(m => { miss[m.ys] = m.why; }); } catch (e) { miss = {}; }
  const whyOf = r => {
    const h = r.h || {};
    const sym = String(h.symbol || '').trim();
    const ys = sym ? C.yahooSymbol(sym, h.exchange) : '';
    const rec = (ys && CACHE.noprice && CACHE.noprice[ys] && CACHE.noprice[ys].why) || (ys && miss[ys]) || '';
    const tail = rec ? ' (' + rec + ')' : '';
    if (r.type === 'mf') return 'No NAV has arrived for scheme ' + String(h.schemeCode || '?') + tail + ', so it is counted at what you paid.';
    if (!sym) return 'No symbol is stored for this holding, so there was nothing to look up.';
    if (/^IN[A-Z0-9]{10}$/i.test(sym.replace(/\s/g, ''))) return 'Only an ISIN is stored, not an exchange symbol, so the price sources had nothing to look up.';
    if (/^\d{6}$/.test(sym) && String(h.exchange || '').toUpperCase() === 'BSE') return 'This is a BSE-only code, which the NSE and Yahoo lookups cannot price.';
    if (r.m.priceSource === 'cost') return 'No price has ever arrived for ' + sym + tail + ', so it is counted at what you paid. Most often the scrip is delisted or unlisted.';
    return 'The last refresh returned no price for ' + sym + tail + '; this is the last figure that did arrive.';
  };
  const srcWord = src => { return src === 'cost' ? 'counted at cost' : (src === 'stale' ? 'last known price' : (src === 'manual' ? 'your value' : (src === 'file' ? 'statement price' : 'no price'))); };
  const line = r => {
    const h = r.h || {};
    return [C.stockLabel(h) || h.symbol || '—', r.name || '', r.member || '', (isFinite(+r.m.price) && +r.m.price > 0 ? money(+r.m.price) : '—'), srcWord(r.m.priceSource), whyOf(r)].join(' | ');
  };
  openSheet('Holdings without a live price', body => {
    // 7.32: with nothing missing the list printed "These 0 holdings are valued at cost..." above "Every holding has
    // a live price." Two answers to the same question; the paragraph now only appears when there is something in it.
    let x = '<div class="card">';
    // 7.131: one holding reads "This holding is ... for it", several read "These N holdings are ... for them"
    if (rows.length) {
      const one = rows.length === 1;
      x += '<p class="hint">' + esc((one ? 'This holding is counted at its cost, because no live price has arrived for it'
        : 'These ' + rows.length + ' holdings are counted at their cost, because no live price has arrived for them')
        + ' - most often a delisted or unlisted scrip. Nothing here changes a holding.') + '</p>';
    }
    x += '<style>.unp-row{padding:9px 0;border-top:1px solid var(--line)}.unp-row:first-of-type{border-top:0}'
      + '.unp-top{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.unp-top b{font-weight:750}'
      + '.unp-sym{font-size:11.5px;color:var(--muted);letter-spacing:.02em}'
      + '.unp-meta{font-size:11.5px;color:var(--muted);margin-top:2px}'
      + '.unp-px{font-weight:700}.unp-why{font-size:12px;margin-top:3px;color:var(--text)}</style>';
    if (!rows.length) x += '<p class="muted">Every holding has a live price.</p>';
    // 7.147: the list is grouped by why, with a count per group, so a wall of rows becomes four answers: how many are
    // one unlock away, how many can never be priced and stay here, and what is genuinely new this time.
    {
      let G = null;
      try { G = (typeof pxGapSummary === 'function') ? pxGapSummary() : null; } catch (e) { G = null; }
      if (G && G.total) {
        const bits = [G.total + ' without a live price'];
        if (G.unlock) bits.push(G.unlock + ' waiting on the Upstox passcode');
        if (G.permanent) bits.push(G.permanent + ' with no exchange price to get');
        if (G.new) bits.push(G.new + ' new this run');
        x += '<p class="hint" style="font-weight:650">' + esc(bits.join(' \u00b7 ')) + '</p>';
        const grp = k => rows.filter(r => { try { return pxGapClass(r) === k; } catch (e) { return false; } });
        const head = (label, n) => n ? '<div class="unp-grp">' + esc(label + ' \u00b7 ' + n) + '</div>' : '';
        const order = [['unlock', 'Waiting on the Upstox passcode'], ['new', 'New this run'], ['permanent', 'No exchange price exists for these']];
        order.forEach(o => {
          const g = grp(o[0]);
          if (!g.length) return;
          x += head(o[1], g.length);
          g.forEach(r => { x += rowHtml(r); });
        });
        x += '</div><div class="card">';
      }
    }
    // 7.147: one row builder, so the grouped list and the plain list cannot drift apart
    function rowHtml(r) {
      const h = r.h || {};
      return '<div class="unp-row">'
        + '<div class="unp-top"><b>' + esc(r.name || '—') + '</b><span class="unp-sym">' + esc((C.stockLabel(h) || h.symbol || '') + (h.exchange ? ' · ' + h.exchange : '')) + '</span></div>'
        + '<div class="unp-meta">' + esc(r.member || 'Unassigned') + ' · <span class="unp-px">' + (isFinite(+r.m.price) && +r.m.price > 0 ? money(+r.m.price) : '—') + '</span> · ' + esc(srcWord(r.m.priceSource)) + (r.m.priceTime ? ' · ' + esc(fmtTime(r.m.priceTime)) : '') + '</div>'
        + '<div class="unp-why">' + esc(whyOf(r)) + '</div>'
        + '</div>';
    }
    let grouped = false;
    try { grouped = !!(typeof pxGapSummary === 'function' && pxGapSummary().total); } catch (e) { grouped = false; }
    if (!grouped) rows.forEach(r => { x += rowHtml(r); });
    // 7.127: this is the ONLY place their prices are looked up. An ordinary refresh skips them, so the portfolio refresh
    // gets faster and quieter, and a deliberate check here is the only thing that asks the sources about them again.
    x += '<div class="row gap wrap mt"><button type="button" class="btn sm" data-unprefresh="1">' + (rows.length ? 'Check these ' + rows.length + ' again' : 'Check again') + '</button><button type="button" class="btn ghost sm" data-unpcopy="1">Copy list</button><button type="button" class="btn ghost sm" data-unpshare="1">📤 Send / share</button><button type="button" class="btn ghost sm" data-unpcsv="1">⬇ CSV</button></div>'
      + '<p class="hint">An ordinary refresh does not ask about these: their prices are looked up only when you press the button above. A holding that answers gets its live price; one that does not stays here, counted at its cost.</p></div>';
    body.innerHTML = x;
    const rf2 = $('[data-unprefresh]', body);
    if (rf2) rf2.onclick = () => {
      rf2.disabled = true; rf2.textContent = 'Checking\u2026';
      const done = () => { rf2.disabled = false; rf2.textContent = 'Check again'; try { while (sheetStack.length) closeTop(); } catch (e) { } showUnpriced(); render(true); };
      try {
        if (typeof refreshAll === 'function') refreshAll({ force: true, delisted: true }).then(done, done);
        else done();
      } catch (e) { done(); }
    };
    const reportText = () => 'MarketPulse Pro · Missing data report (' + rows.length + ')\n' + rows.map(line).join('\n');
    const cp = $('[data-unpcopy]', body);
    if (cp) cp.onclick = () => {
      const txt = reportText();
      const done = () => { try { toast('List copied'); } catch (e) { } };
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, () => { fallbackCopy(txt); done(); });
        else { fallbackCopy(txt); done(); }
      } catch (e) { fallbackCopy(txt); done(); }
    };
    const sh = $('[data-unpshare]', body);
    if (sh) sh.onclick = () => {
      const txt = reportText();
      if (navigator.share) { navigator.share({ title: 'MarketPulse Pro · Missing data report', text: txt }).catch(() => { }); return; }
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(() => toast('Report copied to share'), () => { fallbackCopy(txt); toast('Report copied to share'); });
        else { fallbackCopy(txt); toast('Report copied to share'); }
      } catch (e) { fallbackCopy(txt); toast('Report copied to share'); }
    };
    const csvBtn = $('[data-unpcsv]', body);
    if (csvBtn) csvBtn.onclick = () => {
      const hdr = ['Symbol', 'Name', 'Folder', 'Last Price', 'Source', 'Reason'];
      const escCsv = v => { const s = String(v || ''); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
      const out = [hdr.map(escCsv).join(',')].concat(rows.map(r => {
        const h = r.h || {};
        return [C.stockLabel(h) || h.symbol || '', r.name || '', r.member || '', (isFinite(+r.m.price) && +r.m.price > 0 ? +r.m.price : ''), srcWord(r.m.priceSource), whyOf(r)].map(escCsv).join(',');
      })).join('\r\n');
      saveFile('MarketPulse-Missing-Data-' + isoDay(new Date()) + '.csv', 'text/csv;charset=utf-8', '\ufeff' + out);
    };
  });
  function fallbackCopy(txt) {
    try {
      const ta = document.createElement('textarea');
      ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e) { }
      ta.remove();
    } catch (e) { }
  }
}

// 2.14.5: while NSE is closed (evenings, weekends, before 9:15) the day change is the last session's, not today's
function dayWord(lower) { const w = C.isMarketOpen() ? 'Today' : 'Last session'; return lower ? w.toLowerCase() : w; }

// ---------------- advances / declines detail ----------------
// 2.7: global data style (Settings › Appearance): 'heat' = heatmap tiles / coloured % cells, 'column' = bar columns + plain tables.
// A local toggle on a screen overrides it only until the app is reopened (styleOverride, not saved).
var styleOverride = {};
function dataStyle(key) { const o = key && styleOverride[key]; return o || (S.settings.dataStyle === 'column' ? 'column' : 'heat'); }
function breadthView() { return dataStyle('breadth') === 'heat' ? 'heat' : 'table'; }

// ---------------- app updates (web) ----------------
var updateInfo = null; // {version, notes} when a newer build is on the server
function verNewer(a, b) { a = String(a || '0').split('.').map(Number); b = String(b || '0').split('.').map(Number); for (let i = 0; i < 3; i++) { if ((a[i] || 0) > (b[i] || 0)) return true; if ((a[i] || 0) < (b[i] || 0)) return false; } return false; }
function checkForUpdate(manual) {
  if (location.protocol === 'file:') { if (manual) toast('Updates work on the installed web app'); return Promise.resolve(false); }
  if (manual) toast('Checking for updates…');
  return fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }).then(v => {
    try { localStorage.setItem('fp_upd_check', String(Date.now())); } catch (e) { }
    if (v && verNewer(v.version, APP_VERSION)) { updateInfo = v; renderUpdateBadge(); if (manual) openUpdateSheet(); else toast(`Update ${v.version} available · Menu › Update`); return true; }
    updateInfo = null; renderUpdateBadge();
    if (manual) toast(`You have the latest version (${APP_VERSION})`);
    return false;
  }).catch(() => { if (manual) toast('Could not check for updates (offline?)'); return false; });
}
function applyUpdate() {
  toast('Updating…');
  let done = false;
  const finish = () => { if (done) return; done = true; allowUnload = true; location.reload(); };
  const wipe = () => {
    const p = window.caches ? caches.keys().then(ks => { return Promise.all(ks.filter(k => { return k.indexOf('b2-web-') === 0; }).map(k => { return caches.delete(k); })); }) : Promise.resolve();
    return p.catch(() => { });
  };
  if (!('serviceWorker' in navigator)) return wipe().then(finish);
  navigator.serviceWorker.addEventListener('controllerchange', finish);
  navigator.serviceWorker.getRegistration().then(reg => {
    if (!reg) return wipe().then(finish);
    if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
    return reg.update().then(() => {
      const w = reg.installing || reg.waiting;
      if (w) { w.postMessage({ type: 'SKIP_WAITING' }); setTimeout(() => { wipe().then(finish); }, 8000); }
      else wipe().then(finish); // same service worker: drop the cached shell so the reload pulls fresh files
    });
  }).catch(() => { wipe().then(finish); });
}
// 6.67: this sheet must never open empty. On 6.66 one history entry carried its notes as a single string, so
// h.notes.map threw before body.innerHTML was set: the sheet showed its header and nothing else, and the one control
// that gets him onto a new build was gone. Notes are read as a list whatever shape they arrive in, the notes block is
// guarded, and the reload button is always drawn.
function updateNotes(v) {
  if (Array.isArray(v)) return v.filter(n => { return !!n; });
  if (v === undefined || v === null || v === '') return [];
  return [String(v)];
}
function openUpdateSheet() {
  openSheet('App update', body => {
    let x = `<div class="install-hero"><img src="icons/icon-192.png" alt=""><div><b>Installed: ${APP_VERSION}</b><div class="hint">${(updateInfo ? `New version ${esc(updateInfo.version)} is ready` : 'You are on the latest version')}</div></div></div>`;
    try {
      if (updateInfo) {
        // only the versions newer than the one installed, newest first
        let groups = (updateInfo.history || []).filter(h => { return h && verNewer(h.version, APP_VERSION) && updateNotes(h.notes).length; })
          .map(h => { return { version: h.version, notes: updateNotes(h.notes) }; });
        if (!groups.length) { const own = updateNotes(updateInfo.notes); if (own.length) groups = [{ version: updateInfo.version, notes: own }]; }
        if (groups.length) x += `<div class="card soft"><b>What\'s new since ${esc(APP_VERSION)}</b>${groups.map(h => { return (groups.length > 1 ? `<div class="upd-ver">${esc(h.version)}</div>` : '') + '<ul class="upd-notes">' + h.notes.map(n => { return `<li>${esc(n)}</li>`; }).join('') + '</ul>'; }).join('')}</div>`;
      }
    } catch (e) {
      x += `<p class="hint">The release notes could not be read. The update can still be installed.</p>`;
    }
    x += updateInfo ? '<button class="btn block" id="u_go" type="button">⬇ Update now</button><p class="hint">Your portfolio, profiles and documents stay on this device; only the app files are refreshed.</p>' : '<button class="btn ghost block" id="u_chk" type="button">🔄 Check again</button>';
    x += '<button class="btn ghost block mt" id="u_reload" type="button">↻ Reload the app</button>';
    body.innerHTML = x;
    const g = $('#u_go', body); if (g) g.onclick = applyUpdate;
    const c = $('#u_chk', body); if (c) c.onclick = () => { closeTop(); checkForUpdate(true); };
    const r = $('#u_reload', body); if (r) r.onclick = () => { allowUnload = true; location.reload(); };
  }, '', { size: 'form' });
}
function renderUpdateBadge() {
  const b = $('#drawerUpdate'); if (b) { b.textContent = updateInfo ? `⬇ Update to ${updateInfo.version}` : '🔄 Check for updates'; b.classList.toggle('has-upd', !!updateInfo); }
  const t = $('#updDot'); if (t) t.hidden = !updateInfo;
}
// 2.19.1: is today's daily candle formed? (IST clock, NSE 9:15 am - 3:30 pm, weekends and holidays.js)
function isTradingDay(k) { const wd = new Date(Date.parse(k + 'T00:00:00Z')).getUTCDay(); return wd !== 0 && wd !== 6 && !(window.Holidays && Holidays.isHoliday(k)); }
function prevTradingDay(k) { const d = new Date(Date.parse(k + 'T00:00:00Z')); for (let g = 0; g < 15; g++) { d.setUTCDate(d.getUTCDate() - 1); const x = d.toISOString().slice(0, 10); if (isTradingDay(x)) return x; } return k; }
function shortDay(k) { return k ? fmtDay(Date.parse(k + 'T00:00:00Z')).replace(/ \d{4}$/, '') : '—'; }
// latestDay: newest candle date in the data ('YYYY-MM-DD'). Returns { session, text, kind: live|formed|pending|closed|early }
function candleState(latestDay) {
  const ist = new Date(Date.now() + 19800000);
  const today = ist.toISOString().slice(0, 10);
  const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const trading = isTradingDay(today);
  const prev = prevTradingDay(today);
  const session = trading && mins >= 555 ? today : prev;
  const has = latestDay && latestDay >= session;
  const lastTxt = latestDay ? shortDay(latestDay) : '—';
  if (!trading) return { session: session, kind: 'closed', text: `🕯️ No candle today: market closed (${(window.Holidays && Holidays.name(today) ? Holidays.name(today) : 'weekend')}). Latest candle ${lastTxt}${(has ? ', formed.' : ` (the ${shortDay(session)} candle is not in the data yet).`)}` };
  if (mins < 555) return { session: session, kind: 'early', text: `🕯️ Today\'s candle not formed yet: market opens 9:15 am. Using the ${lastTxt} candle${(has ? '.' : ` (the ${shortDay(session)} candle is not in the data yet).`)}` };
  if (mins < 930) return { session: session, kind: 'live', text: '🕯️ Today\'s candle is still forming (live, about 15 min delayed). Signals confirm only after the 3:30 pm close.' };
  return has ? { session: session, kind: 'formed', text: '🕯️ Today\'s candle formed (closed 3:30 pm).' } : { session: session, kind: 'pending', text: `🕯️ Today\'s candle not in the data yet: using ${lastTxt}. Tap Rescan after about 4 pm.` };
}

// ---------------- web-only settings: install + relays ----------------
var installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; renderInstall(); });
window.addEventListener('appinstalled', () => { installEvt = null; toast('App installed'); renderInstall(); });
function isStandalone() { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; }
function renderInstallTop() {
  const b = $('#installTop'); if (b) { b.hidden = !installEvt || isStandalone(); b.onclick = doInstall; }
  const d = $('#drawerInstall'); if (d) { d.hidden = isStandalone(); d.onclick = () => { if (drawerIsOverlay()) closeDrawer(); doInstall(); }; }
}
function renderInstall() { renderInstallTop(); }

// ---------------- install (Android / iOS / desktop) ----------------
function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
function doInstall() {
  if (isStandalone()) return toast(APP_NAME + ' is already installed');
  if (installEvt) {
    const ev = installEvt; installEvt = null;
    ev.prompt();
    (ev.userChoice || Promise.resolve()).then(c => { if (c && c.outcome === 'accepted') toast(`Installing ${APP_NAME}…`); renderInstall(); });
    return;
  }
  showInstallHelp();
}
function showInstallHelp() {
  const ua = navigator.userAgent;
  const ios = isIOS();
  const android = /android/i.test(ua);
  const edge = /Edg\//.test(ua);
  const firefox = /firefox|fxios/i.test(ua);
  const safariMac = !ios && /Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua);
  openSheet(`Install ${APP_NAME}`, body => {
    let x = `<div class="install-hero"><img src="icons/icon-192.png" alt=""><div><b>${esc(APP_NAME)}</b><div class="hint">Opens full-screen like an app, works offline for viewing. Data stays on this device.</div></div></div>`;
    if (ios) x += `<div class="card"><h3>iPhone / iPad</h3><ol class="steps"><li>Open this page in <b>Safari</b>${(/CriOS|FxiOS|EdgiOS/.test(ua) ? ' (on iOS 16.4+ Chrome/Edge also work via their Share menu)' : '')}.</li><li>Tap the <b>Share</b> button <span class="kbd">⬆︎</span> (bottom bar, or top on iPad).</li><li>Scroll and tap <b>Add to Home Screen</b> <span class="kbd">＋</span>.</li><li>Keep the name <b>${esc(APP_NAME)}</b> and tap <b>Add</b>.</li></ol></div>`;
    else if (android) x += '<div class="card"><h3>Android</h3><ol class="steps"><li>Open in <b>Chrome</b> (or Edge / Samsung Internet).</li><li>Tap the menu <span class="kbd">⋮</span>.</li><li>Tap <b>Install app</b> (or <b>Add to Home screen</b> → Install).</li></ol><p class="hint">If the option is missing, reload the page once and wait a few seconds.</p></div>';
    else if (safariMac) x += '<div class="card"><h3>Mac · Safari</h3><ol class="steps"><li>Menu <b>File → Add to Dock…</b> (Safari 17+).</li><li>Or use Chrome / Edge for the Install button.</li></ol></div>';
    else if (firefox) x += '<div class="card"><h3>Firefox</h3><p class="hint">Firefox on desktop cannot install web apps. Open this page in <b>Chrome</b> or <b>Edge</b> and use Install.</p></div>';
    else x += `<div class="card"><h3>${(edge ? 'Microsoft Edge' : 'Chrome')} on PC / Mac</h3><ol class="steps"><li>Click the install icon <span class="kbd">⊕</span> at the right end of the address bar,</li><li>or open the menu <span class="kbd">${(edge ? '…' : '⋮')}</span> → <b>${(edge ? 'Apps → Install this site as an app' : 'Cast, save and share → Install page as app')}</b>.</li><li>Click <b>Install</b>. It appears in the Start menu / Applications.</li></ol></div>`;
    x += '<details class="card"><summary><b>Other devices</b></summary><div class="hint mt">iPhone/iPad: Safari → Share → Add to Home Screen.<br>Android: Chrome menu ⋮ → Install app.<br>Windows/Mac/Linux: Chrome or Edge → install icon in the address bar.</div></details>';
    body.innerHTML = x;
  }, '', { size: 'form' });
}

// ---------------- file save (native SAF, browser fallback) ----------------
window.__nativeSaved = (ok, msg) => { toast(ok ? `Saved ${(msg || '')}` : (`Not saved${(msg ? `: ${msg}` : '')}`)); };
function saveFile(name, mime, content) {
  if (Bridge && Bridge.saveFile) { Bridge.saveFile(name, mime, content); return; }
  const href = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement('a'); a.href = href; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => { URL.revokeObjectURL(href); }, 30000);
  toast(`Downloaded ${name}`);
}

// ---------------- pull to refresh ----------------
function setupPTR() {
  let startY = null;
  let dist = 0;
  const ptr = $('#ptr');
  // 7.31: a pull only counts when it starts on the page itself at the very top, goes straight down, and the page never
  // moved. A swipe on a chip row, a chart, a table or a list that scrolls in its own box is his scrolling, not a refresh,
  // and two pulls within 20 s refresh once.
  let startX = 0, sideways = false, lastPull = 0;
  const ownScroller = el => {
    for (let n = el; n && n !== document.body && n.nodeType === 1; n = n.parentElement) {
      if (/^(INPUT|TEXTAREA|SELECT|CANVAS|SVG)$/i.test(n.tagName)) return true;
      const cs = getComputedStyle(n);
      if (/(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 2) return true;
      if (/(auto|scroll)/.test(cs.overflowX) && n.scrollWidth > n.clientWidth + 2) return true;
    }
    return false;
  };
  document.addEventListener('touchstart', e => {
    dist = 0; sideways = false;
    if (e.touches.length === 1 && window.scrollY <= 0 && !sheetStack.length && !document.body.classList.contains('drawer-open') && !ownScroller(e.target)) { startY = e.touches[0].clientY; startX = e.touches[0].clientX; }
    else startY = null;
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (startY === null) return;
    if (window.scrollY > 0) { startY = null; ptr.style.height = '0'; return; }
    const dx = Math.abs(e.touches[0].clientX - startX);
    dist = e.touches[0].clientY - startY;
    if (dx > 24 && dx > dist * 0.6) { sideways = true; }
    if (sideways) { ptr.style.height = '0'; return; }
    if (dist > 0) ptr.style.height = Math.min(70, dist / 2) + 'px';
  }, { passive: true });
  document.addEventListener('touchend', () => {
    if (startY === null) return;
    if (dist > 150 && !sideways && window.scrollY <= 0 && Date.now() - lastPull > 20000) {
      lastPull = Date.now();
      ptr.classList.add('loading'); ptr.style.height = '50px';
      if (tab === 'news') { CACHE.news = {}; renderNews($('#main')); }
      refreshAll({ force: true }).then(() => { ptr.classList.remove('loading'); ptr.style.height = '0'; });
      if (tab === 'news') setTimeout(() => { ptr.classList.remove('loading'); ptr.style.height = '0'; }, 1200);
    } else ptr.style.height = '0';
    startY = null; dist = 0;
  });
}


// =====================================================================
// v2.2: scanner (PDF text / OCR), FD receipts, maturity reminders,
//       Profiles & Documents screens, Analysis (sector-wise etc.)
// =====================================================================
var DAYMS = 86400000;
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function isoDay(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function compactDay(d) { return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()); }
function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;a.download = name;document.body.appendChild(a);a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
}

// ---------------- brokers & banks ----------------
function applyCustomBrokers() { C.setCustomBrokers(S.customBrokers || []); C.setExtraHolidays(S.settings && S.settings.extraHolidays); }

// ---------------- Stocks / Mutual funds menus (own list + totals + charts) ----------------
var stockFilter = { cls: 'stock', q: '', pnl: '', position: '', cap: 'all' };
var mfFilter = { cls: 'mf', q: '', pnl: '', position: '', plat: '' };
