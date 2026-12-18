// 4.9.2: N28C + Test Run redesign (layout, not just color), fresh pages on phones, theme name follows the look, the web pages
const assert = require('assert'), fs = require('fs'), path = require('path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0; const ok = t => { n++; console.log('  ✓ ' + t); };

const app = R('docs/companion/app.js'), css = R('docs/companion/observatory.css');
assert.match(app, /const obsLook = \(\) => document\.documentElement\.dataset\.look !== 'classic';/);
assert.match(app, /function greeting\(\)/); assert.match(app, /class="greet-eye"/); assert.match(app, /class="hbtn ic" id="startBtn"/);
assert.match(css, /#v-chat > \.n43-mode \{ order: 9;/); assert.match(css, /\[data-app="n28c"\] \.suggest \{ display: flex; flex-wrap: wrap;/);
assert.match(css, /\[data-app="n28c"\] \.item \{ border: 0; border-bottom: 1px solid var\(--line\); border-radius: 0;/);
assert.match(css, /#v-chat\.on \{ display: flex;/, 'only the open tab is shown');
assert.match(css, /\[data-app="try"\] \.cat-tabs button\.on \{[^}]*inset 0 -2px 0 var\(--gold\)/);
assert.match(css, /@media \(min-width: 900px\) \{ html\[data-look="observatory"\]\[data-app="try"\] \.shell/);
ok('N28C and Test Run have new layouts (greeting, icon buttons, chips, rows, tabs, floating composer)');

for (const f of ['docs/companion/sw.js', 'docs/try/sw.js']) assert.match(R(f), /fetch\(e\.request, \{ cache: 'no-cache' \}\)/);
for (const f of ['docs/companion/index.html', 'docs/try/index.html']) { const h = R(f); assert.match(h, /<meta name="nx-build" content="[\d.]+">/); assert.match(h, /sessionStorage\.getItem\('nxReload'\)/); }
ok('phones load the newest N28C and Test Run');

const cz = R('renderer/cosmetics.js'); assert.match(cz, /const setLook = fn =>/); assert.match(R('main.js'), /cosmetics\.setLook\(\(\) => store\.getSettings\(\)\.look === 'classic'/);
const c = require('../renderer/cosmetics'); c.setLook(() => 'classic'); assert.strictEqual(c.CATALOG.find(x => x.id === 'theme:green').name, 'Nexus Green'); assert.strictEqual(c.APP_THEMES.green.accent, '#3dffa0');
c.setLook(() => 'observatory'); assert.strictEqual(c.CATALOG.find(x => x.id === 'theme:green').name, 'Nexus Observatory'); assert.strictEqual(c.APP_THEMES.green.accent, '#f0cf8a'); c.setLook(null);
assert.ok(/name === 'nxLook'.*await renderProfile\(\)/.test(R('renderer/settings.js')));
ok('the default theme name and colors follow the look, also in the shop the Mac app sends');

const site = R('docs/assets/observatory-site.css'); assert.match(site, /--starfield:/); assert.match(site, /url\(\.\.\/companion\/fonts\/inter-latin-400-normal\.woff2\)/);
for (const [f, href] of [['docs/index.html', 'assets/'], ['docs/whats-new/index.html', '../assets/'], ['docs/news/index.html', '../assets/'], ['docs/status/index.html', '../assets/'], ['docs/terms/index.html', '../assets/'],
  ['docs/guide/index.html', '../assets/'], ['docs/demo/index.html', '../assets/'], ['docs/share/index.html', '../assets/'], ['docs/unsubscribe/index.html', '../assets/']]) {
  const h = R(f); assert.match(h, /<html[^>]*data-look="observatory"/, f); assert.ok(h.includes(`href="${href}observatory-site.css"`), f);
}
assert.match(R('scripts/build-terms.js'), /observatory-site\.css/);
ok('every Nexus web page uses the Observatory look');
assert.ok(require('./_version').atLeast('4.9.2'));
console.log(`v4.9.2: ${n} passed`);
