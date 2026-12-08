// 4.8.5 Knowledge Base, desktop side.
//   • Your info (about me, facts, notes, links) lives in the Convex backend (convex/kb.ts): only you can read it, it syncs
//     to N28C and Test Run, and agents read the bits that match your message before they answer.
//   • "What you've contributed" lists EVERY example you shared for training, rated or not: 👍 good, 👎 bad, corrected,
//     not rated yet, and the ones that became lessons. (Before, Settings → Training said "86 shared" but only listed
//     the 6 lessons, so the other 80 were invisible.) Those rows come from Supabase (training_examples, your own rows).
// Convex is called over its HTTP API with your normal Nexus sign-in (Convex checks the Supabase token; auth.config.ts).
//   createKb({ cloud, fetchImpl, url }) → { status, list, add, update, remove, search, contributions, teach, prompt, url }
'use strict';

// The production deployment (`npx convex deploy`). For the dev one set NEXUS_CONVEX_URL=https://canny-cow-506.convex.cloud
const DEFAULT_URL = 'https://prestigious-avocet-75.convex.cloud';

function createKb({ cloud, fetchImpl = globalThis.fetch, url = process.env.NEXUS_CONVEX_URL || DEFAULT_URL, timeout = 8000 } = {}) {
  const base = String(url || '').replace(/\/+$/, '');
  async function call(kind, path, args = {}, { ms = timeout } = {}) {
    if (!cloud?.session) throw new Error('Sign in to Nexus to use your knowledge base.');
    await cloud.ensureFresh?.();
    const go = () => {
      const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
      return fetchImpl(`${base}/api/${kind}`, { method: 'POST', signal: ac.signal, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cloud.session.accessToken}` }, body: JSON.stringify({ path, args, format: 'json' }) })
        .finally(() => clearTimeout(t));
    };
    let r = await go();
    if (r.status === 401 && await cloud.forceRefresh?.()) r = await go();
    const j = await r.json().catch(() => null);
    if (!j) throw new Error(`Knowledge base ${r.status}`);
    if (j.status === 'error') throw new Error(typeof j.errorData === 'string' ? j.errorData : String(j.errorMessage || 'Knowledge base error').replace(/^\[.*?\]\s*/, '').replace(/^Uncaught Error:\s*/, '').split('\n')[0]);
    return j.value;
  }
  const q = (p, a, o) => call('query', p, a, o), m = (p, a, o) => call('mutation', p, a, o);
  const source = process.platform === 'win32' ? 'windows' : 'mac';

  // Every example you've shared, newest first, whatever its rating. filter: all | good | bad | corrected | unrated | lessons
  async function contributions({ filter = 'all', limit = 200, offset = 0 } = {}) {
    if (!cloud?.session) throw new Error('Sign in to see what you\'ve contributed.');
    const cols = 'ref,created_at,agent,model,source,prompt,answer,rating,correction,approved,lesson';
    const f = { good: '&rating=eq.1', bad: '&rating=eq.-1', corrected: '&correction=not.is.null', unrated: '&rating=eq.0&correction=is.null', lessons: '&approved=eq.true' }[filter] || '';
    const uid = encodeURIComponent(cloud.session.user?.id || '');
    let rows;
    try { rows = await cloud.rest(`training_examples?select=${cols}&user_id=eq.${uid}${f}&order=created_at.desc&limit=${Math.min(500, limit)}&offset=${Math.max(0, offset)}`, { auth: true }); }
    catch (e) {   // older tables: no rating/correction/approved columns yet
      if (!/42703|column/.test(e.message)) throw e;
      rows = await cloud.rest(`training_examples?select=ref,created_at,agent,model,source,prompt,answer&user_id=eq.${uid}&order=created_at.desc&limit=${Math.min(500, limit)}`, { auth: true });
    }
    return (rows || []).map(r => ({ ref: r.ref, at: r.created_at, agent: r.agent || '', model: r.model || '', source: r.source || '',
      prompt: String(r.prompt || '').slice(0, 600), answer: String(r.answer || '').slice(0, 1200), correction: r.correction ? String(r.correction).slice(0, 1200) : '',
      rating: +r.rating || 0, lesson: !!r.approved, rule: r.lesson || '', kind: r.approved ? 'lesson' : r.correction ? 'corrected' : +r.rating > 0 ? 'good' : +r.rating < 0 ? 'bad' : 'unrated' }));
  }
  // Counts for the chips at the top (one small request each, run together)
  async function contributionCounts() {
    if (!cloud?.session) return null;
    const uid = encodeURIComponent(cloud.session.user?.id || '');
    const count = async f => { try { const rows = await cloud.rest(`training_examples?select=ref&user_id=eq.${uid}${f}&limit=1000`, { auth: true }); return rows.length; } catch { return null; } };
    const [all, good, bad, corrected, lessons] = await Promise.all(['', '&rating=eq.1', '&rating=eq.-1', '&correction=not.is.null', '&approved=eq.true'].map(count));
    return { all, good, bad, corrected, lessons, unrated: all == null ? null : Math.max(0, all - (good || 0) - (bad || 0)) };
  }

  // What agents read before answering: about-me items plus the best matches (short, quick, never blocks a chat)
  async function prompt(text, { space = '', ms = 1200 } = {}) {
    if (!cloud?.session || String(text || '').trim().length < 3) return '';
    try {
      const r = await q('kb:search', { q: String(text).slice(0, 300), ...(space ? { space } : {}), limit: 4 }, { ms });
      const about = (r?.about || []).slice(0, 6), hits = (r?.hits || []).slice(0, 4);
      if (!about.length && !hits.length) return '';
      return '\n\n[FROM THE USER\'S KNOWLEDGE BASE — things they saved about themselves and their work. Use them when they help; don\'t recite them.]'
        + (about.length ? '\nAbout them: ' + about.map(x => String(x.text).replace(/\s+/g, ' ').slice(0, 300)).join(' · ') : '')
        + (hits.length ? '\n' + hits.map(x => `• ${x.title ? x.title + ': ' : ''}${String(x.text).replace(/\s+/g, ' ').slice(0, 500)}${x.url ? ` (${x.url})` : ''}`).join('\n') : '');
    } catch { return ''; }
  }

  return {
    url: base,
    status: () => q('kb:status'),
    list: (o = {}) => q('kb:list', { ...(o.kind ? { kind: o.kind } : {}), ...(o.space !== undefined ? { space: o.space } : {}), limit: Math.min(300, +o.limit || 300) }),
    add: o => m('kb:add', { kind: o.kind || 'note', text: String(o.text || ''), ...(o.title ? { title: String(o.title) } : {}), ...(o.url ? { url: String(o.url) } : {}), ...(o.space ? { space: String(o.space) } : {}), ...(o.tags ? { tags: o.tags } : {}), source }),
    update: o => m('kb:update', { id: o.id, ...(o.title !== undefined ? { title: o.title } : {}), ...(o.text !== undefined ? { text: o.text } : {}), ...(o.useInChats !== undefined ? { useInChats: !!o.useInChats } : {}) }),
    remove: id => m('kb:remove', { id }),
    teach: o => m('teach:submit', { kind: o.kind === 'correction' ? 'correction' : 'fact', text: String(o.text || ''), ...(o.wrong ? { wrong: o.wrong } : {}), ...(o.right ? { right: o.right } : {}), ...(o.sourceUrl ? { sourceUrl: o.sourceUrl } : {}) }),
    teachMine: () => q('teach:mine'),
    contributions, contributionCounts, prompt
  };
}

module.exports = { createKb, DEFAULT_URL };
