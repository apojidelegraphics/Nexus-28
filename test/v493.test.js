// 4.9.3: Admin 3.9.0 switches for the 4.8.5–4.9 features, and the "knowledge" maintenance switch
const assert = require('assert'), fs = require('fs'), path = require('path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0; const ok = t => { n++; console.log('  ✓ ' + t); };
const flags = require('../src/flags');
for (const k of ['always_on', 'obsidian', 'hermes_agent', 'kb_choice', 'hindsight']) assert.strictEqual(flags.DEFAULTS[k]?.stage, 'all', k);
const main = R('main.js');
assert.match(main, /s\.alwaysOn && alwaysOn && flagOn\('always_on'\) \?/); assert.match(main, /vault && flagOn\('obsidian'\)/);
assert.match(main, /route\.provider === 'hermes' && !flagOn\('hermes_agent'\)/); assert.match(main, /const kbStore = \(\) => flagOn\('kb_choice'\)/);
assert.match(main, /return flagOn\('hindsight'\) && !kbOff\(\) \? c : \{ \.\.\.c, on: false \}/);
ok('Admin feature flags switch Always On, Obsidian, Hermes Agent, the knowledge base choice and Hindsight (on unless changed)');
const m = require('../src/maintenance');
assert.ok(m.kbDown([{ scope: 'knowledge', message: 'x' }])); assert.ok(m.kbDown([{ scope: 'Knowledge Base' }])); assert.ok(!m.kbDown([{ scope: 'websearch' }]));
assert.ok(!m.kbDown([{ scope: 'knowledge' }], { admin: true }), 'admins bypass by default');
assert.match(main, /prompt: async \(text, o = \{\}\) => \{\n    if \(kbOff\(\)\) return '';/);
for (const ch of ['kb:list', 'kb:add', 'kb:update', 'kb:remove', 'kb:teach']) assert.ok(main.includes(`ipcMain.handle('${ch}', kbGuard(`), ch);
ok('the "knowledge" maintenance switch pauses the knowledge base and Hindsight; chats keep working');
assert.ok(require('./_version').atLeast('4.9.3'));
console.log(`v4.9.3: ${n} passed`);
