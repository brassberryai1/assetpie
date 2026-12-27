/* MarketPulse Pro · Settings › Theme page (loaded on demand)
 * Split from the old single js/app.js in 3.13. Classic script: its top-level functions and variables are globals shared with
 * the other js/app/*.js files (load order is in index.html; screens marked "on demand" are loaded by js/app/lazy.js). */
'use strict';
// ================= Themes screen (opened from Settings) =================
var THEME_KITS = [['auto', 'Default', 'Classic look, light or dark with your phone'], ['aurora', 'Aurora Glass', 'Deep blue glass, cyan-violet accents and rounded controls'], 
  ['ledger', 'Ledger Paper', 'Cream paper, serif type, ink rules: an old-school ledger'], 
  ['royal', 'Royal Gold', 'Deep navy, gold hairlines, elegant serif headings'], ['cyber', 'Cyber Edge', 'Neon yellow and cyan, cut corners, condensed caps'],
  ['solar', 'Solar Flare', 'Bold orange, thick outlines, hard shadows that press in'],
  ['saffron', 'Saffron Ivory', 'Warm ivory, saffron + maroon, Hindi-friendly Mukta type'], ['slate', 'Monsoon Slate', 'Flat dark blue-grey, teal + amber, easy night reading'], ['access', 'High Contrast', 'Black / white / yellow, big type, thick outlines, no animation'],
  ['wallet', 'Wallet Night', 'Slate-navy stacked cards, vivid orange glow, bold caps'], ['coral', 'Coral Teal', 'Coral header sheet, white cards, teal buttons, amber badges'],
  ['lavsoft', 'Lavender Soft', 'Soft neumorphic lavender, purple cards, coral round buttons'], ['graphite', 'Graphite Neon', 'Charcoal raised panels, mint + amber glowing lines, techno type'],
  ['mgold', 'Midnight Gold', 'Blue-black, golden glow and mountain, thin gold numbers'],
  ['forest', 'Forest Leaf', 'Sage and forest green, leaf and tan tiles, orange button'], ['vcream', 'Vision Cream', 'Warm off-white, white cards, orange and emerald cards'],
  ['neuteal', 'Neu Teal', 'Soft neumorphic blue-grey, inset fields, teal-blue buttons'], ['pearl', 'Pearl Glow', 'Pale pearl slab, deep-navy pills, warm peach glow'],
  ['lilac', 'Lilac Docs', 'Lavender soft-clay cards, deep indigo cards, bright icons'], ['ocean', 'Ocean Glass', 'Navy-to-periwinkle, frosted glass panels, yellow buttons'],
  ['sage', 'Sage Productive', 'Pale sage, white cards, dark-teal cards, orange ring'], ['orix', 'Orix', 'Warm grey page, dark purple cards, sand and peach tiles'],
  ['mintneu', 'Mint Neu', 'Soft neumorphic light grey, mint pill buttons that glow, mint focus ring'], ['frostglass', 'Frost Glass', 'Frosted blue-grey glass, navy menu, teal / ice / lavender tiles'],
  ['grglow', 'Graphite Glow', 'Dark graphite, raised pills, glowing blue ON / red OFF toggles'], ['clay', 'Clay Icons', 'White clay, round icon tiles with soft long shadows'],
  ['neonring', 'Neon Ring', 'Dark navy, icon tiles with purple, teal, pink and orange gradient rings'], ['dusk', 'Lavender Dusk', 'Dark-to-lavender frosted glass, soft blue glow'],
  ['chgold', 'Charcoal Gold', 'Charcoal glass, navy buttons with blue glow, gold outlines'],
  ['softglass', 'Soft Glass Frost (light)', 'Frosted glass cards, blue-grey and teal, soft 3D tiles'], ['softglassnight', 'Soft Glass Frost (dark)', 'Dark navy glass, teal and lavender tiles'],
  ['softglassrose', 'Soft Glass Rose (light)', 'Frosted glass cards, rose and peach, soft 3D tiles'], ['softglassrosenight', 'Soft Glass Rose (dark)', 'Dark plum glass, rose and peach tiles'],
  ['softglassjade', 'Soft Glass Jade (light)', 'Frosted glass cards, emerald and sage, soft 3D tiles'], ['softglassjadenight', 'Soft Glass Jade (dark)', 'Dark green glass, emerald and lime tiles'],
  ['editorial', 'Editorial Ivory (light)', 'Ivory paper, serif display type, crimson and brass: a premium editorial look'], ['editorialnight', 'Editorial Ink (dark)', 'Dark ink paper, gold serif, calm editorial night reading'],
  ['railday', 'Rail Day (dark rail, light cards)', 'Light page, white soft-square cards, dark rail menu and hero, amber accents'], ['emberglass', 'Ember Glass (dark)', 'Frosted glass cards over a dark fire glow, glass side menu, amber accents'], ['greenglass', 'Green Steps Glass (dark)', 'Dark green glass cards on a numbered step rail, glowing green edges'], ['amber3d', 'Amber Night 3D (dark)', 'Black page, big amber soft-3D hero, dark raised cards, amber pill buttons'], ['neoblocks', 'Neo Blocks (dark)', 'Dark navy neumorphic tiles in orange, teal, purple and pink blocks'], ['silveredge', 'Silver Edge (dark)', 'Brushed silver side menu and edge panel strip on a dark metal page'], ['icedial', 'Ice Dial (light blue)', 'Light blue neumorphic, round P&L dial with a dark face, round buttons'], ['sandring', 'Sand Ring (warm)', 'Warm sand neumorphic, ring gauge for todays move, round buttons'], ['mintarc', 'Mint Arc (green)', 'Mint neumorphic, half-circle arc gauge, round-square buttons'], ['lavpill', 'Lavender Pill (soft)', 'Lavender neumorphic, pill-shaped cards and tabs, pill progress bar for todays move'], ['graphiteknob', 'Graphite Knob (light grey)', 'Light graphite neumorphic, brushed-metal knob gauge, red dot accent'], ['icesquircle', 'Ice Squircle (blue + orange)', 'Ice blue neumorphic, big squircle cards with pressed wells, orange action buttons'], ['onyxgold', 'Onyx Gold (dark)', 'Black and gold: gradient KPI cards, gold buttons, dark raised cards'], ['slatenavy', 'Slate Navy (light)', 'Grey and navy: white cards, navy gradient KPI cards and buttons'], ['dusksunset', 'Dusk Sunset (dark)', 'Plum dusk with orange, rose and purple KPI cards'], ['harborbeige', 'Harbor Beige (light)', 'Slate blue with beige: calm cards, beige buttons'], ['prismdark', 'Prism (dark)', 'Charcoal with teal, purple and orange KPI cards'], ['meadowcoral', 'Meadow Coral (light)', 'Warm white with coral, green and yellow KPI cards'],
  // 6.42: from his reference image, 10 Dec
  ['cyberglass', 'Cyber Glass (dark)', 'Deep violet-black glass, cyan and magenta orbs, orange pills, tinted KPI tiles'],
  // 6.24: five themes from his five reference pictures, in the order he sent them
  ['rosecream', 'Rose & Cream (light)', 'Deep rose and off-white: soft cards, pill buttons, blush charts'],
  ['maroonglass', 'Maroon Glass (dark)', 'Near-black page, deep red glass cards, one glowing red ring'],
  ['bronzepaper', 'Bronze Paper (light)', 'Cream paper, bronze charts and serif headings: a printed report'],
  ['navyteal', 'Navy Teal (dark)', 'Navy cards with a teal edge light, cyan charts'],
  ['tangerine', 'Tangerine (light)', 'White cards on warm grey, one orange hero, thin orange rings'],
  // 6.45: the round-gauge family grows by three, all on the Dial layout
  ['midnightdial', 'Midnight Dial (dark)', 'Near-black navy page, blue ring, deep navy gauge with big green / red numbers'],
  ['rosedial', 'Rose Dial (light)', 'Blush page, deep rose gauge with cream numbers, soft neumorphic cards'],
  ['emeralddial', 'Emerald Dial (dark)', 'Deep green page, mint ring, forest gauge with big green / red numbers'],
  // 6.54: the five Hardware Matte LED kits join the picker (6.51 styled them, but THEME_KITS never listed them)
  ['hwgunmetal', 'Gunmetal Amber LED', 'Hardware matte: anodized gunmetal chassis, carved wells, amber LED slits'],
  ['hwcarboncyan', 'Carbon Cyan LED', 'Hardware matte: carbon chassis, deep recessed wells, cyan LED slits'],
  ['hwtitanium', 'Titanium Emerald LED', 'Hardware matte: titanium chassis, machined caps, emerald LED slits'],
  ['hwobsidian', 'Obsidian Crimson LED', 'Hardware matte: obsidian chassis, carved sockets, crimson LED slits'],
  ['hwbronze', 'Bronze Warm Gold LED', 'Hardware matte: bronze chassis, warm machined caps, gold LED slits'],
  // 6.55: the five Mixed variants: same chassis and colours, no corner button, the dial face is the door
  ['hwgunmetalmixed', 'Gunmetal Amber LED Mixed', 'Hardware matte: anodized gunmetal chassis, carved wells, amber LED slits, dial face opens the big dial'],
  ['hwcarboncyanmixed', 'Carbon Cyan LED Mixed', 'Hardware matte: carbon chassis, deep recessed wells, cyan LED slits, dial face opens the big dial'],
  ['hwtitaniummixed', 'Titanium Emerald LED Mixed', 'Hardware matte: titanium chassis, machined caps, emerald LED slits, dial face opens the big dial'],
  ['hwobsidianmixed', 'Obsidian Crimson LED Mixed', 'Hardware matte: obsidian chassis, carved sockets, crimson LED slits, dial face opens the big dial'],
  ['hwbronzemixed', 'Bronze Warm Gold LED Mixed', 'Hardware matte: bronze chassis, warm machined caps, gold LED slits, dial face opens the big dial'],
  // 6.48: the seven sculpted 3D dials from his own sheet, and the two reverse-colour variants of them
  ['embersolar', 'Ember Solar Dial', 'Sculpted 3D dial: matte charcoal base, raised plates, gold-to-red carved arc'],
  ['kyotomatcha', 'Kyoto Matcha & Lacquer', 'Sculpted 3D dial: deep matcha base, sage-to-lacquer arc, cream ink'],
  ['graphitelime', 'Graphite Lime Dial', 'Sculpted 3D dial: graphite base, lime-to-ember arc, hard shadows'],
  ['midnightemerald', 'Midnight Emerald Dial', 'Sculpted 3D dial: forest base, gold-to-emerald arc, brass numerals'],
  ['royalplum', 'Royal Plum Dial', 'Sculpted 3D dial: plum base, champagne-to-amber arc, carved grooves'],
  ['satrana', 'Satrana Emerald & Brass', 'Sculpted 3D dial: deep emerald base, brass-to-ivory arc, brass rims'],
  ['olivecitron', 'Olive Citron & Charcoal Stone', 'Sculpted 3D dial: charcoal stone base, citron-to-bone arc'],
  // 7.05: Pulse 3D, his 3D mockups in four colours
  ['pulsenavy', 'Pulse 3D Royal Navy', 'Pulse 3D: navy glass, gold buttons, 3D dial and rings'],
  ['pulseemerald', 'Pulse 3D Emerald', 'Pulse 3D: emerald glass, gold buttons, 3D dial and rings'],
  ['pulsemidnight', 'Pulse 3D Midnight Neon', 'Pulse 3D: midnight glass, teal and pink neon, 3D dial and rings'],
  ['pulsemaroon', 'Pulse 3D Royal Maroon', 'Pulse 3D: maroon glass, gold buttons, 3D dial and rings'],
  // 7.47: Royal Navy, Aurora Orb and Liquid Gold (7.05-fix5) removed at his request
  // 7.47: three soft-3D light looks, each its own home top, font, buttons and bottom bar (Theme Plus tiles)
  ['softblue', 'Soft Blue', 'White soft 3D, royal blue and yellow, embossed keys, round dial, vertical mix bars'],
  ['softcapsule', 'Soft Capsule', 'Light grey soft 3D, digital numbers, dark capsules with liquid fill, coloured badges'],
  ['softslate', 'Soft Slate', 'Grey soft 3D, slate-blue tall capsules, raised square keys, profile row'],
  ['softslateemerald', 'Soft Slate · Emerald', 'Soft 3D sculpted grey-green, emerald capsules and dark instrument accents'],
  ['softslateroyal', 'Soft Slate · Royal', 'Soft 3D sculpted cool slate, royal blue capsules and dark instrument accents'],
  ['softslateamber', 'Soft Slate · Champagne', 'Soft 3D sculpted warm stone, champagne amber capsules and dark accents'],
  ['softslaterose', 'Soft Slate · Rose', 'Soft 3D sculpted blush slate, rose capsules and dark instrument accents'],
  // 7.50: four 3D glass looks (frosted panels, bright edges, glossy keys), each its own home top, font, buttons and bottom bar
  ['glasslayer', 'Glass Layered', 'Teal night glass, nested glass sheets for your mix, letter-spaced type, dot dock'],
  ['glasscapsule', 'Glass Capsule', 'Charcoal glass, split ivory and black capsule, big capsule buttons, round icon bar'],
  ['glassclay', 'Glass Clay', 'Steel-blue frosted clay, avatar row, tinted glass tiles per class, mix ring, text bar'],
  ['glassboard', 'Glass Board', 'Navy neon glass, balance slab with Nifty line, full mix ring, outline pill tabs'],
  // 7.71: his designs 10-13, each its own home top, font, buttons and bottom bar
  ['planner10', 'Planner', 'White sheet on navy-teal, navy net worth panel, orange best-stock card, notes column, pill buttons'],
  ['vision11', 'Vision', 'Cream soft 3D, big white net worth card, orange Equity and MF cards, green Nifty card, podium'],
  ['earth12', 'Earth', 'Forest green and brown, serif numbers, round class emblems, leaf tiles for top holdings'],
  ['fireglass13', 'Fire Glass', 'Glass menu card over a flame background, top gainer card, gainers and losers, floating glass dock']];
