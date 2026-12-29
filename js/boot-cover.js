/* MarketPulse Pro · splash cover updater, splash title reveal, and service worker registration
 * Extracted from inline <body> scripts in index.html so CSP can disallow 'unsafe-inline' in script-src. */
(function () {
  'use strict';
  try {
    var h = JSON.parse(localStorage.getItem('fp_ui_hint') || 'null') || {}, el = document.getElementById('splashTitle');
    if (el) {
      var clean = function (v, d) {
        v = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim() : '';
        v = Array.from(v).slice(0, 30).join('').trim();
        return v || d;
      };
      var name = clean(h.appName === 'MarketView' ? '' : h.appName, 'MarketPulse Pro'), sub = clean(h.appSub === 'Dugar Family' ? '' : h.appSub, 'Portfolio tracker'), i = 0, total = Array.from(name + sub).length;
      var fill = function (line, text, fitAt) {
        line.textContent = '';
        text.split(' ').forEach(function (w, wi) {
          if (wi) line.appendChild(document.createTextNode(' '));
          var cw = document.createElement('span'); cw.className = 'cw';
          Array.from(w).forEach(function (c) {
            var sp = document.createElement('span');
            sp.style.setProperty('--i', i++);
            sp.textContent = c;
            cw.appendChild(sp);
          });
          line.appendChild(cw);
        });
        var n = Array.from(text).length;
        line.style.setProperty('--fit', n > fitAt ? Math.max(0.5, fitAt / n).toFixed(3) : 1);
      };
      if (name !== 'MarketPulse Pro' || sub !== 'Portfolio tracker') {
        fill(el.querySelector('.splash-l1'), name, 12);
        fill(el.querySelector('.splash-l2'), sub, 14);
      }
      if (total > 22) el.style.setProperty('--step', Math.round(70 * 22 / total) + 'ms');
      el.setAttribute('aria-label', name + ' · ' + sub);
    }
  } catch (e) { }

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    // 7.144: an update has to reach the phone on the open it lands on, not the one after. Three things do that:
    // the registration is asked to check for a new worker every time the app is opened and every time it comes back
    // to the foreground; and when a new worker takes control of this page - which means the files on disk have just
    // been replaced - the page reloads itself once so the new bundle is what he is looking at, instead of a page
    // running yesterday's scripts against today's service worker.
    var swReloaded = false;
    try { swReloaded = sessionStorage.getItem('fp_sw_reloaded') === '1'; } catch (e) { }
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (swReloaded) return;
      swReloaded = true;
      try { sessionStorage.setItem('fp_sw_reloaded', '1'); } catch (e) { }
      setTimeout(function () { try { location.replace(location.pathname + '?u=' + Date.now()); } catch (e) { } }, 1200);
    });
    var lastSwCheck = 0;
    var swBackoffMs = 2 * 60 * 1000;
    function checkSwUpdate(reg) {
      if (!reg || typeof reg.update !== 'function') return;
      var now = Date.now();
      if (now - lastSwCheck < swBackoffMs) return;
      lastSwCheck = now;
      try {
        var p = reg.update();
        if (p && typeof p.then === 'function') {
          p.then(function () {
            swBackoffMs = 2 * 60 * 1000;
          }).catch(function (err) {
            var msg = String((err && err.message) || err || '');
            if (msg.indexOf('429') >= 0) swBackoffMs = 5 * 60 * 1000;
          });
        }
      } catch (e) { }
    }
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js', { scope: './' }).then(function (reg) {
        // register() already fetches/checks sw.js on load; avoid firing a duplicate update immediately.
        lastSwCheck = Date.now();
        document.addEventListener('visibilitychange', function () {
          if (!document.hidden) checkSwUpdate(reg);
        });
      }).catch(function (e) {
        var msg = String((e && e.message) || e || '');
        if (msg.indexOf('429') < 0) console.warn('SW registration failed', e);
      });
    });
  }
})();

/* 7.39: a build that cannot start must never leave a blank screen.
   Two signals show a small repair panel: an app script that fails to load before the app is up, and
   the app not reaching its first screen 15 s after the page is ready. Repair drops this app's cached
   files and reopens the page on a fresh address. IndexedDB (portfolio, profiles, documents) is never touched. */
