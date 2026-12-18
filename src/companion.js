// Phone companion data (v1.7.1). The Mac publishes a read-only snapshot to public.companion_sync for your account
// (row-level security: only you can read it): agents (incl. classic models), your chat list, a chat you open,
// flashcard decks, stats, routines. The phone asks for actions through the relay (kind 'request'), and the Mac does
// them here. Nothing is published unless the phone companion is on.
//   deps: { cloud, settings(), push, actions: { clipGet, clipSet, inbox, missionStart, missionEnd, missionState, templates, makeDeck, patchWidget }, convos, study, metrics, routines, personas(), nameOf(id), runRoutine(id), wrap(), brief(), newPhoneChat(), version }
const MAX_CHATS = 150, MAX_MSGS = 80, MSG_CHARS = 6000, MAX_CARDS = 800;

// Desktop themes for the phone (mirrors renderer/themes.css; custom themes come from Settings → Theme editor).
const THEMES = {
  green: ['Nexus Green', '#3dffa0', '#00c27a', '#04100b', '#dcffee', '#6fa88e'], arc: ['Arc Reactor', '#5ce1ff', '#2a7dff', '#060e18', '#d8f6ff', '#6f97a8'],
  critical: ['Critical', '#ff4d5e', '#ff8a3d', '#140608', '#ffe2e4', '#a8767b'], amber: ['LentOS Classic', '#ffb547', '#ff7b2e', '#120c04', '#ffeccc', '#a8916b'],
  nebula: ['Nebula', '#b18cff', '#ff6bd6', '#0e081a', '#efe6ff', '#9a88b8'], rose: ['Rose Quartz', '#ff8fb8', '#ffc1a8', '#1a0a10', '#ffe9f0', '#b78a9a'],
  glacier: ['Glacier', '#9fe7ff', '#ffffff', '#0e1822', '#f2fbff', '#8fa9b8'], graphite: ['Graphite', '#d6dde6', '#8f9aa8', '#101113', '#f1f3f5', '#8d939b'],
  synthwave: ['Synthwave', '#ff4fd8', '#36e6ff', '#12061e', '#ffe6fb', '#a585b0'], forest: ['Deep Forest', '#9bd65c', '#e2c46a', '#0a1208', '#eef6e0', '#8fa07a'],
  lagoon: ['Lagoon', '#2ee6c8', '#5cc8ff', '#041412', '#dcfff8', '#6fa8a0'], sunflower: ['Sunflower', '#ffd84d', '#ff9f43', '#141004', '#fff6d6', '#a89a6b'], lavender: ['Lavender', '#c9a7ff', '#8fd3ff', '#100c1a', '#f1eaff', '#9a90b0'], coffee: ['Coffee', '#d9a066', '#f2d0a4', '#140e09', '#f6eadc', '#a38f7a'], midnight: ['Midnight', '#6f8cff', '#a3b8ff', '#060a1c', '#e4e9ff', '#7f8bb0'], cherry: ['Cherry', '#ff5c8a', '#ffb3c7', '#17060c', '#ffe6ee', '#b0808f']
};
// 4.0 app themes bought with Cirkts
Object.assign(THEMES, { 'shop-sakura': ['Sakura', '#ff9ec7', '#ffd1e3', '#1c0d16', '#fff0f6', '#b98aa0'], 'shop-ocean': ['Midnight Ocean', '#4fb3ff', '#2ee6d6', '#04101f', '#e2f2ff', '#7d97b0'],
  'shop-ember': ['Ember', '#ff7a3d', '#ffc65c', '#170905', '#ffeee4', '#b08a78'], 'shop-obsidian': ['Obsidian Gold', '#e6c46a', '#fff1c2', '#0b0a08', '#f6efdd', '#a39a82'],
  'shop-aurora': ['Aurora Borealis', '#5dffb4', '#8a7dff', '#050b14', '#e6fff5', '#7fa69b'], 'shop-holo': ['Holo', '#9ff5ff', '#ff9cf0', '#0a0c16', '#f4f8ff', '#8f98b0'],
  'shop-cyber': ['Cyberpunk', '#f9f002', '#ff2a6d', '#0d0a14', '#fffde0', '#a8a37a'], 'shop-vapor': ['Vaporwave', '#ff71ce', '#01cdfe', '#140b24', '#fbe8ff', '#a58fb8'], 'shop-bloodmoon': ['Blood Moon', '#ff3b3b', '#ff9a3c', '#120404', '#ffe4e0', '#a87a76'], 'shop-emerald': ['Emerald City', '#2ee88a', '#d4ff5c', '#03120a', '#e2ffef', '#76a88d'], 'shop-royal': ['Royal', '#b98cff', '#ffd36b', '#0e0818', '#f3ebff', '#9b8fb0'], 'shop-toxic': ['Toxic', '#a6ff00', '#00ffd5', '#071004', '#f0ffe0', '#8fa878'] });
