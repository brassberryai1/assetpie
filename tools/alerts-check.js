#!/usr/bin/env node
/* MarketPulse Pro · 7.10: phone-alerts checker, run by .github/workflows/alerts.yml (Node 20, built-ins only).
 * Reads every users/{uid}/alerts/config doc (symbols, FD dates, thresholds, FCM tokens; never amounts), fetches the day's
 * move from Yahoo's v8 chart during IST market hours, sends FCM HTTP v1 messages, records lastSent so each stock alerts at
 * most once a day and each FD reminder once, and drops tokens FCM reports UNREGISTERED.
 * Auth: service-account JSON in env FIREBASE_SERVICE_ACCOUNT -> signed JWT -> OAuth access token (no SDK).
 * Missing secret: logs one line and exits 0. Decisions live in js/pushalerts.js (tested in tests/alerts.test.js). */
'use strict';
const crypto = require('crypto');
const P = require('../js/pushalerts.js');

const SCOPE = 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging';
function b64url(x) { return Buffer.from(x).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function signJwt(sa, now) {
  const iat = Math.floor((now || Date.now()) / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({ iss: sa.client_email, scope: SCOPE, aud: 'https://oauth2.googleapis.com/token', iat: iat, exp: iat + 3600 }));
  const sig = crypto.createSign('RSA-SHA256').update(head + '.' + claim).sign(sa.private_key);
  return head + '.' + claim + '.' + b64url(sig);
}
async function accessToken(sa) {
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + signJwt(sa) });
  const j = await r.json();
  if (!r.ok || !j.access_token) throw new Error('OAuth token: ' + (j.error_description || j.error || r.status));
  return j.access_token;
}
// all alert docs: a collection-group query on "alerts", keeping only .../alerts/config
async function listConfigs(project, tok) {
  const r = await fetch('https://firestore.googleapis.com/v1/projects/' + project + '/databases/(default)/documents:runQuery', {
    method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'alerts', allDescendants: true }] } }) });
  if (!r.ok) throw new Error('Firestore query ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return (await r.json()).filter(x => x.document && /\/users\/[^/]+\/alerts\/config$/.test(x.document.name))
    .map(x => ({ name: x.document.name, cfg: P.fromFields(x.document.fields || {}) }));
}
async function patchDoc(name, fields, tok) {
  const q = Object.keys(fields).map(k => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&');
  const r = await fetch('https://firestore.googleapis.com/v1/' + name + '?' + q, { method: 'PATCH', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: fields }) });
  if (!r.ok) throw new Error('Firestore write ' + r.status + ' ' + (await r.text()).slice(0, 200));
}
// Yahoo v8 chart -> { price, prevClose, time } (same .NS / .BO symbols the app uses)
function parseChart(j) {
  const m = j && j.chart && j.chart.result && j.chart.result[0] && j.chart.result[0].meta;
  if (!m || !(m.regularMarketPrice > 0)) return null;
  const prev = m.previousClose > 0 ? m.previousClose : m.chartPreviousClose;
  return { price: +m.regularMarketPrice, prevClose: +prev || 0, time: m.regularMarketTime ? m.regularMarketTime * 1000 : 0 };
}
async function quote(sym) {
  try {
    const r = await fetch('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(sym) + '?range=1d&interval=1d', { headers: { 'User-Agent': 'Mozilla/5.0 (MarketPulse alerts)' } });
    return r.ok ? parseChart(await r.json()) : null;
  } catch (e) { return null; }
}
// FCM HTTP v1 data message (sw.js shows it). Returns 'ok' | 'gone' (remove token) | 'error'
function fcmBody(token, a) { return { message: { token: token, data: { title: a.title, body: a.body, tag: a.tag || '' }, webpush: { headers: { Urgency: 'high', TTL: '7200' } } } }; }
function fcmGone(status, j) {
  const e = (j && j.error) || {};
  return status === 404 || (e.details || []).some(d => d && d.errorCode === 'UNREGISTERED');
}
async function send(project, tok, token, a) {
  const r = await fetch('https://fcm.googleapis.com/v1/projects/' + project + '/messages:send', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(fcmBody(token, a)) });
  if (r.ok) return 'ok';
  let j = null; try { j = await r.json(); } catch (e) { }
  return fcmGone(r.status, j) ? 'gone' : 'error';
}

async function main(now) {
  now = now || Date.now();
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw || !raw.trim()) { console.log('alerts: FIREBASE_SERVICE_ACCOUNT is not set, nothing to do (see docs/SETUP.md).'); return; }
  const sa = JSON.parse(raw), project = process.env.FIREBASE_PROJECT || sa.project_id;
  const tok = await accessToken(sa);
  const docs = (await listConfigs(project, tok)).filter(d => d.cfg.enabled && (d.cfg.tokens || []).length);
  const market = P.marketWindow(now), quotes = {};
  if (market) {
    const syms = [...new Set(docs.flatMap(d => d.cfg.stocks || []))];
    for (const s of syms) { const q = await quote(s); if (q) quotes[s] = q; }
  }
  console.log('alerts: ' + docs.length + ' user(s), market ' + (market ? 'open, ' + Object.keys(quotes).length + ' quote(s)' : 'closed') + ', ' + P.istDate(now) + ' ' + P.istMinutes(now) + ' min IST');
  let sent = 0;
  for (const d of docs) {
    const list = (market ? P.moveAlerts(d.cfg, quotes, now) : []).concat(P.fdAlerts(d.cfg, now));
    if (!list.length) continue;
    let tokens = d.cfg.tokens.slice();
    const marks = Object.assign({}, d.cfg.lastSent || {}), today = P.istDate(now);
    for (const a of list) {
      let ok = false;
      for (const t of tokens.slice()) {
        const res = await send(project, tok, t, a);
        if (res === 'ok') { ok = true; sent++; } else if (res === 'gone') tokens = tokens.filter(x => x !== t);
      }
      if (ok) marks[a.key] = today;
    }
    const fields = { lastSent: P.toValue(P.pruneSent(marks, now)) };
    if (tokens.length !== d.cfg.tokens.length) fields.tokens = P.toValue(tokens);
    await patchDoc(d.name, fields, tok);
  }
  console.log('alerts: sent ' + sent + ' notification(s).');
}

module.exports = { signJwt: signJwt, parseChart: parseChart, fcmBody: fcmBody, fcmGone: fcmGone, main: main };
if (require.main === module) main().catch(e => { console.error('alerts: ' + e.message); process.exit(1); });
