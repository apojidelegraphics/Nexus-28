window.nxCopy = window.nxCopy || (t => Promise.resolve(window.nexus?.copyText ? window.nexus.copyText(t) : navigator.clipboard.writeText(t)));   // 3.13: copy that works in the app (and in N28C)
// Shared chat rendering for the HUD and Quick Chat: messages, activity chips, live status,
// images, link previews, sources, approval cards, and read-aloud.
(function () {
  const { render: render0, esc } = window.NexusMarkdown;
  // 4.0: hidden tags never show, even in answers saved before they were stripped ([[conf:NN]], [[HANDOFF:…]])
  const render = t => render0(String(t ?? '').replace(/\s*\[\[\s*conf\s*:[^\]\n]{0,8}\]\]\s*/gi, '\n').replace(/\[\[HANDOFF:[^\]]*\]\]/gi, '').replace(/\s+$/, ''));
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

  const ICONS = {
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>',
    globe: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18"/></svg>',
    cal: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/></svg>',
    plug: '<svg viewBox="0 0 24 24"><path d="M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0zM12 16v5"/></svg>',
    link: '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
    speak: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
    stop: '<svg viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10" rx="1.5"/></svg>',
    copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
    sys: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg>',
    regen: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>',
    eye: '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    file: '<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>',
    clip: '<svg viewBox="0 0 24 24"><path d="M21 11.5l-8.6 8.6a5 5 0 0 1-7.1-7.1l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9"/></svg>',
    calc: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h2M12 12h2M16 12v5M8 16h2M12 16h2"/></svg>',
    caret: '<svg viewBox="0 0 24 24"><path d="M7 10l5 5 5-5"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M9 4h6l-1 6 4 4H6l4-4z"/><path d="M12 14v6"/></svg>',
    chat: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg>'
  };
  function iconFor(tool) {
    if (tool === 'web_search') return ICONS.search;
    if (tool === 'fetch_url') return ICONS.globe;
    if (/^calendar/.test(tool)) return ICONS.cal;
    if (/^reminders/.test(tool)) return ICONS.check;
    if (tool === 'look_at_screen') return ICONS.eye;
    if (tool === 'system') return ICONS.sys;
    if (tool === 'video') return '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10 9.5v5l4.5-2.5z"/></svg>';
    if (tool === 'weather') return '<svg viewBox="0 0 24 24"><path d="M7 18h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.2 11.1 3.5 3.5 0 0 0 7 18z"/></svg>';
    if (/^(find_files|read_file)$/.test(tool)) return '<svg viewBox="0 0 24 24"><path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/></svg>';
    if (/^spotify_/.test(tool)) return '<svg viewBox="0 0 24 24"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg>';   // 3.13
    return ICONS.plug;
  }

  // Live status line text from a chat:event.
  function statusText(ev, providerLabel) {
    switch (ev.status) {
      case 'connecting': return { text: `Connecting to ${(ev.label || providerLabel || 'model').replace(/ \(.*\)/, '')}`, kind: 'net' };
      case 'thinking': return { text: 'Thinking', kind: 'think' };
      case 'writing': return { text: 'Writing', kind: 'write' };
      case 'awaiting': return { text: 'Waiting for your approval', kind: 'wait' };
      case 'tool': return { text: ev.detail ? `${ev.label} · ${ev.detail}` : ev.label, kind: ev.tool === 'web_search' || ev.tool === 'fetch_url' ? 'net' : 'tool' };
      default: return { text: '', kind: '' };
    }
  }
  function statusEl() {
    const el = document.createElement('div');
    el.className = 'live-status';
    el.innerHTML = '<span class="ls-orb"></span><span class="ls-text"></span>';
    return el;
  }
  function setStatus(el, s) {
    el.dataset.kind = s.kind || '';
    el.querySelector('.ls-text').textContent = s.text;
    el.hidden = !s.text;
  }

  function activityChip(a) {
    const el = document.createElement('div');
    el.className = `act act-${a.status}`;
    const status = { running: '', awaiting: 'needs approval', ok: a.summary || 'done', error: a.summary || 'failed', denied: 'declined', skipped: a.detail || '' }[a.status] || '';
    el.innerHTML = `<span class="act-ic">${iconFor(a.tool)}</span><span class="act-label">${esc(a.label)}</span>` +
      (a.detail && a.status !== 'skipped' ? `<span class="act-detail">${esc(a.detail)}</span>` : '') +
      (status ? `<span class="act-status">${esc(status)}</span>` : '');
    el.title = [a.label, a.detail, a.summary].filter(Boolean).join(' — ');
    return el;
  }

  function weatherCard(c) {
    const el = document.createElement('div');
    el.className = 'wx';
    el.innerHTML = `<div class="wx-now"><span class="wx-icon">${esc(c.now.icon)}</span>
        <div><div class="wx-temp">${esc(String(c.now.temp))}<small>${esc(c.unit)}</small></div><div class="wx-text">${esc(c.now.text)}</div></div>
        <div class="wx-meta"><b>${esc(c.place)}</b><span>Feels ${esc(String(c.now.feels))}${esc(c.unit)} · Humidity ${esc(String(c.now.humidity))}% · Wind ${esc(c.now.wind)}</span></div></div>
      <div class="wx-days">${c.daily.map(d => `<div class="wx-day"><span>${esc(d.day)}</span><span class="wx-di" title="${esc(d.text)}">${esc(d.icon)}</span><b>${esc(String(d.hi))}°</b><small>${esc(String(d.lo))}°</small>${d.rain != null ? `<em>${esc(String(d.rain))}%</em>` : ''}</div>`).join('')}</div>`;
    return el;
  }

  function imagesEl(urls, api) {
    const wrap = document.createElement('div');
    wrap.className = 'img-strip';
    for (const u of urls.slice(0, 6)) {
      const img = document.createElement('img');
      img.src = u; img.loading = 'lazy'; img.alt = '';
      img.onerror = () => img.remove();
      img.addEventListener('click', () => /^https?:/.test(u) && api.openExternal(u));
      wrap.appendChild(img);
    }
    return wrap;
  }

  function sourcesEl(sources, api) {
    const wrap = document.createElement('div');
    wrap.className = 'sources';
    wrap.innerHTML = `<span class="src-title">SOURCES</span>` + sources.slice(0, 8).map((s, i) =>
      `<a class="src" href="${esc(s.url)}" data-ext title="${esc(s.title || s.url)}"><img src="https://${esc(host(s.url))}/favicon.ico" alt=""><span>${i + 1}. ${esc(host(s.url))}</span></a>`).join('');
    wrap.querySelectorAll('img').forEach(img => { img.onerror = () => { img.style.visibility = 'hidden'; }; });
    return wrap;
  }

  // Link previews: up to 3 unique links per message (skips links already shown as sources).
  async function addPreviews(container, bodyEl, api, skip = []) {
    const urls = [...new Set([...bodyEl.querySelectorAll('a[data-ext]')].map(a => a.href))]
      .filter(u => /^https?:/.test(u) && !skip.includes(u)).slice(0, 3);
    if (!urls.length) return;
    const wrap = document.createElement('div');
    wrap.className = 'previews';
    container.appendChild(wrap);
    for (const u of urls) {
      const p = await api.preview(u);
      if (!p || p.kind === 'error' || p.kind === 'file') continue;
      const card = document.createElement('a');
      card.href = u; card.dataset.ext = '';
      if (p.kind === 'image') {
        card.className = 'pv pv-image';
        card.innerHTML = `<img src="${esc(p.image)}" alt="" loading="lazy">`;
      } else {
        card.className = 'pv';
        card.innerHTML = `${p.image ? `<img class="pv-img" src="${esc(p.image)}" alt="" loading="lazy">` : ''}
          <div class="pv-body"><div class="pv-site">${esc(p.siteName || host(u))}</div><div class="pv-title">${esc(p.title || u)}</div>
          ${p.description ? `<div class="pv-desc">${esc(p.description)}</div>` : ''}</div>`;
      }
      card.querySelectorAll('img').forEach(img => img.onerror = () => img.remove());
      wrap.appendChild(card);
    }
    if (!wrap.children.length) wrap.remove();
    else window.dispatchEvent(new Event('nexus:grew'));
  }

  // Read-along: highlight words in `el` while they're spoken.
  //   const ra = readAlong(el); speaker.speak(text, purpose, { onStart: ra.start }); … ra.stop()
  // macOS `say` gives no word timings, so its timing is estimated from the speaking rate (words weighted by
  // length and punctuation); cloud voices follow the audio's real position.
  function readAlong(el) {
    let words = [], timer = 0, raf = 0, weights = [], total = 0;
    function wrap() {
      if (el.dataset.ra) { words = [...el.querySelectorAll('.ra-w')]; return; }
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement.closest('pre, code, .ra-skip') || !n.nodeValue.trim() ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
      const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
      for (const n of nodes) {
        const frag = document.createDocumentFragment();
        for (const part of n.nodeValue.split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) frag.appendChild(document.createTextNode(part));
          else { const sp = document.createElement('span'); sp.className = 'ra-w'; sp.textContent = part; frag.appendChild(sp); }
        }
        n.replaceWith(frag);
      }
      el.dataset.ra = '1';
      words = [...el.querySelectorAll('.ra-w')];
    }
    function weigh() {
      weights = words.map(w => { const t = w.textContent; return Math.max(2, t.replace(/[^\p{L}\p{N}]/gu, '').length) + (/[.!?:;]$/.test(t) ? 7 : /,$/.test(t) ? 3 : 1); });
      total = weights.reduce((a, b) => a + b, 0);
    }
    function show(i) {
      words.forEach((w, k) => { w.classList.toggle('ra-now', k === i); w.classList.toggle('ra-done', k < i); });
      if (words[i]) { const r = words[i].getBoundingClientRect(), box = el.closest('.feed, .thread, .reply')?.getBoundingClientRect(); if (box && (r.bottom > box.bottom - 20 || r.top < box.top)) words[i].scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    }
    const indexAt = frac => { let acc = 0; const target = frac * total; for (let i = 0; i < weights.length; i++) { acc += weights[i]; if (acc >= target) return i; } return weights.length - 1; };
    function stop() {
      clearInterval(timer); cancelAnimationFrame(raf);
      words.forEach(w => w.classList.remove('ra-now', 'ra-done'));
      el.classList.remove('ra-on');
    }
    function start(info) {
      stop(); wrap(); weigh();
      if (!words.length) return;
      el.classList.add('ra-on');
      if (info.mode === 'audio') {
        // v3.1: nothing lights up until the first word is actually heard (audio._lead, set by the speaker when sound
        // starts; 0.4 s in if it can't measure), then words follow the audio from there
        const tick = () => {
          const a = info.audio, lead = a._lead ?? (a.currentTime > 0.4 ? 0.4 : null);
          if (a.duration > 0 && lead != null && a.currentTime >= lead) show(indexAt(Math.min(1, (a.currentTime - lead) / Math.max(0.1, a.duration - lead))));
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      } else {
        // ~6 characters per spoken word at `wpm`, plus a short start-up delay.
        const msPerUnit = 60000 / ((info.wpm || 185) * 6.2), t0 = performance.now() + 400;   // `say` takes a moment to start
        timer = setInterval(() => { const ms = performance.now() - t0; if (ms < 0) return; show(indexAt(Math.min(1, ms / (msPerUnit * total)))); }, 60);
      }
    }
    return { start, stop };
  }

  // One read-aloud at a time per window.
  function createReader(speaker, { readAlongOn = () => true } = {}) {
    let activeBtn = null, ra = null;
    const reset = () => { ra?.stop(); ra = null; if (activeBtn) { activeBtn.classList.remove('on'); activeBtn.innerHTML = ICONS.speak; activeBtn.title = 'Read aloud'; } activeBtn = null; };
    return {
      async toggle(btn, text, bodyEl, persona) {
        if (activeBtn === btn) { speaker.stop(); reset(); return; }
        speaker.stop(); reset();
        activeBtn = btn;
        btn.classList.add('on'); btn.innerHTML = ICONS.stop; btn.title = 'Stop reading';
        if (bodyEl && readAlongOn()) ra = readAlong(bodyEl);
        await speaker.speak(text, 'read', { persona, onStart: ra ? ra.start : undefined });
        if (activeBtn === btn) reset();
      },
      stop() { speaker.stop(); reset(); }
    };
  }

  // Progress ring (0–1). Used for free-key chats left.
  function ring(frac, { color = 'currentColor', size = 16, stroke = 2.4, title = '', label = '' } = {}) {
    const r = (size - stroke) / 2, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac));
    return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"${title ? ` aria-label="${esc(title)}"` : ''}>${title ? `<title>${esc(title)}</title>` : ''}
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="currentColor" stroke-opacity=".16" stroke-width="${stroke}"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round"
        stroke-dasharray="${(c * f).toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
      ${label ? `<text x="50%" y="50%" dominant-baseline="central" text-anchor="middle" font-size="${size * .26}" fill="currentColor">${esc(label)}</text>` : ''}</svg>`;
  }

  // Attachment chips (files, images, screenshots). opts.onRemove(id) makes them removable (composer).
  function attachChips(list, opts = {}) {
    const wrap = document.createElement('div');
    wrap.className = 'att-strip';
    for (const a of list || []) {
      const chip = document.createElement('div');
      chip.className = `att-chip k-${a.kind || 'file'}${a.pending ? ' pending' : ''}${a.error ? ' bad' : ''}`;
      const icon = a.thumb ? `<img src="${esc(a.thumb)}" alt="">` : `<span class="att-ic">${a.kind === 'screen' ? ICONS.eye : a.kind === 'chat' ? ICONS.chat : ICONS.file}</span>`;
      const isVid = /\.(mp4|m4v|mov|webm|mkv|avi|3gp)$/i.test(a.name || '') || a.kind === 'video';
      const label = a.error ? a.error : a.pending ? (a.kind === 'screen' ? 'Looking at your screen…' : isVid ? `Watching ${a.name || 'the video'}…` : `Reading ${a.name || 'file'}…`) : (a.kind === 'screen' ? (a.app || 'Screen') : a.name);
      chip.innerHTML = `${a.pending ? '<span class="att-spin"></span>' : icon}<span class="att-name">${esc(label || '')}</span>${a.kind === 'screen' && !a.pending && !a.error ? '<span class="att-tag">SCREEN</span>' : ''}${a.kind === 'video' ? `<span class="att-tag">VIDEO${a.seconds ? ' · ' + Math.floor(a.seconds / 60) + ':' + String(a.seconds % 60).padStart(2, '0') : ''}</span>` : ''}${a.kind === 'chat' ? `<span class="att-tag">${a.pinned === 'space' ? 'SPACE' : a.pinned ? 'PINNED' : 'CHAT'}</span>` : ''}`;
      if (a.kind === 'chat') chip.title = a.pinned ? `"${a.name}" goes along with every message${a.pinned === 'space' ? ' in this space' : ' in this chat'}. Click the pin to unpin.` : `Linked chat "${a.name}": a short summary goes with this message.`;
      if (a.kind === 'chat' && opts.onPin) {
        const pin = document.createElement('button');
        pin.className = 'att-pin' + (a.pinned ? ' on' : ''); pin.innerHTML = ICONS.pin;
        pin.title = a.pinned ? 'Unpin' : 'Pin: keep this chat linked to every message here (⇧-click: to the whole space)';
        pin.addEventListener('click', e => { e.stopPropagation(); opts.onPin(a, e.shiftKey); });
        chip.appendChild(pin);
      }
      chip.title = a.kind === 'screen' ? `${a.app || 'Screen'}${a.title ? ' — ' + a.title : ''}${a.chars ? ` · ${a.chars} characters of text read` : ''}` : (a.name || '') + (a.note ? ' — ' + a.note : '');
      if (opts.onRemove && !a.pending && !a.pinned) {
        const x = document.createElement('button');
        x.className = 'att-x'; x.title = 'Remove'; x.textContent = '×';
        x.addEventListener('click', e => { e.stopPropagation(); opts.onRemove(a.id || a.tmp); });
        chip.appendChild(x);
      }
      // 3.12 voice notes: play it back, and hover shows what was heard
      if (a.kind === 'voice' && !a.pending && !a.error) {
        chip.title = a.transcript ? 'Nexus heard: ' + a.transcript : 'Voice note (nothing could be made out)';
        const play = document.createElement('button'); play.className = 'att-play'; play.title = 'Play'; play.textContent = '▶';
        let audio = null;
        play.addEventListener('click', async e => { e.stopPropagation();
          if (audio && !audio.paused) { audio.pause(); play.textContent = '▶'; return; }
          if (!audio) { const r = await window.nexus?.voice?.noteAudio?.(a.id); if (!r?.ok) { play.textContent = '✕'; return; } audio = new Audio(URL.createObjectURL(new Blob([r.bytes], { type: r.mime }))); audio.onended = () => { play.textContent = '▶'; }; }
          audio.play(); play.textContent = '❚❚'; });
        chip.insertBefore(play, chip.firstChild);
      }
      if (a.thumb && !opts.onRemove) chip.addEventListener('click', () => {
        const big = document.createElement('div');
        big.className = 'att-zoom'; big.innerHTML = `<img src="${esc(a.thumb)}" alt="">`;
        big.addEventListener('click', () => big.remove());
        document.body.appendChild(big);
      });
      wrap.appendChild(chip);
    }
    return wrap;
  }

  const cap = s => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
  // ---------- v1.5 feature panels
  function referenceCard(c, api) {
    const el = document.createElement('div');
    el.className = 'ref-card';
    el.innerHTML = `${c.thumb ? `<img src="${esc(c.thumb)}" alt="">` : ''}<div><div class="rf-top"><b>${esc(c.title)}</b>${c.description ? `<small>${esc(c.description)}</small>` : ''}</div>
      ${c.extract ? `<p>${esc(c.extract.slice(0, 420))}${c.extract.length > 420 ? '…' : ''}</p>` : ''}
      ${c.definition ? `<div class="rf-def">${c.definition.meanings.map(x => `<span><em>${esc(x.pos)}</em> ${esc(x.def)}</span>`).join('')}</div>` : ''}
      ${c.url ? `<a href="${esc(c.url)}" data-ext>Read more on Wikipedia</a>` : ''}</div>`;
    el.querySelector('img')?.addEventListener('error', e => e.target.remove());
    return el;
  }
  // 4.4.0 a LuminaRender picture: shown big, with Download and the details (model, size, prompt) a tap away
  function luminaCard(c) {
    const el = document.createElement('div'); el.className = 'lumina-card';
    el.innerHTML = `<div class="lm-img"><img src="${esc(c.thumb || '')}" alt="${esc(String(c.prompt || '').slice(0, 120))}"></div>
      <div class="lm-bar"><span class="lm-badge">LUMINARENDER</span><span class="lm-meta">${esc(c.aspect || '')} · ${esc(c.resolution || '')}</span><span class="lm-sp"></span><button class="lm-btn" data-lm="info">Details</button><button class="lm-btn pri" data-lm="save">Download</button></div>
      <div class="lm-info" hidden><div><b>Model</b> ${esc(c.model || '')}</div>${c.cost != null ? `<div><b>Cost</b> $${Number(c.cost).toFixed(3)}</div>` : ''}<div><b>Prompt</b> ${esc(c.prompt || '')}</div></div>`;
    const api = window.nexus;
    if (c.att && api?.lumina) api.lumina.image(c.att).then(u => { if (u) el.querySelector('img').src = u; }).catch(() => {});
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-lm]'); if (!b) return;
      if (b.dataset.lm === 'info') { const i = el.querySelector('.lm-info'); i.hidden = !i.hidden; b.classList.toggle('on', !i.hidden); }
      if (b.dataset.lm === 'save') api?.lumina?.save(c.att);
    });
    return el;
  }
  // 4.4.0 a model with two colors (Solis) gets its name in a gradient
  const whoStyle = p => p?.gradient ? `background:linear-gradient(90deg,${p.gradient[0]},${p.gradient[1]});-webkit-background-clip:text;background-clip:text;color:transparent` : `color:${p?.color}`;
  function citationCard(c) {
    const el = document.createElement('div');
    el.className = 'cite-card';
    const plain = t => String(t || '').replace(/\*/g, '');
    el.innerHTML = `<div class="gc-head">❝ CITATION · ${esc(String(c.title || '').slice(0, 60))}</div>` + ['mla', 'apa', 'chicago'].map(k => `<div class="ct-row"><b>${{ mla: 'MLA 9', apa: 'APA 7', chicago: 'Chicago' }[k]}</b><span>${esc(plain(c[k]))}</span><button data-copy="${k}">Copy</button></div>`).join('');
    el.addEventListener('click', e => { const b = e.target.closest('[data-copy]'); if (b) { nxCopy(plain(c[b.dataset.copy])).catch(() => {}); b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy'; }, 1200); } });
    return el;
  }
  function gridCard(c) {
    const el = document.createElement('div');
    el.className = 'grid-card';
    el.innerHTML = '<div class="gc-head">COMMAND GRID</div><table>' + (c.rows || []).map(r => `<tr class="st-${esc(r.status)}"><td><i></i>${esc(r.area)}</td><td>${esc(r.status.toUpperCase())}</td><td>${esc(r.detail)}</td></tr>`).join('') + '</table>';
    return el;
  }
  function featurePanels(el, body, m, opts) {
    const fd = m.featureData; if (!fd) return;
    const badges = [];
    if (fd.aura) badges.push(`<span class="fb aura" title="AuraSync read your message">◌ ${esc(fd.aura.tone)} · ${esc(fd.aura.wants)}</span>`);
    if (fd.readability?.grade) badges.push(`<span class="fb" title="ClarityLens reading level (Flesch–Kincaid)">◎ Grade ${Math.round(fd.readability.grade)} reading level${fd.readability.before ? ` · simplified from ${Math.round(fd.readability.before)}` : ''}</span>`);
    if (fd.latency) badges.push(`<span class="fb" title="SwiftStream: first words / full reply">⚡ ${(fd.latency.first / 1000).toFixed(1)} s · ${fd.latency.kept < fd.latency.of ? `used ${fd.latency.kept} of ${fd.latency.of} messages` : 'full context'}</span>`);
    if (fd.confidence != null) { const c = fd.confidence, k = c >= 80 ? 'hi' : c >= 55 ? 'mid' : 'lo'; badges.push(`<span class="conf-chip ${k}" title="How sure the agent says it is about this answer. Check anything important, especially below 55%.">${c >= 80 ? 'SURE' : c >= 55 ? 'FAIRLY SURE' : 'NOT SURE'} <i><b style="width:${c}%"></b></i> ${c}%</span>`); }   // 3.12
    if (fd.speak) badges.push('<span class="fb">🔊 VoxLink</span>');
    if (fd.alwaysOn?.length) badges.push(`<span class="fb lesson" title="${esc(fd.alwaysOn.map(a => a.label + (a.detail ? ' — ' + a.detail : '')).join('\n'))}\n\nSettings → Activity log → Always On has Undo.">⚡ Always On allowed ${fd.alwaysOn.length}</span>`);   // 4.8.5
    if (fd.lessons) badges.push(`<span class="fb lesson" title="This answer followed ${fd.lessons} lesson${fd.lessons === 1 ? '' : 's'} the Apoji Team reviewed. Settings → Training shows what Nexus learned.">📚 ${fd.lessons} lesson${fd.lessons === 1 ? '' : 's'}</span>`);   // 3.10
    if (fd.proof) badges.push(`<span class="fb proof" title="Proof mode checked the claims in this answer">🛡 Proof · ${fd.proof.claims.length} claim${fd.proof.claims.length === 1 ? '' : 's'} checked${fd.proof.fixed.length ? ` · ${fd.proof.fixed.length} fixed` : ''}</span>`);
    if (badges.length) body.insertAdjacentHTML('beforebegin', `<div class="fbadges">${badges.join('')}</div>`);
    const before = [];
    if (fd.plan?.length) {
      const doneTools = (m.activity || []).filter(a => a.status === 'ok').length;
      before.push(`<details class="fp plan" open><summary>⌘ COMMANDCORE PLAN <small>${doneTools} action${doneTools === 1 ? '' : 's'} run</small></summary><ol>${fd.plan.map((s, i) => `<li class="${i < doneTools ? 'done' : ''}">${esc(s)}</li>`).join('')}</ol></details>`);
    }
    if (fd.blueprint) {
      const bp = fd.blueprint, doneTools = (m.activity || []).filter(a => a.status === 'ok').length;
      before.push(`<details class="fp blueprint" open><summary>▣ BLUEPRINT <small>${bp.rejected ? 'not approved' : bp.approved ? 'approved by you' : 'plan'}${bp.estimate ? ' · ' + esc(bp.estimate) : ''}</small></summary>
        ${bp.objective ? `<div class="bp-obj">${esc(bp.objective)}</div>` : ''}<ol>${bp.steps.map((x, i) => `<li class="${!bp.rejected && i < doneTools ? 'done' : ''}"><b>${esc(x.step)}</b>${x.tool ? ` <span class="bp-tool">${esc(x.tool)}</span>` : ''}${x.risk ? `<small>⚠ ${esc(x.risk)}${x.fallback ? ` → ${esc(x.fallback)}` : ''}</small>` : ''}</li>`).join('')}</ol>
        ${bp.risks?.length ? `<div class="bp-risks">${bp.risks.map(r => `<span>⚠ ${esc(r)}</span>`).join('')}</div>` : ''}</details>`);
    }
    if (fd.swarm?.length) before.push(`<details class="fp swarm"><summary>⛬ COMMAND SWARM <small>${fd.swarm.length} worker${fd.swarm.length === 1 ? '' : 's'} · ${fd.swarm.filter(r => r.overruled).length} overruled · receipts</small></summary>
      <table class="sw-tab"><tr><th>Agent</th><th>Did</th><th>Time</th><th>Grade</th></tr>${fd.swarm.map(r => { const ap = (opts.personas || []).find(x => x.id === r.agent); return `<tr class="${r.overruled ? 'over' : ''}"><td><b style="color:${ap?.color || 'inherit'}">${esc(ap ? ap.handle : r.agent)}</b><small>${esc(r.role || '')}</small></td><td>${esc(r.task)}${r.note ? `<small>Axiom: ${esc(r.note)}</small>` : ''}</td><td><small>${r.seconds}s${r.model ? '<br>' + esc(r.model) : ''}</small></td><td><i class="sw-g">${esc(r.grade || '—')}</i>${r.overruled ? '<small>overruled</small>' : ''}</td></tr>`; }).join('')}</table></details>`);
    if (fd.proof?.claims?.length) before.push(`<details class="fp proof"><summary>🛡 PROOF <small>${fd.proof.fixed.length ? fd.proof.fixed.length + ' mistake' + (fd.proof.fixed.length === 1 ? '' : 's') + ' caught and fixed' : 'nothing needed fixing'}</small></summary>
      ${fd.proof.fixed.length ? `<div class="pf-fixed">${fd.proof.fixed.map(f => `<div>✎ ${esc(f)}</div>`).join('')}</div>` : ''}
      <table class="pf-tab">${fd.proof.claims.map(c => `<tr><td><i class="pf-c ${c.confidence >= 80 ? 'hi' : c.confidence >= 50 ? 'mid' : 'lo'}">${c.confidence}</i></td><td>${esc(c.claim)}</td><td>${c.source ? `<a href="${esc(c.source)}" data-ext>source</a>` : c.inferred ? '<small>inferred</small>' : ''}</td></tr>`).join('')}</table></details>`);
    if (fd.reasoning) before.push(`<details class="fp"><summary>🧠 REASONING <small>Cognition thought first</small></summary><div class="fp-body">${render(fd.reasoning)}</div></details>`);
    if (fd.threads?.length) before.push(`<details class="fp"><summary>${fd.threadKind === 'scenarios' ? '🌐 SCENARIOS' : '🧵 THREADS'} <small>${fd.threads.length} run in parallel</small></summary><div class="fp-cols">${fd.threads.map(t => `<div><b>${esc(t.label)}</b>${render(t.text)}</div>`).join('')}</div></details>`);
    if (before.length) body.insertAdjacentHTML('beforebegin', before.join(''));
    const after = [];
    if (fd.monolog) {
      const hs = [...body.querySelectorAll('h3')];
      if (hs.length >= 3) {
        hs.forEach((h, i) => { h.id = 'mono-' + (m.ts || 0) + '-' + i; });
        body.insertAdjacentHTML('afterbegin', `<div class="toc"><b>CONTENTS</b>${hs.map((h, i) => `<a data-toc="${i}">${esc(h.textContent)}</a>`).join('')}</div>`);
        body.querySelector('.toc').addEventListener('click', e => { const a = e.target.closest('[data-toc]'); if (a) hs[+a.dataset.toc].scrollIntoView({ behavior: 'smooth', block: 'start' }); });
      }
      if (opts.convId && m.ts && opts.api?.exportReply) after.push('<span class="fx-lbl">EXPORT</span><button data-fx="docx">Word</button><button data-fx="pdf">PDF</button><button data-fx="md">Markdown</button>');
    }
    if (fd.brief && opts.onAsk) after.push('<button data-fx="expand">Expand ▸</button>');
    if (fd.stamp) body.insertAdjacentHTML('beforeend', '<div class="ax-stamp">Acceptable.<br>Proceed.</div>');
    if (after.length) {
      const bar = document.createElement('div');
      bar.className = 'fx-bar'; bar.innerHTML = after.join('');
      bar.addEventListener('click', async e => {
        const b = e.target.closest('[data-fx]'); if (!b) return;
        if (b.dataset.fx === 'expand') return opts.onAsk('Expand on that with the full detail.');
        b.textContent = 'Saving…';
        const r = await opts.api.exportReply(opts.convId, m.ts, b.dataset.fx);
        b.textContent = r.ok ? 'Saved ✓' : r.canceled ? b.dataset.fx.toUpperCase() : 'Failed';
        if (r.ok) opts.api.reveal(r.path);
      });
      body.after(bar);
    }
  }

  // Build a message element. opts: { personas, api, reader, last, onRegenerate(personaId?), onVersion(index), regenAgents }
  function message(m, opts) {
    const { personas, api, reader } = opts;
    const el = document.createElement('div');
    const via = m.via === 'voice' ? '<span class="via">VOICE</span>' : m.via === 'quickchat' ? '<span class="via">QUICK</span>' : '';
    if (m.role === 'user') {
      el.className = 'msg user';
      el.innerHTML = `<div class="who">${via}YOU</div><div class="body"></div>`;
      el.querySelector('.body').innerHTML = esc(m.content).replace(/(^|\s)@([A-Za-z][\w.]*[\w])/g, '$1<span class="mention">@$2</span>');
      if (m.attachments?.length) el.insertBefore(attachChips(m.attachments), el.querySelector('.body'));
      if (!m.content) el.querySelector('.body').remove();
      if (m.edited) el.querySelector('.who').insertAdjacentHTML('afterbegin', '<span class="via" title="You edited this message">EDITED</span>');
      // v3.3.2: edit or delete your own messages
      if (opts.onEdit && m.content) {
        const tools = document.createElement('div'); tools.className = 'msg-tools user-tools';
        const mk = (title, svg, fn) => { const b = document.createElement('button'); b.className = 'mt-btn'; b.title = title; b.innerHTML = svg; b.addEventListener('click', fn); return b; };
        const edit = () => {
          const body = el.querySelector('.body'); if (!body || el.classList.contains('editing')) return;
          el.classList.add('editing');
          const box = document.createElement('div'); box.className = 'msg-edit';
          box.innerHTML = `<textarea rows="3"></textarea><div class="me-row"><button class="ghost-btn" data-me="cancel">Cancel</button><button class="ghost-btn" data-me="save">Save</button><button class="ghost-btn primary" data-me="resend" title="Save and get a new answer (the answers after it are replaced)">Save &amp; ask again</button></div>`;
          const ta = box.querySelector('textarea'); ta.value = m.content;
          body.replaceWith(box); tools.style.display = 'none';
          ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
          ta.style.height = Math.min(320, ta.scrollHeight + 4) + 'px';
          ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(320, ta.scrollHeight + 4) + 'px'; });
          const close = () => { box.replaceWith(body); el.classList.remove('editing'); tools.style.display = ''; };
          ta.addEventListener('keydown', e => { if (e.key === 'Escape') close(); if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) box.querySelector('[data-me="resend"]').click(); });
          box.addEventListener('click', async e => {
            const b = e.target.closest('[data-me]'); if (!b) return;
            if (b.dataset.me === 'cancel') return close();
            const text = ta.value.trim(); if (!text) return ta.focus();
            box.querySelectorAll('button').forEach(x => { x.disabled = true; });
            const r = await opts.onEdit(text, b.dataset.me === 'resend');
            if (r && r.ok === false) { box.querySelectorAll('button').forEach(x => { x.disabled = false; }); box.querySelector('.me-row .err')?.remove(); box.querySelector('.me-row').insertAdjacentHTML('afterbegin', `<span class="note err" style="margin-right:auto">${esc(r.error || 'Couldn’t save.')}</span>`); }
          });
        };
        tools.append(
          mk('Edit', '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/></svg>', edit),
          mk('Delete this message and its answer', '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>', () => opts.onDelete?.()));
        el.appendChild(tools);
        el.addEventListener('dblclick', e => { if (!e.target.closest('.msg-edit')) edit(); });
      }
      return el;
    }
    const p = personas.find(x => x.id === m.persona) || personas[0];
    el.className = 'msg ai' + (m.error ? ' error' : '') + (m.local && /^(Calculator|Unit converter)/.test(m.model || '') ? ' local' : '');
    el.style.setProperty('--agent', p.color);
    el.innerHTML = `<div class="who"><span style="${whoStyle(p)}">${esc(p.name.toUpperCase())}</span><small>${esc(m.model || '')}</small>${via}</div>
      <div class="acts"></div><div class="body"></div><div class="extras"></div>
      <div class="msg-tools"></div>`;
    if (m.features?.length) el.querySelector('.who').insertAdjacentHTML('beforeend', m.features.map(f => `<span class="feat-tag">@${esc(f)}</span>`).join(''));
    if (m.huddle) { el.classList.add('huddle-msg'); if (m.huddle.role === 'summary') el.classList.add('huddle-sum'); el.querySelector('.who').insertAdjacentHTML('afterbegin', `<span class="grp-tag">${m.huddle.role === 'summary' ? 'HUDDLE SUMMARY' : 'HUDDLE'}</span>`); }
    if (m.debate) { el.classList.add('debate-msg', 'side-' + m.debate.side); el.querySelector('.who').insertAdjacentHTML('afterbegin', `<span class="grp-tag">${m.debate.side === 'pro' ? 'FOR · R' + m.debate.round : m.debate.side === 'con' ? 'AGAINST · R' + m.debate.round : 'VERDICT'}</span>`); }
    if (m.handoff) {
      const from = personas.find(x => x.id === m.handoff.from);
      el.querySelector('.who').insertAdjacentHTML('afterend', `<div class="handoff-note">↪ ${esc(cap(from?.handle || m.handoff.from))} handed this to ${esc(cap(p.handle))}${m.handoff.reason ? ' — ' + esc(m.handoff.reason) : ''}</div>`);
    }
    const acts = el.querySelector('.acts');
    for (const a of m.activity || []) acts.appendChild(activityChip(a));
    if (!acts.children.length) acts.remove();
    const body = el.querySelector('.body');
    body.innerHTML = m.error ? esc(m.content) : render(m.content);
    if (!m.error && window.NexusWidgets) window.NexusWidgets.enhance(body, m, { api, convId: opts.convId, onAsk: opts.onAsk });
    if (!m.error) featurePanels(el, body, m, opts);
    body.querySelectorAll('img.md-img').forEach(img => { img.onerror = () => img.remove(); img.addEventListener('click', () => /^https?:/.test(img.src) && api.openExternal(img.src)); });
    const extras = el.querySelector('.extras');
    const inlineImgs = [...body.querySelectorAll('img.md-img')].map(i => i.src);
    for (const c of m.cards || []) {
      if (c.type === 'weather') extras.appendChild(weatherCard(c));
      if (c.type === 'reference') extras.appendChild(referenceCard(c, api));
      if (c.type === 'grid') extras.appendChild(gridCard(c));
      if (c.type === 'citation') extras.appendChild(citationCard(c));
      if (c.type === 'lumina') extras.appendChild(luminaCard(c));   // 4.4.0 Solis
    }
    const imgs = (m.images || []).filter(u => !inlineImgs.includes(u));
    if (imgs.length) extras.appendChild(imagesEl(imgs, api));
    if (m.sources?.length) extras.appendChild(sourcesEl(m.sources, api));
    if (m.attachments?.length) extras.appendChild(attachChips(m.attachments));
    if (m.chatRefs?.length) {
      const refs = document.createElement('div');
      refs.className = 'chat-refs';
      refs.innerHTML = '<span class="src-title">FROM YOUR CHATS</span>' + m.chatRefs.map(c => `<button data-conv="${esc(c.id)}">${ICONS.chat}<span>${esc(c.title)}</span></button>`).join('');
      refs.addEventListener('click', e => { const b = e.target.closest('[data-conv]'); if (b) api.conv.open(b.dataset.conv); });
      extras.appendChild(refs);
    }
    if (!m.error && !opts.noPreviews) addPreviews(extras, body, api);
    // 3.7 beta Second Look: another agent disagreed with this answer
    if (m.widget?.secondLook?.note) {
      const sl = document.createElement('details'); sl.className = 'second-look';
      sl.innerHTML = `<summary>⚠ ${esc(m.widget.secondLook.by || 'Neodela')} has a different take</summary><div></div>`;
      sl.querySelector('div').textContent = m.widget.secondLook.note;
      extras.prepend(sl);
    }

    const tools = el.querySelector('.msg-tools');
    // 3.13: Copy, Redo and 👍 / 👎 stay out; everything else is in the ⋯ menu
    const extra = [];   // { label, icon, fn, on }
    const svg = d => `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
    if (!m.error && m.content) {
      const copy = document.createElement('button');
      copy.className = 'mt-btn'; copy.title = 'Copy'; copy.innerHTML = ICONS.copy;
      copy.addEventListener('click', () => { window.nxCopy(m.content).catch(() => {}); copy.classList.add('on'); copy.title = 'Copied'; setTimeout(() => { copy.classList.remove('on'); copy.title = 'Copy'; }, 1200); });
      tools.append(copy);
    }
    if (opts.onRate && !m.error) {
      for (const [v, d, t] of [[1, '<path d="M7 10v11M7 10l4-7a2 2 0 0 1 3 2l-1 5h6a2 2 0 0 1 2 2.3l-1.3 7A2 2 0 0 1 17.7 21H7"/>', 'Good answer'], [-1, '<path d="M17 14V3M17 14l-4 7a2 2 0 0 1-3-2l1-5H5a2 2 0 0 1-2-2.3l1.3-7A2 2 0 0 1 6.3 3H17"/>', 'Not a good answer']]) {
        const b = document.createElement('button'); b.className = 'mt-btn rate' + (m.widget?.rated === v ? ' on' : ''); b.title = t; b.innerHTML = svg(d);
        b.addEventListener('click', () => { opts.onRate(v); tools.querySelectorAll('.rate').forEach(x => x.classList.remove('on')); b.classList.add('on'); }); tools.append(b);
      }
    }
    if (opts.onCorrect && !m.error) extra.push({ label: 'Write a better answer', icon: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/>'), fn: () => opts.onCorrect() });
    if (opts.onPin && m.ts && !m.error) extra.push({ label: opts.pinned ? 'Unpin' : 'Pin to the top of the chat', icon: svg('<path d="M9 4h6l-1 5 4 4H6l4-4z"/><path d="M12 13v7"/>'), fn: () => opts.onPin(!opts.pinned), on: opts.pinned });
    if (opts.onCompare && !m.error && m.content) extra.push({ label: 'Compare with another agent', icon: svg('<rect x="3" y="4" width="7" height="16" rx="1.5"/><rect x="14" y="4" width="7" height="16" rx="1.5"/>'), fn: btn => opts.onCompare(btn) });
    if (opts.onBranch && !m.error) extra.push({ label: 'Branch: a new chat from here', icon: svg('<path d="M6 3v12M6 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 9c0 6-12 3-12 6"/>'), fn: () => opts.onBranch() });
    if (!m.error && m.content) {
      extra.push({ label: 'Read aloud', icon: ICONS.speak, fn: btn => reader.toggle(btn, m.content, body, m.persona) });
      if (api.share?.text && /Mac/.test(navigator.platform || navigator.userAgent)) extra.push({ label: 'Share…', icon: svg('<path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>'), fn: () => api.share.text(m.content.replace(/```nexus-[\s\S]*?```/g, '').trim()) });
      if (api.phone?.send && !opts.noPhone) extra.push({ label: 'Send to my phone', icon: svg('<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>'), fn: async () => { const r = await api.phone.send({ text: m.content }); flash(r.ok ? 'Sent to your phone' : r.error || 'Couldn’t send it'); } });
    }
    const flash = t => { const n = document.createElement('span'); n.className = 'mt-flash'; n.textContent = t; tools.append(n); setTimeout(() => n.remove(), 1800); };
    // Regenerate (latest reply only) + ‹ 1/3 › versions
    if (opts.last && opts.onRegenerate && !m.local) {
      const regen = document.createElement('button');
      regen.className = 'mt-btn regen'; regen.title = 'Regenerate (⌘R) · hold for another agent'; regen.innerHTML = ICONS.regen;
      let held = false, timer = null;
      const openMenu = () => {
        held = true;
        document.querySelectorAll('.regen-menu').forEach(n => n.remove());
        const menu = document.createElement('div');
        menu.className = 'regen-menu';
        menu.innerHTML = '<div class="rm-head">REGENERATE WITH</div>' + (opts.regenAgents || []).map(p =>
          `<button data-id="${esc(p.id)}"><i style="background:${p.color};color:${p.color}"></i>${esc(p.handle)}${p.id === m.persona ? '<small>same</small>' : ''}</button>`).join('');
        menu.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; menu.remove(); opts.onRegenerate(b.dataset.id); });
        tools.appendChild(menu);
        setTimeout(() => document.addEventListener('click', function off(e) { if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('click', off); } }), 0);
      };
      regen.addEventListener('mousedown', () => { held = false; timer = setTimeout(openMenu, 450); });
      regen.addEventListener('mouseleave', () => clearTimeout(timer));
      regen.addEventListener('mouseup', () => clearTimeout(timer));
      regen.addEventListener('click', () => { if (!held) opts.onRegenerate(); });
      regen.addEventListener('contextmenu', e => { e.preventDefault(); openMenu(); });
      const more = document.createElement('button');
      more.className = 'mt-btn regen-more'; more.title = 'Regenerate with another agent'; more.innerHTML = ICONS.caret;
      more.addEventListener('click', e => { e.stopPropagation(); openMenu(); });
      tools.append(regen, more);
    }
    if (extra.length) {
      const mb = document.createElement('button'); mb.className = 'mt-btn mt-more'; mb.title = 'More'; mb.innerHTML = svg('<circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/>');
      mb.addEventListener('click', e => {
        e.stopPropagation();
        document.querySelectorAll('.mt-menu').forEach(x => x.remove());
        const menu = document.createElement('div'); menu.className = 'mt-menu';
        extra.forEach((x, i) => { const b = document.createElement('button'); b.className = x.on ? 'on' : ''; b.innerHTML = `${x.icon}<span>${esc(x.label)}</span>`; b.dataset.i = i; menu.append(b); });
        menu.addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; const x = extra[+b.dataset.i]; if (x.label !== 'Read aloud') menu.remove(); x.fn(x.label === 'Read aloud' ? mb : mb); if (x.label === 'Read aloud') menu.remove(); });
        tools.append(menu);
        setTimeout(() => document.addEventListener('click', function off(ev) { if (!menu.contains(ev.target)) { menu.remove(); document.removeEventListener('click', off); } }), 0);
      });
      tools.append(mb);
    }
    if (m.versions?.length > 1) {
      const v = m.v ?? m.versions.length - 1;
      const nav = document.createElement('span');
      nav.className = 'versions';
      nav.innerHTML = `<button ${v <= 0 ? 'disabled' : ''} data-d="-1">‹</button><span>${v + 1}/${m.versions.length}</span><button ${v >= m.versions.length - 1 ? 'disabled' : ''} data-d="1">›</button>`;
      nav.addEventListener('click', e => { const b = e.target.closest('button'); if (b && opts.onVersion) opts.onVersion(v + +b.dataset.d); });
      if (opts.onVersion) tools.prepend(nav);
    }
    if (!tools.children.length) tools.remove();
    return el;
  }

  // Streaming placeholder with a live status line + activity chips.
  function streaming(persona, model) {
    const el = document.createElement('div');
    el.className = 'msg ai streaming';
    el.style.setProperty('--agent', persona.color);
    el.innerHTML = `<div class="who"><span style="${whoStyle(persona)}">${esc(persona.name.toUpperCase())}</span><small>${esc(model || '')}</small></div><div class="acts"></div><div class="body"></div><div class="confirms"></div>`;
    const status = statusEl();
    el.insertBefore(status, el.querySelector('.acts'));
    const chips = new Map();
    return {
      el,
      setStatus: s => setStatus(status, s),
      setText: t => { const b = el.querySelector('.body'); b.innerHTML = render(t); window.NexusWidgets?.enhance(b, null, { live: true }); },
      activity(a) {
        const chip = activityChip(a);
        const old = chips.get(a.id);
        old ? old.replaceWith(chip) : el.querySelector('.acts').appendChild(chip);
        chips.set(a.id, chip);
      },
      confirm(c, decide) { el.querySelector('.confirms').appendChild(confirmCard(c, decide)); }
    };
  }

  function confirmCard(c, decide) {
    const el = document.createElement('div');
    el.className = 'confirm';
    el.innerHTML = `<div class="cf-head"><span class="cf-ic">${iconFor(c.tool)}</span><b>${esc(c.label)}</b><span class="cf-tag">APPROVAL</span></div>
      ${c.detail ? `<div class="cf-detail">${esc(c.detail)}</div>` : ''}
      <div class="cf-actions"><button class="cf-deny">Deny</button><button class="cf-ok">Approve</button></div>`;
    const done = approve => {
      el.classList.add(approve ? 'approved' : 'denied');
      el.querySelector('.cf-actions').innerHTML = `<span>${approve ? 'Approved' : 'Denied'}</span>`;
      decide(approve);
    };
    el.querySelector('.cf-ok').addEventListener('click', () => done(true));
    el.querySelector('.cf-deny').addEventListener('click', () => done(false));
    el.decide = done;
    return el;
  }

  // Click-through for any [data-ext] link inside a container.
  function wireLinks(root, api) {
    root.addEventListener('click', e => {
      const a = e.target.closest('a[data-ext]');
      if (a) { e.preventDefault(); api.openExternal(a.href); }
    });
  }

  window.NexusView = { message, streaming, confirmCard, activityChip, statusText, createReader, wireLinks, attachChips, ring, readAlong, ICONS };
})();
