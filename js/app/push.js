/* MarketPulse Pro · 7.10: Settings › Phone alerts (loaded on demand with the settings group).
 * Turns push notifications on for this phone (Firebase Cloud Messaging web push, vendored compat scripts in lib/firebase/,
 * loaded only when the switch is turned on) and sets the price-move % and FD reminder days. The list the alert checker reads
 * is written by pushSyncConfig (js/app/account.js) into users/{uid}/alerts/config: symbols and FD dates only, no amounts.
 * Until FIREBASE.vapidKey is filled in js/config.js the screen says "Notifications not set up yet" and changes nothing. */
'use strict';
var FB_LIBS = ['lib/firebase/firebase-app-compat-10.14.1.js', 'lib/firebase/firebase-messaging-compat-10.14.1.js'];
function pushPrefs() { const c = PushAlerts.prefsOf(S.settings); S.settings.push = Object.assign(S.settings.push || {}, c); return S.settings.push; }
function pushReady() { const f = GCFG.FIREBASE || {}; return !!(f.vapidKey && f.messagingSenderId && f.apiKey && window.PushAlerts); }
function pushSupported() { return 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window; }
function fbMessaging() {
  return loadScript(FB_LIBS[0]).then(() => loadScript(FB_LIBS[1])).then(() => {
    const f = GCFG.FIREBASE, fb = window.firebase;
    const app = fb.apps.length ? fb.app() : fb.initializeApp({ apiKey: f.apiKey, authDomain: f.authDomain, projectId: f.projectId, appId: f.appId, messagingSenderId: f.messagingSenderId });
    return fb.messaging(app);
  });
}
// must start from a tap: the permission prompt is the first call
function pushGetToken() {
  return Notification.requestPermission().then(p => {
    if (p !== 'granted') throw new Error('Notifications are not allowed for this site. Allow them in the browser settings.');
    return navigator.serviceWorker.ready;
  }).then(reg => fbMessaging().then(m => m.getToken({ vapidKey: GCFG.FIREBASE.vapidKey, serviceWorkerRegistration: reg })))
    .then(t => { if (!t) throw new Error('Could not register this phone for alerts'); const d = pushDev(); d.token = t; pushDevSave(d); return t; });
}
function pushTest() {
  if (!pushSupported()) { toast('This browser cannot show notifications'); return; }
  Notification.requestPermission().then(p => {
    if (p !== 'granted') { toast('Notifications are not allowed for this site'); return; }
    return navigator.serviceWorker.ready.then(reg => reg.showNotification('MarketPulse Pro · test', { body: 'Your alerts will look like this.', icon: 'icons/icon-192.png', badge: 'icons/favicon-32.png', tag: 'mp-test' }))
      .then(() => toast('Test notification sent'));
  }).catch(e => toast(e.message || 'Could not show a notification'));
}
function pushSaveNow(msgOk) {
  save();
  if (!fsOn()) return Promise.resolve(false);
  return pushSyncConfig(true).then(() => { if (msgOk) toast(msgOk); return true; }, e => { console.warn('Alerts', e); toast('Saved on this phone. The alert list will upload at the next sync.'); return false; });
}
function openPushSettings() {
  openSheet('Phone alerts', body => {
    function draw() {
      const p = pushPrefs(), ready = pushReady(), sup = pushSupported(), perm = sup ? Notification.permission : 'unsupported', dev = pushDev();
      const on = !!(p.on && dev.token && perm === 'granted');
      let x = '';
      if (!ready) x += '<div class="card soft warn-t">🔕 <b>Notifications not set up yet.</b> The owner still has to finish the Firebase setup (docs/SETUP.md). Everything else in the app works as before.</div>';
      else if (!sup) x += '<div class="card soft warn-t">This browser cannot receive notifications. On iPhone, add the app to the Home Screen first and open it from there.</div>';
      x += `<div class="row between toggle-row"><div><b>Notifications</b><div class="hint">${(perm === 'denied' ? 'Blocked in browser settings. Allow notifications for this site, then try again.' : 'Alerts reach this phone even when the app is closed.')}</div></div><label class="switch"><input type="checkbox" id="pu_on"${(on ? ' checked' : '')}${(!ready || !sup || perm === 'denied' ? ' disabled' : '')}><span></span></label></div>`;
      x += `<div class="field"><label>Tell me when a stock I hold moves more than (%) in a day</label><input type="number" id="pu_pct" min="0.5" max="50" step="0.5" inputmode="decimal" value="${p.movePct}"></div>`;
      x += `<div class="field"><label>Remind me before an FD matures (days before)</label><input type="number" id="pu_days" min="0" max="60" step="1" inputmode="numeric" value="${p.fdDays}"></div>`;
      x += `<div class="row between toggle-row"><div><b>Also on the maturity day</b><div class="hint">Around 9 in the morning.</div></div><label class="switch"><input type="checkbox" id="pu_day"${(p.fdOnDay ? ' checked' : '')}><span></span></label></div>`;
      x += '<button type="button" class="btn block mt" id="pu_test">Send test notification</button>';
      x += `<div class="card hint mt">🔒 To send alerts while the app is closed, a short list is kept in your own Firebase folder without the lock: the names of the stocks you hold and the dates your FDs mature, with the bank's name. No quantities, amounts, PAN or account numbers. Price moves are checked every 15 minutes during market hours.${(fsOn() ? '' : ' <b>Sign in under Account &amp; sync</b> so the list can reach the cloud.')}</div>`;
      body.innerHTML = x;
      const onEl = $('#pu_on', body);
      onEl.onchange = function () {
        const want = this.checked;
        if (!want) { p.on = false; pushSaveNow('Notifications off').then(draw); return; }
        onEl.disabled = true;
        pushGetToken().then(() => { p.on = true; return pushSaveNow('Notifications on'); })
          .catch(e => { p.on = false; save(); toast(e.message || 'Could not turn notifications on'); }).then(draw);
      };
      $('#pu_pct', body).onchange = function () { p.movePct = PushAlerts.prefsOf({ push: { movePct: this.value } }).movePct; pushSaveNow(); draw(); };
      $('#pu_days', body).onchange = function () { p.fdDays = PushAlerts.prefsOf({ push: { fdDays: this.value } }).fdDays; pushSaveNow(); draw(); };
      $('#pu_day', body).onchange = function () { p.fdOnDay = this.checked; pushSaveNow(); };
      $('#pu_test', body).onclick = pushTest;
    }
    draw();
  }, '', { size: 'form' });
}
