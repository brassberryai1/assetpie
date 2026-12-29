/* MarketPulse Pro · scanner / OCR, FD receipt reading, FD holder and folder (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js).
 * Needs js/fdparse.js and js/fdocr.js; pdf.js and Tesseract load when used. */
'use strict';
function readPdf(f) { return need('pdfjs').then(() => { return readPdf0(f); }); } /* 3.13: pdf.js loads on first use */ function readPdf0(f) {
  const lib = window.pdfjsLib;
  if (!lib) return Promise.reject(new Error('PDF reader not loaded'));
  lib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
  return readAsArrayBuffer(f).then(buf => {
    const task = lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false });
    task.onPassword = (cb, reason) => {
      const pw = window.prompt(reason === 2 ? 'Wrong password. Try again (CAS password is usually PAN in caps, or as set by you):' : 'This PDF is password-protected. Enter password (for CAS: usually your PAN in capitals):');
      if (pw === null) { task.destroy(); return; }
      cb(pw);
    };
    return task.promise;
  }).then(pdf => {
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) pages.push(i);
    return pool(pages, 2, n => { return pdf.getPage(n).then(pg => { return pg.getTextContent(); }).then(tc => { return C.pdfItemsToLines(tc.items); }); })
      .then(res => { let all = []; res.forEach(r => { if (Array.isArray(r)) all = all.concat(r); }); return all; });
  });
}

