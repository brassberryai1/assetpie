/* tests/appsrc.js - 3.13 split js/app.js into js/app; 7.200 organized js/app/ into domain subfolders.
 * Tests that read the app source as text get js/app.js followed by every nested .js file under js/app/ (sorted) as one string. */
'use strict';
var fs = require('fs'), path = require('path');
function walkJs(dir) {
  var out = [];
  fs.readdirSync(dir, { withFileTypes: true }).forEach(function (ent) {
    var full = path.join(dir, ent.name);
    if (ent.isDirectory()) out = out.concat(walkJs(full));
    else if (/\.js$/.test(ent.name)) out.push(full);
  });
  return out;
}
module.exports = function (root) {
  var dir = path.join(root, 'js', 'app');
  var files = [path.join(root, 'js', 'app.js')].concat(walkJs(dir).sort());
  return files.map(function (f) { return fs.readFileSync(f, 'utf8'); }).join('\n');
};
