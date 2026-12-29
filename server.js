'use strict';

const express = require('express');
const path = require('path');
const zlib = require('zlib');

const app = express();
const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.disable('x-powered-by');

// Built-in Brotli/Gzip compression for text assets & /api/proxy responses (no extra deps).
const COMPRESSIBLE_CT = /^(text\/|application\/(javascript|x-javascript|json|manifest\+json|xml|rss\+xml|atom\+xml)|image\/svg\+xml)/i;
const MIN_COMPRESS_BYTES = 1024;
const compressedStaticCache = new Map(); // key: `${etag}|${enc}` -> Buffer
const MAX_STATIC_CACHE = 200;

function cacheCompressed(key, buf) {
  if (compressedStaticCache.has(key)) compressedStaticCache.delete(key);
  compressedStaticCache.set(key, buf);
  while (compressedStaticCache.size > MAX_STATIC_CACHE) {
    compressedStaticCache.delete(compressedStaticCache.keys().next().value);
  }
}

function pickEncoding(req) {
  if (req.method === 'HEAD' || req.headers.range) return '';
  const ae = String(req.headers['accept-encoding'] || '');
  if (/\bbr\b/i.test(ae)) return 'br';
  if (/\bgzip\b/i.test(ae)) return 'gzip';
  return '';
}

function appendVary(res, value) {
  const cur = String(res.getHeader('Vary') || '');
  if (!cur) { res.setHeader('Vary', value); return; }
  if (!cur.toLowerCase().split(',').map(s => s.trim()).includes(value.toLowerCase())) {
    res.setHeader('Vary', cur + ', ' + value);
  }
}

function compressBuffer(buf, enc) {
  if (enc === 'br') {
    return zlib.brotliCompressSync(buf, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 }
    });
  }
  return zlib.gzipSync(buf, { level: 6 });
}

app.use((req, res, next) => {
  const enc = pickEncoding(req);
  if (!enc) return next();
  appendVary(res, 'Accept-Encoding');

  const origWrite = res.write.bind(res);
  const origEnd = res.end.bind(res);
  const chunks = [];
  let decided = false;
  let streaming = false;
  let passThrough = false;

  function decide() {
    if (decided) return;
    decided = true;
    const ct = String(res.getHeader('Content-Type') || '');
    const ce = res.getHeader('Content-Encoding');
    const code = res.statusCode;
    if (res.headersSent || ce || code === 204 || code === 304 || !COMPRESSIBLE_CT.test(ct)) {
      passThrough = true;
    }
  }

  res.write = function (chunk, encoding, cb) {
    decide();
    if (passThrough) return origWrite(chunk, encoding, cb);
    if (chunk) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
    }
    streaming = true;
    if (typeof cb === 'function') cb();
    return true;
  };

  res.end = function (chunk, encoding, cb) {
    if (typeof encoding === 'function') { cb = encoding; encoding = undefined; }
    decide();
    if (passThrough) return origEnd(chunk, encoding, cb);
    if (chunk) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
    }
    const raw = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks);
    if (raw.length < MIN_COMPRESS_BYTES || res.headersSent) {
      if (streaming && !res.headersSent) {
        res.setHeader('Content-Length', raw.length);
      }
      return origEnd(raw, cb);
    }
    try {
      const etag = res.getHeader('ETag');
      const cacheKey = (typeof etag === 'string' && etag) ? `${etag}|${enc}` : '';
      let gz = cacheKey ? compressedStaticCache.get(cacheKey) : undefined;
      if (!gz) {
        gz = compressBuffer(raw, enc);
        if (cacheKey && gz.length < raw.length && gz.length <= 2 * 1024 * 1024) {
          cacheCompressed(cacheKey, gz);
        }
      }
      if (gz.length >= raw.length) {
        res.setHeader('Content-Length', raw.length);
        return origEnd(raw, cb);
      }
      res.setHeader('Content-Encoding', enc);
      res.setHeader('Content-Length', gz.length);
      if (typeof etag === 'string' && !etag.startsWith('W/')) {
        res.setHeader('ETag', 'W/' + etag);
      }
      return origEnd(gz, cb);
    } catch (e) {
      res.setHeader('Content-Length', raw.length);
      return origEnd(raw, cb);
    }
  };

  next();
});

// Mirror firebase.json ignore rules and avoid exposing server/repo files.
const BLOCKED_EXACT = new Set([
  '/server.js',
  '/package.json',
  '/package-lock.json',
  '/firebase.json',
  '/metadata.json',
  '/.firebaserc',
  '/.nojekyll',
  '/.env',
  '/.env.example'
]);

const BLOCKED_PREFIXES = [
  '/node_modules/',
  '/tests/',
  '/tools/',
  '/docs/',
  '/relay/',
  '/.git/',
  '/.github/'
];

