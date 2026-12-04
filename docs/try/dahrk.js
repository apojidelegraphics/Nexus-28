// Easter egg: Nexus.AI -1.9 Dahrk, the original 2025 "Quantum Terminal", brought back inside Test Run.
// Open it by typing "dahrk" (or "/dahrk", "sudo dahrk") as a message, or by tapping the NEXUS '28 TEST RUN brand 5 times.
// Simpler than the 2025 site: one model (Dahrk), a handful of commands, nothing saved.
// Follows Test Run's rules:
//   • Answers go through the free Nexus key (the try-chat Edge Function) on Flash's allowance, so they count toward the
//     daily limits (8 a day for guests) and the server checks them. Your own keys are never used here.
//   • Maintenance from Apoji Admin: everything / Test Run, Flash, or a "dahrk" switch (Maintenance → A feature… → dahrk).
// Uses TR (try.js): S, sb, esc, toast.
(function () {
  'use strict';
  const T = window.TR; if (!T) return;
  const { S, esc } = T;
  const FN = 'https://yzbnxpkuhlxsuwzbjifx.supabase.co/functions/v1/try-chat';
  const KEY = 'sb_publishable_LY-EZORCvEQqW6AeQC5a8w_Z7wmeyjn';   // publishable, same as try.js
  const EVERY = ['global', 'all', 'app', 'everything', 'web', 'try', 'test run', 'testrun'];
  const FLASH = ['flash', 'nexus 28 flash', "nexus '28 flash"];
  const fnorm = x => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const TRIGGER = /^(?:\/|sudo\s+)?dahrk$/i;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // styles.css from the 2025 site, unchanged except scoped to .dk (Test Run already has its own #input, #header…)
  const css = `.dk{--primary:#0f0;--secondary:#0a0;--background:#111;--text:#eee;--accent:#00ff88;--error:#f55;
    position:fixed;inset:0;z-index:9000;display:flex;flex-direction:column;padding:20px;background-color:var(--background);color:var(--text);font-family:'Courier New',monospace;font-size:16px;line-height:1.5;text-align:left}
  .dk *{margin:0;padding:0;box-sizing:border-box}.dk[hidden]{display:none}
  .dk .dk-header{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;padding-bottom:10px;border-bottom:1px solid var(--secondary)}
  .dk .dk-logo{color:var(--primary);font-weight:bold;font-size:1.2em}
  .dk .dk-version{color:var(--secondary);font-size:.9em;display:flex;align-items:center;gap:10px}
  .dk .dk-x{background:transparent;border:none;color:var(--secondary);font:inherit;cursor:pointer;padding:0 5px}.dk .dk-x:hover,.dk .dk-x:focus-visible{color:var(--accent);outline:none}
  .dk .dk-output{flex-grow:1;overflow-y:auto;margin-bottom:10px;padding:10px;background-color:rgba(0,0,0,.3)}
  .dk .prompt{color:var(--accent);margin-right:10px;white-space:nowrap}
  .dk .input-line{display:flex;align-items:center;margin-bottom:5px}
  .dk .dk-input{flex-grow:1;min-width:0;background-color:transparent;border:none;border-bottom:1px solid var(--secondary);color:var(--text);font-family:'Courier New',monospace;padding:5px;outline:none;font-size:1em}
  .dk .dk-input:focus{border-bottom-color:var(--accent)}
  .dk .command{color:var(--primary);margin-bottom:5px}
  .dk .response{margin-bottom:10px;white-space:pre-wrap;word-break:break-word}
  .dk .system-message{color:var(--secondary);font-style:italic}
  .dk .error{color:var(--error)}
  .dk .feature-tag{display:inline-block;background-color:rgba(0,255,136,.2);color:var(--accent);padding:2px 6px;border-radius:3px;font-size:.8em;margin-left:10px;vertical-align:middle}
  .dk .dk-loading{color:var(--secondary);margin-left:10px}.dk .dk-loading[hidden]{display:none}
  .dk .dk-loading:after{content:'...';animation:dkdots 1.5s steps(5,end) infinite}
  @keyframes dkdots{0%,20%{content:'.'}40%{content:'..'}60%,100%{content:'...'}}
  .dk ::-webkit-scrollbar{width:8px}.dk ::-webkit-scrollbar-track{background:rgba(0,0,0,.1)}.dk ::-webkit-scrollbar-thumb{background:var(--secondary);border-radius:4px}.dk ::-webkit-scrollbar-thumb:hover{background:var(--primary)}
  .dk .response-container{position:relative;margin-bottom:15px;padding-right:30px}
  .dk .copy-btn{position:absolute;right:0;top:0;background:transparent;border:none;color:var(--accent);cursor:pointer;font-size:1em;padding:0 5px;opacity:.5;transition:opacity .2s}
  .dk .copy-btn:hover,.dk .copy-btn:focus-visible{opacity:1;outline:none}
  @media (prefers-reduced-motion:reduce){.dk .dk-loading:after{animation:none}}
  @media (max-width:600px){.dk{padding:max(12px,env(safe-area-inset-top)) 12px max(12px,env(safe-area-inset-bottom));font-size:14px}.dk .dk-version span{display:none}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  let el, out, input, load, left, saved = null, busy = null, hist = [], cmds = [], ci = -1, opened = false;
  const who = () => String(S.me?.name || S.user?.user_metadata?.name || (S.guest ? 'guest' : 'user')).replace(/\s+/g, '').slice(0, 24) || 'user';
  const scroll = () => { out.scrollTop = out.scrollHeight; };
  const add = (cls, html) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; out.appendChild(d); scroll(); return d; };
  const sys = t => add('system-message', esc(t));
  const err = t => add('error', `<span class="prompt">nexus@error:~$</span> ${esc(t)}`);
  function res(t, tag) {   // addResponse: the answer, its feature tag and a 📋 copy button
    const box = add('response-container', `<div class="response"><span class="prompt">nexus@dahrk:~$</span> <span class="dk-t">${esc(t)}</span>${tag ? ` <span class="feature-tag">${esc(tag)}</span>` : ''}</div><button class="copy-btn" title="Copy to clipboard" aria-label="Copy">📋</button>`);
    const b = box.querySelector('.copy-btn');
    b.onclick = () => navigator.clipboard.writeText(box.querySelector('.dk-t').textContent).then(() => { b.textContent = '✓'; }, () => { b.textContent = '✗'; }).finally(() => setTimeout(() => { b.textContent = '📋'; }, 2000));
    return box;
  }
  const wait = ms => new Promise(r => setTimeout(r, calm ? 0 : ms));

  // ---------- maintenance (S.maint is refreshed by try.js every minute)
  function down() {
    const m = (S.maint || []).find(x => EVERY.includes(x.scope) || FLASH.includes(x.scope) || fnorm(x.scope) === 'dahrk'); if (!m) return null;
    return '🛠 ' + (m.message || (fnorm(m.scope) === 'dahrk' ? 'Dahrk is down for maintenance.' : EVERY.includes(m.scope) ? 'Nexus is down for maintenance. Back soon.' : 'Dahrk runs on Flash, and Flash is down for maintenance.'));
  }
  // ---------- answers left on the free key today
  function leftToday() {
    if (S.usage?.unlimited) return Infinity;
    if (typeof S.leftToday === 'number') return S.leftToday;
    return S.usage ? Math.max(0, S.usage.daily - S.usage.today) : null;
  }
  function paintLeft() { const n = leftToday(); left.textContent = n === Infinity ? '· ∞' : n == null ? '' : `· ${n} left today`; }

  function system() {
    return `You are Nexus.AI -1.9 Dahrk, the original 2025 Nexus from Apoji Delegraphics, running in its old green-on-black "Quantum Terminal" (powered by the Lentintity supercomputer). You've been brought back as a hidden easter egg inside Nexus '28 Test Run.
The user's name is ${who()}.
Answer in plain text only: no Markdown headings, tables or bold. Keep it short, like a terminal reply. A little dry retro-terminal flavour is fine, but be genuinely helpful and accurate. If someone asks seriously, the "quantum" talk is just the old site's style.`;
  }
  const clean = t => String(t).replace(/<think>[\s\S]*?(<\/think>|$)/gi, '').replace(/^\s+/, '');

  async function ask(text, tag = 'Dahrk') {
    if (busy) return;
    const d = down(); if (d) return err(d);
    hist.push({ role: 'user', content: text.slice(0, 4000) });
    const line = res('', tag), body = line.querySelector('.dk-t'); 
    busy = new AbortController(); load.hidden = false;
    try {
      const { data } = await T.sb.auth.getSession();
      const r = await fetch(FN, { method: 'POST', signal: busy.signal, headers: { Authorization: 'Bearer ' + (data.session?.access_token || ''), apikey: KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'chat', agent: 'flash', kind: 'main', features: [], messages: [{ role: 'system', content: system() }, ...hist.slice(-12)] }) });
      if (!r.ok || !(r.headers.get('content-type') || '').includes('event-stream')) {
        const j = await r.json().catch(() => ({})); const e = new Error(j.message || (r.status === 401 ? 'Sign in again.' : `Dahrk couldn’t answer (${r.status}).`)); e.code = j.error; throw e;
      }
      const n = r.headers.get('X-Nexus-Left'); if (n !== null && n !== '') S.leftToday = +n;
      const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '', all = '';
      for (;;) {
        const { value, done } = await rd.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i; while ((i = buf.indexOf('\n')) >= 0) {
          const ln = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (!ln.startsWith('data:')) continue; const dd = ln.slice(5).trim(); if (!dd || dd === '[DONE]') continue;
          let j; try { j = JSON.parse(dd); } catch { continue; }
          if (j.error) throw new Error(j.error.message || 'The model returned an error.');
          const t = j.choices?.[0]?.delta?.content || ''; if (t) { all += t; body.textContent = clean(all); scroll(); }
        }
      }
      const final = clean(all).trim() || 'No signal from the QNCN. Try again.';
      body.textContent = final; hist.push({ role: 'assistant', content: final });
    } catch (e) {
      hist.pop(); line.remove();
      if (e.name === 'AbortError') sys('[SYSTEM] Interrupted.'); else err(e.message);
      if (e.code === 'guest_limit' && S.guest) sys('[SYSTEM] Type "exit" and make a free account to keep going.');
    } finally { busy = null; load.hidden = true; paintLeft(); input.focus(); }
  }

  // ---------- the old commands, trimmed down
  const HELP = [['help', 'Show this help'], ['clear', 'Clear the terminal'], ['about', 'About Nexus.AI -1.9 Dahrk'], ['models', 'Available models'], ['usage', 'Answers left today'],
    ['joke', 'Tell a joke'], ['quote', 'An inspirational quote'], ['decide a / b', 'Pick one for you'], ['calc 2*(3+4)', 'Calculator'], ['exit', 'Back to Nexus \'28'], ['(anything else)', 'Ask Dahrk']];
  function calc(x) {
    const e = x.replace(/\^/g, '**').replace(/\s+/g, '');
    if (!e || !/^[\d.+\-*/()%]+$/.test(e)) throw new Error('Numbers and + - * / ^ % ( ) only.');
    const v = Function('"use strict";return (' + e + ')')();
    if (typeof v !== 'number' || !isFinite(v)) throw new Error('That doesn’t work out to a number.');
    return +v.toPrecision(12);
  }
  function run(raw) {
    const c = raw.trim(); if (!c) return;
    cmds.push(c); cmds = cmds.slice(-50); ci = -1;
    add('command', `<span class="prompt">${esc(who())}@nexus:~$</span> ${esc(c)}`);
    const lc = c.toLowerCase(), [w, ...rest] = c.split(/\s+/), arg = rest.join(' ');
    switch (w.toLowerCase()) {
      case 'help': return res('Available commands:\n' + HELP.map(([k, d]) => `  ${k.padEnd(16)} ${d}`).join('\n'), 'System');
      case 'clear': case 'cls': out.innerHTML = ''; hist = []; return;
      case 'about': return res('Nexus.AI -1.9 Dahrk, the quantum-enhanced Nexus, powered by the Lentintity supercomputer.\nDeveloped by Apoji Delegraphics, released March 28, 2025.\n\nThis is a museum piece: the terminal Nexus started as, kept running inside Nexus \'28 Test Run. Its answers use your free Test Run allowance.', 'System');
      case 'models': return res('One model on this terminal: Nexus.AI -1.9 Dahrk.\nFor Flash, Lyte and Neodela, type "exit".', 'System');
      case 'usage': case 'limits': { const n = leftToday(); return res(n === Infinity ? 'No daily limit for you (Apoji Team).' : n == null ? 'Send a message and the count shows up top.' : `${n} free answer${n === 1 ? '' : 's'} left today (shared with the rest of Test Run). Resets at midnight UTC.`, 'System'); }
      case 'exit': case 'logout': case 'quit': return close();
      case 'decide': { const o = arg.split(/\s*(?:\/|\bor\b|,)\s*/i).filter(Boolean); return o.length >= 2 ? res(`I've decided: ${o[Math.floor(Math.random() * o.length)]}`, 'Decision') : err('Usage: decide pizza / tacos'); }
      case 'calc': try { return res(`${arg} = ${calc(arg)}`, 'Calculator'); } catch (e) { return err(e.message); }
      case 'joke': if (!arg) return ask('Tell me a short, clean joke.', 'Humor'); break;
      case 'quote': if (!arg) return ask('Give me one short inspirational quote with who said it.', 'Inspiration'); break;
    }
    if (/^(theme|profile|remember|recall|graph|upload|tutorial|alias|shortcut|schedule|todo|export|encrypt|20q|story|metrics|debug)\b/.test(lc)) return res('That module was decommissioned with the 2025 terminal. Nexus \'28 does it better: type "exit".', 'System');
    return ask(c);
  }

  // ---------- open / close
  function build() {
    el = document.createElement('div'); el.className = 'dk'; el.hidden = true;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Nexus.AI -1.9 Dahrk terminal');
    el.innerHTML = `<div class="dk-header"><div class="dk-logo">Nexus.AI -1.9 Dahrk</div><div class="dk-version"><span>Quantum-Powered by Lentintity</span><small id="dkLeft"></small><button class="dk-x" id="dkX" title="Exit (Esc)" aria-label="Exit">✕</button></div></div>
      <div class="dk-output" id="dkOut" role="log" aria-live="polite"></div>
      <div class="input-line"><label class="prompt" for="dkIn" id="dkP"></label><input class="dk-input" id="dkIn" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" maxlength="4000"><div class="dk-loading" id="dkLoad" hidden></div></div>`;
    document.body.appendChild(el);
    out = el.querySelector('#dkOut'); input = el.querySelector('#dkIn'); load = el.querySelector('#dkLoad'); left = el.querySelector('#dkLeft');
    el.querySelector('#dkX').onclick = close;
    el.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); if (busy) busy.abort(); else close(); }
      else if (e.target === input && e.key === 'Enter' && !e.isComposing) { e.preventDefault(); const v = input.value; input.value = ''; run(v); }
      else if (e.target === input && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && cmds.length) {
        e.preventDefault(); ci = e.key === 'ArrowUp' ? (ci === -1 ? cmds.length - 1 : Math.max(0, ci - 1)) : (ci === -1 ? -1 : ci + 1);
        if (ci >= cmds.length) ci = -1; input.value = ci === -1 ? '' : cmds[ci];
      } else if (e.key === 'Tab') { e.preventDefault(); input.focus(); }
    });
    out.addEventListener('click', () => { if (!getSelection().toString()) input.focus(); });
  }
  async function open() {
    if (!el) build();
    el.querySelector('#dkP').textContent = `${who()}@nexus:~$`;
    if (!saved) saved = { title: document.title, icon: document.querySelector('link[rel="icon"]')?.href };
    document.title = 'Nexus.AI -1.9 Dahrk | Quantum Terminal'; document.querySelector('link[rel="icon"]')?.setAttribute('href', 'dahrk.png');
    el.hidden = false; document.body.style.overflow = 'hidden'; input.focus(); paintLeft();
    if (opened) return; opened = true;
    for (const t of ['[SYSTEM] Initializing quantum terminal interface...', '[SYSTEM] Connecting to Lentintity supercomputer...', '[SYSTEM] Establishing QNCN (Quantum Nexus Computing Network)...']) { sys(t); await wait(420); }
    const d = down();
    if (d) { err(d); sys('[SYSTEM] QNCN offline. Commands still work; answers are paused.'); }
    else res(`Quantum initialization complete. Welcome, ${who()}. Type "help" for commands.`, 'System');
  }
  function close() { if (!el) return; if (busy) busy.abort(); el.hidden = true; document.body.style.overflow = ''; if (saved) { document.title = saved.title; if (saved.icon) document.querySelector('link[rel="icon"]')?.setAttribute('href', saved.icon); saved = null; } document.getElementById('input')?.focus(); }

  // ---------- the ways in: type "dahrk", or tap the brand 5 times
  const X = window.TRX || (window.TRX = {});
  const prev = X.intercept;
  X.intercept = async (raw, pics) => { if (TRIGGER.test(String(raw).trim()) && !pics?.length) { open(); return true; } return prev ? prev(raw, pics) : false; };
  let taps = [];
  document.querySelector('#main .brand')?.addEventListener('click', () => { const now = Date.now(); taps = [...taps.filter(t => now - t < 2500), now]; if (taps.length >= 5) { taps = []; open(); } });
  window.TRDahrk = { open, close, run };
})();
