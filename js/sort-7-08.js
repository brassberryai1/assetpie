/* MarketPulse Pro 7.08 · sort menu for the three holdings panels: Equity Stocks, Mutual funds, Fixed deposits.
 * The way in is a small sliders button joined to the right end of the search row, with a dot on its corner when a
 * non-default order is in force. It opens a compact panel beside it (not a sheet over the screen): each criterion is
 * a row with its two directions side by side, High to Low / Low to High (A to Z / Z to A for names), and RESET and
 * APPLY sit at the foot. The list behind stays in view while the panel is open.
 * The choice is kept per panel in S.settings.sortP, so the Stocks tab, the Mutual funds tab and the FD tab each
 * remember their own order and never change each other. Classic script: globals shared with the other js/app files. */
'use strict';
var SortMenu = (function () {
  // core = the orders he named, in his order; more = the app's other existing orders, kept behind one tap
  var CFG = {
    stock: {
      title: 'Equity Stocks',
      core: ['invested', 'name', 'price', 'high52', 'low52', 'pnl', 'pnlPct', 'winAmt', 'winPct'],
      more: ['value', 'day', 'dayPct', 'member', 'type', 'broker']
    },
    mf: {
      title: 'Mutual funds',
      core: ['invested', 'name', 'price', 'pnl', 'pnlPct', 'winAmt', 'winPct'],
      more: ['value', 'day', 'dayPct', 'member', 'type', 'broker'],
      note: 'A fund has one NAV a day, so <b>52-week high</b> and <b>52-week low</b> do not apply here and are left out.'
    },
    fd: {
      title: 'Fixed deposits',
      core: ['invested', 'name', 'maturity', 'value', 'pnl', 'pnlPct', 'winAmt', 'winPct'],
      more: [],
      note: 'A deposit has no market price, so <b>price</b>, <b>52-week high</b> and <b>52-week low</b> do not apply here and are left out.'
    }
  };
  // the Home drill-down sheets (Equity Stocks / Mutual funds / Fixed deposits) keep an order of their own, so
  // changing one there never moves the Stocks tab, and the other way round
  CFG.sheetStock = { title: 'Equity Stocks', core: CFG.stock.core.slice(), more: CFG.stock.more.slice() };
  CFG.sheetMf = { title: 'Mutual funds', core: CFG.mf.core.slice(), more: CFG.mf.more.slice(), note: CFG.mf.note };
  CFG.sheetFd = { title: 'Fixed deposits', core: CFG.fd.core.slice(), more: [], note: CFG.fd.note };

  // ascLbl / descLbl: what each direction is called on that row. dir: the direction the first button gives.
  var ROW = {
    invested: { n: 'Amount invested', i: 'box', ascLbl: 'Low to High', descLbl: 'High to Low', dir: 'desc' },
    name: { n: 'Alphabetical', i: 'az', ascLbl: 'A to Z', descLbl: 'Z to A', dir: 'asc' },
    price: { n: 'Price', i: 'tag', ascLbl: 'Low to High', descLbl: 'High to Low', dir: 'desc' },
    high52: { n: '52-week high', i: 'up', ascLbl: 'Low to High', descLbl: 'High to Low', dir: 'desc' },
    low52: { n: '52-week low', i: 'down', ascLbl: 'Low to High', descLbl: 'High to Low', dir: 'desc' },
    pnl: { n: 'Return (\u20B9)', i: 'rupee', ascLbl: 'Low to High', descLbl: 'High to Low', dir: 'desc' },
    pnlPct: { n: 'Return (%)', i: 'pct', ascLbl: 'Low to High', descLbl: 'High to Low', dir: 'desc' },
    winAmt: { n: 'Change in {W} (\u20B9)', i: 'win', ascLbl: 'Low to High', descLbl: 'High to Low', dir: 'desc' },
    winPct: { n: 'Change in {W} (%)', i: 'win', ascLbl: 'Low to High', descLbl: 'High to Low', dir: 'desc' },
    value: { n: 'Value today', i: 'box', ascLbl: 'Low to High', descLbl: 'High to Low', dir: 'desc' },
    day: { n: 'Day change', i: 'trend', ascLbl: 'Low to High', descLbl: 'High to Low', dir: 'desc' },
    dayPct: { n: 'Day change (%)', i: 'trend', ascLbl: 'Low to High', descLbl: 'High to Low', dir: 'desc' },
    member: { n: 'Folder / member', i: 'folder', ascLbl: 'A to Z', descLbl: 'Z to A', dir: 'asc' },
    type: { n: 'Asset type', i: 'tag', ascLbl: 'A to Z', descLbl: 'Z to A', dir: 'asc' },
    broker: { n: 'Broker / platform', i: 'folder', ascLbl: 'A to Z', descLbl: 'Z to A', dir: 'asc' },
    maturity: { n: 'Maturity', i: 'cal', ascLbl: 'Soonest first', descLbl: 'Latest first', dir: 'asc' }
  };
  var ICON = {
    box: '<rect x="3.5" y="7" width="17" height="12.5" rx="2.2"/><path d="M3.5 11h17M7 7V4.6"/>',
    az: '<path d="M4 15.5 7.4 5.5 10.8 15.5M5.2 12.4h4.4M14 5.5h5.4L14 15.5h5.4"/>',
    tag: '<path d="M12.6 3.6H20v7.4l-8.4 8.4a1.6 1.6 0 0 1-2.3 0L3.6 13.7a1.6 1.6 0 0 1 0-2.3Z"/><circle cx="16.4" cy="7.6" r="1.3"/>',
    up: '<path d="M12 19.5V5M6.2 10.8 12 5l5.8 5.8"/>',
    down: '<path d="M12 4.5V19M6.2 13.2 12 19l5.8-5.8"/>',
    rupee: '<path d="M7 4.6h10M7 9h10M16.4 4.6c0 3-2.6 4.4-6.2 4.4H7l7.6 6.4"/>',
    pct: '<path d="M6 18 18 6"/><circle cx="7.4" cy="7.4" r="2.4"/><circle cx="16.6" cy="16.6" r="2.4"/>',
    win: '<circle cx="12" cy="12" r="8.4"/><path d="M12 7.6V12l3 2"/>',
    trend: '<path d="M3.5 16.5 9 11l3.4 3.4L20.5 6.3M20.5 6.3h-4.8M20.5 6.3v4.8"/>',
    folder: '<path d="M3.5 7.2A1.7 1.7 0 0 1 5.2 5.5h3.6l2 2.4h8a1.7 1.7 0 0 1 1.7 1.7v7.7a1.7 1.7 0 0 1-1.7 1.7H5.2a1.7 1.7 0 0 1-1.7-1.7Z"/>',
    cal: '<rect x="3.6" y="5.6" width="16.8" height="14.8" rx="2.2"/><path d="M3.6 10h16.8M8.2 3.6v4M15.8 3.6v4"/>'
  };

  function cfg(lock) { return CFG[lock] || null; }
  function row(k) { return ROW[k] || { n: k, ascLbl: 'Low to High', descLbl: 'High to Low', dir: 'desc' }; }
  function listOf(lock, which) {
    var c = cfg(lock);
    if (!c) return [];
    return (which === 'more' ? c.more : c.core).filter(function (k) { return !!ROW[k]; });
  }
  function hasRow(lock, k) { return listOf(lock, 'core').concat(listOf(lock, 'more')).indexOf(k) >= 0; }

  // the window the app is on right now (Home's Return Window), as a short token: 1D, 6M, 1Y, or 1Y\u20136M
  function winTok() {
    var s = (typeof LED_STOPS !== 'undefined' && LED_STOPS) ? LED_STOPS : null;
    var from = (typeof ledFrom === 'number') ? ledFrom : 5;
    var to = (typeof ledTo === 'number') ? ledTo : 0;
    if (!s) return 'the period';
    if (to === 0) return from === 0 ? '1D' : s[from][1];
    return s[to][1] + '\u2013' + s[from][1];
  }
  function nameOf(k) { return String(row(k).n).replace('{W}', winTok()); }

  // the saved choice for this panel, or the panel's own default until he picks one
  function state(lock) {
    var p = S && S.settings && S.settings.sortP ? S.settings.sortP[lock] : null;
    if (p && p.k && hasRow(lock, p.k)) return { k: p.k, d: (p.d === 'asc' ? 'asc' : 'desc') };
    if (DEF[lock]) return { k: DEF[lock].k, d: DEF[lock].d };
    return { k: (S && S.settings && S.settings.sort) || 'value', d: (S && S.settings && S.settings.sortDir === 'asc') ? 'asc' : 'desc' };
  }
  function setState(lock, k, d) {
    if (!S.settings.sortP) S.settings.sortP = {};
    S.settings.sortP[lock] = { k: k, d: (d === 'asc' ? 'asc' : 'desc') };
    save();
  }
  // the panel's own order: the one the dot on the button is measured against
  var DEF = {
    fd: { k: 'maturity', d: 'asc' },          // a deposit list is about when it matures
    sheetStock: { k: 'value', d: 'desc' },    // the Home sheets open on value, biggest first
    sheetMf: { k: 'value', d: 'desc' },
    sheetFd: { k: 'value', d: 'desc' }
  };
  function defaultKey(lock) {
    if (DEF[lock]) return DEF[lock].k;
    // the order the panel showed before this menu existed: the app's own global sort
    var g = (S && S.settings && S.settings.sort) || 'value';
    return hasRow(lock, g) ? g : 'value';
  }
  function dirText(k, d) {
    if (k === 'name' || k === 'member' || k === 'type' || k === 'broker') return d === 'asc' ? 'A to Z' : 'Z to A';
    if (k === 'maturity') return d === 'asc' ? 'Soonest first' : 'Latest first';
    return d === 'asc' ? 'Low to High' : 'High to Low';
  }

  // the app's own honesty line for the window, in its own numbers - we never invent a change figure
  function winNote() {
    try {
      if (typeof ledBreakWin !== 'function') return '';
      var W = ledBreakWin();
      if (!W || !W.needHist) return '';
      var bits = [];
      if (isFinite(W.cover)) bits.push('covers ' + Math.round(W.cover) + '% of value');
      if (W.total && W.total.miss) bits.push(W.total.miss + ' holding' + (W.total.miss === 1 ? '' : 's') + ' with no price history for this window');
      return bits.join(' \u00B7 ');
    } catch (e) { return ''; }
  }

  // the way in: a small square button joined to the right end of the search row, dot on its corner when a
  // non-default order is in force (his reference: sliders glyph, red dot)
  function pillHtml(lock) {
    var st = state(lock);
    var nm = nameOf(st.k);
    var on = st.k !== defaultKey(lock);
    return '<button type="button" class="s7-ibtn" id="sortBtn" data-dir="' + st.d + '" data-on="' + (on ? '1' : '0') + '"' +
      ' aria-haspopup="dialog" aria-expanded="false" aria-label="Sort: ' + esc(nm) + ', ' + esc(dirText(st.k, st.d)) +
      (on ? ', a sort is on' : '') + '. Change the sort order">' +
      '<svg class="s7-isl" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<path d="M4 7h10M18 7h2M4 12h3M11 12h9M4 17h12M20 17h0" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>' +
      '<circle cx="16" cy="7" r="2.1" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
      '<circle cx="9" cy="12" r="2.1" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
      '<circle cx="18" cy="17" r="2.1" fill="none" stroke="currentColor" stroke-width="1.9"/></svg>' +
      (on ? '<i class="s7-badge" aria-hidden="true"></i>' : '') + '</button>';
  }

  // ---------------- the panel ----------------
  var pop = null;   // { el, bd, lock, rows, again, k, d, more }
  var closeT = null;

  function iconHtml(name) {
    var d = ICON[name] || ICON.box;
    return '<svg class="s7-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor"' +
      ' stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
  }

  function critRowHtml(k, pend) {
    var r = row(k);
    // the row's own direction goes first (High to Low, A to Z, Soonest first), the other second
    var d1 = (r.dir === 'asc') ? 'asc' : 'desc';
    var d2 = (d1 === 'asc') ? 'desc' : 'asc';
    var l1 = (d1 === 'asc') ? r.ascLbl : r.descLbl;
    var l2 = (d2 === 'asc') ? r.ascLbl : r.descLbl;
    var on1 = pend.k === k && pend.d === d1;
    var on2 = pend.k === k && pend.d === d2;
    return '<div class="s7-row' + (pend.k === k ? ' on' : '') + '" data-s7row="' + esc(k) + '">' +
      '<div class="s7-rn">' + iconHtml(r.i) + '<span>' + esc(nameOf(k)) + '</span></div>' +
      '<div class="s7-pair">' +
      '<button type="button" class="s7-pb' + (on1 ? ' on' : '') + '" data-s7k="' + esc(k) + '" data-s7d="' + d1 + '" aria-pressed="' + on1 + '">' + esc(l1) + '</button>' +
      '<button type="button" class="s7-pb' + (on2 ? ' on' : '') + '" data-s7k="' + esc(k) + '" data-s7d="' + d2 + '" aria-pressed="' + on2 + '">' + esc(l2) + '</button>' +
      '</div></div>';
  }

  function bodyHtml(lock) {
    var c = cfg(lock);
    var core = listOf(lock, 'core');
    var more = listOf(lock, 'more');
    var pend = { k: pop.k, d: pop.d };
    var x = '<div class="s7-rows">' + core.map(function (k) { return critRowHtml(k, pend); }).join('') + '</div>';
    // the app's own honesty line for the window, right under the two period rows it is about
    if (pop.k === 'winAmt' || pop.k === 'winPct') {
      var wn = winNote();
      if (wn) x += '<p class="s7-note s7-note-win">' + esc(wn) + ' \u00B7 those rows sort to the end, they are not counted as zero.</p>';
    }
    if (more.length) {
      var inMore = more.indexOf(pop.k) >= 0;
      x += '<button type="button" class="s7-more' + (pop.more ? ' open' : '') + (inMore ? ' on' : '') + '" id="s7More" aria-expanded="' + pop.more + '">' +
        '<span>More orders</span><i>' + (inMore ? esc(nameOf(pop.k)) : more.length) + '</i><em></em></button>';
      if (pop.more) x += '<div class="s7-rows s7-rows-more">' + more.map(function (k) { return critRowHtml(k, pend); }).join('') + '</div>';
    }
    if (c.note) x += '<p class="s7-note">' + c.note + '</p>';
    return x;
  }

  function render(opt) {
    if (!pop) return;
    var c = cfg(pop.lock);
    var prev = $('.s7-scroll', pop.el);
    var keepTop = prev ? prev.scrollTop : 0;
    pop.el.innerHTML =
      '<div class="s7-hd"><span class="s7-ttl">Sort \u00B7 ' + esc(c.title) + '</span>' +
      '<button type="button" class="s7-x" id="s7Close" aria-label="Close">\u00D7</button></div>' +
      '<div class="s7-scwrap"><div class="s7-scroll">' + bodyHtml(pop.lock) + '</div>' +
      '<div class="s7-fade" id="s7Fade" aria-hidden="true"><i></i></div></div>' +
      '<div class="s7-ft">' +
      '<button type="button" class="s7-reset" id="s7Reset">RESET</button>' +
      '<button type="button" class="s7-apply" id="s7Apply">APPLY</button>' +
      '</div>';
    var sc = $('.s7-scroll', pop.el);
    bind();
    place();   // place() measures the panel with no height cap, so the scroll position is set after it
    if (sc) {
      sc.scrollTop = keepTop;   // a tap must not throw the list back to the top
      // a tap reveals the row it just chose, so the pending choice is never off screen
      if (opt === 'reveal') {
        var rEl = $('[data-s7row="' + pop.k + '"]', sc);
        if (rEl) {
          var sr = sc.getBoundingClientRect();
          var rr = rEl.getBoundingClientRect();
          if (rr.top < sr.top) sc.scrollTop += (rr.top - sr.top) - 6;
          else if (rr.bottom > sr.bottom) sc.scrollTop += (rr.bottom - sr.bottom) + 6;
        }
      }
    }
    updateFade();
  }

  // the list scrolls inside the panel, so say so: a soft fade (and a chevron) while there is more below
  function updateFade() {
    if (!pop) return;
    var sc = $('.s7-scroll', pop.el);
    var fd = $('#s7Fade', pop.el);
    if (!sc || !fd) return;
    var more = (sc.scrollHeight - sc.clientHeight - sc.scrollTop) > 6;
    fd.classList.toggle('on', more);
  }

  function bind() {
    if (!pop) return;
    var el = pop.el;
    $$('[data-s7k]', el).forEach(function (b) {
      b.onclick = function () {
        pop.k = b.getAttribute('data-s7k');
        pop.d = b.getAttribute('data-s7d');
        render('reveal');
      };
    });
    var more = $('#s7More', el);
    if (more) more.onclick = function () { pop.more = !pop.more; render(); };
    var rs = $('#s7Reset', el);
    if (rs) rs.onclick = function () {
      pop.k = defaultKey(pop.lock);
      pop.d = (pop.lock === 'fd') ? 'asc' : 'desc';
      pop.more = listOf(pop.lock, 'more').indexOf(pop.k) >= 0;
      render();
      var sc = $('.s7-scroll', pop.el);
      if (sc) sc.scrollTop = 0;
    };
    var ap = $('#s7Apply', el);
    if (ap) ap.onclick = function () {
      var again = pop.again;
      setState(pop.lock, pop.k, pop.d);
      closePop();
      if (typeof again === 'function') again();
    };
    var x = $('#s7Close', el);
    if (x) x.onclick = function () { closePop(); };
    var sc = $('.s7-scroll', el);
    if (sc) {
      sc.addEventListener('scroll', updateFade, { passive: true });
      setTimeout(updateFade, 30);
      updateFade();
    }
  }

  // the panel sits beside the button: right-aligned to it, never past either edge, and never over the search row
  function place() {
    if (!pop) return;
    var btn = $('#sortBtn');
    var el = pop.el;
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var w = Math.min(320, vw - 24);
    el.style.width = w + 'px';
    el.style.maxHeight = 'none';
    el.style.visibility = 'hidden';
    el.style.left = '0px';
    el.style.top = '0px';
    var nat = el.offsetHeight;
    var r = btn ? btn.getBoundingClientRect() : { top: 90, bottom: 132, right: vw - 12, left: vw - 60 };
    var left = Math.round(Math.min(Math.max(10, r.right - w), vw - w - 10));
    var below = Math.max(0, Math.round(vh - r.bottom - 12));
    var above = Math.max(0, Math.round(r.top - 12));
    var under = below >= Math.min(nat, 320) || below >= above;
    var cap = Math.round(vh * 0.62);   // a compact panel: it scrolls inside instead of growing over the screen
    var room = Math.max(200, Math.min(under ? below : above, cap));
    el.style.maxHeight = Math.round(room) + 'px';
    var h = el.offsetHeight;
    var top = under ? Math.round(r.bottom + 10) : Math.round(Math.max(10, r.top - 10 - h));
    el.style.left = left + 'px';
    el.style.top = top + 'px';
    el.style.visibility = 'visible';
  }

  function closePop() {
    if (!pop) return;
    var el = pop.el;
    var bd = pop.bd;
    var btn = $('#sortBtn');
    if (btn) btn.setAttribute('aria-expanded', 'false');
    el.classList.add('closing');
    if (bd) bd.classList.add('closing');
    pop = null;
    clearTimeout(closeT);
    closeT = setTimeout(function () { el.remove(); if (bd) bd.remove(); }, 220);
  }

  function open(lock, rows, again) {
    var c = cfg(lock);
    if (!c) return;
    if (pop) { closePop(); return; }   // tapping the button again closes the panel
    var bd = document.createElement('div');
    bd.className = 's7-bd-hit';
    document.body.appendChild(bd);
    var el = document.createElement('div');
    el.className = 's7-pop';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Sort ' + c.title);
    document.body.appendChild(el);
    var st = state(lock);
    // the order in force may sit under "More orders": open it so the chosen row is always visible
    pop = { el: el, bd: bd, lock: lock, rows: rows, again: again, k: st.k, d: st.d,
      more: listOf(lock, 'more').indexOf(st.k) >= 0 };
    bd.onclick = function () { closePop(); };
    el.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePop(); });
    render();
    var btn = $('#sortBtn');
    if (btn) btn.setAttribute('aria-expanded', 'true');
    var first = $('.s7-pb.on', el) || $('.s7-pb', el);
    if (first) { try { first.focus({ preventScroll: true }); } catch (e) { } }
    // a scroll would leave the panel behind, so it closes instead of floating loose
    setTimeout(function () { window.addEventListener('scroll', onScroll, { passive: true }); }, 60);
  }
  function onScroll() {
    if (!pop) { window.removeEventListener('scroll', onScroll); return; }
    closePop();
  }
  window.addEventListener('resize', function () { if (pop) place(); });

  return {
    get: state, state: state, set: setState, pillHtml: pillHtml, open: open, close: closePop,
    cfg: cfg, label: nameOf, winTok: winTok, defaultKey: defaultKey
  };
})();
