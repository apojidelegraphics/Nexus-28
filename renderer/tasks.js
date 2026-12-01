// 4.4.3 Agent Tasks window: every running and recent task, each with its own live code stream. The tasks themselves
// live in the main process (src/agenttasks.js); this window only draws them, so closing it doesn't stop anything.
(function () {
  'use strict';
  const api = window.nexus, AT = window.NexusAgentTask, $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const STATUS = { run: 'RUNNING', verify: 'VERIFYING', ok: 'SUCCESS', fail: 'FAILED', stop: 'STOPPED' };
  let tasks = [], skew = 0;   // skew: main's clock minus ours, so progress matches
  const live = new Map();     // id → { el, lines, last }
  const now = () => Date.now() + skew;
  // the same rules as src/agenttasks.js statusOf
  function statusOf(t, n = now()) {
    if (t.stoppedAt) return { k: 'stop', p: Math.min(100, (t.stoppedAt - t.at) / t.eff * 100) };
    const el = n - t.at, p = Math.min(100, el / t.eff * 100);
    if (t.fail === 'mid' && el >= t.eff * t.failAt) return { k: 'fail', p: t.failAt * 100 };
    if (el < t.eff) return { k: 'run', p };
    if (el < t.eff + t.verifyMs) return { k: 'verify', p: 100 };
    return { k: t.fail ? 'fail' : 'ok', p: 100 };
  }
  const fmt = ms => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 3600) ? Math.floor(s / 3600) + 'h ' : ''}${Math.floor(s / 60) % 60}m ${s % 60}s`; };
  const ended = k => k === 'ok' || k === 'fail' || k === 'stop';
  function doneText(t, k) {
    const took = fmt((t.stoppedAt || (t.fail === 'mid' ? t.at + t.eff * t.failAt : t.at + t.eff + t.verifyMs)) - t.at);
    if (k === 'stop') return `■ Stopped after ${took} (of ${t.label})`;
    if (t.whileClosed) return k === 'ok' ? '✓ Succeeded while Nexus was closed' : '✕ Failed while Nexus was closed';
    return k === 'ok' ? `✓ Succeeded in ${took} (of ${t.label})` : `✕ Failed after ${took} (of ${t.label})`;
  }
  function card(t) {
    const st = statusOf(t), g = t.agent.gradient;
    const el = document.createElement('div'); el.className = 'task ' + st.k + (ended(st.k) ? ' ended' : ''); el.dataset.id = t.id;
    el.style.setProperty('--at', t.agent.color || 'var(--accent)'); if (g) el.style.setProperty('--atg', `linear-gradient(90deg, ${g[0]}, ${g[1]})`);
    el.innerHTML = `<div class="at-head"><b title="${esc(t.agent.name)} Agent Task · ${esc(t.label)}">▸ <i class="${g ? 'g' : ''}">${esc(t.agent.name)}</i></b><span class="at-len">${esc(t.label)}</span>
        <span class="at-status s-${st.k}">${STATUS[st.k]}</span><span class="at-pct">${st.p.toFixed(1)}%</span>${ended(st.k) ? '' : '<button class="at-stop" data-stop>Stop</button>'}<button class="at-x" data-x title="Remove">✕</button></div>
      <pre></pre><div class="at-bar"><i style="width:${st.p}%"></i></div>
      <div class="at-meta"><span>${t.source === 'asked' ? 'Asked for' : t.source === 'agent' ? 'Started by the agent' : t.source === 'window' ? 'Started here' : t.source === 'phone' ? 'From your phone' : t.source === 'handoff' ? `<span class="at-from">⇄ ${t.from ? 'Handed off from ' + esc(t.from) : 'Hand-off Delegation'}</span>` : 'Command'}</span><span>${new Date(t.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span></div>
      ${ended(st.k) ? `<div class="at-done">${esc(doneText(t, st.k))}</div>` : ''}`;
    return el;
  }
  function paint() {
    const grid = $('grid'), keep = new Set(tasks.map(t => t.id));
    for (const [id, l] of live) if (!keep.has(id)) { l.el.remove(); live.delete(id); }
    // newest first; running ones before finished ones
    const order = [...tasks].sort((a, b) => (ended(statusOf(a).k) - ended(statusOf(b).k)) || b.at - a.at);
    order.forEach((t, i) => {
      let l = live.get(t.id); const st = statusOf(t);
      if (!l || l.k !== st.k && (ended(st.k) || ended(l.k))) { const el = card(t); if (l) { el.querySelector('pre').textContent = l.lines.join('\n'); l.el.replaceWith(el); } l = { el, lines: l?.lines || [], k: st.k, t }; live.set(t.id, l); if (st.k === 'fail' && !l.lines.some(x => x.startsWith('!!'))) push(l, '!! ' + (t.agent.id === 'axiom' ? 'CONTAINMENT_HOLD: task output quarantined' : 'VERIFY_HASH_MISMATCH')); }
      l.t = t;
      if (grid.children[i] !== l.el) grid.insertBefore(l.el, grid.children[i] || null);
    });
    const running = tasks.filter(t => !ended(statusOf(t).k)).length, done = tasks.length - running;
    $('sub').textContent = tasks.length ? `${running} running${done ? ` · ${done} finished` : ''}` : '';
    $('stopAll').hidden = running < 2; $('clear').hidden = !done; $('empty').hidden = tasks.length > 0;
  }
  function push(l, line) { l.lines.push(line); if (l.lines.length > 160) l.lines.splice(0, l.lines.length - 160); const pre = l.el.querySelector('pre'); pre.textContent = l.lines.join('\n'); pre.scrollTop = pre.scrollHeight; }
  // the stream: about 10 lines a second per running task (fewer when lots are running, so it stays smooth)
  setInterval(() => {
    // 4.4.4: Flash streams fast, Neodela slow and steady
    const runningN = [...live.values()].filter(l => !ended(l.k)).length || 1, base = Math.min(400, 100 * Math.ceil(runningN / 3)), PACE = { flash: 0.5, lyte: 0.9, neodela: 1.7, paragon: 1, solis: 1.2, axiom: 1.3 };
    for (const l of live.values()) {
      const st = statusOf(l.t);
      if (st.k !== l.k) { if (ended(st.k) || ended(l.k)) { paint(); return; } l.k = st.k; l.el.className = 'task ' + st.k; const s = l.el.querySelector('.at-status'); s.textContent = STATUS[st.k]; s.className = 'at-status s-' + st.k; }
      if (ended(st.k)) continue;
      l.el.querySelector('.at-pct').textContent = st.p.toFixed(1) + '%'; l.el.querySelector('.at-bar i').style.width = st.p + '%';
      if (Date.now() - (l.last || 0) < base * (PACE[l.t.agent.id] || 1)) continue; l.last = Date.now();
      push(l, st.k === 'verify' ? 'VERIFY ' + AT.line(l.t.agent.id).slice(0, 60) : AT.line(l.t.agent.id));
    }
  }, 100);

  $('grid').addEventListener('click', async e => {
    const c = e.target.closest('.task'); if (!c) return;
    if (e.target.closest('[data-stop]')) await api.agentTasks.stop(c.dataset.id);
    if (e.target.closest('[data-x]')) await api.agentTasks.dismiss(c.dataset.id);
  });
  $('stopAll').onclick = () => api.agentTasks.stopAll();
  $('clear').onclick = () => api.agentTasks.clear();
  document.querySelector('.tk-win').addEventListener('click', e => { const b = e.target.closest('[data-win]'); if (b) api.windowCtl(b.dataset.win); });
  document.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key === 'w') api.windowCtl('close'); if (e.key === 'Escape' && !$('newForm').hidden) $('newForm').hidden = true; });

  // ---------- New task
  const CHIPS = [['1m', 60], ['5m', 300], ['15m', 900], ['30m', 1800], ['1h', 3600]];
  $('nChips').innerHTML = CHIPS.map(([l, s]) => `<button type="button" data-s="${s}" class="${s === 300 ? 'on' : ''}">${l}</button>`).join('');
  $('nChips').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; const s = +b.dataset.s; $('nTime').value = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, '0')).join(':'); $('nChips').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
  $('nTime').oninput = () => $('nChips').querySelectorAll('button').forEach(x => x.classList.remove('on'));
  $('newBtn').onclick = async () => {
    const f = $('newForm'); f.hidden = !f.hidden; if (f.hidden) return;
    const agents = await api.agentTasks.agents(); const cur = (await api.agentTasks.list()).settings?.activePersona || '';
    $('nAgent').innerHTML = agents.map(a => `<option value="${esc(a.id)}" ${a.id === cur ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
    $('nHint').textContent = ''; $('nTime').focus();
  };
  $('nX').onclick = () => { $('newForm').hidden = true; };
  $('newForm').onsubmit = async e => {
    e.preventDefault();
    const m = /^\s*(\d{1,2}):(\d{1,2}):(\d{1,2})\s*$/.exec($('nTime').value);
    if (!m || +m[2] > 59 || +m[3] > 59) { $('nHint').textContent = 'Use hh:mm:ss, like 00:05:00.'; return; }
    const ms = (+m[1] * 3600 + +m[2] * 60 + +m[3]) * 1000;
    const r = await api.agentTasks.start({ ms, agent: $('nAgent').value, count: Math.max(1, Math.min(8, +$('nCount').value || 1)), source: 'window' });
    if (!r?.ok) { $('nHint').textContent = r?.error || 'Couldn\'t start it.'; return; }
    $('newForm').hidden = true;
  };

  // ---------- 4.5.0 Hand-off Delegation
  let ho = { on: false, range: 'medium', agents: [] }, hoAll = [];
  function paintHo() {
    $('hoBtn').classList.toggle('on', !!ho.on);
    $('hoBtn').lastChild.textContent = ho.on ? 'Hand-off on' : 'Hand-off';
    $('hoToggle').textContent = ho.on ? 'Stop Hand-off' : 'Start Hand-off';
    $('hoRange').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.r === ho.range));
    $('hoAgents').innerHTML = hoAll.map(a => `<button type="button" class="ag ${!ho.agents.length || ho.agents.includes(a.id) ? 'on' : ''}" data-a="${esc(a.id)}" style="--c:${esc(a.color || 'var(--accent)')}">${esc(a.name)}</button>`).join('');
  }
  async function loadHo() { try { const r = await api.agentTasks.handoff(); ho = r.handoff || ho; hoAll = r.agents || []; paintHo(); } catch { /* older main */ } }
  async function setHo(patch) { const r = await api.agentTasks.handoff(patch); if (r?.handoff) { ho = r.handoff; paintHo(); } }
  $('hoBtn').onclick = () => { $('hoBar').hidden = !$('hoBar').hidden; if (!$('hoBar').hidden) loadHo(); };
  $('hoToggle').onclick = () => setHo({ on: !ho.on });
  $('hoRange').onclick = e => { const b = e.target.closest('[data-r]'); if (b) setHo({ range: b.dataset.r }); };
  $('hoAgents').onclick = e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    let list = ho.agents.length ? [...ho.agents] : hoAll.map(a => a.id);
    list = list.includes(b.dataset.a) ? list.filter(x => x !== b.dataset.a) : [...list, b.dataset.a];
    if (!list.length) return;   // at least one
    setHo({ agents: list.length === hoAll.length ? [] : list });
  };
  loadHo();

  async function load() {
    const r = await api.agentTasks.list(); skew = (r.now || Date.now()) - Date.now(); tasks = r.tasks || [];
    try { window.NexusTheme?.apply(r.settings || {}); } catch { /* default look */ }
    paint();
  }
  api.agentTasks.onChanged(list => { tasks = list || []; paint(); loadHo(); });
  api.onSettings?.(s => { try { window.NexusTheme?.apply(s); } catch { /* fine */ } });
  load();
  window.addEventListener('focus', load);
})();
