/* MarketPulse Pro · account + encrypted Google Drive sync, sign-in screen
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// ---------------- boot ----------------
// ---------------- 2.9.0: account + encrypted Google Drive sync (no server) ----------------
// Account record (this device): Account.load() / 'fp_account_v1' = { userId, email, created, keyring, fileId,
// profileId, localStamp (last change here), syncedStamp (stamp both sides had at the last sync), lastSync,
// withDocs, bio }. The data key (DEK) is only in memory while signed in.
var ACC = null, DEK = null, syncT = null, syncBusy = false, syncMsg = '', acctRefresh = null;
var GCFG = window.MARKETPULSE_CONFIG || {};
function acctOn() { return !!(window.Account && window.GDrive && window.Secure); }
function acctSave() { if (ACC) Account.save(ACC); }
function googleReady() { return acctOn() && GDrive.configured(); }
function notSetUpHtml() { return '<div class="card soft warn-t">⚠️ <b>Google sign-in not set up yet.</b> The app keeps working on this device only (local mode). Add the OAuth client ID in <code>js/config.js</code> (see README).</div>'; }
function fmtAgo(t) { if (!t) return 'never'; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : (m < 60 ? m + ' min ago' : (m < 1440 ? Math.round(m / 60) + ' h ago' : fmtLocal(new Date(t)))); }
function acctStatus() { if (!ACC) return 'Off · data only on this device'; return ACC.userId + ' · ' + (DEK ? (syncMsg || (`synced ${fmtAgo(ACC.lastSync)}`)) : 'signed out'); }
function setSyncMsg(m) { renderSideUser(); syncMsg = m || ''; const d = $('#drawerVer'); if (d) d.textContent = APP_NAME + ' ' + APP_VERSION + (WEB ? ' · web' : '') + (ACC ? ` · ☁ ${(DEK ? (syncMsg || `synced ${fmtAgo(ACC.lastSync)}`) : 'signed out')}` : ''); if (acctRefresh) acctRefresh(); }
// every save() marks the state changed; a quiet upload follows 8 s later while signed in to Google
function acctChanged() { if (!ACC) return; ACC.localStamp = Date.now(); acctSave(); if (DEK) { clearTimeout(syncT); syncT = setTimeout(() => { syncNow({ auto: true }); }, 8000); } }
function syncPayload() {
  const obj = { app: 'DugarPortfolio', version: C.STATE_VERSION, appVersion: APP_VERSION, savedAt: new Date().toISOString(), state: S };
  const rec = Secure.vault.exportRecord(); if (rec) obj.secure = rec; // the API-key vault stays encrypted with its own passphrase
  return (ACC.withDocs && window.Vault ? Vault.exportDocs().then(d => { obj.docs = d; }) : Promise.resolve()).then(() => { return obj; });
}
function profileJson() { return JSON.stringify({ app: 'DugarPortfolio', userId: ACC.userId, email: ACC.email, created: ACC.created, appVersion: APP_VERSION, updated: new Date().toISOString() }); }
// 7.05: Firestore first, Drive as backup. Both hold the same sealed envelope; the newer stamp wins.
function fsOn() { return !!(window.FStore && FStore.configured()); }
function cloudFind() {
  const dr = GDrive.findFile(GCFG.DRIVE_FILE).then(f => { if (f) f.src = 'drive'; return f; });
  if (!fsOn()) return dr;
  const fs = FStore.findFile(GCFG.DRIVE_FILE).catch(e => { console.warn('Firestore', e); return null; });
  return Promise.all([fs, dr.catch(e => { return fs.then(x => { if (x) return null; throw e; }); })]).then(r => {
    const a = r[0], b = r[1]; if (b) ACC.fileId = b.id;
    if (!a) return b; if (!b) return a;
    return (+((a.appProperties || {}).stamp || 0)) >= (+((b.appProperties || {}).stamp || 0)) ? a : b;
  });
}
// 7.10: the phone-alerts list (js/pushalerts.js) in users/{uid}/alerts/config, unencrypted on purpose so the scheduled
// checker can read it: Yahoo symbols of held stocks, FD maturity dates + bank name, thresholds, flags, device tokens.
// Written after each sync while signed in, only when it changed and only once alerts were turned on. fp_push_v1 (this
// device only, never synced) = { token (FCM), key (what was last written), written }.
function pushDev() { try { return JSON.parse(localStorage.getItem('fp_push_v1')) || {}; } catch (e) { return {}; } }
function pushDevSave(d) { try { localStorage.setItem('fp_push_v1', JSON.stringify(d)); } catch (e) { } }
function pushSyncConfig(force) {
  if (!window.PushAlerts || !S || !fsOn()) return Promise.resolve(false);
  const prefs = PushAlerts.prefsOf(S.settings), dev = pushDev();
  if (!prefs.on && !dev.written) return Promise.resolve(false); // never turned on: nothing goes to the cloud
  const cfg = PushAlerts.buildConfig(S, prefs, C), key = PushAlerts.configKey(cfg, prefs.on ? dev.token : '');
  if (!force && key === dev.key) return Promise.resolve(false);
  const path = 'users/{uid}/alerts/config';
  return FStore.getDoc(path).then(f => {
    cfg.tokens = PushAlerts.mergeTokens(f ? PushAlerts.fromFields(f).tokens : [], dev.token, prefs.on);
    cfg.updated = new Date().toISOString();
    return FStore.patchDoc(path, PushAlerts.toFields(cfg));
  }).then(() => { dev.key = key; dev.written = 1; pushDevSave(dev); return true; });
}
function cloudDownload(file) { return file.src === 'fs' ? FStore.download(file) : GDrive.download(file.id); }
function uploadNow(stamp) {
  stamp = stamp || ACC.localStamp || Date.now();
  return syncPayload().then(obj => { return Account.sealState(DEK, ACC.keyring, obj, { stamp: stamp, userId: ACC.userId, appVersion: APP_VERSION, savedAt: obj.savedAt }); })
    .then(env => {
      const txt = JSON.stringify(env), props = { stamp: String(stamp), userId: ACC.userId, v: '1' };
      const fsP = fsOn() ? FStore.upload(GCFG.DRIVE_FILE, txt, props).catch(e => { console.warn('Firestore', e); return null; }) : Promise.resolve(null);
      const drP = GDrive.upload(GCFG.DRIVE_FILE, txt, props, ACC.fileId).catch(e => { if (ACC.fileId && e.status === 404) { ACC.fileId = ''; return GDrive.upload(GCFG.DRIVE_FILE, txt, props, ''); } throw e; });
      return Promise.all([fsP, drP.catch(e => e)]).then(r => { if (r[1] instanceof Error) { if (r[0]) return { id: ACC.fileId }; throw r[1]; } return r[1]; });
    })
    .then(f => {
      ACC.fileId = f.id || ACC.fileId; ACC.syncedStamp = stamp; ACC.lastSync = Date.now(); acctSave();
      pushSyncConfig().catch(e => { console.warn('Alerts', e); }); // 7.10: never holds up or fails the sync
      if (ACC.profileId) return;
      return GDrive.findFile(GCFG.PROFILE_FILE).then(p => { return GDrive.upload(GCFG.PROFILE_FILE, profileJson(), null, p && p.id); }).then(p => { ACC.profileId = p.id; acctSave(); });
    });
}
// replace this device's data with a decrypted Drive copy (safety copy kept in fp_state_v1_pre_sync)
function applyRemote(obj, env) {
  try { localStorage.setItem(STATE_KEY + '_pre_sync', JSON.stringify(S)); } catch (e) { }
  const st = obj && obj.state; if (!st || !st.members) throw new Error('The Drive copy has no portfolio data');
  S = C.migrate(JSON.parse(JSON.stringify(st))); try { const an = JSON.parse(localStorage.getItem('fp_app_name') || 'null'); if (an && +an.t > (+(S.settings || {}).appNameT || 0)) { S.settings.appNameT = an.t; if (an.appName) S.settings.appName = an.appName; else delete S.settings.appName; if (an.appSub) S.settings.appSub = an.appSub; else delete S.settings.appSub; } } catch (e) { } // 4.13: a newer App name on this device survives a Drive download if (window.FdGroup) FdGroup.migrateFds(S); C.setCustomBrokers(S.customBrokers || []); C.setExtraHolidays(S.settings && S.settings.extraHolidays); S.names = S.names || {}; C.setNameMap(S.names); S.isinSym = S.isinSym || {}; C.setIsinMap(S.isinSym);
  mfReclassify(null, true); setTimeout(() => { ensureMfCodes(); }, 1500);
  memberFilter = ''; personFilter = ''; clsFilter = '';
  try { localStorage.setItem(STATE_KEY, JSON.stringify(S)); } catch (e) { toast('Could not save: device storage is full'); }
  if (obj.secure && !Secure.vault.exists()) try { Secure.vault.importRecord(obj.secure); } catch (e) { }
  ACC.keyring = env.keyring; ACC.localStamp = ACC.syncedStamp = +env.stamp || Date.now(); ACC.lastSync = Date.now(); acctSave();
  applyTheme(); applyLayout(); render(); renderDrawerScope();
  return (Array.isArray(obj.docs) && window.Vault ? Vault.importDocs(obj.docs, true).catch(() => { }) : Promise.resolve());
}
function downloadRemote(file) {
  return cloudDownload(file).then(t => { const env = JSON.parse(t); return Account.openState(env, DEK).then(obj => { return { obj: obj, env: env }; }); });
}
// o: { auto, open, restore } — manual calls come from a tap, so Google's window may open
function syncNow(o) {
  o = o || {};
  if (!ACC || !DEK) return Promise.resolve();
  if (!googleReady()) { setSyncMsg('Google sign-in not set up'); return Promise.resolve(); }
  if (syncBusy) return Promise.resolve();
  const getTok = GDrive.hasToken() ? Promise.resolve() : (o.auto ? Promise.reject(Object.assign(new Error('wait'), { code: 'auth' })) : (GDrive.ensureToken ? GDrive.ensureToken({ hint: ACC.email }) : GDrive.signIn({ hint: ACC.email })));
  syncBusy = true; setSyncMsg('syncing…');
  return getTok.then(() => { const tk = GDrive.token(); return tk && tk.email ? tk : GDrive.userInfo(); }).then(u => {
    if (!Account.sameGoogleEmail(u.email, ACC.email)) { GDrive.signOut(); throw new Error(`Google account ${u.email} is not ${ACC.email} (this account’s Gmail)`); }
    return cloudFind();
  }).then(file => {
    if (file && file.src === 'drive') ACC.fileId = file.id;
    const remote = file ? +((file.appProperties || {}).stamp || 0) || 1 : 0;
    const act = o.restore ? 'download' : Account.decide(ACC.localStamp, ACC.syncedStamp, remote);
    if (act === 'upload') return uploadNow().then(() => { return 'Saved to Drive'; });
    if (act === 'download') {
      if (!file) return 'No Drive copy yet';
      return downloadRemote(file).then(r => { return applyRemote(r.obj, r.env); }).then(() => { return `Updated from Drive (${fmtLocal(new Date(file.modifiedTime))})`; });
    }
    if (act === 'conflict') {
      return new Promise(function (res) {
        syncBusy = false;
        picker('Changed on this device and on another one. Which copy to keep?', [
          { label: '📱 Keep this device’s copy', sub: `changed ${fmtAgo(ACC.localStamp)} · replaces the Drive copy`, value: 'device' },
          { label: '☁ Use the Drive copy', sub: `saved ${fmtLocal(new Date(file.modifiedTime))} · replaces this device’s data`, value: 'drive' },
          { label: 'Decide later', value: '' }
        ], v => {
          syncBusy = true;
          const p = v === 'device' ? uploadNow(Math.max(Date.now(), remote + 1)).then(() => { return 'Saved to Drive'; }) : (v === 'drive' ? downloadRemote(file).then(r => { return applyRemote(r.obj, r.env); }).then(() => { return 'Updated from Drive'; }) : Promise.resolve('Sync waiting: both copies changed'));
          res(p);
        });
      });
    }
    ACC.lastSync = Date.now(); acctSave(); return '';
  }).then(msg => {
    syncBusy = false; setSyncMsg(''); if (msg && !o.auto) toast(msg); else if (msg && /Updated/.test(msg)) toast(msg);
  }, e => {
    syncBusy = false;
    if (e.code === 'auth') { setSyncMsg('waiting for Google sign-in · tap Sync now'); if (!o.auto) toast(e.message === 'wait' ? 'Sign in with Google to sync' : e.message); return; }
    setSyncMsg('sync failed'); if (!o.auto || o.open) toast(`Drive sync: ${e.message}`);
  });
}
// ---- sign-in screen (shown when the app opens and this device has an account) ----
// 7.42: one lock, and it stays unlocked. The password he sets once opens the app and it also opens the
// Upstox token store; after that a reload, a new build or a normal browser restart comes straight back in.
// The unlock record is dropped on Sign out, and after 12 hours with the app not opened.
var UNLOCK_KEY = 'fp_unlock_v1', UNLOCK_IDLE_H = 12;
function acctB64(u8) { let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); }
function acctUnb64(s) { const b = atob(s); const u8 = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u8[i] = b.charCodeAt(i); return u8; }
function unlockSave(dek) { try { if (dek && dek.length) localStorage.setItem(UNLOCK_KEY, JSON.stringify({ k: acctB64(dek), t: Date.now() })); } catch (e) { } }
function unlockLoad() {
  try {
    const o = JSON.parse(localStorage.getItem(UNLOCK_KEY) || 'null');
    if (!o || !o.k) return null;
    if (Date.now() - (+o.t || 0) > UNLOCK_IDLE_H * 3600000) { unlockClear(); return null; }
    localStorage.setItem(UNLOCK_KEY, JSON.stringify({ k: o.k, t: Date.now() }));
    return acctUnb64(o.k);
  } catch (e) { return null; }
}
function unlockClear() { try { localStorage.removeItem(UNLOCK_KEY); } catch (e) { } }
// 7.43: is there a portfolio of its own on this device? The gate may only be lifted when there is.
function localPortfolioCount() {
  let n = 0;
  try { n = (S && S.holdings ? S.holdings.length : 0); } catch (e) { n = 0; }
  return n;
}
function showLogin(msg) {
  if (!ACC || $('#acctLogin')) return;
  DEK = null; document.body.classList.add('app-locked');
  const bg = document.createElement('div'); bg.className = 'modal-bg lock-screen'; bg.id = 'acctLogin';
  const bio = !!(ACC.bio && Secure.bio.enrolled());
  bg.innerHTML = `<div class="modal text-modal acct-login" role="dialog" aria-modal="true"><img src="icons/icon-192.png" alt="" width="64" height="64"><h3>${esc(APP_NAME)}</h3><div class="hint">App lock · the User ID and password you set for this app on this device. This is not a Google, broker or MarketPulse login.</div><form id="alForm" autocomplete="on"><input id="alUser" name="username" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="User ID" aria-label="User ID"><input id="alPass" name="password" type="password" autocomplete="current-password" placeholder="Password" aria-label="Password"><div class="pin-err" id="alErr">${esc(msg || '')}</div><button class="btn block" id="alGo" type="submit">Sign in</button></form>${(bio ? '<button class="btn ghost block mt bio-btn" id="alBio" type="button">👆 Fingerprint / Face ID</button>' : '')}<div class="row wrap gap mt acct-links"><a href="#" id="alFid" style="padding:10px 12px;display:inline-block">Forgot User ID?</a><a href="#" id="alFpw" style="padding:10px 12px;display:inline-block">Forgot password?</a></div><div class="acct-local mt"><button class="btn ghost block" id="alLocal" type="button">Use this device only</button><div class="hint" id="alLocalHint">Opens the portfolio saved in this browser. With this gate off, this device no longer saves to Google Drive; the portfolio stays here and a backup can be taken from Settings › Backup &amp; restore.</div></div></div>`;
  document.body.appendChild(bg);
  const err = $('#alErr', bg);
  const thr = lockThrottle('acct');
  let stopWait = null;
  if (thr.remainingMs() > 0) stopWait = lockStartWait(thr, $('#alGo', bg), err, msg || 'Too many attempts', () => document.body.contains(bg));
  function done(dek, pass) {
    if (stopWait) stopWait(); thr.reset(); DEK = dek; unlockSave(dek);
    // 7.42: the same password opens the Upstox price token, so it is never asked for a second time.
    if (pass && window.Upstox && Upstox.hasLock && Upstox.hasLock()) { try { Upstox.unlock(pass).catch(() => { }); } catch (e) { } }
    bg.remove(); document.body.classList.remove('app-locked'); toast(`Signed in as ${ACC.userId}`); afterLogin();
  }
  $('#alForm', bg).onsubmit = e => {
    e.preventDefault();
    if (thr.remainingMs() > 0) return;
    const u = Account.normUserId($('#alUser', bg).value);
    const p = $('#alPass', bg).value;
    if (!u || !p) { err.textContent = 'Enter your User ID and password'; return; }
    $('#alGo', bg).disabled = true;err.textContent = '…';
    (u === ACC.userId ? Account.unwrapWithPassword(ACC.keyring, p) : Promise.reject(new Error('x'))).then(dek => { done(dek, p); }, () => {
      thr.fail();
      if (stopWait) stopWait();
      stopWait = lockStartWait(thr, $('#alGo', bg), err, 'Wrong User ID or password. Please try again.', () => document.body.contains(bg));
      $('#alPass', bg).select();
    });
  };
  if (bio) {
    const runBio = () => { err.textContent = ''; Account.bioUnwrap(ACC.bio).then(done, e => { if ($('#acctLogin')) err.textContent = e.message; }); };
    $('#alBio', bg).onclick = runBio; setTimeout(runBio, 300);
  } else setTimeout(() => { $('#alUser', bg).focus(); }, 60);
  // 7.43: the way past this screen when there is no account password and no Recovery Key. It is deliberately
  // careful: it only lifts the gate when this device already holds a portfolio of its own, and it says the
  // trade-off (no Drive copy from here on) before it does anything. Nothing in the portfolio is touched.
  const locBtn = $('#alLocal', bg);
  if (locBtn) locBtn.onclick = () => {
    const n = localPortfolioCount();
    if (!n) { err.textContent = 'The portfolio on this device is empty, so this button would lose your only copy. The cloud copy needs the account password or the Recovery Key. Nothing was removed.'; return; }
    Account.clear(); ACC = null; DEK = null; unlockClear();
    try { bg.remove(); } catch (e) { }
    document.body.classList.remove('app-locked');
    toast('Using this device only · ' + n + ' holding' + (n === 1 ? '' : 's') + ' here');
    try { renderSideUser(); render(true); } catch (e) { }
  };
  // 7.44: both links answer on the first tap. Their screens used to open behind this full-screen lock, so on a
  // phone a tap looked like nothing happened. When Google is not set up they now say so right here, and when
  // it is, the lock steps aside while the sheet is open and comes back when it closes.
  const openForgot = (fn, what) => e => {
    e.preventDefault();
    err.textContent = '';
    if (typeof googleReady === 'function' && !googleReady()) {
      err.textContent = what + ' needs Google sign-in, which is not set up on this device. Use "Use this device only" to open the portfolio saved here.';
      return;
    }
    // 7.45: the sheet layer refuses to draw while the app is locked, which is why a tap looked dead.
    // The lock steps aside for the sheet and comes straight back when it closes.
    bg.style.display = 'none';
    document.body.classList.remove('app-locked');
    const back = () => { if (!document.body.contains(bg) || DEK) return; bg.style.display = ''; document.body.classList.add('app-locked'); };
    // 7.48: the Forgot screens are sheets (#sheets .sheet-wrap), not .modal-bg, and their code loads lazily.
    // The old check looked only for .modal-bg, so 400 ms after the tap it brought the lock straight back over
    // the sheet. Now the lock waits for the sheet to appear, stays aside while it is open, and returns when it closes.
    const open = () => !!document.querySelector('#sheets .sheet-wrap, .modal-bg:not(#acctLogin)');
    let seen = false, iv = null;
    const fail = x => { if (iv) clearInterval(iv); back(); err.textContent = (x && x.message) || (what + ' could not open. Check your connection and try again.'); };
    let r; try { r = fn(); } catch (x) { fail(x); return; }
    if (r && typeof r.then === 'function') r.then(null, fail);
    iv = setInterval(() => {
      if (open()) { seen = true; return; }
      if (seen) { clearInterval(iv); if (bg.style.display === 'none') back(); }
    }, 400);
    setTimeout(() => { if (!seen && bg.style.display === 'none') { clearInterval(iv); back(); err.textContent = what + ' did not open. Check your connection and try again.'; } }, 15000);
  };
  $('#alFid', bg).onclick = openForgot(() => forgotUserId(), 'Forgot User ID');
  $('#alFpw', bg).onclick = openForgot(() => forgotPassword(), 'Forgot password');
}
// right after sign-in (still inside the tap): get a Google token and check Drive for a newer copy
function afterLogin() { renderSideUser();
  setSyncMsg('');
  if (!googleReady()) return;
  if (GDrive.hasToken()) { syncNow({ open: true }); return; }
  (GDrive.ensureToken ? GDrive.ensureToken({ hint: ACC.email }) : GDrive.signIn({ hint: ACC.email })).then(() => { syncNow({ open: true }); }, e => { setSyncMsg('not synced · tap Sync now'); toast(`Drive sync paused: ${e.message}`); });
}
function signOutAcct() {
  clearTimeout(syncT);
  const go = () => { DEK = null; unlockClear(); if (window.GDrive) GDrive.signOut(); while (sheetStack.length) closeTop(); setSyncMsg(''); showLogin('Signed out'); };
  if (ACC && DEK && ACC.localStamp > (ACC.syncedStamp || 0) && GDrive.hasToken()) syncNow({}).then(go); else go();
}
function acctBoot() {
  if (!acctOn()) return;
  ACC = Account.load();
  if (ACC && googleReady()) { try { const l = document.createElement('link'); l.rel = 'preconnect'; l.href = 'https://accounts.google.com'; document.head.appendChild(l); } catch (e) { } }
  if (ACC) {
    const kept = unlockLoad();
    if (kept) { DEK = kept; document.body.classList.remove('app-locked'); try { renderSideUser(); } catch (e) { } }
    else showLogin();
  }
  document.addEventListener('visibilitychange', () => {
    if (!ACC || !DEK) return;
    if (document.hidden) { if (ACC.localStamp > (ACC.syncedStamp || 0) && GDrive.hasToken()) { clearTimeout(syncT); syncNow({ auto: true }); } acctHiddenAt = Date.now(); }
    else if (acctHiddenAt && Date.now() - acctHiddenAt > UNLOCK_IDLE_H * 3600000) { unlockClear(); showLogin('Locked after 12 hours away'); }
  });
}
var acctHiddenAt = 0;
