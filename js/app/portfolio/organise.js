/* MarketPulse Pro · organise folders, Accounts check, Manage profiles, member chooser (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// ---------------- 2.7: rename, sub-folders, move under a main name, organise ----------------
function refreshAfterOrg(msg) { save(); render(true); renderDrawerScope(); refreshSheets(); if (msg) toast(msg); }
function renameForm(title, cur, hint, onSave) {
  openSheet(title, body => {
    body.innerHTML = fld('Name', inp('rn_name', cur, 'text', 'autocomplete="off"')) + (hint ? `<p class="hint" style="margin-top:-6px">${hint}</p>` : '') + '<button class="btn block" id="rn_save">Save name</button>';
    const i = $('#rn_name', body); setTimeout(() => { try { i.focus(); i.select(); } catch (e) { } }, 60);
    const go = () => { const v = i.value.trim().replace(/\s+/g, ' '); if (!v) return toast('Enter a name'); if (onSave(v) !== false) closeTop(); };
    $('#rn_save', body).onclick = go; i.onkeydown = e => { if (e.key === 'Enter') go(); };
  }, '', { size: 'form' });
}
function renamePerson(pid) {
  const p = person(pid); if (!p) return;
  renameForm('Rename main name', p.name, `Its sub-folders keep their own names (rename them separately). "${esc(p.name)} HUF" style entities stay separate persons.`, v => {
    if (v === p.name) return;
    const dup = (S.persons || []).filter(o => { return o.id !== pid && C.personKey(o.name) === C.personKey(v); })[0];
    if (dup) { setTimeout(() => { confirmBox(`"${dup.name}" already exists. Move all of ${p.name}\'s folders under it?`, () => { mergePersonInto(pid, dup.id); refreshAfterOrg(`Moved under ${dup.name}`); }); }, 200); return; }
    if (!Array.isArray(p.aliases)) p.aliases = [];
    if (p.aliases.indexOf(p.name) < 0) p.aliases.push(p.name);
    p.name = v; if (/\bHUF\b/i.test(v)) p.entity = 'HUF'; delete p.suggested;
    refreshAfterOrg(`Renamed to ${v}`);
  });
}
function renameFolder(mid) {
  const m = member(mid); if (!m) return;
  renameForm('Rename sub-folder', m.name, `e.g. "${esc((personOf(mid) || {}).name || 'Meera Devi Sharma')} Kotak". Holdings, their source tags and statement sync are not affected.`, v => { m.name = v; refreshAfterOrg(`Renamed to ${v}`); });
}
// Move every folder of person src under person dst (holdings stay in their folders with their source tags).
function mergePersonInto(srcId, dstId, docLog) {
  const src = person(srcId);
  const dst = person(dstId);
  if (!src || !dst || srcId === dstId) return;
  const fs = personFolders(srcId);
  fs.forEach(m => {
    if (!m.fromName) m.fromName = src.name;
    // 2.7.1: keep the folder's own name (it carries the broker); prefix the old main name only when it is missing
    if (C.personKey(m.name).indexOf(C.personKey(src.name)) < 0) m.name = src.name + ' · ' + m.name;
    m.personId = dstId;
  });
  if (!Array.isArray(dst.aliases)) dst.aliases = [];
  [src.name].concat(src.aliases || []).forEach(a => { if (dst.aliases.indexOf(a) < 0) dst.aliases.push(a); });
  dst.profile = dst.profile || {};Object.keys(src.profile || {}).forEach(k => { if (dst.profile[k] === undefined || dst.profile[k] === '') dst.profile[k] = src.profile[k]; });
  delete dst.suggested;
  S.persons = S.persons.filter(o => { return o.id !== srcId; });
  if (personFilter === srcId) personFilter = dstId;
  if (window.Vault) return Vault.listDocs(srcId).then(l => { return Promise.all(l.map(d => { if (docLog) docLog.push({ id: d.id, from: srcId }); d.personId = dstId; return Vault.putDoc(d); })); }).catch(() => { });
  return Promise.resolve();
}
function chooseMain(title, excludeId, cb) {
  const opts = (S.persons || []).filter(o => { return o.id !== excludeId; }).map(o => { return { label: o.name + (o.entity && o.entity !== 'Individual' ? ` (${o.entity})` : ''), sub: personFolders(o.id).length + ' sub-folder(s)', value: o.id, dot: o.color }; });
  opts.push({ label: '+ New main name…', value: '__new' });
  picker(title, opts, v => {
    if (v !== '__new') return cb(v);
    renameForm('New main name', '', 'Exact holder name, e.g. "Meera Devi Sharma" or "Amit Sharma HUF".', n => {
      const ex = (S.persons || []).filter(o => { return C.personKey(o.name) === C.personKey(n); })[0];
      cb(ex ? ex.id : newMainPerson(n).id);
    });
  });
}
function movePerson(pid, dir) {
  const i = S.persons.findIndex(o => { return o.id === pid; });
  const j = i + dir;
  if (i < 0 || j < 0 || j >= S.persons.length) return;
  const t = S.persons[i];S.persons[i] = S.persons[j];S.persons[j] = t;refreshAfterOrg();
}
function backupBeforeOrganise(docLog) {
  const rec = snapPush('Organise into main names');
  try { localStorage.setItem(STATE_KEY + '_pre_org', JSON.stringify(rec)); } catch (e) { }
  return rec;
}
function undoLegacy() {
  var rec; try { rec = JSON.parse(localStorage.getItem(STATE_KEY + '_pre_org')); } catch (e) { rec = null; }
  if (!rec || !rec.state) return toast('Nothing to undo');
  confirmBox(`Undo the last organise / move (${fmtTime(rec.at)})? Names and folders go back to how they were then; holdings changed since are kept only if they were there then.`, () => {
    (rec.docs || []).forEach(d => { if (window.Vault) Vault.getDoc(d.id).then(doc => { if (doc) { doc.personId = d.from; Vault.putDoc(doc); } }).catch(() => { }); });
    const keepSettings = S.settings; S = C.migrate(rec.state); S.settings = keepSettings;
    memberFilter = ''; personFilter = '';
    try { localStorage.removeItem(STATE_KEY + '_pre_org'); } catch (e) { }
    while (sheetStack.length) closeTop();
    refreshAfterOrg('Restored');
  });
}
function scopeActions(v) {
  const kind = v.slice(0, 1);
  const id = v.slice(2);
  if (kind === 'p') {
    const p = person(id);if (!p) return;
    const i = S.persons.indexOf(p);
    const fs = personFolders(id);
    picker(p.name, [
      { label: '✎ Rename main name', value: 'rn' },
      { label: '+ Add sub-folder', sub: 'Kotak / ICICI / Mehta / IFA Planet / Bank-FD…', value: 'add' },
      fs.length ? { label: '✎ Sub-folder name & broker…', value: 'rnf' } : null,
      { label: '⤵ Move under another main name', sub: 'Its sub-folders move there (holdings and source tags kept)', value: 'merge' },
      i > 0 ? { label: '↑ Move up in the list', value: 'up' } : null,
      i < S.persons.length - 1 ? { label: '↓ Move down in the list', value: 'down' } : null,
      { label: '🩺 Check accounts', value: 'check' },
      { label: '⚙ Edit details (type, colour)', value: 'edit' },
      { label: '🗑 Delete name…', sub: 'Move its holdings to another name, keep them not under a name, or delete them · Undo available', value: 'del' }
    ].filter(Boolean), a => {
      if (a === 'rn') renamePerson(id);
      else if (a === 'add') addSubFolderQuick(id);
      else if (a === 'merge') movePersonFlow(id);
      else if (a === 'rnf') { const f2 = personFolders(id); if (f2.length === 1) return editSubFolder(f2[0].id); picker('Which sub-folder?', f2.map(m => { return { label: folderLabel(m, p), sub: m.broker ? brokerShort(m.broker) : 'no broker tag', value: m.id, dot: m.color }; }), editSubFolder); }
      else if (a === 'up') movePerson(id, -1);
      else if (a === 'down') movePerson(id, 1);
      else if (a === 'check') openAccountsCheck(id);
      else if (a === 'del') deleteProfileFlow(id);
      else personForm(p);
    });
  } else {
    const m = member(id);if (!m) return;
    const pp = person(m.personId);
    const nh = S.holdings.filter(h => { return h.memberId === id; }).length;
    const srcs = Object.keys(folderSources(id)).filter(k => { return k; });
    picker(pp ? pp.name + ' › ' + folderLabel(m, pp) : m.name, [
      { label: '✎ Name & broker', sub: m.broker ? `Now: ${brokerShort(m.broker)}` : 'No broker tag yet', value: 'rn' },
      { label: '⤴ Move to another main name', sub: pp ? `Now under ${pp.name}` : 'No main name yet', value: 'mv' },
      { label: '↗ Make it its own main profile', value: 'split' },
      nh ? { label: '⇄ Move holdings to another sub-folder…', sub: 'Pick one or many', value: 'mh' } : null,
      srcs.length > 1 ? { label: '✂ Split by broker', sub: srcs.map(brokerShort).join(', '), value: 'sp' } : null,
      { label: '⚙ Edit folder (type, colour)', value: 'edit' },
      { label: '🗑 Delete sub-folder…', sub: nh ? nh + ' holdings: move them or delete' : 'Empty', value: 'del' },
      pp ? { label: `🗑 Delete main name ${pp.name}…`, sub: 'Move its holdings to another name, keep them not under a name, or delete them', value: 'delp' } : null
    ].filter(Boolean), a => {
      if (a === 'rn') editSubFolder(id);
      else if (a === 'mv') moveFolderFlow(id);
      else if (a === 'split') folderToProfileFlow(id);
      else if (a === 'mh') moveHoldingsFlow(id);
      else if (a === 'sp') splitFlow(id);
      else if (a === 'del') deleteFolderFlow(id);
      else if (a === 'delp') deleteProfileFlow(pp.id);
      else memberForm(m);
    });
  }
}
function backupRefresh(rec) { try { localStorage.setItem(STATE_KEY + '_pre_org', JSON.stringify(rec)); } catch (e) { } snapCommit(rec); }
function openOrganise() {
  const list = organiseSuggestions().map(s => { s.on = true; return s; });
  openSheet('Organise into main names', body => {
    function draw() {
      if (!list.length) { body.innerHTML = '<div class="card soft">✅ Nothing to organise: no entry looks like another main name + a bank / broker word.</div>'; return; }
      let x = '<p class="hint">These entries look like a main name plus a bank / broker word. Tick the ones to move: each becomes a <b>sub-folder</b> under its main name. Holdings, source tags and statement sync stay as they are. HUF stays a separate entity. Nothing changes until you tap Organise, and you can undo it.</p>';
      const groups = {};
      list.forEach((s, i) => { const k = C.personKey(s.dstName); (groups[k] = groups[k] || { name: s.dstName, isNew: !s.dstId, items: [] }).items.push(i); });
      Object.keys(groups).forEach(k => {
        const g = groups[k];
        x += `<div class="card org-card"><div class="org-main">👤 ${esc(g.name)}${(g.isNew ? ' <span class="badge">new main name</span>' : '')}</div>${g.items.map(i => {
          const s = list[i];
          const n = personFolders(s.srcId).length;
          return `<label class="org-row"><input type="checkbox" data-oi="${i}"${(s.on ? ' checked' : '')}><span class="grow"><b>${esc(s.srcName)}</b><small>→ sub-folder of ${esc(s.dstName)} · ${n} folder${(n === 1 ? '' : 's')}</small></span></label>`;
        }).join('')}</div>`;
      });
      const nOn = list.filter(s => { return s.on; }).length;
      x += `<div class="sticky-save row"><button class="btn ghost grow" id="og_cancel" type="button">Cancel</button><button class="btn grow" id="og_go" type="button"${(nOn ? '' : ' disabled')}>Organise (${nOn})</button></div>`;
      body.innerHTML = x;
      $$('[data-oi]', body).forEach(c => { c.onchange = () => { list[+c.getAttribute('data-oi')].on = c.checked; draw(); }; });
      $('#og_cancel', body).onclick = () => { closeTop(); };
      $('#og_go', body).onclick = () => {
        const rec = backupBeforeOrganise([]);
        const made = {};
        let n = 0;
        list.filter(s => { return s.on; }).forEach(s => {
          if (!person(s.srcId)) return;
          let dst = s.dstId && person(s.dstId);
          if (!dst) { const k = C.personKey(s.dstName); dst = made[k] || (S.persons || []).filter(o => { return C.personKey(o.name) === k; })[0] || newMainPerson(s.dstName); made[k] = dst; }
          mergePersonInto(s.srcId, dst.id, rec.docs); n++;
        });
        setTimeout(() => { backupRefresh(rec); }, 800);
        closeTop();refreshAfterOrg(n + ' moved into main names · Undo in Family');
      };
    }
    draw();
  }, '', { size: 'form' });
}
function applyScopeValue(v) {
  if (!v) setScope('', '');
  else if (v.indexOf('p:') === 0) setScope('person', v.slice(2));
  else setScope('folder', v.slice(2));
}
function chooseMember() {
  const opts = [{ label: '👪  Whole family', value: '', on: !isScoped() }];
  (S.persons || []).forEach(p => {
    const fs = personFolders(p.id);
    if (!fs.length) return;
    opts.push({ label: p.name + (p.entity && p.entity !== 'Individual' ? ` (${p.entity})` : ''), sub: `All ${fs.length} folder${(fs.length > 1 ? 's' : '')} combined`, value: `p:${p.id}`, on: personFilter === p.id, dot: p.color });
    fs.forEach(m => { opts.push({ label: m.name, sub: m.broker || kindLabel(m.kind), value: `f:${m.id}`, on: memberFilter === m.id, indent: 1, dot: m.color }); });
  });
  const orphan = S.members.filter(m => { return !person(m.personId); });
  orphan.forEach(m => { opts.push({ label: m.name, sub: 'No person', value: `f:${m.id}`, on: memberFilter === m.id }); });
  if (!oneClassTab(tab)) viewClsList().forEach(c => { opts.push({ label: `Asset type: ${(c[0] ? viewClsLabel(c[0]) : 'All')}`, sub: c[0] ? `Only ${viewClsLabel(c[0]).toLowerCase()}, combined with the person above` : 'Stocks, funds, FDs and the rest', value: `c:${c[0]}`, on: clsFilter === c[0] }); });
  picker('Show portfolio of', opts, v => { if (String(v).indexOf('c:') === 0) setClsFilter(v.slice(2)); else applyScopeValue(v); });
}

// ---- UI: choose a folder (grouped by main name) ----
function chooseFolder(title, excludeId, cb, extra) {
  const opts = [];
  (S.persons || []).forEach(p => {
    const fs = personFolders(p.id).filter(m => { return m.id !== excludeId; });
    fs.forEach(m => { opts.push({ label: p.name + ' › ' + folderLabel(m, p), sub: (m.broker ? brokerShort(m.broker) : 'no broker tag') + ' · ' + S.holdings.filter(h => { return h.memberId === m.id; }).length + ' holdings', value: m.id, dot: p.color }); });
  });
  (extra || []).forEach(e => { opts.push(e); });
  if (!opts.length) return toast('No other sub-folder yet. Add one first.');
  picker(title, opts, cb);
}
function folderSelectHtml(id, excludeId, sel) {
  return `<select id="${id}">${(S.persons || []).map(p => {
  const fs = personFolders(p.id).filter(m => { return m.id !== excludeId; });
  return fs.length ? `<optgroup label="${esc(p.name)}">${fs.map(m => { return `<option value="${esc(m.id)}"${(m.id === sel ? ' selected' : '')}>${esc(p.name + ' › ' + folderLabel(m, p))}</option>`; }).join('')}</optgroup>` : '';
}).join('')}</select>`;
}
function personSelectHtml(id, excludeId, sel) {
  return `<select id="${id}">${(S.persons || []).filter(p => { return p.id !== excludeId; }).map(p => { return `<option value="${esc(p.id)}"${(p.id === sel ? ' selected' : '')}>${esc(p.name)}${(p.entity && p.entity !== 'Individual' ? ` (${esc(p.entity)})` : '')}</option>`; }).join('')}</select>`;
}
function brokerChipsHtml(cur, multi) {
  return `<div class="bk-chips">${BROKER_TAGS.map(t => { const on = multi ? (cur || []).indexOf(t[0]) >= 0 : C.sameSource(cur, t[0]); return `<button type="button" class="bk-chip${(on ? ' on' : '')}" data-bk="${esc(t[0])}" aria-pressed="${on}">${esc(t[1])}</button>`; }).join('')}</div>`;
}

// ---- UI: sub-folder name + broker (rename "Bank" -> "ICICI" in one step) ----
function editSubFolder(mid) {
  const m = member(mid);if (!m) return;
  const p = person(m.personId);
  let broker = C.brokerCanon(m.broker) || '';
  const lbl0 = folderLabel(m, p);
  let touched = false;
  let dmv = null;
  openSheet(`Sub-folder · ${(p ? p.name : '')}`, body => {
    const tagged = b => { return S.holdings.filter(h => { return h.memberId === mid && isTradable(h) && (!h.source || h.source === 'Manual' || (m.broker && C.sameSource(h.source, m.broker))) && !(b && C.sameSource(h.source, b)); }).length; };
    function draw() {
      const nRe = broker && !C.sameSource(broker, m.broker || '') ? tagged(broker) : 0;
      let x = fld('Broker / source', brokerChipsHtml(broker));
      x += fld(`Name shown under ${esc(p ? p.name : 'the main name')}`, inp('sf_name', $('#sf_name', body) ? $('#sf_name', body).value : lbl0, 'text', 'autocomplete="off" placeholder="e.g. Kotak, ICICI, Mehta"'));
      x += `<p class="hint" style="margin-top:-6px">Statements from ${esc(broker ? brokerShort(broker) : 'this broker')} for ${esc(p ? p.name : 'this name')} will update this sub-folder.</p>`;
      x += fld('Main name', personSelectHtml('sf_person', '', m.personId));
      if (needsDemat(m) || m.dpId || (broker && brokerTag(broker) && brokerTag(broker)[2] !== 'fd')) x += dematFieldsHtml(dmv ? Object.assign({}, dmv.extra || {}, { dpId: dmv.dp, dpClientId: dmv.cl, clientId: dmv.ucc }) : m);
      if (nRe) x += `<label class="row check-row"><input type="checkbox" id="sf_retag" checked> <span>Re-tag ${nRe} holding${(nRe > 1 ? 's' : '')} here as ${esc(brokerShort(broker))} <small class="muted">(so the next ${esc(brokerShort(broker))} statement updates them instead of adding copies)</small></span></label>`;
      x += '<button class="btn block" id="sf_save" type="button">Save</button>';
      body.innerHTML = x;
      bindDematFields(body);
      $('#sf_name', body).oninput = () => { touched = true; };
      $$('[data-bk]', body).forEach(b => {
        b.onclick = () => {
          const nb = b.getAttribute('data-bk');
          const cur = $('#sf_name', body).value.trim();
          if (!touched || !cur || cur === lbl0 || cur === 'Main account' || BROKER_TAGS.some(t => { return t[1] === cur; })) { $('#sf_name', body).value = brokerTag(nb) ? brokerTag(nb)[1] : nb; }
          broker = nb;const keep = $('#sf_name', body).value;dmv = readDematFields(body);draw();$('#sf_name', body).value = keep;
        };
      });
      $('#sf_save', body).onclick = () => {
        const nm = $('#sf_name', body).value.trim().replace(/\s+/g, ' ');
        const dst = $('#sf_person', body).value;
        const retag = $('#sf_retag', body) && $('#sf_retag', body).checked;
        const dmIn = readDematFields(body);
        if (!nm) return toast('Enter a name');
        closeTop();
        doChange('Edit sub-folder', () => {
          const dp = person(dst) || p;
          const oldBroker = m.broker;
          if (broker && !C.sameSource(broker, oldBroker || '')) {
            if (retag) S.holdings.forEach(h => { if (h.memberId === mid && isTradable(h) && (!h.source || h.source === 'Manual' || (oldBroker && C.sameSource(h.source, oldBroker)))) h.source = C.brokerCanon(broker); });
            m.broker = C.brokerCanon(broker); const t = brokerTag(broker); if (t && (t[2] !== 'demat' || m.kind === 'fd' || m.kind === 'mf')) m.kind = t[2];
          }
          if (dp && dp.id !== m.personId) opMoveFolder(mid, dp.id);
          applyDemat(m, dmIn);
          m.name = dp && C.personKey(nm).indexOf(C.personKey(dp.name)) < 0 ? dp.name + ' · ' + nm : nm;
        }, `Saved ${nm}`);
      };
    }
    draw();
  }, '', { size: 'form' });
}

// ---- UI: add a profile ----
function addProfileForm(onDone) {
  let ent = 'Individual';
  let col = null;
  const subs = [];
  const used = {};S.persons.forEach(o => { used[o.color] = 1; });col = Charts.PALETTE.filter(c => { return !used[c]; })[0] || Charts.PALETTE[0];
  openSheet('Add new profile', body => {
    function draw() {
      const nm = $('#ap_name', body) ? $('#ap_name', body).value : '';
      let x = fld('Main name (exact holder name, as on statements)', inp('ap_name', nm, 'text', 'autocomplete="off" placeholder="e.g. Meera Devi Sharma or Amit Sharma HUF"'));
      x += fld('Type', `<div class="seg" id="ap_ent">${[['Individual', 'Individual'], ['HUF', 'HUF'], ['Other', 'Other']].map(e => { return `<button type="button" data-v="${e[0]}" class="${(ent === e[0] ? 'on' : '')}">${e[1]}</button>`; }).join('')}</div>`);
      x += fld('Colour', `<div class="swatches">${Charts.PALETTE.map(c => { return `<button type="button" data-c="${c}" class="sw${(col === c ? ' on' : '')}" style="background:${c}" aria-label="colour ${c}"></button>`; }).join('')}</div>`);
      x += fld('Sub-folders to create now (optional)', brokerChipsHtml(subs, true));
      x += `<p class="hint" style="margin-top:-6px">${(subs.length ? `Creates: ${subs.map(s => { return esc(brokerShort(s)); }).join(', ')}. ` : '')}You can add more later.</p>`;
      x += '<button class="btn block" id="ap_save" type="button">Add profile</button>';
      body.innerHTML = x;
      $('#ap_name', body).oninput = function () { if (/\bHUF\b/i.test(this.value) && ent !== 'HUF') { ent = 'HUF'; draw(); const i = $('#ap_name', body); i.focus(); i.setSelectionRange(i.value.length, i.value.length); } };
      $$('#ap_ent [data-v]', body).forEach(b => { b.onclick = () => { ent = b.getAttribute('data-v'); draw(); }; });
      $$('[data-c]', body).forEach(b => { b.onclick = () => { col = b.getAttribute('data-c'); draw(); }; });
      $$('[data-bk]', body).forEach(b => { b.onclick = () => {
        const k = b.getAttribute('data-bk');
        const i = subs.indexOf(k);
        if (i >= 0) subs.splice(i, 1); else subs.push(k);draw();
      }; });
      $('#ap_save', body).onclick = () => {
        const n = $('#ap_name', body).value.trim().replace(/\s+/g, ' ');
        if (!n) return toast('Enter the main name');
        const dup = (S.persons || []).filter(o => { return C.personKey(o.name) === C.personKey(n); })[0];
        if (dup) return toast(`"${dup.name}" already exists`);
        closeTop();
        var np;
        doChange(`Add profile ${n}`, () => { np = opAddProfile({ name: n, entity: ent, color: col, subs: subs.map(k => { return brokerTag(k); }) }); }, `Added ${n}${(subs.length ? ` with ${subs.length} sub-folder${(subs.length > 1 ? 's' : '')}` : '')}`);
        if (onDone) onDone(np);
      };
    }
    draw();
  }, '', { size: 'form' });
}

// ---- UI: delete profile / sub-folder ----
// 2.19.4: "Delete name": move the holdings to another name, keep them not under a name, or delete them. Confirm + Undo.
function deleteProfileFlow(pid, suggestDst) {
  const p = person(pid);if (!p) return;
  const fs = personFolders(pid);
  const ids = fs.map(m => { return m.id; });
  const nh = S.holdings.filter(h => { return ids.indexOf(h.memberId) >= 0; }).length;
  const others = (S.persons || []).filter(o => { return o.id !== pid; });
  if (!suggestDst) { const st = window.DataCheck ? DataCheck.strayNames(S.persons).filter(r => { return r.id === pid; })[0] : null; if (st && st.like.length) suggestDst = st.like[0].id; }
  let mode = others.length && (fs.length || nh) ? 'move' : (fs.length || nh ? 'loose' : 'all');
  let dstSel = suggestDst || '';
  openSheet(`Delete name · ${p.name}`, body => {
    function draw(nd) {
      let x = `<div class="card soft"><b>${esc(p.name)}</b><div class="hint">${fs.length} sub-folder${(fs.length === 1 ? '' : 's')} · ${nh} holding${(nh === 1 ? '' : 's')} · ${C.fmtINR(C.summarize(S, ctx(), { memberIds: ids }).value, 0)} · <span id="dp_docs">${(nd === undefined ? '…' : nd)}</span> document(s)</div></div>`;
      x += `<p class="hint">What should happen to ${esc(p.name)}\'s holdings?</p>`;
      if (others.length) x += `<label class="radio-card${(mode === 'move' ? ' on' : '')}"><input type="radio" name="dp_m" value="move"${(mode === 'move' ? ' checked' : '')}> <span class="grow"><b>Move them to another name</b>${personSelectHtml('dp_dst', pid, dstSel)}<small>Sub-folders, holdings and documents move there. Future statements with the old name still land in them.</small></span></label>`;
      if (fs.length || nh) x += `<label class="radio-card${(mode === 'loose' ? ' on' : '')}"><input type="radio" name="dp_m" value="loose"${(mode === 'loose' ? ' checked' : '')}> <span class="grow"><b>Keep them, not under a name</b><small>Holdings stay (still counted in Whole family) and show as "Not under a name" in Check accounts, where you can assign them later. Documents of this name go to the bin (Undo brings them back).</small></span></label>`;
      x += `<label class="radio-card danger${(mode === 'all' ? ' on' : '')}"><input type="radio" name="dp_m" value="all"${(mode === 'all' ? ' checked' : '')}> <span class="grow"><b>Delete the holdings too</b><small>Sub-folders, holdings, profile details and documents.</small></span></label>`;
      x += '<p class="hint">A copy is kept first: tap Undo right after, or Menu › Manage profiles › Undo last change.</p>';
      x += `<div class="row gap"><button class="btn ghost grow" id="dp_cancel" type="button">Cancel</button><button class="btn danger grow" id="dp_go" type="button">Delete ${esc(p.name)}</button></div>`;
      body.innerHTML = x;
      const dd = $('#dp_dst', body); if (dd) dd.onchange = () => { dstSel = dd.value; };
      $$('[name=dp_m]', body).forEach(r => { r.onchange = () => { mode = r.value; const d = $('#dp_dst', body); if (d) dstSel = d.value; draw(nd); }; });
      $('#dp_cancel', body).onclick = () => { closeTop(); };
      $('#dp_go', body).onclick = () => {
        const dst = mode === 'move' && $('#dp_dst', body) ? $('#dp_dst', body).value : '';
        if (mode === 'move' && !person(dst)) return toast('Pick the name to move them to');
        const msg = mode === 'move' ? `Delete the name ${p.name} and move its ${nh} holding${(nh === 1 ? '' : 's')} to ${person(dst).name}?`
          : mode === 'loose' ? `Delete the name ${p.name} and keep its ${nh} holding${(nh === 1 ? '' : 's')} not under a name?`
            : `Delete ${p.name} with ${nh} holding${(nh === 1 ? '' : 's')} and all documents?`;
        confirmBox(msg, () => {
          closeTop();
          doChange(`Delete name ${p.name}`, rec => { return opDeleteProfile(pid, mode, dst, rec); }, mode === 'move' ? p.name + ' deleted · holdings moved to ' + person(dst).name : mode === 'loose' ? p.name + ' deleted · holdings kept, not under a name' : p.name + ' deleted');
        });
      };
    }
    draw();
    if (window.Vault) Vault.listDocs(pid).then(l => { const s = $('#dp_docs', body); if (s) s.textContent = l.length; }).catch(() => { });
  }, '', { size: 'form' });
}
function deleteFolderFlow(mid) {
  const m = member(mid);if (!m) return;
  const p = person(m.personId);
  const nh = S.holdings.filter(h => { return h.memberId === mid; }).length;
  const lbl = folderPath(m);
  if (!nh) return confirmBox(`Delete empty sub-folder ${lbl}?`, () => { doChange(`Delete sub-folder ${lbl}`, () => { opDeleteFolder(mid, 'all'); }, `Deleted ${lbl}`); });
  let mode = S.members.length > 1 ? 'move' : 'all';
  openSheet(`Delete sub-folder · ${folderLabel(m, p)}`, body => {
    function draw() {
      let x = `<div class="card soft"><b>${esc(lbl)}</b><div class="hint">${nh} holding${(nh === 1 ? '' : 's')} · ${C.fmtINR(C.summarize(S, ctx(), { memberId: mid }).value, 0)}</div></div>`;
      if (S.members.length > 1) x += `<label class="radio-card${(mode === 'move' ? ' on' : '')}"><input type="radio" name="df_m" value="move"${(mode === 'move' ? ' checked' : '')}> <span class="grow"><b>Move its holdings to</b>${folderSelectHtml('df_dst', mid, (personFolders(m.personId).filter(o => { return o.id !== mid; })[0] || {}).id)}<small>Their source tag follows the new sub-folder\'s broker.</small></span></label>`;
      x += `<label class="radio-card danger${(mode === 'all' ? ' on' : '')}"><input type="radio" name="df_m" value="all"${(mode === 'all' ? ' checked' : '')}> <span class="grow"><b>Delete the sub-folder and its holdings</b></span></label>`;
      x += '<div class="row gap"><button class="btn ghost grow" id="df_cancel" type="button">Cancel</button><button class="btn danger grow" id="df_go" type="button">Delete sub-folder</button></div>';
      body.innerHTML = x;
      $$('[name=df_m]', body).forEach(r => { r.onchange = () => { mode = r.value; draw(); }; });
      $('#df_cancel', body).onclick = () => { closeTop(); };
      $('#df_go', body).onclick = () => {
        const dst = mode === 'move' && $('#df_dst', body) ? $('#df_dst', body).value : '';
        const run = () => { closeTop(); doChange(`Delete sub-folder ${lbl}`, () => { opDeleteFolder(mid, mode, dst); }, mode === 'move' ? `Holdings moved to ${folderPath(member(dst))}` : `Deleted ${lbl}`); };
        if (mode === 'all') confirmBox(`Delete ${lbl} and its ${nh} holdings?`, run); else run();
      };
    }
    draw();
  }, '', { size: 'form' });
}

// ---- UI: moves ----
function afterFolderLeft(srcPid, dstPid) {
  const src = person(srcPid);
  if (src && !personFolders(srcPid).length) setTimeout(() => {
    confirmBox(src.name + ' has no sub-folders now. Remove this empty main name? (Statements with that name will go to ' + (person(dstPid) || {}).name + '.)', () => { opRemovePerson(srcPid, dstPid); moveDocs(srcPid, dstPid, { docs: [] }); refreshAfterOrg(`Removed ${src.name}`); refreshSheets(); });
  }, 350);
}
function moveFolderFlow(mid) {
  const m = member(mid); if (!m) return;
  const from = m.personId;
  chooseMain(`Move ${folderPath(m)} to…`, m.personId, dst => {
    doChange(`Move ${folderLabel(m)}`, () => { opMoveFolder(mid, dst); }, folderLabel(member(mid)) + ' moved under ' + person(dst).name);
    afterFolderLeft(from, dst);
  });
}
function folderToProfileFlow(mid) {
  const m = member(mid);if (!m) return;
  const from = m.personId;
  const sugg = m.fromName && !(S.persons || []).some(o => { return C.personKey(o.name) === C.personKey(m.fromName); }) ? m.fromName : folderLabel(m);
  renameForm('Make it its own main profile', sugg, 'A main name is created (or the existing one with this exact name is used) and this sub-folder moves under it.', n => {
    var np; doChange(`Make ${n} a main profile`, () => { np = opFolderToProfile(mid, n); }, n + ' is now a main profile');
    afterFolderLeft(from, np ? np.id : '');
  });
}
function movePersonFlow(pid) {
  const p = person(pid); if (!p) return;
  chooseMain(`Move ${p.name} under…`, pid, dst => {
    doChange(`Move ${p.name} under ${person(dst).name}`, rec => { const pr = mergePersonInto(pid, dst, rec.docs); return pr; }, p.name + ' is now sub-folder(s) of ' + person(dst).name);
  });
}
function moveHoldingsFlow(mid) {
  const m = member(mid); if (!m) return;
  const sel = {};
  openSheet(`Move holdings · ${folderPath(m)}`, (body, entry) => {
    function draw() {
      const hs = S.holdings.filter(h => { return h.memberId === mid; });
      const rows = C.summarize(S, ctx(), { memberId: mid }).rows.sort((a, b) => { return b.value - a.value; });
      const nSel = hs.filter(h => { return sel[h.id]; }).length;
      let x = `<label class="row check-row mh-all"><input type="checkbox" id="mh_all"${(nSel && nSel === hs.length ? ' checked' : '')}> <span><b>Select all</b> <small class="muted">${hs.length} holdings</small></span></label><div class="mh-list">`;
      x += rows.map(r => { return `<label class="mh-row"><input type="checkbox" data-mh="${esc(r.id)}"${(sel[r.id] ? ' checked' : '')}><span class="grow"><b>${esc(r.type === 'stock' ? C.stockLabel(r.h) : r.name)}</b><small>${esc(C.CLASS_LABEL[r.cls] || r.cls)}${(r.h.source ? ` · ${esc(r.h.source)}` : ' · untagged')}</small></span><span class="num">${C.fmtShort(r.value)}</span></label>`; }).join('') + '</div>';
      x += fld('Move to', folderSelectHtml('mh_dst', mid, (personFolders(m.personId).filter(o => { return o.id !== mid; })[0] || {}).id));
      x += '<label class="row check-row"><input type="checkbox" id="mh_retag" checked> <span>Tag them with the new sub-folder\'s broker <small class="muted">(keeps statement sync right)</small></span></label>';
      x += `<div class="sticky-save row"><button class="btn ghost grow" id="mh_cancel" type="button">Cancel</button><button class="btn grow" id="mh_go" type="button"${(nSel ? '' : ' disabled')}>Move ${nSel}</button></div>`;
      const keepDst = $('#mh_dst', body) && $('#mh_dst', body).value;
      body.innerHTML = x;
      if (keepDst) $('#mh_dst', body).value = keepDst;
      $('#mh_all', body).onchange = function () { const on = this.checked; hs.forEach(h => { sel[h.id] = on; }); draw(); };
      $$('[data-mh]', body).forEach(c => { c.onchange = () => { sel[c.getAttribute('data-mh')] = c.checked; draw(); }; });
      $('#mh_cancel', body).onclick = () => { closeTop(); };
      $('#mh_go', body).onclick = () => {
        const ids = hs.filter(h => { return sel[h.id]; }).map(h => { return h.id; });
        const dst = $('#mh_dst', body).value;
        const rt = $('#mh_retag', body).checked;
        if (!ids.length || !dst) return;
        closeTop();doChange(`Move ${ids.length} holdings`, () => { opMoveHoldings(ids, dst, rt); }, ids.length + ' moved to ' + folderPath(member(dst)));
      };
    }
    entry.refresh = draw; draw();
  }, '', { size: 'form' });
}
function splitFlow(mid) {
  const m = member(mid);if (!m) return;
  const src = folderSources(mid);
  const ks = Object.keys(src).filter(k => { return k; });
  if (ks.length < 2) return toast('All holdings here come from one broker');
  confirmBox(`Split ${folderPath(m)} into one sub-folder per broker (${ks.map(k => { return brokerShort(k) + ' ' + src[k]; }).join(', ')})?`, () => {
    doChange(`Split ${folderLabel(m)} by broker`, () => { opSplitBySource(mid); }, `Split into ${ks.map(brokerShort).join(', ')}`);
  });
}
function reassignOrphansFlow(ids) {
  chooseFolder(`Put ${ids.length} holding${(ids.length > 1 ? 's' : '')} without folder into…`, '', dst => {
    doChange(`Reassign ${ids.length} holdings`, () => { opMoveHoldings(ids, dst, false); }, ids.length + ' moved to ' + folderPath(member(dst)));
  });
}

// ---- 2.19.4: duplicate holdings card (Check accounts) ----
function dupName(h) { return h.type === 'stock' ? C.stockLabel(h) : (h.name || h.symbol || h.schemeCode || 'Holding'); }
function dupQtyText(h) {
  if (h.type === 'mf') return C.fmtNum(+h.units || 0, 3) + ' units · invested ' + C.fmtINR(+h.invested || 0, 0);
  const q = +h.qty || 0;
  const a = +h.avgPrice || 0;
  return C.fmtNum(q, q % 1 ? 3 : 0) + ' × avg ' + C.fmtINR(a, 2) + (h.position === 'short' ? ' · short' : '');
}
function dupCardHtml(groups) {
  const rows = {}; C.summarize(S, ctx(), {}).rows.forEach(r => { rows[r.id] = r; });
  let x = `<div class="card ac-warn dc-dups"><h3>🧬 Possible duplicate entries <span class="badge warn">${groups.length}</span></h3><p class="hint">The same holding entered more than once for the same name and broker. Choose for each: <b>Merge</b> (quantities added, weighted average cost, earliest buy date kept), <b>Keep both</b> (if they really are separate), or delete one entry. Nothing changes until you confirm, and Undo is available.</p>`;
  groups.forEach((g, gi) => {
    const p = person(g.personId);
    const h0 = g.holdings[0];
    x += `<div class="dc-g"><div class="dc-gh"><b class="grow">${esc(dupName(h0))}</b><small>${esc(p ? p.name : 'Not under a name')}${(g.broker ? ` · ${esc(brokerShort(g.broker) || g.broker)}` : ' · no broker')} · ${g.holdings.length} entries</small></div>`;
    g.holdings.forEach(h => {
      const m = member(h.memberId);
      const r = rows[h.id];
      x += `<div class="ac-h dc-row"><span class="grow"><b>${esc(dupQtyText(h))}</b><small>${esc(m ? folderPath(m) : 'no folder')}${(h.folio ? ` · folio ${esc(h.folio)}` : '')} · bought ${(h.buyDate ? esc(C.fmtDate(h.buyDate)) : '—')}${(h.source ? ` · ${esc(h.source)}` : '')}</small></span><span class="num">${(r ? C.fmtShort(r.value) : '—')}</span><button type="button" class="btn sm ghost danger-t" data-dcone="${gi}|${esc(h.id)}">Delete this</button></div>`;
    });
    x += `<div class="row gap dc-act"><button type="button" class="btn sm" data-dcmerge="${gi}">⇉ Merge</button><button type="button" class="btn sm ghost" data-dckeep="${gi}">Keep both</button></div></div>`;
  });
  return x + '</div>';
}
function opMergeHoldings(ids) {
  const hs = ids.map(id => { return S.holdings.filter(h => { return h.id === id; })[0]; }).filter(Boolean);
  const plan = DataCheck.mergeHoldings(hs); if (!plan) return null;
  Object.assign(plan.keep, plan.fields);
  S.holdings = S.holdings.filter(h => { return plan.removeIds.indexOf(h.id) < 0; });
  return plan;
}
function bindDupCard(body, groups) {
  $$('[data-dcmerge]', body).forEach(b => {
    b.onclick = () => {
      const g = groups[+b.getAttribute('data-dcmerge')];if (!g) return;
      const plan = DataCheck.mergeHoldings(g.holdings);if (!plan) return;
      const f = plan.fields;
      const h = plan.keep;
      const nm = dupName(h);
      const what = h.type === 'mf' ? C.fmtNum(f.units !== undefined ? f.units : +h.units, 3) + ' units, invested ' + C.fmtINR(f.invested !== undefined ? f.invested : +h.invested, 0)
        : C.fmtNum(f.qty !== undefined ? f.qty : +h.qty, 3).replace(/\.000$/, '') + ' at average ' + C.fmtINR(f.avgPrice !== undefined ? f.avgPrice : +h.avgPrice, 2);
      confirmBox(`Merge ${g.holdings.length} entries of ${nm} into one: ${what}${(f.buyDate || h.buyDate ? `, bought ${C.fmtDate(f.buyDate || h.buyDate)}` : '')}? It stays in ${(member(h.memberId) ? folderPath(member(h.memberId)) : 'its folder')}.`, () => {
        doChange(`Merge ${nm}`, () => { opMergeHoldings(g.ids); }, nm + ' merged into one entry');
      });
    };
  });
  $$('[data-dckeep]', body).forEach(b => {
    b.onclick = () => {
      const g = groups[+b.getAttribute('data-dckeep')]; if (!g) return;
      doChange(`Keep both · ${dupName(g.holdings[0])}`, () => { if (!Array.isArray(S.dupOk)) S.dupOk = []; if (S.dupOk.indexOf(g.sig) < 0) S.dupOk.push(g.sig); }, 'Kept as separate entries');
    };
  });
  $$('[data-dcone]', body).forEach(b => {
    b.onclick = () => {
      const v = b.getAttribute('data-dcone').split('|');
      const g = groups[+v[0]];
      if (!g) return;
      const h = g.holdings.filter(x => { return x.id === v[1]; })[0];if (!h) return;
      confirmBox(`Delete this entry of ${dupName(h)} (${dupQtyText(h)})? The other ${(g.holdings.length - 1 === 1 ? 'entry stays' : (g.holdings.length - 1) + ' entries stay')}.`, () => {
        doChange(`Delete duplicate ${dupName(h)}`, () => { S.holdings = S.holdings.filter(x => { return x.id !== h.id; }); }, 'Duplicate entry deleted');
      });
    };
  });
}

// ---- Accounts check screen ----
function openAccountsCheck(focusPid) {
  let onlyIssues = false;
  const firstPid = focusPid || '';
  openSheet('Check accounts', (body, entry) => {
    function draw() {
      const A0 = accountsAudit(true);
      let x = `<div class="ac-sum card soft"><div><b>${(S.persons || []).length}</b><small>main names</small></div><div><b>${S.members.length}</b><small>sub-folders</small></div><div><b>${S.holdings.length}</b><small>holdings</small></div><div class="${(A0.issues ? 'warn-t' : 'gain')}"><b>${A0.issues}</b><small>to check</small></div></div>`;
      x += `<div class="row wrap gap ac-tools"><button type="button" class="chip${(onlyIssues ? ' on' : '')}" id="ac_only">Only with issues</button><button type="button" class="btn sm ghost" id="ac_manage">👥 Manage profiles</button>${(snapList().length ? '<button type="button" class="btn sm ghost" id="ac_undo">↩ Undo last change</button>' : '')}</div>`;
      if (A0.orphanHoldings.length) {
        const ov = C.summarize({ members: S.members, holdings: A0.orphanHoldings }, ctx(), {});
        x += `<div class="card ac-warn"><h3>⚠ Holdings without a folder <span class="badge warn">${A0.orphanHoldings.length}</span></h3><p class="hint">Their sub-folder was deleted or never existed, so they are counted in Whole family but shown under no name. ${C.fmtINR(ov.value, 0)} in total.</p>${ov.rows.slice(0, 12).map(r => { return `<div class="ac-h"><span class="grow"><b>${esc(r.type === 'stock' ? C.stockLabel(r.h) : r.name)}</b><small>${esc(C.CLASS_LABEL[r.cls] || r.cls)}${(r.h.source ? ` · ${esc(r.h.source)}` : '')}</small></span><span class="num">${C.fmtShort(r.value)}</span><button type="button" class="btn sm ghost" data-orph1="${esc(r.id)}">Move</button></div>`; }).join('')}<button type="button" class="btn sm block mt" id="ac_orph">Reassign all ${A0.orphanHoldings.length} to a sub-folder…</button></div>`;
      }
      if (A0.dups.length) x += dupCardHtml(A0.dups);
      if (A0.strays.length) x += `<div class="card ac-warn"><h3>👤 Names that look like part of another name <span class="badge warn">${A0.strays.length}</span></h3><p class="hint">Single-word names that are also a word of a fuller name, usually a stray duplicate. Move it under the full name, or delete it (you choose what happens to its holdings).</p>${A0.strays.map(r => {
        const fs2 = personFolders(r.id);
        const ids2 = fs2.map(m => { return m.id; });
        const n2 = S.holdings.filter(h => { return ids2.indexOf(h.memberId) >= 0; }).length;
        return `<div class="ac-h dc-stray"><span class="grow"><b>${esc(r.name)}</b><small>looks like ${r.like.map(l => { return esc(l.name); }).join(' / ')} · ${fs2.length} sub-folder${(fs2.length === 1 ? '' : 's')} · ${n2} holding${(n2 === 1 ? '' : 's')}</small></span><button type="button" class="btn sm" data-dcunder="${esc(r.id)}|${esc(r.like[0].id)}">Move under ${esc(r.like[0].name)}</button><button type="button" class="btn sm ghost danger-t" data-dcdel="${esc(r.id)}|${esc(r.like[0].id)}">🗑 Delete name…</button></div>`;
      }).join('')}</div>`;
      if (A0.orphanFolders.length) x += `<div class="card ac-warn"><h3>⚠ Sub-folders without a main name</h3>${A0.orphanFolders.map(m => { return `<div class="ac-h"><span class="grow"><b>${esc(m.name)}</b></span><button type="button" class="btn sm ghost" data-acmove="${esc(m.id)}">Assign…</button></div>`; }).join('')}</div>`;
      const list = A0.persons.slice();
      if (firstPid) list.sort((a, b) => { return (b.p.id === firstPid) - (a.p.id === firstPid); });
      list.forEach(rec => {
        const p = rec.p;
        const bad = rec.flags.length + rec.folders.reduce((s, f) => { return s + f.flags.length; }, 0);
        if (onlyIssues && !bad && !rec.candidates.length) return;
        x += `<div class="card ac-p" id="ac_p_${esc(p.id)}"><div class="ac-ph"><i class="dot" style="background:${esc(p.color || '#999')}"></i><b class="grow">${esc(p.name)}${entityBadge(p)}</b><span class="num"><b>${C.fmtShort(rec.value)}</b></span><button type="button" class="btn sm ghost" data-pact="${esc(p.id)}" aria-label="Options for ${esc(p.name)}">⋯</button></div>`;
        rec.flags.forEach(fl => { x += `<div class="ac-flag warn">⚠ ${esc(fl.t)} <button type="button" class="btn sm ghost" data-addsub2="${esc(p.id)}">+ Sub-folder</button></div>`; });
        rec.folders.forEach(f => {
          const m = f.m;
          const c = f.counts;
          const parts = [['stock', 'Stocks'], ['mf', 'MF'], ['fd', 'FD'], ['sgb', 'SGB'], ['bond', 'Bonds'], ['other', 'Other']].filter(k => { return c[k[0]]; }).map(k => { return k[1] + ' ' + c[k[0]]; });
          x += `<div class="ac-f${(f.flags.length ? ' has-flag' : '')}"><div class="ac-fh"><span class="ds-tree">└</span><b class="grow">${esc(f.label)}</b>${(m.broker ? `<span class="ac-tag">${esc(brokerShort(m.broker))}</span>` : '<span class="ac-tag warn">no broker</span>')}<span class="num">${C.fmtShort(f.value)}</span></div>`;
          if (showDemat(m)) x += `<div class="ac-dm">${dematHtml(m)}</div>`;
          const mfp = S.holdings.filter(h => { return h.memberId === m.id && h.type === 'mf'; }).map(mfPlatformOf).filter((v, i, a) => { return v && a.indexOf(v) === i; });
          if (mfp.length) x += `<div class="ac-dm">🧺 MF via ${esc(mfp.join(', '))}</div>`;
          x += `<div class="ac-fs">${(parts.length ? parts.join(' · ') : '0 holdings')} · ${(m.lastImport ? `last import ${fmtDay(m.lastImport)}` : 'no import yet')}${(C.personKey(m.name) !== C.personKey(f.label) && C.personKey(shortFolderName(m, p)) !== C.personKey(f.label) ? ` · <span class="muted">${esc(m.name)}</span>` : '')}</div>`;
          if (f.flags.length) x += `<div class="ac-flags">${f.flags.map(fl => {
  let act = '';
  if (fl.k === 'mixed') act = `<button type="button" class="btn sm" data-acsplit="${esc(m.id)}">Split by broker</button>`;
  else if (fl.k === 'tag' || fl.k === 'settag') act = `<button type="button" class="btn sm" data-acsettag="${esc(m.id)}|${esc(fl.src)}">Tag as ${esc(brokerShort(fl.src))}</button>`;
  else if (fl.k === 'other') act = `<button type="button" class="btn sm" data-acto="${esc(m.id)}|${esc(fl.pid)}">Move to ${esc((person(fl.pid) || {}).name || '')}</button>`;
  else if (fl.k === 'empty') act = `<button type="button" class="btn sm ghost" data-acdel="${esc(m.id)}">Delete</button>`;
  else if (fl.k === 'nobroker' || fl.k === 'dup') act = `<button type="button" class="btn sm ghost" data-acedit="${esc(m.id)}">Set broker / name</button>`;
  else if (fl.k === 'nodp') act = `<button type="button" class="btn sm ghost" data-acedit="${esc(m.id)}">Add DP ID</button>`;
  const info = fl.k === 'settag' || fl.k === 'nodp';
  return `<div class="ac-flag ${(info ? 'info' : 'warn')}"><span class="grow">${(info ? 'ℹ ' : '⚠ ')}${esc(fl.t)}</span>${act}</div>`;
}).join('')}</div>`;
          x += `<div class="ac-act"><button type="button" class="btn sm ghost" data-acedit="${esc(m.id)}">✎ Name / broker / DP ID</button><button type="button" class="btn sm ghost" data-acmove="${esc(m.id)}">⤴ Move</button><button type="button" class="btn sm ghost" data-fact="${esc(m.id)}" aria-label="More options for ${esc(f.label)}">⋯</button></div></div>`;
        });
        if (rec.candidates.length) x += `<div class="ac-cand"><div class="ac-cand-h">Not yet linked: entries that look like they belong to ${esc(p.name)}</div>${rec.candidates.map(cd => { return `<div class="ac-h"><span class="grow"><b>${esc(cd.name)}</b><small>${esc(cd.sub)}</small></span><button type="button" class="btn sm" data-aclink="${cd.kind}|${esc(cd.id)}|${esc(p.id)}">Move here</button></div>`; }).join('')}</div>`;
        x += `<button type="button" class="ds-addsub" data-addsub2="${esc(p.id)}">+ Sub-folder for ${esc(p.name)}</button></div>`;
      });
      body.innerHTML = x;
      bindMasks(body);
      const on = (sel, fn) => { $$(sel, body).forEach(b => { b.onclick = () => { fn(b); }; }); };
      $('#ac_only', body).onclick = () => { onlyIssues = !onlyIssues; draw(); };
      $('#ac_manage', body).onclick = () => { openManageProfiles(); };
      if ($('#ac_undo', body)) $('#ac_undo', body).onclick = () => { undoLast(); };
      if ($('#ac_orph', body)) $('#ac_orph', body).onclick = () => { reassignOrphansFlow(A0.orphanHoldings.map(h => { return h.id; })); };
      on('[data-orph1]', b => { reassignOrphansFlow([b.getAttribute('data-orph1')]); });
      on('[data-pact]', b => { scopeActions(`p:${b.getAttribute('data-pact')}`); });
      on('[data-fact]', b => { scopeActions(`f:${b.getAttribute('data-fact')}`); });
      on('[data-acedit]', b => { editSubFolder(b.getAttribute('data-acedit')); });
      on('[data-acmove]', b => { moveFolderFlow(b.getAttribute('data-acmove')); });
      on('[data-achold]', b => { moveHoldingsFlow(b.getAttribute('data-achold')); });
      on('[data-acsplit]', b => { splitFlow(b.getAttribute('data-acsplit')); });
      on('[data-acdel]', b => { deleteFolderFlow(b.getAttribute('data-acdel')); });
      on('[data-addsub2]', b => { addSubFolderQuick(b.getAttribute('data-addsub2')); });
      on('[data-acsettag]', b => {
        const v = b.getAttribute('data-acsettag').split('|');
        const m = member(v[0]);
        doChange(`Tag ${folderLabel(m)} as ${brokerShort(v[1])}`, () => {
          const p = person(m.personId);
          const wasLbl = folderLabel(m, p);
          m.broker = C.brokerCanon(v[1]);const t = brokerTag(v[1]);if (t) m.kind = t[2];if (wasLbl === 'Main account' || (p && C.personKey(shortFolderName(m, p)) === C.personKey(p.name))) m.name = (p ? p.name + ' · ' : '') + brokerShort(v[1]);
        }, folderLabel(m) + ' tagged ' + brokerShort(v[1]));
      });
      on('[data-acto]', b => {
        const v = b.getAttribute('data-acto').split('|');
        const m = member(v[0]);
        const from = m.personId;
        doChange(`Move ${folderLabel(m)}`, () => { opMoveFolder(v[0], v[1]); }, `Moved to ${person(v[1]).name}`);afterFolderLeft(from, v[1]);
      });
      on('[data-aclink]', b => {
        const v = b.getAttribute('data-aclink').split('|');
        if (v[0] === 'p') { const q = person(v[1]); doChange(`Move ${q.name} under ${person(v[2]).name}`, rec => { return mergePersonInto(v[1], v[2], rec.docs); }, q.name + ' is now under ' + person(v[2]).name); }
        else {
          const m = member(v[1]);
          const from = m.personId;
          doChange(`Move ${m.name}`, () => { opMoveFolder(v[1], v[2]); }, `Moved under ${person(v[2]).name}`);afterFolderLeft(from, v[2]);
        }
      });
      on('[data-dcdel]', b => { const v = b.getAttribute('data-dcdel').split('|'); deleteProfileFlow(v[0], v[1]); });
      on('[data-dcunder]', b => {
        const v = b.getAttribute('data-dcunder').split('|');
        const q = person(v[0]);
        const d = person(v[1]);
        if (!q || !d) return;confirmBox(`Move ${q.name} (its sub-folders and holdings) under ${d.name}? The name ${q.name} is removed.`, () => { doChange(`Move ${q.name} under ${d.name}`, rec => { return mergePersonInto(v[0], v[1], rec.docs); }, q.name + ' is now under ' + d.name); });
      });
      bindDupCard(body, A0.dups);
      if (focusPid) { const el = $(`#ac_p_${focusPid}`, body); focusPid = ''; if (el && el.scrollIntoView) setTimeout(() => { try { el.scrollIntoView({ block: 'start' }); } catch (e) { } }, 30); }
    }
    entry.refresh = draw; draw();
  }, '', { size: 'wide' });
}
function addSubFolderQuick(pid) {
  const p = person(pid); if (!p) return;
  picker(`New sub-folder for ${p.name}`, BROKER_TAGS.map(t => { return { label: t[1], sub: t[0] === 'Other' ? 'Any other broker / account' : t[0], value: t[0] }; }).concat([{ label: '⚙ More options (type, colour, custom broker)…', value: '__form' }]), v => {
    if (v === '__form') return memberForm(null, null, pid);
    const t = brokerTag(v);
    doChange(`Add sub-folder ${t[1]}`, () => {
      const used = {}; S.members.forEach(x => { used[x.color] = 1; });
      S.members.push({ id: C.uid(), name: p.name + ' · ' + t[1], relation: p.relation || '', color: Charts.PALETTE.filter(c => { return !used[c]; })[0] || p.color, personId: pid, kind: t[2], broker: t[0], fromName: p.name });
      delete p.suggested;
    }, `Added ${p.name} › ${t[1]}`);
  });
}

// ---- Manage profiles screen ----
function openManageProfiles() {
  openSheet('Manage profiles', (body, entry) => {
    function draw() {
      const nIss = issueCount();
      let x = `<div class="row wrap gap mp-tools"><button type="button" class="btn sm" id="mp_add">+ Add new profile</button><button type="button" class="btn sm ghost" id="mp_check">🩺 Check accounts${(nIss ? ` <b class="mp-badge">${nIss}</b>` : '')}</button>${(snapList().length ? '<button type="button" class="btn sm ghost" id="mp_undo">↩ Undo last change</button>' : '')}</div>`;
      x += '<p class="hint">Main names in menu order. ⋯ for rename, move, delete. In the menu, long-press any name for the same options.</p>';
      (S.persons || []).forEach((p, i) => {
        const fs = personFolders(p.id);
        const v = C.summarize(S, ctx(), { memberIds: fs.map(m => { return m.id; }) }).value;
        x += `<div class="card mp-p"><div class="mp-ph"><div class="avatar" style="background:${esc(p.color || '#999')}">${esc(initials(p.name))}</div><div class="grow"><div class="li-title">${esc(p.name)}${entityBadge(p)}</div><div class="li-sub">${fs.length} sub-folder${(fs.length === 1 ? '' : 's')} · ${C.fmtShort(v)}</div></div><button type="button" class="btn sm ghost" data-mpmv="${esc(p.id)}:-1"${(i > 0 ? '' : ' disabled')} aria-label="Move ${esc(p.name)} up">↑</button><button type="button" class="btn sm ghost" data-mpmv="${esc(p.id)}:1"${(i < S.persons.length - 1 ? '' : ' disabled')} aria-label="Move ${esc(p.name)} down">↓</button><button type="button" class="btn sm ghost" data-pact="${esc(p.id)}" aria-label="Options for ${esc(p.name)}">⋯</button></div>`;
        x += `<div class="mp-subs">${fs.map(m => { const n = S.holdings.filter(h => { return h.memberId === m.id; }).length; return `<div class="mp-f"><span class="ds-tree">└</span><button type="button" class="mp-fn grow" data-acedit="${esc(m.id)}"><b>${esc(folderLabel(m, p))}</b><small>${(m.broker ? esc(brokerShort(m.broker)) : '<span class="warn-t">no broker tag</span>')} · ${n} holding${(n === 1 ? '' : 's')}</small></button><button type="button" class="btn sm ghost" data-fact="${esc(m.id)}" aria-label="Options for ${esc(folderLabel(m, p))}">⋯</button></div>`; }).join('')}${(fs.length ? '' : '<div class="hint">No sub-folders yet.</div>')}</div>`;
        x += `<div class="mp-act"><button type="button" class="btn sm ghost" data-addsub2="${esc(p.id)}">+ Sub-folder</button><button type="button" class="btn sm ghost" data-mpmove="${esc(p.id)}">⤵ Move under…</button><button type="button" class="btn sm ghost danger-t" data-mpdel="${esc(p.id)}">🗑 Delete</button></div></div>`;
      });
      body.innerHTML = x;
      const on = (sel, fn) => { $$(sel, body).forEach(b => { b.onclick = () => { fn(b); }; }); };
      $('#mp_add', body).onclick = () => { addProfileForm(); };
      $('#mp_check', body).onclick = () => { openAccountsCheck(); };
      if ($('#mp_undo', body)) $('#mp_undo', body).onclick = () => { undoLast(); };
      on('[data-mpmv]', b => { const v = b.getAttribute('data-mpmv').split(':'); movePerson(v[0], +v[1]); draw(); });
      on('[data-pact]', b => { scopeActions(`p:${b.getAttribute('data-pact')}`); });
      on('[data-fact]', b => { scopeActions(`f:${b.getAttribute('data-fact')}`); });
      on('[data-acedit]', b => { editSubFolder(b.getAttribute('data-acedit')); });
      on('[data-addsub2]', b => { addSubFolderQuick(b.getAttribute('data-addsub2')); });
      on('[data-mpmove]', b => { movePersonFlow(b.getAttribute('data-mpmove')); });
      on('[data-mpdel]', b => { deleteProfileFlow(b.getAttribute('data-mpdel')); });
    }
    entry.refresh = draw; draw();
  }, '', { size: 'wide' });
}
