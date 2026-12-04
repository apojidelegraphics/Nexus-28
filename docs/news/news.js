// Apoji News (Nexus '28 4.7.0; Apoji_News before): news, stories and every Nexus '28 update in one place (What's New lives here now).
//   · Articles: Supabase public.articles (written in Apoji Admin → News; only published ones are readable)
//   · Updates:  ../whats-new/changes.json (written by every release) + release notes from Apoji Admin, one post per version
//   · Gladius o28: the "news" server function (free Nexus key, 55 questions a day; the key never reaches this page)
// Views: front page (#/), lists (#/articles, #/updates, #/saved, #/browse) and the reader (#/a/<slug>, #/update/<version>).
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
    set(k, v) { try { localStorage.setItem('an.' + k, JSON.stringify(v)); } catch { /* private mode */ } window.AN?.changed(k); }   // 4.7.0: synced to your account
  };
  const NEW_DAYS = 7;
  let posts = [], view = [], nav = [], cur = null, filter = 'all', q = '', lastList = '#/';
  const marks = () => store.get('bookmarks', {});     // key → [group names]
  const groups = () => store.get('groups', []);
  const hls = key => store.get('hl.' + key, []);      // [{ id, text, color, cat, note, ai }]
  const readMap = () => store.get('read', {});        // key → 0..100
  const CATS = [['important', 'yellow', 'Important', '#ffd36b'], ['definition', 'cyan', 'Definition', '#5ce1ff'], ['question', 'orange', 'Question', '#ffad5c'], ['insight', 'pink', 'Insight', '#ff8ad8'], ['evidence', 'green', 'Evidence', '#3dffa0']];

  // ---------- data
  const sanitize = html => {   // articles are written by the Apoji Team, but keep scripts and handlers out anyway
    const t = document.createElement('template'); t.innerHTML = String(html || '');
    t.content.querySelectorAll('script,style,iframe:not([src^="https://www.youtube"]),object,embed,link,meta').forEach(n => n.remove());
    t.content.querySelectorAll('*').forEach(n => { for (const a of [...n.attributes]) if (/^on/i.test(a.name) || (/^(href|src)$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) n.removeAttribute(a.name); });
    return t.innerHTML;
  };
  // imgur page links ("imgur.com/abc.png") → the picture itself ("i.imgur.com/abc.png")
  const fixImg = u => String(u || '').replace(/^https?:\/\/(?:www\.)?imgur\.com\/(\w+\.(?:png|jpe?g|gif|webp|mp4))$/i, 'https://i.imgur.com/$1');
  const words = s => String(s || '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  const plain = s => String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  async function loadArticles() {
    const r = await fetch(`${SB}/rest/v1/articles?select=num,slug,title,summary,body,images,category,tags,pinned,publish_at,reading_minutes,version,author&order=publish_at.desc&limit=500`, { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } });
    if (!r.ok) throw new Error('articles ' + r.status);
    return (await r.json()).map(a => {
      const images = (Array.isArray(a.images) ? a.images.filter(i => i && i.url && !/\/placeholder\.png/i.test(i.url)) : []).map(i => ({ ...i, url: fixImg(i.url) })), used = new Set();
      // 4.8.4: a picture marked at the very start of an old article is its cover (like the new articles), not a small inline one
      let body = String(a.body || '');
      const lead = body.match(/^\s*(<p>\s*)?\(image-(\d+)\)\s*(<\/p>)?/i), leadIm = lead && images[lead[2] - 1];
      if (leadIm && leadIm.type !== 'video' && !/\.(mp4|webm|mov)(\?|$)/i.test(leadIm.url)) { body = body.slice(lead[0].length); images.splice(lead[2] - 1, 1); images.unshift(leadIm); body = body.replace(/\(image-(\d+)\)/gi, (m, k) => `(image-${+k < +lead[2] ? +k + 1 : k})`); }
      // the old articles mark where a picture goes with "(image-1)", "(image-2)"…: put the picture there
      let html = sanitize(body).replace(/(<p>\s*)?\(image-(\d+)\)(\s*<\/p>)?/gi, (m, o, n, c) => { const im = images[n - 1]; if (!im) return ''; used.add(im); return (o && c ? '' : (o || '')) + media(im) + (o && c ? '' : (c || '')); });
      return { key: 'a:' + a.slug, kind: 'article', num: a.num, slug: a.slug, title: a.title, summary: a.summary || plain(body.replace(/\(image-\d+\)/gi, '')).slice(0, 220), html, inlined: used, images,
      category: a.category || 'News', tags: a.tags || [], pinned: !!a.pinned, date: new Date(a.publish_at), minutes: a.reading_minutes || Math.max(1, Math.round(words(a.body) / 220)), version: a.version || '', author: a.author || '' };
    });
  }
  // release notes: changes.json (every release) plus notes published from Apoji Admin (they win for the same version)
  async function loadUpdates() {
    const [file, db] = await Promise.all([fetch('../whats-new/changes.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : []).catch(() => []),
      fetch(`${SB}/rest/v1/release_notes?select=version,title,date,highlights&app=eq.nexus&published=is.true`, { headers: { apikey: KEY } }).then(r => r.ok ? r.json() : []).catch(() => [])]);
    const by = new Map(file.map(e => [e.version, e])); for (const e of db || []) if (e && e.version && Array.isArray(e.highlights) && e.highlights.length) by.set(e.version, { ...(by.get(e.version) || {}), ...e });
    return [...by.values()].filter(c => c.version && c.title).map(c => ({ key: 'u:' + c.version, kind: 'update', version: c.version, title: `Nexus '28 ${c.version}`, headline: c.title, summary: c.title, highlights: c.highlights || [], date: new Date(c.date + 'T12:00:00'),
      html: `<ul class="update-list">${(c.highlights || []).map(h => `<li>${esc(h)}</li>`).join('')}</ul><p><a class="gh" href="https://github.com/apojidelegraphics/Nexus-28/releases/tag/v${esc(c.version)}" target="_blank" rel="noopener">Download and full notes on GitHub →</a></p>`, images: [], category: 'Update', tags: [], pinned: false, minutes: Math.max(1, Math.round(words((c.highlights || []).join(' ')) / 220)) }));
  }
  async function load() {
    const [a, u] = await Promise.allSettled([loadArticles(), loadUpdates()]);
    const arts = a.status === 'fulfilled' ? a.value : [], ups = u.status === 'fulfilled' ? u.value : [];
    // an article that tells a version's story is linked from that update
    for (const up of ups) { const story = arts.find(x => x.version && x.version === up.version); if (story) up.story = story; }
    posts = [...arts, ...ups].sort((x, y) => y.date - x.date);
    $('boot').hidden = true;
    if (!posts.length) { $('boot').hidden = false; $('boot').innerHTML = a.status === 'rejected' ? 'The news isn\'t reachable right now. Try again in a moment.' : 'No posts yet.'; return; }
    route();
  }

  // ---------- pieces
  const isNew = p => Date.now() - p.date.getTime() < NEW_DAYS * 864e5;
  const fmt = d => d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  const hashOf = p => p.kind === 'update' ? '#/update/' + p.version : '#/a/' + p.slug;
  const head = p => p.kind === 'update' ? p.headline : p.title;           // the words people read
  const PAL = ['61,255,160', '92,225,255', '177,140,255', '255,211,107', '255,138,216'];
  const hash = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const coverOf = p => p.images.filter(i => !(p.inlined && p.inlined.has(i))).find(i => i.type !== 'video' && !/\.(mp4|webm|mov)(\?|$)/i.test(i.url));
  function art(p, cls = '') {
    const c = coverOf(p);
    if (c) return `<div class="art ${cls}"><img src="${esc(c.url)}" alt="${esc(c.alt || '')}" loading="lazy"></div>`;
    const h = hash(p.key), c1 = p.kind === 'update' ? PAL[1] : PAL[h % 5], c2 = PAL[(h >> 3) % 5];
    const glyph = p.kind === 'update' ? `<span><small>NEXUS '28</small>${esc(p.version)}</span>` : `<span><small>${esc(String(p.category).toUpperCase())}</small>${p.num ? '#' + p.num : '✦'}</span>`;
    return `<div class="art gen ${cls}" style="--c1:${c1};--c2:${c2};--x:${20 + h % 50}%;--y:${15 + (h >> 5) % 40}%"><div class="glyph">${glyph}</div></div>`;
  }
  const kindTag = p => p.kind === 'update' ? '<span class="tag u">Update</span>' : `<span class="tag">${esc(p.category)}</span>`;
  const tags = p => `${p.pinned ? '<span class="tag pin">Pinned</span>' : ''}${kindTag(p)}${isNew(p) ? '<span class="tag new">New</span>' : ''}`;
  function meta(p) {
    const m = marks()[p.key], h = hls(p.key).length, r = readMap()[p.key] || 0;
    return `<div class="meta"><span>${fmt(p.date)}</span><span class="dot">${p.minutes} min read</span>${r >= 95 ? '<span class="dot">Read</span>' : ''}${m || h ? `<span class="dot marks">${m ? '🔖' : ''}${h ? ' 🖍 ' + h : ''}</span>` : ''}</div>`;
  }
  function card(p) {
    const r = readMap()[p.key] || 0;
    return `<a class="card" href="${hashOf(p)}" data-k="${esc(p.key)}">${art(p)}${r > 2 && r < 95 ? `<div class="read-bar"><i style="width:${r}%"></i></div>` : ''}
      <div class="body"><div style="display:flex;gap:6px;flex-wrap:wrap">${tags(p)}</div><h3>${esc(p.kind === 'update' ? `${p.version}: ${p.headline}` : p.title)}</h3><p>${esc(p.kind === 'update' ? (p.highlights[0] || '') : p.summary)}</p>${meta(p)}</div></a>`;
  }
  const trow = (p, i) => `<a class="trow" href="${hashOf(p)}" data-k="${esc(p.key)}" style="text-decoration:none"><span class="v">${esc(p.version)}</span><span class="t">${esc(p.headline)}${i === 0 && isNew(p) ? '<span class="tag new">New</span>' : ''}</span><span class="d">${fmt(p.date)}</span></a>`;
  function showView(id) {
    for (const v of ['home', 'browse', 'reader', 'account']) $(v).hidden = v !== id;
    const tab = id === 'account' ? 'account' : id === 'home' ? 'home' : id === 'browse' ? ({ articles: 'articles', updates: 'updates', bookmarked: 'saved' })[filter] || '' : '';
    document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
    if (id !== 'reader') { $('progress').style.width = '0'; cur = null; }
  }

  // ---------- front page
  function paintHome() {
    const arts = posts.filter(p => p.kind === 'article'), ups = posts.filter(p => p.kind === 'update');
    const feat = arts.find(p => p.pinned) || arts[0] || ups[0];
    const up = ups.find(p => p !== feat) || null;
    const stories = arts.filter(p => p !== feat).slice(0, 6);
    nav = posts;
    $('home').innerHTML = `<div class="hero">
        <a class="feature" href="${hashOf(feat)}" data-k="${esc(feat.key)}">${art(feat)}<div class="body"><div style="display:flex;gap:6px;flex-wrap:wrap">${tags(feat)}</div>
          <h1>${esc(feat.kind === 'update' ? `Nexus '28 ${feat.version}: ${feat.headline}` : feat.title)}</h1><p>${esc(feat.kind === 'update' ? feat.highlights.slice(0, 2).join(' ') : feat.summary)}</p>
          <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap"><span class="btn primary small">Read ${feat.kind === 'update' ? 'the update' : 'the story'} →</span>${meta(feat)}</div></div></a>
        <div class="side">
          ${up ? `<div class="card-panel latest-up" data-k="${esc(up.key)}" tabindex="0" role="link"><div class="kicker" style="color:var(--cyan)">Latest Nexus '28 update</div><div class="ver">${esc(up.version)}</div><h3>${esc(up.headline)}</h3>
            <ul>${up.highlights.slice(0, 3).map(h => `<li>${esc(h)}</li>`).join('')}</ul><span class="more">See everything in ${esc(up.version)} →</span></div>` : ''}
          <div class="card-panel ask-card" data-act="gladius" tabindex="0" role="button"><div class="g-badge">🏛</div><div><b>Ask Gladius o28</b><small>Summaries, key points and the story behind every update. 55 free questions a day.</small></div></div>
        </div>
      </div>
      ${stories.length ? `<div class="sec-head"><div><div class="kicker">From the Apoji Team</div><h2>Latest stories</h2></div><a href="#/articles">All stories →</a></div><div class="grid">${stories.map(card).join('')}</div>` : ''}
      <div class="sec-head"><div><div class="kicker" style="color:var(--cyan)">Changelog</div><h2>Nexus '28 updates</h2></div><a href="#/updates">All ${ups.length} updates →</a></div>
      <div class="card-panel timeline" style="padding:10px">${ups.slice(0, 8).map(trow).join('')}</div>`;
    showView('home'); document.title = 'Apoji News';
  }

  // ---------- lists
  const TITLES = { all: ['Browse', 'Everything', 'Every story and every Nexus \'28 update.'], updates: ['Changelog', 'Nexus \'28 updates', 'Every version, newest first.'], articles: ['From the Apoji Team', 'Stories', 'News, launches and the thinking behind them.'],
    new: ['Fresh', 'New this week', 'Posted in the last 7 days.'], pinned: ['Pinned', 'Pinned posts', 'What the team wants you to see.'], bookmarked: ['Saved', 'Your saved posts', 'Bookmarks live in this browser.'],
    highlighted: ['Highlights', 'Posts you highlighted', 'Select text in any post to highlight it.'], ainotes: ['AI notes', 'Posts with AI notes', 'Notes Gladius wrote for you.'] };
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
    return [p.title, p.headline, p.summary, p.version, p.category, (p.tags || []).join(' '), fmt(p.date), p.html.replace(/<[^>]+>/g, ' '), h.map(x => x.text + ' ' + (x.note || '')).join(' ')].join(' ').toLowerCase().includes(s);
  }
  let groupOnly = '';
  function paintList() {
    view = posts.filter(p => matches(p) && (!groupOnly || (marks()[p.key] || []).includes(groupOnly)));
    if (filter === 'all' && !q) view.sort((x, y) => (y.pinned - x.pinned) || (y.date - x.date));
    nav = view;
    const [k, t, s] = TITLES[filter] || TITLES.all;
    $('bKicker').textContent = q ? 'Search' : k; $('bTitle').textContent = q ? `“${q}”` : groupOnly ? groupOnly : t; $('bSub').textContent = q ? `${view.length} result${view.length === 1 ? '' : 's'}${filter !== 'all' ? ' in ' + t.toLowerCase() : ''}` : groupOnly ? 'A bookmark group.' : s;
    $('count').textContent = view.length;
    document.querySelectorAll('#filters .chip').forEach(b => b.classList.toggle('on', b.dataset.f === filter));
    $('list').innerHTML = view.map(card).join('') || `<div class="empty"><b>Nothing here yet</b>${q ? 'Try different words.' : filter === 'bookmarked' ? 'Tap 🔖 Save on any post to keep it here.' : filter === 'highlighted' ? 'Select some text in a post and pick a color.' : 'Check back soon.'}</div>`;
  }
  function openList(f, keepQ) { filter = f; if (!keepQ) { q = ''; $('search').value = ''; } groupOnly = ''; paintList(); showView('browse'); document.title = (TITLES[f] || TITLES.all)[1] + ' · Apoji News'; }

  // ---------- the reader
  function media(im) {
    const cap = im.caption ? `<figcaption>${esc(im.caption)}</figcaption>` : '';
    if (im.type === 'video' || /\.(mp4|webm|mov)(\?|$)/i.test(im.url)) return `<figure><video src="${esc(im.url)}" controls playsinline preload="metadata"></video>${cap}</figure>`;
    return `<figure><img src="${esc(im.url)}" alt="${esc(im.alt || '')}" loading="lazy">${cap}</figure>`;
  }
  function show(p, push = true) {
    if (!p) return;
    cur = p; if (push && location.hash !== hashOf(p)) history.pushState(null, '', hashOf(p));
    if (!nav.includes(p)) nav = posts;
    const m = marks(), size = store.get('size', 'medium'), cover = coverOf(p);
    document.title = head(p) + ' · Apoji News';
    const rest = p.images.filter(i => i !== cover && !(p.inlined && p.inlined.has(i)));
    $('post').innerHTML = `<a class="back" href="${esc(lastList)}">← ${lastList.startsWith('#/updates') ? 'All updates' : lastList.startsWith('#/articles') ? 'All stories' : lastList.startsWith('#/saved') ? 'Saved' : lastList.startsWith('#/browse') ? 'Back to results' : 'Apoji News'}</a>
      <header class="post-head"><div class="tags">${tags(p)}</div>
        <h1>${esc(p.kind === 'update' ? `Nexus '28 ${p.version}` : p.title)}</h1>
        ${p.kind === 'update' ? `<p class="lede">${esc(p.headline)}.</p>` : p.summary && !p.html.includes(p.summary.slice(0, 60)) ? `<p class="lede">${esc(p.summary)}</p>` : ''}
        <div class="meta"><span>${fmt(p.date)}</span><span class="dot">${p.minutes} min read</span>${p.num ? `<span class="dot">#${p.num}</span>` : ''}${p.author ? `<span class="dot">${esc(p.author)}</span>` : ''}${p.version && p.kind === 'article' ? `<span class="dot"><a href="#/update/${esc(p.version)}">About Nexus '28 ${esc(p.version)}</a></span>` : ''}</div>
      </header>
      <div class="actions">
        <button class="btn ghost small ${m[p.key] ? 'on' : ''}" data-act="bookmark">🔖 ${m[p.key] ? 'Saved' : 'Save'}</button>
        <button class="btn gladius small" data-act="gladius">🏛 Ask Gladius</button>
        <button class="btn ghost small" data-act="share">⧉ Copy link</button>
        <span class="sp"></span>
        <div class="size-seg" role="group" aria-label="Text size">${['small', 'medium', 'large'].map(s => `<button data-size="${s}" class="${size === s ? 'on' : ''}" aria-label="${s} text">A</button>`).join('')}</div>
      </div>
      ${p.story ? `<a class="story-link" href="${hashOf(p.story)}"><div class="g-badge" style="background:rgba(61,255,160,.1);border-color:rgba(61,255,160,.25)">✦</div><div><b>Read the full story</b><span>${esc(p.story.title)}</span></div></a>` : ''}
      ${p.kind === 'update' ? '' : cover ? `<div class="cover"><img src="${esc(cover.url)}" alt="${esc(cover.alt || '')}" style="width:100%;display:block">${cover.caption ? `<figcaption style="padding:10px">${esc(cover.caption)}</figcaption>` : ''}</div>` : art(p, 'cover')}
      <div class="prose" id="content">${p.html}${rest.map(media).join('')}</div>
      <div class="react-row" id="react"></div>
      <div class="stats" id="stats"></div>
      <section id="comments" class="comments"></section>`;
    applyHighlights(p); paintStats(p);
    const i = nav.indexOf(p), prev = nav[i - 1], next = nav[i + 1];
    $('prev').disabled = !prev; $('next').disabled = !next;
    $('prev').innerHTML = prev ? `<small>← Newer</small><span>${esc(prev.kind === 'update' ? `${prev.version}: ${prev.headline}` : prev.title)}</span>` : '';
    $('next').innerHTML = next ? `<small>Older →</small><span>${esc(next.kind === 'update' ? `${next.version}: ${next.headline}` : next.title)}</span>` : '';
    const more = posts.filter(x => x !== p && x.kind === 'article' && x !== prev && x !== next).slice(0, 2);
    $('related').innerHTML = more.length ? `<div class="sec-head"><div><div class="kicker">Keep reading</div><h2>More from Apoji News</h2></div></div><div class="grid">${more.map(card).join('')}</div>` : '';
    showView('reader'); cur = p;
    window.AN?.post(p, $('post'));
    window.scrollTo(0, 0); progress();
  }
  function paintStats(p) {
    const h = hls(p.key), r = readMap()[p.key] || 0;
    $('stats').innerHTML = [[r + '%', 'read'], [h.length, 'highlights'], [h.filter(x => x.note).length, 'notes'], [h.filter(x => x.ai).length, 'AI notes'], [words(p.html), 'words']].map(([b, s]) => `<div><b>${b}</b><small>${s}</small></div>`).join('');
  }
  function progress() {
    if (!cur) return;
    const box = document.scrollingElement, el = $('content'); if (!el) return;
    const end = el.offsetTop + el.offsetHeight - window.innerHeight;
    const pct = end <= 0 ? 100 : Math.max(0, Math.min(100, Math.round(box.scrollTop / end * 100)));
    $('progress').style.width = pct + '%';
    const r = readMap(); if (pct > (r[cur.key] || 0)) { r[cur.key] = pct; store.set('read', r); }
    const at = store.get('readAt', {}); if (Date.now() - (at[cur.key] || 0) > 60e3) { at[cur.key] = Date.now(); store.set('readAt', at); }   // 4.7.0: your reading history
  }
  function setSize(s) { store.set('size', s); document.documentElement.className = 'size-' + s; document.querySelectorAll('.size-seg button').forEach(b => b.classList.toggle('on', b.dataset.size === s)); }

  // ---------- routing
  function route() {
    if (!posts.length) return;
    const h = decodeURIComponent(location.hash || '');
    let p = null;
    if (h.startsWith('#/update/')) p = posts.find(x => x.kind === 'update' && x.version === h.slice(9));
    else if (h.startsWith('#/a/')) p = posts.find(x => x.slug === h.slice(4));
    else if (/^#v?\d+\.\d+\.\d+$/.test(h)) p = posts.find(x => x.kind === 'update' && x.version === h.replace(/^#v?/, ''));   // old What's New links (…/whats-new/#v4.4.4)
    if (p) return show(p, false);
    if (/^#\/(a|update)\//.test(h)) { $('post').innerHTML = ''; }
    cur = null;
    if (h === '#/account') { showView('account'); document.title = 'Your account · Apoji News'; window.scrollTo(0, 0); return window.AN?.page($('account')); }
    if (h === '#/updates') { lastList = h; return openList('updates'); }
    if (h === '#/articles') { lastList = h; return openList('articles'); }
    if (h === '#/saved') { lastList = h; return openList('bookmarked'); }
    if (h.startsWith('#/browse')) { lastList = '#/browse'; return openList(filter, true); }
    lastList = '#/'; paintHome(); window.scrollTo(0, 0);
  }

  // ---------- highlights (kept as text + color, put back on the text when a post opens)
  // 4.8.4: a highlight can cross bold words, links and paragraphs (it used to work only inside one stretch of plain text,
  // so most selections in the newest article did nothing). The text is matched with spaces evened out, then every piece
  // of it gets its own span with the same id.
  const BLOCK = 'p,li,h1,h2,h3,h4,h5,h6,blockquote,figure,figcaption,pre,td,th,div';
  function wrapText(root, text, cls, attrs) {
    const target = String(text || '').replace(/\s+/g, ' ').trim(); if (!target) return false;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n, flat = '', map = [], space = true, lastBlock = null;
    while ((n = walker.nextNode())) {
      const blk = n.parentElement.closest(BLOCK);
      if (blk !== lastBlock && !space) { flat += ' '; map.push(null); space = true; }
      lastBlock = blk;
      for (let k = 0; k < n.data.length; k++) {
        if (/\s/.test(n.data[k])) { if (!space) { flat += ' '; map.push([n, k]); space = true; } }
        else { flat += n.data[k]; map.push([n, k]); space = false; }
      }
    }
    const at = flat.indexOf(target); if (at < 0) return false;
    const parts = new Map();   // text node → [from, to)
    for (let k = at; k < at + target.length; k++) { const m = map[k]; if (!m) continue; const [node, off] = m; const r = parts.get(node); if (!r) parts.set(node, [off, off + 1]); else r[1] = off + 1; }
    let done = false;
    for (const [node, [a, b]] of [...parts].reverse()) {
      if (!node.data.slice(a, b).trim() || node.parentElement.closest('.highlighted')) continue;
      const r = document.createRange(); r.setStart(node, a); r.setEnd(node, b);
      const span = document.createElement('span'); span.className = cls; for (const [k, v] of Object.entries(attrs)) if (v != null && v !== '') span.setAttribute(k, v);
      try { r.surroundContents(span); done = true; } catch { /* odd markup: skip this piece */ }
    }
    return done;
  }
  function applyHighlights(p) {
    const c = $('content'); if (!c) return;
    for (const h of hls(p.key)) wrapText(c, h.text, `highlighted ${h.color}${h.ai ? ' ai' : ''}${h.note ? ' has-note' : ''}`, { 'data-hl': h.id, 'data-note': h.note || '', 'aria-label': h.note ? 'Note: ' + h.note : h.cat });
  }
  function saveHl(list) { const y = window.scrollY; store.set('hl.' + cur.key, list); show(cur, false); window.scrollTo(0, y); }
  let pendingSel = '';
  document.addEventListener('mouseup', e => {
    if (e.target.closest?.('#hlMenu, #hlCtx, .modal, .drawer')) return;
    setTimeout(() => {
      const sel = window.getSelection(), t = String(sel || '').trim();
      const inContent = sel.rangeCount && $('content')?.contains(sel.getRangeAt(0).commonAncestorContainer);
      if (!t || t.length < 3 || t.length > 1500 || !inContent) { $('hlMenu').hidden = true; return; }
      pendingSel = t.replace(/\s+/g, ' ');
      const r = sel.getRangeAt(0).getBoundingClientRect(), menu = $('hlMenu'); menu.hidden = false;
      menu.style.left = Math.max(8, Math.min(window.innerWidth - menu.offsetWidth - 8, r.left + r.width / 2 - menu.offsetWidth / 2)) + 'px'; menu.style.top = (r.top > 70 ? r.top - menu.offsetHeight - 10 : r.bottom + 10) + 'px';
    }, 10);
  });
  $('hlMenu').addEventListener('click', e => {
    const c = e.target.closest('[data-color]'), b = e.target.closest('[data-hl]'); if (!cur || !pendingSel) return;
    const text = pendingSel; $('hlMenu').hidden = true; window.getSelection().removeAllRanges();
    if (c) return saveHl([...hls(cur.key), { id: 'h' + Date.now().toString(36), text, color: c.dataset.color, cat: c.dataset.cat, note: '' }]);
    if (b?.dataset.hl === 'note') return noteModal({ text, color: 'yellow', cat: 'important', note: '' }, true);
    if (b?.dataset.hl === 'summarize') return summarizeModal(text);
  });
  // 4.8.4: hovering a highlight that has a note shows the note
  const tip = document.createElement('div'); tip.id = 'hlTip'; tip.className = 'hl-tip'; tip.hidden = true; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip);
  document.addEventListener('mouseover', e => {
    const h = e.target.closest?.('.highlighted.has-note'); if (!h || !$('content')?.contains(h)) { tip.hidden = true; return; }
    const list = cur ? hls(cur.key) : [], it = list.find(x => x.id === h.dataset.hl); if (!it?.note) { tip.hidden = true; return; }
    tip.innerHTML = `<small>${it.ai ? 'AI NOTE' : 'YOUR NOTE'}</small>${esc(it.note)}`; tip.hidden = false;
    const r = h.getBoundingClientRect(), w = Math.min(320, window.innerWidth - 16);
    tip.style.maxWidth = w + 'px'; tip.style.left = Math.max(8, Math.min(window.innerWidth - tip.offsetWidth - 8, r.left)) + 'px';
    tip.style.top = (r.top > tip.offsetHeight + 16 ? r.top - tip.offsetHeight - 8 : r.bottom + 8) + 'px';
  });
  document.addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });
  let ctxId = null;
  document.addEventListener('click', e => {
    if (!e.target.closest?.('#hlCtx')) $('hlCtx').hidden = true;
    const h = e.target.closest?.('.highlighted'); if (!h || !$('content')?.contains(h)) return;
    ctxId = h.dataset.hl; const r = h.getBoundingClientRect(), m = $('hlCtx'); m.hidden = false;
    m.style.left = Math.max(8, Math.min(window.innerWidth - 190, r.left)) + 'px'; m.style.top = Math.min(window.innerHeight - 190, r.bottom + 6) + 'px';
  });
  $('hlCtx').addEventListener('click', e => {
    const b = e.target.closest('[data-hc]'); if (!b) return; $('hlCtx').hidden = true;
    const list = hls(cur.key), h = list.find(x => x.id === ctxId); if (!h) return;
    if (b.dataset.hc === 'remove') return saveHl(list.filter(x => x !== h));
    if (b.dataset.hc === 'note') return noteModal(h, false);
    if (b.dataset.hc === 'color') { const i = (CATS.findIndex(c => c[1] === h.color) + 1) % 5; h.color = CATS[i][1]; h.cat = CATS[i][0]; return saveHl(list); }
    if (b.dataset.hc === 'ai') return summarizeModal(h.text, h.id);
  });

  // ---------- modals
  const X = '<button class="icon-btn x" data-close="modal" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>';
  function openModal(html) { $('modal').innerHTML = X + html; $('modal').hidden = false; $('overlay').hidden = false; return $('modal'); }
  function closeAll() { $('modal').hidden = true; $('gladius').hidden = true; $('overlay').hidden = true; document.body.style.overflow = ''; }
  $('overlay').onclick = closeAll;
  document.addEventListener('click', e => { if (e.target.closest?.('[data-close]')) closeAll(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeAll(); $('hlMenu').hidden = true; $('hlCtx').hidden = true; } if (e.key === '/' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); openSearch(); } });
  const quote = t => `<div class="quote">“${esc(t.slice(0, 260))}${t.length > 260 ? '…' : ''}”</div>`;
  function noteModal(h, isNew) {
    let cat = h.cat || 'important';
    const m = openModal(`<h3>${isNew ? 'Add a note' : 'Edit note'}</h3><p>Your notes stay in this browser.</p>${quote(h.text)}
      <div class="cats">${CATS.map(([c, , n, col]) => `<button data-cat="${c}" class="${cat === c ? 'on' : ''}"><i style="background:${col}"></i>${n}</button>`).join('')}</div>
      <textarea id="nText" placeholder="Write a note…">${esc(h.note || '')}</textarea>
      <div class="btns"><button class="btn gladius small" id="nAi">✦ Write it with Gladius</button><span class="sp"></span><button class="btn ghost small" data-close="modal">Cancel</button><button class="btn primary small" id="nSave">Save</button></div>`);
    m.querySelector('.cats').onclick = e => { const b = e.target.closest('[data-cat]'); if (!b) return; cat = b.dataset.cat; m.querySelectorAll('.cats button').forEach(x => x.classList.toggle('on', x === b)); };
    m.querySelector('#nAi').onclick = async () => { const b = m.querySelector('#nAi'); b.disabled = true; b.textContent = 'Gladius is writing…'; try { m.querySelector('#nText').value = await askOnce('note', h.text); h.ai = true; } catch (er) { b.textContent = er.message; return; } b.disabled = false; b.textContent = '✦ Write it with Gladius'; };
    m.querySelector('#nSave').onclick = () => {
      const list = hls(cur.key), note = m.querySelector('#nText').value.trim(), c = CATS.find(x => x[0] === cat);
      const item = { ...h, id: h.id || 'h' + Date.now().toString(36), cat, color: c[1], note };
      closeAll(); saveHl(isNew ? [...list, item] : list.map(x => x.id === item.id ? item : x));
    };
    setTimeout(() => m.querySelector('#nText').focus(), 50);
  }
  function summarizeModal(text, hlId) {
    const m = openModal(`<h3 style="color:var(--gold)">✦ Gladius o28's summary</h3><p>Of the passage you picked.</p>${quote(text)}<div class="g-out" style="padding:0"><div class="a" id="sOut"><span class="thinking"><i></i><i></i><i></i></span></div></div>
      <div class="btns"><button class="btn ghost small" data-close="modal">Close</button><button class="btn gladius small" id="sSave" disabled>Save as AI note</button></div>`);
    askOnce('summarize-selection', text).then(t => {
      m.querySelector('#sOut').innerHTML = md(t); const b = m.querySelector('#sSave'); b.disabled = false;
      b.onclick = () => { const list = hls(cur.key); let h = list.find(x => x.id === hlId); if (!h) { h = { id: 'h' + Date.now().toString(36), text, color: 'pink', cat: 'insight' }; list.push(h); } h.note = t.replace(/[#*_>`]/g, '').slice(0, 1200); h.ai = true; closeAll(); saveHl(list); };
    }).catch(er => { m.querySelector('#sOut').innerHTML = `<p class="err">${esc(er.message)}</p>`; });
  }
  function bookmarkModal() {
    const m0 = marks(), mine = [...(m0[cur.key] || [])];
    const draw = () => openModal(`<h3>Save this post</h3><p>Add it to groups if you like. Saved posts are under Saved.</p>
      ${groups().map(g => `<label class="row"><input type="checkbox" value="${esc(g)}" ${mine.includes(g) ? 'checked' : ''}> ${esc(g)}</label>`).join('')}
      <div style="display:flex;gap:8px;margin-top:8px"><input type="text" id="gNew" placeholder="New group name"><button class="btn ghost small" id="gAdd">Add</button></div>
      <div class="btns">${m0[cur.key] ? '<button class="btn danger small" id="bRemove">Unsave</button><span class="sp"></span>' : ''}<button class="btn primary small" id="bSave">Save</button></div>`);
    const wire = mm => {
      mm.querySelector('#gAdd').onclick = () => { const n = mm.querySelector('#gNew').value.trim().slice(0, 40); if (!n) return; if (!groups().includes(n)) store.set('groups', [...groups(), n]); mine.push(n); wire(draw()); };
      mm.querySelector('#gNew').onkeydown = e => { if (e.key === 'Enter') mm.querySelector('#gAdd').click(); };
      mm.querySelector('#bSave').onclick = () => { const all = marks(); all[cur.key] = [...mm.querySelectorAll('.row input:checked')].map(i => i.value); store.set('bookmarks', all); closeAll(); show(cur, false); };
      mm.querySelector('#bRemove')?.addEventListener('click', () => { const all = marks(); delete all[cur.key]; store.set('bookmarks', all); closeAll(); show(cur, false); });
    };
    wire(draw());
  }
  function settingsModal() {
    const size = store.get('size', 'medium'), bm = marks(), g = groups();
    const m = openModal(`<h3>Settings</h3><p>Everything here stays in this browser.</p>
      <div class="sect"><h4>Text size</h4><div class="seg">${['small', 'medium', 'large'].map(s => `<button data-size="${s}" class="${size === s ? 'on' : ''}">${s[0].toUpperCase() + s.slice(1)}</button>`).join('')}</div></div>
      <div class="sect"><h4>Bookmark groups</h4>${g.map(x => `<div class="row"><span style="flex:1">${esc(x)}</span><span class="muted">${Object.values(bm).filter(v => v.includes(x)).length}</span><button class="btn ghost small" data-viewg="${esc(x)}">View</button><button class="icon-btn" data-delg="${esc(x)}" aria-label="Delete group" style="width:32px;height:32px">✕</button></div>`).join('') || '<p class="muted" style="margin:0">None yet. Make one when you save a post.</p>'}</div>
      <div class="sect"><h4>Follow along</h4><p style="margin:0"><a href="${FN}?rss=1" target="_blank" rel="noopener" style="color:var(--accent)">RSS feed</a> <span class="muted">· every update and story in your reader.</span></p></div>
      <div class="sect"><h4>Your reading data</h4><div style="display:flex;flex-wrap:wrap;gap:8px">${cur ? '<button class="btn danger small" data-clear="post">Clear this post\'s highlights</button>' : ''}<button class="btn danger small" data-clear="marks">Remove all bookmarks</button><button class="btn danger small" data-clear="all">Clear everything</button></div></div>`);
    m.onclick = e => {
      const s = e.target.closest('[data-size]'); if (s) { setSize(s.dataset.size); m.querySelectorAll('.seg button').forEach(b => b.classList.toggle('on', b === s)); return; }
      const v = e.target.closest('[data-viewg]'); if (v) { closeAll(); history.pushState(null, '', '#/saved'); filter = 'bookmarked'; q = ''; groupOnly = v.dataset.viewg; paintList(); showView('browse'); return; }
      const d = e.target.closest('[data-delg]'); if (d && confirm(`Delete the group "${d.dataset.delg}"? The bookmarks stay.`)) { store.set('groups', groups().filter(x => x !== d.dataset.delg)); const all = marks(); for (const k in all) all[k] = all[k].filter(x => x !== d.dataset.delg); store.set('bookmarks', all); settingsModal(); return; }
      const c = e.target.closest('[data-clear]'); if (!c) return;
      if (c.dataset.clear === 'post' && confirm('Clear the highlights and notes on this post?')) store.set('hl.' + cur.key, []);
      if (c.dataset.clear === 'marks' && confirm('Remove every bookmark? This can\'t be undone.')) store.set('bookmarks', {});
      if (c.dataset.clear === 'all' && confirm('Clear all your bookmarks, groups, highlights, notes and reading progress here? This can\'t be undone.')) { try { Object.keys(localStorage).filter(k => k.startsWith('an.')).forEach(k => localStorage.removeItem(k)); } catch { /* fine */ } }
      closeAll(); route();
    };
  }

  // ---------- Gladius o28
  let mode = 'single', convo = [], gBusy = false;
  const ASKS = { summarize: 'Summarize it.', points: 'Give me the key points.', explain: 'Explain the main concepts in plain words.', chronos: '', legio: '', senatus: '' };
  const LABELS = { summarize: 'Summarize', points: 'Key points', explain: 'Explain', chronos: 'Chronos Tacticus', legio: 'Legio Archivum', senatus: 'Senatus Sapiens' };
  async function stream(body, onText) {
    const t = window.AN ? await window.AN.token() : null;   // 4.7.0: signed in, Gladius answers more
    const r = await fetch(FN, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + (t || KEY), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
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
    if (gBusy) return;
    if (mode === 'single' && !cur) setMode('all');
    gBusy = true; document.querySelectorAll('#gladius .g-ask, #gForm button').forEach(b => { b.disabled = true; });
    const qText = question || ASKS[kind] || 'Go.';
    if (!question && kind) convo = [];   // a preset starts fresh
    convo.push({ role: 'user', content: qText });
    const out = $('gOut'); if (convo.length === 1) out.innerHTML = '';
    out.insertAdjacentHTML('beforeend', `<p class="q">${esc(question || LABELS[kind] || qText)}</p><div class="a"><span class="thinking"><i></i><i></i><i></i></span></div>`);
    const box = out.lastElementChild, wrap = $('gOutWrap'); wrap.scrollTop = wrap.scrollHeight;
    try {
      const t = await stream({ action: 'gladius', mode, task: question ? 'ask' : kind, ...target(), messages: convo.slice(-8) }, txt => { box.innerHTML = md(txt); wrap.scrollTop = wrap.scrollHeight; });
      convo.push({ role: 'assistant', content: t }); box.innerHTML = md(t || '_(no answer)_');
    } catch (e) { convo.pop(); box.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
    gBusy = false; document.querySelectorAll('#gladius .g-ask, #gForm button').forEach(b => { b.disabled = false; });
  }
  function setMode(m) { mode = m; convo = []; document.querySelectorAll('#gladius [data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === m)); }
  function openGladius(single) { if (single !== undefined) setMode(single && cur ? 'single' : 'all'); else if (!cur) setMode('all'); $('gladius').hidden = false; $('overlay').hidden = false; document.body.style.overflow = 'hidden'; setTimeout(() => $('gQ').focus(), 60); }
  $('gladiusFab').onclick = () => openGladius();
  $('gladius').addEventListener('click', e => {
    const m = e.target.closest('[data-mode]'); if (m) { if (m.dataset.mode === 'single' && !cur) return; setMode(m.dataset.mode); return; }
    const a = e.target.closest('[data-ask]'); if (a) ask(a.dataset.ask);
  });
  $('gForm').onsubmit = e => { e.preventDefault(); const v = $('gQ').value.trim(); if (!v) return; $('gQ').value = ''; ask('', v); };
  $('gCopy').onclick = () => navigator.clipboard?.writeText($('gOut').innerText);
  $('gClear').onclick = () => { convo = []; $('gOut').innerHTML = '<p class="muted">Cleared. Ask away.</p>'; };

  // ---------- wiring
  function openSearch() { $('top').classList.add('searching'); $('search').focus(); }
  $('searchBtn').onclick = () => { $('top').classList.toggle('searching'); if ($('top').classList.contains('searching')) $('search').focus(); };
  $('search').addEventListener('blur', () => { if (!$('search').value) $('top').classList.remove('searching'); });
  let qT = null; $('search').addEventListener('input', e => { clearTimeout(qT); qT = setTimeout(() => {
    q = e.target.value.trim();
    if (q) { if (!location.hash.startsWith('#/browse')) { if (!['all', 'updates', 'articles'].includes(filter) || $('browse').hidden) filter = 'all'; history.pushState(null, '', '#/browse'); } lastList = '#/browse'; paintList(); showView('browse'); }
    else if (location.hash.startsWith('#/browse')) { paintList(); }
  }, 160); });
  $('filters').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; filter = b.dataset.f; groupOnly = ''; const h = { updates: '#/updates', articles: '#/articles', bookmarked: '#/saved' }[filter] || '#/browse'; if (!q && location.hash !== h) history.replaceState(null, '', h); lastList = q ? '#/browse' : h; paintList(); showView('browse'); });
  $('prev').onclick = () => { const i = nav.indexOf(cur); if (i > 0) show(nav[i - 1]); };
  $('next').onclick = () => { const i = nav.indexOf(cur); if (i >= 0 && i < nav.length - 1) show(nav[i + 1]); };
  // cards and rows are links (#/a/…, #/update/…): remember where we came from
  document.addEventListener('click', e => { const a = e.target.closest?.('a[data-k], .latest-up[data-k]'); if (!a) return; e.preventDefault(); const p = posts.find(x => x.key === a.dataset.k); if (!p) return; if (!$('home').hidden) nav = posts; else if (!$('reader').hidden) nav = posts; if ($('reader').hidden) lastList = location.hash || '#/'; show(p); });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches?.('.latest-up, .ask-card')) e.target.click(); });
  document.addEventListener('click', e => {
    const a = e.target.closest?.('[data-act]'); if (!a) return;
    if (a.dataset.act === 'gladius') openGladius(!!cur && !$('reader').hidden);
    if (!cur) return;
    if (a.dataset.act === 'bookmark') bookmarkModal();
    if (a.dataset.act === 'share') { navigator.clipboard?.writeText(location.href.split('#')[0] + hashOf(cur)); a.textContent = '✓ Copied'; setTimeout(() => { a.textContent = '⧉ Copy link'; }, 1500); }
  });
  $('post').addEventListener('click', e => { const s = e.target.closest('[data-size]'); if (s) setSize(s.dataset.size); });
  $('fab').onclick = settingsModal;
  document.addEventListener('error', e => { const t = e.target; if (!(t instanceof HTMLImageElement || t instanceof HTMLVideoElement)) return;
    const fig = t.closest('figure'), box = t.closest('.art, .cover'); if (fig) fig.remove(); else if (box) { const key = t.closest('[data-k]')?.dataset.k || cur?.key, p = posts.find(x => x.key === key); if (p) { const tmp = document.createElement('div'); tmp.innerHTML = art({ ...p, images: [] }, box.classList.contains('cover') ? 'cover' : ''); box.replaceWith(tmp.firstElementChild); } else t.remove(); } }, true);
  window.addEventListener('scroll', progress, { passive: true });
  let rt = 0; const reroute = () => { cancelAnimationFrame(rt); rt = requestAnimationFrame(route); };
  window.addEventListener('hashchange', reroute); window.addEventListener('popstate', reroute);
  setSize(store.get('size', 'medium'));
  window.ApojiNews = { get posts() { return posts; }, get current() { return cur; }, show, route, showView };   // for tests
  load().catch(e => { $('boot').hidden = false; $('boot').textContent = e.message; });
})();
