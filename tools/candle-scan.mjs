// Whole-market candle scan (NSE + BSE-only shares) -> data/nse/candles.json. Raw day files are cached in .cache/bhav.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const CS = createRequire(import.meta.url)('../js/candlescan.js');
const SIG = createRequire(import.meta.url)('../js/signals.js');
const DIR = '.cache/bhav'; mkdirSync(DIR, { recursive: true });
const list = JSON.parse(readFileSync('data/stock-list.json', 'utf8')).rows;
const byNse = new Map(list.filter(r => r[0]).map(r => [r[0], r])), byIsin = new Map(list.map(r => [r[2], r]));
const csv = t => { const [head, ...rows] = t.trim().split(/\r?\n/).map(l => l.split(',').map(x => x.trim())); return rows.map(r => Object.fromEntries(head.map((k, i) => [k, r[i]]))); };
async function get(name, url) {
  const f = `${DIR}/${name}`;
  if (existsSync(f)) return readFileSync(f, 'utf8');
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://www.bseindia.com/' }, signal: AbortSignal.timeout(30000) });
    const t = r.ok ? await r.text() : '';
    if (!t.includes(',') || t.startsWith('<')) return '';
    writeFileSync(f, t); return t;
  } catch { return ''; }
}
const FR = []; for (let n = 1; n <= 10; n++) for (let d = 1; d <= 10; d++) if (n !== d) FR.push(n / d);
const S = new Map();
function add(key, meta, t, o, h, l, c, v, dp, val) {
  if (![o, h, l, c].every(x => x > 0)) return;
  let b = S.get(key); if (!b) S.set(key, b = { ...meta, t: [], o: [], h: [], l: [], c: [], v: [], val: [], real: [], dpv: [] });
  const last = b.c.at(-1), k = last ? o / last : 1;
  // A split or a bonus is a clean ratio (1/2, 1/5, 2/3 ...) AND a day that then trades normally; a crash is neither,
  // so a 33% fall no longer rewrites the whole history.
  if ((k < 0.65 || k > 1.5) && FR.some(f => Math.abs(1 / k - f) / f <= 0.02) && (h - l) / o < Math.abs(1 - k) * 0.4) {
    for (const x of ['o', 'h', 'l', 'c']) b[x] = b[x].map(y => y * k);
    b.v = b.v.map(y => y / k);
  }
  b.t.push(t); b.o.push(o); b.h.push(h); b.l.push(l); b.c.push(c); b.v.push(v); b.val.push(val); b.real.push(true); b.dpv.push(dp); b.dp = dp; b.day = t;
}
// The benchmark for the weekly relative-strength combo: Nifty Smallcap 250 daily closes from Yahoo, turned into
// Monday-start weeks so a share and the index are always compared on the same finished week.
async function benchmark() {
  try {
    const r = await fetch('https://query1.finance.yahoo.com/v8/finance/chart/NIFTYSMLCAP250.NS?range=1y&interval=1d', { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(30000) });
    if (!r.ok) return null;
    const j = await r.json(), res = j?.chart?.result?.[0], q = res?.indicators?.quote?.[0];
    if (!res || !q) return null;
    const b = { t: [], o: [], h: [], l: [], c: [], v: [] };
    for (let k = 0; k < res.timestamp.length; k++) {
      const c = q.close[k];
      if (!(c > 0)) continue;
      b.t.push(res.timestamp[k] * 1000); b.o.push(q.open[k] || c); b.h.push(q.high[k] || c); b.l.push(q.low[k] || c); b.c.push(c); b.v.push(q.volume[k] || 0);
    }
    const w = SIG.weekly(b), jw = Math.max(0, w.days[w.days.length - 1] === 4 ? w.c.length - 1 : w.c.length - 2);
    const weeks = w.t.map(ms => Math.floor((ms + 19800000) / 864e5) - ((new Date(ms + 19800000).getUTCDay() + 6) % 7));
    const chg = n => jw >= n ? +((w.c[jw] / w.c[jw - n] - 1) * 100).toFixed(2) : null;
    return { name: 'Nifty Smallcap 250', src: 'Yahoo Finance', week: new Date(w.t[jw] + 19800000).toISOString().slice(0, 10), weeks, chg4: chg(4), chg8: chg(8) };
  } catch { return null; }
}

