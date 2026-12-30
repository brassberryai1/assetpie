/* MarketPulse Pro service worker.
 * App shell + libraries: cache-first (precached on install, versioned).
 * Everything cross-origin (prices, NAVs, news, relays, and since 2.9.0 accounts.google.com, *.googleapis.com):
 * not intercepted -> network only, never cached.
 * 2.10.0: jsPDF + AutoTable + the PDF font are precached so Downloads (PDF / ZIP) work offline.
 * 2.11.0: js/gsearch.js (global search) added; new bull app icons (same file names).
 * 2.12.3: rose-gold MarketPulse Pro opening screen, Stock Analysis module and brand refresh.
 * 2.12.4: side menu scrolling and labels no longer clip on small screens; desktop width preserved.
 * 2.12.5: Stock Analysis handles unavailable historical P/E without failing chart display.
 * 2.12.6: mutual fund names wrap up to three lines without overlapping row values.
 * 2.12.7: six selectable navigation presets, detailed family PDFs, optional charts and Excel exports.
 * 2.13.0: Settings > Theme (fonts, patterns, card styles, Harbor), laptop sidebar, 8 navigation styles; js/themeopts.js + 7 fonts.
 * 2.13.1: six more fonts (Roboto, IBM Plex Sans, Plus Jakarta Sans, Source Sans 3, Hindi-capable Mukta and Noto Sans Devanagari); MF PDF folio summary order.
 * 2.13.2: independent dark menu colour, glass-style reminders and pending DP ID tracking.
 * 2.13.3: animated startup splash with staged logo reveal, ripples, orbit and market-line entrance.
 * 2.13.4: family candlestick pattern menu scans latest daily candles and explains bullish, bearish and neutral matches.
 * 2.13.5: separate fundamental analysis menu for company, valuation, performance, metrics, historical P/E and shareholding fields.
 * 2.13.6: clicked menu tiles receive a short zoom animation across drawer, grid, bottom and popup navigation.
 * 2.13.7: Stock Analysis is merged into Fundamental & Stock Analysis as a submenu.
 * 2.13.8: 5-second startup splash and direct exit with no confirmation or reopen prompt.
 * 2.13.9: removed the exit-screen fallback; web/PWA exit leaves without an Open-again screen.
 * 2.13.10: restores confirmation on every exit and adds light, dark and custom menu colours.
 * 2.13.11: extends the animated startup to 7 seconds, then presents the fingerprint / PIN unlock prompt.
 * 2.13.12: adds menu icon styling choices (current, theme-coloured or distinct colours).
 * 2.13.13: puts Stock Analysis, candlestick scans and all fundamental sections under one analysis menu.
 * 2.13.14: fixes startup theme initialization and avoids candlestick rerendering with no saved stocks.
 * 2.13.15: calculates MF SIP installment units from historical NAV for the entered amount and date.
 * 2.13.16: reuses portfolio summaries during each render and avoids redundant post-refresh renders.
 * 2.13.17: auto-accrues scheduled MF SIP installments, shows renewal FD rates in the renewal chain, and adds a navigation menu-colour toggle.
 * 2.14.3: after an update, open windows are reloaded once; cache misses revalidate with the server.
 * 2.14.4: bull & bear cover opening screen; img/cover-bull-bear.webp precached (the .jpg fallback is cached on first use).
 * 2.14.5: day change guards (previous NAV from mfapi history, Last session label) and matured FDs kept until marked redeemed.
 * 2.14.6: Sovereign Gold Bonds and bonds as their own asset classes (screens, forms, detection from demat holdings).
 * 2.14.8: holdings import reads files by content (xlsx / xls / CSV / UTF-16 text), fuzzy headers; title lower on the cover.
 * 2.14.7: statement import captures purchase date, identifiers and P&L; realised P&L report; responsive full-screen cover.
 * 2.14.9: start screen: FACTOR 68 lettering as its own image (img/factor68.*), lettering-free portrait cover, landscape cover for wide screens (all .webp precached).
 * 2.15.0: ISIN & BSE codes filled from BSE search (Settings › ISIN & BSE codes, auto every 6 h).
 * 2.16.0: js/commodities.js (gold / silver ₹, NCDEX pepper) precached; NCDEX / IBJA pages stay network-only (cross-origin).
 * 2.17.0: js/mflist.js + data/mf-schemes.json (every AMFI scheme, ~8.9k) precached for instant offline fund search.
 * 7.17: js/sheetclick-7-17.js (a breakdown row opens the holding) and the holders breakdown under held by.
 * 7.16: an NSE bhavcopy quote is stamped with the close's own time, so the footer cannot call it "just now".
 * 7.15: css/layout-dial.css gives the dial ring a default on every theme (it showed as a black disc off the theme kits).
 * 7.14: js/nse-7-14.js (official NSE bhavcopy and live quotes) added to the shell; data/nse/*.json stays network-only.
 * 7.89: every mutual fund scheme code gets its NAV history, not the first 15, and a class figure computed on part of
 *       the class says so (js/app/portfolio/home.js).
 * 7.88: XIRR for the window on screen in the class sheet (js/app/portfolio/home.js), and its heading row no longer sticks
 *       (css/sheetrows-7-13.css).
 * 7.87: the screen stays where he put it on a phone - 16px fields on iOS (no focus zoom), touch-action (no double-tap
 *       zoom), dvh heights instead of 100vh, and phone sheets that end above the system bar (css/app.css).
 * 7.86: no passcode prompt on a normal open - the saved Upstox token opens by itself whether or not the app lock is
 *       set (the key on the device is enough), and with no lock the app says so once in one line (js/app/market/upstox.js).
 * 7.76: the Ask box gets a button in the top bar, right beside search, so it is one tap from every screen.
 * 7.75: a share's dividends in the Ask box, from Yahoo's own dividend events; the title sits on its own line.
 * 7.74: js/app/market/ask.js - the ask box (sector, volume, his movers, a share's price and return, dividends).
 * 7.73: js/app/market/close-7-73.js - from the 15:30 close no screen may call an intraday price today's price.
 * 7.72: js/app/market/snapshot.js + css/snap-7-72.css - the strip under the top bar that says which build,
 *       which book, which close and when prices were fetched on this device, and whether this device
 *       shares its copy with his other one (it does not unless he is signed in).
 * 2.19.3: js/herochart.js (Home hero: real Nifty 50 chart + gold ticker); Yahoo chart requests stay network-only (cross-origin).
 * 2.19.4: js/datacheck.js (Check accounts: duplicate holdings, stray single-word names, Delete name).
 * 2.19.5: js/foldtree.js (collapsible folder groups in Holdings); Home hero gold cube replaces the ticker strip.
 * 2.19.6 (brassberry2): own cache prefix b2-web- (fp-web- was shared with the main app); cached charts and source badges are in app.js.
 * 6.33: js/stocklist.js + data/stock-list.json (the full NSE / BSE equity list, 6054 companies) precached, so search
 * is instant offline; the list refreshes itself weekly and on a search miss from Upstox's instrument master.
 * 2.20.0: Signals page; js/barstore.js (daily candles in IndexedDB), js/mfrating.js + data/mf-cats.json (MF star rating).
 * 3.01 (brassberryeight.github.io): candlestick patterns + weekly bearish screener in Signals; also clears this site's old app cache fp-web-v2.8.2.
 * 3.02: refreshes this site's shell after removing the stale Downloads badge and clarifying update notes.
 * 3.03: optional selected-person portfolio value and day change in the market cube.
 * 3.04: advanced Downloads options: document selection, custom export name and export version label.
 * 3.05: selective backup/restore, encrypted pre-restore safety copies, weekly/daily local snapshots, and double-confirmed data deletion.
 * 3.13: js/app.js split into js/app.js + js/app/*.js; index.html loads only what Home needs, the rest loads on first use
 *       (js/app/core/lazy.js). Every split file and library stays precached here, so screens still open offline.
 * 4.01: css/kits-3-16.css (eight theme kits from the unpublished 3.16 work).
 * 3.15: css/kits-3-15.css (five new theme kits) + bundled Rajdhani and Jost fonts (no Google Fonts requests).
 * 4.02 (hellorajiv1008.github.io): css/kits-4-02.css (seven theme kits); also clears this site's old 2.9.0 cache fp-web-v2.9.0.
 * 6.17: no Roman-script Hindi (Hinglish) anywhere in the app: the one-line meaning under each scan is proper Hindi in
 *       Devanagari or English, picked in Settings > Behaviour > Language (js/scans.js, js/app/research/scans.js, js/app/system/settings.js, css/app.css).
 * 6.18: Settings > Theme picker previews for the six 6.10 themes (css/kits-6-10.css); before this their cards were an empty box.
 * 6.19: Upstox Analytics Token price source (js/app/market/upstox.js): read-only, keyed by ISIN, kept in the key vault as a side secret
 *       (never in a backup); each price shows its source and the time it arrived, or says there is no price today.
 * 7.08: sort menu on the Equity Stocks, Mutual funds and Fixed deposits panels (css/sort-7-08.css, js/sort-7-08.js).
 * 7.08c: the search row stops short of the round + button, so the sort button is never under it.
 * 7.08b: cache bump only. 7.08 went out before js/app/portfolio/holdings.js and js/app/portfolio/fds.js were in the commit, so nothing
 *       drew the sort button; those two files are in this build, so every phone re-downloads the shell and gets it.
 * 7.13: table rows (Stock | Price | Value heading) in the Home breakdown sheets (css/sheetrows-7-13.css, js/sheetrows-7-13.js).
 * 7.12: Sort button + "Sort by" bottom sheet in every Home breakdown sheet (css/sort-7-12.css, js/sort-7-12.js),
 *       replacing the 7.08 panel (sort-7-08.* removed from the shell).
 * 7.11: Firebase moved to project marketpulse-pro-acc36; phone alerts key set (js/config.js).
 * 7.10b: cache bump: the sort menu now lives only in the Home Portfolio breakdown sheet (js/app/portfolio/home.js,
 *        js/sort-7-08.js); the Stocks tab is back as it was.
 * 7.10: phone alerts: js/pushalerts.js, js/app/system/push.js and the vendored Firebase compat scripts (lib/firebase/, pinned 10.14.1)
 *       precached; push + notificationclick handlers below show FCM alerts and open the app at this worker's scope (works at
 *       the GitHub Pages sub-path and at the Firebase Hosting root alike).
 * 7.90: an index tile opens its own sheet - the family's holdings in the index and the companies it is made of - and the
 * Mutual Funds sheet reads three lines to a fund. Both live in files this shell already carries.
 * Bump VERSION whenever any shell file changes so clients pick up the new build.


 * 6.06: back arrow in the header of inner pages for the looks without a menu button
 * 6.04: dial shows its session label; a cached chart cut short before the close is refetched
 * 6.03: Dial layout shows NIFTY 50 with the session chart behind it, smaller dial, animated green / red ring
 * 6.02: layouts Dial, P&L card and Silver strip (css/layout-dial.css, dialHeroHtml in js/app/portfolio/home.js); each new theme picks its layout (THEME_LAYOUT in shell.js); light-theme banner title fix
 * 6.01: twelve new themes from the reference screens (css/kits-6-01.css), hero gauge (js/app/portfolio/home.js), no-blur fallback (js/app/core/shell.js)
 * 5.01: who is buying / selling (promoters, FIIs, DIIs), goals, notes, results calendar, tax estimate, backgrounds, voice search, quick card, 3 metallic covers (js/v5.js, js/app/core/v5.js)
 * 4.29: Lean stale fallback, dividend calendar, portfolio health, target / stop-loss alerts, monthly PDF, opening cover picker (js/health.js, js/app/core/plus.js, js/app/core/cover.js, img/cover-*).
 * 4.28: sleeker edge panel (slimmer strip, smaller icons, finer glass; css/kits-4-21.css only); no new files.
 * 4.27: Buy/Sell leans on signal tables + swipeable edge-panel pages (js/app/research/signals.js, js/app/core/nav.js, css/kits-4-21.css); no new files.
 * 4.26: Samsung Edge style side panel (styles appended to css/kits-4-21.css, js/app/core/nav.js); no new files.
 * 4.25: new candles, weekly candles, trend and volume signals, pattern alerts, candle chart, track record, table export (no new files).
 * 4.24: Compact / Detail view (styles appended to css/kits-4-21.css); no new files.
 * 4.23: simple menu gets sub menus (styles appended to css/kits-4-21.css); no new files.
 * 4.22: simple menu also shows Charts & patterns and P/E & ratios; no new files.
 * 4.21: simple menu mode, price alerts, evening summary, Editorial themes, per-person tax table (css/kits-4-21.css, js/app/system/alerts.js).
 * 4.20: Settings > Behaviour > Refresh speed (Normal 5 min / Fast 1 min / Fastest 30 s); relay setup guide; no new files.
 * 4.19: shorter start screen (about 3 s), "Old" label on commodity prices that failed to refresh, easier live ticker on phones; no new files.
 * 4.18: Soft Glass themes in the New themes picker (previews added to css/softglass.css), contrast fixes; no new files.
 * 4.17: Soft Glass 3D colour themes (css/softglass.css).
 * 4.16: ES6 modernisation inside functions (let/const, arrow callbacks, template literals); top-level shared globals unchanged.
 * 4.15: opt-in 3D style (css/ui3d.css, Settings > Theme > 3D style).
 * 4.14: safe cleanups (pinch-zoom, escaped app name in HTML, FACTOR 68 splash image removed).
 * 4.05: import fix (js/app/system/import.js).
 * 4.04: import fix only (js/app/system/import.js).
 * 4.03: Delete all data moved into Privacy, backup & restore (no new files). */
