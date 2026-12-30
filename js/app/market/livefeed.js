/* 7.159: live Upstox prices (Market Data Feed V3) and my shares in the live strip. */
'use strict';
(function () {
  // minimal protobuf reader: FeedResponse.feeds[key] -> Feed.ltpc { ltp = 1, ltt = 2, cp = 4 }
  function fields(b, cb) {
    let i = 0;
    const num = () => { let v = 0, m = 1, c; do { c = b[i++]; v += (c & 127) * m; m *= 128; } while (c & 128); return v; };
    while (i < b.length) {
      const tag = num(), f = Math.floor(tag / 8), w = tag & 7;
      if (w === 0) cb(f, num());
      else if (w === 1) { cb(f, new DataView(b.buffer, b.byteOffset + i, 8).getFloat64(0, true)); i += 8; }
      else if (w === 2) { const n = num(); cb(f, b.subarray(i, i + n)); i += n; }
      else if (w === 5) i += 4;
      else return;
    }
  }
  function decode(bytes) {
    const out = {};
    fields(bytes, (f, entry) => {
      if (f !== 2) return;
      let key = '', q = null;
      fields(entry, (g, v) => {
        if (g === 1) key = new TextDecoder().decode(v);
        else if (g === 2) fields(v, (h, l) => { if (h === 1) { q = {}; fields(l, (k, x) => { if (k === 1) q.price = x; else if (k === 2) q.time = x; else if (k === 4) q.prevClose = x; }); } });
      });
      if (key && q && q.price > 0) out[key] = q;
    });
    return out;
  }
  let ws = null, sig = '', map = {}, rank = {}, pending = {}, busy = false, wait = 0, fails = 0, lastTick = 0, lastDraw = 0, feedErr = null;
  function mine() {
    const seen = {};
    (S.holdings || []).forEach(h => {
      if (h.type !== 'stock' || !h.symbol) return;
      const ys = C.yahooSymbol(h.symbol, h.exchange), q = CACHE.quotes[ys] || {};
      const o = seen[ys] || (seen[ys] = { ys: ys, h: h, name: String(h.symbol).replace(/\.(NS|BO)$/, ''), value: 0 });
      o.value += (+h.qty || 0) * (+q.price || 0);
    });
    return Object.keys(seen).map(k => seen[k]).sort((a, b) => b.value - a.value);
  }
  function stop() { const w = ws; ws = null; sig = ''; if (w) { w.onclose = null; w.close(); } }
  function retry() { stop(); fails++; wait = Date.now() + Math.min(300000, 5000 * Math.pow(2, fails)); }
  function connect() {
    if (busy || !window.Upstox || !Upstox.feedUrl || Date.now() < wait) return;
    const keys = [], m = {};
    mine().forEach(x => { (Upstox.keysFor(x.h) || []).forEach((k, i) => { if (keys.length < 2000) { keys.push(k); m[k] = { ys: x.ys, i: i }; } }); });
    if (ws) { if (keys.join() !== sig) stop(); else return; }
    if (!keys.length) return;
    busy = true;
    Upstox.feedUrl().then(url => {
      busy = false; map = m; rank = {}; sig = keys.join();
      ws = new WebSocket(url); ws.binaryType = 'arraybuffer';
      ws.onopen = () => { ws.send(new TextEncoder().encode(JSON.stringify({ guid: 'mp' + Date.now(), method: 'sub', data: { mode: 'ltpc', instrumentKeys: keys } }))); };
      ws.onmessage = e => {
        if (typeof e.data === 'string') return;
        const got = decode(new Uint8Array(e.data));
        Object.keys(got).forEach(k => {
          const t = map[k]; if (!t || rank[t.ys] < t.i) return; // keep to the first exchange that answers
          rank[t.ys] = t.i; pending[t.ys] = got[k]; lastTick = Date.now(); fails = 0;
        });
      };
      ws.onclose = retry;
    }, (e) => {
      busy = false;
      // 7.212: a token the feed route refuses (UDAPI100058 on /v3/feed/market-data-feed/authorize) used to be asked
      // again on every backoff cycle, so one refused token kept the request going for as long as the app stayed open.
      // It is asked once now, its own errorCode is kept for the Settings test, and the feed stays off for 30 minutes.
      const body = String((e && (e.body || e.message)) || '');
      let code = '';
      try { const j = JSON.parse(body); code = String(((j && j.errors && j.errors[0] && j.errors[0].errorCode) || (j && j.errorCode)) || ''); } catch (x) { }
      if (e && (e.kind === 'token' || e.status === 401 || e.status === 403)) {
        feedErr = { code: code || (e.status ? 'HTTP ' + e.status : 'refused'), at: Date.now() };
        stop(); wait = Date.now() + 30 * 60000; return;
      }
      retry();
    });
  }
  const view = () => (typeof S !== 'undefined' && S && S.settings.strips) || 'both';
  const priced = x => CACHE.quotes[x.ys] && CACHE.quotes[x.ys].price > 0;
  const pct = ys => { const q = CACHE.quotes[ys]; return q && q.prevClose > 0 ? (q.price / q.prevClose - 1) * 100 : NaN; };
  function groups() {
    if (typeof S === 'undefined' || !S || typeof CACHE === 'undefined' || !CACHE.quotes) return [];
    if (view() === 'market' || view() === 'none') return [];
    const all = mine().filter(priced);
    // "today" is the latest trading day any of these prices belongs to
    const dayOf = x => { const t = +CACHE.quotes[x.ys].time; return t ? istDayKey(t) : ''; };
    const today = all.reduce((d, x) => dayOf(x) > d ? dayOf(x) : d, '');
    const moved = all.filter(x => dayOf(x) === today && isFinite(pct(x.ys))).sort((a, b) => pct(b.ys) - pct(a.ys));
    return [['Top 30 value', all.slice(0, 30)], ['Top 10 gainers', moved.filter(x => pct(x.ys) > 0).slice(0, 10)],
      ['Top 10 losers', moved.filter(x => pct(x.ys) < 0).reverse().slice(0, 10)]].filter(g => g[1].length);
  }
  function inner(x) {
    const p = pct(x.ys);
    return '<span class="lb-n">' + esc(x.name) + '</span><span class="lb-p">₹' + (+CACHE.quotes[x.ys].price).toLocaleString('en-IN', { maximumFractionDigits: 2 }) + '</span>' +
      (isFinite(p) ? '<span class="lb-c ' + (p >= 0 ? 'ms-up' : 'ms-dn') + '">' + (p >= 0 ? '▲' : '▼') + Math.abs(p).toFixed(2) + '%</span>' : '');
  }
  // market.js puts these chips into the live strip
  let shown = '', mounted = 0;
  const signature = g => view() + g.map(x => x[0] + x[1].map(y => y.ys).join()).join('|');
  window.MyShares = {
    view: view,
    html: () => {
      const g = groups(); shown = signature(g); mounted = Date.now();
      return g.map(x => '<button type="button" class="lb-chip ms-title">' + x[0] + '</button>' +
        x[1].map(y => '<button type="button" class="lb-chip" data-ms="' + esc(y.ys) + '" data-n="' + esc(y.name) + '">' + inner(y) + '</button>').join('')).join('');
    }
  };
  function paint() {
    document.documentElement.classList.toggle('hide-market', view() === 'none');
    if (!window.Market || !document.getElementById('liveBar')) return;
    // the list is rebuilt at most every 30 s, so the strip does not jump; prices change in place
    if (Date.now() - mounted > 30000 && signature(groups()) !== shown) return Market.remount();
    let changed = false;
    document.querySelectorAll('#liveBar [data-ms]').forEach(el => {
      const ys = el.getAttribute('data-ms'); if (!CACHE.quotes[ys]) return;
      const h = inner({ ys: ys, name: el.getAttribute('data-n') });
      if (el._h !== h) { el._h = h; el.innerHTML = h; changed = true; }
    });
    if (changed) Market.measure();
  }
  window.openStripSettings = () => {
    openSheet('Live strip', body => {
      const draw = () => {
        const cur = S.settings.strips || 'both';
        body.innerHTML = [['both', 'Market and my shares'], ['market', 'Market only'], ['mine', 'My shares only'], ['none', 'Hide the strip']]
          .map(o => '<button type="button" class="btn ' + (cur === o[0] ? '' : 'ghost') + '" style="display:block;width:100%;margin:8px 0" aria-pressed="' + (cur === o[0]) + '" data-v="' + o[0] + '">' + o[1] + '</button>').join('');
        body.querySelectorAll('[data-v]').forEach(b => { b.onclick = () => { S.settings.strips = b.getAttribute('data-v'); save(); if (window.Market) Market.remount(); paint(); draw(); }; });
      };
      draw();
    });
  };
  setInterval(() => {
    if (typeof S === 'undefined' || !S || typeof CACHE === 'undefined' || !CACHE.quotes) return;
    if (!document.hidden && S.settings.autoRefresh && C.isMarketOpen() && typeof WebSocket !== 'undefined') connect(); else stop();
    const ids = Object.keys(pending);
    ids.forEach(ys => { const q = pending[ys]; applyExchangeQuote(ys, { price: q.price, prevClose: q.prevClose, time: q.time || Date.now(), src: 'upstox' }); });
    pending = {};
    paint();
    const a = document.activeElement;
    if (ids.length && Date.now() - lastDraw > 10000 && !(a && /INPUT|SELECT|TEXTAREA/.test(a.tagName))) { lastDraw = Date.now(); saveCache(); if (window.render) render(true); }
  }, 1000);
  if (typeof module !== 'undefined') module.exports = { decode: decode };
})();
