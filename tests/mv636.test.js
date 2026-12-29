/* node tests/mv636.test.js - 6.36: CSP meta tag, sandboxed PDF preview iframe,
 * lock-screen attempt cool-down, self-contained stock-list test, and version 6.36 sync.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const rd = rel => fs.readFileSync(path.join(root, rel), 'utf8');

let n = 0, bad = 0;
function check(name, fn) {
  n++;
  try {
    fn();
    console.log('ok   ' + name);
  } catch (e) {
    bad++;
    console.log('FAIL ' + name + ': ' + (e.stack || e.message));
  }
}

// ---- 1. Content-Security-Policy in index.html ----------------------------------------------------------
check('index.html defines a Content-Security-Policy meta tag covering Google sign-in, live prices and relays', function () {
  const html = rd('index.html');
  const m = html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i);
  assert.ok(m, 'CSP meta tag present');
  const csp = m[1];
  assert.ok(/default-src 'self'/.test(csp), 'default-src self');
  assert.ok(/script-src 'self'(?: 'wasm-unsafe-eval')?(?: 'unsafe-inline')? https:\/\/accounts\.google\.com/.test(csp), 'script-src allows own origin + GIS');
  assert.ok(!/script-src[^;]*'unsafe-eval'/.test(csp), 'no unsafe-eval in script-src');
  assert.ok(/object-src 'none'/.test(csp), 'object-src none');
  assert.ok(/base-uri 'self'/.test(csp), 'base-uri self');
  assert.ok(/frame-src[^;]*blob:/.test(csp) && /frame-src[^;]*https:\/\/accounts\.google\.com/.test(csp), 'frame-src allows blob PDFs and GIS');
  assert.ok(/worker-src[^;]*'self'[^;]*blob:/.test(csp), 'worker-src allows self and blob');
  assert.ok(/img-src[^;]*data:[^;]*blob:/.test(csp), 'img-src allows data and blob');
  const requiredHosts = [
    'https://accounts.google.com',
    'https://www.googleapis.com',
    'https://openidconnect.googleapis.com',
    'https://gmail.googleapis.com',
    'https://api.upstox.com',
    'https://assets.upstox.com',
    'https://api.mfapi.in',
    'https://query1.finance.yahoo.com',
    'https://query2.finance.yahoo.com',
    'https://www.nseindia.com',
    'https://api.bseindia.com',
    'https://r.jina.ai',
    'https://*.workers.dev'
  ];
  const conn = csp.match(/connect-src[^;]+/);
  assert.ok(conn, 'connect-src present');
  requiredHosts.forEach(h => assert.ok(conn[0].indexOf(h) >= 0, 'connect-src includes ' + h));
});

// ---- 2. Sandboxed PDF preview iframe in js/app/portfolio/profiles.js --------------------------------------------
check('uploaded PDF preview iframe carries sandbox without allow-scripts', function () {
  const src = rd('js/app/portfolio/profiles.js');
  const m = src.match(/<iframe[^>]*class="doc-frame"[^>]*>/);
  assert.ok(m, 'doc-frame iframe present');
  assert.ok(/\bsandbox="allow-same-origin"/.test(m[0]), 'iframe has sandbox="allow-same-origin"');
  assert.ok(!/allow-scripts/.test(m[0]), 'iframe sandbox never enables allow-scripts');
});

// ---- 3. Escalating cool-down on wrong PIN / passphrase / password attempts ----------------------------
check('lockCooldownSec escalates exponentially and caps at 60 seconds', function () {
  const src = rd('js/app/system/lock.js');
  const store = {};
  const ls = {
    getItem: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; }
  };
  const doc = { addEventListener: () => {} };
  const fn = new Function('document', 'localStorage', src + '\nreturn { lockCooldownSec: lockCooldownSec, lockThrottle: lockThrottle };');
  const api = fn(doc, ls);

  assert.strictEqual(api.lockCooldownSec(0), 0);
  assert.strictEqual(api.lockCooldownSec(1), 1);
  assert.strictEqual(api.lockCooldownSec(2), 2);
  assert.strictEqual(api.lockCooldownSec(3), 4);
  assert.strictEqual(api.lockCooldownSec(4), 8);
  assert.strictEqual(api.lockCooldownSec(5), 16);
  assert.strictEqual(api.lockCooldownSec(6), 32);
  assert.strictEqual(api.lockCooldownSec(7), 60);
  assert.strictEqual(api.lockCooldownSec(20), 60);

  const thr = api.lockThrottle('pin');
  assert.strictEqual(thr.fails(), 0);
  assert.strictEqual(thr.remainingMs(), 0);

  assert.strictEqual(thr.fail(), 1);
  assert.strictEqual(thr.fails(), 1);
  assert.ok(thr.remainingMs() > 0 && thr.remainingMs() <= 1000);

  assert.strictEqual(thr.fail(), 2);
  assert.strictEqual(thr.fails(), 2);
  assert.ok(thr.remainingMs() > 1000 && thr.remainingMs() <= 2000);

  // persisted in localStorage across reload
  const thrReloaded = api.lockThrottle('pin');
  assert.strictEqual(thrReloaded.fails(), 2);
  assert.ok(thrReloaded.remainingMs() > 0);

  thrReloaded.reset();
  assert.strictEqual(thrReloaded.fails(), 0);
  assert.strictEqual(thrReloaded.remainingMs(), 0);
  assert.strictEqual(store.fp_lock_wait_pin, undefined);
});

check('lock.js and account.js wire throttle into PIN, passphrase and account login prompts', function () {
  const lockSrc = rd('js/app/system/lock.js');
  const acctSrc = rd('js/app/system/account.js');
  assert.ok(/throttle:\s*'pin'/.test(lockSrc), 'requirePin and showAppLock pass pin throttle');
  assert.ok(/lockStartWait\(thr/.test(lockSrc), 'lock.js uses lockStartWait');
  assert.ok(/lockThrottle\('acct'\)/.test(acctSrc), 'account.js uses acct throttle');
  assert.ok(/lockStartWait\(thr/.test(acctSrc), 'account.js uses lockStartWait');
  assert.ok(/thr\.reset\(\)/.test(acctSrc), 'account.js resets throttle on sign-in');
});

// ---- 4. Version 6.36 synchronized ---------------------------------------------------------------------
check('version sync, with security fixes in history notes', function () {
  const v = JSON.parse(rd('version.json'));
  assert.ok(v.version && /^\d+\.\d+/.test(v.version));
  assert.strictEqual(v.history[0].version, v.version);
  const allNotes = JSON.stringify(v.history);
  assert.ok(/Content-Security-Policy/.test(allNotes), 'note mentions CSP');
  assert.ok(/sandbox/.test(allNotes), 'note mentions iframe sandbox');
  assert.ok(/cool-down/.test(allNotes), 'note mentions attempt cool-down');
  assert.ok(rd('js/app.js').indexOf("var APP_VERSION = '" + v.version + "'") > 0);
  assert.ok(rd('sw.js').indexOf("var VERSION = 'b2-web-v" + v.version + "'") > 0);
});

console.log(bad ? ('\n' + bad + ' of ' + n + ' 6.36 checks FAILED') : ('\nall ' + n + ' 6.36 checks passed'));
if (bad) process.exit(1);
