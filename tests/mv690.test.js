/* node tests/mv690.test.js - 6.90: the card counts the run, and a stopped scan says why.
 *
 * The coverage card used to describe the preset ("22 of 33 checks ran") while the table under it said, for the same
 * screen, that a check could not be computed for a single company. Two numbers on one screen, disagreeing, with the
 * friendlier one on top. The card now counts the run that is on screen, from the same rows the table is built from:
 * every company, some companies (named, with the count), no company, and the checks no free source can answer - and
 * those are never counted as run. Before a run the card says what the screens CAN check, never that anything ran.
 *
 * The scan also used to swallow an expired token or a rate limit as "this company had no data", so a scan that died
 * at company 12 looked exactly like a portfolio where nothing could be read. It now stops with one sentence naming
 * how many companies it reached, keeps what it read, and that sentence is actually rendered.
 */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var fails = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + ': ' + e.message); } }
var root = path.join(__dirname, '..');
var SRC = fs.readFileSync(path.join(root, 'js/app/research/screener.js'), 'utf8');

var condsSrc = SRC.match(/var SCR_CONDS = \{[\s\S]*?\n\};/)[0];
var covSrc = SRC.match(/function scrCheckCoverage\(rows, ids\) \{[\s\S]*?\n\}/)[0];
var runSrc = SRC.match(/function scrRunCoverage\(rows, ids\) \{[\s\S]*?\n\}/)[0];
var namesSrc = SRC.match(/function scrCovNames\(list, lang, max\) \{[\s\S]*?\n\}/)[0];
var htmlSrc = SRC.match(/function scrRunCoverageHtml\(rows, ids\) \{[\s\S]*?\n\}/)[0];
var donutSrc = SRC.match(/function chartDonut\(parts, size\) \{[\s\S]*?\n\}/)[0];   // 6.97: the split is a donut
var fatalSrc = SRC.match(/function scrFatalLine\(kind, done, total\) \{[\s\S]*?\n\}/)[0];

function build() {
  var bi = function (en, hi) { return en; };
  var esc = function (s) { return String(s); };
  return new Function('bi', 'esc', condsSrc + '\n' + covSrc + '\n' + runSrc + '\n' + donutSrc + '\n' + namesSrc + '\n' + htmlSrc + '\n' + fatalSrc +
    '; return {cov: scrRunCoverage, html: scrRunCoverageHtml, fatal: scrFatalLine};')(bi, esc);
}
var M = build();

function rowWith(map) {
  return { checks: Object.keys(map).map(function (id) { return { id: id, state: map[id][0], why_en: map[id][1] || '' }; }) };
}

// ---------- the card counts the run ----------
check('a check no company could be computed for is named under "could not be computed", never as run', function () {
  var rows = [
    rowWith({ sales5: ['pass'], cfo_np: ['na', 'no cash flow statement came back'] }),
    rowWith({ sales5: ['fail'], cfo_np: ['na', 'no cash flow statement came back'] }),
    rowWith({ sales5: ['pass'], cfo_np: ['na', 'no cash flow statement came back'] })
  ];
  var h = M.html(rows, ['sales5', 'cfo_np']);
  // 6.95: the same count is read off the bar key now, not a sentence
  assert.ok(/<b>1<\/b> ran for every company/.test(h), h);
  assert.ok(/Could not be computed for any company: 1/.test(h), h);
  assert.ok(/Could not be computed for any company: 1[^\n]*Cash from operations/.test(h), h);
  // the failing check is a real answer, so it counts as run even though nobody passed it
  assert.ok(!/Ran for some companies only/.test(h), 'nothing should be partial here: ' + h);
});

check('a check that ran for some companies is said in words, with how many, not folded into "checked"', function () {
  var rows = [
    rowWith({ cfo_np: ['pass'] }),
    rowWith({ cfo_np: ['fail'] }),
    rowWith({ cfo_np: ['na', 'no cash flow statement came back'] })
  ];
  var h = M.html(rows, ['cfo_np']);
  // 6.95: the count moved from a sentence to the bar key
  assert.ok(/<b>0<\/b> ran for every company/.test(h), h);
  assert.ok(/Ran for some companies only: 1/.test(h), h);
  assert.ok(/\(2 of 3\)/.test(h), h);
});

check('a check free data cannot answer is counted on its own line and never as run', function () {
  var rows = [
    rowWith({ sales5: ['pass'], pledged: ['na', 'no pledged field'] }),
    rowWith({ sales5: ['pass'], pledged: ['na', 'no pledged field'] })
  ];
  var c = M.cov(rows, ['sales5', 'pledged']);
  assert.strictEqual(c.all, 1, 'only sales5 ran for everyone');
  assert.strictEqual(c.struct, 1, 'pledged is a free-data gap, not a data failure');
  assert.strictEqual(c.none, 0, 'pledged must not be counted as a company-level failure');
  var h = M.html(rows, ['sales5', 'pledged']);
  // 6.95: the four keep their own segment and their names, in one muted line
  assert.ok(/<b>1<\/b> no free source can answer/.test(h), h);
  assert.ok(/Not possible, named: Pledged shares below 5%/.test(h), h);
});

