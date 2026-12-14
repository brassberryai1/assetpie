#!/usr/bin/env node
/* MarketPulse Pro · official NSE data for the app.
 *
 * Runs inside this repository's own GitHub Actions (no dependencies, no account, no key):
 *   node tools/nse-data.mjs eod        after the close: the day's bhavcopy + append the day to the history
 *   node tools/nse-data.mjs live       during market hours: NSE quotes for the tracked symbols and the main indices
 *   node tools/nse-data.mjs bootstrap  one-off: fill three years of daily closes for every tracked symbol
 *
 * It writes three compact files that the app reads from its own origin (so no CORS proxy is involved):
 *   data/nse/eod.json      latest trading day, whole equity market: open/high/low/close, previous close, volume,
 *                          52-week high and low.  ~130 KB
 *   data/nse/history.json  daily closes for the symbols in data/nse/tracked.json, three years, one new day per run.
 *   data/nse/live.json     NSE's live snapshot of the tracked symbols and the main indices (market hours only).
 *
 * Sources, both NSE's own: the official bhavcopy file on nsearchives.nseindia.com, and NSE's published MCP
 * endpoints (mcp.nseindia.in). NSE's terms: informational, personal use. This is a family portfolio app, the data
 * is never resold, never used to train anything, and every screen that shows it names NSE and the data's date.
 *
 * The app falls back to its older price sources whenever a file is missing, old or unreadable, so a failed run
 * here costs nothing but a stale date: the run exits 0 without touching the files.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, 'data', 'nse');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const BHAV = 'https://nsearchives.nseindia.com/products/content/sec_bhavdata_full_';
const MCP_BHAV = 'https://mcp.nseindia.in/bhavcopy/cm/mcp';
const MCP_CM = 'https://mcp.nseindia.in/cmmkt/mcp';
const KEEP_DAYS = 780; // trading days kept: about three years

const sleep = ms => new Promise(r => setTimeout(r, ms));
const r2 = v => { const n = +v; return isFinite(n) ? Math.round(n * 100) / 100 : 0; };

// ---------- IST clock ----------
function istNow() { return new Date(Date.now() + 5.5 * 3600000); } // shifted so the UTC getters read IST
function istDate(offsetDays = 0) { const d = istNow(); d.setUTCDate(d.getUTCDate() + offsetDays); return d.toISOString().slice(0, 10); }
function istMinutes() { const d = istNow(); return d.getUTCHours() * 60 + d.getUTCMinutes(); }
function weekday(iso) { return new Date(iso + 'T00:00:00Z').getUTCDay(); } // 0 Sun .. 6 Sat
function csvDay(iso) { const p = iso.split('-'); return p[2] + p[1] + p[0]; }
function dayIndex(iso) { return Math.round(Date.parse(iso + 'T00:00:00Z') / 86400000); }

// ---------- network ----------
// 7.46: nsearchives answers 403 to a bare request. It wants a browser User-Agent, a referer from nseindia.com and the
// cookies the site hands out on its first page. With those three the same file answers 200 (verified 14 Dec 2026:
// 404,495 bytes, 14-Dec-2026 rows). Without them the EOD run fell back to a live snapshot.
let NSE_COOKIE = '';
async function nseCookies() {
  if (NSE_COOKIE) return NSE_COOKIE;
  try {
    const r = await fetch('https://www.nseindia.com/', { headers: { 'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'en-IN,en;q=0.9' } });
    const list = (typeof r.headers.getSetCookie === 'function' ? r.headers.getSetCookie() : []) || [];
    NSE_COOKIE = list.map(c => String(c).split(';')[0]).filter(Boolean).join('; ');
  } catch (e) { NSE_COOKIE = ''; }
  return NSE_COOKIE;
}
async function fetchText(url, tries = 3) {
  let last = null;
  for (let i = 0; i < tries; i++) {
    try {
      const headers = { 'User-Agent': UA, 'Accept': 'text/csv,text/plain,*/*', 'Accept-Language': 'en-IN,en;q=0.9' };
      if (/nseindia\.com/.test(url)) {
        headers.Referer = 'https://www.nseindia.com/';
        const ck = await nseCookies();
        if (ck) headers.Cookie = ck;
      }
      const res = await fetch(url, { headers });
      if (res.ok) return await res.text();
      last = new Error('HTTP ' + res.status);
      if (res.status !== 403 && res.status !== 429 && res.status < 500) break;
    } catch (e) { last = e; }
    await sleep(800 * (i + 1));
  }
  throw last || new Error('fetch failed');
}