// 7.167: cache bump only. The app's files are unchanged from 7.166; what changed is tools/nse-data.mjs, which runs in
// GitHub Actions and is not part of the shell. The name still moves so every device picks the build up as one release.
var VERSION = 'b2-web-v7.205';
var STATIC = 'mp-static-1'; // images and libraries: kept across updates. Change this name when one of them changes.
var isStatic = u => /^(\.\/)?(lib|img|icons)\//.test(u);
var SHELL = ['css/all.css', 
  './', 'index.html', 'manifest.webmanifest',
  'js/app/system/alerts.js', 'js/health.js', 'js/app/core/plus.js', 'js/v5.js', 'js/app/core/v5.js', 'img/bg-thumb-1.webp', 'img/bg-thumb-2.webp', 'img/bg-thumb-3.webp', 'js/market.js', 'js/commodities.js', 'js/mflist.js', 'data/mf-schemes.json', 'data/mf-cats.json', 'js/barstore.js', 'js/mfrating.js', 'js/scans.js', 'js/app/research/scans.js', 'js/candlescan.js', 'js/app/research/candle.js', 'js/app/market/calls.js', 'js/app/core/splashstill.js',
  'js/first-paint.js', 'js/app/market/livefeed.js', 'js/boot-pre.js', 'js/boot-cover.js', 'js/config.js', 'js/holidays.js', 'js/mfcodes.js', 'js/isinmap.js', 'js/recordcheck.js', 'js/bsemap.js', 'js/stocklist.js', 'data/stock-list.json', 'js/core.js', 'js/vault.js', 'js/secure.js', 'js/account.js', 'js/gdrive.js', 'js/fstore.js', 'js/pushalerts.js', 'lib/firebase/firebase-app-compat-10.14.1.js', 'lib/firebase/firebase-messaging-compat-10.14.1.js', 'js/sectors.js', 'js/analytics.js', 'js/pdfdocs.js', 'js/net.js', 'js/livedata.js', 'js/charts.js', 'js/fdparse.js', 'js/fdocr.js', 'js/fdgroup.js', 'js/gsearch.js', 'js/stockanalysis.js', 'js/signals.js', 'js/themeopts.js', 'js/herochart.js', 'js/datacheck.js', 'js/foldtree.js', 'js/portfolios.js', 'js/appname.js', 'js/app/core/motion.js', 'js/app.js',
  // 3.13: start-up part of the app (index.html), then the parts js/app/core/lazy.js loads on first use
  'js/app/core/scrollbox-7-153.js', 'js/app/core/lazy.js', 'js/app/portfolio/symalias.js', 'js/app/market/prices.js', 'js/app/market/upstox.js', 'js/app/core/shell.js', 'js/app/core/common.js', 'js/app/core/sheets.js', 'js/app/portfolio/holdings.js', 'js/app/portfolio/portfolios-7-191.js', 'js/app/portfolio/figures-7-203.js', 'js/app/portfolio/home.js', 'js/app/portfolio/dial.js', 'js/app/portfolio/folders.js', 'js/app/portfolio/recordfix.js', 'js/app/system/lock.js', 'js/app/system/reminders.js', 'js/app/core/nav.js', 'js/app/system/account.js', 'js/app/system/famsync.js', 'js/app/market/snapshot.js', 'js/app/market/close-7-73.js', 'js/app/market/nseclose-7-162.js', 'js/app/market/ask.js', 'js/app/portfolio/mfcodes.js', 'js/sort-7-12.js', 'js/idxmerge-7-102.js', 'js/sheetrows-7-13.js', 'js/sheetclick-7-17.js', 'js/app/core/boot.js', 'js/nse-7-14.js',
  'js/app/research/reports.js', 'js/app/market/news.js', 'js/app/research/signals.js', 'js/app/portfolio/mfstars.js', 'js/app/portfolio/detail.js', 'js/app/portfolio/fds.js', 'js/app/portfolio/fdscan.js', 'js/app/portfolio/forms.js', 'js/app/portfolio/debt.js', 'js/app/portfolio/stocks.js', 'js/app/system/import.js', 'js/app/core/themes.js', 'js/app/system/settings.js', 'js/app/system/push.js', 'js/app/portfolio/organise.js', 'js/app/portfolio/family.js', 'js/app/portfolio/profiles.js', 'js/app/research/cfo-ratio-7-115.js', 'js/app/core/errlog-7-118.js', 'js/app/research/analysis.js', 'js/app/research/fundamentals.js', 'js/app/research/edgehub.js', 'js/app/system/acctui.js', 'js/app/portfolio/downloads.js',
  'css/fonts/poppins-latin-400.woff2', 'css/fonts/poppins-latin-600.woff2', 'css/fonts/poppins-latin-700.woff2',
  'css/fonts/montserrat-latin-500.woff2', 'css/fonts/montserrat-latin-700.woff2', 'css/fonts/montserrat-latin-800.woff2',
  'css/fonts/inter-latin-var.woff2', 'css/fonts/nunito-latin-var.woff2', 'css/fonts/dmsans-latin-var.woff2', 'css/fonts/outfit-latin-var.woff2',
  'css/fonts/manrope-latin-var.woff2', 'css/fonts/lora-latin-var.woff2', 'css/fonts/jetbrainsmono-latin-var.woff2',
  'css/fonts/roboto-latin-var.woff2', 'css/fonts/ibmplexsans-latin-var.woff2', 'css/fonts/plusjakartasans-latin-var.woff2', 'css/fonts/sourcesans3-latin-var.woff2',
  'css/fonts/mukta-latin-400.woff2', 'css/fonts/mukta-latin-600.woff2', 'css/fonts/mukta-latin-700.woff2',
  'css/fonts/mukta-devanagari-400.woff2', 'css/fonts/mukta-devanagari-600.woff2', 'css/fonts/mukta-devanagari-700.woff2',
  'css/fonts/notosansdevanagari-latin-var.woff2', 'css/fonts/notosansdevanagari-devanagari-var.woff2',
  'css/fonts/rajdhani-latin-500.woff2', 'css/fonts/rajdhani-latin-600.woff2', 'css/fonts/jost-latin-var.woff2',
  'lib/xlsx.full.min.js', 'lib/pdf.min.js', 'lib/pdf.worker.min.js',
  'lib/jspdf.umd.min.js', 'lib/jspdf.plugin.autotable.min.js', 'lib/pdf-fonts.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-192.png', 'icons/maskable-512.png',
  'icons/apple-touch-icon.png', 'icons/favicon-32.png', 'img/market-hero.svg'
];

