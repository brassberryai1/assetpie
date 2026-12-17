// Since 7.80 the stylesheets ship as css/all.css: treat each file inside it as linked and precached.
const fs = require('fs'), path = require('path'), read = fs.readFileSync;
const inside = [...read(path.join(__dirname, '../css/all.css'), 'utf8').matchAll(/\/\* == (css\/[^ ]+) == \*\//g)].map(m => m[1]);
fs.readFileSync = function (f, ...a) {
  const out = read.call(fs, f, ...a), name = path.basename(String(f));
  if (typeof out !== 'string') return out;
  if (name === 'index.html') return out + inside.map(c => `\n<link rel="stylesheet" href="${c}">`).join('');
  if (name === 'sw.js') return out + '\n// ' + inside.map(c => `'${c}'`).join(' ');
  return out;
};
