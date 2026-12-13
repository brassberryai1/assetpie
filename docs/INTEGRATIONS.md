# Integrations

## Brokers, depositories and RTAs (statement detection)
`Core.detectSource` recognises the source from the file name, then the statement letterhead, then the text:
Angel One, Zerodha (Kite / Console, Coin for MFs), Groww, Upstox, ICICI Direct, HDFC Securities, Kotak Securities, Mehta Equities, Motilal Oswal, Sharekhan, 5paisa, Dhan, Paytm Money, IIFL, Fyers, Alice Blue, Axis Direct, SBI Securities, Nuvama / Edelweiss, IFA Planet, CAMS, KFintech, CDSL CAS, NSDL CAS, MF Central — plus brokers / banks the user adds in Settings › Brokers & banks.

## Statement formats
| Format | Reader |
|---|---|
| Holdings / portfolio exports (CSV, XLS, XLSX) | `Core.readImportBytes` → best sheet, header row and column mapping (`autoMapping`), editable in the preview |
| Holding reports, P&L reports | `parseHoldingReport` |
| Client holding reports (Scrip / Buy Qty / Avg / CMP / Value) | `parseClientHoldingReport` |
| DP holding statements (ISIN rows) | `parseDematStatement` |
| CAS (CDSL / NSDL / CAMS / KFintech), folio lines | `parsePlainText` (folio tracking) |
| **Broker holdings summaries** with Stocks / MF / SGB / FD sections (Angel One and similar, 4.02) | `parsePlainText` + `summarySection` / `summaryFdRow` |
| FD receipts / deposit advices (PDF or photo) | `js/fdparse.js`, `js/fdocr.js` (Tesseract OCR) |
| ICICI Breeze stock codes | `breezeCodes` in `js/app/import.js` |
| Plain text / pasted lists | `parsePlainText` |

PDFs are read with pdf.js (`lib/pdf.min.js`, lines grouped by `Core.pdfItemsToLines`); password-protected CAS PDFs ask for the password (usually PAN in capitals). Scanned PDFs fall back to OCR.

## Google
Sign-in, Drive app-data sync, optional Gmail send (see SECURITY.md, SETUP.md).

## Dropbox (optional)
Encrypted backup files in the app's own Dropbox folder (PKCE, `fp_dbx_*`).

## Relay (optional)
Cloudflare Worker in `relay/` for NSE / BSE / Breeze / allow-listed proxying (see API.md). Public CORS relays are used when no relay is set; `js/net.js` rate-limits all of them.

## Firebase (7.05 sync, 7.10 hosting + phone alerts)
- Firestore (REST, `js/fstore.js`): the encrypted sync envelope, and since 7.10 the unencrypted alert list `users/{uid}/alerts/config` (see DATA.md).
- Firebase Cloud Messaging web push: `js/app/push.js` loads `lib/firebase/firebase-app-compat-10.14.1.js` + `firebase-messaging-compat-10.14.1.js` (vendored from gstatic, only when the switch is turned on) and registers the phone with `FIREBASE.vapidKey` against the app's own `sw.js`, which shows the alerts (`push` / `notificationclick`).
- Alert checker: `.github/workflows/alerts.yml` runs `tools/alerts-check.js` (Node 20, no packages): service-account JWT → OAuth token, collection-group query on `alerts`, Yahoo v8 chart for the day move, FCM HTTP v1 send, `lastSent` dedupe, UNREGISTERED tokens removed.
- Hosting: `firebase.json` + `.firebaserc`, deployed by `.github/workflows/firebase-hosting.yml` (FirebaseExtended/action-hosting-deploy@v0) to https://dugar-portfolio.web.app. GitHub Pages stays the other host; all paths are relative so both work.
- Owner steps (OAuth origins, `FIREBASE_SERVICE_ACCOUNT` secret, VAPID key, rules): SETUP.md.