// 7.104: a new build is only installed once the files in it actually are the new build. GitHub Pages publishes the
// files asynchronously, so a service worker could install a moment after sw.js went live and cache the PREVIOUS js/app.js
// under the NEW version name - and then serve that stale bundle for ever, because the cache is cache-first. That is
// exactly what he hit: "Installed 7.101 / New version 7.103 is ready", four times, with nothing happening.
// So the install now reads back the js/app.js it just cached and compares its APP_VERSION with the version being
// installed. If they disagree it drops the cache, waits for the CDN to catch up, and tries again; after four tries it
// fails the install on purpose, which leaves his working copy alone instead of pinning a mismatched bundle.
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const want = VERSION.replace(/^b2-web-v/, '');
    const bundleOk = async () => {
      const c = await caches.open(VERSION);
      const hit = await c.match('js/app.js');
      if (!hit) return false;
      const m = (await hit.text()).match(/APP_VERSION = '([0-9.]+)'/);
      if (!m) return false;
      // 7.109: the file must not be OLDER than the version being installed. It does not have to be equal - a newer
      // app.js is fine, and demanding an exact match turned any skew between sw.js and app.js on the CDN (which happens
      // for a minute after every publish) into an install that could never finish, and so an app that could not be
      // installed at all.
      const a = m[1].split('.').map(Number), b = want.split('.').map(Number);
      for (let i = 0; i < Math.max(a.length, b.length); i++) {
        const x = a[i] || 0, y = b[i] || 0;
        if (x > y) return true;
        if (x < y) return false;
      }
      return true;
    };
    for (let attempt = 1; attempt <= 4; attempt++) {
      await caches.delete(VERSION);
      const c = await caches.open(VERSION);
      await c.addAll(SHELL.filter(u => !isStatic(u)).map(u => { return new Request(u + (u.indexOf('?') < 0 ? '?' : '&') + 'v=' + VERSION, { cache: 'reload' }); }));
      await Promise.all(SHELL.filter(u => !isStatic(u)).map(u => { return c.match(u + (u.indexOf('?') < 0 ? '?' : '&') + 'v=' + VERSION).then(r => { return r ? c.put(u, r) : null; }); }));
      if (await bundleOk()) break;
      // 7.108: never fail the install. A failed install leaves him with no service worker at all, and a page with no
      // active worker cannot be installed as an app - which is exactly what he hit: the desktop icon stopped being
      // offered. If the server is still serving the previous files after four tries, keep the worker, drop the cache it
      // just filled, and let the fetch handler pull each file from the network on demand: no stale bundle pinned, and
      // still installable.
      if (attempt === 4) {
        await caches.delete(VERSION);
        await self.skipWaiting();
        return;
      }
      await new Promise(r => setTimeout(r, 5000));
    }
    const cs = await caches.open(STATIC);
    await Promise.all(SHELL.filter(isStatic).map(u => { return cs.match(u).then(hit => { return hit || cs.add(new Request(u, { cache: 'reload' })); }); }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => {
    return Promise.all(keys.filter(k => { return ((k.indexOf('b2-web-') === 0 || k.indexOf('mv-web-') === 0) && k !== VERSION) || k === 'fp-web-v2.13.17' || k === 'fp-web-v2.8.2' || k === 'fp-web-v2.9.0'; /* this app's last fp-web- build; never another app's caches */ }).map(k => { return caches.delete(k); }));
  }).then(() => { return self.clients.claim(); }).then(() => {
    // 2.14.3 reloaded every open window here so a new build showed at once. 7.24: that reload is what threw the page
    // back to the top whenever an update landed - he reported the page refreshing and jumping while he was reading it.
    // The window is never navigated from here now: it is told a new build is ready, the app shows its own "Update
    // available" line, and the reload happens only when he taps Update (or on the next open, which starts clean anyway).
    return self.clients.matchAll({ type: 'window' }).then(cs => {
      cs.forEach(c => { try { c.postMessage({ type: 'APP_UPDATE_READY', version: VERSION }); } catch (err) { } });
    });
  }));
});

