/* MarketPulse Pro · 7.35: Family cloud (Firebase). One shared copy of the portfolio in Firestore at
 * shared/{family}/sync/fp_family (+ parts). Only the Gmail addresses the owner lists in the Firebase console
 * (Firestore › access/{family} › field emails, an array) can read or write it - Firestore rules check the signed-in
 * Google email (docs/SETUP.md). Any listed person's change reaches everyone: a change here uploads after 6 s, and
 * every open copy checks for a newer copy every 45 s, when the app comes back to the front, and on Sync now.
 * Device state: localStorage fp_family_v1 { on, fam, localStamp, syncedStamp, lastSync, by, err }. */
var FAM_KEY = 'fp_family_v1', FAM_DOC = 'fp_family', famBusy = false, famT = 0, famPoll = 0;
function famCfg() { try { return JSON.parse(localStorage.getItem(FAM_KEY)) || {}; } catch (e) { return {}; } }
function famSave(c) { try { localStorage.setItem(FAM_KEY, JSON.stringify(c)); } catch (e) { } }
function famReady() { return !!(window.FStore && window.GDrive && GDrive.configured() && (window.MARKETPULSE_CONFIG || {}).FIREBASE); }
function famOn() { const c = famCfg(); return !!(c.on && c.fam && famReady()); }
function famPre(c) { return 'shared/' + encodeURIComponent((c || famCfg()).fam) + '/sync/'; }
function famStatus() {
  const c = famCfg(); if (!c.on) return 'Off · turn on to share one copy with family Gmail IDs';
  if (c.err) return 'Family “' + c.fam + '” · ' + c.err;
  return 'Family “' + c.fam + '” · ' + (famBusy ? 'syncing…' : 'synced ' + fmtAgo(c.lastSync)) + (c.localStamp > (c.syncedStamp || 0) ? ' · changes waiting' : '');
}
function famErr(e) {
  const m = String((e && e.message) || e || '');
  if (e && e.code === 'auth') return 'tap Sync now to sign in with Google';
  if (/^(Rules are|No document|access ›|\S+@\S+ is not in)/.test(m)) return m;
  if (/ 403 |PERMISSION_DENIED/.test(m)) return 'Firestore refused ' + (/commit/.test(m) ? 'saving' : 'reading') + ' for ' + (FStore.email() || '?') + ': ' + m.slice(0, 90) + ' · Gmail ' + (FStore.email() || '?') + ' is not allowed yet: check Rules are published and access › ' + famCfg().fam + ' › emails (array) has it in small letters';
  if (/Firebase sign-in/.test(m)) return m.slice(0, 120);
  return 'sync failed: ' + m.slice(0, 80);
}
// called from save(): a change on this device
function famChanged() {
  if (!famOn() || famApplying) return;
  const c = famCfg(); c.localStamp = Date.now(); famSave(c);
  clearTimeout(famT); famT = setTimeout(() => { famSync({ auto: true }); }, 6000);
}
var famApplying = false;
function famApply(text, file) {
  const obj = JSON.parse(text), st = obj && obj.state;
  if (!st || !st.members) throw new Error('The family copy has no portfolio data');
  try { localStorage.setItem(STATE_KEY + '_pre_family', JSON.stringify(S)); } catch (e) { }
  S = C.migrate(JSON.parse(JSON.stringify(st)));
  famApplying = true;
  try { localStorage.setItem(STATE_KEY, JSON.stringify(S)); } catch (e) { toast('Could not save: device storage is full'); }
  try { if (typeof acctChanged === 'function') acctChanged(); } catch (e) { } // own Drive backup follows
  famApplying = false;
  const c = famCfg(); c.localStamp = c.syncedStamp = +((file.appProperties || {}).stamp) || Date.now(); c.lastSync = Date.now(); c.by = file.by || ''; c.err = ''; famSave(c);
  try { mfReclassify(null, true); } catch (e) { }
  memberFilter = ''; personFilter = ''; clsFilter = '';
  applyTheme(); applyLayout(); render(true); renderDrawerScope();
}
function famUpload(stamp) {
  const c = famCfg(), me = FStore.email();
  const txt = JSON.stringify({ app: 'DugarPortfolio', family: c.fam, version: C.STATE_VERSION, appVersion: APP_VERSION, savedAt: new Date().toISOString(), by: me, state: S });
  return FStore.upload(FAM_DOC, txt, { stamp: String(stamp), userId: me, by: me }, famPre(c)).then(() => {
    const k = famCfg(); k.syncedStamp = stamp; if ((k.localStamp || 0) < stamp) k.localStamp = stamp; k.lastSync = Date.now(); k.by = me; k.err = ''; famSave(k);
  });
}
// o: { auto, force: 'up' | 'down' } - a manual call comes from a tap, so Google's window may open
function famSync(o) {
  o = o || {};
  if (!famOn() || famBusy) return Promise.resolve();
  if (o.auto && (document.hidden || typeof renderMayRun === 'function' && !renderMayRun())) { clearTimeout(famT); famT = setTimeout(() => { famSync(o); }, 4000); return Promise.resolve(); }
  const tok = GDrive.hasToken() ? Promise.resolve() : (o.auto ? Promise.reject(Object.assign(new Error('wait'), { code: 'auth' })) : (GDrive.ensureToken ? GDrive.ensureToken({}) : GDrive.signIn({})));
  famBusy = true;
  return tok.then(() => { const t = GDrive.token(); return t && t.email ? t : GDrive.userInfo(); })
    .then(() => FStore.getDoc('access/' + encodeURIComponent(famCfg().fam)).then(f => {
      // 7.38: name the exact problem: rules not published, list missing, or this Gmail not in it
      const me = String(FStore.email() || '').toLowerCase();
      if (!f) throw new Error('No document access › ' + famCfg().fam + ' in Firestore (Family ID and document ID must match)');
      const list = ((f.emails && f.emails.arrayValue && f.emails.arrayValue.values) || []).map(v => String(v.stringValue || '').trim());
      if (!f.emails || !f.emails.arrayValue) throw new Error('access › ' + famCfg().fam + ' has no field named emails of type array');
      if (me && list.indexOf(me) < 0) throw new Error(me + ' is not in access › ' + famCfg().fam + ' › emails (it has: ' + (list.join(', ') || 'nothing') + ')');
    }, e => { if (e && e.status === 403) throw new Error('Rules are not published yet (Firestore › Rules › paste › Publish)'); throw e; }))
    .then(() => FStore.findFile(FAM_DOC, famPre()))
    .then(file => {
      const c = famCfg(), remote = file ? (+((file.appProperties || {}).stamp) || 1) : 0;
      let act = o.force === 'up' ? 'upload' : (o.force === 'down' ? 'download' : (!file ? 'upload' : Account.decide(c.localStamp || 0, c.syncedStamp || 0, remote)));
      // first time on this device with a family copy waiting: take the family copy
      if (act === 'conflict' && !c.syncedStamp) act = 'download';
      if (act === 'upload') return famUpload(Math.max(Date.now(), remote + 1)).then(() => 'Saved to family cloud');
      if (act === 'download') { if (!file) return ''; return FStore.download(file).then(t => { famApply(t, file); return 'Updated from family cloud' + (file.by ? ' (' + file.by + ')' : ''); }); }
      if (act === 'conflict') {
        famBusy = false;
        return new Promise(res => {
          picker('Changed here and by someone else in the family. Which copy to keep?', [
            { label: '☁ Use the family copy', sub: 'saved ' + fmtLocal(new Date(file.modifiedTime)) + (file.by ? ' by ' + file.by : ''), value: 'down' },
            { label: '📱 Keep this device’s copy', sub: 'replaces the family copy for everyone', value: 'up' },
            { label: 'Decide later', value: '' }
          ], v => { res(v ? famSync({ force: v }).then(() => '') : ''); });
        });
      }
      const k = famCfg(); k.lastSync = Date.now(); k.err = ''; famSave(k); return '';
    })
    .then(msg => { famBusy = false; famDraw(); if (msg && (!o.auto || /Updated/.test(msg))) toast(msg); },
      e => { famBusy = false; const k = famCfg(); k.err = famErr(e); famSave(k); famDraw(); if (!o.auto) toast('Family cloud: ' + k.err); });
}
function famDraw() { const el = document.getElementById('famStat'); if (el) el.textContent = famStatus(); }
function famStart() {
  clearInterval(famPoll);
  if (!famOn()) return;
  famPoll = setInterval(() => { if (!document.hidden && GDrive.hasToken()) famSync({ auto: true }); }, 45000);
  setTimeout(() => { if (GDrive.hasToken()) famSync({ auto: true }); }, 3000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && famOn() && GDrive.hasToken()) famSync({ auto: true }); });
