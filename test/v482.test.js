// 4.8.2: Hey Nexus conversations in the Command Center, its Settings drawer, spacing, N28C Command Center actions +
// layout from the computer, the agent carrying over to N28C, orb settings in the shop, the ☰ menu, Windows Settings drag
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0; const ok = t => { n++; console.log('  ✓ ' + t); };
const main = R('main.js'), js = R('renderer/command.js'), css = R('renderer/command.css'), html = R('renderer/command.html');

// conversations
assert.match(js, /const convoOn = \(\) => C\(\)\.converse !== false && state\.settings\.voice\?\.conversation !== false;/);
assert.match(js, /if \(state\.convo\) return dictate\(\{ followUp: true \}\);/); assert.match(js, /if \(cmd\) return endConvo\(cmd\);/); assert.match(js, /bargeCapture/);
assert.match(js, /LISTENING · SAY BYE TO END/); assert.match(js, /const typedEndsConvo/);
const CMD = require('../src/command'); assert.strictEqual(CMD.clean({}).converse, true); assert.strictEqual(CMD.clean({ converse: false }).converse, false);
assert.match(R('renderer/index.html'), /data-cc="converse"/);
ok('Hey Nexus conversations: follow-up listening, "bye"/"that\'s all"/silence ends it, barge-in, typing ends it; a setting in both places');

// Settings drawer
assert.match(html, /id="btnEdit" title="Settings and layout \(L\)">SETTINGS</); for (const id of ['edStyle', 'edDisplay', 'edVolume', 'edAmbientMin', 'edPanels', 'edPhone', 'edReset', 'edDone']) assert.match(html, new RegExp(`id="${id}"`));
for (const k of ['converse', 'bootVoice', 'boot', 'scan', 'sounds', 'ambient']) assert.match(html, new RegExp(`data-cs="${k}"`));
assert.match(js, /function paintSettings\(\)/); assert.match(js, /data-pside/); assert.match(js, /data-phshow/);
assert.deepStrictEqual(CMD.cleanPhone([{ id: 'chat', on: false }, { id: 'bogus' }, { id: 'chat' }]).map(x => x.id + (x.on ? '' : '-')), ['chat-', 'system', 'next', 'goals', 'streak', 'tasks', 'mission', 'music']);
ok('Command Center Settings: look, screen, voice, effects, every panel (show/hide, left/bottom/right, order) and the phone\'s panels');

