const assert = require('assert'), fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../js/app/portfolio/holdings.js'), 'utf8');
const part = src.slice(src.indexOf('function nameTokensOf'), src.indexOf('function suspectReason'));
const check = new Function('isinOwnerName', part + 'return isinNameMismatch;')(() => 'Sancode Technologies Limited');
assert(check({ type: 'stock', name: 'Sanco Industries Limited' }));
assert(!check({ type: 'stock', name: 'Sancode Technologies Ltd' }));
console.log('ok isin name mismatch');
