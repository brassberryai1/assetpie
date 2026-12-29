/* MarketPulse Pro · News (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// ---------------- news ----------------
var NEWS_TTL = WEB ? 3 * 3600000 : 30 * 60000;
function parseNewsText(t) { return /^\s*[{\[]/.test(t) ? C.parseNewsJson(t) : C.parseRss(t); }
// fallbackQ: in the web build, if Google News is unreachable, use Yahoo Finance news search for this query
function fetchNews(key, url, fallbackQ, max) {
  const c = CACHE.news[key];
  if (c && Date.now() - c.ts < NEWS_TTL) return Promise.resolve(c.items);
  let p = httpGet(url).then(t => { return parseNewsText(t); });
  if (WEB && fallbackQ) p = p.then(items => {
    if (items.length) return items;
    throw new Error('empty');
  }).catch(e => {
    return yahoo(`/v1/finance/search?q=${encodeURIComponent(fallbackQ)}&quotesCount=0&newsCount=10&lang=en-IN&region=IN`).then(t => {
      const items = C.parseNewsJson(t); if (!items.length) throw e; return items;
    });
  });
  return p.then(items => {
    items = items.slice(0, max || 12);
    CACHE.news[key] = { ts: Date.now(), items: items }; saveCache();
    return items;
  });
}
function newsHtml(items, tag) {
  return items.map(n => {
    return `<a class="news-item" href="#" data-url="${esc(n.link)}"><div class="nt">${esc(n.title)}</div><div class="nm">${(tag && tag(n) ? `<span class="tag">${esc(tag(n))}</span> · ` : '')}${esc(n.source || '')} · ${esc(timeAgo(n.ts))}</div></a>`;
  }).join('');
}
function timeAgo(ts) {
  if (!ts) return '';
  const d = (Date.now() - ts) / 60000;
  if (d < 60) return Math.max(1, Math.round(d)) + 'm ago';
  if (d < 1440) return Math.round(d / 60) + 'h ago';
  return Math.round(d / 1440) + 'd ago';
}
function bindLinks(el) {
  $$('[data-url]', el).forEach(a => { a.onclick = e => { e.preventDefault(); openExternal(a.getAttribute('data-url')); }; });
}
function openExternal(url) { if (Bridge && Bridge.openExternal) Bridge.openExternal(url); else window.open(url, '_blank', 'noopener'); }
function loadNewsInto(el, h, max) {
  fetchNews(`s:${(h.symbol || h.name)}`, C.newsUrl(h), C.newsShortName(h)).then(items => {
    if (!items.length) { el.textContent = 'No recent news.'; return; }
    el.classList.remove('muted', 'small'); el.innerHTML = newsHtml(items.slice(0, max)); bindLinks(el);
  }).catch(e => { el.textContent = `News unavailable: ${e.message}`; });
}
var newsFilter = 'all';
var newsKeyOnly = false;
var NEWS_KEY = /result|profit|loss|dividend|bonus|split|buyback|buy back|board meet|order|bag|win|wins|downgrade|upgrade|pledge|acqui|merger|takeover|q1|q2|q3|q4|quarter/i;
function isKeyNews(n) { return NEWS_KEY.test(n.title || ''); }
function renderNews(el) {
  const stocks = {};
  const list = [];
  S.holdings.forEach(h => { if (h.type === 'stock' && h.symbol && inScope(h.memberId) && !stocks[h.symbol]) { stocks[h.symbol] = { h: h, v: 0 }; list.push(h); } if (stocks[h.symbol]) { const qq = CACHE.quotes[C.yahooSymbol(h.symbol, h.exchange)]; stocks[h.symbol].v += (+h.qty || 0) * (qq && qq.price ? qq.price : (+h.avgPrice || 0)); } });
  list.sort((a, b) => { return stocks[b.symbol].v - stocks[a.symbol].v; });
  const chipList = list.slice(0, 20);if (newsFilter !== 'all' && newsFilter !== 'market' && chipList.every(h => { return h.symbol !== newsFilter; })) { const cur = list.filter(h => { return h.symbol === newsFilter; })[0]; if (cur) chipList.push(cur); }
  const keyChip = (newsFilter === 'market' ? '' : `<button class="chip${(newsKeyOnly ? ' on' : '')}" data-nk="1">⚡ Results &amp; dividends</button>`);
  let x = `<div class="chips"><button class="chip${(newsFilter === 'all' ? ' on' : '')}" data-nf="all">My top holdings</button><button class="chip${(newsFilter === 'market' ? ' on' : '')}" data-nf="market">Market</button>`;
  chipList.forEach(h => { x += `<button class="chip${(newsFilter === h.symbol ? ' on' : '')}" data-nf="${esc(h.symbol)}">${esc(C.stockLabel(h))}</button>`; });
  x += keyChip;
  const twoCol = isWide() && newsFilter === 'all';
  x += `</div>${(twoCol ? '<div class="rp-2"><div class="card"><h3>📰 News on your top 20 holdings (by value)</h3><div id="newsBox"><div class="muted small">Loading news…</div></div></div><div class="card"><h3>🌐 Market news</h3><div id="mktBox"><div class="muted small">Loading…</div></div></div></div>' : '<div class="card" id="newsBox"><div class="muted small">Loading news…</div></div>')}<p class="hint">Headlines from Google News${(WEB ? ' (Yahoo Finance when unavailable)' : '')}. Tap to open${(WEB ? ' in a new tab' : ' in your browser')}.</p>`;
  el.innerHTML = x;
  $$('[data-nf]', el).forEach(b => { b.onclick = () => { newsFilter = b.getAttribute('data-nf'); renderNews(el); }; });
  $$('[data-nk]', el).forEach(b => { b.onclick = () => { newsKeyOnly = !newsKeyOnly; renderNews(el); }; });
  const box = $('#newsBox', el);
  const mktUrl = `https://news.google.com/rss/search?q=${encodeURIComponent('Sensex Nifty stock market').replace(/%20/g, '+')}&hl=en-IN&gl=IN&ceid=IN:en`;
  const mb = $('#mktBox', el);
  if (mb) fetchNews('market', mktUrl, 'Sensex Nifty').then(items => { mb.innerHTML = newsHtml(items) || '<div class="muted">No news</div>'; bindLinks(mb); }).catch(e => { mb.innerHTML = `<div class="loss">News unavailable: ${esc(e.message)}</div>`; });
  if (newsFilter === 'market') {
    fetchNews('market', `https://news.google.com/rss/search?q=${encodeURIComponent('Sensex Nifty stock market').replace(/%20/g, '+')}&hl=en-IN&gl=IN&ceid=IN:en`, 'Sensex Nifty').then(items => {
      box.innerHTML = newsHtml(items) || '<div class="muted">No news</div>'; bindLinks(box);
    }).catch(e => { box.innerHTML = `<div class="loss">News unavailable: ${esc(e.message)}</div>`; });
    return;
  }
  const targets = newsFilter === 'all' ? list.slice(0, 20) : list.filter(h => { return h.symbol === newsFilter; });
  if (!targets.length) { box.innerHTML = '<div class="empty"><div class="em">📰</div>Add stocks to see daily news about them.</div>'; return; }
  var jobs;
  if (WEB && targets.length > 1) {
    // web: one combined Google News query per 6 holdings instead of one feed per stock (relay limits)
    const groups = []; for (let gi = 0; gi < targets.length; gi += 6) groups.push(targets.slice(gi, gi + 6));
    jobs = pool(groups, 2, g => {
      return fetchNews(`g:${g.map(h => { return h.symbol; }).join(',')}`, C.groupNewsUrl(g), null, 20).then(items => {
        return items.map(n => { return Object.assign({ sym: C.matchNewsSymbol(n.title, g) }, n); });
      }, () => {
        return pool(g.slice(0, 3), 1, h => { return fetchNews(`s:${(h.symbol || h.name)}`, C.newsUrl(h), C.newsShortName(h)).then(items => { return items.map(n => { return Object.assign({ sym: h.symbol }, n); }); }); }).then(rs => { return [].concat.apply([], rs.filter(Array.isArray)); });
      });
    });
  } else jobs = pool(targets, 3, h => { return fetchNews(`s:${(h.symbol || h.name)}`, C.newsUrl(h), WEB ? C.newsShortName(h) : null).then(items => { return items.map(n => { return Object.assign({ sym: h.symbol }, n); }); }); });
  jobs.then(res => {
    if (!document.body.contains(box)) return;
    let all = [];
    const seen = {};
    res.forEach(r => { if (Array.isArray(r)) r.forEach(n => { if (!seen[n.title]) { seen[n.title] = 1; all.push(n); } }); });
    all.sort((a, b) => { return b.ts - a.ts; });
    if (newsKeyOnly) all = all.filter(isKeyNews);
    if (newsFilter === 'all') all = all.slice(0, 80);
    box.innerHTML = all.length ? newsHtml(all, n => { return (isKeyNews(n) ? '⚡ ' : '') + (n.sym || ''); }) : `<div class="muted">${(res.some(r => { return r instanceof Error; }) ? 'News is unavailable right now (news relay busy). Try again in a few minutes.' : 'No news found.')}</div>`;
    bindLinks(box);
  });
}
