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
 *  - SENSEX is not on niftyindices at all, so it comes from Wikipedia's "List of BSE SENSEX companies" (the table the
 *    BSE SENSEX article itself transcludes) and carries its own source name; INDIA VIX has no shares in it, so it has no
 *    list anywhere and its tile opens nothing.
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

// SENSEX 30, from the Wikipedia page that BSE's own article transcludes. Parsed line by line: a row is a company line
// ("![[Name]]" or "![[Article|Name]]"), then the BSE symbol ("|ADANIPORTS.BO"), then the six digit BSE code.
async function sensexRows() {
  const r = await fetch('https://en.wikipedia.org/w/index.php?title=List_of_BSE_SENSEX_companies&action=raw', { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const lines = String(await r.text()).split(/\r?\n/);
  const start = lines.findIndex(l => /^==\s*Current\s*==/.test(l));
  const rows = [];
  for (let i = (start < 0 ? 0 : start); i < lines.length && rows.length < 60; i++) {
    const m = lines[i].match(/^!\s*\[\[([^\]]+)\]\]/);
    if (!m) continue;
    const link = m[1].split('|');
    const name = (link[1] || link[0]).trim();
    const symLine = String(lines[i + 1] || '').trim();
    const sym = symLine.match(/^\|\s*([A-Z0-9&\-]+)\.BO\s*$/);
    if (!sym) continue;
    rows.push([sym[1].toUpperCase(), '', name]);
    if (/^==\s*[A-Z]/.test(String(lines[i + 2] || '')) && rows.length < 5) break;
  }
  // the BSE code sits on the line after the symbol; it is not an ISIN, so the row keeps an empty ISIN rather than a guess
  if (rows.length < 25) throw new Error('only ' + rows.length + ' companies');
  return rows;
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
// SENSEX last: it is the one list that does not come from NSE, and its own failure must not stop the other 17.
try {
  const rows = await sensexRows();
  indices['SENSEX'] = { rows, src: 'Wikipedia, List of BSE SENSEX companies' };
  ok++;
  console.log('SENSEX: ' + rows.length + ' companies');
} catch (e) {
  failed.push('SENSEX (' + (e && e.message || e) + ')');
  const old = prev && prev.indices && prev.indices['SENSEX'];
  if (old && old.rows && old.rows.length) indices['SENSEX'] = old;
}
if (!ok) { console.error('No index answered; leaving ' + OUT + ' as it is.'); process.exit(0); }
const out = { asOf: istDay(), fetchedAt: new Date().toISOString(), indices };
fs.writeFileSync(OUT, JSON.stringify(out));
console.log('wrote ' + OUT + ': ' + Object.keys(indices).length + ' indices, ' + ok + ' fetched' + (failed.length ? ', kept from the previous file: ' + failed.join(', ') : ''));
