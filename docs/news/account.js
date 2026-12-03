// Apoji News accounts (Nexus '28 4.7.0): sign in with your Nexus account.
//   · Your reading follows you: saved posts and groups, highlights and notes, read progress and text size are kept in your
//     account (news_reader) and in this browser, merged both ways, and Nexus shows them too.
//   · Reactions and comments with your Nexus name, picture and frame (moderated in Apoji Admin).
//   · Follow topics: a Nexus notification for new posts, and the Apoji Team's emails if you want them.
//   · Your account page (#/account): your profile card, what you've read, your stats and your choices.
//   · Gladius answers more questions when you're signed in.
// Uses the same Supabase project as Nexus (publishable key only; everything else goes through RPCs with your own token).
(function () {
  'use strict';
  const SB = 'https://yzbnxpkuhlxsuwzbjifx.supabase.co', KEY = 'sb_publishable_LY-EZORCvEQqW6AeQC5a8w_Z7wmeyjn';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ls = { get(k, d) { try { const v = localStorage.getItem('an.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { v == null ? localStorage.removeItem('an.' + k) : localStorage.setItem('an.' + k, JSON.stringify(v)); } catch { /* private */ } } };
  const REACTIONS = [['fire', '🔥', 'Fire'], ['love', '💚', 'Love it'], ['mind', '🤯', 'Mind blown'], ['clap', '👏', 'Well done'], ['idea', '💡', 'Learned something']];
  const TOPICS = [['updates', 'Nexus \'28 updates'], ['articles', 'Every story'], ['Launch', 'Launches'], ['Announcement', 'Announcements'], ['Behind the scenes', 'Behind the scenes']];
  const ago = t => { const s = (Date.now() - new Date(t)) / 1000; return s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + 'm ago' : s < 86400 ? Math.floor(s / 3600) + 'h ago' : s < 604800 ? Math.floor(s / 86400) + 'd ago' : new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); };

  // ---------- sign-in (Supabase Auth, the same accounts as Nexus)
  let session = ls.get('session', null), me = null, profile = null;
  const auth = async (path, body) => {
    const r = await fetch(`${SB}/auth/v1/${path}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error_description || j.msg || j.message || (r.status === 400 ? 'That email and password don\'t match.' : `Sign-in said ${r.status}.`));
    return j;
  };
  const keep = j => { session = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600), user: { id: j.user?.id, email: j.user?.email } }; ls.set('session', session); };
  async function token() {
    if (!session) return null;
    if (session.expires_at * 1000 - Date.now() < 120e3) {
      try { keep(await auth('token?grant_type=refresh_token', { refresh_token: session.refresh_token })); }
      catch { session = null; me = null; ls.set('session', null); paintNav(); return null; }
    }
    return session.access_token;
  }
  async function rpc(name, args = {}, needAuth = false) {
    const t = await token(); if (needAuth && !t) throw new Error('Sign in first.');
    const r = await fetch(`${SB}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + (t || KEY), 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error(/42883|PGRST202|Could not find the function/.test(JSON.stringify(j)) ? 'Accounts are being set up on Apoji News. Try again soon.' : (j?.message || `Apoji News said ${r.status}.`));
    return j;
  }

  // ---------- your reading: this browser + your account, merged
  const SYNCED = k => k === 'bookmarks' || k === 'groups' || k === 'read' || k === 'readAt' || k === 'size' || k.startsWith('hl.');
  function localState() {
    const out = {};
    try { for (const k of Object.keys(localStorage)) if (k.startsWith('an.') && SYNCED(k.slice(3))) out[k.slice(3)] = JSON.parse(localStorage.getItem(k)); } catch { /* private */ }
    return out;
  }
  function merge(a = {}, b = {}) {   // union: saved posts, groups and highlights from both; the furthest you've read; the newest text size
    const out = { ...a, ...b };
    out.bookmarks = { ...(a.bookmarks || {}), ...(b.bookmarks || {}) };
    for (const k of Object.keys(out.bookmarks)) out.bookmarks[k] = [...new Set([...(a.bookmarks?.[k] || []), ...(b.bookmarks?.[k] || [])])];
    out.groups = [...new Set([...(a.groups || []), ...(b.groups || [])])];
    out.read = { ...(a.read || {}) }; for (const [k, v] of Object.entries(b.read || {})) out.read[k] = Math.max(out.read[k] || 0, +v || 0);
    out.readAt = { ...(a.readAt || {}) }; for (const [k, v] of Object.entries(b.readAt || {})) out.readAt[k] = Math.max(out.readAt[k] || 0, +v || 0);
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)].filter(k => k.startsWith('hl.')))) {
      const by = new Map(); for (const h of [...(a[k] || []), ...(b[k] || [])]) if (h && h.id) by.set(h.id, { ...(by.get(h.id) || {}), ...h });
      out[k] = [...by.values()];
    }
    out.size = b.size || a.size;
    return out;
  }
  // "dirty" = changed here since the last sync. A clean browser takes your account's copy as it is (so things you
  // removed on another device stay removed); a dirty one is merged with it first.
  let saveT = null, saving = false;
  function changed(k) { if (!SYNCED(k)) return; ls.set('dirty', true); if (!me) return; clearTimeout(saveT); saveT = setTimeout(save, 2500); }
  async function save() {
    if (!me || saving) return; saving = true;
    try { const st = localState(); await rpc('news_save', { p_state: st }, true); me.state = st; ls.set('dirty', false); setSync('Saved to your account'); }
    catch (e) { setSync('Not saved: ' + e.message, true); }
    saving = false;
  }
  function setSync(t, bad) { const el = $('anSync'); if (el) { el.textContent = t; el.classList.toggle('bad', !!bad); } }
  async function load() {
    if (!session) { paintNav(); return; }
    try { me = await rpc('news_me', {}, true); } catch { me = null; }
    if (!me) { paintNav(); return; }
    if (saveT) { clearTimeout(saveT); saveT = null; await save(); }
    const server = me.state || {}, local = localState(), dirty = ls.get('dirty', true) !== false;
    const merged = dirty || !Object.keys(server).length ? merge(server, local) : server;
    if (!dirty) for (const k of Object.keys(local)) if (!(k in merged)) ls.set(k, null);   // gone from your account: gone here too
    for (const [k, v] of Object.entries(merged)) ls.set(k, v);
    try { const p = await rpc('apoji_profiles', { p_ids: [me.id] }, true); profile = Array.isArray(p) ? p[0] : null; } catch { profile = null; }
    paintNav();
    if (JSON.stringify(merged) !== JSON.stringify(server)) save(); else ls.set('dirty', false);
    window.ApojiNews?.route();
  }

  // ---------- the top bar: Sign in / your picture
  const nameOf = (p = me || {}) => p.nickname || p.display_name || p.username || 'You';
  function avatar(p, size = 32) {
    const C = window.NexusCosmetics, n = nameOf(p);
    if (C?.avatarHtml) return C.avatarHtml(p?.avatar_url || '', n, p?.frame || p?.style?.frame || '', size, { crown: !!p?.owner });
    return p?.avatar_url && /^https:\/\//.test(p.avatar_url) ? `<img class="an-av" src="${esc(p.avatar_url)}" alt="" style="width:${size}px;height:${size}px">` : `<span class="an-av an-ini" style="width:${size}px;height:${size}px">${esc(n[0] || '?')}</span>`;
  }
  function paintNav() {
    const box = $('acct'); if (!box) return;
    box.innerHTML = me ? `<button class="acct-btn" id="acctBtn" aria-label="Your account" title="${esc(nameOf())}">${avatar({ ...(profile || {}), ...me, frame: profile?.frame }, 30)}</button>`
      : `<button class="btn small ghost" id="acctBtn">Sign in</button>`;
    $('acctBtn').onclick = () => me ? (location.hash = '#/account') : signInModal();
    document.body.classList.toggle('signed-in', !!me);
  }

  // ---------- modals (the page's own modal box)
  function modal(html) { const m = $('modal'); m.innerHTML = '<button class="icon-btn x" data-close="modal" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' + html; m.hidden = false; $('overlay').hidden = false; return m; }
  function close() { $('modal').hidden = true; $('overlay').hidden = true; }
  function signInModal(why) {
    const m = modal(`<div class="an-signin"><img src="../companion/icon-192.png" alt="" class="an-logo"><h3>Sign in to Apoji News</h3><p>${esc(why || 'Use your Nexus account: your reading follows you everywhere, and you can react, comment and follow topics.')}</p>
      <form id="anForm" class="an-form"><input type="email" id="anEmail" placeholder="Email" autocomplete="email" required><input type="password" id="anPw" placeholder="Password" autocomplete="current-password" required>
      <button class="btn primary" id="anGo">Sign in</button><p class="an-err" id="anErr" hidden></p></form>
      <div class="an-links"><button class="link-btn" id="anForgot">Forgot your password?</button><a class="link-btn" href="../try/" target="_blank" rel="noopener">No account? Make one free in Test Run →</a></div></div>`);
    setTimeout(() => $('anEmail')?.focus(), 60);
    $('anForm').onsubmit = async e => {
      e.preventDefault(); const b = $('anGo'), err = $('anErr'); b.disabled = true; b.textContent = 'Signing in…'; err.hidden = true;
      try { keep(await auth('token?grant_type=password', { email: $('anEmail').value.trim(), password: $('anPw').value })); close(); await load(); toast(`Welcome, ${nameOf()}`); }
      catch (er) { err.textContent = er.message; err.hidden = false; b.disabled = false; b.textContent = 'Sign in'; }
    };
    $('anForgot').onclick = async () => {
      const email = $('anEmail').value.trim(); if (!email) { $('anErr').textContent = 'Type your email first.'; $('anErr').hidden = false; return; }
      try { await auth('recover', { email }); $('anErr').textContent = 'Check your email for a link to reset your password.'; $('anErr').hidden = false; } catch (er) { $('anErr').textContent = er.message; $('anErr').hidden = false; }
    };
  }
  function toast(t) { let el = $('anToast'); if (!el) { el = document.createElement('div'); el.id = 'anToast'; el.className = 'an-toast'; document.body.appendChild(el); } el.textContent = t; el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 2600); }
  async function signOut() { try { const t = await token(); if (t) fetch(`${SB}/auth/v1/logout`, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + t } }); } catch { /* fine */ }
    session = null; me = null; profile = null; ls.set('session', null); paintNav(); location.hash = '#/'; toast('Signed out. Your reading stays in this browser.'); }
  const need = why => { if (me) return true; signInModal(why); return false; };

  // ---------- on a post: reactions, follow, comments
  async function post(p, root) {
    const key = p.key, rx = root.querySelector('#react'), cm = root.querySelector('#comments'); if (!rx || !cm) return;
    const topic = p.kind === 'update' ? 'updates' : p.category;
    const paintRx = (data = {}) => {
      const c = data.counts || {}, mine = data.mine || [];
      rx.innerHTML = `<div class="rx">${REACTIONS.map(([k, e, t]) => `<button class="rx-b ${mine.includes(k) ? 'on' : ''}" data-rx="${k}" title="${t}" aria-pressed="${mine.includes(k)}"><span>${e}</span>${c[k] ? `<b>${c[k]}</b>` : ''}</button>`).join('')}</div>
        <button class="btn small ghost follow ${me && (me.topics || []).includes(topic) ? 'on' : ''}" data-follow="${esc(topic)}">${me && (me.topics || []).includes(topic) ? '✓ Following' : '＋ Follow'} ${esc(p.kind === 'update' ? 'updates' : p.category)}</button>`;
    };
    paintRx();
    rpc('news_reactions_for', { p_keys: [key] }).then(r => { if (window.ApojiNews?.current === p) paintRx(r?.[key]); }).catch(() => {});
    rx.onclick = async e => {
      const b = e.target.closest('[data-rx]'), f = e.target.closest('[data-follow]');
      if (b) { if (!need('Sign in to react.')) return; b.disabled = true; try { paintRx(await rpc('news_react', { p_key: key, p_kind: b.dataset.rx }, true)); } catch (er) { toast(er.message); } }
      if (f) { if (!need('Sign in to follow topics and get a Nexus notification when something new is posted.')) return;
        const t = new Set(me.topics || []); t.has(topic) ? t.delete(topic) : t.add(topic); me.topics = [...t];
        try { await rpc('news_save', { p_topics: me.topics }, true); toast(t.has(topic) ? `Following ${p.kind === 'update' ? 'updates' : p.category}. Nexus will tell you about new posts.` : 'Unfollowed'); } catch (er) { toast(er.message); }
        rpc('news_reactions_for', { p_keys: [key] }).then(r => paintRx(r?.[key])).catch(() => paintRx()); }
    };
    await comments(p, cm);
  }
  async function comments(p, cm) {
    const key = p.key;
    cm.innerHTML = `<div class="sec-head" style="margin-top:48px"><div><div class="kicker">Conversation</div><h2>Comments <span class="muted" id="cmN"></span></h2></div></div><div id="cmList" class="cm-list"><div class="loading" style="padding:30px"><span class="spin"></span></div></div><div id="cmForm"></div>`;
    let list = [];
    try { list = await rpc('news_comments_for', { p_key: key }) || []; } catch (e) { $('cmList').innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
    if (window.ApojiNews?.current !== p) return;
    const tops = list.filter(c => !c.parent), kids = id => list.filter(c => c.parent === id);
    const one = c => `<div class="cm ${c.status !== 'visible' ? 'gone' : ''}" data-cm="${c.id}">${avatar(c.who, 34)}<div class="cm-b"><div class="cm-h"><b>${esc(c.who?.nickname || c.who?.username || 'Someone')}</b>${c.who?.username ? `<span class="muted">@${esc(c.who.username)}</span>` : ''}<span class="muted">· ${esc(ago(c.at))}${c.edited ? ' · edited' : ''}</span></div>
      <div class="cm-t">${c.status === 'visible' ? esc(c.body).replace(/\n/g, '<br>') : '<i class="muted">This comment was removed.</i>'}</div>
      ${c.status === 'visible' ? `<div class="cm-a">${!c.parent ? '<button class="link-btn" data-reply>Reply</button>' : ''}${c.mine ? '<button class="link-btn" data-edit>Edit</button><button class="link-btn" data-del>Delete</button>' : '<button class="link-btn" data-report>Report</button>'}</div>` : ''}</div></div>`;
    $('cmN').textContent = list.filter(c => c.status === 'visible').length || '';
    $('cmList').innerHTML = tops.map(c => one(c) + (kids(c.id).length ? `<div class="cm-kids">${kids(c.id).map(one).join('')}</div>` : '')).join('') || '<p class="muted cm-empty">No comments yet. Start the conversation.</p>';
    const form = (parent = null, val = '', edit = null) => me ? (me.can_post === false ? '<p class="muted">Your account can\'t comment right now.</p>' : `<form class="cm-form" data-parent="${parent || ''}" data-edit="${edit || ''}">${avatar({ ...(profile || {}), ...me }, 34)}<div style="flex:1"><textarea maxlength="2000" rows="3" placeholder="${parent ? 'Write a reply…' : 'Add to the conversation…'}">${esc(val)}</textarea><div class="cm-fa"><small class="muted">Be kind. Comments show your Nexus name and picture.</small><span class="sp"></span>${parent || edit ? '<button type="button" class="btn small ghost" data-cancel>Cancel</button>' : ''}<button class="btn small primary">${edit ? 'Save' : parent ? 'Reply' : 'Comment'}</button></div></div></form>`)
      : `<div class="cm-signin"><p>Sign in with your Nexus account to join the conversation.</p><button class="btn small primary" data-signin>Sign in</button></div>`;
    $('cmForm').innerHTML = form();
    const sec = $('comments');
    sec.onsubmit = async e => {
      e.preventDefault(); const f = e.target.closest('.cm-form'); if (!f) return; const t = f.querySelector('textarea').value.trim(); if (!t) return;
      const b = f.querySelector('.primary'); b.disabled = true;
      try { if (f.dataset.edit) await rpc('news_comment_edit', { p_id: +f.dataset.edit, p_body: t }, true); else await rpc('news_comment_add', { p_key: key, p_body: t, p_parent: f.dataset.parent ? +f.dataset.parent : null }, true); comments(p, cm); }
      catch (er) { toast(er.message); b.disabled = false; }
    };
    sec.onclick = async e => {
      if (e.target.closest('[data-signin]')) return signInModal('Sign in to comment.');
      const c = e.target.closest('[data-cm]'), id = c && +c.dataset.cm, item = list.find(x => x.id === id);
      if (e.target.closest('[data-cancel]')) return comments(p, cm);
      if (e.target.closest('[data-reply]')) { if (!need('Sign in to reply.')) return; sec.querySelectorAll('.cm-form[data-parent]:not([data-parent=""])').forEach(x => x.remove()); c.insertAdjacentHTML('afterend', form(id)); c.nextElementSibling.querySelector('textarea').focus(); return; }
      if (e.target.closest('[data-edit]') && item) { c.outerHTML = form(item.parent, item.body, id); return; }
      if (e.target.closest('[data-del]')) { if (!confirm('Delete your comment?')) return; try { await rpc('news_comment_delete', { p_id: id }, true); comments(p, cm); } catch (er) { toast(er.message); } return; }
      if (e.target.closest('[data-report]')) { if (!need('Sign in to report a comment.')) return; const why = prompt('What\'s wrong with this comment? (optional)', ''); if (why === null) return; try { await rpc('news_comment_report', { p_id: id, p_reason: why }, true); toast('Thanks. The Apoji Team will take a look.'); } catch (er) { toast(er.message); } }
    };
  }

  // ---------- your account page
  async function page(root) {
    if (!me) { root.innerHTML = `<div class="an-gate"><img src="../companion/icon-192.png" alt="" class="an-logo"><h1>Your Apoji News account</h1><p class="muted">Sign in with your Nexus account to keep your reading in sync, react, comment and follow what you care about.</p><button class="btn primary" id="gateIn">Sign in</button></div>`; $('gateIn').onclick = () => signInModal(); return; }
    const A = window.ApojiNews, posts = A?.posts || [], st = localState(), read = st.read || {}, at = st.readAt || {};
    const hl = Object.entries(st).filter(([k]) => k.startsWith('hl.')).flatMap(([, v]) => v || []);
    const done = Object.values(read).filter(v => v >= 95).length, saved = Object.keys(st.bookmarks || {}).length;
    const hist = Object.entries(at).sort((a, b) => b[1] - a[1]).map(([k, t]) => [posts.find(p => p.key === k), t, read[k] || 0]).filter(x => x[0]).slice(0, 12);
    const C = window.NexusCosmetics, card = C?.card && profile ? C.card({ ...profile, owner: me.owner, style: profile }, { size: 'full' }) : `<div class="an-pcard">${avatar(me, 72)}<div><h2>${esc(nameOf())}</h2>${me.username ? `<p class="muted">@${esc(me.username)}</p>` : ''}</div></div>`;
    root.innerHTML = `<header class="page-head"><div class="kicker">Your account</div><h1>Hi, ${esc(nameOf())}</h1><p class="muted">Signed in with your Nexus account${session?.user?.email ? ' (' + esc(session.user.email) + ')' : ''}. <span id="anSync" class="an-sync">Your reading is in sync</span></p></header>
      <div class="an-grid">
        <div class="an-col">
          <div class="an-card-wrap">${card}</div>
          <p class="muted" style="font-size:13.5px;margin:10px 4px 0">Your picture, frame and name come from Nexus. <a href="../companion/" style="color:var(--accent)">Change them in N28C →</a></p>
          <div class="stats an-stats">${[[done, 'posts read'], [saved, 'saved'], [hl.length, 'highlights'], [hl.filter(h => h.note).length, 'notes'], [me.stats?.reactions || 0, 'reactions'], [me.stats?.comments || 0, 'comments']].map(([b, s]) => `<div><b>${b}</b><small>${s}</small></div>`).join('')}</div>
          <div class="card-panel"><h3 style="margin:0 0 4px">Follow</h3><p class="muted" style="margin:0 0 12px;font-size:14px">New posts in these show up as a notification in Nexus.</p>
            <div class="an-topics">${TOPICS.map(([k, l]) => `<label class="an-tg"><input type="checkbox" data-topic="${esc(k)}" ${(me.topics || []).includes(k) ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div>
            <label class="an-sw"><input type="checkbox" id="anNotify" ${me.notify !== false ? 'checked' : ''}><span>Notify me in Nexus</span></label>
            <label class="an-sw"><input type="checkbox" id="anEmailOn" ${me.email ? 'checked' : ''}><span>Email me when the Apoji Team sends a post I follow</span></label></div>
          <div class="card-panel"><h3 style="margin:0 0 10px">Reading</h3><div class="seg">${['small', 'medium', 'large'].map(s => `<button data-size="${s}" class="${(st.size || 'medium') === s ? 'on' : ''}">${s[0].toUpperCase() + s.slice(1)} text</button>`).join('')}</div>
            <p class="muted" style="font-size:13.5px;margin:12px 0 0">Gladius gives you ${me ? '110' : '55'} questions a day while you're signed in.</p></div>
          <div class="row-btns"><button class="btn ghost" id="anSyncNow">Sync now</button><button class="btn danger" id="anOut">Sign out</button></div>
        </div>
        <div class="an-col">
          <div class="sec-head" style="margin-top:0"><div><div class="kicker">History</div><h2>Recently read</h2></div><a href="#/saved">Saved posts →</a></div>
          <div class="an-hist">${hist.map(([p, t, r]) => `<a class="trow" href="${p.kind === 'update' ? '#/update/' + esc(p.version) : '#/a/' + esc(p.slug)}" data-k="${esc(p.key)}" style="text-decoration:none;grid-template-columns:1fr auto"><span class="t">${esc(p.kind === 'update' ? `Nexus '28 ${p.version}: ${p.headline}` : p.title)}</span><span class="d">${r >= 95 ? '✓ read' : r + '%'} · ${esc(ago(t))}</span></a>`).join('') || '<p class="muted">Posts you open show up here.</p>'}</div>
        </div>
      </div>`;
    root.onchange = async e => {
      const t = e.target;
      if (t.dataset.topic != null) { me.topics = [...root.querySelectorAll('[data-topic]:checked')].map(i => i.dataset.topic); try { await rpc('news_save', { p_topics: me.topics }, true); toast('Saved'); } catch (er) { toast(er.message); } }
      if (t.id === 'anNotify' || t.id === 'anEmailOn') { const o = t.id === 'anNotify' ? { p_notify: t.checked } : { p_email: t.checked }; Object.assign(me, t.id === 'anNotify' ? { notify: t.checked } : { email: t.checked }); try { await rpc('news_save', o, true); toast('Saved'); } catch (er) { toast(er.message); } }
    };
    root.onclick = async e => {
      const s = e.target.closest('[data-size]'); if (s) { ls.set('size', s.dataset.size); document.documentElement.className = 'size-' + s.dataset.size; root.querySelectorAll('[data-size]').forEach(b => b.classList.toggle('on', b === s)); changed('size'); return; }
      if (e.target.id === 'anOut') return signOut();
      if (e.target.id === 'anSyncNow') { setSync('Syncing…'); await load(); setSync('Your reading is in sync'); }
    };
  }

  window.AN = { load, changed, post, page, rpc, token, signInModal, get me() { return me; }, merge, REACTIONS, TOPICS };
  document.addEventListener('DOMContentLoaded', () => { paintNav(); load(); });
  window.addEventListener('focus', () => { if (me && Date.now() - (window.AN._lastFocus || 0) > 5 * 60e3) { window.AN._lastFocus = Date.now(); load(); } });
})();
