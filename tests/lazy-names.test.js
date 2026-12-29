// 7.155: every name in the lazy.js stub list must exist.
// lazy.js ends with markStubs([...]) - a list of the screen functions it stands in for until their file loads. The cover
// picker was removed but its name stayed in that list, so the list threw a ReferenceError on every Home load, markStubs
// never ran, and every screen after the missing name went unmarked. Nothing on screen broke, which is why no test caught
// it. This one does: it reads the list out of the file and checks that each name is a function defined in that same file.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'js', 'app', 'core', 'lazy.js');
const src = fs.readFileSync(file, 'utf8');

const start = src.indexOf('markStubs([');
assert.ok(start > 0, 'lazy.js must still call markStubs([...])');
const open = start + 'markStubs(['.length;
const close = src.indexOf('].map(', open);
assert.ok(close > open, 'the stub list must end with ].map(...)');

const body = src.slice(open, close);
const entries = body.split(',').map(s => s.trim()).filter(Boolean);
assert.ok(entries.length > 50, 'expected the full list of screen names, found ' + entries.length);

const defined = new Set();
const re = /function\s+([A-Za-z_$][\w$]*)\s*\(/g;
let m;
while ((m = re.exec(src))) defined.add(m[1]);

const notStrings = entries.filter(e => !/^'[A-Za-z_$][\w$]*'$/.test(e) && !/^"[A-Za-z_$][\w$]*"$/.test(e));
assert.deepStrictEqual(notStrings, [], 'every entry must be a quoted name, so a missing one cannot throw while the list is built');

const names = entries.map(e => e.replace(/^['"]|['"]$/g, ''));
const dupes = names.filter((n, i) => names.indexOf(n) !== i);
assert.deepStrictEqual(dupes, [], 'the list must not repeat a name');

const missing = names.filter(n => !defined.has(n));
assert.deepStrictEqual(missing, [], 'these names are listed but no longer defined in lazy.js: ' + missing.join(', '));

// the guard itself has to be in place: the list is looked up by name and missing ones are dropped with a warning
assert.ok(/\.map\(function \(n\)/.test(src), 'the list must be mapped through the name lookup');
assert.ok(src.indexOf('is listed as a lazy stub but no longer exists') > 0, 'a missing name must warn instead of throwing');
assert.ok(src.indexOf('.filter(Boolean)') > 0, 'missing names must be dropped, not passed to markStubs');

// and the name that caused the 7.154 bug must stay gone
assert.ok(src.indexOf('openCoverPicker') < 0, 'the cover picker was removed on his instruction and must not come back by name');

console.log('lazy.js stub names: all checks passed (' + names.length + ' names)');
