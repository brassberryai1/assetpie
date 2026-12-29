/* MarketPulse Pro · 7.03: the opening cover is his picture, drifting very slowly (CSS, graphics chip only).
 * On data saver, a 2G link or a low battery that is not charging it stands still: this adds .still to the opening
 * screen, and the stylesheet stops the drift. Nothing is fetched or drawn here. Hidden tabs already pause CSS animation. */
(function () {
  'use strict';
  var splash = document.getElementById('splash');
  if (!splash) return;
  function still() { splash.classList.add('still'); }
  var conn = navigator.connection || navigator.mozConnection || {};
  if (conn.saveData || /(^|-)2g$/.test(String(conn.effectiveType || ''))) still();
  if (navigator.getBattery) {
    navigator.getBattery().then(function (b) {
      function check() { if (b.level <= .2 && !b.charging) still(); else splash.classList.remove('still'); }
      check();
      b.addEventListener('levelchange', check);
      b.addEventListener('chargingchange', check);
    }, function () { });
  }
})();
