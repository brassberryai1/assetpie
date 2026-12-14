// 7.13: table rows + heading for the Home breakdown sheets (js/sheetrows-7-13.js)
'use strict';
const assert = require('assert');
const SR = require('../js/sheetrows-7-13.js');

// demo rows only (no real holdings)
const stock = { name: 'Alpha Industries', sub: 'ALPHAIND \u00B7 NSE \u00B7 12 sh', type: 'stock', value: 19680, m: { price: 1640, hasPrice: true } };
const noPx = { name: 'Bravo Tech', sub: 'BRAVO \u00B7 NSE \u00B7 3 sh', type: 'stock', value: 900, m: { price: NaN, hasPrice: false } };
const fund = { name: 'Sample Flexi Cap Fund', sub: '12.5 units', type: 'mf', value: 183000, m: { price: 123.45678, hasPrice: true } };
const fd = { name: 'Sample Bank', sub: '7.1% \u00B7 matures 1 Jan 2028', type: 'fd', value: 100000, m: { price: NaN } };

// price formatting: 2 decimals for shares, 4 for a NAV, "—" when missing
assert.strictEqual(SR.priceText(stock), '\u20B91,640.00');
assert.strictEqual(SR.priceText({ type: 'stock', m: { price: 10234.75, hasPrice: true } }), '\u20B910,234.75');
assert.strictEqual(SR.priceText(fund), '\u20B9123.4568');
assert.strictEqual(SR.priceText(noPx), '\u2014');
assert.strictEqual(SR.priceText({ type: 'stock', m: { price: 50, hasPrice: false } }), '\u2014');
assert.strictEqual(SR.priceText({}), '\u2014');

// rupee gain: signed short format, "—" when unknown
assert.strictEqual(SR.gainText(12345), '+\u20B912,345');
assert.strictEqual(SR.gainText(-183000), '-\u20B91.83 L');
assert.strictEqual(SR.gainText(NaN), '\u2014');
assert.strictEqual(SR.gainText(null), '\u2014');
assert.strictEqual(SR.gainText(undefined), '\u2014');

// headings per class
assert.ok(/Stock<\/span>.*Price<\/span>.*Value<\/span>/.test(SR.headHtml('stock')));
assert.ok(/Fund<\/span>.*NAV<\/span>.*Value<\/span>/.test(SR.headHtml('mf')));
assert.ok(/FD<\/span>.*Value<\/span>/.test(SR.headHtml('fd')));
assert.ok(!/Price|NAV/.test(SR.headHtml('fd')));
assert.ok(!/Price|NAV/.test(SR.headHtml('other')));
assert.strictEqual(SR.hasPriceCol('stock'), true);
assert.strictEqual(SR.hasPriceCol('sgb'), true);
assert.strictEqual(SR.hasPriceCol('fd'), false);
assert.strictEqual(SR.hasPriceCol('unknown'), false);
// the column the sort reads is marked
assert.ok(/s13-cp s13-on/.test(SR.headHtml('stock', 'ltp')));
assert.ok(/s13-cv s13-on/.test(SR.headHtml('stock', 'value')));
assert.ok(/s13-cn s13-on/.test(SR.headHtml('stock', 'name')));
assert.ok(!/s13-on/.test(SR.headHtml('stock', 'pnl')));

// a stock row: price (visible), window % and value + rupee gain (blurred by Hide amounts)
const row = SR.rowHtml(stock, 'stock', { pct: 204.19, amt: 13210 });
assert.ok(row.indexOf('<b>\u20B91,640.00</b>') > 0, 'price shown without data-amt');
assert.ok(/class="gain" data-amt>\+204\.19%/.test(row), 'window % green');
assert.ok(row.indexOf('<b data-amt>\u20B919,680</b>') > 0, 'value blurred by Hide amounts');
assert.ok(/class="gain" data-amt>\+\u20B913,210/.test(row), 'rupee gain green and blurred');
assert.strictEqual((row.match(/role="cell"/g) || []).length, 3);
// losses red, unknowns muted dash
const lr = SR.rowHtml(stock, 'stock', { pct: -4.5, amt: -800 });
assert.ok(/class="loss" data-amt>-4\.50%/.test(lr) && /class="loss" data-amt>-\u20B9800/.test(lr));
const ur = SR.rowHtml(noPx, 'stock', { pct: NaN, amt: NaN });
// 7.20: no price -> the column says so (a dash, muted) and the window figure under it is a dash too, never a percentage
assert.ok(/<b class="s13-nopx"[^>]*>\u2014<\/b>/.test(ur), 'missing price shows a dash');
assert.ok(!/class="(gain|loss)"/.test(ur.split('s13-cp')[1].split('s13-cv')[0]), 'no percentage beside a missing price');
assert.ok(/class="muted" data-amt>\u2014<\/small><\/span><\/div>$/.test(ur), 'unknown gain shows a dash');
// 7.20: the share count is its own span, so a long ISIN line gives way to it instead of cutting it
const longSub = SR.subHtml({ sub: 'BCC FUBA INDIA \u00B7 NSE \u00B7 INE788D01016 \u00B7 100 sh' });
assert.ok(/s13-subx[^>]*>BCC FUBA INDIA \u00B7 NSE \u00B7 INE788D01016 \u00B7<\/span><span class="s13-qty">100 sh<\/span>/.test(longSub), 'count kept whole after a long ISIN');
assert.strictEqual(SR.rowHtml(noPx, 'stock', null).indexOf('NaN'), -1);

// FD: no price column, value with % under it, value blurred
const fr = SR.rowHtml(fd, 'fd', { pct: 7.2, amt: 7200 });
assert.strictEqual((fr.match(/role="cell"/g) || []).length, 2);
assert.ok(fr.indexOf('s13-cp') < 0);
assert.ok(fr.indexOf('<b data-amt>\u20B91 L</b>') > 0);
assert.ok(/class="gain" data-amt>\+7\.20%/.test(fr));

// names are escaped
assert.ok(SR.rowHtml({ name: '<x>&', sub: '"', m: {} }, 'stock', {}).indexOf('<x>') < 0);

// whole table
const t = SR.tableHtml([stock, noPx], 'stock', r => r === stock ? { pct: 10, amt: 100 } : null, 'winPct');
assert.ok(/class="s13-tbl ledcls-rows s13-3" role="table"/.test(t));
assert.strictEqual((t.match(/class="s13-row"/g) || []).length, 2);
assert.ok(/s13-cp s13-on/.test(t));
assert.ok(/s13-2/.test(SR.tableHtml([fd], 'fd', () => null)));
assert.ok(/Nothing in this class yet/.test(SR.tableHtml([], 'mf', null)));
console.log('7.13 sheet rows: all checks passed');