check('the card says how many companies had a check their own data could not answer', function () {
  var rows = [rowWith({ sales5: ['pass'] }), rowWith({ sales5: ['na', 'only four years of statements'] })];
  var c = M.cov(rows, ['sales5']);
  assert.strictEqual(c.gap, 1);
  assert.ok(/1 companies had at least one check their own data could not answer/.test(M.html(rows, ['sales5'])));
});

check('the four structural checks never inflate the gap count either', function () {
  var rows = [rowWith({ sales5: ['pass'], roce5: ['na', 'no five year average'], piotroski: ['na', 'not enough lines'] })];
  assert.strictEqual(M.cov(rows, ['sales5', 'roce5', 'piotroski']).gap, 0);
});

check('with no rows the card returns nothing, so it can never claim a run that did not happen', function () {
  assert.strictEqual(M.html([], ['sales5']), '');
});

// ---------- the card is wired to the run, not to the preset ----------
check('the card body renders the run when a run is on screen and the capability line only before one', function () {
  assert.ok(/if \(runRows\) x \+= scrRunCoverageHtml\(runRows, runIds\);/.test(SRC), 'the card must use the run');
  assert.ok(/var runRows = SCR_STATE\.rows\.length \? SCR_STATE\.rows : \(\(SCR_MKT\.busy && SCR_MKT\.covRows/.test(SRC),
    'while a scan runs, the card must count the rows the table below is already showing');
});

check('the pre-run line says what can be checked, and never that a check ran', function () {
  var line = SRC.match(/function scrCoverageLine\(\) \{[\s\S]*?\n\}/)[0];
  assert.ok(!/checks ran/.test(line), 'the capability line must not say "ran": ' + line);
  assert.ok(/can be computed from this data/.test(line));
});

check('the preset hint under the card also states capability, not results', function () {
  assert.ok(/from the free data the app can check ' \+ pc\.solid/.test(SRC));
  assert.ok(!/conditions: ' \+ pc\.solid \+ ' checked/.test(SRC), 'the old "9 checked" wording claimed results');
});

// ---------- a stopped scan says why ----------
check('a token that stops working mid-scan stops the scan instead of counting companies as missing', function () {
  assert.ok(/if \(e && \(e\.kind === 'token' \|\| e\.kind === 'rate'\)\) \{ SCR_MKT\.stop = true; if \(!SCR_MKT\.fatalKind\) SCR_MKT\.fatalKind = e\.kind; return null; \}/.test(SRC),
    'the token/rate branch must stop the scan and record why');
  var miss = SRC.match(/\}, function \(e\) \{[\s\S]*?SCR_MKT\.missing\+\+; return null;/)[0];
  assert.ok(/fatalKind = e\.kind; return null; \}\n\s+SCR_MKT\.missing\+\+/.test(miss),
    'missing++ must only be reached by an ordinary per-company failure');
});

check('the sentence names how many companies it reached and says what was kept', function () {
  var t = M.fatal('token', 12, 500);
  assert.ok(/stopped working at 12 of 500 companies/.test(t), t);
  assert.ok(/Every company already read is kept/.test(t), t);
  assert.ok(/Save the token again/.test(t), t);
  var r = M.fatal('rate', 300, 500);
  assert.ok(/rate limit was reached/.test(r), r);
  assert.ok(/300 of 500/.test(r), r);
});

check('the sentence is set at the end, where the final count is known, and is shown on the card', function () {
  assert.ok(/if \(SCR_MKT\.fatalKind\) \{ SCR_MKT\.err = scrFatalLine\(SCR_MKT\.fatalKind, SCR_MKT\.done, SCR_MKT\.total\)/.test(SRC));
  assert.ok(/if \(SCR_MKT\.err\) x \+= '<div class="small warn-t" role="alert">'/.test(SRC),
    'the scan error used to be set and never rendered');
});

check('a stopped scan is recorded as stopped, so the card cannot call itself complete', function () {
  assert.ok(/stopped: !!SCR_MKT\.stop/.test(SRC));
});

// ---------- the quota ----------
check('the scan pauses for the Upstox quota instead of running into a 429 that empties the screen', function () {
  assert.ok(/if \(1900 - SCR_MKT\.quota\.used < cost\)/.test(SRC));
  assert.ok(/SCR_MKT\.waitUntil = nowMs \+ waitMs;/.test(SRC));
  assert.ok(/Waiting for the Upstox quota to reset at /.test(SRC), 'the wait must be visible');
  // the arithmetic that makes this necessary: a full Nifty 500 at five endpoints is over the 2,000-per-30-minutes budget
  assert.ok(500 * 5 > 2000, 'the whole point: 2,500 requests against a 2,000 budget');
});

console.log(fails ? '\n' + fails + ' failed' : '\nall mv690 checks passed');
process.exit(fails ? 1 : 0);
