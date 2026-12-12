/* MarketPulse Pro · 7.02: the opening cover as a film.
 *
 * The rule this file exists for: the app must still open instantly, and the film must never cost him something he did
 * not ask for. So:
 *   - the still frame paints first (the video's poster and the cover picture behind it), and the film only starts after
 *     the first screen has been painted;
 *   - it does not start at all on data saver, on a slow connection, with reduced motion turned on, or on a phone that is
 *     on a low battery and not charging;
 *   - it pauses the moment the app goes to the background, and the moment the splash is gone, so nothing keeps decoding
 *     behind the app;
 *   - muted, playsinline, looping: it never asks for a tap, never takes the screen, never makes a sound.
 */
(function () {
  'use strict';
  var v = document.getElementById('splashVideo');
  if (!v) return;

  var reduced = false;
  try { reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { }
  var conn = navigator.connection || navigator.mozConnection || {};
  var saveData = !!conn.saveData || /(^|-)2g$/.test(String(conn.effectiveType || ''));
  var lowBattery = false;
  var stopped = false, started = false;

  function allowed() {
    if (stopped || reduced || saveData || lowBattery) return false;
    if (document.hidden) return false;
    return true;
  }

  function play() {
    if (!allowed()) return;
    var p;
    try { p = v.play(); } catch (e) { return; }
    if (p && p.then) {
      p.then(function () { v.classList.add('on'); }, function () { /* refused: the still frame stays */ });
    } else {
      v.classList.add('on');
    }
  }

  function pause() {
    try { v.pause(); } catch (e) { }
  }

  // battery: a phone under 20% and not charging keeps the still frame
  if (navigator.getBattery) {
    navigator.getBattery().then(function (b) {
      function check() {
        lowBattery = b.level <= 0.2 && !b.charging;
        if (lowBattery) { pause(); v.classList.remove('on'); }
        else if (!started) start();
        else play();
      }
      check();
      b.addEventListener('levelchange', check);
      b.addEventListener('chargingchange', check);
    }, function () { start(); });
  } else {
    start();
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) pause();
    else play();
  });

  // once the splash is gone, the film has no reason to keep running
  var splash = document.getElementById('splash');
  if (splash && window.MutationObserver) {
    new MutationObserver(function () {
      if (splash.classList.contains('out')) { stopped = true; pause(); }
    }).observe(splash, { attributes: true, attributeFilter: ['class'] });
  }

  // two frames and a beat: the first screen is painted before any video byte is asked for
  function start() {
    started = true;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { setTimeout(play, 60); });
    });
  }
  if (!navigator.getBattery) start();
})();
