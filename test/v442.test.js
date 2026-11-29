// 4.4.2: agent looks from Apoji Admin (color, gradient, tagline, classic models, Axiom), Solis pictures on the Nexus key
const assert = require('assert'), fs = require('fs'), path = require('path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0; const ok = t => { n++; console.log('  ✓ ' + t); };

(async () => {
  // look settings reach the personas (main.agentStage), classic models matched by prompt name
  const main = R('main.js'), cl = R('src/cloud.js');
  assert.ok(cl.includes("agent_settings?select=agent,tier,free_limit,stage,beta_label,note,color,gradient,tagline,prompt_name") && cl.includes(".catch(() => this.rest('agent_settings?select=agent,tier,free_limit,stage,beta_label,note'))"));
  assert.ok(main.includes('const cfgOf = p => p.legacy ? byPrompt[p.promptName || p.name] : AS[p.base || p.id];') && main.includes('own = !p.custom && !p.release') && main.includes("out.beta = p.apex ? c.beta_label !== false"));
  assert.ok(R('src/personas.js').includes('promptName: r.name'));
  // run agentStage on its own
  const src = main.slice(main.indexOf('function agentStage(list) {'), main.indexOf('\n}\n', main.indexOf('function agentStage(list) {')) + 2);
  const cloud = { agentSettings: { solis: { color: '#112233', gradient: null, tagline: 'Worlds', stage: 'all' }, lyte: { color: '#445566', gradient: ['#445566', '#778899'], stage: 'beta' }, 'classic:x': { prompt_name: 'Nexus -9.2 Hailos', color: '#abcdef', stage: 'all' }, axiom: { beta_label: false, color: '#ff0000', stage: 'off' } }, account: () => ({ beta: true }) };
  const agentStage = new Function('cloud', src + '; return agentStage;')(cloud);
  const out = agentStage([{ id: 'solis', color: '#F59E0B', gradient: ['#F59E0B', '#FDE68A'], tag: 'old' }, { id: 'lyte', color: '#7dffb2' }, { id: 'legacy:hailos', legacy: true, promptName: 'Nexus -9.2 Hailos', name: 'Nexus -9.2 Hailos', color: '#000000' },
    { id: 'axiom', apex: true, beta: true, color: '#ff3b4f' }, { id: 'mine', custom: true, base: 'solis', color: '#999999' }, { id: 'new:x', release: true, base: 'lyte', color: '#888888' }]);
  const by = Object.fromEntries(out.map(p => [p.id, p]));
  assert.strictEqual(by.solis.color, '#112233'); assert.strictEqual(by.solis.gradient, undefined, 'a saved color without a gradient drops the built-in one'); assert.strictEqual(by.solis.tag, 'Worlds');
  assert.deepStrictEqual(by.lyte.gradient, ['#445566', '#778899']); assert.strictEqual(by.lyte.beta, true);
  assert.strictEqual(by['legacy:hailos'].color, '#abcdef');
  assert.ok(by.axiom, 'Axiom never hidden by these settings'); assert.strictEqual(by.axiom.beta, false); assert.strictEqual(by.axiom.color, '#ff0000');
  assert.strictEqual(by.mine.color, '#999999'); assert.strictEqual(by['new:x'].color, '#888888');
  ok('agent looks: color, gradient, tagline, BETA label (classic models by prompt name; custom agents and New models keep theirs)');

  // Solis pictures: own key, or the plan through premium-chat/images; default model from Apoji Admin
  const lumina = require('../src/lumina');
  assert.strictEqual(lumina.body({ prompt: 'a castle' }, 'openai/gpt-image-1').model, 'openai/gpt-image-1');
  assert.strictEqual(lumina.body({ prompt: 'a castle' }, 'not a model').model, lumina.DEFAULT_MODEL);
  let seen = null; const fake = async (u, o) => { seen = { u, o }; return { ok: true, status: 200, json: async () => ({ data: [{ b64_json: 'aGVsbG8=', media_type: 'image/png' }], model: 'google/x-image' }) }; };
  const r = await lumina.render({ prompt: 'a castle' }, { key: 'jwt', fetch: fake, endpoint: 'https://p/functions/v1/premium-chat/images', headers: { apikey: 'k', 'X-Nexus-Turn': 't1' }, plan: true });
  assert.strictEqual(seen.u, 'https://p/functions/v1/premium-chat/images'); assert.strictEqual(seen.o.headers['X-Nexus-Turn'], 't1'); assert.strictEqual(r.model, 'google/x-image');
  await assert.rejects(lumina.render({ prompt: 'x castle' }, {}), /Pro or Max plan/);
  assert.ok(main.includes("const viaPlan = !own && route?.baseUrl && /premium-chat/.test(route.baseUrl);") && main.includes("luminaRun(a, convId || convos.active()?.id, signal, route)") && main.includes('cloud?.extras?.premium?.models?.solis_image'));
  const pc = R('supabase/functions/premium-chat/index.ts');
  assert.ok(pc.includes("path.endsWith('/images')) return images(req, db, uid, staff)") && pc.includes("modelFor(db, 'solis_image')") && pc.includes("p_agent: 'paragon', p_turn: turn") && pc.includes('solis_image: await modelFor(db, \'solis_image\')'));
  ok('Solis pictures: your own key, or Pro/Max through premium-chat/images with the model picked in Apoji Admin');

  const ch = require('../docs/whats-new/changes.json')[0]; assert.strictEqual(ch.version, require('../package.json').version); assert.ok(!/\p{Extended_Pictographic}/u.test(JSON.stringify(ch)));
  assert.ok(R('docs/try/x44.js').includes("select('agent,tier,free_limit,stage,beta_label,color,gradient,tagline')"));
  ok('version 4.4.2; Test Run follows the looks too');
  console.log(`v4.4.2: ${n} passed`);
})().catch(e => { console.error(e); process.exit(1); });
