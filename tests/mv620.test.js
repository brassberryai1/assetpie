/* node tests/mv620.test.js - 6.20: the two defects Amit reported from his phone.
 * 1. the side-panel pull tab was a 6 px hairline stuck to the right edge and read as a card cut off by the screen;
 * 2. the price footer counted Upstox prices as Yahoo, and said nothing when a saved Upstox token was locked or came
 *    back with no prices. The footer tests below run the real functions out of the shipped source. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

check('the side-panel handle is a real control inside the viewport (6.20 intent, 6.30 star)', function () {
  var css = rd('css/layout-dial.css');
  var i = css.indexOf('6.20 fix: on a phone the side-panel pull tab');
  assert.ok(i > 0, 'the fix block is there');
  var block = css.slice(i);
  assert.ok(/@media \(max-width: 999px\)/.test(block), 'phones only');
  assert.ok(/html body \.side-panel \{ padding-right: 7px; \}/.test(block), 'a gap from the edge, so the whole shape is on screen');
  assert.ok(/\.sp-tab::after \{ left: -34px; \}/.test(block), 'the touch target is kept');
  assert.ok(!/width: 6px/.test(block), 'no hairline left behind');
  // 6.30 replaced the pill with the breathing star. The 6.20 intent still holds - a real handle, inside the viewport,
  // with a finger-sized target - but the shape is now pinned for every theme in the block that follows this one.
  assert.ok(/6\.29: one place that pins the side-panel control in every theme/.test(block), 'the 6.30 pin block is there');
  assert.ok(/width: 22px !important; height: 22px !important/.test(block), 'the star is a 22 px square');
  assert.ok(/border-radius: 0 !important/.test(block), 'no pill, no circle behind it');
  assert.ok(/background: none !important/.test(block), 'nothing drawn behind the star');
  assert.ok(/\{ content: ''; position: absolute; inset: -12px !important; \}/.test(block), 'the finger target stays');
});

check('the handle fix is in the last stylesheet, so it wins over the theme kit', function () {
  var html = rd('index.html');
  var order = (html.match(/href="(css\/[^"]+)"/g) || []).map(function (h) { return h.replace(/^href="/, '').replace(/"$/, ''); });
  if (order.indexOf('css/all.css') >= 0) {
    assert.ok(fs.existsSync(path.join(root, 'css/all.css')), 'bundled css/all.css exists');
  } else {
    assert.ok(order.indexOf('css/kits-4-21.css') >= 0 && order.indexOf('css/layout-dial.css') >= 0);
    assert.ok(order.indexOf('css/layout-dial.css') > order.indexOf('css/kits-4-21.css'), 'layout-dial.css loads after the kit');
  }
});

check('the footer counts Upstox as Upstox, and a Yahoo quote as Yahoo', function () {
  var src = rd('js/app/core/shell.js');
  var fnText = src.slice(src.indexOf('function priceMixText()'), src.indexOf('function showUnpriced()'));
  assert.ok(fnText.length > 200, 'priceMixText found');
  var S = { holdings: [
    { type: 'stock', symbol: 'RELIANCE', exchange: 'NSE' },
    { type: 'stock', symbol: 'TCS', exchange: 'NSE' },
    { type: 'stock', symbol: 'SUNDARAM', exchange: 'BSE' }
  ] };
  var CACHE = { quotes: { 'RELIANCE.NS': { price: 100, src: 'upstox', seg: 'NSE' }, 'TCS.NS': { price: 200, src: 'nse' }, 'SUNDARAM.BO': { price: 50, src: 'yahoo' } } };
  var C = { yahooSymbol: function (s, e) { return e === 'BSE' ? s + '.BO' : s + '.NS'; } };
  var fn = new Function('S', 'CACHE', 'C', fnText + '\nreturn priceMixText;')(S, CACHE, C);
  var text = fn();
  assert.strictEqual(text, 'Prices: 1 Upstox · 1 NSE live · 1 Yahoo (~15 min delayed)', text);
  // the old code folded anything that was not NSE/BSE into Yahoo
  assert.ok(text.indexOf('2 Yahoo') < 0, 'Upstox is not counted as Yahoo any more');
});

check('a saved but locked token, and a token that priced nothing, are both surfaced', function () {
  var src = rd('js/app/market/prices.js');
  var fnText = src.slice(src.indexOf('function priceSourceStatus()'), src.indexOf('function refreshUpstox('));
  assert.ok(fnText.length > 100, 'priceSourceStatus found');
  function run(upstox, UPX) {
    var window = { Upstox: upstox };
    return new Function('window', 'Upstox', 'UPX', fnText + '\nreturn priceSourceStatus;')(window, upstox, UPX);
  }
  var none = run({ saved: function () { return false; } }, {});
  assert.strictEqual(none(), null, 'no token, nothing to say');
  var locked = run({ saved: function () { return true; }, locked: function () { return true; } }, {});
  assert.deepStrictEqual(locked(), { locked: true });
  var broken = run({ saved: function () { return true; }, locked: function () { return false; } }, { lastRun: 1, ok: 0, err: 'Upstox did not accept the token' });
  assert.deepStrictEqual(broken(), { err: 'Upstox did not accept the token' });
  var fine = run({ saved: function () { return true; }, locked: function () { return false; } }, { lastRun: 1, ok: 12, err: '' });
  assert.strictEqual(fine(), null, 'prices arrived: no warning line');
});

check('the footer buttons exist and are wired', function () {
  var sh = rd('js/app/core/shell.js'), boot = rd('js/app/core/boot.js');
  assert.ok(/data-act="unlockupstox"/.test(sh + boot));
  assert.ok(/data-act="upstoxretry"/.test(sh) && /Upstox gave no prices: \$\{esc\(upxS\.err\)\}/.test(sh), 'the reason is escaped, and comes from the redacted error');
  assert.ok(/closest\('\[data-act="unlockupstox"\]'\)/.test(boot) && /Upstox\.promptUnlock\(/.test(boot), 'locked line opens the token');
  assert.ok(/closest\('\[data-act="upstoxretry"\]'\)/.test(boot) && /refreshAll\(\{ force: true \}\)/.test(boot), 'retry line refreshes');
});

check('version sync', function () {
  var v = JSON.parse(rd('version.json'));
  assert.ok(v.version && /^\d+\.\d+/.test(v.version), 'version.json version');
  assert.strictEqual(v.history[0].version, v.version);
  assert.ok(JSON.stringify(v.history).indexOf('pull tab') > 0, 'the release notes describe the fix');
  assert.ok(rd('js/app.js').indexOf("var APP_VERSION = '" + v.version + "'") > 0);
  assert.ok(rd('sw.js').indexOf("var VERSION = 'b2-web-v" + v.version + "'") > 0);
});


/* ---------- 6.20: both segments, and a reason for every holding that came back empty ---------- */
var upSrc = rd('js/app/market/upstox.js'), upPending = [];
function upAsync(name, fn) { var pr = fn().then(function () { console.log('ok   ' + name); }, function (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); }); upPending.push(pr); return pr; }
function upHarness(reply) {
  var mem = new Map();
  var store = { getItem: function (k) { return mem.has(k) ? mem.get(k) : null; }, setItem: function (k, v) { mem.set(k, String(v)); }, removeItem: function (k) { mem.delete(k); } };
  var win = { crypto: globalThis.crypto, localStorage: store, sessionStorage: store,
    Core: { listedInfo: function () { return null; } },
    Secure: { vault: { onChange: function () { } }, bio: { supported: function () { return Promise.resolve(false); }, info: function () { return null; } } } };
  var calls = [];
  function fetchStub(url, init) { calls.push(String(url)); return reply(url, init); }
  new Function('window', 'fetch', upSrc)(win, fetchStub);
  win.Upstox.calls = calls;
  return win.Upstox;
}
function ok(body) { return Promise.resolve({ ok: true, status: 200, text: function () { return Promise.resolve(JSON.stringify(body)); } }); }

