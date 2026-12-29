// 6.28: the indices come from Upstox, the same feed as the holdings.
// Run: node tests/mv628.test.js
var fs = require('fs');
var path = require('path');
var root = path.join(__dirname, '..');
function rd(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }

var fails = 0;
function check(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

var prices = rd('js/app/market/prices.js');
var market = rd('js/market.js');
var home = rd('js/app/portfolio/home.js');
var css = rd('css/app.css');

// ---- the map: one place, exact keys ----
check('every index key is written down in one place, as a literal', function () {
  var m = prices.slice(prices.indexOf('var UPX_IDX = {'), prices.indexOf('};', prices.indexOf('var UPX_IDX = {')));
  assert(m.indexOf("'^NSEI': 'NSE_INDEX|Nifty 50'") > 0, 'NIFTY 50');
  assert(m.indexOf("'^NSEBANK': 'NSE_INDEX|Nifty Bank'") > 0, 'NIFTY BANK');
  assert(m.indexOf("'^CNXIT': 'NSE_INDEX|Nifty IT'") > 0, 'NIFTY IT');
  assert(m.indexOf("'^INDIAVIX': 'NSE_INDEX|India VIX'") > 0, 'INDIA VIX');
});

check('SENSEX is the BSE index itself, not the lookalike', function () {
  var m = prices.slice(prices.indexOf('var UPX_IDX = {'), prices.indexOf('};', prices.indexOf('var UPX_IDX = {')));
  assert(m.indexOf("'^BSESN': 'BSE_INDEX|SENSEX'") > 0, 'SENSEX is BSE_INDEX|SENSEX');
  assert(m.indexOf('SNSX60') < 0, 'BSE SENSEX SIXTY is not used anywhere');
  assert(/upxIndexSeg/.test(prices) && /indexOf\('BSE_'\) === 0 \? 'BSE' : 'NSE'/.test(prices), 'and its segment is read from the key, not assumed');
});

check('no key is a stock key copied across', function () {
  var m = prices.slice(prices.indexOf('var UPX_IDX = {'), prices.indexOf('};', prices.indexOf('var UPX_IDX = {')));
  assert(m.indexOf('NSE_EQ|') < 0 && m.indexOf('BSE_EQ|') < 0, 'indices use NSE_INDEX / BSE_INDEX segments only');
  assert((m.match(/_INDEX\|/g) || []).length >= 8, 'every entry carries an index key');
});

// ---- the fetch: one call, the same feed ----
check('the indices are asked of Upstox in one batch, through the same quote function as the holdings', function () {
  assert(/function upxIndexSync\(force\)/.test(prices), 'one function');
  assert(/Upstox\.quotes\(list\)/.test(prices), 'the same quote path as the holdings');
  assert(/return \{ ys: sym, key: UPX_IDX\[sym\] \}/.test(prices), 'one instrument key per index');
  assert(/if \(!upstoxWanted\(\)/.test(prices), 'and nothing is asked when Upstox is off or locked');
});

check('the answer lands in all three places the app shows an index, so they cannot disagree', function () {
  assert(/CACHE\.indices\.q\[sym\] = Object\.assign/.test(prices), 'the Home strip');
  assert(/CACHE\.hero\[sym\] = Object\.assign/.test(prices), 'the hero cube');
  assert(/Market\.setQuote\(sym, rec\)/.test(prices), 'the ticker');
});

// ---- the ticker cannot quietly fall back to another source ----
check('the Yahoo route does not overwrite a fresh Upstox index price', function () {
  assert(/function setQuote\(sym, rec\)/.test(market), 'the ticker accepts an outside quote');
  assert(/src: 'upstox', name: o\.name/.test(market), 'and records where it came from');
  assert(/if \(o && o\.src === 'upstox' && at - \(\+o\.at \|\| 0\) < 120000\) return;/.test(market), 'a fresh Upstox index is left alone');
  assert(/onTab, tick, setQuote, state:/.test(market), 'and it is exported');
});

check('the ticker asks Upstox for the indices on its own tick', function () {
  assert(/if \(typeof upxIndexSync === 'function'\) \{ try \{ upxIndexSync\(force\); \} catch \(e\) \{ \} \}/.test(market), 'called from tick()');
});

// ---- the strip: merge, age, Old, and an honest source line ----
check('the Home strip keeps the Upstox price when the Yahoo batch comes back', function () {
  assert(/if \(u && u\.src === 'upstox' && Date\.now\(\) - \(\+u\.ts \|\| 0\) < 2 \* 60000\) m\[sym\] = u;/.test(home), 'the Upstox price wins');
  assert(/if \(typeof upxIndexSync === 'function'\) \{ try \{ upxIndexSync\(force\); \} catch \(e\) \{ \} \}/.test(home), 'and it is asked before the Yahoo batch');
});

check('a tile says its source and its time, and is marked Old past the chosen interval', function () {
  assert(/function idxSrcText\(r\)/.test(home), 'one place builds the source text');
  assert(/old: isFinite\(age\) \? age > ttl : false/.test(home), 'old is judged against the interval he chose');
  assert(/idx-old/.test(home) && /\.idx-tile\.idx-old/.test(css), 'and the tile carries the mark');
  assert(/bi\('old',/.test(home), 'in his language');
});

check('the line under the strip names the source, and names any index Upstox does not carry', function () {
  assert(/const srcLine = /.test(home), 'one source line');
  assert(/\(no Upstox key\)/.test(home), 'an index left on the old source is named, not hidden');
  assert(/Upstox \$\{/.test(home), 'and Upstox is named when it answered');
});

// ---- the build ----
check('version 6.30 everywhere, with this build in the notes', function () {
  var v = JSON.parse(rd('version.json'));
  assert(/^\d+\.\d+$/.test(v.version), 'version.json');
  assert(v.history[0].version === v.version, 'history carries it first');
  var notes = (v.notes.concat(v.history.reduce(function (a, h) { return a.concat(h.notes || []); }, [])).join(' '));
  assert(notes.indexOf('indices now come from Upstox') > 0, 'the notes say what changed');
  assert(notes.indexOf('SENSEX comes from BSE') > 0, 'including the BSE index');
  assert(rd('js/app.js').indexOf("var APP_VERSION = '" + v.version + "'") > 0, 'APP_VERSION');
  assert(rd('sw.js').indexOf("var VERSION = 'b2-web-v" + v.version + "'") > 0, 'sw.js VERSION');
  assert(rd('README.md').indexOf('# MarketPulse Pro (web app) v' + v.version) === 0, 'README title');
  assert(rd('README.md').indexOf('## New in 6.30') > 0, 'README section');
});

if (fails) { console.log('\n' + fails + ' check(s) failed'); process.exit(1); }
console.log('\nall 6.30 checks passed');
