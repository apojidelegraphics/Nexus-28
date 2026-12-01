// 4.5.0 Nexus at Home: the home server. One computer (a Mac or PC running Nexus, or a NAS / any always-on box running
// `node server/index.js`) keeps the household's Nexus data, and every other computer and N28C talks to it over the
// local network. It holds:
//   · chats and Spaces        GET/POST /hs/rest/desktop_chats   (the same shape src/chatsync.js already speaks)
//   · shared local models     GET /v1/models · POST /v1/chat/completions   (Ollama / LM Studio on this box, queued)
//   · backups                 POST/GET/DELETE /hs/backups[/:id] (encrypted on the computer before they're sent)
//   · always-on agents        /hs/agents… · POST /hs/hook/:id?key=…  (own keys or local models only, never Nexus keys)
//   · the family hub          /hs/family… · /family?k=… (a family screen for a spare tablet)
// Pairing: the server shows a 6-digit code (10 minutes); a computer sends it once and gets its own device key (only a
// hash is kept here). Keys can be revoked. Plain HTTP on the local network; nothing listens on the internet unless you
// forward the port yourself (don't).
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');

const PORT = 28280, VERSION = 1;
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const rid = (n = 16) => crypto.randomBytes(n).toString('hex');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ENGINES = { ollama: 'http://127.0.0.1:11434/v1', lmstudio: 'http://127.0.0.1:1234/v1' };
const FAMILY_KINDS = ['lists', 'events', 'chores', 'notes', 'announcements'];

function readJSON(f, d) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } }
function writeJSON(f, v) { fs.mkdirSync(path.dirname(f), { recursive: true }); const t = f + '.tmp' + process.pid; fs.writeFileSync(t, JSON.stringify(v)); fs.renameSync(t, f); }
function dirSize(d) { let n = 0; try { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); n += e.isDirectory() ? dirSize(p) : fs.statSync(p).size; } } catch { /* missing */ } return n; }
function lanAddresses() { const out = []; for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(a.address); return out; }
// next run of a daily HH:MM after `from`
function nextDaily(hhmm, from) { const [h, m] = String(hhmm || '08:00').split(':').map(Number); const d = new Date(from); d.setSeconds(0, 0); d.setHours(h || 0, m || 0); if (d.getTime() <= from) d.setDate(d.getDate() + 1); return d.getTime(); }

class HomeServer {
  constructor({ dir, name = os.hostname(), port = PORT, appVersion = '', log = () => {}, runAgent = null, notify = () => {}, engines = ENGINES, now = () => Date.now(), maxBackup = 512 * 1024 * 1024 } = {}) {
    Object.assign(this, { dir, name: String(name).slice(0, 60), port, appVersion, log, notify, engines, now, maxBackup });
    this.runAgentFn = runAgent;
    this.file = path.join(dir, 'home.json');
    this.db = { id: rid(8), devices: [], members: {}, family: {}, agents: [], agentLog: [], paused: false, screenToken: rid(12), ...readJSON(this.file, {}) };
    for (const k of FAMILY_KINDS) this.db.family[k] = this.db.family[k] || [];
    this.code = null; this.tries = 0; this.started = 0; this.server = null;
    this.queue = { ollama: { busy: 0, waiting: [] }, lmstudio: { busy: 0, waiting: [] } }; this.maxPer = 1;
    this.watchers = new Map(); this.tick = null;
  }
  save() { writeJSON(this.file, this.db); }
  docsFile(col) { return path.join(this.dir, 'docs', col.replace(/[^a-z0-9_]/gi, '') + '.json'); }

