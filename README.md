# MarketPulse Pro (web app) v7.212

**MarketPulse Pro** · Portfolio tracker

Family portfolio tracker (stocks, MFs, FDs, PPF/EPF/NPS…). Static PWA: all data stays in the browser on the device; optional account (2.9.0) keeps an encrypted copy in the user's own Google Drive (no server).

## New in 7.212

7.212: A refresh reads a fund's previous NAV from the AMFI file this device already has instead of one mfapi request per scheme, and an Upstox feed token the feed route refuses is asked once instead of on every backoff cycle. Display and network only; no figure or data file is touched.

## New in 7.205

7.205: Fixes the Mutual Funds menu section header alignment and chevron arrow to match all other sections, adds a standalone Analytics menu section with 8 glossy 3D isometric icons backed by the real-data Edge Analytics Hub (`js/app/research/edgehub.js`: Sector Rotation RRG, 52W Drawdown, RS Rating 1–99, NR7 & Breakouts, Fundamental Score 0–100 checklist, Action Calendar, FII/DII/Deals/Filings/IPO Radar with **My Holdings Only** toggle), adds Top 12 global brokerages to Live calls → World, and adds a daily Python pipeline (`tools/build_edge_analytics.py` + `.github/workflows/edge-analytics.yml`).

## New in 7.204

7.204: Upgrades the Menu / Navigate sheet (including Market & News and Research & Tools) to a clean StockEdge-style 4-column open icon grid with glossy 3D isometric blue and amber SVG icons, adds matching full-color 3D icons in the sidebar and drawer grid mode, and adds `js/app/portfolio/figures-7-203.js` to the offline service-worker precache.

## New in 7.203

7.203: After the 3:30 close the app no longer puts the previous day's bhavcopy close on your holdings. Until the day's own bhavcopy is published (about 6:45 pm) it keeps the session's own prices with their times, asks once for the session's closing quote so every row ends on the same figure, counts a last tick at 15:29 as the session's close, and swaps in the official close the moment it arrives. Day P&L reads a dash instead of Rs 0 when today's move is not known. A holding with no average cost saved now says so where the 0 was, and its gain is no longer counted as profit in the P&L total. CYIENT DLM gets its small-cap bucket.

## New in 7.191

7.191: the accounts list, in the shape he sent on 28 Dec ("Asa bhi chaye"). Holdings gets a fourth view on a phone, Accounts: one card at the top with the total value, the day's change and the all-time gain, then a row for every member-and-broker account with its own value and change, each opening to its holdings in the same four-line card 7.187 put on the phone. The figures are the holdings' own value, gain and day change; the total is the sum of the accounts, not a second calculation. An account whose holdings have no price today says "no price today" instead of a 0.00% that reads as flat, and names the holdings it left out; an account of deposits or bonds only reads "at cost, no market price", because nothing there moves with the market. Phone widths only - desktop and the report sections are untouched. The hide-values eye now reaches the card's amounts too.

## Project documents
[PRD](docs/PRD.md) · [Design](docs/DESIGN.md) · [Architecture](docs/ARCHITECTURE.md) · [Data](docs/DATA.md) · [APIs](docs/API.md) · [Plan](docs/PLAN.md) · [Setup](docs/SETUP.md) · [Features](docs/FEATURES.md) · [Security](docs/SECURITY.md) · [Integrations](docs/INTEGRATIONS.md) · [Testing](docs/TESTING.md) · [Debugging](docs/DEBUGGING.md)

## New in 7.178

7.178: the new non-trading line stacks on a phone. In 7.177 its two halves sat side by side, and on a narrow screen the total on the right was the part pushed off the edge - the one number the line exists to show. The count and value are on the first row, the total including them on its own row under a rule, and both wrap.

## New in 7.177

7.177: holdings with no price from any source - not in the NSE file, no live quote, no statement price, no NAV - no longer sit inside the trading total at what they cost. The Value figure on the holdings screen now counts only holdings that carry a price. Under it a NON-TRADING line names them: how many, and the value they carry. The line under that is the total including them, the same figure as before, so net worth does not move by a rupee. Every one of those holdings stays in the list with a NON-TRADING badge, and a holding with an old or stale price stays in trading exactly as before. Nothing else changes.

## New in 7.167

7.167: the official close is no longer lost when NSE's archive answers with an empty file. The evening run now retries that answer, on both of NSE's file names, instead of spending its one try on it and falling back to the live feed - which is what happened to the 24 December close. Nothing else changes.

## New in 7.166

7.166: the app says the same version everywhere again, and the 7.165 motion finally reaches a phone that still had the 7.164 copy of the app. Your net worth counts up to its figure, the allocation rings draw themselves and the Screener rings sweep to their value - once each time a screen opens, never on a refresh, over in about half a second, and off if your phone asks for reduced motion. Nothing else changes.

## New in 7.164

Your book gets the room it needs before it is written. If the phone is full, the app first clears what it can fetch again - the copies of your book that old updates left behind, the last dashboard picture, then the price cache - and then writes your holdings. Your book, its automatic backup and the undo copies are never the thing that is cleared. If a save still cannot fit, a red bar on the screen says your latest change is not saved, instead of a message that disappears.

## New in 7.163

The price cache keeps itself inside a fixed size, so a full phone no longer stops it updating: the copies of your book that old updates left behind are cleared, the last dashboard picture is dropped first, and a storage failure is reported once instead of on every refresh. The free price relay is now asked at a rate it allows and a refusal pauses it, so the 429 refusals stop.

## New in 7.161

your top 30, top 10 gainers and top 10 losers now run inside the live strip; the separate share strip is removed. The live strip is light with dark text.

## New in 7.160

Settings > Price strips lets you show both strips, one or none. The my shares strip now shows your top 30 by value, today's top 10 gainers and top 10 losers.

## New in 7.159

live share prices from Upstox while the market is open, and a new strip of your shares under the NSE / BSE ticker.

## New in 7.158

Bulky price cache and auto backup moved to IndexedDB; clearer Upstox token message; Upstox error code in the error report.

## New in 7.157

Unused opening-cover pictures and videos removed.

## New in 7.153

App shell: each screen scrolls inside its own box (`#main`) between the top bar and the bottom menu; the page itself no longer scrolls (`js/app/scrollbox-7-153.js` points `window.scrollY` / `scrollTo` / `scrollBy` and window `scroll` at the box, so scroll memory, pull-to-refresh and the sheet lock are unchanged). The data strip and ticker line up with the docked sidebar or phone icon rail, the box keeps clear of a floating bottom menu and the + button, one menu is open at a time, and the ⋮ menu's theme row is laid out as text.

## New in 7.38

Family cloud reads `access/{family}` first and names the exact problem: rules unpublished (403), the document or the emails array missing, or the Gmail not listed.

## New in 7.37

Family cloud: the Family ID field is black on white, and a refused access names the signed-in Gmail.

## New in 7.36

The Screener's My holdings result is kept in IndexedDB (`ScrCache` meta `last-mine:<preset>`, saved by `scrSaveLast`) with its time. `scrLoadLast` shows it again until the next Run.

## New in 7.35

Family cloud (`js/app/famsync.js`): one shared copy in Firestore `shared/{family}/sync/fp_family`, readable and writable only by the Gmail IDs in `access/{family}.emails` (Firestore rules, docs/SETUP.md step 6). A change here uploads after 6 s, and the app checks for a newer copy every 45 s and when it comes back to the front. `FStore.findFile/upload` take a folder prefix.

## New in 7.34

Screener runs in the background: `renderScreener` / `renderDataCheck` paint only while their own tab is in view, so a running scan no longer replaces Live calls or any other screen. `scrBgBadge` shows a progress pill (`#scrBgPill`) while a scan runs behind another screen. Hardware LED Dial home: the face is about 236px and the black well is 7px.

## New in 7.33

Hardware LED dial ring centred: a global `svg { max-width: 100% }` capped the 220 px ring at 200 px wide, so it drew 10 px off centre (fix at the end of `css/fix-7-03.css`). Dial class buttons and the big dial read the family with `scopeOpts('')`, so a chosen class never zeroes the others. Home's net worth card shows a Show all button (`data-clsclear`) while a class filter is on.

## New in 7.32

Live calls: the India | World switch is wired on every state (loading, failed, loaded), so India comes back after World. Back on the World list returns to India (`__onBack` in `js/app/sheets.js`). `callsDrawWorld` / `callsDrawIndia` skip when the market or tab has changed, so a late list never paints over another screen.

## New in 7.31

No more jumping or refreshing on its own. Pull-to-refresh fires only on a straight pull from the very top of the page, never on a swipe over chips, charts, tables or lists that scroll in their own box, and at most once every 20 s. Background price repaints (`render(true)`) wait while the screen is touched, scrolled or typed in, and are merged so there is at most one a second (`RQ` / `renderMayRun` in `js/app/shell.js`). Live calls · India wraps every house onto the screen (`.cl-wrap`), brings the list into view when a house or period is picked, and draws the list once per repaint.

## New in 7.13
- Home › Portfolio breakdown sheets are a small table: a sticky heading row (**Stock | Price | Value**, **Fund | NAV | Value**, SGB / Bond | Price | Value; **FD | Value** and Holding | Value for classes without a unit price). Price = LTP per share (₹, 2 decimals; NAV 4 decimals) with the Return Window % under it; Value = holding amount with the window's ₹ gain / loss under it ("—" when unknown). Hide amounts blurs value, ₹ gain and %; the per-share price stays visible (as in Holdings). Names truncate with an ellipsis (fits 360 px). The heading column the active 7.12 Sort reads is tinted with the accent. `js/sheetrows-7-13.js` + `css/sheetrows-7-13.css`. Tests: `tests/7.13.test.js`.

## New in 7.12
- Home › Portfolio breakdown › any class (Equity Stocks, Mutual Funds, Fixed Deposits, SGBs, Bonds): a **Sort** button in the sheet header opens a *Sort by* bottom sheet (section icon + title, two pill buttons each, RESET / APPLY), styled from the theme's `.chip` / `.btn`. Orders: Alphabetical, Return in <window> % and ₹ (follows the Home Return Window), Today's change % and ₹, Market value, Invested value, Overall gain/loss ₹ and %, Avg buy price, LTP; orders with no data for the class are hidden. Rows with no figure go last. The header shows "Sorted: …". Per-sheet order kept in `S.settings.sortP` (7.08 keys reused). `js/sort-7-12.js` + `css/sort-7-12.css` replace `js/sort-7-08.js` / `css/sort-7-08.css`. Tests: `tests/7.12.test.js`.

## New in 7.11
- Firebase moved to the new project `marketpulse-pro-acc36` (Spark plan); phone alerts VAPID key set, so the Phone alerts switch now registers the phone. Tap Sync now once after updating.

## New in 7.10

Phone alerts (Settings › Prices, data & reminders › **Phone alerts**): a notification when a held stock moves more than a set % in a day (default 3%) and when an FD is N days from maturity (default 7) and on the day, even with the app closed. Free: Firebase Cloud Messaging web push (vendored compat scripts in `lib/firebase/`, pinned 10.14.1) plus a scheduled GitHub Action (`.github/workflows/alerts.yml` → `tools/alerts-check.js`), no Cloud Functions. The checker reads a small **unencrypted** doc `users/{uid}/alerts/config` (Yahoo symbols, FD dates + bank short name, thresholds, flags, device tokens; no amounts) built by `js/pushalerts.js`. Firebase Hosting: `firebase.json`, `.firebaserc`, `.github/workflows/firebase-hosting.yml` deploy to https://dugar-portfolio.web.app on every push to `main`; GitHub Pages keeps working. Both workflows skip cleanly until the `FIREBASE_SERVICE_ACCOUNT` secret exists, and the screen says "Notifications not set up yet" until `FIREBASE.vapidKey` is set in `js/config.js`. Owner steps: docs/SETUP.md › Firebase Hosting and phone alerts.

## New in 7.01

7.01 is the same app as 6.105, with only the version line moved. He asked for a big version on a big update: Live calls and the quicker warm open are both big, so this build is 7.01 rather than 6.106. Nothing else changed in this build - no price, no figure, no screen, no label - and the two changes that earned the number are described in the 6.104 and 6.105 notes below.

## New in 6.105

6.105 makes a warm open quick. The last prices were already kept on the device and the card already printed the time they were from, but the cover screen was held for a full 3.2 seconds on every open even though the first screen had already been painted behind it. A returning device with data now clears the cover in 0.6 seconds; only a first open, with nothing stored yet, keeps the whole brand moment. Nothing else changed: no price, no figure and no label.

## New in 6.104

6.104 adds Live calls: the broker calls the brokers themselves published, with the firm and the date on every row. The list is read from two free public pages when the build is made and baked into the app, so it needs no login, no paid feed and no server, and the screen says the day it was taken. The upside is worked out here from the target the broker published and this device's own price, never copied from the website's own number, so it cannot show a stale figure as today's; with no price or no published target it stays blank and says why. The first bake carries 138 calls from 14 brokers, 4 Nov to 11 Dec 2026, 137 of them with a published target. There is no long/mid/short filter and no derivatives tab: the free sources publish neither, and inventing them would put our word on another firm's call.

## New in 6.103

6.103 answers the holdings question with one tap. He asked which companies in the app are not his, and the list lives on his device, where nothing outside it can read it. The Data check screen now has a Copy the list button: it puts every stored row on the clipboard as plain text - name, symbol, type, ISIN, quantity, price, value and where the row came from - so he can paste it in the chat and the mismatch is settled by name. A blank prints as blank, never as zero, and copying changes nothing on the device.

## New in 6.102

6.102 is the ring finished properly. Two things were wrong in 6.101: the disc-relative type rules sat above the old fixed pixel sizes in the stylesheet, so the old sizes won and the type never scaled; and the disc at 88% still left a visible dark band, because the ring is drawn on a circle that overflows the dial by 10px, so its inner edge sits just inside the dial's own edge. The type block now sits at the end of the file and wins, and the disc is 96% of the dial. Measured on the real 172px dial: the old fixed 132px disc left 18.7px of dark ring on each side, 96% leaves about 2px, and the label, figure and percentage come out at 10.4px, 22.4px and 11px - all inside the disc, with the figure on one line. Nothing else changed.

## New in 6.101

6.101 finishes the Home ring so the two parts read as one object and the words stay inside it. The grey disc is now 88% of the dial, which puts its edge on the ring's inner edge - measured on the real 172px dial: the old fixed 132px disc left 10.1px of dark ring on each side, 88% leaves 0.4px. The label, the figure and the percentage are now sized in cqw of the disc instead of fixed pixels, so a smaller dial on a phone takes proportionally smaller type and the figure can never be pushed out of its own disc; the figure also cannot wrap, so 'Cr' stays on the same line. No figure, colour or label changed.

## New in 6.100

6.100 is the three faults his own photos showed. The candle axis printed the gap note on the same baseline as the first date, so 12 Oct came out as a jumble - the note now sits inside the plot above the candles and the axis belongs to dates. The APPROX badge on a check row is never allowed to break its own word again, and a check row now wraps its value under the label instead of squeezing the label into a sliver when the window is narrow, with the long reason text wrapping inside its own column. On the Home ring, the grey disc inside the glowing ring was a fixed 132 pixels inside a dial that grows to 172, which left a wide dark hole between the two; it is now 84% of the dial, sized to sit just inside the ring's inner edge so the disc and the ring read as one object. No count, no check and no figure changed.

## New in 6.99

6.99 fixes the words on the Screener, not the numbers. The header of the By score block and the card under it both said 'pass every check' while counting different things: the header counts all 14 checks of the preset, three of which no free source can answer, so it reads 0 of 327; the card counts only the checks that could actually be read for those companies, so it reads 4 companies. Both figures were right and the shared wording made the screen look broken. The header now says '0 of 327 companies pass all 14 checks' and the card says 'passed every check we could read', and the capital line on a custom screen uses the same words. No count changed. A test also holds the meter rule: a check with no data draws a zero-width bar, never a full one.

## New in 6.98

6.98 puts the charts on the screen and leaves the gaps alone. The company screen now draws real candles on the 60-day window, built from the exchange's daily open, high, low and close: a day the exchange did not trade is not drawn, so a gap stays a gap and is never closed over, and a day stored with only a close is a small tick marked 'close only', never a candle with an invented open. The line still takes over beyond that window, and the screen says both things in plain words under the chart. Holdings gets a weight donut: the six biggest holdings and everything past them folded into one 'others' slice, with each name's weight printed beside the ring and the denominator stated - it is the value of the rows the screen is showing, so changing the chips changes the weights. The Screener gets comparison bars: companies drawn against each other on one measure, the share of the checks that could actually be run for that company that it passes, with the fraction printed after every bar because a percentage on three checks is not the same as a percentage on fourteen. No logic changed anywhere: the same counts, the same denominators, nothing folded into a pass. One fix inside the same build: the candle grid asked for the date helper by its bare name, but that helper lives inside the signals module and is not on the page's own scope, so on the real screen the chart would have stopped with 'Candles could not be loaded right now.' It now asks the module, and a test holds that line so it cannot come back.

## New in 6.97

6.97 fixes the coverage bar and starts the charts. The bar drew its four parts from hand-computed widths, and a 3-of-14 part read as empty track while the legend promised its colour; the split is now a donut drawn from the counts themselves, so every non-zero part is visible, with the same counts and names printed beside it and a violet tone given to the checks no free source can answer so the key and the drawing match.

## New in 6.96

6.96 fixes two things the first render of 6.95 showed: the coverage bar collapsed to nothing, and a score ring's fraction wrapped onto a second line instead of sitting beside the number. Layout only, no logic.

## New in 6.95

6.95 is the Screener redesigned, on a phone as well as on a wide screen. The coverage card is one segmented bar you read in a glance - ran for every company, ran for some only, ran for none, no free source can answer - with the counts keyed under it, the checks that cannot be answered named, and three figures beside it (pass every check, no check possible, with a blank price). Score groups are objects now: a ring showing the fraction as an arc, the company count as the loud line, what was missed as the quiet line, and a check that could not be read in amber; the best group sits forward; the group with no check at all is a dashed ghost card that is neither a pass nor a fail. The per-check table is a thin meter with its fraction and a reason only where a check fell short. The ring is one shared element, used only where there is a whole behind the number: the score groups, the running market scan, and the Data check's ISIN resolution. On a phone the cards stack two across, the ring shrinks, the meters move under their names, every control is at least 44px, and nothing needs a hover. No logic changed: the same counts, the same names, the same denominators, nothing folded into a pass.

## New in 6.94

6.94 adds the Data check screen: what is stored on this device and what is missing, by name. It shows the totals (holdings, shares, invested, current value) with the rows that could not be valued named underneath rather than folded in, where each row came from, and then four checks - every stock holding's ISIN against the exchange instrument list, with a blank ISIN, a malformed one and one not in the list each named; every holding with no price, named, with its value left blank rather than zero; every entry with no quantity or a quantity of zero; and every holding stored twice, using the app's own duplicate rule. Nothing is repaired on the screen: it says what it found and waits. A blank stays blank, and when the exchange list fails to load the check says the ISIN test could not be made instead of passing it.

## New in 6.93

6.93 is 6.92 with its inputs dressed. The Customise sheet painted the search box and the thirty low and high boxes in the browser default light style on a dark sheet, with light number spinners and a default scrollbar. They now use the same card background, border, radius, focus colour and placeholder colour as every other field in the app, the spinners are gone, and the sheet scrollbar is themed. No logic changed - ranges, capital, sets and suggestions are exactly as 6.92 shipped them.

## New in 6.92

6.92 is the screen he builds himself. Customise opens the whole catalogue - every check the app can make, in six groups (valuation, growth, profitability, debt and cash, shareholding, price), with a search box, the unit next to each check, and a low box and a high box he fills himself. Both ends count and the screen says so; an empty box means no limit. A check no free data can answer stays in the list, named, with its reason, and cannot be typed into at all, so a screen can never quietly return nothing. Each check shows a suggested range as grey placeholder text, marked as a suggestion, and only when today's scan has companies inside it. Ready-made sets fill every range in one tap. A capital field turns the answer into shares: the result has a Fits your capital list with the last price, the shares affordable and what they cost, and a separate line for companies that pass every check but cost more than the capital, naming the cheapest, so a good company is never missing without a reason. The screen's ranges and capital are printed on the result, and the score grouping and per-check coverage table carry over. A plain P/E check is new, because that is the one he asked to range.

## New in 6.91

6.91 finishes the job 6.90 started: a check no free source can answer now reads the same on every run. The per-check table used to print whatever the rows carried, so a check like 5-year average ROCE or pledged shares could show a computed count while the card above it said it could not be checked at all. Those rows are now fixed to 0 of N, not available, with their own plain reason, whatever the data says - and the card names them instead of only counting them. Nothing else changed.

## New in 6.90

6.90 makes the Screener tell the truth about a run. The coverage card at the top used to state what the preset could ask for as if it had happened - "22 of 33 checks ran" - while the table under it showed checks that could not be computed for a single company. The card now counts the run that is on screen, from the same rows the table is built from: how many checks ran for every company, which ran for only some companies and for how many, which could not be computed for any, and which no free source can answer at all - those are never counted as run. Before any run it says what the screens can check, not what they did. A scan that meets an expired token or a rate limit now stops with one plain sentence naming how many companies it reached and keeping everything it read, instead of counting the rest as companies with no data, and that sentence is actually shown on the card. The scan also pauses itself when Upstox's 2,000-requests-per-30-minutes budget is nearly used and says when it will continue, so a full Nifty 500 run finishes instead of emptying itself at the limit.

## New in 6.89

6.89 makes the per-check table readable. The reason a check could not be computed was printed on the same line as the check's name and was cut off with an ellipsis, so "Upstox share holdings has no pledged field; it exists only in the exchange shareholding filings" ended as "...which we do". The reason now sits on its own line under the check and wraps in full; the count stays on the check's line. Nothing else changed.

## New in 6.88

6.88 closes the gap he found: on a 400-company scan some checks came back with nothing for every company. The market scan was asking Upstox for three of the six fundamentals it publishes - the yearly statement, key ratios and the balance sheet - while the holdings path asked for all six. So cash from operations, promoter holding, quarterly sales and profit, Promoter + FII + DII and the Stricter checks built on them were empty for every company, not because Upstox lacks the data but because the app never asked for it. The scan now asks for exactly what the chosen screen needs - five endpoints for Quality + Growth, six for Stricter - and both paths read through one function so they cannot drift apart again. After a scan the screen prints, for every check, how many companies it could be computed for and, for the rest, the reason, and those counts go up while a scan is running instead of waiting for the end. The four checks free data cannot supply - average ROCE over 5 years, pledged shares, Piotroski, interest cover - keep their one plain sentence, are counted as not available rather than checked, and never print a zero. A missing statement now blanks only the checks that needed it, while a refused token or a rate limit still stops the read.

## New in 6.87

6.87 lets the Screener score be opened. The pills told him a company passed 9 of 11 checks, but there was no way to see which companies those were. The results are grouped now by how many of the applicable checks each company passed, highest score first: each group says its score and how many companies are in it, and opening it lists those companies with their ISIN and last price. The denominator is the checks that actually applied to that company - the same number its own row shows - so a group can never say 9/11 while the row inside it says 9/14. A company with no applicable check at all is not a zero score: it has its own group, labelled Checks not possible, and is counted as neither a pass nor a fail. The per-company row is unchanged: open it to see which checks passed and which could not be made, and the badge now says in words what its two numbers mean.

## New in 6.86

6.86 keeps companies that are not trading out of the Screener. He said it plainly: those companies that are delisted, on zero value, not trading must not get in. The test is the app's own copy of the exchanges' instrument master - every NSE and BSE equity, refreshed weekly, with its own as-of date: a company whose ISIN is not in that list is not trading on either exchange, whatever old price the device still holds. A company that is in the list but has no price anywhere - no last price and no moving average from its price history - is not trading either, and a price of zero is not a value to screen on. The same test is applied to his holdings, to a saved screen, and to the market scan's cached rows, so a company that drops off the exchange drops out of the Screener too. The coverage line says how many were left out and on which exchange list, so the list is never silently shorter; and if the exchange list itself cannot be read, nothing is dropped and the screen says that instead.

## New in 6.85

