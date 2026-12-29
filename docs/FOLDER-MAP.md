# MarketPulse Pro — Folder & Menu Map (v7.200)

A single, easy-to-read map showing **where every screen lives in the app menu** and **where every file lives in the project**.

---

## 1. App Menu (6 Clear Groups — Simple & Full modes match)

| # | Menu Group | Screens inside | What you find here |
|---|---|---|---|
| 1 | **Home** | Dashboard (`dashboard`) | Net worth overview, allocation rings, quick snapshot |
| 2 | **My Portfolio** | All holdings (`holdings`), Stocks (`stocks`), Mutual funds (`mfs`), Fixed deposits (`fds`), Gold bonds (`sgbs`), Bonds (`bonds`) | Every investment you hold and its value/P&L |
| 3 | **Family & Records** | Family & profiles (`family`), Profiles (`profiles`), Documents (`docs`), Downloads (`downloads`) | Family members, PAN/bank/DP records, saved PDFs/receipts, Excel/PDF exports |
| 4 | **Market & News** | Live market (`market`), Market breadth (`breadth`), Live calls (`calls`), News (`news`) | Indices, commodities, market breadth, broker calls, news |
| 5 | **Research & Tools** | Reports (`reports`), Sector analysis (`analysis`), Fundamentals & ratios (`fundamentals`), Screener (`screener`), Scans (`scans`), Candle (`candle`), Signals & patterns (`signals`) | Portfolio reports, sector/tax views, PE/ROE/CFO analysis, technical scans & setups |
| 6 | **System & Data** | Settings (`settings`), Alerts & reminders (`reminders`), Add data / Import (`import`), Data check (`datacheck`), API keys & live data (`apikeys`) | Themes, backup/sync, lock, alerts, Excel/CAS/PDF import, audits, Upstox/API tokens |

*Tip:* Use **Find in menu** inside the sidebar/drawer or the **Navigate** sheet on mobile to jump straight to any screen (e.g., type `FD`, `tax`, `ratio`, `API`, `backup`, or `doc`).

---

## 2. Project Folders (`js/app/` — 64 files in 5 domain folders)

| Folder | Files | Purpose |
|---|---|---|
| `js/app/core/` (15) | `app.js`, `boot.js`, `common.js`, `cover.js`, `errlog-7-118.js`, `lazy.js`, `motion.js`, `nav.js`, `plus.js`, `scrollbox-7-153.js`, `sheets.js`, `shell.js`, `splashstill.js`, `themes.js`, `v5.js` | App startup, menu/navigation, layout, themes, sheets, lazy loader, error log |
| `js/app/portfolio/` (21) | `debt.js`, `detail.js`, `dial.js`, `downloads.js`, `family.js`, `fds.js`, `fdscan.js`, `folders.js`, `forms.js`, `holdcard-7-186.js`, `holdings.js`, `home.js`, `isin.js`, `mfcodes.js`, `mfstars.js`, `organise.js`, `portfolios-7-191.js`, `profiles.js`, `recordfix.js`, `stocks.js`, `symalias.js` | Home & holdings, Stocks/MFs/FDs/SGB/Bonds, family members, profiles, documents, exports, forms |
| `js/app/market/` (10) | `ask.js`, `calls.js`, `close-7-73.js`, `livefeed.js`, `movers.js`, `news.js`, `nseclose-7-162.js`, `prices.js`, `snapshot.js`, `upstox.js` | Price fetching, Upstox live feed, NSE close logic, movers, calls, news, quick ask |
| `js/app/research/` (9) | `analysis.js`, `candle.js`, `cfo-ratio-7-115.js`, `fundamentals.js`, `reports.js`, `scans.js`, `scrcache.js`, `screener.js`, `signals.js` | Reports, sector & CFO/Profit analysis, fundamentals, screener, scans, candle setups, signals |
| `js/app/system/` (9) | `account.js`, `acctui.js`, `alerts.js`, `famsync.js`, `import.js`, `lock.js`, `push.js`, `reminders.js`, `settings.js` | Settings, statement import, alerts & reminders, Google Drive sync, app lock, push notifications |

---

## 3. Other Top-Level Folders

- `js/` — Shared pure modules & data helpers (`core.js`, `net.js`, `analytics.js`, `commodities.js`, `market.js`, `gdrive.js`, `vault.js`, `config.js`, etc.) + `js/app.js` (core version/storage bootstrap).
- `css/` — Source stylesheets (`app.css`, themes, layout kits) bundled into `css/all.css` via `python3 tools/build-css.py`.
- `data/` — Bundled NSE snapshots (`data/nse/`), mutual fund schemes/categories, stock list, broker calls.
- `lib/` — Vendored offline libraries (jsPDF, SheetJS/xlsx, pdf.js, Tesseract OCR, Firebase compat).
- `img/`, `icons/` — App icons, cover artwork, background images/video.
- `tests/` — Standalone Node.js test suites (`tests/appsrc.js` loads `js/app.js` + all `js/app/**/*.js`).
- `tools/` — Build & maintenance scripts (`build-css.py`, `nse-data.mjs`, `candle-scan.mjs`, etc.).
- `docs/` — Architecture, PRD, security, API, testing, and this folder map.
- `relay/` — Optional Cloudflare Worker CORS relay.
- `server.js` — Local/AI Studio Express server with Brotli/Gzip compression and allow-listed `/api/proxy`.
