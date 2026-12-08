// 4.8.5 Obsidian connector. Works straight on your vault folder (Obsidian keeps notes as Markdown files), so there's
// nothing to install and it works with Obsidian closed. Settings → Connectors → Obsidian finds the vaults Obsidian knows
// about (obsidian.json), or you pick a folder.
//   Tools: obsidian_search (find notes), obsidian_read (read one), obsidian_write (new note or add to one; asks first).
//   Nothing outside the vault is ever read or written, and .obsidian (its settings) and .trash are skipped.
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');

const SKIP = new Set(['.obsidian', '.trash', '.git', 'node_modules']);
const MAX_FILES = 5000, MAX_READ = 60000;

// Vaults Obsidian has opened (Mac: ~/Library/Application Support/obsidian, Windows: %APPDATA%\obsidian, Linux: ~/.config/obsidian)
function knownVaults({ platform = process.platform, env = process.env, homedir = os.homedir() } = {}) {
  const dir = platform === 'darwin' ? path.join(homedir, 'Library', 'Application Support', 'obsidian')
    : platform === 'win32' ? path.join(env.APPDATA || path.join(homedir, 'AppData', 'Roaming'), 'obsidian') : path.join(homedir, '.config', 'obsidian');
  try {
    const j = JSON.parse(fs.readFileSync(path.join(dir, 'obsidian.json'), 'utf8'));
    return Object.values(j.vaults || {}).filter(v => v?.path && fs.existsSync(v.path)).map(v => ({ path: v.path, name: path.basename(v.path), open: !!v.open }));
  } catch { return []; }
}

// A path inside the vault, or an error (no ../, no absolute paths, Markdown only for writes)
function inside(vault, rel, { write = false } = {}) {
  if (!vault) throw new Error('Pick your Obsidian vault first (Settings → Connectors → Obsidian).');
  let r = String(rel || '').replace(/\\/g, '/').replace(/^\/+/, '').trim();
  if (!r) throw new Error('Which note?');
  if (write && !/\.md$/i.test(r)) r += '.md';
  if (!write && !/\.[a-z0-9]+$/i.test(r)) r += '.md';
  const root = path.resolve(vault), full = path.resolve(root, r);
  if (full !== root && !full.startsWith(root + path.sep)) throw new Error('That note is outside your vault.');
  if (full.split(path.sep).some(p => SKIP.has(p))) throw new Error("That's Obsidian's own folder.");
  return { full, rel: path.relative(root, full).split(path.sep).join('/') };
}

function walk(vault) {
  const out = [], stack = [path.resolve(vault)];
  while (stack.length && out.length < MAX_FILES) {
    const d = stack.pop(); let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { continue; }
    for (const e of ents) {
      if (SKIP.has(e.name) || e.name.startsWith('.')) continue;
      const f = path.join(d, e.name);
      if (e.isDirectory()) stack.push(f); else if (/\.md$/i.test(e.name)) out.push(f);
    }
  }
  return out;
}

// Find notes: title matches first, then text matches, with a line of context
function search(vault, query, { limit = 8 } = {}) {
  if (!vault || !fs.existsSync(vault)) throw new Error('Pick your Obsidian vault first (Settings → Connectors → Obsidian).');
  const words = String(query || '').toLowerCase().split(/\s+/).filter(w => w.length > 1).slice(0, 8);
  const root = path.resolve(vault), hits = [];
  for (const f of walk(vault)) {
    const rel = path.relative(root, f).split(path.sep).join('/'), name = rel.toLowerCase();
    let text = ''; try { text = fs.readFileSync(f, 'utf8').slice(0, 200000); } catch { continue; }
    const low = text.toLowerCase();
    let score = 0, at = -1;
    for (const w of words) { if (name.includes(w)) score += 5; const i = low.indexOf(w); if (i >= 0) { score += 1 + Math.min(4, low.split(w).length - 1) * .25; if (at < 0) at = i; } }
    if (!words.length) score = 1;
    if (score > 0) {
      const s = Math.max(0, at - 80), line = at >= 0 ? text.slice(s, s + 220).replace(/\s+/g, ' ').trim() : text.slice(0, 160).replace(/\s+/g, ' ').trim();
      let mtime = 0; try { mtime = fs.statSync(f).mtimeMs; } catch {}
      hits.push({ path: rel, score, snippet: line, mtime });
    }
  }
  return hits.sort((a, b) => b.score - a.score || b.mtime - a.mtime).slice(0, Math.min(limit, 20));
}

function read(vault, rel) {
  const p = inside(vault, rel);
  if (!fs.existsSync(p.full)) {   // "Project Ideas" → the note with that name anywhere in the vault
    const base = path.basename(p.rel).toLowerCase(), found = walk(vault).find(f => path.basename(f).toLowerCase() === base);
    if (!found) throw new Error(`No note called "${rel}" in your vault.`);
    return { path: path.relative(path.resolve(vault), found).split(path.sep).join('/'), text: fs.readFileSync(found, 'utf8').slice(0, MAX_READ) };
  }
  return { path: p.rel, text: fs.readFileSync(p.full, 'utf8').slice(0, MAX_READ) };
}