6.85 closes the hole he found: he scanned the same Shriram receipt twice and the form never said the FD was already there. The duplicate check only arrived in 6.81, so his first copy went in with no check at all, and the check itself compared the deposit number only when the new receipt carried one - a stored FD saved without a number, or with the masked bank account where its number should be (what the scan wrote before 6.80), could never match, and the form stayed silent. Both sides are now compared the same way: spaces, punctuation and case are stripped from the stored number as well as from the new one; a stored FD with no usable number is matched on company, principal and deposit date together; a stored FD that carries a different deposit number is still a different FD and is never matched that way; and when neither rule can be applied the form says the check could not be made instead of saying nothing. A number that is masked (00XXXXXXXX4085) is not treated as a deposit number on either side.

## New in 6.84

6.84 answers two things he found on his own receipt. First, the holder: his Shriram advice prints "Name of Depositor" on one line and the person's name on the line below it, and the scan took the word "Name" as the label and "of Depositor" as the person, so the form asked him who "of Depositor" was and offered to create a person by that name. The whole label is the label now - Name of Depositor, Name of the Depositor, Depositor Name, Account Holder, Name of Account Holder, and the same for the nominee - and the name is read from the rest of that line or from the value row under it. A candidate made only of label words is refused, so no piece of a label can become a person: the holder field stays blank and the form asks him to pick the person, which is honest. Second, the duplicate check: 6.81 only ran it when he tapped Add, so a form filled with an FD he already had sat there silent and looked exactly like a new one - "isne yeh to nahi bataya already exist hai". The check now runs as the scan fills the form. If what it read is already in the app, the form says so at the top, with the institution, deposit number, amount and date of the FD that is there, and the primary button is "Open the existing FD" rather than Add. Change a field so it no longer matches and the warning clears and Add comes back, because a second FD at the same company is a real thing. If the scan could not read enough to check, the form says that in one line and still lets him add: a missing detail never blocks. The Add-time refusal stays as the backstop.

## New in 6.83

6.83 makes the FD scan read a receipt in whatever words the bank or the company printed it. One advice says Deposit Amount, another Amount Deposited, another Principal Amount, another Deposit Rs; one says Maturity Value, another Payable on Maturity or Amount at Maturity; one says Rate of Interest, another ROI or Rate of Int.; one says Tenure (Months), another Duration, Term or Tenor. All of those wordings are read now, through the punctuation the scan leaves behind - a dot inside the label, a stray comma, a bracket, a "t" where the colon was - and the three layouts that already worked still work: label and value on one line, a table with the label row above the value row, and the labels printed first with the values after them. A company deposit advice now takes its institution from its own letterhead instead of the bank the money is collected through, so an NBFC receipt that names HDFC only in a Collecting Branch line reads as the company it is with. A figure the page does not carry is still left blank: nothing is guessed to fill it, and a principal worked out from the page's own maturity amount is still marked as worked out. His own Shriram Finance receipt reads exactly as it did in 6.80 - Rs 93,514, 12 months, 7.70%, maturity Rs 1,00,714 - and the duplicate check and the partly-read rule from 6.81 and 6.82 are untouched.

## New in 6.82

6.82 carries his rule for a receipt that was only partly read: a missing detail never blocks the add. The scan now says plainly which fields it could not read - institution, principal, tenure, rate, dates, deposit number - and the FD saves with those left blank for him to fill by hand. Nothing is invented to fill a gap: a principal worked out from the page's own maturity amount is marked as worked out, and a blank stays blank. The duplicate check added in 6.81 stays, and it only refuses when it is certain: the same deposit number, or the same company with the same principal and deposit date. When the fields it needs are the ones that are missing, the FD is added and the app says the check could not be made - it never guesses that a receipt is a duplicate, and never guesses that it is new. Adding or refusing an FD never touches an FD already in the app: no cleanup, no re-matching, no rewriting of numbers on the cards already there.

## New in 6.81

6.81 stops the same FD going in twice. He asked what happens if he scans one receipt twice, and the honest answer was that nothing stopped it: a second scan made a second card and every FD total counted both - the FDs screen, the portfolio breakdown, net worth and the interest at maturity - with nothing on screen to say so. An FD is now identified by its own deposit number, and a receipt that prints none by the company, the principal and the deposit date together. A match adds nothing, merges nothing and overwrites nothing: it says the FD is already in the app, naming it, and offers to open the one that is there. A renewal is exempt, because a renewal is a new FD on purpose.

## New in 6.80

6.80 fixes the FD scan on a photographed deposit advice. His Shriram Finance receipt came back with the wrong institution: the page names HDFC only as the bank the money moves through, in the Bank/Branch field, and the scan read that as the company the deposit is with. The institution now comes from the letterhead or from the field that names the deposit company, never from a bank or branch field, and when a page names a bank only there the field is left blank with a sentence saying why, because a wrong institution is a wrong asset. The tenure cell reads "Tenure (Months) 12" now - the unit sits in brackets and the number was being missed - and the principal comes from the covering sentence when the table cell does not survive the photo. Two smaller faults on the same receipt are fixed with it: the FD number was being read as the masked bank account instead of the deposit's own number, and a date pattern that allowed a space between its parts was reading the rate and the maturity value as dates and losing the real maturity date. His receipt now reads: Shriram Finance, Rs 93,514, 12 months, 7.70%, maturity Rs 1,00,714, 09-12-2026 to 09-12-2027.

## New in 6.78

6.78 turns the Screener into something he can run. A scope control now sits at the top with two choices: My holdings, which is the default and answers in a second, and Market, which is the Nifty 500 and takes fifteen to twenty minutes. The market scan saves each company to the device as it reads it, so a second run the same day costs nothing, and a run stopped half way keeps everything it read and says PARTIAL with the count of companies it got - stopping never throws away twenty minutes of quota. While it runs the screen shows a count of companies read, not a spinner, and every company it could not read says why in two words: token refused, rate limit, no fundamentals, could not read. Full NSE is a separate button, never the default, and it resumes where it left off. Any scan that is partial, or from an earlier day, says so on the face of the screen with its date, so market results are never shown as complete when they are not. Screens can now be saved by name and run on either scope with the same rules. And the rows: a company is scored the moment its data arrives, so no row shows undefined; a row that cannot be scored shows a dash with the reason instead of a fraction built from missing numbers; and a row is named by its symbol, never by an ISIN.

## New in 6.77

6.77 fills in the ISIN so the Screener works on imported holdings. **Why** (`js/app/screener.js` `scrHoldings()`): the Screener and the fundamentals read a company by ISIN, and a broker CSV has no ISIN column, so an import left it with nothing to screen. **The pass** (`js/app/isin.js`): after an import, each holding without an ISIN is matched against the exchange list the app already ships and refreshes weekly (`js/stocklist.js`, `data/stock-list.json`) - exact on the NSE symbol, the BSE ticker, the BSE scrip code or an ISIN, with `-EQ` / `-BE` / `-BZ` / `-SM` / `-ST` suffixes stripped by `C.normIsinSym()` first. One undoable change writes them (`fillIsinsFlow()`). **Never guessed**: a name is not used to find an ISIN, two different companies stay blank, and an unmatched holding keeps `isinWhy` and prints the reason on its page (`C.isinWhyText()`). **Where it runs**: by itself after an import (`js/app/import.js`), from the Holdings button when any are still missing, and the holding page says `ISIN not known` until it is filled. Tests: `tests/mv677.test.js`.

## New in 6.76

6.76 reads a broker's own holdings CSV without hand-mapping and without its arithmetic. **The mapping** (`FIELD_ALIASES` in `js/core.js`): Name, Quantity, Avg. Price, LTP, Invested Value and Current Value each land on the right field, and a Total row is skipped by `tableToDrafts` as before. **The broker's P&L is not imported** (`FIELD_ALIASES.statementUnrealisedPnl`): a column that just says Profit/Loss or P&L is the broker's arithmetic on the broker's prices, so the bare aliases were removed; only a column that names itself unrealised is kept, and the app still shows it on its own line as the statement's figure. The two percentage columns and the today's columns were already ignored (`IGNORE_FUZZY`, the `%` rule). **Funds are told from shares by the file** (`guessType`): names that never say fund - Quant Small Cap, SBI Contra, Parag Parikh Flexi Cap - now classify as funds by their cap/style word instead of importing as shares that could not be priced. **A row that cannot be priced** keeps its name, is valued at cost and says so (`stockMetrics` priceSource `cost`, `onlineBadge()` in `js/app/import.js`), and every row carries a Type control, so nothing becomes a share by default. Tests: `tests/mv676.test.js`, on a fabricated file in that layout.

## New in 6.75

6.75 gives a holding a way out of the portfolio, and keeps what it made. **FD maturity** (`fdMaturedUncredited`, `fdMature` in `js/core.js`, `openFdCredit()` in `js/app/fds.js`): a matured FD used to keep counting in net worth at its maturity value until he marked it redeemed, and that button recorded no amount, so the interest vanished. It now leaves net worth on its maturity date by itself, sits on the FD screen and on Home as **credit pending** with its amount, and `Record credit` asks for the amount the bank paid and the date: amount − principal becomes realised P&L with a date on it. **Bond / SGB redemption** (`debtRedeem()`, `openDebtRedeem()` in `js/app/debt.js`): same idea, the amount received is recorded and the gain or loss is kept. **Covering a short** (`coverShort()`, `openCover()` in `js/app/detail.js`): a short had no button at all - `tradeOk` refused it - so it could never be closed. `Cover short` takes shares, price and date, realised = (sold price − cover price) × shares. **Sell where he looks** (`tradeBtnsHtml()`): the Buy more / Sell row was the last thing on the holding page, under the chart, candles, events, shareholding and news; it is now drawn at the top as well, bound by `data-trade` so both copies work. **Realised by financial year** (`realizedLedger()`, `realizedThisFy()`, `fyOf()`): every realised figure is traced to a dated trade; Reports lists them April to March with a total, imported statement figures with no date are kept in a separate line, and Home carries a Realised line that opens that table. **No guessed figures** (`sellUnits()`): a sell, cover or redemption with no known cost records the event with `pnl: null` and prints a dash. Tests: `tests/mv675.test.js`, on made-up holdings only.

## New in 6.74

6.74 gives the Return Window the full ladder: 1D, 1W, 1M, 3M, 6M, 1Y, 3Y, ALL. **The stops** (`LED_STOPS`, `LED_DAYS`, `LED_LAST` in `js/app/home.js`): it was five - 1D, 1W, 1Y, 3Y, ALL - so a month or a quarter could not be asked for. Both handles now move over eight stops, the default is still 1Y to today, and `LED_LAST` replaces every hard-coded `4` so the day window and the all-time window are still recognised as the app's own figures. **The series** (`ledPriceAt`): 1W and 1M read daily closes, 3M and beyond read the weekly series, and the daily fetch in `ledHistory()` went from `1mo` to `3mo` so a 1M window is served from inside the series instead of from its first point. **The slider** (`js/app/home.js`, `css/kits-6-51-hardware.css`): the label row is eight columns, and the track, the fill and both range inputs were re-cut from 10%-90% to 6.25%-93.75% - half a column - so a handle lands dead on the label it names at all eight stops instead of drifting off it. Labels are 10px; eight fit one line at 390 and still at 320, no scroll. Tests: `tests/mv674.test.js`.

## New in 6.73

6.73 fixes the scan that did nothing. **The policy** (`index.html`): since 6.36 the Content-Security-Policy carried `script-src 'self' https://accounts.google.com` with no `'wasm-unsafe-eval'`, and Chrome refuses to compile WebAssembly under that. Tesseract is WebAssembly, so its worker never started and `createWorker()` never settled: no progress, no error, no sheet - on the FD receipt scan and the PAN / Aadhaar scan alike. The policy now allows WebAssembly and still forbids `'unsafe-eval'` and `'unsafe-inline'`. **A timeout** (`ocrTimeout()` in `js/app/fdscan.js`): a worker that has not started in 20 s, or recognition that stops responding, now fails with a sentence instead of hanging, and the worker is dropped so the next scan starts a fresh one. **Plain words** (`ocrErrText()`): a blocked engine, a stall and a failed download each say what happened, in both scan paths. **A cache that cannot fail a request** (`sw.js`): the engine cache is read, never written, on a request, and a cache error falls through to the network. Tests: `tests/mv673.test.js`.

## New in 6.72

6.72 adds Hindi to the scanner. **The data** (`lib/ocr/hin.traineddata.gz`, 0.88 MB, tessdata_fast): the card prints the name and the address in Devanagari as well as in English, and the app carried only English data, so those lines came back as noise. **Warmed last** (`OCR_FILES` in `js/app/boot.js`): it joins the same idle background pass, last in the list, so a slow or failed download of it can never hold up the English engine. **Used only when cached** (`ocrLangs()` in `js/app/fdscan.js`): the worker is created with `eng+hin` only when the data is already on the device, so a scan never waits for a download and never fails because one is missing. **Said in words** (`openIdReview()` in `js/app/profiles.js`): the sheet names the languages it read with, and while Hindi is still downloading it says so and says it will be there next time. Tests: `tests/mv672.test.js`.

## New in 6.71

6.71 makes the PAN / Aadhaar scanner work the first time, with no network. **The engine warms itself** (`warmOcrEngine()` in `js/app/boot.js`): Tesseract, both cores and the English data (10.5 MB) used to download on the first tap of scan, so a first scan with no signal failed and looked like a broken feature. It is now fetched after the first screen, on idle, into its own cache (`mv-ocr-v1`) that survives updates - deliberately not in `SHELL`, which is re-downloaded on every update. **Served from that cache** (`sw.js`): `/lib/ocr/` requests are answered from `mv-ocr-v1` and stored there on first fetch. It skips itself on Save-Data and 2G, never fetches a file it already has, and a failed fetch changes nothing. Nothing waits on it. Tests: `tests/mv671.test.js`.

## New in 6.70

6.70 makes the PAN / Aadhaar scan work on the photo he actually takes, and makes it say what it did. **Address without the label** (`idAddress()` in `js/app/profiles.js`): the labelled form is used when it survives the scan; otherwise the block of lines ending in the 6-digit PIN is scored by how many of its words are real title-case words, so the English address beats a mangled Devanagari block, and the block stops at the UIDAI header. **Name in either script** (`isNameLineAny()`): a Devanagari name line is offered when it is the only one, and the government header is never taken as a name. **The sheet says what happened** (`openIdReview()`): lines read and fields found, or, when nothing was read, that the card could not be read, that nothing was filled in and nothing saved, and a button to try another photo. **A scanner that cannot start** (`scanIdCard()`): a sheet with the reason, a retry that reopens the same picker, and a way to save the card unread - it used to be a toast that disappeared. No mobile number reader: an Aadhaar card does not print one. Tests: `tests/mv670.test.js`, on made-up cards only.

## New in 6.69

6.69 fixes the Screener, which has been in the app since 6.30 and could not pass anything, and the way two of its rows showed their numbers. **Shareholding categories** (`scrCtxFrom()`): Upstox sends promoters / fii / other_dii / mutual_funds / retail_and_other; the screen looked for `dii` and `public`, which do not exist, so Promoter + FII + DII was blank on every company and, because a blank check blocks a pass, the Stricter (19) preset could never return a company. DII is now mutual funds + other domestic institutions, and a payload carrying the old `dii` key is read once. **Growth span** (`scrGrowthSpan()`): the 5-year checks wanted six yearly points and Upstox carries four for most companies; they now use the longest span available (at least three years) and the row states the span and marks it approximate. **The P/E series** (`scrPeAvg()`, `scrLoadPrices()`): five years of prices instead of two, the price at that year's end instead of a year later, both numbers shown, and a guard that turns the row into a dash when the derived series cannot line up with the reported current P/E. **Display** (`scrEval()`, `scrRowHtml()`): the market cap row prints its arithmetic (price x derived share count), the two moving-average rows print the price and the average instead of a bare difference, and a difference of two percentages is compared at 0.01 pp. Tests: `tests/mv630.test.js`.

## New in 6.49

6.49 draws the dial ring the way Rajiv's own sheet draws it: one closed matte track of constant width, the value arc over it at the same width with round caps, a gap between the arc ends showing bare track, and a soft outer shadow on the disc in place of the carved lip. The band is 14% of the disc diameter, so the face steps in and the words inside it were re-measured to fit: the day line drops the "Last session . " prefix and reads Thu 10 Dec, the price and the sparkline sit inside a 124px column with 10px of air at the face edge, and the last-session amount never breaks away from its label. Button shadows on the nine sculpted themes are one wide low-alpha halo instead of the plate shadow, so the nav tabs, the orbs and the + button lose their black crescent and the nav container loses the dark band along its top edge; plates and rows keep their raised treatment. The three allocation donuts take the dial's band weight and the dial's soft halo, and all three are drawn the same way: square segments with a flat two-degree margin at every boundary, so the cards match each other. Asset allocation keeps the round-cap ring out on purpose - a round cap needs about ten degrees of reach at this radius, and on a 9.4% segment that leaves a stub with two caps on it and a gap wider than the segment itself, which is a distortion on a data chart rather than a style. The round-capped ring lives on the dial, where it belongs; a class at zero draws nothing at all. Outside the nine sculpted themes nothing changes: every rule is scoped to their ids and the square margin is switched on only where those themes pass the band width. MarketPulse Pro's name, every stored key and every compatibility identifier are unchanged.

### 6.48

6.48 adds the seven sculpted 3D dial themes Rajiv drew in his own sheet to MarketPulse Pro, plus two reverse-colour variants of them, and one big round dial that opens from the Home orbs, the allocation pills, a legend row and the Stocks, Mutual funds and FDs screens. Each theme takes its four printed colours exactly as they appear on his sheet; the page is the printed base, the raised plates are that base lifted by one fixed step, the dial is a carved face with a two-colour arc from accent to accent2, the metric rows sit in recessed grooves and the nav is a raised plate with the active tab pressed in. Under the dial, five raised orbs pick the class the dial reads - ALL, EQ, MF, FD, GLD - and the chosen one stays sunk in its well. Tapping it again, or the arrow on the dial, opens the big round dial: the slice's value, its share of the portfolio as the arc, its day change and the holdings behind it. The same view opens from an allocation pill, from a legend row and from the Stocks, Mutual funds and FDs screens, and outside these nine themes it draws the theme's own flat surface, so no carved chrome reaches the older themes. The two reverse variants turn the matte base light, keep the accent hue and re-tune it for contrast on a light ground, and reverse the groove shadows so the geometry still reads carved. The dial's numbers clear 4.5:1 on every one of the nine.

- **The Card layout's index panel is back** (`css/layout-dial.css`): `.dd-nifty` and `.dd-chart` were `display:none` outside Layout = Dial, so on the Card layout the P&L card drew the big number on the left and left the right half empty in every theme - the case Rajiv circled on Rose Dial. The card is a two-column grid now: the day P&L on the left, NIFTY 50 with its value, change and session line on the right, and the session sparkline as the card's full-bleed background (edge to edge, opacity .3) with a scrim of the card's own paint fading out under the text. The big number keeps to one line (`white-space: nowrap`, slightly smaller clamp) so it cannot wrap next to the panel.
- **The price-status line follows the card's ink** (`css/kits-6-45.css`): `.hero .pstat` and `.hero .pstat.muted` forced `#fff`, which was white on white on every theme whose net-worth card is light (Clay, Pearl, Tangerine, Rose, Lilac, Mint, Ice Dial and others). Both now inherit the card's own text colour; the amber `.warn` chip keeps its own ink.
- **Swept, not sampled**: at 390, all 72 listed themes x 6 layouts = 432 checks - the price-status line is present and visible in all 432, the index panel renders with the live index quote and its sparkline inside the card in all 72 themes in the Card layout, and the Dial and Strip layouts keep their own index blocks.
- Everything in 6.46 is unchanged: the three round-gauge dial faces, Home layout as its own setting, Cyber Glass and Card as the defaults, the complete offline precache list.
- Tests: `tests/mv647.test.js` (the Card-layout panel rules, the price-line ink rule, the version sync).

## New in 6.46
- **The dial face reads again** (`css/kits-6-45.css`): in Midnight Dial, Rose Dial and Emerald Dial the session sparkline was drawn across the whole disc, so the line ran through the value, the change and the last-session line. The line now sits in a band at the top of the face and fades out before the text starts, and the ring round the disc is the gauge - it fills with the day's move in the gain or loss colour. Nothing is drawn over the numbers; checked at 390 px in all three.
- Everything in 6.45 is unchanged: the app-name banner is the first block on Home in the glass themes, Home layout is its own setting (Dial / Card / Grid), Cyber Glass and Card are still the defaults, and the offline precache list is complete.
- Tests: `tests/mv646.test.js` (the dial face rules and the version sync).

## New in 6.45
- **The app-name banner is the first block on Home** (`css/glass-6-42.css`, `css/kits-6-45.css`): in the Cyber Glass family the Home grid gave every block `order: 10` and only the named cards a lower number, so the banner with the app name and the dial fell through to 10 and landed below the reminders card, near the bottom of Home. It has its own order now, above the net-worth card and the KPI tiles, in every glass theme, and a guard in `kits-6-45.css` keeps it first in every other theme. Checked across all 72 listed themes and all six layouts at 390 and 1280 px: 432 checks at each width, the banner (or, where the layout hides it, the P&L hero) is the first content block in every one.
- **Home layout is its own setting** (`js/app/shell.js`, `js/app/settings.js`, `js/app/themes.js`): the top of Home has three shapes and he picks one. **Dial** is the big round day P&L / NIFTY 50 gauge, **Card** is the big Today P&L card, **Grid** is tiles and cards in a grid. The switch is the first thing on Settings and the first thing on the Theme page - three taps, saved on the device, and a colour theme cannot move it once it is picked. A theme that brings its own layout still does until one is chosen here.
- **Three round-gauge themes** (`css/kits-6-45.css`): **Midnight Dial** (dark, near-black navy page, blue ring, deep navy gauge), **Rose Dial** (light, blush page, deep rose gauge with cream numbers) and **Emerald Dial** (dark, deep green page, mint ring, forest gauge). Each one opens Home on the Dial layout, so the round gauge is a family of looks rather than one.
- **Cyber Glass is still the default theme and Card is still the default layout**, so an update changes nothing for anyone who has not touched the switch.
- **The offline precache list was incomplete** (`sw.js`): `kits-6-42`, `fix-6-42`, `glass-6-42`, `touch-6-44` and the new `kits-6-45` were missing from `SHELL`, so a first offline open after an update could miss those sheets. All five are listed now.
- **The hero card is the first block on Home** in every theme and every layout, above the reminders card and everything else. Checked at 390 (drawer) and 1280 (side rail) across all themes and all three Home layouts.
- Tests: `tests/mv645.test.js` (the three themes, their palettes and previews, the layout switch in both places, the precache list, the version sync).

## New in 6.44
- **Cyber Glass** (`css/glass-6-42.css`): a glass surface treatment over the existing layout - a three-stop ground, cyan and magenta light behind the content, glass cards with a lit 1px edge, tinted KPI tiles, accent pills and the tri-colour wash in the hero. Home, holdings, the drawer, the sheets and the forms. Same sections, same numbers, same order of information.
- **The dial is a plain glass card** (`css/glass-6-42.css`): the Last session disc is drawn like every other glass surface - the theme ground, the lit 1px edge and the theme ink for the value, with the change in red. The brushed-metal faces and the switch that selected them were removed in 6.44, not hidden.
- **Holding names read in full** (`css/fix-6-42.css`): the three-line value block takes 48% of the row instead of 54%, so the name wraps to a second line instead of being cut to "State B...", and the value, today and gain columns stay aligned.
- **Drawer pins and footer** (`css/fix-6-42.css`): the pin glyph shows on hover or keyboard focus and never on a touch device; the footer scope pill wraps instead of clipping.
- **Cheaper blur** (`css/glass-6-42.css`): 12px, and only on the top bar, drawer, sheet and hero card. The orb layer is plain gradients with no filter, so it does not repaint on scroll. A 390px viewport with the CPU throttled 4x went from 22.7ms average / 33.4ms p95 to 16.7ms / 16.8ms with 0 frames over 32ms - the same as with blur off.
- **Taps answer on a phone** (`css/touch-6-44.css`): the controls declare `touch-action: manipulation`, so a tap no longer waits out the 300 ms double-tap window and a second quick tap cannot be read as a zoom on a button; the top bar, view bar, drawer rows and tab bar also stop starting a text selection that swallows the press. Pinch to zoom still works. No layout or colour changed.
- Tests: `tests/mv644.test.js` (the touch rules), `tests/mv643.test.js` (the glass theme, the plain glass dial, the name wrap, the drawer fixes, the blur budget, version sync).

