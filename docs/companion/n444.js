// N28C 4.4.4: Agent Tasks from your phone (4.5.0: redesigned, plus Hand-off Delegation). See what's running on your computer (live progress, a little of the code
// stream), stop one, or start new ones (who does it, how long, how many). Loaded after n43.js; shares app.js's globals.
(() => {
  'use strict';
  const st = () => S.status || {};
  const ic = n => window.NexusIcons?.icon?.(n) || '';
  const STATUS = { run: 'RUNNING', verify: 'VERIFYING', ok: 'SUCCESS', fail: 'FAILED', stop: 'STOPPED' };
  // 4.5.0: redesigned (the picked time had invisible text, the chips wrapped, finished tasks were bare) + Hand-off
  const STYLE = `
  #n44Tasks h4{display:flex;align-items:center;gap:8px;white-space:nowrap}#n44Tasks h4 .sp{flex:1}#n44Tasks h4>span:not(.sp){margin-left:0}
  .n45-ho{display:inline-flex;align-items:center;gap:7px;border:1px solid rgba(var(--rgb),.3);background:rgba(var(--rgb),.06);color:var(--muted);border-radius:999px;padding:4px 10px 4px 8px;font:600 11px var(--mono);letter-spacing:.06em}
  .n45-ho i{width:8px;height:8px;border-radius:50%;background:currentColor;opacity:.5}
  .n45-ho.on{color:var(--accent);border-color:var(--accent)}.n45-ho.on i{opacity:1;box-shadow:0 0 8px var(--accent);animation:n45p 1.6s ease-in-out infinite}
  @keyframes n45p{50%{opacity:.35}}
  .n44-task{--at:var(--accent);border:1px solid color-mix(in srgb,var(--at) 38%,transparent);border-radius:14px;padding:10px 12px;margin-bottom:8px;background:linear-gradient(135deg,color-mix(in srgb,var(--at) 9%,transparent),rgba(0,0,0,.25))}
  .n44-task .h{display:flex;align-items:center;gap:8px;font:600 12.5px var(--mono)}.n44-task .h b{color:var(--at)}.n44-task .h .l{color:var(--muted);flex:1;font-weight:500}
  .n45-pill{font:700 9px var(--mono);letter-spacing:.12em;border:1px solid currentColor;border-radius:6px;padding:2px 6px;white-space:nowrap}
  .n45-pill.run{color:var(--at,var(--accent))}.n45-pill.verify{color:#ffd166}.n45-pill.ok{color:#3dffa0}.n45-pill.fail{color:#ff6b7d}.n45-pill.stop{color:var(--muted)}
  .n44-task pre{margin:7px 0 6px;font:10.5px/1.35 var(--mono);color:var(--at);white-space:pre-wrap;word-break:break-all;height:42px;overflow:hidden;opacity:.85}
  .n44-task .bar{height:4px;border-radius:3px;background:color-mix(in srgb,var(--at) 16%,transparent);overflow:hidden}.n44-task .bar i{display:block;height:100%;background:var(--at);border-radius:3px;transition:width .9s linear}
  .n44-task .f{display:flex;gap:8px;align-items:center;margin-top:7px;font-size:11.5px;color:var(--muted)}.n44-task .f .sp{flex:1}
  .n44-task .f button{border:1px solid color-mix(in srgb,var(--at) 45%,transparent);background:none;color:var(--at);border-radius:9px;padding:4px 11px;font:600 12px inherit;font-family:inherit}
  .n45-done{border:1px solid rgba(var(--rgb),.14);border-radius:12px;overflow:hidden;margin:4px 0 10px}
  .n45-row{display:flex;align-items:center;gap:8px;padding:8px 11px;font-size:12.5px;border-top:1px solid rgba(var(--rgb),.08)}.n45-row:first-child{border-top:0}
  .n45-row i{width:8px;height:8px;border-radius:50%;background:var(--at);flex:none}.n45-row b{color:var(--at);font-weight:600}.n45-row .t{flex:1;color:var(--muted);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .n45-clear{display:block;width:100%;border:0;border-top:1px solid rgba(var(--rgb),.1);background:none;color:var(--muted);padding:8px;font:600 12px inherit;font-family:inherit}
  .n45-new{display:grid;gap:9px;margin-top:4px}.n45-new .lab{font:600 10px var(--mono);letter-spacing:.14em;color:var(--muted)}
  .n45-agents{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px;scrollbar-width:none}.n45-agents::-webkit-scrollbar{display:none}
  .n45-agents button{--c:var(--accent);flex:none;display:inline-flex;align-items:center;gap:6px;border:1px solid color-mix(in srgb,var(--c) 30%,transparent);background:none;color:var(--fg,#e7fff3);border-radius:999px;padding:6px 11px;font:600 12.5px inherit;font-family:inherit}
  .n45-agents button i{width:8px;height:8px;border-radius:50%;background:var(--c)}
  .n45-agents button.sel{border-color:var(--c);background:color-mix(in srgb,var(--c) 16%,transparent);color:var(--c)}
  .n45-seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;border:1px solid rgba(var(--rgb),.25);border-radius:12px;overflow:hidden}
  .n45-seg button{border:0;border-left:1px solid rgba(var(--rgb),.15);background:none;color:var(--fg,#e7fff3);padding:9px 4px;font:600 13px inherit;font-family:inherit}.n45-seg button:first-child{border-left:0}
  .n45-seg button.sel{background:var(--accent);color:var(--on-accent,#04100b)}
  .n45-go{display:flex;gap:8px}.n45-go .n45-seg{flex:0 0 46%}
  .n45-go .start{flex:1;border:0;border-radius:12px;background:var(--accent);color:var(--on-accent,#04100b);font:700 14px inherit;font-family:inherit;display:inline-flex;align-items:center;justify-content:center;gap:6px}
  .n45-go .start svg{width:15px;height:15px}`;
  if (!document.getElementById('n44-css')) { const s = document.createElement('style'); s.id = 'n44-css'; s.textContent = STYLE; document.head.appendChild(s); }
  // the same rules as the computer's (src/agenttasks.js statusOf)
  function statusOf(t, n = Date.now()) {
    if (t.stoppedAt) return { k: 'stop', p: Math.min(100, (t.stoppedAt - t.at) / t.eff * 100) };
    const el = n - t.at, p = Math.min(100, el / t.eff * 100);
    if (t.fail === 'mid' && el >= t.eff * t.failAt) return { k: 'fail', p: t.failAt * 100 };
    if (el < t.eff) return { k: 'run', p };
    if (el < t.eff + t.verifyMs) return { k: 'verify', p: 100 };
    return { k: t.fail ? 'fail' : 'ok', p: 100 };
  }
  const bits = n => Array.from({ length: n }, () => Math.random() < .5 ? '0' : '1').join('');
  const WORDS = ['QUANTUM_CORE', 'NEURAL_MATRIX', 'DATA_STREAM', 'PROTOCOL_27', 'ROUTING_NODE', 'CACHE_FLUSH', 'LENTOS_SYNC', 'NEXUS_SPAWN', 'DECODE_MATRIX'];
  const streamLine = () => Math.random() < .5 ? bits(28 + Math.floor(Math.random() * 20)) : `${WORDS[Math.floor(Math.random() * WORDS.length)]} [${Math.floor(Math.random() * 16 ** 6).toString(16).toUpperCase()}] ${bits(12)}`;
  const lines = new Map();
  let pick = { agent: '', min: 5, count: 1 };

  const dur = ms => { const t = Math.max(0, Math.round(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, x = t % 60; return h ? `${h}h ${m}m` : m ? `${m}m ${x}s` : `${x}s`; };
  const tookMs = t => (t.stoppedAt || (t.fail === 'mid' ? t.at + t.eff * t.failAt : t.at + t.eff + t.verifyMs)) - t.at;
  const srcText = t => t.source === 'phone' ? 'from your phone' : t.source === 'handoff' ? `⇄ ${t.from ? 'from ' + esc(t.from) : 'hand-off'}` : '';
  function footText(t, x) {
    const left = x.k === 'run' ? `${dur(t.at + t.eff - Date.now())} left` : x.k === 'verify' ? 'checking…' : '';
    return [`${x.p.toFixed(0)}%`, left, srcText(t)].filter(Boolean).join(' · ');
  }
  function panel() {
    const s = st(), list = (s.tasks || []).slice().sort((a, b) => b.at - a.at), agents = s.taskAgents || [], ho = s.handoff || {};
    if (!agents.length && !list.length) return '';
    const live = list.filter(t => ['run', 'verify'].includes(statusOf(t).k)), done = list.filter(t => !live.includes(t)).slice(0, 4);
    const card = t => { const x = statusOf(t); return `<div class="n44-task" data-tid="${esc(t.id)}" style="--at:${esc(t.agent?.color || 'var(--accent)')}">
        <div class="h"><b>${esc(t.agent?.name || 'Agent')}</b><span class="l">${esc(t.label)}</span><span class="n45-pill ${x.k}">${STATUS[x.k]}</span></div>
        <pre>${esc((lines.get(t.id) || []).join('\n'))}</pre>
        <div class="bar"><i style="width:${x.p.toFixed(1)}%"></i></div>
        <div class="f"><span class="ft">${footText(t, x)}</span><span class="sp"></span><button data-n44="stop">Stop</button></div></div>`; };
    const row = t => { const x = statusOf(t); return `<div class="n45-row" style="--at:${esc(t.agent?.color || 'var(--accent)')}"><i></i><b>${esc(t.agent?.name || 'Agent')}</b>
        <span class="t">${x.k === 'stop' ? 'stopped after' : x.k === 'fail' ? 'failed after' : 'done in'} ${dur(tookMs(t))} of ${esc(t.label)}${srcText(t) ? ' · ' + srcText(t) : ''}</span><span class="n45-pill ${x.k}">${STATUS[x.k]}</span></div>`; };
    return `<div class="panel" id="n44Tasks"><h4>AGENT TASKS${live.length ? `<span>${live.length} running</span>` : ''}<span class="sp"></span>
        <button class="n45-ho ${ho.on ? 'on' : ''}" data-n44="handoff" title="Hand-off Delegation: when a task finishes, a new one starts with a random agent and length"><i></i>HAND-OFF</button></h4>
      ${live.map(card).join('') || `<div class="note">${ho.on ? 'Hand-off is on: the next task starts in a moment.' : `Nothing running on your ${esc(whichComputer())}.`}</div>`}
      ${done.length ? `<div class="n45-done">${done.map(row).join('')}<button class="n45-clear" data-n44="clear">Clear finished</button></div>` : ''}
      <div class="n45-new"><span class="lab">NEW TASK</span>
        <div class="n45-agents">${[{ id: '', name: 'Current', color: 'var(--accent)' }, ...agents].map(a => `<button data-n44agent="${esc(a.id)}" class="${pick.agent === a.id ? 'sel' : ''}" style="--c:${esc(a.color || 'var(--accent)')}"><i></i>${esc(a.name)}</button>`).join('')}</div>
        <div class="n45-seg">${[1, 5, 15, 30, 60].map(m => `<button data-n44min="${m}" class="${pick.min === m ? 'sel' : ''}">${m < 60 ? m + 'm' : '1h'}</button>`).join('')}</div>
        <div class="n45-go"><div class="n45-seg"><button data-n44count="1" class="${pick.count === 1 ? 'sel' : ''}">One</button><button data-n44count="3" class="${pick.count === 3 ? 'sel' : ''}">Three</button></div>
          <button class="start" data-n44="start">${ic('play')} Start</button></div></div></div>`;
  }
  const _renderMac = renderMac;
  renderMac = function () {
    _renderMac();
    const host = document.getElementById('n43Mac'); if (!host) return;
    host.querySelector('#n44Tasks')?.remove();
    const html = panel(); if (!html) return;
    const timer = host.querySelector('.n43-timer');
    timer ? timer.insertAdjacentHTML('beforebegin', html) : host.insertAdjacentHTML('beforeend', html);
  };
  // live progress and a few stream lines while the Computer tab is open
  setInterval(() => {
    if (S.tab !== 'mac' || document.hidden) return;
    const box = document.getElementById('n44Tasks'); if (!box) return;
    let changed = false;
    for (const t of st().tasks || []) {
      const el = box.querySelector(`[data-tid="${window.CSS?.escape ? window.CSS.escape(t.id) : t.id}"]`); if (!el) continue;
      const x = statusOf(t), s = el.querySelector('.n45-pill');
      if (s && !s.classList.contains(x.k)) { changed = true; break; }
      el.querySelector('.bar i').style.width = x.p.toFixed(1) + '%';
      const ft = el.querySelector('.ft'); if (ft) ft.innerHTML = footText(t, x);
      if (['run', 'verify'].includes(x.k)) { const L = lines.get(t.id) || []; L.push(streamLine()); if (L.length > 3) L.shift(); lines.set(t.id, L); const pre = el.querySelector('pre'); if (pre) pre.textContent = L.join('\n'); }
    }
    if (changed) renderMac();
  }, 900);
  document.addEventListener('click', async e => {
    const m = e.target.closest('[data-n44min]'); if (m) { pick.min = +m.dataset.n44min; return renderMac(); }
    const c = e.target.closest('[data-n44count]'); if (c) { pick.count = +c.dataset.n44count; return renderMac(); }
    const g = e.target.closest('[data-n44agent]'); if (g) { pick.agent = g.dataset.n44agent; return renderMac(); }
    const b = e.target.closest('[data-n44]'); if (!b) return;
    b.disabled = true;
    try {
      if (b.dataset.n44 === 'start') {
        const r = await request('task_start', { minutes: pick.min, agent: pick.agent, count: pick.count }, 20000);
        toast(r.ok ? `Started ${r.n > 1 ? r.n + ' Agent Tasks' : 'an Agent Task'} with ${r.agent} on your ${whichComputer()}` : (r.error || 'Couldn\'t start it.'));
      }
      if (b.dataset.n44 === 'handoff') { const on = !(st().handoff || {}).on; const r = await request('task_handoff', { on }, 20000); toast(r.ok === false ? (r.error || 'Couldn\'t change it.') : on ? `Hand-off Delegation is on${r.started ? ': ' + r.started + ' took the first task' : ''}` : 'Hand-off Delegation is off'); if (S.status) S.status.handoff = { ...(S.status.handoff || {}), on }; renderMac(); }
      if (b.dataset.n44 === 'clear') { await request('task_clear', {}, 20000); }
      if (b.dataset.n44 === 'stop') { const id = b.closest('[data-tid]')?.dataset.tid; const r = await request('task_stop', { id }, 20000); toast(r.ok ? 'Stopped' : (r.error || 'Couldn\'t stop it.')); }
      setTimeout(() => typeof refresh === 'function' && refresh(), 800);
    } finally { b.disabled = false; }
  });
})();
