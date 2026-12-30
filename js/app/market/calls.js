/* 6.104: Live calls - broker calls that the brokers themselves published, read once when this build was made.
 * 7.02: adds the World tab - global houses' calls on companies listed outside India, from a free dated table.
 *
 * The rules this screen lives by, all of them from things he has said:
 *   - Nothing here is our opinion. Every row names the broker and the date of the call, and links the page it came
 *     from. A call without a published target shows no upside at all.
 *   - The upside is worked out here, from the target the broker published and the app's own live price. We never
 *     print the source's own upside number: that one is frozen on the day of the call and would read as today's.
 *   - No price on this device means no upside, said in words, never a zero and never a borrowed figure.
 *   - The list is a snapshot. The screen says the day it was taken, and that it refreshes with each app update.
 *   - No term and no derivatives. Neither is published by a free source, so neither is shown - see the footer.
 *   - 7.02: a target is printed in the currency the source printed it in. A dollar target never wears a rupee sign.
 */
var CALLS = { data: null, err: '', filter: 'all', broker: '', busy: false, priced: 0,
  market: 'india', world: null, worldErr: '', wfilter: 'new', wbroker: '' };


// 7.02: the World list loads on its own, so a failure there never touches the Indian list and the other way round
/* 7.02: the World list is read on the device from Analyst Ledger's public page; no copy of it travels in the build.
 * Their terms allow reading and sharing their pages for personal, non-commercial use and give no right to republish
 * the table, so it is not bundled. It is read once a day, held on the device for that day only, and every row keeps
 * the link to the report it came from. If the read fails the screen says so and links out - there is deliberately no
 * older copy to fall back to, because an old copy would read as today's list. */
var WORLD_SRC_NAME = 'Analyst Ledger';
var WORLD_SRC_URL = 'https://analystledger.com/index.html';
var WORLD_CACHE_KEY = 'fp_calls_world_v1';

// Top 12 international brokerage houses active on Indian stocks (plus 6 notable mid-cap/sector houses).
// Note: global houses publish India calls primarily via news feeds (Moneycontrol, ET Markets, CNBC-TV18, NDTV Profit),
// not free public tables, so every house card links to a live India-filtered news search and never fabricates calls.
var CALLS_WORLD_TOP = [
  { name: 'Jefferies', site: 'https://www.jefferies.com/', region: 'USA', match: /jefferies/i },
  { name: 'Nomura', site: 'https://www.nomura.com/', region: 'Japan', match: /nomura/i },
  { name: 'Goldman Sachs', site: 'https://www.goldmansachs.com/', region: 'USA', match: /goldman/i },
  { name: 'Morgan Stanley', site: 'https://www.morganstanley.com/', region: 'USA', match: /morgan stanley/i },
  { name: 'CLSA', site: 'https://www.clsa.com/', region: 'Hong Kong', match: /\bclsa\b/i },
  { name: 'J.P. Morgan', site: 'https://www.jpmorgan.com/', region: 'USA', match: /j\.?\s*p\.?\s*morgan|jpmorgan/i },
  { name: 'Citi', site: 'https://www.citigroup.com/', region: 'USA', note: 'Citigroup', match: /\bciti\b|citigroup/i },
  { name: 'UBS', site: 'https://www.ubs.com/', region: 'Switzerland', note: 'Credit Suisse merged into UBS', match: /\bubs\b|credit suisse/i },
  { name: 'Macquarie', site: 'https://www.macquarie.com/', region: 'Australia', match: /macquarie/i },
  { name: 'BofA Securities', site: 'https://business.bofa.com/', region: 'USA', note: 'Bank of America', match: /bofa|bank of america|merrill/i },
  { name: 'HSBC', site: 'https://www.hsbc.com/', region: 'UK / Hong Kong', match: /\bhsbc\b/i },
  { name: 'Bernstein', site: 'https://www.bernstein.com/', region: 'USA', match: /bernstein/i }
];
var CALLS_WORLD_MORE = [
  { name: 'Investec', site: 'https://www.investec.com/', region: 'UK / South Africa', note: 'Active on midcaps & financials', match: /investec/i },
  { name: 'BNP Paribas', site: 'https://group.bnpparibas/en/', region: 'France', match: /bnp\s*paribas/i },
  { name: 'Barclays', site: 'https://home.barclays/', region: 'UK', match: /barclays/i },
  { name: 'Deutsche Bank', site: 'https://www.db.com/', region: 'Germany', match: /deutsche/i },
  { name: 'Daiwa', site: 'https://www.daiwa-grp.jp/english/', region: 'Japan', match: /daiwa/i },
  { name: 'Société Générale', site: 'https://www.societegenerale.com/en', region: 'France', match: /soci[eé]t[eé]\s*g[eé]n[eé]rale|socgen/i }
];
var CALLS_WORLD_ALL = CALLS_WORLD_TOP.concat(CALLS_WORLD_MORE);

