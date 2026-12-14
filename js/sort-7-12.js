/* MarketPulse Pro 7.12 · Sort for the Home Portfolio breakdown sheets (Equity Stocks, Mutual Funds, Fixed Deposits,
 * SGBs, Bonds, Other). Replaces the 7.08 side panel (js/sort-7-08.js) with one clearly labelled "Sort" button in the
 * sheet header that opens a bottom sheet laid out like a broker's "Sort By" sheet: each order is a section with an
 * icon and a title and its two directions side by side as pills, RESET and APPLY at the foot.
 * The return orders follow the Return Window chosen on Home ("Return in 1 Year (%)" becomes "Return in 3 Months (%)").
 * The choice is kept per sheet in S.settings.sortP (the same place 7.08 kept it), so each sheet remembers its order.
 * The comparator part is pure and is exported for Node tests (tests/7.12.test.js). */
'use strict';
var SheetSort = (function () {
  // t: the title on the sort sheet ({W} = the Return Window), s: the short name in "Sorted: ...", alpha: A to Z orders
  var META = {
    name: { t: 'Alphabetical', s: 'Name', i: 'az', alpha: true },
    winPct: { t: 'Return in {W} (%)', s: 'Return {W} %', i: 'win' },
    winAmt: { t: 'Return in {W} (\u20B9)', s: 'Return {W} \u20B9', i: 'win' },
    dayPct: { t: 'Today\u2019s change (%)', s: 'Today\u2019s change %', i: 'trend' },
    day: { t: 'Today\u2019s gain / loss (\u20B9)', s: 'Today\u2019s gain/loss \u20B9', i: 'trend' },
    value: { t: 'Market value', s: 'Market value', i: 'box' },
    invested: { t: 'Invested value', s: 'Invested value', i: 'box' },
    pnl: { t: 'Overall gain / loss (\u20B9)', s: 'Overall gain/loss \u20B9', i: 'rupee' },
    pnlPct: { t: 'Overall gain / loss (%)', s: 'Overall gain/loss %', i: 'pct' },
    avg: { t: 'Average buy price', s: 'Avg buy price', i: 'tag' },
    ltp: { t: 'Latest price (LTP)', s: 'LTP', i: 'tag' }
  };
  var KEYS = ['name', 'winPct', 'winAmt', 'dayPct', 'day', 'value', 'invested', 'pnl', 'pnlPct', 'avg', 'ltp'];
  // orders a class has no data for: a deposit has no market price and no day move
  var HIDE = { fd: ['dayPct', 'day', 'avg', 'ltp'], other: ['dayPct', 'day', 'avg', 'ltp'] };
  // 7.08 keys that mean the same thing here
  var OLD = { price: 'ltp' };
  var DEF = { k: 'value', d: 'desc' };

  // "1 Year" -> "Return in 1 Year"; "All time" -> "Return, all time"; "1M \u2013 1Y" -> "Return 1M \u2013 1Y"
  function winText(W) { return String(W || 'the period'); }
  function label(k, W) {
    var m = META[k];
    if (!m) return String(k);
    var w = winText(W);
    var t = m.t;
    if (/all time/i.test(String(W || ''))) t = t.replace('Return in {W}', 'Return, all time');
    else if (/[\u2013-]/.test(String(W || ''))) t = t.replace('Return in {W}', 'Return {W}');
    return t.replace('{W}', w);
  }
  function shortLabel(k, W) {
    var m = META[k];
    if (!m) return String(k);
    var t = m.s;
    if (/all time/i.test(String(W || ''))) t = t.replace('Return {W}', 'Return all time');
    return t.replace('{W}', winText(W));
  }
  // the label on each pill, and the direction the first pill gives
  function dirLabels(k) {
    var a = META[k] && META[k].alpha;
    return a ? [{ d: 'asc', l: 'A to Z' }, { d: 'desc', l: 'Z to A' }] : [{ d: 'desc', l: 'High to Low' }, { d: 'asc', l: 'Low to High' }];
  }
  function dirWords(k, d) {
    var a = META[k] && META[k].alpha;
    if (a) return d === 'desc' ? 'Z to A' : 'A to Z';
    return d === 'asc' ? 'low to high' : 'high to low';
  }
  function summary(k, d, W) { return 'Sorted: ' + shortLabel(k, W) + ', ' + dirWords(k, d); }

  // ctx.win(r) -> { pct, amt } over the Home Return Window (supplied by js/app/home.js)
  function num(v) { return (v === null || v === undefined || v === '') ? NaN : +v; }
  function valueOf(r, k, ctx) {
    if (!r) return NaN;
    var h = r.h || {};
    var m = r.m || {};
    var cls = r.cls || h.type;
    switch (k) {
      case 'name': return String(r.name || '').toLowerCase();
      case 'winPct': case 'winAmt': {
        var w = ctx && typeof ctx.win === 'function' ? ctx.win(r) : null;
        var v = w ? num(k === 'winPct' ? w.pct : w.amt) : NaN;
        return isFinite(v) ? v : NaN;
      }
      case 'dayPct': return r.type === 'fd' || cls === 'fd' ? NaN : num(r.dayChangePct);
      case 'day': return r.type === 'fd' || cls === 'fd' ? NaN : num(r.dayChange);
      case 'value': return num(r.value);
      case 'invested': return num(r.invested);
      case 'pnl': return num(r.pnl);
      case 'pnlPct': return num(r.pnlPct);
      case 'avg': {
        // 7.27: a merged stock row carries its own weighted average across every lot; use it before the single holding's
        if (isFinite(num(r.avg)) && num(r.avg) > 0) return num(r.avg);
        if (r.type === 'mf') { var u = num(h.units); var inv = num(r.invested); return (u > 0 && inv > 0) ? inv / u : NaN; }
        var a = num(h.avgPrice);
        if (!(a > 0)) a = num(h.issuePrice);
        return a > 0 ? a : NaN;
      }
      case 'ltp': { var p = num(m.price); return p > 0 ? p : NaN; }
    }
    return NaN;
  }
  function missing(v) { return typeof v === 'number' ? !isFinite(v) : (v === '' || v === null || v === undefined); }
  // stable sort; a row with no value for the order goes to the bottom whichever way the list runs
  function sortRows(rows, k, d, ctx) {
    var dir = d === 'asc' ? 1 : -1;
    var list = (rows || []).map(function (r, i) { return { r: r, i: i, v: valueOf(r, k, ctx) }; });
    list.sort(function (a, b) {
      var na = missing(a.v);
      var nb = missing(b.v);
      if (na || nb) return na && nb ? a.i - b.i : (na ? 1 : -1);
      var c = (typeof a.v === 'string') ? a.v.localeCompare(b.v) : (a.v < b.v ? -1 : (a.v > b.v ? 1 : 0));
      if (c === 0) {
        // ties: biggest value first, then the list's own order
        var tv = (+b.r.value || 0) - (+a.r.value || 0);
        return tv || (a.i - b.i);
      }
      return c * dir;
    });
    return list.map(function (x) { return x.r; });
  }
  // the orders this sheet offers: the class's own, and only those at least one holding has a figure for
  function options(cls, rows, ctx) {
    var hide = HIDE[cls] || [];
    return KEYS.filter(function (k) {
      if (hide.indexOf(k) >= 0) return false;
      if (k === 'name') return true;
      return (rows || []).some(function (r) { return !missing(valueOf(r, k, ctx)); });
    });
  }
  // a saved choice, made safe for this sheet (old 7.08 keys mapped, an order the sheet does not offer -> default)
  function norm(p, opts) {
    var k = p && p.k ? (OLD[p.k] || p.k) : DEF.k;
    var d = p && p.d === 'asc' ? 'asc' : (p && p.d === 'desc' ? 'desc' : DEF.d);
    if (opts && opts.indexOf(k) < 0) return { k: DEF.k, d: DEF.d };
    if (!META[k]) return { k: DEF.k, d: DEF.d };
    return { k: k, d: d };
  }
  function isDefault(st) { return !st || (st.k === DEF.k && st.d === DEF.d); }

  // ---------------- browser part ----------------
  var ICON = {
    box: '<rect x="3.5" y="7" width="17" height="12.5" rx="2.2"/><path d="M3.5 11h17M7 7V4.6"/>',
    az: '<path d="M4 15.5 7.4 5.5 10.8 15.5M5.2 12.4h4.4M14 5.5h5.4L14 15.5h5.4"/>',
    tag: '<path d="M12.6 3.6H20v7.4l-8.4 8.4a1.6 1.6 0 0 1-2.3 0L3.6 13.7a1.6 1.6 0 0 1 0-2.3Z"/><circle cx="16.4" cy="7.6" r="1.3"/>',
    rupee: '<path d="M7 4.6h10M7 9h10M16.4 4.6c0 3-2.6 4.4-6.2 4.4H7l7.6 6.4"/>',
    pct: '<path d="M6 18 18 6"/><circle cx="7.4" cy="7.4" r="2.4"/><circle cx="16.6" cy="16.6" r="2.4"/>',
    win: '<circle cx="12" cy="12" r="8.4"/><path d="M12 7.6V12l3 2"/>',
    trend: '<path d="M3.5 16.5 9 11l3.4 3.4L20.5 6.3M20.5 6.3h-4.8M20.5 6.3v4.8"/>'
  };
  function svg(name) {
    return '<svg class="s12-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (ICON[name] || ICON.box) + '</svg>';
  }
  function h(s) { return (typeof esc === 'function') ? esc(s) : String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function state(lock, opts) {
    var p = (typeof S !== 'undefined' && S && S.settings && S.settings.sortP) ? S.settings.sortP[lock] : null;
    return norm(p, opts);
  }
  function setState(lock, st) {
    if (!S.settings.sortP) S.settings.sortP = {};
    S.settings.sortP[lock] = { k: st.k, d: st.d === 'asc' ? 'asc' : 'desc' };
    if (typeof save === 'function') save();
  }
  // the way in: a labelled pill in the sheet header, with a dot while an order other than "Market value, high to low" is on
  function buttonHtml(st, W) {
    var on = !isDefault(st);
    return '<button type="button" class="chip s12-btn' + (on ? ' on' : '') + '" data-s12sort="1" aria-haspopup="dialog" aria-label="Sort. ' + h(summary(st.k, st.d, W)) + '">' +
      '<svg class="s12-bic" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4v16M3.5 16.5 7 20l3.5-3.5M17 20V4M13.5 7.5 17 4l3.5 3.5"/></svg>' +
      '<span>Sort</span>' + (on ? '<i class="s12-dot" aria-hidden="true"></i>' : '') +
      ((typeof newDot === 'function') ? newDot('s12-sort') : '') + '</button>';
  }
  // o: { lock, title, rows, cls, ctx, W, onApply(st) }
  function open(o) {
    if (typeof openSheet !== 'function') return;
    try { if (typeof markSeen === 'function') markSeen('s12-sort'); } catch (e) { }
    var opts = options(o.cls, o.rows, o.ctx);
    var pend = state(o.lock, opts);
    openSheet('Sort by', function (body, entry) {
      function paint() {
        body.innerHTML = '<div class="s12">' +
          '<p class="s12-for">' + h(o.title) + ' \u00B7 return window: <b>' + h(o.W) + '</b></p>' +
          opts.map(function (k) {
            return '<section class="s12-sec' + (pend.k === k ? ' on' : '') + '"><div class="s12-st">' + svg(META[k].i) + '<span>' + h(label(k, o.W)) + '</span></div>' +
              '<div class="s12-pair">' + dirLabels(k).map(function (x) {
                var sel = pend.k === k && pend.d === x.d;
                return '<button type="button" class="chip s12-pb' + (sel ? ' on' : '') + '" data-s12k="' + k + '" data-s12d="' + x.d + '" aria-pressed="' + sel + '">' + h(x.l) + '</button>';
              }).join('') + '</div></section>';
          }).join('') +
          '<p class="s12-note">Holdings with no figure for the chosen order (for example no price history for this window) stay at the bottom.</p>' +
          '<div class="s12-ft"><button type="button" class="btn ghost" data-s12reset="1">RESET</button><button type="button" class="btn" data-s12apply="1">APPLY</button></div>' +
          '</div>';
        Array.prototype.forEach.call(body.querySelectorAll('[data-s12k]'), function (b) {
          b.onclick = function () {
            var top = body.scrollTop;
            pend = { k: b.getAttribute('data-s12k'), d: b.getAttribute('data-s12d') };
            paint();
            body.scrollTop = top;
            var nb = body.querySelector('[data-s12k="' + pend.k + '"][data-s12d="' + pend.d + '"]');
            if (nb) { try { nb.focus({ preventScroll: true }); } catch (e) { } }
          };
        });
        body.querySelector('[data-s12reset]').onclick = function () { pend = { k: DEF.k, d: DEF.d }; paint(); body.scrollTop = 0; };
        body.querySelector('[data-s12apply]').onclick = function () {
          setState(o.lock, pend);
          if (typeof closeEntry === 'function') closeEntry(entry); else if (typeof closeTop === 'function') closeTop();
          if (typeof o.onApply === 'function') o.onApply(pend);
        };
      }
      paint();
    }, '', { size: 'form' });
  }

  return {
    KEYS: KEYS, META: META, HIDE: HIDE, DEF: DEF,
    label: label, shortLabel: shortLabel, summary: summary, dirLabels: dirLabels, dirWords: dirWords,
    valueOf: valueOf, sortRows: sortRows, options: options, norm: norm, isDefault: isDefault,
    state: state, set: setState, buttonHtml: buttonHtml, open: open
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = SheetSort;
