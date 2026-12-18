// 4.9.0: the Observatory look (Nexus styled like Orrery) on the desktop app, N28C and Test Run
const assert = require('assert'), fs = require('fs'), path = require('path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0; const ok = t => { n++; console.log('  ✓ ' + t); };

// theme.js sets data-look; observatory is the default
global.window = {}; global.document = { documentElement: { dataset: {}, style: { setProperty() {}, removeProperty() {} }, classList: { toggle() {} } } };
require('../renderer/theme.js');
const root = () => ({ dataset: {}, style: { setProperty() {}, removeProperty() {} }, classList: { toggle() {} } });
const T = global.window.NexusTheme; assert.ok(T && T.apply, 'NexusTheme loads');
let r = root(); T.apply({}, r); assert.strictEqual(r.dataset.look, 'observatory');
r = root(); T.apply({ look: 'classic' }, r); assert.strictEqual(r.dataset.look, 'classic');
r = root(); T.apply({ look: 'weird' }, r); assert.strictEqual(r.dataset.look, 'observatory');
assert.match(R('src/store.js'), /look: 'observatory'/);
assert.match(R('main.js'), /patch\.look !== undefined\) patch = \{ \.\.\.patch, look: patch\.look === 'classic' \? 'classic' : 'observatory' \}/);
ok('Observatory is the default look; Classic HUD is the other choice');

