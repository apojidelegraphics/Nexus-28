// 4.8.5 Hermes Agent, built into Nexus.
//   • A provider: pick "Hermes Agent (local)" for any agent and that agent's answers come from your Hermes (its own
//     tools, skills and memory). Each Nexus chat keeps one Hermes session (X-Hermes-Session-Id), so Hermes remembers it.
//   • A tool: Paragon (and any agent that can act) can hand a job to Hermes with ask_hermes, and gets Hermes's answer back.
//   • Setup help: Settings → Providers → Hermes Agent finds Hermes on this computer, says whether its API server is on,
//     and can bring over the API_SERVER_KEY from ~/.hermes/.env when you click (Nexus never reads it by itself).
// Hermes's API server is OpenAI-compatible: http://localhost:8642/v1 (platforms.api_server in ~/.hermes/config.yaml).
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');

const DEFAULT_BASE = 'http://localhost:8642/v1';
const home = () => process.env.HERMES_HOME || path.join(os.homedir(), '.hermes');
const trim = u => String(u || '').replace(/\/+$/, '');
const root = base => trim(base || DEFAULT_BASE).replace(/\/v1$/, '');

// One Hermes session per Nexus chat (Hermes keeps the conversation and its memory on its side)
function sessionHeaders(convId) {
  const id = String(convId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60);
  return id ? { 'X-Hermes-Session-Id': 'nexus-' + id } : {};
}

// What's on this computer (no secrets are read here)
function installed() {
  const h = home();
  return { home: h, installed: fs.existsSync(h) && (fs.existsSync(path.join(h, 'config.yaml')) || fs.existsSync(path.join(h, 'hermes-agent'))) };
}

// The key from ~/.hermes/.env, only when the person clicks "Use my Hermes key"
function readKey() {
  try {
    const txt = fs.readFileSync(path.join(home(), '.env'), 'utf8');
    const m = txt.match(/^\s*(?:export\s+)?API_SERVER_KEY\s*=\s*["']?([^"'\r\n#]+)["']?/m);
    return m ? m[1].trim() : '';
  } catch { return ''; }
}

// Is the API server answering? (health needs no key; /v1/models checks the key)
async function status({ base, key, fetchImpl = globalThis.fetch, timeout = 2500 } = {}) {
  const out = { ...installed(), api: false, keyOk: null, base: trim(base || DEFAULT_BASE), error: '' };
  const get = async (url, headers = {}) => {
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), timeout);
    try { return await fetchImpl(url, { headers, signal: ac.signal }); } finally { clearTimeout(t); }
  };
  try { const r = await get(root(base) + '/health'); out.api = r.ok || r.status === 401; }
  catch { out.error = 'not_running'; return out; }
  if (key) { try { const r = await get(out.base + '/models', { Authorization: 'Bearer ' + key }); out.keyOk = r.ok; if (!r.ok) out.error = r.status === 401 || r.status === 403 ? 'bad_key' : 'http_' + r.status; } catch (e) { out.keyOk = false; out.error = e.message; } }
  return out;
}

// Plain-language next step for Settings
function advice(st) {
  if (!st.installed) return 'Hermes Agent isn\'t on this computer. Install it from hermes-agent.nousresearch.com, then come back.';
  if (!st.api) return 'Hermes is installed, but its API server is off. In ~/.hermes/config.yaml set platforms → api_server → enabled: true, put a long random API_SERVER_KEY in ~/.hermes/.env (openssl rand -hex 32), then run: hermes gateway restart';
  if (st.keyOk === false) return st.error === 'bad_key' ? 'Hermes answered, but the key was refused. Click "Use my Hermes key" to copy it from ~/.hermes/.env again.' : 'Hermes answered, but checking the key failed: ' + st.error;
  if (st.keyOk) return 'Connected. Pick "Hermes Agent (local)" for an agent in Agents, or let Paragon hand jobs to Hermes (ask_hermes).';
  return 'Hermes is running. Add its key (or click "Use my Hermes key") to connect.';
}

// The ask_hermes tool: Nexus agents hand a whole job to Hermes and get its answer back
const TOOL = {
  name: 'ask_hermes',
  description: "Hand a task to the user's Hermes Agent (it runs on this computer with its own tools, skills, memory and messaging bots such as Discord). Use it when the user mentions Hermes, or for jobs Hermes is set up for (its skills, cron jobs, its bots). Give it the whole task in plain words; you get its final answer back.",
  parameters: { type: 'object', properties: { task: { type: 'string', description: 'The complete task for Hermes, with any details it needs.' } }, required: ['task'] }
};
function describe(args) { return { label: 'Asking Hermes Agent', detail: String(args?.task || '').slice(0, 100) }; }

async function ask({ task, base, key, convId, signal, fetchImpl = globalThis.fetch, timeout = 180e3 }) {
  const q = String(task || '').trim().slice(0, 8000);
  if (!q) return { content: 'What should Hermes do?', error: true };
  if (!key) return { content: 'Hermes Agent isn\'t connected yet (Settings → Providers → Hermes Agent).', error: true };
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), timeout);
  const stop = () => ac.abort(); signal?.addEventListener?.('abort', stop, { once: true });
  try {
    const r = await fetchImpl(trim(base || DEFAULT_BASE) + '/chat/completions', {
      method: 'POST', signal: ac.signal,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key, ...sessionHeaders(convId ? 'tool-' + convId : '') },
      body: JSON.stringify({ model: 'hermes-agent', stream: false, messages: [{ role: 'user', content: q }] })
    });
    if (!r.ok) return { content: `Hermes said no (${r.status}). ${r.status === 401 || r.status === 403 ? 'Its key changed: Settings → Providers → Hermes Agent → Use my Hermes key.' : ''}`.trim(), error: true };
    const j = await r.json();
    const text = String(j?.choices?.[0]?.message?.content || '').trim();
    return { content: text || '(Hermes finished without a reply.)', activity: { summary: 'Hermes answered' } };
  } catch (e) {
    return { content: e.name === 'AbortError' ? (signal?.aborted ? 'Stopped.' : 'Hermes took too long to answer.') : 'Hermes isn\'t reachable. Is its gateway running? (hermes gateway status)', error: true };
  } finally { clearTimeout(t); signal?.removeEventListener?.('abort', stop); }
}

module.exports = { DEFAULT_BASE, sessionHeaders, installed, readKey, status, advice, TOOL, describe, ask };
