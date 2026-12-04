// N28C 4.8.0: Mission display → 4.8.1: N28C's own Command Center. The Mac's Command Center on your phone: the big
// detailed orb, the time and weather, your computer's CPU/memory/battery/temperature, what's next (reminders with a
// countdown, this week's goals), Agent Tasks, the mission, what's playing, your streak and Cirkts, and the chat.
// Good on a stand next to your computer. Opens from the ◉ button in the header; ✕ (or the back gesture) leaves.
// Loaded after n444.js; shares app.js's globals (S, esc, agentOf, threadItems, store, online, devFresh, chosenDevice, directOk).
(() => {
  'use strict';
  const st = () => S.status || {};
  const STYLE = `
  header .mac{min-width:0;overflow:hidden}header #macTxt{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
  #n48Btn{margin-left:8px;border:1px solid rgba(var(--rgb),.35);background:none;color:var(--accent);border-radius:9px;width:32px;height:30px;font-size:16px;line-height:1;flex:none}
  #n48{position:fixed;inset:0;z-index:80;overflow-y:auto;-webkit-overflow-scrolling:touch;background:radial-gradient(ellipse at 50% 22%,rgba(var(--rgb),.13),transparent 60%),#020608;
    padding:max(12px,env(safe-area-inset-top)) 14px max(18px,env(safe-area-inset-bottom));box-sizing:border-box;color:var(--fg,#e7fff3);font-family:var(--mono,ui-monospace,monospace);animation:n48in .4s both}
  @keyframes n48in{from{opacity:0}}
  #n48 .top{display:flex;width:100%;align-items:center;gap:8px;font:700 10px var(--mono);letter-spacing:.24em;color:var(--accent);position:sticky;top:0;z-index:2;padding:4px 0 8px;background:linear-gradient(#020608 70%,transparent)}
  #n48 .top .sp{flex:1}
  #n48 .top button{border:1px solid rgba(var(--rgb),.35);background:none;color:var(--muted);border-radius:8px;padding:5px 10px;font:700 10px var(--mono);letter-spacing:.14em}
  #n48 .mac{font:600 9.5px var(--mono);letter-spacing:.14em;color:var(--danger,#ff6b7d)}#n48 .mac.on{color:var(--accent)}
  #n48 .hero{display:flex;flex-direction:column;align-items:center}
  #n48 canvas{width:min(72vw,40vh);height:min(72vw,40vh)}
  #n48 canvas{touch-action:none;cursor:pointer}
  #n48 .orbhint{font:600 9.5px var(--mono);letter-spacing:.14em;color:var(--muted);text-transform:uppercase;text-align:center;margin:-4px 12px 8px;min-height:1.3em}
  #n48 .orbhint.live{color:var(--accent)}
  #n48 .up{position:fixed;left:50%;top:40%;transform:translate(-50%,-50%);padding:10px 16px;border-radius:12px;border:1px solid var(--accent);background:rgba(2,6,8,.92);color:var(--accent);font:700 11px var(--mono);letter-spacing:.16em;z-index:3;animation:n48in .3s both}
  #n48 .clk{font:200 44px/1 var(--mono);margin-top:-2px;text-shadow:0 0 18px rgba(var(--rgb),.4)}
  #n48 .dt{font:600 10px var(--mono);letter-spacing:.22em;color:var(--muted);margin:6px 0 4px;text-transform:uppercase;text-align:center}
  #n48 .wx{font:12px -apple-system,system-ui,sans-serif;color:var(--muted);margin-bottom:6px}#n48 .wx b{color:var(--accent);font:500 15px var(--mono);margin-right:6px}
  #n48 .grid{display:grid;grid-template-columns:1fr 1fr;gap:9px;width:100%;max-width:720px;margin:8px auto 0}
  #n48 .box{border:1px solid rgba(var(--rgb),.22);border-radius:4px 14px 4px 14px;padding:9px 11px;background:linear-gradient(160deg,rgba(var(--rgb),.07),rgba(0,0,0,.35));min-width:0}
  #n48 .box.wide{grid-column:1/-1}
  #n48 .box h5{margin:0 0 6px;font:700 9px var(--mono);letter-spacing:.22em;color:var(--accent)}
  #n48 .m{display:grid;grid-template-columns:40px 1fr 38px;gap:6px;align-items:center;font:10px var(--mono);margin:4px 0}
  #n48 .m i{height:5px;background:rgba(var(--rgb),.12);border-radius:1px;overflow:hidden;display:block}#n48 .m i b{display:block;height:100%;background:var(--accent);box-shadow:0 0 6px var(--accent)}
  #n48 .m i b.hot{background:var(--danger,#ff6b7d)}#n48 .m span:last-child{text-align:right;color:var(--accent)}
  #n48 .big{font:500 22px var(--mono);color:var(--accent)}
  #n48 .row{display:flex;gap:6px;align-items:baseline;font:12px/1.35 -apple-system,system-ui,sans-serif;padding:2px 0}#n48 .row .t{font:10px var(--mono);color:var(--accent);flex:none;min-width:46px}
  #n48 .row span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  #n48 .g{display:flex;gap:6px;align-items:center;font:12px -apple-system,system-ui,sans-serif;padding:2px 0}#n48 .g i{width:10px;height:10px;border:1px solid var(--accent);border-radius:2px;flex:none}
  #n48 .g.done{color:var(--muted);text-decoration:line-through}#n48 .g.done i{background:var(--accent)}
  #n48 .s3{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;text-align:center}#n48 .s3 b{display:block;font:500 17px var(--mono);color:var(--accent)}#n48 .s3 span{font:8.5px var(--mono);letter-spacing:.12em;color:var(--muted)}
  #n48 .tk{--at:var(--accent);border-left:2px solid var(--at);padding:2px 0 5px 8px;margin:5px 0;font-size:11.5px}#n48 .tk b{color:var(--at)}
  #n48 .tk .bar{height:3px;background:color-mix(in srgb,var(--at) 18%,transparent);margin-top:4px}#n48 .tk .bar i{display:block;height:100%;background:var(--at);box-shadow:0 0 8px var(--at)}
  #n48 .fl .n{display:flex;gap:7px;align-items:center;font:11.5px -apple-system,system-ui,sans-serif;padding:2px 0}#n48 .fl .n i{width:8px;height:8px;border-radius:50%;border:1.5px solid var(--accent);flex:none}#n48 .fl .n.done i{background:var(--accent)}
  #n48 .ln{display:flex;gap:8px;font:12.5px/1.35 -apple-system,system-ui,sans-serif;padding:2px 0}#n48 .ln b{font:700 9.5px var(--mono);letter-spacing:.12em;width:64px;flex:none;padding-top:2px}
  #n48 .ln span{min-width:0;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
  #n48 .warn{font:600 11px -apple-system,system-ui,sans-serif;color:#ffb347;margin-bottom:4px}
  #n48 .act{margin-left:auto;border:1px solid rgba(var(--rgb),.35);background:none;color:var(--accent);border-radius:7px;padding:2px 7px;font:600 10px var(--mono);flex:none}
  #n48 .row .act+.act{margin-left:4px}#n48 .row .sp{flex:1}
  #n48 .tk .act{float:right;margin:-2px 0 0 6px}
  #n48 .wide-btn{display:block;width:100%;margin-top:7px;border:1px solid rgba(var(--rgb),.3);background:rgba(var(--rgb),.06);color:var(--accent);border-radius:9px;padding:6px;font:600 11px var(--mono);letter-spacing:.06em}
  #n48 .mb{display:flex;gap:6px;margin-top:7px}#n48 .mb button svg{width:16px;height:16px;fill:currentColor;display:block;margin:auto}#n48 .mb button{flex:1;border:1px solid rgba(var(--rgb),.3);background:none;color:var(--accent);border-radius:9px;padding:6px 0;font-size:14px}
  #n48 button.g{border:0;background:none;color:inherit;width:100%;text-align:left;padding:3px 0}
  #n48 button:focus-visible,#n48 canvas:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
  #n48 .none{color:var(--muted);font-size:11.5px;font-family:-apple-system,system-ui,sans-serif}
  #n48 .asof{text-align:center;font:9px var(--mono);letter-spacing:.14em;color:var(--muted);margin-top:10px;opacity:.7}
  @media (orientation:landscape) and (min-width:700px){#n48 .wrap{display:grid;grid-template-columns:minmax(260px,38%) 1fr;gap:16px;align-items:start}#n48 .hero{position:sticky;top:40px}#n48 canvas{width:min(34vw,64vh);height:min(34vw,64vh)}#n48 .grid{margin-top:0}}`;
  if (!document.getElementById('n48-css')) { const s = document.createElement('style'); s.id = 'n48-css'; s.textContent = STYLE; document.head.appendChild(s); }
  // same rules as the computer's (src/agenttasks.js statusOf)
  function statusOf(t, n = Date.now()) {
    if (t.stoppedAt) return { k: 'stop', p: Math.min(100, (t.stoppedAt - t.at) / t.eff * 100) };
    const el = n - t.at, p = Math.min(100, el / t.eff * 100);
    if (t.fail === 'mid' && el >= t.eff * t.failAt) return { k: 'fail', p: t.failAt * 100 };
    if (el < t.eff) return { k: 'run', p };
    if (el < t.eff + (t.verifyMs || 0)) return { k: 'verify', p: 100 };
    return { k: t.fail ? 'fail' : 'ok', p: 100 };
  }
  const pad = n => String(n).padStart(2, '0');
  const until = at => { const s = Math.max(0, Math.round((at - Date.now()) / 1000)); return s >= 86400 ? `${Math.round(s / 86400)}d` : s >= 3600 ? `${Math.floor(s / 3600)}h ${pad(Math.floor(s % 3600 / 60))}m` : `${pad(Math.floor(s / 60))}:${pad(s % 60)}`; };
  const tm = at => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const meter = (l, p, r) => `<div class="m"><span>${l}</span><i><b class="${p > 85 ? 'hot' : ''}" style="width:${Math.max(0, Math.min(100, p))}%"></b></i><span>${r ?? Math.round(p) + '%'}</span></div>`;
  // 4.8.1: "online" the same way the header decides it (the Mission display used to say offline while the header said online)
  function isOn() {
    try { const d = typeof chosenDevice === 'function' ? chosenDevice() : null; if (typeof directOk === 'function' && directOk()) return true;
      return d ? devFresh(d) : online() || (S.devices || []).some(devFresh); } catch { return false; }
  }
  let orb = null, timer = null, wake = null, watchT = null;
  function orbGestures(cv) {
    let y0 = null, t0 = 0;
    cv.addEventListener('pointerdown', e => { y0 = e.clientY; t0 = Date.now(); try { cv.setPointerCapture(e.pointerId); } catch {} });
    cv.addEventListener('pointerup', e => {
      if (y0 == null) return; const dy = e.clientY - y0; y0 = null;
      if (dy < -60 && Date.now() - t0 < 900) return openOnComputer();
      if (Math.abs(dy) < 12) tapOrb();
    });
    cv.addEventListener('pointercancel', () => { y0 = null; });
  }
  function tapOrb() {
    if (typeof startTalk !== 'function') return toast('Talking needs the newest N28C.');
    if (talk.on && ['idle', 'speaking'].includes(talk.phase)) { stopSpeech(true); listen(); }
    else if (talk.on) { /* already listening or thinking */ }
    else startTalk();
    orb?.pulse(.6); paint(false);
  }
  async function openOnComputer() {
    const el = document.getElementById('n48'); if (!el) return;
    const note = document.createElement('div'); note.className = 'up'; note.textContent = 'OPENING ON YOUR COMPUTER…'; el.appendChild(note);
    orb?.pulse(.8);
    const r = await request('show_chat', { convId: S.openChat?.id || '' }, 15000).catch(e => ({ ok: false, error: e.message }));
    note.textContent = r?.ok === false ? (r.error === 'timeout' ? 'YOUR COMPUTER DIDN\'T ANSWER' : 'COULDN\'T OPEN IT') : 'OPEN ON YOUR COMPUTER';
    setTimeout(() => note.remove(), 1800);
  }
  // 4.8.2: every panel does something (tap a goal, finish or snooze a reminder, stop a task, end the mission, play/skip music,
  // review cards, reply), shows a warning when the computer needs you, and the computer picks which panels show and in
  // what order (Command Center → Settings → On your phone).
  // 4.8.3: drawn as pictures (the media characters showed up empty on iPhone and iPad)
  const ICON = { prev: '<svg viewBox="0 0 24 24"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg>', next: '<svg viewBox="0 0 24 24"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg>',
    pp: '<svg viewBox="0 0 24 24"><path d="M4 5v14l9-7zM14 5h3v14h-3zM19 5h3v14h-3z"/></svg>' };
  const DEFAULT_ORDER = ['system', 'next', 'goals', 'streak', 'tasks', 'mission', 'music', 'chat'];
  function alerts(sys) {
    const out = [];
    if (sys?.battery && !sys.battery.charging && sys.battery.pct <= 20) out.push(`Battery at ${sys.battery.pct}%: plug it in`);
    if (sys?.temp && ((sys.temp.c != null && sys.temp.c >= 90) || /serious|critical/.test(sys.temp.state || ''))) out.push('Running hot');
    if (sys?.mem >= 92) out.push('Memory almost full');
    if (sys && !sys.net) out.push('Computer is offline');
    return out;
  }
  function panels() {
    const s = st(), cc = s.cc || null, sys = cc?.sys, plan = s.plan || {}, stats = s.stats || {};
    const tasks = (s.tasks || []).map(t => ({ ...t, x: statusOf(t) })).filter(t => ['run', 'verify'].includes(t.x.k)).slice(0, 4);
    const rem = (plan.reminders || []).filter(r => r.at > Date.now()).slice(0, 4), next = rem[0];
    const goals = (plan.goals?.items || []).slice(0, 6);
    const ms = s.mission, steps = (s.missionLive?.steps || []).slice(-5), msOn = ms && ms.status && !['done', 'error'].includes(ms.status);
    let lines = []; try { lines = (threadItems().items || []).filter(m => m.role === 'user' || m.role === 'assistant').slice(-5); } catch { /* no chat yet */ }
    const due = s.study?.due ?? 0, warn = alerts(sys);
    const P = {
      system: () => `<div class="box"><h5>SYSTEM${sys?.host ? ' · ' + esc(sys.host) : ''}</h5>${sys ? `${warn.map(w => `<div class="warn">⚠ ${esc(w)}</div>`).join('')}${meter('CPU', sys.cpu)}${meter('MEM', sys.mem)}${sys.battery ? meter(sys.battery.charging ? 'BAT⚡' : 'BAT', sys.battery.pct) : ''}${sys.temp?.c != null ? meter('TEMP', (sys.temp.c - 30) / 70 * 100, Math.round(sys.temp.c) + '°') : sys.temp?.state ? `<div class="row"><span class="t">THERMAL</span><span>${esc(sys.temp.state)}</span></div>` : ''}<div class="row"><span class="t">NET</span><span>${esc(sys.net || 'offline')}</span></div>` : '<div class="none">Shows up the next time your computer checks in (update it to 4.8.1 or newer).</div>'}</div>`,
      next: () => `<div class="box"><h5>NEXT UP</h5>${next ? `<div class="none">${esc(next.title)}</div><div class="big" data-cd="${next.at}">${until(next.at)}</div>${rem.map((r, i) => `<div class="row">${i ? `<span class="t">${tm(r.at)}</span><span>${esc(r.title)}</span>` : '<span class="sp"></span>'}<button class="act" data-n48a="rdone" data-id="${esc(r.id)}" title="Done">✓</button><button class="act" data-n48a="rsnz" data-id="${esc(r.id)}" title="An hour later">+1h</button></div>`).join('')}` : '<div class="none">No reminders coming up.</div>'}</div>`,
      goals: () => `<div class="box"><h5>THIS WEEK${goals.length ? ` · ${goals.filter(g => g.done).length}/${goals.length}` : ''}</h5>${goals.length ? goals.map(g => `<button class="g ${g.done ? 'done' : ''}" data-n48a="goal" data-id="${esc(g.id)}"><i></i><span>${esc(g.text)}</span></button>`).join('') : '<div class="none">No goals this week. Add them in Nexus on your computer or the You tab.</div>'}</div>`,
      streak: () => `<div class="box"><h5>STREAK</h5><div class="s3"><div><b>${stats.streak || 0}</b><span>DAYS</span></div><div><b>${due}</b><span>DUE</span></div><div><b>${(stats.points || 0).toLocaleString()}</b><span>CIRKTS</span></div></div>${due ? `<button class="wide-btn" data-n48a="study">Review ${due} card${due === 1 ? '' : 's'} ›</button>` : ''}</div>`,
      tasks: () => `<div class="box"><h5>AGENT TASKS</h5>${tasks.length ? tasks.map(t => `<div class="tk" style="--at:${esc(t.agent?.color || 'var(--accent)')}"><b>${esc(t.agent?.name || 'Agent')}</b> · ${esc(t.label || 'Task')}${t.x.k === 'verify' ? ' · verifying' : ''}<button class="act" data-n48a="tstop" data-id="${esc(t.id)}">Stop</button><div class="bar"><i style="width:${t.x.p.toFixed(1)}%"></i></div></div>`).join('') : '<div class="none">Nothing running.</div>'}<button class="wide-btn" data-n48a="tstart">Start a 15-minute task ›</button></div>`,
      mission: () => `<div class="box"><h5>MISSION</h5>${msOn ? `<div class="none" style="color:inherit">${esc(ms.title || ms.goal || 'Mission')}</div><div class="fl">${steps.map(x => `<div class="n ${x.status === 'running' ? '' : 'done'}"><i></i><span>${esc(String(x.label || x.tool || 'Step').slice(0, 60))}</span></div>`).join('')}</div><button class="wide-btn" data-n48a="mend">End mission</button>` : '<div class="none">No mission running. Start one from the Computer tab.</div>'}</div>`,
      music: () => `<div class="box"><h5>NOW PLAYING</h5>${cc?.music ? `<div class="none" style="color:inherit">♪ ${esc(cc.music)}</div>` : '<div class="none">Nothing playing.</div>'}<div class="mb"><button data-n48a="music" data-v="previous" aria-label="Previous">${ICON.prev}</button><button data-n48a="music" data-v="playpause" aria-label="Play or pause">${ICON.pp}</button><button data-n48a="music" data-v="next" aria-label="Next">${ICON.next}</button></div></div>`,
      chat: () => `<div class="box"><h5>TRANSCRIPT</h5>${lines.length ? lines.map(m => { const a = m.role === 'assistant' ? agentOf(m.persona) : null; return `<div class="ln"><b style="color:${a ? esc(a.color) : 'var(--muted)'}">${m.role === 'user' ? 'YOU' : esc(String(a.handle || a.name).toUpperCase().slice(0, 9))}</b><span>${esc(String(m.content || '').replace(/[#*_`>]/g, '').slice(0, 220))}</span></div>`; }).join('') : '<div class="none">Nothing yet.</div>'}<button class="wide-btn" data-n48a="reply">Ask ${esc(agentOf(S.agent).handle || 'Nexus')} ›</button></div>`
    };
    const lay = Array.isArray(cc?.layout) && cc.layout.length ? cc.layout : DEFAULT_ORDER.map(id => ({ id, on: true }));
    const shown = lay.filter(x => x.on && P[x.id]);
    // 4.8.3: two to a row, in your order. Only the transcript always takes a whole row; a panel that would be left alone
    // in its row (before the transcript or at the end) takes the whole row too, so there are no gaps
    const wide = new Set(['chat']), half = [];
    const flush = () => { if (half.length % 2) wide.add(half[half.length - 1]); half.length = 0; };
    for (const x of shown) { if (wide.has(x.id)) flush(); else half.push(x.id); }
    flush();
    const html = shown.map(x => P[x.id]().replace('<div class="box">', `<div class="box ${wide.has(x.id) ? 'wide' : ''}">`)).join('');
    return { html: html || '<div class="box wide"><div class="none">Every panel is turned off. Turn some on in Nexus on your computer: Command Center → Settings → On your phone.</div></div>', weather: cc?.weather, asof: cc?.at || 0, working: tasks.length > 0 || !!msOn, warn };
  }
  async function act(b) {
    const a = b.dataset.n48a, id = b.dataset.id, req = (op, meta) => (typeof planOp === 'function' && /^goal_|^reminder_/.test(op) ? planOp(op, meta) : request(op, meta, 20000));
    const done = r => { if (r && r.ok === false) toast(r.error === 'timeout' ? 'Your computer didn\'t answer.' : (r.error || 'That didn\'t work.')); };
    b.disabled = true;
    try {
      if (a === 'goal') { b.classList.toggle('done'); done(await req('goal_toggle', { op: 'goal_toggle', id })); }
      else if (a === 'rdone') { b.closest('.row')?.remove(); done(await req('reminder_done', { op: 'reminder_done', id })); }
      else if (a === 'rsnz') { b.textContent = '…'; done(await req('reminder_snooze', { op: 'reminder_snooze', id, minutes: 60 })); }
      else if (a === 'tstop') { done(await request('task_stop', { id }, 20000)); }
      else if (a === 'tstart') { done(await request('task_start', { minutes: 15, agent: '', count: 1 }, 20000)); toast('Starting a task on your computer.'); }
      else if (a === 'mend') { if (!confirm('End the mission on your computer?')) return; done(await request('mission_end', {}, 20000)); }
      else if (a === 'music') { done(await request('music', { action: b.dataset.v }, 20000)); }
      else if (a === 'study' || a === 'reply') { close(); if (history.state?.n48) history.back(); document.querySelector(`#tabs [data-t="${a === 'study' ? 'study' : 'chat'}"]`)?.click(); if (a === 'reply') setTimeout(() => document.getElementById('q')?.focus(), 300); }
    } finally { b.disabled = false; setTimeout(() => paint(true), 800); }
  }
  function paint(full) {
    const el = document.getElementById('n48'); if (!el) return;
    const d = new Date(), on = isOn(), p = panels();
    const mac = el.querySelector('[data-k="mac"]'); mac.className = 'mac' + (on ? ' on' : ''); mac.textContent = `● ${on ? 'COMPUTER ONLINE' : 'COMPUTER OFFLINE'}`;
    el.querySelector('.clk').textContent = `${pad(d.getHours() % 12 || 12)}:${pad(d.getMinutes())}`;
    el.querySelector('.dt').textContent = d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
    el.querySelector('.wx').innerHTML = p.weather ? `<b>${Math.round(p.weather.temp)}°</b>${esc(p.weather.text || '')}${p.weather.place ? ' · ' + esc(p.weather.place) : ''}` : '';
    if (full || !el._last || el._last !== p.html) { el.querySelector('.grid').innerHTML = p.html; el._last = p.html; }
    el.querySelectorAll('[data-cd]').forEach(x => { x.textContent = until(+x.dataset.cd); });
    el.querySelector('.asof').textContent = p.asof ? `COMPUTER STATS FROM ${new Date(p.asof).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : '';
    // 4.8.3: tap the orb to talk (Talk mode: it listens, answers out loud, listens again; say "bye" to stop)
    const tk = typeof talk === 'object' && talk.on ? talk.phase : '';
    const hint = el.querySelector('.orbhint');
    hint.textContent = tk === 'listening' ? (talk.heard || 'Listening… say "bye" to stop') : tk === 'thinking' ? 'Thinking…' : tk === 'speaking' ? 'Talking · tap to interrupt' : tk === 'idle' ? 'Tap the orb to talk again' : 'Tap the orb to talk · swipe up to open this chat on your computer';
    hint.classList.toggle('live', !!tk && tk !== 'idle');
    const mode = tk && tk !== 'idle' ? tk : p.working ? 'thinking' : 'idle';
    orb?.setMode(mode);
    const a = agentOf(S.agent); orb?.setLabel(`${a.handle || a.name} · ${tk && tk !== 'idle' ? tk : p.working ? 'working' : on ? 'standing by' : 'offline'}`);
  }
  function open() {
    if (document.getElementById('n48')) return;
    const el = document.createElement('div'); el.id = 'n48';
    el.innerHTML = `<div class="top"><span>COMMAND CENTER</span><span class="sp"></span><span data-k="mac" class="mac"></span><button data-n48="x">✕</button></div>
      <div class="wrap"><div class="hero"><canvas tabindex="0" role="button" aria-label="Talk to Nexus (tap), or swipe up to open this chat on your computer"></canvas><div class="orbhint"></div><div class="clk"></div><div class="dt"></div><div class="wx"></div></div><div><div class="grid"></div><div class="asof"></div></div></div>`;
    document.body.appendChild(el);
    const t = store.get('theme', null), a = agentOf(S.agent);
    orb = window.NexusOrb.create(el.querySelector('canvas'), { color: store.get('agentColor', t?.accent || a.color || '#3dffa0'), skin: a.apex ? 'crucible' : t?.skin || 'aurora', detail: true, label: a.handle || a.name });
    paint(true); clearInterval(timer); timer = setInterval(() => paint(false), 1000);
    // 4.8.3: the computer sends fresh numbers every 15 s while this is open (it stops by itself when you close it)
    const watch = () => { if (document.getElementById('n48') && !document.hidden) request('cc_watch', {}, 15000).catch(() => {}); };
    watch(); clearInterval(watchT); watchT = setInterval(watch, 60e3);
    orbGestures(el.querySelector('canvas'));
    el.querySelector('canvas').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tapOrb(); } });   // 4.8.4: keyboard too
    try { navigator.wakeLock?.request('screen').then(l => { wake = l; }).catch(() => {}); } catch { /* not supported */ }   // keep the screen on while it's showing
    history.pushState?.({ n48: 1 }, '');
  }
  function close() { clearInterval(timer); timer = null; clearInterval(watchT); watchT = null; orb?.stop(); orb = null; document.getElementById('n48')?.remove(); try { wake?.release(); } catch { /* gone */ } wake = null; }
  // the screen lock comes back when you return to the app
  document.addEventListener('visibilitychange', () => { if (!document.hidden && document.getElementById('n48') && !wake) try { navigator.wakeLock?.request('screen').then(l => { wake = l; }).catch(() => {}); } catch { /* */ } if (document.hidden) wake = null; });
  document.addEventListener('click', e => { const ab = e.target.closest('#n48 [data-n48a]'); if (ab) return act(ab); if (e.target.closest('[data-n48="x"]')) { close(); if (history.state?.n48) history.back(); } if (e.target.closest('#n48Btn')) open(); });
  addEventListener('popstate', () => { if (document.getElementById('n48')) close(); });
  const hdr = document.querySelector('header');
  if (hdr && !document.getElementById('n48Btn')) { const b = document.createElement('button'); b.id = 'n48Btn'; b.title = 'Command Center'; b.setAttribute('aria-label', 'Command Center'); b.textContent = '◉'; hdr.appendChild(b); }
  window.N28MissionDisplay = { open, close };
})();