  // ---------- life
  start() {
    if (this.server) return Promise.resolve(this.state());
    fs.mkdirSync(path.join(this.dir, 'backups'), { recursive: true });
    this.server = http.createServer((q, s) => this.handle(q, s).catch(e => { this.log('home server: ' + e.message); this.send(s, e.status || 500, { ok: false, error: e.expose ? e.message : 'Something went wrong on the home server.' }); }));
    return new Promise((resolve, reject) => {
      this.server.once('error', e => { this.server = null; reject(e.code === 'EADDRINUSE' ? new Error(`Port ${this.port} is already in use on this computer.`) : e); });
      this.server.listen(this.port, '0.0.0.0', () => { this.port = this.server.address().port; this.started = this.now(); this.schedule(); resolve(this.state()); });
    });
  }
  stop() { clearInterval(this.tick); this.tick = null; for (const w of this.watchers.values()) try { w.close(); } catch { /* gone */ } this.watchers.clear(); const s = this.server; this.server = null; return new Promise(r => s ? s.close(() => r()) : r()); }
  newCode() { this.code = { code: String(crypto.randomInt(0, 1e6)).padStart(6, '0'), until: this.now() + 10 * 60e3 }; this.tries = 0; return this.code; }
  // a device key without pairing (the server computer itself, or a test)
  addDevice({ id, name, platform = '', member = '' } = {}) {
    const token = rid(24); id = String(id || rid(6)).slice(0, 80);
    this.db.devices = this.db.devices.filter(d => d.id !== id);
    this.db.devices.push({ id, name: String(name || id).slice(0, 60), platform: String(platform).slice(0, 20), hash: sha(token), added: this.now(), seen: this.now(), member: String(member).slice(0, 40) });
    this.save(); return token;
  }
  revoke(id) { const n = this.db.devices.length; this.db.devices = this.db.devices.filter(d => d.id !== id); delete this.db.members[id]; this.save(); return this.db.devices.length < n; }
  state() {
    const mem = os.totalmem(), free = os.freemem();
    return { running: !!this.server, id: this.db.id, name: this.name, port: this.port, addresses: lanAddresses(), version: VERSION, appVersion: this.appVersion,
      uptime: this.started ? this.now() - this.started : 0, code: this.code && this.code.until > this.now() ? this.code : null,
      devices: this.db.devices.map(({ hash, ...d }) => ({ ...d, online: this.now() - (d.seen || 0) < 3 * 60e3, member: this.db.members[d.id] || null })),
      storage: { bytes: dirSize(this.dir), backups: dirSize(path.join(this.dir, 'backups')) }, lastBackup: this.lastBackup(),
      models: { queue: Object.fromEntries(Object.entries(this.queue).map(([k, v]) => [k, { busy: v.busy, waiting: v.waiting.length }])), memory: { total: mem, used: mem - free }, load: os.loadavg()[0], cpus: os.cpus().length },
      agents: { count: this.db.agents.length, on: this.db.agents.filter(a => a.on).length, paused: !!this.db.paused }, screen: this.db.screenToken };
  }