// spacing
assert.doesNotMatch(js, /fitPanels|--pz/); assert.doesNotMatch(css, /zoom: var\(--pz/); assert.match(css, /\.cc-col \{ display: flex; flex-direction: column; justify-content: flex-start;/);
assert.match(css, /align-items: end;   \/\* 4\.8\.2/); assert.match(css, /min-height: 0; overflow: hidden; z-index: 1; \}   \/\* 4\.8\.2/); assert.match(css, /max-height: 100%; align-self: flex-start;/);
ok('spacing: sides top-aligned again (no growing), bottom panels at their own height, answer cards stay in the middle');

// N28C
const n48 = R('docs/companion/n48.js'); new vm.Script(n48);
for (const a of ['goal', 'rdone', 'rsnz', 'tstop', 'tstart', 'mend', 'music', 'study', 'reply']) assert.match(n48, new RegExp(`a === '${a}'`), a);
assert.match(n48, /function alerts\(sys\)/); assert.match(n48, /cc\?\.layout/); assert.match(n48, /#tabs \[data-t=/);
assert.match(main, /cc: \{ \.\.\.\(cmdLiveFor\(\) \|\| \{\}\), layout: cmdSettings\(\)\.phone \}/); assert.match(main, /setTimeout\(\(\) => companion\?\.mark\('status'\), 0\); \}   \/\/ 4\.8\.0 \(4\.8\.2/);
// the warnings, run on their own
const src = n48.slice(n48.indexOf('function alerts('), n48.indexOf('  function panels()'));
const alerts = vm.runInNewContext(`(${src.trim()})`);
assert.deepStrictEqual(JSON.parse(JSON.stringify(alerts({ battery: { pct: 15, charging: false }, temp: { c: 95 }, mem: 95, net: 'Wi-Fi' }))), ['Battery at 15%: plug it in', 'Running hot', 'Memory almost full']);
assert.deepStrictEqual(JSON.parse(JSON.stringify(alerts({ battery: { pct: 15, charging: true }, temp: { state: 'nominal' }, mem: 50, net: 'Wi-Fi' }))), []);
ok('N28C Command Center: every panel does something, warnings when the computer needs you, panels and order from the computer');

// agent carries over
const app = R('docs/companion/app.js');
const fsrc = app.slice(app.indexOf('function followComputerAgent('), app.indexOf('function pickAgent('));
const mem = {}; const S = { agent: 'flash' };
const ctx = { S, store: { get: (k, d) => k in mem ? mem[k] : d, set: (k, v) => { mem[k] = v; } }, agents: () => [{ id: 'flash' }, { id: 'paragon' }, { id: 'lyte' }], paintHeader() {}, renderFeats() {}, Date };
vm.runInNewContext(fsrc + '; this.f = followComputerAgent;', ctx);
ctx.f({ current: { agent: 'paragon' } }, Date.now()); assert.strictEqual(S.agent, 'paragon');            // computer on → follow it
S.agent = 'lyte'; mem.agent = 'lyte';                                                                     // picked on the phone
ctx.f({ current: { agent: 'paragon' } }, Date.now()); assert.strictEqual(S.agent, 'lyte');               // sticks until the computer switches
ctx.f({ current: { agent: 'flash' } }, Date.now() - 600e3); assert.strictEqual(S.agent, 'lyte');         // computer off: keep what we have
ctx.f({ current: { agent: 'flash' } }, Date.now()); assert.strictEqual(S.agent, 'flash');                // switched on the computer → follow
assert.match(app, /followComputerAgent\(r\.data, Date\.parse\(r\.updated_at\) \|\| 0\)/);
ok('N28C uses the computer\'s agent while it\'s on, keeps the last one when it\'s off, and your phone pick sticks until the computer switches');

// shop, menu, Windows drag
const st = R('renderer/settings.js'), ix = R('renderer/index.html');
assert.match(st, /shopKind === 'skin' \? `<div class="pf-custom orb-box" id="orbCard">/); assert.doesNotMatch(ix, /<div class="card" id="orbCard">/); assert.match(st, /if \(tab === 'skins'\) \{ shopKind = 'skin';/);
assert.match(st, /if \(e\.target\.name === 'orbStyle'\)/);
const menu = ix.slice(ix.indexOf('id="actMenu"'), ix.indexOf('id="attTray"'));
assert.deepStrictEqual([...menu.matchAll(/am-head">([^<]+)</g)].map(m => m[1]), ['AGENTS AT WORK', 'YOUR DAY', 'LEARN', 'CREATE', 'PEOPLE &amp; NEWS', 'BIG SCREEN &amp; FUN']);
assert.strictEqual((menu.match(/data-act="/g) || []).length, 22); assert.match(menu, /id="amFind"/); assert.match(R('renderer/hud.js'), /function filterActMenu\(\)/);
assert.match(main, /ipcMain\.on\('hud:move'/); assert.match(R('renderer/hud.css'), /html\.win \.settings-head \{ -webkit-app-region: no-drag;/); assert.match(R('renderer/hud.js'), /api\.hudMove\?\.\(dx, dy\)/);
ok('orb style in the shop\'s orb skins; ☰ menu grouped (22 items, 6 groups) and searchable; Windows Settings moves by script');

assert.ok(require('./_version').atLeast('4.8.2')); assert.ok(JSON.parse(R('docs/whats-new/changes.json')).some(c => c.version === '4.8.2'));
assert.match(R('docs/companion/sw.js'), /n28c-shell-v4\.[89]\.\d/);
ok('version 4.8.2');
console.log(`v4.8.2: ${n} checks passed`);
