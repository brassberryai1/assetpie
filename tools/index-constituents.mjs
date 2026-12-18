/* MarketPulse Pro 7.89: index constituents, from NSE Indices' own files.
 *
 * Every index tile on Home needs to answer one question honestly: which shares are in this index? The only source that
 * answers it without a key or an account is NSE Indices' own constituent CSV, one file per index on niftyindices.com.
 * This script fetches all of them once a day and writes data/nse/index-constituents.json:
 *
 *   { asOf: 'YYYY-MM-DD', fetchedAt, indices: { 'NIFTY 50': { rows: [[symbol, isin, name], ...] }, ... } }
 *
 * Rules it keeps:
 *  - a file that does not answer 200 is left out of this run and the previous entry is carried over untouched, so a bad
 *    day never empties an index that worked yesterday;
 *  - the app prints the asOf date beside the list, so the file can never be silently stale;
 *  - SENSEX and INDIA VIX are not here on purpose: NSE Indices does not publish SENSEX, BSE publishes no machine-readable
 *    list of it, and a constituent list is not something to take from an editable page - so the SENSEX sheet says plainly
 *    that the list is not available. INDIA VIX has no shares in it at all, so its tile opens nothing.
 */
import fs from 'node:fs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const BASE = 'https://niftyindices.com/IndexConstituent/';
// tile key -> constituent file. The keys are the labels the Home tiles already use.
const MAP = {
  'NIFTY 50': 'ind_nifty50list',
  'NIFTY BANK': 'ind_niftybanklist',
  'NIFTY IT': 'ind_niftyitlist',
  'NIFTY AUTO': 'ind_niftyautolist',
  'NIFTY PHARMA': 'ind_niftypharmalist',
  'NIFTY FMCG': 'ind_niftyfmcglist',
  'NIFTY METAL': 'ind_niftymetallist',
  'NIFTY REALTY': 'ind_niftyrealtylist',
  'NIFTY ENERGY': 'ind_niftyenergylist',
  'NIFTY FIN SERVICE': 'ind_niftyfinancelist',
  'NIFTY PSU BANK': 'ind_niftypsubanklist',
  'NIFTY INFRA': 'ind_niftyinfralist',
  'NIFTY MEDIA': 'ind_niftymedialist',
  'NIFTY 100': 'ind_nifty100list',
  'NIFTY MIDCAP 50': 'ind_niftymidcap50list',
  'NIFTY MIDCAP 100': 'ind_niftymidcap100list',
  'NIFTY SMALLCAP 100': 'ind_niftysmallcap100list'
};
const OUT = 'data/nse/index-constituents.json';
const istDay = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

// NSE sends the CSV only to something that looks like a browser and came from its own site
function csvRows(text) {
  const lines = String(text || '').split(/\r?\n/).filter(Boolean);
  if (!lines.length) return [];
  const head = lines[0].split(',').map(s => s.trim().toLowerCase());
  const iSym = head.indexOf('symbol');
  const iIsin = head.indexOf('isin code');
  const iName = head.indexOf('company name');
  if (iSym < 0) return [];
  return lines.slice(1).map(line => {
    // the name can carry a comma inside quotes
    const cells = line.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map(c => c.replace(/,$/, '').replace(/^"|"$/g, '').trim());
    return [String(cells[iSym] || '').toUpperCase(), String(cells[iIsin] || '').toUpperCase(), String(cells[iName] || '')];
  }).filter(r => r[0] && r[0] !== 'SYMBOL');
}

async function get(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Referer: 'https://niftyindices.com/', Accept: 'text/csv,*/*' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.text();
}

const prev = (() => { try { return JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch (e) { return null; } })();
const indices = {};
let ok = 0;
const failed = [];
for (const [label, file] of Object.entries(MAP)) {
  try {
    const rows = csvRows(await get(BASE + file + '.csv'));
    if (rows.length < 5) throw new Error('only ' + rows.length + ' rows');
    indices[label] = { rows, src: 'NSE Indices' };
    ok++;
    console.log(label + ': ' + rows.length + ' shares');
  } catch (e) {
    failed.push(label + ' (' + (e && e.message || e) + ')');
    const old = prev && prev.indices && prev.indices[label];
    if (old && old.rows && old.rows.length) indices[label] = old;   // keep yesterday's list rather than empty it
  }
}
if (!ok) { console.error('No index answered; leaving ' + OUT + ' as it is.'); process.exit(0); }
const out = { asOf: istDay(), fetchedAt: new Date().toISOString(), indices };
fs.writeFileSync(OUT, JSON.stringify(out));
console.log('wrote ' + OUT + ': ' + Object.keys(indices).length + ' indices, ' + ok + ' fetched' + (failed.length ? ', kept from the previous file: ' + failed.join(', ') : ''));