  // ---------- http
  send(s, code, body, type = 'application/json') {
    if (s.headersSent) { try { s.end(); } catch { /* closed */ } return; }
    s.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, x-nexus-backup' });
    s.end(type === 'application/json' ? JSON.stringify(body) : body);
  }
  async body(q, limit = 5 * 1024 * 1024) {
    const chunks = []; let n = 0;
    for await (const c of q) { n += c.length; if (n > limit) throw Object.assign(new Error('That is too big for the home server.'), { status: 413, expose: true }); chunks.push(c); }
    const t = Buffer.concat(chunks).toString('utf8'); if (!t) return {};
    try { return JSON.parse(t); } catch { throw Object.assign(new Error('Bad JSON.'), { status: 400, expose: true }); }
  }
  who(q) {
    const t = String(q.headers.authorization || '').replace(/^Bearer\s+/i, '').trim(); if (!t) return null;
    const h = sha(t), d = this.db.devices.find(x => x.hash === h); if (d && this.now() - (d.seen || 0) > 60e3) { d.seen = this.now(); this.save(); }
    return d || null;
  }
  async handle(q, s) {
    const u = new URL(q.url, 'http://x'), p = u.pathname, m = q.method;
    if (m === 'OPTIONS') return this.send(s, 204, '', 'text/plain');
    if (p === '/hs/hello') return this.send(s, 200, { nexusHome: true, version: VERSION, id: this.db.id, name: this.name, appVersion: this.appVersion });
    if (p === '/hs/pair' && m === 'POST') return this.pair(q, s);
    if (p.startsWith('/hs/hook/') && m === 'POST') return this.hook(q, s, decodeURIComponent(p.slice(9)), u.searchParams.get('key'));
    if (p === '/family' || p.startsWith('/family/')) return this.familyScreen(q, s, u);
    const dev = this.who(q); if (!dev) return this.send(s, 401, { ok: false, error: 'This computer isn\'t paired with the home server (or its key was removed).' });
    q.device = dev;
    if (p === '/hs/status') return this.send(s, 200, { ok: true, ...this.state(), you: dev.id });
    if (p === '/hs/rest/desktop_chats') return m === 'POST' ? this.docsPut(q, s, 'chats') : this.docsGet(s, 'chats', u.searchParams);
    if (p === '/v1/models') return this.models(s);
    if (p === '/v1/chat/completions' && m === 'POST') return this.chat(q, s);
    if (p === '/hs/backups' && m === 'POST') return this.backupPut(q, s);
    if (p === '/hs/backups') return this.send(s, 200, { ok: true, backups: this.backups(u.searchParams.get('device') || '') });
    if (p.startsWith('/hs/backups/')) return this.backupOne(q, s, decodeURIComponent(p.slice(12)));
    if (p.startsWith('/hs/agents')) return this.agentsApi(q, s, p.slice(10), m);
    if (p.startsWith('/hs/family') || p === '/hs/member' || p.startsWith('/hs/members/')) return this.familyApi(q, s, p, m);
    return this.send(s, 404, { ok: false, error: 'Not found' });
  }
  async pair(q, s) {
    const b = await this.body(q, 64 * 1024);
    if (!this.code || this.code.until < this.now()) return this.send(s, 403, { ok: false, error: 'There\'s no pairing code right now. Open Home Server on the server and press "Pair a computer".' });
    if (++this.tries > 5) { this.code = null; return this.send(s, 429, { ok: false, error: 'Too many wrong codes. Make a new one on the server.' }); }
    if (String(b.code || '').replace(/\D/g, '') !== this.code.code) return this.send(s, 403, { ok: false, error: 'That code isn\'t right.' });
    const d = b.device || {}; const token = this.addDevice({ id: d.id, name: d.name, platform: d.platform });
    this.code = null; this.log(`home server: paired ${d.name || d.id}`);
    return this.send(s, 200, { ok: true, token, server: { id: this.db.id, name: this.name } });
  }

  // ---------- chats (the desktop_chats shape: id, title, updated_at, deleted, device, data)
  docs(col) { if (!this._docs) this._docs = {}; return this._docs[col] || (this._docs[col] = readJSON(this.docsFile(col), {})); }
  docsGet(s, col, sp) {
    const since = String(sp.get('updated_at') || '').replace(/^gt\./, '') || '1970-01-01T00:00:00Z';
    const limit = clamp(+sp.get('limit') || 200, 1, 1000), offset = Math.max(0, +sp.get('offset') || 0);
    const rows = Object.values(this.docs(col)).filter(r => r.updated_at > since).sort((a, b) => a.updated_at < b.updated_at ? -1 : a.updated_at > b.updated_at ? 1 : 0).slice(offset, offset + limit);
    return this.send(s, 200, rows);
  }
  async docsPut(q, s, col) {
    const rows = await this.body(q, 50 * 1024 * 1024); const d = this.docs(col);
    for (const r of Array.isArray(rows) ? rows : [rows]) {
      if (!r || !r.id) continue; const id = String(r.id).slice(0, 120);
      const cur = d[id]; if (cur && cur.updated_at > r.updated_at) continue;   // the newer copy wins
      d[id] = { id, title: String(r.title || '').slice(0, 200), updated_at: String(r.updated_at || new Date(this.now()).toISOString()), deleted: !!r.deleted, device: String(r.device || q.device.id).slice(0, 80), data: r.deleted ? null : r.data ?? null };
    }
    writeJSON(this.docsFile(col), d);
    return this.send(s, 201, '', 'text/plain');
  }

