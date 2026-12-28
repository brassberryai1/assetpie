/* MarketPulse Pro · 7.186: a holding card that says what it is worth and what it cost, on one screen.
 *
 * He sent a card from another app on 28 Dec with "Sab is type ke chaye" - the same shape for every class he holds. Four
 * lines per holding: symbol with the overall gain; ATP (average cost) beside LTP (last price) with today's percentage;
 * shares or units beside today's gain; then a hairline and invested beside current value. Green with an up arrow when
 * it is up, red with a down arrow when it is down, and the dots beside the symbol stay.
 *
 * Every figure is one the app already holds for the row - no new arithmetic, no derived guess. A row without a price
 * shows a dash for LTP and for today, a row without a cost shows a dash for ATP and for the overall gain rather than a
 * fake 100%, and a mutual fund says Units where a share says Shares and NAV where a share says LTP.
 *
 * Layout only: this replaces the row markup on phone widths, nothing else. The list, its order, its filters and every
 * figure underneath are the same objects the table and the desktop row already use. */
'use strict';
(function () {
  var PHONE = '(max-width: 699px)';
  function phone() { try { return !!(window.matchMedia && window.matchMedia(PHONE).matches); } catch (e) { return false; } }
  function inr(v) { try { return C.fmtINR(v, 0); } catch (e) { return String(v); } }
  function inr2(v) { try { return C.fmtINR(v); } catch (e) { return String(v); } }
  function pct(v) { try { return C.fmtPct(v); } catch (e) { return String(v); } }
  function klass(n) { return (isFinite(n) && n > 0) ? 'gain' : ((isFinite(n) && n < 0) ? 'loss' : ''); }
  function arrow(n) { return (isFinite(n) && n > 0) ? '↑ ' : ((isFinite(n) && n < 0) ? '↓ ' : ''); }
  // the arrow already carries the direction, so the amount carries no second plus sign
  function signed(n) { return (isFinite(n) && n < 0 ? '−' : '') + inr(Math.abs(n)); }

  function card(r) {
    if (!r) return '';
    var ac = (C && C.assetClass) ? C.assetClass(r.h) : r.type;
    var isMf = ac === 'mf';
    var isStock = ac === 'stock';
    var isMetal = ac === 'sgb';
    var m = r.m || {};
    var h = r.h || {};
    var price = m.hasPrice ? +m.price : NaN;
    var units = isStock ? +h.qty : (isMf ? +(h.units || h.qty) : (+h.units || +h.qty || 0));
    var avg = isStock ? +h.avgPrice : (units > 0 && +r.invested > 0 ? +r.invested / units : +h.avgPrice || 0);
    var dayKnown = m.hasPrice && m.dayKnown !== false && isFinite(r.dayChange);
    var val = (isStock && h.position === 'short') ? m.marketValue : r.value;
    // Two truths the four lines must not contradict each other about (28 Dec):
    //  - the app's own summary counts a holding's invested amount, so ATP is printed only when that amount exists. A
    //    holding that carries a per-unit cost but no invested amount (digital gold and PPF in his book both do) says
    //    "no cost saved" instead of printing an ATP beside Invested ₹0.
    //  - a holding priced at cost (SGB with no live price: priceSource 'cost', value equal to invested) has no market
    //    move to report, so it reads "at cost, no market price" rather than a ₹0 (0.00%) that claims it has not moved.
    var priced = !!m.hasPrice && m.priceSource !== 'cost';
    var costKnown = isFinite(+r.invested) && +r.invested > 0;
    var pnlKnown = priced && costKnown && isFinite(r.pnl);
    var sym = isStock ? (C.stockLabel ? C.stockLabel(h) : h.symbol) : (r.name || '');
    var dot = (typeof memberDot === 'function') ? memberDot(r.memberId) : '';

    // line 1: the symbol, its dots, and the overall gain or loss
    var ov = pnlKnown
      ? '<span class="hc-ov ' + klass(r.pnl) + '">' + arrow(r.pnl) + signed(r.pnl) + ' (' + pct(r.pnlPct) + ')</span>'
      : (!costKnown
        ? '<span class="hc-ov muted" title="This holding has no saved invested amount, so there is no gain to show against one">no cost saved</span>'
        : '<span class="hc-ov muted" title="This holding has no market price, so its value is its cost and there is no gain or loss to report">at cost, no market price</span>');
    // line 2: average cost, last price with today's percentage
    var atp = (costKnown && avg > 0) ? inr2(avg) : '—';
    var ltpTxt = m.hasPrice ? (isMf ? C.fmtNum(price, 4) : inr2(price)) : '—';
    var ltpPct = dayKnown ? ' <i class="' + klass(r.dayChangePct) + '">(' + pct(r.dayChangePct) + ')</i>' : '';
    // line 3: shares or units, today's gain
    var qtyLbl = isStock ? 'Shares' : (isMetal ? 'Grams' : (units ? 'Units' : ''));
    var dayTxt = dayKnown
      ? '<b class="' + klass(r.dayChange) + '">' + arrow(r.dayChange) + signed(r.dayChange) + ' (' + pct(r.dayChangePct) + ')</b>'
      : '<b class="muted">—</b>';
    var qtyTxt = qtyLbl ? '<span>' + qtyLbl + ' ' + (isFinite(units) ? C.fmtNum(units, isStock ? 0 : 3) : '—') + '</span>' : '<span></span>';
    return '<div class="hcard" data-id="' + esc(r.id) + '">'
      + '<div class="hc-l1"><b class="hc-sym">' + esc(sym) + '</b>' + (dot ? ' ' + dot : '') + ov + '</div>'
      + '<div class="hc-l2"><span class="hc-k">' + (isMf ? 'ATP' : 'ATP') + ' ' + atp + '</span><span class="hc-k">' + (isMf ? 'NAV' : 'LTP') + ' ' + ltpTxt + ltpPct + '</span></div>'
      + '<div class="hc-l3">' + qtyTxt + '<span class="hc-k">Today\'s gain ' + dayTxt + '</span></div>'
      + '<div class="hc-l4"><span>Invested ' + inr(r.invested) + '</span><span>Current ' + (isFinite(val) ? inr(val) : '—') + '</span></div>'
      + '</div>';
  }

  // installed only on phone widths; the desktop row and every table stay exactly as they are
  var base = window.rowHtml;
  if (typeof base === 'function') {
    window.rowHtml = function (r, mode) {
      try {
        // 7.188: every class he holds gets the card - equity, mutual funds, SGB, bonds, digital gold, PPF, fixed
        // deposits and anything else on the list. He said "sab is type ke chaye" and meant all of it. A class with no
        // market price reads "at cost, no market price" and a class with no invested amount reads "no cost saved";
        // nothing is added to his book to make a row look fuller.
        if (phone() && mode !== 'day' && r && r.id) {
          var h = card(r);
          if (typeof isinFlag === 'function') h = isinFlag(h, r.h);
          return h;
        }
      } catch (e) { }
      return base.apply(this, arguments);
    };
  }
  window.HoldCard = { html: card, phone: phone };
})();