// ---------------- scanner ----------------
// OCR engine (tesseract.js) is bundled in lib/ocr and loaded only when you scan; cached for offline use after the first scan
var OCR_DIR = 'lib/ocr/', ocrLoad = null, ocrWorker = null, ocrProg = null;
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (ocrLoad) return ocrLoad;
  ocrLoad = new Promise(function (res, rej) {
    const s = document.createElement('script'); s.src = OCR_DIR + 'tesseract.min.js'; s.async = true;
    s.onload = () => { window.Tesseract ? res(window.Tesseract) : rej(new Error('Scanner failed to start')); };
    s.onerror = () => { ocrLoad = null; rej(new Error('Could not load the scanner')); };
    document.head.appendChild(s);
  });
  return ocrLoad;
}
// 6.72: which languages this scan can read with. Hindi is used only when its data is already cached, so a scan never
// waits on a download and never fails because one is missing; the engine warms it in the background (js/app/boot.js).
var ocrLangsUsed = 'eng';
function ocrLangs() {
  const cacheName = (typeof OCR_CACHE === 'string' && OCR_CACHE) || 'mv-ocr-v1';
  if (!('caches' in window)) return Promise.resolve('eng');
  return caches.open(cacheName).then(c => c.match('lib/ocr/hin.traineddata.gz')).then(hit => { return hit ? 'eng+hin' : 'eng'; }).catch(() => 'eng');
}
function getOcrWorker() {
  if (ocrWorker) return ocrWorker;
  ocrWorker = Promise.all([loadTesseract(), ocrLangs()]).then(a => {
    const T = a[0], langs = a[1];
    ocrLangsUsed = langs;
    const base = new URL(OCR_DIR, location.href).href;
    return T.createWorker(langs, 1, {
      workerPath: base + 'worker.min.js', corePath: base, langPath: base.replace(/\/$/, ''), gzip: true,
      logger: m => { if (ocrProg && m.status === 'recognizing text') ocrProg(Math.round(m.progress * 100)); }
    }).then(w => { return Promise.resolve(w.setParameters && w.setParameters({ tessedit_pageseg_mode: '3', preserve_interword_spaces: '1' })).then(() => { return w; }, () => { return w; }); });
  });
  ocrWorker.catch(() => { ocrWorker = null; });
  return ocrWorker;
}
// shrink big phone photos before OCR (faster, same accuracy)
function imageToCanvas(file, maxW) {
  return new Promise(function (res, rej) {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const sc = Math.min(1, (maxW || 2200) / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Could not open the image')); };
    img.src = url;
  });
}
// 6.73: a scan that never settles used to leave the screen doing nothing at all - no progress, no sheet, no message.
// The worker is a WebAssembly program, and until 6.73 the app's own Content-Security-Policy blocked WebAssembly, so the
// worker never started and its promise never settled. The policy is fixed; this timeout is the belt to that braces, so
// any future stall ends in a sheet instead of silence.
function ocrTimeout(p, ms, msg) {
  return new Promise(function (res, rej) {
    const t = setTimeout(function () { const e = new Error(msg); e.kind = 'timeout'; rej(e); }, ms);
    p.then(function (v) { clearTimeout(t); res(v); }, function (e) { clearTimeout(t); rej(e); });
  });
}
function ocrErrText(e) {
  const m = String((e && e.message) || e || '');
  if (/WebAssembly|CompileError|wasm/i.test(m)) return 'The scanner engine could not start in this browser: WebAssembly was blocked';
  if (/Could not load the scanner|script load failed/i.test(m)) return 'The scanner could not be downloaded. Check the connection and try again';
  if (/did not start/i.test(m)) return 'The scanner did not start within 20 seconds';
  if (/stopped responding/i.test(m)) return 'The scanner stopped responding';
  return m || 'unknown error';
}
function ocrCanvas(c, onProg) {
  return ocrTimeout(getOcrWorker(), 20000, 'The scanner did not start').then(w => {
    ocrProg = onProg;
    return ocrTimeout(w.recognize(c), 120000, 'The scanner stopped responding');
  }).then(r => { ocrProg = null; return (r && r.data && r.data.text) || ''; })
    .catch(e => { ocrProg = null; ocrWorker = null; throw e; });
}
function pdfToCanvases(file, maxPages, scale) { return need('pdfjs').then(() => { return pdfToCanvases0(file, maxPages, scale); }); } function pdfToCanvases0(file, maxPages, scale) {
  const lib = window.pdfjsLib; if (!lib) return Promise.reject(new Error('PDF reader not loaded'));
  lib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
  return readAsArrayBuffer(file).then(buf => {
    const task = lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false });
    task.onPassword = cb => { const pw = window.prompt('This PDF is password-protected. Enter the password:'); if (pw === null) { task.destroy(); return; } cb(pw); };
    return task.promise;
  }).then(pdf => {
    const out = [];
    const n = Math.min(pdf.numPages, maxPages || 3);
    let ch = Promise.resolve();
    for (let i = 1; i <= n; i++) ((k => {
      ch = ch.then(() => { return pdf.getPage(k); }).then(pg => {
        const vp = pg.getViewport({ scale: scale || 2 });
        const c = document.createElement('canvas');
        c.width = vp.width;c.height = vp.height;
        return pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise.then(() => { out.push(c); });
      });
    }))(i);
    return ch.then(() => { return out; });
  });
}
// text of a PDF (text layer, or OCR when it is a scanned PDF) or of a photo (OCR)
function fileToText(file, onStatus) {
  onStatus = onStatus || (() => { });
  const isPdf = /pdf/i.test(file.type) || /\.pdf$/i.test(file.name || '');
  if (isPdf) {
    onStatus('Reading PDF…');
    return readPdf(file).then(lines => {
      const t = (lines || []).join('\n');
      if (t.replace(/\s/g, '').length >= 40) return t;
      onStatus('Scanned PDF · starting scanner…');
      return pdfToCanvases(file, 3).then(cs => {
        let all = '';
        let ch = Promise.resolve();
        cs.forEach((c, i) => { ch = ch.then(() => { return ocrCanvas(c, p => { onStatus('Scanning page ' + (i + 1) + ' / ' + cs.length + ' · ' + p + '%'); }); }).then(tx => { all += tx + '\n'; }); });
        return ch.then(() => { return all; });
      });
    });
  }
  onStatus('Starting scanner…');
  return imageToCanvas(file).then(c => { return ocrCanvas(c, p => { onStatus(`Scanning photo · ${p}%`); }); });
}

// ---------------- FD receipt parsing (2.8.0: moved to js/fdparse.js so it can be tested with node) ----------------
var FP = window.FdParse, BANKS = FP.BANKS, parseFdText = FP.parseFdText, tenureBetween = FP.tenureBetween;

