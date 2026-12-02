// Apoji_News 0.28 (Nexus '28 4.6.0): news, stories and every Nexus '28 update in one place (What's New lives here now).
//   · Articles: Supabase public.articles (written in Apoji Admin → News; only published ones are readable)
//   · Updates:  ../whats-new/changes.json (written by every release), one post per version
//   · Gladius o28: the "news" server function (free Nexus key, 55 questions a day; the key never reaches this page)
// Bookmarks (+ groups), highlights with notes, reading progress and text size stay in this browser.
(function () {
  'use strict';
  const SB = 'https://yzbnxpkuhlxsuwzbjifx.supabase.co', KEY = 'sb_publishable_LY-EZORCvEQqW6AeQC5a8w_Z7wmeyjn';
  const FN = SB + '/functions/v1/news';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const md = t => window.NexusMarkdown ? window.NexusMarkdown.render(t) : `<p>${esc(t)}</p>`;
  const store = {
    get(k, d) { try { const v = localStorage.getItem('an.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('an.' + k, JSON.stringify(v)); } catch { /* private mode */ } }
  };
  const NEW_DAYS = 14;
  let posts = [], view = [], cur = null, filter = 'all', q = '';
  const marks = () => store.get('bookmarks', {});     // key → [group names] ('' = no group)
  const groups = () => store.get('groups', []);
  const hls = key => store.get('hl.' + key, []);      // [{ id, text, color, cat, note, ai }]
  const readMap = () => store.get('read', {});        // key → 0..100

  // ---------- data
  const sanitize = html => {   // articles are written by the Apoji Team, but keep scripts and handlers out anyway
    const t = document.createElement('template'); t.innerHTML = String(html || '');
    t.content.querySelectorAll('script,style,iframe:not([src^="https://www.youtube"]),object,embed,link,meta').forEach(n => n.remove());
    t.content.querySelectorAll('*').forEach(n => { for (const a of [...n.attributes]) if (/^on/i.test(a.name) || (/^(href|src)$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) n.removeAttribute(a.name); });
    return t.innerHTML;
  };
  const words = s => String(s || '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  async function loadArticles() {
    const r = await fetch(`${SB}/rest/v1/articles?select=num,slug,title,summary,body,images,category,tags,pinned,publish_at,reading_minutes,version,author&order=publish_at.desc&limit=500`, { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } });
    if (!r.ok) throw new Error('articles ' + r.status);
    return (await r.json()).map(a => ({ key: 'a:' + a.slug, kind: 'article', num: a.num, slug: a.slug, title: a.title, summary: a.summary || '', html: sanitize(a.body), images: Array.isArray(a.images) ? a.images : [],
      category: a.category || 'News', tags: a.tags || [], pinned: !!a.pinned, date: new Date(a.publish_at), minutes: a.reading_minutes || Math.max(1, Math.round(words(a.body) / 220)), version: a.version || '', author: a.author || '' }));
  }
  // release notes: changes.json (every release) plus notes published from Apoji Admin (they win for the same version)
  async function loadUpdates() {
    const [file, db] = await Promise.all([fetch('../whats-new/changes.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : []).catch(() => []),
      fetch(`${SB}/rest/v1/release_notes?select=version,title,date,highlights&app=eq.nexus&published=is.true`, { headers: { apikey: KEY } }).then(r => r.ok ? r.json() : []).catch(() => [])]);
    const by = new Map(file.map(e => [e.version, e])); for (const e of db || []) if (e && e.version && Array.isArray(e.highlights) && e.highlights.length) by.set(e.version, { ...(by.get(e.version) || {}), ...e });
    return [...by.values()].filter(c => c.version && c.title).map(c => ({ key: 'u:' + c.version, kind: 'update', version: c.version, title: `Nexus '28 ${c.version}: ${c.title}`, summary: c.title, date: new Date(c.date + 'T12:00:00'),
      html: `<p>${esc(c.title)}.</p><ul class="update-list">${(c.highlights || []).map(h => `<li>${esc(h)}</li>`).join('')}</ul><p><a href="https://github.com/apojidelegraphics/Nexus-28/releases/tag/v${esc(c.version)}" target="_blank" rel="noopener">Release on GitHub →</a></p>`, images: [], category: 'Update', tags: [], pinned: false, minutes: Math.max(1, Math.round(words((c.highlights || []).join(' ')) / 220)) }));
  }
  async function load() {
    const [a, u] = await Promise.allSettled([loadArticles(), loadUpdates()]);
    const arts = a.status === 'fulfilled' ? a.value : [], ups = u.status === 'fulfilled' ? u.value : [];
    // an article that tells a version's story is linked from that update
    for (const up of ups) { const story = arts.find(x => x.version && x.version === up.version); if (story) up.story = story; }
    posts = [...arts, ...ups].sort((x, y) => (y.pinned - x.pinned) || (y.date - x.date));
    if (!posts.length) { $('post').innerHTML = `<div class="loading">${a.status === 'rejected' ? 'The news isn\'t reachable right now. Try again in a moment.' : 'No posts yet.'}</div>`; return; }
    paintList(); route();
  }

  // ---------- list
  const isNew = p => Date.now() - p.date.getTime() < NEW_DAYS * 864e5;
  const fmt = d => d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  function matches(p) {
    const m = marks(), h = hls(p.key);
    if (filter === 'updates' && p.kind !== 'update') return false;
    if (filter === 'articles' && p.kind !== 'article') return false;
    if (filter === 'new' && !isNew(p)) return false;
    if (filter === 'pinned' && !p.pinned) return false;
    if (filter === 'bookmarked' && !m[p.key]) return false;
    if (filter === 'highlighted' && !h.length) return false;
    if (filter === 'ainotes' && !h.some(x => x.ai)) return false;
    if (!q) return true;
    const s = q.toLowerCase().replace(/^#/, '');
    if (/^\d+$/.test(s) && p.num === +s) return true;
    return [p.title, p.summary, p.version, p.category, (p.tags || []).join(' '), fmt(p.date), p.html.replace(/<[^>]+>/g, ' '), h.map(x => x.text + ' ' + (x.note || '')).join(' ')].join(' ').toLowerCase().includes(s);
  }
  function paintList() {
    view = posts.filter(matches);
    $('count').textContent = view.length;
    const m = marks();
    $('list').innerHTML = view.map(p => `<li tabindex="0" data-k="${esc(p.key)}" class="${p.pinned ? 'pinned' : ''} ${cur && cur.key === p.key ? 'on' : ''}">
      <span class="t">${p.pinned ? '📌 ' : ''}${esc(p.title)}<span class="icons">${m[p.key] ? '🔖' : ''}${hls(p.key).length ? '🖍' : ''}</span></span>
      <span class="m"><span class="kind ${p.kind === 'update' ? 'u' : 'a'}">${p.kind === 'update' ? 'UPDATE' : esc(String(p.category).toUpperCase())}</span>${p.num ? '#' + p.num + ' · ' : ''}${fmt(p.date)} · ${p.minutes} min${readMap()[p.key] >= 95 ? ' · read' : ''}</span>
      ${isNew(p) ? '<span class="new-tag">NEW</span>' : ''}</li>`).join('') || '<li class="dim">Nothing matches.</li>';
  }

  // ---------- one post
  const hashOf = p => p.kind === 'update' ? '#/update/' + p.version : '#/a/' + p.slug;
  function route() {
    const h = decodeURIComponent(location.hash || '');
    let p = null;
    if (h.startsWith('#/update/')) p = posts.find(x => x.kind === 'update' && x.version === h.slice(9));
    else if (h.startsWith('#/a/')) p = posts.find(x => x.slug === h.slice(4));
    else if (/^#v?\d+\.\d+\.\d+$/.test(h)) p = posts.find(x => x.kind === 'update' && x.version === h.replace(/^#v?/, ''));   // old What's New links (…/whats-new/#v4.4.4)
    else if (h === '#/updates') { filter = 'updates'; document.querySelectorAll('.filter-btn').forEach(b => b.classList.toggle('active', b.dataset.f === 'updates')); view = posts.filter(matches); p = view[0]; }
    show(p || posts.find(x => !x.pinned) || posts[0], false);
  }
  function media(im) {
    const cap = im.caption ? `<div class="article-image-caption">${esc(im.caption)}</div>` : '';
    if (im.type === 'video' || /\.(mp4|webm|mov)(\?|$)/i.test(im.url)) return `<div class="article-image-container"><video class="article-video" src="${esc(im.url)}" controls playsinline preload="metadata"></video>${cap}</div>`;
    return `<div class="article-image-container"><img class="article-image" src="${esc(im.url)}" alt="${esc(im.alt || '')}" loading="lazy">${cap}</div>`;
  }
  function show(p, push = true) {
    if (!p) return;
    cur = p; if (push && location.hash !== hashOf(p)) history.pushState(null, '', hashOf(p));
    const m = marks(), size = store.get('size', 'medium');
    document.title = p.title + ' · Apoji_News';
    $('post').innerHTML = `<h1>${esc(p.title)}</h1>
      <div class="article-meta"><span class="chip">${p.kind === 'update' ? 'UPDATE' : esc(String(p.category).toUpperCase())}</span>${p.num ? '#' + p.num + ' · ' : ''}${fmt(p.date)} · ${p.minutes} min read${p.author ? ' · ' + esc(p.author) : ''}${p.version && p.kind === 'article' ? ` · <a href="#/update/${esc(p.version)}">Nexus '28 ${esc(p.version)}</a>` : ''}</div>
      <div class="article-actions">
        <button class="action-btn ${m[p.key] ? 'active' : ''}" data-act="bookmark">🔖 ${m[p.key] ? 'Bookmarked' : 'Bookmark'}</button>
        <button class="action-btn brown" data-act="gladius">🏛 Ask Gladius</button>
        <button class="action-btn" data-act="share">⧉ Copy link</button>
      </div>
      ${p.story ? `<a class="story-link" href="${hashOf(p.story)}"><b>Read the full story →</b> ${esc(p.story.title)}</a>` : ''}
      ${p.images.map(media).join('')}
      <div class="article-content font-${esc(size)}" id="content">${p.html}</div>
      <div class="stats" id="stats"></div>`;
    applyHighlights(p);
    paintStats(p);
    $('main').scrollTop = 0; window.scrollTo(0, 0); progress();
    const i = view.findIndex(x => x.key === p.key); $('prev').disabled = i <= 0; $('next').disabled = i < 0 || i >= view.length - 1;
    paintList();
  }
  function paintStats(p) {
    const h = hls(p.key), r = readMap()[p.key] || 0;
    $('stats').innerHTML = `<span>Read <b>${r}%</b></span><span>Highlights <b>${h.length}</b></span><span>Notes <b>${h.filter(x => x.note).length}</b></span><span>AI notes <b>${h.filter(x => x.ai).length}</b></span><span>Words <b>${words(p.html)}</b></span>`;
  }
  function progress() {
    const box = window.innerWidth <= 760 ? document.scrollingElement : $('main');
    const pct = box.scrollHeight <= box.clientHeight ? 100 : Math.round(box.scrollTop / (box.scrollHeight - box.clientHeight) * 100);
    $('progress').style.width = pct + '%';
    if (cur) { const r = readMap(); if (pct > (r[cur.key] || 0)) { r[cur.key] = pct; store.set('read', r); } }
  }

  // ---------- highlights (kept as text + color, put back on the text when a post opens)
  function wrapText(root, text, cls, attrs) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
    while ((n = walker.nextNode())) {
      const i = n.data.indexOf(text); if (i < 0 || n.parentElement.closest('.highlighted')) continue;
      const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + text.length);
      const span = document.createElement('span'); span.className = cls; for (const [k, v] of Object.entries(attrs)) if (v != null && v !== '') span.setAttribute(k, v);
      r.surroundContents(span); return true;
    }
    return false;
  }
  function applyHighlights(p) {
    const c = $('content'); if (!c) return;
    for (const h of hls(p.key)) wrapText(c, h.text, `highlighted ${h.color}${h.ai ? ' ai' : ''}`, { 'data-hl': h.id, 'data-note': h.note || '', title: h.note || h.cat });
  }
  function saveHl(list) { store.set('hl.' + cur.key, list); show(cur, false); }
  let pendingSel = '';
  document.addEventListener('mouseup', e => {
    if (e.target.closest?.('#hlMenu, #hlCtx, .note-modal')) return;
    setTimeout(() => {
      const sel = window.getSelection(), t = String(sel || '').trim();
      const inContent = sel.rangeCount && $('content')?.contains(sel.getRangeAt(0).commonAncestorContainer);
      if (!t || t.length < 3 || t.length > 1200 || !inContent || t.includes('\n\n')) { $('hlMenu').hidden = true; return; }
      pendingSel = t.replace(/\s+/g, ' ');
      const r = sel.getRangeAt(0).getBoundingClientRect(), menu = $('hlMenu'); menu.hidden = false;
      menu.style.left = Math.max(8, Math.min(window.innerWidth - menu.offsetWidth - 8, r.left)) + 'px'; menu.style.top = Math.max(8, r.top - menu.offsetHeight - 8) + 'px';
    }, 10);
  });
  $('hlMenu').addEventListener('click', e => {
    const c = e.target.closest('[data-color]'), b = e.target.closest('[data-hl]'); if (!cur || !pendingSel) return;
    const text = pendingSel; $('hlMenu').hidden = true; window.getSelection().removeAllRanges();
    if (c) return saveHl([...hls(cur.key), { id: 'h' + Date.now().toString(36), text, color: c.dataset.color, cat: c.dataset.cat, note: '' }]);
    if (b?.dataset.hl === 'note') return noteModal({ text, color: 'yellow', cat: 'important', note: '' }, true);
    if (b?.dataset.hl === 'summarize') return summarizeModal(text);
  });
  let ctxId = null;
  document.addEventListener('click', e => {
    if (!e.target.closest?.('#hlCtx')) $('hlCtx').hidden = true;
    const h = e.target.closest?.('.highlighted'); if (!h || !$('content')?.contains(h)) return;
    ctxId = h.dataset.hl; const r = h.getBoundingClientRect(), m = $('hlCtx'); m.hidden = false;
    m.style.left = Math.min(window.innerWidth - 180, r.left) + 'px'; m.style.top = Math.min(window.innerHeight - 170, r.bottom + 6) + 'px';
  });
  $('hlCtx').addEventListener('click', e => {
    const b = e.target.closest('[data-hc]'); if (!b) return; $('hlCtx').hidden = true;
    const list = hls(cur.key), h = list.find(x => x.id === ctxId); if (!h) return;
    if (b.dataset.hc === 'remove') return saveHl(list.filter(x => x !== h));
    if (b.dataset.hc === 'note') return noteModal(h, false);
    if (b.dataset.hc === 'color') { const order = ['yellow', 'cyan', 'orange', 'pink', 'green'], cats = ['important', 'definition', 'question', 'insight', 'evidence']; const i = (order.indexOf(h.color) + 1) % 5; h.color = order[i]; h.cat = cats[i]; return saveHl(list); }
    if (b.dataset.hc === 'ai') return summarizeModal(h.text, h.id);
  });

  // ---------- modals
  function openModal(html) { $('modal').innerHTML = `<button class="close-modal-btn" data-close="modal" aria-label="Close">✕</button>${html}`; $('modal').hidden = false; $('overlay').hidden = false; return $('modal'); }
  function closeAll() { $('modal').hidden = true; $('gladius').hidden = true; $('overlay').hidden = true; }
  $('overlay').onclick = closeAll;
  document.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeAll(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeAll(); $('hlMenu').hidden = true; $('hlCtx').hidden = true; } });
  function noteModal(h, isNew) {
    const m = openModal(`<h3>${isNew ? 'Highlight with a note' : 'Edit note'}</h3><p>“${esc(h.text.slice(0, 240))}${h.text.length > 240 ? '…' : ''}”</p>
      <select id="nCat">${[['important', 'yellow', 'Important'], ['definition', 'cyan', 'Definition'], ['question', 'orange', 'Question'], ['insight', 'pink', 'Insight'], ['evidence', 'green', 'Evidence']].map(([c, col, n]) => `<option value="${c}" data-color="${col}" ${h.cat === c ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <textarea id="nText" style="margin-top:10px" placeholder="Your note…">${esc(h.note || '')}</textarea>
      <div class="note-buttons"><button class="highlight-btn brown" id="nAi">✦ Write it with Gladius</button><button class="highlight-btn" data-close="modal">Cancel</button><button class="highlight-btn" id="nSave">Save</button></div>`);
    m.querySelector('#nAi').onclick = async () => { const b = m.querySelector('#nAi'); b.disabled = true; b.textContent = 'Gladius is writing…'; try { m.querySelector('#nText').value = await askOnce('note', h.text); h.ai = true; } catch (er) { b.textContent = er.message; return; } b.disabled = false; b.textContent = '✦ Write it with Gladius'; };
    m.querySelector('#nSave').onclick = () => {
      const sel = m.querySelector('#nCat'), list = hls(cur.key), note = m.querySelector('#nText').value.trim();
      const item = { ...h, id: h.id || 'h' + Date.now().toString(36), cat: sel.value, color: sel.selectedOptions[0].dataset.color, note };
      closeAll(); saveHl(isNew ? [...list, item] : list.map(x => x.id === item.id ? item : x));
    };
  }
  function summarizeModal(text, hlId) {
    const m = openModal(`<h3 style="color:var(--brown-light)">✦ Gladius o28's summary</h3><p class="dim">“${esc(text.slice(0, 300))}${text.length > 300 ? '…' : ''}”</p><div class="ai-response" id="sOut"><span class="ai-loading">Gladius is working</span></div>
      <div class="note-buttons"><button class="highlight-btn" data-close="modal">Close</button><button class="highlight-btn brown" id="sSave" disabled>Save as AI note</button></div>`);
    askOnce('summarize-selection', text).then(t => {
      m.querySelector('#sOut').innerHTML = md(t); const b = m.querySelector('#sSave'); b.disabled = false;
      b.onclick = () => { const list = hls(cur.key); let h = list.find(x => x.id === hlId); if (!h) { h = { id: 'h' + Date.now().toString(36), text, color: 'pink', cat: 'insight' }; list.push(h); } h.note = t.replace(/[#*_>`]/g, '').slice(0, 1200); h.ai = true; closeAll(); saveHl(list); };
    }).catch(er => { m.querySelector('#sOut').innerHTML = `<p style="color:var(--error)">${esc(er.message)}</p>`; });
  }
  function bookmarkModal() {
    const m0 = marks(), mine = m0[cur.key] || [];
    const draw = () => openModal(`<h3>Bookmark</h3><p>Put it in groups (or none).</p>
      ${groups().map(g => `<label class="group-row"><input type="checkbox" value="${esc(g)}" ${mine.includes(g) ? 'checked' : ''}> ${esc(g)}</label>`).join('') || '<p class="dim">No groups yet.</p>'}
      <div style="display:flex;gap:8px;margin-top:8px"><input type="text" id="gNew" placeholder="New group"><button class="highlight-btn" id="gAdd">Add</button></div>
      <div class="note-buttons">${m0[cur.key] ? '<button class="highlight-btn danger" id="bRemove">Remove bookmark</button>' : ''}<button class="highlight-btn" id="bSave">Save</button></div>`);
    const m = draw();
    const wire = mm => {
      mm.querySelector('#gAdd').onclick = () => { const n = mm.querySelector('#gNew').value.trim().slice(0, 40); if (n && !groups().includes(n)) store.set('groups', [...groups(), n]); mine.push(n); wire(draw()); };
      mm.querySelector('#bSave').onclick = () => { const all = marks(); all[cur.key] = [...mm.querySelectorAll('.group-row input:checked')].map(i => i.value); store.set('bookmarks', all); closeAll(); show(cur, false); };
      mm.querySelector('#bRemove')?.addEventListener('click', () => { const all = marks(); delete all[cur.key]; store.set('bookmarks', all); closeAll(); show(cur, false); });
    };
    wire(m);
  }
  function settingsModal() {
    const size = store.get('size', 'medium'), bm = marks(), g = groups();
    const m = openModal(`<h3>Settings</h3>
      <div class="settings-section"><h4>Text size</h4><div class="seg">${['small', 'medium', 'large'].map(s => `<button data-size="${s}" class="${size === s ? 'on' : ''}">${s[0].toUpperCase() + s.slice(1)}</button>`).join('')}</div></div>
      <div class="settings-section"><h4>Bookmark groups</h4>${g.map(x => `<div class="group-row"><span style="flex:1">${esc(x)}</span><span class="dim">${Object.values(bm).filter(v => v.includes(x)).length}</span><button class="highlight-btn" data-viewg="${esc(x)}">View</button><button class="highlight-btn danger" data-delg="${esc(x)}">✕</button></div>`).join('') || '<p class="dim">None yet. Make one when you bookmark a post.</p>'}</div>
      <div class="settings-section"><h4>Follow along</h4><p><a href="${FN}?rss=1" target="_blank" rel="noopener">RSS feed</a> · every update and article.</p></div>
      <div class="settings-section"><h4>Your reading data (only in this browser)</h4><div class="note-buttons" style="justify-content:flex-start"><button class="highlight-btn danger" data-clear="post">Clear this post's highlights</button><button class="highlight-btn danger" data-clear="marks">Remove all bookmarks</button><button class="highlight-btn danger" data-clear="all">Clear everything</button></div></div>`);
    m.onclick = e => {
      const s = e.target.closest('[data-size]'); if (s) { store.set('size', s.dataset.size); closeAll(); show(cur, false); return; }
      const v = e.target.closest('[data-viewg]'); if (v) { closeAll(); filter = 'bookmarked'; q = ''; document.querySelectorAll('.filter-btn').forEach(b => b.classList.toggle('active', b.dataset.f === 'bookmarked')); view = posts.filter(p => (marks()[p.key] || []).includes(v.dataset.viewg)); $('list').innerHTML = ''; paintList(); $('list').querySelectorAll('li').forEach(li => { if (!(marks()[li.dataset.k] || []).includes(v.dataset.viewg)) li.remove(); }); return; }
      const d = e.target.closest('[data-delg]'); if (d && confirm(`Delete the group "${d.dataset.delg}"? The bookmarks stay.`)) { store.set('groups', groups().filter(x => x !== d.dataset.delg)); const all = marks(); for (const k in all) all[k] = all[k].filter(x => x !== d.dataset.delg); store.set('bookmarks', all); settingsModal(); return; }
      const c = e.target.closest('[data-clear]'); if (!c) return;
      if (c.dataset.clear === 'post' && confirm('Clear the highlights and notes on this post?')) store.set('hl.' + cur.key, []);
      if (c.dataset.clear === 'marks' && confirm('Remove every bookmark? This can\'t be undone.')) store.set('bookmarks', {});
      if (c.dataset.clear === 'all' && confirm('Clear all your bookmarks, groups, highlights, notes and reading progress here? This can\'t be undone.')) { try { Object.keys(localStorage).filter(k => k.startsWith('an.')).forEach(k => localStorage.removeItem(k)); } catch { /* fine */ } }
      closeAll(); show(cur, false);
    };
  }

  // ---------- Gladius o28
  let mode = 'single', convo = [], gBusy = false;
  const ASKS = { summarize: 'Summarize it.', points: 'Give me the key points.', explain: 'Explain the main concepts in plain words.', chronos: '', legio: '', senatus: '' };
  async function stream(body, onText) {
    const r = await fetch(FN, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const left = r.headers.get('X-Gladius-Left'); if (left !== null && left !== '') $('gLeft').textContent = `${left} questions left today`;
    if (!r.ok || !/event-stream/.test(r.headers.get('content-type') || '')) { const j = await r.json().catch(() => ({})); throw new Error(j.message || `Gladius couldn't answer (${r.status}).`); }
    const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '', text = '';
    for (;;) { const { done, value } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true });
      let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line.startsWith('data:')) continue; const d = line.slice(5).trim(); if (d === '[DONE]') continue;
        try { const j = JSON.parse(d); const t = j.choices?.[0]?.delta?.content || ''; if (t) { text += t; onText(text); } } catch { /* keep-alive */ } } }
    return text;
  }
  const target = () => mode === 'single' && cur ? (cur.kind === 'update' ? { update: cur.version } : { slug: cur.slug }) : {};
  async function askOnce(kind, text) {
    return stream({ action: 'gladius', mode: 'single', task: kind, ...target(), messages: [{ role: 'user', content: kind === 'note' ? `Write a short study note (2–4 sentences) about this passage:\n\n${text}` : `Summarize this passage in a few sentences:\n\n${text}` }] }, () => {});
  }
  async function ask(kind, question) {
    if (gBusy) return; gBusy = true; document.querySelectorAll('#gladius .ai-btn').forEach(b => { b.disabled = true; });
    const qText = question || ASKS[kind] || 'Go.';
    if (!question && kind) convo = [];   // a preset starts fresh
    convo.push({ role: 'user', content: qText });
    const out = $('gOut'); const before = convo.length > 1 ? out.innerHTML : '';
    out.innerHTML = before + `<p class="q">› ${esc(question || ({ summarize: 'Summarize', points: 'Key Points', explain: 'Explain Concepts', chronos: 'Chronos Tacticus', legio: 'Legio Archivum', senatus: 'Senatus Sapiens' })[kind] || qText)}</p><div class="a"><span class="ai-loading">Gladius is working</span></div>`;
    const box = out.lastElementChild;
    try {
      const t = await stream({ action: 'gladius', mode, task: question ? 'ask' : kind, ...target(), messages: convo.slice(-8) }, txt => { box.innerHTML = md(txt); out.parentElement.scrollTop = out.parentElement.scrollHeight; });
      convo.push({ role: 'assistant', content: t }); box.innerHTML = md(t || '_(no answer)_');
    } catch (e) { convo.pop(); box.innerHTML = `<p style="color:var(--error)">${esc(e.message)}</p>`; }
    gBusy = false; document.querySelectorAll('#gladius .ai-btn').forEach(b => { b.disabled = false; });
  }
  function openGladius() { $('gladius').hidden = false; $('overlay').hidden = false; $('gQ').focus(); }
  $('gladiusFab').onclick = openGladius;
  $('gladius').addEventListener('click', e => {
    const m = e.target.closest('[data-mode]'); if (m) { mode = m.dataset.mode; convo = []; document.querySelectorAll('.toggle-option').forEach(b => b.classList.toggle('active', b === m)); return; }
    const a = e.target.closest('[data-ask]'); if (a) ask(a.dataset.ask);
  });
  $('gForm').onsubmit = e => { e.preventDefault(); const v = $('gQ').value.trim(); if (!v) return; $('gQ').value = ''; ask('', v); };
  $('gCopy').onclick = () => navigator.clipboard?.writeText($('gOut').innerText);
  $('gClear').onclick = () => { convo = []; $('gOut').innerHTML = '<p class="dim">Cleared.</p>'; };

  // ---------- wiring
  $('list').addEventListener('click', e => { const li = e.target.closest('li[data-k]'); if (li) show(posts.find(p => p.key === li.dataset.k)); });
  $('list').addEventListener('keydown', e => { if (e.key === 'Enter') { const li = e.target.closest('li[data-k]'); if (li) show(posts.find(p => p.key === li.dataset.k)); } });
  $('filters').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; filter = b.dataset.f; document.querySelectorAll('.filter-btn').forEach(x => x.classList.toggle('active', x === b)); paintList(); });
  let qT = null; $('search').addEventListener('input', e => { clearTimeout(qT); qT = setTimeout(() => { q = e.target.value.trim(); paintList(); }, 150); });
  $('prev').onclick = () => { const i = view.findIndex(x => x.key === cur?.key); if (i > 0) show(view[i - 1]); };
  $('next').onclick = () => { const i = view.findIndex(x => x.key === cur?.key); if (i >= 0 && i < view.length - 1) show(view[i + 1]); };
  $('post').addEventListener('click', e => {
    const a = e.target.closest('[data-act]'); if (!a || !cur) return;
    if (a.dataset.act === 'bookmark') bookmarkModal();
    if (a.dataset.act === 'gladius') { mode = 'single'; document.querySelectorAll('.toggle-option').forEach(b => b.classList.toggle('active', b.dataset.mode === 'single')); openGladius(); }
    if (a.dataset.act === 'share') { navigator.clipboard?.writeText(location.href.split('#')[0] + hashOf(cur)); a.textContent = '✓ Copied'; setTimeout(() => { a.textContent = '⧉ Copy link'; }, 1500); }
  });
  $('collapse').onclick = () => { $('sidebar').classList.add('collapsed'); $('expand').hidden = false; document.body.classList.add('sb-collapsed'); store.set('collapsed', true); };
  $('expand').onclick = () => { $('sidebar').classList.remove('collapsed'); $('expand').hidden = true; document.body.classList.remove('sb-collapsed'); store.set('collapsed', false); };
  if (store.get('collapsed', false)) $('collapse').click();
  $('fab').onclick = settingsModal;
  $('themeSize').onclick = () => { const order = ['small', 'medium', 'large'], s = order[(order.indexOf(store.get('size', 'medium')) + 1) % 3]; store.set('size', s); if (cur) show(cur, false); };
  $('main').addEventListener('scroll', progress, { passive: true }); window.addEventListener('scroll', progress, { passive: true });
  window.addEventListener('popstate', route); window.addEventListener('hashchange', route);
  window.ApojiNews = { get posts() { return posts; }, get current() { return cur; }, show, route };   // for tests
  load().catch(e => { $('post').innerHTML = `<div class="loading">${esc(e.message)}</div>`; });
})();
