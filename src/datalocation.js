// 4.4.3 Where Nexus keeps your data. Normally that's the app's own folder (Application Support / AppData). A plan with
// a Local connection keeps everything in one folder you can see on your computer: Documents/Nexus 28 Data, or one you
// pick. A small pointer file in the app's own folder says where; Nexus reads it before anything else starts.
//
// Moving: the pointer gets { dir, pending: true, from }. The next time Nexus starts (it restarts right away when you
// choose "Move now") the files are copied before anything opens them, then Nexus runs from the new folder. The old
// copy stays where it was until you delete it (nothing is deleted for you).
//   apply(app) → state · state() · set(dir) · reset() · defaultFolder(app) · copyData(from, to)
'use strict';
const fs = require('fs'), path = require('path');
const POINTER = 'data-location.json';
// Chromium's caches and locks never move (they're rebuilt); everything else does
const SKIP = new Set(['Cache', 'Code Cache', 'GPUCache', 'DawnGraphiteCache', 'DawnWebGPUCache', 'ShaderCache', 'GrShaderCache', 'Crashpad', 'blob_storage',
  'SingletonLock', 'SingletonCookie', 'SingletonSocket', 'RunningChromeVersion', POINTER]);
let home = '', current = '', info = { custom: false, missing: '', moved: false, error: '' };

const read = () => { try { return JSON.parse(fs.readFileSync(path.join(home, POINTER), 'utf8')); } catch { return null; } };
const write = p => { fs.mkdirSync(home, { recursive: true }); if (p) fs.writeFileSync(path.join(home, POINTER), JSON.stringify(p, null, 2)); else { try { fs.unlinkSync(path.join(home, POINTER)); } catch { /* none */ } } };
const defaultFolder = app => path.join(app.getPath('documents'), 'Nexus 28 Data');   // no apostrophe: file paths go into URLs

function writable(dir) {
  try { fs.mkdirSync(dir, { recursive: true }); const t = path.join(dir, '.nexus-write-test'); fs.writeFileSync(t, 'ok'); fs.unlinkSync(t); return true; } catch { return false; }
}
// copies the data (not the caches); files already in `to` are replaced by the ones from `from`
function copyData(from, to) {
  if (!from || !to || path.resolve(from) === path.resolve(to) || !fs.existsSync(from)) return 0;
  fs.mkdirSync(to, { recursive: true });
  let n = 0;
  fs.cpSync(from, to, { recursive: true, force: true, errorOnExist: false, filter: src => {
    const rel = path.relative(from, src); if (!rel) return true;
    const top = rel.split(path.sep)[0];
    if (SKIP.has(top) || SKIP.has(path.basename(src))) return false;
    try { if (fs.statSync(src).isFile()) n++; } catch { return false; }
    return true;
  } });
  fs.writeFileSync(path.join(to, 'README.txt'), "This folder holds your Nexus '28 data: chats, Spaces, study decks, notes, settings and attachments.\nNexus uses it because your plan has a Local connection (Settings → Subscription → Where your data lives).\nKeep it while Nexus uses it. To move it, use that setting rather than moving the folder yourself.\n");
  return n;
}

// Called once at startup, right after the app's own folder is set and before anything reads it.
function apply(app) {
  home = app.getPath('userData'); current = home;
  const p = read(); if (!p) return state();
  try {
    if (p.pending) {
      const from = p.from && fs.existsSync(p.from) ? p.from : home;
      if (p.dir && path.resolve(p.dir) !== path.resolve(from)) {
        if (!writable(p.dir)) throw new Error(`Nexus can't write to ${p.dir}.`);
        info.moved = copyData(from, p.dir) >= 0;
      }
      if (!p.dir || path.resolve(p.dir) === path.resolve(home)) { write(null); return state(); }   // moved back home
      write({ dir: p.dir, at: Date.now(), reason: p.reason || '' });
    }
    if (p.dir && path.resolve(p.dir) !== path.resolve(home)) {
      if (fs.existsSync(p.dir) && writable(p.dir)) { app.setPath('userData', p.dir); current = p.dir; info.custom = true; }
      else info.missing = p.dir;   // an unplugged drive or a deleted folder: run from the app's own folder and say so
    }
  } catch (e) { info.error = e.message; write({ dir: p.dir, at: Date.now(), reason: p.reason || '', failed: e.message }); }
  return state();
}
function state() { const p = read() || {}; return { dir: current, home, custom: info.custom, pending: !!p.pending, next: p.pending ? (p.dir || home) : '', missing: info.missing, moved: info.moved, error: info.error || p.failed || '', reason: p.reason || '' }; }
// Use `dir` from the next start (the caller restarts Nexus for "Move now")
function set(dir, reason = '') {
  if (!dir) throw new Error('Pick a folder.');
  const d = path.resolve(dir);
  if (d === path.resolve(current)) throw new Error('Nexus already keeps your data there.');
  if (d.startsWith(path.resolve(current) + path.sep)) throw new Error("That folder is inside Nexus's current data folder. Pick another one.");
  if (/\.app(\/|\\|$)/i.test(d)) throw new Error("Pick a normal folder, not one inside an app.");
  if (!writable(d)) throw new Error(`Nexus can't write to ${d}.`);
  write({ dir: d, pending: true, from: current, at: Date.now(), reason });
  return state();
}
// back to the app's own folder (the data is copied back on the next start)
function reset() { if (!info.custom && !read()?.pending) return state(); write({ dir: home, pending: true, from: current, at: Date.now() }); return state(); }
function cancel() { const p = read(); if (p?.pending) write(info.custom ? { dir: current, at: Date.now(), reason: p.reason || '' } : null); return state(); }

module.exports = { apply, state, set, reset, cancel, defaultFolder, copyData, writable, POINTER, SKIP };
