/* MarketPulse Pro · splash cover updater, splash title reveal, and service worker registration
 * Extracted from inline <body> scripts in index.html so CSP can disallow 'unsafe-inline' in script-src. */
(function () {
  'use strict';
  var o = window.__cover;
  var splash = document.getElementById('splash');
  var pic = splash && splash.querySelector('picture');
  if (o && o.id !== 'orig' && pic) {
    var s = pic.querySelectorAll('source'), img = pic.querySelector('img');
    if (o.pd) {
      s.forEach(function (n) { n.remove(); });
      var wide = matchMedia('(min-width: 700px) and (min-aspect-ratio: 1/1)').matches;
      img.src = wide ? o.wd : o.pd;
    } else {
      s[0].srcset = o.w + '.webp';
      s[1].srcset = o.w + '.jpg';
      s[2].srcset = o.p + '.webp';
      img.src = o.p + '.jpg';
    }
    // 7.04: a moving cover plays a muted, looping video over its still poster. Skipped on data saver, a 2G link
    // or reduced motion (the poster stays). The service worker does not cache .mp4, so it streams from the site.
    if (o.v) {
      var conn = navigator.connection || {};
      var calm = conn.saveData || /(^|-)2g$/.test(String(conn.effectiveType || '')) || matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!calm) {
        var v = document.createElement('video');
        v.className = 'splash-video';
        v.muted = true; v.defaultMuted = true; v.loop = true; v.autoplay = true; v.playsInline = true;
        v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
        v.preload = 'auto'; v.poster = img.currentSrc || img.src; v.src = o.v;
        var st = v.style;
        st.position = 'absolute'; st.left = '0'; st.top = '0'; st.width = '100%'; st.height = '100%';
        st.objectFit = 'cover'; st.objectPosition = '50% 50%'; st.opacity = '0'; st.transition = 'opacity .5s ease';
        v.addEventListener('playing', function () { st.opacity = '1'; });
        pic.parentNode.insertBefore(v, pic.nextSibling);
        var p = v.play(); if (p && p.catch) p.catch(function () { });
      }
    }
  }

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
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function (e) {
        console.warn('SW registration failed', e);
      });
    });
  }
})();
