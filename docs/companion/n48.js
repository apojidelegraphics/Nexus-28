// N28C 4.8.0: Mission display. The Command Center's little sibling for your phone: a fullscreen screen with the big
// detailed orb, the time, what your computer's Agent Tasks are doing and the last few lines of the chat. Good on a stand
// next to your computer. Opens from the ◉ button in the header; tap ✕ (or the back gesture) to leave.
// Loaded after n444.js; shares app.js's globals (S, esc, agentOf, threadItems, store).
(() => {
  'use strict';
  const st = () => S.status || {};
  const STYLE = `
  #n48Btn{margin-left:8px;border:1px solid rgba(var(--rgb),.35);background:none;color:var(--accent);border-radius:9px;width:32px;height:30px;font-size:16px;line-height:1}
  #n48{position:fixed;inset:0;z-index:80;background:radial-gradient(ellipse at 50% 38%,rgba(var(--rgb),.12),transparent 60%),#020608;display:flex;flex-direction:column;align-items:center;
    padding:max(14px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom));box-sizing:border-box;color:var(--fg,#e7fff3);font-family:var(--mono,ui-monospace,monospace);animation:n48in .4s both}
  @keyframes n48in{from{opacity:0;transform:scale(.98)}}
  #n48 .top{display:flex;width:100%;align-items:center;gap:8px;font:700 10px var(--mono);letter-spacing:.24em;color:var(--accent)}#n48 .top .sp{flex:1}
  #n48 .top button{border:1px solid rgba(var(--rgb),.35);background:none;color:var(--muted);border-radius:8px;padding:5px 10px;font:700 10px var(--mono);letter-spacing:.14em}
  #n48 .mac{font:600 10px var(--mono);letter-spacing:.14em;color:var(--muted)}#n48 .mac.on{color:var(--accent)}
  #n48 canvas{width:min(78vw,46vh);height:min(78vw,46vh);margin-top:2vh}
  #n48 .clk{font:200 42px/1 var(--mono);margin-top:-4px;text-shadow:0 0 18px rgba(var(--rgb),.4)}
  #n48 .dt{font:600 10px var(--mono);letter-spacing:.24em;color:var(--muted);margin:6px 0 12px;text-transform:uppercase}
  #n48 .box{width:100%;max-width:560px;border:1px solid rgba(var(--rgb),.22);border-radius:4px 14px 4px 14px;padding:10px 12px;margin-top:10px;background:linear-gradient(160deg,rgba(var(--rgb),.07),rgba(0,0,0,.35))}
  #n48 .box h5{margin:0 0 6px;font:700 9.5px var(--mono);letter-spacing:.22em;color:var(--accent)}
  #n48 .tk{--at:var(--accent);border-left:2px solid var(--at);padding:2px 0 5px 8px;margin:5px 0;font-size:11.5px}#n48 .tk b{color:var(--at)}
  #n48 .tk .bar{height:3px;background:color-mix(in srgb,var(--at) 18%,transparent);margin-top:4px}#n48 .tk .bar i{display:block;height:100%;background:var(--at);box-shadow:0 0 8px var(--at)}
  #n48 .ln{display:flex;gap:8px;font:12.5px/1.35 -apple-system,system-ui,sans-serif;padding:2px 0}#n48 .ln b{font:700 9.5px var(--mono);letter-spacing:.12em;width:64px;flex:none;padding-top:2px}
  #n48 .ln span{min-width:0;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
  #n48 .none{color:var(--muted);font-size:12px}`;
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
  let orb = null, timer = null, wake = null;
  function body() {
    const d = new Date(), on = !!st().online || !!S.direct?.ok;
    const tasks = (st().tasks || []).map(t => ({ ...t, x: statusOf(t) })).filter(t => ['run', 'verify'].includes(t.x.k)).slice(0, 4);
    let lines = [];
    try { lines = (threadItems().items || []).filter(m => m.role === 'user' || m.role === 'assistant').slice(-5); } catch { /* no chat yet */ }
    return {
      mac: `<span class="mac ${on ? 'on' : ''}">● ${on ? 'COMPUTER ONLINE' : 'COMPUTER OFFLINE'}</span>`,
      clock: `${pad(d.getHours() % 12 || 12)}:${pad(d.getMinutes())}`, date: d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }),
      tasks: tasks.length ? tasks.map(t => `<div class="tk" style="--at:${esc(t.agent?.color || 'var(--accent)')}"><b>${esc(t.agent?.name || 'Agent')}</b> · ${esc(t.label || 'Task')}${t.x.k === 'verify' ? ' · verifying' : ''}<div class="bar"><i style="width:${t.x.p.toFixed(1)}%"></i></div></div>`).join('') : '<div class="none">No Agent Tasks running.</div>',
      chat: lines.length ? lines.map(m => { const a = m.role === 'assistant' ? agentOf(m.persona) : null; return `<div class="ln"><b style="color:${a ? esc(a.color) : 'var(--muted)'}">${m.role === 'user' ? 'YOU' : esc(String(a.handle || a.name).toUpperCase().slice(0, 9))}</b><span>${esc(String(m.content || '').replace(/[#*_`>]/g, '').slice(0, 220))}</span></div>`; }).join('') : '<div class="none">Ask something from the Chat tab and it shows here.</div>'
    };
  }
  function paint() {
    const el = document.getElementById('n48'); if (!el) return;
    const b = body();
    el.querySelector('[data-k="mac"]').innerHTML = b.mac; el.querySelector('.clk').textContent = b.clock; el.querySelector('.dt').textContent = b.date;
    el.querySelector('[data-k="tasks"]').innerHTML = b.tasks; el.querySelector('[data-k="chat"]').innerHTML = b.chat;
    const running = (st().tasks || []).some(t => ['run', 'verify'].includes(statusOf(t).k));
    orb?.setMode(running ? 'thinking' : 'idle');
    const a = agentOf(S.agent); orb?.setLabel(`${a.handle || a.name} · ${running ? 'working' : 'standing by'}`);
  }
  function open() {
    if (document.getElementById('n48')) return;
    const el = document.createElement('div'); el.id = 'n48';
    el.innerHTML = `<div class="top"><span>MISSION DISPLAY</span><span class="sp"></span><span data-k="mac"></span><button data-n48="x">✕</button></div>
      <canvas></canvas><div class="clk"></div><div class="dt"></div>
      <div class="box"><h5>AGENT TASKS</h5><div data-k="tasks"></div></div><div class="box"><h5>TRANSCRIPT</h5><div data-k="chat"></div></div>`;
    document.body.appendChild(el);
    const t = store.get('theme', null), a = agentOf(S.agent);
    orb = window.NexusOrb.create(el.querySelector('canvas'), { color: store.get('agentColor', t?.accent || a.color || '#3dffa0'), skin: a.apex ? 'crucible' : t?.skin || 'aurora', detail: true, label: a.handle || a.name });
    paint(); clearInterval(timer); timer = setInterval(paint, 1000);
    try { navigator.wakeLock?.request('screen').then(l => { wake = l; }).catch(() => {}); } catch { /* not supported */ }   // keep the screen on while it's showing
    history.pushState?.({ n48: 1 }, '');
  }
  function close() { clearInterval(timer); timer = null; orb?.stop(); orb = null; document.getElementById('n48')?.remove(); try { wake?.release(); } catch { /* gone */ } wake = null; }
  document.addEventListener('click', e => { if (e.target.closest('[data-n48="x"]')) { close(); if (history.state?.n48) history.back(); } if (e.target.closest('#n48Btn')) open(); });
  addEventListener('popstate', () => { if (document.getElementById('n48')) close(); });
  const hdr = document.querySelector('header');
  if (hdr && !document.getElementById('n48Btn')) { const b = document.createElement('button'); b.id = 'n48Btn'; b.title = 'Mission display'; b.setAttribute('aria-label', 'Mission display'); b.textContent = '◉'; hdr.appendChild(b); }
  window.N28MissionDisplay = { open, close };
})();