## New in 6.40
- **Drawer labels fit on a phone** (`css/layout-dial.css`, `js/app/nav.js`): under 480 px the label takes the width it needs on one line, and the pin, the count and the chevron keep a fixed small size instead of squeezing it. My Portfolio, Market, Analytics and the All reports header no longer wrap or break mid-word; the All reports hint is shorter so it stays inside its card.
- **The star is gone** (`css/layout-dial.css`): the side-panel opener is a plain thin edge handle, nothing drawn on it and nothing breathing. The tap target is unchanged.
- **The dial ring stops spinning** (`css/layout-dial.css`): the ring round the P&L dial used to travel round every 6 s, forever. It now brightens and dims in place. Lavender Pill's clock ring and Mint Arc's arc highlight get the same calm glow, and reduced motion plus low-end phones still switch it off.
- Tests: `tests/mv640.test.js` (the three fixes, the version sync, the compatibility identifiers), and `tests/mv629.test.js` follows the star out.

## New in 6.39
- **The app is now MarketPulse Pro** (`index.html`, `manifest.webmanifest`, `js/app.js`, `js/appname.js`, `js/boot-cover.js`, PDF and Excel exports): the top bar, splash, menus, page title, install and sign-in screens, document headers and the browser/PWA name all read MarketPulse Pro, with Portfolio tracker as the subtitle. Both are still editable in Settings > App name.
- **Nothing about saved data moved** (`js/config.js`, `js/secure.js`, `js/account.js`, `js/core.js`, `sw.js`): every localStorage key, IndexedDB database, Drive file name, backup app id, encryption envelope tag, key-derivation salt, WebAuthn identifier, calendar UID and the service-worker cache name stay exactly as they were, so the saved portfolio, the lock, the Upstox key and the encrypted Drive copy keep working. A stored setting that still holds the old default name is shown as MarketPulse Pro without rewriting it.
- **Top bar fits the longer name** (`css/layout-dial.css`): under 400 px the top-bar title drops to 15 px so MarketPulse Pro shows in full instead of being cut to "MarketPulse ...".
- **Made-up examples** (`tests/`): the personal holdings statement fixture is gone and that parser test builds its own three-row statement; the example people, emails, folio and account numbers are synthetic.
- Tests: `tests/mv639.test.js` (version 6.39 sync, the new name everywhere it is shown, every compatibility identifier unchanged, the old default name still mapping to the new one, the top-bar rule).

## New in 6.37
- **Strict CSP without `'unsafe-inline'` in `script-src`** (`index.html`, `js/boot-pre.js`, `js/boot-cover.js`, `sw.js`): moved the startup inline scripts into precached external files so `script-src` allows only `'self'` and `https://accounts.google.com`.
- **600,000 PBKDF2 rounds** (`js/secure.js`, `js/app/upstox.js`, `js/app/settings.js`): new passwords, key vaults, Upstox passcode locks and encrypted backups use 600,000 PBKDF2-SHA256 iterations, while existing 310,000-round records continue to open via their stored `iter`.
- **Easier menu & sharper theme polish** (`css/kits-6-37.css`): clearer active indicators, indented sub-menu guide lines, sub-item count badges on expand toggles, tabular numerals across financial metrics, and smoother card/topbar/navigation polish.
- **Housekeeping**: removed stale `REVIEW-2.18.0.md`.
- Tests: `tests/mv637.test.js` (strict CSP, zero inline scripts, `SHELL` precache, 600k PBKDF2 + 310k backward compatibility, `css/kits-6-37.css`, version 6.37 sync).

## New in 6.36
- **Content-Security-Policy** (`index.html`): `<meta http-equiv="Content-Security-Policy">` restricts scripts to `'self'`, `'unsafe-inline'` (for the startup inline blocks), and `https://accounts.google.com`, blocks `object-src 'none'`, restricts `base-uri 'self'` and `form-action 'self'`, and allows only Google Sign-In/Drive/Gmail, Upstox, MFAPI, Yahoo Finance, NSE/BSE, Screener, NCDEX, IBJA, Google News, Dropbox, and configured relays (`*.workers.dev`, `r.jina.ai`, `api.rss2json.com`, `api.allorigins.win`) in `connect-src`.
- **Sandboxed PDF preview** (`viewDoc()` in `js/app/profiles.js`): uploaded PDFs preview inside `<iframe class="doc-frame" sandbox="allow-same-origin" ...>` so scripts inside a PDF viewer frame cannot execute.
- **Lock-screen attempt cool-down** (`lockCooldownSec()`, `lockThrottle()`, `lockStartWait()` in `js/app/lock.js` and `showLogin()` in `js/app/account.js`): repeated wrong PIN, key-vault/backup passphrase, or account password attempts trigger an escalating wait (1 s, 2 s, 4 s, 8 s, 16 s, 32 s, capped at 60 s) persisted in `localStorage` and cleared on unlock.
- **Self-contained stock-list build test** (`tests/mv633.test.js`): generates its own temporary gzipped sample master in `/tmp/t/` and restores `data/stock-list.json` afterwards.
- Tests: `tests/mv636.test.js` (CSP directives and hosts, PDF iframe sandbox, escalating cool-down and reset, version 6.36 sync).

## New in 6.35
- **The app's language has one default and one owner** (`appLang()` in `js/app/common.js`, the default settings and `migrate()` in `js/core.js`): `lang` was never part of the app's default settings, and `appLang()` treated "no choice" as Hindi. Every device that had never opened Settings > Language therefore rendered the lines that follow the setting (the movers strip, the price-age words, the scan meaning lines, the re-index messages) in Devanagari inside an English app, and the control showed Hindi as the chosen language. The default is now `'en'`, `migrate()` stores the real choice (`'hi'` only when it was explicitly chosen), and `appLang()` returns `'hi'` only for an explicit `'hi'`.
- **The Language control names its own scope** (`js/app/settings.js`): the hint lists the lines that follow the setting and says English is the app's own language, so the control can no longer read as if the whole app is translated.
- **The movers strip shows fallers** (`mvTopRows()` / `mvRowHtml()` in `js/app/movers.js`): the top row is the biggest move of either sign, and when the other sign moved too the biggest of those is shown under it. Every row opens the full list. The list is headed by a count built from the list itself (up / down) and lists biggest move first, signed.
- Tests: `tests/mv635.test.js` (the default and the migration, `appLang()` in both directions, no Devanagari anywhere in English mode, the Hindi lines still rendering in Hindi mode, no `bi()` call with its arguments swapped, the two rows in the strip, the other sign picked, the list count).

## New in 6.34
- **The movers strip fills itself on a cold open** (`mvWarmUp()` / `mvSeedFromCandles()` in `js/app/movers.js`, `candles()` in `js/app/upstox.js`): for the holdings on the screen only, one request per stock to Upstox Intraday Candle V3 (`/v3/historical-candle/intraday/{key}/minutes/1`), once per app open, never on a refresh cycle, and not at all when the strip is off screen or the market is shut. The exchange's own bar at a minute the app had recorded replaces that point rather than joining it, so nothing is counted twice; yesterday's bars are dropped so the tape never crosses the overnight break; and a candle is never compared with a Yahoo sample inside one window, because a window only ever compares two points from the same source. A refused token or a rate limit stops the warm-up at once (no retry loop) and the card names which it was.
- **The 5 / 10 min chips work on the first tap** (`document`-level handler in `js/app/movers.js`, `mvWire()` called from the render in `js/app/home.js`): the handler used to be attached inside the indices refresh, so on a cold open the chips had no handler at all. The chosen window is remembered in `mv_win`, and when both windows are empty the card says both are empty and names the window on screen, so the two states can never read the same.
- Tests: `tests/mv634.test.js` (the chips, the stored window, the empty text in both languages, candle seeding and its overlap, day and gap rules, the once-per-open cap, the token and rate-limit stops, the wiring).