let latest = 0, bseOk = false;
const days = [];
for (let n = 420; n >= 0; n--) { const d = new Date(Date.now() + 19800000 - n * 864e5); if (d.getUTCDay() % 6) days.push(d.toISOString().slice(0, 10)); }
for (const iso of days) {
  const [y, m, d] = iso.split('-'), t = Date.parse(iso + 'T10:00:00Z');
  const nse = await get(`n${iso}.csv`, `https://nsearchives.nseindia.com/products/content/sec_bhavdata_full_${d}${m}${y}.csv`);
  if (!nse) continue;
  latest = t;
  for (const r of csv(nse)) {
    const m0 = byNse.get(r.SYMBOL);
    if (!/^(EQ|BE|BZ|SM|ST)$/.test(r.SERIES) || (m0 && !m0[2].startsWith('INE'))) continue;
    if (!m0 && /ETF|BEES|LIQUID|NIFTY|SENSEX|GOLD|SILVER/.test(r.SYMBOL)) continue; // an ETF that is not in stock-list.json
    add('N:' + r.SYMBOL, { sym: r.SYMBOL, ex: 'NSE', name: m0?.[1] || r.SYMBOL }, t, +r.OPEN_PRICE, +r.HIGH_PRICE, +r.LOW_PRICE, +r.CLOSE_PRICE, +r.TTL_TRD_QNTY, +r.DELIV_PER, +r.TURNOVER_LACS / 100);
  }
  const bse = await get(`b${iso}.csv`, `https://www.bseindia.com/download/BhavCopy/Equity/BhavCopy_BSE_CM_0_0_0_${y}${m}${d}_F_0000.CSV`);
  if (bse) for (const r of csv(bse)) {
    const m0 = byIsin.get(r.ISIN);
    if (!r.ISIN?.startsWith('INE') || m0?.[0]) continue; // NSE listing already covers it
    if (!/^[ABTXYM]/.test(r.SctySrs || '')) continue;    // BSE marks debt 'F' and gilts 'G': those are not shares
    bseOk = true;
    add('B:' + r.ISIN, { sym: r.TckrSymb, ex: 'BSE', name: m0?.[1] || r.TckrSymb }, t, +r.OpnPric, +r.HghPric, +r.LwPric, +r.ClsPric, +r.TtlTradgVol, NaN, +r.TtlTrfVal / 1e7);
  }
}
const bench = await benchmark();
// is the benchmark current to the same finished week the shares are on?
if (bench && bench.weeks) {
  const dow = (new Date(latest + 19800000).getUTCDay() + 6) % 7;
  const wkKey = Math.floor((latest + 19800000) / 864e5) - dow;
  const lastDone = dow === 4 ? wkKey : wkKey - 7;
  bench.aligned = bench.weeks.includes(lastDone);
  bench.shareWeek = new Date(lastDone * 864e5).toISOString().slice(0, 10);
}
const liveE = [...S.entries()].filter(([, b]) => b.day === latest && b.c.length > 70);
const live = liveE.map(([, b]) => b);
if (live.length < 500) { console.log(`Only ${live.length} shares with enough history; nothing written.`); process.exit(1); }
const day = ms => new Date(ms + 19800000).toISOString().slice(0, 10);
let above = 0; const rows = [];
const flags = {}, hist = {};   // every scanned share, not only the ones that fired: the share report reads these
for (const [key, b] of liveE) {
  const x = CS.scan(b, bench); if (!x) continue;
  if (x.above50) above++;
  const turn = b.val.slice(-20).reduce((a, v) => a + v, 0) / 20; // ₹ crore a day
  if (x.hit.length || x.warn.length) rows.push({ s: b.sym, x: b.ex, n: b.name, c: b.c.at(-1), ch: +((b.c.at(-1) / b.c.at(-2) - 1) * 100).toFixed(2), vr: +x.vr.toFixed(1), dp: b.dp || null, to: +turn.toFixed(2), hit: x.hit, warn: x.warn, k: x.candles, sc: x.score, st: +x.stop.toFixed(2) });
  const rec = { c: +b.c.at(-1).toFixed(2), ch: +((b.c.at(-1) / b.c.at(-2) - 1) * 100).toFixed(2), v: +x.vr.toFixed(1), t: +turn.toFixed(1) };
  if (b.dp === b.dp) rec.d = +b.dp.toFixed(2);
  if (x.candles.length) rec.k = x.candles;
  if (x.hit.length) { rec.h = x.hit; rec.s = x.score; rec.st = +x.stop.toFixed(2); }
  if (x.warn.length) rec.w = x.warn;
  if (Object.keys(x.why).length) rec.y = x.why;
  flags[key] = rec;
  const h0 = {};   // the last ten sessions of hits for this share, today included
  for (let k = b.c.length - 1; k >= Math.max(70, b.c.length - 10); k--) {
    const y = k === b.c.length - 1 ? x : CS.scanAt(b, bench, k);
    if (y && (y.hit.length || y.warn.length)) h0[day(b.t[k])] = y.hit.concat(y.warn);
  }
  if (Object.keys(h0).length) hist[key] = h0;
}
rows.sort((a, b) => b.sc - a.sc || b.to - a.to);
writeFileSync('data/nse/candles.json', JSON.stringify({
  asOf: new Date(latest).toISOString().slice(0, 10), scanned: live.length, above50: Math.round(above / live.length * 100), bse: bseOk,
  bench: bench || { name: 'Nifty Smallcap 250', missing: 'the index feed did not answer this run' }, rows
}));
writeFileSync('data/nse/candle-flags.json', JSON.stringify({
  v: 1, asOf: new Date(latest).toISOString().slice(0, 10), scanned: live.length,
  legend: { c: 'close', ch: 'change %', v: 'volume / 20-day average', d: 'delivery % (NSE only)', t: 'turnover, ₹ crore a day (20-day)', k: 'candles on the day', h: 'combos that fired', w: 'warnings that fired', s: 'score', st: 'stop reference', y: 'why it fired' },
  shares: flags, hist
}));
console.log(`Scanned ${live.length}, found ${rows.length}, flagged ${Object.keys(flags).length} shares, ${Object.keys(hist).length} with a hit in the last 10 sessions`);
