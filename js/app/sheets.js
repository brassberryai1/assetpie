/* MarketPulse Pro · picker, bottom sheets / dialogs, back button and exit handling
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// ---------------- modal picker (bottom sheet on phones, dialog on desktop) ----------------
// 6.25: locking the page for a sheet used to be `body { overflow: hidden }`, and in Chrome that removes the document's
// scroll box, so the page jumped to the top the moment a sheet opened - which is what he saw when he tapped share and
// came back, and on every other sheet. The page is now pinned where it is (body fixed at minus the current offset) and
// put back when the last sheet closes, so nothing moves behind the sheet and nothing moves after it.
var lockY = 0, lockOn = false;
function pageLocked() { return lockOn; }
function syncBodyLock() {
  var want = sheetStack.length > 0;
  if (want && !lockOn) {
    lockY = Math.round(window.scrollY);
    document.documentElement.style.setProperty('--sheet-lock-top', (-lockY) + 'px');
    document.body.classList.add('has-sheet');
    lockOn = true;
  } else if (!want && lockOn) {
    document.body.classList.remove('has-sheet');
    document.documentElement.style.setProperty('--sheet-lock-top', '0px');
    lockOn = false;
    void document.body.offsetHeight; // let the page have its height back before the position is put back
    window.scrollTo(0, lockY);
    if (typeof scrollRestoreTo === 'function') scrollRestoreTo(lockY);
  }
}
function picker(title, options, cb) {
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><div class="sheet-grab"></div><h3>${esc(title)}</h3><div class="opts">${options.map((o, i) => {
  return `<button type="button" class="opt${(o.on ? ' on' : '')}${(o.indent ? ' indent' : '')}" data-i="${i}">${(o.dot ? `<i class="dot" style="background:${esc(o.dot)}"></i>` : '')}<span class="grow">${esc(o.label)}${(o.sub ? `<small>${esc(o.sub)}</small>` : '')}</span>${(o.on ? '<span class="tick">✓</span>' : '')}</button>`;
}).join('')}</div></div>`;
  document.body.appendChild(bg);
  const entry = { modal: true, close: () => { bg.remove(); syncBodyLock(); } };
  sheetStack.push(entry); syncBodyLock();
  function close() { const i = sheetStack.indexOf(entry); if (i >= 0) sheetStack.splice(i, 1); bg.remove(); syncBodyLock(); }
  bg.onclick = e => { if (e.target === bg) close(); };
  $$('.opt', bg).forEach(b => { b.onclick = () => { close(); cb(options[+b.getAttribute('data-i')].value); }; });
}
function confirmBox(msg, cb) { picker(msg, [{ label: 'Yes, continue', value: true }, { label: 'Cancel', value: false }], v => { if (v) cb(); }); }

// ---------------- sheets: bottom sheets on phones, centred dialogs / panels on desktop ----------------
// opts.size: 'form' (narrow dialog) | 'wide' (detail panel, default)
function openSheet(title, buildFn, actionsHtml, opts) {
  opts = opts || {};
  // 2.16.4: close the keyboard / autofill bar left open by the previous sheet's text box (it covered the Apply button)
  try { const ae = document.activeElement; if (ae && ae !== document.body && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) ae.blur(); } catch (e) { }
  const wrap = document.createElement('div');wrap.className = `sheet-wrap sz-${(opts.size || 'wide')}`;
  wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="sheet-grab"></div><div class="sheet-head"><div class="t">${esc(title)}</div>${(actionsHtml || '')}<button class="back-btn" type="button" aria-label="Close">✕</button></div><div class="sheet-body"></div></div>`;
  $('#sheets').appendChild(wrap);
  const el = $('.sheet', wrap);
  const entry = { el: el, close: () => { wrap.classList.add('closing'); setTimeout(() => { wrap.remove(); }, 170); } };
  sheetStack.push(entry);syncBodyLock();
  $('.back-btn', el).onclick = () => { closeEntry(entry); };
  wrap.addEventListener('click', e => { if (e.target === wrap) closeEntry(entry); });
  let y0 = null;
  const head = $('.sheet-head', el);
  const grab = $('.sheet-grab', el);
  [head, grab].forEach(h => {
    h.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; }, { passive: true });
    h.addEventListener('touchmove', e => { if (y0 === null) return; const d = e.touches[0].clientY - y0; if (d > 0) el.style.transform = `translateY(${d}px)`; }, { passive: true });
    h.addEventListener('touchend', e => { if (y0 === null) return; const d = (e.changedTouches[0] || {}).clientY - y0; y0 = null; el.style.transform = ''; if (d > 90) closeEntry(entry); });
  });
  entry.body = $('.sheet-body', el);
  buildFn(entry.body, entry);
  return entry;
}
// 2.16.4: keep sheet buttons above the on-screen keyboard and its suggestion bar
((() => {
  const vv = window.visualViewport; if (!vv) return;
  // 7.96: the sheet is sized and placed from the visible area itself, not from a keyboard height guessed out of
  // innerHeight minus the visual viewport. On his phone the keyboard opened, Chrome scrolled the visual viewport to
  // reach the search box, and the guess came out larger than the visible area - so the sheet was pushed up out of
  // sight and the space above the keyboard was blank. --vvh is how tall the visible area is and --vvtop where it
  // starts; the stylesheet pins .sheet-wrap to both, so a sheet is always the space between the top of the screen and
  // the keyboard, and its body scrolls inside that.
  // 7.99: the wrap must not follow the visual viewport while a finger is scrolling. --vvtop came straight from
  // vv.offsetTop, and visualViewport fires scroll as the page moves, so every scroll nudged the sheet up under his
  // thumb - "scrolling me fir se up ja raha hai". Now:
  //  - the offset is applied ONLY while a keyboard is actually open (kb > 40). With no keyboard the wrap sits at the
  //    top of the screen whatever the page does underneath it;
  //  - no update is applied during a touch gesture at all; the position is settled shortly after the finger lifts.
  let touching = false, settle = null;
  const onDown = () => { touching = true; if (settle) { clearTimeout(settle); settle = null; } };
  const onUp = () => { touching = false; if (settle) clearTimeout(settle); settle = setTimeout(upd, 160); };
  document.addEventListener('touchstart', onDown, { passive: true, capture: true });
  document.addEventListener('touchend', onUp, { passive: true, capture: true });
  document.addEventListener('touchcancel', onUp, { passive: true, capture: true });
  // 7.102: writing those three properties on every scroll frame re-styles the fixed sheet wrap even when nothing has
  // changed, which on a desktop window shows up as a flicker. The values are compared first, so a scroll that does not
  // move the visible area - every scroll on a desktop, where the keyboard never opens - does no work at all.
  let lastKb = -1, lastH = -1, lastTop = -1;
  function upd() {
    if (touching) return;
    const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    const open = kb > 40;
    const kbv = open ? kb : 0;
    const hv = Math.round(vv.height);
    const tv = open ? Math.round(vv.offsetTop) : 0;
    if (kbv === lastKb && hv === lastH && tv === lastTop) return;
    lastKb = kbv; lastH = hv; lastTop = tv;
    const rs = document.documentElement.style;
    rs.setProperty('--kb', kbv + 'px');
    rs.setProperty('--vvh', hv + 'px');
    rs.setProperty('--vvtop', tv + 'px');
  }
  vv.addEventListener('resize', upd); vv.addEventListener('scroll', upd); upd();
}))();
// 2.17.2: a text box that keeps focus after its sheet closes leaves Samsung's autofill bar (saved names such as
// "IFA Planet") over the bottom menu; drop that focus when a sheet closes or when you tap outside any text box
function dropFocus() { try { const ae = document.activeElement; if (ae && ae !== document.body && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) ae.blur(); } catch (e) { } }
document.addEventListener('touchstart', e => { const t = e.target; if (t && t.closest && !t.closest('input,textarea,select,label,[contenteditable]')) dropFocus(); }, { passive: true, capture: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) dropFocus(); });
function closeEntry(entry) {
  const i = sheetStack.indexOf(entry); if (i < 0) return;
  dropFocus();
  sheetStack.splice(i, 1); entry.close(); syncBodyLock(); if (entry.onClose) entry.onClose();
}
function closeTop() {
  const e = sheetStack.pop();
  dropFocus();
  if (e) { e.close(); syncBodyLock(); if (e.onClose) e.onClose(); return true; }
  return false;
}
// Called by native back button. Return true when handled.
// Back closes popups and returns through screens; from Home it asks before exiting.
function backMode() { return 'none'; }
var exitAsking = false, nativeExitUntil = 0;
// Clear two-button Yes / No dialog. Tapping outside or pressing back = No.
function yesNo(title, msg, yesLabel, noLabel, cb) {
  const bg = document.createElement('div'); bg.className = 'modal-bg yn-bg';
  bg.innerHTML = `<div class="modal yn" role="alertdialog" aria-modal="true" aria-labelledby="ynT"><img class="yn-ic" src="icons/icon-192.png" alt=""><h3 id="ynT">${esc(title)}</h3>${(msg ? `<p class="muted">${esc(msg)}</p>` : '')}<div class="yn-btns"><button type="button" class="btn ghost" data-yn="0">${esc(noLabel || 'No')}</button><button type="button" class="btn danger" data-yn="1">${esc(yesLabel || 'Yes')}</button></div></div>`;
  document.body.appendChild(bg);
  let done = false;
  const entry = { modal: true, close: () => { bg.remove(); syncBodyLock(); }, onClose: () => { finish(false, true); } };
  function finish(v, viaBack) {
    if (done) return; done = true;
    if (!viaBack) { const i = sheetStack.indexOf(entry); if (i >= 0) sheetStack.splice(i, 1); bg.remove(); syncBodyLock(); }
    cb(v);
  }
  sheetStack.push(entry); syncBodyLock();
  bg.onclick = e => { if (e.target === bg) finish(false); };
  $$('[data-yn]', bg).forEach(b => { b.onclick = () => { finish(b.getAttribute('data-yn') === '1'); }; });
  const no = $('[data-yn="0"]', bg); if (no) try { no.focus(); } catch (e) { }
}
function askExit() {
  yesNo('Exit app?', `Do you want to exit ${APP_NAME}?`, 'Exit', 'Stay', yes => {
    if (yes) doExit();
    else syncBackGuard();
  });
}
function doExit() {
  if (NATIVE_BACK) {
    if (Bridge.exitApp) { Bridge.exitApp(); return; }
    nativeExitUntil = Date.now() + 3000; return;
  }
  // web / installed PWA: drop guard entries, then leave directly.
  flushUi();
  exitArmedUntil = Date.now() + 4000; allowUnload = true;
  const depth = backGuard ? Math.max(1, guardDepth) : 0;
  backGuard = false; guardDepth = 0;
  try { if (depth) { ignorePop++; history.go(-depth); } } catch (e) { }
  setTimeout(() => {
    try { history.back(); } catch (e) { }
    try { window.close(); } catch (e) { }
    setTimeout(() => {
      if (!document.hidden) {
        try { location.replace('about:blank'); } catch (e) { }
      }
    }, 350);
  }, 80);
}
function atHomeScreen() {
  return !sheetStack.length && !document.body.classList.contains('drawer-open') && !(isScoped() && (tab === 'dashboard' || tab === 'holdings' || tab === 'stocks' || tab === 'mfs' || tab === 'fds' || tab === 'reports' || tab === 'analysis')) && tab === 'dashboard';
}
// there is always something for back to do inside the app: at worst, show the exit question
function canGoBack() { return true; }
// 6.13: on Home the first back press only warns; the second within ~2.6 s asks. One back never leaves the app.
var homeExitArmUntil = 0;
window.__onBack = () => {
  if (appLocked) return true; // the lock screen cannot be dismissed with back
  if ($('#overflowMenu') && !$('#overflowMenu').hidden) { closeOverflowMenu(true); return true; }
  if (document.body.classList.contains('fab-open')) { fabOpen(false); return true; }
  if (sheetStack.length) { closeTop(); return true; }
  if (document.body.classList.contains('drawer-open')) { closeDrawer(); return true; }
  if (isScoped() && (tab === 'dashboard' || tab === 'holdings' || tab === 'stocks' || tab === 'mfs' || tab === 'fds' || tab === 'reports' || tab === 'analysis')) { setScope('', ''); return true; }
  // 6.13: in-screen views step back inside their own screen first (scan result > scan list, breadth list > breadth)
  if (tab === 'scans' && window.SCN && SCN.sel) { SCN.sel = ''; render(true); return true; }
  if (tab === 'breadth' && window.SCN && SCN.brSel) { SCN.brSel = ''; render(true); return true; }
  // 7.32: on Live calls, back from the World list goes to the Indian list first, never out to another screen
  if (tab === 'calls' && typeof CALLS !== 'undefined' && CALLS.market === 'world') { CALLS.market = 'india'; render(); return true; }
  if (tab !== 'dashboard') {
    let prev = tabHist.pop(); while (prev && prev === tab) prev = tabHist.pop();
    setTab(prev || 'dashboard', true); return true;
  }
  if (NATIVE_BACK && Date.now() < nativeExitUntil) return false;
  if (Date.now() < homeExitArmUntil) { homeExitArmUntil = 0; askExit(); return true; }
  homeExitArmUntil = Date.now() + 2600; toast('Press back again to exit'); return true;
};
// Web / installed PWA: the phone's back button walks browser history. Keep exactly one "guard" entry
// while there is somewhere to go back to inside the app, so back never leaves the app by accident;
// on the Home dashboard the guard is removed and one back press exits.
var NATIVE_BACK = !!(Bridge && Bridge.httpGet), backGuard = false, ignorePop = 0, exitArmedUntil = 0;
// v2.5: Chrome skips history entries pushed without a user gesture when the user presses back, so the start-up guard
// can be skipped and back would leave the app without asking. Track whether the guard was pushed with a user
// activation; if not, push one more on the first real tap / key press (guardDepth counts our entries).
var guardDepth = 0, guardActivated = false, allowUnload = false;
function hasActivation() { const ua = navigator.userActivation; return ua ? !!ua.isActive : true; }
function syncBackGuard(fromGesture) {
  if (NATIVE_BACK || !window.history || !history.pushState || !S) return;
  const want = canGoBack() && Date.now() > exitArmedUntil;
  if (want && (!backGuard || (fromGesture && !guardActivated && hasActivation()))) {
    try { history.pushState({ fpGuard: 1 }, ''); backGuard = true; guardDepth++; guardActivated = hasActivation(); } catch (e) { }
  }
  else if (!want && backGuard) { backGuard = false; guardDepth = 0; ignorePop++; history.back(); }
}
var bgT; function syncBackGuardSoon() { clearTimeout(bgT); bgT = setTimeout(syncBackGuard, 30); }
function setupBack() {
  if (NATIVE_BACK || !window.history || !history.pushState) return;
  window.addEventListener('popstate', () => {
    if (ignorePop) { ignorePop--; return; }
    guardDepth = Math.max(0, guardDepth - 1); backGuard = guardDepth > 0; if (!backGuard) guardActivated = false;
    if (Date.now() < exitArmedUntil) return; // leaving after confirmed exit
    if (appLocked) { setTimeout(syncBackGuard, 80); return; }
    window.__onBack(); syncBackGuard(); // 6.13: __onBack handles Home too (first press warns, second asks)
  });
  // popups, drawer and dialogs open / close through many paths: watch the DOM instead of patching each one
  if (window.MutationObserver) {
    const mo = new MutationObserver(syncBackGuardSoon);
    mo.observe(document.body, { childList: true, attributes: true, attributeFilter: ['class'] });
    const sh = $('#sheets'); if (sh) mo.observe(sh, { childList: true });
  }
  // Chrome / Android skip history entries added before the user has touched the page, so a guard pushed at
  // start-up may not catch the first back press. Re-arm it on every touch / key press (cheap: no-op when present).
  // touchend / click / keydown carry a user activation (pointerdown on touch screens does not)
  ['pointerdown', 'touchstart', 'touchend', 'pointerup', 'click', 'keydown'].forEach(ev => {
    document.addEventListener(ev, () => { if (!backGuard || !guardActivated) syncBackGuard(true); }, { capture: true, passive: true });
  });
  syncBackGuard();
}

function openHolding(id) {
  const h = S.holdings.filter(x => { return x.id === id; })[0];
  if (!h) return;
  if (C.soldOut(h)) { if (h.type === 'stock') openStockDetail(h); else openMfDetail(h); } // 4.01: sold in full, no group sheet
  else if (h.type === 'stock' || h.type === 'mf') openStockSheet(h.id);
  else openForm(h.type, h);
}

