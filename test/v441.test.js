// 4.4.1: Solis above Paragon (and not in Test Run), widgets that don't creep, model settings, screenshot fixes
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0; const ok = t => { n++; console.log('  ✓ ' + t); };

// Solis above Paragon (the agent menu, N28C's picker and every list follow PERSONAS)
const ids = require('../src/personas').PERSONAS.map(p => p.id);
assert.ok(ids.indexOf('solis') >= 0 && ids.indexOf('solis') < ids.indexOf('paragon'));
ok('Solis sits above Paragon');

// Test Run: no Solis there (it's an app-only agent); Test Run only follows Model settings
const tj = R('docs/try/try.js'), x = R('docs/try/x44.js'), ti = R('docs/try/index.html');
assert.ok(!/solis/i.test(tj) && !/solis/i.test(ti) && !/solis/i.test(x) && !/StoryLattice|lattice-lib|nexus-lumina|LuminaRender|id="lattice"/.test(ti + tj + x), 'Solis is not in Test Run');
assert.ok(ti.includes('<script src="x44.js"></script>') && ti.indexOf('x44.js') > ti.indexOf('x43.js') && x.includes("from('agent_settings')"));
assert.ok(tj.includes("if (agent().ultra && route().provider === 'free') { window.TRS?.needKey?.(agent()); return; }"));
new vm.Script(x);
const tc = R('supabase/functions/try-chat/index.ts'); assert.ok(tc.includes("['solis', 'paragon', 'axiom'].includes(String(b.agent || '').toLowerCase())"));
ok('Test Run: no Solis; follows Model settings (an Ultra agent never uses the free key there)');

// widgets measure their own height (not scrollHeight, which counted the frames' moving pieces)
const dw = R('renderer/deskwidgets.js');
assert.ok(dw.includes("Math.ceil($('w').getBoundingClientRect().height)") && !dw.includes('.scrollHeight') && dw.includes('Math.abs(h - lastSent) <= 2'));
// no two @keyframes with the same name in the shared cosmetics (the later one silently replaced the first)
const kf = (R('renderer/cosmetics.js').match(/@keyframes\s+([\w-]+)/g) || []).map(s => s.split(/\s+/)[1]);
assert.deepStrictEqual(kf.filter((k, i) => kf.indexOf(k) !== i), []);
ok("widgets don't creep; frame animations don't clash");

// model settings from Apoji Admin
const access = require('../src/access');
access.setOverrides({ lyte: { tier: 'best', free_limit: 12 }, neodela: { free_limit: -1 }, solis: { tier: 'best' }, axiom: { tier: 'base' } });
assert.strictEqual(access.tierOf({ id: 'lyte' }).limit, 12); assert.strictEqual(access.tierOf({ id: 'lyte' }).id, 'best');
assert.strictEqual(access.tierOf({ id: 'neodela' }).limit, Infinity);
assert.strictEqual(access.tierOf({ id: 'solis' }).id, 'best');
assert.strictEqual(access.tierOf({ id: 'axiom', apex: true }).id, 'apex', 'Axiom stays Apex');
assert.strictEqual(access.tierOf({ id: 'mine', base: 'lyte' }).limit, 12, 'custom agents follow their base');
access.setOverrides({}); assert.strictEqual(access.tierOf({ id: 'lyte' }).limit, 95);
const main = R('main.js'), cl = R('src/cloud.js');
assert.ok(main.includes('return agentStage([...core') && main.includes("st === 'off' || st === 'owner' ? owner"));
assert.ok(cl.includes("this.rest('agent_settings?select=agent,tier,free_limit,stage,beta_label,note')") && cl.includes('this.fetchAgentSettings()]);'));
ok('model settings: tier, free chats, who sees it, BETA label (Axiom keeps its own page)');

// screenshot fixes
const n43 = R('docs/companion/n43.js'), ic = R('renderer/icons.js');
assert.ok(n43.includes("empty.querySelector('.n43-po')") && !n43.includes('📱 Phone-only'));
assert.ok(ic.includes("'📖': 'book'") && ic.includes("'ℹ': 'info'") && /\n    book: '/.test(ic) && /\n    info: '/.test(ic));
assert.ok(R('renderer/hud.css').includes('html.win .acc-jump { background: linear-gradient(rgba(var(--accent-rgb), .04)'));
assert.ok(R('docs/companion/sw.js').includes('n28c-shell-v4.4.1') && R('docs/try/sw.js').includes("'nexus-try-4.4.1'"));
const g2 = {}; vm.runInNewContext(R('renderer/terms-data.js'), g2); assert.strictEqual(g2.NexusTerms.TERMS.history[0].version, g2.NexusTerms.TERMS.version);
const ch = require('../docs/whats-new/changes.json')[0]; assert.strictEqual(ch.version, require('../package.json').version);
assert.ok(!/\p{Extended_Pictographic}/u.test(JSON.stringify(ch)));
ok('N28C phone-only line once, book and info icons, theme-colored jump bar, terms history, version 4.4.1');
console.log(`v4.4.1: ${n} passed`);