## New in 6.33
- **The whole NSE and BSE share list inside the app** (`js/stocklist.js`, `data/stock-list.json`): 6,054 companies built from the instrument master Upstox publishes for API users (a public file, so no token is used and no exchange site is scraped). Each row carries the NSE symbol, BSE scrip code, BSE ticker, ISIN and company name; the instrument key the price feed needs is derived from the ISIN (`NSE_EQ|ISIN`, `BSE_EQ|ISIN`) rather than stored. Search reads this list from the phone, so it never waits for the network.
- **Refresh that cannot break search** (`StockList.refresh()` / `maybeWeekly()`): the shipped copy answers first; a newer copy written by a refresh is read on every later open; a refresh runs once a week in the background and again the moment a search finds nothing, at most once every ten minutes. A refresh that fails changes nothing, the copy that works stays, and a damaged stored copy is ignored. The list loads 2.5 s after the first screen, so it adds nothing to the time the app takes to open.
- **Re-index finds recent listings** (`js/app/settings.js`): the re-index asks the new list before the older bundled map, so ENCUBE now gains ISIN INE302V01026 and BSE code 545047 instead of staying blank.
- **A search that finds nothing says so and refreshes** (`bindSearch()` in `js/app/common.js`, the stock search in `js/app/forms.js`): the note "Nothing in the stored list - refreshing it now" is shown instead of a bare "No results", and the results are painted when the refresh lands.
- Build tool: `tools/build-stock-list.mjs` rebuilds `data/stock-list.json` from the master (`node tools/build-stock-list.mjs [complete.json.gz]`).
- Tests: `tests/mv633.test.js` (search ranking, ISIN and BSE code lookup, the weekly gate, the ten-minute gate, a failed refresh keeping the working list, the shipped file's coverage and size).

## New in 6.32
- **Data audit, and two defects it found** (`stockMetrics()` in `js/core.js`): `priceSource` now reads `stale` for any price that does not belong to the current session (`q.stale || !quoteIsCurrent(q, now)`), because `live` used to mean only "the last refresh did not fail"; and a holding with no shares reports `dayWhy: 'noQty'` instead of blaming a missing previous close. `dayWhyHtml()` in `js/app/shell.js` has the line for it in both languages.
- **Re-index holdings** (`reindexHoldings()` in `js/datacheck.js`, `reindexNow()` and the button in the backup sheet in `js/app/settings.js`): resolves each stock's NSE symbol, exchange, company name, ISIN, BSE code, BSE symbol and sector from the bundled NSE / BSE list and `js/sectors.js`. Blanks are filled, anything already filled is untouched, a name that is only the ticker is replaced, and a field the list does not know stays empty and is listed with its reason. Idempotent: a second run changes nothing.
- Tests: `tests/mv632.test.js` (every holding type through the metrics, totals that must equal the rows they show, the re-index rules).

## New in 6.31
- **A short holding's value is its market value** (`holdersHtml()` in `js/app/detail.js`): the card read `g.value`, which for a short row is its P&L by design (that is what a short contributes to net worth), so 22 shares sold at 657 and now 940.65 printed `-6,240` as the total value. It now prints `Market value` = `g.mv + g.shortMv` (20,694.30 for that holding), and a group holding both a long and a short row adds a separate `Counts in net worth` line with `g.value`. The per-row `Value` column no longer carries the wrong `exposure` note, and the total row shows market value too.
- **Today's change comes from the previous close or says why not** (`dayWhy` / `dayRawPct` in `stockMetrics()` in `js/core.js`, `dayMoveHtml()` / `dayWhyHtml()` in `js/app/shell.js`, used by the stock detail header and the group price line): the number is `price - prevClose` of the same session and nothing else; `noPrev`, `notToday`, `noQuote`, `noPrice` and `big` each have a line in English and Hindi, and the entry price is never a stand-in. A move past the 25% safety limit (`big`) is now named with its percentage and left out of the day total instead of disappearing, and a group whose rows all have an unknown day move shows `—` for Today P&L rather than `0`. His ENCUBE row was right: the exchange's previous close for that scrip was 657.00 (its listing day).
- **No P&L without an average price** (`preview()` in `js/app/forms.js`): the add form's footer reads `Invested` / `Exposure` and `P&L` only when quantity and average price are both there; an empty average box says what to enter instead of valuing the holding at zero cost.
- **The company name is never the ticker** (`cleanCoName()` in `js/core.js`, `parseYahooChart()` / `parseYahooSearch()` and the form's pick handler): `ENCUBE.NS` no longer lands in the name box; with no real name the box stays empty.
- **A second buy blends into the holding you already have** (`blendTarget()` / `sepLot` / the save path in `js/app/forms.js`): same folder, symbol, exchange and side joins that holding at `(q1*p1 + q2*p2) / (q1+q2)`, the form shows the resulting quantity and average before saving, `Keep as a separate lot` keeps two rows, and the card and the list show the weighted average. A short-only group now shows `Avg sell price (weighted)` instead of a dash.
- **Search answers from the app's own list first** (`bindSearch()` in `js/app/common.js` gained `push(items, note)`, the stock search in `js/app/forms.js`): the NSE / BSE list (the same list that supplies Upstox its instrument keys) paints at once, Yahoo fills in behind it with its own note, and a slow or failed Yahoo never holds the list back.
- Tests: `tests/mv631.test.js`.

## New in 6.30
- **Screener screen** (`js/app/screener.js`, `Upstox.fundamentals()` in `js/app/upstox.js`, menu entry under Market): his two screener.in formulas (14 and 19 conditions) plus one of ours ("MarketPulse Pro pick", ranked), run over his own holdings from the free Upstox company fundamentals suite (income statement yearly and quarterly, balance sheet, cash flow, key ratios, share holdings) with the same Analytics Token. Three states per condition - `pass`, `fail`, `na` - and `na` is a dash that never counts as a pass and is never hidden, with the reason in words. `approx` marks the two conditions that use our own arithmetic (market cap from net profit / EPS, debt/equity from all liabilities) so they are never shown as screener.in's number. The header line `scrCoverageLine()` is derived from the condition table, not typed: 22 of 33 checks ran, 4 approximate, 7 not available. Nothing is scraped and no paid feed is used.
- **Navigate sheet group rows are switches, not doors** (`navSheetHtml()` / `openNavSheet()` / `menuSubsApply()` in `js/app/nav.js`, his 9:31am screenshot): a row with screens under it only opens and closes them, and the group's own screen is the first tile inside it (`SELF_TILE` for all four groups). One tap, one action; an explicit close now also wins over "the current screen is inside this group".
- **Movers strip** (`js/app/movers.js`, `mvTapeRecord()` called from `gotPrice()`, strip above `indicesCard()` in `js/app/home.js`): the biggest move among his holdings over the last 5 minutes, or 10 with a tap, with the from-price, the to-price and the percentage. The tape is the app's own collected prices in `localStorage` (`mv_px_tape_v1`, 75 minutes, 240 points per stock, written at most every 30 s). A window with no point near its start shows nothing for that stock and says so in words; it is never filled with zero.
- Tests: `tests/mv630.test.js`.

## New in 6.29
- **The round pull tab is a breathing star** (`css/app.css` `.sp-tab` + `spBreathe`, `spPulseOn()` / `body.sp-pulse` / the `sp-scrolling` fade in `js/app/nav.js`): drawn with `clip-path`, no emoji and no round background, so the size can animate smoothly on every phone. Stops breathing while the panel is open, sits still under `prefers-reduced-motion`, fades while scrolling. Settings > Side panel gets a **Breathing star** switch; **Show side panel** off removes it entirely. The edge-swipe gesture on the tab is gone, so a swipe near the star belongs to the page.
- Tests: `tests/mv629.test.js`.

## New in 6.28
- **The indices come from Upstox** (`UPX_IDX` + `upxIndexSync()` in `js/app/prices.js`, `Market.setQuote` and the `store()` guard in `js/market.js`, the merge in `loadIndices()` and the source line in `indicesInner()` in `js/app/home.js`): NSE indices through `NSE_INDEX|...` and SENSEX through `BSE_INDEX|SENSEX`, every key taken from Upstox's published instrument master. The Home strip, the ticker and the hero cube read one price per index. A tile older than the chosen interval is marked `idx-old`; an index with no Upstox key keeps Yahoo and is named in the line under the strip.
- Tests: `tests/mv628.test.js`.

## New in 6.27
- **Upcoming events rows open in place** (`eventHtml()` / `eventExtra()` / `eventCompany()` in `js/app/home.js`, his 8:48am message): same state map and same delegated handler as the Insights rows (`INS_OPEN`, keys namespaced `ev:`), panel built only from fields the feed carries (company from his own holding, event type, full date, record date, dividend per share, the full `text`, and which NSE feed it came from). A row with nothing beyond its own line renders flat with no chevron and no handler, so nothing opens onto a repeat of itself. Past events still leave the list (`upcomingEvents()` unchanged).
- Tests: `tests/mv627.test.js`.

## New in 6.26
- **The refresh intervals are his four: 1, 3, 5 and 30 minutes** (`RF_CHOICES` / `refreshMinutes()` in `js/app.js`, his instruction of 10 Dec 8:19am). Default is 1 minute during market hours; any stored value that is not one of the four (the old `normal`/`fast`/`fastest`) reads as 1 minute. `quoteTtl()` = the chosen interval in market hours, 15 min when closed, and the installed app keeps its own 60 s, which is now the web default too, so phone and laptop match. A closed market never polls: the automatic tick in `js/app/boot.js` only runs while the exchange is open. The tick runs every 15 s (was 30 s) and each fetch is still gated on the chosen interval. The 1-day chart keeps its own 60 s cache (`webTtl`) whatever the setting.
- **Every price states its own age, and the Old line follows his interval** (`priceStamp()` / `pxAge()` / `pxOldMs()` / `pxSlow()` in `js/app/prices.js`): `Upstox · 8:11 AM · 5 min old` in both languages; past the chosen interval the stamp is prefixed `Old price ·` in the warning colour (`.px-stamp.old`), and at 5/30 minutes the age is set in the heavy weight (`.px-stamp.slow`) so a slow choice cannot read as live.
- **Insights rows open in place** (`insights()` in `js/analytics.js` now returns `key` + `rows` per insight, `insightHtml()` / `insWire()` / `INS_OPEN` / `INS_CAP` in `js/app/home.js`): each row's count is built from the same array the list renders, ordered worst-first for the down rows and biggest-first for the value rows, eight rows then "See all N" with the rest scrolling inside the card, the summary line unchanged while closed, and the open state kept per row for the session.
- **Every price states its own age** (`priceStamp()` and `pxAge()` in `js/app/prices.js`): the stamp under a price is now `Upstox · 3:41 PM · 4 min old`, in both languages, and a price older than `PX_OLD_MS` (60 s) while the market is open is prefixed `Old price ·` in the warning colour (`.px-stamp.old`). Shown on the holding row, the holdings table LTP column and the stock detail. A previous-day price still keeps its own date instead of passing for today's.
- **The footer says the same thing** (`priceFresh()` in `js/app/shell.js`): `ageText()` delegates to `pxAge()`, so the row and the card cannot disagree, and the card warns when the newest price is older than a minute during market hours (tap to refresh).
- **Live feed test** (`feedTest()` in `js/app/upstox.js`, button in `js/app/settings.js`): one websocket to Upstox's market data feed with the stored token, one stock subscribed, first binary frame is the proof. No Protobuf decoding. Reports connected and receiving / connected but silent (12 s, noting a closed market) / refused, with the close code. Nothing stored, socket closed before the reply, all text through `redact()`.
- Tests: `tests/mv626.test.js`.

## New in 6.25
- **Scroll position is kept, everywhere.** Amit (10 Dec, 7:54am): coming back from a page jumped to the top.
- Cause 1: the sheet lock was `body.has-sheet { overflow: hidden }`. In Chrome that removes the document scroll box, so the page jumped to 0 the moment a sheet opened. It is now `position: fixed` with `--sheet-lock-top: -Ypx` set by `syncBodyLock()` in `js/app/sheets.js`, and the position is put back (with a reflow first) when the last sheet closes.
- Cause 2: `renderContent()` scrolled to 0 whenever it was not asked to keep the scroll, and the app re-renders on refresh, on return and on tab switch. `js/app/shell.js` now has one mechanism: `scrollViewKey()` (tab + the section inside it + the family scope), `scrollMem`, `boxMem` for the lists that scroll inside their own box (`.cbox-in`, keyed by `data-cbox`), `scrollRestoreTo()` which re-applies the position as the page grows (ResizeObserver plus timed retries, up to ~3.6 s, 9 s for a reload) and stops the moment the user scrolls, and `scrollPersist()` into sessionStorage with `history.scrollRestoration = 'manual'` so a reload comes back to the same place. The screen is always rebuilt from current data first, so the position is restored onto fresh rows.
- `js/app/boot.js` calls `scrollRestoreFromStorage()` before the first `setTab`.
- Tests: `tests/mv625.test.js`.

## New in 6.24
- **Five themes from his five reference pictures**, in the order he sent them: `rosecream` (light), `maroonglass` (dark), `bronzepaper` (light), `navyteal` (dark), `tangerine` (light) - `css/kits-6-24.css`, plus their entries in `THEME_KITS` (`js/app/themes.js`) and `THEMES` (`js/app/shell.js`). Each carries its own palette, card surface, shadow depth, radius, button and chip shapes, and its own chart ramp in `--pal` with `--donut` and `--ring-track`, so the donut, its ring track, the bars and the sparkline follow the theme (the donut reads `--pal` from CSS and sets `Charts.PALETTE` from it).
- **The New themes group holds exactly these five** (`NEW_THEMES` in `js/app/common.js`, his instruction of 10 Dec 7:37am). Everything else is under Older themes.
- **The picker is shorter** (`THEME_HIDDEN` in `js/app/common.js`): sixteen of the oldest flat colour-swap themes are unlisted - Mint, Midnight, Atom, Carbon Lime, Blossom, Cobalt Paper, Harbor, Sakura Pop, Nordic Frost, Monsoon Slate, Coral Teal, Sage Productive, Vision Cream, Terminal, Forest, Ledger Paper. Their CSS and their theme entries stay in the build, so bringing one back is deleting one id from that array; every glass, 3D, neumorphic, dial and 6.10 KPI theme is still listed; and the theme a phone is using is always shown even if it is on the hidden list, so no screen can change on install.
- **Picker previews from each theme's own colours** (`.thp-*` at the end of `css/kits-6-24.css`), two cards to a row on a phone.
- **Charts take the theme ramp everywhere**: `js/charts.js` used to export `Charts.PALETTE` as a snapshot of the default palette taken at load, so the sector donut, the legend dots, the member split and the top-holding bars stayed blue whatever the theme. `Charts.PALETTE` is now a getter over `--pal`, read at the moment a screen asks for it.
- Tests: `tests/mv624.test.js` (the five are listed and previewed in their own colours, `NEW_THEMES` is exactly the five, the sixteen hidden ones are out of the picker but still defined and still styled, the current theme is always listed, ramps differ per theme, version sync).

## New in 6.23
- **The pickers stop saying "downloaded"** (`js/app/cover.js`, `js/app/v5.js`): "Only the cover you choose is downloaded" was untrue and it read as if choosing a cover saves a file. Both sheets now say the choice is remembered on this phone and shown next time, and that nothing is saved to the gallery or the files, in English and in Hindi (`bi()`).
- **The Live ticker sheet says what the strip holds** (`js/market.js`): the strip carries the indices and commodities ticked in that sheet plus anything on the watch list; his holdings are not in it. The sheet now states that in one line, with the watch-list count, so the strip cannot read as if something is missing.
- **A row he does not care about can be hidden** (`showUpstoxMisses()` in `js/app/prices.js`, `S.pxHide`): each row in Settings › Upstox prices has a Hide button, hidden rows are remembered on the device, and one tap on "Show N hidden rows" brings them all back. No holding is ever deleted or changed by hiding.

## New in 6.22
- **One price state, so the card cannot contradict itself** (`priceSourceStatus()`, `clearUpstoxError()`, `tokSet()` in `js/app/upstox.js`): a failed Upstox attempt used to leave its message behind. The token door opens about a second after a refresh starts, so the first call ran without the key, recorded "The Upstox passcode has not been entered yet", and that line stayed on the card after the unlock had already succeeded. It is now cleared the moment the token reaches memory, cleared again at the start of every attempt, and no verdict is shown while a call is in flight.
- **The footer reports the age of the prices, not the refresh** (`priceNewest()`, `priceFresh()`, `fmtClock()`, `ageText()` in `js/app/shell.js`): "Prices: 317 Upstox · 36 Yahoo" used to be followed by the refresh time, which read as if those prices had arrived then. It now ends with "newest price 10:41 pm (12 min old)", and when the newest price is from an earlier day the card itself carries a line: "🕘 Prices are from 8 Dec, not today: newest price 8 Dec, 3:30 pm (1 d old) · tap to refresh" (`data-act="refreshnow"`).
- **The loading counter always ends with the refresh** (`quoteProgress`, `refreshAll()` in `js/app/prices.js`): it was only cleared on the happy path, so a failed or interrupted refresh left "Loading prices 0 / 62" on screen for good. It is now cleared on success, on failure and by a 75 s watchdog, and the line is not drawn from a counter older than two minutes.
- **"tap to retry" does something visible** (`retryUpstox()` in `js/app/prices.js`): it opens the token door if the token is locked, otherwise clears the line, says it is trying, forces the Upstox call (`upstoxDue(only, force)`, ttl 0) and then reports how many stocks it priced or the new reason.

## New in 6.21
- **Every unpriced holding is explained, and five of them now price.** The 63 identifiers Amit pasted were checked against the live NSE list (`EQUITY_L.csv`, 3 Dec 2026), the BSE list the app carries (bhavcopy, 3 Dec 2026), the Upstox instruments master (both segments, every instrument type) and Yahoo. 58 of the 63 get no price from any public source: 11 of them are on BSE's compulsory-delisting (dissemination board) list with their delisting dates (Arnav Corporation 13 Jul 2022, B. Nanji Enterprises 20 Jun 2023, Bellary Steels & Alloys 5 Mar 2018, Heatshrink Technologies 17 Aug 2016, IKF Technologies 20 Jun 2023, Kingfisher Airlines 11 May 2018, Kyra Landscapes 4 Jul 2018, Lumax Automotive Systems 11 May 2018, PAL Credit & Capital 23 Nov 2023, Silverton Spinners 4 Jul 2018, Synergy Cosmetics (Exim) 4 Jul 2018); the remaining 23 have no quote from NSE, BSE, the Upstox instrument master or Yahoo, and no listing I can find, so the app keeps saying there is no price and does not name a company it cannot prove. Their rows keep saying "no price today" with the identifier and reason, never an old number.
- **Renamed and short-name tickers resolve through the ISIN** (`js/app/symalias.js`, `aliasOf()` in `js/core.js`): a statement import can carry a symbol that today's lists no longer have. A short, hand-checked table maps the four live ones to their ISIN and Yahoo symbol, and both `listedInfo()` and `yahooSymbol()` consult it, so the Upstox key (`NSE_EQ|ISIN`) and the fallback ticker stay right: `WELSPUNIND` → Welspun Living (renamed, ISIN unchanged, `INE192B01031`), `UNIINF` → `UNIINFO` (`INE481Z01011`), `NIFTYAXIS` → Axis Nifty 50 ETF (`INF846K01W98`), `ICICISILVE` → ICICI Prudential Silver ETF (`INF109KC1Y56`). Nothing is matched on a name that merely looks similar; an identifier that is not in the table and not in the lists stays unresolved on purpose.
- **Upstox replies are matched however the scrip is named in them** (`picker()` in `js/app/upstox.js`): a quote used to be accepted only when `instrument_token` came back as the pipe form `NSE_EQ|INE182D01020`, so a scrip answered in the reply's own key form (`NSE_EQ:MARATHON`) was silently dropped and reported as having no price. Both forms and the symbol form are now matched, and a stock that a long reply left out is asked for once more on its own (a single `ltp` request) before the app says Upstox has no quote for it.
- **The unpriced list is kept on the device** (`S.pxMiss`, `logMiss()` / `upstoxMisses()` in `js/app/prices.js`): Settings › Upstox prices now shows each unpriced holding with its ISIN, name and reason, survives a reload, and its copy button produces `symbol | ISIN | name | reason` per line, so the same list can be produced again without another round trip through him.
- **Nothing in the app writes a picture into the phone's gallery** (`css/layout-dial.css`, `js/app/boot.js`): every picture in the app is decoration, so none of them takes a press any more (`pointer-events: none`, `-webkit-touch-callout: none`, `-webkit-user-drag: none` on `img`) and the `contextmenu` / `dragstart` of a picture or its `picture` wrapper is refused in the capture phase. A press held on the logo, the app icon, the opening cover or a background used to open the browser's own "Download image" menu, and that is the only way a copy of those files can reach the gallery: no code path in the app writes an image file at all (`cover.js` keeps a chosen photo in `localStorage` only; the cover and background pickers only set a key; nothing calls `canvas.toBlob`, `showSaveFilePicker` or an anchor with `download` for a picture). Every save or share the app does offer is a labelled button in both languages (`bi('…', '… सहेजें')`) in `downloads.js`, `profiles.js`, `scans.js`, `acctui.js`, `reminders.js`, `shell.js` and `settings.js`.
- Tests: `tests/mv621.test.js` (alias resolution by symbol and by ISIN, the two live alias ISINs, reply matching in all three key forms, the second-chance request, the durable miss log, the identifier in every reason, no picture takes a press, the only three places the app writes a file are labelled saves, every save control is bilingual, version sync).

### Also in 6.20
- **Right-edge handle fixed**: on a phone the side-panel pull tab was a 6 px hairline flush against the right edge (theme-kit CSS), which read as a card cut off by the screen. It is now a visible handle with a gap from the edge, fully inside the viewport, with the same 48 px touch target; the shortcut rail behind it is unchanged (`css/layout-dial.css`).
- **The ticker explains itself when the phone asks for reduced motion** (`js/market.js`, `css/themes2.css`): the marquee was silently frozen whenever `prefers-reduced-motion: reduce` matched (Android's "Remove animations" or Battery saver), which reads as a broken strip. It still respects that setting by default, but Settings > Live ticker now says why it is still and offers "Scroll the ticker even so" (`cfg.marqueeForce`, `html.mq-force` lifts the CSS override), and the strip stays draggable by hand either way.
- **Upstox asks on both segments** (`keysFor()` in `js/app/upstox.js`): a holding was queried only as `NSE_EQ|ISIN`, so a scrip that trades only on BSE (or whose NSE line is suspended) came back empty and was counted as "without a price". Every stock with an ISIN is now requested on `NSE_EQ` and `BSE_EQ` in the same call, whichever returns a quote wins, and `upstoxMisses()` (`js/app/prices.js`) keeps a reason per symbol: no ISIN and no match in the app's list, or "Upstox has no quote for this scrip on NSE or BSE". Settings › Upstox prices shows "🔎 Which N had no price, and why" with the list and a copy button.
- **The footer tells the truth about Upstox**: `priceMixText()` in `js/app/shell.js` counted every quote that was not NSE/BSE as Yahoo, so Upstox prices would have been reported as "N Yahoo" while the rows said Upstox. Upstox now has its own count. `priceSourceStatus()` in `js/app/prices.js` feeds two footer lines: "🔓 Upstox token locked: tap to open it" when a token is saved but not unlocked, and "⚠️ Upstox gave no prices: <reason> · tap to retry" when it ran and priced nothing (the reason passes through `Upstox.redact()`, so no token can appear there).

### Also in 6.19
- **Upstox price source** (`js/app/upstox.js`): the free, read-only Upstox **Analytics Token** (generated once at account.upstox.com/developer/apps, valid for a year) prices the whole portfolio in one request per refresh, with the public Yahoo route kept as the fallback. Upstox keys a quote by **ISIN** (`NSE_EQ|INE002A01018`), so a renamed or demerged stock keeps its price; the Yahoo symbol route breaks on both (TATAMOTORS.NS returns nothing since the demerger). The order lives in one place: `PRICE_SOURCE_ORDER` in `js/app/prices.js`, with Auto / Upstox only / Yahoo only in Settings › API keys & live data.
- **The token never leaves the device**: it is pasted into the app and encrypted with a passcode he sets (PBKDF2-SHA256, 310 000 rounds, random per-install salt, AES-GCM-256 with a fresh IV) into its **own storage key** `fp_upstox_lock_v1`, which holds only `{v, kdf, iter, salt, iv, ct}`. It is outside the settings blob and the backup object, so it is **not** part of the vault record, a backup, an export or a sync file; the passcode itself is never stored. It is sent only to `api.upstox.com` in an `Authorization` header (never in a URL), never logged, and every message passes through `Upstox.redact()`.
- **Honest price lines**: under each price the app shows the source and the time the price arrived, in the app's language (`अपडेट 3:29 pm` / `updated 3:29 pm`). A price from an earlier session is labelled `not today` with its own date, and a stock that got no price says `No price today` / `आज भाव नहीं आया` with the reason in its tooltip — an old number is never shown as today's, and a fallback source is always named.
- Tests: `tests/mv619.test.js` (source order in one place, ISIN keys, token never in a backup/log/URL, redaction, bilingual price line, version sync).

### Also in 6.18
- **Theme picker previews for the six 6.10 themes** (`css/kits-6-10.css`): Onyx Gold, Slate Navy, Dusk Sunset, Harbor Beige, Prism and Meadow Coral had no `.thp-*` preview rules, so in Settings › Theme their cards showed only the name and the description over an empty box. Each now draws the same mini mockup as every other theme (page colour, top bar, a card in its own KPI gradient, two text lines, an accent swatch). The other 59 themes were already drawing theirs; nothing else changed.
- Tests: `tests/mv618.test.js` fails if any theme in `THEME_KITS` has no preview rule (background on `.thp-m` and on its card), which is the check that was missing when 6.10 shipped six themes without previews.

## New in 6.17
- **No Roman-script Hindi (Hinglish) anywhere.** The one-line meaning under each scan (added in 6.13) was written in Hinglish; it is now written twice, in plain English (`Scans.HINTS_EN`) and in proper Hindi in Devanagari (`Scans.HINTS_HI`) in `js/scans.js`. `Scans.hint(id, lang)` returns the line for the chosen language.
- **Language / भाषा setting** (Settings › Behaviour, `S.settings.lang`, `appLang()` / `setAppLang()` in `js/app/common.js`): हिंदी (default, Devanagari) or English. The scan meaning line follows it; every other screen is already in English. Saved on the device with the other appearance choices (`saveUi`), never Roman-script Hindi in either language.
- **Devanagari font for the Hindi line** (`.scn-hint[lang="hi"]` in `css/app.css`): the bundled Noto Sans Devanagari / Mukta fonts, no italic, so the Hindi line reads the same offline on every phone.
- Tests: `tests/mv617.test.js` (both languages for every scan, Devanagari only in the Hindi lines, no Hinglish words left in the app's user-visible strings, settings wiring, version sync); `tests/scans.test.js` hint check updated.

## New in 6.16
- **Round index boxes** (css/layout-dial.css, Ice Squircle theme): the Sensex and Nifty 50 tiles under the Today card on Home are now round: a dark circle with a ring around it. The change stays green for a gain and red for a loss. Other themes are unchanged.

## New in 6.15
- **Explicit Reports tile** (`SELF_TILE` in `navSheetHtml`, js/app/nav.js): the Analytics group in the Navigate sheet now shows a first tile named "Reports" (with the Reports icon) that opens the Reports screen (52-week, movers, volume, ...). The group row itself still opens the same screen; the word "Reports" now appears literally in the simple menu.
- Tests: tests/navreach.test.js also checks the simple sheet names Reports explicitly.

## New in 6.14
- **Simple menu fix** (`navSheetHtml` in js/app/nav.js): in the Navigate sheet, a group row (My Portfolio, Market, Analytics) now opens its own screen, and the small chevron beside it opens or closes the screens under it, same split as the drawer. Before, the row only expanded, so Holdings, Market and Reports (52-week, movers, volume, ...) had no route from the sheet in simple mode.
- **Visible tap cue on breadth numbers** (`.scn-go` in css/app.css): Advances, Declines, 52-week highs / lows and the above-average bars show a › so it is clear they open their stock lists.
- **Top bar titles** (js/app/shell.js): the Breadth and Scans screens show "Market breadth" / "Scans" instead of falling back to the app name.
- Tests: new tests/navreach.test.js fails if any screen reachable in the full menu is unreachable in the simple menu (drawer, Navigate sheet) or loses its top bar title.

## New in 6.13
- **Meaning line under every scan** (`Scans.HINTS`, shown on the scan result screen): one plain line saying what the scan tells you. (Written in Hinglish in 6.13; 6.17 replaced it with proper Hindi in Devanagari and plain English.)
- **Green / red row tint by day move** (`scnTint` in js/app/scans.js): scan result and breadth stock rows take a soft gain / loss background scaled by the day % change, capped at 18% so text stays readable in every theme.
- **Tappable breadth numbers** (`Scans.breadthRows`, same rules as `breadth()`): Advances, Declines, 52-week highs / lows and the three above-average bars open their stock list with price, day %, tinted rows and CSV export, and back to breadth.
- **Phone back button** (js/app/sheets.js): back closes the open sheet or menu first, then steps back inside the screen (scan result > scan list, breadth list > breadth), then to the previous screen, then Home. On Home the first press shows "Press back again to exit"; only the second press asks to exit. One press never leaves the app.
- **Suggestions wording** (js/app/common.js): when a fresh bullish pattern shows inside a longer downtrend, a note explains the verdict looks at weeks to months while patterns look at days.
- **Null-close hardening** (`Scans.features`): a trailing placeholder bar whose close is still null (feed has not finalised it) is dropped, not shown as NaN.
- Tests: 4 new checks in tests/scans.test.js.

## New in 6.12
- **Grouped menu for older installs too** (one-time migration in js/app/nav.js): saved settings that still had the full flat menu move to the simple grouped menu, so the Navigate sheet and drawer show the 6.10 groups on every device. Settings > Behaviour > Simple menu can still switch back to the full menu afterwards.

## New in 6.11
- **Grouped Navigate sheet** (`navSheetHtml` in js/app/nav.js): the sheet from the red centre button now follows the simple menu groups. Home, My Portfolio, Market, Analytics, Alerts, Add data and Settings show as full-width rows; a group's screens (Stocks, Funds, Scans, ...) open in place as a 2-column tile grid, sharing the open/close state with the drawer menu. Full menu mode keeps the flat grid. Styles in css/app.css (`.nav-route-grouped`, `.nrg-subs`).

## New in 6.10
- **Six new looks** from Amit's reference screens (`css/kits-6-10.css`, registered in `THEMES` / `THEME_KITS` / `NEW_THEMES`): Onyx Gold, Slate Navy, Dusk Sunset, Harbor Beige, Prism and Meadow Coral. They replace Mocha, Gadget, Dracula, Sand, Violet night and Sunset (`THEME_REPLACED`): anyone on an old look gets its replacement automatically. Bottom pill navigation, KPI gradient cards with progress bars, no number wrapping in the stat rail. Gain green / loss red and the no-blur fallback are kept.
- **Grouped simple menu** (`MENU_SIMPLE` / `MENU_SUBS` in js/app/nav.js): Home, My Portfolio (stocks, funds, FDs, SGBs, bonds, family, profiles, documents), Market (breadth, scans, signals, fundamentals, news), Analytics (analysis, downloads), plus Alerts, Add data and Settings. Detail sits one tap inside each group.
- **Scans screen** (`js/scans.js`, `js/app/scans.js`, lazy group `scans`): 43 rule-based price, technical and volume scans in groups with counts, over your stocks or the Nifty 100, with per-scan result tables, a Lean column and CSV export. One pass computes per-stock features (SMAs, RSI, 52-week range, returns, volume ratio), then every scan reads them. Fundamental, F&O, delivery and score scans are not offered: no reliable free source.
- **Market Breadth screen** (same files): advances / declines, 52-week highs and lows, share of stocks above the 20 / 50 / 200-day average, a market mood gauge and a 30-session advance-decline line. It describes the chosen list, not the whole market.
- **Nifty gauge and goal ring on Home** (`mvnExtrasHtml` in js/app/home.js, shown for the six new themes via `.card.mvn`): a semicircle Nifty 50 dial from the last session quote (fails soft when no Nifty quote is available) and a ring for the first savings goal against family net worth.
- Tests: `tests/scans.test.js` (13 checks incl. a 500-stock speed pass); `tests/mv421.test.js` and `tests/themecolors.test.js` updated for the new menu and version.

## New in 4.29
- Lean is now safe: when a stock has no candle for the latest session, or no trend check, the Lean column says Watch (data old / no trend) with the last candle date, never Buy, Accumulate or Sell.
- Dividend calendar: which of your stocks go ex-dividend in the next 90 days, with the amount you should get (Home card and Settings).
- Portfolio health: warns when one stock is over 15% of everything you hold, one sector over 30% of your stocks, or one asset class over 70% (Home card and Settings).
- Target and stop-loss alerts: each alert is now a Target, a Stop-loss or a plain price alert, with quick fill buttons (+10%, +20%, -5%, -10%) from today's price; the alert message says which one was hit.
- Backup reminder: Home reminds you when no backup was saved for 30 days. Backup, restore, PIN and fingerprint lock are unchanged.
- Monthly report PDF to share: Downloads > Reports > Monthly report (net worth, asset mix, biggest holdings, spread warnings, dividends coming, no IDs).
- Opening cover picker (Settings > Look & feel): the original, five royal gold low-poly covers, or your own photo. Only the chosen cover is downloaded.
- Speed: below-the-fold Home cards render on demand, the most used screens load quietly in the background after start-up, new features load only when opened.
- Files: `js/health.js` (pure, tested), `js/app/plus.js`, `js/app/cover.js` (lazy groups `plus`, `cover` in js/app/lazy.js); `img/cover-royal-v1..v5(-wide).jpg/.webp` and `img/cover-thumb-*.webp`. Cover choice is stored on the device (`fp_cover`, `fp_cover_p`, `fp_cover_w`).

## New in 4.28
- **Sleeker edge panel** (styles appended to css/kits-4-21.css): the 4.27 panel slimmed down - 34px icons in a narrower glass strip (46px slots, tighter gaps and padding), smaller page cards, sparklines and dots, a thinner and quieter edge handle, and a more translucent, finer-blurred glass finish. Pages, swipe gestures, edit mode and settings are unchanged.

## New in 4.27
- **Buy / Sell leans on signal cards**: every signal table (chart patterns, candlesticks, RSI, trend & volume, one-day strategies) has a Lean column: Buy / Accumulate / Hold / Reduce / Sell / Avoid / Watch, from the signal's bias, whether you hold the stock and the trend check (`sigLean` in js/app/signals.js), with the reason under the badge. Rule of thumb, not investment advice.
- **Edge panel pages**: the side panel now has four swipeable pages (`.sp-page`, swipe or tap the dots): Shortcuts, Top 5 (biggest held stocks with a 40-day mini chart from the on-device candle store), Today (value, day and total P&L, best / worst stock) and Alerts (hit price alerts, newest pattern alerts). Slow slide animation, reduced-motion respected.

## New in 4.26
- **Edge panel** (Samsung Edge style): thin glowing handle (`.sp-tab`) on the right edge; tap or swipe left opens a slim glass strip of small round shortcut buttons (`.sp-rail`, 0.65 s glide, 70 ms stagger); swipe right, outside tap or Esc closes (0.5 s). On by default on first run with five shortcuts (`SP_DEFAULTS` in js/app/nav.js); a later Off is kept. Styles at the end of css/kits-4-21.css.

## New in 4.25
- **Expand indicator**: arrows replaced by a glowing dot that opens into a ring (`.nav-chev`, `.cz-chev`, css/kits-4-21.css); reduced-motion respected.
- **Candles**: 12 more in `Signals.CANDLES` (harami, tweezer, inverted hammer / hanging man, marubozu, three inside, plus neutral doji and spinning top); hammer / hanging man and shooting star / inverted hammer split by the 5-session trend. **Weekly candles** (`Signals.weeklyCandles`, family `wkcandle`).
- **Trend & volume signals** (`Signals.indSignals`, family `ind`): golden / death cross, MACD cross, 20-day volume breakout, 52-week breakout.
- **Track record** (`Signals.candleHistory`, `tallyHistory`): what each candle did 5 sessions later over the stored daily bars; shown in the candle help and on the stock page.
- **Pattern alerts** (`checkPatternAlerts()` in `js/app/alerts.js`, `S.settings.patAlerts / patSeen / patLog`): new signals on held stocks after every Signals scan.
- **Stock page candle chart** (`fillCandleCard`, `candleSvg` in `js/app/detail.js`): 60 daily candles, 20 / 50-day lines, current pattern band, earlier patterns marked.
- **Export**: every report table gets CSV / Excel buttons (`addTableExports` in `js/app/shell.js`).

## New in 4.24
- **Compact / Detail view** (`S.settings.viewMode`, `applyViewMode()` in `js/app/nav.js`, called from `renderContent`): in Compact (default) cards taller than 240px whose first child is an h3 fold to their heading; tap to open (state in `czOpen`, kept across renders). View bar at the top of every screen: Compact / Detail, Open all / Fold all; also Settings > Behaviour > Compact view. Sub menus stay closed until the arrow is tapped.

## New in 4.23
- Simple menu **sub menus** (`MENU_SUBS`, `menuSubsApply()` in `js/app/nav.js`): no screen is hidden any more. Sub items sit under Shares, My money, Reports and Add data with an arrow to open / close (state in localStorage `mv_menu_open`; opens itself when you are on a sub screen). Full menu restores the original order.

## New in 4.22
- Simple menu adds **Charts & patterns** (`signals`) and **P/E & ratios** (`fundamentals`) to `MENU_SIMPLE`; 12 entries, both one tap from the menu.

## New in 4.21
- **Simple menu** (`S.settings.menuMode`, `MENU_SIMPLE` in `js/app/nav.js`): the drawer, navigate sheet and FAB menu show 10 plain-word destinations by default; "Simple menu" off in Settings > Behaviour restores the full menu.
- **Price alerts** (`js/app/alerts.js`, data in `S.alerts`): above / below targets per stock, checked in `checkPriceAlerts()` after every price refresh (`js/app/prices.js`) and when the app returns to the foreground; optional notifications like the FD reminders. Dashboard card (`priceAlertsCardHtml`) plus a full section on the Reminders / Alerts screen.
- **Evening summary** (`eveningSummaryCardHtml`): net worth, day move, top gainer / loser with Copy / WhatsApp share; `portfolioSnapshotText()` sends a compact holdings list to Instinct on WhatsApp so it can watch prices and news for the family.
- **News**: key-event flag (`NEWS_KEY`) and a "Results & dividends" filter chip on holdings news.
- **Tax view**: per family member capital-gains table (LT / ST unrealised split + estimated tax) in `js/app/analysis.js`.
- **Editorial themes** (`css/kits-4-21.css`): Editorial Ivory (light) and Editorial Ink (dark), serif display type; registered in THEMES / THEME_KITS / NEW_THEMES.

## New in 4.20
- Settings › Behaviour › **Refresh speed** (web): Normal 5 min, Fast 1 min, Fastest 30 s during market hours (`S.settings.refreshSpeed`, read by `quoteTtl` in `js/app.js`; the auto-refresh tick in `js/app/boot.js` is now 30 s). Relay default `ALLOWED_ORIGINS` now includes `https://brassberryai1.github.io`.

## New in 4.19
- Start screen: minimum time 3.2 s (was 7 s), safety auto-hide 3.6 s, "Tap to skip" appears after 0.8 s (`hideSplash` in `js/app/shell.js`, `.splash*` in `css/app.css`).
- Commodities: `cxStale()` in `js/market.js` marks gold / silver / pepper whose last refresh failed with "⚠ Old · time" (`.lq-stale`); the error line now says the last saved prices are shown.
- Live bar on phones (max-width 520px): larger chips and less edge fade (`css/themes2.css`).
- The leftover FACTOR 68 image, CSS and precache entry were already removed in 4.14; only release notes mention them.

## New in 4.18
- Soft Glass themes (Frost, Rose, Jade; light and dark) are in `THEME_KITS` and `NEW_THEMES`, so they show under Settings › Theme › ✨ New themes with a "new" dot (`th-<id>`) and a picker preview (`.thp-<id>` in `css/softglass.css`).
- Contrast: per-theme `--muted` / `--accent`, and `--gain` / `--loss` set per light / dark base, so text, accent and gain / loss meet the rules in `docs/DESIGN.md` on the glass cards. New `tests/softglass.test.js` checks this. No data or behaviour change.

## New in 4.17
- **Soft Glass 3D** colour themes (`softglass*` ids in `THEMES`, `css/softglass.css`): Frost, Rose and Jade, each light and dark. Frosted glass cards, tinted gradient stat tiles, glass pill buttons, raised sidebar, pill bars. `js/charts.js` gains a `--donut: glass` style and an optional `--pal` palette variable (other themes unchanged). No data or behaviour change.

## New in 4.16
- JavaScript modernised to ES6 inside functions: `var` is now `let` / `const`, plain callbacks are arrow functions, and string building uses template literals (`js/**`, `sw.js`, `relay/worker.js`; about 4,000 `var` converted). Top-level names that `js/app/*.js` share as globals stay `var` / `function` on purpose: classic scripts load one shared scope, so `let` at the top level would break duplicate stub names in `lazy.js` and `window.*` access. `lib/`, `tests/` and the inline scripts in `index.html` are unchanged. No behaviour, storage key or sync format change.

## New in 4.15
- **3D style** (Settings › Theme › 3D style): an ON/OFF switch (`#sw3d`, `S.settings.ui3d = 'on'`, class `html.ui3d`, saved in the UI hint like the other appearance options). Off by default. `css/ui3d.css` only adds shadows, a light sheen and pressed-in inputs over the active theme; added to `SHELL` in `sw.js`. `ThemeOpts.UI3D` validates the value.

## New in 4.14
- Pinch-zoom allowed (viewport no longer sets `maximum-scale=1`).
- The app name / subtitle and a few messages are escaped (`esc`) before going into HTML; `stripTags` uses `DOMParser`.
- Removed the leftover `FACTOR 68` splash image (`img/factor68.*`), its CSS and its precache entry.
- Leftover "MarketPulse Pro" names in comments and messages now say MarketPulse Pro. Storage keys, file names and sync format ids are unchanged.

## New in 4.13
- App name saves on Save, on Enter, or when you leave the box. On Android the Save tap no longer gets lost when the keyboard closes. A Drive sync keeps your newer name.

## New in 4.12
- Check & fix records: SGBs with missing or wrong grams (1 unit = 1 g) or no issue price are listed.

## New in 4.11
- Importing a holdings summary that has no buy prices (closing value ÷ quantity) no longer overwrites the buy prices you saved: the sync updates quantity and today's price only.

## New in 4.10
- Check & fix records: a GOI row saved as a share (how Angel One lists a Sovereign Gold Bond) now moves to SGBs, not Bonds.

## New in 4.09
- Check & fix records now catches broker short codes for mutual funds saved as shares (Angel One: HDFCMIDCAPDGR, PPFASFLEXICAP, ICICILARGECAP...) and moves them to Mutual funds with a readable name and the AMFI code when found.
- GOI / G-Sec / SDL rows saved as shares are offered a move to Bonds.

## New in 4.08
- Start screen: FACTOR 68 stays fixed; the two lines under it follow Settings › App name (name and subtitle) and update right after Save.

## New in 4.06
- New: Check & fix records (Menu › 🛠️ Check & fix records, also under Family). It checks every record and lists each fix with a tick box: mutual funds or SGBs saved as shares move to their own section, missing NSE symbol / ISIN filled from the NSE list, missing AMFI scheme codes from the fund list, missing BSE codes looked up online, and rows with no buy price or no price source shown for a hand edit. Nothing changes until you tap Apply, only ticked fixes run, and Undo works afterwards.

## New in 4.05
- Sync import: an *unchanged* row that is an SGB / bond but was saved as a stock is moved with `C.toDebt` (4.04 only did this for updated rows).

## New in 4.04
- **Summary import fix** (`js/app/import.js`): `saveAll` fills missing MF scheme codes from `MFLIST.searchNow` + `MfCodes.pickScheme` (no wait for the online search; funds resolve first in `resolveAll`); a sync update whose file row is an SGB / bond moves an earlier plain stock row with `C.toDebt`.

## New in 4.03
- **Delete all data moved** to Settings › Privacy, backup & restore (Danger zone card at the bottom); `wipeAllData()` in `js/app/settings.js`, same two confirmations.

## New in 4.02
(Released on hellorajiv1008.github.io, which ran 2.9.0 before; this is brassberry2 4.01 plus the changes below.)
- **Holdings summaries split by class.** `parsePlainText` (`js/core.js`) now follows section titles and table headers (`summarySection`): *Units / NAV* → Mutual Funds, *Sovereign Gold Bond* / SGB names → SGBs (the year in “GOI SGB 2031” is kept in the name, not read as the quantity), *Fixed deposits* / *Principal / Maturity* → FDs (`summaryFdRow`, saved as FD holdings by `draftToHolding`), shares stay Stocks. Generic, not Angel-only. `js/mfcodes.js` expands `D-Gr` / `R-Gr` / `D-IDCW` and `PPFAS` so the scheme search picks the Direct Growth AMFI code. Import preview type list gains *FD*. Test: `tests/holdingsummary.test.js` with `tests/fixtures/holdings-summary-angel.txt` (account number removed): 28 stocks ₹7,86,436, 6 MFs ₹1,90,881, 1 SGB ₹13,184.
- **Seven new theme kits** in `css/kits-4-02.css`: Mint Neu (`mintneu`), Frost Glass (`frostglass`), Graphite Glow (`grglow`), Clay Icons (`clay`), Neon Ring (`neonring`), Lavender Dusk (`dusk`), Charcoal Gold (`chgold`). Pill buttons with hover / focus glow and pressed state, chips, toggles, tabs, cards and icon tiles restyled; listed first under *New themes*. Bundled fonts only; contrast and gain / loss tests extended.
- `tests/appsrc.js` (used by three theme tests but missing from the repo) added; `sw.js` also removes this site's old `fp-web-v2.9.0` cache.
- `docs/` project documents (not precached).

## New in 4.01
(Includes the unpublished 3.16 work; there was no 3.16 release.)
- **Eight theme kits from 3.16** in `css/kits-3-16.css`: Forest (`forest`), Vision Cream (`vcream`), Neu Teal (`neuteal`), Pearl Glow (`pearl`), Lilac Docs (`lilac`), Ocean Glass (`ocean`), Sage Productive (`sage`), Orix (`orix`). Light, soft shadows; bundled fonts only; gain green / loss red (checked by `tests/themecontrast.test.js`, `tests/themecolors.test.js`).
- **Carved title** (`S.settings.carved = 'on'`, `html.carved-title`), opt-in, off by default (`js/themeopts.js`, `tests/themeopts.test.js`).
- **Buy more / Sell** for stocks and MFs, **Close / sell early** for FDs. Pure logic in `js/core.js` (`buyMore`, `sellUnits`, `fdCloseEarly`, `avgCost`, `soldOut`), average-cost method. Trades are stored with the holding as `h.txns` (`{ t: 'buy'|'sell'|'close', qty, price, date, pnl, amount }`); a sell adds to `h.realizedPnl`; a full sell sets `h.soldOut` (date) and the holding leaves the totals but stays in the data (*Sold holdings* block, Reports › Realised). Old holdings without `txns` work unchanged. Tests: `tests/buysell.test.js`.
- **UI rules (see CLAUDE.md):** “new” dots (`NEW_IDS`, `newDot`, `markSeen`, seen ids in `localStorage` `fp_seen_new`), closed blocks (`blockHtml`), compact holdings boxes (`cboxHtml`), all in `js/app/common.js` (start-up).

## New in 3.15
- **Five new theme kits** (Settings › Theme › Colour theme kits, also in *All colour themes*), modelled on reference screens. Styles live in `css/kits-3-15.css` (loaded after `css/kits-2-18.css`); ids are registered in `THEMES` (`js/app/shell.js`, start-up) and `THEME_KITS` (`js/app/themes.js`, on demand).
  - **Wallet Night** (`wallet`, dark): slate-navy `#2b2f45` page with an orange `#ff5a1f` corner blob, darker raised cards with stacked-card offsets, uppercase letter-spaced Montserrat headings with an orange underline, orange round + button, white-ring hero accent.
  - **Coral Teal** (`coral`, light): coral `#ff7a5c` top bar flowing into a curved header band, white cards on a pale peach-grey page, teal `#00897b` hero / buttons / chips, amber `#f6b33c` and coral KPI tiles, underlined inputs, Roboto.
  - **Lavender Soft** (`lavsoft`, light): neumorphic lavender `#e9e8f5` (light + shadow raised cards, inset inputs and segmented controls), purple `#6c2bd9` hero / chips / buttons, coral-red `#ff4d5e` round actions, 28 px corners, Poppins.
  - **Graphite Neon** (`graphite`, dark): charcoal `#1c1e21` with soft raised panels, mint `#2ee6b0` and amber `#ff9a3c` glowing thin borders, rings and dots, Rajdhani.
  - **Midnight Gold** (`mgold`, dark): blue-black `#1a1d24` with a radial golden glow, an inline-SVG golden mountain ridge in the net-worth card, thin gold numerals, light Jost.
- **Fonts stay offline.** Rajdhani (500/600) and Jost (variable 300–600) Latin subsets are bundled in `css/fonts/` (SIL OFL, see `FONTS-LICENSE.txt`), precached by `sw.js` (`b2-web-v3.15`) and added to the font picker. No Google Fonts requests.
- Gain stays green and loss red in every new kit; the palettes pass `tests/themecontrast.test.js` (text, muted, accent, gain / loss contrast) and `tests/themecolors.test.js` (banner, cube, KPI, PDF header).

## New in 3.14
- **Top holdings show what you invested.** Each row in Home's *Top holdings by value* (All / Stocks / Mutual funds / FDs chips) now reads value over **Inv ₹… · share %**, e.g. `₹15.01 L` / `Inv ₹12.30 L · 4.6%`. Stocks use their combined cost across folders, funds are summed by scheme, FDs use the **principal**. Blurred under *Hide amounts* like the value.
- **Today's ₹ move per share / unit.** LTP minus the previous close (NAV minus the previous NAV for funds), e.g. previous close ₹1,002 → LTP ₹1,005 shows **+₹3.00**. Green / red; shown only when today's move is known (`dayKnown`: a current quote with a real previous close), otherwise **—**. Funds keep 4 decimals for moves under ₹1.
  - Home **sorted by % change** list (Column style): the right side is three stacked lines in *Today* mode: ₹ move per share / unit, % change, total ₹ change today for the holding. The left side is name / holding value / LTP (NAV). *Overall P&L %* mode keeps two lines (%, overall ₹ P&L).
  - Heatmap tiles (*Today*): large tiles show the ₹ move per share under the %.
  - Stocks and Mutual funds screens: on phones the *Today* figure is the same three stacked lines (per share, %, total ₹); the desktop table's *Today* column shows the per-share move above the % (the *Day P&L* column has the total). The combined view adds it before "% today".
- `Core` `mfMetrics` now returns `prevClose` (previous NAV). Helpers `unitMove`, `fmtUnitMove`, `unitMoveHtml`, `dayPctCell` live in `js/app/shell.js` (start-up). Tests: `tests/heatcols.test.js`.

## New in 3.13
- **Faster start.** The app opens with only what Home needs: startup JavaScript drops from about 3.1 MB (≈1 MB gzipped) to about 1.05 MB (≈0.36 MB gzipped). SheetJS (`lib/xlsx.full.min.js`), pdf.js (`lib/pdf.min.js`), `js/pdfdocs.js`, `js/signals.js`, `js/barstore.js`, `js/stockanalysis.js`, `js/mfrating.js`, `js/fdparse.js`, `js/fdocr.js`, `js/gsearch.js` and `js/commodities.js` are no longer in `index.html`; they load the first time a feature needs them. Saved prices show on Home at once and the first price refresh now starts right after the first render.
- **`js/app.js` is split by screen.** `js/app.js` keeps the core (version, storage, network, script loader). Start-up files, in `index.html` order: `js/app/lazy.js` (loader), `prices.js`, `shell.js`, `common.js`, `sheets.js`, `holdings.js`, `home.js`, `folders.js`, `lock.js`, `reminders.js`, `nav.js`, `account.js`, `mfcodes.js`, `boot.js` (last; runs `boot()`). On demand: `reports.js`, `news.js`, `signals.js`, `mfstars.js`, `detail.js`, `forms.js`, `fds.js`, `fdscan.js`, `debt.js`, `stocks.js`, `import.js`, `settings.js`, `themes.js`, `organise.js`, `family.js`, `profiles.js`, `analysis.js`, `fundamentals.js`, `acctui.js`, `downloads.js`.
- **How it works.** They are classic scripts (not ES modules): the old IIFE body is now top-level code, so functions and variables stay shared exactly as before. `js/app/lazy.js` lists each on-demand group (`LAZY`: its files and the groups it needs first) and `need(group)` loads it once. `render()` shows a short *Loading…* for a screen whose code is not in yet and draws it when it arrives. Calls into on-demand code from start-up code go through small stub functions at the end of `lazy.js`: a stub loads the group and calls the real function, which replaces the stub when its file runs. SheetJS (import, Excel export), pdf.js (PDF statements, FD scans) and Live market (`js/commodities.js` + `js/market.js`) are loaded with `need('xlsx')`, `need('pdfjs')` and `need('market')` right where they are used. `loadScript()` now injects each file once.
- **Adding code:** a function used by Home or at start-up belongs in a start-up file. A new on-demand function that start-up code calls needs a stub in `lazy.js` (or a `need()` before the call), and a new file goes into `LAZY`, `index.html` (start-up files only) and `SHELL` in `sw.js`.
- **Offline:** `sw.js` (`b2-web-v3.13`) precaches every split file and library, so on-demand screens also open offline. Tests that read the app source use `tests/appsrc.js` (all app files joined).

## New in 3.12
- Home's **sorted by % change** list (the heatmap card in Column style, Today / Overall P&L % and Stocks / All assets) now shows two lines per row: name, bar and % on the first; holding value · **LTP** and **today's gain in ₹** on the second. In *Overall P&L %* mode the ₹ figure is the overall P&L instead. Funds in *All assets* show their **NAV** in place of LTP.
- Today's ₹ gain uses the same day-change rules as the rest of the app (`dayKnown`: a current quote / NAV with a real previous close, not stale, plausible move); when the previous close is unknown the row shows **—**, not ₹0. The ₹ values and the holding value blur under *Hide amounts*; LTP / NAV stays visible like on the Stocks screen.
- On phones the list keeps extra space at the bottom so the last rows scroll clear of the floating **+** button. Rows from other column lists (family tiles, breadth) keep the one-line layout. Tests: `tests/heatcols.test.js`.

## New in 3.11
- The app is now called **MarketPulse Pro** (top bar, menu, Home banner, start screen, sign-in and install screens, PDF headers and footers, page title, manifest `name` / `short_name`).
- *Settings › App name* has two fields, **App name** (default MarketPulse Pro) and **Subtitle** (default Portfolio tracker), with Save and Reset to default. Values are kept in `S.settings.appName` / `S.settings.appSub` inside `fp_state_v1`, so they sync and back up with the other settings. `js/appname.js` (`AppName.get` / `toSettings`) trims them, caps them at 30 characters and falls back to the default when empty; only non-default values are stored.
- The start screen's golden letter-by-letter title now shows the name over the subtitle. It reads them from `fp_ui_hint` before the app loads, shrinks long text to fit and shortens the per-letter delay so any length finishes in time. PDFs get the values through `opts.appName` / `opts.appSub` (`PdfDocs.brandText`). Tests: `tests/appname.test.js`.

## New in 3.10
- Everything follows the colour theme you pick. The Home banner (`.mkt-hero`) now builds its background, title, family line, status, chart and underline from the theme (`--accent`, `--accent2`, `--card`, `--text`, `--gain`, `--loss`) instead of fixed navy and gold. Text stays readable in light, dark and High Contrast themes.
- Hero cards (`.hero`, including the person and folder summary cards, which no longer use the person colour as background), KPI tiles `.k1`–`.k4` and the SIP box use theme colours. Gain/loss green and red keep their meaning, and person colours stay on avatars and bars.
- PDFs: `PdfDocs.themeColors(accent, accent2)` turns the active theme's accents into the header band, table header, stripes, bars and footer colours. Light accents are darkened until white header text reaches 4.5:1, and it falls back to the classic blue/purple.
- Version jumps from 3.05 to 3.10. The update check compares each dot-separated part as a number (`verNewer`), so 3.10 counts as newer than 3.05 on installed phones (`tests/themecolors.test.js`).

## New in 3.03
- Optional market cube portfolio face in *Settings › Behaviour*. When a person is selected, it combines all their folders and shows the total value plus today's (or last session's) gain amount and percentage. A selected folder shows that account. Off by default; respects Hide amounts.

## New in 3.02
- Removed the permanent **NEW** badge from Downloads.
- The update screen identifies changes since the installed version and lists only newer releases.

## New in 3.01
- Signals › Chart patterns: 🕯️ Candlestick Patterns group (separate Bullish / Bearish tabs) with the playbook PDF rules: Hammer, Dragonfly doji, Bullish engulfing, Piercing line, Morning star, Three white soldiers; Shooting star, Gravestone doji, Bearish engulfing, Dark cloud cover, Evening star, Three black crows (`Signals.candleTest`, `Signals.CANDLES`).
- Context per candle: 20 / 50 EMA touch, anchored VWAP from the 52-week low / high, 20-day support / resistance, daily RSI zone, RSI divergence, weekly RSI; ⭐ confluence; help card with the weekly RSI regime (bull 40–80 / bear 20–60).
- 📶 RSI Signals group (Bullish / Bearish only, `Signals.rsiSignals`, `Signals.RSIS`): daily bullish / bearish RSI divergence; weekly 40–45 bull buy zone, ceiling break above 60, healthy 55–62 rising; weekly 53–62 bear ceiling turning down, breakdown below 38, oversold-trap warning (20–35 in a bear regime). Regime = last 20 weekly RSI values held ≥ 38 (bull) or ≤ 65 (bear).
- 🗓️ Weekly Bearish Screener (Bearish tab): weekly close < 50W EMA, weekly RSI 53–62, weekly high ≥ 0.99 × 20W or 50W EMA, + weekly bearish engulfing / shooting star / dark cloud cover. Weekly bars built from the 1-year daily data, so the 50-week EMA is seeded from the first 50 weeks.
- Candle hits are `soft`: they do not change the Suggestions verdict.
- Published at https://brassberryeight.github.io/ (relay default ALLOWED_ORIGINS now includes it).

## New in 2.21.0
- Chart patterns split Bullish / Bearish / Neutral tabs (shared with one-day strategies).

## New in 2.20.0

- New Signals page (📐, in the menu, the More sheet, search and the side panel): Chart patterns and One-day strategies moved out of Reports; old Reports links and side-panel pins open it.
- Faster scans: only the tab you pick is scanned (Nifty 100 no longer waits on every held stock), 4 chart batches at a time, results appear as each batch lands, and each stock's daily candles are kept on the device for the day, so a rescan the same day is almost instant. Nifty 100 tab: about 8 s instead of about 80 s on the public relay.
- Mutual fund star rating: every fund gets ½ to 5 stars against its SEBI category peers (same plan, Growth option) on 1y / 3y / 5y return, rolling 1-year return and worst fall, with a one-line reason. 'Switch?' at 1½ stars or less. No stars when peers cannot load.
- 💡 Suggestions (only when you press it): stock trend check (50 / 200-day averages, 52-week position, patterns) as Hold / Watch / Review, and better-rated funds in the same category for funds at 2 stars or less. Rule-based, not investment advice.
- How the stars are worked out: `js/mfrating.js` ranks the fund against up to 15 peers of its category (from `data/mf-cats.json`, built by `tools/build_mf_cats.py` from AMFI NAVAll) using mfapi.in NAVs of the last ~5 years; weights 1y 20%, 3y 35%, 5y 20%, median rolling 1-year 15%, 3-year max drawdown 10% (missing measures re-weighted). The percentile maps to stars in half steps (top decile 5, bottom decile ½). An IDCW holding is rated on its Growth option. Own funds re-rated daily, peer measures kept 3 days.

## New in 2.19.18
- Principal auto-derived from maturity amount + rate (form fills it; Core.fdValue returns principalDerived/principal; holdingRow uses it).

## New in 2.19.17
- FD renewal pair (.fd-pair, .fd-old, .fd-renew 10% darker) and renewal info line on the earlier FD.
- fdComplete(): OCR passes continue until rate, dates and money fields are found; solved rate snapped to 0.05.

## New in 2.19.16
- FD parse: maturity amount from the only currency (or paise) amount on Union Bank details sheets without the label; INR OCR slips normalised.

## New in 2.19.15
- FD OCR: extra binary (thr 80) pass for tinted tables; holder regex skips Branch/Nominee Name; `:` NAME ... Mobile No fallback.
- `data/stock-codes.csv`: merged NSE + BSE code list (Name, NSE symbol, .NS, BSE code, BSE symbol, .BO, ISIN).

## New in 2.19.14
- `listedByName` strips broker suffixes (-EQ, EQUITY, RE.1, RS 2/-, (FV), tries the cleaned text as a symbol, and accepts a shortest-name match only between exactly two candidates.

## New in 2.19.13
- `Core.listedByName`: broker short names / squashed symbols resolve to one listed company (unique prefix or clear shortest match). Form placeholders no longer show Reliance codes.

## New in 2.19.12
- `js/bsemap.js` (BSE bhavcopy 2026-12-03: code|ISIN|ticker|name). `Core.listedInfo`, `Core.localStockSearch`; `yahooSymbol` gives BSE TICKER.BO for ISINs not on NSE and for 6-digit codes (Yahoo has no CODE.BO). Load-time migration fills `isin` / `bseCode` and fixes ISIN / ticker / name symbols (not `symbolManual`). Stock form search is local-first.

## New in 2.19.11
- On load, a stock whose symbol is an ISIN (or a name like `TRENT-EQTY`) and whose ISIN is in `ISIN_NSE` gets `symbol` = NSE symbol, `exchange` = NSE; the ISIN is kept in `h.isin`. A symbol the user typed (`symbolManual`) is never changed.
- Stock form: NSE symbol (.NS), BSE code (.BO) and ISIN fields.

## New in 2.19.10
- **Built-in ISIN list:** `js/isinmap.js` (NSE EQUITY_L.csv, 2026-12-03) sets `window.ISIN_NSE`; `Core.yahooSymbol` maps an ISIN-only symbol to `<NSE symbol>.NS` with no network call. The online lookup (`resolveIsinTickers`) is now only the fallback.
- **Storage full:** `saveCache` drops saved charts and keeps 10 days of candles, then retries, so the latest prices still persist.

## New in 2.19.9
- **ISIN-only stocks get prices:** `resolveIsinTickers` (after each refresh) looks up the Yahoo ticker for every stock whose symbol is just an ISIN (NSE first, else BSE), keeps it in `S.isinSym`, and `Core.yahooSymbol` prices the holding through it (`Core.setIsinMap`). Holdings are not rewritten, so statement re-imports still match. Misses are retried after 24 h.

## New in 2.19.8
- **Today's change after the close:** `Core.quoteIsCurrent` now counts a stale quote (refresh failed) when it carries the latest session's closing price (quoted at or after 15:25 IST). A stale quote from mid-session still adds nothing.
- `fetchQuotesWeb` no longer marks a quote stale when NSE / BSE priced it in the last 30 minutes.

## New in 2.19.6
- **Charts show at once, then refresh.** The stock chart (`loadChart` in `stockDetailInto`) draws the last copy kept on the device (`CACHE.charts`, key `symbol|range`, newest 24 kept) and fetches fresh data behind it; a fresh copy (intraday: the quote refresh time, longer ranges: 6 h) is not fetched again. Fund NAV history and Stock Analysis keep the last result for the session and show it straight away.
- **"Data as of" + source badge** under stock and fund charts and in Stock Analysis: Yahoo, Cached or mfapi.in, with the time of the last data point in IST (`chartSrcLine`).
- **Loading and empty states:** `Charts.line(canvas, [], { loading: true })` draws "Loading chart…"; holdings Yahoo has no chart for (some SGBs, bonds, unlisted shares) and funds without a scheme show "No chart data" instead of an error.
- **No duplicate requests:** `fetchQuote` and `chartFetch` share one in-flight request per symbol (and per symbol + range).
- **Real day candles kept 60 days** (`CANDLE_DAYS`, was 8); a close-only quote keeps the open / high / low / volume already saved for that day.
- **brassberry2 keeps its own data:** no `mv:` key prefix (same saved data as 2.13.17), IndexedDB `dugar_portfolio_vault` / `dugar_portfolio_keys`, service-worker cache `b2-web-` (only its own old `fp-web-v2.13.17` cache is removed).
- Not included from the outside patch: direct NSE / BSE quote calls (the parsers they need didn't exist and nseindia.com blocks browser requests), and the broken `charts.js` rewrite.

## New in 2.19.5
- **Gold 3D cube on the Home banner** (`heroCubeHtml` / `heroBind` / `heroPaint` in `js/app.js`, styles `.mh-cubebox` / `.mh-cube` / `.mc-face` in `css/app.css`). The bottom gold ticker strip (`.mh-tick`) is removed. The right-hand box is a CSS 3D cube (`perspective`, `preserve-3d`, `rotateX` in 90° steps, `translateZ(±h/2)`) with four metallic-gold faces: Nifty 50, Sensex, gold ₹/10 g, silver ₹/kg, each with level and today's change / % (dark green / dark red on gold). It turns to the next face every 3.5 s (`HERO_CUBE_MS`, ever-increasing step so it always rolls forward), pauses on hover, touch (resumes 2.5 s after), keyboard focus and a hidden tab. Only the front face is focusable / tappable; tapping opens that quote (`Market.openQuote`, gold / silver open the commodity sheet). Data, refresh and backoff are unchanged from 2.19.3 (`heroTickQuote`, `heroKick`); faces update their text in place, no re-render. Reduced motion or High Contrast (`heroReduced()`): `.static` = no rotation, the four faces as a 2 × 2 grid, all tappable.
- **Gold app name** (`.mh-name` / `.mh-gold`): metallic gold gradient text with a white shine sweeping across the letters, and a gold underline (`.mh-name::after`) that draws in from the left and sweeps out to the right, looping gently. Replaces the 2.19.3 letter-by-letter reveal. Reduced motion → static gold with a full underline; High Contrast → solid yellow.
- **Collapsible folders in Holdings** (`foldTreeHtml` / `bindFoldTree` in `js/app.js`; pure logic in `js/foldtree.js` = `window.FoldTree`, loaded before `core.js`, precached; Node test `tests/foldtree.test.js`). New **📁 Folders** view (Holdings, Stocks and MFs screens), also used when sorting by Folder: main name › sub-folder groups sorted by value, each header a `<button aria-expanded aria-controls>` with a › chevron (rotates to point down), holdings count, value, P&L (%) and today's change. Collapsed by default; Expand all / Collapse all at the top. Desktop shows each folder's rows as the usual sortable table, phones the usual rows. Toggling only flips `hidden` (no re-render).
- **State:** `S.settings.foldOpen` = `{ "p:<personId>": 1, "f:<memberId>": 1 }`, open groups only (missing = collapsed). `Core.migrate` cleans it with `FoldTree.clean` (non-objects / bad keys dropped; idempotent, tested). Older saved states load unchanged.

## New in 2.19.4
- **Duplicate entries in Check accounts** (Menu › Check accounts; pure logic in `js/datacheck.js` = `window.DataCheck`, Node test `tests/datacheck.test.js`). `DataCheck.findDuplicates(S, { canon: Core.brokerCanon, ok: S.dupOk })` groups open holdings with the same main name + same broker (holding `source`, else the folder's broker) + same holding (stock / SGB / bond: ISIN or symbol, short positions apart; fund: AMFI scheme code or ISIN, name only without both; funds with two different folios stay separate; FDs and Other assets are not compared). Each group shows its entries (quantity / units, average cost / invested, value, buy date, folder) with **Merge** (`DataCheck.mergeHoldings`: quantities, units, invested and realised P&L added, weighted average cost, earliest buy date, the first-bought entry and its folder kept, missing ISIN / folio filled), **Keep both** (signature of the sorted ids saved in `S.dupOk`; a new copy later is flagged again) and **Delete this**. Every action asks first and goes through `doChange` (snapshot + Undo toast).
- **Delete name** (`deleteProfileFlow`, in a main name's ⋯ menu, a sub-folder's ⋯ menu and Check accounts): move its holdings to another name (picker; pre-selected to the fuller name for a stray name), keep them **not under a name** (sub-folders kept with `personId: ''` + `unassigned: true`, shown under "Sub-folders without a main name" / "Not under a name" until assigned), or delete them too; confirm + Undo. Check accounts flags single-word names that are a word of another, fuller name (`DataCheck.strayNames`, e.g. "Kavya" vs "Kavya Sharma"; HUFs skipped) with *Move under …* and *Delete name…*.
- **State:** `Core.migrate` keeps `unassigned` sub-folders without a main name (it no longer re-creates a person from the folder name for them; the flag is dropped once the folder is assigned) and normalises `S.dupOk` to a unique string list. Older saved states load unchanged; the migration is idempotent (tested).

## New in 2.19.3
- **Home hero = real Nifty 50 chart** (`heroBannerHtml` / `heroKick` / `heroPaint` in `js/app.js`, pure helpers in `js/herochart.js` = `window.HeroChart`, Node test `tests/herochart.test.js`). Yahoo `v8/finance/chart/^NSEI?range=5d&interval=5m` (and `^BSESN`) through the normal network layer (relay, network-only, never cached by `sw.js`); `HeroChart.parseSession` keeps only the latest IST session, so a closed market / holiday (`window.Holidays`) shows the last session. Previous close = last 5-min bar of the session before (Yahoo's 1-day `chartPreviousClose` for Indian indices can be two sessions old), then `meta.fulldayChange`. Drawn as an inline SVG (line + soft area + dashed previous close) under a dark scrim; `img/market-hero.svg` stays as the fallback until data arrives. Background refresh: 90 s while open, 15 min closed, backoff 30 s → 15 min on failure; only the hero's own nodes repaint (no screen re-render). Last data kept in `fp_cache_v1` as `CACHE.hero`.
- **Layout:** left = "MarketPulse Pro" (letter-by-letter reveal + golden glint), "Portfolio tracker", market open / closed (holiday name, weekend) and date; right = Nifty level, change and % (green / red), "Live · hh:mm IST" or "Last session · Thu 3 Dec". Tap it for the Nifty quote sheet.
- **Gold ticker** (`.mh-tick`): Nifty 50, Sensex, gold ₹/10 g, silver ₹/kg (IBJA via `js/market.js`, COMEX × USD/INR ≈ fallback, '—' when nothing is available). CSS marquee loop (two copies, `translateX(-50%)`), paused on hover / touch / focus; static and wrapped with reduced motion or the High Contrast theme. `js/market.js` now fetches IBJA when the hero is on screen and fires `market:paint` after each paint.
- **Side panel 3D** (`css/app.css`, `spClose()` in `js/app.js`): perspective + spring `rotateY` / `translateZ` open and close, staggered tile entrance (only on the render that opens it), deeper layered shadow, hover / press lift. Desktop permanent rail, solid (reduced transparency) fallback and reduced motion unchanged.

## New in 2.19.2
- Today's profit / loss now shows at the top of every screen and report (Holdings, Stocks, MFs, Reports, Analysis and the rest), with the overall gain beside it. It follows the folder you've picked. Tap it to open the dashboard.

## New in 2.19.1
- Fix: Reports (and the dashboard) could freeze when NSE or Yahoo didn't answer. A failed load kept retrying and redrawing nonstop; now it waits 3 to 5 minutes, or until you tap Reload / Rescan.
- Faster: what you're waiting on (Analyze stock, a report you open, FII / DII) now jumps ahead of background price updates. Strategy and pattern scans use 6 months of data instead of a year.
- Daily candle check: scans and Analyze stock show whether today's candle has formed (before 9:15 am, live until 3:30 pm, formed after close, or not in the data yet). Stocks whose latest candle is missing are badged. Scans refresh every 30 min in market hours and retry every 20 min after close until the day's candle arrives. Real open-high-low candles from live quotes are kept for 8 days.

## New in 2.19.0
- Reports › FII / DII (NSE cash provisional + FII F&O open interest), One-day strategies (Cannon / Sword / Dagger and bearish setups), Chart patterns (triangle, H&S, flag, wedge, channel, multiple top/bottom, rounding). Scans held stocks, Nifty 100 or both (js/signals.js, tests/signals.test.js).

## New in 2.18.1
- Stocks list: Value, Today (middle) and Gain on the right; LTP and Avg cost on the left; Unrealised and Realised P&L on one line under each stock.

## New in 2.18.0
- **Privacy mode** (`applyPrivacy` in `js/app.js`, `body.amt-hide` in `css/kits-2-18.css`): the 👁 button in the top bar blurs every amount (`.kpi`, `.hero .big`, `td.num`, `.li-right`, ...; tag any new amount with `data-amt`). Press and hold an amount to peek. `settings.hideAmt` / `settings.hideAmtOpen` (start hidden on every launch). Not encryption: it only hides the screen from onlookers.
- **Three new theme kits** (`css/kits-2-18.css`): *Saffron Ivory* (warm ivory, saffron + maroon, Mukta), *Monsoon Slate* (flat dark blue-grey, teal + amber, DM Sans), *High Contrast* (black / white / yellow, 18 px type, 2 px outlines, 46 px tap targets, animations off). Registered in `THEMES` and `THEME_KITS`.
- **Contrast fixes + test** (`tests/themecontrast.test.js`): muted text in Nordic Frost, Sakura Pop, Soft indigo, Atom, Cobalt Paper, Sand and the Solar Flare accent were below WCAG AA; fixed. The test fails if any theme drops below 4.5:1 muted text / 7:1 text / 3:1 accent.
- **Exchange holidays** (`js/holidays.js`, `window.Holidays`, pure + Node test `tests/holidays.test.js`). `Core.isMarketOpen`, `Core.lastSessionKey` and `Core.prevWeekdayKey` now skip NSE / BSE weekday holidays, so Christmas, Diwali etc. show "Market closed / Last session" and are not polled. The built-in list is the official 2026 circular (NSE/FAOP/71777) plus 15 Jan 2026; **2027 is not published yet**, so add dates in Settings > Behaviour > Market holidays (`settings.extraHolidays`, validated `YYYY-MM-DD`) or extend `HOLIDAYS` when the circular is out. Muhurat / special Saturday sessions are not modelled.

## New in 2.16.0
- **Commodities in the live ticker** (`js/commodities.js`, `window.Commodities`, pure parsers with Node tests; loaded before `app.js` and precached in `sw.js`). Synthetic ticker symbols handled by `js/market.js` (never sent to Yahoo): `IN:GOLD`, `IN:SILVER`, `NCDEX:PEPPER:1..3` (contract slots, nearest first), `NCDEX:PEPPER:SPOT`. Last data kept in `localStorage` `fp_cx_v1` (new key, replaceable cache).
  - **Gold ₹/10 g, silver ₹/kg:** IBJA 999 rates from `https://ibjarates.com/` (hidden `HdnGold` / `HdnSilver` series give today and the previous day; `lblGold999_AM/PM` as fallback), refreshed every 30 min. If IBJA fails: `GC=F` / `SI=F` × `USDINR=X` ÷ 31.1035 g × 10 g / 1000 g, labelled *approx (intl × USD/INR)* (no import duty / GST, so lower than Indian rates). Existing USD `GC=F` / `SI=F` stay in *World & commodities*.
  - **NCDEX pepper:** `https://www.ncdex.com/market-watch/live_quotes` is server-rendered HTML with every active PEPPER contract (expiry, open, low / LTP / high, previous close, change, change %, ATP, spot, spot time, best buy / sell, OI); `Commodities.parseNcdexLive`. Refreshed every 2 min while NCDEX is open (Mon–Fri 10:00–17:00 IST, holidays not known), once after the close, then hourly. Spot also from `https://ncdex.com/spotprices/csv_data` (latest `PEPPER,Kochi` row) when the live page has none. `activeContracts` drops a contract at 17:00 IST on its expiry date, so slot 1 rolls to the next month by itself. Outside hours the chip shows the last price with its time (futures: last close; spot: NCDEX's spot time).
  - **Routes** (NCDEX / IBJA send no CORS header): the user's own relay (`relay/worker.js` `/proxy`, now allowing `ncdex.com`, `www.ncdex.com`, `ibjarates.com`, `www.ibjarates.com`) when an unlocked NSE / Breeze / BSE API key has a relay URL + token (`DP.relay()`); otherwise `net.js`: custom proxy, then r.jina.ai with `X-Return-Format: html`, then the new second public relay `relay2` (`https://api.allorigins.win/raw?url=`, 10 / min). `WebNet.get(url, { check })` moves to the next route when a reply does not parse. An already deployed relay must be redeployed with the new `worker.js` before it can proxy NCDEX / IBJA; until then the public routes are used.
  - **Live market screen:** *Commodities · India* card (`#lqCx`) with every active pepper month; tapping a commodity opens `openCx` (details, source, NCDEX hours, links).
- **Moving ticker (marquee):** `#liveBar .lb-run` is moved with `translate3d` from a `requestAnimationFrame` loop (`Market.mqStep`, px/s `SPEEDS` slow 28 / normal 50 / fast 90) and wraps at the width of one copy of the chips; enough `aria-hidden` copies are appended (`data-copy`) to fill the bar, so the loop is seamless. Price updates only change text, so the position never resets. Pauses on mouse hover, keyboard focus, touch and drag; dragging / horizontal wheel moves it by hand (a drag is not a tap); touch resumes 1.5 s after release, mouse when it leaves. `prefers-reduced-motion: reduce` or the switch off = the old static, swipeable bar.
- **Settings › Live ticker** (and the Live market screen): live bar, moving ticker, speed, and a show / hide switch for each new item. Stored in `fp_live_v1` as `cx: { goldInr, silverInr, pepperFut, pepperSpot }`, `marquee`, `speed`; older configs read as all on / Normal. Tests: `node tests/commodities.test.js`.

## New in 2.15.0
- **ISIN & BSE codes:** `fillCodes()` in `js/app.js` fills a missing / malformed `h.isin` and `h.bseCode` of every stock from BSE's `getQouteSearch` (one line = symbol, ISIN, code; `Core.parseBseSearchFull`, `Core.needsCodes`). Valid saved values are never overwritten. Runs quietly after a price refresh (max every 6 h) and from *Settings › ISIN & BSE codes*. Results cached in `CACHE.codes`.

## New in 2.14.9

- **Start screen lettering:** "FACTOR 68" is now its own image (`img/factor68.webp`, `.png` fallback, cut from the cover with transparency) over a lettering-free cover (`img/cover-bull-bear-2.webp` / `.jpg`, which replace `cover-bull-bear.*`). On phones it sits at 77.2% of the cover (was 80%), so there is more room above the title, which stays at 85.4%.
- **Full-screen desktop cover:** at `(min-width: 700px) and (min-aspect-ratio: 1/1)` (laptops, desktops, landscape tablets, wide phones held sideways) the picture switches to a 2400 × 1080 landscape cover (`img/cover-bull-bear-wide.webp` / `.jpg`; the leather background extended on both sides, bull & bear centred at 14–58% of the height) with `object-fit: cover`, so there is no letterboxed phone frame. FACTOR 68 (63.5%) and the title (75%) are centred and sized from the screen height. Portrait phones and portrait tablets keep the 2.14.8 layout apart from the raised lettering. All three `.webp` files are in the service-worker `SHELL`.

## New in 2.14.8

- **Holdings import by content:** the file's bytes decide how it is read (`Core.readImportBytes`): xlsx / xlsm / ods, binary Excel 97-2003 .xls, Excel HTML tables, and CSV / TSV / text in UTF-8 (BOM or not), UTF-16 LE / BE (BOM or null-byte check) or Windows-1252. ICICI Direct `Eqportfolio.xls` (a CSV) and exports with every line in quotes import fully. Header matching ignores case, spaces and punctuation (`Avg.Price `, `Realized Profit / Loss`, CMP, P&L); % change / day P&L columns are skipped. Table rows whose numbers agree (qty × avg = invested, or qty × LTP = value) are marked verified and stay ticked even when not found online (LTP 0 shares). `NETWEB` and similar symbols are no longer skipped as "Net" total rows. ICICI codes are translated with an ICICI Breeze key's Symbol map when the API-key vault is unlocked. The review sheet shows "read as …". Test: `tests/importformats.test.js` (also checks the user's sample files when they sit in `../../files/uploads` or `$IMPORT_SAMPLES`).
- **Cover title:** "MarketPulse Pro" sits a little lower (85.4% of the cover on phones, capped above the home-indicator inset; just under the lettering on desktop).

## New in 2.14.7

- **Statement import mapping:** purchase date, ISIN, BSE code, statement unrealised P&L and realised P&L are picked up from statement headers and can be reviewed during import. Realised P&L appears on the holding and in Reports › Realised P&L, separate from net worth.
- **Opening cover:** the title sits higher on phones, and the same cover image fills the desktop viewport.

## New in 2.14.6

- **SGBs and bonds as asset classes:** stored as `type: 'other'` with `subtype: 'sgb'` / `'bond'` (older app versions still show them as Other at `invested` / `currentValue`, which the forms keep in step) and the stock field names `qty`, `avgPrice`, `symbol`, `exchange`, `isin`, `lastPrice`, `manualPrice`. `Core.viewClass` returns `'sgb'` / `'bond'`, so they get their own row in the net worth split, allocation, Net worth & returns table, holdings chips, the Viewing filter and the PDF statements (family / person / all holdings, plus *Sovereign Gold Bonds* and *Bonds* statements when held). Screens: tabs `sgbs` and `bonds` (`renderDebt`), forms `openDebtForm`.
- **Show / hide:** the screens and menu entries show automatically when a holding exists (`Core.hasDebt`); otherwise Settings › *SGBs & bonds* › *Show SGBs* / *Show Bonds* (`settings.showSgb` / `showBond`). *Add SGB* / *Add bond* are always in the + menu and *Add investment*; Other › Gold is now plain gold.
- **SGB maths:** `Core.sgbInterest` — 2.5% a year (`h.rate`) on `issuePrice × qty`, paid every 6 months from `issueDate` up to `maturityDate` (default issue + 8 years); payouts before `buyDate` are not counted. `Core.sgbMetrics` values at the live quote of the SGB symbol (NSE series `GB` through the NSE / BSE path), else `manualPrice`, else statement / issue price; day change uses the same guarded `dayMove` as stocks. Yahoo Finance has no SGB data (`SGBFEB32IV.NS` returns "No data found"), so SGB / bond symbols get no one-by-one Yahoo retry.
- **Bond maths:** `Core.bondCoupon` counts coupon dates back from `maturityDate` (`couponFreq` yearly / half-yearly / quarterly / monthly / none) for accrued and next coupon; `Core.bondMetrics` values at live price (listed), else `manualPrice`, else `lastPrice`, else `faceValue`. A matured SGB / bond stays in net worth (a bond at face value) until `debtStatus: 'redeemed'` (`Core.holdingInactive`).
- **Detection:** `Core.debtKind(h)` (conservative: equity-share ISINs `IN[E9]….0[1-6]…`, ETFs / funds and "… Bonds Ltd" names are never debt). `C.migrate` runs `Core.reclassifyDebt` once (`settings.debt2146`, copy in `fp_state_v1_pre2146`, Undo toast; `debtFrom` / `debtKeep` make it reversible and never repeated); imports convert in `draftToHolding` and the snapshot diff matches saved SGBs / bonds to statement rows. Tests: `node tests/sgbbond.test.js`.

## New in 2.14.5

- **Day change guards:** `Core.dayMove(qty, price, prev, sign, maxPct)` counts a move only when price and previous close / NAV are positive finite numbers (JSON-cached `NaN` comes back as `null`, which `isFinite` / `isNaN` read as 0) and the move is within ±`Core.DAY_PCT_MAX` (25%, stocks) / ±`Core.MF_DAY_PCT_MAX` (15%, funds) of the previous value; otherwise the holding adds 0, `m.dayKnown` is false and an implausible move is flagged (`dayFlag`). Statement / manual prices never give a day change. `Analytics.aggregateStocks` sets `dayPct` to `NaN` for unknown moves, so they are not advances, declines, unchanged or movers.
- **MF previous NAV:** `fetchNav` asks mfapi for `?startDate=&endDate=` (last 14 days, IST) and falls back to `/latest`; `Core.parseMfLatest` sorts rows by date and keeps `prevNav` / `prevDate` only when the previous NAV is at most 7 days older. A cached AMFI / `/latest` NAV is used as the previous NAV within 7 days.
- **Last session:** while NSE is closed the Home hero, summaries, person / folder figures and movers say "Last session" instead of "Today".
- **FDs:** a matured FD is never closed automatically: it stays listed with a MATURED badge and counts in net worth (maturity value) and every FD total (Analysis › FDs too) until *Mark redeemed* or *Renewed*. `Core.fdRedeemed(h)` accepts `fdStatus` `'closed'` (stored value) and `'redeemed'`; only maturing-soon lists and the calendar export skip matured FDs. Tests: `node tests/lastsession.test.js`.

## New in 2.14.4

- **Opening cover:** the start-up splash (`#splash` in `index.html`, styles in `css/app.css`) is now a full-screen bull & bear cover (`img/cover-bull-bear.webp`, `.jpg` fallback). The picture keeps its 768 × 1376 shape at full screen height, so phones crop only the side edges and wide screens show the whole picture on `#111`; the animated gold "MarketPulse Pro" title sits inside the picture in the dark band under "FACTOR 68", so it never overlaps it. Tap to skip and the 7-second auto-close (then app lock) are unchanged; `prefers-reduced-motion` shows it static. The `.webp` is in the service-worker `SHELL`.

## New in 2.14.3

- Broker "Client Holding Report" PDFs (Scrip Name | Buy Qty | Avg Price | Buy Value | CMP | Current Value, e.g. Mehta Equities) are read properly: only table rows whose numbers check out (qty × CMP = current value) are imported, with avg price, buy value and CMP. The letterhead address, Board / Fax phone numbers, client line and Total are never imported as shares.
- Every imported share is checked online: the app searches NSE / BSE and compares the live price with the statement price, so the right company is picked (INDIAN RAILWAY at ₹82 = IRFC, not IRCTC; the two TATA MOTORS lines = TMCV and TMPV). Each row shows "✓ listed share" or "⚠ not found online"; a row not confirmed by the statement's own numbers and not found online is unticked.
- Address / phone lines are skipped in pasted text and any other PDF too; two shares with the same short name are no longer merged.

## New in 2.14.2
- **Account details from statements:** `Core.accountDetails(text)` reads the account block under a DP / broker letterhead (PDF lines, or the header lines above a CSV / XLSX table via `sheetMeta`): holder name, BO ID (CDSL 16 digits = DP ID 8 + Client ID 8; NSDL `IN` + 6 + 8), DP name (letterhead or *DP / Broker*), multi-line address, phone, e-mail, PAN (the letterhead's own PAN / phone / e-mail are excluded), holder type, account status, second / third holder, nominee status, branch, Ld code / UCC and holding-as-on date; merged into `textMeta` / `sheetMeta`.
- **Create or fill person and sub-folder:** `Core.matchAccount(state, meta, broker)` matches a sub-folder by BO ID / demat no. first, then trading code at that broker, then the person by PAN or exact name (or alias / full name) and the sub-folder by broker; a shared surname never matches. A BO-ID / trading-code match skips the *Whose holdings* step. `Core.accountPlan()` lists each field as Create / Fill / Differs (unticked suggestion) / already saved, shown editable at the top of *Review import*; `Core.applyAccountPlan()` writes only ticked rows. Person profile: full name, address, phone, e-mail, PAN, demat list entry. Sub-folder: broker, DP name, DP ID / Client ID / depository / BO ID, trading code, holder type, account status, second / third holder, nominee, branch, `stmtAsOn` (new optional fields, also editable in the folder forms; no migration needed). Tests: `node tests/accountimport.test.js`.

## New in 2.14.1
- **DP holding statement PDF import fix:** for depository / broker holding statements (`Core.looksLikeHoldingStatement`, `Core.parseDematStatement`) only rows anchored by a valid ISIN (Luhn check digit) with quantity × rate = value become holdings; address, phone, client / BO ID, Type / Category / Branch rows, Total / Grand Total, notes and page footers are ignored. Pledge / lock-in balances are added to the same ISIN's quantity (`pledged` kept, note "includes pledged"). Rows get the ISIN as Symbol / code (🔎 *Find symbols* now replaces ISIN symbols with NSE tickers) and Rate as current price. Holder name (Client Name without a colon) goes to the folder step; the DP's letterhead PAN is no longer taken as the holder's; the source is detected from the letterhead, not from security names; ETFs held in demat stay stocks. Tests: `node tests/dpholding.test.js`.

## New in 2.14.0
- **Live market** (`js/market.js`, `window.Market`; bridge `window.DP` built by `exposeBridge()` in `app.js`; loaded lazily about a second after start). Ticker bar `#liveBar` plus the *Live market* screen (`tab = 'market'`): Indian indices, world / commodities, watchlist, gainers / losers of your holdings. One Yahoo `spark` call (`range=1d&interval=5m`, 20 symbols) per batch, one request at a time; interval Auto (20 s open / 5 min closed), 10 s, 30 s, 1 min, 5 min; paused while hidden or when you press Pause; exponential back-off. Held stocks go through `DP.applyQuotes` into the normal quote cache (`applySparkQuote`); screens repaint at most every 8 s, never while typing or with a sheet open. Settings live in `localStorage` `fp_live_v1` (not in the encrypted portfolio). Speed is limited by the network layer (free relay about 18 requests / min).
- **Search engines**: *Everything*, *Live stocks* (`/v1/finance/search`), *Mutual funds* (`mfapi.in`), *News* (Google News RSS) and *Web* (13 shortcuts; sites without a public search URL use Google `site:`). `Market.openQuote()` shows price, chart, range, watchlist star and links.
- **Seven theme kits** in `css/themes2.css`: Ledger Paper, Terminal, Royal Gold, Sakura Pop, Cyber Edge, Nordic Frost, Solar Flare (system fonts; the Theme font picker wins). Kit menu surfaces (`.drawer`, `.bottom-nav`) apply only when no `html.menu-dark / menu-light / menu-custom` choice is set.
- Tests: `node tests/market.test.js`.

## New in 2.13.17
- **Recurring MF SIPs:** choose weekly or monthly installments, an amount and start date, and an optional duration. When the app opens, due installments are added using historical NAV; blank duration continues until SIP is switched off. The initial investment is kept as a separate base.
- **FD renewal rates:** renewal advice fills the rate for the new FD, the old FD keeps its original rate, and the renewal chain shows each term’s rate.
- **Navigation theme shortcut:** switch menu colours between Light and Dark directly from navigation.

## New in 2.13.16
- **Faster portfolio views:** reuses portfolio summaries during each render and avoids redundant screen rebuilds after refreshes with no new exchange prices.

## New in 2.13.15
- **MF SIP installments:** enter an installment amount and date, then fetch the scheme's historical NAV to calculate units. Non-trading dates use the latest NAV on or before the SIP date; manual unit entry remains available.

## New in 2.13.14
- **Startup fix:** corrected the menu-icon theme helper scope that stopped startup before the dashboard and controls initialized.
- **Candlestick screen fix:** avoids a rerender loop when no family stocks are saved and shows an add-stock message instead.

## New in 2.13.13
- **One analysis menu:** Stock Analysis, the family candlestick scan, and all fundamental sections are together under **Fundamental & stock analysis**. Old Stock Analysis and Candlestick links still open their section in the combined menu.

## New in 2.13.12
- **Menu icon styling:** choose current styling, theme-coloured icons, or distinct colours for navigation icons.

## New in 2.13.11
- **Startup and unlock:** the animated opening screen stays for 7 seconds while the app loads; the existing fingerprint/PIN prompt appears afterward.

## New in 2.13.10
- **Exit confirmation:** every exit attempt asks first; choosing Stay keeps the app open, and choosing Exit leaves without an “Open again” screen.
- **Menu colours:** choose to follow the app theme, force light or dark menus, or pick a custom colour.

## New in 2.13.9
- **No reopen screen:** after confirmed exit, a normal browser tab uses blank navigation only if `window.close()` is blocked.

## New in 2.13.8
- **Longer startup screen:** the animated opening splash stays for 5 seconds, while the app continues loading in the background.
- **Direct exit:** Menu Exit and Home Back close directly, with no exit confirmation and no “Open again” screen.

## New in 2.13.7
- **Merged analysis menu:** Stock Analysis is now the first secondary option inside **Fundamental & Stock Analysis**.

## New in 2.13.6
- **Clicked tile zoom:** quick tiles and menu destinations get a short 260 ms zoom pulse on click, including Stock Analysis, Candlesticks, Fundamentals and secondary pattern / field tiles.

## New in 2.13.5
- **Fundamental analysis menu:** a separate main-menu destination for Company & Stock, Valuation & Size, Return & Performance, Other Financial Metrics, Historical P/E and Shareholding Pattern.
- **Verified field display:** values are read from public source data where available; unavailable values are clearly shown as unavailable and never invented.

## New in 2.13.4
- **Candlestick pattern menu:** choose Hammer, Shooting Star, Doji, Bullish Engulfing, Bearish Engulfing, Morning Star or Evening Star to scan the latest available daily candle for every saved family stock.
- **Clear technical context:** each match explains the bullish, bearish or neutral meaning, support / resistance context and why confirmation and volume / trend context matter.

## New in 2.13.3
- **Animated startup screen:** the rose-gold opening splash now reveals the app icon with ripples and orbit accents, staggers the title and subtitle, and draws the market graph as the app finishes loading.

## Features
- Family portfolio across persons and sub-folders: stocks (NSE / BSE, long and short), mutual funds, FDs, PPF, EPF, NPS, gold, bonds, property, crypto.
- Live prices from NSE / BSE with Yahoo Finance fallback; MF NAVs from mfapi.in / AMFI.
- Statement import (Excel, CSV, PDF, pasted text) for most Indian brokers and CAS; FD receipt scan.
- Dashboard, reports (movers, volume and volume shockers, 52-week, all-time high / low, non-performers, events, shareholding, MF by broker, insights), sector analysis and heatmaps; any report can be pinned to the side panel; global search (2.11.0).
- FD calculator with maturity reminders; PAN / Aadhaar profile scan; encrypted backup (file or Dropbox). All data stays on the device.
- **New in 2.7.9:** FDs can be marked *Redeemed (paid out)* (called *Closed* in 2.7.9) or *Renewed* and then leave net worth and every total (still listed under *Closed / renewed*); one-tap *Add renewed FD*.
- **New in 2.7.9:** Reports › *New listings* (stocks you hold that listed in the last 12 months: listing date, approx. listing price = first month close, 1-month return, return since listing, your return).
- **New in 2.7.9:** *Not trading* virtual folder (Reports, Menu, side menu): stocks with no price found, no trade for 90 days or zero volume for 3 months, with the reason; optional move into a real "Not trading" sub-folder (Undo kept) and a manual value per share.
- **New in 2.7.9:** *Themes* section and colour kits, managed from Settings › Appearance & behaviour; optional 5-slot *Side panel* of shortcuts (Menu › Side panel); folder and person rows on Home tinted green / red by overall return (Heat data style).

## New in 2.13.2
- **Independent menu colour:** Settings › Theme offers Default (follows the selected app theme) or Dark (darkens navigation menus, the sidebar and tab bar without changing the rest of the app).
- **Reminders:** a Reminders screen in the main menu and dashboard card group FD maturity reminders and demat accounts missing DP IDs, with links to edit the account and a frosted-glass responsive style.
- **PDF chart choice:** Downloads keeps charts enabled by default; uncheck the option to omit charts from supported PDFs.

## New in 2.13.1
- **Fonts:** Settings › Theme › Font adds Roboto, IBM Plex Sans, Plus Jakarta Sans, Source Sans 3 (tabular / even-width figures for tables) and the Hindi-capable Mukta and Noto Sans Devanagari (Devanagari + Latin woff2 subsets with `unicode-range`, so Hindi names and ₹ render from the bundled font). Inter is marked *Recommended*. 19 font choices, all self-hosted in `css/fonts/` (OFL, see `FONTS-LICENSE.txt`) and precached in `sw.js`. Stored as `S.settings.font` ids `roboto`, `plex`, `jakarta`, `sourcesans`, `mukta`, `notodeva`.
- **MF statement PDF fix:** the *Folio summary* table followed raw holding order (so one person's folios could be split around another person's); it now uses the scheme table's person › folio order (`mfRows`), and schemes without a folio are summarised per fund house instead of being merged into one *Not recorded* row. `tests/pdfdocs.test.js` now expects the *Folio no. / broker* column introduced in 2.11.0 and checks the folio summary order.

## New in 2.13.0
- **Laptop / desktop layout (≥1000 px):** the drawer is always a permanent left sidebar, whatever the phone navigation style: brand + collapse button, search, menu with icons, *Settings* last, then *Viewing · folders* (opens the scope tree), update / install / exit and an account card (User ID only, no e-mail). The ≡ button or the topbar menu collapses it to an 80 px icon rail with tooltips (`settings.sidebar`, `html.side-rail`); *Side menu colour* can force a light or dark sidebar (`settings.sideTone`). Main content has no width cap and Settings rows flow in two columns. Height-only window resizes (phone address bar / keyboard) no longer re-render the dashboard.
- **Settings › Theme is one page for the whole look** (`renderThemesTab`, tab `themes`, first row of Settings): colour theme kits and every colour theme (all earlier themes kept), grid / layout (`settings.layout`), navigation menu (`settings.menuLayout`), font (`settings.font`), background pattern (`settings.pattern`), card style (`settings.cardStyle`), corners (`settings.corners`), side-menu colour (`settings.sideTone`), laptop sidebar expanded / icon rail (`settings.sidebar`) and data style, each with a small preview. Option lists and validation live in `js/themeopts.js` (`ThemeOpts`, Node-testable, `tests/themeopts.test.js`); `''` always means "follow the colour theme". *Settings › Behaviour* keeps back button, side panel and auto-refresh.
- **Eight navigation styles** (`MENU_LAYOUTS`, phones / tablets): Side menu, Grid menu, Tab bar, FAB menu, Bottom sheet, Three dots, plus new *Side rail* (`#navRail`, 72 px rectangular icon strip built from the drawer routes) and *Rudder* (`#navRudder`, floating bar with a centre hub that opens the navigation sheet). Tab bar is now fixed at the bottom in every grid / layout.
- **Fonts:** 13 choices. New bundled variable-weight woff2 (Fontsource, SIL OFL, precached in `sw.js`): Inter, Nunito, DM Sans, Outfit, Manrope, Lora, JetBrains Mono; plus Poppins, Montserrat, System, Classic serif and Rounded system. The font is set as the `--font` variable on `<html>` and applied before the app loads from `fp_ui_hint`.
- **Harbor theme restored** (green and blue, rounded cards, bundled Poppins) from the unmerged 2.12.0 Harbor branch.
- **Faster theme switching:** appearance taps update `<html>` attributes / classes and mark the choice in place (no full re-render) and are saved locally with one coalesced write (`saveUi`), without marking the portfolio changed, so no encrypted Drive upload runs per tap.

## New in 2.12.7
- **Six selectable navigation layouts:** side drawer, icon grid, bottom tabs, floating navigation menu, bottom sheet, or three-dot overflow. These change how the primary menu opens, not just its colours; choose one under **Settings › Appearance & behaviour › Navigation layout**. Themes are kept in Settings.
- **Detailed whole-family PDF:** includes every person's full profile, masked account identifiers, and all holdings instead of only the top 12 per person.
- **Charts or data-only PDFs:** choose whether to include portfolio charts in the whole-family, all-holdings and net-worth reports.
- **Excel workbook:** export the selected scope's profiles, statements and reports as a workbook with a separate sheet for each document/report.

## New in 2.12.6
- **Mutual fund names:** holding-row names wrap up to three lines, keeping the value and P&L column clear.

## New in 2.12.5
- **Stock Analysis fallback:** if there is not enough annual EPS / price history for a five-year P/E average, the comparison is marked unavailable and the chart-based technical analysis still loads.

## New in 2.12.4
- **Side menu clipping fix:** the full menu can scroll on smaller screens, long labels wrap instead of being cut off, and the desktop sidebar keeps its configured width.

## New in 2.12.3
- **Rose-gold market opening:** a full-screen rose-gold launch screen with a rising market chart, branded **MarketPulse Pro** and **Portfolio tracker**. The app’s home banner, menus, install details and browser/PWA names use the refreshed brand.
- **Stock Analysis menu:** select only from shares already saved in **Stocks**; there is no free-ticker search. The page combines an educational guide with live daily / weekly RSI, 20 / 50 / 200 DMAs, recent cross and candle-pattern checks. Current and historical P/E are sourced from Screener.in where available. Piotroski score entry is manual; the public source does not supply a verified score or peer median. Market signals are informational, not investment advice.
- **Mobile navigation refresh:** the drawer, bottom tabs, floating add menu, bottom sheets and three-dot menu received refreshed styling. The dashboard grid includes Stock Analysis. In 2.12.7, the six navigation modes became independently selectable.

## New in 2.12.2
- **Empty-library onboarding:** nine clickable journeys cover family setup, manual holdings, statement imports, mutual-fund folios, fixed deposits, search, PDF downloads, backup / restore and Google Drive sync. Add-holding, MF and FD journeys guide users through creating a person and account first. Cards respond to mouse hover, touch and keyboard focus, with reduced-motion support.

## New in 2.12.1
- **Person summaries:** dashboard, Family screen, person view and net-worth table consistently show total amount, today's profit and total profit in that order. Person heatmap tiles and heat-tinted rows follow the selected Today / Overall P&L colour mode.

## New in 2.12.0
- **Four modern theme kits:** *Aurora Glass* (deep navy glass surfaces with cyan-violet accents), *Carbon Lime* (dark geometric style with lime controls), *Blossom* (soft pink Poppins theme), and *Cobalt Paper* (clean blue Montserrat theme). Each kit changes the cards, buttons, top bar, side menu, bottom navigation, sheets, quick-action tiles and menu presentation. Choose them in **Settings › Appearance & behaviour**.

## New in 2.11.0
- **DP ID + Client ID per broker account.** A sub-folder (folder) keeps `m.dpId`, `m.dpClientId`, `m.depository` (`NSDL` / `CDSL`) and `m.boid` (normalised BO ID: `IN300214` + `10234567`, or the 16-digit CDSL BO ID); `m.clientId` stays the broker's trading / UCC code. Pure helpers in `js/core.js`: `parseDemat`, `dematFields` (loose check: NSDL `IN`+6 digits + 8-digit client ID, CDSL 8 + 8 digits; a whole BO ID typed or pasted into the DP ID box is split; wrong formats only warn), `dematFromText` (all `DP ID … Client ID …`, `BO ID`, `Beneficiary ID`, `DP ID & Client ID` and bare `IN……` ids in statement / CAS text, with the `DP Name` before each), `dematMeta` (run by `sheetMeta` / `textMeta`: sets `meta.dpId / dpClientId / depository / boid`, `meta.demats` when a CAS has several), `migrateDemat` (in `Core.migrate`: folders with only an old `boid` get the split fields; idempotent). UI: fields in *Name / broker / DP ID* (`editSubFolder`) and the folder form (`memberForm`) with live NSDL / CDSL detection; import (*Whose holdings*) shows the demat ids and saves them to the chosen sub-folder when it has none (a CAS: the account whose DP name matches the folder's broker), warns when they differ; folder matching compares normalised ids. Shown on *Check accounts* (info flag *DP ID / Client ID not added* + *Add DP ID*; not counted as an issue), the person sheet (*Demat accounts*), the profile (*Broker accounts · sub-folders*) and PDFs (family profile and person doc: DP ID in full, client ID and trading code masked `XXXX3456`). In the app the client ID is masked (last 4) with tap to reveal.
- **Mutual fund broker / platform.** `Core.mfPlatform(h, folder)`: `h.mfBroker` (set in the fund's Edit form, *Broker / distributor / platform*, datalist `Core.MF_PLATFORMS`; empty = follow the folder) → the folder's broker → the statement source; `Core.canonPlatform` maps Zerodha / Coin → *Zerodha Coin*, CAMS → *Direct · CAMS*, KFintech / Karvy → *Direct · KFintech*, CDSL / NSDL CAS → *Demat · CDSL / NSDL*, etc. Shown on MF rows (*via …*), the wide table, the fund sheet holder lines and detail, Mutual funds screen (*By broker / platform* card + filter chips, `mfFilter.plat`), sort *Broker / platform* (all lists, grouped), new **Reports › MF by broker** (`rpSec = 'mfbroker'`), person sheet and profile, and PDFs: MF statement column *Folio no. / broker*, *By broker / platform* table, person doc table, new report PDF *Mutual funds by broker*.
- **Reports in the side menu / side panel.** Every report (`RP_SECTIONS`) and analysis view (`AN_SECTIONS`) is a destination `rp:<key>` / `an:<key>` (`reportDests()`, icons and labels in `RP_META` / `AN_META`) for the side panel slots, its picker and search. Side menu: collapsible **All reports** group under *Reports* (`#drawerRp`, open state `settings.drawerRpOpen`) with a 📌 per report (always visible; pinning turns the side panel on). Each report page has a *📌 Add to side panel* button.
- **Volume vs average.** `ensureAvgVol()` loads Yahoo spark `range=3mo&interval=1d` for held stocks once per IST day into `CACHE.avgVol` (`Analytics.parseAvgVolume`: mean of the earlier bars, today left out). `Analytics.buildReports(…, avgVols)` adds `avgVol`, `volX`, `R.volShock` (≥ `Analytics.VOL_SHOCK` = 2×) and `R.volVsAvg`; *Reports › Volume* shows *⚡ Volume shockers* and *Volume vs 3-month average*; the Volume PDF has the shockers table.
- **Global search.** `js/gsearch.js` (`window.GSearch`; node `require`): `build(state, {dests, folderLabel, platform})` indexes stocks (one entry per symbol), mutual funds (scheme code, ISIN, broker code, folio, platform), FDs (bank, FD no., holder, nominee), other assets, people (aliases, full name), sub-folders (broker, DP ID, trading code), screens and reports; `query` ranks by token prefix matches; `group` orders the result groups. Opened from 🔍 in the top bar (`#btnSearch`), the top of the side menu (`#drawerSearch`), the top of the side panel (`#spSearch`), the *Search everything* shortcut (`act:search`), Ctrl/⌘+K or `/`. Enter opens the best match; recent searches are kept for the session.
- **Side panel redesign.** Bigger rail (78 px tiles, 28 px icons, 12 px two-line labels), a 30 × 92 px edge handle with a 48 px touch area, and a frosted glass look: `backdrop-filter: blur(24px) saturate(180%)`, a sheen gradient, a white inner highlight, a soft shadow and 22 px / 16 px corners, light and dark (`html.dark`, Midnight, Gadget). It falls back to a solid colour when backdrop-filter is not supported and with `prefers-reduced-transparency: reduce`. The docked rail on wide screens now reserves 112 px.
- **App icon.** Red charging bull (`icons/icon-192.png`, `icon-512.png`, `maskable-192.png`, `maskable-512.png` (bull inside the 80 % safe zone on white), `apple-touch-icon.png`, `favicon-32.png`; same file names, made with ImageMagick from the 1024 px original). The splash, side menu, lock, sign-in and dialogs already use `icons/icon-192.png`.
- Tests: `node tests/v211.test.js` (demat parsing / fields / CAS text / migration, MF platform, average volume and shockers, search, PDF masking and broker columns); `tests/pdfdocs.test.js` updated for the *Folio no. / broker* column. (`tests/pdfdocs.test.js` writes to `/tmp/t/`: create it first.)

## New in 2.10.1
- **Angel One mutual funds, all of them:** `MfCodes.reclassify` (js/mfcodes.js) runs on every app open, Drive load, backup restore, import and render (idempotent, no one-time flag; 2.10.0 checked only once). It moves any stock holding whose symbol / ISIN / name is a Morningstar code (`0P` + 8, `F0000` + 5; any case, `.BO` / `.NS` / `-BSE`, `BSE:` prefix, spaces), an MF ISIN (`INF...`) with no ticker, or a scheme name (Fund / Direct Plan / Dir Gr / IDCW, not ETF / BeES) with no NSE / BSE quote, in every folder. Moved rows are kept in `fp_state_v1_premf` for Undo (per holding; undone ones get `keepStock` and are not moved again); `fp_state_v1_pre210` still holds the first untouched copy. A moved copy that duplicates an MF re-imported into the same folder (same code, same units) is dropped.
- **Resolution chain:** remembered map (`S.mfCodeMap`, keyed by Morningstar code, MF ISIN or `N:<name>`) → built-in map of ~300 Morningstar codes (Yahoo fund name matched to mfapi.in with the same plan and option, built 30 Nov 2026) → scheme name in the statement → Yahoo search `<code>.BO` / `<code>` / chart `longName` → mfapi.in search (full name, then AMC + first words) with a stricter picker (plan, Growth / IDCW, payout / reinvest, no institutional / series / unclaimed). Sure matches are saved; unsure ones get a suggestion. Runs 2.5 s after open, after Drive load and after import; failures retry after 30 min.
- **Funds to confirm** card (highlighted) on Home and the Mutual funds screen: *Use* the suggestion or *Search* mfapi.in to pick once. Fund screen: *Change scheme* for a fund that came with a code.

## New in 2.10.0
- **Downloads** (*Settings › Downloads · PDF*, Home tile; `?tab=downloads`): one list of everything downloadable as a PDF, for *Whole family*, one person or one sub-folder, each with **⬇ PDF** and (where `navigator.canShare` supports files) **📤 Share**; **Download all** as one combined PDF or **All as ZIP** (separate PDFs). Items: whole family full profile (persons, sub-folders, brokers, net worth split by person and asset class, top holdings per person), each person's personal details and holdings (profile fields, IDs and bank / demat numbers masked to the last 4), mutual fund statement (scheme, folio no., units, NAV, avg NAV, invested, value, gain, gain %, XIRR, grouped person › folio, person subtotals, folio summary with fund house), FD statement (bank, FD no., holder, nominee, principal, rate, start, maturity, maturity value, value today, status / renewal instruction, bank-wise DICGC exposure, redeemed / renewed listed apart), stocks, other assets, all holdings, every report (net worth & returns, gainers / losers, volume, day range, 52-week, all-time high / low, non-performers, biggest holdings & concentration, events & dividends, new listings, not trading, insights, sector & industry, market cap, asset mix, FD ladder, income, tax view) and the Documents index (list only, files stay in the vault). Profile and documents items ask for the app PIN when one is set.
- **PDF engine, fully offline:** `js/pdfdocs.js` (`window.PdfDocs`; node `require`) builds doc specs from the state (pure, tested) and renders them with vendored **jsPDF 2.5.2** (`lib/jspdf.umd.min.js`) + **jspdf-autotable 3.8.4** (`lib/jspdf.plugin.autotable.min.js`), loaded only when a PDF is made. `lib/pdf-fonts.js` embeds Poppins Regular / Bold (SIL OFL) subset to Latin + **₹** (U+20B9), so the rupee sign renders. Design: gradient header band in the current theme's `--accent` / `--accent2` (darkened if too light) with app name, title, person / scope and generation time (IST); coloured section headings; KPI cards; striped tables with coloured header row, person group rows, subtotal and total rows; gains green, losses red; masked IDs; footer with page *n of N*. Lakh / crore formatting via `Core.fmtINR / fmtShort`. ZIP = store-only writer with CRC-32 (no extra library). Files save with `Blob` + `a[download]` (Android Chrome: Downloads folder).
- **Folio numbers for mutual funds:** `h.folio` on MF holdings. Import reads a *Folio / Folio No. / Folio Number* column (new mapping field) and CAS / RTA text (`Folio No: 1234567/89` lines apply to the schemes below them); the import review has a Folio column; sync updates it. Typed in the MF Add / Edit form. Shown on MF rows (`Folio … · units`), in each holder line of the fund sheet (*Folio not added* when missing) and in all MF PDFs. The same scheme in two folios stays two holdings (`Core.holdingKey` includes the folio).
- **Angel One fund codes:** `js/mfcodes.js` (`window.MfCodes`). Morningstar ids (`/^0P[0-9A-Z]{8}$/`, also `F0000…`, optional `.BO`) in the symbol / ISIN / name column make the row a mutual fund (`d.msId`); MF ISINs `INF…` without a ticker too (ETFs with a ticker stay stocks). Scheme resolution: built-in list (`0P0001RK6R` → AMFI **152082** *HDFC Pharma and Healthcare Fund - Direct Plan - Growth Option*), remembered picks (`S.mfCodeMap`), the scheme name in the statement, or Yahoo search (`0P….BO` long name, e.g. *HDFC Pharma and Healthcare Dir Gr*, abbreviations expanded) → mfapi.in search → best Direct/Regular + Growth/IDCW match; when not sure the user picks once (*Funds to confirm* card / *Choose scheme*) and it is remembered. Until known the fund is valued at the statement price (`h.lastNav`). **One-time migration** on load moves such holdings from stocks to MF (units = qty, invested = qty × avg, id kept); untouched copy in `fp_state_v1_pre210`, notice with **Undo** on the Mutual funds screen (`settings.mfMig210`). NAV then comes from AMFI / mfapi.in; they no longer appear in *Not trading*.
- `sw.js` precaches the new JS, the PDF libraries and the font (offline PDFs). Storage keys unchanged (`fp_state_v1`, IndexedDB `dugar_portfolio_vault`).
- Tests: `node tests/mfcodes.test.js` (code detection, bundled mapping, name expansion, scheme pick, Angel One sheet and PDF-text import, folio column and CAS folio lines, migration, re-import matching) and `node tests/pdfdocs.test.js` (catalog, family / person / MF / FD / report / documents specs, masking, safe text, ZIP validity).

## New in 2.9.0
- **Account + encrypted Google Drive sync, no server.** New files: `js/config.js` (`GOOGLE_CLIENT_ID`, Drive file names), `js/account.js` (`window.Account`: User ID / password / Recovery Key rules, key ring, sync envelope, sync decision, fingerprint wrap), `js/gdrive.js` (`window.GDrive`: Google Identity Services token client, userinfo, Drive v3 `appDataFolder`, Gmail send). UI in `js/app.js` (*Settings › Account & Google Drive sync*, sign-in screen). With `GOOGLE_CLIENT_ID = ''` the app shows *Google sign-in not set up yet* and stays local-only; without an account nothing changes.
- **Sign-up** (*Create account*): User ID (4–20 of `a-z 0-9 . _`, stored lower-case) + typed Gmail → *Continue with Google* (GIS token client, scopes `openid email profile https://www.googleapis.com/auth/drive.appdata`, `login_hint` = typed Gmail) → `userinfo` must say `email_verified: true` and the email must be the typed Gmail (case, dots, `+tags`, googlemail.com ignored) or sign-up stops; an existing profile in that Drive also stops it. Then the sync password (≥ 10 characters, strength meter: length, character classes, common words, User ID / email name, repeats; score ≥ 3 of 4) and the **Recovery Key** (160 random bits, Crockford base32, `XXXX-XXXX-…` 8 groups; typo-tolerant O/0, I/L/1) shown once with Copy, Download (.txt) and *Email to me* (Gmail send, below); *I have saved my Recovery Key* must be ticked.
- **Encryption** (`Account` on top of `Secure.crypto`, which now also exports `deriveKey / importAes / aesEnc / aesDec / gzip / gunzip`): a random 256-bit data key (DEK) encrypts the payload with AES-256-GCM (gzip first); the DEK is wrapped by a PBKDF2-SHA256 (310 000 rounds) key from the password (`wp`) and one from the Recovery Key (`wr`); `kid` = SHA-256 check of the DEK. Drive file `dugar-portfolio.enc` = `{ fmt:'dugar-sync', v:1, kid, keyring, iv, ct, z, stamp, userId, appVersion, savedAt }`, payload = `{ state, secure (the API-key vault record, still under its own passphrase), docs? }` (documents only with *Include documents* on). A plaintext `dugar-portfolio-profile.json` (`userId, email, created, appVersion, updated`) sits next to it. Both live only in the user's Drive `appDataFolder` (hidden, app-only). Drive REST v3 multipart upload (`POST` create / `PATCH` update), `appProperties.stamp` = version stamp.
- **Sync.** Every `save()` stamps the change (`localStamp`) and uploads 8 s later while signed in to Google; also when the app goes to the background. After sign-in (same tap) the app gets a Google token and checks Drive: `Account.decide(localStamp, syncedStamp, remoteStamp)` → upload / download (Drive copy newer: applied, safety copy in `fp_state_v1_pre_sync`) / **conflict** (both changed: *Keep this device's copy* or *Use the Drive copy*) / nothing. *Sync now*, *Restore from Drive*, *Sign out* (uploads pending changes first, forgets the token and the key, shows the sign-in screen), *Remove account from this device* (data stays). The signed-in Google account must be the account's Gmail.
- **Sign-in screen** whenever the app opens on a device with an account (replaces the PIN lock there), and again after 30 min in the background: User ID + password (one generic error), **fingerprint / Face ID** after *Turn on* (`Secure.bio` WebAuthn: the DEK is wrapped with a key from the PRF extension where the browser supports it, else with a non-extractable AES key kept in IndexedDB `dugar_portfolio_keys` behind the biometric check), *Forgot User ID?*, *Forgot password?*. **New device:** *I already have an account* → Google sign-in → profile + Drive copy → password → data replaces this device's (asks first when the device has holdings).
- **Forgot User ID:** Google sign-in → profile file → User ID shown; *Email it to …* asks Google for `https://www.googleapis.com/auth/gmail.send` only then (incremental consent) and sends “Your MarketPulse Pro User ID” to that Gmail (`users.messages.send`, RFC 2822, UTF-8). **Forgot password:** Google sign-in → Drive copy → Recovery Key unwraps the DEK → new password (strength check) → key ring re-wrapped and the Drive copy re-sealed unchanged (same stamp); the old password stops working, the Recovery Key stays the same; fingerprint sign-in must be turned on again.
- **Network:** Google hosts are called directly with `fetch` and the in-memory access token (about 1 h; never stored). `js/net.js` routes `accounts.google.com`, `*.googleapis.com`, `*.googleusercontent.com` direct only (never via r.jina.ai / rss2json / a custom proxy). `sw.js` never intercepts or caches them (cross-origin) and pre-caches the new JS files. There is no CSP meta tag in `index.html`, so nothing else to allow-list.
- **Setting up Google sign-in:** In Google Cloud Console, open the project that owns the OAuth client ID in `js/config.js`; enable **Google Drive API** and **Gmail API**. For its OAuth consent screen (External), add every Gmail account that should use the app under **Audience / Test users** while publishing status is **Testing**. In the OAuth **Web application** client, add these exact **Authorised JavaScript origins** (scheme + host only, no path): `https://brassberrynine.github.io`, `https://brassberrythree-cpu.github.io` and `https://brassberryeight.github.io`; add `http://localhost:8080` only for local testing. No redirect URI is needed for this token flow. The Pages deployments are under `/brassberry2/`, but Google origins must not include that path. The client ID is public, not a secret. A Google **“Access blocked”** screen usually means the signed-in account is not on the test-user list, the origin is missing, or the OAuth client belongs to a different project; adding another email to the app code will not resolve those Google Console settings. Google verification is needed before allowing general users and for Gmail-send scope approval.
- **Limits:** Google tokens last about an hour and the GIS window opens only from a tap, so when the token has expired the quiet auto-upload waits (*waiting for Google sign-in · tap Sync now* in Account and the side menu) until the next tap on Sync now or the next sign-in. Data on the device itself is stored as before (browser storage, not encrypted at rest); the sign-in screen gates the app UI. Documents are synced only with *Include documents* on (large files make uploads slow). Drive keeps one current copy (no history).
- Tests: `node tests/account.test.js` (User ID / Gmail / password rules, Recovery Key, key ring with password and Recovery Key, forgot-password re-wrap, envelope round trip and tamper / foreign-key refusal, sync decisions, Gmail RFC 2822 builder, Drive multipart body and appDataFolder query, config).

## New in 2.8.3
- **Maturity instruction** (`h.maturityInstr`: `renew` Auto renewal / `withdraw` Withdraw on maturity / `unsure` Not sure) on the FD form, next to Nominee. Prefilled by the scan: `FdParse` now also reads `Auto Renewal : Yes / No`, `On maturity : Renew … / Credit to SB a/c`, `Mode of renewal: Auto` besides `Maturity instruction(s)`; the terms sentence “in case of auto renewal…” is ignored. Shown on the FD card (“On maturity: auto renewal”).
- **“Auto-renewed or Withdrawn?”** A matured FD (maturity date ≤ today) that is still active (no Redeemed / Renewed outcome) shows this question on its FD card and in the dashboard's *Fixed deposits* card (the button matching the instruction is highlighted). **Withdrawn** → `fdStatus 'closed'` (Redeemed, the 2.8.0 mechanism, with Undo). **Auto-renewed** → `fdStatus 'renewed'` and *Add renewed FD* opens: same person, folder, bank, holder name and instruction; principal = old maturity value; start = old maturity date; same tenure.
- **Renewal advice copy.** *Add renewed FD* has a *Renewal advice copy* box (the FD scanner): the advice is scanned with the 2.8.1 pipeline to fill the new FD, and the file is saved via the Documents store (`Vault.putDoc`, folder *FD receipts*, `kind: 'renewal'`, `holdingId` = new FD, `linkedHoldingIds` = [old, new]). Its id goes into `renewalDocIds` on both FDs; both show **📄 View renewal copy** (several copies → a picker; a copy deleted in Documents is dropped from the list). The scanner's file list on an FD includes copies linked to it.
- **Renewal chain.** `renewedFrom` / `renewedTo` (2.7.9) are shown as links on the cards (“↻ Renewal of …”, “→ Renewed as …”) and the FD form lists the whole chain (oldest → newest, each with its copy).
- **Reminder.** When a renewed FD is saved without a copy, a toast reminds to attach it (worded for auto-renewal when the old FD was set to auto-renew), and the renewed FDs show **📎 Attach renewal copy**: with the renewed FD already added the file is just linked to both; without it, *Add renewed FD* opens and scans the file.
- Tests: `node tests/fdparse.test.js` (maturity instruction wordings).

## New in 2.8.2
- **FDs grouped Person › Bank** (`js/fdgroup.js`, browser `window.FdGroup`, node `require`). The FDs screen shows each person with their FD count and total (value today; matured-not-redeemed at maturity value), then one collapsible sub-group per bank with its count and total, then the FD cards (matured first, then by days left). A *Person › Bank / By maturity* switch keeps the old single list (`settings.fdGroup = 'list'`). Grouping is by data fields: person = the FD folder's `personId`, bank = `h.bankShort`; no extra folders per bank.
- **Bank short names** (`FdGroup.bankShort`): Union Bank of India → Union Bank, HDFC Bank Ltd → HDFC Bank (HDFC Ltd stays HDFC Ltd), Kotak Mahindra Bank → Kotak, State Bank of India / S.B.I. → SBI, ICICI, Axis, Bank of Baroda, PNB, Canara, IDFC First, Yes Bank, IndusInd, Bank of India, Central Bank, IOB, Indian Bank, Post Office / India Post → Post Office, small finance banks (AU SFB…), NBFCs (Bajaj Finance…); unknown banks keep their name without Ltd / Limited. Stored as `h.bankShort`, set on every save and derived once for existing FDs on load (`FdGroup.migrateFds`). The *By bank* chart uses the short names.
- **Holder → person on add.** The FD form now starts with *Holder (person)* (all persons, plus *+ New person…*), *Folder* (that person's FD folder: kind `fd`, else a folder named Bank / FD; when there is none a new “<Name> · FD” folder of kind `fd` is created on save) and *Name on receipt* (`h.holderName`). A scanned holder name (or one typed in) is matched with `FdGroup.matchPerson`: case, spacing, titles (Smt., Shri…), word order, initials and OCR slips are tolerated (token + whole-name edit distance; `YMEERA DEVI SHARMA` → Meera Devi Sharma, score 0.87); “X HUF” never matches “X”. Confident (≥ 0.8 and 0.08 ahead of the next person) → the person and folder switch by themselves; otherwise a box asks: the closest persons, *+ New person “Name”* (opens the person form prefilled) or *Keep*. A person picked for an unsure name keeps the receipt name as an alias, so the next scan matches. Replaces the 2.7.5 name warning. Renewals keep the earlier FD's person and only warn.
- Removed the unused `ocrSparse` (2.7.4 sparse pass; 2.8.1 does that pass inside `fdOcrCanvas`).
- Test: `node tests/fdgroup.test.js`.

## New in 2.8.1
- **FD scan of Union Bank "Term Deposit Advice" (Fresh Renewal) screenshots / PDFs.** Before, only the FD number was read: the values are light grey italic in a table with the header row above the value row, and tesseract skipped them on the raw phone screenshot. Now bank, holder name (`Customer Name/s 1)…`), FD no., principal, rate, tenure, value date, maturity date, maturity value, renewal flag, CIF and payout account are read.
- **OCR preparation** (`js/fdocr.js`, browser `window.FdOcr`, node `require`): images are upscaled to ~2200 px on the short side (max 3x, long side ≤ 4800 px), turned grey, contrast-stretched (1st–99.5th percentile) and light grey darkened (gamma) before tesseract. Pipeline in `js/app.js` (`fdFileToText` → `fdOcrCanvas`): 1) page pass; 2) if the table values are missing, the value row is found in tesseract's lines (`valueRowLine`), cut into cells at the table borders (`bandCells`) and each cell is read 2x enlarged in single-line mode, an empty cell again thresholded; it is added to the text as `FD table row: a | b | …`; 3) only if still few fields: a thresholded page pass and the sparse-text pass. PDFs use their text layer first and are OCR'd (rendered at 3x) only when it has too few FD fields.
- **Column tables** (`FdParse.parseTableRow` / `bestTableRow` in `js/fdparse.js`): values in a row are taken by kind, so the column order does not matter: two dates (earlier = value / start, later = maturity; ISO `2025-02-05` and `20250205`), two amounts (smaller = principal, larger = maturity value; ratio > 3 rejected), tenure (`456 days 0 month 0 year`, OCR `dmys`, `O month`), rate (`6.7`, `67` → 6.7, `675` → 6.75, `6&7`) and the account number. Row values win over label search.
- **Renewal advices:** when start + printed tenure ≠ maturity date but maturity − tenure falls after the value date, the start becomes maturity − tenure (the current term; here 2026-05-07 → 2027-08-06, 456 days) and the printed value date is kept as `firstValueDate` (shown in the scan result and Notes). The letter's own `Date:` is never taken as start or maturity; dates more than 15 years ahead are OCR misreads.
- Tests: `node tests/fdparse.test.js && node tests/fdocr.test.js && node tests/daychange.test.js`. The Union Bank case uses the text the bundled tesseract.js (`lib/ocr`, eng) produced from the real screenshot with this pipeline.

## New in 2.8.0
- **Themes section.** Its own screen (`tab = 'themes'`), opened from *All themes ›* in Settings; theme selection and previews are accessible from Settings only.
- **Two new theme kits** from the reference designs: **Atom** (`data-theme="atom"`: charcoal header band and balance card, white cards with 24 px corners, mint-to-teal gradient buttons / KPI tiles, rounded square grey icon tiles, outline bottom-bar and menu icons, Poppins) and **Gadget** (`data-theme="gadget"`: deep navy `#0f1f3d` hero, menu and sheet headers, white cards, green `#1aa37a` buttons, orange / purple / blue / green icon chips, pill inputs and chips, Montserrat). Each restyles background, cards, fonts, buttons, top bar, side menu, bottom bar, sheets, the home banner and the + button. Fonts are bundled in `css/fonts/` (OFL, Latin subsets, ~80 KB) and pre-cached by `sw.js`; ₹ and other glyphs fall back to the system font.
- **+ button on every screen** (`#gFab` in `index.html`): opens a small chooser (Add stock, Add mutual fund, Add FD, Other asset, Import statement). It sits above the bottom bar (`--bn-h` is measured per theme), back / Esc / tap outside close it. The old per-screen + buttons on Holdings and FDs are gone.
- **FD maturity.** Nothing closes an FD automatically. A matured FD stays in net worth and all totals at its maturity value (the receipt's maturity amount when known) with a *Matured – not redeemed* badge, listed first on the FDs screen, until it is marked **Redeemed** (paid out; stored as `fdStatus: 'closed'` for backward compatibility) or **Renewed**. Only those leave the totals.
- **FD receipt parser** moved to `js/fdparse.js` (browser `window.FdParse`, node `require`). Amounts are taken from the same line / cell as their label; dates, years 1900–2100, PIN, phone, account / FD numbers, IFSC, percentages and tenures are masked first; an amount must be ≥ ₹1,000 and < ₹100 crore. Missing principal = maturity ÷ growth factor (full quarters compounded, leftover days simple). Test: `node tests/fdparse.test.js`.
- **Today's P&L fix** (`js/core.js` `stockMetrics` / `mfMetrics` / `dayMove`). Root cause: quotes are cached as JSON, where `NaN` becomes `null`, and `isFinite(null) === true`, so a missing previous close became 0 and the holding's whole market value counted as today's gain (same for AMFI NAVs without a previous NAV). Now a day change needs a market price from a quote of the latest session (not stale), a previous close > 0 and, for funds, a NAV dated the latest trading day or the one before; a previous close is no longer carried over from an older day's quote; a holding moving > ±25% of its value is left out and flagged (*⚠ n left out* under Today). Test: `node tests/daychange.test.js`.

## What's new in 2.5.0
- **Responsive cards and grids.** Phones (360–430 px) and computers, in all three layouts. Fixes the *Cards / grid* layout, where the layout picker's `.layout-grid` CSS class also matched `body.layout-grid` and squeezed the whole app into 150 px columns (now `.layout-pick`). Grids use `auto-fit` / `minmax`, KPI tiles are two across on phones, and nothing scrolls sideways. Tables that are not turned into cards (asset mix, returns, market cap) scroll inside their own card. Mobile card tables are marked `.tbl-wrap.cardwrap`.
- **Market cap split.** Large / Mid / Small / Micro by SEBI / AMFI rank (top 100 / 101–250 / 251–500 / rest), plus ETF. Shows as a chart, a table and filter chips in **Stocks**, in **Analysis › Market cap** and in the dashboard allocation chips. The app has no market-cap feed, so it uses a built-in snapshot of well-known NSE symbols (`Core.capOf` in `js/core.js`, approx. AMFI list H2 2025). Stocks not in it show as *Unclassified*. You can set the bucket for any stock; it is saved in `state.capOverride` and kept in backups.
- **Exit confirmation.** Menu › Exit app and back on Home both ask “Exit MarketPulse Pro?” Yes / No. Android Chrome skips history entries added without a tap, so back used to leave without asking. The guard entry is now added again after the first real tap. Yes closes the installed app; in a normal browser tab (which a page cannot close) it shows a “closed” screen. In an installed app window on a computer, closing the window gets the browser's own “Leave?” question.
- **Branding.** “MarketPulse Pro” with “MarketPulse Pro” below it in the header (Home), splash, side menu, page title and installed-app name.
- **Stocks, Mutual funds and Fixed deposits menus.** Each has its own entry (side menu, bottom bar, quick tiles, app shortcuts) with its own list, totals and charts. *All holdings* stays.
- **Heatmaps.** For the whole family or the person / folder picked at the top. Red = loss, green = gain, colour strength by % change: today's change (full colour at ±4 %) or overall P&L % (±40 %). Shows stocks or all assets, plus a family heatmap with one tile per person.
- **Net worth and returns.** The dashboard hero shows returns for this year (since 1 Jan), this quarter and yearly (XIRR from buy dates, else CAGR, else simple return). A table gives the whole family and each person. Start-of-period values are the stock's month-end close (Yahoo monthly spark, cached in `CACHE.stats`), the fund's NAV (mfapi.in history, `CACHE.mfRef`) and the FD's accrued value. Holdings bought later start at cost. PPF / EPF / other assets have no price history and are left out, with the coverage shown.
- **Home banner.** A stock-market illustration (`img/market-hero.svg`, bundled and pre-cached) on the Home screen only.
- **FD calculator.** Uses principal, rate, start date and tenure / maturity date. Compounding is quarterly by default (Indian bank standard). It shows the maturity amount, interest at maturity, today's value, interest so far, effective yield and days left. A missing rate is worked out from the receipt's maturity amount, and a missing principal from the rate and maturity amount. The calculation shows in the FD form, in the new Fixed deposits menu, and after scanning a receipt.
- **PAN / Aadhaar extraction.** Profiles › Scan, or inside a profile and its Edit form: photo or PDF, OCR on the device (`lib/ocr`, PDF pages rendered with pdf.js). It reads name, father's / guardian name, date of birth, gender, PAN (`[A-Z]{5}[0-9]{4}[A-Z]`), Aadhaar (12 digits, shown masked `XXXX XXXX 1234` until you tap Show) and address (Aadhaar back). A review sheet lets you edit and untick fields before saving. Nothing is uploaded. Profiles gain *Father's name* and *Gender* fields.

## What's new in 2.1.0
- 13 themes (Settings › Appearance & behaviour).
- Back button option: go back to the previous screen and exit only from Home (default), press twice on Home to exit, or always exit.
- Dashboard tiles are tappable: Advances / declines opens the list of advancing and declining stocks (heatmap or colour list, default set in Settings); Dividends opens dividend earned by each share; Holdings and In profit open the filtered holdings list.
- Update button: Menu › Check for updates (also Settings and About). The app also checks `version.json` on its own.

## What's new in 2.4.0
- **Company names instead of ISINs / numbers.** Holdings imported with only an ISIN or a numeric code (e.g. NLC India from an Upstox / broker statement, `INE589A01014` or `513683`) are shown by company name everywhere: holdings (list and combined view), dashboard tiles and treemap, advances / declines, heatmaps, reports, insights and analysis. Order: the name in the import file → names already resolved on the device (`state.names`, kept in backups) → a small built-in ISIN / BSE-code list (`Core.KNOWN_NAMES` in `js/core.js`) → the name from the price quote → a Yahoo Finance search by ISIN / code (needs network; at most 15 lookups per refresh, a miss is retried after 24 h). The ISIN stays visible as secondary detail.
- **Market indices heatmap.** Nifty 50, Sensex, Bank Nifty and the other benchmark and sector indices are shown as a heatmap tile grid (green / red intensity by today's % change, same colour scale as the advances / declines heatmap; full colour at ±2 %, India VIX coloured inversely). Benchmarks first, sectors sorted by move, up / down count, legend; tap a tile for level and previous close. On the dashboard, Reports › Heatmaps and Analysis › Sector-wise.
- **Exit confirmation is enforced.** On the Home dashboard, back always shows a Yes / No dialog "Exit MarketPulse Pro?" (browser, installed PWA and Android app). The older back-button choices (exit without asking, press twice, always exit) are retired and existing settings are migrated. Menu › Exit app asks the same. Back while the dialog is open = No.
- **Three screen-density layouts** (Settings › Appearance & behaviour › Screen density, separate from navigation style and colour themes, saved on the device): *Classic*, *Compact* (dense lists, smaller cards, 4-across KPIs, tighter tables), and *Cards / grid* (big tile dashboard with quick-access tiles and rounded large KPI tiles).
- **"Portfolio tracker" splash** for about 1.5 s when the app starts (app icon, current theme colours, fades out, tap to skip).

## Releasing an update
1. Change the files.
2. Bump `APP_VERSION` in `js/app.js`, `VERSION` in `sw.js`, and `version` (+ notes) in `version.json` to the same number. Add any new file to the `SHELL` list in `sw.js` so it works offline. Run `node --check` on the JS files and `for t in tests/*.test.js; do node $t || break; done` (every test file must end with *all checks passed*).
3. Commit / push. Installed apps show "Update available"; tapping Update now refreshes the app files (portfolio data is kept).

## What's new in 2.3.0
- Back on Home asks before exiting (default; Settings › Back button).
- Import: asks whose holdings and which account, reads holder / PAN / client ID / as-on date from the file, shows differences and applies the latest. Upstox xlsx and Mehta Equities PDF (rotated pages) parsed; rows without a symbol keep the statement price.
- Settings › Brokers, banks & accounts.
- Holdings: Unlisted, delisted & zero-value section; per-stock Listing status.
- Advances / declines column list; dashboard allocation chips.

## What's new in 2.2.0
- Profiles (menu): per-person name, DOB, PAN, Aadhaar, banks; Scan PAN / Aadhaar fills them from a photo.
- FD scan: PDF / photo of an FD receipt fills bank, principal, rate, dates, FD no., maturity amount. OCR runs on the device (lib/ocr, tesseract.js). Receipt saved to Documents › FD receipts.
- FD maturity reminders (Settings): dashboard card, notifications, .ics / Google Calendar.
- Documents (menu): folders for FD receipts, ID proofs, etc.
- Analysis (menu): sector-wise (Yahoo sector data, editable), industry, concentration, asset mix by person, FD ladder + ₹5 L DICGC check, income, tax view.
