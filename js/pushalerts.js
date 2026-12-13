/* MarketPulse Pro · 7.10: phone alerts (push) - pure logic shared by the app and tools/alerts-check.js.
 * The cloud sync is end-to-end encrypted, so the alert checker (a scheduled GitHub Action) cannot read it. Instead the
 * app keeps one small UNENCRYPTED Firestore doc, users/{uid}/alerts/config, holding only what the checker needs:
 * the Yahoo symbols of held stocks, FD maturity dates with the bank's short name, the thresholds, on/off flags and the
 * FCM device tokens. Never quantities, amounts, prices paid, PAN, folio or account numbers (tests/alerts.test.js).
 * Browser: window.PushAlerts. Node: module.exports. No DOM, no network. */
((root => {
  'use strict';
  const DAY = 86400000, IST = 330 * 60000;
  const DEFAULTS = { on: false, movePct: 3, fdDays: 7, fdOnDay: true };

  function num(v, d, lo, hi) { v = +v; return isFinite(v) && v >= lo && v <= hi ? v : d; }
  // S.settings.push -> clean prefs (missing / bad values fall back to the defaults)
  function prefsOf(settings) {
    const p = (settings && settings.push) || {};
    return { on: !!p.on, movePct: num(p.movePct, DEFAULTS.movePct, 0.5, 50), fdDays: Math.round(num(p.fdDays, DEFAULTS.fdDays, 0, 60)), fdOnDay: p.fdOnDay !== false };
  }

  // ---------- IST dates ----------
  function istDate(now) { return new Date(+now + IST).toISOString().slice(0, 10); }
  function istMinutes(now) { const d = new Date(+now + IST); return d.getUTCHours() * 60 + d.getUTCMinutes(); }
  function istWeekday(now) { return new Date(+now + IST).getUTCDay(); } // 0 Sunday … 6 Saturday
  function daysBetween(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY); }
  // NSE / BSE cash session 09:15-15:30 IST, plus a quarter hour so the run just after the close still checks
  function marketWindow(now) { const w = istWeekday(now), m = istMinutes(now); return w >= 1 && w <= 5 && m >= 555 && m <= 945; }

  // ---------- the alert list the app writes ----------
  // C is Core (js/core.js). Only symbols and FD dates + bank names leave the device.
  function buildConfig(S, prefs, C, now) {
    prefs = prefs || prefsOf(S && S.settings);
    const today = istDate(now || Date.now()), syms = {}, fdm = {};
    ((S && S.holdings) || []).forEach(h => {
      if (!h) return;
      if (h.type === 'stock') {
        if (C.holdingInactive(h) || !(+h.qty > 0)) return;
        const y = C.yahooSymbol(h.symbol, h.exchange);
        if (/^[A-Z0-9&_.\-^]+\.(NS|BO)$/.test(y)) syms[y] = 1;
      } else if (h.type === 'fd') {
        if (C.fdInactive(h)) return;
        const md = C.fdMaturityDate(h); if (!md) return;
        const date = C.isoDate(md); if (!date || date < today) return;
        const label = String(h.bankShort || h.bank || 'FD').replace(/[^\w &.()\-]/g, '').trim().slice(0, 40) || 'FD';
        const k = date + '|' + label; fdm[k] = fdm[k] || { date: date, label: label, n: 0 }; fdm[k].n++;
      }
    });
    const fds = Object.keys(fdm).sort().map(k => fdm[k]);
    return { v: '1', enabled: !!prefs.on, movePct: prefs.movePct, fdDays: prefs.fdDays, fdOnDay: !!prefs.fdOnDay, stocks: Object.keys(syms).sort(), fds: fds };
  }
  // a stable string of what the app owns in the doc, so an unchanged list is not rewritten on every save
  function configKey(cfg, token) { return JSON.stringify([cfg.enabled, cfg.movePct, cfg.fdDays, cfg.fdOnDay, cfg.stocks, cfg.fds, token || '']); }

  // ---------- Firestore REST value <-> plain JSON ----------
  function toValue(v) {
    if (v === null || v === undefined) return { nullValue: null };
    if (typeof v === 'boolean') return { booleanValue: v };
    if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(toValue) } };
    if (typeof v === 'object') return { mapValue: { fields: toFields(v) } };
    return { stringValue: String(v) };
  }
  function toFields(o) { const f = {}; Object.keys(o || {}).forEach(k => { f[k] = toValue(o[k]); }); return f; }
  function fromValue(v) {
    if (!v) return null;
    if ('stringValue' in v) return v.stringValue;
    if ('booleanValue' in v) return v.booleanValue;
    if ('integerValue' in v) return +v.integerValue;
    if ('doubleValue' in v) return +v.doubleValue;
    if ('arrayValue' in v) return ((v.arrayValue && v.arrayValue.values) || []).map(fromValue);
    if ('mapValue' in v) return fromFields((v.mapValue && v.mapValue.fields) || {});
    if ('timestampValue' in v) return v.timestampValue;
    return null;
  }
  function fromFields(f) { const o = {}; Object.keys(f || {}).forEach(k => { o[k] = fromValue(f[k]); }); return o; }
  // this device's token joins the others already in the doc (on) or leaves them (off)
  function mergeTokens(existing, token, on) {
    const out = (Array.isArray(existing) ? existing : []).filter(t => typeof t === 'string' && t && t !== token);
    if (on && token) out.push(token);
    return out.slice(-10);
  }

  // ---------- the checker's decisions ----------
  function shortSym(s) { return String(s).replace(/\.(NS|BO)$/, ''); }
  function fmtRs(n) { return '₹' + (+n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  // quotes: { 'RELIANCE.NS': { price, prevClose, time (ms of the last trade) } }. One alert per symbol per IST day.
  function moveAlerts(cfg, quotes, now) {
    const today = istDate(now), sent = cfg.lastSent || {}, th = +cfg.movePct || DEFAULTS.movePct, out = [];
    if (!cfg.enabled) return out;
    (cfg.stocks || []).forEach(sym => {
      const q = quotes && quotes[sym];
      if (!q || !(q.price > 0) || !(q.prevClose > 0)) return;
      if (q.time && istDate(q.time) !== today) return; // holiday / stale quote: yesterday's move is not news
      const pct = (q.price - q.prevClose) / q.prevClose * 100;
      if (Math.abs(pct) < th || sent[sym] === today) return;
      const up = pct > 0, s = shortSym(sym);
      out.push({ key: sym, title: (up ? '▲ ' : '▼ ') + s + ' ' + (up ? '+' : '') + pct.toFixed(1) + '% today', body: s + ' is ' + (up ? 'up ' : 'down ') + Math.abs(pct).toFixed(1) + '% today at ' + fmtRs(q.price) + '.', tag: 'move-' + s });
    });
    return out;
  }
  // FDs: once on the day N days before maturity and once on the maturity day, from 9:00 IST
  function fdAlerts(cfg, now) {
    const today = istDate(now), sent = cfg.lastSent || {}, out = [];
    if (!cfg.enabled || istMinutes(now) < 540) return out;
    const before = Math.round(+cfg.fdDays || 0);
    (cfg.fds || []).forEach(f => {
      if (!f || !f.date) return;
      const d = daysBetween(today, f.date);
      const due = (before > 0 && d === before) || (d === 0 && cfg.fdOnDay !== false);
      if (!due) return;
      const key = 'fd|' + f.date + '|' + f.label + '|' + d;
      if (sent[key] === today) return;
      const what = (f.n > 1 ? f.n + ' FDs' : 'Your FD') + ' with ' + f.label;
      out.push({ key: key, title: d === 0 ? 'FD matures today' : 'FD matures in ' + d + ' days', body: d === 0 ? what + ' ' + (f.n > 1 ? 'mature' : 'matures') + ' today. Renew it or move the money.' : what + ' ' + (f.n > 1 ? 'mature' : 'matures') + ' on ' + f.date.split('-').reverse().join('-') + '.', tag: 'fd-' + f.date });
    });
    return out;
  }
  // forget dedupe marks older than keepDays so the doc stays small
  function pruneSent(sent, now, keepDays) {
    const today = istDate(now), out = {};
    Object.keys(sent || {}).forEach(k => { const v = sent[k]; if (typeof v === 'string' && daysBetween(v, today) <= (keepDays || 40)) out[k] = v; });
    return out;
  }

  const PushAlerts = { DEFAULTS: DEFAULTS, prefsOf: prefsOf, istDate: istDate, istMinutes: istMinutes, daysBetween: daysBetween, marketWindow: marketWindow,
    buildConfig: buildConfig, configKey: configKey, toValue: toValue, toFields: toFields, fromValue: fromValue, fromFields: fromFields, mergeTokens: mergeTokens,
    moveAlerts: moveAlerts, fdAlerts: fdAlerts, pruneSent: pruneSent, shortSym: shortSym };
  if (typeof module !== 'undefined' && module.exports) module.exports = PushAlerts;
  else root.PushAlerts = PushAlerts;
}))(typeof window !== 'undefined' ? window : globalThis);
