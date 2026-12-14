/* MarketPulse Pro · Import statements: file reading, review, snapshot sync, account details from statements (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js).
 * lib/xlsx.full.min.js and lib/pdf.min.js load when a file is read. */
'use strict';
// ---------------- import ----------------
function renderImport(el) {
  let x = '<div class="card soft"><b>🔄 Statements sync, not duplicate</b><div class="hint">Import the latest holdings statement of one folder (e.g. Amit Sharma · Angel One). Holdings sold since the last import are removed, quantities and average prices are updated and new ones added, only for that broker / source. You see Added / Updated / Removed before anything changes.</div></div>';
  x += '<div class="card import-card"><div class="ic">📊</div><div class="grow"><b>Excel / CSV</b><div class="hint">Broker holdings export (Angel One, Zerodha, Groww, Upstox, ICICI Direct, HDFC Sec, Kotak…) or your own sheet.</div></div></div>';
  x += '<div class="card import-card"><div class="ic">📄</div><div class="grow"><b>PDF statement</b><div class="hint">Angel One / broker holding statements, CDSL / NSDL CAS, CAMS / KFintech. Password-protected PDFs supported.</div></div></div>';
  x += '<button class="btn block" id="pickFile">Choose file (Excel, CSV, PDF, photo, text)</button><input type="file" id="fileIn" accept=".xlsx,.xls,.xlsm,.ods,.csv,.pdf,.txt,.tsv,.htm,.html,.jpg,.jpeg,.png,.webp,image/*,text/*,application/pdf,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" style="display:none">';
  x += '<div class="section-title">Paste plain text</div><div class="card"><div class="field"><textarea id="pasteTxt" placeholder="One holding per line, e.g.&#10;RELIANCE 10 2450.50&#10;TCS qty 5 avg 3400&#10;INFY, 20 @ 1500&#10;Short TATAMOTORS 100 @ 950&#10;BSE 500325 15 2400"></textarea></div><button class="btn block ghost" id="parseTxt">Read holdings from text</button></div>';
  x += '<div class="section-title">Manual</div><button class="btn block ghost" data-act="add">+ Add investment manually</button>';
  el.innerHTML = x;
  bindCommon(el);
  $('#pickFile', el).onclick = () => { $('#fileIn', el).click(); };
  $('#fileIn', el).onchange = e => { const f = e.target.files[0]; if (f) importFile(f); e.target.value = ''; };
  $('#parseTxt', el).onclick = () => {
    const t = $('#pasteTxt', el).value;
    if (!t.trim()) return toast('Paste some text first');
    const d = C.parsePlainText(t);
    if (!d.length) return toast('Could not find holdings in that text');
    openPreview({ drafts: d, source: 'Pasted text', detected: C.detectSource('', t), pasted: true });
  };
}

// 2.14.8: ICICI Direct codes in a statement (ABGSHI, NIFTYAXIS…) become NSE symbols when an ICICI Breeze key's
// "Symbol map" (NSE symbol = ICICI code) lists them; unknown codes stay as they are and are still imported.
function breezeCodes(drafts) {
  const rev = {};
  try { liveKeys().forEach(k => { if (k.provider !== 'breeze' || !window.LiveData) return; const m = LiveData.codeMap(k); Object.keys(m).forEach(sym => { rev[m[sym]] = sym; }); }); } catch (e) { }
  (drafts || []).forEach(d => { const c = C.cleanSymbol(d.symbol || ''); if (d.type === 'stock' && c && rev[c] && rev[c] !== c) { d.symbol = rev[c]; d.iciciCode = c; } });
  return drafts || [];
}

function importFile(f) {
  const name = (f.name || '').toLowerCase();
  toast(`Reading ${(f.name || 'file')}…`);
  if (window.MFLIST) window.MFLIST.load().catch(() => { }); // 4.04: fund list ready for scheme codes at save
  // 2.14.8: the file's bytes decide how it is read (an "xls" that is really CSV, UTF-16 text, a renamed xlsx…)
  const p = readAsArrayBuffer(f).then(buf => { const fmt0 = C.sniffFormat(new Uint8Array(buf)); return (fmt0 === 'pdf' || fmt0 === 'image' ? Promise.resolve() : need('xlsx')).then(() => { return buf; }); }).then(buf => {
    const bytes = new Uint8Array(buf);
    const fmt = C.sniffFormat(bytes);
    const asPdf = fmt === 'pdf' || (fmt !== 'zip' && fmt !== 'xls' && (/\.pdf$/.test(name) || f.type === 'application/pdf'));
    // a PDF under another name / type is handed to the PDF reader as a PDF
    const pf = fmt === 'pdf' && !/\.pdf$/.test(name) && typeof File === 'function' ? new File([buf], (f.name || 'statement') + '.pdf', { type: 'application/pdf' }) : f;
    if (asPdf) return fileToText(pf, () => { }).then(txt => {
      return { drafts: C.parsePlainText(txt), source: f.name, rawText: txt, meta: C.textMeta(txt), format: 'PDF' };
    });
    if (fmt === 'image') return fileToText(f, m => { toast(m); }).then(txt => {
      return { drafts: C.parsePlainText(txt), source: f.name + ' · photo', rawText: txt, meta: C.textMeta(txt), format: 'Photo' };
    });
    const rd = C.readImportBytes(bytes, window.XLSX);
    if (rd.kind === 'sheet') {
      const best = C.bestSheet(rd.sheets);
      if (best && (best.drafts.length || rd.sheets.length > 1 || !rd.text)) {
        const multi = rd.sheets.length > 1 || /^Excel/.test(rd.format);
        return { drafts: breezeCodes(best.drafts), table: best.sheet.rows, headerIdx: best.headerIdx, mapping: best.mapping, source: f.name + (multi ? ` · ${best.sheet.name}` : ''), sheets: multi ? rd.sheets : null, meta: C.sheetMeta(best.sheet.rows, best.headerIdx), format: rd.format };
      }
    }
    const text = rd.text || '';
    return { drafts: breezeCodes(C.parsePlainText(text)), source: f.name, rawText: text, meta: C.textMeta(text), format: rd.format };
  });
  p.then(res => {
    const sample = res.rawText || (res.table || []).slice(0, 25).map(r => { return (r || []).join(' '); }).join('\n');
    res.detected = C.detectSource(f.name, sample);
    res.fileName = f.name;
    if (!res.drafts.length && !res.table && !res.rawText) return toast('No holdings found in this file');
    if (res.drafts.some(d => { return d.memberName; })) return openPreview(res);
    // 2.14.2: a re-upload of the same demat account (BO ID / demat no., or trading code at that broker) goes straight to its sub-folder
    const mt = C.matchAccount(S, res.meta || {}, res.detected);
    if (mt.folder && (mt.folderBy === 'boid' || mt.folderBy === 'ucc')) {
      res.memberId = mt.folder.id; res.detected = mt.folder.broker || res.detected; res.chosen = true;
      res.acct = { pid: mt.person.id, mid: mt.folder.id, newPid: mt.person.id, why: mt.folderBy === 'boid' ? 'BO ID matches this sub-folder' : 'trading code matches this sub-folder' };
      return openPreview(res);
    }
    whoWhereStep(res, sel => { res.acct = sel; res.memberId = sel.mid === '__new' ? '' : sel.mid; res.detected = sel.src; res.chosen = true; openPreview(res); });
  }).catch(e => { toast(`Could not read file: ${e.message}`); });
}