// ---------------- 2.8.1: FD receipt OCR pipeline ----------------
// Phone screenshots of bank advices are small and the values are light grey italic in a table (header row above
// the value row). Raw OCR reads only the bold labels and the FD number. So: 1) upscale 2-3x, grey + contrast
// stretch + darken light grey (js/fdocr.js), read the page; 2) find the FD table's value row, cut it into cells
// at the table borders and read each cell on its own (single-line mode), retrying an empty cell thresholded;
// 3) only if still few fields: a thresholded full-page pass and the sparse-text pass. PDFs: text layer first.
var FO = window.FdOcr;
function fdImageCanvas(file) {
  return new Promise(function (res, rej) {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const sc = FO.scaleFor(img.width, img.height);
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * sc)); c.height = Math.max(1, Math.round(img.height * sc));
      const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Could not open the image')); };
    img.src = url;
  });
}
function dataToCanvas(data, w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(new ImageData(data, w, h), 0, 0); return c; }
function ocrRead(src, psm, onProg) {
  return getOcrWorker().then(w => {
    return Promise.resolve(w.setParameters({ tessedit_pageseg_mode: String(psm || 3) })).then(() => { ocrProg = onProg || null; return w.recognize(src); })
      .then(r => { ocrProg = null; const d = (r && r.data) || {}; return Promise.resolve(psm && psm !== 3 ? w.setParameters({ tessedit_pageseg_mode: '3' }) : null).then(() => { return d; }); },
        e => { ocrProg = null; return Promise.resolve(w.setParameters({ tessedit_pageseg_mode: '3' })).then(() => { throw e; }); });
  });
}
// 2.19.17: keep scanning (more passes) until the money fields are found, not just any five fields
function fdComplete(r) { return !!(r && r.bank && r.rate > 0 && r.startDate && r.maturityDate && (r.principal > 0 || r.maturityAmount > 0) && (r.maturityAmount > 0 || (r.principal > 0 && !r.principalDerived))); }
// canvas (photo, or a rendered PDF page) -> OCR text for the FD parser
function fdOcrCanvas(c, onStatus, label) {
  onStatus = onStatus || (() => { });
  const W = c.width;
  const H = c.height;
  const orig = c.getContext('2d').getImageData(0, 0, W, H).data;
  const p1 = new Uint8ClampedArray(orig);FO.prep(p1, W, H, { mode: 'stretch' });
  let text = '';
  let lines = [];
  return ocrRead(dataToCanvas(p1, W, H), 3, p => { onStatus((label || 'Scanning') + ' · ' + p + '%'); }).then(d => {
    text = d.text || '';lines = d.lines || [];
    const r = parseFdText(text);
    if (r.tableRow && r.principal > 0 && r.maturityAmount > 0 && r.rate > 0 && r.maturityDate) return '';
    const L = FO.valueRowLine(lines);
    if (!L) return '';
    onStatus('Reading the FD table…');
    const lh = Math.max(8, L.bbox.y1 - L.bbox.y0);
    const y0 = Math.max(0, Math.round(L.bbox.y0 - lh * 0.5));
    const y1 = Math.min(H, Math.round(L.bbox.y1 + lh * 0.5));
    const cells = FO.bandCells(p1, W, H, y0, y1, lh);
    if (cells.length < 3) {
      const band = FO.crop(orig, W, H, { x: 0, y: y0, w: W, h: y1 - y0 }, 2); FO.prep(band.data, band.w, band.h, { mode: 'stretch' });
      return ocrRead(dataToCanvas(band.data, band.w, band.h), 7).then(d2 => { return `FD table row: ${String(d2.text || '').replace(/\n+/g, ' ')}`; });
    }
    const vals = [];
    return cells.reduce((ch, cb, i) => {
      return ch.then(() => {
        const k = cb.h < 60 ? 2 : 1;
        const cr = FO.crop(orig, W, H, cb, k);
        FO.prep(cr.data, cr.w, cr.h, { mode: 'stretch' });
        return ocrRead(dataToCanvas(cr.data, cr.w, cr.h), 7).then(d3 => {
          const t = String(d3.text || '').replace(/\s+/g, ' ').trim();
          if (t) { vals[i] = t; return; }
          const cr2 = FO.crop(orig, W, H, cb, k); FO.prep(cr2.data, cr2.w, cr2.h, { mode: 'binary', thr: 170 });
          return ocrRead(dataToCanvas(cr2.data, cr2.w, cr2.h), 7).then(d4 => { vals[i] = String(d4.text || '').replace(/\s+/g, ' ').trim(); });
        });
      });
    }, Promise.resolve()).then(() => { return `FD table row: ${vals.map(v => { return v || ''; }).join(' | ')}`; });
  }).then(row => {
    let all = text + (row ? `\n${row}` : '');
    if (fdComplete(parseFdText(all))) return all;
    // still thin: thresholded full page, then sparse text (cells anywhere on the page)
    onStatus('Reading the page again…');
    // 2.19.15: dark text only (thr 80) – tables with tinted label cells (Union Bank 'Fixed Deposit Details')
    // are skipped by the scanner after the contrast stretch turns the tint grey
    const pd = new Uint8ClampedArray(orig); FO.prep(pd, W, H, { mode: 'binary', thr: 80 });
    return ocrRead(dataToCanvas(pd, W, H), 3).then(d0 => {
      all += `\n${(d0.text || '')}`;
      if (fdComplete(parseFdText(all))) return all;
      return more();
    }, more);
    function more() {
    const p2 = new Uint8ClampedArray(orig); FO.prep(p2, W, H, { mode: 'binary', thr: 215 });
    const pc = dataToCanvas(p2, W, H);
    return ocrRead(pc, 3).then(d5 => {
      all += `\n${(d5.text || '')}`;
      if (fdComplete(parseFdText(all))) return all;
      return ocrRead(pc, 11).then(d6 => { return all + '\n' + (d6.text || ''); });
    }).catch(() => { return all; });
    }
  });
}
// FD receipt file -> text: PDF text layer first (OCR of the rendered pages only when it has too little),
// photos through fdOcrCanvas
function fdFileToText(file, onStatus) {
  onStatus = onStatus || (() => { });
  const isPdf = /pdf/i.test(file.type) || /\.pdf$/i.test(file.name || '');
  if (isPdf) {
    onStatus('Reading PDF…');
    return readPdf(file).then(lines => { return (lines || []).join('\n'); }, () => { return ''; }).then(t => {
      if (t.replace(/\s/g, '').length >= 40 && fdComplete(parseFdText(t))) return t;
      onStatus('Scanned PDF · starting scanner…');
      return pdfToCanvases(file, 2, 3).then(cs => {
        let all = t;
        let ch = Promise.resolve();
        cs.forEach((c, i) => { ch = ch.then(() => { return fdOcrCanvas(c, onStatus, 'Scanning page ' + (i + 1) + ' / ' + cs.length); }).then(tx => { all += `\n${tx}`; }); });
        return ch.then(() => { return all; });
      });
    });
  }
  onStatus('Starting scanner…');
  return fdImageCanvas(file).then(c => { return fdOcrCanvas(c, onStatus, 'Scanning photo'); });
}

