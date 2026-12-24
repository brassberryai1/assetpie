/* MarketPulse Pro · Settings, security, backups, API keys & live data, brokers & banks (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// ---------------- settings (menu of popups) ----------------
// 7.118: the error report. One switch, off by default; nothing is collected while it is off, and turning it off clears
// what is held. The report is copied to the clipboard and he pastes it to us - nothing leaves the device on its own.
function openErrLog() {
  if (!window.ErrLog) { toast('The error report module did not load'); return; }
  openSheet('Error report', body => {
    function draw() {
      const on = ErrLog.on();
      const l = ErrLog.list();
      const rows = l.map(e => {
        return `<div class="dv-ev"><span><b>${esc(e.m)}${(e.n > 1 ? ' <small class="muted">x' + e.n + '</small>' : '')}</b> <small class="muted">${esc(e.w || '')} · ${esc(e.s || '')} · v${esc(e.v || '')}</small></span><small class="muted">${esc(C.fmtDate(new Date(e.t)))}</small></div>`;
      }).join('');
      body.innerHTML = `<div class="card"><div class="row between"><div><b>Record errors</b><div class="hint">Off by default. While it is on, the app records its own errors, sends them to our error log, and keeps a copy on this device so nothing is lost if sending fails.</div></div><button type="button" class="btn sm ${on ? '' : 'ghost'}" id="elTog" aria-pressed="${on}">${on ? '● On' : '○ Off'}</button></div>
        <p class="hint">Recorded: script errors with their file and line, failed calls with the address and status, and a screen that draws nothing. Never recorded: your holdings, amounts, names or any figure - addresses are cut at the ? before they are stored.</p></div>
        ${(l.length ? `<div class="card"><h3>Errors (${l.length})</h3>${rows}</div>` : '<div class="card"><div class="muted small">Nothing recorded yet.</div></div>')}
        <div class="card"><b>Sending</b><div class="hint">${(window.ErrLog && ErrLog.signedIn()) ? ('Signed in to the family cloud · ' + ErrLog.pending() + ' waiting to be sent' + (ErrLog.pending() ? '' : ' · everything recorded has reached the error log')) : 'Errors are kept on this device and retried. Sign in to the family cloud (Settings → Privacy, backup & restore) and they go to the error log automatically; nothing is sent before that.'}</div></div>
        <div class="row mt"><button type="button" class="btn" id="elCopy"${(l.length ? '' : ' disabled')}>📋 Copy report</button>${(l.length ? '<button type="button" class="btn ghost" id="elClear">Clear</button>' : '')}</div>
        <p class="hint">Paste the copied text to us. It is plain text: version, each error with its count and last time, the screen it happened on, and the device line.</p>`;
      const t = body.querySelector('#elTog');
      if (t) t.onclick = () => { ErrLog.setOn(!ErrLog.on()); draw(); };
      const c = body.querySelector('#elCopy');
      if (c) c.onclick = () => {
        const txt = ErrLog.report();
        const done = () => { toast('Report copied - paste it to us'); };
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, () => fallback());
          else fallback();
        } catch (e) { fallback(); }
        function fallback() {
          const ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select();
          try { document.execCommand('copy'); done(); } catch (e) { toast('Could not copy - select the text and copy it'); }
          ta.remove();
        }
      };
      const go = body.querySelector('#elGo');
      if (go) go.onclick = () => {
        go.disabled = true; go.textContent = 'Opening Google…';
        ErrLog.connect().then(() => { toast('Connected - errors will be sent to the error log'); ErrLog.flush(); draw(); },
          e => { go.disabled = false; go.textContent = '🔗 Connect Google to send'; toast(e && e.message ? e.message : 'Google sign-in did not finish'); });
      };
      const cl = body.querySelector('#elClear');
      if (cl) cl.onclick = () => { ErrLog.clear(); draw(); render(true); };
    }
    draw();
  }, '', { size: 'form' });
}
function renderSettings(el) {
  const rows = [
    ['theme', '🎨', 'Theme', `Colour, grid / layout, navigation, font, pattern, style · now ${themeSummary()}`],
    ['appname', '🏷️', 'App name', APP_NAME + ' · ' + APP_FAMILY + ' (the name and the line under it)'],
    ['account', '☁️', 'Account & Google Drive sync', acctStatus()],
    ['famcloud', '👨‍👩‍👧', 'Family cloud (Firebase) · NEW', typeof famStatus === 'function' ? famStatus() : 'Off'],
    ['downloads', '⬇️', 'Downloads · PDF & Excel (NEW)', 'Detailed family profile, statements, charts / data-only PDFs and multi-sheet Excel workbook'],
    ['family', '👪', 'Persons & folders', (S.persons || []).length + ' persons · ' + S.members.length + ' folders'],
    ['manage', '👥', 'Manage profiles', 'Add, delete, move or reorder main names and sub-folders'],
    ['check', '🩺', 'Check accounts', 'Every sub-folder with broker, holdings and issues'],
    ['nottrading', '💤', 'Not trading', `Held stocks with no price, no trade for ${A.NT_DAYS} days or zero volume · move them to a sub-folder`],
    ['newlist', '🆕', 'New listings', 'Stocks you hold that listed in the last 12 months'],
    ['sidepanel', '📌', 'Side panel (shortcuts)', S.settings.sidePanel ? `On · ${spItems().filter(Boolean).length} of 5 slots used` : 'Off · 5 quick shortcuts on the side of the screen'],
    ['codes', '🏷️', 'ISIN & BSE codes', ((() => { const n = S.holdings.filter(C.needsCodes).length; return n ? n + ' stocks missing a code · tap to fill from BSE online' : 'Every stock has ISIN and BSE code'; }))()],
    ['brokers', '🏦', 'Brokers, banks & accounts', 'Fix which broker / bank each account is with · add new ones'],
    ['ticker', '📡', 'Live ticker', 'Moving ticker on / off and speed · gold ₹, silver ₹, NCDEX pepper futures & spot'],
    ['strips', '📊', 'Price strips', 'Both, market only, my shares only or none'],
    ['prices', '⚡', 'Live prices & data sources', S.settings.liveExchange ? 'NSE / BSE first, Yahoo fallback' : 'Yahoo only (~15 min delayed)'],
    ['security', '🔒', 'Security, PIN & fingerprint', S.settings.pin ? `PIN on${(window.Secure && Secure.bio.enrolled() ? ' · fingerprint / Face ID on' : '')}${(S.settings.lockOnOpen ? ' · locks when opened' : ' · required for profiles')}` : 'No PIN set'],
    ['apikeys', '🔑', 'API keys & live data', apiKeysSummary()],
    ['appearance', '⚙️', 'Behaviour', `Back button, side panel${(S.settings.autoRefresh ? ' · auto-refresh on' : ' · auto-refresh off')}`],
    ['reminders', '⏰', 'FD maturity reminders', remCfg().on ? remCfg().days.map(d => { return d ? d + ' d' : 'same day'; }).join(', ') + ' before' + (remCfg().notify ? ' · notifications on' : '') : 'Off'],
    ['push', '📲', 'Phone alerts', ((() => { const p = window.PushAlerts ? PushAlerts.prefsOf(S.settings) : {}; return p.on ? `On · stock moves over ${p.movePct}% · FDs ${p.fdDays} days before${(p.fdOnDay ? ' and on the day' : '')}` : 'Off · notifications for big stock moves and FD maturity, even with the app closed'; }))()],
    ['alerts', '🔔', 'Price alerts', (alerts().length ? alerts().length + ' set' + (alertCfg().notify ? ' · notifications on' : '') : 'None yet') + ' · above / below a target on your stocks'],
    ['health', '🩺', 'Portfolio health', 'Warns when too much money sits in one stock, sector or asset class'],
    ['divcal', '💰', 'Dividend calendar', 'Which share pays a dividend, and when'],
    ['shwatch', '🏦', 'Who is buying and selling', 'Promoters, FIIs and DIIs in your stocks, quarter on quarter, with alerts'],
    ['goals', '🎯', 'Goals', 'A target amount and date, with a progress bar'],
    ['wlnotes', '📝', 'Notes: why I hold, when to sell', 'One line per stock, held or on your watchlist'],
    ['earnings', '📊', 'Results calendar', 'When your companies announce quarterly results'],
    ['tax', '🧾', 'Capital gains (tax estimate)', 'Short and long term gains on stocks you sold, by financial year'],
    ['bg', '🌃', 'App background', 'BSE at night, with a bull and a bear'],
    ['update', '🔄', 'Check for updates', updateInfo ? `Version ${updateInfo.version} available · tap to update` : `Installed ${APP_VERSION}`],
    ['backup', '💾', 'Privacy, backup & restore', `Encrypted backup file · Dropbox (your own app folder)${(dbxConnected() ? ' · connected' : '')}`],
    ['errlog', '🩺', 'Error report', ((() => { const n = (window.ErrLog ? ErrLog.list().length : 0); return (S.settings.errReport ? 'On' : 'Off') + (n ? ` · ${n} error${n === 1 ? '' : 's'} held · tap to see` : ' · turn on to record errors and copy a report for us'); })())],
    ['install', '⬇', 'Install app', isStandalone() ? 'Installed' : 'Phone home screen or PC app'],
    ['about', 'ℹ️', 'About', APP_NAME + ' ' + APP_VERSION]
  ];
  // 4.01: the long Settings list is split into closed blocks (CLAUDE.md › UI rules)
  const SET_GROUPS = [['look', '🎨 Look & feel', ['theme', 'bg', 'appname', 'sidepanel', 'appearance']], ['people', '👪 People, folders & accounts', ['account', 'famcloud', 'family', 'manage', 'check', 'brokers']],
    ['tools', '🧰 Holdings tools', ['shwatch', 'health', 'divcal', 'earnings', 'goals', 'wlnotes', 'tax', 'downloads', 'nottrading', 'newlist', 'codes']], ['data', '⚡ Prices, data & reminders', ['strips', 'push', 'prices', 'ticker', 'apikeys', 'alerts', 'reminders']],
    ['safe', '🔒 Security & backup', ['security', 'backup']], ['app', 'ℹ️ App', ['update', 'install', 'errlog', 'about']]];
  const rowHtml1 = r => {
    const pd = SET_DEST[r[0]];
    return `<button type="button" class="menu-row" data-set="${r[0]}"><span class="mr-ic">${r[1]}</span><span class="grow"><b>${esc(r[2])}${newDot('set-' + r[0])}</b><small>${esc(r[3])}</small></span>${(pd ? pinHtml(pd) : '')}<span class="muted">›</span></button>`;
  };
  // 6.45: Home layout first on this screen - the shape of the top of Home, one tap away
  let x = `<div class="card set-blk"><h3 style="margin:0 0 6px">🏠 Home layout <small>what sits at the top of Home</small></h3>${homeLayoutRowHtml()}</div>`;
  x += SET_GROUPS.map(g => {
    const rs = rows.filter(r => { return g[2].indexOf(r[0]) >= 0; });
    return `<div class="card set-blk">${blockHtml(`set-${g[0]}`, esc(g[1]), `<div class="menu-list">${rs.map(rowHtml1).join('')}</div>`, esc(rs.map(r => { return r[2].replace(/ \(NEW\)$/, ''); }).join(' · ')))}</div>`;
  }).join('');
  x += debtSettingsHtml(); // 2.14.6: Show SGBs / Show Bonds
  x += '<div class="card hint">🔒 All portfolio data, profiles and documents are stored only in this browser on this device. Nothing is uploaded unless you turn on an account with Google Drive sync or Dropbox backup (both encrypted on this device first, into your own private app folder). API keys are encrypted here and sent only to the provider / relay you set for them.</div>';
  el.innerHTML = x;
  bindPins(el);
  bindHomeLayout(el);
  bindDebtSettings(el);
  $$('[data-set]', el).forEach(b => {
    b.onclick = () => {
      const k = b.getAttribute('data-set');
      if (k === 'theme') setTab('themes');
      else if (k === 'downloads') setTab('downloads');
      else if (k === 'family') setTab('family');
      else if (k === 'manage') openManageProfiles();
      else if (k === 'check') openAccountsCheck();
      else if (k === 'nottrading') openNotTrading();
      else if (k === 'newlist') goDest('act:newlist');
      else if (k === 'sidepanel') openSidePanelSettings();
      else if (k === 'strips') { markSeen('strips'); openStripSettings(); }
      else if (k === 'prices') openPriceSettings();
      else if (k === 'ticker') { if (window.Market) window.Market.openTickerSettings(); else need('market').then(() => { window.Market.init(window.DP); window.Market.openTickerSettings(); }, e => { toast(e.message); }); }
      else if (k === 'brokers') openBrokers();
      else if (k === 'codes') fillCodes({ manual: true }).then(() => { render(true); });
      else if (k === 'security') openSecurity();
      else if (k === 'account') openAccount();
      else if (k === 'famcloud') openFamilyCloud();
      else if (k === 'apikeys') setTab('apikeys');
      else if (k === 'appearance') openAppearance();
      else if (k === 'appname') openAppNameSettings();
      else if (k === 'backup') openBackup();
      else if (k === 'shwatch') openShWatch();
      else if (k === 'goals') openGoals();
      else if (k === 'wlnotes') openWlNotes();
      else if (k === 'earnings') openEarnings();
      else if (k === 'tax') openTaxHelper();
      else if (k === 'errlog') openErrLog();
      else if (k === 'bg') openBgPicker();
      else if (k === 'health') openHealth();
      else if (k === 'divcal') openDivCal();
      else if (k === 'install') doInstall();
      else if (k === 'reminders') openReminderSettings();
      else if (k === 'alerts') openAlertSettings();
      else if (k === 'push') { markSeen('set-push'); openPushSettings(); }
      else if (k === 'update') { if (updateInfo) openUpdateSheet(); else checkForUpdate(true); }
      else openAbout();
    };
  });
}
// 2.13.0: colours, layout, navigation, fonts, patterns and card style all live in Settings > Theme (renderThemesTab);
// this sheet keeps the behaviour switches.
function openAppearance() {
  openSheet('Behaviour', body => {
    let x = '<button type="button" class="menu-row card soft" id="bhTheme"><span class="mr-ic">🎨</span><span class="grow"><b>Theme</b><small>Colours, layout, navigation, fonts, patterns and card style are in Settings › Theme</small></span><span class="muted">›</span></button>';
    x += '<div class="field"><label>Back button</label><div class="card soft yn-note">🚪 Back closes popups and returns to the previous screen. On the Home dashboard or through <b>Menu › Exit app</b>, the app closes directly with no confirmation.</div></div>';
    // 6.35: the control now says exactly which lines follow it. Until 6.34 it read as if the whole app changed language,
    // while every other label is English only, and an unset value defaulted to Hindi.
    x += '<div class="field"><label for="appLang">Language / भाषा</label><select id="appLang"><option value="hi"' + (appLang() === 'hi' ? ' selected' : '') + '>हिंदी (Devanagari)</option><option value="en"' + (appLang() === 'en' ? ' selected' : '') + '>English</option></select><div class="hint">' + bi('English is the app\u2019s own language and the default. These lines follow this setting: the one-line meaning under each scan, the price-age words (No price today, Old price, not today), the movers strip and the re-index messages. Hindi is written in Devanagari, never in Roman letters.',
      'ऐप अपने लेबल अंग्रेज़ी में लिखता है, और अंग्रेज़ी ही डिफ़ॉल्ट है। ये पंक्तियाँ इस सेटिंग को मानती हैं: हर स्कैन के नीचे एक पंक्ति का अर्थ, भाव की उम्र के शब्द (आज भाव नहीं आया, पुराना भाव, आज का नहीं), मूवर पट्टी और दोबारा जोड़ने के संदेश। हिंदी देवनागरी में लिखी जाती है, रोमन में कभी नहीं।') + '</div></div>';
    x += `<div class="row between toggle-row"><div><b>Show side panel</b><div class="hint">5 shortcuts on the right edge (Menu › Side panel to fill the slots)</div></div><label class="switch"><input type="checkbox" id="spOn2"${(S.settings.sidePanel ? ' checked' : '')}><span></span></label></div>`;
    x += `<div class="row between toggle-row"><div><b>Auto-refresh prices</b><div class="hint">${(WEB ? bi('Every ' + refreshMinutes() + ' min', 'हर ' + refreshMinutes() + ' मिनट') : bi('Every 60 s', 'हर 60 सेकंड'))} ${bi('during NSE hours (9:15–15:30 IST, Mon–Fri, not on exchange holidays)', 'NSE के समय (9:15–15:30 IST, सोम–शुक्र, छुट्टियों को छोड़कर)')}</div></div><label class="switch"><input type="checkbox" id="autoRf"${(S.settings.autoRefresh ? ' checked' : '')}><span></span></label></div>`;
    if (WEB) x += `<div class="field"><label for="rfSpeed">${bi('Refresh interval (market hours)', 'रिफ़्रेश अंतराल (बाज़ार खुलने के समय)')}</label><select id="rfSpeed">${RF_CHOICES.map(m => { return `<option value="${m}"${(String(refreshMinutes()) === m ? ' selected' : '')}>${bi(m + (m === '1' ? ' minute (default)' : ' minutes'), m + ' मिनट' + (m === '1' ? ' (डिफ़ॉल्ट)' : ''))}</option>`; }).join('')}</select><div class="hint">${bi('Every price shows the time it belongs to and how old it is, and a price older than this interval while the market is open is marked Old. This interval applies while the NSE is open: outside market hours the app does not poll at all, and prices are fetched when you open the app or tap refresh.', 'हर भाव के साथ उसका समय और उम्र दिखती है, और बाज़ार खुला होने पर इस अंतराल से पुराना भाव Old चिह्नित होता है। यह अंतराल NSE खुलने पर लागू है: बाज़ार बंद होने पर ऐप कोई पोलिंग नहीं करता, भाव ऐप खोलने या रीफ़्रेश दबाने पर आते हैं।')}</div></div>`;
    x += `<div class="row between toggle-row"><div><b>Show selected portfolio in market cube</b><div class="hint">When a person is selected, combines all their accounts; a selected folder shows that account. Hidden for Whole family. Respects Hide amounts.</div></div><label class="switch"><input type="checkbox" id="heroPortfolioOn"${(S.settings.heroPortfolio ? ' checked' : '')}><span></span></label></div>`;
    x += `<div class="row between toggle-row"><div><b>Compact view</b><div class="hint">Long sections fold to their heading; tap a heading to open it, so pages stay short. Off = Detail view, everything open. The Compact / Detail buttons at the top of each screen do the same.</div></div><label class="switch"><input type="checkbox" id="viewCompact"${(viewMode() === 'compact' ? ' checked' : '')}><span></span></label></div>`;
    x += `<div class="row between toggle-row"><div><b>Simple menu</b><div class="hint">Short menu with plain words. Every screen is still there: tap the small arrow beside an entry to open its sub menu. Off = the full menu in the original order.</div></div><label class="switch"><input type="checkbox" id="menuSimple"${(menuMode() === 'simple' ? ' checked' : '')}><span></span></label></div>`;
    x += `<div class="row between toggle-row"><div><b>Hide amounts (privacy)</b><div class="hint">Blurs every ₹ amount; the 👁 button in the top bar does the same. Press and hold an amount to peek.</div></div><label class="switch"><input type="checkbox" id="hideAmt"${(S.settings.hideAmt ? ' checked' : '')}><span></span></label></div>`;
    x += `<div class="row between toggle-row"><div><b>Start with amounts hidden</b><div class="hint">Every time the app opens (good when others can see your screen)</div></div><label class="switch"><input type="checkbox" id="hideAmtOpen"${(S.settings.hideAmtOpen ? ' checked' : '')}><span></span></label></div>`;
    const todayKey = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
    const H = window.Holidays;
    x += `<div class="field"><label>Market holidays</label><div class="card soft"><div class="hint">${(C.isHoliday(todayKey) ? '<b>Today is an exchange holiday</b>: prices are not refreshed.<br>' : '')}Next closures: ${(H.upcoming(todayKey, 3).map(h => { return esc(h[0].split('-').reverse().join('-') + ' ' + h[1]); }).join(' · ') || 'none listed')}.${(H.covered(todayKey) ? '' : ' <b>No built-in list for this year yet</b>: add the dates below once NSE publishes its calendar.')}</div>`;
    x += `<textarea id="hdExtra" rows="3" class="input" placeholder="Extra closed days, one per line: 2027-01-26" spellcheck="false" autocapitalize="off">${esc((S.settings.extraHolidays || []).join('\n'))}</textarea><button type="button" class="btn sm ghost mt" id="hdSave">Save holidays</button></div></div>`;
    body.innerHTML = x;
    $('#hideAmt', body).onchange = function () { S.settings.hideAmt = this.checked; save(); applyPrivacy(); };
    $('#hideAmtOpen', body).onchange = function () { S.settings.hideAmtOpen = this.checked; save(); };
    $('#heroPortfolioOn', body).onchange = function () { S.settings.heroPortfolio = this.checked; save(); render(true); };
    $('#hdSave', body).onclick = () => {
      const raw = $('#hdExtra', body).value.split(/[\s,;]+/).filter(Boolean);
      const ok = C.setExtraHolidays(raw);
      S.settings.extraHolidays = ok;save();render(true);
      toast(ok.length === raw.length ? (ok.length ? ok.length + ' holiday' + (ok.length === 1 ? '' : 's') + ' saved' : 'No extra holidays') : 'Saved ' + ok.length + ' · ignored ' + (raw.length - ok.length) + ' (use YYYY-MM-DD)');
    };
    $('#bhTheme', body).onclick = () => { while (sheetStack.length) closeTop(); setTab('themes'); };
    $('#autoRf', body).onchange = function () { S.settings.autoRefresh = this.checked; save(); };
    if ($('#rfSpeed', body)) $('#rfSpeed', body).onchange = function () { S.settings.refreshSpeed = this.value; save(); toast(bi('Refresh interval saved', 'रिफ़्रेश अंतराल सहेजा गया')); render(true); };
    $('#appLang', body).onchange = function () { setAppLang(this.value); render(true); toast(this.value === 'hi' ? 'भाषा: हिंदी' : 'Language: English'); };
    $('#spOn2', body).onchange = function () { S.settings.sidePanel = this.checked; save(); renderSidePanel(); };
    $('#viewCompact', body).onchange = function () { setViewMode(this.checked ? 'compact' : 'detail'); toast(this.checked ? 'Compact view' : 'Detail view'); };
    $('#menuSimple', body).onchange = function () { S.settings.menuMode = this.checked ? 'simple' : 'full'; saveUi(); render(true); toast(this.checked ? 'Simple menu' : 'Full menu'); };
  }, '', { size: 'form' });
}
// 3.11: Settings › App name: the title (Home banner, top bar, menu, start screen, PDFs) and the line under it
function openAppNameSettings() {
  openSheet('App name', body => {
    const D = AppName;
    const cur = D.get(S.settings);
    let x = `<p class="hint" style="margin-top:0">Shown on the Home banner, top bar, menu, start screen, sign-in screen and PDF downloads. Up to ${D.MAX} characters each; leave empty for the default.</p>`;
    x += fld('App name', inp('an_name', cur.name, 'text', `maxlength="${D.MAX}" autocomplete="off" placeholder="${esc(D.DEFAULT_NAME)}"`));
    x += fld('Subtitle (line under the name)', inp('an_sub', cur.sub, 'text', `maxlength="${D.MAX}" autocomplete="off" placeholder="${esc(D.DEFAULT_SUB)}"`));
    x += '<div class="row" style="gap:8px"><button type="button" class="btn" id="an_save">Save</button><button type="button" class="btn ghost" id="an_reset">Reset to default</button></div>';
    x += `<p class="hint">Default: <b>${esc(D.DEFAULT_NAME)}</b> · ${esc(D.DEFAULT_SUB)}. The home-screen icon label set at install time does not change.</p>`;
    body.innerHTML = x;
    // 4.13: saves on Save, on Enter and when a box loses focus (Android: tapping Save first closes the keyboard and the
    // sheet jumps, so the tap could miss the button). Each refresh step is guarded so one failing screen cannot undo it.
    let last = cur.name + '\u0001' + cur.sub;
    function apply(name, sub, quiet) {
      const v = D.toSettings(name, sub);
      if (v.appName) S.settings.appName = v.appName; else delete S.settings.appName;
      if (v.appSub) S.settings.appSub = v.appSub; else delete S.settings.appSub;
      S.settings.appNameT = Date.now();
      try { localStorage.setItem('fp_app_name', JSON.stringify({ appName: v.appName, appSub: v.appSub, t: S.settings.appNameT })); } catch (e) { }
      save();
      [() => { applyAppName(); }, () => { writeUiHint(); }, () => { applyTheme(); }, () => { render(true); }, () => { renderSideUser(); }, () => { setSyncMsg(syncMsg); }].forEach(f => { try { f(); } catch (e) { } });
      const n = D.get(S.settings); last = n.name + '\u0001' + n.sub;
      if (!quiet) { $('#an_name', body).value = n.name; $('#an_sub', body).value = n.sub; }
      toast(`Saved: ${n.name} · ${n.sub}`);
    }
    function fromBoxes(quiet) {
      const a = $('#an_name', body).value;
      const b = $('#an_sub', body).value;
      const n = D.get(D.toSettings(a, b));
      if (n.name + '\u0001' + n.sub === last && quiet) return;
      apply(a, b, quiet);
    }
    const sv = $('#an_save', body);
    sv.addEventListener('pointerdown', e => { e.preventDefault(); }); // keep the keyboard open so the tap lands
    sv.onclick = () => { fromBoxes(false); };
    ['#an_name', '#an_sub'].forEach(id => {
      const el = $(id, body);
      el.addEventListener('change', () => { fromBoxes(true); });
      el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); fromBoxes(false); el.blur(); } });
    });
    $('#an_reset', body).onclick = () => { apply('', ''); };
  }, '', { size: 'form' });
}
function openPriceSettings() {
  openSheet('Live prices & data sources', body => {
    const nc = WEB ? window.WebNet.getConfig() : {};
    let x = `<div class="row between toggle-row"><div><b>Prefer NSE / BSE live prices</b><div class="hint">NSE India quote for NSE stocks, BSE India for BSE scrips (and as the second try). Falls back to Yahoo Finance (~15 min delayed) automatically.</div></div><label class="switch"><input type="checkbox" id="liveEx"${(S.settings.liveExchange ? ' checked' : '')}><span></span></label></div>`;
    x += `<div class="card soft"><b>Status</b><div class="hint" id="exStat">${exStatusHtml()}</div><button class="btn sm ghost mt" id="exTest" type="button">Test NSE · BSE · Yahoo now</button><div id="exOut" class="hint mt"></div></div>`;
    if (WEB) {
      x += '<div class="section-title">Your own proxy (recommended for NSE live)</div>';
      x += `<p class="hint">Through the free public relay (r.jina.ai) NSE / BSE live quotes are fetched for your ${10} biggest holdings per refresh (the relay allows ~20 requests a minute); the rest use Yahoo. NSE sometimes blocks public relays; then BSE and Yahoo are used automatically. A free Cloudflare Worker of your own removes the limit and is more reliable (copy-paste script in the README). The proxy only forwards public price requests; your portfolio never leaves the device.</p>`;
      x += fld('Custom proxy (tried first)', inp('n_custom', nc.custom, 'text', 'placeholder="https://my-proxy.workers.dev/?url=" autocapitalize="off" spellcheck="false"'));
      x += '<p class="hint" style="margin-top:-6px">Prefix ending in <b>=</b> gets the URL encoded; or use <b>{url}</b> as a placeholder; otherwise the URL is appended as-is.</p>';
      x += `<details class="card soft"><summary><b>Advanced relays</b></summary><div class="mt">${fld('Public relay prefix', inp('n_relay', nc.relay, 'text', 'autocapitalize="off" spellcheck="false"'))}`;
      x += fld('News converter prefix (rss2json)', inp('n_rss', nc.rss, 'text', 'autocapitalize="off" spellcheck="false"'));
      x += fld('rss2json API key (optional)', inp('n_key', nc.rssKey, 'text', 'autocapitalize="off" spellcheck="false"')) + '</div></details>';
      x += '<div class="row"><button class="btn grow" id="n_save" type="button">Save</button><button class="btn ghost grow" id="n_reset" type="button">Defaults</button></div>';
    }
    x += '<p class="hint mt">Sources: NSE India, BSE India, Yahoo Finance (unofficial), mfapi.in / AMFI for MF NAV, NSE corporate calendar, Google News.</p>';
    body.innerHTML = x;
    $('#liveEx', body).onchange = function () { S.settings.liveExchange = this.checked; save(); if (this.checked) refreshAll({ force: true }); else render(true); };
    const g = id => { const e = $(`#${id}`, body); return e ? e.value.trim() : ''; };
    if (WEB) {
      $('#n_save', body).onclick = () => { window.WebNet.setConfig({ custom: g('n_custom'), relay: g('n_relay'), rss: g('n_rss'), rssKey: g('n_key') }); EX.nseFail = 0; EX.nseDownUntil = 0; toast('Saved'); };
      $('#n_reset', body).onclick = () => { window.WebNet.setConfig({}); closeTop(); openPriceSettings(); toast('Defaults restored'); };
    }
    $('#exTest', body).onclick = () => {
      if (WEB) window.WebNet.setConfig({ custom: g('n_custom'), relay: g('n_relay') || window.WebNet.defaults().relay, rss: g('n_rss') || window.WebNet.defaults().rss, rssKey: g('n_key') });
      const out = $('#exOut', body);out.innerHTML = 'Testing… (can take ~30 s)';
      const h = { symbol: 'RELIANCE', exchange: 'NSE' };
      var t0;
      const tests = [
        ['NSE India (RELIANCE)', () => { return nseQuote(h); }],
        ['BSE India (500325)', () => { return bseQuote({ symbol: '500325', exchange: 'BSE' }); }],
        ['Yahoo (RELIANCE.NS)', () => { return yahoo('/v8/finance/chart/RELIANCE.NS?range=1d&interval=1d').then(t => { const q = C.parseYahooChart(t); q.src = 'yahoo'; return q; }); }]
      ];
      if (WEB) window.WebNet.clearCache();
      pool(tests, 1, tt => {
        t0 = Date.now();
        return tt[1]().then(q => { return '✅ ' + tt[0] + ': ' + C.fmtINR(q.price) + ' · ' + srcLabel(q) + ' · ' + (Date.now() - t0) + ' ms'; }, e => { return `❌ ${tt[0]}: ${e.message}`; });
      }).then(r => {
        if (/❌ NSE/.test(r[0])) { EX.nseFail = 2; EX.nseDownUntil = Date.now() + 30 * 60000; } else { EX.nseFail = 0; EX.nseDownUntil = 0; }
        out.innerHTML = r.map(esc).join('<br>') + (/❌ NSE/.test(r[0]) ? '<br><b>NSE is blocked on this route.</b> BSE live + Yahoo are used instead. Add your own proxy above for NSE live.' : '');
        const st = $('#exStat', body); if (st) st.innerHTML = exStatusHtml();
      });
    };
  }, '', { size: 'form' });
}
function exStatusHtml() {
  const parts = [priceMixText()];
  parts.push(nseAvailable() ? `NSE route: will be tried${(EX.nseErr ? ` (last error: ${esc(EX.nseErr.slice(0, 60))})` : '')}` : `NSE route: blocked, paused until ${clockIST(EX.nseDownUntil)} (BSE + Yahoo in use)`);
  if (EX.lastRun) parts.push(`Last exchange refresh ${clockIST(EX.lastRun)}: ${EX.ok.nse} NSE, ${EX.ok.bse} BSE`);
  parts.push(`Live quotes per refresh: ${(S.settings.liveExchange ? exchangeBudget() + ' biggest holdings' : 'off')}`);
  return parts.join('<br>');
}
function openSecurity() {
  openSheet('Security, PIN & fingerprint', body => {
    function draw() {
      const on = !!(S.settings.pin && S.settings.pin.hash);
      const bioOn = !!(window.Secure && Secure.bio.enrolled());
      let x = `<div class="card soft"><b>${(on ? '🔒 App PIN is on' : '🔓 No app PIN')}</b><div class="hint">${(on ? `The PIN is required to open any person\'s profile and documents${(S.settings.lockOnOpen ? ', and to open the app' : '')}. It unlocks for 5 minutes.` : 'Set a 4–8 digit PIN to protect profiles (PAN, Aadhaar, bank accounts, documents).')}</div></div>`;
      x += on ? '<div class="row"><button class="btn ghost grow" id="pinChange">Change PIN</button><button class="btn danger grow" id="pinOff">Turn off PIN</button></div><button class="btn ghost block mt" id="pinLock">Lock now</button>' : '<button class="btn block" id="pinSet">Set app PIN</button>';
      if (on) {
        x += '<div class="section-title">Fingerprint / Face ID</div>';
        x += `<div class="row between toggle-row"><div><b>Unlock with fingerprint / Face ID</b><div class="hint" id="bioHint">Uses this device\'s own fingerprint, face or screen lock (WebAuthn, nothing leaves the device). The PIN always keeps working, so you can never be locked out.</div></div><label class="switch"><input type="checkbox" id="bioTg"${(bioOn ? ' checked' : '')}><span></span></label></div>`;
        x += `<div class="row between toggle-row"><div><b>Ask when the app opens</b><div class="hint">PIN or fingerprint when ${esc(APP_NAME)} starts and after 5 minutes in the background.</div></div><label class="switch"><input type="checkbox" id="lockOpen"${(S.settings.lockOnOpen ? ' checked' : '')}><span></span></label></div>`;
        if (bioOn && window.Secure && Secure.vault.exists()) x += `<button class="btn ghost block mt" id="bioVault">${(Secure.vault.hasBio() ? '🔑 Fingerprint also unlocks API keys ✓ (tap to unlink)' : '🔑 Also unlock API keys with fingerprint')}</button>`;
      } else x += '<div class="card soft hint mt">Set a PIN first to turn on fingerprint / Face ID unlock (the PIN stays as the fallback).</div>';
      x += '<p class="hint mt">The PIN is stored only as a salted PBKDF2 hash on this device. It is a privacy lock for the app screen: it does not encrypt the browser storage, so keep the device itself locked. API keys and encrypted backups use their own passphrase (AES-256-GCM). If you forget the PIN, delete this site\'s data in the browser and restore a backup. Masked numbers (PAN, Aadhaar, accounts) are shown in full only when tapped and hide again after 20 seconds.</p>';
      body.innerHTML = x;
      if ($('#pinSet', body)) $('#pinSet', body).onclick = () => { newPin(draw); };
      if ($('#pinChange', body)) $('#pinChange', body).onclick = () => { requirePinFresh(() => { newPin(draw); }); };
      if ($('#pinOff', body)) $('#pinOff', body).onclick = () => { requirePinFresh(() => { delete S.settings.pin; S.settings.lockOnOpen = false; if (window.Secure) Secure.bio.remove(); save(); unlockedUntil = 0; toast('PIN turned off (fingerprint unlock removed too)'); draw(); render(true); }); };
      if ($('#pinLock', body)) $('#pinLock', body).onclick = () => { unlockedUntil = 0; if (window.Secure) Secure.vault.lock(); toast('Locked'); if (S.settings.lockOnOpen) { closeTop(); showAppLock(); } };
      const tg = $('#bioTg', body);
      if (tg) {
        if (window.Secure) Secure.bio.supported().then(ok => { if (!ok && !bioOn) { tg.disabled = true; const hh = $('#bioHint', body); if (hh) hh.innerHTML = 'Not available here: this browser / device does not offer fingerprint or Face ID to websites (needs Chrome, Edge or Safari with a screen lock set, and the https app address). The PIN keeps working.'; } });
        tg.onchange = () => {
          const want = tg.checked; draw();
          if (!want) return confirmBox('Remove fingerprint / Face ID unlock from this device? The PIN keeps working.', () => { Secure.bio.remove(); toast('Fingerprint unlock removed'); draw(); });
          requirePinFresh(() => {
            Secure.bio.enrol({ displayName: APP_NAME + ' (this device)' }).then(rec => {
              toast('Fingerprint / Face ID unlock is on');
              draw();
              if (rec.prf && Secure.vault.isUnlocked()) confirmBox('Also unlock your API keys with the fingerprint?', () => { Secure.vault.linkBio().then(() => { toast('API keys: fingerprint unlock on'); draw(); }, e => { toast(e.message); }); });
            }, e => { toast(e.message); draw(); });
          });
        };
      }
      const lo = $('#lockOpen', body);
      if (lo) lo.onchange = () => { S.settings.lockOnOpen = lo.checked; save(); toast(lo.checked ? 'The app will ask for the PIN when it opens' : 'No lock when the app opens'); draw(); };
      const bv = $('#bioVault', body);
      if (bv) bv.onclick = () => {
        if (Secure.vault.hasBio()) { Secure.vault.unlinkBio(); toast('API keys: passphrase only'); return draw(); }
        unlockKeys(() => { Secure.vault.linkBio().then(() => { toast('API keys: fingerprint unlock on'); draw(); }, e => { toast(e.message); }); });
      };
    }
    draw();
  }, '', { size: 'form' });
}
function requirePinFresh(cb) { unlockedUntil = 0; requirePin('Confirm your current PIN.', cb, { pinOnly: true }); }
function newPin(done) {
  pinPrompt('New PIN', '4–8 digits', (pin, close1) => {
    close1();
    pinPrompt('Confirm PIN', 'Enter the same PIN again', (pin2, close2) => {
      if (pin2 !== pin) return close2('PINs do not match');
      Vault.makePin(pin).then(rec => { S.settings.pin = rec; save(); unlockedUntil = Date.now() + 5 * 60000; close2(); toast('App PIN set'); render(true); if (done) done(); }).catch(e => { close2(e.message); });
    });
  });
}
// ---------------- 2.6: encrypted backups (local file + Dropbox app folder) ----------------
function dbxConnected() { try { return localStorage.getItem('fp_dbx_on') === '1'; } catch (e) { return false; } }
function buildBackupObj(withDocs, withKeys, selection) {
  const d = new Date();
  const obj = { app: 'DugarPortfolio', version: C.STATE_VERSION, appVersion: APP_VERSION, exportedAt: d.toISOString(), sections: selection ? selection.sections : ['portfolio', 'settings'], state: selection ? selection.state : S };
  if (withKeys && window.Secure) { const rec = Secure.vault.exportRecord(); if (rec) obj.secure = rec; } // stays encrypted with the key-vault passphrase
  return (withDocs && window.Vault ? Vault.exportDocs().then(docs => { obj.docs = docs; }) : Promise.resolve()).then(() => { return obj; });
}
function encryptBackup(obj, pass) {
  return Secure.crypto.encryptText(JSON.stringify(obj), pass, { app: 'DugarPortfolio', appVersion: APP_VERSION, exportedAt: obj.exportedAt, hasDocs: !!obj.docs, hasKeys: !!obj.secure });
}
function askBackupPass(cb) {
  passPrompt('Backup passphrase', 'The backup is encrypted on this device with this passphrase (AES-256-GCM). You need it to restore. It is not saved anywhere.', { confirm: true, min: 8, okText: 'Encrypt' }, cb);
}
// restore an encrypted envelope: ask the passphrase, decrypt locally, then hand the JSON to onPlain(text)
function decryptBackupFlow(env, onPlain) {
  passPrompt('Restore encrypted backup', `Enter the passphrase used when this backup was made${(env.exportedAt ? ` (${String(env.exportedAt).slice(0, 10)})` : '')}.`, { okText: 'Decrypt' }, (pass, done) => {
    Secure.crypto.decryptText(env, pass).then(plain => { done(); onPlain(plain); }, e => { done(e.message); });
  });
}
function withDropbox(fn) {
  unlockKeys(() => {
    const cfg = Secure.vault.get().dropbox || {};
    LiveData.Dropbox.token(cfg).then(r => {
      const p = r.updates ? ((() => { const d = Secure.vault.get(); Object.assign(d.dropbox, r.updates); return Secure.vault.put(d); }))() : Promise.resolve();
      return p.then(() => { return fn(r.token, cfg); });
    }).catch(e => { toast(`Dropbox: ${e.message}`); });
  });
}
function dropboxSetup(onDone) {
  const ensureVault = cb => {
    if (Secure.vault.exists()) return unlockKeys(cb);
    passPrompt('Create key vault', 'Dropbox access is stored encrypted in the key vault. Choose its passphrase (8+ characters).', { confirm: true, min: 8, okText: 'Create' }, (pass, done) => { Secure.vault.setup(pass).then(() => { done(); cb(); }, e => { done(e.message); }); });
  };
  picker('Connect your Dropbox', [
    { label: '🔗 Sign in with my Dropbox app (PKCE)', sub: 'Uses your own app key (App folder access). Recommended: refreshes by itself.', value: 'oauth' },
    { label: '📋 Paste an access token', sub: 'Generated in your Dropbox app console. Short-lived tokens expire after ~4 hours.', value: 'token' }
  ], how => {
    ensureVault(() => {
      if (how === 'token') return passPrompt('Dropbox access token', 'From dropbox.com/developers/apps › your app › Generate access token. Stored encrypted on this device.', { okText: 'Save', placeholder: 'sl.…' }, (tok, done) => {
        tok = tok.trim(); const d = Secure.vault.get(); d.dropbox = { mode: 'token', token: tok };
        Secure.vault.put(d).then(() => { localStorage.setItem('fp_dbx_on', '1'); done(); toast('Dropbox connected'); if (onDone) onDone(); }, e => { done(e.message); });
      });
      passPrompt('Dropbox app key', `Create a free app at dropbox.com/developers/apps (Scoped access › App folder; permissions files.content.write + files.content.read). Add this redirect URI in its settings: ${LiveData.Dropbox.redirectUri()}`, { okText: 'Continue', placeholder: 'App key' }, (key, done) => {
        LiveData.Dropbox.startAuth(key.trim()).then(url => { done(); location.href = url; }, e => { done(e.message); });
      });
    });
  });
}
// back from Dropbox with ?code=: unlock the vault, swap the code for tokens, save them encrypted
function finishDropboxAuth() {
  if (!window.LiveData) return;
  const pend = LiveData.Dropbox.pending(); if (!pend) return;
  setTab('settings');
  unlockKeys(() => {
    LiveData.Dropbox.finishAuth(pend).then(tk => {
      const d = Secure.vault.get(); d.dropbox = tk; return Secure.vault.put(d);
    }).then(() => { localStorage.setItem('fp_dbx_on', '1'); LiveData.Dropbox.clearPending(); toast('Dropbox connected'); openBackup(); }, e => { LiveData.Dropbox.clearPending(); toast(`Dropbox sign-in failed: ${e.message}`); });
  });
}
// 4.03: 'Delete all data' moved from the Settings page into Privacy, backup & restore (Danger zone)
// 6.31: run the re-index over the real portfolio and say what it filled, in counts and in words
function reindexNow(body) {
  const HI = appLang() === 'hi';
  const fld = (k) => ({ isin: 'ISIN', bseCode: 'BSE ' + (HI ? '\u0915\u094b\u0921' : 'code'), bseSymbol: 'BSE ' + (HI ? '\u0938\u093f\u0902\u092c\u0932' : 'symbol'), sector: (HI ? '\u0938\u0947\u0915\u094d\u091f\u0930' : 'sector'), exchange: (HI ? '\u090f\u0915\u094d\u0938\u091a\u0947\u0902\u091c' : 'exchange'), symbol: (HI ? '\u0938\u093f\u0902\u092c\u0932' : 'symbol'), name: (HI ? '\u0928\u093e\u092e' : 'name') }[k] || k);
  if (!window.DataCheck || !DataCheck.reindexHoldings) return toast(bi('Re-index is not available in this build', '\u0907\u0938 \u092c\u093f\u0932\u094d\u0921 \u092e\u0947\u0902 \u0926\u094b\u092c\u093e\u0930\u093e \u091c\u094b\u0921\u093c\u0928\u093e \u0909\u092a\u0932\u092c\u094d\u0927 \u0928\u0939\u0940\u0902 \u0939\u0948'));
  const before = JSON.stringify(S.holdings);
  const r = DataCheck.reindexHoldings(S, {
    // 6.33: the shipped NSE / BSE list answers first, so a recent listing is found and its blank fields fill
    listedInfo: (v) => {
      const s = (window.StockList && StockList.info) ? StockList.info(v) : null;
      if (s) return { isin: s.isin, nse: s.exchange === 'NSE' ? s.symbol : '', bseCode: s.bseCode || '', bseTicker: s.bseTicker || '', name: s.name || '', yahoo: s.yahoo };
      return C.listedInfo(v);
    },
    search: (q, n) => { const a = (window.StockList && StockList.ready()) ? StockList.search(q, n) : []; return a.length ? a : C.localStockSearch(q, n); },
    // Sectors.lookup gives { sector, industry }; only the sector name goes into the holding
    sector: (sym, names) => { try { const r = (window.Sectors && Sectors.lookup) ? Sectors.lookup(sym, names) : null; return !r ? '' : (typeof r === 'string' ? r : (r.sector || '')); } catch (e) { return ''; } },
    codeLike: C.isCodeLike,
    isDebt: C.isDebt
  });
  const changed = JSON.stringify(S.holdings) !== before;
  if (changed) { save(); render(true); }
  const info = $('#reindexInfo', body);
  if (!info) return;
  // the same counts, in the app's language: no English left standing in the Hindi card
  const why = {};
  r.blank.forEach(b => { const k = b.field || '-'; why[k] = (why[k] || 0) + 1; });
  const fields = {};
  r.changed.forEach(c => { fields[c.field] = (fields[c.field] || 0) + 1; });
  const unknown = r.blank.filter(b => !b.field).length;
  const nTotal = `<b>${r.total}</b> ` + bi('stock' + (r.total === 1 ? '' : 's') + ' checked', '\u0936\u0947\u092f\u0930 ' + (r.total === 1 ? '\u091c\u093e\u0901\u091a\u093e' : '\u091c\u093e\u0901\u091a\u0947'));
  let t = nTotal + ' · <b>' + r.touched + '</b> ' + bi('updated', '\u0905\u092a\u0921\u0947\u091f') + ' · <b>' + r.already + '</b> ' + bi('already complete', '\u092a\u0939\u0932\u0947 \u0938\u0947 \u092a\u0942\u0930\u0947') + (unknown ? (' · ' + unknown + ' ' + bi('not in the list', '\u0938\u0942\u091a\u0940 \u092e\u0947\u0902 \u0928\u0939\u0940\u0902')) : '') + '.';
  if (Object.keys(fields).length) t += ' ' + bi('Filled', '\u092d\u0930\u093e') + ': ' + Object.keys(fields).map(k => { return fields[k] + ' ' + fld(k); }).join(', ') + '.';
  if (r.names.length) t += ' ' + bi('Company names filled from the list', '\u0938\u0942\u091a\u0940 \u0938\u0947 \u0915\u0902\u092a\u0928\u0940 \u0915\u0947 \u0928\u093e\u092e \u092d\u0930\u0947') + ': ' + r.names.length + '.';
  const bkeys = Object.keys(why);
  if (bkeys.length) {
    const parts = bkeys.map(k => {
      const f = (k === '-' ? '' : k);
      const reason = f ? bi('no ' + f + ' in the app\u2019s list', '\u0910\u092a \u0915\u0940 \u0938\u0942\u091a\u0940 \u092e\u0947\u0902 ' + fld(f) + ' \u0928\u0939\u0940\u0902') : bi('not in the app\u2019s NSE / BSE list', '\u0910\u092a \u0915\u0940 NSE / BSE \u0938\u0942\u091a\u0940 \u092e\u0947\u0902 \u0928\u0939\u0940\u0902');
      return why[k] + ' \u00d7 ' + (f ? fld(f) + ': ' + reason : reason);
    });
    t += ' ' + bi('Still blank', '\u0905\u092d\u0940 \u092d\u0940 \u0916\u093e\u0932\u0940') + ': ' + parts.join('; ') + '.';
  }
  if (!changed) t += ' ' + bi('Nothing on this device changed.', '\u0907\u0938 \u0921\u093f\u0935\u093e\u0907\u0938 \u092a\u0930 \u0915\u0941\u091b \u0928\u0939\u0940\u0902 \u092c\u0926\u0932\u093e\u0964');
  info.innerHTML = t;
  toast(changed ? (HI ? ('\u0926\u094b\u092c\u093e\u0930\u093e \u091c\u094b\u0921\u093c\u093e: ' + r.touched + ' \u0939\u094b\u0932\u094d\u0921\u093f\u0902\u0917 \u0905\u092a\u0921\u0947\u091f') : `Re-index: ${r.touched} holding${(r.touched === 1 ? '' : 's')} updated`) : bi('Re-index: nothing to fill', '\u0926\u094b\u092c\u093e\u0930\u093e \u091c\u094b\u0921\u093c\u093e: \u092d\u0930\u0928\u0947 \u0915\u0947 \u0932\u093f\u090f \u0915\u0941\u091b \u0928\u0939\u0940\u0902'));
}
function wipeAllData() {
    confirmBox(`Delete ALL persons, folders, holdings, profiles, documents and saved API keys from this ${(WEB ? 'browser' : 'phone')}?`, () => {
    confirmBox('This permanently deletes the data on this device, including documents and the automatic local backup. It cannot be undone. Delete everything now?', () => {
      S = C.emptyState(); CACHE = { quotes: {}, navs: {}, news: {} }; memberFilter = ''; personFilter = ''; unlockedUntil = 0;
      if (window.Vault) Vault.clearDocs().catch(e => { toast(`Could not delete documents: ${e.message}`); });
      if (window.Secure) { Secure.vault.reset(); Secure.bio.remove(); } if (window.Account) { Account.clear(); Account.bioForget(); ACC = null; DEK = null; } try { localStorage.removeItem('fp_dbx_on'); } catch (e) { } clsFilter = '';
      save(); try { localStorage.removeItem(AUTO_BACKUP_KEY); localStorage.removeItem(STATE_KEY + '_damaged'); bkClear(); cacheClear(); localStorage.removeItem(AUTO_AT_KEY); } catch (e2) { toast('Could not delete the automatic backup'); }
      while (sheetStack.length) closeTop(); saveCache(); applyTheme(); render(); renderDrawerScope(); toast('All data deleted');
    });
  });
}
function markBackup() { try { localStorage.setItem('fp_last_backup', String(Date.now())); } catch (e) { } }
function openBackup() {
  openSheet('Privacy, backup & restore', body => {
    const prefs = autoBackupPrefs();
    let autoRaw = null;
    try { autoRaw = JSON.parse(localStorage.getItem(AUTO_BACKUP_KEY) || 'null'); } catch (e) { }
    const autoWhen = autoBackupAt() || (autoRaw && isFinite(autoRaw.createdAt)) ? new Date(autoBackupAt() || autoRaw.createdAt).toLocaleString('en-IN') : 'No snapshot yet';
    let x = '<div class="card soft hint">🔒 Everything stays on this device (browser storage + IndexedDB for documents). Nothing is public. Backups below are encrypted here before they leave the device; only you have the passphrase.</div>';
    x += '<div class="card soft"><b>Choose backup contents</b><label class="row check-row"><input type="checkbox" id="bkPortfolio" checked> <span>People, profiles, folders and holdings</span></label><label class="row check-row"><input type="checkbox" id="bkSettings" checked> <span>App settings and portfolio options</span></label><div class="hint">Documents and the API-key vault can be selected separately below.</div></div>';
    x += '<div class="card soft"><b>🔐 Encrypted backup file (recommended)</b><div class="hint">Selected contents are encrypted on this device with your passphrase (AES-256-GCM, PBKDF2). Safe to keep in Drive, email or WhatsApp.</div><label class="row check-row"><input type="checkbox" id="bkKeys" checked> <span>Include the API-key vault <small class="muted">(stays locked with its own passphrase)</small></span></label><button class="btn block" id="encExport" type="button">' + bi('Download encrypted backup (.dpbk)', 'एन्क्रिप्टेड बैकअप सहेजें (.dpbk)') + '</button><button class="btn ghost block mt" id="encShare" type="button">' + bi('Share encrypted backup', 'एन्क्रिप्टेड बैकअप भेजें') + '</button></div>';
    x += `<div class="card soft"><b>☁️ Dropbox (your own private app folder)</b><div class="hint" id="dbxStat">${(dbxConnected() ? 'Connected. Backups go to Apps › <i>your app</i> as encrypted .dpbk files.' : 'Not connected. Optional: uses your own Dropbox app; the file is encrypted before upload.')}</div>${(dbxConnected() ? '<button class="btn block mt" id="dbxUp" type="button">⬆ Back up to Dropbox now</button><button class="btn ghost block mt" id="dbxDown" type="button">⬇ Restore from Dropbox</button><button class="btn ghost block mt" id="dbxOff" type="button">Disconnect Dropbox</button>' : '<button class="btn ghost block mt" id="dbxOn" type="button">Connect Dropbox</button>')}</div>`;
    x += '<div class="card soft"><b>Export backup (plain JSON)</b><div class="hint">The selected portfolio and settings, plus optional documents, in one JSON file.</div>';
    x += '<label class="row check-row"><input type="checkbox" id="bkDocs"> <span>Include documents <small class="muted" id="bkDocInfo">(checking…)</small></span></label>';
    x += '<button class="btn block" id="exportBtn">' + bi('Download backup (JSON)', 'बैकअप सहेजें (JSON)') + '</button><button class="btn ghost block mt" id="shareBtn">' + bi('Share / save to Drive or WhatsApp', 'Drive या WhatsApp पर भेजें') + '</button><button class="btn ghost block mt" id="copyBtn">Copy backup as text</button><button class="btn ghost block mt" id="exportCsv">' + bi('Export holdings (CSV)', 'होल्डिंग्स CSV सहेजें') + '</button><div class="hint mt">If download does nothing (common inside in-app browsers), use Share or Copy.</div></div>';
    // 6.31: re-index against the app's own NSE / BSE list. Fills blanks only, never overwrites what he typed.
    x += '<div class="card soft"><b>' + bi('Re-index holdings', '\u0939\u094b\u0932\u094d\u0921\u093f\u0902\u0917\u094d\u0938 \u0926\u094b\u092c\u093e\u0930\u093e \u091c\u094b\u0921\u093c\u0947\u0902') + '</b><div class="hint">' + bi('Fills a blank NSE symbol, exchange, company name, ISIN, BSE code or sector from the app\u2019s own NSE / BSE list. Anything already filled is left exactly as it is, and a field the list does not know stays empty.', '\u0910\u092a \u0915\u0940 \u0905\u092a\u0928\u0940 NSE / BSE \u0938\u0942\u091a\u0940 \u0938\u0947 \u0916\u093e\u0932\u0940 NSE \u0938\u093f\u0902\u092c\u0932, \u090f\u0915\u094d\u0938\u091a\u0947\u0902\u091c, \u0915\u0902\u092a\u0928\u0940 \u0915\u093e \u0928\u093e\u092e, ISIN, BSE \u0915\u094b\u0921 \u092f\u093e \u0938\u0947\u0915\u094d\u091f\u0930 \u092d\u0930\u0924\u093e \u0939\u0948\u0964 \u091c\u094b \u092a\u0939\u0932\u0947 \u0938\u0947 \u092d\u0930\u093e \u0939\u0948 \u0935\u0939 \u091c\u0948\u0938\u093e \u0939\u0948 \u0935\u0948\u0938\u093e \u0939\u0940 \u0930\u0939\u0924\u093e \u0939\u0948, \u0914\u0930 \u091c\u094b \u0938\u0942\u091a\u0940 \u092e\u0947\u0902 \u0928\u0939\u0940\u0902 \u0939\u0948 \u0935\u0939 \u0916\u093e\u0932\u0940 \u0939\u0940 \u0930\u0939\u0924\u093e \u0939\u0948\u0964') + '</div><button class="btn block mt" id="reindexBtn" type="button">' + bi('Re-index now', '\u0905\u092d\u0940 \u0926\u094b\u092c\u093e\u0930\u093e \u091c\u094b\u0921\u093c\u0947\u0902') + '</button><div class="hint" id="reindexInfo" aria-live="polite"></div></div>';
    x += `<div class="card soft"><b>Automatic local safety snapshot</b><div class="hint">One rolling snapshot of portfolio data and settings in this browser only. It does not include documents or API keys, is not uploaded, and is lost if browser/site data is cleared. Runs when the app opens or saves data. Dropbox backups remain manual and encrypted.</div><label class="row check-row"><input type="checkbox" id="autoBk"${(prefs.enabled ? ' checked' : '')}> <span>Enable local snapshot</span></label><label class="field">Frequency<select id="autoBkFreq" class="input"><option value="daily"${(prefs.frequency === 'daily' ? ' selected' : '')}>Daily</option><option value="weekly"${(prefs.frequency === 'weekly' ? ' selected' : '')}>Weekly</option></select></label><div class="hint" id="autoBkStatus">Last snapshot: ${esc(autoWhen)}</div><button class="btn ghost block mt" id="restoreAuto" type="button"${(autoRaw ? '' : ' disabled')}>Restore local snapshot</button></div>`;
    x += '<div class="card soft"><b>Restore</b><div class="hint">Works with backups from this app and the older Family Portfolio app (they are upgraded automatically). Choose which sections to replace; unchecked sections stay as they are.</div><label class="row check-row"><input type="checkbox" id="rsPortfolio" checked> <span>People, profiles, folders and holdings</span></label><label class="row check-row"><input type="checkbox" id="rsSettings" checked> <span>App settings</span></label><label class="row check-row"><input type="checkbox" id="rsDocs" checked> <span>Documents (when included in the backup)</span></label><label class="row check-row"><input type="checkbox" id="rsKeys" checked> <span>API-key vault (when included in the encrypted backup)</span></label><label class="row check-row"><input type="checkbox" id="rsSafety" checked> <span>Download an encrypted safety copy before restoring</span></label><button class="btn ghost block mt" id="restoreBtn">Restore from backup file</button><input type="file" id="restoreIn" accept=".json,.txt,.dpbk,application/json,application/octet-stream,text/*" hidden><button class="btn ghost block mt" id="pasteBtn">Paste backup text</button><textarea id="pasteIn" rows="5" placeholder="Paste the copied backup text here" style="display:none;width:100%;margin-top:8px"></textarea><button class="btn block mt" id="pasteGo" style="display:none">Restore pasted backup</button></div>';
    x += '<p class="hint">⚠️ The plain JSON backup contains profile details (PAN, Aadhaar, bank accounts) in readable form; prefer the encrypted backup. Restore accepts both (.dpbk and .json).</p>';
    x += `<div class="card soft"><b>⚠️ Danger zone</b><div class="hint">Take an encrypted backup first. This removes every person, folder, holding, profile, document and saved API key from this ${(WEB ? 'browser' : 'phone')}.</div><button class="btn danger block mt" id="wipe" type="button">Delete all data on this device</button></div>`;
    body.innerHTML = x;
    $('#wipe', body).onclick = wipeAllData;
    const rib = $('#reindexBtn', body);
    if (rib) rib.onclick = () => { reindexNow(body); };
    if (window.Vault) Vault.listDocs().then(l => { const sz = l.reduce((a, d) => { return a + (d.size || 0); }, 0); $('#bkDocInfo', body).textContent = `(${l.length} file${(l.length === 1 ? '' : 's')}, ${fmtSize(sz)}${(sz > 20 * 1048576 ? ', large' : '')})`; if (!l.length) $('#bkDocs', body).disabled = true; }).catch(() => { $('#bkDocInfo', body).textContent = '(unavailable)'; });
    function backupSelection() {
      const sections = [];
      const state = { version: C.STATE_VERSION };
      if ($('#bkPortfolio', body).checked) {
        sections.push('portfolio');
        Object.keys(S).forEach(k => { if (k !== 'settings') state[k] = S[k]; });
      }
      if ($('#bkSettings', body).checked) { sections.push('settings'); state.settings = S.settings; }
      if (!sections.length) { toast('Select portfolio data or settings to back up'); return null; }
      return { sections: sections, state: state };
    }
    function buildBackup() {
      const name = `marketpulse-pro-${C.isoDate(new Date())}.json`;
      const selection = backupSelection();
      if (!selection) return Promise.reject(new Error('Choose at least one backup section'));
      const withDocs = $('#bkDocs', body).checked && window.Vault;
      return buildBackupObj(withDocs, false, selection).then(obj => { return { name: name, text: JSON.stringify(obj, null, withDocs ? 0 : 2) }; });
    }
    $('#exportBtn', body).onclick = () => {
      buildBackup().then(b => { saveFile(b.name, 'application/json', b.text); markBackup(); }).catch(e => { toast(`Backup failed: ${e.message}`); });
    };
    $('#shareBtn', body).onclick = () => {
      buildBackup().then(b => { markBackup();
        let f = null;
        try { f = new File([b.text], b.name.replace(/\.json$/, '.txt'), { type: 'text/plain' }); } catch (e) { }
        if (f && navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f], title: APP_NAME + ' backup' });
        if (navigator.share) return navigator.share({ title: APP_NAME + ' backup', text: b.text });
        saveFile(b.name, 'application/json', b.text);
      }).catch(e => { if (e && e.name !== 'AbortError') toast(`Share failed: ${e.message}. Try Copy.`); });
    };
    $('#copyBtn', body).onclick = () => {
      buildBackup().then(b => {
        if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(b.text).then(() => { toast('Backup copied. Paste it in WhatsApp/Notes/Drive to keep it.'); });
        const ta = document.createElement('textarea'); ta.value = b.text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast('Backup copied');
      }).catch(e => { toast(`Copy failed: ${e.message}`); });
    };
    $('#pasteBtn', body).onclick = () => { $('#pasteIn', body).style.display = ''; $('#pasteGo', body).style.display = ''; $('#pasteIn', body).focus(); };
    $('#pasteGo', body).onclick = () => { const t = $('#pasteIn', body).value.trim(); if (!t) return toast('Paste the backup text first'); restoreText(t); };
    function updateAutoBackupPrefs() {
      S.settings.autoBackup = { enabled: $('#autoBk', body).checked, frequency: $('#autoBkFreq', body).value };
      autoBackupFailed = false; save();
      let saved = null; try { saved = JSON.parse(localStorage.getItem(AUTO_BACKUP_KEY) || 'null'); } catch (e) { }
      $('#autoBkStatus', body).textContent = `Last snapshot: ${(autoBackupAt() || (saved && isFinite(saved.createdAt)) ? new Date(autoBackupAt() || saved.createdAt).toLocaleString('en-IN') : 'No snapshot yet')}`;
    }
    $('#autoBk', body).onchange = updateAutoBackupPrefs;
    $('#autoBkFreq', body).onchange = updateAutoBackupPrefs;
    $('#restoreAuto', body).onclick = () => {
      try {
        bkList().then(l => {
          const snapshot = l[0] ? JSON.stringify(l[0]) : localStorage.getItem(AUTO_BACKUP_KEY);
          if (!snapshot) return toast('No local snapshot is available');
          restoreText(snapshot);
        });
      } catch (e) { toast(`Could not read local snapshot: ${e.message}`); }
    };
    $('#exportCsv', body).onclick = () => {
      const t = C.summarize(S, ctx(), {});
      const lines = [['Person', 'Folder', 'Source', 'Type', 'Name', 'Symbol/Code', 'ISIN', 'BSE code', 'Exchange', 'Position', 'Qty/Units', 'Avg price', 'Purchase date', 'Invested', 'Current value', 'Unrealised P&L (statement)', 'Realised P&L', 'P&L', 'P&L %'].join(',')];
      t.rows.forEach(r => {
        const h = r.h;
        const pp = personOf(h.memberId);
        lines.push([pp ? pp.name : '', r.member, h.source || '', C.CLASS_LABEL[r.cls] || r.cls, r.name, h.symbol || h.schemeCode || '', h.isin || '', h.bseCode || '', h.exchange || '', h.position || '', h.qty || h.units || '', h.avgPrice || '', h.buyDate || '', r.type === 'stock' ? r.m.exposure.toFixed(2) : r.invested.toFixed(2), (r.type === 'stock' ? r.m.marketValue : r.value).toFixed(2), h.statementUnrealisedPnl === undefined ? '' : h.statementUnrealisedPnl, h.realizedPnl === undefined ? '' : h.realizedPnl, r.pnl.toFixed(2), r.pnlPct.toFixed(2)].map(v => { v = String(v); return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; }).join(','));
      });
      saveFile(`marketpulse-pro-${C.isoDate(new Date())}.csv`, 'text/csv', lines.join('\n'));
    };
    $('#restoreBtn', body).onclick = () => { $('#restoreIn', body).click(); };
    const encBuild = cb => {
      if (!window.Secure) return toast('Encryption is not available in this browser');
      const selection = backupSelection(); if (!selection) return;
      askBackupPass((pass, done) => {
        buildBackupObj($('#bkDocs', body).checked, $('#bkKeys', body).checked, selection).then(obj => { return encryptBackup(obj, pass); }).then(env => { done(); cb(JSON.stringify(env), `marketpulse-pro-${C.isoDate(new Date())}.dpbk`); }, e => { done(e.message); });
      });
    };
    $('#encExport', body).onclick = () => { encBuild((text, name) => { saveFile(name, 'application/octet-stream', text); markBackup(); toast('Encrypted backup saved'); }); };
    $('#encShare', body).onclick = () => {
      encBuild((text, name) => { markBackup();
        let f = null; try { f = new File([text], name, { type: 'application/octet-stream' }); } catch (e) { }
        if (f && navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f], title: APP_NAME + ' encrypted backup' }).catch(() => { });
        saveFile(name, 'application/octet-stream', text);
      });
    };
    if ($('#dbxOn', body)) $('#dbxOn', body).onclick = () => { dropboxSetup(() => { closeTop(); openBackup(); }); };
    if ($('#dbxOff', body)) $('#dbxOff', body).onclick = () => {
      confirmBox('Disconnect Dropbox on this device? Files already in your Dropbox stay there.', () => {
        const fin = () => { localStorage.removeItem('fp_dbx_on'); toast('Dropbox disconnected'); closeTop(); openBackup(); };
        if (!window.Secure || !Secure.vault.isUnlocked()) return unlockKeys(() => { const d = Secure.vault.get(); d.dropbox = {}; Secure.vault.put(d).then(fin); });
        const d = Secure.vault.get();
        const cfg = d.dropbox || {};
        d.dropbox = {};
        if (cfg.mode === 'oauth' && cfg.access) LiveData.Dropbox.revoke(cfg.access);
        Secure.vault.put(d).then(fin);
      });
    };
    if ($('#dbxUp', body)) $('#dbxUp', body).onclick = () => {
      withDropbox(token => {
        const selection = backupSelection(); if (!selection) return;
        askBackupPass((pass, done) => {
          buildBackupObj($('#bkDocs', body).checked, $('#bkKeys', body).checked, selection).then(obj => { return encryptBackup(obj, pass); }).then(env => {
            const name = `/marketpulse-pro-${C.isoDate(new Date())}.dpbk`;
            return LiveData.Dropbox.upload(token, name, JSON.stringify(env)).then(r => { done(); toast(`Uploaded to Dropbox: ${(r.name || name)}`); const d = Secure.vault.get(); d.dropbox.lastBackup = Date.now(); Secure.vault.put(d); });
          }).catch(e => { done(e.message); });
        });
      });
    };
    if ($('#dbxDown', body)) $('#dbxDown', body).onclick = () => {
      withDropbox(token => {
        LiveData.Dropbox.list(token).then(files => {
          if (!files.length) return toast('No backups in your Dropbox app folder yet');
          picker('Restore which backup?', files.slice(0, 15).map(f => { return { label: f.name, sub: String(f.server_modified || '').replace('T', ' ').replace('Z', ' UTC') + ' · ' + fmtSize(f.size || 0), value: f.path_lower || (`/${f.name}`) }; }), path => {
            LiveData.Dropbox.download(token, path).then(restoreText, e => { toast(`Dropbox: ${e.message}`); });
          });
        }, e => { toast(`Dropbox: ${e.message}`); });
      });
    };
    $('#restoreIn', body).onchange = e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      readAsText(f).then(restoreText).catch(e2 => { toast(`Could not read backup: ${e2.message}`); });
    };
    function restoreText(t) {
      try {
        const a = t.indexOf('{');
        const z = t.lastIndexOf('}');
        if (a > 0 || z < t.length - 1) t = t.slice(a, z + 1);
        const obj = JSON.parse(t);
        if (window.Secure && Secure.crypto.isEnvelope(obj)) return decryptBackupFlow(obj, restoreText);
        const err = C.validateBackup(obj);
        if (err) return toast(`Invalid backup: ${err}`);
        const st = JSON.parse(JSON.stringify(obj.state || obj));
        const docs = Array.isArray(obj.docs) ? obj.docs : null;
        const hasSections = Array.isArray(obj.sections);
        const hasPortfolio = !hasSections || obj.sections.indexOf('portfolio') >= 0;
        const hasSettings = !hasSections || obj.sections.indexOf('settings') >= 0;
        const doPortfolio = $('#rsPortfolio', body).checked && hasPortfolio;
        const doSettings = $('#rsSettings', body).checked && hasSettings;
        const doDocs = $('#rsDocs', body).checked && docs !== null;
        const doKeys = $('#rsKeys', body).checked && !!obj.secure && !!window.Secure;
        const parts = [];
        if (doPortfolio) parts.push('people, folders and holdings');
        if (doSettings) parts.push('settings');
        if (doDocs) parts.push(docs.length + ' documents');
        if (doKeys) parts.push('API-key vault');
        if (!parts.length) return toast('This backup has none of the selected sections');
        const old = (st.version || 1) < C.STATE_VERSION;
        const folders = Array.isArray(st.members) ? st.members.length : 0;
        const holdings = Array.isArray(st.holdings) ? st.holdings.length : 0;
        confirmBox(`Restore ${parts.join(', ')} from this backup? Unchecked sections will stay unchanged.${(doPortfolio ? ` (${folders} folders, ${holdings} holdings${(old ? ', older format: will be upgraded' : '')})` : '')}`, () => {
          function applyRestore() {
            if (doPortfolio || doSettings) {
              const imported = C.migrate(st);
              const next = JSON.parse(JSON.stringify(S));
              if (doPortfolio) Object.keys(imported).forEach(k => { if (k !== 'settings') next[k] = imported[k]; });
              if (doSettings) next.settings = imported.settings;
              S = C.migrate(next);
              mfReclassify(null, true);C.setCustomBrokers(S.customBrokers || []);C.setExtraHolidays(S.settings && S.settings.extraHolidays);
              memberFilter = '';personFilter = '';clsFilter = '';unlockedUntil = 0;save();applyTheme();applyLayout();
            }
            function importVault() {
              try { Secure.vault.importRecord(obj.secure); toast('API-key vault restored'); render(true); }
              catch (e3) { toast(`Could not restore API-key vault: ${e3.message}`); }
            }
            if (doKeys) {
              if (!Secure.vault.exists()) importVault();
              else setTimeout(() => {
                confirmBox('This backup also has an API-key vault. Replace the keys on this device with it?', importVault);
              }, 600);
            }
            const p = doDocs && window.Vault ? Vault.importDocs(docs, true).then(n => { return n; }) : Promise.resolve(-1);
            p.then(n => { while (sheetStack.length) closeTop(); toast(`Backup restored${(n >= 0 ? ` · ${n} documents` : '')}`); render(); renderDrawerScope(); refreshAll({ force: true }); })
              .catch(e2 => { toast(`Restored data, but documents failed: ${e2.message}`); render(); });
          }
          if (!$('#rsSafety', body).checked) return applyRestore();
          if (!window.Secure) return toast('Encrypted safety copies are unavailable; uncheck the safety-copy option to continue');
          askBackupPass((pass, done) => {
            buildBackupObj(true, true, { sections: ['portfolio', 'settings'], state: S }).then(backup => {
              return encryptBackup(backup, pass);
            }).then(envelope => {
              const name = `marketpulse-pro-before-restore-${C.isoDate(new Date())}.dpbk`;
              saveFile(name, 'application/octet-stream', JSON.stringify(envelope)); done(); applyRestore();
            }).catch(e3 => { done(`Could not create the safety copy: ${e3.message}`); });
          });
        });
      } catch (e2) { toast(`Could not read backup: ${e2.message}`); }
    }
  }, '', { size: 'form' });
}
function openAbout() {
  openSheet('About', body => {
    setTimeout(() => { const hb = document.createElement('button'); hb.className = 'btn block mt'; hb.type = 'button'; hb.textContent = updateInfo ? `⬇ Update to ${updateInfo.version}` : '🔄 Check for updates'; hb.onclick = () => { closeTop(); if (updateInfo) openUpdateSheet(); else checkForUpdate(true); }; body.appendChild(hb); }, 0);
    // 2.19.7: What's new (this version) and earlier updates, read from version.json
    setTimeout(() => {
      const wn = document.createElement('div'); wn.className = 'about-new'; body.insertBefore(wn, body.children[1] || null);
      wn.innerHTML = '<p class="hint">Loading what\u2019s new\u2026</p>';
      fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' }).then(r => { if (!r.ok) throw 0; return r.json(); }).then(v => {
        const list = [{ version: v.version, notes: v.notes || [] }].concat((v.history || []).filter(h => { return h.version !== v.version; }));
        const cur = list.filter(h => { return h.version === APP_VERSION; })[0] || list[0];
        const ul = n => { return `<ul class="about-notes">${(n || []).map(x => { return `<li>${esc(x)}</li>`; }).join('')}</ul>`; };
        let x = `<h3>What\u2019s new in ${esc(cur.version)}</h3>${ul(cur.notes)}`;
        const older = list.filter(h => { return h !== cur; }).slice(0, 6);
        if (older.length) x += `<details class="about-older"><summary>Earlier updates</summary>${older.map(h => { return `<h4>${esc(h.version)}</h4>${ul(h.notes)}`; }).join('')}</details>`;
        wn.innerHTML = x;
      }).catch(() => { wn.innerHTML = '<p class="hint">What\u2019s new could not be loaded (offline?).</p>'; });
    }, 0);
    body.innerHTML = `<div class="install-hero"><img src="icons/icon-192.png" alt=""><div><b>${esc(APP_NAME)} ${APP_VERSION}</b><div class="hint">${(WEB ? 'Web app (PWA)' : 'Android')}</div></div></div><p class="hint">Prices: NSE India / BSE India where reachable, otherwise Yahoo Finance (unofficial, ~15 min delayed). MF NAV: mfapi.in / AMFI. Events: NSE. News: Google News. For information only, not investment advice.</p><p class="hint">All data stays on this device. Nothing is uploaded to any server; network requests only fetch public prices, NAVs and news. API keys you add are encrypted here and sent only to the provider / relay you set for them; Dropbox backup and the account’s Google Drive sync (both optional) upload a file encrypted on this device to your own app folder.</p>`;
  }, '', { size: 'form' });
}

// =====================================================================
// 2.6.0: API keys & live data (encrypted key vault on this device)
// =====================================================================
function apiKeysSummary() {
  if (!window.Secure) return 'Not available in this browser';
  const upx = (window.Upstox && Upstox.saved()) ? 'Upstox prices on · ' : '';   // 6.19
  if (!Secure.vault.exists()) return upx ? (upx + 'no other keys') : 'Add ICICI Breeze / NSE / BSE / custom keys for live prices';
  if (!Secure.vault.isUnlocked()) return upx + '🔒 other keys locked · tap to manage';
  const ks = Secure.vault.get().keys;
  const on = ks.filter(LiveData.usable).length;
  return upx + ks.length + ' key' + (ks.length === 1 ? '' : 's') + ' · ' + on + ' in use';
}
function maskSecret(v) { v = String(v || ''); if (!v) return '—'; return v.length <= 6 ? '••••' : v.slice(0, 3) + '••••' + v.slice(-3); }
function personNames(scope) {
  if (!scope || scope === 'all') return 'Whole family (all persons)';
  const n = (S.persons || []).filter(p => { return scope.indexOf(p.id) >= 0; }).map(p => { return p.name; });
  return n.length ? n.join(', ') : 'No one selected';
}
// 6.19: the Upstox token card and its price-source choice. It is deliberately outside the key-vault gate: the token
// has its own passcode and works whether or not the old API-key vault is set up.
function upstoxCardHtml() {
  if (!window.Upstox) return '';
  let x = '';
  // 6.19: Upstox Analytics Token (read-only prices, encrypted behind his own passcode + face/fingerprint) and the one
  // place the price source is chosen
  const upSaved = Upstox.saved();
  const upLocked = Upstox.locked();
  const upBio = Upstox.bioOn();
  const upLast = Upstox.last();
  const pxSrc = (S.settings.priceSource || 'auto');
  x += `<div class="card"><h3>Upstox prices ${(upSaved ? `<span class="badge">${(upLocked ? 'locked' : 'on')}</span>` : '')}</h3>`;
  x += '<p class="hint">Your Upstox <b>Analytics Token</b>: free, read-only, generated once at account.upstox.com/developer/apps (Analytics tab) and valid for a year. Prices only: it cannot see holdings or place orders. The token is encrypted on this device with a passcode you set, and face / fingerprint can open it; it is never in a backup, a sync, an export, a log or a message, and it is not copied to your other devices.</p>';
  if (upSaved) {
    x += `<div class="key-meta">Token saved, encrypted${(upBio ? (Upstox.bioPrf() ? ' · face / fingerprint (key from the device)' : ' · face / fingerprint on') : ' · passcode only')}${(upLocked ? ' · locked until you open it' : '')}${(upLast.t ? ` · last run ${clockIST(upLast.t)}: ${upLast.ok} priced${(upLast.fail ? `, ${upLast.fail} without a price` : '')}` : '')}${(upLast.err ? `<br><span class="warn-t">${esc(Upstox.redact(upLast.err))}</span>` : '')}${(upLast.fail ? `<br><button class="btn sm ghost mt" id="upxMiss" type="button">🔎 Which ${upLast.fail} had no price, and why</button>` : '')}</div>`;
  } else {
    x += '<div class="key-meta">No token yet: prices come from the public Yahoo route, and every row says so.</div>';
  }
  x += '<div class="row gap wrap mt">';
  x += `<button class="btn sm grow" id="upxSet" type="button">${(upSaved ? 'Replace token' : 'Add Analytics Token')}</button>`;
  if (upSaved && upLocked) x += '<button class="btn sm grow" id="upxUnlock" type="button">🔓 Open it</button>';
  if (upSaved && !upLocked) x += '<button class="btn sm ghost grow" id="upxTest" type="button">⚡ Test</button>';
  if (upSaved && !upLocked) x += `<button class="btn sm ghost grow" id="upxFeed" type="button">${bi('📡 Live feed test', '📡 लाइव फ़ीड जाँच')}</button>`;
  x += '</div>';
  // 6.26: the live feed test, and what it does and does not prove
  if (upSaved && !upLocked) x += `<p class="hint">${bi("Live feed test opens one connection to Upstox's market data feed with your saved token, asks for one stock and waits for the first data. It only tells you whether the feed accepts your token; prices keep coming the way they do now.", 'लाइव फ़ीड जाँच आपके सहेजे टोकन से Upstox की मार्केट डेटा फ़ीड से एक कनेक्शन खोलती है, एक शेयर माँगती है और पहला डेटा आने का इंतज़ार करती है। यह सिर्फ़ बताती है कि फ़ीड आपका टोकन स्वीकार करती है या नहीं; भाव अब भी उसी तरह आते रहेंगे।')}</p>`;
  if (upSaved) {
    x += '<div class="row gap wrap mt">';
    if (Upstox.bioSupported()) x += `<button class="btn sm ghost grow" id="upxBio" type="button">${(upBio ? '👆 Face / fingerprint on ✓ (tap to turn off)' : '👆 Open with face / fingerprint')}</button>`;
    if (!upLocked) x += '<button class="btn sm ghost grow" id="upxPass" type="button">🔑 Change passcode</button>';
    x += '<button class="btn sm ghost grow" id="upxDel" type="button">🗑 Remove token</button></div>';
  }
  x += '<div class="pre-out" id="upxOut" hidden></div>';
  x += `<div class="field mt"><label for="pxSrc">Price source</label><select id="pxSrc"><option value="auto"${(pxSrc === 'auto' ? ' selected' : '')}>Auto · Upstox first, Yahoo for anything it misses</option><option value="upstox"${(pxSrc === 'upstox' ? ' selected' : '')}>Upstox only</option><option value="yahoo"${(pxSrc === 'yahoo' ? ' selected' : '')}>Yahoo only (public route)</option></select><div class="hint">Every price in the app says which source gave it and when it arrived. With "Upstox only", a stock without an Upstox price shows "no price today" instead of another source's number.</div></div></div>`;
  return x;
}
function wireUpstox(el) {
  if (!window.Upstox) return;
  // 6.19: Upstox token + price source
  if ($('#pxSrc', el)) $('#pxSrc', el).onchange = function () { S.settings.priceSource = this.value; save(); toast('Price source saved'); render(true); };
  if ($('#upxSet', el)) $('#upxSet', el).onclick = () => { Upstox.promptSetup(); };
  if ($('#upxUnlock', el)) $('#upxUnlock', el).onclick = () => { Upstox.promptUnlock(() => { render(true); }); };
  if ($('#upxPass', el)) $('#upxPass', el).onclick = () => { Upstox.promptChange(); };
  if ($('#upxBio', el)) $('#upxBio', el).onclick = () => {
    if (Upstox.bioOn()) { Upstox.bioOff(); toast('Face / fingerprint unlock off for the token'); render(true); return; }
    Upstox.bioEnrol().then(r => { toast(r.prf ? 'Face / fingerprint unlock on' : 'Fingerprint unlock on (passcode key on this device)'); render(true); }, e => { toast(Upstox.redact((e && e.message) || e)); });
  };
  if ($('#upxTest', el)) $('#upxTest', el).onclick = () => {
    const out = $('#upxOut', el); out.hidden = false; out.textContent = 'Testing…';
    Upstox.test().then(r => { out.textContent = '✅ ' + Upstox.redact(r.text); refreshAll({ force: true }); }, e => { out.textContent = '❌ ' + Upstox.redact((e && e.message) || e); });
  };
  if ($('#upxFeed', el)) $('#upxFeed', el).onclick = () => {
    const out = $('#upxOut', el); out.hidden = false; out.textContent = bi('Opening one connection to the Upstox feed…', 'Upstox फ़ीड से एक कनेक्शन खोल रहे हैं…');
    // 7.138: the test is deliberate, so what it provokes is not logged as an app fault (see ErrLog.mute)
    try { if (window.ErrLog && ErrLog.mute) ErrLog.mute(true); } catch (e0) { }
    const unmute = () => { try { if (window.ErrLog && ErrLog.mute) ErrLog.mute(false); } catch (e1) { } };
    Upstox.feedTest().then(r => { unmute(); out.textContent = (r.state === 'live' ? '✅ ' : '⚠️ ') + Upstox.redact(r.text); }, e => { unmute(); out.textContent = '❌ ' + Upstox.redact((e && e.message) || e); });
  };
  if ($('#upxMiss', el)) $('#upxMiss', el).onclick = () => { showUpstoxMisses(); };
  if ($('#upxDel', el)) $('#upxDel', el).onclick = () => {
    confirmBox('Remove the Upstox token from this device? Prices go back to the public Yahoo route.', () => { Upstox.clearToken(); toast('Upstox token removed'); render(true); });
  };
}
function renderApiKeys(el) {
  let x = '';
  if (!window.Secure || !window.LiveData || !(window.crypto && crypto.subtle)) {
    el.innerHTML = '<div class="card">This browser cannot encrypt data (needs https and a modern browser), so API keys cannot be stored here.</div>'; return;
  }
  x += upstoxCardHtml();
  x += '<div class="card soft hint">🔐 Keys are encrypted on this device with AES-256-GCM using a key derived from your vault passphrase (PBKDF2, 600 000 rounds). They are never uploaded anywhere: each key is sent only to the provider or relay URL you set for it. Every person and folder in the family uses the same keys for their prices.</div>';
  if (!Secure.vault.exists()) {
    x += '<div class="card"><h3>Set up the key vault</h3><p class="hint">Choose a passphrase (8+ characters) to encrypt your API keys. It is not stored anywhere: if you forget it, the keys have to be entered again (your portfolio is not affected).</p><button class="btn block" id="kvSetup" type="button">Create key vault</button></div>';
    el.innerHTML = x + liveHelpHtml();
    wireUpstox(el);
    $('#kvSetup', el).onclick = () => {
      passPrompt('Key-vault passphrase', 'Encrypts your API keys on this device.', { confirm: true, min: 8, okText: 'Create', note: 'Tip: a short sentence is easy to remember and strong.' }, (pass, done) => {
        Secure.vault.setup(pass).then(() => { done(); toast('Key vault created'); render(true); }, e => { done(e.message); });
      });
    };
    return;
  }
  if (!Secure.vault.isUnlocked()) {
    x += `<div class="card"><h3>🔒 API keys are locked</h3><p class="hint">Unlock to view, add or use keys. Live prices with your keys run only while the vault is unlocked (until the app is closed or you lock it).</p><button class="btn block" id="kvUnlock" type="button">Unlock${(Secure.vault.hasBio() ? ' (fingerprint or passphrase)' : '')}</button></div>`;
    el.innerHTML = x + liveHelpHtml();
    wireUpstox(el);
    $('#kvUnlock', el).onclick = () => { unlockKeys(() => { render(true); }); };
    return;
  }
  const d = Secure.vault.get();
  x += '<div class="card"><h3>Your keys</h3>';
  if (!d.keys.length) x += '<p class="muted small">No keys yet. Add ICICI Breeze, an NSE relay, BSE or any JSON quote API.</p>';
  d.keys.forEach((k, i) => {
    const p = LiveData.provider(k.provider);
    const st = LIVE.byKey[k.id];
    const dl = LiveData.daysLeft(k);
    const exp = k.expiry ? (LiveData.expired(k) ? `<span class="badge bad">expired ${esc(k.expiry)}</span>` : (dl <= 7 ? `<span class="badge warn">expires in ${dl} d</span>` : `<span class="badge">until ${esc(k.expiry)}</span>`)) : '';
    x += `<div class="key-card${(k.enabled === false ? ' off' : '')}"><div class="key-head"><span class="prov">${esc(p[1])}</span><div class="grow"><b>${esc(k.label || p[1])}</b></div><label class="switch"><input type="checkbox" data-ken="${esc(k.id)}"${(k.enabled !== false ? ' checked' : '')}><span></span></label></div>`;
    x += `<div class="key-meta">${(k.apiKey ? `Key ${esc(maskSecret(k.apiKey))} · ` : '')}${(k.apiSecret ? 'secret saved · ' : '')}${(k.session ? `session token saved${(k.provider === 'breeze' && k.sessionDay ? ` (active ${esc(k.sessionDay)})` : '')} · ` : '')}${(k.relayUrl ? esc(String(k.relayUrl).replace(/^https?:\/\//, '').slice(0, 48)) + ' · ' : '')}For: ${esc(personNames(k.scope))} ${exp}${(i === 0 && d.keys.length > 1 ? ' <span class="badge">tried first</span>' : '')}</div>`;
    if (st) x += `<div class="key-meta">Last run ${clockIST(st.t)}: ${st.ok} priced${(st.fail ? `, ${st.fail} failed` : '')}${(st.err ? `<br><span class="warn-t">${esc(st.err)}</span>` : '')}</div>`;
    if (k.notes) x += `<div class="key-meta">📝 ${esc(k.notes)}</div>`;
    x += `<div class="key-actions"><button class="btn sm ghost" data-kedit="${esc(k.id)}" type="button">✎ Edit</button><button class="btn sm ghost" data-ktest="${esc(k.id)}" type="button">⚡ Test</button>${(i > 0 ? `<button class="btn sm ghost" data-kup="${esc(k.id)}" type="button">↑ Try first</button>` : '')}<button class="btn sm ghost" data-kdel="${esc(k.id)}" type="button">🗑 Delete</button></div><div class="pre-out" id="kout_${esc(k.id)}" hidden></div></div>`;
  });
  x += '<button class="btn block" id="kAdd" type="button">+ Add API key</button></div>';
  x += `<div class="card"><h3>Live data</h3><div class="hint">${(LIVE.lastRun ? `Last run ${clockIST(LIVE.lastRun)}: ${LIVE.ok} stocks priced with your keys${(LIVE.fail ? `, ${LIVE.fail} left to the public routes (NSE / BSE / Yahoo)` : '')}` : 'Not run yet in this session.')}</div><button class="btn block mt" id="kRefresh" type="button">⟳ Refresh prices now</button></div>`;
  x += `<div class="card"><h3>Vault</h3><div class="row gap wrap"><button class="btn ghost grow" id="kvLock" type="button">🔒 Lock keys now</button><button class="btn ghost grow" id="kvPass" type="button">Change passphrase</button></div>${(Secure.bio.enrolled() ? `<button class="btn ghost block mt" id="kvBio" type="button">${(Secure.vault.hasBio() ? '👆 Fingerprint unlock linked ✓ (tap to unlink)' : '👆 Unlock keys with fingerprint too')}</button>` : '<p class="hint mt">Turn on fingerprint / Face ID in Settings › Security to unlock keys with it (where the browser supports it).</p>')}<button class="btn danger block mt" id="kvReset" type="button">Delete all saved keys</button></div>`;
  el.innerHTML = x + liveHelpHtml();
  $$('[data-ken]', el).forEach(c => { c.onchange = () => { saveKey(c.getAttribute('data-ken'), { enabled: c.checked }); }; });
  $$('[data-kedit]', el).forEach(b => { b.onclick = () => { openKeyForm(b.getAttribute('data-kedit')); }; });
  $$('[data-kdel]', el).forEach(b => { b.onclick = () => { confirmBox('Delete this key from the vault?', () => { const dd = Secure.vault.get(); dd.keys = dd.keys.filter(k => { return k.id !== b.getAttribute('data-kdel'); }); Secure.vault.put(dd).then(() => { toast('Key deleted'); render(true); }); }); }; });
  $$('[data-kup]', el).forEach(b => { b.onclick = () => {
    const dd = Secure.vault.get();
    const id = b.getAttribute('data-kup');
    const k = dd.keys.filter(x => { return x.id === id; })[0];
    dd.keys = [k].concat(dd.keys.filter(x => { return x.id !== id; }));Secure.vault.put(dd).then(() => { render(true); });
  }; });
  $$('[data-ktest]', el).forEach(b => {
    b.onclick = () => {
      const id = b.getAttribute('data-ktest');
      const k = Secure.vault.get().keys.filter(x => { return x.id === id; })[0];
      const out = $(`#kout_${id}`, el);
      out.hidden = false;out.textContent = 'Testing…';
      LiveData.test(k, { bseCode: it => { return it.bse ? Promise.resolve(it.bse) : bseCode({ symbol: it.symbol, isin: it.isin }); } }).then(r => {
        out.textContent = r.text;
        if (r.updates && Object.keys(r.updates).length) saveKey(id, r.updates, true);
      }, e => { out.textContent = `❌ ${e.message}`; });
    };
  });
  wireUpstox(el);
  $('#kAdd', el).onclick = () => { openKeyForm(null); };
  $('#kRefresh', el).onclick = () => { refreshAll({ force: true }).then(() => { render(true); }); };
  $('#kvLock', el).onclick = () => { Secure.vault.lock(); toast('API keys locked'); render(true); };
  $('#kvPass', el).onclick = () => { passPrompt('New key-vault passphrase', 'Re-encrypts the vault key. Your keys stay as they are.', { confirm: true, min: 8, okText: 'Change' }, (pass, done) => { Secure.vault.changePassphrase(pass).then(() => { done(); toast('Passphrase changed'); }, e => { done(e.message); }); }); };
  if ($('#kvBio', el)) $('#kvBio', el).onclick = () => { if (Secure.vault.hasBio()) { Secure.vault.unlinkBio(); toast('Fingerprint unlinked from API keys'); render(true); } else Secure.vault.linkBio().then(() => { toast('API keys: fingerprint unlock on'); render(true); }, e => { toast(e.message); }); };
  $('#kvReset', el).onclick = () => { confirmBox('Delete the key vault and every saved API key (and the Dropbox connection) from this device?', () => { Secure.vault.reset(); toast('Key vault deleted'); render(true); }); };
}
function liveHelpHtml() {
  return `<details class="card"><summary><b>How live data works · limits</b></summary><div class="hint mt"><p><b>ICICI Breeze</b>: create an app at api.icicidirect.com (app key + secret). Each trading day open the Breeze login link, copy the <i>API session</i> value from the address you land on and paste it in the key\'s “Session token”: it is valid for that day only. The checksum is computed on this phone, so the secret is never sent. Breeze uses ICICI\'s own stock codes (e.g. RELIANCE = RELIND): add pairs in “Symbol map” when a stock does not price.</p><p><b>NSE</b>: NSE has no public API keys and blocks browsers from other sites, so quotes go through your own relay (free Cloudflare Worker, script and steps in relay/README.md). NSE sometimes blocks cloud servers too; BSE / Yahoo then take over automatically.</p><p><b>BSE</b>: tried directly from the browser first; bseindia.com normally refuses other sites (CORS), so add the relay URL to the key for reliable BSE prices.</p><p><b>Relay security</b>: the relay accepts requests only from the sites in its <code>ALLOWED_ORIGINS</code> setting and only with your relay token. The current relay/worker.js allows <b>brassberrynine.github.io</b>, <b>brassberrythree-cpu.github.io</b> and <b>brassberryeight.github.io</b> by default. This app is running on <b>${esc(location.origin)}</b>: if your relay answers “origin not allowed”, add exactly that origin (no path) to <code>ALLOWED_ORIGINS</code> in Cloudflare (comma-separated) and press Deploy, or redeploy the new worker.js. Order: your keys first (in list order), then the public NSE / BSE / Yahoo routes as before.</p></div></details>`;
}
function saveKey(id, patch, quiet) {
  const d = Secure.vault.get();
  const k = d.keys.filter(x => { return x.id === id; })[0];
  if (!k) return Promise.resolve();
  Object.assign(k, patch, { updated: Date.now() });
  return Secure.vault.put(d).then(() => { if (!quiet) { toast('Saved'); render(true); } }, e => { toast(e.message); });
}
function openKeyForm(id) {
  const d = Secure.vault.get();
  const old = id ? d.keys.filter(x => { return x.id === id; })[0] : null;
  const k = Object.assign({ id: C.uid(), provider: 'breeze', label: '', apiKey: '', apiSecret: '', session: '', clientCode: '', relayUrl: '', relayToken: '', expiry: '', notes: '', codeMap: '', enabled: true, scope: 'all', created: Date.now() }, old || {});
  openSheet(old ? 'Edit API key' : 'Add API key', body => {
    function secretInp(fid, val, ph) { return `<div class="pass-wrap">${inp(fid, val, 'password', `autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(ph || '')}"`)}<button type="button" class="peek" data-peek="${fid}">Show</button></div>`; }
    function draw() {
      const p = LiveData.provider(k.provider);
      let x = fld('Provider', `<select id="k_prov">${LiveData.PROVIDERS.map(pp => { return `<option value="${pp[0]}"${(k.provider === pp[0] ? ' selected' : '')}>${esc(pp[1])}</option>`; }).join('')}</select>`) + '<p class="hint" style="margin-top:-6px">' + esc(p[2]) + '</p>';
      x += fld('Label', inp('k_label', k.label, 'text', 'placeholder="e.g. Amit · ICICI Breeze"'));
      x += `<div class="grid2">${fld(k.provider === 'breeze' ? 'App key (API key)' : 'API key', secretInp('k_key', k.apiKey))}${fld(k.provider === 'breeze' ? 'Secret key' : 'API secret', secretInp('k_secret', k.apiSecret, k.provider === 'breeze' ? 'stays on this device' : ''))}</div>`;
      x += fld(k.provider === 'breeze' ? 'Session token (today\'s API session)' : 'Session / bearer token', secretInp('k_session', k.session, k.provider === 'breeze' ? 'from the Breeze login redirect' : 'optional'));
      x += `<div class="grid2">${fld('Client / app code', inp('k_client', k.clientCode, 'text', 'autocapitalize="off" spellcheck="false" placeholder="optional"'))}${fld('Expiry date', inp('k_expiry', k.expiry, 'date'))}</div>`;
      x += fld(k.provider === 'custom' ? 'Quote URL template' : 'Relay URL', inp('k_relay', k.relayUrl, 'url', `autocapitalize="off" spellcheck="false" placeholder="${(k.provider === 'custom' ? 'https://api.example.com/quote?s={symbol}&ex={exchange}' : 'https://dugar-relay.<you>.workers.dev')}"`));
      if (k.provider !== 'custom' || k.relayToken) x += fld('Relay token (shared secret)', secretInp('k_rtoken', k.relayToken, 'same value as RELAY_TOKEN on the relay'));
      if (k.provider === 'breeze') x += fld('Symbol map (NSE symbol = ICICI code)', `<textarea id="k_map" rows="3" autocapitalize="characters" spellcheck="false" placeholder="RELIANCE=RELIND, INFY=INFTEC, HDFCBANK=HDFBAN">${esc(k.codeMap || '')}</textarea>`);
      x += fld('Notes', `<textarea id="k_notes" rows="2">${esc(k.notes || '')}</textarea>`);
      const all = !k.scope || k.scope === 'all';
      x += fld('Use for', `<div class="check-list"><label><input type="checkbox" id="k_all"${(all ? ' checked' : '')}> Whole family (all persons)</label>${(S.persons || []).map(pp => { return `<label class="k-person"${(all ? ' hidden' : '')}><input type="checkbox" data-kp="${esc(pp.id)}"${(!all && k.scope.indexOf(pp.id) >= 0 ? ' checked' : '')}> ${esc(pp.name)}</label>`; }).join('')}</div>`);
      x += `<div class="row between toggle-row"><div><b>Enabled</b><div class="hint">Use this key for live prices</div></div><label class="switch"><input type="checkbox" id="k_on"${(k.enabled !== false ? ' checked' : '')}><span></span></label></div>`;
      x += `<div class="row gap"><button class="btn ghost grow" id="k_test" type="button">⚡ Test</button><button class="btn grow" id="k_save" type="button">${(old ? 'Save' : 'Add key')}</button></div><div class="pre-out" id="k_out" hidden></div>`;
      x += `<p class="hint mt">Encrypted on this device. Sent only to ${(k.provider === 'custom' ? 'the URL above' : `the relay above (and from there to ${(k.provider === 'breeze' ? 'ICICI Breeze' : k.provider === 'nse' ? 'NSE India' : 'BSE India')})`)}.</p>`;
      body.innerHTML = x;
      $('#k_prov', body).onchange = function () { read(); k.provider = this.value; draw(); };
      $('#k_all', body).onchange = () => { $$('.k-person', body).forEach(l => { l.hidden = $('#k_all', body).checked; }); };
      $$('[data-peek]', body).forEach(b => { b.onclick = () => { const i = $(`#${b.getAttribute('data-peek')}`, body); i.type = i.type === 'password' ? 'text' : 'password'; b.textContent = i.type === 'password' ? 'Show' : 'Hide'; }; });
      $('#k_test', body).onclick = () => {
        read(); const out = $('#k_out', body); out.hidden = false; out.textContent = 'Testing…';
        LiveData.test(k, { bseCode: it => { return it.bse ? Promise.resolve(it.bse) : bseCode({ symbol: it.symbol, isin: it.isin }); } }).then(r => { out.textContent = r.text; Object.assign(k, r.updates || {}); }, e => { out.textContent = `❌ ${e.message}`; });
      };
      $('#k_save', body).onclick = () => {
        read();
        if (k.relayUrl && !/^https:\/\//i.test(k.relayUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)/i.test(k.relayUrl)) return toast('The relay / API URL must start with https://');
        if (k.provider === 'breeze' && !k.apiKey) return toast('Breeze needs the app key');
        if (k.scope !== 'all' && !k.scope.length) return toast('Choose at least one person, or Whole family');
        const dd = Secure.vault.get();
        let i = -1;
        dd.keys.forEach((x, n) => { if (x.id === k.id) i = n; });
        k.updated = Date.now();
        if (k.provider === 'breeze' && old && old.session !== k.session) { delete k.sessionB64; delete k.sessionDay; delete k.sessionFor; }
        if (i >= 0) dd.keys[i] = k; else dd.keys.push(k);
        Secure.vault.put(dd).then(() => { closeTop(); toast(old ? 'Key saved' : 'Key added'); render(true); }, e => { toast(e.message); });
      };
    }
    function read() {
      const g = fid => { const e = $(`#${fid}`, body); return e ? e.value.trim() : undefined; };
      k.label = g('k_label') || ''; k.apiKey = g('k_key') || ''; k.apiSecret = g('k_secret') || ''; k.session = g('k_session') || '';
      k.clientCode = g('k_client') || ''; k.expiry = g('k_expiry') || ''; k.relayUrl = (g('k_relay') || '').replace(/\/+$/, '');
      if ($('#k_rtoken', body)) k.relayToken = g('k_rtoken') || '';
      if ($('#k_map', body)) k.codeMap = g('k_map') || '';
      k.notes = g('k_notes') || ''; k.enabled = $('#k_on', body).checked;
      k.scope = $('#k_all', body).checked ? 'all' : $$('[data-kp]', body).filter(c => { return c.checked; }).map(c => { return c.getAttribute('data-kp'); });
    }
    draw();
  }, '', { size: 'form' });
}
var BK_KINDS = [['demat', 'Demat / broker'], ['mf', 'Mutual funds'], ['fd', 'Bank / FDs'], ['other', 'Other']];
function openBrokers() {
  openSheet('Brokers, banks & accounts', body => {
    function draw() {
      let x = '<p class="hint">Fix which broker or bank each account is with, and add new ones whenever you open an account somewhere new. Statements from these are recognised automatically.</p>';
      x += `<div class="section-title">Your accounts</div>${(S.persons || []).map(p => {
  const fs = personFolders(p.id); if (!fs.length) return '';
  return `<div class="card"><b>${esc(p.name)}</b>${fs.map(m => {
  return `<div class="grid2 mt"><div class="field"><label>${esc(m.name)}</label><input data-bm="${esc(m.id)}" value="${esc(m.broker || '')}" list="bkAll" placeholder="Broker / bank"></div><div class="field"><label>Type</label><select data-bk="${esc(m.id)}">${BK_KINDS.map(k => { return `<option value="${k[0]}"${((m.kind || 'demat') === k[0] ? ' selected' : '')}>${k[1]}</option>`; }).join('')}</select></div></div>`;
}).join('')}</div>`;
}).join('')}`;
      x += `<datalist id="bkAll">${C.brokerLabels().concat(window.FdParse.BANKS).map(b => { return `<option value="${esc(b)}">`; }).join('')}</datalist>`;
      x += `<div class="section-title">Brokers / banks you added</div><div class="card">${((S.customBrokers || []).length ? S.customBrokers.map((b, i) => { return `<div class="list-item"><div class="grow"><div class="li-title">${esc(b.name)}</div><div class="li-sub">${esc((BK_KINDS.filter(k => { return k[0] === b.kind; })[0] || BK_KINDS[0])[1])}</div></div><button class="icon-btn" data-bdel="${i}">🗑</button></div>`; }).join('') : '<div class="muted small">None yet.</div>')}<div class="grid2 mt"><div class="field"><label>New broker / bank</label><input id="bk_new" placeholder="e.g. Mehta Equities, Kotak Bank"></div><div class="field"><label>Type</label><select id="bk_kind">${BK_KINDS.map(k => { return `<option value="${k[0]}">${k[1]}</option>`; }).join('')}</select></div></div><button class="btn ghost block" id="bk_add">+ Add</button></div>`;
      x += `<p class="hint">Built in: ${esc(C.brokerLabels().filter(b => { return !(S.customBrokers || []).some(c => { return c.name === b; }); }).join(', '))}.</p>`;
      x += '<div class="sticky-save"><button class="btn block" id="bk_save">Save</button></div>';
      body.innerHTML = x;
      $$('[data-bdel]', body).forEach(b => { b.onclick = () => { S.customBrokers.splice(+b.getAttribute('data-bdel'), 1); save(); applyCustomBrokers(); draw(); }; });
      $('#bk_add', body).onclick = () => {
        const n = $('#bk_new', body).value.trim(); if (!n) return toast('Type the broker or bank name');
        S.customBrokers = S.customBrokers || [];
        if (C.brokerLabels().some(b => { return b.toLowerCase() === n.toLowerCase(); })) return toast(n + ' is already in the list');
        S.customBrokers.push({ name: n, kind: $('#bk_kind', body).value }); save(); applyCustomBrokers(); draw(); toast(n + ' added');
      };
      $('#bk_save', body).onclick = () => {
        $$('[data-bm]', body).forEach(i => {
          const m = member(i.getAttribute('data-bm'));if (!m) return;
          const nb = i.value.trim();
          const ob = m.broker || '';
          if (nb !== ob) {
            const p = person(m.personId);
            if (p && (m.name === p.name + ' · ' + ob || !ob)) m.name = p.name + ' · ' + (nb || kindLabel(m.kind));
            S.holdings.forEach(h => { if (h.memberId === m.id && h.source === ob && ob) h.source = nb; });
            m.broker = nb;
          }
        });
        $$('[data-bk]', body).forEach(s => { const m = member(s.getAttribute('data-bk')); if (m) m.kind = s.value; });
        save(); closeTop(); render(true); renderDrawerScope(); toast('Accounts updated');
      };
    }
    draw();
  }, '', { size: 'form' });
}