function openPreview(res) {
  let drafts = res.drafts.map(d => { d.include = true; return d; });
  let defaultMember = res.memberId || defaultFolderId();
  // 2.16.1: a file with a holder-name (member) column goes to each holder's own folder by default
  let fileSel = res.drafts.some(d => { return d.memberName; });
  let srcLabel0 = res.detected || '';
  let mode = res.pasted ? 'add' : 'sync';
  // 2.14.2: account details read from the statement (holder, BO ID, DP, address, phone…): Create / Fill ticks at the top
  const acct = openAcct(res);
  if (acct && acct.mid === '__new') defaultMember = '__stmt';
  const FIELDS = [['', '— ignore —'], ['symbol', 'Symbol'], ['name', 'Name'], ['isin', 'ISIN'], ['bseCode', 'BSE code'], ['folio', 'Folio no.'], ['schemeCode', 'AMFI scheme code'], ['qty', 'Quantity / units'], ['avg', 'Avg price'], ['invested', 'Invested amount'], ['ltp', 'Current price'], ['value', 'Current value'], ['date', 'Purchase date'], ['statementUnrealisedPnl', 'Unrealised P&L (statement)'], ['realizedPnl', 'Realised P&L'], ['exchange', 'Exchange'], ['member', 'Member'], ['position', 'Long/short']];
  openSheet(`Review import${(res.fileName ? ` · ${res.fileName}` : '')}`, (body, entry) => {
    function draw() {
      let x = `<div class="hint" style="margin-bottom:10px">Source: ${esc(res.source)}${(res.format ? ` · read as ${esc(res.format)}` : '')} · ${drafts.length} rows found. Check every row before saving: fix symbols, quantities and prices, untick rows to skip.</div>`;
      if (acct) { acctRows(acct, srcLabel0); x += acctCardHtml(acct, srcLabel0); }
      if (res.sheets && res.sheets.length > 1) {
        x += fld('Sheet', `<select id="p_sheet">${res.sheets.map((s, i) => { return `<option value="${i}"${(res.source.indexOf(` · ${s.name}`) > 0 ? ' selected' : '')}>${esc(s.name)}</option>`; }).join('')}</select>`);
      }
      if (res.table && res.headerIdx >= 0) {
        x += '<div class="card"><h3>Column mapping</h3><div class="hint" style="margin-bottom:8px">Detected header row ' + (res.headerIdx + 1) + '. Change any mapping if it looks wrong.</div>';
        x += `<div class="grid2">${res.table[res.headerIdx].map((hd, i) => {
  if (String(hd).trim() === '') return '';
  return fld(esc(String(hd).slice(0, 30)), `<select data-col="${i}">${FIELDS.map(f => { return `<option value="${f[0]}"${((res.mapping[i] || '') === f[0] ? ' selected' : '')}>${f[1]}</option>`; }).join('')}</select>`);
}).join('')}</div>`;
        x += '<div class="field"><label>Header row number</label><input id="p_hrow" type="number" value="' + (res.headerIdx + 1) + '"></div></div>';
      } else if (res.table) {
        x += '<div class="card hint">No header row detected. <button class="btn sm ghost" id="p_sethdr">Use row 1 as header</button></div>';
      }
      const anyMemberCol = drafts.some(d => { return d.memberName; });
      const known = C.brokerLabels().concat(S.holdings.map(h => { return h.source; })).filter((v, i, a) => { return v && a.indexOf(v) === i; });
      x += `<div class="card soft import-target"><div class="grid2">${fld('Main name › sub-folder', `<select id="p_member">${(acct && acct.mid === '__new' ? `<option value="__stmt"${(defaultMember === '__stmt' ? ' selected' : '')}>＋ New: ${esc(acctNewLabel(acct, srcLabel0))} (from statement)</option>` : '')}${memberOptions(defaultMember)}${(anyMemberCol ? `<option value="__file"${(fileSel ? ' selected' : '')}>Use "member" column from file (exact holder names; old names find their sub-folder)</option>` : '')}<option value="__new">+ New sub-folder / main name…</option></select>`)}`;
      x += fld(`Source (broker / account)${(res.detected ? ' <span class="badge pos">detected</span>' : '')}`, inp('p_source', srcLabel0, 'text', 'list="srcList" placeholder="e.g. Angel One, Zerodha, CAMS"') + '<datalist id="srcList">' + known.map(k => { return `<option value="${esc(k)}">`; }).join('') + '</datalist>') + '</div>';
      x += fld('How to import', `<div class="seg" id="p_mode"><button type="button" data-v="sync" class="${(mode === 'sync' ? 'on' : '')}">Sync (replace this source)</button><button type="button" data-v="add" class="${(mode === 'add' ? 'on' : '')}">Add only</button></div>`);
      x += `<p class="hint" style="margin:0">${(mode === 'sync' ? 'Sync makes this folder match the file for this source: sold holdings are removed, quantities / avg prices updated, new ones added. Holdings from other brokers are not touched. You will see a preview first.' : 'Add only: rows are added; nothing is removed or updated.')}</p></div>`;
      x += '<div class="row" style="gap:8px;margin-bottom:10px;flex-wrap:wrap"><button class="btn sm ghost" id="p_resolve">🔎 Find symbols / scheme codes online</button><button class="btn sm ghost" id="p_addrow">+ Row</button><button class="btn sm ghost" id="p_all">Toggle all</button></div>';
      x += '<div class="tbl-wrap cardwrap"><table class="tbl cardify edit"><thead><tr><th>✓</th><th>Type</th><th>Symbol / code</th><th>ISIN</th><th>BSE code</th><th>Name</th><th>Qty / units</th><th>Avg price</th><th>Exch</th><th>Side</th><th>Folio</th><th>Purchase date</th><th>Statement unrealised</th><th>Realised P&amp;L</th></tr></thead><tbody>';
      drafts.forEach((d, i) => {
        x += `<tr class="${(d.include ? '' : 'off')}" data-r="${i}"><td class="ck" data-label="Include"><input type="checkbox" data-k="include"${(d.include ? ' checked' : '')}></td>`;
        x += `<td data-label="Type"><select data-k="type"><option value="stock"${(d.type === 'stock' ? ' selected' : '')}>Stock</option><option value="mf"${(d.type === 'mf' ? ' selected' : '')}>MF</option><option value="fd"${(d.type === 'fd' ? ' selected' : '')}>FD</option></select></td>`;
        x += `<td data-label="Symbol / code"><input data-k="${(d.type === 'mf' ? 'schemeCode' : 'symbol')}" value="${esc(d.type === 'mf' ? (d.schemeCode || '') : d.symbol)}" placeholder="${esc(d.msId || d.isin || '')}" style="min-width:100px">${(d.msId ? `<small class="muted">fund code ${esc(d.msId)}${(d.schemeCode ? '' : ' · scheme looked up')}</small>` : '')}${onlineBadge(d)}</td>`;
        x += `<td data-label="ISIN"><input data-k="isin" value="${esc(d.isin || '')}" style="min-width:120px"></td>`;
        x += `<td data-label="BSE code"><input data-k="bseCode" value="${esc(d.bseCode || '')}" style="min-width:80px"></td>`;
        x += `<td data-label="Name" class="wide-cell"><input data-k="name" value="${esc(d.name)}" style="min-width:150px"></td>`;
        x += `<td data-label="Qty / units"><input data-k="qty" type="number" step="any" value="${esc(d.qty)}"></td>`;
        x += `<td data-label="Avg price"><input data-k="avgPrice" type="number" step="any" value="${esc(d.avgPrice || '')}" placeholder="${(d.ltp ? `LTP ${d.ltp}` : '')}"></td>`;
        x += `<td data-label="Exch"><select data-k="exchange"><option${(d.exchange !== 'BSE' ? ' selected' : '')}>NSE</option><option${(d.exchange === 'BSE' ? ' selected' : '')}>BSE</option></select></td>`;
        x += `<td data-label="Side"><select data-k="position"><option value="long"${(d.position !== 'short' ? ' selected' : '')}>Long</option><option value="short"${(d.position === 'short' ? ' selected' : '')}>Short</option></select></td>`;
        x += `<td data-label="Folio">${(d.type === 'mf' ? `<input data-k="folio" value="${esc(d.folio || '')}" placeholder="folio no." style="min-width:90px">` : '<span class="muted">—</span>')}</td>`;
        x += `<td data-label="Purchase date"><input data-k="date" type="date" value="${esc(d.date)}"></td>`;
        x += `<td data-label="Statement unrealised P&amp;L"><input data-k="statementUnrealisedPnl" type="number" step="any" value="${esc(d.statementUnrealisedPnl !== null && d.statementUnrealisedPnl !== undefined && isFinite(+d.statementUnrealisedPnl) ? d.statementUnrealisedPnl : '')}"></td>`;
        x += `<td data-label="Realised P&amp;L"><input data-k="realizedPnl" type="number" step="any" value="${esc(d.realizedPnl !== null && d.realizedPnl !== undefined && isFinite(+d.realizedPnl) ? d.realizedPnl : '')}"></td></tr>`;
      });
      x += '</tbody></table></div>';
      if (!drafts.length) x += `<div class="card hint">No holding rows recognised automatically.${(res.rawText ? ' Text extracted from the file is shown below; you can copy lines into the Paste box, or map columns above.' : '')}</div>`;
      if (res.rawText) x += `<details class="card"><summary>Show extracted text</summary><pre style="white-space:pre-wrap;font-size:11px;max-height:300px;overflow:auto">${esc(res.rawText.slice(0, 20000))}</pre></details>`;
      const missingAvg = drafts.filter(d => { return d.include && !d.avgPrice; }).length;
      if (missingAvg) x += `<p class="hint">${missingAvg} row(s) have no average price (common in CAS statements). Enter your buy price for accurate P&amp;L; otherwise they are saved with avg price 0 and the whole value shows as gain.</p>`;
      x += `<div class="sticky-save"><button class="btn block" id="p_save">Review changes (${drafts.filter(d => { return d.include; }).length} rows) ›</button></div>`;
      body.innerHTML = x;
      bind();
    }
    function bind() {
      $$('tr[data-r]', body).forEach(tr => {
        const d = drafts[+tr.getAttribute('data-r')];
        $$('[data-k]', tr).forEach(inpEl => {
          inpEl.onchange = () => {
            const k = inpEl.getAttribute('data-k');
            if (k === 'include') { d.include = inpEl.checked; tr.classList.toggle('off', !d.include); updateCount(); return; }
            d[k] = (k === 'qty' || k === 'avgPrice') ? +inpEl.value : ((k === 'realizedPnl' || k === 'statementUnrealisedPnl') ? (inpEl.value === '' ? null : +inpEl.value) : inpEl.value);
            if (k === 'type') draw();
          };
        });
      });
      $$('[data-col]', body).forEach(s => { s.onchange = () => { res.mapping[s.getAttribute('data-col')] = s.value; remap(); }; });
      if ($('#p_hrow', body)) $('#p_hrow', body).onchange = () => { const v = Math.max(1, +$('#p_hrow', body).value) - 1; res.headerIdx = v; res.mapping = C.autoMapping(res.table[v] || []); remap(); };
      if ($('#p_sethdr', body)) $('#p_sethdr', body).onclick = () => { res.headerIdx = 0; res.mapping = C.autoMapping(res.table[0] || []); remap(); };
      if ($('#p_sheet', body)) $('#p_sheet', body).onchange = () => {
        const s = res.sheets[+$('#p_sheet', body).value];
        const t = C.tableAuto(s.rows);
        res.table = s.rows;res.headerIdx = t.headerIdx;res.mapping = t.mapping;res.source = res.source.split(' · ')[0] + ' · ' + s.name;
        drafts = breezeCodes(t.drafts).map(d => { d.include = true; return d; });draw();
      };
      $('#p_addrow', body).onclick = () => { drafts.push({ include: true, type: 'stock', symbol: '', name: '', isin: '', bseCode: '', qty: 0, avgPrice: 0, exchange: 'NSE', position: 'long', date: '', statementUnrealisedPnl: null, realizedPnl: null }); draw(); };
      $('#p_all', body).onclick = () => { const on = !drafts.every(d => { return d.include; }); drafts.forEach(d => { d.include = on; }); draw(); };
      $('#p_resolve', body).onclick = resolveAll;
      $('#p_save', body).onclick = saveAll;
      $$('#p_mode button', body).forEach(b => { b.onclick = () => { keepTop(); mode = b.getAttribute('data-v'); draw(); }; });
      $('#p_source', body).oninput = function () { srcLabel0 = this.value; };
      $('#p_source', body).onchange = function () { srcLabel0 = this.value.trim(); if (acct) { acctRead(acct, body); draw(); } };
      $('#p_member', body).onchange = function () {
        fileSel = this.value === '__file';
        if (this.value === '__new') { fileSel = false; this.value = defaultMember; memberForm(null, m => { defaultMember = m.id; if (acct) { acctRead(acct, body); acct.mid = m.id; acct.pid = m.personId; } draw(); }); }
        else if (this.value !== '__file') {
          defaultMember = this.value;
          if (acct) { acctRead(acct, body); if (this.value === '__stmt') { acct.mid = '__new'; acct.pid = acct.newPid; } else { acct.mid = this.value; acct.pid = (member(this.value) || {}).personId; } draw(); }
        }
      };
      if (acct) acctBind(acct, body);
    }
    function searchMore(d) {
      if (d._k >= d._qs.length) return Promise.resolve();
      const q = d._qs[d._k++];
      return yahoo(`/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=6&newsCount=0`).then(t => {
        C.parseYahooSearch(t).filter(x => { return /\.(NS|BO)$/.test(x.yahoo); }).forEach(x => { if (!d._cands.some(c => { return c.yahoo === x.yahoo; })) d._cands.push(x); });
      }).catch(() => { }).then(() => { return d._cands.length ? null : searchMore(d); });
    }
    function checkPrices(rows) {
      rows = rows.filter(d => { return d.type === 'stock' && d._cands && !C.debtKind(d); });
      const syms = {};rows.forEach(d => { if (d.ltp > 0) d._cands.slice(0, 6).forEach(c => { syms[c.yahoo] = 1; }); });
      const list = Object.keys(syms);
      const batches = [];
      const prices = {};
      for (let b = 0; b < list.length; b += 20) batches.push(list.slice(b, b + 20));
      return pool(batches, 2, bt => { return sparkBatch(bt).then(m => { Object.keys(m || {}).forEach(k => { if (m[k] && m[k].price > 0) prices[k] = m[k].price; }); }).catch(() => { }); }).then(() => {
        rows.forEach(d => {
          const r = C.pickByPrice(d._cands, prices, d.ltp);
          const pick = r.pick;
          d.online = r.status;d.onlinePrice = pick ? prices[pick.yahoo] : null;
          // 7.65: an online search may only WRITE a symbol when the identity is certain - the candidate's name is exactly the
          // statement's name, or the ISIN is already known and the candidate carries the same one. A near name (Sanco vs Sancode)
          // is shown as a suggestion and never written: that is how a different company got attached to a row.
          const pn = pick ? (C.normKey ? C.normKey(pick.name || '') : String(pick.name || '').toLowerCase()) : '';
          const dn = d.name ? (C.normKey ? C.normKey(d.name) : String(d.name).toLowerCase()) : '';
          const isinSame = !!(pick && d.isin && pick.isin && String(pick.isin).toUpperCase() === String(d.isin).toUpperCase());
          const identityCertain = !!(pick && ((pn && dn && pn === dn) || isinSame));
          if (pick && identityCertain) { d.symbol = pick.symbol; d.exchange = /\.BO$/.test(pick.yahoo) ? 'BSE' : 'NSE'; d.onlineName = pick.name; if (!d.name) d.name = pick.name; }
          else if (pick) { d.online = 'near'; d.onlineName = pick.name; d.suggestSymbol = pick.symbol; }
          else if (d.symbol && !C.isIsin(d.symbol) && r.status !== 'name') d.symbol = '';
          // a row the statement's own numbers did not confirm, and that is not a listed share, is not imported by default
          if ((r.status === 'none' || r.status === 'price') && !d.verified) d.include = false;
        });
      });
    }
    function onlineBadge(d) {
      const dk = d.type === 'stock' ? C.debtKind(d) : '';
      if (dk) return `<small class="badge pos" title="Saved under ${(dk === 'sgb' ? 'SGBs' : 'Bonds')}">${(dk === 'sgb' ? '🪙 SGB' : '📜 Bond')}</small>`;
      if (d.type !== 'stock' || !d.online) return '';
      if (d.online === 'ok') return `<small class="badge pos" title="${esc(d.onlineName || '')}">✓ listed share${(d.onlinePrice ? ` · live ₹${esc(C.fmtNum(d.onlinePrice, 2))}` : '')}</small>`;
      if (d.online === 'name') return `<small class="badge" title="${esc(d.onlineName || '')}">found online</small>`;
      if (d.online === 'price') return '<small class="badge neg">⚠ price does not match any listed share</small>';
      if (d.online === 'near') return `<small class="badge neg" title="${esc(d.onlineName || '')}">⚠ near name match${(d.suggestSymbol ? ': ' + esc(d.suggestSymbol) : '')} - not applied</small>`;
      return `<small class="badge neg">⚠ not found online${(d.verified ? ' (maybe delisted / suspended)' : ' — not a share?')}</small>`;
    }
    function needsLookup(d) { return d.include && ((d.type === 'stock' && !C.debtKind(d) && (!d.symbol || /\s/.test(d.symbol))) || (d.type === 'mf' && !d.schemeCode)); }
    function updateCount() { const b = $('#p_save', body); if (b) b.textContent = `Review changes (${drafts.filter(d => { return d.include; }).length} rows) ›`; }
    function remap() { drafts = breezeCodes(C.tableToDrafts(res.table, res.headerIdx, res.mapping)).map(d => { d.include = true; return d; }); draw(); }
    // MF name -> scheme code: same plan (Direct / Regular) and option (Growth / IDCW) as the name says
    function mfNameResolve(d) {
      const q = (d.name || '').replace(/\(.*?\)/g, ' ').replace(/[-–]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 6).join(' ');
      return mfSearchText(q).then(t => {
        const r = JSON.parse(t);
        const direct = /direct/i.test(d.name);
        const growth = !/idcw|dividend|\bdiv\b/i.test(d.name);
        const pick = r.filter(x => { return (/direct/i.test(x.schemeName) === direct) && (/growth/i.test(x.schemeName) === growth); })[0] || r[0];
        if (pick) { d.schemeCode = String(pick.schemeCode); d.name = pick.schemeName; }
      });
    }
    function resolveAll() {
      const btn = $('#p_resolve', body); btn.disabled = true; btn.textContent = 'Searching…';
      const todo = drafts.filter(d => { return d.include && ((d.type === 'stock' && !C.debtKind(d) && (!d.symbol || /\s/.test(d.symbol) || C.isIsin(d.symbol))) || (d.type === 'mf' && !d.schemeCode)); });
      todo.sort((a, b) => { return (b.type === 'mf') - (a.type === 'mf'); }); // 4.03: funds first (local list, instant)
      pool(todo, 3, d => {
        if (d.type === 'mf' && d.msId && !d.schemeCode) {
          const hit = MFC.lookup(d.msId, mfMap());
          if (hit) { d.schemeCode = hit.code; if (!d.name || d.name.length < 6) d.name = hit.name; return Promise.resolve(); }
          const nmP = d.name && d.name.length > 6 ? Promise.resolve(d.name) : yahoo(`/v1/finance/search?q=${encodeURIComponent(d.msId)}&quotesCount=3&newsCount=0`).then(t => { const qq = (JSON.parse(t).quotes || [])[0]; return qq ? (qq.longname || qq.shortname || '') : ''; });
          return nmP.then(nm => {
            if (!nm) return;
            if (!d.name) d.name = MFC.expandName(nm);
            return mfSearchText(MFC.searchQuery(nm)).then(t => { const pk = MFC.pickScheme(JSON.parse(t), nm); if (pk && pk.sure) { d.schemeCode = pk.schemeCode; d.name = pk.schemeName; rememberMfCode(d.msId, pk.schemeCode, pk.schemeName, 'auto'); } });
          }).catch(() => { });
        }
        if (d.type === 'mf' && d.isin && window.MFLIST) {
          const dIsin = d;
          return window.MFLIST.load().then(() => { const hi = window.MFLIST.byIsin(dIsin.isin); if (hi) { dIsin.schemeCode = String(hi.schemeCode); dIsin.name = hi.schemeName; return; } return mfNameResolve(dIsin); }, () => { return mfNameResolve(dIsin); });
        }
        if (d.type === 'mf') return mfNameResolve(d);
        const nm0 = String(d.name || '').replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
        const qs = [];
        if (d.isin) qs.push(d.isin);
        if (nm0) { qs.push(nm0); const w = nm0.split(' '); if (w.length > 3) qs.push(w.slice(0, 3).join(' ')); if (w.length > 2) qs.push(w.slice(0, 2).join(' ')); }
        // a name with '&' (LARSEN & TOUBR) is also searched without it, in case a relay splits the query at '&'
        if (/&/.test(nm0)) qs.splice(d.isin ? 2 : 1, 0, nm0.replace(/\s*&\s*/g, ' '));
        if (!qs.length && d.symbol) qs.push(d.symbol);
        d._qs = qs;d._k = 0;d._cands = [];
        return searchMore(d);
      }).then(() => { return checkPrices(todo); }).then(() => {
        // step 3: rows whose price matched nothing get one more search with the shorter names, then a second price check
        const again = todo.filter(d => { return d.type === 'stock' && (d.online === 'price' || d.online === 'none') && d._k < (d._qs || []).length; });
        if (!again.length) return;
        return pool(again, 3, searchMore).then(() => { return checkPrices(again); });
      }).then(() => {
      
        const miss = todo.filter(d => { return d.type === 'mf' ? !d.schemeCode && !d.msId : (!d.symbol || C.isIsin(d.symbol)); }).length;
        const bad = todo.filter(d => { return d.type === 'stock' && (d.online === 'none' || d.online === 'price'); }).length;
        toast(miss ? (todo.length - miss) + ' found, ' + miss + ' need manual entry' + (bad ? ` (${bad} not found online, check)` : '') : 'All symbols found and checked online');
        draw();
      });
    }
    function keepTop() { const sel = $('#p_member', body); if (sel && sel.value !== '__new') defaultMember = sel.value === '__file' ? defaultMember : sel.value; const so = $('#p_source', body); if (so) srcLabel0 = so.value.trim(); }
    function saveAll() {
      // 4.03: funds without a scheme code get it from the saved AMFI list right away (the online stock search can still be running)
      if (window.MFLIST && window.MfCodes) drafts.forEach(d => { if (d.include && d.type === 'mf' && !d.schemeCode && d.name) { const pk = MfCodes.pickScheme(MFLIST.searchNow(MfCodes.searchQuery(d.name)), d.name); if (pk) { d.schemeCode = String(pk.schemeCode); d.name = pk.schemeName; } } });
      let sel = $('#p_member', body).value;
      const source = $('#p_source', body).value.trim().replace(/\s+/g, ' ');
      if (!source) return toast('Enter the source (broker / account) of this statement');
      if (sel === '__new') return toast('Choose a folder');
      if (acct && sel !== '__file') {
        acctRead(acct, body);
        const made = acctCommit(acct, sel, source);
        if (made.error) return toast(made.error);
        sel = made.mid; defaultMember = sel;
        if (made.created || made.filled) { save(); draw(); toast(made.note); }
      }
      const groups = {};
      const order = [];
      // rows whose symbol could not be found: keep them under a name-based code, valued at the statement price
      drafts.forEach(d => {
        if (d.include && d.type === 'stock' && !C.cleanSymbol(d.symbol || '') && (d.name || d.isin)) {
          d.symbol = d.isin || String(d.name).toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 20);
          d.symGuess = 1;
          const base = d.symbol;
          let k = 2;
          while (drafts.some(o => { return o !== d && o.include && o.symGuess && o.symbol === d.symbol && o.ltp !== d.ltp; })) d.symbol = base.slice(0, 18) + '-' + (k++);
        }
      });
      drafts.forEach(d => {
        if (!d.include || !(+d.qty > 0)) return;
        let memberId = sel;
        if (sel === '__file') {
          // exact holder-name match only ("Amit Sharma HUF" never goes to "Amit Sharma")
          const pk = C.personKey(d.memberName);
          let pp = (S.persons || []).filter(p => { return pk && C.personKey(p.name) === pk; })[0];
          // 2.7: an old name that was organised into a sub-folder still finds that sub-folder
          const viaFolder = !pp && pk && S.members.filter(m => { return m.fromName && C.personKey(m.fromName) === pk && C.sameSource(m.broker, source); })[0] || (!pp && pk && S.members.filter(m => { return m.fromName && C.personKey(m.fromName) === pk; })[0]);
          if (viaFolder && person(viaFolder.personId)) { memberId = viaFolder.id; if (!groups[memberId]) { groups[memberId] = { memberId: memberId, drafts: [] }; order.push(memberId); } groups[memberId].drafts.push(d); return; }
          if (!pp && pk) pp = (S.persons || []).filter(p => { return (p.aliases || []).some(a => { return C.personKey(a) === pk; }); })[0];
          if (!pp && d.memberName) { pp = { id: `p_${C.uid()}`, name: d.memberName.trim(), entity: C.entityGuess(d.memberName), relation: '', color: Charts.PALETTE[S.persons.length % Charts.PALETTE.length], profile: {} }; S.persons.push(pp); }
          let mm = pp && S.members.filter(m => { return m.personId === pp.id && C.sameSource(m.broker, source); })[0];
          if (!mm && pp) { mm = { id: C.uid(), name: pp.name + ' · ' + source, relation: pp.relation || '', color: Charts.PALETTE[S.members.length % Charts.PALETTE.length], personId: pp.id, kind: C.folderKindGuess(source), broker: source }; S.members.push(mm); delete pp.suggested; }
          memberId = mm ? mm.id : defaultMember;
        }
        if (!groups[memberId]) { groups[memberId] = { memberId: memberId, drafts: [] }; order.push(memberId); }
        groups[memberId].drafts.push(d);
      });
      if (!order.length) return toast('No rows selected');
      const m0 = member(order[0]);if (m0 && !m0.broker && order.length === 1 && m0.kind !== 'other') { m0.broker = source; }
      openSyncPreview(order.map(k => { return groups[k]; }), source, mode, () => { setTab('holdings'); refreshAll(); if (typeof fillIsinsFlow === 'function') setTimeout(() => { fillIsinsFlow({ report: true }); }, 600); });   // 6.77: ISINs are part of importing, not a chore after it
    }
    draw();
    if (drafts.some(needsLookup)) setTimeout(resolveAll, 60);
  });
}

