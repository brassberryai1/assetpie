/* MarketPulse Pro · 7.05: Firebase Firestore sync (project dugar-portfolio, Mumbai). REST only, no SDK.
 * The same end-to-end encrypted sync envelope that goes to Drive is also kept in Firestore under
 * users/{firebase uid}/sync/{name} (meta) + .../parts/{i} (the text in <=700k pieces). Firebase never sees the data
 * itself, only the sealed envelope. Sign-in reuses the Google token the app already has (accounts:signInWithIdp).
 * Rules on the project allow a signed-in user to read and write only users/{own uid}. Drive stays as the backup. */
((root => {
  'use strict';
  const PART = 700000;
  let sess = null; // { idToken, uid, exp, at }
  function cfg() { return (root.MARKETPULSE_CONFIG || {}).FIREBASE || null; }
  function configured() { const c = cfg(); return !!(c && c.apiKey && c.projectId && root.GDrive && root.GDrive.accessToken); }
  function base() { return 'https://firestore.googleapis.com/v1/projects/' + cfg().projectId + '/databases/(default)/documents'; }
  function docName(p) { return 'projects/' + cfg().projectId + '/databases/(default)/documents/' + p; }
  function signIn() {
    const at = root.GDrive.accessToken();
    if (!at) return Promise.reject(Object.assign(new Error('Google sign-in needed'), { code: 'auth' }));
    if (sess && sess.at === at && sess.exp > Date.now()) return Promise.resolve(sess);
    return fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=' + encodeURIComponent(cfg().apiKey), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ postBody: 'access_token=' + encodeURIComponent(at) + '&providerId=google.com', requestUri: location.origin, returnSecureToken: true, returnIdpCredential: false })
    }).then(r => r.json().then(j => { if (!r.ok || !j.idToken) throw new Error('Firebase sign-in: ' + ((j.error && j.error.message) || r.status)); return j; }))
      .then(j => { sess = { idToken: j.idToken, uid: j.localId, exp: Date.now() + ((+j.expiresIn || 3600) - 120) * 1000, at: at }; return sess; });
  }
  function api(path, init) {
    return signIn().then(s => {
      init = init || {}; init.headers = Object.assign({ Authorization: 'Bearer ' + s.idToken, 'Content-Type': 'application/json' }, init.headers || {});
      return fetch(path.indexOf('http') === 0 ? path : base() + '/' + path.replace('{uid}', s.uid), init);
    }).then(r => { if (r.status === 404) return null; if (!r.ok) return r.text().then(t => { throw Object.assign(new Error('Firestore ' + r.status + ' ' + t.slice(0, 120)), { status: r.status }); }); return r.json(); });
  }
  function str(f, k) { return f && f[k] ? (f[k].stringValue != null ? f[k].stringValue : String(f[k].integerValue || '')) : ''; }
  // same shape as GDrive.findFile: { id, src, modifiedTime, appProperties: { stamp } } or null
  // 7.35: pre picks the folder: 'users/{uid}/sync/' (own, default) or 'shared/{family}/sync/' (family cloud)
  function findFile(name, pre) {
    pre = pre || 'users/{uid}/sync/';
    return api(pre + encodeURIComponent(name)).then(d => {
      if (!d || !d.fields) return null;
      return { id: name, src: 'fs', pre: pre, by: str(d.fields, 'by'), parts: +str(d.fields, 'parts') || 0, modifiedTime: d.updateTime, appProperties: { stamp: str(d.fields, 'stamp'), userId: str(d.fields, 'userId') } };
    });
  }
  function download(file) {
    const n = file.parts || 0, out = [];
    let p = Promise.resolve();
    for (let i = 0; i < n; i++) p = p.then(() => api((file.pre || 'users/{uid}/sync/') + encodeURIComponent(file.id) + '/parts/' + i)).then(d => { if (!d) throw new Error('Firestore copy is incomplete'); out.push(str(d.fields, 'd')); });
    return p.then(() => out.join(''));
  }
  function upload(name, text, appProps, folder) {
    return signIn().then(s => {
      const pre = (folder || 'users/{uid}/sync/').replace('{uid}', s.uid) + name, writes = [], n = Math.max(1, Math.ceil(text.length / PART));
      for (let i = 0; i < n; i++) writes.push({ update: { name: docName(pre + '/parts/' + i), fields: { d: { stringValue: text.slice(i * PART, (i + 1) * PART) } } } });
      const meta = { parts: { integerValue: String(n) }, stamp: { stringValue: String((appProps || {}).stamp || '') }, userId: { stringValue: String((appProps || {}).userId || '') }, v: { stringValue: '1' }, by: { stringValue: String((appProps || {}).by || '') } };
      writes.push({ update: { name: docName(pre), fields: meta } });
      return api(base() + ':commit', { method: 'POST', body: JSON.stringify({ writes: writes }) }).then(() => ({ id: name, src: 'fs', parts: n, appProperties: appProps || {} }));
    });
  }
  // 7.10: plain (unencrypted) docs for the phone-alerts list users/{uid}/alerts/config (js/pushalerts.js).
  // getDoc -> fields or null; patchDoc writes only the field names in keys (updateMask), so the checker's lastSent survives.
  function getDoc(path) { return api(path).then(d => (d && d.fields) || null); }
  function patchDoc(path, fields, keys) {
    const q = (keys || Object.keys(fields)).map(k => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&');
    return api(path + '?' + q, { method: 'PATCH', body: JSON.stringify({ fields: fields }) });
  }
  function signOut() { sess = null; }
  function email() { return root.GDrive && root.GDrive.token && (root.GDrive.token() || {}).email || ''; }
  const FStore = { configured: configured, findFile: findFile, download: download, upload: upload, getDoc: getDoc, patchDoc: patchDoc, signOut: signOut, email: email, PART: PART };
  if (typeof module !== 'undefined' && module.exports) module.exports = FStore;
  else root.FStore = FStore;
}))(typeof window !== 'undefined' ? window : globalThis);
