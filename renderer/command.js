// 4.8.0 Command Center ("Jarvis mode"): a fullscreen orb with HUD panels around it and its own chat at the bottom.
// Data comes from main every 5 seconds (cmd:data: widgets, weather, music, system stats, calendar, tasks, mission, home,
// news). Panels can be moved between the left, right and bottom, hidden and brought back (the layout is saved).
// Extras: a boot sequence (skippable, can be turned off), synthesized UI sounds, a scanning sweep while an agent uses a
// tool, answer cards you can pin or dismiss, and an ambient clock-and-orb screen after you've been idle a while.
(async function () {
  const $ = id => document.getElementById(id);
  const { esc, render: md } = window.NexusMarkdown;
  const api = window.nexus;
  const boot = await api.init();
  let personas = boot.personas;
  const providers = boot.providers, catalog = boot.features || [];
  const state = { settings: boot.settings, keys: boot.keys, data: null, editing: false, pinned: [], cards: [], idleAt: Date.now(), cpuHist: [], current: null };
  const C = () => state.data?.settings || state.settings.command || {};
  const persona = id => personas.find(p => p.id === id) || personas[0];
  const active = () => persona(state.settings.activePersona);
  const bindOf = p => (state.settings.bindings?.[p.id]?.provider ? state.settings.bindings[p.id] : null) || (p.legacy ? state.settings.legacyBinding : null) || {};
  const providerLabel = p => (providers[bindOf(p).provider]?.label || '').replace(/ \(.*\)/, '');
  window.NexusTheme.apply(state.settings);
  document.body.classList.add((state.settings.command?.style || 'solid') === 'glass' ? 'glass' : 'solid');
  $('ver').textContent = 'v' + (boot.version || '');

  // ---------- orb
  const orb = window.NexusOrb.create($('orb'), { color: active().color, skin: window.NexusOrb.skinFor(active(), state.settings, !!boot.flags?.flags?.orb_skins?.on),
    detail: window.NexusOrb.detailOn(state.settings), label: `${active().handle || active().name} · online` });
  const paintAgent = () => {
    const p = active();
    orb.setColor(p.color); orb.setSkin(window.NexusOrb.skinFor(p, state.settings, !!boot.flags?.flags?.orb_skins?.on)); orb.setDetail(window.NexusOrb.detailOn(state.settings));
    $('agentName').textContent = String(p.handle || p.name).toUpperCase(); $('agentName').style.color = p.color;
  };
  const setOrbStatus = (txt, mode) => { $('orbStatus').textContent = txt; orb.setLabel(`${active().handle || active().name} · ${txt.toLowerCase()}`); if (mode) orb.setMode(mode); };
  paintAgent(); setOrbStatus('STANDING BY', 'idle');

  // ---------- sounds (synthesized with WebAudio, nothing to download)
  let actx = null;
  function tone(freq, dur = .08, { type = 'sine', gain = .5, slide = 0, delay = 0 } = {}) {
    const c = C(); if (c.sounds === false || !(c.volume > 0)) return;
    try {
      actx = actx || new AudioContext();
      const t0 = actx.currentTime + delay, o = actx.createOscillator(), g = actx.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t0); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain * (c.volume / 100) * .25, t0 + .01); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
      o.connect(g).connect(actx.destination); o.start(t0); o.stop(t0 + dur + .02);
    } catch { /* no audio device */ }
  }
  const SFX = {
    blip: () => tone(1320, .05, { type: 'square', gain: .25 }),
    send: () => { tone(660, .07, { gain: .5 }); tone(990, .09, { gain: .4, delay: .06 }); },
    done: () => { tone(880, .12, { gain: .4 }); tone(1320, .16, { gain: .35, delay: .09 }); },
    scan: () => tone(420, .5, { type: 'sawtooth', gain: .12, slide: 600 }),
    boot: () => { tone(110, 1.2, { type: 'sawtooth', gain: .2, slide: 330 }); [523, 659, 784, 1046].forEach((f, i) => tone(f, .18, { gain: .3, delay: .9 + i * .1 })); },
    close: () => tone(700, .25, { gain: .3, slide: -500 }),
    error: () => { tone(220, .14, { type: 'square', gain: .25 }); tone(180, .2, { type: 'square', gain: .25, delay: .12 }); }
  };
  const paintSound = () => $('btnSound').classList.toggle('on', C().sounds !== false);

  // ---------- helpers
  const pad = n => String(n).padStart(2, '0');
  const ago = ms => { const s = Math.round(ms / 1000); return s < 60 ? `${s}s` : s < 3600 ? `${Math.round(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h ${Math.round(s % 3600 / 60)}m` : `${Math.round(s / 86400)}d`; };
  const until = at => { const s = Math.max(0, Math.round((at - Date.now()) / 1000)); return s >= 3600 ? `${Math.floor(s / 3600)}h ${pad(Math.floor(s % 3600 / 60))}m` : `${pad(Math.floor(s / 60))}:${pad(s % 60)}`; };
  const time = ms => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const bytes = b => b >= 1e9 ? (b / 1073741824).toFixed(1) + ' GB' : Math.round(b / 1048576) + ' MB';
  const meter = (label, pct, right) => `<div class="meter"><span>${label}</span><div class="bar ${pct > 85 ? 'hot' : ''}"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></div><span>${right ?? Math.round(pct) + '%'}</span></div>`;

  const SVG = { prev: '<svg viewBox="0 0 24 24"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg>', next: '<svg viewBox="0 0 24 24"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M7 5v14l12-7z"/></svg>', pause: '<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>',
    mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>' };
  // ---------- panels
  const PANEL = {
    clock: { title: 'Local time', body: () => {
      const d = new Date(), h = d.getHours(), w = state.data?.extra?.weather;
      return `<div class="clk-t" data-live="clock">${pad(h % 12 || 12)}:${pad(d.getMinutes())}<small>${pad(d.getSeconds())}</small></div>
        <div class="clk-d">${d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })} · ${h < 12 ? 'AM' : 'PM'}</div>
        ${w ? `<div class="wx"><b>${Math.round(w.temp)}°${esc(String(w.unit || '').replace('°', ''))}</b><span>${esc(w.text || '')}<br><span class="muted mono">${esc(w.place || '')}${w.hi != null ? ` · H ${Math.round(w.hi)}° L ${Math.round(w.lo)}°` : ''}</span></span></div>`
          : `<div class="wx"><span class="muted">Add your city in Settings → Personal to see the weather.</span></div>`}`; } },
    system: { title: 'System', sub: () => esc(state.data?.sys?.host || ''), body: () => {
      const s = state.data?.sys; if (!s) return '<div class="empty">Reading sensors…</div>';
      const b = s.battery;
      return `${meter('CPU', s.cpu)}<canvas class="spark" id="cpuSpark"></canvas>${meter('MEMORY', s.mem.pct, bytes(s.mem.used))}
        ${b ? meter(b.charging ? 'BATT ⚡' : 'BATTERY', b.pct) : ''}
        ${s.temp ? (s.temp.c != null ? meter('TEMP', Math.max(0, Math.min(100, (s.temp.c - 30) / 70 * 100)), `${Math.round(s.temp.c)}°C`) : `<div class="kv"><span>THERMAL</span><b style="color:${/serious|critical/.test(s.temp.state) ? 'var(--danger)' : 'inherit'}">${esc(String(s.temp.state || '').toUpperCase())}</b></div>`) : ''}
        <div class="kv"><span>NETWORK</span><b>${s.net.online ? esc(s.net.kind || 'Online') : 'OFFLINE'}</b></div>
        <div class="kv"><span>CORES</span><b>${s.cores}</b></div><div class="kv"><span>UPTIME</span><b>${ago(s.uptime * 1000)}</b></div>`; } },
    calendar: { title: 'Schedule', body: () => {
      const cal = state.data?.cal, rem = state.data?.widget?.reminders || [], now = Date.now();
      const items = [...(cal || []).map(e => ({ at: e.start, title: e.title, end: e.end, allDay: e.allDay, kind: 'event' })), ...rem.map(r => ({ at: r.at, title: r.title, kind: 'reminder', id: r.id }))]
        .sort((a, b) => a.at - b.at).slice(0, 6);
      const next = items.find(i => i.at > now && !i.allDay);
      let html = next ? `<div class="muted mono" style="font-size:10.5px;letter-spacing:.14em">NEXT · ${esc(next.title).slice(0, 40)}</div><div class="big-cd" data-cd="${next.at}">${until(next.at)}</div>` : '';
      html += items.length ? items.map(i => `<div class="ev ${i === next ? 'next' : ''}"><span class="t">${i.allDay ? 'ALL DAY' : i.at <= now ? 'NOW' : time(i.at)}</span><span class="n">${i.kind === 'reminder' ? '⏰ ' : ''}${esc(i.title)}</span><span class="cd" ${i.at > now ? `data-cd="${i.at}"` : ''}>${i.at > now ? until(i.at) : ''}</span></div>`).join('')
        : '<div class="empty">Nothing coming up.</div>';
      if (cal === null) html += `<div class="empty" style="margin-top:6px">${window.nexusPlatform?.win ? 'Reminders you set in Nexus show here.' : 'Turn on Apple Calendar (Settings → Connectors) to see your events here.'}</div>`;
      return html; } },
    goals: { title: 'Goals & study', body: () => {
      const w = state.data?.widget; if (!w) return '<div class="empty">Loading…</div>';
      const g = w.goals || { items: [] };
      return `${g.items.length ? g.items.slice(0, 5).map(i => `<div class="chk ${i.done ? 'done' : ''}" data-goal="${esc(i.id)}"><i></i>${esc(i.text)}</div>`).join('') : '<div class="empty">No goals this week. Add some from the Goals panel.</div>'}
        <div class="stats3"><div><b>${w.streak || 0}</b><span>STREAK</span></div><div><b>${w.due || 0}</b><span>CARDS DUE</span></div><div><b>${(w.points || 0).toLocaleString()}</b><span>CIRKTS</span></div></div>`; } },
    tasks: { title: 'Agent Tasks', sub: () => state.data?.handoff ? 'hand-off on' : 'hand-off off', body: () => {
      const list = state.data?.tasks || [], run = list.filter(t => ['run', 'verify'].includes(t.k)), done = list.filter(t => !['run', 'verify'].includes(t.k)).slice(0, 3);
      const row = t => `<div class="tk" style="--at:${esc(t.agent?.color || 'var(--accent)')}"><div class="h"><b>${esc(t.agent?.name || 'Agent')}</b><span>${esc(t.label || 'Task')}</span><em class="pill ${t.k}">${{ run: 'RUN', verify: 'VERIFY', ok: 'DONE', fail: 'FAIL', stop: 'STOP' }[t.k] || t.k}</em></div>${['run', 'verify'].includes(t.k) ? `<div class="bar"><i style="width:${t.p}%"></i></div>` : ''}</div>`;
      return (run.length ? run.map(row).join('') : '<div class="empty">No tasks running.</div>') + done.map(row).join('') + `<button class="lnk" data-open="tasks">OPEN AGENT TASKS ›</button>`; } },
    mission: { title: 'Mission', sub: () => { const m = state.data?.mission; return m ? `${esc(m.status)} · ${ago(m.elapsed)} / ${ago(m.budget)}` : ''; }, body: () => {
      const m = state.data?.mission; if (!m) return '<div class="empty">No mission running. Start one from the chat (⋯ → Mission) and its steps show here as a flowchart.</div>';
      const steps = m.steps.length ? m.steps : [{ label: 'Planning', status: 'running' }];
      return `<div style="font-size:13px;margin-bottom:6px">${esc(m.title)}</div><div class="flow">${steps.map(s => `<div class="node ${s.status === 'running' ? 'running' : s.status === 'error' || s.status === 'denied' ? 'error' : 'done'}"><i></i><span>${esc(s.label)}</span><small>${esc(s.tool || '')}</small></div>`).join('')}
        ${m.status === 'running' ? '<div class="node running"><i></i><span class="muted">…</span></div>' : ''}</div>${m.error ? `<div class="empty" style="color:var(--danger)">${esc(m.error)}</div>` : ''}`; } },
    music: { title: 'Now playing', body: () => {
      const t = state.data?.extra?.music || '', on = t && !/nothing|not playing/i.test(t), src = state.data?.extra?.media ? 'media' : '';
      return `<div class="mu-t">${on ? esc(t) : '<span class="muted">Nothing playing.</span>'}</div><div class="eq ${on ? '' : 'off'}">${Array.from({ length: 16 }, (_, i) => `<i style="animation-delay:-${(i * .13) % 1}s"></i>`).join('')}</div>
        <div class="mu-b"><button data-mu="previous" data-src="${src}" title="Previous">${SVG.prev}</button><button data-mu="${on ? 'pause' : 'resume'}" data-src="${src}" title="${on ? 'Pause' : 'Play'}">${on ? SVG.pause : SVG.play}</button><button data-mu="next" data-src="${src}" title="Next">${SVG.next}</button></div>`; } },
    home: { title: 'Nexus at Home', body: () => {
      const h = state.data?.home; if (!h) return '<div class="empty">Not set up. Settings → Nexus at Home turns a computer into an always-on server.</div>';
      return `<div class="kv"><span>ROLE</span><b>${h.role === 'server' ? 'SERVER' : 'CLIENT'}${h.name ? ' · ' + esc(h.name) : ''}</b></div><div class="kv"><span>STATUS</span><b style="color:${h.online ? 'var(--accent)' : 'var(--danger)'}">${h.online ? 'ONLINE' : 'OFFLINE'}</b></div>
        ${h.role === 'server' ? `<div class="kv"><span>DEVICES</span><b>${h.devicesOn}/${h.devices}</b></div><div class="kv"><span>ALWAYS-ON AGENTS</span><b>${h.agents}</b></div>` : ''}
        ${h.backupAt ? `<div class="kv"><span>LAST BACKUP</span><b>${ago(Date.now() - h.backupAt)} ago</b></div>` : ''}`; } },
    // 4.8.1: voice first. "Hey Nexus" (always on while this is open) or Space talks; ⌨ (or just start typing) shows the text box
    transcript: { title: 'Transcript', sub: () => esc(convTitle()), body: () => `<div class="tr-list" id="trList">${transcriptRows()}</div>
      <div class="tr-voice" id="ccVoice" ${state.typing ? 'hidden' : ''}><i class="wv"><b></b><b></b><b></b><b></b><b></b></i><span id="ccHint">${esc(voiceHint())}</span><span class="sp"></span>
        <button class="sp-ctl" id="ccPause" title="Pause (P)" hidden>PAUSE</button><button class="sp-ctl" id="ccStopTalk" title="Stop talking" hidden>STOP</button>
        <button class="mic" id="ccMic" title="Talk now (Space)" aria-label="Talk now">${SVG.mic}</button><button class="kb" id="ccKb" title="Type instead" aria-label="Type instead">⌨</button></div>
      <div class="tr-in" id="ccType" ${state.typing ? '' : 'hidden'}><input id="ccInput" placeholder="Ask ${esc(active().handle || active().name)}… (@mention to switch agents)" spellcheck="false" autocomplete="off"><button class="mic" id="ccMic2" title="Talk instead">${SVG.mic}</button><button id="ccSend">SEND</button></div>` },
    news: { title: 'Apoji News', body: () => { const n = state.data?.news || []; return n.length ? `<div class="tick"><div>${n.map(x => `<span><b>${x.kind === 'update' ? 'UPDATE' : 'NEWS'}</b>${esc(x.title)}</span>`).join('')}</div></div>` : '<div class="empty">No news right now.</div>'; } }
  };

  // ---------- layout
  const layout = () => (C().layout && C().layout.length ? C().layout : Object.keys(PANEL).map(id => ({ id, side: ['tasks', 'mission', 'music', 'home'].includes(id) ? 'r' : ['transcript', 'news'].includes(id) ? 'b' : 'l', on: true })));
  function buildPanels() {
    const keepInput = $('ccInput')?.value || '', hadFocus = document.activeElement?.id === 'ccInput';
    ['colL', 'colR', 'colB'].forEach(id => { $(id).innerHTML = ''; });
    for (const it of layout()) {
      if (!it.on || !PANEL[it.id]) continue;
      const el = document.createElement('section');
      el.className = 'pn'; el.dataset.panel = it.id;
      el.innerHTML = `<h3><span>${PANEL[it.id].title}</span><small class="psub"></small><span class="sp"></span><span class="tools"><button data-mv="l" title="Move to the left">L</button><button data-mv="b" title="Move to the bottom">B</button><button data-mv="r" title="Move to the right">R</button><button data-mv="up" title="Move up">↑</button><button data-hide title="Hide">✕</button></span></h3><div class="pb"></div>`;
      $({ l: 'colL', r: 'colR', b: 'colB' }[it.side]).appendChild(el);
    }
    paintPanels(true);
    if ($('ccInput')) { $('ccInput').value = keepInput; if (hadFocus) $('ccInput').focus(); }
    if (state.editing) paintSettings();
  }
  function paintPanels(all) {
    document.querySelectorAll('.pn').forEach(el => {
      const id = el.dataset.panel, P = PANEL[id];
      if (!all && id === 'transcript') { const l = $('trList'); if (l) { const atEnd = l.scrollTop + l.clientHeight >= l.scrollHeight - 8; l.innerHTML = transcriptRows(); if (atEnd) l.scrollTop = l.scrollHeight; } el.querySelector('.psub').innerHTML = P.sub?.() || ''; return; }
      if (!all && id === 'news' && el.querySelector('.tick')) return;   // don't restart the ticker every refresh
      el.querySelector('.psub').innerHTML = P.sub?.() || '';
      el.querySelector('.pb').innerHTML = P.body();
    });
    drawSpark();
    const tl = $('trList'); if (tl) tl.scrollTop = tl.scrollHeight;
  }
  // 4.8.4: drag a panel by its title to anywhere on the left, right or bottom; it snaps into the gap that opens up
  // (Esc cancels). The order and side are saved like the L · B · R buttons.
  (function dragPanels() {
    let drag = null;
    const cols = () => [['l', $('colL')], ['r', $('colR')], ['b', $('colB')]];
    const zoneAt = (x, y) => {
      for (const [side, el] of cols()) { const r = el.getBoundingClientRect(); const pad = side === 'b' ? 30 : 20; if (x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= Math.max(r.bottom, r.top + 60) + pad) return [side, el]; }
      // an empty bottom row has no size: the strip above the bottom edge counts as it
      if (y > innerHeight - 140) return ['b', $('colB')];
      return null;
    };
    function place(x, y) {
      const z = zoneAt(x, y); drag.slot.remove(); drag.side = null; if (!z) return;
      const [side, el] = z, horiz = side === 'b';
      const items = [...el.querySelectorAll(':scope > .pn')].filter(p => p !== drag.el);
      const before = items.find(p => { const r = p.getBoundingClientRect(); return horiz ? x < r.left + r.width / 2 : y < r.top + r.height / 2; });
      drag.slot.style.height = horiz ? '' : drag.h + 'px';
      before ? el.insertBefore(drag.slot, before) : el.appendChild(drag.slot);
      drag.side = side; drag.before = before?.dataset.panel || null;
    }
    document.addEventListener('pointerdown', e => {
      const h = e.target.closest('.pn > h3'); if (!h || e.button !== 0 || e.target.closest('button, input, select, a')) return;
      const el = h.parentElement; drag = { el, x0: e.clientX, y0: e.clientY, on: false, id: el.dataset.panel };
    });
    document.addEventListener('pointermove', e => {
      if (!drag) return;
      if (!drag.on) {
        if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
        const r = drag.el.getBoundingClientRect(); drag.on = true; drag.h = r.height; drag.dx = drag.x0 - r.left; drag.dy = drag.y0 - r.top;
        drag.ghost = drag.el.cloneNode(true); drag.ghost.classList.add('pn-ghost'); drag.ghost.style.width = r.width + 'px'; document.body.appendChild(drag.ghost);
        drag.slot = document.createElement('div'); drag.slot.className = 'pn-slot'; drag.el.classList.add('pn-dragging'); document.body.classList.add('dragging-panel'); SFX.blip();
      }
      drag.ghost.style.left = (e.clientX - drag.dx) + 'px'; drag.ghost.style.top = (e.clientY - drag.dy) + 'px';
      place(e.clientX, e.clientY);
    });
    const end = ok => {
      if (!drag) return; const d = drag; drag = null;
      if (!d.on) return;
      d.ghost.remove(); d.slot.remove(); d.el.classList.remove('pn-dragging'); document.body.classList.remove('dragging-panel');
      if (!ok || !d.side) return;
      const list = layout().map(x => ({ ...x })), me = list.find(x => x.id === d.id); if (!me) return;
      const rest = list.filter(x => x !== me); me.side = d.side; me.on = true;
      let i = d.before ? rest.findIndex(x => x.id === d.before) : -1;
      if (i < 0) { const last = rest.map(x => x.side).lastIndexOf(d.side); i = last < 0 ? rest.length : last + 1; }
      rest.splice(i, 0, me); SFX.done(); saveLayout(rest);
    };
    document.addEventListener('pointerup', () => end(true));
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && drag?.on) { e.stopImmediatePropagation(); end(false); } }, true);
  })();
  async function saveLayout(list) { const l = await api.command.layout(list); state.data = { ...(state.data || {}), settings: { ...C(), layout: l } }; buildPanels(); }
  function movePanel(id, how) {
    const list = layout().map(x => ({ ...x })), i = list.findIndex(x => x.id === id); if (i < 0) return;
    if (how === 'up') { const side = list[i].side; let j = i - 1; while (j >= 0 && list[j].side !== side) j--; if (j >= 0) [list[i], list[j]] = [list[j], list[i]]; }
    else if (how === 'hide') list[i].on = false;
    else if (how === 'show') list[i].on = true;
    else list[i].side = how;
    SFX.blip(); saveLayout(list);
  }
  function drawSpark() {
    const c = $('cpuSpark'); if (!c) return;
    const w = c.clientWidth, h = c.clientHeight, D = devicePixelRatio || 1; c.width = w * D; c.height = h * D;
    const x = c.getContext('2d'); x.scale(D, D);
    const pts = state.cpuHist, acc = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#3dffa0';
    if (pts.length < 2) return;
    const n = pts.length - 1;
    x.beginPath(); pts.forEach((v, i) => { const px = i / n * w, py = h - 2 - v / 100 * (h - 4); i ? x.lineTo(px, py) : x.moveTo(px, py); });
    x.strokeStyle = acc; x.lineWidth = 1.3; x.shadowColor = acc; x.shadowBlur = 6; x.stroke();
    x.lineTo(w, h); x.lineTo(0, h); x.closePath(); x.globalAlpha = .15; x.fillStyle = acc; x.shadowBlur = 0; x.fill();
  }

  // ---------- data
  function applyData(d) {
    if (!d) return;
    const styleChanged = state.data && JSON.stringify(state.data.settings?.layout) !== JSON.stringify(d.settings?.layout);
    state.data = d;
    if (d.sys) { state.cpuHist.push(d.sys.cpu); if (state.cpuHist.length > 40) state.cpuHist.shift(); }
    $('netChip').classList.toggle('off', d.sys ? !d.sys.net.online : !navigator.onLine);
    $('netChip').querySelector('span').textContent = (d.sys ? d.sys.net.online : navigator.onLine) ? 'ONLINE' : 'OFFLINE';
    if (styleChanged) buildPanels(); else paintPanels(false);
    paintSound();
  }
  api.command.onData(applyData);

  // ---------- chat (its own, like Quick Chat). Uses the chat you last had open here, or the chat window's.
  const session = { convId: null, conv: null };
  {
    const want = state.settings.commandConv, list = boot.conv.summary?.list || [];
    session.convId = want && list.some(c => c.id === want) ? want : boot.conv.active?.id || null;
    if (session.convId) session.conv = await api.conv.get(session.convId).catch(() => null);
  }
  const convTitle = () => session.conv?.title || 'New chat';
  const voiceHint = () => state.listening ? (state.convo ? 'Listening… say “bye” to end' : 'Listening…') : state.current ? 'Working on it…' : state.convo ? 'In a conversation' : state.wakeOff ? 'Press Space to talk' : 'Say “Hey Nexus”';
  function setTyping(on) {
    state.typing = on; const v = $('ccVoice'), t = $('ccType'); if (v) v.hidden = on; if (t) t.hidden = !on;
    if (on) setTimeout(() => $('ccInput')?.focus(), 0);
  }
  const paintHint = () => { const h = $('ccHint'); if (h) h.textContent = voiceHint(); $('ccVoice')?.classList.toggle('live', !!state.listening); };
  function transcriptRows() {
    const msgs = (session.conv?.messages || []).filter(m => m.role === 'user' || m.role === 'assistant').slice(-12);
    const rows = msgs.map(m => { const p = m.role === 'assistant' ? persona(m.persona) : null;
      return `<div class="tr-row ${m.role}"><b style="${p ? `color:${esc(p.color)}` : ''}">${m.role === 'user' ? 'YOU' : esc(String(p?.handle || p?.name || 'NEXUS').toUpperCase())}</b><span>${esc(String(m.content || '').replace(/[#*_`>]/g, '').slice(0, 400))}</span></div>`; });
    if (state.current) rows.push(`<div class="tr-row"><b style="color:${esc(state.current.persona.color)}">${esc(String(state.current.persona.handle || '').toUpperCase())}</b><span>${esc(state.current.text.slice(-400)) || '…'}</span></div>`);
    return rows.join('') || '<div class="empty">Say something, or type below. Answers show up as cards around the orb.</div>';
  }
  async function send(spoken) {
    const input = $('ccInput');
    if (state.current) { api.abort?.(state.current.requestId); return; }
    const text = String(spoken ?? input?.value ?? '').trim(); if (!text) return;
    const ci = window.NexusChat.commandIntent?.(text);
    if (ci === 'close') return exit();
    if (ci === 'open') { input.value = ''; return; }
    const mentions = window.NexusChat.parseMentions(text, personas, catalog);
    if (mentions.agent) { await api.setSettings({ activePersona: mentions.agent.id }); state.settings.activePersona = mentions.agent.id; paintAgent(); }
    if (input) input.value = ''; SFX.send(); wake(); paintHint();
    const conv = await api.conv.append({ role: 'user', content: text, via: 'command' }, session.convId || 'new');
    if (session.convId !== conv.id) api.setSettings({ commandConv: conv.id });
    session.convId = conv.id; session.conv = conv;
    const p = active(), requestId = Math.random().toString(36).slice(2);
    state.current = { requestId, text: '', persona: p };
    setBusy(true); setOrbStatus('THINKING', 'thinking'); paintPanels(false);
    const res = await api.send(requestId, p.id, window.NexusChat.toApiMessages(conv.messages, p.id, personas), false, mentions.features, conv.id);
    const cur = state.current; state.current = null; setBusy(false); scanEnd();
    const msg = window.NexusChat.replyMessage(res, p.id, { via: 'command' }, cur.text);
    session.conv = await api.conv.append(msg, conv.id);
    paintPanels(false);
    if (!res.ok && !res.aborted) { SFX.error(); setOrbStatus('ERROR', 'error'); setTimeout(() => setOrbStatus('STANDING BY', 'idle'), 2600); }
    else { SFX.done(); setOrbStatus('STANDING BY', 'idle'); }
    paintHint();
    if (msg.content) addCard({ title: String(p.handle || p.name).toUpperCase(), color: p.color, body: msg.content, error: !res.ok });
    const wantSpeak = state.speakNext; state.speakNext = false;
    if (res.ok && msg.content && (res.featureData?.speak || wantSpeak)) await afterReply(msg.content, msg.persona);
    else if (state.convo) endConvo();   // an error or nothing to say ends the conversation
    else if (wantSpeak) api.command.rewake();
  }
  function setBusy(b) { const s = $('ccSend'); if (s) { s.textContent = b ? 'STOP' : 'SEND'; } }
  api.onChunk(({ requestId, text }) => {
    if (!state.current || state.current.requestId !== requestId) return;
    if (!state.current.text) setOrbStatus('ANSWERING', 'speaking');
    state.current.text += text; orb.setLevel(.4 + Math.random() * .4);
    const l = $('trList'); if (l) { l.innerHTML = transcriptRows(); l.scrollTop = l.scrollHeight; }
  });
  // tools: the scanning sweep, with what the agent is doing
  const SCAN = [[/screen|look_at|window/, 'SCANNING SCREEN'], [/file|folder|spotlight|read_/, 'READING FILES'], [/web|search|fetch|browse|news/, 'SEARCHING THE WEB'], [/calendar|reminder/, 'CHECKING CALENDAR'], [/code|run|python|shell/, 'RUNNING CODE'], [/memory|chat_search|knowledge/, 'SEARCHING MEMORY']];
  let scanT = null;
  function scanStart(tool, label) {
    if (C().scan === false) return;
    const t = String(tool || '').toLowerCase(), hit = SCAN.find(([re]) => re.test(t));
    $('scanLabel').textContent = hit ? hit[1] : String(label || 'WORKING').toUpperCase().slice(0, 36);
    if ($('scan').hidden) SFX.scan();
    $('scan').hidden = false; clearTimeout(scanT); scanT = setTimeout(scanEnd, 20000);
  }
  function scanEnd() { clearTimeout(scanT); $('scan').hidden = true; }
  api.onChatEvent(ev => {
    if (!state.current || state.current.requestId !== ev.requestId) return;
    if (ev.type === 'status') {
      if (ev.status === 'tool') { scanStart(ev.tool, ev.label); setOrbStatus(String(ev.label || 'USING A TOOL').toUpperCase().slice(0, 28), 'thinking'); }
      else if (ev.status === 'writing') scanEnd();
    } else if (ev.type === 'activity') { const a = ev.activity || {}; if (a.status === 'running') scanStart(a.tool, a.label); else scanEnd(); }
  });
  api.onConfirm?.(c => {
    if (!state.current || state.current.requestId !== c.requestId) return;
    const card = addCard({ title: 'APPROVE?', color: '#ffd166', body: `**${c.label || c.tool}**\n\n${c.detail || ''}`, buttons: [['Allow', true], ['Deny', false]], onButton: yes => api.confirmReply(c.callId, yes) });
    card.classList.add('pinned');
  });

  // 4.8.4: how to use it, in one card (press ? or H; it shows by itself the first time)
  function helpCard() {
    if (document.querySelector('.card.help')) return;
    const el = addCard({ title: 'HOW TO USE IT', body: [
      '- **Talk:** say “Hey Nexus” (or “Hey Paragon”…), or press **Space**. It keeps listening after it answers; say “bye” to stop.',
      '- **Type:** just start typing, or press ⌨.', '- **Pause / stop talking:** **P**, or the buttons by the mic.',
      '- **Move panels:** drag a panel by its title and drop it where you want it.', '- **Settings and layout:** **L** · **Sounds:** **M** · **Ambient:** **A** · **Exit:** **Esc**'].join('\n') });
    el.classList.add('help', 'pinned'); el.querySelector('[data-pin]')?.remove();
  }
  if (!state.settings.command?.helpSeen) { setTimeout(helpCard, 2600); api.setSettings({ command: { ...(state.settings.command || {}), helpSeen: true } }).catch(() => {}); }
  // ---------- answer cards (the newest two show; pinned ones stay)
  function addCard({ title, color, body, error, buttons, onButton }) {
    const el = document.createElement('div');
    el.className = 'card' + (error ? ' err' : '');
    el.innerHTML = `<div class="ch" style="color:${esc(color || 'var(--accent)')}"><span>${esc(title)}</span><span class="sp"></span><button data-pin title="Pin">PIN</button><button data-x title="Dismiss">✕</button></div><div class="md">${md(String(body || ''))}</div>${buttons ? `<div class="mu-b">${buttons.map(([l], i) => `<button data-b="${i}">${esc(l)}</button>`).join('')}</div>` : ''}`;
    el.querySelector('[data-x]').onclick = () => { el.remove(); paintCards(); SFX.blip(); };
    el.querySelector('[data-pin]').onclick = () => { el.classList.toggle('pinned'); el.querySelector('[data-pin]').textContent = el.classList.contains('pinned') ? 'UNPIN' : 'PIN'; paintCards(); };
    el.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { onButton?.(buttons[+b.dataset.b][1]); el.remove(); paintCards(); });
    $('cards').prepend(el); paintCards();
    return el;
  }
  function paintCards() {
    const all = [...$('cards').children], loose = all.filter(c => !c.classList.contains('pinned'));
    const room = Math.max(0, 2 - all.filter(c => c.classList.contains('pinned')).length);
    loose.slice(Math.max(room, 1)).forEach(c => c.remove());
    document.body.classList.toggle('has-cards', $('cards').children.length > 0);
  }

  // ---------- voice (dictation; a spoken question gets a spoken answer)
  const speaker = window.NexusVoice.createSpeaker(api, { onLevel: v => orb.setLevel(v), getSettings: () => state.settings });
  // 4.8.3: pause / resume / stop while it talks (P, the buttons, or Alt+Shift+P from anywhere)
  const paintSpeak = ({ speaking, paused } = {}) => {
    const p = $('ccPause'), x = $('ccStopTalk'); if (p) { p.hidden = !speaking; p.textContent = paused ? 'RESUME' : 'PAUSE'; } if (x) x.hidden = !speaking;
    if (speaking) setOrbStatus(paused ? 'PAUSED' : 'SPEAKING', paused ? 'idle' : 'speaking');
  };
  speaker.onState?.(paintSpeak);
  const capture = window.NexusVoice.createCapture(api, {
    getState: () => ({ settings: state.settings, keys: state.keys, helperBuilt: boot.helper?.built }),
    onPartial: t => { if ($('ccInput')) $('ccInput').value = t; orb.setLevel(.5); },
    onLevel: v => orb.setLevel(v)
  });
  // 4.8.2: Hey Nexus conversations, like Quick Ask's: after an answer it listens again (say "that's all" / "bye" to stop,
  // or say nothing), and you can talk over it while it speaks (barge-in, on-device speech only). Settings → Voice.
  const convoOn = () => C().converse !== false && state.settings.voice?.conversation !== false;
  function endConvo(label) {
    state.convo = false; state.listening = false; paintHint();
    if (label) { setOrbStatus(label, 'idle'); setTimeout(() => { if (!state.convo && !state.current) setOrbStatus('STANDING BY', 'idle'); }, 1400); }
    else if (!state.current) setOrbStatus('STANDING BY', 'idle');
    api.command.rewake();   // Hey Nexus listens again
  }
  const bargeCapture = window.NexusVoice.createCapture(api, { getState: () => ({ settings: state.settings, keys: state.keys, helperBuilt: boot.helper?.built }), onPartial: t => bargeHandler?.(t) });
  let bargeHandler = null;
  const words = t => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, ' ').split(/\s+/).filter(Boolean);
  async function afterReply(reply, personaId) {
    setOrbStatus('SPEAKING', 'speaking');
    const canBarge = state.convo && state.settings.voice?.bargeIn !== false && bargeCapture.engine?.() === 'apple';
    let interrupted = false, speaking = true, heard = '';
    const speech = speaker.speak(reply, undefined, { persona: personaId }).catch(() => null);
    let bargeDone = null;
    if (canBarge) {
      const replyWords = new Set(words(reply));
      bargeHandler = t => {
        if (interrupted) { heard = t; return; }
        const w = words(t), fresh = w.filter(x => !replyWords.has(x));
        const stopNow = (/^(stop|wait|hold on|hang on|never mind)\b/i.test(t.trim()) || window.NexusChat.stopCommand(t)) && w.some(x => !replyWords.has(x));
        if (stopNow || (w.length >= 2 && fresh.length / w.length >= 0.6)) { interrupted = true; heard = t; speaker.stop(); setOrbStatus('LISTENING', 'listening'); }
      };
      bargeDone = (async () => {
        await new Promise(r => setTimeout(r, 450));
        while (speaking) { const t = await bargeCapture.start().catch(() => null); if (interrupted) return t; if (t === null && !speaking) break; }
        return null;
      })();
    }
    await speech; speaking = false;
    if (canBarge && !interrupted) bargeCapture.stop?.();
    let said = interrupted ? await bargeDone : null; bargeHandler = null;
    if (interrupted) {
      said = String(said || heard || '').trim();
      const cmd = said && window.NexusChat.stopCommand(said);
      if (cmd) return endConvo(cmd);
      if (said) { state.speakNext = true; return send(said); }
    }
    if (state.convo) return dictate({ followUp: true });
    setOrbStatus('STANDING BY', 'idle'); api.command.rewake();
  }
  async function dictate({ followUp = false } = {}) {
    if (capture.listening) return capture.stop();
    if (state.current) return;
    speaker.stop?.();
    if (!followUp) state.convo = convoOn();
    state.listening = true; paintHint(); setOrbStatus(followUp ? 'LISTENING · SAY BYE TO END' : 'LISTENING', 'listening'); SFX.blip(); wake();
    let text = '';
    try { text = await capture.start(); }
    catch (e) { addCard({ title: 'MIC', body: e.message, error: true }); }
    finally { state.listening = false; paintHint(); }
    text = String(text || '').trim();
    const cmd = text && window.NexusChat.stopCommand(text);
    if (cmd) return endConvo(cmd);                       // "that's all" → GOODBYE
    if (!text) return endConvo(followUp ? 'DONE' : "DIDN'T CATCH THAT");
    state.speakNext = state.settings.voice?.speakChatReplies !== false || state.convo;
    await send(text);
  }
  // Hey Nexus (main sends this instead of opening Quick Ask while the Command Center is open)
  api.command.onWake?.(async ({ text } = {}) => {
    wake(); if ($('boot') && !$('boot').hidden) $('boot').click();
    speaker.stop?.();
    if (text) { state.convo = convoOn(); state.speakNext = true; await send(text); }
    else dictate();
  });
  // the keyboard is not a conversation: a typed question ends one
  const typedEndsConvo = () => { if (state.convo && !state.listening) state.convo = false; };

  // ---------- ambient mode
  function wake() {
    state.idleAt = Date.now();
    if (document.body.classList.contains('ambient')) { document.body.classList.remove('ambient'); $('ambientClock').hidden = true; }
  }
  function setAmbient(on) { document.body.classList.toggle('ambient', on); $('ambientClock').hidden = !on; $('btnAmbient').classList.toggle('on', on); if (on) paintAmbient(); }
  function paintAmbient() { const d = new Date(); $('ambTime').textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); $('ambDate').textContent = d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }); }
  ['mousemove', 'mousedown', 'keydown', 'wheel'].forEach(t => addEventListener(t, () => { if (document.body.classList.contains('ambient') && t === 'mousemove' && Date.now() - state.idleAt < 600) return; wake(); }, { passive: true }));

  // ---------- ticking: clock, countdowns, ambient
  setInterval(() => {
    const ck = document.querySelector('[data-live="clock"]');
    if (ck) { const d = new Date(); ck.innerHTML = `${pad(d.getHours() % 12 || 12)}:${pad(d.getMinutes())}<small>${pad(d.getSeconds())}</small>`; }
    document.querySelectorAll('[data-cd]').forEach(el => { el.textContent = until(+el.dataset.cd); });
    if (!$('ambientClock').hidden) paintAmbient();
    const c = C();
    if (c.ambient !== false && !state.editing && !state.current && !document.body.classList.contains('ambient') && Date.now() - state.idleAt > (c.ambientMin || 3) * 60e3) setAmbient(true);
  }, 1000);

  // ---------- events
  document.addEventListener('click', e => {
    const t = e.target.closest('button, [data-goal]'); if (!t) return;
    const pn = t.closest('.pn')?.dataset.panel;
    if (t.dataset.mv) return movePanel(pn, t.dataset.mv);
    if (t.hasAttribute('data-hide')) return movePanel(pn, 'hide');
    if (t.dataset.show) return movePanel(t.dataset.show, 'show');
    if (t.dataset.goal) { SFX.blip(); return api.deskWidgets.action({ type: 'goal', id: t.dataset.goal }).then(() => api.command.data().then(applyData)); }
    if (t.dataset.mu) { SFX.blip(); return api.deskWidgets.action({ type: 'music', action: t.dataset.mu, source: t.dataset.src || '' }).then(() => setTimeout(() => api.command.data().then(applyData), 700)); }
    if (t.dataset.open === 'tasks') return api.agentTasks.open();
    if (t.id === 'ccSend') { typedEndsConvo(); return send(); }
    if (t.id === 'ccMic' || t.id === 'ccMic2') { if (t.id === 'ccMic2') setTyping(false); return dictate(); }
    if (t.id === 'ccKb') return setTyping(true);
    if (t.id === 'ccPause') return speaker.toggle();
    if (t.id === 'ccStopTalk') { speaker.stop(); if (state.convo) endConvo(); return; }
  });
  document.addEventListener('keydown', e => {
    if (e.target.id === 'ccInput') { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); typedEndsConvo(); send(); } if (e.key === 'Escape') { e.target.blur(); if (!e.target.value) setTyping(false); } return; }
    if (e.target.tagName === 'SELECT') return;
    if (e.key === 'Enter' && e.altKey && e.shiftKey) { e.preventDefault(); return compress(); }   // 4.8.5
    if (e.key === 'Escape') return state.editing ? edit(false) : exit();
    if (e.key === 'l' || e.key === 'L') return edit(!state.editing);
    if (e.key === 'm' || e.key === 'M') return toggleSound();
    if (e.key === '?' || e.key === 'h' || e.key === 'H') return helpCard();   // 4.8.4
    if ((e.key === 'p' || e.key === 'P') && speaker.speaking) return speaker.toggle();
    if (e.key === 'a' || e.key === 'A') return setAmbient(!document.body.classList.contains('ambient'));
    if (e.key === ' ' && !e.repeat) { e.preventDefault(); return dictate(); }
    if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && $('ccInput') && !['l', 'L', 'm', 'M', 'a', 'A', 'p', 'P', '?', 'h', 'H'].includes(e.key)) { setTyping(true); }
  });
  async function toggleSound() { const c = { ...C(), sounds: C().sounds === false }; await api.setSettings({ command: c }); state.data = { ...(state.data || {}), settings: c }; paintSound(); SFX.blip(); }
  $('btnSound').onclick = toggleSound;
  $('btnAmbient').onclick = () => setAmbient(!document.body.classList.contains('ambient'));
  $('btnClose').onclick = () => exit();
  // 4.8.5: shrink to Quick Ask and keep talking in the same chat (and Quick Ask's ⤢ grows it back here)
  async function compress() { SFX.close(); speaker.stop?.(); if (state.current) api.abort?.(state.current.requestId); setTimeout(() => api.commandToQuick(session.convId || ''), 120); }
  $('btnCompress').onclick = () => compress();
  api.onCmdUseConv?.(async id => { if (!id || id === session.convId) return; session.convId = id; session.conv = await api.conv.get(id).catch(() => null); api.setSettings({ commandConv: id }); paintPanels(false); });
  $('btnHelp').onclick = () => helpCard();
  $('btnEdit').onclick = () => edit(!state.editing);
  // 4.8.2: Settings (the old layout bar): every Command Center setting, the panels and what the phone shows
  const PHONE_NAMES = { system: 'Computer stats', next: 'Next up (reminders)', goals: "This week's goals", streak: 'Streak, cards due, Cirkts', tasks: 'Agent Tasks', mission: 'Mission', music: 'Now playing', chat: 'Transcript' };
  async function saveSet(patch) { const c = { ...C(), ...patch }; const r = await api.setSettings({ command: c }); state.data = { ...(state.data || {}), settings: r?.settings?.command || c }; paintSound(); return state.data.settings; }
  function paintSettings() {
    const c = C();
    $('edStyle').value = c.style || 'solid';
    document.querySelectorAll('[data-cs]').forEach(el => { el.checked = c[el.dataset.cs] !== false; });
    $('edVolume').value = String(c.volume ?? 40); $('edAmbientMin').value = String(c.ambientMin || 3);
    $('edPanels').innerHTML = layout().map((x, i) => `<div class="pl"><input type="checkbox" data-pshow="${x.id}" ${x.on ? 'checked' : ''}><span>${esc(PANEL[x.id]?.title || x.id)}</span>
      <span class="seg">${[['l', 'LEFT'], ['b', 'BOTTOM'], ['r', 'RIGHT']].map(([k, t]) => `<button data-pside="${x.id}" data-v="${k}" class="${x.side === k ? 'on' : ''}">${t}</button>`).join('')}</span>
      <button class="mv" data-pup="${x.id}" title="Move up" ${i ? '' : 'disabled'}>↑</button></div>`).join('');
    const ph = c.phone && c.phone.length ? c.phone : Object.keys(PHONE_NAMES).map(id => ({ id, on: true }));
    $('edPhone').innerHTML = ph.map((x, i) => `<div class="pl"><input type="checkbox" data-phshow="${x.id}" ${x.on ? 'checked' : ''}><span>${esc(PHONE_NAMES[x.id] || x.id)}</span>
      <button class="mv" data-phup="${x.id}" title="Move up" ${i ? '' : 'disabled'}>↑</button><button class="mv" data-phdown="${x.id}" title="Move down" ${i < ph.length - 1 ? '' : 'disabled'}>↓</button></div>`).join('');
  }
  async function edit(on) {
    state.editing = on; document.body.classList.toggle('editing', on); $('editBar').hidden = !on; $('btnEdit').classList.toggle('on', on); SFX.blip();
    if (on) {
      paintSettings();
      const ds = await api.command.displays().catch(() => []);
      $('edDisplay').innerHTML = `<option value="primary">Main screen</option><option value="cursor">Where my mouse is</option>` + ds.map(d => `<option value="${esc(d.id)}">${esc(d.name)} (${d.w}×${d.h})${d.primary ? ' · main' : ''}</option>`).join('');
      $('edDisplay').value = C().display || 'primary';
    }
  }
  $('edDone').onclick = () => edit(false);
  $('edReset').onclick = async () => { await saveLayout([]); paintSettings(); };
  // style and screen take effect when the Command Center opens again
  const saveCmd = async patch => { await saveSet(patch); api.command.reopen(); };   // 4.8.1: main waits for this window to close first
  $('edStyle').onchange = e => saveCmd({ style: e.target.value });
  $('edDisplay').onchange = e => saveCmd({ display: e.target.value });
  $('editBar').addEventListener('change', async e => {
    const t = e.target;
    if (t.dataset.cs) { await saveSet({ [t.dataset.cs]: t.checked }); SFX.blip(); }
    else if (t.id === 'edVolume') { await saveSet({ volume: +t.value }); SFX.blip(); }
    else if (t.id === 'edAmbientMin') await saveSet({ ambientMin: +t.value });
    else if (t.dataset.pshow) { movePanel(t.dataset.pshow, t.checked ? 'show' : 'hide'); }
    else if (t.dataset.phshow) { const ph = (C().phone || []).map(x => x.id === t.dataset.phshow ? { ...x, on: t.checked } : x); await saveSet({ phone: ph }); }
  });
  $('editBar').addEventListener('click', async e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.pside) { movePanel(t.dataset.pside, t.dataset.v); setTimeout(paintSettings, 300); }
    else if (t.dataset.pup) { movePanel(t.dataset.pup, 'up'); setTimeout(paintSettings, 300); }
    else if (t.dataset.phup || t.dataset.phdown) {
      const ph = [...(C().phone || [])], id = t.dataset.phup || t.dataset.phdown, i = ph.findIndex(x => x.id === id), j = t.dataset.phup ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= ph.length) return; [ph[i], ph[j]] = [ph[j], ph[i]]; await saveSet({ phone: ph }); SFX.blip(); paintSettings();
    }
  });
  async function exit() { SFX.close(); speaker.stop?.(); setTimeout(() => api.command.close(), 120); }

  api.onSettings?.(s => { state.settings = s; paintAgent(); });
  api.onPersonas?.(ps => { personas = ps; paintAgent(); });
  api.command.onShown?.(() => { wake(); });
  // Hey Nexus needs on-device speech (Mac helper) or Nexus speech (Windows); without it the hint says to press Space
  const paintWake = st => { state.wakeOff = !st?.supported; paintHint(); };
  api.wake?.status().then(paintWake).catch(() => {}); api.wake?.onChange?.(paintWake);

  // ---------- boot sequence
  const data0 = api.command.data().then(d => { applyData(d); return d; }).catch(() => null);
  buildPanels();
  const wantBoot = new URLSearchParams(location.search).get('boot') !== '0' && C().boot !== false;
  if (wantBoot) {
    $('boot').hidden = false; SFX.boot();
    const log = $('bootLog'); let skip = false;
    const end = () => { if (skip) return; skip = true; $('boot').classList.add('out'); setTimeout(() => { $('boot').hidden = true; }, 650); };
    $('boot').addEventListener('click', end); addEventListener('keydown', end, { once: true });
    const d = await Promise.race([data0, new Promise(r => setTimeout(r, 900))]);
    const p = active(), nick = state.settings.nickname ? `, ${state.settings.nickname}` : '';
    const lines = [
      [`NEXUS '28 v${boot.version} // COMMAND CENTER`, ''],
      ['Linking agents', `${personas.filter(x => !x.legacy).length} ONLINE`],
      ['Core', `${String(p.handle || p.name).toUpperCase()} READY`],
      ['Systems', d?.sys ? `CPU ${d.sys.cpu}% · MEM ${d.sys.mem.pct}%${d.sys.battery ? ` · BATT ${d.sys.battery.pct}%` : ''}` : 'OK'],
      ['Network', d?.sys ? (d.sys.net.online ? 'ONLINE' : 'OFFLINE') : (navigator.onLine ? 'ONLINE' : 'OFFLINE')],
      ['Agent Tasks', `${(d?.tasks || []).filter(t => ['run', 'verify'].includes(t.k)).length} RUNNING`],
      ['Schedule', d?.cal ? `${d.cal.length} EVENT${d.cal.length === 1 ? '' : 'S'}` : `${(d?.widget?.reminders || []).length} REMINDER${(d?.widget?.reminders || []).length === 1 ? '' : 'S'}`],
      ['All systems', 'NOMINAL']
    ];
    for (const [a, b] of lines) {
      if (skip) break;
      log.innerHTML += b ? `<span class="dim">&gt; ${esc(a)}${'.'.repeat(Math.max(2, 26 - a.length))}</span> <span class="ok">${esc(b)}</span>\n` : `<b>${esc(a)}</b>\n\n`;
      tone(1600 + Math.random() * 400, .03, { type: 'square', gain: .12 });
      await new Promise(r => setTimeout(r, 190));
    }
    setTimeout(end, skip ? 0 : 450);
    const h = new Date().getHours(), part = h < 5 ? 'evening' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
    if (C().bootVoice !== false && state.settings.voice?.speakChatReplies !== false)
      setTimeout(() => { setOrbStatus('SPEAKING', 'speaking'); speaker.speak(`Good ${part}${nick}. Command center online. All systems nominal.`, undefined, { persona: p.id }).catch(() => {}).finally(() => setOrbStatus('STANDING BY', 'idle')); }, 600);
  }
})();
