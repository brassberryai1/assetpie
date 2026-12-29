/* node tests/mv630.test.js - stale NSE snapshots say their age on every source label. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');
var px = fs.readFileSync(path.join(root, 'js/app/prices.js'), 'utf8');
var nse = fs.readFileSync(path.join(root, 'js/nse-7-14.js'), 'utf8');
var app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
var sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
var version = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8'));
var now = Date.parse('2026-12-29T05:00:00Z');
var FixedDate = class extends Date { static now() { return now; } };
function bi(en, hi) { return en; }
function pxAge(ms) { return Math.round((now - ms) / 60000) + ' min old'; }
function pxSlow() { return false; }
function srcName(q) { return q.src === 'nse' ? 'NSE' : 'BSE'; }
function clockIST() { return '10:00 AM'; }
function istDayKey() { return '2026-12-29'; }
var ageStart = px.indexOf('function nseSnapshotAge(');
var ageEnd = px.indexOf('function srcLabel(', ageStart);
assert.ok(ageStart >= 0 && ageEnd > ageStart, 'snapshot-age helper exists');
var openC = { isMarketOpen: function () { return true; } };
var ageFn = new Function('C', 'bi', 'pxAge', 'Date', px.slice(ageStart, ageEnd) + '\nreturn nseSnapshotAge;')(openC, bi, pxAge, FixedDate);
var labelStart = px.indexOf('function srcLabel(');
var labelEnd = px.indexOf('function srcTag(', labelStart);
var labelFn = new Function('q', 'C', 'bi', 'srcName', 'clockIST', 'nseSnapshotAge', 'Date', px.slice(labelStart, labelEnd) + '\nreturn srcLabel;')(
  null, { isMarketOpen: function () { return true; } }, bi, srcName, clockIST, ageFn, FixedDate);
var recent = { price: 100, time: now - 5 * 60000, src: 'nse', asOf: new Date(now - 29 * 60000).toISOString() };
assert.ok(!labelFn(recent).includes('snapshot'), 'snapshot age below 30 minutes stays quiet');
recent.asOf = new Date(now - 31 * 60000).toISOString();
assert.ok(labelFn(recent).includes('snapshot 31 min old'), 'source label reports the actual stale snapshot age');
var closedC = { isMarketOpen: function () { return false; } };
var closedAgeFn = new Function('C', 'bi', 'pxAge', 'Date', px.slice(ageStart, ageEnd) + '\nreturn nseSnapshotAge;')(closedC, bi, pxAge, FixedDate);
var closedLabel = new Function('q', 'C', 'bi', 'srcName', 'clockIST', 'nseSnapshotAge', 'Date', px.slice(labelStart, labelEnd) + '\nreturn srcLabel;')(
  null, closedC, bi, srcName, clockIST, closedAgeFn, FixedDate);
assert.ok(!closedLabel(recent).includes('snapshot'), 'closed-market labels do not call a snapshot stale during non-market hours');
var stampStart = px.indexOf('function priceStamp(');
var stampEnd = px.indexOf('\nfunction refreshAll(', stampStart);
assert.ok(stampStart >= 0 && stampEnd > stampStart, 'holding priceStamp exists');
var stampFn = new Function('q', 'ys', 'C', 'bi', 'pxAge', 'pxSlow', 'pxOldMs', 'srcName', 'clockIST', 'istDayKey', 'nseSnapshotAge', 'Date',
  px.slice(stampStart, stampEnd) + '\nreturn priceStamp;')(
    null, '', { isMarketOpen: function () { return true; } }, bi, pxAge, pxSlow, function () { return 3600000; }, srcName, clockIST, istDayKey, ageFn, FixedDate);
var stamp = stampFn({ price: 100, time: now - 2 * 60000, src: 'nse', asOf: new Date(now - 34 * 60000).toISOString() }, 'TEST.NS');
assert.ok(stamp.text.includes('snapshot 34 min old'), 'holdings-row stamp reports stale snapshot age even with a recent quote time');
assert.ok(/if \(cur\.src === 'nse' && N\.live && N\.live\.asOf\) cur\.asOf = N\.live\.asOf/.test(nse), 'cached NSE quotes inherit the live file asOf timestamp');
assert.ok(/if \(q\.via === 'live'\) cur\.asOf = q\.asOf \|\| ''/.test(nse), 'new NSE live quotes retain their snapshot timestamp');
assert.ok(/Date\.now\(\) - snapshotAt >= 30 \* 60000/.test(nse) && /liveAgePainted !== mark/.test(nse), 'a visible app rerenders once when a cached snapshot crosses 30 minutes');
assert.ok(/try \{ scheduleRender\(\); \} catch \(e\) \{ \}/.test(nse), 'a newly fetched snapshot repaints even if its quote values did not change');
assert.ok(/^\d+\.\d+$/.test(version.version), 'release version uses the current major.minor format');
assert.strictEqual(version.history[0].version, version.version);
assert.ok(app.includes("var APP_VERSION = '" + version.version + "'"));
assert.ok(sw.includes("var VERSION = 'b2-web-v" + version.version + "'"));
console.log('all checks passed');