const HEX = /^#[0-9a-f]{6}$/i;
const rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
function phoneTheme(settings = {}) {
  const id = settings.theme || 'green';
  const c = (settings.customThemes || []).find(t => t.id === id && HEX.test(t.accent || '') && HEX.test(t.bg || ''));
  const [name, accent, accent2, bg, text, muted] = c
    ? [c.name, c.accent, HEX.test(c.accent2 || '') ? c.accent2 : c.accent, c.bg, HEX.test(c.text || '') ? c.text : '#e8f0ff', mix(HEX.test(c.text || '') ? c.text : '#e8f0ff', c.bg, .45)]
    : THEMES[id] || THEMES.green;
  const tid = c ? id : THEMES[id] ? id : 'green', look = settings.look === 'classic' ? 'classic' : 'observatory';
  // 4.9.0: with the Observatory look, the default green theme becomes Observatory's own colors on the phone too
  // 4.9.1: "Nexus Observatory" is gold (Nexus green is its second color)
  if (look === 'observatory' && tid === 'green') return { id: tid, name: 'Nexus Observatory', accent: '#f0cf8a', accent2: '#5fe0a6', bg: '#070a11', text: '#eeebe3', muted: '#8e95aa',
    rgb: '240,207,138', panel: '#111623', panel2: '#141a29', onAccent: '#1a1408', skin: settings.orbSkin || 'aurora', look };
  return { id: tid, name: String(name).slice(0, 24), accent, accent2, bg, text, muted, rgb: rgb(accent).join(','),
    panel: mix(bg, accent, .07), panel2: mix(bg, accent, .12), onAccent: mix(bg, '#000000', .3), skin: settings.orbSkin || 'aurora', look };
}

const clip = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n) + '…' : s; };

// 3.8: what an answer searched and read, for the chips in N28C (same as Test Run)
// 3.13: every kind of agent action gets a chip (connectors, Spotify, calendar, files, Mac actions…), not only web
const WEB_TOOLS = { web_search: 'search', fetch_url: 'read', knowledge_lookup: 'search', deep_browse: 'read', cite_source: 'read' };
const chipKind = tool => WEB_TOOLS[tool] || (tool === 'weather' ? 'weather' : /^calendar/.test(tool) ? 'calendar' : /^reminders/.test(tool) ? 'reminder' : tool === 'look_at_screen' ? 'look'
  : /^(find_files|read_file)$/.test(tool) ? 'files' : /^spotify_/.test(tool) ? 'music' : /^(search_chats|read_chat)$/.test(tool) ? 'chats' : /^(nexus_guide|open_settings|change_setting)$/.test(tool) ? 'guide'
  : /^(open_app|open_url|open_file|list_shortcuts|run_shortcut|set_volume|dark_mode|media_control|set_timer|copy_to_clipboard|clipboard_history|undo_recent_actions)$/.test(tool) ? 'device' : /^(remember|set_sentinel|reminder)/.test(tool) ? 'reminder' : 'connector');
function trailOf(activity = []) {
  return (activity || []).filter(a => a && a.tool && a.status !== 'skipped').slice(0, 10).map(a => {
    const k = chipKind(a.tool);
    return { k, t: String(a.detail || '').slice(0, 90), label: WEB_TOOLS[a.tool] ? '' : String(a.label || a.tool.replace(/_/g, ' ')).slice(0, 48), ok: !['error', 'denied'].includes(a.status), note: a.status === 'error' ? String(a.summary || '').slice(0, 80) : a.status === 'denied' ? 'declined' : '' };
  });
}
class Companion {
  constructor(deps) {
    Object.assign(this, deps);
    this.timer = null; this.dirty = new Set(); this.last = {}; this.openChats = [];
  }
  async put(key, data) {
    await this.cloud.write('POST', 'companion_sync?on_conflict=user_id,key', { key, data, updated_at: new Date().toISOString() }, 'resolution=merge-duplicates,return=minimal');
    this.last[key] = Date.now();
    // v3.4: remember what went to the phone (Settings → Phone → "What your phone gets")
    const json = JSON.stringify(data) || '';
    this.sent = this.sent || {};
    this.sent[key] = { at: Date.now(), bytes: json.length, data: key === 'tts' ? { id: data?.id, mime: data?.mime, b64: `(${Math.round((data?.b64 || '').length * .75 / 1024)} KB of audio)` } : data };
  }
  // What the phone has been sent, newest first (for Settings). Long data is cut short.
  sentLog() {
    return Object.entries(this.sent || {}).sort((a, b) => b[1].at - a[1].at).map(([key, v]) => {
      const txt = JSON.stringify(v.data, null, 2) || '';
      return { key, at: v.at, bytes: v.bytes, preview: txt.length > 6000 ? txt.slice(0, 6000) + '\n… (cut short)' : txt };
    });
  }
  async drop(key) { if (this.sent) delete this.sent[key]; await this.cloud.write('DELETE', `companion_sync?key=eq.${encodeURIComponent(key)}`, undefined, 'return=minimal').catch(() => {}); }

