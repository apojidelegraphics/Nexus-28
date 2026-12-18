// 4.8.3: "Hey {agent}", pause/resume/stop speech, N28C Command Center: tap to talk, swipe up to open on the computer,
// faster updates, two-to-a-row panels, music icons; ambient orb centered
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0; const ok = t => { n++; console.log('  ✓ ' + t); };
const main = R('main.js');
(async () => {
  // ---------- Hey {agent}
  const WN = require('../src/wakenames');
  const L = WN.agentWords([{ id: 'paragon', handle: 'paragon' }, { id: 'lyte', handle: 'lyte' }, { id: 'axiom', handle: 'axiom', apex: true }, { id: 'neodela', handle: 'neodela' }, { id: 'my-bob', handle: 'bob', name: 'Bobby', custom: true }, { id: 'old', handle: 'old', legacy: true }]);
  assert.deepStrictEqual(L.map(x => x.id), ['paragon', 'lyte', 'axiom', 'neodela', 'my-bob']);
  assert.strictEqual(WN.agentFrom('Hey Paragon, what time is it', L), 'paragon'); assert.strictEqual(WN.agentFrom('ok neo dela help', L), 'neodela');
  assert.strictEqual(WN.agentFrom('hey axium', L), 'axiom'); assert.strictEqual(WN.agentFrom('hey light', L), 'lyte'); assert.strictEqual(WN.agentFrom('hey bobby', L), 'my-bob');
  assert.strictEqual(WN.agentFrom('Hey Nexus', L), null); assert.strictEqual(WN.agentFrom('the paragon of virtue', L), null);
  const re = WN.wakeRegex(L); assert.ok(re.test('hey paragon')); assert.ok(re.test('Hey Nexus')); assert.ok(!re.test('paragon is great'));
  assert.strictEqual(WN.afterWake('Hey Lyte, what is the weather like', L), 'what is the weather like');
  assert.ok(WN.allWords(L).length <= 40 && !WN.allWords(L).includes('nexus'));
  const sw = R('native/NexusCore.swift'); assert.match(sw, /func start\(any: Bool = false, names: \[String\] = \[\]/); assert.match(sw, /req\.contextualStrings = hints/); assert.match(sw, /emit\(\["event": "wake", "text": text\]\)/);
  assert.match(sw, /names: \(msg\["names"\] as\? \[String\]\) \?\? \[\]/);
  assert.match(main, /helper\.send\(\{ cmd: 'wake_start', any: wakeAny\(\), names(, bare)? \}\)/); assert.match(main, /const list = wakeList\(\), who = WN\.agentFrom\(text, list(, \{ bare: wakeAny\(\) \})?\);/); assert.match(main, /WN\.wakeRegex\(wakeList\(\)(, \{ bare: wakeAny\(\) \})?\)\.test\(text\)/);
  assert.match(R('renderer/settings.js'), /data-wakeagents/);
  ok('"Hey Paragon", "Hey Lyte"… wake Nexus and switch to that agent (sound-alikes, your own agents, Mac helper hints, Windows pattern, a switch in Settings)');

  // ---------- pause / resume / stop
  const V = R('src/voice.js'); assert.match(V, /sayProc\.kill\('SIGSTOP'\)/); assert.match(V, /sayProc\.kill\('SIGCONT'\)/); assert.match(V, /if \(sayPaused && process\.platform !== 'win32'\) sayProc\.kill\('SIGCONT'\); sayProc\.kill\('SIGTERM'\);/);
  const vc = R('renderer/voicecap.js'); new vm.Script(vc);
  assert.match(vc, /function pause\(\)/); assert.match(vc, /function resume\(\)/); assert.match(vc, /toggle\(\) \{ return paused \? resume\(\) : pause\(\); \}/); assert.match(vc, /api\.voice\?\.onToggle\?\./);
  assert.match(vc, /\(engine === 'system' && !!window\.nexusPlatform\?\.win\)/);
  // a speaker with audio: pause → resume → stop (in a small fake window)
  const played = []; const audios = [];
  class FakeAudio { constructor() { this.paused = true; audios.push(this); } play() { this.paused = false; played.push('play'); return Promise.resolve(); } pause() { this.paused = true; played.push('pause'); } }
  let toggleCb = null;
  const sb = { window: { nexusPlatform: { win: false } }, Audio: FakeAudio, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} }, Blob: class {}, AudioContext: undefined, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout, console };
  vm.runInNewContext(vc, sb);
  const api = { voice: { onToggle: f => { toggleCb = f; }, speak: async () => ({ ok: true, audio: new Uint8Array(4), mime: 'audio/mpeg' }), stopSpeaking() {}, chunks: async () => ({ chunks: [] }) } };
  const sp = sb.window.NexusVoice.createSpeaker(api, { getSettings: () => ({ voice: { tts: 'openai' } }) });
  const states = []; sp.onState(s => states.push(s));
  const done = sp.speak('hello there');
  await new Promise(r => setTimeout(r, 10));
  assert.ok(sp.speaking); toggleCb({ action: 'pause' }); assert.ok(sp.paused && audios[0].paused);
  toggleCb({ action: 'toggle' }); assert.ok(!sp.paused && !audios[0].paused);
  toggleCb({ action: 'stop' }); await done; assert.ok(!sp.speaking && states.some(s => s.paused) && states[states.length - 1].speaking === false);
  assert.match(main, /hotkeyPauseSpeech: 'pauseSpeech'/); assert.match(R('src/store.js'), /hotkeyPauseSpeech: 'Alt\+Shift\+P'/); assert.match(main, /broadcast\('speech:toggle'/);
  assert.match(R('renderer/hud.js'), /bar\.className = 'speak-ctl'/); assert.match(R('renderer/command.js'), /id="ccPause"/); assert.match(R('renderer/command.js'), /\(e\.key === 'p' \|\| e\.key === 'P'\) && speaker\.speaking/);
  ok('pause / resume / stop while Nexus talks: the chat window bar, the Command Center (P), Alt+Shift+P anywhere; the Mac voice pauses too');

  // ---------- N28C
  const n48 = R('docs/companion/n48.js'); new vm.Script(n48);
  assert.match(n48, /function tapOrb\(\)/); assert.match(n48, /startTalk\(\)/); assert.match(n48, /if \(dy < -60 && Date\.now\(\) - t0 < 900\) return openOnComputer\(\);/);
  assert.match(n48, /request\('show_chat', \{ convId: S\.openChat\?\.id \|\| '' \}/); assert.match(main, /if \(op === 'show_chat'\)/);
  assert.match(n48, /request\('cc_watch', \{\}, 15000\)/); assert.match(main, /function ccWatch\(\)/); assert.match(main, /ccWatchT = setInterval\(tick, 15e3\)/);
  assert.match(n48, /ICON\.prev/); assert.doesNotMatch(n48, /⏮|⏯|⏭/); assert.match(n48, /@keyframes n48in\{from\{opacity:0\}\}/);
  // the two-to-a-row rule, run on its own
  const pair = ids => { const wide = new Set(['chat']), half = []; const flush = () => { if (half.length % 2) wide.add(half[half.length - 1]); half.length = 0; }; for (const id of ids) { if (wide.has(id)) flush(); else half.push(id); } flush(); return ids.filter(i => wide.has(i)); };
  assert.ok(n48.includes("const wide = new Set(['chat']), half = [];"));
  assert.deepStrictEqual(pair(['system', 'next', 'goals', 'streak', 'tasks', 'mission', 'music', 'chat']), ['music', 'chat']);
  assert.deepStrictEqual(pair(['system', 'chat', 'goals', 'streak']), ['system', 'chat']);
  ok('N28C Command Center: tap the orb to talk, swipe up to open the chat on the computer, fresh numbers every 15 s, two to a row, music icons');

  assert.match(R('renderer/command.css'), /body\.ambient \.cc-center \{ justify-content: center; \}/);
  assert.ok(require('./_version').atLeast('4.8.3')); assert.match(R('docs/companion/sw.js'), /n28c-shell-v4\.[89]\.\d/);
  ok('ambient orb centered; version 4.8.3');
  console.log(`v4.8.3: ${n} checks passed`);
})().catch(e => { console.error(e); process.exit(1); });
