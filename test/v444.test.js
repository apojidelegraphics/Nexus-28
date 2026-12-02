// 4.4.4: agents who know the crew, Agent Tasks from N28C, each agent's own pace, better Text to Speech, Hacker Typer,
// the Claude Code connector, Windows window buttons and corners, menu order, Axiom escape notifications, and fixes
const assert = require('assert'), fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0; const ok = t => { n++; console.log('  ✓ ' + t); };
const main = R('main.js'), hud = R('renderer/hud.js'), css = R('renderer/hud.css'), preload = R('preload.js');

// ---------- each agent's pace
const { AgentTasks, statusOf, PACE } = require('../src/agenttasks');
assert.ok(PACE.flash[1] < PACE.lyte[0] && PACE.lyte[1] < PACE.neodela[0], 'Flash < Lyte < Neodela');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nx444-'));
const effOf = (id, r) => new AgentTasks({ file: path.join(tmp, id + r + '.json'), rnd: () => r }).start({ ms: 600e3, agent: { id, name: id } }).eff;
assert.ok(effOf('flash', 1) <= 600e3 * 0.45 && effOf('neodela', 0) >= 600e3 * 0.88 && effOf('lyte', 0.5) > effOf('flash', 1));
ok('Flash finishes way early, Lyte in the middle, Neodela almost never early');