// ---------------- import: snapshot sync ----------------
function draftValid(d) {
  if (!(+d.qty > 0)) return false;
  if (d.type === 'mf') return !!(d.schemeCode || d.msId);
  if (d.type === 'fd') return +d.avgPrice > 0 && !!d.name; // 4.02: FD row of a holdings summary
  const sym = C.cleanSymbol(d.symbol);
  if (C.debtKind(d)) return (!!sym && !/\s/.test(sym)) || !!d.isin || !!d.name; // SGB / bond: no NSE symbol needed
  return !!sym && !/\s/.test(sym);
}
function draftToHolding(d, memberId, source) {
  const qty = +d.qty;
  if (d.type === 'mf') {
    const mh = { id: C.uid(), type: 'mf', memberId: memberId, schemeCode: d.schemeCode ? String(d.schemeCode) : '', name: d.name, isin: d.isin || '', units: qty, invested: +d.invested || (d.avgPrice ? d.avgPrice * qty : 0), buyDate: d.date || '', source: source };
    if (d.realizedPnl !== null && d.realizedPnl !== undefined && isFinite(+d.realizedPnl)) mh.realizedPnl = +d.realizedPnl;
    if (d.statementUnrealisedPnl !== null && d.statementUnrealisedPnl !== undefined && isFinite(+d.statementUnrealisedPnl)) mh.statementUnrealisedPnl = +d.statementUnrealisedPnl;
    if (d.folio) mh.folio = String(d.folio).replace(/\s+/g, '');
    if (d.msId) mh.msId = d.msId;
    const lnav = +d.ltp || (d.value && qty ? +d.value / qty : 0); if (lnav > 0) mh.lastNav = lnav;
    return mh;
  }
  if (d.type === 'fd') {
    const st = C.parseDate(d.date);
    const md = C.parseDate(d.maturityDate);
    const fh = { id: C.uid(), type: 'fd', memberId: memberId, source: source, bank: d.name, bankShort: '', principal: +d.avgPrice * (qty || 1), rate: +d.rate || 0, startDate: d.date || '', tenureMonths: 0, tenureDays: st && md && md > st ? Math.round((md - st) / 86400000) : 0, compounding: 'quarterly', remind: true };
    if (+d.value > fh.principal) fh.maturityAmount = +d.value;
    return fh;
  }
  const sym = C.cleanSymbol(d.symbol);
  const sh = { id: C.uid(), type: 'stock', memberId: memberId, symbol: sym, exchange: d.exchange || 'NSE', name: d.name || sym, isin: d.isin || '', qty: qty, avgPrice: +d.avgPrice || 0, buyDate: d.date || '', position: d.position === 'short' ? 'short' : 'long', source: source, lastPrice: +d.ltp || (d.value && qty ? +d.value / qty : 0) || 0, pledged: +d.pledged || 0 };
  if (d.bseCode) sh.bseCode = C.cleanSymbol(d.bseCode);
  if (d.realizedPnl !== null && d.realizedPnl !== undefined && isFinite(+d.realizedPnl)) sh.realizedPnl = +d.realizedPnl;
  if (d.statementUnrealisedPnl !== null && d.statementUnrealisedPnl !== undefined && isFinite(+d.statementUnrealisedPnl)) sh.statementUnrealisedPnl = +d.statementUnrealisedPnl;
  if (d.notes) sh.notes = String(d.notes);
  // 2.14.6: a demat SGB / bond row is saved under SGBs / Bonds (same fields; "Keep as stocks" moves it back)
  const dk = C.debtKind(sh); if (dk && C.toDebt(sh, dk)) importDebtIds.push(sh.id);
  return sh;
}
function applyImportMetadata(h, d) {
  if (!h.isin && d.isin) h.isin = d.isin;
  if (d.date) h.buyDate = d.date;
  if (d.bseCode) h.bseCode = C.cleanSymbol(d.bseCode);
  if (d.realizedPnl !== null && d.realizedPnl !== undefined && isFinite(+d.realizedPnl)) h.realizedPnl = +d.realizedPnl;
  if (d.statementUnrealisedPnl !== null && d.statementUnrealisedPnl !== undefined && isFinite(+d.statementUnrealisedPnl)) h.statementUnrealisedPnl = +d.statementUnrealisedPnl;
}
var importDebtIds = [];
// groups: [{memberId, drafts}] ; source: label ; mode: 'sync' | 'add'
function openSyncPreview(groups, source, mode, onDone) {
  const state = groups.map(g => {
    const folderH = S.holdings.filter(h => { return h.memberId === g.memberId && (h.type === 'stock' || h.type === 'mf'); });
    const untagged = folderH.filter(h => { return !h.source; });
    const otherTagged = folderH.filter(h => { return h.source && !C.sameSource(h.source, source) && h.source !== 'Manual'; });
    return { g: g, untagged: untagged, includeUntagged: untagged.length > 0 && !otherTagged.length, otherSources: otherTagged.map(h => { return h.source; }).filter((v, i, a) => { return a.indexOf(v) === i; }) };
  });
  function compute(st) {
    importDebtIds = [];
    const drafts = st.g.drafts.filter(d => { return +d.qty > 0; });
    if (mode === 'add') {
      return { added: drafts.filter(draftValid), updated: [], unchanged: [], removed: [], skipped: drafts.filter(d => { return !draftValid(d); }), types: {} };
    }
    const existing = S.holdings.filter(h => { return h.memberId === st.g.memberId && h.type !== 'fd' && (C.sameSource(h.source, source) || (st.includeUntagged && !h.source)); });
    const fdNew = drafts.filter(x => { return x.type === 'fd'; }); // 4.02: FD rows are always added (FDs are not synced by source)
    const d = C.snapshotDiff(existing, drafts.filter(x => { return x.type !== 'fd'; }));
    d.added = d.added.concat(fdNew);
    d.skipped = d.added.filter(x => { return !draftValid(x); });
    d.added = d.added.filter(draftValid);
    return d;
  }
  function label(x) { return x.type === 'mf' ? (x.name || (`Scheme ${x.schemeCode}`)) : (C.cleanSymbol(x.symbol) || x.name || x.isin); }
  function q(x) { return C.fmtNum(x.type === 'mf' ? (x.units !== undefined ? x.units : x.qty) : x.qty, 3); }
  // 7.58: nothing lands silently. A row whose quantity, cost, units or scheme code differs from what the app holds
  // starts as SKIPPED and only changes if he says so on that row; a row from another source with the same symbol does
  // the same. Apply-all / skip-all set every row at once. A file that differs nowhere asks nothing.
  const GATED = ['Qty', 'Avg', 'Units', 'Invested', 'Scheme code', 'BSE code'];
  // 7.60: a holding that is not in the file is not removed until he ticks the line that says so. One tick, not per row:
  // a sync that only changes numbers is still one tap, but a sold holding can never leave his book unnoticed.
  let REMOVE_OK = false;
  const DEC = {};
  const dkey = (si, k) => si + '|' + k;
  function heldElsewhere(st, x) {
    const sym = C.cleanSymbol(x.symbol);
    if (!sym) return false;
    return (S.holdings || []).some(h => { return h.memberId === st.g.memberId && h.type === 'stock' && C.cleanSymbol(h.symbol) === sym && !C.sameSource(h.source, source); });
  }
  function seedDecisions(si, st, d) {
    d.updated.forEach(u => {
      // 7.64: an ISIN that disagrees is an identity question, not a number to overwrite. Keep the app's row and say why.
      const fi = String((u.d && u.d.isin) || '').trim().toUpperCase();
      const ai = String((u.h && u.h.isin) || '').trim().toUpperCase();
      u.idDiff = !!(fi && ai && fi !== ai);
      const g = u.idDiff || (u.changes || []).some(c => { return GATED.indexOf(c.f) >= 0; });
      u.gated = g;
      const k = dkey(si, 'u' + u.h.id);
      if (DEC[k] === undefined) DEC[k] = g ? 0 : 1;
      u.dec = DEC[k];
    });
    d.added.forEach((x, i) => {
      const k = dkey(si, 'a' + (C.cleanSymbol(x.symbol) || x.isin || x.name || i));
      if (DEC[k] === undefined) DEC[k] = heldElsewhere(st, x) ? 0 : 1;
      x.dec = DEC[k];
    });
  }
  openSheet(mode === 'sync' ? 'Sync preview' : 'Import preview', body => {
    function draw() {
      const tot = { a: 0, u: 0, r: 0, s: 0, k: 0 };
      let html = '';
      state.forEach(st => {
        const d = st.diff = compute(st);
        seedDecisions(state.indexOf(st), st, d);
        const m = member(st.g.memberId);
        const pp = m && person(m.personId);
        tot.a += d.added.filter(x => { return x.dec !== 0; }).length;tot.u += d.updated.filter(u => { return u.dec !== 0; }).length;tot.r += d.removed.length;tot.s += d.unchanged.length;tot.k += d.skipped.length;
        html += `<div class="card"><h3><i class="dot" style="background:${esc(m ? m.color : '#999')}"></i>${esc(m ? m.name : '?')}${(pp ? ` <span class="muted small">${esc(pp.name)}</span>` : '')}</h3>`;
        if (mode === 'sync') {
          html += `<div class="hint">Source <b>${esc(source)}</b>: holdings from this source in this folder are replaced by the file. ${(st.otherSources.length ? `Other sources here (${esc(st.otherSources.join(', '))}) are not touched.` : '')}${(d.types && !d.types.mf ? ' Only stocks are compared (no mutual funds in this file).' : '')}${(d.types && !d.types.stock ? ' Only mutual funds are compared (no stocks in this file).' : '')}</div>`;
          if (st.untagged.length) html += `<label class="row check-row"><input type="checkbox" data-untag="${state.indexOf(st)}"${(st.includeUntagged ? ' checked' : '')}> <span>Treat ${st.untagged.length} older untagged holding${(st.untagged.length > 1 ? 's' : '')} in this folder as from ${esc(source)} <small class="muted">(they can be removed if not in the file)</small></span></label>`;
        }
        html += `<div class="sync-counts"><div class="sc add"><b>${d.added.length}</b><small>Added</small></div><div class="sc upd"><b>${d.updated.length}</b><small>Updated</small></div><div class="sc rem"><b>${d.removed.length}</b><small>Not in file</small></div><div class="sc same"><b>${d.unchanged.length}</b><small>Unchanged</small></div></div>`;
        if (d.added.length) html += `<details open class="sync-list"><summary>➕ Added (${d.added.length})</summary>${d.added.map((x, i) => { const k = dkey(state.indexOf(st), 'a' + (C.cleanSymbol(x.symbol) || x.isin || x.name || i)); const need = heldElsewhere(st, x); return `<div class="sl add${(x.dec === 0 ? ' off' : '')}"><b>${esc(label(x))}</b><span>${q(x)}${(x.type !== 'mf' && x.avgPrice ? ` @ ${C.fmtNum(x.avgPrice)}` : '')}${(need ? ' · <b>another source already holds this symbol</b>' : '')}</span>${(need ? `<button class="chip${(x.dec ? ' on' : '')}" type="button" data-dec="${esc(k)}" data-now="${x.dec}">${(x.dec ? 'Add it' : 'Skipped')}</button>` : '')}</div>`; }).join('')}</details>`;
        if (d.updated.length) html += `<details open class="sync-list"><summary>✏️ Updated (${d.updated.length})</summary>${d.updated.map(u => { const k = dkey(state.indexOf(st), 'u' + u.h.id); return `<div class="sl upd${(u.dec === 0 ? ' off' : '')}"><b>${esc(label(u.h))}</b><span>${u.changes.map(c => { return esc(c.f) + ' ' + (c.f === 'Scheme code' ? esc(c.from || '—') + ' → ' + esc(c.to) : C.fmtNum(c.from, 3) + ' → ' + C.fmtNum(c.to, 3)); }).join(' · ')}</span>${(u.idDiff ? `<span class="muted small">file ISIN ${esc(String(u.d.isin || '').toUpperCase())} against the app's ${esc(String(u.h.isin || '').toUpperCase())} - the app's row is kept unless you pick it</span>` : '')}${(u.gated ? `<button class="chip${(u.dec ? ' on' : '')}" type="button" data-dec="${esc(k)}" data-now="${u.dec}">${(u.dec ? 'Change it' : 'Keep app value')}</button>` : '')}</div>`; }).join('')}</details>`;
        if (d.removed.length) html += `<details open class="sync-list"><summary>🗑 Not in this file (${d.removed.length})</summary>${d.removed.map(h => { return `<div class="sl rem"><b>${esc(label(h))}</b><span>${q(h)}${(h.source ? ` · ${esc(h.source)}` : ' · untagged')}</span></div>`; }).join('')}</details>`;
        if (d.skipped.length) html += `<details class="sync-list"><summary>⚠️ Skipped, need symbol / scheme code (${d.skipped.length})</summary>${d.skipped.map(x => { return `<div class="sl"><b>${esc(x.name || x.isin || '?')}</b><span>${q(x)}</span></div>`; }).join('')}<div class="hint">Go back and use “Find symbols” or type them in.</div></details>`;
        html += '</div>';
      });
      let gatedN = 0, skipN = 0;
      state.forEach(st => { const d = st.diff; d.updated.forEach(u => { if (u.gated) { gatedN++; if (u.dec === 0) skipN++; } }); d.added.forEach(x2 => { if (heldElsewhere(st, x2)) { gatedN++; if (x2.dec === 0) skipN++; } }); });
      const willChange = tot.a + tot.u;
      let x = `<div class="sync-total"><b>${tot.a}</b> added · <b>${tot.u}</b> updated · <b class="loss">${tot.r}</b> removed · ${tot.s} unchanged</div>`;
      if (tot.r) x += `<label class="row check-row" style="margin:8px 0"><input type="checkbox" id="sy_rem"${(REMOVE_OK ? ' checked' : '')}> <span>Remove <b>${tot.r}</b> holding${(tot.r === 1 ? '' : 's')} that ${(tot.r === 1 ? 'is' : 'are')} not in this file <small class="muted">(not in the file is not the same as sold - a partial export, a changed symbol or a different account looks the same)</small></span></label>`;
      // 7.61: if he presses Apply without picking, say so in the button itself. "Still unchanged" after an import was the
      // symptom of a gate that kept every row and a button that looked like it had applied them.
      if (gatedN) x += `<div class="card soft"><b>${gatedN} row${(gatedN === 1 ? '' : 's')} differ from what the app holds</b><div class="hint">${(skipN === gatedN ? `<b>All ${gatedN} are set to keep the app's value</b>, so this import will not change ${(gatedN === 1 ? 'it' : 'them')}. Tap <b>Apply all ${gatedN}</b> to take the file's figures, or pick rows one by one.` : `<b>${(gatedN - skipN)}</b> will take the file's figure and <b>${skipN}</b> will keep the app's value.`)}</div><div class="row gap"><button class="btn sm ghost" id="sy_all" type="button">Apply all ${gatedN}</button><button class="btn sm ghost" id="sy_none" type="button">Skip all</button></div></div>`;
      x += html;
      x += `<div class="sticky-save row"><button class="btn ghost grow" id="sy_cancel" type="button">Cancel</button><button class="btn grow" id="sy_apply" type="button"${((tot.r && !REMOVE_OK) ? ' disabled' : '')}>${(tot.r ? `Apply (changes ${willChange}, removes ${tot.r}${(skipN ? `, keeps ${skipN}` : '')})` : (skipN ? `Apply (keeps ${skipN} as ${(skipN === 1 ? 'it is' : 'they are')})` : 'Apply'))}</button></div>`;
      if (tot.r && !REMOVE_OK) x += `<p class="hint">Tick the line above to let the import remove ${tot.r} holding${(tot.r === 1 ? '' : 's')}. Until then it will not touch ${(tot.r === 1 ? 'it' : 'them')}.</p>`;
      body.innerHTML = x;
      $$('[data-untag]', body).forEach(c => { c.onchange = () => { state[+c.getAttribute('data-untag')].includeUntagged = c.checked; draw(); }; });
      $$('[data-dec]', body).forEach(b => { b.onclick = () => { const k = b.getAttribute('data-dec'); DEC[k] = (DEC[k] ? 0 : 1); draw(); }; });
      const setAll = v => { state.forEach((st, si) => { const d = st.diff; d.updated.forEach(u => { if (u.gated) DEC[dkey(si, 'u' + u.h.id)] = v; }); d.added.forEach((x2, i) => { if (heldElsewhere(st, x2)) DEC[dkey(si, 'a' + (C.cleanSymbol(x2.symbol) || x2.isin || x2.name || i))] = v; }); }); draw(); };
      if ($('#sy_rem', body)) $('#sy_rem', body).onchange = () => { REMOVE_OK = $('#sy_rem', body).checked; draw(); };
      if ($('#sy_all', body)) $('#sy_all', body).onclick = () => { setAll(1); };
      if ($('#sy_none', body)) $('#sy_none', body).onclick = () => { setAll(0); };
      $('#sy_cancel', body).onclick = () => { closeTop(); };
      $('#sy_apply', body).onclick = apply;
    }
    function apply() {
      const counts = { a: 0, u: 0, r: 0 };
      const removalsWanted = REMOVE_OK;
      state.forEach(st => {
        const d = st.diff;
        const mid = st.g.memberId;
        const rm = {};
        if (removalsWanted) d.removed.forEach(h => { rm[h.id] = 1; counts.r++; });
        S.holdings = S.holdings.filter(h => { return !rm[h.id]; });
        d.updated.forEach(u => {
          if (u.dec === 0) return;
          const h = u.h;
          const x = u.d;
          if (h.type === 'mf') { h.units = +x.qty; const inv = +x.invested || (x.avgPrice ? x.avgPrice * x.qty : 0); if (inv) h.invested = inv; }
          else { h.qty = +x.qty; if (+x.avgPrice > 0) h.avgPrice = +x.avgPrice; if (+x.ltp > 0) h.lastPrice = +x.ltp; else if (+x.value > 0 && +x.qty > 0) h.lastPrice = +x.value / +x.qty; if (x.pledged !== undefined) h.pledged = +x.pledged || 0; if (x.notes) h.notes = String(x.notes); }
          applyImportMetadata(h, x);h.source = source;counts.u++;
          if (h.type === 'stock' && x.type === 'stock') { const dk3 = C.debtKind(x) || C.debtKind(h); if (dk3 && !C.isDebt(h) && C.toDebt(h, dk3)) { if (x.name) h.name = x.name; } } // 4.03: an earlier wrong stock row becomes the SGB / bond
          if (h.type === 'mf') { if (x.folio) h.folio = String(x.folio).replace(/\s+/g, ''); if (x.msId) h.msId = x.msId; if (x.schemeCode && String(h.schemeCode || '') !== String(x.schemeCode)) { h.schemeCode = String(x.schemeCode); if (x.name) h.name = x.name; } const ln = +x.ltp || (+x.value > 0 && +x.qty > 0 ? +x.value / +x.qty : 0); if (ln > 0) h.lastNav = ln; }
        });
        d.unchanged.forEach(u => { u.h.source = source; applyImportMetadata(u.h, u.d); if (u.h.type === 'stock' && u.d.type === 'stock') { const dk4 = C.debtKind(u.d) || C.debtKind(u.h); if (dk4 && C.toDebt(u.h, dk4)) counts.u++; } /* 4.05: same row saved earlier as a stock moves to SGBs / bonds */ if (u.h.type === 'mf') { if (u.d.folio && !u.h.folio) u.h.folio = String(u.d.folio).replace(/\s+/g, ''); if (u.d.msId && !u.h.msId) u.h.msId = u.d.msId; } });
        d.added.forEach(x => { if (x.dec === 0) return; S.holdings.push(draftToHolding(x, mid, source)); counts.a++; });
        const fm = member(mid);if (fm) { fm.lastImport = Date.now(); fm.lastImportSource = source; }
      });
      mfReclassify(null, true);
      save();
      const dIds = importDebtIds.splice(0); debtImportNotice(dIds);
      while (sheetStack.length) closeTop();
      toast((mode === 'sync' ? 'Synced: ' : 'Imported: ') + counts.a + ' added, ' + counts.u + ' updated' + (mode === 'sync' ? `, ${counts.r} removed` : ''));
      if (onDone) onDone();
      setTimeout(() => { ensureMfCodes(true); }, 400);
    }
    draw();
  }, '', { size: 'form' });
}
function nameTokens(s) { return C.normKey ? C.normKey(s).split(' ').filter(Boolean) : String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean); }
// best person for a statement: PAN on profile > folder client / BO id > holder name
function guessPerson(meta) {
  const ps = S.persons || [];
  if (meta.pan) { const a = ps.filter(p => { return p.profile && String(p.profile.pan || '').toUpperCase() === meta.pan; })[0]; if (a) return { p: a, why: 'PAN matches profile' }; }
  const ids = [meta.clientId, meta.boid].filter(Boolean).map(idNorm);
  if (ids.length) { const m = S.members.filter(x => { return (x.clientId && ids.indexOf(idNorm(x.clientId)) >= 0) || (x.boid && ids.indexOf(idNorm(x.boid)) >= 0); })[0]; if (m && person(m.personId)) return { p: person(m.personId), m: m, why: 'client ID matches folder' }; }
  if (meta.holder) {
    const ht = nameTokens(meta.holder);
    const huf = /\bhuf\b/i.test(meta.holder);
    let best = null;
    let bs = 0;
    ps.forEach(p => {
      if ((p.entity === 'HUF') !== huf) return;
      const pt = nameTokens((p.profile && p.profile.fullName) || p.name);
      const hit = pt.filter(t => { return ht.indexOf(t) >= 0; }).length;
      const sc = pt.length ? hit / pt.length : 0;if (hit && sc > bs) { bs = sc; best = p; }
    });
    if (best) return { p: best, why: 'name on statement' };
  }
  return null;
}
// ---- 2.14.2: account details from a statement on the Review import sheet ----
// acct = { pid, mid ('__new' = create), newPid, meta, rows, edits, createPerson, createFolder, personName, folderName, why }
function openAcct(res) {
  const meta = res.meta || {};
  if (res.pasted || res.drafts.some(d => { return d.memberName; })) return null;
  let a = res.acct ? Object.assign({}, res.acct) : null;
  if (!a) { const m0 = member(res.memberId || defaultFolderId()); a = { pid: m0 ? m0.personId : '', mid: m0 ? m0.id : '', newPid: m0 ? m0.personId : '' }; }
  if (a.mid !== '__new' && !C.accountPlan(meta, '', null, null).filter(r => { return r.k !== 'broker'; }).length) return null;
  a.meta = meta; a.edits = {}; a.createPerson = true; a.createFolder = true;
  a.personName = titleCase(meta.holder || '') || 'New person'; a.folderName = '';
  return a;
}
function acctPersonName(a) { const p = a.pid && a.pid !== '__new' ? person(a.pid) : null; return p ? p.name : (a.personName || 'New person'); }
function acctNewLabel(a, src) { const pn = acctPersonName(a); return pn + ' › ' + (a.folderName || (pn + ' · ' + (src || 'account'))); }
function acctRows(a, src) {
  const p = a.pid && a.pid !== '__new' ? person(a.pid) : null;
  const m = a.mid && a.mid !== '__new' ? member(a.mid) : null;
  a.rows = C.accountPlan(a.meta, src, p, m);
  a.rows.forEach(r => {
    const e = a.edits[r.t + '.' + r.k]; if (!e) return;
    if (e.value !== undefined) r.value = e.value;
    if (e.on !== undefined && r.state !== 'same') r.on = e.on;
  });
  return a.rows;
}
function acctCardHtml(a, src) {
  let x = '<div class="card soft acct-card" id="p_acct"><h3>🪪 Account details on statement</h3>';
  x += `<div class="hint">${(a.mid === '__new' ? (a.pid === '__new' ? 'No one with this name yet: the person (main folder) and a sub-folder for this account are created with these details.' : `A new sub-folder for this account is created under ${esc(acctPersonName(a))}.`) : (a.why ? `Matched: ${esc(a.why)}. ` : '') + 'Only empty fields are filled. A value that differs from what is saved is a suggestion: tick it to replace.')} Stays on this device.</div>`;
  if (a.mid === '__new') {
    if (a.pid === '__new') x += `<label class="row check-row"><input type="checkbox" id="ac_cp"${(a.createPerson ? ' checked' : '')}> <span><b>Create person</b> (main folder)</span></label>${fld('Person name', inp('ac_pname', a.personName, 'text', 'autocomplete="off"'))}`;
    x += `<label class="row check-row"><input type="checkbox" id="ac_cf"${(a.createFolder ? ' checked' : '')}> <span><b>Create sub-folder</b> for this account</span></label>${fld('Sub-folder name', inp('ac_fname', a.folderName, 'text', `autocomplete="off" placeholder="${esc(acctPersonName(a) + ' · ' + (src || 'broker'))}"`))}`;
  }
  const m = a.mid && a.mid !== '__new' ? member(a.mid) : null;
  [['person', `Person profile · ${acctPersonName(a)}`], ['folder', `Sub-folder / account · ${(m ? m.name : (a.folderName || 'new'))}`]].forEach(grp => {
    const rs = a.rows.filter(r => { return r.t === grp[0]; }); if (!rs.length) return;
    const same = rs.filter(r => { return r.state === 'same'; });
    x += `<div class="section-title">${esc(grp[1])}</div>`;
    rs.forEach(r => {
      if (r.state === 'same') return;
      const i = a.rows.indexOf(r);
      const badge = r.state === 'new' ? '<span class="badge pos">Create</span>' : r.state === 'fill' ? '<span class="badge pos">Fill</span>' : '<span class="badge warn">Differs</span>';
      x += `<div class="acct-row" data-ar="${i}"><label class="row check-row"><input type="checkbox" data-ao="${i}"${(r.on ? ' checked' : '')}> <span><b>${esc(r.label)}</b> ${badge}${(r.state === 'diff' ? `<br><small class="muted">Saved now: ${esc(r.mask ? maskVal(r.cur, r.mask) : r.cur)}</small>` : '')}</span></label><div class="field">${(r.multi ? `<textarea class="short" data-av="${i}" aria-label="${esc(r.label)}">${esc(r.value)}</textarea>` : `<input data-av="${i}" value="${esc(r.value)}" autocomplete="off" aria-label="${esc(r.label)}">`)}</div></div>`;
    });
    if (same.length) x += `<div class="hint">✓ Already saved: ${same.map(r => { return esc(r.label); }).join(', ')}</div>`;
  });
  return x + '</div>';
}
function acctRead(a, body) {
  const cp = $('#ac_cp', body);
  const cf = $('#ac_cf', body);
  const pn = $('#ac_pname', body);
  const fn = $('#ac_fname', body);
  if (cp) a.createPerson = cp.checked;if (cf) a.createFolder = cf.checked;
  if (pn) a.personName = pn.value.trim();if (fn) a.folderName = fn.value.trim();
  $$('[data-ao]', body).forEach(c => { const r = a.rows[+c.getAttribute('data-ao')]; if (r) { r.on = c.checked; (a.edits[r.t + '.' + r.k] = a.edits[r.t + '.' + r.k] || {}).on = c.checked; } });
  $$('[data-av]', body).forEach(c => { const r = a.rows[+c.getAttribute('data-av')]; if (r && c.value.trim() !== String(r.value)) { r.value = c.value.trim(); (a.edits[r.t + '.' + r.k] = a.edits[r.t + '.' + r.k] || {}).value = r.value; } });
}
function acctBind(a, body) {
  function opt() { const o = $('#p_member option[value="__stmt"]', body); if (o) o.textContent = `＋ New: ${acctNewLabel(a, ($('#p_source', body) || {}).value || '')} (from statement)`; }
  if ($('#ac_pname', body)) $('#ac_pname', body).oninput = function () { a.personName = this.value.trim(); opt(); };
  if ($('#ac_fname', body)) $('#ac_fname', body).oninput = function () { a.folderName = this.value.trim(); opt(); };
  if ($('#ac_cp', body)) $('#ac_cp', body).onchange = function () { a.createPerson = this.checked; };
  if ($('#ac_cf', body)) $('#ac_cf', body).onchange = function () { a.createFolder = this.checked; };
  $$('[data-ao]', body).forEach(c => { c.onchange = () => { const r = a.rows[+c.getAttribute('data-ao')]; r.on = c.checked; (a.edits[r.t + '.' + r.k] = a.edits[r.t + '.' + r.k] || {}).on = c.checked; }; });
  $$('[data-av]', body).forEach(c => {
    c.oninput = () => {
      const r = a.rows[+c.getAttribute('data-av')];
      const e = (a.edits[r.t + '.' + r.k] = a.edits[r.t + '.' + r.k] || {});
      r.value = e.value = c.value.trim();
      const ck = $(`[data-ao="${c.getAttribute('data-av')}"]`, body);if (ck && !ck.checked && r.value) { ck.checked = true; r.on = e.on = true; }
    };
  });
}
// creates the ticked person / sub-folder, then writes the ticked fields (never an unticked or already-filled one)
function acctCommit(a, sel, source) {
  const out = { mid: sel, created: 0, filled: 0, note: '' };
  if (sel === '__stmt') {
    if (!a.createFolder) return { error: 'Tick “Create sub-folder” or choose an existing sub-folder' };
    let p = a.pid && a.pid !== '__new' ? person(a.pid) : null;
    if (!p) {
      if (!a.createPerson) return { error: 'Tick “Create person” or choose an existing sub-folder' };
      const nm = (a.personName || '').trim() || 'New person';
      p = { id: `p_${C.uid()}`, name: nm, entity: C.entityGuess(nm), relation: '', color: Charts.PALETTE[(S.persons || []).length % Charts.PALETTE.length], profile: {} };
      S.persons.push(p); out.created++;
    }
    const m = { id: C.uid(), name: (a.folderName || '').trim() || p.name + ' · ' + source, relation: p.relation || '', color: Charts.PALETTE[S.members.length % Charts.PALETTE.length], personId: p.id, kind: C.brokerKind(source) || C.folderKindGuess(source), broker: source, fromName: p.name };
    S.members.push(m); delete p.suggested; out.created++;
    a.pid = a.newPid = p.id; a.mid = m.id; out.mid = m.id;
    acctRows(a, source);
  }
  const mm = member(out.mid);
  const pp = mm && person(mm.personId);
  if (mm && pp) {
    if (a.mid !== mm.id) { a.mid = mm.id; a.pid = pp.id; acctRows(a, source); }
    out.filled = C.applyAccountPlan(a.rows, pp, mm);
    if (out.filled) delete pp.suggested;
  }
  a.edits = {};
  out.note = (out.created ? `Created ${(out.created > 1 ? acctPersonName(a) + ' and sub-folder' : 'sub-folder')} · ` : '') + out.filled + ' account detail' + (out.filled === 1 ? '' : 's') + ' saved';
  return out;
}
function whoWhereStep(res, cb) {
  const meta = res.meta || {};
  let src = res.detected || '';
  const mt = C.matchAccount(S, meta, src);
  let g = guessPerson(meta);
  // 2.14.2: only a BO ID / trading code / PAN / exact-name match is preselected; a partly similar name is just a hint
  const near = g && (!mt.person || g.p.id !== mt.person.id) ? g : null;
  g = mt.person ? { p: mt.person, m: mt.folder, why: { boid: 'BO ID matches', ucc: 'trading code matches', pan: 'PAN matches profile', name: 'same name' }[mt.by] || 'name on statement' } : null;
  let pid = g ? g.p.id : (meta.holder ? '__new' : (near ? near.p.id : ''));
  let mid = '';
  function foldersOf(p) { return S.members.filter(m => { return m.personId === p; }); }
  function pickFolder() {
    const fs = foldersOf(pid); if (!fs.length) return '__new';
    if (g && g.m && g.m.personId === pid) return g.m.id;
    const ids = [meta.clientId, meta.boid].filter(Boolean).map(idNorm);
    const byId = fs.filter(m => { return (m.clientId && ids.indexOf(idNorm(m.clientId)) >= 0) || (m.boid && ids.indexOf(idNorm(m.boid)) >= 0); })[0]; if (byId) return byId.id;
    const bySrc = src && fs.filter(m => { return (m.broker || '').toLowerCase() === src.toLowerCase() || (m.name || '').toLowerCase().indexOf(src.split(' ')[0].toLowerCase()) >= 0; })[0];
    return bySrc ? bySrc.id : '__new';
  }
  mid = pid ? pickFolder() : '__new';
  openSheet('Whose holdings are these?', body => {
    function draw() {
      let x = `<div class="card soft"><b>📄 ${esc(res.fileName || 'Statement')}</b><div class="kvs mt">${kv('Name on statement', meta.holder ? esc(meta.holder) : '<span class="muted">not found</span>')}${kv('Broker / source', src ? esc(src) + ' <span class="badge pos">detected</span>' : '<span class="muted">not detected</span>')}${(meta.pan ? kv('PAN', esc(meta.pan.slice(0, 2) + '••••' + meta.pan.slice(-1))) : '')}${(meta.clientId ? kv('Trading / client code', esc(meta.clientId)) : '')}${(meta.dpId ? kv('Demat (DP ID · Client ID)', esc((meta.depository || '') + ' ' + meta.dpId + ' · ' + maskVal(meta.dpClientId)) + (meta.demats && meta.demats.length > 1 ? ' <small class="muted">+' + (meta.demats.length - 1) + ' more in this CAS</small>' : '')) : (meta.boid ? kv('BO ID', esc(meta.boid)) : ''))}${(meta.asOn ? kv('Holdings as on', esc(meta.asOn)) : '')}${kv('Rows found', String(res.drafts.length))}</div>${(g ? `<div class="hint mt">Suggested <b>${esc(g.p.name)}</b> (${esc(g.why)}). Change it if wrong.</div>` : (meta.holder ? `<div class="hint mt">No one named <b>${esc(titleCase(meta.holder))}</b> yet: a new person and sub-folder will be created with the account details from the statement (you check them on the next screen).${(near ? ` Similar name: ${esc(near.p.name)}.` : '')}</div>` : '<div class="hint mt">Choose whose holdings these are.</div>'))}</div>`;
      x += `<div class="section-title">1 · Whose holdings</div><div class="opts-list" id="ww_p">${(S.persons || []).map(p => { return `<button type="button" class="opt-card${(pid === p.id ? ' on' : '')}" data-p="${esc(p.id)}"><b>${esc(p.name)}${(p.entity === 'HUF' ? ' <span class="badge">HUF</span>' : '')}</b><small>${foldersOf(p.id).map(m => { return esc(m.broker || m.name); }).join(' · ')}</small></button>`; }).join('')}<button type="button" class="opt-card${(pid === '__new' ? ' on' : '')}" data-p="__new"><b>+ New person${(meta.holder ? `: ${esc(titleCase(meta.holder))}` : '')}</b></button></div>`;
      if (pid) {
        x += `<div class="section-title">2 · Which account</div><div class="opts-list" id="ww_m">${(pid === '__new' ? [] : foldersOf(pid)).map(m => { return `<button type="button" class="opt-card${(mid === m.id ? ' on' : '')}" data-m="${esc(m.id)}"><b>${esc(m.name)}</b><small>${esc((m.broker || kindLabel(m.kind)) + (m.clientId ? ` · ${m.clientId}` : ''))} · ${S.holdings.filter(h => { return h.memberId === m.id; }).length} holdings</small></button>`; }).join('')}<button type="button" class="opt-card${(mid === '__new' ? ' on' : '')}" data-m="__new"><b>+ New account</b><small>${esc(src || 'choose broker below')}</small></button></div>`;
        x += fld('Broker / source of this statement', inp('ww_src', src, 'text', 'list="wwList" placeholder="e.g. Upstox, ICICI Direct, Mehta Equities, IFA Planet"') + '<datalist id="wwList">' + C.brokerLabels().map(b => { return `<option value="${esc(b)}">`; }).join('') + '</datalist>');
      }
      x += `<div class="sticky-save"><button class="btn block" id="ww_go"${(pid ? '' : ' disabled')}>Continue · check differences ›</button></div>`;
      body.innerHTML = x;
      $$('[data-p]', body).forEach(b => { b.onclick = () => { pid = b.getAttribute('data-p'); mid = pid === '__new' ? '__new' : pickFolder(); draw(); }; });
      $$('[data-m]', body).forEach(b => { b.onclick = () => { mid = b.getAttribute('data-m'); const m = member(mid); if (m && m.broker && !$('#ww_src', body).value.trim()) src = m.broker; draw(); }; });
      if ($('#ww_src', body)) $('#ww_src', body).oninput = function () { src = this.value.trim(); };
      $('#ww_go', body).onclick = () => {
        src = ($('#ww_src', body) || {}).value ? $('#ww_src', body).value.trim() : src;
        if (!src) return toast('Enter the broker / source (e.g. Upstox)');
        // 2.14.2: the person / sub-folder is created and its details filled from the Review import sheet (Create / Fill ticks)
        if (pid !== '__new' && !person(pid)) return toast('Choose whose holdings these are');
        let m = member(mid); if (m && m.personId !== pid) m = null;
        closeTop();
        cb({ pid: pid, mid: m ? m.id : '__new', newPid: pid, src: src, why: g && pid === g.p.id ? g.why : '' });
      };
    }
    draw();
  }, '', { size: 'form' });
  }
