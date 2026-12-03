// 4.8.1: Hey Nexus in the Command Center, layout fixes, CPU temperature, N28C command center, stability fixes
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0; const ok = t => { n++; console.log('  ✓ ' + t); };
const main = R('main.js'), js = R('renderer/command.js'), css = R('renderer/command.css'), preload = R('preload.js');
(async () => {
  // ---------- Hey Nexus
  assert.match(main, /function wakeWanted\(\) \{ return \(!!store\.getSettings\(\)\.wakeWord \|\| commandOpen\(\)\)/);
  assert.match(main, /function onWakeWord\(text = ''\) \{\n  if \(commandOpen\(\)\) \{/); assert.strictEqual((main.match(/onWakeWord\(/g) || []).length, 3); assert.doesNotMatch(main, /recordMetric\('wake'\); triggerQuick\('wake'\)/);
  // the "rest of the sentence" pick-up, run on its own
  const m = main.match(/const rest = String\(text \|\| ''\)\.replace\((\/.*\/i), ''\)\.trim\(\);/); assert.ok(m);
  const re = eval(m[1]);
  assert.strictEqual('Hey Nexus, what is next today?'.replace(re, '').trim(), 'what is next today?'); assert.strictEqual('hey nexus'.replace(re, '').trim(), '');
  assert.match(preload, /onWake: on\('cmd:wake'\)/); assert.match(js, /api\.command\.onWake\?\.\(async \(\{ text \} = \{\}\)/); assert.match(js, /api\.command\.rewake\(\)/);
  assert.match(js, /id="ccVoice"/); assert.match(js, /id="ccKb"/); assert.match(js, /Say “Hey Nexus”/); assert.match(main, /setTimeout\(syncWake, 300\)/);
  ok('Hey Nexus: always on while the Command Center is open, goes there (not Quick Ask), "Hey Nexus, question" in one go; voice-first bar with ⌨');

  // ---------- layout + reopen
  assert.match(js, /function fitPanels\(\)/); assert.match(js, /new ResizeObserver\(fitSoon\)/); assert.match(css, /\.cc-col > \.pn \{ zoom: var\(--pz, 1\); \}/); assert.match(css, /justify-content: space-between/);
  assert.match(css, /\.cc-edit \{ position: fixed; left: 50%; top: 58px;/); assert.match(js, /const n = pts\.length - 1;/);
  assert.match(main, /function reopenCommand\(\)/); assert.match(main, /w\.once\('closed', \(\) => \{ setTimeout\(\(\) => \{ cmdReopening = false; openCommand\(\{ boot: false, reopen: true \}\)/);
  assert.match(js, /api\.command\.reopen\(\)/); assert.doesNotMatch(js, /await api\.command\.close\(\); api\.command\.open/);
  assert.match(main, /if \(commandWin === w\) \{ commandWin = null;/); assert.match(main, /setTimeout\(fit, 250\)/); assert.match(main, /vibrancy: 'fullscreen-ui'/);
  assert.match(main, /cmdHudWasVisible && hud && !hud\.isDestroyed\(\)\) hud\.show\(\)/);
  ok('panels fill the columns; style/screen change waits for the old window, reopens full-screen; the chat window hides and comes back');

  // ---------- temperature
  const CMD = require('../src/command');
  assert.deepStrictEqual(CMD.parseThermal('{"c": 48.26, "state": "nominal", "sensors": 9}'), { c: 48.3, state: 'nominal' });
  assert.deepStrictEqual(CMD.parseThermal('{"c": null, "state": "fair"}'), { c: null, state: 'fair' }); assert.strictEqual(CMD.parseThermal('nope'), null);
  let calls = 0;
  const mac = CMD.createSys({ platform: 'darwin', thermalBin: '/x/apoji-thermal', exec: async (c) => { if (c === '/x/apoji-thermal') { calls++; return '{"c": 51.5, "state": "nominal"}'; } return ''; } });
  assert.strictEqual((await mac.stats()).temp.c, 51.5); await mac.temp(); assert.strictEqual(calls, 1, 'cached for 15 s');
  const win = CMD.createSys({ platform: 'win32', exec: async c => c === 'powershell' ? '3132' : '' }); assert.strictEqual((await win.temp()).c, 40.1);
  const lin = CMD.createSys({ platform: 'linux', readFile: async f => /thermal_zone0/.test(f) ? '45000\n' : (() => { throw new Error('no'); })() }); assert.strictEqual((await lin.temp()).c, 45);
  const none = CMD.createSys({ platform: 'linux', readFile: async () => { throw new Error('no'); } }); assert.strictEqual(await none.temp(), null);
  const sw = R('native/Thermal.swift'); assert.match(sw, /IOHIDEventSystemClientCreate/); assert.match(sw, /thermalState/); assert.match(R('scripts/build-helper.sh'), /build-thermal\.sh/);
  assert.match(R('scripts/build-thermal.sh'), /exit 0\n$/); assert.match(R('package.json'), /"apoji-thermal"/); assert.match(js, /meter\('TEMP'/);
  ok('CPU temperature: Mac (its own small tool, built separately so a failure can\'t break anything), Windows, Linux; thermal state as a fallback');

  // ---------- N28C
  const n48 = R('docs/companion/n48.js'), app = R('docs/companion/app.js'); new vm.Script(n48);
  assert.match(app, /const online = \(\) => S\.direct\.ok \|\| Date\.now\(\) - S\.lastSeen < 300e3;/); assert.match(app, /const devFresh = d => Date\.now\(\) - d\.seen < 300e3;/);
  assert.match(n48, /function isOn\(\)/); for (const t of ['SYSTEM', 'NEXT UP', 'THIS WEEK', 'STREAK', 'AGENT TASKS', 'MISSION', 'NOW PLAYING', 'TRANSCRIPT']) assert.ok(n48.includes(`<h5>${t}`), t);
  assert.match(main, /cc: cmdLiveFor\(\)/); assert.match(main, /function cmdLiveFor\(\)/); assert.match(R('docs/companion/sw.js'), /n28c-shell-v4\.8\.1/);
  ok('N28C command center: system, weather, next up, goals, streak, tasks, mission, music, chat; "online" matches the header, 5-minute grace');

  // ---------- stability
  const cloud = R('src/cloud.js');
  assert.match(cloud, /if \(auth\) await this\.ensureFresh\(\);/); assert.match(cloud, /async forceRefresh\(\)/); assert.match(cloud, /res\.status === 401 && await this\.forceRefresh\(\)/);
  // behaviour: an expired token → refresh once → retry
  const { NexusCloud } = require('../src/cloud.js');
  const c = Object.create(NexusCloud.prototype); c.url = 'https://x'; c.key = 'k'; c.session = { accessToken: 'old', expiresAt: Date.now() + 3600e3 };
  c.restore = async () => { c.session = { ...c.session, accessToken: 'new' }; };
  const seen = []; const realFetch = global.fetch;
  global.fetch = async (_u, o) => { seen.push(o.headers.Authorization); return o.headers.Authorization === 'Bearer old' ? { ok: false, status: 401, text: async () => '{"code":"PGRST303","message":"JWT expired"}' } : { ok: true, status: 200, json: async () => [1] }; };
  assert.deepStrictEqual(await c.rest('desktop_chats?select=id', { auth: true }), [1]); assert.deepStrictEqual(seen, ['Bearer old', 'Bearer new']);
  global.fetch = realFetch;
  assert.match(main, /function companionPublish\(why = ''\)/); assert.match(main, /setTimeout\(cameBack, 2500\)/); assert.match(main, /powerMonitor\.on\('resume', \(\) => setTimeout\(cameBack, 4000\)\)/);
  assert.match(main, /!flagOn\('continue_on'\) \|\| !isOnline\(\)\) return;/); assert.match(main, /handoffSkip = Math\.min\(10, handoffFails\)/);
  assert.match(main, /if \(was !== orbSel\.status \+ orbSel\.error\) log\('highlight orb'/); assert.match(main, /\[1, 1, 2, 5, 10\]\[orbSel\.tries - 1\] \|\| 15/);
  assert.match(main, /if \(why === 'display-metrics-changed' && sig === deskSig\) return;/);
  ok('stability: sign-in refreshed before sync (and once more on "JWT expired"), phone told on wake/online with a retry, quieter handoff/orb retries, no widget shuffle on menu-bar changes');

  assert.ok(require('./_version').atLeast('4.8.1')); assert.ok(JSON.parse(R('docs/whats-new/changes.json')).some(c => c.version === '4.8.1' && c.highlights.length >= 6));
  ok('version 4.8.1 with its changelog');
  console.log(`v4.8.1: ${n} checks passed`);
})().catch(e => { console.error(e); process.exit(1); });