function themesPickerHtml() {
  const cur = S.settings.theme || 'auto';
  const grid = list => {
    return `<div class="thp-grid">${list.map(k => {
  return '<button type="button" class="thp thp-' + (k[0] === 'auto' ? 'default' : k[0]) + (cur === k[0] ? ' on' : '') + '" data-thk="' + k[0] + '" aria-pressed="' + (cur === k[0]) + '">' + newDot(`th-${k[0]}`) + '<span class="thp-m"><i class="h"></i><i class="c"></i><i class="l1"></i><i class="l2"></i><i class="s"></i></span><b>' + esc(k[1]) + (cur === k[0] ? ' ✓' : '') + '</b><small>' + esc(k[2]) + '</small></button>';
}).join('')}</div>`;
  };
  // 6.24: the oldest flat colour-swap themes are unlisted (THEME_HIDDEN in common.js). Their CSS and their entries
  // stay in the build, so bringing one back is one line, and the theme he is using right now is always shown even if
  // it is on the hidden list, so a phone can never lose the theme it is on.
  const listed = THEME_KITS.filter(k => { return THEME_HIDDEN.indexOf(k[0]) < 0 || k[0] === cur; });
  const nw = listed.filter(k => { return NEW_THEMES.indexOf(k[0]) >= 0; });
  const old = listed.filter(k => { return NEW_THEMES.indexOf(k[0]) < 0; });
  // 6.60: the ten hardware tiles fold into two Theme Plus entries; each one opens the five colours from his source
  // 6.64: the seven sculpted 3D dials fold into a third entry the same way, with a chooser of seven
  const rest = nw.filter(k => { return !/^hw/.test(k[0]) && !isScTheme(k[0]) && !isPuTheme(k[0]) && !isTrioTheme(k[0]); });
  return blockHtml('themplus', '✦ Theme Plus', hwPlusGroupHtml(cur), 'Two hardware layouts, the seven sculpted 3D dials, Pulse 3D in four colours, the soft 3D Soft Blue, Soft Capsule and Soft Slate, the 3D glass Glass Layered, Glass Capsule, Glass Clay and Glass Board, and Planner, Vision, Earth and Fire Glass. Tap one to choose.') +
    (rest.length ? blockHtml('newthemes', '✨ New themes', grid(rest), rest.length + ' themes from the last rounds') : '') +
    blockHtml('oldthemes', 'Older themes', grid(old), old.length + ' themes, Default first');
}
// ================= 6.60: Theme Plus = two hardware layouts x the five colours from his Assets Pie source =================
var HW_PALETTES = [['hwgunmetal', 'Gunmetal Amber', '#FFE600'], ['hwcarboncyan', 'Carbon Cyan', '#00E5FF'], ['hwtitanium', 'Titanium Emerald', '#2BFF88'], ['hwobsidian', 'Obsidian Crimson', '#FF3B5C'], ['hwbronze', 'Bronze Warm Gold', '#FFB830']];
function hwGroupOf(id) { if (!/^hw/.test(id || '')) return ''; return /mixed$/.test(id) ? 'mixed' : 'led'; }
function hwPaletteOf(id) { const g = hwGroupOf(id); if (!g) return null; const base = String(id).replace(/mixed$/, ''); return HW_PALETTES.filter(p => { return p[0] === base; })[0] || null; }
function hwPlusHtml(cur) {
  const g = hwGroupOf(cur);
  const entry = (kind, label) => {
    const on = g === kind;
    const pal = on ? hwPaletteOf(cur) : null;
    return '<button type="button" class="thp thp-hw' + (on ? ' on' : '') + '" data-tphw="' + kind + '" aria-pressed="' + on + '">' +
      '<span class="hw-slit" style="--hwled:' + (pal ? pal[2] : '#7B7E85') + '"></span>' +
      '<b>' + label + (on ? ' \u2713' : '') + '</b><small>' + (on ? esc(pal[1]) : 'Five colours to choose from') + '</small></button>';
  };
  return '<div class="thp-grid thp-grid-hw">' + entry('led', 'Hardware LED') + entry('mixed', 'Hardware Mixed') + '</div>';
}
// 6.66: one grid for the three Theme Plus entries, so the dials group looks and behaves like the hardware pair
function hwPlusGroupHtml(cur) {
  return hwPlusHtml(cur).replace('</div>', '') + scPlusHtml(cur) + puPlusHtml(cur) + trioPlusHtml(cur) + '</div>';
}
// 6.66: one row style for both colour sheets - dot, name, and what tapping does - so the dials sheet and the
// hardware sheet are the same sheet with different lists.
function palRowsHtml(list, cur, attr) {
  return '<div class="pal-rows">' + list.map(p => {
    const on = (cur === p[0]);
    return '<button type="button" class="pal-row' + (on ? ' on' : '') + '" data-' + attr + '="' + p[0] + '" style="--pal:' + p[2] + '" aria-pressed="' + on + '">' +
      '<i class="pal-line" aria-hidden="true"></i><b>' + esc(p[1]) + '</b><small>' + (on ? 'In use' : 'Tap to use') + '</small></button>';
  }).join('') + '</div>';
}
function openHwPaletteSheet(kind, root) {
  const label = kind === 'mixed' ? 'Hardware Mixed' : 'Hardware LED';
  openSheet('Colour for ' + label, body => {
    const list = HW_PALETTES.map(p => { return [p[0] + (kind === 'mixed' ? 'mixed' : ''), p[1], p[2]]; });
    body.innerHTML = '<p class="hint">Same layout, five colours. The one in use is marked.</p>' + palRowsHtml(list, S.settings.theme || '', 'hwpal');
    $$('[data-hwpal]', body).forEach(b => {
      b.onclick = () => { setThemeChoice(b.getAttribute('data-hwpal'), root || document); try { closeTop(); } catch (e) { } };
    });
  }, '', { size: 'narrow' });
}
// ================= 6.64: Theme Plus = the seven sculpted 3D dials behind one entry =================
// Same treatment as the hardware pair: one tile, one chooser, and the seven ids underneath untouched.
var SC_PALETTES = [['embersolar', 'Ember Solar', '#FFCB3B'], ['kyotomatcha', 'Kyoto Matcha', '#A3C99F'], ['graphitelime', 'Graphite Lime', '#C6FF00'], ['midnightemerald', 'Midnight Emerald', '#D4AF37'], ['royalplum', 'Royal Plum', '#F8D299'], ['satrana', 'Satrana Emerald', '#C49A5B'], ['olivecitron', 'Olive Citron', '#C9C555']];
function scPaletteOf(id) { return SC_PALETTES.filter(p => { return p[0] === id; })[0] || null; }
function isScTheme(id) { return !!scPaletteOf(id || ''); }
// 6.66: the sculpted dials get their own group, built the same way as the hardware one: one tile, the choice inside
function scPlusHtml(cur) {
  const pal = scPaletteOf(cur);
  return '<button type="button" class="thp thp-hw' + (pal ? ' on' : '') + '" data-tpsc="sculpted" aria-pressed="' + !!pal + '">' +
    '<span class="hw-slit" style="--hwled:' + (pal ? pal[2] : '#7B7E85') + '"></span>' +
    '<b>Sculpted 3D Dial' + (pal ? ' \u2713' : '') + '</b><small>' + (pal ? esc(pal[1]) : 'Seven colours to choose from') + '</small></button>';
}
function openScPaletteSheet(root) {
  openSheet('Colour for Sculpted 3D Dial', body => {
    body.innerHTML = '<p class="hint">Same layout, seven colours. The one in use is marked.</p>' + palRowsHtml(SC_PALETTES, S.settings.theme || '', 'scpal');
    $$('[data-scpal]', body).forEach(b => {
      b.onclick = () => { setThemeChoice(b.getAttribute('data-scpal'), root || document); try { closeTop(); } catch (e) { } };
    });
  }, '', { size: 'narrow' });
}
// 7.05: Pulse 3D = his 3D mockups (glass cards, gauge, gold pills) behind one tile, four colours inside
var PU_PALETTES = [['pulsenavy', 'Royal Navy', '#F5C542'], ['pulseemerald', 'Emerald', '#E8B84A'], ['pulsemidnight', 'Midnight Neon', '#22F0D0'], ['pulsemaroon', 'Royal Maroon', '#F0C060']];
function puPaletteOf(id) { return PU_PALETTES.filter(p => { return p[0] === id; })[0] || null; }
function isPuTheme(id) { return !!puPaletteOf(id || ''); }
function puPlusHtml(cur) {
  const pal = puPaletteOf(cur);
  return '<button type="button" class="thp thp-hw' + (pal ? ' on' : '') + '" data-tppu="pulse" aria-pressed="' + !!pal + '">' +
    '<span class="hw-slit" style="--hwled:' + (pal ? pal[2] : '#F5C542') + '"></span>' +
    '<b>Pulse 3D' + (pal ? ' \u2713' : '') + '</b><small>' + (pal ? esc(pal[1]) : 'Four colours to choose from') + '</small></button>';
}
function openPuPaletteSheet(root) {
  openSheet('Colour for Pulse 3D', body => {
    body.innerHTML = '<p class="hint">Same layout, four colours. The one in use is marked.</p>' + palRowsHtml(PU_PALETTES, S.settings.theme || '', 'pupal');
    $$('[data-pupal]', body).forEach(b => {
      b.onclick = () => { setThemeChoice(b.getAttribute('data-pupal'), root || document); try { closeTop(); } catch (e) { } };
    });
  }, '', { size: 'narrow' });
}
// 7.05-fix5: one-look Theme Plus tiles (no colour sheet), so a tap applies it straight away.
// 7.47: Royal Navy, Aurora Orb and Liquid Gold removed; the soft-3D trio uses the same one-tap tiles
var TRIO_TILES = [['softblue', 'Soft Blue', 'White soft 3D, blue dial', '#1F3BB3'], ['softcapsule', 'Soft Capsule', 'Grey soft 3D, liquid capsules', '#F5A623'], ['softslate', 'Soft Slate', 'Grey soft 3D, slate capsules', '#51698F'],
  ['softslateemerald', 'Soft Slate · Emerald', 'Soft 3D, emerald capsules', '#16684A'], ['softslateroyal', 'Soft Slate · Royal', 'Soft 3D, royal blue capsules', '#2643A8'], ['softslateamber', 'Soft Slate · Champagne', 'Soft 3D, champagne capsules', '#8A5A2B'], ['softslaterose', 'Soft Slate · Rose', 'Soft 3D, rose capsules', '#8E3A59'],
  // 7.50: the four 3D glass looks join the same one-tap tiles
  ['glasslayer', 'Glass Layered', 'Teal glass, nested sheets', '#169C8B'], ['glasscapsule', 'Glass Capsule', 'Charcoal glass capsules', '#E9DFCC'], ['glassclay', 'Glass Clay', 'Steel-blue frosted tiles', '#9FD3D0'], ['glassboard', 'Glass Board', 'Navy neon glass, mix ring', '#18E0FF'],
  // 7.71: designs 10-13 join the same one-tap tiles
  ['planner10', 'Planner', 'White sheet, navy and orange', '#F26B1D'], ['vision11', 'Vision', 'Cream soft 3D, podium', '#F2994A'], ['earth12', 'Earth', 'Green and brown, leaf tiles', '#C9A36A'], ['fireglass13', 'Fire Glass', 'Glass menu over flames', '#FF7A1A']];
