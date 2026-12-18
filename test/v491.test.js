// 4.9.1: N28C + Test Run redesign, gold "Nexus Observatory", stars on every theme, solid menus
const assert = require('assert'), fs = require('fs'), path = require('path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0; const ok = t => { n++; console.log('  ✓ ' + t); };

const css = R('renderer/observatory.css');
assert.match(css, /\[data-theme="green"\] \{\n  --accent: #f0cf8a;/);
assert.match(css, /--starfield: url\("data:image\/svg\+xml/); assert.match(css, /\.shell::before/); assert.match(css, /@keyframes obsTwinkle/);
assert.ok(!/\[data-theme="green"\][^{]*\.shell::before/.test(css), 'the stars are on every theme, not just the default');
assert.match(css, /\.act-menu, html\[data-look="observatory"\] \.agent-menu[\s\S]*?#0c101a !important/);
assert.match(css, /html\[data-look="observatory"\]\.see-through \.topbar/);
ok('gold default, a starfield on every theme, solid menus, a readable top bar when see-through');

global.window = {}; global.document = { documentElement: { dataset: { look: 'observatory' }, style: { setProperty() {}, removeProperty() {} }, classList: { toggle() {} } }, getElementById: () => ({}), createElement: () => ({}), head: { appendChild() {} } };
const cz = require('../renderer/cosmetics');
assert.strictEqual(cz.CATALOG.find(x => x.id === 'theme:green').name, 'Nexus Observatory'); assert.strictEqual(cz.APP_THEMES.green.accent, '#f0cf8a');
document.documentElement.dataset.look = 'classic';
assert.strictEqual(cz.CATALOG.find(x => x.id === 'theme:green').name, 'Nexus Green'); assert.strictEqual(cz.APP_THEMES.green.accent, '#3dffa0');
require('../renderer/theme.js');
assert.strictEqual(window.NexusTheme.list({}).find(t => t.id === 'green').name, 'Nexus Observatory');
assert.strictEqual(window.NexusTheme.list({ look: 'classic' }).find(t => t.id === 'green').name, 'Nexus Green');
const { phoneTheme } = require('../src/companion');
assert.strictEqual(phoneTheme({}).name, 'Nexus Observatory'); assert.strictEqual(phoneTheme({}).accent, '#f0cf8a'); assert.strictEqual(phoneTheme({ look: 'classic' }).name, 'Nexus Green');
ok('the default theme is "Nexus Observatory" with the Observatory look and "Nexus Green" with Classic HUD (desktop, shop and phone)');

const pc = R('docs/companion/observatory.css');
assert.match(pc, /--mono: "NX Inter"/, 'no monospace labels'); assert.match(pc, /--code: "NX Mono"/);
assert.match(pc, /\[data-app="n28c"\] nav\.tabs \{[^}]*border-radius: 30px/); assert.match(pc, /\[data-app="n28c"\] header \.t b \{[^}]*white-space: nowrap/);
assert.match(pc, /\[data-app="try"\] \.agent-pick \{ flex: 1 1 auto; min-width: 0; overflow-x: auto/);
assert.match(pc, /body::before \{ background: var\(--starfield-bright\)/);
assert.match(R('docs/try/index.html'), /<div class="brand"><b>Nexus '28<\/b>/);
assert.match(R('docs/try/try.js'), /const ACCENTS = \[\['#f0cf8a'/);
ok('N28C and Test Run redesign: Inter labels, floating tab bar, one-line header, Test Run fits a phone');
assert.ok(require('./_version').atLeast('4.9.1'));
console.log(`v4.9.1: ${n} passed`);
