/* MarketPulse Pro 7.191: the accounts list - one row per member-and-broker account with its value and its change,
 * under one total card. Pure logic, no DOM: Node (module.exports) compatible; js/app/portfolios-7-188.js draws it.
 *
 * He sent a portfolios screen from another app on 28 Dec with "Asa bhi chaye": a total with today's change and the
 * all-time gain, then every account as its own row, each opening to its holdings.
 *
 * The rules this file keeps, so the card at the top can never disagree with the rows under it:
 *  - an account's value is the sum of its holdings' values, and the total is the sum of the accounts, not a separate
 *    figure worked out a second way;
 *  - a holding with no market price from any source (priceSource 'cost') still counts at what it cost, because that is
 *    what its own card shows, but it adds no gain and no day change;
 *  - a holding valued by nature (a fixed deposit, an SGB or bond at face value) has no day change by nature - it is not
 *    "missing a price", so it is not counted against the account's change;
 *  - an account where nothing moved has no change to report, and says so with a count instead of a 0.00% that would
 *    read as flat. */
((root => {
  'use strict';
  function num(v) { v = +v; return isFinite(v) ? v : 0; }
  function psrc(r) { return (r && r.m && r.m.priceSource) || ''; }
  // a holding the market prices: it has a price of its own and that price is not just its cost
  function priced(r) { return !!(r && r.m && r.m.hasPrice && psrc(r) !== 'cost'); }
  // valued by nature: a fixed deposit or a bond at face value has no market move to report, ever
  function byNature(r) { const p = psrc(r); return !p || p === 'face'; }
  function costKnown(r) { return isFinite(+r.invested) && +r.invested > 0; }
  function dayKnown(r) { return priced(r) && r.m.dayKnown !== false && isFinite(r.dayChange); }
  function gainKnown(r) { return priced(r) && costKnown(r) && isFinite(r.pnl); }

  function zero() {
    return { n: 0, value: 0, invested: 0, pnl: 0, pnlBase: 0, pnlRows: 0, day: 0, dayBase: 0, dayRows: 0, unpriced: 0, dayMissing: 0, byNat: 0 };
  }
  function add(t, r) {
    t.n++;
    t.value += num(r.value);
    t.invested += num(r.invested);
    if (psrc(r) === 'cost') t.unpriced++;
    if (byNature(r)) t.byNat++;
    if (dayKnown(r)) { t.day += num(r.dayChange); t.dayBase += num(r.value) - num(r.dayChange); t.dayRows++; }
    else if (!byNature(r)) t.dayMissing++;
    if (gainKnown(r)) { t.pnl += num(r.pnl); t.pnlBase += num(r.invested); t.pnlRows++; }
  }
  function finish(t) {
    t.dayKnown = t.dayRows > 0;
    // an account made only of holdings valued by nature (a fixed deposit, a bond at face) has no day change because
    // nothing about it moves with the market - that is not a missing price and must not be worded as one
    t.allByNature = t.n > 0 && t.byNat === t.n;
    t.dayPct = (t.dayKnown && t.dayBase) ? t.day / Math.abs(t.dayBase) * 100 : NaN;
    t.gainKnown = t.pnlRows > 0;
    t.pnlPct = (t.gainKnown && t.pnlBase) ? t.pnl / Math.abs(t.pnlBase) * 100 : NaN;
    return t;
  }

  // rows: holding rows ({ memberId, member, invested, value, pnl, dayChange, m }) already filtered by the caller.
  // info(memberId) -> { name, sub } for the account's label. Accounts are sorted largest value first, like the folders
  // view, so the big accounts are the ones he sees first.
  function build(rows, info) {
    const accounts = [];
    const by = {};
    (rows || []).forEach(r => {
      const id = r.memberId || '__none';
      let a = by[id];
      if (!a) {
        const i = (info && info(id)) || {};
        a = by[id] = Object.assign(zero(), { id: id, name: i.name || r.member || 'No folder', sub: i.sub || '', rows: [] });
        accounts.push(a);
      }
      a.rows.push(r);
      add(a, r);
    });
    accounts.forEach(a => { finish(a); a.rows.sort((x, y) => { return num(y.value) - num(x.value); }); });
    accounts.sort((a, b) => { return b.value - a.value || String(a.name).localeCompare(String(b.name)); });
    const total = zero();
    accounts.forEach(a => {
      total.n += a.n; total.value += a.value; total.invested += a.invested;
      total.pnl += a.pnl; total.pnlBase += a.pnlBase; total.pnlRows += a.pnlRows;
      total.day += a.day; total.dayBase += a.dayBase; total.dayRows += a.dayRows;
      total.unpriced += a.unpriced; total.dayMissing += a.dayMissing;
    });
    finish(total);
    total.accounts = accounts.length;
    return { accounts: accounts, total: total };
  }

  const api = { build: build, priced: priced, byNature: byNature, dayKnown: dayKnown, gainKnown: gainKnown };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Portfolios = api;
}))(typeof window !== 'undefined' ? window : this);
