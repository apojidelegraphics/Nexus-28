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

  // The 2025 site as people saw it: styles.css, then script.js's enhancedCSS on top (800px column, 14px text, the
  // 🎨 🕒 📁 🎤 buttons, the clock), then the "dark" theme setTheme() applied on every visit. Scoped to .dk because Test
  // Run already has its own #input, #header…
  const THEMES = { dark: { '--primary': '#00ff88', '--accent': '#00ccff', '--background': '#1a1a1a', '--text': '#ffffff', '--secondary': '#666666', '--error': '#ff4444' },
    light: { '--primary': '#0066cc', '--accent': '#ff6600', '--background': '#ffffff', '--text': '#333333', '--secondary': '#999999', '--error': '#cc0000' } };
  const css = `.dk{position:fixed;inset:0;z-index:9000;overflow:hidden;padding:10px;background-color:var(--background);color:var(--text);font-family:'Courier New',monospace;font-size:16px;line-height:1.5;text-align:left}
  .dk *{margin:0;padding:0;box-sizing:border-box}.dk[hidden]{display:none}
  .dk .dk-terminal{display:flex;flex-direction:column;height:100%;width:100%;max-width:800px;margin:0 auto;padding:20px;font-size:14px;background-color:var(--background)}
  .dk .dk-clock{float:right;color:var(--secondary);margin:5px}
  .dk .dk-header{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;padding-bottom:10px;border-bottom:1px solid var(--secondary)}
  .dk .dk-logo{color:var(--primary);font-weight:bold;font-size:1.2em}
  .dk .dk-version{color:var(--secondary);font-size:.9em;text-align:right}
  .dk .dk-x{background:transparent;border:none;color:var(--secondary);font:inherit;cursor:pointer;padding:0 0 0 10px}.dk .dk-x:hover,.dk .dk-x:focus-visible{color:var(--accent);outline:none}
  .dk .dk-output{flex-grow:1;overflow-y:auto;margin-bottom:10px;padding:10px;background-color:rgba(0,0,0,.3)}
  .dk .prompt{color:var(--accent);margin-right:10px;white-space:nowrap}
  .dk .input-line{display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin-bottom:5px}
  .dk .dk-input{flex:1;min-width:200px;background-color:transparent;border:none;border-bottom:1px solid var(--secondary);color:var(--text);font-family:'Courier New',monospace;padding:5px;outline:none;font-size:14px}
  .dk .dk-input:focus{border-bottom-color:var(--accent)}
  .dk .dk-btn{background:transparent;border:none;cursor:pointer;font-size:1.2em;margin-right:5px;padding:5px}.dk .dk-btn:disabled{cursor:default;opacity:.5}
  .dk .dk-btn.recording{animation:dkpulse 1s infinite;color:var(--error)}@keyframes dkpulse{0%{opacity:1}50%{opacity:.5}100%{opacity:1}}
  .dk .command{color:var(--primary);margin-bottom:5px}
  .dk .response{margin-bottom:10px;white-space:pre-wrap;word-break:break-word}
  .dk .system-message{color:var(--secondary);font-style:italic}
  .dk .error{color:var(--error)}
  .dk .feature-tag{display:inline-block;background:rgba(0,255,136,.2);color:var(--accent);padding:2px 6px;border-radius:3px;font-size:.8em;margin-left:10px;vertical-align:middle}
  .dk .dk-loading{color:var(--secondary);margin-left:10px}.dk .dk-loading[hidden]{display:none}
  .dk .dk-loading:after{content:'...';animation:dkdots 1.5s steps(5,end) infinite}
  @keyframes dkdots{0%,20%{content:'.'}40%{content:'..'}60%,100%{content:'...'}}
  .dk ::-webkit-scrollbar{width:8px}.dk ::-webkit-scrollbar-track{background:rgba(0,0,0,.1)}.dk ::-webkit-scrollbar-thumb{background:var(--secondary);border-radius:4px}.dk ::-webkit-scrollbar-thumb:hover{background:var(--primary)}
  .dk .response-container{position:relative;margin-bottom:15px;padding-right:30px}
  .dk .copy-btn{position:absolute;right:0;top:0;background:transparent;border:none;color:var(--accent);cursor:pointer;font-size:1em;padding:0 5px;opacity:.5;transition:opacity .2s}
  .dk .copy-btn:hover,.dk .copy-btn:focus-visible{opacity:1;outline:none}
  @media (prefers-reduced-motion:reduce){.dk .dk-loading:after,.dk .dk-btn.recording{animation:none}}
  @media (max-width:600px){.dk{padding:max(10px,env(safe-area-inset-top)) 10px max(10px,env(safe-area-inset-bottom))}.dk .dk-terminal{font-size:12px;padding:12px}.dk .dk-input{font-size:12px;min-width:100%}.dk .dk-btn{font-size:1em;padding:3px}}`;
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
  function paintLeft() { const n = leftToday(); left.textContent = n === Infinity ? '' : n == null ? '' : ` · ${n} left today`; }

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
    ['joke', 'Tell a joke'], ['quote', 'An inspirational quote'], ['decide a / b', 'Pick one for you'], ['calc 2*(3+4)', 'Calculator'], ['theme dark|light', 'Switch theme'], ['exit', 'Back to Nexus \'28'], ['(anything else)', 'Ask Dahrk']];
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
      case 'help': return res('Available commands:\n' + HELP.map(([k, d]) => `  ${k.padEnd(18)} ${d}`).join('\n'), 'System');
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
    if (w.toLowerCase() === 'theme') { const t = rest[0]?.toLowerCase(); return THEMES[t] ? setTheme(t) : err('Available themes: dark, light'); }
    if (/^(profile|remember|recall|graph|upload|tutorial|alias|shortcut|schedule|todo|export|encrypt|20q|story|metrics|debug)\b/.test(lc)) return res('That module was decommissioned with the 2025 terminal. Nexus \'28 does it better: type "exit".', 'System');
    return ask(c);
  }

  // ---------- open / close
  function build() {
    el = document.createElement('div'); el.className = 'dk'; el.hidden = true;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Nexus.AI -1.9 Dahrk terminal');
    el.innerHTML = `<div class="dk-terminal"><span class="dk-clock" id="dkClock"></span>
      <div class="dk-header"><div class="dk-logo">Nexus.AI -1.9 Dahrk</div><div class="dk-version">Quantum-Powered by Lentintity<small id="dkLeft"></small><button class="dk-x" id="dkX" title="Exit (Esc)" aria-label="Exit">✕</button></div></div>
      <div class="dk-output" id="dkOut" role="log" aria-live="polite"></div>
      <div class="input-line"><button class="dk-btn" data-dk="theme" title="Switch theme">🎨</button><button class="dk-btn" data-dk="history" title="View history">🕒</button><button class="dk-btn" data-dk="upload" title="Upload file">📁</button><button class="dk-btn" data-dk="voice" title="Voice">🎤</button>
        <label class="prompt" for="dkIn" id="dkP"></label><input class="dk-input" id="dkIn" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" maxlength="4000"><div class="dk-loading" id="dkLoad" hidden></div></div>
      <input type="file" id="dkFile" accept=".txt,.md,text/*" hidden></div>`;
    document.body.appendChild(el);
    out = el.querySelector('#dkOut'); input = el.querySelector('#dkIn'); load = el.querySelector('#dkLoad'); left = el.querySelector('#dkLeft');
    el.querySelector('#dkX').onclick = close;
    el.querySelector('.input-line').addEventListener('click', e => { const b = e.target.closest('[data-dk]'); if (b) BTN[b.dataset.dk](b); });
    el.querySelector('#dkFile').onchange = e => upload(e.target.files[0]);
    if (!SR) { const v = el.querySelector('[data-dk="voice"]'); v.disabled = true; v.title = 'Voice not supported in your browser'; }
    setTheme(T.store.get('dahrkTheme', 'dark'), false);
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
  // ---------- the 🎨 🕒 📁 🎤 buttons and the clock
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null, clockT = null;
  function setTheme(name, say = true) {
    const th = THEMES[name] || THEMES.dark; Object.entries(th).forEach(([k, v]) => el.style.setProperty(k, v));
    T.store.set('dahrkTheme', THEMES[name] ? name : 'dark'); if (say) sys(`[SYSTEM] Theme switched to ${THEMES[name] ? name : 'dark'}`);
  }
  async function upload(file) {
    if (!file) return;
    if (!(/^text\//.test(file.type) || /\.(txt|md)$/i.test(file.name))) return err('Only text files are currently supported');
    const text = (await file.text()).slice(0, 5000);
    add('command', `<span class="prompt">${esc(who())}@nexus:~$</span> [Uploaded ${esc(file.name)}]`);
    ask('Analyze this document:\n\n' + text, 'Knowledge');
  }
  const BTN = {
    theme: () => setTheme(T.store.get('dahrkTheme', 'dark') === 'dark' ? 'light' : 'dark'),
    history: () => res(hist.length ? 'Conversation history:\n' + hist.map((m, i) => `${i + 1}. ${m.role === 'user' ? 'You' : 'Nexus'}: ${m.content.slice(0, 50)}...`).join('\n') : 'Conversation history: (empty)', 'Memory'),
    upload: () => { const f = el.querySelector('#dkFile'); f.value = ''; f.click(); },
    voice: b => {
      if (!SR) return;
      if (rec) { rec.stop(); return; }
      rec = new SR(); rec.lang = 'en-US'; rec.interimResults = false; rec.continuous = false;
      rec.onresult = e => { const t = e.results[0][0].transcript; run(t); };
      rec.onerror = e => { if (e.error !== 'aborted') err(`Voice input error: ${e.error}`); };
      rec.onend = () => { rec = null; b.classList.remove('recording'); };
      b.classList.add('recording'); sys('[SYSTEM] Listening... (press again to stop)'); rec.start();
    }
  };
  const tick = () => { const c = el?.querySelector('#dkClock'); if (c) c.textContent = new Date().toLocaleTimeString(); };

  async function open() {
    if (!el) build();
    el.querySelector('#dkP').textContent = `${who()}@nexus:~$`;
    if (!saved) saved = { title: document.title, icon: document.querySelector('link[rel="icon"]')?.href };
    document.title = 'Nexus.AI -1.9 Dahrk | Quantum Terminal'; document.querySelector('link[rel="icon"]')?.setAttribute('href', 'dahrk.png');
    el.hidden = false; document.body.style.overflow = 'hidden'; input.focus(); paintLeft(); tick(); clearInterval(clockT); clockT = setInterval(tick, 1000);
    if (opened) return; opened = true;
    for (const t of ['[SYSTEM] Initializing quantum terminal interface...', '[SYSTEM] Connecting to Lentintity supercomputer...', '[SYSTEM] Establishing QNCN (Quantum Nexus Computing Network)...']) { sys(t); await wait(420); }
    const d = down();
    if (d) { err(d); sys('[SYSTEM] QNCN offline. Commands still work; answers are paused.'); }
    else if (T.store.get('dahrkSeen', false)) { sys('[SYSTEM] Session restored from local storage'); res(`Welcome back, ${who()}. How may I assist you today?`, 'System'); setTheme(T.store.get('dahrkTheme', 'dark')); }
    else { sys('[SYSTEM] New session initialized'); res(`Quantum initialization complete. Welcome, ${who()}. Type "help" for commands.`, 'System'); }
    T.store.set('dahrkSeen', true);
  }
  function close() { if (!el) return; if (busy) busy.abort(); if (rec) rec.stop(); clearInterval(clockT); el.hidden = true; document.body.style.overflow = ''; if (saved) { document.title = saved.title; if (saved.icon) document.querySelector('link[rel="icon"]')?.setAttribute('href', saved.icon); saved = null; } document.getElementById('input')?.focus(); }

  // ---------- the ways in: type "dahrk", or tap the brand 5 times
  const X = window.TRX || (window.TRX = {});
  const prev = X.intercept;
  X.intercept = async (raw, pics) => { if (TRIGGER.test(String(raw).trim()) && !pics?.length) { open(); return true; } return prev ? prev(raw, pics) : false; };
  let taps = [];
  document.querySelector('#main .brand')?.addEventListener('click', () => { const now = Date.now(); taps = [...taps.filter(t => now - t < 2500), now]; if (taps.length >= 5) { taps = []; open(); } });
  window.TRDahrk = { open, close, run };
})();
