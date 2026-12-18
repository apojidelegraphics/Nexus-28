// 4.9.0 Knowledge Base: pick where it lives (Settings → Knowledge → Where it's kept).
//   • convex    the Apoji Cloud knowledge base from 4.8.5 (syncs to N28C and Test Run)
//   • obsidian  your Obsidian vault: items are Markdown notes in "<vault>/Nexus Knowledge/", and agents also read the
//               best-matching notes from the rest of the vault
//   • home      your own Home Supabase project (Settings → Home): the nexus_home_docs table, collection "kb"
// Every store has the same shape as the Convex one so Settings and the chat hookup don't care which is used:
//   { id, status(), list({kind}), add({kind,title,text,url}), update({id,title,text,useInChats}), remove(id), search(q) → {about, hits} }
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const KINDS = ['about', 'fact', 'note', 'link'];
const LIMIT = 300, MAX_TEXT = 20000;
const FOLDER = 'Nexus Knowledge';
const kindOf = k => KINDS.includes(k) ? k : 'note';
const clean = (s, n) => String(s || '').replace(/\r/g, '').slice(0, n);
const newId = () => crypto.randomBytes(8).toString('hex');
const words = q => String(q || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2).slice(0, 12);
function score(it, ws) {
  const t = (it.title || '').toLowerCase(), x = (it.text || '').toLowerCase(); let s = 0;
  for (const w of ws) { if (t.includes(w)) s += 3; if (x.includes(w)) s += 1; }
  return s;
}
// about-me items always; the rest by matching words (the same idea as convex/kb.ts search)
function rank(items, q, limit = 4) {
  const use = items.filter(i => i.useInChats !== false), ws = words(q);
  return { about: use.filter(i => i.kind === 'about').slice(0, 6),
    hits: use.filter(i => i.kind !== 'about').map(i => [score(i, ws), i]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0] || b[1].updatedAt - a[1].updatedAt).slice(0, limit).map(([, i]) => i) };
}
function check(o) {
  const text = clean(o.text, MAX_TEXT).trim(); if (!text) throw new Error('Write something first.');
  const url = clean(o.url, 2000).trim(); if (url && !/^https?:\/\//i.test(url)) throw new Error('Links start with https://');
  return { kind: kindOf(o.kind), title: clean(o.title, 140).trim(), text, url };
}

// ---------- Obsidian: one Markdown note per item, with Nexus's details in the frontmatter
const FM = /^---\n([\s\S]*?)\n---\n?/;
function parseNote(file, raw) {
  const m = raw.match(FM), meta = {};
  if (m) for (const line of m[1].split('\n')) { const i = line.indexOf(':'); if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^"(.*)"$/, '$1'); }
  if (meta.type !== 'nexus-knowledge') return null;
  const body = raw.slice(m ? m[0].length : 0).replace(/^# .*\n+/, '').trim();
  let st = { mtimeMs: Date.now() }; try { st = fs.statSync(file); } catch {}
  return { _id: meta.id || path.basename(file, '.md'), kind: kindOf(meta.kind), title: meta.title || '', text: body.slice(0, 1200), long: body.length > 1200, full: body,
    url: meta.url || '', useInChats: meta.use !== 'false', source: 'obsidian', updatedAt: Math.round(st.mtimeMs), file };
}
const yaml = v => /^[\w .,'@/-]*$/.test(v) ? v : JSON.stringify(v);
function noteText(it) {
  return ['---', 'type: nexus-knowledge', `id: ${it._id}`, `kind: ${it.kind}`, ...(it.title ? [`title: ${yaml(it.title)}`] : []), ...(it.url ? [`url: ${yaml(it.url)}`] : []),
    `use: ${it.useInChats === false ? 'false' : 'true'}`, 'tags: [nexus]', '---', '', ...(it.title ? [`# ${it.title}`, ''] : []), it.text, ''].join('\n');
}
const fileName = it => (String(it.title || it.text).replace(/[\\/:*?"<>|#^[\]\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Item') + ` (${it._id.slice(0, 6)}).md`;

function createObsidianKb({ vault, obsidian = require('./obsidian') } = {}) {
  const root = () => { const v = typeof vault === 'function' ? vault() : vault; if (!v || !fs.existsSync(v)) throw new Error('Pick your Obsidian vault first (Settings → Connectors → Obsidian).'); return v; };
  const dir = () => path.join(root(), FOLDER);
  function all() {
    let d; try { d = dir(); } catch (e) { throw e; }
    if (!fs.existsSync(d)) return [];
    const out = [];
    for (const k of KINDS.concat([''])) {
      const sub = k ? path.join(d, k) : d; let names = [];
      try { names = fs.readdirSync(sub).filter(n => n.endsWith('.md')); } catch { continue; }
      for (const n of names) { try { const it = parseNote(path.join(sub, n), fs.readFileSync(path.join(sub, n), 'utf8')); if (it) out.push(it); } catch {} }
    }
    return out.sort((a, b) => b.updatedAt - a.updatedAt);
  }
  const find = id => { const it = all().find(i => i._id === id); if (!it) throw new Error('That item is gone.'); return it; };
  return {
    id: 'obsidian',
    async status() { const items = all(); return { items: items.length, backend: 'obsidian', where: path.join(path.basename(root()), FOLDER) }; },
    async list({ kind } = {}) { return all().filter(i => !kind || i.kind === kind).slice(0, LIMIT).map(({ full, file, ...i }) => i); },
    async add(o) {
      const v = check(o); if (all().length >= LIMIT) throw new Error(`Your knowledge base is full (${LIMIT} items).`);
      const it = { _id: newId(), ...v, useInChats: true }, f = path.join(dir(), it.kind, fileName(it));
      fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, noteText(it));
      return { id: it._id };
    },
    async update(o) {
      const it = find(String(o.id)), next = { ...it, ...(o.title !== undefined ? { title: clean(o.title, 140) } : {}), ...(o.text !== undefined ? { text: clean(o.text, MAX_TEXT) } : { text: it.full }), ...(o.useInChats !== undefined ? { useInChats: !!o.useInChats } : {}) };
      fs.writeFileSync(it.file, noteText(next)); return { id: it._id };
    },
    async remove(id) {   // moved to the vault's .trash (Obsidian's own trash), never deleted outright
      const it = find(String(id)), trash = path.join(root(), '.trash'); fs.mkdirSync(trash, { recursive: true });
      fs.renameSync(it.file, path.join(trash, path.basename(it.file))); return { ok: true };
    },
    async search(q, { limit = 4 } = {}) {
      const items = all().map(i => ({ ...i, text: i.full })), r = rank(items, q, limit);
      // …and the best notes from the rest of the vault (not Nexus's own folder)
      if (r.hits.length < limit) {
        try {
          const more = obsidian.search(root(), q, { limit: limit + 4 }).filter(h => !h.path.startsWith(FOLDER + '/'));
          for (const h of more.slice(0, limit - r.hits.length)) r.hits.push({ title: h.path.replace(/\.md$/i, ''), text: h.snippet, url: '', kind: 'vault' });
        } catch {}
      }
      return r;
    }
  };
}

// ---------- Home Supabase: rows in nexus_home_docs (col "kb"); the home key guards every call
function createHomeKb({ hs } = {}) {
  const h = () => { const x = typeof hs === 'function' ? hs() : hs; if (!x) throw new Error('Set up Home Supabase first (Settings → Home → Home Supabase).'); return x; };
  async function all() {
    const x = h(), out = []; let offset = 0;
    for (let page = 0; page < 3; page++) {
      const rows = await x.rpc('nexus_home_get', { p_secret: x.secret, p_col: 'kb', p_since: '1970-01-01T00:00:00Z', p_limit: 200, p_offset: offset }) || [];
      out.push(...rows); if (rows.length < 200) break; offset += 200;
    }
    return out.filter(r => !r.deleted && r.data).map(r => ({ _id: r.id, kind: kindOf(r.data.kind), title: r.title || '', text: String(r.data.text || ''), url: r.data.url || '',
      useInChats: r.data.useInChats !== false, source: r.device || 'home', updatedAt: Date.parse(r.updated_at) || 0 })).sort((a, b) => b.updatedAt - a.updatedAt);
  }
  const put = (it, deleted = false) => { const x = h(); return x.rpc('nexus_home_put', { p_secret: x.secret, p_col: 'kb', p_rows: [{ id: it._id, title: it.title || '', updated_at: new Date().toISOString(), deleted,
    device: it.source || '', data: deleted ? null : { kind: it.kind, text: it.text, url: it.url || '', useInChats: it.useInChats !== false } }] }); };
  return {
    id: 'home',
    async status() { return { items: (await all()).length, backend: 'home', where: h().url.replace(/^https?:\/\//, '') }; },
    async list({ kind } = {}) { return (await all()).filter(i => !kind || i.kind === kind).slice(0, LIMIT).map(i => ({ ...i, text: i.text.slice(0, 1200), long: i.text.length > 1200 })); },
    async add(o) { const v = check(o), items = await all(); if (items.length >= LIMIT) throw new Error(`Your knowledge base is full (${LIMIT} items).`); const it = { _id: newId(), ...v, useInChats: true, source: o.source || '' }; await put(it); return { id: it._id }; },
    async update(o) { const it = (await all()).find(i => i._id === String(o.id)); if (!it) throw new Error('That item is gone.');
      await put({ ...it, ...(o.title !== undefined ? { title: clean(o.title, 140) } : {}), ...(o.text !== undefined ? { text: clean(o.text, MAX_TEXT) } : {}), ...(o.useInChats !== undefined ? { useInChats: !!o.useInChats } : {}) }); return { id: it._id }; },
    async remove(id) { await put({ _id: String(id) }, true); return { ok: true }; },
    async search(q, { limit = 4 } = {}) { return rank(await all(), q, limit); }
  };
}

const BACKENDS = ['convex', 'obsidian', 'home'];
const backendOf = s => BACKENDS.includes(s?.kb?.backend) ? s.kb.backend : 'convex';
module.exports = { createObsidianKb, createHomeKb, rank, BACKENDS, backendOf, FOLDER, parseNote, noteText };
