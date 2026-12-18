window.nxCopy = window.nxCopy || (t => Promise.resolve(window.nexus?.copyText ? window.nexus.copyText(t) : navigator.clipboard.writeText(t)));   // 3.13: copy that works in the app (and in N28C)
// Settings overlay for the chat HUD: Providers, Agents, Connectors, Voice, General, Activity.
// NexusSettings.mount(ctx) → { open(tab), close(), isOpen() }
(function () {
  function mount(ctx) {
    const $ = id => document.getElementById(id);
    const { api, boot, esc, providers } = ctx;
    { const bv = document.getElementById('brandVer'); if (bv) bv.textContent = 'v' + boot.version; }
    // v2.2 profile pictures (from your Nexus account)
    // v3.4: the Owner's picture wears a little crown
    const avatarHtml = (a, cls = '') => { const u = /^https:\/\//.test(a?.avatar || '') ? a.avatar.replace(/["'()\\]/g, '') : ''; const crown = a?.owner ? '<i class="av-crown" title="Owner">👑</i>' : ''; return u ? `<span class="avatar img ${cls}" style="background-image:url('${u}')">${crown}</span>` : `<span class="avatar ${cls}">${esc(((a?.username || a?.email || '?')[0] || '?').toUpperCase())}${crown}</span>`; };
    ctx.avatarHtml = avatarHtml;
    const catalog = ctx.catalog || [];
    const P = () => ctx.personas;
    const core = () => P().filter(p => !p.legacy), legacyList = () => P().filter(p => p.legacy);
    const modelCache = {};
    const TABS = ['account', 'subscription', 'personal', 'providers', 'personas', 'axiom', 'features', 'voice', 'knowledge', 'training', 'mac', 'permissions', 'connectors', 'phone', 'home', 'general', 'beta', 'activity', 'developers', 'terms'];   // v2.10: grouped sidebar
    let current = 'providers';

    function open(tab, anchor) {
      $('settings').hidden = false;
      if (tab === 'routines') { $('settings').hidden = true; return openRoutines(); }   // routines moved to their own panel (bottom bar)
      { const ax = document.querySelector('#tabs [data-tab="axiom"]'); if (ax) ax.hidden = !(ctx.personas || []).some(p => p.apex); if (ax?.hidden && (tab === 'axiom' || current === 'axiom')) { tab = 'providers'; current = 'providers'; } }
      if (tab === 'skins') { shopKind = 'skin'; tab = 'shop'; anchor = null; }   // 4.8.2: orb style + skins
      if (tab === 'themes' || (tab === 'general' && anchor === 'themeEditor')) { window._teOpen = anchor === 'themeEditor'; shopKind = 'theme'; tab = 'shop'; anchor = null; }   // 4.0.6: themes moved to the shop
      const jump = ACC_ALIAS[tab]; if (jump) tab = 'account';   // 4.0.1: Profile & Cirkts and Stats are sections of the account page now
      switchTab(TABS.includes(tab) ? tab : current);
      if (jump) setTimeout(() => accJumpTo(jump), 260);
      if (current === 'general') { paintA11y(); paintJarvis(); }
      // The Beta tab is for testers and admins; everyone else signs up from Account.
      api.flags.state().then(f => { const btn = document.querySelector('#tabs [data-tab="beta"]'); if (btn) btn.hidden = f.realChannel === 'stable' && !f.trainingNeeded; if (btn?.hidden && current === 'beta') switchTab('account'); });
      if (anchor) setTimeout(() => { const el = $(anchor + 'Card'); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1400); (el.querySelector('textarea') || el.querySelector('input'))?.focus(); } }, 60);
    }
    function close() { $('settings').hidden = true; if (typeof endPreview === 'function') endPreview(); ctx.onAgentChange(); }
    const ACC_ALIAS = { profile: 'pfMain', stats: 'tab-stats', shop: 'pfShop' };
    // 4.0.7: while a jump is scrolling, the scroll handler leaves the bar alone (it used to light every section it passed,
    // so Cirkts shop and Stats flickered back and forth)
    let accJumping = null, accJumpT = 0;
    function accJumpTo(id) {
      const el = $(id); if (!el) return;
      accJumping = id; clearTimeout(accJumpT); accJumpT = setTimeout(() => { accJumping = null; }, 1200);
      document.querySelectorAll('#accJump button').forEach(b => b.classList.toggle('on', b.dataset.jump === id));
      el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
    function switchTab(name) {
      const jump = ACC_ALIAS[name]; if (jump) { name = 'account'; setTimeout(() => accJumpTo(jump), 260); }
      current = name;
      document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
      // Keep the active tab in view (the bar scrolls sideways).
      const tb = $('tabs'), btn = tb.querySelector(`[data-tab="${name}"]`);
      if (btn) { const l = btn.offsetLeft - tb.offsetLeft, r = l + btn.offsetWidth; const to = l < tb.scrollLeft ? Math.max(0, l - 12) : r > tb.scrollLeft + tb.clientWidth ? r - tb.clientWidth + 12 : null; if (to !== null) tb.scrollTo({ left: to, behavior: 'instant' }); }   // instant: smooth scrolling stalls in a background window
      TABS.forEach(t => $('tab-' + t).hidden = t !== name);
      ({ permissions: renderPermissions, account: renderAccount, providers: renderProviders, axiom: renderAxiom, personas: renderAgents, personal: renderPersonal, connectors: renderConnectors, voice: renderVoice, knowledge: renderKnowledge, training: renderTraining, terms: renderTerms, subscription: renderSubscription, mac: renderMac, phone: renderPhone, home: () => window.NexusHome?.render($('tab-home')), features: renderFeatures, beta: renderBeta, general: fillGeneral, activity: renderActivity, developers: renderDevelopers })[name]();
    }
    $('tabs').addEventListener('click', e => { const h = e.target.closest('[data-hit]'); if (h) return goHit(h.dataset.hit, h.dataset.q); const b = e.target.closest('button[data-tab]'); if (b) switchTab(b.dataset.tab); });
    // ---------- v3.4 searchable settings: every setting has a few words to find it by; picking one opens its tab and
    // highlights it. Tabs that are already open are searched too, so anything you can see can be found.
    const FIND = [
      ['home', 'Home Server', 'home server nas pair code devices household'], ['home', 'Shared models', 'shared local models ollama lm studio home server'], ['home', 'Always-on agents', 'always on agents schedule webhook folder background'],
      ['home', 'Backups', 'backup backups restore dropbox icloud google drive encrypted password'], ['home', 'Family hub', 'family hub kids parent controls chores lists calendar screen tablet'],
      ['home', 'Home Supabase', 'home supabase own project database sql sync'], ['home', 'Smart home', 'smart home home assistant lights locks garage thermostat'],
      ['account', 'Profile & Cirkts', 'profile cirkts points shop frame theme font color banner bio buy'], ['account', 'Cirkts shop', 'shop buy frames themes fonts colors banners skins'], ['account', 'Apoji account', 'apoji account aargon3 link code'],
      ['account', 'Nexus account', 'sign in sign out log in email password username'], ['account', 'Profile picture', 'avatar photo pfp picture'],
      ['account', 'Request access', 'axiom features beta request'], ['account', 'Redeem an order', 'mexel aargon3 order redeem unredeem system config'],
      ['account', 'Beta tester sign-up', 'beta tester early'], ['account', 'Delete account', 'delete remove account'],
      ['personal', 'Nickname', 'name what to call me greeting'], ['personal', 'Memory', 'remember memories forget personal'], ['personal', 'Highlight orb', 'selection highlight orb selected text'],
      ['personal', 'Auto-sorted Spaces', 'spaces sort folders'], ['personal', 'Weekly recap', 'recap sunday summary'],
      ['account', 'Points and streak', 'points streak score'], ['account', 'Achievements', 'badges achievements'], ['account', 'Orb skins', 'orb skin hologram crucible overlord unlock'],
      ['account', 'Daily challenge', 'challenge daily'], ['account', 'Nexus Wrapped', 'wrapped year review'],
      ['providers', 'API keys', 'key api openai claude anthropic gemini deepseek openrouter groq mistral xai perplexity'], ['providers', 'Free Nexus key', 'free key limits usage'],
      ['providers', 'Local models', 'ollama lm studio local offline apple foundation on-device'], ['providers', 'Faster local models', 'short prompt local lm studio slow llama.cpp'], ['providers', 'Hermes Agent', 'hermes nous agent'], ['connectors', 'Obsidian', 'obsidian vault notes markdown'], ['connectors', 'Safari', 'safari extension browser'], ['permissions', 'Always On', 'always on auto approve allow popups yes to everything undo'], ['providers', 'Offline mode', 'offline internet local fallback'], ['providers', 'Model for each agent', 'model provider binding agent'],
      ['personas', 'Agents', 'agents flash lyte neodela paragon classic models'], ['personas', 'Agent Builder', 'custom agent builder make share code'],
      ['features', '@Features', 'features seek cognition magyk studymode'], ['features', 'Agent handoff', 'handoff hand off'], ['features', 'Huddle and debate', 'huddle debate group'], ['features', 'Custom @features', 'custom feature instruction'],
      ['voice', 'Voices', 'voice read aloud speak tts elevenlabs openai siri'], ['voice', '"Hey Nexus"', 'wake word hey nexus listen'], ['voice', 'Speech recognition', 'dictation speech to text stt microphone talk'], ['voice', 'Conversation mode', 'conversation hands-free talk barge'],
      ['mac', 'Explain this', 'explain selected text hotkey accessibility'], ['mac', 'Clipboard history', 'clipboard copy paste history'], ['mac', 'App actions', 'open apps shortcuts volume dark mode timer music'],
      ['mac', 'File finder', 'files find search documents'], ['mac', 'Watch a window', 'watch window monitor'],
      ['permissions', window.nexusPlatform?.win ? 'Windows permissions' : 'macOS permissions', 'permission accessibility screen recording microphone calendar reminders automation notifications privacy'],
      ['connectors', 'Connectors (MCP)', 'mcp connectors slack brave stripe google maps fetch server'], ['connectors', 'Spotify', 'spotify music songs playlist play'], ['connectors', 'Apple Music', 'apple music itunes songs library play media'], ['general', 'Usage replays', 'usage replays analytics privacy anonymous tracking'], ['connectors', 'Now playing', 'now playing media music pause skip controls'], ['voice', 'Wake word', 'hey nexus wake word just nexus'], ['connectors', 'Web search', 'web search tavily brave duckduckgo'],
      ['phone', 'N28C phone app', 'phone n28c companion qr iphone android'], ['phone', 'Phone notifications', 'push notifications phone study reminder streak'],
      ['phone', 'Keep this Mac awake', 'awake sleep caffeinate battery plugged'], ['phone', 'Screen dimming', 'dim dimming brightness screen display dark'], ['phone', 'Lid-closed mode', 'lid closed clamshell'],
      ['phone', 'Direct connection', 'tailscale direct'], ['phone', 'What your phone gets', 'sent data privacy sync phone gets'],
      ['themes', 'App themes & see-through window', 'theme colors dark light custom accent see-through see through transparent clear glass frosted blur editor'], ['general', 'Keyboard shortcuts', 'hotkey shortcut keys quick ask quick chat'], ['general', 'Feedback', 'feedback bug report idea github email'],
      ['general', 'Updates', 'update version release'], ['general', 'Crash reports', 'crash report error bug send apoji team privacy'],
      ['@tasks', 'Agent Tasks and Hand-off Delegation', 'agent tasks task window timer hand-off handoff delegation auto'], ['@hacker', 'Nexus Terminal', 'terminal hacker typer hack ports matrix geek'], ['general', 'Pause / resume Nexus talking', 'pause resume stop talking speaking speech voice hotkey shut up quiet'], ['@command', 'Command Center (fullscreen)', 'command center centre fullscreen full screen jarvis hud mission display orb panels dashboard'],
      ['skins', 'Orb style (Detailed or Classic) and signature orbs', 'orb style detailed classic simple rings particles signature agent orb skin look'], ['general', 'Command Center', 'command center fullscreen jarvis boot sound ambient scan layout panels display screen see-through'], ['@news', 'Apoji News', 'news apoji articles follow saved stories updates gladius'],
      ['activity', 'Activity log', 'activity log history'], ['activity', 'Rollback', 'undo rollback revert'],
      ['axiom', 'Axiom', 'axiom apex kits dossier threat briefing operations sentinel'],
      ['training', 'Help train Nexus', 'training data share chats consent model learn'], ['training', 'Your own rules', 'rules instructions always never custom preferences how to answer'],
      ['training', 'What Nexus learned', 'lessons learned training news'], ['knowledge', 'Knowledge Base', 'knowledge base about me facts notes links my info'], ['knowledge', 'Everything you contributed', 'contributed contributions examples shared good bad rated lessons'], ['knowledge', 'Teach Nexus', 'teach fact correction'], ['voice', 'Speech minutes left', 'speech minutes dictation allowance limit nexus speech'],
      ['developers', 'Developers: Ask Nexus for your site', 'developers embed website chat box button widget api snippet code site'],
      ['terms', 'Terms & Conditions', 'terms conditions legal privacy rules agreement policy'],
      ['subscription', 'Subscription', 'subscription plan order renew renews billing seats people members invite family team pro max paragon key pricing'],
      ['subscription', 'People in your plan', 'invite add people members seats share plan remove'], ['subscription', 'Paragon on the Nexus key', 'paragon axiom premium key tasks a day pro max'], ['subscription', 'Where your data lives', 'local connection data folder storage move documents hls private']
    ];
    const ACTIONS = { '@tasks': () => api.agentTasks?.open(), '@hacker': () => api.hacker?.open(), '@command': () => api.command?.open(), '@news': () => document.querySelector('[data-act="news"]')?.click() };   // 4.7.0: things that open their own window
    const TAB_NAME = t => ACTIONS[t] ? 'Opens its own window' : t === 'skins' ? 'Cirkts shop · Orb skins' : document.querySelector(`#tabs [data-tab="${t}"]`)?.textContent.trim() || t;
    function searchSettings(q) {
      const words = q.toLowerCase().split(/\s+/).filter(Boolean), hits = [], seen = new Set();
      const ok = t => !!ACTIONS[t] || !document.querySelector(`#tabs [data-tab="${t}"]`)?.hidden;
      for (const [tab, label, kw] of FIND) { const hay = (label + ' ' + kw + ' ' + TAB_NAME(tab)).toLowerCase(); if (ok(tab) && words.every(w => hay.includes(w))) { hits.push([tab, label]); seen.add(tab + label); } }
      for (const t of TABS) {                                         // plus card titles in tabs that are already drawn
        if (!ok(t)) continue;
        $('tab-' + t)?.querySelectorAll('.card-head b, label.check b').forEach(b => { const txt = b.textContent.trim(); if (txt && !seen.has(t + txt) && words.every(w => txt.toLowerCase().includes(w))) { hits.push([t, txt]); seen.add(t + txt); } });
      }
      return hits.slice(0, 14);
    }
    function paintHits() {
      const q = $('setSearch').value.trim(), box = $('setHits');
      $('tabs').classList.toggle('searching', !!q);
      box.hidden = !q;
      if (!q) return;
      const hits = searchSettings(q);
      box.innerHTML = hits.length ? hits.map(([t, l]) => `<button class="set-hit" data-hit="${esc(t)}" data-q="${esc(l)}"><b>${esc(l)}</b><small>${esc(TAB_NAME(t))}</small></button>`).join('') : '<div class="note" style="padding:6px 8px">Nothing matches. Try another word.</div>';
    }
    function goHit(tab, label) {
      if (ACTIONS[tab]) { close(); return ACTIONS[tab](); }
      switchTab(tab);
      const find = (n = 0) => {
        const els = [...$('tab-' + tab).querySelectorAll('.card-head b, label.check b, .card b')];
        const words = label.toLowerCase().replace(/[^a-z0-9@ ]/g, ' ').split(/\s+/).filter(w => w.length > 2);
        const el = els.find(b => b.textContent.trim().toLowerCase() === label.toLowerCase()) || els.find(b => words.length && words.every(w => b.textContent.toLowerCase().includes(w))) || els.find(b => words.some(w => b.textContent.toLowerCase().includes(w)));
        if (!el && n < 8) return setTimeout(() => find(n + 1), 150);   // the tab may still be drawing
        const card = el?.closest('.card') || el; if (!card) return;
        card.scrollIntoView({ block: 'center', behavior: 'smooth' }); card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash');
      };
      setTimeout(find, 120);
    }
    $('setSearch').addEventListener('input', paintHits);
    $('tabs').addEventListener('click', e => { if (e.target.closest('[data-tab]') && $('setSearch').value) { $('setSearch').value = ''; paintHits(); } });
    $('setSearch').addEventListener('keydown', e => { if (e.key === 'Enter') { const h = $('setHits').querySelector('[data-hit]'); if (h) goHit(h.dataset.hit, h.dataset.q); } if (e.key === 'Escape' && $('setSearch').value) { e.stopPropagation(); $('setSearch').value = ''; paintHits(); } });
    document.addEventListener('keydown', e => { if (!$('settings').hidden && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); $('setSearch').focus(); $('setSearch').select(); } });
    // ---------- v2.10 Permissions: every macOS permission Nexus uses, in one place
    const PST = { granted: ['ok', 'ALLOWED'], denied: ['err', 'OFF'], restricted: ['err', 'BLOCKED'], unknown: ['', 'NOT ASKED YET'], partial: ['', 'ADD-ONLY'], 'per-app': ['', 'PER APP'], 'see-settings': ['', 'CHECK SETTINGS'] };
    async function renderPermissions() {
      const st = await api.perms.state();
      if (current !== 'permissions') return;
      const icons = { accessibility: '♿', microphone: '🎙', speech: '🗣', screen: '🖥', calendar: '📅', reminders: '☑', automation: '⚙', notifications: '🔔' };
      $('tab-permissions').innerHTML = n485AlwaysOnCard() + `<div class="card"><div class="card-head"><b>🔐 macOS permissions</b><span class="badge ${st.list.filter(p => p.status === 'denied').length ? 'err' : 'ok'}">${st.list.filter(p => p.status === 'granted').length} ALLOWED</span></div>
        <div class="note">Everything Nexus can ask macOS for, and what it's used for. <b>Ask now</b> shows macOS's prompt; <b>Open</b> jumps to the right page of System Settings. Nexus works without any of these; each one only turns on the features listed.${st.helper ? '' : ' (Speech, Calendars and Reminders show their status once the NexusCore helper is updated.)'}</div></div>
        ${st.list.map(p => { const [cls, label] = PST[p.status] || PST.unknown; return `<div class="card perm-row"><div class="card-head"><b>${icons[p.id] || '•'} ${esc(p.name)}</b><span class="badge ${cls}">${label}</span></div>
          <div class="note">${esc(p.why)}</div><div class="row">${st.win && p.id === 'notifications' ? `<button class="ghost-btn primary" data-pask="notifications">Send a test</button>` : p.status !== 'granted' && p.id !== 'notifications' && !st.win ? `<button class="ghost-btn primary" data-pask="${p.id}">Ask now</button>` : ''}<button class="ghost-btn" data-popen="${p.id}">Open System Settings</button></div></div>`; }).join('')}
        <div class="row"><button class="ghost-btn" id="permRefresh">↻ Check again</button><span class="note">macOS sometimes needs Nexus to restart after you allow Accessibility or Screen Recording.</span></div>`;
    }
    $('tab-permissions').addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.popen) return api.perms.open(b.dataset.popen);
      if (b.dataset.pask) { b.disabled = true; b.textContent = 'Asking…'; await api.perms.ask(b.dataset.pask); return renderPermissions(); }
      if (b.id === 'permRefresh') renderPermissions();
    });
    window.addEventListener('focus', () => { if (!$('settings').hidden && current === 'permissions') renderPermissions(); });
    $('btnCloseSettings').addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); close(); });
    // 4.6.0: while Settings is open the top bar underneath steps aside (drag regions, and clicks on the Hide button)
    new MutationObserver(() => document.getElementById('shell')?.classList.toggle('settings-open', !$('settings').hidden)).observe($('settings'), { attributes: true, attributeFilter: ['hidden'] });

    // 4.7.0: crash reports on/off (Settings → General)
    // 4.8.0 Orb style, signature orbs and the Command Center
    function paintJarvis() {
      const st = ctx.settings || {}, c = st.command || {};
      if ($('ccStyle')) $('ccStyle').value = c.style === 'glass' ? 'glass' : 'solid';
      document.querySelectorAll('[data-cc]').forEach(el => { el.checked = c[el.dataset.cc] !== false; });
      if ($('ccAmbientMin')) $('ccAmbientMin').value = String(c.ambientMin || 3);
      if ($('ccVolume')) $('ccVolume').value = String(c.volume ?? 40);
      if ($('ccDisplay')) api.command?.displays().then(ds => {
        $('ccDisplay').innerHTML = '<option value="primary">Main screen</option><option value="cursor">Where my mouse is</option>' + ds.map(d => `<option value="${d.id}">${String(d.name).replace(/[<>&"]/g, '')} (${d.w}×${d.h})</option>`).join('');
        $('ccDisplay').value = c.display || 'primary'; }).catch(() => {});
    }
    const saveCc = patch => save({ command: { ...(ctx.settings.command || {}), ...patch } });
    // 4.8.2: the Orb box lives in the Cirkts shop's orb skins now (drawn with the shop, so these listen on the document)
    document.addEventListener('change', async e => {
      if (e.target.name === 'orbStyle') { await save({ orbStyle: e.target.value }); ctx.onAgentChange?.(); }
      else if (e.target.id === 'sigOrbs') { await save({ signatureOrbs: e.target.checked }); ctx.onAgentChange?.(); }
    });
    $('ccStyle')?.addEventListener('change', e => saveCc({ style: e.target.value }));
    $('ccDisplay')?.addEventListener('change', e => saveCc({ display: e.target.value }));
    $('ccAmbientMin')?.addEventListener('change', e => saveCc({ ambientMin: +e.target.value }));
    $('ccVolume')?.addEventListener('change', e => saveCc({ volume: +e.target.value }));
    document.querySelectorAll('[data-cc]').forEach(el => el.addEventListener('change', () => saveCc({ [el.dataset.cc]: el.checked })));
    $('ccOpen')?.addEventListener('click', () => api.command.open());
    $('ccReset')?.addEventListener('click', () => api.command.layout([]));
    paintJarvis();
    const paintCrash = () => { if ($('crashOn')) $('crashOn').checked = ctx.settings?.crashReports !== false; };
    new MutationObserver(() => { if (!$('settings').hidden) paintCrash(); }).observe($('settings'), { attributes: true, attributeFilter: ['hidden'] });
    $('crashOn')?.addEventListener('change', e => save({ crashReports: e.target.checked }));

    // ---------- shared key row
    function keyRowHtml(id, placeholder) {
      const set = ctx.keys[id];
      return `<div class="row">
        <input type="password" placeholder="${set ? '•••••••• (stored in Keychain)' : esc(placeholder || 'Paste API key')}" data-key="${id}">
        <button class="ghost-btn" data-savekey="${id}">Save</button>
        ${set ? `<button class="ghost-btn" data-clearkey="${id}">Remove</button>` : ''}
      </div>`;
    }
    async function handleKeyButtons(t, rerender) {
      if (t.dataset.savekey) {
        const id = t.dataset.savekey, v = document.querySelector(`[data-key="${id}"]`).value;
        if (!v.trim()) return true;
        ctx.keys = await api.setKey(id, v); delete modelCache[id]; rerender();
        return true;
      }
      if (t.dataset.clearkey) { ctx.keys = await api.setKey(t.dataset.clearkey, ''); rerender(); return true; }
      return false;
    }
    async function save(patch) { const r = await api.setSettings(patch); ctx.settings = r.settings; ctx.hotkeys = r.hotkeys; return r; }

    // ---------- Account + Nexus cloud
    function ago(ts) {
      if (!ts) return 'never';
      const s = Math.round((Date.now() - ts) / 1000);
      return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(ts).toLocaleDateString();
    }
    const unlockedNames = () => Object.entries(ctx.access || {}).filter(([, a]) => a.unlocked).map(([id]) => (P().find(p => p.id === id) || {}).handle || id);
    let acctMode = 'signin';   // signin | signup | reset
    let acctEdit = '';         // '' | username | email | password
    function msg(id, text, kind) { const el = $(id); if (el) { el.className = 'note ' + (kind || ''); el.textContent = text; } }
    // 4.0.1: the account page is one page: profile card + account + Cirkts shop + stats, then everything else
    let accSyncAt = 0;
    function renderAccount() { renderAccountCards(); renderProfile(); renderStats(); if (ctx.cloud?.account?.signedIn && Date.now() - accSyncAt > 30e3) { accSyncAt = Date.now(); api.cirkts.sync?.().catch?.(() => {}); } }
    $('accJump').addEventListener('click', e => { const b = e.target.closest('[data-jump]'); if (b) accJumpTo(b.dataset.jump); });
    $('tab-account').addEventListener('scrollend', () => { if (accJumping) { clearTimeout(accJumpT); accJumpT = setTimeout(() => { accJumping = null; }, 120); } });
    $('tab-account').addEventListener('scroll', () => {   // keep the right section lit while you scroll
      if (accJumping) return;
      const box = $('tab-account'), top = box.getBoundingClientRect().top + 70; let on = 'pfMain';
      if (box.scrollTop + box.clientHeight >= box.scrollHeight - 4) on = [...document.querySelectorAll('#accJump button')].pop()?.dataset.jump || on;   // at the bottom: the last section
      else for (const b of document.querySelectorAll('#accJump button')) { const el = $(b.dataset.jump); if (el && el.getBoundingClientRect().top <= top) on = b.dataset.jump; }
      document.querySelectorAll('#accJump button').forEach(b => b.classList.toggle('on', b.dataset.jump === on));
    }, { passive: true });
    function renderAccountCards() {
      const c = ctx.cloud, a = c.account;
      let accountCard, accountExtra = '';
      if (a.signedIn) {
        const field = (key, label, value, input) => `<div class="acct-field">
          <span class="af-label">${label}</span>
          ${acctEdit === key ? `<div class="row">${input}<button class="ghost-btn" data-save="${key}">Save</button><button class="ghost-btn" data-cancel>Cancel</button></div><span class="note" id="af-${key}"></span>`
            : `<span class="af-value">${value}</span><button class="link-btn" data-edit="${key}">Change</button>`}
        </div>`;
        const usage = (a.usage || []).map(u => `<span class="usage-pill">${esc(u.assistant)} · ${esc(String(u.count))} chats</span>`).join('');
        // v3.1: each order shows the system it came with, and can be un-redeemed
        const sysLine = s => [s?.os, s?.chip, s?.network, s?.service].filter(Boolean).join(' · ');
        const reds = (a.redemptions || []).map(r => `<div class="sync-row order-row"><span>Order <b class="mono">${esc(r.orderId)}</b></span><small>${esc(r.tier || 'redeemed')} · ${esc(new Date(r.at).toLocaleDateString())}${sysLine(r.system) ? ' · ' + esc(sysLine(r.system)) : ''}</small>
          <button class="link-btn danger" data-unredeem="${esc(r.orderId)}">Un-redeem</button></div>`).join('');
        accountCard = `
          <div class="pf-acct">
            <div class="card-head"><b>Account</b><span class="row" style="flex:none">${a.owner ? '<span class="badge owner">👑 OWNER</span>' : ''}${a.beta ? '<span class="badge ok">BETA</span>' : ''}${a.comped ? '<span class="badge ok">COMPED</span>' : ''}<span class="badge ok">SIGNED IN</span></span></div>
            ${a.moderation ? `<div class="note err">Account ${esc(a.moderation.status)}${a.moderation.reason ? ': ' + esc(a.moderation.reason) : ''}${a.moderation.suspended_until ? ' until ' + esc(new Date(a.moderation.suspended_until).toLocaleString()) : ''}</div>` : ''}
            ${field('username', 'Username', esc(a.username || '—'), `<input id="afUsername" value="${esc(a.username || '')}" placeholder="3–24 letters, numbers, _ . -">`)}
            ${field('email', 'Email', esc(a.email || ''), `<input id="afEmail" type="email" value="${esc(a.email || '')}">`)}
            ${field('password', 'Password', '••••••••', `<input id="afPassword" type="password" placeholder="New password (6+ characters)"><input id="afPassword2" type="password" placeholder="Repeat new password">`)}
            <div class="row" style="justify-content:flex-end;gap:8px"><span class="note" id="acNote" style="flex:1"></span><button class="ghost-btn" id="acRefresh">Refresh</button><button class="ghost-btn" id="acSignOut">Sign out</button></div>
          </div>`;
        accountExtra = `
          <div class="card">
            <div class="card-head"><b>Usage on web Nexus</b></div>
            ${usage ? `<div class="feat-list">${usage}</div>` : '<div class="note">No chats counted yet.</div>'}
            ${reds ? `<div class="card-head" style="margin-top:4px"><b>Redeemed orders</b></div><div class="sync-list">${reds}</div><span class="note" id="unredeemNote">Un-redeeming takes that order's unlimited models off this account. You (or anyone with the number) can redeem it again.</span>` : ''}
          </div>
          ${requestCard(a)}
          <div class="card">
            <div class="card-head"><b>Redeem an aARgon3 / Mexel order</b><span class="badge ${unlockedNames().length ? 'ok' : ''}">${unlockedNames().length ? unlockedNames().length + ' UNLIMITED' : 'FREE TIERS'}</span></div>
            <div class="note">Enter the order number from your receipt. Every model on that order becomes unlimited on the free Nexus key.</div>
            <div class="row"><input id="redeemId" placeholder="MRH33QFL-RA6C" spellcheck="false" autocomplete="off" style="text-transform:uppercase"><button class="ghost-btn" id="redeemGo">Redeem</button></div>
            <span class="note" id="redeemNote"></span>
            ${unlockedNames().length ? `<div class="feat-list">${unlockedNames().map(n => `<span class="feat-pill">∞ ${esc(n)}</span>`).join('')}</div>` : ''}
          </div>`;
      } else {
        const title = { signin: 'Sign in to Nexus', signup: 'Create a Nexus account', reset: 'Reset your password' }[acctMode];
        accountCard = `<div class="pf-acct">
          <div class="card-head"><b>${title}</b><span class="badge">OPTIONAL</span></div>
          <div class="note">${acctMode === 'reset' ? "We'll email you a link to set a new password." : 'Same account as the web Nexus. Optional, but signing in syncs your free-key chat counts with the web and lets you redeem aARgon3 / Mexel orders.'}</div>
          ${acctMode === 'signup' ? '<input id="acUser" placeholder="Username" autocomplete="username">' : ''}
          <input id="acEmail" type="email" placeholder="Email" autocomplete="email">
          ${acctMode !== 'reset' ? `<input id="acPass" type="password" placeholder="Password" autocomplete="${acctMode === 'signup' ? 'new-password' : 'current-password'}">` : ''}
          <div class="row"><span class="note" id="acNote" style="flex:1"></span><button class="ghost-btn" id="acGo">${{ signin: 'Sign in', signup: 'Create account', reset: 'Send reset link' }[acctMode]}</button></div>
          <div class="acct-links">
            ${acctMode !== 'signin' ? '<button class="link-btn" data-mode="signin">I have an account</button>' : ''}
            ${acctMode !== 'signup' ? '<button class="link-btn" data-mode="signup">Create an account</button>' : ''}
            ${acctMode !== 'reset' ? '<button class="link-btn" data-mode="reset">Forgot password?</button>' : ''}
          </div>
        </div>`;
      }
      // Beta sign-up (v2.0): for everyone who isn't a tester or admin yet
      const betaCard = a.beta || a.admin ? '' : `<div class="card" id="betaSignupCard">
          <div class="card-head"><b>🧪 Sign up to be a beta tester!</b><span class="badge" id="btBadge">OPEN</span></div>
          <div class="note">Get new features before everyone else, try beta updates, and help shape Nexus. Your request goes to the Apoji Team's review list, plus a GitHub post and an email are opened for you to send.<br><b>Part of the deal:</b> beta testers share their chats (personal details removed; never incognito chats) to help train Nexus models. You'll see exactly what in Settings → Beta, and you can delete it any time.</div>
          <div id="btStatus"></div>
          <textarea id="btWhy" rows="2" placeholder="Why do you want to test? (optional)"></textarea>
          <input id="btUses" placeholder="What do you mostly use Nexus for? (optional)">
          <div class="row"><button class="ghost-btn primary" id="btSend">Send my request</button><span class="note" id="btNote" style="flex:1">${a.signedIn ? '' : 'Sign in above first, so an admin can turn beta on for your account.'}</span></div>
        </div>`;
      // 3.7 chat sync between your computers
      const cs = ctx.chatSync || {};
      if (!ctx._csAt || Date.now() - ctx._csAt > 4000) { ctx._csAt = Date.now(); api.chatSync.state().then(x => { ctx.chatSync = x; if (current === 'account') renderAccount(); }).catch(() => {}); }
      const syncCard = `<div class="card" id="syncCard"><div class="card-head"><b>🔄 Sync chats between my computers</b><span class="badge ${cs.enabled && !cs.error ? 'ok' : ''}">${cs.enabled ? (cs.error ? 'PROBLEM' : 'ON') : 'OFF'}</span></div>
          <div class="note">Your chats and Spaces show up on every Mac and PC you sign in to, kept in your Nexus account where only you can see them. A chat changed on two computers keeps the newer copy. Incognito chats never sync.</div>
          ${a.signedIn ? `<label class="check"><input type="checkbox" id="csOn" ${cs.enabled ? 'checked' : ''}> Sync my chats</label>` : '<div class="note err">Sign in above first.</div>'}
          <span class="note ${cs.error ? 'err' : ''}" id="csNote">${cs.error ? esc(cs.error) : cs.enabled && cs.lastPull ? `Last synced ${new Date(Math.max(cs.lastPull, cs.lastPush || 0)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` : ''}</span></div>`;
      // 3.8: the Apoji Team gave you a temporary password — pick your own first
      const mustPw = a.signedIn && a.mustChangePassword ? `<div class="card must-pw"><div class="card-head"><b>🔑 Pick a new password</b><span class="badge warn">TEMPORARY PASSWORD</span></div>
          <div class="note">You signed in with a temporary password from the Apoji Team. Choose your own now; the temporary one stops working.</div>
          <div class="row"><input id="mpw1" type="password" placeholder="New password (8+ characters)" autocomplete="new-password"><input id="mpw2" type="password" placeholder="Repeat it" autocomplete="new-password"><button class="ghost-btn primary" id="mpwGo">Save</button></div><span class="note" id="mpwNote"></span></div>` : '';
      // 3.12: Test Run → the app: bring chats from the web version
      const tryCard = a.signedIn ? `<div class="card" id="tryCard"><div class="card-head"><b>🌐 Chats from Test Run</b></div>
          <div class="note">Chats you had in Test Run (Nexus in the browser) with this account. Bring them here and they become normal chats. In Test Run, a chat's ⋯ menu → "Open in the app" does it too.</div>
          <div id="tryList" class="note">Tap Look to see them.</div><div class="row"><button class="ghost-btn" id="tryLook">Look</button><button class="ghost-btn primary" id="tryAll" hidden>Bring them all</button></div></div>` : '';
      $('accId').innerHTML = mustPw + accountCard;
      // 4.2.0: links to chats you shared (stop any of them)
      const shareCard = a.signedIn ? `<div class="card" id="shareCard"><div class="card-head"><b>🔗 Shared links</b></div>
          <div class="note">Chats you shared as a link (a chat's ⋯ menu → Share as a link). Anyone with a link can read that chat. Stop one and the link stops working.</div>
          <div id="shareList" class="note">Tap Show to see them.</div><div class="row"><button class="ghost-btn" id="shareLook">Show</button></div></div>` : '';
      $('accMore').innerHTML = accountExtra + syncCard + tryCard + shareCard + betaCard + `
        ${c.announcements.length ? `<div class="card"><div class="card-head"><b>Announcements</b></div>${c.announcements.map(x => `<div class="note">• ${esc(x.message)}</div>`).join('')}</div>` : ''}`;
      paintBetaStatus();
    }
    // v3.1: ask the Apoji Team for access to Axiom, an early feature, beta testing or anything else
    let reqKind = 'feature', reqFlags = null;
    function requestCard(a) {
      const mine = a.requests || [];
      const early = Object.values(reqFlags || {}).filter(f => !f.allowed && f.stage !== 'off');
      const ST = { pending: ['⏳', 'Waiting'], approved: ['✓', 'Approved'], denied: ['✕', 'Not this time'] };
      const lbl = q => q.kind === 'axiom' ? 'Axiom' : q.kind === 'beta' ? 'Beta testing' : q.kind === 'feature' ? (reqFlags?.[q.target]?.title || q.target) : q.target;
      return `<div class="card" id="reqCard">
        <div class="card-head"><b>🔑 Request access</b><span class="badge">${mine.filter(q => q.status === 'pending').length ? mine.filter(q => q.status === 'pending').length + ' WAITING' : 'APOJI TEAM'}</span></div>
        <div class="note">Ask the Apoji Team for something you don't have yet. They'll approve or deny it in Apoji Admin, and it turns on by itself if they say yes.</div>
        <div class="seg" id="reqKind">${[['feature', '⚑ Early feature'], ['axiom', '🔺 Axiom'], ['beta', '🧪 Beta'], ['other', '✋ Something else']].filter(([k]) => !(k === 'beta' && (a.beta || a.admin))).map(([k, l]) => `<button data-reqkind="${k}" class="${reqKind === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        ${reqKind === 'feature' ? (early.length ? `<select id="reqTarget">${early.map(f => `<option value="${esc(f.key)}">${esc(f.title)}${f.description ? ' · ' + esc(f.description.slice(0, 60)) : ''}</option>`).join('')}</select>` : '<div class="note">Every feature is already on for you. 🎉</div>') : ''}
        ${reqKind === 'other' ? '<input id="reqTarget" maxlength="60" placeholder="What do you want access to? (e.g. more Axiom minutes)">' : ''}
        ${reqKind === 'axiom' ? `<div class="note">Axiom is the Apex tier. Only people the Owner picks can use it.</div>` : ''}
        <textarea id="reqNote" rows="2" maxlength="1000" placeholder="Why? (optional, helps them say yes)"></textarea>
        <div class="row"><span class="note" id="reqMsg" style="flex:1">${a.signedIn ? '' : 'Sign in first.'}</span><button class="ghost-btn primary" id="reqSend" ${reqKind === 'feature' && !early.length ? 'disabled' : ''}>Send request</button></div>
        ${mine.length ? `<div class="sync-list">${mine.slice(0, 8).map(q => `<div class="sync-row"><span>${ST[q.status]?.[0] || ''} ${esc(lbl(q) || q.kind)}</span><small>${esc(ST[q.status]?.[1] || q.status)} · ${esc(new Date(q.created_at).toLocaleDateString())}${q.review_note ? ' · “' + esc(q.review_note) + '”' : ''}</small>${q.status === 'pending' ? `<button class="link-btn" data-reqcancel="${q.id}">Cancel</button>` : ''}</div>`).join('')}</div>` : ''}
      </div>`;
    }
    if (!reqFlags) api.flags.state().then(f => { reqFlags = f.flags || {}; if (ctx.cloud?.account?.signedIn && $('reqCard')) renderAccount(); }).catch(() => { reqFlags = {}; });
    $('tab-account').addEventListener('click', async e => {
      const sh = e.target.closest('#shareLook, [data-sharestop], [data-sharecopy]');
      if (sh) {
        if (sh.dataset.sharecopy) { nxCopy(sh.dataset.sharecopy).catch(() => {}); sh.textContent = 'Copied'; return; }
        if (sh.dataset.sharestop) { if (!confirm('Stop sharing this chat? The link stops working.')) return; await api.share.stop(sh.dataset.sharestop); }
        const L = $('shareList'); L.textContent = 'Loading…';
        const r = await api.share.list();
        L.innerHTML = !r.ok ? esc(r.error || 'Couldn’t load them.') : r.list.length ? r.list.map(x => `<div class="row share-row"><span style="flex:1;min-width:0"><b>${esc(x.title || 'Chat')}</b> <small class="muted">${new Date(x.created_at).toLocaleDateString()} · ${x.views} view${x.views === 1 ? '' : 's'}${x.revoked ? ' · stopped' : ''}</small></span>${x.revoked ? '' : `<button class="ghost-btn" data-sharecopy="${esc(r.base + '?c=' + x.id)}">Copy link</button><button class="ghost-btn danger" data-sharestop="${esc(x.id)}">Stop</button>`}</div>`).join('') : 'You haven’t shared any chats.';
        return;
      }
      const tb = e.target.closest('#tryLook, #tryAll, [data-tryone]');
      if (tb) {
        const L = $('tryList');
        if (tb.id === 'tryLook') { L.textContent = 'Looking…'; const r = await api.tryChats.list(); if (!r.ok) { L.textContent = r.error; return; }
          L.innerHTML = r.list.length ? r.list.map(c => `<div class="rem-row"><div><b>${esc(c.title || 'Chat')}</b><small>${esc(new Date(c.updated_at).toLocaleDateString())}${c.imported ? ' · already here' : ''}</small></div><button class="link-btn" data-tryone="${esc(c.id)}">${c.imported ? 'Open' : 'Bring here'}</button></div>`).join('') : 'No Test Run chats on this account.';
          $('tryAll').hidden = !r.list.some(c => !c.imported); return; }
        const ids = tb.id === 'tryAll' ? null : [tb.dataset.tryone];
        tb.disabled = true; const r = await api.tryChats.import(ids);
        L.insertAdjacentHTML('afterbegin', `<div class="note ${r.ok ? '' : 'err'}">${r.ok ? `✓ ${r.count} chat${r.count === 1 ? '' : 's'} brought here.` : esc(r.error)}</div>`);
        if (r.ok && ids) { close(); } return;
      }
      if (e.target.id === 'mpwGo') {
        const p1 = $('mpw1').value, p2 = $('mpw2').value, n = $('mpwNote');
        if (p1.length < 8) { n.className = 'note err'; n.textContent = 'Use at least 8 characters.'; return; }
        if (p1 !== p2) { n.className = 'note err'; n.textContent = "Those don't match."; return; }
        const r = await api.cloud.changePassword(p1);
        if (!r?.ok && r?.error) { n.className = 'note err'; n.textContent = r.error; return; }
        ctx.cloud = await api.cloud.state(); renderAccount(); return;
      }
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.reqkind) { reqKind = t.dataset.reqkind; return renderAccount(); }
      if (t.id === 'reqSend') {
        t.disabled = true;
        const r = await api.requests.send({ kind: reqKind, target: $('reqTarget')?.value || '', note: $('reqNote').value });
        t.disabled = false;
        if (!r.ok) return msg('reqMsg', r.error, 'err');
        ctx.cloud = r.state; renderAccount(); return msg('reqMsg', '✓ Sent to the Apoji Team. You\'ll see their answer here.', 'ok');
      }
      if (t.dataset.reqcancel) { const r = await api.requests.cancel(+t.dataset.reqcancel); if (r.ok) { ctx.cloud = r.state; renderAccount(); } return; }
      if (t.dataset.unredeem) {
        if (!confirm(`Un-redeem order ${t.dataset.unredeem}? Its models stop being unlimited on this account.`)) return;
        const r = await api.cloud.unredeem(t.dataset.unredeem);
        if (!r.ok) return msg('unredeemNote', r.error, 'err');
        ctx.cloud = r.state; renderAccount(); return msg('unredeemNote', `✓ ${t.dataset.unredeem} un-redeemed.`, 'ok');
      }
    });
    async function paintBetaStatus() {
      if (!$('btStatus') || !ctx.cloud.account.signedIn) return;
      const r = await api.beta.myRequest();
      if (!r || !$('btStatus')) return;
      const when = new Date(r.created_at).toLocaleDateString();
      const txt = { pending: `⏳ Request sent ${when}, waiting for review. You'll get beta automatically once it's approved.`, approved: '✓ Approved! Restart Nexus (or press Refresh above) to switch to the beta channel.', declined: `Not approved this time${r.note ? ': ' + r.note : ''}. You can ask again.` }[r.status] || '';
      $('btStatus').innerHTML = txt ? `<div class="note ${r.status === 'declined' ? 'err' : 'ok'}">${esc(txt)}</div>` : '';
      $('btBadge').textContent = r.status === 'pending' ? 'SENT' : r.status === 'approved' ? 'APPROVED' : 'OPEN';
      if (r.status === 'pending') { $('btSend').textContent = 'Send again'; }
    }
    const accountResult = (r, ok, noteId = 'acNote') => {
      if (r.ok) { ctx.cloud = r.state; acctEdit = ''; renderAccount(); if (ok) msg('acNote', ok, 'ok'); }
      else msg(noteId, r.error, 'err');
    };
    // v2.2 profile picture: crop to a square, shrink to 256px, then upload (shows in the admin portal and N28C too)
    $('tab-account').addEventListener('change', async e => {
      if (e.target.id === 'csOn') { e.target.disabled = true; $('csNote').textContent = e.target.checked ? 'Syncing…' : ''; ctx.chatSync = await api.chatSync.set(e.target.checked); ctx._csAt = Date.now(); return renderAccount(); }
      if (e.target.id !== 'avFile' || !e.target.files[0]) return;
      msg('avNote', 'Uploading…');
      try {
        const img = await createImageBitmap(e.target.files[0]);
        const sz = Math.min(img.width, img.height), c = document.createElement('canvas'); c.width = c.height = 256;
        c.getContext('2d').drawImage(img, (img.width - sz) / 2, (img.height - sz) / 2, sz, sz, 0, 0, 256, 256);
        const blob = await new Promise(r => c.toBlob(r, 'image/webp', .88)) || await new Promise(r => c.toBlob(r, 'image/png'));
        const r = await api.account.setAvatar(new Uint8Array(await blob.arrayBuffer()), blob.type);
        if (!r.ok) return msg('avNote', r.error, 'err');
        ctx.cloud = await api.cloud.state(); renderAccount();
      } catch { msg('avNote', "Couldn't read that image.", 'err'); }
    });
    $('tab-account').addEventListener('click', async e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.id === 'acSync') { t.textContent = 'Checking…'; ctx.cloud = await api.cloud.sync(); return renderAccount(); }
      if (t.id === 'btSend') {
        t.disabled = true; t.textContent = 'Sending…';
        const r = await api.beta.signup({ why: $('btWhy').value, uses: $('btUses').value });
        t.disabled = false; t.textContent = 'Send my request';
        $('btNote').className = 'note ' + (r.error ? 'err' : 'ok');
        $('btNote').textContent = r.already ? 'You already have a request waiting. GitHub and email opened so you can nudge us.' : r.saved ? '✓ Sent to the review list. GitHub and your mail app opened: press Submit and Send to finish.' : r.error ? r.error + ' GitHub and email opened instead.' : 'GitHub and your mail app opened: press Submit and Send.';
        paintBetaStatus(); return;
      }
      if (t.id === 'nickSave') {
        const r = await api.profile.setNickname($('nickIn').value);
        ctx.settings = { ...ctx.settings, nickname: r.nickname };
        msg('nickNote', r.nickname ? `✓ Nexus will call you ${r.nickname}.${r.synced ? ' Synced to your Nexus account.' : ''}` : 'Cleared.', 'ok');
        return;
      }
      if (t.id === 'acSignOut') { ctx.cloud = await api.cloud.signOut(); acctMode = 'signin'; return renderAccount(); }
      if (t.id === 'avPick') return $('avFile').click();
      if (t.id === 'avRm') { const r = await api.account.removeAvatar(); if (!r.ok) return msg('avNote', r.error, 'err'); ctx.cloud = await api.cloud.state(); return renderAccount(); }
      if (t.id === 'redeemGo') {
        const id = $('redeemId').value;
        msg('redeemNote', 'Checking the order…');
        const r = await api.cloud.redeem(id);
        if (!r.ok) return msg('redeemNote', r.error, 'err');
        ctx.cloud = r.state; renderAccount();
        return msg('redeemNote', `Redeemed ${r.result.orderId}${r.result.models.length ? ': ' + r.result.models.join(', ') + ' now unlimited.' : ': all models unlocked.'}`, 'ok');
      }
      if (t.id === 'acRefresh') { t.textContent = 'Refreshing…'; return accountResult(await api.cloud.refreshAccount(), 'Up to date.'); }
      if (t.dataset.mode) { acctMode = t.dataset.mode; return renderAccount(); }
      if (t.dataset.edit) { acctEdit = t.dataset.edit; renderAccount(); return $({ username: 'afUsername', email: 'afEmail', password: 'afPassword' }[acctEdit])?.focus(); }
      if (t.hasAttribute('data-cancel')) { acctEdit = ''; return renderAccount(); }
      if (t.dataset.save === 'username') return accountResult(await api.cloud.changeUsername($('afUsername').value), 'Username saved.', 'af-username');
      if (t.dataset.save === 'email') {
        const r = await api.cloud.changeEmail($('afEmail').value);
        return accountResult(r, 'Check both inboxes: confirm the change from the link we sent.', 'af-email');
      }
      if (t.dataset.save === 'password') {
        if ($('afPassword').value !== $('afPassword2').value) return msg('af-password', "Passwords don't match.", 'err');
        return accountResult(await api.cloud.changePassword($('afPassword').value), 'Password changed.', 'af-password');
      }
      if (t.id === 'acGo') {
        msg('acNote', { signin: 'Signing in…', signup: 'Creating account…', reset: 'Sending…' }[acctMode]);
        const email = $('acEmail').value;
        if (acctMode === 'signin') { const r = await api.cloud.signIn(email, $('acPass').value); return r.ok ? (ctx.cloud = r.state, renderAccount()) : msg('acNote', r.error, 'err'); }
        if (acctMode === 'signup') {
          const r = await api.cloud.signUp(email, $('acPass').value, $('acUser').value);
          if (!r.ok) return msg('acNote', r.error, 'err');
          ctx.cloud = r.state;
          if (r.confirmed) { if ($('acUser').value.trim()) await api.cloud.changeUsername($('acUser').value); return renderAccount(); }
          acctMode = 'signin'; renderAccount();
          return msg('acNote', 'Account created. Confirm it from the email we sent, then sign in.', 'ok');
        }
        const r = await api.cloud.resetPassword(email);
        return r.ok ? msg('acNote', 'Reset link sent — check your email.', 'ok') : msg('acNote', r.error, 'err');
      }
    });
    $('tab-account').addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
      const btn = $('acGo') || document.querySelector('#tab-account [data-save]');
      btn?.click();
    });

    // ---------- Providers
    function freeModelRow(fk) {
      const cur = fk.model || 'openrouter/free';
      const list = (fk.models && fk.models.length) ? fk.models : [{ id: 'openrouter/free', name: 'Free Models Router (auto-picks a free model)' }];
      const opts = (list.some(m => m.id === cur) ? list : [{ id: cur, name: cur }, ...list])
        .map(m => `<option value="${esc(m.id)}" ${m.id === cur ? 'selected' : ''}>${esc(m.name)}${m.id !== m.name ? ' — ' + esc(m.id) : ''}</option>`).join('');
      return `<div class="row"><span class="note" style="flex:none">Model</span><select data-fkmodel>${opts}</select><button class="ghost-btn" data-fkfetch>Fetch free models</button></div>
        <div class="note" data-fknote>Only free OpenRouter models ("free" in the name, $0 input and output) can run on the free key${fk.models?.length ? ` · ${fk.models.length} available` : ''}.</div>`;
    }
    function freeKeyCard() {
      const fk = ctx.settings.freeKey || {};
      const tierRow = (label, who, lim) => `<div class="tier-row"><b>${label}</b><span>${who}</span><small>${lim}</small></div>`;
      return `<div class="card free-card">
        <div class="card-head"><b>Free Nexus key</b><span class="badge ${fk.enabled !== false ? 'ok' : ''}">${fk.enabled !== false ? 'ON' : 'OFF'}</span></div>
        <div class="note">No API key? Agents run on the shared Nexus OpenRouter key with the same chat limits as the web Nexus. Your own keys always take priority and have no limits.</div>
        <label class="check"><input type="checkbox" data-fk="enabled" ${fk.enabled !== false ? 'checked' : ''}> Use the free Nexus key when I don't have my own</label>
        <div class="tiers">
          ${tierRow('ULTRA', 'Paragon', 'needs your own key')}
          ${tierRow('BEST', 'Neodela + classic models', '28 chats each')}
          ${tierRow('STANDARD', 'Lyte models', '95 chats each')}
          ${tierRow('BASE', 'Flash', 'unlimited')}
        </div>
        ${freeModelRow(fk)}
        <div class="note">Redeemed aARgon3 / Mexel orders make their models unlimited (Settings → Profile → More).</div>
      </div>`;
    }
    // v3.2: what answers when this Mac has no internet
    function offlineCard() {
      const o = ctx.settings.offline || {};
      return `<div class="card" id="offCard"><div class="card-head"><b>📴 When you're offline</b><span class="badge ${o.fallback !== false ? 'ok' : ''}">${o.fallback !== false ? 'LOCAL MODEL' : 'OFF'}</span></div>
        <div class="note">With no internet, chats switch to a model on this Mac by themselves and switch back when you're online. Axiom needs the internet.</div>
        <label class="check"><input type="checkbox" data-off="fallback" ${o.fallback !== false ? 'checked' : ''}> Use a model on this Mac when I'm offline</label>
        <label class="check"><input type="checkbox" data-off="queue" ${o.queue !== false ? 'checked' : ''}> If nothing here can answer, keep my message and send it when I'm back online</label>
        <div class="row"><span class="note" style="flex:none">Prefer</span><select data-off="model">${[['auto', 'Whatever is set up (Ollama, LM Studio, then Apple)'], ['ollama', 'Ollama or LM Studio'], ['apple', "Apple's on-device model (macOS 26)"]].map(([k, l]) => `<option value="${k}" ${(o.model || 'auto') === k ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="ghost-btn" id="offCheck">Check</button></div>
        <span class="note" id="offNote"></span></div>`;
    }
    $('tab-providers').addEventListener('change', async e => {
      const k = e.target.dataset.off; if (!k) return;
      await save({ offline: { ...(ctx.settings.offline || {}), [k]: k === 'fallback' || k === 'queue' ? e.target.checked : e.target.value } });
      if (k === 'fallback') renderProviders();
    });
    $('tab-personas').addEventListener('click', async e => { const sy = e.target.closest('#acSync'); if (sy) { sy.textContent = 'Checking…'; ctx.cloud = await api.cloud.sync(); renderAgents(); } });
    $('tab-providers').addEventListener('click', async e => {
      if (e.target.id === 'spReset') { if (!confirm('Reset the spend tracker?')) return; await api.spend.reset(); ctx._spendAt = 0; return renderProviders(); }
      if (e.target.id !== 'offCheck') return;
      e.target.disabled = true;
      const st = await api.net.state(true); e.target.disabled = false;
      const l = st.local;
      msg('offNote', l ? `✓ Offline chats would use ${l.provider === 'apple' ? "Apple's on-device model" : `${l.model} (${l.provider === 'ollama' ? 'Ollama' : 'LM Studio'})`}.${st.offline ? ' You are offline right now.' : ''}` : 'No local model found. Install Ollama (ollama.com) and pull a model, or turn on Apple Intelligence on macOS 26.', l ? 'ok' : 'err');
    });
    // 4.0.4: "Free chats left" and "Agents" live on the Agents page
    function usageCardsHtml() {
      const c = ctx.cloud, a = c.account;
      const synced = core().map(p => {
        const sp = c.synced[p.id];
        return `<div class="sync-row"><i style="background:${p.color};color:${p.color}"></i><span>${esc(p.handle)}</span>
          <small>${sp ? `Up to date · ${(p.features || []).length} features · ${esc(new Date(sp.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}` : `Built-in version · ${(p.features || []).length} features`}</small></div>`;
      }).join('') + (legacyList().length ? `<div class="sync-row"><i style="background:var(--muted);color:var(--muted)"></i><span>classic</span><small>${legacyList().length} classic models</small></div>` : '');
      // Free chats left on the free Nexus key, one ring per agent
      const ringRow = p => {
        const x = (ctx.access || {})[p.id];
        if (!x) return '';
        const frac = x.mode === 'blocked' ? 0 : x.mode === 'free' && x.limit && !x.unlocked ? Math.max(0, x.limit - x.used) / x.limit : 1;
        const big = x.mode === 'free' && x.limit && !x.unlocked ? String(Math.max(0, x.limit - x.used)) : x.mode === 'blocked' ? (x.tier === 'ultra' ? '—' : '0') : '∞';
        const sub = x.mode === 'own' ? 'your key' : x.mode === 'local' ? 'local model' : x.mode === 'blocked' ? (x.tier === 'ultra' ? 'needs your key' : 'used up') : x.unlocked ? 'redeemed' : x.limit ? `of ${x.limit} left` : 'unlimited';
        return `<div class="ring-cell" title="${esc(p.name)}: ${esc(sub)}">${window.NexusView.ring(frac, { size: 54, stroke: 4.5, color: frac === 0 ? '#ff6b6b' : p.color })}
          <b>${esc(big)}</b><span style="color:${p.color}">${esc(p.handle)}</span><small>${esc(x.tierLabel)} · ${esc(sub)}</small></div>`;
      };
      const rings = `<div class="card">
          <div class="card-head"><b>Free chats left</b><span class="badge">${ctx.settings.freeKey?.enabled === false ? 'FREE KEY OFF' : 'FREE NEXUS KEY'}</span></div>
          <div class="ring-grid">${core().map(ringRow).join('')}</div>
          <div class="note">Counts only go down on the free Nexus key${a.signedIn ? ' and match the web Nexus' : ''}. Your own keys, local models and redeemed orders are unlimited.</div>
        </div>`;

      return rings + `<div class="card">
          <div class="card-head"><b>Agents</b><span class="badge ${c.lastError ? '' : 'ok'}">${c.lastError ? 'OFFLINE' : 'UP TO DATE'}</span></div>
          <div class="sync-list">${synced}</div>
          <div class="row"><span class="note ${c.lastError ? 'err' : ''}" style="flex:1">${c.lastError ? "Couldn't check for agent updates. Nexus keeps using the last versions it has." : `Agents update automatically. Last checked ${ago(c.lastSync)}.`}</span><button class="ghost-btn" id="acSync">Check now</button></div>
        </div>`;
    }
    function renderProviders() {
      if (!ctx._spendAt || Date.now() - ctx._spendAt > 5000) { ctx._spendAt = Date.now(); api.spend?.summary().then(sp => { ctx.spend = sp; if (current === 'providers' && sp?.on) renderProviders(); }).catch(() => {}); }
      // v2.6: the main providers first; the rest under "More providers" (opens by itself if you use one of them)
      const card = ([id, p]) => {
        const isApple = p.kind === 'apple';
        if (isApple && window.nexusPlatform?.win) return '';   // 3.5: Apple's on-device model is Mac only
        const badge = p.needsKey ? `<span class="badge ${ctx.keys[id] ? 'ok' : ''}">${ctx.keys[id] ? 'KEY STORED' : 'NO KEY'}</span>`
          : `<span class="badge ok">${isApple ? 'ON-DEVICE' : 'LOCAL'}</span>`;
        const urlRow = p.local && !isApple ? `<div class="row">
            <input placeholder="${esc(p.base)}" value="${esc(ctx.settings.baseUrls[id] || '')}" data-url="${id}">
            <button class="ghost-btn" data-saveurl="${id}">Save URL</button></div>` : '';
        const note = isApple ? '<div class="note">Apple Intelligence on this Mac (macOS 26+), through the NexusCore helper. Small context and no tools, so it works best for Lyte or Flash.</div>' : '';
        return `<div class="card"><div class="card-head"><b>${esc(p.label)}</b>${badge}</div>
          ${p.blurb ? `<div class="note">${esc(p.blurb)}${p.keyUrl && !ctx.keys[id] ? ` · <a href="${esc(p.keyUrl)}" data-ext>Get a key ↗</a>` : ''}</div>` : p.keyUrl && !ctx.keys[id] ? `<div class="note"><a href="${esc(p.keyUrl)}" data-ext>Get a key ↗</a></div>` : ''}
          ${p.needsKey ? keyRowHtml(id) : ''}${urlRow}${note}
          <div class="row"><button class="ghost-btn" data-test="${id}">Test connection</button><span class="note" data-testout="${id}"></span></div></div>`;
      };
      // 3.7 beta key spend tracker (an estimate from words in and out)
    function spendCard() {
      const sp = ctx.spend; if (!sp?.ok || !sp.on) return '';
      const $$ = v => v < 0.01 ? (v > 0 ? '< $0.01' : '$0') : '$' + v.toFixed(v < 1 ? 3 : 2);
      const rows = Object.entries(sp.byProvider || {}).sort((a, b) => b[1] - a[1]).map(([p, v]) => `<div class="row"><span style="flex:1">${esc(providers[p]?.label || p)}</span><b>${$$(v)}</b></div>`).join('') || '<div class="note">Nothing yet. Answers from your own keys show up here.</div>';
      return `<div class="card"><div class="card-head"><b>💸 What your keys cost</b><span class="badge">BETA · ESTIMATE</span></div>
        <div class="row" style="gap:18px"><span>Today <b>${$$(sp.today)}</b></span><span>7 days <b>${$$(sp.week)}</b></span><span>This month <b>${$$(sp.month)}</b></span></div>${rows}
        <div class="note">Worked out from the length of each question and answer and the model's list price, so it's a guide, not your bill. Free keys and models on your computer cost nothing.</div>
        <div class="row"><button class="link-btn" id="spReset">Reset</button></div></div>`;
    }
    // v3.1: every provider is listed, nothing hidden under "More providers" (the main ones first)
      const all = Object.entries(providers), ordered = [...all.filter(([, p]) => !p.more), ...all.filter(([, p]) => p.more)];
      $('tab-providers').innerHTML = freeKeyCard() + offlineCard() + n485LeanCard() + n485HermesCard() + spendCard() + `<div class="note">${ordered.length} providers. Add a key to any of them, then pick it for an agent in Agents.</div>` + ordered.map(card).join('');
    }
    $('tab-providers').addEventListener('change', async e => {
      if (e.target.dataset.fk) { await save({ freeKey: { [e.target.dataset.fk]: e.target.checked } }); renderProviders(); }
      if (e.target.dataset.fkmodel !== undefined) { await save({ freeKey: { model: e.target.value } }); }
    });
    $('tab-providers').addEventListener('click', async e => {
      const t = e.target;
      if (await handleKeyButtons(t, renderProviders)) return;
      if (t.dataset.fkfetch !== undefined) {
        t.disabled = true; t.textContent = 'Fetching…';
        const r = await api.freeModels();
        if (r.ok) { ctx.settings = { ...ctx.settings, freeKey: { ...ctx.settings.freeKey, models: r.models.map(m => ({ id: m.id, name: m.name })), model: r.model } }; renderProviders(); }
        else { t.disabled = false; t.textContent = 'Fetch free models'; document.querySelector('[data-fknote]').textContent = r.error; }
        return;
      }
      if (t.dataset.saveurl) {
        const id = t.dataset.saveurl, v = document.querySelector(`[data-url="${id}"]`).value.trim();
        await save({ baseUrls: { ...ctx.settings.baseUrls, [id]: v } });
        delete modelCache[id]; t.textContent = 'Saved'; setTimeout(() => t.textContent = 'Save URL', 1200);
      } else if (t.dataset.test) {
        const id = t.dataset.test, out = document.querySelector(`[data-testout="${id}"]`);
        out.className = 'note'; out.textContent = 'Pinging…';
        if (providers[id].kind === 'apple') {
          const info = await api.voice.helperInfo();
          const okFM = info.fm === 'available';
          out.className = 'note ' + (okFM ? 'ok' : 'err');
          out.textContent = !info.built ? 'NexusCore helper not built — run: npm run build:helper' : info.error || (okFM ? 'Online · on-device model ready' : `Unavailable: ${info.fm}`);
          return;
        }
        const r = await api.listModels(id);
        if (r.ok) { modelCache[id] = r.models; out.className = 'note ok'; out.textContent = `Online · ${r.models.length} models`; }
        else { out.className = 'note err'; out.textContent = r.error; }
      }
    });

    // ---------- Agents
    const bindingOf = pid => (pid === '__legacy' ? ctx.settings.legacyBinding : ctx.settings.bindings[pid]) || {};
    const featDesc = id => (catalog.find(f => f.id === id) || {}).desc || '';
    function featureChips(p) {
      if (!p.features?.length) return '<div class="note">No assistant features.</div>';
      return `<div class="feat-list">${p.features.map(f => `<span class="feat-pill" title="${esc(featDesc(f))}">@${esc(f)}</span>`).join('')}</div>`;
    }
    function bindingRow(pid) {
      const b = bindingOf(pid);
      const opts = Object.entries(providers).map(([id, p]) => `<option value="${id}" ${id === b.provider ? 'selected' : ''}>${esc(p.label)}</option>`).join('');
      return `<div class="row">
        <select data-prov="${pid}">${opts}</select>
        <input list="dl-${pid}" data-model="${pid}" value="${esc(b.model || '')}" placeholder="${esc(providers[b.provider]?.defaultModel || 'model id')}">
        <datalist id="dl-${pid}"></datalist>
        <button class="ghost-btn" data-fetch="${pid}">Load models</button>
      </div><span class="note" data-pnote="${pid}"></span>`;
    }
    // ---------- Agent Builder (v2.1)
    let abEdit = null, abFeats = new Set();
    const BASES = [['flash', 'Flash (fast)'], ['lyte', 'Lyte (clear)'], ['neodela', 'Neodela (deep)']];
    function builderCard() {
      const customs = P().filter(p => p.custom);
      const mine = id => (ctx.settings.customAgents || []).find(a => a.id === id);
      const v = ctx.settings.voice, engine = v.tts;
      const vopts = engine === 'system' ? (systemVoices || []).map(x => [x.name, `${x.name} · ${x.lang}`]) : engine === 'elevenlabs' ? (boot.voices?.eleven || []).map(x => [x.id, x.name]) : (boot.voices?.openai || []).map(x => [x, x]);
      const form = abEdit ? (() => {
        const a = abEdit, curVoice = a.id ? v.agentVoices?.[a.id]?.[engine] || '' : '';
        return `<div class="ab-form">
          <div class="row"><input id="abName" placeholder="Name (e.g. Coach Kai)" value="${esc(a.name || '')}" maxlength="24"><input id="abHandle" placeholder="@handle" value="${esc(a.handle || '')}" maxlength="16" style="max-width:150px">
            <input id="abEmoji" placeholder="🙂" value="${esc(a.emoji || '')}" maxlength="4" style="max-width:60px;text-align:center"><input id="abColor" type="color" value="${esc(a.color || '#ff9bd2')}" style="max-width:52px;padding:2px"></div>
          <div class="row"><span class="note" style="flex:none">Runs on</span><select id="abBase" style="flex:none;width:auto">${BASES.map(([id, l]) => `<option value="${id}" ${(a.base || 'flash') === id ? 'selected' : ''}>${l}</option>`).join('')}</select>
            <span class="note" style="flex:none">Voice</span><select id="abVoice" style="flex:1"><option value="">Default voice</option>${vopts.map(([val, l]) => `<option value="${esc(val)}" ${val === curVoice ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
          <textarea id="abPrompt" rows="5" placeholder="How should it act? e.g. You're a patient chemistry tutor. Ask me one question at a time, use simple words, and celebrate when I get it right.">${esc(a.prompt || '')}</textarea>
          <div class="note">@features it can use (tap to toggle)</div>
          <div class="feat-list ab-feats">${catalog.filter(f => !f.custom).slice(0, 60).map(f => `<button class="feat-pill ${abFeats.has(f.id) ? 'on' : ''}" data-abf="${esc(f.id)}" title="${esc(f.desc || '')}">@${esc(f.id)}</button>`).join('')}</div>
          <div class="row"><span class="note" id="abNote" style="flex:1"></span><button class="ghost-btn" id="abCancel">Cancel</button><button class="ghost-btn primary" id="abSave">${a.id ? 'Save agent' : 'Create agent'}</button></div>
        </div>`; })() : '';
      return `<div class="card" id="builderCard">
        <div class="card-head"><b>🛠 Agent Builder</b><span class="badge">${customs.length} / 20</span></div>
        <div class="note">Make your own agent: a name, an @handle, a color, how it should act, its @features and voice. It runs on Flash, Lyte or Neodela (their model, key and free chats). Share it with a code.</div>
        ${customs.length ? `<div class="ab-list">${customs.map(p => `<div class="ab-row"><i style="background:${esc(p.color)};color:${esc(p.color)}"></i><b style="color:${esc(p.color)}">${esc(p.emoji || '')} ${esc(p.name)}</b><small>@${esc(p.handle)} · on ${esc(p.base)} · ${p.features.length} features</small>
          <span class="ab-code" data-codefor="${esc(p.id)}"></span><button class="link-btn" data-abedit="${esc(p.id)}">Edit</button><button class="link-btn" data-abshare="${esc(p.id)}">Share</button>${(ctx.settings.customAgents || []).find(x => x.id === p.id)?.from ? `<button class="link-btn" data-abreport="${esc(p.id)}" title="Report this shared agent to the Apoji Team">⚑ Report</button>` : ''}<button class="link-btn danger" data-abdel="${esc(p.id)}">Delete</button></div>`).join('')}</div>` : ''}
        ${form || `<div class="row"><button class="ghost-btn primary" id="abNew">＋ New agent</button><input id="abCode" placeholder="Got a code?" maxlength="6" style="max-width:130px;text-transform:uppercase"><button class="ghost-btn" id="abImport">Import</button><span class="note" id="abNote" style="flex:1"></span></div>`}
      </div>`;
    }
    async function builderClick(e) {
      const t = e.target.closest('button'); if (!t) return;
      const note = (m, ok) => { const n = $('abNote'); if (n) { n.className = 'note ' + (ok ? 'ok' : 'err'); n.textContent = m; } };
      const cur = id => (ctx.settings.customAgents || []).find(a => a.id === id);
      if (t.id === 'abNew') { abEdit = { color: ['#ff9bd2', '#ffb547', '#5ce1ff', '#c3a6ff', '#8affc1'][Math.floor(Math.random() * 5)], base: 'flash' }; abFeats = new Set(['Seek']); if (ctx.settings.voice.tts === 'system' && systemVoices === null) systemVoices = await api.voice.systemVoices(); return renderAgents(); }
      if (t.dataset.abedit) { abEdit = { ...cur(t.dataset.abedit) }; abFeats = new Set(abEdit.features || []); if (ctx.settings.voice.tts === 'system' && systemVoices === null) systemVoices = await api.voice.systemVoices(); renderAgents(); return $('builderCard')?.scrollIntoView({ block: 'center' }); }
      if (t.id === 'abCancel') { abEdit = null; return renderAgents(); }
      if (t.dataset.abf) { const f = t.dataset.abf; abFeats.has(f) ? abFeats.delete(f) : abFeats.add(f); t.classList.toggle('on', abFeats.has(f)); return; }
      if (t.id === 'abSave') {
        const r = await api.agents.saveCustom({ id: abEdit.id, created: abEdit.created, name: $('abName').value, handle: $('abHandle').value || $('abName').value, emoji: $('abEmoji').value, color: $('abColor').value, base: $('abBase').value, prompt: $('abPrompt').value, features: [...abFeats], voice: $('abVoice').value });
        if (!r.ok) return note(r.error);
        abEdit = null; return;   // settings + personas broadcasts re-render this tab
      }
      if (t.dataset.abreport) {
        const ag = (ctx.settings.customAgents || []).find(x => x.id === t.dataset.abreport); if (!ag?.from) return;
        if (!t.dataset.sure) { t.dataset.sure = 1; t.textContent = 'Report as inappropriate?'; return; }
        const r = await api.reportContent({ kind: 'agent', targetId: ag.from, label: ag.name, reason: 'inappropriate' });
        t.textContent = r.ok ? '✓ Reported' : 'Report'; if (!r.ok) note(r.error); return;
      }
      if (t.dataset.abdel) { if (!t.dataset.sure) { t.dataset.sure = 1; t.textContent = 'Delete?'; return; } await api.agents.removeCustom(t.dataset.abdel); return; }
      if (t.dataset.abshare) {
        t.textContent = 'Sharing…'; const r = await api.agents.share(t.dataset.abshare); t.textContent = 'Share';
        const slot = document.querySelector(`[data-codefor="${t.dataset.abshare}"]`);
        if (slot) slot.innerHTML = r.ok ? `<b class="ab-codeval" title="Click to copy">${esc(r.code)}</b>` : `<span class="err">${esc(r.error)}</span>`;
        if (r.ok) nxCopy(r.code).catch(() => {});
        return;
      }
      if (t.id === 'abImport') { const code = $('abCode').value.trim(); if (!code) return note('Paste a 6-letter code.'); t.textContent = 'Importing…'; const r = await api.agents.import(code); t.textContent = 'Import'; if (!r.ok) return note(r.error); return; }
    }
    $('tab-personas').addEventListener('click', builderClick);

    // ---------- v2.7 Personal: memory you control, auto-sorted Spaces, weekly recap, clipboard orb, share sheet, changelog email
    const orbAgo = t => { const m = Math.round((Date.now() - t) / 60e3); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago'; };
    async function renderPersonal() {
      const [mem, cl, orbS] = await Promise.all([api.memory.state(), api.changelog.state(), api.clipOrb.status()]);
      const st = ctx.settings;
      $('tab-personal').innerHTML = `
        <div class="card" id="memoryCard"><div class="card-head"><b>🧠 Memory</b><span class="badge ${mem.enabled ? 'ok' : ''}">${mem.enabled ? mem.items.length + ' REMEMBERED' : 'OFF'}</span></div>
          <div class="note">Short facts every agent knows about you. Nothing is remembered unless you say so: type “remember that …” in any chat, tap Remember when an agent offers, use Remember on the highlight orb, or add it here. Kept on this Mac.</div>
          <label class="check"><input type="checkbox" id="memOn" ${mem.enabled ? 'checked' : ''}> Agents use my memory</label>
          ${mem.items.map(i => `<div class="row ds-edit"><input data-mem="${esc(i.id)}" value="${esc(i.text)}"><select data-memspace="${esc(i.id)}" title="Which chats know this" style="flex:none;max-width:150px"><option value="">Every chat</option>${(ctx.spaces || []).filter(sp => !sp.builtin || sp.id === i.space).map(sp => `<option value="${esc(sp.id)}" ${i.space === sp.id ? 'selected' : ''}>Space: ${esc(sp.name)}</option>`).join('')}${i.space && !(ctx.spaces || []).some(sp => sp.id === i.space) ? `<option value="${esc(i.space)}" selected>A deleted Space</option>` : ''}</select><small class="note" style="flex:none">${esc(i.source)}</small><button class="ghost-btn" data-memrm="${esc(i.id)}" title="Forget">✕</button></div>`).join('') || '<div class="note">Nothing yet.</div>'}
          <div class="row"><input id="memNew" placeholder="e.g. I'm in 11th grade and take AP Bio"><button class="ghost-btn" id="memAdd">Remember</button>${mem.items.length ? '<button class="ghost-btn" id="memClear">Forget everything</button>' : ''}</div></div>
        <div class="card"><div class="card-head"><b>🗂 Auto-sorted Spaces</b><span class="badge ${st.autoSort?.enabled ? 'ok' : ''}">${st.autoSort?.enabled ? 'ON' : 'OFF'}</span></div>
          <div class="note">After a new chat's first answer, Nexus files it into the Space it clearly belongs to (by comparing words with each Space's name, project and chats). Worked out on this Mac, no AI used. It leaves a chat alone when it isn't sure.</div>
          <label class="check"><input type="checkbox" id="asOn" ${st.autoSort?.enabled ? 'checked' : ''}> Sort new chats into Spaces</label>
          <div class="row"><button class="ghost-btn" id="asAll">Sort my unsorted chats now</button><span class="note" id="asNote" style="flex:1"></span></div></div>
        <div class="card"><div class="card-head"><b>📊 Weekly recap</b><span class="badge ${st.recap?.enabled !== false ? 'ok' : ''}">${st.recap?.enabled !== false ? 'SUNDAYS' : 'OFF'}</span></div>
          <div class="note">Every Sunday evening: your chats, the agents that helped most, what was on your mind, flashcards and streaks. Worked out on this Mac; shows in Routines${st.phone?.enabled ? ' and on your phone' : ''}.</div>
          <label class="check"><input type="checkbox" id="rcOn" ${st.recap?.enabled !== false ? 'checked' : ''}> Make my weekly recap</label>
          <div class="row"><button class="ghost-btn" id="rcNow">Show this week's recap</button></div></div>
        <div class="card" id="orbCard"><div class="card-head"><b>✦ Highlight orb</b><span class="badge ${orbS.status === 'on' ? 'ok' : ''}">${st.clipOrb === false ? 'OFF' : { on: 'ON', starting: 'STARTING', 'needs-access': 'NEEDS ACCESS', 'old-helper': 'UPDATE HELPER', error: 'ERROR' }[orbS.status] || 'OFF'}</span></div>
          <div class="note">Highlight text in any app and a small orb appears just above it: Explain, Summarize, Translate, Copy, Remember or send it to your phone. It only reads what you highlight (never your clipboard, never password fields) and stays out of the way when Nexus or a focus timer is in front.</div>
          <label class="check"><input type="checkbox" id="coOn" ${st.clipOrb !== false ? 'checked' : ''}> Show the orb when I highlight text</label>
          ${st.clipOrb === false ? '' : orbS.status === 'needs-access' ? '<div class="row"><span class="note err" style="flex:1">Needs Accessibility permission for Nexus.</span><button class="ghost-btn" id="orbAx">Open Accessibility settings</button></div>'
            : orbS.status === 'windows' ? '<div class="note">The highlight orb is Mac only for now. On Windows, highlight text and press <b>Alt+Shift+E</b> (Explain this) instead.</div>'
            : orbS.status === 'old-helper' || !orbS.helper ? '<div class="note err">Needs the updated NexusCore helper. It comes with the 2.7.1 download (or run <code>npm run build:helper</code>).</div>'
            : orbS.status === 'error' ? `<div class="note err">Couldn't start (${esc(orbS.error)}). Try turning it off and on.</div>` : ''}
          ${st.clipOrb === false ? '' : `<div class="row" style="margin-top:6px"><span class="note" style="flex:1">${orbS.status === 'on' ? (orbS.last ? (orbS.last.ok ? `✓ Last highlight: ${esc(orbS.last.app || 'an app')}, ${orbAgo(orbS.last.at)}` : `Last highlight in ${esc(orbS.last.app || 'an app')} (${orbAgo(orbS.last.at)}): that app didn't share the text`) : 'Watching. Highlight some text in another app.') : `Helper ${orbS.helper ? 'v' + (orbS.helperVersion || '?') : 'not built'}`}</span><button class="ghost-btn" id="orbTest">Show it now</button></div>`}
          ${orbS.muted.length ? `<div class="note" style="margin-top:6px">Off in: ${orbS.muted.map(a => `<span class="chip-x">${esc(a.name || a.bundle)}<button class="link-btn" data-orbunmute="${esc(a.bundle || a.name)}" title="Turn back on">✕</button></span>`).join(' ')}</div>` : '<div class="note" style="margin-top:6px">Tip: right-click the orb\'s ✕ to turn it off in that app.</div>'}</div>
        ${window.nexusPlatform?.win ? `<div class="card"><div class="card-head"><b>⤴ Links into Nexus</b></div><div class="note"><code>nexus28://ask?q=…</code> and <code>nexus28://share?text=…</code> open in Quick Chat, from a browser bookmark, a desktop shortcut or another app.</div></div>` : `<div class="card"><div class="card-head"><b>⤴ Share sheet</b></div>
          <div class="note">Share any answer with the ⤴ button under it (AirDrop, Messages, Mail, Notes…). To send things <b>to</b> Nexus from another app's Share menu, make an Apple Shortcut once:</div>
          <ol class="note" style="margin:6px 0 0 18px;padding:0"><li>Shortcuts → ＋ → name it “Ask Nexus”.</li><li>Shortcut details (ⓘ) → turn on <b>Show in Share Sheet</b> (accepts Text and URLs).</li><li>Add <b>URL Encode</b> (Shortcut Input), then <b>Open URL</b>: <code>nexus28://share?text=</code> + the encoded text.</li></ol>
          <div class="note">Then pick “Ask Nexus” in any Share menu and it opens in Quick Chat. <code>nexus28://ask?q=…</code> works too.</div></div>`}
        <div class="card"><div class="card-head"><b>✉ Changelog email</b><span class="badge ${cl.on ? 'ok' : ''}">${cl.on ? 'SUBSCRIBED' : 'OFF'}</span></div>
          <div class="note">Get an email when a new version of Nexus is out, with what's new. One email per release, unsubscribe in one click.</div>
          ${cl.signedIn ? `<label class="check"><input type="checkbox" id="clOn" ${cl.on ? 'checked' : ''}> Email me about new versions</label><span class="note" id="clNote"></span>` : '<div class="note err">Sign in to your Nexus account (Account tab) first.</div>'}</div>`;
    }
    $('tab-personal').addEventListener('change', async e => {
      const t = e.target;
      if (t.id === 'memOn') { await api.memory.setEnabled(t.checked); return renderPersonal(); }
      if (t.dataset.memspace !== undefined) return api.memory.setSpace(t.dataset.memspace, t.value || null);
      if (t.dataset.mem) return api.memory.edit(t.dataset.mem, t.value);
      if (t.id === 'asOn') { await save({ autoSort: { ...(ctx.settings.autoSort || {}), enabled: t.checked } }); return renderPersonal(); }
      if (t.id === 'rcOn') { await save({ recap: { ...(ctx.settings.recap || {}), enabled: t.checked } }); return renderPersonal(); }
      if (t.id === 'coOn') { await save({ clipOrb: t.checked }); return renderPersonal(); }
      if (t.id === 'clOn') { t.disabled = true; const r = await api.changelog.set(t.checked); if (!r.ok) { $('clNote').className = 'note err'; $('clNote').textContent = r.error; t.checked = !t.checked; t.disabled = false; return; } return renderPersonal(); }
    });
    $('tab-personal').addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.memrm) await api.memory.remove(b.dataset.memrm);
      else if (b.id === 'memAdd') { const v = $('memNew').value.trim(); if (!v) return; const r = await api.memory.add(v); if (!r.ok) return alert(r.error); }
      else if (b.id === 'memClear') { if (!confirm('Make every agent forget everything in your memory?')) return; await api.memory.clear(); }
      else if (b.id === 'asAll') { b.disabled = true; const r = await api.autosort.all(); $('asNote').textContent = r.moved ? `✓ Moved ${r.moved} chat${r.moved === 1 ? '' : 's'}` : 'Nothing clear enough to move.'; b.disabled = false; return; }
      else if (b.id === 'rcNow') { await api.recap.now(); return close(); }
      else if (b.id === 'orbAx') { api.mac?.axOpen?.(); return; }
      else if (b.id === 'orbTest') { api.clipOrb.test(); return; }
      else if (b.dataset.orbunmute) await api.clipOrb.unmute(b.dataset.orbunmute);
      else return;
      renderPersonal();
    });
    api.clipOrb?.onStatus?.(() => { if (!$('settings').hidden && current === 'personal') renderPersonal(); });
    api.memory?.onChange?.(() => { if (!$('settings').hidden && current === 'personal' && !$('tab-personal').contains(document.activeElement)) renderPersonal(); });
    // ---------- v2.5 Axiom: Dossier, Threat Board, Briefing Room (only when Supabase lets you use Axiom)
    // v2.6 Operations + Sentinel
    const every = m => m >= 1440 ? (m % 1440 ? Math.round(m / 60) + ' h' : (m / 1440 === 1 ? 'daily' : 'every ' + m / 1440 + ' days')) : m >= 60 ? 'every ' + Math.round(m / 60) + ' h' : 'every ' + m + ' min';
    const opAgo = t => { if (!t) return 'never'; const m = Math.round((Date.now() - t) / 60e3); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
    const inT = t => { const m = Math.round((t - Date.now()) / 60e3); return m <= 0 ? 'now' : m < 60 ? 'in ' + m + ' min' : m < 1440 ? 'in ' + Math.round(m / 60) + ' h' : 'in ' + Math.round(m / 1440) + ' d'; };
    function opsCards(o) {
      const st = x => x.status === 'active' ? `<span class="badge ok">ACTIVE · next ${inT(x.nextAt)}</span>` : x.status === 'paused' ? '<span class="badge">PAUSED</span>' : '<span class="badge">DONE</span>';
      const ctl = x => `${x.status === 'active' ? `<button class="ghost-btn" data-oppause="${esc(x.id)}">Pause</button>` : x.status === 'paused' ? `<button class="ghost-btn" data-opresume="${esc(x.id)}">Resume</button>` : ''}<button class="ghost-btn" data-oprun="${esc(x.id)}">Run now</button><button class="ghost-btn" data-oprm="${esc(x.id)}">Delete</button>`;
      return `<div class="card" id="axOpsCard"><div class="card-head"><b>⚙ Operations</b><span class="badge">${o.usage?.minutes || 0} AI MIN SO FAR</span></div>
          <div class="note">Long jobs Axiom works on in steps over hours or days, on a budget: at most one step every 30 minutes, a step limit, an end date, read-only in the background, and everything pauses when you have fewer than 10 Axiom minutes left.</div>
          ${o.ops.map(x => `<div class="op-row"><div class="row"><b style="flex:1">${esc(x.title)}</b>${st(x)}</div>
            <div class="op-meter"><span style="width:${Math.min(100, Math.round(x.runs.length / x.maxRuns * 100))}%"></span></div>
            <small class="note">${x.runs.length} of ${x.maxRuns} steps · ${every(x.every)} · ${Math.round((x.seconds || 0) / 6) / 10} AI min · until ${new Date(x.endsAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}${x.reason ? ' · ' + esc(x.reason) : ''}</small>
            ${x.lastReport ? `<div class="op-report">${esc(x.lastReport)}</div>` : ''}
            ${x.runs.length ? `<details class="note"><summary>Steps</summary>${x.runs.slice(-8).reverse().map(r => `<div>${opAgo(r.at)} · ${esc(r.progress)}</div>`).join('')}</details>` : ''}
            <div class="row">${ctl(x)}</div></div>`).join('') || '<div class="note">None yet. Start one here, or ask Axiom ("watch flight prices to Denver for 2 weeks").</div>'}
          <details class="op-new"><summary>＋ New operation</summary>
            <input id="opTitle" placeholder="Name (optional)"><textarea id="opGoal" rows="2" placeholder="Goal, e.g. Track the price of the M5 MacBook Air at Apple, Best Buy and Amazon and tell me the best week to buy"></textarea>
            <div class="row"><select id="opEvery" style="flex:none;width:auto"><option value="60">Every hour</option><option value="240">Every 4 hours</option><option value="720">Twice a day</option><option value="1440" selected>Daily</option><option value="10080">Weekly</option></select>
              <label class="note" style="flex:none">Up to <input id="opRuns" type="number" min="1" max="60" value="14" style="width:60px"> steps</label><label class="note" style="flex:none">for <input id="opDays" type="number" min="1" max="60" value="14" style="width:60px"> days</label><button class="ghost-btn primary" id="opAdd">Start</button></div></details></div>
        <div class="card" id="axSentCard"><div class="card-head"><b>⚑ Sentinel</b><span class="badge">${o.sentinels.filter(x => x.status === 'active').length} WATCHING</span></div>
          <div class="note">Standing orders. A Sentinel checks something on a schedule and only asks Axiom to think when it actually changed, so watching costs almost nothing until something happens.</div>
          ${o.sentinels.map(x => `<div class="op-row"><div class="row"><b style="flex:1">${esc(x.title)}</b>${st(x)}</div>
            <small class="note">${esc(x.source === 'url' ? x.url : { calendar: 'Your calendar', study: 'Your flashcards', threats: 'The Threat Board' }[x.source])} · ${every(x.every)} · checked ${x.checks}× · thought ${x.thinks}× · triggered ${x.fired}×${x.reason ? ' · ' + esc(x.reason) : ''}</small>
            <div class="note">When: ${esc(x.condition)}</div>
            ${x.history?.length ? `<details class="note"><summary>History</summary>${x.history.slice(0, 8).map(h => `<div>${opAgo(h.at)} · ${esc(h.what)}</div>`).join('')}</details>` : ''}
            <div class="row">${ctl(x)}</div></div>`).join('') || '<div class="note">None yet.</div>'}
          <details class="op-new"><summary>＋ New Sentinel</summary>
            <div class="row"><select id="snSrc" style="flex:none;width:auto"><option value="url">A web page</option><option value="calendar">My calendar</option><option value="study">My flashcards</option><option value="threats">The Threat Board</option></select><input id="snUrl" placeholder="https://…"></div>
            <textarea id="snCond" rows="2" placeholder="When should it act? e.g. The price drops below $899, or a class is cancelled, or a red threat appears"></textarea>
            <div class="row"><select id="snEvery" style="flex:none;width:auto"><option value="30">Every 30 min</option><option value="60">Every hour</option><option value="180" selected>Every 3 hours</option><option value="720">Twice a day</option><option value="1440">Daily</option></select>
              <label class="check" style="flex:none"><input type="checkbox" id="snPhone" checked> Phone</label><label class="check" style="flex:none"><input type="checkbox" id="snDraft"> Draft</label><label class="check" style="flex:none"><input type="checkbox" id="snThreat"> Threat Board</label><button class="ghost-btn primary" id="snAdd">Set</button></div>
            <div class="note err" id="snErr"></div></details></div>`;
    }
    // v2.9 Axiom's tool kits
    function axToolsCard(owner) {
      const off = ctx.settings.axiomKits || {}, hasGh = !!(ctx.keys || {}).github;
      const kit = (id, title, desc, extra = '') => `<div class="op-row"><label class="check"><input type="checkbox" data-axkit="${id}" ${off[id] === false ? '' : 'checked'}> <b>${title}</b></label><div class="note">${desc}</div>${extra}</div>`;
      return `<div class="card" id="axToolsCard"><div class="card-head"><b>🧰 Axiom's tools</b><span class="badge">ASKS BEFORE CHANGING ANYTHING</span></div>
        <div class="note">Extra tools only Axiom gets. Anything that changes something (sending, creating, moving, running) shows you exactly what it will do and waits for your OK.</div>
        ${window.nexusPlatform?.win ? '' : kit('mac', '🖥 Mac power tools', 'Search, read and create Apple Notes · email drafts in Mail (never sends) · iMessages (you approve the exact text) · list and organize folders in your home folder (never overwrites or deletes) · run an AppleScript you can read first.')}
        ${kit('dev', '⌨ Dev tools', 'GitHub repos, issues, pull requests, Actions runs (re-run) and releases · git status of your local repos · run short JavaScript or Python.',
          `<div class="row"><input type="password" id="axGhKey" placeholder="${hasGh ? 'GitHub token saved ✓ (paste to replace)' : 'GitHub token (fine-grained, read-only is fine)'}"><button class="ghost-btn" id="axGhSave">Save</button>${hasGh ? '<button class="ghost-btn" id="axGhDel">Remove</button>' : ''}</div>
          <div class="note"><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Make a token ↗</a> · Contents, Issues, Pull requests, Actions: read (add write for issues and re-runs). Kept in your Mac's keychain.</div>`)}
        ${kit('web', '🔎 Web & research', 'Deep-read a site by following its most relevant links · compare sources side by side · save sourced notes to your Dossier.')}
        ${owner ? kit('nexus', '◆ Nexus internals', 'Owner account only: feedback reports, the status page and app usage, plus drafting feedback replies and status incidents for you to approve.') : ''}</div>`;
    }
    async function renderAxiom() {
      const [a, o] = await Promise.all([api.axiom.state(), api.ops.state()]);
      if (!a.available) { $('tab-axiom').innerHTML = '<div class="card"><div class="note">Axiom isn\'t available to your account.</div></div>'; return; }
      const m = a.meter || {}, b = a.briefing || {}, sum = a.summary || {};
      const fdate = t => t ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
      const KINDS = ['project', 'goal', 'deadline', 'preference', 'fact'];
      const open = a.threats.filter(t => !t.resolved), done = a.threats.filter(t => t.resolved);
      $('tab-axiom').innerHTML = `
        <div class="card beta-agent"><div class="card-head"><b style="color:#ff3b4f">▲ Nexus '28 Axiom</b><span class="row" style="flex:none"><span class="badge apex">APEX</span><span class="badge beta">BETA</span></span></div>
          <div class="note">${m.unlimited ? 'Unlimited for you.' : m.limit != null ? `${Math.max(0, Math.round((m.left || 0) * 10) / 10)} of ${m.limit} minutes left this week (resets Monday).` : ''} Everything Axiom remembers stays on this Mac, and you can change or delete any of it here.</div></div>
        <div class="card" id="axThreatsCard"><div class="card-head"><b>▲ Threat Board</b><span class="row" style="flex:none"><span class="badge ${sum.red ? 'err' : ''}">${sum.red || 0} RED</span><span class="badge">${sum.amber || 0} AMBER</span><span class="badge ok">${sum.green || 0} GREEN</span></span></div>
          <div class="note">Risks Axiom is tracking: from the Gauntlet, the Briefing Room, its answers, and Dossier deadlines that are getting close.</div>
          ${open.length ? `<div class="ax-threats">${open.map(t => `<div class="th-row lv-${t.level}"><i></i><div><b>${esc(t.title)}</b><small>${esc(t.note || '')}${t.due ? ` · due ${fdate(t.due)}` : ''} · ${esc(t.source || '')}</small>${t.fix ? `<small class="fix">→ ${esc(t.fix)}</small>` : ''}</div>
            ${t.auto ? '<span class="note" style="flex:none">from your Dossier</span>' : `<select data-lv="${esc(t.id)}" style="flex:none;width:auto">${['red', 'amber', 'green'].map(l => `<option ${t.level === l ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="ghost-btn" data-resolve="${esc(t.id)}">Resolved</button>`}</div>`).join('')}</div>` : '<div class="note ok">Nothing on the board. Acceptable.</div>'}
          <div class="row"><input id="axThreatIn" placeholder="Track a risk yourself…"><select id="axThreatLv" style="flex:none;width:auto"><option>red</option><option selected>amber</option><option>green</option></select><button class="ghost-btn" id="axThreatAdd">Track</button></div>
          ${done.length ? `<details class="note"><summary>${done.length} resolved</summary>${done.slice(0, 20).map(t => `<div class="row"><s style="flex:1">${esc(t.title)}</s><button class="ghost-btn" data-unresolve="${esc(t.id)}">Reopen</button><button class="ghost-btn" data-rmthreat="${esc(t.id)}">Delete</button></div>`).join('')}</details>` : ''}</div>
        ${opsCards(o)}
        ${axToolsCard(!!m.unlimited)}
        <div class="card"><div class="card-head"><b>🗂 Dossier</b><span class="badge">${a.dossier.length} ENTR${a.dossier.length === 1 ? 'Y' : 'IES'}</span></div>
          <div class="note">What Axiom knows about your projects, goals, deadlines and how you like things done. It reads this every turn (only Axiom), and offers to save new things; nothing is saved without you.</div>
          ${a.dossier.map(e => `<div class="row ds-edit"><select data-kind="${esc(e.id)}" style="flex:none;width:auto">${KINDS.map(k => `<option ${e.kind === k ? 'selected' : ''}>${k}</option>`).join('')}</select><input data-text="${esc(e.id)}" value="${esc(e.text)}"><input type="date" data-due="${esc(e.id)}" value="${e.due ? new Date(e.due).toISOString().slice(0, 10) : ''}" style="flex:none;width:auto"><button class="ghost-btn" data-rmentry="${esc(e.id)}" title="Forget">✕</button></div>`).join('') || '<div class="note">Empty. Tell Axiom about a project or deadline and it will offer to save it, or add one here.</div>'}
          <div class="row"><select id="axKind" style="flex:none;width:auto">${KINDS.map(k => `<option>${k}</option>`).join('')}</select><input id="axText" placeholder="e.g. AP Bio exam, aiming for a 5"><input type="date" id="axDue" style="flex:none;width:auto"><button class="ghost-btn" id="axAdd">Add</button></div></div>
        <div class="card"><div class="card-head"><b>🎖 Briefing Room</b><span class="badge ${b.enabled ? 'ok' : ''}">${b.enabled ? 'DAILY ' + esc(b.time) : 'OFF'}</span></div>
          <div class="note">A daily strategic briefing from Axiom: what's at risk this week, what to drop, what to do first and why. Uses your calendar, reminders, flashcards, Dossier and Threat Board, and adds new risks to the board. Counts toward your Axiom minutes.</div>
          <div class="row"><label class="check" style="flex:1"><input type="checkbox" id="axBrOn" ${b.enabled ? 'checked' : ''}> Every day at</label><input type="time" id="axBrTime" value="${esc(b.time || '07:30')}" style="flex:none;width:auto"><label class="check" style="flex:none"><input type="checkbox" id="axBrSpeak" ${b.speak ? 'checked' : ''}> Read it aloud</label></div>
          <div class="row"><button class="ghost-btn primary" id="axBrNow">Brief me now</button><span class="note" id="axBrNote" style="flex:1"></span></div></div>`;
    }
    $('tab-axiom').addEventListener('change', async e => {
      const t = e.target;
      if (t.dataset.lv) { await api.axiom.setThreat(t.dataset.lv, { level: t.value }); return renderAxiom(); }
      if (t.dataset.axkit) { await save({ axiomKits: { ...(ctx.settings.axiomKits || {}), [t.dataset.axkit]: t.checked } }); return; }
      if (t.dataset.kind) return api.axiom.editEntry(t.dataset.kind, { kind: t.value });
      if (t.dataset.text) return api.axiom.editEntry(t.dataset.text, { text: t.value });
      if (t.dataset.due) { await api.axiom.editEntry(t.dataset.due, { due: t.value || null }); return renderAxiom(); }
      if (t.id === 'axBrOn' || t.id === 'axBrTime' || t.id === 'axBrSpeak') { await api.axiom.setBriefing({ enabled: $('axBrOn').checked, time: $('axBrTime').value, speak: $('axBrSpeak').checked }); return renderAxiom(); }
    });
    $('tab-axiom').addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.oppause || b.dataset.opresume) { await api.ops.set(b.dataset.oppause || b.dataset.opresume, { status: b.dataset.oppause ? 'paused' : 'active' }); return renderAxiom(); }
      if (b.id === 'axGhSave') { const v = $('axGhKey').value.trim(); if (!v) return; ctx.keys = await api.setKey('github', v); return renderAxiom(); }
      if (b.id === 'axGhDel') { ctx.keys = await api.setKey('github', ''); return renderAxiom(); }
      if (b.dataset.oprun) { b.disabled = true; b.textContent = 'Running…'; await api.ops.runNow(b.dataset.oprun); return renderAxiom(); }
      if (b.dataset.oprm) { if (!confirm('Delete this for good?')) return; await api.ops.remove(b.dataset.oprm); return renderAxiom(); }
      if (b.id === 'opAdd') { const r = await api.ops.addOperation({ title: $('opTitle').value, goal: $('opGoal').value, every: +$('opEvery').value, maxRuns: +$('opRuns').value, days: +$('opDays').value }); if (!r.ok) return alert(r.error); return renderAxiom(); }
      if (b.id === 'snAdd') { const r = await api.ops.addSentinel({ source: $('snSrc').value, url: $('snUrl').value, condition: $('snCond').value, every: +$('snEvery').value, actions: { notify: true, phone: $('snPhone').checked, draft: $('snDraft').checked, threat: $('snThreat').checked } }); if (!r.ok) { $('snErr').textContent = r.error; return; } return renderAxiom(); }
      if (b.dataset.resolve) await api.axiom.setThreat(b.dataset.resolve, { resolved: true });
      else if (b.dataset.unresolve) await api.axiom.setThreat(b.dataset.unresolve, { resolved: false });
      else if (b.dataset.rmthreat) await api.axiom.removeThreat(b.dataset.rmthreat);
      else if (b.dataset.rmentry) { if (!confirm('Make Axiom forget this?')) return; await api.axiom.removeEntry(b.dataset.rmentry); }
      else if (b.id === 'axThreatAdd') { const v = $('axThreatIn').value.trim(); if (!v) return; await api.axiom.track({ title: v, level: $('axThreatLv').value }); }
      else if (b.id === 'axAdd') { const v = $('axText').value.trim(); if (!v) return; await api.axiom.addEntry({ kind: $('axKind').value, text: v, due: $('axDue').value || null }); }
      else if (b.id === 'axBrNow') { b.disabled = true; b.textContent = 'Briefing…'; const r = await api.axiom.briefNow(); b.disabled = false; b.textContent = 'Brief me now'; $('axBrNote').className = 'note ' + (r.ok ? 'ok' : 'err'); $('axBrNote').textContent = r.ok ? `✓ Ready in Routines → Briefing Room${r.tracked ? ` · ${r.tracked} new threat${r.tracked === 1 ? '' : 's'}` : ''}` : r.error; if (r.ok) close(); return; }
      else return;
      renderAxiom();
    });
    api.axiom?.onChange?.(() => { if (!$('settings').hidden && current === 'axiom' && !$('tab-axiom').contains(document.activeElement)) renderAxiom(); });
    api.ops?.onChange?.(() => { if (!$('settings').hidden && current === 'axiom' && !$('tab-axiom').contains(document.activeElement)) renderAxiom(); });
    api.rollback?.onChange?.(() => { if (!$('settings').hidden && current === 'activity') renderActivity(); });
    $('tab-axiom').addEventListener('change', e => { if (e.target.id === 'snSrc') $('snUrl').hidden = e.target.value !== 'url'; });
    // 4.1.0: what an agent knows about you. Memory is shared by every agent; the rest is about you and this agent.
    async function knowsCard(id) {
      const k = await api.agents.knows(id); if (!k) return;
      const nm = k.agent.name.replace(/^Nexus\s*'?28\s*/i, ''), ago = t => { if (!t) return 'never'; const d = (Date.now() - t) / 864e5; return d < 1 ? 'today' : d < 2 ? 'yesterday' : Math.floor(d) + ' days ago'; };
      const pop = document.createElement('div'); pop.className = 'modal'; pop.innerHTML = `<div class="modal-box knows-box"><div class="kn-head" style="--ac:${esc(k.agent.color || 'var(--accent)')}"><b>What ${esc(nm)} knows about you</b><small>Everything below is on this computer. You can forget any of it.</small></div>
        <div class="kn-sec"><h5>THINGS EVERY AGENT KNOWS ${k.memoryOn ? '' : '<span class="badge">MEMORY IS OFF</span>'}</h5>
          <div class="kn-mem">${k.memory.map(x => `<div class="kn-it"><span>${esc(x.text)}</span><small>${esc(ago(x.at))}</small><button class="link-btn danger" data-forget="${esc(x.id)}">Forget</button></div>`).join('') || '<span class="dim">Nothing yet.</span>'}</div>
          <div class="row"><input id="knAdd" maxlength="300" placeholder="Teach it something, like: I'm in 11th grade"><button class="ghost-btn" id="knAddGo">Remember</button></div>
          ${k.spaceMemory.length ? `<div class="note">Plus things only chats in a Space know: ${k.spaceMemory.map(x => `${esc(x.name)} (${x.n})`).join(', ')}.</div>` : ''}</div>
        <div class="kn-sec"><h5>ABOUT YOU</h5><div class="kn-kv"><span>Calls you</span><b>${esc(k.nickname || 'not set')}</b>${k.about ? `<span>About you</span><b>${esc(k.about)}</b>` : ''}</div>
          ${k.rules.length ? `<div class="kn-rules">${k.rules.map(r => `<span>${esc(r)}</span>`).join('')}</div>` : '<span class="dim">No rules of your own yet (Settings → Training).</span>'}</div>
        <div class="kn-sec"><h5>YOU AND ${esc(nm.toUpperCase())}</h5><div class="kn-kv"><span>Messages answered</span><b>${(k.chats || 0).toLocaleString()}</b><span>Last talked</span><b>${esc(ago(k.lastAt))}</b></div>
          ${k.recent.length ? `<div class="kn-recent">${k.recent.map(c => `<button class="link-btn" data-openchat="${esc(c.id)}">${esc(c.title)}</button>`).join('')}</div>` : ''}</div>
        <div class="note">${esc(nm)} never sees incognito chats, other Spaces' memory, or your API keys. Past chats only come up when you mention one and "Let agents look through my past chats" is on.</div>
        <div class="row" style="justify-content:flex-end"><button class="ghost-btn" data-x>Close</button></div></div>`;
      document.body.appendChild(pop);
      pop.addEventListener('click', async e => {
        if (e.target === pop || e.target.closest('[data-x]')) return pop.remove();
        const f = e.target.closest('[data-forget]'); if (f) { await api.memory?.remove?.(f.dataset.forget); f.closest('.kn-it')?.remove(); return; }
        const o = e.target.closest('[data-openchat]'); if (o) { pop.remove(); close(); window.nexus?.conv?.open?.(o.dataset.openchat); return; }
        if (e.target.id === 'knAddGo') { const v = pop.querySelector('#knAdd').value.trim(); if (!v) return; await api.memory?.add?.(v, null); pop.remove(); knowsCard(id); }
      });
    }
    $('tab-personas').addEventListener('click', e => { const b = e.target.closest('[data-knows]'); if (b) knowsCard(b.dataset.knows); });
    function renderAgents() {
      const legacy = legacyList();
      const betaAgents = core().filter(p => p.beta && !p.custom);
      $('tab-personas').innerHTML = usageCardsHtml() + (betaAgents.length ? `<div class="sec-label beta-label">BETA AGENTS</div>` + betaAgents.map(p => `<div class="card beta-agent">
          <div class="card-head"><b style="color:${p.color}">${esc(p.name)}</b>
            <span class="row" style="flex:none"><span class="badge apex">APEX</span><span class="badge beta">BETA</span><span class="badge ok">AGENT</span></span></div>
          <div class="note">Very high AI use: every answer runs several model passes on your own key, and counts toward your weekly Axiom minutes. Runs on Claude, OpenRouter or ChatGPT.</div>
          ${bindingRow(p.id)}
          ${featureChips(p)}
        </div>`).join('') + '<div class="sec-label">AGENTS</div>' : '') + builderCard() + core().filter(p => !p.custom && !p.beta).map((p, i) => `<div class="card">
          <div class="card-head"><b style="color:${p.color}">${esc(p.name)}</b>
            <span class="row" style="flex:none"><button class="link-btn" data-knows="${esc(p.id)}">What ${esc(p.name.replace(/^Nexus\s*'?28\s*/i, ''))} knows</button>${p.agentic ? '<span class="badge ok">AGENT</span>' : '<span class="badge">CHAT ONLY</span>'}<span class="badge">⌘${i + 1}</span></span></div>
          ${bindingRow(p.id)}
          ${p.agentic && providers[bindingOf(p.id).provider]?.noTools ? '<div class="note err">This provider can\'t call tools, so Paragon\'s connectors won\'t work on it.</div>' : ''}
          ${featureChips(p)}
        </div>`).join('') +
        (legacy.length ? `<div class="card">
          <div class="card-head"><b>Classic models</b><span class="badge">${legacy.length} CLASSIC MODELS</span></div>
          <div class="note">Nexus models from earlier versions (${esc(legacy.slice(0, 4).map(p => p.name.replace(/^Nexus\s*-?[\d.]+o?\s*/i, '')).join(', '))}${legacy.length > 4 ? '…' : ''}). They're chat-only and all run on the model you choose here. Pick one from the agent menu → Classic models, or type @${esc(legacy[0].handle)}.</div>
          ${bindingRow('__legacy')}
          <div class="legacy-grid">${legacy.map(p => `<div class="lg-item"><i style="background:${p.color};color:${p.color}"></i><b>${esc(p.name)}</b><small>@${esc(p.handle)} · ${p.features.length} features</small>
            <div class="feat-list small">${p.features.map(f => `<span class="feat-pill" title="${esc(featDesc(f))}">@${esc(f)}</span>`).join('')}</div></div>`).join('')}</div>
        </div>` : '') +
        '<p class="fine">Type @ then a feature name (like @Seek) to use it for one message. Each agent has its own set of features. @Seek can search the web on any agent that has it.</p>';
      [...core().map(p => p.id), '__legacy'].forEach(fillDatalist);
    }
    function fillDatalist(pid) {
      const prov = bindingOf(pid).provider;
      const dl = $('dl-' + pid);
      if (dl) dl.innerHTML = (modelCache[prov] || []).map(m => `<option value="${esc(m)}">`).join('');
    }
    async function saveBinding(pid, patch) {
      if (pid === '__legacy') await save({ legacyBinding: { ...ctx.settings.legacyBinding, ...patch } });
      else await save({ bindings: { ...ctx.settings.bindings, [pid]: { ...ctx.settings.bindings[pid], ...patch } } });
      ctx.onAgentChange();
    }
    $('tab-personas').addEventListener('change', async e => {
      const t = e.target;
      if (t.dataset.prov) { await saveBinding(t.dataset.prov, { provider: t.value, model: '' }); renderAgents(); }
      else if (t.dataset.model) await saveBinding(t.dataset.model, { model: t.value.trim() });
    });
    $('tab-personas').addEventListener('click', async e => {
      const pid = e.target.dataset.fetch; if (!pid) return;
      const prov = bindingOf(pid).provider, note = document.querySelector(`[data-pnote="${pid}"]`);
      note.className = 'note'; note.textContent = 'Loading…';
      const r = await api.listModels(prov);
      if (r.ok) { modelCache[prov] = r.models; fillDatalist(pid); note.className = 'note ok'; note.textContent = `${r.models.length} models — click the model field to choose.`; }
      else { note.className = 'note err'; note.textContent = r.error; }
    });

    // ---------- Connectors
    let conn = null;        // { connectors, status, presets }
    let editing = null;     // connector draft being edited
    api.connectors.onChange(st => { conn = st; if (!$('settings').hidden && current === 'connectors' && !editing) renderConnectors(); });

    const kvToText = (o, sep) => Object.entries(o || {}).map(([k, v]) => `${k}${sep}${v}`).join('\n');
    const textToKv = (t, sep) => Object.fromEntries(String(t || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
      const i = l.indexOf(sep); return i < 0 ? [l, ''] : [l.slice(0, i).trim(), l.slice(i + sep.length).trim()];
    }));

    async function renderConnectors() {
      if (!conn) conn = await api.connectors.state();
      const s = ctx.settings;
      const sp = boot.searchProviders;
      const wp = s.web.provider;
      const helperOk = !!boot.helper.eventkit;
      const helperMsg = !boot.helper.built ? 'HELPER NOT BUILT' : helperOk ? 'ON THIS MAC' : 'HELPER OUT OF DATE';
      const statusBadge = c => {
        if (!c.enabled) return '<span class="badge">OFF</span>';
        const st = conn.status[c.id];
        if (!st || st.status === 'connecting') return '<span class="badge">CONNECTING…</span>';
        if (st.status === 'connected') return `<span class="badge ok">CONNECTED · ${st.tools.length} TOOLS</span>`;
        return '<span class="badge" style="color:var(--danger);border-color:var(--danger)">ERROR</span>';
      };
      $('tab-connectors').innerHTML = n485Connectors() + `
        <div class="card">
          <div class="card-head"><b>Web search</b><span class="badge ${s.web.enabled ? 'ok' : ''}">${s.web.enabled ? 'ON' : 'OFF'}</span></div>
          <label class="check"><input type="checkbox" data-web="enabled" ${s.web.enabled ? 'checked' : ''}> Paragon can search the web and read pages</label>
          <select data-web="provider">${Object.entries(sp).map(([id, p]) => `<option value="${id}" ${id === wp ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select>
          ${sp[wp]?.needsKey ? keyRowHtml(wp, `Paste ${sp[wp].label.split(' (')[0]} API key`) : '<div class="note">No key needed. For better results and image search, add a free Tavily key.</div>'}
          <label class="check"><input type="checkbox" data-web="chatAgents" ${s.web.chatAgents ? 'checked' : ''}> Also let Neodela, Lyte and Flash search (read-only)</label>
        </div>
        <div class="card">
          <div class="card-head"><b>Apple Calendar &amp; Reminders</b><span class="badge ${helperOk ? 'ok' : ''}" ${helperOk ? '' : 'style="color:var(--danger);border-color:var(--danger)"'}>${helperMsg}</span></div>
          <label class="check"><input type="checkbox" data-apple="calendar" ${s.apple.calendar ? 'checked' : ''} ${helperOk ? '' : 'disabled'}> Calendar: read events, add events (asks first)</label>
          <label class="check"><input type="checkbox" data-apple="reminders" ${s.apple.reminders ? 'checked' : ''} ${helperOk ? '' : 'disabled'}> Reminders: read and add reminders (asks first)</label>
          <div class="note ${helperOk ? '' : 'err'}">${helperOk ? 'macOS asks for Calendar/Reminders access the first time Paragon uses them.' : 'Run <b>npm run build:helper</b> in the nexus-desktop folder, then restart Nexus. If it prints “build FAILED”, send me the errors.'}</div>
        </div>
        <div class="card">
          <div class="card-head"><b>Weather</b><span class="badge ${s.weather.enabled ? 'ok' : ''}">${s.weather.enabled ? 'ON · OPEN-METEO' : 'OFF'}</span></div>
          <label class="check"><input type="checkbox" data-wx="enabled" ${s.weather.enabled ? 'checked' : ''}> Paragon can check the weather (free, no key)</label>
          <div class="row"><input data-wxloc placeholder="Default location, e.g. Albemarle, NC" value="${esc(s.weather.location || '')}"><button class="ghost-btn" data-wxsave>Save</button>
            <select data-wx="units"><option value="imperial" ${s.weather.units !== 'metric' ? 'selected' : ''}>°F, mph</option><option value="metric" ${s.weather.units === 'metric' ? 'selected' : ''}>°C, km/h</option></select></div>
        </div>
        <div class="card-head" style="margin-top:4px"><b style="letter-spacing:.2em;font-size:11px;color:var(--muted)">MEDIA</b></div>
        ${(() => { const md = s.media || {}, isMac = window.nexusPlatform ? !window.nexusPlatform.win : /mac/i.test(navigator.platform || ''); return `
        <div class="card" id="nowPlayingCard">
          <div class="card-head"><b>Now playing</b><span class="badge ${md.nowPlaying !== false ? 'ok' : ''}">${md.nowPlaying !== false ? 'ON' : 'OFF'}</span></div>
          <label class="check"><input type="checkbox" data-media="nowPlaying" ${md.nowPlaying !== false ? 'checked' : ''}> Agents can see what's playing and play, pause or skip it</label>
          <div class="note">${isMac ? 'On a Mac: Apple Music and Spotify (the apps). Nothing to sign in to.' : 'On Windows: anything in the media controls (Apple Music, Spotify, a browser tab, Media Player…).'} The Music widget shows it too.</div>
          <div class="row"><button class="ghost-btn" data-media-test>Test it</button><span class="fine" data-media-msg></span></div>
        </div>
        <div class="card" id="appleMusicCard">
          <div class="card-head"><b>Apple Music</b><span class="badge ${md.appleMusic ? 'ok' : ''}">${md.appleMusic ? 'ON' : 'OFF'}</span></div>
          <label class="check"><input type="checkbox" data-media="appleMusic" ${md.appleMusic ? 'checked' : ''}> Agents can play songs, albums and playlists${isMac ? ' from your library and search it' : ' (opens them in Apple Music)'}</label>
          <div class="note">${isMac ? 'Uses the Music app on this Mac. The first time, macOS asks to let Nexus control Music.' : 'Apple Music for Windows can’t be controlled by other apps, so Nexus opens what you asked for in Apple Music. Play, pause and skip work through Now playing.'}</div>
        </div>`; })()}
        <div class="card" id="spotifyCard">
          <div class="card-head"><b>Spotify</b><span class="badge ${s.spotify?.connected ? 'ok' : ''}">${s.spotify?.connected ? 'CONNECTED' + (s.spotify.name ? ' · ' + esc(s.spotify.name).toUpperCase() : '') : 'NOT CONNECTED'}</span></div>
          ${s.spotify?.connected ? `
            <label class="check"><input type="checkbox" data-sp-enable ${s.spotify.enabled !== false ? 'checked' : ''}> Paragon can see what's playing, search, play, queue, skip and change the volume. Other agents can too when you mention music.</label>
            <div class="note">Making a playlist always asks first. ${s.spotify.product && s.spotify.product !== 'premium' ? '<b>Your account isn\'t Premium</b>, so Spotify only lets Nexus search, read what\'s playing and make playlists, not control playback.' : 'Playback control needs Spotify Premium (Spotify\'s rule).'} Try "play some lofi", "what's this song?" or "make me a gym playlist".</div>
            <div class="row"><button class="ghost-btn" data-sp-test>Test</button><button class="ghost-btn" data-sp-off>Disconnect</button><span class="fine" data-sp-msg></span></div>`
          : `
            <div class="note">Connect your own Spotify account. Spotify needs a free developer app for this (two minutes, once):</div>
            <ol class="fine steps">
              <li>Open <a href="https://developer.spotify.com/dashboard" target="_blank">developer.spotify.com/dashboard</a>, sign in, and click <b>Create app</b>.</li>
              <li>Any name and description. For <b>Redirect URI</b> paste <code>http://127.0.0.1:8765/callback</code> and click Add.</li>
              <li>Tick <b>Web API</b>, agree, and Save. Open the app's <b>Settings</b> and copy the <b>Client ID</b>.</li>
              <li>Paste it below and click Connect. Your browser opens Spotify to say yes.</li>
            </ol>
            <div class="row"><input data-sp-id placeholder="Spotify Client ID" value="${esc(s.spotify?.clientId || '')}" spellcheck="false"><button class="ghost-btn" data-sp-connect>Connect</button></div>
            <div class="fine" data-sp-msg>No secret needed. Your sign-in stays on this computer.</div>`}
        </div>
        <div class="card-head" style="margin-top:4px"><b style="letter-spacing:.2em;font-size:11px;color:var(--muted)">MCP CONNECTORS</b>
          <span class="row" style="flex:none"><select id="presetPick"><option value="">Add connector…</option>${conn.presets.map(p => `<option value="${p.preset}">${esc(p.name)}</option>`).join('')}</select></span></div>
        <div id="connEditor"></div>
        ${conn.connectors.length ? '' : '<p class="fine">Connectors give Paragon access to your apps: Gmail, Google Calendar, Drive, Notion, GitHub, files, or any MCP server.</p>'}
        ${conn.connectors.map(c => {
          const st = conn.status[c.id] || {};
          return `<div class="card" data-cid="${c.id}">
            <div class="card-head"><b>${esc(c.name)}</b>${statusBadge(c)}</div>
            ${st.status === 'error' ? `<div class="note err">${esc(st.error)}</div>` : ''}
            ${st.tools?.length ? `<div class="conn-tools">${st.tools.map(esc).join(' · ')}</div>` : ''}
            <div class="row" style="flex-wrap:wrap">
              <label class="check"><input type="checkbox" data-cenable ${c.enabled ? 'checked' : ''}> Enabled</label>
              <label class="check"><input type="checkbox" data-cconfirm ${c.confirmWrites !== false ? 'checked' : ''}> Ask before actions</label>
              <span style="flex:1"></span>
              <button class="ghost-btn" data-cedit>Edit</button>
              <button class="ghost-btn" data-crecon>Reconnect</button>
              <button class="ghost-btn" data-cdel>Remove</button>
            </div></div>`;
        }).join('')}`;
      if (editing) renderEditor();
    }
    function renderEditor() {
      const d = editing;
      const preset = conn.presets.find(p => p.preset === d.preset);
      $('connEditor').innerHTML = `<div class="card" style="border-color:rgba(var(--accent-rgb),.5)">
        <div class="card-head"><b>${d.id ? 'Edit' : 'New'} connector</b><span class="badge">${d.type === 'http' ? 'REMOTE' : 'LOCAL'}</span></div>
        ${preset?.note ? `<div class="note">${esc(preset.note)}</div>` : ''}
        <div class="row"><input id="ceName" placeholder="Name" value="${esc(d.name)}">
          <select id="ceType"><option value="stdio" ${d.type !== 'http' ? 'selected' : ''}>Local command</option><option value="http" ${d.type === 'http' ? 'selected' : ''}>Remote URL (HTTP)</option></select></div>
        ${d.type === 'http' ? `
          <input id="ceUrl" placeholder="https://example.com/mcp" value="${esc(d.url || '')}">
          <label class="field"><span>Headers (one per line, Name: value)</span><textarea class="kv" id="ceHeaders" placeholder="Authorization: Bearer …">${esc(kvToText(d.secrets?.headers, ': '))}</textarea></label>`
        : `
          <input id="ceCmd" placeholder="Command, e.g. npx or uvx" value="${esc(d.command || '')}">
          <label class="field"><span>Arguments (one per line)</span><textarea class="kv" id="ceArgs">${esc((d.args || []).join('\n'))}</textarea></label>
          <label class="field"><span>Environment (one per line, KEY=value) — stored encrypted</span><textarea class="kv" id="ceEnv" placeholder="API_TOKEN=…">${esc(kvToText(d.secrets?.env, '='))}</textarea></label>`}
        <label class="check"><input type="checkbox" id="ceConfirm" ${d.confirmWrites !== false ? 'checked' : ''}> Ask me before Paragon uses actions that change things</label>
        <div class="row" style="justify-content:flex-end"><span class="note" id="ceNote" style="flex:1"></span><button class="ghost-btn" id="ceCancel">Cancel</button><button class="ghost-btn" id="ceSave">Save &amp; connect</button></div>
      </div>`;
      $('ceType').addEventListener('change', () => { collect(); editing.type = $('ceType').value; renderEditor(); });
      $('ceCancel').addEventListener('click', () => { editing = null; renderConnectors(); });
      $('ceSave').addEventListener('click', async () => {
        collect();
        $('ceNote').className = 'note'; $('ceNote').textContent = 'Connecting… (first run of npx/uvx can take a minute)';
        const d2 = editing;
        conn = await api.connectors.save(
          { id: d2.id, name: d2.name, type: d2.type, command: d2.command, args: d2.args, url: d2.url, enabled: true, confirmWrites: d2.confirmWrites, preset: d2.preset },
          { env: d2.secrets.env, headers: d2.secrets.headers });
        editing = null;
        renderConnectors();
      });
    }
    function collect() {
      const d = editing;
      d.name = $('ceName').value.trim() || 'Connector';
      d.confirmWrites = $('ceConfirm').checked;
      if (d.type === 'http') { d.url = $('ceUrl').value.trim(); d.secrets = { ...d.secrets, headers: textToKv($('ceHeaders').value, ':') }; }
      else {
        d.command = $('ceCmd').value.trim();
        d.args = $('ceArgs').value.split('\n').map(x => x.trim()).filter(Boolean);
        d.secrets = { ...d.secrets, env: textToKv($('ceEnv').value, '=') };
      }
    }
    $('tab-connectors').addEventListener('change', async e => {
      const t = e.target;
      if (t.id === 'presetPick' && t.value) {
        const p = conn.presets.find(x => x.preset === t.value);
        editing = { preset: p.preset, name: p.name, type: p.type, command: p.command, args: [...(p.args || [])], url: p.url || '', confirmWrites: true,
          secrets: { env: { ...(p.env || {}) }, headers: { ...(p.headers || {}) } } };
        return renderEditor();
      }
      if (t.dataset.web) {
        const v = t.type === 'checkbox' ? t.checked : t.value;
        await save({ web: { [t.dataset.web]: v } }); ctx.onAgentChange(); return renderConnectors();
      }
      if (t.dataset.apple) { await save({ apple: { [t.dataset.apple]: t.checked } }); return; }
      if (t.hasAttribute('data-sp-enable')) { await api.spotify.enable(t.checked); return; }
      if (t.dataset.media) { await save({ media: { ...(ctx.settings.media || {}), [t.dataset.media]: t.checked } }); return renderConnectors(); }   // 4.2.0
      if (t.dataset.wx) { await save({ weather: { [t.dataset.wx]: t.type === 'checkbox' ? t.checked : t.value } }); return renderConnectors(); }
      const card = t.closest('[data-cid]'); if (!card) return;
      const c = conn.connectors.find(x => x.id === card.dataset.cid);
      if (t.hasAttribute('data-cenable')) conn = await api.connectors.save({ ...c, enabled: t.checked });
      if (t.hasAttribute('data-cconfirm')) conn = await api.connectors.save({ ...c, confirmWrites: t.checked });
      renderConnectors();
    });
    $('tab-connectors').addEventListener('click', async e => {
      const t = e.target;
      if (await handleKeyButtons(t, renderConnectors)) return;
      if (t.matches('[data-sp-connect],[data-sp-test],[data-sp-off]')) {
        const msg = document.querySelector('[data-sp-msg]'), say = (x, err) => { if (msg) { msg.textContent = x; msg.classList.toggle('err', !!err); } };
        if (t.hasAttribute('data-sp-connect')) {
          t.disabled = true; t.textContent = 'Waiting for Spotify…'; say('Say yes in the browser tab that just opened.');
          const r = await api.spotify.connect(document.querySelector('[data-sp-id]').value);
          t.disabled = false; t.textContent = 'Connect';
          if (!r.ok) return say(r.error || 'Didn\'t connect.', true);
          ctx.settings = { ...ctx.settings, spotify: { ...(ctx.settings.spotify || {}), connected: true, name: r.name, product: r.product } }; return renderConnectors();
        }
        if (t.hasAttribute('data-media-test')) { const m = document.querySelector('[data-media-msg]'); m.textContent = 'Checking…'; const r = await api.media.test(); m.textContent = r.ok ? r.text : r.error; m.classList.toggle('err', !r.ok); return; }   // 4.2.0
        if (t.hasAttribute('data-sp-test')) { say('Checking…'); const r = await api.spotify.test(); return say(r.ok ? r.text : r.error, !r.ok); }
        if (t.hasAttribute('data-sp-off')) { if (!t.dataset.sure) { t.dataset.sure = '1'; t.textContent = 'Confirm disconnect'; return; } await api.spotify.disconnect(); ctx.settings = { ...ctx.settings, spotify: { ...(ctx.settings.spotify || {}), connected: false } }; return renderConnectors(); }
      }
      if (t.hasAttribute('data-wxsave')) { await save({ weather: { location: document.querySelector('[data-wxloc]').value.trim() } }); t.textContent = 'Saved'; setTimeout(() => { t.textContent = 'Save'; }, 1200); return; }
      const card = t.closest('[data-cid]'); if (!card) return;
      const c = conn.connectors.find(x => x.id === card.dataset.cid);
      if (t.hasAttribute('data-cedit')) { editing = { ...c, args: [...(c.args || [])], secrets: { env: { ...(c.secrets?.env || {}) }, headers: { ...(c.secrets?.headers || {}) } } }; renderEditor(); $('connEditor').scrollIntoView({ block: 'nearest' }); }
      if (t.hasAttribute('data-crecon')) { t.textContent = 'Connecting…'; conn = await api.connectors.reconnect(c.id); renderConnectors(); }
      if (t.hasAttribute('data-cdel')) { if (t.dataset.sure) { conn = await api.connectors.remove(c.id); renderConnectors(); } else { t.dataset.sure = '1'; t.textContent = 'Confirm remove'; } }
    });

    // ---------- Voice
    let systemVoices = null;
    // Per-agent voices for the engine that's speaking replies (and read-aloud, if it uses that engine).
    function agentVoicesCard(v) {
      const engine = v.tts;
      const label = { system: window.nexusPlatform?.win ? 'Windows voice' : 'macOS voice', elevenlabs: 'ElevenLabs', openai: 'OpenAI' }[engine];
      const opts = engine === 'system' ? (systemVoices || []).map(x => [x.name, `${x.name} · ${x.lang}`])
        : engine === 'elevenlabs' ? boot.voices.eleven.map(x => [x.id, x.name]) : boot.voices.openai.map(x => [x, x]);
      const rows = P().filter(p => !p.legacy).map(p => {
        const cur = v.agentVoices?.[p.id]?.[engine] || '';
        const list = cur && !opts.some(o => o[0] === cur) ? [...opts, [cur, cur]] : opts;
        return `<div class="av-row"><i style="background:${p.color};color:${p.color}"></i><span style="color:${p.color}">${esc(p.handle)}</span>
          <select data-agentvoice="${p.id}"><option value="">Default voice</option>${list.map(([val, l]) => `<option value="${esc(val)}" ${val === cur ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
          <button class="ghost-btn" data-testagent="${p.id}">Test</button></div>`;
      }).join('');
      return `<div class="card">
          <div class="card-head"><b>Agent voices</b><span class="badge">${esc(label.toUpperCase())}</span></div>
          <div class="note">Give each agent its own voice so you can tell them apart by ear. These apply to ${esc(label)}${engine === 'system' ? ' (including read-aloud)' : ''}; switch engines above to set voices for another one.</div>
          <div class="av-list">${rows}</div>
        </div>`;
    }
    // 3.10: Nexus speech minutes left today
    async function paintSpeechUse() {
      const el = $('sttUse'); if (!el || !api.voice.speechUsage) return;
      const r = await api.voice.speechUsage().catch(() => null); if (!r?.ok) { el.textContent = ''; return; }
      const left = Math.max(0, Math.round(((r.limit_seconds || 3600) - (r.seconds || 0)) / 60)), dLeft = Math.max(0, (r.limit_calls || 300) - (r.calls || 0));
      const pct = Math.min(100, Math.round(100 * (r.seconds || 0) / (r.limit_seconds || 3600)));
      el.innerHTML = `<b>Nexus speech today:</b> about ${left} minute${left === 1 ? '' : 's'} left (${dLeft} dictation${dLeft === 1 ? '' : 's'}) <span class="stt-bar"><i style="width:${pct}%"></i></span> Resets ${new Date(r.resets_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}. Your own Groq key isn't limited by this.`;
    }
    // 3.11 (Windows): what "Hey Nexus" last heard, or why it couldn't, so it's never a silent LISTENING
    function wakeHeardHtml(w) {
      const h = w?.heard, eng = w?.engine === 'nexus' ? 'Nexus speech' : w?.engine === 'winrt' ? 'Windows speech (new)' : w?.engine === 'sapi' ? 'Windows speech (classic)' : '';
      const WHY = { MicrophoneUnavailable: 'Windows won’t give Nexus the microphone. Turn on Settings → Privacy & security → Microphone → “Let desktop apps access your microphone”.', AudioQualityFailure: 'The microphone sound is too quiet or noisy. Check the input device in Windows Settings → System → Sound.', UserCanceled: '', NetworkFailure: '', TopicLanguageNotSupported: 'Windows doesn’t have speech for your language. Add it in Settings → Time & language → Speech.', GrammarCompilationFailure: 'Windows couldn’t set up the phrase list.', switching: 'Switched to the classic Windows listener.', exited: 'The listener stopped and restarted.' };
      const line = !h ? 'Nothing heard yet. Say “Hey Nexus” clearly, a little slower than normal.'
        : h.status === 'woke' ? `Last heard “${esc(h.text)}” ${new Date(h.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}, and Quick Ask opened.`
        : h.text && !h.status ? `Heard “${esc(h.text)}” but wasn’t sure enough (${esc(h.confidence)}). Try again a little louder.`
        : `${esc(WHY[h.status] ?? ('Windows said: ' + h.status))}${h.text && h.status ? ' ' + esc(h.text) : ''}`;
      return `<div class="note">${eng ? `<b>${eng}</b> · ` : ''}${line}</div>${wakeMeterHtml(w)}`;
    }
    // 3.12: Hey Nexus confidence meter
    function wakeMeterHtml(w) {
      const hs = (w?.history || []).slice(0, 8); if (!hs.length) return '';
      const t = w.threshold, row = x => { const p = x.conf == null ? null : Math.round(x.conf * 100);
        return `<div class="wk-row"><span class="wk-text">“${esc(x.text)}”</span><span class="wk-bar" title="${p == null ? 'No score from the listener' : p + '% sure'}"><i style="width:${p ?? 0}%" class="${x.woke ? 'ok' : 'no'}"></i>${t ? `<em style="left:${t * 100}%"></em>` : ''}</span><small>${p == null ? (x.woke ? 'woke' : '–') : p + '%'}${x.woke ? ' · woke' : ''}</small></div>`; };
      return `<div class="wk-meter"><b>How sure “Hey Nexus” was</b><small class="dim">Last ${hs.length} things it heard.${t ? ` It wakes above ${Math.round(t * 100)}% (the line).` : ''} Low scores mean speak a little louder or closer to the mic.</small>${hs.map(row).join('')}</div>`;
    }
    async function renderVoice() {
      setTimeout(paintSpeechUse, 0);
      const v = ctx.settings.voice;
      const sel = (name, options, value) => `<select data-voice="${name}">${options.map(([val, label]) =>
        `<option value="${esc(String(val))}" ${String(val) === String(value) ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select>`;
      const WINV = !!window.nexusPlatform?.win;   // 3.9: Windows has no Siri or macOS voices
      const sysOpts = [['', WINV ? 'Windows default voice' : "System Voice (uses Siri if it's your System Voice)"], ...(systemVoices || []).map(x => [x.name, `${x.name} · ${x.lang}`])];
      if (v.systemVoice && !sysOpts.some(o => o[0] === v.systemVoice)) sysOpts.push([v.systemVoice, v.systemVoice]);
      $('tab-voice').innerHTML = `
        <div class="card">
          <div class="card-head"><b>Speech-to-text</b><span class="badge ${boot.helper.built ? 'ok' : ''}">${boot.helper.built ? 'HELPER READY' : 'HELPER NOT BUILT'}</span></div>
          ${sel('stt', [['apple', window.nexusPlatform?.win ? 'Automatic: Nexus speech, or Windows on-device' : 'Apple on-device (private, free)'], ['nexus', 'Nexus speech (free, accurate · needs your Nexus account)'], ['groq', 'Groq Whisper (your own free key)'], ['openai', 'OpenAI transcription'], ['elevenlabs', 'ElevenLabs Scribe']], v.stt)}
          ${window.nexusPlatform?.win && v.stt === 'apple' ? '<div class="note">When you\'re signed in, Nexus uses <b>Nexus speech</b> (Whisper, very accurate, free up to about an hour a day). Your recording is turned into text and not kept. Signed out, it uses Windows\' own recognizer, which often mishears.</div>' : ''}${v.stt === 'nexus' ? '<div class="note">Your recording goes to the Nexus server only to be turned into text, and isn\'t kept. Free up to about an hour a day.</div>' : ''}
          <div class="note" id="sttUse"></div>
          <div class="mic-test"><button class="ghost-btn" id="micTest">🎙 Test my microphone</button><div class="mic-bar"><i id="micLvl"></i></div><span class="note" id="micNote">Talk for a few seconds: the bar should move.</span></div>
          ${boot.helper.built ? '' : '<div class="note">On-device speech needs the NexusCore helper: run <b>npm run build:helper</b>. Until then Nexus falls back to OpenAI or ElevenLabs if a key is stored.</div>'}
        </div>
        <div class="card">
          <div class="card-head"><b>Voice replies &amp; read aloud</b></div>
          ${sel('tts', [['system', WINV ? 'Windows voice (free, on this PC)' : 'macOS voice (Siri-capable, free)'], ['elevenlabs', 'ElevenLabs'], ['openai', 'OpenAI voice']], v.tts)}
          ${v.tts === 'system' ? `${sel('systemVoice', sysOpts, v.systemVoice)}
            <div class="note">${WINV ? 'More natural voices: Windows Settings → Time &amp; language → Speech → Manage voices → add a voice, then pick it above.' : 'To use Siri\'s voice: System Settings → Accessibility → Spoken Content → System Voice → pick a Siri voice, then leave this on "System Voice".'}</div>
            <div class="row"><span class="note" style="flex:none">Rate</span>${sel('rate', [[0, 'Default'], [160, 'Relaxed'], [190, 'Natural'], [220, 'Brisk'], [260, 'Fast']], v.rate)}</div>` : ''}
          ${v.tts === 'elevenlabs' ? `${sel('elevenVoice', [...boot.voices.eleven.map(x => [x.id, x.name]), ...(boot.voices.eleven.some(x => x.id === v.elevenVoice) ? [] : [[v.elevenVoice, 'Custom: ' + v.elevenVoice]])], v.elevenVoice)}
            <div class="row"><input data-voicecustom placeholder="…or paste a custom ElevenLabs voice ID"><button class="ghost-btn" data-setcustom>Use</button></div>` : ''}
          ${v.tts === 'openai' ? sel('openaiVoice', boot.voices.openai.map(x => [x, x]), v.openaiVoice) : ''}
          <div class="row"><button class="ghost-btn" data-testvoice>Test voice</button><span class="note" data-testvoiceout></span></div>
        </div>
        <div class="card">
          <div class="card-head"><b>Read aloud button</b><span class="badge ok">${v.readAloud === 'reply' ? 'SAME AS REPLIES' : 'SIRI / SYSTEM VOICE'}</span></div>
          ${sel('readAloud', [['system', WINV ? 'Windows voice' : 'Siri (macOS System Voice)'], ['reply', 'Same voice as voice replies']], v.readAloud)}
          <div class="note">${WINV ? 'Read aloud uses your Windows voice (Settings → Time &amp; language → Speech).' : 'Apps can\'t pick Siri\'s voice directly; Nexus uses your Mac\'s System Voice. Set it to a Siri voice once: Spoken Content → System Voice.'}</div>
          <label class="check"><input type="checkbox" data-vcheck="readAlong" ${v.readAlong !== false ? 'checked' : ''}> Highlight words as they're read (read-along)</label>
          <div class="row"><button class="ghost-btn" data-spoken>Open Spoken Content settings</button><button class="ghost-btn" data-testread>Test read aloud</button><span class="note" data-testreadout></span></div>
        </div>
        <div class="card">
          <div class="card-head"><b>ElevenLabs key</b><span class="badge ${ctx.keys.elevenlabs ? 'ok' : ''}">${ctx.keys.elevenlabs ? 'KEY STORED' : 'NO KEY'}</span></div>
          ${keyRowHtml('elevenlabs', 'Paste ElevenLabs API key')}
          <div class="note">OpenAI speech uses the OpenAI key from Providers.</div>
        </div>
        <div class="card">
          <div class="card-head"><b>"Hey Nexus"</b><span class="badge ${ctx.wake?.listening ? 'ok' : ''}">${!ctx.wake?.supported ? 'NEEDS HELPER' : ctx.wake?.listening ? 'LISTENING' : ctx.settings.wakeWord ? 'PAUSED' : 'OFF'}</span></div>
          <label class="check"><input type="checkbox" data-wake ${ctx.settings.wakeWord ? 'checked' : ''} ${ctx.wake?.supported ? '' : 'disabled'}> Say "Hey Nexus" to open Quick Ask</label>
          <div class="note ${ctx.wake?.error ? 'err' : ''}">${ctx.wake?.error ? esc(ctx.wake.error) : ctx.wake?.supported ? (WINV ? 'Listens on this PC only. Audio never leaves your computer. Windows shows a microphone icon in the taskbar while it listens.' : 'Listens on this Mac only. Audio never leaves your computer. The orange microphone dot stays on while it listens.') : 'Run <b>npm run build:helper</b> to enable the wake word.'}</div>
          <div class="row"><span class="note" style="flex:none">Wake word</span><select data-voice="wakePhrase"><option value="hey" ${v.wakePhrase !== 'any' ? 'selected' : ''}>"Hey Nexus" only</option><option value="any" ${v.wakePhrase === 'any' ? 'selected' : ''}>"Hey …" or just the name (Nexus, Paragon…)</option></select></div>
          <label class="check"><input type="checkbox" data-wakeagents ${v.wakeAgents !== false ? 'checked' : ''}> "Hey Paragon", "Hey Lyte"… also work, and switch to that agent</label>   <!-- 4.8.3 -->
          ${v.wakePhrase === 'any' ? '<div class="note">Just the name counts when it starts what you say ("Nexus, what\'s the weather?", "Paragon, open Notes"). Lyte and Solis often get heard as "light" and "solace", so say "Hey" with those. It can wake by mistake when you talk about Nexus, so switch back if that happens.</div>' : ''}
          ${WINV ? `<div class="row"><span class="note" style="flex:none">Hey Nexus listens with</span><select data-voice="wakeEngine"><option value="nexus" ${(v.wakeEngine || 'nexus') !== 'windows' ? 'selected' : ''}>Nexus speech (recommended)</option><option value="windows" ${v.wakeEngine === 'windows' ? 'selected' : ''}>Windows speech</option></select></div>
          <div class="note">${(v.wakeEngine || 'nexus') !== 'windows' ? 'Short bursts of speech (about the length of “Hey Nexus”) are checked by Nexus speech. Longer talking and silence are never sent. Each check uses a little of your daily speech time; your own Groq or OpenAI key is used first if you have one.' : 'Windows’ own speech recognition, on this PC only. If it never hears you, switch to Nexus speech.'}</div>` : ''}
          ${ctx.settings.wakeWord ? (WINV ? wakeHeardHtml(ctx.wake) : wakeMeterHtml(ctx.wake)) : ''}
          ${WINV ? '<div class="row"><button class="ghost-btn" id="diagCopy">Copy diagnostics</button><span class="note" id="diagNote">Copies what Nexus knows about Hey Nexus, dictation and the highlight orb on this PC, to send to the Apoji Team.</span></div>' : ''}
        </div>
        <div class="card">
          <div class="card-head"><b>Conversation mode</b><span class="badge ${v.conversation !== false || v.continueConversation ? 'ok' : ''}">${v.continueConversation ? 'ALWAYS' : v.conversation !== false ? 'AFTER "HEY NEXUS"' : 'OFF'}</span></div>
          <label class="check"><input type="checkbox" data-vcheck="conversation" ${v.conversation !== false ? 'checked' : ''}> After "Hey Nexus", keep talking back and forth without saying it again</label>
          <label class="check"><input type="checkbox" data-vcheck="continueConversation" ${v.continueConversation ? 'checked' : ''}> Also when I open Quick Ask with the hotkey (always hands-free)</label>
          <label class="check"><input type="checkbox" data-vcheck="bargeIn" ${v.bargeIn !== false ? 'checked' : ''} ${v.stt === 'apple' ? '' : 'disabled'}> Let me interrupt by talking over Nexus${v.stt === 'apple' ? '' : ' (needs Apple on-device speech)'}</label>
          <label class="check"><input type="checkbox" data-vcheck="speakChatReplies" ${v.speakChatReplies ? 'checked' : ''}> Speak replies in chat when I dictate (⌘D / mic)</label>
          <div class="note">A conversation ends when you say "bye", "goodbye", "sleep" or "thank you" on its own, or stay quiet for a few seconds. Interrupting works best with headphones. "Hey Flash…" or "Ask Neodela…" switches agents.</div>
        </div>
        ${agentVoicesCard(v)}`;
      if (v.tts === 'system' && systemVoices === null) {
        systemVoices = await api.voice.systemVoices();
        if (systemVoices.length && current === 'voice') renderVoice();
      }
    }
    $('tab-voice').addEventListener('change', async e => {
      const t = e.target;
      if (t.hasAttribute('data-wake')) { await save({ wakeWord: t.checked }); ctx.wake = await api.wake.status(); return renderVoice(); }
      if (t.hasAttribute('data-wakeagents')) { await save({ voice: { wakeAgents: t.checked } }); await api.wake.set(!!ctx.settings.wakeWord); ctx.wake = await api.wake.status(); return renderVoice(); }   // 4.8.3
      if (t.dataset.voice === 'wakePhrase') { await save({ voice: { wakePhrase: t.value === 'any' ? 'any' : 'hey' } }); await api.wake.set(!!ctx.settings.wakeWord); ctx.wake = await api.wake.status(); return renderVoice(); }   // 4.0
      if (t.dataset.voice === 'wakeEngine') { await save({ voice: { wakeEngine: t.value } }); await api.wake.set(!!ctx.settings.wakeWord); ctx.wake = await api.wake.status(); return renderVoice(); }   // 3.13: restart the listener
      if (t.dataset.voice) await save({ voice: { [t.dataset.voice]: t.dataset.voice === 'rate' ? +t.value : t.value } });
      else if (t.dataset.vcheck) await save({ voice: { [t.dataset.vcheck]: t.checked } });
      else if (t.dataset.agentvoice) {
        const v = ctx.settings.voice, av = JSON.parse(JSON.stringify(v.agentVoices || {}));
        av[t.dataset.agentvoice] = { ...(av[t.dataset.agentvoice] || {}), [v.tts]: t.value };
        if (!t.value) delete av[t.dataset.agentvoice][v.tts];
        await save({ voice: { agentVoices: av } });
      }
      renderVoice();
    });
    // 3.8: microphone test — records through Nexus itself for 6 seconds and shows the level and which mic it is
    let micTesting = null;
    async function micTest() {
      if (micTesting) return;
      const note = t => { if ($('micNote')) $('micNote').textContent = t; };
      let stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
      catch { return note(window.nexusPlatform?.win ? '✕ Nexus can’t use the microphone. Windows Settings → Privacy & security → Microphone → turn on “Let desktop apps access your microphone”.' : '✕ Nexus can’t use the microphone. System Settings → Privacy & Security → Microphone → turn on Nexus ’28.'); }
      const ac = new AudioContext(), an = ac.createAnalyser(); an.fftSize = 1024; ac.createMediaStreamSource(stream).connect(an);
      const buf = new Float32Array(an.fftSize), t0 = performance.now(); let peak = 0;
      const label = stream.getAudioTracks()[0]?.label || 'your microphone';
      note(`Listening on ${label}…`);
      micTesting = true;
      const tick = () => {
        an.getFloatTimeDomainData(buf); let sum = 0; for (const v of buf) sum += v * v; const lvl = Math.min(1, Math.sqrt(sum / buf.length) * 12); peak = Math.max(peak, lvl);
        if ($('micLvl')) $('micLvl').style.width = Math.round(lvl * 100) + '%';
        if (performance.now() - t0 < 6000) return requestAnimationFrame(tick);
        stream.getTracks().forEach(t => t.stop()); ac.close().catch(() => {}); micTesting = null; if ($('micLvl')) $('micLvl').style.width = '0';
        note(peak > 0.25 ? `✓ ${label} works and hears you well.` : peak > 0.05 ? `⚠ ${label} hears you, but quietly. Move closer or turn up the input level in your sound settings.` : `✕ No sound from ${label}. Pick the right input in your ${window.nexusPlatform?.win ? 'Windows Settings → System → Sound' : 'System Settings → Sound → Input'}.`);
      };
      requestAnimationFrame(tick);
    }
    $('tab-voice').addEventListener('click', async e => {
      if (e.target.id === 'diagCopy') { const r = await api.diag.copy(); if ($('diagNote')) $('diagNote').textContent = r?.ok ? '✓ Copied. Paste it in a message to the Apoji Team.' : 'Couldn’t copy.'; return; }
      if (e.target.closest('#micTest')) return micTest();
      const t = e.target;
      if (await handleKeyButtons(t, renderVoice)) return;
      if (t.dataset.setcustom !== undefined) {
        const id = document.querySelector('[data-voicecustom]').value.trim();
        if (id) { await save({ voice: { elevenVoice: id } }); renderVoice(); }
      } else if (t.dataset.spoken !== undefined) {
        api.voice.openSpokenContent();
      } else if (t.dataset.testread !== undefined) {
        const out = document.querySelector('[data-testreadout]');
        out.className = 'note'; out.textContent = 'Reading…';
        const r = await ctx.speaker.speak('This is how Nexus reads replies aloud.', 'read');
        out.className = 'note ' + (r.ok === false ? 'err' : 'ok'); out.textContent = r.ok === false ? r.error : 'Done.';
      } else if (t.dataset.testagent) {
        const p = P().find(x => x.id === t.dataset.testagent);
        t.textContent = '…';
        await ctx.speaker.speak(`Hi, I'm ${p.handle}. This is my voice.`, undefined, { persona: p.id });
        t.textContent = 'Test';
      } else if (t.dataset.testvoice !== undefined) {
        const out = document.querySelector('[data-testvoiceout]');
        out.className = 'note'; out.textContent = 'Speaking…';
        ctx.orb.setMode('speaking');
        const r = await ctx.speaker.speak(`Nexus online. ${ctx.active().handle} standing by.`);
        ctx.orb.setMode('idle');
        out.className = 'note ' + (r.ok === false ? 'err' : 'ok');
        out.textContent = r.ok === false ? r.error : 'Done.';
      }
    });

    // ---------- Mac: Accessibility, Explain this, clipboard history, app actions, file finder, Watch mode
    const prettyKeys = a => String(a || '').replace('CommandOrControl', '⌘').replace('Command', '⌘').replace('Control', '⌃').replace('Alt', '⌥').replace('Shift', '⇧').replace(/\+/g, '');
    async function renderMac() {
      const s = ctx.settings;
      const ax = await api.mac.axStatus();
      const clips = await api.clip.list();
      const onOff = (k, on, label) => `<label class="check"><input type="checkbox" data-mac="${k}" ${on ? 'checked' : ''}> ${label}</label>`;
      const judges = core().filter(p => !p.agentic);
      $('tab-mac').innerHTML = `
        <div class="card" id="axCard">
          <div class="card-head"><b>Explain this</b><span class="badge ${ax.trusted ? 'ok' : ''}">${window.nexusPlatform?.win ? 'READY' : ax.trusted ? 'ACCESSIBILITY ON' : 'NEEDS ACCESSIBILITY'}</span></div>
          <div class="note">Highlight text in any app and press <kbd>${esc(prettyKeys(s.hotkeyExplain) || 'not set')}</kbd>. Quick Chat opens with it, plus one-tap Explain, Simplify, Summarize, Rewrite, Fix grammar, Translate and Define. You can also say "Hey Nexus, explain this."</div>
          ${ax.trusted ? '' : `<div class="note">macOS needs you to allow this once: System Settings → Privacy &amp; Security → Accessibility → turn on <b>Nexus '28</b>. If the app's already listed but it doesn't work, remove it with − and add it again (this happens after updates).</div>
          <div class="row"><button class="ghost-btn" data-axopen>Open Accessibility settings</button><button class="ghost-btn" data-axrecheck>Check again</button></div>`}
          <div class="note">${window.nexusPlatform?.win ? 'Nexus copies what you highlighted with a quick Ctrl+C, then puts your clipboard back right after.' : "Nexus reads the selection through Accessibility. Apps that don't share it get a quick ⌘C instead, and your clipboard is put back right after."}</div>
        </div>
        <div class="card">
          <div class="card-head"><b>Clipboard history</b><span class="badge ${s.clipboard?.history !== false ? 'ok' : ''}">${s.clipboard?.history !== false ? clips.length + ' ITEMS' : 'OFF'}</span></div>
          ${onOff('clipboard.history', s.clipboard?.history !== false, 'Remember the last 50 things I copy (text only)')}
          <div class="note">Kept in memory on this Mac only: never saved to disk, never synced, gone when Nexus quits. Passwords from password managers are skipped. Open it with the 📋 button in Quick Chat or ⌘K → "Paste from clipboard history", or ask "what did I copy earlier?"</div>
          <div class="row"><button class="ghost-btn" data-clipclear ${clips.length ? '' : 'disabled'}>Clear history</button><span class="note" data-clipout></span></div>
        </div>
        <div class="card">
          <div class="card-head"><b>App actions</b><span class="badge ok">PARAGON</span></div>
          ${onOff('macActions.enabled', s.macActions?.enabled !== false, 'Let Paragon do things on my Mac')}
          <div class="note">${window.nexusPlatform?.win ? 'Open apps (Start menu and Store apps), links and files, set the volume, switch dark mode, play/pause/skip whatever is playing, start timers, and copy text for you.' : 'Open apps, links and files, run your Apple Shortcuts, set the volume, switch dark mode, play/pause/skip in Spotify or Music, start timers, and copy text for you.'} Paragon <b>always shows an approval card first</b>. Try "open Notes", "run my Morning shortcut", or "set a 25 minute focus timer".</div>
          ${window.nexusPlatform?.win ? '' : `<div class="note">The first time, macOS may ask to let Nexus control Music, Spotify or System Events. That's expected.</div>`}
        </div>
        <div class="card">
          <div class="card-head"><b>File finder</b><span class="badge ${s.files?.enabled !== false ? 'ok' : ''}">${s.files?.enabled !== false ? 'SPOTLIGHT' : 'OFF'}</span></div>
          ${onOff('files.enabled', s.files?.enabled !== false, 'Let agents find files on my Mac with Spotlight')}
          <div class="note">Searches your home folder by name and contents. Paragon can look any time; other agents only when you ask them to find a file. Reading a file's contents always asks first. In the chat window, ⌘K → type a file name to open it.</div>
        </div>
        <div class="card">
          <div class="card-head"><b>Watch mode</b><span class="badge ok">LOW AI USE</span></div>
          <div class="note">Watch a window and get a notification when something happens: "tell me when the upload finishes", "tell me when it says "Build succeeded"". Nexus reads the window on this Mac each check and only asks AI when the text changed (at most every 30 s). With words in "quotes" it never needs AI.</div>
          <div class="row"><span class="note" style="flex:none">Default check</span><select data-watch="interval">${[[5, 'every 5 s'], [15, 'every 15 s'], [30, 'every 30 s'], [60, 'every minute']].map(([v, l]) => `<option value="${v}" ${+s.watch?.interval === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
            <span class="note" style="flex:none">for</span><select data-watch="minutes">${[[10, '10 min'], [30, '30 min'], [60, '1 hour'], [120, '2 hours'], [240, '4 hours']].map(([v, l]) => `<option value="${v}" ${+s.watch?.minutes === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
          <div class="row"><span class="note" style="flex:none">Agent that checks</span><select data-watch="judge">${judges.map(p => `<option value="${p.id}" ${s.watch?.judge === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
            <span class="note" style="flex:1">Flash is unlimited on the free key, so it's the default.</span></div>
          <div class="row"><button class="ghost-btn" data-watchnew>Watch a window…</button></div>
        </div>`;
    }
    $('tab-mac').addEventListener('change', async e => {
      const t = e.target;
      if (t.dataset.mac) { const [k, f] = t.dataset.mac.split('.'); await save({ [k]: { [f]: t.checked } }); return renderMac(); }
      if (t.dataset.watch) { const v = t.dataset.watch === 'judge' ? t.value : +t.value; await save({ watch: { [t.dataset.watch]: v } }); }
    });
    $('tab-mac').addEventListener('click', async e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.axopen !== undefined) { await api.mac.axOpen(); setTimeout(renderMac, 4000); }
      if (t.dataset.axrecheck !== undefined) renderMac();
      if (t.dataset.clipclear !== undefined) { await api.clip.clear(); renderMac(); }
      if (t.dataset.watchnew !== undefined) { close(); ctx.openWatch?.(); }
    });

    // ---------- Features: handoff, huddle defaults, custom @features, what each built-in one does
    const OUTPUTS = [['', 'Just text'], ['steps', 'Checklist'], ['quiz', 'Quiz'], ['flashcards', 'Flashcards'], ['ideas', 'Idea board'], ['chart', 'Chart + risks'], ['logic', 'Logic tree'], ['insights', 'Insight cards'], ['envision', 'Sketch + palette'], ['next', 'Follow-up chips']];
    let cfEdit = null;
    function renderFeatures() {
      const s = ctx.settings, ho = s.handoff || {}, hu = s.huddle || {};
      const cores = core();
      const cat = ctx.catalog || [];
      const builtin = cat.filter(f => !f.custom && (!f.apex || (ctx.personas || []).some(p => p.apex))), mine = cat.filter(f => f.custom);   // Apex features only show if you have Axiom
      const holders = id => cores.filter(p => (p.features || []).includes(id));
      const chk = (name, val, on, label, color) => `<label class="pill-check"><input type="checkbox" data-${name}="${esc(val)}" ${on ? 'checked' : ''}><span ${color ? `style="--c:${color}"` : ''}>${esc(label)}</span></label>`;
      const f = cfEdit || { id: '', desc: '', instruction: '', web: false, chats: false, output: '', agents: ['all'] };
      $('tab-features').innerHTML = `
        <div class="card">
          <div class="card-head"><b>Agent handoff</b><span class="badge ${ho.enabled !== false ? 'ok' : ''}">${ho.enabled !== false ? 'ON' : 'OFF'}</span></div>
          <label class="check"><input type="checkbox" id="hoOn" ${ho.enabled !== false ? 'checked' : ''}> Let quick agents hand a message to a stronger one when it's too much for them</label>
          <div class="row">${cores.filter(p => p.id !== 'paragon').map(p => chk('hofrom', p.id, (ho.from || ['flash', 'lyte']).includes(p.id), p.handle, p.color)).join('')}</div>
          <div class="note">They hand off to Paragon (research, tools, actions; needs your own key), Neodela (deep reasoning, long writing) or Lyte. You'll see "↪ Flash handed this to Neodela" on the reply.</div>
        </div>
        <div class="card">
          <div class="card-head"><b>Huddle &amp; debate</b><span class="badge ok">AGENTS TOGETHER</span></div>
          <div class="note">Type <b>@huddle</b> and a question (or @mention two or more agents) and they answer side by side, then one sums up. Type <b>@debate</b> and a topic, or use ⋯ → Start a debate.</div>
          <div class="row"><span class="note" style="flex:none">Default huddle</span>${cores.map(p => chk('hu', p.id, (hu.agents || []).includes(p.id), p.handle, p.color)).join('')}</div>
          <div class="row"><span class="note" style="flex:none">Sums it up</span><select id="huSynth">${cores.map(p => `<option value="${p.id}" ${hu.synth === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
        </div>
        <div class="card" id="customFeatCard">
          <div class="card-head"><b>Your @features</b><span class="badge">${mine.length} MADE</span></div>
          ${mine.length ? `<div class="cf-list">${mine.map(m => `<div class="cf-item"><b>@${esc(m.id)}</b><small>${esc(m.desc)}${m.output ? ' · ' + esc((OUTPUTS.find(o => o[0] === m.output) || [])[1] || '') : ''}${m.web ? ' · web' : ''}</small><span class="cf-ag">${m.agents.includes('all') ? 'all agents' : m.agents.map(a => esc(P().find(p => p.id === a)?.handle || a)).join(', ')}</span><button class="ghost-btn" data-cfedit="${esc(m.id)}">Edit</button><button class="ghost-btn danger" data-cfdel="${esc(m.id)}">Delete</button></div>`).join('')}</div>` : '<div class="note">Make your own @feature: give it a name and tell the agent what to do. Pick a widget and it renders as a checklist, quiz, flashcards, chart…</div>'}
          <div class="cf-form">
            <div class="row"><input id="cfId" maxlength="24" placeholder="Name, e.g. Haiku" value="${esc(f.id)}" ${cfEdit ? 'disabled' : ''}><input id="cfDesc" maxlength="80" placeholder="Short description" value="${esc(f.desc)}"></div>
            <textarea id="cfInstr" rows="3" placeholder="What should the agent do when you type @Name? e.g. Answer as a haiku, then explain it in one line.">${esc(f.instruction || '')}</textarea>
            <div class="row"><span class="note" style="flex:none">Shows as</span><select id="cfOut">${OUTPUTS.map(([v, l]) => `<option value="${v}" ${f.output === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
              <label class="check"><input type="checkbox" id="cfWeb" ${f.web ? 'checked' : ''}> Search the web</label><label class="check"><input type="checkbox" id="cfChats" ${f.chats ? 'checked' : ''}> Search my past chats</label></div>
            <div class="row"><span class="note" style="flex:none">Agents</span>${chk('cfag', 'all', f.agents.includes('all'), 'All')}${P().filter(p => !p.legacy).map(p => chk('cfag', p.id, f.agents.includes(p.id), p.handle, p.color)).join('')}</div>
            <div class="row"><button class="ghost-btn" id="cfSave">${cfEdit ? 'Save changes' : 'Add @feature'}</button>${cfEdit ? '<button class="ghost-btn" id="cfCancel">Cancel</button>' : ''}<span class="note" id="cfNote" style="flex:1"></span></div>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><b>Built-in @features</b><span class="badge ok">${builtin.length} · ALL DO SOMETHING</span></div>
          <div class="note">Type @ in the chat to use one on a message. Each agent has its own set.</div>
          <div class="bf-list">${builtin.map(b => `<div class="bf-item"><b>@${esc(b.id)}</b><span>${esc(b.does || b.desc)}</span><span class="bf-ag">${holders(b.id).map(p => `<i title="${esc(p.name)}" style="background:${p.color}"></i>`).join('')}</span></div>`).join('')}</div>
        </div>`;
    }
    $('tab-features').addEventListener('change', async e => {
      const t = e.target;
      if (t.id === 'hoOn') { await save({ handoff: { enabled: t.checked } }); return renderFeatures(); }
      if (t.dataset.hofrom !== undefined) { const from = [...document.querySelectorAll('[data-hofrom]')].filter(x => x.checked).map(x => x.dataset.hofrom); await save({ handoff: { from } }); }
      if (t.dataset.hu !== undefined) {
        let agents = [...document.querySelectorAll('[data-hu]')].filter(x => x.checked).map(x => x.dataset.hu);
        if (agents.length > 4) { t.checked = false; agents = agents.filter(a => a !== t.dataset.hu); }
        await save({ huddle: { agents } });
      }
      if (t.id === 'huSynth') await save({ huddle: { synth: t.value } });
      if (t.dataset.cfag === 'all' && t.checked) document.querySelectorAll('[data-cfag]').forEach(x => { if (x.dataset.cfag !== 'all') x.checked = false; });
      else if (t.dataset.cfag && t.checked) document.querySelector('[data-cfag="all"]').checked = false;
    });
    $('tab-features').addEventListener('click', async e => {
      const t = e.target.closest('button'); if (!t) return;
      const list = (ctx.settings.customFeatures || []).slice();
      if (t.dataset.cfedit) { cfEdit = list.find(x => x.id === t.dataset.cfedit) || null; renderFeatures(); $('cfInstr')?.focus(); return; }
      if (t.dataset.cfdel) { await save({ customFeatures: list.filter(x => x.id !== t.dataset.cfdel) }); cfEdit = null; return setTimeout(renderFeatures, 50); }
      if (t.id === 'cfCancel') { cfEdit = null; return renderFeatures(); }
      if (t.id === 'cfSave') {
        const id = (cfEdit ? cfEdit.id : $('cfId').value).replace(/[^A-Za-z0-9]/g, '');
        const agents = [...document.querySelectorAll('[data-cfag]')].filter(x => x.checked).map(x => x.dataset.cfag);
        const item = { id, desc: $('cfDesc').value.trim(), instruction: $('cfInstr').value.trim(), output: $('cfOut').value, web: $('cfWeb').checked, chats: $('cfChats').checked, agents: agents.length ? agents : ['all'] };
        const note = m => { $('cfNote').className = 'note err'; $('cfNote').textContent = m; };
        if (id.length < 2) return note('Give it a name (letters and numbers).');
        if (!item.instruction) return note('Tell the agent what to do.');
        if (!cfEdit && (ctx.catalog || []).some(c => c.id.toLowerCase() === id.toLowerCase())) return note(`@${id} already exists.`);
        if (P().some(p => p.handle === id.toLowerCase()) || ['huddle', 'debate', 'all'].includes(id.toLowerCase())) return note(`@${id} is taken.`);
        const next = cfEdit ? list.map(x => x.id === cfEdit.id ? item : x) : [...list, item];
        const r = await save({ customFeatures: next });
        if (!(r.settings.customFeatures || []).some(x => x.id === id)) return note("Couldn't save that feature.");
        cfEdit = null; setTimeout(renderFeatures, 60);
      }
    });

    // ---------- Beta: channel, sign-up, early features, phone companion, admin preview
    const CH = { stable: ['STABLE', 'Regular'], beta: ['BETA TESTER', 'Beta tester'], admin: ['ADMIN', 'Admin'] };
    // ---------- 3.10 Training: help train Nexus, what it learned, and your own rules
    async function renderTraining() {
      const acct = ctx.cloud?.account || {};
      const st = acct.signedIn ? await api.training.state().catch(() => ({})) : {};
      const rules = ctx.settings.myRules || [];
      const consent = !acct.signedIn ? `<div class="card"><div class="card-head"><b>🧠 Help train Nexus</b></div><div class="note">Sign in (Settings → Profile) to help train Nexus and to get what it learns.</div></div>`
        : `<div class="card" id="trainCard"><div class="card-head"><b>🧠 Help train Nexus</b><span class="badge ${st.on ? 'ok' : ''}">${st.tester ? 'ALWAYS ON · BETA TESTER' : st.on ? 'SHARING' : 'OFF'}</span></div>
          <div class="note">${st.tester ? 'Beta testers always share their chats to help train Nexus: it\'s part of getting features early. To stop, leave the beta program.' : 'Share your chats to help make Nexus smarter for everyone. Saying no doesn\'t change anything else in Nexus.'}</div>
          <ul class="aw-truth"><li>What's shared: your question, the answer, the agent and model, and any 👍 / 👎 or better answer you give.</li><li>Removed first, on this computer: emails, phone numbers, keys, passwords, card-like numbers and link tokens.</li><li>Never shared: incognito chats, Axiom, files, pictures and your memory.</li><li>The Apoji Team reviews examples; the good ones become lessons every agent follows.</li></ul>
          <div class="row">${st.tester ? '' : st.on ? '<button class="ghost-btn" id="trOff">Stop sharing</button>' : '<button class="ghost-btn primary" id="trOn">Share my chats (+100 Cirkts)</button>'}<button class="link-btn" id="trDel">Delete everything I shared${st.examples ? ` (${st.examples})` : ''}</button><span class="note" id="trNote" style="flex:1">${st.examples ? `You've shared ${st.examples} example${st.examples === 1 ? '' : 's'}${st.helped ? `; ${st.helped} became lessons. Thank you!` : '.'} <button class="link-btn" data-goto="knowledge">See all of them →</button>` : ''}</span></div>
          ${st.on ? '<div class="note">Tip: 👍 / 👎 and ✏️ under answers make your examples much more useful.</div>' : ''}</div>`;
      $('tab-training').innerHTML = consent + `
        <div class="card" id="learnedCard"><div class="card-head"><b>📚 What Nexus learned</b><span class="badge" id="lnBadge">…</span></div><div id="lnList" class="note">${acct.signedIn ? 'Loading…' : 'Sign in to see what Nexus learned.'}</div>
          <div class="note">Answers that follow a lesson show a <span class="fb lesson">📚 lesson</span> chip.</div></div>
        <div class="card" id="rulesCard"><div class="card-head"><b>✍ Your own rules</b><span class="badge">${rules.length}/20</span></div>
          <div class="note">Rules every agent follows in every answer, just for you. For example “Always use metric units” or “Explain things like I'm 15”.</div>
          <div class="rule-list">${rules.map((r, i) => `<div class="rule-row"><span>${esc(r)}</span><button class="link-btn" data-delrule="${i}">Remove</button></div>`).join('') || '<div class="note">No rules yet.</div>'}</div>
          <div class="row"><input id="ruleIn" maxlength="200" placeholder="Add a rule, e.g. Keep answers under 5 sentences" style="flex:1"><button class="ghost-btn primary" id="ruleAdd">Add</button></div></div>`;
      if (acct.signedIn) api.training.news().then(r => {
        const list = r?.list || [], el = $('lnList'); if (!el) return;
        // 3.12: every lesson you get, including ones admins are still trying (they never showed up here before)
        const ls = Array.isArray(r?.lessons) ? r.lessons : null;
        if (ls) {
          $('lnBadge').textContent = ls.length ? `${ls.length} LESSON${ls.length === 1 ? '' : 'S'}` : 'NOTHING YET';
          const groups = []; for (const l of ls) { const k = l.push ? 'p' + l.push : 'trial'; let g = groups.find(x => x.k === k); if (!g) groups.push(g = { k, title: l.push ? (l.title || 'Lessons') : 'Being tried by the Apoji Team', stage: l.push ? l.stage : 'admin', at: l.pushed_at || l.at, items: [] }); g.items.push(l); }
          const stageL = { admin: 'admins only', beta: 'beta testers', all: 'everyone' };
          el.innerHTML = ls.length ? groups.map(g => `<div class="ln-item"><b>${esc(g.title)}</b> <small>${g.at ? new Date(g.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' · ' : ''}${g.items.length} lesson${g.items.length === 1 ? '' : 's'} · ${esc(stageL[g.stage] || g.stage)}</small>
            <ul>${g.items.map(l => `<li>${esc(l.rule || ('Answers like: ' + l.q))}${l.agent ? ` <small>${esc(l.agent)}</small>` : ''}</li>`).join('')}</ul>${g.k === 'trial' ? '<div class="note">You see these because you\'re an admin. Everyone else gets them once they\'re pushed.</div>' : ''}</div>`).join('')
            : 'Nothing yet. When the Apoji Team pushes new lessons, they show up here (and you get a notification).';
          return;
        }
        $('lnBadge').textContent = list.length ? `${list.reduce((n, x) => n + (x.lessons || 0), 0)} LESSONS` : 'NOTHING YET';
        el.innerHTML = list.length ? list.map(x => `<div class="ln-item"><b>${esc(x.title)}</b> <small>${new Date(x.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · ${x.lessons} lesson${x.lessons === 1 ? '' : 's'}</small>${x.note ? `<div>${esc(x.note)}</div>` : ''}${(x.rules || []).length ? `<ul>${x.rules.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}</div>`).join('') : 'Nothing yet. When the Apoji Team pushes new lessons, they show up here (and you get a notification).';
      });
    }
    $('tab-training').addEventListener('click', async e => {
      const t = e.target;
      if (t.id === 'trOn' || t.id === 'trOff') { const r = await api.training.consent(t.id === 'trOn'); if (!r.ok && $('trNote')) { $('trNote').textContent = r.error; return; } return renderTraining(); }
      if (t.dataset.goto) return switchTab(t.dataset.goto);   // 4.8.5
      if (t.id === 'trDel') { if (!confirm('Delete every chat example you shared for training? This can’t be undone.')) return; const r = await api.training.remove(); if ($('trNote')) $('trNote').textContent = r.ok ? `✓ Deleted ${r.deleted}.` : r.error; return; }
      if (t.id === 'ruleAdd') { const v = $('ruleIn').value.trim(); if (!v) return; await save({ myRules: [...(ctx.settings.myRules || []), v] }); return renderTraining(); }
      if (t.dataset.delrule !== undefined) { const r = [...(ctx.settings.myRules || [])]; r.splice(+t.dataset.delrule, 1); await save({ myRules: r }); return renderTraining(); }
    });
    $('tab-training').addEventListener('keydown', e => { if (e.target.id === 'ruleIn' && e.key === 'Enter') { e.preventDefault(); $('ruleAdd').click(); } });
    // ---------- 4.8.5 Always On, the shorter local prompt, Hermes Agent, Obsidian and Safari
    function n485AlwaysOnCard() {
      setTimeout(paintAlwaysOn, 0);
      return `<div class="card" id="alwaysOnCard"><div class="card-head"><b>⚡ Always On</b><span class="badge" id="aoBadge">${ctx.settings.alwaysOn ? 'ON' : 'OFF'}</span></div>
        <label class="check"><input type="checkbox" id="aoToggle" ${ctx.settings.alwaysOn ? 'checked' : ''}> Say yes to every “Allow?” card for me</label>
        <div class="note">Agents go ahead without stopping to ask. Everything Always On allows is listed in the chat (⚡) and in Activity log → Always On, with an <b>Undo</b> button when Nexus can undo it, or the steps to undo it yourself when it can't. Axiom's Blueprints and anything that spends money still ask.</div>
        <div class="note" id="aoToday"></div></div>`;
    }
    async function paintAlwaysOn() { const st = await api.alwaysOn.state().catch(() => null); if (!st) return; if ($('aoBadge')) $('aoBadge').textContent = st.on ? 'ON' : 'OFF'; if ($('aoBadge')) $('aoBadge').className = 'badge ' + (st.on ? 'ok' : ''); if ($('aoToday')) $('aoToday').textContent = st.today ? `Today it allowed ${st.today} thing${st.today === 1 ? '' : 's'}.` : ''; }
    function n485AlwaysOnLog() {
      setTimeout(paintAlwaysOnLog, 0);
      return `<div class="card" id="aoLogCard"><div class="card-head"><b>⚡ Always On</b><span class="badge" id="aoLogBadge">…</span></div><div id="aoLog" class="kb-list note">Loading…</div>
        <div class="row"><label class="check" style="flex:1"><input type="checkbox" id="aoToggle2" ${ctx.settings.alwaysOn ? 'checked' : ''}> Always On</label><button class="link-btn" id="aoClear">Clear this list</button></div></div>`;
    }
    async function paintAlwaysOnLog() {
      const el = $('aoLog'); if (!el) return;
      const st = await api.alwaysOn.state().catch(() => ({ list: [] }));
      $('aoLogBadge').textContent = `${st.list.length} ALLOWED${st.on ? ' · ON' : ''}`;
      el.innerHTML = st.list.length ? st.list.map(e => `<div class="kb-row"><span class="kb-k">${e.undone ? '↶' : e.status === 'failed' ? '⚠️' : '⚡'}</span>
          <div class="kb-main"><b>${esc(e.label)}</b>${e.detail ? `<div>${esc(e.detail)}</div>` : ''}${e.summary ? `<div style="opacity:.8">${esc(e.summary)}</div>` : ''}
          ${!e.canUndo && !e.undone && e.how ? `<div class="note">How to undo it: ${esc(e.how)}</div>` : ''}<small>${new Date(e.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · ${esc(e.persona || '')}${e.source === 'background' ? ' · in the background' : ''}${e.undone ? ' · undone' : e.status === 'failed' ? ' · it failed, so nothing changed' : ''}</small></div>
          ${e.canUndo ? `<button class="ghost-btn" data-aoundo="${esc(e.id)}">Undo</button>` : ''}</div>`).join('')
        : '<div class="note">Nothing yet. When Always On is on, everything it allows shows up here.</div>';
    }
    api.alwaysOn?.onChange?.(() => { if ($('settings').hidden) return; if (current === 'activity') paintAlwaysOnLog(); if (current === 'permissions') paintAlwaysOn(); });
    for (const tab of ['tab-permissions', 'tab-activity']) {
      $(tab)?.addEventListener('change', async e => { if (e.target.id === 'aoToggle' || e.target.id === 'aoToggle2') { await api.alwaysOn.set(e.target.checked); ctx.settings.alwaysOn = e.target.checked; paintAlwaysOn(); paintAlwaysOnLog(); } });
      $(tab)?.addEventListener('click', async e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.aoundo) { b.disabled = true; const r = await api.alwaysOn.undo(b.dataset.aoundo); if (!r.ok) { b.disabled = false; b.textContent = String(r.error || 'Couldn\'t undo').slice(0, 60); return; } paintAlwaysOnLog(); }
        if (b.id === 'aoClear') { if (!confirm('Clear the Always On list? (Nothing is undone.)')) return; await api.alwaysOn.clear(); paintAlwaysOnLog(); }
      });
    }
    function n485LeanCard() {
      const on = ctx.settings.localLean !== false;
      return `<div class="card" id="leanCard"><div class="card-head"><b>⚡ Faster local models</b><span class="badge ${on ? 'ok' : ''}">${on ? 'SHORT PROMPT' : 'FULL PROMPT'}</span></div>
        <label class="check"><input type="checkbox" data-lean ${on ? 'checked' : ''}> Shorter prompt for local models (LM Studio, Ollama, llama.cpp, Home Server)</label>
        <div class="note">A model on your computer has to read the whole prompt before it writes a word. With this on, an agent on a local model gets its personality in brief and only the few tools your message needs (about a tenth of the usual), so answers start much sooner. Models online always get the full prompt.</div></div>`;
    }
    function n485HermesCard() {
      setTimeout(paintHermes, 0);
      return `<div class="card" id="hermesCard"><div class="card-head"><b>☤ Hermes Agent</b><span class="badge" id="hmBadge">CHECKING…</span></div>
        <div class="note">Your Hermes Agent (Nous Research), built into Nexus: pick <b>Hermes Agent (local)</b> for any agent in Agents and that agent answers through Hermes (its own tools, skills, memory and bots; one Hermes session per chat), and Paragon can hand Hermes a job (ask_hermes).</div>
        <div class="note" id="hmAdvice"></div>
        <div class="row"><button class="ghost-btn primary" id="hmImport">Use my Hermes key</button><button class="ghost-btn" id="hmCheck">Check again</button><span class="note" id="hmNote" style="flex:1"></span></div></div>`;
    }
    async function paintHermes() {
      const st = await api.hermes.status().catch(() => null); if (!st || !$('hmBadge')) return;
      $('hmBadge').textContent = !st.installed ? 'NOT INSTALLED' : !st.api ? 'API SERVER OFF' : st.keyOk ? 'CONNECTED' : st.hasKey ? 'KEY REFUSED' : 'RUNNING · NO KEY';
      $('hmBadge').className = 'badge ' + (st.keyOk ? 'ok' : st.api ? '' : 'err');
      $('hmAdvice').textContent = st.advice || '';
      $('hmImport').hidden = !st.installed || !!st.keyOk;
    }
    $('tab-providers')?.addEventListener('change', async e => { if (e.target.dataset.lean !== undefined) { await save({ localLean: e.target.checked }); renderProviders(); } });
    $('tab-providers')?.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'hmCheck') { $('hmBadge').textContent = 'CHECKING…'; return paintHermes(); }
      if (b.id === 'hmImport') { b.disabled = true; const r = await api.hermes.importKey(); b.disabled = false; $('hmNote').textContent = r.ok ? '✓ Key copied from ~/.hermes/.env.' : r.error; return paintHermes(); }
    });
    function n485Connectors() {
      setTimeout(paintN485Connectors, 0);
      return `<div class="card" id="obsidianCard"><div class="card-head"><b>🟣 Obsidian</b><span class="badge" id="obBadge">…</span></div>
          <div class="note">Agents can search and read the notes in your vault, and add to them (they ask first). Works right on the vault folder, so Obsidian doesn't even need to be open. Just mention your notes or Obsidian in a chat.</div>
          <div class="row" id="obVaults"></div>
          <div class="row"><button class="ghost-btn" id="obPick">Pick a vault folder…</button><button class="link-btn" id="obOff" hidden>Disconnect</button><span class="note" id="obNote" style="flex:1"></span></div></div>
        <div class="card" id="safariCard"><div class="card-head"><b>🧭 Safari</b><span class="badge" id="sfBadge">…</span></div>
          <div class="note">Nexus '28 for Safari answers right in its popup (or on the page from the right-click menu), with Nexus working in the background. The first time, Nexus asks you to allow it. Only extensions on this computer can talk to Nexus this way.</div>
          <div class="row"><label class="check" style="flex:1"><input type="checkbox" id="sfToggle"> Let the Safari extension ask Nexus in the background</label><button class="link-btn" id="sfForget" hidden>Forget the extension</button></div>
          <div class="note" id="sfNote"></div></div>`;
    }
    async function paintN485Connectors() {
      const ob = await api.obsidian.state().catch(() => null);
      if (ob && $('obBadge')) {
        $('obBadge').textContent = ob.ok ? 'VAULT: ' + ob.name.toUpperCase() : ob.vault ? 'FOLDER MISSING' : 'NOT SET UP'; $('obBadge').className = 'badge ' + (ob.ok ? 'ok' : '');
        $('obOff').hidden = !ob.vault;
        $('obVaults').innerHTML = (ob.known || []).length ? (ob.known || []).map(v => `<button class="chip ${v.path === ob.vault ? 'on' : ''}" data-obuse="${esc(v.path)}" title="${esc(v.path)}">${esc(v.name)}</button>`).join(' ') : '<span class="note">Obsidian hasn\'t opened a vault on this computer yet. Pick the folder instead.</span>';
      }
      const sf = await api.safari.state().catch(() => null);
      if (sf && $('sfBadge')) {
        $('sfBadge').textContent = !sf.on ? 'OFF' : sf.listening ? (sf.paired ? 'CONNECTED' : 'WAITING FOR THE EXTENSION') : 'ERROR'; $('sfBadge').className = 'badge ' + (sf.on && sf.listening ? 'ok' : '');
        $('sfToggle').checked = sf.on; $('sfForget').hidden = !sf.paired;
        $('sfNote').textContent = sf.error ? sf.error : sf.handled ? `Answered ${sf.handled} question${sf.handled === 1 ? '' : 's'} from Safari since Nexus started.` : '';
      }
    }
    $('tab-connectors')?.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.obuse) { const r = await api.obsidian.use(b.dataset.obuse); $('obNote').textContent = r.ok ? '✓ Connected.' : r.error; return paintN485Connectors(); }
      if (b.id === 'obPick') { const r = await api.obsidian.pick(); if (r.ok) $('obNote').textContent = '✓ Connected.'; return paintN485Connectors(); }
      if (b.id === 'obOff') { await api.obsidian.use(''); return paintN485Connectors(); }
      if (b.id === 'sfForget') { if (!confirm('Forget the Safari extension? It will ask you to allow it again next time.')) return; await api.safari.forget(); return paintN485Connectors(); }
    });
    $('tab-connectors')?.addEventListener('change', async e => { if (e.target.id === 'sfToggle') { await api.safari.set(e.target.checked); paintN485Connectors(); } });
    // ---------- 4.8.5 Knowledge Base: your info (synced, only you can read it) + everything you contributed to training
    const kbState = { filter: 'all', kind: 'all' };
    const KB_KINDS = { about: ['🙂', 'About me'], fact: ['📌', 'Fact'], note: ['📝', 'Note'], link: ['🔗', 'Link'], file: ['📄', 'File'] };
    const CONTRIB = { all: 'All', good: '👍 Good', bad: '👎 Bad', corrected: '✏️ Corrected', unrated: 'Not rated', lessons: '📚 Became lessons' };
    async function renderKnowledge() {
      const acct = ctx.cloud?.account || {};
      const where = (await api.kb.where())?.value || { backend: 'convex', hindsight: {} }, hs = where.hindsight || {};
      const own = where.backend !== 'convex';
      // 4.9.0: where it's kept (Apoji Cloud, Obsidian or Home Supabase) and Hindsight
      const whereCard = `<div class="card" id="kbWhere"><div class="card-head"><b>🗄️ Where your knowledge base is kept</b><span class="badge">${{ convex: 'APOJI CLOUD', obsidian: 'OBSIDIAN', home: 'HOME SUPABASE' }[where.backend]}</span></div>
          <div class="kb-where">${[['convex', '☁️', 'Apoji Cloud', 'The default. Syncs to N28C and Test Run. Needs your Apoji account.', true],
            ['obsidian', '🪨', 'Your Obsidian vault', where.vault ? `Each item is a note in "Nexus Knowledge" in ${esc(where.vault.split(/[\\/]/).pop())}, and agents also read your best-matching notes.` : 'Pick a vault in Settings → Connectors → Obsidian first.', !!where.vault],
            ['home', '🏠', 'Your Home Supabase', where.home ? 'Kept in your own supabase.com project, next to your synced chats.' : 'Set it up in Settings → Home → Home Supabase first.', where.home]]
            .map(([id, ic, name, note, ok]) => `<label class="kb-opt ${where.backend === id ? 'on' : ''} ${ok ? '' : 'dim'}"><input type="radio" name="kbBackend" value="${id}" ${where.backend === id ? 'checked' : ''} ${ok ? '' : 'disabled'}><span class="kb-ic">${ic}</span><span><b>${name}</b><small>${note}</small></span></label>`).join('')}</div>
          <div class="row"><span class="note" style="flex:1">Switching doesn't move anything. To bring your items along:</span><select id="kbCopyFrom" style="width:auto;flex:none"><option value="convex">Apoji Cloud</option><option value="obsidian">Obsidian</option><option value="home">Home Supabase</option></select><span class="dim">→ here</span><button class="ghost-btn" id="kbCopy">Copy</button></div><span class="note" id="kbWhereNote"></span></div>
        <div class="card" id="kbHindsight"><div class="card-head"><b>🔮 Hindsight memory</b><span class="badge ${hs.on ? 'ok' : ''}">${hs.on ? 'ON' : 'OFF'}</span></div>
          <div class="note">Hindsight (by Vectorize, open source) remembers across chats: after each answer it keeps the facts from what you said, and before an agent answers it brings back the ones that matter. It works next to any of the places above. Never in incognito chats, Shared Spaces or with Axiom.</div>
          <label class="check"><input type="checkbox" id="hsOn" ${hs.on ? 'checked' : ''}> Use Hindsight</label>
          <div class="row"><input id="hsUrl" value="${esc(hs.url || 'http://localhost:8888')}" placeholder="http://localhost:8888" style="flex:1"><input id="hsBank" value="${esc(hs.bank || 'nexus')}" placeholder="Memory bank" style="width:140px"></div>
          <div class="row"><input id="hsKey" type="password" placeholder="${hs.key ? 'API key saved (paste to replace)' : 'API key (only for Hindsight Cloud)'}" style="flex:1"><button class="ghost-btn" id="hsSave">Save</button><button class="ghost-btn" id="hsCheck">Test</button></div>
          <div class="row"><label class="check"><input type="checkbox" id="hsRetain" ${hs.retain !== false ? 'checked' : ''}> Remember chats</label><label class="check"><input type="checkbox" id="hsRecall" ${hs.recall !== false ? 'checked' : ''}> Use memories in answers</label></div>
          <span class="note">On this computer: <code>docker run -p 8888:8888 -p 9999:9999 ghcr.io/vectorize-io/hindsight</code> (it needs a model key of its own, see hindsight.vectorize.io). Or use Hindsight Cloud: https://api.hindsight.vectorize.io and its API key.</span>
          <div class="row"><input id="hsAsk" placeholder="What has Nexus learned about…" style="flex:1" ${hs.on ? '' : 'disabled'}><button class="ghost-btn" id="hsReflect" ${hs.on ? '' : 'disabled'}>Ask</button></div>
          <div class="note" id="hsNote"></div></div>`;
      if (!acct.signedIn && !own) { $('tab-knowledge').innerHTML = whereCard + '<div class="card"><div class="card-head"><b>📚 Knowledge Base</b></div><div class="note">Sign in (Settings → Profile) to keep your knowledge base in Apoji Cloud, so every agent can use it on this computer, N28C and Test Run, and to see everything you\'ve contributed. Or keep it in your Obsidian vault or Home Supabase above: no account needed.</div></div>'; return; }
      $('tab-knowledge').innerHTML = whereCard + `
        <div class="card" id="kbCard"><div class="card-head"><b>📚 Your knowledge base</b><span class="badge" id="kbBadge">…</span></div>
          <div class="note">Things about you and your work that every agent should know: who you are, facts, notes and links. Agents read the parts that match what you ask. Only you can read it${own ? '. It stays on this computer\'s ' + (where.backend === 'obsidian' ? 'Obsidian vault' : 'Home Supabase') + ', so N28C and Test Run don\'t see it' : ', and it syncs to N28C and Test Run'}.</div>
          <div class="kb-add">
            <div class="row"><select id="kbKind">${Object.entries(KB_KINDS).filter(([k]) => k !== 'file').map(([k, [i, l]]) => `<option value="${k}">${i} ${l}</option>`).join('')}</select><input id="kbTitle" maxlength="140" placeholder="Title (optional)" style="flex:1"></div>
            <textarea id="kbText" rows="3" maxlength="20000" placeholder="e.g. I'm a junior at Stanly High, I'm in AP Chemistry, and I like answers with examples."></textarea>
            <div class="row"><input id="kbUrl" placeholder="https://… (for links)" hidden style="flex:1"><span class="note" id="kbNote" style="flex:1"></span><button class="ghost-btn primary" id="kbAdd">Add</button></div></div>
          <div class="row kb-filter" id="kbKinds">${['all', ...Object.keys(KB_KINDS)].map(k => `<button class="chip ${kbState.kind === k ? 'on' : ''}" data-kbkind="${k}">${k === 'all' ? 'All' : KB_KINDS[k].join(' ')}</button>`).join('')}</div>
          <div id="kbList" class="kb-list note">Loading…</div></div>
        ${acct.signedIn ? '' : '<!--'}<div class="card" id="contribCard"><div class="card-head"><b>🧠 Everything you've contributed</b><span class="badge" id="ctBadge">…</span></div>
          <div class="note">Every chat example you shared for training, whatever its rating: the 👍 ones, the 👎 ones, the ones you corrected, the ones nobody rated yet, and the ones the Apoji Team turned into lessons.</div>
          <div class="row kb-filter" id="ctFilters">${Object.entries(CONTRIB).map(([k, l]) => `<button class="chip ${kbState.filter === k ? 'on' : ''}" data-ctf="${k}">${l} <small data-ctn="${k}"></small></button>`).join('')}</div>
          <div id="ctList" class="kb-list note">Loading…</div></div>
        <div class="card" id="teachCard"><div class="card-head"><b>✋ Teach Nexus</b></div>
          <div class="note">Tell Nexus a fact it should know, or correct something it got wrong. The Apoji Team reviews it; good ones become lessons for everyone. Personal details are removed first.</div>
          <div class="row"><select id="tnKind"><option value="fact">A fact</option><option value="correction">A correction</option></select><input id="tnUrl" placeholder="Source link (optional)" style="flex:1"></div>
          <textarea id="tnText" rows="2" maxlength="4000" placeholder="e.g. Nexus '28 Solis can make pictures with LuminaRender."></textarea>
          <div class="row"><span class="note" id="tnNote" style="flex:1"></span><button class="ghost-btn primary" id="tnSend">Send</button></div></div>${acct.signedIn ? '' : '-->'}`;
      kbLoad(); if (acct.signedIn) ctLoad();
      api.kb.status().then(r => {
        const v = r?.value || {}, c = v.contributions;
        if ($('kbBadge')) $('kbBadge').textContent = v.error ? 'NOT CONNECTED' : v.where ? `${v.items ?? 0} ITEM${v.items === 1 ? '' : 'S'} · ${String(v.where).toUpperCase()}` : `${v.items ?? 0} ITEM${v.items === 1 ? '' : 'S'}`;
        if (v.error && $('kbList')) $('kbList').innerHTML = `<span class="err">Couldn't reach your knowledge base: ${esc(v.error)}</span>`;
        if (c) { for (const [k, n] of Object.entries(c)) { const el = document.querySelector(`[data-ctn="${k}"]`); if (el && n != null) el.textContent = n; } if ($('ctBadge')) $('ctBadge').textContent = `${c.all ?? 0} SHARED · ${c.lessons ?? 0} LESSONS`; }
      });
    }
    async function kbLoad() {
      const el = $('kbList'); if (!el) return;
      const r = await api.kb.list(kbState.kind === 'all' ? {} : { kind: kbState.kind });
      if (!r.ok) { el.innerHTML = `<span class="err">${esc(r.error)}</span>`; return; }
      const rows = r.value || [];
      el.innerHTML = rows.length ? rows.map(it => `<div class="kb-row" data-kbid="${esc(it._id)}"><span class="kb-k">${(KB_KINDS[it.kind] || ['•'])[0]}</span>
          <div class="kb-main"><b>${esc(it.title || KB_KINDS[it.kind]?.[1] || '')}</b><div>${esc(it.text)}${it.long ? '…' : ''}</div>${it.url ? `<a href="${esc(it.url)}" data-ext>${esc(it.url)}</a>` : ''}<small>${esc(it.source || '')} · ${new Date(it.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</small></div>
          <label class="chk" title="Agents use it in chats"><input type="checkbox" data-kbuse="${esc(it._id)}" ${it.useInChats ? 'checked' : ''}> Use</label><button class="link-btn" data-kbdel="${esc(it._id)}">Delete</button></div>`).join('')
        : '<div class="note">Nothing here yet. Add something about yourself above: agents will use it right away.</div>';
    }
    async function ctLoad() {
      const el = $('ctList'); if (!el) return;
      el.textContent = 'Loading…';
      const r = await api.kb.contributions({ filter: kbState.filter, limit: 300 });
      if (!r.ok) { el.innerHTML = `<span class="err">${esc(r.error)}</span>`; return; }
      const rows = r.value || [];
      const tag = { good: '<span class="badge ok">👍 GOOD</span>', bad: '<span class="badge err">👎 BAD</span>', corrected: '<span class="badge">✏️ CORRECTED</span>', unrated: '<span class="badge">NOT RATED</span>', lesson: '<span class="badge ok">📚 LESSON</span>' };
      el.innerHTML = rows.length ? rows.map(x => `<details class="kbc-row"><summary>${tag[x.kind] || ''}<span class="kbc-q">${esc(x.prompt.replace(/\s+/g, ' ').slice(0, 140))}</span><small>${esc(x.agent)} · ${new Date(x.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small></summary>
          <div class="kbc-body"><div><b>You asked</b><p>${esc(x.prompt)}</p></div><div><b>The answer</b><p>${esc(x.answer)}</p></div>${x.correction ? `<div><b>Your better answer</b><p>${esc(x.correction)}</p></div>` : ''}${x.rule ? `<div><b>Lesson</b><p>${esc(x.rule)}</p></div>` : ''}<small>${esc(x.model)}${x.source ? ' · from ' + esc(x.source) : ''}</small></div></details>`).join('')
        : `<div class="note">${kbState.filter === 'all' ? 'You haven\'t shared any examples yet (Settings → Training).' : 'None in this group.'}</div>`;
    }
    $('tab-knowledge')?.addEventListener('change', async e => {
      const t = e.target;
      if (t.id === 'kbKind') $('kbUrl').hidden = t.value !== 'link';
      if (t.name === 'kbBackend') { const r = await api.kb.setBackend({ backend: t.value }); if (!r.ok) { alert(r.error); } return renderKnowledge(); }
      if (t.id === 'hsOn' || t.id === 'hsRetain' || t.id === 'hsRecall') { const r = await api.kb.setHindsight({ on: $('hsOn').checked, retain: $('hsRetain').checked, recall: $('hsRecall').checked }); if (!r.ok) alert(r.error); if (t.id === 'hsOn') return renderKnowledge(); }
      if (t.dataset.kbuse) { const r = await api.kb.update({ id: t.dataset.kbuse, useInChats: t.checked }); if (!r.ok) { t.checked = !t.checked; alert(r.error); } }
    });
    $('tab-knowledge')?.addEventListener('click', async e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.kbkind) { kbState.kind = t.dataset.kbkind; document.querySelectorAll('[data-kbkind]').forEach(b => b.classList.toggle('on', b === t)); return kbLoad(); }
      if (t.dataset.ctf) { kbState.filter = t.dataset.ctf; document.querySelectorAll('[data-ctf]').forEach(b => b.classList.toggle('on', b === t)); return ctLoad(); }
      if (t.id === 'hsSave' || t.id === 'hsCheck') {
        const k = $('hsKey').value.trim(), r = await api.kb.setHindsight({ url: $('hsUrl').value.trim(), bank: $('hsBank').value.trim(), ...(k ? { key: k } : {}) });
        if (!r.ok) { $('hsNote').textContent = r.error; $('hsNote').className = 'note err'; return; }
        $('hsKey').value = ''; $('hsUrl').value = r.value.url; $('hsBank').value = r.value.bank;
        if (t.id === 'hsSave') { $('hsNote').textContent = '✓ Saved.'; $('hsNote').className = 'note ok'; return; }
        $('hsNote').textContent = 'Testing…'; $('hsNote').className = 'note';
        const c = (await api.kb.hindsightCheck())?.value || {};
        $('hsNote').textContent = c.ok ? `✓ Hindsight is answering at ${c.url} (bank "${c.bank}").` : (c.error || 'No answer.'); $('hsNote').className = 'note ' + (c.ok ? 'ok' : 'err'); return;
      }
      if (t.id === 'hsReflect') {
        const q = $('hsAsk').value.trim() || 'What do you know about me?'; t.disabled = true; $('hsNote').textContent = 'Thinking it over…'; $('hsNote').className = 'note';
        const r = await api.kb.reflect({ q }); t.disabled = false;
        $('hsNote').innerHTML = r.ok ? `<div class="hs-answer">${esc(r.value.text || 'Nothing yet.').replace(/\n/g, '<br>')}</div>` : `<span class="err">${esc(r.error)}</span>`; return;
      }
      if (t.id === 'kbCopy') {
        const from = $('kbCopyFrom').value, to = document.querySelector('input[name="kbBackend"]:checked')?.value || 'convex';
        if (from === to) { $('kbWhereNote').textContent = 'Pick a different place to copy from.'; return; }
        t.disabled = true; $('kbWhereNote').textContent = 'Copying…'; const r = await api.kb.copy({ from, to }); t.disabled = false;
        $('kbWhereNote').textContent = r.ok ? `✓ Copied ${r.value.copied} item${r.value.copied === 1 ? '' : 's'}${r.value.skipped ? ` (${r.value.skipped} were already here)` : ''}. Nothing was removed from where they came from.` : r.error;
        $('kbWhereNote').className = 'note ' + (r.ok ? 'ok' : 'err'); if (r.ok) kbLoad(); return;
      }
      if (t.dataset.kbdel) { if (!confirm(document.querySelector('input[name="kbBackend"]:checked')?.value === 'obsidian' ? 'Move this note to your vault\'s trash?' : 'Delete this from your knowledge base?')) return; const r = await api.kb.remove(t.dataset.kbdel); if (!r.ok) return alert(r.error); return kbLoad(); }
      if (t.id === 'kbAdd') {
        const text = $('kbText').value.trim(); if (!text) return;
        t.disabled = true; const r = await api.kb.add({ kind: $('kbKind').value, title: $('kbTitle').value.trim(), text, url: $('kbUrl').value.trim() }); t.disabled = false;
        $('kbNote').textContent = r.ok ? '✓ Added. Agents will use it.' : r.error; $('kbNote').className = 'note ' + (r.ok ? 'ok' : 'err');
        if (r.ok) { $('kbText').value = ''; $('kbTitle').value = ''; $('kbUrl').value = ''; kbLoad(); }
      }
      if (t.id === 'tnSend') {
        const text = $('tnText').value.trim(); if (!text) return;
        t.disabled = true; const r = await api.kb.teach({ kind: $('tnKind').value, text, sourceUrl: $('tnUrl').value.trim() }); t.disabled = false;
        $('tnNote').textContent = r.ok ? '✓ Sent. Thanks! The Apoji Team will review it.' : r.error; $('tnNote').className = 'note ' + (r.ok ? 'ok' : 'err');
        if (r.ok) { $('tnText').value = ''; $('tnUrl').value = ''; }
      }
    });

    // ---------- 3.12 "We know about this": known issues that match a bug report as you type it
    { let t = null, seq = 0;
      const box = () => $('fbKnown');
      const look = async () => {
        const txt = ($('fbText')?.value || '').trim(), my = ++seq;
        if (txt.length < 12 || !api.issues) { if (box()) box().hidden = true; return; }
        const r = await api.issues.match(txt).catch(() => null); if (my !== seq || !box()) return;
        const list = r?.list || [];
        box().hidden = !list.length;
        box().innerHTML = list.map(i => `<div class="fbk"><div><b>We know about this:</b> ${esc(i.title)} <span class="badge">${esc({ investigating: 'INVESTIGATING', identified: 'FOUND THE CAUSE', fixing: 'FIX COMING' }[i.status] || i.status.toUpperCase())}${i.fixed_in ? ' · ' + esc(i.fixed_in) : ''}</span>${i.workaround ? `<div class="note">Workaround: ${esc(i.workaround)}</div>` : ''}</div>
          <div class="row"><button class="ghost-btn" data-kfollow="${i.id}">I have this too: tell me when it's fixed</button><a class="link-btn" href="https://apojidelegraphics.github.io/Nexus-28/status/#issue-${i.id}">Details</a></div></div>`).join('') + '<div class="note">You can still send your report if it\'s something different.</div>';
      };
      document.addEventListener('input', e => { if (e.target.id === 'fbText') { clearTimeout(t); t = setTimeout(look, 700); } });
      document.addEventListener('click', async e => {
        const f = e.target.closest('[data-kfollow]'); if (!f) return;
        const r = await api.issues.follow(+f.dataset.kfollow).catch(er => ({ ok: false, error: er.message }));
        f.textContent = r?.ok ? `Got it. We'll tell you when it's fixed${r.count > 1 ? ` (${r.count} people have it)` : ''}.` : (r?.error === 'signin' ? 'Sign in first (Account tab).' : (r?.error || 'Couldn\'t save that.'));
        f.disabled = !!r?.ok;
      });
    }
    // ---------- 3.11 Subscription: your orders, when they renew, the Paragon & Axiom key and the people in your plan
    const PRICING = 'https://apojidelegraphics.github.io/aArgon3/';
    function renewal(o) {
      const b = String(o?.config?.billing || o?.config?.billing_cycle || '').toLowerCase(), start = o?.createdAt ? new Date(o.createdAt) : null;
      if (/life|once|one/.test(b)) return { label: 'One-time purchase', date: null };
      const months = /year|annual/.test(b) ? 12 : /month/.test(b) ? 1 : 0;
      if (!start || isNaN(start) || !months) return { label: b ? (months === 12 ? 'Yearly' : months ? 'Monthly' : b) : '', date: null };
      const d = new Date(start); while (d <= new Date()) d.setMonth(d.getMonth() + months);
      return { label: months === 12 ? 'Yearly' : 'Monthly', date: d };
    }
    const dShort = d => new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    async function renderSubscription() {
      const el = $('tab-subscription'), acct = ctx.cloud?.account || {};
      if (!acct.signedIn) { el.innerHTML = `<div class="card"><div class="card-head"><b>Subscription</b></div><div class="note">Sign in (Settings → Profile) to see your plan, when it renews and who's in it.</div><div class="row"><button class="ghost-btn primary" data-ext="${PRICING}">See pricing</button></div></div>`; return; }
      el.innerHTML = '<div class="card"><div class="note">Loading your subscription…</div></div>';
      const r = await api.subscription.get().catch(e => ({ ok: false, error: e.message }));
      if (!r?.ok) { el.innerHTML = `<div class="card"><div class="card-head"><b>Subscription</b></div><div class="note">${esc(r?.error || 'Couldn\'t load your subscription.')}</div></div>`; return; }
      const plans = r.plans || [], orders = r.orders || [], prem = r.premium || {};
      const pp = prem.paragon || {}, pa = prem.axiom || {};
      const key = `<div class="card" id="premiumCard"><div class="card-head"><b>Paragon on the Nexus key</b><span class="badge ${pp.allowed ? 'ok' : ''}">${pp.allowed ? (pp.unlimited ? 'UNLIMITED' : `${Math.max(0, (pp.limit || 0) - (pp.used || 0))} OF ${pp.limit} LEFT TODAY`) : 'NOT ON YOUR PLAN'}</span></div>
        <div class="note">${pp.allowed ? `Your ${esc(pp.tier || '')} plan runs Paragon on Apoji's own key, no API key needed: ${pp.unlimited ? 'no daily limit.' : `${pp.limit} tasks a day (a task is one message, with all the steps Paragon takes for it). It resets at midnight.`} If you add your own key for Paragon's provider, Nexus uses yours instead.` : 'Pro plans get 10 Paragon tasks a day on the Nexus key and Max plans get 25. Without one, Paragon needs your own API key.'}</div>
        ${pa.allowed ? `<div class="note">Axiom also runs on the Nexus key for you (${pa.used || 0} today).</div>` : ''}
        ${pp.allowed ? '' : `<div class="row"><button class="ghost-btn primary" data-ext="${PRICING}">See pricing</button></div>`}</div>`;
      const invites = (r.invites || []).map(i => `<div class="card sub-invite"><div class="card-head"><b>${esc(i.from)} invited you to their plan</b><span class="badge">${esc(i.plan || '')} ${esc(i.tier || '')}</span></div>
        <div class="note">Join to share its perks${/pro|max/i.test(i.tier || '') ? ', including Paragon on the Nexus key' : ''}. You can leave any time.</div>
        <div class="row"><button class="ghost-btn primary" data-subacc="${i.id}">Join plan</button><button class="ghost-btn" data-subdec="${i.id}">No thanks</button></div></div>`).join('');
      const planCard = p => {
        const o = orders.find(x => x.orderId === p.order_id) || {}, rn = renewal(o), mine = p.role === 'owner', people = p.people || [];
        const used = 1 + people.length, unlimited = p.seats >= 100000;
        const st = String(o.status || '').toUpperCase();
        return `<div class="card sub-plan"><div class="card-head"><b>${esc(p.plan || 'Plan')} · ${esc(p.tier || '')}</b><span class="badge ${/^(active|paid|complete)/i.test(st) ? 'ok' : st ? 'warn' : ''}">${esc(st || 'REDEEMED')}</span></div>
          <div class="kv sub-kv"><span>Order</span><span class="mono">${esc(p.order_id)}<button class="link-btn" data-copy="${esc(p.order_id)}">Copy</button></span>
            <span>${mine ? 'You' : 'Owner'}</span><span>${mine ? 'Own this plan' : esc(p.owner || '') + ' added you'}</span>
            ${o.createdAt ? `<span>Bought</span><span>${dShort(o.createdAt)}</span>` : ''}
            <span>Renews</span><span>${rn.date ? `${dShort(rn.date)} <small>(${rn.label})</small>` : esc(rn.label || 'Not shown for this order')}</span>
            <span>Redeemed</span><span>${p.redeemed_at ? dShort(p.redeemed_at) : ''}</span>
            ${p.os || p.chip || p.connection ? `<span>System</span><span>${[p.os, p.chip, p.connection].filter(Boolean).map(esc).join(' · ')}</span>` : ''}
            ${(o.items || []).length ? `<span>Models</span><span>${o.items.map(i => esc(i.model)).join(', ')}</span>` : ''}
            <span>Seats</span><span>${unlimited ? `${used} used · no limit` : `${used} of ${p.seats} used`}</span></div>
          <div class="sub-people"><div class="sub-person"><span class="avatar sm">${esc(((mine ? acct.username : p.owner) || '?')[0].toUpperCase())}</span><b>${esc(mine ? (acct.nickname || acct.username || 'You') : p.owner)}</b><small>Owner</small></div>
            ${people.map(m => `<div class="sub-person"><span class="avatar sm">${esc((m.name || '?')[0].toUpperCase())}</span><b>${esc(m.name || 'Someone')}</b>${m.username ? `<small>@${esc(m.username)}</small>` : ''}<small>${m.status === 'invited' ? 'Invited' : 'Since ' + dShort(m.since)}</small>${mine ? `<button class="link-btn" data-subrm="${m.id}">${m.status === 'invited' ? 'Cancel invite' : 'Remove'}</button>` : ''}</div>`).join('')}</div>
          ${mine ? (unlimited || used < p.seats ? `<div class="row"><input id="subWho-${esc(p.order_id)}" placeholder="Username or email" style="flex:1" maxlength="120"><button class="ghost-btn primary" data-subinv="${esc(p.order_id)}">Invite</button></div><div class="note" id="subNote-${esc(p.order_id)}">They get an invite in Nexus (Settings → Subscription) and share this plan's perks once they join.</div>` : '<div class="note">Every seat is taken. Remove someone to invite another person, or get a bigger plan.</div>')
            : (() => { const me = people.find(m => m.user_id === acct.userId); return me ? `<div class="row"><button class="link-btn" data-subrm="${me.id}">Leave this plan</button></div>` : ''; })()}</div>`;
      };
      const extra = orders.filter(o => !plans.some(p => p.order_id === o.orderId));
      el.innerHTML = invites + key + (plans.length ? plans.map(planCard).join('') : `<div class="card"><div class="card-head"><b>Your plans</b></div><div class="note">No plan yet. Buy one on the aArgon3 site, then redeem its order number in Account → Redeem an order.</div><div class="row"><button class="ghost-btn primary" data-ext="${PRICING}">See pricing</button><button class="ghost-btn" data-gotab="account">Redeem an order</button></div></div>`)
        + (extra.length ? `<div class="card"><div class="card-head"><b>Other orders</b></div>${extra.map(o => `<div class="note"><span class="mono">${esc(o.orderId)}</span> · ${esc(o.plan || '')} · ${esc(o.status || '')}</div>`).join('')}</div>` : '')
        + `<div class="note sub-foot">Changes to billing and refunds are handled by the store you bought from. <a href="#" data-ext="${PRICING}">See pricing</a></div>`;
      el.insertAdjacentHTML('afterbegin', '<div id="dlCard"></div>'); paintDataLoc();
    }
    // 4.4.3 Where your data lives: a plan with a Local connection keeps everything in a folder on this computer
    async function paintDataLoc() {
      const host = $('dlCard'); if (!host) return;
      const d = await api.dataLoc?.state().catch(() => null); if (!d || !$('dlCard')) return;
      const where = d.custom ? d.dir : 'Nexus\'s own app folder';
      host.innerHTML = `<div class="card" id="dlInner"><div class="card-head"><b>Where your data lives</b><span class="badge ${d.local ? 'ok' : ''}">${d.local ? 'LOCAL CONNECTION' : d.custom ? 'YOUR FOLDER' : 'APP FOLDER'}</span></div>
        <div class="note">${d.local ? 'Your plan uses a Local connection, so Nexus keeps all your data (chats, Spaces, decks, notes, settings and attachments) in one folder on this computer, and chat sync stays off.' : 'Nexus keeps your chats, Spaces, decks, notes, settings and attachments on this computer. You can keep them in a folder of your own.'}</div>
        <div class="kv sub-kv"><span>Now</span><span class="mono" style="word-break:break-all">${esc(where)}</span>
          ${d.pending ? `<span>Next start</span><span class="mono" style="word-break:break-all">${esc(d.next)} <small>(${d.next === d.home ? 'back to the app folder' : 'moves there when Nexus restarts'})</small></span>` : ''}
          ${d.missing ? `<span>Missing</span><span>${esc(d.missing)} isn't there (an unplugged drive?), so Nexus is using its own folder for now.</span>` : ''}
          ${d.error ? `<span>Problem</span><span>${esc(d.error)}</span>` : ''}</div>
        <div class="row">${d.custom ? '<button class="ghost-btn" data-dl="show">Show in Finder</button>' : ''}
          ${!d.custom && !d.pending ? `<button class="ghost-btn primary" data-dl="default">Use ${esc(d.defaultName)}</button>` : ''}
          <button class="ghost-btn" data-dl="pick">Choose a folder…</button>
          ${d.pending ? '<button class="ghost-btn primary" data-dl="now">Restart and move now</button><button class="link-btn" data-dl="cancel">Cancel the move</button>' : ''}
          ${d.custom && !d.local && !d.pending ? '<button class="link-btn" data-dl="home">Back to the app folder</button>' : ''}</div>
        <div class="note">Moving copies your data and restarts Nexus. The old copy stays where it was, so you can delete it yourself afterwards.</div></div>`;
    }
    $('tab-subscription').addEventListener('click', async e => {
      const b = e.target.closest('[data-dl]'); if (!b) return;
      const k = b.dataset.dl; let r = null;
      if (k === 'show') return api.dataLoc.show();
      if (k === 'default') r = await api.dataLoc.useDefault();
      if (k === 'pick') r = await api.dataLoc.choose();
      if (k === 'home') r = await api.dataLoc.reset();
      if (k === 'cancel') r = await api.dataLoc.cancel();
      if (k === 'now') return api.dataLoc.restart();
      const tell = m => { const n = $('dlInner')?.querySelector('.note:last-child'); if (n) n.textContent = m; ctx.toast?.(m); };
      await paintDataLoc();
      if (r?.error) tell(r.error);
      else if (r?.pending && k !== 'cancel') tell('Your data moves there when Nexus restarts. Choose "Restart and move now" to do it right away.');
    });
    $('tab-subscription').addEventListener('click', async e => {
      const t = e.target.closest('button, a'); if (!t) return;
      if (t.dataset.ext) { e.preventDefault(); return api.openExternal?.(t.dataset.ext); }
      if (t.dataset.gotab) return switchTab(t.dataset.gotab);
      if (t.dataset.copy) { nxCopy(t.dataset.copy); t.textContent = 'Copied'; return; }
      if (t.dataset.subinv) {
        const oid = t.dataset.subinv, inp = $('subWho-' + oid), note = $('subNote-' + oid), who = inp?.value.trim(); if (!who) return inp?.focus();
        const r = await api.subscription.invite(oid, who);
        const why = { no_account: 'No Nexus account has that username or email.', full: 'Every seat on this plan is taken.', yourself: 'That\'s you.', not_yours: 'Only the person who redeemed this order can invite people.' };
        if (!r?.ok) { if (note) note.textContent = r?.error && why[r.error] ? why[r.error] : (r?.error || 'Couldn\'t send the invite.'); return; }
        return renderSubscription();
      }
      if (t.dataset.subacc || t.dataset.subdec) { await api.subscription.respond(+(t.dataset.subacc || t.dataset.subdec), !!t.dataset.subacc); return renderSubscription(); }
      if (t.dataset.subrm) { if (!confirm(/Leave/.test(t.textContent) ? 'Leave this plan? You lose its perks.' : 'Remove this person from your plan?')) return; await api.subscription.remove(+t.dataset.subrm); return renderSubscription(); }
    });
    $('tab-subscription').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id?.startsWith('subWho-')) { e.preventDefault(); e.target.parentElement.querySelector('[data-subinv]')?.click(); } });
    // ---------- 3.10 Terms & Conditions (renderer/terms-data.js — the same text as the website and Apoji Admin)
    // 4.3.0 Developers: Ask Nexus for your own site
    function renderDevelopers() {
      const host = $('devHost'); if (!host || host.dataset.on) return; host.dataset.on = '1';
      if (!ctx.cloud?.account?.signedIn) { host.innerHTML = '<div class="note">Sign in to your Nexus account (Settings → Profile) to make an Ask Nexus box for your site.</div>'; delete host.dataset.on; return; }
      window.NexusDev?.render(host, { list: () => api.dev.list(), save: b => api.dev.save(b), remove: id => api.dev.remove(id), toast: t => window.toast ? window.toast(t) : null });
    }
    function renderTerms() {
      const T = window.NexusTerms?.TERMS; if (!T) return;
      const seen = ctx.settings.termsSeen === T.version;
      $('tab-terms').innerHTML = `<div class="card terms-card"><div class="card-head"><b>📜 Terms &amp; Conditions</b><span class="badge ${seen ? 'ok' : 'warn'}">VERSION ${esc(T.version)}${seen ? ' · ACCEPTED' : ''}</span></div>
        <div class="note">Effective ${esc(T.effective)}. Also on the website: <a href="#" data-ext="https://apojidelegraphics.github.io/Nexus-28/terms/">apojidelegraphics.github.io/Nexus-28/terms</a>.${seen ? '' : ' <button class="ghost-btn primary" id="termsOk">I agree</button>'}</div>
        <div class="terms-body">${window.NexusTerms.toHTML(T)}</div></div>`;
    }
    $('tab-terms').addEventListener('click', async e => {
      if (e.target.id === 'termsOk') { const r = await api.terms.accept(); if (r?.settings) ctx.settings = r.settings; return renderTerms(); }
      const x = e.target.closest('[data-ext]'); if (x) { e.preventDefault(); api.openExternal?.(x.dataset.ext); }
    });
    async function renderBeta() {
      const fl = await api.flags.state();
      const acct = ctx.cloud?.account || {};
      const b = ctx.settings.beta || {};
      const flags = Object.values(fl.flags);
      const early = flags.filter(f => f.early && f.stage !== 'off');
      const isTester = fl.realChannel !== 'stable';
      const stageTag = st => ({ admin: 'ADMINS', beta: 'BETA', all: 'EVERYONE', off: 'OFF' })[st] || st;
      // 3.8: training data — beta testers share chats to get features early; everyone else can opt in
      const tr = fl.training || {};
      const trainCard = !acct.signedIn ? '' : `<div class="card"><div class="card-head"><b>🧠 Training</b><span class="badge ok">SHARING</span></div><div class="note">Beta testers always help train Nexus. See what you've shared, what Nexus learned and your own rules in <a href="#" data-gotab="training">Settings → Training</a>.</div></div>`;
      const testCard = isTester || fl.trainingNeeded ? `<div class="card" id="testCard"><div class="card-head"><b>🧪 Needs testing</b><span class="badge" id="testBadge">…</span></div><div id="testList" class="note">Loading what to check…</div></div>` : '';
      setTimeout(paintTests, 0);
      $('tab-beta').innerHTML = trainCard + testCard + `
        <div class="card">
          <div class="card-head"><b>Your channel</b><span class="badge ${isTester ? 'ok' : ''}">${CH[fl.channel][0]}${fl.channel !== fl.realChannel ? ' (PREVIEW)' : ''}</span></div>
          <div class="note">${fl.realChannel === 'admin' ? 'You get every feature first: admin-only, then beta, then everyone.' : fl.realChannel === 'beta' ? 'Thanks for testing! You get beta features before everyone else, plus beta updates.' : 'New features reach beta testers first. Want in? Sign up below.'}
            ${acct.signedIn ? '' : ' Beta access is tied to your Nexus account, so sign in (Settings → Profile) first.'}</div>
          ${isTester ? `<label class="check"><input type="checkbox" id="btPre" ${b.prerelease !== false ? 'checked' : ''}> Get beta updates (versions like 1.8.0-beta.1) before they're released to everyone</label>` : ''}
        </div>
        <div class="card">
          <div class="card-head"><b>Early features</b><span class="badge">${early.filter(f => f.on).length} ON</span></div>
          ${early.length ? `<div class="fl-list">${early.map(f => `<div class="fl-row ${f.allowed ? '' : 'locked'}">
            <div><b>${esc(f.title)}</b><small>${esc(f.description)}</small></div><span class="fl-stage s-${f.stage}">${stageTag(f.stage)}</span>
            ${f.allowed ? `<label class="switch" title="${f.on ? 'Turn off for me' : 'Turn on for me'}"><input type="checkbox" data-flag="${esc(f.key)}" ${f.on ? 'checked' : ''}><i></i></label><button class="link-btn" data-bug="${esc(f.key)}">Report a bug</button>` : '<span class="note">🔒 testers only</span>'}</div>`).join('')}</div>` : '<div class="note">No early features right now. Check back soon!</div>'}
        </div>
        ${fl.realChannel === 'admin' ? `<div class="card">
          <div class="card-head"><b>Admin</b><span class="badge ok">${esc(String(acct.admin || 'admin').toUpperCase())}</span></div>
          <div class="row"><span class="note" style="flex:none">Preview the app as</span><select id="btPreview" style="flex:none;width:auto">${[['', 'Admin (you)'], ['beta', 'Beta tester'], ['stable', 'Regular user']].map(([v, l]) => `<option value="${v}" ${(b.preview || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
          <div class="fl-list">${flags.map(f => `<div class="fl-row"><div><b>${esc(f.title)}</b><small>${esc(f.key)}${f.minVersion ? ' · needs ' + esc(f.minVersion) : ''} · ${f.source === 'cloud' ? 'from Supabase' : 'built-in default'}</small></div><span class="fl-stage s-${f.stage}">${stageTag(f.stage)}</span></div>`).join('')}</div>
          <div class="note">Change who gets a feature in Supabase → <b>feature_flags.stage</b>: off → admin → beta → all. Approve a tester by setting <b>profiles.is_beta_tester</b>. Ship beta builds with tags like <b>v1.8.0-beta.1</b> (published as prereleases).</div>
        </div>` : ''}`;
    }
    $('tab-beta').addEventListener('change', async e => {
      const t = e.target;
      if (t.dataset.tfile !== undefined && t.files?.[0]) { const rd = new FileReader(); rd.onload = () => { testPic = rd.result; t.closest('.test-fail').querySelector('[data-tpicn]').textContent = '📎 added'; }; rd.readAsDataURL(t.files[0]); return; }
      if (t.id === 'btPre') await save({ beta: { prerelease: t.checked } });
      if (t.id === 'btPreview') { await save({ beta: { preview: t.value } }); renderBeta(); }
      if (t.dataset.flag) { const off = new Set(ctx.settings.beta?.optOut || []); t.checked ? off.delete(t.dataset.flag) : off.add(t.dataset.flag); await save({ beta: { optOut: [...off] } }); renderBeta(); }
    });
    // 3.8: the checklist — ✅ / ❌ / ⏭ with a note (and a screenshot for a fail)
    let testPic = null;
    async function paintTests() {
      const box = $('testList'); if (!box) return;
      const r = await api.tests.list();
      if (!r.ok) { box.textContent = r.error; $('testBadge').textContent = '—'; return; }
      const mine = Object.fromEntries((r.mine || []).map(x => [x.item_id, x]));
      const rels = [...new Set(r.items.map(i => i.release))], rel = rels.includes(r.version) ? r.version : rels[0];
      const asg = new Set(r.assigned || []);
      const items = r.items.filter(i => i.release === rel || asg.has(i.id)).sort((a, b) => asg.has(b.id) - asg.has(a.id)), done = items.filter(i => mine[i.id]).length;
      $('testBadge').textContent = items.length ? `${done}/${items.length} DONE` : 'NOTHING YET';
      box.className = ''; box.innerHTML = !items.length ? '<div class="note">Nothing to test right now. Thanks!</div>' : `<div class="note">For ${esc(rel)} on ${r.platform === 'windows' ? 'Windows' : 'Mac'}. Tap a result; if something fails, say what happened (a screenshot helps).</div>` + items.map(i => { const m = mine[i.id];
        return `<div class="test-item ${m ? m.status : ''}" data-test="${i.id}"><div>${asg.has(i.id) ? '<span class="badge warn" style="margin-right:6px">ASKED OF YOU</span>' : ''}<b>${esc(i.title)}</b>${i.steps ? `<small>${esc(i.steps)}</small>` : ''}${m?.note ? `<small class="test-note">“${esc(m.note)}”</small>` : ''}${m?.reply ? `<div class="test-reply"><b>Apoji Team</b> ${esc(m.reply)}</div>` : ''}</div>
          <div class="test-btns">${[['pass', '✅'], ['fail', '❌'], ['skip', '⏭']].map(([k, ic]) => `<button class="ghost-btn ${m?.status === k ? 'on' : ''}" data-tst="${k}" title="${k === 'pass' ? 'Works' : k === 'fail' ? 'Broken' : 'Couldn\'t test'}">${ic}</button>`).join('')}</div></div>`; }).join('');
    }
    async function testFail(id) {
      const box = document.querySelector(`[data-test="${id}"]`); if (!box || box.querySelector('.test-fail')) return;
      box.insertAdjacentHTML('beforeend', `<div class="test-fail"><textarea rows="2" placeholder="What happened?"></textarea><div class="row"><button class="ghost-btn" data-tshot>📷 Screenshot of Nexus</button><button class="ghost-btn" data-tpick>📎 Picture</button><input type="file" accept="image/*" hidden data-tfile><span class="note" data-tpicn></span><button class="ghost-btn primary" data-tsend>Send</button></div></div>`);
      box.querySelector('textarea').focus(); testPic = null;
    }
    $('tab-beta').addEventListener('click', async e => {
      const gt = e.target.closest('[data-gotab]'); if (gt) { e.preventDefault(); return switchTab(gt.dataset.gotab); }
      const tst = e.target.closest('[data-tst]');
      if (tst) { const id = tst.closest('[data-test]').dataset.test; if (tst.dataset.tst === 'fail') return testFail(id); const r = await api.tests.report({ id, status: tst.dataset.tst }); if (!r.ok) return alert(r.error); return paintTests(); }
      if (e.target.closest('[data-tshot]')) { const r = await api.feedbackShot(); if (r.ok) { testPic = r.data; e.target.closest('.test-fail').querySelector('[data-tpicn]').textContent = '📷 added'; } return; }
      if (e.target.closest('[data-tpick]')) return e.target.closest('.test-fail').querySelector('[data-tfile]').click();
      if (e.target.closest('[data-tsend]')) { const f = e.target.closest('.test-fail'), id = f.closest('[data-test]').dataset.test; const r = await api.tests.report({ id, status: 'fail', note: f.querySelector('textarea').value, picture: testPic }); if (!r.ok) return alert(r.error); testPic = null; return paintTests(); }
      if (e.target.id === 'trOn' || e.target.id === 'trOff') { const r = await api.training.consent(e.target.id === 'trOn'); if (!r.ok && $('trNote')) $('trNote').textContent = r.error; return renderBeta(); }
      if (e.target.id === 'trDel') { if (!confirm('Delete every chat example you shared for training? This can’t be undone.')) return; const r = await api.training.remove(); if ($('trNote')) $('trNote').textContent = r.ok ? `✓ Deleted ${r.deleted}.` : r.error; return; }
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.bug) {
        const f = (await api.flags.state()).flags[b.dataset.bug];
        api.feedback({ type: 'Beta Bug Report', text: `Feature: ${f?.title || b.dataset.bug}\n\nWhat happened:\n\nWhat I expected:\n\nSteps to reproduce:\n1. `, includeInfo: true, to: ctx.settings.feedbackTo === 'email' ? 'email' : 'github', feature: f?.title || b.dataset.bug });
      }
    });

    // ---------- Phone: N28C (for everyone since v1.9) — setup, notifications, send to phone
    async function renderPhone() {
      const ph = await api.phone.state();
      const n = ph.notify || {};
      const st = ph.relay.status, live = st === 'online' || st === 'answering';
      const keep = { t: $('phText')?.value || '' };
      const row = (k, label, sub) => `<label class="check"><input type="checkbox" data-pn="${k}" ${n[k] ? 'checked' : ''}> <span><b>${label}</b> <small class="note">${sub}</small></span></label>`;
      const time = (k, label, sub, def) => `<div class="row"><label class="check" style="flex:1"><input type="checkbox" data-pnt="${k}" ${n[k] ? 'checked' : ''}> <span><b>${label}</b> <small class="note">${sub}</small></span></label><input type="time" data-pntime="${k}" value="${esc(n[k] || def)}" ${n[k] ? '' : 'disabled'} style="flex:none;width:auto"></div>`;
      $('tab-phone').innerHTML = `
        <div class="card" id="phoneCard">
          <div class="card-head"><b>📱 N28C, Nexus on your phone</b><span class="badge ${live ? 'ok' : ''}">${ph.enabled ? esc(String(st).toUpperCase()) : 'OFF'}</span></div>
          <div class="note">Chat with your agents, see your chats, review flashcards, start missions, send things to this Mac and study with friends, all from your phone. This Mac does the work while Nexus is open; everything stays in your Nexus account.</div>
          ${ph.signedIn ? '' : '<div class="note err">Sign in to your Nexus account (Account tab) to use N28C.</div>'}
          <label class="check"><input type="checkbox" id="phOn" ${ph.enabled ? 'checked' : ''} ${ph.signedIn ? '' : 'disabled'}> Connect N28C to this Mac</label>
          <div class="row"><span class="note" style="flex:none">Default agent</span><select id="phAgent" style="flex:none;width:auto">${core().map(p => `<option value="${p.id}" ${ph.agent === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
          <div class="ph-qr">${ph.qr ? `<img src="${ph.qr}" alt="QR code">` : ''}<div><b>Scan with your phone camera</b><a href="${esc(ph.url)}" data-ext>${esc(ph.url)}</a>
            <small>Then Share → Add to Home Screen for the app icon and notifications.</small>${ph.relay.error ? `<small class="err">${esc(ph.relay.error)}</small>` : ph.relay.handled ? `<small>${ph.relay.handled} answered this session</small>` : ''}</div></div>
        </div>
        ${ph.enabled ? `<div class="card">
          <div class="card-head"><b>⚡ Direct connection (Tailscale)</b><span class="badge ${ph.direct.serving ? 'ok' : ''}">${!ph.direct.want ? 'OFF' : ph.direct.serving ? 'ON' : 'NOT READY'}</span></div>
          <div class="note">Your phone talks straight to this Mac over your own private Tailscale network: answers start right away, and your questions, photos and answers don't wait in the cloud. When your phone can't reach this Mac, N28C uses your Nexus account like before.</div>
          <label class="check"><input type="checkbox" id="phDirect" ${ph.direct.want ? 'checked' : ''}> Use a direct connection when my phone is on Tailscale</label>
          ${ph.direct.want ? (ph.direct.serving ? `<div class="note ok">✓ N28C can reach this Mac at <b>${esc(ph.direct.url)}</b>. On your phone: turn on Tailscale (same account), then open N28C. It shows ⚡ when it's direct.</div>`
            : `<div class="note err">${esc(ph.direct.tailscale?.error || ph.direct.error || 'Starting…')}</div>${ph.direct.tailscale?.detail && ph.direct.tailscale?.error ? `<div class="note" style="font-family:var(--mono, monospace);font-size:11px;overflow-wrap:anywhere">${esc(ph.direct.tailscale.detail)}</div>` : ''}
              ${ph.direct.tailscale?.installed === false ? '<div class="note">Install Tailscale from <a href="https://tailscale.com/download/mac" data-ext>tailscale.com/download</a> and sign in (or open its Settings and pick <b>Install CLI</b>). In the Tailscale admin console → DNS, turn on MagicDNS and HTTPS Certificates.</div>' : ''}`) : ''}
          ${ph.direct.want ? '<div class="row"><button class="ghost-btn" id="phDirCheck">Check again</button></div>' : ''}
        </div>
        <div class="card">
          <div class="card-head"><b>💻 Send to phone</b><span class="badge">${ph.devices ? ph.devices + ' PHONE' + (ph.devices > 1 ? 'S' : '') : 'NO PHONE YET'}</span></div>
          <div class="note">Text or a link lands in N28C → Mac → From your Mac${ph.devices ? ', with a notification' : ' (turn on notifications in N28C to get a buzz)'}. Also in the ⌘K menu ("Send clipboard to phone") and on every answer (📱).</div>
          <textarea id="phText" rows="2" placeholder="A link, a note, an address…">${esc(keep.t)}</textarea>
          <div class="row"><button class="ghost-btn primary" id="phSend">Send to phone</button><button class="ghost-btn" id="phClip">Send my clipboard</button><span class="note" id="phNote" style="flex:1"></span></div>
          ${ph.outbox.length ? `<div class="note" style="margin-top:6px">Recently sent: ${ph.outbox.slice(0, 4).map(i => esc((i.text || i.url).replace(/\s+/g, ' ').slice(0, 40))).join(' · ')}</div>` : ''}
        </div>
        <div class="card">
          <div class="card-head"><b>📲 Remote actions</b><span class="badge ${ph.remote ? 'ok' : ''}">${ph.remote ? 'ON' : 'OFF'}</span></div>
          <div class="note">From N28C → Mac: start or stop Focus, play/pause/skip music, lock this computer and run a routine. Approvals for missions and routines show in N28C either way.</div>
          <label class="check"><input type="checkbox" id="phRemote" ${ph.remote ? 'checked' : ''}> Let my phone control this computer</label>
          <label class="check"><input type="checkbox" id="phPeek" ${ph.peek ? 'checked' : ''}> Screen peek: let my phone see one screenshot when I ask (you get a notification each time)</label>
        </div>
        <div class="card">
          <div class="card-head"><b>🔔 Phone notifications</b><span class="badge ${ph.devices ? 'ok' : ''}">${ph.devices ? 'ON' : 'NOT SET UP'}</span></div>
          ${ph.devices ? '' : '<div class="note">On your phone: open N28C → Mac → Turn on notifications. (iPhone: add N28C to the Home Screen first.)</div>'}
          ${row('replies', 'Answers', 'when N28C is closed')}${row('missions', 'Missions', 'when one finishes')}${row('routines', 'Routines', 'Morning Brief, Wrap-up, yours')}${row('spaces', 'Shared Spaces', 'when friends post')}${row('visitors', 'Profile visitors', 'when someone looks at your profile')}
          ${time('study', '📚 Study reminder', 'if cards are due', '19:00')}${time('streak', '🔥 Streak-saver', "if today's challenge isn't done", '20:30')}
          <div class="row"><button class="ghost-btn" id="phTest" ${ph.devices ? '' : 'disabled'}>Send a test</button>${ph.inboxId ? '<button class="ghost-btn" id="phInbox">Open "Sent from your phone"</button>' : ''}<span class="note" id="phTestNote" style="flex:1"></span></div>
        </div>` : ''}`;
      paintAwake(); paintSent();
    }
    // v3.4: exactly what this Mac has sent to N28C (only you can read it; it lives in your account's private sync table)
    const SENT_LABEL = k => k === 'status' ? ['📊 Status', 'agents, theme, Cirkts and streak, routines, missions, what is busy'] : k === 'chats' ? ['💬 Chat list', 'titles, previews, Spaces, pins'] : k.startsWith('chat:') ? ['🗨 Open chat', 'the messages of a chat you opened on the phone'] : k === 'study' ? ['📚 Flashcards', 'decks, cards due and study stats'] : k === 'outbox' ? ['📤 Sent to your phone', 'things you sent with “Send to phone”'] : k === 'tts' ? ['🔊 Read-aloud audio', 'the last answer read in your Mac’s voice'] : k === 'direct' ? ['⚡ Direct connection', 'your Mac’s private Tailscale address'] : ['• ' + k, ''];
    async function paintSent() {
      const r = await api.phone.sent?.(); if (!r || current !== 'phone' || !$('tab-phone')) return;
      const kb = n => n > 1024 ? (n / 1024).toFixed(1) + ' KB' : n + ' B', ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago'; };
      const html = `<div class="card" id="sentCard"><div class="card-head"><b>📤 What your phone gets</b><span class="badge">${r.items.length} ITEM${r.items.length === 1 ? '' : 'S'}</span><button class="link-btn" id="sentRefresh" style="margin-left:6px">Refresh</button></div>
        <div class="note">Everything this Mac has sent to N28C since Nexus opened. It goes to your account's private sync space, which only you can read. Your API keys, memory and settings are never sent.</div>
        ${r.items.length ? r.items.map((x, i) => { const [t, d] = SENT_LABEL(x.key); return `<details class="sent-row"><summary><b>${esc(t)}</b><small class="note">${esc(d)}</small><span class="note" style="margin-left:auto;white-space:nowrap">${kb(x.bytes)} · ${ago(x.at)}</span></summary><pre class="sent-pre">${esc(x.preview)}</pre></details>`; }).join('') : `<div class="note">${r.on ? 'Nothing sent yet this session.' : 'N28C is off, so nothing is sent.'}</div>`}</div>`;
      const old = [...document.querySelectorAll('#sentCard')];
      if (old.length) { old[0].outerHTML = html; old.slice(1).forEach(x => x.remove()); } else $('tab-phone').insertAdjacentHTML('beforeend', html);
    }
    // v3.2: keep this Mac awake for the phone (everyone, not just admins), and lid-closed mode
    // v3.3.2: one paint at a time. Before, a click repainted twice at once (the click + the "awake changed" event) and
    // left two copies of the card, so later clicks went to the stale copy and seemed to do nothing.
    let awSeq = 0;
    async function paintAwake() {
      const my = ++awSeq;
      const a = await api.awake.state(), c = a.cfg || {}, s = a.state || {};
      if (my !== awSeq || current !== 'phone' || !$('tab-phone')) return;
      const bright = c.dim === false ? 100 : Math.round(100 - (c.dimLevel ?? 0.45) * 100);
      const chk = (k, label, sub, dis) => `<label class="check"><input type="checkbox" data-aw="${k}" ${c[k] ? 'checked' : ''} ${dis ? 'disabled' : ''}> <span><b>${label}</b> <small class="note">${sub}</small></span></label>`;
      // 3.8 rebuild: one choice (Off / Awake / Awake + screen on), for how long, the battery floor, what's REALLY
      // happening (checked with the system), Reset; dimming and lid-closed mode are their own cards
      const pc = window.nexusPlatform?.win ? 'PC' : 'Mac', mode = !c.keepAwake ? 'off' : c.keepDisplay ? 'screen' : 'awake';
      const seg = [['off', 'Off'], ['awake', 'Awake'], ['screen', 'Awake + screen on']].map(([k, l]) => `<button class="${mode === k ? 'on' : ''}" data-awmode="${k}">${l}</button>`).join('');
      const t = s.truth || {}, floor = s.floor ?? (c.batteryFloor ?? 20);
      const lines = [];
      if (mode !== 'off') lines.push(s.on ? `<li class="ok">✓ ${pc === 'PC' ? 'Windows' : 'macOS'} confirms Nexus is keeping this ${pc} awake${c.keepDisplay ? ' with the screen on' : ''}.</li>` : `<li class="err">⚠ ${esc(t.problem || s.reason || 'Not awake right now.')}</li>`);
      if (s.until) lines.push(`<li>⏱ Until ${new Date(s.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}, then it lets go.</li>`);
      if (s.battery != null) lines.push(`<li>🔋 ${s.battery}%${s.onBattery ? ' on battery' : ' plugged in'}${floor > 0 ? ` · stops below ${floor}% on battery` : ''}</li>`);
      if ((t.holders || []).length) lines.push(`<li>Also keeping it awake: ${t.holders.map(esc).join(', ')}</li>`);
      if (mode === 'off') lines.push(`<li>Your ${pc} sleeps the way it normally does.</li>`);
      const html = (`<div class="card" id="awakeCard">
        <div class="card-head"><b>☕ Keep this ${pc} awake</b><span class="badge ${s.on ? 'ok' : mode !== 'off' ? 'warn' : ''}">${esc((s.short || 'CAN SLEEP').toUpperCase())}</span></div>
        <div class="note">So N28C, routines and missions don't wait for you to wake this ${pc}. Works while Nexus is open (it stays in the ${pc === 'PC' ? 'system tray' : 'menu bar'}).</div>
        <div class="seg aw-seg">${seg}</div>
        ${mode !== 'off' ? `<div class="aw-opts">
          <label class="check"><span><b>For</b></span> <select data-awfor>${[[0, 'Until I turn it off'], [60, '1 hour'], [120, '2 hours'], [240, '4 hours'], [480, '8 hours']].map(([v, l]) => `<option value="${v}" ${(!s.until && !v) ? 'selected' : ''}>${l}</option>`).join('')}${s.until ? '<option selected value="-1">' + 'Until ' + new Date(s.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '</option>' : ''}</select></label>
          <label class="check"><span><b>On battery, stop at</b></span> <select data-awfloor>${[[0, 'Never'], [10, '10%'], [20, '20%'], [30, '30%'], [50, '50%']].map(([v, l]) => `<option value="${v}" ${+floor === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          ${chk('pluggedOnly', 'Only while plugged in', 'on battery it sleeps normally')}</div>` : ''}
        <ul class="aw-truth">${lines.join('')}</ul>
        <div class="row"><button class="ghost-btn" id="awReset" title="Clear anything Nexus or Apoji Admin left behind and apply these settings again">↺ Reset</button><span class="note" id="awResetNote" style="flex:1"></span></div>
      </div>
      ${mode === 'screen' ? `<div class="card" id="awakeDim"><div class="card-head"><b>🌙 Dim when I step away</b><span class="note" id="awDimVal" style="margin-left:auto">${bright >= 100 ? 'None' : `Screen at ${bright}%`}</span></div>
          <input type="range" min="0" max="100" step="5" value="${bright}" data-awbright list="awTicks" style="width:100%"><datalist id="awTicks"><option value="0"></option><option value="55"></option><option value="100"></option></datalist>
          <div class="aw-ticks"><span>0% (dark)</span><span style="left:55%">55%</span><span>None</span></div>
          ${bright < 100 ? `<label class="check"><span><b>Dim after</b></span> <select data-awdim>${[[60, '1 minute'], [120, '2 minutes'], [300, '5 minutes'], [600, '10 minutes'], [1200, '20 minutes']].map(([v, l]) => `<option value="${v}" ${+c.dimAfter === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
          <div class="row aw-real"><span class="note" style="flex:1">${(() => { const b = a.brightness; if (!b?.checked) return 'Checking whether your screens can dim for real…'; const yes = (b.displays || []).filter(d => d.supported); return yes.length ? `✓ Lowers the real brightness on ${yes.map(d => d.builtin ? 'your built-in screen' : 'a display').join(' and ')}${b.displays.length > yes.length ? '; other screens get a dark layer' : ''}.` : esc(b.error || 'Uses a dark layer (your screens don’t let apps change their brightness).'); })()}</span><button class="ghost-btn" id="awTry" title="Dim for a few seconds at this level">Try it</button><button class="link-btn" id="awRecheck">Check again</button></div>
          <small class="note">Touch the mouse or any key and it comes right back.</small></div>` : ''}
      ${window.nexusPlatform?.win ? '' : `<div class="card" id="awakeLid"><div class="card-head"><b>💻 Lid-closed mode</b><span class="badge ${s.lid?.on ? 'ok' : ''}">${s.lid?.on ? (s.lid.closed ? 'LID CLOSED' : 'ON') : c.lidMode ? 'PAUSED' : 'OFF'}</span></div>
        <div class="note">Close the lid and this Mac stays awake: the screen goes dark and it stays locked, but Nexus keeps answering your phone. Follows the battery setting above. Turning it on asks for your Mac password once to allow exactly this.</div>
        <div class="row">${c.lidMode ? '<button class="ghost-btn" id="awLidOff">Turn off</button>' : '<button class="ghost-btn primary" id="awLidOn">Turn on</button>'}${s.lid?.ready ? '<button class="link-btn" id="awRevoke">Remove permission</button>' : ''}<span class="note" id="awNote" style="flex:1">${esc(s.lidText || '')}</span></div></div>`}`);
      const old = [...document.querySelectorAll('#awakeCard')];
      document.querySelectorAll('#awakeDim, #awakeLid').forEach(x => x.remove());
      if (old.length) { old[0].outerHTML = html; old.slice(1).forEach(x => x.remove()); } else if ($('sentCard')) $('sentCard').insertAdjacentHTML('beforebegin', html); else $('tab-phone').insertAdjacentHTML('beforeend', html);
    }
    $('tab-phone').addEventListener('change', async e => {
      if ('awdim' in e.target.dataset) { await api.awake.set({ dimAfter: +e.target.value }); return paintAwake(); }
      if ('awbright' in e.target.dataset) { const b = +e.target.value; await api.awake.set(b >= 100 ? { dim: false } : { dim: true, dimLevel: (100 - b) / 100 }); return paintAwake(); }
      if ('awfor' in e.target.dataset) { if (+e.target.value >= 0) await api.awake.set({ forMinutes: +e.target.value }); return paintAwake(); }
      if ('awfloor' in e.target.dataset) { await api.awake.set({ batteryFloor: +e.target.value }); return paintAwake(); }
      const k = e.target.dataset.aw; if (!k) return;
      await api.awake.set({ [k]: e.target.checked }); paintAwake();
    });
    $('tab-phone').addEventListener('input', e => { if ('awbright' in e.target.dataset && $('awDimVal')) { const b = +e.target.value; $('awDimVal').textContent = b >= 100 ? 'None' : `Screen at ${b}%`; } });
    $('tab-phone').addEventListener('click', async e => {
      if (e.target.closest('#sentRefresh')) return paintSent();
      const md = e.target.closest('[data-awmode]');
      if (md) { const m = md.dataset.awmode; await api.awake.set({ keepAwake: m !== 'off', keepDisplay: m === 'screen' }); return paintAwake(); }
      if (e.target.closest('#awReset')) { const n = $('awResetNote'); n.textContent = 'Resetting…'; const r = await api.awake.reset(); await paintAwake(); if ($('awResetNote')) $('awResetNote').textContent = r.ok ? '✓ Cleared and applied again.' : r.error; return; }
      const tb = e.target.closest('#awTry, #awRecheck');
      if (tb?.id === 'awTry') { const r = await api.awake.testDim(); tb.textContent = r.ok ? 'Dimming…' : 'Can’t'; setTimeout(() => { tb.textContent = 'Try it'; }, 4200); return; }
      if (tb?.id === 'awRecheck') { tb.textContent = 'Checking…'; await api.awake.checkBrightness(); return paintAwake(); }
      const b = e.target.closest('button'); if (!b || !['awLidOn', 'awLidOff', 'awRevoke'].includes(b.id)) return;
      b.disabled = true; const note = t => { if ($('awNote')) { $('awNote').className = 'note err'; $('awNote').textContent = t; } };
      const r = b.id === 'awLidOn' ? await api.awake.lid(true) : b.id === 'awLidOff' ? await api.awake.lid(false) : await api.awake.revoke();
      if (!r.ok) { b.disabled = false; return note(r.error); }
      paintAwake();
    });
    api.awake.onChange?.(() => { if (!$('settings').hidden && current === 'phone' && $('awakeCard')) paintAwake(); });
    $('tab-phone').addEventListener('change', async e => {
      const t = e.target;
      if (t.id === 'phOn') { await api.phone.set({ enabled: t.checked }); setTimeout(renderPhone, 1500); }
      if (t.id === 'phAgent') await api.phone.set({ agent: t.value });
      if (t.id === 'phDirect') { await api.phone.set({ direct: t.checked }); renderPhone(); }
      if (t.id === 'phRemote' || t.id === 'phPeek') { await api.phone.set({ [t.id === 'phRemote' ? 'remote' : 'peek']: t.checked }); renderPhone(); }   // 4.3.0
      if (t.dataset.pn) await api.phone.set({ notify: { [t.dataset.pn]: t.checked } });
      if (t.dataset.pnt) { const tm = $('tab-phone').querySelector(`[data-pntime="${t.dataset.pnt}"]`); tm.disabled = !t.checked; await api.phone.set({ notify: { [t.dataset.pnt]: t.checked ? tm.value : '' } }); }
      if (t.dataset.pntime) await api.phone.set({ notify: { [t.dataset.pntime]: t.value } });
    });
    $('tab-phone').addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'phSend' || b.id === 'phClip') {
        const r = b.id === 'phSend' ? await api.phone.send({ text: $('phText').value }) : await api.phone.sendClipboard();
        $('phNote').className = 'note ' + (r.ok ? 'ok' : 'err'); $('phNote').textContent = r.ok ? (r.sent ? '✓ Sent' : '✓ Sent (no notification: turn them on in N28C)') : r.error;
        if (r.ok && b.id === 'phSend') { $('phText').value = ''; setTimeout(renderPhone, 1200); }
      }
      if (b.id === 'phTest') { const r = await api.phone.test(); $('phTestNote').className = 'note ' + (r.ok && r.sent ? 'ok' : 'err'); $('phTestNote').textContent = r.ok ? (r.sent ? '✓ Sent to your phone' : "Couldn't reach your phone. Turn notifications off and on in N28C.") : r.error; }
      if (b.id === 'phInbox') { await api.phone.openInbox(); close(); }
      if (b.id === 'phDirCheck') { b.disabled = true; b.textContent = 'Checking…'; await api.phone.set({ refreshDirect: true }); renderPhone(); }
    });
    api.phone.onRelay(() => { if (!$('settings').hidden && current === 'phone') renderPhone(); });
    api.phone.onDirect?.(() => { if (!$('settings').hidden && current === 'phone' && !$('tab-phone').contains(document.activeElement)) renderPhone(); });

    // ---------- Theme editor
    let teEdit = null, tePreview = false;
    const teVals = () => ({ id: teEdit?.id, name: $('teName').value.trim() || 'My theme', accent: $('teAccent').value, accent2: $('teAccent2').value, bg: $('teBg').value, text: $('teText').value, glass: +$('teGlass').value });
    function renderThemeEditor() {
      const mine = ctx.settings.customThemes || [];
      $('teBadge').textContent = mine.length ? `${mine.length} SAVED` : 'MAKE YOUR OWN';
      $('teList').innerHTML = mine.map(t => `<div class="te-item ${ctx.settings.theme === t.id ? 'sel' : ''}"><i style="background:${esc(t.bg)};border-color:${esc(t.accent)}"><b style="background:${esc(t.accent)}"></b><b style="background:${esc(t.accent2)}"></b></i><span>${esc(t.name)}</span>
        <button class="ghost-btn" data-teuse="${esc(t.id)}">Use</button><button class="ghost-btn" data-teedit="${esc(t.id)}">Edit</button><button class="ghost-btn danger" data-tedel="${esc(t.id)}">Delete</button></div>`).join('');
      $('teCancel').hidden = !teEdit; $('teSave').textContent = teEdit ? 'Save changes' : 'Save theme';
    }
    const fill = t => { $('teName').value = t.name || ''; $('teAccent').value = t.accent; $('teAccent2').value = t.accent2 || t.accent; $('teBg').value = t.bg; $('teText').value = t.text || '#e8f0ff'; $('teGlass').value = t.glass || .88; };
    const preview = () => { tePreview = true; const t = { ...teVals(), id: '__preview' }; window.NexusTheme.apply({ theme: '__preview', customThemes: [t] }); };
    const endPreview = () => { if (tePreview) { tePreview = false; ctx.applyTheme(); } };
    ['teAccent', 'teAccent2', 'teBg', 'teText', 'teGlass'].forEach(id => $(id).addEventListener('input', preview));
    $('teFrom').addEventListener('click', () => {
      const cs = getComputedStyle(document.documentElement);
      const rgb = v => { const m = String(v).match(/\d+/g); return m ? '#' + m.slice(0, 3).map(n => (+n).toString(16).padStart(2, '0')).join('') : null; };
      const toHex = v => { v = String(v).trim(); return /^#[0-9a-f]{6}$/i.test(v) ? v : rgb(v) || '#3dffa0'; };
      fill({ name: '', accent: toHex(cs.getPropertyValue('--accent')), accent2: toHex(cs.getPropertyValue('--accent-2')), bg: toHex(cs.getPropertyValue('--bg')), text: toHex(cs.getPropertyValue('--text')), glass: .88 }); preview();
    });
    $('teCancel').addEventListener('click', () => { teEdit = null; endPreview(); renderThemeEditor(); });
    $('teSave').addEventListener('click', async () => {
      const t = teVals(); const list = (ctx.settings.customThemes || []).slice();
      const next = teEdit ? list.map(x => x.id === teEdit.id ? { ...t, id: teEdit.id } : x) : [...list, { ...t, id: 'custom-' + Math.random().toString(36).slice(2, 8) }];
      if (next.length > 12) { $('teNote').textContent = 'You can keep up to 12 themes.'; return; }
      const r = await save({ customThemes: next });
      const saved = teEdit ? teEdit.id : r.settings.customThemes.at(-1)?.id;
      await save({ theme: saved }); tePreview = false; teEdit = null; ctx.applyTheme(); fillGeneral();
      $('teNote').textContent = 'Saved and applied.';
    });
    $('teList').addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      const list = ctx.settings.customThemes || [];
      if (b.dataset.teuse) { await save({ theme: b.dataset.teuse }); ctx.applyTheme(); fillGeneral(); }
      if (b.dataset.teedit) { teEdit = list.find(t => t.id === b.dataset.teedit); fill(teEdit); preview(); renderThemeEditor(); }
      if (b.dataset.tedel) { const next = list.filter(t => t.id !== b.dataset.tedel); await save({ customThemes: next, ...(ctx.settings.theme === b.dataset.tedel ? { theme: 'green' } : {}) }); ctx.applyTheme(); fillGeneral(); }
    });

    // ---------- General
    const SLOT = { hotkeyToggle: 'toggle', hotkeyQuick: 'quick', hotkeyQuickChat: 'quickChat', hotkeyScreen: 'screen', hotkeyExplain: 'explain', hotkeyJot: 'jot', hotkeyCommand: 'command', hotkeyPauseSpeech: 'pauseSpeech' };
    const NOTES = {
      hotkeyToggle: 'Shows or hides this chat window. Clicking the menu-bar icon does the same.',
      hotkeyQuick: 'Press once to talk; it stops when you pause. Press again to interrupt.',
      hotkeyQuickChat: 'A small typing bar. Drag it anywhere; it remembers where you left it.',
      hotkeyScreen: 'Looks at the window you are using and opens Quick Chat with it attached.',
      hotkeyExplain: 'Highlight text in any app, press this, and pick Explain, Rewrite, Translate…',
      hotkeyJot: 'A tiny box from anywhere. Type, press Enter, and it is saved in Jots & Docs.',
      hotkeyCommand: 'Opens or closes the fullscreen Command Center (big orb, live panels).',
      hotkeyPauseSpeech: 'Pauses Nexus while it talks, anywhere. Press again to pick up where it stopped.'
    };
    // v3.6 Move to another computer
    // 3.12: accessibility and the answer confidence meter (General)
    function paintA11y() {
      const a = ctx.settings.a11y || {};
      document.querySelectorAll('[data-a11y]').forEach(el => { const k = el.dataset.a11y;
        if (el.type === 'checkbox') el.checked = !!a[k];
        else if (k === 'motion') el.value = a.motion === true ? 'on' : a.motion === false ? 'off' : 'auto';
        else el.value = String(a[k] || 1); });
      document.querySelectorAll('[data-gen]').forEach(el => { el.checked = ctx.settings[el.dataset.gen] !== false; });
    }
    // 4.2.0 usage replays
    if ($('replayOn')) { $('replayOn').checked = ctx.settings.replays !== false; $('replayOn').addEventListener('change', e => save({ replays: e.target.checked })); }
    $('a11yCard')?.addEventListener('change', async e => {
      const k = e.target.dataset.a11y, g = e.target.dataset.gen;
      if (g) { await save({ [g]: e.target.checked }); return; }
      if (!k) return;
      const v = e.target.type === 'checkbox' ? e.target.checked : k === 'motion' ? ({ on: true, off: false }[e.target.value] ?? null) : +e.target.value;
      await save({ a11y: { ...(ctx.settings.a11y || {}), [k]: v } });
      window.NexusTheme?.apply(ctx.settings);
    });
    paintA11y();
    // 3.13: desktop widgets
    const DW = [['nextup', 'Next up (smart)'], ['quests', 'Today’s quests'], ['jot', 'Jot a note'], ['visitors', 'Profile visitors'], ['streak', 'Streak & Cirkts'], ['goals', 'Weekly goals'], ['reminders', 'Reminders'], ['challenge', 'Today’s challenge'], ['study', 'Cards to review'], ['clock', 'Clock'], ['ask', 'Ask Nexus box'], ['focus', 'Focus timer'], ['flashcard', 'Flashcard to review'], ['music', 'Spotify controls'], ['weather', 'Weather']];   // 4.0: + interactive ones
    async function paintDeskW() {
      const r = await api.deskWidgets?.get?.(); if (!r || !$('dwOn')) return; const c = r.cfg;
      $('dwOn').checked = c.on; $('dwTop').checked = c.top; $('dwBadge').textContent = c.on ? 'ON' : ''; $('dwBadge').className = 'badge' + (c.on ? ' ok' : '');
      if ($('dwCarry')) $('dwCarry').checked = c.carry !== false;
      // 4.2.0: move every widget to another monitor (only shown when there's more than one)
      const mons = await api.deskWidgets.displays?.().catch(() => []) || [];
      if ($('dwMon')) { $('dwMon').innerHTML = mons.map(m => `<option value="${esc(m.id)}">${esc(m.label)}${m.main ? ' (main)' : ''} · ${m.w}×${m.h}</option>`).join(''); for (const id of ['dwMon', 'dwMove']) $(id).style.display = mons.length > 1 ? '' : 'none'; $('dwMonNote').textContent = mons.length > 1 ? '' : 'Plug in another monitor to move your widgets there.'; }
      $('dwItems').innerHTML = DW.map(([k, l]) => `<label class="check" style="margin-right:10px"><input type="checkbox" data-dw="${k}" ${c.items.includes(k) ? 'checked' : ''}> ${l}</label>`).join('');
    }
    $('deskwCard')?.addEventListener('change', async e => {
      const t = e.target;
      if (t.id === 'dwOn') await api.deskWidgets.set({ on: t.checked });
      if (t.id === 'dwTop') await api.deskWidgets.set({ top: t.checked });
      if (t.id === 'dwCarry') await api.deskWidgets.set({ carry: t.checked });
      if (t.id === 'dwMon' || t.dataset.layauto !== undefined || t.dataset.layfrom || t.dataset.layto) return;
      if (t.dataset.dw) await api.deskWidgets.set({ items: [...document.querySelectorAll('[data-dw]:checked')].map(x => x.dataset.dw) });
      paintDeskW();
    });
    $('dwArrange')?.addEventListener('click', () => api.deskWidgets.arrange?.());
    // 4.3.0 widget layouts + widget themes
    async function paintLayouts() {
      const box = $('dwLayouts'); if (!box || !api.deskWidgets.layouts) return;
      const L = await api.deskWidgets.layouts();
      const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
      box.innerHTML = L.list.map(x => `<div class="dw-lay ${L.active === x.id ? 'on' : ''}"><button class="ghost-btn ${L.active === x.id ? 'primary' : ''}" data-lay="${esc(x.id)}">${esc(x.name)}</button>
        <select data-layauto="${esc(x.id)}" title="Switch to it by itself"><option value="">By hand</option><option value="time" ${x.auto?.kind === 'time' ? 'selected' : ''}>On a schedule</option><option value="monitors" ${x.auto?.kind === 'monitors' ? 'selected' : ''}>With these monitors</option></select>
        ${x.auto?.kind === 'time' ? `<input type="time" data-layfrom="${esc(x.id)}" value="${esc(x.auto.from)}"><span class="note">to</span><input type="time" data-layto="${esc(x.id)}" value="${esc(x.auto.to)}"><span class="note">${x.auto.days.map(d => DAYS[d]).join(' ')}</span>` : x.auto?.kind === 'monitors' ? `<span class="note">${esc(x.auto.sig === L.monitors ? 'the ones plugged in now' : x.auto.sig.replace(/\+/g, ' + '))}</span>` : ''}
        <span class="note">${x.items.length} widget${x.items.length === 1 ? '' : 's'}</span><button class="icon-btn" data-layrm="${esc(x.id)}" title="Delete layout">✕</button></div>`).join('') || '<div class="note">No layouts yet. Put your widgets where you like them, then save.</div>';
    }
    $('deskwCard')?.addEventListener('click', async e => {
      const b = e.target.closest('[data-lay],[data-layrm],#dwLaySave'); if (!b) return;
      if (b.dataset.lay) { const r = await api.deskWidgets.layoutUse(b.dataset.lay); if (!r.ok) $('dwMonNote').textContent = r.error; }
      if (b.dataset.layrm) { if (!confirm('Delete this layout? Your widgets stay where they are.')) return; await api.deskWidgets.layoutRemove(b.dataset.layrm); }
      if (b.id === 'dwLaySave') { const n = $('dwLayName').value.trim(); if (!n) return $('dwLayName').focus(); await api.deskWidgets.layoutSave(n); $('dwLayName').value = ''; }
      paintLayouts(); paintDeskW();
    });
    $('deskwCard')?.addEventListener('change', async e => {
      const t = e.target, id = t.dataset.layauto || t.dataset.layfrom || t.dataset.layto; if (!id) return; e.stopPropagation();
      const L = (await api.deskWidgets.layouts()).list.find(x => x.id === id);
      if (t.dataset.layauto !== undefined) await api.deskWidgets.layoutAuto(id, t.value === 'time' ? { kind: 'time', from: '08:00', to: '15:00', days: [1, 2, 3, 4, 5] } : t.value === 'monitors' ? { kind: 'monitors' } : null);
      else await api.deskWidgets.layoutAuto(id, { ...L.auto, [t.dataset.layfrom ? 'from' : 'to']: t.value });
      paintLayouts();
    }, true);
    paintLayouts();
    $('dwMove')?.addEventListener('click', async () => { const r = await api.deskWidgets.moveAll?.($('dwMon').value); $('dwMonNote').textContent = r?.ok ? (r.moved ? `Moved ${r.moved} widget${r.moved === 1 ? '' : 's'}.` : 'They’re already there.') : (r?.error || 'Couldn’t move them.'); });
    paintDeskW();
    async function paintTransfer() {
      const r = await api.transfer.info(); const b = $('trBadge'), n = $('trNote'); if (!b) return;
      if (!r.ok || !r.signedIn) { b.textContent = 'NEEDS ACCOUNT FOR UPLOAD'; b.className = 'badge'; n.textContent = r.signedIn === false ? 'Uploading needs your Nexus account (Account tab). A file works without one.' : ''; return; }
      const i = r.info || {};
      b.className = 'badge' + (i.at ? ' ok' : ''); b.textContent = i.at ? 'UPLOADED ' + new Date(i.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }).toUpperCase() : i.missing ? 'NOT SET UP YET' : 'NOTHING UPLOADED';
      n.textContent = i.at ? `Last upload: ${new Date(i.at).toLocaleString()} (${Math.max(1, Math.round((i.size || 0) / 1024))} KB).` : '';
    }
    $('trKeys')?.addEventListener('change', () => { const on = $('trKeys').checked; $('trPass').style.display = on ? '' : 'none'; $('trKeysNote').style.display = on ? '' : 'none'; if (on) $('trPass').focus(); });
    const trOpts = () => { if (!$('trKeys')?.checked) return {}; const p = $('trPass').value; if (p.length < 6) throw new Error('Pick a passcode of at least 6 characters to bring your keys.'); return { passcode: p }; };
    // Electron has no window.prompt, so a small sheet of our own. Resolves the passcode, '' (skip keys) or null (cancel).
    function askPasscode(msg) {
      return new Promise(res => {
        const w = document.createElement('div'); w.className = 'pass-sheet';
        w.innerHTML = `<div class="pass-box"><b>🔑 Your keys</b><p></p><input type="password" placeholder="Passcode" autocomplete="off"><div class="row"><button class="ghost-btn primary" data-a="ok">Bring my keys</button><button class="ghost-btn" data-a="skip">Skip the keys</button><button class="ghost-btn" data-a="no">Cancel</button></div></div>`;
        w.querySelector('p').textContent = msg; document.body.appendChild(w);
        const inp = w.querySelector('input'); inp.focus();
        const end = v => { w.remove(); res(v); };
        w.addEventListener('click', e => { const a = e.target.dataset?.a; if (a === 'ok') end(inp.value || ''); if (a === 'skip') end(''); if (a === 'no') end(null); });
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') end(inp.value || ''); if (e.key === 'Escape') end(null); });
      });
    }
    // when a transfer has keys in it, ask for its passcode (or bring everything but the keys)
    async function withPass(fn) {
      let r = await fn({ passcode: $('trKeys')?.checked ? $('trPass').value : '' });
      while (r?.needPasscode || /passcode doesn't open/.test(r?.error || '')) {
        const p = await askPasscode(r.needPasscode ? 'This transfer has your API keys in it, locked with a passcode.' : "That passcode didn't work. Try again?");
        if (p === null) return { canceled: true };
        r = await fn(p ? { passcode: p, again: true } : { skipKeys: true, again: true });
      }
      return r;
    }
    $('transferCard')?.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return; const n = $('trNote');
      if (b.id === 'trUp' || b.id === 'trExport') { try { trOpts(); } catch (er) { n.className = 'note err'; n.textContent = er.message; return; } }
      const done = r => { n.className = 'note' + (r.ok ? ' ok' : r.canceled ? '' : ' err'); n.textContent = r.canceled ? '' : r.ok ? (r.counts ? `✓ Copied ${r.counts.chats} chat${r.counts.chats === 1 ? '' : 's'}, ${r.counts.decks} deck${r.counts.decks === 1 ? '' : 's'} and ${r.counts.files} file${r.counts.files === 1 ? '' : 's'} ${r.counts.keys ? `, plus ${r.counts.keys} key${r.counts.keys === 1 ? '' : 's'},` : ''} from your ${r.from === 'win32' ? 'PC' : r.from === 'darwin' ? 'Mac' : 'other computer'}. Nexus restarts to finish…` : r.path ? `✓ Saved (${Math.round(r.size / 1024)} KB). Open it on the other computer: Settings → General → Open a file.` : `✓ Uploaded (${Math.round(r.size / 1024)} KB). Now on the other computer: Settings → General → Copy to this computer.`) : r.error; };
      b.disabled = true; n.className = 'note'; n.textContent = 'Working…';
      try {
        if (b.id === 'trUp') { done(await api.transfer.upload(trOpts())); paintTransfer(); }
        if (b.id === 'trDown') { if (!confirm('Copy your chats and data from your other computer into this one? Nothing here is deleted. Nexus restarts afterwards.')) { n.textContent = ''; return; } done(await withPass(o => api.transfer.download(o))); }
        if (b.id === 'trExport') done(await api.transfer.exportFile(trOpts()));
        if (b.id === 'trImport') done(await withPass(o => api.transfer.importFile(o)));
      } finally { b.disabled = false; }
    });
    // 4.0.6: is the window see-through? (older settings only had the amount, so an amount means on)
    function glassOnOf(st) { return st.glassOn === undefined ? (+st.glass || 0) > 0 : !!st.glassOn; }
    function fillGeneral() {
      paintTransfer();
      document.querySelectorAll('input.hotkey').forEach(inp => {
        inp.value = ctx.settings[inp.dataset.slot];
        document.querySelector(`[data-note="${inp.dataset.slot}"]`).textContent = ctx.hotkeys[SLOT[inp.dataset.slot]] ? NOTES[inp.dataset.slot] : '⚠ Could not register this hotkey (another app may be using it).';
      });
      renderThemeEditor();
      paintFbTo(); paintMyReports();
      $('hideOnBlur').checked = ctx.settings.hideOnBlur;
      $('scEnabled').checked = ctx.settings.screen?.enabled !== false;
      $('openAtLogin').checked = !!ctx.settings.openAtLogin;
      $('chatSearchOn').checked = ctx.settings.chatSearch?.enabled !== false;
      api.screen.permission().then(pm => {
        const ok = pm === 'granted';
        $('scBadge').textContent = ok ? 'ALLOWED' : pm === 'not-determined' ? 'ASKS FIRST TIME' : 'PERMISSION OFF';
        $('scBadge').className = 'badge ' + (ok ? 'ok' : '');
        $('scPerm').hidden = ok;
      });
      $('versionLine').textContent = `Nexus '28 v${boot.version} · keys encrypted with ${window.nexusPlatform?.win ? 'Windows' : 'macOS Keychain'} · © ${new Date().getFullYear()} Apoji Delegraphics, an Apoji Group company. All rights reserved.`;
      if ($('brandVer')) $('brandVer').textContent = 'v' + boot.version;
      renderUpdate();
    }
    document.querySelectorAll('input.hotkey').forEach(inp => inp.addEventListener('keydown', async e => {
      e.preventDefault(); e.stopPropagation();
      if (['Meta', 'Control', 'Alt', 'Shift'].includes(e.key)) return;
      const note = document.querySelector(`[data-note="${inp.dataset.slot}"]`);
      const mods = [];
      if (e.metaKey || (window.nexusPlatform?.win && e.ctrlKey)) mods.push('CommandOrControl'); else if (e.ctrlKey) mods.push('Control');
      if (e.altKey) mods.push('Alt');
      if (e.shiftKey) mods.push('Shift');
      if (!mods.length) { note.textContent = 'Use at least one modifier (⌘, ⌥, ⌃).'; return; }
      const keyName = e.code === 'Space' ? 'Space' : e.code.startsWith('Key') ? e.code.slice(3) : e.code.startsWith('Digit') ? e.code.slice(5) : e.key.length === 1 ? e.key.toUpperCase() : e.key;
      const accel = [...mods, keyName].join('+');
      inp.value = accel;
      await save({ [inp.dataset.slot]: accel });
      note.textContent = ctx.hotkeys[SLOT[inp.dataset.slot]] ? `✓ ${accel} saved.` : `⚠ ${accel} is taken — try another.`;
      ctx.onHotkeys();
    }));
    // 4.0.6: the see-through controls are in Profile → Cirkts shop → App themes (wired up in the shop code)
    $('goThemes')?.addEventListener('click', () => open('themes'));
    $('hideOnBlur').addEventListener('change', async e => { await save({ hideOnBlur: e.target.checked }); });
    $('scEnabled').addEventListener('change', async e => { await save({ screen: { enabled: e.target.checked } }); });
    $('openAtLogin').addEventListener('change', async e => { await save({ openAtLogin: e.target.checked }); });
    $('chatSearchOn').addEventListener('change', async e => { await save({ chatSearch: { enabled: e.target.checked } }); });
    $('scPerm').addEventListener('click', () => api.screen.openPermission());
    $('replayTour').addEventListener('click', () => { close(); ctx.startTour(); });
    $('scTest').addEventListener('click', async () => {
      $('scNote').className = 'note'; $('scNote').textContent = 'Looking…';
      const r = await api.screen.capture({ mode: 'window' });
      if (!r.ok) { $('scNote').className = 'note err'; $('scNote').textContent = r.error; return; }
      const a = r.attachment;
      $('scNote').className = 'note ok';
      $('scNote').textContent = `✓ Saw ${a.app || 'the screen'}${a.title ? ' — ' + a.title : ''} · read ${a.chars} characters of text.`;
    });
    // Feedback goes to a GitHub issue (public) or email (private).
    const FB_NOTES = { inbox: ['APOJI TEAM', 'Send', 'Goes straight to the Apoji Team. They can reply, and you see replies right here (and get a notification). Needs your Nexus account.'],
      github: ['GITHUB', 'Open GitHub', 'Opens a prefilled issue on GitHub (public, needs a free GitHub account). Nothing is posted until you press Submit there. A copy always goes to the Apoji Team\'s inbox too.'],
      email: ['EMAIL', 'Open in Mail', 'Opens your mail app with a message to the Apoji Team. Private. A copy always goes to the Apoji Team\'s inbox too.'] };
    const fbDest = () => ['inbox', 'github', 'email'].includes(ctx.settings.feedbackTo) ? ctx.settings.feedbackTo : ctx.cloud?.account?.signedIn ? 'inbox' : 'github';
    function paintFbTo() {
      const to = fbDest();
      $('fbTo').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.to === to));
      [$('fbBadge').textContent, $('fbSend').textContent, $('fbToNote').textContent] = FB_NOTES[to];
    }
    $('fbTo').addEventListener('click', async e => { const b = e.target.closest('[data-to]'); if (!b) return; await save({ feedbackTo: b.dataset.to }); paintFbTo(); });
    $('fbSend').addEventListener('click', async () => {
      const to = fbDest();
      if (to === 'inbox' && !$('fbText').value.trim()) return msg('fbNote', 'Write something first.', 'err');
      const r = await api.feedback({ type: $('fbType').value, text: $('fbText').value, includeInfo: $('fbInfo').checked, to, pictures: fbPics });
      $('fbNote').className = 'note ' + (r.ok ? 'ok' : 'err');
      $('fbNote').textContent = !r.ok ? (r.error || 'Could not send it.') : to === 'inbox' ? '✓ Sent to the Apoji Team. Replies show up below.' : to === 'github' ? 'Opened GitHub. Press Submit new issue there.' : `Opened your mail app. It goes to ${r.to}.`;
      if (r.ok) { $('fbText').value = ''; fbPics = []; paintPics(); paintMyReports(); }
    });
    // 3.8: screenshots on a report (they go with the copy in the Apoji Team inbox, so you need to be signed in)
    let fbPics = [];
    const paintPics = () => { $('fbPicList').innerHTML = fbPics.map((p, i) => `<span class="fb-thumb"><img src="${p}" alt=""><button data-unpic="${i}" title="Remove">✕</button></span>`).join(''); };
    const addPic = file => new Promise(res => { if (!file?.type?.startsWith('image/') || file.size > 6e6 || fbPics.length >= 4) return res(); const r = new FileReader(); r.onload = () => { fbPics.push(r.result); paintPics(); res(); }; r.readAsDataURL(file); });
    $('fbPicAdd').addEventListener('click', () => $('fbPicF').click());
    $('fbPicF').addEventListener('change', async e => { for (const f of e.target.files) await addPic(f); e.target.value = ''; });
    $('fbShot').addEventListener('click', async () => { if (fbPics.length >= 4) return; const r = await api.feedbackShot(); if (r.ok) { fbPics.push(r.data); paintPics(); } });
    $('fbPicList').addEventListener('click', e => { const b = e.target.closest('[data-unpic]'); if (b) { fbPics.splice(+b.dataset.unpic, 1); paintPics(); } });
    $('fbText').addEventListener('paste', e => { for (const it of e.clipboardData?.items || []) if (it.type.startsWith('image/')) addPic(it.getAsFile()); });
    // Your reports + replies from the Apoji Team (v2.2)
    async function paintMyReports(openId) {
      const box = $('fbMine'); if (!box) return;
      const r = await api.feedbackInbox.mine();
      if (!r.ok) { box.innerHTML = `<div class="note">${esc(r.error)}</div>`; return; }
      if (!r.signedIn) { box.innerHTML = '<div class="note">Sign in (Settings → Profile) to send feedback straight to the team and see their replies here.</div>'; return; }
      const ST = { new: 'SENT', triaged: 'SEEN', working: 'WORKING ON IT', fixed: 'FIXED', wontfix: "WON'T FIX", closed: 'CLOSED' };
      box.innerHTML = r.reports.length ? `<div class="card-head" style="margin-top:6px"><b>Your reports</b></div>` + r.reports.map(x => `<details class="fb-r ${x.unread ? 'unread' : ''}" data-rid="${x.id}" ${String(x.id) === String(openId) ? 'open' : ''}>
          <summary><span class="badge ${x.status === 'fixed' ? 'ok' : ''}">${ST[x.status] || x.status.toUpperCase()}</span> ${esc(x.title)}${x.unread ? ' <b class="fb-new">NEW REPLY</b>' : ''}<small class="note"> · ${esc(new Date(x.created_at).toLocaleDateString())}</small></summary>
          <div class="fb-thread"><div class="fb-msg me">${esc(x.body)}</div>${x.replies.map(m => `<div class="fb-msg ${m.is_staff ? 'staff' : 'me'}"><small>${m.is_staff ? '🛡 ' + esc(m.author_name || 'Apoji Team') : 'You'} · ${esc(new Date(m.created_at).toLocaleString())}</small>${esc(m.body)}</div>`).join('')}
            <div class="row"><input data-reply="${x.id}" placeholder="Add more details or reply…"><button class="ghost-btn" data-replysend="${x.id}">Reply</button></div></div></details>`).join('') : '';
    }
    $('feedbackCard').addEventListener('toggle', e => { const d = e.target.closest?.('[data-rid]'); if (d?.open && d.classList.contains('unread')) { api.feedbackInbox.seen(d.dataset.rid); d.classList.remove('unread'); d.querySelector('.fb-new')?.remove(); } }, true);
    $('feedbackCard').addEventListener('click', async e => {
      const b = e.target.closest('[data-replysend]'); if (!b) return;
      const inp = document.querySelector(`[data-reply="${b.dataset.replysend}"]`); if (!inp.value.trim()) return;
      const r = await api.feedbackInbox.reply(b.dataset.replysend, inp.value); if (!r.ok) return msg('fbNote', r.error, 'err');
      paintMyReports(b.dataset.replysend);
    });
    api.feedbackInbox.onOpen(({ id }) => { open('general', 'feedback'); paintMyReports(id); });

    // ---------- Updates
    function renderUpdate() {
      const u = ctx.update || {};
      $('upAuto').checked = ctx.settings.updates?.auto !== false;
      $('upBadge').textContent = u.newer ? `v${u.latest} AVAILABLE` : u.error ? 'OFFLINE' : u.checkedAt ? 'UP TO DATE' : `v${boot.version}`;
      $('upBadge').className = 'badge ' + (u.newer ? 'ok' : '');
      $('upNote').textContent = u.newer ? `You have v${u.current}. Version ${u.latest} is on GitHub.` : u.error ? `Couldn't reach GitHub (${u.error}).` : u.checkedAt ? `You're on the latest version (v${u.current}). Checked ${new Date(u.checkedAt).toLocaleTimeString()}.` : `You have v${boot.version}.`;
      $('upOpen').hidden = !u.newer;
    }
    $('upCheck').addEventListener('click', async e => { e.target.textContent = 'Checking…'; ctx.update = await api.update.check(); e.target.textContent = 'Check now'; renderUpdate(); });
    $('upOpen').addEventListener('click', () => api.update.open());
    $('upAuto').addEventListener('change', async e => { await save({ updates: { auto: e.target.checked } }); });
    api.update.onChange(u => { ctx.update = u; if (current === 'general' && !$('settings').hidden) renderUpdate(); });
    api.wake.onChange(w => { ctx.wake = w; if (current === 'voice' && !$('settings').hidden) renderVoice(); });

    // ---------- Activity
    // ---------- Routines + Morning Brief
    let routineList = boot.routines || [];
    let rtEditing = null;            // routine being edited (object) or null
    const coreAgents = () => P().filter(p => !p.legacy);
    const agentOpts = sel => coreAgents().map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.handle)}</option>`).join('');
    const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const lastRunText = r => r.running ? 'Running now…' : r.lastRun ? `Last run ${ago(r.lastRun)}${r.lastStatus === 'error' ? ' · failed: ' + r.lastError : ''}` : 'Not run yet';
    const nextText = r => r.enabled && r.trigger ? 'watching' : r.enabled && r.nextRun ? `next ${new Date(r.nextRun).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : 'paused';
    function scheduleForm(sch = { type: 'daily', time: '08:00' }) {
      const onceVal = sch.at ? new Date(sch.at - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
      return `<div class="row rt-sched">
          <select id="rtType">${[['daily', 'Every day'], ['weekdays', 'Weekdays'], ['weekly', 'Certain days'], ['hourly', 'Every hour'], ['once', 'Once']].map(([v, l]) => `<option value="${v}" ${sch.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <input id="rtTime" type="time" value="${esc(sch.time || '08:00')}" ${sch.type === 'once' ? 'hidden' : ''}>
          <input id="rtAt" type="datetime-local" value="${esc(onceVal)}" ${sch.type === 'once' ? '' : 'hidden'}>
        </div>
        <div class="day-picks" id="rtDays" ${sch.type === 'weekly' ? '' : 'hidden'}>${DAYS.map((d, i) => `<label><input type="checkbox" value="${i}" ${(sch.days || [1]).includes(i) ? 'checked' : ''}>${d}</label>`).join('')}</div>`;
    }
    function readSchedule() {
      const type = $('rtType').value;
      const sch = { type, time: $('rtTime').value || '08:00' };
      if (type === 'hourly') sch.time = '00:' + (sch.time.split(':')[1] || '00');
      if (type === 'weekly') sch.days = [...document.querySelectorAll('#rtDays input:checked')].map(x => +x.value);
      if (type === 'once') sch.at = $('rtAt').value ? new Date($('rtAt').value).getTime() : 0;
      return sch;
    }
    function renderRoutines() {
      const b = routineList.find(r => r.kind === 'brief') || {};
      const w = routineList.find(r => r.kind === 'wrap') || {};
      const items = routineList.filter(r => r.kind !== 'brief' && r.kind !== 'wrap');
      const sec = b.sections || {}, wsec = w.sections || {};
      const secBox = (k, label) => `<label class="check small"><input type="checkbox" data-sec="${k}" ${sec[k] !== false ? 'checked' : ''}> ${label}</label>`;
      const wBox = (k, label) => `<label class="check small"><input type="checkbox" data-wsec="${k}" ${wsec[k] !== false ? 'checked' : ''}> ${label}</label>`;
      const trig = rtEditing?.trigger || null;
      const TT = [['wifi', 'I join Wi-Fi', 'Network name (blank = any)'], ['headphones', 'Headphones connect', 'e.g. AirPods (blank = any)'], ['app', 'An app opens', 'App name, e.g. Xcode'], ['unlock', 'My Mac unlocks or wakes', '']];
      const form = rtEditing ? `<div class="card rt-form">
          <div class="card-head"><b>${rtEditing.id ? 'Edit routine' : 'New routine'}</b></div>
          <textarea id="rtPrompt" rows="3" placeholder="What should it do? e.g. Summarize today's top tech news in 5 bullets">${esc(rtEditing.prompt || '')}</textarea>
          <div class="row"><input id="rtName" value="${esc(rtEditing.name || '')}" placeholder="Name (optional)"><select id="rtAgent" style="flex:none;width:auto">${agentOpts(rtEditing.agent || 'flash')}</select></div>
          <div class="row"><span class="note" style="flex:none">Runs</span><select id="rtMode" style="flex:none;width:auto"><option value="time" ${trig ? '' : 'selected'}>On a schedule</option><option value="trigger" ${trig ? 'selected' : ''}>When something happens</option></select></div>
          <div id="rtTimeBox" ${trig ? 'hidden' : ''}>${scheduleForm(rtEditing.schedule)}</div>
          <div id="rtTrigBox" ${trig ? '' : 'hidden'}>
            <div class="row"><span class="note" style="flex:none">When</span><select id="rtTrig" style="flex:none;width:auto">${TT.map(([v, l]) => `<option value="${v}" ${trig?.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
              <input id="rtTrigVal" value="${esc(trig?.value || '')}" placeholder="${esc((TT.find(t => t[0] === (trig?.type || 'wifi')) || TT[0])[2])}" ${trig?.type === 'unlock' ? 'hidden' : ''}></div>
            <div class="row"><span class="note" style="flex:none">At most once every</span><select id="rtCool" style="flex:none;width:auto">${[[15, '15 min'], [60, 'hour'], [240, '4 hours'], [720, '12 hours'], [1440, 'day']].map(([v, l]) => `<option value="${v}" ${(trig?.cooldown || 60) === v ? 'selected' : ''}>${l}</option>`).join('')}</select><span class="note" id="rtTrigNote" style="flex:1"></span></div>
          </div>
          <label class="check"><input type="checkbox" id="rtSpeak" ${rtEditing.speak ? 'checked' : ''}> Read the result out loud</label>
          <div class="row" style="justify-content:flex-end"><span class="note" id="rtNote" style="flex:1"></span><button class="ghost-btn" id="rtCancel">Cancel</button><button class="ghost-btn" id="rtSave">Save routine</button></div>
        </div>` : '';
      $('tab-routines').innerHTML = `
        <div class="card brief-card">
          <div class="card-head"><b>☀ Morning Brief</b><span class="badge ${b.enabled ? 'ok' : ''}">${b.enabled ? esc(b.when || '').toUpperCase() : 'OFF'}</span></div>
          <div class="note">Nexus gathers your day itself (weather, calendar, reminders, email, headlines), then an agent writes a short brief. It arrives at the time you pick, or the first time you open your Mac after that. Say "Hey Nexus, good morning" anytime.</div>
          <label class="check"><input type="checkbox" id="bfOn" ${b.enabled ? 'checked' : ''}> Send me a Morning Brief every day</label>
          <div class="row"><span class="note" style="flex:none">At</span><input id="bfTime" type="time" value="${esc(b.schedule?.time || '07:30')}" style="flex:none;width:auto">
            <span class="note" style="flex:none">written by</span><select id="bfAgent" style="flex:none;width:auto">${agentOpts(b.agent || 'flash')}</select><span style="flex:1"></span></div>
          <div class="sec-grid">${secBox('weather', 'Weather')}${secBox('calendar', 'Calendar')}${secBox('reminders', 'Reminders')}${secBox('study', 'Flashcards due')}${secBox('gmail', 'Gmail (Google connector)')}${secBox('headlines', 'Headlines')}${secBox('apoji', 'Apoji News')}${secBox('goals', 'Weekly goals')}${secBox('announcements', 'Nexus news')}${secBox('usage', 'Free chats left')}</div>
          <div class="row"><input id="bfTopics" value="${esc(b.topics || '')}" placeholder="Headline topics (optional), e.g. tech, NC State, Formula 1"><button class="ghost-btn" id="bfSaveTopics">Save</button></div>
          <label class="check"><input type="checkbox" id="bfSpeak" ${b.speak ? 'checked' : ''}> Read it out loud when it arrives</label>
          <div class="row" style="justify-content:flex-end"><span class="note" style="flex:1">${esc(lastRunText(b))}</span>${b.convId ? '<button class="ghost-btn" data-open="brief">Open</button>' : ''}<button class="ghost-btn" data-run="brief">${b.running ? 'Writing…' : 'Get it now'}</button></div>
        </div>
        <div class="card brief-card wrap-card">
          <div class="card-head"><b>☾ Evening Wrap-up</b><span class="badge ${w.enabled ? 'ok' : ''}">${w.enabled ? esc(w.when || '').toUpperCase() : 'OFF'}</span></div>
          <div class="note">At night, Nexus looks back at your day — chats, unfinished checklists, reminders still open, tomorrow's calendar, flashcards due — and an agent writes what you got done, what's left, and the best first thing for tomorrow.</div>
          <label class="check"><input type="checkbox" id="wuOn" ${w.enabled ? 'checked' : ''}> Send me an Evening Wrap-up every day</label>
          <div class="row"><span class="note" style="flex:none">At</span><input id="wuTime" type="time" value="${esc(w.schedule?.time || '21:00')}" style="flex:none;width:auto">
            <span class="note" style="flex:none">written by</span><select id="wuAgent" style="flex:none;width:auto">${agentOpts(w.agent || 'flash')}</select><span style="flex:1"></span></div>
          <div class="sec-grid">${wBox('today', 'Chats today')}${wBox('checklists', 'Unfinished checklists')}${wBox('reminders', 'Open reminders')}${wBox('tomorrow', "Tomorrow's calendar")}${wBox('study', 'Flashcards')}${wBox('stats', 'Streak & Cirkts')}</div>
          <label class="check"><input type="checkbox" id="wuSpeak" ${w.speak ? 'checked' : ''}> Read it out loud when it arrives</label>
          <div class="row" style="justify-content:flex-end"><span class="note" style="flex:1">${esc(lastRunText(w))}</span>${w.convId ? '<button class="ghost-btn" data-open="wrap">Open</button>' : ''}<button class="ghost-btn" data-run="wrap">${w.running ? 'Writing…' : 'Get it now'}</button></div>
        </div>
        <div class="card">
          <div class="card-head"><b>⟳ Routines</b><button class="ghost-btn" id="rtNew">New routine</button></div>
          <div class="note">Prompts that run on a schedule — or when you join Wi-Fi, connect headphones, open an app, or unlock your Mac — with any agent. Each run posts in the Routines space and sends a notification. Paragon still asks before changing anything. Tip: type "every weekday at 8, …" in any chat.</div>
          ${items.length ? `<div class="rt-list">${items.map(r => { const p = P().find(x => x.id === r.agent) || coreAgents()[0]; return `<div class="rt-row ${r.enabled ? '' : 'off'}">
            <label class="switch" title="${r.enabled ? 'Pause' : 'Resume'}"><input type="checkbox" data-toggle="${r.id}" ${r.enabled ? 'checked' : ''}><i></i></label>
            <div class="rt-main"><b>${esc(r.name)}</b><small><i style="background:${p.color}"></i>${esc(p.handle)} · ${esc(r.when)} · ${esc(nextText(r))}</small><small class="${r.lastStatus === 'error' ? 'err' : ''}">${esc(lastRunText(r))}</small></div>
            <div class="rt-btns">${r.convId ? `<button class="link-btn" data-open="${r.id}">Open</button>` : ''}<button class="link-btn" data-run="${r.id}">${r.running ? 'Running…' : 'Run now'}</button><button class="link-btn" data-edit="${r.id}">Edit</button><button class="link-btn danger" data-del="${r.id}">Delete</button></div>
          </div>`; }).join('')}</div>` : '<div class="note">No routines yet.</div>'}
        </div>${form}
        <p class="fine">Routines and the Morning Brief run while Nexus is open. Turn on "Open Nexus when I log in" in General so they never miss.${ctx.settings.openAtLogin ? ' (It\'s on.)' : ''}</p>`;
      if (rtEditing) setTimeout(() => $('rtPrompt')?.focus(), 30);
    }
    // What Nexus can see right now (helps pick a Wi-Fi / headphone name).
    async function trigHint() {
      const el = $('rtTrigNote'); if (!el) return;
      const type = $('rtTrig').value;
      if (type === 'unlock' || type === 'app') { el.textContent = type === 'app' ? 'Runs when the app launches (not when it was already open).' : ''; return; }
      el.textContent = 'Checking…';
      const st = await api.triggers.status();
      if (!st.mac) { el.textContent = 'Triggers work on macOS.'; return; }
      if (type === 'wifi') el.textContent = st.wifi ? (st.wifi.ssid ? `You're on "${st.wifi.ssid}".` : st.wifi.hidden ? 'macOS hides Wi-Fi names unless Location Services is on for Nexus; "any Wi-Fi" always works.' : 'Not on Wi-Fi right now.') : 'Nexus checks every 15 seconds once this is saved.';
      if (type === 'headphones') el.textContent = st.audio ? (st.audio.headphones ? `Connected now: ${st.audio.output}.` : 'No headphones connected right now.') : 'Nexus checks every 15 seconds once this is saved.';
    }
    async function saveRoutine(patch) {
      const r = await api.routines.save(patch);
      if (r.ok) routineList = r.list;
      return r;
    }
    $('tab-routines').addEventListener('change', async e => {
      const t = e.target;
      const b = routineList.find(r => r.kind === 'brief');
      if (t.id === 'bfOn') { await saveRoutine({ id: b.id, enabled: t.checked }); return renderRoutines(); }
      if (t.id === 'bfTime') { await saveRoutine({ id: b.id, schedule: { type: 'daily', time: t.value || '07:30' } }); return renderRoutines(); }
      if (t.id === 'bfAgent') { await saveRoutine({ id: b.id, agent: t.value }); return; }
      if (t.id === 'bfSpeak') { await saveRoutine({ id: b.id, speak: t.checked }); return; }
      if (t.dataset.sec) { await saveRoutine({ id: b.id, sections: { ...b.sections, [t.dataset.sec]: t.checked } }); return; }
      if (t.dataset.toggle) { await saveRoutine({ id: t.dataset.toggle, enabled: t.checked }); return renderRoutines(); }
      const w = routineList.find(r => r.kind === 'wrap');
      if (t.id === 'wuOn') { await saveRoutine({ id: 'wrap', enabled: t.checked }); return renderRoutines(); }
      if (t.id === 'wuTime') { await saveRoutine({ id: 'wrap', schedule: { type: 'daily', time: t.value || '21:00' } }); return renderRoutines(); }
      if (t.id === 'wuAgent') { await saveRoutine({ id: 'wrap', agent: t.value }); return; }
      if (t.id === 'wuSpeak') { await saveRoutine({ id: 'wrap', speak: t.checked }); return; }
      if (t.dataset.wsec) { await saveRoutine({ id: 'wrap', sections: { ...w.sections, [t.dataset.wsec]: t.checked } }); return; }
      if (t.id === 'rtMode') { $('rtTimeBox').hidden = t.value !== 'time'; $('rtTrigBox').hidden = t.value === 'time'; if (t.value !== 'time') trigHint(); }
      if (t.id === 'rtTrig') { const ph = { wifi: 'Network name (blank = any)', headphones: 'e.g. AirPods (blank = any)', app: 'App name, e.g. Xcode', unlock: '' }; $('rtTrigVal').placeholder = ph[t.value]; $('rtTrigVal').hidden = t.value === 'unlock'; trigHint(); }
      if (t.id === 'rtType') { $('rtTime').hidden = t.value === 'once'; $('rtAt').hidden = t.value !== 'once'; $('rtDays').hidden = t.value !== 'weekly'; }
    });
    $('tab-routines').addEventListener('click', async e => {
      const t = e.target.closest('button'); if (!t) return;
      const b = routineList.find(r => r.kind === 'brief');
      if (t.id === 'bfSaveTopics') { await saveRoutine({ id: b.id, topics: $('bfTopics').value.trim().slice(0, 120) }); t.textContent = 'Saved'; setTimeout(() => { t.textContent = 'Save'; }, 1200); return; }
      if (t.id === 'rtNew') { rtEditing = { agent: 'flash', schedule: { type: 'daily', time: '08:00' } }; return renderRoutines(); }
      if (t.id === 'rtCancel') { rtEditing = null; return renderRoutines(); }
      if (t.id === 'rtSave') {
        const byTrigger = $('rtMode').value === 'trigger';
        const patch = { ...(rtEditing.id ? { id: rtEditing.id } : {}), prompt: $('rtPrompt').value, name: $('rtName').value, agent: $('rtAgent').value, schedule: readSchedule(), speak: $('rtSpeak').checked, enabled: true,
          trigger: byTrigger ? { type: $('rtTrig').value, value: $('rtTrigVal').value, cooldown: +$('rtCool').value } : null };
        if (!byTrigger && patch.schedule.type === 'weekly' && !patch.schedule.days.length) return msg('rtNote', 'Pick at least one day.', 'err');
        if (!byTrigger && patch.schedule.type === 'once' && !(patch.schedule.at > Date.now())) return msg('rtNote', 'Pick a time in the future.', 'err');
        const r = await saveRoutine(patch);
        if (!r.ok) return msg('rtNote', r.error, 'err');
        rtEditing = null; return renderRoutines();
      }
      if (t.dataset.edit) { rtEditing = { ...routineList.find(r => r.id === t.dataset.edit) }; return renderRoutines(); }
      if (t.dataset.del) {
        if (!t.dataset.sure) { t.dataset.sure = 1; t.textContent = 'Sure?'; return; }
        const r = await api.routines.remove(t.dataset.del); if (r.ok) routineList = r.list; return renderRoutines();
      }
      if (t.dataset.run) { t.textContent = t.dataset.run === 'wrap' || t.dataset.run === 'brief' ? 'Writing…' : 'Running…'; await api.routines.runNow(t.dataset.run); return; }
      if (t.dataset.open) { const r = routineList.find(x => x.id === t.dataset.open || x.kind === t.dataset.open); if (r?.convId) { close(); api.conv.open(r.convId); } }
    });
    api.routines.onChange(list => { routineList = list; if (!$('routinesModal').hidden && !rtEditing) renderRoutines(); });

    // ---------- 4.0 Profile & Cirkts: your profile card, what you show on it, and the shop
    let shopKind = 'frame', cz = null, shopGift = false, shopGiftTo = '';   // 4.3.0 gift mode
    api.cirkts?.onChange?.(() => { if (!$('settings').hidden && current === 'account') renderProfile(); });
    // 4.0.6: Sets. Each tile is a little card wearing the whole set, what's in it, and one button.
    const PACK_KIND = { frame: 'picture frame', pframe: 'profile frame', ptheme: 'profile theme', effect: 'effect', banner: 'banner', color: 'name color', font: 'name font', theme: 'app theme', skin: 'orb skin' };
    function packsHtml(NC, profile, isOwned) {
      return `<div class="pack-grid">${NC.PACKS.map(p => {
        const its = p.items.map(id => NC.item(id)).filter(Boolean), have = its.filter(isOwned).length, pr = NC.packPrice(p, id => isOwned(NC.item(id) || {}));
        const done = !pr.left.length;
        return `<div class="pack-it ${done ? 'own' : ''}">${NC.packSwatch(p, { name: profile.style?.display_name || profile.nickname, username: profile.username, avatar_url: profile.avatar_url })}
          <div class="pack-info"><b>${esc(p.name)}</b><small>${have} of ${its.length} yours · ${its.map(i => `<span title="${esc(i.name)}">${PACK_KIND[i.kind] || i.kind}</span>`).join(' · ')}</small></div>
          <div class="pack-acts">${done ? `<button class="ghost-btn primary" data-usepack="${esc(p.id)}">Use set</button>`
            : `<button class="ghost-btn primary" data-buypack="${esc(p.id)}" data-price="${pr.price}">${pr.price.toLocaleString()} Cirkts</button><s class="dim">${pr.full.toLocaleString()}</s>${have ? `<button class="link-btn" data-usepack="${esc(p.id)}">Use what I have</button>` : ''}`}</div></div>`;
      }).join('')}</div>`;
    }
    // 4.0.6 beta: Make your own. Pick a look and colors; the tile above updates while you change things.
    const MINE_LABEL = { frame: 'picture frame', pframe: 'profile frame', effect: 'profile effect' };
    function mineHtml(NC, kind, eq) {
      const c = NC.cleanCustom(eq.custom)[kind], LBL = { style: 'Look', anim: 'Moves', shape: 'Shape', dir: 'Direction' }, opt = (id, list, v, names = {}) => `<label class="dim">${LBL[id]}<select data-mine="${id}">${list.map(x => `<option value="${x}" ${x === v ? 'selected' : ''}>${names[x] || x[0].toUpperCase() + x.slice(1)}</option>`).join('')}</select></label>`;
      const num = (id, v, lo, hi, label) => `<label class="dim">${label}<input type="range" data-mine="${id}" min="${lo}" max="${hi}" step="1" value="${v}"></label>`;
      const col = (id, v, label) => `<label class="dim">${label}<input type="color" data-mine="${id}" value="${v}"></label>`;
      const imgKind = kind === 'frame' ? 'frame' : kind === 'pframe' ? 'overlay' : '';
      const styles = { frame: NC.MINE.frame, pframe: NC.MINE.pframe }[kind];
      const NAMES = { image: 'My own picture', ring: 'Gradient ring', double: 'Double ring', dashed: 'Dashed', glow: 'Glow', gradient: 'Gradient line', corners: 'Corner brackets', none: 'Still', spin: 'Spin', pulse: 'Pulse', flow: 'Color flow', up: 'Rise', down: 'Fall', float: 'Drift' };
      return `<div class="pf-custom mine-box" data-minekind="${kind}"><b>Make your own ${MINE_LABEL[kind]} <span class="beta-tag">BETA</span></b>
        <div class="mine-grid">
          ${kind === 'effect' ? opt('shape', NC.MINE.effect, c.shape) + opt('dir', NC.MINE.dir, c.dir, NAMES) : opt('style', styles, c.style, NAMES) + opt('anim', NC.MINE.anim, c.anim, NAMES)}
          ${col('a', c.a, kind === 'effect' ? 'Color' : 'Main color')}${col('b', c.b, 'Second color')}
          ${kind === 'frame' ? num('width', c.width, 1, 5, 'Thickness') : ''}${kind !== 'effect' ? num('glow', c.glow, 0, 3, 'Glow') : num('amount', c.amount, 1, 3, 'How many')}
          ${num('speed', c.speed, 1, 3, 'Speed')}
        </div>
        <div class="row"><button class="ghost-btn primary" id="mineSave">Save and use it</button><span class="note" id="mineNote">Changes show on the tile above. Friends see it after you save.</span></div>
        ${imgKind ? `<div class="mine-up"><b>Or upload your own picture</b><span class="note">${imgKind === 'frame' ? 'A square PNG, WebP or GIF with a see-through middle; it goes around your picture.' : 'A PNG, WebP or GIF the shape of a card with a see-through middle; it goes around your whole card.'} Under 1 MB. The Apoji Team looks at it before anyone else sees it.</span>
          <div class="row" id="mineUpRow"><button class="ghost-btn" data-mineup="${imgKind}">Upload a picture</button><input type="file" id="mineFile" data-kind="${imgKind}" accept="image/png,image/webp,image/gif" hidden><span class="note" id="mineUpNote"></span></div></div>` : ''}
      </div>`;
    }
    function mineRead(kind) {   // what the builder says right now
      const box = document.querySelector(`.mine-box[data-minekind="${kind}"]`), o = {};
      box?.querySelectorAll('[data-mine]').forEach(el => { o[el.dataset.mine] = el.type === 'range' ? +el.value : el.value; });
      return o;
    }
    function minePreview(kind) {
      const NC = window.NexusCosmetics, eq = { ...(cz?.equip || {}) }, custom = { ...(eq.custom || {}), [kind]: mineRead(kind) };
      const tile = document.querySelector(`#pfShop [data-it="${kind}:mine"] .shop-sw`);
      if (tile) tile.innerHTML = NC.swatch(NC.item(kind + ':mine'), { custom, frameImg: eq.frame_img || eq.frame_pending, overlayImg: eq.overlay_img || eq.overlay_pending });
      return custom;
    }
    async function paintMineUploads() {
      const n = $('mineUpNote'); if (!n) return;
      const kind = $('mineFile')?.dataset.kind, list = await api.cirkts.mineUploads().catch(() => []), u = (list || []).find(x => x.kind === kind);
      if (!u || !$('mineUpNote')) return;
      const st = { pending: 'Waiting for the Apoji Team to look at it.', approved: 'Approved. Pick "My own picture" above to use it.', rejected: 'Not approved' + (u.note ? ': ' + u.note : '.') + ' You can upload a different one.' }[u.status] || '';
      $('mineUpNote').textContent = st;
      if (['pending', 'approved'].includes(u.status) && !document.querySelector('[data-minerm]')) $('mineUpRow')?.insertAdjacentHTML('beforeend', `<button class="link-btn danger" data-minerm="${esc(kind)}">Remove</button>`);
    }
    // 4.1.0: who looked at your profile this week (people who are invisible show as "someone")
    async function paintVisitors() {
      const box = $('pfVisits'); if (!box) return;
      const r = await api.social.visitors?.(7).catch(() => null); if (!$('pfVisits')) return;
      if (!r?.ok) { box.remove(); return; }
      const NC = window.NexusCosmetics, list = r.visitors || [], n = r.total || 0;
      box.innerHTML = `<div class="pv-head"><b>PROFILE VISITORS</b><small>this week</small><span>${n.toLocaleString()}</span></div>
        ${list.length ? `<div class="pv-list">${list.slice(0, 8).map(v => v.hidden ? `<span class="pv-who" title="Someone who was invisible">${NC ? NC.avatarHtml('', '?', '', 28) : ''}<small>someone</small></span>`
          : `<button class="pv-who" data-pview="${esc(v.username || '')}" title="${esc((v.name || v.username || '') + ' · ' + (v.visits > 1 ? v.visits + ' visits' : '1 visit'))}">${NC ? NC.avatarHtml(v.avatar_url, v.name || v.username, v.frame, 28, { custom: v.custom, frameImg: v.frame_img }) : ''}<small>${esc(v.name || v.username || '')}</small></button>`).join('')}${list.length > 8 ? `<small class="dim">+${list.length - 8}</small>` : ''}</div>` : '<small class="dim">Nobody yet. Share your username so friends can find you.</small>'}`;
    }
    let pfSeq = 0;
    async function renderProfile() {
      const NC = window.NexusCosmetics; if (!NC) return;
      const seq = ++pfSeq;
      const [czNow, st, m, fl] = await Promise.all([api.cirkts.state(), api.cloud.state().catch(() => ({})), api.metrics.summary(), api.flags.state().catch(() => ({}))]);
      if (seq !== pfSeq) return;   // a newer draw started
      cz = czNow;
      const me = st?.account || {}, signed = !!me.signedIn, eq = { ...(cz.equip || ctx.settings.cirkts?.equip || {}) }, owned = new Set(cz.owned || []);
      const isAdmin = fl.realChannel === 'admin';
      const profile = { username: me.username || '', nickname: ctx.settings.nickname || me.nickname || me.username || 'You', avatar_url: me.avatar || me.avatar_url || '', owner: !!me.owner, online: true,
        style: { ...eq, stats: eq.show_stats !== false ? { streak: m.streak, achievements: m.achievements.filter(x => x.unlocked).length, cirkts: cz.balance } : {} } };
      const sea = NC.season(), seaOk = x => !x.months || x.months.includes(sea.month) || owned.has(x.id) || cz.all;   // 4.1.0 limited items
      const items = (shopKind === 'limited' ? sea.items : cz.catalog.filter(x => x.kind === shopKind && seaOk(x))).filter(x => (!x.owner || me.owner) && (!x.beta || cz.mine)).sort((x, y) => (x.beta ? 1 : 0) - (y.beta ? 1 : 0) || (x.free ? 0 : 1) - (y.free ? 0 : 1) || x.price - y.price);
      const mineOpts = { custom: eq.custom, frameImg: eq.frame_img || eq.frame_pending, overlayImg: eq.overlay_img || eq.overlay_pending };
      const isOwned = it => it.owner ? !!me.owner : (cz.all || owned.has(it.id) || it.price === 0);
      const themeIdOf = it => it.free ? it.key : 'shop-' + it.key;
      const using = it => it.kind === 'skin' ? cz.skin === it.key : it.kind === 'theme' ? cz.theme === themeIdOf(it) : eq[it.kind] === it.id;
      const ownedN = cz.catalog.filter(x => !x.free && isOwned(x)).length;
      const pic = !!(me.avatar || me.avatar_url), pres = eq.presence || 'online';
      const PRES = [['online', 'Online'], ['idle', 'Idle'], ['dnd', 'Do not disturb'], ['invisible', 'Invisible']];
      profile.online = true; profile.self = true;
      // 4.0.4: one tidy card. Left: how others see you. Right: what you can change. Account details sit underneath.
      $('pfHero').innerHTML = `
        <div class="pf-top">
          <div class="pf-card">${NC.card(profile)}
            <div class="row pf-pic">${signed ? `<button class="ghost-btn" id="avPick">${pic ? 'Change picture' : 'Add a picture'}</button>${pic ? '<button class="link-btn danger" id="avRm">Remove</button>' : ''}<input type="file" id="avFile" accept="image/png,image/jpeg,image/webp,image/heic" hidden>` : '<span class="note">Sign in below to add a picture.</span>'}<span class="note" id="avNote"></span>
              ${signed && me.username ? '<button class="link-btn" id="pfPreview">See it the way others do</button>' : ''}</div>
            <div class="pf-cz"><span>CIRKTS</span><b>${cz.balance.toLocaleString()}</b><small>${cz.earned.toLocaleString()} earned · ${ownedN} items</small><button class="link-btn" data-jumpshop="1">Shop</button></div>
            ${signed ? '<div class="pf-visits" id="pfVisits"></div>' : ''}
          </div>
          <div class="pf-side">
            <div class="pf-sec">STATUS</div>
            <div class="pf-pres" id="pfPres">${PRES.map(([k, l]) => `<button data-pres="${k}" class="${pres === k ? 'on' : ''}"><i class="nxp-on nxp-p-${k}"></i>${l}</button>`).join('')}</div>
            <span class="note">${signed ? 'The same status shows in N28C and, for the Apoji Team, in Apoji Admin. Invisible looks offline to everyone else.' : 'Sign in to share your status with friends.'}</span>
            <div class="pf-sec">NAMES</div>
            <div class="pf-two"><label class="dim">Display name <input id="pfDisp" maxlength="32" value="${esc(eq.display_name || '')}" placeholder="${esc(ctx.settings.nickname || me.username || 'What people see')}"></label>
              <label class="dim">Pronouns <input id="pfPron" maxlength="24" value="${esc(eq.pronouns || '')}" placeholder="they/them"></label></div>
            <label class="dim">What Nexus calls you <span class="row"><input id="nickIn" value="${esc(ctx.settings.nickname || '')}" placeholder="${esc(me.username || 'Your name')}" maxlength="40"><button class="ghost-btn" id="nickSave">Save</button></span></label>
            <span class="note" id="nickNote">Your display name is what friends see on your profile. This one is what the agents call you.</span>
            <div class="pf-sec">ABOUT YOU</div>
            <label class="dim">Custom status <input id="pfStatus" maxlength="60" value="${esc(eq.status_text || '')}" placeholder="Studying for finals"></label>
            <label class="dim">Bio <textarea id="pfBio" maxlength="160" rows="2" placeholder="A line about you">${esc(eq.bio || '')}</textarea></label>
            <label class="pf-chk"><input type="checkbox" id="pfStats" ${eq.show_stats !== false ? 'checked' : ''}><span>Show my streak and achievements on my profile</span></label>
            <div class="row"><button class="ghost-btn primary" id="pfSave">Save profile</button><span class="note" id="pfNote"></span></div>
          </div>
        </div>`;
      const custom = (ctx.settings.customThemes || []);
      const defBtn = shopKind === 'pack' || shopKind === 'limited' ? '' : shopKind === 'skin' ? `<button class="shop-it own ${cz.skin === 'aurora' || !cz.skin ? 'using' : ''}" data-defskin="1"><div class="shop-sw">${NC.swatch({ id: 'skin:aurora', kind: 'skin', key: 'aurora' })}</div><b>Aurora</b><small>${cz.skin === 'aurora' || !cz.skin ? 'In use' : 'Default · use'}</small></button>`
        : shopKind === 'theme' ? custom.map(t => `<button class="shop-it own ${cz.theme === t.id ? 'using' : ''}" data-mytheme="${esc(t.id)}"><div class="shop-sw"><div class="nxp-sw" style="background:linear-gradient(135deg,${esc(t.bg || '#000')} 40%,${esc(t.accent || '#3dffa0')} 140%);border:1px solid ${esc(t.accent || '#3dffa0')}"><i style="background:${esc(t.accent || '#3dffa0')}"></i><i style="background:${esc(t.accent2 || t.accent || '#3dffa0')}"></i></div></div><b>${esc(t.name || 'My theme')}</b><small>${cz.theme === t.id ? 'In use' : 'Yours · use'}</small></button>`).join('') + `<button class="shop-it own" data-deftheme="1"><div class="shop-sw"><span class="dim" style="font-size:22px">＋</span></div><b>Make your own</b><small>Theme editor</small></button>`
        : `<button class="shop-it own ${!eq[shopKind] ? 'using' : ''}" data-eq=""><div class="shop-sw"><span class="dim">None</span></div><b>None</b><small>${!eq[shopKind] ? 'In use' : 'Use'}</small></button>`;
      const tagOf = it => it.event && !owned.has(it.id) ? 'Event reward' : shopGift && it.price > 0 && !it.event ? `Gift · ${it.price.toLocaleString()}` : using(it) ? 'In use' : it.free ? 'Free · use' : isOwned(it) ? (cz.all && !owned.has(it.id) && it.price ? 'Admin · use' : 'Owned · use') : `${it.price.toLocaleString()} Cirkts`;
      { const te = $('themeEditorCard'); if (te && $('teHome') && te.parentElement !== $('teHome')) $('teHome').appendChild(te); }   // 4.0.6: keep the editor alive across re-renders
      $('pfShop').innerHTML = `
        <div class="card">
          <div class="card-head"><b>Cirkts shop</b><span class="badge ok">${cz.balance.toLocaleString()} CIRKTS</span><button class="ghost-btn ${shopGift ? 'primary' : ''}" id="giftMode" title="Send something to a friend">🎁 ${shopGift ? 'Gifting' : 'Gift'}</button></div>
          ${shopGift ? `<div class="row gift-row"><input id="giftTo" placeholder="Friend's username" value="${esc(shopGiftTo)}" maxlength="40"><input id="giftNote" placeholder="A note (optional)" maxlength="120" style="flex:1"><span class="note">Then click what to send. You pay; it's theirs.</span></div>` : ''}
          ${isAdmin ? `<label class="check"><input type="checkbox" id="allSkins" ${cz.all ? 'checked' : ''}> Unlock everything in the shop (admin). Turn it off to buy things with Cirkts like everyone else.</label>` : ''}
          <div class="shop-tabs">${NC.KINDS.map(([k, l]) => `<button class="${k === shopKind ? 'on' : ''}" data-shopk="${k}">${l}</button>`).join('')}</div>
          ${shopKind === 'limited' ? `<div class="lim-head"><b>${esc(sea.name)} only</b><span>Leaves the shop in ${sea.daysLeft} day${sea.daysLeft === 1 ? '' : 's'}. Anything you buy is yours to keep.</span></div>` : ''}
          ${shopKind === 'pack' ? packsHtml(NC, profile, isOwned) : `<div class="shop-grid">${defBtn}
            ${items.map(it => `<button class="shop-it ${isOwned(it) ? 'own' : ''} ${using(it) ? 'using' : ''}" data-it="${esc(it.id)}"><div class="shop-sw">${NC.swatch(it, mineOpts)}</div><b>${esc(it.name)}${it.beta ? ' <span class="beta-tag">BETA</span>' : ''}${it.months && shopKind !== 'limited' ? ' <span class="lim-tag">LIMITED</span>' : ''}</b><small>${tagOf(it)}</small></button>`).join('')}
          </div>`}
          ${['frame', 'pframe', 'effect'].includes(shopKind) && cz.mine ? mineHtml(NC, shopKind, eq) : ''}
          ${shopKind === 'banner' && isOwned(cz.catalog.find(x => x.id === 'banner:custom') || {}) ? `<div class="pf-custom"><b>Your own image</b><span class="note">A wide picture or GIF, up to 2 MB. It's cropped to fit the top of your card.</span><div class="row"><button class="ghost-btn primary" id="pfBanPick">${eq.banner_url ? 'Change image' : 'Upload an image'}</button>${eq.banner_url ? '<button class="link-btn danger" id="pfBanRm">Remove</button>' : ''}<input type="file" id="pfBanFile" accept="image/png,image/jpeg,image/webp,image/gif" hidden></div></div>` : ''}
          ${shopKind === 'ptheme' && isOwned(cz.catalog.find(x => x.id === 'ptheme:custom') || {}) ? `<div class="pf-custom"><b>Your own colors</b><span class="note">Two colors for your card, top to bottom.</span><div class="row"><input type="color" id="pfColA" value="${esc(eq.theme_a || '#3dffa0')}"><input type="color" id="pfColB" value="${esc(eq.theme_b || '#0b1a2a')}"><button class="ghost-btn primary" id="pfColSave">Use these colors</button></div></div>` : ''}
          ${shopKind === 'skin' ? `<div class="pf-custom orb-box" id="orbCard"><b>Orb style</b>
              <div class="row"><label class="check"><input type="radio" name="orbStyle" value="detailed" ${ctx.settings.orbStyle !== 'classic' ? 'checked' : ''}> Detailed</label><label class="check"><input type="radio" name="orbStyle" value="classic" ${ctx.settings.orbStyle === 'classic' ? 'checked' : ''}> Classic</label></div>
              <span class="note">Detailed adds instrument rings, ticks, orbiting particles, speaking waves and a name ring around the orb. Classic is the simple orb from before.</span>
              <label class="check"><input type="checkbox" id="sigOrbs" ${ctx.settings.signatureOrbs ? 'checked' : ''}> Signature orbs: each agent wears its own (Solis → Solar, Neodela → Nebula, Flash → Storm, Lyte → Halo, Paragon → Arc Reactor)</label>
              <span class="note">Signature orbs are free. Axiom always wears Crucible. Turn this off to use the skin you pick below.</span></div>` : ''}   <!-- 4.8.2: moved here from Settings → General -->
          ${shopKind === 'theme' ? (() => { const amt = Math.max(0, Math.min(85, +ctx.settings.glass || 0)), on = glassOnOf(ctx.settings), frost = !!ctx.settings.frost;
            return `<div class="pf-custom look-box" id="lookBox"><b>Look</b>
              <div class="row"><label class="check"><input type="radio" name="nxLook" value="observatory" ${ctx.settings.look !== 'classic' ? 'checked' : ''}> Observatory</label><label class="check"><input type="radio" name="nxLook" value="classic" ${ctx.settings.look === 'classic' ? 'checked' : ''}> Classic HUD</label></div>
              <span class="note">Observatory is the starry, gold-and-serif look that matches Orrery. Classic HUD is the green grid from before. Both work with every color theme.</span></div>
            <div class="pf-custom glass-box" id="glassBox"><b>See-through window</b>
              <label class="check"><input type="checkbox" id="glassOn" ${on ? 'checked' : ''}> See what's behind the Nexus window</label>
              <div class="glass-row ${on ? '' : 'off'}"><span class="dim">Solid</span><input type="range" id="glassRange" min="0" max="85" step="1" value="${amt}" ${on ? '' : 'disabled'} style="--v:${amt / 85 * 100}%"><span class="dim">Clear</span><b id="glassVal">${amt}%</b></div>
              <label class="check ${on ? '' : 'dim'}"><input type="checkbox" id="frostOn" ${frost ? 'checked' : ''} ${on ? '' : 'disabled'}> Frosted: blur what's behind it</label>
              <span class="note">${window.nexusPlatform?.win ? 'Frosted needs Windows 11.' : 'Frosted uses the Mac\'s own blur, so text behind the window stays unreadable.'}</span></div>
            <div id="teSlot"></div>`; })() : ''}
          ${shopKind === 'color' && isOwned(cz.catalog.find(x => x.id === 'color:custom') || {}) ? `<div class="pf-custom"><b>Your own color</b><span class="note">One color, or two for a fade.</span><div class="row"><input type="color" id="pfNameA" value="${esc(eq.name_a || '#ff5ea8')}"><label class="row" style="gap:6px;flex:none"><input type="checkbox" id="pfNameFade" ${eq.name_b ? 'checked' : ''}> fade to</label><input type="color" id="pfNameB" value="${esc(eq.name_b || '#5cc8ff')}"><button class="ghost-btn primary" id="pfNameSave">Use it</button></div></div>` : ''}
          <div class="note" id="shopNote">${shopKind === 'pack' ? 'A set is a matching look: frames, profile theme, effect, banner, name style, app theme and orb skin. Buying one gets the pieces you don\'t have yet for 25% less. "Use set" puts all of it on.' : shopKind === 'theme' ? 'Every app theme is here: the free ones, the ones you buy, and your own. They change the whole app and N28C.' : shopKind === 'skin' ? 'Orb skins you had already unlocked with points are yours to keep.' : shopKind === 'pframe' ? 'Profile frames decorate your whole card.' : 'Click something you own to use it. Click something new twice to buy it.'}</div>
        </div>
        <div class="card">
          <div class="card-head"><b>Look someone up</b></div>
          <div class="row"><input id="pfFind" placeholder="Their username, like @alex" maxlength="40" autocomplete="off"><button class="ghost-btn" id="pfFindGo" ${signed ? '' : 'disabled'}>View profile</button></div>
          <span class="note" id="pfFindNote">${signed ? 'See anyone\'s profile card. Friends are in ☰ → People.' : 'Sign in to look people up.'}</span>
        </div>
        <div class="card">
          <div class="card-head"><b>Apoji account</b><span class="badge ${signed ? 'ok' : ''}">${signed ? 'SIGNED IN' : 'SIGNED OUT'}</span></div>
          <div class="note">One Apoji Cloud account for every Apoji app. Your picture, frames and name style show up in N28C, Test Run, Apoji Admin and aARgon3. In another app, sign in with the same account, or link it with a code.</div>
          <div class="row"><button class="ghost-btn" id="pfLink" ${signed ? '' : 'disabled'}>Make a link code</button><code id="pfCode" class="pf-code"></code><span class="note" id="pfLinkNote"></span></div>
        </div>`;
      if (shopKind === 'theme' && window._teOpen && $('teSlot') && $('themeEditorCard')) $('teSlot').appendChild($('themeEditorCard'));
      if (signed) paintVisitors();
      if (['frame', 'pframe'].includes(shopKind) && cz.mine) paintMineUploads();
      (window._pfOrbs || []).forEach(o => o.stop?.()); window._pfOrbs = [];
      document.querySelectorAll('#pfShop canvas.nxp-skin').forEach(c => { try { window._pfOrbs.push(window.NexusOrb.create(c, { color: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#3dffa0', minimal: true, skin: c.dataset.skin })); } catch {} });
    }
    // 4.0.6: the see-through controls. The slider is smooth (1% steps), shows live while you drag and saves when you let go.
    const glassPaint = v => { const r = $('glassRange'); if (r) r.style.setProperty('--v', (v / 85 * 100) + '%'); if ($('glassVal')) $('glassVal').textContent = v + '%'; };
    $('tab-profile').addEventListener('input', e => {
      if (e.target.dataset?.mine) { const k = e.target.closest('.mine-box')?.dataset.minekind; if (k) minePreview(k); return; }
      if (e.target.id !== 'glassRange') return;
      const v = +e.target.value; glassPaint(v); window.NexusTheme.apply({ ...ctx.settings, glass: v, glassOn: true });
      clearTimeout(window._glassT); window._glassT = setTimeout(() => save({ glass: v }), 400);
    });
    $('tab-profile').addEventListener('change', async e => {
      if (e.target.dataset?.mine) { const k = e.target.closest('.mine-box')?.dataset.minekind; if (k) minePreview(k); return; }
      if (e.target.id === 'mineFile' && e.target.files[0]) {
        const f = e.target.files[0], n = $('mineUpNote');
        if (f.size > 1e6) { if (n) n.textContent = 'That picture is over 1 MB.'; return; }
        if (!/^image\/(png|webp|gif)$/.test(f.type)) { if (n) n.textContent = 'Pick a PNG, WebP or GIF.'; return; }
        if (n) n.textContent = 'Uploading…';
        const r = await api.cirkts.mineUpload({ kind: e.target.dataset.kind, bytes: new Uint8Array(await f.arrayBuffer()), mime: f.type });
        if (!r.ok) { if ($('mineUpNote')) $('mineUpNote').textContent = r.error; return; }
        ctx.settings = (await api.setSettings({})).settings; await renderProfile();
        if ($('mineUpNote')) $('mineUpNote').textContent = 'Sent. You can see it now; everyone else will once the Apoji Team approves it.';
        return;
      }
      const id = e.target.id;
      if (id === 'glassRange') { clearTimeout(window._glassT); await save({ glass: +e.target.value }); ctx.applyTheme(); return; }
      if (id === 'glassOn') {
        const on = e.target.checked, patch = { glassOn: on }; if (on && !(+ctx.settings.glass > 0)) patch.glass = 30;
        await save(patch); ctx.applyTheme(); const row = document.querySelector('#glassBox .glass-row'); row?.classList.toggle('off', !on);
        if ($('glassRange')) { $('glassRange').disabled = !on; if (patch.glass) { $('glassRange').value = patch.glass; glassPaint(patch.glass); } }
        if ($('frostOn')) { $('frostOn').disabled = !on; $('frostOn').closest('label')?.classList.toggle('dim', !on); }
        return;
      }
      if (id === 'frostOn') { await save({ frost: e.target.checked }); ctx.applyTheme(); return; }
      if (e.target.name === 'nxLook') { await save({ look: e.target.value === 'classic' ? 'classic' : 'observatory' }); ctx.applyTheme(); await renderProfile(); return; }   // 4.9.2: redraw so the default theme's name and colors follow
    });
    $('tab-profile').addEventListener('change', async e => {
      if (e.target.id === 'pfBanFile' && e.target.files[0]) {   // 4.0.2: your own banner (GIFs stay animated, so they go up as they are)
        const f = e.target.files[0], n = $('shopNote');
        if (f.size > 2e6) { if (n) n.textContent = 'That image is over 2 MB.'; return; }
        if (n) n.textContent = 'Uploading…';
        let bytes = new Uint8Array(await f.arrayBuffer()), mime = f.type;
        if (mime !== 'image/gif') { try { const img = await createImageBitmap(f), w = Math.min(1200, img.width), h = Math.round(w * img.height / img.width), c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h); const blob = await new Promise(r => c.toBlob(r, 'image/webp', .86)); bytes = new Uint8Array(await blob.arrayBuffer()); mime = 'image/webp'; } catch {} }
        const r = await api.cirkts.banner({ bytes: Array.from(bytes), mime });
        if (!r.ok) { if (n) n.textContent = r.error; return; }
        ctx.settings = (await api.setSettings({})).settings; return renderProfile();
      }
      if (e.target.id !== 'allSkins') return;
      await save({ beta: { allSkins: e.target.checked } });
      if (!e.target.checked) {   // turning it off puts you back on things you own
        const cz2 = await api.cirkts.state(), own = new Set(cz2.owned || []), sk = ctx.settings.orbSkin, th = ctx.settings.theme || '';
        if (sk && sk !== 'aurora' && !own.has('skin:' + sk)) { await save({ orbSkin: 'aurora' }); ctx.onSkin?.('aurora'); }
        if (/^shop-/.test(th) && !own.has('theme:' + th.slice(5))) await save({ theme: 'green' });
        const eqp = {}; for (const k of ['frame', 'ptheme', 'font', 'color', 'banner']) { const v = ctx.settings.cirkts?.equip?.[k]; if (v && !own.has(v)) eqp[k] = ''; }
        if (Object.keys(eqp).length) await api.cirkts.equip(eqp);
      }
      ctx.settings = (await api.setSettings({})).settings; renderProfile();
    });
    $('tab-profile').addEventListener('click', async e => {
      const t = e.target.closest('button'); if (!t) return;
      const note = x => { const n = $('shopNote'); if (n) n.textContent = x; };
      if (t.dataset.shopk) { (window._pfOrbs || []).forEach(o => o.stop?.()); window._pfOrbs = []; shopKind = t.dataset.shopk; return renderProfile(); }
      if (t.dataset.pres) { const r = await api.cirkts.presence(t.dataset.pres); if (!r.ok) return note(r.error); ctx.settings = (await api.setSettings({})).settings; return renderProfile(); }
      if (t.dataset.jumpshop) return accJumpTo('pfShop');
      if (t.dataset.mytheme) { await save({ theme: t.dataset.mytheme }); ctx.settings = (await api.setSettings({})).settings; return renderProfile(); }
      if (t.id === 'pfNameSave') { const r = await api.cirkts.equip({ color: 'color:custom', name_a: $('pfNameA').value, name_b: $('pfNameFade').checked ? $('pfNameB').value : '' }); if (!r.ok) return note(r.error); ctx.settings = (await api.setSettings({})).settings; return renderProfile(); }
      if (t.id === 'pfFindGo' || t.id === 'pfPreview') {
        const u = t.id === 'pfPreview' ? (await api.cloud.state()).account?.username : $('pfFind').value.trim().replace(/^@/, '');
        if (!u) return;
        const r = await api.social.card(u); if (!r.ok) { if ($('pfFindNote')) $('pfFindNote').textContent = r.error; return; }
        if (t.id === 'pfPreview') r.card.self = true;
        return window.NexusPeople?.view ? window.NexusPeople.view(r.card) : null;
      }
      if (t.id === 'pfBanPick') return $('pfBanFile').click();
      if (t.id === 'pfBanRm') { const r = await api.cirkts.equip({ banner: '', banner_url: '' }); if (!r.ok) return note(r.error); ctx.settings = (await api.setSettings({})).settings; return renderProfile(); }
      if (t.id === 'pfColSave') { const r = await api.cirkts.equip({ ptheme: 'ptheme:custom', theme_a: $('pfColA').value, theme_b: $('pfColB').value }); if (!r.ok) return note(r.error); ctx.settings = (await api.setSettings({})).settings; return renderProfile(); }
      if (t.dataset.defskin) { await save({ orbSkin: 'aurora' }); ctx.onSkin?.('aurora'); ctx.settings = (await api.setSettings({})).settings; return renderProfile(); }
      if (t.dataset.deftheme) { window._teOpen = !window._teOpen; const slot = $('teSlot'), te = $('themeEditorCard'); if (slot && te) { if (window._teOpen) { slot.appendChild(te); renderThemeEditor(); te.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } else $('teHome')?.appendChild(te); } return; }
      if (t.dataset.eq !== undefined) { const r = await api.cirkts.equip({ [shopKind]: '' }); if (!r.ok) return note(r.error); ctx.settings = (await api.setSettings({})).settings; return renderProfile(); }
      if (t.dataset.buypack) {
        const price = +t.dataset.price;
        if (t.dataset.sure !== '1') { t.dataset.sure = '1'; const was = t.textContent; t.textContent = cz.balance >= price ? 'Click again to buy' : `Need ${(price - cz.balance).toLocaleString()} more`; setTimeout(() => { if (t.isConnected) { delete t.dataset.sure; t.textContent = was; } }, 3500); return; }
        t.disabled = true; const r = await api.cirkts.buyPack(t.dataset.buypack); t.disabled = false; if (!r.ok) return note(r.error);
        const u = await api.cirkts.usePack(t.dataset.buypack); if (u.skin) ctx.onSkin?.(u.skin);
        ctx.settings = (await api.setSettings({})).settings; ctx.applyTheme?.(); await renderProfile(); return note(`Got the ${r.pack.name} set and put it on.`);
      }
      if (t.dataset.usepack) {
        const u = await api.cirkts.usePack(t.dataset.usepack); if (!u.ok) return note(u.error); if (u.skin) ctx.onSkin?.(u.skin);
        ctx.settings = (await api.setSettings({})).settings; ctx.applyTheme?.(); await renderProfile(); return note(u.missing?.length ? `Using what you have. Not yet yours: ${u.missing.join(', ')}.` : 'Set on.');
      }
      if (t.id === 'mineSave') {
        const kind = t.closest('.mine-box')?.dataset.minekind; if (!kind) return;
        const custom = minePreview(kind); t.disabled = true;
        const r = await api.cirkts.custom(custom); if (!r.ok) { t.disabled = false; if ($('mineNote')) $('mineNote').textContent = r.error; return; }
        const e2 = await api.cirkts.equip({ [kind]: kind + ':mine' }); t.disabled = false;
        ctx.settings = (await api.setSettings({})).settings; await renderProfile();
        if ($('mineNote')) $('mineNote').textContent = r.published === false || e2.published === false ? 'Saved on this computer. It goes to your profile when you\'re signed in.' : 'Saved. Friends see it now.';
        return;
      }
      if (t.dataset.mineup) return $('mineFile')?.click();
      if (t.dataset.minerm) { const r = await api.cirkts.mineRemove(t.dataset.minerm); if (r && r.ok === false) return note(r.error); ctx.settings = (await api.setSettings({})).settings; return renderProfile(); }
      if (t.id === 'giftMode') { shopGift = !shopGift; return renderProfile(); }
      if (t.dataset.it && shopGift) {   // 4.3.0 gifts
        const it = cz.catalog.find(x => x.id === t.dataset.it); if (!it || it.price <= 0 || it.event || it.owner) return note('That one can’t be a gift.');
        const to = ($('giftTo')?.value || '').trim().replace(/^@/, ''); shopGiftTo = to; if (!to) { $('giftTo')?.focus(); return note('Type your friend’s username first.'); }
        if (!confirm(`Send ${it.name} to @${to} for ${it.price.toLocaleString()} Cirkts?`)) return;
        const r = await api.cloud.rpc('cirkts_gift', { p_to: to, p_item: it.id, p_note: $('giftNote')?.value || '' });
        if (r?.ok === false) return note(r.error || 'That didn’t work.'); note(`🎁 Sent ${it.name} to @${to}.`); shopGift = false; await api.cirkts.sync?.(); return renderProfile();
      }
      if (t.dataset.it) {
        const it = cz.catalog.find(x => x.id === t.dataset.it); if (!it) return;
        if (it.event && !(cz.owned || []).includes(it.id) && !cz.all) return note(`Earn ${it.name} by finishing its event (Profile → Stats & achievements → Event).`);   // 4.3.0
        const own = cz.all || (cz.owned || []).includes(it.id) || it.price === 0;
        if (!own) {
          if (t.dataset.sure !== '1') { t.dataset.sure = '1'; t.querySelector('small').textContent = cz.balance >= it.price ? `Buy for ${it.price.toLocaleString()}?` : `Need ${(it.price - cz.balance).toLocaleString()} more`; setTimeout(() => { if (t.isConnected) { delete t.dataset.sure; t.querySelector('small').textContent = `${it.price.toLocaleString()} Cirkts`; } }, 3500); return; }
          const r = await api.cirkts.buy(it.id); if (!r.ok) return note(r.error);
          note(`Bought ${it.name}.`);
        }
        if (it.kind === 'skin') { await save({ orbSkin: it.key }); ctx.onSkin?.(it.key); }
        else if (it.kind === 'wtheme') { await api.deskWidgets.set({ theme: it.key }); api.cloud?.rpc('profile_wtheme_set', { p_item: it.id }).catch(() => {}); note(`Your desktop widgets use ${it.name}.`); }   // 4.3.0
        else if (it.kind === 'theme') { await save({ theme: it.free ? it.key : 'shop-' + it.key }); }
        else { const r = await api.cirkts.equip({ [it.kind]: it.id }); if (!r.ok) return note(r.error); }
        ctx.settings = (await api.setSettings({})).settings; return renderProfile();
      }
      if (t.id === 'pfSave') { const r = await api.cirkts.equip({ bio: $('pfBio').value, status_text: $('pfStatus').value, pronouns: $('pfPron')?.value || '', display_name: $('pfDisp')?.value || '', show_stats: $('pfStats').checked }); ctx.settings = (await api.setSettings({})).settings; if (!r.ok) { $('pfNote').textContent = r.error; return; } await renderProfile(); if ($('pfNote')) $('pfNote').textContent = r.published === false ? 'Saved on this computer' : 'Saved'; return; }
      if (t.id === 'pfLink') { const r = await api.social.linkCode(); if (!r.ok) { $('pfLinkNote').textContent = r.error; return; } $('pfCode').textContent = r.code; $('pfLinkNote').textContent = 'Type it into aARgon3 within 15 minutes. It works once.'; return; }
    });

    // ---------- Stats & achievements
    api.metrics.onChange?.(() => { if (!$('settings').hidden && current === 'account') renderStats(); });   // 3.9: another computer's points arrived
    async function renderStats() {
      const m = await api.metrics.summary();
      const fav = m.favorite ? P().find(p => p.id === m.favorite.agent) : null;
      const got = m.achievements.filter(a => a.unlocked).length;
      const stat = (n, l) => `<div class="stat"><b>${esc(String(n))}</b><span>${esc(l)}</span></div>`;
      const fl = await api.flags.state();
      const ch = m.challenge;
      const pins = ((ctx.settings || {}).achPins || []).filter(id => m.achievements.some(a => a.id === id && a.unlocked));   // 4.3.0
      if (!$('tab-stats').dataset.pinWired) { $('tab-stats').dataset.pinWired = '1'; $('tab-stats').addEventListener('change', e => { if (e.target.id === 'feedShare') save({ feedShare: e.target.checked }); }); $('tab-stats').addEventListener('click', async e => {
        const b = e.target.closest('[data-pin]'); if (!b) return;
        const sm = await api.metrics.summary(), cur = (ctx.settings || {}).achPins || [], id = b.dataset.pin;
        const next = cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id].slice(-3);
        const RARE = /^(streak_(30|60|100|365)|centurion|legend|marathon|the_creator)/;
        const pinsOut = next.map(x => sm.achievements.find(a => a.id === x)).filter(Boolean).map(a => ({ id: a.id, name: a.name, icon: a.icon, rare: RARE.test(a.id) || (a.rarity === 'rare') }));
        await save({ achPins: next });
        const r = await api.cloud.rpc('profile_pins_set', { p_pins: pinsOut }).catch(() => null);
        if (r && r.ok === false) ctx.toast?.(r.error || 'Could not update your profile.');
        renderStats();
      }); }
      $('tab-stats').innerHTML = `<h3 class="acc-h">Stats &amp; achievements</h3>
        ${fl.flags.daily_challenge?.on && ch ? `<div class="card challenge-card ${ch.done ? 'done' : ''}">
          <div class="card-head"><b>${esc(ch.icon)} Today's challenge</b><span class="badge ${ch.done ? 'ok' : ''}">${ch.done ? 'DONE ✓' : `+${ch.bonus} CIRKTS`}</span></div>
          <div class="ch-row"><span class="ch-text">${esc(ch.text)}</span><span class="ch-prog">${ch.progress} / ${ch.n}</span></div>
          <div class="w-bar"><i style="width:${Math.round(ch.progress / ch.n * 100)}%"></i></div>
          <div class="note">${ch.streak ? `🔥 ${ch.streak}-day challenge streak · ` : ''}${ch.total} finished all time · A new one every day at midnight.</div>
        </div>` : ''}
        ${m.quests ? `<div class="card quests-card"><div class="card-head"><b>Today's quests</b><span class="badge ${m.quests.all ? 'ok' : ''}">${m.quests.all ? 'ALL DONE ✓' : `${m.quests.done}/3 · +${m.quests.bonus} FOR ALL THREE`}</span></div>
          ${m.quests.list.map(q => `<div class="q-row ${q.done ? 'done' : ''}"><i>${q.done ? '✓' : esc(q.icon)}</i><span>${esc(q.text)}</span><small>${q.done ? 'done' : `${q.progress}/${q.n}`}</small><b>+${q.reward}</b></div>`).join('')}
          <div class="note">New quests every day at midnight. Cirkts go straight to your balance. ${m.quests.total} done all time.</div></div>` : ''}
        ${fl.flags.nexus_wrapped?.on ? `<div class="card wrapped-card"><div class="card-head"><b>✦ Nexus Wrapped ${new Date().getFullYear()}</b><button class="ghost-btn primary" id="openWrapped">Play my Wrapped</button></div>
          <div class="note">Your year in Nexus: top agent, busiest hour, favorite features, what you talked about most, and your Nexus personality. All from this Mac.</div></div>` : ''}
        <div class="card">
          <div class="card-head"><b>Your Nexus</b><span class="badge ok">${esc(String(m.points))} CIRKTS EARNED</span></div>
          <div class="stat-grid">
            ${stat(m.chats, 'messages')}${stat(m.streak + (m.streak === 1 ? ' day' : ' days'), 'streak (best ' + m.bestStreak + ')')}${stat(m.voice, 'by voice')}${stat(m.screen, 'screen looks')}
            ${stat(m.daysActive, 'days active')}${stat(m.missions, 'missions')}${stat(m.routines, 'routines made')}${stat(m.calc, 'calc / convert')}
          </div>
          <div class="note">${fav ? `Favorite agent: <b style="color:${fav.color}">${esc(fav.handle)}</b> (${m.favorite.n} chats)` : 'Chat a bit and your favorite agent shows up here.'}${m.topFeatures.length ? ` · Top features: ${m.topFeatures.map(f => '@' + esc(f.id)).join(' ')}` : ''}</div>
        </div>
        <div class="card">
          <div class="card-head"><b>Achievements</b><span class="badge ${got ? 'ok' : ''}">${got} / ${m.achievements.length}</span></div>
          <div class="note">📌 Pin up to 3 unlocked achievements to show them on your profile (friends see them on your card).</div>
          <label class="check"><input type="checkbox" id="feedShare" ${(ctx.settings || {}).feedShare === false ? '' : 'checked'}> Share my milestones with friends (achievements, all quests done, streaks) in their N28C Friends feed</label>
          <div class="ach-grid">${m.achievements.map(a => `<div class="ach ${a.unlocked ? 'got' : ''} ${pins.includes(a.id) ? 'pinned' : ''}" title="${esc(a.desc)}${a.unlocked ? ' · ' + new Date(a.unlocked).toLocaleDateString() : ''}">
            <span class="ach-icon">${esc(a.icon)}</span><b>${esc(a.name)}</b><small>${esc(a.desc)}</small>${a.unlocked ? `<button class="ach-pin" data-pin="${esc(a.id)}" title="${pins.includes(a.id) ? 'Unpin from profile' : 'Pin to profile'}">📌</button>` : ''}</div>`).join('')}</div>
        </div>
        <p class="fine">Stats are added up across your computers when you're signed in. Counting started ${esc(new Date(m.since).toLocaleDateString())}.</p>`;
      // Live previews of each skin
      $('openWrapped')?.addEventListener('click', () => { close(); ctx.openWrapped?.(); });
    }
    async function renderActivity() {
      const [list, rb] = await Promise.all([api.actions.list(), api.rollback.list()]);
      const pname = id => (P().find(p => p.id === id) || {}).handle || id;
      const when = t => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
      // v2.6 Rollback: changes agents made on this Mac, with Undo
      const rbOpen = rb.filter(e => e.undo && !e.undone).length;
      const rbCard = `<div class="card" id="rollbackCard"><div class="card-head"><b>↶ Rollback</b><span class="badge">${rbOpen} UNDOABLE</span></div>
          <div class="note">Every change an agent makes on this Mac is written down here. Calendar events, reminders, the volume, dark mode and the clipboard can be undone; opening apps or links can't.${P().some(x => x.apex) ? ' You can also ask Axiom: "undo what you did this afternoon".' : ''}</div>
          ${rb.length ? `<div class="act-log">${rb.slice(0, 40).map(e => `<div class="al-row"><time>${when(e.at)}</time><span>${esc(e.label)}${e.detail ? ` <small>· ${esc(e.detail)}</small>` : ''} <small>(${esc(pname(e.persona))})</small></span>
            ${e.undone ? '<span class="al-st ok">UNDONE</span>' : e.undo ? `<button class="ghost-btn" data-rbundo="${esc(e.id)}">Undo</button>` : '<span class="al-st">LOGGED</span>'}</div>`).join('')}</div>` : '<p class="fine">Nothing yet.</p>'}
          ${rbOpen ? '<div class="row"><span class="note" style="flex:1">Undo everything agents changed in the last</span><select id="rbMins" style="flex:none;width:auto"><option value="60">hour</option><option value="240">4 hours</option><option value="1440">day</option><option value="10080">week</option></select><button class="ghost-btn" id="rbAll">Undo</button></div><div class="note" id="rbNote"></div>' : ''}</div>`;
      $('tab-activity').innerHTML = n485AlwaysOnLog() + rbCard + `
        <div class="card-head"><b style="letter-spacing:.2em;font-size:11px;color:var(--muted)">ACTION LOG · LAST ${list.length}</b><button class="ghost-btn" id="alClear">Clear log</button></div>
        ${list.length ? `<div class="act-log">${list.map(a => `<div class="al-row">
          <time>${new Date(a.ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time>
          <span>${esc(a.label)}${a.detail ? ` <small>· ${esc(a.detail)}</small>` : ''}${a.summary ? ` <small>→ ${esc(a.summary)}</small>` : ''} <small>(${esc(pname(a.persona))})</small></span>
          <span class="al-st ${a.status}">${esc(String(a.status).toUpperCase())}</span></div>`).join('')}</div>`
        : '<p class="fine">Every tool Paragon uses (searches, connector calls, approvals) is recorded here on this Mac.</p>'}`;
      $('alClear')?.addEventListener('click', async () => { await api.actions.clear(); renderActivity(); });
      $('rollbackCard').onclick = async e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.rbundo) { b.disabled = true; const r = await api.rollback.undo(b.dataset.rbundo); if (!r.ok) { b.disabled = false; b.textContent = r.error.slice(0, 40); return; } return renderActivity(); }
        if (b.id === 'rbAll') { const m = +$('rbMins').value; if (!confirm(`Undo everything agents changed on this Mac in the last ${$('rbMins').selectedOptions[0].textContent}?`)) return; b.disabled = true; const r = await api.rollback.undoSince(m); await renderActivity(); const n = $('rbNote'); if (n) n.textContent = `Undid ${r.done.length}${r.failed.length ? ` · ${r.failed.length} failed` : ''}`; }
      };
    }

    function openRoutines() { $('routinesModal').hidden = false; renderRoutines(); }
    $('routinesModal').addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target === $('routinesModal')) $('routinesModal').hidden = true; });
    return { open, close, openRoutines, isOpen: () => !$('settings').hidden, refresh: () => !$('settings').hidden && switchTab(current), current: () => current, setPersonas: () => { if (!$('settings').hidden && (current === 'personas' || current === 'account' || current === 'features')) switchTab(current); } };
  }

  window.NexusSettings = { mount };
})();
