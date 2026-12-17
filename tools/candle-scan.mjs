// Whole-market candle scan (NSE + BSE-only shares) -> data/nse/candles.json. Raw day files are cached in .cache/bhav.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const CS = createRequire(import.meta.url)('../js/candlescan.js');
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
const S = new Map();
function add(key, meta, t, o, h, l, c, v, dp, val) {
  if (![o, h, l, c].every(x => x > 0)) return;
  let b = S.get(key); if (!b) S.set(key, b = { ...meta, t: [], o: [], h: [], l: [], c: [], v: [], val: [], real: [] });
  const last = b.c.at(-1), k = last ? o / last : 1;
  if (k < 0.65 || k > 1.5) { for (const x of ['o', 'h', 'l', 'c']) b[x] = b[x].map(y => y * k); b.v = b.v.map(y => y / k); } // likely split / bonus
  b.t.push(t); b.o.push(o); b.h.push(h); b.l.push(l); b.c.push(c); b.v.push(v); b.val.push(val); b.real.push(true); b.dp = dp; b.day = t;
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
    add('N:' + r.SYMBOL, { sym: r.SYMBOL, ex: 'NSE', name: m0?.[1] || r.SYMBOL }, t, +r.OPEN_PRICE, +r.HIGH_PRICE, +r.LOW_PRICE, +r.CLOSE_PRICE, +r.TTL_TRD_QNTY, +r.DELIV_PER, +r.TURNOVER_LACS / 100);
  }
  const bse = await get(`b${iso}.csv`, `https://www.bseindia.com/download/BhavCopy/Equity/BhavCopy_BSE_CM_0_0_0_${y}${m}${d}_F_0000.CSV`);
  if (bse) for (const r of csv(bse)) {
    const m0 = byIsin.get(r.ISIN);
    if (!r.ISIN?.startsWith('INE') || m0?.[0]) continue; // NSE listing already covers it
    bseOk = true;
    add('B:' + r.ISIN, { sym: r.TckrSymb, ex: 'BSE', name: m0?.[1] || r.TckrSymb }, t, +r.OpnPric, +r.HghPric, +r.LwPric, +r.ClsPric, +r.TtlTradgVol, NaN, +r.TtlTrfVal / 1e7);
  }
}
const live = [...S.values()].filter(b => b.day === latest && b.c.length > 70);
if (live.length < 500) { console.log(`Only ${live.length} shares with enough history; nothing written.`); process.exit(1); }
const rets = live.map(b => b.c.at(-1) / b.c.at(-64) - 1).sort((a, b) => a - b), med = rets[rets.length >> 1];
let above = 0; const rows = [];
for (const b of live) {
  const x = CS.scan(b, med); if (!x) continue;
  if (x.above50) above++;
  const turn = b.val.slice(-20).reduce((a, v) => a + v, 0) / 20; // ₹ crore a day
  if (x.hit.length || x.warn.length) rows.push({ s: b.sym, x: b.ex, n: b.name, c: b.c.at(-1), ch: +((b.c.at(-1) / b.c.at(-2) - 1) * 100).toFixed(2), vr: +x.vr.toFixed(1), dp: b.dp || null, to: +turn.toFixed(2), hit: x.hit, warn: x.warn, k: x.candles, sc: x.score, st: +x.stop.toFixed(2) });
}
rows.sort((a, b) => b.sc - a.sc || b.to - a.to);
writeFileSync('data/nse/candles.json', JSON.stringify({ asOf: new Date(latest).toISOString().slice(0, 10), scanned: live.length, above50: Math.round(above / live.length * 100), bse: bseOk, rows }));
console.log(`Scanned ${live.length}, found ${rows.length}`);
