#!/usr/bin/env node
// Nexus '28 Home Server for a NAS or any always-on computer (4.5.0). No Docker: Node 18 or newer is all it needs.
//   node server/index.js                      (from the Nexus folder; data goes in ./nexus-home-data)
//   NEXUS_HOME_DIR=/volume1/nexus NEXUS_HOME_PORT=28280 NEXUS_HOME_NAME="Living room NAS" node server/index.js
// Then pair your computers: this prints a 6-digit code (press Enter for a new one). See server/README.md.
'use strict';
const path = require('path'), fs = require('fs'), readline = require('readline');
const { HomeServer, ENGINES } = require('../src/homeserver');

const dir = path.resolve(process.env.NEXUS_HOME_DIR || path.join(process.cwd(), 'nexus-home-data'));
const cfgFile = path.join(dir, 'config.json');
fs.mkdirSync(dir, { recursive: true });
if (!fs.existsSync(cfgFile)) fs.writeFileSync(cfgFile, JSON.stringify({ name: '', engines: ENGINES, providers: { openai: { base: 'https://api.openai.com/v1', key: '' } } }, null, 2));
const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));

// always-on agents here: a local model on this box ("ollama/llama3.2"), or an OpenAI-compatible provider with YOUR key
// from config.json. Never the Nexus keys.
async function runAgent(a, input) {
  const prov = a.model?.provider || 'home', model = a.model?.model || 'ollama/llama3.2';
  let base, key = '', m = model;
  if (prov === 'home' || prov === 'ollama' || prov === 'lmstudio') {
    const [eng, ...rest] = (prov === 'home' ? model : `${prov}/${model}`).split('/'); base = (cfg.engines || ENGINES)[eng]; m = rest.join('/');
    if (!base) throw new Error('Pick a local model like ollama/llama3.2.');
  } else { const p = (cfg.providers || {})[prov]; if (!p?.key) throw new Error(`Add your ${prov} key to ${cfgFile}.`); base = p.base; key = p.key; }
  const r = await fetch(base.replace(/\/+$/, '') + '/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {}) },
    body: JSON.stringify({ model: m, stream: false, messages: [{ role: 'system', content: `You are "${a.name}", an always-on Nexus '28 agent on the user's home server. It is ${new Date().toLocaleString()}. Do the job and answer with the result only.` }, { role: 'user', content: a.prompt + (input ? '\n\n' + input : '') }] }) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error?.message || `Model error ${r.status}`);
  return j.choices?.[0]?.message?.content || '';
}

const hs = new HomeServer({ dir, name: cfg.name || process.env.NEXUS_HOME_NAME || require('os').hostname(), port: +process.env.NEXUS_HOME_PORT || 28280, engines: cfg.engines || ENGINES, appVersion: 'server', runAgent,
  log: m => console.log(new Date().toISOString(), m), notify: e => console.log(`[agent] ${e.name}: ${e.ok ? 'done' : 'failed'} · ${String(e.text).slice(0, 200)}`) });
hs.start().then(st => {
  console.log(`Nexus Home Server "${st.name}" on ${st.addresses.map(a => a + ':' + st.port).join(', ') || 'port ' + st.port}`);
  console.log(`Data: ${dir}`);
  const show = () => { const c = hs.newCode(); console.log(`\nPairing code: ${c.code}  (10 minutes; press Enter for a new one)`); };
  show();
  if (process.stdin.isTTY) readline.createInterface({ input: process.stdin }).on('line', show);
}).catch(e => { console.error('Could not start:', e.message); process.exit(1); });
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => hs.stop().then(() => process.exit(0)));