var SOFT_SLATE_OPTS = [['softslate', 'Slate', '#51698F'], ['softslateemerald', 'Emerald', '#16684A'], ['softslateroyal', 'Royal', '#2643A8'], ['softslateamber', 'Champagne', '#8A5A2B'], ['softslaterose', 'Rose', '#8E3A59']];
function isTrioTheme(id) { return TRIO_TILES.some(p => { return p[0] === id; }); }
function trioPlusHtml(cur) {
  const tiles = TRIO_TILES.map(p => {
    const on = cur === p[0];
    return '<button type="button" class="thp thp-hw thp-trio thp-' + p[0] + (on ? ' on' : '') + '" data-thk="' + p[0] + '" aria-pressed="' + on + '">' + newDot('th-' + p[0]) +
      '<span class="hw-slit" style="--hwled:' + p[3] + '"></span>' +
      '<b>' + esc(p[1]) + (on ? ' \u2713' : '') + '</b><small>' + esc(p[2]) + '</small></button>';
  }).join('');
  const strip = '<div class="softslate-opts" style="grid-column:1/-1;display:flex;flex-wrap:nowrap;overflow-x:auto;align-items:center;gap:6px;margin:4px 0 2px;padding:2px 0;-webkit-overflow-scrolling:touch">' +
    '<span class="small muted">Soft Slate:</span>' +
    SOFT_SLATE_OPTS.map(o => {
      const on = cur === o[0];
      return '<button type="button" class="chip' + (on ? ' on' : '') + '" style="flex:0 0 auto;white-space:nowrap;" data-tp="theme" data-v="' + o[0] + '" aria-pressed="' + on + '"><i class="dot" style="background:' + o[2] + '"></i>' + esc(o[1]) + '</button>';
    }).join('') + '</div>';
  return tiles + strip;
}
function themeSummary() {
  const T = window.ThemeOpts;
  const st = S.settings;
  const f = T ? T.find(T.FONTS, st.font || '')[1] : '';
  return themeInfo(st.theme)[1] + ' · ' + layoutInfo(layoutName())[1] + ' layout · ' + menuLayoutInfo(menuLayout())[1] + (f && st.font ? ` · ${f}` : '');
}
// ================= 2.13.0: Settings > Theme: every appearance option on one page =================
// Sections: colour theme kits + all colour themes, grid / layout, navigation (phone + laptop sidebar), font,
// background pattern, card style + corners, data style. Each tap changes one setting, applies it through CSS
// attributes / classes and marks the choice in place: no whole-screen re-render and no Drive upload per tap.
var TP_SECS = [['home', 'Home layout'], ['3d', '3D'], ['colour', 'Colour'], ['layout', 'All layouts'], ['nav', 'Navigation'], ['font', 'Font'], ['pattern', 'Pattern'], ['style', 'Style']];
function tpOpt(key, v, cur, inner, extra) {
  const on = (cur || '') === (v || '');
  return `<button type="button" class="tp-opt${(extra ? ` ${extra}` : '')}${(on ? ' on' : '')}" data-tp="${key}" data-v="${esc(v)}" aria-pressed="${on}">${inner}</button>`;
}
function sw3dHtml(on) { return `<button type="button" id="sw3d" class="sw3d${(on ? ' on' : '')}" role="switch" aria-checked="${(on ? 'true' : 'false')}" aria-label="3D style"><span class="sw3d-lbl">${(on ? 'ON' : 'OFF')}</span><i class="sw3d-knob"><b></b></i></button>`; }
function themesPageHtml() {
  const T = window.ThemeOpts;
  const st = S.settings;
  const cur = st.theme || 'auto';
  const ti = themeInfo(cur);
  const sw = ti[4];
  let x = '';
  x += `<div class="card"><div class="th-now"><span class="th-sw" style="background:linear-gradient(135deg,${sw[1]},${sw[2]})"></span><div class="grow"><small class="muted">Theme now</small><div style="font-weight:800;font-size:17px" id="tpNow">${esc(cur === 'auto' ? 'Default' : ti[1])}</div></div><button type="button" class="btn sm ghost" id="tpReset">Reset extras</button></div><p class="hint" style="margin-bottom:0">Everything about the look is here: colour theme, grid / layout, navigation menu, font, background pattern and card style. Tap to apply; it is saved on this device. <b>New in 2.13.0:</b> laptop sidebar, 8 navigation styles, 13 fonts, patterns, card styles and the Harbor theme is back.</p></div>`;
  x += `<div class="tp-jump" role="navigation" aria-label="Theme sections">${TP_SECS.map(s => { return `<button type="button" data-tpjump="${s[0]}">${esc(s[1])}</button>`; }).join('')}</div>`;
  // 6.45: the shape of the top of Home is a setting of its own, first on this page so it is easy to find
  x += `<div class="card tp-sec" id="tp-home"><h3>🏠 Home layout <small>the top of Home: colour theme and layout are separate</small></h3>${homeLayoutRowHtml()}</div>`;
  // 4.15: 3D style switch
  if (T) {
    const on3 = T.appearance(st).ui3d === 'on';
    x += `<div class="card tp-sec" id="tp-3d"><div class="row between" style="gap:12px"><div class="grow"><h3 style="margin:0 0 4px">3D style</h3><div class="hint" style="margin:0">Raised cards, tiles and buttons with soft light and shadow. Only changes how things look, not your data. Off keeps the look you have now.</div></div>${sw3dHtml(on3)}</div></div>`;
  }
  // colour
  x += `<div class="card tp-sec" id="tp-colour"><h3>🎨 Colour theme kits <small>full looks: colours, fonts, buttons and menus</small></h3>${themesPickerHtml()}</div>`;
  x += `<div class="card tp-sec">${blockHtml('allthemes', 'All colour themes', `<div class="theme-grid" id="thAll">${THEMES.map(t => {
  const w = t[4];
  return `<button type="button" data-v="${t[0]}" class="theme-opt${(cur === t[0] ? ' on' : '')}"><span class="th-prev" style="background:${w[0]}"><i style="background:linear-gradient(135deg,${w[1]},${w[2]})"></i></span><span>${esc(t[1])}</span></button>`;
}).join('')}</div>`, 'Colour themes, just the colours')}<div class="hint">“Classic” follows your phone’s light or dark appearance.</div></div>`;
  // grid / layout
  x += `<div class="card tp-sec" id="tp-layout"><h3>▦ All layouts <small>every layout, including the ones on Home</small></h3><div class="layout-pick">${LAYOUTS.map(l => {
  return '<button type="button" data-tp="layout" data-v="' + l[0] + '" class="opt-card layout-opt' + (layoutName() === l[0] ? ' on' : '') + '" aria-pressed="' + (layoutName() === l[0]) + '"><span class="lo-prev lo-' + l[0] + '"><i></i><i></i><i></i><i></i></span><b>' + esc(l[1]) + '</b><small>' + esc(l[2]) + '</small></button>';
}).join('')}</div></div>`;
  // navigation
  const nav = menuLayout();
  x += `<div class="card tp-sec" id="tp-nav"><h3>☰ Navigation menu <small>phone and tablet</small></h3><div class="nav-layout-pick">${MENU_LAYOUTS.map(l => {
  return '<button type="button" data-tp="menuLayout" data-v="' + l[0] + '" class="opt-card nav-layout-opt' + (nav === l[0] ? ' on' : '') + '" aria-pressed="' + (nav === l[0]) + '"><span class="nav-layout-preview nav-prev-' + l[0] + '"><i></i><i></i><i></i></span><b>' + esc(l[1]) + '</b><small>' + esc(l[2]) + '</small></button>';
}).join('')}</div>${menuColorPickerHtml()}${menuIconColorPickerHtml()}`;
  if (T) {
    const sb = T.appearance(st).sidebar;
    const tone = st.sideTone || '';
    x += `<div class="section-title">Laptop / desktop sidebar</div><div class="tp-row">${T.SIDEBARS.map(o => {
  return tpOpt('sidebar', o[0], sb, `<span class="tp-side${(o[0] === 'rail' ? ' rail' : '')}"><i></i></span><b>${esc(o[1])}</b><small>${esc(o[2])}</small>`);
}).join('')}</div><div class="section-title">Side menu colour</div><div class="tp-row">${T.SIDE_TONES.map(o => {
  return tpOpt('sideTone', o[0], tone, `<span class="tp-side${(o[0] ? ` t-${o[0]}` : '')}"><i></i></span><b>${esc(o[1])}</b>`);
}).join('')}</div><div class="hint">On a laptop or desktop (wide window) the menu is always a full-height left sidebar; the styles above are for phones and tablets.</div>`;
  }
  x += '</div>';
  if (T) {
    x += '<div class="card tp-sec" id="tp-font"><h3>Aa Font <small>' + (T.FONTS.length - 1) + ' fonts, all work offline</small></h3><div class="tp-grid">' + T.FONTS.map(f => {
      const ff = f[3] ? ` style="font-family:${esc(f[3])}"` : '';
      return tpOpt('font', f[0], st.font || '', `<span class="tp-aa"${ff}>Aa</span><span class="tp-num"${ff}>₹1,23,456.78</span>${(/Devanagari/.test(f[3] || '') ? `<span class="tp-num" lang="hi"${ff}>दुगड़ परिवार</span>` : '')}<b${ff}>${esc(f[1])}</b><small>${esc(f[2])}</small>`, 'tp-font');
    }).join('') + '</div><div class="section-title">Carved title' + newDot('carved') + '</div><div class="tp-row">' + T.CARVED.map(o => {
      return tpOpt('carved', o[0], st.carved || '', `<b>${esc(o[1])}</b><small>${esc(o[2])}</small>`);
    }).join('') + '</div></div>';
    x += `<div class="card tp-sec" id="tp-pattern"><h3>░ Background pattern</h3><div class="tp-grid">${T.PATTERNS.map(o => {
  return tpOpt('pattern', o[0], st.pattern || '', `<span class="tp-pv tp-pat-${o[0]}"></span><b>${esc(o[1])}</b><small>${esc(o[2])}</small>`);
}).join('')}</div></div>`;
    x += `<div class="card tp-sec" id="tp-style"><h3>◧ Card style</h3><div class="tp-grid">${T.STYLES.map(o => {
  return tpOpt('cardStyle', o[0], st.cardStyle || '', `<span class="tp-pv tp-sty-${o[0]}"><i class="tp-card"></i></span><b>${esc(o[1])}</b><small>${esc(o[2])}</small>`);
}).join('')}</div><div class="section-title">Corners</div><div class="tp-row">${T.CORNERS.map(o => {
  return tpOpt('corners', o[0], st.corners || '', `<span class="tp-pv tp-cor-${o[0]}"><i class="tp-card"></i></span><b>${esc(o[1])}</b>`);
}).join('')}</div>`;
    const ds = st.dataStyle === 'column' ? 'column' : 'heat';
    x += `<div class="section-title">Data style (whole app)</div><div class="style-pick"><button type="button" data-tp="dataStyle" data-v="heat" class="opt-card ds-opt${(ds === 'heat' ? ' on' : '')}"><span class="ds-prev ds-heat"><i></i><i></i><i></i><i></i><i></i></span><b>🔥 Heat</b><small>Heatmap tiles and cells coloured by % change</small></button><button type="button" data-tp="dataStyle" data-v="column" class="opt-card ds-opt${(ds === 'column' ? ' on' : '')}"><span class="ds-prev ds-col"><i></i><i></i><i></i><i></i><i></i></span><b>📊 Column</b><small>Column / bar charts and plain columnar tables</small></button></div></div>`;
  }
  return `<div class="themes-page">${x}</div>`;
}
// mark the chosen option inside one group without rebuilding the page
function tpMark(root, key, v) {
  $$(`[data-tp="${key}"]`, root).forEach(b => { const on = b.getAttribute('data-v') === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
}
function setThemeChoice(v, root) {
  S.settings.theme = v; saveUi(); applyTheme(); markSeen(`th-${v}`);
  if (root) {
    $$('#thAll [data-v]', root).forEach(b => { b.classList.toggle('on', b.getAttribute('data-v') === v); });
    $$('[data-thk]', root).forEach(b => { const on = b.getAttribute('data-thk') === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); const t = $('b', b); if (t) t.textContent = t.textContent.replace(/ ✓$/, '') + (on ? ' ✓' : ''); });
    const ti = themeInfo(v);
    const now = $('#tpNow', root);
    if (now) now.textContent = v === 'auto' ? 'Default' : ti[1];
    const swEl = $('.th-sw', root);if (swEl) swEl.style.background = `linear-gradient(135deg,${ti[4][1]},${ti[4][2]})`;
    // 6.64: the Theme Plus entries carry the colour in use, so they have to follow the choice too, not just the tiles
    const plusBox = $('[data-blk="themplus"] .blk-b', root);
    if (plusBox && typeof hwPlusHtml === 'function') { plusBox.innerHTML = hwPlusGroupHtml(v); bindThemesPicker(plusBox); }
  }
  toast((v === 'auto' ? 'Default' : themeInfo(v)[1]) + ' theme');
}
function bindThemesPicker(root) {
  $$('[data-thk]', root).forEach(b => { b.onclick = () => { setThemeChoice(b.getAttribute('data-thk'), root); }; });
  $$('[data-tphw]', root).forEach(b => { b.onclick = () => openHwPaletteSheet(b.getAttribute('data-tphw'), root); });
  $$('[data-tpsc]', root).forEach(b => { b.onclick = () => openScPaletteSheet(root); });
  $$('[data-tppu]', root).forEach(b => { b.onclick = () => openPuPaletteSheet(root); });
  $$('[data-scpal]', root).forEach(b => { b.onclick = () => setThemeChoice(b.getAttribute('data-scpal'), root); });
}
function menuColorPickerHtml() {
  const cur = menuColorMode();
  const color = menuCustomColor();
  return `<div class="section-title">Menu colour</div><div class="tp-row">${tpOpt('menuColor', 'default', cur, '<span class="tp-side"><i></i></span><b>Default</b><small>Follow the selected theme</small>')}${tpOpt('menuColor', 'light', cur, '<span class="tp-side t-light"><i></i></span><b>Light</b><small>Light menus and navigation</small>')}${tpOpt('menuColor', 'dark', cur, '<span class="tp-side t-dark"><i></i></span><b>Dark</b><small>Menus, sidebar and tab bar only</small>')}<label class="tp-opt tp-color-custom${(cur === 'custom' ? ' on' : '')}"><span class="tp-side"><i style="background:${color}"></i></span><b>Custom</b><small>Choose any menu colour</small><input id="tpMenuCustomColor" type="color" value="${color}" aria-label="Choose a custom menu colour"></label></div>`;
}
function menuIconColorPickerHtml() {
  const cur = menuIconColorMode();
  return `<div class="section-title">Menu icon colour</div><div class="tp-row">${tpOpt('menuIconColor', 'default', cur, '<span class="tp-icon-preview"><i>⌂</i><i>↗</i><i>⚙</i></span><b>As-is</b><small>Keep current icon styling</small>')}${tpOpt('menuIconColor', 'theme', cur, '<span class="tp-icon-preview theme-icons"><i>⌂</i><i>↗</i><i>⚙</i></span><b>Theme-based</b><small>Use the selected theme colour</small>')}${tpOpt('menuIconColor', 'colorful', cur, '<span class="tp-icon-preview colorful-icons"><i>⌂</i><i>↗</i><i>⚙</i></span><b>Coloured</b><small>Give menu icons distinct colours</small>')}</div>`;
}
function renderThemesTab(el) {
  el.innerHTML = themesPageHtml();
  bindThemesPicker(el);
  bindHomeLayout(el);
  $$('#thAll [data-v]', el).forEach(b => { b.onclick = () => { setThemeChoice(b.getAttribute('data-v'), el); }; });
  $$('[data-tpjump]', el).forEach(b => { b.onclick = () => { const t = $(`#tp-${b.getAttribute('data-tpjump')}`, el); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }; });
  $$('[data-tp]', el).forEach(b => {
    b.onclick = () => {
      const k = b.getAttribute('data-tp');
      const v = b.getAttribute('data-v');
      S.settings[k] = v;saveUi();tpMark(el, k, v);
      if (k === 'carved') markSeen('carved');
      if (k === 'layout') { S.settings.layoutByTheme = Object.assign({}, S.settings.layoutByTheme || {}, { [(S.settings.theme || 'auto')]: v }); saveUi(); applyLayout(); toast(layoutInfo(v)[1] + ' layout'); }
      else if (k === 'menuLayout') { applyMenuLayout(); toast(menuLayoutInfo(v)[1] + ' navigation'); }
      else if (k === 'menuColor') {
        const customOption = $('.tp-color-custom', el); if (customOption) customOption.classList.toggle('on', v === 'custom');
        applyTheme(); writeUiHint(); toast(v === 'default' ? 'Menu colour follows theme' : v.charAt(0).toUpperCase() + v.slice(1) + ' menu colour');
      }
      else if (k === 'menuIconColor') { applyTheme(); writeUiHint(); toast(v === 'default' ? 'Menu icons keep their current styling' : v === 'theme' ? 'Menu icons use the theme colour' : 'Menu icons use distinct colours'); }
      else if (k === 'theme') { setThemeChoice(v, el); toast(themeInfo(v)[1]); }
      else if (k === 'dataStyle') { styleOverride = {}; applyDataStyle(); toast((v === 'column' ? 'Column' : 'Heat') + ' style everywhere'); }
      else { applyAppearance(); writeUiHint(); if (k === 'sidebar') setTimeout(measureBottomNav, 60); }
    };
  });
  const sw3 = $('#sw3d', el);
  if (sw3) sw3.onclick = () => {
    const on = !sw3.classList.contains('on');
    if (on) S.settings.ui3d = 'on'; else delete S.settings.ui3d;
    saveUi(); applyAppearance(); writeUiHint();
    sw3.classList.toggle('on', on); sw3.setAttribute('aria-checked', String(on)); $('.sw3d-lbl', sw3).textContent = on ? 'ON' : 'OFF';
    toast(on ? '3D style on' : '3D style off');
  };
  const menuColorInput = $('#tpMenuCustomColor', el);
  if (menuColorInput) menuColorInput.onclick = () => {
    S.settings.menuColor = 'custom'; S.settings.menuCustomColor = menuColorInput.value;
    saveUi(); applyTheme(); writeUiHint(); tpMark(el, 'menuColor', 'custom');
    const customOption = $('.tp-color-custom', el); if (customOption) customOption.classList.add('on');
  };
  if (menuColorInput) menuColorInput.oninput = () => {
    S.settings.menuColor = 'custom'; S.settings.menuCustomColor = menuColorInput.value;
    saveUi(); applyTheme(); writeUiHint(); tpMark(el, 'menuColor', 'custom');
    const customOption = $('.tp-color-custom', el); if (customOption) customOption.classList.add('on');
    const preview = $('.tp-color-custom .tp-side i', el); if (preview) preview.style.background = menuColorInput.value;
  };
  $('#tpReset', el).onclick = () => {
    ['font', 'pattern', 'cardStyle', 'corners', 'sideTone', 'carved'].forEach(k => { delete S.settings[k]; });
    saveUi(); applyAppearance(); writeUiHint(); renderThemesTab(el); toast('Font, pattern and card style follow the theme again');
  };
}