check('every stock is asked for on both NSE and BSE, the held exchange first', function () {
  var U = upHarness(function () { return ok({ status: 'success', data: {} }); });
  assert.deepStrictEqual(U.keysFor({ isin: 'INE002A01018', exchange: 'NSE' }), ['NSE_EQ|INE002A01018', 'BSE_EQ|INE002A01018']);
  assert.deepStrictEqual(U.keysFor({ isin: 'INE002A01018', exchange: 'BSE' }), ['BSE_EQ|INE002A01018', 'NSE_EQ|INE002A01018']);
  assert.deepStrictEqual(U.keysFor({ symbol: 'NOSUCH' }), [], 'no ISIN, no invented key');
  assert.ok(/No ISIN, and NOSUCH is not in the app/.test(U.whyNoKey({ symbol: 'NOSUCH' })), 'and it says why, naming the symbol');
});

upAsync('a scrip that only trades on BSE still gets a price, and the row knows it is BSE', function () {
  var U = upHarness(function (url) {
    if (String(url).indexOf('/v3/market-quote/quotes?') >= 0) {
      return ok({ status: 'success', data: { 'BSE_EQ:INE155A01022': { ohlc: { open: 700, high: 712, low: 690, close: 705, volume: 1000, ts: 1 }, last_price: 711.5, instrument_token: 'BSE_EQ|INE155A01022', timestamp: '2026-12-09T15:29:01.099+05:30' } } });
    }
    return ok({ status: 'success', data: {} });
  });
  return U.saveToken('TESTTOKEN0123456789abcdefghij', 'passcode-1234').then(function () {
    return U.quotes([{ ys: 'TATAMOTORS.NS', keys: ['NSE_EQ|INE155A01022', 'BSE_EQ|INE155A01022'] }]);
  }).then(function (r) {
    var q = r.quotes['TATAMOTORS.NS'];
    assert.ok(q, 'a BSE-only reply is used');
    assert.strictEqual(q.price, 711.5);
    assert.strictEqual(q.src, 'upstox');
    assert.strictEqual(q.seg, 'BSE', 'the row can say which exchange answered');
    assert.ok(U.calls[0].indexOf(encodeURIComponent('NSE_EQ|INE155A01022')) > 0, 'both keys went in one request');
    assert.ok(U.calls[0].indexOf(encodeURIComponent('BSE_EQ|INE155A01022')) > 0);
  });
});

