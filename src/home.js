// 4.5.0 Nexus at Home, put together for the app: this computer can BE the home server, or USE one (or neither), sync
// chats with it and/or with your own Supabase project, back itself up, follow the family hub's parent controls, and
// talk to Home Assistant. main.js makes one with createHome({...}) and registers its IPC with home.ipc(ipcMain).
//   settings.home = { role: off|server|client, port, address, serverName, serverId, sync, backup: { auto, hours, keep, folder, last }, sb: { url, on } }
//   keys (the Keychain / Windows' encrypted storage): home (this device's key), secret:homebackup, secret:homesb, secret:ha
'use strict';
const path = require('path'), fs = require('fs'), os = require('os');
const { HomeServer, PORT } = require('./homeserver');
const { HomeClient, discover, normAddr, collect, pack, unpack } = require('./homeclient');
const { HomeSupabase, newKey } = require('./homesupabase');
const { SmartHome } = require('./smarthome');
const { createChatSync } = require('./chatsync');

function createHome({ store, convos, providers, notify = () => {}, log = () => {}, appVersion = '', device = () => ({ id: os.hostname(), name: os.hostname() }), onConvos = () => {}, onChange = () => {}, personas = () => [] } = {}) {
  let server = null, client = null, homeSync = null, sbSync = null, backupT = null, member = null, memberAt = 0;
  const cfg = () => ({ role: 'off', port: PORT, sync: true, backup: { auto: false, hours: 24, keep: 10, folder: '' }, sb: { url: '', on: false }, ...(store.getSettings().home || {}) });
  const set = patch => { store.setSettings({ home: { ...cfg(), ...patch } }); };
  const secret = n => store.getKey('secret:' + n) || '';
  const setSecret = (n, v) => store.setKey('secret:' + n, v || '');

  // ---------- the agent runner for always-on agents on this computer (own keys or local models only)
  async function runAgent(a, input) {
    const prov = a.model?.provider || 'home';
    if (/^(nexus|plan|free)$/i.test(prov)) throw new Error('Always-on agents never use the Nexus keys.');
    const s = store.getSettings();
    let provider = prov, model = a.model?.model || '', baseUrl = s.baseUrls?.[prov], key = store.getKey(prov);
    if (prov === 'home') { provider = 'home'; baseUrl = `http://127.0.0.1:${server?.port || PORT}/v1`; key = selfToken(); if (!model) model = 'ollama/llama3.2'; }
    if (providers.PROVIDERS[provider]?.needsKey && !key) throw new Error(`Add your own ${providers.PROVIDERS[provider].label} key first (Settings → Models & keys).`);
    const when = new Date().toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    const r = await providers.chat({ provider, model, baseUrl, key, system: `You are "${a.name}", an always-on Nexus '28 agent running on the user's home server. It is ${when}. Do the job below and answer with the result only: short, clear, useful. You can't take actions; you write.`, messages: [{ role: 'user', content: a.prompt + (input ? `\n\n${input}` : '') }], tools: [] });
    return r.text;
  }
  function selfToken() {
    let t = secret('homeself'); const d = device();
    if (!t || !server?.db.devices.some(x => x.id === d.id)) { t = server.addDevice({ id: d.id, name: d.name + ' (server)', platform: process.platform }); setSecret('homeself', t); }
    return t;
  }

  // ---------- roles
  async function startServer() {
    if (server?.server) return server.state();
    server = server || new HomeServer({ dir: path.join(store.dir(), 'homeserver'), name: cfg().serverName || os.hostname().replace(/\.local$/, ''), port: cfg().port || PORT, appVersion, log, runAgent,
      notify: e => notify(e.ok ? `${e.name} (always-on)` : `${e.name} couldn't finish`, String(e.text).slice(0, 180)) });
    await server.start();
    // this computer uses its own server too
    const tok = selfToken(); connect(`127.0.0.1:${server.port}`, tok, { name: server.name, id: server.db.id });
    return server.state();
  }
  function connect(address, token, srv = {}) {
    client = new HomeClient({ address, token, log });
    store.setKey('home', token);
    const s = store.getSettings();
    store.setSettings({ baseUrls: { ...(s.baseUrls || {}), home: `http://${client.address}/v1` } });
    set({ address: client.address, serverName: srv.name || cfg().serverName || '', serverId: srv.id || cfg().serverId || '' });
    startSync();
  }
  function startSync() {
    homeSync?.stop(); homeSync = null;
    if (!client || cfg().sync === false) return;
    const d = device();
    homeSync = createChatSync({ cloud: client.cloud(), convos, device: d.id, log,
      getSettings: () => ({ chatSync: { ...(store.getSettings().homeSync || {}), enabled: cfg().sync !== false } }),
      setSettings: p => store.setSettings({ homeSync: p.chatSync }), onChanged: onConvos });
    homeSync.start();
  }
  async function setRole(role) {
    role = ['off', 'server', 'client'].includes(role) ? role : 'off';
    if (role !== 'server' && server) { await server.stop(); server = null; }
    if (role === 'off') { homeSync?.stop(); homeSync = null; client = null; }
    set({ role });
    if (role === 'server') await startServer();
    onChange(); return state();
  }
  async function boot() {
    const c = cfg();
    try {
      if (c.role === 'server') await startServer();
      else if (c.role === 'client' && c.address && store.getKey('home')) connect(c.address, store.getKey('home'), { name: c.serverName, id: c.serverId });
    } catch (e) { log('home: ' + e.message); }
    try { startSb(); } catch (e) { log('home supabase: ' + e.message); }
    scheduleBackups();
  }

  // ---------- Home Supabase
  const sb = () => new HomeSupabase({ url: cfg().sb.url, anon: secret('homesbanon'), secret: secret('homesb') });
  function startSb() {
    sbSync?.stop(); sbSync = null;
    if (!cfg().sb.on || !secret('homesb')) return;
    const h = sb(), d = device();
    sbSync = createChatSync({ cloud: h.cloud(), convos, device: d.id, log,
      getSettings: () => ({ chatSync: { ...(store.getSettings().homeSbSync || {}), enabled: !!cfg().sb.on } }),
      setSettings: p => store.setSettings({ homeSbSync: p.chatSync }), onChanged: onConvos });
    sbSync.start();
  }

  // ---------- backups (encrypted here with your backup password; to the home server and/or a folder like Dropbox)
  function makeBackup() {
    const files = collect(store.dir()), pw = secret('homebackup');
    const chats = (() => { try { return convos.load().list.filter(c => !c.incognito).length; } catch { return 0; } })();
    return { buf: pack(files, pw), chats, encrypted: !!pw, files: Object.keys(files).length };
  }
  async function backupNow() {
    const b = cfg().backup, out = { ok: true, to: [] };
    const { buf, chats, encrypted, files } = makeBackup();
    if (client) {
      const meta = Buffer.from(JSON.stringify({ chats, encrypted, keep: b.keep || 10 })).toString('base64');
      await client.req('POST', '/hs/backups', buf, { headers: { 'x-nexus-backup': meta, 'Content-Type': 'application/octet-stream' }, timeout: 300000 }); out.to.push('home server');
    }
    if (b.folder) {
      const dir = path.join(b.folder, 'Nexus Backups', device().name.replace(/[^\w .-]/g, '_')); fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, `nexus-${new Date().toISOString().replace(/[:.]/g, '-')}.nxb`), buf);
      const mine = fs.readdirSync(dir).filter(f => f.endsWith('.nxb')).sort(); for (const f of mine.slice(0, Math.max(0, mine.length - (b.keep || 10)))) try { fs.unlinkSync(path.join(dir, f)); } catch { /* gone */ }
      out.to.push(b.folder);
    }
    if (!out.to.length) throw new Error('Pick where backups go: pair with a home server, or choose a folder (Dropbox, iCloud Drive, Google Drive…).');
    set({ backup: { ...b, last: Date.now() } });
    return { ...out, bytes: buf.length, chats, encrypted, files };
  }
  function scheduleBackups() {
    clearInterval(backupT);
    backupT = setInterval(() => { const b = cfg().backup; if (b.auto && Date.now() - (b.last || 0) > (b.hours || 24) * 3600e3) backupNow().catch(e => log('home backup: ' + e.message)); }, 10 * 60e3); backupT.unref?.();
  }
  async function readBackup(id, password) {
    const buf = /^[\w.#-]+\/\d+$/.test(id) ? await client.req('GET', '/hs/backups/' + encodeURIComponent(id).replace('%2F', '/'), undefined, { raw: true, timeout: 300000 }) : fs.readFileSync(id);
    return unpack(buf, password || secret('homebackup'));
  }
  // restore one chat (merged in), or everything (written back, then Nexus restarts)
  async function restore({ id, password = '', chat = '', all = false } = {}) {
    const b = await readBackup(id, password), files = b.files || {};
    const convFile = Object.keys(files).find(f => /(^|\/)conversations\.json$/.test(f));
    if (chat) {
      if (!convFile) throw new Error('That backup has no chats in it.');
      const data = JSON.parse(Buffer.from(files[convFile], 'base64').toString('utf8')), c = (data.list || []).find(x => x.id === chat);
      if (!c) throw new Error('That chat isn\'t in this backup.');
      const d = convos.load(); d.list = d.list.filter(x => x.id !== c.id); d.list.push({ ...c, updated: Date.now() }); convos.save(); onConvos();
      return { ok: true, restored: c.title || 'Chat' };
    }
    if (all) {
      const root = store.dir();
      for (const [rel, b64] of Object.entries(files)) { const p = path.join(root, rel); if (!p.startsWith(root + path.sep)) continue; fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.from(b64, 'base64')); }
      return { ok: true, files: Object.keys(files).length, restart: true };
    }
    // just list what's in it
    const list = convFile ? (JSON.parse(Buffer.from(files[convFile], 'base64').toString('utf8')).list || []).map(c => ({ id: c.id, title: c.title || 'Chat', updated: c.updated || 0 })).sort((a, b) => b.updated - a.updated).slice(0, 300) : [];
    return { ok: true, at: b.at, files: Object.keys(files).length, chats: list };
  }

  // ---------- family hub: this computer's member profile (parent controls)
  async function myMember(force = false) {
    if (!client) return null;
    if (!force && Date.now() - memberAt < 5 * 60e3) return member;
    try { member = (await client.req('GET', '/hs/member', undefined, { timeout: 4000 })).member || null; memberAt = Date.now(); } catch { /* keep the last one */ }
    return member;
  }
  // checked before every chat: which agents a kid can use, a daily time limit, and kid-safe answers
  async function guard(personaId) {
    const m = await myMember(); if (!m || m.role !== 'kid') return { ok: true };
    if (m.agents?.length && !m.agents.includes(personaId)) return { ok: false, error: `A parent turned this agent off for ${m.name}. Pick another agent.` };
    if (m.minutes) {
      const day = new Date().toDateString(), u = store.getSettings().homeUsage || {};
      const mins = u.day === day ? (u.mins || []) : [], now = Math.floor(Date.now() / 60e3);
      if (!mins.includes(now) && mins.length >= m.minutes) return { ok: false, error: `That's ${m.minutes} minutes of Nexus for today. A parent can change this on the home server.` };
      if (!mins.includes(now)) store.setSettings({ homeUsage: { day, mins: [...mins, now].slice(-1440) } });
    }
    return { ok: true, kids: m.content === 'kids' };
  }
  const KIDS_NOTE = '\n\n[FAMILY] You are talking with a child. Keep everything age-appropriate and kind, avoid mature topics, and suggest asking a parent for anything unsafe.';

  // ---------- model fallback: the home server is off → this computer's own Ollama / LM Studio
  async function modelRoute(route) {
    if (route.provider !== 'home' || !client) return route;
    if (await client.alive()) return { ...route, key: store.getKey('home'), baseUrl: `http://${client.address}/v1` };
    const [eng, ...rest] = String(route.model || '').split('/'); if (!['ollama', 'lmstudio'].includes(eng)) return route;
    return { provider: eng, model: rest.join('/'), key: '', baseUrl: store.getSettings().baseUrls?.[eng], fellBack: true };
  }

  // ---------- smart home
  const smart = () => { const s = store.getSettings().smartHome || {}; return s.connected && secret('ha') ? new SmartHome({ url: s.url, token: secret('ha') }) : null; };

  function state() {
    const c = cfg();
    return { role: c.role, port: c.port, sync: c.sync !== false, address: c.address || '', serverName: c.serverName || '', server: server ? server.state() : null,
      client: client ? { address: client.address, ok: client.ok } : null, syncState: homeSync?.state() || null,
      backup: { ...c.backup, password: !!secret('homebackup') }, sb: { url: c.sb.url || '', on: !!c.sb.on, anon: !!secret('homesbanon'), key: !!secret('homesb'), sync: sbSync?.state() || null },
      smart: { ...(store.getSettings().smartHome || {}), token: !!secret('ha') }, member };
  }

  function ipc(ipcMain) {
    const h = (ch, fn) => ipcMain.handle('home:' + ch, async (_e, a) => { try { return await fn(a || {}); } catch (e) { return { ok: false, error: String(e.message || e).slice(0, 300) }; } });
    h('state', () => state());
    h('role', a => setRole(a.role));
    h('discover', async () => ({ ok: true, servers: await discover({ port: cfg().port || PORT }) }));
    h('pair', async a => { const c = new HomeClient({ log }); const d = device(); const r = await c.pair(a.address, a.code, { id: d.id, name: d.name, platform: process.platform }); set({ role: 'client' }); connect(c.address, r.token, r.server); onChange(); return { ok: true, server: r.server }; });
    h('leave', async () => { store.setKey('home', ''); set({ role: 'off', address: '', serverName: '', serverId: '' }); homeSync?.stop(); homeSync = null; client = null; onChange(); return { ok: true }; });
    h('code', () => { if (!server) throw new Error('This computer isn\'t the home server.'); return { ok: true, ...server.newCode() }; });
    h('revoke', a => { if (!server) throw new Error('This computer isn\'t the home server.'); return { ok: server.revoke(String(a.id)) }; });
    h('rename', a => { const n = String(a.name || '').trim().slice(0, 60); if (!n) throw new Error('Give it a name.'); set({ serverName: n }); if (server) server.name = n; return { ok: true }; });
    h('screen', a => { if (!server) throw new Error('This computer isn\'t the home server.'); const t = a.rotate ? server.rotateScreen() : server.db.screenToken; return { ok: true, urls: server.state().addresses.map(ip => `http://${ip}:${server.port}/family?k=${t}`) }; });
    h('sync', async a => { set({ sync: !!a.on }); startSync(); if (a.on && homeSync) await homeSync.cycle(); return state(); });
    h('status', async () => client ? { ok: true, ...(await client.req('GET', '/hs/status')) } : { ok: false, error: 'Not connected to a home server.' });
    h('models', async () => client ? { ok: true, models: (await client.req('GET', '/v1/models')).data || [] } : { ok: true, models: [] });
    // backups
    h('backupSet', a => { const b = cfg().backup; set({ backup: { ...b, ...(a.auto !== undefined ? { auto: !!a.auto } : {}), ...(a.hours ? { hours: Math.max(1, Math.min(168, +a.hours)) } : {}), ...(a.keep ? { keep: Math.max(1, Math.min(100, +a.keep)) } : {}), ...(a.folder !== undefined ? { folder: String(a.folder) } : {}) } }); if (a.password !== undefined) setSecret('homebackup', String(a.password)); return state(); });
    h('backupNow', () => backupNow());
    h('backups', async () => { const out = []; if (client) out.push(...((await client.req('GET', '/hs/backups?device=' + encodeURIComponent(device().id))).backups || []).map(b => ({ ...b, where: 'Home server' })));
      const f = cfg().backup.folder; if (f) { const dir = path.join(f, 'Nexus Backups', device().name.replace(/[^\w .-]/g, '_')); try { for (const n of fs.readdirSync(dir).filter(x => x.endsWith('.nxb'))) { const p = path.join(dir, n), st = fs.statSync(p); out.push({ id: p, at: st.mtimeMs, bytes: st.size, where: 'Folder' }); } } catch { /* none yet */ } }
      return { ok: true, backups: out.sort((a, b) => b.at - a.at) }; });
    h('restore', a => restore(a));
    // always-on agents (on the home server)
    h('agents', async () => client ? { ok: true, ...(await client.req('GET', '/hs/agents')), log: (await client.req('GET', '/hs/agents/log')).log } : { ok: false, error: 'Connect to a home server first.' });
    h('agentSave', async a => client.req('POST', '/hs/agents', a));
    h('agentDelete', async a => client.req('DELETE', '/hs/agents/' + encodeURIComponent(a.id)));
    h('agentRun', async a => client.req('POST', `/hs/agents/${encodeURIComponent(a.id)}/run`, { input: a.input || '' }, { timeout: 300000 }));
    h('agentsPause', async a => client.req('POST', '/hs/agents/pause', { paused: !!a.paused }));
    // family hub
    h('family', async () => client ? { ok: true, ...(await client.req('GET', '/hs/family')), me: device().id } : { ok: false, error: 'Connect to a home server first.' });
    h('familyOp', async a => client.req('POST', '/hs/family', { kind: a.kind, op: a.op, item: a.item }));
    h('member', async a => { const r = await client.req('POST', '/hs/members/' + encodeURIComponent(a.id), a.member); memberAt = 0; return r; });
    // Home Supabase
    h('sbSave', async a => { if (a.url !== undefined) set({ sb: { ...cfg().sb, url: String(a.url).trim() } }); if (a.anon) setSecret('homesbanon', String(a.anon).trim()); if (a.key) setSecret('homesb', String(a.key).trim()); return state(); });
    h('sbSetup', async a => { const hs = sb(); const r = await hs.setup(a.key || secret('homesb') || newKey()); setSecret('homesb', r.secret); return { ok: true, joined: !!r.joined, key: r.secret }; });
    h('sbCheck', async () => ({ ok: true, ...(await sb().check()) }));
    h('sbKey', () => ({ ok: true, key: secret('homesb') }));
    h('sbSync', async a => { set({ sb: { ...cfg().sb, on: !!a.on } }); if (a.on) store.setSettings({ homeSbSync: { pushed: {}, pulledUntil: '' } }); startSb(); if (a.on && sbSync) await sbSync.cycle(); onChange(); return state(); });
    h('sbCopyNow', async () => { if (!sbSync) throw new Error('Turn on Home Supabase sync first.'); store.setSettings({ homeSbSync: { ...(store.getSettings().homeSbSync || {}), pushed: {} } }); const n = await sbSync.push(); return { ok: true, n }; });
    h('sbWipe', async () => ({ ok: true, n: await sb().rpc('nexus_home_wipe', { p_secret: secret('homesb') }) }));
    // smart home
    h('smartSave', async a => { const cur = store.getSettings().smartHome || {}; if (a.token) setSecret('ha', String(a.token).trim()); const t = new SmartHome({ url: a.url ?? cur.url, token: secret('ha') }); await t.check(); store.setSettings({ smartHome: { ...cur, url: t.url, connected: true, enabled: true } }); return { ok: true, ...state().smart }; });
    h('smartOff', () => { setSecret('ha', ''); store.setSettings({ smartHome: { ...(store.getSettings().smartHome || {}), connected: false } }); return { ok: true }; });
    h('smartList', async a => { const s = smart(); if (!s) throw new Error('Connect Home Assistant first.'); return { ok: true, devices: await s.list(a.filter) }; });
  }

  // counts only, for the Apoji Team (home_stats): no names, chats or anything private
  function stats() {
    const c = cfg(), sv = server?.db, sm = store.getSettings().smartHome || {};
    const members = sv ? Object.values(sv.members || {}) : [];
    return { role: c.role || 'off', devices: sv ? sv.devices.length : 0, agents: sv ? sv.agents.length : 0, family: members.length, kids: members.filter(m => m.role === 'kid').length,
      backups: !!(c.backup?.auto || c.backup?.last), home_supabase: !!c.sb?.on, smart_home: !!sm.connected, version: appVersion };
  }
  // 4.9.0: the knowledge base can live in your Home Supabase (only once it's set up)
  const homeSb = () => (cfg().sb.url && secret('homesb') && secret('homesbanon')) ? sb() : null;
  return { boot, ipc, state, stats, setRole, guard, KIDS_NOTE, modelRoute, smart, homeSb, changed: () => { homeSync?.changed(); sbSync?.changed(); }, deleted: id => { homeSync?.deleted(id); sbSync?.deleted(id); },
    backupNow, restore, get server() { return server; }, get client() { return client; }, stop: async () => { clearInterval(backupT); homeSync?.stop(); sbSync?.stop(); if (server) await server.stop(); } };
}
module.exports = { createHome };
