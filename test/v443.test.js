// 4.4.3: Agent Tasks in their own window (several at once, pick the agent, ask for them), your data in a folder for a
// Local connection, and widgets that only move when you drag them
const assert = require('assert'), fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0; const ok = t => { n++; console.log('  ✓ ' + t); };

// ---------- the command picks the agent
const AT = require('../renderer/agenttask');
assert.deepStrictEqual(AT.parse('Nex—plexiagent{lentintity_findNeodela}\\sudo.cloudgather.TASK[00:05:00]'), { ms: 300000, label: '00:05:00', agent: 'neodela' });
assert.strictEqual(AT.parse('nex--plexiagent{lentintity_findAgent}\\sudo.cloudgather.TASK^[00:00:30]').agent, '');
assert.ok(AT.parse('Nex—plexiagent{lentintity_findParagon}\\sudo.cloudgather.TASK[00:61:00]').error);
ok('{lentintity_findNeodela} picks Neodela; {lentintity_findAgent} is the agent you are on');

// ---------- several at once, statuses, limits, kept across restarts
const { AgentTasks, statusOf, intent, MAX_RUNNING } = require('../src/agenttasks');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nx443-')), file = path.join(tmp, 'agenttasks.json');
let clock = 1e12, ended = []; const now = () => clock;
let T = new AgentTasks({ file, now, rnd: () => 0.5, onEnd: t => ended.push(t) });
const neo = { id: 'neodela', name: 'Neodela', color: '#b18cff' };
const a = T.start({ ms: 60e3, agent: neo }), b = T.start({ ms: 60e3, agent: { id: 'axiom', name: 'Axiom' } });
assert.strictEqual(T.running().length, 2); assert.strictEqual(a.status.k, 'run'); assert.ok(a.eff >= 30e3 && a.eff <= 60e3);
assert.strictEqual(statusOf(a, clock + a.eff + 10).k, 'verify'); assert.strictEqual(statusOf(a, clock + a.eff + a.verifyMs + 10).k, 'ok');
assert.strictEqual(statusOf(b, clock + 10 * 60e3).k, 'fail', 'Axiom never succeeds');
for (let i = 2; i < MAX_RUNNING; i++) T.start({ ms: 60e3, agent: neo });
assert.throws(() => T.start({ ms: 60e3, agent: neo }), /already running/);
assert.ok(T.stop(a.id)); assert.strictEqual(T.list().find(t => t.id === a.id).status.k, 'stop');
assert.throws(() => T.start({ ms: 25 * 3600e3, agent: neo }), /24 hours/);
clock += 3600e3; T = new AgentTasks({ file, now });   // Nexus restarts an hour later
assert.ok(T.list().filter(t => !t.stoppedAt).every(t => t.whileClosed && t.endedAt), 'ended while closed');
T.clear(); assert.strictEqual(T.list().length, 0);
ok('several Agent Tasks at once (up to 8), stop one, Axiom always fails, they carry on across restarts');

// ---------- asking for them in words
const names = ['flash', 'lyte', 'neodela', 'solis', 'paragon'];
assert.deepStrictEqual(intent('Hey Nexus start a task for 5 min', names), { ms: 300000, label: '00:05:00', count: 1, agent: '' });
assert.strictEqual(intent('run 3 agent tasks for 10 minutes with Neodela', names).count, 3);
assert.strictEqual(intent('run 3 agent tasks for 10 minutes with Neodela', names).agent, 'neodela');
assert.strictEqual(intent('start a task for 1 hour 30 minutes', names).ms, 5400e3);
assert.strictEqual(intent('start a task for half an hour', names).ms, 1800e3);
assert.strictEqual(intent('what tasks do I have this week?', names), null);
assert.strictEqual(intent('stop the task for 5 minutes', names), null);
ok('"Hey Nexus, start a task for 5 minutes" and "run 3 tasks for 10 minutes with Neodela"');

// ---------- wired up: own window, chat path, agent tool, menu
const main = R('main.js'), hud = R('renderer/hud.js');
assert.ok(main.includes("tasksWin = new BrowserWindow(") && main.includes("frame: false, transparent: true") && main.includes("renderer', 'tasks.html'"));
assert.ok(main.includes("require('./renderer/agenttask').parse(q)") && main.includes('ATask.intent(q, '));
assert.ok(hud.includes("await api.agentTasks.start({ ms: at.ms, agent: at.agent, current: active().id, source: 'command' })") && !hud.includes('window.NexusAgentTask.start('));
assert.ok(R('renderer/index.html').includes('data-act="tasks"') && hud.includes("if (a === 'tasks') return api.agentTasks.open();"));
const tools = require('../src/tools');
assert.ok(tools.buildToolset({ agentic: false, settings: {}, text: 'start an agent task for 2 minutes', platform: 'darwin' }).labels.includes('agent_task_start'));
assert.ok(!tools.needsConfirm('agent_task_start'));
const started = []; const r = await0(tools.execute('agent_task_start', { minutes: 2, agent: 'lyte', count: 2 }, { settings: {}, tasks: { start: o => { started.push(o); return { ok: true, tasks: [{ label: '00:02:00' }, { label: '00:02:00' }], agent: { name: 'Lyte' } }; } } }));
function await0(p) { return p; }
r.then(x => { assert.ok(/Started 2 Agent Tasks/.test(x.content) && started[0].ms === 120000 && started[0].count === 2 && started[0].source === 'agent'); });
const th = R('renderer/tasks.html'); assert.ok(th.includes('<script src="agenttask.js"></script>') && th.includes('<script src="tasks.js"></script>') && /script-src 'self';/.test(th) && !/script-src[^;]*unsafe-inline/.test(th));
new vm.Script(R('renderer/tasks.js'));
ok('own window like the mind map; the chat, voice and agents can start them; ☰ and ⌘K open the window');

