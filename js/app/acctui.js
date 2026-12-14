/* MarketPulse Pro · account sign-up, new device, forgot User ID / password, Settings › Account (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// ---- Google sign-in + email checks used by sign-up, new device, forgot ID / password ----
function googleIdentity(hint, prompt) {
  return GDrive.signIn({ hint: hint, prompt: prompt === undefined ? 'select_account' : prompt }).then(() => { return GDrive.userInfo(); }).then(u => {
    if (u.email_verified !== true && u.email_verified !== 'true') throw new Error(`Google says ${(u.email || 'this email')} is not verified. Verify it with Google first.`);
    return u;
  });
}
function readProfile() { return GDrive.findFile(GCFG.PROFILE_FILE).then(f => { return f ? GDrive.download(f.id).then(t => { const p = JSON.parse(t); p._id = f.id; return p; }) : null; }); }
function pwMeterHtml() { return '<div class="pw-meter"><i id="pwBar"></i></div><div class="hint" id="pwTip"></div>'; }
function bindPwMeter(body, ctx) {
  const a = $('#pw1', body);
  const bar = $('#pwBar', body);
  const tip = $('#pwTip', body);
  a.addEventListener('input', () => { const r = Account.passwordCheck(a.value, ctx); bar.style.width = (a.value ? (r.score + 1) * 20 : 0) + '%'; bar.className = `pw-s${r.score}`; tip.textContent = a.value ? r.label + (r.tips.length ? ` · ${r.tips.join(' · ')}` : '') : 'At least 10 characters; mix words, digits and symbols. This password unlocks your data on every device.'; });
  a.dispatchEvent(new Event('input'));
  return () => { const r = Account.passwordCheck(a.value, ctx); if (!r.ok) return `Choose a stronger password (${(r.tips.join(', ') || r.label)})`; if (a.value !== $('#pw2', body).value) return 'The two passwords do not match'; return ''; };
}
function pwFields(label) { return fld(label || 'Password', '<input id="pw1" type="password" autocomplete="new-password">') + pwMeterHtml() + fld('Same password again', '<input id="pw2" type="password" autocomplete="new-password">'); }
function busy(btn, on, txt) { if (!btn) return; btn.disabled = on; if (txt) btn.textContent = txt; }
// ---- sign-up ----
function openSignUp() {
  if (!googleReady()) return openAccount();
  const st = {};
  openSheet('Create account', body => {
    function step1(errMsg) {
      body.innerHTML = `<p class="hint">Your portfolio is encrypted on this device and saved only in your own Google Drive (hidden app folder). No MarketPulse Pro server.</p>${fld('Choose a User ID', inp('su_uid', st.userId || '', 'text', 'autocapitalize="off" autocomplete="username" spellcheck="false" maxlength="20" placeholder="4-20: a-z 0-9 . _"'))}${fld('Your Gmail', inp('su_mail', st.email || '', 'email', 'autocomplete="email" placeholder="name@gmail.com"'))}<div class="pin-err" id="su_err">${esc(errMsg || '')}</div><button class="btn block" id="su_g" type="button">Continue with Google</button><p class="hint">Google asks you to allow the app’s own Drive folder. Sign in with the same Gmail you typed.</p>`;
      $('#su_g', body).onclick = function () {
        const uid = $('#su_uid', body).value;
        const mail = $('#su_mail', body).value;
        const e = Account.userIdError(uid) || Account.emailError(mail);
        const b = this;
        if (e) { $('#su_err', body).textContent = e; return; }
        st.userId = Account.normUserId(uid);st.email = Account.normEmail(mail);
        busy(b, true, 'Waiting for Google…');
        googleIdentity(st.email).then(u => {
          if (!Account.sameGoogleEmail(u.email, st.email)) { GDrive.signOut(); throw new Error(`You signed in to Google as ${u.email}, not ${st.email}. Use the Gmail you typed.`); }
          st.email = Account.normEmail(u.email);
          return readProfile();
        }).then(p => {
          if (p) throw new Error(`This Google account already has a ${APP_NAME} account (User ID “${p.userId}”). Use “I already have an account”.`);
          step2();
        }).catch(er => { step1(er.message); });
      };
    }
    function step2(errMsg) {
      body.innerHTML = `<p class="hint">Signed in to Google as <b>${esc(st.email)}</b>. Now set your password: it encrypts your data and is never sent anywhere.</p>${pwFields('Password')}<div class="pin-err" id="su_err">${esc(errMsg || '')}</div><button class="btn block" id="su_n" type="button">Continue</button>`;
      const chk = bindPwMeter(body, { userId: st.userId, email: st.email });
      $('#su_n', body).onclick = function () {
        const e = chk();if (e) { $('#su_err', body).textContent = e; return; }
        const pw = $('#pw1', body).value;
        const b = this;
        busy(b, true, 'Encrypting…');
        st.rk = Account.genRecoveryKey();
        Account.createKeyring(pw, st.rk).then(r => { st.keyring = r.keyring; st.dek = r.dek; step3(); }, er => { busy(b, false, 'Continue'); $('#su_err', body).textContent = er.message; });
      };
    }
    function step3(errMsg) {
      body.innerHTML = `<div class="card soft rk-card"><b>🔑 Your Recovery Key</b><div class="rk-key" id="rkKey">${esc(st.rk)}</div><div class="hint">Shown only now. It is the only way back in if you forget your password. Keep it somewhere safe (not on this phone only).</div><div class="row wrap gap mt"><button class="btn sm ghost grow" id="rkCopy" type="button">📋 Copy</button><button class="btn sm ghost grow" id="rkDl" type="button">${bi('⬇ Download', '⬇ सहेजें')}</button><button class="btn sm ghost grow" id="rkMail" type="button">📧 Email to me</button></div><div class="hint" id="rkOut"></div></div><label class="row gap mt"><input type="checkbox" id="rkOk"> I have saved my Recovery Key</label><div class="pin-err" id="su_err">${esc(errMsg || '')}</div><button class="btn block" id="su_c" type="button" disabled>Create account</button>`;
      $('#rkOk', body).onchange = function () { $('#su_c', body).disabled = !this.checked; };
      $('#rkCopy', body).onclick = () => { copyText(st.rk, 'Recovery Key copied'); };
      $('#rkDl', body).onclick = () => { downloadBlob(new Blob([recoveryText(st)], { type: 'text/plain' }), `marketpulse-pro-recovery-key-${st.userId}.txt`); };
      $('#rkMail', body).onclick = () => { const o = $('#rkOut', body); o.textContent = 'Waiting for Google…'; mailSelf(st.email, `Your ${APP_NAME} Recovery Key`, recoveryText(st)).then(() => { o.textContent = `✅ Sent to ${st.email}`; }, e => { o.textContent = `⚠️ ${e.message}`; }); };
      $('#su_c', body).onclick = function () {
        const b = this; busy(b, true, 'Saving to your Drive…');
        ACC = { userId: st.userId, email: st.email, created: new Date().toISOString(), keyring: st.keyring, localStamp: Date.now(), syncedStamp: 0, withDocs: false };
        DEK = st.dek;
        (GDrive.hasToken() ? Promise.resolve() : GDrive.signIn({ hint: st.email })).then(() => { return uploadNow(); }).then(() => {
          acctSave(); st.dek = null; step4();
        }, e => { ACC = null; DEK = null; Account.clear(); busy(b, false, 'Create account'); $('#su_err', body).textContent = `Could not save to Drive: ${e.message}`; });
      };
    }
    function step4() {
      body.innerHTML = `<div class="card soft">✅ <b>Account created.</b> User ID <b>${esc(ACC.userId)}</b> · ${esc(ACC.email)}<div class="hint">Your encrypted portfolio is in your Google Drive. Changes are saved there by themselves while you are signed in. On another device: Account › I already have an account.</div></div><div id="bioBox"></div><button class="btn block mt" id="su_done" type="button">Done</button>`;
      bioOffer($('#bioBox', body));
      $('#su_done', body).onclick = () => { closeTop(); render(true); setSyncMsg(''); };
    }
    step1();
  }, '', { size: 'form' });
}
// 7.46: the Recovery Key is shown once at sign-up and never stored, so it cannot be shown again. This makes a
// NEW one for the same data key, behind the password, and pushes the re-wrapped keyring to the Drive copy.
function openNewRecoveryKey() {
  if (!ACC || !DEK) { toast('Sign in first'); return; }
  openSheet('New Recovery Key', body => {
    body.innerHTML = '<p class="hint">Your old Recovery Key cannot be shown again: it was shown once and only a locked copy is kept. '
      + 'You can make a new one here. It opens the same portfolio and the old one stops working.</p>'
      + fld('Your password', inp('rk_pw', '', 'password', 'autocomplete="current-password"'))
      + '<div class="pin-err" id="rk_err"></div><button class="btn block" id="rk_go" type="button">Make a new Recovery Key</button>';
    const go = $('#rk_go', body);
    go.onclick = function () {
      const pw = $('#rk_pw', body).value;
      if (!pw) { $('#rk_err', body).textContent = 'Enter your password'; return; }
      const b = this; busy(b, true, 'Checking\u2026');
      Account.unwrapWithPassword(ACC.keyring, pw).then(dek => {
        const rk = Account.genRecoveryKey();
        return Account.rewrapRecovery(ACC.keyring, dek, rk).then(kr => {
          ACC.keyring = kr; ACC.localStamp = Date.now(); acctSave();
          try { uploadNow().catch(() => { }); } catch (e) { }
          const st = { userId: ACC.userId, email: ACC.email, rk: rk };
          body.innerHTML = '<div class="card soft rk-card"><b>\ud83d\udd11 Your new Recovery Key</b><div class="rk-key">' + esc(rk) + '</div>'
            + '<div class="hint">Shown only now. The old key stops working. Keep it somewhere safe, not on this phone only.</div>'
            + '<div class="row wrap gap mt"><button class="btn sm ghost grow" id="rk_c2" type="button">\ud83d\udccb Copy</button>'
            + '<button class="btn sm ghost grow" id="rk_d2" type="button">\u2b07 Download</button>'
            + '<button class="btn sm ghost grow" id="rk_m2" type="button">\ud83d\udce7 Email to me</button></div><div class="hint" id="rk_o2"></div></div>'
            + '<button class="btn block mt" id="rk_done" type="button">Done</button>';
          $('#rk_c2', body).onclick = () => { copyText(rk, 'Recovery Key copied'); };
          $('#rk_d2', body).onclick = () => { downloadBlob(new Blob([recoveryText(st)], { type: 'text/plain' }), 'marketpulse-pro-recovery-key-' + st.userId + '.txt'); };
          $('#rk_m2', body).onclick = () => { const o = $('#rk_o2', body); o.textContent = 'Waiting for Google\u2026'; mailSelf(st.email, APP_NAME + ' Recovery Key', recoveryText(st)).then(() => { o.textContent = '\u2705 Sent to ' + st.email; }, e => { o.textContent = '\u26a0\ufe0f ' + e.message; }); };
          $('#rk_done', body).onclick = () => { closeTop(); toast('New Recovery Key made'); };
        });
      }).catch(e => { busy(b, false, 'Make a new Recovery Key'); $('#rk_err', body).textContent = e.message; });
    };
  }, '', { size: 'form' });
}
function recoveryText(st) { return APP_NAME + ' Recovery Key\n\nUser ID: ' + st.userId + '\nGmail: ' + st.email + '\nRecovery Key: ' + st.rk + '\n\nUse it in the app: sign-in screen › Forgot password? It unlocks your encrypted data so you can set a new password.\nKeep it private. Anyone with this key and access to your Google account can open your portfolio.\n'; }
function copyText(t, ok) { (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => { toast(ok || 'Copied'); }, () => { toast('Copy not allowed here: select and copy it by hand'); }); }
// gmail.send is asked for only here, on its own tap (incremental consent)
function mailSelf(to, subject, text) {
  return (GDrive.hasToken(GDrive.GMAIL_SEND) ? Promise.resolve() : GDrive.signIn({ scope: GDrive.GMAIL_SEND, hint: to })).then(() => { return GDrive.sendMail(to, subject, text); });
}
function bioOffer(box) {
  if (!box || !ACC || !DEK) return;
  Secure.bio.supported().then(ok => {
    if (!document.body.contains(box)) return;
    // 7.46: never show a button that cannot work; say in one line why it is not here
    if (!ok) { box.innerHTML = '<div class="hint">\ud83d\udc46 Fingerprint / Face ID is not available in this browser on this device, so signing in stays with your password.</div>'; return; }
    box.innerHTML = ACC.bio ? '<div class="hint">👆 Fingerprint / Face ID sign-in is on for this device.</div>' : '<div class="card soft"><b>👆 Fingerprint / Face ID</b><div class="hint">Sign in on this device without typing the password.</div><button class="btn sm mt" type="button" id="bioOn">Turn on</button></div>';
    const b = $('#bioOn', box); if (b) b.onclick = () => { Account.bioWrap(DEK).then(w => { ACC.bio = w; acctSave(); toast(`Fingerprint / Face ID sign-in on${(w.mode === 'prf' ? '' : ' (device key)')}`); bioOffer(box); }, e => { toast(e.message); }); };
  });
}
// ---- new device: Google + password ----
function openRestoreAccount() {
  if (!googleReady()) return openAccount();
  openSheet('Sign in on this device', body => {
    const st = {};
    function step1(errMsg) {
      body.innerHTML = `<p class="hint">Sign in with the Gmail of your ${esc(APP_NAME)} account, then enter your password. Your encrypted data comes from your Google Drive.</p><div class="pin-err" id="rs_err">${esc(errMsg || '')}</div><button class="btn block" id="rs_g" type="button">Sign in with Google</button>`;
      $('#rs_g', body).onclick = function () {
        const b = this; busy(b, true, 'Waiting for Google…');
        googleIdentity('').then(u => { st.email = Account.normEmail(u.email); return Promise.all([readProfile(), GDrive.findFile(GCFG.DRIVE_FILE)]); }).then(r => {
          if (!r[1]) throw new Error(`No ${APP_NAME} data in the Drive of ${st.email}. Create an account instead.`);
          st.profile = r[0] || {}; st.file = r[1];
          return GDrive.download(r[1].id);
        }).then(t => { st.env = JSON.parse(t); if (!Account.isSyncEnvelope(st.env)) throw new Error(`The Drive file is not a ${APP_NAME} sync file`); step2(); }).catch(e => { step1(e.message); });
      };
    }
    function step2(errMsg) {
      body.innerHTML = `<p class="hint">Found the account <b>${esc(st.profile.userId || st.env.userId || '')}</b> (${esc(st.email)}), saved ${esc(fmtLocal(new Date(st.file.modifiedTime)))}.</p>${fld('Password', '<input id="rs_pw" type="password" autocomplete="current-password">')}<div class="pin-err" id="rs_err">${esc(errMsg || '')}</div><button class="btn block" id="rs_go" type="button">Open my portfolio</button><p class="hint"><a href="#" id="rs_fp">Forgot password?</a></p>`;
      $('#rs_fp', body).onclick = e => { e.preventDefault(); closeTop(); forgotPassword(); };
      $('#rs_go', body).onclick = function () {
        const b = this; busy(b, true, 'Decrypting…');
        Account.unwrapWithPassword(st.env.keyring, $('#rs_pw', body).value).then(dek => {
          return Account.openState(st.env, dek).then(obj => {
            const go = () => {
              ACC = { userId: st.profile.userId || st.env.userId, email: st.email, created: st.profile.created || '', keyring: st.env.keyring, fileId: st.file.id, profileId: st.profile._id || '', withDocs: !!obj.docs };
              DEK = dek;
              return applyRemote(obj, st.env).then(() => { $('#acctLogin') && $('#acctLogin').remove(); document.body.classList.remove('app-locked'); body.innerHTML = `<div class="card soft">✅ Signed in as <b>${esc(ACC.userId)}</b>. This device now syncs with your Drive.</div><div id="bioBox"></div><button class="btn block mt" id="rs_done" type="button">Done</button>`; bioOffer($('#bioBox', body)); $('#rs_done', body).onclick = () => { closeTop(); }; setSyncMsg(''); });
            };
            const hasLocal = S.holdings.length > 0;
            if (!hasLocal) return go();
            busy(b, false, 'Open my portfolio');
            confirmBox(`Replace this device’s data (${S.holdings.length} holdings) with the Drive copy (${((obj.state && obj.state.holdings) || []).length} holdings)? A safety copy of this device’s data is kept.`, go);
          });
        }).catch(e => { busy(b, false, 'Open my portfolio'); $('#rs_err', body).textContent = e.message === 'Wrong password' ? 'Wrong password. Please try again, or use Forgot password? if needed.' : e.message; });
      };
    }
    step1();
  }, '', { size: 'form' });
}
// ---- forgot User ID: Google -> profile file -> show it, email it on request ----
function forgotUserId() {
  if (!googleReady()) { toast('Google sign-in not set up yet'); return; }
  openSheet('Forgot User ID', body => {
    function draw(errMsg) {
      body.innerHTML = `<p class="hint">Sign in with the Gmail you used for ${esc(APP_NAME)}. Your User ID is read from your Drive and shown here.</p><div class="pin-err" id="fi_err">${esc(errMsg || '')}</div><button class="btn block" id="fi_g" type="button">Sign in with Google</button>`;
      $('#fi_g', body).onclick = function () {
        const b = this; busy(b, true, 'Waiting for Google…');
        googleIdentity(ACC ? ACC.email : '').then(u => { return readProfile().then(p => { return { u: u, p: p }; }); }).then(r => {
          if (!r.p || !r.p.userId) return draw(`No ${APP_NAME} account for ${r.u.email}.`);
          const to = Account.normEmail(r.u.email);
          body.innerHTML = `<div class="card soft">Your User ID<div class="rk-key">${esc(r.p.userId)}</div><div class="hint">${esc(to)}</div></div><button class="btn block mt" id="fi_m" type="button">📧 Email it to ${esc(to)}</button><div class="hint" id="fi_o"></div>`;
          $('#fi_m', body).onclick = () => {
            const o = $('#fi_o', body); o.textContent = 'Waiting for Google…';
            mailSelf(to, `Your ${APP_NAME} User ID`, `Your ${APP_NAME} User ID is: ${r.p.userId}\n\nGmail: ${to}\nSign in with this User ID and your password. Forgot the password? Use “Forgot password?” with your Recovery Key.\n`).then(() => { o.textContent = `✅ Sent to ${to}`; }, e => { o.textContent = `⚠️ ${e.message}`; });
          };
        }).catch(e => { draw(e.message); });
      };
    }
    draw();
  }, '', { size: 'form' });
}
// ---- forgot password: Google -> Drive copy -> Recovery Key unwraps the data key -> new password ----
function forgotPassword() {
  if (!googleReady()) { toast('Google sign-in not set up yet'); return; }
  openSheet('Forgot password', body => {
    const st = {};
    function step1(errMsg) {
      body.innerHTML = `<p class="hint">You need your Recovery Key (shown once when the account was made). Sign in with the account’s Gmail first.</p><div class="pin-err" id="fp_err">${esc(errMsg || '')}</div><button class="btn block" id="fp_g" type="button">Sign in with Google</button>`;
      $('#fp_g', body).onclick = function () {
        const b = this; busy(b, true, 'Waiting for Google…');
        googleIdentity(ACC ? ACC.email : '').then(u => {
          st.email = Account.normEmail(u.email);
          if (ACC && !Account.sameGoogleEmail(st.email, ACC.email)) throw new Error(`This device’s account uses ${ACC.email}. Sign in with that Gmail.`);
          return Promise.all([readProfile(), GDrive.findFile(GCFG.DRIVE_FILE)]);
        }).then(r => { if (!r[1]) throw new Error(`No ${APP_NAME} data in this Google Drive`); st.profile = r[0] || {}; st.file = r[1]; return GDrive.download(r[1].id); })
          .then(t => { st.env = JSON.parse(t); step2(); }).catch(e => { step1(e.message); });
      };
    }
    function step2(errMsg) {
      body.innerHTML = `<p class="hint">Account <b>${esc(st.profile.userId || st.env.userId || '')}</b> · ${esc(st.email)}</p>${fld('Recovery Key', inp('fp_rk', '', 'text', 'autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"'))}${pwFields('New password')}<div class="pin-err" id="fp_err">${esc(errMsg || '')}</div><button class="btn block" id="fp_go" type="button">Set new password</button>`;
      const chk = bindPwMeter(body, { userId: st.profile.userId, email: st.email });
      $('#fp_go', body).onclick = function () {
        const e = chk();if (e) { $('#fp_err', body).textContent = e; return; }
        const b = this;
        const pw = $('#pw1', body).value;
        busy(b, true, 'Checking…');
        Account.unwrapWithRecovery(st.env.keyring, $('#fp_rk', body).value).then(dek => {
          return Account.rewrapPassword(st.env.keyring, dek, pw).then(kr => {
            // re-seal the Drive copy as it is (same data, same stamp) with the new key ring
            return Account.openState(st.env, dek).then(obj => { return Account.sealState(dek, kr, obj, { stamp: st.env.stamp, userId: st.env.userId, appVersion: APP_VERSION, savedAt: st.env.savedAt }); })
              .then(env2 => { return GDrive.upload(GCFG.DRIVE_FILE, JSON.stringify(env2), { stamp: String(st.env.stamp || Date.now()), userId: String(st.env.userId || ''), v: '1' }, st.file.id); })
              .then(() => {
                if (ACC && Account.sameGoogleEmail(ACC.email, st.email)) { ACC.keyring = kr; delete ACC.bio; acctSave(); DEK = dek; const lg = $('#acctLogin'); if (lg) { lg.remove(); document.body.classList.remove('app-locked'); } setSyncMsg(''); syncNow({ open: true }); }
                body.innerHTML = `<div class="card soft">✅ <b>New password set.</b> Use it on every device${(ACC ? '' : ' (Account › I already have an account)')}. Your Recovery Key stays the same.</div><button class="btn block mt" id="fp_done" type="button">Done</button>`;
                $('#fp_done', body).onclick = () => { closeTop(); };
              });
          });
        }).catch(er => { busy(b, false, 'Set new password'); $('#fp_err', body).textContent = er.message; });
      };
    }
    step1();
  }, '', { size: 'form' });
}
// ---- Settings › Account & Google Drive sync ----
function openAccount() {
  openSheet('Account & Google Drive sync', (body, entry) => {
    function draw() {
      let x = '';
      if (!googleReady()) x += notSetUpHtml();
      if (!ACC) {
        x += '<p class="hint">Today your data is only on this device. With an account it is also kept, encrypted on this device, in your own Google Drive (a hidden app folder only this app can see), so you can sign in on another phone or computer.</p>';
        if (googleReady()) x += '<button class="btn block" id="ac_new" type="button">Create account</button><button class="btn ghost block mt" id="ac_have" type="button">I already have an account (new device)</button><p class="hint mt"><a href="#" id="ac_fid">Forgot User ID?</a> · <a href="#" id="ac_fpw">Forgot password?</a></p>';
      } else {
        x += `<div class="card soft"><b>${esc(ACC.userId)}</b> · ${esc(ACC.email)}<div class="hint">${(DEK ? `☁ ${esc(syncMsg || (`Last synced ${fmtAgo(ACC.lastSync)}`))}${(ACC.localStamp > (ACC.syncedStamp || 0) ? ' · changes waiting' : '')}` : 'Signed out')}${(GDrive.hasToken() ? ' · Google connected' : ' · Google not connected (tap Sync now)')}</div></div>`;
        if (DEK) {
          x += '<div class="row wrap gap mt"><button class="btn grow" id="ac_sync" type="button">🔄 Sync now</button><button class="btn ghost grow" id="ac_rest" type="button">☁ Restore from Drive</button></div>';
          x += `<div class="row between toggle-row mt"><div><b>Include documents</b><div class="hint">FD receipts and ID proofs (bigger uploads)</div></div><label class="switch"><input type="checkbox" id="ac_docs"${(ACC.withDocs ? ' checked' : '')}><span></span></label></div>`;
          x += '<div id="bioBox"></div>';
          if (ACC.bio) x += '<button class="btn ghost sm mt" id="ac_bioOff" type="button">Turn off fingerprint / Face ID sign-in</button>';
          x += '<button class="btn ghost block mt" id="ac_out" type="button">🚪 Sign out</button>';
        } else x += '<button class="btn block mt" id="ac_in" type="button">Sign in</button>';
        x += '<p class="hint mt"><a href="#" id="ac_rk">\ud83d\udd11 Make a new Recovery Key</a> · <a href="#" id="ac_fpw">Forgot password? (Recovery Key)</a> · <a href="#" id="ac_rm">Remove account from this device</a></p>';
      }
      x += `<p class="hint">🔒 AES-256-GCM on this device with a random data key; the key is locked by your password and by your Recovery Key (PBKDF2-SHA256, ${Secure.crypto.ITER.toLocaleString('en-IN')} rounds). Google stores only the encrypted file and a small profile (User ID, Gmail, dates). Neither Google nor the app maker can read your portfolio.</p>`;
      body.innerHTML = x;
      const on = (id, f) => { const e = $(`#${id}`, body); if (e) e.onclick = function (ev) { ev.preventDefault(); f.call(this); }; };
      on('ac_new', () => { closeTop(); openSignUp(); });
      on('ac_have', () => { closeTop(); openRestoreAccount(); });
      on('ac_fid', () => { forgotUserId(); });
      on('ac_rk', () => { closeTop(); openNewRecoveryKey(); });
      on('ac_fpw', () => { forgotPassword(); });
      on('ac_sync', () => { syncNow({}).then(draw); });
      on('ac_rest', () => { confirmBox('Replace this device’s data with the copy in your Drive? (a safety copy of this device’s data is kept)', () => { syncNow({ restore: true }).then(draw); }); });
      on('ac_out', signOutAcct);
      on('ac_in', () => { closeTop(); showLogin(); });
      on('ac_bioOff', () => { delete ACC.bio; acctSave(); Account.bioForget(); toast('Fingerprint / Face ID sign-in off'); draw(); });
      on('ac_rm', () => { confirmBox('Remove the account from this device? Your data stays here and in your Drive; this device stops syncing until you sign in again.', () => { Account.clear(); Account.bioForget(); ACC = null; DEK = null; GDrive.signOut(); setSyncMsg(''); draw(); toast('Account removed from this device'); }); });
      const dc = $('#ac_docs', body); if (dc) dc.onchange = function () { ACC.withDocs = this.checked; ACC.localStamp = Date.now(); acctSave(); toast(this.checked ? 'Documents will be included from the next sync' : 'Documents left out of sync'); };
      bioOffer($('#bioBox', body));
    }
    acctRefresh = () => { if (!document.body.contains(body)) { acctRefresh = null; return; } if (!body.querySelector('input:focus')) draw(); };
    draw();
  }, '', { size: 'form' });
}