upAsync('a scrip Upstox knows nothing about gets its own reason, not a silent gap', function () {
  var U = upHarness(function () { return ok({ status: 'success', data: {} }); });
  return U.saveToken('TESTTOKEN0123456789abcdefghij', 'passcode-1234').then(function () {
    return U.quotes([{ ys: 'OLDCO.NS', keys: ['NSE_EQ|INE000A01001', 'BSE_EQ|INE000A01001'] }]);
  }).then(function (r) {
    assert.ok(/No quote for INE000A01001 on NSE or BSE/.test(r.errors['OLDCO.NS'] || ''), r.errors['OLDCO.NS']);
    assert.strictEqual(r.quotes['OLDCO.NS'], undefined, 'no invented price');
  });
});

check('the app keeps those reasons and can list them for him', function () {
  var px = rd('js/app/market/prices.js');
  assert.ok(/function upstoxMisses\(\)/.test(px) && /function showUpstoxMisses\(\)/.test(px));
  assert.ok(/UPX\.reasons\[x\.ys\] = reason/.test(px), 'a reason per symbol is kept');
  assert.ok(/UPX\.nokey\[ys\]/.test(px), 'a holding with no key at all is kept too');
  assert.ok(/const keys = Upstox\.keysFor \? Upstox\.keysFor\(h\)/.test(px), 'the due list asks for both keys');
  assert.ok(/id="upxMiss"/.test(rd('js/app/system/settings.js')), 'the settings card has the list button');
  assert.ok(/Which \$\{upLast\.fail\} had no price, and why/.test(rd('js/app/system/settings.js')), 'and it says how many');
});


check('the ticker respects reduced motion but can be turned on, and says why it is still', function () {
  var mj = rd('js/market.js'), css = rd('css/themes2.css');
  assert.ok(/html:not\(\.mq-force\) \.lb-track\.lb-mq \.lb-run \{ transform: none !important; \}/.test(css), 'the freeze applies only when he has not overridden it');
  assert.ok(/marqueeForce: !!c\.marqueeForce/.test(mj), 'the override is a saved setting');
  assert.ok(/MQ\.on = cfg\.marquee && \(cfg\.marqueeForce \|\| !reducedMotion\(\)\)/.test(mj), 'the override wins over the phone setting');
  assert.ok(/classList\.toggle\('mq-force'/.test(mj), 'and the CSS can see it');
  assert.ok(/Your phone tells apps to keep animations off/.test(mj), 'the settings sheet says why it is still');
  assert.ok(/sw\('marqueeForce'/.test(mj), 'and offers the switch');
});

Promise.all(upPending).then(function () {
  console.log(fails ? ('\n' + fails + ' failed') : '\nall passed');
  process.exit(fails ? 1 : 0);
});