setTimeout(famStart, 2500);
function openFamilyCloud() {
  openSheet('Family cloud (Firebase)', (body) => {
    function draw() {
      const c = famCfg();
      let x = '';
      if (!famReady()) x += '<div class="card soft warn-t">⚠️ Google sign-in / Firebase is not set up in js/config.js.</div>';
      x += '<p class="hint">One shared copy of the whole portfolio in Firebase. Everyone whose Gmail you allow sees the same data, and any change by any of them reaches all phones on its own. No more uploading the same files on every phone.</p>';
      x += `<div class="row between toggle-row"><div><b>Use family cloud</b><div class="hint" id="famStat">${esc(famStatus())}</div></div><label class="switch"><input type="checkbox" id="fam_on"${c.on ? ' checked' : ''}><span></span></label></div>`;
      x += `<div class="hint mt"><b>Family ID</b> (same on every phone)</div><input id="fam_id" type="text" spellcheck="false" style="color:#000 !important;background:#fff !important;-webkit-text-fill-color:#000;padding:8px 12px;border-radius:10px;border:1px solid #999;font-size:16px;width:100%;max-width:280px" value="${esc(c.fam || 'dugar')}" autocomplete="off" autocapitalize="none">`;
      x += '<div class="row wrap gap mt"><button class="btn grow" id="fam_sync" type="button">🔄 Sync now</button><button class="btn ghost grow" id="fam_up" type="button">⬆ Send this phone’s data to all</button></div>';
      x += `<div class="card soft hint mt"><b>Who can see it</b> (owner, once): Firebase console › Firestore › collection <code>access</code> › document <code>${esc(c.fam || 'dugar')}</code> › field <code>emails</code> (array) · add each Gmail ID. Remove an ID there to stop that person.</div>`;
      body.innerHTML = x;
      const id = () => (String($('#fam_id', body).value || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'dugar');
      $('#fam_on', body).onchange = e => {
        const k = famCfg(); k.on = e.target.checked; k.fam = id(); k.err = ''; if (k.on) { k.localStamp = k.localStamp || 0; k.syncedStamp = 0; } famSave(k);
        draw(); famStart(); if (k.on) famSync({});
      };
      $('#fam_id', body).onchange = () => { const k = famCfg(); if (k.fam !== id()) { k.fam = id(); k.syncedStamp = 0; k.err = ''; famSave(k); draw(); if (k.on) famSync({}); } };
      $('#fam_sync', body).onclick = () => { if (!famOn()) return toast('Turn on family cloud first'); famSync({}).then(draw); };
      $('#fam_up', body).onclick = () => { if (!famOn()) return toast('Turn on family cloud first'); confirmBox('Replace the family copy with this phone’s data for everyone?', () => famSync({ force: 'up' }).then(draw)); };
    }
    draw();
  });
}