// every window loads the stylesheet, last
for (const f of ['index', 'quickchat', 'command', 'tasks', 'mindmap', 'guide', 'deskwidgets']) {
  const h = R(`renderer/${f}.html`), links = [...h.matchAll(/rel="stylesheet" href="([^"]+)"/g)].map(m => m[1]);
  assert.strictEqual(links[links.length - 1], 'observatory.css', f + ' loads observatory.css last');
}
const css = R('renderer/observatory.css');
for (const font of ['inter-latin-400-normal', 'instrument-serif-latin-400-normal', 'jetbrains-mono-latin-500-normal']) {
  assert.ok(css.includes(`fonts/${font}.woff2`)); assert.ok(fs.existsSync(path.join(__dirname, '..', 'renderer/fonts', font + '.woff2')));
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'docs/companion/fonts', font + '.woff2')));
}
assert.ok(!/@import|https?:\/\//.test(css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\("data:[^"]*"\)/g, '')), 'no remote fonts or imports');
assert.deepStrictEqual(css.split('\n').filter(l => l.includes('{') && !l.startsWith('@') && !l.startsWith('html[data-look="observatory"]')), [], 'every rule is scoped to the Observatory look');
ok('all windows load the look, with bundled fonts and every rule scoped');

// the switch in Settings
const st = R('renderer/settings.js');
assert.match(st, /name="nxLook" value="observatory"/); assert.match(st, /name="nxLook" value="classic"/);
assert.match(st, /e\.target\.name === 'nxLook'\) \{ await save\(\{ look:/);
ok('Settings → Shop → Themes has the Look switch');

// N28C and Test Run
const { phoneTheme } = require('../src/companion');
const obs = phoneTheme({}); assert.strictEqual(obs.look, 'observatory'); assert.strictEqual(obs.bg, '#070a11'); assert.ok(['#f3d9a4', '#5fe0a6'].includes(obs.accent2));
const cl = phoneTheme({ look: 'classic' }); assert.strictEqual(cl.look, 'classic'); assert.strictEqual(cl.accent, '#3dffa0');
assert.strictEqual(phoneTheme({ theme: 'nebula' }).accent, '#b18cff', 'other themes keep their colors');
assert.match(R('docs/companion/app.js'), /dataset\.look = t\.look === 'classic' \? 'classic' : 'observatory'/);
assert.match(R('docs/companion/index.html'), /<html lang="en" data-look="observatory" data-app="n28c">/);
assert.match(R('docs/try/index.html'), /<html lang="en" data-look="observatory" data-app="try">[\s\S]*href="\.\.\/companion\/observatory\.css"/);
assert.match(R('docs/companion/sw.js'), /'\.\/observatory\.css'/); assert.match(R('docs/try/sw.js'), /'\.\.\/companion\/observatory\.css'/);
ok('N28C follows the Mac\'s look; Test Run uses it too');


(async () => {
// ---- 4.9.0 knowledge base: Obsidian store (items are notes in "Nexus Knowledge")
const os = require('os'), KS = require('../src/kbstores');
const vault = fs.mkdtempSync(path.join(os.tmpdir(), 'nx490-vault-'));
fs.mkdirSync(path.join(vault, 'Projects')); fs.writeFileSync(path.join(vault, 'Projects', 'Orrery.md'), '# Orrery\nThe planet app for Hermes agents, written in Electron.\n');
const ob = KS.createObsidianKb({ vault: () => vault });
const a1 = await ob.add({ kind: 'about', text: 'I am a junior and I build apps under Apoji Delegraphics.' });
await ob.add({ kind: 'fact', title: 'Chemistry', text: 'AP Chemistry test on Friday covers stoichiometry.' });
assert.strictEqual((await ob.list({})).length, 2); assert.strictEqual((await ob.status()).items, 2);
assert.ok(fs.readdirSync(path.join(vault, KS.FOLDER, 'about'))[0].endsWith('.md'));
let r = await ob.search('when is the chemistry stoichiometry test');
assert.strictEqual(r.about.length, 1); assert.strictEqual(r.hits[0].title, 'Chemistry');
r = await ob.search('orrery electron app'); assert.ok(r.hits.some(h => h.kind === 'vault' && /Orrery/.test(h.title)), 'agents also read the rest of the vault');
await ob.update({ id: a1.id, useInChats: false }); assert.strictEqual((await ob.search('apps')).about.length, 0);
await ob.remove(a1.id); assert.strictEqual((await ob.list({})).length, 1); assert.ok(fs.readdirSync(path.join(vault, '.trash')).length === 1, 'removed items go to the vault trash');
await assert.rejects(() => KS.createObsidianKb({ vault: () => '' }).list({}), /Obsidian vault/);
ok('Obsidian keeps the knowledge base as notes, and agents read matching vault notes too');

// ---- Home Supabase store (nexus_home_docs, col "kb")
const rows = new Map();
const fakeHs = { secret: 'nxh_' + 'x'.repeat(30), url: 'https://abc.supabase.co', rpc: async (fn, a) => {
  assert.strictEqual(a.p_col, 'kb'); assert.ok(a.p_secret);
  if (fn === 'nexus_home_put') { for (const r of a.p_rows) rows.set(r.id, r); return a.p_rows.length; }
  if (fn === 'nexus_home_get') return [...rows.values()];
  throw new Error(fn); } };
const hk = KS.createHomeKb({ hs: () => fakeHs });
const h1 = await hk.add({ kind: 'note', title: 'Nexus', text: 'Nexus 4.9.0 brings the Observatory look.' });
assert.strictEqual((await hk.list({})).length, 1); assert.strictEqual((await hk.search('observatory look')).hits.length, 1);
await hk.remove(h1.id); assert.strictEqual((await hk.list({})).length, 0);
await assert.rejects(() => KS.createHomeKb({ hs: () => null }).list({}), /Home Supabase/);
assert.strictEqual(KS.backendOf({}), 'convex'); assert.strictEqual(KS.backendOf({ kb: { backend: 'obsidian' } }), 'obsidian'); assert.strictEqual(KS.backendOf({ kb: { backend: 'x' } }), 'convex');
ok('Home Supabase can hold the knowledge base; Apoji Cloud stays the default');

// ---- Hindsight
const H = require('../src/hindsight'); const calls = [];
let conf = { on: false, url: 'http://localhost:8888', bank: 'My Bank!' };
const fakeFetch = async (url, o) => { calls.push([o.method, url, o.body ? JSON.parse(o.body) : null, o.headers]);
  const body = /recall$/.test(url) ? { results: [{ id: '1', text: 'Lucas is building Orrery.', occurred_start: '2026-12-01T00:00:00Z' }] } : /reflect$/.test(url) ? { text: 'You build apps.' } : {};
  return { ok: true, status: 200, text: async () => JSON.stringify(body) }; };
const hs = H.createHindsight({ getConfig: () => conf, getKey: () => '', fetchImpl: fakeFetch });
assert.strictEqual(await hs.prompt('what am I building'), ''); assert.strictEqual(calls.length, 0, 'nothing is sent while it is off');
conf = { ...conf, on: true };
assert.strictEqual(hs.config().bank, 'my-bank');
const p = await hs.prompt('what am I building'); assert.match(p, /FROM HINDSIGHT/); assert.match(p, /Orrery/);
assert.deepStrictEqual(calls.slice(0, 2).map(c => c[0] + ' ' + c[1]), ['PUT http://localhost:8888/v1/default/banks/my-bank', 'POST http://localhost:8888/v1/default/banks/my-bank/memories/recall']);
hs.afterTurn({ user: 'my secret plan', answer: 'ok', incognito: true }); hs.afterTurn({ user: 'hi there', answer: 'hello', apex: true });
await new Promise(r => setTimeout(r, 10)); const before = calls.length;
hs.afterTurn({ user: 'I moved Orrery to version 1.0.0', answer: 'Nice, 1.0.0 it is.', persona: 'Paragon' }); await new Promise(r => setTimeout(r, 10));
assert.strictEqual(calls.length, before + 1); const ret = calls[calls.length - 1]; assert.match(ret[1], /\/memories$/); assert.strictEqual(ret[2].async, true); assert.match(ret[2].items[0].content, /Paragon: Nice/);
assert.ok(!calls.some(c => JSON.stringify(c[2] || '').includes('my secret plan')), 'incognito never goes to Hindsight');
assert.strictEqual((await hs.reflect('me')).text, 'You build apps.');
assert.strictEqual(H.config({ url: 'http://evil.example.com' }).url, H.LOCAL, 'plain http only to this computer');
const hc = H.createHindsight({ getConfig: () => ({ on: true, url: H.CLOUD }), getKey: () => 'hs-test', fetchImpl: fakeFetch }); await hc.recall('x y z');
assert.strictEqual(calls[calls.length - 1][3].Authorization, 'Bearer hs-test');
ok('Hindsight retains chats, recalls memories for answers and reflects (off by default, never incognito or Axiom)');

const mainJs = R('main.js'), pre = R('preload.js'), st2 = R('renderer/settings.js');
for (const ch of ['kb:where', 'kb:setBackend', 'kb:setHindsight', 'kb:hindsightCheck', 'kb:reflect', 'kb:copy']) { assert.ok(mainJs.includes(`ipcMain.handle('${ch}'`)); assert.ok(pre.includes(`'${ch}'`)); }
assert.match(mainJs, /store\.getKey\('secret:hindsight'\)/); assert.match(st2, /name="kbBackend"/); assert.match(st2, /id="hsReflect"/);
assert.match(mainJs, /if \(patch\.kb !== undefined\)/);
ok('Settings → Knowledge picks the place and sets up Hindsight; its key stays in the Keychain');

// ---- Apoji Group naming
assert.match(R('package.json'), /Apoji Delegraphics, an Apoji Group company/);
assert.match(mainJs, /The Nexus models are by Apoji Minds/);
assert.ok(!/from Apoji_?Delegraphics/.test(R('src/personas.js')) && /from Apoji Minds/.test(R('src/personas.js')));
assert.ok(!/model from Apoji Delegraphics/.test(R('docs/try/try.js')));
assert.match(R('docs/companion/app.js'), /models by Apoji Minds/); assert.match(R('docs/try/index.html'), /part of Apoji Group/);
ok('Apoji Group naming: apps by Apoji Delegraphics, models by Apoji Minds, Apoji Cloud, Apoji Press');

assert.ok(require('./_version').atLeast('4.9.0'));
assert.ok(JSON.parse(R('docs/whats-new/changes.json')).some(c => c.version === '4.9.0'));
ok('version 4.9.0 with its What\'s New entry');
console.log(`v4.9.0: ${n} passed`);
})().catch(e => { console.error(e); process.exit(1); });
