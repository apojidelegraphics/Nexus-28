// 4.8.5: Knowledge Base (every contribution shows), Quick Ask ⇄ Command Center, Obsidian, Hermes Agent, Always On,
// llama.cpp, a better Homework Helper, a short prompt for local models, and the Safari extension answering in the background
const assert = require('assert'), fs = require('fs'), path = require('path'), os = require('os'), http = require('http');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0; const ok = t => { n++; console.log('  ✓ ' + t); };
const main = R('main.js');
(async () => {
  // ---- providers: llama.cpp, Hermes Agent, Nous Portal
  const P = require('../src/providers').PROVIDERS;
  assert.strictEqual(P.llamacpp.base, 'http://localhost:8080/v1'); assert.ok(P.llamacpp.local && !P.llamacpp.needsKey && P.llamacpp.kind === 'openai');
  assert.strictEqual(P.hermes.base, 'http://localhost:8642/v1'); assert.ok(P.hermes.local && P.hermes.needsKey && P.hermes.noTools && P.hermes.agentHost);
  assert.ok(P.nous.needsKey && /nousresearch/.test(P.nous.base));
  ok('llama.cpp, Hermes Agent and Nous Portal are providers');

  // ---- the short prompt for local models
  const LP = require('../src/localprompt');
  assert.ok(LP.isLocalRoute({ provider: 'lmstudio' }, P.lmstudio) && LP.isLocalRoute({ provider: 'llamacpp' }, P.llamacpp) && LP.isLocalRoute({ provider: 'ollama' }, P.ollama));
  assert.ok(!LP.isLocalRoute({ provider: 'openrouter' }, P.openrouter) && !LP.isLocalRoute({ provider: 'hermes' }, P.hermes), 'online models and Hermes keep their own prompt');
  const { PERSONAS, systemPromptFor } = require('../src/personas');
  const paragon = PERSONAS.find(p => p.id === 'paragon');
  const full = systemPromptFor(paragon, { tools: ['web_search', 'open_app'], crew: PERSONAS }), lean = LP.leanSystem(paragon, { tools: ['web_search'], nickname: 'Luc', rules: ['Use metric'] });
  assert.ok(lean.length < full.length / 3, `lean ${lean.length} vs full ${full.length}`); assert.match(lean, /Luc/); assert.match(lean, /Use metric/); assert.doesNotMatch(lean, /YOUR CREW/);
  const tools = require('../src/tools').DEFS, all = Object.entries(tools).map(([name, d]) => ({ name, description: d.description, parameters: d.parameters }));
  const picked = LP.pickTools(all, 'what is the weather today and remind me to call mom');
  assert.ok(picked.length <= LP.MAX_TOOLS && picked.some(t => t.name === 'weather') && picked.some(t => t.name === 'reminders_create'));
  assert.strictEqual(LP.pickTools(all, 'tell me a joke').length, 0, 'small talk sends no tools at all');
  assert.ok(JSON.stringify(picked).length < JSON.stringify(all).length / 4);
  assert.match(main, /const lean = s\.localLean !== false && !persona\.apex && localPrompt\.isLocalRoute\(route, prov\)/);
  assert.match(main, /lean \? localPrompt\.leanSystem\(persona/); assert.match(main, /!persona\.apex && !lean && lastUser/);
  ok('local models get a short prompt and only the tools the message needs (LM Studio answers much sooner)');

  // ---- Always On
  const { AlwaysOn, howToUndo } = require('../src/alwayson');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nx485-'));
  const ao = new AlwaysOn({ file: path.join(tmp, 'ao.json') });
  assert.ok(ao.allows({ tool: 'calendar_create_event', label: 'Add calendar event' }));
  assert.ok(!ao.allows({ tool: 'stripe__create_refund', label: 'Stripe: create refund' }), 'money still asks');
  assert.ok(!ao.allows({ tool: 'blueprint' }) && !ao.allows({ tool: 'open_app' }, { apex: true }), 'Axiom still asks');
  const e1 = ao.record({ callId: 'c1', tool: 'calendar_create_event', label: 'Add calendar event', detail: 'Dentist', persona: 'paragon' });
  assert.strictEqual(ao.openFor('calendar_create_event').id, e1.id);
  ao.finish(e1, { ok: true, rollbackId: 'r1' }); assert.ok(ao.canUndo(ao.load()[0]) && !ao.load()[0].how, 'undoable → Undo button, no instructions');
  const e2 = ao.record({ tool: 'imessage_send', label: 'Send iMessage', detail: 'to Sam' }); ao.finish(e2, { ok: true });
  assert.ok(!ao.canUndo(ao.load()[0]) && /Undo Send/.test(ao.load()[0].how), 'not undoable → how to undo it yourself');
  assert.match(howToUndo('open_app', { name: 'Notes' }), /Quit Notes/); assert.match(howToUndo('notion__create_page', {}, { connector: 'Notion' }), /Notion/);
  assert.strictEqual(new AlwaysOn({ file: path.join(tmp, 'ao.json') }).load().length, 2, 'kept on disk');
  assert.match(main, /const askOrAuto = confirm && s\.alwaysOn && alwaysOn/); assert.match(main, /ipcMain\.handle\('alwayson:undo'/); assert.match(main, /fd\.alwaysOn = aoUsed/);
  ok('Always On says yes for you, lists everything it allowed, and offers Undo or how to undo it');

  // ---- Obsidian
  const OB = require('../src/obsidian');
  const vault = path.join(tmp, 'Vault'); fs.mkdirSync(path.join(vault, 'Projects'), { recursive: true }); fs.mkdirSync(path.join(vault, '.obsidian'));
  fs.writeFileSync(path.join(vault, 'Projects', 'Nexus.md'), '# Nexus\nShip 4.8.5 with the Obsidian connector.\n'); fs.writeFileSync(path.join(vault, '.obsidian', 'app.json'), '{"secret":1}');
  const hits = OB.search(vault, 'obsidian connector'); assert.strictEqual(hits[0].path, 'Projects/Nexus.md');
  assert.match(OB.read(vault, 'Nexus').text, /Ship 4\.8\.5/, 'finds a note by its name');
  assert.throws(() => OB.read(vault, '../../etc/passwd'), /outside your vault/); assert.throws(() => OB.read(vault, '.obsidian/app.json'), /Obsidian's own folder/);
  const w = OB.write(vault, 'Daily/2026-12-08', 'Met with the team.'); assert.ok(w.created && w.before === null && fs.existsSync(path.join(vault, 'Daily', '2026-12-08.md')));
  const w2 = OB.write(vault, 'Projects/Nexus.md', '- [ ] tests', 'append'); assert.match(fs.readFileSync(path.join(vault, 'Projects', 'Nexus.md'), 'utf8'), /connector\.\n\n- \[ \] tests/);
  OB.restore(vault, 'Projects/Nexus.md', w2.before); OB.restore(vault, 'Daily/2026-12-08.md', null);
  assert.ok(!/tests/.test(fs.readFileSync(path.join(vault, 'Projects', 'Nexus.md'), 'utf8')) && !fs.existsSync(path.join(vault, 'Daily', '2026-12-08.md')), 'Undo puts notes back');
  assert.ok(OB.DEFS.obsidian_write.write && !OB.DEFS.obsidian_read.write); assert.ok(OB.wants('what did I write in my notes about chem') && !OB.wants('hello'));
  assert.match(main, /if \(vault && (?:flagOn\('obsidian'\) && )?!noTools && !prov\.noTools && obsidian\.wants\(lastText\)\)/); assert.match(main, /ipcMain\.handle\('obsidian:pick'/);
  ok('Obsidian: search, read and write notes in your vault (and nowhere else), with Undo');

  // ---- Hermes Agent
  const H = require('../src/hermes');
  assert.deepStrictEqual(H.sessionHeaders('abc-123'), { 'X-Hermes-Session-Id': 'nexus-abc-123' }); assert.deepStrictEqual(H.sessionHeaders(''), {});
  let sent = null;
  const fake = async (url, o) => { sent = { url, o }; if (/health$/.test(url)) return { ok: true, status: 200 }; if (/models$/.test(url)) return { ok: o.headers.Authorization === 'Bearer good', status: o.headers.Authorization === 'Bearer good' ? 200 : 401 };
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'Posted it to Discord.' } }] }) }; };
  const st = await H.status({ key: 'good', fetchImpl: fake }); assert.ok(st.api && st.keyOk);
  assert.strictEqual((await H.status({ key: 'bad', fetchImpl: fake })).error, 'bad_key');
  const r = await H.ask({ task: 'Post hi in my Discord', key: 'good', convId: 'c9', fetchImpl: fake });
  assert.strictEqual(r.content, 'Posted it to Discord.'); assert.match(sent.url, /:8642\/v1\/chat\/completions$/); assert.strictEqual(JSON.parse(sent.o.body).model, 'hermes-agent');
  assert.ok((await H.ask({ task: 'x', key: '', fetchImpl: fake })).error, 'not connected → says so');
  assert.match(H.advice({ installed: true, api: false }), /api_server/);
  assert.match(main, /route\.provider === 'hermes'\) route = \{ \.\.\.route, extraHeaders/); assert.match(main, /ipcMain\.handle\('hermes:importKey'/);
  ok('Hermes Agent: a provider with one session per chat, an ask_hermes tool, and setup help');

  // ---- Homework Helper teaches instead of repeating the question
  const F = require('../src/features'), hw = F.lookup('Homework');
  assert.match(hw.instruction, /Do NOT restate or copy the problem/); assert.match(hw.instruction, /A quick example/); assert.match(hw.instruction, /Your turn/);
  const FK = require('../src/featurekit'); assert.match(FK.BLOCK_SPECS.hints, /"steps":\[\{"do"/);
  const wsrc = R('renderer/widgets.js'); assert.match(wsrc, /data-h="explain"/); assert.match(wsrc, /Show me another example/); assert.match(wsrc, /\(Array\.isArray\(j\.hints\) \|\| Array\.isArray\(j\.steps\)\) && 'problem' in j/);
  ok('Homework Helper explains the idea, shows a worked example, starts with you, then hands you the next step');

  // ---- Quick Ask ⇄ Command Center
  const qh = R('renderer/quick.html'), qj = R('renderer/quick.js'), ch = R('renderer/command.html'), cj = R('renderer/command.js');
  assert.match(qh, /id="btnExpand"/); assert.match(qj, /api\.quickToCommand\(id\)/); assert.match(qj, /carryConv/);
  assert.match(ch, /id="btnCompress"/); assert.match(cj, /api\.commandToQuick\(session\.convId/); assert.match(cj, /onCmdUseConv/);
  assert.match(main, /function quickToCommand/); assert.match(main, /function commandToQuick/); assert.match(R('src/store.js'), /hotkeyExpand: 'Alt\+Shift\+Return'/);
  assert.match(R('src/store.js'), /hotkeyCommand: 'Alt\+Shift\+C'/);
  ok('Quick Ask grows into the Command Center and the Command Center shrinks back, in the same chat');

  // ---- Safari bridge: answers without opening Nexus
  const { Bridge, hash, prompt } = require('../src/bridge');
  const toks = new Set(); let asked = null;
  const br = new Bridge({ port: 0, version: '4.8.5', tokens: { has: h => toks.has(h), add: h => toks.add(h) }, approvePair: async () => true,
    ask: async a => { asked = a; return { ok: true, text: 'It is about cats.', agent: 'Flash', convId: 'c1' }; }, save: async () => ({ ok: true, space: 'Saved from Safari' }) });
  br.port = 0; await new Promise(res => { br.server = http.createServer((q, s) => br.handle(q, s)); br.server.listen(0, '127.0.0.1', res); });
  const port = br.server.address().port;
  const req = (p, { body, origin = 'safari-web-extension://ABCD-1234', token } = {}) => new Promise(res => {
    const data = body ? JSON.stringify(body) : null;
    const q = http.request({ host: '127.0.0.1', port, path: p, method: body ? 'POST' : 'GET', headers: { ...(origin ? { Origin: origin } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}), 'Content-Type': 'application/json' } }, s => { let b = ''; s.on('data', d => b += d); s.on('end', () => res({ status: s.statusCode, j: JSON.parse(b || '{}'), h: s.headers })); });
    if (data) q.write(data); q.end();
  });
  assert.strictEqual((await req('/safari/ping', { origin: 'https://evil.example' })).status, 403, 'web pages are turned away');
  assert.strictEqual((await req('/safari/ping', { origin: '' })).status, 403);
  const pg = { title: 'Cats', url: 'https://x.y/cats', text: 'Cats are great.' };
  assert.strictEqual((await req('/safari/ask', { body: { action: 'summarize', page: pg } })).status, 401, 'pair first');
  const pr = await req('/safari/pair', { body: { name: 'test' } }); assert.ok(pr.j.ok && pr.j.token.length === 64 && toks.has(hash(pr.j.token)));
  const ans = await req('/safari/ask', { body: { action: 'summarize', page: pg }, token: pr.j.token });
  assert.ok(ans.j.ok && ans.j.text === 'It is about cats.' && asked.action === 'summarize'); assert.strictEqual(ans.h['access-control-allow-origin'], 'safari-web-extension://ABCD-1234');
  assert.match(prompt('summarize', pg), /Summarize this page/);
  br.server.close();
  const ext = R('safari/extension/popup.js'), man = JSON.parse(R('safari/extension/manifest.json'));
  assert.match(ext, /NX\.ask\(action, page, ask\)/); assert.ok(man.host_permissions.includes('http://127.0.0.1:47131/*') && man.permissions.includes('storage'));
  assert.strictEqual(R('safari/extension/nexus.js'), R('Nexus 28 for Safari/Nexus 28 for Safari Extension/Resources/nexus.js'), 'the Xcode project has the same files');
  assert.match(main, /bridge = new Bridge\(/); assert.match(main, /async function handleFromSafari/);
  ok('the Safari extension answers in its popup with Nexus in the background (extensions only, paired once)');

  // ---- Knowledge Base: your info + every contribution, rated or not
  const { createKb } = require('../src/kbclient');
  const calls = [];
  const cloud = { session: { accessToken: 'tok', user: { id: 'u1' } }, ensureFresh: async () => {}, rest: async p => { calls.push(p); return [{ ref: 'a', created_at: '2026-12-01', prompt: 'q', answer: 'a', rating: 0, approved: false }, { ref: 'b', created_at: '2026-12-02', prompt: 'q2', answer: 'a2', rating: -1, approved: false }, { ref: 'c', created_at: '2026-12-03', prompt: 'q3', answer: 'a3', rating: 1, approved: true, lesson: 'Be brief' }]; } };
  const kbf = async (url, o) => { const b = JSON.parse(o.body); calls.push(url + ' ' + b.path); return { status: 200, json: async () => b.path === 'kb:search' ? ({ status: 'success', value: { about: [{ text: 'I am in 11th grade.' }], hits: [{ title: 'Chem', text: 'AP Chemistry test Friday', url: null }] } }) : ({ status: 'success', value: [] }) }; };
  const kb = createKb({ cloud, fetchImpl: kbf, url: 'https://x.convex.cloud' });
  const rows = await kb.contributions({ filter: 'all' });
  assert.deepStrictEqual(rows.map(x => x.kind), ['unrated', 'bad', 'lesson'], 'good, bad and unrated all show (not only lessons)');
  assert.ok(!/rating=eq|approved=eq/.test(calls[0]), 'no rating filter on "All"');
  await kb.contributions({ filter: 'bad' }); assert.match(calls[calls.length - 1], /rating=eq\.-1/);
  const note = await kb.prompt('help me study chem'); assert.match(note, /11th grade/); assert.match(note, /AP Chemistry/);
  assert.match(calls.find(c => /api\/query kb:search/.test(c)) || '', /x\.convex\.cloud\/api\/query/);
  assert.strictEqual(await createKb({ cloud: { session: null }, fetchImpl: kbf }).prompt('hi there'), '', 'signed out → nothing');
  const sj = R('renderer/settings.js'); assert.match(sj, /async function renderKnowledge/); assert.match(sj, /Everything you've contributed/); assert.match(R('renderer/index.html'), /id="tab-knowledge"/);
  for (const d of ['try', 'companion']) { assert.match(R(`docs/${d}/index.html`), /kb485\.js/); assert.match(R(`docs/${d}/sw.js`), /kb485\.js/); }
  assert.strictEqual(R('docs/try/kb485.js'), R('docs/companion/kb485.js'));
  assert.match(main, /featureBlock \+= await kb\.prompt\(lastText/);
  ok('Knowledge Base: your info on every app, agents use it, and every contribution shows whatever its rating');

  // ---- fixes from the screenshots
  assert.ok(LP.isContextError(new Error('LM Studio (local): The number of tokens to keep from the initial prompt is greater than the context length. Try to load the model with a larger context length, or provide a shorter input')));
  assert.ok(LP.isContextError('llama.cpp: the request exceeds the available context size') && !LP.isContextError(new Error('fetch failed')));
  const th = LP.trimHistory([{ role: 'assistant', content: 'hi' }, { role: 'user', content: 'a'.repeat(5000) }, { role: 'tool', content: 'x' }, { role: 'assistant', content: [{ type: 'text', text: 'ok' }] }, { role: 'user', content: 'Hello!' }], 4);
  assert.deepStrictEqual(th.map(m => m.role), ['user', 'assistant', 'user']); assert.strictEqual(th[0].content.length, 1500);
  assert.ok(LP.tinySystem(paragon, { nickname: 'Luc' }).length < 600 && /no tools/.test(LP.tinySystem(paragon))); assert.match(LP.contextAdvice('LM Studio (local)'), /Context Length to 8192/);
  assert.match(main, /localPrompt\.isContextError\(e\)\) throw e;/); assert.match(main, /throw new Error\(localPrompt\.contextAdvice\(prov\.label\)\)/);
  const css = R('renderer/hud.css');
  assert.match(css, /\.composer:has\(> \.mention-menu:not\(\[hidden\]\)\) \{ z-index: 35; \}/, '@ menu above the chat');
  assert.match(css, /\.pf-pres \{ grid-template-columns: repeat\(auto-fit, minmax\(132px, 1fr\)\); \}/, 'status buttons wrap');
  assert.match(css, /a\.ghost-btn \{ text-decoration: none;/, 'Open the site is not underlined');
  assert.match(main, /backgroundColor: '#00000000', hasShadow: false, webPreferences \}\);   \/\/ 4\.8\.5: no system shadow/, 'Jot has one outline');
  const pcss = R('safari/extension/popup.css'); assert.match(pcss, /html \{ width: 360px; overflow-x: hidden; \}/); assert.match(pcss, /header b \{ flex: none; white-space: nowrap; \}/);
  assert.strictEqual(pcss, R('Nexus 28 for Safari/Nexus 28 for Safari Extension/Resources/popup.css'));
  ok('screenshot fixes: @ menu on top, status buttons fit, Safari popup fits, one outline on Jot, plain Open the site, LM Studio small-context retry');

  assert.ok(require('./_version').atLeast('4.8.5'));
  console.log(`v4.8.5: ${n} passed`);
})().catch(e => { console.error(e); process.exit(1); });
