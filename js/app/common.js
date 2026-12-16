/* MarketPulse Pro · small helpers shared by several screens (form fields, MF star badges, suggestion badges)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// 6.17: the language for the lines the app writes in Hindi or English (the one-line meaning under each scan, the
// price-age words, the movers strip). 'hi' = proper Hindi in Devanagari, 'en' = English. Never Roman-script Hindi.
// 6.35: English unless he has actually chosen Hindi. Until 6.34 an unset value counted as Hindi, so every device that
// never opened Settings > Language rendered those lines in Devanagari inside an otherwise English app.
function appLang() { return S && S.settings && S.settings.lang === 'hi' ? 'hi' : 'en'; }
// 6.19: two-word strings for the price lines, in the app's own language setting (never Roman-script Hindi)
function bi(en, hi) { return appLang() === 'hi' ? hi : en; }
function setAppLang(l) { S.settings.lang = (l === 'en' ? 'en' : 'hi'); saveUi(); }
function mfRatingOf(h) {
  const m = CACHE.mfr || {};
  const r = h && h.schemeCode ? m[`h${h.schemeCode}`] : null;
  return r && m[r] ? m[r] : null;
}
function starsHtml(v, sm) {
  const lbl = `Rated ${v} of 5 stars`;
  let x = `<span class="mf-stars${(sm ? ' sm' : '')}" role="img" aria-label="${lbl}" title="${lbl}">`;
  for (let i = 1; i <= 5; i++) x += `<i class="st ${(v >= i ? 'f' : (v >= i - 0.5 ? 'h' : 'e'))}" aria-hidden="true">★</i>`;
  return x + '</span>';
}
function mfStarBadge(h) {
  const r = mfRatingOf(h); if (!r || r.stars === null || r.stars === undefined) return '';
  return ` ${starsHtml(r.stars, true)}${(r.switchHint ? ' <span class="badge neg mf-switch" title="Bottom of its category on past returns: consider switching">Switch?</span>' : '')}`;
}

// ---------------- 2.20.0: Suggestions (only on request; rule-based, not advice) ----------------
var STSUG = {};
function verdictBadge(v) { return `<span class="badge ${(v === 'Hold' ? 'pos' : v === 'Review' ? 'neg' : 'warn')}">${esc(v)}</span>`; }
function adviceHtml(a) {
  let x = `<div class="row gap wrap" style="align-items:center">${verdictBadge(a.verdict)}<b>${esc(a.why)}</b></div><ul class="sug-pts">${a.points.map(p => { return `<li>${esc(p)}</li>`; }).join('')}</ul>`;
  // 6.13: a one-day breakout inside a longer downtrend confused users ("Review" next to "Volume breakout")
  if (a.bull > 0 && a.verdict !== 'Hold') x += '<p class="hint" style="margin:2px 0 0">Note: a fresh one-day signal (like a volume breakout) can appear inside a longer downtrend. The verdict looks at weeks to months (the averages); patterns look at the last few days.</p>';
  return x;
}
function stockSugHtml(ys) {
  const st = STSUG[ys];
  let x = '<div class="card st-sug"><h3>💡 Suggestions <span class="muted small">rule-based trend check</span></h3>';
  if (!st) x += '<p class="hint">Press to fetch the latest daily chart and summarise the trend: 50 / 200-day averages, 52-week position and any chart pattern.</p>';
  else if (st.loading) x += '<p class="hint">⏳ Fetching the latest daily chart…</p>';
  else if (st.err) x += `<p class="hint warn-t">Could not load the chart (${esc(st.err)}).</p>`;
  else x += adviceHtml(st.a);
  return x + '<button type="button" class="btn sm ghost" id="stSugBtn"' + (st && st.loading ? ' disabled' : '') + '>' + (st && st.a ? '⟳ Check again' : '💡 Suggestions') + '</button><p class="hint" style="margin:6px 0 0">Hold = uptrend above rising averages · Watch = mixed · Review = downtrend or a bearish breakdown. Rule-based on Yahoo daily data, not investment advice.</p></div>';
}

// ---------------- add / edit forms ----------------
// 2.14.6: SGBs and bonds have their own forms ('Add SGB' / 'Add bond'); 'gold' is physical / digital gold, ETFs etc.
var OTHER_TYPES = [['ppf', 'PPF'], ['epf', 'EPF'], ['nps', 'NPS'], ['gold', 'Gold'], ['realestate', 'Real estate'], ['crypto', 'Crypto'], ['other', 'Other']];

function memberOptions(sel) {
  let out = '';
  const done = {};
  (S.persons || []).forEach(p => {
    const fs = personFolders(p.id); if (!fs.length) return;
    out += `<optgroup label="${esc(p.name)}">${fs.map(m => { done[m.id] = 1; return `<option value="${esc(m.id)}"${(m.id === sel ? ' selected' : '')}>${esc(m.name)}</option>`; }).join('')}</optgroup>`;
  });
  S.members.forEach(m => { if (!done[m.id]) out += `<option value="${esc(m.id)}"${(m.id === sel ? ' selected' : '')}>${esc(m.name)}</option>`; });
  return out;
}
function fld(label, inner) { return `<div class="field"><label>${label}</label>${inner}</div>`; }
function inp(id, val, type, extra) { return `<input id="${id}" type="${(type || 'text')}" value="${esc(val === undefined || val === null ? '' : val)}" ${(extra || '')}>`; }

function bindSearch(body, searchFn, pickFn) {
  const input = $('#f_search', body);
  const out = $('#f_results', body);
  var t;
  let seq = 0;
  let lastNote = '';
  let lastKeep = false;
  // 6.31: searchFn may paint twice - push(items, note) shows what one source already has while a slower source is
  // still answering, and the promise's own result replaces it. A slow source never holds back a fast one.
  function paint(items, note, keepEmpty) {
    // 6.33: a source note never sits on top of "No results", but a status note ("refreshing the list now") may:
    // the caller says which it is with keepEmpty, so the two can never be confused
    if (!items || !items.length) { out.innerHTML = ((note && keepEmpty) ? `<div class="hint" style="padding:4px 8px">${esc(note)}</div>` : '') + '<div class="hint" style="padding:8px">No results</div>'; return; }
    out.innerHTML = (note ? `<div class="hint" style="padding:4px 8px">${esc(note)}</div>` : '') +
      `<div class="results">${items.map((it, i) => { return `<button type="button" data-i="${i}">${esc(it.title)}<small>${esc(it.sub)}</small></button>`; }).join('')}</div>`;
    $$('button', out).forEach(b => { b.onclick = () => { pickFn(items[+b.getAttribute('data-i')].data); out.innerHTML = ''; input.value = ''; }; });
  }
  input.oninput = () => {
    clearTimeout(t);
    const q = input.value.trim();
    if (q.length < 2) { out.innerHTML = ''; return; }
    t = setTimeout(() => {
      const my = ++seq;
      lastNote = ''; // 6.31: a note belongs to one search, never to the next one
      lastKeep = false;
      out.innerHTML = '<div class="hint" style="padding:8px">Searching…</div>';
      const push = (items, note, keepEmpty) => { if (my !== seq) return; if (note) { lastNote = note; lastKeep = !!keepEmpty; } paint(items, lastNote, lastKeep); };
      let r;
      try { r = searchFn(q, push); } catch (e) { if (my === seq) out.innerHTML = `<div class="hint loss" style="padding:8px">Search failed: ${esc(e.message)}</div>`; return; }
      if (!r || !r.then) return;
      r.then(items => { push(items); }).catch(e => { if (my === seq) out.innerHTML = `<div class="hint loss" style="padding:8px">Search failed: ${esc(e.message)}</div>`; });
    }, 350);
  };
}

function readAsArrayBuffer(f) { return new Promise(function (res, rej) { const r = new FileReader(); r.onload = () => { res(r.result); }; r.onerror = () => { rej(r.error); }; r.readAsArrayBuffer(f); }); }
function readAsText(f) { return new Promise(function (res, rej) { const r = new FileReader(); r.onload = () => { res(r.result); }; r.onerror = () => { rej(r.error); }; r.readAsText(f); }); }
function fmtLocal(d) { return d ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'; }


// =====================================================================
// v2.3: "whose holdings and where" step for imports, brokers & banks
// =====================================================================
function titleCase(s) { return String(s || '').toLowerCase().replace(/\b[a-z]/g, c => { return c.toUpperCase(); }).replace(/\bHuf\b/g, 'HUF'); }

// =====================================================================
// 4.01: standing UI helpers (CLAUDE.md › UI rules): "new" dots, closed blocks, compact holdings boxes
// =====================================================================
// New dot: each release lists its new item ids here. A dot shows on the item until it is opened or used once
// (any element with data-seen="<id>"), then never again; seen ids are kept on this device (fp_seen_new).
var NEW_THEMES = ['hwgunmetal', 'hwcarboncyan', 'hwtitanium', 'hwobsidian', 'hwbronze', 'hwgunmetalmixed', 'hwcarboncyanmixed', 'hwtitaniummixed', 'hwobsidianmixed', 'hwbronzemixed', 'embersolar', 'kyotomatcha', 'graphitelime', 'midnightemerald', 'royalplum', 'satrana', 'olivecitron', 'pulsenavy', 'pulseemerald', 'pulsemidnight', 'pulsemaroon', 'softblue', 'softcapsule', 'softslate', 'glasslayer', 'glasscapsule', 'glassclay', 'glassboard', 'planner10', 'vision11', 'earth12', 'fireglass13']; // 6.24: the New group holds only the themes from the last two rounds (his instruction, 10 Dec 7:37am)
var NEW_IDS = NEW_THEMES.map(t => { return `th-${t}`; }).concat(['carved', 'buy', 'sell', 'fdearly', 'cbox', 'blk-themplus', 'blk-newthemes', 'blk-oldthemes', 'blk-allthemes', 'blk-set-look', 'blk-set-people', 'blk-set-tools', 'blk-set-data', 'blk-set-safe', 'blk-set-app', 'blk-sold', 'set-push', 's12-sort']);
// 6.24: unlisted, not deleted. The oldest flat colour-swap themes (the same layout in different hex values, which he
// called "old look" on 7 Dec) are hidden from the picker. Their CSS and their THEME_KITS / THEMES entries stay in the
// build, so any of them can come back by deleting one id here, and a phone already using one keeps it.
var THEME_HIDDEN = ['mint', 'navy', 'atom', 'carbon', 'blossom', 'cobalt', 'harbor', 'sakura', 'nordic', 'slate', 'coral', 'sage', 'vcream', 'terminal', 'forest', 'ledger'];
var SEEN_KEY = 'fp_seen_new';
function seenNew() { try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || {}; } catch (e) { return {}; } }
function newDot(id) { return NEW_IDS.indexOf(id) >= 0 && !seenNew()[id] ? `<i class="new-dot" data-newdot="${id}" role="img" aria-label="New" title="New"></i>` : ''; }
function markSeen(id) {
  const s = seenNew(); if (NEW_IDS.indexOf(id) < 0 || s[id]) return;
  s[id] = 1; try { localStorage.setItem(SEEN_KEY, JSON.stringify(s)); } catch (e) { }
  $$(`[data-newdot="${id}"]`).forEach(n => { n.remove(); });
}
document.addEventListener('click', e => { const n = e.target && e.target.closest && e.target.closest('[data-seen]'); if (n) markSeen(n.getAttribute('data-seen')); }, true);
// Blocks: a big collection in closed blocks that open on a tap (kept open for the rest of the session)
var blkOpen = { newthemes: true, themplus: true }; // 6.60: the two Theme Plus entries are the first thing he should see // 6.48: the nine sculpted themes start open - a closed row called "New themes" is what hid them from him
function blockHtml(id, titleHtml, inner, subHtml) {
  return `<details class="blk" data-blk="${id}"${(blkOpen[id] ? ' open' : '')}><summary data-seen="blk-${id}"><span class="blk-t">${titleHtml}${newDot(`blk-${id}`)}</span>${(subHtml ? `<small>${subHtml}</small>` : '')}</summary><div class="blk-b">${inner}</div></details>`;
}
document.addEventListener('toggle', e => { const d = e.target; if (d && d.classList && d.classList.contains('blk')) blkOpen[d.getAttribute('data-blk')] = d.open; }, true);
// Compact box: a long holdings list stays open but short (a few rows, scrolls inside); the side arrow shows all / fewer
var cboxOpen = {}, CBOX_MIN = 5;
function cboxHtml(key, inner, n, min) {
  if (n <= (min || CBOX_MIN)) return inner;
  const on = !!cboxOpen[key];
  return `<div class="cbox${(on ? ' open' : '')}" data-cbox="${esc(key)}" data-n="${n}"><div class="cbox-in">${inner}</div><button type="button" class="cbox-tg" data-seen="cbox" aria-expanded="${on}" aria-label="${(on ? 'Show fewer' : `Show all ${n}`)}"><span class="cbox-ar" aria-hidden="true">⌄</span>${newDot('cbox')}</button></div>`;
}
document.addEventListener('click', e => {
  const b = e.target && e.target.closest && e.target.closest('.cbox-tg');if (!b) return;
  e.stopPropagation();
  const box = b.parentNode;
  const on = !box.classList.contains('open');
  box.classList.toggle('open', on);cboxOpen[box.getAttribute('data-cbox')] = on;
  b.setAttribute('aria-expanded', String(on));b.setAttribute('aria-label', on ? 'Show fewer' : `Show all ${box.getAttribute('data-n')}`);
  if (!on) { $('.cbox-in', box).scrollTop = 0; box.scrollIntoView({ block: 'nearest' }); }
});