  // ---------- snapshots
  status() {
    const m = this.metrics.summary();
    const device = this.actions?.device?.() || null;      // 3.7: which computer wrote this (Mac or PC)
    const agents = this.personas().map(p => ({ id: p.id, name: p.name, handle: p.handle, color: p.color, tag: p.tag || '', legacy: !!p.legacy, agentic: !!p.agentic, apex: !!p.apex, features: (p.features || []).slice(0, 40),
      // v3.1: a short description, so Apoji Admin's Nexus chat can stand in for this agent when the Mac is off (never Axiom's)
      ...(p.apex ? {} : { about: String(p.prompt || p.tag || '').slice(0, 700) }) }));
    const sum = this.convos.summary();
    const a = this.actions || {};
    return { version: this.version, at: Date.now(), device, agents, theme: phoneTheme(this.settings?.() || {}),
      push: this.push ? { key: this.push.publicKey(), prefs: this.push.prefs() } : null,
      spaces: (sum.spaces || []).map(x => ({ id: x.id, name: x.name, color: x.color })),
      mission: a.missionState?.() || null,
      voice: a.ttsLabel ? { label: a.ttsLabel() } : null,
      usable: a.agentsUsable?.() || null,
      templates: (a.templates?.() || []).slice(0, 16).map(t => ({ id: t.id, icon: t.icon || '⚑', name: t.name, goal: t.goal, minutes: t.minutes || 20, fields: (t.fields || []).slice(0, 5) })),
      stats: { points: m.points, streak: m.streak, bestStreak: m.bestStreak, chats: m.chats, achievements: m.achievements.filter(a => a.unlocked).length, achievementsTotal: m.achievements.length,
        recent: m.achievements.filter(a => a.unlocked).sort((a, b) => b.unlocked - a.unlocked).slice(0, 6).map(a => ({ icon: a.icon, name: a.name })) },
      quests: m.quests ? { done: m.quests.done, all: m.quests.all, bonus: m.quests.bonus, list: m.quests.list.map(q => ({ icon: q.icon, text: q.text, n: q.n, progress: q.progress, done: q.done, reward: q.reward })) } : null,   // 4.1.0
      challenge: m.challenge ? { icon: m.challenge.icon, text: m.challenge.text, progress: m.challenge.progress, n: m.challenge.n, done: m.challenge.done, streak: m.challenge.streak, bonus: m.challenge.bonus } : null,
      routines: this.routines.list().map(r => ({ id: r.id, kind: r.kind, name: r.name, when: r.when, enabled: !!r.enabled, lastRun: r.lastRun || 0, running: !!r.running })),
      busy: a.busy?.() || [],
      lastUsed: a.lastUsed?.() || null, current: a.current?.() || null,   // v3.1: the agent + model you last chatted with          // v3.0: chats the Mac is answering right now (typing dots in N28C)
      plan: a.plan?.() || null,   // 4.0: weekly goals + reminders for N28C
      shop: a.shop?.() || null,   // 4.0.1: what this computer uses (orb skin, app theme) + admin "unlock everything"
      ...(a.extra?.() || {}),   // 4.3.0: report card, daily brief, approvals, live mission steps, Live Spaces
      study: this.study.stats() };
  }
  chats() {
    const sum = this.convos.summary();
    const spaces = Object.fromEntries((sum.spaces || []).map(s => [s.id, { name: s.name, color: s.color }]));
    return { at: Date.now(), list: sum.list.slice(0, MAX_CHATS).map(c => {
      const conv = this.convos.get(c.id);
      const last = [...(conv?.messages || [])].reverse().find(m => !m.hidden && m.content);
      return { id: c.id, title: c.title, updated: c.updated, count: c.count, kind: c.kind, personas: c.personas, pinned: c.pinned || 0, spaceId: c.spaceId || null, space: c.spaceId ? spaces[c.spaceId] || null : null,
        preview: clip(String(last?.content || '').replace(/```[\s\S]*?```/g, ' ').replace(/[#*_`>|]/g, '').replace(/\s+/g, ' ').trim(), 110) };
    }) };
  }
  chat(id) {
    const c = this.convos.get(id);
    if (!c) return null;
    const msgs = c.messages.filter(m => !m.hidden).slice(-MAX_MSGS);
    return { id: c.id, title: c.title, kind: c.kind || '', updated: c.updated, total: c.messages.filter(m => !m.hidden).length,
      messages: msgs.map(m => ({ role: m.role, persona: m.persona || '', content: clip(m.content, MSG_CHARS), ts: m.ts || 0, edited: m.edited || 0, model: m.model || '', error: !!m.error, via: m.via || '',
        features: m.features || [], sources: (m.sources || []).slice(0, 5), trail: trailOf(m.activity), versions: m.versions?.length || 0, v: m.versions ? (m.v ?? m.versions.length - 1) : 0, attachments: (m.attachments || []).map(a => ({ name: a.name, kind: a.kind })), widget: m.widget && JSON.stringify(m.widget).length < 8000 ? m.widget : null })) };
  }
  studyData() {
    const decks = this.study.decks();
    let n = 0;
    const cards = [];
    for (const d of decks) for (const c of this.study.cards(d.id)) { if (n++ >= MAX_CARDS) break; cards.push({ id: c.id, deckId: c.deckId, front: clip(c.front, 400), back: clip(c.back, 800), due: c.due || 0, reps: c.reps || 0, lapses: c.lapses || 0, interval: c.interval || 0, preview: this.study.preview(c) }); }
    return { at: Date.now(), decks: decks.map(d => ({ id: d.id, name: d.name, color: d.color, total: d.total, due: d.due, fresh: d.fresh, mastered: d.mastered })), cards, stats: this.study.stats() };
  }

  // Publish what changed (status always). Called after changes (debounced) and every 2 minutes.
  async publish(keys = ['status', 'chats', 'study', 'docs']) {
    if (!this.cloud.session) return;
    for (const k of keys) {
      const data = k === 'status' ? this.status() : k === 'chats' ? this.chats() : k === 'study' ? this.studyData() : k === 'docs' ? (this.actions?.docs?.() || null) : null;   // 4.3.0 docs: Jots & Docs for N28C
      if (k === 'docs' && data) { const sig = JSON.stringify(data.list); if (sig === this.docsSig) continue; this.docsSig = sig; }   // 4.3.0: only when they changed
      if (data) await this.put(k, data);
      // 3.12: a tiny read-only snapshot for the home-screen widget (Scriptable), read with a widget key
      if (k === 'status' && data && this.actions?.widget) { const w = this.actions.widget(data); if (w) await this.put('widget', w).catch(() => {}); }
    }
    for (const id of this.openChats) { const c = this.chat(id); if (c) await this.put('chat:' + id, c); }
  }
  mark(...keys) { keys.forEach(k => this.dirty.add(k)); clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 2500); }
  async flush() { const keys = [...this.dirty]; this.dirty.clear(); if (keys.length && this.enabled()) await this.publish(keys).catch(() => {}); }
  async openChat(id) {
    this.openChats = [id, ...this.openChats.filter(x => x !== id)];
    const old = this.openChats.splice(4);            // keep at most 4 open chats synced
    for (const o of old) await this.drop('chat:' + o);
    const c = this.chat(id);
    if (!c) throw new Error('That chat is gone.');
    await this.put('chat:' + id, c);
    return { id };
  }

  // ---------- actions from the phone (relay kind 'request', meta.op)
  async request(row) {
    const meta = row.meta || {};
    switch (meta.op) {
      case 'sync': await this.publish(); return { ok: true };
      case 'open_chat': await this.openChat(String(meta.id)); return { ok: true, id: meta.id };
      case 'new_chat': { const id = this.newPhoneChat(); await this.publish(['chats']); return { ok: true, id }; }
      // v2.4 offline flashcards: reviews done on the phone without a connection arrive together
      case 'review_batch': {
        const items = (Array.isArray(meta.items) ? meta.items : []).slice(0, 300);
        let n = 0; for (const it of items) { try { if (it && it.cardId != null) { this.study.review(String(it.cardId), Math.max(0, Math.min(3, +it.grade || 0))); n++; } } catch {} }
        this.mark('study', 'status');
        return { ok: true, reviewed: n };
      }
      case 'review': {
        this.study.review(String(meta.cardId), +meta.grade);
        this.mark('study', 'status');
        return { ok: true };
      }
      case 'run_routine': {
        const r = this.routines.get(String(meta.id));
        if (!r) throw new Error('No such routine.');
        this.runRoutine(r.id).then(() => this.mark('chats', 'status'));
        return { ok: true, started: r.name };
      }
      case 'rename_chat': { if (this.convos.rename(String(meta.id), String(meta.title || '').slice(0, 80))) this.mark('chats'); return { ok: true }; }
      // v3.3.2: delete a chat; edit or delete your own messages
      case 'delete_chat': { const id = String(meta.id); if (this.actions.isBusy?.(id)) throw new Error('Nexus is answering in this chat.'); this.convos.remove(id); this.openChats = this.openChats.filter(x => x !== id); await this.drop('chat:' + id).catch(() => {}); this.actions.convosChanged?.(); this.mark('chats', 'status'); return { ok: true }; }
      case 'edit_message': case 'delete_message': {
        const id = String(meta.id);
        if (this.actions.isBusy?.(id)) throw new Error('Nexus is answering in this chat. Try again when it’s done.');
        const c = this.convos.get(id), i = c ? c.messages.findIndex(m => m.ts === +meta.ts) : -1;
        const agent = c && i >= 0 ? c.messages.slice(i + 1).find(m => m.role === 'assistant')?.persona : '';
        const done = meta.op === 'delete_message' ? this.convos.deleteMessage(id, +meta.ts) : this.convos.editMessage(id, +meta.ts, String(meta.content || ''), { truncate: !!meta.resend });
        if (!done) throw new Error('That message is gone.');
        this.actions.convosChanged?.(); this.mark('chats');
        if (meta.op === 'edit_message' && meta.resend) await this.actions.answer(id, agent);
        await this.openChat(id).catch(() => {});
        return { ok: true };
      }
      case 'pin_chat': { this.convos.pin(String(meta.id), meta.on !== false); this.mark('chats'); return { ok: true }; }
      case 'move_chat': { this.convos.moveToSpace(String(meta.id), meta.spaceId ? String(meta.spaceId) : null); this.mark('chats'); return { ok: true }; }
      // Flashcards
      case 'make_deck': {
        const r = await this.actions.makeDeck({ topic: String(meta.topic || ''), count: +meta.count || 12, agent: meta.agent ? String(meta.agent) : undefined });
        if (!r.ok) throw new Error(r.error);
        this.mark('study', 'status');
        return { ok: true, deck: r.deck?.name, deckId: r.deck?.id, added: r.added };
      }
      case 'deck_create': { const d = this.study.createDeck({ name: String(meta.name || '') }); this.mark('study'); return { ok: true, deckId: d.id }; }
      case 'add_cards': {
        const cards = (Array.isArray(meta.cards) ? meta.cards : []).slice(0, 200).map(c => ({ front: String(c?.front ?? ''), back: String(c?.back ?? '') })).filter(c => c.front.trim() && c.back.trim());
        if (!cards.length) throw new Error('No cards to add.');
        const deck = meta.deckId ? String(meta.deckId) : { name: String(meta.deck || 'From my phone').slice(0, 60) };
        const r = this.study.addCards(deck, cards, { source: { via: 'phone' } });
        this.mark('study', 'status');
        return { ok: true, added: r.added, deckId: r.deck?.id, deck: r.deck?.name };
      }
      case 'card_edit': { const c = this.study.editCard(String(meta.id), { front: meta.front, back: meta.back }); if (!c) throw new Error('That card is gone.'); this.mark('study'); return { ok: true }; }
      case 'card_delete': { this.study.removeCard(String(meta.id)); this.mark('study', 'status'); return { ok: true }; }
      // Notifications
      case 'set_prefs': { const prefs = this.push.setPrefs(meta.prefs || {}); this.mark('status'); return { ok: true, prefs }; }
      case 'push_test': { const n = await this.push.send('test', { title: 'N28C', body: 'Notifications work. 🎉', tag: 'test' }, { evenIfLooking: true }); return { ok: true, sent: n }; }
      // Clipboard bridge, Send to Mac
      case 'clip_get': return { ok: true, ...(await this.actions.clipGet()) };
      case 'clip_set': { await this.actions.clipSet(String(meta.text ?? '').slice(0, 100000)); return { ok: true }; }
      case 'inbox': return { ok: true, ...(await this.actions.inbox(meta)) };
      // Missions
      case 'mission_start': {
        const r = await this.actions.missionStart({ goal: String(meta.goal || ''), minutes: +meta.minutes || 20, then: Array.isArray(meta.then) ? meta.then.map(String).slice(0, 4) : [] });
        if (!r.ok) throw new Error(r.error);
        const convId = r.state?.convId;
        if (convId) await this.openChat(convId).catch(() => {});
        this.mark('status', 'chats');
        return { ok: true, convId, title: r.state?.title };
      }
      case 'tts': return { ok: true, ...(await this.actions.tts({ text: String(meta.text || ''), agent: meta.agent ? String(meta.agent) : '' })) };
      case 'ask_spaces': { if (!this.actions.askSpaces) throw new Error('Update Nexus on your computer.'); const r = await this.actions.askSpaces({ q: String(meta.q || ''), agent: String(meta.agent || '') }); await this.openChat(r.convId).catch(() => {}); this.mark('chats'); return { ok: true, ...r }; }
      case 'huddle': { const r = await this.actions.huddle({ question: String(meta.question || ''), agents: Array.isArray(meta.agents) ? meta.agents.map(String) : [] }); await this.openChat(r.convId).catch(() => {}); this.mark('chats'); return { ok: true, ...r }; }
      case 'debate': { const r = await this.actions.debate({ topic: String(meta.topic || ''), pro: String(meta.pro || ''), con: String(meta.con || ''), judge: String(meta.judge || ''), rounds: +meta.rounds || 2 }); await this.openChat(r.convId).catch(() => {}); this.mark('chats'); return { ok: true, ...r }; }
      case 'scan_deck': { const r = await this.actions.scanDeck({ fileId: String(meta.fileId || ''), count: +meta.count || 12, name: String(meta.name || '') }); this.mark('study', 'status'); return { ok: true, ...r }; }
      case 'cite': return { ok: true, ...(await this.actions.cite({ url: String(meta.url || ''), save: !!meta.save, project: String(meta.project || '') })) };
      case 'routine_enable': { this.actions.routineEnable(String(meta.id), !!meta.on); this.mark('status'); return { ok: true }; }
      case 'outbox_remove': { this.actions.outboxRemove?.(String(meta.id)); return { ok: true }; }
      case 'mission_end': { this.actions.missionEnd(); this.mark('status'); return { ok: true }; }
      // Interactive answers: remember what you did in a widget (quiz answers, checked steps…)
      case 'set_version': { this.convos.setVersion(String(meta.id), Math.max(0, +meta.index || 0)); this.actions.convosChanged?.(); this.mark('chats'); return { ok: true }; }
      case 'regenerate': return { ok: true, ...(await this.actions.regenerate(String(meta.id))) };
      case 'patch_widget': { this.actions.patchWidget?.({ convId: String(meta.convId), ts: +meta.ts, key: String(meta.key).slice(0, 40), value: meta.value }); return { ok: true }; }
      // 4.0: goals and reminders from N28C
      case 'shop_use': {   // 4.0.1: use an orb skin or app theme you own (they're computer settings; the profile items are set in N28C itself)
        if (!this.actions.shopUse) throw new Error('Update Nexus on your computer to use this.');
        const r = await this.actions.shopUse(meta || {}); this.mark('status'); return r?.ok === false ? r : { ok: true, ...(r || {}) };
      }
      case 'goal_add': case 'goal_toggle': case 'goal_remove': case 'reminder_add': case 'reminder_done': case 'reminder_snooze': {
        if (!this.actions.planOp) throw new Error('Update Nexus on your computer to use this.');
        const r = await this.actions.planOp(meta.op, meta); this.mark('status'); return { ok: true, ...(r || {}) };
      }
      default: {   // 4.3.0 remote actions (Focus, music, lock, screen peek, approvals, jots…) live in main.js
        if (this.actions?.act) { const r = await this.actions.act(String(meta.op || ''), meta); if (r !== undefined) { this.mark('status'); return { ok: true, ...(r || {}) }; } }
        throw new Error(`Unknown request "${meta.op}".`);
      }
    }
  }
}

module.exports = { chipKind, trailOf, Companion, phoneTheme, THEMES, MAX_CHATS, MAX_MSGS };
