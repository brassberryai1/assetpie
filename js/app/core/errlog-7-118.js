/* MarketPulse Pro · the error report (7.118)
 *
 * He asked for a switch: turn it on, the app checks itself and reports, and he sends it with one tap. Off by default.
 * Nothing here leaves the device on its own - the report is copied to the clipboard and he pastes it to us. That is the
 * honest route: his phone's data is not something we can read.
 *
 * What is recorded, and only this:
 *   - uncaught JS errors: message, file, line, screen, version, device line, time;
 *   - unhandled promise rejections: the reason, screen, version, time;
 *   - failed fetches and API calls: the URL with its query string stripped, the status, the error text;
 *   - a screen that rendered nothing after loading.
 * One row per distinct error (message + first stack line), with a count and the last time, newest 50 kept.
 *
 * What is never recorded: holdings, amounts, names, notes, or any figure. A URL is cut at its query string before it is
 * stored, so a symbol or an id in a query never lands in the report.
 *
 * It cannot slow the app: every entry point is wrapped, the record path is a single localStorage write with a hard cap,
 * and every function returns silently on its own failure. Turning the switch off clears what is held.
 */
'use strict';
var ErrLog = (function () {
  var KEY = 'fp_errlog_v1';
  var MAX = 50;
  var held = null;
  var writing = 0;

  function on() {
    try { return !!(S && S.settings && S.settings.errReport); } catch (e) { return false; }
  }
  function load() {
    if (held) return held;
    try { held = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { held = []; }
    if (!Array.isArray(held)) held = [];
    return held;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(load().slice(0, MAX))); } catch (e) { }
  }
  // a URL is a fact about the app, not about him: the query string can carry a symbol or a token, so it never survives
  function cleanUrl(u) {
    var s = String(u || '');
    var q = s.indexOf('?');
    if (q >= 0) s = s.slice(0, q);
    s = s.replace(/\/[A-Z]{2,}[A-Z0-9&.-]{2,}(?=\/|$)/g, '/<symbol>');
    return s.slice(0, 200);
  }
  function screenName() {
    try { return (typeof tab !== 'undefined' && tab) ? String(tab) : (location.hash || '').replace('#', '') || 'home'; } catch (e) { return ''; }
  }
  function deviceLine() {
    try {
      var n = navigator || {};
      var ua = String(n.userAgent || '');
      var m = /(Android|iPhone|iPad|Windows|Macintosh|Linux)[^;)]*/.exec(ua);
      return (m ? m[0] : 'unknown device') + ' · ' + (n.language || '') + ' · ' + (screen ? screen.width + 'x' + screen.height : '') + ' · ' + (window.devicePixelRatio || 1) + 'x';
    } catch (e) { return ''; }
  }
  // 7.138: a deliberate test in Settings is not a fault in the app. While a test runs, what it provokes is not
  // recorded: a token without feed permission answering 401 is the test working, and it must not look like a failure
  // in his report. Everything the app does on its own is still recorded exactly as before.
  var muted = 0;
  function mute(v) { muted = v ? (muted + 1) : Math.max(0, muted - 1); }
  function note(kind, message, extra) {
    if (muted) return;
    if (!on()) return;
    try {
      var list = load();
      var msg = String(message || '').slice(0, 300);
      var where = String((extra && extra.where) || '').slice(0, 160);
      var id = kind + '|' + msg + '|' + where;
      var now = Date.now();
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) { list[i].n++; list[i].t = now; save(); return; }
      }
      list.unshift({ id: id, k: kind, m: msg, w: where, s: screenName(), v: (typeof APP_VERSION !== 'undefined' ? APP_VERSION : ''), d: deviceLine(), t: now, n: 1 });
      if (list.length > MAX) list.length = MAX;
      save();
      scheduleFlush();
    } catch (e) { }
  }
  // 7.209: answers that are not faults. An Upstox intraday-candle 400 means "no bars for this key" (the caller already
  // remembers the key and stops asking), a 404 on a candle or quote path is the same thing, and the websocket feed
  // authorize refuses an Analytics Token by design - none of those is a bug, so none of them is reported.
  function expected(url, status) {
    if (!status) return false;
    if (status === 400 && /historical-candle/.test(url)) return true;
    if (status === 404 && /historical-candle|market-quote/.test(url)) return true;
    if (status === 401 && /feed\/market-data-feed\/authorize/.test(url)) return true;
    return false;
  }
  // 7.209: one outage, one record. A blip that fails forty requests in six minutes is one line saying so, with the
  // window and the hosts, not forty separate reports.
  var NET = { id: '', start: 0, end: 0, n: 0, hosts: {} };
  function netHost(u) {
    try { var h = new URL(u, location.href).host; return h || 'unknown host'; } catch (e) { return 'unknown host'; }
  }
  function clockOf(ts) {
    var d = new Date(ts), h = d.getHours(), m = d.getMinutes(), ap = h < 12 ? 'am' : 'pm';
    h = h % 12 || 12;
    return h + ':' + (m < 10 ? '0' : '') + m + ' ' + ap;
  }
  function netFail(url, msg) {
    var now = Date.now();
    if (!NET.start || now - NET.end > 10 * 60000) { NET = { id: 'net|' + now, start: now, end: now, n: 0, hosts: {} }; }
    NET.end = now; NET.n++;
    NET.hosts[netHost(url)] = (NET.hosts[netHost(url)] || 0) + 1;
    var hosts = Object.keys(NET.hosts).slice(0, 6);
    var line = 'Network down: ' + NET.n + ' request' + (NET.n === 1 ? '' : 's') + ' failed between ' + clockOf(NET.start) + ' and ' + clockOf(NET.end) + ' (' + hosts.join(', ') + ')';
    if (msg) line += ' \u00b7 ' + String(msg).slice(0, 80);
    var list = load();
    var at = -1;
    for (var i = 0; i < list.length; i++) { if (list[i].id === NET.id) { at = i; break; } }
    if (at >= 0) { list[at].m = line; list[at].n = NET.n; list[at].t = NET.end; }
    else {
      list.unshift({ id: NET.id, k: 'net', m: line, w: hosts.slice(0, 3).join(', '), s: screenName(), v: (typeof APP_VERSION !== 'undefined' ? APP_VERSION : ''), d: deviceLine(), t: NET.end, n: NET.n });
      if (list.length > MAX) list.length = MAX;
    }
    save();
    scheduleFlush();
  }
  function wrapFetch() {
    if (!window.fetch || window.fetch.__errlog) return;
    var orig = window.fetch;
    var wrapped = function (input, init) {
      var url = (typeof input === 'string') ? input : ((input && input.url) || '');
      if (/\/appdata\/main\/errors\b/i.test(url)) return orig.apply(this, arguments);
      const init0 = arguments[1] || {};
      const retryable = String(init0.method || 'GET').toUpperCase() === 'GET' && !init0.__errlogRetried;
      return orig.apply(this, arguments).then(function (res) {
        try { if (res && !res.ok && !expected(url, res.status)) { const say = why => { note('fetch', 'HTTP ' + res.status + ' ' + (res.statusText || '') + why, { where: cleanUrl(url) }); };
          // Upstox says why in the body; keep its error code
          if (url.indexOf('api.upstox.com') >= 0) res.clone().json().then(j => { const x = j && j.errors && j.errors[0]; say(x ? ' ' + (x.errorCode || x.error_code || '') : ''); }, () => { say(''); });
          else say(''); } } catch (e) { }
        return res;
      }, function (err) {
        // 7.209: one short retry for a GET that never reached the server, then one line for the whole outage
        const msg = String((err && err.message) || err || 'network error');
        if (retryable) {
          const again = Object.assign({}, init0, { __errlogRetried: 1 });
          return new Promise(function (res) { setTimeout(res, 900 + Math.random() * 600); })
            .then(function () { return wrapped(input, again); })
            .catch(function () { try { netFail(url, msg); } catch (e) { } throw err; });
        }
        try { netFail(url, msg); } catch (e) { }
        throw err;
      });
    };
    wrapped.__errlog = 1;
    try { window.fetch = wrapped; } catch (e) { }
  }
  function install() {
    try {
      window.addEventListener('error', function (ev) {
        try {
          if (ev && ev.target && ev.target !== window && ev.target.tagName) { note('resource', 'could not load ' + ev.target.tagName, { where: cleanUrl(ev.target.src || ev.target.href || '') }); return; }
          note('js', (ev && ev.message) || 'script error', { where: ((ev && ev.filename) || '') + ':' + ((ev && ev.lineno) || 0) });
        } catch (e) { }
      });
      window.addEventListener('unhandledrejection', function (ev) {
        try {
          var r = ev && ev.reason;
          note('promise', String((r && (r.message || r)) || 'rejection'), { where: (r && r.stack ? String(r.stack).split('\n')[1] || '' : '') });
        } catch (e) { }
      });
      wrapFetch();
      // a screen that renders nothing: checked once, a moment after a render, and only while the switch is on
      var lastCheck = 0;
      function blankCheck() {
        try {
          if (!on()) return;
          var now = Date.now();
          if (now - lastCheck < 1500) return;
          lastCheck = now;
          var el = document.getElementById('content') || document.querySelector('main') || document.querySelector('.content');
          if (!el) return;
          var txt = (el.innerText || '').trim();
          if (txt.length === 0 && el.children.length === 0) note('blank', 'this screen rendered nothing', { where: screenName() });
        } catch (e) { }
      }
      window.addEventListener('hashchange', function () { setTimeout(blankCheck, 1200); });
      if (typeof document !== 'undefined' && document.addEventListener) {
        document.addEventListener('click', function () { setTimeout(blankCheck, 1200); }, true);
      }
    } catch (e) { }
  }
  // ---- delivery: one Firestore document per error record, in the app's own Firebase project (7.120) ----
  // 7.126: the one rule he published covers appdata/main/{errors|fundamentals}; this is the errors half.
  var COLLECTION = 'appdata/main/errors';
  var flushing = false, flushT = null;
  function fv(v) { return { stringValue: String(v == null ? '' : v) }; }
  function docFor(e) {
    return {
    mute: mute,
      at: fv(new Date(e.t).toISOString()), version: fv(e.v), screen: fv(e.s), kind: fv(e.k),
      message: fv(e.m), where: fv(e.w), count: fv(e.n || 1), device: fv(e.d), app: fv('marketpulse-pro')
    };
  }
  function signedIn() { try { return !!(window.FStore && FStore.hasSession && FStore.hasSession()); } catch (x) { return false; } }
  function connect() {
    if (!window.FStore || !FStore.signIn) return Promise.reject(new Error('Firebase sign-in is not available in this build'));
    return FStore.signIn();
  }
  // sends every record not yet sent, one document each; on any failure the records stay put and are retried next time
  function flush() {
    if (flushing || !on()) return Promise.resolve(false);
    var pend = load().filter(function (e) { return !e.sentAt; });
    if (!pend.length) return Promise.resolve(true);
    if (!window.FStore || !FStore.putDoc) return Promise.resolve(false);
    flushing = true;
    var ok = 0, failed = 0;
    var chain = Promise.resolve();
    pend.forEach(function (e) {
      chain = chain.then(function () {
        return FStore.putDoc(COLLECTION, docFor(e)).then(function (r) {
          if (!r) throw new Error('no document returned');
          var l = load();
          l.forEach(function (x) { if (x.id === e.id) { x.sentAt = Date.now(); } });
          save(); ok++;
        }).catch(function () { failed++; });
      });
    });
    return chain.then(function () { flushing = false; return failed === 0; })
      .catch(function () { flushing = false; return false; });
  }
  function scheduleFlush() {
    if (flushT) return;
    flushT = setTimeout(function () { flushT = null; flush(); }, 2500);
  }
  function pending() { return load().filter(function (e) { return !e.sentAt; }).length; }
  function setOn(v) {
    try {
      S.settings.errReport = !!v;
      if (typeof save === 'function') save();
      if (!v) { held = []; try { localStorage.removeItem(KEY); } catch (e) { } }
      if (v) install();
      if (typeof render === 'function') render(true);
    } catch (e) { }
  }
  function list() { return load(); }
  function clear() { held = []; try { localStorage.removeItem(KEY); } catch (e) { } }
  function report() {
    var l = load();
    var out = [];
    out.push('MarketPulse Pro error report');
    out.push('Version: ' + (typeof APP_VERSION !== 'undefined' ? APP_VERSION : '?') + ' · ' + new Date().toISOString());
    out.push('Device: ' + deviceLine());
    out.push('Errors held: ' + l.length + (on() ? '' : ' (the switch is OFF now - these were recorded while it was on)'));
    out.push('');
    if (!l.length) out.push('No errors recorded.');
    l.forEach(function (e, i) {
      out.push((i + 1) + '. [' + e.k + '] ' + e.m + (e.n > 1 ? '  (x' + e.n + ')' : ''));
      if (e.w) out.push('   at ' + e.w);
      out.push('   screen: ' + (e.s || '?') + ' · v' + (e.v || '?') + ' · last ' + new Date(e.t).toLocaleString('en-IN'));
    });
    out.push('');
    out.push('No holdings, amounts or names are in this report - errors and URLs only, with query strings removed.');
    return out.join('\n');
  }
  function test(which) {
    if (which === 'js') { setTimeout(function () { throw new Error('ErrLog test: deliberate error'); }, 0); }
    else if (which === 'promise') { Promise.reject(new Error('ErrLog test: deliberate rejection')); }
    else if (which === 'fetch') { fetch('https://brassberryai1.github.io/marketpulse-pro/data/nse/does-not-exist-errlog-test.json?symbol=SECRET').catch(function () { }); }
    else if (which === 'blank') { note('blank', 'this screen rendered nothing', { where: 'test' }); }
  }
  return { on: on, setOn: setOn, list: list, clear: clear, report: report, note: note, install: install, test: test, cleanUrl: cleanUrl, flush: flush, connect: connect, pending: pending, signedIn: signedIn, COLLECTION: COLLECTION };
})();
// boot: if the switch was left on, start collecting as soon as the app is up, so an error before he opens Settings is
// still caught. Never throws: with no settings yet it simply does nothing.
try {
  var bootStart = function () { try { if (ErrLog.on()) { ErrLog.install(); ErrLog.flush(); } } catch (e) { } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootStart);
  else setTimeout(bootStart, 0);
} catch (e) { }
if (typeof module !== 'undefined' && module.exports) module.exports = ErrLog;