function callsWorldHouseDef(name) {
  if (!name) return null;
  for (var i = 0; i < CALLS_WORLD_ALL.length; i++) {
    if (CALLS_WORLD_ALL[i].name === name) return CALLS_WORLD_ALL[i];
  }
  return null;
}
function callsWorldMatchesHouse(c, houseName) {
  if (!houseName) return true;
  if (!c || !c.broker) return false;
  var def = callsWorldHouseDef(houseName);
  if (def && def.match) return def.match.test(c.broker);
  return c.broker === houseName;
}
function callsWorldNewsUrl(name) {
  var q = '"' + name + '" India (target OR buy OR sell OR rating) (Moneycontrol OR "ET Markets" OR "CNBC-TV18" OR "NDTV Profit")';
  return 'https://news.google.com/search?q=' + encodeURIComponent(q) + '&hl=en-IN&gl=IN&ceid=IN:en';
}
function callsWorldHouseCount(list, h) {
  var n = 0;
  for (var i = 0; i < (list || []).length; i++) {
    if (h.match && h.match.test(list[i].broker || '')) n++;
  }
  return n;
}
function callsWorldHouseRowHtml(h, list, active) {
  var n = callsWorldHouseCount(list, h);
  var meta = h.region + (h.note ? ' \u00b7 ' + h.note : '') + (n ? ' \u00b7 ' + n + (n === 1 ? ' global call' : ' global calls') : '');
  var filterBtn = n
    ? '<button type="button" class="cl-chip' + (active === h.name ? ' on' : '') + '" data-clbroker="' + esc(h.name) + '">Show ' + n + '</button>'
    : '';
  return '<div class="cl-house cl-whouse">'
    + '<div class="cl-main"><div class="cl-name">' + esc(h.name) + '</div>'
    + '<div class="cl-meta">' + esc(meta) + '</div></div>'
    + '<div class="cl-wacts">' + filterBtn
    + (h.site ? '<a class="cl-go" href="' + esc(h.site) + '" target="_blank" rel="noopener" title="Open ' + esc(h.name) + '\u2019s own site">Open \u2197</a>' : '')
    + '<a class="cl-go" href="' + esc(callsWorldNewsUrl(h.name)) + '" target="_blank" rel="noopener">India calls \u2197</a></div></div>';
}
function callsWorldTopChipsHtml(list, active) {
  var out = '<button type="button" class="cl-chip cl-chip-all' + (active ? '' : ' on') + '" data-clbroker="">All houses <small>' + (list ? list.length : 0) + '</small></button>';
  out += CALLS_WORLD_TOP.map(function (h) {
    var n = callsWorldHouseCount(list, h);
    return '<button type="button" class="cl-chip' + (active === h.name ? ' on' : '') + (n ? '' : ' cl-chip-quiet') + '" data-clbroker="' + esc(h.name) + '">'
      + esc(h.name) + '<small>' + (n ? n : '\u2014') + '</small></button>';
  }).join('');
  return out;
}
function callsWorldDirectoryHtml(list, active) {
  var topRows = CALLS_WORLD_TOP.map(function (h) { return callsWorldHouseRowHtml(h, list, active); }).join('');
  var moreRows = CALLS_WORLD_MORE.map(function (h) { return callsWorldHouseRowHtml(h, list, active); }).join('');
  return '<div class="card cl-list cl-houses">'
    + '<div class="cl-listhead">Top 12 global brokerages active in India</div>'
    + '<div class="hint" style="margin:0 0 8px">' + esc('Foreign houses rarely publish free tables on Trendlyne. Their India Buy/Sell targets appear in Moneycontrol, ET Markets, CNBC-TV18 and NDTV Profit — each button opens live India-filtered news for that house.') + '</div>'
    + topRows
    + '<details class="cl-wmore"><summary>More foreign brokerages (' + CALLS_WORLD_MORE.length + ' · midcaps &amp; sector calls)</summary>' + moreRows + '</details>'
    + '</div>';
}

