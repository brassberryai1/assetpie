require('./cssbundle');
/* node tests/mv637.test.js - 6.37: strict CSP without 'unsafe-inline' in script-src,
 * external precached boot scripts, 600k PBKDF2 with 310k backward compatibility,
 * easier menu & theme polish (css/kits-6-37.css), stale REVIEW-2.18.0.md removed, and version 6.37 sync.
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

check('index.html has zero inline scripts and script-src omits unsafe-inline', function () {
  const html = rd('index.html');
  const m = html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i);
  assert.ok(m, 'CSP meta tag present');
  const scriptSrc = m[1].match(/script-src[^;]+/)[0];
  assert.ok(!/'unsafe-inline'/.test(scriptSrc), 'script-src must not allow unsafe-inline');
  assert.ok(scriptSrc.indexOf("'self'") >= 0 && scriptSrc.indexOf('https://accounts.google.com') >= 0);

  const tags = html.match(/<script[^>]*>[\s\S]*?<\/script>/gi) || [];
  assert.ok(tags.length > 0);
  tags.forEach(t => assert.ok(/\bsrc="/i.test(t), 'no inline script allowed: ' + t.slice(0, 60)));
  assert.ok(/<script src="js\/boot-pre\.js"(?:\s+defer)?><\/script>/.test(html));
  assert.ok(/<script src="js\/boot-cover\.js"(?:\s+defer)?><\/script>/.test(html));
});

check('new boot scripts and kits-6-37.css exist and are precached in sw.js SHELL', function () {
  const sw = rd('sw.js');
  ['js/boot-pre.js', 'js/boot-cover.js', 'css/kits-6-37.css'].forEach(f => {
    assert.ok(fs.existsSync(path.join(root, f)), f + ' exists');
    assert.ok(sw.indexOf("'" + f + "'") >= 0, f + ' in sw.js SHELL');
  });
  assert.ok(rd('index.html').indexOf('href="css/kits-6-37.css"') > 0 || rd('index.html').indexOf('href="css/all.css"') > 0, 'kits-6-37.css or bundled css/all.css linked in index.html');
});

check('PBKDF2 uses 600,000 rounds for new records while honoring stored iter for older backups', function () {
  const sec = rd('js/secure.js');
  const upx = rd('js/app/market/upstox.js');
  assert.ok(/const ITER = 600000;/.test(sec), 'secure.js ITER = 600000');
  assert.ok(/const ITER = 600000;/.test(upx), 'upstox.js ITER = 600000');
  assert.ok(/env\.iter \|\| ITER/.test(sec), 'decryptText honors stored env.iter');
  assert.ok(/rec\.iter \|\| ITER/.test(sec), 'vault unlock honors stored rec.iter');
  assert.ok(/b\.iter \|\| ITER/.test(upx), 'upstox unlock honors stored b.iter');
});

check('stale REVIEW-2.18.0.md is removed', function () {
  assert.ok(!fs.existsSync(path.join(root, 'REVIEW-2.18.0.md')), 'REVIEW-2.18.0.md removed');
});

check('css/kits-6-37.css includes menu hierarchy, active pill, count badge and tabular-nums', function () {
  const css = rd('css/kits-6-37.css');
  assert.ok(/tabular-nums/.test(css));
  assert.ok(/#tabbar button\.nav-sub/.test(css));
  assert.ok(/#tabbar button \.nav-chev/.test(css));
  assert.ok(/attr\(data-n\)/.test(css));
});

check('the 6.37 release stays in version.json history with its own notes', function () {
  const v = JSON.parse(rd('version.json'));
  const h = v.history.filter(x => x.version === '6.37')[0];
  assert.ok(h, '6.37 kept in history');
  const notes = h.notes.join(' ');
  assert.ok(/600,000/.test(notes) && /unsafe-inline/.test(notes), 'the 6.37 note still explains CSP and PBKDF2');
  assert.ok(rd('README.md').indexOf('## New in 6.37') > 0);
});

console.log(bad ? ('\n' + bad + ' of ' + n + ' 6.37 checks FAILED') : ('\nall ' + n + ' 6.37 checks passed'));
if (bad) process.exit(1);
