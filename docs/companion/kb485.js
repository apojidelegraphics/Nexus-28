// 4.8.5 Knowledge Base on the web (the same file runs in Test Run and N28C).
//   • My info: what you saved for your agents (about me, facts, notes, links). Same list as the Mac and Windows apps:
//     it lives in the Nexus Knowledge Base (Convex), and only you can read it.
//   • Contributed: EVERY chat example you shared for training, rated or not (👍, 👎, corrected, not rated, lessons),
//     not just the few that became lessons.
// Opens from the 📚 button (Test Run: on the start screen and in the menu; N28C: in the header).
(function () {
  'use strict';
  if (window.NexusKB) return;
  const CONVEX = 'https://prestigious-avocet-75.convex.cloud';   // production (`npx convex deploy`)
  const T = window.TR;                                    // Test Run's globals (try.js); N28C has a global `sb` (app.js)
  const client = () => (T && T.sb) || (typeof sb !== 'undefined' ? sb : null);   // eslint-disable-line no-undef
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KINDS = { about: ['🙂', 'About me'], fact: ['📌', 'Fact'], note: ['📝', 'Note'], link: ['🔗', 'Link'], file: ['📄', 'File'] };
  const FILTERS = { all: 'All', good: '👍 Good', bad: '👎 Bad', corrected: '✏️ Corrected', unrated: 'Not rated', lessons: '📚 Lessons' };
  const source = T ? 'testrun' : 'n28c';
  const st = { tab: 'info', filter: 'all' };

  const css = `#kb485{position:fixed;inset:0;z-index:90;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center}
  #kb485[hidden]{display:none}#kb485 .kp{width:min(640px,100%);max-height:88vh;overflow:auto;background:var(--panel,#071210);color:var(--text,#e8fff4);border:1px solid var(--line,rgba(61,255,160,.25));border-radius:18px 18px 0 0;padding:14px 14px 22px;box-sizing:border-box;font:14px/1.45 var(--sans,-apple-system,system-ui,sans-serif)}
  @media(min-width:700px){#kb485{align-items:center}#kb485 .kp{border-radius:18px}}
  #kb485 .kh{display:flex;align-items:center;gap:8px;font:700 11px var(--mono,ui-monospace,monospace);letter-spacing:.2em;color:var(--accent,#3dffa0)}#kb485 .kh .sp{flex:1}
  #kb485 button{font:inherit;cursor:pointer}#kb485 .x{background:none;border:0;color:inherit;font-size:18px}
  #kb485 .tabs2{display:flex;gap:6px;margin:10px 0}#kb485 .chip{border:1px solid var(--line,rgba(61,255,160,.25));background:none;color:inherit;border-radius:12px;padding:5px 11px;font-size:12.5px}
  #kb485 .chip.on{background:rgba(var(--accent-rgb,61,255,160),.15);border-color:var(--accent,#3dffa0)}#kb485 .chip small{opacity:.7;margin-left:3px}
  #kb485 .row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:6px 0}#kb485 textarea,#kb485 input,#kb485 select{background:rgba(0,0,0,.3);color:inherit;border:1px solid var(--line,rgba(61,255,160,.25));border-radius:10px;padding:8px;font:inherit;box-sizing:border-box}
  #kb485 textarea{width:100%;resize:vertical}#kb485 .pri{background:var(--accent,#3dffa0);color:#04140c;border:0;border-radius:10px;padding:8px 14px;font-weight:600}
  #kb485 .it{display:flex;gap:10px;padding:9px 10px;border-radius:11px;border:1px solid var(--line,rgba(61,255,160,.18));margin:6px 0;align-items:flex-start}#kb485 .it .m{flex:1;min-width:0}#kb485 .it .m div{white-space:pre-wrap;word-break:break-word}
  #kb485 .it small,#kb485 .note{opacity:.65;font-size:12px}#kb485 .del{background:none;border:0;color:#ff8f9c;font-size:12.5px}
  #kb485 details{border:1px solid var(--line,rgba(61,255,160,.18));border-radius:11px;padding:8px 10px;margin:6px 0}#kb485 summary{cursor:pointer;display:flex;gap:8px;align-items:center;list-style:none}
  #kb485 summary .q{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#kb485 .tag{font:600 10px var(--mono,monospace);letter-spacing:.1em;border:1px solid currentColor;border-radius:8px;padding:1px 6px;flex:none}
  #kb485 .tag.good{color:#3dffa0}#kb485 .tag.bad{color:#ff8f9c}#kb485 .tag.lesson{color:#ffd36b}#kb485 details p{margin:4px 0 8px;white-space:pre-wrap;word-break:break-word}
  #kb485Btn{border:1px solid rgba(var(--rgb,61,255,160),.35);background:none;color:var(--accent,#3dffa0);border-radius:9px;width:32px;height:30px;font-size:15px;line-height:1;flex:none;margin-left:6px;cursor:pointer}
  #kb485 .err{color:#ff8f9c}`;
  const sEl = document.createElement('style'); sEl.textContent = css; document.head.appendChild(sEl);

  async function session() { const c = client(); if (!c) return null; const { data } = await c.auth.getSession(); return data.session || null; }
  async function convex(kind, path, args = {}) {
    const s = await session(); if (!s) throw new Error('Sign in to use your knowledge base.');
    if (s.user?.is_anonymous) throw new Error('Guests can\'t keep a knowledge base. Make a free account.');
    const r = await fetch(`${CONVEX}/api/${kind}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.access_token }, body: JSON.stringify({ path, args, format: 'json' }) });
    const j = await r.json().catch(() => null);
    if (!j) throw new Error('Knowledge base ' + r.status);
    if (j.status === 'error') throw new Error(typeof j.errorData === 'string' ? j.errorData : String(j.errorMessage || 'Error').replace(/^\[.*?\]\s*/, '').replace(/^Uncaught Error:\s*/, '').split('\n')[0]);
    return j.value;
  }
  async function contributions(filter) {
    const c = client(), s = await session(); if (!c || !s) throw new Error('Sign in to see what you\'ve contributed.');
    let q = c.from('training_examples').select('ref,created_at,agent,model,source,prompt,answer,rating,correction,approved,lesson').eq('user_id', s.user.id).order('created_at', { ascending: false }).limit(300);
    if (filter === 'good') q = q.eq('rating', 1); else if (filter === 'bad') q = q.eq('rating', -1); else if (filter === 'corrected') q = q.not('correction', 'is', null);
    else if (filter === 'unrated') q = q.eq('rating', 0).is('correction', null); else if (filter === 'lessons') q = q.eq('approved', true);
    const { data, error } = await q; if (error) throw new Error(error.message);
    return data || [];
  }

  function shell() {
    let el = document.getElementById('kb485'); if (el) return el;
    el = document.createElement('div'); el.id = 'kb485'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Knowledge Base');
    el.innerHTML = `<div class="kp"><div class="kh">📚 KNOWLEDGE BASE<span class="sp"></span><button class="x" data-kb="x" aria-label="Close">✕</button></div>
      <div class="tabs2"><button class="chip" data-kbt="info">My info</button><button class="chip" data-kbt="contrib">Everything I contributed</button></div><div id="kbBody"></div></div>`;
    document.body.appendChild(el);
    el.addEventListener('click', e => { if (e.target === el) close(); });
    return el;
  }
  function open() { const el = shell(); el.hidden = false; paint(); }
  function close() { const el = document.getElementById('kb485'); if (el) el.hidden = true; }
  function paint() {
    document.querySelectorAll('#kb485 [data-kbt]').forEach(b => b.classList.toggle('on', b.dataset.kbt === st.tab));
    const body = document.getElementById('kbBody'); if (!body) return;
    if (st.tab === 'info') {
      body.innerHTML = `<div class="note">Things about you and your work that your agents should know. They read the parts that match what you ask, here, on N28C and in the Mac and Windows apps.</div>
        <div class="row"><select id="kbK">${Object.entries(KINDS).filter(([k]) => k !== 'file').map(([k, [i, l]]) => `<option value="${k}">${i} ${l}</option>`).join('')}</select><input id="kbTi" placeholder="Title (optional)" maxlength="140" style="flex:1;min-width:120px"></div>
        <textarea id="kbTx" rows="3" maxlength="20000" placeholder="e.g. I'm in 11th grade and I like answers with examples."></textarea>
        <div class="row"><input id="kbU" placeholder="https://… (for links)" style="flex:1;min-width:140px" hidden><span class="note" id="kbN" style="flex:1"></span><button class="pri" data-kb="add">Add</button></div>
        <div id="kbL" class="note">Loading…</div>`;
      loadInfo();
    } else {
      body.innerHTML = `<div class="note">Every chat example you shared to help train Nexus, whatever its rating.</div>
        <div class="row">${Object.entries(FILTERS).map(([k, l]) => `<button class="chip ${st.filter === k ? 'on' : ''}" data-kbf="${k}">${l}</button>`).join('')}</div><div id="kbC" class="note">Loading…</div>`;
      loadContrib();
    }
  }
  async function loadInfo() {
    const el = document.getElementById('kbL'); if (!el) return;
    try {
      const rows = await convex('query', 'kb:list', {});
      el.innerHTML = rows.length ? rows.map(it => `<div class="it"><span>${(KINDS[it.kind] || ['•'])[0]}</span><div class="m"><b>${esc(it.title || KINDS[it.kind]?.[1] || '')}</b><div>${esc(it.text)}${it.long ? '…' : ''}</div>${it.url ? `<a href="${esc(it.url)}" target="_blank" rel="noopener">${esc(it.url)}</a><br>` : ''}<small>${esc(it.source || '')} · ${new Date(it.updatedAt).toLocaleDateString()}</small></div><button class="del" data-kbdel="${esc(it._id)}">Delete</button></div>`).join('')
        : '<div class="note">Nothing yet. Add something about yourself above.</div>';
    } catch (e) { el.innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  }
  async function loadContrib() {
    const el = document.getElementById('kbC'); if (!el) return;
    try {
      const rows = await contributions(st.filter);
      const kind = r => r.approved ? ['lesson', '📚 LESSON'] : r.correction ? ['', '✏️ CORRECTED'] : r.rating > 0 ? ['good', '👍 GOOD'] : r.rating < 0 ? ['bad', '👎 BAD'] : ['', 'NOT RATED'];
      el.innerHTML = rows.length ? `<div class="note">${rows.length}${rows.length === 300 ? '+' : ''} shown</div>` + rows.map(r => { const [c, l] = kind(r); return `<details><summary><span class="tag ${c}">${l}</span><span class="q">${esc(String(r.prompt || '').replace(/\s+/g, ' ').slice(0, 120))}</span><small>${new Date(r.created_at).toLocaleDateString()}</small></summary>
          <b>You asked</b><p>${esc(r.prompt)}</p><b>The answer</b><p>${esc(String(r.answer || '').slice(0, 2000))}</p>${r.correction ? `<b>Your better answer</b><p>${esc(r.correction)}</p>` : ''}${r.lesson ? `<b>Lesson</b><p>${esc(r.lesson)}</p>` : ''}<small>${esc(r.agent || '')} · ${esc(r.model || '')} · from ${esc(r.source || '?')}</small></details>`; }).join('')
        : `<div class="note">${st.filter === 'all' ? 'You haven\'t shared any examples yet.' : 'None in this group.'}</div>`;
    } catch (e) { el.innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  }
  document.addEventListener('change', e => { if (e.target.id === 'kbK') document.getElementById('kbU').hidden = e.target.value !== 'link'; });
  document.addEventListener('click', async e => {
    if (e.target.closest('#kb485Btn,[data-kbopen]')) return open();
    const b = e.target.closest('#kb485 button'); if (!b) return;
    if (b.dataset.kb === 'x') return close();
    if (b.dataset.kbt) { st.tab = b.dataset.kbt; return paint(); }
    if (b.dataset.kbf) { st.filter = b.dataset.kbf; return paint(); }
    if (b.dataset.kbdel) { if (!confirm('Delete this from your knowledge base?')) return; try { await convex('mutation', 'kb:remove', { id: b.dataset.kbdel }); loadInfo(); } catch (err) { alert(err.message); } return; }
    if (b.dataset.kb === 'add') {
      const text = document.getElementById('kbTx').value.trim(); if (!text) return;
      const kind = document.getElementById('kbK').value, title = document.getElementById('kbTi').value.trim(), url = document.getElementById('kbU').value.trim();
      b.disabled = true;
      try { await convex('mutation', 'kb:add', { kind, text, source, ...(title ? { title } : {}), ...(url ? { url } : {}) }); document.getElementById('kbTx').value = ''; document.getElementById('kbTi').value = ''; document.getElementById('kbN').textContent = '✓ Added'; loadInfo(); }
      catch (err) { document.getElementById('kbN').textContent = err.message; }
      b.disabled = false;
    }
  });
  addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  // the 📚 button: N28C's header, or Test Run's header
  function addButton() {
    if (document.getElementById('kb485Btn')) return;
    const hdr = document.querySelector('header .mac')?.parentElement || document.querySelector('header');
    if (!hdr) return;
    const b = document.createElement('button'); b.id = 'kb485Btn'; b.title = 'Knowledge Base'; b.setAttribute('aria-label', 'Knowledge Base'); b.textContent = '📚'; hdr.appendChild(b);
  }
  addButton(); setTimeout(addButton, 1500);
  window.NexusKB = { open, close };
})();
