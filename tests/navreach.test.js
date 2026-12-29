/* node tests/navreach.test.js - 6.14: no orphaned screens in the simple menu.
 * Every screen reachable in the full menu must stay reachable in the simple menu:
 * in the drawer, in the Navigate sheet (group rows open their own screen, chevron toggles subs),
 * and every screen keeps a proper top bar title. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); };
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }

var html = rd('index.html'), nav = rd('js/app/core/nav.js'), shell = rd('js/app/core/shell.js');

// every drawer tab button, in markup order, with its initial hidden flag
var tabs = [], re = /<button type="button" data-tab="([^"]+)"([^>]*)>/g, m;
while ((m = re.exec(html))) tabs.push({ t: m[1], hidden: /hidden/.test(m[2]) });
assert.ok(tabs.length > 15, 'tab list parsed');

function literal(src, name) {
  var mm = src.match(new RegExp('var ' + name + ' = (\\[|\\{)[^\\n]*;'));
  assert.ok(mm, name + ' found');
  return (new Function('return ' + mm[0].replace(/^var \w+ = /, '').replace(/;$/, '')))();
}
var MENU_SIMPLE = literal(nav, 'MENU_SIMPLE'), MENU_SUBS = literal(nav, 'MENU_SUBS');
var subKids = []; Object.keys(MENU_SUBS).forEach(k => { MENU_SUBS[k].forEach(r => { subKids.push(r[0]); }); });

check('6.14: every drawer screen is reachable in the simple menu (top level or one level down)', function () {
  var simpleTabs = MENU_SIMPLE.map(r => { return r[0]; });
  tabs.forEach(b => {
    assert.ok(simpleTabs.indexOf(b.t) >= 0 || subKids.indexOf(b.t) >= 0,
      b.t + ' is neither a simple-menu entry nor a sub item, so the Navigate sheet cannot reach it');
  });
});

check('6.14: simple menu entries point at real screens only', function () {
  var all = tabs.map(b => { return b.t; });
  MENU_SIMPLE.forEach(r => { assert.ok(all.indexOf(r[0]) >= 0, r[0] + ' missing from the drawer'); });
  subKids.forEach(k => { assert.ok(all.indexOf(k) >= 0, k + ' missing from the drawer'); });
  Object.keys(MENU_SUBS).forEach(k => { assert.ok(MENU_SIMPLE.some(r => { return r[0] === k; }), k + ' has subs but is not a simple entry'); });
});

check('6.14: a group with screens under it still opens its own screen from the Navigate sheet', function () {
  // 6.30: the grouped sheet row is a toggle only (data-navgrp, no data-navroute), because tapping it used to toggle the
  // group AND open the group's own screen in one tap. The group's own screen is now the first tile inside it.
  var grp = nav.match(/nav-route-group[^`]*`[^`]*`/);
  assert.ok(grp, 'group row found');
  assert.ok(grp[0].indexOf('data-navgrp') >= 0, 'group row lost its toggle');
  assert.ok(grp[0].indexOf('data-navroute') < 0, 'a group row must not also be a route: one tap, one action');
  assert.ok(/var MENU_SELF_TILE = \{ holdings: 'All holdings', family: 'Family & profiles', market: 'Live market', reports: 'Reports', settings: 'Settings' \}/.test(nav), 'every group keeps its own screen as its first tile');
  assert.ok(/tiles\.unshift\(Object\.assign\(\{\}, r, \{ label: SELF_TILE\[mr\[0\]\], sub: true \}\)\)/.test(nav), 'and that tile is built from the group route');
  // navigationRoutes in simple mode adds the group entry itself as a route
  assert.ok(/MENU_SIMPLE\.forEach\(r => \{ add\(r, false\)/.test(nav), 'simple routes dropped the group entries');
});

check('6.14: every screen has a top bar title (no fallback to the app name)', function () {
  var tm = shell.match(/const titles = \{([^}]+)\}/);
  assert.ok(tm, 'titles map found');
  var keys = {}, kr = /([a-zA-Z0-9_]+)\s*:/g, k;
  while ((k = kr.exec(tm[1]))) keys[k[1]] = 1;
  tabs.forEach(b => { assert.ok(keys[b.t], b.t + ' has no title: the top bar would show the app name on that screen'); });
});

check('6.15: the simple Navigate sheet names Reports explicitly', function () {
  // the Research & Tools group carries an explicit first tile labelled Reports that opens the reports screen
  assert.ok(/MENU_SELF_TILE = \{[^}]*reports: 'Reports'[^}]*\}/.test(nav), 'self-tile map missing: the word Reports is not in the simple sheet');
  assert.ok(/tiles\.unshift\(Object\.assign\(\{\}, r, \{ label: SELF_TILE\[mr\[0\]\], sub: true \}\)\)/.test(nav), 'self tile is not placed first in the group tiles');
});

process.exit(fails ? 1 : 0);