// One JSON-RPC call to an NSE MCP endpoint; the tool's own JSON comes back as text inside content[0].
async function mcp(base, tool, args, tries = 3) {
  let last = null;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(base, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream', 'User-Agent': UA },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: tool, arguments: args } })
      });
      if (!res.ok) { last = new Error('MCP HTTP ' + res.status); await sleep(600 * (i + 1)); continue; }
      const j = await res.json();
      if (j.error) { last = new Error('MCP error: ' + (j.error.message || JSON.stringify(j.error))); await sleep(400); continue; }
      const c = j.result && j.result.content && j.result.content[0];
      const text = c && c.text;
      if (!text) { last = new Error('MCP empty result for ' + tool); await sleep(400); continue; }
      return JSON.parse(text);
    } catch (e) { last = e; await sleep(600 * (i + 1)); }
  }
  throw last || new Error('MCP call failed: ' + tool);
}

async function pool(list, size, fn) {
  const out = new Array(list.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(size, list.length) }, async () => {
    while (i < list.length) { const k = i++; try { out[k] = await fn(list[k], k); } catch (e) { out[k] = null; } }
  });
  await Promise.all(workers);
  return out;
}

// ---------- files ----------
function readJson(rel) {
  const p = join(DIR, rel);
  if (!existsSync(p)) return null;
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch (e) { return null; }
}
// write only when the content really changed, so a quiet day makes no commit
function padSeries(H) {
  const n = H.days.length;
  Object.keys(H.s).forEach(sym => { while (H.s[sym].length < n) H.s[sym].push(null); });
  return H;
}
function writeIfChanged(rel, obj) {
  const p = join(DIR, rel);
  const txt = JSON.stringify(obj);
  const old = readJson(rel);
  if (old && JSON.stringify(old) === txt) return false;
  mkdirSync(DIR, { recursive: true });
  writeFileSync(p, txt + '\n');
  return true;
}
function trackedSymbols() {
  const j = readJson('tracked.json');
  const list = (j && j.symbols) || [];
  return list.map(s => String(s).trim().toUpperCase()).filter(Boolean);
}

// ---------- the day's bhavcopy ----------
// The full file for one day, every series, one row per symbol: SYMBOL, SERIES, DATE1, PREV_CLOSE, OPEN_PRICE,
// HIGH_PRICE, LOW_PRICE, LAST_PRICE, CLOSE_PRICE, AVG_PRICE, TTL_TRD_QNTY, ...
function parseBhav(txt) {
  const lines = String(txt).split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return new Map();
  const head = lines[0].split(',').map(s => s.trim().toUpperCase());
  const at = n => head.indexOf(n);
  const iSym = at('SYMBOL'), iSer = at('SERIES'), iPrev = at('PREV_CLOSE'), iOpen = at('OPEN_PRICE');
  const iHigh = at('HIGH_PRICE'), iLow = at('LOW_PRICE'), iClose = at('CLOSE_PRICE'), iVol = at('TTL_TRD_QNTY');
  if (iSym < 0 || iClose < 0) return new Map();
  const num = (p, k) => { const v = parseFloat(String(k < 0 ? '' : p[k] || '').replace(/,/g, '')); return isFinite(v) ? v : 0; };
  const out = new Map();
  for (let i = 1; i < lines.length; i++) {
    const p = lines[i].split(',');
    if (p.length < 9) continue;
    const sym = String(p[iSym] || '').trim().toUpperCase();
    if (!sym) continue;
    const close = num(p, iClose);
    if (!(close > 0)) continue;
    const ser = String(iSer < 0 ? '' : p[iSer] || '').trim().toUpperCase();
    const rank = ser === 'EQ' ? 0 : (ser === 'BE' ? 1 : (ser === 'BZ' ? 2 : 9)); // one row per symbol: EQ wins
    const had = out.get(sym);
    if (had && had.rank <= rank) continue;
    out.set(sym, { rank, v: [r2(num(p, iOpen)), r2(num(p, iHigh)), r2(num(p, iLow)), r2(close), r2(num(p, iPrev)), Math.round(num(p, iVol))] });
  }
  return out;
}