// mode: create (fails if it exists) · append (adds to the end, makes it if needed) · replace (only when asked)
function write(vault, rel, text, mode = 'append') {
  const p = inside(vault, rel, { write: true }), body = String(text || '').slice(0, 100000);
  if (!body.trim()) throw new Error('Nothing to write.');
  const exists = fs.existsSync(p.full);
  if (mode === 'create' && exists) throw new Error(`"${p.rel}" already exists. Add to it instead?`);
  fs.mkdirSync(path.dirname(p.full), { recursive: true });
  const before = exists ? fs.readFileSync(p.full, 'utf8') : null;
  if (mode === 'replace' || !exists) fs.writeFileSync(p.full, body.endsWith('\n') ? body : body + '\n');
  else fs.appendFileSync(p.full, (before.endsWith('\n') ? '\n' : '\n\n') + body + (body.endsWith('\n') ? '' : '\n'));
  return { path: p.rel, created: !exists, before };   // before: so Always On / Rollback can put it back
}
// Put a note back the way it was (made → removed, changed → old text)
function restore(vault, rel, before) {
  const p = inside(vault, rel, { write: true });
  if (before === null || before === undefined) { if (fs.existsSync(p.full)) fs.unlinkSync(p.full); }
  else fs.writeFileSync(p.full, before);
  return true;
}

const DEFS = {
  obsidian_search: { description: "Search the user's Obsidian vault (their notes). Returns note paths with a line of context. Use it before reading when you don't know the exact note.",
    parameters: { type: 'object', properties: { query: { type: 'string', description: 'Words to look for' }, limit: { type: 'number', description: 'Up to 20 (default 8)' } }, required: ['query'] } },
  obsidian_read: { description: "Read one note from the user's Obsidian vault by its path (from obsidian_search) or its name.",
    parameters: { type: 'object', properties: { path: { type: 'string', description: 'e.g. Projects/Nexus.md or just Nexus' } }, required: ['path'] } },
  obsidian_write: { write: true, description: "Write to the user's Obsidian vault: make a new note or add to the end of one. Markdown. [[wikilinks]] and #tags work as usual in Obsidian. The user approves it first.",
    parameters: { type: 'object', properties: { path: { type: 'string', description: 'Note path, e.g. Daily/2026-12-08.md' }, text: { type: 'string', description: 'Markdown to write' }, mode: { type: 'string', enum: ['append', 'create', 'replace'], description: 'append (default), create (new only) or replace (only if the user asked)' } }, required: ['path', 'text'] } }
};
const NAMES = Object.keys(DEFS);
function describe(name, a = {}) {
  if (name === 'obsidian_search') return { label: 'Searching your Obsidian notes', detail: a.query || '' };
  if (name === 'obsidian_read') return { label: 'Reading an Obsidian note', detail: a.path || '' };
  return { label: a.mode === 'replace' ? 'Rewrite an Obsidian note' : a.mode === 'create' ? 'New Obsidian note' : 'Add to an Obsidian note', detail: `${a.path || ''} · ${String(a.text || '').replace(/\s+/g, ' ').slice(0, 80)}` };
}
function execute(name, a = {}, vault) {
  try {
    if (name === 'obsidian_search') { const h = search(vault, a.query, { limit: +a.limit || 8 }); return { content: h.length ? h.map((x, i) => `${i + 1}. ${x.path} — ${x.snippet}`).join('\n') : `No notes match "${a.query}".`, activity: { summary: `${h.length} note${h.length === 1 ? '' : 's'}` } }; }
    if (name === 'obsidian_read') { const r = read(vault, a.path); return { content: `# ${r.path}\n\n${r.text}`, activity: { summary: r.path } }; }
    if (name === 'obsidian_write') { const r = write(vault, a.path, a.text, ['create', 'replace'].includes(a.mode) ? a.mode : 'append'); return { content: `${r.created ? 'Made' : 'Updated'} ${r.path}.`, activity: { summary: r.path }, undo: { kind: 'obsidian', path: r.path, before: r.before } }; }
  } catch (e) { return { content: e.message, error: true }; }
  return { content: 'Unknown Obsidian tool.', error: true };
}
// The agent gets these when a vault is set and the message sounds like notes (or Obsidian is named)
const wants = text => /\b(obsidian|vault|my notes?|in my notes|note called|daily note|zettel|second brain|backlinks?)\b/i.test(String(text || ''));

module.exports = { knownVaults, inside, search, read, write, restore, DEFS, NAMES, describe, execute, wants };
