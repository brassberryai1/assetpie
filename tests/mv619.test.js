/* node tests/mv619.test.js - 6.19: prices from the Upstox Analytics Token.
 * Amit's rules (Dec 9, 2026): the token is his key. It is encrypted at rest behind a passcode he sets (PBKDF2-SHA256 +
 * AES-GCM, its own storage key outside the settings blob), face / fingerprint can open it, the passcode is never stored,
 * a wrong passcode says the same thing every time and keeps the ciphertext, a missing price is said out loud per holding,
 * and the source order lives in one place. The functional tests run the real adapter in Node with a stub localStorage and
 * Node's WebCrypto, so the encryption, the wrong-passcode path and a storage dump are actually exercised, not just grepped. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
var pending = [];
function checkAsync(name, fn) {
  var p = fn().then(function () { console.log('ok   ' + name); }, function (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); });
  pending.push(p);
  return p;
}
var src = rd('js/app/market/upstox.js'), px = rd('js/app/market/prices.js'), set = rd('js/app/system/settings.js');
var TOKEN = 'TESTTOKEN0123456789abcdefghij', PASS = 'passcode-1234';

function makeStore() {
  var m = new Map();
  return {
    getItem: function (k) { return m.has(k) ? m.get(k) : null; },
    setItem: function (k, v) { m.set(k, String(v)); },
    removeItem: function (k) { m.delete(k); },
    dump: function () { return Array.from(m.entries()); }
  };
}
var QUOTES = { status: 'success', data: { 'NSE_EQ:RELIANCE': {
  ohlc: { open: 1327, high: 1335.5, low: 1320.1, close: 1327.1, volume: 1234567, ts: 1796810000000 },
  last_price: 1324.9, instrument_token: 'NSE_EQ|INE002A01018', symbol: 'RELIANCE', timestamp: '2026-12-09T15:29:01.099+05:30' } } };
var LTP = { status: 'success', data: { 'NSE_EQ:RELIANCE': { last_price: 1324.9, instrument_token: 'NSE_EQ|INE002A01018', ltq: 75, volume: 170325, cp: 1327.1 } } };
function loadUpstox(opts) {
  opts = opts || {};
  var store = opts.store || makeStore(), sess = opts.sess || makeStore();
  var win = {
    crypto: globalThis.crypto,
    localStorage: store,
    sessionStorage: sess,
    Core: { listedInfo: function () { return null; } },
    Secure: opts.Secure || { vault: { onChange: function () { } }, bio: { supported: function () { return Promise.resolve(false); }, info: function () { return null; } } }
  };
  var calls = [];
  function fetchStub(url, init) {
    calls.push({ url: url, init: init });
    if (opts.status && opts.status !== 200) {
      return Promise.resolve({ ok: false, status: opts.status, text: function () { return Promise.resolve(JSON.stringify({ status: 'error', errors: [{ errorCode: 'UDAPI100050', message: 'Invalid token used to access API' }] })); } });
    }
    var body = /\/quotes\?/.test(url) ? QUOTES : LTP;
    return Promise.resolve({ ok: true, status: 200, text: function () { return Promise.resolve(JSON.stringify(body)); } });
  }
  new Function('window', 'fetch', src)(win, fetchStub);
  win.Upstox.calls = calls;
  win.Upstox.store = store;
  win.Upstox.sess = sess;
  return win.Upstox;
}

checkAsync('the token is stored as ciphertext only: salt, IV and ct, never the token or the passcode', function () {
  var U = loadUpstox();
  return U.saveToken(TOKEN, PASS).then(function () {
    var raw = U.store.getItem('fp_upstox_lock_v1');
    assert.ok(raw, 'a record was written');
    var rec = JSON.parse(raw);
    assert.strictEqual(rec.v, 1);
    assert.strictEqual(rec.kdf, 'PBKDF2-SHA256');
    assert.strictEqual(rec.iter, 600000);
    assert.ok(rec.salt && rec.iv && rec.ct, 'salt, iv and ciphertext');
    assert.strictEqual(raw.indexOf(TOKEN), -1, 'token in the stored record');
    assert.strictEqual(raw.indexOf(PASS), -1, 'passcode in the stored record');
    assert.strictEqual(U.hasToken(), true, 'usable in memory right after saving');
    U.store.dump().concat(U.sess.dump()).forEach(function (kv) {
      assert.strictEqual(String(kv[1]).indexOf(TOKEN), -1, 'token readable in ' + kv[0]);
      assert.strictEqual(String(kv[1]).indexOf(PASS), -1, 'passcode readable in ' + kv[0]);
    });
  });
});

checkAsync('a wrong passcode gives the same message every time and keeps the ciphertext', function () {
  var U = loadUpstox();
  var before = '';
  return U.saveToken(TOKEN, PASS).then(function () {
    before = U.store.getItem('fp_upstox_lock_v1');
    U.forget();
    return U.unlock('wrong-pass').then(function () { throw new Error('a wrong passcode was accepted'); }, function (e1) {
      return U.unlock('another-wrong').then(function () { throw new Error('a wrong passcode was accepted'); }, function (e2) {
        assert.strictEqual(e1.message, e2.message, 'same message each time');
        assert.strictEqual(e1.message, 'That passcode is not right');
        assert.strictEqual(U.store.getItem('fp_upstox_lock_v1'), before, 'ciphertext untouched');
        assert.strictEqual(U.hasToken(), false);
      });
    });
  });
});

checkAsync('the right passcode opens it, and a new passcode re-encrypts it', function () {
  var U = loadUpstox();
  var first = '';
  return U.saveToken(TOKEN, PASS).then(function () {
    first = U.store.getItem('fp_upstox_lock_v1');
    U.forget();
    return U.unlock(PASS);
  }).then(function () {
    assert.strictEqual(U.hasToken(), true);
    return U.changePass(PASS, 'second-pass-99');
  }).then(function () {
    var second = U.store.getItem('fp_upstox_lock_v1');
    assert.notStrictEqual(second, first, 'a new salt and IV were used');
    U.forget();
    return U.unlock(PASS).then(function () { throw new Error('the old passcode still works'); }, function () { return U.unlock('second-pass-99'); });
  }).then(function () { assert.strictEqual(U.hasToken(), true); });
});

checkAsync('clearing the token removes the ciphertext, and no token means no gate', function () {
  var U = loadUpstox();
  return U.saveToken(TOKEN, PASS).then(function () {
    U.clearToken();
    assert.strictEqual(U.store.getItem('fp_upstox_lock_v1'), null, 'record removed');
    assert.strictEqual(U.hasToken(), false);
    return U.boot();
  }).then(function (asked) { assert.strictEqual(asked, false, 'boot asks nothing when no token is stored'); });
});

checkAsync('a cleared storage comes up token-less instead of erroring', function () {
  var U = loadUpstox();
  return U.boot().then(function () {
    assert.strictEqual(U.hasToken(), false);
    assert.strictEqual(U.locked(), false, 'not locked: there is nothing to unlock');
    return U.quotes([{ ys: 'RELIANCE.NS', key: 'NSE_EQ|INE002A01018' }]);
  }).then(function (r) {
    assert.ok(/No Upstox token/.test(r.errors.__all), 'says there is no token: ' + r.errors.__all);
    assert.strictEqual(Object.keys(r.quotes).length, 0, 'no invented price');
  });
});

checkAsync('a locked token makes no request and says so', function () {
  var U = loadUpstox();
  return U.saveToken(TOKEN, PASS).then(function () { U.forget(); return U.quotes([{ ys: 'RELIANCE.NS', key: 'NSE_EQ|INE002A01018' }]); })
    .then(function (r) {
      assert.strictEqual(Object.keys(r.quotes).length, 0);
      assert.ok(/passcode has not been entered/.test(r.errors.__all), r.errors.__all);
      assert.strictEqual(U.calls.length, 0, 'no request without the passcode');
    });
});

checkAsync('a documented reply becomes an app quote: price, previous close, day range, time, source', function () {
  var U = loadUpstox();
  return U.saveToken(TOKEN, PASS).then(function () { return U.quotes([{ ys: 'RELIANCE.NS', key: 'NSE_EQ|INE002A01018' }]); }).then(function (r) {
    var q = r.quotes['RELIANCE.NS'];
    assert.strictEqual(q.price, 1324.9);
    assert.strictEqual(q.prevClose, 1327.1);
    assert.strictEqual(q.dayHigh, 1335.5);
    assert.strictEqual(q.src, 'upstox');
    assert.strictEqual(q.seg, 'NSE');
    assert.strictEqual(new Date(q.time).getUTCFullYear(), 2026);
  });
});

checkAsync('the token is sent in the header only, never in the URL', function () {
  var U = loadUpstox();
  return U.saveToken(TOKEN, PASS).then(function () { return U.quotes([{ ys: 'RELIANCE.NS', key: 'NSE_EQ|INE002A01018' }]); }).then(function () {
    U.calls.forEach(function (c) {
      assert.strictEqual(c.url.indexOf(TOKEN), -1, 'token in URL');
      assert.strictEqual(c.url.indexOf('token'), -1, 'token parameter');
      assert.strictEqual(c.init.headers.Authorization, 'Bearer ' + TOKEN);
      assert.strictEqual(c.init.cache, 'no-store');
    });
  });
});

checkAsync('a rejected token is reported without the token in the message', function () {
  var U = loadUpstox({ status: 401 });
  return U.saveToken(TOKEN, PASS).then(function () { return U.quotes([{ ys: 'RELIANCE.NS', key: 'NSE_EQ|INE002A01018' }]); }).then(function (r) {
    var msg = r.errors.__all || '';
    assert.ok(/did not accept the token|could not be read/.test(msg), msg);
    assert.strictEqual(msg.indexOf(TOKEN), -1, 'token leaked');
  });
});

check('index.html loads the adapter, and the service worker precaches it', function () {
  assert.ok(/<script src="js\/app\/market\/upstox\.js"(?:\s+defer)?><\/script>/.test(rd('index.html')));
  assert.ok(rd('sw.js').indexOf("'js/app/market/upstox.js'") > 0);
});

check('the source order lives in one place, Upstox first with the public route as fallback', function () {
  assert.strictEqual((px.match(/var PRICE_SOURCE_ORDER/g) || []).length, 1);
  assert.ok(/var PRICE_SOURCE_ORDER = \['upstox', 'yahoo'\];/.test(px));
  assert.ok(px.indexOf('refreshUpstox(opts.force, syms)') > 0);
  assert.ok(/priced\.indexOf\(s\) < 0/.test(px));
  assert.ok(rd('js/core.js').indexOf("priceSource: 'auto'") > 0);
  assert.ok(set.indexOf('id="pxSrc"') > 0);
});

check('Upstox is called on the v3 market-quote APIs, never the retired v2 ones', function () {
  assert.ok(src.indexOf("'/v3/market-quote/quotes?") > 0 && src.indexOf("'/v3/market-quote/ltp?") > 0);
  // 6.30: Upstox publishes the company-fundamentals suite only under /v2/fundamentals/..., so the rule is about the
  // retired v2 MARKET-QUOTE paths, not every /v2/ path.
  assert.strictEqual(src.indexOf('/v2/market-quote'), -1, 'no retired v2 market-quote call');
  assert.strictEqual(src.indexOf('/v2/quote'), -1, 'no retired v2 quote call');
  assert.strictEqual(src.indexOf('/v2/'), src.indexOf('/v2/fundamentals/'), 'the only v2 path is the fundamentals suite');
  assert.ok(/'Authorization': 'Bearer ' \+ TOK/.test(src));
});

check('stocks are keyed by ISIN, which survives renames and demergers', function () {
  var U = loadUpstox();
  assert.strictEqual(U.keyFor({ isin: 'INE002A01018', exchange: 'NSE' }), 'NSE_EQ|INE002A01018');
  assert.strictEqual(U.keyFor({ isin: 'ine002a01018', exchange: 'BSE' }), 'BSE_EQ|INE002A01018');
  assert.strictEqual(U.keyFor({ symbol: 'RELIANCE' }), '', 'no ISIN, no guessed key');
});

check('the passcode is never stored, and the ciphertext lives outside the settings blob', function () {
  assert.strictEqual(/localStorage\.setItem\([^)]*pass/i.test(src), false, 'a passcode is written to storage');
  assert.strictEqual(/S\.settings\.upstox|settings\.upstoxToken|upstoxToken/.test(src + set + px), false, 'the token is in the app settings');
  assert.strictEqual(/fp_upstox_lock_v1/.test(set) || /fp_upstox_lock_v1/.test(px), false, 'only the adapter touches the record');
  assert.ok(/state: selection \? selection\.state : S/.test(set), 'backup carries the app state');
  assert.strictEqual(/fp_upstox/.test(set.slice(set.indexOf('function buildBackupObj'), set.indexOf('function buildBackupObj') + 3000)), false, 'no token record in the backup object');
  assert.strictEqual(/Object\.keys\(localStorage\)|localStorage\.key\(/.test(src), false, 'the adapter never walks localStorage');
});

check('nothing is logged, and no error message carries the token', function () {
  assert.strictEqual(/\bconsole\.(log|warn|error|info|debug|trace)\s*\(/.test(src), false, 'console output');
  (src.match(/throw new Error\([^)]*\)/g) || []).forEach(function (t) { assert.strictEqual(t.indexOf('TOK'), -1, t); });
  assert.ok(/function redact\(s\)/.test(src) && /split\(TOK\)\.join\('••••'\)/.test(src), 'redaction');
});

check('face / fingerprint is a platform authenticator with a required user check, feature-detected', function () {
  var sec = rd('js/secure.js');
  assert.ok(/authenticatorAttachment: 'platform'/.test(sec), 'platform authenticator');
  assert.ok(/userVerification: 'required'/.test(sec), 'user verification required');
  assert.ok(/PublicKeyCredential\.isUserVerifyingPlatformAuthenticatorAvailable/.test(sec), 'availability is asked, not assumed');
  assert.ok(/function bioSupported\(\)/.test(src) && /isSecureContext/.test(src), 'feature detection in the adapter');
  assert.ok(/if \(!bioSupported\(\) \|\| bioOn\(\)\) return;/.test(src), 'offered only when available');
});

check('PRF releases the token, and the passcode key is only the fallback', function () {
  assert.ok(/Secure\.bio\.verify\(\{ prfSalt: salt \}\)/.test(src), 'PRF salt sent to the authenticator');
  assert.ok(/if \(!r \|\| !r\.prf\) throw new Error\('This device cannot release a key from the fingerprint'\)/.test(src), 'no PRF, no claim');
  assert.ok(/info: enc\('marketview-upstox-token-v1'\)/.test(src), 'HKDF domain separation');
  assert.ok(/if \(pb\) \{/.test(src) && /keyLoad\(\)/.test(src), 'fallback path uses the on-device key');
  assert.ok(/function keyPersist\(\) \{ const b = bioRec\(\); return !!\(b && !b\.prf\); \}/.test(src), 'the key stays only for the fallback');
});

check('the passcode always stays available under the biometric door', function () {
  assert.ok(/id="uxUnlock"/.test(src), 'passcode field on the unlock screen');
  assert.ok(/id="uxBio"/.test(src), 'biometric button');
  assert.ok(/id="uxReset"/.test(src), 'reset route');
  assert.ok(/function unlock\(pass\)/.test(src), 'passcode unlock');
  assert.ok(/Fingerprint \/ face was not verified; use the passcode/.test(src), 'a failed biometric points at the passcode');
});

check('the reset is labelled in the app language, never Roman Hindi', function () {
  assert.ok(/bi\('Paste the token again', 'टोकन दोबारा डालें'\)/.test(src), 'reset label');
  var hits = src.match(/bi\('[^']*', '[^']*'\)/g) || [];
  assert.ok(hits.length >= 8, 'bilingual strings: ' + hits.length);
  hits.forEach(function (h) {
    var hi = h.slice(h.indexOf("', '") + 4, h.lastIndexOf("')"));
    assert.ok(/[\u0900-\u097F]/.test(hi), 'Hindi side must be Devanagari: ' + h);
  });
});

check('a stock with no price says so, and an older price is never shown as today\'s', function () {
  assert.ok(/function noPrice\(ys, why\)/.test(px));
  assert.ok(/noPrice\(x\.ys, reason\)/.test(px) || /noPrice\(x\.ys, why/.test(px), 'a missing price is recorded per holding with a reason');
  assert.ok(/noPrice\(s, 'Yahoo gave no price/.test(px));
  assert.ok(/function gotPrice\(ys\)/.test(px));
  var stamp = px.slice(px.indexOf('function priceStamp('), px.indexOf('function priceStamp(') + 2400);
  assert.ok(/bi\('No price today', 'आज भाव नहीं आया'\)/.test(stamp));
  assert.ok(/bi\('not today', 'आज का नहीं'\)/.test(stamp) || /close of/.test(px));
  assert.ok(/istDayKey\(q\.time\) === istDayKey\(Date\.now\(\)\)/.test(stamp));
  assert.ok(/pxAge\(q\.time\)/.test(stamp), '6.26: every price carries its age');
  assert.ok(/bi\('Old price', 'पुराना भाव'\)/.test(stamp), 'and an old one says so in both languages');
  assert.ok(rd('js/app/portfolio/holdings.js').indexOf('priceStamp(CACHE.quotes[ysPx], ysPx)') > 0);
  assert.ok(rd('js/app/portfolio/detail.js').indexOf('priceStamp(q, ys)') > 0);
});

check('version sync', function () {
  var v = JSON.parse(rd('version.json'));
  assert.ok(v.version && /^\d+\.\d+/.test(v.version), 'version.json version');
  assert.strictEqual(v.history[0].version, v.version);
  assert.ok(rd('js/app.js').indexOf("var APP_VERSION = '" + v.version + "'") > 0);
  assert.ok(rd('sw.js').indexOf("var VERSION = 'b2-web-v" + v.version + "'") > 0);
});

Promise.all(pending).then(function () { return new Promise(function (r) { setTimeout(r, 50); }); }).then(function () {
  console.log(fails ? ('\n' + fails + ' failed') : '\nall passed');
  process.exit(fails ? 1 : 0);
});
