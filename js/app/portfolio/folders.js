/* MarketPulse Pro · folders and profiles: broker tags, demat details, undo snapshots, folder operations, accounts audit
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
function folderPathOf(mid) { const m = member(mid); return m ? folderPath(m) : 'No folder'; }
function newMainPerson(name) {
  const used = {}; S.persons.forEach(o => { used[o.color] = 1; });
  const col = Charts.PALETTE.filter(c => { return !used[c]; })[0] || Charts.PALETTE[S.persons.length % Charts.PALETTE.length];
  const np = { id: `p_${C.uid()}`, name: name, entity: C.entityGuess(name), relation: '', color: col, profile: {}, aliases: [] };
  S.persons.push(np); return np;
}
function organiseSuggestions() { return C.suggestOrganise ? C.suggestOrganise(S, pid => { return personFolders(pid).length > 0; }) : []; }
var KINDS = [['demat', 'Demat / broking'], ['mf', 'Mutual funds'], ['fd', 'Fixed deposits'], ['other', 'Other (PPF, EPF, gold…)']];
function kindLabel(k) { return (KINDS.filter(x => { return x[0] === k; })[0] || KINDS[0])[1]; }
// ================= 2.7.1: accounts check, broker tags, profile management, undo snapshots =================
// Broker tags a sub-folder can carry: [canonical source label (matches statement detection), short display name, folder kind]
var BROKER_TAGS = [['Kotak Securities', 'Kotak', 'demat'], ['ICICI Direct', 'ICICI', 'demat'], ['Mehta Equities', 'Mehta', 'demat'], ['Angel One', 'Angel One', 'demat'], ['Zerodha', 'Zerodha', 'demat'], ['IFA Planet', 'IFA Planet', 'mf'], ['Bank/FD', 'Bank / FD', 'fd'], ['Other', 'Other', 'demat']];
function brokerTag(b) { const c = C.brokerCanon(b); return BROKER_TAGS.filter(t => { return t[0] === c; })[0] || null; }
function brokerShort(b) { const t = brokerTag(b); if (t) return t[1]; const c = C.brokerCanon(b); return c || ''; }
// The name shown for a sub-folder under its main name: "Kotak", "ICICI", "Mehta", "IFA Planet"...
function folderLabel(m, p) {
  p = p || person(m.personId);
  let s = shortFolderName(m, p);
  if (m.broker && s && C.sameSource(s, m.broker)) s = brokerShort(m.broker);
  if (!s || (p && C.personKey(s) === C.personKey(p.name))) s = m.broker ? brokerShort(m.broker) : 'Main account';
  return s;
}
// 2.11.0: broker / platform of a fund and demat ids of a sub-folder
function mfPlatformOf(h) { return C.mfPlatform(h, member(h.memberId)); }
function platformGroups(rows) {
  const by = {};
  const out = [];
  rows.forEach(r => {
    const k = mfPlatformOf(r.h) || '__none';
    let g = by[k];
    if (!g) { g = by[k] = { key: k, label: k === '__none' ? 'Broker not set' : k, n: 0, inv: 0, val: 0, rows: [], people: [] }; out.push(g); }
    g.n++;g.inv += r.invested;g.val += r.value;g.rows.push(r);
    const m = member(r.memberId);
    const p = m && person(m.personId);
    if (p && g.people.indexOf(p.name) < 0) g.people.push(p.name);
  });
  return out.sort((a, b) => { return b.val - a.val; });
}
function dematOf(m) { return m && m.dpId ? { dpId: m.dpId, clientId: m.dpClientId || '', depository: m.depository || (/^IN/i.test(m.dpId) ? 'NSDL' : 'CDSL'), boId: m.boid || '' } : null; }
// in-app: DP ID shown in full (it names the depository participant), client ID masked to the last 4 with tap to reveal
function dematHtml(m, opts) {
  opts = opts || {};
  const d = dematOf(m);
  if (!d) return opts.empty === false ? '' : '<span class="dm-line dm-none">🆔 DP ID / Client ID not added</span>';
  return `<span class="dm-line">🆔 <b>${esc(d.depository)}</b> · DP ID ${esc(d.dpId)} · Client ID ${(d.clientId ? maskedHtml(d.clientId) : '<span class="muted">—</span>')}${(m.clientId && opts.ucc !== false ? ` · Trading code ${maskedHtml(m.clientId)}` : '')}</span>`;
}
function showDemat(m) { return !!m && (!!m.dpId || (needsDemat(m) && m.kind === 'demat')); }
function needsDemat(m) { return !!m && m.kind !== 'fd' && m.kind !== 'other' && C.brokerCanon(m.broker) !== 'Bank/FD'; }
function dematFieldsHtml(m) {
  const d = dematOf(m) || { dpId: m.dpId || '', clientId: m.dpClientId || '' };
  return `<div class="section-title">Demat account (DP ID &amp; Client ID)</div><div class="grid2">${fld('DP ID', inp('dm_dp', d.dpId, 'text', 'autocapitalize="characters" autocomplete="off" placeholder="IN300214 or 12081600"'))}${fld('Client ID (demat)', inp('dm_cl', d.clientId, 'text', 'inputmode="numeric" autocomplete="off" placeholder="8 digits"'))}</div>${fld('Trading / UCC code (broker login, optional)', inp('dm_ucc', m.clientId || '', 'text', 'autocapitalize="characters" autocomplete="off" placeholder="e.g. R123456"'))}<div class="hint dm-hint" id="dm_hint"></div><div class="section-title">Account holder details</div>${fld('DP / depository participant', inp('dm_dpname', m.dpName || '', 'text', 'autocomplete="off" placeholder="e.g. Mehta Equities Private Limited"'))}<div class="grid2">${fld('Holder type', inp('dm_htype', m.holderType || '', 'text', 'autocomplete="off" placeholder="Individual / Resident"'))}${fld('Account status', inp('dm_status', m.accountStatus || '', 'text', 'autocomplete="off" placeholder="Active"'))}</div><div class="grid2">${fld('Second holder', inp('dm_h2', m.secondHolder || '', 'text', 'autocomplete="off"'))}${fld('Third holder', inp('dm_h3', m.thirdHolder || '', 'text', 'autocomplete="off"'))}</div><div class="grid2">${fld('Nominee registered', `<select id="dm_nom"><option value="">—</option>${['Yes', 'No'].map(o => { return `<option${(m.nominee === o ? ' selected' : '')}>${o}</option>`; }).join('')}</select>`)}${fld('Branch', inp('dm_branch', m.branch || '', 'text', 'autocomplete="off"'))}</div>${fld('Holdings as on (last statement)', inp('dm_asof', m.stmtAsOn || '', 'text', 'autocomplete="off" placeholder="dd/mm/yyyy"'))}`;
}
var DEMAT_EXTRA = [['dm_dpname', 'dpName'], ['dm_htype', 'holderType'], ['dm_status', 'accountStatus'], ['dm_h2', 'secondHolder'], ['dm_h3', 'thirdHolder'], ['dm_nom', 'nominee'], ['dm_branch', 'branch'], ['dm_asof', 'stmtAsOn']];
function bindDematFields(body) {
  const hint = $('#dm_hint', body); if (!hint) return;
  function upd() {
    const dp = $('#dm_dp', body).value;
    const cl = $('#dm_cl', body).value;
    if (!dp.trim() && !cl.trim()) { hint.innerHTML = 'NSDL: DP ID “IN” + 6 digits and an 8-digit Client ID. CDSL: 16-digit BO ID (paste it in DP ID: it is split into DP ID + Client ID). Shown on the CDSL / NSDL statement, CAS or the broker\'s profile page.'; hint.className = 'hint dm-hint'; return; }
    const r = C.dematFields(dp, cl);
    hint.className = `hint dm-hint${(r.warn ? ' warn-t' : ' gain')}`;
    hint.innerHTML = (r.depository ? `<b>${esc(r.depository)}</b> detected` : 'Depository not recognised') + (r.valid ? ` · BO ID ${esc(r.boId)}` : '') + (r.warn ? ` · ⚠ ${esc(r.warn)} (saved anyway)` : '');
  }
  $('#dm_dp', body).oninput = upd; $('#dm_cl', body).oninput = upd;
  $('#dm_dp', body).onblur = function () { const r = C.parseDemat(this.value); if (r && r.valid && !$('#dm_cl', body).value.trim()) { this.value = r.dpId; $('#dm_cl', body).value = r.clientId; upd(); } };
  upd();
}
function readDematFields(body) { const g = id => { const e = $(`#${id}`, body); return e ? e.value.trim() : null; }; if (g('dm_dp') === null) return null; const v = { dp: g('dm_dp'), cl: g('dm_cl'), ucc: g('dm_ucc'), extra: {} }; DEMAT_EXTRA.forEach(f => { const x = g(f[0]); if (x !== null) v.extra[f[1]] = x; }); return v; }
function applyDemat(m, v) {
  if (!v) return;
  const r = C.dematFields(v.dp, v.cl);
  if (!v.dp && !v.cl) { delete m.dpId; delete m.dpClientId; delete m.depository; delete m.boid; }
  else { m.dpId = r.dpId; m.dpClientId = r.clientId; if (r.depository) m.depository = r.depository; else delete m.depository; if (r.valid) m.boid = r.boId; }
  if (v.ucc !== null && v.ucc !== undefined) { if (v.ucc) m.clientId = v.ucc.toUpperCase(); else delete m.clientId; }
  Object.keys(v.extra || {}).forEach(k => { if (v.extra[k]) m[k] = v.extra[k]; else delete m[k]; });
}
function idNorm(v) { const r = C.parseDemat(v); return r && r.valid ? r.boId : String(v || '').replace(/\s+/g, '').toUpperCase(); }
function folderPath(m) { const p = person(m.personId); return (p ? p.name + ' › ' : '') + folderLabel(m, p); }
function isTradable(h) { return h.type === 'stock' || h.type === 'mf'; }
function srcKey(s) { return C.brokerCanon(s) || ''; }

// ---- undo snapshots (localStorage fp_state_v1_snaps, last 6 changes) ----
var SNAP_KEY = STATE_KEY + '_snaps';
function snapList() { try { return JSON.parse(localStorage.getItem(SNAP_KEY)) || []; } catch (e) { return []; } }
function snapWrite(list) {
  list = list.slice();
  while (true) {
    try { if (list.length) localStorage.setItem(SNAP_KEY, JSON.stringify(list)); else localStorage.removeItem(SNAP_KEY); return true; }
    catch (e) { if (list.length <= 1) return false; list.shift(); }
  }
}
function snapPush(label) {
  const rec = { at: Date.now(), label: label, appVersion: APP_VERSION, docs: [], state: JSON.parse(JSON.stringify(S)) };
  let l = snapList(); l.push(rec); if (l.length > 6) l = l.slice(-6);
  if (!snapWrite(l)) toast('Note: no space left for an undo copy');
  return rec;
}
function snapCommit(rec) { const l = snapList(); for (let i = l.length - 1; i >= 0; i--) if (l[i].at === rec.at && l[i].label === rec.label) { l[i] = rec; snapWrite(l); return; } }
function restoreDocs(docs) {
  if (!window.Vault || !docs || !docs.length) return;
  docs.forEach(d => { Vault.getDoc(d.id).then(doc => { if (doc) { doc.personId = d.from; delete doc.trashAt; delete doc.trashFrom; Vault.putDoc(doc); } }).catch(() => { }); });
}
function undoLast(skipConfirm) {
  const l = snapList();
  const rec = l[l.length - 1];
  if (!rec) return undoLegacy();
  const go = () => {
    l.pop(); snapWrite(l); restoreDocs(rec.docs);
    const keep = S.settings; S = C.migrate(rec.state); S.settings = keep;
    memberFilter = ''; personFilter = '';
    try { localStorage.removeItem(STATE_KEY + '_pre_org'); } catch (e) { }
    while (sheetStack.length) closeTop();
    refreshAfterOrg(`Undone: ${rec.label}`);
  };
  if (skipConfirm) go(); else confirmBox(`Undo "${rec.label}" (${fmtTime(rec.at)})? Names, folders and holdings go back to how they were just before it.`, go);
}
function toastUndo(msg) {
  const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span> <button type="button" class="toast-undo">Undo</button>`;
  t.classList.add('show', 'has-btn');
  clearTimeout(t._h); t._h = setTimeout(() => { t.classList.remove('show', 'has-btn'); }, 7000);
  $('.toast-undo', t).onclick = () => { clearTimeout(t._h); t.classList.remove('show', 'has-btn'); undoLast(true); };
}
function refreshSheets() { sheetStack.forEach(e => { if (e.refresh) try { e.refresh(); } catch (er) { } }); }
// Every structural change goes through here: snapshot first, then change, save, redraw, Undo toast.
function doChange(label, fn, msg) {
  const rec = snapPush(label);
  const p = fn(rec);
  save(); render(true); renderDrawerScope(); refreshSheets();
  toastUndo(msg || label);
  if (p && p.then) p.then(() => { snapCommit(rec); }, () => { snapCommit(rec); });
  return rec;
}
function moveDocs(fromPid, toPid, rec) {
  if (!window.Vault) return Promise.resolve();
  return Vault.listDocs(fromPid).then(l => { return Promise.all(l.map(d => { rec.docs.push({ id: d.id, from: fromPid }); d.personId = toPid; return Vault.putDoc(d); })); }).catch(() => { });
}
// documents of a deleted profile go to a hidden trash for 7 days so Undo can bring them back
function trashDocs(pid, rec) {
  if (!window.Vault) return Promise.resolve();
  return Vault.listDocs(pid).then(l => { return Promise.all(l.map(d => { rec.docs.push({ id: d.id, from: pid }); d.personId = '__trash__'; d.trashAt = Date.now(); d.trashFrom = pid; return Vault.putDoc(d); })); }).catch(() => { });
}
function purgeTrash() {
  if (!window.Vault) return;
  Vault.listDocs('__trash__').then(l => { l.forEach(d => { if (Date.now() - (d.trashAt || 0) > 7 * 86400000) Vault.delDoc(d.id); }); }).catch(() => { });
}

// ---- operations (no UI) ----
function retagTo(h, m) { if (isTradable(h) && m && m.broker && C.brokerCanon(m.broker) !== 'Other' && C.brokerCanon(m.broker) !== 'Bank/FD') h.source = C.brokerCanon(m.broker); }
function uniqueFolderName(m, dstPid, prefix) {
  const lbl = C.personKey(folderLabel(m));
  const clash = personFolders(dstPid).some(o => { return o.id !== m.id && C.personKey(folderLabel(o)) === lbl; });
  if (clash && prefix && C.personKey(m.name).indexOf(C.personKey(prefix)) < 0) m.name = prefix + ' · ' + m.name;
}
function opMoveFolder(mid, dstPid) {
  const m = member(mid);
  const src = person(m.personId);
  if (!m || m.personId === dstPid) return;
  if (!m.fromName && src) m.fromName = src.name;
  if (src && C.personKey(m.name) === C.personKey(src.name)) m.name = src.name + (m.broker ? ` · ${brokerShort(m.broker)}` : '');
  uniqueFolderName(m, dstPid, src ? src.name : '');
  m.personId = dstPid;delete m.unassigned; // 2.19.4
  if (memberFilter === mid) personFilter = '';
}
function opRemovePerson(pid, aliasTo) {
  const p = person(pid); if (!p) return;
  const dst = aliasTo && person(aliasTo);
  if (dst) { if (!Array.isArray(dst.aliases)) dst.aliases = []; [p.name].concat(p.aliases || []).forEach(a => { if (dst.aliases.indexOf(a) < 0) dst.aliases.push(a); }); }
  S.persons = S.persons.filter(o => { return o.id !== pid; });
  if (personFilter === pid) personFilter = '';
}
function opDeleteProfile(pid, mode, dstPid, rec) {
  const fs = personFolders(pid);
  const ids = fs.map(m => { return m.id; });
  const p = person(pid);
  if (mode === 'move' && person(dstPid)) {
    fs.forEach(m => { opMoveFolder(m.id, dstPid); });
    opRemovePerson(pid, dstPid);
    return moveDocs(pid, dstPid, rec);
  }
  if (mode === 'loose') { // 2.19.4: keep sub-folders and holdings, not under a name (Check accounts › Assign later)
    fs.forEach(m => { if (!m.fromName && p) m.fromName = p.name; m.personId = ''; m.unassigned = true; });
    if (ids.indexOf(memberFilter) >= 0) memberFilter = '';
    opRemovePerson(pid);
    return trashDocs(pid, rec);
  }
  S.holdings = S.holdings.filter(h => { return ids.indexOf(h.memberId) < 0; });
  S.members = S.members.filter(m => { return ids.indexOf(m.id) < 0; });
  if (ids.indexOf(memberFilter) >= 0) memberFilter = '';
  opRemovePerson(pid);
  return trashDocs(pid, rec);
}
function opDeleteFolder(mid, mode, dstMid) {
  const dst = member(dstMid);
  if (mode === 'move' && dst) S.holdings.forEach(h => { if (h.memberId === mid) { h.memberId = dstMid; retagTo(h, dst); } });
  else S.holdings = S.holdings.filter(h => { return h.memberId !== mid; });
  S.members = S.members.filter(m => { return m.id !== mid; });
  if (memberFilter === mid) memberFilter = '';
}
function opMoveHoldings(ids, dstMid, retag) {
  const dst = member(dstMid); if (!dst) return 0; let n = 0;
  S.holdings.forEach(h => { if (ids.indexOf(h.id) >= 0) { h.memberId = dstMid; if (retag) retagTo(h, dst); n++; } });
  return n;
}
function opFolderToProfile(mid, name, entity) {
  const m = member(mid); if (!m) return null;
  const ex = (S.persons || []).filter(o => { return C.personKey(o.name) === C.personKey(name); })[0];
  const np = ex || newMainPerson(name); if (entity) np.entity = entity;
  opMoveFolder(mid, np.id);
  return np;
}
function opAddProfile(o) {
  const np = newMainPerson(o.name); np.entity = o.entity || C.entityGuess(o.name); if (o.color) np.color = o.color;
  (o.subs || []).forEach(t => {
    const used = {}; S.members.forEach(x => { used[x.color] = 1; });
    const col = Charts.PALETTE.filter(c => { return !used[c]; })[0] || Charts.PALETTE[S.members.length % Charts.PALETTE.length];
    S.members.push({ id: C.uid(), name: np.name + ' · ' + t[1], relation: '', color: col, personId: np.id, kind: t[2], broker: t[0], fromName: np.name });
  });
  return np;
}
// holdings of one folder grouped by canonical source ('' = untagged / manual)
function folderSources(mid) {
  const out = {};
  S.holdings.forEach(h => { if (h.memberId !== mid || !isTradable(h)) return; const k = h.source && h.source !== 'Manual' ? srcKey(h.source) : ''; out[k] = (out[k] || 0) + 1; });
  return out;
}
function opSplitBySource(mid) {
  const m = member(mid);if (!m) return 0;
  const src = folderSources(mid);
  const keys = Object.keys(src).filter(k => { return k; });
  if (keys.length < 2) return 0;
  const keep = m.broker && keys.some(k => { return C.sameSource(k, m.broker); }) ? keys.filter(k => { return C.sameSource(k, m.broker); })[0] : keys.sort((a, b) => { return src[b] - src[a]; })[0];
  if (!m.broker) m.broker = keep;
  const p = person(m.personId);
  let made = 0;
  keys.forEach(k => {
    if (C.sameSource(k, keep)) return;
    let tgt = personFolders(m.personId).filter(o => { return o.id !== mid && C.sameSource(o.broker, k); })[0];
    if (!tgt) {
      const t = brokerTag(k);
      const used = {};
      S.members.forEach(x => { used[x.color] = 1; });
      tgt = { id: C.uid(), name: (p ? p.name + ' · ' : '') + (t ? t[1] : k), relation: m.relation || '', color: Charts.PALETTE.filter(c => { return !used[c]; })[0] || m.color, personId: m.personId, kind: t ? t[2] : C.folderKindGuess(k), broker: t ? t[0] : k, fromName: m.fromName || (p ? p.name : '') };
      S.members.push(tgt);made++;
    }
    S.holdings.forEach(h => { if (h.memberId === mid && isTradable(h) && h.source && C.sameSource(h.source, k)) h.memberId = tgt.id; });
  });
  return made || 1;
}

// ---- audit for the Accounts check screen ----
function accountsAudit(withValues) {
  const ps = S.persons || [];
  const out = { persons: [], orphanHoldings: [], orphanFolders: [], issues: 0 };
  const memberIds = {};S.members.forEach(m => { memberIds[m.id] = 1; });
  out.orphanHoldings = S.holdings.filter(h => { return !memberIds[h.memberId]; });
  out.orphanFolders = S.members.filter(m => { return !person(m.personId); });
  const keyOf = p => { return C.personKey(p.name); };
  const hBy = {};S.holdings.forEach(h => { (hBy[h.memberId] = hBy[h.memberId] || []).push(h); });
  ps.forEach(p => {
    const pk = keyOf(p);
    const fs = personFolders(p.id);
    const rec = { p: p, folders: [], flags: [], value: 0, candidates: [] };
    const labels = {};fs.forEach(m => { const l = C.personKey(folderLabel(m, p)); labels[l] = (labels[l] || 0) + 1; });
    fs.forEach(m => {
      const hs = hBy[m.id] || [];
      const counts = { stock: 0, mf: 0, fd: 0, sgb: 0, bond: 0, other: 0 };
      hs.forEach(h => { counts[C.viewClass(h)]++; });
      const f = { m: m, label: folderLabel(m, p), counts: counts, n: hs.length, flags: [], sources: folderSources(m.id), value: 0 };
      if (withValues) { f.value = C.summarize(S, ctx(), { memberId: m.id }).value; rec.value += f.value; }
      if (!hs.length) f.flags.push({ k: 'empty', t: 'Empty folder' });
      if (!m.broker && m.kind !== 'other') f.flags.push({ k: 'nobroker', t: 'No broker tag' });
      if (needsDemat(m) && !m.dpId && (counts.stock || m.kind === 'demat')) f.flags.push({ k: 'nodp', t: 'DP ID / Client ID not added' });
      if (labels[C.personKey(f.label)] > 1) f.flags.push({ k: 'dup', t: 'Duplicate name' });
      const sk = Object.keys(f.sources).filter(k => { return k; });
      if (sk.length > 1) f.flags.push({ k: 'mixed', t: `Holdings from ${sk.length} brokers: ${sk.map(k => { return brokerShort(k) + ' ' + f.sources[k]; }).join(', ')}` });
      else if (sk.length === 1 && m.broker && !C.sameSource(sk[0], m.broker)) f.flags.push({ k: 'tag', t: `Holdings tagged ${brokerShort(sk[0])}, folder tag is ${brokerShort(m.broker)}`, src: sk[0] });
      else if (sk.length === 1 && !m.broker) f.flags.push({ k: 'settag', t: `Holdings come from ${brokerShort(sk[0])}`, src: sk[0] });
      const nk = C.personKey(m.name);
      ps.forEach(q => {
        if (q.id === p.id) return; const qk = keyOf(q);
        if (qk.length >= 5 && nk.indexOf(qk) >= 0 && (nk.indexOf(pk) < 0 || (qk.length > pk.length && qk.indexOf(pk) >= 0))) f.flags.push({ k: 'other', t: `Name looks like ${q.name}`, pid: q.id });
      });
      out.issues += f.flags.filter(x => { return x.k !== 'settag' && x.k !== 'nodp'; }).length + (f.flags.some(x => { return x.k === 'settag'; }) && !f.flags.some(x => { return x.k === 'nobroker'; }) ? 1 : 0);
      rec.folders.push(f);
    });
    if (!fs.length) { rec.flags.push({ k: 'nofolder', t: 'No sub-folders yet' }); out.issues++; }
    // entries elsewhere that look like they belong to this main name
    ps.forEach(q => {
      if (q.id === p.id) return; const qk = keyOf(q);
      if (qk.indexOf(pk + ' ') === 0 && !(/\bhuf\b/.test(qk) && !/\bhuf\b/.test(pk)) && (C.orgBase(q.name) ? C.personKey(C.orgBase(q.name)) === pk : true)) rec.candidates.push({ kind: 'p', id: q.id, name: q.name, sub: personFolders(q.id).length + ' sub-folder(s) · separate main name' });
      personFolders(q.id).forEach(m => {
        const nk = C.personKey(m.name);
        if (pk.length >= 5 && nk.indexOf(pk) >= 0 && (nk.indexOf(qk) < 0 || (pk.length > qk.length && pk.indexOf(qk) >= 0)) && qk.indexOf(pk + ' ') !== 0) rec.candidates.push({ kind: 'f', id: m.id, name: m.name, sub: `now under ${q.name} · ${(hBy[m.id] || []).length} holdings` });
      });
    });
    out.persons.push(rec);
  });
  out.issues += out.orphanHoldings.length ? 1 : 0;
  out.issues += out.orphanFolders.length;
  // 2.19.4: duplicate holdings (same person, holding and broker) and stray single-word names
  out.dups = window.DataCheck ? DataCheck.findDuplicates(S, { canon: C.brokerCanon, ok: S.dupOk || [] }) : [];
  out.strays = window.DataCheck ? DataCheck.strayNames(S.persons || []) : [];
  out.issues += out.dups.length + out.strays.length;
  return out;
}
function issueCount() { try { return accountsAudit(false).issues; } catch (e) { return 0; } }
