// 4.8.4: just the name, richer Morning Brief (+ N28C, Test Run), screen capture fix, News fixes, draggable CC panels,
// first-time help and accessibility
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0; const ok = t => { n++; console.log('  ✓ ' + t); };
const main = R('main.js');
(async () => {
  // just the name
  const WN = require('../src/wakenames');
  const L = WN.agentWords([{ id: 'paragon', handle: 'paragon' }, { id: 'lyte', handle: 'lyte' }, { id: 'flash', handle: 'flash' }, { id: 'solis', handle: 'solis' }]);
  assert.strictEqual(WN.agentFrom('Paragon open notes', L, { bare: true }), 'paragon'); assert.strictEqual(WN.agentFrom('flash what is 2 plus 2', L, { bare: true }), 'flash');
  assert.strictEqual(WN.agentFrom('Paragon open notes', L), null, 'off unless "just the name" is picked');
  assert.strictEqual(WN.agentFrom('light the candle', L, { bare: true }), null); assert.strictEqual(WN.agentFrom('solace is nice', L, { bare: true }), null);
  assert.strictEqual(WN.agentFrom('I said paragon', L, { bare: true }), null, 'only as the first word');
  assert.ok(WN.wakeRegex(L, { bare: true }).test('Paragon, hi') && !WN.wakeRegex(L).test('Paragon, hi') && !WN.wakeRegex(L, { bare: true }).test('the light is on'));
  assert.strictEqual(WN.afterWake('Paragon, what is the time', L), 'what is the time');
  const sw = R('native/NexusCore.swift'); assert.match(sw, /func start\(any: Bool = false, names: \[String\] = \[\], bare: \[String\] = \[\]\)/); assert.match(sw, /bare: \(msg\["bare"\] as\? \[String\]\) \?\? \[\]/);
  assert.match(main, /bare = wakeAny\(\) \? WN\.bareWords\(wakeList\(\)\) : \[\]/); assert.match(main, /WN\.agentFrom\(text, list, \{ bare: wakeAny\(\) \}\)/);
  ok('just the name works at the start of what you say (with "or just the name" picked); everyday sound-alikes still need "Hey"');

  // Morning Brief
  const B = require('../src/brief');
  const facts = await B.gather({ sections: {}, settings: { web: { enabled: false } }, deps: {
    rss: async () => '<rss><item><title>Moon base opens - AP</title><link>https://n.ws/1</link><source url="x">AP</source></item><item><title>Rain all week</title><link>https://n.ws/2</link></item><item><title>Moon base opens - AP</title><link>https://n.ws/3</link><source url="x">AP</source></item></rss>',
    apoji: async () => [{ kind: 'update', title: "Nexus '28 4.8.4: brief", url: 'https://a/u', at: Date.now() }, { kind: 'article', title: 'Old story', url: 'https://a/o', at: 1 }],
    plan: () => ({ goals: [{ text: 'Read 20 pages', done: false }, { text: 'Gym', done: true }], reminders: [{ at: Date.now() + 3600e3, title: 'Call Sam' }], streak: 9, due: 4, tasks: 1 }) } });
  const keys = facts.blocks.map(b => b.key);
  for (const k of ['headlines', 'apoji', 'goals', 'nexusReminders', 'tasks', 'streak']) assert.ok(keys.includes(k), k);
  assert.strictEqual(facts.data.headlines.length, 2, 'duplicates dropped'); assert.strictEqual(facts.data.headlines[0].title, 'Moon base opens'); assert.strictEqual(facts.data.apoji.length, 1, 'only fresh Apoji News when there is some');
  assert.ok(facts.data.timeline.some(e => /Call Sam/.test(e.title))); assert.ok(facts.data.next.some(x => /4 due flashcards/.test(x)));
  const w = B.briefWidgets(facts.data);
  for (const t of ['```nexus-timeline', '```nexus-steps', '**Headlines**', '[Moon base opens](https://n.ws/1)', '**From Apoji News**', '```nexus-next']) assert.ok(w.includes(t), t);
  for (const blk of w.match(/```nexus-[a-z]+\n([\s\S]*?)\n```/g)) JSON.parse(blk.replace(/^```nexus-[a-z]+\n/, '').replace(/\n```$/, ''));
  assert.match(B.briefPrompt({ blocks: facts.blocks, notes: [] }), /under 220 words/);
  assert.match(main, /content: \(res\.text \|\| '\(empty brief\)'\) \+ \(extras \? '\\n\\n' \+ extras : ''\)/); assert.match(main, /news: lastBriefData/);
  assert.match(R('docs/companion/n43.js'), /FROM APOJI NEWS/); assert.match(R('src/routines.js'), /apoji: true, goals: true/);
  ok('Morning Brief: real headlines (news feed, no duplicates), Apoji News, goals, reminders, tasks; timeline/checklist/links/next-step widgets; N28C links');
  const tb = R('docs/try/x484.js'); new vm.Script(tb); assert.match(R('docs/try/index.html'), /<script src="x484\.js"><\/script>/); assert.match(tb, /api\.open-meteo\.com/); assert.match(tb, /T\.S\.web = true;/);
  assert.match(R('docs/try/sw.js'), /nexus-try-4\.(8\.[4-9]|9\.\d)/);
  ok('Test Run: a short and sweet Today card (weather, Apoji News) and Brief me');

  // screen capture
  const { createScreen } = require('../src/screen');
  const att = { fromImage: (buf, o) => ({ bytes: buf.length, ...o }) };
  const empty = { isEmpty: () => true };
  const calls = [];
  const sc = createScreen({ desktopCapturer: { getSources: async () => [{ id: 'screen:1', thumbnail: empty }] }, systemPreferences: { getMediaAccessStatus: () => 'granted' }, shell: { openExternal() {} }, helper: null, attachments: att, platform: 'darwin',
    execFile: (cmd, args, o, cb) => { calls.push([cmd, args]); if (cmd === 'screencapture') fs.writeFileSync(args[args.length - 1], Buffer.alloc(5000)); cb(null, ''); }, tmpDir: require('os').tmpdir() });
  const a = await sc.capture({}); assert.strictEqual(a.bytes, 5000); assert.strictEqual(calls[0][0], 'screencapture');
  const sc2 = createScreen({ desktopCapturer: { getSources: async () => [] }, systemPreferences: { getMediaAccessStatus: () => 'granted' }, shell: { openExternal() {} }, helper: null, attachments: att, platform: 'darwin', execFile: (c, a2, o, cb) => cb(c === 'tccutil' ? null : new Error('no')) });
  await assert.rejects(sc2.capture({}), e => e.stale && e.permission);
  assert.deepStrictEqual((await sc2.resetPermission()).ok, true);
  assert.match(R('renderer/hud.js'), /function screenFix\(r\)/); assert.match(main, /ipcMain\.handle\('screen:resetPermission'/);
  ok('screen capture: falls back to the Mac\'s screenshot tool; if that\'s blank too, says why and "Fix it" resets the stale permission');

  // News
  assert.match(main, /net\.fetch\('https:\/\/apojidelegraphics\.github\.io\/Nexus-28\/whats-new\/changes\.json'/); assert.match(R('package.json'), /"docs\/whats-new\/changes\.json"/);
  const nj = R('docs/news/news.js'); new vm.Script(nj);
  assert.match(nj, /const BLOCK = 'p,li,h1/); assert.match(nj, /\.highlighted\.has-note/); assert.match(nj, /const fixImg = u =>/); assert.match(nj, /a picture marked at the very start of an old article is its cover/);
  assert.match(main, /old articles' first "\(image-1\)" is their cover/);
  ok('News: Nexus Updates load in the installed app; highlights cross bold/links/paragraphs; notes on hover; old articles get their cover picture');

  // Command Center
  const cj = R('renderer/command.js'), cs = R('renderer/command.css');
  assert.match(cj, /function dragPanels\(\)/); assert.match(cs, /\.pn-slot \{/); assert.match(cj, /function helpCard\(\)/); assert.match(R('renderer/command.html'), /id="btnHelp"/);
  assert.match(cs, /:focus-visible \{ outline: 2px solid var\(--accent\)/); assert.match(R('.github/workflows/tests.yml'), /-screen 0 1600x1000x24/);
  ok('Command Center: drag panels by the title and they snap in; first-time help (?); focus rings; CI screen size');

  // the wiki is made from the app (guide, changelog, settings) and never mentions the restricted beta agent
  const W = require('../scripts/build-wiki'), dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'wiki-'));
  const files = W.build(dir);
  for (const f of ['Home.md', 'Getting-Started.md', 'Agents.md', 'Features.md', 'Keyboard-Shortcuts-and-Voice-Commands.md', 'Troubleshooting.md', 'Release-History.md', 'For-Developers.md', '_Sidebar.md', '_Footer.md']) assert.ok(files.includes(f), f);
  const all = files.map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  assert.ok(!/axiom/i.test(all)); assert.ok(all.includes('Alt+Shift+C') && all.includes('tccutil reset ScreenCapture'));
  const rh = fs.readFileSync(path.join(dir, 'Release-History.md'), 'utf8'); for (const c of JSON.parse(R('docs/whats-new/changes.json'))) assert.ok(rh.includes(`### ${c.version}`), c.version);
  for (const link of all.match(/(?<!\\)\[\[([^\]]+)\]\]/g)) { const name = link.slice(2, -2).replace(/ /g, '-') + '.md'; assert.ok(files.includes(name), 'wiki link to a missing page: ' + link); }
  assert.match(R('src/guide.js'), /Cirkts shop → Orb skins \(Settings → Profile\): Orb style/);
  ok('wiki: 10 pages built from the guide, changelog and settings; every release listed; every [[link]] has a page');
  assert.ok(require('./_version').atLeast('4.8.4')); ok('version 4.8.4');
  console.log(`v4.8.4: ${n} checks passed`);
})().catch(e => { console.error(e); process.exit(1); });
