/* MarketPulse Pro · Profiles, Documents, PAN / Aadhaar review (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
function openProfile(pid) {
  requirePin('Profiles hold PAN, Aadhaar and bank details.', () => {
    let p = person(pid); if (!p) return;
    openSheet(p.name + ' · profile', (body, entry) => {
      function draw() {
        p = person(pid); if (!p) return closeTop();
        const f = p.profile || {};
        let x = `<div class="card prof-head"><div class="avatar lg" style="background:${esc(p.color || '#999')}">${esc(initials(p.name))}</div><div class="grow"><div class="li-title">${esc(f.fullName || p.name)}${entityBadge(p)}</div><div class="li-sub">${esc([p.entity, p.relation].filter(Boolean).join(' · '))}</div></div><button class="btn sm" id="pr_edit">✎ Edit</button><button class="btn sm ghost" id="pr_scan">📷 Scan PAN / Aadhaar</button><input type="file" id="pr_scanIn" accept="application/pdf,image/*" hidden></div>`;
        x += `<div class="card"><h3>Personal</h3><div class="kvs">${kv('Full name', txt(f.fullName))}${kv('Father’s name', txt(f.fatherName))}${kv('Gender', txt(f.gender))}${kv('Entity type', txt(p.entity))}${kv('Relation', txt(p.relation))}${kv(p.entity === 'HUF' ? 'Karta' : 'Date of birth', txt(p.entity === 'HUF' ? f.karta : (f.dob ? C.fmtDate(f.dob) : '')))}${kv('Phone', f.phone ? `<a href="tel:${esc(f.phone)}">${esc(f.phone)}</a>` : txt(''))}${kv('Email', f.email ? `<a href="mailto:${esc(f.email)}">${esc(f.email)}</a>` : txt(''))}</div>${kv('Address', txt(f.address))}</div>`;
        x += `<div class="card"><h3>IDs <span class="muted small">tap to reveal</span></h3><div class="kvs">${kv('PAN', maskedHtml(f.pan, 'pan'))}${kv('Aadhaar', maskedHtml(f.aadhaar, 'aadhaar'))}${(f.ckyc ? kv('CKYC', maskedHtml(f.ckyc)) : '')}</div></div>`;
        x += `<div class="card"><h3>Bank accounts</h3>${((f.banks || []).length ? f.banks.map(b => { return `<div class="sub-card"><b>${esc(b.bank || 'Bank')}</b>${(b.type ? ` <span class="badge">${esc(b.type)}</span>` : '')}<div class="kvs">${kv('Account no.', maskedHtml(b.acct))}${kv('IFSC', txt(b.ifsc))}${kv('Branch', txt(b.branch))}</div></div>`; }).join('') : '<div class="muted small">None added.</div>')}</div>`;
        x += `<div class="card"><h3>Demat / broker accounts</h3>${((f.demats || []).length ? f.demats.map(d => { return `<div class="sub-card"><b>${esc(d.broker || 'Broker')}</b><div class="kvs">${kv('Client ID', maskedHtml(d.clientId))}${kv('DP / BO ID', maskedHtml(d.boId))}${kv('Depository', txt(d.dp))}</div></div>`; }).join('') : '<div class="muted small">None added.</div>')}</div>`;
        const pfs = personFolders(pid);
        x += `<div class="card"><h3>Broker accounts · sub-folders <span class="muted small">DP ID, Client ID</span></h3>${(pfs.length ? pfs.map(m => { return `<div class="sub-card"><b>${esc(folderLabel(m, p))}</b>${(m.broker && brokerShort(m.broker) !== folderLabel(m, p) ? ` <span class="badge">${esc(brokerShort(m.broker))}</span>` : '')}<div class="kvs">${(showDemat(m) ? kv('Depository', txt(m.depository || (m.dpId ? (/^IN/i.test(m.dpId) ? 'NSDL' : 'CDSL') : ''))) + kv('DP ID', txt(m.dpId)) + kv('Client ID', maskedHtml(m.dpClientId)) : '')}${(m.clientId ? kv('Trading / UCC code', maskedHtml(m.clientId)) : '')}</div><button type="button" class="btn sm ghost" data-pfdm="${esc(m.id)}">✎ Edit DP ID / broker</button></div>`; }).join('') : '<div class="muted small">No sub-folders yet.</div>')}</div>`;
        const pmf = C.summarize(S, ctx(), { memberIds: pfs.map(m => { return m.id; }) }).rows.filter(r => { return r.type === 'mf'; });
        if (pmf.length) x += `<div class="card"><h3>Mutual funds by broker / platform</h3>${platformGroups(pmf).map(g => { return `<div class="sub-card"><b>${esc(g.label)}</b> <span class="muted small">${g.n}${(g.n === 1 ? ' scheme' : ' schemes')} · ${C.fmtShort(g.val)}</span><div class="small">${g.rows.map(r => { return esc(r.name) + (r.h.folio ? ` <span class="muted">· Folio ${esc(r.h.folio)}</span>` : ''); }).join('<br>')}</div></div>`; }).join('')}</div>`;
        const n = f.nominee || {};
        x += `<div class="card"><h3>Nominee</h3><div class="kvs">${kv('Name', txt(n.name))}${kv('Relation', txt(n.relation))}${kv('Phone', txt(n.phone))}${kv('Share', txt(n.share))}</div></div>`;
        x += `<div class="card"><h3>Insurance &amp; notes</h3>${kv('Insurance', `<div class="pre">${txt(f.insurance)}</div>`)}${kv('Other notes', `<div class="pre">${txt(f.notes)}</div>`)}</div>`;
        x += '<div class="card"><h3>Documents <span class="muted small">stored only on this device</span></h3><div id="docList" class="muted small">Loading…</div><button class="btn ghost block mt" id="docAdd">📎 Attach image / PDF</button><input type="file" id="docIn" accept="image/*,application/pdf" multiple hidden></div>';
        x += `<p class="hint">🔒 Profile details and documents never leave this device. ${(S.settings.pin ? 'Protected by your app PIN (locks again after 5 minutes).' : 'Set an app PIN in Settings → Security to require it before profiles open.')}</p>`;
        body.innerHTML = x;
        bindMasks(body);
        $('#pr_edit', body).onclick = () => { profileForm(pid); };
        $$('[data-pfdm]', body).forEach(b => { b.onclick = () => { editSubFolder(b.getAttribute('data-pfdm')); }; });
        $('#pr_scan', body).onclick = () => { $('#pr_scanIn', body).click(); };
        $('#pr_scanIn', body).onchange = e => { const fl = (e.target.files || [])[0]; e.target.value = ''; if (fl) scanIdCard(pid, fl, () => { const el = document.getElementById('pr_scanIn'); if (el) el.click(); }); };
        $('#docAdd', body).onclick = () => { $('#docIn', body).click(); };
        $('#docIn', body).onchange = e => { addDocs(pid, Array.prototype.slice.call(e.target.files || [])).then(loadDocs); e.target.value = ''; };
        loadDocs();
      }
      function loadDocs() {
        const box = $('#docList', body); if (!box) return;
        if (!window.Vault) { box.textContent = 'Document storage unavailable.'; return; }
        Vault.listDocs(pid).then(l => {
          if (!document.body.contains(box)) return;
          box.classList.remove('muted', 'small');
          box.innerHTML = l.length ? l.map(d => { return `<div class="doc"><div class="doc-ic">${(/^image\//.test(d.type) ? '🖼️' : (/pdf/.test(d.type) ? '📄' : '📎'))}</div><div class="grow"><div class="li-title">${esc(d.name)}</div><div class="li-sub">${fmtSize(d.size || 0)} · ${fmtDay(d.added)}</div></div><button class="icon-btn sm" data-doc-view="${esc(d.id)}" aria-label="View">👁</button><button class="btn sm ghost" data-doc-dl="${esc(d.id)}" aria-label="${bi('Download', 'सहेजें')}">${bi('⬇ Save', '⬇ सहेजें')}</button><button class="icon-btn sm danger" data-doc-del="${esc(d.id)}" aria-label="Delete">🗑</button></div>`; }).join('') : '<div class="muted small">No documents yet (PAN card, Aadhaar, passbook, policy…).</div>';
          $$('[data-doc-view]', box).forEach(b => { b.onclick = () => { viewDoc(b.getAttribute('data-doc-view')); }; });
          $$('[data-doc-dl]', box).forEach(b => { b.onclick = () => { downloadDoc(b.getAttribute('data-doc-dl')); }; });
          $$('[data-doc-del]', box).forEach(b => { b.onclick = () => { confirmBox('Delete this document from the device?', () => { Vault.delDoc(b.getAttribute('data-doc-del')).then(() => { toast('Document deleted'); loadDocs(); }); }); }; });
        }).catch(e => { box.textContent = `Could not open document storage: ${e.message}`; });
      }
      entry.refresh = draw; draw();
    }, '', { size: 'wide' });
  });
}
function addDocs(pid, files) {
  if (!files.length) return Promise.resolve();
  Vault.persist();
  return files.reduce((ch, f) => {
    return ch.then(() => {
      if (f.size > 25 * 1048576) { toast(f.name + ' is over 25 MB, skipped'); return; }
      return Vault.putDoc({ id: `d_${C.uid()}`, personId: pid, name: f.name || 'document', type: f.type || 'application/octet-stream', size: f.size, added: Date.now(), blob: f });
    });
  }, Promise.resolve()).then(() => { toast(files.length + ' document' + (files.length > 1 ? 's' : '') + ' saved on this device'); }).catch(e => { toast(`Could not save: ${e.message}`); });
}
function viewDoc(id) {
  Vault.getDoc(id).then(d => {
    if (!d) return;
    const url = URL.createObjectURL(d.blob);
    openSheet(d.name, (body, entry) => {
      body.innerHTML = /^image\//.test(d.type) ? `<img class="doc-img" src="${url}" alt="">` : (/pdf/.test(d.type) ? `<iframe class="doc-frame" sandbox="allow-same-origin" src="${url}" title="document"></iframe><p class="hint">If the PDF does not show here, use Download or Open.</p>` : '<p class="hint">Preview not available.</p>');
      body.innerHTML += '<div class="row mt"><button class="btn ghost grow" id="dv_open">' + bi('Open in new tab', 'नए टैब में खोलें') + '</button><button class="btn grow" id="dv_dl">' + bi('⬇ Download', '⬇ फ़ोन में सहेजें') + '</button></div>';
      $('#dv_open', body).onclick = () => { window.open(url, '_blank', 'noopener'); };
      $('#dv_dl', body).onclick = () => { downloadDoc(id); };
      entry.onClose = () => { setTimeout(() => { URL.revokeObjectURL(url); }, 60000); };
    }, '', { size: 'wide' });
  });
}
function downloadDoc(id) {
  Vault.getDoc(id).then(d => {
    if (!d) return;
    const url = URL.createObjectURL(d.blob);
    const a = document.createElement('a');
    a.href = url;a.download = d.name;document.body.appendChild(a);a.click();a.remove();
    setTimeout(() => { URL.revokeObjectURL(url); }, 30000);
  });
}
function profileForm(pid) {
  const p = person(pid); if (!p) return;
  const f = JSON.parse(JSON.stringify(p.profile || {}));
  f.banks = f.banks || []; f.demats = f.demats || []; f.nominee = f.nominee || {};
  openSheet(`Edit profile · ${p.name}`, body => {
    function rowsHtml() {
      let x = `<div class="section-title">Bank accounts</div>${f.banks.map((b, i) => {
  return `<div class="sub-card" data-bank="${i}"><div class="grid2">${fld('Bank', inp(`b_bank${i}`, b.bank, 'text', 'data-bk="bank"'))}${fld('Account type', inp(`b_type${i}`, b.type, 'text', 'data-bk="type" placeholder="Savings / Current"'))}</div><div class="grid2">${fld('Account number', inp(`b_acct${i}`, b.acct, 'text', 'data-bk="acct" inputmode="numeric" autocomplete="off"'))}${fld('IFSC', inp(`b_ifsc${i}`, b.ifsc, 'text', 'data-bk="ifsc" autocapitalize="characters"'))}</div>${fld('Branch', inp(`b_br${i}`, b.branch, 'text', 'data-bk="branch"'))}<button type="button" class="btn sm danger" data-rm-bank="${i}">Remove</button></div>`;
}).join('')}<button type="button" class="btn sm ghost" id="addBank">+ Add bank account</button>`;
      x += `<div class="section-title">Demat / broker accounts</div>${f.demats.map((d, i) => {
  return `<div class="sub-card" data-demat="${i}"><div class="grid2">${fld('Broker', inp(`d_br${i}`, d.broker, 'text', 'data-dk="broker" list="brokerList"'))}${fld('Depository', `<select data-dk="dp"><option value="">—</option><option${(d.dp === 'CDSL' ? ' selected' : '')}>CDSL</option><option${(d.dp === 'NSDL' ? ' selected' : '')}>NSDL</option></select>`)}</div><div class="grid2">${fld('Client ID', inp(`d_cid${i}`, d.clientId, 'text', 'data-dk="clientId" autocomplete="off"'))}${fld('DP / BO ID', inp(`d_bo${i}`, d.boId, 'text', 'data-dk="boId" autocomplete="off"'))}</div><button type="button" class="btn sm danger" data-rm-demat="${i}">Remove</button></div>`;
}).join('')}<button type="button" class="btn sm ghost" id="addDemat">+ Add demat account</button>`;
      return x;
    }
    function collect() {
      $$('[data-bank]', body).forEach(c => { const b = f.banks[+c.getAttribute('data-bank')]; $$('[data-bk]', c).forEach(i => { b[i.getAttribute('data-bk')] = i.value.trim(); }); });
      $$('[data-demat]', body).forEach(c => { const d = f.demats[+c.getAttribute('data-demat')]; $$('[data-dk]', c).forEach(i => { d[i.getAttribute('data-dk')] = i.value.trim(); }); });
    }
    function draw() {
      let x = `<datalist id="brokerList">${C.brokerLabels().map(b => { return `<option value="${esc(b)}">`; }).join('')}</datalist>`;
      x += '<div class="card soft scan-box"><b>📷 Fill from PAN / Aadhaar</b><div class="hint">Photo or PDF of the card. Read on this device (nothing is uploaded); you check every field before it is saved.</div><button type="button" class="btn sm mt" id="pr_scanF">Choose photo / PDF</button><input type="file" id="pr_scanFIn" accept="application/pdf,image/*" hidden></div>';
      x += fld('Full name', inp('pr_full', f.fullName || p.name));
      x += `<div class="grid2">${fld('Father’s name', inp('pr_father', f.fatherName))}${fld('Gender', `<select id="pr_gender"><option value="">—</option>${['Male', 'Female', 'Transgender'].map(o => { return `<option${(f.gender === o ? ' selected' : '')}>${o}</option>`; }).join('')}</select>`)}</div>`;
      x += `<div class="grid2">${(p.entity === 'HUF' ? fld('Karta', inp('pr_karta', f.karta)) : fld('Date of birth', inp('pr_dob', f.dob, 'date')))}${fld('Phone', inp('pr_phone', f.phone, 'tel'))}</div>`;
      x += fld('Email', inp('pr_email', f.email, 'email'));
      x += fld('Address', `<textarea id="pr_addr" class="short">${esc(f.address || '')}</textarea>`);
      x += `<div class="grid2">${fld('PAN', inp('pr_pan', f.pan, 'text', 'autocapitalize="characters" autocomplete="off" maxlength="10"'))}${fld('Aadhaar', inp('pr_aad', f.aadhaar, 'text', 'inputmode="numeric" autocomplete="off" maxlength="14"'))}</div>`;
      x += rowsHtml();
      x += `<div class="section-title">Nominee</div><div class="grid2">${fld('Name', inp('pr_nn', f.nominee.name))}${fld('Relation', inp('pr_nr', f.nominee.relation))}</div><div class="grid2">${fld('Phone', inp('pr_np', f.nominee.phone, 'tel'))}${fld('Share %', inp('pr_ns', f.nominee.share))}</div>`;
      x += fld('Insurance (policies, insurer, policy no., sum assured, renewal)', `<textarea id="pr_ins" class="short">${esc(f.insurance || '')}</textarea>`);
      x += fld('Other notes', `<textarea id="pr_notes" class="short">${esc(f.notes || '')}</textarea>`);
      x += '<div class="sticky-save"><button class="btn block" id="pr_save">Save profile</button></div>';
      body.innerHTML = x;
      $('#addBank', body).onclick = () => { collect(); f.banks.push({}); keep(); };
      $('#pr_scanF', body).onclick = () => { $('#pr_scanFIn', body).click(); };
      $('#pr_scanFIn', body).onchange = e => {
        const fl = (e.target.files || [])[0]; e.target.value = ''; if (!fl) return;
        collect(); top();
        // scan into this unsaved form: the review sheet writes to the profile, then the form reloads from it
        const before = JSON.stringify(p.profile || {});
        scanIdCard(pid, fl, () => { const el = document.getElementById('pr_scanFIn'); if (el) el.click(); });
        const iv = setInterval(() => { if (!document.body.contains(body)) return clearInterval(iv); if (JSON.stringify(p.profile || {}) !== before) { clearInterval(iv); ['fullName', 'fatherName', 'dob', 'gender', 'pan', 'aadhaar', 'address'].forEach(k => { if (p.profile[k]) f[k] = p.profile[k]; }); keep(); } }, 500);
        setTimeout(() => { clearInterval(iv); }, 10 * 60000);
      };
      $('#addDemat', body).onclick = () => { collect(); f.demats.push({}); keep(); };
      $$('[data-rm-bank]', body).forEach(b => { b.onclick = () => { collect(); f.banks.splice(+b.getAttribute('data-rm-bank'), 1); keep(); }; });
      $$('[data-rm-demat]', body).forEach(b => { b.onclick = () => { collect(); f.demats.splice(+b.getAttribute('data-rm-demat'), 1); keep(); }; });
      $('#pr_save', body).onclick = () => {
        collect(); top();
        const pan = (f.pan || '').toUpperCase();
        if (pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) return toast('PAN looks wrong (format ABCDE1234F)');
        const aad = (f.aadhaar || '').replace(/\D/g, '');
        if (aad && aad.length !== 12) return toast('Aadhaar must be 12 digits');
        f.pan = pan; f.aadhaar = aad ? aad.replace(/(\d{4})(?=\d)/g, '$1 ') : '';
        f.banks = f.banks.filter(b => { return b.bank || b.acct; }); f.demats = f.demats.filter(d => { return d.broker || d.clientId || d.boId; });
        p.profile = f; save(); closeTop(); toast('Profile saved on this device');
        const tp = sheetStack[sheetStack.length - 1]; if (tp && tp.refresh) tp.refresh();
      };
    }
    function top() {
      const g = id => { const e = $(`#${id}`, body); return e ? e.value.trim() : undefined; };
      f.fullName = g('pr_full'); if (g('pr_father') !== undefined) f.fatherName = g('pr_father'); if (g('pr_gender') !== undefined) f.gender = g('pr_gender'); if (g('pr_dob') !== undefined) f.dob = g('pr_dob'); if (g('pr_karta') !== undefined) f.karta = g('pr_karta');
      f.phone = g('pr_phone'); f.email = g('pr_email'); f.address = g('pr_addr'); f.pan = g('pr_pan'); f.aadhaar = g('pr_aad');
      f.nominee = { name: g('pr_nn'), relation: g('pr_nr'), phone: g('pr_np'), share: g('pr_ns') }; f.insurance = g('pr_ins'); f.notes = g('pr_notes');
    }
    function keep() { top(); const y = body.scrollTop; draw(); body.scrollTop = y; }
    draw();
  }, '', { size: 'form' });
}

// ---------------- Profiles screen ----------------
function maskMid(v, keepA, keepB) { v = String(v || ''); if (!v) return ''; if (v.length <= keepA + keepB) return v; return v.slice(0, keepA) + '••••' + v.slice(v.length - keepB); }
function renderProfiles(el) {
  let x = `<div class="card soft hint">🔒 Personal profiles: name, date of birth, PAN, Aadhaar, bank & demat accounts, nominee and documents for every person. Stored only on this device${(S.settings.pin ? ', opened with your app PIN.' : '. Set an app PIN in Settings › Security to lock them.')}</div><div class="dgrid">`;
  (S.persons || []).forEach(p => {
    const f = p.profile || {};
    const banks = (f.banks || []).length;
    const filled = ['fullName', 'dob', 'pan', 'aadhaar', 'phone'].filter(k => { return f[k]; }).length + (banks ? 1 : 0);
    x += `<div class="card prof-card"><div class="pc-head"><div class="avatar lg" style="background:${esc(p.color || '#999')}">${esc(initials(p.name))}</div><div class="grow"><div class="li-title">${esc(f.fullName || p.name)}</div><div class="li-sub">${esc([p.relation, p.entity && p.entity !== 'Individual' ? p.entity : ''].filter(Boolean).join(' · ') || 'Person')}</div><div class="prog mt"><i style="width:${Math.round(filled / 6 * 100)}%"></i></div><small class="muted">Profile ${Math.round(filled / 6 * 100)}% complete</small></div></div><div class="kvs">${kv('Date of birth', f.dob ? `••/••/${String(f.dob).slice(0, 4)}` : '<span class="muted">—</span>')}${kv('PAN', f.pan ? esc(maskMid(f.pan, 2, 1)) : '<span class="muted">—</span>')}${kv('Aadhaar', f.aadhaar ? `•••• ${esc(String(f.aadhaar).replace(/\D/g, '').slice(-4))}` : '<span class="muted">—</span>')}${kv('Bank accounts', banks ? String(banks) : '<span class="muted">—</span>')}</div><div class="pc-actions"><button class="btn sm" data-pf-open="${esc(p.id)}">🔒 Open</button><button class="btn sm ghost" data-pf-edit="${esc(p.id)}">✏️ Edit</button><button class="btn sm ghost" data-pf-scan="${esc(p.id)}">📷 Scan PAN / Aadhaar</button></div></div>`;
  });
  x += '</div><button class="btn ghost block" id="pfAdd">+ Add person / entity</button><input type="file" id="pfScanIn" accept="application/pdf,image/*" hidden>';
  el.innerHTML = x;
  $$('[data-pf-open]', el).forEach(b => { b.onclick = () => { openProfile(b.getAttribute('data-pf-open')); }; });
  $$('[data-pf-edit]', el).forEach(b => { b.onclick = () => { const id = b.getAttribute('data-pf-edit'); requirePin('Profiles hold PAN, Aadhaar and bank details.', () => { profileForm(id); }); }; });
  let scanFor = null;
  const inp2 = $('#pfScanIn', el);
  $$('[data-pf-scan]', el).forEach(b => { b.onclick = () => { scanFor = b.getAttribute('data-pf-scan'); requirePin('Scanning adds ID details to the profile.', () => { inp2.click(); }); }; });
  inp2.onchange = e => { const f = (e.target.files || [])[0]; e.target.value = ''; if (f && scanFor) scanIdCard(scanFor, f, () => { const el = document.getElementById('pfScanIn'); if (el) el.click(); }); };
  $('#pfAdd', el).onclick = () => { personForm(null, () => { render(); }); };
}
function parseIdText(t) {
  const s = String(t || '');
  const flat = s.replace(/\s+/g, ' ');
  const r = {};
  const pan = flat.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').match(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/);if (pan) r.pan = pan[0];
  const aad = flat.match(/\b[2-9]\d{3}\s?\d{4}\s?\d{4}\b/);if (aad) r.aadhaar = aad[0].replace(/\D/g, '');
  const dob = flat.match(/(DOB|D\.O\.B|Date of Birth|Birth|जन्म)[^0-9]{0,20}(\d{2})[\/\-.](\d{2})[\/\-.](\d{4})/i) || flat.match(/\b(\d{2})\/(\d{2})\/(19\d{2}|20\d{2})\b/);
  if (dob) { const d = dob.length === 5 ? [dob[2], dob[3], dob[4]] : [dob[1], dob[2], dob[3]]; r.dob = d[2] + '-' + d[1] + '-' + d[0]; }
  const yob = !r.dob && flat.match(/(Year of Birth|YOB)[^0-9]{0,6}(\d{4})/i);if (yob) r.yob = yob[2];
  return r;
}
function scanIdCard(pid, file, retry) {
  const p = person(pid); if (!p) return;
  toast(`Reading ${(file.name || 'ID card')}…`);
  const save2 = () => {
    if (!window.Vault) return Promise.resolve();
    Vault.persist();
    return Vault.putDoc({ id: `d_${C.uid()}`, personId: pid, folder: 'ID proofs', name: (p.name + ' ID ' + fmtLocal(new Date())).replace(/\s+/g, ' ') + (/pdf/i.test(file.type) ? '.pdf' : ((file.name || '').match(/\.\w+$/) || ['.jpg'])[0]), type: file.type, size: file.size, added: Date.now(), blob: file });
  };
  fileToText(file, m => { toast(m); }).then(text => {
    const r = parseIdDoc(text);
    openIdReview(pid, r, text, file, save2, retry);
  }).catch(e => {
    // 6.70: a scan that could not run says so on screen, in a sheet he can read and act on, instead of a toast
    // that disappears while the photo is still on screen
    openSheet('Scanner', body => {
      const why = (typeof ocrErrText === 'function') ? ocrErrText(e) : String((e && e.message) || e || 'unknown error');
      body.innerHTML = '<div class="card warn-t" role="alert"><b>The scanner could not read this card</b><div class="hint">' + esc(why) + '. Nothing has been filled in and nothing has been saved.</div></div>'
        + '<div class="hint mt">A sharper photo in good light, with the card flat and both sides in frame, reads best. The scanner needs the internet the first time it runs on a device; after that it works offline.</div>'
        + '<div class="row gap mt"><button class="btn grow" type="button" id="scRetry">Try another photo</button><button class="btn ghost grow" type="button" id="scDoc">Only save the card</button></div>';
      const rb = $('#scRetry', body); if (rb) rb.onclick = () => { closeTop(); setTimeout(() => { if (retry) retry(); }, 220); };
      const db = $('#scDoc', body); if (db) db.onclick = () => { closeTop(); save2().then(() => { toast('Card saved in Documents › ID proofs'); }); };
    }, '', { size: 'form' });
  });
}

// ---------------- Documents screen ----------------
var DOC_FOLDERS = ['FD receipts', 'ID proofs', 'Bank', 'Insurance', 'Tax / ITR', 'Property', 'Statements', 'Other'];
var docFilter = { folder: '', person: '' }, docsUnlocked = false;
function docFolderOf(d) { return d.folder || (d.holdingId ? 'FD receipts' : 'Profile documents'); }
function renderDocs(el) {
  if (S.settings.pin && S.settings.pin.hash && !docsUnlocked) {
    el.innerHTML = '<div class="card empty"><div class="em">🔒</div><b>Documents are locked</b><p>FD receipts, ID proofs and other files are protected by your app PIN.</p><button class="btn" id="docUnlock">Unlock</button></div>';
    $('#docUnlock', el).onclick = () => { requirePin('Documents hold ID proofs and receipts.', () => { docsUnlocked = true; setTimeout(() => { docsUnlocked = false; }, 5 * 60000); render(); }); };
    return;
  }
  el.innerHTML = '<div class="card"><div class="muted small">Loading documents…</div></div>';
  if (!window.Vault) { el.innerHTML = '<div class="card">Document storage is not available in this browser.</div>'; return; }
  Vault.listDocs().then(all => {
    if (tab !== 'docs') return;
    all = all.filter(d => { return !d.trashAt; });
    const folders = {}; all.forEach(d => { const k = docFolderOf(d); (folders[k] = folders[k] || []).push(d); });
    const names = Object.keys(folders).sort((a, b) => { return (DOC_FOLDERS.indexOf(a) + 99) % 99 - (DOC_FOLDERS.indexOf(b) + 99) % 99 || a.localeCompare(b); });
    const list = all.filter(d => { return (!docFilter.folder || docFolderOf(d) === docFilter.folder) && (!docFilter.person || d.personId === docFilter.person); });
    const total = all.reduce((s, d) => { return s + (d.size || 0); }, 0);
    let x = `<div class="card hero"><div class="lbl">Documents · stored only on this device</div><div class="big">${all.length} file${(all.length === 1 ? '' : 's')}</div><div class="hero-status"><div class="pstat">${(total / 1048576).toFixed(1)} MB · ${names.length} folder${(names.length === 1 ? '' : 's')}</div></div></div>`;
    x += `<div class="folder-grid">${[`<button type="button" class="folder-tile${(!docFilter.folder ? ' on' : '')}" data-df=""><span>🗂️</span><b>All</b><small>${all.length}</small></button>`].concat(names.map(n => { return `<button type="button" class="folder-tile${(docFilter.folder === n ? ' on' : '')}" data-df="${esc(n)}"><span>${(n === 'FD receipts' ? '🏦' : n === 'ID proofs' ? '🪪' : '📁')}</span><b>${esc(n)}</b><small>${folders[n].length}</small></button>`; })).join('')}</div>`;
    x += `<div class="chips mt"><button type="button" class="chip${(!docFilter.person ? ' on' : '')}" data-dp="">Everyone</button>${(S.persons || []).map(p => { return `<button type="button" class="chip${(docFilter.person === p.id ? ' on' : '')}" data-dp="${esc(p.id)}">${esc(p.name)}</button>`; }).join('')}</div>`;
    x += `<div class="card mt">${(list.length ? list.map(d => {
      const p = person(d.personId);
      const hh = d.holdingId && S.holdings.filter(q => { return q.id === d.holdingId; })[0];
      return `<div class="doc"><div class="doc-ic">${(/^image\//.test(d.type) ? '🖼️' : (/pdf/.test(d.type) ? '📄' : '📎'))}</div><div class="grow"><div class="li-title">${esc(d.name)}</div><div class="li-sub">${esc(docFolderOf(d))}${(p ? ` · ${esc(p.name)}` : '')}${(hh ? ` · FD ${esc(hh.bank || '')}` : '')} · ${((d.size || 0) / 1024).toFixed(0)} KB · ${fmtLocal(new Date(d.added))}</div></div><button class="icon-btn" data-dv="${esc(d.id)}" aria-label="View">👁</button><button class="icon-btn" data-dm="${esc(d.id)}" aria-label="More">⋯</button></div>`;
    }).join('') : '<div class="muted small">No documents here yet.</div>')}</div>`;
    x += '<div class="row wrap-gap"><button class="btn" id="docUp">📎 Add document</button><button class="btn ghost" id="docCam">📷 Camera</button></div><input type="file" id="docIn2" accept="application/pdf,image/*" multiple hidden><input type="file" id="docCam2" accept="image/*" capture="environment" hidden>';
    el.innerHTML = x;
    $$('[data-df]', el).forEach(b => { b.onclick = () => { docFilter.folder = b.getAttribute('data-df'); render(true); }; });
    $$('[data-dp]', el).forEach(b => { b.onclick = () => { docFilter.person = b.getAttribute('data-dp'); render(true); }; });
    $$('[data-dv]', el).forEach(b => { b.onclick = () => { viewDoc(b.getAttribute('data-dv')); }; });
    $$('[data-dm]', el).forEach(b => {
      b.onclick = () => {
        const id = b.getAttribute('data-dm');
        picker('Document', [{ label: '⬇ Download', value: 'dl' }, { label: '📁 Move to folder…', value: 'mv' }, { label: '🗑 Delete', value: 'del' }], v => {
          if (v === 'dl') downloadDoc(id);
          else if (v === 'del') confirmBox('Delete this document from the device?', () => { Vault.delDoc(id).then(() => { toast('Deleted'); render(true); }); });
          else if (v === 'mv') picker('Move to', DOC_FOLDERS.map(f => { return { label: f, value: f }; }), f => { Vault.getDoc(id).then(d => { d.folder = f; return Vault.putDoc(d); }).then(() => { toast(`Moved to ${f}`); render(true); }); });
        });
      };
    });
    const upload = files => {
      if (!files.length) return;
      picker('Save in folder', DOC_FOLDERS.map(f => { return { label: f, value: f, on: f === (docFilter.folder || 'Other') }; }), folder => {
        const pickPerson = cb => { if (docFilter.person) return cb(docFilter.person); picker('Whose document?', [{ label: 'Family / general', value: '' }].concat((S.persons || []).map(p => { return { label: p.name, value: p.id }; })), cb); };
        pickPerson(pid => {
          Vault.persist();
          files.reduce((ch, f) => { return ch.then(() => { if (f.size > 25 * 1048576) { toast(f.name + ' is over 25 MB, skipped'); return; } return Vault.putDoc({ id: `d_${C.uid()}`, personId: pid || '', folder: folder, name: f.name || 'scan.jpg', type: f.type || 'application/octet-stream', size: f.size, added: Date.now(), blob: f }); }); }, Promise.resolve())
            .then(() => { toast(files.length + ' saved in ' + folder); render(true); }).catch(e => { toast(`Could not save: ${e.message}`); });
        });
      });
    };
    $('#docUp', el).onclick = () => { $('#docIn2', el).click(); };
    $('#docCam', el).onclick = () => { $('#docCam2', el).click(); };
    ['docIn2', 'docCam2'].forEach(id => { $(`#${id}`, el).onchange = e => { const fs = Array.prototype.slice.call(e.target.files || []); e.target.value = ''; upload(fs); }; });
  }).catch(e => { el.innerHTML = `<div class="card">Could not open document storage: ${esc(e.message)}</div>`; });
}

// ---------------- PAN / Aadhaar: extract, review and edit before saving ----------------
function cleanOcrLine(l) { return String(l || '').replace(/[|\\_~`"“”‘’<>{}\[\]]/g, ' ').replace(/\s{2,}/g, ' ').trim(); }
function isNameLine(l) { return /^[A-Z][A-Za-z.' ]{2,40}$/.test(l) && !/(INCOME|TAX|DEPARTMENT|GOVT|GOVERNMENT|INDIA|PERMANENT|ACCOUNT|NUMBER|CARD|SIGNATURE|FATHER|NAME|DATE|BIRTH|UNIQUE|AUTHORITY|AADHAAR|ENROL|MALE|FEMALE|DOB|YEAR|ADDRESS|HELP|WWW|VID|ISSUE)/i.test(l) && l.replace(/[^A-Za-z]/g, '').length >= 3; }
// 6.70: a name line in either script. The card prints the name in Devanagari and in English; if the OCR returns
// either one, it is offered. Nothing here requires the card to be in one language or one layout.
function isNameLineAny(l) {
  if (/^(भारत सरकार|भारतीय विशिष्ट पहचान|आधार|मेरा आधार|पता)/.test(l)) return false;
  if (/^[\u0900-\u097F][\u0900-\u097F .]{2,40}$/.test(l)) return true;
  return isNameLine(l);
}
// 6.70: the address, with or without a readable "Address" label.
//   1. the labelled form, when the label survived the scan;
//   2. otherwise the block of lines that ends in a 6-digit PIN, scored by how many of its words look like real
//      title-case words - the English block wins over a garbled Devanagari block every time on that score.
// A wrong block costs one glance in the review sheet, where every field is editable and nothing is saved without a tick.
function idAddress(lines, flat) {
  const tidy = a => String(a || '').replace(/\b(S\/O|D\/O|W\/O|C\/O)\s*[:,]?\s*[A-Za-z .']+,\s*/i, '').replace(/\s{2,}/g, ' ').replace(/\s+,/g, ',').replace(/^[^A-Za-z0-9]+/, '').trim();
  const am = flat.match(/Address\s*[:\-]?\s*(.{10,260}?\b\d{6}\b)/i);
  if (am) return tidy(am[1]);
  let best = '', bestScore = 0;
  const header = /^(unique identification|government of india|authority of india|aadhaar|print date|issue date|enrol|help@|www\.|uidai|भारत सरकार|भारतीय विशिष्ट|आधार)/i;
  for (let i = 0; i < lines.length; i++) {
    if (!/\b\d{6}\b/.test(lines[i])) continue;
    // take the lines above the PIN, stopping at a header or a label, so the block starts at the address itself
    const block = [];
    for (let j = i; j >= Math.max(0, i - 3); j--) {
      if (header.test(lines[j].replace(/^[^A-Za-z\u0900-\u097F]+/, ''))) break;
      block.unshift(lines[j]);
    }
    const joined = block.join(' ');
    if (/print date|issue date|help@|uidai|www\.|aadhaar|date of birth|year of birth|enrol/i.test(joined)) continue;
    const words = joined.split(/\s+/);
    const good = words.filter(w => { return /^[A-Z][a-z]{2,}$/.test(w); }).length;
    const commas = (joined.match(/,/g) || []).length;
    const letters = (joined.match(/[A-Za-z]/g) || []).length;
    if (letters < 20 || words.length < 4) continue;
    const score = good * 3 + commas * 2 + Math.min(letters, 120) / 20;
    if (score > bestScore) { bestScore = score; best = joined; }
  }
  return best ? tidy(best) : '';
}
function parseIdDoc(text) {
  const s = String(text || '');
  const lines = s.split(/\r?\n/).map(cleanOcrLine).filter(Boolean);
  const flat = lines.join(' ');
  const r = parseIdText(s);
  const up = flat.toUpperCase();
  r.kind = /INCOME\s*TAX|PERMANENT\s*ACCOUNT/.test(up) || (r.pan && !r.aadhaar) ? 'pan' : (/AADHAAR|UNIQUE\s*IDENTIFICATION|आधार|ENROL/.test(up) || r.aadhaar ? 'aadhaar' : '');
  // PAN: O/0 and I/1 mix-ups in the number part
  if (!r.pan) { const pm = up.replace(/[^A-Z0-9 ]/g, ' ').match(/\b([A-Z]{5})([0-9OIL]{4})([A-Z])\b/); if (pm) r.pan = pm[1] + pm[2].replace(/O/g, '0').replace(/[IL]/g, '1') + pm[3]; }
  const g = up.match(/\b(FEMALE|MALE|TRANSGENDER)\b|\/\s*(FEMALE|MALE)\b|महिला|पुरुष/);if (g) r.gender = /FEMALE|महिला/.test(g[0]) ? 'Female' : (/TRANS/.test(g[0]) ? 'Transgender' : 'Male');
  const idx = re => { for (let i = 0; i < lines.length; i++) if (re.test(lines[i])) return i; return -1; };
  const after = i => { if (i < 0) return ''; for (let k = i + 1; k < Math.min(lines.length, i + 4); k++) { const v = lines[k].replace(/[^A-Za-z.' ]/g, ' ').replace(/\s{2,}/g, ' ').trim(); if (isNameLine(v)) return v; } return ''; };
  const inl = re => { const m = flat.match(re); return m ? m[1].replace(/[^A-Za-z.' ]/g, ' ').replace(/\s{2,}/g, ' ').trim() : ''; };
  if (r.kind === 'pan') {
    // new PAN: "Name" / "Father's Name" labels; old PAN: name line, father line, then DOB
    r.name = inl(/\bName\s*[:\-]?\s*([A-Z][A-Z .']{2,40})(?=\s+(?:Father|पिता|Date|\d))/) || after(idx(/^(?:नाम\s*\/\s*)?Name\b/i));
    r.father = inl(/Father'?s?\s*Name\s*[:\-]?\s*([A-Z][A-Z .']{2,40})(?=\s+(?:Date|जन्म|\d))/i) || after(idx(/Father/i));
    if (!r.name || !r.father) {
      const gi = idx(/INCOME\s*TAX|GOVT|GOVERNMENT/i);
      const cand = [];
      for (let i = Math.max(0, gi + 1); i < lines.length && cand.length < 3; i++) { const v = lines[i].replace(/[^A-Za-z.' ]/g, ' ').replace(/\s{2,}/g, ' ').trim(); if (/\d{2}[\/\-.]\d{2}[\/\-.]\d{4}/.test(lines[i])) break; if (isNameLine(v) && v === v.toUpperCase()) cand.push(v); }
      if (!r.name && cand[0]) r.name = cand[0];if (!r.father && cand[1] && cand[1] !== r.name) r.father = cand[1];
    }
  } else if (r.kind === 'aadhaar') {
    // front: name is the English line just above "DOB / Year of Birth"; S/O, D/O, W/O, C/O give the father / guardian
    const di = idx(/(DOB|D\.O\.B|Date of Birth|Year of Birth|YOB|जन्म)/i);
    for (let j = di - 1; j >= Math.max(0, di - 3); j--) { const v2 = lines[j].replace(/[^A-Za-z.' \u0900-\u097F]/g, ' ').replace(/\s{2,}/g, ' ').trim(); if (isNameLineAny(v2)) { r.name = v2; break; } }
    const so = flat.match(/\b(S\/O|D\/O|W\/O|C\/O|Son of|Daughter of|Wife of|Care of)\s*[:,]?\s*([A-Z][A-Za-z .']{2,40}?)(?=,|\s{2}|\s\d|$)/i); if (so) { r.father = so[2].trim(); r.relWord = so[1].toUpperCase(); }
    // back: the address, labelled or not (6.70)
    const ad = idAddress(lines, flat);
    if (ad) r.address = ad;
    // 6.70: no name above the DOB line - take the first name-like line near the top, in either script
    if (!r.name) {
      for (let j = 0; j < Math.min(lines.length, 10); j++) {
        const v3 = lines[j].replace(/[^A-Za-z.' \u0900-\u097F]/g, ' ').replace(/\s{2,}/g, ' ').trim();
        if (isNameLineAny(v3)) { r.name = v3; break; }
      }
    }
  }
  const stripLbl = v => { return String(v || '').replace(/\s+(date|of birth|birth|father'?s?|name|signature|dob|permanent|account|number|card|gender|male|female)\b.*$/i, '').trim(); };
  r.name = stripLbl(r.name);r.father = stripLbl(r.father);
  if (r.name) r.name = titleCase(r.name); else delete r.name;if (r.father) r.father = titleCase(r.father); else delete r.father;
  return r;
}
function maskAadhaar(a) { const d = String(a || '').replace(/\D/g, ''); return d.length === 12 ? `XXXX XXXX ${d.slice(-4)}` : a || ''; }
function fmtAadhaar(a) { const d = String(a || '').replace(/\D/g, ''); return d ? d.replace(/(\d{4})(?=\d)/g, '$1 ') : ''; }
// review sheet: every field editable, a tick per field to choose what goes into the profile
function openIdReview(pid, r, text, file, saveDoc, retry) {
  const langs = (typeof ocrLangsUsed === 'string' && ocrLangsUsed) || 'eng';
  const langWords = langs === 'eng+hin' ? 'English + Hindi' : 'English only';
  const hindiNote = langs === 'eng+hin' ? '' : ' Hindi data is still downloading, so a Devanagari line cannot be read yet; it will be next time.';
  const p = person(pid); if (!p) return;
  const f = p.profile || {};
  openSheet(`Check details · ${(r.kind === 'pan' ? 'PAN card' : (r.kind === 'aadhaar' ? 'Aadhaar card' : 'ID card'))}`, body => {
    let fields = [
      ['fullName', 'Name (as on card)', r.name || '', 'text'],
      ['fatherName', r.relWord && r.relWord !== 'S/O' && r.relWord !== 'D/O' ? `Guardian / spouse name (${r.relWord})` : 'Father’s name', r.father || '', 'text'],
      ['dob', 'Date of birth', r.dob || '', 'date'],
      ['gender', 'Gender', r.gender || '', 'select'],
      ['pan', 'PAN', r.pan || '', 'text'],
      ['aadhaar', 'Aadhaar number', r.aadhaar || '', 'aadhaar'],
      ['address', 'Address', r.address || '', 'textarea']
    ];
    if (p.entity === 'HUF') fields = fields.filter(x => { return x[0] !== 'dob' && x[0] !== 'gender' && x[0] !== 'aadhaar'; });
    // 6.70: the sheet says what the scan did. A scan that read nothing must never look like a scan that worked.
    const ocrLines = String(text || '').split(/\r?\n/).filter(l => { return l.trim(); }).length;
    const found = fields.filter(fd => { return !!fd[2]; }).length;
    let x = '';
    if (!found) {
      x += '<div class="card warn-t" role="alert"><b>The scanner could not read this card</b><div class="hint">It read ' + ocrLines + ' line' + (ocrLines === 1 ? '' : 's') + ' from the photo with ' + esc(langWords) + ' and found none of the fields. Nothing has been filled in and nothing has been saved. Try a sharper photo in good light with the card flat, or type the details below.' + esc(hindiNote) + '</div>' + (retry ? '<button type="button" class="btn sm mt" id="idRetry">Try another photo</button>' : '') + '</div>';
    } else {
      x += '<div class="card soft"><b>Read ' + ocrLines + ' line' + (ocrLines === 1 ? '' : 's') + ' with ' + esc(langWords) + ' · ' + found + ' of ' + fields.length + ' fields found</b><div class="hint">Check each one. Untick anything that is wrong; nothing is saved without your tick.' + (r.yob && !r.dob ? ' Year of birth read: ' + esc(r.yob) + ' - type the date.' : '') + esc(hindiNote) + '</div></div>';
    }
    x += '<div class="card soft hint">🔒 Read on this device only, nothing was uploaded. Check each field, correct anything the scanner misread, untick what should not be saved.</div>';
    fields.forEach(fd => {
      const k = fd[0];
      const v = fd[2];
      const had = f[k] ? String(f[k]) : '';
      const on = !!v;
      var input;
      if (fd[3] === 'select') input = `<select data-idf="${k}"><option value="">—</option>${['Male', 'Female', 'Transgender'].map(o => { return `<option${(v === o ? ' selected' : '')}>${o}</option>`; }).join('')}</select>`;
      else if (fd[3] === 'textarea') input = `<textarea class="short" data-idf="${k}">${esc(v)}</textarea>`;
      else if (fd[3] === 'aadhaar') input = `<div class="row gap"><input type="text" class="grow" data-idf="aadhaar" data-real="${esc(v)}" value="${esc(maskAadhaar(v))}" inputmode="numeric" autocomplete="off" readonly><button type="button" class="btn sm ghost" id="aadShow">👁 Show</button></div>`;
      else input = `<input type="${fd[3]}" data-idf="${k}" value="${esc(v)}"${(k === 'pan' ? ' autocapitalize="characters" maxlength="10"' : '')} autocomplete="off">`;
      x += `<div class="field id-f"><label><input type="checkbox" data-idon="${k}"${(on ? ' checked' : '')}> ${esc(fd[1])}${(had && v && had.replace(/\s/g, '') !== String(v).replace(/\s/g, '') ? ' <span class="badge warn">replaces saved</span>' : '')}${(!v ? ' <span class="muted small">not found, type it if you like</span>' : '')}</label>${input}</div>`;
    });
    x += `<details class="mt"><summary>Text read from the card</summary><div class="pre small">${esc(String(text || '').slice(0, 2500))}</div></details>`;
    x += '<div class="sticky-save row gap"><button class="btn ghost grow" id="idDocOnly">Only save the card</button><button class="btn grow" id="idSave">Save to profile</button></div>';
    body.innerHTML = x;
    const rt = $('#idRetry', body);
    if (rt && retry) rt.onclick = () => { closeTop(); setTimeout(retry, 220); };
    const ai = $('[data-idf="aadhaar"]', body);
    let shown = false;
    if (ai) {
      $('#aadShow', body).onclick = function () {
        shown = !shown;
        if (shown) { ai.readOnly = false; ai.value = fmtAadhaar(ai.getAttribute('data-real')); this.textContent = '🙈 Hide'; }
        else { ai.setAttribute('data-real', ai.value.replace(/\D/g, '')); ai.value = maskAadhaar(ai.getAttribute('data-real')); ai.readOnly = true; this.textContent = '👁 Show'; }
      };
      ai.addEventListener('input', () => { ai.setAttribute('data-real', ai.value.replace(/\D/g, '')); const cb = $('[data-idon="aadhaar"]', body); if (cb) cb.checked = true; });
    }
    $$('[data-idf]', body).forEach(i => { if (i !== ai) i.addEventListener('input', () => { const cb = $(`[data-idon="${i.getAttribute('data-idf')}"]`, body); if (cb) cb.checked = !!i.value.trim(); }); });
    $('#idDocOnly', body).onclick = () => { closeTop(); saveDoc().then(() => { toast('Card saved in Documents › ID proofs'); render(true); }); };
    $('#idSave', body).onclick = () => {
      const out = {};
      $$('[data-idon]', body).forEach(cb => {
        if (!cb.checked) return;
        const k = cb.getAttribute('data-idon');
        const i = $(`[data-idf="${k}"]`, body);
        if (!i) return;out[k] = k === 'aadhaar' ? String(i.getAttribute('data-real') || i.value).replace(/\D/g, '') : i.value.trim();
      });
      if (out.pan) { out.pan = out.pan.toUpperCase().replace(/\s/g, ''); if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(out.pan)) return toast('PAN looks wrong (format ABCDE1234F)'); }
      if (out.aadhaar !== undefined && out.aadhaar !== '') { if (out.aadhaar.length !== 12) return toast('Aadhaar must be 12 digits'); out.aadhaar = fmtAadhaar(out.aadhaar); }
      const keys = Object.keys(out).filter(k => { return out[k]; });
      if (!keys.length) return toast('Nothing ticked to save');
      p.profile = p.profile || {}; keys.forEach(k => { p.profile[k] = out[k]; });
      save(); closeTop();
      saveDoc().then(() => { toast(`Profile updated (${keys.length} field${(keys.length === 1 ? '' : 's')}) · card saved in Documents › ID proofs`); render(true); const tp = sheetStack[sheetStack.length - 1]; if (tp && tp.refresh) tp.refresh(); });
    };
  }, '', { size: 'form' });
}
