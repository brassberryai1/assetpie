/* MarketPulse Pro - web network layer (used when there is no Android bridge).
 * Browsers enforce CORS, so each upstream host is routed through a strategy list:
 *   mfapi.in          -> direct (sends ACAO *), then relay
 *   Yahoo Finance     -> relay (r.jina.ai) on query1, then query2
 *   Google News RSS   -> rss2json (JSON), then relay
 *   AMFI NAVAll.txt   -> relay (portal.amfiindia.com)
 *   NSE corporate APIs, screener.in -> relay only
 *   NCDEX (ncdex.com), IBJA (ibjarates.com) -> relay as raw HTML / CSV, then the second public relay (allorigins)
 * Google hosts (accounts.google.com, *.googleapis.com: 2.9.0 account sync in js/gdrive.js) are never relayed.
 * A custom proxy prefix (e.g. the user's own Cloudflare Worker) is tried first when set.
 * All requests go through a small queue: 2.20.0 per-lane limits (public relay 2 in flight as before; direct mfapi.in /
 * own proxy up to 6 / 8, so fund NAVs no longer wait behind the relay), spacing between starts,
 * per-relay requests-per-minute budget, 429 cooldown, in-memory cache + in-flight dedupe.
 */
((() => {
  'use strict';
  const CFG_KEY = 'fp_net_v1';
  const DEFAULTS = {
    relay: 'https://r.jina.ai/',                         // prefix; target URL is appended raw
    rss: 'https://api.rss2json.com/v1/api.json?rss_url=', // prefix; target URL appended encoded
    rssKey: '',                                          // optional rss2json api key
    relay2: 'https://api.allorigins.win/raw?url=',       // 2.16.0: second public relay (NCDEX / IBJA only); target URL appended encoded
    custom: ''                                           // optional own proxy; '{url}' placeholder, or prefix (ending '=' -> encoded)
  };
  let cfg = load();
  function load() {
    let c = {};
    try { c = JSON.parse(localStorage.getItem(CFG_KEY)) || {}; } catch (e) { c = {}; }
    return Object.assign({}, DEFAULTS, c);
  }
  function getConfig() { return Object.assign({}, cfg); }
  function setConfig(c) {
    cfg = Object.assign({}, DEFAULTS, c || {});
    const store = {};
    Object.keys(cfg).forEach(k => { if (cfg[k] !== DEFAULTS[k]) store[k] = cfg[k]; });
    try { localStorage.setItem(CFG_KEY, JSON.stringify(store)); } catch (e) { }
    memCache = {};
  }

  // ---------- rate limiting ----------
  // 7.163: the public relay allows about 20 requests a minute for one address. The budget used to sit at 28, above
  // the allowance itself, so a full refresh was certain to be refused; 14 leaves room for a burst and never runs at it.
  const LANES = {
    relay: { perMin: 14, spacing: 900, hits: [], coolUntil: 0, max: 2, busy: 0 },
    rss: { perMin: 8, spacing: 1500, hits: [], coolUntil: 0, max: 1, busy: 0 },
    relay2: { perMin: 12, spacing: 1000, hits: [], coolUntil: 0, max: 1, busy: 0 },
    custom: { perMin: 160, spacing: 25, hits: [], coolUntil: 0, max: 8, busy: 0 },
    local: { perMin: 240, spacing: 15, hits: [], coolUntil: 0, max: 8, busy: 0 },
    direct: { perMin: 160, spacing: 25, hits: [], coolUntil: 0, max: 8, busy: 0 }
  };
  let localProxyOk = null;
  function localProxyAllowed() {
    if (localProxyOk === false) return false;
    if (typeof location === 'undefined' || !location.protocol || !/^https?:$/.test(location.protocol)) return false;
    if (/(^|\.)(github\.io|web\.app|firebaseapp\.com)$/i.test(location.hostname || '')) return false;
    return true;
  }
  // 7.163: one screen must never fire the same host twice at once - a relay request to query2.finance.yahoo.com
  // waits until the previous one is a full gap old, however many jobs the screen queued.
  const HOST_GAP = { relay: 1500, relay2: 1500, rss: 2000 };
  const hostLast = {};
  const MAX_INFLIGHT = 12;
  let inflight = 0;
  const queue = [];
  let lastStart = 0;
  const GAP = 30;
  let timer = null;
  function laneWait(l, now) {
    const L = LANES[l];
    L.hits = L.hits.filter(t => { return now - t < 60000; });
    let w = 0;
    if (L.coolUntil > now) w = L.coolUntil - now;
    if (L.hits.length >= L.perMin) w = Math.max(w, L.hits[0] + 60000 - now + 50);
    if (L.hits.length) w = Math.max(w, L.hits[L.hits.length - 1] + L.spacing - now);
    return w;
  }
  function pump() {
    clearTimeout(timer);timer = null;
    const now = Date.now();
    let soonest = Infinity;
    for (let i = 0; i < queue.length && inflight < MAX_INFLIGHT; i++) {
      const job = queue[i];
      const L = LANES[job.lane];
      if (L.busy >= L.max) continue; // this lane is full: a later job on another lane may still start
      const hostCool = coolHosts[job.key] || 0;
      if (hostCool > now) { soonest = Math.min(soonest, hostCool - now); continue; }   // this host said 429: wait it out, keep the job
      const gap = HOST_GAP[job.lane] || 0;
      if (gap && job.key && hostLast[job.key] && now - hostLast[job.key] < gap) { soonest = Math.min(soonest, hostLast[job.key] + gap - now); continue; }
      const w = Math.max(laneWait(job.lane, now), lastStart + GAP - now);
      if (w <= 0) {
        queue.splice(i, 1); i--;
        inflight++; L.busy++; lastStart = now; L.hits.push(now);
        if (job.key) hostLast[job.key] = now;
        ((LL => { job.run().then(job.res, job.rej).then(() => { inflight--; LL.busy--; pump(); }); }))(L);
      } else soonest = Math.min(soonest, w);
    }
    if (queue.length && soonest !== Infinity && inflight < MAX_INFLIGHT) timer = setTimeout(pump, Math.max(30, soonest));
  }
  // 2.19.1: pri jobs (what the user is waiting on: Analyze stock, an open report) go ahead of background jobs
  function schedule(lane, run, pri, key) {
    return new Promise(function (res, rej) {
      const job = { lane: lane, run: run, res: res, rej: rej, pri: !!pri, url: curUrl, key: key || '' };
      if (pri) { let k = 0; while (k < queue.length && queue[k].pri) k++; queue.splice(k, 0, job); } else queue.push(job);
      pump();
    });
  }
  var curUrl = '';
  function bump(url) { // an already-queued background request the user now waits on: move it to the front
    for (let k = queue.length - 1; k >= 0; k--) if (queue[k].url === url && !queue[k].pri) { const jb = queue.splice(k, 1)[0]; jb.pri = true; let m = 0; while (m < queue.length && queue[m].pri) m++; queue.splice(m, 0, jb); }
  }
  function queueSize() { return queue.length + inflight; }

  // ---------- fetch helpers ----------
  function fetchText(url, headers, timeoutMs, isLocal) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    // 7.163: our own timeout used to reach the error report as "signal is aborted without reason"; it now says what it is
    const stop = () => { if (!ctl) return; try { ctl.abort(new DOMException('Timeout', 'AbortError')); } catch (e) { try { ctl.abort(); } catch (e2) { } } };
    const to = setTimeout(stop, timeoutMs || 30000);
    return fetch(url, { headers: headers || {}, signal: ctl ? ctl.signal : undefined, credentials: isLocal ? 'same-origin' : 'omit', cache: 'no-store' }).then(r => {
      const mpProxy = !!(r.headers && r.headers.get && r.headers.get('x-mp-proxy') === '1');
      return r.text().then(t => {
        clearTimeout(to);
        if (!r.ok) { const e = new Error(`HTTP ${r.status}${relayMsg(t)}`); e.status = r.status; e.mpProxy = mpProxy; throw e; }
        return t;
      });
    }, e => {
      clearTimeout(to);
      const err = new Error(e && e.name === 'AbortError' ? 'Timeout' : 'Network/CORS error'); err.status = 0; throw err;
    });
  }
  function relayMsg(t) {
    try { const j = JSON.parse(t); const m = j.message || j.readableMessage || (j.error && (j.error.description || j.error)); return m ? `: ${String(m).slice(0, 100)}` : ''; } catch (e) { return ''; }
  }
  // r.jina.ai may wrap the body ("Title: ...\nURL Source: ...\nMarkdown Content:\n...")
  function unwrapRelay(t, expect) {
    let s = String(t || '');
    const k = s.indexOf('Markdown Content:');
    if (k >= 0 && /^Title:|^URL Source:/m.test(s.slice(0, k))) s = s.slice(k + 17).replace(/^\s+/, '');
    if (expect === 'json') {
      const trimmed = s.trim();
      if (trimmed[0] !== '{' && trimmed[0] !== '[') {
        const a = s.indexOf('{');
        const b = s.lastIndexOf('}');
        if (a >= 0 && b > a) s = s.slice(a, b + 1);
      }
      JSON.parse(s); // validates; throws on HTML error pages
    }
    return s;
  }
  function viaCustom(url) {
    const p = cfg.custom.trim();
    if (p.indexOf('{url}') >= 0) return p.replace('{url}', encodeURIComponent(url));
    return /[=]$/.test(p) ? p + encodeURIComponent(url) : p + url;
  }
  // r.jina.ai percent-decodes the target once before fetching it, so an encoded '&' in a symbol (M%26M.NS)
  // would split the query string and silently drop every symbol after it. Re-escape reserved escapes.
  function relayEscape(url) { return String(url).replace(/%(25|26|23|2B|3D|3F)/gi, '%25$1'); }
  function viaRelay(url) { const p = cfg.relay.trim(); return /[=]$/.test(p) ? p + encodeURIComponent(url) : p + (isJinaish() ? relayEscape(url) : url); }
  function viaRss(url) {
    return cfg.rss.trim() + encodeURIComponent(url) + (cfg.rssKey ? `&api_key=${encodeURIComponent(cfg.rssKey)}&count=20` : '');
  }
  function isJinaish() { return /jina\.ai/.test(cfg.relay); }

  function strategies(url) {
    var u;try { u = new URL(url); } catch (e) { return [{ lane: 'direct', url: url }]; }
    const host = u.hostname;
    const out = [];
    // 2.9.0: Google sign-in / Drive / Gmail requests carry an access token: direct only, never via a relay or custom proxy
    if (/(^|\.)(accounts\.google\.com|googleapis\.com|googleusercontent\.com)$/i.test(host)) return [{ lane: 'direct', url: url, target: host }];
    const expect = /finance\.yahoo\.com$|mfapi\.in$/.test(host) || (/nseindia\.com$/.test(host) && !/(^|\.)n?s?e?archives\.nseindia\.com$/.test(host) && !/\.(csv|xls|zip|txt)$/i.test(u.pathname)) ? 'json' : 'text'; // 2.19.0: NSE archive CSVs are text
    const relayHdr = isJinaish() ? { 'X-Return-Format': 'text' } : {};
    const hasHealthyLocal = localProxyOk === true && localProxyAllowed();
    function relay(target) { if (cfg.relay && !hasHealthyLocal) out.push({ lane: 'relay', url: viaRelay(target), headers: relayHdr, unwrap: expect }); }
    function local(target, exp) { if (localProxyAllowed()) out.push({ lane: 'local', url: `/api/proxy?url=${encodeURIComponent(target)}`, unwrap: exp !== undefined ? exp : expect, target: host }); }
    if (cfg.custom) out.push({ lane: 'custom', url: viaCustom(url), unwrap: expect });
    if (/mfapi\.in$/.test(host)) {
      out.push({ lane: 'direct', url: url, unwrap: 'json', timeoutMs: 6000 });
      local(url, 'json');
      relay(url);
    } else if (/finance\.yahoo\.com$/.test(host)) {
      const q1 = url.replace(/\/\/query2\./, '//query1.');
      const q2 = url.replace(/\/\/query1\./, '//query2.');
      local(q1, 'json');local(q2, 'json');
      relay(q1);relay(q2);
    } else if (host === 'news.google.com') {
      local(url, 'text');
      if (cfg.rss && !hasHealthyLocal) out.push({ lane: 'rss', url: viaRss(url), rss2json: true });
      relay(url);
    } else if (/bseindia\.com$/.test(host)) {
      local(url, 'text');
      // BSE APIs answer only with a bseindia.com Referer; r.jina.ai forwards X-Referer upstream
      if (cfg.relay && !hasHealthyLocal) out.push({ lane: 'relay', url: viaRelay(url), headers: Object.assign({ 'X-Referer': 'https://www.bseindia.com/' }, relayHdr), unwrap: 'text' });
    } else if (/nseindia\.com$|screener\.in$/.test(host)) {
      local(url, expect);
      relay(url); // no CORS and bot-protected: proxy / relay only
    } else if (/(^|\.)(ncdex\.com|ibjarates\.com)$/.test(host)) {
      local(url, 'text');
      // 2.16.0: NCDEX / IBJA send no CORS header; ask r.jina.ai for the raw page (not its markdown), then allorigins
      if (cfg.relay && !hasHealthyLocal) out.push({ lane: 'relay', url: viaRelay(url), headers: isJinaish() ? { 'X-Return-Format': 'html' } : {}, unwrap: 'text' });
      if (cfg.relay2 && !hasHealthyLocal) out.push({ lane: 'relay2', url: cfg.relay2.trim() + encodeURIComponent(url) });
    } else if (/amfiindia\.com$/.test(host)) {
      const amfiUrl = url.replace('//www.amfiindia.com/', '//portal.amfiindia.com/');
      local(amfiUrl, 'text');
      relay(amfiUrl);
    } else {
      out.push({ lane: 'direct', url: url });
      relay(url);
    }
    out.forEach(s => {
      if (s.lane === 'local') { s.target = s.target || host; return; }
      const m = s.url.replace(/^[^:]+:\/\/[^/]+\/?/, '').match(/https?(?::\/\/|%3A%2F%2F)([^/%?]+)/i);
      s.target = s.lane === 'direct' ? host : (m ? m[1] : host);
    });
    return out;
  }

  var memCache = {};
  const inflightReq = {};
  function cacheGet(url, ttl) { const c = memCache[url]; return c && ttl && Date.now() - c.t < ttl ? c.text : null; }

  const hostBlocks = {};
  const coolHosts = {};
  function blockKey(s) { return s.lane + '|' + s.target; }
  // 7.163: 429 is a signal, not an error to retry straight away. A refusal pauses that route for 45 s, then 90, then
  // 120, and the count goes back to zero the moment a reply comes through. The queued work waits out the pause
  // instead of failing, so one refusal no longer throws away the rest of a refresh.
  const coolStep = { relay: 0, relay2: 0, rss: 0, custom: 0, local: 0, direct: 0 };
  function coolFor(lane) { const n = (coolStep[lane] = Math.min(4, (coolStep[lane] || 0) + 1)); return Math.min(120000, 45000 * Math.pow(2, n - 1)); }
  function attempt(s, pri) {
    const now = Date.now();
    if (hostBlocks[blockKey(s)] > now) return Promise.reject(Object.assign(new Error(s.lane + ' relay refuses ' + s.target), { status: 403 }));
    return schedule(s.lane, () => {
      const isLocal = s.lane === 'local';
      const toMs = s.timeoutMs || (isLocal ? (/amfiindia\.com$/.test(s.target) ? 16000 : 12000) : (s.lane === 'relay' ? 14000 : 10000));
      return fetchText(s.url, s.headers, toMs, isLocal).then(t => {
        coolStep[s.lane] = 0;   // a reply came through: the route is healthy again
        if (isLocal) localProxyOk = true;
        if (s.rss2json) {
          const j = JSON.parse(t);
          if (j.status !== 'ok') { const e = new Error(`rss2json: ${String(j.message || 'error').slice(0, 90)}`); e.status = 429; throw e; }
          return t;
        }
        return s.unwrap ? unwrapRelay(t, s.unwrap) : t;
      }).catch(e => {
        if (isLocal && (e.status === 404 || e.status === 501) && !e.mpProxy) {
          localProxyOk = false;
          throw e;
        }
        if (e.status === 429 || /too many|short period|rate limit/i.test(e.message)) {
          const ms = coolFor(s.lane);
          coolHosts[blockKey(s)] = Date.now() + ms;
          LANES[s.lane].coolUntil = Math.max(LANES[s.lane].coolUntil, Date.now() + ms);   // the whole route, not just this host
        } else if (e.status === 403 || e.status === 451 || /blocked|abuse/i.test(e.message)) hostBlocks[blockKey(s)] = Date.now() + 15 * 60000;
        throw e;
      });
    }, pri, blockKey(s));
  }

  /** GET url as text. opts.ttl (ms) enables the in-memory cache; opts.check(text) may throw to reject a reply. Rejects with the last error. */
  function get(url, opts) {
    opts = opts || {};
    const hit = cacheGet(url, opts.ttl);
    if (hit !== null) return Promise.resolve(hit);
    if (inflightReq[url]) { if (opts.pri) bump(url); return inflightReq[url]; }
    const list = strategies(url);
    let i = 0;
    let lastErr = null;
    let tries = 0; // 7.152: two real requests per address at most; routes that are cooling down do not count
    function next() {
      if (i >= list.length || tries >= 2) return Promise.reject(lastErr || new Error('No route'));
      const s = list[i++];
      curUrl = url;
      const k = blockKey(s), now = Date.now();
      if (Math.max(LANES[s.lane].coolUntil, coolHosts[k] || 0) <= now && !(hostBlocks[k] > now)) tries++;
      return attempt(s, opts.pri).then(t => { if (opts.check) opts.check(t); return t; }).catch(e => { lastErr = e; return next(); }); // 2.16.0: opts.check(text) throws -> try the next route
    }
    const p = next().then(t => {
      delete inflightReq[url];
      if (opts.ttl) memCache[url] = { t: Date.now(), text: t };
      return t;
    }, e => { delete inflightReq[url]; throw e; });
    inflightReq[url] = p;
    return p;
  }

  window.WebNet = {
    get: get, getConfig: getConfig, setConfig: setConfig, defaults: () => { return Object.assign({}, DEFAULTS); },
    strategies: strategies, unwrapRelay: unwrapRelay, relayEscape: relayEscape, queueSize: queueSize,
    clearCache: () => { memCache = {}; }
  };
}))();
