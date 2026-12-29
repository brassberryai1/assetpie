# Feature guide

## People, folders and accounts
Persons (individuals, HUF) hold folders (demat accounts, MF accounts, FD folders). Profiles keep PAN, bank, demat details (masked on screen and in PDFs). Every holding belongs to a folder; Home and lists filter by person or folder.

## Stocks
- Live NSE / BSE prices (Yahoo, NSE, BSE, optional ICICI Breeze through the relay), day change ₹ and %, per-share move. NSE-sourced cached prices show their snapshot age after 30 minutes during market hours.
- Holdings list, heatmap, sector view, fundamentals, news per stock.
- **Buy more** (updates average cost) and **Sell** (realised P&L = (sell price − average cost) × qty); selling everything moves the holding to *Sold holdings* with its trades.
- Demat SGB and bond rows are recognised (`Core.debtKind`) and kept in their own SGB / Bond screens.

## Mutual funds and MF stars
- Units, NAV from mfapi.in / AMFI, invested, gain, XIRR; folios; platform (broker / RTA).
- Scheme matching: bundled AMFI list (`data/mf-schemes.json`) by ISIN / name, Morningstar-style codes (`js/mfcodes.js`), mfapi search fallback. Plan (Direct / Regular) and option (Growth / IDCW) must match.
- **MF stars** (`js/mfrating.js`): a percentile score against category peers (`data/mf-cats.json`) mapped to 0.5–5 stars in half steps with a one-line reason; funds at 1.5 stars or less get better-rated peers suggested.

## Fixed deposits
- Principal, rate, start, tenure, compounding → maturity value and date (`Core.fdValue`); progress bar; maturity reminders.
- Receipt scan: PDF text or photo OCR (Tesseract, bundled in `lib/ocr`), parsed by `js/fdparse.js` / `js/fdocr.js`; holder name matched to a person (`FdGroup.matchPerson`); grouped Person › Bank.
- **Renewal pairs**: at maturity the app asks "Renewed or redeemed?". *Add renewed FD* creates a new FD linked with `renewedFrom` / `renewedTo`; the chain (oldest → newest) is shown on the FD and only the latest counts in net worth.
- Close / sell early: date + amount received; realised gain = amount − principal.

## SGBs and bonds
SGB interest (2.5 %), value from gold price, matured-until-redeemed rule; bonds with accrued coupon. Turn the screens on in Settings › SGBs & bonds.

## Home Portfolio breakdown sort (7.12)
Tap a class in Home › Portfolio breakdown to open its sheet; the **Sort** button in its header opens *Sort by*: Alphabetical, Return in the Home Return Window (% and ₹, relabelled to the window chosen), Today's change (% and ₹), Market value, Invested value, Overall gain/loss (₹ and %), Avg buy price, LTP, each with two directions, plus RESET / APPLY. Orders a class has no data for are hidden (FDs: no LTP, average price or day move). Holdings without a figure for the chosen order sort last. The sheet header says "Sorted: …"; each sheet keeps its own order (`S.settings.sortP`, `js/sort-7-12.js`).

## Home Portfolio breakdown table (7.13)
Each breakdown sheet lists its holdings as a small table under a heading row that stays in view while scrolling: *Stock | Price | Value* (funds *Fund | NAV | Value*; SGBs and bonds *Price* too). Price is the latest price per share or NAV per unit, with the return for the Home Return Window under it; Value is the holding amount with that window's ₹ gain or loss under it ("—" when there is no price or history). Fixed deposits and Other have no unit price, so they show *FD | Value* / *Holding | Value* with the window % under the amount. Hide amounts blurs the value, ₹ gain and %; the per-share price stays visible, as in the Holdings list. The heading column the active Sort reads is tinted (`js/sheetrows-7-13.js`).

## Signals
Daily candles (stored in IndexedDB `b2_bars`), candlestick patterns split Bullish / Bearish / Neutral, weekly bearish screener, moving averages (`js/signals.js`).

## Imports
- Files: CSV, Excel (`.xls`, `.xlsx`, also misnamed files — the bytes decide), PDF (pdf.js text), photos (OCR).
- Formats: broker holdings exports, P&L reports, DP holding statements (ISIN rows only), client holding reports, CDSL / NSDL / CAMS / KFintech CAS (folio lines), ICICI Breeze codes, plain lists (`INFY 10 1500`).
- **Broker holdings summaries (4.02)**: a section title (*Stocks / Equity*, *Mutual funds*, *Sovereign Gold Bond*, *Fixed deposits*) or a table header (*Units / NAV* = funds, *Principal / Maturity* = FDs, *Qty / Price* = shares) decides the class of the rows below it. Angel One's summary imports as 28 stocks (₹7,86,436), 6 demat MFs (₹1,90,881, names expanded `D-Gr` → *Direct Growth*, `PPFAS` → *Parag Parikh*) and 1 SGB (*GOI SGB 2031*, ₹13,184). FD rows become FD holdings.
- Preview: per-row type (Stock / MF / FD), symbol / scheme code, *Find codes* online check, Sync (replace this source) or Add only, then a review of added / updated / removed rows.
- Re-uploads of the same demat account (BO ID / trading code) go straight to their folder.

## Reports and downloads
Net worth, by class / person / platform, realised P&L, FD maturity schedule; PDF (jsPDF) and Excel (SheetJS) with masked identifiers; theme colours used for PDF headers.

## Look and feel
60+ colour themes (7 new in 4.02, see DESIGN.md), layouts, menu styles, fonts, background patterns, card styles, app name, carved title.

## Safety
App PIN and fingerprint / Face ID lock, encrypted backups, local snapshots, double-confirmed deletion, optional Google Drive sync (see SECURITY.md).
