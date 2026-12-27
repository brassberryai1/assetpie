/* MarketPulse Pro 7.165 · screen entrance motion
   What moves: the Home net-worth figure counts up, the Home donuts draw themselves,
   the Screener rings sweep to their value. Nothing else on the app changes.
   Guards: once per screen open, never on a refresh, under 600ms, off for reduced motion,
   and it waits for the splash cover so the two never overlap. */
(function () {
  'use strict';
  try {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  } catch (e) { }
  var DUR = 520;
  var navType = '';
  try { navType = (performance.getEntriesByType('navigation')[0] || {}).type || ''; } catch (e) { }
  var firstRender = true;

  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }

  function coverGone() {
    var c = document.querySelector('.splash-cover');
    if (!c) return true;
    if (c.classList.contains('hide') || c.classList.contains('gone')) return true;
    var cs = getComputedStyle(c);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return true;
    return false;
  }
  function whenCoverGone(fn) {
    if (coverGone()) { fn(); return; }
    var waited = 0;
    var iv = setInterval(function () {
      waited += 120;
      if (coverGone() || waited > 8000) { clearInterval(iv); fn(); }
    }, 120);
  }

  // One decision per screen render: the first render after a fresh open animates,
  // the first render after a reload does not, and every later render (coming back
  // to a screen from another tab) animates again.
  var pendingSkip = null;
  function skipThisRender() {
    if (pendingSkip !== null) return pendingSkip;
    if (firstRender) {
      firstRender = false;
      pendingSkip = (navType === 'reload' || navType === 'back_forward') ? true : false;
      return pendingSkip;
    }
    return false;
  }
  function newRender() { pendingSkip = null; }

  var seenCanvas = new WeakSet();
  var seenRing = new WeakSet();
  var seenFigure = new WeakSet();

  // ---- donuts: the ring sweeps itself in with a conic mask, no redraw needed ----
  // A proportional donut cannot be grown by scaling its values (the slices keep their
  // shares), so the reveal is a mask that opens clockwise from the top.
  var seenDonut = new WeakSet();
  function animateDonuts(root) {
    if (!root || !root.querySelectorAll) return;
    var cs = root.querySelectorAll('canvas#dMem, canvas#dClass, canvas#dAlloc');
    for (var i = 0; i < cs.length; i++) {
      var cv = cs[i];
      if (seenDonut.has(cv)) continue;
      seenDonut.add(cv);
      if (skipThisRender()) continue;
      (function (cv) {
        var t0 = now();
        var set = function (deg) {
          var g = 'conic-gradient(from 0deg at 50% 50%, #000 0deg, #000 ' + deg + 'deg, rgba(0,0,0,0) ' + deg + 'deg)';
          try { cv.style.webkitMaskImage = g; cv.style.maskImage = g; } catch (e) { }
        };
        set(0);
        (function step() {
          var p = Math.min(1, (now() - t0) / DUR);
          set(360 * easeOut(p));
          if (p < 1) requestAnimationFrame(step);
          else { try { cv.style.webkitMaskImage = ''; cv.style.maskImage = ''; } catch (e) { } }
        })();
      })(cv);
    }
  }

  // ---- CSS rings: .ui-ring / .scr-ring / .scr-scanring carry --p:<n>% ----
  function animateRings(root) {
    if (!root || !root.querySelectorAll) return;
    var rings = root.querySelectorAll('.ui-ring[style*="--p"], .scr-ring[style*="--p"], .scr-scanring [style*="--p"], .scr-scanring');
    for (var i = 0; i < rings.length; i++) {
      var el = rings[i];
      if (seenRing.has(el)) continue;
      var raw = (el.style.getPropertyValue('--p') || '').trim();
      var target = parseFloat(raw);
      if (!isFinite(target)) continue;
      seenRing.add(el);
      if (skipThisRender()) continue;
      (function (el, target, unit) {
        var t0 = now();
        el.style.setProperty('--p', '0' + unit);
        (function step() {
          var p = Math.min(1, (now() - t0) / DUR);
          el.style.setProperty('--p', (target * easeOut(p)) + unit);
          if (p < 1) requestAnimationFrame(step);
        })();
      })(el, target, raw.indexOf('%') >= 0 ? '%' : '');
    }
  }

  // ---- Home net-worth figure counts up ----
  function animateFigure(root) {
    if (!root || !root.querySelector) return;
    var els = root.querySelectorAll('.hero .big');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (seenFigure.has(el)) continue;
      var txt = (el.textContent || '').trim();
      if (!/^[\u20B9]?[\d,]+$/.test(txt)) continue;
      var digits = txt.replace(/[^\d]/g, '');
      var target = parseInt(digits, 10);
      if (!isFinite(target) || target < 1000) continue;
      seenFigure.add(el);
      if (skipThisRender()) continue;
      var prefix = txt.charAt(0) === '\u20B9' ? '\u20B9' : '';
      var fmt = function (v) {
        try { return prefix + Math.round(v).toLocaleString('en-IN'); }
        catch (e) { return prefix + String(Math.round(v)); }
      };
      (function (el, target, fmt) {
        var t0 = now();
        el.textContent = fmt(0);
        (function step() {
          var p = Math.min(1, (now() - t0) / DUR);
          el.textContent = fmt(target * easeOut(p));
          if (p < 1) requestAnimationFrame(step);
        })();
      })(el, target, fmt);
    }
  }

  function runFor(root) {
    animateFigure(root);
    animateDonuts(root);
    animateRings(root);
  }

  var scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(function () {
      scheduled = false;
      newRender();
      runFor(document.getElementById('app') || document.body);
    }, 60);
  }

  function start() {
    whenCoverGone(function () {
      runFor(document.getElementById('app') || document.body);
      var app = document.getElementById('app');
      if (!app || !window.MutationObserver) return;
      var mo = new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
          if (muts[i].addedNodes && muts[i].addedNodes.length) { schedule(); return; }
        }
      });
      mo.observe(app, { childList: true, subtree: true });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
