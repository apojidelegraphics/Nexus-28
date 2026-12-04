// Test Run easter egg: Nexus.AI -1.9 Dahrk (docs/try/dahrk.js)
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const dk = R('docs/try/dahrk.js');
new vm.Script(dk);
assert.match(R('docs/try/index.html'), /<script src="dahrk\.js"><\/script>/);
assert.match(R('docs/try/sw.js'), /'\.\/dahrk\.js'/);
assert.ok(fs.existsSync(path.join(__dirname, '..', 'docs/try/dahrk.png')));
// free Nexus key only, on Flash's allowance, so Test Run's limits and server checks apply
assert.match(dk, /functions\/v1\/try-chat/);
assert.match(dk, /action: 'chat', agent: 'flash', kind: 'main'/);
assert.doesNotMatch(dk, /sk-or-|openrouter\.ai|api\.openai|anthropic\.com/i, 'no keys or direct model calls');
assert.doesNotMatch(dk, /localStorage|\beval\(/);
// maintenance: everything / Test Run, Flash, or a "dahrk" switch
assert.match(dk, /fnorm\(x\.scope\) === 'dahrk'/);
assert.match(dk, /'test run'/);
assert.match(dk, /FLASH\.includes/);
// one model only
assert.match(dk, /One model on this terminal: Nexus\.AI -1\.9 Dahrk/);
// the ways in
assert.match(dk, /TRIGGER = \/\^\(\?:\\\/\|sudo\\s\+\)\?dahrk\$\/i/);
assert.match(dk, /taps\.length >= 5/);
console.log('dahrk ok');
