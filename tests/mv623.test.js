/* node tests/mv623.test.js - 6.23: three places where the app said something it does not do. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

check('the cover and background pickers no longer say the picture is downloaded', function () {
  var cv = rd('js/app/core/cover.js'), v5 = rd('js/app/core/v5.js');
  assert.ok(cv.indexOf('is downloaded') < 0, 'cover picker');
  assert.ok(v5.indexOf('is downloaded') < 0, 'background picker');
  assert.ok(/remembered on this phone/.test(cv) && /गैलरी/.test(cv), 'the cover sheet says where the choice lives, in both languages');
  assert.ok(/remembered on this phone/.test(v5) && /गैलरी/.test(v5), 'and so does the background sheet');
  assert.ok(/Nothing is saved to your gallery/.test(cv) && /कुछ भी गैलरी या फ़ाइलों में सहेजा नहीं जाता/.test(cv), 'nothing is written, said plainly');
});

check('the Live ticker sheet says what the strip holds', function () {
  var m = rd('js/market.js');
  assert.ok(/Your strip: the indices and commodities ticked below/.test(m), 'the strip is described');
  assert.ok(/Your holdings are not in the strip/.test(m), 'and it says his holdings are not in it');
  assert.ok(/of your own watched stock/.test(m), 'with the watch-list count when there is one');
});

check('a row he does not care about can be hidden, never deleted', function () {
  var px = rd('js/app/market/prices.js');
  assert.ok(/S\.pxHide\[b\.getAttribute\('data-hide'\)\] = Date\.now\(\)/.test(px), 'hiding is remembered on the device');
  assert.ok(/data-hide="\$\{esc\(r\.sym\)\}"/.test(px), 'every row has a Hide button');
  assert.ok(/Show ' \+ hiddenN \+ ' hidden row/.test(px), 'and the hidden rows can be brought back');
  assert.ok(/Your holding is untouched/.test(px) && /आपकी होल्डिंग पर कोई असर नहीं/.test(px), 'the toast says the holding is untouched, in both languages');
  assert.ok(!/delete S\.holdings|S\.holdings = S\.holdings\.filter/.test(px.slice(px.indexOf('function showUpstoxMisses('), px.indexOf('function showUpstoxMisses(') + 4000)), 'hiding never edits the holdings');
});

check('version 6.24 everywhere', function () {
  var v = JSON.parse(rd('version.json'));
  assert.match(v.version, /^\d+\.\d+$/);
  assert.strictEqual(v.history[0].version, v.version);
  assert.ok(/downloaded/.test((v.notes.concat(v.history.reduce(function (a, h) { return a.concat(h.notes || []); }, [])).join(' '))), 'the note explains the picker copy'); // 6.24: the notes carry this build first, then 6.23's paragraph
  assert.ok(rd('js/app.js').indexOf("var APP_VERSION = '" + v.version + "'") > 0);
  assert.ok(rd('sw.js').indexOf("var VERSION = 'b2-web-v" + v.version + "'") > 0);
  assert.ok(rd('README.md').indexOf('# MarketPulse Pro (web app) v' + v.version) === 0);
  assert.ok(rd('README.md').indexOf('## New in 6.24') > 0);
  var g = rd('UPLOAD-GUIDE.txt');
  assert.ok(/^MarketPulse Pro \d+\.\d+/.test(g) && g.indexOf('marketpulse-pro') > 0 && /"version": "\d+\.\d+"/.test(g));
});

console.log(fails ? ('\n' + fails + ' failed') : '\nall passed');
process.exit(fails ? 1 : 0);