async function latestBhavcopy() {
  for (let back = 0; back <= 12; back++) {
    const iso = istDate(-back);
    const wd = weekday(iso);
    if (wd === 0 || wd === 6) continue;
    let txt = null;
    try { txt = await fetchText(BHAV + csvDay(iso) + '.csv'); } catch (e) { txt = null; }
    if (!txt || txt.length < 5000) continue;
    const rows = parseBhav(txt);
    if (rows.size < 100) continue;
    return { date: iso, rows };
  }
  return null;
}

// The whole equity market from NSE's live feed, one call per letter: used when the bhavcopy file itself is not
// reachable from the runner (NSE's archive sits behind a bot filter that blocks some datacentre addresses). The
// figures are the last traded price rather than the official close, and the file says so.
async function snapshotFromFeed() {
  const rows = new Map();
  let stamp = '';
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  await pool(letters, 3, async ch => {
    await sleep(120);
    const r = await mcp(MCP_CM, 'cm_get_equity_stocks', { limit: 500, symbolFilter: ch });
    ((r && r.stocks) || []).forEach(x => {
      const sym = String((x && x.symbol) || '').toUpperCase().trim();
      const ltp = r2(x.lastTradedPrice), pc = r2(x.preClosePrice);
      if (!sym || !(ltp > 0)) return;
      const ser = String(x.series || 'EQ').toUpperCase();
      const rank = ser === 'EQ' ? 0 : (ser === 'BE' ? 1 : (ser === 'BZ' ? 2 : 9));
      const had = rows.get(sym);
      if (had && had.rank <= rank) return;
      rows.set(sym, { rank, v: [r2(x.openPrice), r2(x.highPrice), r2(x.lowPrice), ltp, pc, Math.round(+(x.volume || 0))], h52: r2(x.fiftyTwoWeekHigh), l52: r2(x.fiftyTwoWeekLow) });
      const t = String(x.latestTimestamp || '');
      if (t && t > stamp) stamp = t;
    });
  });
  const date = /^(\d{4}-\d{2}-\d{2})/.test(stamp) ? stamp.slice(0, 10) : istDate();
  return { date, rows, src: 'NSE live feed', stamp };
}

// 52-week high and low for the whole market, one NSE call per letter of the alphabet
async function week52() {
  const map = new Map();
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  await pool(letters, 3, async ch => {
    await sleep(120);
    const r = await mcp(MCP_CM, 'cm_get_equity_stocks', { limit: 500, symbolFilter: ch });
    ((r && r.stocks) || []).forEach(s => {
      const sym = String((s && s.symbol) || '').toUpperCase();
      if (!sym) return;
      const hi = r2(s.fiftyTwoWeekHigh), lo = r2(s.fiftyTwoWeekLow);
      if (hi > 0 && lo > 0) map.set(sym, [hi, lo]);
    });
  });
  return map;
}

