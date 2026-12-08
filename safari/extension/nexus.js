// Nexus '28 for Safari. 4.8.5: asks the Nexus app on this Mac in the background (its bridge on 127.0.0.1:47131) and
// shows the answer right here, so the Nexus app doesn't have to open. If Nexus isn't running (or is older than 4.8.5),
// it falls back to the nexus28:// link, which opens the app. Nothing goes anywhere but this Mac.
const NX = {
  BRIDGE: 'http://127.0.0.1:47131',
  url(kind, params) { const q = new URLSearchParams(); for (const [k, v] of Object.entries(params)) if (v) q.set(k, String(v).slice(0, 18000)); return `nexus28://${kind}?${q}`; },
  prompt(action, p, ask = '') {
    const src = `${p.title}\n${p.url}`;
    if (action === 'summarize') return `Summarize this page in a few bullets, then one line on why it matters.\n\n${src}\n\n${p.text}`;
    if (action === 'selection') return `${p.selection}\n\n(From ${p.title} · ${p.url})`;
    return `${ask || 'Help me with this page.'}\n\n${src}\n\n${p.selection ? 'What I selected:\n' + p.selection + '\n\n' : ''}${p.text}`;
  },
  link(action, p, { ask = '', space = '' } = {}) {
    if (action === 'save') return NX.url('save', { title: p.title, url: p.url, text: p.selection || p.text.slice(0, 6000), space: space || 'Saved from Safari' });
    return NX.url('share', { text: NX.prompt(action, p, ask) });
  },
  // ---- 4.8.5 bridge
  store() { const b = globalThis.browser || globalThis.chrome; return b?.storage?.local; },
  async token() { try { const s = NX.store(); const r = s ? await s.get('nxToken') : {}; return r?.nxToken || ''; } catch { return ''; } },
  async setToken(t) { try { await NX.store()?.set({ nxToken: t || '' }); } catch {} },
  async call(path, body, { timeout = 120000 } = {}) {
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), timeout);
    try {
      const tok = await NX.token();
      const r = await fetch(NX.BRIDGE + path, { method: body ? 'POST' : 'GET', signal: ac.signal, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined });
      const j = await r.json().catch(() => ({ ok: false, error: 'bad_reply' }));
      return { status: r.status, ...j };
    } catch (e) { return { ok: false, offline: true, error: e.name === 'AbortError' ? 'Nexus took too long.' : 'Nexus isn\'t running.' }; }
    finally { clearTimeout(t); }
  },
  async ping() { return NX.call('/safari/ping', null, { timeout: 2500 }); },
  async pair() { const r = await NX.call('/safari/pair', { name: "Nexus '28 for Safari" }, { timeout: 90000 }); if (r.ok && r.token) await NX.setToken(r.token); return r; },
  // ask → { ok, text, agent, convId } · offline → { offline: true } · needs pairing → { pair: true }
  async ask(action, page, ask = '') {
    let r = await NX.call('/safari/ask', { action, page, ask });
    if (r.status === 401 || r.error === 'pair') { const p = await NX.pair(); if (!p.ok) return { ok: false, pair: true, error: p.error || 'Allow it in Nexus to answer here.' }; r = await NX.call('/safari/ask', { action, page, ask }); }
    return r;
  },
  async save(page, space) {
    let r = await NX.call('/safari/save', { page, space });
    if (r.status === 401 || r.error === 'pair') { const p = await NX.pair(); if (!p.ok) return { ok: false, pair: true, error: p.error }; r = await NX.call('/safari/save', { page, space }); }
    return r;
  },
  // a tiny, safe markdown: escaped text, **bold**, `code`, bullets, numbered lists, paragraphs, links
  md(t) {
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const inl = s => esc(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    const out = []; let list = null;
    for (const raw of String(t || '').replace(/```[a-z-]*\n[\s\S]*?```/g, '').split('\n')) {
      const line = raw.trimEnd(), b = line.match(/^\s*[-*•]\s+(.*)/), n = line.match(/^\s*\d+[.)]\s+(.*)/), h = line.match(/^#{1,4}\s+(.*)/);
      if (b || n) { const tag = b ? 'ul' : 'ol'; if (list !== tag) { if (list) out.push(`</${list}>`); out.push(`<${tag}>`); list = tag; } out.push(`<li>${inl((b || n)[1])}</li>`); continue; }
      if (list) { out.push(`</${list}>`); list = null; }
      if (h) out.push(`<p><b>${inl(h[1])}</b></p>`); else if (line.trim()) out.push(`<p>${inl(line)}</p>`);
    }
    if (list) out.push(`</${list}>`);
    return out.join('');
  }
};
if (typeof module !== 'undefined') module.exports = NX;
