/* MarketPulse Pro · 4.29: opening-cover picker (Settings > Look & feel > Opening cover). On demand (group 'cover').
 * The choice is kept on this device only: localStorage fp_cover = p1 | s1 | c1 | l1 | ast1 | g6..g13 | orig | r1 | v1 | v2 | m1..m3 | custom. A photo you pick yourself is
 * resized here (768x1376 portrait + 2400x1080 wide) and stored as fp_cover_p / fp_cover_w. index.html reads them
 * before the opening screen draws. Only the chosen cover's files are ever downloaded; thumbnails are ~4 KB each. */
'use strict';
const COVERS = [
  { id: 'p1', name: 'Market pulse', sub: 'Moving neon candles (video)', base: 'img/cover-royal-p1', wide: 'img/cover-royal-p1-wide' },
  // 7.05-fix5: one moving 3D cover per new theme
  // 7.47: one moving soft 3D cover per soft theme
  { id: 's1', name: 'Soft Blue', sub: 'White soft 3D tiles, blue dial, rising bars (video)', base: 'img/cover-royal-s1', wide: 'img/cover-royal-s1-wide' },
  { id: 'c1', name: 'Soft Capsule', sub: 'Grey soft 3D, liquid filling dark capsules (video)', base: 'img/cover-royal-c1', wide: 'img/cover-royal-c1-wide' },
  { id: 'l1', name: 'Soft Slate', sub: 'Grey soft 3D, slate-blue capsules rising (video)', base: 'img/cover-royal-l1', wide: 'img/cover-royal-l1-wide' },
  // 7.50: the silver astrolabe loop (his clip), slowly turning rings
  { id: 'ast1', name: 'Astrolabe', sub: 'Silver astrolabe, rings turning (video)', base: 'img/cover-royal-ast1', wide: 'img/cover-royal-ast1-wide' },
  // 7.50: one moving 3D glass cover per glass theme
  { id: 'g6', name: 'Glass Layered', sub: 'Nested glass sheets breathing on teal night (video)', base: 'img/cover-royal-g6', wide: 'img/cover-royal-g6-wide' },
  { id: 'g7', name: 'Glass Capsule', sub: 'Glass capsules sliding on charcoal (video)', base: 'img/cover-royal-g7', wide: 'img/cover-royal-g7-wide' },
  { id: 'g8', name: 'Glass Clay', sub: 'Frosted steel-blue tiles, rising bars (video)', base: 'img/cover-royal-g8', wide: 'img/cover-royal-g8-wide' },
  { id: 'g9', name: 'Glass Board', sub: 'Navy neon glass, turning mix ring (video)', base: 'img/cover-royal-g9', wide: 'img/cover-royal-g9-wide' },
  // 7.71: one moving cover per new theme (designs 10-13)
  { id: 'g10', name: 'Planner', sub: 'White planner sheet on navy-teal, orange best card (video)', base: 'img/cover-royal-g10', wide: 'img/cover-royal-g10-wide' },
  { id: 'g11', name: 'Vision', sub: 'Cream soft 3D cards and podium (video)', base: 'img/cover-royal-g11', wide: 'img/cover-royal-g11-wide' },
  { id: 'g12', name: 'Earth', sub: 'Forest green and brown, leaf tiles (video)', base: 'img/cover-royal-g12', wide: 'img/cover-royal-g12-wide' },
  { id: 'g13', name: 'Fire Glass', sub: 'Glass panels over moving flames (video)', base: 'img/cover-royal-g13', wide: 'img/cover-royal-g13-wide' },
  { id: 'orig', name: 'Glass sheet', sub: 'Glass bars on a circuit sheet', base: 'img/cover-glass', wide: 'img/cover-glass' },
  { id: 'r1', name: 'Royal original', sub: 'Gold bull and silver bear, face to face', base: 'img/cover-royal-r1', wide: 'img/cover-royal-r1-wide' },
  { id: 'v1', name: 'Gold bull', sub: 'Full bull, charging', base: 'img/cover-royal-v1', wide: 'img/cover-royal-v1-wide' },
  { id: 'v2', name: 'Bull close-up', sub: 'Gold bull face', base: 'img/cover-royal-v2', wide: 'img/cover-royal-v2-wide' },
  { id: 'm1', name: 'Chrome bull', sub: 'Polished chrome, ice blue', base: 'img/cover-royal-m1', wide: 'img/cover-royal-m1-wide' },
  { id: 'm2', name: 'Rose-gold bull', sub: 'Rose gold against platinum bear', base: 'img/cover-royal-m2', wide: 'img/cover-royal-m2-wide' },
  { id: 'm3', name: 'Bronze bull and bear', sub: 'Aged bronze, green patina', base: 'img/cover-royal-m3', wide: 'img/cover-royal-m3-wide' }
];
// 7.47: the Royal Navy, Aurora Orb and Liquid Gold covers (n1, a1, g1) are removed; a phone still set to one goes back to the default (p1)
var COVER_RETIRED = ['n1', 'a1', 'g1'];
function coverChoice() {
  try {
    const id = localStorage.getItem('fp_cover') || 'p1';
    if (COVER_RETIRED.indexOf(id) >= 0) { localStorage.removeItem('fp_cover'); return 'p1'; }
    return id;
  } catch (e) { return 'p1'; }
}
// resize a picked photo to cover-sized JPEGs. Portrait: centre crop. Wide: the photo centred (soft edges) on its own edge colour.
function coverFromPhoto(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('That file is not a picture')); };
    img.onload = () => {
      try {
        const w = img.naturalWidth, h = img.naturalHeight, mk = (cw, ch) => { const c = document.createElement('canvas'); c.width = cw; c.height = ch; return c; };
        const p = mk(768, 1376), px = p.getContext('2d'), t = 768 / 1376;
        let sw = w, sh = h; if (w / h > t) sw = h * t; else sh = w / t;
        px.drawImage(img, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, 768, 1376);
        const wd = mk(2400, 1080), wx = wd.getContext('2d');
        const edge = mk(1, 1).getContext('2d'); edge.drawImage(img, 0, 0, w, h, 0, 0, 1, 1);
        const d = edge.getImageData(0, 0, 1, 1).data; wx.fillStyle = `rgb(${(d[0] * .45) | 0},${(d[1] * .45) | 0},${(d[2] * .45) | 0})`; wx.fillRect(0, 0, 2400, 1080);
        // the centred picture is the portrait crop scaled to the wide height, faded into the fill at both sides
        const fw = Math.round(1080 * 768 / 1376), x0 = (2400 - fw) / 2, tmp = mk(fw, 1080), tx = tmp.getContext('2d');
        tx.drawImage(p, 0, 0, fw, 1080); tx.globalCompositeOperation = 'destination-in';
        const g = tx.createLinearGradient(0, 0, fw, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.12, '#000'); g.addColorStop(.88, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
        tx.fillStyle = g; tx.fillRect(0, 0, fw, 1080); wx.drawImage(tmp, x0, 0);
        URL.revokeObjectURL(url);
        res({ p: p.toDataURL('image/jpeg', .8), w: wd.toDataURL('image/jpeg', .75) });
      } catch (e) { URL.revokeObjectURL(url); rej(e); }
    };
    img.src = url;
  });
}
function coverApply(id) { try { localStorage.setItem('fp_cover', id); return true; } catch (e) { return false; } }
function openCoverPicker() {
  openSheet('Opening cover', body => {
    function draw() {
      const cur = coverChoice(), hasMine = !!localStorage.getItem('fp_cover_p');
      let x = '<p class="hint">' + bi('The picture shown when the app opens. Your choice is remembered on this phone and shown the next time the app opens. Nothing is saved to your gallery or your files.', 'ऐप खुलते समय जो तस्वीर दिखती है। आपकी पसंद इसी फ़ोन पर याद रहती है और अगली बार ऐप खोलने पर दिखती है। कुछ भी गैलरी या फ़ाइलों में सहेजा नहीं जाता।') + '</p><div class="cover-grid">';
      x += COVERS.map(c => `<button type="button" class="cover-opt${cur === c.id ? ' on' : ''}" data-cv="${c.id}" aria-pressed="${cur === c.id}"><img src="img/cover-thumb-${c.id}.webp" alt="" loading="lazy" decoding="async" width="144" height="258"><b>${esc(c.name)}</b><small>${esc(c.sub)}</small></button>`).join('');
      x += `<button type="button" class="cover-opt${cur === 'custom' ? ' on' : ''}" data-cv="${hasMine ? 'custom' : 'pick'}" aria-pressed="${cur === 'custom'}">${hasMine ? `<img src="${esc(localStorage.getItem('fp_cover_p'))}" alt="" width="144" height="258">` : '<span class="cover-add">＋</span>'}<b>My photo</b><small>${hasMine ? 'Your picture' : 'Choose from your phone'}</small></button></div>`;
      if (hasMine) x += '<div class="row gap mt"><button type="button" class="btn ghost" data-cv="pick">Choose another photo</button><button type="button" class="btn ghost" data-cv="drop">Remove my photo</button></div>';
      x += '<input type="file" id="cvFile" accept="image/*" hidden>';
      body.innerHTML = x;
      $$('[data-cv]', body).forEach(b => { b.onclick = () => { act(b.getAttribute('data-cv')); }; });
      $('#cvFile', body).onchange = e => {
        const f = e.target.files && e.target.files[0]; if (!f) return;
        toast('Preparing your photo…');
        coverFromPhoto(f).then(o => {
          try { localStorage.setItem('fp_cover_p', o.p); localStorage.setItem('fp_cover_w', o.w); } catch (er) { return toast('Not enough storage on this device for the photo'); }
          coverApply('custom'); toast('Your photo is the cover from the next opening'); draw();
        }, er => { toast(er.message || 'Could not use that photo'); });
      };
    }
    function act(v) {
      if (v === 'pick') return $('#cvFile', body).click();
      if (v === 'drop') { try { localStorage.removeItem('fp_cover_p'); localStorage.removeItem('fp_cover_w'); } catch (e) { } if (coverChoice() === 'custom') coverApply('orig'); toast('Photo removed'); return draw(); }
      if (!coverApply(v)) return toast('Could not save the choice');
      toast('Cover saved. Shown the next time you open the app'); draw();
    }
    draw();
  });
}
