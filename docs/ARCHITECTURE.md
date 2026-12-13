# Architecture

## Shape
- **Static PWA**: plain HTML, CSS and JavaScript (ES5-style classic scripts). **No build step, no npm, no framework, no server.** Hosted on GitHub Pages.
- **No MCP**: the app does not use the Model Context Protocol or any AI service; all logic runs in the browser.
- Data lives on the device (localStorage + IndexedDB, see DATA.md). Network only for prices / NAVs / news and optional Google sign-in / Drive sync.

## Folders
```
index.html            app shell; script order matters
manifest.webmanifest  PWA install (scope ./, start_url ./?source=pwa)
sw.js                 service worker: precaches SHELL, network-only for cross-origin data
version.json          current version + release notes (update check)
css/                  app.css + theme kits (themes2, kits-2-18, kits-3-15, kits-3-16, kits-4-02) + fonts/
js/                   pure / shared modules (core.js, mfcodes.js, fdparse.js, analytics.js, net.js, livedata.js, account.js, secure.js, gdrive.js, vault.js, …)
js/app.js             core of the UI: APP_VERSION, storage load/save, network glue, script loader
js/app/*.js           one file per screen / feature (shell, home, holdings, import, fds, settings, themes, signals, …)
lib/                  vendored libraries: pdf.js, SheetJS (xlsx), jsPDF + autotable, Tesseract OCR (lib/ocr)
data/                 mf-schemes.json (AMFI scheme list), mf-cats.json (categories), stock-codes.csv
img/, icons/          images and PWA icons
relay/                optional Cloudflare Worker (worker.js, wrangler.toml)
firebase.json, .firebaserc   7.10: Firebase Hosting (deployed by .github/workflows/firebase-hosting.yml)
.github/workflows/    7.10: firebase-hosting.yml, alerts.yml (phone-alerts checker, tools/alerts-check.js)
tests/                standalone Node tests (*.test.js), fixtures/
tools/                maintenance scripts
docs/                 these documents (not cached offline)
```

## Script order
`index.html` loads, in order: `js/config.js`, `holidays`, `mfcodes`, `foldtree`, `isinmap`, `bsemap`, **`core.js`**, `vault`, `secure`, `account`, `gdrive`, `fstore`, `pushalerts` (7.10), `sectors`, `analytics`, `net`, `mflist`, `livedata`, `charts`, `fdgroup`, `themeopts`, `herochart`, `datacheck`, `appname`, **`js/app.js`**, then `js/app/lazy.js`, `prices`, `shell`, `common`, `sheets`, `holdings`, `home`, `folders`, `lock`, `reminders`, `nav`, `account`, `mfcodes`, `boot`.

The `js/app/*.js` files are classic scripts sharing top-level globals (the former single IIFE body was split in 3.13).

## Lazy loading
`js/app/lazy.js` defines `LAZY` groups (`xlsx`, `pdfjs`, `market`, `news`, `reports`, `mfstars`, `signals`, `detail`, `fds`, `fdscan`, `forms`, `debt`, `stocks`, `import`, `themes`, `settings`, `organise`, `family`, `profiles`, `analysis`, `fundamentals`, `acctui`, `downloads`, …). `need(group)` loads a group's deps and files once. Start-up code reaches lazy screens only through `need()` or the stub functions at the bottom of `lazy.js` (a stub loads the group, then calls the real function that replaced it).

## Modules (Node-testable)
`core.js` (state migration, holdings maths, FD maths, parsing of imports, formatting), `mfcodes.js` (fund code / name matching), `fdparse.js` + `fdocr.js` (FD receipts), `fdgroup.js`, `analytics.js`, `signals.js`, `mfrating.js`, `stockanalysis.js`, `pdfdocs.js` (PDF report model), `account.js` (key ring, sync envelope). They export with `module.exports` in Node and a `window.*` global in the browser.

## Service worker (`sw.js`)
- `VERSION` (`b2-web-v4.02`) names the cache; activate deletes older `b2-web-*` caches and this site's old `fp-web-v2.9.0` / `fp-web-v2.8.2` / `fp-web-v2.13.17`.
- `SHELL` lists every local file the app needs offline (HTML, CSS, JS, lib, data, fonts, images). Add new local assets there.
- Same-origin GETs: cache first, then network. Cross-origin requests (prices, NAVs, news, Google, Drive, Gmail) are **never** intercepted or cached.

## Versioning
`APP_VERSION` (`js/app.js`), `VERSION` in `sw.js` and `version.json.version` must match (`tests/themecolors.test.js` checks it).
