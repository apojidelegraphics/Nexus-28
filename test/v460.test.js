// 4.6.0: Apoji_News (with What's New inside it) + Gladius o28, News in Nexus, and the Windows / Settings / UI fixes
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0; const ok = t => { n++; console.log('  ✓ ' + t); };
const main = R('main.js'), hud = R('renderer/hud.js'), css = R('renderer/hud.css'), preload = R('preload.js');

// ---------- Windows: closing from the taskbar preview, reopening, the taskbar
assert.match(main, /hud\.on\('close', e => \{ if \(!app\.isQuitting && !quitting\) \{ e\.preventDefault\(\); hud\.hide\(\);/);
assert.match(main, /hud\.on\('closed', \(\) => \{ hud = null; \}\)/);
assert.match(main, /function showHud\(panel\) \{\n  if \(!hud \|\| hud\.isDestroyed\(\)\) createHud\(\);/);
assert.match(main, /app\.on\('second-instance'[^\n]*try \{[^\n]*catch \(e\) \{ log\('reopen: '/);
assert.match(main, /function fitToWork\(w\)/); assert.match(main, /hud\.on\('show', \(\) => fitToWork\(hud\)\)/); assert.match(main, /never under the taskbar/);
assert.match(main, /app\.on\('before-quit', \(\) => \{ quitting = true; app\.isQuitting = true; \}\)/);
ok('Windows: the taskbar preview X hides (no crash on reopen), reopening from the icon always works, the window stays above the taskbar');

// ---------- Settings: drag + close, see-through composer, Hand-off bar, backups row
assert.match(css, /\.shell\.settings-open > \.topbar, \.shell\.settings-open > \.topbar \* \{ -webkit-app-region: none !important;/);
assert.match(R('renderer/settings.js'), /classList\.toggle\('settings-open', !\$\('settings'\)\.hidden\)/);
assert.match(R('renderer/settings.js'), /btnCloseSettings'\)\.addEventListener\('click', e => \{ e\.preventDefault\(\); e\.stopPropagation\(\); close\(\); \}\)/);
assert.match(css, /html\.see-through \.composer \{ background:[^}]*backdrop-filter: blur\(22px\)/);
assert.match(R('renderer/tasks.css'), /body \{ height: 100%; display: flex; flex-direction: column;/);
assert.match(R('renderer/homeui.js'), /class="hm-auto"/);
ok('Settings drags on Windows and its X only closes Settings; the composer is readable when see-through; Hand-off bar and backups row fixed');

// ---------- agents and the crew
const P = require('../src/personas');
const crew = [{ id: 'lyte', name: "Nexus '28 Lyte", handle: 'lyte', tag: 'Edge-fast', tier: 'Standard' }, { id: 'neodela', name: "Nexus '28 Neodela", handle: 'neodela', tag: 'Deep intelligence', tier: 'Best' }];
const sp = P.systemPromptFor({ id: 'neodela', name: "Nexus '28 Neodela", prompt: "I'm the apex. Anything lighter is a derivative." }, { crew });
assert.ok(sp.trim().endsWith("don't run them down."), 'the crew note comes last'); assert.match(sp, /real, released and running in Nexus right now/); assert.match(sp, /@lyte/);
ok('agents know the crew: the list goes last and says they are real (no more "Lyte isn\'t in my briefing")');

// ---------- Apoji_News site
const html = R('docs/news/index.html'), js = R('docs/news/news.js'); new vm.Script(js);
assert.match(html, /<title>Apoji[_ ]News<\/title>/); assert.match(html, /news\.css/); assert.match(html, /\.\.\/try\/markdown\.js/); assert.match(html, /rss=1/);
for (const f of ['all', 'updates', 'articles', 'new', 'pinned', 'bookmarked', 'highlighted', 'ainotes']) assert.match(html, new RegExp(`data-f="${f}"`));
for (const a of ['summarize', 'points', 'explain', 'chronos', 'legio', 'senatus']) assert.match(html, new RegExp(`data-ask="${a}"`));
assert.match(js, /rest\/v1\/articles\?select=/); assert.match(js, /\.\.\/whats-new\/changes\.json/); assert.match(js, /rest\/v1\/release_notes/); assert.match(js, /up\.story = story/);
assert.match(js, /#v\?\\d\+/, 'old What\'s New links still land on the right update'); assert.match(js, /sanitize/); assert.doesNotMatch(js + html, /sk-or-/, 'no key in the page');
assert.match(R('docs/whats-new/index.html'), /location\.replace\('\.\.\/news\/'/);
assert.ok(/^Apoji[_ ]News$/.test(JSON.parse(R('docs/news/manifest.webmanifest')).name));
ok('Apoji_News: articles + every update on one timeline, filters, bookmarks, highlights, Gladius; What\'s New redirects there; no key in the page');

// ---------- the news server function
const fn = R('supabase/functions/news/index.ts');
assert.match(fn, /openrouter_api_key/); assert.match(fn, /model: 'openrouter\/free'/); assert.match(fn, /db\.rpc\('ai_take', \{ p_ai: 'gladius'/); assert.match(fn, /daily_limit \?\? 55/);
assert.match(fn, /from\('ai_prompts'\)\.select\('name,prompt,daily_limit'\)\.like\('name', 'gladius%'\)/); assert.match(fn, /application\/rss\+xml/); assert.match(fn, /'gladius', 'news'/);
assert.match(fn, /eq\('status', 'published'\)\.lte\('publish_at'/);
ok('Gladius on the free Nexus key (free models), prompts and the 55-a-day limit from Apoji Admin, maintenance switch, published posts only; one RSS feed');

// ---------- News in Nexus
assert.match(main, /ipcMain\.handle\('news:latest'/); assert.match(preload, /news: \{ latest: \(\) => call\('news:latest'\)/);
assert.match(R('renderer/index.html'), /data-act="news"/); assert.match(hud, /function newsPanel\(/); assert.match(hud, /Read the full story/); assert.match(main, /story: \{ slug: rows\[0\]\.slug/);
const tools = require('../src/tools'); assert.ok(tools.buildToolset({ agentic: false, settings: {}, helperBuilt: false, mcp: null, text: "what's the latest news?" }).tools.some(t => t.name === 'news_latest'));
assert.match(main, /news: (async )?n => (\(await )?newsLatest\(n\)/);
ok('News inside Nexus: ☰ → News, "Read the full story" in What\'s New, agents read the latest posts');

// ---------- SQL
const sql = R('supabase/nexus-v4.6.0.sql'), imp = R('supabase/apoji-news-import.sql');
assert.match(sql, /create table if not exists public\.articles/); assert.match(sql, /using \(status = 'published' and publish_at <= now\(\)\)/); assert.match(sql, /admin_article_save\(p jsonb\)/);
assert.match(sql, /insert into storage\.buckets[^;]*'news'/); assert.match(sql, /create table if not exists public\.ai_prompts/); assert.match(sql, /revoke all on public\.ai_prompts from anon, authenticated/);
assert.match(sql, /function public\.ai_take\(p_ai text, p_who text, p_limit int\)/); assert.match(sql, /revoke all on function public\.ai_take\(text, text, int\) from public, anon, authenticated/);
for (const k of ['gladius_single', 'gladius_all', 'gladius_chronos', 'gladius_legio', 'gladius_senatus', 'monra']) assert.match(sql, new RegExp(`\\$q+\\$${k}\\$q+\\$`));
assert.match(sql, /Quantum Clarity, Timeless Mastery/); assert.match(sql, /Monra • Infinite Possibilities, One AI/); assert.match(sql, /, 55\)/);
assert.strictEqual((imp.match(/::timestamptz, \d+, 'Apoji_News'\)/g) || []).length, 37, 'the 37 old articles'); assert.match(imp, /on conflict \(slug\) do nothing/);
ok('nexus-v4.6.0.sql: articles, news bucket, prompts (Gladius x5 + Monra, as written), daily limits; the 37 old articles to import');

assert.ok(require('./_version').atLeast('4.6.0')); assert.ok(JSON.parse(R('docs/whats-new/changes.json')).some(c => c.version === '4.6.0'));
ok('version 4.6.x');
console.log(`\n${n} 4.6.0 checks passed`);
