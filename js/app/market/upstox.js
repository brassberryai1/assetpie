/* MarketPulse Pro 6.19 · Upstox price source (Analytics Token, read-only) with its own passcode lock.
 *
 * Amit has an Upstox account and agreed to use its Analytics Token: free, read-only, generated once at
 * account.upstox.com/developer/apps (Analytics tab), valid for a year, and it powers the Market Data APIs. It is NOT the
 * daily OAuth token, so nothing here needs a login every day. It gives prices only, never holdings.
 *
 * The token is his key, so it is treated like one:
 *   - it is pasted into the app on the device and encrypted at rest behind a passcode HE chooses, with
 *     PBKDF2-SHA256 (600 000 rounds, random 16-byte per-install salt) and AES-GCM-256 (fresh 12-byte IV);
 *   - only the ciphertext, the salt and the IV are kept, in their own localStorage entry ('fp_upstox_lock_v1'), which is
 *     deliberately outside the app state (S) that backups, exports, CSV and cloud sync serialise;
 *   - the passcode itself is never stored in any form: a successful decryption is the only check, and a wrong passcode
 *     gives the same message every time and leaves the ciphertext untouched;
 *   - it is sent only to api.upstox.com, in an Authorization header, never in a URL, never logged, and every message
 *     that leaves this file goes through redact();
 *   - the passcode is asked once per app open. A reload in the same tab keeps the derived key (a non-extractable
 *     CryptoKey held in IndexedDB) so it is not asked again; a new app open asks again.
 *
 * Endpoints (v3; the v2 market-quote APIs are being retired):
 *   GET /v3/market-quote/quotes?instrument_key=...  -> last_price, ohlc, timestamp   (up to 500 keys per call)
 *   GET /v3/market-quote/ltp?instrument_key=...     -> last_price, cp (previous close)
 * Instrument keys for equities are '<SEGMENT>|<ISIN>', e.g. NSE_EQ|INE002A01018 - keyed by ISIN, so a renamed or demerged
 * stock keeps its price (the Yahoo symbol route breaks on both).
 */
