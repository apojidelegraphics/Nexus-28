// 4.8.5 Safari bridge: the Nexus '28 for Safari extension asks Nexus in the background and shows the answer in its
// popup (or on the page), instead of opening the Nexus app with a nexus28:// link.
//   • Listens on 127.0.0.1 only (nothing on your network can reach it).
//   • Only browser extensions can call it (Origin safari-web-extension:// or chrome-extension://); web pages can't.
//   • The extension pairs once: Nexus asks you "Allow Nexus '28 for Safari?" and hands it a token. Settings → Connectors
//     → Safari shows it and can forget it.
//   deps: { ask({ action, page, ask, space }) → { ok, text, error, agent, convId }, save({ page, space }) → { ok, space },
//           approvePair(name) → Promise<bool>, tokens: { list(), add(hash), has(hash), clear() }, version, port }
'use strict';
const http = require('http');
const crypto = require('crypto');

const PORT = 47131;   // next to N28C's direct port (47130)
const EXT_ORIGIN = /^(safari-web-extension|chrome-extension|moz-extension):\/\/[a-z0-9-]+$/i;
const hash = t => crypto.createHash('sha256').update(String(t)).digest('hex');

class Bridge {
  constructor(o) { Object.assign(this, { port: PORT, version: '' }, o); this.server = null; this.state = { listening: false, error: '', handled: 0, lastAt: 0 }; this.pairing = false; }
  start() {
    if (this.server) return Promise.resolve(true);
    return new Promise(ok => {
      const s = http.createServer((q, r) => this.handle(q, r).catch(e => this.send(r, 500, { ok: false, error: e.message })));
      s.on('error', e => { this.state = { ...this.state, listening: false, error: e.code === 'EADDRINUSE' ? `Port ${this.port} is busy` : e.message }; ok(false); });
      s.listen(this.port, '127.0.0.1', () => { this.server = s; this.state = { ...this.state, listening: true, error: '' }; ok(true); });
    });
  }
  stop() { return new Promise(r => this.server ? this.server.close(() => { this.server = null; this.state = { ...this.state, listening: false }; r(); }) : r()); }
  send(res, code, obj, origin) {
    if (res.headersSent) return;
    const h = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    if (origin) Object.assign(h, { 'Access-Control-Allow-Origin': origin, Vary: 'Origin', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' });
    res.writeHead(code, h); res.end(JSON.stringify(obj));
  }
  body(req) {
    return new Promise((ok, bad) => { let n = 0; const c = []; req.on('data', d => { n += d.length; if (n > 2 * 1024 * 1024) { bad(Object.assign(new Error('too_big'), { code: 413 })); req.destroy(); } else c.push(d); });
      req.on('end', () => { try { ok(c.length ? JSON.parse(Buffer.concat(c)) : {}); } catch { bad(Object.assign(new Error('bad_json'), { code: 400 })); } }); });
  }
  authed(req) { const t = String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''); return t.length >= 32 && this.tokens.has(hash(t)); }
  async handle(req, res) {
    const origin = String(req.headers.origin || '');
    // web pages (http/https origins) and anything without an extension origin are turned away
    if (!EXT_ORIGIN.test(origin)) return this.send(res, 403, { ok: false, error: 'extensions_only' });
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': origin, Vary: 'Origin', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Max-Age': '600' }); return res.end(); }
    const p = new URL(req.url, 'http://x').pathname;
    try {
      if (req.method === 'GET' && p === '/safari/ping') return this.send(res, 200, { ok: true, app: 'nexus-28', version: this.version, paired: this.authed(req) }, origin);
      if (req.method !== 'POST') return this.send(res, 404, { ok: false, error: 'not_found' }, origin);
      const b = await this.body(req);
      if (p === '/safari/pair') {
        if (this.pairing) return this.send(res, 429, { ok: false, error: 'Nexus is already asking. Check the Nexus window.' }, origin);
        this.pairing = true;
        try {
          const yes = await this.approvePair(String(b.name || "Nexus '28 for Safari").slice(0, 60));
          if (!yes) return this.send(res, 403, { ok: false, error: 'Not allowed in Nexus.' }, origin);
          const token = crypto.randomBytes(32).toString('hex'); this.tokens.add(hash(token));
          return this.send(res, 200, { ok: true, token }, origin);
        } finally { this.pairing = false; }
      }
      if (!this.authed(req)) return this.send(res, 401, { ok: false, error: 'pair' }, origin);
      const page = { title: String(b.page?.title || '').slice(0, 300), url: String(b.page?.url || '').slice(0, 2000), text: String(b.page?.text || '').slice(0, 30000), selection: String(b.page?.selection || '').slice(0, 10000) };
      if (p === '/safari/ask') {
        const action = ['ask', 'summarize', 'selection', 'explain'].includes(b.action) ? b.action : 'ask';
        let r; try { r = await this.ask({ action, page, ask: String(b.ask || '').slice(0, 4000) }); } catch (e) { r = { ok: false, error: e.message }; }
        this.state = { ...this.state, handled: this.state.handled + 1, lastAt: Date.now() };
        return this.send(res, 200, { ok: !!r.ok, text: r.text || '', error: r.error || '', agent: r.agent || '', convId: r.convId || '' }, origin);
      }
      if (p === '/safari/save') { const r = await this.save({ page, space: String(b.space || '').slice(0, 40) }); return this.send(res, 200, r, origin); }
      if (p === '/safari/open') { const r = await this.open?.({ convId: String(b.convId || '') }); return this.send(res, 200, r || { ok: true }, origin); }
      return this.send(res, 404, { ok: false, error: 'not_found' }, origin);
    } catch (e) { return this.send(res, e.code || 500, { ok: false, error: e.message }, origin); }
  }
}

// What the agent is asked for each popup button
function prompt(action, page, ask = '') {
  const src = `${page.title}\n${page.url}`;
  if (action === 'summarize') return `Summarize this page in a few bullets, then one line on why it matters.\n\n${src}\n\n${page.text}`;
  if (action === 'selection' || action === 'explain') return `Explain this simply${ask ? ` (${ask})` : ''}:\n\n${page.selection}\n\n(From ${src})`;
  return `${ask || 'Help me with this page.'}\n\n${src}\n\n${page.selection ? 'What I selected:\n' + page.selection + '\n\n' : ''}${page.text}`;
}

module.exports = { Bridge, PORT, EXT_ORIGIN, hash, prompt };