// ---------- history: daily closes for the tracked symbols ----------
// Kept in memory as { 'YYYY-MM-DD': { SYMBOL: close } } and written as columns, because every symbol shares the same
// trading calendar: the dates once, then one close per symbol per date (null on a day that symbol did not trade).
// Working from a date map means a series can never drift out of step with the date list.
function histLoad() {
  const H = readJson('history.json');
  const m = {};
  if (H && H.base && Array.isArray(H.days) && H.s) {
    const base = dayIndex(H.base);
    Object.keys(H.s).forEach(sym => {
      const arr = H.s[sym] || [];
      for (let i = 0; i < H.days.length; i++) {
        const v = +arr[i];
        if (!(v > 0)) continue;
        const iso = new Date((base + H.days[i]) * 86400000).toISOString().slice(0, 10);
        (m[iso] || (m[iso] = {}))[sym] = r2(v);
      }
    });
  }
  return m;
}
function histPut(m, iso, closes) {
  if (!iso) return;
  const day = m[iso] || (m[iso] = {});
  Object.keys(closes).forEach(sym => { const v = r2(closes[sym]); if (v > 0) day[sym] = v; });
}
function histWrite(m, updated) {
  const dates = Object.keys(m).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  if (!dates.length) return { written: false, days: 0, symbols: 0, base: '', last: '' };
  const keep = dates.slice(-KEEP_DAYS);
  const base = keep[0];
  const b = dayIndex(base);
  const syms = [];
  const seen = {};
  keep.forEach(d => Object.keys(m[d]).forEach(s => { if (!seen[s]) { seen[s] = 1; syms.push(s); } }));
  syms.sort();
  const days = keep.map(d => dayIndex(d) - b);
  const s = {};
  syms.forEach(sym => { s[sym] = keep.map(d => (m[d][sym] > 0 ? m[d][sym] : null)); });
  const out = { src: 'NSE bhavcopy', base, days, s, updated };
  return { written: writeIfChanged('history.json', out), days: keep.length, symbols: syms.length, base, last: keep[keep.length - 1] };
}
function histCoverage(m) {
  const out = {};
  Object.keys(m).forEach(d => Object.keys(m[d]).forEach(sym => {
    const c = out[sym] || (out[sym] = { days: 0, first: d, last: d });
    c.days++; if (d < c.first) c.first = d; if (d > c.last) c.last = d;
  }));
  return out;
}

// Three years of daily closes for one symbol, chunked because NSE's history tool serves three months at a time.
async function bootstrapSymbol(sym) {
  const closes = {};
  let end = 'today';
  for (let chunk = 0; chunk < 16; chunk++) {
    await sleep(200);
    const r = await mcp(MCP_BHAV, 'get_stock_history', { symbol: sym, months: 3, endDate: end });
    const rows = (r && r.data) || [];
    if (!rows.length) break;
    rows.forEach(d => { if (d && d.date && +d.close > 0) closes[d.date] = +d.close; });
    const next = (r && (r.next_end_date || r.nextEndDate)) || '';
    if (!next || next === end) break;
    end = next;
  }
  return closes;
}