  // ---------- shared local models (OpenAI-compatible; model ids are "ollama/<name>" or "lmstudio/<name>")
  async models(s) {
    const out = [];
    await Promise.all(Object.entries(this.engines).map(async ([eng, base]) => {
      try { const r = await fetch(base + '/models', { signal: AbortSignal.timeout(2500) }); if (!r.ok) return; const j = await r.json(); for (const m of j.data || []) out.push({ id: `${eng}/${m.id}`, object: 'model', owned_by: eng }); } catch { /* engine off */ }
    }));
    return this.send(s, 200, { object: 'list', data: out });
  }
  async slot(eng) { const qq = this.queue[eng]; if (qq.busy < this.maxPer) { qq.busy++; return; } await new Promise(r => qq.waiting.push(r)); qq.busy++; }
  free(eng) { const qq = this.queue[eng]; qq.busy = Math.max(0, qq.busy - 1); const next = qq.waiting.shift(); if (next) next(); }
  async chat(q, s) {
    const b = await this.body(q, 20 * 1024 * 1024);
    const [eng, ...rest] = String(b.model || '').split('/'); const model = rest.join('/');
    if (!this.engines[eng] || !model) return this.send(s, 400, { error: { message: 'Pick a Home Server model, like ollama/llama3.2.' } });
    await this.slot(eng);
    let done = false; const release = () => { if (!done) { done = true; this.free(eng); } };
    s.on('close', release);
    try {
      const r = await fetch(this.engines[eng] + '/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...b, model }) });
      s.writeHead(r.status, { 'Content-Type': r.headers.get('content-type') || 'application/json', 'Cache-Control': 'no-store' });
      if (r.body) for await (const c of r.body) s.write(c);
      s.end();
    } catch { if (!s.headersSent) this.send(s, 502, { error: { message: `${eng === 'ollama' ? 'Ollama' : 'LM Studio'} isn't running on the home server.` } }); else s.end(); }
    finally { release(); }
  }

  // ---------- backups: the computer encrypts them (the server never sees inside); one folder per device
  backupDir(device) { return path.join(this.dir, 'backups', String(device).replace(/[^a-z0-9_.#-]/gi, '_').slice(0, 80)); }
  backups(device = '') {
    const root = path.join(this.dir, 'backups'), out = [];
    let devs = []; try { devs = fs.readdirSync(root); } catch { /* none */ }
    for (const d of devs) { if (device && d !== this.backupDir(device).split(path.sep).pop()) continue; let files = []; try { files = fs.readdirSync(path.join(root, d)).filter(f => f.endsWith('.nxb')); } catch { continue; }
      for (const f of files) { const meta = readJSON(path.join(root, d, f.replace(/\.nxb$/, '.json')), {}); out.push({ id: `${d}/${f.replace(/\.nxb$/, '')}`, device: d, at: meta.at || 0, bytes: fs.statSync(path.join(root, d, f)).size, name: meta.name || d, chats: meta.chats || 0 }); } }
    return out.sort((a, b) => b.at - a.at);
  }
  lastBackup() { return this.backups()[0]?.at || 0; }
  async backupPut(q, s) {
    let meta = {}; try { meta = JSON.parse(Buffer.from(String(q.headers['x-nexus-backup'] || ''), 'base64').toString('utf8')); } catch { /* none */ }
    const dir = this.backupDir(q.device.id); fs.mkdirSync(dir, { recursive: true });
    const at = this.now(), file = path.join(dir, `${at}.nxb`), tmp = file + '.part';
    const w = fs.createWriteStream(tmp); let n = 0;
    try { for await (const c of q) { n += c.length; if (n > this.maxBackup) throw Object.assign(new Error('That backup is too big.'), { status: 413, expose: true }); if (!w.write(c)) await new Promise(r => w.once('drain', r)); } await new Promise(r => w.end(r)); }
    catch (e) { w.destroy(); try { fs.unlinkSync(tmp); } catch { /* gone */ } throw e; }
    fs.renameSync(tmp, file);
    writeJSON(file.replace(/\.nxb$/, '.json'), { at, name: q.device.name, chats: +meta.chats || 0, encrypted: !!meta.encrypted });
    const keep = clamp(+meta.keep || 10, 1, 100), mine = fs.readdirSync(dir).filter(f => f.endsWith('.nxb')).sort();
    for (const f of mine.slice(0, Math.max(0, mine.length - keep))) for (const x of [f, f.replace(/\.nxb$/, '.json')]) try { fs.unlinkSync(path.join(dir, x)); } catch { /* gone */ }
    return this.send(s, 200, { ok: true, id: `${path.basename(dir)}/${at}`, bytes: n });
  }
  backupOne(q, s, id) {
    const [d, at] = id.split('/'); if (!/^[\w.#-]+$/.test(d || '') || !/^\d+$/.test(at || '')) return this.send(s, 400, { ok: false, error: 'Bad backup id.' });
    const f = path.join(this.dir, 'backups', d, at + '.nxb'); if (!fs.existsSync(f)) return this.send(s, 404, { ok: false, error: 'That backup is gone.' });
    if (q.method === 'DELETE') { for (const x of [f, f.replace(/\.nxb$/, '.json')]) try { fs.unlinkSync(x); } catch { /* gone */ } return this.send(s, 200, { ok: true }); }
    s.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': fs.statSync(f).size }); fs.createReadStream(f).pipe(s);
  }

  // ---------- always-on agents
  //   { id, name, prompt, on, trigger: { type: 'every'|'daily'|'folder'|'webhook', minutes, time, folder }, model: { provider, model }, notify, key, next, last }
  cleanAgent(a = {}, old = {}) {
    const t = a.trigger || old.trigger || {}, type = ['every', 'daily', 'folder', 'webhook'].includes(t.type) ? t.type : 'daily';
    return { id: old.id || String(a.id || 'ag' + rid(4)).slice(0, 40), name: String(a.name ?? old.name ?? 'Always-on agent').slice(0, 60), prompt: String(a.prompt ?? old.prompt ?? '').slice(0, 4000),
      on: a.on === undefined ? old.on !== false : !!a.on, notify: a.notify === undefined ? old.notify !== false : !!a.notify,
      trigger: { type, minutes: clamp(+t.minutes || 60, 5, 1440), time: /^\d\d:\d\d$/.test(t.time || '') ? t.time : '08:00', folder: String(t.folder || '').slice(0, 400) },
      model: { provider: String(a.model?.provider ?? old.model?.provider ?? 'home').slice(0, 30), model: String(a.model?.model ?? old.model?.model ?? '').slice(0, 120) },
      key: old.key || rid(12), next: 0, last: old.last || null, owner: old.owner || a.owner || '' };
  }
  plan(a) { a.next = !a.on ? 0 : a.trigger.type === 'every' ? this.now() + a.trigger.minutes * 60e3 : a.trigger.type === 'daily' ? nextDaily(a.trigger.time, this.now()) : 0; return a; }
  schedule() {
    clearInterval(this.tick);
    for (const a of this.db.agents) if (!a.next && a.on) this.plan(a);
    this.tick = setInterval(() => { if (this.db.paused) return; for (const a of this.db.agents) if (a.on && a.next && a.next <= this.now()) { this.plan(a); this.runAgent(a, '', 'schedule'); } }, 15e3); this.tick.unref?.();
    // folders: a change starts the agent (once a minute at most), with the changed file names
    for (const [id, w] of this.watchers) if (!this.db.agents.some(a => a.id === id && a.on && a.trigger.type === 'folder')) { try { w.close(); } catch { /* gone */ } this.watchers.delete(id); }
    for (const a of this.db.agents) if (a.on && a.trigger.type === 'folder' && a.trigger.folder && !this.watchers.has(a.id)) {
      try { let names = new Set(), t = null; const w = fs.watch(a.trigger.folder, (_e, f) => { if (f) names.add(String(f)); clearTimeout(t); t = setTimeout(() => { const list = [...names].slice(0, 30); names = new Set(); if (!this.db.paused) this.runAgent(a, `Files that changed in ${a.trigger.folder}: ${list.join(', ')}`, 'folder'); }, 60e3); }); this.watchers.set(a.id, w); }
      catch (e) { this.log(`home server: can't watch ${a.trigger.folder}: ${e.message}`); }
    }
  }
  async runAgent(a, input = '', why = 'manual') {
    const entry = { id: rid(5), agent: a.id, name: a.name, at: this.now(), why, ok: false, text: '' };
    try {
      if (!this.runAgentFn) throw new Error('This home server has no agent runner.');
      const text = await this.runAgentFn(a, input);
      Object.assign(entry, { ok: true, text: String(text || '').slice(0, 8000) });
    } catch (e) { entry.text = String(e.message || e).slice(0, 400); }
    a.last = { at: entry.at, ok: entry.ok };
    this.db.agentLog.push(entry); this.db.agentLog = this.db.agentLog.slice(-200); this.save();
    if (a.notify || !entry.ok) try { this.notify(entry); } catch { /* fine */ }
    return entry;
  }
  async agentsApi(q, s, rest, m) {
    if (rest === '' && m === 'GET') return this.send(s, 200, { ok: true, paused: !!this.db.paused, agents: this.db.agents.map(({ key, ...a }) => ({ ...a, hook: `/hs/hook/${a.id}?key=${key}` })) });
    if (rest === '' && m === 'POST') { const b = await this.body(q); const old = this.db.agents.find(a => a.id === b.id) || {}; const a = this.plan(this.cleanAgent({ ...b, owner: q.device.id }, old));
      if (!a.prompt) return this.send(s, 400, { ok: false, error: 'Tell the agent what to do.' });
      if (/^(nexus|plan|free)$/i.test(a.model.provider)) return this.send(s, 400, { ok: false, error: 'Always-on agents use your own keys or local models, never the Nexus keys.' });
      this.db.agents = [...this.db.agents.filter(x => x.id !== a.id), a].slice(-30); this.save(); this.schedule(); return this.send(s, 200, { ok: true, agent: a }); }
    if (rest === '/log') return this.send(s, 200, { ok: true, log: this.db.agentLog.slice(-60).reverse() });
    if (rest === '/pause' && m === 'POST') { const b = await this.body(q); this.db.paused = !!b.paused; this.save(); return this.send(s, 200, { ok: true, paused: this.db.paused }); }
    const [, id, act] = rest.split('/'); const a = this.db.agents.find(x => x.id === id); if (!a) return this.send(s, 404, { ok: false, error: 'No such agent.' });
    if (m === 'DELETE') { this.db.agents = this.db.agents.filter(x => x !== a); this.save(); this.schedule(); return this.send(s, 200, { ok: true }); }
    if (act === 'run' && m === 'POST') { const b = await this.body(q); return this.send(s, 200, { ok: true, entry: await this.runAgent(a, String(b.input || '').slice(0, 4000), 'manual') }); }
    return this.send(s, 404, { ok: false, error: 'Not found' });
  }
  async hook(q, s, id, key) {
    const a = this.db.agents.find(x => x.id === id && x.trigger.type === 'webhook');
    if (!a || !key || key !== a.key) return this.send(s, 403, { ok: false, error: 'Wrong hook.' });
    if (!a.on || this.db.paused) return this.send(s, 409, { ok: false, error: 'That agent is paused.' });
    let input = ''; try { const b = await this.body(q, 256 * 1024); input = typeof b === 'string' ? b : JSON.stringify(b).slice(0, 4000); } catch { /* empty */ }
    const e = await this.runAgent(a, input, 'webhook'); return this.send(s, 200, { ok: e.ok, text: e.text });
  }

  // ---------- family hub. A device's member profile: { name, role: parent|kid, agents: [], minutes, content: standard|kids }
  isParent(d) { const prof = this.db.members[d.id]; return !Object.keys(this.db.members).some(k => this.db.members[k]?.role === 'parent') || prof?.role === 'parent'; }
  cleanItem(kind, it = {}, old = {}) {
    const base = { id: old.id || String(it.id || 'f' + rid(4)).slice(0, 30), at: old.at || this.now(), by: old.by || it.by || '', text: String(it.text ?? old.text ?? '').slice(0, 500) };
    if (kind === 'lists') return { ...base, list: String(it.list ?? old.list ?? 'Groceries').slice(0, 40), done: !!(it.done ?? old.done) };
    if (kind === 'events') return { ...base, when: String(it.when ?? old.when ?? '').slice(0, 40), who: String(it.who ?? old.who ?? '').slice(0, 60) };
    if (kind === 'chores') return { ...base, who: String(it.who ?? old.who ?? '').slice(0, 40), points: clamp(+(it.points ?? old.points) || 1, 0, 100), done: !!(it.done ?? old.done), every: ['once', 'daily', 'weekly'].includes(it.every ?? old.every) ? (it.every ?? old.every) : 'once' };
    if (kind === 'announcements') return { ...base, until: +(it.until ?? old.until) || this.now() + 7 * 86400e3 };
    return base;
  }
  familyOp(kind, op, item = {}, by = '') {
    if (!FAMILY_KINDS.includes(kind)) throw Object.assign(new Error('Unknown family list.'), { status: 400, expose: true });
    const list = this.db.family[kind], i = list.findIndex(x => x.id === item.id);
    if (op === 'remove') { if (i >= 0) list.splice(i, 1); }
    else if (i >= 0) list[i] = this.cleanItem(kind, item, list[i]);
    else { if (!String(item.text || '').trim()) throw Object.assign(new Error('Write something first.'), { status: 400, expose: true }); list.push(this.cleanItem(kind, { ...item, by })); if (list.length > 300) list.shift(); }
    this.save(); return this.familyData();
  }
  familyData() { const f = this.db.family; return { ...f, announcements: f.announcements.filter(a => !a.until || a.until > this.now()), members: this.db.devices.map(d => ({ id: d.id, device: d.name, ...(this.db.members[d.id] || { name: d.name, role: 'parent' }) })) }; }
  async familyApi(q, s, p, m) {
    if (p === '/hs/member') return this.send(s, 200, { ok: true, member: this.db.members[q.device.id] || null });
    if (p === '/hs/family' && m === 'GET') return this.send(s, 200, { ok: true, family: this.familyData(), parent: this.isParent(q.device) });
    if (p === '/hs/family' && m === 'POST') { const b = await this.body(q); const who = this.db.members[q.device.id]?.name || q.device.name; return this.send(s, 200, { ok: true, family: this.familyOp(String(b.kind), String(b.op || 'add'), b.item || {}, who) }); }
    if (p.startsWith('/hs/members/') && m === 'POST') {
      if (!this.isParent(q.device)) return this.send(s, 403, { ok: false, error: 'Only a parent can change family members.' });
      const id = decodeURIComponent(p.slice(12)), b = await this.body(q); if (!this.db.devices.some(d => d.id === id)) return this.send(s, 404, { ok: false, error: 'No such device.' });
      this.db.members[id] = { name: String(b.name || '').slice(0, 40) || 'Family member', role: b.role === 'kid' ? 'kid' : 'parent', agents: Array.isArray(b.agents) ? b.agents.map(String).slice(0, 30) : [], minutes: clamp(+b.minutes || 0, 0, 1440), content: b.content === 'kids' ? 'kids' : 'standard' };
      this.save(); return this.send(s, 200, { ok: true, member: this.db.members[id] });
    }
    return this.send(s, 404, { ok: false, error: 'Not found' });
  }
  // the family screen: a page for a spare tablet (its link has its own key; it can tick chores and list items)
  async familyScreen(q, s, u) {
    if (u.searchParams.get('k') !== this.db.screenToken) return this.send(s, 403, 'This family screen link is out of date. Get a new one from Home Server on the server.', 'text/plain; charset=utf-8');
    if (u.pathname === '/family/data') return this.send(s, 200, { ok: true, name: this.name, family: this.familyData() });
    if (u.pathname === '/family/tick' && q.method === 'POST') { const b = await this.body(q, 16 * 1024); const kind = b.kind === 'lists' ? 'lists' : 'chores'; const it = this.db.family[kind].find(x => x.id === b.id); if (it) this.familyOp(kind, 'update', { id: it.id, done: !it.done }); return this.send(s, 200, { ok: true }); }
    return this.send(s, 200, FAMILY_PAGE, 'text/html; charset=utf-8');
  }
  rotateScreen() { this.db.screenToken = rid(12); this.save(); return this.db.screenToken; }
}

const FAMILY_PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Family · Nexus</title>
<style>:root{--a:#3dffa0;--bg:#04100b;--p:#0b1f17;--t:#dcffee;--m:#6fa88e}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--t);font:16px -apple-system,system-ui,sans-serif;padding:20px}
h1{font:700 22px ui-monospace,Menlo,monospace;letter-spacing:.12em;margin:0 0 4px}.sub{color:var(--m);margin-bottom:18px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px}
.c{background:var(--p);border:1px solid rgba(61,255,160,.2);border-radius:16px;padding:14px}.c h2{font:700 12px ui-monospace,Menlo,monospace;letter-spacing:.18em;color:var(--m);margin:0 0 10px}
.i{display:flex;gap:10px;align-items:center;padding:8px 0;border-top:1px solid rgba(61,255,160,.08)}.i:first-of-type{border-top:0}.i button{width:26px;height:26px;border-radius:8px;border:1.5px solid var(--a);background:none;color:var(--bg);flex:none}
.i.done button{background:var(--a)}.i.done span{text-decoration:line-through;opacity:.5}.i small{color:var(--m);margin-left:auto}.ann{border-color:var(--a)}.e{color:var(--m)}</style></head>
<body><h1>FAMILY</h1><div class="sub" id="sub"></div><div class="grid" id="g"></div>
<script>const k=new URLSearchParams(location.search).get('k');const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function load(){const r=await fetch('/family/data?k='+encodeURIComponent(k));const j=await r.json();const f=j.family;document.getElementById('sub').textContent=j.name+' · '+new Date().toLocaleString([], {weekday:'long',hour:'numeric',minute:'2-digit'});
const lists={};for(const x of f.lists)(lists[x.list]=lists[x.list]||[]).push(x);
const card=(t,b,c='')=>'<div class="c '+c+'"><h2>'+esc(t)+'</h2>'+(b||'<div class="e">Nothing yet</div>')+'</div>';
const tick=(kind,x,extra='')=>'<div class="i '+(x.done?'done':'')+'"><button data-k="'+kind+'" data-id="'+esc(x.id)+'" aria-label="Done"></button><span>'+esc(x.text)+'</span>'+(extra?'<small>'+esc(extra)+'</small>':'')+'</div>';
document.getElementById('g').innerHTML=(f.announcements.length?card('ANNOUNCEMENTS',f.announcements.map(a=>'<div class="i"><span>'+esc(a.text)+'</span><small>'+esc(a.by)+'</small></div>').join(''),'ann'):'')
+card('TODAY & SOON',f.events.slice(-12).map(e=>'<div class="i"><span>'+esc(e.text)+'</span><small>'+esc(e.when)+(e.who?' · '+esc(e.who):'')+'</small></div>').join(''))
+card('CHORES',f.chores.map(c=>tick('chores',c,(c.who||'anyone')+' · '+c.points+' pt')).join(''))
+(Object.keys(lists).length?Object.entries(lists).map(([n,l])=>card(n.toUpperCase(),l.map(x=>tick('lists',x)).join(''))).join(''):card('LISTS',''))
+card('NOTES',f.notes.slice(-8).map(n=>'<div class="i"><span>'+esc(n.text)+'</span><small>'+esc(n.by)+'</small></div>').join(''));}
document.addEventListener('click',async e=>{const b=e.target.closest('button[data-id]');if(!b)return;await fetch('/family/tick?k='+encodeURIComponent(k),{method:'POST',body:JSON.stringify({kind:b.dataset.k,id:b.dataset.id})});load();});
load();setInterval(load,30000);</script></body></html>`;

module.exports = { HomeServer, PORT, ENGINES, FAMILY_KINDS, nextDaily, lanAddresses, sha };