(function () {
  'use strict';
  var box = null, t = null, poll = null;
  function ready() { return !!window.__mpReady; }
  function drop() { if (box && box.parentNode) { box.parentNode.removeChild(box); } box = null; clearInterval(poll); }
  // 7.40: a stuck service worker can hold unregister() open for ever, so the repair never waits on it:
  // each step is raced against a short timer and the page reopens on its own after 4 s at the latest.
  function settle(p, ms) {
    return Promise.race([p.catch(function () { }), new Promise(function (r) { setTimeout(r, ms); })]);
  }
  function repair() {
    var done = false;
    var go = function () {
      if (done) return;
      done = true;
      try { location.replace(location.pathname + '?r=' + Date.now()); }
      catch (e) { try { location.reload(); } catch (e2) { } }
    };
    setTimeout(go, 4000);
    var jobs = [];
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
        jobs.push(settle(navigator.serviceWorker.getRegistrations().then(function (rs) {
          return Promise.all(rs.map(function (r) { return settle(r.unregister(), 2500); }));
        }), 2500));
      }
    } catch (e) { }
    try {
      if (window.caches && caches.keys) {
        jobs.push(settle(caches.keys().then(function (ks) {
          return Promise.all(ks.filter(function (k) { return k.indexOf('b2-web-') === 0; }).map(function (k) { return caches.delete(k); }));
        }), 2500));
      }
    } catch (e) { }
    Promise.all(jobs).then(go, go);
  }
  function panel() {
    if (box || ready()) return;
    box = document.createElement('div');
    box.setAttribute('role', 'alertdialog');
    box.setAttribute('aria-label', 'The app did not finish loading');
    box.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:24px;background:#0d0f16;color:#f2f4fa;font:15px/1.45 -apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;text-align:center';
    var card = document.createElement('div');
    card.style.cssText = 'max-width:340px;width:100%';
    var h = document.createElement('div');
    h.style.cssText = 'font-size:19px;font-weight:600;margin:0 0 10px';
    h.textContent = 'The app did not finish loading';
    var p = document.createElement('p');
    p.style.cssText = 'margin:0 0 6px;color:#b9c0d4';
    p.textContent = 'An old copy of the app files is usually the reason. Repair reloads the app files. Your portfolio, profiles and documents stay on this device.';
    var b1 = document.createElement('button');
    b1.type = 'button';
    b1.textContent = 'Repair and reload';
    b1.style.cssText = 'display:block;width:100%;margin:16px 0 10px;padding:14px;border:0;border-radius:12px;background:#ffb830;color:#141821;font-size:16px;font-weight:600';
    b1.onclick = function () { b1.disabled = true; b1.textContent = 'Repairing...'; repair(); };
    var b2 = document.createElement('button');
    b2.type = 'button';
    b2.textContent = 'Reload';
    b2.style.cssText = 'display:block;width:100%;padding:12px;border:1px solid #39415c;border-radius:12px;background:transparent;color:#f2f4fa;font-size:15px';
    b2.onclick = function () { try { location.reload(); } catch (e) { } };
    var foot = document.createElement('p');
    foot.style.cssText = 'margin:14px 0 0;font-size:12px;color:#7d859e';
    foot.textContent = 'Nothing is deleted. Your data never leaves this device.';
    card.appendChild(h); card.appendChild(p); card.appendChild(b1); card.appendChild(b2); card.appendChild(foot);
    box.appendChild(card);
    (document.body || document.documentElement).appendChild(box);
    try { b1.focus(); } catch (e) { }
    poll = setInterval(function () { if (ready()) drop(); }, 1000); // a slow build that arrives late takes the panel away
  }
  window.addEventListener('error', function (e) {
    var el = e && e.target;
    if (el && el.tagName === 'SCRIPT') setTimeout(function () { if (!ready()) panel(); }, 5000);
  }, true);
  function arm() { clearTimeout(t); t = setTimeout(function () { if (!ready()) panel(); }, 15000); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arm); else arm();
  window.__mpRepair = repair;
})();
