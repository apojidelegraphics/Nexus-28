// 4.7.0: Apoji News accounts + the new News in Nexus, plan limits, crash reports, release safety, Solis in the demo
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0; const ok = t => { n++; console.log('  ✓ ' + t); };
const main = R('main.js'), hud = R('renderer/hud.js'), preload = R('preload.js'), sql = R('supabase/nexus-v4.7.0.sql');

// ---------- Apoji News: the name, accounts
const html = R('docs/news/index.html'), acct = R('docs/news/account.js'), news = R('docs/news/news.js'); new vm.Script(acct); new vm.Script(news);
assert.match(html, /<title>Apoji News<\/title>/); assert.match(html, /APOJI <b>NEWS<\/b>/); assert.doesNotMatch(html + news, /Apoji_News'/);
assert.ok(html.indexOf('account.js') < html.indexOf('news.js') && html.includes('../companion/cosmetics.js'));
assert.match(acct, /auth\/v1\/\$\{path\}/); assert.match(acct, /token\?grant_type=password/); assert.match(acct, /grant_type=refresh_token/); assert.match(acct, /'recover'/);
assert.match(acct, /function merge\(/); assert.match(acct, /news_save/); assert.match(acct, /'dirty'/); assert.doesNotMatch(acct, /service_role|sk-or-/);
assert.match(news, /window\.AN\?\.changed\(k\)/); assert.match(news, /h === '#\/account'/); assert.match(news, /window\.AN\.token\(\)/);
ok('Apoji News: the new name; sign in with Nexus; your reading synced both ways (a clean browser takes your account\'s copy)');
for (const f of ['news_react', 'news_reactions_for', 'news_comments_for', 'news_comment_add', 'news_comment_edit', 'news_comment_delete', 'news_comment_report']) assert.match(acct, new RegExp(`'${f}'`));
assert.match(acct, /function page\(root\)/); assert.match(acct, /data-topic/); assert.match(acct, /anNotify/); assert.match(acct, /anEmailOn/); assert.match(acct, /NexusCosmetics/);
ok('reactions, comments (reply, edit, delete, report), follow topics, your account page with your Nexus card, stats and history');
const fn = R('supabase/functions/news/index.ts'); assert.match(fn, /who\.startsWith\('u:'\) \? \+\(P\.gladius_all\?\.daily_limit \?\? 110\)/); assert.doesNotMatch(fn, /Apoji_News/);
ok('Gladius: 110 questions a day when signed in, 55 otherwise');

// ---------- SQL
assert.match(sql, /create table if not exists public\.news_reader/); assert.match(sql, /create policy news_reader_own on public\.news_reader for all using \(user_id = auth\.uid\(\)\)/);
assert.match(sql, /revoke all on public\.news_reactions from anon, authenticated/); assert.match(sql, /revoke all on public\.news_comments from anon, authenticated/);
assert.match(sql, /function public\.news_can_post/); assert.match(sql, /m\.status = 'banned'/); assert.match(sql, />= 8 then raise exception/);
for (const f of ['news_me()', 'news_save(', 'admin_news_comments(', 'admin_news_comment_set(', 'admin_news_followers(', 'admin_news_stats()', 'crash_report(', 'admin_crash_reports(', 'admin_crash_set(', 'admin_crash_clear(']) assert.ok(sql.includes('function public.' + f), f);
assert.match(sql, /grant execute on function public\.crash_report\(text, text, text, text, text, text, text, text\) to anon, authenticated/); assert.match(sql, />= 300 then return/);
ok('nexus-v4.7.0.sql: reader state (own rows only), reactions and comments only through functions, banned people can\'t post, crash reports');

// ---------- News in Nexus
assert.match(hud, /async function newsPanel\(openSlug\)/); for (const t of ['latest', 'stories', 'updates', 'saved', 'follow']) assert.match(hud, new RegExp(`\\['${t}', '`));
assert.match(hud, /const newsSafe = /); assert.match(hud, /api\.news\.react\(/); assert.match(hud, /api\.news\.save\(/); assert.match(hud, /data-ask/); assert.match(R('renderer/hud.css'), /\.news-pop \.nw-box/);
for (const c of ['news:me', 'news:save', 'news:reactions', 'news:react']) { assert.match(main, new RegExp(`ipcMain\\.handle\\('${c}'`)); }
assert.match(preload, /onOpen: on\('news:open'\)/); assert.match(main, /async function newsCheck\(\)/); assert.match(main, /setInterval\(newsCheck, 30 \* 60e3\)/);
assert.match(main, /news: async n => \(await newsLatest\(n\)\)\.map\(\(\{ body, images/);
ok('News in Nexus: front page, Stories, Updates, Saved, Following, a reader with reactions and Save; notifications for topics you follow; agents don\'t get whole article bodies');

// ---------- plans
const access = require('../src/access');
const P = [{ id: 'neodela', handle: 'neodela' }, { id: 'lyte', handle: 'lyte' }, { id: 'flash', handle: 'flash' }, { id: 'paragon', handle: 'paragon' }];
const std = [{ status: 'ACTIVE', config: { service_tier: 'Standard' }, items: [{ model: 'Neodela' }] }], plus = [{ status: 'ACTIVE', config: { service_tier: 'Plus' }, items: [] }];
assert.deepStrictEqual([...access.unlockedBy(std, P)].sort(), ['flash', 'lyte']); assert.strictEqual(access.capsBy(std, P).neodela, 40); assert.strictEqual(access.capsBy(plus, P).neodela, 60);
assert.strictEqual(access.decide({ persona: P[0], provider: { needsKey: true }, freeKeyEnabled: true, used: 39, cap: 40 }).mode, 'free');
assert.strictEqual(access.decide({ persona: P[0], provider: { needsKey: true }, freeKeyEnabled: true, used: 40, cap: 40 }).mode, 'blocked');
assert.ok(access.unlockedBy([{ status: 'ACTIVE', config: { service_tier: 'Max' }, items: [] }], P).has('neodela'));
for (const st of ['PAUSED', 'GIFT', 'EXPIRED']) assert.strictEqual(access.unlockedBy([{ status: st, items: [] }], P).size, 0);
assert.match(R('src/cloud.js'), /VOID_STATUS = \/\^\(void\|voided\|refunded\|cancel\+ed\|canceled\|deleted\|paused\|gift\|expired\)\$\/i/);
ok('plans: Standard/Plus cap Neodela and classic models at 40/60 (Lyte, Flash unlimited); paused, unclaimed gift and expired orders don\'t count or redeem');

// ---------- crash reports
const crash = require('../src/crash'); const sent = [];
const cr = crash.create({ version: '4.7.0', platform: 'test', send: a => { sent.push(a); return Promise.resolve(); } });
cr.report({ kind: 'crash', error: Object.assign(new Error('boom for luke@example.com with sk-or-v1-abcdefghijklmnop'), { stack: 'Error: boom\n    at x (/Users/lucas/Developer/Nexus-28/main.js:10:5)' }), where: 'main' });
cr.report({ kind: 'crash', error: Object.assign(new Error('boom for luke@example.com with sk-or-v1-abcdefghijklmnop'), { stack: 'Error: boom\n    at x (/Users/lucas/Developer/Nexus-28/main.js:10:5)' }), where: 'main' });
assert.strictEqual(sent.length, 1, 'the same error once per run'); assert.doesNotMatch(JSON.stringify(sent[0]), /luke@|sk-or-v1|lucas/); assert.match(sent[0].p_message, /<email>.*<key>/);
assert.match(main, /crashReport\(\{ kind: 'crash', error: e, where: 'main' \}\)/); assert.match(main, /store\.getSettings\(\)\.crashReports !== false && \(app\.isPackaged/);
assert.match(R('renderer/index.html'), /id="crashOn"/); assert.match(R('renderer/settings.js'), /save\(\{ crashReports: e\.target\.checked \}\)/);
ok('crash reports: scrubbed (no emails, keys or your name in paths), each kind once per run, only from real installs, switch in Settings → General');

// ---------- the smaller things
assert.match(R('renderer/themes.css'), /input\[type="search"\]::-webkit-search-cancel-button \{ -webkit-appearance: none;/);
assert.match(R('renderer/settings.js'), /'@hacker', 'Nexus Terminal'/); assert.match(R('renderer/settings.js'), /if \(ACTIONS\[tab\]\) \{ close\(\); return ACTIONS\[tab\]\(\); \}/);
assert.match(hud, /window\.addEventListener\('offline', netChip\)/); assert.match(main, /hackerBounds/); assert.match(R('src/guide.js'), /AX_TRANSPARENCY_INDICATOR/);
ok('settings search: themed clear button, finds Terminal / Agent Tasks / News; offline notice; the Terminal remembers where it was; the guide knows macOS 27.3\'s App Control icon');

// ---------- release safety
const wf = R('.github/workflows/tests.yml'); assert.match(wf, /os: \[macos-latest, windows-latest, ubuntu-latest\]/); assert.match(wf, /xvfb-run -a (-s "[^"]*" )?npm run smokes/);
assert.match(R('scripts/run-smokes.js'), /'orb-smoke', \{[^}]*FAKE_HIGHLIGHT/); assert.strictEqual(require('../package.json').scripts.smokes, 'node scripts/run-smokes.js');
assert.ok(require('./_version').atLeast('4.7.0'));
ok('tests on every push (Mac, Windows, Linux) and the Electron smokes on Linux; old tests check "this version or newer"');

// ---------- demo
const demo = R('docs/demo/index.html'); assert.match(demo, /solis: \{ name: 'SOLIS'/); assert.match(demo, /Date\.parse\('2026-12-13T12:00:00Z'\)/); assert.match(demo, /function scene\(cv, prompt, seed\)/);
for (const f of ['ImagineEngine', 'LuminaCanvas', 'LuminaRender', 'ResonanceCore', 'StoryLattice', 'AuraSync', 'Envision', 'MultiVerseImmersive', 'Echo', 'NexusForge', 'Magyk', 'OmniBrief', 'VoxLink']) assert.ok(demo.includes(`['${f}',`), f);
ok('demo: Solis paints a picture (drawn in the page) and tours all its features, with a New! tag for 10 days');

assert.ok(require('./_version').atLeast('4.7.0')); assert.ok(JSON.parse(R('docs/whats-new/changes.json')).some(c => c.version === '4.7.0'));
ok('version 4.7.0 or newer');
console.log(`\n${n} 4.7.0 checks passed`);