// ---------- Local connection: all data in a folder you can see
const DL = require('../src/datalocation');
const home = path.join(tmp, 'Nexus'), docs = path.join(tmp, 'Documents'); fs.mkdirSync(home, { recursive: true });
fs.writeFileSync(path.join(home, 'settings.json'), '{"a":1}'); fs.mkdirSync(path.join(home, 'attachments')); fs.writeFileSync(path.join(home, 'attachments', 'x.png'), 'png');
fs.mkdirSync(path.join(home, 'Cache')); fs.writeFileSync(path.join(home, 'Cache', 'junk'), 'j');
let ud = home; const app = { getPath: k => k === 'userData' ? ud : k === 'documents' ? docs : tmp, setPath: (k, v) => { if (k === 'userData') ud = v; } };
assert.strictEqual(DL.apply(app).custom, false);
const target = DL.defaultFolder(app); assert.ok(/Nexus 28 Data$/.test(target) && !target.includes("'"));
assert.strictEqual(DL.set(target, 'local plan').next, target);
ud = home; const st = DL.apply(app);   // the next start
assert.ok(st.custom && ud === target && fs.existsSync(path.join(target, 'attachments', 'x.png')) && fs.readFileSync(path.join(target, 'settings.json'), 'utf8') === '{"a":1}');
assert.ok(!fs.existsSync(path.join(target, 'Cache')), 'caches are not copied'); assert.ok(fs.existsSync(path.join(home, 'settings.json')), 'the old copy stays');
ud = home; assert.ok(DL.apply(app).custom && ud === target, 'and stays there');
fs.writeFileSync(path.join(target, 'settings.json'), '{"a":2}');
DL.reset(); ud = home; DL.apply(app); assert.ok(ud === home && fs.readFileSync(path.join(home, 'settings.json'), 'utf8') === '{"a":2}' && !fs.existsSync(path.join(home, DL.POINTER)), 'back home');
assert.throws(() => DL.set(path.join(home, 'inner')), /inside/);
assert.ok(main.includes("const dataLocAtStart = dataLoc.apply(app);") && main.indexOf('dataLoc.apply(app)') < main.indexOf("const gpuFlag"));
assert.ok(main.includes("const localPlan = () =>") && main.includes("if (on && localPlan()) return") && main.includes("broadcast('dataloc:ask'"));
assert.ok(R('renderer/settings.js').includes('Where your data lives') && R('preload.js').includes("dataLoc: { state: () => call('dataloc:state')"));
ok('a Local connection keeps all data in Documents/Nexus 28 Data (or a folder you pick); moving copies it on the next start');

// ---------- widgets: laid out from your spots and their heights, nothing saved unless you drag
const D = require('../src/deskspot'), scr = { x: 0, y: 0, width: 1440, height: 900 };
const W = (k, y, h, x = 1000) => ({ k, x, y, h, scr });
assert.deepStrictEqual(D.stack([W('a', 40, 100), W('b', 150, 80), W('c', 240, 90)]), { a: { x: 1000, y: 40 }, b: { x: 1000, y: 150 }, c: { x: 1000, y: 240 } });
assert.deepStrictEqual(D.stack([W('a', 40, 140), W('b', 150, 80), W('c', 240, 90)]), { a: { x: 1000, y: 40 }, b: { x: 1000, y: 188 }, c: { x: 1000, y: 276 } });
assert.strictEqual(D.stack([W('a', 850, 140)]).a.y, 760, 'lifted to stay on screen');
assert.strictEqual(D.stack([W('a', 40, 400), W('b', 150, 80, 300)]).b.y, 150, 'other columns never move');
assert.ok(main.includes('const pos = DS.stack(items);') && main.includes("if (w._want && Math.abs(w._want.x - b.x) <= 2 && Math.abs(w._want.y - b.y) <= 2) return false;") && !main.includes("log('desk widgets made room'"));
ok('widgets: a frame or a longer song never moves them for good; ones under a growing widget slide down and come back');

const ch = require('../docs/whats-new/changes.json')[0]; assert.strictEqual(ch.version, require('../package.json').version); assert.ok(!/\p{Extended_Pictographic}/u.test(JSON.stringify(ch)));
setTimeout(() => console.log(`v4.4.3: ${n} passed`), 50);
