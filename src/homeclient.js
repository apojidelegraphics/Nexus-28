// 4.5.0 Nexus at Home, the computer's side: find a home server on the local network, pair with its code, then talk to
// it with this computer's own device key. Also makes encrypted backups (the password never leaves this computer) and a
// small "cloud" for src/chatsync.js, so chats sync with the home server exactly like they do with the Nexus cloud.
'use strict';
const os = require('os'), zlib = require('zlib'), crypto = require('crypto'), fs = require('fs'), path = require('path');
const { PORT } = require('./homeserver');

function subnets() {
  const out = new Set();
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) {
    if (a.family !== 'IPv4' || a.internal) continue;
    if (/^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(a.address)) out.add(a.address.split('.').slice(0, 3).join('.'));
  }
  return [...out].slice(0, 3);
}
async function hello(host, port = PORT, timeout = 700) {
  try { const r = await fetch(`http://${host}:${port}/hs/hello`, { signal: AbortSignal.timeout(timeout) }); if (!r.ok) return null; const j = await r.json(); return j.nexusHome ? { address: `${host}:${port}`, ...j } : null; }
  catch { return null; }
}
// every address on this computer's local networks (x.x.x.1–254), 64 at a time: about 2–4 seconds
async function discover({ port = PORT, extra = [] } = {}) {
  const hosts = ['127.0.0.1', ...extra]; for (const n of subnets()) for (let i = 1; i < 255; i++) hosts.push(`${n}.${i}`);
  const found = new Map();
  for (let i = 0; i < hosts.length; i += 64) {
    const r = await Promise.all(hosts.slice(i, i + 64).map(h => hello(h, port)));
    for (const x of r) if (x && !found.has(x.id)) found.set(x.id, x);
  }
  return [...found.values()];
}
const normAddr = a => { let s = String(a || '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''); if (!s) return ''; if (!/:\d+$/.test(s)) s += ':' + PORT; return s; };

class HomeClient {
  constructor({ address = '', token = '', log = () => {} } = {}) { this.address = normAddr(address); this.token = token; this.log = log; this.ok = null; this.checked = 0; }
  get base() { return `http://${this.address}`; }
  async pair(address, code, device) {
    const a = normAddr(address); const h = await hello(a.split(':')[0], +a.split(':')[1], 2500);
    if (!h) throw new Error(`No home server answered at ${a}. Is it on, and on the same network?`);
    const r = await fetch(`http://${a}/hs/pair`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, device }) });
    const j = await r.json().catch(() => ({})); if (!r.ok || !j.token) throw new Error(j.error || `Pairing failed (${r.status}).`);
    this.address = a; this.token = j.token; this.ok = true; this.checked = Date.now();
    return { token: j.token, server: j.server };
  }
  async req(method, p, body, { raw = false, headers = {}, timeout = 20000 } = {}) {
    if (!this.address || !this.token) throw new Error('This computer isn\'t paired with a home server.');
    let r;
    try { r = await fetch(this.base + p, { method, headers: { Authorization: 'Bearer ' + this.token, ...(body !== undefined && !Buffer.isBuffer(body) ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body), signal: AbortSignal.timeout(timeout) }); }
    catch { this.ok = false; this.checked = Date.now(); throw new Error('Can\'t reach the home server right now.'); }
    this.ok = true; this.checked = Date.now();
    if (raw) { if (!r.ok) throw new Error(`Home server: ${r.status}`); return Buffer.from(await r.arrayBuffer()); }
    const t = await r.text(); let j; try { j = t ? JSON.parse(t) : {}; } catch { j = { error: t.slice(0, 200) }; }
    if (!r.ok) throw new Error(j.error?.message || j.error || `Home server: ${r.status}`);
    return j;
  }
  async alive(maxAge = 60e3) { if (this.ok !== null && Date.now() - this.checked < maxAge) return this.ok; try { await this.req('GET', '/hs/status', undefined, { timeout: 2500 }); } catch { /* ok = false */ } return !!this.ok; }
  // what src/chatsync.js needs: session, rest(path), write(method, path, body)
  cloud() {
    const self = this;
    return { get session() { return self.token ? { user: { id: 'home' } } : null; },
      rest: p => self.req('GET', '/hs/rest/' + p.replace(/^\//, '')),
      write: (_m, p, body) => self.req('POST', '/hs/rest/' + p.replace(/^\//, '').split('?')[0], body) };
  }
}

// ---------- backups: gzip + AES-256-GCM with a key from your backup password (scrypt). Without a password it's only gzip.
// The Nexus data folder minus keys, caches, logs and big media.
// (and Chromium's own files in the same folder: cookies, caches, network state…)
const SKIP = /^(keys|secure|secrets?|cache|Cache|GPUCache|Code Cache|DawnGraphiteCache|DawnWebGPUCache|logs?|Crashpad|blob_storage|Local Storage|Session Storage|IndexedDB|Service Worker|WebStorage|Shared Dictionary|SharedStorage|Trust Tokens|Network|Partitions|Dictionaries|shared_proto_db|VideoDecodeStats|Cookies|Cookies-journal|Preferences|Local State|TransportSecurity|Singleton\w*|RunningChromeVersion|homeserver|backups|media|tmp)$|\.(log|tmp|lock|ldb)$/i;
function collect(dir, base = dir, out = {}, budget = { n: 0 }) {
  let list = []; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of list) {
    if (SKIP.test(e.name) || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name), rel = path.relative(base, p).split(path.sep).join('/');
    if (e.isSymbolicLink()) continue;
    if (e.isDirectory()) { if (rel.split('/').length < 4) collect(p, base, out, budget); continue; }
    if (!e.isFile()) continue;
    let st; try { st = fs.statSync(p); } catch { continue; } if (st.size > 25 * 1024 * 1024 || (budget.n += st.size) > 300 * 1024 * 1024) continue;
    out[rel] = fs.readFileSync(p).toString('base64');
  }
  return out;
}
const MAGIC = Buffer.from('NXB1');
function pack(files, password = '') {
  const gz = zlib.gzipSync(Buffer.from(JSON.stringify({ v: 1, at: Date.now(), files })));
  if (!password) return Buffer.concat([MAGIC, Buffer.from([0]), gz]);
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.scryptSync(password, salt, 32);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv), enc = Buffer.concat([c.update(gz), c.final()]);
  return Buffer.concat([MAGIC, Buffer.from([1]), salt, iv, c.getAuthTag(), enc]);
}
function unpack(buf, password = '') {
  if (!buf.subarray(0, 4).equals(MAGIC)) throw new Error('That isn\'t a Nexus backup.');
  let gz;
  if (buf[4] === 0) gz = buf.subarray(5);
  else {
    if (!password) throw new Error('This backup needs its backup password.');
    const salt = buf.subarray(5, 21), iv = buf.subarray(21, 33), tag = buf.subarray(33, 49), key = crypto.scryptSync(password, salt, 32);
    const d = crypto.createDecipheriv('aes-256-gcm', key, iv); d.setAuthTag(tag);
    try { gz = Buffer.concat([d.update(buf.subarray(49)), d.final()]); } catch { throw new Error('That backup password isn\'t right.'); }
  }
  return JSON.parse(zlib.gunzipSync(gz).toString('utf8'));
}

module.exports = { HomeClient, discover, hello, normAddr, subnets, collect, pack, unpack };