// FD form scanner block (called from openForm for type 'fd')
function fdScanHtml(h) {
  const ren = !!h.renewedFrom;
  return `<div class="card soft scan-box${(ren ? ' ren-box' : '')}">${(ren ? '<b>📎 Renewal advice copy</b><div class="hint">Scan or attach the bank’s renewal advice (PDF / photo). The new FD is filled in from it (same person and bank; new principal is usually the old maturity value, new dates) and the copy is saved with both the old and the new FD.</div>' : '<b>📷 Scan FD receipt</b><div class="hint">PDF or photo of the FD receipt / advice. It is read on this device and the details are filled in below; the file is saved in Documents › FD receipts.</div>')}<div class="row mt"><button type="button" class="btn sm grow" id="fd_pick">📄 Choose PDF / photo</button><button type="button" class="btn sm ghost grow" id="fd_camb">📷 Camera</button></div><input type="file" id="fd_file" accept="application/pdf,image/*" hidden><input type="file" id="fd_cam" accept="image/*" capture="environment" hidden><div id="fd_scan_out" class="hint mt"></div><div id="fd_docs" class="mt"></div></div>`;
}
/* 6.84: the duplicate check runs as the form is filled, not only when he taps Add. A filled form that says nothing
 * reads as "this is new", which is a claim the app has not earned: if what the scan read is already in the app, the
 * form says so at the top - with the institution, deposit number, amount and date of the FD that is there - and its
 * primary button opens that FD instead of adding a second one. Changing a field so it no longer matches brings Add
 * back, because a second FD at the same company is a real thing. A receipt the scan could not read enough of to check
 * says that in one line and still adds: a missing detail never blocks. */