// ---------------- Fast, allow-listed market data proxy (/api/proxy) ----------------
// Replaces slow/rate-limited public CORS relays (r.jina.ai / allorigins) when running on Node.
// Google OAuth/Drive/Gmail and Upstox are intentionally excluded (direct browser-only).
const PROXY_HOSTS = new Set([
  'query1.finance.yahoo.com',
  'query2.finance.yahoo.com',
  'api.mfapi.in',
  'portal.amfiindia.com',
  'www.amfiindia.com',
  'www.nseindia.com',
  'www.nseindia.in',
  'nsearchives.nseindia.com',
  'archives.nseindia.com',
  'api.bseindia.com',
  'www.screener.in',
  'ncdex.com',
  'www.ncdex.com',
  'ibjarates.com',
  'www.ibjarates.com',
  'news.google.com'
]);

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const MAX_CACHE_ENTRIES = 250;
const MAX_RESPONSE_BYTES = 8 * 1024 * 1024;
const proxyCache = new Map();
const proxyInflight = new Map();

let nseCookie = '';
let nseCookieAt = 0;

function proxyTtlFor(u) {
  const host = u.hostname;
  const p = u.pathname + u.search;
  if (/amfiindia\.com$/.test(host)) return 10 * 60 * 1000;
  if (/finance\.yahoo\.com$/.test(host)) {
    if (/\/v1\/finance\/search/.test(p)) return 5 * 60 * 1000;
    if (/range=1d|spark/.test(p)) return 20 * 1000;
    return 5 * 60 * 1000;
  }
  if (/nseindia\.(com|in)$/.test(host)) return 20 * 1000;
  if (/bseindia\.com$/.test(host)) return /getQouteSearch/.test(p) ? 60 * 60 * 1000 : 20 * 1000;
  if (/mfapi\.in$/.test(host)) return 5 * 60 * 1000;
  return 5 * 60 * 1000; // IBJA, NCDEX, Screener, Google News
}

function cacheSet(key, entry) {
  if (proxyCache.has(key)) proxyCache.delete(key);
  proxyCache.set(key, entry);
  while (proxyCache.size > MAX_CACHE_ENTRIES) {
    const oldest = proxyCache.keys().next().value;
    proxyCache.delete(oldest);
  }
}

async function getNseCookies(force) {
  if (!force && nseCookie && Date.now() - nseCookieAt < 4 * 60 * 1000) return nseCookie;
  try {
    const r = await fetch('https://www.nseindia.in/get-quotes/equity?symbol=RELIANCE', {
      headers: {
        'User-Agent': UA,
        'Accept': 'text/html,application/xhtml+xml,*/*',
        'Accept-Language': 'en-IN,en;q=0.9'
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(8000)
    });
    const list = typeof r.headers.getSetCookie === 'function'
      ? r.headers.getSetCookie()
      : [r.headers.get('set-cookie') || ''];
    const joined = list.map(c => String(c).split(';')[0]).filter(Boolean).join('; ');
    if (joined) {
      nseCookie = joined;
      nseCookieAt = Date.now();
    }
  } catch (e) {
    // Keep any previous cookie or proceed empty
  }
  return nseCookie;
}

async function fetchUpstream(target, retry) {
  const host = target.hostname;
  const isNseApi = (host === 'www.nseindia.com' || host === 'www.nseindia.in') && target.pathname.startsWith('/api/');
  const headers = {
    'User-Agent': UA,
    'Accept-Language': 'en-IN,en;q=0.9'
  };

  if (/ncdex\.com$|ibjarates\.com$/.test(host)) {
    headers['Accept'] = 'text/html,text/csv,application/xhtml+xml,*/*';
  } else if (host === 'news.google.com') {
    headers['Accept'] = 'application/rss+xml,application/xml,text/xml,*/*';
  } else if (host === 'www.screener.in') {
    headers['Accept'] = 'text/html,application/json,*/*';
  } else {
    headers['Accept'] = 'application/json,text/plain,*/*';
  }

  if (host === 'api.bseindia.com') {
    headers['Referer'] = 'https://www.bseindia.com/';
    headers['Origin'] = 'https://www.bseindia.com';
  } else if (isNseApi) {
    headers['Referer'] = `https://${host}/get-quotes/equity`;
    if (!retry) {
      const cookie = await getNseCookies(true);
      if (cookie) headers['Cookie'] = cookie;
    } else if (nseCookie && Date.now() - nseCookieAt < 4 * 60 * 1000) {
      headers['Cookie'] = nseCookie;
    }
  }

  const timeoutMs = /amfiindia\.com$/.test(host) ? 15000 : 10000;
  const r = await fetch(target.toString(), {
    method: 'GET',
    headers,
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs)
  });

  // Guard against unexpected redirects to disallowed hosts.
  if (r.url) {
    try {
      const finalUrl = new URL(r.url);
      if (finalUrl.protocol !== 'https:' || !PROXY_HOSTS.has(finalUrl.hostname)) {
        return { status: 403, contentType: 'text/plain; charset=utf-8', body: 'Redirect host not allowed' };
      }
    } catch (e) {
      return { status: 502, contentType: 'text/plain; charset=utf-8', body: 'Invalid upstream redirect' };
    }
  }

  const len = Number(r.headers.get('content-length') || 0);
  if (len > MAX_RESPONSE_BYTES) {
    return { status: 502, contentType: 'text/plain; charset=utf-8', body: 'Upstream response too large' };
  }

  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > MAX_RESPONSE_BYTES) {
    return { status: 502, contentType: 'text/plain; charset=utf-8', body: 'Upstream response too large' };
  }

  const body = buf.toString('utf8');
  if (isNseApi && retry && (r.status === 401 || r.status === 403 || !body.trim().startsWith('{'))) {
    return fetchUpstream(target, false);
  }

  const rawCt = r.headers.get('content-type') || 'text/plain; charset=utf-8';
  const contentType = rawCt.split(';')[0].trim() + '; charset=utf-8';
  return { status: r.status, contentType, body };
}

