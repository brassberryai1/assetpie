/* 7.159: live Upstox prices (Market Data Feed V3) and the "my shares" strip under the NSE / BSE ticker. */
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
  let ws = null, sig = '', map = {}, rank = {}, pending = {}, busy = false, wait = 0, fails = 0, lastTick = 0, lastDraw = 0;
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
    }, () => { busy = false; retry(); });
  }
  function paint() {
    const top = document.querySelector('.topbar'); if (!top) return;
    let el = document.getElementById('myStrip');
    const view = S.settings.strips || 'both';
    document.documentElement.classList.toggle('hide-market', view === 'mine' || view === 'none');
    const all = view === 'market' || view === 'none' ? [] : mine().filter(x => CACHE.quotes[x.ys] && CACHE.quotes[x.ys].price > 0);
    if (!all.length) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'myStrip'; el.className = 'my-strip'; el.setAttribute('aria-label', 'My share prices'); el.ontouchstart = el.ontouchmove = () => { el._touch = Date.now(); }; }
    const after = document.getElementById('liveBar') || top;
    if (el.previousElementSibling !== after) after.parentNode.insertBefore(el, after.nextSibling);
    if (Date.now() - (el._touch || 0) < 3000) return; // do not redraw under a swiping finger
    const live = ws && Date.now() - lastTick < 30000, x0 = el.scrollLeft;
    // "today" is the latest trading day any of these prices belongs to
    const dayOf = x => { const t = +CACHE.quotes[x.ys].time; return t ? istDayKey(t) : ''; };
    const today = all.reduce((d, x) => dayOf(x) > d ? dayOf(x) : d, '');
    const pct = x => { const q = CACHE.quotes[x.ys]; return q.prevClose > 0 ? (q.price / q.prevClose - 1) * 100 : NaN; };
    const moved = all.filter(x => dayOf(x) === today && isFinite(pct(x))).sort((a, b) => pct(b) - pct(a));
    const chip = x => {
      const q = CACHE.quotes[x.ys], p = pct(x);
      return '<span>' + esc(x.name) + ' ₹' + (+q.price).toLocaleString('en-IN', { maximumFractionDigits: 2 }) + (isFinite(p) ? ' <i class="' + (p >= 0 ? 'up' : 'dn') + '">' + (p >= 0 ? '▲' : '▼') + Math.abs(p).toFixed(2) + '%</i>' : '') + '</span>';
    };
    const group = (title, list) => list.length ? '<b>' + title + '</b>' + list.map(chip).join('') : '';
    const html = '<b>' + (live ? '🟢 Live' : 'Last') + '</b>' + group('Top 30 value', all.slice(0, 30)) +
      group('Top 10 gainers', moved.filter(x => pct(x) > 0).slice(0, 10)) +
      group('Top 10 losers', moved.filter(x => pct(x) < 0).reverse().slice(0, 10));
    if (el._html !== html) { el._html = html; el.innerHTML = html; el.scrollLeft = x0; }
  }
  window.openStripSettings = () => {
    openSheet('Price strips', body => {
      const draw = () => {
        const cur = S.settings.strips || 'both';
        body.innerHTML = [['both', 'Both strips'], ['market', 'NSE / BSE strip only'], ['mine', 'My shares strip only'], ['none', 'No strips']]
          .map(o => '<button type="button" class="btn ' + (cur === o[0] ? '' : 'ghost') + '" style="display:block;width:100%;margin:8px 0" aria-pressed="' + (cur === o[0]) + '" data-v="' + o[0] + '">' + o[1] + '</button>').join('');
        body.querySelectorAll('[data-v]').forEach(b => { b.onclick = () => { S.settings.strips = b.getAttribute('data-v'); save(); paint(); draw(); }; });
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
