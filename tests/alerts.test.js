/* node tests/alerts.test.js — 7.10 phone alerts: the alert list leaks no amounts, threshold + dedupe, FD due days in IST,
 * the checker's pure helpers, and the wiring (config, sw.js, workflows, hosting). Made-up holdings only. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path'), crypto = require('crypto');
var root = path.join(__dirname, '..');
var C = require('../js/core.js'), P = require('../js/pushalerts.js'), K = require('../tools/alerts-check.js');
var fails = 0;
function check(name, fn) {
  var bad = function (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); };
  try { var r = fn(); if (r && r.then) r.then(function () { console.log('ok   ' + name); }, bad); else console.log('ok   ' + name); } catch (e) { bad(e); }
}
function ist(s) { return Date.parse(s + '+05:30'); } // '2026-12-14T10:00:00' IST -> ms

var NOW = ist('2026-12-14T10:00:00'); // a Monday
var S = { settings: { push: { on: true, movePct: 3, fdDays: 7, fdOnDay: true } }, holdings: [
  { id: 'a', type: 'stock', memberId: 'm1', symbol: 'TESTCO', exchange: 'NSE', qty: 123, avgPrice: 456.78, isin: 'INE000A01011' },
  { id: 'b', type: 'stock', memberId: 'm1', symbol: 'BSEONLY', exchange: 'BSE', qty: 5, avgPrice: 99 },
  { id: 'c', type: 'stock', memberId: 'm2', symbol: 'TESTCO', exchange: 'NSE', qty: 7, avgPrice: 400 },
  { id: 'd', type: 'stock', memberId: 'm1', symbol: 'GONE', exchange: 'NSE', qty: 0, avgPrice: 10, soldOut: true },
  { id: 'e', type: 'mf', memberId: 'm1', schemeCode: '100001', units: 50, invested: 98765, folio: '1234567/89' },
  { id: 'f', type: 'fd', memberId: 'm3', bank: 'State Bank of India', bankShort: 'SBI', principal: 543210, rate: 7.1, startDate: '2025-12-21', tenureMonths: 12, accountNo: '30123456789' },
  { id: 'g', type: 'fd', memberId: 'm3', bank: 'HDFC Bank', bankShort: 'HDFC Bank', principal: 111111, rate: 7, startDate: '2024-01-01', tenureMonths: 12 },
  { id: 'h', type: 'fd', memberId: 'm3', bank: 'Axis Bank', bankShort: 'Axis', principal: 222222, rate: 7, startDate: '2025-12-14', tenureMonths: 12, fdStatus: 'renewed' }
] };

check('alert list: held stock symbols and future FD dates only', function () {
  var c = P.buildConfig(S, null, C, NOW);
  assert.deepStrictEqual(c.stocks, ['BSEONLY.BO', 'TESTCO.NS']);
  assert.deepStrictEqual(c.fds, [{ date: '2026-12-21', label: 'SBI', n: 1 }]);
  assert.strictEqual(c.enabled, true); assert.strictEqual(c.movePct, 3); assert.strictEqual(c.fdDays, 7); assert.strictEqual(c.fdOnDay, true);
});
check('alert list never carries quantities, amounts, prices, ISIN, folio or account numbers', function () {
  var txt = JSON.stringify(P.toFields(P.buildConfig(S, null, C, NOW)));
  ['123', '456.78', '543210', '98765', '111111', '222222', '7.1', 'INE000A01011', '1234567', '30123456789', 'qty', 'principal', 'avg', 'invested', 'units', 'folio', 'm1', 'm3'].forEach(function (bad) {
    assert.ok(txt.indexOf(bad) < 0, 'leaked ' + bad);
  });
});
check('prefs fall back to defaults (3%, 7 days, on the day)', function () {
  assert.deepStrictEqual(P.prefsOf({}), { on: false, movePct: 3, fdDays: 7, fdOnDay: true });
  assert.deepStrictEqual(P.prefsOf({ push: { on: 1, movePct: 'x', fdDays: 99, fdOnDay: false } }), { on: true, movePct: 3, fdDays: 7, fdOnDay: false });
});
check('Firestore fields round trip', function () {
  var o = { v: '1', enabled: true, movePct: 2.5, fdDays: 7, stocks: ['A.NS'], fds: [{ date: '2026-12-21', label: 'SBI', n: 2 }], lastSent: {}, tokens: [] };
  assert.deepStrictEqual(P.fromFields(P.toFields(o)), o);
});
check('tokens: this device joins, leaves, others stay', function () {
  assert.deepStrictEqual(P.mergeTokens(['x', 'y'], 'z', true), ['x', 'y', 'z']);
  assert.deepStrictEqual(P.mergeTokens(['x', 'z', 'y'], 'z', false), ['x', 'y']);
  assert.deepStrictEqual(P.mergeTokens(null, 'z', true), ['z']);
  assert.notStrictEqual(P.configKey(P.buildConfig(S, null, C, NOW), 'a'), P.configKey(P.buildConfig(S, null, C, NOW), 'b'));
});
var cfg = { enabled: true, movePct: 3, fdDays: 7, fdOnDay: true, stocks: ['UP.NS', 'DOWN.BO', 'FLAT.NS', 'OLD.NS'], fds: [{ date: '2026-12-21', label: 'SBI', n: 1 }, { date: '2026-12-14', label: 'HDFC Bank', n: 2 }], lastSent: {} };
var quotes = { 'UP.NS': { price: 103.5, prevClose: 100, time: NOW - 60000 }, 'DOWN.BO': { price: 96.9, prevClose: 100, time: NOW }, 'FLAT.NS': { price: 102.9, prevClose: 100, time: NOW }, 'OLD.NS': { price: 90, prevClose: 100, time: NOW - 86400000 } };
check('price move: |change| >= threshold, stale quote skipped', function () {
  var a = P.moveAlerts(cfg, quotes, NOW);
  assert.deepStrictEqual(a.map(function (x) { return x.key; }), ['UP.NS', 'DOWN.BO']);
  assert.ok(/UP is up 3\.5% today at ₹103\.50/.test(a[0].body), a[0].body);
  assert.ok(/^▼ DOWN -3\.1% today$/.test(a[1].title), a[1].title);
  assert.strictEqual(P.moveAlerts(Object.assign({}, cfg, { movePct: 4 }), quotes, NOW).length, 0);
  assert.strictEqual(P.moveAlerts(Object.assign({}, cfg, { enabled: false }), quotes, NOW).length, 0);
});
check('price move: once per symbol per IST day', function () {
  var c2 = Object.assign({}, cfg, { lastSent: { 'UP.NS': '2026-12-14', 'DOWN.BO': '2026-12-13' } });
  assert.deepStrictEqual(P.moveAlerts(c2, quotes, NOW).map(function (x) { return x.key; }), ['DOWN.BO']);
});
check('FD: 7 days before and on the day, from 9:00 IST, once', function () {
  var a = P.fdAlerts(cfg, NOW);
  assert.deepStrictEqual(a.map(function (x) { return x.title; }), ['FD matures in 7 days', 'FD matures today']);
  assert.ok(/2 FDs with HDFC Bank mature today/.test(a[1].body), a[1].body);
  assert.ok(/on 21-12-2026/.test(a[0].body), a[0].body);
  assert.strictEqual(P.fdAlerts(cfg, ist('2026-12-14T08:59:00')).length, 0, 'before 9 IST');
  var sent = {}; a.forEach(function (x) { sent[x.key] = '2026-12-14'; });
  assert.strictEqual(P.fdAlerts(Object.assign({}, cfg, { lastSent: sent }), NOW).length, 0, 'deduped');
  assert.strictEqual(P.fdAlerts(Object.assign({}, cfg, { fdOnDay: false }), NOW).length, 1);
  assert.strictEqual(P.fdAlerts(cfg, ist('2026-12-15T09:30:00')).length, 0, '6 days before: nothing');
});
check('IST dates and the market window', function () {
  assert.strictEqual(P.istDate(Date.parse('2026-12-13T19:00:00Z')), '2026-12-14'); // 00:30 IST next day
  assert.strictEqual(P.daysBetween('2026-12-14', '2026-12-21'), 7);
  assert.ok(P.marketWindow(ist('2026-12-14T09:15:00')) && P.marketWindow(ist('2026-12-14T15:45:00')));
  assert.ok(!P.marketWindow(ist('2026-12-14T09:00:00')) && !P.marketWindow(ist('2026-12-14T16:00:00')) && !P.marketWindow(ist('2026-12-13T11:00:00')));
});
check('dedupe marks older than 40 days are dropped', function () {
  assert.deepStrictEqual(P.pruneSent({ a: '2026-12-14', b: '2026-10-01', c: 5 }, NOW), { a: '2026-12-14' });
});
check('checker: JWT is a valid RS256 signature for the service account', function () {
  var kp = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  var sa = { client_email: 'x@dugar-portfolio.iam.gserviceaccount.com', private_key: kp.privateKey.export({ type: 'pkcs8', format: 'pem' }) };
  var j = K.signJwt(sa, NOW).split('.');
  var claim = JSON.parse(Buffer.from(j[1], 'base64').toString());
  assert.strictEqual(claim.iss, sa.client_email); assert.ok(/firebase\.messaging/.test(claim.scope) && /datastore/.test(claim.scope));
  assert.ok(crypto.createVerify('RSA-SHA256').update(j[0] + '.' + j[1]).verify(kp.publicKey, Buffer.from(j[2], 'base64')));
});
check('checker: Yahoo chart, FCM message and UNREGISTERED handling', function () {
  assert.deepStrictEqual(K.parseChart({ chart: { result: [{ meta: { regularMarketPrice: 105, chartPreviousClose: 100, regularMarketTime: 1765700000 } }] } }), { price: 105, prevClose: 100, time: 1765700000000 });
  assert.strictEqual(K.parseChart({ chart: { result: null } }), null);
  var m = K.fcmBody('tok', { title: 'T', body: 'B', tag: 'x' }).message;
  assert.strictEqual(m.token, 'tok'); assert.deepStrictEqual(m.data, { title: 'T', body: 'B', tag: 'x' });
  assert.ok(K.fcmGone(404, null));
  assert.ok(K.fcmGone(400, { error: { details: [{ '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError', errorCode: 'UNREGISTERED' }] } }));
  assert.ok(!K.fcmGone(400, { error: { details: [{ errorCode: 'INVALID_ARGUMENT' }] } }));
});
check('checker: no secret -> one log line, no network', function () {
  var saved = process.env.FIREBASE_SERVICE_ACCOUNT; delete process.env.FIREBASE_SERVICE_ACCOUNT;
  var f = global.fetch, called = false; global.fetch = function () { called = true; return Promise.reject(new Error('no')); };
  return K.main(NOW).then(function () { global.fetch = f; if (saved) process.env.FIREBASE_SERVICE_ACCOUNT = saved; assert.ok(!called); });
});
check('wiring: config, service worker, workflows, hosting', function () {
  var cfgJs = require('../js/config.js');
  assert.ok(/^B[A-Za-z0-9_-]{80,}$/.test(cfgJs.FIREBASE.vapidKey), 'vapidKey is a public Web Push key (7.11)');
  assert.ok(cfgJs.FIREBASE.messagingSenderId);
  var sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  ['js/pushalerts.js', 'js/app/system/push.js', 'lib/firebase/firebase-app-compat-10.14.1.js', 'lib/firebase/firebase-messaging-compat-10.14.1.js'].forEach(function (f) {
    assert.ok(sw.indexOf("'" + f + "'") > 0, f + ' precached'); assert.ok(fs.existsSync(path.join(root, f)), f + ' exists');
  });
  assert.ok(/addEventListener\('push'/.test(sw) && /addEventListener\('notificationclick'/.test(sw) && /registration\.scope/.test(sw));
  var html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(html.indexOf('js/fstore.js') < html.indexOf('js/pushalerts.js') && html.indexOf('js/pushalerts.js') < html.indexOf('js/app.js'));
  var fb = JSON.parse(fs.readFileSync(path.join(root, 'firebase.json'), 'utf8')).hosting;
  assert.strictEqual(fb.public, '.'); ['tests/**', 'tools/**', 'docs/**', 'relay/**', '.github/**', '*.md'].forEach(function (g) { assert.ok(fb.ignore.indexOf(g) >= 0, g); });
  ['/sw.js', '/index.html', '/version.json'].forEach(function (s) { assert.ok(fb.headers.some(function (h) { return h.source === s && /no-(cache|store)/.test(JSON.stringify(h.headers)); }), s); });
  assert.ok(/marketpulse-pro-acc36/.test(fs.readFileSync(path.join(root, '.firebaserc'), 'utf8')));
  var al = fs.readFileSync(path.join(root, '.github/workflows/alerts.yml'), 'utf8'), ho = fs.readFileSync(path.join(root, '.github/workflows/firebase-hosting.yml'), 'utf8');
  assert.ok(/\*\/15 4-9 \* \* 1-5/.test(al) && /node tools\/alerts-check\.js/.test(al));
  assert.ok(/action-hosting-deploy@v0/.test(ho) && /steps\.chk\.outputs\.ok == 'true'/.test(ho) && /branches: \[main\]/.test(ho));
});

setTimeout(function () {
  if (fails) { console.log(fails + ' FAILED'); process.exit(1); }
  console.log('all checks passed');
}, 200);
