/* node tests/mv7164.test.js - 7.164: a book save gets the room it needs before it is written, the book and its
 * backups are never the thing that is cleared, and a save that cannot fit says so on the screen instead of failing
 * silently. Source of the defect: the app's own report of 24 Dec 2026 (build 7.162) - "save: ... 'fp_state_v1'
 * exceeded the quota" on the settings screen, while the price cache was being blamed.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const rd = rel => fs.readFileSync(path.join(root, rel), 'utf8');

let n = 0, bad = 0;
function check(name, fn) {
  n++;
  try { fn(); console.log('ok   ' + name); }
  catch (e) { bad++; console.log('FAIL ' + name + ': ' + (e.stack || e.message)); }
}

// a localStorage that behaves like a browser's: one pool shared by every key
function fakeStore(limit) {
  const data = {};
  let used = 0;
  return {
    getItem: k => (k in data ? data[k] : null),
    setItem: (k, v) => {
      v = String(v);
      const old = k in data ? data[k].length : 0;
      if (used - old + v.length > limit) { const e = new Error("Failed to execute 'setItem' on 'Storage': Setting the value of '" + k + "' exceeded the quota."); e.name = 'QuotaExceededError'; throw e; }
      used += v.length - old; data[k] = v;
    },
    removeItem: k => { if (k in data) { used -= data[k].length; delete data[k]; } },
    clear: () => { Object.keys(data).forEach(k => { delete data[k]; }); used = 0; },
    key: i => Object.keys(data)[i],
    get length() { return Object.keys(data).length; },
    _used: () => used, _data: data
  };
}
// just enough DOM for the warning bar
function fakeDom() {
  const body = { kids: [], appendChild(el) { this.kids.push(el); el.parentNode = this; }, removeChild(el) { this.kids = this.kids.filter(x => x !== el); el.parentNode = null; } };
  return {
    body: body,
    createElement: () => ({ attrs: {}, style: {}, textContent: '', parentNode: null, setAttribute(k, v) { this.attrs[k] = v; } })
  };
}
function loadApp(ls, dom) {
  const sandbox = {
    console, Promise, Date, JSON, Math, setTimeout, clearTimeout, Object, Array, String, Number, isFinite, parseInt, parseFloat,
    localStorage: ls, document: dom, navigator: { userAgent: '' }, location: { hash: '' }, indexedDB: undefined,
    toast: function () { }, acctChanged: function () { }, famChanged: function () { },
    ErrLog: { noted: [], note: function (k, m) { this.noted.push(k + ': ' + m); } }
  };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  vm.runInNewContext(rd('js/app.js'), sandbox, { filename: 'js/app.js' });
  sandbox.C = { yahooSymbol: (s, e) => String(s).toUpperCase() + '.' + (String(e || 'NSE') === 'BSE' ? 'BO' : 'NS') };
  sandbox.maybeAutoBackup = function () { };
  return sandbox;
}
const book = (tag, rows) => ({ version: 27, tag: tag, members: [{ id: 'm1', name: 'M', color: '#888' }], holdings: new Array(rows).fill(0).map((x, i) => ({ id: 'h' + i, type: 'stock', symbol: 'S' + i, qty: 1, avgPrice: 10, memberId: 'm1', name: 'Row ' + i })), settings: {} });

// ---------- 1. a full device: the save still goes through ----------
check('save(): on a full device the book is written after the expendable copies are cleared', function () {
  const fresh = book('new', 300);
  const nb = JSON.stringify(fresh).length;                 // the book that has to fit
  const ls = fakeStore(nb + 8000);                         // only 8 KB spare before anything is freed
  const dom = fakeDom();
  const app = loadApp(ls, dom);
  app.S = fresh;
  ls.setItem('fp_state_v1', JSON.stringify(book('old', 30)));
  ls.setItem('fp_state_v1_pre2', 'p'.repeat(Math.round(nb * 0.4)));
  ls.setItem('fp_state_v1_pre27', 'q'.repeat(Math.round(nb * 0.3)));
  ls.setItem('fp_dash_html', JSON.stringify({ h: 'd'.repeat(Math.round(nb * 0.2)), at: 1 }));
  const spare = (nb + 8000) - ls._used();
  assert.ok(spare < nb, 'the device cannot take the book as it stands: ' + spare + ' spare, ' + nb + ' needed');
  app.save();
  const written = ls.getItem('fp_state_v1');
  assert.ok(written && JSON.parse(written).tag === 'new', 'the book on the device is the new one');
  assert.strictEqual(JSON.parse(written).holdings.length, 300, 'and it is whole, not trimmed');
  assert.strictEqual(ls.getItem('fp_state_v1_pre2'), null, 'the 2.0 copy went first');
  assert.strictEqual(ls.getItem('fp_dash_html'), null, 'the dashboard markup went too');
  assert.strictEqual(dom.body.kids.length, 0, 'no warning was needed');
  assert.strictEqual(app.ErrLog.noted.length, 0, 'nothing was reported as a failure');
});

// ---------- 2. the price cache is given up before the book is ever at risk ----------
check('save(): when the copies are not enough, the price cache goes and the book still fits', function () {
  const fresh = book('new', 200);
  const nb = JSON.stringify(fresh).length;
  const ls = fakeStore(nb + 5000);
  const dom = fakeDom();
  const app = loadApp(ls, dom);
  app.S = fresh;
  ls.setItem('fp_cache_v1', 'c'.repeat(nb));               // the cache takes the room the book needs
  ls.setItem('fp_state_v1', JSON.stringify(book('old', 10)));
  assert.ok((nb + 5000) - ls._used() < nb, 'no room for the book: ' + ((nb + 5000) - ls._used()));
  app.save();
  const written = ls.getItem('fp_state_v1');
  assert.ok(written && JSON.parse(written).tag === 'new', 'the book was written');
  assert.strictEqual(ls.getItem('fp_cache_v1'), null, 'the price cache was the thing that went');
});

// ---------- 3. the book and its backups are never the thing that is cleared ----------
check('freeSpace(): never removes the book, its automatic backup or the undo copies', function () {
  const ls = fakeStore(5000000);
  const app = loadApp(ls, fakeDom());
  ['fp_state_v1', 'fp_state_v1_auto_backup', 'fp_state_v1_pre_org', 'fp_state_v1_pre_sync', 'fp_state_v1_pre_family'].forEach(k => ls.setItem(k, 'v'.repeat(100)));
  ls.setItem('fp_state_v1_pre2', 'p'.repeat(100));
  ls.setItem('fp_dash_html', 'd'.repeat(100));
  app.freeSpace();
  ['fp_state_v1', 'fp_state_v1_auto_backup', 'fp_state_v1_pre_org', 'fp_state_v1_pre_sync', 'fp_state_v1_pre_family'].forEach(k => assert.ok(ls.getItem(k), k + ' is still there'));
  assert.strictEqual(ls.getItem('fp_state_v1_pre2'), null, 'the 2.0 copy is gone');
  assert.strictEqual(ls.getItem('fp_dash_html'), null, 'the markup is gone');
});

check('cacheShrink(): cuts only the cache copy, never the book', function () {
  const ls = fakeStore(5000000);
  const app = loadApp(ls, fakeDom());
  app.S = book('live', 5);
  ls.setItem('fp_state_v1', JSON.stringify(app.S));
  const before = ls.getItem('fp_state_v1');
  const quotes = {};
  for (let i = 0; i < 300; i++) quotes['S' + i + '.NS'] = { price: i, ts: i };
  app.cacheShrink({ quotes: quotes }, 1000);
  assert.strictEqual(ls.getItem('fp_state_v1'), before, 'the stored book is untouched');
});

// ---------- 4. when it genuinely cannot fit, he is told ----------
check('save(): a save that cannot fit keeps the old book whole and says so on the screen', function () {
  const old = JSON.stringify(book('old', 100));
  const ls = fakeStore(old.length + 800);                  // smaller than the book he now has
  const dom = fakeDom();
  const app = loadApp(ls, dom);
  ls.setItem('fp_state_v1', old);
  app.S = book('new', 200);
  assert.ok(JSON.stringify(app.S).length > old.length + 800, 'the new book cannot fit');
  app.save();
  assert.strictEqual(ls.getItem('fp_state_v1'), old, 'the book on the device is still the last good copy, whole');
  assert.strictEqual(dom.body.kids.length, 1, 'one warning bar on the screen');
  const bar = dom.body.kids[0];
  assert.strictEqual(bar.attrs.role, 'alert', 'it is announced as an alert');
  assert.ok(/not saved/i.test(bar.textContent) && /full/i.test(bar.textContent), 'it says the change is not saved and why');
  assert.strictEqual(app.ErrLog.noted.length, 1, 'reported once');
});

check('save(): the warning goes away when a later save goes through', function () {
  const old = JSON.stringify(book('old', 100));
  const ls = fakeStore(old.length + 800);
  const dom = fakeDom();
  const app = loadApp(ls, dom);
  ls.setItem('fp_state_v1', old);
  app.S = book('new', 200);
  app.save();
  assert.strictEqual(dom.body.kids.length, 1, 'warning shown');
  app.S = book('small', 2);
  app.save();
  assert.strictEqual(dom.body.kids.length, 0, 'the bar is gone once the save works');
  assert.strictEqual(JSON.parse(ls.getItem('fp_state_v1')).tag, 'small', 'the new book is on the device');
});

// ---------- 5. version ----------
check('the version is the same in js/app.js, sw.js and version.json', function () {
  const v = JSON.parse(rd('version.json'));
  const esc = v.version.replace(/\./g, '\\.');
  assert.ok(new RegExp("var APP_VERSION = '" + esc + "';").test(rd('js/app.js')), 'APP_VERSION');
  assert.ok(new RegExp("var VERSION = 'b2-web-v" + esc + "';").test(rd('sw.js')), 'sw VERSION');
  assert.ok(new RegExp('^' + esc + ':').test(v.notes[0]), 'release note');
});

console.log(bad ? `\n${bad} of ${n} checks failed` : `all passed (${n})`);
process.exit(bad ? 1 : 0);