function fdLiveDup(body, h, isNew, st) {
  const box = $('#f_dupbanner', body), add = $('#f_save', body), open = $('#f_dupopen', body);
  if (!box || !add || !open) return;
  if (!isNew || (h && h.renewedFrom)) { box.innerHTML = ''; add.style.display = ''; open.style.display = 'none'; return; }
  const g = id => { const e = $(`#${id}`, body); return e ? String(e.value).trim() : ''; };
  const cand = { id: h.id, type: 'fd', bank: g('f_bank'), fdNo: g('f_fdno'), principal: +g('f_p') || 0, startDate: g('f_start'), maturityAmount: +g('f_mamt') || 0, rate: +g('f_rate') || 0 };
  const dup = C.fdDuplicateIn(S.holdings, cand);
  const unknown = !dup && C.fdDupUnknown(cand, S.holdings);
  if (dup) {
    const what = [dup.bank || 'FD', dup.fdNo ? '#' + dup.fdNo : '', (+dup.principal > 0 ? C.fmtINR(dup.principal, 0) : ''), dup.startDate ? C.fmtDate(dup.startDate) : ''].filter(Boolean).join(' · ');
    box.innerHTML = `<div class="card soft mt"><b>${bi('This FD is already in the app', 'यह FD ऐप में पहले से है')}</b><div class="hint">${esc(what)}</div><div class="hint">${bi('Nothing will be added. Open the FD that is there, or change a field above if this is a different deposit.', 'कुछ नहीं जोड़ा जाएगा। जो FD है उसे खोलें, या अगर यह अलग जमा है तो ऊपर कोई फ़ील्ड बदलें।')}</div></div>`;
    add.style.display = 'none';
    open.style.display = '';
    open.textContent = bi('Open the existing FD', 'मौजूदा FD खोलें');
    open.onclick = () => { while (sheetStack.length) closeTop(); openHolding(dup.id); };
  } else {
    open.style.display = 'none';
    add.style.display = '';
    box.innerHTML = (unknown && (cand.fdNo || cand.principal > 0 || cand.startDate || (st && st.scanned))) ? `<div class="hint mt">${bi('Could not check for a duplicate: the deposit number is missing, and so is the company, the amount or the date. The FD can still be added.', 'डुप्लीकेट की जाँच नहीं हो सकी: जमा संख्या नहीं है, और कंपनी, रकम या तारीख में से कुछ भी नहीं। FD फिर भी जोड़ी जा सकती है।')}</div>` : '';
  }
}
function bindFdScan(body, h, st) {
  const out = $('#fd_scan_out', body);
  const setV = (id, v) => { const e = $(`#${id}`, body); if (e && v !== undefined && v !== null && v !== '' && !(typeof v === 'number' && isNaN(v))) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } };
  function handle(file) {
    if (!file) return;
    if (file.size > 25 * 1048576) return toast('File is over 25 MB');
    st.files.push(file);
    out.innerHTML = `⏳ Reading ${esc(file.name || 'file')}…`;
    fdFileToText(file, msg => { out.textContent = `⏳ ${msg}`; }).then(text => {
      const r = parseFdText(text);
      const got = [];
      let bankMissing = false;
      if (r.bank) { setV('f_bank', r.bank); got.push('bank'); }
      // 6.79: a page that names a bank only in its Bank/Branch field gets no institution - say so instead of guessing
      else if (r.bankWhy === 'bankFieldOnly') { bankMissing = true; }
      if (r.principal) { setV('f_p', r.principal); got.push((r.principalDerived ? 'principal (calculated, edit if different) ' : 'principal ') + C.fmtINR(r.principal, 0)); }
      if (r.rate) { setV('f_rate', r.rate); got.push(r.rate + '%'); }
      if (r.startDate) { setV('f_start', isoDay(r.startDate)); got.push(`start ${fmtLocal(r.startDate)}`); }
      if (r.maturityDate) { setV('f_mdate', isoDay(r.maturityDate)); got.push(`maturity ${fmtLocal(r.maturityDate)}`); }
      if (r.tenureMonths !== undefined) { setV('f_tm', r.tenureMonths); setV('f_td', r.tenureDays || 0); }
      if (r.compounding) { const sc = $('#f_comp', body); if (sc) { sc.value = r.compounding; sc.dispatchEvent(new Event('change', { bubbles: true })); } }
      if (r.fdNo) { setV('f_fdno', r.fdNo); got.push(`FD no. ${r.fdNo}`); }
      if (r.nominee) { setV('f_nominee', r.nominee); got.push(`nominee ${r.nominee}`); }
      if (r.maturityAmount) { setV('f_mamt', r.maturityAmount); got.push(`maturity amount ${C.fmtINR(r.maturityAmount, 0)}`); }
      if (r.maturityInstr) { setV('f_minstr', r.maturityInstr); got.push(`on maturity: ${fdInstrLabel(r.maturityInstr).toLowerCase()}`); }
      if (r.holder) got.push(`holder ${r.holder}`);
      if (r.tenurePrinted) got.push(`tenure ${[r.tenurePrinted.m ? r.tenurePrinted.m + ' months' : '', r.tenurePrinted.d ? r.tenurePrinted.d + ' days' : ''].filter(Boolean).join(' ')}`);
      if (r.renewal) got.push(`renewal advice${(r.firstValueDate ? ` (first deposited ${fmtLocal(r.firstValueDate)}, this term starts ${fmtLocal(r.startDate)})` : '')}`);
      // 2.8.1: keep the extra receipt facts in Notes when it is empty
      const nb = $('#f_notes', body);
      if (nb && !nb.value) { const extra = [r.renewal ? 'Renewal' : '', r.firstValueDate ? `first deposit ${isoDay(r.firstValueDate)}` : '', r.cif ? `CIF ${r.cif}` : '', r.payoutAccount ? `proceeds to a/c ${r.payoutAccount}` : ''].filter(Boolean).join(' · '); if (extra) setV('f_notes', extra); }
      out.innerHTML = got.length ? `✅ Found: ${esc(got.join(' · '))}. <b>Please check the fields before saving.</b>` :
        '⚠️ Could not read FD details from this file. The file will still be saved with the FD; fill the fields by hand.';
      if (bankMissing) out.innerHTML += '<div class="warn-t small mt">Bank / institution left blank: the page names a bank only as the bank or branch the money moves through, not as the company the deposit is with. Type the company on the receipt rather than accepting that bank.</div>';
      // 6.81: a partly-read receipt still adds the FD. Say plainly which fields it could not read, so he fills them by
      // hand - never guess them, never block the add on them.
      const notRead = [];
      if (!r.bank) notRead.push(bi('institution', 'बैंक/कंपनी'));
      if (!(r.principal > 0)) notRead.push(bi('principal', 'मूलधन'));
      if (!(r.tenureMonths || r.tenureDays) && !r.tenurePrinted) notRead.push(bi('tenure', 'अवधि'));
      if (!(r.rate > 0)) notRead.push(bi('rate', 'ब्याज दर'));
      if (!r.startDate) notRead.push(bi('deposit date', 'जमा तारीख'));
      if (!r.maturityDate) notRead.push(bi('maturity date', 'मैच्योरिटी तारीख'));
      if (!r.fdNo) notRead.push(bi('deposit number', 'जमा संख्या'));
      if (notRead.length) out.innerHTML += '<div class="warn-t small mt">' + bi('Not read: ' + notRead.join(', ') + '. Fill them by hand if you have them - the FD can be saved without them.', 'नहीं पढ़ा: ' + notRead.join(', ') + '। अगर आपके पास हैं तो हाथ से भर दें - इनके बिना भी FD सहेजी जा सकती है।') + '</div>';
      out.innerHTML += `<details class="mt"><summary>Text read from the file</summary><div class="pre small">${esc(text.slice(0, 3000))}</div></details>`;
      // 2.8.2: the holder name on the receipt picks the person (fuzzy, OCR slips tolerated); unsure -> ask
      if (r.holder) { setV('f_holder', r.holder); if (st.matchHolder) st.matchHolder(r.holder, true); }
      // 6.84: the moment the scan has filled the form, check whether this FD is already in the app
      st.scanned = true;
      if (typeof fdLiveDup === 'function') fdLiveDup(body, h, st.isNew !== false, st);
      drawDocs();
    }).catch(e => { out.textContent = `⚠️ ${(typeof ocrErrText === 'function' ? ocrErrText(e) : e.message)} · the file will still be saved with the FD.`; drawDocs(); });
  }
  function drawDocs() {
    const box = $('#fd_docs', body); if (!box) return;
    const pend = st.files.map(f => { return `<div class="doc"><div class="doc-ic">${(/pdf/i.test(f.type) ? '📄' : '🖼️')}</div><div class="grow"><div class="li-title">${esc(f.name || 'scan')}</div><div class="li-sub">will be saved with this FD</div></div></div>`; }).join('');
    if (!window.Vault) { box.innerHTML = pend; return; }
    Vault.listDocs().then(l => {
      const mine = l.filter(d => { return d.holdingId === h.id || (d.linkedHoldingIds || []).indexOf(h.id) >= 0; });
      box.innerHTML = mine.map(d => { return `<div class="doc"><div class="doc-ic">${(/pdf/i.test(d.type) ? '📄' : '🖼️')}</div><div class="grow"><div class="li-title">${esc(d.name)}</div><div class="li-sub">${(d.kind === 'renewal' ? 'renewal copy · ' : '')}saved · ${fmtLocal(new Date(d.added))}</div></div><button type="button" class="btn sm ghost" data-fdv="${esc(d.id)}">View</button></div>`; }).join('') + pend;
      $$('[data-fdv]', box).forEach(b => { b.onclick = () => { viewDoc(b.getAttribute('data-fdv')); }; });
    }).catch(() => { box.innerHTML = pend; });
  }
  st.handle = handle;
  $('#fd_pick', body).onclick = () => { $('#fd_file', body).click(); };
  $('#fd_camb', body).onclick = () => { $('#fd_cam', body).click(); };
  ['fd_file', 'fd_cam'].forEach(id => { $(`#${id}`, body).onchange = e => { handle((e.target.files || [])[0]); e.target.value = ''; }; });
  // maturity date <-> tenure
  const md = $('#f_mdate', body);
  if (md) md.addEventListener('change', () => {
    const a = C.parseDate($('#f_start', body).value);
    const b = C.parseDate(md.value);
    if (a && b && b > a) { const t = tenureBetween(a, b); $('#f_tm', body).value = t.m; $('#f_td', body).value = t.d; $('#f_tm', body).dispatchEvent(new Event('input', { bubbles: true })); }
  });
  // calendar buttons when editing an existing FD
  const cg = $('#fd_gcal', body); if (cg) cg.onclick = () => { const u = fdGcalUrl(h); if (u) window.open(u, '_blank', 'noopener'); else toast('Save the FD with dates first'); };
  const ci = $('#fd_ics', body); if (ci) ci.onclick = () => { exportFdIcs([h]); };
  drawDocs();
}
// ---------------- 2.8.2: FD holder (person) + folder ----------------
function fdFolderFor(pid) {
  const fs = personFolders(pid);
  return fs.filter(m => { return m.kind === 'fd' && !m.notTrading; })[0] || fs.filter(m => { return /\b(fd|fds|fixed|bank|banks)\b/i.test(m.name) || /^bank\s*\/\s*fd$/i.test(m.broker || ''); })[0] || null;
}
function ensureFdFolder(pid) {
  const f = fdFolderFor(pid);if (f) return f.id;
  const p = person(pid);
  const used = {};
  S.members.forEach(o => { used[o.color] = 1; });
  const m = { id: C.uid(), name: p.name + ' · FD', relation: p.relation || '', color: Charts.PALETTE.filter(c => { return !used[c]; })[0] || '#95a5a6', personId: p.id, kind: 'fd', broker: 'Bank/FD', fromName: p.name };
  S.members.push(m);return m.id;
}
function addPersonAlias(pid, name) {
  const p = person(pid); if (!p || !name) return;
  const k = C.personKey(name); if (!k || C.personKey(p.name) === k) return;
  p.aliases = p.aliases || []; if (!p.aliases.some(a => { return C.personKey(a) === k; })) p.aliases.push(titleCase(name));
}
function personOptions(sel) {
  return (S.persons || []).map(p => { return `<option value="${esc(p.id)}"${(p.id === sel ? ' selected' : '')}>${esc(p.name)}${(p.entity && p.entity !== 'Individual' ? ` (${esc(p.entity)})` : '')}</option>`; }).join('') + '<option value="__new">+ New person…</option>';
}
function fdFolderOptions(pid, sel, keep) {
  const fs = personFolders(pid);
  const ff = fdFolderFor(pid);
  if (!keep || !fs.some(m => { return m.id === sel; })) sel = ff ? ff.id : '__newfd';
  const p = person(pid);
  return fs.map(m => { return `<option value="${esc(m.id)}"${(m.id === sel ? ' selected' : '')}>${esc(m.name)}${(m === ff ? ' (FDs)' : '')}</option>`; }).join('') +
    (ff ? '' : `<option value="__newfd"${(sel === '__newfd' ? ' selected' : '')}>New folder “${esc(p ? p.name : '')} · FD”</option>`);
}
function fdHolderHtml(h, isNew) {
  const m = member(h.memberId);
  const pid = (m && m.personId) || ((S.persons || [])[0] || {}).id;
  return `<div class="grid2">${fld('Holder (person)', `<select id="f_person">${personOptions(pid)}</select>`)}${fld('Folder', `<select id="f_member">${fdFolderOptions(pid, h.memberId, !isNew || !!h.renewedFrom)}</select>`)}</div>${fld('Name on receipt', inp('f_holder', h.holderName || '', 'text', 'autocapitalize="characters" autocomplete="off" placeholder="as printed on the FD (optional)"'))}<div id="f_hmatch"></div>`;
}
function bindFdHolder(body, h, st) {
  const ps = $('#f_person', body);
  const fs = $('#f_member', body);
  const hn = $('#f_holder', body);
  const box = $('#f_hmatch', body);
  let last = ps.value;
  function setPerson(pid, keep) {
    ps.innerHTML = personOptions(pid); ps.value = pid; last = pid;
    fs.innerHTML = fdFolderOptions(pid, fs.value, keep);
  }
  function newPerson(name) {
    personForm(null, p => { setPerson(p.id); box.innerHTML = `<div class="hint">✅ New person <b>${esc(p.name)}</b>: the FD goes in their FD folder.</div>`; }, name ? titleCase(name) : '');
  }
  ps.onchange = () => {
    if (ps.value === '__new') { ps.value = last; newPerson(hn.value.trim()); return; }
    setPerson(ps.value); st.aliasFor = ''; box.innerHTML = '';
  };
  // name on the receipt -> person. Confident: switch (unless this is a renewal of an FD already filed). Unsure: ask.
  st.matchHolder = (name, fromScan) => {
    name = String(name || '').trim();if (!name) { box.innerHTML = ''; return; }
    const res = FdGroup.matchPerson(name, S.persons || []);
    const cur = person(ps.value);
    if (res.confident) {
      const exact = C.personKey(res.person.name) === C.personKey(name);
      if (!cur || cur.id !== res.person.id) {
        if (h.renewedFrom && cur) { box.innerHTML = `<div class="card soft hint mt">⚠️ Name on the advice looks like <b>${esc(res.person.name)}</b>, the earlier FD is filed under <b>${esc(cur.name)}</b>. <button type="button" class="btn sm" id="hm_sw">Use ${esc(res.person.name)}</button></div>`; $('#hm_sw', box).onclick = () => { setPerson(res.person.id); box.innerHTML = ''; }; return; }
        setPerson(res.person.id);
      }
      box.innerHTML = `<div class="hint">✅ Holder: <b>${esc(res.person.name)}</b>${(exact ? '' : ` (read as “${esc(name)}”)`)}</div>`;
      return;
    }
    const cands = res.candidates.filter(c => { return c.score >= 0.5; }).slice(0, 3);
    box.innerHTML = `<div class="card soft mt fd-hask"><b>Who is “${esc(name)}”?</b><div class="hint">No sure match among your persons. Pick the holder or add a new person.</div><div class="row wrap gap mt">${cands.map(c => { return `<button type="button" class="btn sm ghost" data-hpick="${esc(c.person.id)}">${esc(c.person.name)}</button>`; }).join('')}<button type="button" class="btn sm" id="hm_new">+ New person “${esc(titleCase(name))}”</button>${(cur ? `<button type="button" class="btn sm ghost" id="hm_keep">Keep ${esc(cur.name)}</button>` : '')}</div></div>`;
    $$('[data-hpick]', box).forEach(b => { b.onclick = () => { const pid = b.getAttribute('data-hpick'); setPerson(pid); st.aliasFor = pid; box.innerHTML = `<div class="hint">✅ Holder: <b>${esc(person(pid).name)}</b> · “${esc(name)}” will be remembered for this person.</div>`; }; });
    $('#hm_new', box).onclick = () => { newPerson(name); };
    const kp = $('#hm_keep', box);if (kp) kp.onclick = () => { st.aliasFor = ''; box.innerHTML = ''; };
    if (fromScan) toast('Check the FD holder');
  };
  hn.addEventListener('change', () => { st.matchHolder(hn.value, false); });
}
function saveFdDocs(h, files) {
  if (!files || !files.length || !window.Vault) return Promise.resolve();
  const m = member(h.memberId);
  const pid = m && m.personId;
  Vault.persist();
  const ren = !!h.renewedFrom;
  const ids = [];
  const base = ((ren ? 'FD renewal ' : 'FD ') + (h.bank || '') + ' ' + (h.fdNo || '') + ' ' + (h.startDate || '')).replace(/\s+/g, ' ').trim();
  return files.reduce((ch, f, i) => {
    return ch.then(() => {
      const ext = (/pdf/i.test(f.type) ? '.pdf' : ((f.name || '').match(/\.\w+$/) || ['.jpg'])[0]);
      const id = `d_${C.uid()}`;
      const doc = { id: id, personId: pid || '', holdingId: h.id, folder: 'FD receipts', name: base + (files.length > 1 ? ' (' + (i + 1) + ')' : '') + ext, type: f.type || 'application/octet-stream', size: f.size, added: Date.now(), blob: f };
      if (ren) { doc.kind = 'renewal'; doc.linkedHoldingIds = [h.renewedFrom, h.id]; }
      return Vault.putDoc(doc).then(() => { ids.push(id); });
    });
  }, Promise.resolve()).then(() => {
    if (ren) { linkRenewalDocs(h.id, ids); toast('Renewal copy saved with the old and the new FD (Documents › FD receipts)'); }
    else toast('FD receipt saved in Documents › FD receipts');
    return ids;
  }).catch(e => { toast(`Could not save receipt: ${e.message}`); });
}