((() => {
  'use strict';
  const HOST = 'https://api.upstox.com';
  const LOCK_KEY = 'fp_upstox_lock_v1';   // ciphertext + salt + IV only
  const SESS_KEY = 'b2_upstox_session';   // '1' while this tab has the key; holds no secret
  const IDB_NAME = 'mv_upstox';
  const BIO_KEY = 'fp_upstox_bio_v1';     // { on, prf, at } - no secret
  const PRF_KEY = 'fp_upstox_prf_v1';     // the token wrapped by a key the authenticator releases (PRF)
  const ITER = 600000;
  const MAX_KEYS = 400;                   // the API takes 500; stay under it
  const WRONG = 'That passcode is not right';   // the same message every time
  function wrongMsg() { return (typeof bi === 'function') ? bi(WRONG, 'यह पासकोड सही नहीं है') : WRONG; }
  function bioFail() { return (typeof bi === 'function') ? bi('Fingerprint / face was not verified; use the passcode', 'फ़िंगरप्रिंट / चेहरा सत्यापित नहीं हुआ; पासकोड इस्तेमाल करें') : 'Fingerprint / face was not verified; use the passcode'; }
  let TOK = null;                         // the token, in memory only
  const LAST = { t: 0, ok: 0, fail: 0, err: '' };

  const cr = (typeof window !== 'undefined' && (window.crypto || window.msCrypto)) || (typeof crypto !== 'undefined' ? crypto : null);
  const subtle = cr && cr.subtle;
  const te = new TextEncoder();

  // ---------- small helpers ----------
  function enc(s) { return te.encode(String(s)); }
  function b64(buf) { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); }
  function unb64(s) { const bin = atob(String(s || '')); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; }
  function rand(n) { const a = new Uint8Array(n); cr.getRandomValues(a); return a; }
  function ls() { try { return window.localStorage; } catch (e) { return null; } }
  function ss() { try { return window.sessionStorage; } catch (e) { return null; } }
  function blob() {
    const L = ls(); if (!L) return null;
    let b = null;
    try { b = JSON.parse(L.getItem(LOCK_KEY) || 'null'); } catch (e) { b = null; }
    return (b && b.v === 1 && b.ct && b.iv && b.salt) ? b : null;
  }
  function hasLock() { return !!blob(); }
  function hasToken() { return !!TOK; }
  function locked() { return hasLock() && !TOK; }
  function ready() { return hasToken() || hasLock(); }
  function redact(s) {
    let t = String(s == null ? '' : s);
    if (TOK) t = t.split(TOK).join('••••');
    return t.replace(/Bearer\s+[A-Za-z0-9._~+\/=\-]{8,}/g, 'Bearer ••••');
  }
  function forget() { TOK = null; }
  // 6.22: the moment the token is in memory, the last failure's message stops being true
  function tokSet(v) { TOK = v; if (v && typeof window !== 'undefined' && window.clearUpstoxError) { try { window.clearUpstoxError(); } catch (e) { } } return v; }

  // ---------- passcode key ----------
  function derive(pass, saltB64, iter) {
    if (!subtle) return Promise.reject(new Error('This browser cannot encrypt data (needs https and a modern browser)'));
    return subtle.importKey('raw', enc(pass), 'PBKDF2', false, ['deriveKey']).then(k => {
      return subtle.deriveKey({ name: 'PBKDF2', salt: unb64(saltB64), iterations: iter || ITER, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  }
  // IndexedDB keeps the derived key for this tab only, so a reload does not ask again. It is non-extractable: its bytes
  // can never be read back out of the browser.
  function idb() {
    return new Promise((res, rej) => {
      const f = window.indexedDB;
      if (!f) return rej(new Error('no indexeddb'));
      const r = f.open(IDB_NAME, 1);
      r.onupgradeneeded = () => { try { r.result.createObjectStore('k'); } catch (e) { } };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error || new Error('no indexeddb'));
    });
  }
  function idbDo(mode, fn) {
    return idb().then(db => new Promise((res, rej) => {
      const t = db.transaction('k', mode);
      const st = t.objectStore('k');
      let out;
      try { out = fn(st); } catch (e) { rej(e); return; }
      t.oncomplete = () => res(out && out.result !== undefined ? out.result : out);
      t.onerror = () => rej(t.error || new Error('indexeddb failed'));
      t.onabort = () => rej(t.error || new Error('indexeddb failed'));
    }));
  }
  function keyPersist() { const b = bioRec(); return !!(b && !b.prf); }
  function keySave(k) { try { return idbDo('readwrite', st => { st.put(k, 'k'); return true; }).catch(() => false); } catch (e) { return Promise.resolve(false); } }
  function keyLoad() { try { return idbDo('readonly', st => st.get('k')).catch(() => null); } catch (e) { return Promise.resolve(null); } }
  function keyDrop() { try { return idbDo('readwrite', st => { st.delete('k'); return true; }).catch(() => false); } catch (e) { return Promise.resolve(false); } }

  function decryptWith(k, b) {
    return subtle.decrypt({ name: 'AES-GCM', iv: unb64(b.iv) }, k, unb64(b.ct)).then(pt => { return tokSet(new TextDecoder().decode(new Uint8Array(pt))); });
  }

  // ---------- save / unlock / clear ----------
  // called when he pastes the token: he sets the passcode here, and the token is stored already encrypted
  function saveToken(token, pass) {
    token = String(token || '').trim().replace(/^Bearer\s+/i, '');
    if (!token) return Promise.reject(new Error('Paste the Analytics Token first'));
    if (token.length < 20) return Promise.reject(new Error('That does not look like an Analytics Token (it is a long string)'));
    if (!pass || String(pass).length < 6) return Promise.reject(new Error('Use a passcode of at least 6 characters'));
    if (!subtle) return Promise.reject(new Error('This browser cannot encrypt data (needs https and a modern browser)'));
    const salt = rand(16), iv = rand(12);
    return derive(pass, b64(salt), ITER).then(k => {
      return subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, enc(token)).then(ct => {
        const rec = { v: 1, kdf: 'PBKDF2-SHA256', iter: ITER, salt: b64(salt), iv: b64(iv), ct: b64(ct), created: Date.now() };
        const L = ls(); if (!L) throw new Error('This browser does not allow local storage');
        L.setItem(LOCK_KEY, JSON.stringify(rec));
        tokSet(token);
        const S = ss(); if (S) { try { S.setItem(SESS_KEY, '1'); } catch (e) { } }
        return keySave(k).then(() => true);
      });
    });
  }
  function unlock(pass) {
    const b = blob();
    if (!b) return Promise.reject(new Error('No Upstox token is saved on this device'));
    return derive(pass, b.salt, b.iter || ITER).then(k => {
      return decryptWith(k, b).then(() => {
        const S = ss(); if (S) { try { S.setItem(SESS_KEY, '1'); } catch (e) { } }
        return keySave(k).then(() => true);
      });
    }).catch(() => { TOK = null; throw new Error(wrongMsg()); });   // never touches the stored ciphertext
  }
  // 7.86: there is no passcode prompt on a normal open, with an app lock or without one. The key derived from his
  // passcode is kept on this device (IndexedDB, non-extractable), so the saved token opens by itself at app start.
  // The passcode is asked only when there is no key on the device at all - a first run, cleared site data, a new
  // phone - because the ciphertext cannot be opened without it. With no app lock set, anyone who picks up the phone
  // can open the app and see the holdings: the app says that once, in one line, and offers the lock (lockNudge).
  function deviceLockOn() {
    try { return !!(window.S && S.settings && S.settings.pin && S.settings.pin.hash); } catch (e) { return false; }
  }
  function resume() {
    const b = blob();
    if (!b) { TOK = null; return Promise.resolve(false); }
    return keyLoad().then(k => {
      if (!k) return false;                                              // no key on this device: the passcode is the only way in
      return decryptWith(k, b).then(() => { markSession(); return true; }, () => false);
    }).catch(() => false);
  }
  // 7.86: the one line he gets when the app has no lock of its own. Shown once - it waits for the opening screen to
  // go - and it is never shown again once it has appeared or been dismissed. "Set app lock" opens the PIN setup.
  const NUDGE_KEY = 'fp_lock_nudge_v1';
  function nudgeSeen() { try { return !!ls().getItem(NUDGE_KEY); } catch (e) { return true; } }
  function nudgeDone() { try { ls().setItem(NUDGE_KEY, '1'); } catch (e) { } }
  function lockNudge(tries) {
    if (typeof S === 'undefined' || !S || !S.settings) return false;   // the book is not loaded yet: the lock state is unknown
    if (deviceLockOn() || nudgeSeen()) return false;
    tries = tries || 0;
    if (document.getElementById('uxLockNudge')) return false;
    if (document.getElementById('splash') && tries < 25) { setTimeout(() => { try { lockNudge(tries + 1); } catch (e) { } }, 400); return false; }
    if (typeof sheetStack !== 'undefined' && sheetStack && sheetStack.length && tries < 25) { setTimeout(() => { try { lockNudge(tries + 1); } catch (e) { } }, 600); return false; }
    const el = document.createElement('div');
    el.id = 'uxLockNudge';
    el.setAttribute('role', 'status');
    el.setAttribute('style', 'position:fixed;left:10px;right:10px;bottom:72px;z-index:70;display:flex;align-items:center;gap:8px;padding:9px 11px;border-radius:14px;background:var(--card,#fff);color:inherit;border:1px solid rgba(127,127,127,.35);box-shadow:0 8px 24px rgba(0,0,0,.22);font-size:12.5px;line-height:1.35');
    el.innerHTML = '<span style="flex:1">' + bi('No app lock on this phone: anyone who picks it up can open the app and see your holdings.', 'इस फ़ोन पर ऐप लॉक नहीं है: फ़ोन उठाने वाला कोई भी ऐप खोलकर आपकी होल्डिंग्स देख सकता है।') + '</span>'
      + '<button type="button" class="chip" id="uxNudgeSet">' + bi('Set app lock', 'ऐप लॉक लगाएँ') + '</button>'
      + '<button type="button" class="chip" id="uxNudgeNo" aria-label="' + bi('Dismiss', 'बंद करें') + '">✕</button>';
    document.body.appendChild(el);
    nudgeDone();
    const kill = () => { if (el.parentNode) el.parentNode.removeChild(el); };
    document.getElementById('uxNudgeNo').onclick = kill;
    document.getElementById('uxNudgeSet').onclick = () => {
      kill();
      if (typeof resetPinFlow === 'function') { try { resetPinFlow(() => { try { render(true); } catch (e) { } }); return; } catch (e) { } }
      toast(bi('Settings has the app lock', 'ऐप लॉक सेटिंग्स में है'));
    };
    return true;
  }
  function clearToken() {
    const L = ls(); if (L) { try { L.removeItem(LOCK_KEY); } catch (e) { } }
    const S = ss(); if (S) { try { S.removeItem(SESS_KEY); } catch (e) { } }
    keyDrop(); bioOff(); TOK = null;
    return true;
  }
  function changePass(oldPass, newPass) {
    const t = TOK;
    if (!t) return unlock(oldPass || '').then(() => changePass(oldPass, newPass));
    return saveToken(t, newPass);
  }

  // ---------- fingerprint / face unlock (WebAuthn platform authenticator) ----------
  // Two paths, and the app says which one is in use:
  //   PRF      - the authenticator releases key material only after a verified biometric. The token is wrapped with a
  //              key derived (HKDF-SHA256) from that material, so the ciphertext opens only behind a real fingerprint or
  //              face check. This is the strong path and is used whenever the authenticator returns PRF output.
  //   fallback - the authenticator cannot release key material. The token stays encrypted under the passcode-derived
  //              key, which is kept on this device (a non-extractable CryptoKey) and is only loaded after a verified
  //              assertion. The passcode is never stored and the ciphertext is unchanged.
  // The passcode always works underneath, so a failed or cancelled fingerprint can never lock him out.
  function bioRec() { const L = ls(); if (!L) return null; try { const r = JSON.parse(L.getItem(BIO_KEY) || 'null'); return r && r.on ? r : null; } catch (e) { return null; } }
  function bioOn() { return !!bioRec(); }
  function bioSupported() {
    try {
      return !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create && window.isSecureContext && window.Secure && Secure.bio && Secure.bio.supported);
    } catch (e) { return false; }
  }
  function bioAvailable() {
    if (!bioSupported()) return Promise.resolve(false);
    return Secure.bio.supported().catch(() => false);
  }
  function hkdf(prfOut, salt) {
    return subtle.importKey('raw', prfOut, 'HKDF', false, ['deriveKey']).then(k => {
      return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: salt, info: enc('marketview-upstox-token-v1') }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  }
  function prfBlob() { const L = ls(); if (!L) return null; try { const b = JSON.parse(L.getItem(PRF_KEY) || 'null'); return b && b.ct && b.iv && b.salt ? b : null; } catch (e) { return null; } }
  // wrap the token with a key the authenticator releases, so it opens only after a verified biometric
  function bioWrap() {
    const salt = rand(32);
    return Secure.bio.verify({ prfSalt: salt }).then(r => {
      if (!r || !r.prf) throw new Error('This device cannot release a key from the fingerprint');
      return hkdf(r.prf, salt).then(k => {
        const iv = rand(12);
        return subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, enc(TOK)).then(ct => {
          ls().setItem(PRF_KEY, JSON.stringify({ v: 1, salt: b64(salt), iv: b64(iv), ct: b64(ct), created: Date.now() }));
          return true;
        });
      });
    });
  }
  // turn the door on: enrol the device credential, then wrap with PRF when the authenticator supports it
  function bioEnrol() {
    if (!TOK) return Promise.reject(new Error(hasLock() ? 'Enter the passcode once first' : 'Add the Upstox token first'));
    return bioAvailable().then(ok => {
      if (!ok) return Promise.reject(new Error('This device does not offer fingerprint / face unlock to websites'));
      const rec = (window.Secure && Secure.bio && Secure.bio.info()) ? Secure.bio.info() : null;
      const step = rec ? Promise.resolve(rec) : Secure.bio.enrol({ userName: 'marketview-upstox', displayName: 'MarketPulse Pro · Upstox token' });
      return step.then(r => {
        const prf = !!(r && r.prf);
        const finish = prf ? bioWrap().catch(() => false) : Promise.resolve(false);
        return finish.then(wrapped => {
          ls().setItem(BIO_KEY, JSON.stringify({ on: true, prf: !!wrapped, at: Date.now() }));
          return { on: true, prf: !!wrapped };
        });
      });
    });
  }
  function bioOff() {
    const L = ls();
    if (L) { try { L.removeItem(BIO_KEY); L.removeItem(PRF_KEY); } catch (e) { } }
    return true;
  }
  // the everyday door: a verified biometric opens the token; any failure leaves the passcode route untouched
  function bioUnlock() {
    if (!bioOn()) return Promise.reject(new Error('Fingerprint / face unlock is not turned on'));
    const pb = prfBlob();
    if (pb) {
      return Secure.bio.verify({ prfSalt: unb64(pb.salt) }).then(r => {
        if (!r || !r.prf) throw new Error('The fingerprint did not release a key; use the passcode');
        return hkdf(r.prf, unb64(pb.salt)).then(k => subtle.decrypt({ name: 'AES-GCM', iv: unb64(pb.iv) }, k, unb64(pb.ct)))
          .then(pt => { tokSet(new TextDecoder().decode(new Uint8Array(pt))); return markSession(); });
      }).catch(e => { throw new Error(/passcode|release/.test(e.message || '') ? e.message : bioFail()); });
    }
    // fallback: the assertion unlocks the on-device key, which then opens the passcode ciphertext
    return Secure.bio.verify({}).then(() => keyLoad()).then(k => {
      const b = blob();
      if (!k || !b) throw new Error('Use the passcode once on this device');
      return decryptWith(k, b).then(() => markSession());
    }).catch(e => { throw new Error(/passcode/.test(e.message || '') ? e.message : bioFail()); });
  }
  function markSession() { const S = ss(); if (S) { try { S.setItem(SESS_KEY, '1'); } catch (e) { } } return true; }

  // ---------- instrument keys ----------
  const ISIN_RE = /^IN[A-Z0-9]{9}\d$/;
  function isinOf(h) {
    let i = String((h && h.isin) || '').toUpperCase().replace(/\s+/g, '');
    if (ISIN_RE.test(i)) return i;
    try {
      const li = (window.Core && Core.listedInfo) ? (Core.listedInfo((h && (h.isin || h.symbol || h.name)) || '') || null) : null;
      const j = li && String(li.isin || '').toUpperCase();
      if (j && ISIN_RE.test(j)) return j;
    } catch (e) { }
    return '';
  }
  function keyFor(h) {
    const i = isinOf(h);
    if (!i) return '';
    return ((h && h.exchange === 'BSE') ? 'BSE_EQ' : 'NSE_EQ') + '|' + i;
  }
  // 6.20: ask for the scrip on BOTH segments. A stock held as NSE can be quoted only on BSE (BSE-only scrips, some
  // SME and newly listed names, and scrips whose NSE line was suspended), and asking only NSE_EQ returned nothing
  // for those, which showed up as "without a price" on his phone.
  function keysFor(h) {
    const i = isinOf(h);
    if (!i) return [];
    const first = ((h && h.exchange === 'BSE') ? 'BSE_EQ' : 'NSE_EQ');
    const other = first === 'BSE_EQ' ? 'NSE_EQ' : 'BSE_EQ';
    return [first + '|' + i, other + '|' + i];
  }
  // why a stock the app sent has no price: no key at all, or Upstox knows nothing for that key
  function whyNoKey(h) {
    const i = isinOf(h);
    if (i) return '';
    const s = String((h && (h.symbol || h.name)) || '').toUpperCase().trim();
    return 'No ISIN, and ' + (s ? s + ' is not' : 'the symbol is not') + " in the app's NSE / BSE list";
  }
  // 6.21: a reply can name an instrument three ways - the key we sent ('NSE_EQ|INE002A01018'), the reply's own key
  // ('NSE_EQ:RELIANCE'), or the record's instrument_token. Match all of them, so a scrip Upstox did answer for is
  // never reported as missing just because the two sides spelled the key differently.
  function picker(byKey, bySym) {
    return (token, k) => {
      const forms = [String(token || ''), String(k || '')];
      for (let i = 0; i < forms.length; i++) {
        const t = forms[i];
        if (!t) continue;
        if (byKey[t]) return byKey[t];
        const p = t.replace(':', '|');
        if (byKey[p]) return byKey[p];
      }
      for (let i = 0; i < forms.length; i++) {
        const sym = String(forms[i] || '').split(':').pop().split('|').pop().toUpperCase();
        if (sym && bySym[sym]) return bySym[sym];
      }
      return '';
    };
  }

  // ---------- replies ----------
  // 7.142: an Upstox Analytics Token is a JWT: three base64url parts separated by dots. If what came out of the
  // decryption does not look like that, the problem is on this device (the key, or the stored copy), not at Upstox.
  function looksToken(v) {
    return /^[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}$/.test(String(v || '').trim());
  }
  function apiMsg(text) {
    try {
      const j = JSON.parse(String(text || ''));
      const e = j && j.errors && j.errors[0];
      const m = e && (e.message || e.errorCode);
      return m ? ' · ' + String(m).slice(0, 120) : '';
    } catch (e) { return ''; }
  }
  function parseQuotes(text, pick) {
    const out = { quotes: {}, errors: {} };
    let j = null;
    try { j = JSON.parse(String(text || '')); } catch (e) { throw new Error('Upstox sent a reply the app could not read'); }
    if (!j || j.status !== 'success' || !j.data) throw new Error('Upstox gave no data' + apiMsg(text));
    Object.keys(j.data).forEach(k => {
      const r = j.data[k] || {};
      const ys = pick(r.instrument_token, k);
      if (!ys) return;
      const price = +r.last_price;
      if (!(price > 0)) { out.errors[ys] = 'Upstox sent no price for this stock'; return; }
      const o = r.ohlc || {};
      const t = Date.parse(r.timestamp || '');
      out.quotes[ys] = {
        price: price,
        prevClose: +o.close > 0 ? +o.close : NaN,
        open: +o.open > 0 ? +o.open : NaN,
        dayHigh: +o.high > 0 ? +o.high : NaN,
        dayLow: +o.low > 0 ? +o.low : NaN,
        volume: +o.volume > 0 ? +o.volume : NaN,
        time: isFinite(t) ? t : Date.now(),
        src: 'upstox',
        seg: /^BSE_/.test(String(r.instrument_token || '')) ? 'BSE' : 'NSE',
        instrumentKey: String(r.instrument_token || '')
      };
    });
    return out;
  }
  function parseLtp(text, pick) {
    const out = { quotes: {}, errors: {} };
    let j = null;
    try { j = JSON.parse(String(text || '')); } catch (e) { throw new Error('Upstox sent a reply the app could not read'); }
    if (!j || j.status !== 'success' || !j.data) throw new Error('Upstox gave no data' + apiMsg(text));
    Object.keys(j.data).forEach(k => {
      const r = j.data[k] || {};
      const ys = pick(r.instrument_token, k);
      if (!ys) return;
      const price = +r.last_price;
      if (!(price > 0)) { out.errors[ys] = 'Upstox sent no price for this stock'; return; }
      out.quotes[ys] = { price: price, prevClose: +r.cp > 0 ? +r.cp : NaN, cp: +r.cp > 0 ? +r.cp : NaN, time: Date.now() };
    });
    return out;
  }

  // ---------- 6.26: the Live feed test ----------
  // One websocket to Upstox's market data feed with the token already on this device, one stock subscribed, and the
  // first binary frame is the proof. There is deliberately NO Protobuf decoding here: the question this answers is
  // "does the feed accept this token and deliver bytes", nothing more. Nothing is stored, the socket is closed before
  // the reply is shown, and every message goes through redact() like the rest of this file.
  function bx(en, hi) { return (typeof bi === 'function') ? bi(en, hi) : en; }
  function marketOpenNow() { try { return !!(typeof C !== 'undefined' && C && C.isMarketOpen && C.isMarketOpen()); } catch (e) { return false; } }
  function feedUrl() {
    if (!TOK) return Promise.reject(new Error('No Upstox token'));
    return request('/v3/feed/market-data-feed/authorize').then(t => {
      const d = (JSON.parse(t) || {}).data || {}, u = d.authorized_redirect_uri || d.authorizedRedirectUri || '';
      if (!/^wss:\/\//.test(u)) throw new Error('Upstox did not send a feed address');
      return u;
    });
  }
  function feedTest() {
    if (!TOK) return Promise.reject(new Error(hasLock() ? bx('Enter the Upstox passcode first', 'पहले Upstox पासकोड डालें') : bx('Add the Upstox Analytics Token first', 'पहले Upstox एनालिटिक्स टोकन जोड़ें')));
    if (typeof WebSocket === 'undefined') return Promise.reject(new Error(bx('This browser cannot open a websocket', 'यह ब्राउज़र websocket नहीं खोल सकता')));
    return request('/v3/feed/market-data-feed/authorize').then(txt => {
      let j = null; try { j = JSON.parse(String(txt || '')); } catch (e) { j = null; }
      const d = (j && j.data) || {};
      const uri = d.authorized_redirect_uri || d.authorizedRedirectUri || '';
      if (!/^wss:\/\//.test(uri)) throw new Error(bx('Upstox did not send a feed address', 'Upstox ने फ़ीड का पता नहीं भेजा') + apiMsg(txt));
      return feedOpen(uri);
    }, e => { const err = new Error(redact((e && e.message) || e)); err.kind = (e && e.kind) || 'net'; throw err; });
  }
  function feedOpen(uri) {
    const KEY = 'NSE_EQ|INE002A01018';   // Reliance Industries: one stock is enough to prove delivery
    return new Promise((resolve, reject) => {
      let ws = null, opened = false, frames = 0, bytes = 0, firstMs = 0, done = false;
      const t0 = Date.now();
      const live = () => { return { state: 'live', opened: true, frames: frames, bytes: bytes, ms: firstMs, text: bx('Connected and receiving · ' + frames + ' frames, ' + bytes + ' bytes, first in ' + (firstMs / 1000).toFixed(1) + ' s', 'कनेक्ट हुआ और डेटा आ रहा है · ' + frames + ' फ़्रेम, ' + bytes + ' बाइट, पहला ' + (firstMs / 1000).toFixed(1) + ' सेकंड में') }; };
      const finish = (fn, v) => { if (done) return; done = true; clearTimeout(tm); try { if (ws) ws.close(); } catch (e) { } fn(v); };
      const tm = setTimeout(() => {
        if (frames) { finish(resolve, live()); return; }
        finish(resolve, opened
          ? { state: 'silent', opened: true, frames: 0, bytes: 0, ms: Date.now() - t0, text: bx('Connected, but no data arrived in 12 seconds', 'कनेक्ट हुआ, पर 12 सेकंड में कोई डेटा नहीं आया') + (marketOpenNow() ? '' : bx(' · the market is closed, so this is expected', ' · बाज़ार बंद है, इसलिए यह अपेक्षित है')) }
          : { state: 'noopen', opened: false, frames: 0, bytes: 0, ms: Date.now() - t0, text: bx('The feed did not open in 12 seconds', 'फ़ीड 12 सेकंड में नहीं खुली') });
      }, 12000);
      try { ws = new WebSocket(uri); } catch (e) { finish(reject, new Error(bx('The browser refused the connection', 'ब्राउज़र ने कनेक्शन नहीं खोला') + ': ' + ((e && e.message) || e))); return; }
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => {
        opened = true;
        try { ws.send(new TextEncoder().encode(JSON.stringify({ guid: 'mv' + Date.now().toString(36), method: 'sub', data: { mode: 'ltpc', instrumentKeys: [KEY] } }))); } catch (e) { }
      };
      ws.onmessage = ev => {
        const d = ev && ev.data;
        if (!d || typeof d === 'string') return;   // a text frame is a notice, not market data
        if (!frames) firstMs = Date.now() - t0;
        frames++;
        bytes += (d.byteLength || d.size || 0);
        if (frames >= 3) finish(resolve, live());
      };
      ws.onerror = () => { };   // the browser hides the reason; onclose carries the code
      ws.onclose = ev => {
        const code = (ev && ev.code) || 0, why = (ev && ev.reason) || '';
        if (frames) { finish(resolve, live()); return; }
        finish(resolve, {
          state: opened ? 'silent' : 'refused', opened: opened, frames: 0, bytes: 0, ms: Date.now() - t0,
          text: opened
            ? bx('Connected, then closed before any data · code ' + code + (why ? ' (' + why + ')' : ''), 'कनेक्ट हुआ, फिर कोई डेटा आने से पहले बंद हो गया · कोड ' + code + (why ? ' (' + why + ')' : ''))
            : bx('Upstox refused the feed connection · code ' + code + (why ? ' (' + why + ')' : ' (no reason given)'), 'Upstox ने फ़ीड कनेक्शन अस्वीकार किया · कोड ' + code + (why ? ' (' + why + ')' : ' (कारण नहीं दिया)'))
        });
      };
    });
  }

  function request(path) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const to = setTimeout(() => { if (ctl) ctl.abort(); }, 15000);
    return fetch(HOST + path, {
      method: 'GET',
      headers: { 'Accept': 'application/json', 'Authorization': 'Bearer ' + TOK },
      credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
      signal: ctl ? ctl.signal : undefined
    }).then(r => {
      return r.text().then(t => {
        clearTimeout(to);
        // 7.142: Upstox checks the token before it looks at the route, so a 401 here is always about the token - but
        // "expired or revoked?" was our guess, not its answer. Its own errorCode and message are printed now, and a
        // token that does not even look like a token is named as a read failure on this device instead.
        if (r.status === 401 || r.status === 403) {
          const unreadable = !!(TOK && !looksToken(TOK));
          const e = new Error(unreadable
            ? 'The Upstox token saved on this device could not be read (it is not a token string); enter it again in Settings'
            : ('Upstox refused the token' + apiMsg(t) + ' (HTTP ' + r.status + '). Paste a new token in Settings'));
          e.kind = 'token'; e.status = r.status; e.body = String(t || '').slice(0, 300); e.unreadable = unreadable;
          throw e;
        }
        // 7.123: keep what Upstox actually said about the limit, so the reader can wait exactly as long as it asks
        if (r.status === 429) {
          const e = new Error('Upstox rate limit reached; it will retry on the next refresh'); e.kind = 'rate'; e.status = 429;
          try {
            e.retryAfter = r.headers.get('retry-after') || '';
            e.rlLimit = r.headers.get('x-ratelimit-limit') || '';
            e.rlRemaining = r.headers.get('x-ratelimit-remaining') || '';
            e.rlReset = r.headers.get('x-ratelimit-reset') || '';
            e.body = String(t || '').slice(0, 300);
          } catch (x) { }
          throw e;
        }
        if (!r.ok) { const e = new Error('Upstox HTTP ' + r.status + apiMsg(t)); e.kind = 'http'; throw e; }
        return t;
      });
    }, e => {
      clearTimeout(to);
      const err = new Error(e && e.name === 'AbortError' ? 'Upstox did not answer in time' : 'Upstox is not reachable from this browser');
      err.kind = 'net';
      throw err;
    });
  }

  // list: [{ys, key}] -> {quotes:{ys:quote}, errors:{ys:msg, __all?:msg}}
  function quotes(list) {
    const out = { quotes: {}, errors: {} };
    if (!list || !list.length) return Promise.resolve(out);
    if (!TOK) {
      out.errors.__all = hasLock() ? 'The Upstox passcode has not been entered yet' : 'No Upstox token is saved on this device';
      return Promise.resolve(out);
    }
    const byKey = {};
    const bySym = {};
    const reg = (v, ys) => { const s = String(v || '').toUpperCase().replace(/^(NSE|BSE):/, '').replace(/\.(NS|BO)$/, '').trim(); if (s && !bySym[s]) bySym[s] = ys; };
    list.forEach(x => {
      const ks = (x.keys && x.keys.length) ? x.keys : (x.key ? [x.key] : []);
      ks.forEach(k => { if (k && !byKey[k]) byKey[k] = x.ys; });
      const h = x.h || {};
      reg(h.symbol, x.ys); reg(h.bseCode, x.ys); reg(h.name, x.ys);
      // the reply can name a scrip by symbol, so learn the symbol behind each key from the app's own lists
      ks.forEach(k => {
        try {
          const li = (window.Core && Core.listedInfo) ? Core.listedInfo(String(k).split('|').pop()) : null;
          if (li) { reg(li.nse, x.ys); reg(li.bseTicker, x.ys); }
        } catch (e) { }
      });
    });
    const pick = picker(byKey, bySym);
    const keys = [];
    list.forEach(x => {
      const ks = (x.keys && x.keys.length) ? x.keys : (x.key ? [x.key] : []);
      ks.forEach(k => { if (k && keys.indexOf(k) < 0) keys.push(k); });
    });
    const chunks = [];
    for (let i = 0; i < keys.length; i += MAX_KEYS) chunks.push(keys.slice(i, i + MAX_KEYS));
    const answered = {};
    return chunks.reduce((p, ks) => {
      return p.then(() => {
        const qs = 'instrument_key=' + ks.map(encodeURIComponent).join(',');
        return Promise.all([
          request('/v3/market-quote/quotes?' + qs).then(t => { return parseQuotes(t, pick); }, e => { return { err: e }; }),
          request('/v3/market-quote/ltp?' + qs).then(t => { return parseLtp(t, pick); }, e => { return { err: e }; })
        ]).then(r => {
          const full = r[0] || {}, ltp = r[1] || {};
          const got = {};
          if (full.quotes) Object.keys(full.quotes).forEach(ys => { got[ys] = full.quotes[ys]; });
          if (ltp.quotes) Object.keys(ltp.quotes).forEach(ys => {
            const base = got[ys] || {};
            const l = ltp.quotes[ys];
            got[ys] = Object.assign({}, base, {
              price: l.price,
              prevClose: (l.prevClose > 0 ? l.prevClose : base.prevClose),
              cp: l.cp,
              time: base.time || l.time,
              src: 'upstox',
              seg: base.seg || ''
            });
          });
          Object.keys(got).forEach(ys => { out.quotes[ys] = got[ys]; answered[ys] = 1; });
          const errs = [full.err, ltp.err].filter(Boolean);
          if (errs.length) out.errors.__all = redact(errs[0].message || errs[0]);
        });
      });
    }, Promise.resolve()).then(() => {
      // 6.21: a scrip the first reply left out gets one more ask on its own, so a key that is simply absent from a
      // long batch is told apart from a scrip Upstox does not carry. Only when the batch did answer something.
      const miss = keys.filter(k => byKey[k] && !answered[byKey[k]]);
      if (!miss.length || miss.length === keys.length) return;
      const qs = 'instrument_key=' + miss.map(encodeURIComponent).join(',');
      return request('/v3/market-quote/ltp?' + qs).then(t => {
        const ltp = parseLtp(t, pick);
        Object.keys(ltp.quotes).forEach(ys => { out.quotes[ys] = Object.assign({}, out.quotes[ys] || {}, ltp.quotes[ys], { src: 'upstox' }); answered[ys] = 1; });
      }, () => { });
    }).then(() => {
      // every stock the app asked about that came back empty gets a reason, so the app can say it per holding
      list.forEach(x => {
        if (out.quotes[x.ys] || out.errors[x.ys]) return;
        const ks = (x.keys && x.keys.length) ? x.keys : (x.key ? [x.key] : []);
        if (!ks.length) { out.errors[x.ys] = whyNoKey(x.h) || 'Upstox: no instrument key for this holding'; return; }
        out.errors[x.ys] = 'No quote for ' + String(ks[0]).split('|').pop() + ' on NSE or BSE (delisted, renamed, or not an equity)';
      });
      LAST.t = Date.now(); LAST.ok = Object.keys(out.quotes).length; LAST.fail = list.length - LAST.ok; LAST.err = out.errors.__all || '';
      return out;
    });
  }

  // "Test" in Settings: one known stock, so a bad token is told apart from a bad symbol
  function test() {
    if (!TOK) return Promise.reject(new Error(hasLock() ? 'Enter the Upstox passcode first' : 'Add the Upstox Analytics Token first'));
    const key = 'NSE_EQ|INE002A01018';   // Reliance Industries
    return request('/v3/market-quote/ltp?instrument_key=' + encodeURIComponent(key)).then(t => {
      const j = JSON.parse(t);
      const row = j && j.data && j.data['NSE_EQ:RELIANCE'];
      if (!row || !(+row.last_price > 0)) throw new Error('Upstox answered, but without a Reliance price');
      return { price: +row.last_price, prevClose: +row.cp, text: 'Upstox is working · RELIANCE ' + (+row.last_price).toFixed(2) + (row.cp > 0 ? ' (previous close ' + (+row.cp).toFixed(2) + ')' : '') };
    }, e => { throw new Error(redact(e.message || e)); });
  }

  // ---------- screens ----------
  // setup: the token and the passcode in one place, at the moment he pastes it
  function promptSetup(token) {
    openSheet(bi('Upstox token', 'Upstox टोकन'), body => {
      let x = '<p class="hint">In Upstox: <b>account.upstox.com/developer/apps</b> → <b>Analytics</b> tab → <b>Generate Token</b> → copy the full token. Read-only, free, valid for one year, and it can only read prices.</p>';
      if (!token) x += fld('Analytics Token', `<div class="pass-wrap"><input id="uxTok" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="paste the token here"><button type="button" class="peek" data-peek="uxTok">Show</button></div>`);
      x += fld(bi('Passcode (6+ characters)', 'पासकोड (6 या ज़्यादा अक्षर)'), `<div class="pass-wrap"><input id="uxPass" type="password" autocomplete="new-password" autocapitalize="off" spellcheck="false"><button type="button" class="peek" data-peek="uxPass">Show</button></div>`);
      x += fld(bi('Passcode again', 'पासकोड दोबारा'), `<div class="pass-wrap"><input id="uxPass2" type="password" autocomplete="new-password" autocapitalize="off" spellcheck="false"><button type="button" class="peek" data-peek="uxPass2">Show</button></div>`);
      x += '<p class="hint">' + bi('The token is encrypted on this device with your passcode. It stays on this device only: not in a backup, a sync, an export, a log or a message, and not on your other phone or laptop. If you forget the passcode the token cannot be recovered: you will paste it again. Clearing this site\'s data removes it too.', 'टोकन इस डिवाइस पर आपके पासकोड से एन्क्रिप्ट होकर रहता है। यह सिर्फ़ इसी डिवाइस पर रहता है: बैकअप, सिंक, एक्सपोर्ट, लॉग या किसी संदेश में नहीं जाता, और आपके दूसरे फ़ोन या लैपटॉप पर नहीं जाता। पासकोड भूल गए तो टोकन वापस नहीं आ सकता: उसे दोबारा डालना होगा। साइट का डेटा साफ़ करने पर भी यह मिट जाता है।') + '</p>';
      x += '<button class="btn block mt" id="uxSave" type="button">' + bi('Save token', 'टोकन सहेजें') + '</button><div class="pre-out" id="uxOut" hidden></div>';
      body.innerHTML = x;
      $$('[data-peek]', body).forEach(b => { b.onclick = () => { const i = $('#' + b.getAttribute('data-peek'), body); i.type = i.type === 'password' ? 'text' : 'password'; b.textContent = i.type === 'password' ? 'Show' : 'Hide'; }; });
      $('#uxSave', body).onclick = () => {
        const out = $('#uxOut', body);
        const tk = token || $('#uxTok', body).value;
        const p1 = $('#uxPass', body).value, p2 = $('#uxPass2', body).value;
        if (String(p1).length < 6) { out.hidden = false; out.textContent = bi('Use a passcode of at least 6 characters', 'पासकोड कम से कम 6 अक्षरों का रखें'); return; }
        if (p1 !== p2) { out.hidden = false; out.textContent = bi('The two passcodes are not the same', 'दोनों पासकोड एक जैसे नहीं हैं'); return; }
        saveToken(tk, p1).then(() => {
          if ($('#uxTok', body)) $('#uxTok', body).value = '';
          $('#uxPass', body).value = ''; $('#uxPass2', body).value = '';
          closeTop(); toast(bi('Upstox token saved (encrypted)', 'Upstox टोकन सहेजा गया (एन्क्रिप्टेड)')); render(true);
          test().then(r => { toast(redact(r.text)); refreshAll({ force: true }); }, e => { toast(bi('Saved, but the test failed: ', 'सहेजा गया, पर जाँच नहीं चली: ') + redact((e && e.message) || e)); });
          offerBio();
        }, e => { out.hidden = false; out.textContent = redact((e && e.message) || e); });
      };
    });
  }
  // after the token is saved, offer face / fingerprint unlock when the device offers it
  function offerBio() {
    if (!bioSupported() || bioOn()) return;
    bioAvailable().then(ok => {
      if (!ok) return;
      confirmBox(bi('Use face or fingerprint to open the token from now on? The passcode stays as the backup.', 'आगे टोकन खोलने के लिए चेहरा या फ़िंगरप्रिंट इस्तेमाल करें? पासकोड बैकअप के तौर पर रहेगा।'), () => {
        bioEnrol().then(r => { toast(r.prf ? bi('Face / fingerprint unlock is on', 'चेहरा / फ़िंगरप्रिंट अनलॉक चालू है') : bi('Fingerprint unlock is on (passcode key on this device)', 'फ़िंगरप्रिंट अनलॉक चालू है (पासकोड की चाबी इसी डिवाइस पर)')); render(true); },
          e => { toast(redact((e && e.message) || e)); });
      });
    });
  }
  // the door, once per app open: fingerprint / face when it is on, passcode always underneath
  function promptUnlock(after) {
    const useBio = bioOn();
    openSheet(bi(useBio ? 'Unlock Upstox prices' : 'Upstox passcode', useBio ? 'Upstox भाव खोलें' : 'Upstox पासकोड'), body => {
      let x = '<p class="hint">' + (useBio
        ? bi('The Upstox token on this device is encrypted. Use your fingerprint / face, or the passcode as the backup.', 'इस डिवाइस पर Upstox टोकन एन्क्रिप्ट है। फ़िंगरप्रिंट / चेहरा इस्तेमाल करें, या बैकअप के लिए पासकोड डालें।')
        : bi('The Upstox token on this device is encrypted with your passcode. Enter it to price stocks from Upstox. Without it, prices come from the public route and every row says which source it used.', 'इस डिवाइस पर Upstox टोकन आपके पासकोड से एन्क्रिप्ट है। Upstox से भाव लेने के लिए पासकोड डालें। इसके बिना भाव सार्वजनिक रूट से आते हैं और हर पंक्ति बताती है कि भाव किस स्रोत से आया।')) + '</p>';
      if (useBio) x += '<button class="btn block" id="uxBio" type="button">' + bi('Use fingerprint / face', 'फ़िंगरप्रिंट / चेहरा इस्तेमाल करें') + '</button>';
      x += fld(bi('Passcode', 'पासकोड'), `<div class="pass-wrap"><input id="uxUnlock" type="password" autocomplete="off" autocapitalize="off" spellcheck="false"><button type="button" class="peek" data-peek="uxUnlock">Show</button></div>`);
      x += '<button class="btn block mt" id="uxGo" type="button">' + bi('Unlock prices', 'भाव खोलें') + '</button>';
      x += '<button class="btn ghost block mt" id="uxReset" type="button">' + bi('Paste the token again', 'टोकन दोबारा डालें') + '</button>';
      x += '<div class="pre-out" id="uxErr" hidden></div>';
      body.innerHTML = x;
      if ($('#uxBio', body)) $('#uxBio', body).onclick = () => {
        const err = $('#uxErr', body);
        err.hidden = true;
        bioUnlock().then(() => {
          closeTop(); toast(bi('Upstox prices unlocked', 'Upstox भाव खुल गए')); render(true);
          if (typeof refreshAll === 'function') refreshAll({ force: true });
          if (after) after();
        }, e => { err.hidden = false; err.textContent = redact((e && e.message) || e); });
      };
      $$('[data-peek]', body).forEach(b => { b.onclick = () => { const i = $('#' + b.getAttribute('data-peek'), body); i.type = i.type === 'password' ? 'text' : 'password'; b.textContent = i.type === 'password' ? 'Show' : 'Hide'; }; });
      const go = () => {
        const err = $('#uxErr', body);
        unlock($('#uxUnlock', body).value).then(() => {
          closeTop(); toast(bi('Upstox prices unlocked', 'Upstox भाव खुल गए'));
          render(true);
          if (typeof refreshAll === 'function') refreshAll({ force: true });
          if (after) after();
        }, e => { err.hidden = false; err.textContent = e.message; $('#uxUnlock', body).value = ''; });
      };
      $('#uxGo', body).onclick = go;
      $('#uxUnlock', body).onkeydown = e => { if (e.key === 'Enter') go(); };
      if (useBio && $('#uxBio', body)) setTimeout(() => { const b = $('#uxBio', body); if (b && document.body.contains(b)) b.click(); }, 450);
      $('#uxReset', body).onclick = () => {
        confirmBox(bi('Forget the saved Upstox token on this device? You will paste it again and set a new passcode.', 'इस डिवाइस पर सहेजा Upstox टोकन भुला दें? टोकन दोबारा डालना होगा और नया पासकोड रखना होगा।'), () => {
          clearToken(); closeTop(); render(true); toast(bi('Token cleared', 'टोकन हटा दिया')); promptSetup();
        });
      };
    });
  }
  // change the passcode (needs the current one)
  function promptChange() {
    openSheet(bi('Change the token passcode', 'टोकन का पासकोड बदलें'), body => {
      let x = '';
      if (!TOK) x += fld(bi('Current passcode', 'मौजूदा पासकोड'), `<div class="pass-wrap"><input id="uxOld" type="password" autocomplete="off" autocapitalize="off" spellcheck="false"><button type="button" class="peek" data-peek="uxOld">Show</button></div>`);
      x += fld(bi('New passcode (6+ characters)', 'नया पासकोड (6 या ज़्यादा अक्षर)'), `<div class="pass-wrap"><input id="uxNew" type="password" autocomplete="new-password" autocapitalize="off" spellcheck="false"><button type="button" class="peek" data-peek="uxNew">Show</button></div>`);
      x += fld(bi('New passcode again', 'नया पासकोड दोबारा'), `<div class="pass-wrap"><input id="uxNew2" type="password" autocomplete="new-password" autocapitalize="off" spellcheck="false"><button type="button" class="peek" data-peek="uxNew2">Show</button></div>`);
      x += '<button class="btn block mt" id="uxChg" type="button">' + bi('Save new passcode', 'नया पासकोड सहेजें') + '</button><div class="pre-out" id="uxChgOut" hidden></div>';
      body.innerHTML = x;
      $$('[data-peek]', body).forEach(b => { b.onclick = () => { const i = $('#' + b.getAttribute('data-peek'), body); i.type = i.type === 'password' ? 'text' : 'password'; b.textContent = i.type === 'password' ? 'Show' : 'Hide'; }; });
      $('#uxChg', body).onclick = () => {
        const out = $('#uxChgOut', body);
        const n1 = $('#uxNew', body).value, n2 = $('#uxNew2', body).value;
        if (String(n1).length < 6) { out.hidden = false; out.textContent = bi('Use a passcode of at least 6 characters', 'पासकोड कम से कम 6 अक्षरों का रखें'); return; }
        if (n1 !== n2) { out.hidden = false; out.textContent = bi('The two passcodes are not the same', 'दोनों पासकोड एक जैसे नहीं हैं'); return; }
        const oldPass = $('#uxOld', body) ? $('#uxOld', body).value : '';
        const step = TOK ? Promise.resolve(true) : unlock(oldPass);
        step.then(() => saveToken(TOK, n1)).then(() => { closeTop(); toast(bi('Passcode changed', 'पासकोड बदल गया')); render(true); }, e => { out.hidden = false; out.textContent = redact((e && e.message) || e); });
      };
    });
  }

  // at app open: use this tab's key, otherwise ask for the passcode (never gates an app with no token)
  function boot(opts) {
    if (!hasLock()) { TOK = null; return Promise.resolve(false); }
    return resume().then(ok => {
      if (ok) { try { lockNudge(); } catch (e) { } render(true); return true; }
      // 7.42: no second password on app open. A reload in the same tab still resumes silently just above; a new
      // open leaves the token locked and the app runs on NSE / BSE / Yahoo prices until he taps Unlock himself.
      if (opts && opts.ask) {
        let tries = 0;
        const ask = () => {
          if (!hasLock()) return;
          if (typeof appLocked !== 'undefined' && appLocked) { if (tries++ < 15) setTimeout(ask, 2000); return; }
          if (sheetStack && sheetStack.length) { if (tries++ < 15) setTimeout(ask, 2000); return; }
          promptUnlock();
        };
        setTimeout(ask, 1200);
      }
      try { lockNudge(); } catch (e) { }
      render(true);
      return false;
    });
  }

  // a locked app forgets the token at once when the vault locks (it is only ever held in memory)
  try { if (window.Secure && window.Secure.vault && window.Secure.vault.onChange) window.Secure.vault.onChange(open => { if (!open) TOK = null; }); } catch (e) { }

  // 6.30: Company Fundamentals, free with the same Analytics Token. GET only, same redaction, same error kinds.
  // ISIN in the path, never a token in a URL. Used by the Screener screen.
  function fundamentals(isin, what) {
    const id = String(isin || '').toUpperCase();
    if (!/^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(id)) return Promise.reject(Object.assign(new Error('Not an ISIN'), { kind: 'isin' }));
    if (!TOK) return Promise.reject(Object.assign(new Error('No token in this app open'), { kind: 'token' }));
    const WHAT = { 'income-statement': '/income-statement?type=consolidated&time_period=yearly&fs=true', 'income-statement-q': '/income-statement?type=consolidated&time_period=quarterly', 'balance-sheet': '/balance-sheet?type=consolidated&fs=true', 'cash-flow': '/cash-flow?type=consolidated', 'key-ratios': '/key-ratios', 'share-holdings': '/share-holdings', 'profile': '/profile' };
    if (!WHAT[what]) return Promise.reject(Object.assign(new Error('Unknown fundamentals endpoint'), { kind: 'arg' }));
    return request('/v2/fundamentals/' + encodeURIComponent(id) + WHAT[what]).then(t => {
      let j = null; try { j = JSON.parse(t); } catch (e) { j = null; }
      if (!j || j.status !== 'success' || !j.data) { const e = new Error('Upstox returned no fundamentals for this ISIN'); e.kind = 'empty'; throw e; }
      return j.data;
    });
  }

  // 6.34: the exchange's own minute bars for today (Intraday Candle V3). One instrument per request, so the movers
  // strip asks only for the holdings on the screen, once per app open, and never on a refresh cycle.
  // [[timeMs, close], ...] oldest first. The close is index 4 of [ts, o, h, l, c, v, oi].
  const BAD_CANDLE_KEYS = {};
  const BAD_CANDLE_TTL = 12 * 3600000;
  function candles(key) {
    if (!TOK) { const e = new Error(hasLock() ? 'The Upstox passcode has not been entered yet' : 'No Upstox token is saved on this device'); e.kind = 'token'; return Promise.reject(e); }
    if (!key) { const e = new Error('No instrument key for this stock'); e.kind = 'key'; return Promise.reject(e); }
    if (BAD_CANDLE_KEYS[key] && Date.now() - BAD_CANDLE_KEYS[key] < BAD_CANDLE_TTL) {
      const e = new Error('Upstox has no intraday data for this stock'); e.kind = 'http'; e.status = 400; return Promise.reject(e);
    }
    return request('/v3/historical-candle/intraday/' + encodeURIComponent(key) + '/minutes/1').then(t => {
      let j = null; try { j = JSON.parse(t); } catch (e) { j = null; }
      const rows = (j && j.data && j.data.candles) || [];
      return rows.map(r => { return [+new Date(r[0]).getTime(), +r[4]]; })
        .filter(x => { return x[0] > 0 && x[1] > 0; })
        .sort((a, b) => { return a[0] - b[0]; });
    }).catch(e => {
      if (e && (e.status === 400 || e.status === 404)) BAD_CANDLE_KEYS[key] = Date.now();
      throw e;
    });
  }

  // 7.138: a 400/404 on one segment's key is not the end of the story. A scrip Upstox lists only on BSE (or only on
  // NSE) answers 400 for the other segment's key, so both keys are tried before the stock is called unpriced. When
  // both are refused the error says so (kind 'nocandle') and the caller shows a dash with that reason, not an empty gap.
  function candlesFor(keys) {
    const list = (Array.isArray(keys) ? keys : [keys]).filter(Boolean);
    if (!TOK) { const e = new Error(hasLock() ? 'The Upstox passcode has not been entered yet' : 'No Upstox token is saved on this device'); e.kind = 'token'; return Promise.reject(e); }
    if (!list.length) { const e = new Error('No instrument key for this stock'); e.kind = 'key'; return Promise.reject(e); }
    let i = 0;
    const step = () => {
      const k = list[i++];
      return candles(k).catch(e => {
        const tryNext = (e && (e.kind === 'http' || e.kind === 'key')) && i < list.length;
        if (tryNext) return step();
        if (e && (e.kind === 'http' || e.kind === 'key')) { const n = new Error('Upstox has no intraday data for this stock'); n.kind = 'nocandle'; n.status = e.status; throw n; }
        throw e;
      });
    };
    return step();
  }

  window.Upstox = {
    host: HOST,
    candles: candles,
    candlesFor: candlesFor,
    hasToken: hasToken,
    saved: hasLock,
    locked: locked,
    ready: ready,
    unlock: unlock,
    saveToken: saveToken,
    clearToken: clearToken,
    changePass: changePass,
    resume: resume,
    boot: boot,
    forget: forget,
    redact: redact,
    isinOf: isinOf,
    keyFor: keyFor,
    keysFor: keysFor,
    whyNoKey: whyNoKey,
    quotes: quotes,
    fundamentals: fundamentals,
    test: test,
    feedTest: feedTest,
    feedUrl: feedUrl,
    bioSupported: bioSupported,
    bioAvailable: bioAvailable,
    bioOn: bioOn,
    bioPrf: () => { const b = bioRec(); return !!(b && b.prf); },
    bioEnrol: bioEnrol,
    bioOff: bioOff,
    bioUnlock: bioUnlock,
    promptSetup: promptSetup,
    promptUnlock: promptUnlock,
    lockNudge: lockNudge,
    nudgeSeen: nudgeSeen,
    unlock: unlock,
    hasLock: hasLock,
    promptChange: promptChange,
    last: () => Object.assign({}, LAST)
  };
}))();