function mediaFromCache(req, url) {
  const key = url.origin + url.pathname;
  return caches.open('mv-media-v1').then(c => c.match(key).then(hit => {
    if (hit) return hit;
    return fetch(key, { cache: 'no-cache' }).then(res => {
      if (!res || !res.ok || res.status !== 200) return res;
      return c.put(key, res.clone()).then(() => res, () => res);
    });
  })).then(res => {
    const range = req.headers.get('range');
    if (!range || !res || res.status !== 200) return res;
    return res.blob().then(b => {
      const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
      let start = m[1] ? parseInt(m[1], 10) : 0, end = m[2] ? parseInt(m[2], 10) : b.size - 1;
      if (!m[1] && m[2]) { start = Math.max(0, b.size - parseInt(m[2], 10)); end = b.size - 1; }
      end = Math.min(end, b.size - 1);
      if (start > end || start >= b.size) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + b.size } });
      return new Response(b.slice(start, end + 1), { status: 206, statusText: 'Partial Content', headers: {
        'Content-Type': res.headers.get('Content-Type') || 'video/mp4', 'Content-Range': 'bytes ' + start + '-' + end + '/' + b.size,
        'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' } });
    });
  });
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // APIs and relays: network only
  // (2.9.0: Google sign-in / Drive / Gmail hosts are cross-origin too, so they are never cached or intercepted)
  if (/version\.json$/.test(url.pathname)) return;   // update check: always network
  if (/\/data\/nse\//.test(url.pathname)) return;   // 7.14: NSE's daily and live data files are never served stale
  if (/^\/api\//.test(url.pathname)) return;       // same-origin proxy API: always network only
  // 6.71: the scanner engine (tesseract + its cores + the English data, 10.5 MB) lives in its own cache, so it is
  // fetched once per device instead of once per app update. SHELL is re-downloaded on every update; this is not.
  // 6.73: serve the engine from its own cache when the file is already there, otherwise a plain network fetch. Storing
  // is the warm's job (it puts the files itself), so this handler never writes, and if the cache itself errors the
  // request still goes to the network - a scan must never fail because of the cache.
  if (url.pathname.indexOf('/lib/ocr/') >= 0) {
    e.respondWith(caches.open('mv-ocr-v1').then(c => c.match(req)).then(hit => { return hit || fetch(req); }).catch(() => fetch(req)));
    return;
  }
  // 7.04: the moving cover (img/*.mp4) is fetched once, kept whole in its own cache, and range requests are cut
  // from that copy, so later opens play at once with no download. Any cache error falls back to the network.
  if (/\.(mp4|webm)$/.test(url.pathname)) {
    e.respondWith(mediaFromCache(req, url).catch(() => fetch(req)));
    return;
  }
  if (req.mode === 'navigate') {
    // app shell for navigations (works offline); falls back to network for unknown pages
    e.respondWith(caches.match('index.html', { cacheName: VERSION, ignoreSearch: true }).then(r => { return r || fetch(req); }));
    return;
  }
  e.respondWith(caches.match(req, { cacheName: VERSION, ignoreSearch: true }).then(h1 => h1 || caches.match(req, { cacheName: STATIC, ignoreSearch: true })).then(hit => {
    if (hit) return hit;
    const u2 = new URL(req.url); if (u2.origin === self.location.origin && !u2.search) u2.searchParams.set('v', VERSION);
    return fetch(u2.origin === self.location.origin ? new Request(u2.href, { cache: 'no-cache', credentials: req.credentials }) : req, { cache: 'no-cache' }).then(res => {
      if (res && res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(VERSION).then(c => { c.put(req, copy); }); }
      return res;
    });
  }));
});

// "Update now" button: let a freshly installed worker take over immediately
self.addEventListener('message', e => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });

// 7.10: phone alerts. tools/alerts-check.js sends FCM data messages { title, body, tag }; a notification payload is read too.
self.addEventListener('push', e => {
  let j = {};
  try { j = e.data ? e.data.json() : {}; } catch (err) { j = { data: { body: e.data ? e.data.text() : '' } }; }
  const d = j.data || {}, n = j.notification || {};
  const title = d.title || n.title || 'MarketPulse Pro';
  e.waitUntil(self.registration.showNotification(title, { body: d.body || n.body || '', tag: d.tag || n.tag || undefined, icon: 'icons/icon-192.png', badge: 'icons/favicon-32.png', data: { url: self.registration.scope } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = self.registration.scope;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs.filter(w => w.url.indexOf(url) === 0)[0];
    return c ? c.focus() : self.clients.openWindow(url);
  }));
});
