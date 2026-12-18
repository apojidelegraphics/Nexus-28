// 4.8.0 "Jarvis": detailed orbs + classic toggle, new skins, signature orbs, the Command Center, N28C Mission display
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0; const ok = t => { n++; console.log('  ✓ ' + t); };
const main = R('main.js'), preload = R('preload.js'), hud = R('renderer/hud.js'), orbSrc = R('renderer/orb.js');

// ---------- the orb engine, run against a fake canvas so every skin and mode draws without throwing
function fakeCtx() {
  const grad = { addColorStop() {} };
  return new Proxy({}, { get: (t, k) => k in t ? t[k] : /^create/.test(k) ? () => grad : k === 'measureText' ? () => ({ width: 5 }) : () => {}, set: (t, k, v) => { t[k] = v; return true; } });
}
const frames = [];
const ctxSandbox = { window: { devicePixelRatio: 2, addEventListener() {} }, document: { hidden: false, createElement: () => ({ getContext: () => fakeCtx(), width: 0, height: 0 }) },
  getComputedStyle: () => ({ width: '200px' }), requestAnimationFrame: f => frames.push(f), setTimeout: f => frames.push(f), Math, console };
vm.runInNewContext(orbSrc, ctxSandbox);
const NO = ctxSandbox.window.NexusOrb;
const canvas = () => ({ getContext: () => fakeCtx(), getBoundingClientRect: () => ({ width: 200 }), isConnected: true, width: 0, height: 0 });
const skins = ['aurora', 'reactor', 'nebula', 'pulse', 'tide', 'prism', 'ember', 'pixel', 'vortex', 'crystal', 'eclipse', 'circuit', 'overlord', 'quasar', 'solar', 'glyph', 'hologram', 'crucible', ...NO.SKINS_480];
for (const skin of skins) for (const mode of ['idle', 'thinking', 'speaking', 'listening', 'error']) for (const detail of [true, false]) {
  frames.length = 0;
  const o = NO.create(canvas(), { skin, detail, label: 'paragon · online' }); o.setMode(mode); o.setLevel(.8); o.pulse(.5);
  for (let i = 0; i < 6 && frames.length; i++) frames.shift()();
  o.stop();
}
assert.deepStrictEqual([...NO.SKINS_480].sort(), ['arc', 'globe', 'gyro', 'halo', 'neural', 'singularity', 'sonar', 'storm']);
assert.match(orbSrc, /setDetail\(on\)/); assert.match(orbSrc, /setLabel\(txt\)/); assert.match(orbSrc, /document\.hidden\) \{ if \(running/);
ok(`every skin (${skins.length}) draws in every mode, detailed and classic, with the new label, error mode and hidden-page pause`);

// ---------- classic toggle + signature orbs
assert.strictEqual(NO.detailOn({}), true); assert.strictEqual(NO.detailOn({ orbStyle: 'classic' }), false);
assert.strictEqual(NO.skinFor({ id: 'flash' }, { orbSkin: 'prism' }, true), 'prism');
assert.strictEqual(NO.skinFor({ id: 'flash' }, { orbSkin: 'prism', signatureOrbs: true }, true), 'storm');
assert.strictEqual(NO.skinFor({ id: 'paragon' }, { signatureOrbs: true }, false), 'arc');
assert.strictEqual(NO.skinFor({ id: 'axiom', apex: true }, { signatureOrbs: true, orbSkin: 'prism' }, true), 'crucible');
assert.strictEqual(NO.skinFor({ id: 'my-agent' }, { signatureOrbs: true, orbSkin: 'globe' }, false), 'aurora');
assert.match(main, /const SIGNATURE_ORBS = \{ solis: 'solar', neodela: 'nebula', flash: 'storm', lyte: 'halo', paragon: 'arc' \}/);
assert.match(main, /detail: s\.orbStyle !== 'classic'/); assert.match(main, /orbStyle: patch\.orbStyle === 'classic' \? 'classic' : 'detailed'/);
assert.match(hud, /orb\.setDetail\(window\.NexusOrb\.detailOn\(state\.settings\)\)/); assert.match(R('renderer/quick.js'), /NexusOrb\.skinFor\(active\(\)/);
ok('Detailed by default, Classic on request; signature orbs (Axiom keeps Crucible; your own agents keep your skin)');

// ---------- the new skins can be bought (same prices in the app, main and the SQL)
const cos = R('renderer/cosmetics.js'), sql = R('supabase/nexus-v4.8.0.sql');
const PRICES = { halo: 150, sonar: 400, gyro: 800, globe: 1100, neural: 1600, arc: 2000, storm: 2400, singularity: 3500 };
for (const [k, p] of Object.entries(PRICES)) {
  assert.match(main, new RegExp(`${k}: ${p}[,\\s}]`)); assert.match(cos, new RegExp(`\\['skin:${k}', '[^']+', ${p}\\]`)); assert.match(sql, new RegExp(`\\('skin:${k}', 'skin', '[^']+', ${p}, \\d+\\)`));
}
assert.match(sql, /on conflict \(id\) do update/); assert.strictEqual(R('docs/companion/orb.js').includes('SKINS_480'), true);
ok('eight new skins in the Cirkts shop with matching prices (app, main, Supabase), synced to N28C');

// ---------- Command Center: settings, system stats, data shaping
const CMD = require('../src/command');
const c0 = CMD.clean({});
assert.strictEqual(c0.style, 'solid'); assert.strictEqual(c0.display, 'primary'); assert.strictEqual(c0.layout.length, CMD.PANELS.length); assert.ok(c0.boot && c0.sounds && c0.ambient && c0.scan);
const c1 = CMD.clean({ style: 'glass', display: '12345', volume: 400, ambientMin: 0, layout: [{ id: 'news', side: 'l', on: false }, { id: 'bogus' }, { id: 'news', side: 'r' }], sounds: false });
assert.strictEqual(c1.style, 'glass'); assert.strictEqual(c1.display, '12345'); assert.strictEqual(c1.volume, 100); assert.strictEqual(c1.ambientMin, 1); assert.strictEqual(c1.sounds, false);
assert.deepStrictEqual(c1.layout[0], { id: 'news', side: 'l', on: false }); assert.strictEqual(c1.layout.length, CMD.PANELS.length); assert.ok(!c1.layout.some(x => x.id === 'bogus'));
assert.strictEqual(CMD.clean({ display: '"><script>' }).display, 'primary');
ok('Command Center settings are cleaned (style, screen, volume, idle minutes, a layout that always has every panel once)');
const b = CMD.parsePmset("Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1234)\t87%; discharging; 4:12 remaining present: true");
assert.deepStrictEqual([b.pct, b.charging, b.left], [87, false, '4:12']);
const b2 = CMD.parsePmset("Now drawing from 'AC Power'\n -InternalBattery-0 (id=1)\t100%; charged; 0:00 remaining present: true"); assert.ok(b2.charging && b2.pct === 100);
assert.strictEqual(CMD.parsePmset('No batteries'), null);
ok('battery from pmset (Mac), with charging and time left; no battery → nothing shown');
(async () => {
  const sys = CMD.createSys({ exec: async () => "-InternalBattery-0 (id=1)\t55%; charging; 1:02 remaining", platform: 'darwin' });
  const s = await sys.stats();
  assert.ok(s.cpu >= 0 && s.cpu <= 100 && s.mem.pct > 0 && s.mem.total > 0 && s.cores > 0); assert.strictEqual(s.battery.pct, 55); assert.ok(s.battery.charging);
  assert.ok(!JSON.stringify(s.net).match(/\d+\.\d+\.\d+\.\d+/));
  const w = CMD.createSys({ exec: async () => '81;2', platform: 'win32' }); assert.deepStrictEqual([(await w.stats()).battery.pct, (await w.battery()).charging], [81, true]);
  ok('system stats: CPU, memory, cores, uptime, battery (Mac + Windows), network without addresses');

  const now = Date.now();
  const cal = CMD.calView([{ title: 'Later', start: now / 1000 + 7200, end: now / 1000 + 9000 }, { title: 'Past', start: now / 1000 - 9000, end: now / 1000 - 7200 }, { title: 'Soon', start: now / 1000 + 600, end: now / 1000 + 1200 }]);
  assert.deepStrictEqual(cal.map(e => e.title), ['Soon', 'Later']);
  const mv = CMD.missionView({ id: 'm1', goal: 'Plan a trip', status: 'running', round: 2, budget: 600000, elapsed: 120000, activity: Array.from({ length: 12 }, (_, i) => ({ label: 'Step ' + i, tool: 'web_search', status: 'done' })) });
  assert.strictEqual(mv.steps.length, 8); assert.strictEqual(mv.steps[7].label, 'Step 11'); assert.strictEqual(CMD.missionView(null), null);
  assert.strictEqual(CMD.homeView({ role: 'off' }), null);
  const hv = CMD.homeView({ role: 'server', serverName: 'Den', server: { running: true, devices: [{ online: true }, { online: false }], agents: { on: 2 }, lastBackup: { at: 5 } } });
  assert.deepStrictEqual([hv.online, hv.devices, hv.devicesOn, hv.agents, hv.backupAt], [true, 2, 1, 2, 5]);
  assert.strictEqual(CMD.shortTask({ id: 't', label: 'x'.repeat(200), agent: { name: 'Flash', color: '#fd0', key: 'secret' }, status: { k: 'run', p: 33.3 } }).label.length, 80);
  assert.ok(!JSON.stringify(CMD.shortTask({ id: 't', agent: { name: 'A', key: 'secret' }, status: {} })).includes('secret'));
  assert.deepStrictEqual(CMD.newsView([{ kind: 'update', title: "Nexus '28 4.8.0", headline: 'Jarvis', at: 1, key: 'u:4.8.0', body: 'long' }]), [{ kind: 'update', title: "Nexus '28 4.8.0: Jarvis", at: 1, key: 'u:4.8.0' }]);
  ok('panel data: upcoming events only, the last 8 mission steps, Home status, tasks and news trimmed to what the panels show');

  // main wiring
  for (const ch of ['cmd:open', 'cmd:close', 'cmd:toggle', 'cmd:data', 'cmd:displays', 'cmd:layout']) assert.match(main, new RegExp(`ipcMain\\.handle\\('${ch}'`));
  assert.match(main, /ipcMain\.handle\('deskw:extra', \(\) => deskExtra\(\)\)/); assert.match(main, /async function deskExtra\(\{ visitors = true \} = \{\}\)/);
  assert.match(main, /hotkeyCommand: 'command'/); assert.match(R('src/store.js'), /hotkeyCommand: 'Alt\+Shift\+C'/);
  assert.match(main, /setAlwaysOnTop\(true, 'screen-saver'\)/); assert.match(main, /transparent: glass/); assert.match(main, /c\.display === 'cursor'/);
  assert.match(main, /for \(const w of \[hud, quick, quickChat, commandWin\]\)/);
  assert.match(preload, /command: \{ open: o => call\('cmd:open'/);
  assert.ok(main.indexOf('let commandWin = null;') < main.indexOf('function broadcast('));
  ok('main: the window (solid or see-through, on the screen you pick, above everything), its data, hotkey and layout saving');

  // renderer
  const html = R('renderer/command.html'), js = R('renderer/command.js'), css = R('renderer/command.css'); new vm.Script(js);
  assert.match(html, /connect-src 'none'/); assert.ok(html.indexOf('orb.js') < html.indexOf('command.js'));
  for (const id of ['clock', 'system', 'calendar', 'goals', 'tasks', 'mission', 'music', 'home', 'transcript', 'news']) { assert.match(js, new RegExp(`\\b${id}: \\{ title:`)); assert.ok(CMD.PANELS.some(p => p.id === id)); }
  assert.match(js, /new AudioContext\(\)/); assert.match(js, /SCANNING SCREEN/); assert.match(js, /setAmbient\(true\)/); assert.match(js, /api\.command\.layout\(list\)/); assert.match(js, /'boot'\) !== '0'/);
  assert.match(js, /api\.confirmReply\(c\.callId, yes\)/); assert.match(js, /data-pin/); assert.match(css, /\[hidden\] \{ display: none !important; \}/);
  assert.doesNotMatch(js, /localStorage|innerHTML = [^;]*m\.content(?!.*esc)/);
  ok('renderer: ten panels, sounds, scan sweep, ambient, layout editor, boot, answer cards, tool approvals');

  // voice/typed intent, menus, settings
  const sb = { window: {} }; vm.runInNewContext(R('renderer/chatctx.js'), sb); const ci = sb.window.NexusChat.commandIntent;
  for (const t of ['go fullscreen', 'Go full screen.', 'open the command center', 'hey nexus enter jarvis mode', 'show me the command centre', 'fullscreen']) assert.strictEqual(ci(t), 'open', t);
  for (const t of ['exit fullscreen', 'close the command center', 'leave full screen mode please']) assert.strictEqual(ci(t), 'close', t);
  for (const t of ['how do I go fullscreen in Safari?', 'what is a command center', 'fullscreen video tips']) assert.strictEqual(ci(t), null, t);
  assert.match(hud, /window\.NexusChat\.commandIntent\?\.\(text\)/); assert.match(R('renderer/quickchat.js'), /commandIntent\?\.\(text\)/);
  assert.match(R('renderer/index.html'), /data-act="command"/); assert.match(R('renderer/index.html'), /data-slot="hotkeyCommand"/); assert.match(R('renderer/index.html'), /id="commandCard"/);
  assert.match(R('renderer/settings.js'), /'@command': \(\) => api\.command\?\.open\(\)/); assert.match(R('renderer/settings.js'), /function paintJarvis\(\)/);
  ok('"go fullscreen" / "exit fullscreen" by voice or typing (questions about fullscreen still go to the agent); ☰, hotkey, Settings and search');

  // N28C + guide + smoke registered
  const n48 = R('docs/companion/n48.js'); new vm.Script(n48);
  assert.match(R('docs/companion/index.html'), /n444\.js"><\/script>\n<script src="n48\.js">/); assert.match(R('docs/companion/sw.js'), /'\.\/n48\.js'/); assert.match(R('docs/companion/sw.js'), /n28c-shell-v4\.[89]\.\d/);
  assert.match(n48, /wakeLock/); assert.match(n48, /detail: true/);
  const g = R('src/guide.js'); assert.match(g, /com\.apple\.liveactivitiesd AppAuthorizationRecords -dict-add com\.apple\.accessibility\.AXVisualSupportAgent -int 0/); assert.match(g, /NSStatusItem VisibleCC Item-0/); assert.match(g, /'Command Center'/);
  assert.match(R('scripts/run-smokes.js'), /'command-smoke'/);
  ok('N28C Mission display (orb, tasks, transcript, keeps the screen on); guide has the beta-3 App Control commands; smoke registered');
  assert.ok(require('./_version').atLeast('4.8.0')); assert.ok(JSON.parse(R('docs/whats-new/changes.json')).some(c => c.version === '4.8.0' && c.highlights.length >= 8));
  ok('version 4.8.0 (or newer) with its changelog');
  console.log(`v4.8.0: ${n} checks passed`);
})().catch(e => { console.error(e); process.exit(1); });
