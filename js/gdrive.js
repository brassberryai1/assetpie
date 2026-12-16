/* MarketPulse Pro - Google sign-in (Google Identity Services token model) + Drive appDataFolder + Gmail send (2.9.0).
 * Browser only for the network parts (window.GDrive); the request builders are pure and tested in node.
 * Talks only to accounts.google.com (GIS script + consent popup), openidconnect.googleapis.com (userinfo),
 * www.googleapis.com (Drive v3) and gmail.googleapis.com (send). Never through the CORS relays of js/net.js.
 * 7.73: the access token is kept for its hour (localStorage fp_gtok_v1) and renewed silently with prompt ''.
 * Before this it lived in memory only, so every reload asked Google for a new one and he was sent through the
 * sign-in screen again and again. There is no refresh token in this model (Google's token client does not issue
 * one); a silent renewal needs the Google session, and only a real failure now reaches him, with its reason.
 */
((root => {
  'use strict';
  const SCOPES = 'openid email profile https://www.googleapis.com/auth/drive.appdata';
  const GMAIL_SEND = 'https://www.googleapis.com/auth/gmail.send';
  const GIS_SRC = 'https://accounts.google.com/gsi/client';
  const DRIVE = 'https://www.googleapis.com/drive/v3/files';
  const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
  const USERINFO = 'https://openidconnect.googleapis.com/v1/userinfo';
  const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';

  function cfg() { return root.MARKETPULSE_CONFIG || {}; }
  function configured() { return !!String(cfg().GOOGLE_CLIENT_ID || '').trim(); }

  // ---------- pure builders (node-tested) ----------
  function b64urlUtf8(str) {
    const bytes = new TextEncoder().encode(String(str));
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64Utf8(str) {
    const bytes = new TextEncoder().encode(String(str));
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);return btoa(s);
  }
  function encWord(s) { return /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64Utf8(s)}?=`; }
  // RFC 2822 message for users.messages.send ({ raw })
  function buildMail(to, subject, text) {
    if (/[\r\n]/.test(to + subject)) throw new Error('Bad header');
    const msg = [`To: ${to}`, `Subject: ${encWord(subject)}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset="UTF-8"', 'Content-Transfer-Encoding: base64', '', b64Utf8(text).replace(/.{76}/g, '$&\r\n')].join('\r\n');
    return { raw: b64urlUtf8(msg) };
  }
  // multipart/related body for Drive uploads (metadata JSON + content)
  function multipart(meta, content, contentType, boundary) {
    boundary = boundary || (`mp${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`);
    const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: ${(contentType || 'application/json')}\r\n\r\n${content}\r\n--${boundary}--`;
    return { body: body, type: `multipart/related; boundary=${boundary}` };
  }
  function listUrl(name) {
    return DRIVE + '?spaces=appDataFolder&pageSize=10&orderBy=modifiedTime%20desc&fields=' + encodeURIComponent('files(id,name,modifiedTime,size,appProperties)') + '&q=' + encodeURIComponent(`name = '${String(name).replace(/'/g, "\\'")}' and trashed = false`);
  }

  let gisP = null;
  let tok = null;
  // 7.73: the token survives a reload for its own hour, so opening the app again is not a new sign-in
  const TOK_KEY = 'fp_gtok_v1';
  function loadTok() {
    try {
      const o = JSON.parse((root.localStorage && root.localStorage.getItem(TOK_KEY)) || 'null');
      if (o && o.access_token && +o.exp > Date.now() + 60000) { tok = o; return tok; }
    } catch (e) { }
    return null;
  }
  function saveTok() {
    try {
      if (tok && root.localStorage) root.localStorage.setItem(TOK_KEY, JSON.stringify({ access_token: tok.access_token, exp: tok.exp, scope: tok.scope, email: tok.email || '' }));
    } catch (e) { }
  }
  function clearTok() { try { if (root.localStorage) root.localStorage.removeItem(TOK_KEY); } catch (e) { } }
  function loadGis() {
    if (root.google && root.google.accounts && root.google.accounts.oauth2) return Promise.resolve(root.google);
    if (gisP) return gisP;
    gisP = new Promise(function (res, rej) {
      const s = document.createElement('script'); s.src = GIS_SRC; s.async = true; s.defer = true;
      s.onload = () => { root.google && root.google.accounts ? res(root.google) : rej(new Error('Google sign-in did not start')); };
      s.onerror = () => { gisP = null; rej(new Error('Could not reach Google sign-in (offline?)')); };
      document.head.appendChild(s);
    });
    return gisP;
  }
  // must be called from a tap (the consent popup is opened by the browser only for a user gesture)
  // opts: { scope, hint (email), prompt ('' | 'consent' | 'select_account') }
  function signIn(opts) {
    opts = opts || {};
    if (!configured()) return Promise.reject(new Error('Google sign-in not set up yet'));
    return loadGis().then(g => {
      return new Promise(function (res, rej) {
        const tc = g.accounts.oauth2.initTokenClient({
          client_id: cfg().GOOGLE_CLIENT_ID, scope: opts.scope || SCOPES, include_granted_scopes: true,
          callback: r => {
            if (!r || r.error) return rej(new Error(r && r.error === 'access_denied' ? 'Google sign-in was cancelled or not allowed' : `Google sign-in failed${(r && r.error ? ` (${r.error})` : '')}`));
            const granted = String(r.scope || '');
            const want = String(opts.scope || SCOPES).split(' ').filter(x => { return /^https:/.test(x); });
            if (!want.every(x => { return granted.indexOf(x) >= 0; })) return rej(new Error(`Please allow access to ${(want.some(x => { return /gmail/.test(x); }) ? 'send email' : 'the app’s Google Drive folder')} (tick the box on Google’s screen)`));
            tok = { access_token: r.access_token, exp: Date.now() + ((+r.expires_in || 3600) - 60) * 1000, scope: granted, email: tok && tok.email };
            saveTok();  // 7.73: keep it for the hour so the next visit does not ask again
            res(tok);
          },
          error_callback: e => { rej(new Error(e && e.type === 'popup_closed' ? 'Google sign-in window was closed' : (e && e.type === 'popup_failed_to_open' ? 'The browser blocked the Google sign-in window: allow pop-ups for this site' : 'Google sign-in failed'))); }
        });
        tc.requestAccessToken({ prompt: opts.prompt === undefined ? '' : opts.prompt, login_hint: opts.hint || undefined, hint: opts.hint || undefined });
      });
    });
  }
  // 7.73: reuse the stored token; if it has run out, ask Google for a new one with prompt '' - no screen while the
  // Google session is alive, and no user gesture needed. A failure comes back with its reason so the app can say it.
  function ensureToken(opts) {
    opts = opts || {};
    if (hasToken(opts.scope)) return Promise.resolve(tok);
    if (!tok) loadTok();
    if (hasToken(opts.scope)) return Promise.resolve(tok);
    const hint = opts.hint || (tok && tok.email) || '';
    return signIn({ scope: opts.scope, hint: hint, prompt: '' }).then(function (t) { saveTok(); return t; });
  }
  function hasToken(scope) { return !!(tok && tok.exp > Date.now() && (!scope || tok.scope.indexOf(scope) >= 0)); }
  function signOut() {
    const t = tok; tok = null; clearTok();
    if (t && root.google && root.google.accounts && root.google.accounts.oauth2) try { root.google.accounts.oauth2.revoke(t.access_token, () => { }); } catch (e) { }
  }
  function api(url, init) {
    if (!hasToken()) return Promise.reject(Object.assign(new Error('Google sign-in needed'), { code: 'auth' }));
    init = init || {}; init.headers = Object.assign({ Authorization: `Bearer ${tok.access_token}` }, init.headers || {});
    return fetch(url, init).then(r => {
      if (r.status === 401) { tok = null; throw Object.assign(new Error('Google sign-in expired'), { code: 'auth' }); }
      if (!r.ok) return r.text().then(t => { let m = ''; try { m = JSON.parse(t).error.message; } catch (e) { m = t.slice(0, 160); } throw Object.assign(new Error(`Google ${r.status}: ${m}`), { status: r.status }); });
      return r;
    });
  }
  function userInfo() { return api(USERINFO).then(r => { return r.json(); }).then(u => { if (tok) { tok.email = u.email; saveTok(); } return u; }); }

  // ---------- Drive appDataFolder ----------
  function findFile(name) { return api(listUrl(name)).then(r => { return r.json(); }).then(j => { return (j.files || [])[0] || null; }); }
  function download(id) { return api(DRIVE + '/' + encodeURIComponent(id) + '?alt=media').then(r => { return r.text(); }); }
  // create (no id) or replace the content of a file in appDataFolder; appProps: small string map (e.g. stamp)
  function upload(name, text, appProps, id) {
    const meta = { name: name, mimeType: 'application/json' }; if (appProps) meta.appProperties = appProps;
    if (!id) meta.parents = ['appDataFolder'];
    const mp = multipart(meta, text, 'application/json');
    return api((id ? UPLOAD + '/' + encodeURIComponent(id) : UPLOAD) + '?uploadType=multipart&fields=' + encodeURIComponent('id,name,modifiedTime,appProperties'), { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': mp.type }, body: mp.body }).then(r => { return r.json(); });
  }
  function sendMail(to, subject, text) { return api(GMAIL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(buildMail(to, subject, text)) }).then(r => { return r.json(); }); }

  const GDrive = {
    SCOPES: SCOPES, GMAIL_SEND: GMAIL_SEND, HOSTS: /(^|\.)(accounts\.google\.com|googleapis\.com|gstatic\.com|googleusercontent\.com)$/i,
    configured: configured, signIn: signIn, ensureToken: ensureToken, signOut: signOut, hasToken: hasToken, restoreToken: loadTok, accessToken: () => { return tok && tok.exp > Date.now() ? tok.access_token : ''; }, token: () => { return tok ? { email: tok.email, exp: tok.exp, scope: tok.scope } : null; },
    userInfo: userInfo, findFile: findFile, download: download, upload: upload, sendMail: sendMail,
    buildMail: buildMail, multipart: multipart, listUrl: listUrl
  };
  try { loadTok(); } catch (e) { }   // 7.73: a stored token from the last visit, if it is still good
  if (typeof module !== 'undefined' && module.exports) module.exports = GDrive;
  else root.GDrive = GDrive;
}))(typeof window !== 'undefined' ? window : globalThis);