function callsWorldDay() {
  var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function callsWorldTxt(el) { return el ? String(el.textContent || '').replace(/\s+/g, ' ').trim() : ''; }
// 'US$225.00 - was US$202.00' -> { old: 202, now: 225, cur: 'USD' }. A dash means the page published no target.
function callsWorldMoneyCell(t) {
  t = String(t || '').trim();
  if (!t || t === '\u2014' || t === '-' || t === '\u2013') return { old: null, now: null, cur: '' };
  var cur = '';
  if (/C\$/.test(t)) cur = 'CAD'; else if (/\$/.test(t)) cur = 'USD';
  else if (/\u00a3/.test(t)) cur = 'GBP'; else if (/\u20ac/.test(t)) cur = 'EUR';
  var vals = (t.replace(/,/g, '').match(/[0-9]+(?:\.[0-9]+)?/g) || []).map(Number)
    .filter(function (n) { return isFinite(n); });
  if (!vals.length) return { old: null, now: null, cur: cur };
  if (vals.length >= 2) return { old: vals[0], now: vals[vals.length - 1], cur: cur };
  return { old: null, now: vals[0], cur: cur };
}
// 'Neutral -> Overweight' keeps both; a single rating is the new one.
function callsWorldRatingCell(t) {
  var parts = String(t || '').split(/\u2192|&rarr;|\u279d/)
    .map(function (p) { return p.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
  if (!parts.length) return { old: '', now: '' };
  if (parts.length === 1) return { old: '', now: parts[0] };
  return { old: parts[0], now: parts[parts.length - 1] };
}
// Reads the dated ratings table off the page. Anything the page does not say stays empty; nothing is filled in.
function callsParseWorld(html, docFor) {
  var doc;
  if (docFor) doc = docFor(String(html || ''));
  else {
    if (typeof DOMParser !== 'function') return null;
    doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
  }
  var table = doc && doc.querySelector('table');
  if (!table) return null;
  var trs = table.querySelectorAll('tr'), out = [];
  for (var i = 0; i < trs.length; i++) {
    var td = trs[i].querySelectorAll('td');
    if (td.length < 7) continue;
    var date = callsWorldTxt(td[0]);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    var tk = td[1].querySelector('a.tk') || td[1].querySelector('a');
    if (!tk) continue;
    var symbol = callsWorldTxt(tk), stock = callsWorldTxt(td[1].querySelector('.sub')) || symbol;
    var fa = td[2].querySelector('a');
    var analyst = callsWorldTxt(fa), firm = callsWorldTxt(td[2].querySelector('.sub')) || analyst;
    if (!firm) continue;
    var rating = callsWorldRatingCell(callsWorldTxt(td[4]));
    var money = callsWorldMoneyCell(callsWorldTxt(td[5]));
    var link = td.length > 7 ? td[7].querySelector('a') : null;
    out.push({ broker: firm, analyst: analyst && analyst !== firm ? analyst : '', date: date, stock: stock,
      symbol: symbol, call: rating.now, prevCall: rating.old, action: callsWorldTxt(td[3]),
      target: money.now, prevTarget: money.old, currency: money.cur,
      src: WORLD_SRC_NAME, url: WORLD_SRC_URL, orig: link ? link.href : '' });
  }
  if (!out.length) return null;
  var seen = {}, keep = [];
  for (var j = 0; j < out.length; j++) {
    var c = out[j], k = [c.broker, c.date, c.symbol, c.action, c.call, c.target].join('|');
    if (seen[k]) continue;
    seen[k] = 1; keep.push(c);
  }
  keep.sort(function (a, b) { return a.date < b.date ? 1 : (a.date > b.date ? -1 : 0); });
  return { calls: keep, asOf: keep[0].date, readOn: callsWorldDay(),
    sources: [{ name: WORLD_SRC_NAME, url: WORLD_SRC_URL }] };
}

// 7.206: a failed read never leaves a dead screen. The last good read on this device is used first, then the dated
// copy read on this device; the screen says which one it is showing and from when. Nothing is invented.
function callsWorldFallback(reason) {
  CALLS.worldErr = reason || 'the page could not be reached';
  CALLS.worldStale = '';
  var held = null;
  try { held = JSON.parse(localStorage.getItem(WORLD_CACHE_KEY) || 'null'); } catch (e) { held = null; }
  if (held && held.calls && held.calls.length) { CALLS.world = held; CALLS.worldStale = 'device'; return held; }
  return null;
}
function callsWorldStaleHtml(d) {
  if (!CALLS.worldStale) return '';
  return '<div class="cl-cov cl-stale">' + esc('The live read failed just now. Showing the last copy read on this device, from ' + callsFmtLong(d.asOf) + '. The Indian list is unaffected.') + '</div>';
}

// 7.210: two routes, in this order. First the page itself; if that host cannot be reached from this network - his phone
// cannot reach it at all while the same URL answers from elsewhere - the free public relay the app already uses for NSE
// and BSE quotes reads the same page and hands back its HTML, so the same parser reads it. Same source, same date, and
// the screen says when the relay was the route. Nothing is stored in the build either way.
var WORLD_RELAY = 'https://r.jina.ai/';
function callsWorldRead() {
  function parse(html, what) {
    var d = callsParseWorld(html);
    if (!d) throw new Error(what);
    return d;
  }
  return fetch(WORLD_SRC_URL, { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
    .then(function (html) { CALLS.worldRoute = 'direct'; return parse(html, 'the page did not have the table it used to'); })
    .catch(function (first) {
      return fetch(WORLD_RELAY + WORLD_SRC_URL, { cache: 'no-cache', headers: { 'X-Return-Format': 'html' } })
        .then(function (r) { if (!r.ok) throw new Error('relay HTTP ' + r.status); return r.text(); })
        .then(function (html) { CALLS.worldRoute = 'relay'; return parse(html, 'the relay did not return the table'); })
        .catch(function (second) { throw (first || second); });
    });
}

function callsLoadWorld() {
  var today = callsWorldDay(), held = null;
  try { held = JSON.parse(localStorage.getItem(WORLD_CACHE_KEY) || 'null'); } catch (e) { held = null; }
  if (held && held.readOn === today && held.calls && held.calls.length) {
    CALLS.world = held; CALLS.worldErr = '';
    return Promise.resolve(held);
  }
  if (typeof fetch !== 'function' || typeof DOMParser !== 'function') {
    CALLS.worldErr = 'this browser cannot read another page';
    return Promise.resolve(null);
  }
  return callsWorldRead()
    .then(function (d) {
      CALLS.world = d; CALLS.worldErr = '';
      try { localStorage.setItem(WORLD_CACHE_KEY, JSON.stringify(d)); } catch (e) { }
      return d;
    }, function (e) {
      return callsWorldFallback((e && e.message) || 'the page could not be reached');
    });
}

// upside % from the broker's target and a price: null when either side is missing, so a blank stays blank
function callsUpside(target, price) {
  var t = +target, p = +price;
  if (!isFinite(t) || !isFinite(p) || t <= 0 || p <= 0) return null;
  return (t / p - 1) * 100;
}

function callsDays(dateStr, today) {
  var a = new Date(dateStr + 'T00:00:00'), b = new Date((today || new Date().toISOString().slice(0, 10)) + 'T00:00:00');
  if (isNaN(a) || isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

// filter: 'new' (newest 25), 'week' (last 7 days), 'month' (last 30 days), 'all'
function callsFiltered(list, filter, today) {
  // 7.02: newest first, and inside a day by symbol, so one busy house does not fill the top of the screen
  var rows = (list || []).slice().sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    var x = String(a.symbol || a.stock || ''), y = String(b.symbol || b.stock || '');
    return x < y ? -1 : (x > y ? 1 : 0);
  });
  if (filter === 'week' || filter === 'month' || filter === 'quarter' || filter === 'year') {
    var max = { week: 7, month: 30, quarter: 90, year: 365 }[filter] || 0;
    rows = rows.filter(function (c) { var d = callsDays(c.date, today); return d !== null && d >= 0 && d <= max; });
  } else if (filter === 'new') {
    rows = rows.slice(0, 25);
  }
  return rows;
}

function callsBrokers(list) {
  var seen = {}, out = [];
  (list || []).forEach(function (c) { if (c.broker && !seen[c.broker]) { seen[c.broker] = 1; out.push(c.broker); } });
  return out.sort();
}


// 7.02: a share listed abroad is quoted by its own ticker, with no exchange suffix - the Indian path is untouched
function callsPriceWorld(c) {
  if (!c.symbol) return null;
  try {
    var q = CACHE.quotes[String(c.symbol).toUpperCase()];
    return (q && +q.price > 0) ? +q.price : null;
  } catch (e) { return null; }
}

// 7.02: money in the source's own currency, so a dollar target is never printed with a rupee sign
function callsMoney(v, cur) {
  var n = +v;
  if (!isFinite(n) || n <= 0) return '';
  var s = n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (cur === 'USD') return '$' + s;
  if (cur === 'CAD') return 'C$' + s;
  if (cur === 'GBP') return '\u00a3' + s;
  if (cur === 'EUR') return '\u20ac' + s;
  return s + (cur ? ' ' + cur : '');
}

function callsFmtDate(d) {
  try {
    return new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  } catch (e) { return d; }
}

function callsFmtLong(d) {
  try {
    return new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch (e) { return d; }
}


// 7.02: a World row - same honesty as an Indian one, with the rating change and the source's currency kept
function callsWorldRowHtml(c) {
  var price = callsPriceWorld(c);
  var up = callsUpside(c.target, price);
  var met = (price !== null && c.target) ? price >= +c.target : false;
  var rating = c.call ? (c.prevCall ? c.prevCall + ' \u2192 ' + c.call : c.call) : (c.action || '');
  var h = '<div class="cl-row">';
  h += '<div class="cl-main"><div class="cl-name">' + esc(c.stock) + (c.symbol ? ' <span class="cl-sym">' + esc(c.symbol) + '</span>' : '') + '</div>';
  h += '<div class="cl-meta">' + esc(c.broker) + (c.analyst ? ' \u00b7 ' + esc(c.analyst) : '') + ' \u00b7 ' + esc(callsFmtDate(c.date))
    + (rating ? ' \u00b7 ' + esc(rating) : '') + '</div>';
  var bits = [];
  if (c.target) {
    bits.push('target ' + callsMoney(c.target, c.currency));
    if (c.prevTarget && +c.prevTarget !== +c.target) bits.push('was ' + callsMoney(c.prevTarget, c.currency));
  }
  if (c.action) bits.push(c.action.toLowerCase());
  h += '<div class="cl-nums">' + esc(bits.join(' \u00b7 ') || 'no target published') + '</div>';
  h += '<div class="cl-src">from ' + (c.url
    ? '<a href="' + esc(c.url) + '" target="_blank" rel="noopener">' + esc(c.src) + '</a>'
    : esc(c.src)) + '</div></div>';
  if (up === null) {
    h += '<div class="cl-up none"><span>upside</span><b>' + (c.target ? (price === null ? 'no price here' : '\u2014') : 'no target') + '</b></div>';
  } else {
    h += '<div class="cl-up ' + (up >= 0 ? 'pos' : 'neg') + '"><span>upside</span><b>' + (up >= 0 ? '+' : '') + up.toFixed(1) + '%</b>'
      + '<i>' + esc(price !== null ? 'now ' + callsMoney(price, c.currency) : '') + '</i></div>';
  }
  h += '</div>';
  if (met) h += '<div class="cl-met">target met at the price on this device</div>';
  return h;
}

function callsChips() {
  var defs = [['new', 'Newest'], ['week', 'This week'], ['month', 'This month'], ['all', 'All']];
  var cur = CALLS.market === 'world' ? CALLS.wfilter : CALLS.filter;
  return defs.map(function (d) {
    return '<button type="button" class="cl-chip' + (cur === d[0] ? ' on' : '') + '" data-clfilter="' + d[0] + '">' + esc(d[1]) + '</button>';
  }).join('');
}

// 7.02: India | World. Two lists, two markets, one screen.
function callsSwitchHtml() {
  var defs = [['india', 'India'], ['world', 'World']];
  return '<div class="cl-switch">' + defs.map(function (d) {
    return '<button type="button" class="cl-chip cl-seg' + (CALLS.market === d[0] ? ' on' : '') + '" data-clmarket="' + d[0] + '">' + esc(d[1]) + '</button>';
  }).join('') + '</div>';
}

function callsBrokerChips(list, active) {
  var brokers = callsBrokers(list);
  // 7.03: 41 wrapped chips filled the first screen and pushed the calls below it. The row is one line at every width,
  // and the first chip opens the full list of houses in a sheet.
  return ['<button type="button" class="cl-chip cl-chip-all' + (active ? '' : ' on') + '" data-clallhouses="1">All houses \u25be</button>']
    .concat(brokers.map(function (b) {
      return '<button type="button" class="cl-chip' + (active === b ? ' on' : '') + '" data-clbroker="' + esc(b) + '">' + esc(b) + '</button>';
    })).join('');
}

function callsHousePicker(main) {
  if (typeof openSheet !== 'function') return;
  var list = (CALLS.world && CALLS.world.calls) || [];
  var brokers = callsBrokers(list);
  openSheet('All houses', function (body, entry) {
    var x = '<div class="cl-pick">'
      + '<button type="button" class="cl-pick-row' + (CALLS.wbroker ? '' : ' on') + '" data-pick=""><b>All houses</b><small>'
      + esc(list.length + ' calls from ' + brokers.length + ' houses') + '</small></button>'
      + '<div class="cl-pick-sec">Top 12 global brokerages</div>'
      + CALLS_WORLD_TOP.map(function (h) {
        var n = callsWorldHouseCount(list, h);
        return '<button type="button" class="cl-pick-row' + (CALLS.wbroker === h.name ? ' on' : '') + '" data-pick="' + esc(h.name) + '"><b>'
          + esc(h.name) + '</b><small>' + esc(h.region + (n ? ' \u00b7 ' + n + (n === 1 ? ' call' : ' calls') : ' \u00b7 news only')) + '</small></button>';
      }).join('')
      + (brokers.length ? '<div class="cl-pick-sec">All firms in live feed</div>' : '')
      + brokers.map(function (b) {
        var n = list.filter(function (c) { return c.broker === b; }).length;
        return '<button type="button" class="cl-pick-row' + (CALLS.wbroker === b ? ' on' : '') + '" data-pick="' + esc(b) + '"><b>'
          + esc(b) + '</b><small>' + esc(n + (n === 1 ? ' call' : ' calls')) + '</small></button>';
      }).join('')
      + '</div>';
    body.innerHTML = x;
    Array.prototype.forEach.call(body.querySelectorAll('[data-pick]'), function (b) {
      b.onclick = function () {
        CALLS.wbroker = b.getAttribute('data-pick');
        if (entry && entry.close) entry.close();
        callsDrawWorld(main);
      };
    });
  });
}

/* 7.03: the Indian side of Live calls, rebuilt as a way to the houses instead of a copy of their calls.
 * Not one Indian house allows its calls to be carried inside another app. ICICI Direct, Motilal Oswal, SBI
 * Securities, HDFC Securities, Kotak, Axis, Sharekhan, PL Capital, Emkay, Anand Rathi, Choice, Sushil Finance and
 * Ventura each say in their own terms that their research may not be reproduced, republished or redistributed
 * without their written permission, so this screen names the house and opens the house's own page. No call, no
 * target, no rating and no date of theirs is copied here. Geojit was left out because no research page of its own
 * could be found, and an aggregator is not a substitute. */
var CALLS_HOUSES = [
  { name: 'ICICI Direct', url: 'https://www.icicidirect.com/research/equity', what: 'Stocks to buy, with the price and the target' },
  { name: 'Motilal Oswal', url: 'https://www.motilaloswal.com/research', what: 'Ideas, results notes and target prices' },
  { name: 'SBI Securities', url: 'https://www.sbisecurities.in/research', what: 'Research reports and recommendations' },
  { name: 'HDFC Securities', url: 'https://www.hdfcsec.com/research', what: 'Research calls and reports' },
  { name: 'Kotak Securities', url: 'https://www.kotaksecurities.com/fundamental-research-report/stock-recommendation-reports/', what: 'Stock recommendation reports' },
  { name: 'Axis Securities', url: 'https://www.axisdirect.in/research', what: 'Research and trading recommendations' },
  { name: 'Sharekhan', url: 'https://www.sharekhan.com/latest-calls', what: 'Latest calls, updated by the house' },
  { name: 'PL Capital', url: 'https://www.plindia.com/research', what: 'Equity and market research reports' },
  { name: 'Emkay', url: 'https://www.emkayglobal.com/research', what: 'Research reports and views' },
  { name: 'Anand Rathi', url: 'https://www.anandrathi.com/research', what: 'Research reports and market analysis' },
  { name: 'Choice', url: 'https://www.choiceindia.com/research', what: 'Stock recommendations by its analysts' },
  { name: 'Sushil Finance', url: 'https://www.sushilfinance.com/research', what: 'Equity research reports with targets' },
  { name: 'Ventura', url: 'https://www.ventura1.com/research', what: 'Research reports and recommendations' }
];

function callsHouseHtml(h) {
  return '<a class="cl-house" href="' + esc(h.url) + '" target="_blank" rel="noopener">'
    + '<div class="cl-main"><div class="cl-name">' + esc(h.name) + '</div>'
    + '<div class="cl-meta">' + esc(h.what) + '</div></div>'
    + '<span class="cl-go">Open \u2197</span></a>';
}

/* ---------------- 7.30: the India side, calls on the screen ----------------
 * He said it in his own words: every Indian house by name under Live calls, an All choice at the top, one house at a
 * time when he picks one, and the calls themselves open underneath - he should never press a button to see them.
 *
 * The rules this block keeps:
 *   - Nothing here is our opinion. Every row names the house, the date of the call and the page it came from.
 *   - The upside is worked out here, from the target the house published and the price on this device. No price on this
 *     device means the upside is left blank and says why, never a zero and never a borrowed figure.
 *   - A house whose research is behind a login or in PDFs has no calls here, and the screen says so in words next to its
 *     name, with the link to its own page. No call is ever invented to fill a house.
 */
var CALLS_IND = { data: null, err: '', busy: false, priced: false };
var CALLS_PERIODS = [['week', 'This week', 7], ['month', 'This month', 30], ['quarter', 'This quarter', 90], ['year', 'This year', 365], ['all', 'All', 0]];

function callsLoadIndia() {
  if (CALLS_IND.data) return Promise.resolve(CALLS_IND.data);
  if (CALLS_IND.busy) return CALLS_IND.busy;
  CALLS_IND.busy = fetch('data/broker-calls.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (d) {
      CALLS_IND.data = d; CALLS_IND.err = ''; CALLS_IND.busy = false;
      return d;
    }, function (e) {
      CALLS_IND.err = (e && e.message) || 'could not be read'; CALLS_IND.busy = false;
      return null;
    });
  return CALLS_IND.busy;
}

// the price for an Indian share, from the app's own quote cache; null when this device has none yet
function callsPriceIndia(c) {
  if (!c || !c.symbol) return null;
  try {
    var key = (typeof C !== 'undefined' && C.yahooSymbol) ? C.yahooSymbol(c.symbol, 'NSE') : String(c.symbol).toUpperCase();
    var q = CACHE.quotes[key];
    return (q && +q.price > 0) ? +q.price : null;
  } catch (e) { return null; }
}

function callsPeriodDays(p) {
  var hit = CALLS_PERIODS.filter(function (d) { return d[0] === p; })[0];
  return hit ? hit[2] : 0;
}

// the calls in one period, newest first; a period of 0 is All
function callsIndiaRows(list, period, broker, today) {
  var max = callsPeriodDays(period || 'all');
  var rows = (list || []).slice().sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    var x = String(a.symbol || a.stock || ''), y = String(b.symbol || b.stock || '');
    return x < y ? -1 : (x > y ? 1 : 0);
  });
  if (broker) rows = rows.filter(function (c) { return c.broker === broker; });
  if (max) rows = rows.filter(function (c) { var d = callsDays(c.date, today); return d !== null && d >= 0 && d <= max; });
  return rows;
}

// every house the app knows of: the ones with calls in the list first, then the directory houses with none
function callsIndiaHouses(list) {
  var withCalls = callsBrokers(list), seen = {}, out = [];
  withCalls.forEach(function (b) { if (!seen[b]) { seen[b] = 1; out.push({ name: b, calls: (list || []).filter(function (c) { return c.broker === b; }).length, url: '' }); } });
  CALLS_HOUSES.forEach(function (h) {
    if (seen[h.name]) { out.forEach(function (x) { if (x.name === h.name) { x.url = h.url; x.what = h.what; } }); return; }
    seen[h.name] = 1; out.push({ name: h.name, calls: 0, url: h.url, what: h.what });
  });
  return out;
}

// one call, as it is read: house, date, share, action, target, and the upside worked out here
function callsIndiaRowHtml(c) {
  var price = callsPriceIndia(c);
  var up = callsUpside(c.target, price);
  var met = (price !== null && c.target) ? price >= +c.target : false;
  var h = '<div class="cl-row">';
  h += '<div class="cl-main"><div class="cl-name">' + esc(c.stock || c.symbol || '') + (c.symbol ? ' <span class="cl-sym">' + esc(c.symbol) + '</span>' : '') + '</div>';
  h += '<div class="cl-meta">' + esc(c.broker || '') + ' \u00b7 ' + esc(callsFmtDate(c.date)) + (c.call ? ' \u00b7 ' + esc(c.call) : '') + '</div>';
  var bits = [];
  if (c.target) bits.push('target ' + C.fmtINR(+c.target, 2));
  if (c.priceAtCall) bits.push('was ' + C.fmtINR(+c.priceAtCall, 2) + ' when the call was made');
  h += '<div class="cl-nums">' + esc(bits.join(' \u00b7 ') || 'no target published') + '</div>';
  h += '<div class="cl-src">from ' + (c.url
    ? '<a href="' + esc(c.url) + '" target="_blank" rel="noopener">' + esc(c.src || 'the source') + '</a>'
    : esc(c.src || '')) + '</div></div>';
  if (up === null) {
    h += '<div class="cl-up none"><span>upside</span><b>' + (c.target ? (price === null ? 'no price here' : '\u2014') : 'no target') + '</b></div>';
  } else {
    h += '<div class="cl-up ' + (up >= 0 ? 'pos' : 'neg') + '"><span>upside</span><b>' + (up >= 0 ? '+' : '') + up.toFixed(1) + '%</b>'
      + '<i>' + esc(price !== null ? 'now ' + C.fmtINR(price, 2) : '') + '</i></div>';
  }
  h += '</div>';
  if (met) h += '<div class="cl-met">target met at the price on this device</div>';
  return h;
}

// the house selector: All first, then every house the app knows, one tap each
function callsIndiaHouseChips(houses) {
  var cur = CALLS.broker || '';
  var all = (CALLS_IND.data && CALLS_IND.data.calls) || [];
  var x = '<button type="button" class="cl-chip cl-chip-all' + (cur ? '' : ' on') + '" data-clbroker="">All houses <small>' + all.length + '</small></button>';
  x += houses.map(function (h) {
    return '<button type="button" class="cl-chip' + (cur === h.name ? ' on' : '') + (h.calls ? '' : ' cl-chip-quiet') + '" data-clbroker="' + esc(h.name) + '">'
      + esc(h.name) + '<small>' + (h.calls ? h.calls : '\u2014') + '</small></button>';
  }).join('');
  return x;
}

function callsIndiaPeriodChips() {
  var cur = CALLS.filter || 'all';
  return CALLS_PERIODS.map(function (d) {
    return '<button type="button" class="cl-chip' + (cur === d[0] ? ' on' : '') + '" data-clperiod="' + d[0] + '">' + esc(d[1]) + '</button>';
  }).join('');
}

// the houses with no calls in the app, each named with the reason and its own link - never a made-up call
function callsIndiaNoCalls(houses) {
  var none = houses.filter(function (h) { return !h.calls; });
  if (!none.length) return '';
  var x = '<div class="card cl-nocalls"><b>' + none.length + ' houses whose calls are not in this app</b>'
    + '<div class="hint">' + esc('Their research sits behind a login or inside PDF reports, so no free list of their calls can be read on this device. They are named here rather than dropped, and the link opens the house\u2019s own page. Nothing is filled in for them.') + '</div>'
    + none.map(function (h) {
      return '<a class="cl-house cl-house-quiet" href="' + esc(h.url || '#') + '" target="_blank" rel="noopener">'
        + '<div class="cl-main"><div class="cl-name">' + esc(h.name) + '</div>'
        + '<div class="cl-meta">' + esc('no calls available in the app' + (h.what ? ' \u00b7 ' + h.what : '')) + '</div></div>'
        + '<span class="cl-go">Open \u2197</span></a>';
    }).join('') + '</div>';
  return x;
}

function callsDrawIndia(main) {
  if (CALLS.market === 'world' || (typeof tab !== 'undefined' && tab !== 'calls')) return; // 7.32: never paints over another screen
  var d = CALLS_IND.data;
  var x = callsSwitchHtml();
  if (!d && CALLS_IND.busy) {
    main.innerHTML = x + '<div class="card"><b>Live calls \u00b7 India</b><div class="hint">' + esc('Reading the calls list\u2026') + '</div></div>';
    callsWire(main);
    return;
  }
  if (!d) {
    main.innerHTML = x + '<div class="card"><b>Live calls \u00b7 India</b><div class="hint">' + esc('The calls list could not be read on this device (' + (CALLS_IND.err || 'no reason given') + '). Nothing else on this screen is affected.') + '</div></div>'
      + '<div class="card cl-list cl-houses">' + CALLS_HOUSES.map(callsHouseHtml).join('') + '</div>';
    callsWire(main);
    return;
  }
  var list = d.calls || [];
  var houses = callsIndiaHouses(list);
  var rows = callsIndiaRows(list, CALLS.filter || 'all', CALLS.broker || '', d.asOf);
  var withTarget = list.filter(function (c) { return c.target; }).length;
  var priced = rows.filter(function (c) { return callsPriceIndia(c) !== null; }).length;
  var scopeName = CALLS.broker || 'All houses';

  x += '<div class="card cl-head"><b>Live calls \u00b7 India</b>'
    + '<div class="hint">' + esc('Calls the Indian houses published themselves, open on this screen: the house, the date, the share, the call and the target, with the upside worked out here from the price on this device. Nothing on this screen is our own opinion.') + '</div>'
    + '<div class="cl-cov">' + esc(list.length + ' calls \u00b7 ' + houses.length + ' houses \u00b7 ' + withTarget + ' with a published target') + '</div>'
    + '<div class="cl-cov">' + esc('List taken on ' + callsFmtLong(d.asOf) + ' from ' + ((d.sources || []).map(function (s) { return s.name; }).join(' and ') || 'the free public pages') + ', and read again with each app update.') + '</div>'
    + '<div class="cl-brokers cl-wrap">' + callsIndiaHouseChips(houses) + '</div>'
    + '<div class="cl-filters">' + callsIndiaPeriodChips() + '</div>'
    + '</div>';

  if (!rows.length) {
    x += '<div class="card cl-empty"><div class="hint">' + esc('No call from ' + scopeName + ' in ' + callsPeriodLabel(CALLS.filter || 'all') + '. '
      + (CALLS.broker ? 'Choose All houses, or another period. ' : '') + 'The list holds ' + list.length + ' calls taken up to ' + callsFmtLong(d.asOf) + '.') + '</div></div>';
  } else {
    x += '<div class="card cl-list"><div class="cl-listhead">' + esc(scopeName + ' \u00b7 ' + callsPeriodLabel(CALLS.filter || 'all') + ' \u00b7 ' + rows.length + (rows.length === 1 ? ' call' : ' calls')) + '</div>'
      + rows.map(callsIndiaRowHtml).join('') + '</div>';
  }
  if (rows.length && priced < rows.length) {
    x += '<div class="card"><div class="hint">' + esc((rows.length - priced) + ' of these ' + rows.length + ' have no live price on this device yet, so their upside is left blank rather than borrowed from a website. It fills in as the prices load.') + '</div></div>';
  }
  x += callsIndiaNoCalls(houses);
  main.innerHTML = x;
  callsWire(main);
  callsIndiaPricePass(main);
}

function callsPeriodLabel(p) {
  var hit = CALLS_PERIODS.filter(function (d) { return d[0] === p; })[0];
  return hit ? hit[1].toLowerCase() : 'all';
}

// ask the app's own price loader for the shares on screen, then paint again; a failure leaves them blank, never guessed
function callsIndiaPricePass(main) {
  if (CALLS_IND.priced) return;
  var d = CALLS_IND.data;
  if (!d || typeof fetchQuotesWeb !== 'function') return;
  var rows = callsIndiaRows(d.calls || [], CALLS.filter || 'all', CALLS.broker || '', d.asOf);
  var syms = rows.filter(function (c) { return c.symbol && callsPriceIndia(c) === null; })
    .map(function (c) { return (typeof C !== 'undefined' && C.yahooSymbol) ? C.yahooSymbol(c.symbol, 'NSE') : String(c.symbol).toUpperCase(); });
  syms = syms.filter(function (s, i) { return syms.indexOf(s) === i; }).slice(0, 40);
  if (!syms.length) return;
  CALLS_IND.priced = true;
  fetchQuotesWeb(syms).then(function () { if (CALLS.market === 'india') callsDrawIndia(main); }, function () { CALLS_IND.priced = false; });
}

function callsDrawWorld(main) {
  // 7.32: a World list that arrives late never paints over the Indian list he went back to, or over another screen
  if (CALLS.market !== 'world' || (typeof tab !== 'undefined' && tab !== 'calls')) return;
  var d = CALLS.world;
  var list = (d && d.calls) || [];
  var x = callsSwitchHtml();
  if (!d) {
    x += '<div class="card cl-head"><b>Live calls \u00b7 World</b>' + callsWorldStaleHtml(d)
      + '<div class="hint">' + esc(CALLS.worldErr
        ? 'The live read failed just now. Nothing has been read on this device yet \u2014 tap Retry, or open a house\u2019s own site. The Indian list is unaffected.'
        : 'Reading the live list from ' + WORLD_SRC_NAME + '\u2026') + '</div>'
      + '<div class="cl-brokers cl-wrap">' + callsWorldTopChipsHtml([], CALLS.wbroker) + '</div>'
      + '<div class="hint mt"><a class="cl-go" href="' + WORLD_SRC_URL + '" target="_blank" rel="noopener">Open ' + WORLD_SRC_NAME + ' in a new tab</a></div>'
      + '<div class="hint mt"><button type="button" class="btn sm" id="clWorldRetry">Retry the live read</button></div></div>';
    if (CALLS.wbroker) {
      x += '<div class="card cl-empty"><div class="hint">' + esc('Live feed is unavailable right now. Open India news for ' + CALLS.wbroker + ': ')
        + '<a href="' + esc(callsWorldNewsUrl(CALLS.wbroker)) + '" target="_blank" rel="noopener">' + esc(CALLS.wbroker) + ' India calls \u2197</a></div></div>';
    }
    x += callsWorldDirectoryHtml([], CALLS.wbroker);
    main.innerHTML = x;
    callsWire(main); // 7.32: the India | World switch works while the World list is still loading or could not be read
    return;
  }
  var rows = callsFiltered(list, CALLS.wfilter, d.asOf);
  if (CALLS.wbroker) rows = rows.filter(function (c) { return callsWorldMatchesHouse(c, CALLS.wbroker); });
  var withTarget = list.filter(function (c) { return c.target; }).length;
  var brokers = callsBrokers(list);
  x += '<div class="card cl-head"><b>Live calls \u00b7 World</b>' + callsWorldStaleHtml(d)
    + '<div class="hint">' + esc('Calls from the global houses on companies listed outside India, mostly the US. Every row names the firm, the analyst where the source names one, the date, and the target in the currency the source printed it in. Nothing here is our opinion.') + '</div>'
    + '<div class="cl-cov">' + esc(list.length + ' calls \u00b7 ' + brokers.length + ' houses \u00b7 ' + withTarget + ' with a published target') + '</div>'
    + '<div class="cl-cov">' + esc('Read on this device on ' + callsFmtLong(d.readOn || d.asOf) + ' from ' + WORLD_SRC_NAME + '\u2019s public page' + (CALLS.worldRoute === 'relay' ? ' through the free public relay' : '') + ', and read again the next day rather than on every open. Newest call in the list: ' + (list[0] ? callsFmtLong(list[0].date) : '\u2014') + '.') + '</div>'
    + '<div class="cl-brokers cl-wrap">' + callsWorldTopChipsHtml(list, CALLS.wbroker) + '</div>'
    + '<div class="cl-filters">' + callsChips() + '</div>'
    + '<div class="cl-brokers cl-scroll">' + callsBrokerChips(list, CALLS.wbroker) + '</div>'
    + '</div>';

  if (!rows.length) {
    var emptyNews = CALLS.wbroker
      ? ' <a href="' + esc(callsWorldNewsUrl(CALLS.wbroker)) + '" target="_blank" rel="noopener">Search ' + esc(CALLS.wbroker) + ' India calls in news \u2197</a>'
      : '';
    x += '<div class="card cl-empty"><div class="hint">' + esc('No call in this filter. ' + (CALLS.wbroker ? 'Try All houses, or ' : '') + 'the list covers ' + list.length + ' calls taken on ' + callsFmtLong(d.asOf) + '.') + emptyNews + '</div></div>';
  } else {
    x += '<div class="card cl-list">' + rows.map(callsWorldRowHtml).join('') + '</div>';
  }

  x += callsWorldDirectoryHtml(list, CALLS.wbroker);

  var noPrice = rows.filter(function (c) { return c.target && callsPriceWorld(c) === null; }).length;
  x += '<div class="card"><div class="hint">' + esc('What this screen does not have, and why: no global house\'s call on an Indian share inside the table above. Those are published as news articles, so use the India calls links above for Moneycontrol, ET Markets, CNBC-TV18 and NDTV Profit.') + '</div>'
    + (noPrice ? '<div class="hint mt">' + esc(noPrice + ' of these ' + rows.length + ' have no live price on this device yet, so their upside is left blank rather than borrowed from a website.') + '</div>' : '')
    + '<div class="hint mt">' + esc('Read on this device from ' + WORLD_SRC_NAME + '\u2019s public page, which is linked on every row. When the live read fails, the app shows the last copy read on this device and says so.') + '</div></div>';

  main.innerHTML = x;
  callsWire(main);
}

function callsWire(main) {
  Array.prototype.forEach.call(main.querySelectorAll('[data-clmarket]'), function (b) {
    b.onclick = function () {
      var m = b.getAttribute('data-clmarket');
      if (m === CALLS.market) return;
      CALLS.market = m;
      callsDraw(main);
      if (m === 'world') renderCallsWorld(main);
    };
  });
  Array.prototype.forEach.call(main.querySelectorAll('[data-clfilter]'), function (b) {
    b.onclick = function () {
      if (CALLS.market === 'world') { CALLS.wfilter = b.getAttribute('data-clfilter'); callsDrawWorld(main); }
      else { CALLS.filter = b.getAttribute('data-clfilter'); callsDrawIndia(main); }
    };
  });
  Array.prototype.forEach.call(main.querySelectorAll('[data-clallhouses]'), function (b) {
    b.onclick = function () { callsHousePicker(main); };
  });
  Array.prototype.forEach.call(main.querySelectorAll('[data-clbroker]'), function (b) {
    b.onclick = function () {
      if (CALLS.market === 'world') { CALLS.wbroker = b.getAttribute('data-clbroker'); callsDrawWorld(main); }
      else { CALLS.broker = b.getAttribute('data-clbroker'); CALLS_IND.priced = false; callsDrawIndia(main); callsShowList(main); }
    };
  });
  // 7.30: the period chips on the Indian list - week, month, quarter, year, all
  Array.prototype.forEach.call(main.querySelectorAll('[data-clperiod]'), function (b) {
    b.onclick = function () {
      var p = b.getAttribute('data-clperiod');
      if (CALLS.filter === p) return;
      CALLS.filter = p; CALLS_IND.priced = false;
      callsDrawIndia(main); callsShowList(main);
    };
  });
}

// 7.31: after he picks a house or a period, the calls are brought into view right under the choices - nothing to open
function callsShowList(main) {
  var el = main.querySelector('.cl-list, .cl-empty');
  if (!el) return;
  var top = el.getBoundingClientRect().top;
  if (top > window.innerHeight * 0.55 || top < 60) {
    try { window.scrollBy({ top: top - 140, behavior: 'smooth' }); } catch (e) { window.scrollBy(0, top - 140); }
  }
}

function callsDraw(main) {
  if (CALLS.market === 'world') callsDrawWorld(main);
  else callsDrawIndia(main);
}

// the World list needs its own price pass: a share listed abroad is quoted by its bare ticker
function renderCallsWorld(main) {
  callsLoadWorld().then(function () {
    callsDrawWorld(main);
    var rows = callsFiltered((CALLS.world && CALLS.world.calls) || [], CALLS.wfilter, CALLS.world && CALLS.world.asOf);
    if (CALLS.wbroker) rows = rows.filter(function (c) { return callsWorldMatchesHouse(c, CALLS.wbroker); });
    var syms = rows.filter(function (c) { return c.symbol && callsPriceWorld(c) === null; })
      .map(function (c) { return String(c.symbol).toUpperCase(); });
    syms = syms.filter(function (s, i) { return syms.indexOf(s) === i; }).slice(0, 40);
    if (!syms.length || typeof fetchQuotesWeb !== 'function') return;
    fetchQuotesWeb(syms).then(function () { callsDrawWorld(main); }, function () { });
  });
}

function renderCalls(main) {
  main = main || document.getElementById('main');
  if (!main) return;
  if (CALLS.market === 'world') { renderCallsWorld(main); return; }
  // 7.30: the list is read and drawn on open, and again on every change of house or period - he never presses a button
  // 7.31: once the list is in memory a repaint draws it once, not twice
  callsDrawIndia(main);
  if (CALLS_IND.data) return;
  callsLoadIndia().then(function () { if (CALLS.market === 'india') callsDrawIndia(main); },
    function () { if (CALLS.market === 'india') callsDrawIndia(main); });
}