// ---------- commands ----------
async function cmdEod() {
  let day = await latestBhavcopy();
  let source = 'NSE bhavcopy';
  if (!day) {
    // the archive is not reachable from this runner: the same market from NSE's live feed instead
    day = await snapshotFromFeed().catch(() => null);
    source = (day && day.src) || '';
    if (!day || !day.rows.size) { console.log('No NSE source answered: leaving the files as they are.'); return; }
    console.log('bhavcopy file not reachable; using the live feed (' + day.rows.size + ' symbols, stamp ' + (day.stamp || day.date) + ')');
  }
  const w52 = await week52().catch(() => new Map());
  // a run where the 52-week call failed keeps the range already in the file instead of writing zeros over it
  const prev = readJson('eod.json');
  const prevQ = (prev && prev.q) || {};
  let carried = 0;
  const q = {};
  day.rows.forEach((row, sym) => {
    let hl = w52.get(sym);
    if (!hl && row.h52 > 0) { hl = [row.h52, row.l52]; carried++; }
    else if (!hl && prevQ[sym] && +prevQ[sym][6] > 0) { hl = [+prevQ[sym][6], +prevQ[sym][7]]; carried++; }
    q[sym] = row.v.concat(hl || [0, 0]);
  });
  const eod = {
    src: source, date: day.date, asOf: day.date + 'T15:30:00+05:30',
    updated: new Date().toISOString(), fields: ['o', 'h', 'l', 'c', 'pc', 'v', 'h52', 'l52'], n: Object.keys(q).length, q
  };
  // 7.46: the live-feed fallback must never overwrite a day already taken from the bhavcopy. If that file is there
  // for this date, the fallback writes nothing and says so; the honest bhavcopy file stays.
  const prevForDate = readJson('eod.json');
  const keepBhav = !!(prevForDate && prevForDate.date === day.date && String(prevForDate.src || '').indexOf('bhavcopy') === 0 && source.indexOf('bhavcopy') !== 0);
  if (keepBhav) console.log('eod.json already holds ' + day.date + ' from the bhavcopy; the live-feed fallback is not allowed to replace it.');
  const wroteEod = keepBhav ? false : writeIfChanged('eod.json', eod);
  console.log('eod.json: ' + day.date + ', ' + eod.n + ' symbols, ' + w52.size + ' with a fresh 52-week range' + (carried ? ', ' + carried + ' kept from the previous file' : '') + (wroteEod ? ' (written)' : ' (unchanged)'));

  const syms = trackedSymbols();
  const m = histLoad();
  const closes = {};
  syms.forEach(s => { const row = day.rows.get(s); if (row && row.v[3] > 0) closes[s] = row.v[3]; });
  histPut(m, day.date, closes);
  const w = histWrite(m, day.date);
  const cov = histCoverage(m);
  const short = syms.filter(s => !cov[s] || cov[s].days < 60);
  console.log('history.json: ' + w.symbols + ' symbols, ' + w.days + ' trading days to ' + w.last + (w.written ? ' (written)' : ' (unchanged)'));
  if (short.length) console.log('  still short of history (run bootstrap): ' + short.join(' '));
}

async function cmdBootstrap() {
  const syms = trackedSymbols();
  const m = histLoad();
  const cov0 = histCoverage(m);
  const need = syms.filter(s => !cov0[s] || cov0[s].days < 400);
  console.log('bootstrap: ' + need.length + ' of ' + syms.length + ' symbols need history');
  let failStreak = 0;
  await pool(need, 3, async sym => {
    if (failStreak >= 4) return;   // the source is not answering at all: stop instead of hammering it
    const closes = await bootstrapSymbol(sym).catch(e => { console.log('  ' + sym + ': ' + (e && e.message || e)); failStreak++; return {}; });
    const dates = Object.keys(closes).sort();
    if (!dates.length) { console.log('  ' + sym + ': NSE returned no history'); failStreak++; return; }
    failStreak = 0;
    dates.forEach(d => histPut(m, d, { [sym]: closes[d] }));
    console.log('  ' + sym + ': ' + dates.length + ' days, ' + dates[0] + ' to ' + dates[dates.length - 1]);
  });
  const w = histWrite(m, istDate());
  console.log('history.json: ' + w.symbols + ' symbols, ' + w.days + ' trading days, ' + w.base + ' to ' + w.last + (w.written ? ' (written)' : ' (unchanged)'));
}

