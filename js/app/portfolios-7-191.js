/* MarketPulse Pro · 7.191: the accounts list - a total card, then one row per account, each opening to its holdings.
 *
 * He sent a portfolios screen from another app on 28 Dec with "Asa bhi chaye": the total with today's change and the
 * all-time gain at the top, then a row per member-and-broker account with its value and its change, each row opening
 * to that account's holdings - and those holdings are the same four-line card 7.187 put on the phone, so a holding
 * looks the same wherever it appears.
 *
 * Phone widths only, and it is a view of the same rows the list already shows: the figures are the holdings' own
 * value, gain and day change, the accounts are his own members and brokers, and the total is the sum of the accounts
 * (js/portfolios.js). Nothing is recalculated a second way and nothing is invented: an account whose holdings have no
 * price today says so instead of printing a 0.00% that would read as flat. */
'use strict';
(function () {
  function inr(v) { try { return C.fmtINR(v); } catch (e) { return String(v); } }
  function pct(v) { try { return C.fmtPct(v); } catch (e) { return String(v); } }
  function klass(n) { return (isFinite(n) && n > 0) ? 'gain' : ((isFinite(n) && n < 0) ? 'loss' : ''); }
  function arrow(n) { return (isFinite(n) && n > 0) ? '↑ ' : ((isFinite(n) && n < 0) ? '↓ ' : ''); }
  // the arrow already carries the direction, so the amount carries no second plus sign
  function signed(n) { return (isFinite(n) && n < 0 ? '−' : '') + inr(Math.abs(n)); }
  function note(n, what) { return '<div class="pf-note">' + n + ' holding' + (n === 1 ? '' : 's') + ' ' + what + '</div>'; }

  // the account's label: his own person and broker, in the app's own words ("Rhythm Dugar · Groww")
  function accountInfo(mid) {
    const m = (typeof member === 'function') ? member(mid) : null;
    if (!m) return { name: 'No folder', sub: '' };
    const p = (m.personId && typeof person === 'function') ? person(m.personId) : null;
    const fl = (typeof folderLabel === 'function') ? folderLabel(m, p) : '';
    let name = m.name || '';
    if (p && fl && name && name.indexOf(fl) < 0) name = p.name + ' · ' + fl;
    if (!name) name = fl || 'No folder';
    return { name: name, sub: '' };
  }

  // one account's change: the figure, or the plain truth that nothing here has a price today
  function changeHtml(a) {
    if (!a.dayKnown) {
      // a fixed deposit or a bond at face has no day change by nature; only a holding that should have a price and has
      // none is "no price today", the same split the 7.187 card makes
      if (a.allByNature) return '<span class="pf-day muted" title="Everything here is valued at its own amount - a deposit or a bond at face - so there is no market price and no day change to report">at cost, no market price</span>';
      return '<span class="pf-day muted" title="No holding in this account has a price for today">— no price today</span>';
    }
    return '<span class="pf-day ' + klass(a.day) + '" data-amt>' + arrow(a.day) + signed(a.day) + ' (' + pct(a.dayPct) + ')</span>';
  }
  function gainHtml(t) {
    if (!t.gainKnown) return '<span class="pf-day muted" title="No holding here carries a saved cost, so there is no gain to show against one">— no cost saved</span>';
    return '<span class="pf-day ' + klass(t.pnl) + '" data-amt>' + arrow(t.pnl) + signed(t.pnl) + ' (' + pct(t.pnlPct) + ')</span>';
  }

  function html(rows, opts) {
    opts = opts || {};
    if (!window.Portfolios) return '';
    const built = Portfolios.build(rows, accountInfo);
    const t = built.total;
    if (!built.accounts.length) return '';
    const open = S.settings.foldOpen || {};
    const eye = '<button type="button" class="pf-eye" data-pfeye="1" aria-label="' + (S.settings.hideAmt ? 'Show amounts' : 'Hide amounts') + '" title="' + (S.settings.hideAmt ? 'Show amounts' : 'Hide amounts') + '">' + (S.settings.hideAmt ? '🙈' : '👁') + '</button>';
    let h = '<div class="pf-card">'
      + '<div class="pf-head"><span class="pf-title">Portfolios</span>' + eye + '</div>'
      + '<div class="pf-big" data-amt><b>' + inr(t.value) + '</b></div>'
      + '<div class="pf-tline">' + changeHtml(t) + '<span class="pf-lbl">' + esc(typeof dayWord === 'function' ? dayWord() : 'Today') + '</span></div>'
      + '<div class="pf-tline">' + gainHtml(t) + '<span class="pf-lbl">All time</span></div>'
      + (t.dayMissing ? note(t.dayMissing, 'without a price today') : '')
      + '</div>';
    h += '<div class="pf-accts">';
    built.accounts.forEach((a, i) => {
      const key = 'f:' + a.id;
      const on = !!(window.FoldTree && FoldTree.isOpen(open, key));
      h += '<section class="pf-acct' + (on ? ' open' : '') + '">'
        + '<button type="button" class="pf-ah" data-pfacct="' + esc(key) + '" aria-expanded="' + on + '" aria-controls="pf_b' + i + '">'
        + '<span class="pf-an"><b>' + esc(a.name) + '</b>'
        + '<small class="pf-as"><span class="pf-av" data-amt>' + inr(a.value) + '</span>' + changeHtml(a) + '</small></span>'
        + '<span class="pf-chev" aria-hidden="true">›</span></button>'
        + '<div class="pf-ab" id="pf_b' + i + '"' + (on ? '' : ' hidden') + '>'
        + (a.dayMissing ? note(a.dayMissing, 'here without a price today, so they are not in this change') : '')
        + cboxHtml('pf-' + a.id, a.rows.map(r => { return rowHtml(r); }).join(''), a.rows.length)
        + '</div></section>';
    });
    h += '</div>';
    h += '<p class="hint">' + built.accounts.length + ' account' + (built.accounts.length === 1 ? '' : 's') + ' · ' + t.n + ' holding' + (t.n === 1 ? '' : 's') + '. Tap an account to open it; tap a holding for its full detail. The total is the sum of the accounts above it.</p>';
    return h;
  }

  function bind(el, again) {
    $$('[data-pfacct]', el).forEach(b => {
      b.onclick = () => {
        const key = b.getAttribute('data-pfacct');
        S.settings.foldOpen = FoldTree.setOpen(S.settings.foldOpen, key, undefined);
        save();
        const on = FoldTree.isOpen(S.settings.foldOpen, key);
        const body = $('#' + b.getAttribute('aria-controls'), el);
        if (body) body.hidden = !on;
        b.setAttribute('aria-expanded', String(on));
        if (b.parentNode) b.parentNode.classList.toggle('open', on);
      };
    });
    const eye = $('[data-pfeye]', el);
    if (eye) eye.onclick = () => { S.settings.hideAmt = !S.settings.hideAmt; save(); applyPrivacy(); again(); };
  }

  window.PortfoliosView = { html: html, bind: bind };
})();
