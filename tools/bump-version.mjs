// usage: node tools/bump-version.mjs 7.152 "release note"
import fs from 'node:fs';
const [v, note] = process.argv.slice(2);
if (!/^\d+\.\d+$/.test(v || '') || !note) { console.error('usage: node tools/bump-version.mjs 7.152 "note"'); process.exit(1); }
const edit = (f, re, to) => { const s = fs.readFileSync(f, 'utf8'); if (!re.test(s)) throw new Error('version not found in ' + f); fs.writeFileSync(f, s.replace(re, to)); };
edit('js/app.js', /APP_VERSION = '[\d.]+'/, `APP_VERSION = '${v}'`);
edit('sw.js', /b2-web-v[\d.]+'/, `b2-web-v${v}'`);
edit('README.md', /\(web app\) v[\d.]+/, `(web app) v${v}`);
const d = JSON.parse(fs.readFileSync('version.json', 'utf8'));
d.history.unshift({ version: d.version, notes: d.notes });
d.version = v; d.notes = [`${v}: ${note}`];
fs.writeFileSync('version.json', JSON.stringify(d, null, 1));