app.get('/api/proxy', async (req, res) => {
  res.setHeader('X-MP-Proxy', '1');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const rawUrl = String(req.query.url || '').trim();
  if (!rawUrl || rawUrl.length > 2048) {
    return res.status(400).type('text/plain').send('url query parameter required');
  }

  let target;
  try {
    target = new URL(rawUrl);
  } catch (e) {
    return res.status(400).type('text/plain').send('invalid url');
  }

  if (
    target.protocol !== 'https:' ||
    target.username ||
    target.password ||
    (target.port && target.port !== '443') ||
    !PROXY_HOSTS.has(target.hostname)
  ) {
    return res.status(403).type('text/plain').send('host not allowed');
  }

  const key = target.toString();
  const ttl = proxyTtlFor(target);
  const hit = proxyCache.get(key);
  if (hit && Date.now() - hit.at < (hit.ttl || ttl)) {
    res.setHeader('Content-Type', hit.contentType);
    return res.status(hit.status).send(hit.body);
  }

  let job = proxyInflight.get(key);
  if (!job) {
    job = fetchUpstream(target, true)
      .then(result => {
        if (result.status >= 200 && result.status < 300) {
          cacheSet(key, { ...result, at: Date.now(), ttl });
        } else if (result.status === 403 && /ncdex\.com$/.test(target.hostname) && /rejected/i.test(result.body)) {
          // Short negative cache for NCDEX WAF blocks so polls fail fast without hammering upstream.
          cacheSet(key, { ...result, at: Date.now(), ttl: 5 * 60 * 1000 });
        }
        return result;
      })
      .finally(() => {
        proxyInflight.delete(key);
      });
    proxyInflight.set(key, job);
  }

  try {
    const result = await job;
    res.setHeader('Content-Type', result.contentType);
    return res.status(result.status).send(result.body);
  } catch (e) {
    const isTimeout = e && (e.name === 'TimeoutError' || e.name === 'AbortError');
    return res.status(isTimeout ? 504 : 502).type('text/plain').send(isTimeout ? 'Upstream timeout' : 'Upstream fetch failed');
  }
});

app.use((req, res, next) => {
  let reqPath = req.path || '/';
  try {
    reqPath = decodeURIComponent(reqPath);
  } catch (e) {
    return res.status(400).send('Bad Request');
  }

  const normalized = path.posix.normalize(reqPath);
  if (normalized.includes('..')) {
    return res.status(403).send('Forbidden');
  }

  const lower = normalized.toLowerCase();
  if (
    BLOCKED_EXACT.has(lower) ||
    BLOCKED_PREFIXES.some(p => lower === p.slice(0, -1) || lower.startsWith(p)) ||
    lower.split('/').some(seg => seg.startsWith('.') && seg.length > 1) ||
    (!lower.includes('/', 1) && /\.(md|txt)$/i.test(lower))
  ) {
    return res.status(404).send('Not Found');
  }

  // Mirror headers from firebase.json
  if (lower === '/sw.js') {
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Service-Worker-Allowed', '/');
  } else if (lower === '/' || lower === '/index.html') {
    res.setHeader('Cache-Control', 'no-cache');
  } else if (lower === '/version.json' || lower.startsWith('/data/nse/')) {
    res.setHeader('Cache-Control', 'no-store');
  } else if (lower === '/manifest.webmanifest') {
    res.setHeader('Content-Type', 'application/manifest+json');
    res.setHeader('Cache-Control', 'no-cache');
  }

  next();
});

app.use(express.static(ROOT, {
  index: 'index.html',
  dotfiles: 'deny',
  setHeaders(res, filePath) {
    if (filePath.endsWith('.webmanifest')) {
      res.setHeader('Content-Type', 'application/manifest+json');
    } else if (filePath.endsWith('.wasm')) {
      res.setHeader('Content-Type', 'application/wasm');
    }
  }
}));

// Serve index.html only for extensionless HTML navigation requests (e.g. deep links).
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).type('application/json').send('{"error":"Not Found"}');
  }
  const acceptsHtml = req.accepts('html');
  const hasExt = path.posix.extname(req.path || '') !== '';
  if (acceptsHtml && !hasExt && !req.path.startsWith('/data/')) {
    res.setHeader('Cache-Control', 'no-cache');
    return res.sendFile(path.join(ROOT, 'index.html'));
  }
  return res.status(404).send('Not Found');
});

app.listen(PORT, HOST, () => {
  console.log(`MarketPulse Pro serving on http://${HOST}:${PORT}`);
});