// ---------- the end notification reads the status at the end time (no "failed" for a success)
(async () => {
  let ended = null;
  const T = new AgentTasks({ file: path.join(tmp, 'end.json'), rnd: () => 0.5, onEnd: t => { ended = t; } });
  const t = T.start({ ms: 1000, agent: { id: 'flash', name: 'Flash' } });
  t.verifyMs = 0; T.tasks[0].verifyMs = 0; T.arm(T.tasks[0]);
  await new Promise(r => setTimeout(r, t.eff + 300));
  assert.ok(ended && ended.status.k === 'ok', 'succeeded, says succeeded: ' + ended?.status.k);
  assert.match(R('src/agenttasks.js'), /statusOf\(t, endTime\(t\) \+ 1\)/);
  assert.match(main, /t\.status\.k === 'stop'|status\.k !== 'stop'|k === 'stop'/);
  ok('Agent Task notifications say SUCCESS when it succeeded');

  // ---------- agents know the crew
  const { crewNote } = require('../src/personas');
  const crew = [{ id: 'paragon', name: "Nexus '28 Paragon", handle: 'paragon', tag: 'agentic flagship', tier: 'Pro', agentic: true }, { id: 'flash', name: "Nexus '28 Flash", handle: 'flash', tag: 'fast', tier: 'Free', agentic: false }];
  const note = crewNote({ id: 'flash' }, crew);
  assert.match(note, /YOUR CREW/); assert.match(note, /@paragon/); assert.match(main, /crew: crewOf\(all\)/);
  assert.match(R('docs/try/try.js'), /crew|CREW/);
  ok('every agent knows the others (name, handle, plan, what they do) and points you to a better fit');

  // ---------- regenerate in place, your own reports, [hidden], DnD dot, What's New box
  assert.match(hud, /regen: !!regenerate/); assert.match(hud, /current\?\.regen && current\.convId === conv\?\.id/);
  assert.match(main, /user_id=eq\.\$\{encodeURIComponent\(cloud\.session\.user\.id\)\}/);
  assert.match(R('docs/companion/app.js'), /\.eq\('user_id', S\.user\.id\)/);
  for (const f of ['renderer/hud.css', 'renderer/tasks.css', 'renderer/mindmap.css']) assert.match(R(f), /\[hidden\]\s*\{\s*display:\s*none\s*!important/, f);
  assert.match(css, /\.pf-pres \.nxp-on[^}]*aspect-ratio:\s*1/); assert.match(css, /\.wn-pop \.modal-box[^}]*max-height/);
  ok('regenerate replaces the answer; Your reports are only yours; no empty gold bar; round DnD dot; What\'s New fits');

  // ---------- Windows: buttons, corners, see-through
  assert.match(R('renderer/index.html'), /id="btnMin"[\s\S]*id="btnMax"/);
  assert.match(main, /const winFrame = /); assert.match(main, /roundedCorners: true/); assert.match(main, /winMaterial\(/);
  assert.match(css, /html:not\(\.win\) \.win-btns \{ display: ?none/);
  assert.match(main, /ipcMain\.on\('win:ctl'[\s\S]{0,300}w === hud/);
  ok('Windows: minimize / maximize on the chat window, native corners and acrylic see-through');

  // ---------- N28C: Agent Tasks, both computers kept
  const n444 = R('docs/companion/n444.js'), idx = R('docs/companion/index.html'), sw = R('docs/companion/sw.js');
  assert.ok(idx.indexOf('n43.js') < idx.indexOf('n444.js')); assert.match(sw, /'\.\/n444\.js'/); assert.match(sw, /n28c-shell-v4\.(4\.4|5\.\d)/);
  assert.match(n444, /request\('task_start'/); assert.match(n444, /request\('task_stop'/); assert.doesNotMatch(n444, /const CSS\b/);   // 4.5.0 redesign keeps request ops
  assert.match(main, /task_start/); assert.match(main, /source: 'phone'/); assert.match(main, /companion\.put\('device:' \+ d\.id/); assert.match(main, /setInterval\(deviceCheckIn/);
  assert.match(R('docs/companion/app.js'), /knownDevices/);
  new vm.Script(n444);
  ok('N28C shows, starts and stops Agent Tasks, and keeps both computers listed');

  // ---------- Text to Speech
  const voice = require('../src/voice');
  const say = voice.speakable('## Done 🎉\nNexus \'28 is ~40% faster → great (mostly). e.g. now & later — ok?\n| A | B |\n|---|---|\n| 1 | 2 |\n[[slnc 500]] #3 1920x1080');
  assert.doesNotMatch(say, /🎉|[|#~→—\[\]]/); assert.match(say, /about 40 percent/); assert.match(say, /for example/); assert.match(say, / and /);
  assert.match(say, /Nexus 28/); assert.match(say, /A, B\. 1, 2\./); assert.match(say, /number 3/); assert.match(say, /1920 by 1080/); assert.doesNotMatch(say, /slnc/);
  const long = 'This is a sentence that goes on for a while. '.repeat(120);
  const parts = voice.speechChunks(long);
  assert.ok(parts.length > 2 && parts[0].length <= 220 && parts.every(p => p.length <= 1400 && /\.$/.test(p)), 'sentence pieces');
  assert.strictEqual(parts.join(' ').replace(/\s+/g, ' '), long.trim().replace(/\s+/g, ' '));
  assert.ok(voice.speechChunks('word '.repeat(700)).every(p => p.length <= 1400));
  assert.match(main, /ipcMain\.handle\('voice:chunks'/); assert.match(preload, /chunks: \(text, purpose\) => call\('voice:chunks'/);
  const vc = R('renderer/voicecap.js'); assert.match(vc, /my !== gen/); assert.match(vc, /clean: true, prev:/);
  ok('Text to Speech: says things the way a person would, plays long replies in pieces, never talks over itself');

  // ---------- Hacker Typer
  const hk = R('renderer/hacker.js'); new vm.Script(hk);
  assert.match(main, /ipcMain\.handle\('hacker:open'/); assert.match(preload, /hacker: \{ open: \(\) => call\('hacker:open'\) \}/);
  assert.match(R('renderer/index.html'), /data-act="hacker"/); assert.match(hud, /a === 'hacker'/); assert.match(hud, /'Hacker Typer'|'Nexus Terminal'/);
  assert.match(hk, /ACCESS GRANTED/); assert.match(hk, /ACCESS DENIED/); assert.match(hk, /Escape/);
  assert.doesNotMatch(R('renderer/hacker.html'), /https?:\/\/(?!www\.w3)/, 'nothing loads from the web');
  ok('Hacker Typer opens in its own window (☰ and ⌘K), types made-up code, Esc closes');

  // ---------- Claude Code connector
  const cc = require('../src/mcp').PRESETS.find(p => p.preset === 'claudecode');
  assert.ok(cc && cc.command === 'claude' && cc.args.join(' ') === 'mcp serve');
  ok('Claude Code connector preset (claude mcp serve)');

  // ---------- menu order and Axiom notifications (SQL)
  const sql = R('supabase/nexus-v4.4.4.sql');
  assert.match(sql, /add column if not exists sort int/); assert.match(sql, /admin_agent_order_set\(p_order text\[\]\)/); assert.match(sql, /agent_settings_can\(\)/);
  assert.match(sql, /after update of escaped_at on public\.apex_cage/); assert.match(sql, /'admins'/);
  assert.match(R('src/cloud.js'), /sort/); assert.match(main, /const sortOf = /);
  ok('menu order from Apoji Admin; Axiom escape and capture notifications');

  // ---------- version
  assert.match(require('../package.json').version, /^4\.(4\.4|[56]\.\d+)$/);
  assert.ok(JSON.parse(R('docs/whats-new/changes.json')).some(c => c.version === '4.4.4'));
  assert.match(R('docs/try/sw.js'), /nexus-try-4\.4\.4/);
  ok('version 4.4.4');
  console.log(`\n${n} 4.4.4 checks passed`); process.exit(0);   // the tasks above hold timers
})().catch(e => { console.error(e); process.exit(1); });
