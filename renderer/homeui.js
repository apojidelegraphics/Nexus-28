// 4.5.0 Settings → Home: Nexus at Home. Home Server (be one, or use one), shared models, always-on agents, backups,
// the family hub, Home Supabase and smart home. The work happens in the main process (src/home.js); this only draws it.
//   NexusHome.render(el)  (called by settings.js when the Home tab opens)
(function () {
  'use strict';
  const api = window.nexus;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const size = b => b < 1024 ? b + ' B' : b < 1048576 ? Math.round(b / 1024) + ' KB' : b < 1073741824 ? (b / 1048576).toFixed(1) + ' MB' : (b / 1073741824).toFixed(2) + ' GB';
  const ago = t => { if (!t) return 'never'; const s = Math.round((Date.now() - t) / 1000); return s < 60 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : new Date(t).toLocaleDateString(); };
  const dur = ms => { const m = Math.floor(ms / 60e3); return m < 60 ? m + ' min' : m < 1440 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : Math.floor(m / 1440) + ' days'; };
  const SECTIONS = [['server', '⌂', 'Home Server'], ['models', '◈', 'Shared models'], ['agents', '∞', 'Always-on agents'], ['backups', '⛁', 'Backups'], ['family', '❖', 'Family hub'], ['sb', '⬡', 'Home Supabase'], ['smart', '☼', 'Smart home']];
  let el = null, sec = 'server', st = null, msg = '', busy = false;
  const STYLE = `
  .hm-nav{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}.hm-nav button{border:1px solid rgba(var(--accent-rgb),.25);background:none;color:var(--text);border-radius:999px;padding:6px 12px;font:inherit;font-size:12.5px;cursor:pointer}
  .hm-nav button.on{background:rgba(var(--accent-rgb),.16);border-color:var(--accent);color:var(--accent)}.hm-nav button i{font-style:normal;margin-right:5px;opacity:.8}
  .hm-msg{padding:8px 12px;border-radius:10px;background:rgba(var(--accent-rgb),.1);margin-bottom:10px;font-size:12.5px}.hm-msg.err{background:rgba(255,90,110,.12);color:#ff8a98}
  .hm-role{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:8px 0}.hm-role button{text-align:left;border:1px solid rgba(var(--accent-rgb),.2);background:rgba(0,0,0,.18);color:var(--text);border-radius:12px;padding:10px 12px;font:inherit;cursor:pointer}
  .hm-role button b{display:block;margin-bottom:3px}.hm-role button small{color:var(--muted);font-size:11.5px;line-height:1.35;display:block}.hm-role button.on{border-color:var(--accent);background:rgba(var(--accent-rgb),.1)}
  .hm-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;margin:8px 0}.hm-stats div{border:1px solid rgba(var(--accent-rgb),.15);border-radius:10px;padding:8px 10px}.hm-stats b{display:block;font-size:16px;color:var(--accent)}.hm-stats small{color:var(--muted);font-size:11px}
  .hm-list{display:grid;gap:6px;margin:8px 0}.hm-item{display:flex;align-items:center;gap:8px;border:1px solid rgba(var(--accent-rgb),.12);border-radius:10px;padding:8px 10px;font-size:12.5px}.hm-item .g{flex:1;min-width:0}.hm-item .g small{display:block;color:var(--muted);font-size:11.5px;overflow:hidden;text-overflow:ellipsis}
  .hm-dot{width:8px;height:8px;border-radius:50%;background:var(--muted);flex:none}.hm-dot.on{background:#3dffa0;box-shadow:0 0 6px #3dffa0}
  .hm-code{font:700 30px ui-monospace,Menlo,monospace;letter-spacing:.3em;color:var(--accent);margin:6px 0}
  .hm-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}.hm-form{display:grid;gap:8px;margin:8px 0}.hm-form .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.hm-form input,.hm-form select,.hm-form textarea{flex:1;min-width:120px}
  .hm-form textarea{min-height:70px;resize:vertical}.hm-log{max-height:260px;overflow:auto;display:grid;gap:6px}.hm-log div{border-left:2px solid var(--accent);padding:4px 8px;font-size:12px;white-space:pre-wrap}.hm-log div.bad{border-color:#ff5a6e}
  .hm-fam h5{margin:4px 0 6px;font:700 11px ui-monospace,Menlo,monospace;letter-spacing:.14em;color:var(--muted)}.hm-fam .done span{text-decoration:line-through;opacity:.5}
  .hm-auto{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px}.hm-tick{display:inline-flex;align-items:center;gap:8px;cursor:pointer;font-weight:600;flex:none}.hm-tick input{width:16px;height:16px;margin:0;flex:none}
  .hm-every{display:inline-flex;align-items:center;gap:6px;color:var(--muted);flex-wrap:wrap}.hm-every input{width:64px !important;min-width:0 !important;flex:none !important}
  .hm-beta{font:700 9px ui-monospace,Menlo,monospace;letter-spacing:.12em;border:1px solid #ffd166;color:#ffd166;border-radius:5px;padding:1px 5px;margin-left:6px}`;
  function css() { if (document.getElementById('hm-css')) return; const s = document.createElement('style'); s.id = 'hm-css'; s.textContent = STYLE; document.head.appendChild(s); }
  const card = (title, body, badge = '') => `<div class="card"><div class="card-head"><b>${title}</b>${badge}</div>${body}</div>`;
  const say = (m, err = false) => { msg = m ? `<div class="hm-msg ${err ? 'err' : ''}">${esc(m)}</div>` : ''; };
  async function act(fn, okText) { if (busy) return; busy = true; try { const r = await fn(); if (r && r.ok === false) say(r.error || 'That didn\'t work.', true); else if (okText) say(typeof okText === 'function' ? okText(r) : okText); return r; } catch (e) { say(e.message, true); } finally { busy = false; await draw(); } }
  const needClient = () => st.client ? '' : `<div class="note">This needs a home server. Set one up in <a href="#" data-sec="server">Home Server</a> first.</div>`;

  // ---------- Home Server
  async function server() {
    const s = st, sv = s.server, role = s.role;
    let body = `<div class="note">One computer (or a NAS) keeps your household's Nexus data: chats, backups, always-on agents, the family hub and shared models. Your other computers and N28C talk to it on your home network.</div>
      <div class="hm-role">${[['off', 'Off', 'This computer works on its own.'], ['server', 'Be the home server', 'This computer keeps the data. Best on one that\'s usually on.'], ['client', 'Use a home server', 'Pair with the home server on your network.']].map(([k, t, d]) => `<button data-role="${k}" class="${role === k ? 'on' : ''}"><b>${t}</b><small>${d}</small></button>`).join('')}</div>`;
    if (role === 'server' && sv) {
      const online = sv.devices.filter(d => d.online).length;
      body += `<div class="hm-stats"><div><b>${online}/${sv.devices.length}</b><small>devices online</small></div><div><b>${size(sv.storage.bytes)}</b><small>storage used</small></div><div><b>${ago(sv.lastBackup)}</b><small>last backup</small></div><div><b>${dur(sv.uptime)}</b><small>uptime</small></div></div>
        <div class="note">Address: <b>${sv.addresses.map(a => esc(a) + ':' + sv.port).join(', ') || 'no network'}</b> </div><div class="row" style="margin:6px 0"><input id="hmName" value="${esc(sv.name)}" style="max-width:220px"><button class="ghost-btn" data-hm="rename">Rename</button></div>
        <div class="row" style="margin:8px 0"><button class="ghost-btn primary" data-hm="code">Pair a computer</button><span class="note">Gives a 6-digit code for 10 minutes.</span></div>
        ${sv.code ? `<div class="hm-code">${esc(sv.code.code)}</div><div class="note">On the other computer: Settings → Home → Use a home server, then type this code.</div>` : ''}
        <h4 style="margin:12px 0 4px">Devices</h4><div class="hm-list">${sv.devices.map(d => `<div class="hm-item"><i class="hm-dot ${d.online ? 'on' : ''}"></i><div class="g"><b>${esc(d.name)}</b><small>${esc(d.platform || '')} · ${d.online ? 'online' : 'seen ' + ago(d.seen)}${d.member ? ' · ' + esc(d.member.name) + ' (' + d.member.role + ')' : ''}</small></div>${/\(server\)$/.test(d.name) ? '' : `<button class="link-btn danger" data-revoke="${esc(d.id)}">Remove</button>`}</div>`).join('') || '<div class="note">None yet.</div>'}</div>
        <div class="note">On a NAS or a Linux box instead? Run <code>node server/index.js</code> from the Nexus folder (see server/README.md).</div>`;
    } else if (role === 'client' && s.client) {
      body += `<div class="hm-item"><i class="hm-dot ${s.client.ok !== false ? 'on' : ''}"></i><div class="g"><b>${esc(s.serverName || 'Home server')}</b><small>${esc(s.client.address)} · ${s.client.ok === false ? 'can\'t reach it right now' : 'connected'}</small></div><button class="link-btn danger" data-hm="leave">Unpair</button></div>`;
    } else if (role === 'client') {
      body += `<div class="hm-form"><div class="row"><button class="ghost-btn" data-hm="discover">Find home servers</button><span class="note">Looks on your network (a few seconds).</span></div>
        <div id="hmFound"></div>
        <div class="row"><input id="hmAddr" placeholder="Address, like 192.168.1.20 (port 28280)" value="${esc(s.address)}"><input id="hmCode" placeholder="6-digit code" maxlength="7" style="max-width:140px"><button class="ghost-btn primary" data-hm="pair">Pair</button></div></div>`;
    }
    if (s.client) body += `<label class="check" style="margin-top:10px"><input type="checkbox" id="hmSync" ${s.sync ? 'checked' : ''}> <span><b>Keep my chats on the home server</b> <small class="note">Chats and Spaces sync with it (incognito chats never do).${s.syncState?.lastPull ? ' Last sync ' + ago(Math.max(s.syncState.lastPull, s.syncState.lastPush)) + '.' : ''}</small></span></label>`;
    return card('⌂ Home Server', body, `<span class="badge ${role !== 'off' ? 'ok' : ''}">${role === 'server' ? 'SERVER' : role === 'client' ? (s.client ? 'PAIRED' : 'NOT PAIRED') : 'OFF'}</span>`);
  }
  // ---------- shared models
  async function models() {
    if (!st.client) return card('◈ Shared models', needClient());
    const r = await api.home.models().catch(() => ({ models: [] })), stat = await api.home.status().catch(() => null);
    const q = stat?.models;
    return card('◈ Shared models', `<div class="note">The home server shares its Ollama and LM Studio models with every computer. Pick <b>Home Server (shared models)</b> as an agent's provider in Settings → Agents, with a model below. If the server is off, Nexus uses this computer's own Ollama / LM Studio with the same model.</div>
      ${q ? `<div class="hm-stats"><div><b>${q.queue.ollama.busy + q.queue.lmstudio.busy}</b><small>answering now</small></div><div><b>${q.queue.ollama.waiting + q.queue.lmstudio.waiting}</b><small>waiting their turn</small></div><div><b>${size(q.memory.used)}</b><small>of ${size(q.memory.total)} memory</small></div><div><b>${(q.load / Math.max(1, q.cpus) * 100).toFixed(0)}%</b><small>CPU load</small></div></div>` : ''}
      <div class="hm-list">${(r.models || []).map(m => `<div class="hm-item"><i class="hm-dot on"></i><div class="g"><b>${esc(m.id)}</b><small>${m.owned_by === 'ollama' ? 'Ollama' : 'LM Studio'} on the home server</small></div><button class="link-btn" data-copy="${esc(m.id)}">Copy name</button></div>`).join('') || '<div class="note">No models found. Start Ollama or LM Studio on the home server (and pull a model, like <code>ollama pull llama3.2</code>).</div>'}</div>`);
  }
  // ---------- always-on agents
  let editAgent = null;
  async function agents() {
    if (!st.client) return card('∞ Always-on agents', needClient());
    const r = await api.home.agents(); if (r.ok === false) return card('∞ Always-on agents', `<div class="note err">${esc(r.error)}</div>`);
    const trig = a => a.trigger.type === 'every' ? `every ${a.trigger.minutes} min` : a.trigger.type === 'daily' ? `daily at ${a.trigger.time}` : a.trigger.type === 'folder' ? `when ${a.trigger.folder} changes` : 'from a webhook';
    const e = editAgent;
    return card('∞ Always-on agents', `<div class="note">Agents that keep working on the home server, even while your other computers sleep. They only use your own API keys or local models, never the Nexus keys, and they write; they don't take actions.</div>
      <div class="row" style="margin:8px 0"><button class="ghost-btn primary" data-hm="newAgent">New always-on agent</button><button class="ghost-btn" data-hm="pause">${r.paused ? '▶ Resume all' : '⏸ Pause all'}</button>${r.paused ? '<span class="badge">PAUSED</span>' : ''}</div>
      ${e ? `<div class="hm-form card" style="margin:0 0 10px"><div class="row"><input id="agName" placeholder="Name, like Morning summary" value="${esc(e.name || '')}"></div>
        <textarea id="agPrompt" placeholder="What should it do? e.g. Summarize the news about AI in five bullets.">${esc(e.prompt || '')}</textarea>
        <div class="row"><select id="agTrig">${[['daily', 'Every day at…'], ['every', 'Every few minutes'], ['folder', 'When a folder changes'], ['webhook', 'From a webhook']].map(([k, t]) => `<option value="${k}" ${e.trigger?.type === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
          <input id="agTime" type="time" value="${esc(e.trigger?.time || '08:00')}" style="max-width:120px"><input id="agMin" type="number" min="5" max="1440" value="${e.trigger?.minutes || 60}" style="max-width:100px" title="minutes"><input id="agFolder" placeholder="Folder on the server" value="${esc(e.trigger?.folder || '')}"></div>
        <div class="row"><select id="agProv">${['home', 'openai', 'anthropic', 'gemini', 'openrouter', 'groq', 'mistral', 'deepseek', 'xai', 'ollama', 'lmstudio'].map(p => `<option value="${p}" ${(e.model?.provider || 'home') === p ? 'selected' : ''}>${p === 'home' ? 'Home Server models' : p}</option>`).join('')}</select><input id="agModel" placeholder="Model, like ollama/llama3.2" value="${esc(e.model?.model || '')}"></div>
        <label class="check"><input type="checkbox" id="agNotify" ${e.notify !== false ? 'checked' : ''}> Notify me with the result</label>
        <div class="row"><button class="ghost-btn primary" data-hm="saveAgent">Save</button><button class="ghost-btn" data-hm="cancelAgent">Cancel</button></div></div>` : ''}
      <div class="hm-list">${(r.agents || []).map(a => `<div class="hm-item"><i class="hm-dot ${a.on && !r.paused ? 'on' : ''}"></i><div class="g"><b>${esc(a.name)}</b><small>${esc(trig(a))} · ${esc(a.model.provider === 'home' ? 'Home Server' : a.model.provider)}${a.model.model ? ' · ' + esc(a.model.model) : ''}${a.last ? ' · last ran ' + ago(a.last.at) + (a.last.ok ? '' : ' (failed)') : ''}</small>${a.trigger.type === 'webhook' ? `<small>POST http://${esc(st.client.address)}${esc(a.hook)}</small>` : ''}</div>
        <button class="link-btn" data-agrun="${esc(a.id)}">Run now</button><button class="link-btn" data-agedit="${esc(a.id)}">Edit</button><button class="link-btn danger" data-agdel="${esc(a.id)}">Delete</button></div>`).join('') || '<div class="note">None yet.</div>'}</div>
      ${(r.log || []).length ? `<h4 style="margin:12px 0 6px">Activity</h4><div class="hm-log">${r.log.slice(0, 20).map(x => `<div class="${x.ok ? '' : 'bad'}"><b>${esc(x.name)}</b> · ${ago(x.at)} · ${esc(x.why)}\n${esc(String(x.text).slice(0, 600))}</div>`).join('')}</div>` : ''}`);
  }
  // ---------- backups
  let restoring = null;
  async function backups() {
    const b = st.backup, list = await api.home.backups().catch(() => ({ backups: [] }));
    return card('⛁ Backups', `<div class="note">Back up this computer's Nexus data (chats, Spaces, settings, memories; not your API keys) to the home server and/or a folder like Dropbox, iCloud Drive or Google Drive. With a backup password, backups are encrypted here before they leave this computer.</div>
      <div class="hm-form"><div class="hm-auto"><label class="hm-tick"><input type="checkbox" id="bkAuto" ${b.auto ? 'checked' : ''}><span>Back up automatically</span></label>
          <span class="hm-every">every <input id="bkHours" type="number" min="1" max="168" value="${b.hours || 24}"> hours · keep the last <input id="bkKeep" type="number" min="1" max="100" value="${b.keep || 10}"></span></div>
        <div class="row"><span class="note" style="flex:none">Also to a folder:</span><b style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis">${esc(b.folder || 'none')}</b><button class="ghost-btn" data-hm="folder">Choose…</button>${b.folder ? '<button class="link-btn" data-hm="nofolder">Remove</button>' : ''}</div>
        <div class="row"><input id="bkPass" type="password" placeholder="${b.password ? 'Backup password is set (type to change)' : 'Backup password (recommended)'}" autocomplete="new-password"><button class="ghost-btn" data-hm="savePass">Save password</button></div>
        <div class="row"><button class="ghost-btn primary" data-hm="backupNow">Back up now</button><span class="note">Last backup: ${ago(b.last)}</span></div></div>
      <h4 style="margin:12px 0 4px">Backups of this computer</h4>
      <div class="row"><input id="bkOpenPass" type="password" placeholder="Password for these backups (only if it's not the saved one)" autocomplete="off"></div>
      <div class="hm-list">${(list.backups || []).slice(0, 12).map(x => `<div class="hm-item"><div class="g"><b>${new Date(x.at).toLocaleString()}</b><small>${esc(x.where)} · ${size(x.bytes)}${x.chats ? ' · ' + x.chats + ' chats' : ''}</small></div><button class="link-btn" data-bkopen="${esc(x.id)}">Restore…</button></div>`).join('') || '<div class="note">None yet.</div>'}</div>
      ${restoring ? `<div class="card" style="margin-top:8px"><b>Restore from ${new Date(restoring.at).toLocaleString()}</b><div class="note">${restoring.files} files · ${restoring.chats.length} chats. Restore one chat, or everything (Nexus restarts).</div>
        <div class="hm-list" style="max-height:200px;overflow:auto">${restoring.chats.slice(0, 80).map(c => `<div class="hm-item"><div class="g"><b>${esc(c.title)}</b><small>${c.updated ? new Date(c.updated).toLocaleString() : ''}</small></div><button class="link-btn" data-bkchat="${esc(c.id)}">Restore this chat</button></div>`).join('')}</div>
        <div class="row"><button class="ghost-btn danger" data-hm="restoreAll">Restore everything</button><button class="ghost-btn" data-hm="closeRestore">Close</button></div></div>` : ''}`);
  }
  // ---------- family hub
  async function family() {
    if (!st.client) return card('❖ Family hub', needClient());
    const r = await api.home.family(); if (r.ok === false) return card('❖ Family hub', `<div class="note err">${esc(r.error)}</div>`);
    const f = r.family, lists = {}; for (const x of f.lists) (lists[x.list] = lists[x.list] || []).push(x);
    const item = (kind, x, extra = '') => `<div class="hm-item ${x.done ? 'done' : ''}">${'done' in x ? `<input type="checkbox" data-ftick="${kind}:${esc(x.id)}" ${x.done ? 'checked' : ''}>` : ''}<div class="g"><span>${esc(x.text)}</span><small>${esc(extra || x.by || '')}</small></div><button class="link-btn danger" data-fdel="${kind}:${esc(x.id)}">✕</button></div>`;
    const add = (kind, ph, extra = '') => `<div class="row"><input data-fnew="${kind}" placeholder="${ph}">${extra}<button class="ghost-btn" data-fadd="${kind}">Add</button></div>`;
    let screen = '';
    if (st.server) { const sc = await api.home.screen({}).catch(() => null); if (sc?.urls?.length) screen = `<div class="note">Family screen for a spare tablet: open <b>${esc(sc.urls[0])}</b> in its browser. <a href="#" data-hm="newScreen">New link</a></div>`; }
    return card('❖ Family hub', `<div class="note">Everyone on the home server shares these. Kids' agents, time and content are set by a parent below.</div>${screen}
      <div class="hm-grid hm-fam">
        <div><h5>ANNOUNCEMENTS</h5>${f.announcements.map(x => item('announcements', x)).join('')}${add('announcements', 'Tell everyone…')}</div>
        <div><h5>CALENDAR</h5>${f.events.map(x => item('events', x, [x.when, x.who].filter(Boolean).join(' · '))).join('')}${add('events', 'What', '<input data-fwhen placeholder="When" style="max-width:110px">')}</div>
        <div><h5>CHORES</h5>${f.chores.map(x => item('chores', x, `${x.who || 'anyone'} · ${x.points} pt · ${x.every}`)).join('')}${add('chores', 'Chore', '<input data-fwho placeholder="Who" style="max-width:90px">')}</div>
        <div><h5>LISTS</h5>${Object.entries(lists).map(([n, l]) => `<small class="note">${esc(n)}</small>${l.map(x => item('lists', x)).join('')}`).join('')}${add('lists', 'Item', '<input data-flist placeholder="List" value="Groceries" style="max-width:100px">')}</div>
        <div><h5>NOTES</h5>${f.notes.map(x => item('notes', x)).join('')}${add('notes', 'A note for everyone')}</div>
      </div>
      <h4 style="margin:14px 0 6px">Family members & parent controls</h4>
      ${r.parent ? '' : '<div class="note">Only a parent can change these.</div>'}
      <div class="note">Kid: pick the agents they can use (like flash, lyte), minutes a day (0 = no limit) and Kid-safe answers.</div><div class="hm-list">${f.members.map(m => `<div class="hm-item" style="flex-wrap:wrap" data-mem="${esc(m.id)}"><div class="g"><b>${esc(m.name)}</b><small>${esc(m.device)}${m.id === r.me ? ' · this computer' : ''}</small></div>
        <input data-m="name" value="${esc(m.name)}" style="max-width:120px" ${r.parent ? '' : 'disabled'}><select data-m="role" ${r.parent ? '' : 'disabled'}><option value="parent" ${m.role !== 'kid' ? 'selected' : ''}>Parent</option><option value="kid" ${m.role === 'kid' ? 'selected' : ''}>Kid</option></select>
        <label class="note" style="display:flex;align-items:center;gap:4px;flex:none">min/day<input data-m="minutes" type="number" min="0" max="1440" value="${m.minutes || 0}" title="Minutes a day (0 = no limit)" style="width:64px" ${r.parent ? '' : 'disabled'}></label><select data-m="content" ${r.parent ? '' : 'disabled'}><option value="standard">Standard</option><option value="kids" ${m.content === 'kids' ? 'selected' : ''}>Kid-safe</option></select>
        <input data-m="agents" placeholder="Agents (empty = all)" value="${esc((m.agents || []).join(', '))}" style="max-width:150px" ${r.parent ? '' : 'disabled'}>${r.parent ? `<button class="link-btn" data-msave="${esc(m.id)}">Save</button>` : ''}</div>`).join('')}</div>`);
  }
  // ---------- Home Supabase
  async function sb() {
    const s = st.sb, chk = s.anon && s.url ? await api.home.sbCheck().catch(() => null) : null;
    return card('⬡ Home Supabase', `<div class="note">Sync your chats through <b>your own</b> Supabase project instead of the Nexus cloud. 1) Make a free project at supabase.com. 2) Run <code>supabase/home-supabase.sql</code> (in the Nexus download) in its SQL Editor. 3) Paste the project URL and its anon key here. Signing in to your Nexus account still uses the Nexus cloud.</div>
      <div class="hm-form"><div class="row"><input id="sbUrl" placeholder="https://xxxx.supabase.co" value="${esc(s.url)}"><input id="sbAnon" type="password" placeholder="${s.anon ? 'anon key saved (type to change)' : 'anon / publishable key'}"><button class="ghost-btn" data-hm="sbSave">Save</button></div>
        ${chk ? (chk.ok ? `<div class="hm-msg">Connected · ${chk.chats} chats in your project${chk.upToDate ? '' : ' · run the newest home-supabase.sql'}</div>` : chk.missing?.length > 1 ? `<div class="hm-msg err">Your project doesn't have the Nexus tables yet. Run home-supabase.sql in its SQL Editor, then press Check again. Missing: ${chk.missing.join(', ')}</div>` : `<div class="hm-msg err">${esc(chk.error || 'Not set up yet: press Set up (first computer) or paste the home key from your other computer.')}</div>`) : ''}
        <div class="row"><button class="ghost-btn primary" data-hm="sbSetup">${s.key ? 'Set up again' : 'Set up (first computer)'}</button><input id="sbKey" type="password" placeholder="…or paste the home key from your other computer"><button class="ghost-btn" data-hm="sbJoin">Join</button><button class="ghost-btn" data-hm="sbCheck">Check my database</button></div>
        ${s.key ? `<div class="row"><button class="link-btn" data-hm="sbShowKey">Show the home key</button><span class="note" id="sbKeyOut"></span></div>
        <label class="check"><input type="checkbox" id="sbOn" ${s.on ? 'checked' : ''}> <span><b>Sync my chats with my Supabase project</b> <small class="note">${s.sync?.lastPull ? 'Last sync ' + ago(Math.max(s.sync.lastPull, s.sync.lastPush)) : 'Turning it on copies your chats there.'}</small></span></label>
        <div class="row"><button class="ghost-btn" data-hm="sbCopy">Copy all my chats there now</button><button class="link-btn danger" data-hm="sbWipe">Empty my project</button></div>` : ''}</div>`, '<span class="badge">BRING YOUR OWN</span>');
  }
  // ---------- smart home
  async function smart() {
    const s = st.smart || {};
    let devices = '';
    if (s.connected) { const r = await api.home.smartList({}).catch(e => ({ ok: false, error: e.message })); devices = r.ok === false ? `<div class="hm-msg err">${esc(r.error)}</div>` : `<div class="hm-list" style="max-height:240px;overflow:auto">${r.devices.slice(0, 60).map(d => `<div class="hm-item"><i class="hm-dot ${['on', 'open', 'unlocked', 'playing', 'home'].includes(d.state) ? 'on' : ''}"></i><div class="g"><b>${esc(d.name)}</b><small>${esc(d.id)} · ${esc(d.state)}${d.unit ? ' ' + esc(d.unit) : ''}</small></div></div>`).join('')}</div>`; }
    return card('☼ Smart home<span class="hm-beta">HIGH BETA</span>', `<div class="note">Connect Home Assistant and your agents can see and control your devices ("turn off the downstairs lights", "goodnight"). Locks, garage doors, gates and alarms always ask you first. In Home Assistant: your profile → Security → Long-lived access tokens → Create token.</div>
      <div class="hm-form"><div class="row"><input id="haUrl" placeholder="http://homeassistant.local:8123" value="${esc(s.url || '')}"><input id="haTok" type="password" placeholder="${s.token ? 'token saved (type to change)' : 'Long-lived access token'}"><button class="ghost-btn primary" data-hm="haSave">${s.connected ? 'Save' : 'Connect'}</button>${s.connected ? '<button class="link-btn danger" data-hm="haOff">Disconnect</button>' : ''}</div></div>${devices}`);
  }

  const RENDER = { server, models, agents, backups, family, sb, smart };
  async function draw() {
    if (!el) return; css();
    st = await api.home.state();
    let body; try { body = await RENDER[sec](); } catch (e) { body = card(SECTIONS.find(x => x[0] === sec)[2], `<div class="note err">${esc(e.message)}</div>`); }
    el.innerHTML = `<nav class="hm-nav">${SECTIONS.map(([k, i, t]) => `<button data-sec="${k}" class="${sec === k ? 'on' : ''}"><i>${i}</i>${t}</button>`).join('')}</nav>${msg}${body}`;
  }
  const v = id => el.querySelector('#' + id)?.value ?? '';
  function wire() {
    el.addEventListener('click', async e => {
      const t = e.target.closest('[data-sec],[data-role],[data-hm],[data-revoke],[data-copy],[data-agrun],[data-agedit],[data-agdel],[data-bkopen],[data-bkchat],[data-fadd],[data-fdel],[data-msave],[data-pickfound]'); if (!t) return;
      if (t.tagName === 'A') e.preventDefault();
      const d = t.dataset;
      if (d.sec) { sec = d.sec; say(''); editAgent = null; restoring = null; return draw(); }
      if (d.role) return act(() => api.home.role({ role: d.role }), d.role === 'server' ? 'This computer is now the home server. Press "Pair a computer" to add your others.' : d.role === 'client' ? '' : 'Home Server is off.');
      if (d.revoke) return act(() => api.home.revoke({ id: d.revoke }), 'Removed. That computer can\'t reach the home server any more.');
      if (d.copy) { navigator.clipboard?.writeText(d.copy); return act(async () => ({}), `Copied ${d.copy}`); }
      if (d.pickfound) { const a = el.querySelector('#hmAddr'); if (a) a.value = d.pickfound; el.querySelector('#hmCode')?.focus(); return; }
      if (d.agrun) return act(() => api.home.agentRun({ id: d.agrun }), r => r.entry?.ok ? 'It ran. The result is in Activity below.' : 'It ran but didn\'t finish: ' + (r.entry?.text || ''));
      if (d.agedit) { const r = await api.home.agents(); editAgent = (r.agents || []).find(a => a.id === d.agedit) || null; return draw(); }
      if (d.agdel) return act(() => api.home.agentDelete({ id: d.agdel }), 'Deleted.');
      if (d.bkopen) { const pw = v('bkOpenPass'); restoring = null; const r = await act(() => api.home.restore({ id: d.bkopen, password: pw })); if (r?.ok) { restoring = { ...r, id: d.bkopen, password: pw }; draw(); } return; }
      if (d.bkchat) return act(() => api.home.restore({ id: restoring.id, password: restoring.password, chat: d.bkchat }), r => `Restored "${r.restored}".`);
      if (d.fadd) { const kind = d.fadd, text = el.querySelector(`[data-fnew="${kind}"]`)?.value.trim(); if (!text) return; const item = { text, ...(kind === 'events' ? { when: el.querySelector('[data-fwhen]')?.value || '' } : {}), ...(kind === 'chores' ? { who: el.querySelector('[data-fwho]')?.value || '' } : {}), ...(kind === 'lists' ? { list: el.querySelector('[data-flist]')?.value || 'Groceries' } : {}) }; return act(() => api.home.familyOp({ kind, op: 'add', item })); }
      if (d.fdel) { const [kind, id] = d.fdel.split(':'); return act(() => api.home.familyOp({ kind, op: 'remove', item: { id } })); }
      if (d.msave) { const row = el.querySelector(`[data-mem="${CSS.escape(d.msave)}"]`), g = k => row.querySelector(`[data-m="${k}"]`).value; return act(() => api.home.member({ id: d.msave, member: { name: g('name'), role: g('role'), minutes: +g('minutes') || 0, content: g('content'), agents: g('agents').split(',').map(x => x.trim().toLowerCase()).filter(Boolean) } }), 'Saved.'); }
      switch (d.hm) {
        case 'code': return act(() => api.home.code({}));
        case 'rename': return act(() => api.home.rename({ name: v('hmName') }), 'Renamed.');
        case 'discover': { t.disabled = true; t.textContent = 'Looking…'; const r = await api.home.discover({}); const box = el.querySelector('#hmFound'); if (box) box.innerHTML = (r.servers || []).length ? `<div class="hm-list">${r.servers.map(x => `<div class="hm-item"><i class="hm-dot on"></i><div class="g"><b>${esc(x.name)}</b><small>${esc(x.address)}</small></div><button class="link-btn" data-pickfound="${esc(x.address)}">Use this</button></div>`).join('')}</div>` : '<div class="note">None found. Type the server\'s address instead (it\'s shown on the server under Home Server).</div>'; t.disabled = false; t.textContent = 'Find home servers'; return; }
        case 'pair': return act(() => api.home.pair({ address: v('hmAddr'), code: v('hmCode') }), r => `Paired with ${r.server?.name || 'the home server'}.`);
        case 'leave': if (confirm('Unpair from the home server? Your chats stay on this computer.')) return act(() => api.home.leave({}), 'Unpaired.'); return;
        case 'newAgent': editAgent = { trigger: { type: 'daily', time: '08:00', minutes: 60 }, model: { provider: 'home' }, notify: true }; return draw();
        case 'cancelAgent': editAgent = null; return draw();
        case 'saveAgent': { const a = { id: editAgent.id, name: v('agName'), prompt: v('agPrompt'), trigger: { type: v('agTrig'), time: v('agTime'), minutes: +v('agMin'), folder: v('agFolder') }, model: { provider: v('agProv'), model: v('agModel') }, notify: el.querySelector('#agNotify').checked, on: true }; const r = await act(() => api.home.agentSave(a), 'Saved. It runs on the home server.'); if (r?.ok) { editAgent = null; draw(); } return; }
        case 'pause': { const r = await api.home.agents(); return act(() => api.home.agentsPause({ paused: !r.paused })); }
        case 'folder': { const r = await api.home.pickFolder(); if (r.ok) return act(() => api.home.backupSet({ folder: r.folder }), 'Backups will also go to that folder.'); return; }
        case 'nofolder': return act(() => api.home.backupSet({ folder: '' }));
        case 'savePass': return act(() => api.home.backupSet({ password: v('bkPass') }), v('bkPass') ? 'Backup password saved (in the Keychain). Keep it somewhere safe: without it, backups can\'t be opened.' : 'Backup password removed: new backups aren\'t encrypted.');
        case 'backupNow': t.disabled = true; t.textContent = 'Backing up…'; return act(() => api.home.backupNow({}), r => `Backed up ${r.chats} chats (${size(r.bytes)}${r.encrypted ? ', encrypted' : ''}) to ${r.to.join(' and ')}.`);
        case 'restoreAll': if (!confirm('Restore everything from this backup? This replaces this computer\'s Nexus data with the backup, then restarts Nexus.')) return; { const r = await act(() => api.home.restore({ id: restoring.id, password: restoring.password, all: true })); if (r?.restart) api.home.restart({}); } return;
        case 'closeRestore': restoring = null; return draw();
        case 'newScreen': return act(() => api.home.screen({ rotate: true }), 'New family screen link made (the old one stops working).');
        case 'sbSave': return act(() => api.home.sbSave({ url: v('sbUrl'), anon: v('sbAnon') }), 'Saved.');
        case 'sbSetup': if (st.sb.key && !confirm('Set up again? This keeps the same home key if this project already has it.')) return; return act(() => api.home.sbSetup({}), r => r.joined ? 'Joined your project.' : 'Your project is set up. Turn on sync below.');
        case 'sbJoin': return act(() => api.home.sbSetup({ key: v('sbKey') }), 'Joined your project with that home key.');
        case 'sbCheck': return act(() => api.home.sbCheck({}), r => r.ok ? `Your database is ready (${r.chats} chats).` : (r.error || 'Not ready yet.'));
        case 'sbShowKey': { const r = await api.home.sbKey({}); const o = el.querySelector('#sbKeyOut'); if (o) o.textContent = r.key; return; }
        case 'sbCopy': return act(() => api.home.sbCopyNow({}), r => `Copied ${r.n} chats to your project.`);
        case 'sbWipe': if (confirm('Delete every chat in your Supabase project? The chats on this computer stay.')) return act(() => api.home.sbWipe({}), r => `Emptied (${r.n} rows).`); return;
        case 'haSave': return act(() => api.home.smartSave({ url: v('haUrl'), token: v('haTok') }), 'Connected to Home Assistant.');
        case 'haOff': return act(() => api.home.smartOff({}), 'Disconnected.');
      }
    });
    el.addEventListener('change', e => {
      const t = e.target;
      if (t.id === 'hmSync') return act(() => api.home.sync({ on: t.checked }));
      if (t.id === 'sbOn') return act(() => api.home.sbSync({ on: t.checked }), t.checked ? 'Syncing with your Supabase project.' : 'Stopped syncing with your Supabase project.');
      if (t.id === 'bkAuto' || t.id === 'bkHours' || t.id === 'bkKeep') return act(() => api.home.backupSet({ auto: el.querySelector('#bkAuto').checked, hours: +v('bkHours'), keep: +v('bkKeep') }));
      const tick = t.dataset.ftick; if (tick) { const [kind, id] = tick.split(':'); return act(() => api.home.familyOp({ kind, op: 'update', item: { id, done: t.checked } })); }
    });
  }
  window.NexusHome = {
    render(target, section) { if (el !== target) { el = target; wire(); } if (section) sec = section; draw(); },
    open(section) { sec = section || sec; }
  };
  api.home?.onChanged?.(() => { if (el && !el.hidden && el.offsetParent) draw(); });
})();
