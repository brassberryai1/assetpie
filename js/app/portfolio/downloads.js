/* MarketPulse Pro · Downloads (PDF / ZIP / Excel) (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js).
 * Needs js/pdfdocs.js; jsPDF and SheetJS load when an export runs. */
'use strict';
function ensurePdfLib() {
  if (window.jspdf && window.jspdf.jsPDF && window.jspdf.jsPDF.API.autoTable && window.MARKETPULSE_PDF_FONTS) return Promise.resolve();
  if (!pdfLibP) pdfLibP = loadScript('lib/jspdf.umd.min.js').then(() => { return loadScript('lib/jspdf.plugin.autotable.min.js'); }).then(() => { return window.MARKETPULSE_PDF_FONTS ? null : loadScript('lib/pdf-fonts.js'); })
    .catch(e => { pdfLibP = null; throw e; });
  return pdfLibP;
}
function dlScopeVal() {
  if (!dlScope) dlScope = memberFilter ? { type: 'folder', id: memberFilter } : (personFilter ? { type: 'person', id: personFilter } : { type: 'family' });
  if (dlScope.type === 'person' && !person(dlScope.id)) dlScope = { type: 'family' };
  if (dlScope.type === 'folder' && !member(dlScope.id)) dlScope = { type: 'family' };
  return dlScope;
}
function pdfEnv(withDocs) {
  const dp = withDocs && window.Vault ? Vault.listDocs().then(l => { return l.map(d => { return { id: d.id, name: d.name, type: d.type, size: d.size, personId: d.personId, holdingId: d.holdingId, folder: d.folder, added: d.added, trashAt: d.trashAt }; }); }).catch(() => { return []; }) : Promise.resolve([]);
  return dp.then(docs => {
    return {
      S: S, quotes: CACHE.quotes, navs: CACHE.navs, stats: CACHE.stats || {}, vol3m: CACHE.vol3m || {}, avgVol: CACHE.avgVol || {}, refreshed: !!CACHE.lastRefresh,
      events: CACHE.events ? evList() : null, dividends: divIncome(), now: Date.now(), docs: docs,
      folderLabel: mid => { const m = member(mid); return m ? folderLabel(m) : 'No folder'; },
      sectorOf: (ys, sym) => { return sectorOf(ys, sym); },
      insights: ids => { return A.insights(S, ctxFull(), { memberIds: ids || undefined, events: evList(), dividends: divIncome() }); }
    };
  });
}
function pdfColors() { const cs = getComputedStyle(document.documentElement); return { accent: cs.getPropertyValue('--accent').trim(), accent2: cs.getPropertyValue('--accent2').trim() }; }
function canShareFiles() { try { return !!(navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.pdf', { type: 'application/pdf' })] })); } catch (e) { return false; } }
function shareOrSave(blob, name, mime, share) {
  if (share && canShareFiles()) {
    const f = new File([blob], name, { type: mime });
    return navigator.share({ files: [f], title: name }).catch(e => { if (e && e.name !== 'AbortError') { downloadBlob(blob, name); toast(`Saved ${name}`); } });
  }
  downloadBlob(blob, name); toast(`⬇ Saved ${name} (Downloads folder)`);
  return Promise.resolve();
}
// items: catalog entries; mode: 'one' | 'combined' | 'zip'
function makePdf(items, mode, share, includeCharts, exportOptions) {
  exportOptions = exportOptions || {};
  const customName = String(exportOptions.customName || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  const appVersion = String(exportOptions.appVersion || APP_VERSION).replace(/[^\w.\- ]/g, '').trim().slice(0, 20) || APP_VERSION;
  const exportName = (defaultName, ext) => {
    if (!customName) return defaultName;
    let safe = customName.replace(/\s+/g, '-');
    safe = safe.replace(/\.(pdf|zip|xlsx)$/i, '');
    return safe + (ext ? `.${ext}` : '');
  };
  const sens = items.some(i => { return i.sensitive; });
  const go = () => {
    toast(`Making PDF${(items.length > 1 ? `s (${items.length})` : '')}…`);
    ensurePdfLib().then(() => { return pdfEnv(items.some(i => { return i.id === 'docs'; })); }).then(env => {
      const sc = dlScopeVal();
      const fresh = PdfDocs.catalog(env, sc);
      const byId = {};
      fresh.forEach(f => { byId[f.id] = f; });
      const docs = items.map(i => { return (byId[i.id] || i).build(); }).filter(Boolean);
      const col = pdfColors();
      const o = { accent: col.accent, accent2: col.accent2, now: env.now, includeCharts: includeCharts !== false, appVersion: appVersion, appName: APP_NAME, appSub: APP_FAMILY };
      const who = PdfDocs.scopeName(env, sc).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const day = isoDay(new Date());
      if (mode === 'zip') {
        const files = docs.map((d, i) => { return { name: ('0' + (i + 1)).slice(-2) + '-' + d.file, data: PdfDocs.toBytes([d], o) }; });
        const zipDefault = `MarketPulse-Pro-${who}-${day}.zip`;
        return shareOrSave(new Blob([PdfDocs.zip(files)], { type: 'application/zip' }), exportName(zipDefault, 'zip'), 'application/zip', share);
      }
      var name = mode === 'combined' ? `MarketPulse-Pro-all-${who}-${day}.pdf` : (docs[0] ? docs[0].file : 'MarketPulse-Pro.pdf');
      name = exportName(name, 'pdf');
      return shareOrSave(PdfDocs.toBlob(docs, o), name, 'application/pdf', share);
    }).catch(e => { toast(`Could not make the PDF: ${e.message}`); });
  };
  if (sens) requirePin('Downloads include PAN, Aadhaar and bank details (masked).', go); else go();
}
function makeExcel(items, exportOptions) {
  exportOptions = exportOptions || {};
  const customName = String(exportOptions.customName || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  const sens = items.some(i => { return i.sensitive; });
  const go = () => {
    if (!window.XLSX) { need('xlsx').then(go, () => { toast('Excel export is unavailable: spreadsheet library did not load.'); }); return; } /* 3.13: SheetJS loads on first use */ if (!XLSX.utils || !XLSX.writeFile) { toast('Excel export is unavailable: spreadsheet library did not load.'); return; }
    toast('Building Excel workbook…');
    pdfEnv(items.some(i => { return i.id === 'docs'; })).then(env => {
      const sc = dlScopeVal();
      const fresh = PdfDocs.catalog(env, sc);
      const byId = {};
      fresh.forEach(f => { byId[f.id] = f; });
      const docs = items.map(i => { return (byId[i.id] || i).build(); }).filter(Boolean);
      const sheets = PdfDocs.excelSheets(docs);
      const wb = XLSX.utils.book_new();
      const names = {};
      sheets.forEach((sheet, i) => {
        const baseName = String(sheet.name || ('Export ' + (i + 1))).replace(/[\\/?*:[\]]/g, ' ').replace(/^'+|'+$/g, '').trim().slice(0, 31) || ('Export ' + (i + 1));
        let name = baseName;
        let suffix = 2;
        while (names[name]) { const tail = ` ${suffix++}`; name = baseName.slice(0, 31 - tail.length) + tail; }
        names[name] = true;
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sheet.rows), name);
      });
      const who = PdfDocs.scopeName(env, sc).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const day = isoDay(new Date());
      const defaultName = `MarketPulse-Pro-${who}-${day}.xlsx`;
      let name = customName ? customName.replace(/\s+/g, '-') : defaultName;
      if (!/\.xlsx$/i.test(name)) name += '.xlsx';
      XLSX.writeFile(wb, name);
      toast('Excel workbook saved');
    }).catch(e => { toast(`Could not make the Excel workbook: ${e.message}`); });
  };
  if (sens) requirePin('Portfolio export contains personal and financial data (IDs masked).', go); else go();
}
function renderDownloads(el) {
  const sc = dlScopeVal();
  const share = canShareFiles();
  const env0 = { S: S, quotes: CACHE.quotes, navs: CACHE.navs, stats: CACHE.stats || {}, now: Date.now(), folderLabel: mid => { const m = member(mid); return m ? folderLabel(m) : 'No folder'; } };
  const items = PdfDocs.catalog(env0, sc);
  const opts = `<option value="family">👪 Whole family</option>${(S.persons || []).map(p => {
  const fs = personFolders(p.id); if (!fs.length && !(p.profile && Object.keys(p.profile).length)) return '';
  return `<optgroup label="${esc(p.name)}"><option value="person:${esc(p.id)}"${(sc.type === 'person' && sc.id === p.id ? ' selected' : '')}>👤 ${esc(p.name)} (all sub-folders)</option>${fs.map(m => { return `<option value="folder:${esc(m.id)}"${(sc.type === 'folder' && sc.id === m.id ? ' selected' : '')}>📁 ${esc(folderLabel(m))}</option>`; }).join('')}</optgroup>`;
}).join('')}`;
  const savedDl = (S.settings && S.settings.downloads) || {};
  let x = `<div class="card hero dl-hero"><div class="lbl">Downloads · PDF and Excel, made on this phone</div><div class="big">${items.length} documents</div><div class="hint" style="color:rgba(255,255,255,.85)">Detailed profiles, statements (with folio numbers) and every report. Nothing is uploaded.</div><div class="field mt"><label style="color:#fff">For</label><select id="dl_scope">${opts}</select></div><label class="dl-chart-toggle"><input type="checkbox" id="dl_charts" checked><span>Include charts where available <small>(turn off for data-only PDFs)</small></span></label><details class="dl-advanced"><summary>Advanced download options</summary><div class="dl-advanced-grid"><div class="field"><label for="dl_name">Custom file name</label><input id="dl_name" type="text" maxlength="80" placeholder="marketpulse-pro" value="${esc(savedDl.customName || '')}"></div><div class="field"><label for="dl_version">Export version</label><input id="dl_version" type="text" maxlength="20" placeholder="${esc(APP_VERSION)}" value="${esc(savedDl.appVersion || APP_VERSION)}"></div><label class="dl-check"><input type="checkbox" id="dl_selectall"${(savedDl.selectAll !== false ? ' checked' : '')}><span>Select all documents</span></label></div></details><div class="row gap wrap mt"><button type="button" class="btn grow dl-all" id="dl_all">${bi('⬇ Download all · one PDF', '⬇ सब एक PDF में सहेजें')}</button><button type="button" class="btn ghost grow dl-zip" id="dl_zip">🗜 All as ZIP (separate PDFs)</button><button type="button" class="btn ghost grow" id="dl_excel">${bi('📊 Excel workbook', '📊 Excel फ़ाइल सहेजें')}</button>${(share ? '<button type="button" class="btn ghost grow dl-zip" id="dl_share">' + bi('📤 Share all', '📤 सब भेजें') + '</button>' : '')}</div></div>`;
  const groups = {};
  const order = [];
  items.forEach(it => { if (!groups[it.group]) { groups[it.group] = []; order.push(it.group); } groups[it.group].push(it); });
  const gi = { Profiles: '🪪', Statements: '📑', Reports: '📊', Documents: '📁' };
  order.forEach(g => {
    x += `<div class="section-title">${gi[g]} ${esc(g)}</div><div class="card dl-list">${groups[g].map(it => {
  return `<div class="dl-row"><label class="dl-select"><input type="checkbox" data-dl-select="${esc(it.id)}"${(savedDl.selectAll !== false ? ' checked' : '')} aria-label="Include ${esc(it.title)}"></label><span class="dl-ic">📄</span><span class="grow"><b>${esc(it.title)}${(it.sensitive ? ' <span class="badge">🔒 PIN</span>' : '')}</b><small>${esc(it.desc)}</small></span><span class="dl-btns"><button type="button" class="btn sm" data-dl="${esc(it.id)}" aria-label="${bi('Download', 'सहेजें')} ${esc(it.title)}">${bi('⬇ PDF', '⬇ PDF सहेजें')}</button>${(share ? `<button type="button" class="icon-btn sm" data-dls="${esc(it.id)}" aria-label="Share">📤</button>` : '')}</span></div>`;
}).join('')}</div>`;
  });
  x += '<p class="hint">Charts are available in the whole-family, all-holdings and net-worth PDFs; turn the option off for data-only PDFs. Excel creates a workbook with a separate sheet for each selected document or report. PAN, Aadhaar, bank account, client and DP numbers stay masked. Values use the prices and NAVs last loaded: tap ⟳ first for today\'s.</p>';
  el.innerHTML = x;
  const byId = {};items.forEach(it => { byId[it.id] = it; });
  $('#dl_scope', el).onchange = function () {
    const v = this.value;
    const i = v.indexOf(':');
    dlScope = i < 0 ? { type: 'family' } : { type: v.slice(0, i), id: v.slice(i + 1) };render(true);
  };
  const includeCharts = () => { return $('#dl_charts', el).checked; };
  const exportOptions = () => {
    const opts = { customName: $('#dl_name', el).value, appVersion: $('#dl_version', el).value };
    if (!S.settings) S.settings = {};
    S.settings.downloads = { customName: opts.customName, appVersion: opts.appVersion, selectAll: $('#dl_selectall', el).checked };
    save();
    return opts;
  };
  const selectedItems = () => { return $$('[data-dl-select]:checked', el).map(b => { return byId[b.getAttribute('data-dl-select')]; }).filter(Boolean); };
  const allSelect = $('#dl_selectall', el);
  if (allSelect) allSelect.onchange = () => { $$('[data-dl-select]', el).forEach(b => { b.checked = allSelect.checked; }); exportOptions(); };
  $$('[data-dl-select]', el).forEach(b => { b.onchange = () => { allSelect.checked = $$('[data-dl-select]:checked', el).length === items.length; exportOptions(); }; });
  $('#dl_name', el).onchange = exportOptions;
  $('#dl_version', el).onchange = exportOptions;
  const runSelected = (mode, share) => {
    const selected = selectedItems();
    if (!selected.length) { toast('Select at least one document'); return; }
    if (mode === 'excel') makeExcel(selected, exportOptions());
    else makePdf(selected, mode, !!share, includeCharts(), exportOptions());
  };
  $$('[data-dl]', el).forEach(b => { b.onclick = () => { makePdf([byId[b.getAttribute('data-dl')]], 'one', false, includeCharts(), exportOptions()); }; });
  $$('[data-dls]', el).forEach(b => { b.onclick = () => { makePdf([byId[b.getAttribute('data-dls')]], 'one', true, includeCharts(), exportOptions()); }; });
  $('#dl_all', el).onclick = () => { runSelected('combined', false); };
  $('#dl_zip', el).onclick = () => { runSelected('zip', false); };
  $('#dl_excel', el).onclick = () => { runSelected('excel', false); };
  const sh = $('#dl_share', el);if (sh) sh.onclick = () => { runSelected('combined', true); };
}