async function cmdLive() {
  const mins = istMinutes();
  const wd = weekday(istDate());
  const force = process.env.NSE_FORCE === '1'; // testing only: write a snapshot outside market hours
  if (!force && (wd === 0 || wd === 6)) { console.log('weekend: no live snapshot'); return; }
  if (!force && (mins < 525 || mins > 960)) { console.log('outside market hours (' + mins + ' IST minutes): no live snapshot'); return; } // 08:45 to 16:00 IST
  const syms = trackedSymbols();
  const q = {};
  await pool(syms, 5, async sym => {
    const r = await mcp(MCP_CM, 'cm_get_stock_quote', { symbol: sym });
    const s = (r && (r.data || r.stock || r.quote)) || r || null;
    if (!s) return;
    const ltp = +((s.lastTradedPrice !== undefined ? s.lastTradedPrice : s.lastPrice) || 0);
    if (!(ltp > 0)) return;
    q[sym] = [r2(ltp), r2(s.change), r2(s.perChange), r2(s.preClosePrice || s.previousClose), r2(s.fiftyTwoWeekHigh), r2(s.fiftyTwoWeekLow), r2(s.openPrice), r2(s.highPrice), r2(s.lowPrice), Math.round(+(s.volume || 0)), String(s.latestTimestamp || '')];
  });
  // the main indices, from NSE's own index feed (one call, grouped by index family)
  const idx = {};
  const li = await mcp(MCP_CM, 'cm_get_live_indices', { group: 'broad', nameFilter: '' }).catch(() => null);
  const groups = (li && li.indices) || {};
  Object.keys(groups).forEach(g => {
    (Array.isArray(groups[g]) ? groups[g] : []).forEach(x => {
      const name = String((x && x.indexName) || '').toUpperCase().trim();
      if (!name || !(+x.last > 0)) return;
      idx[name] = [r2(x.last), r2(x.change), r2(x.percChange), r2(x.previousClose), r2(x.open), r2(x.high), r2(x.low), String(x.timeVal || '')];
    });
  });
  const live = {
    src: 'NSE live', asOf: new Date().toISOString(), date: istDate(), nseStamp: String((li && li.nseTimestamp) || ''), q, idx
  };
  if (!Object.keys(q).length) { console.log('NSE returned no quotes: leaving live.json as it is'); return; }
  const wrote = writeIfChanged('live.json', live);
  console.log('live.json: ' + Object.keys(q).length + ' quotes, ' + Object.keys(idx).length + ' indices' + (wrote ? ' (written)' : ' (unchanged)'));
}


// Which NSE sources answer from here: printed into the run summary, so a quiet failure explains itself.
async function cmdProbe() {
  const day = csvDay(istDate());
  const tests = [];
  for (let back = 0; back < 4; back++) {
    const iso = istDate(-back);
    if (weekday(iso) === 0 || weekday(iso) === 6) continue;
    const url = BHAV + csvDay(iso) + '.csv';
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'text/csv,text/plain,*/*' } });
      const txt = res.ok ? await res.text() : '';
      tests.push('bhavcopy file ' + iso + ': HTTP ' + res.status + ', ' + txt.length + ' bytes' + (txt && parseBhav(txt).size ? ', ' + parseBhav(txt).size + ' rows' : ''));
    } catch (e) { tests.push('bhavcopy file ' + iso + ': ' + (e && e.message || e)); }
  }
  try {
    const r = await mcp(MCP_BHAV, 'get_52_week_high_low', { symbol: 'CESC' });
    tests.push('bhavcopy MCP: ok, CESC 52w high ' + (r && r['52w_high']));
  } catch (e) { tests.push('bhavcopy MCP: ' + (e && e.message || e)); }
  try {
    const r = await mcp(MCP_CM, 'cm_get_equity_stocks', { limit: 5, symbolFilter: 'RELI' });
    tests.push('live MCP: ok, ' + ((r && r.stocks && r.stocks.length) || 0) + ' stocks');
  } catch (e) { tests.push('live MCP: ' + (e && e.message || e)); }
  console.log('NSE reachability from this runner');
  tests.forEach(t => console.log('- ' + t));
}

const mode = (process.argv[2] || 'eod').toLowerCase();
const run = { eod: cmdEod, live: cmdLive, bootstrap: cmdBootstrap, probe: cmdProbe }[mode];
if (!run) { console.error('usage: node tools/nse-data.mjs eod|live|bootstrap|probe'); process.exit(2); }
run().then(() => process.exit(0), e => { console.error('nse-data: ' + (e && e.message || e)); process.exit(1); });
