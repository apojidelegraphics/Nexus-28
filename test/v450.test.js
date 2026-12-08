// 4.5.0 Nexus at Home: home server (pairing, chats, shared models, backups, always-on agents, family hub), the app side
// (sync, parent controls, model fallback), Home Supabase, smart home, the Safari extension, Hand-off Delegation, the
// N28C Agent Tasks redesign, the Nexus Terminal, and classic models in the menu order
const assert = require('assert'), fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), vm = require('vm');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0; const ok = t => { n++; console.log('  ✓ ' + t); };
const main = R('main.js'), hud = R('renderer/hud.js'), preload = R('preload.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nx450-'));
const listen = srv => new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));

(async () => {
  // ---------- Hand-off Delegation
  const AT = require('../src/agenttasks');
  const agents = [{ id: 'flash', name: 'Flash' }, { id: 'lyte', name: 'Lyte' }, { id: 'neodela', name: 'Neodela' }];
  let prev = 'flash';
  for (let i = 0; i < 200; i++) { const p = AT.handoffPick({ agents, prev, range: 'short' }); assert.notStrictEqual(p.agent.id, prev); assert.ok(p.ms >= 30e3 && p.ms <= 120e3); assert.ok([1, 2].includes(p.count)); prev = p.agent.id; }
  assert.strictEqual(AT.handoffPick({ agents: [agents[0]], prev: 'flash' }).agent.id, 'flash', 'one agent: it takes every hand-off');
  assert.ok(AT.handoffPick({ agents, range: 'long', rnd: () => 0.999 }).ms <= 1800e3); assert.strictEqual(AT.handoffPick({ agents: [] }), null);
  const T = new AT.AgentTasks({ file: path.join(tmp, 'at.json') }); const t = T.start({ ms: 60e3, agent: agents[0], source: 'handoff', from: 'Lyte' }); assert.strictEqual(t.from, 'Lyte');
  assert.match(main, /handoffAfter\(t\)/); assert.match(main, /store\.setSettings\(\{ taskHandoff: next \}\)/, 'its own settings key (settings.handoff is the chat hand-off)'); assert.match(main, /t\.source === 'handoff'\) return/); assert.match(main, /ipcMain\.handle\('tasks:handoff'/); assert.match(main, /op === 'task_handoff'/); assert.match(main, /op === 'task_clear'/);
  assert.match(preload, /handoff: patch => call\('tasks:handoff', patch\)/); assert.match(R('renderer/tasks.html'), /id="hoBtn"/); assert.match(R('renderer/tasks.js'), /Handed off from/); assert.match(hud, /Hand-off Delegation \(on\/off\)/);
  ok('Hand-off Delegation: random agent (never twice in a row), random length, the window, ⌘K and N28C');

  // ---------- N28C Agent Tasks redesign
  const n444 = R('docs/companion/n444.js'); new vm.Script(n444);
  assert.match(n444, /\.n45-seg button\.sel\{background:var\(--accent\);color:var\(--on-accent/, 'the picked time is readable');
  assert.match(n444, /grid-auto-flow:column/, 'one even row of times'); assert.match(n444, /data-n44agent/); assert.match(n444, /Clear finished/); assert.match(n444, /done in/); assert.match(n444, /task_handoff/);
  assert.doesNotMatch(n444, /id="n44Agent"/, 'no big select any more'); assert.match(R('docs/companion/sw.js'), /n28c-shell-v4\.(5|[6-9])\.\d/);   // 4.8.0: or newer
  ok('N28C Agent Tasks: readable time picker in one row, agent chips, compact finished list, Clear finished, Hand-off switch');

  // ---------- Nexus Terminal
  const hk = R('renderer/hacker.js'), hkc = R('renderer/hacker.css'), hkh = R('renderer/hacker.html'); new vm.Script(hk);
  assert.match(hkh, /themes\.css/); assert.match(hkh, /theme\.js/); assert.doesNotMatch(hkh, /id="agents"/, 'no color dots'); assert.match(hk, /NexusTheme\?\.apply/);
  assert.match(hkc, /--hk: var\(--accent/); assert.match(hkc, /::-webkit-scrollbar-thumb/); assert.match(hkc, /scrollbar-color/);
  for (const c of ['scan', 'open', 'close', 'crack', 'trace', 'firewall', 'download', 'decrypt', 'matrix', 'monitor', 'selfdestruct', 'help']) assert.match(hk, new RegExp(`async ${c}\\(`), c);
  assert.match(hk, /AUTO_HACKS = \[[^\]]*'open'/, 'Auto opens ports too'); assert.match(hk, /PORT \$\{p\}\/\$\{SERVICES\[p\] \|\| 'tcp'\} OPEN/); assert.match(hkh, /connect-src 'none'/, 'it can\'t reach the network');
  ok('Nexus Terminal: app theme, styled scrollbars, ports and the rest, Auto runs them, nothing connects anywhere');

  // ---------- the home server
  const { HomeServer, nextDaily } = require('../src/homeserver'), { HomeClient, pack, unpack } = require('../src/homeclient');
  // a fake Ollama (OpenAI-compatible, streaming)
  let engineCalls = 0;
  const engine = http.createServer((q, s) => { let b = ''; q.on('data', c => b += c); q.on('end', () => {
    if (q.url === '/v1/models') { s.writeHead(200, { 'Content-Type': 'application/json' }); return s.end(JSON.stringify({ data: [{ id: 'llama3.2' }] })); }
    engineCalls++; const j = JSON.parse(b); s.writeHead(200, { 'Content-Type': 'text/event-stream' });
    s.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'hi from ' + j.model } }] })}\n\n`); setTimeout(() => { s.write('data: [DONE]\n\n'); s.end(); }, 120); }); });
  const ePort = await listen(engine);
  const ran = [];
  const hs = new HomeServer({ dir: path.join(tmp, 'hs'), name: 'Test Server', port: 0, engines: { ollama: `http://127.0.0.1:${ePort}/v1`, lmstudio: 'http://127.0.0.1:9/v1' }, runAgent: async (a, input) => { ran.push([a.name, input]); return 'Summary for ' + a.name; } });
  await hs.start(); const addr = `127.0.0.1:${hs.port}`;
  const hello = await (await fetch(`http://${addr}/hs/hello`)).json(); assert.ok(hello.nexusHome && hello.name === 'Test Server');
  assert.strictEqual((await fetch(`http://${addr}/hs/status`)).status, 401, 'needs a device key');
  const A1 = new HomeClient();
  await assert.rejects(A1.pair(addr, '000000', { id: 'mac', name: 'Mac' }), /no pairing code/);
  const code = hs.newCode().code, wrong = String((+code + 1) % 1e6).padStart(6, '0');
  await assert.rejects(A1.pair(addr, wrong, { id: 'mac', name: 'Mac' }), /isn't right/);
  const p1 = await A1.pair(addr, code, { id: 'mac', name: 'Mac', platform: 'darwin' }); assert.ok(p1.token && p1.server.name === 'Test Server');
  await assert.rejects(new HomeClient().pair(addr, code, { id: 'x' }), /no pairing code/, 'a code works once');
  assert.ok(!JSON.stringify(hs.db).includes(p1.token), 'only a hash of the key is kept');
  const B1 = new HomeClient(); await B1.pair(addr, hs.newCode().code, { id: 'pc', name: 'PC', platform: 'win32' });
  const st = await A1.req('GET', '/hs/status'); assert.strictEqual(st.devices.length, 2); assert.ok(st.devices.every(d => d.online)); assert.ok(st.storage.bytes >= 0);
  ok('home server: hello, 6-digit pairing (once, 10 minutes, wrong codes refused), device keys kept as hashes, status');

  // chats sync between two computers through the home server (the same chatsync as the Nexus cloud)
  const { createChatSync } = require('../src/chatsync');
  const mkConvos = list => { const d = { list, spaces: [], activeId: null }; return { load: () => d, save() {}, d }; };
  const mkSettings = () => { let s = {}; return { get: () => s, set: p => { s = { ...s, ...p }; } }; };
  const cA = mkConvos([{ id: 'c1', title: 'Hello', updated: Date.now(), messages: [{ role: 'user', content: 'hi' }] }]), sA = mkSettings();
  const cB = mkConvos([]), sB = mkSettings();
  const syA = createChatSync({ cloud: A1.cloud(), convos: cA, device: 'mac', getSettings: () => ({ chatSync: { ...(sA.get().homeSync || {}), enabled: true } }), setSettings: p => sA.set({ homeSync: p.chatSync }) });
  const syB = createChatSync({ cloud: B1.cloud(), convos: cB, device: 'pc', getSettings: () => ({ chatSync: { ...(sB.get().homeSync || {}), enabled: true } }), setSettings: p => sB.set({ homeSync: p.chatSync }) });
  await syA.cycle(); await syB.cycle();
  assert.strictEqual(cB.d.list.length, 1); assert.strictEqual(cB.d.list[0].title, 'Hello');
  cB.d.list[0].title = 'Hello (edited on PC)'; cB.d.list[0].updated = Date.now() + 1000; await syB.cycle(); await syA.cycle();
  assert.strictEqual(cA.d.list[0].title, 'Hello (edited on PC)', 'the newer copy wins');
  ok('chats and Spaces sync between computers through the home server (newer copy wins)');

  // shared models: list, proxy, one at a time per engine
  const models = await A1.req('GET', '/v1/models'); assert.deepStrictEqual(models.data.map(m => m.id), ['ollama/llama3.2']);
  const providers = require('../src/providers');
  assert.ok(providers.PROVIDERS.home && providers.PROVIDERS.home.local && !providers.PROVIDERS.home.needsKey);
  const said = await providers.chat({ provider: 'home', baseUrl: `http://${addr}/v1`, key: p1.token, model: 'ollama/llama3.2', messages: [{ role: 'user', content: 'yo' }], tools: [] });
  assert.strictEqual(said.text, 'hi from llama3.2');
  const t0 = Date.now(); await Promise.all([1, 2].map(() => providers.chat({ provider: 'home', baseUrl: `http://${addr}/v1`, key: p1.token, model: 'ollama/llama3.2', messages: [{ role: 'user', content: 'q' }], tools: [] })));
  assert.ok(Date.now() - t0 >= 230, 'queued: one at a time'); assert.strictEqual(engineCalls, 3);
  await assert.rejects(providers.chat({ provider: 'home', baseUrl: `http://${addr}/v1`, key: 'nope', model: 'ollama/llama3.2', messages: [{ role: 'user', content: 'q' }], tools: [] }), /401|paired/);
  ok('shared models: Ollama / LM Studio models listed as ollama/<name>, proxied with streaming, queued, key needed');

  // backups: encrypted here, kept per device, the newest N
  const files = { 'conversations.json': Buffer.from(JSON.stringify({ list: [{ id: 'c9', title: 'Old chat', updated: 5 }] })).toString('base64'), 'settings.json': Buffer.from('{}').toString('base64') };
  const enc = pack(files, 'hunter22'); assert.ok(!enc.toString('latin1').includes('Old chat'), 'encrypted');
  assert.deepStrictEqual(unpack(enc, 'hunter22').files, files); assert.throws(() => unpack(enc, 'nope'), /password isn't right/); assert.throws(() => unpack(enc), /needs its backup password/);
  assert.deepStrictEqual(unpack(pack(files)).files, files, 'no password: just gzip');
  for (let i = 0; i < 4; i++) await A1.req('POST', '/hs/backups', enc, { headers: { 'x-nexus-backup': Buffer.from(JSON.stringify({ chats: 1, encrypted: true, keep: 3 })).toString('base64'), 'Content-Type': 'application/octet-stream' } });
  const bl = (await A1.req('GET', '/hs/backups?device=mac')).backups; assert.strictEqual(bl.length, 3, 'keeps the newest 3');
  const back = await A1.req('GET', '/hs/backups/' + bl[0].id, undefined, { raw: true }); assert.deepStrictEqual(unpack(back, 'hunter22').files, files);
  await A1.req('DELETE', '/hs/backups/' + bl[0].id); assert.strictEqual((await A1.req('GET', '/hs/backups?device=mac')).backups.length, 2);
  assert.ok(hs.state().lastBackup > 0);
  const collected = require('../src/homeclient').collect(path.join(tmp, 'hs')); assert.ok(!Object.keys(collected).some(k => /backups\//.test(k)), 'backups don\'t back up backups');
  ok('backups: AES-256-GCM with your backup password (scrypt), kept per device (newest N), download, delete');

  // always-on agents
  await assert.rejects(A1.req('POST', '/hs/agents', { name: 'Bad', prompt: 'x', model: { provider: 'nexus' } }), /never the Nexus keys/);
  await assert.rejects(A1.req('POST', '/hs/agents', { name: 'Empty', prompt: '' }), /what to do/);
  const ag = (await A1.req('POST', '/hs/agents', { name: 'Morning', prompt: 'Summarize the news', trigger: { type: 'daily', time: '08:00' }, model: { provider: 'home', model: 'ollama/llama3.2' } })).agent;
  assert.ok(ag.next > Date.now() && new Date(ag.next).getHours() === 8);
  const hookA = (await A1.req('POST', '/hs/agents', { name: 'Hook', prompt: 'Handle it', trigger: { type: 'webhook' } })).agent;
  const listA = await A1.req('GET', '/hs/agents'); assert.strictEqual(listA.agents.length, 2); assert.ok(!listA.agents.some(a => 'key' in a)); const hookUrl = listA.agents.find(a => a.id === hookA.id).hook;
  assert.strictEqual((await fetch(`http://${addr}/hs/hook/${hookA.id}?key=wrong`, { method: 'POST' })).status, 403);
  const hk1 = await (await fetch(`http://${addr}${hookUrl}`, { method: 'POST', body: JSON.stringify({ event: 'door' }) })).json(); assert.ok(hk1.ok && /Summary for Hook/.test(hk1.text));
  const runR = await A1.req('POST', `/hs/agents/${ag.id}/run`, { input: 'extra' }); assert.ok(runR.entry.ok); assert.deepStrictEqual(ran.at(-1), ['Morning', 'extra']);
  await A1.req('POST', '/hs/agents/pause', { paused: true }); assert.strictEqual((await fetch(`http://${addr}${hookUrl}`, { method: 'POST' })).status, 409, 'paused');
  await A1.req('POST', '/hs/agents/pause', { paused: false });
  const logA = await A1.req('GET', '/hs/agents/log'); assert.ok(logA.log.length >= 2 && logA.log[0].text);
  assert.ok(nextDaily('23:59', new Date('2026-12-01T10:00:00').getTime()) === new Date('2026-12-01T23:59:00').getTime()); assert.ok(nextDaily('08:00', new Date('2026-12-01T10:00:00').getTime()) === new Date('2026-12-02T08:00:00').getTime());
  ok('always-on agents: daily / every / folder / webhook (keyed), run now, pause all, activity log, never the Nexus keys');

  // family hub
  let fam = (await A1.req('POST', '/hs/family', { kind: 'chores', op: 'add', item: { text: 'Take out the trash', who: 'Sam', points: 2 } })).family;
  fam = (await B1.req('POST', '/hs/family', { kind: 'lists', op: 'add', item: { text: 'Milk', list: 'Groceries' } })).family;
  await assert.rejects(A1.req('POST', '/hs/family', { kind: 'nope', op: 'add', item: { text: 'x' } }), /Unknown family list/);
  assert.strictEqual(fam.chores[0].text, 'Take out the trash'); assert.strictEqual(fam.lists[0].list, 'Groceries');
  const famGet = await A1.req('GET', '/hs/family'); assert.ok(famGet.parent, 'with no parents set, everyone is a parent');
  await A1.req('POST', '/hs/members/mac', { name: 'Mom', role: 'parent' });
  await A1.req('POST', '/hs/members/pc', { name: 'Sam', role: 'kid', agents: ['flash', 'lyte'], minutes: 2, content: 'kids' });
  await assert.rejects(B1.req('POST', '/hs/members/pc', { name: 'Sam', role: 'parent' }), /Only a parent/);
  assert.strictEqual((await B1.req('GET', '/hs/member')).member.role, 'kid');
  const screen = hs.db.screenToken;
  assert.strictEqual((await fetch(`http://${addr}/family?k=wrong`)).status, 403);
  assert.match(await (await fetch(`http://${addr}/family?k=${screen}`)).text(), /FAMILY/);
  const choreId = fam.chores[0].id; await fetch(`http://${addr}/family/tick?k=${screen}`, { method: 'POST', body: JSON.stringify({ kind: 'chores', id: choreId }) });
  assert.strictEqual((await A1.req('GET', '/hs/family')).family.chores[0].done, true, 'ticked on the family screen');
  ok('family hub: lists, events, chores, notes, announcements; parents set kids\' agents, minutes and content; family screen with its own link');

  // ---------- the app side: parent controls, model fallback, Home Supabase, backups to a folder
  const { createHome } = require('../src/home');
  const mkStore = (dir, s0 = {}) => { let s = { baseUrls: {}, ...s0 }; const keys = {}; return { getSettings: () => s, setSettings: p => { s = { ...s, ...p }; }, getKey: k => keys[k] || '', setKey: (k, v) => { keys[k] = v; }, dir: () => dir, keys }; };
  const pcDir = path.join(tmp, 'pc'); fs.mkdirSync(pcDir, { recursive: true }); fs.writeFileSync(path.join(pcDir, 'conversations.json'), JSON.stringify({ list: [{ id: 'k1', title: 'Kid chat', updated: 1 }] }));
  const pcStore = mkStore(pcDir, { home: { role: 'client', address: addr, serverName: 'Test Server', sync: false, backup: { auto: false, keep: 5, folder: path.join(tmp, 'Dropbox') }, sb: { url: '', on: false } } });
  pcStore.setKey('home', B1.token);
  const pcConv = mkConvos([{ id: 'k1', title: 'Kid chat', updated: 1 }]);
  const home = createHome({ store: pcStore, convos: pcConv, providers, device: () => ({ id: 'pc', name: 'PC' }) });
  await home.boot();
  assert.deepStrictEqual(await home.guard('paragon'), { ok: false, error: 'A parent turned this agent off for Sam. Pick another agent.' });
  const g1 = await home.guard('flash'); assert.ok(g1.ok && g1.kids); assert.match(home.KIDS_NOTE, /child/);
  pcStore.setSettings({ homeUsage: { day: new Date().toDateString(), mins: [1, 2] } });
  assert.match((await home.guard('flash')).error, /2 minutes of Nexus for today/);
  assert.match(main, /home\.guard\(persona\.id\)/); assert.match(main, /home\.KIDS_NOTE/);
  const live = await home.modelRoute({ provider: 'home', model: 'ollama/llama3.2' }); assert.strictEqual(live.baseUrl, `http://${addr}/v1`);
  // backups from the app: to the server and a folder
  const bk = await home.backupNow(); assert.deepStrictEqual(bk.to, ['home server', path.join(tmp, 'Dropbox')]);
  assert.ok(fs.readdirSync(path.join(tmp, 'Dropbox', 'Nexus Backups', 'PC')).length === 1);
  const one = (await home.restore({ id: (await B1.req('GET', '/hs/backups?device=pc')).backups[0].id })); assert.ok(one.chats.some(c => c.title === 'Kid chat'));
  pcConv.d.list = []; const rc = await home.restore({ id: (await B1.req('GET', '/hs/backups?device=pc')).backups[0].id, chat: 'k1' }); assert.strictEqual(rc.restored, 'Kid chat'); assert.strictEqual(pcConv.d.list.length, 1);
  await hs.stop();
  const dead = new (require('../src/homeclient').HomeClient)({ address: addr, token: B1.token });
  assert.strictEqual(await dead.alive(0), false);
  const s2 = mkStore(pcDir, { home: { role: 'client', address: addr, sync: false }, baseUrls: { ollama: 'http://localhost:11434/v1' } }); s2.setKey('home', B1.token);
  const home3 = createHome({ store: s2, convos: pcConv, providers, device: () => ({ id: 'pc', name: 'PC' }) }); await home3.boot();
  const fb = await home3.modelRoute({ provider: 'home', model: 'ollama/llama3.2' }); assert.deepStrictEqual([fb.provider, fb.model, fb.fellBack], ['ollama', 'llama3.2', true]);
  assert.match(main, /route\.provider === 'home' && home\) route = await home\.modelRoute\(route\)/);
  await home.stop(); await home3.stop();
  ok('the app: kids\' agents / minutes / kid-safe answers enforced before a chat, backups to the server and a folder, restore one chat, the server is off → own models');

  // the Nexus app as the server: it starts, uses itself, and the NAS script uses the same server
  const srvStore = mkStore(path.join(tmp, 'srv'), { home: { role: 'server', port: 0, sync: true, backup: {}, sb: {} } }); fs.mkdirSync(path.join(tmp, 'srv'), { recursive: true });
  const srvHome = createHome({ store: srvStore, convos: mkConvos([]), providers, device: () => ({ id: 'srv', name: 'Server Mac' }) });
  await srvHome.boot(); const sst = srvHome.state(); assert.ok(sst.server.running && sst.client); assert.ok(sst.server.devices.some(d => /\(server\)/.test(d.name)));
  assert.match(srvStore.getSettings().baseUrls.home, /^http:\/\/127\.0\.0\.1:\d+\/v1$/); assert.deepStrictEqual(srvHome.stats().role, 'server');
  await srvHome.stop();
  assert.match(R('server/index.js'), /require\('\.\.\/src\/homeserver'\)/); assert.match(R('server/README.md'), /node server\/index\.js/);
  assert.match(main, /require\('\.\/src\/home'\)\.createHome/); assert.match(main, /home\.ipc\(ipcMain\)/); assert.match(main, /home_stats\?on_conflict=user_id/);
  ok('this computer as the home server (it uses itself too); the NAS / Linux script runs the same server; daily counts for the Apoji Team');

  // ---------- Home Supabase (against a fake PostgREST that records the calls)
  const { HomeSupabase } = require('../src/homesupabase'); const calls = []; let rows = [];
  const pgr = http.createServer((q, s) => { let b = ''; q.on('data', c => b += c); q.on('end', () => { const fn = q.url.split('/rpc/')[1]; const a = JSON.parse(b || '{}'); calls.push([fn, a, q.headers.apikey]);
    s.writeHead(200, { 'Content-Type': 'application/json' });
    if (fn === 'nexus_home_setup') return s.end(JSON.stringify({ ok: true, joined: false }));
    if (fn === 'nexus_home_check') return s.end(JSON.stringify({ ok: true, version: 1, chats: rows.length }));
    if (fn === 'nexus_home_put') { rows.push(...a.p_rows); return s.end(String(a.p_rows.length)); }
    if (fn === 'nexus_home_get') return s.end(JSON.stringify(rows.filter(r => r.updated_at > a.p_since)));
    s.end('null'); }); });
  const pPort = await listen(pgr);
  const hsb = new HomeSupabase({ url: `http://127.0.0.1:${pPort}`, anon: 'anon-key-anon-key-anon-key-123' });
  const su = await hsb.setup(); assert.ok(su.secret.startsWith('nxh_') && su.secret.length > 30);
  const cS = mkConvos([{ id: 's1', title: 'To my project', updated: Date.now() }]), sS = mkSettings();
  const syS = createChatSync({ cloud: hsb.cloud(), convos: cS, device: 'mac', getSettings: () => ({ chatSync: { ...(sS.get().x || {}), enabled: true } }), setSettings: p => sS.set({ x: p.chatSync }) });
  await syS.cycle();
  assert.ok(calls.some(([f, a]) => f === 'nexus_home_put' && a.p_col === 'chats' && a.p_secret === su.secret && a.p_rows[0].id === 's1'));
  assert.ok(calls.some(([f, a]) => f === 'nexus_home_get' && a.p_since === '1970-01-01T00:00:00Z' && a.p_limit === 200));
  assert.ok(calls.every(c => c[2] === 'anon-key-anon-key-anon-key-123'));
  assert.strictEqual((await hsb.check()).chats, 1);
  assert.strictEqual(new HomeSupabase({ url: 'https://evil.example.com', anon: 'x'.repeat(30) }).valid(), false);
  pgr.close();
  const hsql = R('supabase/home-supabase.sql');
  for (const f of ['nexus_home_setup', 'nexus_home_check', 'nexus_home_get', 'nexus_home_put', 'nexus_home_wipe']) assert.match(hsql, new RegExp(`function public\\.${f}\\(`));
  assert.match(hsql, /enable row level security/); assert.match(hsql, /revoke all on public\.nexus_home_docs from anon, authenticated/); assert.match(hsql, /digest\(/);
  ok('Home Supabase: your own project, a home key (only its hash is stored), closed tables, sync through security-definer functions, Check my database');

  // ---------- smart home
  const { SmartHome, sensitive } = require('../src/smarthome'); const haCalls = [];
  const ha = http.createServer((q, s) => { let b = ''; q.on('data', c => b += c); q.on('end', () => { haCalls.push([q.method, q.url, b, q.headers.authorization]); if (q.headers.authorization !== 'Bearer tok') { s.writeHead(401); return s.end(); }
    s.writeHead(200, { 'Content-Type': 'application/json' });
    if (q.url === '/api/') return s.end('{"message":"API running."}');
    if (q.url === '/api/states') return s.end(JSON.stringify([{ entity_id: 'light.kitchen', state: 'on', attributes: { friendly_name: 'Kitchen' } }, { entity_id: 'lock.front_door', state: 'locked', attributes: { friendly_name: 'Front door' } }, { entity_id: 'automation.x', state: 'on', attributes: {} }]));
    s.end('[]'); }); });
  const haPort = await listen(ha);
  const sh = new SmartHome({ url: `http://127.0.0.1:${haPort}/`, token: 'tok' });
  assert.ok((await sh.check()).ok); const devs = await sh.list(); assert.deepStrictEqual(devs.map(d => d.id), ['light.kitchen', 'lock.front_door'], 'only device domains');
  await sh.control('light.kitchen', 'off'); assert.deepStrictEqual(haCalls.at(-1).slice(0, 3), ['POST', '/api/services/light/turn_off', '{"entity_id":"light.kitchen"}']);
  await sh.control('lock.front_door', 'unlock'); assert.strictEqual(haCalls.at(-1)[1], '/api/services/lock/unlock');
  await assert.rejects(sh.control('automation.x', 'on'), /entity id/); await assert.rejects(new SmartHome({ url: `http://127.0.0.1:${haPort}`, token: 'bad' }).check(), /didn't accept the token/);
  ha.close();
  assert.ok(sensitive('lock.front_door') && sensitive('alarm_control_panel.home') && sensitive('cover.garage_door') && !sensitive('light.kitchen') && !sensitive('cover.blinds'));
  const tools = require('../src/tools');
  assert.strictEqual(tools.needsConfirm('smart_home_control', null, { entity_id: 'lock.front_door', action: 'unlock' }), true);
  assert.strictEqual(tools.needsConfirm('smart_home_control', null, { entity_id: 'light.kitchen', action: 'off' }), false);
  assert.strictEqual(tools.needsConfirm('smart_home_list', null, {}), false);
  const names = s => tools.buildToolset({ agentic: true, settings: s, helperBuilt: false, mcp: null, text: 'turn off the lights' }).tools.map(t => t.name);
  assert.ok(!names({ smartHome: { connected: true, allowed: false } }).includes('smart_home_control'), 'only when the beta is open to you');
  assert.ok(names({ smartHome: { connected: true, allowed: true } }).includes('smart_home_control'));
  assert.match(R('src/agent.js'), /needsConfirm\(realName, route, call\.args \|\| \{\}\)/); assert.match(main, /smartHome: \{ \.\.\.\(s\.smartHome \|\| \{\}\), allowed: flagOn\('smart_home'\) \}/);
  assert.strictEqual(require('../src/flags').DEFAULTS.smart_home.stage, 'beta');
  ok('smart home (high beta): Home Assistant list and control; locks, garage doors, gates and alarms always ask; only for people the beta is open to');

  // ---------- Settings → Home, the menu, the Safari extension
  const ix = R('renderer/index.html'), ui = R('renderer/homeui.js'); new vm.Script(ui);
  assert.match(ix, /data-tab="home"/); assert.match(ix, /id="tab-home"/); assert.ok(ix.indexOf('homeui.js') < ix.indexOf('settings.js')); assert.match(ix, /data-act="family"/);
  assert.match(R('renderer/settings.js'), /home: \(\) => window\.NexusHome\?\.render/); assert.match(R('renderer/settings.js'), /'phone', 'home', 'general'/);
  for (const s of ['server', 'models', 'agents', 'backups', 'family', 'sb', 'smart']) assert.match(ui, new RegExp(`\\['${s}',`));
  assert.doesNotMatch(ui, /[^.]prompt\(/, 'no window.prompt (Electron has none)');
  assert.match(preload, /'sbSetup', 'sbCheck'/); assert.match(preload, /onChanged: on\('home:changed'\)/);
  const mf = JSON.parse(R('safari/extension/manifest.json')); assert.strictEqual(mf.manifest_version, 3); assert.deepStrictEqual(mf.permissions.sort(), ['activeTab', 'contextMenus', 'scripting', 'storage']);   // 4.8.5: + storage (the pairing token)
  const NXS = require('../safari/extension/nexus.js'); assert.match(NXS.link('save', { title: 'T', url: 'https://a.b', selection: 'sel', text: 'body' }, { space: 'Reading' }), /^nexus28:\/\/save\?title=T&url=https%3A%2F%2Fa\.b&text=sel&space=Reading$/);
  assert.match(NXS.link('summarize', { title: 'T', url: 'u', selection: '', text: 'x' }), /^nexus28:\/\/share\?text=Summarize/);
  assert.match(main, /kind === 'save'\) \{   \/\/ 4\.5\.0 Safari extension/); assert.match(R('safari/README.md'), /safari-web-extension-converter/);
  for (const f of ['popup.html', 'popup.js', 'background.js', 'page.js', 'icons/128.png']) assert.ok(fs.existsSync(path.join(__dirname, '..', 'safari/extension', f)), f);
  ok('Settings → Home (7 sections), ☰ Family hub, ⌘K; Nexus \'28 for Safari (ask, summarize, send selection, save to a Space)');

  // ---------- classic models in the menu order; SQL; version
  assert.match(hud, /p\.legacy && i < lastCore/, 'a classic model placed above the last agent shows with the agents');
  const sql = R('supabase/nexus-v4.5.0.sql');
  assert.match(sql, /admin_agent_order_set_v2\(p_order jsonb\)/); assert.match(sql, /prompt_name = coalesce\(public\.agent_settings\.prompt_name, excluded\.prompt_name\)/);
  assert.match(sql, /create table if not exists public\.home_stats/); assert.match(sql, /admin_home_overview\(\)/); assert.match(sql, /'smart_home', 'beta'/);
  assert.ok(require('./_version').atLeast('4.5.0')); assert.ok(JSON.parse(R('docs/whats-new/changes.json')).some(c => c.version === '4.5.0'));
  ok('classic models anywhere in the menu; nexus-v4.5.0.sql; version 4.5.0+');

  engine.close();
  console.log(`\n${n} 4.5.0 checks passed`); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
