// 4.7.0: older tests check "this version or newer" instead of an exact number, so a release doesn't have to edit them.
const pkg = require('../package.json');
const cmp = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });
const atLeast = v => cmp(pkg.version, v) >= 0;
module.exports = { atLeast, cmp, version: pkg.version };
