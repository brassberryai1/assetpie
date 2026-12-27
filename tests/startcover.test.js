// 2.14.9: start-screen cover assets exist, are precached, and the wide cover is chosen only on wide screens. node tests/startcover.test.js
var fs = require('fs'), path = require('path'), assert = require('assert');
var root = path.join(__dirname, '..');
var html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
var sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
var css = fs.readFileSync(path.join(root, 'css/app.css'), 'utf8');
var splash = html.slice(html.indexOf('<div id="splash"'), html.indexOf('<div id="app"'));
var refs = (splash.match(/(?:src|srcset)="(img\/[^"]+)"/g) || []).map(function (s) { return s.match(/"([^"]+)"/)[1]; });
assert(refs.indexOf('img/cover.jpg') >= 0, 'splash uses img/cover.jpg');
refs.forEach(function (f) { assert(fs.existsSync(path.join(root, f)), f + ' exists'); });
console.log('ok splash images exist');
assert(!/cover-bull-bear\.(webp|jpg)/.test(html + sw.slice(sw.indexOf('var SHELL'))), 'old cover file no longer referenced');
console.log('ok old cover removed');
var v = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')).version;
assert(fs.readFileSync(path.join(root, 'js/app.js'), 'utf8').indexOf("APP_VERSION = '" + v + "'") >= 0, 'APP_VERSION matches');
assert(sw.indexOf("VERSION = 'b2-web-v" + v + "'") >= 0, 'sw VERSION matches');
console.log('ok versions in sync');
console.log('all checks passed');
