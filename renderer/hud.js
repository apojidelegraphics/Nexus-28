window.nxCopy = window.nxCopy || (t => Promise.resolve(window.nexus?.copyText ? window.nexus.copyText(t) : navigator.clipboard.writeText(t)));   // 3.13: copy that works in the app (and in N28C)
// Nexus chat HUD: history sidebar, agent dropdown, agent chat with live status, voice, settings.
(async function () {
  const $ = id => document.getElementById(id);
  const { esc } = window.NexusMarkdown;
  const View = window.NexusView;
  const api = window.nexus;

  const boot = await api.init();
  let personas = boot.personas;
  const providers = boot.providers, catalog = boot.features || [];
  let legacyOpen = null;   // 4.0: null = open only while a classic model is picked; a click sets it either way (it used to be stuck open)
  const state = { settings: boot.settings, keys: boot.keys, hotkeys: boot.hotkeys, conv: boot.conv, cloud: boot.cloud, access: boot.access || {}, update: boot.update || {}, wake: boot.wake || {} };
  let current = null;            // in-flight request
  let histFilter = '';
  let spaceFilter = null;        // null = all chats
  let mission = boot.mission || null;
  const bgConfirms = [];         // approvals waiting from Routines / Missions
  let briefBanner = null;
  let groupLive = null, groupRun = null;   // huddle/debate in progress
  let routinesList = boot.routines || [];
  const VER = String(boot.version || '').split('.').slice(0, 2).join('.');
  const betaOn = k => { try { return flagOn(k); } catch { return !!boot.flags?.flags?.[k]?.on; } };   // 3.7 beta switches

  // 4.8.2 (Windows): drag Settings by its title bar in script; Windows ignored the drag region while the shop's
  // "Make your own" editor was open, so the window couldn't be moved
  if (window.nexusPlatform?.win) document.addEventListener('mousedown', e => {
    if (e.button !== 0 || !e.target.closest('.settings-head') || e.target.closest('button, input, select, textarea, a')) return;
    e.preventDefault(); let lx = e.screenX, ly = e.screenY;
    const move = ev => { const dx = ev.screenX - lx, dy = ev.screenY - ly; if (!dx && !dy) return; lx = ev.screenX; ly = ev.screenY; api.hudMove?.(dx, dy); };
    const up = () => { removeEventListener('mousemove', move); removeEventListener('mouseup', up); };
    addEventListener('mousemove', move); addEventListener('mouseup', up);
  });
  const persona = id => personas.find(p => p.id === id) || personas[0];
  const active = () => persona(state.settings.activePersona);

  const orbSkinOf = p => window.NexusOrb.skinFor(p, state.settings || boot.settings, !!boot.flags?.flags?.orb_skins?.on);   // 4.8.0 signature orbs
  const orb = window.NexusOrb.create($('orb'), { color: active().color, skin: window.NexusOrb.skinFor(active(), boot.settings, !!boot.flags?.flags?.orb_skins?.on), detail: window.NexusOrb.detailOn(boot.settings) });
  const speaker = window.NexusVoice.createSpeaker(api, { onLevel: v => orb.setLevel(v), getSettings: () => state.settings });
  // 4.8.3: while Nexus talks, a small bar lets you pause, resume or stop it (Alt+Shift+P anywhere does the same)
  { const bar = document.createElement('div'); bar.className = 'speak-ctl'; bar.hidden = true; bar.setAttribute('role', 'status'); bar.setAttribute('aria-live', 'polite');
    bar.innerHTML = '<i></i><span>Speaking</span><button data-sp="toggle" title="Pause (Alt+Shift+P)">Pause</button><button data-sp="stop" title="Stop">Stop</button>';
    document.body.appendChild(bar);
    bar.addEventListener('click', e => { const b = e.target.closest('[data-sp]'); if (!b) return; if (b.dataset.sp === 'stop') speaker.stop(); else speaker.toggle(); });
    speaker.onState?.(({ speaking, paused }) => { bar.hidden = !speaking; bar.classList.toggle('paused', paused); bar.querySelector('span').textContent = paused ? 'Paused' : 'Speaking'; bar.querySelector('[data-sp="toggle"]').textContent = paused ? 'Resume' : 'Pause'; }); }
  const reader = View.createReader(speaker, { readAlongOn: () => state.settings.voice.readAlong !== false });
  const vstate = { get settings() { return state.settings; }, get keys() { return state.keys; }, helperBuilt: boot.helper.built };
  const capture = window.NexusVoice.createCapture(api, {
    getState: () => vstate,
    onPartial: t => { $('input').value = t; autosize(); },
    onLevel: v => orb.setLevel(v)
  });

  // ---------- Status, theme, agent chrome
  function applyTheme() { window.NexusTheme.apply(state.settings); }
  // v3.2: an OFFLINE chip next to the status line, saying which model on this Mac answers meanwhile
  async function paintNet(force) {
    const st = force || await api.net?.state?.().catch(() => null); if (!st) return;
    let chip = $('netChip');
    if (!st.offline) { chip?.remove(); return; }
    if (!chip) { chip = document.createElement('span'); chip.id = 'netChip'; chip.className = 'net-chip'; $('statusLine')?.after(chip); }
    const l = st.local;
    chip.textContent = 'OFFLINE';
    chip.title = st.fallback && l ? `No internet. Chats use ${l.provider === 'apple' ? "Apple's on-device model" : l.model + ' (' + l.provider + ')'} on this Mac until you're back online. Axiom needs the internet.` : 'No internet. Set up a model on this Mac (Settings → Providers) to keep chatting offline.';
    chip.classList.toggle('has-local', !!(st.fallback && l));
  }
  api.net?.onChange?.(() => paintNet()); setTimeout(paintNet, 1200);
  function setTopStatus(text, kind) {
    const el = $('statusLine');
    el.className = 'status' + (kind ? ' ' + kind : '');
    el.querySelector('span').textContent = text;
  }
  function binding(p) {
    const b = (state.settings.bindings[p.id]?.provider ? state.settings.bindings[p.id] : null) || (p.legacy ? state.settings.legacyBinding : null) || {};
    const prov = providers[b.provider];
    return { provider: b.provider, providerLabel: prov ? prov.label.replace(/ \(.*\)/, '') : '—', model: b.model || prov?.defaultModel || 'unset', noTools: !!prov?.noTools };
  }
  function webAvailable(p) {
    const w = state.settings.web;
    return w.enabled !== false && (p.agentic || w.chatAgents) && !binding(p).noTools;
  }
  function refreshAgent() {
    const p = active(), b = binding(p);
    $('abDot').style.color = p.color; $('abDot').style.background = p.color;
    $('abName').textContent = p.handle.toUpperCase();
    $('abName').style.cssText = p.gradient ? `background:linear-gradient(90deg,${p.gradient[0]},${p.gradient[1]});-webkit-background-clip:text;background-clip:text;color:transparent` : `color:${p.color}`;   // 4.4.0 Solis gold
    $('abModel').textContent = b.model;
    $('orbLabel').textContent = p.handle.toUpperCase() + (p.agentic ? ' · AGENT' : '');
    $('orbLabel').style.cssText = $('abName').style.cssText;
    paintLattice();
    orb.setColor(p.color);
    // Axiom wears the Overlord skin while it's active (your own skin comes back when you switch away)
    orb.setSkin(p.apex ? 'crucible' : orbSkinOf(p)); orb.setDetail(window.NexusOrb.detailOn(state.settings));
    $('omniToggle').classList.toggle('on', !!state.settings.omnibrief);
    const web = webAvailable(p);
    $('webChip').classList.toggle('on', web);
    $('webChip').title = web ? `Web search is on for ${p.handle} (${boot.searchProviders[state.settings.web.provider]?.label || ''})` : p.agentic ? 'Web search is off — click to set up' : `${p.handle} is chat-only; web search is Paragon's (click to change)`;
    const a = state.access[p.id];
    const hint = !a ? '' : p.apex ? apexHint(a) : a.mode === 'free' ? (a.unlocked ? 'Free Nexus key · unlimited (redeemed)' : a.limit ? `Free Nexus key · ${Math.max(0, a.limit - a.used)} of ${a.limit} ${a.tierLabel} chats left` : 'Free Nexus key · unlimited')
      : a.mode === 'premium' ? (a.limit ? `Nexus key · ${Math.max(0, a.limit - a.used)} of ${a.limit} ${p.name} tasks left today` : `Nexus key · ${p.name} on your plan`)   // 3.11
      : a.mode === 'blocked' ? (a.tier === 'ultra' ? (a.limit ? `All ${a.limit} Paragon tasks used today · add your own key` : 'Ultra tier · comes with Pro and Max plans, or add your own key') : 'Free chats used up · redeem an order or add a key') : '';
    $('composerHint').textContent = hint || (p.agentic ? 'Paragon can use connectors' : p.legacy ? 'Classic model · chat only' : 'Chat-only agent');
    $('composerHint').classList.toggle('warn', a?.mode === 'blocked');
    $('featChip').textContent = `@ ${(p.features || []).length} FEATURES`;
    paintThreatChip(p);
    $('featChip').title = (p.features || []).length ? `${p.handle}: ` + p.features.map(f => '@' + f).join(' ') : `${p.handle} has no features`;
  }
  // v2.4 Apex (Axiom, BETA): weekly minutes from Supabase, very high AI use
  const mins = n => n == null ? '∞' : (Math.round(n * 10) / 10).toString().replace(/\.0$/, '');
  function apexHint(a) {
    const m = a.apex;
    if (a.mode === 'blocked') return 'Apex · BETA · needs your own Claude, OpenRouter or ChatGPT key';
    if (!m) return 'Apex · BETA · very high AI use';
    return m.unlimited ? 'Apex · BETA · unlimited for you · very high AI use' : m.exhausted ? `Apex · BETA · this week's ${m.limit} minutes are used up` : `Apex · BETA · ${mins(m.left)} of ${m.limit} min left this week · very high AI use`;
  }
  // v2.5: Axiom's Threat Board, next to the composer while Axiom is active
  let threatSum = null;
  async function paintThreatChip(p = active()) {
    const chip = $('threatChip'); if (!chip) return;
    if (!p?.apex) { chip.hidden = true; return; }
    if (!threatSum) { try { threatSum = (await api.axiom.state()).summary || { red: 0, amber: 0 }; } catch { threatSum = { red: 0, amber: 0 }; } }
    chip.hidden = false; chip.classList.toggle('red', threatSum.red > 0);
    chip.textContent = threatSum.red || threatSum.amber ? `▲ ${threatSum.red ? threatSum.red + ' RED' : ''}${threatSum.red && threatSum.amber ? ' · ' : ''}${threatSum.amber ? threatSum.amber + ' AMBER' : ''}` : '▲ CLEAR';
    chip.title = 'Threat Board (Settings → Axiom)';
  }
  $('threatChip')?.addEventListener('click', () => settings.open('axiom', 'axThreats'));
  api.axiom?.onChange?.(st => { threatSum = st.summary || null; paintThreatChip(); });
  function accessLabel(p) {
    const a = state.access[p.id];
    if (!a) return '';
    if (a.mode === 'premium') return a.limit ? `${Math.max(0, a.limit - a.used)} of ${a.limit} on your plan` : 'on your plan';   // 3.11 the Paragon & Axiom key
    if (p.apex) return a.mode === 'blocked' ? 'needs your key' : a.apex?.unlimited ? '∞ minutes' : a.apex ? `${mins(a.apex.left)} min left` : 'apex';
    if (a.mode === 'own') return 'your key';
    if (a.mode === 'local') return 'local';
    if (a.mode === 'blocked') return a.tier === 'ultra' ? (a.limit ? `${a.used}/${a.limit} today` : 'needs your key') : a.limit ? `${a.used}/${a.limit} used` : 'no key';
    if (a.unlocked) return '∞ unlocked';
    return a.limit ? `${Math.max(0, a.limit - a.used)} of ${a.limit} free left` : '∞ free';
  }
  // Small ring: free-key chats left (full = all left). Unlimited/own key = full ring, blocked = empty.
  function usageRing(p) {
    const a = state.access[p.id]; if (!a) return '';
    const frac = a.mode === 'blocked' ? 0 : a.apex && !a.apex.unlimited && a.apex.limit ? Math.max(0, a.apex.left) / a.apex.limit : a.mode === 'free' && a.limit && !a.unlocked ? Math.max(0, a.limit - a.used) / a.limit : 1;
    return View.ring(frac, { color: frac === 0 ? '#ff6b6b' : frac < .25 ? '#ffd36b' : p.color, size: 14, title: accessLabel(p) });
  }
  function tierBadge(p) {
    const a = state.access[p.id]; if (!a) return '';
    return `<span class="tier-badge t-${a.tier}">${esc(a.tierLabel.toUpperCase())}</span>${p.beta ? '<span class="tier-badge t-beta">BETA</span>' : ''}`;
  }
  function agentRow(p, key) {
    const b = binding(p);
    return `<div class="am-item ${p.id === state.settings.activePersona ? 'sel' : ''}" data-id="${p.id}">
      <i style="color:${p.color};background:${p.color}"></i>
      <span class="am-name" style="color:${p.color}">${esc(p.name)}${p.isNew ? '<span class="am-new">NEW</span>' : ''}</span>
      <span class="am-sub">${usageRing(p)}${esc(accessLabel(p))} · ${esc(b.model)} · ${(p.features || []).length} features</span>
      <span class="am-key">${tierBadge(p)}${p.agentic ? `<span class="am-badge" style="color:${p.color}">AGENT</span>` : ''}${key || ''}</span>
    </div>`;
  }
  function renderAgentMenu() {
    // 4.5.0: a classic model the Apoji Team moved above the last agent (Apoji Admin → Menu order) shows with the agents
    const lastCore = personas.reduce((m, p, i) => !p.legacy && !p.beta ? i : m, -1);
    const beta = personas.filter(p => p.beta && !p.legacy), core = personas.filter((p, i) => (!p.legacy && !p.beta) || (p.legacy && i < lastCore)), legacy = personas.filter((p, i) => p.legacy && i >= lastCore);
    const legacyActive = active().legacy;
    const open = legacyOpen == null ? legacyActive : legacyOpen;
    $('agentMenu').innerHTML = (beta.length ? `<div class="am-section beta">BETA AGENTS</div>${beta.map(p => agentRow(p, '')).join('')}<div class="am-section">AGENTS</div>` : '') +
      core.map((p, i) => agentRow(p, `⌘${i + 1}`)).join('') +
      (legacy.length ? `<div class="am-legacy-toggle ${open ? 'open' : ''}" data-legacy><span>CLASSIC MODELS</span><small>${legacy.length}</small><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></div>
        <div class="am-legacy" ${open ? '' : 'hidden'}>${legacy.map(p => agentRow(p, '')).join('')}</div>` : '') +
      '<div class="am-foot" data-config>Configure models…</div>';
  }
  $('agentBtn').addEventListener('click', e => { e.stopPropagation(); renderAgentMenu(); $('agentMenu').hidden = !$('agentMenu').hidden; });
  $('agentMenu').addEventListener('click', e => {
    if (e.target.closest('[data-config]')) { $('agentMenu').hidden = true; return settings.open('personas'); }
    if (e.target.closest('[data-legacy]')) { legacyOpen = !(legacyOpen == null ? active().legacy : legacyOpen); e.stopPropagation(); return renderAgentMenu(); }
    const it = e.target.closest('.am-item'); if (!it) return;
    setActive(it.dataset.id); $('agentMenu').hidden = true; $('input').focus();
  });
  document.addEventListener('click', e => { if (!e.target.closest('#agentPicker')) $('agentMenu').hidden = true; });
  async function setActive(id) {
    if (id === state.settings.activePersona) return;
    const np = personas.find(x => x.id === id);
    if (np?.apex) apexWarning(np);
    state.settings = (await api.setSettings({ activePersona: id })).settings;
    refreshAgent(); orb.pulse(.5);
  }

  // ---------- History sidebar
  function groupOf(ts) {
    if (!(ts > 0)) return 'OLDER';                    // chats saved without a date (very old versions) said "December 1969"
    const d = new Date(ts), now = new Date();
    const day = 86400000, startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    if (ts >= startToday) return 'TODAY';
    if (ts >= startToday - day) return 'YESTERDAY';
    if (ts >= startToday - 7 * day) return 'PREVIOUS 7 DAYS';
    return d.toLocaleString('en-US', { month: 'long', year: 'numeric' }).toUpperCase();
  }
  // v2.10: chats something is answering right now (phone, routines, missions, Shared Spaces) show typing dots
  let busy = new Set();
  api.conv.busy?.().then(l => { busy = new Set(l || []); if (state.conv?.summary) renderHistory(); });
  api.conv.onBusy?.(l => { busy = new Set(l || []); if (state.conv?.summary) renderHistory(); });
  function renderHistory() {
    const spaces = state.conv.summary.spaces || [];
    const spaceOf = id => spaces.find(x => x.id === id);
    const list = state.conv.summary.list.filter(c => (!histFilter || c.title.toLowerCase().includes(histFilter)) && (!spaceFilter || c.spaceId === spaceFilter))
      .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));   // pinned chats first (stable, so the rest stays newest-first)
    const activeId = state.conv.active?.id;
    let html = '', lastGroup = '';
    for (const c of list) {
      const g = c.pinned ? '📌 PINNED' : groupOf(c.updated);
      if (g !== lastGroup) { html += `<div class="hist-group">${g}</div>`; lastGroup = g; }
      const dots = c.personas.slice(0, 4).map(id => `<i style="color:${persona(id).color};background:${persona(id).color}"></i>`).join('');
      const sp = !spaceFilter && c.spaceId ? spaceOf(c.spaceId) : null;
      html += `<div class="conv ${c.id === activeId ? 'active' : ''}" data-id="${c.id}" title="${esc(c.title)}${sp ? ' · ' + esc(sp.name) : ''}" draggable="true">
        <span class="c-title">${sp ? `<i class="c-space" style="background:${sp.color}"></i>` : ''}${esc(c.title)}</span>
        <span class="c-meta">${busy.has(c.id) ? '<span class="c-typing" title="Answering…"><b></b><b></b><b></b></span>' : ''}${dots}<span>${c.count} msg</span></span>
        <button class="c-pin ${c.pinned ? 'on' : ''}" data-pin title="${c.pinned ? 'Unpin' : 'Pin to top'}">📌</button>
        <button class="c-del" data-del title="Delete chat"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      </div>`;
    }
    $('history').innerHTML = html || `<div class="hist-empty">${histFilter ? 'No matching chats.' : spaceFilter ? 'No chats in this space yet. Start one, or drag chats here.' : 'Your chats will appear here.'}</div>`;
    renderSpaces();
  }

  // ---------- Spaces (chat folders)
  const SPACE_COLORS = ['#3dffa0', '#5ce1ff', '#c3a6ff', '#ffd36b', '#ff8fa3', '#8affc1', '#ffb38a', '#9ad0ff'];
  function renderSpaces() {
    const spaces = state.conv.summary.spaces || [];
    if (spaceFilter && !spaces.some(x => x.id === spaceFilter)) spaceFilter = null;
    const count = id => state.conv.summary.list.filter(c => c.spaceId === id).length;
    $('spaces').innerHTML = `<button class="sp-chip ${!spaceFilter ? 'sel' : ''}" data-space="">ALL</button>` +
      spaces.map(x => `<button class="sp-chip ${spaceFilter === x.id ? 'sel' : ''}" data-space="${esc(x.id)}" title="${esc(x.name)} · ${count(x.id)} chats${x.agent ? ' · starts with ' + esc(persona(x.agent).handle) : ''} · right-click to edit">
        <i style="background:${x.color};color:${x.color}"></i>${esc(x.name)}</button>`).join('') +
      `<button class="sp-chip add" data-addspace title="New space">＋</button>`;
  }
  $('spaces').addEventListener('click', async e => {
    if (e.target.closest('[data-addspace]')) {
      const sp = await api.spaces.add({ name: 'New space' });
      spaceFilter = sp.id; return openSpaceEditor(sp.id);
    }
    const b = e.target.closest('[data-space]'); if (!b) return;
    spaceFilter = b.dataset.space || null;
    renderHistory(); paintSpaceLive();
  });
  $('spaces').addEventListener('contextmenu', e => { const b = e.target.closest('[data-space]'); if (b?.dataset.space) { e.preventDefault(); openSpaceEditor(b.dataset.space); } });
  $('spaces').addEventListener('dblclick', e => { const b = e.target.closest('[data-space]'); if (b?.dataset.space) openSpaceEditor(b.dataset.space); });
  // Drag a chat onto a space (or ALL to take it out).
  $('history').addEventListener('dragstart', e => { const row = e.target.closest('.conv'); if (row) { e.dataTransfer.setData('nexus/conv', row.dataset.id); e.dataTransfer.effectAllowed = 'move'; } });
  $('spaces').addEventListener('dragover', e => { if (e.dataTransfer.types.includes('nexus/conv') && e.target.closest('[data-space]')) { e.preventDefault(); e.target.closest('[data-space]').classList.add('drop'); } });
  $('spaces').addEventListener('dragleave', e => e.target.closest?.('[data-space]')?.classList.remove('drop'));
  $('spaces').addEventListener('drop', async e => {
    const b = e.target.closest('[data-space]'); const id = e.dataTransfer.getData('nexus/conv');
    if (!b || !id) return;
    e.preventDefault(); b.classList.remove('drop');
    await api.conv.move(id, b.dataset.space || null);
  });
  function openSpaceEditor(id) {
    const sp = (state.conv.summary.spaces || []).find(x => x.id === id); if (!sp) return;
    document.querySelectorAll('.space-editor').forEach(n => n.remove());
    const ed = document.createElement('div');
    ed.className = 'space-editor';
    const core = personas.filter(p => !p.legacy);
    ed.innerHTML = `<div class="se-head">EDIT SPACE</div>
      <input class="se-name" value="${esc(sp.name)}" maxlength="32" spellcheck="false">
      <div class="se-colors">${SPACE_COLORS.map(c => `<button data-color="${c}" class="${c === sp.color ? 'sel' : ''}" style="background:${c}"></button>`).join('')}</div>
      <label class="se-row">New chats start with <select class="se-agent"><option value="">current agent</option>${core.map(p => `<option value="${p.id}" ${sp.agent === p.id ? 'selected' : ''}>${esc(p.handle)}</option>`).join('')}</select></label>
      <div class="se-note">${(sp.links || []).length ? `${sp.links.length} chat${sp.links.length === 1 ? '' : 's'} pinned to this space` : 'Tip: ⇧-click a linked chat\'s pin to pin it to the whole space.'}</div>
      <button class="se-project">📁 ${sp.project && sp.project.on !== false ? 'Open project' : 'Make it a project…'}</button>
      <div class="se-actions"><button class="se-del">Delete space</button><button class="se-done">Done</button></div>`;
    $('spaces').after(ed);
    ed.style.top = ($('spaces').offsetTop + $('spaces').offsetHeight + 4) + 'px';
    setTimeout(() => document.addEventListener('mousedown', function off(e) { if (!ed.contains(e.target) && !e.target.closest('.sp-chip')) { ed.remove(); document.removeEventListener('mousedown', off); } }), 0);
    const nameIn = ed.querySelector('.se-name');
    nameIn.focus(); nameIn.select();
    const save = patch => api.spaces.update(id, patch);
    nameIn.addEventListener('change', () => save({ name: nameIn.value }));
    nameIn.addEventListener('keydown', e => { if (e.key === 'Enter') { save({ name: nameIn.value }); ed.remove(); } if (e.key === 'Escape') { e.stopPropagation(); ed.remove(); } });
    ed.querySelector('.se-colors').addEventListener('click', e => { const c = e.target.closest('[data-color]'); if (!c) return; ed.querySelectorAll('.se-colors button').forEach(b => b.classList.toggle('sel', b === c)); save({ color: c.dataset.color }); });
    ed.querySelector('.se-agent').addEventListener('change', e => save({ agent: e.target.value }));
    ed.querySelector('.se-done').addEventListener('click', () => { save({ name: nameIn.value }); ed.remove(); });
    ed.querySelector('.se-project').addEventListener('click', () => { save({ name: nameIn.value }); ed.remove(); projectPanel.open(id); });
    ed.querySelector('.se-del').addEventListener('click', async e => {
      if (!e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = 'Chats stay. Sure?'; return; }
      await api.spaces.remove(id); spaceFilter = null; ed.remove();
    });
  }
  $('history').addEventListener('click', async e => {
    const row = e.target.closest('.conv'); if (!row) return;
    if (e.target.closest('[data-del]')) { await api.conv.remove(row.dataset.id); return; }
    if (e.target.closest('[data-pin]')) { await api.conv.pin(row.dataset.id, !e.target.closest('[data-pin]').classList.contains('on')); return; }
    if (current) stop();
    await api.conv.select(row.dataset.id);
  });
  $('histSearch').addEventListener('input', e => { histFilter = e.target.value.trim().toLowerCase(); renderHistory(); });
  $('btnNew').addEventListener('click', newChat);
  $('btnClearAll').addEventListener('click', async e => {
    const b = e.currentTarget;
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'SURE?'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'CLEAR ALL'; }, 3000); return; }
    delete b.dataset.sure; b.textContent = 'CLEAR ALL';
    await api.conv.clearAll();
  });
  // 4.0 Clean up chats: pick which empty, failed, duplicate and old chats to delete (pinned chats are never touched)
  $('btnCleanup')?.addEventListener('click', async () => {
    const r = await api.conv.cleanup(); const list = r.list || [];
    const WHY = { empty: 'Empty', failed: 'Only errors', duplicate: 'Duplicate', old: 'Old & short' };
    const box = document.createElement('div'); box.className = 'modal';
    box.innerHTML = `<div class="modal-box cu-box" style="width:min(520px,94%);gap:10px"><div class="modal-head"><b>Clean up chats</b><button class="icon-btn" data-x title="Close">✕</button></div>
      ${list.length ? `<p class="dim" style="margin:0">These look safe to delete. Untick any you want to keep. Pinned chats and chats in a Space that were used recently are left alone.</p>
      <div class="cu-groups">${Object.keys(WHY).map(k => { const g = list.filter(x => x.why === k); return g.length ? `<div class="cu-g"><label class="cu-gh"><input type="checkbox" data-all="${k}" checked> ${WHY[k]} <small>${g.length}</small></label>${g.map(c => `<label class="cu-row"><input type="checkbox" data-id="${esc(c.id)}" data-k="${k}" checked><span>${esc(c.title)}</span><small>${c.msgs} msg · ${c.updated ? new Date(c.updated).toLocaleDateString() : ''}</small></label>`).join('')}</div>` : ''; }).join('')}</div>
      <div class="row" style="justify-content:flex-end;gap:8px"><span class="dim" id="cuN" style="flex:1"></span><button class="ghost-btn" data-x>Cancel</button><button class="ghost-btn primary" data-go>Delete selected</button></div>` : '<p class="dim" style="margin:0">Your chats are already tidy: no empty, failed, duplicate or old chats.</p><div class="row" style="justify-content:flex-end"><button class="ghost-btn" data-x>Close</button></div>'}</div>`;
    document.body.appendChild(box);
    const count = () => { const n = box.querySelectorAll('[data-id]:checked').length; const el = box.querySelector('#cuN'); if (el) el.textContent = n + ' selected'; };
    count();
    box.addEventListener('change', e => { const a = e.target.closest('[data-all]'); if (a) box.querySelectorAll(`[data-k="${a.dataset.all}"]`).forEach(c => { c.checked = a.checked; }); count(); });
    box.addEventListener('click', async e => {
      if (e.target === box || e.target.closest('[data-x]')) return box.remove();
      if (e.target.closest('[data-go]')) { const ids = [...box.querySelectorAll('[data-id]:checked')].map(c => c.dataset.id); if (!ids.length) return box.remove(); const d = await api.conv.deleteMany(ids); box.remove(); setTopStatus(`DELETED ${d.deleted} CHAT${d.deleted === 1 ? '' : 'S'}`, 'live'); setTimeout(() => setTopStatus('STANDBY'), 2200); }
    });
  });
  async function newChat() {
    if (current) stop();
    reader.stop();
    await api.conv.create(spaceFilter);
    const sp = spaceFilter && (state.conv.summary.spaces || []).find(x => x.id === spaceFilter);
    if (sp?.agent) await setActive(sp.agent);
    $('input').focus();
  }
  api.conv.onChange(c => { state.conv = c; renderHistory(); renderFeed(); renderStaged(); if (!state.conv.active?.messages?.length) renderDaily(); });

  // ---------- Feed
  // 4.4.0 StoryLattice panel (Solis): the chat's creative notes at the top of the chat
  function paintLattice() { if (window.NexusLattice) window.NexusLattice.paint({ el: $('lattice'), conv: state.conv?.active, persona: active(), api, toast }); }
  function renderFeed() {
    paintLattice();
    const feed = $('feed');
    feed.querySelectorAll('.msg:not(.streaming)').forEach(n => n.remove());
    const conv = state.conv.active;
    let msgs = (conv?.messages || []).filter(m => !m.hidden);
    // 4.4.4: Redo writes the new answer in place of the old one (it used to stream in underneath it)
    if (current?.regen && current.convId === conv?.id && msgs.length && msgs[msgs.length - 1].role === 'assistant') msgs = msgs.slice(0, -1);
    $('empty').hidden = msgs.length > 0 || !!current;
    if (!$('empty').hidden && spaceFilter && Date.now() - (paintSpaceLive.at || 0) > 1500) { paintSpaceLive.at = Date.now(); paintSpaceLive(); }   // 4.3.0
    if (!msgs.length) $('greeting').textContent = greeting(conv?.id);
    const live = feed.querySelector('.msg.streaming');
    // 3.7: incognito and branched chats say so at the top
    feed.querySelector('.conv-note')?.remove();
    if (conv?.incognito || conv?.branchOf) {
      const note = document.createElement('div'); note.className = 'conv-note msg';
      note.innerHTML = conv.incognito ? '🕶 <b>Incognito</b> · not saved, not synced, and Nexus doesn\'t use or add to your memory. It\'s gone when you leave it.' : `↳ Branched from <button class="link-btn" data-openconv="${esc(conv.branchOf.id)}">${esc(conv.branchOf.title || 'another chat')}</button>`;
      note.querySelector('[data-openconv]')?.addEventListener('click', ev => api.conv.select(ev.target.dataset.openconv));
      feed.insertBefore(note, feed.firstChild);
    }
    // v3.0: the reply being written belongs to its own chat; don't show it on whichever chat you click to meanwhile
    if (live) live.hidden = !!current?.convId && current.convId !== conv?.id;
    const regenAgents = personas.filter(p => !p.legacy || p.id === active().id);
    let row = null;
    msgs.forEach((m, i) => {
      const last = i === msgs.length - 1 && m.role === 'assistant' && !current && !m.brief && conv?.kind !== 'mission' && !m.huddle && !m.debate;
      const el = View.message(m, { personas, api, reader, last, regenAgents, convId: conv?.id, onAsk: askFollowUp,
        onRegenerate: last ? id => regenerate(id) : null,
        onVersion: m.versions ? idx => api.conv.setVersion(conv.id, idx) : null,
        ...(m.ts && conv?.id && !conv.incognito ? { pinned: (conv.pins || []).includes(m.ts), onPin: on => api.conv.pinMessage(conv.id, m.ts, on) } : {}),
        ...(last ? { onCompare: btn => compareAnswers(conv, m, btn) } : {}),
        ...(m.role === 'user' && m.ts && conv?.kind !== 'mission' && !m.huddle && !m.debate ? { onEdit: (text, again) => editMine(conv, m, text, again), onDelete: () => deleteMine(conv, m) } : {}),
        // 3.13: 👍 / 👎 on every answer again (they only go to training when the answer was shared for training)
        ...(m.role === 'assistant' && m.ts && conv?.id && !m.error ? { onRate: v => { const train = m.trainRef && flagsState.training?.on; if (train) api.training.rate(m.trainRef, v); api.conv.patchWidget(conv.id, m.ts, 'rated', v); m.widget = { ...(m.widget || {}), rated: v }; setTopStatus(v > 0 ? (train ? 'THANKS · THAT HELPS TRAIN NEXUS' : 'THANKS') : 'THANKS · NOTED', 'live'); setTimeout(() => setTopStatus('STANDBY'), 1800); },
          ...(m.trainRef && flagsState.training?.on ? { onCorrect: () => correctAnswer(m) } : {}) } : {}),
        ...(m.role === 'assistant' && m.ts && conv?.id && !conv.incognito && betaOn('branch_chat') ? { onBranch: async () => { const r = await api.conv.branch(conv.id, m.ts); if (r?.ok === false) setTopStatus(r.error.toUpperCase(), 'err'); } } : {}) });
      // Huddle answers sit side by side.
      if (m.huddle?.role === 'take') {
        if (!row || row.dataset.h !== m.huddle.id) { row = document.createElement('div'); row.className = 'msg huddle-row'; row.dataset.h = m.huddle.id; feed.insertBefore(row, live); }
        row.appendChild(el); row.style.setProperty('--cols', Math.min(row.children.length, 4));
        return;
      }
      row = null;
      if (m.ts) el.dataset.ts = m.ts;
      feed.insertBefore(el, live);
    });
    if (groupLive) feed.insertBefore(groupLive, live);
    paintTopCards(conv, msgs);
    scrollDown(true);
    if (findState.open) runFind(false);
  }
  // ---------- 3.12: pinned messages and the chat summary sit at the top of the chat
  function paintTopCards(conv, msgs) {
    const feed = $('feed'); feed.querySelector('.top-cards')?.remove();
    const pins = (conv?.pins || []).map(ts => msgs.find(m => m.ts === ts)).filter(Boolean), sum = conv?.summary;
    if (!pins.length && !sum) return;
    const box = document.createElement('div'); box.className = 'top-cards msg';
    const strip = t => String(t || '').replace(/```[\s\S]*?```/g, '').replace(/[#*_`>]/g, '').replace(/\s+/g, ' ').trim();
    box.innerHTML = (sum ? `<div class="sum-card"><div class="row"><b>📝 Summary</b><small>${sum.upTo < (conv.messages || []).length ? `${(conv.messages || []).length - sum.upTo} newer messages since` : 'up to date'}</small><span style="flex:1"></span><button class="link-btn" data-sumredo>Update</button><button class="link-btn" data-sumclose>Remove</button></div><div class="sum-body">${window.NexusMarkdown.render(sum.text)}</div></div>` : '')
      + (pins.length ? `<div class="pin-bar"><b>📌 Pinned</b>${pins.map(m => `<button class="pin-chip" data-jump="${m.ts}" title="${esc(strip(m.content).slice(0, 300))}">${esc((m.role === 'user' ? 'You: ' : '') + strip(m.content).slice(0, 70))}${strip(m.content).length > 70 ? '…' : ''}</button>`).join('')}</div>` : '');
    box.addEventListener('click', async e => {
      const j = e.target.closest('[data-jump]'); if (j) { const el = feed.querySelector(`.msg[data-ts="${j.dataset.jump}"]`); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1400); } return; }
      if (e.target.closest('[data-sumclose]')) return api.conv.clearSummary(conv.id);
      if (e.target.closest('[data-sumredo]')) return summarizeChat(conv);
    });
    feed.insertBefore(box, feed.querySelector('.msg:not(.conv-note):not(.top-cards)') || feed.querySelector('.msg.streaming'));
  }
  async function summarizeChat(conv) {
    if (!conv?.id) return;
    setTopStatus('WRITING A SUMMARY…', 'live');
    const r = await api.conv.summarize(conv.id);
    setTopStatus(r.ok ? 'SUMMARY ADDED' : (r.error || 'COULD NOT SUMMARIZE').toUpperCase(), r.ok ? 'live' : 'err'); setTimeout(() => setTopStatus('STANDBY'), 2500);
  }
  // ---------- 3.12: find in this chat (⌘F)
  const findState = { open: false, q: '', hits: [], at: 0 };
  function openFind() {
    let bar = $('findBar');
    if (!bar) { bar = document.createElement('div'); bar.id = 'findBar'; bar.className = 'find-bar'; bar.innerHTML = '<input id="findQ" placeholder="Find in this chat" spellcheck="false"><span id="findN"></span><button class="icon-btn" id="findPrev" title="Previous (⇧Enter)">↑</button><button class="icon-btn" id="findNext" title="Next (Enter)">↓</button><button class="icon-btn" id="findX" title="Close (Esc)">✕</button>';
      const host = $('feed').parentElement; if (getComputedStyle(host).position === 'static') host.style.position = 'relative'; host.appendChild(bar);
      bar.querySelector('#findQ').addEventListener('input', e => { findState.q = e.target.value; runFind(true); });
      bar.querySelector('#findQ').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1); } if (e.key === 'Escape') { e.stopPropagation(); closeFind(); } });
      bar.addEventListener('click', e => { if (e.target.id === 'findPrev') step(-1); if (e.target.id === 'findNext') step(1); if (e.target.id === 'findX') closeFind(); }); }
    bar.hidden = false; findState.open = true; const q = bar.querySelector('#findQ'); q.focus(); q.select(); if (findState.q) runFind(true);
  }
  function clearMarks() { $('feed').querySelectorAll('mark.find-hit').forEach(mk => { const t = document.createTextNode(mk.textContent); mk.replaceWith(t); t.parentNode?.normalize(); }); }
  function runFind(jump) {
    clearMarks(); findState.hits = [];
    const q = findState.q.trim().toLowerCase(); const n = $('findN');
    if (!q) { if (n) n.textContent = ''; return; }
    const walker = document.createTreeWalker($('feed'), NodeFilter.SHOW_TEXT, { acceptNode: t => t.parentElement.closest('.msg .body, .msg.user, .sum-body') && !t.parentElement.closest('button, .msg-tools, svg') && t.nodeValue.toLowerCase().includes(q) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
    const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const t of nodes) { const txt = t.nodeValue, low = txt.toLowerCase(); let i = 0, last = 0; const frag = document.createDocumentFragment();
      while ((i = low.indexOf(q, last)) >= 0) { frag.append(txt.slice(last, i)); const mk = document.createElement('mark'); mk.className = 'find-hit'; mk.textContent = txt.slice(i, i + q.length); frag.append(mk); findState.hits.push(mk); last = i + q.length; }
      frag.append(txt.slice(last)); t.replaceWith(frag); }
    if (findState.at >= findState.hits.length) findState.at = 0;
    if (n) n.textContent = findState.hits.length ? `${findState.at + 1} of ${findState.hits.length}` : 'No matches';
    if (jump && findState.hits.length) step(0);
  }
  function step(d) {
    const h = findState.hits; if (!h.length) return;
    findState.at = (findState.at + d + h.length) % h.length;
    h.forEach((x, i) => x.classList.toggle('cur', i === findState.at));
    h[findState.at].scrollIntoView({ block: 'center', behavior: 'smooth' });
    $('findN').textContent = `${findState.at + 1} of ${h.length}`;
  }
  function closeFind() { findState.open = false; clearMarks(); if ($('findBar')) $('findBar').hidden = true; $('input').focus(); }
  document.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f' && $('settings').hidden && !document.querySelector('.modal:not([hidden])')) { e.preventDefault(); openFind(); } });
  // ---------- 3.12: compare answers: the same question to another agent, side by side, keep the one you like
  let comparePending = null;
  function compareAnswers(conv, m, btn) {
    document.querySelectorAll('.regen-menu').forEach(x => x.remove());
    const menu = document.createElement('div'); menu.className = 'regen-menu';
    menu.innerHTML = '<div class="rm-head">COMPARE WITH</div>' + personas.filter(p => !p.legacy && p.id !== m.persona && state.access[p.id]?.mode !== 'blocked').map(p => `<button data-id="${esc(p.id)}"><i style="background:${p.color};color:${p.color}"></i>${esc(p.handle)}</button>`).join('');
    btn.parentElement.appendChild(menu);
    menu.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; menu.remove(); comparePending = { convId: conv.id, ts: m.ts, from: (m.versions || [m]).length }; regenerate(b.dataset.id); });
    setTimeout(() => document.addEventListener('click', function off(e) { if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('click', off); } }), 0);
  }
  function maybeShowCompare() {
    const cp = comparePending; if (!cp) return;
    const conv = state.conv.active; if (!conv || conv.id !== cp.convId) return;
    const m = [...conv.messages].reverse().find(x => x.role === 'assistant'); const vs = m?.versions || [];
    if (vs.length <= cp.from - 0 || vs.length < 2) return;
    comparePending = null;
    const a = vs[vs.length - 2], b = vs[vs.length - 1];
    const name = v => (personas.find(p => p.id === v.persona) || {}).name || 'Nexus';
    const box = document.createElement('div'); box.className = 'modal'; box.innerHTML = `<div class="modal-box cmp-box"><div class="modal-head"><b>Compare answers</b><button class="icon-btn" data-x title="Close">✕</button></div>
      <div class="cmp-cols">${[a, b].map((v, i) => `<div class="cmp-col"><div class="who" style="color:${(personas.find(p => p.id === v.persona) || {}).color || 'var(--accent)'}">${esc(name(v).toUpperCase())}<small>${esc(v.model || '')}</small></div><div class="body">${window.NexusMarkdown.render(v.content || '')}</div><button class="ghost-btn primary" data-keep="${vs.length - 2 + i}">Keep this one</button></div>`).join('')}</div></div>`;
    document.body.appendChild(box);
    box.addEventListener('click', async e => { if (e.target === box || e.target.closest('[data-x]')) return box.remove(); const k = e.target.closest('[data-keep]'); if (k) { await api.conv.setVersion(conv.id, +k.dataset.keep); box.remove(); } });
  }
  api.conv.onChange(() => setTimeout(maybeShowCompare, 50));
  // ---------- 3.12: reminders from chat
  const fmtWhen = ms => { const d = new Date(ms), t0 = new Date(); t0.setHours(0, 0, 0, 0); const day = Math.round((new Date(ms).setHours(0, 0, 0, 0) - t0) / 864e5), t = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); return day === 0 ? `today at ${t}` : day === 1 ? `tomorrow at ${t}` : day < 7 ? `${d.toLocaleDateString(undefined, { weekday: 'long' })} at ${t}` : `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} at ${t}`; };
  function remindModal(conv) {
    if (!conv?.id) return;
    const box = document.createElement('div'); box.className = 'modal';
    const opts = [['in 1 hour', 'In an hour'], ['tonight', 'Tonight'], ['tomorrow morning', 'Tomorrow morning'], ['next week', 'Next week']];
    box.innerHTML = `<div class="modal-box" style="width:min(440px,94%);gap:10px"><b>⏰ Remind me about this chat</b><p class="dim" style="margin:0">It comes back to the top of your chats with a notification${state.cloud?.signedIn ? ' (and on your phone)' : ''}.</p>
      <div class="chip-row">${opts.map(([w, l]) => `<button class="ghost-btn" data-w="${w}">${l}</button>`).join('')}</div>
      <label class="dim">Or say when <input id="remWhen" placeholder="Friday at 4pm, in 20 minutes…" style="width:100%"></label>
      <label class="dim">Note (optional) <input id="remNote" placeholder="What to remember" style="width:100%"></label>
      <div class="row" style="justify-content:flex-end;gap:8px"><span id="remErr" class="dim" style="flex:1"></span><button class="ghost-btn" data-x>Cancel</button><button class="ghost-btn primary" data-go>Remind me</button></div></div>`;
    document.body.appendChild(box);
    const go = async w => { const r = await api.reminders.add({ convId: conv.id, when: w, note: box.querySelector('#remNote').value.trim() });
      if (!r.ok) { box.querySelector('#remErr').textContent = r.error || "I couldn't tell when that is."; return; }
      box.remove(); setTopStatus('REMINDER SET · ' + fmtWhen(r.reminder.at).toUpperCase(), 'live'); setTimeout(() => setTopStatus('STANDBY'), 3000); };
    box.addEventListener('click', e => { if (e.target === box || e.target.closest('[data-x]')) return box.remove(); const w = e.target.closest('[data-w]'); if (w) return go(w.dataset.w); if (e.target.closest('[data-go]')) go(box.querySelector('#remWhen').value.trim()); });
    box.querySelector('#remWhen').addEventListener('keydown', e => { if (e.key === 'Enter') go(e.target.value.trim()); });
  }
  async function remindersList() {
    const box = document.createElement('div'); box.className = 'modal';
    const paint = async () => { const r = await api.reminders.list(); const list = (Array.isArray(r) ? r : r?.list || []).filter(x => !x.done).sort((a, b) => a.at - b.at);
      box.innerHTML = `<div class="modal-box" style="width:min(500px,94%);gap:8px"><b>⏰ Reminders</b><p class="dim" style="margin:0">Say "remind me about this tomorrow at 9" in any chat, or use the chat's menu.</p>
        ${list.length ? list.map(x => `<div class="rem-row"><div><b>${esc(x.title || 'Chat')}</b><small>${esc(fmtWhen(x.at))}${x.note ? ' · ' + esc(x.note) : ''}</small></div><button class="link-btn" data-open="${esc(x.convId)}">Open</button><button class="link-btn" data-rm="${esc(x.id)}">Cancel</button></div>`).join('') : '<p class="dim">No reminders yet.</p>'}
        <div class="row" style="justify-content:flex-end"><button class="ghost-btn" data-x>Close</button></div></div>`; };
    document.body.appendChild(box); await paint();
    box.addEventListener('click', async e => { if (e.target === box || e.target.closest('[data-x]')) return box.remove();
      const o = e.target.closest('[data-open]'); if (o) { box.remove(); return api.conv.open(o.dataset.open); }
      const r = e.target.closest('[data-rm]'); if (r) { await api.reminders.remove(r.dataset.rm); paint(); } });
  }
  // ---------- 3.12: Help: Watch & guide me, the user guide, the tour, what's new
  // 4.0: refresh everything from the Nexus cloud
  $('btnRefresh')?.addEventListener('click', async () => {
    const b = $('btnRefresh'); if (b.classList.contains('spin')) return;
    b.classList.add('spin'); setTopStatus('REFRESHING…', 'live');
    const r = await api.refreshCloud().catch(() => ({ ok: false }));
    b.classList.remove('spin');
    setTopStatus(r.ok ? 'UP TO DATE' : 'COULDN\'T REACH THE NEXUS CLOUD', r.ok ? 'live' : 'err'); setTimeout(() => setTopStatus('STANDBY'), 2200);
  });
  $('btnHelp')?.addEventListener('click', () => {
    const box = document.createElement('div'); box.className = 'modal';
    box.innerHTML = `<div class="modal-box" style="width:min(460px,94%);gap:10px"><div class="modal-head"><b>Help</b><button class="icon-btn" data-x title="Close">✕</button></div>
      <div class="help-pick"><button data-h="watch"><b>👁 Watch &amp; guide me</b><small>Say what you want to do. Nexus looks at your screen every few seconds and tells you what to click next, out loud.</small></button>
      <button data-h="guide"><b>📖 The user guide</b><small>Everything Nexus does, step by step, with pictures.</small></button>
      <button data-h="tour"><b>🧭 Take the tour</b><small>A quick look around this window.</small></button>
      <button data-h="new"><b>✨ What's new</b><small>What changed in ${esc(boot.version)}.</small></button>
      <button data-h="bug"><b>🐞 Report a problem</b><small>Send it to the Apoji Team (Settings → General → Feedback).</small></button></div></div>`;
    document.body.appendChild(box);
    box.addEventListener('click', e => { if (e.target === box || e.target.closest('[data-x]')) return box.remove();
      const h = e.target.closest('[data-h]')?.dataset.h; if (!h) return; box.remove();
      if (h === 'watch') return watchGuide();
      if (h === 'guide') return api.openExternal('https://apojidelegraphics.github.io/Nexus-28/guide/');
      if (h === 'tour') return startTour();
      if (h === 'new') return whatsNewPopup(true);
      if (h === 'bug') return settings.open('general', 'feedback'); });
  });
  function watchGuide(prefill = '') {
    const box = document.createElement('div'); box.className = 'modal';
    box.innerHTML = `<div class="modal-box" style="width:min(480px,94%);gap:10px"><div class="modal-head"><b>👁 Watch &amp; guide me</b><button class="icon-btn" data-x title="Close">✕</button></div>
      <p class="dim" style="margin:0">What do you want to do? Nexus hides this window, looks at your screen every few seconds, and tells you the next click in a small box at the top right (out loud too). Press <b>I did it</b> after each step, or <b>I'm stuck</b>.</p>
      <input id="wgGoal" placeholder="e.g. turn on dark mode in Word, add a printer, share a Google Doc" value="${esc(prefill)}" maxlength="300">
      <p class="dim" style="margin:0;font-size:11.5px">Each look sends one screenshot with your question to the agent, and nothing is kept. Don't let it see passwords: it will tell you to type those yourself.</p>
      <div class="row" style="justify-content:flex-end;gap:8px"><span id="wgErr" class="dim" style="flex:1"></span><button class="ghost-btn" data-x>Cancel</button><button class="ghost-btn primary" data-go>Start guiding</button></div></div>`;
    document.body.appendChild(box);
    const go = async () => { const g = box.querySelector('#wgGoal').value.trim(); if (!g) return; const r = await api.guide.start(g); if (!r.ok) { box.querySelector('#wgErr').textContent = r.error; return; } box.remove(); };
    box.addEventListener('click', e => { if (e.target === box || e.target.closest('[data-x]')) return box.remove(); if (e.target.closest('[data-go]')) go(); });
    box.querySelector('#wgGoal').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    setTimeout(() => box.querySelector('#wgGoal').focus(), 30);
  }
  // ---------- 3.12: Share to Nexus inbox
  async function inboxModal() {
    document.querySelector('.modal.inbox-pop')?.remove();
    const box = document.createElement('div'); box.className = 'modal inbox-pop'; document.body.appendChild(box);
    const paint = async () => { const r = await api.inbox.list();
      box.innerHTML = `<div class="modal-box" style="width:min(520px,94%);gap:8px"><div class="modal-head"><b>📥 Inbox</b><button class="icon-btn" data-x title="Close">✕</button></div>
        <p class="dim" style="margin:0">Text, links and pictures you shared from your phone with the "Share to Nexus" Shortcut. Set it up in N28C → You.</p>
        ${!r.ok ? `<p class="dim">${esc(r.error)}</p>` : r.list.length ? r.list.map(i => `<div class="rem-row"><div><b>${esc((i.kind === 'link' ? '🔗 ' + (i.url || i.text) : i.kind === 'image' ? '🖼 A picture' : '📝 ' + i.text).slice(0, 140))}</b><small>${esc(new Date(i.created_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}</small></div><button class="link-btn" data-ask="${i.id}">Ask Nexus</button><button class="link-btn" data-done="${i.id}">Done</button></div>`).join('') : '<p class="dim">Nothing waiting.</p>'}</div>`; };
    await paint();
    box.addEventListener('click', async e => { if (e.target === box || e.target.closest('[data-x]')) return box.remove();
      const a = e.target.closest('[data-ask]'); if (a) { await api.inbox.ask(a.dataset.ask); return box.remove(); }
      const d = e.target.closest('[data-done]'); if (d) { await api.inbox.done(d.dataset.done); paint(); } });
  }
  api.inbox.onOpen(() => inboxModal());
  api.onHudAsk?.(text => { const i = $('input'); i.value = String(text || ''); i.dispatchEvent(new Event('input', { bubbles: true })); setTimeout(() => $('btnSend')?.click(), 60); });   // 4.0: asked from a desktop widget
  api.onHudOpen?.(what => { if (what === 'goals') goalsModal(); else if (what === 'reminders') remindersList(); else if (what === 'study') openStudy(); else if (what === 'jots') writePanel.open(null, { jots: true }); });   // 3.13: from the desktop widgets
  // ---------- 3.12: weekly goals
  async function goalsModal() {
    const box = document.createElement('div'); box.className = 'modal';
    const paint = st => { const done = st.items.filter(i => i.done).length, left = (st.last?.items || []).filter(i => !i.done);
      box.innerHTML = `<div class="modal-box" style="width:min(480px,94%);gap:10px"><div class="modal-head"><b>◎ Weekly goals</b><button class="icon-btn" data-x title="Close">✕</button></div>
        <p class="dim" style="margin:0">Every agent knows these, so "plan my week" or "what should I do next?" use them. You can also say "my goal this week is …" in any chat.</p>
        ${st.items.length ? `<div class="goal-prog"><i style="width:${Math.round(100 * done / st.items.length)}%"></i></div><small class="dim">${done} of ${st.items.length} done this week</small>` : ''}
        <div class="goal-list">${st.items.map(i => `<label class="goal ${i.done ? 'done' : ''}"><input type="checkbox" data-gt="${esc(i.id)}" ${i.done ? 'checked' : ''}><span>${esc(i.text)}</span><button class="link-btn" data-gr="${esc(i.id)}" title="Remove">✕</button></label>`).join('') || '<p class="dim">No goals yet for this week.</p>'}</div>
        ${left.length && !st.last?.carried && st.items.length < 12 ? `<button class="ghost-btn" data-carry>Bring ${left.length} unfinished goal${left.length === 1 ? '' : 's'} from last week</button>` : ''}
        <div class="row" style="gap:8px"><input id="goalNew" placeholder="Add a goal (Enter)" style="flex:1" maxlength="160"><button class="ghost-btn primary" data-add>Add</button></div></div>`;
      box.querySelector('#goalNew').focus(); };
    document.body.appendChild(box); paint(await api.goals.get());
    const add = async () => { const v = box.querySelector('#goalNew').value.trim(); if (v) paint(await api.goals.add(v)); };
    box.addEventListener('click', async e => { if (e.target === box || e.target.closest('[data-x]')) return box.remove();
      const r = e.target.closest('[data-gr]'); if (r) { e.preventDefault(); return paint(await api.goals.remove(r.dataset.gr)); }
      if (e.target.closest('[data-carry]')) return paint(await api.goals.carry());
      if (e.target.closest('[data-add]')) return add(); });
    box.addEventListener('change', async e => { const t = e.target.closest('[data-gt]'); if (t) { const st = await api.goals.toggle(t.dataset.gt); paint(st); if (st.items.length && st.items.every(i => i.done)) toast({ small: 'WEEKLY GOALS', icon: '◎', name: 'All done this week', desc: 'Every goal ticked off. Nice work.' }); } });
    box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'goalNew') add(); if (e.key === 'Escape') box.remove(); });
  }
  // ---------- 4.7.0 Apoji News inside Nexus (☰ → News): a front page, stories, updates, what you saved and what you follow,
  // and a reader, all in the Nexus look. Your Apoji News account is your Nexus account (saved posts, follows, reactions).
  const NEWS_RX = [['fire', '🔥'], ['love', '💚'], ['mind', '🤯'], ['clap', '👏'], ['idea', '💡']];
  const NEWS_TOPICS = [['updates', 'Nexus \'28 updates'], ['articles', 'Every story'], ['Launch', 'Launches'], ['Announcement', 'Announcements'], ['Behind the scenes', 'Behind the scenes']];
  const newsSafe = html => { const t = document.createElement('template'); t.innerHTML = String(html || '');
    t.content.querySelectorAll('script,style,iframe,object,embed,link,meta,form,input,button,video,audio').forEach(n => n.remove());
    t.content.querySelectorAll('*').forEach(n => { for (const at of [...n.attributes]) if (/^on/i.test(at.name) || /^(style|class|id)$/i.test(at.name) || (/^(href|src)$/i.test(at.name) && !/^https:\/\//i.test(at.value))) n.removeAttribute(at.name); if (n.tagName === 'A') n.setAttribute('data-ext', ''); });
    return t.innerHTML; };
  const newsDate = t => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const newsArt = (n, big) => { const im = (n.images || []).find(i => i.type !== 'video');
    if (im) return `<div class="nw-art ${big ? 'big' : ''}" style="background-image:url('${esc(im.url).replace(/[()']/g, '')}')"></div>`;
    const h = [...String(n.key)].reduce((x, c) => (x * 31 + c.charCodeAt(0)) >>> 0, 7), hue = n.kind === 'update' ? 190 : [150, 190, 265, 42, 320][h % 5];
    return `<div class="nw-art gen ${big ? 'big' : ''}" style="--h:${hue};--x:${20 + h % 60}%"><span><small>${esc(n.kind === 'update' ? "NEXUS '28" : String(n.category).toUpperCase())}</small>${esc(n.kind === 'update' ? n.version : n.num ? '#' + n.num : '✦')}</span></div>`; };
  async function newsPanel(openSlug) {
    document.querySelector('.news-pop')?.remove();
    const box = document.createElement('div'); box.className = 'modal news-pop';
    box.innerHTML = `<div class="nw-box" role="dialog" aria-label="Apoji News"><header class="nw-top"><b class="nw-brand">APOJI <i>NEWS</i></b>
      <nav class="nw-tabs">${[['latest', 'Latest'], ['stories', 'Stories'], ['updates', 'Updates'], ['saved', 'Saved'], ['follow', 'Following']].map(([k, l]) => `<button data-nwtab="${k}" class="${k === 'latest' ? 'on' : ''}">${l}</button>`).join('')}</nav>
      <span class="sp"></span><a class="ghost-btn" data-ext href="https://apojidelegraphics.github.io/Nexus-28/news/">Open the site ↗</a><button class="nw-x" data-x aria-label="Close">✕</button></header>
      <div class="nw-body"><div class="nw-loading"><span class="spinner"></span> Loading the news…</div></div></div>`;
    document.body.appendChild(box);
    const body = box.querySelector('.nw-body');
    const N = { tab: 'latest', items: [], me: null, url: '', rx: {}, cur: null };
    const close = () => box.remove();
    const [r, me] = await Promise.all([api.news.latest().catch(() => null), api.news.me?.().catch(() => null)]);
    N.items = r?.items || []; N.url = r?.url || 'https://apojidelegraphics.github.io/Nexus-28/news/'; N.me = me && !me.error ? me : null;
    const saved = () => Object.keys(N.me?.state?.bookmarks || {});
    const card = n => `<button class="nw-card" data-key="${esc(n.key)}">${newsArt(n)}<div class="nw-cb"><div class="nw-tags"><span class="nw-tag ${n.kind === 'update' ? 'u' : ''}">${esc(n.kind === 'update' ? 'Update' : n.category)}</span>${Date.now() - n.at < 7 * 864e5 ? '<span class="nw-tag new">New</span>' : ''}${saved().includes(n.key) ? '<span class="nw-tag saved">Saved</span>' : ''}</div>
      <b>${esc(n.kind === 'update' ? `${n.version}: ${n.headline}` : n.title)}</b><small>${esc(newsDate(n.at))} · ${n.minutes || 1} min</small></div></button>`;
    const row = n => `<button class="nw-row" data-key="${esc(n.key)}"><span class="v">${esc(n.version)}</span><span class="t">${esc(n.headline)}</span><span class="d">${esc(newsDate(n.at))}</span></button>`;
    const empty = (t, sub = '') => `<div class="nw-empty"><b>${esc(t)}</b>${sub ? `<p>${sub}</p>` : ''}</div>`;
    function paint() {
      box.querySelectorAll('[data-nwtab]').forEach(b => b.classList.toggle('on', b.dataset.nwtab === N.tab));
      const arts = N.items.filter(i => i.kind === 'article'), ups = N.items.filter(i => i.kind === 'update');
      if (N.tab === 'latest') {
        const feat = arts.find(a => a.pinned) || arts[0] || ups[0];
        body.innerHTML = !feat ? empty('The news isn\'t reachable right now.', 'Check your connection and open News again.') : `
          <button class="nw-feat" data-key="${esc(feat.key)}">${newsArt(feat, true)}<div class="nw-fb"><span class="nw-tag ${feat.kind === 'update' ? 'u' : ''}">${esc(feat.kind === 'update' ? 'Update' : feat.category)}</span><h2>${esc(feat.kind === 'update' ? `Nexus '28 ${feat.version}: ${feat.headline}` : feat.title)}</h2><p>${esc(feat.summary)}</p><small>${esc(newsDate(feat.at))} · ${feat.minutes || 1} min read</small></div></button>
          ${arts.filter(a => a !== feat).length ? `<h3 class="nw-h">Latest stories</h3><div class="nw-grid">${arts.filter(a => a !== feat).slice(0, 6).map(card).join('')}</div>` : ''}
          <h3 class="nw-h">Nexus '28 updates</h3><div class="nw-rows">${ups.slice(0, 6).map(row).join('')}</div>${r?.offline ? '<p class="nw-note">Stories need the internet. These updates come with the app.</p>' : ''}`;
      } else if (N.tab === 'stories') body.innerHTML = arts.length ? `<div class="nw-grid">${arts.map(card).join('')}</div>` : empty('No stories here right now.', r?.offline ? 'You\'re offline.' : '');
      else if (N.tab === 'updates') body.innerHTML = `<div class="nw-rows">${ups.map(row).join('')}</div>`;
      else if (N.tab === 'saved') {
        if (!N.me) { body.innerHTML = empty('Sign in to see what you saved.', 'Your Apoji News account is your Nexus account: sign in under Settings → Account, then save posts here or on the site.'); return; }
        const s = saved().map(k => N.items.find(i => i.key === k)).filter(Boolean);
        body.innerHTML = s.length ? `<div class="nw-grid">${s.map(card).join('')}</div>` : empty('Nothing saved yet.', 'Open a post and press Save. It shows up here and on the Apoji News site.');
      } else if (N.tab === 'follow') {
        if (!N.me) { body.innerHTML = empty('Sign in to follow topics.', 'Then Nexus tells you when something new is posted. Settings → Account.'); return; }
        const t = new Set(N.me.topics || []);
        body.innerHTML = `<div class="nw-follow"><h3 class="nw-h" style="margin-top:0">Follow</h3><p class="nw-note" style="margin-top:0">Nexus sends a notification when something new is posted in these.</p>
          <div class="nw-chips">${NEWS_TOPICS.map(([k, l]) => `<button class="nw-chip ${t.has(k) ? 'on' : ''}" data-topic="${esc(k)}">${t.has(k) ? '✓ ' : ''}${esc(l)}</button>`).join('')}</div>
          <label class="nw-sw"><input type="checkbox" id="nwNotify" ${N.me.notify !== false ? 'checked' : ''}> Notify me in Nexus</label>
          <label class="nw-sw"><input type="checkbox" id="nwEmail" ${N.me.email ? 'checked' : ''}> Email me when the Apoji Team sends a post I follow</label></div>`;
      }
    }
    async function reader(n) {
      // 4.8.4: "(image-N)" counts every picture and video (it skipped videos, so later pictures were off by one), and videos play
      N.cur = n; const isSaved = saved().includes(n.key), all = n.images || [], isVid = i => i.type === 'video' || /\.(mp4|webm|mov)(\?|$)/i.test(i.url || ''), imgs = all.filter(i => !isVid(i)), used = new Set();
      let html = n.kind === 'update' ? `<ul class="nw-ul">${(n.highlights || []).map(h => `<li>${esc(h)}</li>`).join('')}</ul>`
        : newsSafe(n.body).replace(/(<p>\s*)?\(image-(\d+)\)(\s*<\/p>)?/gi, (m, o, k) => { const im = all[k - 1]; if (!im) return ''; used.add(im); const cap = im.caption ? `<figcaption>${esc(im.caption)}</figcaption>` : ''; return isVid(im) ? `<figure><video src="${esc(im.url)}" controls playsinline preload="metadata"></video>${cap}</figure>` : `<figure><img src="${esc(im.url)}" alt="${esc(im.alt || '')}" loading="lazy">${cap}</figure>`; });
      const cover = imgs.find(i => !used.has(i));
      body.innerHTML = `<article class="nw-read"><button class="ghost-btn" data-back>← ${N.tab === 'latest' ? 'Apoji News' : esc(box.querySelector('.nw-tabs .on')?.textContent || 'Back')}</button>
        <div class="nw-tags" style="margin-top:14px"><span class="nw-tag ${n.kind === 'update' ? 'u' : ''}">${esc(n.kind === 'update' ? 'Update' : n.category)}</span></div>
        <h1>${esc(n.kind === 'update' ? `Nexus '28 ${n.version}` : n.title)}</h1>${n.kind === 'update' ? `<p class="nw-lede">${esc(n.headline)}.</p>` : n.summary ? `<p class="nw-lede">${esc(n.summary)}</p>` : ''}
        <small class="nw-meta">${esc(newsDate(n.at))} · ${n.minutes || 1} min read${n.author ? ' · ' + esc(n.author) : ''}</small>
        <div class="nw-acts"><button class="ghost-btn ${isSaved ? 'on' : ''}" data-save>${isSaved ? '✓ Saved' : '🔖 Save'}</button><button class="ghost-btn" data-ask>✦ Ask an agent about it</button><a class="ghost-btn" data-ext href="${esc(n.url)}">Read it on the site ↗</a></div>
        ${n.kind === 'article' && cover ? `<figure class="nw-cover"><img src="${esc(cover.url)}" alt="${esc(cover.alt || '')}"></figure>` : n.kind === 'article' ? newsArt(n, true) : ''}
        <div class="nw-prose">${html}</div><div class="nw-rx" id="nwRx"></div></article>`;
      body.scrollTop = 0;
      const paintRx = d => { const c = d?.counts || {}, mine = d?.mine || []; const el = body.querySelector('#nwRx'); if (el) el.innerHTML = NEWS_RX.map(([k, e]) => `<button class="nw-rxb ${mine.includes(k) ? 'on' : ''}" data-rx="${k}">${e}${c[k] ? `<b>${c[k]}</b>` : ''}</button>`).join('') + (N.me ? '' : '<small class="nw-note" style="margin:0 0 0 6px">Sign in to Nexus to react.</small>'); };
      paintRx(); api.news.reactions?.([n.key]).then(x => { if (N.cur === n) paintRx(x?.[n.key]); }).catch(() => {});
      N.paintRx = paintRx;
    }
    async function saveState(mut) {
      if (!N.me) return toast('Sign in to Nexus (Settings → Account) to save posts.');
      const fresh = await api.news.me().catch(() => null); if (fresh && !fresh.error) N.me = fresh;
      const st = { ...(N.me.state || {}) }; st.bookmarks = { ...(st.bookmarks || {}) }; mut(st);
      const r2 = await api.news.save({ state: st }); if (r2?.error) return toast(r2.error);
      N.me.state = st;
    }
    box.addEventListener('click', async e => {
      const ext = e.target.closest('[data-ext]'); if (ext) { e.preventDefault(); api.openExternal?.(ext.href); return; }
      if (e.target === box || e.target.closest('[data-x]')) return close();
      const t = e.target.closest('[data-nwtab]'); if (t) { N.tab = t.dataset.nwtab; N.cur = null; return paint(); }
      if (e.target.closest('[data-back]')) { N.cur = null; return paint(); }
      const k = e.target.closest('[data-key]'); if (k) { const n = N.items.find(i => i.key === k.dataset.key); if (n) return reader(n); }
      if (e.target.closest('[data-save]') && N.cur) { const key = N.cur.key, on = saved().includes(key); await saveState(st => { if (on) delete st.bookmarks[key]; else st.bookmarks[key] = []; }); if (N.me) { toast(on ? 'Removed from Saved' : 'Saved. It\'s on the Apoji News site too.'); reader(N.cur); } return; }
      if (e.target.closest('[data-ask]') && N.cur) { const n = N.cur; close(); const inp = $('input'); if (inp) { inp.value = `Tell me about this Apoji News post: "${n.kind === 'update' ? `Nexus '28 ${n.version}: ${n.headline}` : n.title}" (${n.url})`; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.focus(); } return; }
      const rx = e.target.closest('[data-rx]'); if (rx && N.cur) { if (!N.me) return toast('Sign in to Nexus (Settings → Account) to react.'); rx.disabled = true; const d = await api.news.react(N.cur.key, rx.dataset.rx); if (d?.error) { toast(d.error); rx.disabled = false; return; } N.paintRx?.(d); return; }
      const tp = e.target.closest('[data-topic]'); if (tp && N.me) { const s2 = new Set(N.me.topics || []); s2.has(tp.dataset.topic) ? s2.delete(tp.dataset.topic) : s2.add(tp.dataset.topic); N.me.topics = [...s2]; const r2 = await api.news.save({ topics: N.me.topics }); if (r2?.error) toast(r2.error); return paint(); }
    });
    box.addEventListener('change', async e => { if (!N.me) return; if (e.target.id === 'nwNotify' || e.target.id === 'nwEmail') { const o = e.target.id === 'nwNotify' ? { notify: e.target.checked } : { email: e.target.checked }; Object.assign(N.me, o); const r2 = await api.news.save(o); toast(r2?.error || 'Saved'); } });
    box.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); N.cur ? (N.cur = null, paint()) : close(); } });
    box.addEventListener('error', e => { if (e.target?.tagName === 'IMG') (e.target.closest('figure') || e.target).remove(); }, true);   // a picture that won't load (offline) just goes away
    paint();
    if (openSlug) { const n = N.items.find(i => i.slug === openSlug); if (n) reader(n); }
  }
  api.news.onOpen?.(slug => newsPanel(slug));
  // ---------- 3.12: "What's new" pop-up, once per version
  async function whatsNewPopup(force) {
    if (!force && (!state.settings.onboarded || state.settings.seenWhatsNew === boot.version)) return;
    const r = await api.whatsNew().catch(() => null); const e = r?.entry;
    if (!e) { if (!force) api.setSettings({ seenWhatsNew: boot.version }); return; }
    const box = document.createElement('div'); box.className = 'modal wn-pop';
    box.innerHTML = `<div class="modal-box" style="width:min(520px,94%);gap:10px"><small class="dim" style="letter-spacing:.2em">WHAT'S NEW IN ${esc(e.version)}</small><b style="font-size:18px">${esc(e.title || '')}</b>
      <ul class="wn-list">${(e.highlights || []).slice(0, 8).map(h => `<li>${esc(h)}</li>`).join('')}</ul>
      <div class="row" style="justify-content:flex-end;gap:8px;flex-wrap:wrap">${r.story ? `<a class="ghost-btn" href="https://apojidelegraphics.github.io/Nexus-28/news/#/a/${encodeURIComponent(r.story.slug)}" data-ext title="${esc(r.story.title)}">Read the full story</a>` : ''}<a class="ghost-btn" href="https://apojidelegraphics.github.io/Nexus-28/news/#/update/${esc(e.version)}" data-ext>Everything that changed</a><button class="ghost-btn primary" data-x>Got it</button></div></div>`;
    document.body.appendChild(box);
    const done = () => { box.remove(); api.setSettings({ seenWhatsNew: boot.version }).then(x => { state.settings = x.settings; }); };
    box.addEventListener('click', ev => { const a = ev.target.closest('[data-ext]'); if (a) { ev.preventDefault(); api.openExternal?.(a.href); return; } if (ev.target === box || ev.target.closest('[data-x]')) done(); });
  }
  setTimeout(() => whatsNewPopup(false), 2500);
  // Rotating greeting for empty chats: time of day + your preferred name.
  function greeting(seed = '') {
    const a = state.cloud?.account || {};
    const name = (state.settings.nickname || a.nickname || a.username || '').trim();
    const n = name ? `, ${name}` : '';
    const h = new Date().getHours();
    const sets = {
      morning: [`Morning${n}. What's first?`, `Good morning${n}. Ready when you are.`, `Rise and build${n}.`, `Coffee and code${n}?`],
      afternoon: [`Ready to work${n}?`, `Afternoon${n}. What are we tackling?`, `What's next${n}?`, `Let's get it done${n}.`],
      evening: [`Evening${n}. What's on your mind?`, `Winding down${n}, or just getting started?`, `What are we building tonight${n}?`],
      night: [`Night shift${n}?`, `Still up${n}? Let's make it count.`, `Burning the midnight oil${n}?`],
      any: [`What are we building today${n}?`, `All systems nominal${n}.`, `Ready to work${n}?`]
    };
    const pool = [...(h >= 5 && h < 12 ? sets.morning : h < 17 && h >= 12 ? sets.afternoon : h >= 17 && h < 22 ? sets.evening : sets.night), ...sets.any];
    let x = 0; for (const ch of String(seed) + new Date().toDateString()) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
    return pool[x % pool.length];
  }
  function scrollDown(force) {
    const f = $('feed');
    if (force || f.scrollHeight - f.scrollTop - f.clientHeight < 140) f.scrollTop = f.scrollHeight;
  }
  View.wireLinks($('feed'), api);
  // 4.4.3: Agent Tasks live in their own window now (they keep running in the background either way)
  window.addEventListener('nexus:grew', () => scrollDown());

  // ---------- Attachments (files, images, screen)
  const staged = [];             // composer attachments: { tmp, pending?, error?, ...attachment }
  const pendingJobs = new Set();
  // Chats pinned to this chat / its space ride along with every message (shown first in the tray).
  function pinnedChips() {
    const conv = state.conv.active; if (!conv) return [];
    const sp = conv.spaceId ? (state.conv.summary.spaces || []).find(x => x.id === conv.spaceId) : null;
    const title = id => state.conv.summary.list.find(c => c.id === id)?.title;
    const out = [];
    for (const id of conv.links || []) if (title(id)) out.push({ id: 'chat:' + id, kind: 'chat', name: title(id), pinned: 'chat' });
    for (const id of sp?.links || []) if (title(id) && id !== conv.id && !out.some(x => x.id === 'chat:' + id)) out.push({ id: 'chat:' + id, kind: 'chat', name: title(id), pinned: 'space' });
    return out;
  }
  async function togglePin(a, toSpace) {
    const conv = state.conv.active; if (!conv) return;
    const cid = a.id.slice(5);
    const sp = conv.spaceId ? (state.conv.summary.spaces || []).find(x => x.id === conv.spaceId) : null;
    if (a.pinned === 'space' && sp) return api.spaces.update(sp.id, { links: (sp.links || []).filter(x => x !== cid) });
    if (a.pinned) return api.conv.setLinks(conv.id, (conv.links || []).filter(x => x !== cid));
    // Pinning a just-linked chat: it moves from this message to "always".
    const i = staged.findIndex(x => x.id === a.id); if (i >= 0) staged.splice(i, 1);
    if (toSpace && sp) await api.spaces.update(sp.id, { links: [...(sp.links || []), cid] });
    else await api.conv.setLinks(conv.id, [...(conv.links || []), cid]);
    if (toSpace && !sp) { setTopStatus('THIS CHAT ISN\'T IN A SPACE', 'err'); setTimeout(() => setTopStatus('STANDBY'), 2500); }
  }
  function renderStaged() {
    const tray = $('attTray');
    tray.innerHTML = '';
    const all = [...pinnedChips(), ...staged];
    if (all.length) tray.appendChild(View.attachChips(all, { onPin: togglePin, onRemove: id => { const i = staged.findIndex(a => (a.id || a.tmp) === id || a.tmp === id); if (i >= 0) staged.splice(i, 1); renderStaged(); } }));
    tray.hidden = !all.length;
  }

  // "#" links a chat: a short summary of it goes with this message (pin it to keep it for every message).
  let linkItems = [], linkSel = 0;
  function linkQuery() {
    const m = $('input').value.slice(0, $('input').selectionStart).match(/(^|\s)#([^\s#]*)$/);
    return m ? m[2].toLowerCase() : null;
  }
  function updateLinks() {
    const q = linkQuery();
    if (q === null) return hideLinks();
    const cur = state.conv.active?.id;
    linkItems = state.conv.summary.list.filter(c => c.id !== cur && c.kind !== 'brief' && (!q || c.title.toLowerCase().includes(q))).slice(0, 8);
    if (!linkItems.length) return hideLinks();
    linkSel = Math.min(linkSel, linkItems.length - 1);
    $('linkMenu').innerHTML = `<div class="mention-head">LINK A CHAT</div>` + linkItems.map((c, i) => `<div class="mention-item ${i === linkSel ? 'sel' : ''}" data-i="${i}">
      <b class="f-at">#</b>${esc(c.title)}<small>${new Date(c.updated).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · ${c.count} msgs</small></div>`).join('');
    $('linkMenu').hidden = false;
  }
  function hideLinks() { $('linkMenu').hidden = true; linkItems = []; linkSel = 0; }
  function pickLink(i) {
    const c = linkItems[i]; if (!c) return;
    const input = $('input'), pos = input.selectionStart;
    const before = input.value.slice(0, pos).replace(/(^|\s)#[^\s#]*$/, '$1');
    input.value = before + input.value.slice(pos);
    input.selectionStart = input.selectionEnd = before.length;
    if (!staged.some(a => a.id === 'chat:' + c.id)) staged.push({ tmp: 't' + Math.random().toString(36).slice(2), id: 'chat:' + c.id, kind: 'chat', name: c.title });
    hideLinks(); renderStaged(); input.focus();
  }
  $('linkMenu').addEventListener('mousedown', e => { const it = e.target.closest('.mention-item'); if (it) { e.preventDefault(); pickLink(+it.dataset.i); } });
  function stage(job, placeholder) {
    const tmp = 't' + Math.random().toString(36).slice(2);
    staged.push({ tmp, pending: true, ...placeholder });
    renderStaged();
    const p = Promise.resolve(job).then(r => {
      const i = staged.findIndex(a => a.tmp === tmp);
      if (i < 0) return;
      if (r && r.ok) staged[i] = { ...r.attachment, tmp };
      else {
        staged[i] = { tmp, kind: placeholder.kind, error: r?.error || 'Could not attach that.' };
        if (r?.permission) { setTopStatus('SCREEN RECORDING IS OFF', 'err'); screenFix(r); }
        setTimeout(() => { const j = staged.findIndex(a => a.tmp === tmp); if (j >= 0) { staged.splice(j, 1); renderStaged(); } }, 6000);
      }
      renderStaged();
    }).finally(() => pendingJobs.delete(p));
    pendingJobs.add(p);
    return p;
  }
  const addResults = list => (list || []).forEach(r => stage(r, {}));
  function look() { orb.pulse(.5); return stage(api.screen.capture({ mode: 'window' }), { kind: 'screen' }); }
  const ready = a => a.id && !a.error && !a.pending;
  const plainAtt = a => a.kind === 'chat' ? { id: a.id, name: a.name, kind: 'chat' } : { id: a.id, name: a.name, kind: a.kind, mime: a.mime, thumb: a.thumb, app: a.app, title: a.title, chars: a.chars };

  // ---------- Send (agent)
  async function send({ spoken = false } = {}) {
    if (current) return stop();
    const input = $('input');
    if (pendingJobs.size) { setTopStatus('ATTACHING…', 'live'); await Promise.all([...pendingJobs]); setTopStatus('STANDBY'); }
    const text = input.value.trim();
    const atts = staged.filter(ready).map(plainAtt);
    if (!text && !atts.length) return;
    if (text === '/clear' || text === '/new') { input.value = ''; return newChat(); }
    if (text === '/settings') { input.value = ''; return settings.open(); }
    // v3.2 Agent Task code stream (no AI): Nex—plexiagent{lentintity_findAgent}\sudo.cloudgather.TASK[hh:mm:ss]
    const at = !atts.length && window.NexusAgentTask?.parse(text);
    if (at?.error) { const h = document.createElement('div'); h.className = 'agent-task done at-hint'; h.textContent = at.error; $('feed').appendChild(h); h.scrollIntoView({ block: 'end' }); setTimeout(() => h.remove(), 9000); return; }
    if (at) {
      input.value = ''; autosize(); hideMentions(); $('empty').hidden = true;
      // 4.4.3: tasks run in their own window (several at once); {lentintity_findNeodela} picks the agent
      const r = await api.agentTasks.start({ ms: at.ms, agent: at.agent, current: active().id, source: 'command' });
      if (!r?.ok) { const h = document.createElement('div'); h.className = 'agent-task done at-hint'; h.textContent = r?.error || 'Couldn\'t start that Agent Task.'; $('feed').appendChild(h); h.scrollIntoView({ block: 'end' }); setTimeout(() => h.remove(), 9000); return; }
      toast(`Agent Task started: ${r.agent.name}, ${at.label}`);
      return;
    }

    // "every weekday at 8, …" → a Routine
    const rp = !atts.length && /^(hey nexus[, ]+)?(every|each)\b/i.test(text) && await api.routines.parse(text);
    if (rp) {
      input.value = ''; autosize(); hideMentions();
      const saved = await api.routines.save({ prompt: rp.prompt, schedule: rp.schedule, agent: active().id, name: rp.name });
      const c = await api.conv.append({ role: 'user', content: text, local: true });
      await api.conv.append({ role: 'assistant', persona: active().id, local: true, model: 'Routines · no chat used', error: !saved.ok,
        content: saved.ok ? `⟳ **Routine created:** ${saved.routine.name}\n\n**When:** ${rp.when} · **Agent:** ${active().handle}\n\nEach run posts in the **Routines** space and sends a notification. Change or pause it in Settings → Routines.` : saved.error }, c.id);
      return;
    }

    // 4.8.0 "go fullscreen" / "exit fullscreen" → the Command Center
    const ci = !atts.length && window.NexusChat.commandIntent?.(text);
    if (ci) { input.value = ''; autosize(); hideMentions(); return ci === 'open' ? api.command.open() : api.command.close(); }

    // "watch this window and tell me when…" → the Watch picker with the condition filled in
    const wi = !atts.length && window.NexusChat.watchIntent(text);
    if (wi) { input.value = ''; autosize(); hideMentions(); return openWatch(wi); }

    // calc / convert: answered instantly, no chat used
    const q = !atts.length && await api.quickCalc(text);
    if (q) {
      input.value = ''; autosize(); hideMentions();
      const c = await api.conv.append({ role: 'user', content: text, local: true });
      await api.conv.append({ role: 'assistant', persona: active().id, content: q.text, model: q.kind === 'calc' ? 'Calculator · no chat used' : 'Unit converter · no chat used', local: true, error: !!q.error }, c.id);
      return;
    }

    const gi = !atts.length && window.NexusChat.groupIntent(text, personas);
    if (gi?.kind === 'debate') { input.value = ''; autosize(); hideMentions(); return openDebate(gi.topic); }
    if (gi?.kind === 'huddle') { input.value = ''; autosize(); hideMentions(); return runHuddle(text, gi.agents); }

    const mentions = window.NexusChat.parseMentions(text, personas, catalog);
    if (mentions.agent) await setActive(mentions.agent.id);
    input.value = ''; autosize(); hideMentions();
    staged.splice(0, staged.length); renderStaged();
    const conv = await api.conv.append({ role: 'user', content: text, via: spoken ? 'voice' : undefined, ...(atts.length ? { attachments: atts } : {}) });
    await reply({ conv, persona: active(), features: mentions.features, spoken });
  }

  // Run one agent reply for a chat. regenerate → saved as another version of the last reply.
  async function reply({ conv, persona: p, features, spoken = false, regenerate = false }) {
    const b = binding(p);
    const requestId = Math.random().toString(36).slice(2);
    const view = View.streaming(p, b.model);
    current = { requestId, view, text: '', persona: p, convId: conv.id, regen: !!regenerate };
    renderFeed();
    $('feed').appendChild(view.el);
    view.setStatus(View.statusText({ status: 'connecting' }, b.providerLabel));
    setBusy(true);
    const res = await api.send(requestId, p.id, window.NexusChat.toApiMessages(conv.messages, p.id, personas), spoken, features, conv.id);
    const cur = current; current = null; setBusy(false);
    view.el.remove();

    let msg, replyText = null;
    if (!res.ok) { msg = { role: 'assistant', persona: p.id, content: res.error, error: true, ...(res.queued ? { queued: true } : {}) }; setTopStatus('FAULT', 'err'); }
    else {
      replyText = res.aborted ? (cur.text || res.text || '(stopped)') : res.text;
      msg = window.NexusChat.replyMessage(res, p.id, spoken ? { via: 'voice' } : {}, cur.text);
      if (res.handoff) { setTopStatus(`${p.handle.toUpperCase()} → ${persona(res.handoff.to).handle.toUpperCase()}`, 'live'); setTimeout(() => setTopStatus('STANDBY'), 2500); }
      if (res.rejected?.length) {
        const mt = res.rejected.filter(r => r.reason === 'maintenance');   // 3.4.1: say when a feature is down for maintenance
        setTopStatus(mt.length ? `@${mt.map(r => r.id.toUpperCase()).join(' @')} DOWN FOR MAINTENANCE` : `${p.handle.toUpperCase()}: NO @${res.rejected.map(r => r.id.toUpperCase()).join(' @')}`, 'err'); setTimeout(() => setTopStatus('STANDBY'), 5000);
        if (mt.length) toast({ small: 'MAINTENANCE', icon: '🛠', name: `@${mt.map(r => r.id).join(', @')} is off`, desc: mt.map(r => r.message || `@${r.id} is down for maintenance.`).join(' ') + ' It was left out of this answer.' });
      }
      else setTopStatus(regenerate ? 'REGENERATED' : 'STANDBY');
      if (regenerate) setTimeout(() => setTopStatus('STANDBY'), 1800);
    }
    if (regenerate) await api.conv.addVersion(conv.id, msg); else await api.conv.append(msg, conv.id);
    if (replyText && !res.aborted && ((spoken && state.settings.voice.speakChatReplies) || res.featureData?.speak)) {
      setTopStatus('SPEAKING', 'live'); orb.setMode('speaking');
      await speaker.speak(replyText, undefined, { persona: res.persona || p.id });
      orb.setMode('idle'); setTopStatus('STANDBY');
    }
  }

  // Widget buttons (Expand, follow-up chips, idea boards…) ask the current agent.
  function askFollowUp(text) { if (current) return; $('input').value = text; send(); }

  // ---------- Agents together: Huddle + Debate
  function renderGroupLive(ev) {
    if (!groupRun) return;
    if (ev) groupRun.status[ev.agent || '_'] = ev.status;
    if (!groupLive) { groupLive = document.createElement('div'); groupLive.className = 'msg group-live'; }
    const label = groupRun.kind === 'huddle' ? 'HUDDLE' : 'DEBATE';
    const st = groupRun.status;
    groupLive.innerHTML = `<span class="gl-tag">${label}</span>` + groupRun.agents.map(a => { const p = persona(a); const s = st[a] || 'waiting';
      return `<span class="gl-a s-${s}" style="--c:${p.color}"><i></i>${esc(p.handle)} <small>${s === 'thinking' ? (groupRun.kind === 'debate' ? 'arguing…' : 'thinking…') : s === 'summarizing' ? 'summing up…' : s === 'done' ? '✓' : s === 'error' ? 'failed' : ''}</small></span>`; }).join('') +
      '<button class="b-btn ghost" data-gstop>Stop</button>';
    if (!groupLive.isConnected) $('feed').appendChild(groupLive);
    scrollDown();
  }
  $('feed').addEventListener('click', e => { if (e.target.closest('[data-gstop]') && groupRun) api.group.stop(groupRun.id || undefined); });
  api.group.onProgress(ev => {
    if (!groupRun) return;
    if (ev.id && !groupRun.id) groupRun.id = ev.id;
    if (ev.status === 'start' || (ev.status === 'done' && !ev.agent)) return;
    renderGroupLive(ev);
  });
  const endGroup = () => { groupRun = null; groupLive?.remove(); groupLive = null; setBusy(false); setTopStatus('STANDBY'); renderFeed(); };
  async function runHuddle(text, agents) {
    const s = state.settings.huddle || {};
    let list = agents.length >= 2 ? agents : (s.agents || ['neodela', 'lyte', 'flash']);
    list = list.filter(id => personas.some(p => p.id === id) && state.access?.[id]?.mode !== 'blocked').slice(0, 4);
    if (list.length < 2) { setTopStatus('A HUDDLE NEEDS 2+ AGENTS YOU CAN USE', 'err'); return setTimeout(() => setTopStatus('STANDBY'), 3000); }
    const synth = agents.length >= 2 ? list[0] : (s.synth && state.access?.[s.synth]?.mode !== 'blocked' ? s.synth : list[0]);
    const conv = await api.conv.append({ role: 'user', content: text });
    groupRun = { kind: 'huddle', agents: [...list, ...(list.includes(synth) ? [] : [synth])], status: {} };
    setBusy(true); setTopStatus('HUDDLE', 'live'); renderGroupLive();
    const r = await api.group.huddle({ convId: conv.id, agents: list, synth });
    endGroup();
    if (!r.ok) { setTopStatus(r.error ? 'HUDDLE FAILED' : 'NO REPLIES', 'err'); setTimeout(() => setTopStatus('STANDBY'), 3000); }
  }
  function openDebate(topic = '') {
    const usable = personas.filter(p => !p.legacy && state.access?.[p.id]?.mode !== 'blocked');
    const opt = (sel) => usable.map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
    $('dbPro').innerHTML = opt(usable[0]?.id); $('dbCon').innerHTML = opt(usable[1]?.id || usable[0]?.id);
    $('dbJudge').innerHTML = '<option value="">No judge</option>' + opt(usable[2]?.id || usable[0]?.id);
    $('dbTopic').value = topic; $('dbNote').textContent = ''; $('debateModal').hidden = false; $('dbTopic').focus();
  }
  $('debateModal').addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target === $('debateModal')) $('debateModal').hidden = true; });
  $('dbStart').addEventListener('click', async () => {
    const opts = { topic: $('dbTopic').value, pro: $('dbPro').value, con: $('dbCon').value, judge: $('dbJudge').value, rounds: +$('dbRounds').value, convId: state.conv.active?.messages?.length ? state.conv.active.id : null };
    if (opts.topic.trim().length < 4) { $('dbNote').className = 'note err'; $('dbNote').textContent = 'What should they debate?'; return; }
    if (opts.pro === opts.con) { $('dbNote').className = 'note err'; $('dbNote').textContent = 'Pick two different agents.'; return; }
    $('debateModal').hidden = true;
    groupRun = { kind: 'debate', agents: [opts.pro, opts.con, ...(opts.judge ? [opts.judge] : [])], status: {} };
    setBusy(true); setTopStatus('DEBATE', 'live');
    const r = await api.group.debate(opts);
    if (r.convId && r.convId !== state.conv.active?.id) await api.conv.select(r.convId);
    endGroup();
    if (!r.ok) { setTopStatus('DEBATE FAILED', 'err'); setTimeout(() => setTopStatus('STANDBY'), 3000); }
  });

  // ↻ / ⌘R: ask again (optionally with another agent). Every answer is kept: ‹ 1/3 ›.
  async function regenerate(personaId) {
    if (current) return;
    const conv = state.conv.active;
    const msgs = conv?.messages || [];
    const last = msgs[msgs.length - 1];
    if (!last || last.role !== 'assistant' || last.local) return;
    const history = msgs.slice(0, -1);
    const lastUser = [...history].reverse().find(m => m.role === 'user');
    if (!lastUser) return;
    if (personaId && personaId !== state.settings.activePersona) await setActive(personaId);
    const p = personaId ? persona(personaId) : persona(last.persona || state.settings.activePersona);
    const mentions = window.NexusChat.parseMentions(lastUser.content || '', personas, catalog);
    reader.stop();
    await reply({ conv: { ...conv, messages: history }, persona: p, features: mentions.features, regenerate: true });
  }
  // v3.3.2: edit your own message (optionally asking again) or delete it with its answer
  async function editMine(conv, m, text, again) {
    if (current && (again || current.convId === conv.id)) return { ok: false, error: 'Wait for the answer to finish first.' };
    const nextAi = conv.messages.slice(conv.messages.indexOf(m) + 1).find(x => x.role === 'assistant');
    const r = await api.conv.editMessage(conv.id, m.ts, text, again);
    if (!r?.ok) return r;
    if (again) {
      const p = persona(nextAi?.persona || state.settings.activePersona) || active();
      const mentions = window.NexusChat.parseMentions(text, personas, catalog);
      reader.stop();
      await reply({ conv: r.conv, persona: p, features: mentions.features });
    }
    return r;
  }
  async function deleteMine(conv, m) {
    if (current && current.convId === conv.id) return;
    if (!confirm('Delete this message and its answer?')) return;
    const r = await api.conv.deleteMessage(conv.id, m.ts);
    if (r && r.ok === false) alert(r.error);
  }
  function stop() { if (current) api.abort(current.requestId); }

  api.onChunk(({ requestId, text }) => {
    if (!current || current.requestId !== requestId) return;
    current.text += text;
    current.view.setText(current.text);
    orb.pulse(Math.min(.25, text.length / 60));
    scrollDown();
  });
  api.onChatEvent(ev => {
    if (!current || current.requestId !== ev.requestId) return;
    if (ev.type === 'status') {
      const s = View.statusText(ev, binding(current.persona).providerLabel);
      current.view.setStatus(s);
      if (s.text && ev.status !== 'writing') setTopStatus(s.text.toUpperCase().slice(0, 34), 'live');
      else if (ev.status === 'writing') setTopStatus('TRANSMITTING', 'live');
      if (ev.status === 'tool') orb.pulse(.4);
    } else if (ev.type === 'activity') current.view.activity(ev.activity);
    scrollDown();
  });
  api.onConfirm(c => {
    if (!current || current.requestId !== c.requestId) return;
    current.view.confirm(c, approve => api.confirmReply(c.callId, approve));
    orb.pulse(.6);
    scrollDown(true);
  });

  function setBusy(b) {
    const btn = $('btnSend');
    btn.textContent = b ? 'STOP' : 'SEND';
    btn.classList.toggle('stop', b);
    orb.setMode(b ? 'thinking' : 'idle');
    if (b) setTopStatus('TRANSMITTING', 'live');
  }

  // ---------- Dictation
  async function dictate() {
    if (capture.listening) return capture.stop();
    speaker.stop(); reader.stop();
    $('btnMic').classList.add('live'); setTopStatus('LISTENING', 'live'); orb.setMode('listening');
    try {
      const text = await capture.start();
      const cmd = text && window.NexusChat.stopCommand(text);
      if (cmd) { $('input').value = ''; setTopStatus(cmd); setTimeout(() => setTopStatus('STANDBY'), 1500); return; }
      const spokenTo = text && window.NexusChat.spokenAgent(text);
      if (spokenTo) await setActive(spokenTo.persona);
      if (text) { $('input').value = text; await send({ spoken: true }); }
      else setTopStatus(text === '' ? "DIDN'T CATCH THAT" : 'STANDBY');
    } catch (e) {
      setTopStatus('VOICE FAULT', 'err');
      await api.conv.append({ role: 'assistant', persona: active().id, content: e.message, error: true });
    } finally {
      $('btnMic').classList.remove('live');
      if (!current) orb.setMode('idle');
    }
  }
  $('btnMic').addEventListener('click', dictate);

  // ---------- Composer + @mention menu
  const input = $('input');
  function autosize() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 140) + 'px'; }
  let menuItems = [], menuSel = 0;
  function mentionQuery() {
    const m = input.value.slice(0, input.selectionStart).match(/(^|\s)@([a-z0-9.]*)$/i);
    return m ? m[2].toLowerCase() : null;
  }
  function updateMentions() {
    const q = mentionQuery();
    if (q === null) return hideMentions();
    const groups = [['huddle', '◍', 'ask several agents at once'], ['debate', '⚖', 'two agents argue it out']].filter(([g]) => q && g.startsWith(q) || q === '').map(([g, icon, desc]) => ({ kind: 'group', g, icon, desc }));
    menuItems = [...window.NexusChat.mentionCandidates(q, personas, active(), catalog), ...groups];
    if (!menuItems.length) return hideMentions();
    menuSel = Math.min(menuSel, menuItems.length - 1);
    let lastKind = '';
    $('mentionMenu').innerHTML = menuItems.map((it, i) => {
      const head = it.kind !== lastKind ? `<div class="mention-head">${it.kind === 'agent' ? 'AGENTS' : it.kind === 'group' ? 'AGENTS TOGETHER' : `${esc(active().handle.toUpperCase())} FEATURES`}</div>` : '';
      lastKind = it.kind;
      if (it.kind === 'group') return `${head}<div class="mention-item ${i === menuSel ? 'sel' : ''}" data-i="${i}"><b class="f-at">${it.icon}</b>@${it.g}<small>${esc(it.desc)}</small></div>`;
      if (it.kind === 'agent') {
        const p = it.p;
        return `${head}<div class="mention-item ${i === menuSel ? 'sel' : ''}" data-i="${i}">
          <i style="color:${p.color};background:${p.color}"></i>@${esc(p.handle)}
          ${p.agentic ? `<span class="m-badge" style="color:${p.color}">AGENT</span>` : ''}${p.legacy ? '<span class="m-badge">CLASSIC</span>' : ''}
          <small>${esc(p.legacy ? p.name : p.tag)}</small></div>`;
      }
      const f = it.f;
      return `${head}<div class="mention-item feat ${i === menuSel ? 'sel' : ''} ${it.available ? '' : 'off'}" data-i="${i}">
        <b class="f-at">@</b>${esc(f.id)}${f.web ? '<span class="m-badge">WEB</span>' : ''}${f.custom ? '<span class="m-badge">YOURS</span>' : ''}
        <small>${it.available ? esc(f.does || f.desc) : 'not on ' + esc(active().handle)}</small></div>`;
    }).join('');
    $('mentionMenu').hidden = false;
  }
  function hideMentions() { $('mentionMenu').hidden = true; menuItems = []; menuSel = 0; }
  function pickMention(i) {
    const it = menuItems[i]; if (!it) return;
    const word = it.kind === 'agent' ? it.p.handle : it.kind === 'group' ? it.g : it.f.id;
    const pos = input.selectionStart;
    const before = input.value.slice(0, pos).replace(/@([a-z0-9.]*)$/i, '@' + word + ' ');
    input.value = before + input.value.slice(pos);
    input.selectionStart = input.selectionEnd = before.length;
    hideMentions(); if (it.kind === 'agent') setActive(it.p.id); input.focus();
  }
  $('mentionMenu').addEventListener('mousedown', e => { const it = e.target.closest('.mention-item'); if (it) { e.preventDefault(); pickMention(+it.dataset.i); } });
  input.addEventListener('input', () => { autosize(); updateMentions(); updateLinks(); });
  input.addEventListener('keydown', e => {
    if (linkItems.length && !$('linkMenu').hidden) {
      if (e.key === 'ArrowDown') { e.preventDefault(); linkSel = (linkSel + 1) % linkItems.length; return updateLinks(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); linkSel = (linkSel - 1 + linkItems.length) % linkItems.length; return updateLinks(); }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); return pickLink(linkSel); }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return hideLinks(); }
    }
    if (menuItems.length && !$('mentionMenu').hidden) {
      if (e.key === 'ArrowDown') { e.preventDefault(); menuSel = (menuSel + 1) % menuItems.length; return updateMentions(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); menuSel = (menuSel - 1 + menuItems.length) % menuItems.length; return updateMentions(); }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); return pickMention(menuSel); }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return hideMentions(); }
    }
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  });
  $('btnSend').addEventListener('click', () => send());
  async function toggleOmni() {
    state.settings = (await api.setSettings({ omnibrief: !state.settings.omnibrief })).settings;
    refreshAgent();
  }
  $('omniToggle').addEventListener('click', toggleOmni);
  $('webChip').addEventListener('click', () => settings.open('connectors'));
  $('featChip').addEventListener('click', () => {
    const pos = input.selectionStart, v = input.value;
    const pre = v.slice(0, pos) + (pos && !/\s$/.test(v.slice(0, pos)) ? ' @' : '@');
    input.value = pre + v.slice(pos); input.focus(); input.selectionStart = input.selectionEnd = pre.length;
    updateMentions();
  });
  $('lookChip').addEventListener('click', look);
  $('btnAttach').addEventListener('click', async () => addResults(await api.files.pick()));
  input.addEventListener('paste', e => {
    const files = [...(e.clipboardData?.files || [])];
    if (!files.length) return;
    e.preventDefault();
    for (const f of files.slice(0, 6)) stage(f.arrayBuffer().then(buf => api.files.addData(f.name || 'pasted', f.type, new Uint8Array(buf))), { name: f.name || 'pasted image' });
  });
  let dragDepth = 0;
  $('shell').addEventListener('dragenter', e => { if (e.dataTransfer?.types?.includes('Files')) { dragDepth++; $('dropVeil').hidden = false; } });
  $('shell').addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('dropVeil').hidden = true; } });
  $('shell').addEventListener('dragover', e => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
  $('shell').addEventListener('drop', e => {
    e.preventDefault(); dragDepth = 0; $('dropVeil').hidden = true;
    const files = [...(e.dataTransfer?.files || [])].slice(0, 6);
    for (const f of files) stage(api.files.add([f]).then(r => r[0]), { name: f.name });
    input.focus();
  });
  api.onHudAttach(({ attachments: list = [], errors = [] }) => {
    for (const a of list) staged.push({ ...a, tmp: 't' + Math.random().toString(36).slice(2) });
    renderStaged();
    if (errors.length) { setTopStatus(errors[0].toUpperCase().slice(0, 40), 'err'); setTimeout(() => setTopStatus('STANDBY'), 4000); }
    input.focus();
  });

  // "Hey Nexus" chip: glow = listening, dim = off, amber = needs a permission or the helper
  function renderWake() {
    const w = state.wake || {}, chip = $('wakeChip');
    chip.classList.toggle('on', !!w.enabled && !w.error);
    chip.classList.toggle('live', !!w.listening);
    chip.classList.toggle('warn', !!w.enabled && !!w.error || (!w.supported && !!w.enabled));
    chip.title = !w.supported ? '"Hey Nexus" needs the NexusCore helper (npm run build:helper)'
      : w.error ? `"Hey Nexus": ${w.error}` : w.enabled ? (w.listening ? '"Hey Nexus" is listening (on this Mac only) · click to turn off' : '"Hey Nexus" is on · paused while you talk to Nexus') : 'Turn on "Hey Nexus"';
  }
  $('wakeChip').addEventListener('click', async () => {
    if (!state.wake?.supported) return settings.open('voice');
    state.wake = await api.wake.set(!state.wake.enabled); renderWake();
  });

  // ⋯ menu: export + feedback
  $('btnChatMenu').addEventListener('click', e => { e.stopPropagation(); $('chatMenu').querySelector('.cm-mission').hidden = state.conv.active?.kind !== 'mission'; $('chatMenu').hidden = !$('chatMenu').hidden; });
  document.addEventListener('click', e => { if (!e.target.closest('.chat-menu-wrap')) $('chatMenu').hidden = true; });
  // 3.7: the ⋯ menu shows the beta section to beta testers and admins (incognito when that switch is on)
  $('btnChatMenu').addEventListener('click', () => {
    const ch = flagsState.channel || flagsState.realChannel || 'stable', beta = ch !== 'stable' || Object.values(flagsState.flags || {}).some(f => f.on && f.stage && f.stage !== 'all');
    { const c = document.querySelector('#chatMenu [data-continue]'); if (c) { c.hidden = !betaOn('continue_on'); c.querySelector('small').textContent = navigator.userAgent.includes('Windows') ? 'to your Mac' : 'to your PC'; } }   // 3.10
    const sec = document.querySelector('#chatMenu .cm-beta'); if (sec) { sec.hidden = !beta && !betaOn('incognito'); sec.querySelector('[data-incognito]').hidden = !betaOn('incognito'); sec.querySelector('[data-betareport]').hidden = !beta; const h = sec.querySelector('[data-bhead]'); if (h) h.textContent = beta ? 'MORE · BETA TESTERS' : 'MORE'; }
  }, true);
  // 3.8: write the answer you wanted (it goes with this example, to train Nexus)
  function correctAnswer(m) {
    const box = document.createElement('div'); box.className = 'modal'; box.innerHTML = `<div class="modal-box" style="width:min(560px,94%);gap:10px"><b>✏️ A better answer</b>
      <div class="note">Write what Nexus should have said. It's added to this example (with personal details removed) to help train Nexus models.</div>
      <textarea id="caText" rows="8"></textarea><div class="row" style="justify-content:flex-end;gap:6px"><button class="ghost-btn" data-ca="x">Cancel</button><button class="ghost-btn primary" data-ca="go">Send</button></div></div>`;
    document.body.appendChild(box); const ta = box.querySelector('#caText'); ta.value = m.content || ''; ta.focus();
    box.addEventListener('click', async e => {
      const b = e.target.closest('[data-ca]'); if (!b && e.target !== box) return;
      if (!b || b.dataset.ca === 'x') return box.remove();
      const r = await api.training.correct(m.trainRef, ta.value); box.remove();
      setTopStatus(r.ok ? 'THANKS · THAT HELPS TRAIN NEXUS' : (r.error || 'COULD NOT SEND').toUpperCase(), r.ok ? 'live' : 'err'); setTimeout(() => setTopStatus('STANDBY'), 2200);
    });
  }
  // 3.10 Backlinks (Obsidian-style): which chats link here, which this one links to, and chats about the same things
  async function showBacklinks(conv) {
    if (!conv) return;
    const r = await api.conv.backlinks(conv.id);
    const row = c => `<button class="bl-row" data-blopen="${esc(c.id)}"><b>${esc(c.title)}</b><small>${c.shared?.length ? 'both about ' + c.shared.map(esc).join(', ') + ' · ' : ''}${new Date(c.updated || Date.now()).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small></button>`;
    const sec = (h, list, empty) => `<div class="bl-sec"><div class="cm-head">${h} <span class="note">${list.length}</span></div>${list.length ? list.map(row).join('') : `<div class="note">${empty}</div>`}</div>`;
    const box = document.createElement('div'); box.className = 'modal'; box.innerHTML = `<div class="modal-box" style="width:min(520px,94%);gap:8px"><b>🔗 Backlinks · ${esc(conv.title || 'This chat')}</b>
      ${sec('LINKED FROM', r.linked || [], 'No chats link here yet. Type # in a chat to link another chat.')}
      ${sec('LINKS TO', r.linksTo || [], 'This chat doesn\'t link to any others.')}
      ${sec('ABOUT THE SAME THINGS', r.similar || [], 'Nothing similar yet.')}
      ${(r.space || []).length ? sec('IN THE SAME SPACE', r.space, '') : ''}
      <div class="row" style="justify-content:space-between"><button class="ghost-btn" data-blmap>🗺 See it on the mind map</button><button class="ghost-btn" data-blx>Close</button></div></div>`;
    document.body.appendChild(box);
    box.addEventListener('click', e => {
      const o = e.target.closest('[data-blopen]'); if (o) { box.remove(); return api.conv.open(o.dataset.blopen); }
      if (e.target.closest('[data-blmap]')) { box.remove(); return api.mindmap.open(); }
      if (e.target.closest('[data-blx]') || e.target === box) box.remove();
    });
  }
  async function betaReport(feature = '') {
    const flags = Object.entries(flagsState.flags || {}).filter(([, f]) => f.on && f.stage !== 'all');
    // 3.7: one tap — 👍 it works / 👎 it doesn't (both go to Apoji Admin → Beta), or write a bug report
    const box = document.createElement('div'); box.className = 'modal'; box.innerHTML = `<div class="modal-box" style="width:min(460px,92%);gap:10px"><b>💬 Beta feedback</b>
      <div class="note">Pick the feature and tap. A bug report also sends the version, your computer, the beta features you have on and the last answer's details, straight to the Apoji Team.</div>
      <select id="brFeat">${flags.map(([k, f]) => `<option value="${esc(k)}" ${k === feature ? 'selected' : ''}>${esc(f.title || k)}</option>`).join('')}<option value="beta_lab">Something else in beta</option></select>
      <div class="row" style="gap:6px"><button class="ghost-btn" data-br="up" style="flex:1">👍 Works well</button><button class="ghost-btn" data-br="down" style="flex:1">👎 Not great</button></div>
      <textarea id="brText" rows="3" placeholder="Anything to add? Describe a bug here and press Send bug report (optional)"></textarea>
      <div class="row" style="justify-content:flex-end;gap:6px"><span class="note" id="brNote" style="flex:1"></span><button class="ghost-btn" data-br="x">Close</button><button class="ghost-btn primary" data-br="go">🐞 Send bug report</button></div></div>`;
    document.body.appendChild(box);
    box.addEventListener('click', async e => {
      const b = e.target.closest('[data-br]'); if (!b && e.target !== box) return;
      if (!b || b.dataset.br === 'x') return box.remove();
      const thanks = t => { box.remove(); setTopStatus(t, 'live'); setTimeout(() => setTopStatus('STANDBY'), 2500); };
      if (b.dataset.br === 'up' || b.dataset.br === 'down') {
        b.disabled = true; const r = await api.flags.thumb(box.querySelector('#brFeat').value, b.dataset.br === 'up', box.querySelector('#brText').value);
        if (r.ok) return thanks('BETA FEEDBACK SENT · THANK YOU'); b.disabled = false; box.querySelector('#brNote').textContent = r.error; return;
      }
      b.disabled = true; const r = await api.flags.report(box.querySelector('#brText').value, box.querySelector('#brFeat').value);
      if (r.ok) { box.remove(); setTopStatus('BETA REPORT SENT · THANK YOU', 'live'); setTimeout(() => setTopStatus('STANDBY'), 2500); }
      else { b.disabled = false; box.querySelector('#brNote').textContent = r.error; }
    });
  }
  // 4.2.0 Session replays (anonymous; Settings → General → Usage replays)
  api.replay?.info?.().then(i => {
    if (!window.NexusReplay || !i) return;
    let on = i.on; api.onSettings?.(st => { on = st?.replays !== false; });
    const screenName = () => {
      const m = [...document.querySelectorAll('.modal:not([hidden]), .overlay:not([hidden]), [role="dialog"]:not([hidden])')].filter(x => x.offsetParent !== null || getComputedStyle(x).position === 'fixed').pop();
      if (m) { const tab = m.querySelector('[data-tab].on, [data-tab].active, .tab.on'); return (m.id || 'dialog') + (tab?.dataset?.tab ? ':' + tab.dataset.tab : ''); }
      return state.conv?.active?.kind === 'mission' ? 'mission' : 'chat';
    };
    window.NexusReplay.start({ app: i.app, version: i.version, device: i.device, enabled: () => on, screen: screenName, variants: () => i.variants, send: p => api.replay.save(p) });
  }).catch(() => {});
  // 4.3.0 Live Spaces: picking a Space shows its dashboard on the empty chat screen
  async function paintSpaceLive() {
    const el = $('spaceLive'); if (!el) return;
    if (!spaceFilter || !api.spaceLive) { el.hidden = true; return; }
    const L = await api.spaceLive(spaceFilter).catch(() => null); if (!L || spaceFilter !== L.id) { el.hidden = true; return; }
    const when = t => new Date(t).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
    el.style.setProperty('--sc', L.color || 'var(--accent)');
    el.innerHTML = `<div class="sl-head"><i></i><b>${esc(L.name)}</b>${L.goal ? `<span>${esc(L.goal)}</span>` : ''}${L.due ? `<em class="${L.daysLeft <= 3 ? 'soon' : ''}">${L.daysLeft >= 0 ? `due in ${L.daysLeft} day${L.daysLeft === 1 ? '' : 's'}` : 'past due'}</em>` : ''}</div>
      <div class="sl-grid">
        <div><h5>REVIEW</h5>${L.decks.length ? L.decks.map(k => `<button class="sl-row" data-sldeck="${esc(k.id)}"><span>${esc(k.name)}</span><small>${k.due ? `<b>${k.due}</b> due` : 'all caught up'}${k.test ? ` · test ${esc(k.test)}` : ''}</small></button>`).join('') : '<p class="note">Link decks to this Space (right-click it → Project).</p>'}</div>
        <div><h5>COMING UP</h5>${L.reminders.length ? L.reminders.map(r => `<button class="sl-row" data-slconv="${esc(r.convId)}"><span>${esc(r.text)}</span><small>${esc(when(r.at))}</small></button>`).join('') : '<p class="note">No reminders here.</p>'}</div>
        <div><h5>RECENT CHATS <small>${L.total}</small></h5>${L.chats.map(c => `<button class="sl-row" data-slconv="${esc(c.id)}"><span>${esc(c.title)}</span></button>`).join('') || '<p class="note">No chats yet.</p>'}</div>
      </div>${L.memory ? `<p class="note">This Space remembers ${L.memory} thing${L.memory === 1 ? '' : 's'}.</p>` : ''}`;
    el.hidden = false;
  }
  $('spaceLive')?.addEventListener('click', e => {
    const c = e.target.closest('[data-slconv]'); if (c) return document.querySelector(`#history .conv[data-id="${CSS.escape(c.dataset.slconv)}"]`)?.click();
    if (e.target.closest('[data-sldeck]')) return openStudy('home');
  });
  // 4.3.0 Classroom mode
  async function openClasses() { if (!window.NexusClass) return; const decks = await api.study.forClass?.().catch(() => []) || []; window.NexusClass.open({ rpc: (fn, args) => api.cloud.rpc(fn, args), toast, myDecks: () => decks, onFeed: t => api.cloud.rpc('feed_post', { p_kind: 'class', p_text: t }).catch(() => {}) }); }
  window.openClasses = openClasses; window.toast = toast;
  // 4.3.0 Weekly report card + seasonal events
  async function openReport() {
    if (!window.NexusReport) return;
    const r = await api.report.week().catch(() => null); if (!r) return toast('Could not build your report card.');
    window.NexusReport.open(r, { save: async rect => { const o = await api.report.save(rect); if (o?.ok) toast('Saved your report card ✓'); } });
  }
  const evEsc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function eventHtml(e) {
    const left = Math.max(0, Math.ceil((new Date(e.ends_at) - Date.now()) / 864e5)), starts = Math.ceil((new Date(e.starts_at) - Date.now()) / 864e5);
    const done = e.quests.filter(q => q.claimed).length;
    return `<div class="ev-card" style="--ev:${evEsc(e.color || '#7fd8ff')}"><div class="ev-head"><b>❄ ${evEsc(e.name)}</b><span>${e.live ? `${left} day${left === 1 ? '' : 's'} left` : `starts in ${starts} day${starts === 1 ? '' : 's'}`}</span></div>
      <div class="ev-blurb">${evEsc(e.blurb)}</div>
      ${e.quests.map(q => `<div class="ev-q ${q.claimed ? 'done' : ''}"><span>${q.claimed ? '✓' : '○'} ${evEsc(q.text)}</span><small>${q.claimed ? 'done' : e.live ? `${q.progress}/${q.n}` : ''}</small><i style="width:${Math.round(q.progress / q.n * 100)}%"></i></div>`).join('')}
      <div class="ev-foot">${e.rewarded ? '🎁 Reward earned: wear it from Profile → Cirkts shop' : `${done}/${e.quests.length} done · reward: <span class="nxp-frame-name">${evEsc((window.NexusCosmetics?.item?.(e.reward)?.name) || 'event frame')}</span>`}</div></div>`;
  }
  async function openEvents() {
    document.querySelectorAll('.ev-back').forEach(x => x.remove());
    const back = document.createElement('div'); back.className = 'ev-back';
    back.innerHTML = '<div class="ev-sheet"><div class="ev-title">SEASONAL EVENTS</div><div class="ev-body">Loading…</div><button class="ghost-btn" data-x="close">Close</button></div>';
    back.addEventListener('click', e => { if (e.target === back || e.target.closest('[data-x="close"]')) back.remove(); });
    document.body.appendChild(back);
    const r = await api.events.state().catch(e => ({ ok: false, error: e.message })), body = back.querySelector('.ev-body');
    body.innerHTML = !r.signedIn && r.ok === false && !r.error ? 'Sign in to your Nexus account (Settings → Profile) to join events.' : r.error ? evEsc(r.error)
      : r.list.length ? r.list.map(eventHtml).join('') + '<div class="note">Progress counts from when you first opened the event. Quests are claimed for you when they are done.</div>' : 'No events right now. Check back soon!';
  }
  window.openReport = openReport; window.openEvents = openEvents;
  // 4.2.0 Share a chat as a link: a read-only copy on the Nexus website. Only the words go (no pictures, files or memory).
  async function shareLink(conv) {
    if (!conv?.messages?.length) return toast('This chat is empty.');
    const ok = confirm(`Share "${conv.title || 'this chat'}" as a link?\n\nAnyone with the link can read this chat (not your pictures, files or memory). You can stop sharing anytime in Settings → Profile → Shared links.`);
    if (!ok) return;
    const r = await api.share.create(conv.id);
    if (!r.ok) return toast(r.error || 'Couldn’t make the link.');
    toast('🔗 Link copied: ' + r.url.replace(/^https:\/\//, ''));
  }
  $('chatMenu').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    $('chatMenu').hidden = true;
    if (b.dataset.feedback !== undefined) return settings.open('general', 'feedback');
    if (b.dataset.betareport !== undefined) return betaReport();
    if (b.dataset.backlinks !== undefined) return showBacklinks(state.conv.active);
    if (b.dataset.sharelink !== undefined) return shareLink(state.conv.active);   // 4.2.0
    if (b.dataset.summarize !== undefined) return summarizeChat(state.conv.active);
    if (b.dataset.findchat !== undefined) return openFind();
    if (b.dataset.remindchat !== undefined) return remindModal(state.conv.active);
    if (b.dataset.continue !== undefined) {   // 3.10 (beta): send this chat to your other computer
      const c = state.conv.active; if (!c?.messages?.length) return;
      setTopStatus('SENDING TO YOUR OTHER COMPUTER…', 'live');
      const r = await api.handoff.send(c.id);
      setTopStatus(r.ok ? 'SENT · IT OPENS ON YOUR OTHER COMPUTER' : (r.error || 'COULD NOT SEND').toUpperCase(), r.ok ? 'live' : 'err'); setTimeout(() => setTopStatus('STANDBY'), 3500); return;
    }
    if (b.dataset.incognito !== undefined) { await api.conv.newChat?.({ incognito: true }); return; }
    if (b.dataset.mission !== undefined) return openMission();
    if (b.dataset.watch !== undefined) return openWatch();
    if (b.dataset.debate !== undefined) return openDebate();
    if (b.dataset.study !== undefined) return openStudy();
    if (b.dataset.mexport) return shareMission(state.conv.active.id, b.dataset.mexport);
    const conv = state.conv.active;
    if (!conv?.messages?.length) { setTopStatus('NOTHING TO EXPORT', 'err'); return setTimeout(() => setTopStatus('STANDBY'), 2000); }
    setTopStatus('EXPORTING…', 'live');
    const r = await api.exportChat(conv.id, b.dataset.export);
    if (r.ok) { setTopStatus('SAVED · ' + r.path.split('/').pop().toUpperCase().slice(0, 28)); api.reveal(r.path); }
    else setTopStatus(r.canceled ? 'STANDBY' : 'EXPORT FAILED', r.canceled ? '' : 'err');
    setTimeout(() => setTopStatus('STANDBY'), 3500);
  });

  // 3.7 beta Second Look: attach the disagreement to the answer it's about
  api.onSecondLook?.(async ({ convId, head, note, by }) => {
    const conv = convId ? await api.conv.get?.(convId) : state.conv.active; if (!conv) return;
    const m = [...conv.messages].reverse().find(x => x.role === 'assistant' && String(x.content || '').startsWith(head.slice(0, 80)));
    if (!m?.ts) return;
    await api.conv.patchWidget(conv.id, m.ts, 'secondLook', { note, by, at: Date.now() });
    if (state.conv.active?.id === conv.id) { const am = state.conv.active.messages.find(x => x.ts === m.ts); if (am) am.widget = { ...(am.widget || {}), secondLook: { note, by } }; renderFeed(); }
  });
  api.access.onChange(a => { state.access = a; refreshAgent(); if (!$('agentMenu').hidden) renderAgentMenu(); });
  api.update.onChange(u => { state.update = u; renderBanners(); });
  api.wake.onChange(w => { state.wake = w; renderWake(); });
  api.onFeatures(({ catalog: c, personas: ps }) => { catalog.splice(0, catalog.length, ...c); personas = ps; settings.setPersonas?.(ps); refreshAgent(); });
  api.onPersonas(p => { personas = p; settings.setPersonas?.(p); refreshAgent(); renderHistory(); });

  // ---------- Keybinds
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!$('palette').hidden) { closePalette(); return; }
      if (!$('onboard').hidden) return;
      if (!$('missionModal').hidden) { $('missionModal').hidden = true; return; }
      if (!$('watchModal').hidden) { $('watchModal').hidden = true; return; }
      if (!$('debateModal').hidden) { $('debateModal').hidden = true; return; }
      if (!$('studyModal').hidden) { closeStudy(); return; }
      if (!$('citeModal').hidden) { $('citeModal').hidden = true; return; }
      if (document.querySelector('.space-editor')) { document.querySelector('.space-editor').remove(); return; }
      if (!$('agentMenu').hidden) { $('agentMenu').hidden = true; return; }
      if (settings.isOpen()) return settings.close();
      if (capture.listening) return capture.cancel();
      if (current) return stop();
      speaker.stop(); reader.stop();
      return api.hide();
    }
    if (!(window.nexusPlatform?.win ? e.ctrlKey && !e.altKey : e.metaKey)) return;   // 3.5: Ctrl on Windows
    const k = e.key.toLowerCase();
    if (k === ',') { e.preventDefault(); return settings.open(); }
    if (k === 'k') { e.preventDefault(); return togglePalette(); }
    if (k === 'n') { e.preventDefault(); return newChat(); }
    if (k === 'd') { e.preventDefault(); return dictate(); }
    if (k === 'b') { e.preventDefault(); return toggleOmni(); }
    if (k === 'r') { e.preventDefault(); return regenerate(); }
    if (/^[1-9]$/.test(k)) { const p = personas.filter(x => !x.legacy && !x.beta)[+k - 1]; if (p) { e.preventDefault(); setActive(p.id); } }
  });
  $('btnHide').addEventListener('click', () => api.hide());
  $('btnMin')?.addEventListener('click', () => api.windowCtl('min'));   // 4.4.4
  $('btnMax')?.addEventListener('click', () => api.windowCtl('max'));

  // ---------- Settings overlay
  const settings = window.NexusSettings.mount({
    api, boot, esc, get personas() { return personas; }, providers, speaker, orb, catalog,
    get settings() { return state.settings; }, set settings(v) { state.settings = v; },
    get keys() { return state.keys; }, set keys(v) { state.keys = v; },
    get hotkeys() { return state.hotkeys; }, set hotkeys(v) { state.hotkeys = v; },
    get cloud() { return state.cloud; }, set cloud(v) { state.cloud = v; renderAccountChip(); renderBanners(); },
    get access() { return state.access; }, get update() { return state.update; }, set update(v) { state.update = v; renderBanners(); },
    get wake() { return state.wake; }, set wake(v) { state.wake = v; renderWake(); },
    get spaces() { return state.conv?.spaces || []; },
    active, applyTheme, onAgentChange: refreshAgent, onHotkeys: showQuickHint, startTour: () => startTour(), openWatch: c => openWatch(c),
    openWrapped: () => openWrapped(), onSkin: sk => orb.setSkin(sk)
  });
  $('btnSettings').addEventListener('click', () => settings.open());

  function prettyAccel(a) {
    if (window.nexusPlatform?.win) return (a || '').replace('CommandOrControl', 'Ctrl').replace('Command', 'Ctrl').replace('Control', 'Ctrl');   // 3.5 Windows: Ctrl+Shift+N
    return (a || '').replace('CommandOrControl', '⌘').replace('Command', '⌘').replace('Control', '⌃').replace('Alt', '⌥').replace('Shift', '⇧').replace(/\+/g, '').replace('Space', ' Space');
  }
  function showQuickHint() {
    $('quickHint').innerHTML = `<kbd>${esc(prettyAccel(state.settings.hotkeyQuickChat))}</kbd> Quick Chat · <kbd>${esc(prettyAccel(state.settings.hotkeyQuick))}</kbd> Quick Ask by voice · <kbd>${esc(prettyAccel(state.settings.hotkeyScreen || 'Alt+Shift+S'))}</kbd> ask about your screen`;
  }

  // ---------- Nexus account chip + announcements
  function renderAccountChip() {
    const a = state.cloud.account;
    const chip = $('accountChip');
    if (a.signedIn) {
      const name = a.username || a.email || 'Nexus user';
      const pic = /^https:\/\//.test(a.avatar || '') ? a.avatar.replace(/["'()\\]/g, '') : '';
      const crown = a.owner ? '<i class="av-crown" title="Owner">👑</i>' : '';   // 3.4.1: the Owner's crown here too
      chip.innerHTML = `${pic ? `<span class="avatar img" style="background-image:url('${pic}')">${crown}</span>` : `<span class="avatar">${esc(name[0].toUpperCase())}${crown}</span>`}<span class="ac-name">${esc(name)}</span>${a.beta ? '<span class="ac-badge">BETA</span>' : ''}${a.comped ? '<span class="ac-badge">COMPED</span>' : ''}`;
    } else chip.innerHTML = `<span class="avatar off">?</span><span class="ac-name">Sign in to Nexus</span>`;
    chip.title = state.cloud.lastError || (a.signedIn ? 'Nexus account' : 'Optional: sign in with your web Nexus account');
  }
  $('accountChip').addEventListener('click', () => settings.open('account'));
  // v2.2: maintenance from the admin portal. Says what's down (the app blocks it now), when it's back, and if you're
  // an admin who can keep using it.
  function maintBanners() {
    const EVERY = ['global', 'all', 'app', 'everything', 'desktop', 'mac'], PHONE = ['phone', 'n28c', 'companion', 'mobile'], SPACES = ['spaces', 'shared_spaces', 'sharedspaces', 'shared spaces'];
    const admin = !!state.cloud.account?.admin, agents = (personas || []).map(p => p.id);
    return (state.cloud.maintenance || []).map(m => {
      const sc = String(m.scope).toLowerCase(), icon = m.type === 'emergency' ? '🚨' : m.type === 'outage' ? '⚠️' : '🛠';
      const what = EVERY.includes(sc) ? "Nexus '28" : PHONE.includes(sc) ? 'N28C on your phone' : SPACES.includes(sc) ? 'Shared Spaces' : agents.includes(sc) ? '@' + sc : '@' + sc + ' (feature)';
      let until = '';
      if (m.endsAt) { const min = Math.round((new Date(m.endsAt) - Date.now()) / 60e3); until = min <= 0 ? ' Back any minute.' : min < 60 ? ` Back in ~${min} min.` : ` Back in ~${Math.round(min / 60)} h.`; }
      return { id: 'm-' + sc, kind: 'warn', text: `${icon} ${what} is down for maintenance${m.message ? ': ' + m.message.trim().replace(/([^.!?…])$/, '$1.') : '.'}${until}${admin && m.adminBypass !== false ? ' (You\'re an admin, so it still works for you.)' : ''}` };
    });
  }
  function modBanner() {
    const m = state.cloud.account?.moderation; if (!m || m.status === 'active') return '';
    if (m.status === 'suspended' && m.suspended_until && new Date(m.suspended_until) < Date.now()) return '';
    return `Your Nexus account is ${m.status}${m.suspended_until ? ' until ' + new Date(m.suspended_until).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''}${m.reason ? ': ' + m.reason : ''}. The free Nexus key, Shared Spaces and N28C are off until then; your own API keys still work.`;
  }
  // The Apoji Team replied to your feedback
  api.feedbackInbox?.onUnread?.(() => {});
  function renderBanners() {
    const dismissed = state.settings.dismissedAnnouncements || [];
    const u = state.update;
    const items = [
      ...bgConfirms.map(c => ({ id: 'c-' + c.callId, kind: 'confirm', text: `${c.source}: ${c.label}${c.detail ? ' — ' + c.detail : ''}`, callId: c.callId })),
      ...(briefBanner ? [{ id: 'brief', kind: 'brief', text: '☀ Your Morning Brief is ready.' }] : []),
      
      ...(u.newer && !u.skipped ? [{ id: 'update', kind: 'update', text: u.ready ? `Nexus '28 v${u.latest} is downloaded. Restart to update (or it updates the next time Nexus quits).` : u.downloading ? `Downloading Nexus '28 v${u.latest}${u.progress ? ` (${u.progress}%)` : ''}…` : `Nexus '28 v${u.latest} is available. You have v${u.current}.`, u }] : []),
      ...maintBanners(),
      ...(modBanner() ? [{ id: 'mod', kind: 'warn', text: modBanner() }] : []),
      ...state.cloud.announcements.filter(a => a.pinned || !dismissed.includes(a.id)).map(a => ({ id: a.id, kind: 'info', text: a.message, title: a.title, style: a.style, url: a.url, label: a.label, pinned: a.pinned })),   // 4.0.3: styles, a button, pinned ones can't be dismissed
      // 3.10: the Terms (once per version) and "help train Nexus?" (asked once; beta testers aren't asked, they always share)
      ...(state.settings.onboarded && window.NexusTerms && state.settings.termsSeen !== window.NexusTerms.TERMS.version ? [{ id: 'terms', kind: 'act', text: state.settings.termsSeen ? `📜 We updated the Terms (version ${window.NexusTerms.TERMS.version}). Take a look when you have a minute.` : "📜 Using Nexus '28 means agreeing to the Terms & Conditions.", btns: [{ act: 'terms-read', label: 'Read', ghost: true }, { act: 'terms-ok', label: 'OK' }] }] : []),
      ...(dlAsk ? [{ id: 'dlask', kind: 'act', text: `Your plan uses a Local connection, so Nexus will keep all your data in ${dlAsk.defaultName} on this computer, starting the next time it opens.`, btns: [{ act: 'dl-now', label: 'Move now' }, { act: 'dl-pick', label: 'Choose a folder' }, { act: 'dl-ok', label: 'OK' }] }] : []),   // 4.4.3
      ...(trainAsk ? [{ id: 'trainask', kind: 'act', text: '🧠 Help make Nexus smarter? Share your chats (personal details removed) to train Nexus. You can stop any time. +100 Cirkts and the Trainer achievement.', btns: [{ act: 'train-more', label: 'Learn more', ghost: true }, { act: 'train-no', label: 'No thanks', ghost: true }, { act: 'train-yes', label: 'Yes, help' }] }] : []),
      // v2.3: broadcasts from the Apoji Team
      ...(state.cloud.broadcasts || []).filter(b => !dismissed.includes('bc-' + b.id)).map(b => ({ id: 'bc-' + b.id, kind: 'info', text: `📡 ${b.title}${b.body ? ' · ' + b.body : ''}`, url: b.url }))
    ];
    $('banners').innerHTML = items.map(b => `<div class="banner ${b.kind} ${b.style ? 'ann-' + esc(b.style) : ''}" data-id="${esc(String(b.id))}"><span class="b-dot"></span><span>${b.title ? `<b>${esc(b.title)}</b> ` : ''}${esc(b.text)}</span>${b.kind === 'update' ? (b.u?.ready ? '<button class="b-btn" data-upopen>Restart now</button>' : b.u?.downloading ? '' : `<button class="b-btn" data-upopen>${b.u?.auto ? 'Update' : 'Download'}</button><button class="b-btn ghost" data-upskip>Skip</button>`) : ''}${b.kind === 'confirm' ? `<button class="b-btn ghost" data-deny="${esc(b.callId)}">Deny</button><button class="b-btn" data-approve="${esc(b.callId)}">Approve</button>` : ''}${b.kind === 'brief' ? '<button class="b-btn ghost" data-briefread>Read it to me</button><button class="b-btn" data-briefopen>Open</button><button class="b-x" title="Dismiss">×</button>' : ''}${b.kind === 'whatsnew' ? '<button class="b-btn ghost" data-newtour>Take the tour</button><button class="b-btn" data-newpal>Try ⌘K</button><button class="b-x" title="Dismiss">×</button>' : ''}${b.kind === 'info' && b.url ? `<button class="b-btn" data-bcopen="${esc(b.url)}">${esc(b.label || 'Open')}</button>` : ''}${b.kind === 'info' && !b.pinned ? '<button class="b-x" title="Dismiss">×</button>' : ''}${b.btns ? b.btns.map(x => `<button class="b-btn ${x.ghost ? 'ghost' : ''}" data-bact="${x.act}">${esc(x.label)}</button>`).join('') : ''}</div>`).join('');
  }
  // 3.11: every outside link in this window opens in your browser ("Get a key ↗" did nothing: the window blocks navigation)
  document.addEventListener('click', e => {
    const a = e.target.closest?.('a[href]'); if (!a || e.defaultPrevented) return;
    const href = a.dataset.ext && /^https?:/.test(a.dataset.ext) ? a.dataset.ext : a.getAttribute('href');
    if (/^https?:\/\//i.test(href || '')) { e.preventDefault(); api.openExternal(href); }
  });
  let trainAsk = false;   // 3.10
  let dlAsk = null;   // 4.4.3
  api.agentTasks?.onCount?.(n => { const b = $('taskBadge'); if (b) { b.hidden = !n; b.textContent = n; } });
  api.dataLoc?.onAsk?.(d => { dlAsk = d; renderBanners(); });
  api.training?.onAsk?.(() => { trainAsk = true; renderBanners(); });
  // 4.7.0: say plainly when you're offline, instead of things spinning
  const netChip = () => {
    let el = $('netChip');
    if (navigator.onLine) { el?.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'netChip'; el.className = 'banner net-chip'; el.setAttribute('role', 'status');
      el.innerHTML = '<span class="b-dot"></span><span><b>You\'re offline.</b> Local models, your chats, flashcards and Jots still work. The free Nexus key, web search and sync come back when you\'re online.</span>';
      $('banners').before(el); }
  };
  window.addEventListener('online', netChip); window.addEventListener('offline', netChip); netChip();
  $('banners').addEventListener('click', async e => {
    const act = e.target.closest('[data-bact]')?.dataset.bact;
    if (act === 'terms-read') return settings.open('terms');
    if (act === 'terms-ok') { const r = await api.terms.accept(); if (r?.settings) state.settings = r.settings; return renderBanners(); }
    if (act === 'train-more') return settings.open('training');
    if (act === 'dl-now') { dlAsk = null; renderBanners(); return api.dataLoc.restart(); }
    if (act === 'dl-pick') { dlAsk = null; renderBanners(); return settings.open('subscription'); }
    if (act === 'dl-ok') { dlAsk = null; return renderBanners(); }
    if (act === 'train-yes' || act === 'train-no') {
      trainAsk = false; renderBanners();
      await api.training.consent(act === 'train-yes');   // yes: +100 points and the Trainer achievement (its toast says so)
      return;
    }
    if (e.target.closest('[data-upopen]')) return api.update.open();
    const bo = e.target.closest('[data-bcopen]'); if (bo) return /^https:\/\//.test(bo.dataset.bcopen) && api.openExternal?.(bo.dataset.bcopen);
    const ap = e.target.closest('[data-approve],[data-deny]');
    if (ap) { const id = ap.dataset.approve || ap.dataset.deny; api.confirmReply(id, !!ap.dataset.approve); removeBg(id); return; }
    if (e.target.closest('[data-briefopen]')) { const id = briefBanner?.convId; briefBanner = null; renderBanners(); return id && api.conv.open(id); }
    if (e.target.closest('[data-briefread]')) { const t = briefBanner?.text; return t && speaker.speak(t, 'read'); }
    if (e.target.closest('.banner.brief .b-x')) { briefBanner = null; return renderBanners(); }
    if (e.target.closest('.banner.whatsnew')) {
      const b = e.target.closest('button'); if (!b) return;
      api.setSettings({ seenWhatsNew: VER }).then(r => { state.settings = r.settings; renderBanners(); });
      if (b.dataset.newtour !== undefined) startTour();
      if (b.dataset.newpal !== undefined) openPalette();
      return;
    }
    if (e.target.closest('[data-upskip]')) { state.update = { ...state.update, skipped: true }; api.update.skip(state.update.latest); return renderBanners(); }
    const b = e.target.closest('.b-x'); if (!b) return;
    const raw = b.closest('.banner').dataset.id, id = raw.startsWith('bc-') ? raw : +raw;
    state.settings.dismissedAnnouncements = [...(state.settings.dismissedAnnouncements || []), id];
    api.cloud.dismiss(id); renderBanners();
  });
  function removeBg(callId) { const i = bgConfirms.findIndex(c => c.callId === callId); if (i >= 0) { bgConfirms.splice(i, 1); renderBanners(); } }
  api.onBgConfirm(c => { bgConfirms.push(c); renderBanners(); orb.pulse(.6); });
  api.onBgConfirmDone(({ callId }) => removeBg(callId));
  api.brief.onReady(b => { briefBanner = b; renderBanners(); });

  // ---------- Missions (background Paragon jobs)
  // Mission templates: pick one, fill the blanks, the goal writes itself.
  let mtData = { builtin: [], mine: [] }, mtSel = null;
  async function openMission(templateId) {
    if (mission && !['done', 'error'].includes(mission.status)) { $('missionCard').scrollIntoView({ block: 'nearest' }); return; }
    $('missionModal').hidden = false; $('missionNote').textContent = ''; $('missionNote').className = 'note';
    mtData = await api.missions.templates();
    mtSel = null; renderTemplates();
    if (templateId) pickTemplate(templateId); else $('missionGoal').focus();
  }
  const allTemplates = () => [...mtData.builtin, ...mtData.mine];
  function renderTemplates() {
    $('mtList').innerHTML = allTemplates().map(t => `<button class="mt-chip ${mtSel?.id === t.id ? 'sel' : ''} ${t.custom ? 'mine' : ''}" data-mt="${esc(t.id)}" title="${esc(t.desc || t.goal)}"><span>${esc(t.icon)}</span>${esc(t.name)}${t.custom ? `<i data-mtdel="${esc(t.id)}" title="Delete template">×</i>` : ''}</button>`).join('');
  }
  function fillGoal() {
    if (!mtSel) return;
    const vals = {}; $('mtFields').querySelectorAll('input').forEach(i => { vals[i.dataset.k] = i.value.trim(); });
    $('missionGoal').value = mtSel.goal.replace(/\{([a-z][\w]{0,20})\}/gi, (m, k) => vals[k] || m);
  }
  function pickTemplate(id) {
    mtSel = allTemplates().find(t => t.id === id) || null;
    renderTemplates();
    if (!mtSel) { $('mtFields').hidden = true; return; }
    $('missionMinutes').value = String(mtSel.minutes || 20);
    const fields = mtSel.fields || [];
    $('mtFields').hidden = !fields.length;
    $('mtFields').innerHTML = fields.map(f => `<label><span>${esc(f.label || f.key)}</span><input data-k="${esc(f.key)}" placeholder="${esc(f.placeholder || '')}"></label>`).join('');
    fillGoal();
    ($('mtFields').querySelector('input') || $('missionGoal')).focus();
  }
  $('mtFields').addEventListener('input', fillGoal);
  $('mtList').addEventListener('click', async e => {
    const del = e.target.closest('[data-mtdel]');
    if (del) { e.stopPropagation(); mtData.mine = (await api.missions.removeTemplate(del.dataset.mtdel)).mine; if (mtSel?.id === del.dataset.mtdel) mtSel = null; return renderTemplates(); }
    const b = e.target.closest('[data-mt]'); if (!b) return;
    if (mtSel?.id === b.dataset.mt) { mtSel = null; $('mtFields').hidden = true; renderTemplates(); return; }
    pickTemplate(b.dataset.mt);
  });
  $('mtSave').addEventListener('click', async () => {
    const goal = (mtSel && !mtSel.custom ? mtSel.goal : $('missionGoal').value).trim();
    const name = (mtSel && !mtSel.custom ? mtSel.name + ' (mine)' : goal.split(/[.,:;\n]/)[0]).slice(0, 32);
    const r = await api.missions.saveTemplate({ name, goal, minutes: +$('missionMinutes').value, icon: '★' });
    $('missionNote').className = 'note ' + (r.ok ? 'ok' : 'err');
    $('missionNote').textContent = r.ok ? `Saved "${name}". Use {blanks} in the goal for parts you change each time.` : r.error;
    if (r.ok) { mtData.mine = r.mine; renderTemplates(); }
  });
  $('missionModal').addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target === $('missionModal')) $('missionModal').hidden = true; });
  $('missionStart').addEventListener('click', async () => {
    $('missionNote').className = 'note'; $('missionNote').textContent = 'Starting…';
    if (/\{[a-z][\w]{0,20}\}/i.test($('missionGoal').value)) { $('missionNote').className = 'note err'; $('missionNote').textContent = 'Fill in the blanks first.'; return; }
    const then = [...document.querySelectorAll('#mtChain textarea')].map(t => t.value.trim()).filter(Boolean);
    const r = await api.missions.start($('missionGoal').value, +$('missionMinutes').value, then);
    if (r.ok) $('mtChain').innerHTML = '';
    if (!r.ok) { $('missionNote').className = 'note err'; $('missionNote').textContent = r.error; return; }
    mission = r.state; $('missionModal').hidden = true; $('missionGoal').value = ''; renderMission();
  });
  // ---------- Focus timer (v2.1): blocks of focus + breaks; the orb turns amber and counts down; notifications wait
  let focusSt = { on: false }, focusTick = null;
  const fmt = ms => { const t = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
  function paintFocus() {
    const s = focusSt, btn = $('focusBtn');
    clearInterval(focusTick);
    btn.classList.toggle('on', !!s.on); btn.classList.toggle('brk', s.phase === 'break');
    if (!s.on) { $('focusLbl').textContent = 'Focus'; btn.title = 'Focus timer: work in blocks, Nexus holds notifications, earn points'; orb.setColor(active().color); $('orbLabel').textContent = active().handle.toUpperCase(); return; }
    const draw = () => {
      const left = s.paused ? s.left : s.endsAt - Date.now();
      $('focusLbl').textContent = (s.paused ? '⏸ ' : '') + fmt(left);
      $('orbLabel').textContent = `${s.phase === 'focus' ? 'FOCUS' : 'BREAK'} ${fmt(left)}`;
    };
    orb.setColor(s.phase === 'focus' ? '#ffb547' : '#5ce1ff');
    btn.title = `${s.phase === 'focus' ? 'Focusing' : 'On a break'} · block ${s.block} of ${s.blocks}${s.held ? ` · ${s.held} notification${s.held === 1 ? '' : 's'} held` : ''}`;
    draw(); if (!s.paused) focusTick = setInterval(draw, 1000);
  }
  api.focus.onState(st => { focusSt = st; paintFocus(); if (!$('focusPop')?.hidden) openFocus(null, true); });
  api.focus.state().then(st => { focusSt = st; paintFocus(); });
  function openFocus(anchor, refresh) {
    let pop = $('focusPop');
    if (!pop) { pop = document.createElement('div'); pop.id = 'focusPop'; pop.className = 'focus-pop'; pop.hidden = true; document.body.appendChild(pop);
      document.addEventListener('mousedown', e => { if (!pop.hidden && !pop.contains(e.target) && !e.target.closest('#focusBtn, [data-menufocus]')) pop.hidden = true; });
      pop.addEventListener('click', async e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.min) { pop.querySelectorAll('[data-min]').forEach(x => x.classList.toggle('sel', x === b)); return; }
        if (b.id === 'fStart') { const min = +pop.querySelector('[data-min].sel').dataset.min; focusSt = await api.focus.start({ minutes: min, breakMinutes: min >= 50 ? 10 : 5, blocks: +$('fBlocks').value, task: $('fTask').value }); paintFocus(); pop.hidden = true; return; }
        if (b.id === 'fPause') focusSt = await api.focus.pause(); if (b.id === 'fResume') focusSt = await api.focus.resume(); if (b.id === 'fSkip') focusSt = await api.focus.skip();
        if (b.id === 'fStop') { await api.focus.stop(); focusSt = { on: false }; pop.hidden = true; }
        paintFocus(); if (!pop.hidden) openFocus(null, true);
      }); }
    if (!refresh && !pop.hidden && anchor) { pop.hidden = true; return; }
    const s = focusSt;
    pop.innerHTML = s.on ? `<div class="fp-head">${s.phase === 'focus' ? '◷ FOCUSING' : '☕ BREAK'} · BLOCK ${s.block} / ${s.blocks}</div>${s.task ? `<div class="fp-task">${esc(s.task)}</div>` : ''}
        <div class="fp-time">${fmt(s.paused ? s.left : s.endsAt - Date.now())}</div><div class="fp-note">${s.held ? `${s.held} notification${s.held === 1 ? '' : 's'} waiting for your break` : 'Nexus notifications wait until your break.'}</div>
        <div class="fp-row">${s.paused ? '<button id="fResume">Resume</button>' : '<button id="fPause">Pause</button>'}<button id="fSkip">${s.phase === 'focus' ? 'Skip to break' : 'Skip break'}</button><button id="fStop" class="danger">Stop</button></div>`
      : `<div class="fp-head">◷ FOCUS TIMER</div><input id="fTask" placeholder="What are you working on? (optional)" maxlength="80">
        <div class="fp-row">${[[25, '25 min'], [50, '50 min'], [90, '90 min']].map(([m, l], i) => `<button data-min="${m}" class="${i === 0 ? 'sel' : ''}">${l}</button>`).join('')}</div>
        <label class="fp-note">Blocks <select id="fBlocks">${[1, 2, 3, 4, 6].map(n => `<option ${n === 4 ? 'selected' : ''}>${n}</option>`).join('')}</select> with short breaks between</label>
        <div class="fp-note">Nexus holds its notifications (Mac and phone) while you focus. +5 Cirkts per block.</div><button id="fStart" class="primary">Start focusing</button>`;
    const r = ($('focusBtn').offsetParent ? $('focusBtn') : $('barMenuBtn')).getBoundingClientRect();   // the timer button only shows while it runs
    pop.style.left = Math.max(10, Math.min(window.innerWidth - 290, r.left + r.width / 2 - 140)) + 'px'; pop.style.bottom = (window.innerHeight - r.top + 8) + 'px';
    pop.hidden = false; if (!s.on) setTimeout(() => $('fTask')?.focus(), 30);
  }

  // Mission chains: extra steps that start one after another
  const chainRow = (v = '') => { const n = $('mtChain').children.length + 2; const d = document.createElement('div'); d.className = 'mt-step'; d.innerHTML = `<span>Then ${n}</span><textarea rows="2" placeholder="Next step, e.g. Turn that research into an outline">${esc(v)}</textarea><button class="link-btn danger" title="Remove">✕</button>`; d.querySelector('button').onclick = () => { d.remove(); [...$('mtChain').children].forEach((x, i) => { x.querySelector('span').textContent = `Then ${i + 2}`; }); }; $('mtChain').appendChild(d); return d; };
  $('mtThen').addEventListener('click', () => { if ($('mtChain').children.length < 4) chainRow().querySelector('textarea').focus(); });
  $('mtRod').addEventListener('click', () => {
    if (!$('missionGoal').value.trim()) $('missionGoal').value = 'Research: ';
    $('mtChain').innerHTML = ''; chainRow('Turn that research into a clear outline with sections and key points.'); chainRow('Write a full draft from the outline. Keep it clear and well-organized, and list the sources.');
    $('missionGoal').focus();
  });
  const mmss = ms => { const t = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
  function renderMission() {
    const m = mission, el = $('missionCard');
    if (!m) { el.hidden = true; return; }
    el.hidden = false;
    const live = !['done', 'error'].includes(m.status);
    const pct = Math.min(100, (m.elapsed / m.budget) * 100);
    el.className = 'mission-card s-' + m.status;
    el.innerHTML = `<div class="mc-top"><span class="mc-flag">⚑</span><b class="mc-title"></b>
        <span class="mc-time">${live ? `${mmss(m.elapsed)} / ${mmss(m.budget)}` : m.status === 'error' ? 'STOPPED' : 'DONE'}</span></div>
      <div class="mc-bar"><i style="width:${live ? pct : 100}%"></i></div>
      <div class="mc-bottom"><span class="mc-act"></span>
        ${m.status === 'running' ? '<button class="b-btn ghost" data-m="pause">Pause</button>' : ''}${m.status === 'paused' ? '<button class="b-btn ghost" data-m="resume">Resume</button>' : ''}
        ${live && m.status !== 'reporting' ? '<button class="b-btn ghost" data-m="end">End</button>' : ''}
        <button class="b-btn" data-m="open">${live ? 'Watch' : 'Open report'}</button>${live ? '' : '<button class="b-btn ghost" data-m="share">Share ▾</button><button class="b-x" data-m="dismiss" title="Dismiss">×</button>'}</div>
      <div class="mc-share" hidden><button data-mx="pdf">PDF</button><button data-mx="docx">Word</button><button data-mx="md">Markdown</button><button data-mx="copy">Copy text</button></div>`;
    el.querySelector('.mc-title').textContent = m.title;
    el.querySelector('.mc-act').textContent = m.status === 'paused' ? 'Paused' : m.activity || '';
  }
  async function shareMission(convId, format, btn) {
    if (format === 'copy') { const t = await api.missions.reportText(convId); nxCopy(t).catch(() => {}); setTopStatus('REPORT COPIED'); return setTimeout(() => setTopStatus('STANDBY'), 1800); }
    setTopStatus('SAVING REPORT…', 'live');
    const r = await api.missions.exportReport(convId, format);
    if (r.ok) { setTopStatus('SAVED · ' + r.path.split('/').pop().toUpperCase().slice(0, 30)); api.reveal(r.path); }
    else setTopStatus(r.canceled ? 'STANDBY' : 'EXPORT FAILED', r.canceled ? '' : 'err');
    setTimeout(() => setTopStatus('STANDBY'), 2500);
  }
  $('missionCard').addEventListener('click', e => { const b = e.target.closest('[data-mx]'); if (b && mission) { e.stopPropagation(); shareMission(mission.convId, b.dataset.mx); } });
  $('missionCard').addEventListener('click', async e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    const a = b.dataset.m;
    if (a === 'open') return mission && api.conv.open(mission.convId);
    if (a === 'share') { const sh = $('missionCard').querySelector('.mc-share'); sh.hidden = !sh.hidden; return; }
    if (a === 'dismiss') { mission = await api.missions.dismiss(); return renderMission(); }
    mission = await api.missions[a](); renderMission();
  });
  api.missions.onState(m => { mission = m; renderMission(); });

  // ---------- Study (flashcards + spaced repetition)
  function renderStudyChip(st) { const n = st?.stats?.due || 0; $('studyDue').hidden = !n; $('studyDue').textContent = n; $('menuDue').hidden = !n; $('menuDue').textContent = n > 99 ? '99+' : n; $('studyChip').title = n ? `${n} flashcard${n === 1 ? '' : 's'} due · Study and Shared Spaces` : 'Study: flashcards and Shared Spaces'; $('studyChip').classList.toggle('on', n > 0); }
  const writePanel = window.NexusWrite.mount({ api, personas: () => personas });
  const people = window.NexusPeople?.mount({ api, toast: t => { setTopStatus(String(t).toUpperCase().slice(0, 70), 'live'); setTimeout(() => setTopStatus('STANDBY'), 2600); } });   // 4.0
  // a badge on ☰ → People for friend requests and Space invites (checked every few minutes when signed in)
  async function peopleBadge() { if (!state.cloud?.signedIn && !(await api.cloud.state().catch(() => null))?.account?.signedIn) return; const [f, i] = await Promise.all([api.social.friends(), api.social.invites()]); const n = (f.ok ? (f.incoming || []).length : 0) + (i.ok ? (i.list || []).length : 0); const el = $('peopleN'); if (el) { el.hidden = !n; el.textContent = n; } }
  setTimeout(() => peopleBadge().catch(() => {}), 9000); setInterval(() => peopleBadge().catch(() => {}), 4 * 60e3);
  const meetingPanel = window.NexusMeeting.mount({ api, personas: () => personas, openChat: async cid => { await api.conv.select(cid); } });
  const projectPanel = window.NexusProject.mount({ api,
    openChat: async cid => { await api.conv.select(cid); },
    newChatIn: async sid => { spaceFilter = sid; await api.conv.new({ spaceId: sid }); renderHistory(); $('input').focus(); },
    startMission: goal => { openMission(); setTimeout(() => { $('missionGoal').value = goal; $('missionGoal').focus(); }, 80); } });
  const studyPanel = window.NexusStudy.mount({ api, personas: () => personas, onChange: renderStudyChip });
  function openStudy(view, id) { studyPanel.open(['make', 'spaces', 'space'].includes(view) ? view : 'home', id); }
  api.study?.onOpen?.(() => openStudy('home'));      // the "Study slot" notification
  api.shared?.onOpen?.(id => openStudy('space', id));
  function closeStudy() { studyPanel.close(); }
  // Bottom bar actions (v2.0): everything you start, one click away
  // v2.6: the bottom bar's actions live in a ☰ menu (the focus timer stays visible while it runs)
  function toggleActMenu(open = $('actMenu').hidden) { $('actMenu').hidden = !open; $('barMenuBtn').setAttribute('aria-expanded', String(open)); $('barMenuBtn').classList.toggle('open', open); if (open) { if ($('amFind')) { $('amFind').value = ''; filterActMenu(); $('amFind').focus(); } else $('actMenu').querySelector('button')?.focus(); } }
  // 4.8.2: type to find something in the ☰ menu; Enter opens the first match
  function filterActMenu() {
    const q = ($('amFind')?.value || '').trim().toLowerCase(); let head = null, any = false;
    for (const el of $('actMenu').children) {
      if (el.classList.contains('am-head')) { if (head) head.classList.toggle('am-miss', !any); head = el; any = false; continue; }
      if (!el.classList.contains('act-btn')) continue;
      const hit = !q || el.textContent.toLowerCase().includes(q); el.classList.toggle('am-miss', !hit); if (hit) any = true;
    }
    if (head) head.classList.toggle('am-miss', !any);
  }
  $('amFind')?.addEventListener('input', filterActMenu);
  $('amFind')?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('actMenu').querySelector('.act-btn:not(.am-miss)')?.click(); } });
  $('barMenuBtn').addEventListener('click', e => { e.stopPropagation(); toggleActMenu(); });
  // v2.7.1: one menu at a time. Close the ☰ menu on any outside click/tap, Escape, the agent menu or Settings opening.
  document.addEventListener('pointerdown', e => { if (!$('actMenu').hidden && !e.target.closest('#actMenu, #barMenuBtn')) toggleActMenu(false); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('actMenu').hidden) { toggleActMenu(false); $('barMenuBtn').focus(); } });
  $('agentBtn').addEventListener('click', () => toggleActMenu(false));
  { const open = settings.open; settings.open = (...a) => { toggleActMenu(false); $('agentMenu').hidden = true; return open(...a); }; }
  $('actMenu').addEventListener('keydown', e => {
    const items = [...$('actMenu').querySelectorAll('button')], i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.stopPropagation(); toggleActMenu(false); $('barMenuBtn').focus(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  });
  $('barActions').addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    if (b.closest('#actMenu')) toggleActMenu(false);
    const a = b.dataset.act;
    if (a === 'mission') return openMission();
    if (a === 'classes') return openClasses();   // 4.3.0
    if (a === 'report') return openReport();
    if (a === 'events') return openEvents();
    const input = $('input');
    if (a === 'debate') return openDebate(input.value.trim());
    if (a === 'watch') return openWatch();
    if (a === 'routines') return settings.open('routines');
    if (a === 'reminders') return remindersList();
    if (a === 'goals') return goalsModal();
    if (a === 'people') return people?.open();
    if (a === 'inbox') return inboxModal();
    if (a === 'study') return openStudy();
    if (a === 'mindmap') return api.mindmap.open();
    if (a === 'tasks') return api.agentTasks.open();   // 4.4.3
    if (a === 'hacker') return api.hacker.open();      // 4.4.4
    if (a === 'command') return api.command.open();    // 4.8.0
    if (a === 'news') return newsPanel();              // 4.6.0
    if (a === 'family') { window.NexusHome?.open('family'); return settings.open('home'); }   // 4.5.0
    if (a === 'focus') return openFocus(b);
    if (a === 'write') return writePanel.open();
    if (a === 'meeting') return meetingPanel.open();
    if (a === 'huddle') { if (!/^@huddle\b/i.test(input.value)) input.value = '@huddle ' + input.value.replace(/^@\w+\s*/, ''); autosize(); input.focus(); input.setSelectionRange(input.value.length, input.value.length); setTopStatus('HUDDLE: TYPE YOUR QUESTION, ENTER', 'live'); setTimeout(() => setTopStatus('STANDBY'), 3500); }
  });
  renderStudyChip(boot.study);
  api.missions.templates().then(d => { mtData = d; }).catch(() => {});

  // ---------- Watch mode
  let watches = boot.watches || [], wmPick = null;
  async function openWatch(condition = '') {
    $('watchModal').hidden = false; $('wmNote').textContent = ''; $('wmNote').className = 'note';
    $('wmCondition').value = condition || $('wmCondition').value;
    $('wmInterval').value = String(state.settings.watch?.interval || 15); $('wmMinutes').value = String(state.settings.watch?.minutes || 30);
    $('wmWindows').innerHTML = '<div class="note">Loading windows…</div>';
    const r = await api.watch.windows();
    if (!r.ok || !r.windows.length) { $('wmWindows').innerHTML = `<div class="note err">${esc(r.error || "No windows to watch. If this keeps happening, check Screen Recording permission for Nexus '28.")}</div>`; return; }
    wmPick = r.windows[0];
    $('wmWindows').innerHTML = r.windows.map((w, i) => `<button class="wm-win ${i === 0 ? 'sel' : ''}" data-i="${i}">${w.thumb ? `<img src="${w.thumb}" alt="">` : '<span class="wm-ph">▢</span>'}
      <span>${w.icon ? `<img class="wm-ic" src="${w.icon}" alt="">` : ''}${esc(w.name)}</span></button>`).join('');
    $('wmWindows').onclick = e => { const b = e.target.closest('.wm-win'); if (!b) return; wmPick = r.windows[+b.dataset.i]; $('wmWindows').querySelectorAll('.wm-win').forEach(n => n.classList.toggle('sel', n === b)); };
    $('wmCondition').focus();
  }
  $('watchModal').addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target === $('watchModal')) $('watchModal').hidden = true; });
  $('wmStart').addEventListener('click', async () => {
    if (!wmPick) return;
    let cond = $('wmCondition').value.trim();
    if (cond && !/^(tell|let|notify|ping|alert)\b/i.test(cond)) cond = 'tell me when ' + cond;
    const r = await api.watch.start({ windowId: wmPick.id, title: wmPick.name, condition: cond, interval: +$('wmInterval').value, minutes: +$('wmMinutes').value });
    if (!r.ok) { $('wmNote').className = 'note err'; $('wmNote').textContent = r.error; return; }
    api.setSettings({ watch: { interval: +$('wmInterval').value, minutes: +$('wmMinutes').value } });
    $('watchModal').hidden = true; $('wmCondition').value = '';
  });
  function renderWatches() {
    const el = $('watchCards');
    el.innerHTML = watches.map(w => {
      const live = w.status === 'watching';
      const left = Math.max(0, w.until - Date.now());
      const tag = live ? `${Math.ceil(left / 60000)} MIN LEFT` : w.status === 'hit' ? 'SPOTTED' : w.status === 'stopped' ? 'STOPPED' : 'ENDED';
      const stats = `${w.checks} look${w.checks === 1 ? '' : 's'} · ${w.localOnly ? 'no AI needed' : `${w.aiChecks} AI check${w.aiChecks === 1 ? '' : 's'}`}`;
      return `<div class="watch-card s-${w.status}" data-id="${esc(w.id)}"><div class="wc-top"><span class="wc-eye">👁</span><b>${esc(w.title || w.app || 'Window')}</b><span class="wc-tag">${tag}</span></div>
        <div class="wc-cond">${esc(w.condition)}</div>
        <div class="wc-bottom"><span>${live ? stats : esc(w.why || '') + ' · ' + stats}</span>${live ? '<button class="b-btn ghost" data-w="stop">Stop</button>' : '<button class="b-x" data-w="dismiss" title="Dismiss">×</button>'}</div></div>`;
    }).join('');
  }
  $('watchCards').addEventListener('click', async e => {
    const b = e.target.closest('[data-w]'); if (!b) return;
    const id = b.closest('.watch-card').dataset.id;
    if (b.dataset.w === 'stop') await api.watch.stop(id); else watches = await api.watch.dismiss(id);
    renderWatches();
  });
  api.watch.onState(list => { watches = list; renderWatches(); });
  api.watch.onHit(w => { chime(); orb.pulse(1); setTopStatus('👁 ' + (w.why || 'SPOTTED').toUpperCase().slice(0, 40), 'live'); setTimeout(() => setTopStatus('STANDBY'), 5000); });
  setInterval(() => { if (watches.some(w => w.status === 'watching')) renderWatches(); }, 30000);

  // ---------- v1.7: beta flags, daily challenge, citations, homework, Wrapped
  let flagsState = boot.flags || { flags: {} };
  const flagOn = k => !!flagsState.flags?.[k]?.on;
  api.flags.onChange(f => { flagsState = f; renderDaily(); });
  async function renderDaily() {
    const pill = $('dailyPill');
    if (!flagOn('daily_challenge')) { pill.hidden = true; return; }
    const m = await api.metrics.summary(); const ch = m.challenge; if (!ch) return;
    if (ch.done) { pill.hidden = true; return; }   // 3.12: once it's done, the new-chat screen stops showing it (Settings → Profile still does)
    pill.hidden = false; pill.classList.toggle('done', ch.done);
    pill.innerHTML = `<span>${esc(ch.icon)}</span><b>Today's challenge:</b> ${esc(ch.text)} <em>${ch.done ? '✓ done' : `${ch.progress}/${ch.n} · +${ch.bonus} pts`}</em>${ch.streak > 1 ? ` <i>🔥${ch.streak}</i>` : ''}`;
  }
  $('dailyPill').addEventListener('click', () => settings.open('stats'));
  // 3.12: starter cards on an empty chat (like Test Run's): tap one to run it, or fill in the blank
  const STARTERS = [
    ['📚', 'Quiz me', 'on the causes of World War I', '@StudyMode quiz me on the causes of World War I', 'neodela'],
    ['📐', 'Help with homework', 'hints first, then the answer', '@Homework help me solve 3x + 7 = 22', 'flash'],
    ['🌐', 'What’s new in…', 'search the web with sources', '@Seek what are the latest discoveries about Mars?', 'lyte'],
    ['🃏', 'Make flashcards', 'for Spanish greetings', '@Magyk teach me 8 Spanish greetings with flashcards', 'neodela'],
    ['✍️', 'Improve my writing', 'clearer, same voice', 'Make this paragraph clearer without changing my voice: ', 'lyte'],
    ['💡', 'Brainstorm', 'ideas for a science fair project', '@Synergy give me ideas for a science fair project about plants', 'lyte'],
    ['🗓', 'Plan my week', 'from my goals and calendar', 'Help me plan my week. My goals are: ', 'paragon'],
    ['⏰', 'Remind me', 'Nexus brings the chat back', 'Remind me about this tomorrow at 9am', 'flash']
  ];
  function renderStarters() {
    const el = $('starters'); if (!el) return;
    if (state.settings.starters === false) { el.innerHTML = ''; return; }
    const ok = id => personas.some(p => p.id === id) && state.access[id]?.mode !== 'blocked';
    let x = new Date().getDate(); const pick = STARTERS.map(c => [c, (x = (x * 9301 + 49297) % 233280)]).sort((a, b) => a[1] - b[1]).map(c => c[0]).slice(0, 6);
    el.innerHTML = pick.map(([i, t, d, q, a]) => `<button class="starter" data-sq="${esc(q)}" data-sa="${ok(a) ? a : ''}"><b><span>${i}</span>${esc(t)}</b><small>${esc(d)}</small></button>`).join('');
  }
  $('starters')?.addEventListener('click', async e => {
    const b = e.target.closest('[data-sq]'); if (!b) return;
    if (b.dataset.sa && b.dataset.sa !== active().id) await setActive(b.dataset.sa);
    const input = $('input'); input.value = b.dataset.sq; autosize(); input.focus();
    if (!/[:…]\s*$/.test(b.dataset.sq)) send(); else input.setSelectionRange(input.value.length, input.value.length);
  });
  renderStarters();
  // ---------- 3.12: voice notes: record up to 5 minutes, it goes in as an attachment (playable) with what you said
  let vnote = null;
  async function startVoiceNote() {
    if (vnote) return;
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch { setTopStatus('MICROPHONE ACCESS WAS DENIED', 'err'); return; }
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(m => MediaRecorder.isTypeSupported(m)) || '';
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined), chunks = [], t0 = performance.now();
    const ac = new AudioContext(), an = ac.createAnalyser(); an.fftSize = 512; ac.createMediaStreamSource(stream).connect(an); const buf = new Float32Array(an.fftSize);
    vnote = { rec, cancelled: false }; $('vnoteBar').hidden = false; $('btnVNote').classList.add('on');
    const tick = () => { if (!vnote) return; an.getFloatTimeDomainData(buf); let q = 0; for (const v of buf) q += v * v; $('vnoteLvl').style.width = Math.min(100, Math.sqrt(q / buf.length) * 1200) + '%';
      const sec = (performance.now() - t0) / 1000; $('vnoteTime').textContent = `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`; if (sec > 300) return stopVoiceNote(); vnote.raf = requestAnimationFrame(tick); };
    tick();
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    rec.onstop = async () => {
      const cancelled = vnote?.cancelled, seconds = (performance.now() - t0) / 1000;
      stream.getTracks().forEach(t => t.stop()); ac.close().catch(() => {}); cancelAnimationFrame(vnote?.raf); vnote = null;
      $('vnoteBar').hidden = true; $('btnVNote').classList.remove('on');
      if (cancelled || seconds < 0.8) return;
      const tmp = { tmp: 't' + Math.random().toString(36).slice(2), kind: 'voice', name: 'Voice note', pending: true }; staged.push(tmp); renderStaged();
      const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
      const r = await api.voice.note(new Uint8Array(await blob.arrayBuffer()), blob.type, seconds);
      const i = staged.indexOf(tmp); if (i >= 0) staged.splice(i, 1, r.ok ? { ...r.attachment, tmp: tmp.tmp } : { ...tmp, pending: false, error: r.error || 'Couldn’t save the voice note' });
      renderStaged(); $('input').focus();
    };
    rec.start(250);
  }
  function stopVoiceNote(cancel) { if (!vnote) return; vnote.cancelled = !!cancel; if (vnote.rec.state !== 'inactive') vnote.rec.stop(); }
  $('btnVNote').addEventListener('click', () => vnote ? stopVoiceNote(false) : startVoiceNote());
  $('vnoteStop').addEventListener('click', () => stopVoiceNote(false));
  $('vnoteCancel').addEventListener('click', () => stopVoiceNote(true));

  // Homework helper: look at your screen, then hints one at a time.
  async function homework(text = 'Help me with this problem.') {
    if (!flagOn('homework_helper')) return;
    await look();
    $('input').value = '@Homework ' + text; autosize();
    api.homeworkUsed();
    send();
  }

  // Citation helper
  let ctSource = null, ctStyle = 'mla';
  async function openCite(url = '') {
    if (!flagOn('citations')) return;
    $('citeModal').hidden = false; $('ctNote').textContent = ''; $('ctForm').hidden = !ctSource;
    $('ctUrl').value = url; $('ctUrl').focus();
    renderCiteList();
    if (url) citeGo();
  }
  const ctFields = () => { const g = k => $('ctForm').querySelector(`[data-f="${k}"]`); return g; };
  function fillCite() {
    const g = ctFields(), c = ctSource;
    g('title').value = c.title || ''; g('authors').value = (c.authors || []).join(', '); g('site').value = c.site || '';
    g('date').value = c.date ? [c.date.y, c.date.m !== undefined ? String(c.date.m + 1).padStart(2, '0') : '', c.date.d ? String(c.date.d).padStart(2, '0') : ''].filter(Boolean).join('-') : '';
    $('ctForm').hidden = false; paintCite();
  }
  function readCite() {
    const g = ctFields();
    const ds = g('date').value.trim(); const dm = ds.match(/^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/);
    ctSource = { ...ctSource, title: g('title').value.trim(), authors: g('authors').value.split(/\s*(?:,|\n|;| and )\s*/).map(x => x.trim()).filter(Boolean), site: g('site').value.trim(),
      date: dm ? { y: +dm[1], ...(dm[2] ? { m: +dm[2] - 1 } : {}), ...(dm[3] ? { d: +dm[3] } : {}) } : null };
    return ctSource;
  }
  async function paintCite() {
    const f = await api.cite.format(readCite(), ctStyle);
    $('ctOut').textContent = f[ctStyle];
    $('ctStyle').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.s === ctStyle));
    const missing = [!ctSource.authors.length && 'author', !ctSource.date && 'date'].filter(Boolean);
    $('ctNote').className = 'note' + (missing.length ? ' warn' : ' ok');
    $('ctNote').textContent = missing.length ? `Couldn't find the ${missing.join(' or ')} on the page. Add it above if the page shows one.` : 'Looks complete. Double-check names and dates against the page.';
  }
  async function citeGo() {
    const url = $('ctUrl').value.trim(); if (!url) return;
    $('ctNote').className = 'note'; $('ctNote').textContent = 'Reading the page…';
    const r = await api.cite.fromUrl(url);
    if (!r.ok) { $('ctNote').className = 'note err'; $('ctNote').textContent = r.error; return; }
    ctSource = r.source; fillCite();
  }
  async function renderCiteList() {
    const { list, projects } = await api.cite.list();
    $('ctProjects').innerHTML = projects.map(p => `<option value="${esc(p)}">`).join('');
    if (!list.length) { $('ctList').innerHTML = ''; return; }
    const by = {}; list.forEach(c => (by[c.project] = by[c.project] || []).push(c));
    $('ctList').innerHTML = Object.entries(by).map(([p, items]) => `<div class="ct-proj"><div class="ct-ph"><b>${esc(p)}</b><small>${items.length} source${items.length === 1 ? '' : 's'}</small><button class="link-btn" data-bib="${esc(p)}">Copy ${ctStyle === 'apa' ? 'References' : ctStyle === 'chicago' ? 'Bibliography' : 'Works Cited'}</button></div>
      ${items.map(c => `<div class="ct-item"><span>${esc(c.title || c.url)}</span><small>${esc(c.site || '')}</small><button class="link-btn" data-edit="${esc(c.id)}">Edit</button><button class="link-btn danger" data-del="${esc(c.id)}">×</button></div>`).join('')}</div>`).join('');
  }
  $('citeModal').addEventListener('click', async e => {
    if (e.target.closest('[data-close]') || e.target === $('citeModal')) { $('citeModal').hidden = true; return; }
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'ctGo') return citeGo();
    if (b.id === 'ctBrowser') { $('ctNote').textContent = 'Checking your browser…'; const r = await api.cite.fromBrowser(); if (!r.ok) { $('ctNote').className = 'note err'; $('ctNote').textContent = r.error; return; } $('ctUrl').value = r.url; return citeGo(); }
    if (b.dataset.s) { ctStyle = b.dataset.s; paintCite(); renderCiteList(); return; }
    if (b.id === 'ctCopy') { nxCopy($('ctOut').textContent).catch(() => {}); if (ctSource) api.cite.used?.({ url: ctSource.url, title: ctSource.title });   // 4.2.0: copying counts for the Cite quest
      b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy'; }, 1200); return; }
    if (b.id === 'ctSave') { await api.cite.save({ ...readCite(), project: $('ctProject').value.trim() || 'My sources' }); b.textContent = 'Saved ✓'; setTimeout(() => { b.textContent = 'Save to list'; }, 1400); return renderCiteList(); }
    if (b.dataset.bib) { const t = await api.cite.bibliography(b.dataset.bib, ctStyle); nxCopy(t).catch(() => {}); api.cite.used?.({ title: 'works cited ' + b.dataset.bib }); b.textContent = 'Copied ✓'; return; }
    if (b.dataset.del) { await api.cite.remove(b.dataset.del); return renderCiteList(); }
    if (b.dataset.edit) { const { list } = await api.cite.list(); ctSource = list.find(c => c.id === b.dataset.edit); $('ctUrl').value = ctSource.url; $('ctProject').value = ctSource.project; fillCite(); }
  });
  $('ctForm').addEventListener('input', () => paintCite());
  $('ctUrl').addEventListener('keydown', e => { if (e.key === 'Enter') citeGo(); });

  // Nexus Wrapped
  let wr = null, wrI = 0;
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
  // v3.4: more slides, count-up numbers, charts, an orb, and a poster at the end that saves as one image
  function wrSlides(d) {
    const nm = a => esc(String(a?.name || '').replace("Nexus '28 ", ''));
    const num = (n, cls = '') => `<b class="wr-num ${cls}" data-count="${+n || 0}">${(+n || 0).toLocaleString()}</b>`;
    const bar = (arr, labels, hi) => `<div class="wr-bars">${arr.map((v, i) => `<div class="${i === hi ? 'hi' : ''}" style="--h:${Math.max(4, pct(v, Math.max(...arr, 1)))}%;--d:${i * 25}ms" title="${labels ? labels[i] : i}: ${v}"><i></i>${labels ? `<span>${labels[i]}</span>` : ''}</div>`).join('')}</div>`;
    const donut = list => { let at = 0; const C = 2 * Math.PI * 44; return `<svg class="wr-donut" viewBox="0 0 120 120">${list.map(a => { const len = C * a.pct / 100, seg = `<circle cx="60" cy="60" r="44" stroke="${esc(a.color)}" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-at}"/>`; at += len; return seg; }).join('')}</svg>`; };
    const ic = n => window.NexusIcons?.icon(n) || '';
    const S = [];
    S.push({ cls: 'intro', html: `<canvas class="wr-orb" data-orb="${esc(d.topAgent?.color || '')}"></canvas><small>NEXUS WRAPPED</small><h1 class="wr-year">${d.year}</h1><p>Your year with Nexus '28.</p><p class="wr-dim">Click or press → to start</p>` });
    if (d.empty) { S.push({ cls: 'plain', html: `<h2>Just getting started</h2><p>Chat a little more and come back. Your Wrapped fills in as you go.</p>` }); return S; }
    if (d.firstChat) S.push({ cls: 'violet', html: `<small>WHERE IT STARTED</small><h2>${esc(new Date(d.firstChat.at).toLocaleDateString([], { month: 'long', day: 'numeric' }))}</h2><p>Your first message this year:</p><blockquote class="wr-quote">“${esc(d.firstChat.text)}”</blockquote>` });
    S.push({ cls: 'green', html: `<small>YOU SENT</small>${num(d.messages, 'xl')}<p>messages across <b>${d.chats}</b> chats, about <b>${d.words.toLocaleString()}</b> words.</p><div class="wr-chips">${d.questions ? `<span>${ic('question')}${d.questions.toLocaleString()} questions</span>` : ''}${d.voice ? `<span>${ic('mic')}${d.voice} out loud</span>` : ''}${d.edited ? `<span>${ic('pencil')}${d.edited} edited</span>` : ''}</div>` });
    if (d.aiWords) S.push({ cls: 'cyan', html: `<small>NEXUS WROTE BACK</small>${num(d.aiWords, 'xl')}<p>words for you. That's about <b>${Math.max(1, d.pages).toLocaleString()}</b> pages${d.pages >= 250 ? ', a whole novel' : ''}.</p>${d.widgets ? `<p class="wr-dim">Including ${d.widgets} quizzes, flashcards, checklists and other interactive answers.</p>` : ''}` });
    if (d.topAgent) S.push({ cls: 'agent', style: `--ac:${esc(d.topAgent.color)}`, html: `<small>YOUR FAVORITE AGENT</small><canvas class="wr-orb" data-orb="${esc(d.topAgent.color)}"></canvas><h1 style="color:${esc(d.topAgent.color)}">${nm(d.topAgent)}</h1><p>${d.topAgent.n.toLocaleString()} replies.</p>` });
    if (d.agentShare?.length > 1) S.push({ cls: 'plain', html: `<small>YOUR CREW</small><div class="wr-crew">${donut(d.agentShare)}<div class="wr-legend">${d.agentShare.map(a => `<div><i style="background:${esc(a.color)}"></i>${nm(a)}<em>${a.pct}%</em></div>`).join('')}</div></div>` });
    S.push({ cls: 'amber', html: `<small>PRIME TIME</small><h1>${esc(d.busiestHourLabel)}</h1><p>was your busiest hour.${d.lateNight ? ` ${d.lateNight} messages after midnight.` : ''}</p>${bar(d.hours, null, d.busiestHour)}` });
    S.push({ cls: 'violet', html: `<small>YOUR YEAR, MONTH BY MONTH</small><h2>${esc(d.busiestMonth)} was your month</h2>${bar(d.months, ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'], d.months.indexOf(Math.max(...d.months)))}<p class="wr-dim">${esc(d.busiestDay)}s were your day · active on ${d.activeDays} day${d.activeDays === 1 ? '' : 's'}</p>` });
    // 4.0: the whole year as a calendar, with your longest run of days
    if (d.dayMap?.length && d.activeDays > 1) { const mx = Math.max(...d.dayMap, 1), cells = [...Array(d.startDay).fill(-1), ...d.dayMap]; const weeks = Math.ceil(cells.length / 7);
      S.push({ cls: 'green', html: `<small>YOUR YEAR IN DAYS</small><h2>${d.activeDays} day${d.activeDays === 1 ? '' : 's'} with Nexus</h2><div class="wr-cal" style="--w:${weeks}">${cells.map((n, i) => n < 0 ? '<i class="x"></i>' : `<i class="l${n ? Math.min(4, Math.ceil(n / mx * 4)) : 0}" style="--d:${Math.floor(i / 7) * 12}ms" title="${new Date(new Date(d.year, 0, 1).getTime() + (i - d.startDay) * 864e5).toLocaleDateString([], { month: 'short', day: 'numeric' })}: ${n}"></i>`).join('')}</div><div class="wr-cal-m" style="--w:${weeks}">${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((m, k) => `<span style="grid-column:${Math.floor((Math.round((new Date(d.year, k, 1) - new Date(d.year, 0, 1)) / 864e5) + d.startDay) / 7) + 1} / span 4">${m}</span>`).join('')}</div>${d.bestRun > 1 ? `<p class="wr-dim">Longest run: <b>${d.bestRun} days in a row</b>${d.bestRunEnd ? `, ending ${new Date(d.bestRunEnd).toLocaleDateString([], { month: 'long', day: 'numeric' })}` : ''}.</p>` : ''}` }); }
    // 4.0: what the agents actually did for you
    if (d.didTotal) { const L = { searches: ['search', 'web searches'], pages: ['doc', 'pages read'], calendar: ['calendar', 'calendar checks'], reminders: ['alarm', 'reminders'], music: ['note', 'songs played'], files: ['folder', 'files found'], screen: ['eye', 'screens looked at'], weather: ['cloud', 'forecasts'], video: ['camera', 'videos watched'], computer: ['laptop', 'things done on your computer'], connectors: ['plug', 'connector actions'] };
      S.push({ cls: 'cyan', html: `<small>YOUR AGENTS GOT TO WORK</small>${num(d.didTotal, 'xl')}<p>things done for you, not just said.</p><div class="wr-did">${Object.entries(d.did).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n], i) => `<div style="--d:${i * 80}ms">${ic(L[k]?.[0] || 'plug')}<b>${n.toLocaleString()}</b><span>${L[k]?.[1] || k}</span></div>`).join('')}</div>` }); }
    // 4.0: what you showed Nexus, and when in the day you showed up
    const shownN = d.shown ? d.shown.pictures + d.shown.videos + d.shown.voice + d.shown.files : 0;
    if (shownN >= 3) S.push({ cls: 'pink', html: `<small>SHOW AND TELL</small><h2>You showed Nexus ${shownN.toLocaleString()} things</h2><div class="wr-did">${[['image', d.shown.pictures, 'pictures'], ['camera', d.shown.videos, 'videos'], ['mic', d.shown.voice, 'voice notes'], ['doc', d.shown.files, 'files']].filter(x => x[1]).map(([i, n, l], k) => `<div style="--d:${k * 80}ms">${ic(i)}<b>${n.toLocaleString()}</b><span>${l}</span></div>`).join('')}</div>` });
    if (d.dayPart && d.messages >= 10) { const parts = [['morning', 'Morning', 'sun'], ['afternoon', 'Afternoon', 'partly'], ['evening', 'Evening', 'moon'], ['night', 'Late night', 'sleep']], tot = Object.values(d.dayPart).reduce((a, b) => a + b, 0) || 1, top = parts.reduce((a, b) => d.dayPart[b[0]] > d.dayPart[a[0]] ? b : a);
      S.push({ cls: 'amber', html: `<small>WHEN YOU SHOWED UP</small><h2>${top[1]} person</h2><div class="wr-parts">${parts.map(([k, l, i], n) => `<div style="--p:${Math.round(d.dayPart[k] / tot * 100)}%;--d:${n * 90}ms" class="${k === top[0] ? 'hi' : ''}"><i></i>${ic(i)}<b>${Math.round(d.dayPart[k] / tot * 100)}%</b><span>${l}</span></div>`).join('')}</div>` }); }
    if (d.wordOfYear) S.push({ cls: 'violet', html: `<small>YOUR WORD OF THE YEAR</small><h1 class="wr-word">${esc(d.wordOfYear)}</h1><p class="wr-dim">It came up more than anything else you asked about.</p>` });
    if (d.bigDay) S.push({ cls: 'pink', html: `<small>YOUR BIGGEST DAY</small><h2>${esc(new Date(d.bigDay.date).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }))}</h2>${num(d.bigDay.n, 'xl')}<p>messages in one day.</p>` });
    if (d.longest?.n > 4) S.push({ cls: 'cyan', html: `<small>YOUR LONGEST CHAT</small><h2>“${esc(d.longest.title)}”</h2>${num(d.longest.n)}<p>messages back and forth.</p>` });
    if (d.features.length) S.push({ cls: 'green', html: `<small>TOP @FEATURES</small><div class="wr-list">${d.features.map((f, i) => `<div style="--d:${i * 90}ms"><span>${i + 1}</span><b class="wr-nm">@${esc(f.id)}</b><em>${f.n}×</em></div>`).join('')}</div>` });
    if (d.topics.length) S.push({ cls: 'violet', html: `<small>YOU TALKED ABOUT</small><div class="wr-words">${d.topics.map((t, i) => `<span style="font-size:${40 - i * 4}px;--d:${i * 80}ms">${esc(t)}</span>`).join('')}</div>` });
    if (d.cardsReviewed || d.cards) S.push({ cls: 'amber', html: `<small>STUDY</small>${num(d.cardsReviewed, 'xl')}<p>flashcards reviewed${d.cards ? ` from <b>${d.cards}</b> cards` : ''}.</p>${d.bestStreak ? `<p class="wr-dim">Best streak: ${d.bestStreak} days</p>` : ''}` });
    S.push({ cls: 'plain', html: `<small>BY THE NUMBERS</small><div class="wr-grid">${[[d.points, 'Cirkts earned'], [d.bestStreak, 'day best streak'], [d.achievements, `of ${d.achievementsTotal} achievements`], [d.missions, 'missions'], [d.huddles + d.debates, 'huddles & debates'], [d.challenges, 'daily challenges'], [d.regenerated, 'answers redone'], [d.screen, 'screens explained'], [d.spaces, 'Spaces used']].map(([v, l], i) => `<div style="--d:${i * 60}ms">${num(v)}${esc(l)}</div>`).join('')}</div>` });
    S.push({ cls: 'agent', style: `--ac:${esc(d.topAgent?.color || '#3dffa0')}`, html: `<small>YOUR NEXUS PERSONALITY</small><canvas class="wr-orb" data-orb="${esc(d.topAgent?.color || '')}"></canvas><h1>${esc(d.persona.title)}</h1><p>${esc(d.persona.line)}</p>` });
    // the poster: everything on one card (this is the one to save and share)
    S.push({ cls: 'poster', html: `<div class="wr-poster"><div class="wp-head"><b>NEXUS WRAPPED</b><span>${d.year}</span></div><h2>${esc(d.persona.title)}</h2>
      <div class="wp-grid"><div><b>${d.messages.toLocaleString()}</b>messages</div><div><b>${d.chats}</b>chats</div><div><b style="color:${esc(d.topAgent?.color || '#fff')}">${nm(d.topAgent) || '—'}</b>top agent</div><div><b>${esc(d.busiestHourLabel)}</b>prime time</div><div><b>${d.features[0] ? '@' + esc(d.features[0].id) : '—'}</b>top feature</div><div><b>${d.bestStreak}</b>best streak</div></div>
      ${d.topics.length ? `<p class="wp-topics">${d.topics.slice(0, 4).map(esc).join(' · ')}</p>` : ''}<div class="wp-foot">nexus '28 · apoji delegraphics</div></div><p class="wr-dim">Save image to share it.</p>` });
    return S;
  }
  async function openWrapped() {
    if (!flagOn('nexus_wrapped')) return;
    const d = await api.wrapped.data(new Date().getFullYear());
    wr = wrSlides(d); wrI = 0;
    $('wrapped').hidden = false; drawWrapped();
  }
  let wrOrbs = [];
  function drawWrapped() {
    const sl = wr[wrI];
    wrOrbs.forEach(o => o.stop?.()); wrOrbs = [];
    $('wrapped').className = 'wrapped bg-' + (sl.cls || 'plain');
    $('wrapped').style.cssText = sl.style || '';
    $('wrStage').innerHTML = `<div class="wr-slide ${sl.cls || ''}">${sl.html}</div>`;
    $('wrBar').innerHTML = wr.map((_, i) => `<i class="${i < wrI ? 'done' : i === wrI ? 'now' : ''}"></i>`).join('');
    $('wrPrev').disabled = wrI === 0; $('wrNext').disabled = wrI === wr.length - 1;
    // orbs in the agent's color, numbers that count up
    $('wrStage').querySelectorAll('canvas.wr-orb').forEach(c => { try { wrOrbs.push(window.NexusOrb.create(c, { color: c.dataset.orb || '#3dffa0', skin: state.settings.orbSkin || 'aurora' })); } catch {} });
    $('wrStage').querySelectorAll('[data-count]').forEach(el => {
      const end = +el.dataset.count; if (end < 10) return;
      const t0 = performance.now(), dur = Math.min(1400, 500 + end / 4);
      const step = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(end * e).toLocaleString(); if (k < 1 && el.isConnected) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }
  // 4.0: plays like a story: each slide moves on by itself after a few seconds (hover or press space to pause)
  let wrTimer = null, wrPaused = false;
  const wrAuto = () => { clearTimeout(wrTimer); if ($('wrapped').hidden || wrPaused || !wr || wrI >= wr.length - 1) return; wrTimer = setTimeout(() => { if (!wrPaused && wrI < wr.length - 1) { wrI++; drawWrapped(); } }, wrI === 0 ? 4500 : 6500); };
  $('wrapped').addEventListener('mouseenter', () => { wrPaused = true; clearTimeout(wrTimer); $('wrapped').classList.add('paused'); });
  $('wrapped').addEventListener('mouseleave', () => { wrPaused = false; $('wrapped').classList.remove('paused'); wrAuto(); });
  new MutationObserver(() => wrAuto()).observe($('wrBar'), { childList: true });
  $('wrPrev').addEventListener('click', () => { if (wrI > 0) { wrI--; drawWrapped(); } });
  $('wrNext').addEventListener('click', () => { if (wrI < wr.length - 1) { wrI++; drawWrapped(); } });
  $('wrStage').addEventListener('click', () => $('wrNext').click());
  $('wrClose').addEventListener('click', () => { $('wrapped').hidden = true; wrOrbs.forEach(o => o.stop?.()); wrOrbs = []; });
  $('wrSave').addEventListener('click', async () => { $('wrapped').classList.add('saving'); await new Promise(r => setTimeout(r, 60)); const r = await api.wrapped.save(); $('wrapped').classList.remove('saving'); if (r.ok) api.reveal(r.path); });
  document.addEventListener('keydown', e => { if ($('wrapped').hidden) return; if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); $('wrNext').click(); } if (e.key === 'ArrowLeft') $('wrPrev').click(); if (e.key === 'Escape') { e.stopImmediatePropagation(); $('wrapped').hidden = true; } }, true);

  // ---------- Achievements
  function chime() {
    try {
      const ctx = new AudioContext(), t = ctx.currentTime;
      [660, 880, 1320].forEach((f, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0, t + i * .09); g.gain.linearRampToValueAtTime(.07, t + i * .09 + .02); g.gain.exponentialRampToValueAtTime(.0001, t + i * .09 + .5);
        o.connect(g).connect(ctx.destination); o.start(t + i * .09); o.stop(t + i * .09 + .55); });
      setTimeout(() => ctx.close(), 1400);
    } catch {}
  }
  // Picking Axiom: a clear warning every time (it's BETA and uses a lot of AI)
  function apexWarning(p) {
    const a = state.access[p.id] || {}, m = a.apex;
    const el = document.createElement('div');
    el.className = 'toast t-apex';
    el.innerHTML = `<span class="t-icon">⚠</span><div><small>APEX · BETA · VERY HIGH AI USE</small><b>Nexus '28 Axiom</b><span class="t-desc"></span></div>`;
    el.querySelector('.t-desc').textContent = (m && !m.unlimited ? `${mins(m.left)} of ${m.limit} minutes left this week. ` : '') + 'Every answer runs several model passes on your own key. Use it for hard problems.';
    $('toasts').appendChild(el);
    setTimeout(() => el.classList.add('out'), 7000); setTimeout(() => el.remove(), 7600);
  }
  // 4.8.4: when the screen can't be seen, say why and offer the fix right there (not just a red word at the top)
  function screenFix(r) {
    document.querySelector('.screen-fix')?.remove();
    const el = document.createElement('div'); el.className = 'screen-fix'; el.setAttribute('role', 'alert');
    el.innerHTML = `<b>Nexus can't see your screen</b><p></p><div class="row">${r.stale ? '<button class="ghost-btn primary" data-sf="reset">Fix it</button>' : ''}<button class="ghost-btn ${r.stale ? '' : 'primary'}" data-sf="open">Open System Settings</button><button class="ghost-btn" data-sf="x">Close</button></div>`;
    el.querySelector('p').textContent = r.error || '';
    el.addEventListener('click', async e => { const b = e.target.closest('[data-sf]'); if (!b) return;
      if (b.dataset.sf === 'reset') { b.disabled = true; const x = await api.screen.resetPermission?.(); el.querySelector('p').textContent = x?.ok ? 'Done. Turn Nexus \'28 back on in the window that just opened, then quit and reopen Nexus.' : 'Couldn\'t reset it. Remove Nexus \'28 from the list with −, add it again with +, then reopen Nexus.'; }
      else if (b.dataset.sf === 'open') api.screen.openPermission(); else el.remove(); });
    document.body.appendChild(el);
  }
  function toast(a) {
    if (typeof a === 'string') { const m = a.match(/^(\p{Extended_Pictographic}\uFE0F?)\s*(.*)$/u); a = { small: 'NEXUS', icon: m ? m[1] : '◆', name: m ? m[2] : a, desc: '' }; }   // 4.3.0: plain messages too (4.2.0's share link sent text)
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span class="t-icon"></span><div><small>${a.small || (a.kind === 'challenge' ? 'DAILY CHALLENGE' : a.kind === 'quest' ? 'DAILY QUEST' : 'ACHIEVEMENT UNLOCKED')}</small><b></b><span class="t-desc"></span></div>`;
    if (a.kind === 'challenge') { el.classList.add('t-challenge'); setTimeout(renderDaily, 100); }
    el.querySelector('.t-icon').textContent = a.icon; el.querySelector('b').textContent = a.name; el.querySelector('.t-desc').textContent = a.desc;
    if (!a.small) el.addEventListener('click', () => settings.open('stats'));
    $('toasts').appendChild(el);
    setTimeout(() => el.classList.add('out'), 4800); setTimeout(() => el.remove(), 5400);
  }
  api.metrics.onAchievement(list => { renderDaily(); chime(); list.forEach((a, i) => setTimeout(() => toast(a), i * 700)); orb.pulse(.8); });

  // ---------- ⌘K command palette
  let palItems = [], palSel = 0, palMode = 'all', palClips = [], palFiles = { q: '', list: [] }, palFileTimer = null;
  const tilde = p => p.replace(/^\/Users\/[^/]+/, '~');
  function clipCommands(add, q) {
    palClips.filter(c => !q || c.text.toLowerCase().includes(q)).slice(0, 25).forEach(c => add('Clipboard history', c.text.replace(/\s+/g, ' ').slice(0, 90), () => {
      const inp = $('input'); inp.value = (inp.value ? inp.value + (/\s$/.test(inp.value) ? '' : ' ') : '') + c.text; autosize(); inp.focus();
    }, { icon: '📋', words: c.text.slice(0, 400) }));
  }
  function fileCommands(add) {
    palFiles.list.forEach(f => add('Files on your Mac', f.name, () => api.finder.open(f.path), { icon: f.dir ? '📁' : '📄', words: palFiles.q + ' ' + tilde(f.path), hint: tilde(f.path.replace(/\/[^/]+$/, '')) }));
  }
  // Spotlight results arrive a moment after typing.
  // 4.0 Apoji-wide search: known issues, incidents, people, your Spaces and their chats, shared agents
  let palApoji = { q: '', list: [] }, palApojiTimer = null;
  function apojiSoon(q) {
    clearTimeout(palApojiTimer); if (q.length < 3 || palApoji.q === q || palMode !== 'all') return;
    palApojiTimer = setTimeout(async () => { const r = await api.social?.search(q).catch(() => null); if (r?.ok && $('palInput').value.trim().toLowerCase() === q) { palApoji = { q, list: r.list || [] }; renderPalette(); } }, 350);
  }
  function apojiCommands(add) {
    const IC = { known_issue: '⚠', incident: '●', person: '@', space: '◍', space_message: '❝', agent: '✦' }, GRP = { known_issue: 'Known issues', incident: 'Status', person: 'People', space: 'Your Spaces', space_message: 'Spaces chat', agent: 'Shared agents' };
    for (const x of palApoji.list) add(GRP[x.kind] || 'Apoji', x.title, () => {
      if (x.kind === 'person') return people?.open('add').then(() => { const i = document.getElementById('ppUser'); if (i) { i.value = x.title; document.querySelector('#peopleModal [data-look]')?.click(); } });
      if (x.kind === 'space' || x.kind === 'space_message') return openStudy();
      if (x.kind === 'known_issue' || x.kind === 'incident') return api.openExternal('https://apojidelegraphics.github.io/Nexus-28/status/');
      if (x.kind === 'agent') return settings.open('personas');
    }, { icon: IC[x.kind] || '·', hint: x.sub || '', words: (x.title || '') + ' ' + (x.sub || '') + ' ' + palApoji.q });
  }
  function findFilesSoon(q) {
    clearTimeout(palFileTimer);
    if (q.length < 3 || palFiles.q === q) return;
    palFileTimer = setTimeout(async () => {
      const r = await api.finder.find(q);
      if (r.ok && $('palInput').value.trim().toLowerCase() === q) { palFiles = { q, list: r.files }; renderPalette(); }
    }, 220);
  }
  const THEMES = [['green', 'Nexus Green'], ['arc', 'Arc Reactor (cyan)'], ['critical', 'Critical (red)'], ['amber', 'LentOS Classic (amber)']];
  const TAB_NAMES = [['account', 'Profile'], ['providers', 'Models & keys'], ['personas', 'Agents'], ['voice', 'Voice'], ['phone', 'Phone (N28C)'], ['mac', 'Mac'], ['connectors', 'Connectors'], ['features', 'Features'], ['stats', 'Stats & achievements'], ['general', 'General'], ['beta', 'Beta'], ['activity', 'Activity log'], ['routines', 'Routines']];
  function commands(q) {
    const out = [];
    const add = (group, label, run, o = {}) => out.push({ group, label, run, keys: o.keys || '', icon: o.icon || '›', words: o.words || '', color: o.color || '', hint: o.hint || '' });
    if (palMode === 'clip') { clipCommands(add, q); return out; }
    if (palMode === 'files') { if (palFiles.q === q) fileCommands(add); return out; }
    const w = state.wake || {};
    add('Actions', 'New chat', newChat, { keys: '⌘N', icon: '＋', words: 'start fresh' });
    add('Actions', 'Look at my screen', look, { icon: '◉', words: 'screenshot screen capture see' });
    add('Actions', 'Attach a file…', async () => addResults(await api.files.pick()), { icon: '⎘', words: 'upload image pdf document' });
    add('Actions', 'Regenerate the last reply', () => regenerate(), { keys: '⌘R', icon: '↻', words: 'retry again redo' });
    add('Actions', 'Start a mission…', () => openMission(), { icon: '⚑', words: 'background task research paragon template' });
    (mtData.builtin.length ? mtData.builtin : []).forEach(t => add('Missions', `Mission: ${t.name}`, () => openMission(t.id), { icon: t.icon, words: 'mission template ' + t.desc }));
    add('Actions', 'Watch a window…', () => openWatch(), { icon: '👁', words: 'monitor notify tell me when keep an eye' });
    add('Actions', 'Paste from clipboard history…', () => openPalette('clip'), { icon: '📋', words: 'copied clipboard paste history' });
    add('Actions', 'Find a file on my Mac…', () => openPalette('files'), { icon: '🔎', words: 'spotlight search document pdf finder' });
    add('Actions', 'Get my Morning Brief', () => api.brief.run().then(r => r.convId && api.conv.open(r.convId)), { icon: '☀', words: 'brief morning day summary' });
    add('Actions', w.enabled ? 'Turn off "Hey Nexus"' : 'Turn on "Hey Nexus"', () => $('wakeChip').click(), { icon: '◎', words: 'wake word voice listen' });
    add('Actions', state.settings.omnibrief ? 'Turn off OmniBrief' : 'Turn on OmniBrief', toggleOmni, { keys: '⌘B', icon: '≡', words: 'short answers brief' });
    add('Actions', 'Dictate a message', dictate, { keys: '⌘D', icon: '🎙', words: 'voice mic speak' });
    for (const [f, l] of [['md', 'Markdown'], ['pdf', 'PDF'], ['docx', 'Word'], ['txt', 'plain text'], ['json', 'JSON']])
      add('Actions', `Export this chat as ${l}`, () => { $('chatMenu').querySelector(`[data-export="${f}"]`).click(); }, { icon: '⤓', words: 'save download export' });
    add('Actions', 'New space', () => $('spaces').querySelector('[data-addspace]').click(), { icon: '▦', words: 'folder group' });
    add('Actions', 'New routine…', () => { settings.open('routines'); setTimeout(() => document.getElementById('rtNew')?.click(), 50); }, { icon: '⟳', words: 'schedule every daily' });
    add('Actions', 'Check for updates', () => api.update.check().then(u => { state.update = u; renderBanners(); setTopStatus(u.newer ? `v${u.latest} AVAILABLE` : 'UP TO DATE'); setTimeout(() => setTopStatus('STANDBY'), 2500); }), { icon: '⇪', words: 'update version' });
    if (betaOn('incognito')) add('Actions', 'New incognito chat', () => api.conv.newChat({ incognito: true }), { icon: '🕶', words: 'private incognito secret temporary' });
    add('Actions', 'Mind map of my chats', () => api.mindmap.open(), { icon: '🗺', words: 'mind map graph chats topics overview connections' });
    add('Actions', 'News (Apoji News)', () => newsPanel(), { icon: '📰', words: 'news apoji news apoji_news articles updates whats new stories saved follow' });
    add('Actions', 'Family hub', () => { window.NexusHome?.open('family'); settings.open('home'); }, { icon: '❖', words: 'family hub chores lists calendar kids parent home server' });
    add('Actions', 'Home Server', () => { window.NexusHome?.open('server'); settings.open('home'); }, { icon: '⌂', words: 'home server nas backup always on agents shared models smart home supabase' });
    add('Actions', 'Nexus Terminal', () => api.hacker.open(), { icon: '⌨', words: 'hacker typer hack terminal prank geek fun matrix code' });
    add('Actions', 'Command Center (fullscreen)', () => api.command.open(), { icon: '◉', words: 'command center centre fullscreen full screen jarvis hud mission display orb dashboard' });   // 4.8.0
    add('Actions', 'Hand-off Delegation (on/off)', async () => { const r = await api.agentTasks.handoff(); const x = await api.agentTasks.handoff({ on: !r.handoff?.on }); toast?.(x.handoff?.on ? `Hand-off Delegation is on${x.started ? ': ' + x.started.agent.name + ' took the first task' : ''}` : 'Hand-off Delegation is off'); if (x.handoff?.on) api.agentTasks.open(); }, { icon: '⇄', words: 'hand off handoff delegation auto agent tasks random chain' });
    add('Actions', 'Agent Tasks', () => api.agentTasks.open(), { icon: '⚡', words: 'agent task tasks running code stream background plexiagent' });
    add('Actions', 'Backlinks for this chat', () => showBacklinks(state.conv.active), { icon: '🔗', words: 'backlinks links related similar chats obsidian' });   // 3.10
    add('Actions', 'Classes…', () => openClasses(), { icon: '🎓', words: 'class classroom teacher student code join teach school' });
    add('Actions', 'Weekly report card', () => openReport(), { icon: '🅰', words: 'report card grade week weekly grades' });
    add('Actions', 'Seasonal events', () => openEvents(), { icon: '❄', words: 'event events season first frost winter lights frame' });
    add('Actions', 'Share this chat as a link', () => shareLink(state.conv.active), { icon: '🔗', words: 'share link url public copy send' });   // 4.2.0
    if (betaOn('continue_on')) add('Actions', 'Continue on my other computer', () => $('chatMenu').querySelector('[data-continue]').click(), { icon: '🖥', words: 'continue handoff send other computer mac pc' });
    add('Actions', 'Terms & Conditions', () => settings.open('terms'), { icon: '📜', words: 'terms conditions legal privacy' });
    add('Actions', 'Beta feedback', () => betaReport(), { icon: '💬', words: 'beta bug report feedback problem thumbs' });
    add('Actions', 'Take the tour', startTour, { icon: '✦', words: 'onboarding help intro welcome' });
    add('Actions', 'Guided tour (just the walkthrough)', () => guide(0), { icon: '✦', words: 'tour spotlight walkthrough help' });
    add('Actions', 'Send feedback…', () => settings.open('general', 'feedback'), { icon: '✉', words: 'bug report email' });
    add('Actions', 'Hide Nexus', () => api.hide(), { keys: 'esc', icon: '–' });
    personas.filter(p => !p.legacy).forEach((p, i) => add('Agents', `Switch to ${p.name}`, () => setActive(p.id), { keys: '⌘' + (i + 1), color: p.color, icon: '●', words: p.handle }));
    personas.filter(p => p.legacy).forEach(p => add('Agents', `Switch to ${p.name}`, () => setActive(p.id), { color: p.color, icon: '●', words: p.handle + ' classic' }));
    TAB_NAMES.forEach(([id, l]) => add('Settings', `Settings: ${l}`, () => settings.open(id), { icon: '⚙', words: 'preferences options' }));
    add('Actions', 'Start a huddle…', () => { $('input').value = '@huddle '; $('input').focus(); }, { icon: '◍', words: 'agents together compare all agents group' });
    if (flagOn('homework_helper')) add('Actions', 'Homework helper (looks at your screen)', () => homework(), { icon: '📐', words: 'homework math problem hint tutor help solve' });
    if (flagOn('citations')) add('Actions', 'Cite a source…', () => openCite(), { icon: '❝', words: 'citation mla apa chicago works cited bibliography reference' });
    if (flagOn('nexus_wrapped')) add('Actions', `Play Nexus Wrapped ${new Date().getFullYear()}`, () => openWrapped(), { icon: '✦', words: 'wrapped year review stats recap' });
    if (flagOn('daily_challenge')) add('Actions', "Today's challenge", () => settings.open('stats'), { icon: '🏁', words: 'daily challenge points' });
    add('Actions', 'Become a beta tester…', () => settings.open('beta'), { icon: 'β', words: 'beta test early features signup' });
    add('Actions', 'Study flashcards…', () => openStudy(), { icon: '📚', words: 'study deck review spaced repetition flashcards quiz' });
    add('Actions', 'Make a flashcard deck…', () => openStudy('make'), { icon: '🗂', words: 'study new deck flashcards create' });
    (state.conv.summary.spaces || []).filter(x => x.project && x.project.on !== false).forEach(x => add('Projects', `Project: ${x.name}`, () => projectPanel.open(x.id), { color: x.color, icon: '📁', words: 'project class goal ' + (x.project.goal || '') }));
    add('Actions', 'Jots & Docs…', () => writePanel.open(), { icon: '✎', words: 'write essay document editor draft edit grammar jots notes jot' });   // 4.2.0: Write is now Jots & Docs
    add('Actions', 'Jot a note…', () => writePanel.open(null, { jots: true, focusJot: true }), { icon: '✎', words: 'jot note quick memo' });
    add('Actions', 'Meeting notes…', () => meetingPanel.open(), { icon: '🎙', words: 'record meeting class lecture call transcribe notes summary action items' });
    add('Actions', 'Focus timer…', () => openFocus($('focusBtn')), { icon: '◷', words: 'pomodoro focus timer study session concentrate' });
    add('Actions', 'New project…', async () => { const sp = await api.spaces.add({ name: 'New project' }); await api.spaces.update(sp.id, { project: { on: true } }); spaceFilter = sp.id; projectPanel.open(sp.id); }, { icon: '📁', words: 'project class folder goal' });
    add('Actions', 'Shared Spaces…', () => openStudy('spaces'), { icon: '👥', words: 'study group friends shared space join invite code' });
    add('Actions', 'Send clipboard to phone', async () => { const r = await api.phone.sendClipboard(); setTopStatus(r.ok ? 'SENT TO YOUR PHONE' : r.error.toUpperCase(), r.ok ? 'ok' : 'err'); setTimeout(() => setTopStatus('STANDBY'), 2500); }, { icon: '📱', words: 'phone n28c send copy clipboard' });
    add('Actions', 'Phone (N28C) settings…', () => settings.open('phone'), { icon: '📱', words: 'phone companion n28c notifications qr' });
    add('Actions', 'Get my Evening Wrap-up', () => api.wrap.run().then(r => r.convId && api.conv.open(r.convId)), { icon: '☾', words: 'evening night wrap up recap day summary' });
    if (state.conv.active?.kind === 'mission') add('Actions', 'Share this mission report (PDF)', () => shareMission(state.conv.active.id, 'pdf'), { icon: '⤓', words: 'mission export share report word pdf' });
    add('Actions', 'Start a debate…', () => openDebate(), { icon: '⚖', words: 'argue for against agents vs' });
    add('Actions', 'People: friends and requests', () => people?.open(), { icon: '◍', words: 'friends people add friend profile requests invites' });
    add('Actions', 'Profile', () => settings.open('profile'), { icon: '✧', words: 'profile account cirkts stats achievements picture username' });
    add('Actions', 'Cirkts shop', () => settings.open('shop'), { icon: '✧', words: 'cirkts shop profile frame theme buy points' });
    add('Actions', 'Clean up chats…', () => $('btnCleanup')?.click(), { icon: '⌫', words: 'clean delete empty duplicate old chats tidy' });
    add('Actions', 'Make a custom @feature…', () => settings.open('features'), { icon: '✺', words: 'feature custom create' });
    add('Actions', 'Open the theme editor…', () => settings.open('general', 'themeEditor'), { icon: '🎨', words: 'theme colors custom editor' });
    add('Actions', 'Ask my Spaces…', () => { const sb = document.querySelector('[data-act="study"]'); if (sb) sb.click(); setTimeout(() => document.querySelector('[data-a="spaces"]')?.click(), 300); setTimeout(() => document.getElementById('spAsk')?.focus(), 900); }, { icon: '👥', words: 'ask spaces shared group question search friends study group' });
    add('Actions', 'App themes & see-through…', () => settings.open('themes'), { icon: '🎨', words: 'theme see-through transparent clear glass frosted blur' });
    window.NexusTheme.list(state.settings).map(t => [t.id, t.name]).forEach(([id, l]) => add('Themes', `Theme: ${l}`, () => api.setSettings({ theme: id }).then(r => { state.settings = r.settings; applyTheme(); }), { icon: '◐', words: 'color look' }));
    (state.conv.summary.spaces || []).forEach(x => add('Spaces', `Show space: ${x.name}`, () => { spaceFilter = x.id; renderHistory(); }, { color: x.color, icon: '●', words: 'folder' }));
    routinesList.filter(r => r.kind !== 'brief').forEach(r => add('Routines', `Run routine: ${r.name}`, () => api.routines.runNow(r.id), { icon: '⟳', words: r.prompt }));
    const chats = state.conv.summary.list.slice(0, q ? 200 : 6);
    chats.forEach(c => add(q ? 'Chats' : 'Recent chats', c.title, () => { if (current) stop(); api.conv.select(c.id); }, { icon: '💬', words: 'chat conversation' }));
    if (q && q.length >= 3) { clipCommands(add, q); if (palFiles.q === q) fileCommands(add); if (palApoji.q === q) apojiCommands(add); }
    return out;
  }
  // Fuzzy score: exact substring wins (earlier = better), then word starts, then letters in order.
  function fuzzy(q, item) {
    const t = item.label.toLowerCase(), extra = item.words.toLowerCase();
    if (!q) return 1;
    const i = t.indexOf(q);
    if (i >= 0) return 1000 - i * 3 - t.length * .1 + (t.startsWith(q) ? 200 : 0);
    if (extra.includes(q)) return 500;
    const parts = q.split(/\s+/).filter(Boolean);
    if (parts.length > 1 && parts.every(p => t.includes(p) || extra.includes(p))) return 450;
    let j = 0, score = 0, prev = -2;
    for (let k = 0; k < t.length && j < q.length; k++) if (t[k] === q[j]) { score += k === prev + 1 ? 6 : /\s|:/.test(t[k - 1] || ' ') ? 8 : 2; prev = k; j++; }
    return j === q.length ? score : -1;
  }
  function renderPalette() {
    const q = $('palInput').value.trim().toLowerCase();
    if (palMode !== 'clip') findFilesSoon(q);
    apojiSoon(q);
    const all = commands(q);
    if (palMode !== 'all') palItems = palMode === 'files' && q ? all : all.slice(0, 40);
    else palItems = q ? all.map(it => ({ it, s: fuzzy(q, it) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 40).map(x => x.it)
      : [...all.filter(x => x.group === 'Actions').slice(0, 7), ...all.filter(x => x.group === 'Recent chats'), ...all.filter(x => x.group === 'Agents').slice(0, 4)];
    if (palMode !== 'all' && !q) palItems = palItems.slice(0, 40);
    palSel = Math.min(palSel, Math.max(0, palItems.length - 1));
    let lastGroup = '';
    $('palList').innerHTML = palItems.length ? palItems.map((it, i) => {
      const head = !q && it.group !== lastGroup ? `<div class="pal-group">${esc(it.group.toUpperCase())}</div>` : '';
      lastGroup = it.group;
      return `${head}<div class="pal-item ${i === palSel ? 'sel' : ''}" data-i="${i}"><span class="pal-ic" ${it.color ? `style="color:${it.color}"` : ''}>${esc(it.icon)}</span>
        <span class="pal-label">${esc(it.label)}${it.hint ? `<em>${esc(it.hint)}</em>` : ''}</span>${q && palMode === 'all' ? `<small>${esc(it.group)}</small>` : ''}${it.keys ? `<kbd>${esc(it.keys)}</kbd>` : ''}</div>`;
    }).join('') : palMode === 'clip' ? `<div class="pal-empty">${palClips.length ? 'Nothing you copied matches.' : state.settings.clipboard?.history === false ? 'Clipboard history is off (Settings → Mac).' : 'Nothing copied yet. Passwords are never kept.'}</div>`
      : palMode === 'files' ? `<div class="pal-empty">${q.length < 3 ? 'Type a file name or words inside it…' : palFiles.q === q ? 'No files found.' : 'Searching…'}</div>`
      : `<div class="pal-empty">Nothing matches "${esc(q)}". Press <kbd>↵</kbd> to ask ${esc(active().handle)} instead.</div>`;
    $('palList').querySelector('.pal-item.sel')?.scrollIntoView({ block: 'nearest' });
  }
  async function openPalette(mode = 'all') {
    palMode = mode; palFiles = { q: '', list: [] };
    $('palette').hidden = false; $('palInput').value = ''; palSel = 0;
    $('palInput').placeholder = mode === 'clip' ? 'Search what you copied…' : mode === 'files' ? 'Find a file on your Mac…' : 'Type a command, chat, setting, file…';
    palClips = await api.clip.list().catch(() => []);
    renderPalette(); $('palInput').focus();
  }
  function closePalette() { $('palette').hidden = true; $('input').focus(); }
  function togglePalette() { $('palette').hidden ? openPalette() : closePalette(); }
  function runPalette(i) {
    const it = palItems[i];
    const q = $('palInput').value.trim();
    closePalette();
    if (it) return it.run();
    if (q && palMode === 'all') { $('input').value = q; send(); }
  }
  $('palInput').addEventListener('input', () => { palSel = 0; renderPalette(); });
  $('palInput').addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); palSel = (palSel + 1) % Math.max(1, palItems.length); renderPalette(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); palSel = (palSel - 1 + palItems.length) % Math.max(1, palItems.length); renderPalette(); }
    else if (e.key === 'Enter') { e.preventDefault(); runPalette(palSel); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePalette(); }
  });
  $('palList').addEventListener('mousemove', e => { const it = e.target.closest('.pal-item'); if (it && +it.dataset.i !== palSel) { palSel = +it.dataset.i; $('palList').querySelectorAll('.pal-item').forEach((n, k) => n.classList.toggle('sel', k === palSel)); } });
  $('palList').addEventListener('click', e => { const it = e.target.closest('.pal-item'); if (it) runPalette(+it.dataset.i); });
  $('palette').addEventListener('mousedown', e => { if (e.target === $('palette')) closePalette(); });
  api.routines.onChange(list => { routinesList = list; });

  // ---------- First-run tour
  let obStep = 0, obNick = '', obKeyChoice = 'free';
  const hk = a => esc(prettyAccel(a));
  const OB = [
    { title: 'Welcome', html: () => `<div class="ob-hero"><svg class="ob-hex" viewBox="0 0 24 24"><path d="M12 2l8.66 5v10L12 22l-8.66-5V7z"/><path class="hex-n" d="M9.2 16.4V7.6l5.6 8.8V7.6M8 7.6h1.6M14 7.6h1.9M8 16.4h2.4"/></svg>
        <h2>Welcome to Nexus '28</h2><p>Your AI command center, right in the menu bar. Four agents, your voice, your screen, your day.</p></div>
        <label class="ob-field">What should Nexus call you?<input id="obNick" maxlength="40" placeholder="Your name or nickname" value="${esc(obNick || state.settings.nickname || '')}"></label>` },
    { title: 'Free to start', html: () => `<h3>Free to start, no setup</h3>
        <p class="ob-p">Nexus comes with a shared free key, with the same limits as the web Nexus:</p>
        <div class="ob-tiers"><div><b>Flash</b><span>Unlimited</span></div><div><b>Lyte</b><span>95 chats</span></div><div><b>Neodela</b><span>28 chats</span></div><div><b>Paragon</b><span>Your own key</span></div></div>
        <div class="ob-choice"><label><input type="radio" name="obk" value="free" ${obKeyChoice === 'free' ? 'checked' : ''}> Use the free Nexus key for now</label>
          <label><input type="radio" name="obk" value="own" ${obKeyChoice === 'own' ? 'checked' : ''}> I have an API key (no limits, unlocks Paragon)</label></div>
        <div class="ob-key" ${obKeyChoice === 'own' ? '' : 'hidden'}><select id="obProv">${Object.entries(providers).filter(([, p]) => p.needsKey).map(([id, p]) => `<option value="${id}">${esc(p.label)}</option>`).join('')}</select>
          <input id="obKey" type="password" placeholder="Paste your API key"><button class="ghost-btn" id="obKeySave">Save</button></div><span class="note" id="obKeyNote"></span>` },
    { title: 'Make it yours', html: () => `<h3>Pick a look</h3>
        <div class="ob-themes">${THEMES.map(([id, l]) => `<button class="ob-theme t-${id} ${state.settings.theme === id ? 'sel' : ''}" data-theme="${id}"><i></i>${esc(id === 'green' && state.settings.look !== 'classic' ? 'Nexus Observatory' : l)}</button>`).join('')}</div>
        <h3 style="margin-top:14px">Start with</h3>
        <div class="ob-agents">${personas.filter(p => !p.legacy).map(p => `<button class="ob-agent ${state.settings.activePersona === p.id ? 'sel' : ''}" data-agent="${p.id}" style="--c:${p.color}"><b>${esc(p.handle)}</b><small>${state.access[p.id]?.mode === 'blocked' ? 'needs your own key' : esc(p.tag || '')}</small></button>`).join('')}</div>` },
  ];
  function renderTour() {
    $('obSteps').innerHTML = OB.map((s, i) => `<span class="${i === obStep ? 'now' : i < obStep ? 'done' : ''}">${esc(s.title)}</span>`).join('');
    $('obBody').innerHTML = OB[obStep].html();
    $('obBack').hidden = obStep === 0;
    $('obNext').textContent = obStep === OB.length - 1 ? 'Show me around →' : 'Next';
    setTimeout(() => $('obNick')?.focus(), 30);
  }
  async function startTour() {
    obStep = 0; $('onboard').hidden = false; settings.close?.();
    // No key yet → start on Flash (unlimited on the free key) instead of Paragon (needs your own key).
    if (!Object.keys(state.keys).length && state.access[state.settings.activePersona]?.mode === 'blocked') await setActive('flash');
    renderTour();
  }
  async function finishTour(tryText, guided = false) {
    if (obNick.trim() && obNick.trim() !== (state.settings.nickname || '')) await api.profile.setNickname(obNick);
    state.settings = (await api.setSettings({ onboarded: true, seenWhatsNew: boot.version })).settings;
    $('onboard').hidden = true;
    renderBanners(); renderFeed();
    if (guided) return guide(0);
    if (tryText) { $('input').value = tryText; send(); } else $('input').focus();
  }
  $('obNext').addEventListener('click', () => { if (obStep === 0) obNick = $('obNick')?.value || ''; if (obStep < OB.length - 1) { obStep++; renderTour(); } else finishTour('', true); });

  // ---------- v3.6 guided tour: a spotlight on each part of Nexus, like Test Run's tutorial (but there's more here)
  const mod = () => window.nexusPlatform?.win ? 'Ctrl+' : '⌘';
  const GUIDE = [
    { t: '👋 Here’s your tour', html: () => `<p>Nexus '28 is a crew of AI agents that live on your ${window.nexusPlatform?.win ? 'PC, in the system tray' : 'Mac, in the menu bar'}. This tour shows you every part of it, one at a time. It takes about two minutes.</p><p>Use <b>Next</b> or the → key. You can leave any time and take it again from Settings → General or ${mod()}K → “Take the tour”.</p>` },
    { el: '#agentPicker', t: '🤖 Meet the crew', html: () => `<ul><li><b>Paragon</b>: the one that acts. It searches, uses your apps and runs missions, and asks before it changes anything.</li><li><b>Neodela</b>: deep thinking and careful reasoning.</li><li><b>Lyte</b>: clear explanations, studying and writing.</li><li><b>Flash</b>: fast, short answers. Unlimited on the free key.</li></ul><p>Switch here, with <kbd>${mod()}1</kbd>–<kbd>${mod()}4</kbd>, or type <kbd>@neodela</kbd> in a message to ask someone else just once. Mention two agents and they <b>huddle</b>.</p>` },
    { el: '#orb', t: '◉ The orb', html: () => `<p>The orb shows who's listening and glows while they think. It takes the agent's color and any skin you unlock.</p><p>Press <kbd>${hk(state.settings.hotkeyQuick)}</kbd> anywhere for <b>Quick Ask</b>: talk and it answers out loud. Turn on <b>“Hey Nexus”</b> to start by voice; it listens on this computer only.</p>` },
    { el: '.composer, #input', t: '💬 Ask anything', html: () => `<p>Type and press <kbd>Enter</kbd> (<kbd>Shift</kbd>+<kbd>Enter</kbd> for a new line). While it answers, you can stop it.</p><p>Drop in images, PDFs and documents, or paste a screenshot. Hover your own message to <b>edit</b> it and ask again; under an answer you can copy, read it aloud, send it to your phone or <b>redo</b> it.</p>` },
    { el: '#btnAttach', t: '📎 Files and pictures', html: () => `<p>Attach images, PDFs, Word files and text. Nexus reads them (on this computer) and answers about them. Homework photos work great with <b>@Homework</b>.</p>` },
    { el: '#featChip', t: '✨ @features: superpowers', html: () => `<p>Type <kbd>@</kbd> to see what your agent can do:</p><ul><li><b>@Seek</b>: researches the web with sources</li><li><b>@Echo</b>: remembers your past chats</li><li><b>@Cognition</b>: thinks step by step</li><li><b>@Magyk</b>: flip flashcards · <b>@StudyMode</b>: teach, then quiz</li><li><b>@Homework</b>: hints first · <b>@Cite</b>: MLA, APA, Chicago</li></ul><p>You can write your own in Settings → Features.</p>` },
    { el: '#webChip', t: '🌐 Web search', html: () => `<p>Turn this on and every message gets a fresh web search, with the sources linked under the answer. Paragon searches by itself when it needs to.</p>` },
    { el: '#lookChip', t: '👁 LOOK at your screen', html: () => `<p>With LOOK on, your next message comes with a picture of the window you're working in, so you can ask “what's this error?” or “check my answer”.</p><p>From anywhere: <kbd>${hk(state.settings.hotkeyScreen || 'Alt+Shift+S')}</kbd>.</p>` },
    { el: '#omniToggle', t: '⚡ OmniBrief', html: () => `<p>OmniBrief gives you the answer in one or two bold lines first, with the detail underneath. Great when you just need the gist.</p>` },
    { el: '#btnMic', t: '🎙 Talk instead of typing', html: () => `<p>Dictate a message with the mic, or press <kbd>${mod()}D</kbd>. Nexus can read its replies back in a voice you pick per agent (Settings → Voice).</p>` },
    { el: '#barMenuBtn', menu: true, t: '☰ Do more', html: () => `<ul><li><b>⚑ Mission</b>: give Paragon a goal and a time limit; you get a report (PDF or Word).</li><li><b>Huddle / Debate</b>: agents work together, or argue while a third judges.</li><li><b>👁 Watch a window</b>: “tell me when the build says done”.</li><li><b>✎ Write</b> with suggested edits · <b>🎙 Notes</b> for meetings · <b>◷ Focus</b> timer</li><li><b>⟳ Routines</b>: a Morning Brief, an Evening Wrap-up, your own on a schedule or a trigger.</li></ul>` },
    { el: '#barMenuBtn', menu: true, t: '📚 Study', html: () => `<p>Make a deck in one line (“make flashcards about the cell”), review with spaced repetition, take practice quizzes, and set a test date for a cram plan. With friends, use <b>👥 Shared Spaces</b>.</p>` },
    { el: '#history', t: '🗂 Your chats', html: () => `<p>Every chat is saved on this computer. Pin the important ones, search them, and sort them into <b>Spaces</b> (a Space can be a project with goals, files and notes). Type <kbd>#</kbd> in a message to link another chat.</p>` },
    { el: '#accountChip', t: '👤 Your Nexus account', html: () => `<p>Optional, and free. It turns on <b>N28C</b> (Nexus on your phone), Shared Spaces, beta features, and moving everything to another computer (Settings → General → <b>Move to another computer</b>).</p>` },
    { el: '#btnChatMenu', t: '⋯ This chat', html: () => `<p>Export a chat (Markdown, PDF, Word, text), share it, or turn a mission into a report. Feedback goes straight to the Apoji Team from here too.</p>` },
    { el: '#btnSettings', t: '⚙︎ Settings', html: () => `<p>Your keys and models, each agent's voice, the phone link, permissions, connectors (Slack, Maps, Stripe and more), memory and the Activity log.</p><p>Looking for something? <kbd>${mod()}F</kbd> searches every setting.</p>` },
    { t: '⌨️ Shortcuts that work everywhere', html: () => `<div class="g-keys"><div><kbd>${hk(state.settings.hotkeyToggle)}</kbd><span>Open this chat</span></div><div><kbd>${hk(state.settings.hotkeyQuickChat)}</kbd><span>Quick Chat, a small typing bar</span></div><div><kbd>${hk(state.settings.hotkeyQuick)}</kbd><span>Quick Ask by voice</span></div><div><kbd>${hk(state.settings.hotkeyScreen || 'Alt+Shift+S')}</kbd><span>Ask about my screen</span></div><div><kbd>${hk(state.settings.hotkeyExplain || 'Alt+Shift+E')}</kbd><span>Explain the text I highlighted</span></div><div><kbd>${mod()}K</kbd><span>Jump to anything: chats, files, actions</span></div></div><p>Highlight text in any app and the <b>✦ highlight orb</b> offers to explain, summarize or translate it.</p>` },
    { t: '📱 Nexus on your phone', html: () => `<p><b>N28C</b> puts every agent on your phone, answered by this computer with its tools. Settings → Phone → scan the QR code. Keep this computer awake for it, and Nexus dims the screen while you're away.</p>` },
    { t: '🛡 You stay in charge', html: () => `<p>Anything that changes something (sending, creating, moving, deleting) shows an <b>approval card</b> first, and most of it can be undone from <b>Activity log → Rollback</b>. Your chats, keys and memory stay on this computer.</p>` },
    { t: 'Cirkts and fun', html: () => `<p>Earn Cirkts and streaks, finish daily challenges and unlock achievements, orb skins and themes. Once a year you get your <b>Nexus Wrapped</b>.</p>` },
    { last: true, t: '✅ You’re ready', html: () => `<p>Try one of these, or ask anything:</p><div class="ob-tries"><button data-gtry="What can you do? Give me 5 quick examples.">What can you do?</button><button data-gtry="every weekday at 8, give me one interesting fact to start the day">Make a routine</button><button data-gtry="@Magyk make 6 flashcards about the water cycle">Make flashcards</button></div>` }
  ];
  let gI = 0;
  const visible = el => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(el).visibility !== 'hidden'; };
  const gEl = st => st.el ? st.el.split(',').map(x => document.querySelector(x.trim())).find(visible) : null;
  function guide(i = 0, dir = 1) {
    while (GUIDE[i] && GUIDE[i].el && !gEl(GUIDE[i])) i += dir;   // skip parts that are hidden right now
    if (!GUIDE[i]) return endGuide();
    gI = i; $('gTour').hidden = false;
    const st = GUIDE[i];
    if (st.menu) toggleActMenu(true); else if (!$('actMenu').hidden) toggleActMenu(false);
    const el = gEl(st), hole = $('gHole'), card = $('gCard'), shown = GUIDE.slice(0, i + 1).filter(x => !x.el || gEl(x)).length, total = GUIDE.filter(x => !x.el || gEl(x)).length;
    card.innerHTML = `<span class="g-step">${shown} OF ${total}</span><h3>${st.t}</h3>${st.html()}<div class="g-row"><button class="link-btn" data-g="skip">${st.last ? '' : 'Skip the tour'}</button><span>${i ? '<button class="ghost-btn" data-g="back">Back</button>' : ''}<button class="ghost-btn primary" data-g="next">${st.last ? 'Start chatting' : 'Next'}</button></span></div>`;
    requestAnimationFrame(() => {
      const target = st.menu ? $('actMenu') : el;
      if (target) {
        const r = el.getBoundingClientRect(), r2 = target.getBoundingClientRect(), pad = 6;
        const L = Math.min(r.left, r2.left), T = Math.min(r.top, r2.top), R = Math.max(r.right, r2.right), B = Math.max(r.bottom, r2.bottom);
        hole.classList.remove('none'); Object.assign(hole.style, { left: L - pad + 'px', top: T - pad + 'px', width: R - L + pad * 2 + 'px', height: B - T + pad * 2 + 'px' });
        const cw = card.offsetWidth, ch = card.offsetHeight;
        let top = B + 14; if (top + ch > innerHeight - 10) top = Math.max(10, T - ch - 14);
        let left = Math.min(innerWidth - cw - 12, Math.max(12, (L + R) / 2 - cw / 2));
        if (top + ch > innerHeight - 10 || (top < B && top + ch > T)) { left = R + 14 + cw < innerWidth ? R + 14 : Math.max(12, L - cw - 14); top = Math.max(10, Math.min(innerHeight - ch - 10, (T + B) / 2 - ch / 2)); }
        Object.assign(card.style, { top: top + 'px', left: left + 'px' });
      } else {
        hole.classList.add('none'); Object.assign(card.style, { top: Math.max(10, innerHeight / 2 - card.offsetHeight / 2) + 'px', left: Math.max(12, innerWidth / 2 - card.offsetWidth / 2) + 'px' });
      }
    });
  }
  function endGuide(tryText) { $('gTour').hidden = true; if (!$('actMenu').hidden) toggleActMenu(false); if (tryText) { $('input').value = tryText; send(); } else $('input').focus(); }
  $('gTour').addEventListener('click', e => {
    const tr = e.target.closest('[data-gtry]'); if (tr) return endGuide(tr.dataset.gtry);
    const g = e.target.closest('[data-g]')?.dataset.g;
    if (g === 'next') return GUIDE[gI].last ? endGuide() : guide(gI + 1, 1);
    if (g === 'back') return guide(Math.max(0, gI - 1), -1);
    if (g === 'skip') return endGuide();
  });
  document.addEventListener('keydown', e => { if ($('gTour').hidden) return; if (e.key === 'Escape') { e.stopPropagation(); endGuide(); } if (e.key === 'ArrowRight') { e.preventDefault(); GUIDE[gI].last ? endGuide() : guide(gI + 1, 1); } if (e.key === 'ArrowLeft') guide(Math.max(0, gI - 1), -1); }, true);
  addEventListener('resize', () => { if (!$('gTour').hidden) guide(gI); });
  $('obBack').addEventListener('click', () => { if (obStep === 0) return; if (obStep === 0) obNick = $('obNick')?.value || ''; obStep--; renderTour(); });
  $('obSkip').addEventListener('click', () => { if (obStep === 0) obNick = $('obNick')?.value || ''; finishTour(); });
  $('obBody').addEventListener('input', e => { if (e.target.id === 'obNick') obNick = e.target.value; });
  $('obBody').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'obNick') $('obNext').click(); });
  $('obBody').addEventListener('change', async e => {
    const t = e.target;
    if (t.name === 'obk') { obKeyChoice = t.value; renderTour(); }
    if (t.id === 'obWake') { state.wake = await api.wake.set(t.checked); renderWake(); }
  });
  $('obBody').addEventListener('click', async e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.id === 'obKeySave') {
      const key = $('obKey').value.trim(); if (!key) return;
      state.keys = await api.setKey($('obProv').value, key);
      $('obKeyNote').className = 'note ok'; $('obKeyNote').textContent = '✓ Saved to your Keychain. That provider has no limits now.';
      keyStatus();
    }
    if (t.dataset.theme) { state.settings = (await api.setSettings({ theme: t.dataset.theme })).settings; applyTheme(); renderTour(); }
    if (t.dataset.agent) { await setActive(t.dataset.agent); renderTour(); }
    if (t.dataset.try) finishTour(t.dataset.try);
  });

  api.cloud.onChange(c => { state.cloud = c; renderAccountChip(); renderBanners(); if (settings.isOpen() && settings.current() === 'account') settings.refresh(); });

  // ---------- Cross-window sync
  // 3.11 New model pop-up: the first time a model the Apoji Team released shows up here
  let nmList = [], nmAt = 0;
  function showNewModel() {
    const r = nmList[nmAt]; if (!r) { $('newModelModal').hidden = true; return; }
    const base = personas.find(p => p.id === r.base);
    $('nmHead').textContent = 'New model';
    $('nmBody').innerHTML = `<div class="nm-hero" style="--c:${esc(r.color || '#3dffa0')}"><span class="nm-dot"></span><div><b>${esc(r.name)}</b><small>@${esc(r.handle)}${r.stage === 'beta' ? ' · beta' : r.stage === 'admin' ? ' · admins only' : ''}</small></div></div>
      ${r.tagline ? `<p class="nm-tag">${esc(r.tagline)}</p>` : ''}${r.about ? `<p class="note">${esc(r.about)}</p>` : ''}
      ${(r.features || []).length ? `<div class="nm-feats">${r.features.map(f => `<span class="fb">@${esc(f)}</span>`).join('')}</div>` : ''}
      <p class="note">Runs on ${esc(base?.name || r.base || 'a Nexus agent')}'s model and allowance. Say @${esc(r.handle)} in any chat, or pick it from the agent menu.</p>`;
    $('nmCount').textContent = nmList.length > 1 ? `${nmAt + 1} of ${nmList.length}` : '';
    $('nmNext').hidden = nmAt >= nmList.length - 1;
    $('newModelModal').hidden = false;
  }
  api.onNewModels?.(list => { if (!Array.isArray(list) || !list.length) return; nmList = list; nmAt = 0; setTimeout(showNewModel, personas.some(p => p.id === list[0].id) ? 0 : 800); });
  $('newModelModal').addEventListener('click', async e => {
    if (e.target.id === 'nmNext') { nmAt++; return showNewModel(); }
    if (e.target.id === 'nmTry') { const r = nmList[nmAt]; $('newModelModal').hidden = true; if (r && personas.some(p => p.id === r.id)) await setActive(r.id); $('input').focus(); return; }
    if (e.target.closest('[data-close]') || e.target === $('newModelModal')) $('newModelModal').hidden = true;
  });
  api.onOpenSettings?.(t => settings.open(t));
  api.onSettings(s => {
    const changed = s.activePersona !== state.settings.activePersona || s.omnibrief !== state.settings.omnibrief;
    const fk = s.freeKey?.enabled !== state.settings.freeKey?.enabled;
    state.settings = s; applyTheme();
    if (changed) refreshAgent();
    if (fk) keyStatus();
  });
  api.onKeys(k => { state.keys = k; keyStatus(); });
  api.onShown(({ panel }) => {
    if (panel === 'mission') openMission();
    else if (panel === 'watch') openWatch();
    else if (panel === 'study') openStudy();
    else if (panel === 'settings') settings.open(); else if (panel) settings.open(panel); else if (!settings.isOpen()) input.focus();
    renderWake();
    orb.pulse(.6);
  });

  // ---------- Boot
  applyTheme(); refreshAgent(); renderHistory(); renderFeed(); showQuickHint(); renderAccountChip(); renderBanners(); renderWake(); renderMission(); renderWatches(); renderStaged(); renderDaily();
  orb.setColor(active().color, true);
  function keyStatus() {
    if (Object.keys(state.keys).length) return setTopStatus('STANDBY', '');
    if (state.settings.freeKey?.enabled !== false) return setTopStatus('FREE NEXUS KEY', '');
    setTopStatus('NO KEYS — OPEN SETTINGS', 'err');
  }
  keyStatus();
  input.focus();
  if (!state.settings.onboarded) setTimeout(startTour, 400);
})();
