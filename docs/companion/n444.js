// N28C 4.4.4: Agent Tasks from your phone. See what's running on your computer (live progress, a little of the code
// stream), stop one, or start new ones (who does it, how long, how many). Loaded after n43.js; shares app.js's globals.
(() => {
  'use strict';
  const st = () => S.status || {};
  const ic = n => window.NexusIcons?.icon?.(n) || '';
  const STATUS = { run: 'RUNNING', verify: 'VERIFYING', ok: 'SUCCESS', fail: 'FAILED', stop: 'STOPPED' };
  const STYLE = `
  .n44-task{--at:var(--accent);border:1px solid color-mix(in srgb,var(--at) 40%,transparent);border-radius:12px;padding:9px 11px;margin-bottom:8px;background:rgba(0,0,0,.25)}
  .n44-task .h{display:flex;align-items:center;gap:8px;font:600 12px var(--mono)}.n44-task .h b{color:var(--at)}.n44-task .h span.l{color:var(--muted);flex:1}
  .n44-task .s{font:700 9px var(--mono);letter-spacing:.12em;border:1px solid currentColor;border-radius:6px;padding:1px 6px}
  .n44-task .s.run{color:var(--at)}.n44-task .s.verify{color:#ffd166}.n44-task .s.ok{color:#3dffa0}.n44-task .s.fail{color:#ff6b7d}.n44-task .s.stop{color:var(--muted)}
  .n44-task pre{margin:6px 0 4px;font:10.5px/1.35 var(--mono);color:var(--at);white-space:pre-wrap;word-break:break-all;height:40px;overflow:hidden;opacity:.85}
  .n44-task .bar{height:3px;border-radius:2px;background:color-mix(in srgb,var(--at) 18%,transparent);overflow:hidden}.n44-task .bar i{display:block;height:100%;background:var(--at);transition:width .9s linear}
  .n44-task .f{display:flex;justify-content:space-between;align-items:center;margin-top:6px;font-size:11.5px;color:var(--muted)}
  .n44-task .f button{border:1px solid color-mix(in srgb,var(--at) 45%,transparent);background:none;color:var(--at);border-radius:9px;padding:3px 10px;font:600 12px inherit;font-family:inherit}
  .n44-new{display:grid;gap:8px;margin-top:6px}.n44-new .row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
  .n44-new select{flex:1;min-width:120px;background:rgba(0,0,0,.3);color:inherit;border:1px solid rgba(var(--rgb),.3);border-radius:10px;padding:8px}
  .n44-new .chips button.on{border-color:var(--accent);color:var(--accent)}`;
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

  function panel() {
    const s = st(), list = (s.tasks || []).slice().sort((a, b) => b.at - a.at), agents = s.taskAgents || [];
    if (!agents.length && !list.length) return '';
    const running = list.filter(t => ['run', 'verify'].includes(statusOf(t).k));
    const shown = [...running, ...list.filter(t => !running.includes(t)).slice(0, 3)];
    return `<div class="panel" id="n44Tasks"><h4>AGENT TASKS${running.length ? `<span>${running.length} running</span>` : ''}</h4>
      ${shown.map(t => { const x = statusOf(t); return `<div class="n44-task" data-tid="${esc(t.id)}" style="--at:${esc(t.agent?.color || 'var(--accent)')}">
        <div class="h"><b>${esc(t.agent?.name || 'Agent')}</b><span class="l">${esc(t.label)}</span><span class="s ${x.k}">${STATUS[x.k]}</span></div>
        ${['run', 'verify'].includes(x.k) ? `<pre>${esc((lines.get(t.id) || []).join('\n'))}</pre>` : ''}
        <div class="bar"><i style="width:${x.p.toFixed(1)}%"></i></div>
        <div class="f"><span>${x.p.toFixed(0)}%${t.source === 'phone' ? ' · from your phone' : ''}</span>${['run', 'verify'].includes(x.k) ? '<button data-n44="stop">Stop</button>' : ''}</div></div>`; }).join('') || `<div class="note">Nothing running on your ${esc(whichComputer())}.</div>`}
      <div class="n44-new"><div class="row"><select id="n44Agent">${['<option value="">The agent you\'re on</option>', ...agents.map(a => `<option value="${esc(a.id)}" ${pick.agent === a.id ? 'selected' : ''}>${esc(a.name)}</option>`)].join('')}</select></div>
        <div class="row chips n43-btns" style="margin:0">${[1, 5, 15, 30, 60].map(m => `<button data-n44min="${m}" class="${pick.min === m ? 'on' : ''}">${m < 60 ? m + ' min' : '1 hour'}</button>`).join('')}</div>
        <div class="row n43-btns" style="margin:0"><button data-n44count="1" class="${pick.count === 1 ? 'pri' : ''}">One</button><button data-n44count="3" class="${pick.count === 3 ? 'pri' : ''}">Three</button><span style="flex:1"></span><button class="pri" data-n44="start">${ic('play')} Start a task</button></div></div></div>`;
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
      const x = statusOf(t), s = el.querySelector('.s');
      if (s && !s.classList.contains(x.k)) { changed = true; break; }
      el.querySelector('.bar i').style.width = x.p.toFixed(1) + '%';
      el.querySelector('.f span').textContent = x.p.toFixed(0) + '%' + (t.source === 'phone' ? ' · from your phone' : '');
      if (['run', 'verify'].includes(x.k)) { const L = lines.get(t.id) || []; L.push(streamLine()); if (L.length > 3) L.shift(); lines.set(t.id, L); const pre = el.querySelector('pre'); if (pre) pre.textContent = L.join('\n'); }
    }
    if (changed) renderMac();
  }, 900);
  document.addEventListener('change', e => { if (e.target.id === 'n44Agent') pick.agent = e.target.value; });
  document.addEventListener('click', async e => {
    const m = e.target.closest('[data-n44min]'); if (m) { pick.min = +m.dataset.n44min; return renderMac(); }
    const c = e.target.closest('[data-n44count]'); if (c) { pick.count = +c.dataset.n44count; return renderMac(); }
    const b = e.target.closest('[data-n44]'); if (!b) return;
    b.disabled = true;
    try {
      if (b.dataset.n44 === 'start') {
        const r = await request('task_start', { minutes: pick.min, agent: pick.agent, count: pick.count }, 20000);
        toast(r.ok ? `Started ${r.n > 1 ? r.n + ' Agent Tasks' : 'an Agent Task'} with ${r.agent} on your ${whichComputer()}` : (r.error || 'Couldn\'t start it.'));
      }
      if (b.dataset.n44 === 'stop') { const id = b.closest('[data-tid]')?.dataset.tid; const r = await request('task_stop', { id }, 20000); toast(r.ok ? 'Stopped' : (r.error || 'Couldn\'t stop it.')); }
      setTimeout(() => typeof refresh === 'function' && refresh(), 800);
    } finally { b.disabled = false; }
  });
})();
