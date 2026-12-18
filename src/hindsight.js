// 4.9.0 Hindsight (vectorize.io's open-source agent memory) for the knowledge base. Off until you turn it on
// (Settings → Knowledge → Hindsight). Works with Hindsight on this computer (Docker or `hindsight-api`, port 8888) or
// Hindsight Cloud (https://api.hindsight.vectorize.io with an API key, kept in the Keychain like your other keys).
//   • retain   after a chat turn, what you said and the answer go into your memory bank (Hindsight pulls out the facts)
//              and so does everything you add to the knowledge base
//   • recall   before an agent answers, the memories that match your message are added to its prompt
//   • reflect  Settings → Knowledge → "What has Nexus learned?" asks Hindsight to sum up what it knows about a topic
// Nothing is sent while it's off, nothing goes in from incognito chats, and Axiom never uses it.
//   const hs = createHindsight({ getConfig: () => ({ on, url, bank }), getKey: () => key, fetchImpl })
'use strict';

const LOCAL = 'http://localhost:8888', CLOUD = 'https://api.hindsight.vectorize.io';
const okUrl = u => /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(u) || /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(u);
const cleanUrl = u => String(u || '').trim().replace(/\/+$/, '').replace(/\/v1(\/default)?$/, '');
const cleanBank = b => String(b || '').trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'nexus';
function config(raw = {}) {
  const url = cleanUrl(raw.url) || LOCAL;
  return { on: !!raw.on, url: okUrl(url) ? url : LOCAL, bank: cleanBank(raw.bank), retain: raw.retain !== false, recall: raw.recall !== false };
}

function createHindsight({ getConfig = () => ({}), getKey = () => '', fetchImpl = globalThis.fetch, log = () => {} } = {}) {
  let made = '';   // the bank we already created this run
  const cfg = () => config(getConfig() || {});
  async function call(method, p, body, { ms = 8000 } = {}) {
    const c = cfg(), key = getKey() || '';
    if (c.url.includes('vectorize.io') && !key) throw new Error('Hindsight Cloud needs an API key.');
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
    let r;
    try { r = await fetchImpl(c.url + p, { method, signal: ac.signal, headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); }
    catch (e) { throw new Error(e.name === 'AbortError' ? 'Hindsight took too long.' : `Can't reach Hindsight at ${c.url}.`); }
    finally { clearTimeout(t); }
    const text = await r.text(); let j = null; try { j = text ? JSON.parse(text) : null; } catch {}
    if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'Hindsight said no: check the API key.' : (j?.detail && typeof j.detail === 'string' ? j.detail : `Hindsight ${r.status}`));
    return j;
  }
  const bankPath = () => `/v1/default/banks/${encodeURIComponent(cfg().bank)}`;
  async function ensureBank() {
    const c = cfg(); if (made === c.url + '|' + c.bank) return;
    await call('PUT', bankPath(), { name: "Nexus '28", mission: "Long-term memory for the user's Nexus '28 agents: who they are, their work, projects, preferences and decisions." });
    made = c.url + '|' + c.bank;
  }

  async function check() {
    try { await ensureBank(); const r = await call('POST', bankPath() + '/memories/recall', { query: 'about me', max_tokens: 256, budget: 'low' }); return { ok: true, url: cfg().url, bank: cfg().bank, sample: (r?.results || []).length }; }
    catch (e) { return { ok: false, error: e.message, url: cfg().url }; }
  }
  // what you said + the answer (or a knowledge base item). Async on Hindsight's side, so a chat never waits on it.
  async function retain(content, { context = 'nexus chat', tags = [], documentId, at } = {}) {
    const c = cfg(); if (!c.on || !c.retain) return false;
    const text = String(content || '').trim(); if (text.length < 8) return false;
    await ensureBank();
    await call('POST', bankPath() + '/memories', { items: [{ content: text.slice(0, 12000), context, tags: tags.slice(0, 8), ...(documentId ? { document_id: documentId } : {}), timestamp: new Date(at || Date.now()).toISOString() }], async: true });
    return true;
  }
  async function recall(query, { max = 6, ms = 1500 } = {}) {
    const c = cfg(); if (!c.on || !c.recall || String(query || '').trim().length < 3) return [];
    await ensureBank();
    const r = await call('POST', bankPath() + '/memories/recall', { query: String(query).slice(0, 500), max_tokens: 1200, budget: 'low' }, { ms });
    return (r?.results || []).slice(0, max).map(x => ({ text: String(x.text || ''), type: x.type || '', when: x.occurred_start || '' }));
  }
  async function reflect(query) {
    if (!cfg().on) throw new Error('Turn on Hindsight first.');
    await ensureBank();
    const r = await call('POST', bankPath() + '/reflect', { query: String(query || 'What do you know about me?').slice(0, 500), budget: 'mid' }, { ms: 60000 });
    return { text: String(r?.text || '').trim() };
  }
  // the block the agent reads (empty when off, unreachable or nothing matches; never blocks a chat for long)
  async function prompt(text, o = {}) {
    try {
      const m = await recall(text, o); if (!m.length) return '';
      return "\n\n[FROM HINDSIGHT — what Nexus remembers from earlier chats and the user's knowledge base. Use it when it helps; it may be out of date.]\n"
        + m.map(x => `• ${x.text.replace(/\s+/g, ' ').slice(0, 400)}${x.when ? ` (${x.when.slice(0, 10)})` : ''}`).join('\n');
    } catch (e) { log('hindsight recall', e.message); return ''; }
  }
  // after a chat turn (called without await)
  function afterTurn({ user, answer, persona, incognito, apex } = {}) {
    if (incognito || apex || !cfg().on) return;
    const u = String(user || '').trim(), a = String(answer || '').trim(); if (!u || !a) return;
    retain(`User: ${u.slice(0, 4000)}\n${persona || 'Nexus'}: ${a.slice(0, 6000)}`, { context: `chat with ${persona || 'Nexus'}`, tags: ['chat'] }).catch(e => log('hindsight retain', e.message));
  }
  return { check, retain, recall, reflect, prompt, afterTurn, config: cfg };
}
module.exports = { createHindsight, config, LOCAL, CLOUD, okUrl };
